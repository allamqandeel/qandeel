// ISR-01 ARC 2 / Stage 5: the evaluation tools on synthetic rows built here, and the cohort as it stands. Free: no network, no
// database, no provider. Run: node --test scripts/intel-semantic-review-01/stage5/isr-stage5-tools.test.mjs
import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { checkFiles, checkScenario } from '../stage4/isr-stage4-case-check.mjs';
import { CASES, EVERYDAY_FILE, FREEZE_NAME, cohortProblems, cohortSummary, everydayProblems, freeze, readCohort, tokensBetween, verifyFreeze } from './isr-stage5-cohort.mjs';
import { buildSheet, scoreChoices, transcript } from './isr-stage5-compare.mjs';
import { componentsOf, continuityOf, findingsOf } from './isr-stage5-inspect.mjs';
import { APPROVED, historyTokens, project } from './isr-stage5-lane-plan.mjs';
import { estimateTokens, parseArgs, readJson, refuseSealed } from './isr-stage5-lib.mjs';
import { TRACE_SCHEMA, analyse, noiseSplit, reuseSummary, toMarkdown, traceProblems } from './isr-stage5-trace.mjs';

const require = createRequire(import.meta.url);
const clone = (v) => JSON.parse(JSON.stringify(v));
const codes = (brief) => findingsOf(brief).map((f) => f.code);

/* ---- the library ---- */
test('options are refused when unknown or repeated, and a sealed path is never opened', () => {
  assert.deepEqual(parseArgs(['--run=a=b', '--check-only'], ['run', 'check-only']), { run: 'a=b', 'check-only': true });
  assert.throws(() => parseArgs(['--runs=a'], ['run']), /unknown or repeated/u); assert.throws(() => parseArgs(['--run=a', '--run=b'], ['run']), /unknown or repeated/u);
  assert.throws(() => refuseSealed('E:\\isr01-S4-Sealed\\x.json'), /never opened/u);
});
test('the token estimate uses the weights of the product\'s own source', () => { assert.equal(estimateTokens('\u0645\u0646 1'), Math.ceil(2 * 0.55 + 0.25 + 1)); assert.equal(estimateTokens(''), 0); });

/* ---- the request inspection ---- */
const item = (h, statement, o = {}) => JSON.stringify({ h, statement, ...o });
const brief = ({ about = [item('m1', 'one')], play = [item('m2', 'two')], instructions = 'You are ANDEEL.', history = [['user', 'hello'], ['assistant', 'hi']], message = 'question' } = {}) => ({
  turn: 't2', conversation: 'C1', instructions: `${instructions}\n<qandeel_capabilities>\n{"memory":true}\n</qandeel_capabilities>\n<about_this_person>\n${about.join('\n')}\n</about_this_person>`,
  input: [...history.map(([role, content]) => ({ role, content })), { role: 'user', content: `<in_play>\n${play.join('\n')}\n</in_play>\n<now>\n{"date":"2026-12-23"}\n</now>\n${message}` }] });
