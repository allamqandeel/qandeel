// INTEL-SEMANTIC-REVIEW-01 — operator batch runner: every case of one or more folders, in parallel LANES (operator-only).
// STAGE 6A (0304, 2026-12-24): this checkout has ONE path. What this tool starts or compares that is not on it (the per-message capture,
// consolidation, stewardship, the LEGACY and per-responsibility modes) no longer exists here. Its stored runs stay readable; to run it
// again as it was, check out the tag andeel-recovery-unified-pre-6a1. Today's paid and free runs: stage4/isr-stage4-launch.mjs.
//
//   node scripts/intel-semantic-review-01/isr-batch.mjs --paid --confirm-cap-usd=37.00 --label=<b0-ad> --cases=<dir>[,<dir>]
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
// 5. THE PREFLIGHT RULE (Product Owner, 2026-12-18). --paid sends NOTHING unless spend\lanes\<label>.preflight.json is a
//    PASSING isr-preflight.mjs record of exactly this command (every option, normalised and hashed), at this head, on a
//    clean tree, against this template (schema fingerprint). It is read here before any lane starts, and again by every
//    launch. An unreadable, unknown or repeated option is refused.
// 6. --profile=topic-only | integrated (default), --episode-close=silence [--episode-silence-ms=<n>]: see isr-launch.mjs and
//    README.md. A case already finished under --out-root by ANOTHER architecture or profile is not "kept": the batch refuses.
// 4. A folder under validation\holdout is SEALED: stdout and the batch log carry counts only, never a case id.
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import profileLib from './isr-profile.cjs';
import { inspectDatabase } from './isr-template.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const REPORTS = 'E:\\QANDEEL_REPORTS\\INTEL-SEMANTIC-REVIEW-01';
// An option's name may carry a digit (--stage2). Step A (2026-12-18) lost USD 0.69 to a pattern that read only letters:
// --stage2=active was not recognised, was kept as a stray key, and the batch ran LEGACY. An argument that is not an
// option is now refused before anything is spent.
const say = (l) => console.log(`[isr-01 batch] ${l}`);
const stop = (w) => { console.error(`[isr-01 batch] NOT RUN: ${w}; nothing was sent.`); process.exit(2); };
// --state-root (simulated ONLY): where a simulated run keeps its guard state when it carries a lane cap (the preflight).
const KNOWN_OPTIONS = ['paid', 'simulated', 'confirm-cap-usd', 'label', 'cases', 'lanes', 'lane-cap-usd', 'case-ceiling-usd', 'template', 'out-root', 'only', 'stage2', 'db-port',
  'profile', 'episode-close', 'episode-silence-ms', 'state-root', 'stewardship'];
