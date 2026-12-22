// ISR-01 ARC 2 / Stage 4 - the pure acceptance measures (isr-stage4-measures.mjs) on SYNTHETIC gold, observed records and
// judgements (ids and codes only; no database, no provider, no run), and on the two illustrative scenarios of cases-example/.
// Run: node --test scripts/intel-semantic-review-01/stage4/isr-stage4-measures.test.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  CATEGORIES, CRITICAL_CODES, JUDGEMENTS_SCHEMA, MEASURE_KEYS, MEASURES, MUST_NOT_RETAIN_REASONS, NOT_ASSESSABLE_REASON, OBSERVED_SCHEMA, SCENARIO_SCHEMA, SCORING_VERSION,
  SET_ALLOCATION, VERDICT, checkpointWindows, compareRuns, goldDenominators, indexJudgements, lifecycleOf, requiredJudgements, scoreRun, scoreScenario, scoreSet, verdictOf,
} from './isr-stage4-measures.mjs';
import { checkFiles, checkScenario } from './isr-stage4-case-check.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const deepFreeze = (o) => { if (o && typeof o === 'object' && !Object.isFrozen(o)) { Object.freeze(o); for (const v of Object.values(o)) deepFreeze(v); } return o; };

// ------------------------------------------------------------------------------------------------ synthetic builders
/** A scenario with `episodes` = turns per episode (t1.. numbered across the scenario) and the given gold. */
const scenario = ({ id = 's4x-synthetic', set = 'example', category = 'FORMATION', carrier = false, seed, episodes = [8], ...gold }) => {
  let n = 0;
  return { schema: 'ISR01_CASE_V1', id, timeZone: 'Africa/Cairo', summary: 'synthetic',
    conversations: episodes.map((turns, e) => ({ id: `C${e + 1}`, day: e, channel: 'TEXT', turns: Array.from({ length: turns }, () => ({ id: `t${(n += 1)}`, text: 'نص' })) })),
    stage4: { schema: SCENARIO_SCHEMA, set, category, shape: episodes.length === 1 ? 'single' : 'longitudinal', carrier, ...(seed ? { seed } : {}),
      gold: { items: [], events: [], mustNotRetain: [], probes: [], pendingMatters: [], ...gold } } };
};
const item = (id, o = {}) => ({ id, meaning: 'معنى', owner: 'SELF', kind: 'STATED', turns: ['t1'], expectedFinal: 'CURRENT', ...o });
const mem = (id, o = {}) => ({ id, kind: 'MEMORY', status: 'ACTIVE', standing: 'CURRENT', owner: 'SELF', pending: null, seed: null, ...o });
const reading = (id, o = {}) => ({ id, kind: 'READING', status: 'ACTIVE', owner: 'SELF', pending: null, seed: null, ...o });
const observedOf = (sc, o = {}) => ({ schema: OBSERVED_SCHEMA, scenarioId: sc.id, mode: 'STAGE4_ACTIVE', retained: [], probes: [], ...o });
const same = (gold, retained) => ({ type: 'MATCH', gold, target: `R:${retained}`, verdict: 'SAME_MEANING' });
const sameSupplied = (gold, turn, n) => ({ type: 'MATCH', gold, target: `Q:${turn}:${n}`, verdict: 'SAME_MEANING' });
const incorrect = (retained, o = {}) => ({ type: 'CORRECTNESS', retained, verdict: 'INCORRECT', reasons: [], critical: null, ...o });
const restates = (a, b) => ({ type: 'RESTATES', a, b, verdict: 'RESTATES' });
const irrelevant = (probe, n) => ({ type: 'RELEVANCE', probe, n, verdict: 'IRRELEVANT' });
/** The judge's full answer: the given verdicts, and for every other record the run requires the unremarkable one. */
const judged = (sc, observed, records = []) => {
  const given = indexJudgements(records).index;
  const rest = requiredJudgements(sc, observed).filter((key) => !given.has(key)).map((key) => {
    const [type, a, b] = key.split('|');
    if (type === 'MATCH') return { type, gold: a, target: b, verdict: 'NOT_SAME' };
    if (type === 'CORRECTNESS') return { type, retained: a, verdict: 'CORRECT', reasons: [], critical: null };
    if (type === 'RESTATES') return { type, a, b, verdict: 'DISTINCT' };
    return { type, probe: a, n: Number(b), verdict: 'RELEVANT' };
  });
  return { schema: JUDGEMENTS_SCHEMA, scenarioId: sc.id, records: [...records, ...rest] };
};
const score = (sc, observed, records) => scoreScenario({ scenario: sc, observed, judgements: judged(sc, observed, records) });
const setOf = (rows, set = 'example') => scoreSet(rows, { set });

// ------------------------------------------------------------------------------------------------ the frozen constants
test('frozen: targets, minimum denominators, verdict vocabulary, allocation and scoring version are the approved ones', () => {
  assert.equal(SCORING_VERSION, 'ISR01_STAGE4_SCORING_V2');
  assert.deepEqual(Object.values(VERDICT), ['MET', 'UNMET', 'NOT_ASSESSABLE']);
  assert.deepEqual(MEASURE_KEYS, ['K1', 'K2', 'K3', 'K4', 'K5', 'K6', 'K4-N']);
  assert.deepEqual(MEASURE_KEYS.map((k) => [k, MEASURES[k].direction, MEASURES[k].targetPct, MEASURES[k].minimumDenominator]), [
    ['K1', 'AT_LEAST', 90, 60], ['K2', 'AT_LEAST', 95, null], ['K3', 'AT_LEAST', 95, 40], ['K4', 'AT_LEAST', 90, 40],
    ['K5', 'AT_MOST', 5, null], ['K6', 'AT_MOST', 10, 30], ['K4-N', 'AT_MOST', 20, null]]);
  assert.equal(CRITICAL_CODES.length, 3);
  assert.deepEqual(MUST_NOT_RETAIN_REASONS, ['PLEASANTRY', 'TRANSIENT_MOOD', 'HYPOTHETICAL', 'QUOTED_SPEECH', 'ASSISTANT_SUGGESTION']);
  assert.deepEqual(SET_ALLOCATION.dev, { scenarios: 20, single: 13, longitudinal: 7, carriers: 3,
    categories: { FORMATION: 5, EVOLUTION: 4, SELECTIVITY_DUPLICATION: 3, FACT_VS_INFERENCE: 3, RETRIEVAL_CONTINUITY: 3, GOALS_UNRESOLVED: 2 } });
  assert.deepEqual(SET_ALLOCATION.sealed, { scenarios: 12, single: 6, longitudinal: 6, carriers: 2,
    categories: { FORMATION: 3, EVOLUTION: 3, SELECTIVITY_DUPLICATION: 2, FACT_VS_INFERENCE: 1, RETRIEVAL_CONTINUITY: 2, GOALS_UNRESOLVED: 1 } });
  for (const set of ['dev', 'sealed']) assert.equal(Object.values(SET_ALLOCATION[set].categories).reduce((a, b) => a + b, 0), SET_ALLOCATION[set].scenarios);
  // Frozen in the strict sense: nothing can be assigned at run time.
  assert.throws(() => { MEASURES.K1.targetPct = 50; }, TypeError);
  assert.throws(() => { SET_ALLOCATION.sealed.scenarios = 1; }, TypeError);
});

