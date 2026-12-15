// INTEL-SEMANTIC-REVIEW-01 ARC 1, B-4 - the writers' side of the sensitive-inference check (cognition/sensitive-inference.ts):
// the content-free decision record of each refusal and the Retrieval-Key filter. Codes and ids only; nothing is logged.
import type { CognitionGateService } from './cognition-gate.service';
import type { CognitiveResponsibility } from './cognition.types';
import { SENSITIVE_INFERENCE_REASON, SENSITIVE_INFERENCE_RULE_VERSION, sensitiveInferenceNotStated } from './sensitive-inference';

/** The decision kind of every sensitive-inference refusal at formation (0235's decision records). */
export const SENSITIVE_INFERENCE_DECISION_KIND = 'SENSITIVE_INFERENCE_CHECK';

/**
 * Records `count` refusals (one content-free record each: responsibility, the person's current mode, REJECTED,
 * SENSITIVE_INFERENCE_NOT_STATED, the rule version). Best effort: a record that cannot be written never blocks the writer
 * (the refusal itself already happened before storage) and nothing about it is logged.
 */
export async function recordSensitiveInferenceRejections(
  cognition: Pick<CognitionGateService, 'mode' | 'recordDecision'> | undefined,
  userId: string,
  responsibility: CognitiveResponsibility,
  count: number,
): Promise<void> {
  if (!cognition || !Number.isSafeInteger(count) || count < 1) return;
  try {
    const mode = await cognition.mode(userId, responsibility);
    for (let index = 0; index < Math.min(count, 16); index += 1) {
      await cognition.recordDecision(userId, {
        responsibility, mode, decisionKind: SENSITIVE_INFERENCE_DECISION_KIND, outcome: 'REJECTED',
        reasonCode: SENSITIVE_INFERENCE_REASON, promptVersion: SENSITIVE_INFERENCE_RULE_VERSION,
      });
    }
  } catch {
    // content-free and best effort: nothing to log.
  }
}

/** The proposed Retrieval Keys without those naming a sensitive matter the grounding does not state (shape untouched). */
export function sensitiveFreeRetrievalKeys(proposedKeys: unknown, grounding: readonly string[]): unknown {
  if (!Array.isArray(proposedKeys)) return proposedKeys;
  return proposedKeys.filter((key) => typeof key !== 'string' || !sensitiveInferenceNotStated([key], grounding));
}