const read = profileLib.readOptions(process.argv.slice(2), KNOWN_OPTIONS);
if (read.error) stop(read.error);
const args = read.args;
for (const [k, v] of Object.entries(args)) {
  const flag = k === 'paid' || k === 'simulated';
  if (flag && v !== true) stop(`--${k} takes no value`);
  if (!flag && (v === true || v === '')) stop(`--${k}=<value> needs a value`);
}
const paid = args.paid === true; const simulated = args.simulated === true;
if (paid === simulated) stop('exactly one of --paid / --simulated');
for (const k of ['label', 'cases', 'out-root', 'template', 'case-ceiling-usd']) if (!args[k]) stop(`--${k} is required`);
if (!/^[a-z0-9][a-z0-9-]{0,30}$/u.test(args.label)) stop('--label: [a-z0-9-]');
if (args.stage2 !== undefined && args.stage2 !== 'active') stop('--stage2=active is the only Stage 2 option');
if (args.stewardship !== undefined && (args.stewardship !== 'active' || args.stage2 !== 'active')) stop('--stewardship=active needs --stage2=active');
const profile = args.profile ?? 'integrated';
if (!profileLib.profileNames.includes(profile)) stop(`--profile is one of ${profileLib.profileNames.join(' | ')}`);
if (profile === 'topic-only' && args.stage2 !== 'active') stop('--profile=topic-only needs --stage2=active');
if (args['episode-close'] !== undefined && (args['episode-close'] !== 'silence' || args.stage2 !== 'active')) stop('--episode-close=silence needs --stage2=active');
if (args['episode-silence-ms'] !== undefined && (args['episode-close'] === undefined || !/^\d{5,8}$/u.test(args['episode-silence-ms']))) stop('--episode-silence-ms=<60000..86400000> needs --episode-close=silence');
if (args['state-root'] !== undefined && (paid || !args['lane-cap-usd'] || resolve(args['state-root']).toLowerCase().startsWith(join(REPORTS, 'spend', 'lanes').toLowerCase()))) stop('--state-root=<dir outside spend\\lanes> is for --simulated with --lane-cap-usd');
if (simulated && args['lane-cap-usd'] && !args['state-root']) stop('--simulated with --lane-cap-usd needs --state-root');
const command = profileLib.normaliseBatchCommand(args);
const lanes = Number(args.lanes ?? 1);
if (!Number.isInteger(lanes) || lanes < 1 || lanes > 6) stop('--lanes in 1..6');
if (paid && !args['lane-cap-usd']) stop('--lane-cap-usd is required with --paid');
// The launcher reads USD amounts as N.NN; a bare integer would be refused in every lane. Fail once, here.
for (const k of ['lane-cap-usd', 'case-ceiling-usd']) if (args[k] !== undefined && !(simulated && k === 'lane-cap-usd' ? /^\d{1,2}\.\d{1,8}$/u : /^\d{1,2}\.\d{1,4}$/u).test(String(args[k]))) stop(`--${k} must be written as N.NN (e.g. 3.00)`);
const sealed = String(args.cases).split(',').some((d) => /validation[\\/]holdout/iu.test(d)) || /validation[\\/]holdout/iu.test(args['out-root']);

const files = [];
for (const dir of String(args.cases).split(',')) {
  const walk = (p) => { if (statSync(p).isDirectory()) for (const f of readdirSync(p).sort()) walk(join(p, f)); else if (p.endsWith('.json')) files.push(p); };
  walk(dir);
}
const only = args.only ? new Set(String(args.only).split(',')) : null;
const all = files.map((f) => { try { const c = JSON.parse(readFileSync(f, 'utf8')); return c.schema === 'ISR01_CASE_V1' ? { f, id: c.id, turns: c.conversations.reduce((s, cv) => s + cv.turns.length, 0) } : null; } catch { return null; } })
  .filter(Boolean).filter((c) => !only || only.has(c.id));
