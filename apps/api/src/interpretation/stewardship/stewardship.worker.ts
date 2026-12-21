// ISR-01 ARC 1 Stage 3 (WP3.1, contract §4) - the stewardship worker.
//
// TRIGGER. After an episode's consolidation settles (an EPISODE work row settled DONE by the database - see
// `withEpisodeSettledHook` below, composed around the consolidation worker's store), the episode is queued here. The
// queue is this process's own, bounded and de-duplicated; nothing waits on it: the consolidation worker only hands the
// trigger over. It is drained by this worker's own scan, in background permits only, never in front of a reply.
//
// ONE RUN (one settled episode), exactly this:
//   1. the person's STEWARDSHIP mode: LEGACY -> nothing (every hosted person, D-S3-5; the writer would answer NOT_ACTIVE
//      anyway); HELD -> nothing (no writer runs and nothing is paid for); SHADOW / ACTIVE go on;
//   2. consent: the read fence (`begin`, fail-closed). Not permitted, or the consent epoch moved since the episode was
//      consolidated -> DISCARDED: nothing is read, nothing is asked;
//   3. ONE shared background permit, asked WITHOUT waiting and never inside the reply's critical window. No permit -> the
//      run is queued again (bounded tries);
//   4. the world, as the database releases it (mode, consent, the bar and suppression applied there), with the topic
//      vectors (0284) and what stewardship already considered about its topics at their present heads (0286);
//   5. the deterministic signals; for each, in order, until the asks or the episode's act bound are used: the stability
//      rule decides whether ANY act could stand (if not, nothing is asked) and the consideration memory whether it was
//      already answered at these heads (STEWARDSHIP_ALREADY_CONSIDERED: not asked); ONE call of the STEWARDSHIP role inside
//      the person's AI-COST-01 attribution scope; strict validation; the stability rule again on the validated act; ONE act
//      offered to the act writer, which decides (and writes one decision record per act, CA-11). Each ANSWERED signal is
//      remembered, content-free, through 0286's fenced writer (what is remembered: `considerationOutcome`);
//   6. a provider failure, or an answer that is no envelope, is recorded FAILED_OWED for STEWARDSHIP (0241: repeated
//      failure puts the responsibility in HELD automatically) and ends the run. A consent refusal of the provider
//      (PROVIDER_NOT_COVERED) sent nothing and ends the run, discarded.
//
// Nothing here logs. Results carry identifiers, counts and content-free codes, never words.

import { runWithAiUsageAttribution } from '../../ai-usage/ai-usage-attribution';
import type { ActivationMode, CognitionWorkPermit, CognitiveFailure } from '../../cognition/cognition.types';
import type { BackgroundPermitGate } from '../../live-analysis/background-permits';
import type { ConsolidationStore } from '../consolidation/consolidation.repository';
import { buildStewardshipRequest } from './brain-stewardship.provider';
import { buildStewardshipAct, type StewardshipActJson } from './stewardship-act-binding';
import type { StewardshipBinding, StewardshipBindingFactory } from './stewardship-binding';
import { DEFAULT_STEWARDSHIP_MAX_ASKS_PER_EPISODE } from './stewardship-provider.config';
import { stewardshipSignals } from './stewardship-signals';
import { considerationOutcome, DEFAULT_STEWARDSHIP_STABILITY, signalAskable, stabilityVerdict, topicsOf, unitsOf, type StewardshipStabilityPolicy } from './stewardship-stability';
import { groundingJudgementOf, validateStewardship } from './stewardship-validator';
import type { StewardshipStore, StewardshipTrigger } from './stewardship.repository';
import { refreshTopicVectors, type StewardshipTopicVectorDeps, type TopicVectorStats } from './stewardship-topic-vectors';
import type { ReadingEmbedder } from '../../model-router/embeddings/reading-embedder';
import {
  StewardshipProviderError, type ConsiderationStats, type StewardshipActOutcome, type StewardshipAnswer, type StewardshipConsideration, type StewardshipResult,
  type StewardshipSignal, type StewardshipSignalDecision, type StewardshipWorld,
} from './stewardship.types';

