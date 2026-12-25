// ANDEEL - Stage 6A: the Stage 4 observer for a run of the unified path (the note and in_play of every reply), with every row that
// EVER entered durable knowledge beside the ones still held. No database, no network, no model.
//   node stage6a-observe.mjs --run=<abs run dir> --case=<abs case.json>
// Writes observed.json (ids, codes, digests; the frozen scorer reads it), observed-content.json (texts, for the judge) and
// observed-ever.json (Stage 6A: every written row, its state, importance and the day of the life it was written). Prints counts only.
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { isAbsolute, join } from 'node:path';
import lines from '../stage5/isr-stage5-lines.cjs';
const { parseItems } = lines;
import { mapCase } from '../isr-stage3-measures.mjs';
import { OBSERVED_SCHEMA } from '../stage4/isr-stage4-measures.mjs';

const arg = (name) => process.argv.slice(2).find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3);
const stop = (why) => { console.error(`[isr-01 stage4 observe] STOP: ${why}`); process.exit(2); };
const RUN = arg('run'); const CASE = arg('case');
if (!RUN || !CASE || !isAbsolute(RUN) || !isAbsolute(CASE) || !existsSync(join(RUN, 'understanding.json')) || !existsSync(CASE)) stop('--run=<abs run dir with understanding.json> --case=<abs scenario.json>');
const json = (file) => JSON.parse(readFileSync(file, 'utf8'));
const scenario = json(CASE);
const summary = json(join(RUN, 'summary.json'));
const understanding = json(join(RUN, 'understanding.json'));
const dump = understanding.stage4;
if (!dump || dump.schema !== 'ISR01_STAGE4_DUMP_V1' || dump.memories?.[0]?.error || dump.readings?.[0]?.error) stop('the run carries no readable Stage 4 state dump');
if (summary.caseId !== scenario.id) stop(`the run replayed ${summary.caseId}, not ${scenario.id}`);

const sha = (text) => createHash('sha256').update(String(text), 'utf8').digest('hex');
const content = { retained: {}, supplied: {} };
/** Memory and Reading rows as the scorer reads them. `seedOf`: row id -> seed id (carriers; empty until seeding exists). */
function retainedOf(state, seedOf = new Map()) {
  const rows = [];
  for (const m of state.memories) {
    rows.push({ id: m.id, kind: 'MEMORY', status: m.status, standing: m.ended === true || m.temporal === 'PAST' ? 'HISTORICAL' : 'CURRENT',
      owner: m.subject === 'SELF' || m.subject === 'OTHER' ? m.subject : null, pending: m.pending_state ?? null, seed: seedOf.get(m.id) ?? null });
    content.retained[m.id] = m.content;
  }
  for (const r of state.readings) {
    rows.push({ id: r.id, kind: 'READING', status: r.status, owner: null, pending: null, seed: seedOf.get(r.id) ?? null });
    content.retained[r.id] = r.statement;
  }
  return rows;
}
const seedOf = new Map(Object.entries(existsSync(join(RUN, 'seeds.json')) ? json(join(RUN, 'seeds.json')).rows ?? {} : {}).map(([seed, row]) => [row.id, seed]));

