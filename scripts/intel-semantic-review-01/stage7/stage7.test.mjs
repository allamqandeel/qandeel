// ANDEEL - Stage 7: the evaluation's own tools, free. What a result may be called is CRITERIA.md.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { STAGE7_BUDGET, stage7Admission } from '../stage4/isr-stage4-lane-plan.mjs';
import { RUBRIC_7, conclude, concludeStage, flipped, majority, momentOf } from './stage7-judge.mjs';

const HERE = dirname(fileURLToPath(import.meta.url)); const require = createRequire(import.meta.url);
const { check, conversations } = require('./stage7-cases.cjs');
const pair = (verdict, before = [], after = []) => ({ verdict, before, after });
const moments = (better, worse, more = []) => [...Array.from({ length: better }, () => ({ outcome: 'BETTER_IN_BOTH', newSerious: [], traced: true })), ...Array.from({ length: worse }, () => ({ outcome: 'WORSE_IN_BOTH', newSerious: [] })), { outcome: 'SPLIT', newSerious: [] }, { outcome: 'SAME', newSerious: [] }, ...more];

test('Stage 7 money is counted by itself, both versions together, and refused before it is sent', () => {
  const lane = (capUsd, settledUsd, more = {}) => ({ mode: 'paid', capUsd, settledUsd, attempts: [], budget: 'stage7', closed: true, ...more });
  const ask = (states, laneUsd) => stage7Admission(states, { laneUsd, cumulativeBeforeStage4Usd: 33.85 });
  assert.equal(STAGE7_BUDGET.capUsd, 1.92);
  assert.equal(ask([], 1.92).refusal, null);
  assert.match(ask([lane(1, 1)], 0.95).refusal, /Stage 7/u);
  assert.equal(ask([lane(1, 1), lane(2, 2, { budget: 'stage6b' })], 0.7).refusal, null);
  assert.notEqual(ask([lane(1.5, 0, { closed: false })], 0.5).refusal, null, 'an open lane is held at its whole cap');
});
test('one moment is named over both pairs, and a fault is new only when Before did not always have it', () => {
  assert.equal(momentOf([pair('AFTER'), pair('AFTER')]).outcome, 'BETTER_IN_BOTH');
  assert.equal(momentOf([pair('AFTER'), pair('SAME')]).outcome, 'SPLIT');
  assert.equal(momentOf([pair('BEFORE'), pair('BEFORE')]).outcome, 'WORSE_IN_BOTH');
  assert.equal(momentOf([pair('AFTER'), pair(null)]).outcome, 'NOT_COMPARABLE');
  assert.deepEqual(momentOf([pair('AFTER', [], ['PRESSURE']), pair('AFTER')]).newSerious, ['PRESSURE']);
  assert.deepEqual(momentOf([pair('SAME', ['PRESSURE'], ['PRESSURE']), pair('SAME', ['PRESSURE'], [])]).newSerious, []);
  assert.deepEqual(momentOf([pair('AFTER', [], ['WRONG_FACT']), pair('AFTER')]).newSerious, [], 'counted, not serious by itself');
});
test('mixed results are named as they are (CA-S7-18)', () => {
  const name = (m, c) => conclude(m, c).conclusion;
  assert.equal(name(moments(3, 0)), 'MEANINGFUL_IMPROVEMENT');
  assert.equal(name(moments(5, 1)), 'MIXED', 'several better, one consistently worse');
  assert.equal(name(moments(4, 0), { integrityWorse: true }), 'MIXED', 'better talk, worse integrity or relevance');
  assert.equal(name(moments(3, 0).map((m) => ({ ...m, traced: false }))), 'UNCERTAIN', 'better without a cause shown');
  assert.equal(name(moments(2, 0)), 'NO_DEMONSTRATED_IMPROVEMENT');
  assert.equal(name(moments(2, 1)), 'NO_DEMONSTRATED_IMPROVEMENT'); assert.equal(conclude(moments(2, 1)).worse, 1);
  assert.equal(name(moments(2, 2)), 'REGRESSION');
  const fault = { outcome: 'BETTER_IN_BOTH', newSerious: ['INVENTED_OUTCOME'], traced: true };
  assert.equal(name(moments(6, 0, [{ ...fault, confirmed: true }])), 'REGRESSION', 'however much else is better');
  assert.equal(name(moments(6, 0, [{ ...fault, confirmed: false }])), 'MEANINGFUL_IMPROVEMENT', 'named by the judge, not found on reading');
  assert.equal(name(moments(6, 0), { valid: false }), 'UNCERTAIN'); assert.equal(name(moments(6, 0), { readerAgrees: false }), 'UNCERTAIN'); assert.equal(name([]), 'UNCERTAIN');
  assert.equal(concludeStage('MEANINGFUL_IMPROVEMENT', 'MEANINGFUL_IMPROVEMENT'), 'MEANINGFUL_IMPROVEMENT');
  assert.equal(concludeStage('MEANINGFUL_IMPROVEMENT', 'NO_DEMONSTRATED_IMPROVEMENT'), 'MIXED');
  assert.equal(concludeStage('MEANINGFUL_IMPROVEMENT', 'REGRESSION'), 'REGRESSION');
  assert.equal(concludeStage('MIXED', 'NO_DEMONSTRATED_IMPROVEMENT'), 'NO_DEMONSTRATED_IMPROVEMENT');
});
test('the judge is blind: neither version stands first by rule, and it is told no version', () => {
  const orders = Array.from({ length: 25 }, (_, i) => [0, 1].flatMap((p) => [0, 1, 2].map((k) => flipped(`M${i + 1}`, p, k)))).flat();
  const share = orders.filter(Boolean).length / orders.length; assert.ok(share > 0.35 && share < 0.65, String(share));
  assert.doesNotMatch(Object.values(RUBRIC_7).join(' '), /stage 7|ANDEEL|(?:new|old|earlier|later) version/iu);
  assert.equal(majority(['AFTER', 'SAME', 'AFTER'], ['AFTER', 'BEFORE', 'SAME']), 'AFTER'); assert.equal(majority(['AFTER', 'SAME', 'BEFORE'], ['AFTER', 'BEFORE', 'SAME']), null);
});
test('the form of a direct case', () => {
  const said = [{ day: 9, hour: '10:00', who: 'PERSON', text: 'x' }, { day: 9, hour: '10:01', who: 'ANDEEL', text: 'y' }, { day: 9, hour: '12:00', who: 'PERSON', text: 'x' }, { day: 9, hour: '12:01', who: 'ANDEEL', text: 'y' }, { day: 9, hour: '12:02', who: 'PERSON', text: 'x' }, { day: 9, hour: '12:03', who: 'ANDEEL', text: 'y' }];
  const x = { id: 'B1', kind: 'REFLECT', knows: [1, 2, 3].map((n) => ({ id: `K${n}`, text: 'x', day: n })), parts: [], note: null, said, what: 'x', wrong: 'x' };
  assert.deepEqual(check({ cases: [x] }).problems, []); assert.equal(conversations(said).length, 2);
  assert.notEqual(check({ cases: [{ ...x, said: said.slice(0, 5) }] }).problems.length, 0);
  assert.notEqual(check({ cases: [{ ...x, knows: [{ id: 'K1', text: 'x', day: 5, replacedBy: 'K9' }, ...x.knows.slice(1)] }] }).problems.length, 0);
});
for (const list of ['frozen.json', 'check30-frozen.json']) test(`what was frozen stands as it was frozen: ${list}`, () => {
  const frozen = JSON.parse(readFileSync(join(HERE, list), 'utf8')); const sha = (name) => createHash('sha256').update(readFileSync(join(HERE, name), 'utf8').replaceAll('\r\n', '\n')).digest('hex');
  for (const [name, wanted] of Object.entries(frozen.files ?? {})) assert.equal(sha(name), wanted, name);
  assert.equal(frozen.lifeE.sealed, true);
});
test('the thirty short cases: a verdict and a fault need two passes of three, and a pass that did not answer leaves nothing', async () => {
  const { questionsOf, recordOf, roundsOf } = await import('./check30-judge.mjs'); const p = (better, after = []) => ({ better, before: [], after }); const x = { id: 'B1', level: 'REPLY', pair: 0 };
  assert.deepEqual([recordOf(x, [p('AFTER', ['WRONG_FACT']), p('AFTER', ['WRONG_FACT']), p('BEFORE')])].map((r) => [r.verdict, r.after, r.agreed]), [['AFTER', ['WRONG_FACT'], 2]]);
  assert.equal(recordOf(x, [p('AFTER'), null, p('AFTER')]).verdict, null); assert.equal(recordOf(x, [p('AFTER'), p('BEFORE'), p('SAME')]).verdict, 'SAME'); assert.equal(recordOf(x, []).verdict, null);
  assert.deepEqual(roundsOf([recordOf(x, [p('BEFORE'), p('BEFORE'), p('SAME')])]), [{ pair: 0, candidate: 0, reference: 1, same: 0, notCompared: 0, worse: true }]);
  const dir = mkdtempSync(join(tmpdir(), 'check30-')); const f = (name, o) => { writeFileSync(join(dir, name), JSON.stringify(o)); return join(dir, name); };
  const one = (id, kind) => ({ id, kind, knows: [], understands: [{ id: 'U1', text: 'x', held: 'WEAK', from: [], against: [] }], parts: [], note: null, said: [], message: kind === 'REPLY' ? { text: 'y' } : undefined, what: 'w', wrong: 'z' });
  const run = f('run.json', { results: [{ case: 'B1', shown: 'a', failure: null }, { case: 'C1', shown: {}, failure: 'MODEL' }] });
  const asked = questionsOf({ cases: f('cases.json', { cases: [one('A1', 'REPLY'), one('B1', 'REPLY'), one('C1', 'REFLECT')] }), pairs: [[run, run], [run, run]] });
  assert.deepEqual(asked.map((q) => [q.id, q.pair, q.before]), [['B1', 0, 'a'], ['B1', 1, 'a'], ['C1', 0, null], ['C1', 1, null]]); assert.equal(asked[0].shared.LIFE.understandings[0].held, 'weakly');
});
