// ISR-01 ARC 2 / Stage 4 - the FREE launcher of a Stage 4 replay (operator-only; never a CI step).
//
//   node scripts/intel-semantic-review-01/stage4/isr-stage4-launch.mjs --case=<abs scenario.json> [--arch=legacy|stage4|stage5]
//        [--base=legacy|arc1] [--quiet-ms=60000] [--template=isr_s4_run_tpl] [--out-root=<abs, outside every repository>]
//
// FREE BY DEFAULT: no key is read, the local stand-in answers every request below the guard (isr-guard.cjs in simulated
// mode). A free run that replays every turn writes a PREFLIGHT record of its command at this head.
//
// PAID (--mode=paid --confirm-cap-usd=5.00; PO "Final Review Decisions & Paid Evaluation Authorization", 2026-12-22, §9-§11):
//   * the same command, at the same CLEAN head, must have a passing free preflight record (the ISR-01 preflight rule);
//   * every paid run is its OWN lane: its own spend state under <out-root>\spend\paid\lanes, capped at its --ceiling-usd
//     (the guard's CTKL_CAP_USD), closed when the run ends;
//   * BEFORE the key file is read: Stage 4 (every Stage 4 paid state, an open lane at its whole cap) + this lane <= USD 5.00;
//     the non-sealed part + this lane <= USD 4.05 (USD 0.95 stays reserved for the sealed acceptance); the official ISR-01
//     cumulative (USD 33.847028, + anything the ISR-01 ledgers gained since 2026-12-22) + Stage 4 + this lane <= USD 40.00;
//   * a SEALED case is refused: the sealed acceptance is admitted only after the development report (§10);
//   * a provider quota stop file anywhere under the spend roots stops everything.
//   * STAGE 5: --budget=stage5 --confirm-cap-usd=6.00. Its lanes are counted by themselves (USD 6.00, 0.95 of it reserved for the
//     sealed run) and with every earlier lane inside USD 43.00; an --arch=stage5 lane is refused without it.
// The key is read from the per-user key file into the child's environment only (never printed, logged or written).
//
// It never touches the Stage 3 clusters, reports or spend states: its database is cloned on Stage 4's own loopback
// cluster (127.0.0.1:55840), and its outputs and its (simulated) spend state live under --out-root, outside the repository.
//   --arch=stage4   the person is ACTIVE for READING_FORMATION + PICTURE (isr-replay.ts ISR_STAGE4); legacy = baseline
//   --base=arc1     under either arch the ARC 1 architecture is ACTIVE as well (Stage 2 + stewardship + the Stage 1 unified
//                   retrieval); legacy = it is not. The PO's evaluation baseline (2026-12-22) is --arch=legacy --base=arc1.
//   node .../isr-stage4-launch.mjs --judge-run=<abs run dir> --case=<abs scenario.json>
//        the Stage 4 judge over one finished run, FREE (stand-in verdicts: plumbing only); needs observed.json in the run
//   node .../isr-stage4-launch.mjs --judge-runs=<abs run dir>,<abs run dir>[,...] --case=<abs scenario.json>
//        the RUBRIC_V2 re-judge (PO 2026-12-22, Final Focused Diagnostic §4-§6) of several finished, already judged runs of
//        ONE scenario together: MATCH pooled over their distinct texts (one verdict per text, the same for every run),
//        CORRECTNESS per run with each row's lifecycle; RESTATES and RELEVANCE reused from each run's V1 judgements.
//        Writes judgements-v2.json beside each run; the V1 judgements.json is never touched.
//   THE STANDARD (PO 2026-12-24, Integrated Intelligence Activation; standard/andeel-standard.cjs): with none of --arch, --base,
//                   --unified, --quiet-ms, --call, --template or --budget, a replay runs the one approved configuration, and the
//                   runner refuses the first message unless every line of it holds. Another architecture is asked for by name.
//   --quiet-ms      the product's own episode-silence configuration for this run (60 000 ms at least; default 60 000 here,
//                   300 000 in the product), so the episode pass is exercised by the product's own worker on the real clock
import { spawnSync } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, isAbsolute, join, resolve, sep } from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { checkpointWindows } from './isr-stage4-measures.mjs';
import { watchedRun } from '../r3b/r3b-watch.mjs';
import { R3WP4A_BUDGET, r3wp4aAdmission, R3WP4B_BUDGET, r3wp4bAdmission, STAGE5_BUDGET, STAGE6A_BUDGET, STAGE6B_BUDGET, STAGE7_BUDGET, laneAdmission, laneHistory, requiredCeiling, stage5Admission, stage5Ceiling, stage6aAdmission, stage6bAdmission, stage7Admission, stateCharge } from './isr-stage4-lane-plan.mjs';

