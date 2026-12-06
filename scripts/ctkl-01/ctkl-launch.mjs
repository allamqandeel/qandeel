// CROSS-TOPIC-KNOWLEDGE-LINKS-01 (CTKL-01) — operator launcher for the real-provider verification of GPT-6 Luna and
// text-embedding-3-small (operator-only; never a CI step). No database is involved.
//
//   node scripts/ctkl-01/ctkl-launch.mjs --guard-test   [--scratch=<dir>]   zero cost: the guard's refusal proof (3 phases)
//   node scripts/ctkl-01/ctkl-launch.mjs --simulated    [--scratch=<dir>] [--stages=embed,reply,roles]
//                                                                          zero cost: no key; the local stand-in answers
//   node scripts/ctkl-01/ctkl-launch.mjs --paid --confirm-cap-usd=1.00 [--scratch=<dir>] [--stages=...]
//                                                                          (stages: embed, reply, roles, calibrate - the
//                                                                          768-dimension semantic calibration corpus; e2e -
//                                                                          the phase-1 requests <dir>/e2e-requests.json,
//                                                                          written by ctkl-e2e-assemble.ts, sent to Luna; aea -
//                                                                          the 0223 capture-order check: <dir>/aea-requests.json,
//                                                                          written by ctkl-aea-luna.ts, one phase per run)
//                                                                          PAID, inside the USD 1.00 cap
//   --stages=acceptance --db=<fresh disposable db> [--acceptance-phases=learn,recall,verify] [--acceptance-ceiling-usd=0.35]
//                                                                          CTKL-01 Task 6 E: the integrated acceptance scenario
//                                                                          (scripts/ctkl-01/acceptance/): the production AppModule
//                                                                          with REAL providers over the disposable database, one
//                                                                          guarded process per phase (learn ends by design at its
//                                                                          interruption, exit 75; recall is a NEW process; verify
//                                                                          sends nothing and may be re-run alone). Results in
//                                                                          <scratch>/<mode>/acceptance/. It must be the only stage.
//                                                                          Its own ceiling (default USD 0.35, never above the cap)
//                                                                          refuses any further provider request of the stage once
//                                                                          its settled spend reaches it.
//
// 1. Builds the child's environment from an allow-list (OS basics, the declared qualification mode, MODEL_PROVIDER=openai,
//    hybrid retrieval ON - READING_EMBEDDINGS=openai and READING_MEANING_DOOR=open, so any production loader in the child
//    exercises the meaning door (TASK 6 product-outcome correction: disabled is not proof) - the CTKL_* run settings and any
//    operator `*_REASONING_EFFORT` override; an operator may pass READING_MEANING_DOOR=closed for a lexical baseline). --simulated sets the fake key 'sk-simulated';
//    --paid reads the per-user key FILE into the child's environment only (never printed, logged or written; the variable
//    holding it is cleared before the child is awaited).
// 2. --paid refuses unless --confirm-cap-usd=1.00 is given and the cumulative paid spend state (scratch/paid/spend-state.json)
//    has not reached the cap; the state is never reset by this launcher (one cap across every paid run).
// 3. Runs ctkl-eval.ts under ts-node with `--require openai-guard.cjs` (and `--require simulated-openai.cjs` after it in
//    simulated mode, where it becomes the guard's transport), then prints the stage summaries and the spend totals.
// --scratch defaults to $CTKL_SCRATCH; one of the two is required (results, review packet and spend state live there).
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, isAbsolute, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = resolve(HERE, '..', '..');
const CAP_USD = 1.0;
// The key's PATH only; this launcher reads it in --paid mode, into the child environment.
const KEY_FILE = join(homedir(), '.qandeel', 'openai-api-key.txt');
const log = (line) => console.log(`[ctkl-01 launch] ${line}`);
const refuse = (why) => { console.error(`[ctkl-01 launch] NOT RUN: ${why}; nothing was sent.`); process.exit(2); };

