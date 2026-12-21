// INTEL-SEMANTIC-REVIEW-01 (ISR-01) - THE MANDATORY FREE PREFLIGHT of a paid command (operator-only; never a CI step).
//
// Product Owner, 2026-12-18: "Before any future paid request, prove the actual activation mode, configuration, execution
// path, and spending guard through a free end-to-end preflight." (Step A lost USD 0.69 to a lane that silently ran LEGACY.)
//
//   node scripts/intel-semantic-review-01/isr-preflight.mjs <EVERY option of the isr-batch.mjs command about to be paid,
//        written exactly as it will be paid, WITHOUT --paid and --confirm-cap-usd>
//        [--preflight-case=<id>]            the case of the selection to run (default: the one with the fewest turns)
//        [--preflight-out-root=<abs>]       where the simulated runs are written (default runs\PREFLIGHT\<label>-<hash8>-<stamp>)
//        [--preflight-record-dir=<abs>]     write the record THERE instead of beside the lanes. Such a record admits NOTHING:
//                                           a paid command reads only spend\lanes\<label>.preflight.json
//        [--preflight-state-root=<abs>]     where the simulated guard states are kept (default spend\preflight-sim\...)
//        [--preflight-keep-db]              keep the three simulated clones (default: dropped; only clones this run created)
//   node scripts/intel-semantic-review-01/isr-preflight.mjs --judge --label=<judge lane label> --score=<abs> --cases=<dirs>
//        --judge-out=<abs> --lane-cap-usd=<x> [--preflight-* as above]      the same for a paid isr-launch.mjs --judge
//   node scripts/intel-semantic-review-01/isr-preflight.mjs --tool=w-dryrun --label=<lane label> --source-run=<abs> --reference=<abs>
//        --out-root=<abs> --lane-cap-usd=<x> --ceiling-usd=<x> [--db-port=55640] [--preflight-* as above]
//        ISR-01 Stage 3: the same for a paid isr-w-dryrun.mjs (STEWARDSHIP only, on a byte copy): the command simulated under a
//        tiny lane cap and as it is; profile stewardship-only; record spendlanes<label>.w-dryrun-preflight.json. It asserts
//        (isr-profile.cjs evaluateToolPreflight) the architecture and lane A's entry as the adapter, STEWARDSHIP ACTIVE in the
//        copy only, the source untouched, STEWARDSHIP as the only role, the guard and its refusal, the cumulative cap, the
//        paid states, no holdout, the head and a clean tree. The batch preflight's sixteen assertions are unchanged.
//   node scripts/intel-semantic-review-01/isr-preflight.mjs --tool=call-live --label=<lane label> --segments=<abs> --template=<isr_* db>
//        --out-root=<abs> --lane-cap-usd=<x> --ceiling-usd=<x> [--db-port=55640] [--preflight-* as above]
//        Stage 3 WP3.5 live-call composition: the same for a paid isr-call-live.mjs (one call, the call's understanding on the
//        real Model Router bindings): the command simulated three times - under a tiny lane cap (the guard must refuse), under
//        a tiny ceiling (the harness must refuse) and as it is; profile call-live-real; record
//        spend\lanes\<label>.call-live-preflight.json. It asserts (isr-profile.cjs evaluateCallLivePreflight) the composition
//        executed, the modes, the provider roles, the guard and both refusals, the cumulative cap, the paid states, no holdout,
//        the head, a clean tree and the template (name, migrations, probe, schema fingerprint).
//
// WHAT IT DOES. It never sends a paid request and never reads a key: every run below is `--simulated` (the stand-in
// transport under the SAME guard). It runs the SAME runner code path the paid command will take (isr-batch.mjs ->
// isr-launch.mjs -> isr-replay.ts) with the SAME options on one case of the selection, three times:
//   main          the command as it is, with the stated lane cap and per-case ceiling armed in the guard;
//   tiny-cap      the same case under a deliberately tiny lane cap  - the guard must REFUSE;
//   tiny-ceiling  the same case under a deliberately tiny ceiling   - the runner must REFUSE.
// and then ASSERTS FROM THE ARTEFACTS those runs wrote (summary.json, started.json, understanding.json, calls.json, the
// guard's spend state, the batch log) - never from the arguments - what isr-profile.cjs evaluatePreflight lists:
// the architecture executed, the profile executed, the responsibility modes in the run database, the provider roles that
// issued requests, the consolidation worker, the episode boundary (when asked), the guard armed with the stated cap and
// ceiling, both refusals, the cumulative USD 30.00 cap over every paid state, the paid states untouched, a development set
// (never the holdout: a holdout selection FAILS here without being opened), the head, a clean tree, the template.
//
// THE RECORD (content-free: no case text, no reply, no key): spend\lanes\<label>.preflight.json - the normalised command,
// its hash, the head, the template (name, migration files at head, probe, schema fingerprint), every assertion with
// pass / fail, expected / observed, and the instant. isr-batch.mjs --paid and every isr-launch.mjs --paid refuse to send
// anything unless that record PASSES and its command hash, head and template are the paid command's (isr-profile.cjs).
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, isAbsolute, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import profileLib from './isr-profile.cjs';
import { dropSimulatedClone, inspectDatabase, migrationFiles } from './isr-template.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = resolve(HERE, '..', '..');
const REPORTS = 'E:\\QANDEEL_REPORTS\\INTEL-SEMANTIC-REVIEW-01';
const SPEND_ROOT = join(REPORTS, 'spend');
const TINY_CAP_USD = '0.000001';
const TINY_CEILING_USD = '0.0001';
const say = (l) => console.log(`[isr-01 preflight] ${l}`);
const stop = (w) => { console.error(`[isr-01 preflight] NOT RUN: ${w}`); process.exit(2); };