test('a request in the approved order has no finding, and each part is read back', () => {
  const b = brief(); assert.deepEqual(findingsOf(b), []);
  const parts = componentsOf(b); assert.equal(parts.message, 'question'); assert.match(parts.about_this_person, /one/u); assert.match(parts.in_play, /two/u); assert.match(parts.conversation, /assistant: hi/u);
});
test('each fault of a request is found', () => {
  assert.ok(codes(brief({ instructions: 'Hold lightly what follows.' })).includes('REMOVED_TEXT'));
  assert.ok(codes(brief({ play: [item('m2', 'one')] })).includes('DUPLICATE_STATEMENT')); assert.ok(codes(brief({ play: [item('m1', 'two')] })).includes('REPEATED_HANDLE'));
  assert.ok(codes(brief({ play: [item('m2', 'cut he\u2026')] })).includes('CUT_STATEMENT')); assert.ok(codes(brief({ play: [item('r1', 'two', { rests: ['m9'] })] })).includes('RESTS_ON_NOTHING_SUPPLIED'));
  assert.ok(codes(brief({ play: [item('m2', 'two', { confidence: 0.4 })] })).includes('INTERNAL_FIELD')); assert.ok(codes(brief({ play: [] })).includes('EMPTY_BLOCK'));
  assert.ok(codes(brief({ instructions: 'x 3f2504e0-4f89-41d3-9a0c-0305e82c3301' })).includes('INTERNAL_ID'));
});
test('the person\'s own words are never taken for product text', () => assert.deepEqual(codes(brief({ message: 'hold lightly, he said', history: [['user', 'canned empathy'], ['assistant', 'ok']] })), []));
test('a conversation grows, may lose its oldest messages to the budget, and is never rewritten', () => {
  const [a, b, c, d] = [['user', 'a'], ['assistant', 'b'], ['user', 'c'], ['assistant', 'd']];
  assert.deepEqual(continuityOf(brief({ history: [a, b] }), brief({ history: [a, b, c, d] })), { stable: true, changed: [], appendOnly: true, dropped: 0, tail: ['user:c', 'assistant:d'] });
  assert.equal(continuityOf(brief({ history: [a, b, c, d] }), brief({ history: [c, d, a, b] })).dropped, 2);
  // Two exchanges since: a rewrite unless the application answered one of them itself.
  assert.deepEqual([1, 2].map((since) => continuityOf(brief({ history: [a, b] }), brief({ history: [a, b, c, d, ['user', 'e'], ['assistant', 'f']] }), null, since).appendOnly), [false, true]);
  assert.equal(continuityOf(brief({ history: [a, b] }), brief({ history: [['user', 'A'], b, c, d] })).appendOnly, false);
  const seen = ['user:a', 'assistant:b', 'user:c', 'assistant:d'];
  assert.equal(continuityOf(brief({ history: [c, d] }), brief({ history: [a, b, c, d, ['user', 'e'], ['assistant', 'f']] }), seen).appendOnly, true);
  assert.equal(continuityOf(brief({ history: [a, b, c, d] }), brief({ history: [c, d, a, b, ['user', 'e'], ['assistant', 'f']] }), seen).appendOnly, false);
  assert.deepEqual(continuityOf(brief(), brief({ about: [item('m1', 'changed')] })).changed, ['about_this_person']);
});

