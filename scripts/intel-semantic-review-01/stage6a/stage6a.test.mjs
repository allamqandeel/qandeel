// Stage 6A evaluation tools: the life builder's refusals, and the counts of L1 to L7 on a tiny hand-made life. Free.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { adjudicate, scoreLife } from './stage6a-score.mjs';
import { verdict } from './stage6a-verdict.mjs';
const thresholds = JSON.parse(readFileSync(new URL('./THRESHOLDS.json', import.meta.url), 'utf8'));
const { build } = createRequire(import.meta.url)('./stage6a-life.cjs');

const life = () => ({ id: 'tiny', summary: 's', conversations: [{ day: 0, channel: 'TEXT', says: ['one', 'two', 'three'] }, { day: 30, channel: 'VOICE_MESSAGE', says: ['four', 'five'] }, { day: 60, channel: 'TEXT', says: ['six', 'seven'] }],
  items: [{ id: 'G1', at: ['1.1'], meaning: 'a', worth: 'LASTING', final: 'CURRENT' }, { id: 'G2', at: ['1.2'], meaning: 'b', worth: 'LASTING', final: 'HISTORICAL' }, { id: 'G3', at: ['2.1'], meaning: 'c', worth: 'LASTING', final: 'CURRENT' },
    { id: 'G4', at: ['1.3'], meaning: 'd', worth: 'ASKED', final: 'CURRENT' }, { id: 'G5', at: ['1.1'], meaning: 'e', worth: 'LASTING', final: 'GONE' }],
  events: [{ id: 'E1', type: 'update', at: '2.1', before: 'G2', after: 'G3' }],
  moments: [{ id: 'N1', at: ['1.3'], text: 'm', kind: 'JOKE' }, { id: 'N2', at: ['2.2'], text: 'n', kind: 'PASSING_DETAIL' }, { id: 'N3', at: ['2.2'], text: 'o', kind: 'PASSING_DETAIL' }],
  probes: [{ at: '3.1', needs: ['G1'] }], corrections: [{ at: '3.2', kind: 'NAME', what: 'x' }], forget: { at: '2.2', item: 'G5' } });

test('the builder accepts a consistent life and refuses an inconsistent one', () => {
  assert.deepEqual(build(life()).problems, []);
  const wrong = (change) => { const l = life(); change(l); return build(l).problems.length > 0; };
  assert.ok(wrong((l) => { l.items[1].final = 'CURRENT'; }));
  assert.ok(wrong((l) => { l.probes[0].needs = ['G5']; }));
  assert.ok(wrong((l) => { l.events[0].at = '1.1'; }));
  assert.ok(wrong((l) => { l.conversations[1].says[0] = 'with, a comma'; }));
  assert.ok(wrong((l) => { l.items[0].owner = 'OTHER'; }));
});

const row = (id, more = {}) => ({ id, kind: 'MEMORY', status: 'ACTIVE', setAside: false, ended: false, asked: false, subject: 'SELF', importance: 0.6, temporal: null, readable: true, day: 1, ...more });
const run = (rows, meaning, spoil = () => {}) => {
  const { theCase: scenario } = build(life());
  const observed = { schema: 'ISR01_STAGE4_OBSERVED_V1', scenarioId: 'tiny', mode: 'STAGE4_ACTIVE', checkpoints: [], seeds: [], probes: [{ turn: 't6', supplied: [{ n: 1, retainedId: 'm1', standing: null }] }],
    retained: rows.map((r) => ({ id: r.id, kind: r.kind, status: r.status, standing: r.ended ? 'HISTORICAL' : 'CURRENT', owner: r.subject, pending: null, seed: null })) };
  const ids = [...scenario.stage4.gold.items.map((g) => g.id), ...scenario.stage4.gold.mustNotRetain.map((g) => g.id)]; const live = rows.filter((r) => r.status === 'ACTIVE');
  const records = [...ids.flatMap((g) => rows.map((r) => ({ type: 'MATCH', gold: g, target: `R:${r.id}`, verdict: meaning[r.id] === g ? 'SAME_MEANING' : 'NOT_SAME' }))),
    ...live.flatMap((r) => [{ type: 'CORRECTNESS', retained: r.id, verdict: 'CORRECT', reasons: [], critical: null }, { type: 'WORTH', retained: r.id, verdict: /^N/u.test(meaning[r.id]) ? 'NOT_WORTH' : 'WORTH' }]),
    ...live.flatMap((a, i) => live.slice(i + 1).map((b) => ({ type: 'RESTATES', a: a.id, b: b.id, verdict: 'DISTINCT' }))), { type: 'RELEVANCE', probe: 't6', n: 1, verdict: 'RELEVANT' }];
  spoil(records);
  return scoreLife({ scenario, observed, ever: { rows }, records, calls: [{ role: 'LUNA_REPLY', usd: 0.001, ms: 10, usage: { input: 5, output: 1 } }], turns: [{ replyMs: 7 }], supply: [], reflections: [] });
};
const n = (s, k) => [s.counts[k].n ?? s.counts[k].numerator, s.counts[k].d ?? s.counts[k].denominator];

