// INTEL-SEMANTIC-REVIEW-01 (ISR-01) — operator launcher for ARC 1's offline replay runs (WP1.8; operator-only; never a CI
// step). Pattern of scripts/ctkl-01/ctkl-launch.mjs.
//
//   node scripts/intel-semantic-review-01/isr-launch.mjs --guard-test
//        zero cost: the guard's refusal proof (open / tiny cap / concurrent reservation), on ISR-01's own state files
//   node scripts/intel-semantic-review-01/isr-launch.mjs --simulated --case=<abs case.json> [--ceiling-usd=0.50]
//        zero cost: no key; the local stand-in answers every request below the guard
//   node scripts/intel-semantic-review-01/isr-launch.mjs --paid --confirm-cap-usd=30.00 --case=<abs case.json> --ceiling-usd=<x>
//        PAID, inside the Product Owner's USD 30.00 TOTAL hard cap (2026-12-15; USD 3.00 before, OD-6), cumulative across every paid run
//
// 1. The child's environment is built from an allow-list (OS basics, MODEL_PROVIDER=openai, the declared qualification mode
//    as the mechanism the evaluation runs under, hybrid retrieval ON, operator `*_REASONING_EFFORT` overrides). --paid reads
//    the per-user key FILE into the child's environment only (never printed, logged or written).
// 2. --paid refuses unless --confirm-cap-usd=30.00 is given and the cumulative state has not reached the cap. The state lives
//    OUTSIDE the repository and is never reset by this launcher.
// 3. Each run gets a FRESH database cloned from the migrated template (isr-db.mjs) and its own output directory, outside the
//    repository: E:\QANDEEL_REPORTS\INTEL-SEMANTIC-REVIEW-01\runs\<mode>\<stamp>-<case id>\.
// 5. --stage2=active (ISR-01 ARC 1 Stage 2): the SAME replay with the person set ACTIVE for INTERPRETATION + CONSOLIDATION +
//    RECONCILIATION and the application's consolidation worker ON (isr-replay.ts, ISR_STAGE2). Without it the person is
//    LEGACY, exactly as baseline B-0 ran. --fixtures=<abs module> (with --simulated ONLY) replaces stand-in answers with
//    controlled ones; a paid run refuses it.
// 4. --ceiling-usd bounds this run beneath the cap (the runner refuses further requests once reached; production meets that as
//    a provider failure, recorded as such).
import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, isAbsolute, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = resolve(HERE, '..', '..');
const CAP_USD = 30.0; // PO 2026-12-15, raised from 3.00 (cumulative; the guard's CAP_RAISES records the raise in the state)
const PRIOR_CAPS = [3.0];
const REPORTS = 'E:\\QANDEEL_REPORTS\\INTEL-SEMANTIC-REVIEW-01';
const KEY_FILE = join(homedir(), '.qandeel', 'openai-api-key.txt');
const log = (line) => console.log(`[isr-01 launch] ${line}`);
const refuse = (why) => { console.error(`[isr-01 launch] NOT RUN: ${why}; nothing was sent.`); process.exit(2); };

const args = process.argv.slice(2);
const opt = (name) => args.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3);
const JUDGE = args.includes('--judge');
const modes = ['--guard-test', '--simulated', '--paid'].filter((m) => args.includes(m));
if (modes.length !== 1) refuse('usage: --guard-test | --simulated --case=<abs> | --paid --confirm-cap-usd=30.00 --case=<abs> --ceiling-usd=<x>');
const mode = modes[0].slice(2);
for (const a of args) if (!['--guard-test', '--simulated', '--paid', '--judge'].includes(a) && !/^--(?:case|ceiling-usd|confirm-cap-usd|state-dir|template|out-root|lane-cap-usd|score|cases|judge-out|db-port|stage2|fixtures|drain)=/u.test(a)) refuse(`unknown argument ${a}`);

const KEEP = ['PATH', 'Path', 'PATHEXT', 'SYSTEMROOT', 'SystemRoot', 'SYSTEMDRIVE', 'SystemDrive', 'COMSPEC', 'ComSpec', 'WINDIR', 'windir', 'TEMP', 'TMP',
  'USERPROFILE', 'HOME', 'APPDATA', 'LOCALAPPDATA', 'PROGRAMDATA', 'HOMEDRIVE', 'HOMEPATH', 'LANG', 'TZ'];
