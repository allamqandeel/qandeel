'use strict';
// INTEL-SEMANTIC-REVIEW-01 (ISR-01) - what the evaluation tooling shares (operator-only; never a CI step; never imported by
// production code): the EVALUATION PROFILES, the strict option reader, the normalised command of a batch and its hash, the
// pure evaluation of a preflight's artefacts and the pure admission of a paid command. Nothing here asks a provider, opens
// a database or reads a case; isr-preflight.mjs, isr-batch.mjs, isr-launch.mjs, isr-replay.ts, isr-score.mjs, isr-judge.mjs
// and isr-cost-by-responsibility.mjs read it, and isr-preflight.test.mjs tests it without a provider or a network.
// STAGE 6A (0304): both profiles describe the application before the one path; they read and check the stored runs of that time.
//
// THE TWO PROFILES
//   integrated   the whole post-response composition, as the product runs it. The ONLY profile an acceptance may rest on.
//   topic-only   segmentation, the unified interpretation, consolidation, reconciliation and the reply - WITHOUT the
//                personal-understanding capture and WITHOUT the Reading formation path (about 90% of an ACTIVE run's spend,
//                Step A 2026-12-18). It measures topic interpretation and consolidation at low cost and NOTHING ELSE; it is
//                never a substitute for an integrated acceptance (Product Owner, 2026-12-18).
const { createHash } = require('node:crypto');
const path = require('node:path');

const TOTAL_CAP_USD = 37.0; // PO 2026-12-21 Maximum Cognitive Freedom & Targeted Closure §2 (was 35.50, PO 2026-12-20 D-S3-8; before 30.00)
const NOT_MEASURED_TOPIC_ONLY = 'NOT_MEASURED_TOPIC_ONLY';
const PREFLIGHT_SCHEMA = 'ISR01_PREFLIGHT_V1';
const LEGACY_JUDGE_ROLES = ['FOCUS_RESOLUTION', 'THREAD_ESTABLISHMENT', 'THREAD_CONTINUITY'];
const READING_FORMATION_ROLES = ['HYPOTHESIS_EVIDENCE_ASSOCIATION', 'HYPOTHESIS_INTENT_EXTRACTION', 'HYPOTHESIS_CANDIDATE_GENERATION'];
const CAPTURE_ROLES = ['PERSONAL_UNDERSTANDING_CAPTURE'];
// ISR-01 Stage 3: the STEWARDSHIP role (lane A, behind the Model Router; its structured format is tagged STEWARDSHIP).
const STEWARDSHIP_ROLE = 'STEWARDSHIP';
// F-2 (0284): the stewardship topic vectors' embeddings, computed inside a stewardship run only (tagged by their purpose header).
const STEWARDSHIP_TOPIC_EMBEDDING_ROLE = 'STEWARDSHIP_TOPIC_EMBEDDING';
// Every role a replay can tag (isr-replay.ts: the structured format's name, LUNA_REPLY, the two embedding roles).
const KNOWN_ROLES = ['CU_SEGMENTATION', 'INTERPRETATION', 'CONSOLIDATION', ...LEGACY_JUDGE_ROLES, 'LUNA_REPLY', 'QUERY_EMBEDDING', 'INDEX_EMBEDDING',
  ...CAPTURE_ROLES, 'INITIATIVE', ...READING_FORMATION_ROLES, STEWARDSHIP_ROLE, STEWARDSHIP_TOPIC_EMBEDDING_ROLE];

const TOPIC_ONLY_DISABLED = Object.freeze([
  Object.freeze({
    path: 'PERSONAL_UNDERSTANDING_CAPTURE', roles: CAPTURE_ROLES,
    // No application switch stops the capture alone: 0258's stop of it is the CONSOLIDATION responsibility in HELD, which
    // also holds Stage 2's own consolidation (0272 exempts CONSOLIDATION ACTIVE from the stop on purpose).
    switch: 'HARNESS_COMPOSITION', applicationSwitch: false,
    how: 'isr-replay.ts composes the application WITHOUT PersonalUnderstandingCaptureService (the dispatcher declares it @Optional and answers DONE without it: post-response-intelligence-dispatcher.service.ts captureUnderstanding). Not an operator switch: production cannot be put in this state by configuration.',
  }),
  Object.freeze({
    path: 'READING_FORMATION', roles: READING_FORMATION_ROLES,
    switch: 'ACTIVATION_MODE_HELD', applicationSwitch: true,
    how: "cognition_private.operator_set_activation_mode_v1(person, 'READING_FORMATION', 'HELD', 'ISR_TOPIC_ONLY_PROFILE'): 0258's stop of the present Reading writer (association, updates, information gaps, intent, candidate, persistence, confidence), read by the dispatcher before any of their providers.",
  }),
]);

// Read from the code at head ec8ac5ec (2026-12-18); see README "Topic-only profile".
const TOPIC_ONLY_LIMITATIONS = Object.freeze([
  'NOT AN ACCEPTANCE: a topic-only run never substitutes for an integrated run. No acceptance threshold, baseline comparison or go / no-go may rest on it.',
  'NOT MEASURED: same-conversation knowledge (A1-K1), Memories formed by analysis, Readings (formation, updates, confidence, information gaps), and every measure that depends on a Memory or a Reading. They are reported as NOT_MEASURED_TOPIC_ONLY, never as zero and never as a pass.',
  'THE REPLY IS NOT THE INTEGRATED REPLY. Its foreground context has two sources fed by the disabled paths (bounded-foreground-intelligence-gatherer.service.ts gather): (1) the Memory source (MemoryRetrieverService.retrieve) - Memories the personal-understanding capture would have formed in earlier turns and conversations of the case are absent; only Memories of the deterministic MEMORY_WRITE (no provider; it still runs) and of the person\'s own commands exist; (2) the Hypothesis source (HypothesisReasoningContext.build) - no Reading exists, so the Reading context, the meaning door over the Reading index (QUERY_EMBEDDING against reading_embeddings) and the information gaps are empty. Replies may therefore differ in content and length; reply latency (A1-K3) and reply cost are those of a reply with less context.',
  'THE INTERPRETATION SEES THE REPLY. The interpretation request (interpretation-request-builder.ts) is built from the units of the item, the conversation\'s earlier units (QANDEEL\'s reply units included), its focuses and bindings, the person\'s topics (name, gist, last alive; server_read_interpretation_topics_v1), the unified retrieval over TOPIC_NAME_GIST only, and on a call the live subjects. It reads no Memory and no Reading directly. It is affected INDIRECTLY: QANDEEL\'s reply units differ (above), and they are segmented and interpreted like every unit; a topic, a strand or an attribution that rests on a reply unit may differ from the integrated run.',
  'CONSOLIDATION reads units, topics, revisions and statements (server_read_consolidation_scope_v1); it reads no Memory and no Reading directly; the same indirect effect through reply units applies.',
  'INDEX_EMBEDDING / QUERY_EMBEDDING counts differ: no Reading and fewer Memories are indexed.',
  'READING_FORMATION is HELD for the person: 0252 records content-free EVIDENCE_OWED decision records for it on each new turn; they are an effect of the profile, not of Stage 2.',
  'The capture is switched off by the harness composition, not by an application switch (see disabled[0].how): the run is not a configuration the product can be put in.',
  'Cost and request counts of a topic-only run are NOT the cost of the product: the integrated cost table (isr-cost-by-responsibility.mjs, OTHER) stays the reference.',
]);

