// R3 WP4-A (0326): the declared edits 0326 makes to live definitions, read from the migration text itself, for the earlier verifiers
// that pin such a definition: the pinned body plus exactly these edits, nothing else. Modelled on pmc-0318-anchor.mjs.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const TEXT = readFileSync(new URL('./migrations/0326_r3_wp4a_unified_foundation_v1.sql', import.meta.url), 'utf8').replace(/\r\n/gu, '\n');
/** Every edit of 0326, in its order: [{ n, fn, from, to }]; `fn` is the signature as the migration writes it. */
export const EDITS_0326 = Object.freeze([...TEXT.matchAll(/^    \((\d+), '([^']+)',\n\s+\$e\$([\s\S]*?)\$e\$,\n\s+\$e\$([\s\S]*?)\$e\$\)/gmu)]
  .map((m) => ({ n: Number(m[1]), fn: m[2], from: m[3], to: m[4] })));
assert.deepEqual(EDITS_0326.map((e) => e.n), Array.from({ length: EDITS_0326.length }, (_, i) => i + 1), '0326 declares its edits in order');

/** The text as it was before 0326: every declared edit undone, last first, each found exactly once; unchanged where 0326 is not applied. */
export function before0326(signature, text) {
  if (!text.includes('/* 0326')) return text;
  const edits = EDITS_0326.filter((e) => e.fn === signature || e.fn.split('(')[0] === signature);
  assert.ok(edits.length > 0, `0326 edits ${signature}`);
  let out = text.replace(/\r\n/gu, '\n');
  for (const { from, to } of [...edits].reverse()) {
    assert.equal(out.split(to).length, 2, `${signature}: 0326's edit is live once`);
    out = out.replace(to, () => from);
  }
  return out;
}
export const SESSION_MAP_0326 = 'public.get_session_historical_projection_v2(uuid,integer)';