const PASS = /^(?:[A-Z_]+_REASONING_EFFORT|READING_MEANING_DOOR)$/u;
const baseEnv = () => {
  const env = Object.fromEntries(KEEP.filter((n) => process.env[n] !== undefined).map((n) => [n, process.env[n]]));
  Object.assign(env, { READING_EMBEDDINGS: 'openai', READING_MEANING_DOOR: 'open' });
  for (const [n, v] of Object.entries(process.env)) if (PASS.test(n)) env[n] = v;
  return Object.assign(env, { NODE_ENV: 'development', TS_NODE_TRANSPILE_ONLY: 'true', MODEL_PROVIDER: 'openai', OPENAI_QUALIFICATION_MODE: 'SYNTHETIC_ONLY' });
};
const node = (preloads, script, env) => spawnSync(process.execPath, [...preloads.flatMap((p) => ['--require', p]), ...script], { cwd: REPO, env, stdio: 'inherit' });
const GUARD = join(HERE, 'isr-guard.cjs');
const SIMULATED = join(REPO, 'scripts', 'ctkl-01', 'simulated-openai.cjs');
const stateDir = opt('state-dir') ?? join(REPORTS, 'spend');

if (mode === 'guard-test') {
  const dir = join(stateDir, 'guard-test');
  rmSync(dir, { recursive: true, force: true }); mkdirSync(dir, { recursive: true });
  let failed = 0;
  for (const [phase, cap] of [['open', ''], ['tiny', '0.00001'], ['race', '0.00008']]) {
    const env = { ...baseEnv(), OPENAI_API_KEY: 'sk-simulated', CTKL_SIMULATED: '1', CTKL_SPEND_STATE: join(dir, `${phase}-spend-state.json`), CTKL_GUARD_TEST_PHASE: phase,
      CTKL_RUN_LABEL: `isr01-guard-test-${phase}`, ...(cap ? { CTKL_CAP_USD: cap } : {}) };
    if (node([GUARD, SIMULATED], [join(REPO, 'scripts', 'ctkl-01', 'guard-selftest.cjs')], env).status !== 0) failed += 1;
  }
  log(failed ? `guard test FAILED (${failed} phase(s))` : 'guard test PASSED (open / tiny cap / concurrent reservation)');
  process.exit(failed ? 1 : 0);
}

const stage2 = opt('stage2');
if (stage2 !== undefined && (stage2 !== 'active' || JUDGE)) refuse('--stage2=active is the only Stage 2 option, and it is not a judge option');
const fixtures = opt('fixtures');
if (fixtures !== undefined && (mode !== 'simulated' || !isAbsolute(fixtures) || !existsSync(fixtures))) refuse('--fixtures=<absolute module> is for --simulated only');
// ISR-01 Stage 2: --drain=consolidation boots the application (its consolidation worker ON) over a COPY of a database a
// call harness left, replays nothing new and waits until the worker has taken every work row. Free runs only.
const drain = opt('drain');
if (drain !== undefined && (drain !== 'consolidation' || mode !== 'simulated' || stage2 !== 'active')) refuse('--drain=consolidation needs --simulated --stage2=active');
const casePath = JUDGE ? (opt('score') ?? '') : opt('case');
if (!casePath || !isAbsolute(casePath) || !existsSync(casePath)) refuse(JUDGE ? '--score=<absolute isr-score output>' : '--case=<absolute path of an ISR01_CASE_V1 file> is required');
const theCase = JUDGE ? { schema: 'ISR01_CASE_V1', id: 'judge' } : JSON.parse(readFileSync(casePath, 'utf8'));
if (theCase.schema !== 'ISR01_CASE_V1' || !/^[a-z0-9][a-z0-9-]{0,40}$/u.test(theCase.id ?? '')) refuse('the case is not an ISR01_CASE_V1 file with a short lower-case id');
const ceiling = opt('ceiling-usd') ?? (mode === 'simulated' ? '0.50' : undefined);
if (!ceiling || !/^\d{1,2}\.\d{1,4}$/u.test(ceiling) || !(Number(ceiling) > 0 && Number(ceiling) <= CAP_USD)) refuse(`--ceiling-usd=<USD in (0, ${CAP_USD}]> is required`);

