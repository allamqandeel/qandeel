// INTEL-SEMANTIC-REVIEW-01 - the FREE end-to-end Stage 2 ACTIVE path (ISR-01 ARC 1 Stage 2 corrective, 9.8).
// STAGE 6A (0304, 2026-12-24): this checkout has ONE path. What this tool starts or compares that is not on it (the per-message capture,
// consolidation, stewardship, the LEGACY and per-responsibility modes) no longer exists here. Its stored runs stay readable; to run it
// again as it was, check out the tag andeel-recovery-unified-pre-6a1. Today's paid and free runs: stage4/isr-stage4-launch.mjs.
//
//   node scripts/intel-semantic-review-01/isr-stage2-active-path.mjs [--template=isr_tpl_s2] [--db-port=55640] [--out=<report.json>]
//
// ZERO COST, NO PROVIDER, NO NETWORK: every run below is the launcher's --simulated mode (the guard refuses any real request)
// or the call harness (no provider exists behind it). Repeatable: each run clones the template into its own disposable
// isr_* database and writes under E:\QANDEEL_REPORTS\INTEL-SEMANTIC-REVIEW-01\runs\simulated\stage2-active-path\<stamp>.
//
// WHAT RUNS (the same synthetic case, cases/stage2-active-path.json: written exchanges and one voice message)
//   ACTIVE    the real Nest application, the person ACTIVE for INTERPRETATION + CONSOLIDATION + RECONCILIATION, the
//             application's consolidation worker ON, controlled consolidation answers (fixtures/stage2-knowledge.cjs).
//   LEGACY    the control: the same case, nothing set - the old path.
//   FAILURE   ACTIVE with the provider failing for every interpretation and consolidation (fixtures/stage2-provider-failure.cjs).
//   CFAILURE  ACTIVE with ONLY the consolidation's provider failing (fixtures/stage2-consolidation-failure.cjs).
//   CALL      a simulated call (isr-call-harness.ts --stage2=active): two spoken turns, each half through the interpreted
//             call-half writer, the REAL InterpretationRuntime over the database and a controlled interpretation.
//   RECONCILE seven simulated calls (isr-call-harness.ts --stage2=reconcile; one person each) in ONE database, with the REAL
//             provisional attention lane over a controlled evaluator: the live reading of the third line points at the
//             FIRST topic of the call, the interpretation commits that line under the SECOND - so 0204's settlement
//             (0271's detection) opens a reconciliation item. Then the real Nest application is booted over a COPY of
//             that database (isr-launch.mjs --drain=consolidation, its consolidation worker ON, controlled answers:
//             fixtures/stage2-reconciliation.cjs) and its own worker decides every item: LIVE_ADOPTED, DURABLE_STANDS,
//             BOTH_REFINED, STILL_OPEN and a decision refused STALE; two controls (RECONCILIATION LEGACY; no mode at all).
//             Everything is asserted in the two databases (before: the calls' own; after: the drained copy).
//
// WHAT IS ASSERTED, in the databases the runs left (content-free: versions, kinds, codes, counts): see `checks` below. A
// check that needs migration 0272 (the atomic grounded revision, the detachment, the hearing preview) is reported
// NOT_EXERCISED on a template below 272 - never passed, never failed - and the report says which.
// Exit code: 0 when no check FAILED, 1 otherwise.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = resolve(HERE, '..', '..');
const { Client } = createRequire(join(REPO, 'apps', 'api', 'package.json'))('pg');
const opt = (name) => process.argv.slice(2).find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3);
const TEMPLATE = opt('template') ?? 'isr_tpl_s2';
const PORT = Number(opt('db-port') ?? 55640);
if (!/^isr_tpl_[a-z0-9_]+$/u.test(TEMPLATE) || (PORT !== 55640 && PORT !== 55630)) { console.error('REFUSED: --template=isr_tpl_* on --db-port=55640|55630'); process.exit(2); }
const stamp = new Date().toISOString().replace(/[-:TZ.]/gu, '').slice(0, 14);
const ROOT = join('E:\\QANDEEL_REPORTS\\INTEL-SEMANTIC-REVIEW-01\\runs\\simulated\\stage2-active-path', stamp);
mkdirSync(ROOT, { recursive: true });
const CASE = join(HERE, 'cases', 'stage2-active-path.json');
// DECLARED RE-ANCHOR (ISR-01 Stage 3 contract §3.4 / §7 amendment 6, the creation-time duplicate guard): v6, schema 2.
// Previous pins: 'isr-01-interpretation-v5' and schema 1 (v4 added the topicCorrection / correctionAnswer rule; v5 its natural
// separation, amendment 4; v6 only the duplicate guard: possiblySame topics and differsFrom).
// DECLARED RE-ANCHOR (Stage 3 candidate B, "Maximum Cognitive Freedom"): v8 (previous pin 'isr-01-interpretation-v7'); schema 2.
const INTERPRETATION_PROMPT = 'isr-01-interpretation-v8';
const INTERPRETATION_SCHEMA = 2;
const log = (m) => console.error(`[stage2-active-path] ${m}`);

const db = async (name, fn) => { const c = new Client({ host: '127.0.0.1', port: PORT, user: 'postgres', password: 'postgres', database: name }); await c.connect(); try { return await fn((sql, p = []) => c.query(sql, p).then((r) => r.rows)); } finally { await c.end(); } };

// ---------------------------------------------------------------------------------------------------- the template's level
const level = await db(TEMPLATE, async (q) => {
  const have = (await q("SELECT proname FROM pg_proc WHERE proname IN ('server_record_grounded_revision_v1', 'server_preview_unit_hearing_v1', 'server_decide_reconciliation_v1', 'server_enqueue_consolidation_v1', 'reconsider_reconciliation_v1')")).map((r) => r.proname);
  if (!have.includes('server_enqueue_consolidation_v1')) throw new Error(`REFUSED: ${TEMPLATE} is below migration 0271`);
  if (have.includes('reconsider_reconciliation_v1')) return 275;
  return have.includes('server_record_grounded_revision_v1') && have.includes('server_preview_unit_hearing_v1') ? 272 : 271;
});
log(`template ${TEMPLATE} on ${PORT}: migration level ${level}`);

// ---------------------------------------------------------------------------------------------------- the runs
function replay(label, extra, caseFile = CASE, template = TEMPLATE) {
  const outRoot = join(ROOT, label);
  mkdirSync(outRoot, { recursive: true });
  const run = spawnSync(process.execPath, [join(HERE, 'isr-launch.mjs'), '--simulated', `--case=${caseFile}`, `--template=${template}`, `--db-port=${PORT}`, `--out-root=${outRoot}`, ...extra],
    { cwd: REPO, encoding: 'utf8', timeout: 1_800_000 });
  writeFileSync(join(outRoot, 'launch.log'), `${run.stdout ?? ''}\n${run.stderr ?? ''}`);
  const dir = readdirSync(outRoot).map((n) => join(outRoot, n)).find((d) => existsSync(join(d, 'started.json')));
  const read = (f) => (dir && existsSync(join(dir, f)) ? JSON.parse(readFileSync(join(dir, f), 'utf8')) : null);
  log(`${label}: launcher exit ${run.status}; ${dir ?? 'no run directory'}`);
  return { label, exit: run.status, dir, started: read('started.json'), person: read('person.json'), summary: read('summary.json'), calls: read('calls.json') ?? [], replies: read('replies.json') ?? [], understanding: read('understanding.json'), shown: read('fixture-observations.json'), drain: read('drain.json') };
}
const active = replay('active', ['--stage2=active', `--fixtures=${join(HERE, 'fixtures', 'stage2-knowledge.cjs')}`]);
const legacy = replay('legacy', []);
const failure = replay('failure', ['--stage2=active', `--fixtures=${join(HERE, 'fixtures', 'stage2-provider-failure.cjs')}`]);
const cfailure = replay('cfailure', ['--stage2=active', `--fixtures=${join(HERE, 'fixtures', 'stage2-consolidation-failure.cjs')}`]);

