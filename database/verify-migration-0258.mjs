// Real-PostgreSQL verifier for migration 0258 (INTEL-SEMANTIC-REVIEW-01, ARC 1 Stage 1 Final Corrective Round, blocker
// B-6): COMPLETE HELD SEMANTICS - the seven items 0252 left open (DEC-10, DEC-03, DEC-06, DEC-08, DEC-11; contract §4.8,
// §7.1, §9.3, §9.4; approval annex §4; OD-1). Synthetic data only: no provider is called and no text of any real
// conversation exists in this file.
//
//   C0  catalogue: the two prechecks are service_role's only (definer, postgres-owned, pinned search_path); no application
//       role executes an internal; the four triggers; every counted edit in place and every earlier edit of the touched
//       functions kept (0236's fences, 0252's stop and exemption)
//   P1  [B-6.1] the mode-aware precheck: LEGACY and SHADOW proceed; ACTIVE / HELD of the asked responsibility answer
//       DISCARD_LEGACY_WRITER_STOPPED (another responsibility's mode changes nothing); 0236's refusal comes first; the
//       stopped-writer read names exactly the stopped legacy responsibilities; malformed requests are refused
//   P2  [B-6.1] the Reading meaning index offers no Reading of a person whose indexer is stopped (no embedding request);
//       another person's Reading is still offered
//   M1  [B-6.2] the map: under HELD the legacy Memory capture (memories, retrieval terms under an execution) and the legacy
//       information gap and Reading index writes are refused (DISCARD_LEGACY_WRITER_STOPPED); under LEGACY the same writes
//       land; the person's own Memory acts (no execution) are never stopped
//   A1  [B-6.3] the attention settlement: LEGACY and SHADOW confirm the subject to its topic as before; ACTIVE and HELD of
//       RECONCILIATION expire it (no topic knowledge), and the half still settles
//   R1  [B-6.4] PERSON revisions: never stopped by HELD (APPLIED, as under ACTIVE); OPERATOR and STEWARDSHIP stay HELD_OWED;
//       LEGACY stays NOT_ACTIVE for every author
//   K1  [PO rule] with EVERY responsibility HELD the person's commands all work: a typed Memory FORGET (and its binding),
//       0247's deletions (topic, Memory, Reading, conversation) with their erasure, pause / resume, withdrawal, the 0250
//       erase-now; the reads of correct, permitted knowledge continue
//   O1  [B-6.5] owed work is held while HELD (never lost) and offered after the return to ACTIVE, settled by its processing
//   O2  [B-6.5] a conversation's deletion erases, at the command, every unsettled owed record of THAT conversation (its
//       session, a turn or unit of it); the person's other conversation's owed work stays; a topic's deletion erases none
//   O3  [B-6.5] consent withdrawal (and the 0250 erase-now) erases every unsettled owed record of the person, none of
//       another person's
//   O4  [B-6.5] retention: past 90 days an unsettled owed record stays only while it can be processed lawfully; one of a
//       deleted or vanished conversation, or of an earlier consent epoch, ages out; settled ones age out as before
//   O5  [B-6.5] the append-only guard admits only that: no direct deletion of an owed record; with the erasure's setting a
//       non-owed record is still refused
//   X1  [B-6.6] the stored Replay analysis of a deleted conversation cannot be written (projection, semantic cut
//       assessments: REPLAY_NOT_AVAILABLE); another person's Replay is unaffected
//   X2  [B-6.6] census: the writers of the stored Replay analysis are exactly the build, the cut assessment and the account
//       erasure; they are reached only by the preview; every moment-analysis reader is read-only; a new writer fails here
//   N1  NEGATIVE CONTROL: the map without CONSOLIDATION's line - the legacy Memory capture writes under HELD
//   N2  NEGATIVE CONTROL: the precheck without the stop - HELD answers PROCEED (the provider would be paid)
//   N3  NEGATIVE CONTROL: the embedding work reader without the stop - the held person's Reading is offered
//   N4  NEGATIVE CONTROL: the settlement without the stop - the subject is CONFIRMED under HELD
//   N5  NEGATIVE CONTROL: the revision writer without the PERSON rule - the person's own correction is owed under HELD
//   N6  NEGATIVE CONTROL: without the deletion trigger - the deleted conversation's owed work stays
//   N7  NEGATIVE CONTROL: without the withdrawal trigger - owed work outlives the withdrawal
//   N8  NEGATIVE CONTROL: the prune without the retention bound - void owed work outlives 90 days
//   N9  NEGATIVE CONTROL: the append-only guard without the admission - the conversation's deletion command fails
//   N10 NEGATIVE CONTROL: without the Replay analysis fence - the deleted conversation's analysis is written
//   E1  the account erasure removes every row of the persons; the gates are closed again; nothing remains
import './before-one-path.mjs'; // 0304 (declared): a person as they stood before the one path began with the agreement
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import process from 'node:process';
import pg from 'pg';
import { createScenarioReport } from './verifier-scenarios.mjs';
import { runVerifier } from './public-runtime-verifier-support.mjs';
import { createPersonalReplayRuntime } from './replay-personal-verifier-support.mjs';
import { grantableVoiceConsent } from './andeel-voice-0188-anchor.mjs';
import { setBasedBar0259Applied } from './isr-01-0259-anchor.mjs';

const URL_ = process.env.DATABASE_URL;
const a = new pg.Client({ connectionString: URL_ }); // the owner: fixtures, operator acts, the present writers
const b = new pg.Client({ connectionString: URL_ }); // the person's commands
const rt = createPersonalReplayRuntime(URL_);        // the Replay scenarios (their own client, rolled back)
const q = (sql, v = []) => a.query(sql, v);
const rows = async (sql, v = []) => (await a.query(sql, v)).rows;
const one = async (sql, v = []) => (await rows(sql, v))[0];
const count = async (sql, v = []) => Number((await one(`SELECT (${sql}) AS n`, v)).n);
const committedUsers = [];
const TEXT_VERSION = 'COGNITIVE_ANALYSIS_V9259';
let textInstalled = false;
// RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 Final Corrective Round (DEC-16, 2026-12-15; a declared re-anchor): once 0259
// is applied RETRIEVAL is a responsibility of its own, so "every responsibility HELD" holds it too (a stronger check).
let RESPONSIBILITIES = ['INTERPRETATION', 'RECONCILIATION', 'CONSOLIDATION', 'STEWARDSHIP', 'READING_FORMATION', 'PICTURE', 'INITIATIVE'];

const MAP = 'cognition_private.legacy_writer_responsibility_v1(text)';
const PRECHECK = 'public.server_cognition_legacy_evidence_v1(uuid,text,uuid[])';
const STOPS = 'public.server_legacy_writer_stops_v1(uuid)';
const WORK = 'public.server_read_reading_embedding_work_v1(text,integer,integer)';
const SETTLE = 'voice_private.settle_call_attention_half_v1(uuid,integer,text)';
const REVISION = 'public.server_record_understanding_revision_v1(uuid,jsonb)';
const GUARD = 'cognition_private.guard_append_only_v1()';
const PRUNE = 'public.server_prune_cognitive_decisions_v1(integer)';
const FENCE = 'cognition_private.knowledge_write_fence_v1()';
const INTERNALS = ['cognition_private.legacy_stopped_responsibilities_v1(uuid)', 'cognition_private.owed_unsettled_v1(cognition_private.decision_records)',
  'cognition_private.owed_work_void_v1(cognition_private.decision_records)', 'cognition_private.erase_owed_work_v1(uuid,uuid)',
  'cognition_private.erase_owed_work_of_deleted_conversation_v1()', 'cognition_private.erase_owed_work_at_withdrawal_v1()',
  'cognition_private.refuse_barred_replay_analysis_v1()'];
const TRIGGERS = [
  ['cognition_private.suppression_marks', 'suppression_marks_erase_owed_work', 'cognition_private.erase_owed_work_of_deleted_conversation_v1()',
    /AFTER INSERT ON cognition_private\.suppression_marks FOR EACH ROW WHEN \(\(new\.subject_kind = 'SESSION'::text\)\)/u],
  ['cognition_private.consent_heads', 'consent_heads_erase_owed_work_at_withdrawal', 'cognition_private.erase_owed_work_at_withdrawal_v1()',
    /AFTER UPDATE ON cognition_private\.consent_heads FOR EACH ROW WHEN \(\(\(new\.consent_state = 'WITHDRAWN'::text\) AND \(old\.consent_state IS DISTINCT FROM 'WITHDRAWN'::text\)\)\)/u],
  ['public.replay_analytical_projection_versions', 'replay_analytical_projection_versions_isr_fence', 'cognition_private.refuse_barred_replay_analysis_v1()',
    /BEFORE INSERT ON public\.replay_analytical_projection_versions FOR EACH ROW/u],
  ['public.replay_semantic_cut_assessments', 'replay_semantic_cut_assessments_isr_fence', 'cognition_private.refuse_barred_replay_analysis_v1()',
    /BEFORE INSERT ON public\.replay_semantic_cut_assessments FOR EACH ROW/u],
];

