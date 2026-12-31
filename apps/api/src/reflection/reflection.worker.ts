// ISR-01 ARC 2 / Stage 5 (contract section 3) - runs reflections: claim, consent, one request, one commit; then the topic changes.
//
// The database decides what is due and lets one worker hold a person at a time (0299). A request that did not come back leaves its
// claim to the lease: the words stay unlearned, stay in what every reply is given, and are read again, never given up.
import { runWithAiUsageAttribution } from '../ai-usage/ai-usage-attribution';
import type { CognitionWorkPermit } from '../cognition/cognition.types';
import { DataApiError, readDataApiUpstreamIdentity } from '../conversation/supabase-data-api.service';
import type { BackgroundPermitGate } from '../live-analysis/background-permits';
import { memoryQueryTerms } from '../memory/memory-retrieval-terms';
import type { StructuredBrainClient } from '../model-router/structured-brain-client';
import { applyTopicProposal, type TopicDeps } from './reflection-topics';
import { readReflection, reflectionMaterial, reflectionRequest, type ReflectionAnswer, type ReflectionMaterial } from './reflection.request';
import { verifyReflection, type TopicProposal, type VerifiedReflection } from './reflection.validator';
import { REFLECTION_POLICY, type ReflectionPolicy } from './reflection.policy';

export { REFLECTION_POLICY, type ReflectionPolicy } from './reflection.policy';

export type ReflectionResult = 'NONE' | 'LEARNED' | 'TOPICS' | 'NOT_NOW' | 'LEFT_FOR_RETRY' | 'DISCARDED' | 'LOST';
export interface ReflectionDeps {
  readonly rpc: <T>(name: string, body: Record<string, unknown>) => Promise<T>;
  readonly gate: { begin(userId: string): Promise<CognitionWorkPermit>; usable(userId: string, kind: 'MEMORY' | 'READING', ids: readonly string[]): Promise<readonly string[]>;
    waiting(userId: string, ids: readonly string[]): Promise<readonly string[]> };
  readonly permits: BackgroundPermitGate;
  readonly client: () => StructuredBrainClient;
  readonly topics: Omit<TopicDeps, 'gate'>;
  /** Content-free counts only. */
  readonly observe?: (result: ReflectionResult, audit: Readonly<Record<string, number>>) => void;
}

interface Claim { readonly kind: string; readonly reflectionId: string; readonly attempt: number; readonly userId: string; readonly sessionId: string; readonly epoch: number;
  readonly turns: unknown; readonly units: unknown; readonly before: unknown; readonly openings?: unknown; readonly topics: unknown; readonly proposal: TopicProposal }

/** The one refusal that says a cited source is not stored (0290), answered by the database itself. A lost answer, an owner, a consent or a fence never matches. */
const sourceNotStored = (error: unknown): boolean => {
  if (!(error instanceof DataApiError) || error.status !== 400) return false;
  const { databaseCode, databaseMessage } = readDataApiUpstreamIdentity(error);
  return databaseCode === '22023' && databaseMessage === 'CAPTURE_SOURCE_UNAVAILABLE';
};

/** What the learned facts cite of what was known before this answer. */
const knownSources = (verified: VerifiedReflection): string[] => {
  const commands = verified.learned.map((entry) => entry.command as { p_memory_ids: string[]; p_correct_new_ids: string[]; p_lineage: { sources: { memoryIds: string[] }[] } });
  const fresh = new Set(commands.flatMap((command) => [...command.p_memory_ids, ...command.p_correct_new_ids]));
  return [...new Set(commands.flatMap((command) => command.p_lineage.sources.flatMap((source) => source.memoryIds)))].filter((id) => !fresh.has(id));
};

