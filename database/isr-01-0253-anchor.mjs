// INTEL-SEMANTIC-REVIEW-01 WP1.1 (migration 0253): the declared edits 0253 makes to live definitions, read from the
// migration text itself. Used by verify-migration-0253 to re-derive each reader's pre-0253 body (the byte-identity proof
// against "today") and by earlier verifiers that pin a definition, as a declared re-anchor (the pinned body plus exactly
// 0253's counted edits, nothing else).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
// RE-ANCHORED by ANDEEL FULL IDENTITY MIGRATION-01 (0279, declared): historical migration text is read under the live identity
// (asLive: the 0279 name map once 0279 is applied, unchanged before), so it compares with the renamed live catalogue.
import { asLive } from './andeel-identity-0279.mjs';

export const MIGRATION_0253 = '0253_intel_semantic_review_01_revision_readers_v1.sql';
const TEXT = asLive(readFileSync(new URL(`./migrations/${MIGRATION_0253}`, import.meta.url), 'utf8').replace(/\r\n/gu, '\n'));

/** Whether 0253 is applied on the database `rows(sql)` reads. */
export async function readers0253Applied(rows) {
  const [r] = await rows("SELECT to_regprocedure('cognition_private.current_thread_names_v1()') IS NOT NULL AS applied");
  return r.applied === true;
}

/** Every function 0253 edits, by the exact signature its edit statement names, in the migration's order. */
export const EDITED_0253 = Object.freeze([...TEXT.matchAll(/^SELECT pg_temp\.isr01_0253_edit\('([^']+)'/gmu)].map((m) => m[1]));

/** 0253's declared edits of the function `signature` (as written in the migration): [{ count, from, to }]. */
export function declaredEdits0253(signature) {
  const head = `SELECT pg_temp.isr01_0253_edit('${signature}', jsonb_build_array(`;
  const start = TEXT.indexOf(head);
  if (start < 0) return [];
  assert.equal(TEXT.indexOf(head, start + 1), -1, `0253 edits ${signature} in one statement`);
  const block = TEXT.slice(start, TEXT.indexOf('$e$)));', start) + '$e$)'.length);
  return [...block.matchAll(/jsonb_build_object\('count', (\d+),\s*'from', \$e\$([\s\S]*?)\$e\$,\s*'to', \$e\$([\s\S]*?)\$e\$\)/gu)]
    .map((m) => ({ count: Number(m[1]), from: m[2], to: m[3] }));
}

const replaceCounted = (text, from, to, count, label) => {
  assert.equal(text.split(from).length - 1, count, `${label}: matches ${count} time(s)`);
  return text.split(from).join(to);
};

/** `body` with 0253's declared edits of `signature` applied (each matching exactly its declared count). */
export function forward0253(body, signature) {
  let out = body;
  for (const e of declaredEdits0253(signature)) out = replaceCounted(out, e.from, e.to, e.count, `${signature} forward`);
  return out;
}

/**
 * RE-ANCHORED by ARC 2 Stage 6A (0303 section 6, 2026-12-24; declared): the four functions that re-derive what a conversation was
 * COMMITTED as read the committed relations again, so 0253's edits of them are gone; the runtime context also tells the topic a subject
 * belongs to now. Everything else 0253 re-pointed stays re-pointed.
 */
export const RETURNED_0303 = Object.freeze([
  'public.derive_conversation_effective_live_focus_v1(public.conversation_units)',
  'public.derive_conversation_thread_lifecycle_transitions_v1(public.conversation_units)',
  'public.get_conversation_thread_lifecycle_runtime_context_v1(uuid,uuid)',
  'public.conversation_thread_cu_relation_v1(uuid,uuid)',
]);
/** Whether `body`, the live definition of `signature`, is one 0303 returned to the committed relations. */
export const returned0303 = (body, signature) => RETURNED_0303.includes(signature) && !body.includes('projected_');
const TOLD_NOW = [["\n           || CASE WHEN m.id IS NULL THEN '{}'::jsonb ELSE jsonb_build_object('current_thread_id', m.id) END", ''],
  ['\n    CROSS JOIN LATERAL (SELECT cognition_private.moved_topic_v1(p_user_id, p_session_id, b.thread_id) AS id) m', '']];

/** `body` (a live, edited definition) with 0253's edits undone, last first: the definition as it was before 0253. */
export function reverse0253(body, signature) {
  let out = body;
  if (returned0303(body, signature)) {
    if (signature.includes('runtime_context')) for (const [from, to] of TOLD_NOW) out = replaceCounted(out, from, to, 1, `${signature} 0303`);
    return out;
  }
  for (const e of [...declaredEdits0253(signature)].reverse()) out = replaceCounted(out, e.to, e.from, e.count, `${signature} reverse`);
  return out;
}

/**
 * The functions whose source names the revision ledger or its projections once 0253 is applied (verify-0242's C0 census
 * of "who reads the ledger", re-anchored: 0242 left it inert, 0253 re-points the readers).
 */
export const LEDGER_READERS_ADDED_0253 = Object.freeze([
  'cognition_private.current_thread_names_v1()',
  'cognition_private.focus_revision_at_v1(uuid,uuid,uuid,integer)',
  'cognition_private.name_revision_at_v1(uuid,uuid,uuid,integer)',
  'cognition_private.projected_focus_bindings_v1(uuid,integer)',
  'cognition_private.projected_unit_results_v1(uuid,integer)',
  'cognition_private.revision_readable_v1(uuid)',
  'cognition_private.thread_in_force_v1(uuid,uuid,uuid,integer)',
  'cognition_private.understanding_facets_at_v1(uuid,uuid,uuid,integer)',
  'cognition_private.understanding_latest_at_v1(uuid,uuid,text,uuid,integer)',
  'cognition_private.understanding_relation_at_v1(uuid,uuid,uuid,uuid,integer)',
  'cognition_private.unit_revision_at_v1(uuid,uuid,uuid,boolean,uuid,integer)',
  'cognition_private.as_of_name_equality_v2(uuid)',
  'replay_private.resolve_thread_name_at_v1(uuid,uuid,uuid,integer)',
]);

/**
 * A declared re-anchor for a verifier that pins a body by its schema-qualified name: once 0253 is applied, the pinned
 * body plus exactly 0253's counted edits of that function (a function 0253 does not edit is returned unchanged).
 */
export function reanchored0253(body, name) {
  const signature = EDITED_0253.find((s) => s.startsWith(`${name}(`));
  return signature ? forward0253(body, signature) : body;
}