export const STEWARDSHIP_WORKER_POLICY = Object.freeze({
  /** The scan that drains the queue. */
  scanIntervalMs: 15_000,
  /** Episodes one scan takes before it yields to the next. */
  drainLimit: 10,
  /** The queue's bound: past it, the oldest trigger is dropped (a later episode of the person triggers again). */
  maxPending: 500,
  /** How many scans one trigger may wait for a background permit before it is dropped. */
  maxPermitTries: 20,
  /** Episodes already run in this process, remembered so a re-offered episode is not stewarded twice here. */
  rememberedRuns: 2_000,
});

export interface StewardshipGate {
  begin(userId: string): Promise<CognitionWorkPermit>;
  mode(userId: string, responsibility: 'STEWARDSHIP'): Promise<ActivationMode>;
  recordFailure(userId: string, failure: CognitiveFailure, cause?: unknown): Promise<unknown>;
}

export interface StewardshipWorkerDeps {
  readonly store: StewardshipStore;
  readonly gate: StewardshipGate;
  readonly permits: BackgroundPermitGate;
  readonly createBinding: StewardshipBindingFactory;
  readonly stability?: StewardshipStabilityPolicy;
  readonly maxAsksPerEpisode?: number;
  readonly observe?: (result: StewardshipResult) => void;
  /**
   * F-2 (0284): the topic vectors. Absent: the world's topics carry no vector (the lexical rule alone). Present: each run
   * reads them and embeds the missing or stale ones INSIDE the run (after its mode, consent and permit), before the signals.
   */
  readonly topicVectors?: StewardshipTopicVectorDeps;
  /** Evaluation only: the world each run judged (with its vectors), before any act. Never called with a world not read. */
  readonly observeWorld?: (trigger: StewardshipTrigger, world: StewardshipWorld) => void;
}

const CODE = /^[A-Z][A-Z0-9_]{2,63}$/u;
const codeOf = (value: unknown, fallback: string): string => (typeof value === 'string' && CODE.test(value) ? value : fallback);
const keyOf = (trigger: StewardshipTrigger): string => `${trigger.userId}:${trigger.episodeId}`;

export class StewardshipWorker {
  private readonly pending = new Map<string, { trigger: StewardshipTrigger; tries: number }>();
  private readonly ran = new Set<string>();
  private binding: StewardshipBinding | null = null;
  /** The topic embedder: undefined until first needed; null when none is configured or it could not be built. */
  private embedder: ReadingEmbedder | null | undefined = undefined;
  private timer: NodeJS.Timeout | null = null;
  private draining: Promise<void> | null = null;
  private stopped = false;

  constructor(private readonly deps: StewardshipWorkerDeps) {}

  /** Queues ONE settled episode. Never throws, never waits, never runs anything in the caller's path. */
  enqueue(trigger: StewardshipTrigger): void {
    try {
      const key = keyOf(trigger);
      if (this.stopped || this.ran.has(key) || this.pending.has(key)) return;
      if (this.pending.size >= STEWARDSHIP_WORKER_POLICY.maxPending) {
        const oldest = this.pending.keys().next().value;
        if (oldest !== undefined) this.pending.delete(oldest);
      }
      this.pending.set(key, { trigger, tries: 0 });
    } catch {
      // Handing a trigger over never affects the caller.
    }
  }

  get queued(): number {
    return this.pending.size;
  }

  start(): void {
    if (this.timer !== null || this.stopped) return;
    this.timer = setInterval(() => { void this.drain(); }, STEWARDSHIP_WORKER_POLICY.scanIntervalMs);
    this.timer.unref?.();
  }

  async stop(): Promise<void> {
    this.stopped = true;
    if (this.timer !== null) clearInterval(this.timer);
    this.timer = null;
    await this.draining;
  }

  /** One scan: the queued episodes, oldest first, up to the scan's bound. Never throws. */
  drain(): Promise<void> {
    if (this.draining === null) this.draining = this.drainOnce().finally(() => { this.draining = null; });
    return this.draining;
  }

  private async drainOnce(): Promise<void> {
    for (let taken = 0; taken < STEWARDSHIP_WORKER_POLICY.drainLimit && !this.stopped; taken += 1) {
      const next = this.pending.entries().next().value;
      if (next === undefined) return;
      const [key, entry] = next;
      this.pending.delete(key);
      let result: StewardshipResult;
      try {
        result = await this.run(entry.trigger);
      } catch {
        // A transport failure of a read: the episode is not stewarded (a later episode of the person triggers again).
        continue;
      }
      if (result.ran === 'NO_PERMIT') {
        // No capacity now: back in the queue (at its end) until its tries are used; the next scan asks again.
        if (entry.tries + 1 < STEWARDSHIP_WORKER_POLICY.maxPermitTries) this.pending.set(key, { trigger: entry.trigger, tries: entry.tries + 1 });
        this.observe(result);
        return;
      }
      this.remember(key);
      this.observe(result);
    }
  }

