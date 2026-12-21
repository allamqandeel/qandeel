// INTEL-SEMANTIC-REVIEW-01 - the preflight rule and the evaluation profiles as a node test. No provider, no network, no
// database, no key, and NO paid invocation: the admission of a paid command is a pure function (isr-profile.cjs admitPaid /
// admitPaidLaunch) that isr-batch.mjs and isr-launch.mjs call before anything is read or sent, so it is tested as a function
// on records and commands, and the two scripts are checked to call it BEFORE the key is read or a run is spawned.
//   node --test scripts/intel-semantic-review-01/isr-preflight.test.mjs
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import lib from './isr-profile.cjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const HEAD = 'a'.repeat(40);
const FP = 'f'.repeat(32);
const DEV = 'E:\\QANDEEL_REPORTS\\INTEL-SEMANTIC-REVIEW-01\\validation\\dev\\AD';
const OUT = 'E:\\QANDEEL_REPORTS\\INTEL-SEMANTIC-REVIEW-01\\runs\\X\\AD';
const paidArgs = (over = {}) => ({ label: 'x-ad', cases: DEV, only: 'ad-043', lanes: '1', 'lane-cap-usd': '1.00', 'case-ceiling-usd': '0.50', template: 'isr_tpl_s2', 'db-port': '55640', 'out-root': OUT, stage2: 'active', ...over });
const run = (script, args) => spawnSync(process.execPath, [join(HERE, script), ...args], { encoding: 'utf8', timeout: 60_000 });

/** The artefacts a simulated run of `command` writes when everything is as asked (the shapes isr-replay.ts writes). */
function artefacts(command, { executed = command } = {}) {
  const active = executed.architecture === 'STAGE2_ACTIVE'; const topicOnly = executed.profile === 'topic-only';
  const roles = { QUERY_EMBEDDING: 7, LUNA_REPLY: 7, CU_SEGMENTATION: 14, ...(active ? { INTERPRETATION: 7, CONSOLIDATION: 2 } : { FOCUS_RESOLUTION: 7, THREAD_ESTABLISHMENT: 3, THREAD_CONTINUITY: 2 }),
    ...(topicOnly ? {} : { PERSONAL_UNDERSTANDING_CAPTURE: 6, HYPOTHESIS_INTENT_EXTRACTION: 6 }) };
  let n = 0; const calls = Object.entries(roles).flatMap(([role, k]) => Array.from({ length: k }, () => ({ n: (n += 1), role, usd: 0.0001 })));
  const stamp = lib.stampOf(executed.profile);
  const modes = Object.entries(lib.expectedModes(executed)).map(([responsibility, mode]) => ({ responsibility, mode }));
  const summary = { caseId: 'ad-043', mode: 'simulated', architecture: executed.architecture, profile: stamp.profile, disabled: stamp.disabled, profileEnforcement: { captureComposed: !topicOnly, violations: [] },
    consolidationWorker: { switch: active ? 'on' : 'off' }, guard: { mode: 'simulated', capUsd: Number(command.laneCapUsd), ceilingUsd: Number(command.caseCeilingUsd), selfTestAllBlocked: true, blocked: {} },
    ...(command.episodeClose ? { episodeClose: { silenceMs: command.episodeSilenceMs ?? 300000, conversations: [{ conversation: 'C1', waitedMs: 60000, episodes: 1, closedEpisodes: 1, episodeWork: 1 }] } } : {}),
    turns: 7, replayed: 7, failedTurns: 0, usd: 0.01, byRole: Object.fromEntries(Object.entries(roles).map(([k, v]) => [k, { requests: v, refused: 0 }])) };
  const work = [{ scope_kind: 'TOPIC', trigger: 'SIGNAL', state: 'DONE', attempts: 1, n: 1 }, ...(command.episodeClose ? [{ scope_kind: 'EPISODE', trigger: 'EPISODE_BOUNDARY', state: 'DONE', attempts: 1, n: 1 }] : [])];
  return {
    command,
    main: { started: { mode: 'simulated', head: HEAD, clean: true, ceilingUsd: Number(command.caseCeilingUsd) }, summary, calls, batchLog: { architecture: executed.architecture },
      understanding: { activationModes: active ? modes : [], ...(active ? { stage2: { modes, consolidationWork: work } } : {}) },
      spendState: { schema: 'ISR01_SPEND_STATE_V1', mode: 'simulated', capUsd: Number(command.laneCapUsd), settledUsd: 0.01, attempts: [] } },
    tinyCap: { capUsd: 0.000001, summary: { guard: { blocked: { 'fetch:cost-cap': 30 } } }, spendState: { capUsd: 0.000001, settledUsd: 0 } },
    tinyCeiling: { ceilingUsd: 0.0001, summary: { guard: { ceilingUsd: 0.0001 }, usd: 0.0003 }, calls: [{ n: 1, role: 'LUNA_REPLY' }, { n: null, role: 'CU_SEGMENTATION', refusedByCeiling: true }] },
    spend: { paidStates: [{ lane: true, closed: true, capUsd: 3, settledUsd: 0.7, own: false }, { lane: false, closed: false, capUsd: 30, settledUsd: 20.5, own: false }], paidStateDigestBefore: 'd', paidStateDigestAfter: 'd' },
    repo: { head: HEAD, clean: true },
    template: { name: command.template, migrationFiles: { count: 273, last: '0273_x.sql' }, probe: { file: '0273_x.sql', objects: 3, missing: [] }, fingerprint: FP },
  };
}
const verdict = (a) => Object.fromEntries(lib.evaluatePreflight(a).map((x) => [x.id, x.pass]));
const failed = (a) => Object.entries(verdict(a)).filter(([, pass]) => !pass).map(([id]) => id).sort();
const recordOf = (command, a = artefacts(command)) => { const assertions = lib.evaluatePreflight(a); return { schema: lib.PREFLIGHT_SCHEMA, kind: 'BATCH', at: '2026-12-18T00:00:00.000Z', mode: 'simulated', command, commandHash: lib.commandHash(command), head: HEAD, clean: true, template: a.template, assertions, pass: assertions.every((x) => x.pass) }; };

test('options are read strictly: a digit in a name is read, and an unknown, unreadable or repeated option is an error', () => {
  assert.deepEqual(lib.readOptions(['--stage2=active', '--paid'], ['stage2', 'paid']), { args: { stage2: 'active', paid: true } });
  assert.match(lib.readOptions(['--stage3=active'], ['stage2']).error, /unknown option --stage3/u);
  assert.match(lib.readOptions(['stage2=active'], ['stage2']).error, /unreadable argument/u);
  assert.match(lib.readOptions(['--Stage2=active'], ['stage2']).error, /unreadable argument/u);
  assert.match(lib.readOptions(['--stage2=active', '--stage2=active'], ['stage2']).error, /given twice/u);
});