// ------------------------------------------------------------------------------------------------------------ helpers
async function server(sql, v = [], c = a) {
  await c.query('SET ROLE service_role');
  try { return (await c.query(sql, v)).rows; } finally { await c.query('RESET ROLE').catch(() => undefined); }
}
async function replica(work) {
  await q('BEGIN');
  await q("SET LOCAL session_replication_role = 'replica'");
  try { await work(); await q('COMMIT'); } catch (e) { await q('ROLLBACK'); throw e; }
}
/** A refusal with `code` / `message` (and `detail`); nothing it began is kept (its transaction is rolled back). */
async function refusedWith(work, code, message, detail = undefined) {
  let error = null;
  try { await work(); } catch (e) { error = e; }
  await q('ROLLBACK').catch(() => undefined);
  assert.ok(error, `refused (${message})`);
  assert.deepEqual([error.code, error.message, ...(detail === undefined ? [] : [error.detail])], [code, message, ...(detail === undefined ? [] : [detail])], error.message);
}
const stopped = (work) => refusedWith(work, 'PT409', 'COGNITION_KNOWLEDGE_DISCARDED', 'DISCARD_LEGACY_WRITER_STOPPED');
/** In-place disablement for a negative control: the live definition rewritten inside the caller's transaction. */
async function rewrite(fn, from, to) {
  const body = (await one('SELECT pg_get_functiondef($1::regprocedure) d', [fn])).d;
  assert.equal(body.split(from).length - 1, 1, `${fn}: the control's edit matches once`);
  await q(body.replace(from, () => to));
}
/** A negative control: `work` inside a transaction that is always rolled back. */
async function control(work) {
  await q('BEGIN');
  try { await work(); } finally { await q('ROLLBACK'); }
}

// ----------------------------------------------------------------------------------------------------------- fixtures
async function person() {
  const id = randomUUID();
  await q('INSERT INTO auth.users(id) VALUES ($1)', [id]);
  committedUsers.push(id);
  return id;
}
const command = (fn, u, extra = [], on = b) => on.query(`SELECT * FROM public.${fn}($1, $2${extra.map((_, i) => `, $${i + 3}`).join('')})`, [u, randomUUID(), ...extra]);
async function installText() {
  if (textInstalled) return;
  await q("SELECT * FROM cognition_private.install_consent_text_v1($1, 'نص موافقة اصطناعي للاختبار', 'synthetic test consent text')", [TEXT_VERSION]);
  textInstalled = true;
}
async function removeText() {
  if (!textInstalled) return;
  // Test-only cleanup: a consent text is immutable for every role; the synthetic one is removed around its guard.
  await replica(() => q('DELETE FROM cognition_private.consent_texts WHERE version = $1', [TEXT_VERSION]));
  textInstalled = false;
}
async function granted() {
  await installText();
  const u = await person();
  assert.equal((await command('server_grant_cognitive_consent_v1', u, [TEXT_VERSION])).rows[0].outcome, 'GRANTED');
  return u;
}
const consentAct = async (fn, u, on = b) => (await command(fn, u, [], on)).rows[0].outcome;
const suppress = async (u, kind, ids) => (await command('server_suppress_cognitive_subjects_v1', u, [kind, ids])).rows[0].outcome;
/** 0247's deletion command (the person's own route), as the API calls it. */
const del = async (u, kind, id, on = b) =>
  (await on.query('SELECT outcome FROM public.server_delete_my_cognitive_subject_v1($1, $2, $3, $4)', [u, randomUUID(), kind, id])).rows[0].outcome;
async function eraseRun(u, kind, id) {
  const run = (await one('SELECT id FROM cognition_private.erasure_runs WHERE user_id = $1 AND subject_kind = $2 AND subject_id = $3', [u, kind, id]))?.id;
  assert.ok(run, `the ${kind} deletion recorded its erasure run`);
  for (let i = 0; i < 80; i += 1) {
    const [r] = await server('SELECT * FROM public.server_erase_cognitive_run_v1($1, $2)', [run, 64]);
    if (r.outcome !== 'IN_PROGRESS') return r.outcome;
  }
  throw new Error('the erasure did not finish');
}
async function newSession(u) {
  const id = randomUUID();
  await q("INSERT INTO public.conversation_sessions (id, user_id, status, channel) VALUES ($1, $2, 'ACTIVE', 'TEXT')", [id, u]);
  return id;
}
/** Committed units, one turn each (inserted with their triggers: 0236's stamp, 0252's owed record), numbered on. */
async function units(u, s, roles) {
  let sp = Number((await one('SELECT coalesce((SELECT current_sp FROM public.session_semantic_clocks WHERE session_id = $1), 0) AS sp', [s])).sp);
  const out = [];
  for (const role of roles) {
    const [turn, batch, unit] = [randomUUID(), randomUUID(), randomUUID()];
    sp += 1;
    await q("INSERT INTO public.conversation_turns (id, session_id, user_id, role, status, content) VALUES ($1, $2, $3, $4, 'COMPLETED', 'x')", [turn, s, u, role]);
    await q(`INSERT INTO public.conversation_unit_commit_batches (id, user_id, session_id, source_turn_id, canonical_fingerprint, source_content_sha256,
               unit_count, evaluator_version, policy_version, segmentation_provider, segmentation_model, segmentation_prompt_version)
             VALUES ($1, $2, $3, $4, sha256($5::bytea), sha256($5::bytea), 1, 'v1', 'v1', 'PROBE', 'probe', 'v1')`, [batch, u, s, turn, Buffer.from(`${s}:${turn}`)]);
    await q(`INSERT INTO public.conversation_units (id, user_id, session_id, source_turn_id, commit_batch_id, source_role, speaker_state, source_modality,
               ordinal_within_turn, source_span_start, source_span_end, committed_text, source_content_sha256, session_position)
             VALUES ($1, $2, $3, $4, $5, $6, 'RESOLVED', 'TEXT', 0, 0, 1, 'x', sha256(convert_to('x', 'UTF8')), $7)`, [unit, u, s, turn, batch, role, sp]);
    out.push({ id: unit, sp, turn, s, role });
  }
  await q(`INSERT INTO public.session_semantic_clocks (session_id, user_id, current_sp) VALUES ($1, $2, $3)
           ON CONFLICT (session_id) DO UPDATE SET current_sp = excluded.current_sp`, [s, u, sp]);
  return out;
}
/** A topic established at `unit` with a Home (written around the triggers: an earlier, LEGACY understanding). */
async function topic(u, s, unit) {
  const [id, focus, handle] = [randomUUID(), randomUUID(), randomUUID()];
  await replica(async () => {
    await q(`INSERT INTO public.conversation_emerging_focuses (id, user_id, session_id, grounding_handle_id, started_cu_id, started_sp, started_event_sequence)
             VALUES ($1, $2, $3, $4, $5, $6, 1)`, [focus, u, s, handle, unit.id, unit.sp]);
    await q(`INSERT INTO public.conversation_threads (id, user_id, grounding_emerging_focus_id, established_session_id, established_cu_id, established_sp,
               established_event_sequence, establishment_path) VALUES ($1, $2, $3, $4, $5, $6, 2, 'TE-01')`, [id, u, focus, s, unit.id, unit.sp]);
    // No Home row: the scenarios need a topic's identity only (its deletion, its owed work), never its place.
  });
  return id;
}
async function personReading(u, s, statement = 'synthetic reading') {
  const id = randomUUID();
  await q(`INSERT INTO public.hypotheses (id, user_id, statement, type, domain, scope, origin, status) VALUES ($1, $2, $3, 'BEHAVIORAL', 'GENERAL', $4, 'USER_PROPOSED', 'CANDIDATE')`,
    [id, u, statement, `CONVERSATION_SESSION:${s}`]);
  return id;
}
/** A Memory written by the person's own act (no post-response owner token: CONTEXT_ONLY, never fenced, never stopped). */
async function memory(u, content = 'synthetic fixture memory') {
  const id = randomUUID();
  await q(`INSERT INTO public.memories (id, user_id, scope, type, content, source, confidence, importance, status)
           VALUES ($1, $2, 'USER', 'PERSONAL_FACT', $3, 'USER_STATED', 0.9, 0.5, 'ACTIVE')`, [id, u, content]);
  return id;
}
/** A post-response analysis run of a turn (0236's fixture): the owner of the legacy writers' writes. */
async function execution(u, s, turn) {
  const id = randomUUID();
  await q(`INSERT INTO public.post_response_intelligence_executions (id, event_id, user_id, session_id, source_turn_id, event_version, state, current_stage)
           VALUES ($1, gen_random_uuid(), $2, $3, $4, '1.0', 'RUNNING', 'RECEIVED')`, [id, u, s, turn]);
  return id;
}
/** One statement of a legacy writer, under its execution's owner token, committed. */
async function ownedWrite(x, sql, v) {
  await q('BEGIN');
  await q("SELECT set_config('qandeel.post_response_owner', $1, true)", [`${x}:1`]);
  await q(sql, v);
  await q('COMMIT');
}
const captureMemory = (x, u) => ownedWrite(x, `INSERT INTO public.memories (id, user_id, scope, type, content, source, confidence, importance, status)
    VALUES (gen_random_uuid(), $1, 'USER', 'PERSONAL_FACT', 'synthetic captured memory', 'USER_STATED', 0.6, 0.5, 'ACTIVE')`, [u]);
const captureTerm = (x, u, m) => ownedWrite(x, 'INSERT INTO public.memory_retrieval_terms (memory_id, user_id, term) VALUES ($1, $2, $3)', [m, u, `t-${randomUUID().slice(0, 8)}`]);
const gapWrite = (x, u, r) => ownedWrite(x, `INSERT INTO public.information_gaps (id, user_id, information_needed, why_it_matters, related_hypothesis_ids)
    VALUES (gen_random_uuid(), $1, 'synthetic need', 'synthetic reason', ARRAY[$2::uuid])`, [u, r]);