const callDb = `isr_s2ap_${stamp}`;
const clone = spawnSync(process.execPath, [join(HERE, 'isr-db.mjs'), 'clone', callDb, `--port=${PORT}`, `--from=${TEMPLATE}`], { cwd: REPO, encoding: 'utf8' });
const callOut = join(ROOT, 'call-report.json');
const callRun = clone.status === 0 ? spawnSync(process.execPath, [join(REPO, 'node_modules', 'ts-node', 'dist', 'bin.js'), '--project', join(REPO, 'apps', 'api', 'tsconfig.json'), join(HERE, 'isr-call-harness.ts'), '--stage2=active', `--out=${callOut}`],
  { cwd: REPO, env: { ...process.env, ISR_DB: callDb, ISR_PORT: String(PORT) }, encoding: 'utf8', timeout: 600_000 }) : { status: null };
const call = existsSync(callOut) ? JSON.parse(readFileSync(callOut, 'utf8')).scenarios[0] : null;
log(`call: harness exit ${callRun.status}`);

// ---------------------------------------------------------------------------------------------------- what the databases hold
async function facts(run) {
  if (!run.started?.db || !run.person?.user) return null;
  return db(run.started.db, async (q) => {
    const u = [run.person.user];
    const one = async (sql, p = u) => Number((await q(sql, p))[0]?.n ?? 0);
    const hearing = level < 272 ? null : await q(`SELECT h.ref, h.doubtful, h.source_modality FROM public.server_preview_unit_hearing_v1($1, (SELECT jsonb_agg(jsonb_build_object('ref', 'U' || x.session_position || '_' || left(x.session_id::text, 8), 'turnId', x.source_turn_id, 'spanStart', x.source_span_start, 'spanEnd', x.source_span_end))
        FROM public.conversation_units x WHERE x.user_id = $1 AND x.source_role = 'USER')) h`, u).catch((e) => [{ error: e.message.split('\n')[0] }]);
    // After a detachment: can the session's NEXT analysis still read its runtime context (the first read of every analysis)?
    const detachedSessions = level < 272 ? [] : await q(`SELECT DISTINCT x.session_id FROM cognition_private.understanding_revisions r JOIN public.conversation_units x ON x.id = r.subject_cu_id
       WHERE r.user_id = $1 AND r.detached`, u).catch(() => []);
    const afterDetachment = [];
    for (const s of detachedSessions) {
      afterDetachment.push(await q('SELECT 1 FROM public.get_conversation_full_semantic_runtime_context_v1($1, $2)', [s.session_id, run.person.user])
        .then(() => ({ runtimeContext: 'READABLE' }), (e) => ({ runtimeContext: 'REFUSED', error: e.message.split('\n')[0], detail: String(e.detail ?? '').replace(/[0-9a-f-]{36}/gu, '<batch>') })));
    }
    return {
      afterDetachment,
      modes: await q('SELECT responsibility, mode FROM cognition_private.activation_modes WHERE user_id = $1 ORDER BY 1', u),
      units: await one('SELECT count(*)::int n FROM public.conversation_units WHERE user_id = $1'),
      threads: await one('SELECT count(*)::int n FROM public.conversation_threads WHERE user_id = $1'),
      focus: await q('SELECT focus_prompt_version AS v, focus_provider AS provider, focus_model AS model, focus_schema_version AS schema, count(*)::int n FROM public.conversation_focus_commit_batches WHERE user_id = $1 GROUP BY 1, 2, 3, 4', u),
      thread: await q('SELECT thread_prompt_version AS v, count(*)::int n FROM public.conversation_thread_commit_batches WHERE user_id = $1 GROUP BY 1', u),
      continuity: await q('SELECT continuity_prompt_version AS v, count(*)::int n FROM public.conversation_thread_semantic_commit_batches WHERE user_id = $1 GROUP BY 1', u),
      names: await q('SELECT prompt_version AS v, count(*)::int n FROM public.conversation_thread_semantic_names WHERE user_id = $1 GROUP BY 1', u),
      decisions: await q('SELECT responsibility, mode, decision_kind, outcome, reason_code, prompt_version, count(*)::int n FROM cognition_private.decision_records WHERE user_id = $1 GROUP BY 1, 2, 3, 4, 5, 6 ORDER BY 1, 3, 5', u),
      items: await q('SELECT responsibility, item_kind, prompt_version, count(*)::int n FROM cognition_private.evidence_items WHERE user_id = $1 GROUP BY 1, 2, 3 ORDER BY 1, 2', u),
      itemsWithoutReference: await one('SELECT count(*)::int n FROM cognition_private.evidence_items i WHERE i.user_id = $1 AND NOT EXISTS (SELECT 1 FROM cognition_private.evidence_references r WHERE r.item_id = i.id)').catch(() => null),
      statements: await one('SELECT count(*)::int n FROM cognition_private.evidence_statements WHERE user_id = $1'),
      revisions: await q('SELECT revision_kind, author, prompt_version, model, (thread_id IS NULL) AS no_topic, count(*)::int n FROM cognition_private.understanding_revisions WHERE user_id = $1 GROUP BY 1, 2, 3, 4, 5 ORDER BY 1, 2', u),
      revisionsWithoutItem: await one('SELECT count(*)::int n FROM cognition_private.understanding_revisions r WHERE r.user_id = $1 AND r.evidence_item_id IS NULL').catch(() => null),
      work: await q('SELECT scope_kind, trigger, state, cognitive_outcome, attempts, count(*)::int n FROM cognition_private.consolidation_work WHERE user_id = $1 GROUP BY 1, 2, 3, 4, 5 ORDER BY 1, 2, 3', u),
      queue: await q('SELECT half, queue_state, attempt_count AS attempts, count(*)::int n FROM voice_private.call_analysis_queue WHERE user_id = $1 GROUP BY 1, 2, 3 ORDER BY 3', u),
      holdThreshold: Number((await q("SELECT failure_threshold AS n FROM cognition_private.activation_hold_policy WHERE responsibility = 'INTERPRETATION'"))[0]?.n ?? 0),
      maxAttempts: Number((await q("SELECT max_attempts AS n FROM cognition_private.consolidation_policy WHERE policy_key = 'CONSOLIDATION_V1'"))[0]?.n ?? 0),
      hearing,
      memories: await one('SELECT count(*)::int n FROM public.memories WHERE user_id = $1'),
      readings: await one('SELECT count(*)::int n FROM public.hypotheses WHERE user_id = $1'),
      gaps: await one('SELECT count(*)::int n FROM public.information_gaps WHERE user_id = $1'),
      writerStops: (await q('SELECT responsibility FROM public.server_legacy_writer_stops_v1($1)', u)).map((x) => x.responsibility),
      executions: await q('SELECT state, current_stage, count(*)::int n FROM public.post_response_intelligence_executions WHERE user_id = $1 GROUP BY 1, 2 ORDER BY 2', u),
    };
  });
}
const F = { active: await facts(active), legacy: await facts(legacy), failure: await facts(failure), cfailure: await facts(cfailure) };