const PROFILES = Object.freeze({
  integrated: Object.freeze({ profile: 'integrated', disabled: Object.freeze([]), limitations: Object.freeze([]), acceptanceGrade: true }),
  'topic-only': Object.freeze({ profile: 'topic-only', disabled: TOPIC_ONLY_DISABLED, limitations: TOPIC_ONLY_LIMITATIONS, acceptanceGrade: false,
    notMeasured: Object.freeze(['A1-K1', 'MEMORIES_FORMED', 'READINGS', 'ANYTHING_DEPENDING_ON_MEMORY_OR_READING']) }),
});
const profileNames = Object.keys(PROFILES);
/** The stamp every artefact of a run carries. A run with no stamp predates profiles: it was integrated. */
const stampOf = (name) => { const p = PROFILES[name ?? 'integrated']; if (!p) throw new Error(`unknown evaluation profile ${name}`); return p; };
const profileOfSummary = (summary) => (summary && typeof summary.profile === 'string' ? summary.profile : 'integrated');
const disabledRoles = (name) => stampOf(name).disabled.flatMap((d) => d.roles);

// ------------------------------------------------------------------------------------------------ strict options
/**
 * `--name` / `--name=value`, names in [a-z0-9-]. Returns { args } or { error }: an unreadable argument, an unknown option
 * or a repeated one is an ERROR, never a stray key (Step A, 2026-12-18: `[a-z-]+` did not read --stage2 and a lane ran LEGACY).
 */
function readOptions(argv, known) {
  const args = {};
  for (const a of argv) {
    const m = /^--([a-z0-9-]+)(?:=(.*))?$/su.exec(a);
    if (!m) return { error: `unreadable argument ${a}` };
    if (!known.includes(m[1])) return { error: `unknown option --${m[1]}` };
    if (Object.prototype.hasOwnProperty.call(args, m[1])) return { error: `option --${m[1]} is given twice` };
    args[m[1]] = m[2] ?? true;
  }
  return { args };
}

// ------------------------------------------------------------------------------------------------ the command and its hash
// What a batch command MEANS, whatever the order or spelling of its options. --paid / --simulated, --confirm-cap-usd and
// the preflight's own options are not part of it: the preflight runs the same command in the other mode.
const norm = (p) => { const r = path.resolve(String(p)); return process.platform === 'win32' ? r.toLowerCase() : r; };
function normaliseBatchCommand(args) {
  return {
    kind: 'BATCH',
    label: String(args.label ?? ''),
    cases: String(args.cases ?? '').split(',').filter(Boolean).map(norm).sort(),
    only: args.only ? String(args.only).split(',').filter(Boolean).sort() : null,
    lanes: Number(args.lanes ?? 1),
    laneCapUsd: args['lane-cap-usd'] === undefined ? null : String(args['lane-cap-usd']),
    caseCeilingUsd: String(args['case-ceiling-usd'] ?? ''),
    template: String(args.template ?? ''),
    dbPort: String(args['db-port'] ?? '55630'),
    outRoot: norm(args['out-root'] ?? ''),
    architecture: args.stage2 === 'active' ? 'STAGE2_ACTIVE' : 'LEGACY',
    profile: String(args.profile ?? 'integrated'),
    episodeClose: args['episode-close'] === undefined ? null : String(args['episode-close']),
    episodeSilenceMs: args['episode-silence-ms'] === undefined ? null : Number(args['episode-silence-ms']),
    // ISR-01 Stage 3: present ONLY when asked, so the hash of every earlier command (and its preflight record) is unchanged.
    ...(args.stewardship === 'active' ? { stewardship: 'ACTIVE' } : {}),
  };
}
function normaliseJudgeCommand(args) {
  return { kind: 'JUDGE', label: String(args.label ?? ''), score: norm(args.score ?? ''), cases: String(args.cases ?? '').split(',').filter(Boolean).map(norm).sort(),
    judgeOut: norm(args['judge-out'] ?? ''), laneCapUsd: args['lane-cap-usd'] === undefined ? null : String(args['lane-cap-usd']) };
}
const stable = (v) => (Array.isArray(v) ? `[${v.map(stable).join(',')}]` : v && typeof v === 'object' ? `{${Object.keys(v).sort().map((k) => `${JSON.stringify(k)}:${stable(v[k])}`).join(',')}}` : JSON.stringify(v));
const commandHash = (command) => createHash('sha256').update(stable(command)).digest('hex');
const isHoldoutPath = (p) => /validation[\\/]holdout/iu.test(String(p));
const RECORD_SUFFIX = { BATCH: 'preflight', JUDGE: 'judge-preflight', W_DRYRUN: 'w-dryrun-preflight', CALL_LIVE: 'call-live-preflight' };
const preflightRecordPath = (spendRoot, label, kind = 'BATCH') => path.join(spendRoot, 'lanes', `${label}.${RECORD_SUFFIX[kind] ?? 'preflight'}.json`);

// ------------------------------------------------------------------------------------------------ what a run must show
/** The responsibility modes the run database must hold for the person (understanding.json: stage2.modes / activationModes). */
function expectedModes(command) {
  if (command.architecture !== 'STAGE2_ACTIVE') return {};
  return { CONSOLIDATION: 'ACTIVE', INTERPRETATION: 'ACTIVE', RECONCILIATION: 'ACTIVE', ...(command.profile === 'topic-only' ? { READING_FORMATION: 'HELD' } : {}),
    ...(command.stewardship === 'ACTIVE' ? { STEWARDSHIP: 'ACTIVE' } : {}) };
}
/** The provider roles that must / must not have issued a request. */
function expectedRoles(command) {
  const active = command.architecture === 'STAGE2_ACTIVE';
  // Stage 3: stewardship runs after an episode's consolidation settles (contract §4), but it asks nothing about a topic revised
  // less than STEWARDSHIP_STABILITY_WINDOW ago (contract §2, default 24 h). Every topic of a replay is minutes old, so a replay
  // with stewardship ACTIVE ALLOWS its request and never requires it; that the worker RAN is asserted by ARCHITECTURE_EXECUTED
  // (the application's worker observed after the episodes closed). A command without stewardship forbids the role.
  const steward = command.stewardship === 'ACTIVE';
  const present = ['CU_SEGMENTATION', 'LUNA_REPLY', ...(active ? ['INTERPRETATION', 'CONSOLIDATION'] : []), ...(command.profile === 'integrated' ? CAPTURE_ROLES : [])];
  const absent = [...(active ? LEGACY_JUDGE_ROLES : ['INTERPRETATION', 'CONSOLIDATION']), ...disabledRoles(command.profile), ...(steward ? [] : [STEWARDSHIP_ROLE, STEWARDSHIP_TOPIC_EMBEDDING_ROLE])];
  return { present, absent };
}
const requestsByRole = (calls) => { const by = {}; for (const c of Array.isArray(calls) ? calls : []) { if (c.refusedByCeiling || c.n === null) continue; by[c.role] = (by[c.role] ?? 0) + 1; } return by; };

