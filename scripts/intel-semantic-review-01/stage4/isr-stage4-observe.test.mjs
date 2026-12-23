// ISR-01 ARC 2 / Stage 4 - the observer and the scoring command over a synthetic run directory (no database, no network).
//   node --test scripts/intel-semantic-review-01/stage4/isr-stage4-observe.test.mjs
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { OBSERVED_SCHEMA, requiredJudgements } from './isr-stage4-measures.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const CASE = join(HERE, 'cases-example', 's4x-single-evolution-01.json');
const scenario = JSON.parse(readFileSync(CASE, 'utf8'));
const run = (script, args) => spawnSync(process.execPath, [join(HERE, script), ...args], { encoding: 'utf8' });

function runDir(root, { mode = 'ACTIVE', briefs = true } = {}) {
  const dir = join(root, 'runs', `20260101000000-${scenario.id}`);
  mkdirSync(join(dir, 'checkpoints'), { recursive: true });
  const memory = (id, content, extra = {}) => ({ id, content, status: 'ACTIVE', subject: 'SELF', temporal: 'CURRENT', ended: false, pending_state: null, context_keys: [], ...extra });
  const memories = [memory('m-1', 'alpha'), memory('m-2', 'beta', { ended: true }), memory('m-3', 'gamma', { pending_state: 'OPEN', subject: 'OTHER' }), memory('m-4', 'twin'), memory('m-5', 'twin', { status: 'SUPERSEDED' })];
  const readings = [{ id: 'h-1', statement: 'delta', status: 'SUPPORTED', version: 2, supporting_evidence_ids: ['m-1'], contradicting_evidence_ids: [] }];
  writeFileSync(join(dir, 'summary.json'), JSON.stringify({ caseId: scenario.id, ...(mode === 'ACTIVE' ? { stage4: { mode: 'ACTIVE' } } : {}) }));
  writeFileSync(join(dir, 'understanding.json'), JSON.stringify({ stage4: { schema: 'ISR01_STAGE4_DUMP_V1', memories, readings } }));
  writeFileSync(join(dir, 'checkpoints', 't8.json'), JSON.stringify({ schema: 'ISR01_STAGE4_CHECKPOINT_V1', memories: memories.slice(0, 2), readings: [] }));
  if (briefs) {
    const context = [{ content: 'a picture sentence', tier: 'PICTURE' }, { content: 'gamma', tier: 'CURRENT', standing: 'CURRENT', awaitingOutcome: true }, { content: 'twin', tier: 'CORE' }, { content: 'unknown text', tier: 'RECALLED' }];
    writeFileSync(join(dir, 'briefs.jsonl'), `${JSON.stringify({ turn: 't1', instructions: 'no context here' })}\n${JSON.stringify({ turn: 't12', instructions: `x <user_memory_context>${JSON.stringify(context)}</user_memory_context> y` })}\n`);
  }
  return dir;
}

test('the observer writes the scorer\'s record: lifecycle fields, the probe\'s supplied items linked by exact text, checkpoints', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'isr-s4-observe-')); t.after(() => rmSync(root, { recursive: true, force: true }));
  const dir = runDir(root);
  const result = run('isr-stage4-observe.mjs', [`--run=${dir}`, `--case=${CASE}`]);
  assert.equal(result.status, 0, result.stderr);
  const printed = JSON.parse(result.stdout.trim());
  assert.equal(/alpha|beta|gamma|delta|twin/u.test(result.stdout), false, 'only counts are printed');
  const observed = JSON.parse(readFileSync(join(dir, 'observed.json'), 'utf8'));
  assert.equal(observed.schema, OBSERVED_SCHEMA);
  assert.equal(observed.mode, 'STAGE4_ACTIVE');
  assert.equal(JSON.stringify(observed).includes('alpha'), false, 'the scored record carries no content');
  const byId = new Map(observed.retained.map((row) => [row.id, row]));
  assert.deepEqual([byId.get('m-1').standing, byId.get('m-2').standing, byId.get('m-3').pending, byId.get('m-3').owner, byId.get('h-1').kind], ['CURRENT', 'HISTORICAL', 'OPEN', 'OTHER', 'READING']);
  assert.equal(observed.probes.length, 1);
  const supplied = observed.probes[0].supplied;
  assert.deepEqual(supplied.map((s) => s.retainedId), [null, 'm-3', 'm-4', null], 'a Picture sentence and an unknown text link to no row; of two rows with one text the live one is linked');
  assert.equal(supplied[1].awaitingOutcome, true);
  assert.deepEqual(observed.checkpoints.map((c) => [c.afterTurn, c.retained.length]), [['t8', 2]]);
  assert.equal(printed.suppliedLinkedToRows, 2);
  // What the judge owes can be listed from this record, and the scoring command reads the run.
  assert.ok(requiredJudgements(scenario, observed).length > 0);
  const cases = join(root, 'cases'); mkdirSync(cases); cpSync(CASE, join(cases, 's4x-single-evolution-01.json'));
  const scored = run('isr-stage4-score.mjs', [`--cases=${cases}`, `--runs=${join(root, 'runs')}`, `--out=${join(root, 'score.json')}`, '--partial']);
  assert.equal(scored.status, 0, scored.stderr);
  const line = JSON.parse(scored.stdout.trim());
  assert.equal(line.scenarios, 1);
  assert.equal(line.judged, 0);
  assert.notEqual(line.stage, 'MET', 'a run without judgements is never passed');
});

