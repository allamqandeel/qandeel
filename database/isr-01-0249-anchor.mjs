// INTEL-SEMANTIC-REVIEW-01 Stage 1 completion, s1f (migration 0249): the declared edits 0249 makes to live definitions,
// read from the migration text itself, so an earlier verifier that pins a definition verbatim can re-derive it when 0249
// is applied (a declared re-anchor: the pinned body plus exactly 0249's counted edits, nothing else). The pattern of
// isr-01-0236-anchor.mjs.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

export const MIGRATION_0249 = '0249_intel_semantic_review_01_replay_recording_erasure_v1.sql';
const TEXT = readFileSync(new URL(`./migrations/${MIGRATION_0249}`, import.meta.url), 'utf8').replace(/\r\n/gu, '\n');

/** Whether 0249 is applied on the database `rows(sql)` reads. */
export async function replayErasure0249Applied(rows) {
  const [r] = await rows("SELECT to_regclass('cognition_private.replay_version_withdrawals') IS NOT NULL AS applied");
  return r.applied === true;
}

/** 0249's declared edits of the function named `name` (schema-qualified, without arguments): [{ count, from, to }]. */
export function declaredEdits0249(name) {
  const head = `SELECT pg_temp.isr01_0249_edit('${name}(`;
  const start = TEXT.indexOf(head);
  if (start < 0) return [];
  assert.equal(TEXT.indexOf(head, start + 1), -1, `0249 edits ${name} in one statement`);
  const block = TEXT.slice(start, TEXT.indexOf('$e$)));', start) + '$e$)'.length);
  return [...block.matchAll(/jsonb_build_object\('count', (\d+),\s*'from', \$e\$([\s\S]*?)\$e\$,\s*'to', \$e\$([\s\S]*?)\$e\$\)/gu)]
    .map((m) => ({ count: Number(m[1]), from: m[2], to: m[3] }));
}

/** `body` with 0249's declared edits of `name` applied, each matching exactly its declared count. */
export function reanchored0249(body, name) {
  let out = body;
  for (const edit of declaredEdits0249(name)) {
    assert.equal(out.split(edit.from).length - 1, edit.count, `${name}: a 0249 edit matches ${edit.count} time(s)`);
    out = out.split(edit.from).join(edit.to);
  }
  return out;
}