const OWN = ['preflight-case', 'preflight-out-root', 'preflight-record-dir', 'preflight-state-root', 'preflight-keep-db', 'g4e-surrogate'];
// G4-E — THE ARC 1 INDEPENDENT ACCEPTANCE RUN (PO "Stage 3 Final PO Acceptance & ARC 1 Closure Directive" §3, 2026-12-21:
// "Execute G4-E once against the approved final intelligence candidate"; Phase C contract §10.3: the runner opens AH-A once,
// at the arc's acceptance run). A holdout command is preflighted WITHOUT opening the holdout: --g4e-surrogate=<dev dir>[,..]
// names development folders, and the three simulated runs execute THE SAME command with only --cases (and, as always,
// --out-root / --only) replaced by the surrogate. The record keeps the HOLDOUT command and its hash, so the paid batch and
// every paid launch admit exactly that command (isr-profile.cjs admitPaid / admitPaidLaunch, unchanged). The extra
// assertion G4E_HOLDOUT_AUTHORIZED_ONCE admits only: the label g4e-arc1; --cases exactly AH1-A and LH1 (never AH1-B);
// --out-root validation\holdout\runs\g4e, empty; no --only; lanes x lane cap <= USD 3.00; no g4e lane ever started.
const G4E = Object.freeze({ label: 'g4e-arc1', capUsd: 3.0, folders: Object.freeze(['ah1-a', 'lh1']), forbidden: 'ah1-b',
  authority: 'PO Stage 3 Final PO Acceptance & ARC 1 Closure Directive §3 (2026-12-21): G4-E once on ee041621, hard cap USD 3.00; no AH-B; no second paid holdout attempt' });
// G4-E CONTINUATION (PO "ARC 1 / Stage 3 — Final PO Authorization" §2, 2026-12-21): the ONE bounded continuation of the
// environmentally interrupted G4-E attempt - not a new attempt. Admitted only as the label g4e-arc1c, with every option of
// the recorded g4e-arc1 command unchanged except the label and the lane cap; the same --cases (AH1-A + LH1, never AH1-B) and
// the same --out-root, so the batch KEEPS every finished run (the five valid cases and the ceiling-stopped one are never
// repeated) and runs only the cases that never finished (28 never started; 2 interrupted, which restart from their first
// turn in a folder of their own, the partial folders unscored); no --only. Money: the g4e-arc1 lanes CLOSED; lanes x lane
// cap within USD 3.00 less what those lanes settled; the lane cap within each original lane's own remainder (USD 1.40 less
// its settled). Once: no g4e-arc1c lane ever started, and no g4e lane but g4e-arc1's.
const G4E_CONTINUATION = Object.freeze({ label: 'g4e-arc1c', of: 'g4e-arc1', capUsd: 3.0, laneCapUsd: 1.4, kept: 6,
  authority: 'PO "ARC 1 / Stage 3 — Final PO Authorization" §2 (2026-12-21): one bounded continuation of the interrupted G4-E on ee041621; the 30 cases that never finished; no case repeated; no AH-B; no additional budget' });