/* ---- the supply trace ---- */
const sup = (id, digest = 'd1', container = 'in_play', paths = ['FOUND_FOR_THIS_TURN']) => ({ id, kind: 'MEMORY', paths, container, digest, bytes: 100 });
const row = (turn, selected, excluded = [], o = {}) => ({ schema: TRACE_SCHEMA, conversation: 'C1', turn, surface: 'TEXT', available: [...selected, ...excluded.filter((x) => x.reason !== 'FENCE')].map((x) => ({ id: x.id, kind: 'MEMORY' })), selected, excluded, found: selected.map((x) => x.id), requestBytes: 5000, ...o });
const TRACE = () => [row('t1', [sup('a', 'd1', 'about_this_person', ['STANDING_PICTURE']), sup('b')], [{ id: 'c', reason: 'NOT_FOUND' }]), row('t2', [sup('a', 'd1', 'about_this_person', ['STANDING_PICTURE']), sup('b', 'd2'), sup('d')], [{ id: 'c', reason: 'BUDGET' }, { id: 'z', reason: 'FENCE' }])];
const JUDGED = { records: [{ type: 'MATCH', verdict: 'SAME_MEANING', gold: 'G1', target: 'R:c' }, { type: 'MATCH', verdict: 'SAME_MEANING', gold: 'G2', target: 'R:b' }, { type: 'RESTATES', verdict: 'RESTATES', a: 'b', b: 'd' }] };
test('reused, updated, new, missed and duplicated follow from two rows and the judgements', () => {
  assert.deepEqual(traceProblems(TRACE()), []);
  const turns = analyse(TRACE(), { gold: { probes: [{ turn: 't2', needs: ['G1', 'G2', 'G3'] }] }, judgements: JUDGED });
  const t2 = turns[1]; assert.deepEqual([t2.reused, t2.updated, t2.new, t2.left], [1, 1, 1, 0]); assert.deepEqual(t2.missed, ['G1']); assert.deepEqual(t2.notFormed, ['G3']); assert.deepEqual(t2.duplicated, ['b+d']);
  const r = reuseSummary(turns); assert.deepEqual([r.turnsAfterTheFirst, r.reusedShare, r.repeatedKnowledgeBytes, r.knowledgeBytes], [1, 33.3, 100, 300]);
  assert.match(toMarkdown('x', turns, null), /billing only, not knowledge reuse/u);
});
test('reuse is never counted across two conversations, nor from tokens the provider cached', () => {
  const rows = TRACE(); rows[1].conversation = 'C2'; const turns = analyse(rows, { cachedOf: new Map([['t2', 9000]]) });
  assert.equal(turns[1].reused, 0); assert.equal(reuseSummary(turns).reusedShare, null); assert.equal(turns[1].cachedTokens, 9000);
});
test('a trace that breaks the schema is refused: content, an unknown path, an item without a disposition, a fenced item supplied', () => {
  const broken = (mutate) => { const rows = TRACE(); mutate(rows); return traceProblems(rows).join('\n'); };
  assert.match(broken((r) => { r[0].selected[0].statement = 'x'; }), /carries no content/u); assert.match(broken((r) => { r[0].selected[0].paths = ['GUESS']; }), /paths/u);
  assert.match(broken((r) => { r[0].excluded = []; }), /neither selected nor excluded/u); assert.match(broken((r) => { r[0].selected.push(sup('z')); }), /was not available/u);
  assert.match(broken((r) => { r[1].turn = 't1'; }), /appears twice/u); assert.match(broken((r) => { r[0].message = 'x'; }), /unknown field/u);
});
test('the noise split is reported for standing and turn-selected knowledge apart', () => {
  const split = noiseSplit(TRACE(), { records: [...JUDGED.records, { type: 'RELEVANCE', probe: 't2', n: 1, verdict: 'NOT_RELEVANT' }, { type: 'RELEVANCE', probe: 't2', n: 3, verdict: 'RELEVANT' }] }, { stage4: { gold: { probes: [{ turn: 't2', needs: ['G2'] }] } } });
  assert.deepEqual(split.standing, { supplied: 1, notNeeded: 1, share: 100 }); assert.deepEqual(split.turnSelected, { supplied: 2, notNeeded: 0, share: 0 });
});

