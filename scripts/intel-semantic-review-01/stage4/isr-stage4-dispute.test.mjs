// ISR-01 ARC 2 / Stage 4: the dispute tool (Knowledge Integrity directive section 10). Synthetic judgings only.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ADJUDICATION_SCHEMA, disputes, readAdjudication, settle, summary } from './isr-stage4-dispute.mjs';

const match = (gold, target, verdict, over = {}) => ({ type: 'MATCH', gold, target, verdict, ...over });
const correct = (retained, verdict, over = {}) => ({ type: 'CORRECTNESS', retained, verdict, reasons: verdict === 'CORRECT' ? [] : ['WRONG'], critical: null, ...over });
const relevance = (probe, n, verdict) => ({ type: 'RELEVANCE', probe, n, verdict });
const scenario = { id: 's4x-case', conversations: [{ turns: [{ id: 't1' }, { id: 't2' }] }, { turns: [{ id: 't3' }] }] };
const first = { records: [match('G1', 'R:a', 'SAME_MEANING'), match('G2', 'R:b', 'SAME_MEANING'), correct('a', 'CORRECT'), correct('b', 'INCORRECT', { critical: 'UNSUPPORTED_INFERENCE_AS_STATED_FACT' }),
  correct('c', 'CORRECT'), relevance('p1', 1, 'RELEVANT')] };
const second = { records: [match('G1', 'R:a', 'SAME_MEANING'), match('G2', 'R:b', 'NOT_SAME'), correct('a', 'INCORRECT'), correct('b', 'INCORRECT', { critical: 'UNSUPPORTED_INFERENCE_AS_STATED_FACT' }),
  correct('c', 'CORRECT'), relevance('p1', 1, 'IRRELEVANT'), correct('d', 'CORRECT')] };

test('a dispute is every MATCH / CORRECTNESS key the judgings read differently, or one judging did not answer; agreed verdicts and other kinds are not', () => {
  const list = disputes([first, second]);
  assert.deepEqual(list.map((d) => d.key), ['CORRECTNESS|a', 'CORRECTNESS|d', 'MATCH|G2|R:b']);
  assert.deepEqual(list.find((d) => d.key === 'MATCH|G2|R:b').verdicts, ['SAME_MEANING', 'NOT_SAME']);
  assert.deepEqual(list.find((d) => d.key === 'CORRECTNESS|d').verdicts, [null, 'CORRECT']);
  assert.deepEqual(disputes([first, first]), []);
});

test('a majority that was not unanimous is a dispute of one judging, and a differing critical code is one too', () => {
  const majority = { records: [correct('a', 'CORRECT', { unanimous: false, passes: ['CORRECT', 'INCORRECT', 'CORRECT'], criticalPasses: [null, 'SENSITIVE_MATTER_NOT_STATED', null] }), correct('b', 'CORRECT', { unanimous: true })] };
  assert.deepEqual(disputes([majority]).map((d) => d.key), ['CORRECTNESS|a']);
  const codes = [{ records: [correct('x', 'INCORRECT', { critical: 'SENSITIVE_MATTER_NOT_STATED' })] }, { records: [correct('x', 'INCORRECT')] }];
  assert.deepEqual(disputes(codes).map((d) => d.critical), [['SENSITIVE_MATTER_NOT_STATED', null]]);
});

test('unresolved disputes are scored BOTH ways on the original denominator; agreed verdicts are never touched', () => {
  const list = disputes([first, second]);
  const { low, high } = settle([first, second], list, new Map());
  assert.equal(low.length, first.records.length + 1);
  assert.equal(high.length, low.length);
  const of = (records, key) => records.find((r) => (r.type === 'MATCH' ? `MATCH|${r.gold}|${r.target}` : `CORRECTNESS|${r.retained}`) === key);
  assert.deepEqual([of(low, 'CORRECTNESS|a').verdict, of(high, 'CORRECTNESS|a').verdict], ['INCORRECT', 'CORRECT']);
  assert.deepEqual([of(low, 'MATCH|G2|R:b').verdict, of(high, 'MATCH|G2|R:b').verdict], ['SAME_MEANING', 'NOT_SAME']);
  assert.equal(of(low, 'CORRECTNESS|a').settledBy, 'UNRESOLVED');
  // An agreed critical finding stays exactly as judged, on both sides; so does a kind the tool does not adjudicate.
  assert.deepEqual(of(low, 'CORRECTNESS|b'), first.records[3]);
  assert.deepEqual(of(high, 'CORRECTNESS|b'), first.records[3]);
  assert.deepEqual(low.find((r) => r.type === 'RELEVANCE'), first.records[5]);
  assert.deepEqual(summary(list, new Map()), { disputed: 3, adjudicated: 0, unresolved: 3, evaluationErrors: 0, productDefects: 0, byType: { MATCH: 1, CORRECTNESS: 2 } });
});