// ---------------------------------------------------------------------------------------------------- the checks
const checks = [];
const check = (id, what, ok, detail, needs = 271) => checks.push({ id, what, result: needs > level ? 'NOT_EXERCISED' : ok ? 'PASS' : 'FAIL', ...(needs > level ? { needs: `migration 0${needs}` } : {}), detail });
const roles = (run) => run.calls.reduce((m, c) => ((m[c.role] = (m[c.role] ?? 0) + 1), m), {});
const sum = (rows, pick = () => true) => (rows ?? []).filter(pick).reduce((s, r) => s + r.n, 0);
const only = (rows, v) => (rows ?? []).length > 0 && rows.every((r) => r.v === v);
const turns = JSON.parse(readFileSync(CASE, 'utf8')).conversations.reduce((n, c) => n + c.turns.length, 0);
const JUDGES = ['FOCUS_RESOLUTION', 'THREAD_ESTABLISHMENT', 'THREAD_CONTINUITY'];
const judgeCalls = (run) => JUDGES.reduce((n, r) => n + (roles(run)[r] ?? 0), 0);
const sha = (s) => createHash('sha256').update(String(s ?? '')).digest('hex').slice(0, 16);

{ const a = F.active; const r = roles(active);
  check('A-01', 'ACTIVE: the run completed, every turn answered', active.exit === 0 && active.summary?.replayed === turns && active.summary?.failedTurns === 0, { exit: active.exit, replayed: active.summary?.replayed, turns });
  check('A-02', 'ACTIVE: the person is ACTIVE for the three responsibilities', a?.modes.length === 3 && a.modes.every((m) => m.mode === 'ACTIVE'), a?.modes);
  check('A-03', 'ACTIVE: ONE interpretation judges - no focus / Thread / continuity judge is asked; segmentation stays its own call', judgeCalls(active) === 0 && (r.INTERPRETATION ?? 0) >= turns && (r.CU_SEGMENTATION ?? 0) > 0, r);
  check('A-04', 'ACTIVE: units are committed, and every commit carries the interpretation identity (prompt version, provider, model, schema version)',
    (a?.units ?? 0) > 0 && only(a.focus, INTERPRETATION_PROMPT) && only(a.thread, INTERPRETATION_PROMPT) && only(a.continuity, INTERPRETATION_PROMPT) && a.focus.every((f) => f.provider && f.model && f.schema === INTERPRETATION_SCHEMA),
    { units: a?.units, focus: a?.focus, thread: a?.thread, continuity: a?.continuity });
  check('A-05', 'ACTIVE: the understood name records carry the interpretation identity', only(a?.names, INTERPRETATION_PROMPT), a?.names);
  check('A-06', 'ACTIVE: ONE ANALYSIS_OUTCOME record per analysed item, by INTERPRETATION under ACTIVE, with its prompt version',
    sum(a?.decisions, (d) => d.responsibility === 'INTERPRETATION' && d.decision_kind === 'ANALYSIS_OUTCOME' && d.mode === 'ACTIVE' && d.prompt_version === INTERPRETATION_PROMPT) === turns, a?.decisions);
  check('A-07', 'ACTIVE: the interpretation wrote grounded revisions - evidence item + statement + revision, with its identity; nothing orphaned',
    sum(a?.items, (i) => i.responsibility === 'INTERPRETATION' && i.prompt_version === INTERPRETATION_PROMPT) > 0 && (a?.statements ?? 0) > 0
      && sum(a?.revisions, (v) => v.author === 'INTERPRETATION' && v.prompt_version === INTERPRETATION_PROMPT && v.model) > 0 && a.itemsWithoutReference === 0 && a.revisionsWithoutItem === 0,
    { items: a?.items, statements: a?.statements, revisions: a?.revisions, itemsWithoutReference: a?.itemsWithoutReference, revisionsWithoutItem: a?.revisionsWithoutItem }, 272);
  check('A-08', 'ACTIVE: consolidation work was enqueued and the application\'s worker processed ALL of it (nothing pending, nothing failed)',
    sum(a?.work) > 0 && sum(a.work, (w) => w.state === 'DONE') === sum(a.work) && (r.CONSOLIDATION ?? 0) > 0, { work: a?.work, consolidationRequests: r.CONSOLIDATION ?? 0 });
  check('A-09', 'ACTIVE: the consolidation worker wrote a rename and a gist as grounded revisions',
    sum(a?.revisions, (v) => v.author === 'CONSOLIDATION' && v.revision_kind === 'NAME') > 0 && sum(a?.revisions, (v) => v.author === 'CONSOLIDATION' && v.revision_kind === 'GIST') > 0, a?.revisions, 272);
  check('A-10', 'ACTIVE: a unit was moved to NO topic by a detached re-attribution (9.3)', sum(a?.revisions, (v) => v.revision_kind === 'REATTRIBUTION' && v.author === 'CONSOLIDATION') > 0,
    { revisions: (a?.revisions ?? []).filter((v) => v.revision_kind === 'REATTRIBUTION'), currentAttribution: (active.understanding?.unitResults ?? []).filter((x) => 'committed_thread_id' in x && x.committed_thread_id !== x.thread_id).length }, 272);
  check('A-13', 'ACTIVE: after a detachment the session can still be analysed - its runtime context (the first read of every later analysis) is readable',
    (a?.afterDetachment ?? []).length > 0 && a.afterDetachment.every((x) => x.runtimeContext === 'READABLE'), a?.afterDetachment, 272);
  check('A-11', 'ACTIVE: the hearing of the person\'s units is previewable at interpretation time (the voice message is known as heard speech)',
    Array.isArray(a?.hearing) && !a.hearing[0]?.error && a.hearing.some((h) => h.source_modality === 'VOICE_NOTE'), a?.hearing, 272);
  const doubtfulInDb = Array.isArray(a?.hearing) ? a.hearing.filter((h) => h.doubtful === true).length : null;
  check('A-12', 'ACTIVE: the interpretation was SHOWN the doubtful hearing - the units the model saw marked doubtful are exactly the doubtfully heard ones (written units: none)',
    doubtfulInDb !== null && doubtfulInDb > 0 && active.shown?.doubtfulShown === doubtfulInDb && active.shown.personUnitsShown > doubtfulInDb, { doubtfulInDatabase: doubtfulInDb, shown: active.shown }, 272);
}
{ const l = F.legacy; const r = roles(legacy);
  check('L-01', 'LEGACY control: the run completed, every turn answered', legacy.exit === 0 && legacy.summary?.replayed === turns && legacy.summary?.failedTurns === 0, { exit: legacy.exit, replayed: legacy.summary?.replayed });
  check('L-02', 'LEGACY control: the old path - the three judges are asked; no interpretation, no consolidation request', judgeCalls(legacy) > 0 && !r.INTERPRETATION && !r.CONSOLIDATION, r);
  check('L-03', 'LEGACY control: no mode, no evidence item, no statement, no revision, no consolidation work, no analysis-outcome record',
    l?.modes.length === 0 && sum(l.items) === 0 && l.statements === 0 && sum(l.revisions) === 0 && sum(l.work) === 0 && sum(l.decisions, (d) => d.decision_kind === 'ANALYSIS_OUTCOME') === 0,
    { modes: l?.modes, items: l?.items, statements: l?.statements, revisions: l?.revisions, work: l?.work, decisions: l?.decisions });
  check('L-04', 'LEGACY control: the commit provenance is the frozen chain\'s own (three distinct judge prompt versions, none the interpretation\'s)',
    (l?.units ?? 0) > 0 && [l.focus, l.thread, l.continuity].every((rows) => rows.length > 0 && rows.every((x) => x.v !== INTERPRETATION_PROMPT)) && sum(l.names, (n) => n.v === INTERPRETATION_PROMPT) === 0,
    { units: l?.units, focus: l?.focus, thread: l?.thread, continuity: l?.continuity, names: l?.names });
}
{ const f = F.failure; const r = roles(failure);
  check('F-01', 'FAILURE: the provider failing for every interpretation costs no reply - the run completed, every turn answered', failure.exit === 0 && failure.summary?.replayed === turns && failure.summary?.failedTurns === 0, { exit: failure.exit, replayed: failure.summary?.replayed });
  const failed = sum(f?.decisions, (d) => d.responsibility === 'INTERPRETATION' && d.outcome === 'FAILED_OWED' && d.mode === 'ACTIVE');
  const heldOwed = sum(f?.decisions, (d) => d.responsibility === 'INTERPRETATION' && d.outcome === 'HELD_OWED');
  check('F-02', 'FAILURE: every failed interpretation request is ONE FAILED_OWED record (content-free reason), under ACTIVE', failed > 0 && failed === (r.INTERPRETATION ?? 0)
    && (f?.decisions ?? []).filter((d) => d.outcome === 'FAILED_OWED').every((d) => /^INTERPRETATION_[A-Z_]+$/u.test(d.reason_code)), { failedOwedRecords: failed, interpretationRequests: r.INTERPRETATION ?? 0, decisions: f?.decisions });
  check('F-03', 'FAILURE: retries are BOUNDED - an item is attempted at most three times, then the automatic hold applies (HELD) and every later turn is owed with NO provider request; nothing stays queued',
    failed <= (f?.holdThreshold ?? 0) && (f?.queue ?? []).every((x) => x.queue_state === 'COMPLETE' && x.attempts <= 3) && f.modes.find((m) => m.responsibility === 'INTERPRETATION')?.mode === 'HELD'
      && sum(f.decisions, (d) => d.decision_kind === 'AUTOMATIC_HOLD') === 1 && heldOwed === turns - 1 && sum(f.work, (w) => w.state === 'PENDING' || w.state === 'CLAIMED') === 0,
    { failures: failed, holdThreshold: f?.holdThreshold, queue: f?.queue, modes: f?.modes, heldOwedTurns: heldOwed, work: f?.work });
  check('F-04', 'FAILURE: provider requests are bounded by the hold threshold; no consolidation is asked for an item that was never understood',
    (r.INTERPRETATION ?? 0) <= (f?.holdThreshold ?? 0) && !r.CONSOLIDATION, { interpretationRequests: r.INTERPRETATION ?? 0, consolidationRequests: r.CONSOLIDATION ?? 0, turns });
  check('F-05', 'FAILURE: nothing was understood on a failed answer - no Thread, no evidence item, no statement, no revision', f?.threads === 0 && sum(f.items) === 0 && f.statements === 0 && sum(f.revisions) === 0,
    { threads: f?.threads, items: f?.items, statements: f?.statements, revisions: f?.revisions });
}
{ const k = F.cfailure; const r = roles(cfailure);
  const terminal = sum(k?.work, (w) => ['DONE', 'FAILED_OWED', 'DISCARDED'].includes(w.state));
  check('K-01', 'CONSOLIDATION FAILURE: the interpretation and the reply are unaffected - every turn answered, every item analysed', cfailure.exit === 0 && cfailure.summary?.replayed === turns
    && sum(k?.decisions, (d) => d.responsibility === 'INTERPRETATION' && d.decision_kind === 'ANALYSIS_OUTCOME') === turns, { exit: cfailure.exit, replayed: cfailure.summary?.replayed, decisions: k?.decisions });
  check('K-02', 'CONSOLIDATION FAILURE: the work is attempted a BOUNDED number of times and ends FAILED_OWED (or is discarded as owed once the automatic hold applies); nothing pending, nothing loops',
    sum(k?.work) > 0 && terminal === sum(k.work) && sum(k.work, (w) => w.state === 'FAILED_OWED') > 0 && k.work.every((w) => w.attempts <= k.maxAttempts) && sum(k.work, (w) => w.state === 'DONE') === 0
      && (r.CONSOLIDATION ?? 0) <= sum(k.work, (w) => w.attempts * w.n) * 6,
    { work: k?.work, maxAttempts: k?.maxAttempts, consolidationRequests: r.CONSOLIDATION ?? 0, attemptsTotal: sum(k?.work, (w) => 0) + (k?.work ?? []).reduce((n, w) => n + w.attempts * w.n, 0), modes: k?.modes,
      decisions: (k?.decisions ?? []).filter((d) => d.responsibility !== 'INTERPRETATION') });
}
{ const a = F.active; const l = F.legacy; const ra = roles(active); const rl = roles(legacy);
  // Memory capture, Reading formation and information gaps are NOT replaced in Stage 2: an ACTIVE person keeps forming them
  // exactly as a LEGACY one (Memory capture's successor arrives with stage 4; READING_FORMATION stays LEGACY).
  const CAPTURE = ['PERSONAL_UNDERSTANDING_CAPTURE', 'HYPOTHESIS_INTENT_EXTRACTION', 'HYPOTHESIS_CANDIDATE_GENERATION'];
  const per = (r) => Object.fromEntries(CAPTURE.map((k) => [k, r[k] ?? 0]));
  check('M-01', 'MEMORY: the ACTIVE person forms Memories exactly as the LEGACY control on the same case - the same number of Memories and of capture requests; no present writer of Memory is stopped',
    (l?.memories ?? 0) > 0 && a?.memories === l.memories && (ra.PERSONAL_UNDERSTANDING_CAPTURE ?? 0) === (rl.PERSONAL_UNDERSTANDING_CAPTURE ?? 0) && !a.writerStops.includes('CONSOLIDATION'),
    { memories: { active: a?.memories, legacy: l?.memories }, captureRequests: { active: per(ra), legacy: per(rl) }, activeWriterStops: a?.writerStops });
  check('M-02', 'READINGS and GAPS: Reading formation runs for the ACTIVE person as for the LEGACY control - the post-response execution reaches the same stage, the same requests are made, the same Readings and gaps exist; READING_FORMATION is not stopped',
    JSON.stringify(a?.executions) === JSON.stringify(l?.executions) && a?.readings === l?.readings && a?.gaps === l?.gaps && (ra.HYPOTHESIS_INTENT_EXTRACTION ?? 0) === (rl.HYPOTHESIS_INTENT_EXTRACTION ?? 0)
      && (ra.HYPOTHESIS_CANDIDATE_GENERATION ?? 0) === (rl.HYPOTHESIS_CANDIDATE_GENERATION ?? 0) && !a.writerStops.includes('READING_FORMATION'),
    { executions: { active: a?.executions, legacy: l?.executions }, readings: { active: a?.readings, legacy: l?.readings }, gaps: { active: a?.gaps, legacy: l?.gaps } });
}
{ const replyRows = (run) => run.calls.filter((c) => c.role === 'LUNA_REPLY');
  const first = (run) => sha(run.replies[0]?.reply);
  check('R-01', 'REPLY unaffected: the same number of reply requests in the three runs, one per turn, and the first reply (same input) identical',
    [active, legacy, failure, cfailure].every((run) => replyRows(run).length === turns) && first(active) === first(legacy) && first(active) === first(failure) && active.replies.length === turns,
    { requests: [active, legacy, failure].map((run) => replyRows(run).length), firstReplySha: [first(active), first(legacy), first(failure)],
      firstReplyRequestBytes: [active, legacy, failure].map((run) => replyRows(run)[0]?.bytes ?? null) });
  check('R-02', 'REPLY unaffected: no interpretation or consolidation request precedes the reply of its own turn', [active, failure].every((run) => { const i = run.calls.findIndex((c) => c.role === 'LUNA_REPLY'); const j = run.calls.findIndex((c) => c.role === 'INTERPRETATION' || c.role === 'CONSOLIDATION'); return i >= 0 && (j < 0 || i < j); }),
    { firstReplyAt: active.calls.findIndex((c) => c.role === 'LUNA_REPLY'), firstInterpretationAt: active.calls.findIndex((c) => c.role === 'INTERPRETATION') });
}
{ const s = call?.stage2;
  check('C-01', 'CALL: the simulated call ran through the real call path and reconciles with no mismatch class', callRun.status === 0 && call && !call.error && call.mismatches.length === 0 && call.counts.analysisComplete === call.counts.analysisQueue,
    call ? { error: call.error ?? null, mismatches: call.mismatches, counts: call.counts } : { exit: callRun.status });
  check('C-02', 'CALL: every half was committed through the interpreted call-half writer, with the interpretation identity',
    s?.rpc.server_commit_interpreted_call_half_v1 === call?.counts.analysisQueue && only((s?.focusProvenance ?? []).map((x) => ({ v: x.focus_prompt_version })), INTERPRETATION_PROMPT)
      && only((s?.threadProvenance ?? []).map((x) => ({ v: x.thread_prompt_version })), INTERPRETATION_PROMPT) && only((s?.continuityProvenance ?? []).map((x) => ({ v: x.continuity_prompt_version })), INTERPRETATION_PROMPT),
    { halves: s?.rpc.server_commit_interpreted_call_half_v1, focus: s?.focusProvenance, thread: s?.threadProvenance, continuity: s?.continuityProvenance });
  check('C-03', 'CALL: the hearing preview is asked once per PERSON half, never for QANDEEL\'s', s?.rpc.server_preview_unit_hearing_v1 === call?.counts.durableUserTurns, { previews: s?.rpc.server_preview_unit_hearing_v1, userHalves: call?.counts.durableUserTurns });
  check('C-04', 'CALL: each analysed half has its ANALYSIS_OUTCOME record and the call enqueued consolidation work',
    sum(s?.decisions, (d) => d.decision_kind === 'ANALYSIS_OUTCOME' && d.responsibility === 'INTERPRETATION') === call?.counts.analysisQueue && sum(s?.consolidationWork) > 0, { decisions: s?.decisions, work: s?.consolidationWork });
  check('C-05', 'CALL: the heard units\' hearing is read from the call\'s own word confidences, and the interpretation was shown it',
    Array.isArray(s?.hearing) && !s.hearing[0]?.error && sum(s.hearing) === s.units.USER && sum(s.hearing, (h) => h.doubtful) > 0
      && sum(s.hearing, (h) => h.doubtful) === s.interpreted.reduce((n, i) => n + i.doubtful, 0), { hearing: s?.hearing, shown: s?.interpreted }, 272);
  check('C-06', 'CALL: the grounded revision of the call\'s topic is one atomic write (item + statement + revision)', s?.rpc.server_record_grounded_revision_v1 > 0 && sum(s?.evidenceItems) > 0 && s.statements > 0 && sum(s.revisions) > 0,
    { calls: s?.rpc.server_record_grounded_revision_v1, items: s?.evidenceItems, statements: s?.statements, revisions: s?.revisions }, 272);
}