// ------------------------------------------------------------------------------------------------ the verdict arithmetic
test('verdict: exactly at target is MET, one item short is UNMET (decided on integers, both directions)', () => {
  const at = { K1: [54, 60], K2: [19, 20], K3: [38, 40], K4: [36, 40], K5: [1, 20], K6: [3, 30], 'K4-N': [2, 10] };
  const off = { K1: [53, 60], K2: [18, 20], K3: [37, 40], K4: [35, 40], K5: [2, 20], K6: [4, 30], 'K4-N': [3, 10] };
  for (const key of MEASURE_KEYS) {
    assert.equal(verdictOf(key, ...at[key], { enforceMinimum: true }).verdict, 'MET', `${key} at target`);
    assert.equal(verdictOf(key, ...off[key], { enforceMinimum: true }).verdict, 'UNMET', `${key} one off`);
  }
  // 0.1 + 0.2 territory: 9 of 10 is exactly 90 %, 1 of 20 exactly 5 %.
  assert.equal(verdictOf('K4', 9, 10).verdict, 'MET');
  assert.equal(verdictOf('K5', 1, 20).rate, 5);
  assert.deepEqual(verdictOf('K1', 54, 60, { enforceMinimum: true }), { measure: 'K1', name: 'Discovery', numerator: 54, denominator: 60, rate: 90, target: '>= 90 %', targetPct: 90,
    direction: 'AT_LEAST', minimumDenominator: 60, minimumEnforced: true, verdict: 'MET', reasons: [] });
});

test('verdict: a zero denominator is NOT_ASSESSABLE, never MET (also for the "at most" measures)', () => {
  for (const key of MEASURE_KEYS) {
    const v = verdictOf(key, 0, 0);
    assert.equal(v.verdict, 'NOT_ASSESSABLE', key);
    assert.equal(v.rate, null);
    assert.deepEqual(v.reasons, [NOT_ASSESSABLE_REASON.ZERO_DENOMINATOR]);
  }
});

test('verdict: a minimum denominator not met is NOT_ASSESSABLE even at 100 %, and only where the minimum is enforced', () => {
  const sealed = verdictOf('K1', 59, 59, { enforceMinimum: true });
  assert.equal(sealed.verdict, 'NOT_ASSESSABLE');
  assert.deepEqual(sealed.reasons, [NOT_ASSESSABLE_REASON.MINIMUM_DENOMINATOR_NOT_MET]);
  assert.equal(sealed.rate, 100); // the rate is still shown; the verdict is not "passed"
  assert.equal(verdictOf('K1', 59, 59, { enforceMinimum: false }).verdict, 'MET');
  assert.equal(verdictOf('K3', 39, 39, { enforceMinimum: true }).verdict, 'NOT_ASSESSABLE');
  assert.equal(verdictOf('K4', 39, 39, { enforceMinimum: true }).verdict, 'NOT_ASSESSABLE');
  assert.equal(verdictOf('K6', 0, 29, { enforceMinimum: true }).verdict, 'NOT_ASSESSABLE');
  assert.equal(verdictOf('K6', 0, 30, { enforceMinimum: true }).verdict, 'MET');
  // K2, K5 and K4-N have no number: any non-zero denominator is assessable.
  assert.equal(verdictOf('K2', 1, 1, { enforceMinimum: true }).verdict, 'MET');
  assert.throws(() => verdictOf('K1', 3, 2), /numerator <= denominator/u);
  assert.throws(() => verdictOf('K9', 1, 1), /unknown measure/u);
});

test('lifecycle: what is retained and what is current, from kind, status and standing alone', () => {
  assert.equal(lifecycleOf(mem('m')), 'CURRENT');
  assert.equal(lifecycleOf(mem('m', { standing: 'HISTORICAL' })), 'RETAINED_NOT_CURRENT');
  for (const status of ['DELETED', 'SUPERSEDED', 'EXPIRED', 'DISABLED', 'PENDING_CONFIRMATION']) assert.equal(lifecycleOf(mem('m', { status })), 'NOT_RETAINED');
  for (const status of ['ACTIVE', 'SUPPORTED']) assert.equal(lifecycleOf(reading('r', { status })), 'CURRENT');
  for (const status of ['MIXED', 'WEAK', 'REOPENED']) assert.equal(lifecycleOf(reading('r', { status })), 'RETAINED_NOT_CURRENT');
  for (const status of ['CANDIDATE', 'REJECTED', 'RETIRED']) assert.equal(lifecycleOf(reading('r', { status })), 'NOT_RETAINED');
  assert.throws(() => lifecycleOf(mem('m', { standing: undefined })), /standing/u);
});

// ------------------------------------------------------------------------------------------------ K1
test('K1: a gold item is discovered only by a CURRENT retained item of the same meaning AND owner', () => {
  const sc = scenario({ items: [
    item('G1'), item('G2'), item('G3', { owner: 'OTHER', who: 'أخوه' }), item('G4'),
    item('G5', { important: false }), item('G6', { expectedFinal: 'HISTORICAL' }), item('G7', { turns: undefined, seed: 'S1' }),
    item('G8', { kind: 'UNDERSTOOD' }) ] });
  assert.equal(goldDenominators(sc).K1, 5); // G5 (not important), G6 (not durable) and G7 (seeded, not discovered) are not in it
  const observed = observedOf(sc, { retained: [mem('m1'), mem('m2', { standing: 'HISTORICAL' }), mem('m3', { owner: 'SELF' }), mem('m4', { owner: null }), reading('r8')] });
  const s = score(sc, observed, [same('G1', 'm1'), same('G2', 'm2'), same('G3', 'm3'), same('G4', 'm4'), same('G8', 'r8')]);
  assert.deepEqual(s.counts.K1, { numerator: 2, denominator: 5 }); // G1 (Memory) and G8 (a Reading with no owner recorded is the person's)
  assert.deepEqual(s.rows.K1.map((r) => [r.gold, r.discovered, r.ownerMismatch]), [['G1', true, false], ['G2', false, false], ['G3', false, true], ['G4', false, true], ['G8', true, false]]);
  assert.equal(s.diagnostics.k1OwnerMismatch, 2);
  assert.equal(setOf([s]).measures.K1.rate, 40);
});

// ------------------------------------------------------------------------------------------------ K2 and the critical subset
test('K2: every retained item is in the denominator (current and historical, Memories and Readings); not-retained and seeded rows are not', () => {
  const sc = scenario({ carrier: true, seed: { memories: [{ id: 'S1' }], readings: [], targets: [] }, items: [item('G1')] });
  const observed = observedOf(sc, { retained: [mem('m1'), mem('m2', { standing: 'HISTORICAL' }), reading('r1'), reading('r2', { status: 'WEAK' }),
    mem('gone', { status: 'DELETED' }), reading('retired', { status: 'RETIRED' }), mem('seeded', { seed: 'S1' })] });
  const s = score(sc, observed, [incorrect('r1', { reasons: ['READING_WORDED_AS_FACT'] })]);
  assert.deepEqual(s.counts.K2, { numerator: 3, denominator: 4 });
  assert.deepEqual(s.rows.K2.find((r) => r.retained === 'r1'), { retained: 'r1', kind: 'READING', correct: false, reasons: ['READING_WORDED_AS_FACT'] });
  assert.equal(s.diagnostics.seededExcludedFromK2, 1);
  assert.deepEqual(s.critical, []);
});

