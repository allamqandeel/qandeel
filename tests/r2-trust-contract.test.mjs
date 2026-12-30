// R2 WP1 — Trust: a CI result means what it says (docs/final-roadmap/ANDEEL_R2_CI_ENGINEERING_EFFICIENCY_EXECUTION_CONTRACT_v1.md).
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import test from 'node:test';
import YAML from 'yaml';
import { fileURLToPath } from 'node:url';
import { judgeJob, judgeRun, readCases } from '../scripts/validation/ci-verdict.mjs';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8').replace(/\r\n/gu, '\n');
const run = (name) => JSON.parse(read(`tests/fixtures/ci-verdict/${name}.json`));
const known = JSON.parse(read('scripts/validation/known-main-failures.json')).failures;

test('the three real runs of main 491785e4: a missing machine is NOT TESTED, the app defect is PRODUCT FAILED', () => {
  // What was known when these three ran; the live list has moved on since.
  const then = [{ workflow: 'Mobile CI', job: 'iOS Release simulator app — BUILD PRODUCER' }, { workflow: 'iOS World gate (COSMOS stages, touch)', job: 'iOS World gate — iPhone SE (3rd generation)|iPhone 16e en' }];
  const mobile = judgeRun(run('mobile-ci'), { known: then });
  assert.equal(mobile.result, 'ENVIRONMENT FAILED');
  assert.deepEqual(mobile.notTested, ['iOS Release simulator app — BUILD PRODUCER']);
  assert.equal(mobile.jobs.find((j) => j.name === 'Validation evidence (VAL-01)').result, 'FOLLOWS');
  const world = judgeRun(run('world-gate'), { known: then });
  assert.equal(world.result, 'ENVIRONMENT FAILED');
  assert.equal(world.jobs.filter((j) => j.result === 'PASSED').length, 3);
  const call = judgeRun(run('live-call-gate'), { cases: readCases('case\tresult\tdetail\nITG-01\tPASS\tx\nITG-03\tFAIL\tlost\nITG-07\tNOT TESTED\tnot reached\n'), known });
  assert.equal(call.result, 'PRODUCT FAILED');
  assert.deepEqual([call.failedCases, call.notTested], [['ITG-03'], ['ITG-07']]);
  assert.ok(call.known.some((k) => k.item === 'QAN-BL-VOICE-24') && mobile.known.length === 1 && world.known.length === 1);
});

test('nothing red reads as a pass, and doubt reads as a product failure', () => {
  const job = (conclusion, steps = [], name = 'j') => ({ name, conclusion, steps });
  const ok = job('success', [{ name: 's', conclusion: 'success' }], 'ok');
  const result = (...jobs) => judgeRun({ conclusion: 'failure', workflowName: 'w', jobs }).result;
  assert.equal(judgeRun({ conclusion: 'success', workflowName: 'w', jobs: [ok] }).result, 'PASSED');
  assert.equal(result(ok), 'PRODUCT FAILED', 'a run GitHub calls failed is never PASSED');
  assert.equal(result(job('skipped')), 'PRODUCT FAILED', 'a run in which nothing ran proves nothing');
  assert.equal(result(ok, job('failure', [{ name: 'Test the API', conclusion: 'failure' }])), 'PRODUCT FAILED');
  assert.equal(result(ok, job('cancelled', [{ name: 'Test the API', conclusion: 'failure' }])), 'PRODUCT FAILED', 'a check that failed before the job was stopped still counts');
  assert.equal(result(ok, job('timed_out', [{ name: 'Prove', conclusion: 'cancelled' }])), 'PRODUCT FAILED', 'a time limit is not excused');
  assert.equal(result(ok, job('failure', [], 'a'), job('failure', [{ name: 'x', conclusion: 'failure' }], 'b')), 'PRODUCT FAILED', 'an environment failure never covers a product one');
  assert.equal(result(ok, job('failure', [{ name: 'x', conclusion: 'failure' }], 'Validation evidence (VAL-01)')), 'PRODUCT FAILED', 'a recorder that fails alone is itself the failure');
  // A gate's own case table can say that nothing failed; one FAIL in it decides the other way.
  const gate = job('failure', [{ name: 'Prove', conclusion: 'failure' }]);
  assert.equal(judgeJob(gate, [{ name: 'A', result: 'NOT TESTED', detail: 'INFRASTRUCTURE: no driver' }]).result, 'ENVIRONMENT FAILED');
  assert.equal(judgeJob(gate, [{ name: 'A', result: 'NOT TESTED', detail: 'INFRASTRUCTURE: no driver' }, { name: 'B', result: 'FAIL', detail: '' }]).result, 'PRODUCT FAILED');
  assert.equal(judgeJob(gate, [{ name: 'A', result: 'NOT TESTED', detail: 'not reached' }]).result, 'NOT TESTED', 'its own name, and it still blocks');
  assert.equal(judgeJob(gate, [{ name: 'A', result: 'NOT TESTED', detail: 'INFRASTRUCTURE: no driver' }, { name: 'B', result: 'NOT TESTED', detail: 'did not open' }]).result, 'NOT TESTED', 'one unexplained case is not excused by the others');
});