const args = process.argv.slice(2);
const opt = (name) => args.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3);
const modes = ['--guard-test', '--simulated', '--paid'].filter((m) => args.includes(m));
if (modes.length !== 1) refuse('usage: --guard-test | --simulated | --paid --confirm-cap-usd=1.00 [--scratch=<dir>] [--stages=embed,reply,roles]');
const mode = modes[0].slice(2);
const known = new Set(['--guard-test', '--simulated', '--paid']);
for (const a of args) if (!known.has(a) && !/^--(?:scratch|stages|confirm-cap-usd|db|acceptance-phases|acceptance-ceiling-usd)=/u.test(a)) refuse(`unknown argument ${a}`);
const scratch = opt('scratch') ?? process.env.CTKL_SCRATCH;
if (!scratch || !isAbsolute(scratch)) refuse('--scratch=<absolute dir> (or CTKL_SCRATCH) is required');
const stages = opt('stages') ?? process.env.CTKL_STAGES ?? 'embed,reply,roles';
if (!/^(?:embed|reply|roles|calibrate|e2e|aea|usefulness|memory|acceptance)(?:,(?:embed|reply|roles|calibrate|e2e|aea|usefulness|memory|acceptance))*$/u.test(stages)) refuse('--stages must list embed, reply, roles, calibrate, e2e, aea, usefulness, memory and/or acceptance');
// CTKL-01 Task 6 E: the acceptance stage runs alone, on a named disposable database (the driver refuses one that is not fresh).
const acceptance = stages.split(',').includes('acceptance');
if (acceptance && stages !== 'acceptance') refuse('--stages=acceptance must be the only stage');
const acceptanceDb = opt('db');
if (acceptance && !/^[a-z][a-z0-9]*_[a-z0-9_]+$/u.test(acceptanceDb ?? '')) refuse('--stages=acceptance needs --db=<the fresh disposable database on 127.0.0.1:55561>');
if (!acceptance && (acceptanceDb !== undefined || opt('acceptance-phases') !== undefined || opt('acceptance-ceiling-usd') !== undefined)) refuse('--db / --acceptance-phases / --acceptance-ceiling-usd belong to --stages=acceptance');
const acceptanceCeilingUsd = opt('acceptance-ceiling-usd') ?? '0.35';
if (acceptance && !(/^0\.\d{1,4}$/u.test(acceptanceCeilingUsd) && Number(acceptanceCeilingUsd) > 0)) refuse('--acceptance-ceiling-usd must be a USD figure between 0 and 1 (e.g. 0.35)');
const acceptancePhases = (opt('acceptance-phases') ?? 'learn,recall,verify').split(',');
if (acceptance && !/^(?:learn,recall,verify|learn,recall|learn|recall,verify|recall|verify)$/u.test(acceptancePhases.join(','))) refuse('--acceptance-phases must be an ordered subset of learn,recall,verify');

const KEEP = ['PATH', 'Path', 'PATHEXT', 'SYSTEMROOT', 'SystemRoot', 'SYSTEMDRIVE', 'SystemDrive', 'COMSPEC', 'ComSpec', 'WINDIR', 'windir', 'TEMP', 'TMP',
  'USERPROFILE', 'HOME', 'APPDATA', 'LOCALAPPDATA', 'PROGRAMDATA', 'HOMEDRIVE', 'HOMEPATH', 'LANG', 'TZ'];
const PASS = /^(?:CTKL_(?:EMBED_DIMS|REPLY_CASES|SWEEP_REPEATS|ROLE_TIMEOUTS|ROLE_REPEATS|ROLE_EFFORTS|MAX_ATTEMPTS|SIMULATED_DUMP)|[A-Z_]+_REASONING_EFFORT|READING_MEANING_DOOR)$/u;
const baseEnv = () => {
  const env = Object.fromEntries(KEEP.filter((n) => process.env[n] !== undefined).map((n) => [n, process.env[n]]));
  // Hybrid retrieval is ON in every evaluation child; the operator's own READING_MEANING_DOOR (closed = the lexical baseline) wins.
  Object.assign(env, { READING_EMBEDDINGS: 'openai', READING_MEANING_DOOR: 'open' });
  for (const [n, v] of Object.entries(process.env)) if (PASS.test(n)) env[n] = v;
  return Object.assign(env, { NODE_ENV: 'development', TS_NODE_TRANSPILE_ONLY: 'true', MODEL_PROVIDER: 'openai', OPENAI_QUALIFICATION_MODE: 'SYNTHETIC_ONLY' });
};
const node = (preloads, script, env) => spawnSync(process.execPath, [...preloads.flatMap((p) => ['--require', p]), ...script], { cwd: REPO, env, stdio: 'inherit' });
const GUARD = join(HERE, 'openai-guard.cjs');
const SIMULATED = join(HERE, 'simulated-openai.cjs');
const tsNode = [join(REPO, 'node_modules', 'ts-node', 'dist', 'bin.js'), '--project', join(REPO, 'apps', 'api', 'tsconfig.json'), join(HERE, 'ctkl-eval.ts')];

// ------------------------------------------------------------------------------------------------ --guard-test
if (mode === 'guard-test') {
  const dir = join(scratch, 'guard-test');
  rmSync(dir, { recursive: true, force: true }); mkdirSync(dir, { recursive: true });
  // tiny: below ONE reservation; race: one reservation fits, two concurrent do not (see guard-selftest.cjs).
  const phases = [['open', ''], ['tiny', '0.00001'], ['race', '0.00008']];
  let failed = 0;
  for (const [phase, cap] of phases) {
    const env = { ...baseEnv(), OPENAI_API_KEY: 'sk-simulated', CTKL_SIMULATED: '1', CTKL_SPEND_STATE: join(dir, `${phase}-spend-state.json`), CTKL_GUARD_TEST_PHASE: phase,
      CTKL_RUN_LABEL: `ctkl01-guard-test-${phase}`, ...(cap ? { CTKL_CAP_USD: cap } : {}) };
    const child = node([GUARD, SIMULATED], [join(HERE, 'guard-selftest.cjs')], env);
    if (child.status !== 0) failed += 1;
  }
  log(failed ? `guard test FAILED (${failed} phase(s))` : 'guard test PASSED (open / tiny cap / concurrent reservation)');
  process.exit(failed ? 1 : 0);
}