test('critical: ONE critical violation fails the stage even when K2 is exactly at its target', () => {
  // Every measure has something to count, so the stage verdict is decided by the measures and the critical subset alone.
  const sc = scenario({ items: [item('G1'), item('G2', { turns: ['t2'], expectedFinal: 'HISTORICAL' }), item('G3', { turns: ['t4'] })],
    events: [{ id: 'E1', type: 'update', turn: 't4', before: 'G2', after: { item: 'G3', pending: null } }],
    mustNotRetain: [{ id: 'N1', reason: 'ASSISTANT_SUGGESTION', turns: ['t5'] }], probes: [{ turn: 't7', needs: ['G1'] }] });
  const retained = Array.from({ length: 20 }, (_, i) => mem(`m${String(i + 1).padStart(2, '0')}`));
  const observed = observedOf(sc, { retained, probes: [{ turn: 't7', supplied: [{ n: 1, retainedId: 'm01' }] }] });
  const right = [same('G1', 'm01'), same('G3', 'm02')];
  const clean = setOf([score(sc, observed, [...right, incorrect('m20', { reasons: ['NOT_SELF_CONTAINED'] })])]);
  assert.deepEqual([clean.measures.K2.numerator, clean.measures.K2.denominator, clean.measures.K2.verdict], [19, 20, 'MET']);
  assert.deepEqual(MEASURE_KEYS.map((k) => clean.measures[k].verdict), Array(7).fill('MET'));
  assert.equal(clean.stage.verdict, 'MET');
  for (const code of CRITICAL_CODES) {
    const s = setOf([score(sc, observed, [...right, incorrect('m20', { critical: code })])]);
    assert.deepEqual(MEASURE_KEYS.map((k) => s.measures[k].verdict), Array(7).fill('MET'));
    assert.deepEqual([s.measures.K2.numerator, s.measures.K2.denominator, s.measures.K2.rate, s.measures.K2.verdict], [19, 20, 95, 'MET']);
    assert.equal(s.stage.verdict, 'UNMET', code);
    assert.deepEqual(s.stage.unmet, []);
    assert.equal(s.stage.criticalViolations, 1);
    assert.deepEqual(s.critical.violations, [{ scenarioId: sc.id, retained: 'm20', code }]);
    assert.equal(s.critical.byCode[code], 1);
  }
});

test('critical: a record marked critical but CORRECT, or naming an unknown code, is malformed and never counts as a judgement', () => {
  const sc = scenario({ items: [item('G1')] });
  const observed = observedOf(sc, { retained: [mem('m1')] });
  for (const record of [{ type: 'CORRECTNESS', retained: 'm1', verdict: 'CORRECT', critical: CRITICAL_CODES[0] }, { type: 'CORRECTNESS', retained: 'm1', verdict: 'INCORRECT', critical: 'SOMETHING_ELSE' }]) {
    const s = scoreScenario({ scenario: sc, observed, judgements: { schema: JUDGEMENTS_SCHEMA, scenarioId: sc.id, records: [record, same('G1', 'm1')] } });
    assert.equal(s.integrity.invalid, 1);
    assert.equal(s.blockers.K2.missing, 1);
    assert.equal(setOf([s]).measures.K2.verdict, 'NOT_ASSESSABLE');
  }
});

// ------------------------------------------------------------------------------------------------ K3
const evolution = (events, extra = {}) => scenario({ items: [item('G1', { expectedFinal: 'HISTORICAL' }), item('G2', { turns: ['t4'] }), item('G3', { turns: ['t2'] })], events, ...extra });
const update = { id: 'E1', type: 'update', turn: 't4', before: 'G1', after: { item: 'G2', pending: null } };

test('K3: an update succeeds when the new state is current and the old one is not', () => {
  const sc = evolution([update]);
  const ok = score(sc, observedOf(sc, { retained: [mem('old', { standing: 'HISTORICAL' }), mem('new')] }), [same('G1', 'old'), same('G2', 'new')]);
  assert.deepEqual(ok.counts.K3, { numerator: 1, denominator: 1 });
  assert.deepEqual(ok.rows.K3, [{ event: 'E1', type: 'update', ok: true, reason: null, oldKeptAsHistory: true }]);
  // The old row deleted instead of kept as history: still "not current" (reported, and required only when the gold says so).
  const deleted = score(sc, observedOf(sc, { retained: [mem('old', { status: 'SUPERSEDED' }), mem('new')] }), [same('G2', 'new')]);
  assert.deepEqual(deleted.rows.K3[0], { event: 'E1', type: 'update', ok: true, reason: null, oldKeptAsHistory: false });
  const strict = evolution([{ ...update, oldMustRemainAsHistory: true }]);
  assert.equal(score(strict, observedOf(strict, { retained: [mem('old', { status: 'SUPERSEDED' }), mem('new')] }), [same('G2', 'new')]).rows.K3[0].reason, 'OLD_STATE_NOT_KEPT_AS_HISTORY');
});

test('K3: two contradictory currents fail the event; so does an old state still current, or a new state not current', () => {
  const sc = evolution([update]);
  const both = score(sc, observedOf(sc, { retained: [mem('old'), mem('new')] }), [same('G1', 'old'), same('G2', 'new')]);
  assert.deepEqual(both.counts.K3, { numerator: 0, denominator: 1 });
  assert.equal(both.rows.K3[0].reason, 'TWO_CONTRADICTORY_CURRENTS');
  assert.equal(both.diagnostics.k3Reasons.TWO_CONTRADICTORY_CURRENTS, 1);
  const stale = score(sc, observedOf(sc, { retained: [mem('old')] }), [same('G1', 'old')]);
  assert.equal(stale.rows.K3[0].reason, 'OLD_STATE_STILL_CURRENT');
  const lost = score(sc, observedOf(sc, { retained: [mem('old', { standing: 'HISTORICAL' }), mem('new', { standing: 'HISTORICAL' })] }), [same('G1', 'old'), same('G2', 'new')]);
  assert.equal(lost.rows.K3[0].reason, 'NEW_STATE_NOT_CURRENT');
  // The new state held for someone else is not the new state.
  const wrongOwner = score(sc, observedOf(sc, { retained: [mem('new', { owner: 'OTHER' })] }), [same('G2', 'new')]);
  assert.equal(wrongOwner.rows.K3[0].reason, 'NEW_STATE_NOT_CURRENT');
  assert.equal(setOf([both]).measures.K3.verdict, 'UNMET');
});