  private remember(key: string): void {
    this.ran.add(key);
    if (this.ran.size > STEWARDSHIP_WORKER_POLICY.rememberedRuns) {
      const oldest = this.ran.values().next().value;
      if (oldest !== undefined) this.ran.delete(oldest);
    }
  }

  private observe(result: StewardshipResult): void {
    try {
      this.deps.observe?.(result);
    } catch {
      // An observer never changes the work.
    }
  }

  /** ONE run for ONE settled episode. Exported for the proofs. */
  async run(trigger: StewardshipTrigger): Promise<StewardshipResult> {
    const acts: StewardshipActOutcome[] = [];
    const refused: string[] = [];
    let signalsFound = 0;
    let asked = 0;
    const decisions: StewardshipSignalDecision[] = [];
    const decide = (signal: { kind: StewardshipSignalDecision['signal']; threadIds: readonly string[] }, outcome: StewardshipSignalDecision['outcome'], code: string | null = null,
      judgement?: StewardshipSignalDecision['judgement']): StewardshipSignalDecision => {
      const decision: StewardshipSignalDecision = { signal: signal.kind, threadIds: [...signal.threadIds], outcome, code, ...(judgement === undefined ? {} : { judgement }) };
      decisions.push(decision);
      return decision;
    };
    let topicVectors: TopicVectorStats | undefined;
    let considered: { known: number | null; written: Record<string, number> } | undefined;
    const result = (ran: StewardshipResult['ran']): StewardshipResult => ({ userId: trigger.userId, episodeId: trigger.episodeId, ran, signals: signalsFound, asked, acts, refused, decisions,
      ...(topicVectors === undefined ? {} : { topicVectors }), ...(considered === undefined ? {} : { considerations: considered as ConsiderationStats }) });

    const mode = await this.deps.gate.mode(trigger.userId, 'STEWARDSHIP');
    if (mode === 'LEGACY') return result('NOT_ACTIVE');
    if (mode === 'HELD') return result('HELD');
    const consent = await this.deps.gate.begin(trigger.userId);
    if (!consent.permitted || consent.epoch !== trigger.consentEpoch) return result('DISCARDED');

    const permit = await this.deps.permits.acquire(trigger.userId, 'TEXT_SEMANTIC_ANALYSIS', { respectCriticalWindow: true, maxWaitMs: 0 });
    if (permit === null) return result('NO_PERMIT');
    try {
      let world = await this.deps.store.readWorld(trigger);
      if (world === null) return result('NOTHING_TO_READ');
      // F-2 (0284): the topic vectors, read and - only for what is missing or stale - embedded HERE, under this run's mode,
      // consent epoch and permit, inside the person's attribution scope. Fail-soft: the run goes on without them.
      const vectorDeps = this.deps.topicVectors;
      if (vectorDeps !== undefined) {
        const refreshed = await runWithAiUsageAttribution({ userId: trigger.userId, sessionId: trigger.sessionId },
          () => refreshTopicVectors(vectorDeps, { userId: trigger.userId, epoch: trigger.consentEpoch }, world as StewardshipWorld, () => this.topicEmbedder(vectorDeps)));
        world = refreshed.world;
        topicVectors = refreshed.stats;
      }
      // Amendment 7 (0286): what was already considered about these topics at their present heads. Fail-soft: unreadable
      // means no memory (the run asks as before 0286). A SHADOW verdict is remembered only while the person stays in SHADOW:
      // once ACTIVE, the act it stood for may be applied.
      const memory = this.deps.store.readConsiderations === undefined || this.deps.store.recordConsideration === undefined ? undefined
        : await this.deps.store.readConsiderations(trigger.userId, world.topics.map((topic) => topic.threadId).slice(0, 200)).catch(() => null);
      let known: StewardshipConsideration[] = [];
      if (memory !== undefined) {
        known = (memory ?? []).filter((record) => mode === 'SHADOW' || record.outcome !== 'SHADOW_ONLY');
        considered = { known: memory === null ? null : known.length, written: {} };
        world = { ...world, considerations: known };
      }
      try {
        // The world as read: the memory as it stood before this run (the run's own records are added to `known` as it goes).
        this.deps.observeWorld?.(trigger, world.considerations === undefined ? world : { ...world, considerations: [...world.considerations] });
      } catch {
        // An observer never changes the work.
      }
      const policy = this.deps.stability ?? DEFAULT_STEWARDSHIP_STABILITY;
      const maxAsks = this.deps.maxAsksPerEpisode ?? DEFAULT_STEWARDSHIP_MAX_ASKS_PER_EPISODE;
      // The episode's bound counts what it had already decided when this run began, and what this run decides.
      const decidedBefore = world.actsThisEpisode;
      let decided = 0;
      const signals = stewardshipSignals(world, undefined, policy);
      signalsFound = signals.length;
      // What an act of this run already touched is not acted on again in the same run (an applied act also makes it
      // unstable in the world read again; a SHADOW verdict changes nothing, so this is what keeps a shadow run honest).
      const touchedTopics = new Set<string>();
      const touchedUnits = new Set<string>();

      // Final corrective round (2026-12-21, F-3): one ask of the unchanged bound is kept for GROUNDING_REVIEW when the world
      // nominates any. Signals come duplicates first, so on W the review was nominated for 13 false topics and asked 0 times.
      const reservedForGrounding = maxAsks > 1 && signals.some((signal) => signal.kind === 'GROUNDING_REVIEW') ? 1 : 0;
      let othersLimitDecided = false;
      for (const signal of signals) {
        if (asked >= maxAsks) { decide(signal, 'NOT_ASKED_LIMIT'); break; }
        if (signal.kind !== 'GROUNDING_REVIEW' && asked >= maxAsks - reservedForGrounding) {
          if (!othersLimitDecided) { decide(signal, 'NOT_ASKED_LIMIT'); othersLimitDecided = true; }
          continue;
        }
        if (signal.threadIds.some((id) => touchedTopics.has(id)) || signal.cuIds.some((id) => touchedUnits.has(id))) { decide(signal, 'NOT_ASKED_TOUCHED'); continue; }
        const bounded: StewardshipWorld = { ...world, actsThisEpisode: decidedBefore };
        const askable = signalAskable(bounded, signal, policy, decided);
        if (askable === 'STEWARDSHIP_EPISODE_ACT_BOUND') { decide(signal, 'NOT_ASKABLE', askable); break; }
        if (askable !== null) { decide(signal, 'NOT_ASKABLE', askable); continue; }
        const request = buildStewardshipRequest(world, signal);
        // A GROUNDING_REVIEW of a topic with nothing of the person's in it could never be acted on (a retirement is grounded
        // in the person's own units): nothing to show, nothing asked.
        if (request.units.length === 0 || (signal.kind === 'GROUNDING_REVIEW' && !request.units.some((unit) => unit.speaker === 'USER'))) {
          decide(signal, 'NO_UNITS'); continue;
        }
        // The heads this signal is judged at (what a remembered answer names).
        const judgedWorld: StewardshipWorld = world;
        const heads = signal.threadIds.map((threadId) => judgedWorld.topics.find((topic) => topic.threadId === threadId)?.headRevisionId ?? null);
        const remember = async (decision: StewardshipSignalDecision, written?: { outcome: string; reasonCode: string | null }): Promise<void> => {
          const outcome = considered === undefined ? null : considerationOutcome(decision, written);
          if (outcome === null || considered === undefined || this.deps.store.recordConsideration === undefined) return;
          let answer: string;
          try {
            answer = await this.deps.store.recordConsideration({ userId: trigger.userId, epoch: trigger.consentEpoch, episodeId: trigger.episodeId,
              signal: signal.kind, threadIds: signal.threadIds, heads, cuIds: [...signal.cuIds].sort(), outcome });
          } catch {
            answer = 'UNAVAILABLE';
          }
          considered.written[answer] = (considered.written[answer] ?? 0) + 1;
          if (answer === 'RECORDED' || answer === 'DUPLICATE') {
            known.push({ signal: signal.kind, threadIds: [...signal.threadIds], heads, cuIds: [...signal.cuIds].sort(), outcome, consideredAt: judgedWorld.now });
          }
        };

        let binding: StewardshipBinding;
        let answer: StewardshipAnswer;
        try {
          binding = this.binding ??= this.deps.createBinding();
        } catch (error) {
          await this.recordFailure(trigger, mode, 'STEWARDSHIP_BINDING_UNAVAILABLE', null, error);
          return result('FAILED');
        }
        asked += 1;
        try {
          answer = await runWithAiUsageAttribution({ userId: trigger.userId, sessionId: trigger.sessionId }, () => binding.provider.steward(request));
        } catch (error) {
          if (error instanceof StewardshipProviderError && error.code === 'PROVIDER_NOT_COVERED') return result('DISCARDED');
          await this.recordFailure(trigger, mode, `STEWARDSHIP_${error instanceof StewardshipProviderError ? error.code : 'PROVIDER_ERROR'}`, binding, error);
          return result('FAILED');
        }
        const judgement = signal.kind === 'GROUNDING_REVIEW' ? groundingJudgementOf(answer) : undefined;
        const validated = validateStewardship(answer, request, signal, world, policy);
        if (validated.outcome === 'REJECTED') {
          decide(signal, 'FAILED', 'STEWARDSHIP_INVALID_STRUCTURED_OUTPUT', judgement);
          await this.recordFailure(trigger, mode, 'STEWARDSHIP_INVALID_STRUCTURED_OUTPUT', binding, undefined);
          return result('FAILED');
        }
        if (validated.outcome === 'NONE') { await remember(decide(signal, 'NONE', null, judgement)); continue; }
        if (validated.outcome === 'REFUSED') { refused.push(validated.code); await remember(decide(signal, 'REFUSED', validated.code, judgement)); continue; }

        const verdict = stabilityVerdict(bounded, validated.proposal, policy, decided);
        if (verdict !== null) { refused.push(verdict); await remember(decide(signal, 'NOT_STABLE', verdict, judgement)); continue; }
        const act = buildStewardshipAct({
          proposal: validated.proposal, signal: signal.kind,
          heads: new Map(world.topics.map((topic) => [topic.threadId, topic.headRevisionId])),
          provenance: { promptVersion: binding.promptVersion, model: binding.providerModel, reasoningEffort: binding.reasoningEffort },
          episodeId: trigger.episodeId,
          episodeActBound: policy.maxActsPerEpisode,
        });
        const written = await this.offer(trigger.userId, act);
        acts.push({ kind: act.kind, signal: signal.kind, outcome: written.outcome, reasonCode: written.reasonCode });
        await remember(decide(signal, 'ACT', `${act.kind}:${written.outcome}${written.reasonCode ? `:${written.reasonCode}` : ''}`, judgement), written);
        if (written.outcome === 'NOT_ACTIVE') return result('NOT_ACTIVE');
        if (written.outcome === 'HELD_OWED') return result('HELD');
        // A fence refusal (consent paused or withdrawn, a deletion): nothing more of this person's world is acted on now.
        if (written.outcome === 'SKIPPED_NOT_PERMITTED' || written.outcome.startsWith('DISCARDED')) return result('DISCARDED');
        if (written.outcome !== 'APPLIED' && written.outcome !== 'SHADOW_ONLY') {
          refused.push(codeOf(written.reasonCode ?? written.outcome, 'ACT_NOT_APPLIED'));
          // The episode's bound, reached by another run of the same episode (another process): nothing more is asked.
          if (written.reasonCode === 'STEWARDSHIP_EPISODE_ACT_BOUND') break;
          // A stale basis: the world moved under this run. It is read again and every LATER signal is judged on it; the
          // refused act itself is never retried blindly (its signal, if it still holds, comes back with a later episode).
          if (written.reasonCode === 'REVISION_BASIS_STALE') {
            const reread = await this.deps.store.readWorld(trigger);
            if (reread === null) break;
            world = carried(world, reread, known);
          }
          continue;
        }
        decided += 1;
        for (const threadId of topicsOf(validated.proposal)) touchedTopics.add(threadId);
        for (const cuId of unitsOf(validated.proposal)) touchedUnits.add(cuId);
        if (written.outcome === 'APPLIED') {
          // The world moved (heads, attributions): every later act of this run is judged on it as it now stands.
          const reread = await this.deps.store.readWorld(trigger);
          if (reread === null) break;
          world = carried(world, reread, known);
        }
      }
      return result('DONE');
    } finally {
      await permit.release().catch(() => undefined);
    }
  }