// ---------------------------------------------------------------------------------------------------- reconciliation, non-vacuous
// The calls (one database), then the application's own worker over a copy of it. Needs 0272 (grounded revisions in a decision).
const tsNode = [join(REPO, 'node_modules', 'ts-node', 'dist', 'bin.js'), '--project', join(REPO, 'apps', 'api', 'tsconfig.json')];
const rcDb = `isr_s2ap_${stamp}_rc`;
const rcOut = join(ROOT, 'reconcile-call-report.json');
const rcClone = level >= 272 ? spawnSync(process.execPath, [join(HERE, 'isr-db.mjs'), 'clone', rcDb, `--port=${PORT}`, `--from=${TEMPLATE}`], { cwd: REPO, encoding: 'utf8' }) : { status: null };
const rcCall = rcClone.status === 0 ? spawnSync(process.execPath, [...tsNode, join(HERE, 'isr-call-harness.ts'), '--stage2=reconcile', `--out=${rcOut}`],
  { cwd: REPO, env: { ...process.env, ISR_DB: rcDb, ISR_PORT: String(PORT) }, encoding: 'utf8', timeout: 900_000 }) : { status: null };
const rc = existsSync(rcOut) ? Object.fromEntries(JSON.parse(readFileSync(rcOut, 'utf8')).scenarios.map((x) => [x.id, x])) : {};
log(`reconcile calls: harness exit ${rcCall.status}`);
const drain = rcCall.status === 0
  ? replay('reconcile-drain', ['--stage2=active', '--drain=consolidation', `--fixtures=${join(HERE, 'fixtures', 'stage2-reconciliation.cjs')}`], join(HERE, 'cases', 'stage2-drain.json'), rcDb)
  : { exit: null, started: null, drain: null, calls: [], shown: null };

