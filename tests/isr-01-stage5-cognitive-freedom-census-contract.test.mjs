// ISR-01 ARC 2 / Stage 5: the cognitive-freedom census (binding PO direction, 2026-12-23: "Luna understands. Engineering
// enables and protects."). A new pattern over natural language, word list, numeric limit or change of meaning on the
// affected paths fails here until it is in the register with its disposition. To see what is not registered:
//   node scripts/intel-semantic-review-01/stage5/isr-stage5-census.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import { SCOPE, census, findingsOf, idOf, metricReferences, readRegister, reconcile, scopeFiles } from '../scripts/intel-semantic-review-01/stage5/isr-stage5-census.mjs';

const kinds = (source) => findingsOf('x.ts', source).map((f) => f.kind);

test('every finding on the affected paths is registered with a disposition and its basis', () => {
  const { unregistered, problems } = reconcile(census(), readRegister());
  assert.deepEqual(unregistered.map((f) => `${f.file} [${f.where}] ${f.kind}: ${f.text}`), []);
  assert.deepEqual(problems, []);
});
test('the product names no acceptance measure and reads no evaluation file', () => { assert.deepEqual(metricReferences(), []); });
test('the scope really reads the affected paths', () => {
  const files = scopeFiles().map((f) => f.split('\\').join('/'));
  for (const part of ['personal-understanding/', 'knowledge-formation/', 'memory/', 'capabilities/', 'reply-intents/', 'conversation/', 'intelligence-runtime/', 'model-router/personal-']) assert.ok(files.some((f) => f.includes(`/src/${part}`)), part);
  assert.ok(files.length > 40 && SCOPE.length > 10);
});
test('each kind of restriction is seen', () => {
  assert.deepEqual(kinds('const A = /فاكر|قلتلك/u;'), ['LANGUAGE_PATTERN']);
  assert.deepEqual(kinds('const A = /\\b(remember|recall)\\b/u;'), ['LANGUAGE_PATTERN']);
  assert.deepEqual(kinds("const CUES = ['فاكر', 'قلتلك', 'زي ما قلت'];"), ['WORD_LIST']);
  assert.deepEqual(kinds("const CUES = new Set(['wish', 'hope', 'want']);"), ['WORD_LIST']);
  assert.deepEqual(kinds('export const MAX_FACTS = 6;'), ['NUMERIC_LIMIT']);
  assert.deepEqual(kinds('const policy = { recencyTurns: 3 };'), ['NUMERIC_LIMIT']);
  assert.deepEqual(kinds('const kept = facts.slice(0, 6);'), ['CUT']);
  assert.deepEqual(kinds('if (facts.length > MAX_FACTS) drop();'), ['CUT']);
  assert.deepEqual(kinds("const t = p.temporal === 'TEMPORARY' ? 'CURRENT' : p.temporal;"), ['MEANING_CHANGE']);
  assert.deepEqual(kinds("function f(p) { if (p.modality !== 'STATED') return null; }"), ['MEANING_GATE']);
  assert.deepEqual(kinds('const RANK = { GOAL: 0.9, PLAN: 0.7, FACT: 0.5 };'), ['MEANING_TABLE']);
});
test('ordinary code is not a finding', () => {
  assert.deepEqual(kinds("const A = /^[0-9a-f-]{36}$/u; let count = 0; const b = xs.slice(1); if (xs.length > 0) go(); const s = { required: ['facts', 'keys', 'owner'] };"), []);
});
test('a changed value or word is a new finding; moved lines are not', () => {
  const id = (source) => { const [f] = findingsOf('x.ts', source); return idOf({ ...f, occurrence: 1 }); };
  assert.equal(id('const MAX_FACTS = 6;'), id('\n\n  const MAX_FACTS   =  6 ;'));
  assert.notEqual(id('const MAX_FACTS = 6;'), id('const MAX_FACTS = 7;'));
});
test('an unnamed, unreviewed or left-over restriction cannot pass', () => {
  const found = [{ id: 'a', file: 'x.ts', kind: 'CUT', where: 'f', text: 't' }];
  const of = (r, stage = 'IMPLEMENTATION') => reconcile(found, { stage, findings: [{ ...found[0], ...r }] }).problems.length;
  assert.equal(reconcile(found, { stage: 'IMPLEMENTATION', findings: [] }).unregistered.length, 1);
  assert.equal(of({ disposition: 'UNREVIEWED', basis: '' }), 1);
  assert.equal(of({ disposition: 'PROTECTION', basis: 'useful' }), 1);
  assert.equal(of({ disposition: 'PROTECTION', basis: 'K-2: whose fact' }), 0);
  assert.equal(of({ disposition: 'REMOVE', basis: 'R-4: six facts' }), 0);
  assert.equal(of({ disposition: 'REMOVE', basis: 'R-4: six facts' }, 'FINAL'), 1);
  assert.equal(of({ disposition: 'OPEN', basis: 'not named by the record' }, 'FINAL'), 1);
});