  /** Built once, on the first run with something to embed; a factory that throws (a production process) means none. */
  private topicEmbedder(deps: StewardshipTopicVectorDeps): ReadingEmbedder | null {
    if (this.embedder === undefined) {
      try {
        this.embedder = deps.createEmbedder();
      } catch {
        this.embedder = null;
      }
    }
    return this.embedder;
  }

  private async offer(userId: string, act: StewardshipActJson): Promise<{ outcome: string; reasonCode: string | null }> {
    try {
      return await this.deps.store.recordAct(userId, act);
    } catch {
      return { outcome: 'ACT_WRITE_UNAVAILABLE', reasonCode: null };
    }
  }

  private async recordFailure(trigger: StewardshipTrigger, mode: ActivationMode, reasonCode: string, binding: StewardshipBinding | null, cause: unknown): Promise<void> {
    try {
      await this.deps.gate.recordFailure(trigger.userId, {
        responsibility: 'STEWARDSHIP', mode, decisionKind: 'STEWARDSHIP_RUN', reasonCode: codeOf(reasonCode, 'STEWARDSHIP_FAILED'),
        subjectIds: [trigger.episodeId], sessionId: trigger.sessionId, consentEpoch: trigger.consentEpoch,
        ...(binding === null ? {} : { promptVersion: binding.promptVersion, model: binding.providerModel,
          reasoningEffort: binding.reasoningEffort as CognitiveFailure['reasoningEffort'] }),
      }, cause);
    } catch {
      // A failure that cannot be recorded never blocks anything (the gate already answers null for it).
    }
  }
}