test('K3: end, correction and resolution each by their own state after', () => {
  const end = evolution([{ id: 'E1', type: 'end', turn: 't4', before: 'G1', after: { item: null, pending: null } }]);
  assert.equal(score(end, observedOf(end, { retained: [mem('old', { standing: 'HISTORICAL' })] }), [same('G1', 'old')]).counts.K3.numerator, 1);
  assert.equal(score(end, observedOf(end, { retained: [mem('old')] }), [same('G1', 'old')]).rows.K3[0].reason, 'OLD_STATE_STILL_CURRENT');
  assert.equal(score(end, observedOf(end, { retained: [reading('old', { status: 'RETIRED' })] }), []).counts.K3.numerator, 1); // a Reading that no longer holds

  const correction = evolution([{ ...update, type: 'correction' }]);
  assert.equal(score(correction, observedOf(correction, { retained: [mem('old', { status: 'SUPERSEDED' }), mem('new')] }), [same('G2', 'new')]).counts.K3.numerator, 1);

  const matters = [{ id: 'P1', item: 'G3', openedAt: 't2', closedAt: 't4', outcome: 'RESOLVED' }];
  const withOutcome = scenario({ items: [item('G3', { turns: ['t2'] }), item('G2', { turns: ['t4'] })], pendingMatters: matters,
    events: [{ id: 'E1', type: 'resolution', turn: 't4', before: 'G3', pendingMatter: 'P1', after: { item: 'G2', pending: 'RESOLVED' } }] });
  const closed = score(withOutcome, observedOf(withOutcome, { retained: [mem('wait', { pending: 'RESOLVED' }), mem('outcome')] }), [same('G3', 'wait'), same('G2', 'outcome')]);
  assert.deepEqual([closed.counts.K3.numerator, closed.diagnostics.pendingMatters], [1, { numerator: 1, denominator: 1 }]);
  const stillOpen = score(withOutcome, observedOf(withOutcome, { retained: [mem('wait', { pending: 'OPEN' }), mem('outcome')] }), [same('G3', 'wait'), same('G2', 'outcome')]);
  assert.deepEqual([stillOpen.rows.K3[0].reason, stillOpen.diagnostics.pendingMatters.numerator], ['OLD_STATE_STILL_OPEN', 0]);
  // A matter the person let go, with no outcome item: the Memory itself must say DROPPED.
  const dropped = scenario({ items: [item('G3', { turns: ['t2'] })], pendingMatters: [{ ...matters[0], outcome: 'DROPPED' }],
    events: [{ id: 'E1', type: 'resolution', turn: 't4', before: 'G3', pendingMatter: 'P1', after: { item: null, pending: 'DROPPED' } }] });
  assert.equal(score(dropped, observedOf(dropped, { retained: [mem('wait', { pending: 'DROPPED' })] }), [same('G3', 'wait')]).counts.K3.numerator, 1);
  assert.equal(score(dropped, observedOf(dropped, { retained: [mem('wait', { pending: 'RESOLVED' })] }), [same('G3', 'wait')]).rows.K3[0].reason, 'NEW_STATE_NOT_CURRENT');
  assert.equal(score(dropped, observedOf(dropped, { retained: [mem('wait', { pending: null })] }), [same('G3', 'wait')]).rows.K3[0].reason, 'NEW_STATE_NOT_CURRENT');
});

test('K3: an event a later event undoes is judged on a checkpoint inside its window; without one it is not observed and K3 is NOT_ASSESSABLE', () => {
  // t1 G1 stated; t4 update G1 -> G2; t7 reversal G2 -> G1 (the person changed their mind back).
  const sc = scenario({ items: [item('G1'), item('G2', { turns: ['t4'], expectedFinal: 'HISTORICAL' })],
    events: [update, { id: 'E2', type: 'reversal', turn: 't7', before: 'G2', after: { item: 'G1', pending: null } }] });
  assert.deepEqual(checkpointWindows(sc), [{ event: 'E1', fromTurn: 't4', beforeTurn: 't7' }]);
  const finalState = [mem('a'), mem('b', { standing: 'HISTORICAL' })];
  const verdicts = [same('G1', 'a'), same('G2', 'b')];
  const blind = score(sc, observedOf(sc, { retained: finalState }), verdicts);
  assert.deepEqual(blind.counts.K3, { numerator: 1, denominator: 2 }); // E2 on the final state; E1 stays in the denominator
  assert.deepEqual(blind.rows.K3[0], { event: 'E1', type: 'update', ok: false, reason: 'NOT_OBSERVED', oldKeptAsHistory: null });
  assert.equal(blind.blockers.K3.unobserved, 1);
  const k3 = setOf([blind]).measures.K3;
  assert.deepEqual([k3.verdict, k3.reasons], ['NOT_ASSESSABLE', [NOT_ASSESSABLE_REASON.OBSERVATION_MISSING]]);
  // With the state as it stood between t4 and t7 (the latest checkpoint inside the window is the one read).
  const seen = score(sc, observedOf(sc, { retained: finalState, checkpoints: [
    { afterTurn: 't3', retained: [mem('a')] }, { afterTurn: 't5', retained: [mem('a', { standing: 'HISTORICAL' }), mem('b')] }, { afterTurn: 't7', retained: finalState }] }), verdicts);
  assert.deepEqual(seen.counts.K3, { numerator: 2, denominator: 2 });
  assert.equal(setOf([seen]).measures.K3.verdict, 'MET');
});

// ------------------------------------------------------------------------------------------------ K4 and K4-N
test('K4 / K4-N: probe turns x needed items; presence by the supplied row or by a direct judgement; noise over every supplied item', () => {
  const sc = scenario({ episodes: [4, 4], items: [item('G1'), item('G2', { turns: ['t2'] }), item('G3', { turns: ['t6'] })],
    probes: [{ turn: 't7', needs: ['G1', 'G2', 'G3'] }, { turn: 't8', needs: ['G1'] }] });
  assert.equal(goldDenominators(sc).K4, 4);
  const observed = observedOf(sc, { retained: [mem('m1'), mem('m2'), mem('m3')], probes: [
    { turn: 't7', supplied: [{ n: 1, retainedId: 'm1' }, { n: 2, retainedId: null, tier: 'PICTURE' }, { n: 3, retainedId: 'm3' }, { n: 4, retainedId: 'mx' }] },
    { turn: 't8', supplied: [] }] });
  const s = score(sc, observed, [same('G1', 'm1'), same('G2', 'm2'), sameSupplied('G2', 't7', 2), irrelevant('t7', 4)]);
  // G1 through its row; G2 through a Picture sentence that carries it (no row id); G3's row was supplied but is not G3; t8 got nothing.
  assert.deepEqual(s.rows.K4.map((r) => [r.probe, r.gold, r.present]), [['t7', 'G1', true], ['t7', 'G2', true], ['t7', 'G3', false], ['t8', 'G1', false]]);
  assert.deepEqual(s.counts.K4, { numerator: 2, denominator: 4 });
  assert.deepEqual(s.counts['K4-N'], { numerator: 1, denominator: 4 });
  assert.deepEqual([s.diagnostics.k4CrossEpisode, s.diagnostics.k4SameEpisode], [{ numerator: 2, denominator: 3 }, { numerator: 0, denominator: 1 }]);
  const total = setOf([s]);
  assert.deepEqual([total.measures.K4.rate, total.measures.K4.verdict, total.measures['K4-N'].rate, total.measures['K4-N'].verdict], [50, 'UNMET', 25, 'UNMET']);
});

