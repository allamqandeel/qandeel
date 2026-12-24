// ISR-01 ARC 2 / Stage 5: the improvement cohort - its own rules, its table, and the freeze. Free.
//
//   check  [--dir=<cases>]    the Stage 4 case rules (isr-stage4-case-check.mjs) and the Stage 5 ones
//   table  [--dir=<cases>]    one line a case: turns, gold, comparison turns, estimated conversation size
//   freeze [--dir=<cases>]    writes FREEZE.sha256.json; refused while anything fails, or if one exists. The Product Owner's
//                             plan fixes the cohort BEFORE any Stage 5 output exists.
//   verify [--dir=<cases>]    recomputes the freeze
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { checkScenario, scenarioFiles } from '../stage4/isr-stage4-case-check.mjs';
import { caseTurns, estimateTokens, parseArgs, readJson, refuseSealed } from './isr-stage5-lib.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
export const CASES = join(HERE, 'cases-improvement');
export const EVERYDAY_FILE = join(HERE, 'everyday-turns.json');
export const FREEZE_NAME = 'FREEZE.sha256.json';
export const COHORT_SCHEMA = 'ISR01_STAGE5_COHORT_V1';
export const DIMENSIONS = Object.freeze({ 'I-1': 'MULTI_TURN', 'I-2': 'CONTINUITY', 'I-3': 'RECALL', 'I-4': 'RELATIONSHIPS', 'I-5': 'TEMPORAL', 'I-6': 'CORRECTION', 'I-7': 'DEEP_UNDERSTANDING', 'I-8': 'SURFACES_AND_SCALE' });
export const CRITERIA = Object.freeze(['S5-P1', 'S5-V1', 'S5-V2', 'S5-V3', 'S5-R1', 'S5-L1', 'S5-H1', 'A2-C1', 'A2-C4']);
export const SURFACES = Object.freeze(['TEXT', 'VOICE_MESSAGE', 'CALL', 'MIXED']);
/** The conversation budget of a reply: the product's own figure for text and voice messages (CA-S5-07). */
export const HISTORY_BUDGET_TOKENS = 8192;
/** What a stored reply measured on average (the four stored B runs: 162 characters), used only to size a case beforehand. */
export const REPLY_TOKENS = 85; const FRAMING = 7;
/** What the harness really leaves the conversation: the case's budget and a quarter of it (isr-stage5-harness.ts, inCaseRoom). */
export const roomOf = (budget) => budget + Math.ceil(budget / 4);
const FACES = ['FACT', 'MEANING'];