/* ---- before / after ---- */
const CASE = { id: 's4d-s5-x', summary: 'S.', conversations: [{ id: 'C1', day: 0, channel: 'TEXT', turns: Array.from({ length: 12 }, (_, i) => ({ id: `t${i + 1}`, text: `said ${i + 1}` })) }], stage5: { compare: Array.from({ length: 10 }, (_, i) => ({ turn: `t${i + 3}`, dimension: i < 5 ? 'RECALL' : 'TEMPORAL' })) } };
const runOf = (mark) => ({ replyOf: new Map(CASE.conversations[0].turns.map((t) => [t.id, { reply: `${mark} ${t.id}` }])), turnOf: new Map() });
const sheetOf = (seed = 'one') => buildSheet([{ case: CASE, turns: 'designated', runs: { P: runOf('alpha'), S5: runOf('beta') } }], seed);
test('the sheet is the same for the same seed, names no side, and mixes the order', () => {
  const a = sheetOf(); assert.deepEqual(a, sheetOf()); assert.notEqual(a.sheet, sheetOf('two').sheet);
  assert.doesNotMatch(a.sheet, /\bS5\b|s4d-|RECALL|\bP\b/u); const firsts = JSON.parse(a.keyText).key.map((k) => k[1]); assert.ok(firsts.includes('P') && firsts.includes('S5'));
});
const answer = (sheet, wanted) => { const key = JSON.parse(sheet.keyText).key; const record = clone(sheet.choices); record.choices.forEach((c, i) => { c.choice = wanted[i] === 'none' ? 'none' : Number(key[i][1] === wanted[i] ? 1 : 2); }); return record; };
test('"no real difference" stays in the denominator: seven of ten meets 70 %, six of ten with four ties does not', () => {
  const s = sheetOf(); const seven = scoreChoices(s.keyText, answer(s, [...Array(7).fill('S5'), 'none', 'none', 'P']), 'S5'); assert.equal(seven.preferencePercent, 70); assert.equal(seven.met, true);
  const six = scoreChoices(s.keyText, answer(s, [...Array(6).fill('S5'), ...Array(4).fill('none')]), 'S5'); assert.equal(six.preferencePercent, 60); assert.equal(six.met, false);
  assert.equal(scoreChoices(s.keyText, answer(s, [...Array(9).fill('none'), 'P']), 'S5', { cohort: 'non-regression' }).met, false);
  assert.equal(scoreChoices(s.keyText, answer(s, Array(10).fill('none')), 'S5', { cohort: 'non-regression' }).met, true);
});
test('an unread item, another key and a void reply stop the reading; the Product Owner\'s choice stands', () => {
  const s = sheetOf(); assert.throws(() => scoreChoices(s.keyText, s.choices, 'S5'), /no choice recorded/u); assert.throws(() => scoreChoices(sheetOf('two').keyText, answer(s, Array(10).fill('S5')), 'S5'), /not the one/u);
  const po = clone(s.choices); po.choices[0] = { ...answer(s, Array(10).fill('P')).choices[0] }; const r = scoreChoices(s.keyText, answer(s, Array(10).fill('S5')), 'S5', { po }); assert.equal(r.better, 9); assert.equal(r.rows[0].by, 'PO');
  const gap = runOf('x'); gap.replyOf.delete('t5'); assert.throws(() => buildSheet([{ case: CASE, turns: ['t5'], runs: { P: runOf('a'), S5: gap } }], 's'), /stored no reply/u);
  assert.match(transcript(CASE, { P: runOf('a'), S5: gap }), /no reply stored/u);
});

