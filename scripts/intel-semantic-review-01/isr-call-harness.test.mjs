// INTEL-SEMANTIC-REVIEW-01 — the live call reconciliation harness as a node test (WP1.8 call path, FIX-03). It needs a
// disposable isr_* database migrated through ISR-01 (isr-db.mjs clone / apply); without ISR_CALL_HARNESS_DB it is skipped.
//   ISR_CALL_HARNESS_DB=isr_<name> node --test scripts/intel-semantic-review-01/isr-call-harness.test.mjs
// Synthetic and provider-free: see isr-call-harness.ts.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = resolve(HERE, '..', '..');
const DB = process.env.ISR_CALL_HARNESS_DB ?? '';

test('ISR-01 live call reconciliation: every scenario runs through the real call path and reconciles with no mismatch class', { skip: !DB && 'ISR_CALL_HARNESS_DB is not set' }, () => {
  const dir = mkdtempSync(join(tmpdir(), 'isr-call-'));
  try {
    const out = join(dir, 'report.json');
    const run = spawnSync(process.execPath, [join(REPO, 'node_modules', 'ts-node', 'dist', 'bin.js'), '--project', join(REPO, 'apps', 'api', 'tsconfig.json'),
      join(HERE, 'isr-call-harness.ts'), `--out=${out}`], { cwd: REPO, env: { ...process.env, ISR_DB: DB }, encoding: 'utf8', timeout: 600_000 });
    assert.equal(run.status, 0, 'the harness completed every scenario');
    const report = JSON.parse(readFileSync(out, 'utf8'));
    assert.deepEqual(report.scenarios.map((s) => s.id), ['C1', 'C2', 'C3', 'C4', 'C5', 'C6']);
    for (const s of report.scenarios) {
      assert.equal(s.error, undefined, `${s.id} ran`);
      assert.deepEqual(s.mismatches, [], `${s.id}: no mismatch class`);
      assert.equal(s.counts.durableUserTurns, s.counts.said, `${s.id}: every spoken line is a durable turn`);
      assert.equal(s.counts.analysisQueue, 2 * s.counts.durableUserTurns, `${s.id}: each exchange's two halves are queued once`);
    }
    const barge = report.scenarios.find((s) => s.id === 'C2');
    assert.equal(barge.counts.interruptedDurable, 1, 'the barge-in is durable');
    const pause = report.scenarios.find((s) => s.id === 'C5');
    assert.deepEqual(pause.observations, [{ kind: 'QUEUED_WHILE_NOT_PERMITTED', halves: 1 }], 'the paused turn is queued and stamped not permitted');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
