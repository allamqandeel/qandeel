// R2 WP2 — no repeated work, and nothing lost: API CI is five jobs side by side holding every step the one job held, and `main`
// takes a pull request's green result only for exactly the same content and tools.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import YAML from 'yaml';
import {
  EVIDENCE_SCHEMA, MERGE_EVIDENCE_MAX_AGE_DAYS, commonToolchain, mergedHead, planMerge, validateMergeEvidence,
} from '../scripts/validation/change-planner.mjs';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8').replace(/\r\n/gu, '\n');
const load = (file) => YAML.parse(read(`.github/workflows/${file}`), { maxAliasCount: -1 }).jobs;
const api = load('api-ci.yml');
const GATE_JOBS = ['verify-api-contracts', 'verify-api-preflight', 'verify-api', 'prove-live-call-and-media', 'prove-api-wire'];
const print = (s) => createHash('sha256').update(JSON.stringify([s.run ?? s.uses, s.env ?? null, s.with ?? null])).digest('hex').slice(0, 16);

const before = JSON.parse(read('tests/fixtures/r2-no-repeat/api-ci-steps-before-split.json')).steps.map(([name]) => name);
/** The names of `before` that no gate job runs. */
const lost = (jobs) => {
  const now = new Set(GATE_JOBS.flatMap((job) => jobs[job].steps.map((s) => s.name)));
  return before.filter((name) => !now.has(name));
};

test('every step the one job ran still runs in one of the five', () => {
  assert.ok(before.length > 400);
  assert.deepEqual(lost(api), []);
  const planted = structuredClone(api);
  planted['prove-api-wire'].steps.pop();
  assert.equal(lost(planted).length, 1, 'a dropped proof is seen');
});

test('the database verifiers keep one database and their order', () => {
  const names = api['verify-api'].steps.map((s) => s.name);
  const kept = before.filter((n) => names.includes(n) && n !== 'Build the API');
  assert.deepEqual(names.filter((n) => kept.includes(n)), kept);
});

test('each database job builds its own database from the same steps, before any proof', () => {
  const setup = ['Install PostgreSQL 17 (with pgvector) and Redis 7.4 from their official signed apt repositories',
    'Start PostgreSQL 17 and Redis 7.4 and prove both ready before any test', 'Build the API', 'Bootstrap fresh Supabase-compatible PostgreSQL roles',
    'Apply all migrations to fresh PostgreSQL'];
  const pick = (job) => setup.map((name) => print(api[job].steps.find((s) => s.name === name)));
  for (const job of ['prove-live-call-and-media', 'prove-api-wire']) {
    assert.deepEqual(pick(job), pick('verify-api'), job);
    assert.deepEqual(api[job].env, api['verify-api'].env, job);
    const names = api[job].steps.map((s) => s.name);
    assert.ok(names.findIndex((n) => /^Prove /u.test(n)) > names.indexOf(setup.at(-1)), job);
  }
});

test('the gate is green only when all five jobs are, and each is skipped only on proof', () => {
  const record = api.evidence.steps.find((s) => /record --workflow api-ci/u.test(s.run ?? '')).run;
  for (const job of GATE_JOBS) {
    assert.equal(api[job].if, "${{ !cancelled() && needs.plan.outputs.api_heavy != 'CARRY_FORWARD' }}", job);
    assert.equal(api[job]['continue-on-error'], undefined, job);
    assert.ok(api[job].steps.every((s) => s['continue-on-error'] === undefined && s.if === undefined), job);
    assert.ok(api.evidence.needs.includes(job), job);
    assert.ok(record.includes(`needs.${job}.result == 'success'`), job);
    assert.ok(record.includes(`needs.${job}.outputs.toolchain`), job);
  }
  assert.equal(record.match(/\.result == 'success'/gu).length, GATE_JOBS.length);
  assert.match(record, /&& 'success' \|\| 'failure' \}\}/u);
});

test('all four PostgREST lines still run on every pull request', () => {
  const step = api['prove-api-wire'].steps.at(-1);
  assert.match(step.run, /for version in v12\.2\.9 v13\.0\.8 v14\.18 v16\.4; do/u);
});

const TREE = 'a'.repeat(40);
const HEAD = 'b'.repeat(40);
const NOW = Date.parse('2026-12-29T12:00:00Z');
const TOOLS = 'node-v22.1.0 npm-10.9.0 ubuntu24-1 x64';
const record = (over = {}) => ({
  schema: EVIDENCE_SCHEMA, workflow: 'api-ci', gate: 'API_HEAVY', outcome: 'SUCCESS', disposition: 'EXECUTED', headSha: HEAD, treeSha: TREE,
  toolchain: TOOLS, authorityDigest: 'd', runId: '9', runAttempt: 1, recordedAt: '2026-12-28T12:00:00Z', ...over,
});
const expected = (over = {}) => ({
  workflow: 'api-ci', gate: 'API_HEAVY', headSha: HEAD, treeSha: TREE, toolchain: TOOLS, authorityDigest: 'd', runId: 9, latestAttempt: 1,
  runConclusion: 'success', evidenceJobConclusion: 'success', now: NOW, ...over,
});
const push = { event: 'push', ref: 'refs/heads/main' };
const decide = (r, e, context = push) => planMerge({ gate: e.gate, context, evidence: validateMergeEvidence(r, e) }).decision;

