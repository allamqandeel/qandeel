// INTEL-SEMANTIC-REVIEW-01 — operator batch runner: every case of one or more folders, in parallel LANES (operator-only).
//
//   node scripts/intel-semantic-review-01/isr-batch.mjs --paid --confirm-cap-usd=30.00 --label=<b0-ad> --cases=<dir>[,<dir>]
//        --lanes=<n> --lane-cap-usd=<x> --case-ceiling-usd=<x> --template=<isr_tpl_b0> --out-root=<abs> [--only=<id,id>]
//   node scripts/intel-semantic-review-01/isr-batch.mjs --simulated ... (same, zero cost; no lanes' state)
//   ... --stage2=active   every case runs with the person ACTIVE for INTERPRETATION + CONSOLIDATION + RECONCILIATION and the
//                         consolidation worker ON (isr-launch.mjs --stage2=active). Use an --out-root of its own: a case
//                         already finished under the same --out-root is kept, whatever architecture ran it.
//
// 1. Each lane is one sequential queue with its own spend state under spend\lanes\<label>-L<i>\ and a cap of
//    --lane-cap-usd; the launcher refuses a lane whose cap, with every other paid state, could pass USD 30.00.
// 2. A case whose run already finished under --out-root (summary.json, same case id) is NOT run again: results are kept
//    and reused (annex §5). A failed run is reported, never silently retried.
// 3. When every lane has finished, each lane's state is CLOSED (it then counts at what it settled, and is never resumed).
// 4. A folder under validation\holdout is SEALED: stdout and the batch log carry counts only, never a case id.
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const REPORTS = 'E:\\QANDEEL_REPORTS\\INTEL-SEMANTIC-REVIEW-01';
// An option's name may carry a digit (--stage2). Step A (2026-12-18) lost USD 0.69 to a pattern that read only letters:
// --stage2=active was not recognised, was kept as a stray key, and the batch ran LEGACY. An argument that is not an
// option is now refused before anything is spent.
const args = Object.fromEntries(process.argv.slice(2).map((a) => { const m = /^--([a-z0-9-]+)(?:=(.*))?$/u.exec(a); if (!m) { console.error(`[isr-01 batch] NOT RUN: unreadable argument ${a}`); process.exit(2); } return [m[1], m[2] ?? true]; }));
const KNOWN_OPTIONS = ['paid', 'simulated', 'confirm-cap-usd', 'label', 'cases', 'lanes', 'lane-cap-usd', 'case-ceiling-usd', 'template', 'out-root', 'only', 'stage2', 'db-port'];
for (const k of Object.keys(args)) if (!KNOWN_OPTIONS.includes(k)) { console.error(`[isr-01 batch] NOT RUN: unknown option --${k}`); process.exit(2); }
const say = (l) => console.log(`[isr-01 batch] ${l}`);
const stop = (w) => { console.error(`[isr-01 batch] NOT RUN: ${w}`); process.exit(2); };
const paid = args.paid === true; const simulated = args.simulated === true;
if (paid === simulated) stop('exactly one of --paid / --simulated');
for (const k of ['label', 'cases', 'out-root', 'template', 'case-ceiling-usd']) if (!args[k]) stop(`--${k} is required`);
if (!/^[a-z0-9][a-z0-9-]{0,30}$/u.test(args.label)) stop('--label: [a-z0-9-]');
if (args.stage2 !== undefined && args.stage2 !== 'active') stop('--stage2=active is the only Stage 2 option');
const lanes = Number(args.lanes ?? 1);
if (!Number.isInteger(lanes) || lanes < 1 || lanes > 6) stop('--lanes in 1..6');
if (paid && !args['lane-cap-usd']) stop('--lane-cap-usd is required with --paid');
// The launcher reads USD amounts as N.NN; a bare integer would be refused in every lane. Fail once, here.
for (const k of ['lane-cap-usd', 'case-ceiling-usd']) if (args[k] !== undefined && !/^\d{1,2}\.\d{1,4}$/u.test(String(args[k]))) stop(`--${k} must be written as N.NN (e.g. 3.00)`);
const sealed = String(args.cases).split(',').some((d) => /validation[\\/]holdout/iu.test(d)) || /validation[\\/]holdout/iu.test(args['out-root']);