/**
 * The preflight's verdict, from ARTEFACTS ONLY (never from the arguments that asked for them). Pure.
 *   command        the normalised command about to be paid
 *   main           the artefacts of the simulated run of that command: { started, summary, understanding, calls, spendState, batchLog }
 *   tinyCap        the artefacts of the same case under a deliberately tiny lane cap: { summary, spendState, capUsd }
 *   tinyCeiling    the artefacts of the same case under a deliberately tiny per-case ceiling: { summary, calls, ceilingUsd }
 *   spend          { paidStates: [{ lane, closed, capUsd, settledUsd, own }], paidStateDigestBefore, paidStateDigestAfter }
 *   repo           { head, clean }
 *   template       { name, migrationFiles: { count, last }, probe: { file, objects, missing: [] }, fingerprint }
 */
function evaluatePreflight({ command, main, tinyCap, tinyCeiling, spend, repo, template }) {
  const out = [];
  const add = (id, pass, expected, observed, note) => out.push({ id, pass: pass === true, expected, observed, ...(note ? { note } : {}) });
  const summary = main?.summary ?? {}; const started = main?.started ?? {}; const understanding = main?.understanding ?? {};

  add('RUN_COMPLETED_SIMULATED', summary.mode === 'simulated' && started.mode === 'simulated' && main?.spendState?.mode === 'simulated' && Number(summary.replayed) > 0 && Number(summary.failedTurns) === 0,
    { mode: 'simulated', failedTurns: 0 }, { summaryMode: summary.mode ?? null, stateMode: main?.spendState?.mode ?? null, replayed: summary.replayed ?? null, failedTurns: summary.failedTurns ?? null });
  // Stage 3: with --stewardship=active the run must say it ran with STEWARDSHIP ACTIVE and its worker switched on; without it,
  // it must not (same assertion id: the sixteen assertions are unchanged in number).
  // The worker the APPLICATION composed must have been observed (isr-replay.ts), and its queue idle at the end: a switch alone
  // proves nothing ran.
  const stewardshipRan = summary.stewardship?.mode === 'ACTIVE' && summary.stewardship?.workerSwitch === 'on'
    && summary.stewardship?.workerComposed === true && summary.stewardship?.endIdle === true
    // across the episode boundary it must have run at least once (one run per settled episode)
    && (command.episodeClose === null || command.episodeClose === undefined || (summary.stewardship?.observed ?? 0) > 0);
  add('ARCHITECTURE_EXECUTED', summary.architecture === command.architecture && (main?.batchLog?.architecture ?? command.architecture) === command.architecture
    && (command.stewardship === 'ACTIVE' ? stewardshipRan : summary.stewardship === undefined),
    { architecture: command.architecture, ...(command.stewardship ? { stewardship: command.stewardship } : {}) },
    { summary: summary.architecture ?? null, batchLog: main?.batchLog?.architecture ?? null, stewardship: summary.stewardship ?? null });
  add('PROFILE_EXECUTED', profileOfSummary(summary) === command.profile && stable((summary.disabled ?? []).map((d) => d.path)) === stable(stampOf(command.profile).disabled.map((d) => d.path))
    && (command.profile === 'integrated' || (summary.profileEnforcement?.captureComposed === false && summary.profileEnforcement?.violations?.length === 0)),
    { profile: command.profile, disabled: stampOf(command.profile).disabled.map((d) => d.path) },
    { profile: summary.profile ?? null, disabled: (summary.disabled ?? []).map((d) => d.path), enforcement: summary.profileEnforcement ?? null });

  const wantModes = expectedModes(command);
  const rows = command.architecture === 'STAGE2_ACTIVE' ? understanding.stage2?.modes : understanding.activationModes;
  const gotModes = Object.fromEntries((Array.isArray(rows) ? rows : []).filter((r) => r && r.responsibility).map((r) => [r.responsibility, r.mode]));
  // Responsibilities the command does not name must not be ACTIVE / SHADOW / HELD by accident.
  const stray = Object.entries(gotModes).filter(([k, v]) => wantModes[k] === undefined && v !== 'LEGACY').map(([k, v]) => `${k}=${v}`);
  add('RESPONSIBILITY_MODES', Array.isArray(rows) && Object.entries(wantModes).every(([k, v]) => gotModes[k] === v) && stray.length === 0, wantModes, { modes: gotModes, stray });

  const roles = expectedRoles(command);
  const byRole = summary.byRole ?? {}; const fromCalls = requestsByRole(main?.calls);
  const issued = (r) => Number(byRole[r]?.requests ?? 0);
  const missing = roles.present.filter((r) => !(issued(r) > 0 && fromCalls[r] > 0));
  const forbidden = roles.absent.filter((r) => issued(r) > 0 || Number(byRole[r]?.refused ?? 0) > 0 || fromCalls[r] > 0);
  const unknown = [...new Set([...Object.keys(byRole), ...Object.keys(fromCalls)])].filter((r) => !KNOWN_ROLES.includes(r));
  const disagree = [...new Set([...Object.keys(byRole), ...Object.keys(fromCalls)])].filter((r) => issued(r) !== (fromCalls[r] ?? 0));
  add('PROVIDER_ROLES', missing.length === 0 && forbidden.length === 0 && unknown.length === 0 && disagree.length === 0, roles,
    { requests: Object.fromEntries(Object.entries(byRole).map(([k, v]) => [k, v.requests])), missing, forbidden, unknown, summaryAndCallsDisagree: disagree });

  const work = Array.isArray(understanding.stage2?.consolidationWork) ? understanding.stage2.consolidationWork.filter((w) => !w.error) : [];
  const taken = work.filter((w) => Number(w.attempts) > 0).reduce((s, w) => s + Number(w.n), 0);
  if (command.architecture === 'STAGE2_ACTIVE') {
    add('CONSOLIDATION_WORKER_RAN', summary.consolidationWorker?.switch === 'on' && taken > 0 && issued('CONSOLIDATION') > 0, { switch: 'on', workTaken: '>0', consolidationRequests: '>0' },
      { switch: summary.consolidationWorker?.switch ?? null, workTaken: taken, consolidationRequests: issued('CONSOLIDATION'), work: work.map((w) => ({ scope: w.scope_kind, trigger: w.trigger, state: w.state, attempts: w.attempts, n: w.n })) });
  } else {
    add('CONSOLIDATION_WORKER_RAN', (summary.consolidationWorker?.switch ?? 'off') !== 'on' && issued('CONSOLIDATION') === 0, { switch: 'off', consolidationRequests: 0 }, { switch: summary.consolidationWorker?.switch ?? null, consolidationRequests: issued('CONSOLIDATION') });
  }
  if (command.episodeClose !== null) {
    const episodeWork = work.filter((w) => w.scope_kind === 'EPISODE'); const n = episodeWork.reduce((s, w) => s + Number(w.n), 0);
    const closes = Array.isArray(summary.episodeClose?.conversations) ? summary.episodeClose.conversations : [];
    add('EPISODE_BOUNDARY_CROSSED', n > 0 && episodeWork.every((w) => Number(w.attempts) > 0) && closes.length > 0 && closes.every((c) => c.closedEpisodes > 0)
      && (command.episodeSilenceMs === null || summary.episodeClose?.silenceMs === command.episodeSilenceMs),
      { episodeWork: '>0, every row taken by the worker', everyConversationClosed: true, silenceMs: command.episodeSilenceMs ?? 'the database\'s configured value' },
      { episodeWork: episodeWork.map((w) => ({ state: w.state, outcome: w.cognitive_outcome ?? null, attempts: w.attempts, n: w.n })), silenceMs: summary.episodeClose?.silenceMs ?? null,
        conversations: closes.map((c) => ({ closedEpisodes: c.closedEpisodes, episodes: c.episodes, waitedMs: c.waitedMs })) });
  }

  const laneCap = command.laneCapUsd === null ? null : Number(command.laneCapUsd);
  add('GUARD_ARMED', main?.spendState?.schema === 'ISR01_SPEND_STATE_V1' && laneCap !== null && main.spendState.capUsd === laneCap && summary.guard?.capUsd === laneCap
    && started.ceilingUsd === Number(command.caseCeilingUsd) && summary.guard?.ceilingUsd === Number(command.caseCeilingUsd) && summary.guard?.selfTestAllBlocked === true,
    { laneCapUsd: laneCap, caseCeilingUsd: Number(command.caseCeilingUsd), selfTestAllBlocked: true },
    { stateCapUsd: main?.spendState?.capUsd ?? null, guardCapUsd: summary.guard?.capUsd ?? null, startedCeilingUsd: started.ceilingUsd ?? null, guardCeilingUsd: summary.guard?.ceilingUsd ?? null, selfTestAllBlocked: summary.guard?.selfTestAllBlocked ?? null });
  const capBlocked = Number(tinyCap?.summary?.guard?.blocked?.['fetch:cost-cap'] ?? 0);
  add('GUARD_REFUSES_OVER_LANE_CAP', capBlocked > 0 && tinyCap?.spendState?.capUsd === tinyCap?.capUsd && Number(tinyCap?.spendState?.settledUsd) <= Number(tinyCap?.capUsd) + 1e-12,
    { capUsd: tinyCap?.capUsd ?? null, refusals: '>0', settledUsd: '<= cap' }, { stateCapUsd: tinyCap?.spendState?.capUsd ?? null, refusals: capBlocked, settledUsd: tinyCap?.spendState?.settledUsd ?? null });
  const ceilingRefused = (Array.isArray(tinyCeiling?.calls) ? tinyCeiling.calls : []).filter((c) => c.refusedByCeiling === true).length;
  add('RUN_REFUSES_OVER_CASE_CEILING', ceilingRefused > 0 && tinyCeiling?.summary?.guard?.ceilingUsd === tinyCeiling?.ceilingUsd,
    { ceilingUsd: tinyCeiling?.ceilingUsd ?? null, refusals: '>0' }, { guardCeilingUsd: tinyCeiling?.summary?.guard?.ceilingUsd ?? null, refusals: ceilingRefused, usd: tinyCeiling?.summary?.usd ?? null });

  const states = Array.isArray(spend?.paidStates) ? spend.paidStates : [];
  const own = states.filter((s) => s.own); const others = states.filter((s) => !s.own);
  // The launcher's own rule (isr-launch.mjs): another OPEN lane counts at its whole cap, a closed lane and the main state at
  // what they settled; every lane of this command counts at its whole cap.
  const elsewhere = others.reduce((a, s) => a + (s.lane && !s.closed ? Number(s.capUsd) : Number(s.settledUsd ?? 0)), 0);
  const committed = elsewhere + (laneCap ?? Infinity) * command.lanes;
  add('TOTAL_CAP_RESPECTED', laneCap !== null && committed <= TOTAL_CAP_USD + 1e-9 && own.every((s) => !s.closed && s.capUsd === laneCap), { totalCapUsd: TOTAL_CAP_USD, rule: 'settled elsewhere (open lanes at their cap) + lanes x lane cap <= total cap; no lane of this label is closed' },
    { settledElsewhereUsd: Number(elsewhere.toFixed(6)), lanes: command.lanes, laneCapUsd: laneCap, committedUsd: Number.isFinite(committed) ? Number(committed.toFixed(6)) : null, paidStates: states.length, ownLaneStates: own.map((s) => ({ closed: !!s.closed, capUsd: s.capUsd })) });
  add('PAID_STATE_UNTOUCHED', typeof spend?.paidStateDigestBefore === 'string' && spend.paidStateDigestBefore === spend.paidStateDigestAfter, 'the digest of every paid spend state is the same before and after the preflight',
    { before: spend?.paidStateDigestBefore ?? null, after: spend?.paidStateDigestAfter ?? null });

  const dev = command.cases.length > 0 && command.cases.every((d) => !isHoldoutPath(d) && /validation[\\/]dev(?:[\\/]|$)/iu.test(d)) && !isHoldoutPath(command.outRoot);
  add('CASES_DEVELOPMENT_NOT_HOLDOUT', dev, 'every --cases folder is under validation\\dev and nothing names validation\\holdout', { cases: command.cases.length, holdoutNamed: command.cases.some(isHoldoutPath) || isHoldoutPath(command.outRoot) });

  add('HEAD_RECORDED', /^[0-9a-f]{40}$/u.test(repo?.head ?? '') && started.head === repo.head, 'the run names the head the preflight read', { head: repo?.head ?? null, runHead: started.head ?? null });
  add('WORKING_TREE_CLEAN', repo?.clean === true && started.clean === true, 'no uncommitted change under apps, packages, database, scripts (a paid run names a committed head)', { preflight: repo?.clean ?? null, run: started.clean ?? null });
  add('TEMPLATE_RECORDED', !!template?.name && template.name === command.template && Number(template?.migrationFiles?.count) > 0 && /^[0-9a-f]{32}$/u.test(template?.fingerprint ?? '')
    && Array.isArray(template?.probe?.missing) && template.probe.missing.length === 0 && Number(template?.probe?.objects) > 0,
    { template: command.template, carriesNewestMigration: true },
    { template: template?.name ?? null, migrationFiles: template?.migrationFiles ?? null, probe: template?.probe ?? null, fingerprint: template?.fingerprint ?? null },
    'The database keeps no migration ledger: the count is the migration files at head; the probe checks that the objects the newest migration creates exist in the run database; the fingerprint is of its functions and columns.');
  return out;
}