test('an identical merge is accepted; one changed byte, tool or a run that was not green brings the full cycle back', () => {
  assert.equal(decide(record(), expected()), 'CARRY_FORWARD');
  for (const [code, r, e] of [
    ['CONTENT_DIFFERS', record(), expected({ treeSha: 'c'.repeat(40) })],
    ['CONTENT_DIFFERS', record({ treeSha: undefined }), expected({ treeSha: undefined })],
    ['TOOLS_DIFFER', record(), expected({ toolchain: TOOLS.replace('v22.1.0', 'v22.1.1') })],
    ['TOOLS_DIFFER', record({ toolchain: '' }), expected({ toolchain: '' })],
    ['SOURCE_RUN_NOT_GREEN', record(), expected({ runConclusion: 'failure' })],
    ['SOURCE_RUN_NOT_GREEN', record(), expected({ runConclusion: 'cancelled' })],
    ['EVIDENCE_JOB_NOT_GREEN', record(), expected({ evidenceJobConclusion: null })],
    ['EVIDENCE_NOT_EXECUTED_ON_THIS_CONTENT', record({ disposition: 'CARRIED_FORWARD' }), expected()],
    ['PULL_REQUEST_NOT_GREEN', record({ outcome: 'FAILURE' }), expected()],
    ['NOT_THE_MERGED_HEAD', record({ headSha: 'c'.repeat(40) }), expected()],
    ['EVIDENCE_NOT_FROM_LATEST_ATTEMPT', record(), expected({ latestAttempt: 2 })],
    ['EVIDENCE_RUN_MISMATCH', record(), expected({ runId: 10 })],
    ['AUTHORITY_CHANGED', record(), expected({ authorityDigest: 'x' })],
    ['EVIDENCE_GATE_MISMATCH', record({ gate: 'MOBILE_CONTRACT' }), expected()],
    ['EVIDENCE_EXPIRED', record(), expected({ now: NOW + MERGE_EVIDENCE_MAX_AGE_DAYS * 86_400_000 })],
    ['EVIDENCE_EXPIRED', record({ recordedAt: 'never' }), expected()],
    ['EVIDENCE_MISSING', null, expected()],
    ['GATE_NOT_REUSABLE', record({ gate: 'MOBILE_NATIVE_BINARY' }), expected({ gate: 'MOBILE_NATIVE_BINARY' })],
  ]) {
    assert.equal(decide(r, e), 'RUN', code);
    assert.ok(validateMergeEvidence(r, e).refusals.some((x) => x.startsWith(`${code}:`)), code);
  }
  for (const context of [{ event: 'push', ref: 'refs/heads/x' }, { event: 'schedule', ref: 'refs/heads/main' }, { event: 'pull_request' }, undefined]) {
    assert.equal(planMerge({ gate: 'API_HEAVY', context, evidence: { ok: true } }).decision, 'RUN');
  }
});

test('an unknown tool set or a push that is not a merge never matches', () => {
  assert.equal(commonToolchain([TOOLS, TOOLS]), TOOLS);
  for (const bad of [[TOOLS, `${TOOLS}x`], [TOOLS, ''], ['', ''], [], undefined]) assert.equal(commonToolchain(bad), '');
  assert.equal(mergedHead(`${TREE} ${HEAD}`), HEAD);
  for (const bad of [TREE, `${TREE} ${HEAD} ${TREE}`, '', null, 'x y']) assert.equal(mergedHead(bad), null);
});

test('an accepted merge still gets its health check, and a failed one is not green', () => {
  for (const [file, gate] of [['api-ci.yml', 'api_heavy'], ['mobile-ci.yml', 'mobile_contract']]) {
    const jobs = load(file);
    assert.equal(jobs['main-health'].if, `\${{ github.event_name == 'push' && needs.plan.outputs.${gate} == 'CARRY_FORWARD' }}`);
    assert.ok(jobs.evidence.needs.includes('main-health'));
    const run = jobs.evidence.steps.map((s) => s.run ?? '').join('\n');
    assert.match(run, /--bound-result "\$\{\{ github\.event_name == 'push' && needs\.main-health\.result \|\| /u);
    assert.match(run, /--contracts "\$\{\{ github\.event_name == 'push' && 'main-health' \|\| /u);
  }
});
