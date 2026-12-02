/**
 * INTEL-RECOVERY-01 (QRE-01 P1): what kind of failure stopped an analysis, provider-neutrally.
 *
 * Before this, every rejection - an outage, a slow answer, an answer QANDEEL could not use, a broken input - was reported
 * as PROVIDER_UNAVAILABLE, so a deterministic rejection was retried as if the provider were down, forever. The class
 * decides what happens next:
 *
 *   PROVIDER_UNREACHABLE  the provider could not be reached (unpaid): wait and ask again, as long as it takes.
 *   PROVIDER_TIMEOUT      the provider was reached and did not answer in time (paid): bounded attempts.
 *   PROVIDER_REJECTED     the provider answered with an error or an answer that cannot be used (paid): bounded attempts.
 *   INTERNAL              QANDEEL refused its own input (a defect, never the provider's): bounded attempts.
 *   STALE                 the context moved under the evaluation twice: bounded attempts.
 *   STRUCTURAL            a stored state is not whole (integrity): the item is abandoned, as before.
 *   DEFERRED              no capacity or a foreground deadline: nothing was asked; ask again later.
 *   TRANSPORT             the database or the network between: ask again later.
 *
 * After the bounded attempts of a paid class (`PROVIDER_FREE_AFTER`), the analysis completes PROVIDER_FREE: the turn is
 * kept whole and recorded as uncertain - never lost, never blocking the session's order, never an endless paid retry.
 * Only codes are produced here; never content.
 */
import { ConversationThreadIntegrityError } from '../thread-establishment/conversation-thread-runtime.types';
import { ConversationThreadLifecycleIntegrityError } from '../thread-lifecycle/conversation-thread-lifecycle-runtime.types';
import { ConversationSemanticIntegrityError, ConversationSemanticUnavailableError } from './conversation-semantic-runtime.types';

/** INTEL-RECOVERY-01: how one analysis runs - asking the providers, or completing provider-free (kept whole, uncertain). */
export type SemanticAnalysisMode = 'PROVIDER' | 'PROVIDER_FREE';

export const SEMANTIC_FAILURE_CLASSES = [
  'PROVIDER_UNREACHABLE', 'PROVIDER_TIMEOUT', 'PROVIDER_REJECTED', 'STRUCTURAL', 'INTERNAL', 'DEFERRED', 'STALE', 'TRANSPORT',
] as const;
export type SemanticFailureClass = (typeof SEMANTIC_FAILURE_CLASSES)[number];

/** The classes whose repetition costs money or cannot succeed by waiting: completed provider-free after the bound. */
export const PROVIDER_FREE_AFTER: ReadonlySet<SemanticFailureClass> = new Set(['PROVIDER_TIMEOUT', 'PROVIDER_REJECTED', 'INTERNAL', 'STALE']);

/**
 * INTEL-RECOVERY-01: the attempts asked of a provider before a paid or internal failure is completed provider-free - the
 * ONE bound for the call analysis queue and for a written exchange alike (the call queue's 0191 max attempts is 3).
 */
export const PAID_SEMANTIC_ATTEMPTS = 3;

/**
 * S8B-05 CP3: the reason of a permanent integrity failure of an establishment, or null for anything else (an outage, a
 * stale context, an ordering refusal). The reused Thread-layer mappers report theirs in their own classes; the call
 * analysis worker asks here, so it reaches the Thread layer only through the establishment service's module.
 */
export function establishmentIntegrityReason(error: unknown): string | null {
  if (error instanceof ConversationSemanticIntegrityError || error instanceof ConversationThreadIntegrityError
    || error instanceof ConversationThreadLifecycleIntegrityError) {
    return String((error as { reason?: unknown }).reason ?? error.name);
  }
  return null;
}

/** The provider-neutral error code carried by a provider error (`code`) or by the rejection that wraps it (`providerCode`). */
export function providerCodeOf(error: unknown): string | null {
  for (let current: unknown = error, depth = 0; current instanceof Error && depth < 4; current = current.cause, depth += 1) {
    const carried = (current as { providerCode?: unknown }).providerCode;
    if (typeof carried === 'string') return carried;
    const code = (current as { code?: unknown }).code;
    if (typeof code === 'string' && /ProviderError$/u.test(current.name)) return code;
  }
  return null;
}

export function semanticFailureClass(error: unknown): SemanticFailureClass {
  if (establishmentIntegrityReason(error) !== null) return 'STRUCTURAL';
  if (!(error instanceof ConversationSemanticUnavailableError)) return 'TRANSPORT';
  switch (error.reason) {
    case 'STALE_CONTEXT_RETRY_EXHAUSTED': return 'STALE';
    case 'FOREGROUND_WORK_DEFERRED':
    case 'FOREGROUND_DEADLINE_EXHAUSTED':
    case 'BACKGROUND_CAPACITY_DEFERRED': return 'DEFERRED';
    case 'TRANSPORT_UNAVAILABLE': return 'TRANSPORT';
    case 'SEMANTIC_INPUT_REJECTED': return 'INTERNAL';
    case 'PROVIDER_UNAVAILABLE': {
      const code = providerCodeOf(error.cause);
      if (code === 'UNAVAILABLE') return 'PROVIDER_UNREACHABLE';
      if (code === 'TIMEOUT') return 'PROVIDER_TIMEOUT';
      return 'PROVIDER_REJECTED';
    }
    default: return 'TRANSPORT';
  }
}

const CODE = /^[A-Z][A-Z0-9_]{0,63}$/u;
/** At most 64 distinct content-free codes, in first-seen order; anything that is not a code is dropped. */
export function diagnosticCodes(codes: Iterable<string>): string[] {
  const out: string[] = [];
  for (const code of codes) {
    const clipped = code.slice(0, 64);
    if (CODE.test(clipped) && !out.includes(clipped)) out.push(clipped);
    if (out.length === 64) break;
  }
  return out;
}