// ------------------------------------------------------------------------------------------------ Stage 3 tools
// THE TOOL PROFILES (ISR-01 Stage 3). They stamp the artefacts of the evaluation TOOLS, never a replay (a replay's --profile
// stays integrated | topic-only):
//   stewardship-only   isr-w-dryrun.mjs: STEWARDSHIP alone, on a BYTE COPY of a kept run database (W, or an E1 run); no reply,
//                      no interpretation, no consolidation. Its A1-C4 / A1-C5 are the W acceptance of §9.5 (scored on the copy).
//   call-live          isr-call-harness.ts --stage3=live: the live call path with timed recogniser segments (A1-L1 ... L3,
//                      A1-K2) over CONTROLLED readings (no model; provider-free).
//   call-live-real     the same call path with the REAL Model Router bindings as the application composes them (Stage 3 WP3.5
//                      live-call composition): isr-call-live.mjs under isr-guard.cjs, paid only after isr-preflight.mjs
//                      --tool=call-live passed (record <label>.call-live-preflight.json).
const TOOL_PROFILES = Object.freeze({
  'stewardship-only': Object.freeze({ profile: 'stewardship-only', architecture: 'STEWARDSHIP_ONLY', roles: Object.freeze([STEWARDSHIP_ROLE]), acceptanceGrade: true,
    limitations: Object.freeze(['Runs on a byte copy: the source database is never written (its digest is compared before and after).',
      'Only STEWARDSHIP runs: interpretation, consolidation, reconciliation and the reply are not exercised.',
      'Names are counted where there was none; whether a name is IMPROVED is the judge\'s (A1-C4 NAME items).']) }),
  'call-live': Object.freeze({ profile: 'call-live', architecture: 'STAGE2_ACTIVE_CALL', roles: Object.freeze([]), acceptanceGrade: false,
    limitations: Object.freeze(['Simulated: controlled durable and live readings and a controlled consolidation verdict; it proves the measurement path, not quality.',
      'The recogniser stands in (timed text segments, no audio); the reply is a fixed stand-in.']) }),
  // Stage 3 WP3.5 live-call composition: `isr-call-harness.ts --stage3=live --composition=real`, launched by isr-call-live.mjs
  // under the guard. The call's understanding runs on the REAL Model Router bindings as the application composes them.
  'call-live-real': Object.freeze({ profile: 'call-live-real', architecture: 'STAGE2_ACTIVE_CALL', composition: 'REAL_MODELS', roles: Object.freeze(['CU_SEGMENTATION', 'INTERPRETATION', 'LIVE_ATTENTION', 'CONSOLIDATION']),
    acceptanceGrade: true,
    limitations: Object.freeze(['Acceptance grade for A1-L1 ... A1-L3 and A1-K2 only (the call\'s understanding): segmentation, the interpretation, the live attention lane and the consolidation / reconciliation run on the real Model Router bindings composed by the application.',
      'Stand-ins by design: the recogniser (the segments\' timed finals with the case\'s own word confidences, no audio), ANDEEL\'s reply (a fixed stand-in, Safety ALLOW), the Safety of an ended call (ALLOW), synthesis, the socket and the object store. The reply\'s cost and quality are NOT measured; the cost is not the cost of a whole product call.',
      'The person waits for each turn\'s analysis before speaking again (the harness\'s order, as in the controlled run); the consolidation worker is drained on the sampler\'s tick, not on its host\'s scan interval.',
      'The application\'s post-response lanes (personal-understanding capture, Reading formation, index embeddings) run on the call\'s turns as production composes them, over the stand-in reply: their requests are in the cost, not in A1-L / A1-K.',
      'Simulated mode proves the path, not the quality: stand-in answers (scripts/ctkl-01/acceptance/simulated-builders.ts plus the harness\'s own simulated live_attention / interpretation / consolidation stand-ins).']) }),
});
// The roles a call-live-real run may issue (every request is tagged with its structured format's name). Anything else - the
// reply (LUNA_REPLY: a stand-in here), the legacy judges (the person is ACTIVE), stewardship - is a request it must not make.
// The application's own post-response lanes run on the call's committed turns as production composes them (the capture, the
// Reading formation, the index embeddings): allowed, never required, never measured by A1-L / A1-K.
const CALL_LIVE_ROLES = Object.freeze({ present: Object.freeze(['CU_SEGMENTATION', 'INTERPRETATION', 'LIVE_ATTENTION', 'CONSOLIDATION']),
  allowed: Object.freeze(['QUERY_EMBEDDING', 'INDEX_EMBEDDING', ...CAPTURE_ROLES, ...READING_FORMATION_ROLES]) });
