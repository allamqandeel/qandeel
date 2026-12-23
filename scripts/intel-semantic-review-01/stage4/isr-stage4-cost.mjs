// ISR-01 ARC 2 / Stage 4 - WHAT A RUN COST, BY WHAT IT WAS SPENT ON, WITH CACHED AND UNCACHED TOKENS APART
// (PO 2026-12-22: "measure actual cached and uncached tokens"; "formation expenditure separately attributed").
//
//   node scripts/intel-semantic-review-01/stage4/isr-stage4-cost.mjs <run dir | folder of run dirs> [...more] [--out=<file.json>]
//
// Reads ONLY the guard-derived calls.json each replay writes (one row per provider request: role, usage, USD, ms; no text)
// and turns.json (how many turns were answered). It asks no provider and costs nothing. Nothing here is an estimate: every
// number is what the provider's own usage said for the request (cached = the provider's cached input tokens).
//
// The lines:
//   REPLY               LUNA_REPLY                                        (the answer the person reads or hears)
//   FORMATION_TURN      PERSONAL_UNDERSTANDING_CAPTURE, per-turn formation (Stage 4: Memories + Readings from one turn)
//   FORMATION_EPISODE   PERSONAL_UNDERSTANDING_CAPTURE, the episode pass   (Stage 4: the Picture, open matters, re-reading)
//   CAPTURE_LEGACY      PERSONAL_UNDERSTANDING_CAPTURE, neither            (the baseline's capture: what formation replaces)
//   ARC1                segmentation, interpretation, consolidation, stewardship, the legacy judges
//   EMBEDDINGS_QUERY    QUERY_EMBEDDING (one per answered turn is the rule)
//   EMBEDDINGS_INDEX    INDEX_EMBEDDING (a new Memory / Reading made findable by meaning)
//   EMBEDDINGS_TOPIC    STEWARDSHIP_TOPIC_EMBEDDING
// Per line also: reasoning tokens (billed as output, inside it) and request latency p50 / p95 (ms).
//   OTHER               anything else, by name
// Formation is the same model responsibility and the same ledger family as the capture it replaces (no new billing
// line); the replay tags each request TURN / EPISODE from the request's own output format, so it is reported apart here.
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const ARC1 = new Set(['CU_SEGMENTATION', 'INTERPRETATION', 'CONSOLIDATION', 'STEWARDSHIP', 'FOCUS_RESOLUTION', 'THREAD_ESTABLISHMENT', 'THREAD_CONTINUITY']);
const EMBEDDINGS = Object.freeze({ QUERY_EMBEDDING: 'EMBEDDINGS_QUERY', INDEX_EMBEDDING: 'EMBEDDINGS_INDEX', STEWARDSHIP_TOPIC_EMBEDDING: 'EMBEDDINGS_TOPIC' });
const quantile = (xs, q) => { const s = [...xs].sort((a, b) => a - b); return s.length ? s[Math.min(s.length - 1, Math.floor(q * s.length))] : null; };

export function lineOf(call) {
  if (call.role === 'LUNA_REPLY') return 'REPLY';
  if (call.role === 'PERSONAL_UNDERSTANDING_CAPTURE') return call.formation === 'TURN' ? 'FORMATION_TURN' : call.formation === 'EPISODE' ? 'FORMATION_EPISODE' : 'CAPTURE_LEGACY';
  if (ARC1.has(call.role)) return 'ARC1';
  if (call.role in EMBEDDINGS) return EMBEDDINGS[call.role];
  return `OTHER:${call.role ?? 'UNKNOWN'}`;
}

