// INTEL-SEMANTIC-REVIEW-01 Stage 1 completion, s1f (migration 0246): the declared edits 0246 makes to live definitions,
// read from the migration text itself, so an earlier verifier that pins a definition verbatim can re-derive it when 0246
// is applied (a declared re-anchor: the pinned body plus exactly 0246's counted edits, nothing else). The pattern of
// isr-01-0236-anchor.mjs.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

export const MIGRATION_0246 = '0246_intel_semantic_review_01_replay_recording_erasure_v1.sql';
const TEXT = readFileSync(new URL(`./migrations/${MIGRATION_0246}`, import.meta.url), 'utf8').replace(/\r\n/gu, '\n');

/** Whether 0246 is applied on the database `read(sql)` reads (rows, a pg result, or one row). */
export async function replayErasure0246Applied(read) {
  const res = await read("SELECT to_regclass('cognition_private.replay_version_withdrawals') IS NOT NULL AS applied");
  const r = Array.isArray(res) ? res[0] : (res && Array.isArray(res.rows) ? res.rows[0] : res);
  return r.applied === true;
}

/** 0246's step-10 call (the conversation's reach), as erasure_step_v1 carries it, and its neutral replacement: a scenario
 * written on 0237's voice-held path (the run ends BLOCKED (VOICE), the conversation stays) removes it inside its own
 * rolled-back transaction to stay on that path. */
export const REACH_CALL_0246 = '    n := cognition_private.erase_session_replays_and_voice_v1(p_run);\n';
export const REACH_OFF_0246 = '    n := 0;\n';

/** The end of a voice conversation's deletion (no live call in flight): 0237 left it BLOCKED (VOICE, the voice module
 * held its evidence); with 0246 the conversation's reach erases it (ERASED, no residue; §4.4 row 2, §4.6 s.8). */
export const voiceDeletionEnd0246 = (applied) => (applied
  ? { outcome: 'ERASED', residue: null, reason: 'ERASED', stays: 0 }
  : { outcome: 'BLOCKED', residue: ['VOICE'], reason: 'EVIDENCE_HELD_BY_OTHER_MODULE', stays: 1 });

/** 0246's declared edits of the function named `name` (schema-qualified, without arguments): [{ count, from, to }]. */
export function declaredEdits0246(name) {
  const head = `SELECT pg_temp.isr01_0246_edit('${name}(`;
  const start = TEXT.indexOf(head);
  if (start < 0) return [];
  assert.equal(TEXT.indexOf(head, start + 1), -1, `0246 edits ${name} in one statement`);
  const block = TEXT.slice(start, TEXT.indexOf('$e$)));', start) + '$e$)'.length);
  return [...block.matchAll(/jsonb_build_object\('count', (\d+),\s*'from', \$e\$([\s\S]*?)\$e\$,\s*'to', \$e\$([\s\S]*?)\$e\$\)/gu)]
    .map((m) => ({ count: Number(m[1]), from: m[2], to: m[3] }));
}

/** `body` with 0246's declared edits of `name` applied, each matching exactly its declared count. */
export function reanchored0246(body, name) {
  let out = body;
  for (const edit of declaredEdits0246(name)) {
    assert.equal(out.split(edit.from).length - 1, edit.count, `${name}: a 0246 edit matches ${edit.count} time(s)`);
    out = out.split(edit.from).join(edit.to);
  }
  return out;
}

/** `body` (a live body carrying 0246's declared edits of `name`) with those edits reversed, each exactly its count: the
 * body as it stood before 0246, for a verifier that pins that earlier body. */
export function unanchored0246(body, name) {
  let out = body;
  for (const edit of declaredEdits0246(name).reverse()) {
    assert.equal(out.split(edit.to).length - 1, edit.count, `${name}: a 0246 edit is present ${edit.count} time(s)`);
    out = out.split(edit.to).join(edit.from);
  }
  return out;
}
