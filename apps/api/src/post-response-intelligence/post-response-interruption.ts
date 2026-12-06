import { AiProviderCallAccountingUnavailableError } from '../ai-usage/ai-provider-call-accounting';
import { HypothesisCandidateGeneratorError } from '../hypothesis/hypothesis-candidate-generator-provider.types';
import { HypothesisEvidenceAssociationProviderError } from '../hypothesis/hypothesis-evidence-association-provider.types';
import { HypothesisIntentExtractionProviderError } from '../hypothesis/hypothesis-intent-extraction-provider.types';
import { PersonalUnderstandingCaptureProviderError } from '../personal-understanding/personal-understanding.types';
import { PostResponseDatabaseError } from './post-response-database-error';

/**
 * CTKL-01 C-16 (review F1): whether a failure inside a claimed post-response effect is a GENUINE interruption - its
 * outcome unknown, so the bounded recovery may run the effect once more - or a typed, deterministic failure that the
 * same request would repeat, which quarantines the execution at once at the effect's own stage with no second request.
 *
 * Decided only from the typed errors the providers and the Data API boundary already produce, never from message text:
 *   recoverable  a provider's TIMEOUT or UNAVAILABLE (the adapters' own transient classification: a connection failure,
 *                a rate limit, an overloaded or unavailable service, the request's deadline - never a refused credential
 *                or an exhausted balance); the AI-COST accounting being unavailable before any request; a Data API round
 *                trip that was LOST (PostResponseDatabaseError UNAVAILABLE).
 *   terminal     everything else: a provider's INVALID_STRUCTURED_OUTPUT or PROVIDER_ERROR, a database refusal (22023,
 *                55000, a 4xx answer: PostResponseDatabaseError REFUSED), a malformed answer, a validation failure, any
 *                untyped error.
 * Process death and a stall need no classification: the next delivery finds the effect CLAIMED.
 */
export function isRecoverableInterruption(error: unknown): boolean {
  if (error instanceof PostResponseDatabaseError) return error.failure === 'UNAVAILABLE';
  if (error instanceof AiProviderCallAccountingUnavailableError) return true;
  if (error instanceof HypothesisCandidateGeneratorError
    || error instanceof HypothesisEvidenceAssociationProviderError
    || error instanceof PersonalUnderstandingCaptureProviderError
    // CTKL-01 Task 6 (PO-A1): the Intent extraction now surfaces its transport failures too (it used to settle them as a
    // durable NOT_AUTHORIZED), as the capture does (it used to settle them as NO_UNDERSTANDING_RECORDED).
    || error instanceof HypothesisIntentExtractionProviderError) {
    return error.code === 'TIMEOUT' || error.code === 'UNAVAILABLE';
  }
  return false;
}
