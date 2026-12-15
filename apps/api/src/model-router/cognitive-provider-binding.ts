import { currentAiUsageAttribution } from '../ai-usage/ai-usage-attribution';
import { SupabaseServiceRoleApiService } from '../conversation/supabase-service-role-api.service';
import type { BrainProvider } from './brain-provider';
import type { ReadingEmbedder } from './embeddings/reading-embedder';
import { isBrainProviderNotCovered, type StructuredBrainCallOptions, type StructuredBrainClient, type StructuredBrainCompletion, type StructuredBrainRequest } from './structured-brain-client';

// INTEL-SEMANTIC-REVIEW-01 (ISR-01) ARC 1 Final Corrective Round, B-3 / DEC-18 (2026-12-15): COGNITIVE ANALYSIS IS BOUND TO
// THE PROVIDER ITS CONSENT NAMES.
//
// The approved COGNITIVE_ANALYSIS_V1 text tells the person that their texts and the knowledge drawn from them are processed
// by OpenAI. `MODEL_PROVIDER` can select DeepSeek for every brain role; nothing stopped a person's conversation from being
// analysed by a provider their consent never named. Migration 0257 records, with each consent version, the providers it
// discloses, and answers per person whether the consent IN FORCE names a provider (`server_cognitive_provider_covered_v1`:
// the person's own version while granted / paused / on an older version; the contract's OpenAI during the transition; none
// when not granted or withdrawn).
//
// This module asks it BEFORE every cognitive-analysis provider call, at the one composition seam of the structured brain
// (structured-brain.factory.ts) and of the knowledge / Reading index embedders: a provider the consent in force does not
// name is refused before any data is sent - no ledger row, no request. It is fail-closed: no attribution (no person), or no
// answer from the database, refuses. Nothing is cached: the answer is the consent at the instant of the call.
//
// It answers only "to whom". Whether analysis may run at all stays the consent gate's (0235 / 0236: begin, evidence and
// write fences). A future provider change is therefore mechanical: a provider the current consent version does not name is
// refused for every person until a new version naming it is installed (Copy Gate) and granted.
//
// ISR-01 ARC 1 G2 Closure (Final PO Decisions §3, 2026-12-15): the remaining processing paths.
//   - The turn's QUERY EMBEDDING (the reply's knowledge retrieval: reading the person's analysed knowledge, DEC-16) is bound
//     here too (hypothesis/reading-query-embedding.ts): a refusal sends nothing and the meaning door answers NOT_COVERED -
//     the reply goes on without it, never refused.
//   - The REPLY MODEL, and the Shared World and Public World roles, are NOT bound to this consent (each service's consent is
//     independent: refusing analysis never blocks ordinary conversation). No disclosure in force names their provider (the
//     consent catalogue, the voice consent's rows K-01 ... K-15, the Shared / Public permission copy, and no terms or privacy
//     surface exists: QAN-BL-AI-01), so nothing can be bound for them without inventing a consent: a reported blocking gap,
//     the paths unchanged (both providers stay SYNTHETIC_ONLY and are refused by a production process).
//   - What the reply CARRIES is bound: the person's ANALYSED knowledge (Readings, Memories formed by analysis, retrieval
//     results) reaches the reply provider only when the cognitive-analysis consent in force names it - one coverage read per
//     turn at the foreground gatherer (CognitionGateService.replyKnowledgeCovered, over 0257's answer); not covered, the
//     reply goes on without it (the NOT_COVERED door; only Memories that are not analysis-produced, 0260 over 0237's rule).
//   - A refusal is its OWN outcome, PROVIDER_NOT_COVERED, never a technical failure: the adapters report it so
//     (structured-brain-client.ts isBrainProviderNotCovered), the cognition gate records it so, and 0260 keeps it out of
//     the automatic HELD count (0241 / 0259).

/** The answer of the database (0257), per person and provider. */
export interface CognitiveProviderCoverage {
  covered(userId: string, provider: BrainProvider): Promise<boolean>;
}

export type CognitiveProviderRefusal = 'NOT_COVERED' | 'UNATTRIBUTED' | 'COVERAGE_UNAVAILABLE';

