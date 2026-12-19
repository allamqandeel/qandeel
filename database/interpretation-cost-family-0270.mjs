// INTEL-SEMANTIC-REVIEW-01 ARC 1 Stage 2 (migration 0270): the two feature families 0270 admits, and the probe that tells an
// earlier verifier whether 0270 is applied. Every earlier verifier that pins the exact family list adds exactly these two,
// and nothing else, once the probe answers true (0270's own verifier proves them admitted and an unknown family refused).
export const INTERPRETATION_FAMILIES = Object.freeze(['INTERPRETATION', 'CONSOLIDATION']);

// One row, one boolean column `interpretation`: whether 0270's writer marker exists.
export const INTERPRETATION_COST_PROBE = "SELECT to_regprocedure('cognition_private.interpretation_writer_v1()') IS NOT NULL AS interpretation";
