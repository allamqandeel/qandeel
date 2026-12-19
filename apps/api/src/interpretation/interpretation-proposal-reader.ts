// ISR-01 Stage 2 (WP2.1) - the provider-neutral reader of an interpretation answer.
//
// The same posture as `conversational-focus/focus-resolution-proposal-reader.ts`: every adapter hands its provider's answer
// TEXT here, and this file reads the JSON object and nothing more. It refuses - as INVALID_STRUCTURED_OUTPUT, so the
// caller asks once more - only an answer that is not one JSON object at all (empty, truncated, prose, an array). Every
// field of the object is still untrusted: the validator (`interpretation-validator.ts`) checks each proposal on its own,
// so one unusable proposal never costs its neighbours (CA-07).

import { InterpretationProviderError, type InterpretationProposal } from './interpretation.types';

/** A generous bound on answer text; the role's output bound is far below it. */
export const MAX_INTERPRETATION_ANSWER_CHARS = 400_000;

const FENCE = /^\s*```(?:json)?\s*([\s\S]*?)\s*```\s*$/i;

/**
 * Reads one provider answer into an UNTRUSTED proposal envelope. The returned value is typed as a proposal for the
 * validator's signature only: no field of it is trusted until the validator has checked it.
 */
export function readInterpretationProposal(content: unknown): InterpretationProposal {
  if (typeof content !== 'string' || content.length === 0 || content.length > MAX_INTERPRETATION_ANSWER_CHARS) {
    throw new InterpretationProviderError('INVALID_STRUCTURED_OUTPUT');
  }
  const fenced = FENCE.exec(content);
  let parsed: unknown;
  try {
    parsed = JSON.parse(fenced ? fenced[1] : content);
  } catch {
    throw new InterpretationProviderError('INVALID_STRUCTURED_OUTPUT');
  }
  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new InterpretationProviderError('INVALID_STRUCTURED_OUTPUT');
  }
  return parsed as InterpretationProposal;
}
