// INTEL-SEMANTIC-REVIEW-01 ARC 1 Final Corrective Round (B-2 / DEC-14, migration 0256): the declared edits 0256 makes to
// live definitions, read from the migration text itself. Used by earlier verifiers that pin a definition, as a declared
// re-anchor (the pinned body plus exactly 0256's counted edits, nothing else). Modelled on isr-01-0253-anchor.mjs.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

export const MIGRATION_0256 = '0256_intel_semantic_review_01_knowledge_identity_v1.sql';
const TEXT = readFileSync(new URL(`./migrations/${MIGRATION_0256}`, import.meta.url), 'utf8').replace(/\r\n/gu, '\n');

/** Whether 0256 is applied on the database `rows(sql)` reads. */
export async function knowledgeIdentity0256Applied(rows) {
  const [r] = await rows("SELECT to_regproc('cognition_private.erasure_detach_kept_origins_v1') IS NOT NULL AS applied");
  return r.applied === true;
}

/** Every function 0256 edits, by the exact signature its edit statement names, in the migration's order. */
export const EDITED_0256 = Object.freeze([...TEXT.matchAll(/^SELECT pg_temp\.isr01_0256_edit\('([^']+)'/gmu)].map((m) => m[1]));

/** 0256's declared edits of the function `signature` (as written in the migration): [{ count, from, to }]. */
export function declaredEdits0256(signature) {
  const head = `SELECT pg_temp.isr01_0256_edit('${signature}', jsonb_build_array(`;
  const start = TEXT.indexOf(head);
  if (start < 0) return [];
  assert.equal(TEXT.indexOf(head, start + 1), -1, `0256 edits ${signature} in one statement`);
  const block = TEXT.slice(start, TEXT.indexOf('$e$)));', start) + '$e$)'.length);
  return [...block.matchAll(/jsonb_build_object\('count', (\d+),\s*'from', \$e\$([\s\S]*?)\$e\$,\s*'to', \$e\$([\s\S]*?)\$e\$\)/gu)]
    .map((m) => ({ count: Number(m[1]), from: m[2], to: m[3] }));
}

const replaceCounted = (text, from, to, count, label) => {
  assert.equal(text.split(from).length - 1, count, `${label}: matches ${count} time(s)`);
  return text.split(from).join(to);
};

/** `body` with 0256's declared edits of `signature` applied (each matching exactly its declared count). */
export function forward0256(body, signature) {
  const edits = declaredEdits0256(signature);
  assert.ok(edits.length > 0, `0256 declares edits of ${signature}`);
  let out = body;
  for (const e of edits) out = replaceCounted(out, e.from, e.to, e.count, `${signature} forward`);
  return out;
}

/**
 * A declared re-anchor for a verifier that pins a body by its schema-qualified name: once 0256 is applied, the pinned
 * body plus exactly 0256's counted edits of that function (a function 0256 does not edit is returned unchanged).
 */
export function reanchored0256(body, name) {
  const signature = EDITED_0256.find((s) => s.startsWith(`${name}(`));
  return signature ? forward0256(body, signature) : body;
}