/** What one call's person holds in a database (ids are reduced to ordinals: topic 1 is the first the call established). */
async function rcFacts(name, person) {
  if (!name || !person?.user) return null;
  return db(name, async (q) => {
    const u = [person.user];
    const threads = (await q('SELECT id FROM public.conversation_threads WHERE user_id = $1 ORDER BY created_at, id', u)).map((t) => t.id);
    const ord = (id) => (id === null || id === undefined ? null : threads.indexOf(id) + 1);
    const units = await q(`SELECT x.id, x.session_position AS sp, r.thread_id AS committed FROM public.conversation_units x
      LEFT JOIN public.conversation_thread_semantic_unit_results r ON r.cu_id = x.id WHERE x.user_id = $1 AND x.source_role = 'USER' ORDER BY x.session_position`, u);
    const unit = units[2] ?? null; // the third line's unit: the one the two readings disagree on
    const head = Number((await q('SELECT COALESCE(max(session_position), 0) AS n FROM public.conversation_units WHERE session_id = $1', [person.session]))[0].n);
    const at = async (session, sp) => (unit ? ord((await q('SELECT p.thread_id FROM cognition_private.projected_unit_results_v1($1, $2) p WHERE p.cu_id = $3', [session, sp, unit.id]))[0]?.thread_id) : null);
    const earlier = []; // as of every position of the call before its head (one read at a time: one connection)
    for (let sp = unit?.sp ?? head; unit && sp < head; sp += 1) { const t = await at(person.session, sp); if (!earlier.includes(t)) earlier.push(t); }
    const items = await q(`SELECT i.id, i.state, i.reason_code, i.revision_ids, i.live_thread_ref, i.durable_thread_ids, i.basis_identity_version::int AS basis, i.call_turn_index AS turn,
        i.detected_at, i.decided_at, i.xmin::text AS xact FROM cognition_private.reconciliation_items i WHERE i.user_id = $1 ORDER BY i.detected_at`, u);
    const item = items[0] ?? null;
    const revisions = await q(`SELECT r.id, r.revision_kind AS kind, r.author, r.thread_id, r.subject_cu_id, r.evidence_item_id, r.committed_at, r.xmin::text AS xact, b.known_sp, b.same_position,
        (SELECT e.responsibility || ':' || e.item_kind FROM cognition_private.evidence_items e WHERE e.id = r.evidence_item_id) AS item,
        (SELECT count(*)::int FROM cognition_private.evidence_references f WHERE f.item_id = r.evidence_item_id AND f.cu_id = $2) AS refs_unit,
        (SELECT count(*)::int FROM cognition_private.evidence_statements st WHERE st.item_id = r.evidence_item_id) AS statements
      FROM cognition_private.understanding_revisions r
      LEFT JOIN cognition_private.understanding_revision_session_bounds b ON b.revision_id = r.id AND b.session_id = $3
     WHERE r.user_id = $1 AND r.author <> 'INTERPRETATION' ORDER BY r.seq`, [person.user, unit?.id ?? null, person.session]);
    const decided = item ? await q("SELECT d.outcome, d.reason_code, d.xmin::text AS xact FROM cognition_private.decision_records d WHERE d.user_id = $1 AND d.decision_kind = 'RECONCILIATION' AND d.subject_ids @> ARRAY[$2::uuid]", [person.user, item.id]) : [];
    const one = async (sql) => Number((await q(sql, u))[0]?.n ?? 0);
    const topics = await q('SELECT thread_id, name_text, gist FROM cognition_private.consolidation_topics_v1($1)', u);
    const events = (await q('SELECT track, op, subject_key, label, kind, confidence, thread_ref, settles_event_seq::int AS settles, call_turn_index AS turn FROM voice_private.call_attention_events WHERE call_id = $1 ORDER BY event_seq', [person.callId]))
      .map((e) => ({ ...e, thread_ref: ord(e.thread_ref) }));
    return {
      modes: (await q('SELECT responsibility, mode FROM cognition_private.activation_modes WHERE user_id = $1 ORDER BY 1', u)).map((m) => `${m.responsibility}:${m.mode}`),
      topics: threads.length, identityVersion: await one('SELECT COALESCE((SELECT current_version FROM public.conversation_world_thread_identity_clocks WHERE user_id = $1), 0)::int AS n'),
      unit: unit && { sp: unit.sp, committed: ord(unit.committed), current: await at(null, null), asOfOwnPosition: await at(person.session, unit.sp), sessionHead: head,
        asOfEveryEarlierPosition: earlier, asOfSessionHead: await at(person.session, head) },
      items: items.map((i) => ({ state: i.state, reason: i.reason_code, revisions: i.revision_ids.length, live: ord(i.live_thread_ref), durable: i.durable_thread_ids.map(ord), basis: i.basis, turn: i.turn, decided: i.decided_at !== null, xact: i.xact })),
      itemRevisionIds: item?.revision_ids ?? [], detectedAt: item?.detected_at ?? null, decidedAt: item?.decided_at ?? null,
      revisions: revisions.map((r) => ({ id: r.id, kind: r.kind, author: r.author, topic: ord(r.thread_id), ofUnit: unit !== null && r.subject_cu_id === unit.id, item: r.item, itemCitesUnit: r.refs_unit, statements: r.statements,
        knownSp: r.known_sp, samePosition: r.same_position, xact: r.xact, afterDetection: item ? r.committed_at > item.detected_at : null, beforeDecision: item?.decided_at ? r.committed_at < item.decided_at : null })),
      decided,
      // The next transaction of this person's reconciliation after the decision: the settlement of its work row.
      settledXact: (await q("SELECT d.xmin::text AS xact FROM cognition_private.decision_records d WHERE d.user_id = $1 AND d.responsibility = 'RECONCILIATION' AND d.decision_kind = 'CONSOLIDATION_OUTCOME'", u))[0]?.xact ?? null,
      names: topics.map((t) => ({ topic: ord(t.thread_id), name: t.name_text, gist: t.gist })).sort((a, b) => a.topic - b.topic),
      ledger: { revisions: await one('SELECT count(*)::int n FROM cognition_private.understanding_revisions WHERE user_id = $1'), evidenceItems: await one('SELECT count(*)::int n FROM cognition_private.evidence_items WHERE user_id = $1'),
        statements: await one('SELECT count(*)::int n FROM cognition_private.evidence_statements WHERE user_id = $1') },
      records: await q("SELECT responsibility, decision_kind AS kind, outcome, reason_code AS reason, count(*)::int n FROM cognition_private.decision_records WHERE user_id = $1 AND responsibility IN ('RECONCILIATION', 'CONSOLIDATION') GROUP BY 1, 2, 3, 4 ORDER BY 1, 2, 3, 4", u),
      work: await q('SELECT scope_kind AS scope, state, cognitive_outcome AS outcome, attempts, count(*)::int n FROM cognition_private.consolidation_work WHERE user_id = $1 GROUP BY 1, 2, 3, 4 ORDER BY 1, 2', u),
      consolidationCalls: await one("SELECT count(*)::int n FROM public.ai_provider_calls WHERE user_id = $1 AND feature_family = 'CONSOLIDATION'"),
      provisional: { events, settlements: await q('SELECT track, call_turn_index AS turn, half_state, confirmed, expired FROM voice_private.call_attention_settlements WHERE call_id = $1 ORDER BY 2, 1', [person.callId]),
        userEvaluations: await q("SELECT outcome, count(*)::int n FROM voice_private.call_attention_evaluations WHERE call_id = $1 AND track = 'USER' GROUP BY 1 ORDER BY 1", [person.callId]) },
    };
  });
}
const RC = {};
for (const id of ['RC1', 'RC2', 'RC3', 'RC4', 'RC5', 'RCL1', 'RCL0']) RC[id] = { before: await rcFacts(rc[id]?.person ? rcDb : null, rc[id]?.person), after: await rcFacts(drain.started?.db, rc[id]?.person) };

