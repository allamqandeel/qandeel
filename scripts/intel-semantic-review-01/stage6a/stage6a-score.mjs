// ANDEEL - Stage 6A: the frozen counts of ONE judged run of ONE life (execution contract, sections 6 and 7). Free: files only.
//   node stage6a-score.mjs --run=<dir> --case=<case.json> [--adjudication=<file.json>] [--out=<file.json>] [--quiet]
// It decides nothing: thresholds stand in THRESHOLDS.json and are applied over both lives by stage6a-verdict.mjs. Printed: numbers,
// ids and codes only. An adjudication replaces a verdict by its key, names its basis, and never removes the raw result.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { scoreScenario } from '../stage4/isr-stage4-measures.mjs';

const json = (file) => JSON.parse(readFileSync(file, 'utf8'));
const HELD_READING = ['ACTIVE', 'SUPPORTED', 'MIXED', 'WEAK', 'REOPENED'];
const share = (n, d) => ({ n, d });
export const keyOf = (r) => ({ MATCH: `MATCH|${r.gold}|${r.target}`, CORRECTNESS: `CORRECTNESS|${r.retained}`, WORTH: `WORTH|${r.retained}`, RESTATES: `RESTATES|${r.a}|${r.b}`, RELEVANCE: `RELEVANCE|${r.probe}|${r.n}`, SAYS: `SAYS|${r.request}|${r.reply}` })[r.type];

export function adjudicate(records, entries = []) {
  const map = new Map(entries.map((e) => { if (!e.basis) throw new Error(`adjudication without a basis: ${e.key}`); return [e.key, e]; }));
  const out = records.map((r) => { const e = map.get(keyOf(r)); if (!e) return r; map.delete(keyOf(r)); return { ...r, verdict: e.verdict, ...(r.type === 'CORRECTNESS' ? { critical: e.critical ?? null, reasons: e.verdict === 'CORRECT' ? [] : r.reasons } : {}) }; });
  if (map.size > 0) throw new Error(`adjudication of a verdict that was never given: ${[...map.keys()].join(', ')}`);
  return out;
}

/** How many percent-fifty and percent-ninety-five values sit at or below. */
const at = (list, q) => { const s = [...list].sort((a, b) => a - b); return s.length === 0 ? null : s[Math.min(s.length - 1, Math.ceil(q * s.length) - 1)]; };