const MODEL = 'text-embedding-3-small';
const DIMS = 768;
const VECTOR = Array.from({ length: DIMS }, () => 1 / Math.sqrt(DIMS));
const work = async () => server(`SELECT hypothesis_id, content_sha256 FROM ${WORK.replace('(text,integer,integer)', '')}($1, $2, 64)`, [MODEL, DIMS]);
const embed = (u, entries) => server('SELECT public.server_record_reading_embeddings_v1($1, $2, $3, $4::jsonb) AS n', [u, MODEL, DIMS, JSON.stringify(entries)]);
async function newest(ids) {
  await replica(() => q("UPDATE public.hypotheses SET created_at = clock_timestamp() + interval '1 day' WHERE id = ANY($1)", [ids]));
}

// ------------------------------------------------------------------------------------------ modes, decisions, owed work
const setMode = (u, responsibility, mode, reason = 'VERIFY_0258', on = a) =>
  on.query('SELECT * FROM cognition_private.operator_set_activation_mode_v1($1, $2, $3, $4)', [u, responsibility, mode, reason]);
async function fail(u, responsibility, subject) {
  const [r] = await server('SELECT decision_id, mode, held FROM public.server_record_cognitive_failure_v1($1, $2::jsonb)',
    [u, JSON.stringify({ responsibility, mode: 'ACTIVE', decisionKind: 'EVIDENCE_ITEM', reasonCode: 'PROVIDER_TIMEOUT', subjectIds: [subject] })]);
  return r;
}
const owed = async (u, responsibility = 'INTERPRETATION') =>
  (await server('SELECT decision_kind, outcome, subject_ids FROM public.server_owed_cognitive_work_v1($1, $2, 100)', [u, responsibility]))
    .map((r) => [r.decision_kind, r.subject_ids[0]]);
const owedRecords = (u) => count("SELECT count(*) FROM cognition_private.decision_records WHERE user_id = $1 AND outcome IN ('HELD_OWED', 'FAILED_OWED')", [u]);
const settle = (u, responsibility, kind, subject) => server('SELECT public.server_record_cognitive_decision_v1($1, $2::jsonb) AS id',
  [u, JSON.stringify({ responsibility, mode: 'ACTIVE', decisionKind: kind, outcome: 'APPLIED', subjectIds: [subject] })]);
const precheck = async (u, responsibility, ids) => (await server(`SELECT ${PRECHECK.replace('(uuid,text,uuid[])', '')}($1, $2, $3) AS o`, [u, responsibility, ids]))[0].o;
const stopsOf = async (u) => (await server('SELECT responsibility FROM public.server_legacy_writer_stops_v1($1)', [u])).map((r) => r.responsibility);
const revise = async (u, r) => (await server(`SELECT * FROM ${REVISION.replace('(uuid,jsonb)', '')}($1, $2::jsonb)`,
  [u, JSON.stringify({ revisionId: randomUUID(), kind: 'NAME', author: 'OPERATOR', reasonCode: 'VERIFY_0258', basisRevisionId: null, ...r })]))[0];
const prune = async () => { for (let i = 0; i < 40; i += 1) if (Number((await server('SELECT public.server_prune_cognitive_decisions_v1(1000) AS n'))[0].n) === 0) return; };
async function oldOwed(u, { session = null, epoch = null, subject = randomUUID(), outcome = 'HELD_OWED' } = {}) {
  await q(`INSERT INTO cognition_private.decision_records (user_id, responsibility, mode, decision_kind, outcome, subject_ids, session_id, consent_epoch, recorded_at)
           VALUES ($1, 'INTERPRETATION', 'HELD', 'EVIDENCE_OWED', $2, ARRAY[$3::uuid], $4, $5, clock_timestamp() - interval '120 days')`, [u, outcome, subject, session, epoch]);
  return subject;
}
const headEpoch = async (u) => Number((await one('SELECT epoch FROM cognition_private.consent_heads WHERE user_id = $1', [u])).epoch);

// ------------------------------------------------------------------------- the live call (verify-migration-0236.mjs's path)
const LIVE = 'PERSONAL_LIVE_CALL';
let liveGateOpened = false;
async function openLiveGate() {
  if (liveGateOpened) return;
  await q("SELECT * FROM voice_private.set_voice_launch_capability_v1($1, 'ENABLED', 'SATISFIED', 'verify-0258', 'real-PostgreSQL proof')", [LIVE]);
  liveGateOpened = true;
}
async function closeLiveGate() {
  if (!liveGateOpened) return;
  await q("SELECT * FROM voice_private.set_voice_launch_capability_v1($1, 'DISABLED', 'UNSATISFIED', 'verify-0258', 'closed again after the proof')", [LIVE]);
  liveGateOpened = false;
}
const srv1 = async (sql, v = []) => (await server(sql, v))[0];
async function activeCall() {
  const u = await granted();
  const s = await newSession(u);
  await openLiveGate();
  assert.equal((await srv1('SELECT * FROM public.server_grant_voice_recording_consent_v1($1, $2, $3)', [u, randomUUID(), await grantableVoiceConsent(srv1)])).outcome, 'GRANTED');
  const call = randomUUID();
  assert.equal((await srv1('SELECT * FROM public.server_begin_call_v1($1, $2, $3, $4)', [u, s, call, randomUUID()])).outcome, 'BEGUN');
  const on = await srv1('SELECT * FROM public.server_activate_call_v1($1, $2, 1)', [u, call]);
  assert.equal(on.outcome, 'ACTIVE');
  return { u, s, call, recording: on.recording_id, epoch: 1, next: { USER: 0, QANDEEL: 0 }, end: { USER: 0, QANDEEL: 0 } };
}
async function audio(x, track, endMs) {
  const r = await srv1('SELECT * FROM public.server_add_call_segment_v2($1, $2, $3, $4, $5, $6, $7, 4096, 20)',
    [x.u, x.recording, x.epoch, track, x.next[track], x.end[track], endMs]);
  assert.equal(r.outcome, 'ADDED');
  x.next[track] += 1;
  x.end[track] = endMs;
}
async function spokenTurn(x) {
  await audio(x, 'USER', x.end.USER + 1000);
  const r = await srv1('SELECT * FROM public.server_commit_live_call_turn_v1($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)',
    [x.u, x.call, x.epoch, randomUUID(), randomUUID(), 'SPEECH', 'fixture: spoken words', 'HIGH', x.end.USER - 1000, x.end.USER, [], randomUUID(), randomUUID()]);
  assert.equal(r.outcome, 'COMMITTED');
  assert.equal((await srv1('SELECT * FROM public.server_store_call_turn_safety_v1($1, $2, $3, $4)', [x.u, x.call, r.call_turn_index, 'ALLOW'])).outcome, 'STORED');
  return { idx: r.call_turn_index, turn: r.turn_id, from: x.end.USER - 1000, to: x.end.USER };
}
const endCall = async (x) => assert.equal((await srv1('SELECT * FROM public.server_end_call_v1($1, $2, $3, $4)', [x.u, x.call, x.epoch, 'USER_ENDED'])).outcome, 'ENDED');
async function unitOn(u, s, turn) {
  const sp = Number((await one('SELECT coalesce((SELECT current_sp FROM public.session_semantic_clocks WHERE session_id = $1), 0) AS sp', [s])).sp) + 1;
  const [batch, unit] = [randomUUID(), randomUUID()];
  await q(`INSERT INTO public.conversation_unit_commit_batches (id, user_id, session_id, source_turn_id, canonical_fingerprint, source_content_sha256,
             unit_count, evaluator_version, policy_version, segmentation_provider, segmentation_model, segmentation_prompt_version)
           VALUES ($1, $2, $3, $4, sha256($5::bytea), sha256($5::bytea), 1, 'v1', 'v1', 'PROBE', 'probe', 'v1')`, [batch, u, s, turn, Buffer.from(`${s}:${turn}`)]);
  await q(`INSERT INTO public.conversation_units (id, user_id, session_id, source_turn_id, commit_batch_id, source_role, speaker_state, source_modality,
             ordinal_within_turn, source_span_start, source_span_end, committed_text, source_content_sha256, session_position)
           VALUES ($1, $2, $3, $4, $5, 'USER', 'RESOLVED', 'LIVE_CALL_SPEECH', 0, 0, 1, 'x', sha256(convert_to('x', 'UTF8')), $6)`, [unit, u, s, turn, batch, sp]);
  await q(`INSERT INTO public.session_semantic_clocks (session_id, user_id, current_sp) VALUES ($1, $2, $3)
           ON CONFLICT (session_id) DO UPDATE SET current_sp = excluded.current_sp`, [s, u, sp]);
  return { id: unit, sp };
}
const attend = (x, from, to, events) => server(`SELECT outcome FROM public.server_record_call_attention_evaluation_v1($1, $2, 1, 'USER', $3, $4, $5, $6, $7, 300, 1200, 900, 60, $8::jsonb)`,
  [x.u, x.call, from, to, 'DEVELOPMENTS', to + 50, to + 400, JSON.stringify(events)]).then((r) => r[0].outcome);
const setEvent = (key, anchor, evidence, threadRef) => ({ op: 'SET', subjectKey: key, label: `subject ${key}`, kind: 'TOPIC', confidence: 'HIGH', threadRef, anchorClockMs: anchor, evidenceClockMs: evidence });
const settleHalf = (x, idx) => server('SELECT outcome, confirmed, expired FROM public.server_settle_call_attention_v1($1, $2, $3, $4)', [x.u, x.call, idx, 'USER'])
  .then((r) => [r[0].outcome, r[0].confirmed, r[0].expired]);
