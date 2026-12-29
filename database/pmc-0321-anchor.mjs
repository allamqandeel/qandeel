// Protection & Memory Control Completion (0321): the declared edits 0321 makes to live definitions, read from the migration text itself, for the earlier verifiers
// that pin such a definition: the pinned body plus exactly these edits, nothing else. Modelled on pmc-0320-anchor.mjs.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const TEXT = readFileSync(new URL('./migrations/0321_protection_memory_control_direct_correction_v1.sql', import.meta.url), 'utf8').replace(/\r\n/gu, '\n');

/** 0321's edits of one function, by its name as the migration writes it: [{ from, to }]. */
export function declaredEdits0321(name) {
  const start = TEXT.indexOf(`SELECT pg_temp.pmc_0321_edit('${name}`);
  assert.ok(start > 0, `0321 edits ${name}`);
  const block = TEXT.slice(start, TEXT.indexOf('$e$)));', start) + '$e$)'.length);
  return [...block.matchAll(/'from', \$e\$([\s\S]*?)\$e\$,\s*'to', \$e\$([\s\S]*?)\$e\$\)/gu)].map((m) => ({ from: m[1], to: m[2] }));
}
/** The text as it was before 0321: every declared edit undone, each found exactly once; unchanged where 0321 is not applied. */
export function before0321(name, text) {
  if (!text.includes('/* 0321 */')) return text;
  let out = text;
  for (const { from, to } of declaredEdits0321(name).reverse()) {
    assert.equal(out.split(to).length, 2, `${name}: 0321's edit is live once`);
    out = out.replace(to, () => from);
  }
  return out;
}
/** The Memory-control finalize core before 0321: the correction it now calls is put back where it was, word for word. */
export function before0321Finalize(text) {
  const start = text.indexOf("    -- 0321: the one correction, the screen's as well.\n");
  if (start < 0) return text;
  const last = "    IF applied = 'CORRECTED_TO_EXISTING' THEN reply := p_reply_if_existing; END IF;\n";
  const end = text.indexOf(last, start);
  assert.ok(end > start, '0321: the call stands in the core once');
  const moved = TEXT.slice(TEXT.indexOf('-- (moved)\n') + '-- (moved)\n'.length, TEXT.indexOf('\n-- (moved, end)'));
  const applied = "        applied := 'CORRECTED_TO_EXISTING';\n";
  assert.equal(moved.split(applied).length, 2);
  return text.slice(0, start) + moved.replace(applied, () => `${applied}        reply := p_reply_if_existing;\n`) + '\n' + text.slice(end + last.length);
}