const BATCH = ['label', 'cases', 'lanes', 'lane-cap-usd', 'case-ceiling-usd', 'template', 'out-root', 'only', 'stage2', 'db-port', 'profile', 'episode-close', 'episode-silence-ms', 'stewardship'];
const JUDGE_OPTIONS = ['judge', 'label', 'score', 'cases', 'judge-out', 'lane-cap-usd'];
const argv = process.argv.slice(2);
const JUDGE = argv.includes('--judge');
// ISR-01 Stage 3: --tool=w-dryrun preflights a paid isr-w-dryrun.mjs command (STEWARDSHIP only, on a byte copy).
const W_OPTIONS = ['tool', 'label', 'source-run', 'reference', 'out-root', 'db-port', 'lane-cap-usd', 'ceiling-usd', 'interpretation-active'];
// Stage 3 WP3.5 live-call composition: --tool=call-live preflights a paid isr-call-live.mjs command.
const CALL_OPTIONS = ['tool', 'label', 'segments', 'template', 'out-root', 'db-port', 'lane-cap-usd', 'ceiling-usd'];
const TOOL = argv.find((a) => a.startsWith('--tool='))?.slice(7) ?? null;
const CALL = TOOL === 'call-live';
if (TOOL !== null && ((TOOL !== 'w-dryrun' && !CALL) || JUDGE)) stop('--tool=w-dryrun and --tool=call-live are the only tool preflights (and neither is a judge preflight)');
if (argv.some((a) => /^--(?:paid|simulated|confirm-cap-usd)(?:=|$)/u.test(a))) stop('write the command WITHOUT --paid / --simulated / --confirm-cap-usd: the preflight is always simulated');
const read = profileLib.readOptions(argv, [...(JUDGE ? JUDGE_OPTIONS : CALL ? CALL_OPTIONS : TOOL ? W_OPTIONS : BATCH), ...OWN]);
if (read.error) stop(read.error);
const args = read.args;
for (const [k, v] of Object.entries(args)) if ((k === 'judge' || k === 'preflight-keep-db' || k === 'interpretation-active') ? v !== true : (v === true || v === '')) stop(`--${k}: ${k === 'judge' || k === 'preflight-keep-db' || k === 'interpretation-active' ? 'takes no value' : 'needs a value'}`);
if (!/^[a-z0-9][a-z0-9-]{0,30}$/u.test(args.label ?? '')) stop('--label: [a-z0-9-]');
if (!args['lane-cap-usd'] || !/^\d{1,2}\.\d{1,4}$/u.test(args['lane-cap-usd'])) stop('--lane-cap-usd=<N.NN> is required: a paid command always runs in lanes');
for (const k of JUDGE ? ['score', 'cases', 'judge-out'] : CALL ? ['segments', 'template', 'out-root', 'ceiling-usd'] : TOOL ? ['source-run', 'reference', 'out-root', 'ceiling-usd'] : ['cases', 'out-root', 'template', 'case-ceiling-usd']) if (!args[k]) stop(`--${k} is required`);

// A call's segments are bound by content too; a holdout path is never opened (its hash stays empty and the record fails).
const segmentsSha256 = CALL && !profileLib.isHoldoutPath(args.segments) && isAbsolute(args.segments) && existsSync(args.segments) ? createHash('sha256').update(readFileSync(args.segments)).digest('hex') : '';
const command = JUDGE ? profileLib.normaliseJudgeCommand(args) : CALL ? profileLib.normaliseCallLiveCommand({ ...args, segmentsSha256, 'db-port': args['db-port'] ?? '55640' }) : TOOL ? profileLib.normaliseWDryrunCommand({ ...args, 'db-port': args['db-port'] ?? '55640' }) : profileLib.normaliseBatchCommand(args);
const hash = profileLib.commandHash(command);
const stampNow = new Date().toISOString().replace(/[-:.TZ]/gu, '').slice(0, 14);
const pfOut = resolve(args['preflight-out-root'] ?? join(REPORTS, 'runs', 'PREFLIGHT', `${args.label}-${hash.slice(0, 8)}-${stampNow}`));
if (!pfOut.toLowerCase().startsWith(REPORTS.toLowerCase()) || profileLib.isHoldoutPath(pfOut)) stop('--preflight-out-root must be under the ISR-01 reports folder and outside the holdout');
const stateRoot = resolve(args['preflight-state-root'] ?? join(SPEND_ROOT, 'preflight-sim', `${args.label}-${hash.slice(0, 8)}-${stampNow}`));
if (stateRoot.toLowerCase().startsWith(join(SPEND_ROOT, 'lanes').toLowerCase())) stop('--preflight-state-root must be outside spend\\lanes');
const recordPath = args['preflight-record-dir'] ? join(resolve(args['preflight-record-dir']), `${args.label}.${JUDGE ? 'judge-preflight' : CALL ? 'call-live-preflight' : TOOL ? 'w-dryrun-preflight' : 'preflight'}.json`) : profileLib.preflightRecordPath(SPEND_ROOT, args.label, command.kind);
const admits = resolve(recordPath) === resolve(profileLib.preflightRecordPath(SPEND_ROOT, args.label, command.kind));