/** A call whose open attention subject names the turn's own topic, then (optionally) the mode, then the half ready to settle. */
async function settleable(mode) {
  const x = await activeCall();
  const t = await spokenTurn(x);
  const unit = await unitOn(x.u, x.s, t.turn);
  const thread = await topic(x.u, x.s, unit);
  assert.equal(await attend(x, 0, t.to, [setEvent('topic', t.from, t.to, thread)]), 'RECORDED', 'the subject is set while the writer runs');
  if (mode) await setMode(x.u, 'RECONCILIATION', mode);
  await q("UPDATE voice_private.call_analysis_queue SET queue_state = 'COMPLETE', settled_at = clock_timestamp() WHERE call_id = $1 AND call_turn_index = $2 AND half = 'USER'", [x.call, t.idx]);
  return { x, t, thread };
}
const confirmedEvents = (call) => count("SELECT count(*) FROM voice_private.call_attention_events WHERE call_id = $1 AND op = 'CONFIRMED'", [call]);

// ------------------------------------------------------------------------------------------------ the Replay fixtures
const OPEN = 'public.open_my_replay_selection_v1(uuid,uuid,uuid,uuid,uuid)';
async function rtOwner() { await rt.asRole('postgres'); }
async function rtHuman() {
  const id = randomUUID();
  await rt.provisionHumans([id]);
  return id;
}
async function rtAsOwnerOf(user, work) {
  await rtOwner();
  await rt.q("SELECT set_config('request.jwt.claims', $1, true)", [JSON.stringify({ sub: user, role: 'authenticated' })]);
  // A refusal propagates with the transaction aborted: the caller's ROLLBACK TO SAVEPOINT (rtRefused) or the scenario's
  // ROLLBACK undoes the claims with it (they are transaction-local); nothing is swallowed here.
  const result = await work();
  await rt.q("SELECT set_config('request.jwt.claims', '', true)");
  return result;
}
async function rtRefused(operation, code, message) {
  await rt.q('SAVEPOINT rf');
  let error;
  try { await operation(); } catch (caught) { error = caught; } finally { await rt.q('ROLLBACK TO SAVEPOINT rf'); await rt.q('RELEASE SAVEPOINT rf'); }
  await rtOwner();
  assert.ok(error, `refused (${message})`);
  assert.deepEqual([error.code, error.message], [code, message]);
}
/** One person's opened Replay: its ids and what a rebuild of its analysis needs. */
async function openedReplay(user) {
  const c = await rt.provisionConversation(user);
  await rt.setGate();
  const r = (await rt.call(user, OPEN, [randomUUID(), c.session, null, null, null]))[0];
  assert.equal(r.outcome, 'OPENED', `fixture: the Replay opens (${r.outcome})`);
  await rtOwner();
  const v = (await rt.rows('SELECT selection_spec_version_id AS spec FROM public.replay_versions WHERE id = $1', [r.replay_version_id]))[0];
  const rev = Number((await rt.rows('SELECT coalesce(max(projection_revision), 0) + 1 AS n FROM public.replay_analytical_projection_versions WHERE replay_id = $1', [r.replay_id]))[0].n);
  return { session: c.session, replay: r.replay_id, spec: v.spec, rev };
}
const rebuild = (user, o) => rtAsOwnerOf(user, () => rt.q('SELECT * FROM public.build_replay_analytical_projection_v1($1, $2, $3, $4, clock_timestamp())',
  [o.replay, randomUUID(), o.rev, o.spec]));
const reassess = (user, o) => rtAsOwnerOf(user, () => rt.q('SELECT * FROM public.derive_replay_semantic_cut_safety_v1($1, clock_timestamp())', [o.spec]));
const rtSuppress = async (u, kind, ids) => {
  await rt.asRole('service_role');
  try { return (await rt.rows('SELECT * FROM public.server_suppress_cognitive_subjects_v1($1, gen_random_uuid(), $2, $3::uuid[])', [u, kind, ids]))[0].outcome; } finally { await rtOwner(); }
};
async function replayScenario(report, name, body) {
  await rtOwner();
  await rt.q('BEGIN');
  // ROLLBACK ends an aborted transaction too; nothing is swallowed.
  try { await report.section(name, body); } finally { await rt.q('ROLLBACK'); await rtOwner(); }
}

// ------------------------------------------------------------------------------------------------------------ catalogue
async function catalogue(report) {
  await report.section('C0 catalogue: two service_role prechecks; internals no role\'s; four triggers; counted edits in place, earlier edits kept', async () => {
    for (const fn of [PRECHECK, STOPS]) {
      const r = await one(`SELECT p.prosecdef d, pg_get_userbyid(p.proowner) o, has_function_privilege('service_role', p.oid, 'EXECUTE') s,
        has_function_privilege('authenticated', p.oid, 'EXECUTE') au, has_function_privilege('anon', p.oid, 'EXECUTE') an,
        array_to_string(p.proconfig, ',') cfg FROM pg_proc p WHERE p.oid = $1::regprocedure`, [fn]);
      assert.deepEqual(r, { d: true, o: 'postgres', s: true, au: false, an: false, cfg: 'search_path=""' }, fn);
    }
    for (const fn of INTERNALS) {
      const r = await one(`SELECT pg_get_userbyid(p.proowner) o, has_function_privilege('service_role', p.oid, 'EXECUTE') s,
        has_function_privilege('authenticated', p.oid, 'EXECUTE') au, has_function_privilege('anon', p.oid, 'EXECUTE') an,
        array_to_string(p.proconfig, ',') cfg FROM pg_proc p WHERE p.oid = $1::regprocedure`, [fn]);
      assert.deepEqual(r, { o: 'postgres', s: false, au: false, an: false, cfg: 'search_path=""' }, fn);
    }
    for (const [rel, name, fn, def] of TRIGGERS) {
      const t = await rows(`SELECT t.tgname, t.tgenabled, pg_get_triggerdef(t.oid) def FROM pg_trigger t WHERE NOT t.tgisinternal
        AND t.tgrelid = $1::regclass AND t.tgfoid = $2::regprocedure`, [rel, fn]);
      assert.equal(t.length, 1, `${rel}: one trigger`);
      assert.deepEqual([t[0].tgname, t[0].tgenabled], [name, 'O']);
      assert.match(t[0].def, def);
    }
    const src = async (fn) => (await one('SELECT prosrc s FROM pg_proc WHERE oid = $1::regprocedure', [fn])).s;
    const has = async (fn, ...marks) => { const s = await src(fn); for (const m of marks) assert.ok(s.includes(m), `${fn}: ${m}`); return s; };
    await has(MAP, "WHEN p_relation = 'voice_private.call_attention_events' THEN 'RECONCILIATION'", "THEN 'CONSOLIDATION'",
      "WHEN p_relation = 'public.reading_embeddings' THEN cognition_private.reply_retrieval_responsibility_v1()");
    // B-4's exclusions (0255) are a protection, not a present writer: unmapped (HELD never stops them) and unfenced.
    assert.equal((await one("SELECT cognition_private.legacy_writer_responsibility_v1('cognition_private.sensitive_inference_exclusions') r")).r, null,
      'the sensitive-inference exclusions belong to no present writer');
    assert.equal(await count(`SELECT count(*) FROM pg_trigger t WHERE NOT t.tgisinternal
      AND t.tgrelid = 'cognition_private.sensitive_inference_exclusions'::regclass`), 0, 'and carry no fence or stop trigger');
    const work0 = await has(WORK, 'ISR-01 (0236)', 'cognition_private.reading_barred_v1(h.user_id, h.id)', 'ISR-01 (0258, B-6.1)');
    assert.ok(work0.indexOf('ISR-01 (0236)') < work0.indexOf('ISR-01 (0258, B-6.1)'));
    const settle0 = await has(SETTLE, 'ISR-01 (0236)', "cognition_private.evidence_fence_v1(v_q.user_id, ARRAY[p_call_id]", 'ISR-01 (0258, B-6.3 / DEC-10)');
    assert.ok(settle0.indexOf('evidence_fence_v1') < settle0.indexOf('ISR-01 (0258'), 'the stop follows 0236\'s fence');
    await has(REVISION, "IF v_mode = 'HELD' AND v_author <> 'PERSON' THEN", "v_resp := CASE WHEN v_author IN ('PERSON', 'OPERATOR') THEN 'STEWARDSHIP' ELSE v_author END;");
    await has(GUARD, 'cognition_private.account_erasure_v1()', "current_setting('cognition.retention_prune', true)", "current_setting('cognition.owed_erasure', true)");
    await has(PRUNE, 'ISR-01 (0252, DEC-10)', 'ISR-01 (0258, B-6.5)', 'cognition_private.owed_work_void_v1(x)');
    const fence = await has(FENCE, 'ISR-01 (0252, DEC-10)');
    assert.ok(fence.indexOf('THEN RETURN NEW; END IF;') < fence.indexOf('ISR-01 (0252, DEC-10)'), 'the person\'s own act is exempt before the stop');
    // The map: 0252's entries unchanged; 0258's nine relations; the new path's unmapped.
    const map = async (r) => (await one(`SELECT ${MAP.replace('(text)', '')}($1) AS m`, [r])).m;
    for (const [rel, resp] of [['public.conversation_threads', 'INTERPRETATION'], ['voice_private.call_attention_events', 'RECONCILIATION'],
      ['public.hypotheses', 'READING_FORMATION'], ['public.memories', 'CONSOLIDATION'], ['public.memory_subject_attributions', 'CONSOLIDATION'],
      ['public.memory_retrieval_terms', 'CONSOLIDATION'], ['public.memory_person_labels', 'CONSOLIDATION'], ['public.memory_compound_coverages', 'CONSOLIDATION'],
      ['public.information_gaps', 'READING_FORMATION'], ['public.reading_retrieval_keys', 'READING_FORMATION'], ['public.reading_retrieval_terms', 'READING_FORMATION'],
      ['cognition_private.evidence_items', null], ['cognition_private.knowledge_embeddings', null], ['cognition_private.understanding_revisions', null]]) {
      assert.equal(await map(rel), resp, rel);
    }
    assert.equal(await map('public.reading_embeddings'), (await one('SELECT cognition_private.reply_retrieval_responsibility_v1() AS r')).r,
      'the meaning index follows the retrieval responsibility (0251; DEC-16 re-points that one function)');
  });
}