/** One claim, worked to its end. Never throws. */
export async function reflectOnce(deps: ReflectionDeps, policy: ReflectionPolicy = REFLECTION_POLICY): Promise<ReflectionResult> {
  const done = (result: ReflectionResult, audit: Readonly<Record<string, number>> = {}): ReflectionResult => {
    try { deps.observe?.(result, audit); } catch { /* an observer never changes the work */ }
    return result;
  };
  let claim: Claim | null;
  try {
    claim = await deps.rpc<Claim | null>('server_claim_reflection_v1', { p_quiet_ms: policy.quietMs, p_lease_ms: policy.leaseMs, p_token_budget: policy.stretchTokens, p_text_tokens: policy.textTokens, p_call_tokens: policy.callTokens });
  } catch {
    return done('NONE', { CLAIM_FAILED: 1 }); // R3 WP4-A: not the same as nothing being due
  }
  if (claim === null || typeof claim !== 'object' || typeof claim.reflectionId !== 'string') return 'NONE';
  const held = claim;
  try {
    if (held.kind === 'TOPICS') {
      const outcome = await applyTopicProposal({ ...deps.topics, gate: deps.gate }, held);
      await deps.rpc('server_reflection_topics_done_v1', { p_reflection_id: held.reflectionId, p_attempt: held.attempt, p_later: outcome.later, p_later_ms: policy.laterMs });
      const audit: Record<string, number> = { applied: outcome.applied };
      for (const code of outcome.refused) audit[code] = (audit[code] ?? 0) + 1;
      return done('TOPICS', audit);
    }
    const consent = await deps.gate.begin(held.userId);
    const permit = consent.permitted && consent.epoch === Number(held.epoch) ? await deps.permits.acquire(held.userId, 'TEXT_SEMANTIC_ANALYSIS', { respectCriticalWindow: true, maxWaitMs: 0 }) : null;
    if (permit === null) {
      await deps.rpc('server_release_reflection_v1', { p_reflection_id: held.reflectionId, p_attempt: held.attempt });
      return done('NOT_NOW');
    }
    try {
      const said = (Array.isArray(held.units) ? held.units as { text?: unknown }[] : []).map((unit) => (typeof unit.text === 'string' ? unit.text : '')).join('\n');
      const raw = await deps.rpc<unknown>('server_reflection_material_v1', { p_reflection_id: held.reflectionId, p_attempt: held.attempt, p_terms: memoryQueryTerms(said), p_token_budget: policy.knownTokens });
      const material = await reflectionMaterial(held, raw, (kind, ids) => deps.gate.usable(held.userId, kind, ids), (ids) => deps.gate.waiting(held.userId, ids));
      if (material === null) return done('LOST');
      const answer = await runWithAiUsageAttribution({ userId: held.userId, sessionId: held.sessionId, knowledgeEpoch: Number(held.epoch) }, () => askReflection(deps.client(), material, policy));
      if (answer === null) return done('LEFT_FOR_RETRY');
      const now = new Date();
      let verified = verifyReflection(answer, material, Number(held.epoch), now);
      const commit = (): Promise<unknown> => deps.rpc<unknown>('server_complete_reflection_v1', { p_reflection_id: held.reflectionId, p_attempt: held.attempt, p_learned: verified.learned, p_formation: verified.formation,
        p_contexts: verified.contexts, p_note: verified.note, p_topics: verified.topics, p_come_back: verified.comeBack });
      let outcome: unknown;
      try {
        outcome = await commit();
      } catch (error) {
        if (verified.restingOnNew === 0 || !sourceNotStored(error)) throw error;
        // The database held no such source (a new fact it did not store, e.g. a repeat of one she was not shown). It answered with an error,
        // so its transaction left nothing. Once, without a request to Luna: the same answer with nothing resting on a new fact.
        const whole = verified;
        const plain = verifyReflection(answer, material, Number(held.epoch), now, false);
        // It must still cite everything known from before that the whole one did: were one of those what is missing (a deletion), it is refused again.
        const [cited, left] = [knownSources(whole), knownSources(plain)];
        if (cited.some((id) => !left.includes(id))) throw error;
        const supports = (one: typeof whole): number => [...one.formation.readings, ...one.formation.moves].reduce((sum, entry) => sum + entry.supporting.length + entry.contradicting.length, 0);
        verified = { ...plain, audit: { ...plain.audit, 'partly:SAVED_WITHOUT_NEW_SOURCES': 1, 'partly:FACTS_LOST': (whole.audit['fact:KEPT'] ?? 0) - (plain.audit['fact:KEPT'] ?? 0),
          'partly:READINGS_LOST': whole.formation.readings.length - plain.formation.readings.length, 'partly:SUPPORTS_LOST': supports(whole) - supports(plain) } };
        outcome = await commit();
      }
      // Kept, but a correction found its fact changed by a later message (0311): counted on the row, and here.
      if (outcome === 'COMPLETED_CORRECTION_LEFT') return done('LEARNED', { ...verified.audit, 'known:CORRECTION_LEFT': 1 });
      return done(outcome === 'COMPLETED' ? 'LEARNED' : outcome === 'DISCARDED' ? 'DISCARDED' : 'LOST', verified.audit);
    } finally {
      await permit.release().catch(() => undefined);
    }
  } catch {
    return done('LEFT_FOR_RETRY');
  }
}

/** The one request. Null when no whole answer came back: the stretch is read again after its lease. */
export async function askReflection(client: StructuredBrainClient, material: ReflectionMaterial, policy: Pick<ReflectionPolicy, 'timeoutMs' | 'maxOutputTokens'> = REFLECTION_POLICY): Promise<ReflectionAnswer | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), policy.timeoutMs);
  try {
    const response = await client.complete({ ...reflectionRequest(material), maxTokens: policy.maxOutputTokens },
      { timeout: policy.timeoutMs, maxRetries: 0, signal: controller.signal });
    return readReflection(response.content ?? undefined, material.comeBack !== null);
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}
