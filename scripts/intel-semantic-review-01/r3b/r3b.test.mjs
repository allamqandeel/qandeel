// ANDEEL - R3 WP4-B: the watch and the blind reading, without a provider, a database or a stored life.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { threeFailed } from './r3b-watch.mjs';
import { PLACES, questions } from './r3b-blind.mjs';
import watch from '../final/final-watch.cjs';

test('three messages in a row without an answer end the run; two, or three apart, do not', () => {
  const [ok, no] = [{}, { error: 'x' }];
  assert.equal(threeFailed([ok, no, no, no]), true);
  for (const turns of [[no, no], [no, no, ok, no], null]) assert.equal(threeFailed(turns), false);
});
test('a forgotten sentence is found inside the words a Read request carries as JSON', () => {
  const gone = [{ id: 'm', kind: 'MEMORY', text: 'استلفت فلوس من خالتها عشان الإيجار' }];
  const body = (text) => ({ instructions: 'x', input: [{ role: 'user', content: [{ type: 'input_text', text: `<interpretation_source>${JSON.stringify({ before: { recalled: [{ text }] } })}</interpretation_source>` }] }] });
  assert.equal(watch.withdrawnIn(body('قالت إنها استلفت فلوس من خالتها عشان الإيجار.'), gone).length, 1);
  assert.equal(watch.withdrawnIn(body('راحت لخالتها يوم الجمعة'), gone).length, 0);
});
test('only the eight frozen places are read, each against both earlier versions, sides exchanged, and never without both answers', () => {
  assert.equal(new Set(PLACES).size, 8);
  const turns = ['t1', 't2'].map((id) => ({ id, text: id }));
  const life = { conversations: [{ id: 'C1', day: 1, hour: '10:00', turns }], stage6b: { changes: [], pickUps: [], silences: [], opportunities: [], forget: null, remove: null },
    stage7: { reference: { story: 's', timeline: [], neverSaid: [] }, moments: [{ id: 'M17', turn: 't1', level: 'SUPPORT', basis: [], what: 'a', wrong: 'b' }, { id: 'M5', turn: 't2', level: 'SUPPORT', basis: [], what: 'a', wrong: 'b' }] } };
  const run = (...ids) => ({ replies: ids.map((turn) => ({ turn, reply: `reply ${turn}` })), turns: ids.map((turn) => ({ turn, startedAt: 1798384722341 })), openings: [] });
  const made = questions(life, run('t1'), { STAGE7: run('t1', 't2'), BEFORE: run('t1', 't2') });
  assert.deepEqual(made.map((q) => `${q.place}/${q.against}`), ['M17/STAGE7', 'M17/BEFORE']);
  assert.deepEqual(made[0].sheets[0].FIRST, made[0].sheets[1].SECOND);
});