/** The reason code of a consent refusal wherever it is recorded (decision records, 0260; the adapters' own code). */
export const PROVIDER_NOT_COVERED = 'PROVIDER_NOT_COVERED';

/** Raised BEFORE the provider is called. It carries no request content. */
export class CognitiveProviderNotCoveredError extends Error {
  constructor(readonly provider: BrainProvider, readonly refusal: CognitiveProviderRefusal) {
    super(`Cognitive analysis through ${provider} is refused (${refusal}): the consent in force does not cover it.`);
    this.name = 'CognitiveProviderNotCoveredError';
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu;

/** The service-role read of 0257's `server_cognitive_provider_covered_v1`; anything but a boolean is no answer. */
export function supabaseCognitiveProviderCoverage(api: Pick<SupabaseServiceRoleApiService, 'rpc'>): CognitiveProviderCoverage {
  return {
    async covered(userId, provider) {
      const answer = await api.rpc<unknown>('server_cognitive_provider_covered_v1', { p_user_id: userId, p_provider: provider });
      if (typeof answer !== 'boolean') throw new Error('COGNITIVE_PROVIDER_COVERAGE_INTEGRITY');
      return answer;
    },
  };
}

let production: CognitiveProviderCoverage | undefined;

/** The production coverage, created on first use (never at import: no credential is read by starting the API). */
export function productionCognitiveProviderCoverage(): CognitiveProviderCoverage {
  production ??= supabaseCognitiveProviderCoverage(new SupabaseServiceRoleApiService());
  return production;
}

/** Resolves when the attributed person's consent in force names `provider`; throws CognitiveProviderNotCoveredError otherwise. */
export async function requireCognitiveProviderCoverage(provider: BrainProvider, coverage: CognitiveProviderCoverage): Promise<void> {
  const userId = currentAiUsageAttribution()?.userId;
  if (userId === undefined || !UUID.test(userId)) throw new CognitiveProviderNotCoveredError(provider, 'UNATTRIBUTED');
  let covered: boolean;
  try {
    covered = await coverage.covered(userId, provider);
  } catch {
    throw new CognitiveProviderNotCoveredError(provider, 'COVERAGE_UNAVAILABLE');
  }
  if (covered !== true) throw new CognitiveProviderNotCoveredError(provider, 'NOT_COVERED');
}

/**
 * Whether a failure is a consent refusal of this binding, however it was wrapped: the refusal itself, or an adapter's /
 * a wrapper's error carrying PROVIDER_NOT_COVERED (its `code` or `providerCode`), along the cause chain. Identity and
 * codes only; no message text is read.
 */
export function isCognitiveProviderNotCovered(error: unknown): boolean {
  for (let current: unknown = error, depth = 0; current instanceof Error && depth < 6; current = current.cause, depth += 1) {
    if (isBrainProviderNotCovered(current)) return true;
    const carried = current as { code?: unknown; providerCode?: unknown };
    if (carried.code === PROVIDER_NOT_COVERED || carried.providerCode === PROVIDER_NOT_COVERED) return true;
  }
  return false;
}

/** A cognitive-analysis structured brain: every attempt asks the consent first (`coverage` resolved at the call). */
export function bindStructuredBrainToConsent(
  client: StructuredBrainClient,
  provider: BrainProvider,
  coverage: () => CognitiveProviderCoverage,
): StructuredBrainClient {
  return {
    async complete(request: StructuredBrainRequest, options: StructuredBrainCallOptions): Promise<StructuredBrainCompletion> {
      await requireCognitiveProviderCoverage(provider, coverage());
      return client.complete(request, options);
    },
  };
}

/**
 * The knowledge / Reading index embedder and the turn's query embedder (OpenAI text-embedding-3-small): every call asks the
 * consent first (G2 Closure §3: the query embedding is the reply's knowledge retrieval, bound to this consent's providers).
 */
export function bindReadingEmbedderToConsent(
  embedder: ReadingEmbedder,
  coverage: () => CognitiveProviderCoverage = productionCognitiveProviderCoverage,
): ReadingEmbedder {
  return {
    configuration: embedder.configuration,
    async embed(texts, options) {
      await requireCognitiveProviderCoverage('OPENAI', coverage());
      return embedder.embed(texts, options);
    },
  };
}