// ------------------------------------------------------------------------------------------------ paid limits (PO, 2026-12-22)
const STAGE4_CAP_USD = 5.00;
const STAGE4_NON_SEALED_USD = 4.05;
const CUMULATIVE_CAP_USD = 40.00;
/** The official ISR-01 cumulative (ARC 1 Final Authorization Consolidated Report: 32.716526 + 1.130502). */
const OFFICIAL_ISR01_CUMULATIVE_USD = 33.847028;
/** What the ISR-01 paid ledgers held on 2026-12-22 (settled 33.213768 + two unsettled reservations 0.037008): any growth since is added. */
const ISR01_LEDGER_SNAPSHOT_USD = 33.250776;
const KEY_FILE = join(homedir(), '.qandeel', 'openai-api-key.txt');
function statesUnder(root, name = 'spend-state.json') {
  const found = [];
  const walk = (d) => { if (!existsSync(d)) return; for (const f of readdirSync(d)) { const q = join(d, f); if (statSync(q).isDirectory()) walk(q); else if (f === name) found.push(q); } };
  walk(root);
  return found;
}
// A state's charge and what a lane holds: isr-stage4-lane-plan.mjs (stateCharge / stateHolds / laneAdmission), proved free there.
const chargeOf = stateCharge;
function isr01LedgerUsd() {
  return statesUnder('E:\\QANDEEL_REPORTS\\INTEL-SEMANTIC-REVIEW-01\\spend').map((q) => JSON.parse(readFileSync(q, 'utf8'))).filter((s) => s.mode === 'paid').reduce((t, s) => t + chargeOf(s), 0);
}

const HERE = dirname(fileURLToPath(import.meta.url));
const ISR = resolve(HERE, '..');
const REPO = resolve(ISR, '..', '..');
const PORT = '55840';
const log = (line) => console.log(`[isr-01 stage4 launch] ${line}`);
const refuse = (why) => { console.error(`[isr-01 stage4 launch] NOT RUN: ${why}; nothing was sent.`); process.exit(2); };