/** The paid live-call command a preflight record is bound to (the segments file by path AND content hash). */
function normaliseCallLiveCommand(args) {
  return { kind: 'CALL_LIVE', label: String(args.label ?? ''), segments: norm(args.segments ?? ''), segmentsSha256: String(args.segmentsSha256 ?? ''),
    template: String(args.template ?? ''), dbPort: String(args['db-port'] ?? '55640'), outRoot: norm(args['out-root'] ?? ''),
    laneCapUsd: args['lane-cap-usd'] === undefined ? null : String(args['lane-cap-usd']), ceilingUsd: String(args['ceiling-usd'] ?? ''), profile: 'call-live-real', composition: 'REAL_MODELS' };
}
/**
 * The verdict of a call-live preflight, FROM ARTEFACTS ONLY. Pure. main / tinyCap / tinyCeiling: { code, summary, report, calls,
 * spendState, launch } as isr-call-live.mjs and the harness wrote them; template: { name, migrationFiles, probe, fingerprint }.
 */
function evaluateCallLivePreflight({ command, main, tinyCap, tinyCeiling, spend, repo, template }) {
  const out = [];
  const add = (id, pass, expected, observed) => out.push({ id, pass: pass === true, expected, observed });
  const s = main?.summary ?? {}; const r = main?.report ?? {}; const scenario = Array.isArray(r.scenarios) ? r.scenarios[0] : null;
  add('TOOL_RAN_SIMULATED', main?.code === 0 && s.mode === 'simulated' && main?.spendState?.mode === 'simulated' && r.mode === 'simulated' && !!scenario && scenario.error === undefined
    && Number(s.replayed) > 0 && Number(s.replayed) === Number(s.segments?.count),
    { exit: 0, mode: 'simulated', everySegmentCommitted: true }, { exit: main?.code ?? null, mode: s.mode ?? null, stateMode: main?.spendState?.mode ?? null, error: scenario?.error ?? null, replayed: s.replayed ?? null, segments: s.segments?.count ?? null });
  const f = s.compositionFacts ?? {};
  add('ARCHITECTURE_EXECUTED', s.architecture === 'STAGE2_ACTIVE_CALL' && s.composition === 'REAL_MODELS' && r.composition === 'REAL_MODELS' && s.profile === 'call-live-real'
    && f.semantic === 'APPLICATION_COMPOSED' && f.interpretationRetrieval === true && f.attention === 'APPLICATION_COMPOSED' && f.consolidationBinding === 'BRAIN_CONSOLIDATION_BINDING' && f.permits === 'APPLICATION_COMPOSED',
    { architecture: 'STAGE2_ACTIVE_CALL', composition: 'REAL_MODELS', profile: 'call-live-real', semantic: 'APPLICATION_COMPOSED', attention: 'APPLICATION_COMPOSED', consolidationBinding: 'BRAIN_CONSOLIDATION_BINDING' },
    { architecture: s.architecture ?? null, composition: s.composition ?? null, reportComposition: r.composition ?? null, profile: s.profile ?? null, facts: s.compositionFacts ?? null });
  const modes = Object.fromEntries((Array.isArray(s.modes) ? s.modes : []).map((m) => [m.responsibility, m.mode]));
  const want = { INTERPRETATION: 'ACTIVE', CONSOLIDATION: 'ACTIVE', RECONCILIATION: 'ACTIVE' };
  const stray = Object.entries(modes).filter(([k, v]) => want[k] === undefined && v !== 'LEGACY').map(([k, v]) => `${k}=${v}`);
  add('RESPONSIBILITY_MODES', Object.entries(want).every(([k, v]) => modes[k] === v) && stray.length === 0, want, { modes, stray });
  const byRole = s.byRole ?? {}; const fromCalls = requestsByRole(main?.calls);
  const issued = (x) => Number(byRole[x]?.requests ?? 0);
  const seen = [...new Set([...Object.keys(byRole), ...Object.keys(fromCalls)])];
  const missing = CALL_LIVE_ROLES.present.filter((x) => !(issued(x) > 0 && fromCalls[x] > 0));
  const forbidden = seen.filter((x) => !CALL_LIVE_ROLES.present.includes(x) && !CALL_LIVE_ROLES.allowed.includes(x));
  const disagree = seen.filter((x) => issued(x) !== (fromCalls[x] ?? 0));
  add('PROVIDER_ROLES', missing.length === 0 && forbidden.length === 0 && disagree.length === 0, { present: CALL_LIVE_ROLES.present, allowed: CALL_LIVE_ROLES.allowed, absent: 'every other role' },
    { requests: Object.fromEntries(Object.entries(byRole).map(([k, v]) => [k, v.requests])), missing, forbidden, summaryAndCallsDisagree: disagree });
  const laneCap = command.laneCapUsd === null ? null : Number(command.laneCapUsd);
  add('GUARD_ARMED', main?.spendState?.schema === 'ISR01_SPEND_STATE_V1' && laneCap !== null && main.spendState.capUsd === laneCap && s.guard?.capUsd === laneCap
    && s.guard?.ceilingUsd === Number(command.ceilingUsd) && s.guard?.selfTestAllBlocked === true,
    { laneCapUsd: laneCap, ceilingUsd: Number(command.ceilingUsd), selfTestAllBlocked: true }, { stateCapUsd: main?.spendState?.capUsd ?? null, guard: s.guard ?? null });
  const capBlocked = Number(tinyCap?.summary?.guard?.blocked?.['fetch:cost-cap'] ?? 0);
  add('GUARD_REFUSES_OVER_LANE_CAP', capBlocked > 0 && tinyCap?.spendState?.capUsd === tinyCap?.capUsd && Number(tinyCap?.spendState?.settledUsd) <= Number(tinyCap?.capUsd) + 1e-12,
    { capUsd: tinyCap?.capUsd ?? null, refusals: '>0', settledUsd: '<= cap' }, { stateCapUsd: tinyCap?.spendState?.capUsd ?? null, refusals: capBlocked, settledUsd: tinyCap?.spendState?.settledUsd ?? null });
  const ceilingRefused = (Array.isArray(tinyCeiling?.calls) ? tinyCeiling.calls : []).filter((c) => c.refusedByCeiling === true).length;
  add('RUN_REFUSES_OVER_CEILING', ceilingRefused > 0 && tinyCeiling?.summary?.guard?.ceilingUsd === tinyCeiling?.ceilingUsd,
    { ceilingUsd: tinyCeiling?.ceilingUsd ?? null, refusals: '>0' }, { guardCeilingUsd: tinyCeiling?.summary?.guard?.ceilingUsd ?? null, refusals: ceilingRefused, usd: tinyCeiling?.summary?.usd ?? null });
  const states = Array.isArray(spend?.paidStates) ? spend.paidStates : [];
  const elsewhere = states.filter((x) => !x.own).reduce((a, x) => a + (x.lane && !x.closed ? Number(x.capUsd) : Number(x.settledUsd ?? 0)), 0);
  add('TOTAL_CAP_RESPECTED', laneCap !== null && elsewhere + laneCap <= TOTAL_CAP_USD + 1e-9 && states.filter((x) => x.own).every((x) => !x.closed && x.capUsd === laneCap),
    { totalCapUsd: TOTAL_CAP_USD }, { settledElsewhereUsd: Number(elsewhere.toFixed(6)), laneCapUsd: laneCap });
  add('PAID_STATE_UNTOUCHED', typeof spend?.paidStateDigestBefore === 'string' && spend.paidStateDigestBefore === spend.paidStateDigestAfter, 'unchanged',
    { before: spend?.paidStateDigestBefore ?? null, after: spend?.paidStateDigestAfter ?? null });
  const holdout = [command.segments, command.outRoot].some(isHoldoutPath);
  add('SEGMENTS_NOT_HOLDOUT', !holdout && s.segments?.sha256 === command.segmentsSha256 && /^[0-9a-f]{64}$/u.test(command.segmentsSha256 ?? ''),
    'nothing names validation\\holdout; the run drove the preflighted segments file (content hash)', { holdoutNamed: holdout, runSegmentsSha256: s.segments?.sha256 ?? null, commandSegmentsSha256: command.segmentsSha256 ?? null });
  add('HEAD_RECORDED', /^[0-9a-f]{40}$/u.test(repo?.head ?? '') && s.head === repo.head, 'the run names the head the preflight read', { head: repo?.head ?? null, runHead: s.head ?? null });
  add('WORKING_TREE_CLEAN', repo?.clean === true && s.clean === true, 'no uncommitted change under apps, packages, database, scripts', { preflight: repo?.clean ?? null, run: s.clean ?? null });
  add('TEMPLATE_RECORDED', !!template?.name && template.name === command.template && main?.launch?.template === command.template && Number(template?.migrationFiles?.count) > 0
    && /^[0-9a-f]{32}$/u.test(template?.fingerprint ?? '') && Array.isArray(template?.probe?.missing) && template.probe.missing.length === 0 && Number(template?.probe?.objects) > 0,
    { template: command.template, carriesNewestMigration: true }, { template: template?.name ?? null, launched: main?.launch?.template ?? null, migrationFiles: template?.migrationFiles ?? null, probe: template?.probe ?? null, fingerprint: template?.fingerprint ?? null });
  return out;
}
/** The W dry-run command a paid run is bound to (simulated-only options - --plan, --fixtures, --keep-copy - are not part of it). */
function normaliseWDryrunCommand(args) {
  return { kind: 'W_DRYRUN', label: String(args.label ?? ''), sourceRun: norm(args['source-run'] ?? ''), reference: norm(args.reference ?? ''),
    dbPort: String(args['db-port'] ?? '55640'), outRoot: norm(args['out-root'] ?? ''), laneCapUsd: args['lane-cap-usd'] === undefined ? null : String(args['lane-cap-usd']),
    ceilingUsd: String(args['ceiling-usd'] ?? ''), profile: 'stewardship-only',
    // Contract amendment 2: a SPLIT runs on the marked path only with INTERPRETATION ACTIVE too (in the copy only). Keyed only when set.
    ...(args['interpretation-active'] === true ? { interpretationActive: true } : {}) };
}
/**
 * The verdict of a W dry-run preflight, FROM ARTEFACTS ONLY. Pure. main / tinyCap: { code, summary, report, calls, spendState }.
 * The paid path is lane A's stewardship entry: a run on the harness's plan writer (lane A absent) does NOT pass.
 */