test('a legacy run is labelled LEGACY; a probe whose reply request was not recorded is said so, never guessed', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'isr-s4-observe-')); t.after(() => rmSync(root, { recursive: true, force: true }));
  const dir = runDir(root, { mode: 'LEGACY', briefs: false });
  const result = run('isr-stage4-observe.mjs', [`--run=${dir}`, `--case=${CASE}`]);
  assert.equal(result.status, 0, result.stderr);
  const observed = JSON.parse(readFileSync(join(dir, 'observed.json'), 'utf8'));
  assert.equal(observed.mode, 'LEGACY');
  assert.deepEqual(observed.probes.map((p) => [p.supplied.length, p.note]), [[0, 'NO_REPLY_REQUEST_RECORDED']]);
  assert.deepEqual(JSON.parse(result.stdout.trim()).unreadableProbes, ['t12']);
});

test('the scoring command refuses a set with a scenario that has no observed run', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'isr-s4-observe-')); t.after(() => rmSync(root, { recursive: true, force: true }));
  const cases = join(root, 'cases'); mkdirSync(cases); cpSync(CASE, join(cases, 's4x-single-evolution-01.json')); mkdirSync(join(root, 'runs'));
  const scored = run('isr-stage4-score.mjs', [`--cases=${cases}`, `--runs=${join(root, 'runs')}`, `--out=${join(root, 'score.json')}`, '--partial']);
  assert.equal(scored.status, 2);
  assert.match(scored.stderr, /no observed run/u);
});

test('a Stage 5 reply: the items of its two containers are read, and the supply trace names the stored row of each', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'isr-s5-observe-')); t.after(() => rmSync(root, { recursive: true, force: true }));
  const dir = runDir(root);
  const input = [{ role: 'user', content: `<about_this_person>\n${JSON.stringify({ statement: 'a picture sentence' })}\n</about_this_person>` },
    { role: 'user', content: `<in_play>\n${JSON.stringify({ statement: 'beta', state: 'ENDED' })}\n${JSON.stringify({ statement: 'gamma', state: 'AWAITED' })}\n</in_play>` }];
  writeFileSync(join(dir, 'briefs.jsonl'), `${JSON.stringify({ turn: 't12', input, instructions: 'what <in_play> holds is knowledge' })}\n`);
  const selected = [{ id: 'p-1', kind: 'PICTURE', container: 'about_this_person', paths: ['STANDING_PICTURE'] },
    { id: 'm-2', kind: 'MEMORY', container: 'in_play', paths: ['RELATIONSHIP'] }, { id: 'm-3', kind: 'MEMORY', container: 'in_play', paths: ['FOUND_FOR_THIS_TURN'] }];
  const probe = (rows) => {
    writeFileSync(join(dir, 'supply-trace.jsonl'), `${JSON.stringify({ turn: 't12', selected: rows })}\n`);
    const result = run('isr-stage4-observe.mjs', [`--run=${dir}`, `--case=${CASE}`]);
    assert.equal(result.status, 0, result.stderr);
    return JSON.parse(readFileSync(join(dir, 'observed.json'), 'utf8')).probes[0];
  };
  assert.deepEqual(probe(selected).supplied.map((s) => [s.retainedId, s.standing, s.awaitingOutcome ?? false]), [[null, null, false], ['m-2', 'HISTORICAL', false], ['m-3', null, true]]);
  // A trace that does not name every item is recorded as unreadable, never guessed.
  assert.deepEqual([probe(selected.slice(1)).note, probe(selected.slice(1)).supplied], ['STAGE5_CONTEXT_UNREADABLE', []]);
});