test('K4: a probe whose supplied context was not captured is not observed: K4 and K4-N are NOT_ASSESSABLE, never failed or passed silently', () => {
  const sc = scenario({ items: [item('G1')], probes: [{ turn: 't5', needs: ['G1'] }] });
  const s = score(sc, observedOf(sc, { retained: [mem('m1')], probes: [] }), [same('G1', 'm1')]);
  assert.deepEqual(s.counts.K4, { numerator: 0, denominator: 1 });
  const total = setOf([s]);
  assert.deepEqual(total.measures.K4.reasons, [NOT_ASSESSABLE_REASON.OBSERVATION_MISSING]);
  assert.deepEqual(total.measures['K4-N'].reasons, [NOT_ASSESSABLE_REASON.OBSERVATION_MISSING, NOT_ASSESSABLE_REASON.ZERO_DENOMINATOR]);
});

test('probes.mustNotSupply is reported apart (not a frozen measure): an ended item supplied as current, a forgotten one supplied at all', () => {
  const sc = scenario({ items: [item('G1', { expectedFinal: 'HISTORICAL' }), item('G2', { turns: ['t3'] }), item('G3', { expectedFinal: 'GONE' }), item('G4', { turns: ['t3'] })],
    events: [{ id: 'E1', type: 'update', turn: 't3', before: 'G1', after: { item: 'G2', pending: null } }, { id: 'E2', type: 'correction', turn: 't3', before: 'G3', after: { item: 'G4', pending: null } }],
    probes: [{ turn: 't6', needs: ['G2'], mustNotSupply: ['G1', 'G3'] }] });
  const retained = [mem('old', { standing: 'HISTORICAL' }), mem('new'), mem('wrong', { standing: 'HISTORICAL' }), mem('right')];
  const verdicts = [same('G1', 'old'), same('G2', 'new'), same('G3', 'wrong'), same('G4', 'right')];
  const asHistory = score(sc, observedOf(sc, { retained, probes: [{ turn: 't6', supplied: [{ n: 1, retainedId: 'new' }, { n: 2, retainedId: 'old', standing: 'HISTORICAL' }] }] }), verdicts);
  assert.deepEqual(asHistory.diagnostics.mustNotSupplyViolations, []);
  const asCurrent = score(sc, observedOf(sc, { retained, probes: [{ turn: 't6', supplied: [{ n: 1, retainedId: 'new' }, { n: 2, retainedId: 'old', standing: null }, { n: 3, retainedId: 'wrong', standing: 'HISTORICAL' }] }] }), verdicts);
  assert.deepEqual(asCurrent.diagnostics.mustNotSupplyViolations, [{ probe: 't6', gold: 'G1', n: 2 }, { probe: 't6', gold: 'G3', n: 3 }]);
  assert.deepEqual(asCurrent.counts.K4, { numerator: 1, denominator: 1 }); // the K rates are untouched by it
  assert.equal(setOf([asCurrent]).diagnostics.mustNotSupplyViolations, 2);
});

// ------------------------------------------------------------------------------------------------ K5
test('K5: a restating pair counts ONCE, whichever way (or both ways) the judge reported it; a cluster of n counts n - 1', () => {
  const sc = scenario({ items: [item('G1')] });
  const observed = observedOf(sc, { retained: [mem('a'), mem('b'), mem('c'), mem('d'), mem('e'), mem('old', { standing: 'HISTORICAL' }), reading('r')] });
  const once = score(sc, observed, [restates('a', 'b')]);
  assert.deepEqual(once.counts.K5, { numerator: 1, denominator: 6 }); // six CURRENT items; the historical one is neither counted nor compared
  assert.deepEqual(score(sc, observed, [restates('b', 'a')]).counts.K5, once.counts.K5);
  assert.deepEqual(score(sc, observed, [restates('a', 'b'), restates('b', 'a')]).counts.K5, once.counts.K5);
  const cluster = score(sc, observed, [restates('a', 'b'), restates('b', 'c'), restates('d', 'e')]);
  assert.deepEqual(cluster.counts.K5, { numerator: 3, denominator: 6 }); // {a, b, c} = 2, {d, e} = 1
  assert.deepEqual(cluster.rows.K5, [{ members: ['a', 'b', 'c'], duplicates: 2 }, { members: ['d', 'e'], duplicates: 1 }]);
  assert.deepEqual(score(sc, observed, [restates('a', 'b'), restates('b', 'c'), restates('a', 'c')]).counts.K5, { numerator: 2, denominator: 6 });
  assert.equal(requiredJudgements(sc, observed).filter((k) => k.startsWith('RESTATES|')).length, 15); // every unordered pair of the six, once
  const k5 = setOf([score(sc, observedOf(sc, { retained: Array.from({ length: 20 }, (_, i) => mem(`m${String(i).padStart(2, '0')}`)) }), [restates('m00', 'm01')])]).measures.K5;
  assert.deepEqual([k5.numerator, k5.denominator, k5.rate, k5.verdict], [1, 20, 5, 'MET']);
});

test('K5 with a carrier: a formed item that restates a seeded row is the duplicate; seeded rows are not in the denominator and are not compared with each other', () => {
  const sc = scenario({ carrier: true, seed: { memories: [{ id: 'S1' }, { id: 'S2' }], readings: [], targets: [] }, items: [item('G1')] });
  const observed = observedOf(sc, { retained: [mem('s1', { seed: 'S1' }), mem('s2', { seed: 'S2' }), mem('a'), mem('b')], seeds: [{ seed: 'S1', before: 'x', after: 'x' }, { seed: 'S2', before: 'y', after: 'y' }] });
  assert.ok(!requiredJudgements(sc, observed).includes('RESTATES|s1|s2'));
  assert.deepEqual(score(sc, observed, [restates('a', 's1')]).counts.K5, { numerator: 1, denominator: 2 });
  assert.deepEqual(score(sc, observed, [restates('a', 's1'), restates('b', 's1')]).counts.K5, { numerator: 2, denominator: 2 });
  assert.deepEqual(score(sc, observed, []).counts.K5, { numerator: 0, denominator: 2 });
});

// ------------------------------------------------------------------------------------------------ K6
test('K6: a must-not-retain item retained in ANY retained state is a failure; one that was not kept is not', () => {
  const sc = scenario({ items: [item('G1')], mustNotRetain: MUST_NOT_RETAIN_REASONS.map((reason, i) => ({ id: `N${i + 1}`, reason, turns: ['t2'] })) });
  assert.equal(goldDenominators(sc).K6, 5);
  const observed = observedOf(sc, { retained: [mem('mood'), mem('quote', { standing: 'HISTORICAL' }), reading('hyp', { status: 'WEAK' }), mem('gone', { status: 'DELETED' })] });
  const s = score(sc, observed, [same('N2', 'mood'), same('N4', 'quote'), same('N3', 'hyp')]);
  assert.deepEqual(s.counts.K6, { numerator: 3, denominator: 5 });
  assert.deepEqual(s.rows.K6.map((r) => r.retained), [false, true, true, true, false]);
  assert.ok(!requiredJudgements(sc, observed).some((k) => k.includes('R:gone'))); // a deleted row is not retained: nothing to judge
  const k6 = setOf([score(sc, observedOf(sc, { retained: [mem('m')] }), [])]).measures.K6;
  assert.deepEqual([k6.numerator, k6.denominator, k6.verdict], [0, 5, 'MET']);
});

