// ISR-01 ARC 1 Stage 3 - the pure Stage 3 measures (isr-stage3-measures.mjs) on SYNTHETIC ledgers (ids and kinds only; no
// case, no database). Run: node --test scripts/intel-semantic-review-01/isr-stage3-measures.test.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { actsOf, correctionKindOfAct, naturalCorrections, overturns, stewardshipRemovals, transientDuplicates, wRepair } from './isr-stage3-measures.mjs';

const at = (s) => new Date(Date.UTC(2026, 11, 20, 10, 0, s)).toISOString();
let seq = 0;
const rev = (o) => ({ seq: (seq += 1), id: `r${seq}`, author: 'STEWARDSHIP', thread: null, related: null, cu: null, focus: null, evidence: null, act: null, actKind: null, actAuthor: null, at: at(seq), detached: false, ...o });

test('acts: grouped by the 0281 act table when recorded, else by the shared evidence item, else per revision', () => {
  const rs = [rev({ kind: 'MERGE', evidence: 'e1', act: 'a1' }), rev({ kind: 'REATTRIBUTION', evidence: 'e2', act: 'a1' }), rev({ kind: 'NAME' })];
  assert.equal(actsOf(rs, true).acts.length, 2);
  assert.equal(actsOf(rs, true).grouping, 'ACT_ID');
  assert.equal(actsOf(rs, false).acts.length, 3);
  assert.equal(actsOf(rs, false).grouping, 'EVIDENCE_ITEM_FALLBACK');
  // Contract amendment 2: the act's author and kind come from its membership row.
  const [a] = actsOf([rev({ kind: 'NAME', author: 'PERSON', act: 'a9', actKind: 'RENAME', actAuthor: 'PERSON' })], true).acts;
  assert.equal(a.kind, 'RENAME');
  assert.deepEqual(correctionKindOfAct(a.revisions, a.kind), ['CALL_IT']);
});

test('A1-S1: a stewardship self-reversal with no person unit between is a DEFECT; with one, an overturn by stewardship', () => {
  const merge = rev({ kind: 'MERGE', thread: 't2', related: 't1', evidence: 'e1' });
  const back = rev({ kind: 'REINSTATEMENT', thread: 't2', reinstates: merge.id, evidence: 'e2' });
  const none = overturns({ revisions: [merge, back], actIdColumn: false, unitTimes: [] });
  assert.equal(none.overturned, 1);
  assert.equal(none.byStewardship, 1);
  assert.equal(none.defects, 1);
  const between = new Date((Date.parse(merge.at) + Date.parse(back.at)) / 2).toISOString();
  const withEvidence = overturns({ revisions: [merge, back], actIdColumn: false, unitTimes: [{ role: 'USER', at: between }] });
  assert.equal(withEvidence.defects, 0);
  // NAME / GIST are refinements, never reversals.
  assert.equal(overturns({ revisions: [rev({ kind: 'NAME', thread: 't1', evidence: 'e3' }), rev({ kind: 'NAME', thread: 't1', evidence: 'e4' })], actIdColumn: false, unitTimes: [] }).overturned, 0);
});

test('A1-C1 / C2: a merge inside one reference topic is supported; across two it is a wrong removal', () => {
  const mapCreated = new Map([['t1', 'a'], ['t2', 'a'], ['t3', 'b']]);
  const rs = [rev({ kind: 'MERGE', thread: 't2', related: 't1' }), rev({ kind: 'MERGE', thread: 't3', related: 't1' }), rev({ kind: 'RETIREMENT', thread: 't4' })];
  const r = stewardshipRemovals({ revisions: rs, mapCreated: new Map([...mapCreated, ['t4', null]]), mapCurrent: mapCreated, inForce: new Set(['t1']), threads: ['t1', 't2', 't3', 't4'], separatePairs: [['a', 'b']] });
  assert.equal(r.removals, 3);
  assert.equal(r.supported, 2);
  assert.equal(r.wrong, 1);
  assert.equal(r.rows.find((x) => x.wrongRemoval).separatePair, true);
});

