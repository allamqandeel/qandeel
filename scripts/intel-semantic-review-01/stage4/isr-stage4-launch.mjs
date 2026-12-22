// ISR-01 ARC 2 / Stage 4 - the FREE launcher of a Stage 4 replay (operator-only; never a CI step).
//
//   node scripts/intel-semantic-review-01/stage4/isr-stage4-launch.mjs --case=<abs scenario.json> [--arch=legacy|stage4]
//        [--base=legacy|arc1] [--quiet-ms=60000] [--template=isr_s4_run_tpl] [--out-root=<abs, outside every repository>]
//
// ZERO COST, ALWAYS: no key is read, the local stand-in answers every request below the guard (isr-guard.cjs in simulated
// mode). A PAID Stage 4 run is NOT available here on purpose: paid dispatch needs the Product Owner's separate evaluation
// admission, and will be added through the main launcher's preflight rule (isr-launch.mjs), not around it.
//
// It never touches the Stage 3 clusters, reports or spend states: its database is cloned on Stage 4's own loopback
// cluster (127.0.0.1:55840), and its outputs and its (simulated) spend state live under --out-root, outside the repository.
//   --arch=stage4   the person is ACTIVE for READING_FORMATION + PICTURE (isr-replay.ts ISR_STAGE4); legacy = baseline
//   --base=arc1     under either arch the ARC 1 architecture is ACTIVE as well (Stage 2 + stewardship + the Stage 1 unified
//                   retrieval); legacy = it is not. The PO's evaluation baseline (2026-12-22) is --arch=legacy --base=arc1.
//   node .../isr-stage4-launch.mjs --judge-run=<abs run dir> --case=<abs scenario.json>
//        the Stage 4 judge over one finished run, FREE (stand-in verdicts: plumbing only); needs observed.json in the run
//   --quiet-ms      the product's own episode-silence configuration for this run (60 000 ms at least; default 60 000 here,
//                   300 000 in the product), so the episode pass is exercised by the product's own worker on the real clock
import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname, isAbsolute, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkpointWindows } from './isr-stage4-measures.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const ISR = resolve(HERE, '..');
const REPO = resolve(ISR, '..', '..');
const PORT = '55840';
const log = (line) => console.log(`[isr-01 stage4 launch] ${line}`);
const refuse = (why) => { console.error(`[isr-01 stage4 launch] NOT RUN: ${why}; nothing was sent.`); process.exit(2); };

const KNOWN = ['case', 'arch', 'base', 'quiet-ms', 'template', 'out-root', 'ceiling-usd', 'judge-run', 'call'];
const args = {};
for (const a of process.argv.slice(2)) {
  const m = /^--([a-z0-9-]+)=(.+)$/u.exec(a);
  if (!m || !KNOWN.includes(m[1]) || m[1] in args) refuse(`unreadable, unknown or repeated option ${a.split('=')[0]}`);
  args[m[1]] = m[2];
}
const arch = args.arch ?? 'stage4';
const base = args.base ?? 'legacy';
if (!['legacy', 'stage4'].includes(arch) || !['legacy', 'arc1'].includes(base)) refuse('--arch=legacy|stage4 and --base=legacy|arc1');
const quietMs = args['quiet-ms'] ?? '60000';
if (!/^\d{5,8}$/u.test(quietMs) || Number(quietMs) < 60000 || Number(quietMs) > 86400000) refuse('--quiet-ms=<60000..86400000>');
const template = args.template ?? 'isr_s4_run_tpl';
if (!/^isr_[a-z0-9_]{1,40}$/u.test(template)) refuse('--template=<isr_ name>');
const outRoot = args['out-root'] ?? 'E:\\isr01-s4-runs';
const inside = (p, root) => { const [a, b] = [resolve(p).toLowerCase(), resolve(root).toLowerCase()]; return a === b || a.startsWith(b + sep); };
if (!isAbsolute(outRoot) || inside(outRoot, REPO) || inside(outRoot, 'E:\\QANDEEL_REPORTS') || inside(outRoot, 'E:\\QANDEEL_APP')) refuse('--out-root is an absolute folder outside every repository and outside the Stage 3 reports folder');
const casePath = args.case;
if (!casePath || !isAbsolute(casePath) || !existsSync(casePath)) refuse('--case=<absolute path of an ISR01_CASE_V1 scenario> is required');
const theCase = JSON.parse(readFileSync(casePath, 'utf8'));
if (theCase.schema !== 'ISR01_CASE_V1' || !/^[a-z0-9][a-z0-9-]{0,40}$/u.test(theCase.id ?? '')) refuse('the case is not an ISR01_CASE_V1 file with a short lower-case id');
const ceiling = args['ceiling-usd'] ?? '0.50';
if (!/^\d{1,2}\.\d{1,4}$/u.test(ceiling) || !(Number(ceiling) > 0 && Number(ceiling) <= 5)) refuse('--ceiling-usd=<USD in (0, 5]>');

// Checkpoints: for each gold event a later event changes again, the last turn before that later event.
const order = theCase.conversations.flatMap((conversation) => conversation.turns.map((turn) => turn.id));
let checkpointTurns = [];
if (theCase.stage4?.gold) {
  try { checkpointTurns = [...new Set(checkpointWindows(theCase).map((w) => order[order.indexOf(w.beforeTurn) - 1]).filter(Boolean))]; }
  catch (error) { refuse(`the scenario's gold events cannot be read (${String(error?.message ?? error).split(/\r?\n/u)[0]})`); }
}
const KEEP = ['PATH', 'Path', 'PATHEXT', 'SYSTEMROOT', 'SystemRoot', 'SYSTEMDRIVE', 'SystemDrive', 'COMSPEC', 'ComSpec', 'WINDIR', 'windir', 'TEMP', 'TMP',
  'USERPROFILE', 'HOME', 'APPDATA', 'LOCALAPPDATA', 'PROGRAMDATA', 'HOMEDRIVE', 'HOMEPATH', 'LANG', 'TZ'];