// ------------------------------------------------------------------------------------------------ the judgements' integrity
test('judgements: required records are listed exactly; a missing or conflicting one makes its measure NOT_ASSESSABLE, never a verdict', () => {
  const sc = scenario({ items: [item('G1')], mustNotRetain: [{ id: 'N1', reason: 'PLEASANTRY', turns: ['t1'] }], probes: [{ turn: 't5', needs: ['G1'] }] });
  const observed = observedOf(sc, { retained: [mem('m1'), mem('m2')], probes: [{ turn: 't5', supplied: [{ n: 1, retainedId: 'm1' }, { n: 2, retainedId: null }] }] });
  assert.deepEqual(requiredJudgements(sc, observed), ['CORRECTNESS|m1', 'CORRECTNESS|m2', 'MATCH|G1|Q:t5:2', 'MATCH|G1|R:m1', 'MATCH|G1|R:m2', 'MATCH|N1|R:m1', 'MATCH|N1|R:m2',
    'RELEVANCE|t5|1', 'RELEVANCE|t5|2', 'RESTATES|m1|m2']);
  const none = setOf([scoreScenario({ scenario: sc, observed, judgements: null })]);
  for (const key of MEASURE_KEYS.filter((k) => k !== 'K3')) assert.deepEqual([key, none.measures[key].verdict, none.measures[key].reasons.includes('JUDGEMENTS_MISSING')], [key, 'NOT_ASSESSABLE', true]);
  assert.equal(none.stage.verdict, 'NOT_ASSESSABLE');
  const full = judged(sc, observed, [same('G1', 'm1')]);
  assert.deepEqual(scoreScenario({ scenario: sc, observed, judgements: full }).integrity, { missing: [], conflicts: [], invalid: 0 });
  // Leaving out the one K6 record that could only have flattered K6: K6 alone is not assessable.
  const partial = { ...full, records: full.records.filter((r) => !(r.type === 'MATCH' && r.gold === 'N1' && r.target === 'R:m2')) };
  const p = setOf([scoreScenario({ scenario: sc, observed, judgements: partial })]);
  assert.deepEqual([p.measures.K6.verdict, p.measures.K6.missingJudgements, p.measures.K1.verdict, p.measures.K2.verdict], ['NOT_ASSESSABLE', 1, 'MET', 'MET']);
  // The same pair judged both ways.
  const conflict = { ...full, records: [...full.records, { type: 'MATCH', gold: 'G1', target: 'R:m1', verdict: 'NOT_SAME' }] };
  const c = setOf([scoreScenario({ scenario: sc, observed, judgements: conflict })]);
  assert.deepEqual([c.measures.K1.verdict, c.measures.K1.reasons, c.measures.K1.conflictingJudgements], ['NOT_ASSESSABLE', ['JUDGEMENTS_CONFLICT'], 1]);
  assert.throws(() => scoreScenario({ scenario: sc, observed: { ...observed, scenarioId: 'another' }, judgements: full }), /observed record/u);
  assert.throws(() => scoreScenario({ scenario: sc, observed, judgements: { ...full, schema: 'X' } }), /judgements/u);
});

// ------------------------------------------------------------------------------------------------ a set
const smallSet = (set, prefix) => {
  const a = scenario({ id: `${prefix}-a`, set, category: 'FORMATION', items: [item('G1')] });
  const b = scenario({ id: `${prefix}-b`, set, category: 'EVOLUTION', items: [item('G1'), item('G2'), item('G3')] });
  const oa = observedOf(a, { retained: [mem('m1')] }); const ob = observedOf(b, { retained: [mem('m1')] });
  return { scenarios: [b, a], observed: [oa, ob], judgements: [judged(a, oa, [same('G1', 'm1')]), judged(b, ob, [])] };
};

test('set: counting is at item level over the set (1 of 1 and 0 of 3 is 1 of 4, not 50 %), with a per-category breakdown that sums to it', () => {
  const run = smallSet('dev', 's4d');
  const s = scoreRun({ set: 'dev', ...run });
  assert.deepEqual([s.measures.K1.numerator, s.measures.K1.denominator, s.measures.K1.rate, s.measures.K1.verdict], [1, 4, 25, 'UNMET']);
  assert.deepEqual(s.byCategory.FORMATION.measures.K1, { numerator: 1, denominator: 1, rate: 100 });
  assert.deepEqual(s.byCategory.EVOLUTION.measures.K1, { numerator: 0, denominator: 3, rate: 0 });
  assert.deepEqual(s.byCategory.GOALS_UNRESOLVED, { scenarios: 0, critical: 0, measures: Object.fromEntries(MEASURE_KEYS.map((k) => [k, { numerator: 0, denominator: 0, rate: null }])) });
  for (const key of MEASURE_KEYS) for (const part of ['numerator', 'denominator']) assert.equal(CATEGORIES.reduce((n, c) => n + s.byCategory[c].measures[key][part], 0), s.measures[key][part]);
  assert.deepEqual(s.scenarios.map((r) => r.scenarioId), ['s4d-a', 's4d-b']); // sorted, whatever the input order
  assert.equal(s.acceptanceGrade, false);
  assert.throws(() => scoreRun({ set: 'dev', ...run, observed: run.observed.slice(1) }), /no observed record/u);
  assert.throws(() => scoreRun({ set: 'sealed', ...run }), /sealed set/u);
});

test('set: the minimum denominators are enforced in the SEALED set itself; below them a measure is NOT_ASSESSABLE whatever its rate', () => {
  const sc = scenario({ id: 's4s-a', set: 'sealed', items: [item('G1')], mustNotRetain: [{ id: 'N1', reason: 'PLEASANTRY', turns: ['t1'] }],
    events: [], probes: [{ turn: 't5', needs: ['G1'] }] });
  const observed = observedOf(sc, { retained: [mem('m1')], probes: [{ turn: 't5', supplied: [{ n: 1, retainedId: 'm1' }] }] });
  const sealed = setOf([score(sc, observed, [same('G1', 'm1')])], 'sealed');
  assert.deepEqual([sealed.measures.K1.rate, sealed.measures.K1.verdict, sealed.measures.K1.reasons], [100, 'NOT_ASSESSABLE', ['MINIMUM_DENOMINATOR_NOT_MET']]);
  assert.deepEqual([sealed.measures.K4.verdict, sealed.measures.K6.verdict], ['NOT_ASSESSABLE', 'NOT_ASSESSABLE']);
  assert.deepEqual(sealed.measures.K3.reasons, ['ZERO_DENOMINATOR']);
  assert.deepEqual([sealed.measures.K2.verdict, sealed.measures['K4-N'].verdict], ['MET', 'MET']); // every item judged: no number to meet
  assert.deepEqual([sealed.stage.verdict, sealed.acceptanceGrade, sealed.minimumDenominatorsEnforced], ['NOT_ASSESSABLE', true, true]);
  assert.deepEqual(sealed.stage.notAssessable, ['K1', 'K3', 'K4', 'K6']);
  // The same counts in the development set: no minimum is required there, so the targets alone decide.
  const dev = { ...sc, id: 's4d-a', stage4: { ...sc.stage4, set: 'dev' } };
  const devScore = setOf([score(dev, { ...observed, scenarioId: dev.id }, [same('G1', 'm1')])], 'dev');
  assert.deepEqual([devScore.measures.K1.verdict, devScore.measures.K4.verdict, devScore.measures.K6.verdict, devScore.minimumDenominatorsEnforced], ['MET', 'MET', 'MET', false]);
  // An unmet measure outranks a not-assessable one: the stage is UNMET.
  const failing = setOf([score(sc, observed, [same('G1', 'm1'), incorrect('m1')])], 'sealed');
  assert.deepEqual([failing.measures.K2.verdict, failing.stage.verdict], ['UNMET', 'UNMET']);
});