test('A1-T3v: a duplicate is transient until the act that ends it', () => {
  const threads = [{ id: 't1', created_at: at(1) }, { id: 't2', created_at: at(2) }];
  const end = rev({ kind: 'MERGE', thread: 't2', related: 't1', at: at(40) });
  const pairs = transientDuplicates({ threads, created: ['t1', 't2'], mapCreated: new Map([['t1', 'a'], ['t2', 'a']]), revisions: [end],
    unitTimes: [{ role: 'USER', at: at(3) }, { role: 'USER', at: at(20) }, { role: 'USER', at: at(50) }], episodes: [{ boundaryAt: at(30) }] });
  assert.equal(pairs.length, 1);
  assert.equal(pairs[0].units, 2);
  assert.equal(pairs[0].episodes, 1);
  assert.deepEqual(pairs[0].endedBy, { kind: 'MERGE', author: 'STEWARDSHIP' });
});

test('A1-NC1 / NC2: intended corrections found, a correction on a negative turn counted false', () => {
  const unitTurn = new Map([['u4', 't4'], ['u5', 't5']]);
  const rs = [rev({ kind: 'MERGE', author: 'PERSON', thread: 'x2', related: 'x1', sourceCu: 'u4', evidence: null }), rev({ kind: 'RETIREMENT', author: 'PERSON', thread: 'x3', sourceCu: 'u5' })];
  const nc = naturalCorrections({ entries: [{ turn: 't4', kind: 'SAME_AS', intended: true, topics: ['a'] }, { turn: 't5', kind: 'SAME_AS', intended: false }],
    revisions: rs, actIdColumn: false, unitTurn, turnStart: new Map(), nextTurnStart: new Map(), mapCreated: new Map([['x1', 'a'], ['x2', 'a'], ['x3', null]]), aliases: [], pending: null });
  assert.equal(nc.applied, 2);
  assert.equal(nc.appliedIntended, 1);
  assert.equal(nc.intendedFound, 1);
  assert.equal(nc.falseCorrections, 1);
  assert.deepEqual(naturalCorrections({ entries: [], revisions: rs }), { applicable: false });
});

test('A1-C4 / C5: the derived repair list is resolved and nothing correct is lost', () => {
  const c = { expected: { topics: [{ ref: 'a', mustExist: true }, { ref: 'b', mustExist: true }], units: [] } };
  const units = [{ cu: 'u1', labelled: true, expected: 'a', thread: 't1' }, { cu: 'u2', labelled: true, expected: 'a', thread: 't2' }];
  const base = { mapCreated: new Map([['t1', 'a'], ['t2', 'a'], ['t3', null]]), mapCurrent: new Map([['t1', 'a'], ['t2', 'a'], ['t3', null]]), threads: ['t1', 't2', 't3'],
    names: new Map([['t1', true]]), rows: { memories: 2, readings: 1 }, asOf: 'd' };
  const before = { ...base, units, inForce: new Set(['t1', 't2', 't3']), status: new Map([['t1', { status: 'ACTIVE' }], ['t2', { status: 'ACTIVE' }], ['t3', { status: 'ACTIVE' }]]) };
  const after = { ...base, units: [units[0], { ...units[1], thread: 't2' }], inForce: new Set(['t1']),
    status: new Map([['t1', { status: 'ACTIVE' }], ['t2', { status: 'MERGED', mergedInto: 't1' }], ['t3', { status: 'RETIRED' }]]) };
  const m = wRepair({ c, before, after });
  assert.equal(m.byKind.FALSE_TOPIC.resolved, 1);
  assert.equal(m.byKind.DUPLICATE.resolved, 1);
  assert.equal(m.byKind.MISSING.items, 1); // b held by no topic before, nor after
  assert.equal(m['A1-C4_missing_topics_pct'], 0);
  assert.equal(m['A1-C5_not_lost_pct'], 100); // u2 sits in t2, merged into t1 of the same reference topic
  const lostRows = wRepair({ c, before, after: { ...after, rows: { memories: 1, readings: 1 } } });
  assert.deepEqual(lostRows.lost, [{ kind: 'ROWS' }]);
});