{ const same = (x, y) => JSON.stringify(x) === JSON.stringify(y);
  const recon = (f) => (f?.records ?? []).filter((r) => r.responsibility === 'RECONCILIATION');
  const by = (f, author) => (f?.revisions ?? []).filter((r) => r.author === author);
  const rcWork = (f) => (f?.work ?? []).filter((w) => w.scope === 'RECONCILIATION');
  const untouched = (b, a) => same(b?.ledger, a?.ledger) && by(a, 'RECONCILIATION').length === 0;
  const asked = (a) => a?.consolidationCalls === sum(a?.work ?? []) && (a?.work ?? []).every((w) => w.state === 'DONE' && w.attempts === 1);
  const ACTIVE5 = ['RC1', 'RC2', 'RC3', 'RC4', 'RC5'];
  check('RC-00', 'RECONCILIATION is not vacuous: in each of the five ACTIVE calls the live reading of the third line (topic 1) DIFFERS from the durable one the interpretation committed for the same half (topic 2), and the settlement opened exactly one item with one RECONCILIATION work row',
    rcCall.status === 0 && ACTIVE5.every((id) => { const b = RC[id].before; return b && b.items.length === 1 && b.items[0].state === 'OPEN' && b.items[0].live === 1 && same(b.items[0].durable, [2]) && b.unit?.committed === 2 && b.unit.current === 2
      && same(b.provisional.events.map((e) => [e.op, e.thread_ref]), [['SET', 1], ['EXPIRED', 1]]) && same(rcWork(b), [{ scope: 'RECONCILIATION', state: 'PENDING', outcome: null, attempts: 0, n: 1 }]) && by(b, 'RECONCILIATION').length === 0; }),
    Object.fromEntries(ACTIVE5.map((id) => [id, RC[id].before && { item: RC[id].before.items, unit: RC[id].before.unit, live: RC[id].before.provisional.events.map((e) => `${e.op}:topic${e.thread_ref}`), work: RC[id].before.work }])), 272);
  check('RC-01', 'THE APPLICATION\'S WORKER decided every item: the application (consolidation worker ON) took every work row of the calls\' database once, asked the provider once per row, and two scans later nothing was offered again',
    drain.exit === 0 && drain.drain?.stableAfterTwoScans === true && ACTIVE5.every((id) => asked(RC[id].after) && RC[id].after.items[0]?.decided === true),
    { exit: drain.exit, drainedMs: drain.drain?.drainedMs, stable: drain.drain?.stableAfterTwoScans, answersShown: drain.shown, perCall: Object.fromEntries(ACTIVE5.map((id) => [id, { calls: RC[id].after?.consolidationCalls, work: RC[id].after?.work }])) }, 272);
  { const b = RC.RC1.before; const a = RC.RC1.after; const r = by(a, 'RECONCILIATION');
    check('RC-02', 'LIVE_ADOPTED -> APPLIED: one REATTRIBUTION by RECONCILIATION of that unit to topic 1, resting on its own evidence item (which cites the unit); the current projection shows topic 1; as of every EARLIER position of the call it is still topic 2 and the committed unit result is untouched; the item is settled LIVE_ADOPTED with that revision; one outcome record APPLIED',
      !!a && a.items[0]?.state === 'LIVE_ADOPTED' && a.items[0].revisions === 1 && r.length === 1 && r[0].kind === 'REATTRIBUTION' && r[0].ofUnit && r[0].topic === 1 && r[0].item === 'RECONCILIATION:UNIT_ATTRIBUTION' && r[0].itemCitesUnit >= 1
      && same(a.itemRevisionIds, [r[0].id]) && a.unit.current === 1 && a.unit.committed === 2 && a.unit.asOfOwnPosition === 2 && same(a.unit.asOfEveryEarlierPosition, [2])
      && same(a.decided.map((d) => [d.outcome, d.reason_code]), [['APPLIED', 'LIVE_ADOPTED']]) && a.ledger.revisions === b.ledger.revisions + 1 && a.ledger.evidenceItems === b.ledger.evidenceItems + 1
      && same(rcWork(a), [{ scope: 'RECONCILIATION', state: 'DONE', outcome: 'KNOWLEDGE_CHANGED', attempts: 1, n: 1 }]),
      a && { item: a.items, revision: r.map(({ id, ...x }) => x), unit: a.unit, decided: a.decided.map((d) => `${d.outcome}/${d.reason_code}`), ledgerBefore: b?.ledger, ledgerAfter: a.ledger,
        note: 'asOfSessionHead: the revision is a same-position event at the session head (0242), so the LAST position of the ended call shows it too' }, 272); }
  { const b = RC.RC2.before; const a = RC.RC2.after;
    check('RC-03', 'DURABLE_STANDS -> NO_CHANGE: no revision, no evidence item, no statement - only the settlement (the item DURABLE_STANDS, one RECONCILIATION record NO_CHANGE, the work row\'s outcome record); the unit stays under topic 2',
      !!a && a.items[0]?.state === 'DURABLE_STANDS' && a.items[0].revisions === 0 && untouched(b, a) && a.unit.current === 2 && same(a.names, b.names)
      && same(recon(a), [{ responsibility: 'RECONCILIATION', kind: 'CONSOLIDATION_OUTCOME', outcome: 'NO_CHANGE', reason: 'UNDERSTOOD_NOTHING_NEW', n: 1 }, { responsibility: 'RECONCILIATION', kind: 'RECONCILIATION', outcome: 'NO_CHANGE', reason: 'DURABLE_STANDS', n: 1 }]),
      a && { item: a.items, ledgerBefore: b?.ledger, ledgerAfter: a.ledger, records: recon(a), unit: a.unit }, 272); }
  { const b = RC.RC3.before; const a = RC.RC3.after; const r = by(a, 'RECONCILIATION'); const kinds = r.map((x) => x.kind).sort();
    check('RC-04', 'BOTH_REFINED -> APPLIED atomically: a REATTRIBUTION, a NAME and a GIST by RECONCILIATION inside the ONE transaction that settled the item and wrote its record (the item and its record carry one transaction id; the three revisions carry sub-transaction ids between it and the work row\'s settlement), each on its own evidence item, the gist with its statement; the current projection shows the unit under topic 1 and the topic\'s new name and gist',
      !!a && a.items[0]?.state === 'BOTH_REFINED' && a.items[0].revisions === 3 && same(kinds, ['GIST', 'NAME', 'REATTRIBUTION']) && r.every((x) => x.topic === 1 && x.item?.startsWith('RECONCILIATION:') && x.itemCitesUnit >= 1)
      && same([...a.itemRevisionIds].sort(), r.map((x) => x.id).sort()) && r.find((x) => x.kind === 'GIST').statements === 1 && r.filter((x) => x.kind !== 'GIST').every((x) => x.statements === 0)
      && a.decided.length === 1 && a.decided[0].xact === a.items[0].xact && r.every((x) => BigInt(x.xact) > BigInt(a.items[0].xact) && BigInt(x.xact) < BigInt(a.settledXact)) && same(a.decided.map((d) => [d.outcome, d.reason_code]), [['APPLIED', 'BOTH_REFINED']])
      && a.unit.current === 1 && same(a.unit.asOfEveryEarlierPosition, [2]) && a.names.find((n) => n.topic === 1)?.name !== b.names.find((n) => n.topic === 1)?.name && a.names.find((n) => n.topic === 1)?.gist !== b.names.find((n) => n.topic === 1)?.gist
      && a.ledger.revisions === b.ledger.revisions + 3 && a.ledger.evidenceItems === b.ledger.evidenceItems + 3 && a.ledger.statements === b.ledger.statements + 1,
      a && { item: a.items, revisions: r.map(({ id, ...x }) => x), decided: a.decided, settledXact: a.settledXact, unit: a.unit, topic1Renamed: a.names.find((n) => n.topic === 1)?.name !== b?.names.find((n) => n.topic === 1)?.name, ledgerBefore: b?.ledger, ledgerAfter: a.ledger }, 272); }
  { const b = RC.RC4.before; const a = RC.RC4.after;
    check('RC-05', 'STILL_OPEN: the item stays open (STILL_OPEN), nothing is written, and nothing loops - its one work row is DONE after ONE attempt and ONE provider request, and no further row exists for it two scans later',
      !!a && a.items[0]?.state === 'STILL_OPEN' && a.items[0].reason === 'STILL_OPEN' && a.items[0].revisions === 0 && untouched(b, a) && a.unit.current === 2
      && same(rcWork(a), [{ scope: 'RECONCILIATION', state: 'DONE', outcome: 'NOT_YET_CLEAR', attempts: 1, n: 1 }]) && asked(a) && drain.drain?.stableAfterTwoScans === true
      && same(recon(a).filter((x) => x.kind === 'RECONCILIATION'), [{ responsibility: 'RECONCILIATION', kind: 'RECONCILIATION', outcome: 'NO_CHANGE', reason: 'STILL_OPEN', n: 1 }]),
      a && { item: a.items, work: a.work, consolidationCalls: a.consolidationCalls, ledgerBefore: b?.ledger, ledgerAfter: a.ledger, records: recon(a) }, 272); }
  { const b = RC.RC5.before; const a = RC.RC5.after; const newer = by(a, 'CONSOLIDATION');
    check('RC-06', 'STALE: newer knowledge landed between the detection and the decision (the person\'s world moved on: a third topic; and topic 1 - the one the decision names - was renamed by a CONSOLIDATION revision after the detection, before the decision) -> the LIVE_ADOPTED decision is refused STALE and nothing of it is written; from 0275 the item is then re-based on the current world, offered once and decided again there (before 0275: it remained open, never offered again)',
      !!a && !!b && b.items[0].basis < a.identityVersion && newer.length === 1 && newer[0].kind === 'NAME' && newer[0].topic === 1 && newer[0].afterDetection === true && newer[0].beforeDecision === true
      && (level >= 275
        // 0275: the STALE refusal wrote nothing; at that work's settlement the item was re-based on the current world and
        // offered ONCE; decided again on that world, the same decision is applied - and nothing is offered after it.
        ? a.items[0].state === 'LIVE_ADOPTED' && a.items[0].revisions === 1 && by(a, 'RECONCILIATION').length === 1 && by(a, 'RECONCILIATION')[0].kind === 'REATTRIBUTION'
          && by(a, 'RECONCILIATION')[0].topic === 1 && a.unit.current === 1 && a.unit.committed === 2 && same(a.unit.asOfEveryEarlierPosition, [2])
          && a.ledger.revisions === b.ledger.revisions + 2 && a.ledger.evidenceItems === b.ledger.evidenceItems + 2
          && same(a.decided.map((d) => [d.outcome, d.reason_code]), [['NO_CHANGE', 'STALE'], ['NO_CHANGE', 'RECONSIDERATION_OFFERED'], ['APPLIED', 'LIVE_ADOPTED']])
        : a.items[0].state === 'STILL_OPEN' && a.items[0].reason === 'STALE' && a.items[0].revisions === 0 && by(a, 'RECONCILIATION').length === 0 && a.unit.current === 2
          && a.ledger.revisions === b.ledger.revisions + 1 && a.ledger.evidenceItems === b.ledger.evidenceItems + 1 && a.ledger.statements === b.ledger.statements
          && same(a.decided.map((d) => [d.outcome, d.reason_code]), [['NO_CHANGE', 'STALE']])),
      a && { item: a.items, basisIdentityVersion: b?.items[0]?.basis, identityVersionAtDecision: a.identityVersion, newer: newer.map(({ id, ...x }) => x), unit: a.unit, decided: a.decided.map((d) => `${d.outcome}/${d.reason_code}`), ledgerBefore: b?.ledger, ledgerAfter: a.ledger }, 272); }
  { const b = RC.RCL1.before; const a = RC.RCL1.after; const ref = RC.RC2.before;
    check('RC-07', 'CONTROL (RECONCILIATION LEGACY, the rest ACTIVE): the same call opens no item, no RECONCILIATION work and no RECONCILIATION record, before and after the application ran; its provisional layer (attention events and settlements) is identical to the ACTIVE call\'s',
      !!a && !!b && !!ref && b.items.length === 0 && a.items.length === 0 && rcWork(b).length === 0 && rcWork(a).length === 0 && recon(a).length === 0 && by(a, 'RECONCILIATION').length === 0
      && same(b.provisional, ref.provisional) && same(a.provisional, b.provisional) && b.unit.committed === 2 && a.unit.current === 2,
      a && { modes: a.modes, items: a.items.length, reconciliationWork: rcWork(a).length, reconciliationRecords: recon(a).length, provisionalSha: sha(JSON.stringify(b.provisional)), activeCallProvisionalSha: sha(JSON.stringify(ref?.provisional)) }, 272); }
  { const b = RC.RCL0.before; const a = RC.RCL0.after; const ref = RC.RC2.before; const noTopic = (p) => p && { ...p, events: p.events.map((e) => ({ ...e, thread_ref: null })) };
    check('RC-08', 'CONTROL (a LEGACY person, no mode set): the same call opens no item, no work row and no record of the new responsibilities, before and after the application ran; its settlement closes the live subject exactly as the ACTIVE call\'s does (the same events and settlement rows; it names no topic because the present path established none here)',
      !!a && !!b && !!ref && a.modes.length === 0 && b.items.length === 0 && a.items.length === 0 && a.work.length === 0 && a.records.length === 0 && same(a.ledger, { revisions: 0, evidenceItems: 0, statements: 0 })
      && same(b.provisional, noTopic(ref.provisional)) && same(a.provisional, b.provisional),
      a && { modes: a.modes, items: a.items.length, work: a.work.length, records: a.records.length, ledger: a.ledger, provisional: b?.provisional.events.map((e) => `${e.op}:${e.thread_ref === null ? 'no-topic' : 'topic' + e.thread_ref}`), settlements: b?.provisional.settlements.filter((x) => x.expired + x.confirmed > 0) }, 272); }
}