const KNOWN = ['case', 'arch', 'base', 'quiet-ms', 'template', 'out-root', 'ceiling-usd', 'stop-usd', 'judge-run', 'judge-runs', 'judge-tag', 'judge-passes', 'call', 'unified', 'quiet', 'judge-life', 'again', 'states', 'cases', 'compare', 'slots', 'inject', 'budget', 'mode', 'permission', 'confirm-cap-usd', 'campaign', 'campaign-cap-usd'];
const args = {};
for (const a of process.argv.slice(2)) {
  const m = /^--([a-z0-9-]+)=(.+)$/u.exec(a);
  if (!m || !KNOWN.includes(m[1]) || m[1] in args) refuse(`unreadable, unknown or repeated option ${a.split('=')[0]}`);
  args[m[1]] = m[2];
}
const { LAUNCH, SWITCHES } = createRequire(import.meta.url)('../standard/andeel-standard.cjs');
const STANDARD = args['judge-run'] === undefined && args['judge-runs'] === undefined && args['judge-life'] === undefined && args.again === undefined && args.states === undefined && args.cases === undefined && args.compare === undefined && Object.keys(LAUNCH).every((name) => args[name] === undefined);
if (STANDARD) Object.assign(args, LAUNCH);
const arch = args.arch ?? 'stage4';
const base = args.base ?? 'legacy';
if (!['legacy', 'stage4', 'stage5'].includes(arch) || !['legacy', 'arc1'].includes(base)) refuse('--arch=legacy|stage4|stage5 and --base=legacy|arc1');
const JUDGING = args['judge-run'] !== undefined || args['judge-runs'] !== undefined || args['judge-life'] !== undefined || args.again !== undefined || args.states !== undefined || args.cases !== undefined || args.compare !== undefined;
// One path since 0304. An earlier architecture is replayed from the recovery reference that still holds it.
if (!JUDGING && (arch !== 'stage5' || base !== 'arc1' || args.unified !== 'active')) refuse('this product has one path (--arch=stage5 --base=arc1 --unified=active); an earlier architecture is replayed from its recovery reference');
const quietMs = args['quiet-ms'] ?? '60000';
if (!/^\d{5,8}$/u.test(quietMs) || Number(quietMs) < 60000 || Number(quietMs) > 86400000) refuse('--quiet-ms=<60000..86400000>');
const template = args.template ?? 'isr_s4_run_tpl';
if (!/^isr_[a-z0-9_]{1,40}$/u.test(template)) refuse('--template=<isr_ name>');
const outRoot = args['out-root'] ?? 'E:\\isr01-s4-runs';
const inside = (p, root) => { const [a, b] = [resolve(p).toLowerCase(), resolve(root).toLowerCase()]; return a === b || a.startsWith(b + sep); };
if (!isAbsolute(outRoot) || inside(outRoot, REPO) || inside(outRoot, 'E:\\QANDEEL_REPORTS') || inside(outRoot, 'E:\\QANDEEL_APP')) refuse('--out-root is an absolute folder outside every repository and outside the Stage 3 reports folder');
const casePath = args.case;
if (!casePath || !isAbsolute(casePath) || !existsSync(casePath)) refuse('--case=<absolute path of an ISR01_CASE_V1 scenario> is required');
// A paid launch refuses a sealed case before reading a byte of it.
if (args.mode === 'paid' && /sealed/iu.test(casePath)) refuse('the sealed acceptance set is not admitted in this round (PO §10: only after the development report)');
const theCase = JSON.parse(readFileSync(casePath, 'utf8'));
if (theCase.schema !== 'ISR01_CASE_V1' || !/^[a-z0-9][a-z0-9-]{0,40}$/u.test(theCase.id ?? '')) refuse('the case is not an ISR01_CASE_V1 file with a short lower-case id');
const ceiling = args['ceiling-usd'] ?? '0.50';
if (!/^\d{1,2}\.\d{1,4}$/u.test(ceiling) || !(Number(ceiling) > 0 && Number(ceiling) <= 5)) refuse('--ceiling-usd=<USD in (0, 5]>');
// --stop-usd: the run ends once it has SPENT this much; --ceiling-usd also covers the highest price the guard holds for a request on its way.
const stopUsd = args['stop-usd'] ?? ceiling;
if (!/^\d{1,2}\.\d{1,4}$/u.test(stopUsd) || !(Number(stopUsd) > 0 && Number(stopUsd) <= Number(ceiling))) refuse('--stop-usd=<USD, at most the ceiling>');
const mode = args.mode ?? 'simulated';
if (!['simulated', 'paid'].includes(mode)) refuse('--mode=simulated|paid');
if (args.call !== undefined && args.call !== 'live') refuse('--call=live');
if (args.unified !== undefined && (args.unified !== 'active' || arch !== 'stage5')) refuse('--unified=active, with --arch=stage5');
const PAID = mode === 'paid';
if (args.permission !== undefined && (PAID || !['no-text', 'old-version', 'none', 'paused', 'withdrawn', 'withdraw-in-call'].includes(args.permission))) refuse('--permission=no-text|old-version|none|paused|withdrawn|withdraw-in-call, free runs only');
if (args.budget !== undefined && !['stage5', 'stage6a', 'stage6b', 'stage7', 'r3wp4a', 'r3wp4b'].includes(args.budget)) refuse('--budget=stage5|stage6a|stage6b|stage7|r3wp4a|r3wp4b');
if (args.quiet !== undefined && args.quiet !== 'controlled') refuse('--quiet=controlled');
const STAGE5_LANE = args.budget === 'stage5';
const STAGE6A_LANE = args.budget === 'stage6a';
const STAGE6B_LANE = args.budget === 'stage6b';
const STAGE7_LANE = args.budget === 'stage7';
const R3_LANE = { r3wp4a: { budget: R3WP4A_BUDGET, admission: r3wp4aAdmission, name: 'R3 WP4-A' }, r3wp4b: { budget: R3WP4B_BUDGET, admission: r3wp4bAdmission, name: 'R3 WP4-B' } }[args.budget];
if (PAID && arch === 'stage5' && !STAGE5_LANE && !STAGE6A_LANE && !STAGE6B_LANE && !STAGE7_LANE && !R3_LANE) refuse('a paid Stage 5 lane is counted against Stage 5\'s own allocation: --budget=stage5');
const CONFIRMED_CAP = (R3_LANE ? R3_LANE.budget.capUsd : STAGE7_LANE ? STAGE7_BUDGET.capUsd : STAGE6B_LANE ? STAGE6B_BUDGET.capUsd : STAGE6A_LANE ? STAGE6A_BUDGET.capUsd : STAGE5_LANE ? STAGE5_BUDGET.capUsd : STAGE4_CAP_USD).toFixed(2);
// --campaign=<name> --campaign-cap-usd=<USD>: a set of paid lanes under ONE cap. A lane starts only if what the campaign's
// lanes already hold plus this lane's whole cap fits it, so a campaign cap is kept by refusing a lane, never by giving a
// lane a cap too small to finish under (isr-stage4-lane-plan.mjs).
const campaign = args.campaign;
const campaignCap = args['campaign-cap-usd'];
if ((campaign === undefined) !== (campaignCap === undefined)) refuse('--campaign=<name> and --campaign-cap-usd=<USD> go together');
if (campaign !== undefined && (!/^[a-z0-9][a-z0-9-]{0,30}$/u.test(campaign) || !/^\d{1,2}\.\d{1,4}$/u.test(campaignCap) || !(Number(campaignCap) > 0 && Number(campaignCap) <= 5))) refuse('--campaign=<a-z0-9-> --campaign-cap-usd=<USD in (0, 5]>');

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
const judgeRun = args['judge-run'];
const judgeRuns = args['judge-runs']?.split(',');
const judgeLife = args['judge-life'];
if (judgeRun !== undefined && judgeRuns !== undefined) refuse('--judge-run or --judge-runs, not both');
// --judge-tag=<name>: a pooled V2 judging kept under its own name (judgements-v2-<name>.json), so an earlier pooled
// judging of the same runs is never overwritten, and the same pool can be judged twice to find unstable verdicts.
const judgeTag = args['judge-tag'];
if (judgeTag !== undefined && (judgeRuns === undefined || !/^[a-z0-9]{1,12}$/u.test(judgeTag))) refuse('--judge-tag=<a-z0-9, at most 12> goes with --judge-runs');
// --judge-passes=3: the pooled V2 judging asks MATCH and CORRECTNESS three times and records what two passes agree on.
const judgePasses = args['judge-passes'];
if (judgePasses !== undefined && (judgeRuns === undefined || judgeTag === undefined || judgePasses !== '3')) refuse('--judge-passes=3 goes with --judge-runs and its own --judge-tag');
const judgeKind = judgeRuns !== undefined ? `judge-v2${judgeTag ? `-${judgeTag}` : ''}` : judgeRun !== undefined ? 'judge' : judgeLife !== undefined ? 'judge-life' : args.again !== undefined ? 'again' : args.states !== undefined ? 'states' : args.cases !== undefined ? 'cases' : args.compare !== undefined ? 'compare' : null;
const out = join(outRoot, 'runs', mode, label, `${stamp}-${theCase.id}`);
const head = spawnSync('git', ['-C', REPO, 'rev-parse', '--short', 'HEAD'], { encoding: 'utf8' }).stdout.trim();
/** Anything in the working tree that is not in the committed head: a changed tracked file or a new file not ignored. */
function treeDirty() {
  const status = spawnSync('git', ['-C', REPO, 'status', '--porcelain'], { encoding: 'utf8' });
  return status.status !== 0 || status.stdout.trim() !== '';
}
// The command a preflight record stands for: what is run, not when.
const caseSha = createHash('sha256').update(readFileSync(casePath)).digest('hex');
const command = { head, caseId: theCase.id, caseSha, kind: judgeKind ?? 'replay', arch, base, call: args.call ?? null, unified: args.unified ?? null, quietMs, ...(args.quiet ? { quiet: args.quiet } : {}), template, ...(STANDARD ? { standard: true } : {}),
  ...(args.cases !== undefined ? { cases: createHash('sha256').update(readFileSync(args.cases)).digest('hex'), slots: args.slots ?? null, inject: args.inject ?? null } : {}),
  ...(judgeRuns !== undefined ? { runs: judgeRuns.length } : {}), ...(judgePasses !== undefined ? { passes: 3 } : {}) };
