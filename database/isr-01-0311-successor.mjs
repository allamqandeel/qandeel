// ISR-01 Stage 7 (migration 0311, CA-S7-12): what the evidence projection of earlier migrations became. One declared edit, here once, for the
// verifiers that compare a live body with the migration that wrote it: the condition that turned away what has passed is gone, and nothing else.
import assert from 'node:assert/strict';
const CONDITION = /\n[ ]+AND \(memory\.expires_at IS NULL OR memory\.expires_at>p_now\)/gu;
export const growthApplied = async (rows) => (await rows("SELECT to_regprocedure('cognition_private.first_said_at_v1(uuid,uuid)') IS NOT NULL AS present"))[0].present;
export const successorOf0311 = (body) => {
  assert.equal((body.match(CONDITION) ?? []).length, 1, 'the condition 0311 removes stands once in the body it changed');
  return body.replace(CONDITION, '');
};
/** The Memory-control finalize as it stood before 0311's two declared edits: the target may have passed; its correction has passed too. */
export const before0311Finalize = (src) => {
  const carried = /\n[ ]+PERFORM cognition_private\.carry_passed_v1\([^\n]*-- ISR-01 \(0311\)/gu;
  if (!src.includes('carry_passed_v1')) return src;
  assert.equal((src.match(carried) ?? []).length, 1, '0311 carries what passed once');
  assert.equal(src.split("IF target.status<>'ACTIVE' THEN").length - 1, 1, '0311 opened the one target check');
  return src.replace(carried, '').replace("IF target.status<>'ACTIVE' THEN", "IF NOT (target.status='ACTIVE' AND (target.expires_at IS NULL OR target.expires_at>CURRENT_TIMESTAMP)) THEN");
};
/** The reliance core as it stood before 0311: only what is current supported a Reading. */
export const before0311Reliance = (src) => src.replace("l.standing IN ('CURRENT', 'LAPSED')) AS current_support", "l.standing = 'CURRENT') AS current_support");
