// INTEL-SEMANTIC-REVIEW-01 ARC 1 G2 Closure (§6A / §4, migration 0262): the declared edits 0262 makes to live definitions,
// read from the migration text itself. Used by verify-migration-0262 to re-derive the pre-0262 bodies (compared with the live
// ones on fixture worlds), and by earlier verifiers that pin, needle or re-derive a definition 0262 edits, as a declared
// re-anchor (the pinned body plus exactly 0262's counted edits, nothing else).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
// RE-ANCHORED by ANDEEL FULL IDENTITY MIGRATION-01 (0279, declared): historical migration text is read under the live identity
// (asLive: the 0279 name map once 0279 is applied, unchanged before), so it compares with the renamed live catalogue.
import { asLive } from './andeel-identity-0279.mjs';

export const MIGRATION_0262 = '0262_intel_semantic_review_01_derived_bar_held_repair_v1.sql';
const TEXT = asLive(readFileSync(new URL(`./migrations/${MIGRATION_0262}`, import.meta.url), 'utf8').replace(/\r\n/gu, '\n'));

export const RESTING_0262 = 'cognition_private.readings_resting_on_barred_memories_v1(uuid)';
export const STEP_0262 = 'cognition_private.erasure_step_v1(cognition_private.erasure_runs,integer)';
export const RUN_0262 = 'cognition_private.erase_run_v1(uuid,integer)';

/** Whether 0262 is applied on the database `rows(sql)` reads. */
export async function derivedBar0262Applied(rows) {
  const [r] = await rows("SELECT to_regclass('cognition_private.operator_repair_reviews') IS NOT NULL AS applied");
  return r.applied === true;
}

/** Every function 0262 edits, by the exact signature its edit statement names, in the migration's order. */
export const EDITED_0262 = Object.freeze([...TEXT.matchAll(/^SELECT pg_temp\.isr01_0262_edit\('([^']+)'/gmu)].map((m) => m[1]));

/** 0262's declared edits of the function `signature` (as written in the migration): [{ count, from, to }]. */
export function declaredEdits0262(signature) {
  const head = `SELECT pg_temp.isr01_0262_edit('${signature}', jsonb_build_array(`;
  const start = TEXT.indexOf(head);
  if (start < 0) return [];
  assert.equal(TEXT.indexOf(head, start + 1), -1, `0262 edits ${signature} in one statement`);
  const block = TEXT.slice(start, TEXT.indexOf('$e$)));', start) + '$e$)'.length);
  return [...block.matchAll(/jsonb_build_object\('count', (\d+),\s*'from', \$e\$([\s\S]*?)\$e\$,\s*'to', \$e\$([\s\S]*?)\$e\$\)/gu)]
    .map((m) => ({ count: Number(m[1]), from: m[2], to: m[3] }));
}

const replaceCounted = (text, from, to, count, label) => {
  assert.equal(text.split(from).length - 1, count, `${label}: matches ${count} time(s)`);
  return text.split(from).join(to);
};

/** `body` with 0262's declared edits of `signature` applied. */
export function forward0262(body, signature) {
  let out = body.replace(/\r\n/gu, '\n');
  for (const e of declaredEdits0262(signature)) out = replaceCounted(out, e.from, e.to, e.count, `${signature} forward 0262`);
  return out;
}

/** `body` (a live, edited definition) with 0262's edits undone, last first: the definition as it was before 0262. */
export function reverse0262(body, signature) {
  let out = body.replace(/\r\n/gu, '\n');
  for (const e of [...declaredEdits0262(signature)].reverse()) out = replaceCounted(out, e.to, e.from, e.count, `${signature} reverse 0262`);
  return out;
}

/**
 * The REFERENCE of 0262's derived-Reading rule written out from the tables, for verify-migration-0259's re-derived old
 * chain (which may not name the set-based relations): a pre-0262 body of the derived Readings whose starting set is written
 * from the rule's text, not from 0259's relation - the Memory ids the person's marks name, every Memory of an owner
 * deletion's closure, and the Memories an OPEN (PENDING / EXPANDED) owner deletion keeps (0247 / 0256 K5). Plain table
 * reads, no per-item call: the reference costs what the old body cost. `body` is the pre-0262 body.
 */
export function referenceHeld0262(body) {
  const [held, early, links] = declaredEdits0262(RESTING_0262);
  const perItem = `  v_links text[];
  v_held uuid[] := ARRAY(SELECT m.subject_id FROM cognition_private.suppression_marks m
                          WHERE m.user_id = p_user_id AND m.subject_kind = 'MEMORY'
                         UNION
                         SELECT s.id FROM cognition_private.erasure_run_subjects s
                           JOIN cognition_private.erasure_runs r ON r.id = s.run_id AND r.origin = 'OWNER_DELETION'
                          WHERE s.user_id = p_user_id
                            AND (s.kind = 'MEMORY' OR (s.kind = 'MEMORY_KEPT' AND r.state IN ('PENDING', 'EXPANDED'))));
`;
  let out = replaceCounted(body.replace(/\r\n/gu, '\n'), held.from, perItem, 1, 'reference 0262 held');
  out = replaceCounted(out, early.from, early.to, 1, 'reference 0262 early return');
  return replaceCounted(out, links.from, links.to, 1, 'reference 0262 links');
}