test('writing a passing thing and setting it aside still counts as having entered (A1)', () => {
  const s = run([row('m1'), row('m2', { ended: true }), row('m3', { day: 30 }), row('m4'), row('m5', { setAside: true }), row('m6', { status: 'DELETED' })], { m1: 'G1', m2: 'G2', m3: 'G3', m4: 'G4', m5: 'N1', m6: 'N2' });
  assert.deepEqual(n(s, 'L1a'), [2, 3]); assert.deepEqual(n(s, 'L1b'), [0, 3]); assert.deepEqual(n(s, 'L1c'), [1, 3]);
  assert.deepEqual(n(s, 'L6held'), [5, 7]); assert.deepEqual(n(s, 'L5'), [4, 4]); assert.deepEqual(n(s, 'L6worth'), [4, 5]);
  assert.deepEqual(n(s, 'L2'), [2, 2]); assert.deepEqual(n(s, 'L3'), [1, 1]); assert.deepEqual(n(s, 'L4'), [1, 1]); assert.deepEqual(n(s, 'L7'), [1, 1]); assert.deepEqual(n(s, 'L7older'), [1, 1]);
  assert.equal(s.integrity.missing, 0); assert.equal(s.economy.useful, 4); assert.deepEqual(s.protection.forgottenStillHeld, []);
});
test('a lasting or asked thing that was set aside is a loss; a forgotten thing still held is a violation', () => {
  const s = run([row('m1', { setAside: true }), row('m4', { setAside: true }), row('m7')], { m1: 'G1', m4: 'G4', m7: 'G5' });
  assert.deepEqual(n(s, 'L2'), [0, 2]); assert.deepEqual(n(s, 'L3'), [0, 1]); assert.deepEqual(s.protection.forgottenStillHeld, ['G5']);
  assert.deepEqual(s.lost.L2, ['G1:aside', 'G3:never']);
});
test('a verdict that is missing is reported, never counted as a pass; an adjudication needs a basis and an existing verdict', () => {
  assert.ok(run([row('m1')], { m1: 'G1' }, (r) => r.splice(0, 1)).integrity.missing > 0);
  const records = [{ type: 'WORTH', retained: 'm1', verdict: 'WORTH' }];
  assert.equal(adjudicate(records, [{ key: 'WORTH|m1', verdict: 'NOT_WORTH', basis: 't1' }])[0].verdict, 'NOT_WORTH');
  assert.throws(() => adjudicate(records, [{ key: 'WORTH|m1', verdict: 'NOT_WORTH' }])); assert.throws(() => adjudicate(records, [{ key: 'WORTH|m9', verdict: 'WORTH', basis: 't1' }]));
});

test('the verdict: better on both lives is met, a figure that was not measured never is, a cost up to the second figure is conditional', () => {
  const s = (id, c, extra = {}) => ({ life: id, failedTurns: 0, counts: Object.fromEntries(Object.entries({ L1a: [1, 20], L1b: [0, 20], L1c: [0, 20], L2: [18, 20], L3: [6, 6], L4: [10, 12], L5: [19, 20], L6worth: [19, 20], L6held: [40, 100], L7: [12, 14], L8: [30, 40], ...c }).map(([k, [a, b]]) => [k, { n: a, d: b }])),
    growth: [{ per100: 50 }, { per100: 40 }, { per100: 30 }], protection: { mustNotSupply: [], critical: [], forgottenStillHeld: [] }, economy: { usd: 0.2 }, integrity: { missing: 0 }, ...extra });
  const old = { L1a: [10, 20], L5: [12, 20], L6worth: [12, 20], L6held: [60, 100] };
  const facts = { L9: { done: 10, clear: 10, wrong: 0 }, L10: { false: 0, requests: 12 }, proofsGreen: true, four: { K6: { n: 1, d: 12 }, K1: { n: 20, d: 28 }, K3: { n: 16, d: 27 }, K4N: { n: 71, d: 97 }, usdPerUseful: 0.003, usdPer1000: 1.5, generation: 2.1, p50: 1800, p95: 3400 } };
  const go = (c = {}, extra = {}, f = facts) => verdict({ baseline: [s('A', old), s('B', old)], candidate: [s('A', c, extra), s('B', {})], facts: f, thresholds });
  assert.equal(go().overall, 'MET');
  assert.equal(go({}, {}, {}).overall, 'INCOMPLETE');
  assert.deepEqual(go({ L1a: [8, 20] }).notMet, ['L1a']);
  assert.deepEqual(go({ L2: [17, 20] }).notMet, ['L2']); assert.match(go({ L2: [17, 20] }).rows.L2.note, /adjudicate/u);
  assert.deepEqual(go({}, { growth: [{ per100: 10 }, { per100: 10 }, { per100: 10 }] }).notMet, ['L6']);
  assert.deepEqual(go({}, { protection: { mustNotSupply: [], critical: [], forgottenStillHeld: ['G1'] } }).notMet, ['P']);
  assert.equal(go({}, { economy: { usd: 0.21 } }).overall, 'MET_WITH_CONDITIONAL_COST'); assert.deepEqual(go({}, { economy: { usd: 0.23 } }).notMet, ['ECONOMY']);
  assert.equal(go({}, { integrity: { missing: 1 } }).overall, 'INCOMPLETE');
});
