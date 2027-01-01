// Protection & Memory Control Completion (0318): the declared edits 0318 makes to live definitions, read from the migration text itself, for the earlier verifiers
// that pin such a definition: the pinned body plus exactly these edits, nothing else. Modelled on isr-01-0263-anchor.mjs.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const TEXT = readFileSync(new URL('./migrations/0318_protection_memory_control_own_view_v1.sql', import.meta.url), 'utf8').replace(/\r\n/gu, '\n');

/** 0318's edits of one function, by its signature as the migration writes it: [{ from, to }]. */
export function declaredEdits0318(signature) {
  const start = TEXT.indexOf(`SELECT pg_temp.pmc_0318_edit('${signature}'`);
  assert.ok(start > 0, `0318 edits ${signature}`);
  const block = TEXT.slice(start, TEXT.indexOf('$e$)));', start) + '$e$)'.length);
  return [...block.matchAll(/'from', \$e\$([\s\S]*?)\$e\$,\s*'to', \$e\$([\s\S]*?)\$e\$\)/gu)].map((m) => ({ from: m[1], to: m[2] }));
}
/** The text as it was before 0318: every declared edit undone, each found exactly once; unchanged where 0318 is not applied. */
/* RE-ANCHORED by R3 WP4-B (0330, AM-02; declared): the export says of an understanding inside a fuller one that it is that, and lists it. Exactly those two edits undone first. */
const EXPORT_0330 = Object.freeze([["\n                                      WHEN h.status = 'ABSORBED' THEN 'part of a fuller understanding'", ''], ["'RETIRED', 'ABSORBED')", "'RETIRED')"]]);
export function before0318(signature, live) {
  const text = signature !== EXPORT_0318 || !live.includes("'ABSORBED'") ? live : EXPORT_0330.reduce((out, [to, from]) => {
    assert.equal(out.split(to).length, 2, `${signature}: 0330's edit is live once`);
    return out.replace(to, () => from);
  }, live);
  if (!text.includes('/* 0318 */')) return text;
  let out = text;
  for (const { from, to } of declaredEdits0318(signature)) {
    assert.equal(out.split(to).length, 2, `${signature}: 0318's edit is live once`);
    out = out.replace(to, () => from);
  }
  return out;
}
export const EXPORT_0318 = 'personal_data_private.build_personal_export_v1(uuid)';