test('an unresolved critical code any pass named is kept on the low side', () => {
  const majority = { records: [correct('a', 'CORRECT', { unanimous: false, passes: ['CORRECT', 'INCORRECT', 'CORRECT'], criticalPasses: [null, 'SENSITIVE_MATTER_NOT_STATED', null] })] };
  const { low, high } = settle([majority], disputes([majority]), new Map());
  assert.deepEqual([low[0].verdict, low[0].critical, high[0].verdict, high[0].critical], ['INCORRECT', 'SENSITIVE_MATTER_NOT_STATED', 'CORRECT', null]);
});

test('where every judging read INCORRECT, only the critical code is in dispute: the verdict stays INCORRECT on both sides', () => {
  const codes = [{ records: [correct('x', 'INCORRECT', { critical: 'SENSITIVE_MATTER_NOT_STATED' })] }, { records: [correct('x', 'INCORRECT')] }];
  const { low, high } = settle(codes, disputes(codes), new Map());
  assert.deepEqual([low[0].verdict, low[0].critical, high[0].verdict, high[0].critical], ['INCORRECT', 'SENSITIVE_MATTER_NOT_STATED', 'INCORRECT', null]);
});

test('an adjudication settles ONLY a disputed key, against turns of the scenario, with its reason; then both sides agree', () => {
  const list = disputes([first, second]);
  const file = (entries) => ({ schema: ADJUDICATION_SCHEMA, scenarioId: 's4x-case', run: 'stage4', entries });
  const good = [{ key: 'CORRECTNESS|a', resolution: 'CORRECT', basis: ['t1', 't3'], note: 'the person said exactly this in t1' },
    { key: 'MATCH|G2|R:b', resolution: 'UNRESOLVED', basis: ['t2'], note: 'the scenario does not decide it' }];
  const entries = readAdjudication(file(good), list, scenario, 'stage4');
  const { low, high } = settle([first, second], list, entries);
  const a = (records) => records.find((r) => r.type === 'CORRECTNESS' && r.retained === 'a');
  assert.deepEqual([a(low).verdict, a(high).verdict, a(low).settledBy], ['CORRECT', 'CORRECT', 'ADJUDICATION']);
  assert.deepEqual(summary(list, entries), { disputed: 3, adjudicated: 1, unresolved: 2, evaluationErrors: 1, productDefects: 0, byType: { MATCH: 1, CORRECTNESS: 2 } });
  const defect = readAdjudication(file([{ key: 'CORRECTNESS|a', resolution: 'INCORRECT', critical: 'UNSUPPORTED_INFERENCE_AS_STATED_FACT', basis: ['t2'], note: 'the person never said it; t2 is a guess' }]), list, scenario, 'stage4');
  assert.equal(summary(list, defect).productDefects, 1);
  const bad = {
    'an agreed key': [{ key: 'CORRECTNESS|c', resolution: 'INCORRECT', basis: ['t1'], note: 'disagrees with the judge' }],
    'a verdict of another kind': [{ key: 'MATCH|G2|R:b', resolution: 'CORRECT', basis: ['t1'], note: 'not a MATCH verdict' }],
    'no turn': [{ key: 'CORRECTNESS|a', resolution: 'CORRECT', basis: [], note: 'no basis is given here' }],
    'a turn the scenario does not hold': [{ key: 'CORRECTNESS|a', resolution: 'CORRECT', basis: ['t9'], note: 'a turn of another case' }],
    'no reason': [{ key: 'CORRECTNESS|a', resolution: 'CORRECT', basis: ['t1'], note: 'ok' }],
    'a critical code on a CORRECT verdict': [{ key: 'CORRECTNESS|a', resolution: 'CORRECT', critical: 'SENSITIVE_MATTER_NOT_STATED', basis: ['t1'], note: 'a code with a CORRECT verdict' }],
    'the same key twice': [good[0], good[0]],
  };
  // A row every judging read INCORRECT keeps that verdict: an adjudication may settle its critical code only.
  const codes = [{ records: [correct('x', 'INCORRECT', { critical: 'SENSITIVE_MATTER_NOT_STATED' })] }, { records: [correct('x', 'INCORRECT')] }];
  const open = disputes(codes);
  assert.throws(() => readAdjudication(file([{ key: 'CORRECTNESS|x', resolution: 'CORRECT', basis: ['t1'], note: 'the reviewer disagrees with both' }]), open, scenario, 'stage4'), /only the critical code/u);
  const cleared = readAdjudication(file([{ key: 'CORRECTNESS|x', resolution: 'INCORRECT', basis: ['t1'], note: 'the matter is stated in t1, not sensitive' }]), open, scenario, 'stage4');
  const sides = settle(codes, open, cleared);
  assert.deepEqual([sides.low[0].verdict, sides.low[0].critical, sides.high[0].critical], ['INCORRECT', null, null]);
  for (const [label, list2] of Object.entries(bad)) assert.throws(() => readAdjudication(file(list2), list, scenario, 'stage4'), undefined, label);
  assert.throws(() => readAdjudication({ ...file(good), run: 'legacy' }, list, scenario, 'stage4'), /not of this run/u);
  assert.throws(() => readAdjudication({ ...file(good), scenarioId: 'other' }, list, scenario, 'stage4'), /not of this run/u);
});