const stamp = new Date().toISOString().replace(/[-:.TZ]/gu, '').slice(0, 14);
const db = `isr_s4r${stamp}_${randomBytes(3).toString('hex')}`;
const label = `${arch}-on-${base}`;
const sealed = /sealed/iu.test(casePath);
const out = join(outRoot, 'runs', 'simulated', label, `${stamp}-${theCase.id}`);
// One simulated guard state per launch (a guard state is written by one process only), so free launches may run side by side.
const spendState = join(outRoot, 'spend', 'simulated', `${stamp}-${randomBytes(3).toString('hex')}`, 'spend-state.json');
mkdirSync(dirname(spendState), { recursive: true });
const judgeRun = args['judge-run'];
if (judgeRun !== undefined) {
  if (!isAbsolute(judgeRun) || !inside(judgeRun, outRoot) || !existsSync(join(judgeRun, 'observed.json'))) refuse('--judge-run=<absolute run directory under --out-root holding observed.json>');
  const env = Object.fromEntries(KEEP.filter((n) => process.env[n] !== undefined).map((n) => [n, process.env[n]]));
  Object.assign(env, { NODE_ENV: 'development', OPENAI_API_KEY: 'sk-simulated', CTKL_SIMULATED: '1', CTKL_SPEND_STATE: spendState, CTKL_RUN_LABEL: `isr01-s4-judge-simulated-${stamp}`,
    ISR_S4_JUDGE_RUN: judgeRun, ISR_S4_JUDGE_CASE: casePath });
  const judged = spawnSync(process.execPath, ['--require', join(ISR, 'isr-guard.cjs'), '--require', join(REPO, 'scripts', 'ctkl-01', 'simulated-openai.cjs'), join(HERE, 'isr-stage4-judge.mjs')], { cwd: REPO, env, stdio: 'inherit' });
  log(`SIMULATED judge exited ${judged.status ?? 1}`);
  process.exit(judged.status ?? 1);
}
mkdirSync(out, { recursive: true });
const cloned = spawnSync(process.execPath, [join(ISR, 'isr-db.mjs'), 'clone', db, `--from=${template}`, `--port=${PORT}`], { cwd: REPO, encoding: 'utf8' });
if (cloned.status !== 0) refuse(`could not clone the template ${template} on 127.0.0.1:${PORT}: ${cloned.stderr.trim()}`);
const head = spawnSync('git', ['-C', REPO, 'rev-parse', '--short', 'HEAD'], { encoding: 'utf8' }).stdout.trim();
log(`SIMULATED replay [${label}]; head ${head}; case ${sealed ? '(sealed)' : theCase.id}; db ${db} on 127.0.0.1:${PORT}; quiet ${quietMs} ms; checkpoints ${checkpointTurns.length}`);
const env = Object.fromEntries(KEEP.filter((n) => process.env[n] !== undefined).map((n) => [n, process.env[n]]));
Object.assign(env, { READING_EMBEDDINGS: 'openai', READING_MEANING_DOOR: 'open', NODE_ENV: 'development', TS_NODE_TRANSPILE_ONLY: 'true', MODEL_PROVIDER: 'openai',
  OPENAI_QUALIFICATION_MODE: 'SYNTHETIC_ONLY', OPENAI_API_KEY: 'sk-simulated', CTKL_SIMULATED: '1', CTKL_SPEND_STATE: spendState,
  CTKL_RUN_LABEL: `isr01-s4-simulated-${stamp}-${theCase.id}`, CTKL_DISPOSABLE_DB: `127.0.0.1:${PORT}`, ISR_DB: db, ISR_OUT: out, ISR_CASE_FILE: casePath,
  ISR_CEILING_USD: ceiling, ISR_PROFILE: 'integrated', ISR_STAGE2_FIXTURES: join(HERE, 'isr-stage4-fixtures.cjs'),
  // The ARC 1 base: Stages 1-3 ACTIVE for the person under EITHER architecture - interpretation, consolidation,
  // reconciliation, stewardship and the Stage 1 unified retrieval - so baseline and candidate differ by Stage 4 alone.
  ...(base === 'arc1' ? { ISR_STAGE2: 'active', ISR_STEWARDSHIP: 'active', ISR_RETRIEVAL: 'active' } : {}),
  ...(arch === 'stage4' ? { ISR_STAGE4: 'active', ISR_FORMATION_EPISODE_QUIET_MS: quietMs } : {}),
  // Scenario days by controlled timestamps, for the baseline and the candidate alike (isr-stage4-clock.cjs).
  ISR_SCENARIO_DAYS: 'controlled',
  // --call=live: the scenario's CALL conversation through the product's live call runtime (isr-stage4-call.ts).
  ...(args.call === 'live' ? { ISR_CALL_CARRIER: 'live' } : {}),
  ...(checkpointTurns.length > 0 ? { ISR_STAGE4_CHECKPOINT_TURNS: checkpointTurns.join(',') } : {}) });
const driver = [join(REPO, 'node_modules', 'ts-node', 'dist', 'bin.js'), '--project', join(REPO, 'apps', 'api', 'tsconfig.json'), join(ISR, 'isr-replay.ts')];
const run = spawnSync(process.execPath, ['--require', join(ISR, 'isr-guard.cjs'), '--require', join(REPO, 'scripts', 'ctkl-01', 'simulated-openai.cjs'), ...driver], { cwd: REPO, env, stdio: 'inherit' });
log(`runner exited ${run.status ?? 1}; results in ${sealed ? '(sealed)' : out}`);
process.exit(run.status ?? 1);