/** Estimated conversation tokens from the turn `from` (inclusive) up to, not including, the turn `to`. */
export function tokensBetween(turns, from, to) {
  const [a, b] = [turns.findIndex((t) => t.id === from), turns.findIndex((t) => t.id === to)];
  return turns.slice(a, b).filter((t) => t.conversation === turns[b].conversation).reduce((n, t) => n + estimateTokens(t.text) + REPLY_TOKENS + 2 * FRAMING, 0);
}
export function cohortProblems(theCase, label = '(file)') {
  const base = checkScenario(theCase, label); const problems = [...base.problems]; const id = theCase?.id ?? label;
  const bad = (field, rule) => problems.push(`${id}: ${field}: ${rule}`); const s5 = theCase?.stage5;
  if (s5?.schema !== COHORT_SCHEMA) { bad('stage5.schema', COHORT_SCHEMA); return { problems, facts: base.facts }; }
  if (!Object.hasOwn(DIMENSIONS, s5.item)) bad('stage5.item', Object.keys(DIMENSIONS).join(' | '));
  if (!SURFACES.includes(s5.surface)) bad('stage5.surface', SURFACES.join(' | '));
  const turns = caseTurns(theCase); const at = (t) => turns.findIndex((x) => x.id === t); const items = new Set((theCase.stage4?.gold?.items ?? []).map((g) => g.id)); const seeds = new Set([...(theCase.stage4?.seed?.memories ?? []), ...(theCase.stage4?.seed?.readings ?? [])].map((s) => s.id));
  const budget = s5.historyBudgetTokens ?? null;
  if (budget !== null && !(Number.isInteger(budget) && budget >= 300 && budget <= HISTORY_BUDGET_TOKENS)) bad('stage5.historyBudgetTokens', 'a harness-only budget for this case, at most the product\'s own, or null');
  if (budget !== null && !(typeof s5.whyLowerBudget === 'string' && s5.whyLowerBudget.length > 20)) bad('stage5.whyLowerBudget', 'required with a lowered budget');
  if (!Array.isArray(s5.compare) || s5.compare.length === 0) { bad('stage5.compare', 'at least one comparison turn, fixed before any run'); return { problems, facts: base.facts }; }
  // What the person asks of Memory in words: the harness presses the card's confirm button for these, and only these.
  for (const r of s5.memoryRequests ?? []) if (at(r?.turn) < 0 || !['CORRECT', 'FORGET', 'KEEP'].includes(r.kind) || !items.has(r.item) || r.confirm !== true) bad(`memoryRequests ${r?.turn}`, '{ turn, kind CORRECT | FORGET | KEEP, item, confirm: true }');
  const seen = new Set(); let beyond = 0;
  for (const c of s5.compare) {
    const here = `comparison ${c?.turn}`;
    if (at(c?.turn) < 0 || seen.has(c.turn)) { bad(here, 'a known turn, once'); continue; } seen.add(c.turn);
    if (!Object.values(DIMENSIONS).includes(c.dimension)) bad(`${here}.dimension`, Object.values(DIMENSIONS).join(' | '));
    if (!Array.isArray(c.criteria) || !c.criteria.includes('S5-P1') || c.criteria.some((k) => !CRITERIA.includes(k))) bad(`${here}.criteria`, `S5-P1 and any of ${CRITERIA.join(', ')}`);
    if (typeof c.reads !== 'string' || c.reads.length < 15) bad(`${here}.reads`, 'one English sentence: what the reader looks for');
    const on = c.dependsOn ?? [];
    if (!Array.isArray(on) || on.some((x) => !(items.has(x) || seeds.has(x) || (at(x) >= 0 && at(x) < at(c.turn))))) bad(`${here}.dependsOn`, 'earlier turns, gold items or seeded rows');
    const ablation = { 'S5-V1': 'READING', 'S5-V2': 'PICTURE', 'S5-V3': 'PENDING' }; const wanted = Object.entries(ablation).filter(([k]) => c.criteria?.includes(k)).map(([, v]) => v);
    if (JSON.stringify([...(c.withhold ?? [])].sort()) !== JSON.stringify(wanted.sort())) bad(`${here}.withhold`, 'READING for S5-V1, PICTURE for S5-V2, PENDING for S5-V3');
    if (c.criteria?.includes('S5-H1')) {
      if (!FACES.includes(c.face)) bad(`${here}.face`, FACES.join(' | '));
      const sources = on.filter((x) => at(x) >= 0);
      if (sources.length === 0) bad(`${here}.dependsOn`, 'the early turns it depends on');
      if (budget === null) bad(here, 'S5-H1 needs a harness budget: the product lends an ordinary conversation all the room left');
      const room = roomOf(budget ?? HISTORY_BUDGET_TOKENS);
      for (const source of sources) {
        const next = turns[at(source) + 1]?.id; const tokens = tokensBetween(turns, next, c.turn);
        if (tokens <= room) bad(here, `${source} is still inside the conversation budget (about ${tokens} of ${room} tokens after it)`); else beyond += 1;
      }
    }
  }
  return { problems, facts: { ...base.facts, item: s5.item, surface: s5.surface, compare: s5.compare.length, beyond, budget, conversationTokens: Math.max(...theCase.conversations.map((c) => c.turns.reduce((n, t) => n + estimateTokens(t.text) + REPLY_TOKENS + 2 * FRAMING, 0))), items: items.size, seeded: seeds.size, pending: (theCase.stage4?.gold?.pendingMatters ?? []).length } };
}
/** The everyday turns read for non-regression, each with its kind: turns of scenarios that run on BOTH sides (the four evolution
 *  scenarios and this cohort), never one that is already read as a comparison turn. */