const outRoot = resolve(args['out-root']);
const recordPath = profileLib.preflightRecordPath(join(REPORTS, 'spend'), args.label);
if (paid) {
  // Before a directory is made, a database cloned or a key read.
  let record = null;
  try { record = JSON.parse(readFileSync(recordPath, 'utf8')); } catch { record = null; }
  const git = (a) => spawnSync('git', ['-C', resolve(HERE, '..', '..'), ...a], { encoding: 'utf8' }).stdout.trim();
  const fingerprint = record ? await inspectDatabase(args.template, command.dbPort).then((x) => x.fingerprint, () => null) : null;
  const admitted = profileLib.admitPaid({ record, command, head: git(['rev-parse', 'HEAD']),
    clean: git(['status', '--porcelain', '--untracked-files=no', '--', 'apps', 'packages', 'database', 'scripts']) === '', templateFingerprint: fingerprint });
  if (!admitted.ok) stop(`PREFLIGHT: ${admitted.why}`);
  say(`preflight ${admitted.commandHash.slice(0, 12)} of ${record.at} admits this command`);
}
mkdirSync(outRoot, { recursive: true });
const done = new Set();
for (const d of readdirSync(outRoot)) {
  const p = join(outRoot, d);
  if (!existsSync(join(p, 'summary.json')) || !existsSync(join(p, 'started.json'))) continue;
  // A finished run is kept ONLY when it is a run of this architecture and profile: another one under the same --out-root
  // would be scored as if it were (results of two architectures or profiles never share a folder).
  const s = JSON.parse(readFileSync(join(p, 'summary.json'), 'utf8'));
  if ((s.architecture ?? 'LEGACY') !== command.architecture || profileLib.profileOfSummary(s) !== command.profile) stop(`--out-root already holds a run of ${s.architecture ?? 'LEGACY'} / ${profileLib.profileOfSummary(s)}; use an --out-root of its own`);
  done.add(JSON.parse(readFileSync(join(p, 'started.json'), 'utf8')).caseId);
}
// Longest first, spread over lanes. With --only the operator's order IS the order: the cases run as written there (a
// priority under a tight cap must not be reordered by length, as it was on 2026-12-18).
const written = args.only ? String(args.only).split(',') : null;
const todo = all.filter((c) => !done.has(c.id)).sort((a, b) => (written ? written.indexOf(a.id) - written.indexOf(b.id) : b.turns - a.turns));
say(`${all.length} case(s), ${all.length - todo.length} already done (kept), ${todo.length} to run in ${lanes} lane(s)${sealed ? ' [sealed]' : ''}`);
const queues = Array.from({ length: lanes }, () => []); const load = Array(lanes).fill(0);
for (const c of todo) { const i = load.indexOf(Math.min(...load)); queues[i].push(c); load[i] += c.turns; }