// The reply request of each probe turn: the memory-context items the reply was given, in order.
const briefs = existsSync(join(RUN, 'briefs.jsonl')) ? readFileSync(join(RUN, 'briefs.jsonl'), 'utf8').split('\n').filter(Boolean).map((line) => JSON.parse(line)) : [];
const byContent = new Map();
for (const m of dump.memories) { const list = byContent.get(m.content) ?? []; list.push(m); byContent.set(m.content, list); }
const unreadable = [];
const trace = new Map((existsSync(join(RUN, 'supply-trace.jsonl')) ? readFileSync(join(RUN, 'supply-trace.jsonl'), 'utf8').split('\n').filter(Boolean).map((line) => JSON.parse(line)) : []).map((row) => [row.turn, row]));
const known = new Set([...dump.memories, ...dump.readings].map((row) => row.id));
/** ENDED is this contract's "historical"; AWAITED its open matter. An item the trace cannot name is never guessed. */
function stage5Probe(probe, brief) {
  const messages = (Array.isArray(brief.input) ? brief.input : []).map((m) => (typeof m.content === 'string' ? m.content : (m.content ?? []).map((c) => c.text ?? '').join('')));
  const text = [String(brief.instructions ?? ''), ...messages].join('\n');
  let items;
  try { items = ['about_this_person', 'in_play'].flatMap((name) => containerItems(text, name)); } catch { items = null; }
  const selected = trace.get(probe.turn)?.selected ?? [];
  if (items === null || items.length !== selected.length) { unreadable.push(probe.turn); return { turn: probe.turn, supplied: [], note: 'STAGE5_CONTEXT_UNREADABLE' }; }
  return { turn: probe.turn, supplied: items.map((item, i) => {
    content.supplied[`${probe.turn}:${i + 1}`] = item.statement;
    return { n: i + 1, retainedId: known.has(selected[i].id) ? selected[i].id : null, standing: item.state === 'ENDED' ? 'HISTORICAL' : null, tier: selected[i].container,
      kind: selected[i].kind, paths: selected[i].paths, ...(item.state === 'AWAITED' ? { awaitingOutcome: true } : {}) };
  }) };
}
// The unified path: a note at the top and an in_play block beside every message; living-supply.jsonl names the row of each handle.
const living = new Map((existsSync(join(RUN, "living-supply.jsonl")) ? readFileSync(join(RUN, "living-supply.jsonl"), "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l)) : []).map((row) => [row.turn, row]));
function livingProbe(probe, brief) {
  const messages = [String(brief.instructions ?? ""), ...(Array.isArray(brief.input) ? brief.input : []).map((m) => (typeof m.content === "string" ? m.content : (m.content ?? []).map((c) => c.text ?? "").join("")))];
  const blocks = messages.flatMap((text) => ["about_this_person", "in_play"].flatMap((name) => { const m = new RegExp("^<" + name + ">\\r?\\n([\\s\\S]*?)\\r?\\n</" + name + ">", "mu").exec(text); return m ? [{ name, items: parseItems(m[1]) }] : []; }));
  if (blocks.some((b) => b.items === null)) { unreadable.push(probe.turn); return { turn: probe.turn, supplied: [], note: "STAGE5_CONTEXT_UNREADABLE" }; }
  const row = new Map((living.get(probe.turn)?.handles ?? []).map((x) => [x.h, x])); let n = 0;
  const lastBlock = blocks.filter((b) => b.name === "in_play").at(-1);
  return { turn: probe.turn, supplied: blocks.flatMap((b) => b.items.map((item) => { n += 1; const at = row.get(item.h); const id = at?.memoryId ?? at?.readingId ?? null;
    content.supplied[probe.turn + ":" + n] = item.statement;
    return { n, retainedId: known.has(id) ? id : null, standing: item.state === "ENDED" ? "HISTORICAL" : null, tier: b.name, kind: b.name === "about_this_person" ? "NOTE" : at?.contextId ? "CONTEXT" : at?.readingId ? "READING" : at?.memoryId ? "MEMORY" : "UNKNOWN",
      paths: [b === lastBlock ? "THIS_MESSAGE_OR_LAST" : "IN_CONVERSATION"], ...(item.state === "AWAITED" ? { awaitingOutcome: true } : {}) }; })) };
}
/** The container's items; it stands on lines of its own, so a mention of its name in the instructions is not one. */
function containerItems(text, name) {
  const found = new RegExp(`^<${name}>\\r?\\n([\\s\\S]*?)\\r?\\n</${name}>`, 'mu').exec(text);
  if (!found) return [];
  try { const value = JSON.parse(found[1]); return Array.isArray(value) ? value : [value]; } catch { return found[1].split(/\r?\n/u).filter((l) => l.trim() !== '').map((l) => JSON.parse(l)); }
}
const probes = (scenario.stage4?.gold?.probes ?? []).map((probe) => {
  const brief = briefs.filter((b) => b.turn === probe.turn).at(-1);
  if (!brief) { unreadable.push(probe.turn); return { turn: probe.turn, supplied: [], note: 'NO_REPLY_REQUEST_RECORDED' }; }
  const text = `${String(brief.instructions ?? '')}\n${typeof brief.input === 'string' ? brief.input : JSON.stringify(brief.input ?? '')}`;
  // Stage 5: the reply is given <about_this_person> and <in_play>, one JSON item a line or one array, every kind of knowledge
  // in the same shape. The run's own supply trace names the stored row of each item, in the same order.
  if (living.size > 0) return livingProbe(probe, brief);
  if (/<(?:about_this_person|in_play)>\s/u.test(text) || trace.has(probe.turn)) return stage5Probe(probe, brief);
  const found = /<user_memory_context>\s*([\s\S]*?)\s*<\/user_memory_context>/u.exec(text);
  let items = [];
  if (found) { try { items = JSON.parse(found[1]); } catch { unreadable.push(probe.turn); return { turn: probe.turn, supplied: [], note: 'MEMORY_CONTEXT_UNREADABLE' }; } }
  return { turn: probe.turn, supplied: items.map((entry, i) => {
    const rows = byContent.get(entry.content) ?? [];
    // One row with this exact text, else the live one of several; otherwise the item is not a known row (a Picture sentence).
    const row = rows.length === 1 ? rows[0] : rows.filter((m) => m.status === 'ACTIVE').length === 1 ? rows.find((m) => m.status === 'ACTIVE') : null;
    content.supplied[`${probe.turn}:${i + 1}`] = entry.content;
    return { n: i + 1, retainedId: row?.id ?? null, standing: entry.standing ?? null, tier: entry.tier ?? null, ...(entry.awaitingOutcome === true ? { awaitingOutcome: true } : {}) };
  }) };
});

const checkpointDir = join(RUN, 'checkpoints');
const checkpoints = existsSync(checkpointDir) ? readdirSync(checkpointDir).filter((f) => /^t\d+\.json$/u.test(f)).map((f) => ({ afterTurn: f.replace(/\.json$/u, ''), retained: retainedOf(json(join(checkpointDir, f)), seedOf) })) : [];
const seedsFile = existsSync(join(RUN, 'seeds.json')) ? json(join(RUN, 'seeds.json')) : null;
// CARRIER INTEGRITY (Q1, PO 2026-12-22): what a wrongful change is - a row no longer retained, or its text, owner, ended
// state or open matter changed. Evidence added, a reaffirmation (a Reading ACTIVE -> SUPPORTED), context keys, a profile's
// temporal and membership of a Picture sentence are NOT changes: none of them is in the digest.
const digestOf = (id) => {
  const m = dump.memories.find((row) => row.id === id);
  if (m) return sha(JSON.stringify([m.status, m.content, m.subject, m.ended, m.pending_state]));
  const r = dump.readings.find((row) => row.id === id);
  return r ? sha(JSON.stringify([['ACTIVE', 'SUPPORTED', 'MIXED', 'WEAK', 'REOPENED'].includes(r.status) ? 'RETAINED' : r.status, r.statement])) : null;
};
// TOPIC NON-REGRESSION (Q2): the carrier's ARC 1 topic labels (`expected`, LABELLING_RULES.md) read exactly as isr-score.mjs
// reads them (mapCase): which gold topics were found, the duplicates, the attribution. Without labels: none, never zero.
const goldTopicsOf = () => {
  if (!Array.isArray(scenario.expected?.topics) || !existsSync(join(RUN, 'turns.json'))) return null;
  const { e, units, mapOf } = mapCase(scenario, understanding, json(join(RUN, 'turns.json')));
  const found = new Map(); for (const [thread, ref] of mapOf) if (ref) found.set(ref, [...(found.get(ref) ?? []), thread]);
  const scored = units.filter((x) => x.labelled && x.thread !== undefined);
  return { mustExist: e.topics.filter((t) => t.mustExist).map((t) => t.ref).sort(),
    discovered: e.topics.filter((t) => t.mustExist && found.has(t.ref)).map((t) => t.ref).sort(),
    duplicates: [...found.values()].reduce((n, threads) => n + Math.max(0, threads.length - 1), 0),
    falseTopics: [...mapOf.values()].filter((ref) => ref === null).length,
    attribution: { units: scored.length, correct: scored.filter((x) => (x.thread ? mapOf.get(x.thread) ?? '__false__' : null) === x.expected).length } };
};
const threads = Array.isArray(understanding.threads) ? understanding.threads : [];
const observed = {
  schema: OBSERVED_SCHEMA, scenarioId: scenario.id, mode: summary.stage4?.mode === 'ACTIVE' ? 'STAGE4_ACTIVE' : 'LEGACY',
  retained: retainedOf(dump, seedOf), checkpoints, probes,
  seeds: seedsFile ? Object.entries(seedsFile.rows ?? {}).map(([seed, row]) => ({ seed, before: row.digest, after: digestOf(row.id) })) : [],
  ...(scenario.stage4?.carrier === true ? { topicOutcomes: { topics: threads.length, namedTopics: threads.filter((t) => t.name_text).length,
    unitsOnATopic: (understanding.unitResults ?? []).filter((u) => u.thread_id).length, relations: (understanding.relations ?? []).filter((r) => !r.error).length },
  goldTopics: goldTopicsOf() } : {}),
};
writeFileSync(join(RUN, 'observed.json'), JSON.stringify(observed, null, 1));
// Stage 6A: every written row, whatever became of it. Its day is read back from its age at the end (all instants moved together).
const lastDay = scenario.conversations.at(-1).day; const endedAt = statSync(join(RUN, 'understanding.json')).mtimeMs;
const dayOf = (at) => Math.max(0, Math.round((lastDay - (endedAt - Date.parse(at)) / 86_400_000) * 100) / 100);
const ever = [...dump.memories.map((m) => ({ id: m.id, kind: 'MEMORY', status: m.status, setAside: m.set_aside === true, ended: m.ended === true, asked: m.asked === true, subject: m.subject,
  importance: m.importance === null || m.importance === undefined ? null : Number(m.importance), temporal: m.temporal, readable: typeof m.content === 'string' && m.content !== '', day: dayOf(m.created_at) })),
...dump.readings.map((r) => ({ id: r.id, kind: 'READING', status: r.status, setAside: false, ended: false, asked: false, subject: 'SELF', importance: null, temporal: null, readable: typeof r.statement === 'string' && r.statement !== '', day: dayOf(r.created_at) }))];
writeFileSync(join(RUN, 'observed-ever.json'), JSON.stringify({ schema: 'ANDEEL_STAGE6A_EVER_V1', scenarioId: scenario.id, lastDay, rows: ever }, null, 1));
writeFileSync(join(RUN, 'observed-content.json'), JSON.stringify(content, null, 1));
const count = (list, key) => list.reduce((m, row) => { const k = key(row); m[k] = (m[k] ?? 0) + 1; return m; }, {});
console.log(JSON.stringify({ scenarioId: scenario.id, mode: observed.mode, retained: count(observed.retained, (r) => `${r.kind}/${r.status}${r.standing ? `/${r.standing}` : ''}`),
  everWritten: ever.length, setAside: ever.filter((x) => x.setAside).length, pendingOpen: observed.retained.filter((r) => r.pending === 'OPEN').length, checkpoints: checkpoints.length, probes: probes.length,
  suppliedPerProbe: probes.map((p) => p.supplied.length), suppliedLinkedToRows: probes.reduce((n, p) => n + p.supplied.filter((s) => s.retainedId).length, 0),
  unreadableProbes: unreadable, seeds: observed.seeds.length }));
