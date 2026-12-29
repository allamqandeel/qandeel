// Protection & Memory Control Completion (0320): the declared edits 0320 makes to live definitions, read from the migration text itself, for the earlier verifiers
// that pin such a definition: the pinned body plus exactly these edits, nothing else. Modelled on pmc-0318-anchor.mjs.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const TEXT = readFileSync(new URL('./migrations/0320_protection_memory_control_natural_answers_v1.sql', import.meta.url), 'utf8').replace(/\r\n/gu, '\n');

/** 0320's edits of one function, by its signature as the migration writes it: [{ from, to }]. */
export function declaredEdits0320(signature) {
  const start = TEXT.indexOf(`SELECT pg_temp.pmc_0320_edit('${signature}'`);
  assert.ok(start > 0, `0320 edits ${signature}`);
  const block = TEXT.slice(start, TEXT.indexOf('$e$)));', start) + '$e$)'.length);
  return [...block.matchAll(/'from', \$e\$([\s\S]*?)\$e\$,\s*'to', \$e\$([\s\S]*?)\$e\$\)/gu)].map((m) => ({ from: m[1], to: m[2] }));
}
/** The text as it was before 0320: every declared edit undone, each found exactly once; unchanged where 0320 is not applied. */
export function before0320(signature, text) {
  if (!text.includes('open_question_id uuid; -- 0320') && !text.includes('/* 0320 */')) return text;
  let out = text;
  for (const { from, to } of declaredEdits0320(signature).reverse()) {
    assert.equal(out.split(to).length, 2, `${signature}: 0320's edit is live once`);
    out = out.replace(to, () => from);
  }
  return out;
}
