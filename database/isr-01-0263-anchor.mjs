// INTEL-SEMANTIC-REVIEW-01 ARC 1 G2 Closure, package d6 (QAN-BL-INTEL-25, migration 0263): the declared edits 0263 makes to
// live definitions, read from the migration text itself. Used by verify-migration-0263 to re-derive the pre-0263 bodies,
// and by earlier verifiers that pin, needle or re-derive a definition 0263 edits, as a declared re-anchor (the pinned body
// plus exactly 0263's counted edits, nothing else). Modelled on isr-01-0262-anchor.mjs.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
// RE-ANCHORED by ANDEEL FULL IDENTITY MIGRATION-01 (0279, declared): historical migration text is read under the live identity
// (asLive: the 0279 name map once 0279 is applied, unchanged before), so it compares with the renamed live catalogue.
import { asLive } from './andeel-identity-0279.mjs';

export const MIGRATION_0263 = '0263_intel_semantic_review_01_topic_derived_bar_v1.sql';
const TEXT = asLive(readFileSync(new URL(`./migrations/${MIGRATION_0263}`, import.meta.url), 'utf8').replace(/\r\n/gu, '\n'));

export const RESTING_0263 = 'cognition_private.readings_resting_on_barred_memories_v1(uuid)';
export const ATTENTION_0263 = 'public.server_read_call_attention_threads_v1(uuid,uuid,integer)';
export const RESOLVE_TOPIC_0263 = 'andeel_reply_intent_private.resolve_topic_v1(uuid,uuid,text)';
export const SESSION_MAP_0263 = 'public.get_session_historical_projection_v2(uuid,integer)';
export const CONVERSATIONS_0263 = 'public.get_my_thread_conversations_v1(uuid,timestamp with time zone,uuid,integer)';

/** Whether 0263 is applied on the database `rows(sql)` reads (its marked topic start set in the derived Readings). */
export async function topicBar0263Applied(rows) {
  const [r] = await rows(`SELECT strpos(p.prosrc, 'ISR-01 (0263, QAN-BL-INTEL-25)') > 0 AS applied FROM pg_proc p
      WHERE p.oid = 'cognition_private.readings_resting_on_barred_memories_v1(uuid)'::regprocedure`);
  return r?.applied === true;
}

/** Every function 0263 edits, by the exact signature its edit statement names, in the migration's order. */
export const EDITED_0263 = Object.freeze([...TEXT.matchAll(/^SELECT pg_temp\.isr01_0263_edit\('([^']+)'/gmu)].map((m) => m[1]));

/** 0263's declared edits of the function `signature` (as written in the migration): [{ count, from, to }]. */
export function declaredEdits0263(signature) {
  const head = `SELECT pg_temp.isr01_0263_edit('${signature}', jsonb_build_array(`;
  const start = TEXT.indexOf(head);
  if (start < 0) return [];
  assert.equal(TEXT.indexOf(head, start + 1), -1, `0263 edits ${signature} in one statement`);
  const block = TEXT.slice(start, TEXT.indexOf('$e$)));', start) + '$e$)'.length);
  return [...block.matchAll(/jsonb_build_object\('count', (\d+),\s*'from', \$e\$([\s\S]*?)\$e\$,\s*'to', \$e\$([\s\S]*?)\$e\$\)/gu)]
    .map((m) => ({ count: Number(m[1]), from: m[2], to: m[3] }));
}

const replaceCounted = (text, from, to, count, label) => {
  assert.equal(text.split(from).length - 1, count, `${label}: matches ${count} time(s)`);
  return text.split(from).join(to);
};

/** `body` with 0263's declared edits of `signature` applied. */
export function forward0263(body, signature) {
  let out = body.replace(/\r\n/gu, '\n');
  const edits = declaredEdits0263(signature);
  assert.ok(edits.length > 0, `0263 declares edits of ${signature}`);
  for (const e of edits) out = replaceCounted(out, e.from, e.to, e.count, `${signature} forward 0263`);
  return out;
}

/** `body` (a live, edited definition) with 0263's edits undone, last first: the definition as it was before 0263. */
export function reverse0263(body, signature) {
  let out = body.replace(/\r\n/gu, '\n');
  for (const e of [...declaredEdits0263(signature)].reverse()) out = replaceCounted(out, e.to, e.from, e.count, `${signature} reverse 0263`);
  return out;
}

/**
 * A declared re-anchor for a verifier that pins a body by its schema-qualified name: once 0263 is applied, the pinned body
 * plus exactly 0263's counted edits of that function (a function 0263 does not edit is returned unchanged).
 */
export function reanchored0263(body, name) {
  const signature = EDITED_0263.find((s) => s.startsWith(`${name}(`));
  return signature ? forward0263(body, signature) : body;
}

/**
 * The REFERENCE of 0263's topic rule written out from the tables (it may not name the set-based relations): `body`, a
 * pre-0263 body of the derived Readings (0262's table reference included, or not), with 0263's early-return and candidate
 * edits applied and its topic start set written from the rule's text - the topic ids the person's marks name, every topic
 * of an owner deletion's closure, and the topics an OPEN (PENDING / EXPANDED) owner deletion keeps (0256 K5). Plain table
 * reads, no per-item call.
 */
export function referenceTopics0263(body) {
  const [, early, candidate] = declaredEdits0263(RESTING_0263);
  const topics = `  v_topics uuid[] := ARRAY(SELECT m.subject_id FROM cognition_private.suppression_marks m
                            WHERE m.user_id = p_user_id AND m.subject_kind = 'THREAD'
                           UNION
                           SELECT s.id FROM cognition_private.erasure_run_subjects s
                             JOIN cognition_private.erasure_runs r ON r.id = s.run_id AND r.origin = 'OWNER_DELETION'
                            WHERE s.user_id = p_user_id
                              AND (s.kind = 'THREAD' OR (s.kind = 'THREAD_KEPT' AND r.state IN ('PENDING', 'EXPANDED'))));
BEGIN
`;
  let out = replaceCounted(body.replace(/\r\n/gu, '\n'), '\nBEGIN\n', `\n${topics}`, 1, 'reference 0263 topics');
  out = replaceCounted(out, early.from, early.to, 1, 'reference 0263 early return');
  return replaceCounted(out, candidate.from, candidate.to, 1, 'reference 0263 candidates');
}
