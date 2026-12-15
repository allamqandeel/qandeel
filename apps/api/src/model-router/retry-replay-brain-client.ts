import { createHash } from 'node:crypto';
import { currentAiUsageAttribution } from '../ai-usage/ai-usage-attribution';
import { personCachePurge } from '../cognition/person-cache-purge';
import type { StructuredBrainCallOptions, StructuredBrainClient, StructuredBrainCompletion, StructuredBrainRequest } from './structured-brain-client';

/**
 * RECOVERY-01 Task 10 (QRE-02 Correction Round 01, Workstream B) — a retried call half no longer pays again for the
 * answers it already has.
 *
 * QRE-02 measured it: one call half is analysed as a chain (segmentation, a focus reading per unit, the Thread walk) and
 * nothing is kept until the whole half commits. When ONE provider call of the chain missed its deadline, the half was
 * retried from the start, asking again for every answer that had already arrived: 105 segmentations were run where about
 * 45 were needed and 22 successful focus readings were thrown away, on top of the cancelled calls themselves.
 *
 * This wrapper keeps, for a short time and in this process only, the raw answer of each structured request that
 * succeeded while analysing a turn. It hands that same answer back ONLY when
 *   - the very same request (same function, same instructions, schema and data, byte for byte) is asked again
 *   - for the same source turn
 *   - after a provider attempt for that turn FAILED later than the answer was received (a deadline, an outage).
 * So the one case it serves is the retry that a provider failure caused. It changes no meaning: the answer replayed is
 * the model's own answer to this exact input, the one the half would have used had its later call not failed, and the
 * adapter still parses and validates it exactly as it does a fresh one. A half retried for any other reason (an answer
 * its own validators refused, a stale context) asks the provider afresh as before. A replay is not a provider attempt:
 * nothing is sent, nothing is charged, no ledger row is written.
 *
 * The answers are derived from private conversation text: they stay in memory only, bounded and expiring, are never
 * logged and never leave this process.
 *
 * ISR-01 WP1.0 (contract §4.6 step 6, DEC-11): each answer is kept under its PERSON too, and every answer of a person is
 * dropped at once when that person pauses, withdraws or deletes (cognition/person-cache-purge.ts). In another process a
 * replayed answer can only feed a retry of the same turn's analysis, whose commit meets the 0236 write fence - refused
 * (terminal) when the turn's evidence is no longer permitted or is suppressed - and it expires within 10 minutes.
 */
export interface RetryReplayPolicy {
  readonly ttlMs: number;
  readonly maxAnswers: number;
}

export const RETRY_REPLAY_POLICY: RetryReplayPolicy = Object.freeze({ ttlMs: 10 * 60 * 1000, maxAnswers: 600 });

interface Answer { readonly turnId: string; readonly userId: string | null; readonly completion: StructuredBrainCompletion; readonly storedAt: number; readonly order: number }

export class SemanticRetryReplay {
  private readonly answers = new Map<string, Answer>();
  /** Per source turn: the order number of its latest failed provider attempt. */
  private readonly failures = new Map<string, { readonly order: number; readonly at: number; readonly userId: string | null }>();
  private order = 0;
  private replayedCount = 0;

  constructor(private readonly policy: RetryReplayPolicy = RETRY_REPLAY_POLICY, private readonly now: () => number = Date.now) {}

  /** How many answers were replayed instead of asked again (a counter; no content). */
  get replayed(): number { return this.replayedCount; }

  take(key: string, turnId: string): StructuredBrainCompletion | null {
    const answer = this.answers.get(key);
    if (!answer || answer.turnId !== turnId) return null;
    if (this.now() - answer.storedAt > this.policy.ttlMs) {
      this.answers.delete(key);
      return null;
    }
    const failure = this.failures.get(turnId);
    if (!failure || failure.order < answer.order || this.now() - failure.at > this.policy.ttlMs) return null;
    this.replayedCount += 1;
    return answer.completion;
  }

  keep(key: string, turnId: string, completion: StructuredBrainCompletion, userId: string | null = null): void {
    if (typeof completion.content !== 'string') return;
    this.order += 1;
    this.answers.delete(key);
    this.answers.set(key, { turnId, userId, completion: { content: completion.content, usage: null }, storedAt: this.now(), order: this.order });
    this.trim(this.answers);
  }

  failed(turnId: string, userId: string | null = null): void {
    this.order += 1;
    this.failures.delete(turnId);
    this.failures.set(turnId, { order: this.order, at: this.now(), userId });
    this.trim(this.failures);
  }

  /** ISR-01 §4.6 step 6: every answer (and failure mark) kept for the person is dropped at once. */
  purgePerson(userId: string): void {
    for (const [key, answer] of [...this.answers]) if (answer.userId === userId) this.answers.delete(key);
    for (const [turnId, failure] of [...this.failures]) if (failure.userId === userId) this.failures.delete(turnId);
  }

  /** How many answers are held (a count; for the specs). */
  get size(): number { return this.answers.size; }

  private trim(map: Map<string, unknown>): void {
    while (map.size > this.policy.maxAnswers) {
      const oldest = map.keys().next();
      if (oldest.done) return;
      map.delete(oldest.value);
    }
  }
}

/** The one replay store of this process's call-analysis chain (segmentation, focus, Thread formation and continuity). */
export const semanticRetryReplay = new SemanticRetryReplay();
personCachePurge.register((userId) => semanticRetryReplay.purgePerson(userId));

function requestKey(role: string, turnId: string, request: StructuredBrainRequest): string {
  return createHash('sha256')
    .update(role).update('\u0000').update(turnId).update('\u0000')
    .update(request.instructions).update('\u0000').update(JSON.stringify(request.schema)).update('\u0000')
    .update(String(request.maxTokens)).update('\u0000').update(request.data)
    .digest('hex');
}

/**
 * `client` with the retry replay in front of it. Outside an attributed source turn (no turn to tie an answer to) it is the
 * client itself, call for call.
 */
export function withRetryReplay(role: string, client: StructuredBrainClient, replay: SemanticRetryReplay = semanticRetryReplay): StructuredBrainClient {
  return {
    async complete(request: StructuredBrainRequest, options: StructuredBrainCallOptions): Promise<StructuredBrainCompletion> {
      const attribution = currentAiUsageAttribution();
      const turnId = attribution?.sourceTurnId;
      if (turnId === undefined) return client.complete(request, options);
      const userId = attribution?.userId ?? null;
      const key = requestKey(role, turnId, request);
      const earlier = replay.take(key, turnId);
      if (earlier !== null) return earlier;
      let completion: StructuredBrainCompletion;
      try {
        completion = await client.complete(request, options);
      } catch (error) {
        replay.failed(turnId, userId);
        throw error;
      }
      replay.keep(key, turnId, completion, userId);
      return completion;
    },
  };
}
