import { Logger } from '@nestjs/common';
import { currentAiUsageAttribution } from '../ai-usage/ai-usage-attribution';
import { SupabaseServiceRoleApiService } from '../conversation/supabase-service-role-api.service';
import { selectBrainProvider, type BrainProvider, type BrainRoleConsent } from './brain-provider';
import { PROVIDER_NOT_COVERED } from './cognitive-provider-binding';
import type { ModelRouter } from './model-router.types';
import type { StructuredBrainCallOptions, StructuredBrainClient, StructuredBrainCompletion, StructuredBrainRequest } from './structured-brain-client';
import type { ProviderDisclosureService } from './provider-disclosure-text';

// INTEL-SEMANTIC-REVIEW-01 (ISR-01) ARC 1, G2 Final Acceptance Directions (2026-12-15), item AI-01 (QAN-BL-AI-01): EACH
// REMAINING PROVIDER PATH IS BOUND TO ITS OWN DISCLOSURE BEFORE DATA IS SENT.
//
// Three services send a person's data to the selected brain provider (MODEL_PROVIDER: OpenAI or DeepSeek) and were bound to
// no consent (d2's reported gap, 0260): the REPLY (the written reply, the voice-note reply and the live call's reply), the
// SHARED_WORLD (ANDEEL's Shared reply and the SHARED_* roles) and the PUBLIC_WORLD (the Public ANDEEL reply and the
// PUBLIC_SEMANTIC_INTERPRETATION role). Migration 0265 keeps one versioned disclosure per service, naming its providers, and
// the person's agreement, and answers per person, service and provider: does the disclosure in force - the CURRENT text,
// which the person agreed to - name this provider? (`server_provider_disclosure_covered_v1`; for SHARED_WORLD every current
// member of the World too.)
//
// This module asks it BEFORE every send of those services:
//   - the Shared and Public structured roles: at the one structured-brain composition (structured-brain.factory.ts);
//   - the Shared reply and the Public reply: around their router (shared-world.module.ts, public-reply-model-router.ts);
//   - the Personal reply: the turn's ONE reply-disclosure read (ProviderDisclosureGateService.replyGate), launched where the
//     turn already launches its gather. The written / voice-note turn awaits it right before the router; the live call reads
//     it WITHOUT a new await (d2's pattern: settled covered, or refused - fail-closed), so the call's queue order, permits and
//     latency rules are unchanged.
// Not covered: no request is sent, the outcome is PROVIDER_NOT_COVERED (0260's class), never a technical failure; nothing is
// recorded as a cognitive failure, so nothing can count toward HELD. No answer (or no person): refused as a TECHNICAL failure
// (fail-closed), never classified as a consent refusal.
//
// Independence: none of these asks the cognitive-analysis consent (cognitive-provider-binding.ts) - refusing analysis never
// blocks the reply, and the reply's disclosure never grants analysis.
//
// Until a text is installed for a service (0265 installs NONE: the texts are PROPOSED), the database answers covered for any
// known provider: behaviour is unchanged apart from the one read. A provider that is not selected at all is not asked about:
// the router refuses on its own, exactly as before (nothing can be sent without a provider).

/** The answer of the database (0265), per person, service and provider (and, for SHARED_WORLD, the World). */
export interface ProviderDisclosureCoverage {
  covered(userId: string, service: ProviderDisclosureService, provider: BrainProvider, worldId?: string): Promise<boolean>;
}

export type ProviderDisclosureRefusal = 'NOT_COVERED' | 'UNATTRIBUTED' | 'COVERAGE_UNAVAILABLE';

/** The technical class of a refusal with no answer (never counted as a consent refusal). */
export const PROVIDER_DISCLOSURE_UNAVAILABLE = 'PROVIDER_DISCLOSURE_UNAVAILABLE';

/** Raised BEFORE the provider is called. It carries no request content. `code` is the outcome's class. */
export class ProviderDisclosureRefusedError extends Error {
  readonly code: typeof PROVIDER_NOT_COVERED | typeof PROVIDER_DISCLOSURE_UNAVAILABLE;

