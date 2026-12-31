// INTEL-SEMANTIC-REVIEW-01 ARC 1 G2 Closure, package d8 (QAN-BL-INTEL-25's residue, migration 0266): the declared changes 0266
// makes, read from the migration text itself. Used by verify-migration-0266 to re-derive the pre-0266 bodies, and by earlier
// verifiers and contract tests as a declared re-anchor:
//   - a verifier that pins a body 0266 edits: the pinned body plus exactly 0266's counted edits (reanchored0266);
//   - a verifier that reads the raw as-of projection V1 AS A PERSON: from 0266 no application role executes V1 (its EXECUTE
//     is revoked from PUBLIC, anon and authenticated), so the proof runs the SAME definer with the SAME person's claims, only
//     the role being V1's owner (asOfProjectionRole0266) - the house pattern of the retired Replay commands (0209) and the
//     superseded moment reads (0212). V1's body, and so every semantic assertion about it, is unchanged.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

export const MIGRATION_0266 = '0266_intel_semantic_review_01_projection_direct_path_v1.sql';
const TEXT = readFileSync(new URL(`./migrations/${MIGRATION_0266}`, import.meta.url), 'utf8').replace(/\r\n/gu, '\n');

export const V1_0266 = 'public.get_session_historical_projection_v1(uuid,integer)';
export const SESSION_MAP_0266 = 'public.get_session_historical_projection_v2(uuid,integer)';
export const RELATIONS_0266 = 'public.get_my_thread_relations_v1(uuid,integer)';
/** The one privilege statement of 0266. */
export const REVOKE_0266 = 'REVOKE EXECUTE ON FUNCTION public.get_session_historical_projection_v1(uuid, integer) FROM PUBLIC, anon, authenticated;';
assert.equal(TEXT.split(REVOKE_0266).length - 1, 1, '0266 revokes V1 in one statement');

/** Whether 0266 is applied on the database `rows(sql)` reads: no application role executes V1 any more. */
export async function directPathClosed0266(rows) {
  const [r] = await rows(`SELECT NOT has_function_privilege('authenticated', 'public.get_session_historical_projection_v1(uuid,integer)'::regprocedure, 'EXECUTE') AS applied`);
  return r?.applied === true;
}

/** Whether 0266's reader edits are applied on the database `rows(sql)` reads (its marked refusal in the relations; V2's text moved to its core with 0328). */
export async function sessionRefusal0266Applied(rows) {
  const [r] = await rows(`SELECT coalesce(strpos((SELECT p.prosrc FROM pg_proc p WHERE p.oid = to_regprocedure('public.get_my_thread_relations_v1(uuid,integer)')),
      'ISR-01 (0266, QAN-BL-INTEL-25)') > 0, false) AS applied`);
  return r?.applied === true;
}

/**
 * The role a verifier switches to when it reads V1 as person `uid`: `authenticated` before 0266; from 0266 (a declared
 * re-anchor) V1's owner `postgres`, with the person's own claims kept (auth.uid() is the person's), since no application role
 * reaches V1 any more.
 */
export async function asOfProjectionRole0266(rows) {
  return (await directPathClosed0266(rows)) ? 'postgres' : 'authenticated';
}

/** Every function 0266 edits, by the exact signature its edit statement names, in the migration's order. */
export const EDITED_0266 = Object.freeze([...TEXT.matchAll(/^SELECT pg_temp\.isr01_0266_edit\('([^']+)'/gmu)].map((m) => m[1]));

/** 0266's declared edits of the function `signature` (as written in the migration): [{ count, from, to }]. */
export function declaredEdits0266(signature) {
  const head = `SELECT pg_temp.isr01_0266_edit('${signature}', jsonb_build_array(`;
  const start = TEXT.indexOf(head);
  if (start < 0) return [];
  assert.equal(TEXT.indexOf(head, start + 1), -1, `0266 edits ${signature} in one statement`);
  const block = TEXT.slice(start, TEXT.indexOf('$e$)));', start) + '$e$)'.length);
  return [...block.matchAll(/jsonb_build_object\('count', (\d+),\s*'from', \$e\$([\s\S]*?)\$e\$,\s*'to', \$e\$([\s\S]*?)\$e\$\)/gu)]
    .map((m) => ({ count: Number(m[1]), from: m[2], to: m[3] }));
}

const replaceCounted = (text, from, to, count, label) => {
  assert.equal(text.split(from).length - 1, count, `${label}: matches ${count} time(s)`);
  return text.split(from).join(to);
};

/** `body` with 0266's declared edits of `signature` applied. */
export function forward0266(body, signature) {
  let out = body.replace(/\r\n/gu, '\n');
  const edits = declaredEdits0266(signature);
  assert.ok(edits.length > 0, `0266 declares edits of ${signature}`);
  for (const e of edits) out = replaceCounted(out, e.from, e.to, e.count, `${signature} forward 0266`);
  return out;
}

/** `body` (a live, edited definition) with 0266's edits undone, last first: the definition as it was before 0266. */
export function reverse0266(body, signature) {
  let out = body.replace(/\r\n/gu, '\n');
  for (const e of [...declaredEdits0266(signature)].reverse()) out = replaceCounted(out, e.to, e.from, e.count, `${signature} reverse 0266`);
  return out;
}

/**
 * A declared re-anchor for a verifier that pins a body by its schema-qualified name: once 0266 is applied, the pinned body
 * plus exactly 0266's counted edits of that function (a function 0266 does not edit is returned unchanged).
 */
export function reanchored0266(body, name) {
  const signature = EDITED_0266.find((s) => s.startsWith(`${name}(`));
  return signature ? forward0266(body, signature) : body;
}
