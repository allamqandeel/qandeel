// R2 WP3 — tests by impact: the live-call gate carries a result only on proof, and a change to any part of the product runs its checks.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import YAML from 'yaml';
import { GATE_JOB, cannotReach, planLiveCallGate } from '../scripts/ios-targeted-gate/plan-gate.mjs';
import { planWorldGate } from '../scripts/cosmos-ios-world/world-gate-impact.mjs';
import { domainsOf } from '../scripts/validation/change-planner.mjs';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8').replace(/\r\n/gu, '\n');
const gate = YAML.parse(read('.github/workflows/ios-targeted-gate.yml'));
const green = (over = {}) => ({ runId: 7, headSha: 'a', conclusion: 'success', jobConclusion: 'success', ancestor: true, containsBase: true, delta: ['docs/x.md'], ...over });
const plan = (evidence, over = {}) => planLiveCallGate({ event: 'pull_request', headContainsBase: true, evidence, ...over });

test('an earlier green result stands only when nothing changed since can reach the gate', () => {
  const kept = plan([green({ delta: ['docs/x.md', 'tests/a.test.mjs', 'apps/mobile/src/call/__tests__/x.test.tsx', 'apps/api/src/voice/x.spec.ts'] })]);
  assert.equal(kept.decision, 'CARRY_FORWARD');
  assert.equal(kept.source, 7);
  assert.equal(kept.skipped.length, 4);
  assert.ok(kept.skipped.every((s) => s.why), 'every skipped file has its reason');
  for (const [why, evidence, over] of [
    ['a red run', [green({ conclusion: 'failure' })]], ['a gate job that did not pass', [green({ jobConclusion: 'skipped' })]], ['a job not found', [green({ jobConclusion: null })]],
    ['a head outside this history', [green({ ancestor: false })]], ['a head tested on an older base', [green({ containsBase: false })]],
    ['a change set that could not be read', [green({ delta: null })]], ['no evidence', []], ['evidence that is not a list', null],
    ['a push to main', [green()], { event: 'push' }], ['a manual run', [green()], { event: 'workflow_dispatch' }], ['a moved base', [green()], { headContainsBase: false }],
  ]) assert.equal(plan(evidence, over).decision, 'RUN', why);
});

test('every input the gate names, and every path nobody classified, runs it', () => {
  const inputs = gate.on.pull_request.paths.map((p) => p.replace('/**', '/any-file.ts').replace('*', 'x'));
  assert.deepEqual(gate.on.push.paths, gate.on.pull_request.paths);
  for (const file of [...inputs, 'apps/mobile/src/cosmos/x.ts', 'apps/api/src/conversation/x.ts', 'apps/api/scripts/x.ts', 'package.json', 'apps/mobile/app.json',
    'scripts/x.mjs', 'new-folder/x', '', undefined]) assert.equal(cannotReach(file), null, String(file));
});

test('the workflow skips the gate only on the literal answer, and names the job the evidence looks for', () => {
  assert.equal(gate.jobs['live-call'].name, GATE_JOB);
  assert.deepEqual(gate.jobs['live-call'].needs, ['plan']);
  assert.equal(gate.jobs['live-call'].if, "${{ !cancelled() && needs.plan.outputs.decision != 'CARRY_FORWARD' }}");
  assert.deepEqual(gate.jobs.plan.permissions, { contents: 'read', actions: 'read' });
});

test('one change in the API, the database, the app, the Map or a call each reaches the checks that can catch it', () => {
  const world = (f) => planWorldGate([f]).decision;
  const call = (f) => gate.on.pull_request.paths.some((p) => (p.endsWith('/**') ? f.startsWith(p.slice(0, -2)) : f === p));
  assert.ok(domainsOf('apps/api/src/memory/memory.service.ts').includes('API_HEAVY'));
  assert.ok(domainsOf('database/migrations/0324_x.sql').includes('API_HEAVY'));
  assert.ok(['MOBILE_CONTRACT', 'MOBILE_NATIVE_BINARY'].every((d) => domainsOf('apps/mobile/src/settings/x.ts').includes(d)));
  assert.equal(world('apps/mobile/src/cosmos/index.ts'), 'RUN');
  assert.ok(call('apps/mobile/src/voice-call/live-call-client.ts') && call('apps/api/src/voice/call/x.ts'));
  assert.equal(world('some/unknown/file'), 'RUN');
  assert.ok(domainsOf('some/unknown/file').length >= 5, 'an unknown path reaches every gate');
});