const readJson = (p) => { try { return JSON.parse(readFileSync(p, 'utf8')); } catch { return null; } };
const git = (a) => spawnSync('git', ['-C', REPO, ...a], { encoding: 'utf8' }).stdout.trim();
const repo = () => ({ head: git(['rev-parse', 'HEAD']), clean: git(['status', '--porcelain', '--untracked-files=no', '--', 'apps', 'packages', 'database', 'scripts']) === '' });
/** Every paid spend state (read only): what it settled, its cap, whether it is a lane and closed; and one digest of them all. */
function paidStates(ownLanes) {
  const files = [];
  const walk = (d) => { for (const f of readdirSync(d)) { const q = join(d, f); if (statSync(q).isDirectory()) walk(q); else if (f === 'spend-state.json') files.push(q); } };
  if (existsSync(SPEND_ROOT)) walk(SPEND_ROOT);
  const digest = createHash('sha256'); const states = [];
  for (const q of files.sort()) {
    const raw = readFileSync(q); const s = JSON.parse(raw.toString('utf8'));
    if (s.mode !== 'paid') continue;
    digest.update(q).update(raw);
    states.push({ lane: q.toLowerCase().includes(join('spend', 'lanes').toLowerCase()), closed: s.closed === true, capUsd: Number(s.capUsd), settledUsd: Number(s.settledUsd ?? 0), own: ownLanes.some((l) => resolve(dirname(dirname(q))).toLowerCase() === l.toLowerCase()) });
  }
  return { states, digest: digest.digest('hex') };
}
const node = (script, a) => spawnSync(process.execPath, [join(HERE, script), ...a], { cwd: REPO, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
const finish = async (record, dbs) => {
  mkdirSync(dirname(recordPath), { recursive: true });
  writeFileSync(recordPath, `${JSON.stringify(record, null, 1)}\n`);
  if (args['preflight-keep-db'] !== true) for (const db of dbs) await dropSimulatedClone(db, command.dbPort ?? '55640').then(() => say(`dropped the simulated clone ${db}`), (e) => say(`could not drop ${db}: ${e.message}`));
  for (const a of record.assertions) say(`${a.pass ? 'PASS' : 'FAIL'}  ${a.id}${a.pass ? '' : `   observed ${JSON.stringify(a.observed)}`}`);
  say(`${record.pass ? 'PASSED' : 'FAILED'}: ${record.assertions.filter((a) => a.pass).length}/${record.assertions.length} assertions; command ${hash.slice(0, 12)}; head ${String(record.head).slice(0, 12)}; record ${recordPath}`);
  if (!admits) say('this record is NOT beside the lanes: it admits no paid command');
  process.exit(record.pass ? 0 : 1);
};
const base = () => ({ schema: profileLib.PREFLIGHT_SCHEMA, kind: command.kind, at: new Date().toISOString(), mode: 'simulated', command, commandHash: hash, ...repo() });

// ------------------------------------------------------------------------------------------------ a judge command
if (JUDGE) {
  const holdout = [args.score, args['judge-out'], ...String(args.cases).split(',')].some(profileLib.isHoldoutPath);
  const ownLanes = [join(SPEND_ROOT, 'lanes', `${args.label}-L1`)];
  const before = paidStates(ownLanes);
  const out = []; const add = (id, pass, expected, observed) => out.push({ id, pass: pass === true, expected, observed });
  add('CASES_DEVELOPMENT_NOT_HOLDOUT', !holdout, 'nothing names validation\\holdout', { holdoutNamed: holdout });
  if (!holdout) {
    if (!isAbsolute(args.score) || !existsSync(args.score)) stop('--score=<absolute isr-score output>');
    const run = (name, cap) => {
      const judgeOut = join(pfOut, `${name}.json`); const stateDir = join(stateRoot, name);
      const r = node('isr-launch.mjs', ['--simulated', '--judge', `--score=${args.score}`, `--cases=${args.cases}`, `--judge-out=${judgeOut}`, `--state-dir=${stateDir}`, `--lane-cap-usd=${cap}`]);
      return { code: r.status, out: readJson(judgeOut), state: readJson(join(stateDir, 'simulated', 'spend-state.json')) };
    };
    mkdirSync(pfOut, { recursive: true });
    say(`judge preflight ${hash.slice(0, 12)}: simulated judge under the stated lane cap, then under a tiny one`);
    const main = run('judge-main', args['lane-cap-usd']); const tiny = run('judge-tiny-cap', TINY_CAP_USD);
    const score = readJson(args.score) ?? {};
    const scoreProfiles = [...new Set((score.cases ?? []).map((c) => c.profile ?? 'integrated'))];
    add('JUDGE_RAN_SIMULATED', main.code === 0 && main.out?.schema === 'ISR01_JUDGE_V1' && main.state?.mode === 'simulated' && Number(main.out?.n1?.judged) > 0 && main.state.attempts.length > 0, { exit: 0, judged: '>0', mode: 'simulated' },
      { exit: main.code, judged: main.out?.n1?.judged ?? null, mode: main.state?.mode ?? null, requests: main.state?.attempts?.length ?? null });
    add('JUDGE_PROFILE_STAMPED', Array.isArray(main.out?.profiles) && JSON.stringify([...main.out.profiles].sort()) === JSON.stringify([...scoreProfiles].sort())
      && (!scoreProfiles.includes('topic-only') || scoreProfiles.length > 1 || main.out['A1-K1_knowledge_available_pct'] === profileLib.NOT_MEASURED_TOPIC_ONLY),
      { profiles: scoreProfiles, k1UnderTopicOnly: profileLib.NOT_MEASURED_TOPIC_ONLY }, { profiles: main.out?.profiles ?? null, k1: main.out?.['A1-K1_knowledge_available_pct'] ?? null });
    add('GUARD_ARMED', main.state?.schema === 'ISR01_SPEND_STATE_V1' && main.state.capUsd === Number(args['lane-cap-usd']), { laneCapUsd: Number(args['lane-cap-usd']) }, { stateCapUsd: main.state?.capUsd ?? null });
    add('GUARD_REFUSES_OVER_LANE_CAP', tiny.state?.capUsd === Number(TINY_CAP_USD) && tiny.state.attempts.length === 0 && tiny.state.settledUsd === 0 && tiny.code !== 0 && tiny.out === null,
      { capUsd: Number(TINY_CAP_USD), requestsAdmitted: 0, judgeOutput: 'none' }, { stateCapUsd: tiny.state?.capUsd ?? null, requestsAdmitted: tiny.state?.attempts?.length ?? null, exit: tiny.code, judgeOutput: tiny.out === null ? 'none' : 'written' });
  }
  const after = paidStates(ownLanes);
  const elsewhere = after.states.filter((s) => !s.own).reduce((a, s) => a + (s.lane && !s.closed ? s.capUsd : s.settledUsd), 0);
  add('TOTAL_CAP_RESPECTED', elsewhere + Number(args['lane-cap-usd']) <= profileLib.TOTAL_CAP_USD + 1e-9 && after.states.filter((s) => s.own).every((s) => !s.closed && s.capUsd === Number(args['lane-cap-usd'])),
    { totalCapUsd: profileLib.TOTAL_CAP_USD }, { settledElsewhereUsd: Number(elsewhere.toFixed(6)), laneCapUsd: Number(args['lane-cap-usd']), paidStates: after.states.length });
  add('PAID_STATE_UNTOUCHED', before.digest === after.digest, 'unchanged', { before: before.digest, after: after.digest });
  const r = repo();
  add('HEAD_RECORDED', /^[0-9a-f]{40}$/u.test(r.head), 'a head', { head: r.head });
  add('WORKING_TREE_CLEAN', r.clean === true, 'no uncommitted change under apps, packages, database, scripts', { clean: r.clean });
  await finish({ ...base(), runs: { out: pfOut }, assertions: out, pass: out.every((a) => a.pass) }, []);
}

// ------------------------------------------------------------------------------------------------ a live-call command
// Stage 3 WP3.5 live-call composition. The launcher drops every clone it made; nothing is kept.
if (CALL) {
  const ownLanes = [join(SPEND_ROOT, 'lanes', `${args.label}-L1`)];
  const before = paidStates(ownLanes);
  const holdout = [command.segments, command.outRoot].some(profileLib.isHoldoutPath);
  let main = null; let tinyCap = null; let tinyCeiling = null; let template = { name: args.template };
  if (!holdout) {
    mkdirSync(pfOut, { recursive: true });
    /** The command as written, simulated, writing under the preflight's own folders; only the cap or the ceiling may differ. */
    const run = (name, { cap = args['lane-cap-usd'], ceiling = args['ceiling-usd'] } = {}) => {
      const root = join(pfOut, name); const stateDir = join(stateRoot, name);
      const r = node('isr-call-live.mjs', ['--simulated', `--label=${args.label}`, `--segments=${args.segments}`, `--template=${args.template}`, `--out-root=${root}`,
        `--db-port=${command.dbPort}`, `--ceiling-usd=${ceiling}`, `--lane-cap-usd=${cap}`, `--state-dir=${stateDir}`]);
      writeFileSync(join(pfOut, `${name}.log`), `${r.stdout ?? ''}\n${r.stderr ?? ''}`);
      const dirs = existsSync(root) ? readdirSync(root).map((d) => join(root, d)).filter((d) => existsSync(join(d, 'launch.json'))) : [];
      const dir = dirs.length === 1 ? dirs[0] : null;
      return { code: r.status, launch: dir && readJson(join(dir, 'launch.json')), report: dir && readJson(join(dir, 'report.json')), summary: dir && readJson(join(dir, 'summary.json')),
        calls: dir && readJson(join(dir, 'calls.json')), spendState: readJson(join(stateDir, 'simulated', 'spend-state.json')), capUsd: Number(cap), ceilingUsd: Number(ceiling) };
    };
    say(`call-live preflight ${hash.slice(0, 12)}: 1/3 tiny lane cap (the guard must refuse) ...`);
    tinyCap = run('tiny-cap', { cap: TINY_CAP_USD });
    say('2/3 tiny ceiling (the harness must refuse) ...');
    tinyCeiling = run('tiny-ceiling', { ceiling: TINY_CEILING_USD });
    say('3/3 the command itself, simulated ...');
    main = run('main');
    const files = migrationFiles();
    const inspected = await inspectDatabase(args.template, command.dbPort).catch((e) => ({ error: e.message }));
    template = { name: args.template, port: command.dbPort, migrationFiles: { count: files.count, last: files.last }, probe: inspected.probe ?? null, fingerprint: inspected.fingerprint ?? null, ...(inspected.error ? { error: inspected.error } : {}) };
  }
  const after = paidStates(ownLanes);
  const assertions = profileLib.evaluateCallLivePreflight({ command, main, tinyCap, tinyCeiling, spend: { paidStates: after.states, paidStateDigestBefore: before.digest, paidStateDigestAfter: after.digest }, repo: repo(), template });
  const stamp = profileLib.TOOL_PROFILES['call-live-real'];
  await finish({ ...base(), template, profile: stamp.profile, composition: stamp.composition, acceptanceGrade: stamp.acceptanceGrade, limitations: stamp.limitations, ...(holdout ? { note: 'HOLDOUT_NOT_OPENED' } : {}),
    runs: { out: pfOut, exit: { main: main?.code ?? null, tinyCap: tinyCap?.code ?? null, tinyCeiling: tinyCeiling?.code ?? null } },
    requests: main?.summary ? Object.fromEntries(Object.entries(main.summary.byRole ?? {}).map(([k, v]) => [k, v.requests])) : null,
    assertions, pass: !holdout && assertions.length > 0 && assertions.every((a) => a.pass) }, []);
}

// ------------------------------------------------------------------------------------------------ a W dry-run command
if (TOOL === 'w-dryrun') {
  const ownLanes = [join(SPEND_ROOT, 'lanes', `${args.label}-L1`)];
  const before = paidStates(ownLanes);
  const holdout = [command.sourceRun, command.reference, command.outRoot].some(profileLib.isHoldoutPath);
  let main = null; let tinyCap = null;
  if (!holdout) {
    mkdirSync(pfOut, { recursive: true });
    /** The command as written, simulated, writing under the preflight's own folders; the copy is always dropped. */
    const run = (name, cap) => {
      const root = join(pfOut, name); const stateDir = join(stateRoot, name);
      const r = node('isr-w-dryrun.mjs', ['--simulated', `--label=${args.label}`, `--source-run=${args['source-run']}`, `--reference=${args.reference}`, `--out-root=${root}`,
        `--db-port=${command.dbPort}`, `--ceiling-usd=${args['ceiling-usd']}`, `--lane-cap-usd=${cap}`, `--state-dir=${stateDir}`, ...(command.interpretationActive ? ['--interpretation-active'] : [])]);
      writeFileSync(join(pfOut, `${name}.log`), `${r.stdout ?? ''}
${r.stderr ?? ''}`);
      const dirs = existsSync(root) ? readdirSync(root).map((d) => join(root, d)).filter((d) => existsSync(join(d, 'report.json'))) : [];
      const dir = dirs.length === 1 ? dirs[0] : null;
      return { code: r.status, report: dir && readJson(join(dir, 'report.json')), summary: dir && readJson(join(dir, 'summary.json')), calls: dir && readJson(join(dir, 'calls.json')),
        spendState: readJson(join(stateDir, 'simulated', 'spend-state.json')), capUsd: Number(cap) };
    };
    say(`w-dryrun preflight ${hash.slice(0, 12)}: tiny lane cap (the guard must refuse), then the command itself, simulated`);
    tinyCap = run('tiny-cap', TINY_CAP_USD);
    main = run('main', args['lane-cap-usd']);
  }
  const after = paidStates(ownLanes);
  const assertions = profileLib.evaluateToolPreflight({ command, main, tinyCap, spend: { paidStates: after.states, paidStateDigestBefore: before.digest, paidStateDigestAfter: after.digest }, repo: repo() });
  const stamp = profileLib.TOOL_PROFILES['stewardship-only'];
  await finish({ ...base(), profile: stamp.profile, acceptanceGrade: stamp.acceptanceGrade, limitations: stamp.limitations, ...(holdout ? { note: 'HOLDOUT_NOT_OPENED' } : {}),
    runs: { out: pfOut, exit: { main: main?.code ?? null, tinyCap: tinyCap?.code ?? null } }, assertions, pass: !holdout && assertions.every((a) => a.pass) }, []);
}

// ------------------------------------------------------------------------------------------------ a batch command
const ownLanes = Array.from({ length: command.lanes }, (_, i) => join(SPEND_ROOT, 'lanes', `${args.label}-L${i + 1}`));
const holdout = command.cases.some(profileLib.isHoldoutPath) || profileLib.isHoldoutPath(command.outRoot);
const G4E_ON = holdout && args['g4e-surrogate'] !== undefined;
const CONTINUATION = G4E_ON && args.label === G4E_CONTINUATION.label;
if (!holdout && args['g4e-surrogate'] !== undefined) stop('--g4e-surrogate is only for the G4-E holdout command');
let g4e = null;
let g4eMoney = null;
if (G4E_ON) {
  const H = join(REPORTS, 'validation', 'holdout').toLowerCase();
  const surrogate = String(args['g4e-surrogate']).split(',').map((d) => resolve(d));
  const want = G4E.folders.map((d) => join(H, d)).sort();
  const lanesDir = join(SPEND_ROOT, 'lanes');
  const startedLanes = existsSync(lanesDir) ? readdirSync(lanesDir).filter((d) => d.toLowerCase().startsWith('g4e-') && statSync(join(lanesDir, d)).isDirectory()) : [];
  const outRootUsed = existsSync(command.outRoot) && readdirSync(command.outRoot).length > 0;
  // Counted, never opened: the number of case files in each authorised folder.
  const counts = Object.fromEntries(G4E.folders.map((d) => [d.toUpperCase(), existsSync(join(H, d)) ? readdirSync(join(H, d)).filter((f) => f.endsWith('.json')).length : null]));
  const checks = {
    label: args.label === (CONTINUATION ? G4E_CONTINUATION.label : G4E.label),
    casesExactlyAhALh: JSON.stringify([...command.cases].sort()) === JSON.stringify(want),
    noAhB: !command.cases.some((d) => d.includes(G4E.forbidden)),
    outRoot: command.outRoot === join(H, 'runs', 'g4e'),
    noOnly: command.only === null,
    ...(CONTINUATION ? {} : { withinG4eCap: command.lanes * Number(command.laneCapUsd) <= G4E.capUsd + 1e-9 }),
    ...(CONTINUATION ? continuationChecks(startedLanes) : { once: startedLanes.length === 0 && !outRootUsed }),
    surrogateIsDevelopment: surrogate.length > 0 && surrogate.every((d) => !profileLib.isHoldoutPath(d) && /validation[\\/]dev(?:[\\/]|$)/iu.test(d) && existsSync(d)),
  };
  g4e = { authority: G4E.authority, checks, counts, surrogate, pass: Object.values(checks).every(Boolean) };
}
/** The continuation's checks (G4E_CONTINUATION above). Counts and money only: no case id is read into the record. */
function continuationChecks(startedLanes) {
  const prior = [1, 2].map((i) => readJson(join(SPEND_ROOT, 'lanes', `${G4E_CONTINUATION.of}-L${i}`, 'paid', 'spend-state.json')));
  const settled = prior.reduce((s, p) => s + Number(p?.settledUsd ?? NaN), 0);
  const priorRecord = readJson(profileLib.preflightRecordPath(SPEND_ROOT, G4E_CONTINUATION.of));
  const strip = (c) => { const { label, laneCapUsd, ...rest } = c ?? {}; return JSON.stringify(rest); };
  const finished = existsSync(command.outRoot) ? readdirSync(command.outRoot).map((d) => join(command.outRoot, d))
    .filter((p) => existsSync(join(p, 'started.json')) && existsSync(join(p, 'summary.json'))).length : -1;
  const laneCap = Number(command.laneCapUsd);
  g4eMoney = { priorSettledUsd: Number(settled.toFixed(6)), remainingUsd: Number((G4E_CONTINUATION.capUsd - settled).toFixed(6)),
    laneRemainderUsd: prior.map((p) => Number((G4E_CONTINUATION.laneCapUsd - Number(p?.settledUsd)).toFixed(6))), finishedKept: finished };
  return {
    priorLanesClosed: prior.every((p) => p?.closed === true && p?.mode === 'paid'),
    priorPreflightPassed: priorRecord?.pass === true,
    sameOptionsAsG4e: priorRecord?.command !== undefined && strip(priorRecord.command) === strip(command),
    withinRemainingG4eCap: Number.isFinite(settled) && command.lanes * laneCap <= G4E_CONTINUATION.capUsd - settled + 1e-9,
    withinOriginalLaneRemainders: prior.every((p) => laneCap <= G4E_CONTINUATION.laneCapUsd - Number(p?.settledUsd) + 1e-9),
    keepsExactlyTheFinished: finished === G4E_CONTINUATION.kept,
    once: startedLanes.every((d) => d.toLowerCase().startsWith(`${G4E_CONTINUATION.of}-l`)) && startedLanes.length === 2,
  };
}
if (holdout && !G4E_ON) {
  // Never opened. A holdout lane cannot be preflighted on its own cases: the record fails, and the paid command stays refused.
  const before = paidStates(ownLanes);
  const assertions = profileLib.evaluatePreflight({ command, main: null, tinyCap: null, tinyCeiling: null, spend: { paidStates: before.states, paidStateDigestBefore: before.digest, paidStateDigestAfter: before.digest }, repo: repo(), template: null });
  await finish({ ...base(), template: { name: command.template }, note: 'HOLDOUT_NOT_OPENED', assertions, pass: false }, []);
}
const candidates = [];
for (const dir of (G4E_ON ? g4e.surrogate : String(args.cases).split(','))) {
  const walk = (p) => { if (statSync(p).isDirectory()) for (const f of readdirSync(p).sort()) walk(join(p, f)); else if (p.endsWith('.json')) { const c = readJson(p); if (c?.schema === 'ISR01_CASE_V1') candidates.push({ id: c.id, turns: c.conversations.reduce((s, cv) => s + cv.turns.length, 0) }); } };
  walk(dir);
}
const selection = candidates.filter((c) => command.only === null || command.only.includes(c.id)).sort((a, b) => a.turns - b.turns || a.id.localeCompare(b.id));
if (selection.length === 0) stop('the selection holds no case');
const chosen = args['preflight-case'] ? selection.find((c) => c.id === args['preflight-case']) : selection[0];
if (!chosen) stop('--preflight-case is not a case of the selection');

/** The command as written, with ONLY what a free run must change: the mode, where it writes, and the one case. */
const runBatch = (name, overrides = {}, drop = []) => {
  const o = { ...Object.fromEntries(BATCH.filter((k) => args[k] !== undefined).map((k) => [k, args[k]])), ...(G4E_ON ? { cases: g4e.surrogate.join(',') } : {}), 'out-root': join(pfOut, name), only: chosen.id, 'state-root': join(stateRoot, name), ...overrides };
  for (const k of drop) delete o[k];
  const r = node('isr-batch.mjs', ['--simulated', ...Object.entries(o).map(([k, v]) => `--${k}=${v}`)]);
  writeFileSync(join(pfOut, `${name}.log`), `${r.stdout ?? ''}\n${r.stderr ?? ''}`);
  const root = join(pfOut, name);
  const dirs = existsSync(root) ? readdirSync(root).map((d) => join(root, d)).filter((d) => statSync(d).isDirectory() && existsSync(join(d, 'started.json'))) : [];
  const dir = dirs.length === 1 ? dirs[0] : null;
  const logs = existsSync(root) ? readdirSync(root).filter((f) => /^batch-.*\.json$/u.test(f)).sort() : [];
  const batchLog = logs.length ? readJson(join(root, logs.at(-1))) : null;
  const lane = batchLog?.results?.[0]?.lane ?? 1;
  return { code: r.status, dir, batchLog, started: dir && readJson(join(dir, 'started.json')), summary: dir && readJson(join(dir, 'summary.json')), understanding: dir && readJson(join(dir, 'understanding.json')),
    calls: dir && readJson(join(dir, 'calls.json')), spendState: readJson(join(stateRoot, name, `${args.label}-L${lane}`, 'simulated', 'spend-state.json')) };
};
mkdirSync(pfOut, { recursive: true });
const before = paidStates(ownLanes);
say(`command ${hash.slice(0, 12)}: ${command.architecture} / ${command.profile}${command.episodeClose ? ' / episode close' : ''}; lanes ${command.lanes} x USD ${command.laneCapUsd}; ceiling USD ${command.caseCeilingUsd}; template ${command.template}; case ${chosen.id} (${chosen.turns} turns) of ${selection.length}`);
say('1/3 tiny lane cap (the guard must refuse) ...');
const tinyCap = runBatch('tiny-cap', { 'lane-cap-usd': TINY_CAP_USD }, ['episode-close', 'episode-silence-ms']);
say('2/3 tiny per-case ceiling (the runner must refuse) ...');
const tinyCeiling = runBatch('tiny-ceiling', { 'case-ceiling-usd': TINY_CEILING_USD }, ['episode-close', 'episode-silence-ms']);
say('3/3 the command itself, simulated ...');
const main = runBatch('main');
const after = paidStates(ownLanes);
const dbs = [tinyCap, tinyCeiling, main].map((r) => r.started?.db).filter((d) => typeof d === 'string');
const files = migrationFiles();
const inspected = main.started?.db ? await inspectDatabase(main.started.db, command.dbPort).catch((e) => ({ error: e.message })) : { error: 'no run database' };
const template = { name: args.template, port: command.dbPort, migrationFiles: { count: files.count, last: files.last }, probe: inspected.probe ?? null, fingerprint: inspected.fingerprint ?? null, ...(inspected.error ? { error: inspected.error } : {}) };
const now = repo();
// G4-E: the run-side assertions read the surrogate the runs executed (development only); the record keeps the holdout command.
const evaluated = G4E_ON ? { ...command, cases: g4e.surrogate.map((d) => d.toLowerCase()), outRoot: pfOut.toLowerCase() } : command;
const assertions = profileLib.evaluatePreflight({ command: evaluated, main, tinyCap: { ...tinyCap, capUsd: Number(TINY_CAP_USD) }, tinyCeiling: { ...tinyCeiling, ceilingUsd: Number(TINY_CEILING_USD) },
  spend: { paidStates: after.states, paidStateDigestBefore: before.digest, paidStateDigestAfter: after.digest }, repo: now, template });
if (CONTINUATION) assertions.push({ id: 'G4E_CONTINUATION_AUTHORIZED_ONCE', pass: g4e.pass, expected: { label: G4E_CONTINUATION.label, of: G4E_CONTINUATION.of, cases: 'AH1-A + LH1 only (never AH1-B)', outRoot: 'validation\holdout\runs\g4e, the finished runs kept', kept: G4E_CONTINUATION.kept, only: 'none', options: 'g4e-arc1 unchanged but label and lane cap', money: 'lanes x lane cap <= 3.00 - g4e-arc1 settled; lane cap <= each original lane remainder' }, observed: { ...g4e.checks, ...g4eMoney } });
else if (G4E_ON) assertions.push({ id: 'G4E_HOLDOUT_AUTHORIZED_ONCE', pass: g4e.pass, expected: { label: G4E.label, cases: 'AH1-A + LH1 only (never AH1-B)', outRoot: 'validation\\holdout\\runs\\g4e, empty', only: 'none', capUsd: G4E.capUsd, once: 'no g4e lane ever started' }, observed: g4e.checks });
const stamp = profileLib.stampOf(command.profile);
await finish({ ...base(), ...now, template, ...(G4E_ON ? { g4e: { authority: g4e.authority, holdoutNotOpened: true, holdoutCaseFiles: g4e.counts, surrogate: g4e.surrogate } } : {}), preflightCase: chosen.id, selection: selection.length, profile: stamp.profile, acceptanceGrade: stamp.acceptanceGrade, disabled: stamp.disabled.map((d) => ({ path: d.path, roles: d.roles, switch: d.switch })),
  runs: { out: pfOut, exit: { main: main.code, tinyCap: tinyCap.code, tinyCeiling: tinyCeiling.code } },
  requests: main.summary ? Object.fromEntries(Object.entries(main.summary.byRole ?? {}).map(([k, v]) => [k, v.requests])) : null,
  assertions, pass: assertions.length > 0 && assertions.every((a) => a.pass) }, dbs);