// ------------------------------------------------------------------------------------------- B-6.1 the mode-aware prechecks
async function prechecks(report) {
  await report.section('P1 the mode-aware precheck: LEGACY / SHADOW proceed; ACTIVE / HELD of that responsibility stop; 0236 first', async () => {
    const u = await granted();
    const s = await newSession(u);
    const [unit] = await units(u, s, ['USER']);
    for (const r of ['INTERPRETATION', 'RECONCILIATION', 'CONSOLIDATION', 'READING_FORMATION']) assert.equal(await precheck(u, r, [unit.turn]), 'PROCEED', `LEGACY ${r}`);
    assert.deepEqual(await stopsOf(u), [], 'LEGACY: nothing stopped');
    await setMode(u, 'INTERPRETATION', 'SHADOW');
    assert.equal(await precheck(u, 'INTERPRETATION', [unit.turn]), 'PROCEED', 'SHADOW keeps the present writer');
    await setMode(u, 'INTERPRETATION', 'ACTIVE');
    assert.equal(await precheck(u, 'INTERPRETATION', [unit.turn]), 'DISCARD_LEGACY_WRITER_STOPPED', 'ACTIVE stops it');
    assert.equal(await precheck(u, 'CONSOLIDATION', [unit.turn]), 'PROCEED', 'another responsibility is unaffected');
    await setMode(u, 'CONSOLIDATION', 'HELD');
    await setMode(u, 'STEWARDSHIP', 'HELD');
    assert.equal(await precheck(u, 'CONSOLIDATION', [unit.turn]), 'DISCARD_LEGACY_WRITER_STOPPED', 'HELD stops it');
    assert.deepEqual(await stopsOf(u), ['CONSOLIDATION', 'INTERPRETATION'], 'the stopped legacy writers only (STEWARDSHIP replaces none)');
    await consentAct('server_pause_cognitive_analysis_v1', u);
    const [paused] = await units(u, s, ['USER']);
    await consentAct('server_resume_cognitive_analysis_v1', u);
    assert.equal(await precheck(u, 'CONSOLIDATION', [paused.turn]), 'DISCARD_NOT_PERMITTED', '0236\'s refusal comes first');
    for (const [resp, ids] of [['STEWARDSHIP', [unit.turn]], [null, [unit.turn]], ['INTERPRETATION', []]]) {
      await assert.rejects(() => server(`SELECT ${PRECHECK.replace('(uuid,text,uuid[])', '')}($1, $2, $3)`, [u, resp, ids]), (e) => e.code === '22023', `refused: ${resp}`);
    }
    await assert.rejects(() => server('SELECT * FROM public.server_legacy_writer_stops_v1(NULL)'), (e) => e.code === '22023');
  });

  await report.section('P2 the Reading meaning index offers no Reading of a person whose indexer is stopped; another person\'s still', async () => {
    const [u, v] = [await granted(), await granted()];
    const [ru, rv] = [await personReading(u, await newSession(u), 'synthetic reading u'), await personReading(v, await newSession(v), 'synthetic reading v')];
    await newest([ru, rv]);
    const offered = async () => (await work()).map((r) => r.hypothesis_id);
    assert.ok((await offered()).includes(ru) && (await offered()).includes(rv), 'LEGACY: both offered');
    const index = (await one('SELECT cognition_private.reply_retrieval_responsibility_v1() AS r')).r;
    await setMode(u, index, 'HELD');
    assert.ok(!(await offered()).includes(ru), 'HELD: never offered, so never sent to the embedder');
    assert.ok((await offered()).includes(rv), 'another person\'s Reading is still offered');
  });
}

// ------------------------------------------------------------------------------------------------------------ B-6.2 map
async function mapping(report) {
  await report.section('M1 the map: under HELD the legacy Memory capture, gaps and index are refused; under LEGACY written; the person\'s own acts never', async () => {
    const legacy = await granted();
    const held = await granted();
    const fixture = async (u) => {
      const s = await newSession(u);
      const [unit] = await units(u, s, ['USER']);
      return { s, x: await execution(u, s, unit.turn), m: await memory(u), r: await personReading(u, s) };
    };
    const [l, h] = [await fixture(legacy), await fixture(held)];
    await newest([l.r, h.r]);
    const shaOf = async (r) => (await work()).find((w) => w.hypothesis_id === r).content_sha256;
    const [shaL, shaH] = [await shaOf(l.r), await shaOf(h.r)];
    for (const r of ['CONSOLIDATION', 'READING_FORMATION', (await one('SELECT cognition_private.reply_retrieval_responsibility_v1() AS r')).r]) await setMode(held, r, 'HELD');
    // LEGACY: the present writers write.
    await captureMemory(l.x, legacy);
    await captureTerm(l.x, legacy, l.m);
    await gapWrite(l.x, legacy, l.r);
    assert.equal(Number((await embed(legacy, [{ hypothesisId: l.r, contentSha256: shaL, embedding: VECTOR }]))[0].n), 1);
    assert.deepEqual(await one(`SELECT (SELECT count(*)::int FROM public.memories WHERE user_id = $1 AND content = 'synthetic captured memory') m,
      (SELECT count(*)::int FROM public.memory_retrieval_terms WHERE user_id = $1) t, (SELECT count(*)::int FROM public.information_gaps WHERE user_id = $1) g,
      (SELECT count(*)::int FROM public.reading_embeddings WHERE user_id = $1) e`, [legacy]), { m: 1, t: 1, g: 1, e: 1 }, 'LEGACY: every present writer writes');
    // HELD: refused with 0252's identity.
    await stopped(() => captureMemory(h.x, held));
    await stopped(() => captureTerm(h.x, held, h.m));
    await stopped(() => gapWrite(h.x, held, h.r));
    await stopped(() => embed(held, [{ hypothesisId: h.r, contentSha256: shaH, embedding: VECTOR }]));
    assert.deepEqual(await one(`SELECT (SELECT count(*)::int FROM public.memories WHERE user_id = $1 AND content = 'synthetic captured memory') m,
      (SELECT count(*)::int FROM public.memory_retrieval_terms WHERE user_id = $1) t, (SELECT count(*)::int FROM public.information_gaps WHERE user_id = $1) g,
      (SELECT count(*)::int FROM public.reading_embeddings WHERE user_id = $1) e`, [held]), { m: 0, t: 0, g: 0, e: 0 }, 'HELD: nothing of the legacy writers');
    // The person's own acts (no execution): exempt before the stop.
    const own = await memory(held);
    await q('INSERT INTO public.memory_retrieval_terms (memory_id, user_id, term) VALUES ($1, $2, $3)', [own, held, 'own-act']);
    assert.equal(await count('SELECT count(*) FROM public.memory_retrieval_terms WHERE memory_id = $1', [own]), 1, 'the person\'s own Memory act is never stopped');
  });
}

// ----------------------------------------------------------------------------------------------- B-6.3 attention settlement
async function attention(report) {
  await report.section('A1 the attention settlement: LEGACY / SHADOW confirm; ACTIVE / HELD of RECONCILIATION expire; the half still settles', async () => {
    // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 stage 2 (0271, WP2.3; a declared re-anchor): once reconciliation exists,
    // RECONCILIATION ACTIVE no longer stops the live reading - an AGREEING subject is confirmed exactly as under LEGACY (a
    // disagreement becomes a reconciliation item, verify-migration-0271.mjs). HELD still expires it. Nothing is loosened:
    // each mode's answer is still exact, before and after 0271.
    const reconciles = (await one("SELECT to_regclass('cognition_private.reconciliation_items') IS NOT NULL AS x")).x;
    for (const [mode, expected] of [[null, ['SETTLED', 1, 0]], ['SHADOW', ['SETTLED', 1, 0]], ['ACTIVE', reconciles ? ['SETTLED', 1, 0] : ['SETTLED', 0, 1]],
      ['HELD', ['SETTLED', 0, 1]]]) {
      const { x, t } = await settleable(mode);
      assert.deepEqual(await settleHalf(x, t.idx), expected, `${mode ?? 'LEGACY'}`);
      assert.equal(await confirmedEvents(x.call), expected[1], `${mode ?? 'LEGACY'}: topic knowledge written only by the running legacy writer`);
      assert.deepEqual(await settleHalf(x, t.idx), ['ALREADY_SETTLED', 0, 0], 'settled once: the sweep never loops');
      await endCall(x);
    }
  });
}