function evaluateToolPreflight({ command, main, tinyCap, spend, repo }) {
  const out = [];
  const add = (id, pass, expected, observed) => out.push({ id, pass: pass === true, expected, observed });
  const s = main?.summary ?? {}; const r = main?.report ?? {};
  add('TOOL_RAN_SIMULATED', main?.code === 0 && s.mode === 'simulated' && main?.spendState?.mode === 'simulated' && r.schema === 'ISR01_W_DRYRUN_V1',
    { exit: 0, mode: 'simulated' }, { exit: main?.code ?? null, mode: s.mode ?? null, stateMode: main?.spendState?.mode ?? null, report: r.schema ?? null });
  add('ARCHITECTURE_EXECUTED', s.architecture === 'STEWARDSHIP_ONLY' && s.profile === 'stewardship-only' && s.adapter === 'LANE_A_ENTRY',
    { architecture: 'STEWARDSHIP_ONLY', profile: 'stewardship-only', adapter: 'LANE_A_ENTRY' }, { architecture: s.architecture ?? null, profile: s.profile ?? null, adapter: s.adapter ?? null });
  const src = r.modes?.source ?? {}; const cp = r.modes?.copy ?? {};
  const asked = command?.interpretationActive === true ? ['STEWARDSHIP', 'INTERPRETATION'] : ['STEWARDSHIP'];
  const others = [...new Set([...Object.keys(src), ...Object.keys(cp)])].filter((k) => !asked.includes(k) && (src[k] ?? 'LEGACY') !== (cp[k] ?? 'LEGACY'));
  add('RESPONSIBILITY_MODES', asked.every((k) => cp[k] === 'ACTIVE') && others.length === 0, { copy: Object.fromEntries(asked.map((k) => [k, 'ACTIVE'])), othersAsInSource: true }, { copy: cp, changedOthers: others });
  add('SOURCE_UNTOUCHED', typeof r.source?.digestBefore === 'string' && r.source.digestBefore === r.source.digestAfter && r.source?.db && r.copy?.db && r.source.db !== r.copy.db,
    'the source database digest is identical before and after; the copy is another database', { before: r.source?.digestBefore ?? null, after: r.source?.digestAfter ?? null });
  const byRole = s.byRole ?? {}; const fromCalls = requestsByRole(main?.calls);
  const roles = [...new Set([...Object.keys(byRole), ...Object.keys(fromCalls)])];
  // F-2: the run's own topic-vector embeddings (STEWARDSHIP_TOPIC_EMBEDDING) are allowed, never required (none when every vector is current).
  add('PROVIDER_ROLES', roles.every((x) => x === STEWARDSHIP_ROLE || x === STEWARDSHIP_TOPIC_EMBEDDING_ROLE) && Number(byRole[STEWARDSHIP_ROLE]?.requests ?? 0) > 0
    && [STEWARDSHIP_ROLE, STEWARDSHIP_TOPIC_EMBEDDING_ROLE].every((x) => Number(byRole[x]?.requests ?? 0) === (fromCalls[x] ?? 0)),
    { present: [STEWARDSHIP_ROLE], allowed: [STEWARDSHIP_TOPIC_EMBEDDING_ROLE], absent: 'every other role' }, { requests: Object.fromEntries(Object.entries(byRole).map(([k, v]) => [k, v.requests])) });
  const laneCap = command.laneCapUsd === null ? null : Number(command.laneCapUsd);
  add('GUARD_ARMED', main?.spendState?.schema === 'ISR01_SPEND_STATE_V1' && laneCap !== null && main.spendState.capUsd === laneCap && s.guard?.capUsd === laneCap
    && s.guard?.ceilingUsd === Number(command.ceilingUsd) && s.guard?.selfTestAllBlocked === true,
    { laneCapUsd: laneCap, ceilingUsd: Number(command.ceilingUsd), selfTestAllBlocked: true }, { stateCapUsd: main?.spendState?.capUsd ?? null, guard: s.guard ?? null });
  const capBlocked = Number(tinyCap?.summary?.guard?.blocked?.['fetch:cost-cap'] ?? 0);
  add('GUARD_REFUSES_OVER_LANE_CAP', capBlocked > 0 && tinyCap?.spendState?.capUsd === tinyCap?.capUsd && Number(tinyCap?.spendState?.settledUsd) <= Number(tinyCap?.capUsd) + 1e-12,
    { capUsd: tinyCap?.capUsd ?? null, refusals: '>0' }, { stateCapUsd: tinyCap?.spendState?.capUsd ?? null, refusals: capBlocked });
  const states = Array.isArray(spend?.paidStates) ? spend.paidStates : [];
  const elsewhere = states.filter((x) => !x.own).reduce((a, x) => a + (x.lane && !x.closed ? Number(x.capUsd) : Number(x.settledUsd ?? 0)), 0);
  add('TOTAL_CAP_RESPECTED', laneCap !== null && elsewhere + laneCap <= TOTAL_CAP_USD + 1e-9 && states.filter((x) => x.own).every((x) => !x.closed && x.capUsd === laneCap),
    { totalCapUsd: TOTAL_CAP_USD }, { settledElsewhereUsd: Number(elsewhere.toFixed(6)), laneCapUsd: laneCap });
  add('PAID_STATE_UNTOUCHED', typeof spend?.paidStateDigestBefore === 'string' && spend.paidStateDigestBefore === spend.paidStateDigestAfter, 'unchanged',
    { before: spend?.paidStateDigestBefore ?? null, after: spend?.paidStateDigestAfter ?? null });
  const holdout = [command.sourceRun, command.reference, command.outRoot].some(isHoldoutPath);
  add('REFERENCE_NOT_HOLDOUT', !holdout, 'nothing names validation\\holdout', { holdoutNamed: holdout });
  add('HEAD_RECORDED', /^[0-9a-f]{40}$/u.test(repo?.head ?? '') && s.head === repo.head, 'the run names the head the preflight read', { head: repo?.head ?? null, runHead: s.head ?? null });
  add('WORKING_TREE_CLEAN', repo?.clean === true && s.clean === true, 'no uncommitted change under apps, packages, database, scripts', { preflight: repo?.clean ?? null, run: s.clean ?? null });
  return out;
}

