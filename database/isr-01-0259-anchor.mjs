// INTEL-SEMANTIC-REVIEW-01 ARC 1 Final Corrective Round, B-1 / DEC-16 (migration 0259): the declared edits 0259 makes to
// live definitions, read from the migration text itself. Used by verify-migration-0259 to re-derive every pre-0259 body
// (the old per-item bar, compared with the set-based bar on fixture worlds) and by earlier verifiers that pin or rewrite a
// definition 0259 edits, as a declared re-anchor (the pinned body plus exactly 0259's counted edits, nothing else).
// RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 2 Stage 5 (0294, QAN-BL-INTEL-43, 2026-12-23; declared): 0294's counted edits of the
// derived Readings (the barred set read once) are undone before the body is compared.
import { before0294 } from './isr-01-0294-anchor.mjs';
import { before0301 } from './isr-01-0301-anchor.mjs';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
// RE-ANCHORED by ANDEEL FULL IDENTITY MIGRATION-01 (0279, declared): historical migration text is read under the live identity
// (asLive: the 0279 name map once 0279 is applied, unchanged before), so it compares with the renamed live catalogue.
import { asLive } from './andeel-identity-0279.mjs';

export const MIGRATION_0259 = '0259_intel_semantic_review_01_set_based_bar_v1.sql';
const TEXT = asLive(readFileSync(new URL(`./migrations/${MIGRATION_0259}`, import.meta.url), 'utf8').replace(/\r\n/gu, '\n'));

/** Whether 0259 is applied on the database `rows(sql)` reads. */
export async function setBasedBar0259Applied(rows) {
  const [r] = await rows("SELECT to_regprocedure('cognition_private.barred_set_v1(uuid)') IS NOT NULL AS applied");
  return r.applied === true;
}