/** One run's table. `turns` = turns answered (no error). Token counts: input INCLUDES cached; uncached = input - cached. */
export function costOf(calls, turns) {
  const lines = {};
  for (const call of calls) {
    const key = lineOf(call);
    const row = (lines[key] ??= { requests: 0, refused: 0, input: 0, cached: 0, uncached: 0, cacheWrite: 0, output: 0, reasoning: 0, usd: 0, ms: [] });
    row.reasoning += Number(call.usage?.reasoning ?? 0);
    if (Number.isFinite(call.ms)) row.ms.push(call.ms);
    row.requests += 1;
    if (call.httpStatus !== 200) row.refused += 1;
    const u = call.usage ?? {};
    const input = Number(u.input ?? u.promptTokens ?? 0); const cached = Number(u.cached ?? 0);
    row.input += input; row.cached += cached; row.uncached += input - cached; row.cacheWrite += Number(u.cacheWrite ?? 0); row.output += Number(u.output ?? 0);
    row.usd += Number(call.usd ?? 0);
  }
  for (const row of Object.values(lines)) {
    row.msP50 = quantile(row.ms, 0.5); row.msP95 = quantile(row.ms, 0.95); delete row.ms;
    row.usd = Number(row.usd.toFixed(6));
    row.cachedShare = row.input > 0 ? Number((row.cached / row.input).toFixed(4)) : null;
    row.usdPerTurn = turns > 0 ? Number((row.usd / turns).toFixed(6)) : null;
  }
  const usd = Number(Object.values(lines).reduce((s, r) => s + r.usd, 0).toFixed(6));
  const formation = Number(((lines.FORMATION_TURN?.usd ?? 0) + (lines.FORMATION_EPISODE?.usd ?? 0)).toFixed(6));
  const queryEmbeddings = calls.filter((c) => c.role === 'QUERY_EMBEDDING').length;
  return { turns, usd, usdPerTurn: turns > 0 ? Number((usd / turns).toFixed(6)) : null, formationUsd: formation, captureLegacyUsd: lines.CAPTURE_LEGACY?.usd ?? 0,
    queryEmbeddings, queryEmbeddingsPerTurn: turns > 0 ? Number((queryEmbeddings / turns).toFixed(3)) : null, lines };
}

function runDirs(path) {
  if (existsSync(join(path, 'calls.json'))) return [path];
  return readdirSync(path).map((n) => join(path, n)).filter((p) => statSync(p).isDirectory() && existsSync(join(p, 'calls.json'))).sort();
}

function main() {
  const args = process.argv.slice(2);
  const out = args.find((a) => a.startsWith('--out='))?.slice(6);
  const paths = args.filter((a) => !a.startsWith('--'));
  if (paths.length === 0 || args.some((a) => a.startsWith('--') && !a.startsWith('--out='))) { console.error('usage: isr-stage4-cost.mjs <run dir | folder of run dirs> [...] [--out=<file.json>]'); process.exit(2); }
  const runs = [];
  for (const path of paths.map((p) => resolve(p))) for (const dir of runDirs(path)) {
    const calls = JSON.parse(readFileSync(join(dir, 'calls.json'), 'utf8'));
    const turns = existsSync(join(dir, 'turns.json')) ? JSON.parse(readFileSync(join(dir, 'turns.json'), 'utf8')).filter((t) => !t.error).length : 0;
    const summary = existsSync(join(dir, 'summary.json')) ? JSON.parse(readFileSync(join(dir, 'summary.json'), 'utf8')) : {};
    runs.push({ run: dir, case: summary.caseId ?? null, mode: summary.mode ?? null, ...costOf(calls, turns), calls });
  }
  const all = costOf(runs.flatMap((r) => r.calls), runs.reduce((s, r) => s + r.turns, 0));
  const report = { schema: 'ISR01_STAGE4_COST_V1', runs: runs.map(({ calls, ...r }) => r), total: all };
  if (out) writeFileSync(resolve(out), JSON.stringify(report, null, 1));
  const show = (label, r) => {
    console.log(`${label}: ${r.turns} turn(s), USD ${r.usd} (${r.usdPerTurn} per turn); formation USD ${r.formationUsd}; legacy capture USD ${r.captureLegacyUsd}; query embeddings per turn ${r.queryEmbeddingsPerTurn}`);
    for (const [name, l] of Object.entries(r.lines).sort()) console.log(`  ${name.padEnd(18)} req ${String(l.requests).padStart(4)}  in ${String(l.input).padStart(8)}  cached ${String(l.cached).padStart(8)} (${l.cachedShare ?? '-'})  uncached ${String(l.uncached).padStart(8)}  out ${String(l.output).padStart(7)}  USD ${l.usd}`);
  };
  for (const r of report.runs) show(`${r.case ?? r.run} [${r.mode ?? '?'}]`, r);
  if (report.runs.length > 1) show('TOTAL', report.total);
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/u, '$1'))) main();