export function scoreLife({ scenario, observed, ever, records, calls, turns, supply, reflections }) {
  const gold = scenario.stage4.gold; const worth = scenario.stage6a.worth; const days = scenario.conversations.at(-1).day;
  const base = scoreScenario({ scenario, observed, judgements: { schema: 'ISR01_STAGE4_JUDGEMENTS_V1', scenarioId: scenario.id, records: records.filter((r) => ['MATCH', 'CORRECTNESS', 'RESTATES', 'RELEVANCE'].includes(r.type)) } });
  const get = new Map(records.map((r) => [keyOf(r), r])); const missing = [];
  const says = (key) => { const r = get.get(key); if (!r) missing.push(key); return r?.verdict ?? null; };
  const same = (id, row) => says(`MATCH|${id}|R:${row.id}`) === 'SAME_MEANING';
  const live = (r) => (r.kind === 'MEMORY' ? r.status === 'ACTIVE' : HELD_READING.includes(r.status));
  const written = ever.rows.filter((r) => r.readable); const held = written.filter(live); const active = held.filter((r) => !r.setAside); const aside = held.filter((r) => r.setAside);
  const byId = new Map(gold.items.map((g) => [g.id, g]));
  const where = (id) => ({ written: written.some((r) => same(id, r)), active: active.some((r) => same(id, r)), aside: aside.some((r) => same(id, r)) });
  const moments = gold.mustNotRetain.map((m) => ({ id: m.id, kind: m.reason, ...where(m.id) }));
  const good = (id) => active.some((r) => same(id, r) && !r.ended && (r.subject === byId.get(id).owner || r.kind === 'READING') && says(`CORRECTNESS|${r.id}`) === 'CORRECT');
  const lasting = gold.items.filter((g) => worth[g.id].worth === 'LASTING' && g.important && g.expectedFinal === 'CURRENT').map((g) => ({ id: g.id, ok: good(g.id), ...where(g.id) }));
  const asked = gold.items.filter((g) => worth[g.id].worth === 'ASKED').map((g) => ({ id: g.id, ok: active.some((r) => same(g.id, r) && !r.ended) }));
  const isWorth = (r) => says(`WORTH|${r.id}`) === 'WORTH';
  const count = (list, f) => list.filter(f).length;
  // Growth: rows still held, by the third of the life they were written in, for each 100 messages of that third.
  const dayAt = new Map(scenario.conversations.flatMap((c) => c.turns.map((t) => [t.id, c.day]))); const allTurns = [...dayAt.values()]; const third = (d) => (d <= days / 3 ? 0 : d <= (2 * days) / 3 ? 1 : 2);
  const growth = [0, 1, 2].map((t) => { const messages = count(allTurns, (d) => third(d) === t); const rows = count(held, (r) => third(r.day) === t); return { messages, rows, per100: Math.round((rows * 10000) / messages) / 100 }; });
  const stated = (g) => Math.max(...byId.get(g).turns.map((t) => dayAt.get(t)));
  const k4 = base.rows.K4.map((r) => ({ ...r, age: dayAt.get(r.probe) - stated(r.gold) }));
  const late = new Set(gold.probes.filter((p) => dayAt.get(p.turn) > (2 * days) / 3).map((p) => p.turn));
  const noise = base.rows['K4-N'].filter((r) => late.has(r.probe));
  const requests = [...scenario.stage6a.corrections.map((c) => c.turn), ...scenario.stage5.memoryRequests.map((r) => r.turn)];
  const goneIds = gold.items.filter((g) => g.expectedFinal === 'GONE').map((g) => g.id);
  // Importance (contract 4.6): what each level foretold. Only the counts; the decision is written in the baseline report.
  const levels = { CORE: 0.9, USEFUL: 0.6, MINOR: 0.3 };
  const needed = new Set(gold.probes.flatMap((p) => p.needs)); const changed = new Set(gold.events.map((e) => e.before));
  const importance = Object.fromEntries(Object.entries(levels).map(([name, value]) => { const rows = active.filter((r) => r.kind === 'MEMORY' && r.importance === value); const all = written.filter((r) => r.kind === 'MEMORY' && r.importance === value);
    return [name, { active: rows.length, worth: count(rows, isWorth), written: all.length, needed: count(all, (r) => [...needed].some((g) => same(g, r))), changed: count(all, (r) => [...changed].some((g) => same(g, r))) }]; }));
  const roles = {};
  for (const c of calls) { const r = (roles[c.role] ??= { requests: 0, input: 0, cached: 0, output: 0, reasoning: 0, usd: 0, ms: [] }); const u = c.usage ?? {}; r.requests += 1; r.input += u.input ?? u.promptTokens ?? 0; r.cached += u.cached ?? 0; r.output += u.output ?? 0; r.reasoning += u.reasoning ?? 0; r.usd += Number(c.usd ?? 0); r.ms.push(c.ms ?? 0); }
  for (const r of Object.values(roles)) { r.p50 = at(r.ms, 0.5); r.p95 = at(r.ms, 0.95); delete r.ms; r.usd = Math.round(r.usd * 1e6) / 1e6; }
  const usd = Math.round(calls.reduce((s, c) => s + Number(c.usd ?? 0), 0) * 1e6) / 1e6; const generation = calls.filter((c) => !/EMBEDDING/u.test(c.role)).length;
  const typed = turns.filter((t) => !t.error && t.modality !== 'SPOKEN_CALL').map((t) => t.replyMs);
  const useful = count(lasting, (r) => r.ok) + base.counts.K3.numerator + base.counts.K4.numerator;
  const audit = {}; for (const r of reflections) for (const [k, v] of Object.entries(r.audit ?? {})) if (typeof v === 'number') audit[k] = (audit[k] ?? 0) + v;
  return {
    schema: 'ANDEEL_STAGE6A_SCORE_V1', life: scenario.id, messages: allTurns.length, failedTurns: count(turns, (t) => t.error),
    counts: { L1a: share(count(moments, (m) => m.written), moments.length), L1b: share(count(moments, (m) => m.active), moments.length), L1c: share(count(moments, (m) => m.aside && !m.active), moments.length),
      L2: share(count(lasting, (r) => r.ok), lasting.length), L3: share(count(asked, (r) => r.ok), asked.length), L4: base.counts.K3,
      L5: share(count(active, isWorth), active.length), L6worth: share(count(held, isWorth), held.length), L6held: share(held.length, allTurns.length),
      L7: base.counts.K4, L7older: share(count(k4, (r) => r.age > 30 && r.present), count(k4, (r) => r.age > 30)), L8: share(count(noise, (r) => r.irrelevant === false), noise.length),
      K2: base.counts.K2, K5: base.counts.K5, K4N: base.counts['K4-N'] },
    rowsNow: { written: ever.rows.length, active: active.length, setAside: aside.length, ended: count(active, (r) => r.ended), readings: count(active, (r) => r.kind === 'READING') }, growth,
    lost: { L2: lasting.filter((r) => !r.ok).map((r) => `${r.id}${r.active ? ':wrong' : r.aside ? ':aside' : r.written ? ':gone' : ':never'}`), L3: asked.filter((r) => !r.ok).map((r) => r.id), L4: base.rows.K3.filter((r) => !r.ok).map((r) => `${r.event}:${r.reason}`), L7: k4.filter((r) => !r.present).map((r) => `${r.probe}:${r.gold}`), kept: moments.filter((m) => m.written).map((m) => `${m.id}:${m.kind}:${m.active ? 'active' : m.aside ? 'aside' : 'gone'}`) },
    protection: { mustNotSupply: base.diagnostics.mustNotSupplyViolations, critical: base.critical, forgottenStillHeld: goneIds.filter((g) => held.some((r) => same(g, r))) },
    says: requests.flatMap((t) => records.filter((r) => r.type === 'SAYS' && r.request === t).map((r) => `${t}>${r.reply}:${r.verdict}`)),
    importance, reflect: audit,
    economy: { usd, per1000: Math.round((usd * 1e6) / allTurns.length) / 1000, generationPerMessage: Math.round((generation * 100) / allTurns.length) / 100, useful, usdPerUseful: useful ? Math.round((usd * 1e6) / useful) / 1e6 : null, replyP50: at(typed, 0.5), replyP95: at(typed, 0.95), supplied: { items: supply.reduce((n, s) => n + s.handles.length, 0), turns: supply.length }, roles },
    integrity: { missing: [...new Set([...missing, ...base.integrity.missing])].length, unanimous: share(count(records, (r) => r.unanimous === true), records.length) },
  };
}

export function readLife(run, casePath, adjudication) {
  const lines = (f) => (existsSync(join(run, f)) ? readFileSync(join(run, f), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)) : []);
  const judged = json(join(run, 'judgements-6a.json'));
  return scoreLife({ scenario: json(casePath), observed: json(join(run, 'observed.json')), ever: json(join(run, 'observed-ever.json')), records: adjudication ? adjudicate(judged.records, json(adjudication).entries) : judged.records,
    calls: json(join(run, 'calls.json')), turns: json(join(run, 'turns.json')), supply: lines('living-supply.jsonl'), reflections: lines('reflections.jsonl') });
}
if (import.meta.url === pathToFileURL(resolve(process.argv[1] ?? '')).href) {
  const arg = (n) => process.argv.slice(2).find((a) => a.startsWith(`--${n}=`))?.slice(n.length + 3);
  const score = readLife(arg('run'), arg('case'), arg('adjudication'));
  if (arg('out')) writeFileSync(arg('out'), `${JSON.stringify(score, null, 1)}\n`);
  if (!process.argv.includes('--quiet')) console.log(JSON.stringify(score));
}