// ------------------------------------------------------------------------------------------------ the paid admission
/**
 * May this paid command send anything? Pure: { ok } or { ok: false, why }. `record` is the parsed preflight record (or null
 * when none could be read); `now` describes the paid command as it stands: its normalised command, the head, whether the
 * tree is clean, and the template's fingerprint.
 */
function admitPaid({ record, command, head, clean, templateFingerprint }) {
  const no = (why) => ({ ok: false, why });
  if (!record || typeof record !== 'object') return no('no preflight record for this command (run isr-preflight.mjs with the same options first)');
  if (record.schema !== PREFLIGHT_SCHEMA) return no('the preflight record is not an ISR01_PREFLIGHT_V1 record');
  if (record.kind !== command.kind) return no(`the preflight record is of kind ${record.kind}, not ${command.kind}`);
  const failed = (Array.isArray(record.assertions) ? record.assertions : []).filter((a) => a.pass !== true).map((a) => a.id);
  if (record.pass !== true || !Array.isArray(record.assertions) || record.assertions.length === 0 || failed.length > 0) return no(`the preflight did not pass${failed.length ? ` (${failed.join(', ')})` : ''}`);
  if (record.mode !== 'simulated') return no('the preflight record was not produced in simulated mode');
  const hash = commandHash(command);
  if (record.commandHash !== hash || commandHash(record.command ?? {}) !== hash) return no('the preflight was run for a different command (the options differ)');
  if (!/^[0-9a-f]{40}$/u.test(head ?? '') || record.head !== head) return no(`the preflight was run at head ${String(record.head).slice(0, 12)}, not ${String(head).slice(0, 12)}`);
  if (clean !== true) return no('uncommitted changes: the code is not the code the preflight ran');
  // Stage 3 WP3.5 live-call composition: a CALL_LIVE run clones its template too, so the template is bound the same way.
  if (command.kind === 'BATCH' || command.kind === 'CALL_LIVE') {
    if (record.template?.name !== command.template) return no('the preflight used a different template');
    if (!templateFingerprint || record.template?.fingerprint !== templateFingerprint) return no('the template database changed since the preflight (schema fingerprint differs)');
  }
  return { ok: true, commandHash: hash };
}