// Cap feasibility, from the lanes already paid for (read only): the cap this lane needs so the guard refuses no request.
const planKind = judgeKind !== null ? (judgeKind.startsWith('judge-v2') ? 'judge-v2' : judgeKind) : label;
const lanePlan = (planKind.startsWith('stage5-') ? stage5Ceiling : requiredCeiling)(laneHistory(outRoot).map((l) => (l.kind.startsWith('judge-v2') ? { ...l, kind: 'judge-v2' } : l)), { caseId: theCase.id, kind: planKind, turns: order.length, scale: judgePasses !== undefined ? 3 : 1 });
log(lanePlan.feasible
  ? `lane plan [${planKind}]: projected USD ${lanePlan.projectedUsd.toFixed(4)} (${lanePlan.basis}); needs a cap of USD ${lanePlan.requiredUsd.toFixed(3)}; --ceiling-usd=${ceiling} is ${Number(ceiling) >= lanePlan.requiredUsd ? 'enough' : 'TOO SMALL'}`
  : `lane plan [${planKind}]: no clean paid lane of this kind to project from`);
const preflightFile = join(outRoot, 'preflight', head, `${theCase.id}-${judgeKind ?? `${label}${args.call ? '-call' : ''}${args.unified ? '-unified' : ''}${STANDARD ? '-standard' : ''}${args.quiet ? '-quiet' : ''}`}.json`);

let spendState; let key = 'sk-simulated';
if (!PAID) {
  // One simulated guard state per launch (a guard state is written by one process only), so free launches may run side by side.
  spendState = join(outRoot, 'spend', 'simulated', `${stamp}-${randomBytes(3).toString('hex')}`, 'spend-state.json');
} else {
  if (args['confirm-cap-usd'] !== CONFIRMED_CAP) refuse(`--mode=paid requires the explicit --confirm-cap-usd=${CONFIRMED_CAP}`);
  if (sealed) refuse('the sealed acceptance set is not admitted in this round (PO §10: only after the development report)');
  if (treeDirty()) refuse('a paid run needs a clean, committed head (the preflight record names the head)');
  let record = null;
  try { record = JSON.parse(readFileSync(preflightFile, 'utf8')); } catch { refuse(`no free preflight record of this command at head ${head}`); }
  if (record?.ok !== true || JSON.stringify(record.command) !== JSON.stringify(command)) refuse('the preflight record is not a passing free run of this exact command');
  const quota = [join(outRoot, 'spend'), 'E:\\QANDEEL_REPORTS\\INTEL-SEMANTIC-REVIEW-01\\spend'].flatMap((root) => statesUnder(root, 'PROVIDER_QUOTA_EXHAUSTED.json'));
  if (quota.length > 0) refuse('a provider quota stop file exists');
  const isr01Now = isr01LedgerUsd();
  const drift = Math.max(0, isr01Now - ISR01_LEDGER_SNAPSHOT_USD);
  const lane = Number(ceiling);
  if (!lanePlan.feasible && !['judge-life', 'again', 'states', 'cases', 'compare'].includes(judgeKind)) refuse('no clean paid lane of this kind exists to show the cap is enough');
  // R3 WP4-B: the Product Owner set each part's own limit and accepts a life that ends at it, read only as far as it went (2027-01-01, §2 and §4).
  if (lanePlan.feasible && lane < lanePlan.requiredUsd && args.budget !== 'r3wp4b') refuse(`--ceiling-usd=${ceiling} is below the USD ${lanePlan.requiredUsd.toFixed(3)} this lane needs to finish with no request refused (projected cost, requests settled at their reservation, outstanding reservations)`);
  // ONE admission rule, counted on every paid Stage 4 lane state on disk (an open lane at its whole cap, a closed one at its charge).
  const states = statesUnder(join(outRoot, 'spend', 'paid')).map((q) => JSON.parse(readFileSync(q, 'utf8')));
  const ledger = R3_LANE || STAGE7_LANE || STAGE6B_LANE || STAGE6A_LANE || STAGE5_LANE ? (R3_LANE ? R3_LANE.admission : STAGE7_LANE ? stage7Admission : STAGE6B_LANE ? stage6bAdmission : STAGE6A_LANE ? stage6aAdmission : stage5Admission)(states, { laneUsd: lane, campaign, campaignCapUsd: campaign !== undefined ? Number(campaignCap) : undefined,
    cumulativeBeforeStage4Usd: OFFICIAL_ISR01_CUMULATIVE_USD + drift }) : laneAdmission(states, {
    laneUsd: lane, campaign, campaignCapUsd: campaign !== undefined ? Number(campaignCap) : undefined, stage4CapUsd: STAGE4_CAP_USD,
    nonSealedLimitUsd: STAGE4_NON_SEALED_USD, cumulativeBeforeStage4Usd: OFFICIAL_ISR01_CUMULATIVE_USD + drift, cumulativeCapUsd: CUMULATIVE_CAP_USD });
  if (ledger.refusal !== null) refuse(ledger.refusal);
  if (campaign !== undefined) log(`campaign ${campaign}: USD ${ledger.held.toFixed(6)} held of ${campaignCap}`);
  log(`ledger: ${R3_LANE ? R3_LANE.name : STAGE7_LANE ? 'Stage 7' : STAGE6B_LANE ? 'Stage 6B' : STAGE6A_LANE ? 'Stage 6A' : STAGE5_LANE ? 'Stage 5' : 'Stage 4'} USD ${ledger.total.toFixed(6)} (non-sealed ${ledger.nonSealed.toFixed(6)}, open lanes ${ledger.open}); ISR-01 ledgers ${isr01Now.toFixed(6)} (drift ${drift.toFixed(6)}); lane cap USD ${lane}`);
  if (!existsSync(KEY_FILE)) refuse('the OpenAI key file is missing');
  key = readFileSync(KEY_FILE, 'utf8').trim();
  if (!/^sk-[A-Za-z0-9_-]{20,}$/u.test(key)) refuse('the key file does not hold one key');
  spendState = join(outRoot, 'spend', 'paid', 'lanes', `${stamp}-${theCase.id}-${judgeKind ?? label}`, 'spend-state.json');
  // The lane exists (at its whole cap) from this instant, so a launch started a moment later already counts it.
  mkdirSync(dirname(spendState), { recursive: true });
  writeFileSync(spendState, JSON.stringify({ schema: 'ISR01_SPEND_STATE_V1', mode: 'paid', capUsd: lane, maxAttempts: 40000, settledUsd: 0, attempts: [], ...(STAGE5_LANE || STAGE6A_LANE || STAGE6B_LANE || STAGE7_LANE || R3_LANE ? { budget: args.budget } : {}), ...(campaign !== undefined ? { campaign } : {}) }, null, 2));
}
mkdirSync(dirname(spendState), { recursive: true });
const guardEnv = PAID ? { OPENAI_API_KEY: key, CTKL_CAP_USD: ceiling, CTKL_SPEND_STATE: spendState }
  : { OPENAI_API_KEY: 'sk-simulated', CTKL_SIMULATED: '1', CTKL_SPEND_STATE: spendState };
