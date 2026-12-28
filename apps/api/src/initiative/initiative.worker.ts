// ISR-01 ARC 2 / Stage 6B (contract 3.3 to 3.6) - one intention whose moment has come: claim, consent, one request, one commit.
//
// The database decides what is due, what holds it, and whether the answer still belongs to the world it was given in (0309). A worker that
// stops before the answer leaves the claim to its lease; one that stops after it commits again, and the commit counts once.
import { runWithAiUsageAttribution } from '../ai-usage/ai-usage-attribution';
import type { CognitionWorkPermit } from '../cognition/cognition.types';
import type { BackgroundPermitGate } from '../live-analysis/background-permits';
import { memoryQueryTerms } from '../memory/memory-retrieval-terms';
import type { StructuredBrainClient } from '../model-router/structured-brain-client';
import { initiativeRequest, readInitiative, type InitiativeRequest, type InitiativeVerdict } from './initiative.request';

/** Workload, never meaning. How often a person may be looked at or spoken to is the database's (contract 3.5, CA-S6B-04). */
export const INITIATIVE_POLICY = Object.freeze({ perAsk: 8, leaseMs: 120_000, timeoutMs: 60_000, maxOutputTokens: 4_096, knownTokens: 3_000, commits: 3, commitPauseMs: 500 });
export type InitiativePolicy = { readonly [K in keyof typeof INITIATIVE_POLICY]: number };

/** SPOKEN, WAITING, LET_GO: hers. CHANGED, HELD, GONE: the world's. The rest: this worker's. */
export type InitiativeResult = 'NONE' | 'SPOKEN' | 'WAITING' | 'LET_GO' | 'CHANGED' | 'HELD' | 'GONE' | 'NOT_NOW' | 'NO_ANSWER' | 'LOST';
export interface InitiativeDeps {
  readonly rpc: <T>(name: string, body: Record<string, unknown>) => Promise<T>;
  readonly gate: { begin(userId: string): Promise<CognitionWorkPermit>; usable(userId: string, kind: 'MEMORY' | 'READING', ids: readonly string[]): Promise<readonly string[]> };
  readonly permits: BackgroundPermitGate;
  readonly client: () => StructuredBrainClient;
  /** Content-free: the result, and which protection or change it met. */
  readonly observe?: (result: InitiativeResult, why: string | null) => void;
}
interface Claim { readonly initiativeId: string; readonly attempt: number; readonly userId: string; /** Null once her words for it went (0308). */ readonly about: string | null }

/** One claim, worked to its end. Never throws. */
export async function initiativeOnce(deps: InitiativeDeps, policy: InitiativePolicy = INITIATIVE_POLICY): Promise<InitiativeResult> {
  let claim: Claim | null;
  try {
    claim = await deps.rpc<Claim | null>('server_claim_initiative_v1', { p_lease_ms: policy.leaseMs });
  } catch {
    return 'NONE';
  }
  if (claim === null || typeof claim !== 'object' || typeof claim.initiativeId !== 'string') return 'NONE';
  const held = claim;
  const by = { p_initiative_id: held.initiativeId, p_attempt: held.attempt };
  const done = (result: InitiativeResult, why: string | null = null): InitiativeResult => {
    try { deps.observe?.(result, why); } catch { /* an observer never changes the work */ }
    return result;
  };
  let asked = false;
  const leave = async (result: InitiativeResult): Promise<InitiativeResult> => {
    await deps.rpc('server_release_initiative_v1', { ...by, p_why: result, p_asked: asked });
    return done(result);
  };
  try {
    const consent = await deps.gate.begin(held.userId);
    const permit = consent.permitted ? await deps.permits.acquire(held.userId, 'TEXT_SEMANTIC_ANALYSIS', { respectCriticalWindow: true, maxWaitMs: 0 }) : null;
    if (permit === null) return await leave('NOT_NOW');
    try {
      const raw = await deps.rpc<unknown>('server_initiative_material_v1', { ...by, p_terms: memoryQueryTerms(held.about ?? ''), p_token_budget: policy.knownTokens });
      const request = await initiativeRequest(raw, (kind, ids) => deps.gate.usable(held.userId, kind, ids));
      if (request === null) return await leave('NOT_NOW');
      asked = true;
      const verdict = await runWithAiUsageAttribution({ userId: held.userId, ...(consent.epoch === null ? {} : { knowledgeEpoch: consent.epoch }) }, () => askInitiative(deps.client(), request, policy));
      if (verdict === null) return await leave('NO_ANSWER');
      const outcome = await commit(deps, by, verdict, policy);
      return done(outcome.outcome as InitiativeResult, typeof outcome.why === 'string' ? outcome.why : null);
    } finally {
      await permit.release().catch(() => undefined);
    }
  } catch {
    return done('LOST');
  }
}

/** The one request. Null when no whole, readable answer came back. */
export async function askInitiative(client: StructuredBrainClient, request: InitiativeRequest, policy: Pick<InitiativePolicy, 'timeoutMs' | 'maxOutputTokens'> = INITIATIVE_POLICY): Promise<InitiativeVerdict | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), policy.timeoutMs);
  try {
    const { instructions, schema, data } = request;
    const response = await client.complete({ instructions, schema, data, maxTokens: policy.maxOutputTokens }, { timeout: policy.timeoutMs, maxRetries: 0, signal: controller.signal });
    return readInitiative(response.content ?? undefined, request);
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/** A paid answer is not lost to a commit that did not come back: the same attempt commits once however often it is sent. */
async function commit(deps: InitiativeDeps, by: Record<string, unknown>, verdict: InitiativeVerdict, policy: InitiativePolicy): Promise<Record<string, unknown>> {
  for (let tries = 1; ; tries += 1) {
    try {
      return await deps.rpc<Record<string, unknown>>('server_complete_initiative_v1', { ...by, p_verdict: verdict });
    } catch (error) {
      if (tries >= policy.commits) throw error;
      await new Promise((resolve) => setTimeout(resolve, policy.commitPauseMs * tries));
    }
  }
}
