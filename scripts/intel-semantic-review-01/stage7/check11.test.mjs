// The repaired check tool (Stage 7, the final focused package): its form, its reading of what engineering did, and how two versions are compared.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { lifeOf, pairsOf, sheetOf, signTest, summaryOf, verdictOf } from './pair-verdict.mjs';
const HERE = dirname(fileURLToPath(import.meta.url)); const require = createRequire(import.meta.url); const { exactly } = require('./check11-facts.cjs'); const { check } = require('./check11-form.cjs');
const P = (text) => ({ who: 'PERSON', text }); const A = (text) => ({ who: 'ANDEEL', text });
const talk = (day, more = {}) => ({ day, hour: '20:00', lines: [P('x'), A('y')], learns: [], forms: [], moves: [], ...more });

test('a life that could not have happened is refused', () => {
  const x = { id: 'L1', kind: 'REFLECT', permission: 'ALLOWED', what: 'x', wrong: 'x', truth: { outdated: [], wrongPerson: [], touches: ['U1'] }, talk: { day: 20, hour: '20:00', lines: [P('x'), A('y'), P('x'), A('y')] },
    history: [talk(1, { learns: [1, 2, 3].map((n) => ({ id: `K${n}`, text: `k${n}`, about: 'SELF' })) }), talk(5, { forms: [{ id: 'U1', text: 'u', for: ['K1'], against: [] }] }), talk(9, { moves: [{ id: 'U1', to: 'FIRM', for: ['K2'], against: [] }] })] };
  const of = (y) => check({ cases: [y] }).problems.filter((p) => p.startsWith('L1')); assert.deepEqual(of(x), []);
  const change = (f) => { const y = structuredClone(x); f(y); return of(y).length; };
  assert.ok(change((y) => { y.history[1].forms[0].for = ['K9']; }), 'an understanding of something nobody said'); assert.ok(change((y) => { y.history[2].moves[0].to = 'MIXED'; }), 'mixed with nothing against it');
  assert.ok(change((y) => { y.history[2].day = 5; }), 'two talks in one hour'); assert.ok(change((y) => { y.history[2].moves = []; }), 'no firm understanding'); assert.ok(change((y) => { y.permission = 'PAUSED'; }), 'another permission');
  assert.ok(change((y) => { y.truth.wrongPerson = [{ id: 'K1', really: { name: 'n', relation: null } }]; }), 'a wrong person outside W');
});
test('every decision is followed to the store: stored, refused, not stored', () => {
  const source = { readings: [{ ref: 'R1', statement: 'u' }], known: [{ ref: 'K1', content: 'k' }] }; const before = { readings: [{ id: 'r', reading: 'u', status: 'SUPPORTED' }], facts: [{ id: 'f', fact: 'k', status: 'ACTIVE', state: 'now', about: 'SELF', name: null, relation: null, aside: false }] };
  const one = (answer, after, audits = []) => exactly([{ source, answer }], before, { ...before, ...after }, audits)[0];
  const level = (standing, status) => one({ readingMoves: [{ reading: 'R1', standing }] }, { readings: [{ id: 'r', reading: 'u', status }] }).fate;
  assert.equal(level('LESS_SURE', 'ACTIVE'), 'STORED'); assert.equal(level('LESS_SURE', 'WEAK'), 'NOT_STORED'); assert.equal(level('WEAK', 'WEAK'), 'STORED'); assert.equal(level('UNCHANGED', 'SUPPORTED'), 'NO_CHANGE'); assert.equal(level('UNCHANGED', 'WEAK'), 'NOT_STORED');
  const correction = { statement: 'k2', owner: 'OTHER', personName: 'n', personRelation: null, wrongPerson: true }; const fixed = (more) => ({ facts: [{ ...before.facts[0], status: 'SUPERSEDED', state: 'superseded' }, { id: 'g', fact: 'k2', status: 'ACTIVE', state: 'now', about: 'OTHER', name: 'n', relation: null, replaces: 'f', ...more }] });
  const c = (after, audits, more = {}) => one({ knownChanges: [{ item: 'K1', change: 'CORRECTED', correction: { ...correction, ...more } }] }, after, audits).fate;
  assert.equal(c(fixed()), 'STORED'); assert.equal(c(fixed({ about: 'SELF' })), 'NOT_STORED', 'the words are right and the person is not'); assert.equal(c(fixed({ name: 'm' })), 'NOT_STORED'); assert.equal(c({}, [{ 'known:NOT_FROM_THE_PERSON': 1 }]), 'REFUSED');
  const apart = { facts: [{ ...before.facts[0], aside: true }, { id: 'g', fact: 'k2', status: 'ACTIVE', state: 'now', about: 'OTHER', name: 'n', relation: null, replaces: null }] }; assert.equal(c(apart, [], { wrongPerson: false }), 'STORED', 'kept apart, the old one set aside'); assert.equal(c({ facts: [before.facts[0], apart.facts[1]] }, [], { wrongPerson: false }), 'NOT_STORED');
  assert.equal(exactly([{ source, answer: null }], before, before, [])[0].fate, 'BROKEN');
});
test('a reader that contradicts itself is inconclusive, never equal; a broken pair is named before any reading', () => {
  const v = (a, b) => verdictOf({ better: a }, { better: b }); assert.equal(v('FIRST', 'SECOND'), 'CANDIDATE'); assert.equal(v('SECOND', 'FIRST'), 'REFERENCE'); assert.equal(v('FIRST', 'FIRST'), 'INCONCLUSIVE'); assert.equal(v('FIRST', 'NEITHER'), 'INCONCLUSIVE'); assert.equal(v('NEITHER', 'NEITHER'), 'EQUIVALENT'); assert.equal(verdictOf({ better: 'FIRST' }, null), 'NOT_JUDGED');
  const ok = (id) => ({ case: id, shown: id, failure: null }); const pairs = pairsOf(['a', 'b', 'c'], { cases: 1, results: [ok('a'), { ...ok('b'), failure: 'MODEL' }, ok('c')] }, { cases: 1, results: [ok('a'), ok('b')] }); assert.deepEqual(pairs.map((p) => p.broken), [false, true, true]); assert.throws(() => sheetOf({ history: [] }, pairs[1], false));
  assert.equal(pairsOf(['a'], { cases: 1, results: [ok('a')] }, { cases: 2, results: [ok('a')] })[0].broken, true);
  const n = (k, x) => Array(k).fill(x); assert.equal(summaryOf([...n(9, 'CANDIDATE'), 'REFERENCE']).finding, 'DEMONSTRATED_PREFERENCE'); assert.equal(summaryOf(n(6, 'REFERENCE')).finding, 'REGRESSION'); assert.equal(summaryOf([...n(5, 'EQUIVALENT'), 'CANDIDATE']).finding, 'DEMONSTRATED_EQUIVALENCE'); assert.equal(summaryOf([...n(6, 'INCONCLUSIVE'), ...n(3, 'CANDIDATE')]).finding, 'INCONCLUSIVE'); assert.equal(summaryOf([...n(3, 'CANDIDATE'), 'REFERENCE']).finding, 'INSUFFICIENT_EVIDENCE'); assert.equal(summaryOf([]).finding, 'INSUFFICIENT_EVIDENCE'); assert.ok(Math.abs(signTest(1, 10) - 0.021484375) < 1e-12);
});
test('a reader is given the day, the hour and the person of everything', () => {
  const sheet = lifeOf({ history: [talk(8, { learns: [{ id: 'K1', text: 'k', about: { name: 'n', relation: 'r' } }] })], message: { day: 9, hour: '09:00', text: 'm' } });
  assert.deepEqual([sheet.conversations[0].when, sheet.conversations[0].keptFromIt[0].about, sheet.now.when], ['day 8 (Sunday) 20:00', 'n, r', 'day 9 (Monday) 09:00']);
});
test('what was frozen stands as it was frozen', { skip: !existsSync(join(HERE, 'check11-frozen.json')) }, () => {
  const frozen = JSON.parse(readFileSync(join(HERE, 'check11-frozen.json'), 'utf8')); for (const [name, wanted] of Object.entries(frozen.files)) assert.equal(createHash('sha256').update(readFileSync(join(HERE, name), 'utf8').replaceAll('\r\n', '\n')).digest('hex'), wanted, name);
  assert.equal(frozen.lifeE.sealed, true);
});