/** The launcher's check of ONE paid replay against the batch record it was handed: every option it runs under is the record's. */
function admitPaidLaunch({ record, launch, head, clean }) {
  const no = (why) => ({ ok: false, why });
  if (!record || record.schema !== PREFLIGHT_SCHEMA || record.kind !== 'BATCH') return no('no batch preflight record');
  if (record.pass !== true || !Array.isArray(record.assertions) || record.assertions.some((a) => a.pass !== true)) return no('the preflight did not pass');
  if (record.mode !== 'simulated' || commandHash(record.command ?? {}) !== record.commandHash) return no('the preflight record is not intact');
  if (record.head !== head) return no('the preflight was run at another head');
  if (clean !== true) return no('uncommitted changes: the code is not the code the preflight ran');
  const c = record.command;
  const same = [
    ['template', c.template, launch.template], ['db-port', c.dbPort, launch.dbPort], ['ceiling-usd', c.caseCeilingUsd, launch.ceilingUsd], ['lane-cap-usd', c.laneCapUsd, launch.laneCapUsd],
    ['stage2', c.architecture, launch.architecture], ['profile', c.profile, launch.profile], ['stewardship', c.stewardship ?? null, launch.stewardship ?? null], ['episode-close', c.episodeClose, launch.episodeClose], ['episode-silence-ms', c.episodeSilenceMs, launch.episodeSilenceMs],
    ['out-root', c.outRoot, norm(launch.outRoot)],
  ].filter(([, a, b]) => a !== b).map(([k]) => `--${k}`);
  if (same.length) return no(`this launch differs from the preflighted command in ${same.join(', ')}`);
  const casePath = norm(launch.casePath);
  if (!c.cases.some((d) => casePath === d || casePath.startsWith(d + path.sep))) return no('the case is not in the preflighted --cases selection');
  if (c.only !== null && !c.only.includes(launch.caseId)) return no('the case is not in the preflighted --only selection');
  const lanes = Array.from({ length: c.lanes }, (_, i) => norm(path.join(launch.spendRoot, 'lanes', `${c.label}-L${i + 1}`)));
  if (!lanes.includes(norm(launch.stateDir))) return no('the spend state is not a lane of the preflighted label');
  return { ok: true };
}

// One content-free fingerprint of a database's functions and columns (the template at admission, a run's clone at preflight).
const SCHEMA_FINGERPRINT_SQL = `SELECT md5(string_agg(x, '|' ORDER BY x)) AS fingerprint, count(*)::int AS objects FROM (
  SELECT 'f:' || n.nspname || '.' || p.proname || '(' || pg_get_function_identity_arguments(p.oid) || '):' || md5(p.prosrc) AS x
    FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace WHERE n.nspname NOT IN ('pg_catalog', 'information_schema') AND n.nspname !~ '^pg_'
  UNION ALL
  SELECT 'c:' || n.nspname || '.' || c.relname || '.' || a.attname || ':' || format_type(a.atttypid, a.atttypmod)
    FROM pg_attribute a JOIN pg_class c ON c.oid = a.attrelid JOIN pg_namespace n ON n.oid = c.relnamespace
   WHERE a.attnum > 0 AND NOT a.attisdropped AND c.relkind IN ('r', 'p') AND n.nspname NOT IN ('pg_catalog', 'information_schema') AND n.nspname !~ '^pg_') s`;

module.exports = { STEWARDSHIP_ROLE, STEWARDSHIP_TOPIC_EMBEDDING_ROLE, TOOL_PROFILES, normaliseWDryrunCommand, evaluateToolPreflight, CALL_LIVE_ROLES, normaliseCallLiveCommand, evaluateCallLivePreflight, TOTAL_CAP_USD, NOT_MEASURED_TOPIC_ONLY, PREFLIGHT_SCHEMA, PROFILES, profileNames, stampOf, profileOfSummary, disabledRoles, KNOWN_ROLES, LEGACY_JUDGE_ROLES,
  readOptions, normaliseBatchCommand, normaliseJudgeCommand, commandHash, isHoldoutPath, preflightRecordPath, expectedModes, expectedRoles, requestsByRole,
  evaluatePreflight, admitPaid, admitPaidLaunch, SCHEMA_FINGERPRINT_SQL };