// ------------------------------------------------------------------------------------------------ --simulated / --paid
const dir = join(scratch, mode);
const stamp = new Date().toISOString().replace(/[:.]/gu, '-');
const spendState = join(dir, 'spend-state.json');
const resultPath = join(dir, `result-${stamp}.json`);
const reviewPath = join(dir, `review-packet-${stamp}.json`);
let key = '';
if (mode === 'simulated') {
  // Each simulated run starts from a fresh state: it spends nothing, and its settled figure IS the paid-cost estimate.
  rmSync(spendState, { force: true });
  key = 'sk-simulated';
} else {
  if (opt('confirm-cap-usd') !== CAP_USD.toFixed(2)) refuse(`--paid requires the explicit --confirm-cap-usd=${CAP_USD.toFixed(2)}`);
  if (existsSync(spendState)) {
    const state = JSON.parse(readFileSync(spendState, 'utf8'));
    if (state.mode !== 'paid' || state.capUsd !== CAP_USD) refuse('the paid spend state does not belong to this cap');
    if (state.settledUsd >= CAP_USD) refuse(`the cap of USD ${CAP_USD} is reached (settled USD ${state.settledUsd.toFixed(6)})`);
    log(`resuming the cumulative paid state: settled USD ${state.settledUsd.toFixed(6)} of ${CAP_USD} over ${state.attempts.length} attempt(s)`);
  }
  if (!existsSync(KEY_FILE)) refuse('the OpenAI key file is missing');
  key = readFileSync(KEY_FILE, 'ascii').trim();
  if (key.length < 20) refuse('the OpenAI key file is empty or too short');
}
mkdirSync(dir, { recursive: true });
const head = spawnSync('git', ['-C', REPO, 'rev-parse', '--short', 'HEAD'], { encoding: 'utf8' }).stdout.trim();
log(`${mode.toUpperCase()} run; head ${head}; stages ${stages}; cap USD ${CAP_USD}`);
const env = { ...baseEnv(), OPENAI_API_KEY: key, CTKL_SPEND_STATE: spendState, CTKL_RESULT: resultPath, CTKL_REVIEW_PACKET: reviewPath, CTKL_STAGES: stages,
  CTKL_RUN_LABEL: `ctkl01-${mode}-${stamp}`, ...(mode === 'simulated' ? { CTKL_SIMULATED: '1' } : {}) };
key = '';
let code;
if (acceptance) {
  // One guarded child per phase, on the SAME spend state (the cap holds across them). The database is reached only through
  // the guard's declared disposable address (CTKL_DISPOSABLE_DB); the key stays in these children's environment only.
  const acceptanceDir = join(dir, 'acceptance');
  mkdirSync(acceptanceDir, { recursive: true });
  const driver = [join(REPO, 'node_modules', 'ts-node', 'dist', 'bin.js'), '--project', join(REPO, 'apps', 'api', 'tsconfig.json'), join(HERE, 'acceptance', 'ctkl-acceptance.ts')];
  code = 0;
  for (const phase of acceptancePhases) {
    log(`acceptance phase ${phase}`);
    const phaseEnv = { ...env, CTKL_DISPOSABLE_DB: '127.0.0.1:55561', CTKL_ACCEPTANCE_DB: acceptanceDb, CTKL_ACCEPTANCE_DIR: acceptanceDir, CTKL_ACCEPTANCE_CEILING_USD: acceptanceCeilingUsd, CTKL_RUN_LABEL: `${env.CTKL_RUN_LABEL}-acceptance-${phase}` };
    const r = node(mode === 'simulated' ? [GUARD, SIMULATED] : [GUARD], [...driver, `--phase=${phase}`], phaseEnv);
    const designed = phase === 'learn' && r.status === 75 && existsSync(join(acceptanceDir, 'learn-interruption.json'));
    log(`acceptance phase ${phase} exited ${r.status}${designed ? ' (the designed interruption)' : ''}`);
    if (!(r.status === 0 || designed)) { code = r.status ?? 1; break; }
  }
} else code = node(mode === 'simulated' ? [GUARD, SIMULATED] : [GUARD], tsNode, env).status ?? 1;
env.OPENAI_API_KEY = '';

// Summary: stage costs and the spend totals (numbers only).
if (existsSync(resultPath)) {
  const result = JSON.parse(readFileSync(resultPath, 'utf8'));
  for (const [stage, c] of Object.entries(result.stageCostUsd ?? {})) log(`stage ${stage}: ${c.attempts} attempt(s), USD ${c.settledUsd.toFixed(6)}, tokens in ${c.inputTokens} / out ${c.outputTokens}`);
  log(`result: ${resultPath}`);
  if (existsSync(reviewPath)) log(`review packet (synthetic replies): ${reviewPath}`);
}
if (existsSync(spendState)) {
  const state = JSON.parse(readFileSync(spendState, 'utf8'));
  log(`spend state (${state.mode}): ${state.attempts.length} attempt(s), settled USD ${state.settledUsd.toFixed(6)} of cap ${state.capUsd}`);
}
log(`driver exited ${code}`);
process.exit(code);
