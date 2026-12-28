// ISR-01, the final focused package (0315; Product Owner, 2026-12-27; a declared re-anchor): for the earlier verifiers that pin a rule 0315 changes.
//   what the person tells of someone in their life may support an understanding of them: the standing NOT_SELF is no longer given;
//   what was well supported can be held with less certainty: one edge more, SUPPORTED -> ACTIVE.

/** Whether 0315 is applied on the database `rows(sql)` reads. */
export async function sharedCorrections0315Applied(rows) {
  const [r] = await rows("SELECT to_regprocedure('cognition_private.evidence_now_v1(uuid, text[])') IS NOT NULL AS applied");
  return r.applied === true;
}

const NOT_SELF = `      WHEN m.status IN ('ACTIVE','EXPIRED') AND m.source IN ('USER_STATED','USER_CONFIRMED','MACHINE_ASR') AND m.type <> 'DERIVED_INSIGHT' AND a.subject = 'OTHER' THEN 'NOT_SELF'\n`;
const UNATTRIBUTED = `      WHEN m.status IN ('ACTIVE','EXPIRED') AND m.source IN ('USER_STATED','USER_CONFIRMED','MACHINE_ASR') AND m.type <> 'DERIVED_INSIGHT' AND a.subject IS NULL THEN 'UNATTRIBUTED'\n`;
const CURRENT = "a.subject IN ('SELF','OTHER') THEN 'CURRENT' -- ISR-01 (0315)";
/** The evidence standing as it was before 0315: exactly its two counted edits undone, nothing else. */
export function before0315Standing(body) {
  if (!body.includes(CURRENT)) return body;
  for (const text of [UNATTRIBUTED, CURRENT]) if (body.split(text).length !== 2) throw new Error('0315 is not the edit this anchor knows');
  return body.replace(UNATTRIBUTED, () => NOT_SELF + UNATTRIBUTED).replace(CURRENT, () => "a.subject = 'SELF' THEN 'CURRENT'");
}