// --------------------------------------------------------------------------------------------------- B-6.4 PERSON revisions
async function revisions(report) {
  await report.section('R1 PERSON revisions are never stopped by HELD; OPERATOR and STEWARDSHIP stay owed; LEGACY stays NOT_ACTIVE', async () => {
    const u = await granted();
    const s = await newSession(u);
    const [unit] = await units(u, s, ['USER']);
    const t = await topic(u, s, unit);
    for (const author of ['PERSON', 'OPERATOR', 'STEWARDSHIP']) assert.equal((await revise(u, { author, threadId: t, nameText: 'اسم' })).outcome, 'NOT_ACTIVE', `LEGACY ${author}`);
    await setMode(u, 'STEWARDSHIP', 'HELD');
    const own = await revise(u, { author: 'PERSON', threadId: t, nameText: 'اسم الشخص' });
    assert.equal(own.outcome, 'APPLIED', 'HELD: the person\'s own correction is applied at once');
    assert.equal(await count('SELECT count(*) FROM cognition_private.understanding_revisions WHERE id = $1', [own.revision_id]), 1);
    for (const author of ['OPERATOR', 'STEWARDSHIP']) {
      assert.equal((await revise(u, { author, threadId: t, nameText: 'اسم آخر', basisRevisionId: own.revision_id })).outcome, 'HELD_OWED', `HELD stops ${author}`);
    }
    const current = await server('SELECT * FROM public.server_read_understanding_current_v1($1, $2)', [u, [t]]);
    assert.ok(JSON.stringify(current).includes('اسم الشخص'), 'the person\'s correction is what is read');
    await setMode(u, 'STEWARDSHIP', 'ACTIVE');
    assert.equal((await revise(u, { author: 'PERSON', threadId: t, nameText: 'اسم ثالث', basisRevisionId: own.revision_id })).outcome, 'APPLIED', 'ACTIVE as before');
  });
}

// ------------------------------------------------------------------------------------- PO rule: every command under HELD
async function commandsUnderHeld(report) {
  await report.section('K1 every responsibility HELD: FORGET, 0247 deletions with erasure, pause / resume, withdrawal and erase-now all work; reads continue', async () => {
    const u = await granted();
    for (const r of RESPONSIBILITIES) await setMode(u, r, 'HELD');
    const [s1, s2] = [await newSession(u), await newSession(u)];
    const [u1, u2] = await units(u, s1, ['USER', 'USER']);
    await units(u, s2, ['USER']);
    // RE-ANCHORED by Protection & Memory Control (0320, 2026-12-28; declared): an equal copy goes with the forgotten Memory and is marked at once, so what is kept
    // and what is deleted on its own afterwards say something else. No assertion changes.
    const [m1, m2, kept] = [await memory(u), await memory(u, 'another synthetic memory'), await memory(u, 'a third synthetic memory')];
    const thread = await topic(u, s1, u1);
    const reading = await personReading(u, s1);
    // Reads of correct, permitted knowledge continue.
    const usable = async (kind, ids) => (await server('SELECT subject_id FROM public.server_cognition_read_filter_v1($1, $2, $3)', [u, kind, ids])).map((r) => r.subject_id).sort();
    assert.deepEqual(await usable('MEMORY', [kept]), [kept], 'HELD: the person\'s Memory is still read');
    // A typed Memory FORGET (the product function, as the API calls it) and its binding at its own commit (0249).
    const turn = randomUUID();
    await q(`INSERT INTO public.conversation_turns (id, session_id, user_id, role, status, content, processing_path, routing_reason)
             VALUES ($1, $2, $3, 'USER', 'GENERATING', 'synthetic fixture turn', 'FAST', 'RUNTIME_ROUTING_V2_FAST_DEFAULT')`, [turn, s2, u]);
    const forgot = await server('SELECT * FROM public.server_finalize_memory_control_turn_v2($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23)',
      [s2, u, turn, randomUUID(), 'FORGET', 'FORGOTTEN', m1, null, null, null, null, null, null, [], null, null, null, 'reply:FORGOTTEN', 'reply:TARGET_CHANGED', null, randomUUID(), null, null]);
    assert.deepEqual(forgot.map((r) => r.outcome), ['FORGOTTEN'], 'FORGET works under HELD');
    assert.equal(await count("SELECT count(*) FROM cognition_private.suppression_marks WHERE user_id = $1 AND subject_kind = 'MEMORY' AND subject_id = $2", [u, m1]), 1, 'and binds at once');
    assert.deepEqual(await usable('MEMORY', [m1]), [], 'the forgotten Memory is never supplied');
    // 0247's deletions, each with its erasure.
    for (const [kind, id] of [['THREAD', thread], ['READING', reading], ['SESSION', s1]]) {
      assert.equal(await del(u, kind, id), 'DELETED', `${kind} deletion under HELD`);
      assert.equal(await eraseRun(u, kind, id), 'ERASED', `${kind} erasure under HELD`);
    }
    assert.equal(await suppress(u, 'MEMORY', [m2]), 'SUPPRESSED', 'a Memory deletion (0235\'s route) under HELD');
    assert.equal(await eraseRun(u, 'MEMORY', m2), 'ERASED');
    assert.equal(await count('SELECT count(*) FROM public.conversation_units WHERE id = $1', [u2.id]), 0, 'the deleted conversation is erased');
    // Consent commands.
    assert.equal(await consentAct('server_pause_cognitive_analysis_v1', u), 'PAUSED');
    assert.equal(await consentAct('server_resume_cognitive_analysis_v1', u), 'RESUMED');
    assert.equal(await consentAct('server_withdraw_cognitive_consent_v1', u), 'WITHDRAWN');
    const w = await granted();
    for (const r of RESPONSIBILITIES) await setMode(w, r, 'HELD');
    const now = (await server('SELECT * FROM public.server_erase_cognitive_understanding_now_v1($1, $2)', [w, randomUUID()]))[0];
    assert.deepEqual([now.outcome, now.run_state], ['ERASED', 'ERASED'], 'the 0250 erase-now under HELD');
    for (const r of RESPONSIBILITIES) assert.equal((await server('SELECT mode FROM public.server_activation_mode_v1($1, $2)', [u, r]))[0].mode, 'HELD', 'no command moves a mode');
  });
  // B-4 (0255) under HELD: the sensitive-inference exclusion is a protection that only REMOVES use (DEC-10: corrections,
  // deletions and consents persist; a HELD responsibility never keeps a sensitive inference in use). It is not a present
  // writer of knowledge, so HELD keeps it running: recorded and binding at once with every responsibility HELD.
  await report.section('K2 every responsibility HELD: the sensitive-inference exclusion (0255) is still recorded and bars the Reading at once', async () => {
    const u = await granted();
    for (const r of RESPONSIBILITIES) await setMode(u, r, 'HELD');
    const s = await newSession(u);
    const reading = await personReading(u, s);
    const barred = async () => (await one('SELECT cognition_private.reading_barred_v1($1, $2) b', [u, reading])).b;
    assert.equal(await barred(), false, 'fixture: the Reading is not barred before the exclusion');
    const recorded = await server('SELECT * FROM public.server_record_sensitive_inference_exclusions_v1($1, $2::jsonb, $3)',
      [u, JSON.stringify([{ kind: 'READING', id: reading, categories: ['HEALTH'] }]), 'ISR_0258_SYNTHETIC']);
    assert.deepEqual(recorded.map((r) => [r.subject_kind, r.subject_id]), [['READING', reading]], 'recorded under HELD');
    assert.equal(await barred(), true, 'the excluded Reading is barred at once under HELD');
    assert.equal(await count("SELECT count(*) FROM cognition_private.decision_records WHERE user_id = $1 AND outcome = 'HELD_OWED'", [u]), 0, 'nothing of it is owed');
  });
}

