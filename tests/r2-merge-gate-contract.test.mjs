// R2 WP5 — merge-gate: one honest result for a pull request to `main` (docs/final-roadmap/ANDEEL_R2_WP5_PROPOSAL_v1.md).
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import test from 'node:test';
import YAML from 'yaml';
import { SELF, decide, neededGates, pathMatches, readExceptions, render } from '../scripts/validation/merge-gate.mjs';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8').replace(/\r\n/gu, '\n');
const workflows = readdirSync(new URL('../.github/workflows/', import.meta.url)).filter((f) => f.endsWith('.yml'))
  .map((f) => { const y = YAML.parse(read(`.github/workflows/${f}`)); return { file: `.github/workflows/${f}`, name: y.name, on: y.on }; });
const needed = (...changed) => neededGates(workflows, changed).filter((g) => g.needed).map((g) => g.name).sort();

const HEAD = 'a'.repeat(40);
const job = (name, conclusion, steps = [{ name: 's', conclusion }]) => ({ name, conclusion, steps });
const run = (conclusion, jobs, more = {}) => ({ id: 1, status: 'completed', conclusion, created: '2026-12-30T10:00:00Z', jobs, casesOf: () => null, ...more });
const one = (r, { exceptions = [], ...more } = {}) => decide({ gates: [{ name: 'Gate', needed: true, run: r }], exceptions, ...more });
const good = run('success', [job('Test', 'success')]);
const bad = run('failure', [job('Test', 'failure')]);
const lost = run('failure', [job('Build', 'cancelled', [])]);
const cases = (...rows) => rows.map(([name, result, detail = '']) => ({ name, result, detail }));
const phone = (...rows) => run('failure', [job('Cell', 'failure')], { casesOf: () => cases(...rows) });

test('it finds the gates a change needs from the real path filters, and a new gate joins by itself', () => {
  assert.deepEqual(needed('apps/api/src/voice/x.ts'), ['API CI', 'iOS Targeted Gate (live call)']);
  assert.ok(needed('apps/mobile/src/cosmos/x.ts').includes('iOS World gate (COSMOS stages, touch)'));
  assert.ok(needed('apps/mobile/src/cosmos/x.ts').includes('Mobile CI'));
  assert.deepEqual(needed('README.md'), []);
  assert.ok(neededGates([...workflows, { file: 'n.yml', name: 'New', on: { pull_request: null } }], ['README.md']).some((g) => g.name === 'New' && g.needed));
  assert.ok(!neededGates(workflows, ['README.md']).some((g) => g.name === 'merge-gate'), 'it never waits for itself');
});

test('a path filter it cannot read is an error, never an excuse', () => {
  assert.ok(pathMatches('apps/**', 'apps/a/b.ts') && pathMatches('a/x-*/**', 'a/x-1/b/c') && pathMatches('package-lock.json', 'package-lock.json'));
  assert.ok(!pathMatches('a/*.yml', 'a/b/c.yml') && !pathMatches('package.json', 'packageXjson') && !pathMatches('apps/**', 'app/x'));
  assert.throws(() => pathMatches('!docs/**', 'docs/a'));
  assert.throws(() => neededGates([{ file: 'x.yml', name: 'X', on: { pull_request: { 'paths-ignore': ['docs/**'] } } }], ['a']));
});

test('four results, each under its own name; everything but a pass blocks', () => {
  const seen = (r, more) => { const d = one(r, more); return [d.rows[0].result, d.result]; };
  assert.deepEqual(seen(good), ['PASSED', 'PASSED']);
  assert.deepEqual(seen(bad), ['PRODUCT FAILED', 'BLOCKED']);
  assert.deepEqual(seen(lost), ['ENVIRONMENT FAILED', 'BLOCKED']);
  assert.deepEqual(seen(phone(['A', 'PASS'], ['B', 'NOT TESTED', 'the World did not open'])), ['NOT TESTED', 'BLOCKED']);
  assert.deepEqual(seen(phone(['A', 'PASS'], ['B', 'NOT TESTED', 'INFRASTRUCTURE: no driver'])), ['ENVIRONMENT FAILED', 'BLOCKED']);
  assert.deepEqual(seen(phone(['A', 'FAIL', 'the World did not open'], ['B', 'NOT TESTED', 'INFRASTRUCTURE: x'])), ['PRODUCT FAILED', 'BLOCKED']);
  assert.deepEqual(seen(null), ['NOT TESTED', 'BLOCKED'], 'a needed gate that never started');
  assert.deepEqual(seen(run(null, [], { status: 'in_progress' })), ['NOT TESTED', 'BLOCKED'], 'a gate that did not finish');
  assert.deepEqual(seen(run('failure', [])), ['PRODUCT FAILED', 'BLOCKED'], 'a workflow GitHub refused to read');
});