// ---------------------------------------------------------------------------------------------------- cost by responsibility
const cost = spawnSync(process.execPath, [join(HERE, 'isr-cost-by-responsibility.mjs'), ...[active, legacy, failure, cfailure].filter((r) => r.dir).map((r) => r.dir), `--out=${join(ROOT, 'cost-by-responsibility.json')}`], { encoding: 'utf8' });
const costReport = existsSync(join(ROOT, 'cost-by-responsibility.json')) ? JSON.parse(readFileSync(join(ROOT, 'cost-by-responsibility.json'), 'utf8')) : null;

const tally = checks.reduce((m, c) => ((m[c.result] = (m[c.result] ?? 0) + 1), m), {});
const report = { report: 'ISR-01 Stage 2 ACTIVE path (free: simulated provider, controlled fixtures)', generatedAt: new Date().toISOString(), template: TEMPLATE, port: PORT, migrationLevel: level,
  head: spawnSync('git', ['rev-parse', '--short', 'HEAD'], { cwd: REPO, encoding: 'utf8' }).stdout.trim(), paidUsd: 0, tally, checks,
  runs: { active: { db: active.started?.db, dir: active.dir, roles: roles(active) }, legacy: { db: legacy.started?.db, dir: legacy.dir, roles: roles(legacy) },
    failure: { db: failure.started?.db, dir: failure.dir, roles: roles(failure) }, cfailure: { db: cfailure.started?.db, dir: cfailure.dir, roles: roles(cfailure) }, call: { db: callDb, report: callOut, rpc: call?.stage2?.rpc ?? null },
    reconcile: { callsDb: rcDb, callsReport: rcOut, drainedDb: drain.started?.db ?? null, drainDir: drain.dir ?? null, consolidationRequests: roles(drain).CONSOLIDATION ?? 0 } },
  simulatedCostByResponsibility: (costReport?.perRun ?? []).map((r) => ({ architecture: r.architecture, run: r.run, usd: r.usd, byResponsibility: r.byResponsibility })) };
const out = resolve(opt('out') ?? join(ROOT, 'report.json'));
writeFileSync(out, `${JSON.stringify(report, null, 1)}\n`);
for (const c of checks) console.log(`${c.result.padEnd(13)} ${c.id}  ${c.what}`);
console.log(`\nlevel ${level}; ${Object.entries(tally).map(([k, v]) => `${k} ${v}`).join(', ')}; report ${out}`);
if (cost.status !== 0) console.error(cost.stderr);
process.exit(tally.FAIL ? 1 : 0);