// ------------------------------------------------------------------------------------------------------ B-6.5 owed work
async function owedWork(report) {
  await report.section('O1 owed work is held while HELD (never lost) and offered after the return to ACTIVE, settled by its processing', async () => {
    const u = await granted();
    const s = await newSession(u);
    await setMode(u, 'INTERPRETATION', 'HELD');
    const [t1, t2] = await units(u, s, ['USER', 'USER']);
    assert.deepEqual(await owed(u), [['EVIDENCE_OWED', t1.turn], ['EVIDENCE_OWED', t2.turn]], 'held, oldest first');
    await setMode(u, 'INTERPRETATION', 'ACTIVE', 'OPERATOR_RECOVERY');
    assert.deepEqual(await owed(u), [['EVIDENCE_OWED', t1.turn], ['EVIDENCE_OWED', t2.turn]], 'offered on the return to ACTIVE');
    await settle(u, 'INTERPRETATION', 'EVIDENCE_OWED', t1.turn);
    assert.deepEqual(await owed(u), [['EVIDENCE_OWED', t2.turn]], 'processed once');
  });

  await report.section('O2 a conversation\'s deletion erases its owed work at the command; the other conversation\'s stays; a topic\'s deletion erases none', async () => {
    const u = await granted();
    for (const r of ['INTERPRETATION', 'CONSOLIDATION']) await setMode(u, r, 'HELD');
    const [s1, s2] = [await newSession(u), await newSession(u)];
    const [a1, a2] = await units(u, s1, ['USER', 'USER']);
    const [b1] = await units(u, s2, ['USER']);
    await fail(u, 'READING_FORMATION', a1.id);                         // a failure owed by a unit of s1 (no session on the record)
    await fail(u, 'READING_FORMATION', b1.id);
    await settle(u, 'INTERPRETATION', 'EVIDENCE_OWED', a2.turn);       // a settled record of s1: append-only, kept
    const thread = await topic(u, s2, b1);
    assert.equal(await del(u, 'THREAD', thread), 'DELETED');
    assert.equal(await owedRecords(u), 8, 'a topic\'s deletion erases no owed work (it is discarded when processed: 0241 A1-R3)');
    assert.equal(await del(u, 'SESSION', s1), 'DELETED');
    assert.deepEqual([await owed(u, 'INTERPRETATION'), await owed(u, 'CONSOLIDATION'), await owed(u, 'READING_FORMATION')],
      [[['EVIDENCE_OWED', b1.turn]], [['EVIDENCE_OWED', b1.turn]], [['EVIDENCE_ITEM', b1.id]]], 'only the other conversation\'s owed work stays');
    assert.equal(await count("SELECT count(*) FROM cognition_private.decision_records WHERE user_id = $1 AND outcome = 'APPLIED'", [u]), 1, 'the settled record is kept');
  });

  await report.section('O3 withdrawal (and the 0250 erase-now) erases all the person\'s owed work at the act; another person\'s stays', async () => {
    const [u, v, w] = [await granted(), await granted(), await granted()];
    for (const p of [u, v, w]) {
      await setMode(p, 'INTERPRETATION', 'HELD');
      await units(p, await newSession(p), ['USER', 'USER']);
      await fail(p, 'CONSOLIDATION', randomUUID());
    }
    assert.deepEqual([await owedRecords(u), await owedRecords(v), await owedRecords(w)], [3, 3, 3]);
    assert.equal(await consentAct('server_withdraw_cognitive_consent_v1', u), 'WITHDRAWN');
    const now = (await server('SELECT * FROM public.server_erase_cognitive_understanding_now_v1($1, $2)', [w, randomUUID()]))[0];
    assert.equal(now.outcome, 'ERASED');
    assert.deepEqual([await owedRecords(u), await owedRecords(v), await owedRecords(w)], [0, 3, 0], 'OD-1: no processing that depends on a withdrawn consent continues');
  });

  await report.section('O4 retention: past 90 days owed work stays only while processable; deleted / vanished conversation or an older epoch ages out', async () => {
    const u = await granted();
    const [live, deleted] = [await newSession(u), await newSession(u)];
    assert.equal(await suppress(u, 'SESSION', [deleted]), 'SUPPRESSED');
    const epoch = await headEpoch(u);
    const keep = await oldOwed(u, { session: live, epoch });
    const keepNoSession = await oldOwed(u, { outcome: 'FAILED_OWED' });
    await oldOwed(u, { session: deleted, epoch });
    await oldOwed(u, { session: randomUUID(), epoch });
    await oldOwed(u, { session: live, epoch: epoch - 1 });
    const settledOne = await oldOwed(u, { session: live, epoch });
    await q(`INSERT INTO cognition_private.decision_records (user_id, responsibility, mode, decision_kind, outcome, subject_ids, recorded_at)
             VALUES ($1, 'INTERPRETATION', 'ACTIVE', 'EVIDENCE_OWED', 'APPLIED', ARRAY[$2::uuid], clock_timestamp() - interval '100 days')`, [u, settledOne]);
    await prune();
    assert.deepEqual((await rows('SELECT subject_ids[1] AS s FROM cognition_private.decision_records WHERE user_id = $1 ORDER BY 1', [u])).map((r) => r.s),
      [keep, keepNoSession].sort(), 'only the processable unsettled owed records stay');
  });

  await report.section('O5 the append-only guard admits only the owed erasure: no direct deletion; a non-owed record is still refused', async () => {
    const u = await person();
    const owedId = await oldOwed(u);
    await refusedWith(async () => { await q('BEGIN'); await q('DELETE FROM cognition_private.decision_records WHERE user_id = $1', [u]); }, '55000', 'COGNITION_RECORD_IS_APPEND_ONLY');
    await settle(u, 'INTERPRETATION', 'EVIDENCE_OWED', owedId);
    await refusedWith(async () => {
      await q('BEGIN');
      await q("SELECT set_config('cognition.owed_erasure', txid_current()::text, true)");
      await q("DELETE FROM cognition_private.decision_records WHERE user_id = $1 AND outcome = 'APPLIED'", [u]);
    }, '55000', 'COGNITION_RECORD_IS_APPEND_ONLY');
    assert.equal(await count('SELECT count(*) FROM cognition_private.decision_records WHERE user_id = $1', [u]), 2);
  });
}

// ------------------------------------------------------------------------------------------------------- B-6.6 Replay
async function replay(report) {
  await replayScenario(report, 'X1 the stored analysis of a deleted conversation cannot be written; another person\'s Replay is unaffected', async () => {
    const [A, B] = [await rtHuman(), await rtHuman()];
    const [ra, rb] = [await openedReplay(A), await openedReplay(B)];
    assert.equal(await rtSuppress(A, 'SESSION', [ra.session]), 'SUPPRESSED');
    await rtRefused(() => rebuild(A, ra), 'P0002', 'REPLAY_NOT_AVAILABLE');
    await rtRefused(() => reassess(A, ra), 'P0002', 'REPLAY_NOT_AVAILABLE');
    assert.equal((await reassess(B, rb)).rows.length, 1, 'another person\'s assessment still runs');
    assert.equal((await rebuild(B, rb)).rows.length, 1, 'another person\'s projection still builds');
  });
  await report.section('X2 census: the stored Replay analysis has exactly three writers, reached only by the preview; every moment reader is read-only', async () => {
    const writers = (await rows(`SELECT p.oid::regprocedure::text f FROM pg_proc p WHERE p.prosrc ~*
        '(INSERT INTO|UPDATE|DELETE FROM)\\s+public\\.replay_(analytical_projection_(versions|points)|semantic_cut_assessments)\\M' ORDER BY 1`)).map((r) => r.f);
    assert.deepEqual(writers, ['account_erasure_private.erase_personal_replays_v1(uuid,uuid)',
      'build_replay_analytical_projection_v1(uuid,uuid,integer,uuid,timestamp with time zone)',
      'derive_replay_semantic_cut_safety_v1(uuid,timestamp with time zone)'], 'a new writer of the stored analysis fails here');
    const callers = (await rows(`SELECT p.oid::regprocedure::text f FROM pg_proc p WHERE p.prosrc ~ 'build_replay_analytical_projection_v1|derive_replay_semantic_cut_safety_v1'
        ORDER BY 1`)).map((r) => r.f);
    assert.deepEqual(callers, ['prepare_replay_preview_v1(uuid,uuid,bigint,uuid,uuid,uuid)'], 'reached only through the preview (the opening)');
    const readers = await rows(`SELECT p.oid::regprocedure::text f, p.provolatile v FROM pg_proc p WHERE p.proname LIKE 'read_my_replay_moment_analysis_v%' ORDER BY 1`);
    assert.ok(readers.length >= 4);
    for (const r of readers) assert.equal(r.v, 's', `${r.f} is read-only (STABLE)`);
  });
}