const results = [];
// What the run itself recorded (ISR-01 Stage 3, 2026-12-20): a lane cap can refuse a request's reservation inside a case
// without failing the launcher (the reply fails, the replay goes on, the launcher exits 0). s3d-dev1 reported three such
// cases as finished. A case is INCOMPLETE when its run recorded a failed turn or a request the guard never sent.
const recordedOutcome = (id, since) => {
  const runs = readdirSync(outRoot).map((d) => join(outRoot, d)).filter((p) => existsSync(join(p, 'started.json')) && existsSync(join(p, 'summary.json'))
    && statSync(join(p, 'started.json')).mtimeMs >= since && JSON.parse(readFileSync(join(p, 'started.json'), 'utf8')).caseId === id);
  if (runs.length !== 1) return { recorded: false, failedTurns: null, unsentRequests: null };
  const summary = JSON.parse(readFileSync(join(runs[0], 'summary.json'), 'utf8'));
  const raw = existsSync(join(runs[0], 'calls.json')) ? JSON.parse(readFileSync(join(runs[0], 'calls.json'), 'utf8')) : [];
  const calls = Array.isArray(raw) ? raw : (raw.calls ?? []);
  return { recorded: true, failedTurns: Number(summary.failedTurns ?? 0), unsentRequests: calls.filter((x) => x.refusedByCeiling || (x.n === null && x.settled !== true)).length };
};
const QUOTA_STOP = join(REPORTS, 'spend', 'PROVIDER_QUOTA_EXHAUSTED.json');
if (paid && existsSync(QUOTA_STOP)) stop('the provider quota stop is set (spend\PROVIDER_QUOTA_EXHAUSTED.json); remove it once the quota is restored');
const runOne = (lane, c) => new Promise((res) => {
  const a = [join(HERE, 'isr-launch.mjs'), paid ? '--paid' : '--simulated', `--case=${c.f}`, `--ceiling-usd=${args['case-ceiling-usd']}`, `--template=${args.template}`, `--out-root=${outRoot}`];
  if (args['db-port']) a.push(`--db-port=${args['db-port']}`);
  if (args.stage2) a.push(`--stage2=${args.stage2}`);
  if (args.stewardship) a.push(`--stewardship=${args.stewardship}`);
  if (profile !== 'integrated') a.push(`--profile=${profile}`);
  for (const k of ['episode-close', 'episode-silence-ms']) if (args[k] !== undefined) a.push(`--${k}=${args[k]}`);
  if (paid) a.push(`--confirm-cap-usd=${args['confirm-cap-usd'] ?? ''}`, `--state-dir=${join(REPORTS, 'spend', 'lanes', `${args.label}-L${lane}`)}`, `--lane-cap-usd=${args['lane-cap-usd']}`, `--preflight=${recordPath}`);
  else if (args['lane-cap-usd']) a.push(`--state-dir=${join(resolve(args['state-root']), `${args.label}-L${lane}`)}`, `--lane-cap-usd=${args['lane-cap-usd']}`);
  const t0 = Date.now(); let tail = '';
  const p = spawn(process.execPath, a, { cwd: resolve(HERE, '..', '..'), stdio: ['ignore', 'pipe', 'pipe'] });
  const take = (b) => { tail = (tail + b.toString()).slice(-4000); };
  p.stdout.on('data', take); p.stderr.on('data', take);
  p.on('close', (code) => {
    const usd = /done: \d+\/\d+ turns, USD ([\d.]+)/u.exec(tail)?.[1];
    const seen = recordedOutcome(c.id, t0 - 1000);
    const capHit = /CEILING|cost-cap|cap of USD .* is reached|would exceed the task cap/u.test(tail) || (seen.unsentRequests ?? 0) > 0;
    const incomplete = code === 0 && (!seen.recorded || seen.failedTurns > 0 || seen.unsentRequests > 0);
    results.push({ lane, id: c.id, code, usd: usd ? Number(usd) : null, minutes: Math.round((Date.now() - t0) / 600) / 100, capHit,
      incomplete, failedTurns: seen.failedTurns, unsentRequests: seen.unsentRequests });
    say(sealed ? `lane ${lane}: a case finished (exit ${code}); ${results.length}/${todo.length}` : `lane ${lane}: ${c.id} exit ${code} USD ${usd ?? '?'}${results.at(-1).incomplete ? ` INCOMPLETE (failed turns ${results.at(-1).failedTurns}, unsent requests ${results.at(-1).unsentRequests})` : ''} (${results.length}/${todo.length})`);
    res(code);
  });
});
await Promise.all(queues.map(async (q, i) => {
  for (const c of q) {
    if (paid && existsSync(QUOTA_STOP)) { say(`lane ${i + 1}: PROVIDER QUOTA EXHAUSTED; the evaluation stops, no further case is started`); break; }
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
const stamp = profileLib.stampOf(profile);
const log = { label: args.label, architecture: command.architecture, profile: stamp.profile, acceptanceGrade: stamp.acceptanceGrade, disabled: stamp.disabled.map((d) => d.path), mode: paid ? 'paid' : 'simulated',
  ...(sealed ? {} : { command }), commandHash: profileLib.commandHash(command), at: new Date().toISOString(), cases: all.length, kept: all.length - todo.length, ran: results.length,
  failed: results.filter((r) => r.code !== 0).length, capHits: results.filter((r) => r.capHit).length,
  incomplete: results.filter((r) => r.incomplete).length, incompleteCases: sealed ? undefined : results.filter((r) => r.incomplete).map((r) => r.id), usd: Math.round(total * 1e6) / 1e6,
  ...(sealed ? {} : { results }) };
writeFileSync(join(outRoot, `batch-${args.label}-${Date.now()}.json`), JSON.stringify(log, null, 1));
say(JSON.stringify({ ...log, results: undefined }));
if (log.incomplete > 0) say(`INCOMPLETE: ${log.incomplete} case(s) recorded failed turns or requests the guard never sent; they are NOT a complete evaluation${sealed ? '' : `: ${log.incompleteCases.join(', ')}`}. Re-run them under a new label and its own preflight.`);