test('every known failure names an open item, its owner and what removes it, and points at a real workflow', () => {
  const backlog = read('docs/qandeel-canonical-backlog-v1.md');
  const names = ['mobile-ci', 'cosmos-ios-world-gate', 'ios-targeted-gate', 'api-ci'].map((f) => /^name: (.+)$/mu.exec(read(`.github/workflows/${f}.yml`))[1]);
  for (const k of known) {
    const row = backlog.split('\n').find((l) => l.startsWith(`| \`${k.item}\` |`)) ?? '';
    assert.ok(row.includes(`| \`${k.owner} —`), `${k.item} is owned by ${k.owner} in the Backlog`);
    assert.doesNotMatch(row, /TOMBSTONE|MERGED/u, `${k.item} is open`);
    assert.ok(names.includes(k.workflow), k.workflow);
    assert.ok(['PRODUCT', 'TEST', 'ENVIRONMENT'].includes(k.kind) && k.what && k.removedBy && (k.case || k.job));
  }
});

test('the former preflight is its six named parts, each once, in order, before any database step', () => {
  const pkg = JSON.parse(read('package.json')).scripts;
  const ci = read('.github/workflows/api-ci.yml');
  const parts = ['test:him-structured-measurement-preflight-contract', 'test:api', 'test:database', 'typecheck:api', 'typecheck:api-scripts', 'build:api'];
  assert.equal(pkg['verify:api-preflight'], parts.map((p) => `npm run ${p}`).join(' && '));
  assert.equal(pkg['verify:him-measurement-preflight'], undefined, 'the misleading name is gone');
  const at = parts.map((p) => { assert.equal(ci.split(`run: npm run ${p}}`).length, 2, `${p} is one step`); return ci.indexOf(`run: npm run ${p}}`); });
  assert.deepEqual(at, [...at].sort((a, b) => a - b));
  assert.ok(at[5] < ci.indexOf('name: Bootstrap fresh Supabase-compatible PostgreSQL roles'));
  assert.equal(pkg['typecheck:api-scripts'], 'node node_modules/typescript/bin/tsc -p apps/api/tsconfig.scripts.json --noEmit');
});

test('the proof cleanup is itself proven in CI, with a planted leak, before the proofs that rely on it', () => {
  const ci = read('.github/workflows/api-ci.yml');
  const at = ci.indexOf('run: npm run prove:proof-teardown:integration');
  assert.ok(at > ci.indexOf('name: Apply all migrations to fresh PostgreSQL') && at < ci.indexOf('S8B05_CP3_PROFILES: SHIPPED'));
  const proof = read('apps/api/scripts/r2-proof-teardown-proof.ts');
  assert.ok(proof.includes("['r2_unlinked: 0 -> 1']") && proof.includes("await client.query('ROLLBACK')"), 'a planted leak is named; nothing is left');
});

test('the simulator touch detector: a real dropped tap is proven, a real delivered one is not, and neither is a doubt', () => {
  const detect = (input) => spawnSync(process.execPath, [fileURLToPath(new URL('../scripts/ios-targeted-gate/touch-drop.mjs', import.meta.url)), input], { encoding: 'utf8' });
  const fixture = (n) => fileURLToPath(new URL(`./fixtures/ios-touch-drop/${n}.txt`, import.meta.url));
  assert.equal(detect(fixture('dropped')).status, 0);
  assert.match(detect(fixture('delivered')).stdout, /"dropped":false/u);
  assert.equal(detect(fixture('delivered')).status, 1);
  assert.equal(detect('none').status, 1, 'no log proves nothing');
});

// ts-node reads no ambient declaration and `pg` ships no types here: a typed import of it stops the proof before it starts.
test('no proof script imports pg in a way its own command cannot compile', () => {
  const dir = new URL('../apps/api/scripts/', import.meta.url);
  for (const file of readdirSync(dir).filter((f) => f.endsWith('.ts'))) {
    assert.doesNotMatch(readFileSync(new URL(file, dir), 'utf8'), /^import (?!type)[^\n]* from 'pg';/mu, file);
  }
});

// A comma in an unquoted `{name: …}` makes new keys. YAML accepts them and GitHub refuses the whole file, so nothing runs (seen on 2026-12-29).
const JOB_KEYS = ['name', 'needs', 'if', 'runs-on', 'timeout-minutes', 'env', 'outputs', 'steps', 'strategy', 'permissions', 'concurrency', 'services', 'container',
  'defaults', 'environment', 'continue-on-error', 'uses', 'with', 'secrets'];
const STEP_KEYS = ['name', 'id', 'if', 'run', 'uses', 'with', 'env', 'working-directory', 'shell', 'timeout-minutes', 'continue-on-error'];
const unknownKeys = (text) => Object.entries(YAML.parse(text, { maxAliasCount: -1 }).jobs).flatMap(([job, body]) => [
  ...Object.keys(body).filter((k) => !JOB_KEYS.includes(k)).map((k) => `${job}: ${k}`),
  ...(body.steps ?? []).flatMap((s, i) => [
    ...Object.keys(s).filter((k) => !STEP_KEYS.includes(k)).map((k) => `${job} step ${i + 1}: ${k}`),
    ...((s.run === undefined) === (s.uses === undefined) ? [`${job} step ${i + 1}: needs exactly one of run and uses`] : []),
  ]),
]);
test('every workflow has only keys GitHub knows', () => {
  const dir = new URL('../.github/workflows/', import.meta.url);
  for (const file of readdirSync(dir).filter((f) => f.endsWith('.yml'))) assert.deepEqual(unknownKeys(read(`.github/workflows/${file}`)), [], file);
  assert.deepEqual(unknownKeys('jobs:\n  a:\n    steps:\n      - {name: One, two, run: x}\n'), ['a step 1: two']);
});
