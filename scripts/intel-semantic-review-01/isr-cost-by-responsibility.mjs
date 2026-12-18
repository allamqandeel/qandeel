// INTEL-SEMANTIC-REVIEW-01 - cost, latency and request count PER RESPONSIBILITY (ISR-01 ARC 1 Stage 2 corrective).
//
//   node scripts/intel-semantic-review-01/isr-cost-by-responsibility.mjs <run dir | batch out-root> [...more] [--out=<file.json>]
//
// Reads ONLY the guard-derived `calls.json` each replay writes (one row per provider request: role, usage, USD, ms; no text),
// so it costs nothing and asks no provider. Segmentation is reported APART from the interpretation it feeds - it is a
// separate provider call per half and stays one - and apart from consolidation, the reply and the embeddings:
//
//   SEGMENTATION     CU_SEGMENTATION
//   INTERPRETATION   INTERPRETATION                      (Stage 2 ACTIVE / SHADOW)
//   CONSOLIDATION    CONSOLIDATION                       (consolidation and reconciliation work)
//   LEGACY_JUDGES    FOCUS_RESOLUTION, THREAD_ESTABLISHMENT, THREAD_CONTINUITY   (what the interpretation replaces)
//   REPLY            LUNA_REPLY
//   EMBEDDINGS       QUERY_EMBEDDING, INDEX_EMBEDDING
//   OTHER            every other role, listed by name
//
// Per responsibility: requests, refused, input / cached / output tokens, USD, latency p50 / p95 / max (ms), and per replayed
// turn. A directory holding run directories (a batch --out-root) is summed over every run in it and reported per run too.
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const RESPONSIBILITY = { CU_SEGMENTATION: 'SEGMENTATION', INTERPRETATION: 'INTERPRETATION', CONSOLIDATION: 'CONSOLIDATION', FOCUS_RESOLUTION: 'LEGACY_JUDGES',
  THREAD_ESTABLISHMENT: 'LEGACY_JUDGES', THREAD_CONTINUITY: 'LEGACY_JUDGES', LUNA_REPLY: 'REPLY', QUERY_EMBEDDING: 'EMBEDDINGS', INDEX_EMBEDDING: 'EMBEDDINGS' };
const ORDER = ['SEGMENTATION', 'INTERPRETATION', 'CONSOLIDATION', 'LEGACY_JUDGES', 'REPLY', 'EMBEDDINGS', 'OTHER'];
const args = process.argv.slice(2);
const out = args.find((a) => a.startsWith('--out='))?.slice(6);
const roots = args.filter((a) => !a.startsWith('--')).map((a) => resolve(a));
if (roots.length === 0) { console.error('usage: isr-cost-by-responsibility.mjs <run dir | batch out-root> [...] [--out=<file.json>]'); process.exit(2); }

const runDirs = [];
for (const root of roots) {
  if (existsSync(join(root, 'calls.json'))) { runDirs.push(root); continue; }
  for (const name of readdirSync(root).sort()) { const dir = join(root, name); if (statSync(dir).isDirectory() && existsSync(join(dir, 'calls.json'))) runDirs.push(dir); }
}
if (runDirs.length === 0) { console.error('no calls.json found'); process.exit(2); }

const quantile = (sorted, q) => (sorted.length === 0 ? null : sorted[Math.min(sorted.length - 1, Math.ceil(q * sorted.length) - 1)]);
function summarise(rows, turns) {
  const by = {};
  for (const row of rows) {
    const key = RESPONSIBILITY[row.role] ?? 'OTHER';
    const r = (by[key] ??= { requests: 0, refused: 0, inputTokens: 0, cachedTokens: 0, outputTokens: 0, usd: 0, ms: [], roles: {} });
    r.requests += 1; r.roles[row.role] = (r.roles[row.role] ?? 0) + 1;
    if (row.httpStatus !== 200) r.refused += 1;
    r.usd += Number(row.usd ?? 0);
    r.inputTokens += Number(row.usage?.input ?? row.usage?.promptTokens ?? 0); r.cachedTokens += Number(row.usage?.cached ?? 0); r.outputTokens += Number(row.usage?.output ?? 0);
    if (typeof row.ms === 'number') r.ms.push(row.ms);
  }
  const report = {};
  for (const key of ORDER) {
    const r = by[key]; if (!r) continue;
    const sorted = r.ms.sort((a, b) => a - b);
    report[key] = { requests: r.requests, refused: r.refused, inputTokens: r.inputTokens, cachedTokens: r.cachedTokens, outputTokens: r.outputTokens, usd: Number(r.usd.toFixed(6)),
      latencyMs: { p50: quantile(sorted, 0.5), p95: quantile(sorted, 0.95), max: sorted.at(-1) ?? null },
      perTurn: turns > 0 ? { requests: Number((r.requests / turns).toFixed(2)), usd: Number((r.usd / turns).toFixed(6)) } : null, roles: r.roles };
  }
  return report;
}
const all = []; let allTurns = 0; const runs = [];
for (const dir of runDirs) {
  const rows = JSON.parse(readFileSync(join(dir, 'calls.json'), 'utf8'));
  const summary = existsSync(join(dir, 'summary.json')) ? JSON.parse(readFileSync(join(dir, 'summary.json'), 'utf8')) : {};
  const turns = Number(summary.replayed ?? 0);
  all.push(...rows); allTurns += turns;
  runs.push({ run: dir, caseId: summary.caseId ?? null, mode: summary.mode ?? null, architecture: summary.architecture ?? 'LEGACY', turns, usd: Number(rows.reduce((s, r) => s + Number(r.usd ?? 0), 0).toFixed(6)),
    byResponsibility: summarise(rows, turns) });
}
const report = { report: 'ISR-01 cost by responsibility', generatedAt: new Date().toISOString(), runs: runs.length, turns: allTurns, requests: all.length,
  usd: Number(all.reduce((s, r) => s + Number(r.usd ?? 0), 0).toFixed(6)), byResponsibility: summarise(all, allTurns), perRun: runs };
if (out) writeFileSync(resolve(out), `${JSON.stringify(report, null, 1)}\n`);
const pad = (v, n) => String(v ?? '-').padStart(n);
console.log(`runs ${report.runs}; turns ${report.turns}; requests ${report.requests}; USD ${report.usd}`);
console.log(`${'responsibility'.padEnd(16)}${pad('req', 6)}${pad('in tok', 10)}${pad('out tok', 9)}${pad('USD', 11)}${pad('p50 ms', 8)}${pad('p95 ms', 8)}${pad('req/turn', 9)}`);
for (const [key, r] of Object.entries(report.byResponsibility)) {
  console.log(`${key.padEnd(16)}${pad(r.requests, 6)}${pad(r.inputTokens, 10)}${pad(r.outputTokens, 9)}${pad(r.usd.toFixed(6), 11)}${pad(r.latencyMs.p50, 8)}${pad(r.latencyMs.p95, 8)}${pad(r.perTurn?.requests, 9)}`);
}
