// INTEL-SEMANTIC-REVIEW-01 (ISR-01) ARC 1 Stage 3 (WP3.5) - THE LIVE-CALL LAUNCHER: one call of ISR01_CALL_SEGMENTS_V1 through
// the live call path with the call's understanding on the REAL Model Router bindings (isr-call-harness.ts --stage3=live
// --composition=real), under isr-guard.cjs. Operator-only; never a CI step; never imported by production code.
//
//   node scripts/intel-semantic-review-01/isr-call-live.mjs --simulated --label=<l> --segments=<abs segments.json> --template=<isr_* db>
//        --out-root=<abs under the reports folder> [--db-port=55640] [--lane-cap-usd=<x> --state-dir=<abs>] [--ceiling-usd=0.50]
//   node scripts/intel-semantic-review-01/isr-call-live.mjs --paid --confirm-cap-usd=30.00 --preflight=<abs record> --label=<l>
//        --segments=<abs> --template=<isr_* db> --out-root=<abs> --lane-cap-usd=<x> --state-dir=<abs spend\lanes\<label>-L1>
//        --ceiling-usd=<x> [--db-port=55640]
//
// THE FLOW: 1. the segments are read (never under validation\holdout) and hashed; 2. the template is cloned
// (CREATE DATABASE <clone> TEMPLATE <template>; the clone's name is new: ${ISR_CLONE_PREFIX:-isr_cl}{s|p}<stamp>_<hex>);
// 3. the harness runs on the clone under the guard (simulated: + the stand-in transport), with the lane cap and the per-run
// ceiling armed; 4. the clone is dropped (only the clone this run created). Output (content-free: ids, codes, counts, numbers):
// <out-root>\<stamp>-call\report.json (the harness's report: A1-L1 .. A1-L3, A1-K2, stamped composition REAL_MODELS and the
// mode), summary.json (roles, USD, the guard, the composition), calls.json (every provider request with its ROLE, for
// isr-cost-by-responsibility.mjs), launch.json.
//
// THE PREFLIGHT RULE holds as for isr-batch.mjs and isr-w-dryrun.mjs: --paid refuses, BEFORE the key is read, unless the record
// spend\lanes\<label>.call-live-preflight.json (isr-preflight.mjs --tool=call-live) passes for this exact command (segments by
// path AND content hash), head, clean tree and template (name and schema fingerprint).
import { spawnSync } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { homedir } from 'node:os';
import { dirname, isAbsolute, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import profileLib from './isr-profile.cjs';
import { inspectDatabase } from './isr-template.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = resolve(HERE, '..', '..');
const REPORTS = 'E:\\QANDEEL_REPORTS\\INTEL-SEMANTIC-REVIEW-01';
const SPEND_ROOT = join(REPORTS, 'spend');
const CAP_USD = profileLib.TOTAL_CAP_USD;
const KEY_FILE = join(homedir(), '.qandeel', 'openai-api-key.txt');
const say = (l) => console.log(`[isr-01 call-live] ${l}`);
const refuse = (w) => { console.error(`[isr-01 call-live] NOT RUN: ${w}; nothing was sent.`); process.exit(2); };

const FLAGS = ['simulated', 'paid'];
const VALUED = ['label', 'segments', 'template', 'out-root', 'db-port', 'lane-cap-usd', 'state-dir', 'ceiling-usd', 'confirm-cap-usd', 'preflight'];
const read = profileLib.readOptions(process.argv.slice(2), [...FLAGS, ...VALUED]);
if (read.error) refuse(read.error);
const args = read.args;
for (const [k, v] of Object.entries(args)) if (FLAGS.includes(k) ? v !== true : (v === true || v === '')) refuse(`--${k}: ${FLAGS.includes(k) ? 'takes no value' : 'needs a value'}`);
const modes = ['simulated', 'paid'].filter((m) => args[m] === true);
if (modes.length !== 1) refuse('one of --simulated | --paid');
const mode = modes[0];
if (!/^[a-z0-9][a-z0-9-]{0,30}$/u.test(args.label ?? '')) refuse('--label: [a-z0-9-]');
for (const k of ['segments', 'out-root']) if (!args[k] || !isAbsolute(args[k])) refuse(`--${k}=<absolute path> is required`);
if ([args.segments, args['out-root'], args['state-dir'] ?? ''].some(profileLib.isHoldoutPath)) refuse('nothing under validation\\holdout is opened by this tool');
if (!resolve(args['out-root']).toLowerCase().startsWith(REPORTS.toLowerCase())) refuse('--out-root must be under the ISR-01 reports folder');
if (!/^isr_[a-z0-9_]{1,50}$/u.test(args.template ?? '')) refuse('--template=<an isr_* template database>');
const dbPort = args['db-port'] ?? '55640';
if (!['55630', '55640'].includes(dbPort)) refuse('--db-port is 55630 or 55640');
const ceiling = args['ceiling-usd'] ?? (mode === 'simulated' ? '0.50' : undefined);
if (!ceiling || !/^\d{1,2}\.\d{1,4}$/u.test(ceiling) || !(Number(ceiling) > 0 && Number(ceiling) <= CAP_USD)) refuse('--ceiling-usd=<USD> is required');
const laneCap = args['lane-cap-usd'];
if (mode === 'paid' && (laneCap === undefined || !args['state-dir'])) refuse('a paid call runs in a lane (--lane-cap-usd, --state-dir)');
if (laneCap !== undefined && (!args['state-dir'] || !(mode === 'paid' ? /^\d{1,2}\.\d{1,4}$/u : /^\d{1,2}\.\d{1,8}$/u).test(laneCap))) refuse('--lane-cap-usd=<USD> needs its own --state-dir');
if (laneCap !== undefined && mode !== 'paid' && resolve(args['state-dir']).toLowerCase().startsWith(join(SPEND_ROOT, 'lanes').toLowerCase())) refuse('a simulated lane keeps its state outside spend\\lanes');
const prefix = process.env.ISR_CLONE_PREFIX ?? 'isr_cl';
if (!/^isr_[a-z0-9_]{1,12}$/u.test(prefix)) refuse('ISR_CLONE_PREFIX is isr_<a-z0-9_>{1,12}');
if (!existsSync(args.segments)) refuse('--segments does not exist');
const segmentsSha256 = createHash('sha256').update(readFileSync(args.segments)).digest('hex');
const command = profileLib.normaliseCallLiveCommand({ ...args, segmentsSha256, 'db-port': dbPort, 'ceiling-usd': ceiling });
const git = (a) => spawnSync('git', ['-C', REPO, ...a], { encoding: 'utf8' });
const headNow = git(['rev-parse', 'HEAD']).stdout.trim();
const cleanNow = git(['status', '--porcelain', '--untracked-files=no', '--', 'apps', 'packages', 'database', 'scripts']).stdout.trim() === '';
const readJson = (p) => { try { return JSON.parse(readFileSync(p, 'utf8')); } catch { return null; } };

// ------------------------------------------------------------------------------------------------ the spend lane
const stateDir = args['state-dir'] ?? join(SPEND_ROOT, 'call-live');
const spendState = join(stateDir, mode, 'spend-state.json');
let key = '';
if (mode === 'simulated') { rmSync(spendState, { force: true }); key = 'sk-simulated'; }
else {
  if (args['confirm-cap-usd'] !== CAP_USD.toFixed(2)) refuse(`--paid requires --confirm-cap-usd=${CAP_USD.toFixed(2)}`);
  const recordPath = args.preflight;
  if (!recordPath || resolve(recordPath) !== resolve(profileLib.preflightRecordPath(SPEND_ROOT, args.label, 'CALL_LIVE')) || !existsSync(recordPath)) refuse('--paid requires --preflight=<the spend\\lanes\\<label>.call-live-preflight.json record>');
  const record = readJson(recordPath);
  if (record === null) refuse('the preflight record cannot be read');
  const fingerprint = await inspectDatabase(args.template, dbPort).then((x) => x.fingerprint, () => null);
  const admitted = profileLib.admitPaid({ record, command, head: headNow, clean: cleanNow, templateFingerprint: fingerprint });
  if (!admitted.ok) refuse(`PREFLIGHT: ${admitted.why}`);
  if (resolve(stateDir) !== resolve(join(SPEND_ROOT, 'lanes', `${args.label}-L1`))) refuse('PREFLIGHT: the spend state is not the lane of the preflighted label');
  const states = [];
  const w = (d) => { for (const f of readdirSync(d)) { const q = join(d, f); if (statSync(q).isDirectory()) w(q); else if (f === 'spend-state.json') states.push(q); } };
  if (existsSync(SPEND_ROOT)) w(SPEND_ROOT);
  const others = states.filter((q) => resolve(q) !== resolve(spendState)).map((q) => ({ q, s: readJson(q) })).filter((x) => x.s?.mode === 'paid')
    .reduce((a, x) => a + (x.q.includes(join('spend', 'lanes')) && !x.s.closed ? Number(x.s.capUsd) : Number(x.s.settledUsd ?? 0)), 0);
  if (others + Number(laneCap) > CAP_USD + 1e-9) refuse(`the lane cap USD ${laneCap} + USD ${others.toFixed(6)} elsewhere would exceed the task cap`);
  if (!existsSync(KEY_FILE)) refuse('the OpenAI key file is missing');
  key = readFileSync(KEY_FILE, 'ascii').trim();
}

// ------------------------------------------------------------------------------------------------ the run
const pg = createRequire(join(REPO, 'apps', 'api', 'package.json'))('pg');
const admin = async (sql) => { const c = new pg.Client({ host: '127.0.0.1', port: Number(dbPort), user: 'postgres', password: 'postgres', database: 'postgres' }); await c.connect(); try { await c.query(sql); } finally { await c.end(); } };
const stamp = new Date().toISOString().replace(/[-:.TZ]/gu, '').slice(0, 14);
const out = join(resolve(args['out-root']), `${stamp}-call`);
mkdirSync(out, { recursive: true });
const CLONE = `${prefix}${mode === 'paid' ? 'p' : 's'}${stamp}_${randomBytes(3).toString('hex')}`;
const launch = { schema: 'ISR01_CALL_LIVE_LAUNCH_V1', at: new Date().toISOString(), mode, label: args.label, head: headNow, clean: cleanNow, command, commandHash: profileLib.commandHash(command),
  template: args.template, clone: CLONE, exit: null };
let created = false; let exit = 1;
try {
  // The template may be held briefly by another clone being made: retried, never forced.
  for (let attempt = 0; ; attempt += 1) {
    try { await admin(`CREATE DATABASE ${CLONE} TEMPLATE ${args.template}`); break; } catch (e) {
      if (attempt >= 20 || !/being accessed by other users/u.test(String(e.message))) throw e;
      await new Promise((r) => setTimeout(r, 1500));
    }
  }
  created = true;
  say(`${mode}: ${CLONE} from ${args.template}; ceiling USD ${ceiling}${laneCap !== undefined ? `; lane cap USD ${laneCap}` : ''}`);
  const env = {
    ...Object.fromEntries(['PATH', 'Path', 'PATHEXT', 'SYSTEMROOT', 'SystemRoot', 'SYSTEMDRIVE', 'COMSPEC', 'WINDIR', 'windir', 'TEMP', 'TMP', 'USERPROFILE', 'HOME', 'APPDATA', 'LOCALAPPDATA', 'PROGRAMDATA', 'LANG', 'TZ']
      .filter((n) => process.env[n] !== undefined).map((n) => [n, process.env[n]])),
    NODE_ENV: 'development', TS_NODE_TRANSPILE_ONLY: 'true', MODEL_PROVIDER: 'openai', OPENAI_QUALIFICATION_MODE: 'SYNTHETIC_ONLY', OPENAI_API_KEY: key,
    READING_EMBEDDINGS: 'openai', READING_MEANING_DOOR: 'open',
    CTKL_SPEND_STATE: spendState, CTKL_RUN_LABEL: `isr01-call-${mode}-${stamp}`, CTKL_DISPOSABLE_DB: `127.0.0.1:${dbPort}`, ...(laneCap !== undefined ? { CTKL_CAP_USD: laneCap } : {}),
    ...(mode === 'simulated' ? { CTKL_SIMULATED: '1' } : {}), ISR_DB: CLONE, ISR_PORT: dbPort, ISR_OUT: out, ISR_CEILING_USD: ceiling,
  };
  key = '';
  mkdirSync(dirname(spendState), { recursive: true });
  const preload = [join(HERE, 'isr-guard.cjs'), ...(mode === 'simulated' ? [join(REPO, 'scripts', 'ctkl-01', 'simulated-openai.cjs')] : [])];
  const run = spawnSync(process.execPath, [...preload.flatMap((p) => ['--require', p]), join(REPO, 'node_modules', 'ts-node', 'dist', 'bin.js'), '--project', join(REPO, 'apps', 'api', 'tsconfig.json'),
    join(HERE, 'isr-call-harness.ts'), '--stage3=live', '--composition=real', `--segments=${resolve(args.segments)}`, `--out=${join(out, 'report.json')}`], { cwd: REPO, env, stdio: 'inherit' });
  env.OPENAI_API_KEY = '';
  launch.exit = run.status;
  exit = run.status === 0 ? 0 : 1;
} catch (error) {
  launch.error = String(error?.message ?? error).split('\n')[0];
  key = '';
} finally {
  if (created) await admin(`DROP DATABASE IF EXISTS ${CLONE}`).then(() => say(`dropped the clone ${CLONE}`), (e) => say(`could not drop ${CLONE}: ${e.message}`));
  writeFileSync(join(out, 'launch.json'), `${JSON.stringify(launch, null, 1)}\n`);
  const s = readJson(join(out, 'summary.json')) ?? {};
  const m = s.stage3 ?? {};
  const roles = Object.entries(s.byRole ?? {}).map(([k, v]) => `${k} ${v.requests}`).join(', ') || '-';
  say(`${exit === 0 ? 'DONE' : 'FAILED'}${launch.error ? ` (${launch.error})` : s.error ? ` (${s.error})` : ''}: ${s.replayed ?? 0}/${s.turns ?? 0} turns; USD ${Number(s.usd ?? 0).toFixed(6)}; requests ${roles}; `
    + `A1-L1 ${JSON.stringify(m['A1-L1_reconciled_agrees_with_reference_pct'] ?? '-')} (disputed ${m['A1-L1_disputed'] ?? '-'}); A1-L2 ${JSON.stringify(m['A1-L2_late_corrections_applied_during_call']?.pct ?? '-')}; `
    + `A1-L3 p50 ${JSON.stringify(m['A1-L3_visible_latency_ms']?.p50 ?? '-')} p95 ${JSON.stringify(m['A1-L3_visible_latency_ms']?.p95 ?? '-')}; A1-K2 ${JSON.stringify(m['A1-K2_first_half_topics_visible_pct'] ?? '-')}; report ${join(out, 'report.json')}`);
  process.exit(exit);
}