test('a gate that ran none of its tests is not called a pass, and a plan for another base branch proves nothing', () => {
  const planned = run('success', [job('World gate impact plan', 'success'), job('iOS World gate — ${{ matrix.device }}', 'skipped', [])]);
  assert.equal(one(planned).rows[0].result, 'NOT RUN BY ITS PLAN');
  assert.match(one(planned).rows[0].why, /iOS World gate/u);
  assert.equal(one(planned, { rebased: '2026-12-30T09:00:00Z' }).result, 'PASSED');
  assert.deepEqual([one(planned, { rebased: '2026-12-30T11:00:00Z' }).rows[0].result, one(planned, { rebased: '2026-12-30T11:00:00Z' }).result], ['NOT TESTED', 'BLOCKED']);
  assert.equal(one(good, { rebased: '2026-12-30T11:00:00Z' }).result, 'PASSED', 'a gate that ran every test keeps its result');
});

const comment = (fields = {}, more = {}) => ({ author_association: 'OWNER', html_url: 'u',
  body: `ANDEEL-MERGE-EXCEPTION\n${Object.entries({ head: HEAD, gate: 'Gate', accepts: 'PRODUCT FAILED', cases: 'Test', decision: 'PO 2026-12-30', ...fields }).filter(([, v]) => v !== null).map(([k, v]) => `${k}: ${v}`).join('\n')}`, ...more });
const allowed = (r, ...comments) => one(r, { exceptions: readExceptions(comments, HEAD).accepted });

test('an exception allows one merge and keeps the real result in sight', () => {
  const d = allowed(bad, comment());
  assert.deepEqual([d.result, d.rows[0].result], ['ALLOWED BY EXCEPTION', 'PRODUCT FAILED']);
  assert.match(render(d), /PRODUCT FAILED \(merge allowed by exception\)[\s\S]*PO 2026-12-30/u);
  assert.match(render(d), /accepts no function and allows no release/u);
});

test('no general exception: another commit, gate, result, case or author does not count, nor does a missing line', () => {
  for (const fields of [{ head: 'b'.repeat(40) }, { gate: 'Other' }, { gate: '*' }, { accepts: 'ENVIRONMENT FAILED' }, { accepts: 'ANY' }, { cases: '*' }, { cases: 'Other' }, { decision: null }, { head: null }, { cases: null }]) {
    assert.equal(allowed(bad, comment(fields)).result, 'BLOCKED', JSON.stringify(fields));
  }
  assert.equal(allowed(bad, comment({}, { author_association: 'CONTRIBUTOR' })).result, 'BLOCKED');
  assert.equal(allowed(bad, { ...comment(), body: `please add\n${comment().body}` }).result, 'BLOCKED', 'a quoted exception is not one');
  const two = phone(['A', 'FAIL'], ['B', 'FAIL']);
  assert.equal(allowed(two, comment({ cases: 'A' })).result, 'BLOCKED', 'one accepted case does not cover another');
  assert.equal(allowed(two, comment({ cases: 'A; B' })).result, 'ALLOWED BY EXCEPTION');
  assert.equal(allowed(null, comment({ accepts: 'NOT TESTED', cases: 'the whole gate' })).result, 'BLOCKED', 'a gate that never started has no result to accept');
  assert.equal(readExceptions([comment({ head: 'b'.repeat(40) })], HEAD).refused.length, 1, 'a refused exception is named');
});

test('an exception for one gate leaves the others blocking', () => {
  const d = decide({ gates: [{ name: 'Gate', needed: true, run: bad }, { name: 'Two', needed: true, run: bad }], exceptions: readExceptions([comment()], HEAD).accepted });
  assert.deepEqual([d.result, d.blocked.map((r) => r.name)], ['BLOCKED', ['Two']]);
});

test('the workflow always starts, holds no secret and no write permission, and has one job with the required name', () => {
  const y = YAML.parse(read(SELF));
  assert.deepEqual(y.on, { pull_request: { types: ['opened', 'synchronize', 'reopened', 'ready_for_review', 'edited'] } }, 'no path filter: a required check that never starts blocks for ever');
  assert.deepEqual(y.permissions, { contents: 'read', actions: 'read', 'pull-requests': 'read' });
  assert.deepEqual(Object.entries(y.jobs).map(([id, j]) => [id, j.name, j.if]), [['merge-gate', 'merge-gate', undefined]]);
  assert.doesNotMatch(read(SELF), /secrets\.|continue-on-error|\|\| true/u);
});