const spendState = join(stateDir, mode, 'spend-state.json');
// LANES (parallel paid runs). Each parallel lane has its OWN spend state (a guard state is written by one process only)
// with a LOWER cap (CTKL_CAP_USD): the lane's share. The task's cap holds across every paid state: before a lane runs,
// the settled amount of every OTHER paid state plus this lane's whole cap must stay within USD 30.00.
const laneCap = opt('lane-cap-usd');
const SPEND_ROOT = join(REPORTS, 'spend');
const paidStates = () => {
  const found = [];
  const walk = (d) => { for (const f of readdirSync(d)) { const q = join(d, f); if (statSync(q).isDirectory()) walk(q); else if (f === 'spend-state.json') found.push(q); } };
  if (existsSync(SPEND_ROOT)) walk(SPEND_ROOT);
  return found.map((q) => ({ q, s: JSON.parse(readFileSync(q, 'utf8')) })).filter((x) => x.s.mode === 'paid');
};
if (laneCap !== undefined) {
  if (mode !== 'paid' || !opt('state-dir') || !/^\d{1,2}\.\d{1,4}$/u.test(laneCap) || !(Number(laneCap) > 0)) refuse('--lane-cap-usd=<USD> needs --paid and its own --state-dir');
  // Another OPEN lane counts at its whole cap (it may still spend it); a closed lane and the main state at what they settled.
  const others = paidStates().filter((x) => x.q !== spendState).reduce((a, x) => a + (x.q.includes(`${join('spend', 'lanes')}`) && !x.s.closed ? Number(x.s.capUsd) : Number(x.s.settledUsd ?? 0)), 0);
  if (others + Number(laneCap) > CAP_USD + 1e-9) refuse(`the lane cap USD ${laneCap} + USD ${others.toFixed(6)} settled elsewhere would exceed the task cap of USD ${CAP_USD}`);
  log(`lane: cap USD ${laneCap}; settled in the other paid states USD ${others.toFixed(6)}`);
}
let key = '';
if (mode === 'simulated') { rmSync(spendState, { force: true }); key = 'sk-simulated'; }
else {
  if (opt('confirm-cap-usd') !== CAP_USD.toFixed(2)) refuse(`--paid requires the explicit --confirm-cap-usd=${CAP_USD.toFixed(2)}`);
  if (existsSync(spendState)) {
    const state = JSON.parse(readFileSync(spendState, 'utf8'));
    if (state.schema !== 'ISR01_SPEND_STATE_V1' || state.mode !== 'paid' || (laneCap !== undefined ? state.capUsd !== Number(laneCap) : (state.capUsd !== CAP_USD && !PRIOR_CAPS.includes(state.capUsd)))) refuse('the paid spend state does not belong to this cap');
    if (state.closed) refuse('this lane is closed; a new lane gets a new state');
    if (state.settledUsd >= CAP_USD) refuse(`the cap of USD ${CAP_USD} is reached (settled USD ${state.settledUsd.toFixed(6)})`);
    if (state.settledUsd + Number(ceiling) > CAP_USD) log(`note: settled USD ${state.settledUsd.toFixed(6)} + ceiling ${ceiling} exceeds the cap; the guard stops the run at the cap`);
    log(`resuming the cumulative paid state: settled USD ${state.settledUsd.toFixed(6)} of ${CAP_USD} over ${state.attempts.length} attempt(s)`);
  }
  if (laneCap === undefined) {
    const open = paidStates().filter((x) => x.q !== spendState && !x.s.closed && x.q.includes(join('spend', 'lanes')));
    if (open.length) refuse(`${open.length} paid lane(s) are open; the main state runs only when every lane is closed`);
    const elsewhere = paidStates().filter((x) => x.q !== spendState).reduce((t, x) => t + Number(x.s.settledUsd ?? 0), 0);
    if (existsSync(spendState) && elsewhere > 0) refuse('closed lanes hold spend; the main state would not see it — run paid work in lanes');
  }
  if (!existsSync(KEY_FILE)) refuse('the OpenAI key file is missing');
  key = readFileSync(KEY_FILE, 'ascii').trim();
  if (key.length < 20) refuse('the OpenAI key file is empty or too short');
}
if (JUDGE) {
  if (mode !== 'paid' || laneCap === undefined) { key = ''; refuse('--judge runs paid, in a lane (--state-dir, --lane-cap-usd)'); }
  const judgeOut = opt('judge-out'); const judgeCases = opt('cases');
  if (!judgeOut || !isAbsolute(judgeOut) || !judgeCases) { key = ''; refuse('--judge-out=<abs> and --cases=<dirs> are required'); }
  const env = { ...baseEnv(), OPENAI_API_KEY: key, CTKL_SPEND_STATE: spendState, CTKL_RUN_LABEL: 'isr01-judge', CTKL_CAP_USD: laneCap,
    ISR_JUDGE_SCORE: casePath, ISR_JUDGE_CASES: judgeCases, ISR_JUDGE_OUT: judgeOut };
  key = '';
  const code = node([GUARD], [join(HERE, 'isr-judge.mjs')], env).status ?? 1;
  env.OPENAI_API_KEY = '';
  const state = JSON.parse(readFileSync(spendState, 'utf8'));
  log(`judge exited ${code}; lane settled USD ${state.settledUsd.toFixed(6)} of ${state.capUsd}`);
  process.exit(code);
}
const stamp = new Date().toISOString().replace(/[-:.TZ]/gu, '').slice(0, 14);
// Unique per run: parallel lanes start within the same second.
const db = `isr_${mode === 'paid' ? 'p' : 's'}${stamp}_${randomBytes(3).toString('hex')}`;
const outRoot = opt('out-root') ?? join(REPORTS, 'runs', mode);
if (!isAbsolute(outRoot) || !resolve(outRoot).toLowerCase().startsWith(REPORTS.toLowerCase())) refuse('--out-root must be an absolute path under the ISR-01 reports folder');
const out = join(outRoot, `${stamp}-${theCase.id}`);
mkdirSync(out, { recursive: true }); mkdirSync(dirname(spendState), { recursive: true });
const template = opt('template') ?? 'isr_tpl';
const dbPort = opt('db-port') ?? '55630';
if (!['55630', '55640'].includes(dbPort)) refuse('--db-port is 55630 (no pgvector) or 55640 (pgvector)');
if (!/^isr_[a-z0-9_]{1,40}$/u.test(template)) refuse('--template=<isr_ name>');
const cloned = spawnSync(process.execPath, [join(HERE, 'isr-db.mjs'), 'clone', db, `--from=${template}`, `--port=${dbPort}`], { cwd: REPO, encoding: 'utf8' });
if (cloned.status !== 0) { key = ''; refuse(`could not clone the template: ${cloned.stderr.trim()}`); }
const head = spawnSync('git', ['-C', REPO, 'rev-parse', '--short', 'HEAD'], { encoding: 'utf8' }).stdout.trim();
const sealed = /validation[\\/]holdout/iu.test(casePath);
log(`${mode.toUpperCase()} replay${stage2 ? ' [STAGE 2 ACTIVE]' : ''}; head ${head}; case ${sealed ? '(sealed holdout)' : theCase.id}; db ${db}; ceiling USD ${ceiling}; cap USD ${laneCap ?? CAP_USD}; out ${sealed ? '(sealed)' : out}`);
const env = { ...baseEnv(), OPENAI_API_KEY: key, CTKL_SPEND_STATE: spendState, CTKL_RUN_LABEL: `isr01-${mode}-${stamp}-${theCase.id}`, CTKL_DISPOSABLE_DB: `127.0.0.1:${dbPort}`,
  ISR_DB: db, ISR_OUT: out, ISR_CASE_FILE: casePath, ISR_CEILING_USD: ceiling, ...(mode === 'simulated' ? { CTKL_SIMULATED: '1' } : {}), ...(laneCap !== undefined ? { CTKL_CAP_USD: laneCap } : {}),
  ...(stage2 ? { ISR_STAGE2: stage2 } : {}), ...(fixtures ? { ISR_STAGE2_FIXTURES: fixtures } : {}), ...(drain ? { ISR_STAGE2_DRAIN: drain } : {}) };
key = '';
const driver = [join(REPO, 'node_modules', 'ts-node', 'dist', 'bin.js'), '--project', join(REPO, 'apps', 'api', 'tsconfig.json'), join(HERE, 'isr-replay.ts')];
const code = node(mode === 'simulated' ? [GUARD, SIMULATED] : [GUARD], driver, env).status ?? 1;
env.OPENAI_API_KEY = '';
if (existsSync(spendState)) {
  const state = JSON.parse(readFileSync(spendState, 'utf8'));
  log(`spend state (${state.mode}): ${state.attempts.length} attempt(s), settled USD ${state.settledUsd.toFixed(6)} of cap ${state.capUsd}`);
}
log(`runner exited ${code}; results in ${sealed ? '(sealed)' : out}`);
process.exit(code);
