// ISR-01 ARC 2 / Stage 5: before and after, side by side, and the blind reading. Free: reads stored runs, sends nothing.
//
//   transcript --case=<case.json> --sides="P=<run dir>;S5=<run dir>[;B=..;C=..]" --out=<file.md>
//   sheet      --plan=<pairs.json> --seed=<text> --out-dir=<new dir>
//   score      --dir=<sheet dir> --subject=S5 [--choices=<file>] [--po=<file>] [--cohort=improvement|non-regression]
//
// A plan is [{ "case": "<case.json>", "sides": { "P": "<run dir>", "S5": "<run dir>" }, "turns": ["t9"] | "designated" }]: two
// sides an entry, whatever they are (P / S5, low / medium reasoning, with / without a Reading). The sheet names no side, run
// or case; key.json holds the answer and is opened only after every choice is recorded (its hash is in the sheet).
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { caseTurns, parseArgs, readJson, readRun, refuseSealed } from './isr-stage5-lib.mjs';

export const PREFERENCE_TARGET = 70;          // S5-P1: percent of ALL designated turns, "no real difference" in the denominator
export const WORSE_TOLERANCE = 5;             // S5-P2: points
const RECENT = 3;                              // exchanges shown in full before the turn being read; earlier ones are folded
const quote = (text) => String(text).split(/\r?\n/u).map((l) => `> ${l}`).join('\n');
const sha = (text) => createHash('sha256').update(text).digest('hex');
/** A deterministic stream from a seed: the same seed gives the same sheet. */
export function randomOf(seed) { let n = 0; return () => parseInt(sha(`${seed}|${n++}`).slice(0, 12), 16) / 2 ** 48; }
export function shuffled(list, random) { const a = [...list]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }

/** Every turn with the reply of each side. A side without a reply says so: a gap is never hidden. */
export function transcript(theCase, runs) {
  const lines = [`# ${theCase.id}`, '', theCase.summary, '', `Sides: ${Object.keys(runs).join(', ')}`, '']; let conversation = null;
  const designated = new Map((theCase.stage5?.compare ?? []).map((c) => [c.turn, c]));
  for (const turn of caseTurns(theCase)) {
    if (turn.conversation !== conversation) { conversation = turn.conversation; lines.push(`## ${turn.conversation} — day ${turn.day}, ${turn.channel}`, ''); }
    const mark = designated.get(turn.id);
    lines.push(`### ${turn.id}${mark ? ` — comparison turn (${mark.dimension})` : ''}`, '', '**The person**', '', quote(turn.text), '');
    for (const [side, run] of Object.entries(runs)) {
      const reply = run.replyOf.get(turn.id)?.reply; const t = run.turnOf.get(turn.id);
      lines.push(`**${side}**${t?.replyMs ? ` (${t.replyMs} ms)` : ''}`, '', reply ? quote(reply) : '_no reply stored_', '');
    }
  }
  return `${lines.join('\n')}\n`;
}

/** The blind sheet: items in a random order, each with its two replies in a random order. */
export function buildSheet(entries, seed) {
  const random = randomOf(seed); const items = [];
  for (const entry of entries) {
    const names = Object.keys(entry.runs);
    if (names.length !== 2) throw new Error('a pair has exactly two sides');
    const turns = caseTurns(entry.case); const wanted = entry.turns === 'designated' ? (entry.case.stage5?.compare ?? []).map((c) => c.turn) : entry.turns;
    if (!Array.isArray(wanted) || wanted.length === 0) throw new Error(`${entry.case.id}: no turn to read`);
    for (const id of wanted) {
      const index = turns.findIndex((t) => t.id === id); if (index < 0) throw new Error(`${entry.case.id}: no turn ${id}`);
      for (const n of names) if (!entry.runs[n].replyOf.get(id)?.reply) throw new Error(`${entry.case.id} ${id}: ${n} stored no reply (a void turn is never read)`);
      items.push({ case: entry.case, runs: entry.runs, id, index, turns, names, dimension: entry.case.stage5?.compare?.find((c) => c.turn === id)?.dimension ?? entry.dimension ?? 'EVERYDAY' });
    }
  }
  const key = []; const choices = [];
  const lines = ['# Blind reading', '', 'For each item: read the conversation, then the two replies. Choose **1**, **2**, or **none** (no real difference), and write one line why, in `choices.json`.',
    'Which system wrote which reply is not shown, and the order changes from item to item.', ''];
  shuffled(items, random).forEach((item, n) => {
    const q = `q${String(n + 1).padStart(3, '0')}`; const order = shuffled(item.names, random);
    key.push({ item: q, case: item.case.id, turn: item.id, dimension: item.dimension, 1: order[0], 2: order[1] }); choices.push({ item: q, choice: null, why: '' });
    const turn = item.turns[item.index]; const before = item.turns.slice(0, item.index); const recent = before.filter((t) => t.conversation === turn.conversation).slice(-RECENT); const earlier = before.filter((t) => !recent.includes(t));
    lines.push(`## ${q}`, '');
    if (earlier.length > 0) {
      lines.push('<details><summary>What the person said earlier</summary>', ''); let c = null;
      for (const t of earlier) { if (t.conversation !== c) { c = t.conversation; lines.push(`_Day ${t.day}, ${t.channel.toLowerCase().replace('_', ' ')}_`, ''); } lines.push(quote(t.text), ''); }
      lines.push('</details>', '');
    }
    order.forEach((side, k) => {
      lines.push(`### Reply ${k + 1}`, '');
      for (const t of recent) lines.push(`Person: ${t.text}`, '', `ANDEEL: ${item.runs[side].replyOf.get(t.id)?.reply ?? '(no reply)'}`, '');
      lines.push(`**Person (day ${turn.day}): ${turn.text}**`, '', quote(item.runs[side].replyOf.get(item.id).reply), '');
    });
  });
  const keyText = `${JSON.stringify({ schema: 'ISR01_STAGE5_BLIND_KEY_V1', seed, key }, null, 1)}\n`;
  return { sheet: `${lines.join('\n')}\n`, keyText, choices: { schema: 'ISR01_STAGE5_BLIND_CHOICES_V1', keySha256: sha(keyText), choices } };
}