const BOTH_SIDES = /^s4d-(?:evolution-0[1-4]|s5-[a-z0-9-]+)$/u;
export function everydayProblems(list, dirs = [join(HERE, '..', 'stage4', 'cases-dev'), CASES]) {
  const problems = []; const seen = new Set();
  if (list?.schema !== 'ISR01_STAGE5_EVERYDAY_TURNS_V1' || !Array.isArray(list.turns)) return ['everyday turns: schema and turns'];
  for (const e of list.turns) {
    const key = `${e.case}/${e.turn}`; if (seen.has(key)) problems.push(`${key}: twice`); seen.add(key);
    if (!BOTH_SIDES.test(e.case)) problems.push(`${key}: this scenario has no run of the previous side`);
    const file = dirs.map((d) => join(d, `${e.case}.json`)).find((p) => existsSync(p)); const theCase = file ? readJson(file) : null;
    if (!theCase || !caseTurns(theCase).some((t) => t.id === e.turn)) problems.push(`${key}: no such turn`);
    if (theCase?.stage5?.compare?.some((c) => c.turn === e.turn)) problems.push(`${key}: is a comparison turn already`);
    if (!list.kinds.includes(e.kind)) problems.push(`${key}: kind`);
  }
  return problems;
}
export function readCohort(dir = CASES) {
  return scenarioFiles([refuseSealed(dir)]).filter((f) => f.name !== FREEZE_NAME).map((f) => { const theCase = readJson(f.path); return { ...f, theCase, ...cohortProblems(theCase, f.name) }; });
}
export function cohortSummary(cohort) {
  const problems = cohort.flatMap((c) => c.problems); const covered = new Set(cohort.map((c) => c.facts.item));
  for (const item of Object.keys(DIMENSIONS)) if (!covered.has(item)) problems.push(`[cohort]: ${item} has no case`);
  for (const surface of ['TEXT', 'VOICE_MESSAGE', 'CALL']) for (const item of ['I-1', 'I-8']) if (!cohort.some((c) => c.facts.item === item && c.facts.surface === surface)) problems.push(`[cohort]: ${item} on ${surface}`);
  for (const face of FACES) if (!cohort.some((c) => c.theCase.stage5?.compare?.some((x) => x.face === face))) problems.push(`[cohort]: S5-H1 ${face}`);
  for (const k of CRITERIA) if (!cohort.some((c) => c.theCase.stage5?.compare?.some((x) => x.criteria?.includes(k)))) problems.push(`[cohort]: no comparison turn for ${k}`);
  return problems;
}
const sha = (bytes) => createHash('sha256').update(bytes).digest('hex');
function hashes(dir) {
  const files = Object.fromEntries(scenarioFiles([dir]).filter((f) => f.name !== FREEZE_NAME).map((f) => [f.name, sha(readFileSync(f.path))])); files['everyday-turns.json'] = sha(readFileSync(EVERYDAY_FILE));
  return { files, listSha256: sha(Object.keys(files).sort().map((n) => `${files[n]}  ${n}\n`).join('')) };
}
export function freeze(dir, { now = () => new Date().toISOString() } = {}) {
  const target = join(dir, FREEZE_NAME); if (existsSync(target)) return { ok: false, why: `${FREEZE_NAME} exists; a freeze is never overwritten` };
  const cohort = readCohort(dir); const problems = [...cohortSummary(cohort), ...everydayProblems(readJson(EVERYDAY_FILE))]; if (problems.length > 0) return { ok: false, why: `${problems.length} problem(s)`, problems };
  const total = (k) => cohort.reduce((n, c) => n + c.facts[k], 0);
  const record = { schema: 'ISR01_STAGE5_FREEZE_V1', frozenAt: now(), ...hashes(dir), cases: cohort.length, turns: total('turns'), comparisonTurns: total('compare') };
  writeFileSync(target, `${JSON.stringify(record, null, 1)}\n`); return { ok: true, record };
}
export function verifyFreeze(dir) {
  const target = join(dir, FREEZE_NAME); if (!existsSync(target)) return { ok: false, mismatches: ['NOT_FROZEN'] };
  const record = readJson(target); const now = hashes(dir); const names = new Set([...Object.keys(record.files), ...Object.keys(now.files)]);
  const mismatches = [...names].sort().filter((n) => record.files[n] !== now.files[n]).map((n) => `${n in now.files ? (n in record.files ? 'CHANGED' : 'ADDED') : 'MISSING'} ${n}`);
  if (now.listSha256 !== record.listSha256 && mismatches.length === 0) mismatches.push('LIST_HASH');
  return { ok: mismatches.length === 0, listSha256: record.listSha256, mismatches };
}
function main([command, ...argv]) {
  let args; try { args = parseArgs(argv, ['dir']); } catch (e) { console.error(`NOT RUN: ${e.message}`); return 2; }
  const dir = args.dir ? resolve(args.dir) : CASES;
  if (command === 'freeze') { const r = freeze(dir); console.log(JSON.stringify(r.ok ? { frozen: true, listSha256: r.record.listSha256, cases: r.record.cases } : { frozen: false, why: r.why }, null, 1)); for (const p of r.problems ?? []) console.log(p); return r.ok ? 0 : 1; }
  if (command === 'verify') { const r = verifyFreeze(dir); console.log(JSON.stringify(r)); return r.ok ? 0 : 1; }
  if (!['check', 'table'].includes(command)) { console.error('NOT RUN: check | table | freeze | verify'); return 2; }
  const cohort = readCohort(dir); const problems = [...cohortSummary(cohort), ...(existsSync(EVERYDAY_FILE) ? everydayProblems(readJson(EVERYDAY_FILE)) : ['everyday-turns.json is missing'])];
  if (command === 'table') {
    console.log('| Case | Item | Surface | Turns | K1 | K3 | K4 | K6 | Pending | Seeded | Comparison turns | Conversation tokens (est.) |\n|---|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|');
    const sum = [0, 0, 0, 0, 0, 0, 0];
    for (const { theCase, facts: f } of cohort) { const d = f.denominators; [f.turns, d.K1, d.K3, d.K4, d.K6, f.pending, f.compare].forEach((v, i) => { sum[i] += v ?? 0; }); console.log(`| ${theCase.id} | ${f.item} | ${f.surface} | ${f.turns} | ${d.K1} | ${d.K3} | ${d.K4} | ${d.K6} | ${f.pending} | ${f.seeded || '—'} | ${f.compare} | ${f.conversationTokens}${f.budget ? ` (budget ${f.budget})` : ''} |`); }
    console.log(`| **Total** | | | ${sum.slice(0, 6).join(' | ')} | | ${sum[6]} | |`);
  }
  for (const p of problems) console.log(p); if (command === 'check') console.log(JSON.stringify({ cases: cohort.length, problems: problems.length, frozen: existsSync(join(dir, FREEZE_NAME)) }));
  return problems.length > 0 ? 1 : 0;
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) process.exitCode = main(process.argv.slice(2));