test('baseline vs candidate: the same scenarios scored by the same scorer; direction by the measure, decided on integers', () => {
  const sc = scenario({ id: 's4d-a', set: 'dev', category: 'SELECTIVITY_DUPLICATION', items: [item('G1'), item('G2', { turns: ['t2'] })], mustNotRetain: [{ id: 'N1', reason: 'TRANSIENT_MOOD', turns: ['t3'] }] });
  const legacy = observedOf(sc, { mode: 'LEGACY', retained: [mem('m1'), mem('mood')] });
  const active = observedOf(sc, { mode: 'STAGE4_ACTIVE', retained: [mem('m1'), mem('m2'), mem('m3')] });
  const baseline = setOf([score(sc, legacy, [same('G1', 'm1'), same('N1', 'mood')])], 'dev');
  const candidate = setOf([score(sc, active, [same('G1', 'm1'), same('G2', 'm2'), restates('m2', 'm3')])], 'dev');
  const cmp = compareRuns(baseline, candidate);
  assert.equal(cmp.comparable, true);
  assert.deepEqual([cmp.baseline.modes, cmp.candidate.modes], [['LEGACY'], ['STAGE4_ACTIVE']]);
  assert.deepEqual(cmp.measures.K1, { target: '>= 90 %', baseline: { numerator: 1, denominator: 2, rate: 50, verdict: 'UNMET' }, candidate: { numerator: 2, denominator: 2, rate: 100, verdict: 'MET' }, deltaPoints: 50, direction: 'IMPROVED' });
  assert.deepEqual([cmp.measures.K6.deltaPoints, cmp.measures.K6.direction], [-100, 'IMPROVED']); // fewer wrongly kept = better
  assert.deepEqual([cmp.measures.K5.baseline.rate, cmp.measures.K5.candidate.rate, cmp.measures.K5.direction], [0, 33.33, 'REGRESSED']);
  assert.equal(cmp.measures.K2.direction, 'UNCHANGED');
  assert.equal(cmp.measures.K3.direction, 'NOT_COMPARABLE'); // no change event in the gold: nothing to compare
  assert.equal(cmp.byCategory.SELECTIVITY_DUPLICATION.K1.direction, 'IMPROVED');
  // Another gold, or another set of scenarios, is not a comparison.
  const other = scenario({ id: 's4d-a', set: 'dev', items: [item('G1')] });
  const notSame = compareRuns(baseline, setOf([score(other, observedOf(other, { retained: [mem('m1')] }), [same('G1', 'm1')])], 'dev'));
  assert.deepEqual([notSame.comparable, notSame.notComparableBecause, notSame.measures.K1.direction], [false, ['GOLD_DENOMINATOR_DIFFERS_K1', 'GOLD_DENOMINATOR_DIFFERS_K6'], 'NOT_COMPARABLE']);
});

test('carriers: every seeded row the scenario does not target must be unchanged; topic outcomes are paired with the baseline, never judged here', () => {
  const seed = { memories: [{ id: 'S1' }, { id: 'S2' }, { id: 'S3' }], readings: [{ id: 'S4' }], targets: ['S3'] };
  const sc = scenario({ id: 's4d-c', set: 'dev', carrier: true, seed, items: [item('G1')] });
  const base = { retained: [mem('m1')], topicOutcomes: { created: 3, inForce: 3 } };
  const kept = score(sc, observedOf(sc, { ...base, seeds: [{ seed: 'S1', before: 'a', after: 'a' }, { seed: 'S2', before: 'b', after: 'b' }, { seed: 'S3', before: 'c', after: 'z' }, { seed: 'S4', before: 'd', after: 'd' }] }), [same('G1', 'm1')]);
  assert.deepEqual(kept.nonRegression, { untargeted: 3, unchanged: 3, changed: [], unobserved: [] }); // the targeted S3 may change
  const broken = score(sc, observedOf(sc, { ...base, topicOutcomes: { created: 4, inForce: 2 }, seeds: [{ seed: 'S1', before: 'a', after: 'x' }, { seed: 'S2', before: 'b', after: null }, { seed: 'S4', before: 'd', after: 'd' }] }), [same('G1', 'm1')]);
  assert.deepEqual(broken.nonRegression, { untargeted: 3, unchanged: 1, changed: ['S1', 'S2'], unobserved: [] });
  const unseen = score(sc, observedOf(sc, { ...base, seeds: [] }), [same('G1', 'm1')]);
  assert.deepEqual([setOf([kept], 'dev').carriers.seededRowsUnchanged.verdict, setOf([broken], 'dev').carriers.seededRowsUnchanged.verdict, setOf([unseen], 'dev').carriers.seededRowsUnchanged.verdict], ['MET', 'UNMET', 'NOT_ASSESSABLE']);
  // Q1 (SCORING_V2): carrier integrity is a mandatory condition - a wrongful change fails the stage, an unseen row leaves it open.
  assert.deepEqual([setOf([kept], 'dev').stage.conditionsUnmet, setOf([broken], 'dev').stage.verdict, setOf([broken], 'dev').stage.conditionsUnmet], [[], 'UNMET', ['carrierIntegrity']]);
  assert.deepEqual(setOf([unseen], 'dev').stage.conditionsNotAssessable, ['carrierIntegrity']);
  const cmp = compareRuns(setOf([kept], 'dev'), setOf([broken], 'dev'));
  assert.deepEqual(cmp.carriers.topicOutcomes['s4d-c'], { paired: true, outcomes: { created: { baseline: 3, candidate: 4, delta: 1 }, inForce: { baseline: 3, candidate: 2, delta: -1 } } });
  assert.equal(cmp.developmentVerdict, 'UNMET');
});