test('the scripts refuse what they cannot read, before doing anything (free invocations only)', () => {
  // isr-score.mjs read option names as letters only: an option with a digit became a stray key and was ignored.
  const score = run('isr-score.mjs', ['--runs=x', '--cases=y', '--out=z', '--stage2=active']);
  assert.equal(score.status, 2); assert.match(score.stderr, /unknown option --stage2/u);
  assert.equal(run('isr-score.mjs', ['--runs=x', '--cases=y', '--out=z', 'holdout']).status, 2);
  const launch = run('isr-launch.mjs', ['--simulated', '--case=C:\\nowhere.json', '--stage3=active']);
  assert.equal(launch.status, 2); assert.match(launch.stderr, /unknown option --stage3; nothing was sent/u);
  assert.match(run('isr-launch.mjs', ['--simulated', '--simulated']).stderr, /given twice/u);
  const batch = run('isr-batch.mjs', ['--simulated', '--label=t', '--cases=x', '--out-root=y', '--template=isr_t', '--case-ceiling-usd=0.50', '--stage2x=active']);
  assert.equal(batch.status, 2); assert.match(batch.stderr, /unknown option --stage2x/u);
  assert.match(run('isr-batch.mjs', ['--simulated', '--label=t', '--cases=x', '--out-root=y', '--template=isr_t', '--case-ceiling-usd=0.50', '--profile=topic-only']).stderr, /topic-only needs --stage2=active/u);
  assert.match(run('isr-cost-by-responsibility.mjs', ['x', '--outt=y']).stderr, /unknown or unreadable option/u);
  // G4-E (PO 2026-12-21): the surrogate admission exists only for the holdout command; a development command naming it is
  // refused before anything runs.
  const g4e = run('isr-preflight.mjs', ['--label=t', '--cases=E:\\QANDEEL_REPORTS\\INTEL-SEMANTIC-REVIEW-01\\validation\\dev\\ad', '--out-root=E:\\QANDEEL_REPORTS\\INTEL-SEMANTIC-REVIEW-01\\runs\\t',
    '--template=isr_t', '--case-ceiling-usd=0.20', '--lanes=1', '--lane-cap-usd=0.10', '--g4e-surrogate=E:\\QANDEEL_REPORTS\\INTEL-SEMANTIC-REVIEW-01\\validation\\dev\\ad']);
  assert.equal(g4e.status, 2); assert.match(g4e.stderr, /--g4e-surrogate is only for the G4-E holdout command/u);
});

test('the command hash is the command: the same whatever the order, different when any option that matters differs', () => {
  const base = lib.normaliseBatchCommand(paidArgs());
  const reordered = lib.normaliseBatchCommand(Object.fromEntries(Object.entries(paidArgs()).reverse()));
  assert.equal(lib.commandHash(reordered), lib.commandHash(base));
  assert.equal(base.architecture, 'STAGE2_ACTIVE'); assert.equal(base.profile, 'integrated');
  const seen = new Set([lib.commandHash(base)]);
  for (const over of [{ stage2: undefined }, { profile: 'topic-only' }, { template: 'isr_tpl_s3' }, { 'lane-cap-usd': '2.00' }, { 'case-ceiling-usd': '0.60' }, { only: 'ad-014' }, { only: undefined }, { lanes: '2' },
    { 'episode-close': 'silence' }, { 'episode-close': 'silence', 'episode-silence-ms': '60000' }, { 'out-root': `${OUT}2` }, { label: 'y-ad' }, { 'db-port': '55630' }, { cases: `${DEV}\\..\\LD` }]) {
    const h = lib.commandHash(lib.normaliseBatchCommand(paidArgs(over)));
    assert.ok(!seen.has(h), `a command differing in ${JSON.stringify(over)} has its own hash`); seen.add(h);
  }
});

test('a preflight whose artefacts are what was asked passes every assertion (LEGACY, ACTIVE integrated, ACTIVE topic-only with the episode boundary)', () => {
  for (const over of [{ stage2: undefined }, {}, { profile: 'topic-only', 'episode-close': 'silence', 'episode-silence-ms': '60000' }]) {
    const command = lib.normaliseBatchCommand(paidArgs(over));
    assert.deepEqual(failed(artefacts(command)), [], JSON.stringify(over));
  }
  const ids = lib.evaluatePreflight(artefacts(lib.normaliseBatchCommand(paidArgs({ 'episode-close': 'silence' })))).map((x) => x.id);
  for (const id of ['RUN_COMPLETED_SIMULATED', 'ARCHITECTURE_EXECUTED', 'PROFILE_EXECUTED', 'RESPONSIBILITY_MODES', 'PROVIDER_ROLES', 'CONSOLIDATION_WORKER_RAN', 'EPISODE_BOUNDARY_CROSSED', 'GUARD_ARMED',
    'GUARD_REFUSES_OVER_LANE_CAP', 'RUN_REFUSES_OVER_CASE_CEILING', 'TOTAL_CAP_RESPECTED', 'PAID_STATE_UNTOUCHED', 'CASES_DEVELOPMENT_NOT_HOLDOUT', 'HEAD_RECORDED', 'WORKING_TREE_CLEAN', 'TEMPLATE_RECORDED']) assert.ok(ids.includes(id), id);
});

