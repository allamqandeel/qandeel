// INTEL-SEMANTIC-REVIEW-01 ARC 2 Stage 5 (QAN-BL-INTEL-43, migration 0294): the declared edits 0294 makes to the derived
// Readings, read from the migration text itself, for the earlier verifiers that pin or re-derive that body.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

export const MIGRATION_0294 = '0294_intel_semantic_review_01_write_fence_cost_v1.sql';
export const RESTING_0294 = 'cognition_private.readings_resting_on_barred_memories_v1(uuid)';
export const PENDING_0294 = 'cognition_private.memories_pending_review_v1(uuid)';
const TEXT = readFileSync(new URL(`./migrations/${MIGRATION_0294}`, import.meta.url), 'utf8').replace(/\r\n/gu, '\n');
const EDITS = [...TEXT.slice(TEXT.indexOf(`isr01_0294_edit('${RESTING_0294}'`)).matchAll(/jsonb_build_object\('count', (\d+),\s*'from', \$e\$([\s\S]*?)\$e\$,\s*'to', \$e\$([\s\S]*?)\$e\$\)/gu)]
  .map((m) => ({ count: Number(m[1]), from: m[2], to: m[3] }));
assert.equal(EDITS.length, 4, '0294 declares four edits');

/** `body` (a live definition or source) of the derived Readings with exactly 0294's edits undone; anything else unchanged. */
export function before0294(body) {
  if (!body.includes('ISR-01 (0294): read below')) return body;
  let out = body.replace(/\r\n/gu, '\n');
  for (const e of [...EDITS].reverse()) {
    assert.equal(out.split(e.to).length - 1, e.count, 'the live body carries 0294\'s edit');
    out = out.split(e.to).join(e.from);
  }
  assert.ok(!out.includes('0294'), 'nothing of 0294 remains');
  return out;
}