  constructor(readonly service: ProviderDisclosureService, readonly provider: BrainProvider, readonly refusal: ProviderDisclosureRefusal) {
    super(`${service} through ${provider} is refused (${refusal}) before any data is sent.`);
    this.name = 'ProviderDisclosureRefusedError';
    this.code = refusal === 'NOT_COVERED' ? PROVIDER_NOT_COVERED : PROVIDER_DISCLOSURE_UNAVAILABLE;
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

/** Whether a failure is this binding's CONSENT refusal (PROVIDER_NOT_COVERED), along the cause chain. Codes only. */
export function isProviderDisclosureNotCovered(error: unknown): boolean {
  for (let current: unknown = error, depth = 0; current instanceof Error && depth < 6; current = current.cause, depth += 1) {
    if (current instanceof ProviderDisclosureRefusedError) return current.code === PROVIDER_NOT_COVERED;
  }
  return false;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu;
const logger = new Logger('ProviderDisclosure');

/** The service-role read of 0265's `server_provider_disclosure_covered_v1`; anything but a boolean is no answer. */
export function supabaseProviderDisclosureCoverage(api: Pick<SupabaseServiceRoleApiService, 'rpc'>): ProviderDisclosureCoverage {
  return {
    async covered(userId, service, provider, worldId) {
      const answer = await api.rpc<unknown>('server_provider_disclosure_covered_v1', {
        p_user_id: userId, p_service: service, p_provider: provider, p_world_id: service === 'SHARED_WORLD' && worldId !== undefined ? worldId : null,
      });
      if (typeof answer !== 'boolean') throw new Error('PROVIDER_DISCLOSURE_COVERAGE_INTEGRITY');
      return answer;
    },
  };
}

let production: ProviderDisclosureCoverage | undefined;

/** The production coverage, created on first use (never at import: no credential is read by starting the API). */
export function productionProviderDisclosureCoverage(): ProviderDisclosureCoverage {
  production ??= supabaseProviderDisclosureCoverage(new SupabaseServiceRoleApiService());
  return production;
}

/** Records a refusal by class only (service, provider, refusal): never a person, never content. */
function refused(service: ProviderDisclosureService, provider: BrainProvider, refusal: ProviderDisclosureRefusal): ProviderDisclosureRefusedError {
  const error = new ProviderDisclosureRefusedError(service, provider, refusal);
  logger.warn(`provider send refused before any data: ${error.code} (${service}, ${provider}, ${refusal})`);
  return error;
}

/** Asks the coverage for one person; resolves when covered, throws the classified refusal otherwise. */
export async function requireProviderDisclosure(
  service: ProviderDisclosureService, provider: BrainProvider, coverage: ProviderDisclosureCoverage, userId: string | undefined, worldId?: string,
): Promise<void> {
  if (userId === undefined || !UUID.test(userId) || (worldId !== undefined && !UUID.test(worldId))) throw refused(service, provider, 'UNATTRIBUTED');
  let covered: boolean;
  try {
    covered = await coverage.covered(userId, service, provider, worldId);
  } catch {
    throw refused(service, provider, 'COVERAGE_UNAVAILABLE');
  }
  if (covered !== true) throw refused(service, provider, 'NOT_COVERED');
}

/**
 * The same check for the attributed work in progress (AI-COST-01's scope: the payer and, for Shared work, the World). The
 * coverage is resolved here: one that cannot be composed is no answer (a technical refusal, fail-closed).
 */
export async function requireAttributedProviderDisclosure(
  service: ProviderDisclosureService, provider: BrainProvider, coverage: () => ProviderDisclosureCoverage,
): Promise<void> {
  const attribution = currentAiUsageAttribution();
  let resolved: ProviderDisclosureCoverage;
  try {
    resolved = coverage();
  } catch {
    throw refused(service, provider, 'COVERAGE_UNAVAILABLE');
  }
  return requireProviderDisclosure(service, provider, resolved, attribution?.userId, service === 'SHARED_WORLD' ? attribution?.sourceWorldId : undefined);
}

/** The disclosure that governs a structured role's provider call; null for COGNITIVE_ANALYSIS (0257's own binding). */
export function disclosureServiceOfRole(consent: BrainRoleConsent): ProviderDisclosureService | null {
  return consent === 'COGNITIVE_ANALYSIS' ? null : consent;
}

/** A Shared / Public structured brain: every attempt asks the disclosure first (`coverage` resolved at the call). */
export function bindStructuredBrainToDisclosure(
  client: StructuredBrainClient,
  service: ProviderDisclosureService,
  provider: BrainProvider,
  coverage: () => ProviderDisclosureCoverage,
): StructuredBrainClient {
  return {
    async complete(request: StructuredBrainRequest, options: StructuredBrainCallOptions): Promise<StructuredBrainCompletion> {
      await requireAttributedProviderDisclosure(service, provider, coverage);
      return client.complete(request, options);
    },
  };
}

/**
 * A reply router of the Shared or Public World: every generation (and stream) asks the disclosure first, for the provider
 * the ONE reply selection names at that moment. No provider selected: nothing is asked and the router refuses on its own.
 */
export function bindModelRouterToDisclosure(
  router: ModelRouter,
  service: ProviderDisclosureService,
  coverage: () => ProviderDisclosureCoverage = productionProviderDisclosureCoverage,
  environment: NodeJS.ProcessEnv = process.env,
): ModelRouter {
  const check = async (): Promise<void> => {
    const provider = selectedReplyProvider(environment);
    if (provider !== null) await requireAttributedProviderDisclosure(service, provider, coverage);
  };
  const stream = router.stream;
  return {
    generate: async (request, options) => { await check(); return router.generate(request, options); },
    ...(stream ? { stream: async (request, options) => { await check(); return stream.call(router, request, options); } } : {}),
  };
}

/** The reply provider the one selection names, or null when none is selected (the router then refuses on its own). */
export function selectedReplyProvider(environment: NodeJS.ProcessEnv = process.env): BrainProvider | null {
  try {
    return selectBrainProvider(environment);
  } catch {
    return null;
  }
}

/** The turn's reply-disclosure answer. COVERED also stands for "no provider selected" (nothing can be sent). */
export type ReplyDisclosureAnswer = 'COVERED' | 'NOT_COVERED' | 'UNAVAILABLE';

/** ISR-01 AI-01: one Personal turn's ONE reply-disclosure read (ProviderDisclosureGateService.replyGate). */
export interface ReplyDisclosureGate {
  /** The single read; it never rejects. */
  readonly answer: Promise<ReplyDisclosureAnswer>;
  /** WITHOUT waiting: the settled answer, or PENDING (the call path waits briefly for a pending one, then refuses: fail-closed). */
  now(): ReplyDisclosureAnswer | 'PENDING';
  /** Waits for the answer (already in flight) and throws the classified refusal unless COVERED. */
  require(): Promise<void>;
}

/** Builds the turn's gate over one coverage read, launched NOW. */
export function replyDisclosureGate(
  userId: string,
  coverage: ProviderDisclosureCoverage,
  environment: NodeJS.ProcessEnv = process.env,
): ReplyDisclosureGate {
  const provider = selectedReplyProvider(environment);
  let settled: ReplyDisclosureAnswer | 'PENDING' = 'PENDING';
  const answer: Promise<ReplyDisclosureAnswer> = provider === null
    ? Promise.resolve('COVERED')
    : requireProviderDisclosure('REPLY', provider, coverage, userId).then(
      () => 'COVERED' as const,
      (error: unknown) => (isProviderDisclosureNotCovered(error) ? 'NOT_COVERED' as const : 'UNAVAILABLE' as const));
  void answer.then((value) => { settled = value; });
  return {
    answer,
    now: () => settled,
    async require() {
      const value = await answer;
      if (value === 'COVERED' || provider === null) return;
      throw new ProviderDisclosureRefusedError('REPLY', provider, value === 'NOT_COVERED' ? 'NOT_COVERED' : 'COVERAGE_UNAVAILABLE');
    },
  };
}