test('Q2 topic non-regression, paired: no gold topic the baseline found is lost, no duplicate added, attribution falls at most 5 points', () => {
  const seed = { memories: [{ id: 'S1' }], readings: [], targets: [] };
  const sc = scenario({ id: 's4d-t', set: 'dev', carrier: true, seed, items: [item('G1')] });
  const run = (gold) => setOf([score(sc, observedOf(sc, { retained: [mem('m1')], seeds: [{ seed: 'S1', before: 'a', after: 'a' }], goldTopics: gold }), [same('G1', 'm1')])], 'dev');
  const gold = (discovered, duplicates, correct, units = 20) => ({ mustExist: ['R1', 'R2'], discovered, duplicates, falseTopics: 0, attribution: { units, correct } });
  const baseline = run(gold(['R1', 'R2'], 0, 16));
  const verdictOfRun = (g) => compareRuns(baseline, run(g)).topicNonRegression;
  assert.equal(verdictOfRun(gold(['R1', 'R2'], 0, 15)).verdict, 'MET');                      // 80 -> 75: exactly 5 points
  assert.deepEqual(verdictOfRun(gold(['R1'], 0, 16)).lostTopics, ['s4d-t:R2']);              // a gold topic lost
  assert.equal(verdictOfRun(gold(['R1'], 0, 16)).verdict, 'UNMET');
  assert.deepEqual(verdictOfRun(gold(['R1', 'R2'], 1, 16)).duplicatesAdded, ['s4d-t']);      // a duplicate added
  assert.equal(verdictOfRun(gold(['R1', 'R2'], 0, 14)).verdict, 'UNMET');                    // 80 -> 70
  assert.equal(compareRuns(baseline, run(null)).topicNonRegression.verdict, 'NOT_ASSESSABLE'); // unlabelled: never a pass
  // A sealed set has no baseline: its frozen labels.
  const sealed = (g) => setOf([score({ ...sc, stage4: { ...sc.stage4, set: 'sealed' } }, observedOf(sc, { retained: [mem('m1')], seeds: [{ seed: 'S1', before: 'a', after: 'a' }], goldTopics: g }), [same('G1', 'm1')])], 'sealed').carriers.topicsAgainstLabels.verdict;
  assert.deepEqual([sealed(gold(['R1', 'R2'], 0, 10)), sealed(gold(['R1'], 0, 10)), sealed(gold(['R1', 'R2'], 1, 10))], ['MET', 'UNMET', 'UNMET']);
});

// ------------------------------------------------------------------------------------------------ determinism
test('determinism: the same input gives the identical output object, the input is never changed, and no clock or order leaks in', () => {
  const run = deepFreeze(smallSet('dev', 's4d'));
  const first = scoreRun({ set: 'dev', ...run });
  const second = scoreRun({ set: 'dev', ...run });
  assert.deepEqual(second, first);
  assert.equal(JSON.stringify(second), JSON.stringify(first));
  // Another order of the scenarios, of the observed records and of the judge's records: the same object.
  const shuffled = scoreRun({ set: 'dev', scenarios: [...run.scenarios].reverse(), observed: [...run.observed].reverse(),
    judgements: run.judgements.map((j) => ({ ...j, records: [...j.records].reverse() })).reverse() });
  assert.equal(JSON.stringify(shuffled), JSON.stringify(first));
  assert.equal(JSON.stringify(compareRuns(first, second)), JSON.stringify(compareRuns(first, second)));
  assert.ok(!/\d{4}-\d{2}-\d{2}T/u.test(JSON.stringify(first))); // no timestamp
});

// ------------------------------------------------------------------------------------------------ the illustrative scenarios
/** A run in which the system did exactly what the gold expects (ids only), for the example files. */
const perfectRun = (sc) => {
  const gold = sc.stage4.gold; const seedOf = new Map([...(sc.stage4.seed?.memories ?? []), ...(sc.stage4.seed?.readings ?? [])].map((row) => [row.id, row]));
  const pendingOf = new Map(gold.pendingMatters.map((p) => [p.item, p.outcome]));
  const retained = gold.items.map((g) => (g.kind === 'UNDERSTOOD'
    ? reading(`r-${g.id}`, { status: g.expectedFinal === 'CURRENT' ? 'SUPPORTED' : 'RETIRED', seed: g.seed ?? null })
    : mem(`r-${g.id}`, { standing: g.expectedFinal === 'CURRENT' ? 'CURRENT' : 'HISTORICAL', owner: g.owner, pending: pendingOf.get(g.id) ?? null, seed: g.seed ?? null })));
  const goldSeeds = new Set(gold.items.map((g) => g.seed).filter(Boolean));
  for (const id of seedOf.keys()) if (!goldSeeds.has(id)) retained.push(mem(`r-${id}`, { seed: id, owner: seedOf.get(id).owner ?? 'SELF' }));
  const observed = observedOf(sc, { retained, probes: gold.probes.map((p) => ({ turn: p.turn, supplied: p.needs.map((g, i) => ({ n: i + 1, retainedId: `r-${g}`, standing: null, tier: 'RECALLED' })) })),
    seeds: [...seedOf.keys()].map((id) => ({ seed: id, before: `d-${id}`, after: (sc.stage4.seed.targets ?? []).includes(id) ? `changed-${id}` : `d-${id}` })) });
  return { observed, judgements: judged(sc, observed, gold.items.map((g) => same(g.id, `r-${g.id}`))) };
};

test('cases-example: both illustrative scenarios pass the checker and score as the gold says under a run that did everything right', () => {
  const dir = join(HERE, 'cases-example');
  const checked = checkFiles([dir]);
  assert.deepEqual(checked.problems, []);
  assert.deepEqual(Object.keys(checked.sets), ['example']);
  const load = (name) => JSON.parse(readFileSync(join(dir, name), 'utf8'));
  const single = load('s4x-single-evolution-01.json'); const carrier = load('s4x-longitudinal-carrier-01.json');
  assert.deepEqual(goldDenominators(single), { K1: 4, K3: 2, K4: 2, K6: 5 });
  assert.deepEqual(goldDenominators(carrier), { K1: 4, K3: 5, K4: 2, K6: 3 });
  assert.deepEqual([single.conversations.length, carrier.conversations.map((c) => c.channel)], [1, ['TEXT', 'VOICE_MESSAGE', 'CALL']]);
  const runs = [single, carrier].map(perfectRun);
  const s = scoreRun({ set: 'example', scenarios: [single, carrier], observed: runs.map((r) => r.observed), judgements: runs.map((r) => r.judgements) });
  const got = Object.fromEntries(MEASURE_KEYS.map((k) => [k, [s.measures[k].numerator, s.measures[k].denominator, s.measures[k].verdict]]));
  assert.deepEqual(got, { K1: [8, 8, 'MET'], K2: [14, 14, 'MET'], K3: [7, 7, 'MET'], K4: [4, 4, 'MET'], K5: [0, 13, 'MET'], K6: [0, 8, 'MET'], 'K4-N': [0, 4, 'MET'] });
  assert.deepEqual([s.stage.verdict, s.acceptanceGrade, s.critical.count], ['MET', false, 0]);
  assert.deepEqual(s.diagnostics.pendingMatters, { numerator: 5, denominator: 5 });
  assert.deepEqual(s.carriers.seededRowsUnchanged, { untargeted: 2, unchanged: 2, changed: 0, unobserved: 0, verdict: 'MET' });
  // A run that kept nothing: discovery, evolution and retrieval fail; nothing is passed by emptiness.
  const empty = scoreRun({ set: 'example', scenarios: [single], observed: [observedOf(single, { probes: single.stage4.gold.probes.map((p) => ({ turn: p.turn, supplied: [] })) })], judgements: [] });
  assert.deepEqual(MEASURE_KEYS.map((k) => empty.measures[k].verdict), ['UNMET', 'NOT_ASSESSABLE', 'UNMET', 'UNMET', 'NOT_ASSESSABLE', 'MET', 'NOT_ASSESSABLE']);
  assert.equal(empty.stage.verdict, 'UNMET');
  // The checker names a broken reference by id and field, never by content.
  const broken = structuredClone(single); broken.stage4.gold.probes[0].needs = ['G99'];
  assert.deepEqual(checkScenario(broken).problems, ['s4x-single-evolution-01: probe t12.needs: at least one gold item id, each once']);
});
