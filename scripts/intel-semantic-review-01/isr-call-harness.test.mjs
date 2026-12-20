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

function harness(dir, extra = []) {
  const out = join(dir, 'report.json');
  const run = spawnSync(process.execPath, [join(REPO, 'node_modules', 'ts-node', 'dist', 'bin.js'), '--project', join(REPO, 'apps', 'api', 'tsconfig.json'),
    join(HERE, 'isr-call-harness.ts'), `--out=${out}`, ...extra], { cwd: REPO, env: { ...process.env, ISR_DB: DB }, encoding: 'utf8', timeout: 600_000 });
  return { run, report: run.status === 0 ? JSON.parse(readFileSync(out, 'utf8')) : null };
}

test('ISR-01 live call reconciliation: every scenario runs through the real call path and reconciles with no mismatch class', { skip: !DB && 'ISR_CALL_HARNESS_DB is not set' }, () => {
  const dir = mkdtempSync(join(tmpdir(), 'isr-call-'));
  try {
    const { run, report } = harness(dir);
    assert.equal(run.status, 0, 'the harness completed every scenario');
    assert.deepEqual(report.scenarios.map((s) => s.id), ['C1', 'C2', 'C3', 'C4', 'C5', 'C6', 'C7']);
    for (const s of report.scenarios) {
      assert.equal(s.error, undefined, `${s.id} ran`);
      assert.deepEqual(s.mismatches, [], `${s.id}: no mismatch class`);
      assert.equal(s.counts.durableUserTurns, s.counts.said, `${s.id}: every spoken line is a durable turn`);
      assert.equal(s.counts.analysisQueue, 2 * s.counts.durableUserTurns, `${s.id}: each exchange's two halves are queued once`);
      // B-6.7: the analysis worker ran and settled every half.
      assert.equal(s.counts.analysisComplete, s.counts.analysisQueue, `${s.id}: the worker settled every half COMPLETE`);
    }
    // B-6.7: a plain call asks the (fake) provider once per half; INTERPRETATION HELD asks nothing, the call goes on, and the
    // person's turns are owed.
    const plain = report.scenarios.find((s) => s.id === 'C1');
    assert.equal(plain.counts.providerCalls, plain.counts.analysisQueue, 'C1: one counted segmentation per half');
    const held = report.scenarios.find((s) => s.id === 'C7');
    assert.equal(held.counts.providerCalls, 0, 'C7: no provider call under HELD');
    assert.equal(held.counts.owedRecords, held.counts.durableUserTurns, 'C7: each person turn committed while HELD is owed');
    assert.equal(held.counts.durableAndeelTurns, held.counts.said, 'C7: every turn answered (the conversation is not disrupted)');
    const barge = report.scenarios.find((s) => s.id === 'C2');
    assert.equal(barge.counts.interruptedDurable, 1, 'the barge-in is durable');
    const pause = report.scenarios.find((s) => s.id === 'C5');
    assert.deepEqual(pause.observations, [{ kind: 'QUEUED_WHILE_NOT_PERMITTED', halves: 1 }], 'the paused turn is queued and stamped not permitted');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('ISR-01 B-6.7 NEGATIVE CONTROL: with the worker precheck answering PROCEED, the reconciliation finds M-PROVIDER', { skip: !DB && 'ISR_CALL_HARNESS_DB is not set' }, () => {
  const dir = mkdtempSync(join(tmpdir(), 'isr-call-neg-'));
  try {
    const { run, report } = harness(dir, ['--scenario=C5,C7', '--negative=no-precheck']);
    assert.equal(run.status, 0, 'the harness ran');
    for (const s of report.scenarios) assert.ok(s.mismatches.some((m) => m.class === 'M-PROVIDER'), `${s.id}: M-PROVIDER found`);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('ISR-01 Stage 3 live-call evaluation: timed segments, reconciliation during the call, A1-L1 / L2 / L3 / K2 measured', { skip: !DB && 'ISR_CALL_HARNESS_DB is not set' }, () => {
  const dir = mkdtempSync(join(tmpdir(), 'isr-call-s3-'));
  try {
    const { run, report } = harness(dir, ['--stage3=live', `--segments=${join(HERE, 'cases', 'stage3-call-segments.json')}`]);
    assert.equal(run.status, 0, 'the Stage 3 call ran');
    const [s] = report.scenarios;
    assert.equal(s.error, undefined);
    const m = s.stage3;
    assert.equal(m['A1-L1_disputed'], 2);
    assert.equal(m['A1-L1_reconciled_agrees_with_reference_pct'], 100);
    assert.deepEqual(m['A1-L2_late_corrections_applied_during_call'], { needed: 1, duringCall: 1, afterCall: 0, pct: 100 });
    assert.equal(m['A1-L3_visible_latency_ms'].n, 1);
    assert.equal(m['A1-K2_first_half_topics_visible_pct'], 100);
    assert.equal(m['A1-L4'], 'INVARIANT_TEST');
    assert.deepEqual(m.consolidation.verdicts, { LIVE_ADOPTED: 1, DURABLE_STANDS: 1 });
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('ISR-01 Stage 3 live-call evaluation refuses a paid run (no paid composition in this lane)', { skip: !DB && 'ISR_CALL_HARNESS_DB is not set' }, () => {
  const dir = mkdtempSync(join(tmpdir(), 'isr-call-s3p-'));
  try {
    const { run } = harness(dir, ['--stage3=live', `--segments=${join(HERE, 'cases', 'stage3-call-segments.json')}`, '--paid']);
    assert.notEqual(run.status, 0);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