/** Every function 0259 edits, by the exact signature its edit statement names, in the migration's order. */
export const EDITED_0259 = Object.freeze([...TEXT.matchAll(/^SELECT pg_temp\.isr01_0259_edit\('([^']+)'/gmu)].map((m) => m[1]));

/** The inlinable relations 0259 adds (the one definition of "barred", of a lineage and of a paused lineage). */
export const RELATIONS_0259 = Object.freeze([
  'cognition_private.owner_deletion_closure_v1(uuid)', 'cognition_private.barred_subjects_v1(uuid)', 'cognition_private.barred_set_v1(uuid)',
  'cognition_private.knowledge_item_bar_kind_v1(text)', 'cognition_private.knowledge_item_bar_id_v1(text,uuid,uuid)',
  'cognition_private.unbarred_knowledge_items_v1(uuid)', 'cognition_private.knowledge_lineage_v1(uuid)', 'cognition_private.paused_lineage_items_v1(uuid)',
]);

/** 0259's declared edits of the function `signature` (as written in the migration): [{ count, from, to }]. */
export function declaredEdits0259(signature) {
  const head = `SELECT pg_temp.isr01_0259_edit('${signature}', jsonb_build_array(`;
  const start = TEXT.indexOf(head);
  if (start < 0) return [];
  assert.equal(TEXT.indexOf(head, start + 1), -1, `0259 edits ${signature} in one statement`);
  const block = TEXT.slice(start, TEXT.indexOf('$e$)));', start) + '$e$)'.length);
  return [...block.matchAll(/jsonb_build_object\('count', (\d+),\s*'from', \$e\$([\s\S]*?)\$e\$,\s*'to', \$e\$([\s\S]*?)\$e\$\)/gu)]
    .map((m) => ({ count: Number(m[1]), from: m[2], to: m[3] }));
}

const replaceCounted = (text, from, to, count, label) => {
  assert.equal(text.split(from).length - 1, count, `${label}: matches ${count} time(s)`);
  return text.split(from).join(to);
};

/** `body` with 0259's declared edits of `signature` applied (each matching exactly its declared count). */
export function forward0259(body, signature) {
  let out = body;
  for (const e of declaredEdits0259(signature)) out = replaceCounted(out, e.from, e.to, e.count, `${signature} forward`);
  return out;
}

/** `body` (a live, edited definition) with 0259's edits undone, last first: the definition as it was before 0259. */
export function reverse0259(body, signature) {
  let out = body;
  for (const e of [...declaredEdits0259(signature)].reverse()) out = replaceCounted(out, e.to, e.from, e.count, `${signature} reverse`);
  return out;
}

/**
 * A declared re-anchor for a verifier that pins or rewrites a body by its schema-qualified name: once 0259 is applied, the
 * pinned body plus exactly 0259's counted edits of that function (a function 0259 does not edit is returned unchanged).
 */
export function reanchored0259(body, name) {
  const signature = EDITED_0259.find((s) => s.startsWith(`${name}(`));
  return signature ? forward0259(body, signature) : body;
}

/** DEC-16: the responsibilities once 0259 is applied (the seven of §9.3 and RETRIEVAL). */
export const RESPONSIBILITIES_0259 = Object.freeze(['INTERPRETATION', 'RECONCILIATION', 'CONSOLIDATION', 'STEWARDSHIP', 'READING_FORMATION',
  'PICTURE', 'INITIATIVE', 'RETRIEVAL']);

/**
 * Declared re-anchors for the earlier negative controls that weaken the per-item read bar of the search (0243) and of the
 * index work reader (0243 / 0251) by deleting its line: once 0259 is applied the bar is the set-based relation in the FROM
 * clause, and the same weakening is reading the person's items without it. [from, to] for the verifier's rewrite helper.
 */
export const SEARCH_BAR_WEAKENING_0259 = Object.freeze(['      FROM cognition_private.unbarred_knowledge_items_v1(p_user_id) i\n',
  '      FROM cognition_private.knowledge_items_v1(p_user_id, NULL, NULL) i\n']);
export const WORK_BAR_WEAKENING_0259 = Object.freeze(['    FROM cognition_private.unbarred_knowledge_items_v1(p_user_id) i\n',
  '    FROM cognition_private.knowledge_items_v1(p_user_id, NULL, NULL) i\n']);
/** The work reader's paused-lineage refusal as 0259 writes it (the anti-join), and its removal. */
export const WORK_PAUSED_WEAKENING_0259 = Object.freeze([declaredEdits0259('public.server_read_knowledge_embedding_work_v1(uuid,text,text,integer,integer)')[1]?.to, '']);

/**
 * RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 2 Stage 5 (0291, CA-S5-10, 2026-12-23; declared): 0291 edits the search, the
 * index work reader and the index writer once more (a text longer than the embedding input is indexed part by part), by
 * counted edits of its own. `body` (a live definition of `signature`) with exactly those edits undone; unchanged before 0291.
 */
const TEXT_0291 = readFileSync(new URL('./migrations/0291_intel_semantic_review_01_stage5_knowledge_formation_v1.sql', import.meta.url), 'utf8').replace(/\r\n/gu, '\n');
export function before0291(live, signature) {
  const body = before0294(before0301(live));   // RE-ANCHORED (0294 and 0301, declared): their edits are undone first
  if (!body.includes('ISR-01 (0291)')) return body;
  const head = TEXT_0291.indexOf(`SELECT pg_temp.isr01_0291_edit('${signature.slice(0, signature.indexOf('(') + 1)}`);
  assert.ok(head >= 0, `${signature}: 0291 declares its edits`);
  const block = TEXT_0291.slice(head, TEXT_0291.indexOf(')));\n', head) + 1);
  const literal = String.raw`(?:\$e\$([\s\S]*?)\$e\$|'((?:[^']|'')*)')`;
  const edits = [...block.matchAll(new RegExp(`jsonb_build_object\\('count', (\\d+),\\s*'from', ${literal},\\s*'to', ${literal}\\)`, 'gu'))]
    .map((m) => ({ count: Number(m[1]), from: m[2] ?? m[3].replaceAll("''", "'"), to: m[4] ?? m[5].replaceAll("''", "'") }));
  assert.equal(edits.length, block.split('jsonb_build_object(').length - 1, `${signature}: every 0291 edit is read`);
  let out = body;
  for (const e of edits.reverse()) out = replaceCounted(out, e.to, e.from, e.count, `${signature} before 0291`);
  assert.ok(!out.includes('0291'), `${signature}: nothing of 0291 remains`);
  return out;
}
