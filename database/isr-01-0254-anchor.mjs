// INTEL-SEMANTIC-REVIEW-01 ARC 1 Final Corrective Round, B-1 / DEC-16 (migration 0254): the declared edits 0254 makes to
// live definitions, read from the migration text itself. Used by verify-migration-0254 to re-derive every pre-0254 body
// (the old per-item bar, compared with the set-based bar on fixture worlds) and by earlier verifiers that pin or rewrite a
// definition 0254 edits, as a declared re-anchor (the pinned body plus exactly 0254's counted edits, nothing else).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

export const MIGRATION_0254 = '0254_intel_semantic_review_01_set_based_bar_v1.sql';
const TEXT = readFileSync(new URL(`./migrations/${MIGRATION_0254}`, import.meta.url), 'utf8').replace(/\r\n/gu, '\n');

/** Whether 0254 is applied on the database `rows(sql)` reads. */
export async function setBasedBar0254Applied(rows) {
  const [r] = await rows("SELECT to_regprocedure('cognition_private.barred_set_v1(uuid)') IS NOT NULL AS applied");
  return r.applied === true;
}

/** Every function 0254 edits, by the exact signature its edit statement names, in the migration's order. */
export const EDITED_0254 = Object.freeze([...TEXT.matchAll(/^SELECT pg_temp\.isr01_0254_edit\('([^']+)'/gmu)].map((m) => m[1]));

/** The inlinable relations 0254 adds (the one definition of "barred", of a lineage and of a paused lineage). */
export const RELATIONS_0254 = Object.freeze([
  'cognition_private.owner_deletion_closure_v1(uuid)', 'cognition_private.barred_subjects_v1(uuid)', 'cognition_private.barred_set_v1(uuid)',
  'cognition_private.knowledge_item_bar_kind_v1(text)', 'cognition_private.knowledge_item_bar_id_v1(text,uuid,uuid)',
  'cognition_private.unbarred_knowledge_items_v1(uuid)', 'cognition_private.knowledge_lineage_v1(uuid)', 'cognition_private.paused_lineage_items_v1(uuid)',
]);

/** 0254's declared edits of the function `signature` (as written in the migration): [{ count, from, to }]. */
export function declaredEdits0254(signature) {
  const head = `SELECT pg_temp.isr01_0254_edit('${signature}', jsonb_build_array(`;
  const start = TEXT.indexOf(head);
  if (start < 0) return [];
  assert.equal(TEXT.indexOf(head, start + 1), -1, `0254 edits ${signature} in one statement`);
  const block = TEXT.slice(start, TEXT.indexOf('$e$)));', start) + '$e$)'.length);
  return [...block.matchAll(/jsonb_build_object\('count', (\d+),\s*'from', \$e\$([\s\S]*?)\$e\$,\s*'to', \$e\$([\s\S]*?)\$e\$\)/gu)]
    .map((m) => ({ count: Number(m[1]), from: m[2], to: m[3] }));
}

const replaceCounted = (text, from, to, count, label) => {
  assert.equal(text.split(from).length - 1, count, `${label}: matches ${count} time(s)`);
  return text.split(from).join(to);
};

/** `body` with 0254's declared edits of `signature` applied (each matching exactly its declared count). */
export function forward0254(body, signature) {
  let out = body;
  for (const e of declaredEdits0254(signature)) out = replaceCounted(out, e.from, e.to, e.count, `${signature} forward`);
  return out;
}

/** `body` (a live, edited definition) with 0254's edits undone, last first: the definition as it was before 0254. */
export function reverse0254(body, signature) {
  let out = body;
  for (const e of [...declaredEdits0254(signature)].reverse()) out = replaceCounted(out, e.to, e.from, e.count, `${signature} reverse`);
  return out;
}

/**
 * A declared re-anchor for a verifier that pins or rewrites a body by its schema-qualified name: once 0254 is applied, the
 * pinned body plus exactly 0254's counted edits of that function (a function 0254 does not edit is returned unchanged).
 */
export function reanchored0254(body, name) {
  const signature = EDITED_0254.find((s) => s.startsWith(`${name}(`));
  return signature ? forward0254(body, signature) : body;
}

/** DEC-16: the responsibilities once 0254 is applied (the seven of §9.3 and RETRIEVAL). */
export const RESPONSIBILITIES_0254 = Object.freeze(['INTERPRETATION', 'RECONCILIATION', 'CONSOLIDATION', 'STEWARDSHIP', 'READING_FORMATION',
  'PICTURE', 'INITIATIVE', 'RETRIEVAL']);

/**
 * Declared re-anchors for the earlier negative controls that weaken the per-item read bar of the search (0243) and of the
 * index work reader (0243 / 0251) by deleting its line: once 0254 is applied the bar is the set-based relation in the FROM
 * clause, and the same weakening is reading the person's items without it. [from, to] for the verifier's rewrite helper.
 */
export const SEARCH_BAR_WEAKENING_0254 = Object.freeze(['      FROM cognition_private.unbarred_knowledge_items_v1(p_user_id) i\n',
  '      FROM cognition_private.knowledge_items_v1(p_user_id, NULL, NULL) i\n']);
export const WORK_BAR_WEAKENING_0254 = Object.freeze(['    FROM cognition_private.unbarred_knowledge_items_v1(p_user_id) i\n',
  '    FROM cognition_private.knowledge_items_v1(p_user_id, NULL, NULL) i\n']);
/** The work reader's paused-lineage refusal as 0254 writes it (the anti-join), and its removal. */
export const WORK_PAUSED_WEAKENING_0254 = Object.freeze([declaredEdits0254('public.server_read_knowledge_embedding_work_v1(uuid,text,text,integer,integer)')[1]?.to, '']);
