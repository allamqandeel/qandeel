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
//   STEWARDSHIP      STEWARDSHIP                         (Stage 3: reported apart from consolidation, PO 2026-12-20; the product
//                                                         ledger files it under the CONSOLIDATION family, the request names its role)
//   LEGACY_JUDGES    FOCUS_RESOLUTION, THREAD_ESTABLISHMENT, THREAD_CONTINUITY   (what the interpretation replaces)
//   REPLY            LUNA_REPLY
//   TOPIC_EMBEDDINGS STEWARDSHIP_TOPIC_EMBEDDING         (F-2, 0284: stewardship's topic vectors, apart from every other embedding;
//                                                         the product ledger files them under READING_RETRIEVAL_EMBEDDING)
//   EMBEDDINGS       QUERY_EMBEDDING, INDEX_EMBEDDING
//   OTHER            every other role, listed by name
//
// PROFILES (isr-profile.cjs): every run is listed with its evaluation profile, and the report is stamped with the profiles,
// what was disabled and the limitations. Runs of different profiles are NOT summed into one table (a topic-only table has no
// OTHER row and is not the cost of the product): the script refuses unless --allow-mixed-profiles is given, and then the
// common table is marked not comparable. Arguments are read strictly.
//
// Per responsibility: requests, refused, input / cached / output tokens, USD, latency p50 / p95 / max (ms), and per replayed
// turn. A directory holding run directories (a batch --out-root) is summed over every run in it and reported per run too.
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import profileLib from './isr-profile.cjs';

const RESPONSIBILITY = { CU_SEGMENTATION: 'SEGMENTATION', INTERPRETATION: 'INTERPRETATION', CONSOLIDATION: 'CONSOLIDATION', STEWARDSHIP: 'STEWARDSHIP', FOCUS_RESOLUTION: 'LEGACY_JUDGES',
  THREAD_ESTABLISHMENT: 'LEGACY_JUDGES', THREAD_CONTINUITY: 'LEGACY_JUDGES', LUNA_REPLY: 'REPLY', QUERY_EMBEDDING: 'EMBEDDINGS', INDEX_EMBEDDING: 'EMBEDDINGS',
  STEWARDSHIP_TOPIC_EMBEDDING: 'TOPIC_EMBEDDINGS', PERSONAL_UNDERSTANDING_CAPTURE: 'REFLECT', INITIATIVE: 'INITIATIVE' };
const ORDER = ['SEGMENTATION', 'INTERPRETATION', 'CONSOLIDATION', 'STEWARDSHIP', 'TOPIC_EMBEDDINGS', 'LEGACY_JUDGES', 'REPLY', 'EMBEDDINGS', 'REFLECT', 'INITIATIVE', 'OTHER'];
const args = process.argv.slice(2);
const bad = args.find((a) => a.startsWith('--') && !/^--out=.+$/su.test(a) && a !== '--allow-mixed-profiles');
if (bad) { console.error(`NOT RUN: unknown or unreadable option ${bad}`); process.exit(2); }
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
  runs.push({ run: dir, caseId: summary.caseId ?? null, mode: summary.mode ?? null, architecture: summary.architecture ?? 'LEGACY', profile: profileLib.profileOfSummary(summary), turns, usd: Number(rows.reduce((s, r) => s + Number(r.usd ?? 0), 0).toFixed(6)),
    byResponsibility: summarise(rows, turns) });
}
const profiles = [...new Set(runs.map((r) => r.profile))].sort();
if (profiles.length > 1 && !args.includes('--allow-mixed-profiles')) { console.error(`NOT RUN: the runs are of different evaluation profiles (${profiles.join(', ')}); their costs are not summed in one table. Pass the runs of one profile, or --allow-mixed-profiles.`); process.exit(2); }
// A Stage 3 tool run (stewardship-only, call-live) carries its tool profile; a replay keeps the strict replay profiles.
const stamps = profiles.map((p) => { const t = profileLib.TOOL_PROFILES[p]; return t ? { disabled: [], ...t } : profileLib.stampOf(p); });
const report = { report: 'ISR-01 cost by responsibility', generatedAt: new Date().toISOString(),
  profile: profiles.length === 1 ? profiles[0] : 'MIXED', profiles, ...(profiles.length > 1 ? { comparable: false } : {}), acceptanceGrade: stamps.every((p) => p.acceptanceGrade),
  disabled: stamps.flatMap((p) => p.disabled.map((d) => ({ profile: p.profile, path: d.path, roles: d.roles, switch: d.switch }))), limitations: stamps.flatMap((p) => p.limitations),
  runs: runs.length, turns: allTurns, requests: all.length,
  usd: Number(all.reduce((s, r) => s + Number(r.usd ?? 0), 0).toFixed(6)), byResponsibility: summarise(all, allTurns), perRun: runs };
if (out) writeFileSync(resolve(out), `${JSON.stringify(report, null, 1)}\n`);
const pad = (v, n) => String(v ?? '-').padStart(n);
console.log(`profile ${report.profile}${report.acceptanceGrade ? '' : ' - NOT an integrated acceptance; disabled: ' + report.disabled.map((d) => d.path).join(', ')}`);
console.log(`runs ${report.runs}; turns ${report.turns}; requests ${report.requests}; USD ${report.usd}`);
console.log(`${'responsibility'.padEnd(16)}${pad('req', 6)}${pad('in tok', 10)}${pad('out tok', 9)}${pad('USD', 11)}${pad('p50 ms', 8)}${pad('p95 ms', 8)}${pad('req/turn', 9)}`);
for (const [key, r] of Object.entries(report.byResponsibility)) {
  console.log(`${key.padEnd(16)}${pad(r.requests, 6)}${pad(r.inputTokens, 10)}${pad(r.outputTokens, 9)}${pad(r.usd.toFixed(6), 11)}${pad(r.latencyMs.p50, 8)}${pad(r.latencyMs.p95, 8)}${pad(r.perTurn?.requests, 9)}`);
}