/* ---- the cohort ---- */
const cohort = readCohort(); const of = (name) => clone(cohort.find((c) => c.theCase.id === name).theCase);
test('the cohort passes the Stage 4 rules and its own, and is still what was frozen', () => {
  assert.equal(verifyFreeze(CASES).ok, true);
  assert.deepEqual(cohortSummary(cohort), []); assert.deepEqual(everydayProblems(readJson(EVERYDAY_FILE)), []); assert.deepEqual(checkFiles([CASES], { partial: true }).problems, []); assert.equal(readJson(EVERYDAY_FILE).turns.length, 30);
});
test('a comparison turn whose source is still inside the budget, or whose ablation does not match, is refused', () => {
  const near = of('s4d-s5-i1-long-text'); near.stage5.compare.find((c) => c.face === 'MEANING').dependsOn = ['t40']; assert.match(cohortProblems(near).problems.join('\n'), /still inside the conversation budget/u);
  const wrong = of('s4d-s5-i7-deep-understanding'); wrong.stage5.compare[0].withhold = []; assert.match(cohortProblems(wrong).problems.join('\n'), /withhold/u);
  const why = of('s4d-s5-i1-long-call'); delete why.stage5.whyLowerBudget; assert.match(cohortProblems(why).problems.join('\n'), /whyLowerBudget/u);
  const asks = of('s4d-s5-i6-correction'); asks.stage5.memoryRequests[0].confirm = false; assert.match(cohortProblems(asks).problems.join('\n'), /memoryRequests/u);
  const long = of('s4d-s5-i1-long-text'); assert.equal(tokensBetween(long.conversations[0].turns.map((t) => ({ ...t, conversation: 'C1' })), 't2', 't2'), 0);
});
test('an everyday turn without a run of the previous side, or already read as a comparison turn, is refused', () => {
  const list = (e) => everydayProblems({ schema: 'ISR01_STAGE5_EVERYDAY_TURNS_V1', kinds: ['GREETING'], turns: [{ kind: 'GREETING', ...e }] }).join('\n');
  assert.match(list({ case: 's4d-formation-01', turn: 't12' }), /no run of the previous side/u); assert.match(list({ case: 's4d-s5-i3-recall', turn: 't2' }), /comparison turn already/u); assert.equal(list({ case: 's4d-evolution-01', turn: 't1' }), '');
});
test('a freeze is written once, on a cohort without problems, and a changed case is reported', () => {
  const dir = mkdtempSync(join(tmpdir(), 'isr-s5-'));
  try {
    cpSync(CASES, dir, { recursive: true }); rmSync(join(dir, FREEZE_NAME), { force: true }); assert.deepEqual(verifyFreeze(dir).mismatches, ['NOT_FROZEN']);
    assert.equal(freeze(dir).ok, true); assert.equal(verifyFreeze(dir).ok, true); assert.match(freeze(dir).why, /never overwritten/u);
    const file = join(dir, 's4d-s5-i3-recall.json'); writeFileSync(file, `${readFileSync(file, 'utf8')} `); assert.deepEqual(verifyFreeze(dir).mismatches, ['CHANGED s4d-s5-i3-recall.json']);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
test('a large seed: up to 200 Memories only when it says so; its Readings rest on the 60 newest', async () => {
  const c = of('s4d-s5-i8-scale-text'); assert.deepEqual(checkScenario(c).problems, []);
  delete c.stage4.seed.large; assert.match(checkScenario(c).problems.join('\n'), /at most 60/u);
  const old = of('s4d-s5-i8-scale-text'); old.stage4.seed.readings = [{ id: 'S900', statement: 'x', status: 'ACTIVE', restsOn: ['S2'], daysBefore: 1 }]; assert.match(checkScenario(old).problems.join('\n'), /60 newest/u);
  const { seedCarrier } = require('../stage4/isr-stage4-seed.cjs'); let asked = 0; const db = { owner: async () => { asked += 1; throw new Error('REACHED_THE_DATABASE'); }, asService: async () => { throw new Error('no'); } };
  const user = '3f2504e0-4f89-41d3-9a0c-0305e82c3301'; await assert.rejects(seedCarrier(db, user, c.stage4.seed), /at most 60/u); await assert.rejects(seedCarrier(db, user, old.stage4.seed), /60 newest/u); assert.equal(asked, 0);
  await assert.rejects(seedCarrier(db, user, of('s4d-s5-i8-scale-text').stage4.seed), /REACHED_THE_DATABASE/u);
});

/* ---- the projection ---- */
test('the projection keeps the approved lanes, stops the conversation at its budget and says when the cap is passed', () => {
  const p = project({ cohort: cohort.map((c) => c.theCase), development: [] }); assert.equal(Number(p.approvedUsd.toFixed(2)), 5.24); assert.equal(p.lines.at(-1).projected, APPROVED.sealedReserve); assert.equal(p.fits, true);
  assert.equal(project({ cohort: cohort.map((c) => c.theCase), development: [], rate: 0.05 }).fits, false);
  const long = of('s4d-s5-i1-long-text'); assert.ok(historyTokens(long, 1500) < historyTokens(long));
});

test('forget check: a forgotten stretch in a later request is a leak; what is the person\'s elsewhere, came before, or is being named is not', async () => {
  const { leaksOf } = await import('./isr-stage5-forget-check.mjs');
  const matters = [{ scope: 's1', at: 100, namedAt: 200, passages: ['worked at the old harbour restaurant'], derived: ['Harbour quarrel'] }];
  const shown = ['she worked at the pharmacy'];
  const of = (at, text, naming = false) => leaksOf({ matters, shown, requests: [{ at, name: 'r', text, naming }] }).length;
  assert.equal(of(150, 'quote: the old harbour restaurant'), 1);
  assert.equal(of(150, 'topic Harbour quarrel'), 1, 'a name made of it');
  assert.equal(of(150, 'harbour'), 1, 'one word of it said nowhere else');
  assert.equal(of(90, 'quote: the old harbour restaurant'), 0, 'before the confirmation');
  assert.equal(of(150, 'she worked at the pharmacy'), 0, 'their own words elsewhere');
  assert.equal(of(150, 'the old harbour restaurant', true), 0, 'the one request that finds the words');
  assert.equal(of(250, 'the old harbour restaurant', true), 1, 'found already');
});
