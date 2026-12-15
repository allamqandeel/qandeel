// INTEL-SEMANTIC-REVIEW-01 WP1.0 (migration 0236): the declared edits 0236 makes to live definitions, read from the
// migration text itself, so an earlier verifier that pins a definition verbatim can re-derive it when 0236 is applied
// (a declared re-anchor: the pinned body plus exactly 0236's counted edits, nothing else).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

export const MIGRATION_0236 = '0236_intel_semantic_review_01_immediate_exclusion_fences_v1.sql';
const TEXT = readFileSync(new URL(`./migrations/${MIGRATION_0236}`, import.meta.url), 'utf8').replace(/\r\n/gu, '\n');

/** Whether 0236 is applied on the database `rows(sql)` reads. */
export async function fences0236Applied(rows) {
  const [r] = await rows("SELECT to_regprocedure('cognition_private.evidence_fence_v1(uuid,uuid[],uuid[],jsonb,boolean)') IS NOT NULL AS applied");
  return r.applied === true;
}

/** 0236's declared edits of the function named `name` (schema-qualified, without arguments): [{ count, from, to }]. */
export function declaredEdits0236(name) {
  const head = `SELECT pg_temp.isr01_0236_edit('${name}(`;
  const start = TEXT.indexOf(head);
  if (start < 0) return [];
  assert.equal(TEXT.indexOf(head, start + 1), -1, `0236 edits ${name} in one statement`);
  const block = TEXT.slice(start, TEXT.indexOf('$e$)));', start) + '$e$)'.length); // every block ends with its last edit
  return [...block.matchAll(/jsonb_build_object\('count', (\d+),\s*'from', \$e\$([\s\S]*?)\$e\$,\s*'to', \$e\$([\s\S]*?)\$e\$\)/gu)]
    .map((m) => ({ count: Number(m[1]), from: m[2], to: m[3] }));
}

/** `body` with 0236's declared edits of `name` applied, each matching exactly its declared count (as the migration requires). */
export function reanchored0236(body, name) {
  let out = body;
  for (const edit of declaredEdits0236(name)) {
    assert.equal(out.split(edit.from).length - 1, edit.count, `${name}: a 0236 edit matches ${edit.count} time(s)`);
    out = out.split(edit.from).join(edit.to);
  }
  return out;
}