// ----------------------------------------------------------------------------------------------------- negative controls
async function controls(report) {
  await report.section('N1 NEGATIVE CONTROL: the map without CONSOLIDATION - the legacy Memory capture writes under HELD', async () => {
    const u = await granted();
    const s = await newSession(u);
    const [unit] = await units(u, s, ['USER']);
    const x = await execution(u, s, unit.turn);
    await setMode(u, 'CONSOLIDATION', 'HELD');
    await control(async () => {
      await rewrite(MAP, "      THEN 'CONSOLIDATION'", '      THEN NULL');
      await q("SELECT set_config('qandeel.post_response_owner', $1, true)", [`${x}:1`]);
      await q(`INSERT INTO public.memories (id, user_id, scope, type, content, source, confidence, importance, status)
               VALUES (gen_random_uuid(), $1, 'USER', 'PERSONAL_FACT', 'synthetic captured memory', 'USER_STATED', 0.6, 0.5, 'ACTIVE')`, [u]);
      assert.equal(await count("SELECT count(*) FROM public.memories WHERE user_id = $1 AND content = 'synthetic captured memory'", [u]), 1, 'without the mapping the legacy capture writes');
    });
    await stopped(() => captureMemory(x, u));
  });
  await report.section('N2 NEGATIVE CONTROL: the precheck without the stop - HELD answers PROCEED (the provider would be paid)', async () => {
    const u = await granted();
    const [unit] = await units(u, await newSession(u), ['USER']);
    await setMode(u, 'INTERPRETATION', 'HELD');
    await control(async () => {
      await rewrite(PRECHECK, "  IF v_outcome = 'PROCEED' AND p_responsibility IN", '  IF false AND p_responsibility IN');
      assert.equal((await one(`SELECT ${PRECHECK.replace('(uuid,text,uuid[])', '')}($1, 'INTERPRETATION', $2) AS o`, [u, [unit.turn]])).o, 'PROCEED');
    });
    assert.equal(await precheck(u, 'INTERPRETATION', [unit.turn]), 'DISCARD_LEGACY_WRITER_STOPPED');
  });
  await report.section('N3 NEGATIVE CONTROL: the embedding work reader without the stop - the held person\'s Reading is offered', async () => {
    const u = await granted();
    const r = await personReading(u, await newSession(u));
    await newest([r]);
    await setMode(u, (await one('SELECT cognition_private.reply_retrieval_responsibility_v1() AS r')).r, 'HELD');
    await control(async () => {
      await rewrite(WORK, "             AND NOT cognition_private.legacy_writer_stopped_v1(h.user_id, 'public.reading_embeddings')\n", '');
      assert.ok((await rows(`SELECT hypothesis_id FROM ${WORK.replace('(text,integer,integer)', '')}($1, $2, 64)`, [MODEL, DIMS])).some((w) => w.hypothesis_id === r));
    });
    assert.ok(!(await work()).some((w) => w.hypothesis_id === r));
  });
  await report.section('N4 NEGATIVE CONTROL: the settlement without the stop - the subject is CONFIRMED under HELD', async () => {
    const { x, t } = await settleable('HELD');
    await control(async () => {
      await rewrite(SETTLE, "                   AND NOT cognition_private.legacy_writer_stopped_v1(v_q.user_id, 'voice_private.call_attention_events');", '                   ;');
      assert.deepEqual((await rows('SELECT outcome, confirmed, expired FROM public.server_settle_call_attention_v1($1, $2, $3, $4)', [x.u, x.call, t.idx, 'USER']))
        .map((r) => [r.outcome, r.confirmed, r.expired])[0], ['SETTLED', 1, 0], 'without the stop the legacy settlement writes topic knowledge');
    });
    assert.deepEqual(await settleHalf(x, t.idx), ['SETTLED', 0, 1]);
    await endCall(x);
  });
  await report.section('N5 NEGATIVE CONTROL: the revision writer without the PERSON rule - the person\'s correction is owed under HELD', async () => {
    const u = await granted();
    const s = await newSession(u);
    const [unit] = await units(u, s, ['USER']);
    const t = await topic(u, s, unit);
    await setMode(u, 'STEWARDSHIP', 'HELD');
    await control(async () => {
      await rewrite(REVISION, "  IF v_mode = 'HELD' AND v_author <> 'PERSON' THEN", "  IF v_mode = 'HELD' THEN");
      assert.equal((await rows(`SELECT * FROM ${REVISION.replace('(uuid,jsonb)', '')}($1, $2::jsonb)`, [u, JSON.stringify({ revisionId: randomUUID(), kind: 'NAME',
        author: 'PERSON', reasonCode: 'VERIFY_0258', basisRevisionId: null, threadId: t, nameText: 'اسم' })]))[0].outcome, 'HELD_OWED');
    });
    assert.equal((await revise(u, { author: 'PERSON', threadId: t, nameText: 'اسم' })).outcome, 'APPLIED');
  });
  const heldWithOwed = async () => {
    const u = await granted();
    const s = await newSession(u);
    await setMode(u, 'INTERPRETATION', 'HELD');
    await units(u, s, ['USER']);
    assert.equal(await owedRecords(u), 1);
    return { u, s };
  };
  await report.section('N6 NEGATIVE CONTROL: without the deletion trigger the deleted conversation\'s owed work stays', async () => {
    const { u, s } = await heldWithOwed();
    await control(async () => {
      await q('ALTER TABLE cognition_private.suppression_marks DISABLE TRIGGER suppression_marks_erase_owed_work');
      assert.equal(await del(u, 'SESSION', s, a), 'DELETED');
      assert.equal(await owedRecords(u), 1, 'without the trigger the owed work outlives its conversation');
    });
    assert.equal(await del(u, 'SESSION', s), 'DELETED');
    assert.equal(await owedRecords(u), 0);
  });
  await report.section('N7 NEGATIVE CONTROL: without the withdrawal trigger owed work outlives the withdrawal', async () => {
    const { u } = await heldWithOwed();
    await control(async () => {
      await q('ALTER TABLE cognition_private.consent_heads DISABLE TRIGGER consent_heads_erase_owed_work_at_withdrawal');
      assert.equal(await consentAct('server_withdraw_cognitive_consent_v1', u, a), 'WITHDRAWN');
      assert.equal(await owedRecords(u), 1);
    });
    assert.equal(await consentAct('server_withdraw_cognitive_consent_v1', u), 'WITHDRAWN');
    assert.equal(await owedRecords(u), 0);
  });
  await report.section('N8 NEGATIVE CONTROL: the prune without the retention bound - void owed work outlives 90 days', async () => {
    const u = await granted();
    const gone = randomUUID();
    await oldOwed(u, { session: gone, epoch: await headEpoch(u) });
    await control(async () => {
      await rewrite(PRUNE, '       OR cognition_private.owed_work_void_v1(x))', '       OR false)');
      for (let i = 0; i < 40; i += 1) if (Number((await rows('SELECT public.server_prune_cognitive_decisions_v1(1000) AS n'))[0].n) === 0) break;
      assert.equal(await owedRecords(u), 1, 'without the bound the void owed record is kept');
    });
    await prune();
    assert.equal(await owedRecords(u), 0);
  });
  await report.section('N9 NEGATIVE CONTROL: the append-only guard without the admission - the conversation\'s deletion command fails', async () => {
    const { u, s } = await heldWithOwed();
    await q('BEGIN');
    let error = null;
    try {
      await rewrite(GUARD, "    IF OLD.outcome IN ('HELD_OWED', 'FAILED_OWED') THEN RETURN OLD; END IF;\n", '');
      await del(u, 'SESSION', s, a);
    } catch (e) { error = e; } finally { await q('ROLLBACK'); }
    assert.equal(error?.message, 'COGNITION_RECORD_IS_APPEND_ONLY', 'without the admission the erasure (and so the command) is refused');
    assert.equal(await del(u, 'SESSION', s), 'DELETED');
  });
  await replayScenario(report, 'N10 NEGATIVE CONTROL: without the Replay analysis fence the deleted conversation\'s analysis is written', async () => {
    const A = await rtHuman();
    const ra = await openedReplay(A);
    assert.equal(await rtSuppress(A, 'SESSION', [ra.session]), 'SUPPRESSED');
    await rt.q('ALTER TABLE public.replay_analytical_projection_versions DISABLE TRIGGER replay_analytical_projection_versions_isr_fence');
    await rt.q('ALTER TABLE public.replay_semantic_cut_assessments DISABLE TRIGGER replay_semantic_cut_assessments_isr_fence');
    assert.equal((await reassess(A, ra)).rows.length, 1, 'disabled: the assessment of the deleted conversation runs');
    assert.equal((await rebuild(A, ra)).rows.length, 1, 'disabled: its projection is written');
  });
}

// ----------------------------------------------------------------------------------------------------- erasure, cleanup
async function erase(label = 'E1') {
  for (const u of committedUsers.splice(0)) {
    if ((await count('SELECT count(*) FROM public.users WHERE id = $1', [u])) === 0) { await q('DELETE FROM auth.users WHERE id = $1', [u]).catch(() => undefined); continue; }
    const [del0] = await rows(`INSERT INTO personal_data_private.account_deletions (user_id, command_id, status, requested_at, final_at)
        VALUES ($1, gen_random_uuid(), 'SCHEDULED', clock_timestamp() - interval '8 days', clock_timestamp() - interval '1 day') RETURNING id`, [u]);
    const [{ outcome }] = await server('SELECT public.server_erase_account_v1($1) AS outcome', [del0.id]);
    assert.equal(outcome, 'ERASED', `${label}: the account is erased`);
    assert.equal(await count(`SELECT (SELECT count(*) FROM cognition_private.decision_records WHERE user_id = $1)
      + (SELECT count(*) FROM cognition_private.activation_modes WHERE user_id = $1) + (SELECT count(*) FROM cognition_private.evidence_epochs WHERE user_id = $1)
      + (SELECT count(*) FROM cognition_private.consent_heads WHERE user_id = $1) + (SELECT count(*) FROM cognition_private.suppression_marks WHERE user_id = $1)`, [u]), 0,
    `${label}: every cognition row of the account is erased`);
    await replica(async () => {
      await q('DELETE FROM personal_data_private.account_deletions WHERE user_id = $1', [u]);
      await q('DELETE FROM auth.users WHERE id = $1', [u]);
    });
  }
}

runVerifier('0258', async (setStage) => {
  await a.connect(); await b.connect(); await rt.client.connect();
  await q("SET lock_timeout = '20s'"); await q("SET statement_timeout = '180s'");
  await b.query("SET lock_timeout = '20s'");
  await rt.q("SET lock_timeout = '20s'"); await rt.q("SET statement_timeout = '180s'");
  if (await setBasedBar0259Applied(rows)) RESPONSIBILITIES = [...RESPONSIBILITIES, 'RETRIEVAL'];
  const full = createScenarioReport('0258', {
    query: q,
    // Best-effort restore of the owner connection (outside a transaction ROLLBACK only warns; RESET ROLE cannot fail).
    restore: async () => { await q('ROLLBACK'); await q('RESET ROLE'); },
  });
  // VERIFY_0258_ONLY=<regex>: run only the matching scenarios (local diagnosis; CI runs all of them).
  const only = process.env.VERIFY_0258_ONLY ? new RegExp(process.env.VERIFY_0258_ONLY, 'u') : null;
  const report = only ? { ...full, section: (name, body) => (only.test(name) ? full.section(name, async () => {
    try { await body(); } catch (e) { console.error(e); throw e; } }) : undefined) } : full;
  setStage('catalogue'); await catalogue(report);
  setStage('B-6.1 prechecks'); await prechecks(report);
  setStage('B-6.2 map'); await mapping(report);
  setStage('B-6.3 attention'); await attention(report); await closeLiveGate();
  setStage('B-6.4 revisions'); await revisions(report);
  setStage('PO rule: commands under HELD'); await commandsUnderHeld(report);
  setStage('B-6.5 owed work'); await owedWork(report);
  setStage('B-6.6 Replay'); await replay(report);
  setStage('controls'); await controls(report); await closeLiveGate();
  setStage('erasure');
  await report.section('E1 the account erasure removes every row of the persons; the gates are closed again; nothing remains', async () => {
    if (!only) assert.ok(committedUsers.length >= 20, 'the run left committed persons to erase');
    await erase();
    await removeText();
    assert.equal(await count("SELECT count(*) FROM cognition_private.consent_texts WHERE version = $1", [TEXT_VERSION]), 0);
  });
  report.print();
  report.assertAllPassed();
}, async () => {
  try { await q('ROLLBACK').catch(() => undefined); await closeLiveGate().catch(() => undefined); await erase('cleanup'); await removeText(); } finally {
    await a.end().catch(() => undefined); await b.end().catch(() => undefined); await rt.client.end().catch(() => undefined);
  }
});
