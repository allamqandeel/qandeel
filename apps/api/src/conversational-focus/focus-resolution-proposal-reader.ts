// INTEL-RECOVERY-01 - the provider-neutral reader of a focus-resolution answer.
//
// Supersedes the exact-key, fail-on-first-deviation parser that lived inside the DeepSeek adapter
// (`parseFocusResolutionOutput`, retired). Every adapter hands its provider's answer TEXT here; nothing in this file knows
// a provider. It reads the JSON object and nothing more: one unexpected key, one out-of-vocabulary value or one
// mis-counted occurrence no longer discards the whole interpretation. Element-level repair is the normaliser's job
// (`focus-resolution-validator.ts`), which treats every field as untrusted `unknown` and records what it repaired.
//
// What this reader still refuses - as INVALID_STRUCTURED_OUTPUT, so the evaluator asks once more and otherwise records the
// unit as uncertain - is an answer that is not one JSON object at all (empty, truncated, prose, an array).

import { FocusResolutionProviderError, type FocusResolutionProposal } from './focus-resolution-provider.types';

/** A generous bound on answer text; a 4 096-token answer is far below it. */
export const MAX_FOCUS_ANSWER_CHARS = 400_000;

const FENCE = /^\s*```(?:json)?\s*([\s\S]*?)\s*```\s*$/i;

/**
 * Reads one provider answer into an UNTRUSTED proposal envelope. The returned value is typed as a proposal for the
 * normaliser's signature only: no field of it is trusted until the normaliser has checked it.
 */
export function readFocusResolutionProposal(content: unknown): FocusResolutionProposal {
  if (typeof content !== 'string' || content.length === 0 || content.length > MAX_FOCUS_ANSWER_CHARS) {
    throw new FocusResolutionProviderError('INVALID_STRUCTURED_OUTPUT');
  }
  const fenced = FENCE.exec(content);
  let parsed: unknown;
  try {
    parsed = JSON.parse(fenced ? fenced[1] : content);
  } catch {
    throw new FocusResolutionProviderError('INVALID_STRUCTURED_OUTPUT');
  }
  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new FocusResolutionProviderError('INVALID_STRUCTURED_OUTPUT');
  }
  return parsed as FocusResolutionProposal;
}
