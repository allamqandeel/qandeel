// ISR-01 ARC 2 / Stage 5: reads the evaluation-only supply trace (STAGE5_TOOLS.md section 3) and shows, per turn, what was
// available, supplied, left out and missed. Content-free input; free; writes only the file it is asked to write.
//
//   node scripts/intel-semantic-review-01/stage5/isr-stage5-trace.mjs --run=<run dir> [--trace=<file.jsonl>] [--case=<case.json>]
//        [--judgements=<file.json>] [--out=<file.md>] [--json=<file.json>]
//
// Without --trace it reads <run>/supply-trace.jsonl. `Missed` needs --case (gold needs) and --judgements (which stored row
// carries which gold item). Provider-cached tokens come from the run's calls.json and stay in their own column: they are
// billing, never evidence that knowledge was reused.
import { existsSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { cell, parseArgs, readJson, readJsonl, readRun } from './isr-stage5-lib.mjs';

export const TRACE_SCHEMA = 'ISR01_STAGE5_SUPPLY_TRACE_V1';
export const PATHS = Object.freeze(['STANDING_PICTURE', 'FOUND_FOR_THIS_TURN', 'NEAREST_FOR_THIS_TURN', 'CONTEXT_KEY', 'RELATIONSHIP', 'IN_PLAY_BEFORE']);
export const REASONS = Object.freeze(['NOT_FOUND', 'IN_CONVERSATION', 'BUDGET', 'FENCE', 'UNDER_REVIEW']);
export const KINDS = Object.freeze(['MEMORY', 'READING', 'PICTURE']);
const KEYS = ['schema', 'conversation', 'turn', 'surface', 'available', 'selected', 'excluded', 'found', 'requestBytes'];

/** Problems of a trace: a wrong field is refused, never guessed at. Content (a statement, a message) is refused too. */
export function traceProblems(rows) {
  const problems = []; const seen = new Set();
  rows.forEach((row, i) => {
    const at = `line ${i + 1}`; const bad = (why) => problems.push(`${at}: ${why}`);
    if (row?.schema !== TRACE_SCHEMA) { bad(`schema must be ${TRACE_SCHEMA}`); return; }
    for (const key of Object.keys(row)) if (!KEYS.includes(key)) bad(`unknown field ${key}`);
    if (typeof row.turn !== 'string' || typeof row.conversation !== 'string') bad('conversation and turn are required');
    if (seen.has(row.turn)) bad(`turn ${row.turn} appears twice`); seen.add(row.turn);
    for (const key of ['available', 'selected', 'excluded']) if (!Array.isArray(row[key])) { bad(`${key} is a list`); return; }
    const available = new Set(row.available.map((x) => x.id)); const selected = new Set(row.selected.map((x) => x.id));
    for (const x of row.available) if (typeof x.id !== 'string' || !KINDS.includes(x.kind)) bad('available: { id, kind }');
    for (const x of row.selected) {
      if (!Array.isArray(x.paths) || x.paths.length === 0 || x.paths.some((p) => !PATHS.includes(p))) bad(`selected ${x.id}: paths of ${PATHS.join(' | ')}`);
      if (!['about_this_person', 'in_play'].includes(x.container)) bad(`selected ${x.id}: container`);
      if (typeof x.digest !== 'string' || !(x.bytes > 0)) bad(`selected ${x.id}: digest and bytes`);
      if (!available.has(x.id)) bad(`selected ${x.id}: was not available (a fenced or unknown item reached the request)`);
      if ('statement' in x || 'content' in x) bad(`selected ${x.id}: the trace carries no content`);
    }
    for (const x of row.excluded) { if (!REASONS.includes(x.reason)) bad(`excluded ${x.id}: reason of ${REASONS.join(' | ')}`); if (selected.has(x.id)) bad(`excluded ${x.id}: is also selected`); }
    const accounted = new Set([...selected, ...row.excluded.map((x) => x.id)]);
    for (const id of available) if (!accounted.has(id)) bad(`available ${id}: neither selected nor excluded with a reason`);
  });
  return problems;
}

/** gold item id -> the stored rows the judge found to carry it. */
export function rowsOfGold(judgements) {
  const map = new Map();
  for (const r of judgements?.records ?? []) if (r.type === 'MATCH' && r.verdict === 'SAME_MEANING' && String(r.target).startsWith('R:')) map.set(r.gold, [...(map.get(r.gold) ?? []), String(r.target).slice(2)]);
  return map;
}
const sameMeaning = (judgements) => (judgements?.records ?? []).filter((r) => r.type === 'RESTATES' && r.verdict === 'RESTATES').map((r) => [r.a, r.b]);

/** Per turn: the plan's fields, derived where they follow from two consecutive rows. */
export function analyse(rows, { gold = null, judgements = null, cachedOf = new Map(), inputOf = new Map() } = {}) {
  const matched = rowsOfGold(judgements); const restated = sameMeaning(judgements); const probes = new Map((gold?.probes ?? []).map((p) => [p.turn, p.needs]));
  let before = null;
  return rows.map((row) => {
    const previous = before && before.conversation === row.conversation ? new Map(before.selected.map((x) => [x.id, x])) : null;
    before = row;
    const ids = row.selected.map((x) => x.id); const distinct = new Set(ids);
    const reused = row.selected.filter((x) => previous?.get(x.id)?.digest === x.digest);
    const updated = row.selected.filter((x) => previous?.has(x.id) && previous.get(x.id).digest !== x.digest);
    const fresh = row.selected.filter((x) => !previous?.has(x.id));
    const sent = (xs) => xs.reduce((n, x) => n + x.bytes, 0);
    const available = new Set(row.available.map((x) => x.id));
    const needs = probes.get(row.turn) ?? [];
    const missed = []; const unformed = [];
    for (const g of needs) { const carriers = matched.get(g) ?? []; if (judgements === null) continue; if (carriers.some((id) => distinct.has(id))) continue; (carriers.some((id) => available.has(id)) ? missed : unformed).push(g); }
    const duplicated = [...ids.filter((id, i) => ids.indexOf(id) !== i), ...restated.filter(([a, b]) => distinct.has(a) && distinct.has(b)).map(([a, b]) => `${a}+${b}`)];
    const count = (xs, of) => Object.fromEntries(Object.entries(xs.reduce((o, x) => { for (const k of of(x)) o[k] = (o[k] ?? 0) + 1; return o; }, {})).sort());
    const left = previous ? [...previous.keys()].filter((id) => !distinct.has(id)) : [];
    return {
      conversation: row.conversation, turn: row.turn, surface: row.surface ?? null,
      available: row.available.length, selected: row.selected.length, paths: count(row.selected, (x) => x.paths), excluded: count(row.excluded, (x) => [x.reason]),
      found: (row.found ?? []).length, standing: row.selected.filter((x) => x.container === 'about_this_person').length, turnSelected: row.selected.filter((x) => x.container === 'in_play').length,
      reused: reused.length, updated: updated.length, new: fresh.length, left: left.length,
      needed: needs.length, missed, notFormed: unformed, duplicated,
      bytes: sent(row.selected), repeatedBytes: sent(reused), requestBytes: row.requestBytes ?? null,
      inputTokens: inputOf.get(row.turn) ?? null, cachedTokens: cachedOf.get(row.turn) ?? null, firstOfConversation: previous === null,
    };
  });
}

/** The reuse summary of S5-R1: over consecutive turns of one conversation, what stayed, what changed, what was sent again. */
export function reuseSummary(turns) {
  const later = turns.filter((t) => !t.firstOfConversation); const sum = (key) => later.reduce((n, t) => n + t[key], 0);
  const share = (a, b) => (b > 0 ? Number(((100 * a) / b).toFixed(1)) : null);
  return { turnsAfterTheFirst: later.length, selected: sum('selected'), reused: sum('reused'), updated: sum('updated'), new: sum('new'), left: sum('left'),
    reusedShare: share(sum('reused'), sum('selected')), knowledgeBytes: sum('bytes'), repeatedKnowledgeBytes: sum('repeatedBytes'), repeatedShare: share(sum('repeatedBytes'), sum('bytes')) };
}
/** Retrieval noise on the probe turns, for standing and turn-selected knowledge apart. DIAGNOSTIC: neither half is a target. */
export function noiseSplit(rows, judgements, scenario) {
  const matched = rowsOfGold(judgements); const out = { standing: { supplied: 0, notNeeded: 0 }, turnSelected: { supplied: 0, notNeeded: 0 } };
  const relevance = new Map((judgements?.records ?? []).filter((r) => r.type === 'RELEVANCE').map((r) => [`${r.probe}|${r.n}`, r.verdict]));
  for (const probe of scenario?.stage4?.gold?.probes ?? []) {
    const row = rows.find((r) => r.turn === probe.turn); if (!row) continue;
    const needed = new Set(probe.needs.flatMap((g) => matched.get(g) ?? []));
    row.selected.forEach((x, i) => {
      const half = x.container === 'about_this_person' ? out.standing : out.turnSelected;
      const relevant = needed.has(x.id) || relevance.get(`${probe.turn}|${i + 1}`) === 'RELEVANT';
      half.supplied += 1; if (!relevant) half.notNeeded += 1;
    });
  }
  for (const half of Object.values(out)) half.share = half.supplied > 0 ? Number(((100 * half.notNeeded) / half.supplied).toFixed(1)) : null;
  return out;
}

const flat = (o) => Object.entries(o).map(([k, v]) => `${k} ${v}`).join(', ') || '—';
export function toMarkdown(name, turns, noise) {
  const r = reuseSummary(turns);
  const lines = [`# Supply trace — ${name}`, '', '## Knowledge, turn by turn', '',
    '| Turn | Available | Supplied (standing / this turn) | By path | Left out | Reused | Updated | New | No longer in play | Needed | Missed | Not formed | Duplicated |', '|---|---:|---|---|---|---:|---:|---:|---:|---:|---|---|---|'];
  for (const t of turns) lines.push(`| ${t.conversation}/${t.turn} | ${t.available} | ${t.selected} (${t.standing} / ${t.turnSelected}) | ${flat(t.paths)} | ${flat(t.excluded)} | ${t.reused} | ${t.updated} | ${t.new} | ${t.left} | ${t.needed || '—'} | ${cell(t.missed.join(', ') || '—')} | ${cell(t.notFormed.join(', ') || '—')} | ${t.duplicated.length || '—'} |`);
  lines.push('', '## Six things, reported apart', '', '| | |', '|---|---|',
    `| Retrieval: items the search found | ${turns.reduce((n, t) => n + t.found, 0)} over ${turns.length} turns |`,
    `| Active context: items in play a turn | ${(turns.reduce((n, t) => n + t.selected, 0) / Math.max(1, turns.length)).toFixed(1)} |`,
    `| Context reuse: supplied items that stayed from the previous turn, unchanged | ${r.reused} of ${r.selected} (${r.reusedShare ?? '—'} %) |`,
    `| Incremental update: changed / new / no longer in play | ${r.updated} / ${r.new} / ${r.left} |`,
    `| Repeated transmission: knowledge bytes sent again | ${r.repeatedKnowledgeBytes} of ${r.knowledgeBytes} (${r.repeatedShare ?? '—'} %) |`,
    '| Provider caching (billing only, not knowledge reuse) | see the last table |', '',
    '## Provider caching (billing only)', '', '| Turn | Request bytes | Input tokens | Tokens the provider did not bill in full |', '|---|---:|---:|---:|');
  for (const t of turns) lines.push(`| ${t.conversation}/${t.turn} | ${t.requestBytes ?? '—'} | ${t.inputTokens ?? '—'} | ${t.cachedTokens ?? '—'} |`);
  if (noise) lines.push('', '## Supplied and not needed, on the probe turns (diagnostic; the target is the whole, not either half)', '', '| | Supplied | Not needed | Share |', '|---|---:|---:|---:|',
    `| Standing picture | ${noise.standing.supplied} | ${noise.standing.notNeeded} | ${noise.standing.share ?? '—'} % |`, `| Selected for the turn | ${noise.turnSelected.supplied} | ${noise.turnSelected.notNeeded} | ${noise.turnSelected.share ?? '—'} % |`);
  return `${lines.join('\n')}\n`;
}

function main(argv) {
  let args; try { args = parseArgs(argv, ['run', 'trace', 'case', 'judgements', 'out', 'json']); } catch (e) { console.error(`NOT RUN: ${e.message}`); return 2; }
  if (typeof args.run !== 'string') { console.error('NOT RUN: --run=<run dir>'); return 2; }
  const dir = resolve(args.run); const file = args.trace ? resolve(args.trace) : join(dir, 'supply-trace.jsonl');
  if (!existsSync(file)) { console.error(`NOT RUN: no trace at ${file}`); return 2; }
  const rows = readJsonl(file); const problems = traceProblems(rows);
  if (problems.length > 0) { for (const p of problems) console.error(p); return 1; }
  const scenario = args.case ? readJson(resolve(args.case)) : null; const judgements = args.judgements ? readJson(resolve(args.judgements)) : null;
  const run = readRun(dir);
  const usage = (key) => new Map([...run.callOf].filter(([, c]) => c.usage).map(([t, c]) => [t, Number(c.usage[key] ?? 0)]));
  const turns = analyse(rows, { gold: scenario?.stage4?.gold ?? null, judgements, cachedOf: usage('cached'), inputOf: usage('input') });
  const noise = judgements && scenario ? noiseSplit(rows, judgements, scenario) : null;
  const markdown = toMarkdown(dir.split(/[\\/]/u).at(-1), turns, noise);
  if (args.out) writeFileSync(resolve(args.out), markdown); else console.log(markdown);
  if (args.json) writeFileSync(resolve(args.json), JSON.stringify({ turns, reuse: reuseSummary(turns), noise }, null, 1));
  return 0;
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) process.exitCode = main(process.argv.slice(2));