test('STEP A: requested ACTIVE, executed LEGACY -> the preflight FAILS on the artefacts (architecture, modes, roles, worker)', () => {
  const command = lib.normaliseBatchCommand(paidArgs());
  const legacy = lib.normaliseBatchCommand(paidArgs({ stage2: undefined }));
  const f = failed(artefacts(command, { executed: legacy }));
  for (const id of ['ARCHITECTURE_EXECUTED', 'RESPONSIBILITY_MODES', 'PROVIDER_ROLES', 'CONSOLIDATION_WORKER_RAN']) assert.ok(f.includes(id), `${id} fails`);
  const record = recordOf(command, artefacts(command, { executed: legacy }));
  assert.equal(record.pass, false);
  assert.match(lib.admitPaid({ record, command, head: HEAD, clean: true, templateFingerprint: FP }).why, /did not pass \(.*ARCHITECTURE_EXECUTED/u);
  // The reverse lie is caught too: requested LEGACY, executed ACTIVE.
  assert.ok(failed(artefacts(legacy, { executed: command })).includes('ARCHITECTURE_EXECUTED'));
});

test('a profile that did not hold fails: topic-only asked, the capture or the Reading path issued requests; integrated asked, the capture did not run', () => {
  const topic = lib.normaliseBatchCommand(paidArgs({ profile: 'topic-only' }));
  const integrated = lib.normaliseBatchCommand(paidArgs());
  const f = failed(artefacts(topic, { executed: integrated }));
  for (const id of ['PROFILE_EXECUTED', 'RESPONSIBILITY_MODES', 'PROVIDER_ROLES']) assert.ok(f.includes(id), `${id} fails`);
  const g = failed(artefacts(integrated, { executed: topic }));
  for (const id of ['PROFILE_EXECUTED', 'RESPONSIBILITY_MODES', 'PROVIDER_ROLES']) assert.ok(g.includes(id), `${id} fails`);
  // One stray request of a disabled role is enough.
  const a = artefacts(topic); a.main.summary.byRole.HYPOTHESIS_INTENT_EXTRACTION = { requests: 1, refused: 0 }; a.main.calls.push({ n: 999, role: 'HYPOTHESIS_INTENT_EXTRACTION' });
  assert.deepEqual(failed(a), ['PROVIDER_ROLES']);
  // A role nobody knows is not waved through.
  const b = artefacts(integrated); b.main.summary.byRole.SOMETHING_NEW = { requests: 1, refused: 0 }; b.main.calls.push({ n: 999, role: 'SOMETHING_NEW' });
  assert.deepEqual(failed(b), ['PROVIDER_ROLES']);
});

test('the spend guard: armed with the stated cap and ceiling, and its REFUSAL is detected (or its absence is)', () => {
  const command = lib.normaliseBatchCommand(paidArgs());
  const notArmed = artefacts(command); notArmed.main.spendState.capUsd = 30; notArmed.main.summary.guard.capUsd = 30;
  assert.deepEqual(failed(notArmed), ['GUARD_ARMED']);
  const wrongCeiling = artefacts(command); wrongCeiling.main.started.ceilingUsd = 5;
  assert.deepEqual(failed(wrongCeiling), ['GUARD_ARMED']);
  const noRefusal = artefacts(command); noRefusal.tinyCap.summary.guard.blocked = {};
  assert.deepEqual(failed(noRefusal), ['GUARD_REFUSES_OVER_LANE_CAP']);
  const overspent = artefacts(command); overspent.tinyCap.spendState.settledUsd = 0.01;
  assert.deepEqual(failed(overspent), ['GUARD_REFUSES_OVER_LANE_CAP']);
  const noCeilingRefusal = artefacts(command); noCeilingRefusal.tinyCeiling.calls = [{ n: 1, role: 'LUNA_REPLY' }];
  assert.deepEqual(failed(noCeilingRefusal), ['RUN_REFUSES_OVER_CASE_CEILING']);
  const missing = artefacts(command); missing.tinyCap = null; missing.tinyCeiling = null;
  assert.deepEqual(failed(missing), ['GUARD_REFUSES_OVER_LANE_CAP', 'RUN_REFUSES_OVER_CASE_CEILING']);
});

test('the cumulative USD 37.00 cap, the paid states, the development set, the head, the tree and the template', () => {
  const command = lib.normaliseBatchCommand(paidArgs());
  const full = artefacts(command); full.spend.paidStates[1].settledUsd = 35.9; // 0.7 + 35.9 + 1.00 > 37.00
  assert.deepEqual(failed(full), ['TOTAL_CAP_RESPECTED']);
  const openLane = artefacts(command); openLane.spend.paidStates.push({ lane: true, closed: false, capUsd: 34, settledUsd: 0, own: false }); // an open lane counts at its cap (USD 34 crosses the 37.00 cap)
  assert.deepEqual(failed(openLane), ['TOTAL_CAP_RESPECTED']);
  const closedOwn = artefacts(command); closedOwn.spend.paidStates.push({ lane: true, closed: true, capUsd: 1, settledUsd: 0.2, own: true });
  assert.deepEqual(failed(closedOwn), ['TOTAL_CAP_RESPECTED']);
  const touched = artefacts(command); touched.spend.paidStateDigestAfter = 'e';
  assert.deepEqual(failed(touched), ['PAID_STATE_UNTOUCHED']);
  const holdout = lib.normaliseBatchCommand(paidArgs({ cases: 'E:\\QANDEEL_REPORTS\\INTEL-SEMANTIC-REVIEW-01\\validation\\holdout\\AD' }));
  assert.ok(failed(artefacts(holdout)).includes('CASES_DEVELOPMENT_NOT_HOLDOUT'));
  const elsewhere = lib.normaliseBatchCommand(paidArgs({ cases: 'E:\\somewhere\\cases' }));
  assert.ok(failed(artefacts(elsewhere)).includes('CASES_DEVELOPMENT_NOT_HOLDOUT'));
  const dirty = artefacts(command); dirty.repo.clean = false;
  assert.deepEqual(failed(dirty), ['WORKING_TREE_CLEAN']);
  const otherHead = artefacts(command); otherHead.main.started.head = 'b'.repeat(40);
  assert.deepEqual(failed(otherHead), ['HEAD_RECORDED']);
  const stale = artefacts(command); stale.template.probe.missing = ['FUNCTION:public.x'];
  assert.deepEqual(failed(stale), ['TEMPLATE_RECORDED']);
});

test('PAID WITHOUT A MATCHING PASSING PREFLIGHT IS REFUSED: no record, a failing one, another command, another head, a dirty tree, another template', () => {
  const command = lib.normaliseBatchCommand(paidArgs());
  const record = recordOf(command);
  assert.equal(record.pass, true);
  const admit = (over = {}) => lib.admitPaid({ record, command, head: HEAD, clean: true, templateFingerprint: FP, ...over });
  assert.deepEqual(admit(), { ok: true, commandHash: record.commandHash });
  assert.match(admit({ record: null }).why, /no preflight record/u);
  assert.match(admit({ record: { ...record, schema: 'X' } }).why, /not an ISR01_PREFLIGHT_V1/u);
  assert.match(admit({ record: { ...record, pass: false } }).why, /did not pass/u);
  assert.match(admit({ record: { ...record, assertions: record.assertions.map((a, i) => (i === 3 ? { ...a, pass: false } : a)) } }).why, /did not pass \(RESPONSIBILITY_MODES\)/u, 'pass:true over a failed assertion is not believed');
  assert.match(admit({ record: { ...record, assertions: [] } }).why, /did not pass/u);
  assert.match(admit({ record: { ...record, mode: 'paid' } }).why, /simulated/u);
  // The paid command differs from the preflighted one in ONE option: refused (lane 1 of Step A is this case).
  for (const over of [{ stage2: undefined }, { profile: 'topic-only' }, { 'lane-cap-usd': '3.00' }, { 'case-ceiling-usd': '1.00' }, { only: undefined }, { template: 'isr_tpl_s3' }, { 'episode-close': 'silence' }, { lanes: '2' }]) {
    assert.match(admit({ command: lib.normaliseBatchCommand(paidArgs(over)) }).why, /different command/u, JSON.stringify(over));
  }
  assert.match(admit({ record: { ...record, command: { ...record.command, profile: 'topic-only' } } }).why, /different command/u, 'a record edited by hand no longer matches its own hash');
  assert.match(admit({ head: 'b'.repeat(40) }).why, /head/u);
  assert.match(admit({ clean: false }).why, /uncommitted/u);
  assert.match(admit({ templateFingerprint: 'e'.repeat(32) }).why, /template database changed/u);
  assert.match(admit({ templateFingerprint: null }).why, /template database changed/u);
  assert.match(lib.admitPaid({ record: { ...record, kind: 'JUDGE' }, command, head: HEAD, clean: true, templateFingerprint: FP }).why, /kind JUDGE/u);
});

test('each paid launch is bound to the same record: another mode, profile, cap, case or state is refused', () => {
  const command = lib.normaliseBatchCommand(paidArgs({ profile: 'topic-only', 'episode-close': 'silence' }));
  const record = recordOf(command);
  const spendRoot = 'E:\\QANDEEL_REPORTS\\INTEL-SEMANTIC-REVIEW-01\\spend';
  const launch = { template: 'isr_tpl_s2', dbPort: '55640', ceilingUsd: '0.50', laneCapUsd: '1.00', architecture: 'STAGE2_ACTIVE', profile: 'topic-only', episodeClose: 'silence', episodeSilenceMs: null, outRoot: OUT,
    casePath: `${DEV}\\ad-043.json`, caseId: 'ad-043', spendRoot, stateDir: `${spendRoot}\\lanes\\x-ad-L1` };
  const admit = (over = {}, more = {}) => lib.admitPaidLaunch({ record, head: HEAD, clean: true, launch: { ...launch, ...over }, ...more });
  assert.deepEqual(admit(), { ok: true });
  assert.match(admit({ architecture: 'LEGACY' }).why, /--stage2/u);
  assert.match(admit({ profile: 'integrated' }).why, /--profile/u);
  assert.match(admit({ episodeClose: null }).why, /--episode-close/u);
  assert.match(admit({ laneCapUsd: '5.00' }).why, /--lane-cap-usd/u);
  assert.match(admit({ ceilingUsd: '5.00' }).why, /--ceiling-usd/u);
  assert.match(admit({ template: 'isr_tpl' }).why, /--template/u);
  assert.match(admit({ casePath: 'E:\\QANDEEL_REPORTS\\INTEL-SEMANTIC-REVIEW-01\\validation\\holdout\\AD\\h.json' }).why, /not in the preflighted --cases/u);
  assert.match(admit({ caseId: 'ad-014', casePath: `${DEV}\\ad-014.json` }).why, /--only/u);
  assert.match(admit({ stateDir: `${spendRoot}\\lanes\\other-L1` }).why, /not a lane of the preflighted label/u);
  assert.match(admit({ stateDir: `${spendRoot}\\lanes\\x-ad-L2` }).why, /not a lane/u, 'one lane was preflighted');
  assert.match(admit({}, { head: 'b'.repeat(40) }).why, /head/u);
  assert.match(admit({}, { clean: false }).why, /uncommitted/u);
  assert.match(lib.admitPaidLaunch({ record: { ...record, pass: false }, head: HEAD, clean: true, launch }).why, /did not pass/u);
  assert.match(lib.admitPaidLaunch({ record: null, head: HEAD, clean: true, launch }).why, /no batch preflight record/u);
});

test('the paid paths call the admission BEFORE the key is read, a directory is made or a run is spawned (nothing can be sent first)', () => {
  const launch = readFileSync(join(HERE, 'isr-launch.mjs'), 'utf8');
  const gate = launch.indexOf("if (!admitted.ok) refuse(`PREFLIGHT:");
  assert.ok(gate > 0 && gate < launch.indexOf('readFileSync(KEY_FILE'), 'isr-launch.mjs: the preflight admission precedes the key');
  assert.ok(launch.indexOf('readFileSync(KEY_FILE') < launch.indexOf("node(mode === 'simulated' ? [GUARD, SIMULATED] : [GUARD], [join(HERE, 'isr-judge.mjs')]"), 'isr-launch.mjs: the judge runs after it too');
  assert.equal(launch.split('readFileSync(KEY_FILE').length, 2, 'the key is read in one place only');
  const batch = readFileSync(join(HERE, 'isr-batch.mjs'), 'utf8');
  const admitted = batch.indexOf("if (!admitted.ok) stop(`PREFLIGHT:");
  assert.ok(admitted > 0 && admitted < batch.indexOf('mkdirSync(outRoot') && admitted < batch.indexOf('const p = spawn('), 'isr-batch.mjs: the preflight admission precedes every launch');
  assert.match(batch, /`--preflight=\$\{recordPath\}`/u, 'every paid launch is handed the record');
  // The record a paid command reads is the one beside the lanes, never a path the operator names.
  assert.ok(!/args\['preflight/u.test(batch) && !batch.includes("'preflight'"), 'isr-batch.mjs takes no preflight option');
});

test('the topic-only profile is stamped, limited and never acceptance grade; its scorer never mixes profiles and never reports zero for what it did not measure', () => {
  const topic = lib.stampOf('topic-only'); const integrated = lib.stampOf('integrated');
  assert.equal(integrated.acceptanceGrade, true); assert.equal(topic.acceptanceGrade, false);
  assert.deepEqual(topic.disabled.map((d) => d.path), ['PERSONAL_UNDERSTANDING_CAPTURE', 'READING_FORMATION']);
  assert.deepEqual(lib.disabledRoles('topic-only'), ['PERSONAL_UNDERSTANDING_CAPTURE', 'HYPOTHESIS_EVIDENCE_ASSOCIATION', 'HYPOTHESIS_INTENT_EXTRACTION', 'HYPOTHESIS_CANDIDATE_GENERATION']);
  assert.ok(topic.limitations.length >= 5 && /never substitutes/u.test(topic.limitations[0]));
  assert.equal(lib.profileOfSummary({}), 'integrated', 'a run with no stamp predates profiles');
  assert.throws(() => lib.stampOf('cheap'));

  const dir = mkdtempSync(join(tmpdir(), 'isr-profile-'));
  try {
    const cases = join(dir, 'cases'); const runs = join(dir, 'runs'); mkdirSync(cases); mkdirSync(runs);
    const theCase = (id) => ({ schema: 'ISR01_CASE_V1', id, set: 'T', categories: ['C-01'], timeZone: 'UTC', conversations: [{ id: 'C1', turns: [{ id: 't1', text: 'synthetic' }] }], expected: { topics: [], units: [] } });
    const writeRun = (id, profile) => {
      const d = join(runs, `0-${id}`); mkdirSync(d);
      writeFileSync(join(cases, `${id}.json`), JSON.stringify(theCase(id)));
      writeFileSync(join(d, 'started.json'), JSON.stringify({ caseId: id, head: HEAD }));
      writeFileSync(join(d, 'summary.json'), JSON.stringify({ caseId: id, architecture: 'STAGE2_ACTIVE', ...(profile ? { profile } : {}), turns: 1, replayed: 1, usd: 0.01 }));
      writeFileSync(join(d, 'turns.json'), JSON.stringify([{ turn: 't1', userTurnId: 'u1', replyMs: 10 }]));
      writeFileSync(join(d, 'understanding.json'), JSON.stringify({ units: [], unitResults: [], threads: [], establishmentEvidence: [], executions: [], memories: [{ id: 'm' }], readings: [] }));
    };
    const score = (extra = []) => { const out = join(dir, 'score.json'); const r = run('isr-score.mjs', [`--runs=${runs}`, `--cases=${cases}`, `--out=${out}`, ...extra]); return { r, result: r.status === 0 ? JSON.parse(readFileSync(out, 'utf8')) : null }; };
    writeRun('syn-a', 'topic-only');
    const only = score();
    assert.equal(only.r.status, 0, only.r.stderr);
    assert.equal(only.result.profile, 'topic-only'); assert.equal(only.result.acceptanceGrade, false);
    assert.deepEqual(only.result.disabled.map((d) => d.path), ['PERSONAL_UNDERSTANDING_CAPTURE', 'READING_FORMATION']);
    assert.ok(only.result.limitations.length >= 5);
    for (const k of ['A1-K1_same_conversation_knowledge', 'memoriesFormed', 'readings']) assert.equal(only.result.all[k], lib.NOT_MEASURED_TOPIC_ONLY, `all.${k}`);
    assert.equal(only.result.cases[0].memories, lib.NOT_MEASURED_TOPIC_ONLY, 'a Memory row present in the database is still not a measure');
    assert.equal(only.result.cases[0].readings, lib.NOT_MEASURED_TOPIC_ONLY);
    writeRun('syn-b', undefined); // an integrated run beside it
    const mixed = score();
    assert.equal(mixed.r.status, 2); assert.match(mixed.r.stderr, /different evaluation profiles \(integrated, topic-only\)/u);
    const allowed = score(['--allow-mixed-profiles']);
    assert.equal(allowed.r.status, 0, allowed.r.stderr);
    assert.equal(allowed.result.profile, 'MIXED'); assert.equal(allowed.result.acceptanceGrade, false); assert.equal(allowed.result.all.comparable, false);
    assert.equal(allowed.result.all.memoriesFormed, 'NOT_COMPARABLE_MIXED_PROFILES');
    assert.equal(allowed.result.byProfile.integrated.memoriesFormed, 1); assert.equal(allowed.result.byProfile['topic-only'].memoriesFormed, lib.NOT_MEASURED_TOPIC_ONLY);
    // The cost table refuses the same mix.
    for (const id of ['syn-a', 'syn-b']) writeFileSync(join(runs, `0-${id}`, 'calls.json'), JSON.stringify([{ n: 1, role: 'LUNA_REPLY', usd: 0.001, httpStatus: 200, ms: 5 }]));
    assert.match(run('isr-cost-by-responsibility.mjs', [runs]).stderr, /different evaluation profiles/u);
    const cost = run('isr-cost-by-responsibility.mjs', [join(runs, '0-syn-a'), `--out=${join(dir, 'cost.json')}`]);
    assert.equal(cost.status, 0, cost.stderr);
    const table = JSON.parse(readFileSync(join(dir, 'cost.json'), 'utf8'));
    assert.equal(table.profile, 'topic-only'); assert.equal(table.acceptanceGrade, false); assert.equal(table.disabled.length, 2);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('the judge does not judge A1-K1 for a topic-only case: NOT_MEASURED_TOPIC_ONLY, no request for it (a local stub stands in for the guard and the provider)', () => {
  const dir = mkdtempSync(join(tmpdir(), 'isr-judge-'));
  try {
    const cases = join(dir, 'cases'); mkdirSync(cases);
    const stub = join(dir, 'stub.cjs');
    // No network: the stub IS fetch. It answers the name rubric and counts what it was asked.
    writeFileSync(stub, `const fs = require('node:fs'); let asked = [];
      globalThis.__ISR01_GUARD__ = true;
      globalThis.fetch = async (url, init) => { const name = JSON.parse(init.body).text.format.name; asked.push(name);
        const verdict = name === 'name_rubric' ? { names_subject: true, understandable_alone: true, person_language: true, follows_topic: true } : { available: true };
        return { ok: true, json: async () => ({ output: [{ content: [{ type: 'output_text', text: JSON.stringify(verdict) }] }] }) }; };
      process.on('exit', () => fs.writeFileSync(process.env.STUB_ASKED, JSON.stringify(asked)));`);
    const mk = (id, profile) => {
      const runDir = join(dir, `run-${id}`); mkdirSync(runDir);
      writeFileSync(join(cases, `${id}.json`), JSON.stringify({ schema: 'ISR01_CASE_V1', id, conversations: [{ id: 'C1', turns: [{ id: 't1', text: 'synthetic' }, { id: 't2', text: 'synthetic' }, { id: 't3', text: 'synthetic' }] }],
        expected: { topics: [], knowledge: [{ fact: 'a synthetic fact', turn: 't1' }] } }));
      writeFileSync(join(runDir, 'understanding.json'), JSON.stringify({ units: [], unitResults: [] }));
      writeFileSync(join(runDir, 'briefs.jsonl'), `${JSON.stringify({ conversation: 'C1', turn: 't3', input: 'synthetic', instructions: 'synthetic' })}\n`);
      return { caseId: id, profile, runDir, names: [{ thread: 'th', name: 'synthetic name', ref: null }] };
    };
    const judge = (rows) => {
      const score = join(dir, 'score.json'); const out = join(dir, 'judge.json'); const asked = join(dir, 'asked.json');
      writeFileSync(score, JSON.stringify({ schema: 'ISR01_SCORE_V1', cases: rows }));
      const r = spawnSync(process.execPath, ['--require', stub, join(HERE, 'isr-judge.mjs')], { encoding: 'utf8', timeout: 60_000,
        env: { ...process.env, ISR_JUDGE_SCORE: score, ISR_JUDGE_CASES: cases, ISR_JUDGE_OUT: out, STUB_ASKED: asked, OPENAI_API_KEY: 'sk-stub' } });
      assert.equal(r.status, 0, r.stderr);
      return { result: JSON.parse(readFileSync(out, 'utf8')), asked: JSON.parse(readFileSync(asked, 'utf8')) };
    };
    const topic = mk('syn-t', 'topic-only'); const integrated = mk('syn-i', 'integrated');
    const a = judge([topic]);
    assert.equal(a.result.profile, 'topic-only'); assert.equal(a.result.acceptanceGrade, false);
    assert.equal(a.result['A1-K1_knowledge_available_pct'], lib.NOT_MEASURED_TOPIC_ONLY);
    assert.equal(a.result.cases[0].knowledge, lib.NOT_MEASURED_TOPIC_ONLY);
    assert.deepEqual(a.result.k1, { judged: 0, available: 0, failed: 0, noBrief: 0, notMeasuredTopicOnlyCases: 1 });
    assert.deepEqual(a.asked, ['name_rubric'], 'the name is judged; no knowledge request was made');
    assert.equal(a.result['A1-N1_names_pass_pct'], 100);
    const b = judge([integrated]);
    assert.equal(b.result.profile, 'integrated'); assert.equal(b.result['A1-K1_knowledge_available_pct'], 100);
    assert.deepEqual(b.asked, ['name_rubric', 'knowledge_rubric']);
    const c = judge([topic, integrated]);
    assert.equal(c.result.profile, 'MIXED'); assert.equal(c.result.acceptanceGrade, false);
    assert.equal(c.result.k1.judged, 1); assert.equal(c.result.k1.notMeasuredTopicOnlyCases, 1);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

// ------------------------------------------------------------------------------------------------ ISR-01 Stage 3 (lane C)
test('Stage 3: stewardship is keyed only when asked (existing command hashes unchanged); asked, it is an expected mode and, across the episode boundary, a required role', () => {
  const plain = lib.normaliseBatchCommand(paidArgs());
  assert.equal('stewardship' in plain, false);
  assert.equal(lib.commandHash(plain), lib.commandHash(lib.normaliseBatchCommand(paidArgs())));
  const steward = lib.normaliseBatchCommand(paidArgs({ stewardship: 'active', 'episode-close': 'silence' }));
  assert.equal(steward.stewardship, 'ACTIVE');
  assert.notEqual(lib.commandHash(steward), lib.commandHash(plain));
  assert.equal(lib.expectedModes(steward).STEWARDSHIP, 'ACTIVE');
  assert.equal(lib.expectedModes(plain).STEWARDSHIP, undefined);
  // The stability window (24 h) means a replay never has to ask: the role is allowed, not required (ARCHITECTURE_EXECUTED
  // asserts that the application's worker ran).
  assert.equal(lib.expectedRoles(steward).present.includes(lib.STEWARDSHIP_ROLE), false);
  assert.equal(lib.expectedRoles(steward).absent.includes(lib.STEWARDSHIP_ROLE), false);
  assert.ok(lib.expectedRoles(plain).absent.includes(lib.STEWARDSHIP_ROLE));
  assert.ok(lib.KNOWN_ROLES.includes('STEWARDSHIP'));
  // F-2 (0284): the topic vectors' embeddings are a role of their own, forbidden wherever stewardship is.
  assert.ok(lib.KNOWN_ROLES.includes(lib.STEWARDSHIP_TOPIC_EMBEDDING_ROLE));
  assert.ok(lib.expectedRoles(plain).absent.includes(lib.STEWARDSHIP_TOPIC_EMBEDDING_ROLE));
  assert.equal(lib.expectedRoles(steward).absent.includes(lib.STEWARDSHIP_TOPIC_EMBEDDING_ROLE), false);
});

test('Stage 3: with stewardship ACTIVE the worker the application composed must have been observed running and idle; its request is allowed, never required', () => {
  const steward = lib.normaliseBatchCommand(paidArgs({ stewardship: 'active', 'episode-close': 'silence' }));
  const ran = { mode: 'ACTIVE', workerSwitch: 'on', workerComposed: true, observed: 1, byOutcome: { DONE: 1 }, signals: 1, asked: 0, acts: [], endIdle: true, runs: [] };
  const withSummary = (stewardship) => { const a = artefacts(steward); a.main.summary.stewardship = stewardship; return a; };
  assert.deepEqual(failed(withSummary(ran)), [], 'observed, idle, no STEWARDSHIP request (the 24 h window): passes');
  assert.deepEqual(failed(withSummary({ mode: 'ACTIVE', workerSwitch: 'on' })), ['ARCHITECTURE_EXECUTED'], 'a switch alone proves nothing ran');
  assert.deepEqual(failed(withSummary({ ...ran, workerComposed: false })), ['ARCHITECTURE_EXECUTED']);
  assert.deepEqual(failed(withSummary({ ...ran, observed: 0 })), ['ARCHITECTURE_EXECUTED'], 'no run after the episodes closed');
  assert.deepEqual(failed(withSummary({ ...ran, endIdle: false })), ['ARCHITECTURE_EXECUTED'], 'still busy at the end');
});

const W_ARGS = { label: 's3-w', 'source-run': 'E:\\QANDEEL_REPORTS\\INTEL-SEMANTIC-REVIEW-01\\runs\\B0v\\W\\x', reference: 'E:\\QANDEEL_REPORTS\\INTEL-SEMANTIC-REVIEW-01\\validation\\private\\W',
  'out-root': 'E:\\QANDEEL_REPORTS\\INTEL-SEMANTIC-REVIEW-01\\runs\\W-DRY', 'lane-cap-usd': '1.00', 'ceiling-usd': '0.50' };
/** The artefacts of a W dry-run preflight when everything is as asked (lane A's entry, STEWARDSHIP only, the source untouched). */
function wArtefacts(command) {
  const calls = [{ n: 1, role: 'STEWARDSHIP', usd: 0.001 }, { n: 2, role: 'STEWARDSHIP', usd: 0.001 }];
  return { command,
    main: { code: 0, calls, spendState: { schema: 'ISR01_SPEND_STATE_V1', mode: 'simulated', capUsd: 1, settledUsd: 0.002 },
      summary: { mode: 'simulated', architecture: 'STEWARDSHIP_ONLY', profile: 'stewardship-only', adapter: 'LANE_A_ENTRY', head: HEAD, clean: true,
        guard: { capUsd: 1, ceilingUsd: 0.5, selfTestAllBlocked: true, blocked: {} }, byRole: { STEWARDSHIP: { requests: 2 } } },
      report: { schema: 'ISR01_W_DRYRUN_V1', modes: { source: { INTERPRETATION: 'ACTIVE' }, copy: { INTERPRETATION: 'ACTIVE', STEWARDSHIP: 'ACTIVE' } },
        source: { db: 'isr_src', digestBefore: 'd1', digestAfter: 'd1' }, copy: { db: 'isr_wds_copy' } } },
    tinyCap: { capUsd: 0.000001, summary: { guard: { blocked: { 'fetch:cost-cap': 1 } } }, spendState: { capUsd: 0.000001, settledUsd: 0 } },
    spend: { paidStates: [], paidStateDigestBefore: 'd', paidStateDigestAfter: 'd' }, repo: { head: HEAD, clean: true } };
}
const wFailed = (a) => lib.evaluateToolPreflight(a).filter((x) => !x.pass).map((x) => x.id).sort();

test('Stage 3: the W dry-run preflight passes on what was asked, and fails on the plan writer, a touched source, another role or a changed mode', () => {
  const command = lib.normaliseWDryrunCommand(W_ARGS);
  assert.equal(command.kind, 'W_DRYRUN');
  assert.equal('interpretationActive' in command, false);
  assert.deepEqual(wFailed(wArtefacts(command)), []);
  const plan = wArtefacts(command); plan.main.summary.adapter = 'PLAN_WRITER';
  assert.deepEqual(wFailed(plan), ['ARCHITECTURE_EXECUTED']);
  const touched = wArtefacts(command); touched.main.report.source.digestAfter = 'd2';
  assert.deepEqual(wFailed(touched), ['SOURCE_UNTOUCHED']);
  const other = wArtefacts(command); other.main.summary.byRole.LUNA_REPLY = { requests: 1 }; other.main.calls.push({ n: 3, role: 'LUNA_REPLY' });
  assert.deepEqual(wFailed(other), ['PROVIDER_ROLES']);
  // F-2: the run's own topic-vector embeddings are allowed (tagged apart), but must agree with calls.json like every role.
  const vectors = wArtefacts(command); vectors.main.summary.byRole.STEWARDSHIP_TOPIC_EMBEDDING = { requests: 1 }; vectors.main.calls.push({ n: 3, role: 'STEWARDSHIP_TOPIC_EMBEDDING' });
  assert.deepEqual(wFailed(vectors), []);
  const untold = wArtefacts(command); untold.main.calls.push({ n: 3, role: 'STEWARDSHIP_TOPIC_EMBEDDING' });
  assert.deepEqual(wFailed(untold), ['PROVIDER_ROLES']);
  const index = wArtefacts(command); index.main.summary.byRole.INDEX_EMBEDDING = { requests: 1 }; index.main.calls.push({ n: 3, role: 'INDEX_EMBEDDING' });
  assert.deepEqual(wFailed(index), ['PROVIDER_ROLES']);
  const changed = wArtefacts(command); changed.main.report.modes.copy.RECONCILIATION = 'ACTIVE';
  assert.deepEqual(wFailed(changed), ['RESPONSIBILITY_MODES']);
  const noRefusal = wArtefacts(command); noRefusal.tinyCap.summary.guard.blocked = {};
  assert.deepEqual(wFailed(noRefusal), ['GUARD_REFUSES_OVER_LANE_CAP']);
  // Contract amendment 2: INTERPRETATION ACTIVE in the copy is asked explicitly (a SPLIT on the marked path).
  const withInterp = lib.normaliseWDryrunCommand({ ...W_ARGS, 'interpretation-active': true });
  assert.notEqual(lib.commandHash(withInterp), lib.commandHash(command));
  const asked = wArtefacts(withInterp); asked.main.report.modes.source = {};
  assert.deepEqual(wFailed(asked), []);
  const notAsked = wArtefacts(command); notAsked.main.report.modes.source = {};
  assert.deepEqual(wFailed(notAsked), ['RESPONSIBILITY_MODES']);
});

test('Stage 3: a paid W dry run is admitted only by a passing record of the same command, head and tree', () => {
  const command = lib.normaliseWDryrunCommand(W_ARGS);
  const assertions = lib.evaluateToolPreflight(wArtefacts(command));
  const record = { schema: lib.PREFLIGHT_SCHEMA, kind: 'W_DRYRUN', mode: 'simulated', command, commandHash: lib.commandHash(command), head: HEAD, clean: true, assertions, pass: true };
  assert.equal(lib.admitPaid({ record, command, head: HEAD, clean: true }).ok, true);
  assert.equal(lib.admitPaid({ record, command: lib.normaliseWDryrunCommand({ ...W_ARGS, 'lane-cap-usd': '2.00' }), head: HEAD, clean: true }).ok, false);
  assert.equal(lib.admitPaid({ record, command, head: 'b'.repeat(40), clean: true }).ok, false);
  assert.equal(lib.admitPaid({ record, command, head: HEAD, clean: false }).ok, false);
  const failing = { ...record, assertions: lib.evaluateToolPreflight({ ...wArtefacts(command), main: { ...wArtefacts(command).main, summary: { ...wArtefacts(command).main.summary, adapter: 'PLAN_WRITER' } } }), pass: false };
  assert.equal(lib.admitPaid({ record: failing, command, head: HEAD, clean: true }).ok, false);
});

test('Stage 3: the W dry run refuses what it cannot read or may not open, before touching any database (free invocations only)', () => {
  const R = 'E:\\QANDEEL_REPORTS\\INTEL-SEMANTIC-REVIEW-01';
  const refused = (a) => { const r = run('isr-w-dryrun.mjs', a); return r.status === 2 && /NOT RUN/u.test(r.stderr); };
  assert.ok(refused([]));
  assert.ok(refused(['--simulated', '--paid', '--label=x']));
  assert.ok(refused(['--simulated', '--label=x', `--source-run=${R}\\validation\\holdout\\h`, `--reference=${R}\\validation\\private\\W`, `--out-root=${R}\\runs\\x`]));
  assert.ok(refused(['--paid', '--label=x', `--source-run=${R}\\runs\\B0v\\W\\x`, `--reference=${R}\\validation\\private\\W`, `--out-root=${R}\\runs\\x`, '--plan=oracle']));
  assert.ok(refused(['--simulated', '--label=x', '--unknown=1']));
});

// ------------------------------------------------------------------------------------------------ Stage 3 WP3.5 live-call composition
const SEG = 'E:\\QANDEEL_REPORTS\\INTEL-SEMANTIC-REVIEW-01\\runs\\S3E\\segments\\synthetic.segments.json';
const CALL_ARGS = { label: 's3-call', segments: SEG, segmentsSha256: 'c'.repeat(64), template: 'isr_tpl_s3', 'out-root': 'E:\\QANDEEL_REPORTS\\INTEL-SEMANTIC-REVIEW-01\\runs\\S3E\\call',
  'lane-cap-usd': '1.00', 'ceiling-usd': '0.75' };
const CALL_ROLES = ['CU_SEGMENTATION', 'INTERPRETATION', 'LIVE_ATTENTION', 'CONSOLIDATION', 'INDEX_EMBEDDING', 'PERSONAL_UNDERSTANDING_CAPTURE'];
function callArtefacts(command) {
  const calls = CALL_ROLES.map((role, i) => ({ n: i + 1, role, usd: 0.001 }));
  const byRole = Object.fromEntries(CALL_ROLES.map((role) => [role, { requests: 1 }]));
  const summary = { tool: 'CALL_LIVE', mode: 'simulated', composition: 'REAL_MODELS', architecture: 'STAGE2_ACTIVE_CALL', profile: 'call-live-real', head: HEAD, clean: true,
    compositionFacts: { semantic: 'APPLICATION_COMPOSED', interpretationRetrieval: true, attention: 'APPLICATION_COMPOSED', consolidationBinding: 'BRAIN_CONSOLIDATION_BINDING', permits: 'APPLICATION_COMPOSED' },
    segments: { id: 'synthetic', count: 3, sha256: command.segmentsSha256 }, replayed: 3, turns: 3,
    modes: [{ responsibility: 'CONSOLIDATION', mode: 'ACTIVE' }, { responsibility: 'INTERPRETATION', mode: 'ACTIVE' }, { responsibility: 'RECONCILIATION', mode: 'ACTIVE' }],
    guard: { mode: 'simulated', capUsd: 1, ceilingUsd: 0.75, selfTestAllBlocked: true, blocked: {} }, byRole };
  return { command,
    main: { code: 0, calls, summary, report: { composition: 'REAL_MODELS', mode: 'simulated', scenarios: [{ id: 'S3L-synthetic' }] }, launch: { template: command.template },
      spendState: { schema: 'ISR01_SPEND_STATE_V1', mode: 'simulated', capUsd: 1, settledUsd: 0.006 } },
    tinyCap: { capUsd: 0.000001, summary: { guard: { blocked: { 'fetch:cost-cap': 1 } } }, spendState: { capUsd: 0.000001, settledUsd: 0 } },
    tinyCeiling: { ceilingUsd: 0.0001, summary: { guard: { ceilingUsd: 0.0001 }, usd: 0.0002 }, calls: [{ n: 1, role: 'CU_SEGMENTATION' }, { n: null, role: 'CU_SEGMENTATION', refusedByCeiling: true }] },
    spend: { paidStates: [], paidStateDigestBefore: 'd', paidStateDigestAfter: 'd' }, repo: { head: HEAD, clean: true },
    template: { name: command.template, migrationFiles: { count: 290, last: '0290_x.sql' }, probe: { objects: 3, missing: [] }, fingerprint: FP } };
}
const callFailed = (a) => lib.evaluateCallLivePreflight(a).filter((x) => !x.pass).map((x) => x.id).sort();
const callRecordOf = (command, a = callArtefacts(command)) => { const assertions = lib.evaluateCallLivePreflight(a); return { schema: lib.PREFLIGHT_SCHEMA, kind: 'CALL_LIVE', at: '2026-12-20T00:00:00.000Z', mode: 'simulated', command, commandHash: lib.commandHash(command), head: HEAD, clean: true, template: a.template, assertions, pass: assertions.every((x) => x.pass) }; };

test('Stage 3 WP3.5: the call-live preflight passes on what was asked, and fails on a controlled composition, a missing or forbidden role, no refusal, a changed mode or a holdout', () => {
  const command = lib.normaliseCallLiveCommand(CALL_ARGS);
  assert.equal(command.kind, 'CALL_LIVE');
  assert.equal(lib.preflightRecordPath('E:\\s', 's3-call', 'CALL_LIVE'), join('E:\\s', 'lanes', 's3-call.call-live-preflight.json'));
  assert.deepEqual(callFailed(callArtefacts(command)), []);
  const controlled = callArtefacts(command); controlled.main.summary.composition = 'CONTROLLED'; controlled.main.report.composition = 'CONTROLLED';
  assert.deepEqual(callFailed(controlled), ['ARCHITECTURE_EXECUTED']);
  const noLive = callArtefacts(command); delete noLive.main.summary.byRole.LIVE_ATTENTION; noLive.main.calls = noLive.main.calls.filter((c) => c.role !== 'LIVE_ATTENTION');
  assert.deepEqual(callFailed(noLive), ['PROVIDER_ROLES']);
  for (const role of ['LUNA_REPLY', 'FOCUS_RESOLUTION', 'STEWARDSHIP']) {
    const stray = callArtefacts(command); stray.main.summary.byRole[role] = { requests: 1 }; stray.main.calls.push({ n: 99, role });
    assert.deepEqual(callFailed(stray), ['PROVIDER_ROLES'], role);
  }
  const noCap = callArtefacts(command); noCap.tinyCap.summary.guard.blocked = {};
  assert.deepEqual(callFailed(noCap), ['GUARD_REFUSES_OVER_LANE_CAP']);
  const noCeiling = callArtefacts(command); noCeiling.tinyCeiling.calls = [{ n: 1, role: 'CU_SEGMENTATION' }];
  assert.deepEqual(callFailed(noCeiling), ['RUN_REFUSES_OVER_CEILING']);
  const legacy = callArtefacts(command); legacy.main.summary.modes[1].mode = 'LEGACY';
  assert.deepEqual(callFailed(legacy), ['RESPONSIBILITY_MODES']);
  const partial = callArtefacts(command); partial.main.summary.replayed = 2;
  assert.deepEqual(callFailed(partial), ['TOOL_RAN_SIMULATED']);
  const otherFile = callArtefacts(command); otherFile.main.summary.segments.sha256 = 'd'.repeat(64);
  assert.deepEqual(callFailed(otherFile), ['SEGMENTS_NOT_HOLDOUT']);
  const sealed = lib.normaliseCallLiveCommand({ ...CALL_ARGS, segments: 'E:\\QANDEEL_REPORTS\\INTEL-SEMANTIC-REVIEW-01\\validation\\holdout\\x.json' });
  assert.ok(callFailed(callArtefacts(sealed)).includes('SEGMENTS_NOT_HOLDOUT'));
  // The segments are bound by content: the same path with other content is another command.
  assert.notEqual(lib.commandHash(lib.normaliseCallLiveCommand({ ...CALL_ARGS, segmentsSha256: 'e'.repeat(64) })), lib.commandHash(command));
});

test('Stage 3 WP3.5: a FAILING call-live record refuses a paid run; so do another command, head, tree or template', () => {
  const command = lib.normaliseCallLiveCommand(CALL_ARGS);
  const record = callRecordOf(command);
  assert.equal(record.pass, true);
  const admit = (over = {}) => lib.admitPaid({ record, command, head: HEAD, clean: true, templateFingerprint: FP, ...over });
  assert.equal(admit().ok, true);
  const bad = callArtefacts(command); bad.main.summary.byRole.LUNA_REPLY = { requests: 1 }; bad.main.calls.push({ n: 99, role: 'LUNA_REPLY' });
  const failing = callRecordOf(command, bad);
  assert.equal(failing.pass, false);
  const refused = admit({ record: failing });
  assert.equal(refused.ok, false);
  assert.match(refused.why, /did not pass \(PROVIDER_ROLES\)/u);
  assert.equal(admit({ record: null }).ok, false);
  assert.equal(admit({ command: lib.normaliseCallLiveCommand({ ...CALL_ARGS, 'ceiling-usd': '1.50' }) }).ok, false);
  assert.equal(admit({ head: 'b'.repeat(40) }).ok, false);
  assert.equal(admit({ clean: false }).ok, false);
  assert.match(admit({ templateFingerprint: 'e'.repeat(32) }).why, /template database changed/u);
  assert.match(admit({ command: lib.normaliseCallLiveCommand({ ...CALL_ARGS, template: 'isr_other' }) }).why, /different command|different template/u);
  // A W dry-run record never admits a call, and the reverse.
  assert.equal(admit({ record: { ...record, kind: 'W_DRYRUN' } }).ok, false);
});

test('Stage 3 WP3.5: the live-call launcher refuses before any key, clone or run: no preflight, a holdout, a bad option (free invocations only)', () => {
  const R = 'E:\\QANDEEL_REPORTS\\INTEL-SEMANTIC-REVIEW-01';
  const dir = mkdtempSync(join(tmpdir(), 'isr-call-live-'));
  try {
    const seg = join(dir, 'x.segments.json'); writeFileSync(seg, '{}');
    const refused = (a, re = /NOT RUN/u) => { const r = run('isr-call-live.mjs', a); return r.status === 2 && re.test(r.stderr) && /nothing was sent/u.test(r.stderr); };
    assert.ok(refused([]));
    assert.ok(refused(['--simulated', '--paid', '--label=x']));
    assert.ok(refused(['--simulated', '--label=x', `--segments=${R}\\validation\\holdout\\h.json`, '--template=isr_t', `--out-root=${R}\\runs\\x`], /holdout/u));
    assert.ok(refused(['--paid', '--label=x', `--segments=${seg}`, '--template=isr_t', `--out-root=${R}\\runs\\x`, '--lane-cap-usd=1.00', `--state-dir=${R}\\spend\\lanes\\x-L1`, '--ceiling-usd=0.50', '--confirm-cap-usd=37.00'], /--preflight/u));
    assert.ok(refused(['--simulated', '--label=x', '--unknown=1']));
    // The harness itself takes no --paid: a paid run is the guard's mode, never an option of the harness.
    const src = readFileSync(join(HERE, 'isr-call-harness.ts'), 'utf8');
    assert.match(src, /if \(args\.includes\('--paid'\)\) throw new Error\('NOT RUN: --paid/u);
    // The key is read only after the admission (the source order of the paid branch).
    const launcher = readFileSync(join(HERE, 'isr-call-live.mjs'), 'utf8');
    const at = (s) => launcher.indexOf(s);
    assert.ok(at('profileLib.admitPaid(') > 0 && at('profileLib.admitPaid(') < at("readFileSync(KEY_FILE") && at("readFileSync(KEY_FILE") < at('await admin(`CREATE DATABASE'));
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