const preloads = ['--require', join(ISR, 'isr-guard.cjs'), ...(PAID ? [] : ['--require', join(REPO, 'scripts', 'ctkl-01', 'simulated-openai.cjs')])];
/** R3 WP4-B: every request passes the protection watch of the final evaluation (final-record.cjs), as the versions it is compared with did. */
const WATCHED = args.budget === 'r3wp4b' && judgeKind === null;
/** After the child: a paid lane is closed (its settled amount is final); a free run that passed AT A CLEAN HEAD is a
 *  preflight record. A record names a head, so a run of uncommitted code is never recorded as that head's preflight. */
const finish = (status, passed, costCapBlocks = 0) => {
  if (PAID && existsSync(spendState)) {
    const state = JSON.parse(readFileSync(spendState, 'utf8'));
    writeFileSync(spendState, JSON.stringify({ ...state, closed: true, closedAt: new Date().toISOString(), sealed: false, command, costCapBlocks }, null, 2));
    log(`lane closed: settled USD ${Number(state.settledUsd).toFixed(6)} over ${state.attempts.length} request(s)`);
  }
  if (!PAID && passed && treeDirty()) log(`no preflight record: the working tree is not the committed head ${head} (commit, then run the same command again)`);
  else if (!PAID && passed) {
    mkdirSync(dirname(preflightFile), { recursive: true });
    writeFileSync(preflightFile, JSON.stringify({ ok: true, at: new Date().toISOString(), command }, null, 1));
    log(`preflight record written for head ${head}`);
  }
  process.exit(status);
};
if (judgeRun !== undefined) {
  if (!isAbsolute(judgeRun) || !inside(judgeRun, outRoot) || !existsSync(join(judgeRun, 'observed.json'))) refuse('--judge-run=<absolute run directory under --out-root holding observed.json>');
  if (PAID && !inside(judgeRun, join(outRoot, 'runs', 'paid'))) refuse('a paid judge reads a paid run only');
  const env = Object.fromEntries(KEEP.filter((n) => process.env[n] !== undefined).map((n) => [n, process.env[n]]));
  Object.assign(env, { NODE_ENV: 'development', ...guardEnv, CTKL_RUN_LABEL: `isr01-s4-judge-${mode}-${stamp}`, ISR_S4_JUDGE_RUN: judgeRun, ISR_S4_JUDGE_CASE: casePath });
  const judged = spawnSync(process.execPath, [...preloads, join(HERE, 'isr-stage4-judge.mjs')], { cwd: REPO, env, stdio: 'inherit' });
  log(`${mode.toUpperCase()} judge exited ${judged.status ?? 1}`);
  finish(judged.status ?? 1, judged.status === 0);
}
if (judgeLife !== undefined) {
  if (!isAbsolute(judgeLife) || !inside(judgeLife, outRoot) || !existsSync(join(judgeLife, 'observed.json'))) refuse('--judge-life=<absolute run directory under --out-root holding observed.json>');
  if (PAID && !inside(judgeLife, join(outRoot, 'runs', 'paid'))) refuse('a paid judge reads a paid run only');
  const env = Object.fromEntries(KEEP.filter((n) => process.env[n] !== undefined).map((n) => [n, process.env[n]]));
  Object.assign(env, { NODE_ENV: 'development', ...guardEnv, CTKL_RUN_LABEL: `isr01-s6a-judge-${mode}-${stamp}`, S6A_JUDGE_RUN: judgeLife, S6A_JUDGE_CASE: casePath });
  const judged = spawnSync(process.execPath, [...preloads, join(ISR, 'stage6a', 'stage6a-judge.mjs')], { cwd: REPO, env, stdio: 'inherit' });
  log(`${mode.toUpperCase()} life judge exited ${judged.status ?? 1}`);
  finish(judged.status ?? 1, judged.status === 0);
}
if (args.cases !== undefined) {
  // Stage 7: the direct cases (stage7-cases.ts), each once; --case is the frozen life beside them, for the record's name only.
  if (!isAbsolute(args.cases) || !existsSync(args.cases)) refuse('--cases=<absolute path of the frozen cases>');
  // The short cases (check30.ts, check11.ts) name their own schema; --slots=B,C runs only those letters; --inject names failures put in on purpose (free runs only).
  const runner = { ANDEEL_STAGE7_CHECK30_V1: 'check30.ts', ANDEEL_STAGE7_CHECK11_V1: 'check11.ts' }[JSON.parse(readFileSync(args.cases, 'utf8')).schema] ?? 'stage7-cases.ts';
  if ((args.slots !== undefined && !/^[ABC](?:,[ABC])*$/u.test(args.slots)) || (args.inject !== undefined && PAID)) refuse('--slots=A,B,C; --inject in free runs only');
  const casesDb = `isr_s7cs${stamp}`; const casesOut = join(outRoot, 'runs', mode, 'cases', stamp);
  const made = spawnSync(process.execPath, [join(ISR, 'isr-db.mjs'), 'clone', casesDb, `--from=${LAUNCH.template}`, `--port=${PORT}`], { cwd: REPO, encoding: 'utf8' });
  if (made.status !== 0) refuse('could not clone the template');
  mkdirSync(casesOut, { recursive: true });
  const env = Object.fromEntries(KEEP.filter((n) => process.env[n] !== undefined).map((n) => [n, process.env[n]]));
  Object.assign(env, { NODE_ENV: 'development', TS_NODE_TRANSPILE_ONLY: 'true', ...SWITCHES, ...guardEnv, CTKL_RUN_LABEL: `andeel-s7-cases-${mode}-${stamp}`, CTKL_DISPOSABLE_DB: `127.0.0.1:${PORT}`, S7_DB: casesDb, S7_OUT: casesOut, S7_CASES: args.cases, ...(args.slots ? { S7_SLOTS: args.slots } : {}), ...(args.inject ? { S7_INJECT: args.inject } : {}), ...(!PAID && process.env.S7_DEV ? { S7_DEV: process.env.S7_DEV } : {}),
    ...(PAID ? {} : { S7_FIXTURES: join(HERE, 'isr-stage4-fixtures.cjs') }) });
  const ran = spawnSync(process.execPath, [...preloads, join(REPO, 'node_modules', 'ts-node', 'dist', 'bin.js'), '--project', join(REPO, 'apps', 'api', 'tsconfig.json'), join(ISR, 'stage7', runner)], { cwd: REPO, env, stdio: 'inherit' });
  log(`${mode.toUpperCase()} cases exited ${ran.status ?? 1}; ${casesOut}`);
  finish(ran.status ?? 1, ran.status === 0);
}
if (args.compare !== undefined) {
  // Stage 7: two blind pairs, Before and After (stage7-judge.mjs).
  if (!isAbsolute(args.compare) || !inside(args.compare, outRoot) || !existsSync(args.compare)) refuse('--compare=<absolute list of runs under --out-root>');
  const list = JSON.parse(readFileSync(args.compare, 'utf8'));
  if (PAID && list.pairs.flat().some((run) => !inside(run, join(outRoot, 'runs', 'paid')))) refuse('a paid judge reads paid runs only');
  const env = Object.fromEntries(KEEP.filter((n) => process.env[n] !== undefined).map((n) => [n, process.env[n]]));
  Object.assign(env, { NODE_ENV: 'development', ...guardEnv, CTKL_RUN_LABEL: `andeel-s7-compare-${mode}-${stamp}`, S7_COMPARE: args.compare });
  const reader = list.kind === 'R3B' ? [...(PAID ? [] : ['--require', join(ISR, 'final', 'final-stand-in.cjs')]), join(ISR, 'r3b', 'r3b-blind.mjs')] : [join(ISR, 'stage7', list.kind === 'CHECK30' ? 'check30-judge.mjs' : 'stage7-judge.mjs')];
  const ran = spawnSync(process.execPath, [...preloads, ...reader], { cwd: REPO, env, stdio: 'inherit' });
  log(`${mode.toUpperCase()} comparison exited ${ran.status ?? 1}`);
  finish(ran.status ?? 1, ran.status === 0);
}
if (args.states !== undefined) {
  // Stage 6B: the twelve due moments (stage6b-states.ts), each --states=<times>; --case is the frozen life beside them, for the record's name only.
  if (!/^[1-3]$/u.test(args.states)) refuse('--states=<1..3 times each>');
  const statesDb = `isr_s6st${stamp}`; const statesOut = join(outRoot, 'runs', mode, 'states', stamp);
  const made = spawnSync(process.execPath, [join(ISR, 'isr-db.mjs'), 'clone', statesDb, `--from=${LAUNCH.template}`, `--port=${PORT}`], { cwd: REPO, encoding: 'utf8' });
  if (made.status !== 0) refuse('could not clone the template');
  mkdirSync(statesOut, { recursive: true });
  const env = Object.fromEntries(KEEP.filter((n) => process.env[n] !== undefined).map((n) => [n, process.env[n]]));
  Object.assign(env, { NODE_ENV: 'development', TS_NODE_TRANSPILE_ONLY: 'true', ...SWITCHES, ...guardEnv, CTKL_RUN_LABEL: `andeel-s6b-states-${mode}-${stamp}`, CTKL_DISPOSABLE_DB: `127.0.0.1:${PORT}`, S6B_DB: statesDb, S6B_OUT: statesOut, S6B_TIMES: args.states,
    ...(PAID ? {} : { S6B_FIXTURES: join(HERE, 'isr-stage4-fixtures.cjs') }) });
  const ran = spawnSync(process.execPath, [...preloads, join(REPO, 'node_modules', 'ts-node', 'dist', 'bin.js'), '--project', join(REPO, 'apps', 'api', 'tsconfig.json'), join(ISR, 'stage6b', 'stage6b-states.ts')], { cwd: REPO, env, stdio: 'inherit' });
  log(`${mode.toUpperCase()} states exited ${ran.status ?? 1}; ${statesOut}`);
  finish(ran.status ?? 1, ran.status === 0);
}
if (args.again !== undefined) {
  // Stage 6A: stored reflection requests of development runs, answered once more by this head (stage6a-again.ts).
  const runs = args.again.split(',');
  if (runs.some((run) => !isAbsolute(run) || !inside(run, join(outRoot, 'runs', 'paid')) || !existsSync(join(run, 'analysis-requests.jsonl')) || /s6a-life-b|s6b-life-c/u.test(run))) refuse('--again=<paid development run directories>');
  const env = Object.fromEntries(KEEP.filter((n) => process.env[n] !== undefined).map((n) => [n, process.env[n]]));
  mkdirSync(join(outRoot, 'again'), { recursive: true });
  Object.assign(env, { NODE_ENV: 'development', ...guardEnv, CTKL_RUN_LABEL: `isr01-s6a-again-${mode}-${stamp}`, S6A_AGAIN_RUNS: JSON.stringify(runs), S6A_AGAIN_OUT: join(outRoot, 'again', `${stamp}-${mode}.json`) });
  const asked = spawnSync(process.execPath, [...preloads, join(REPO, 'node_modules', 'ts-node', 'dist', 'bin.js'), '--transpile-only', '--project', join(REPO, 'apps', 'api', 'tsconfig.json'), STAGE6B_LANE ? join(ISR, 'stage6b', 'stage6b-again.ts') : join(ISR, 'stage6a', 'stage6a-again.ts')], { cwd: REPO, env, stdio: 'inherit' });
  log(`${mode.toUpperCase()} again exited ${asked.status ?? 1}; ${env.S6A_AGAIN_OUT}`);
  finish(asked.status ?? 1, asked.status === 0);
}
if (judgeRuns !== undefined) {
  if (judgeRuns.length < 2 || judgeRuns.length > 6 || new Set(judgeRuns.map((r) => resolve(r).toLowerCase())).size !== judgeRuns.length) refuse('--judge-runs=<2 to 6 distinct run directories>');
  for (const run of judgeRuns) {
    if (!isAbsolute(run) || !inside(run, outRoot) || !existsSync(join(run, 'observed.json')) || !existsSync(join(run, 'judgements.json'))) refuse('--judge-runs: absolute run directories under --out-root, each holding observed.json and its V1 judgements.json');
    if (PAID && !inside(run, join(outRoot, 'runs', 'paid'))) refuse('a paid judge reads paid runs only');
    if (JSON.parse(readFileSync(join(run, 'observed.json'), 'utf8')).scenarioId !== theCase.id) refuse('--judge-runs: every run is of the --case scenario');
  }
  const env = Object.fromEntries(KEEP.filter((n) => process.env[n] !== undefined).map((n) => [n, process.env[n]]));
  Object.assign(env, { NODE_ENV: 'development', ...guardEnv, CTKL_RUN_LABEL: `isr01-s4-judge-v2-${mode}-${stamp}`, ISR_S4_JUDGE_RUNS: JSON.stringify(judgeRuns), ISR_S4_JUDGE_CASE: casePath,
    ...(judgeTag ? { ISR_S4_JUDGE_TAG: judgeTag } : {}), ...(judgePasses !== undefined ? { ISR_S4_JUDGE_PASSES: '3' } : {}) });
  const judged = spawnSync(process.execPath, [...preloads, join(HERE, 'isr-stage4-judge.mjs')], { cwd: REPO, env, stdio: 'inherit' });
  log(`${mode.toUpperCase()} V2 judge exited ${judged.status ?? 1}`);
  finish(judged.status ?? 1, judged.status === 0);
}
mkdirSync(out, { recursive: true });
const cloned = spawnSync(process.execPath, [join(ISR, 'isr-db.mjs'), 'clone', db, `--from=${template}`, `--port=${PORT}`], { cwd: REPO, encoding: 'utf8' });
if (cloned.status !== 0) refuse(`could not clone the template ${template} on 127.0.0.1:${PORT}: ${cloned.stderr.trim()}`);
log(`${mode.toUpperCase()} replay [${label}]; head ${head}; case ${sealed ? '(sealed)' : theCase.id}; db ${db} on 127.0.0.1:${PORT}; quiet ${quietMs} ms; checkpoints ${checkpointTurns.length}`);
const env = Object.fromEntries(KEEP.filter((n) => process.env[n] !== undefined).map((n) => [n, process.env[n]]));
Object.assign(env, { READING_EMBEDDINGS: 'openai', READING_MEANING_DOOR: 'open', NODE_ENV: 'development', TS_NODE_TRANSPILE_ONLY: 'true', MODEL_PROVIDER: 'openai',
  OPENAI_QUALIFICATION_MODE: 'SYNTHETIC_ONLY', ...guardEnv,
  CTKL_RUN_LABEL: `isr01-s4-${mode}-${stamp}-${theCase.id}`, CTKL_DISPOSABLE_DB: `127.0.0.1:${PORT}`, ISR_DB: db, ISR_OUT: out, ISR_CASE_FILE: casePath,
  // The capture verifier's disposition CODES of every turn (content-free; the product never writes them).
  ANDEEL_EVAL_CAPTURE_DISPOSITIONS: join(out, 'capture-dispositions.jsonl'),
  // The controlled stand-in answers are for a free run only (the replay refuses them in a paid one).
  ISR_CEILING_USD: stopUsd, ISR_PROFILE: 'integrated', ...(PAID ? {} : { ISR_STAGE2_FIXTURES: join(HERE, 'isr-stage4-fixtures.cjs') }),
  // The ARC 1 base: Stages 1-3 ACTIVE for the person under EITHER architecture - interpretation, consolidation,
  // reconciliation, stewardship and the Stage 1 unified retrieval - so baseline and candidate differ by Stage 4 alone.
  ...(base === 'arc1' ? { ISR_STAGE2: 'active', ISR_STEWARDSHIP: 'active', ISR_RETRIEVAL: 'active' } : {}),
  ...(arch !== 'legacy' ? { ISR_STAGE4: 'active', ISR_FORMATION_EPISODE_QUIET_MS: quietMs } : {}),
  ...(arch === 'stage5' ? { ISR_STAGE5: 'active' } : {}), ...(args.unified === 'active' ? { ISR_UNIFIED: 'active' } : {}),
  // Scenario days by controlled timestamps, for the baseline and the candidate alike (isr-stage4-clock.cjs).
  ISR_SCENARIO_DAYS: 'controlled',
  ...(args.quiet === 'controlled' ? { ISR_QUIET_CLOCK: 'controlled' } : {}),
  // --call=live: the scenario's CALL conversation through the product's live call runtime (isr-stage4-call.ts).
  ...(args.call === 'live' ? { ISR_CALL_CARRIER: 'live' } : {}),
  ...(STANDARD ? { ...SWITCHES, ISR_STANDARD: 'on' } : {}),
  ...(args.permission !== undefined ? { ISR_PERMISSION: args.permission } : {}),
  // Simulated runs only (synthetic data): keep each request as it was assembled, to read and measure it.
  ...(PAID || !process.env.CTKL_SIMULATED_DUMP ? {} : { CTKL_SIMULATED_DUMP: process.env.CTKL_SIMULATED_DUMP }),
  ...(checkpointTurns.length > 0 ? { ISR_STAGE4_CHECKPOINT_TURNS: checkpointTurns.join(',') } : {}) });