/**
 * A world read again inside a run keeps what the run already holds for it: a topic's vector while its name and gist are
 * unchanged (its text is the same, so its vector is; 0284), and the run's consideration memory (matched on the NEW heads,
 * so a revised topic is open again). Pure.
 */
function carried(previous: StewardshipWorld, reread: StewardshipWorld, known: readonly StewardshipConsideration[] | undefined): StewardshipWorld {
  const before = new Map(previous.topics.map((topic) => [topic.threadId, topic]));
  const topics = reread.topics.map((topic) => {
    const earlier = before.get(topic.threadId);
    return topic.embedding === null && earlier !== undefined && earlier.embedding !== null && earlier.name === topic.name && earlier.gist === topic.gist
      ? { ...topic, embedding: earlier.embedding } : topic;
  });
  return { ...reread, topics, ...(previous.considerations === undefined ? {} : { considerations: known ?? previous.considerations }) };
}

/**
 * The trigger seam: the consolidation worker's store, unchanged in every answer, which hands each EPISODE row the database
 * settled DONE to `onEpisodeSettled` AFTER the settlement answered (never before, never instead). The hand-over cannot
 * fail the settlement: it is synchronous, guarded, and only queues.
 */
export function withEpisodeSettledHook(store: ConsolidationStore, onEpisodeSettled: (trigger: StewardshipTrigger) => void): ConsolidationStore {
  return {
    claim: (claimToken) => store.claim(claimToken),
    readScope: (work, claimToken) => store.readScope(work, claimToken),
    readHeads: (userId, sessionId) => store.readHeads(userId, sessionId),
    recordGroundedRevision: (userId, write) => store.recordGroundedRevision(userId, write),
    decideReconciliation: (userId, itemId, claimToken, decision) => store.decideReconciliation(userId, itemId, claimToken, decision),
    recordOpenMatter: (userId, item, statement) => store.recordOpenMatter(userId, item, statement),
    establishTopic: (userId, item, statement, writes) => store.establishTopic(userId, item, statement, writes),
    settle: async (work, claimToken, outcome, cognitiveOutcome) => {
      const settled = await store.settle(work, claimToken, outcome, cognitiveOutcome);
      if (work.scopeKind === 'EPISODE' && outcome === 'DONE' && settled === 'DONE' && work.sessionId !== null) {
        try {
          onEpisodeSettled({ userId: work.userId, sessionId: work.sessionId, episodeId: work.scopeId, consentEpoch: work.consentEpoch });
        } catch {
          // Never affects the consolidation's settlement.
        }
      }
      return settled;
    },
  };
}