const files = [];
for (const dir of String(args.cases).split(',')) {
  const walk = (p) => { if (statSync(p).isDirectory()) for (const f of readdirSync(p).sort()) walk(join(p, f)); else if (p.endsWith('.json')) files.push(p); };
  walk(dir);
}
const only = args.only ? new Set(String(args.only).split(',')) : null;
const all = files.map((f) => { try { const c = JSON.parse(readFileSync(f, 'utf8')); return c.schema === 'ISR01_CASE_V1' ? { f, id: c.id, turns: c.conversations.reduce((s, cv) => s + cv.turns.length, 0) } : null; } catch { return null; } })
  .filter(Boolean).filter((c) => !only || only.has(c.id));
const outRoot = resolve(args['out-root']); mkdirSync(outRoot, { recursive: true });
const done = new Set();
for (const d of readdirSync(outRoot)) {
  const p = join(outRoot, d);
  if (existsSync(join(p, 'summary.json')) && existsSync(join(p, 'started.json'))) done.add(JSON.parse(readFileSync(join(p, 'started.json'), 'utf8')).caseId);
}
const todo = all.filter((c) => !done.has(c.id)).sort((a, b) => b.turns - a.turns); // longest first, spread over lanes
say(`${all.length} case(s), ${all.length - todo.length} already done (kept), ${todo.length} to run in ${lanes} lane(s)${sealed ? ' [sealed]' : ''}`);
const queues = Array.from({ length: lanes }, () => []); const load = Array(lanes).fill(0);
for (const c of todo) { const i = load.indexOf(Math.min(...load)); queues[i].push(c); load[i] += c.turns; }

const results = [];
const runOne = (lane, c) => new Promise((res) => {
  const a = [join(HERE, 'isr-launch.mjs'), paid ? '--paid' : '--simulated', `--case=${c.f}`, `--ceiling-usd=${args['case-ceiling-usd']}`, `--template=${args.template}`, `--out-root=${outRoot}`];
  if (args['db-port']) a.push(`--db-port=${args['db-port']}`);
  if (args.stage2) a.push(`--stage2=${args.stage2}`);
  if (paid) a.push(`--confirm-cap-usd=${args['confirm-cap-usd'] ?? ''}`, `--state-dir=${join(REPORTS, 'spend', 'lanes', `${args.label}-L${lane}`)}`, `--lane-cap-usd=${args['lane-cap-usd']}`);
  const t0 = Date.now(); let tail = '';
  const p = spawn(process.execPath, a, { cwd: resolve(HERE, '..', '..'), stdio: ['ignore', 'pipe', 'pipe'] });
  const take = (b) => { tail = (tail + b.toString()).slice(-4000); };
  p.stdout.on('data', take); p.stderr.on('data', take);
  p.on('close', (code) => {
    const usd = /done: \d+\/\d+ turns, USD ([\d.]+)/u.exec(tail)?.[1];
    const capHit = /CEILING|cost-cap|cap of USD .* is reached|would exceed the task cap/u.test(tail);
    results.push({ lane, id: c.id, code, usd: usd ? Number(usd) : null, minutes: Math.round((Date.now() - t0) / 600) / 100, capHit });
    say(sealed ? `lane ${lane}: a case finished (exit ${code}); ${results.length}/${todo.length}` : `lane ${lane}: ${c.id} exit ${code} USD ${usd ?? '?'} (${results.length}/${todo.length})`);
    res(code);
  });
});
await Promise.all(queues.map(async (q, i) => {
  for (const c of q) {
    const code = await runOne(i + 1, c);
    if (code === 2) { say(`lane ${i + 1}: the launcher refused; the lane stops`); break; }
  }
}));

// Close every lane of this label: from now on it counts at what it settled and is never resumed.
if (paid) for (let i = 1; i <= lanes; i += 1) {
  const s = join(REPORTS, 'spend', 'lanes', `${args.label}-L${i}`, 'paid', 'spend-state.json');
  if (!existsSync(s)) continue;
  const state = JSON.parse(readFileSync(s, 'utf8')); state.closed = true; state.closedAt = new Date().toISOString();
  writeFileSync(s, JSON.stringify(state, null, 2));
}
const total = results.reduce((s, r) => s + (r.usd ?? 0), 0);
const log = { label: args.label, architecture: args.stage2 === 'active' ? 'STAGE2_ACTIVE' : 'LEGACY', at: new Date().toISOString(), cases: all.length, kept: all.length - todo.length, ran: results.length,
  failed: results.filter((r) => r.code !== 0).length, capHits: results.filter((r) => r.capHit).length, usd: Math.round(total * 1e6) / 1e6,
  ...(sealed ? {} : { results }) };
writeFileSync(join(outRoot, `batch-${args.label}-${Date.now()}.json`), JSON.stringify(log, null, 1));
say(JSON.stringify({ ...log, results: undefined }));