const driver = [join(REPO, 'node_modules', 'ts-node', 'dist', 'bin.js'), '--project', join(REPO, 'apps', 'api', 'tsconfig.json'), join(ISR, 'isr-replay.ts')];
const run = WATCHED
  ? await watchedRun(process.execPath, [...preloads, '--require', join(ISR, 'final', 'final-record.cjs'), ...driver], { cwd: REPO, env: { ...env, FINAL_OUT: out } }, { out, db, port: PORT, repo: REPO, log })
  : spawnSync(process.execPath, [...preloads, ...driver], { cwd: REPO, env, stdio: 'inherit' });
if (run.stopped) log(`STOPPED: ${run.stopped}`);
log(`runner exited ${run.status ?? 1}; results in ${sealed ? '(sealed)' : out}`);
let replayedAll = false; let costCapBlocks = 0;
try {
  const s = JSON.parse(readFileSync(join(out, 'summary.json'), 'utf8'));
  costCapBlocks = Number(s.guard?.blocked?.['fetch:cost-cap'] ?? 0);
  replayedAll = s.turns > 0 && s.failedTurns === 0 && costCapBlocks === 0 && !run.stopped;
} catch { replayedAll = false; }
// A run the guard refused a request of is not a measurement: said here, recorded on the lane, and never a passing run.
if (costCapBlocks > 0) log(`INVALID RUN: the spend guard refused ${costCapBlocks} request(s) for the lane cap; this run is not evidence`);
finish(costCapBlocks > 0 && (run.status ?? 1) === 0 ? 3 : (run.status ?? 1), run.status === 0 && replayedAll, costCapBlocks);