/** The result for one side. Every item counts; an unread item stops the scoring; the Product Owner's choice stands. */
export function scoreChoices(keyText, record, subject, { po = null, cohort = 'improvement' } = {}) {
  if (record.keySha256 !== sha(keyText)) throw new Error('the key is not the one these choices were made against');
  const key = JSON.parse(keyText).key; const chosen = new Map(record.choices.map((c) => [c.item, c]));
  if (po && po.keySha256 !== record.keySha256) throw new Error('the Product Owner\'s choices are of another sheet');
  for (const c of po?.choices ?? []) if (c.choice !== null) chosen.set(c.item, { ...c, by: 'PO' });
  const tally = () => ({ items: 0, better: 0, worse: 0, noDifference: 0 }); const total = tally(); const byDimension = {}; const rows = [];
  for (const k of key) {
    const c = chosen.get(k.item); const answer = c?.choice === null || c?.choice === undefined ? null : String(c.choice);
    if (!['1', '2', 'none'].includes(answer)) throw new Error(`${k.item}: no choice recorded (1, 2 or none)`);
    if (![k[1], k[2]].includes(subject)) throw new Error(`${k.item}: ${subject} is not one of its sides`);
    const result = answer === 'none' ? 'noDifference' : k[answer] === subject ? 'better' : 'worse';
    for (const t of [total, (byDimension[k.dimension] ??= tally())]) { t.items += 1; t[result] += 1; }
    rows.push({ item: k.item, case: k.case, turn: k.turn, dimension: k.dimension, result, why: c.why ?? '', by: c.by ?? 'READER' });
  }
  const percent = (n) => Number(((100 * n) / total.items).toFixed(1));
  const preference = percent(total.better); const worse = percent(total.worse);
  return { subject, cohort, ...total, preferencePercent: preference, worsePercent: worse, noDifferencePercent: percent(total.noDifference),
    rule: cohort === 'improvement' ? `chosen on at least ${PREFERENCE_TARGET} % of all designated turns, "no real difference" counted against` : `chosen against on at most ${WORSE_TOLERANCE} % of the turns`,
    met: cohort === 'improvement' ? total.better * 100 >= PREFERENCE_TARGET * total.items : total.worse * 100 <= WORSE_TOLERANCE * total.items, byDimension, rows };
}

function main([command, ...argv]) {
  const stop = (why) => { console.error(`NOT RUN: ${why}`); return 2; };
  try {
    if (command === 'transcript') {
      const a = parseArgs(argv, ['case', 'sides', 'out']); if (!a.case || !a.sides || !a.out) return stop('--case, --sides and --out are required');
      const runs = Object.fromEntries(String(a.sides).split(';').map((s) => { const i = s.indexOf('='); return [s.slice(0, i).trim(), readRun(resolve(s.slice(i + 1).trim()))]; }));
      writeFileSync(resolve(a.out), transcript(readJson(resolve(a.case)), runs)); return 0;
    }
    if (command === 'sheet') {
      const a = parseArgs(argv, ['plan', 'seed', 'out-dir']); if (!a.plan || !a.seed || !a['out-dir']) return stop('--plan, --seed and --out-dir are required');
      const out = resolve(a['out-dir']); if (existsSync(join(out, 'sheet.md'))) return stop('the directory already holds a sheet; a sheet is never overwritten');
      const built = buildSheet(readJson(resolve(a.plan)).map((e) => ({ ...e, case: readJson(resolve(e.case)), runs: Object.fromEntries(Object.entries(e.sides).map(([k, v]) => [k, readRun(resolve(v))])) })), String(a.seed));
      mkdirSync(join(out, 'key'), { recursive: true });
      writeFileSync(join(out, 'sheet.md'), built.sheet); writeFileSync(join(out, 'choices.json'), `${JSON.stringify(built.choices, null, 1)}\n`); writeFileSync(join(out, 'key', 'key.json'), built.keyText);
      console.log(JSON.stringify({ items: built.choices.choices.length, sheet: join(out, 'sheet.md'), choices: join(out, 'choices.json'), key: 'key/key.json - not opened before every choice is recorded' })); return 0;
    }
    if (command === 'score') {
      const a = parseArgs(argv, ['dir', 'subject', 'choices', 'po', 'cohort']); if (!a.dir || !a.subject) return stop('--dir and --subject are required');
      if (a.cohort && !['improvement', 'non-regression'].includes(a.cohort)) return stop('--cohort=improvement|non-regression');
      const dir = resolve(a.dir); const record = readJson(a.choices ? resolve(a.choices) : join(dir, 'choices.json'));
      const result = scoreChoices(readFileSync(refuseSealed(join(dir, 'key', 'key.json')), 'utf8'), record, String(a.subject), { po: a.po ? readJson(resolve(a.po)) : null, cohort: a.cohort ?? 'improvement' });
      console.log(JSON.stringify(result, null, 1)); return 0;
    }
    return stop('transcript | sheet | score');
  } catch (error) { return stop(String(error?.message ?? error)); }
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) process.exitCode = main(process.argv.slice(2));
