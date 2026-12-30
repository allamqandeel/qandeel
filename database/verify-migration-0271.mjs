// Real-PostgreSQL verification for migration 0271 - INTEL-SEMANTIC-REVIEW-01 ARC 1 stage 2 (WP2.2 / WP2.3):
// consolidation work, reconciliation, the live hints, and the closure of 0270's residual.
//
// Every write goes through the commands the server uses; fixtures are synthetic and removed by the governed account
// erasure (E1). Negative controls rewrite the live definition inside a transaction that is rolled back.
//
//   C1  catalogue: seven server-channel definers; three default-deny tables; the registry; the policy row and its bounds
//   F1  0270's residual, deterministically: a mode change ACTIVE -> LEGACY committed between the wrapper's test and the
//       fence (two connections; the commit waits on the person's lock) - the interpreted commit is refused, nothing lands
//   F2  ... and ACTIVE -> SHADOW through the thread-knowledge wrapper: DISCARDED, no name written
//   F3  a marked write of a LEGACY / SHADOW person is refused; ACTIVE written; HELD is still 0252's stop; unmarked unchanged
//   W1  enqueue: NOT_ACTIVE (LEGACY) / ENQUEUED / MERGED (signals united) / HELD_OWED (a record, no row) /
//       SKIPPED_NOT_PERMITTED / DISCARDED_SUPPRESSED / NOT_FOUND; a malformed request and a caller's RECONCILIATION refused
//   W2  claim -> settle: the claimed row's shape; NOT_HOLDER; RETRY undoes the attempt; FAILED keeps it; the bound is
//       terminal (FAILED_OWED and its record); DONE writes the outcome record; a lapsed lease is claimed again
//   W3  the claim discards what may not run now: a pause, LEGACY; HELD is owed
//   W4  the backstop: a topic at the configured bound is enqueued once; not again after DONE; the policy is an operator act
//   W6  a closed EPISODE offered again: one row and one piece of work (MERGED while open, ALREADY_CONSOLIDATED in any
//       settled state, also after DONE); a grown episode is new work; the EPISODE read path; HELD owes it once
//   W5  the scope reader: topic (name, gist, head), units with their current attribution, others; the bar; NULL when the
//       worker is not the holder or analysis is paused
//   R1  RECONCILIATION ACTIVE: the live reading keeps running; agreement is CONFIRMED and makes no item; a disagreement is
//       EXPIRED and opens exactly one item and one work row; the stops no longer report RECONCILIATION
//   R2  SHADOW: the settlement as LEGACY plus one RECONCILIATION_SHADOW record (AGREE / DIFFER); HELD expires, no item
//   R3  LEGACY and HELD: the edited settlement writes exactly what the pre-edit definition writes (same input, one transaction)
//   R4  the decision: the scope a judge reads; DURABLE_STANDS (NO_CHANGE); LIVE_ADOPTED with a revision (APPLIED);
//       NOT_HOLDER; decided once; instants monotonic; Replay digests have no mismatch
//   R5  a stale decision is refused and nothing is overwritten; revisions are all-or-none
//   R6  a pause between detection and decision: DISCARDED, nothing written; deletion and withdrawal remove item and work
//   H1  live hints: the subjects open within THAT turn's half, never a later one, not one an earlier settlement closed;
//       silent for LEGACY / HELD / a pause; a deleted topic's reference is withheld
//   N1..N7 NEGATIVE CONTROLS (each protection removed in a rolled-back transaction, the leak observed)
//   E1  the account erasure removes every work row, item and cognition row of the persons
import './before-one-path.mjs'; // 0304 (declared): a person as they stood before the one path began with the agreement
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import process from 'node:process';
import pg from 'pg';
import { createScenarioReport } from './verifier-scenarios.mjs';
import { runVerifier } from './public-runtime-verifier-support.mjs';
import { grantableVoiceConsent } from './andeel-voice-0188-anchor.mjs';

const URL_ = process.env.DATABASE_URL;
const a = new pg.Client({ connectionString: URL_ }); // the owner: fixtures, operator acts
const b = new pg.Client({ connectionString: URL_ }); // the person's commands; the writer that waits in F1 / F2
const c = new pg.Client({ connectionString: URL_ }); // the operator's mode change held open in F1 / F2
const q = (sql, v = []) => a.query(sql, v);
const rows = async (sql, v = []) => (await a.query(sql, v)).rows;
const one = async (sql, v = []) => (await rows(sql, v))[0];
const count = async (sql, v = []) => Number((await one(`SELECT (${sql}) AS n`, v)).n);
const committedUsers = [];
const TEXT_VERSION = 'COGNITIVE_ANALYSIS_V9271';
let textInstalled = false;
const FENCE = 'cognition_private.knowledge_write_fence_v1()';
const STOPPED = 'cognition_private.legacy_writer_stopped_v1(uuid,text)';
const SETTLE = 'voice_private.settle_call_attention_half_v1(uuid,integer,text)';
const DECIDE = 'public.server_decide_reconciliation_v1(uuid,uuid,uuid,jsonb)';
const HINTS = 'public.server_read_call_attention_hints_v1(uuid,uuid,integer,text)';
const OWED = 'cognition_private.erase_owed_work_v1(uuid,uuid)';
const CLAIM = 'public.server_claim_consolidation_work_v1(uuid)';
const PUBLIC_NEW = ['server_enqueue_consolidation_v1', 'server_consolidation_backstop_v1', 'server_claim_consolidation_work_v1',
  'server_read_consolidation_scope_v1', 'server_settle_consolidation_work_v1', 'server_decide_reconciliation_v1', 'server_read_call_attention_hints_v1'];
const TABLES = ['cognition_private.consolidation_policy', 'cognition_private.consolidation_work', 'cognition_private.reconciliation_items'];

// ------------------------------------------------------------------------------------------------------------ helpers
async function server(sql, v = [], client = a) {
  await client.query('SET ROLE service_role');
  try { return (await client.query(sql, v)).rows; } finally { await client.query('RESET ROLE').catch(() => undefined); }
}
async function asPerson(u, sql, v = []) {
  await q('SET ROLE authenticated');
  await q("SELECT set_config('request.jwt.claims', $1, false)", [JSON.stringify({ sub: u, role: 'authenticated' })]);
  try { return await rows(sql, v); } finally {
    await q('RESET ROLE').catch(() => undefined);
    await q("SELECT set_config('request.jwt.claims', '', false)").catch(() => undefined);
  }
}
async function replica(work) {
  await q('BEGIN');
  await q("SET LOCAL session_replication_role = 'replica'");
  try { await work(); await q('COMMIT'); } catch (e) { await q('ROLLBACK'); throw e; }
}
/** The fence's refusal with `detail`; nothing the work began is kept. */
async function refused(work, detail) {
  let error = null;
  try { await work(); } catch (e) { error = e; }
  await q('ROLLBACK').catch(() => undefined);
  await q('RESET ROLE').catch(() => undefined);
  assert.deepEqual([error?.code, error?.message, error?.detail], ['PT409', 'COGNITION_KNOWLEDGE_DISCARDED', detail],
    `refused with the fence's identity (${detail}); got ${error?.code} ${error?.message} ${error?.detail}`);
}
const invalid = (work) => assert.rejects(work, (e) => e.code === '22023');
/** In-place disablement for a negative control: the live definition rewritten inside the caller's transaction. */
async function rewrite(fn, from, to) {
  const body = (await one('SELECT pg_get_functiondef($1::regprocedure) d', [fn])).d;
  assert.equal(body.split(from).length - 1, 1, `${fn}: the control's edit matches once`);
  const weakened = body.replace(from, () => to);
  assert.notEqual(weakened, body, `${fn}: the control's edit changed the definition`);
  await q(weakened);
}
/** A negative control: `work` inside a transaction that is always rolled back. */
async function control(work) {
  await q('BEGIN');
  try { await work(); } finally { await q('ROLLBACK').catch(() => undefined); await q('RESET ROLE').catch(() => undefined); }
}
const setMarker = () => q("SELECT set_config('qandeel.cognition_writer', 'INTERPRETATION', true)");
/** Whether `on`'s backend is waiting for a lock (polled from the owner's connection). */
async function lockWaiter(on) {
  const pid = (await on.query('SELECT pg_backend_pid() p')).rows[0].p;
  return async () => {
    for (let i = 0; i < 80; i += 1) {
      await new Promise((r) => setTimeout(r, 100));
      if ((await one("SELECT wait_event_type IN ('Lock', 'Timeout') w FROM pg_stat_activity WHERE pid = $1", [pid]))?.w === true) return true;
    }
    return false;
  };
}

// ----------------------------------------------------------------------------------------------------------- fixtures
async function person() {
  const id = randomUUID();
  await q('INSERT INTO auth.users(id) VALUES ($1)', [id]);
  committedUsers.push(id);
  return id;
}
const command = (fn, u, extra = []) => b.query(`SELECT * FROM public.${fn}($1, $2${extra.map((_, i) => `, $${i + 3}`).join('')})`, [u, randomUUID(), ...extra]);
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
const setMode = (u, responsibility, mode, client = a) =>
  client.query('SELECT * FROM cognition_private.operator_set_activation_mode_v1($1, $2, $3, $4)', [u, responsibility, mode, 'VERIFY_0271']);
/** A person who granted; `modes` e.g. { CONSOLIDATION: 'ACTIVE' }. */
async function granted(modes = {}) {
  await installText();
  const u = await person();
  assert.equal((await command('server_grant_cognitive_consent_v1', u, [TEXT_VERSION])).rows[0].outcome, 'GRANTED');
  for (const [r, m] of Object.entries(modes)) await setMode(u, r, m);
  return u;
}
const pause = async (u) => assert.equal((await command('server_pause_cognitive_analysis_v1', u)).rows[0].outcome, 'PAUSED');
const del = async (u, kind, id) => (await b.query('SELECT outcome FROM public.server_delete_my_cognitive_subject_v1($1, $2, $3, $4)', [u, randomUUID(), kind, id])).rows[0].outcome;
async function newSession(u) {
  const id = randomUUID();
  await q("INSERT INTO public.conversation_sessions (id, user_id, status, channel) VALUES ($1, $2, 'ACTIVE', 'TEXT')", [id, u]);
  return id;
}
/** Committed units, one turn each, numbered on from the session's clock. */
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
/** A topic established at `unit` with its focus binding (written around the triggers: an earlier understanding). */
async function topic(u, s, unit) {
  const [id, focus, handle] = [randomUUID(), randomUUID(), randomUUID()];
  await replica(async () => {
    await q(`INSERT INTO public.conversation_emerging_focuses (id, user_id, session_id, grounding_handle_id, started_cu_id, started_sp, started_event_sequence)
             VALUES ($1, $2, $3, $4, $5, $6, 1)`, [focus, u, s, handle, unit.id, unit.sp]);
    await q(`INSERT INTO public.conversation_threads (id, user_id, grounding_emerging_focus_id, established_session_id, established_cu_id, established_sp,
               established_event_sequence, establishment_path) VALUES ($1, $2, $3, $4, $5, $6, 2, 'TE-01')`, [id, u, focus, s, unit.id, unit.sp]);
    await q(`INSERT INTO public.conversation_thread_focus_bindings (emerging_focus_id, binding_id, thread_id, user_id, session_id, bound_cu_id, bound_sp,
               same_sp_event_sequence, binding_kind) VALUES ($1, gen_random_uuid(), $2, $3, $4, $5, $6, 2, 'ESTABLISHMENT')`, [focus, id, u, s, unit.id, unit.sp]);
  });
  return id;
}
/** The unit attributed to the topic by an earlier interpretation (its unit result; written around the triggers). */
async function attributed(u, unit, thread) {
  const focus = (await one('SELECT grounding_emerging_focus_id f FROM public.conversation_threads WHERE id = $1', [thread])).f;
  await replica(() => q(`INSERT INTO public.conversation_thread_semantic_unit_results (cu_id, commit_batch_id, user_id, session_id, session_position, outcome,
      emerging_focus_id, thread_id, candidate_thread_ids, thread_layer_event_sequence)
    VALUES ($1, gen_random_uuid(), $2, $3, $4, 'ATTEND_EXISTING', $5, $6, '{}', NULL)`, [unit.id, u, unit.s, unit.sp, focus, thread]));
}
/** The present writer of an INTERPRETATION table itself (triggers on): an emerging focus at `unit`. */
async function presentFocus(u, s, unit) {
  const handle = randomUUID();
  await replica(() => q(`INSERT INTO public.conversation_reference_handles (id, user_id, session_id, first_cu_id, first_sp, first_event_sequence)
           VALUES ($1, $2, $3, $4, $5, 1)`, [handle, u, s, unit.id, unit.sp]));
  return () => q(`INSERT INTO public.conversation_emerging_focuses (id, user_id, session_id, grounding_handle_id, started_cu_id, started_sp,
    started_event_sequence) VALUES (gen_random_uuid(), $1, $2, $3, $4, $5, 1)`, [u, s, handle, unit.id, unit.sp]);
}
const focusesOf = (u) => count('SELECT count(*) FROM public.conversation_emerging_focuses WHERE user_id = $1', [u]);

// --------------------------------------------------------------- the written exchange through the text path's commands
const ROUTE = ['FAST', 'RUNTIME_ROUTING_V2_FAST_DEFAULT'];
async function exchange(u, s) {
  const userTurn = randomUUID();
  const assistantTurn = randomUUID();
  await asPerson(u, 'SELECT * FROM create_user_conversation_turn($1, $2, $3, $4)', [userTurn, s, 'fixture: a written message', null]);
  await server('SELECT * FROM claim_conversation_turn($1, $2, $3, $4, $5)', [s, u, userTurn, ...ROUTE]);
  await server('SELECT * FROM finalize_conversation_turn_v2($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)',
    [s, u, userTurn, assistantTurn, 'fixture: a reply', 'ALLOW', randomUUID(), null, null, null]);
  return { u, s, userTurn, assistantTurn, content: 'fixture: a written message', reply: 'fixture: a reply' };
}
const PROVENANCE = ['cu-anchor-mapper-v1', 'stage-1.2-cu-commitment-v1', 'OPENAI', 'gpt-5-mini', 'cu-segmentation-anchored-v1'];
const FOCUS_PROVENANCE = ['conversational-focus-evaluator-v1', 'stage-1.2-1.3-reference-attention-v1', 'OPENAI', 'gpt-5-mini', 'focus-resolution-anchored-v2', 1];
const THREAD_PROVENANCE = ['thread-establishment-evaluator-v1', 'stage-1.3-thread-establishment-v1', 'OPENAI', 'gpt-5-mini', 'thread-establishment-evidence-path-v1', 1];
const CONTINUITY_PROVENANCE = ['thread-continuity-evaluator-v1', 'stage-1.3-thread-lifecycle-v1', 'OPENAI', 'gpt-5-mini', 'thread-continuity-identity-v1', 1, 'thread-lifecycle-reducer-v1'];
const INTERPRETED_SQL = (() => {
  const jsonb = new Set([6, 7, 8, 9, 10, 13, 14, 15, 16, 17]);
  return `SELECT * FROM public.server_commit_interpreted_exchange_v1(${Array.from({ length: 44 }, (_, i) => (jsonb.has(i + 1) ? `$${i + 1}::jsonb` : `$${i + 1}`)).join(',')})`;
})();
function payload(content, unitId) {
  return {
    units: [{ unit_id: unitId, span_start: 0, span_end: Array.from(content).length }],
    bundles: [{ unit_id: unitId, functions: ['INFORM_REPORT'], sequence_position: 'UNMARKED', target_cu_id: null, references: [],
      claim_attributions: [], attention: { kind: 'NO_INDEPENDENT_FOCUS', reason: 'INCIDENTAL_OR_SUBORDINATE',
        emerging_focus_id: null, creates_focus: false, grounding_reference_index: null } }],
    threads: [{ unit_id: unitId, decision: 'NO_ESTABLISHMENT', no_establishment_reason: 'NO_INDEPENDENT_FOCUS', emerging_focus_id: null, path: null,
      thread_id: null, home_anchor_id: null, thread_established_event_id: null, evidence: [], explicit_selection_grounding: null, origin_state: 'NONE', origin_thread_ids: [] }],
    lifecycles: [{ unit_id: unitId, outcome: 'NO_THREAD_ACTION', emerging_focus_id: null, thread_id: null, binding_kind: null, focus_binding_id: null,
      identity_evidence: [], prior_identity_evidence: [], candidate_thread_ids: [], lifecycle_transitions: [] }],
    live: [{ unit_id: unitId, effective_kind: 'NONE', effective_ref: null, transition: false, reason_code: null, transition_event_id: null }],
  };
}
/** The interpreted commit (0270) of one exchange, on `client`. */
async function interpreted(e, client = a) {
  const u = payload(e.content, randomUUID());
  const r = payload(e.reply, randomUUID());
  const clock = await one('SELECT (SELECT nullif(current_sp, 0) FROM public.session_semantic_clocks WHERE session_id = $1) AS sp', [e.s]);
  const world = await one('SELECT COALESCE((SELECT current_version FROM public.conversation_world_thread_identity_clocks WHERE user_id = $1), 0)::text AS v', [e.u]);
  return (await server(INTERPRETED_SQL, [null, e.s, e.u, e.userTurn, randomUUID(), JSON.stringify(u.units), JSON.stringify(u.bundles), JSON.stringify(u.threads),
    JSON.stringify(u.lifecycles), JSON.stringify(u.live), e.assistantTurn, randomUUID(), JSON.stringify(r.units), JSON.stringify(r.bundles),
    JSON.stringify(r.threads), JSON.stringify(r.lifecycles), JSON.stringify(r.live), ...PROVENANCE, ...FOCUS_PROVENANCE, ...THREAD_PROVENANCE,
    ...CONTINUITY_PROVENANCE, 'live-focus-reducer-v1', clock.sp, world.v], client))[0];
}
const leftBy = (e) => one(`SELECT (SELECT count(*)::int FROM public.conversation_units u WHERE u.source_turn_id IN ($1, $2)) AS units,
    (SELECT count(*)::int FROM public.conversation_unit_focus_semantics f JOIN public.conversation_units u ON u.id = f.cu_id
      WHERE u.source_turn_id IN ($1, $2)) AS interpretations`, [e.userTurn, e.assistantTurn]);
const KNOWLEDGE = 'SELECT public.server_record_interpreted_thread_knowledge_v1($1, $2, $3, $4::jsonb, $5, $6, $7) AS o';
const nameOf = async (thread) => (await one('SELECT (SELECT name_text FROM public.conversation_thread_semantic_names WHERE thread_id = $1) AS n', [thread])).n;

// ----------------------------------------------------------------------------------------- evidence items and revisions
const ref = (unit, owner = 'STATED') => ({ cuId: unit.id, owner });
async function evidence(u, responsibility, references, subjectId) {
  const it = { itemId: randomUUID(), responsibility, itemClass: 'KNOWLEDGE', itemKind: 'TOPIC_GIST', promptVersion: 'verify-0271-v1', references, subjectId };
  const [r] = await server('SELECT outcome, reason_code, item_id FROM public.server_record_evidence_item_v1($1, $2::jsonb)', [u, JSON.stringify(it)]);
  assert.deepEqual([r.outcome, r.item_id], ['APPLIED', it.itemId], `the evidence item is applied (${r.reason_code})`);
  return it.itemId;
}
const revisionOf = (author, fields) => ({ revisionId: randomUUID(), author, reasonCode: 'VERIFY_0271', promptVersion: 'verify-0271-v1', basisRevisionId: null, ...fields });
async function revise(u, author, fields) {
  const full = revisionOf(author, fields);
  const [r] = await server('SELECT outcome, reason_code, revision_id FROM public.server_record_understanding_revision_v1($1, $2::jsonb)', [u, JSON.stringify(full)]);
  assert.deepEqual([r.outcome, r.revision_id], ['APPLIED', full.revisionId], `the revision is applied (${r.reason_code})`);
  return full.revisionId;
}
const revisionsOf = (u) => count('SELECT count(*) FROM cognition_private.understanding_revisions WHERE user_id = $1', [u]);
const recordsOf = async (u, kind) => (await rows(`SELECT responsibility, mode, outcome, reason_code FROM cognition_private.decision_records
    WHERE user_id = $1 AND decision_kind = $2 ORDER BY recorded_at, id`, [u, kind])).map((r) => [r.responsibility, r.mode, r.outcome, r.reason_code]);

// ---------------------------------------------------------------------------------------------- consolidation work
const enqueue = async (u, work) => {
  const [r] = await server('SELECT outcome, work_id FROM public.server_enqueue_consolidation_v1($1, $2::jsonb)', [u, JSON.stringify(work)]);
  return [r.outcome, r.work_id];
};
const topicWork = (thread, s, extra = {}) => ({ scopeKind: 'TOPIC', scopeId: thread, sessionId: s, trigger: 'SIGNAL', signals: ['STATED_FACT'], ...extra });
const workOf = (id) => one('SELECT state, attempts, signals, trigger, scope_kind, cognitive_outcome, claim_token FROM cognition_private.consolidation_work WHERE id = $1', [id]);
const openWork = (u) => count("SELECT count(*) FROM cognition_private.consolidation_work WHERE user_id = $1 AND state IN ('PENDING', 'CLAIMED')", [u]);
const workRows = (u) => count('SELECT count(*) FROM cognition_private.consolidation_work WHERE user_id = $1', [u]);
const itemRows = (u) => count('SELECT count(*) FROM cognition_private.reconciliation_items WHERE user_id = $1', [u]);
/** The queue is global and oldest-first: what earlier scenarios left open is put aside (fixture hygiene, owner). */
const putAside = () => q(`UPDATE cognition_private.consolidation_work SET state = 'DISCARDED', claim_token = NULL, lease_until = NULL, settled_at = clock_timestamp()
    WHERE state IN ('PENDING', 'CLAIMED')`);
async function claim(token = randomUUID()) {
  const r = await server('SELECT * FROM public.server_claim_consolidation_work_v1($1)', [token]);
  return r.length ? { token, ...r[0] } : null;
}
const settle = async (u, id, token, outcome, cognitive = null) =>
  (await server('SELECT public.server_settle_consolidation_work_v1($1, $2, $3, $4, $5) AS o', [u, id, token, outcome, cognitive]))[0].o;
const scope = async (u, id, token) => (await server('SELECT public.server_read_consolidation_scope_v1($1, $2, $3) AS s', [u, id, token]))[0].s;
const decideItem = async (u, itemId, token, decision) => {
  const [r] = await server('SELECT outcome, reason_code FROM public.server_decide_reconciliation_v1($1, $2, $3, $4::jsonb)', [u, itemId, token, JSON.stringify(decision)]);
  return [r.outcome, r.reason_code];
};
const policy = (units_, attempts, lease) => q('SELECT cognition_private.operator_set_consolidation_policy_v1($1, $2, $3)', [units_, attempts, lease]);

// ------------------------------------------------------------------------- the live call (verify-migration-0258.mjs's path)
const LIVE = 'PERSONAL_LIVE_CALL';
let liveGateOpened = false;
async function openLiveGate() {
  if (liveGateOpened) return;
  await q("SELECT * FROM voice_private.set_voice_launch_capability_v1($1, 'ENABLED', 'SATISFIED', 'verify-0271', 'real-PostgreSQL proof')", [LIVE]);
  liveGateOpened = true;
}
async function closeLiveGate() {
  if (!liveGateOpened) return;
  await q("SELECT * FROM voice_private.set_voice_launch_capability_v1($1, 'DISABLED', 'UNSATISFIED', 'verify-0271', 'closed again after the proof')", [LIVE]);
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
/** One spoken turn of `ms` on the call clock. */
async function spokenTurn(x, ms = 1000) {
  await audio(x, 'USER', x.end.USER + ms);
  const r = await srv1('SELECT * FROM public.server_commit_live_call_turn_v1($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)',
    [x.u, x.call, x.epoch, randomUUID(), randomUUID(), 'SPEECH', 'fixture: spoken words', 'HIGH', x.end.USER - ms, x.end.USER, [], randomUUID(), randomUUID()]);
  assert.equal(r.outcome, 'COMMITTED');
  assert.equal((await srv1('SELECT * FROM public.server_store_call_turn_safety_v1($1, $2, $3, $4)', [x.u, x.call, r.call_turn_index, 'ALLOW'])).outcome, 'STORED');
  return { idx: r.call_turn_index, turn: r.turn_id, from: x.end.USER - ms, to: x.end.USER };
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
  return { id: unit, sp, s, turn };
}
const attend = (x, from, to, events) => server(`SELECT outcome FROM public.server_record_call_attention_evaluation_v1($1, $2, 1, 'USER', $3, $4, $5, $6, $7, 300, 1200, 900, 60, $8::jsonb)`,
  [x.u, x.call, from, to, 'DEVELOPMENTS', to + 50, to + 400, JSON.stringify(events)]).then((r) => r[0].outcome);
const setEvent = (key, anchor, evidence_, threadRef) => ({ op: 'SET', subjectKey: key, label: `subject ${key}`, kind: 'TOPIC', confidence: 'HIGH', threadRef, anchorClockMs: anchor, evidenceClockMs: evidence_ });
const settleHalf = (x, idx) => server('SELECT outcome, confirmed, expired FROM public.server_settle_call_attention_v1($1, $2, $3, $4)', [x.u, x.call, idx, 'USER'])
  .then((r) => [r[0].outcome, r[0].confirmed, r[0].expired]);
const complete = (x, idx) => q("UPDATE voice_private.call_analysis_queue SET queue_state = 'COMPLETE', settled_at = clock_timestamp() WHERE call_id = $1 AND call_turn_index = $2 AND half = 'USER'", [x.call, idx]);
/**
 * A call with one spoken turn whose unit established a topic, the live subject set, the mode, the half ready to settle.
 * agree: the live subject names the turn's own topic; otherwise it names ANOTHER topic of the person (a disagreement).
 */
async function settleable(mode, agree) {
  const x = await activeCall();
  const [earlier] = await units(x.u, x.s, ['USER']);
  const other = await topic(x.u, x.s, earlier);
  const t = await spokenTurn(x);
  const unit = await unitOn(x.u, x.s, t.turn);
  const thread = await topic(x.u, x.s, unit);
  assert.equal(await attend(x, 0, t.to, [setEvent('topic', t.from, t.to, agree ? thread : other)]), 'RECORDED', 'the subject is set while the writer runs');
  if (mode) await setMode(x.u, 'RECONCILIATION', mode);
  await complete(x, t.idx);
  return { x, t, unit, thread, other };
}
const itemsOf = (u) => rows(`SELECT id, state, reason_code, track, call_turn_index, turn_id, subject_key, live_thread_ref, durable_thread_ids, revision_ids,
    detected_at, decided_at FROM cognition_private.reconciliation_items WHERE user_id = $1 ORDER BY detected_at, id`, [u]);
const hints = async (x, idx) => (await server('SELECT label, thread_ref FROM public.server_read_call_attention_hints_v1($1, $2, $3, $4)', [x.u, x.call, idx, 'USER']))
  .map((r) => [r.label, r.thread_ref]);
/** What a settlement wrote for the call (everything but the instants and the transaction id). */
const settlementFacts = async (x) => ({
  events: await rows(`SELECT event_seq::text, track, op, subject_key, label, kind, confidence, thread_ref, anchor_clock_ms::text, evidence_clock_ms::text,
      settles_event_seq::text, call_turn_index FROM voice_private.call_attention_events WHERE call_id = $1 ORDER BY event_seq`, [x.call]),
  settlements: await rows(`SELECT track, call_turn_index, half_state, window_start_ms::text, window_end_ms::text, settled_through_clock_ms::text, confirmed, expired
      FROM voice_private.call_attention_settlements WHERE call_id = $1 ORDER BY track, call_turn_index`, [x.call]),
  records: await count('SELECT count(*) FROM cognition_private.decision_records WHERE user_id = $1', [x.u]),
  items: await itemRows(x.u),
  work: await workRows(x.u),
});

// ---------------------------------------------------------------------------------------------------------- scenarios
async function catalogue(report) {
  await report.section('C1 catalogue: seven server-channel definers; three default-deny tables; the registry; the policy row', async () => {
    const fns = await rows(`SELECT p.proname, p.prosecdef, p.proconfig::text AS cfg, pg_get_userbyid(p.proowner) AS owner,
        has_function_privilege('service_role', p.oid, 'EXECUTE') AS srv, has_function_privilege('anon', p.oid, 'EXECUTE') AS anon,
        has_function_privilege('authenticated', p.oid, 'EXECUTE') AS auth FROM pg_proc p
       WHERE p.pronamespace = 'public'::regnamespace AND p.proname = ANY($1::text[]) ORDER BY p.proname`, [PUBLIC_NEW]);
    assert.deepEqual(fns.map((f) => f.proname), [...PUBLIC_NEW].sort());
    for (const f of fns) assert.deepEqual([f.prosecdef, f.cfg, f.owner, f.srv, f.anon, f.auth], [true, '{"search_path=\\"\\""}', 'postgres', true, false, false], f.proname);
    for (const t of TABLES) {
      const r = await one(`SELECT c.relrowsecurity AS rls, has_table_privilege('service_role', c.oid, 'SELECT') AS srv,
          has_table_privilege('authenticated', c.oid, 'SELECT') AS auth, has_table_privilege('anon', c.oid, 'SELECT') AS anon FROM pg_class c WHERE c.oid = $1::regclass`, [t]);
      assert.deepEqual([r.rls, r.srv, r.auth, r.anon], [true, false, false, false], `${t} is default-deny`);
    }
    assert.deepEqual((await rows(`SELECT relation, coverage FROM account_erasure_private.coverage_registry
        WHERE relation = ANY($1::text[]) ORDER BY relation`, [TABLES])).map((r) => [r.relation, r.coverage]),
    [['cognition_private.consolidation_work', 'ACCOUNT_CASCADE'], ['cognition_private.reconciliation_items', 'ACCOUNT_CASCADE']]);
    assert.deepEqual(await one('SELECT policy_key, backstop_units, max_attempts, lease_seconds FROM cognition_private.consolidation_policy'),
      { policy_key: 'CONSOLIDATION_V1', backstop_units: 12, max_attempts: 3, lease_seconds: 120 });
    await assert.rejects(() => server('SELECT cognition_private.operator_set_consolidation_policy_v1(2, 1, 10)'), (e) => e.code === '42501', 'no application role tunes the policy');
    await assert.rejects(() => policy(1, null, null), (e) => e.code === '23514', 'a bound of one unit is not a bound');
    await assert.rejects(() => policy(null, 4, null), (e) => e.code === '23514', 'three attempts remain the bound');
    // 0252's stop, as a truth table of the catalogue function: RECONCILIATION under HELD only; INTERPRETATION under both.
    const u = await granted();
    const stopped = async (rel) => (await one('SELECT cognition_private.legacy_writer_stopped_v1($1, $2) AS s', [u, rel])).s;
    const stops = async () => (await server('SELECT responsibility FROM public.server_legacy_writer_stops_v1($1)', [u])).map((r) => r.responsibility);
    const seen = [];
    for (const mode of ['SHADOW', 'ACTIVE', 'HELD']) {
      for (const r of ['RECONCILIATION', 'INTERPRETATION']) await setMode(u, r, mode);
      seen.push([mode, await stopped('voice_private.call_attention_events'), await stopped('public.conversation_emerging_focuses'), await stops()]);
    }
    assert.deepEqual(seen, [['SHADOW', false, false, []], ['ACTIVE', false, true, ['INTERPRETATION']], ['HELD', true, true, ['INTERPRETATION', 'RECONCILIATION']]]);
  });
}

async function residual(report) {
  await report.section('F1 a mode change ACTIVE -> LEGACY between the wrapper\'s test and the fence: the interpreted commit is refused', async () => {
    const u = await granted({ INTERPRETATION: 'ACTIVE' });
    const s = await newSession(u);
    const e = await exchange(u, s);
    // The operator's change is made and NOT yet committed: it holds the person's lock exclusively; ACTIVE is still what a
    // reader sees. The wrapper's own test therefore passes, and its first fenced write waits for the lock.
    await c.query('BEGIN');
    await setMode(u, 'INTERPRETATION', 'LEGACY', c);
    const waiting = await lockWaiter(b);
    const pending = interpreted(e, b).then((r) => ({ r }), (error) => ({ error }));
    assert.equal(await waiting(), true, 'the commit passed its ACTIVE test and waits for the person\'s lock');
    await c.query('COMMIT');
    const { error } = await pending;
    assert.deepEqual([error?.code, error?.message, error?.detail], ['PT409', 'COGNITION_KNOWLEDGE_DISCARDED', 'DISCARD_INTERPRETATION_NOT_ACTIVE']);
    assert.deepEqual(await leftBy(e), { units: 0, interpretations: 0 }, 'nothing of the interpretation-authored commit landed as a present-writer write');
    assert.equal((await one("SELECT coalesce(current_setting('qandeel.cognition_writer', true), '') AS m")).m, '');
  });
  await report.section('F2 ... ACTIVE -> SHADOW through the thread-knowledge wrapper: DISCARDED, no name written', async () => {
    const u = await granted({ INTERPRETATION: 'ACTIVE' });
    const s = await newSession(u);
    const [unit] = await units(u, s, ['USER']);
    const t = await topic(u, s, unit);
    await c.query('BEGIN');
    await setMode(u, 'INTERPRETATION', 'SHADOW', c);
    const waiting = await lockWaiter(b);
    const pending = server(KNOWLEDGE, [u, t, 'اسم اصطناعي', '[]', 'verify-0271-v1', s, unit.sp], b).then((r) => ({ o: r[0].o }), (error) => ({ error }));
    assert.equal(await waiting(), true, 'the wrapper passed its ACTIVE test and waits for the person\'s lock');
    await c.query('COMMIT');
    assert.deepEqual(await pending, { o: 'DISCARDED' });
    assert.equal(await nameOf(t), null, 'no name was written as the present writer\'s');
    // The same wrapper, the mode ACTIVE at the fence: recorded.
    await setMode(u, 'INTERPRETATION', 'ACTIVE');
    assert.equal((await server(KNOWLEDGE, [u, t, 'اسم اصطناعي', '[]', 'verify-0271-v1', s, unit.sp]))[0].o, 'RECORDED');
  });
  await report.section('F3 a marked write: refused for LEGACY and SHADOW, written for ACTIVE, 0252\'s stop for HELD; unmarked unchanged', async () => {
    const u = await granted();
    const s = await newSession(u);
    const [unit] = await units(u, s, ['USER']);
    // each written focus needs its own handle: a fresh writer after every write that lands
    let write = await presentFocus(u, s, unit);
    const marked = async () => { await q('BEGIN'); await setMarker(); await write(); await q('COMMIT'); };
    await write();
    write = await presentFocus(u, s, unit);
    assert.equal(await focusesOf(u), 1, 'LEGACY, unmarked: the present writer writes as before');
    await refused(marked, 'DISCARD_INTERPRETATION_NOT_ACTIVE');
    await setMode(u, 'INTERPRETATION', 'SHADOW');
    await refused(marked, 'DISCARD_INTERPRETATION_NOT_ACTIVE');
    await write();
    write = await presentFocus(u, s, unit);
    assert.equal(await focusesOf(u), 2, 'SHADOW, unmarked: the present writer still writes');
    await setMode(u, 'INTERPRETATION', 'ACTIVE');
    await marked();
    write = await presentFocus(u, s, unit);
    assert.equal(await focusesOf(u), 3, 'ACTIVE: the marked writer writes');
    await refused(write, 'DISCARD_LEGACY_WRITER_STOPPED');
    await setMode(u, 'INTERPRETATION', 'HELD');
    await refused(marked, 'DISCARD_LEGACY_WRITER_STOPPED');
    // A pause is still the fence's own refusal, before either rule.
    await setMode(u, 'INTERPRETATION', 'LEGACY');
    await pause(u);
    const [later] = await units(u, s, ['USER']);
    const writeLater = await presentFocus(u, s, later);
    await refused(async () => { await q('BEGIN'); await setMarker(); await writeLater(); await q('COMMIT'); }, 'DISCARD_NOT_PERMITTED');
  });
}

async function work(report) {
  await report.section('W1 enqueue: NOT_ACTIVE / ENQUEUED / MERGED / HELD_OWED / SKIPPED_NOT_PERMITTED / DISCARDED_SUPPRESSED / NOT_FOUND', async () => {
    const u = await granted();
    const s = await newSession(u);
    const [cu, cu2] = await units(u, s, ['USER', 'USER']);
    const t = await topic(u, s, cu);
    const gone = await topic(u, s, cu2);
    assert.deepEqual(await enqueue(u, topicWork(t, s)), ['NOT_ACTIVE', null], 'LEGACY: nothing');
    assert.equal(await workRows(u), 0);
    assert.equal(await count('SELECT count(*) FROM cognition_private.decision_records WHERE user_id = $1', [u]), 0, 'LEGACY: no record');
    await setMode(u, 'CONSOLIDATION', 'SHADOW');
    const [o1, id] = await enqueue(u, topicWork(t, s));
    assert.equal(o1, 'ENQUEUED');
    assert.deepEqual(await enqueue(u, topicWork(t, s, { trigger: 'OWED', signals: ['TOPIC_MOVED', 'SUBJECT_CLEAR', 'STATED_FACT'] })), ['MERGED', id]);
    const w = await workOf(id);
    assert.deepEqual([w.state, w.attempts, w.trigger, w.signals], ['PENDING', 0, 'SIGNAL', ['SUBJECT_CLEAR', 'STATED_FACT', 'TOPIC_MOVED']], 'one open row; the signals united');
    assert.equal(await openWork(u), 1);
    // an ITEM (a turn) and an EPISODE (its bounds are the caller's)
    assert.equal((await enqueue(u, { scopeKind: 'ITEM', scopeId: cu.turn, sessionId: s, trigger: 'OWED', signals: [] }))[0], 'ENQUEUED');
    assert.equal((await enqueue(u, { scopeKind: 'EPISODE', scopeId: randomUUID(), sessionId: s, trigger: 'EPISODE_BOUNDARY', signals: [], firstTurnId: cu.turn, lastTurnId: cu2.turn }))[0], 'ENQUEUED');
    assert.deepEqual(await enqueue(u, topicWork(randomUUID(), s)), ['NOT_FOUND', null]);
    assert.deepEqual(await enqueue(u, { scopeKind: 'ITEM', scopeId: randomUUID(), sessionId: s, trigger: 'OWED', signals: [] }), ['NOT_FOUND', null]);
    for (const bad of [{ ...topicWork(t, s), scopeKind: 'RECONCILIATION' }, { ...topicWork(t, s), trigger: 'DISAGREEMENT' }, { ...topicWork(t, s), signals: ['GUESS'] },
      { ...topicWork(t, s), label: 'x' }, { scopeKind: 'TOPIC', trigger: 'SIGNAL' }, { scopeKind: 'EPISODE', scopeId: randomUUID(), sessionId: s, trigger: 'SIGNAL' }]) {
      await invalid(() => enqueue(u, bad));
    }
    assert.equal(await del(u, 'THREAD', gone), 'DELETED');
    assert.deepEqual(await enqueue(u, topicWork(gone, s)), ['DISCARDED_SUPPRESSED', null], 'a deleted topic is never consolidated');
    await setMode(u, 'CONSOLIDATION', 'HELD');
    const other = await newSession(u);
    const [cu3] = await units(u, other, ['USER']);
    const t3 = await topic(u, other, cu3);
    assert.deepEqual(await enqueue(u, topicWork(t3, other)), ['HELD_OWED', null]);
    assert.deepEqual(await recordsOf(u, 'CONSOLIDATION_OWED'), [['CONSOLIDATION', 'HELD', 'HELD_OWED', 'RESPONSIBILITY_HELD']], 'owed, content-free; no row');
    assert.equal(await count("SELECT count(*) FROM cognition_private.consolidation_work WHERE user_id = $1 AND scope_id = $2", [u, t3]), 0);
    await setMode(u, 'CONSOLIDATION', 'ACTIVE');
    await pause(u);
    assert.deepEqual(await enqueue(u, topicWork(t3, other)), ['SKIPPED_NOT_PERMITTED', null], 'a pause: nothing is queued for analysis');
  });

  await report.section('W2 claim -> settle: the shape; NOT_HOLDER; RETRY undoes the attempt; FAILED keeps it; the bound; DONE; a lapsed lease', async () => {
    await putAside();
    assert.equal(await claim(), null, 'an empty queue answers no row');
    const u = await granted({ CONSOLIDATION: 'ACTIVE' });
    const s = await newSession(u);
    const [cu, cu2] = await units(u, s, ['USER', 'USER']);
    const t = await topic(u, s, cu);
    const [, id] = await enqueue(u, topicWork(t, s, { signals: ['STATED_FACT', 'TIME_ANCHORED'] }));
    const first = await claim();
    const epoch = (await one('SELECT epoch::text AS e FROM cognition_private.consent_heads WHERE user_id = $1', [u])).e;
    assert.deepEqual({ ...first, token: null }, { token: null, work_id: id, user_id: u, session_id: s, scope_kind: 'TOPIC', scope_id: t, trigger: 'SIGNAL',
      signals: ['STATED_FACT', 'TIME_ANCHORED'], attempts: 1, consent_epoch: epoch, mode: 'ACTIVE' }, 'exactly the row the worker reads');
    assert.equal(await claim(), null, 'a claimed row is not claimed twice');
    assert.equal(await settle(u, id, randomUUID(), 'DONE', 'KNOWLEDGE_CHANGED'), 'NOT_HOLDER');
    assert.equal(await scope(u, id, randomUUID()), null, 'another worker reads nothing');
    assert.equal(await settle(u, id, first.token, 'RETRY'), 'RETRY');
    assert.deepEqual([(await workOf(id)).state, (await workOf(id)).attempts], ['PENDING', 0], 'no permit / no capacity is not an attempt');
    const again = await claim();
    assert.equal(again.attempts, 1);
    assert.equal(await settle(u, id, again.token, 'FAILED', 'FAILED_OWED'), 'FAILED');
    assert.deepEqual([(await workOf(id)).state, (await workOf(id)).attempts], ['PENDING', 1], 'a failure keeps its count');
    // a lapsed lease: the row is claimed again and the lapsed attempt counted
    const lapsed = await claim();
    await q("UPDATE cognition_private.consolidation_work SET lease_until = clock_timestamp() - interval '1 second' WHERE id = $1", [id]);
    const third = await claim();
    assert.deepEqual([third.work_id, third.attempts], [id, 3]);
    assert.equal(await settle(u, id, lapsed.token, 'DONE', 'KNOWLEDGE_CHANGED'), 'NOT_HOLDER', 'the lapsed holder no longer holds it');
    assert.equal(await settle(u, id, third.token, 'FAILED', 'FAILED_OWED'), 'FAILED_OWED', 'the third failure is terminal');
    assert.deepEqual([(await workOf(id)).state, (await workOf(id)).cognitive_outcome], ['FAILED_OWED', 'FAILED_OWED']);
    assert.deepEqual(await recordsOf(u, 'CONSOLIDATION_OUTCOME'), [['CONSOLIDATION', 'ACTIVE', 'FAILED_OWED', 'FAILED_OWED']]);
    assert.equal(await claim(), null, 'never an endless loop');
    // DONE: an ITEM's outcome is the analysed turn's own ANALYSIS_OUTCOME (what 0270's unsettled analysis counts)
    const [, item] = await enqueue(u, { scopeKind: 'ITEM', scopeId: cu2.turn, sessionId: s, trigger: 'OWED', signals: [] });
    const held = await claim();
    assert.equal(held.work_id, item);
    assert.equal(await settle(u, item, held.token, 'DONE', 'UNDERSTOOD_NOTHING_NEW'), 'DONE');
    assert.deepEqual([(await workOf(item)).state, (await workOf(item)).cognitive_outcome, (await workOf(item)).claim_token], ['DONE', 'UNDERSTOOD_NOTHING_NEW', null]);
    assert.deepEqual(await recordsOf(u, 'ANALYSIS_OUTCOME'), [['CONSOLIDATION', 'ACTIVE', 'NO_CHANGE', 'UNDERSTOOD_NOTHING_NEW']]);
    assert.equal(await count(`SELECT count(*) FROM cognition_private.decision_records WHERE user_id = $1 AND decision_kind = 'ANALYSIS_OUTCOME' AND subject_ids = ARRAY[$2::uuid]`, [u, cu2.turn]), 1);
    assert.equal(await settle(u, item, held.token, 'DONE', 'UNDERSTOOD_NOTHING_NEW'), 'NOT_HOLDER', 'settled once');
    await invalid(() => settle(u, item, held.token, 'DONE', null));
    await invalid(() => settle(u, item, held.token, 'GUESSED', null));
    // a row already at the bound when it is claimed (three lapsed leases) is terminal at the claim
    const [, worn] = await enqueue(u, topicWork(t, s));
    await q('UPDATE cognition_private.consolidation_work SET attempts = 3 WHERE id = $1', [worn]);
    assert.equal(await claim(), null);
    assert.equal((await workOf(worn)).state, 'FAILED_OWED');
  });

  await report.section('W3 the claim discards what may not run now: a pause, LEGACY; HELD is owed', async () => {
    await putAside();
    const make = async () => {
      const u = await granted({ CONSOLIDATION: 'ACTIVE' });
      const s = await newSession(u);
      const [cu] = await units(u, s, ['USER']);
      const t = await topic(u, s, cu);
      const [o, id] = await enqueue(u, topicWork(t, s));
      assert.equal(o, 'ENQUEUED');
      return { u, id };
    };
    const paused = await make();
    await pause(paused.u);
    const legacy = await make();
    await setMode(legacy.u, 'CONSOLIDATION', 'LEGACY');
    const heldP = await make();
    await setMode(heldP.u, 'CONSOLIDATION', 'HELD');
    const runs = await make();
    const got = await claim();
    assert.equal(got.work_id, runs.id, 'the claim passes over what may not run and returns the first that may');
    for (const x of [paused, legacy, heldP]) assert.equal((await workOf(x.id)).state, 'DISCARDED');
    assert.deepEqual(await recordsOf(heldP.u, 'CONSOLIDATION_OWED'), [['CONSOLIDATION', 'HELD', 'HELD_OWED', 'RESPONSIBILITY_HELD']], 'HELD: what was queued is owed');
    assert.equal(await count('SELECT count(*) FROM cognition_private.decision_records WHERE user_id = ANY($1::uuid[])', [[paused.u, legacy.u]]), 0);
    assert.equal(await settle(runs.u, runs.id, got.token, 'DISCARDED'), 'DISCARDED');
  });

  await report.section('W4 the backstop: a topic at the configured bound is enqueued once; not again after DONE', async () => {
    await putAside();
    const u = await granted();
    const s = await newSession(u);
    const [cu, cu2, cu3, lone] = await units(u, s, ['USER', 'USER', 'ASSISTANT', 'USER']);
    const t = await topic(u, s, cu);
    const small = await topic(u, s, lone);
    for (const x of [cu, cu2, cu3]) await attributed(u, x, t);
    await attributed(u, lone, small);
    const backstop = async () => Number((await server('SELECT public.server_consolidation_backstop_v1($1, $2) AS n', [u, s]))[0].n);
    await policy(2, null, null);
    try {
      assert.equal(await backstop(), 0, 'LEGACY: nothing');
      await setMode(u, 'CONSOLIDATION', 'ACTIVE');
      assert.equal(await backstop(), 1, 'the topic with two units of the person; not the one with one');
      const w = await one("SELECT id, trigger, scope_id, session_id FROM cognition_private.consolidation_work WHERE user_id = $1 AND state = 'PENDING'", [u]);
      assert.deepEqual([w.trigger, w.scope_id, w.session_id], ['BACKSTOP', t, s]);
      assert.equal(await backstop(), 0, 'an open row is not duplicated');
      const got = await claim();
      assert.equal(await settle(u, got.work_id, got.token, 'DONE', 'KNOWLEDGE_CHANGED'), 'DONE');
      assert.equal(await backstop(), 0, 'counted from the last DONE consolidation');
      await policy(12, null, null);
      await q("UPDATE cognition_private.consolidation_work SET state = 'DISCARDED' WHERE id = $1", [got.work_id]);
      assert.equal(await backstop(), 0, 'the default bound is not reached by two units');
    } finally { await policy(12, 3, 120); }
  });

  await report.section('W5 the scope reader: topic, units with their current attribution, others; the bar; NULL when not permitted', async () => {
    await putAside();
    const u = await granted({ CONSOLIDATION: 'ACTIVE', INTERPRETATION: 'ACTIVE' });
    const s = await newSession(u);
    const [cu, cu2, reply, hidden, cuB, cuC] = await units(u, s, ['USER', 'USER', 'ASSISTANT', 'USER', 'USER', 'USER']);
    const t = await topic(u, s, cu);
    const tb = await topic(u, s, cuB);
    const tc = await topic(u, s, cuC);
    for (const x of [cu, cu2, reply, hidden]) await attributed(u, x, t);
    const named = await revise(u, 'INTERPRETATION', { kind: 'NAME', threadId: t, nameText: 'اسم الموضوع', evidenceItemId: await evidence(u, 'INTERPRETATION', [ref(cu)], t) });
    const gistItem = await evidence(u, 'INTERPRETATION', [ref(cu), ref(cu2)], t);
    assert.equal((await server('SELECT public.server_record_evidence_statement_v1($1, $2, $3) AS o', [u, gistItem, 'خلاصة اصطناعية']))[0].o, 'RECORDED');
    const head = await revise(u, 'INTERPRETATION', { kind: 'GIST', threadId: t, basisRevisionId: named, evidenceItemId: gistItem });
    assert.equal((await command('server_suppress_cognitive_subjects_v1', u, ['UNIT', [hidden.id]])).rows[0].outcome, 'SUPPRESSED');
    assert.equal(await del(u, 'THREAD', tc), 'DELETED');
    const [, id] = await enqueue(u, topicWork(t, s));
    const got = await claim();
    assert.equal(got.work_id, id);
    const read = await scope(u, id, got.token);
    assert.deepEqual(read.topic, { threadId: t, name: 'اسم الموضوع', gist: 'خلاصة اصطناعية', headRevisionId: head });
    assert.deepEqual(read.units.map((x) => [x.cuId, x.speaker, x.text, x.sessionId, x.threadId, x.sp]),
      [[cu.id, 'USER', 'x', s, t, cu.sp], [cu2.id, 'USER', 'x', s, t, cu2.sp], [reply.id, 'ASSISTANT', 'x', s, t, reply.sp]], 'the deleted unit is not handed to a judge');
    assert.deepEqual(read.others, [{ threadId: tb, name: null, gist: null, headRevisionId: null }], 'the other current topic; never the deleted one');
    assert.deepEqual(read.related, []);
    assert.ok(!JSON.stringify(read).includes(tc) && !JSON.stringify(read).includes(hidden.id));
    // an ITEM: the turn's units
    assert.equal(await settle(u, id, got.token, 'DONE', 'UNDERSTOOD_NOTHING_NEW'), 'DONE');
    const [, itemId] = await enqueue(u, { scopeKind: 'ITEM', scopeId: cu2.turn, sessionId: s, trigger: 'OWED', signals: [] });
    const g2 = await claim();
    const r2 = await scope(u, itemId, g2.token);
    assert.deepEqual([r2.topic, r2.units.map((x) => x.cuId), r2.others.map((o) => o.threadId).sort()], [null, [cu2.id], [t, tb].sort()]);
    await pause(u);
    assert.equal(await scope(u, itemId, g2.token), null, 'a pause: nothing leaves');
  });

  await report.section('W6 a closed episode offered again is one piece of work, also after DONE; a grown one is new work; the EPISODE scope', async () => {
    await putAside();
    const u = await granted({ CONSOLIDATION: 'ACTIVE' });
    const s = await newSession(u);
    const [before, c1, c2, hidden, c3, c4] = await units(u, s, ['USER', 'USER', 'ASSISTANT', 'USER', 'USER', 'USER']);
    const t = await topic(u, s, c1);
    const gone = await topic(u, s, c3);
    await attributed(u, c1, t);
    await attributed(u, c3, gone);
    assert.equal((await command('server_suppress_cognitive_subjects_v1', u, ['UNIT', [hidden.id]])).rows[0].outcome, 'SUPPRESSED');
    assert.equal(await del(u, 'THREAD', gone), 'DELETED');
    const episode = (last, first = c1) => ({ scopeKind: 'EPISODE', scopeId: first.turn, sessionId: s, trigger: 'EPISODE_BOUNDARY', signals: [], firstTurnId: first.turn, lastTurnId: last.turn });
    const bounds = async (id) => { const r = await one('SELECT first_turn_id, last_turn_id, state FROM cognition_private.consolidation_work WHERE id = $1', [id]); return [r.first_turn_id, r.last_turn_id, r.state]; };
    const [o1, id] = await enqueue(u, episode(c3));
    assert.equal(o1, 'ENQUEUED');
    assert.deepEqual(await enqueue(u, episode(c3)), ['MERGED', id], 'offered again while open: the same row');
    const got = await claim();
    assert.deepEqual([got.work_id, got.scope_kind, got.scope_id, got.trigger], [id, 'EPISODE', c1.turn, 'EPISODE_BOUNDARY']);
    assert.deepEqual(await enqueue(u, episode(c3)), ['MERGED', id], 'offered again while claimed: the same row');
    // the EPISODE read path: the units of the turns from the first to the last, with their current attribution; nothing barred
    const read = await scope(u, id, got.token);
    assert.deepEqual([read.scopeKind, read.topic, read.related], ['EPISODE', null, []]);
    assert.deepEqual(read.units.map((x) => [x.cuId, x.speaker, x.sessionId, x.threadId]),
      [[c1.id, 'USER', s, t], [c2.id, 'ASSISTANT', s, null], [c3.id, 'USER', s, null]],
      'not the unit before, not the one after, not the suppressed one; a deleted topic is never an attribution');
    assert.deepEqual(read.others.map((x) => x.threadId), [t]);
    for (const hiddenId of [hidden.id, before.id, c4.id, gone]) assert.ok(!JSON.stringify(read).includes(hiddenId));
    assert.equal(await settle(u, id, got.token, 'DONE', 'KNOWLEDGE_CHANGED'), 'DONE');
    for (let i = 0; i < 2; i += 1) assert.deepEqual(await enqueue(u, episode(c3)), ['ALREADY_CONSOLIDATED', id], 'offered again after DONE: nothing is written');
    assert.deepEqual([await workRows(u), (await recordsOf(u, 'CONSOLIDATION_OUTCOME')).length], [1, 1], 'one row, one piece of work');
    // the episode grew: new work
    const [o2, grown] = await enqueue(u, episode(c4));
    assert.deepEqual([o2, grown !== id, await workRows(u)], ['ENQUEUED', true, 2]);
    assert.deepEqual(await enqueue(u, episode(c4)), ['MERGED', grown]);
    assert.deepEqual(await enqueue(u, episode(c3)), ['ALREADY_CONSOLIDATED', id], 'the earlier bounds stay consolidated');
    // it grows again before a worker took it: the open row takes the new bounds; once claimed it is left to its holder
    const [c5, c6] = await units(u, s, ['USER', 'USER']);
    assert.deepEqual(await enqueue(u, episode(c5)), ['MERGED', grown]);
    assert.deepEqual(await bounds(grown), [c1.turn, c5.turn, 'PENDING']);
    const g2 = await claim();
    assert.equal(g2.work_id, grown);
    assert.deepEqual(await enqueue(u, episode(c6)), ['MERGED', grown]);
    assert.deepEqual(await bounds(grown), [c1.turn, c5.turn, 'CLAIMED'], 'a claimed row keeps the bounds its holder read');
    assert.equal(await settle(u, grown, g2.token, 'DISCARDED'), 'DISCARDED');
    assert.deepEqual(await enqueue(u, episode(c5)), ['ALREADY_CONSOLIDATED', grown], 'any state: the same closed episode is not enqueued twice');
    assert.equal((await enqueue(u, episode(c6)))[0], 'ENQUEUED', 'the next offer of the grown episode is new work');
    assert.equal(await workRows(u), 3);
    // HELD: an episode offered again is owed once
    await setMode(u, 'CONSOLIDATION', 'HELD');
    for (let i = 0; i < 2; i += 1) assert.deepEqual(await enqueue(u, episode(c6, c5)), ['HELD_OWED', null]);
    assert.deepEqual(await recordsOf(u, 'CONSOLIDATION_OWED'), [['CONSOLIDATION', 'HELD', 'HELD_OWED', 'RESPONSIBILITY_HELD']]);
  });
}

async function reconciliation(report) {
  await report.section('R1 ACTIVE: the live reading runs; agreement is CONFIRMED, no item; a disagreement opens one item and one work row', async () => {
    await putAside();
    const agree = await settleable('ACTIVE', true);
    assert.deepEqual(await settleHalf(agree.x, agree.t.idx), ['SETTLED', 1, 0], 'agreement is confirmed deterministically, as under LEGACY');
    assert.deepEqual([await itemRows(agree.x.u), await workRows(agree.x.u)], [0, 0], 'agreement makes no item and no work');
    // the live reading itself is not stopped under ACTIVE
    const t2 = await spokenTurn(agree.x, 4000);
    assert.equal(await attend(agree.x, t2.to - 500, t2.to, [setEvent('later', t2.to - 500, t2.to, null)]), 'RECORDED', 'ACTIVE: the live writer still runs');
    await endCall(agree.x);

    const d = await settleable('ACTIVE', false);
    assert.deepEqual(await settleHalf(d.x, d.t.idx), ['SETTLED', 0, 1], 'the provisional subject is closed, as before');
    const [it, ...rest] = await itemsOf(d.x.u);
    assert.equal(rest.length, 0, 'exactly one item');
    assert.deepEqual([it.state, it.track, it.call_turn_index, it.turn_id, it.subject_key, it.live_thread_ref, it.durable_thread_ids, it.decided_at],
      ['OPEN', 'USER', d.t.idx, d.t.turn, 'topic', d.other, [d.thread], null]);
    const w = await one('SELECT scope_kind, scope_id, trigger, state, session_id, mode_at_enqueue FROM cognition_private.consolidation_work WHERE user_id = $1', [d.x.u]);
    assert.deepEqual(w, { scope_kind: 'RECONCILIATION', scope_id: it.id, trigger: 'DISAGREEMENT', state: 'PENDING', session_id: d.x.s, mode_at_enqueue: 'ACTIVE' });
    assert.equal(await workRows(d.x.u), 1, 'exactly one work row');
    assert.deepEqual(await settleHalf(d.x, d.t.idx), ['ALREADY_SETTLED', 0, 0], 'settled once: no second item');
    assert.equal(await itemRows(d.x.u), 1);
    assert.ok(!JSON.stringify(await rows('SELECT * FROM cognition_private.reconciliation_items WHERE user_id = $1', [d.x.u])).includes('subject topic'), 'no label is copied');
    await endCall(d.x);

    // a half that is not COMPLETE is not reconciled
    const ab = await settleable('ACTIVE', false);
    await q("UPDATE voice_private.call_analysis_queue SET queue_state = 'ABANDONED_INTEGRITY' WHERE call_id = $1 AND call_turn_index = $2 AND half = 'USER'", [ab.x.call, ab.t.idx]);
    assert.deepEqual(await settleHalf(ab.x, ab.t.idx), ['SETTLED', 0, 1]);
    assert.equal(await itemRows(ab.x.u), 0, 'nothing durable to reconcile with');
    await endCall(ab.x);
  });

  await report.section('R2 SHADOW: as LEGACY plus one RECONCILIATION_SHADOW record; HELD expires and makes no item', async () => {
    for (const [agree, expected, reason] of [[true, ['SETTLED', 1, 0], 'AGREE'], [false, ['SETTLED', 0, 1], 'DIFFER']]) {
      const { x, t } = await settleable('SHADOW', agree);
      assert.deepEqual(await settleHalf(x, t.idx), expected);
      assert.deepEqual(await recordsOf(x.u, 'RECONCILIATION_SHADOW'), [['RECONCILIATION', 'SHADOW', 'SHADOW_ONLY', reason]]);
      assert.deepEqual([await itemRows(x.u), await workRows(x.u)], [0, 0], 'SHADOW writes no item');
      await endCall(x);
    }
    for (const agree of [true, false]) {
      const { x, t } = await settleable('HELD', agree);
      assert.deepEqual(await settleHalf(x, t.idx), ['SETTLED', 0, 1], 'HELD: expired, as 0258');
      assert.deepEqual([await itemRows(x.u), await workRows(x.u), await count('SELECT count(*) FROM cognition_private.decision_records WHERE user_id = $1 AND decision_kind LIKE $2', [x.u, 'RECONCILIATION%'])], [0, 0, 0]);
      await endCall(x);
    }
  });

  // RE-ANCHORED by 0325 (R3 WP1, QAN-BL-INTEL-55): the comparison names the turn the subject's words belong to (v_own; v_q unless they arrived late).
  await report.section('R3 LEGACY and HELD: the edited settlement writes exactly what the pre-edit definition writes', async () => {
    const ADDED = `      -- ISR-01 (0271, WP2.3): a person whose RECONCILIATION is SHADOW or ACTIVE has the closed subject compared with the
      -- durable reading (nothing for anyone else: the function returns on the person's one mode row).
      PERFORM cognition_private.reconcile_settled_subject_v1(v_own, v_open, v_confirm);
`;
    for (const [mode, agree] of [[null, true], [null, false], ['HELD', true]]) {
      const { x, t } = await settleable(mode, agree);
      const live = (await one('SELECT pg_get_functiondef($1::regprocedure) d', [SETTLE])).d;
      assert.equal(live.split(ADDED).length - 1, 1, '0271 added exactly these lines');
      const before = live.replace(ADDED, () => '').replace('voice_private.settle_call_attention_half_v1(', () => 'voice_private.settle_call_attention_half_pre0271_v1(');
      assert.ok(!before.includes('reconcile_settled_subject_v1') && !before.includes('ISR-01 (0271'), 'the scratch copy is the pre-edit body');
      const run = async (fn) => {
        await q('SAVEPOINT s');
        const answer = await one(`SELECT outcome, confirmed, expired FROM voice_private.${fn}($1, $2, 'USER')`, [x.call, t.idx]);
        const facts = await settlementFacts(x);
        await q('ROLLBACK TO SAVEPOINT s');
        return { answer, facts };
      };
      await q('BEGIN');
      try {
        await q(before);
        const edited = await run('settle_call_attention_half_v1');
        const original = await run('settle_call_attention_half_pre0271_v1');
        assert.deepEqual(edited, original, `${mode ?? 'LEGACY'} ${agree ? 'agreeing' : 'differing'}: identical answer, events, settlement, records`);
        assert.deepEqual([edited.answer.outcome, edited.facts.items, edited.facts.work], ['SETTLED', 0, 0]);
        assert.equal(edited.facts.events.some((e) => e.op === (agree && !mode ? 'CONFIRMED' : 'EXPIRED')), true, 'the subject was closed in both');
      } finally { await q('ROLLBACK'); }
      await endCall(x);
    }
  });

  await report.section('R4 the decision: the scope; DURABLE_STANDS; LIVE_ADOPTED with a revision; NOT_HOLDER; decided once; monotonic', async () => {
    await putAside();
    // DURABLE_STANDS
    const d = await settleable('ACTIVE', false);
    await settleHalf(d.x, d.t.idx);
    const [it] = await itemsOf(d.x.u);
    const got = await claim();
    assert.deepEqual([got.scope_kind, got.scope_id, got.trigger, got.mode, got.user_id], ['RECONCILIATION', it.id, 'DISAGREEMENT', 'ACTIVE', d.x.u]);
    const read = await scope(d.x.u, got.work_id, got.token);
    assert.deepEqual(read.item, { itemId: it.id, sessionId: d.x.s, callId: d.x.call, track: 'USER', callTurnIndex: d.t.idx, turnId: d.t.turn, state: 'OPEN', durableThreadIds: [d.thread] });
    assert.deepEqual(read.live, { label: 'subject topic', kind: 'TOPIC', confidence: 'HIGH', threadRef: d.other, anchorClockMs: d.t.from, evidenceClockMs: d.t.to });
    assert.deepEqual([read.units.map((x) => [x.cuId, x.speaker]), read.others.map((o) => o.threadId).sort()], [[[d.unit.id, 'USER']], [d.thread, d.other].sort()]);
    assert.deepEqual(await decideItem(d.x.u, it.id, randomUUID(), { verdict: 'DURABLE_STANDS', reasonCode: 'DURABLE_CLEARER' }), ['NOT_HOLDER', null]);
    for (const bad of [{ verdict: 'GUESS', reasonCode: 'AAA' }, { verdict: 'DURABLE_STANDS' }, { verdict: 'LIVE_ADOPTED', reasonCode: 'AAA', revisions: [] },
      { verdict: 'DURABLE_STANDS', reasonCode: 'AAA', revisions: [revisionOf('RECONCILIATION', { kind: 'NAME', threadId: d.thread, nameText: 'x' })] },
      { verdict: 'LIVE_ADOPTED', reasonCode: 'AAA', revisions: [revisionOf('STEWARDSHIP', { kind: 'NAME', threadId: d.thread, nameText: 'x' })] }]) {
      await invalid(() => decideItem(d.x.u, it.id, got.token, bad));
    }
    const revisionsBefore = await revisionsOf(d.x.u);
    assert.deepEqual(await decideItem(d.x.u, it.id, got.token, { verdict: 'DURABLE_STANDS', reasonCode: 'DURABLE_CLEARER', revisions: [] }), ['NO_CHANGE', 'DURABLE_STANDS']);
    const [after] = await itemsOf(d.x.u);
    assert.deepEqual([after.state, after.reason_code, after.revision_ids], ['DURABLE_STANDS', 'DURABLE_CLEARER', []]);
    assert.ok(after.decided_at >= after.detected_at, 'the instants are monotonic');
    assert.equal(await revisionsOf(d.x.u), revisionsBefore, 'DURABLE_STANDS writes no revision');
    assert.deepEqual(await recordsOf(d.x.u, 'RECONCILIATION'), [['RECONCILIATION', 'ACTIVE', 'NO_CHANGE', 'DURABLE_STANDS']]);
    assert.deepEqual(await decideItem(d.x.u, it.id, got.token, { verdict: 'STILL_OPEN', reasonCode: 'UNSURE' }), ['NO_CHANGE', 'ALREADY_DECIDED'], 'decided once');
    assert.equal(await settle(d.x.u, got.work_id, got.token, 'DONE', 'UNDERSTOOD_NOTHING_NEW'), 'DONE');
    assert.deepEqual(await recordsOf(d.x.u, 'CONSOLIDATION_OUTCOME'), [['RECONCILIATION', 'ACTIVE', 'NO_CHANGE', 'UNDERSTOOD_NOTHING_NEW']]);
    await endCall(d.x);

    // LIVE_ADOPTED: the unit is re-attributed to the topic the live reading named
    const l = await settleable('ACTIVE', false);
    await settleHalf(l.x, l.t.idx);
    const [li] = await itemsOf(l.x.u);
    const lg = await claim();
    const ev = await evidence(l.x.u, 'RECONCILIATION', [ref(l.unit)], l.other);
    const rev = revisionOf('RECONCILIATION', { kind: 'REATTRIBUTION', threadId: l.other, subjectCuId: l.unit.id, evidenceItemId: ev });
    assert.deepEqual(await decideItem(l.x.u, li.id, lg.token, { verdict: 'LIVE_ADOPTED', reasonCode: 'LIVE_CLEARER', revisions: [rev] }), ['APPLIED', 'LIVE_ADOPTED']);
    const [la] = await itemsOf(l.x.u);
    assert.deepEqual([la.state, la.reason_code, la.revision_ids], ['LIVE_ADOPTED', 'LIVE_CLEARER', [rev.revisionId]]);
    const written = await one('SELECT author, revision_kind, thread_id, subject_cu_id, committed_at FROM cognition_private.understanding_revisions WHERE id = $1', [rev.revisionId]);
    assert.deepEqual([written.author, written.revision_kind, written.thread_id, written.subject_cu_id], ['RECONCILIATION', 'REATTRIBUTION', l.other, l.unit.id]);
    assert.ok(written.committed_at >= la.detected_at && la.decided_at >= la.detected_at, 'detected, then revised, then decided');
    assert.deepEqual(await recordsOf(l.x.u, 'RECONCILIATION'), [['RECONCILIATION', 'ACTIVE', 'APPLIED', 'LIVE_ADOPTED']]);
    assert.equal(await settle(l.x.u, lg.work_id, lg.token, 'DONE', 'KNOWLEDGE_CHANGED'), 'DONE');
    const digest = await one('SELECT point_mismatches::int AS p, projection_mismatches::int AS m FROM cognition_private.replay_digest_equality_v1($1)', [l.x.u]);
    assert.deepEqual(digest, { p: 0, m: 0 }, 'no Replay digest of the person mismatches after the reconciliation');
    await endCall(l.x);
  });

  await report.section('R5 a stale decision is refused and nothing is overwritten; revisions are all-or-none', async () => {
    await putAside();
    const d = await settleable('ACTIVE', false);
    await settleHalf(d.x, d.t.idx);
    const [it] = await itemsOf(d.x.u);
    const got = await claim();
    // After the detection the unit is re-attributed by a NEWER assertion (here: the durable side itself).
    const ev = await evidence(d.x.u, 'RECONCILIATION', [ref(d.unit)], d.thread);
    const newer = await revise(d.x.u, 'RECONCILIATION', { kind: 'REATTRIBUTION', threadId: d.thread, subjectCuId: d.unit.id, evidenceItemId: ev });
    const before = await revisionsOf(d.x.u);
    const stale = revisionOf('RECONCILIATION', { kind: 'REATTRIBUTION', threadId: d.other, subjectCuId: d.unit.id, evidenceItemId: ev });
    assert.deepEqual(await decideItem(d.x.u, it.id, got.token, { verdict: 'LIVE_ADOPTED', reasonCode: 'LIVE_CLEARER', revisions: [stale] }), ['STALE', 'STALE']);
    assert.equal(await revisionsOf(d.x.u), before, 'the newer assertion is not overwritten');
    assert.equal(await count('SELECT count(*) FROM cognition_private.understanding_revisions WHERE id = $1', [newer]), 1);
    const [after] = await itemsOf(d.x.u);
    assert.deepEqual([after.state, after.reason_code, after.revision_ids], ['STILL_OPEN', 'STALE', []]);
    assert.deepEqual(await recordsOf(d.x.u, 'RECONCILIATION'), [['RECONCILIATION', 'ACTIVE', 'NO_CHANGE', 'STALE']]);
    // all-or-none: a good NAME revision and one the ledger refuses - neither is written; the item stays open
    const good = revisionOf('RECONCILIATION', { kind: 'NAME', threadId: d.thread, nameText: 'اسم جديد', evidenceItemId: ev,
      basisRevisionId: (await one('SELECT cognition_private.revision_head_v1($1) AS h', [d.thread])).h });
    const bad = revisionOf('RECONCILIATION', { kind: 'NAME', threadId: randomUUID(), nameText: 'اسم', evidenceItemId: ev });
    const [o, reason] = await decideItem(d.x.u, it.id, got.token, { verdict: 'BOTH_REFINED', reasonCode: 'BOTH_PARTIAL', revisions: [good, bad] });
    assert.equal(o, 'STILL_OPEN', `refused as a whole (${reason})`);
    assert.equal(await revisionsOf(d.x.u), before, 'the first revision went with the refused one');
    assert.equal((await itemsOf(d.x.u))[0].state, 'STILL_OPEN');
    // and the same item can then be decided on fresh ground
    assert.deepEqual(await decideItem(d.x.u, it.id, got.token, { verdict: 'BOTH_REFINED', reasonCode: 'BOTH_PARTIAL', revisions: [good] }), ['APPLIED', 'BOTH_REFINED']);
    assert.equal(await revisionsOf(d.x.u), before + 1);
    await endCall(d.x);
  });

  await report.section('R6 a pause before the decision: DISCARDED, nothing written; deletion and withdrawal remove item and work', async () => {
    await putAside();
    const p = await settleable('ACTIVE', false);
    await settleHalf(p.x, p.t.idx);
    const [it] = await itemsOf(p.x.u);
    const got = await claim();
    const ev = await evidence(p.x.u, 'RECONCILIATION', [ref(p.unit)], p.other);
    const rev = revisionOf('RECONCILIATION', { kind: 'REATTRIBUTION', threadId: p.other, subjectCuId: p.unit.id, evidenceItemId: ev });
    await pause(p.x.u);
    const before = await revisionsOf(p.x.u);
    assert.deepEqual(await decideItem(p.x.u, it.id, got.token, { verdict: 'LIVE_ADOPTED', reasonCode: 'LIVE_CLEARER', revisions: [rev] }), ['DISCARDED', 'NOT_PERMITTED']);
    assert.deepEqual([(await itemsOf(p.x.u))[0].state, await revisionsOf(p.x.u), (await recordsOf(p.x.u, 'RECONCILIATION')).length], ['DISCARDED', before, 0]);
    assert.equal(await scope(p.x.u, got.work_id, got.token), null, 'and nothing is read for it');
    await endCall(p.x);

    // the conversation's deletion
    const s = await settleable('ACTIVE', false);
    await settleHalf(s.x, s.t.idx);
    const sg = await claim();
    const [si] = await itemsOf(s.x.u);
    await endCall(s.x);
    assert.equal(await del(s.x.u, 'SESSION', s.x.s), 'DELETED');
    assert.deepEqual([await itemRows(s.x.u), await workRows(s.x.u)], [0, 0], 'the item and its work left with the conversation, at the command');
    assert.deepEqual(await decideItem(s.x.u, si.id, sg.token, { verdict: 'DURABLE_STANDS', reasonCode: 'DURABLE_CLEARER' }), ['NOT_HOLDER', null]);
    assert.equal(await settle(s.x.u, sg.work_id, sg.token, 'DONE', 'UNDERSTOOD_NOTHING_NEW'), 'NOT_HOLDER');

    // the withdrawal: every item and every work row of the person
    const w = await settleable('ACTIVE', false);
    await settleHalf(w.x, w.t.idx);
    await setMode(w.x.u, 'CONSOLIDATION', 'ACTIVE');
    const far = await newSession(w.x.u);
    const [cu] = await units(w.x.u, far, ['USER']);
    assert.equal((await enqueue(w.x.u, topicWork(await topic(w.x.u, far, cu), far)))[0], 'ENQUEUED');
    assert.deepEqual([await itemRows(w.x.u), await workRows(w.x.u)], [1, 2]);
    await endCall(w.x);
    assert.equal((await command('server_withdraw_cognitive_consent_v1', w.x.u)).rows[0].outcome, 'WITHDRAWN');
    assert.deepEqual([await itemRows(w.x.u), await workRows(w.x.u)], [0, 0]);

    // a topic's deletion removes that topic's work only
    const u = await granted({ CONSOLIDATION: 'ACTIVE' });
    const ts = await newSession(u);
    const [c1, c2] = await units(u, ts, ['USER', 'USER']);
    const [t1, t2] = [await topic(u, ts, c1), await topic(u, ts, c2)];
    await enqueue(u, topicWork(t1, ts));
    const [, kept] = await enqueue(u, topicWork(t2, ts));
    assert.equal(await del(u, 'THREAD', t1), 'DELETED');
    assert.deepEqual((await rows('SELECT id FROM cognition_private.consolidation_work WHERE user_id = $1', [u])).map((r) => r.id), [kept]);
  });
}

async function liveHints(report) {
  await report.section('H1 live hints: open within THAT turn\'s half, never later; not one an earlier settlement closed; silent when not permitted', async () => {
    const x = await activeCall();
    const [earlier] = await units(x.u, x.s, ['USER']);
    const named = await topic(x.u, x.s, earlier);
    const t1 = await spokenTurn(x);
    assert.equal(await attend(x, 0, t1.to, [setEvent('first', t1.from, t1.to, named)]), 'RECORDED');
    const t2 = await spokenTurn(x, 3000);
    assert.equal(await attend(x, t1.to, t2.to, [setEvent('second', t2.to, t2.to, null)]), 'RECORDED');
    assert.deepEqual(await hints(x, t1.idx), [], 'LEGACY (the default): nothing is supplied');
    await setMode(x.u, 'INTERPRETATION', 'SHADOW');
    assert.deepEqual(await hints(x, t1.idx), [['subject first', named]], 'the subject opened by this turn; never the later one');
    assert.deepEqual(await hints(x, t2.idx), [['subject first', named], ['subject second', null]], 'the later turn sees both while both are open');
    await invalid(() => server('SELECT * FROM public.server_read_call_attention_hints_v1($1, $2, $3, $4)', [x.u, x.call, t1.idx, 'QANDEEL']));
    assert.deepEqual((await server('SELECT * FROM public.server_read_call_attention_hints_v1($1, $2, $3, $4)', [x.u, x.call, t1.idx, 'ASSISTANT'])), [], 'the reply half has its own track');
    assert.deepEqual((await server('SELECT * FROM public.server_read_call_attention_hints_v1($1, $2, $3, $4)', [await granted({ INTERPRETATION: 'ACTIVE' }), x.call, t1.idx, 'USER'])), [],
      'another person reads nothing of the call');
    // the first turn's settlement closes its subject: the later turn no longer has it; the first turn's own reading stays
    await complete(x, t1.idx);
    await settleHalf(x, t1.idx);
    assert.deepEqual(await hints(x, t2.idx), [['subject second', null]]);
    assert.deepEqual(await hints(x, t1.idx), [['subject first', named]]);
    await setMode(x.u, 'INTERPRETATION', 'ACTIVE');
    assert.deepEqual(await hints(x, t1.idx), [['subject first', named]]);
    // a deleted topic's reference is withheld, the label of the live subject is not durable knowledge of that topic
    assert.equal(await del(x.u, 'THREAD', named), 'DELETED');
    assert.deepEqual(await hints(x, t1.idx), [['subject first', null]]);
    await setMode(x.u, 'INTERPRETATION', 'HELD');
    assert.deepEqual(await hints(x, t1.idx), [], 'HELD: the interpretation does not run');
    await setMode(x.u, 'INTERPRETATION', 'ACTIVE');
    await pause(x.u);
    assert.deepEqual(await hints(x, t1.idx), [], 'a pause: nothing is supplied');
    await endCall(x);
    // a deleted conversation: nothing
    const y = await activeCall();
    const ty = await spokenTurn(y);
    assert.equal(await attend(y, 0, ty.to, [setEvent('gone', ty.from, ty.to, null)]), 'RECORDED');
    await setMode(y.u, 'INTERPRETATION', 'ACTIVE');
    assert.deepEqual(await hints(y, ty.idx), [['subject gone', null]]);
    await endCall(y);
    assert.equal(await del(y.u, 'SESSION', y.s), 'DELETED');
    assert.deepEqual(await hints(y, ty.idx), []);
  });
}

async function controls(report) {
  await report.section('N1 NEGATIVE CONTROL: the write fence without 0271\'s rule - a LEGACY person\'s marked write lands', async () => {
    const u = await granted();
    const s = await newSession(u);
    const [unit] = await units(u, s, ['USER']);
    const write = await presentFocus(u, s, unit);
    await control(async () => {
      await rewrite(FENCE, "    RAISE EXCEPTION 'COGNITION_KNOWLEDGE_DISCARDED' USING ERRCODE = 'PT409', DETAIL = 'DISCARD_INTERPRETATION_NOT_ACTIVE';", '    NULL;');
      await setMarker();
      await write();
      assert.equal(await focusesOf(u), 1, 'without the rule the interpretation-authored write lands as a present-writer write');
    });
    await refused(async () => { await q('BEGIN'); await setMarker(); await write(); await q('COMMIT'); }, 'DISCARD_INTERPRETATION_NOT_ACTIVE');
    assert.equal(await focusesOf(u), 0);
  });
  await report.section('N2 NEGATIVE CONTROL: the stop without 0271\'s exception - the live reading is stopped under RECONCILIATION ACTIVE', async () => {
    const x = await activeCall();
    const t = await spokenTurn(x);
    await setMode(x.u, 'RECONCILIATION', 'ACTIVE');
    await control(async () => {
      // RE-ANCHORED by ISR-01 ARC 1 Stage 2 corrective completion (0272; a declared re-anchor): 0272 widens 0271's exception to
      // the present Memory capture (CONSOLIDATION, until stage 4). The control removes the exception as it stands: 0271's
      // text without 0272, 0272's text with it. What it proves is unchanged.
      const exception = (await one("SELECT to_regprocedure('cognition_private.full_semantic_batch_state_as_committed_v1(uuid,uuid,uuid,uuid)') IS NOT NULL AS x")).x
        ? "AND (m.mode = 'HELD' OR (m.mode = 'ACTIVE' AND m.responsibility NOT IN ('RECONCILIATION', 'CONSOLIDATION'))))"
        : "AND (m.mode = 'HELD' OR (m.mode = 'ACTIVE' AND m.responsibility <> 'RECONCILIATION')))";
      await rewrite(STOPPED, exception, "AND m.mode IN ('ACTIVE', 'HELD'))");
      let error = null;
      await q('SAVEPOINT s');
      try { await q(`SELECT outcome FROM public.server_record_call_attention_evaluation_v1($1, $2, 1, 'USER', 0, $3, 'DEVELOPMENTS', $4, $5, 300, 1200, 900, 60, $6::jsonb)`,
        [x.u, x.call, t.to, t.to + 50, t.to + 400, JSON.stringify([setEvent('topic', t.from, t.to, null)])]); } catch (e) { error = e; }
      await q('ROLLBACK TO SAVEPOINT s');
      const stoppedNow = (await one('SELECT cognition_private.legacy_writer_stopped_v1($1, $2) AS s', [x.u, 'voice_private.call_attention_events'])).s;
      assert.equal(stoppedNow, true, `without the exception ACTIVE stops the live reading (${error?.detail ?? error?.message ?? 'no error surfaced'})`);
    });
    assert.equal(await attend(x, 0, t.to, [setEvent('topic', t.from, t.to, null)]), 'RECORDED');
    await endCall(x);
  });
  await report.section('N3 NEGATIVE CONTROL: the settlement without its call - a disagreement under ACTIVE is settled by expiry alone', async () => {
    const d = await settleable('ACTIVE', false);
    await control(async () => {
      await rewrite(SETTLE, '      PERFORM cognition_private.reconcile_settled_subject_v1(v_own, v_open, v_confirm);\n', '');
      const r = await one(`SELECT outcome, expired FROM voice_private.settle_call_attention_half_v1($1, $2, 'USER')`, [d.x.call, d.t.idx]);
      assert.deepEqual([r.outcome, r.expired, await itemRows(d.x.u)], ['SETTLED', 1, 0], 'expired, and nothing to reconcile');
    });
    await settleHalf(d.x, d.t.idx);
    assert.equal(await itemRows(d.x.u), 1);
    await endCall(d.x);
  });
  await report.section('N4 NEGATIVE CONTROL: the decision without the stale rule - a newer assertion is overwritten', async () => {
    await putAside();
    const d = await settleable('ACTIVE', false);
    await settleHalf(d.x, d.t.idx);
    const [it] = await itemsOf(d.x.u);
    const got = await claim();
    const ev = await evidence(d.x.u, 'RECONCILIATION', [ref(d.unit)], d.thread);
    await revise(d.x.u, 'RECONCILIATION', { kind: 'REATTRIBUTION', threadId: d.thread, subjectCuId: d.unit.id, evidenceItemId: ev });
    const stale = revisionOf('RECONCILIATION', { kind: 'REATTRIBUTION', threadId: d.other, subjectCuId: d.unit.id, evidenceItemId: ev });
    const decision = JSON.stringify({ verdict: 'LIVE_ADOPTED', reasonCode: 'LIVE_CLEARER', revisions: [stale] });
    await control(async () => {
      await rewrite(DECIDE, "WHERE r ->> 'kind' = 'REATTRIBUTION'\n", "WHERE r ->> 'kind' = 'NEVER'\n");
      const r = await one('SELECT outcome, reason_code FROM public.server_decide_reconciliation_v1($1, $2, $3, $4::jsonb)', [d.x.u, it.id, got.token, decision]);
      assert.deepEqual([r.outcome, r.reason_code], ['APPLIED', 'LIVE_ADOPTED'], 'without the rule the stale result overwrites the newer one');
    });
    assert.deepEqual(await decideItem(d.x.u, it.id, got.token, JSON.parse(decision)), ['STALE', 'STALE']);
    await endCall(d.x);
  });
  await report.section('N5 NEGATIVE CONTROL: the hints without the turn\'s bound - a later subject leaks into an earlier turn', async () => {
    const x = await activeCall();
    const t1 = await spokenTurn(x);
    const t2 = await spokenTurn(x, 3000);
    assert.equal(await attend(x, 0, t2.to, [setEvent('later', t2.to, t2.to, null)]), 'RECORDED');
    await setMode(x.u, 'INTERPRETATION', 'ACTIVE');
    await control(async () => {
      await rewrite(HINTS, '               AND e.anchor_clock_ms <= v_through\n', '');
      assert.deepEqual((await rows('SELECT label FROM public.server_read_call_attention_hints_v1($1, $2, $3, $4)', [x.u, x.call, t1.idx, 'USER'])).map((r) => r.label), ['subject later']);
    });
    assert.deepEqual(await hints(x, t1.idx), []);
    await endCall(x);
  });
  await report.section('N6 NEGATIVE CONTROL: the owed erasure without 0271\'s clause - the deleted conversation\'s item and work stay', async () => {
    const d = await settleable('ACTIVE', false);
    await settleHalf(d.x, d.t.idx);
    await endCall(d.x);
    await control(async () => {
      const body = (await one('SELECT pg_get_functiondef($1::regprocedure) d', [OWED])).d;
      const from = body.indexOf('  -- ISR-01 (0271)');
      const to = body.indexOf('  RETURN v_n;');
      assert.ok(from > 0 && to > from, 'the clause is where 0271 put it');
      await q(body.slice(0, from) + body.slice(to));
      await q('SELECT cognition_private.erase_owed_work_v1($1, $2)', [d.x.u, d.x.s]);
      assert.deepEqual([await itemRows(d.x.u), await workRows(d.x.u)], [1, 1], 'without the clause they outlive the deletion');
    });
    assert.equal(await del(d.x.u, 'SESSION', d.x.s), 'DELETED');
    assert.deepEqual([await itemRows(d.x.u), await workRows(d.x.u)], [0, 0]);
  });
  await report.section('N7 NEGATIVE CONTROL: the claim without its consent test - a paused person\'s work is handed to a worker', async () => {
    await putAside();
    const u = await granted({ CONSOLIDATION: 'ACTIVE' });
    const s = await newSession(u);
    const [cu] = await units(u, s, ['USER']);
    const [, id] = await enqueue(u, topicWork(await topic(u, s, cu), s));
    await pause(u);
    await control(async () => {
      await rewrite(CLAIM, " OR v_head.epoch <> v_w.consent_epoch\n       OR NOT cognition_private.analysis_permitted_v1(cognition_private.state_of_v1(v_head))\n       OR (v_w.session_id IS NOT NULL",
        '\n       OR (v_w.session_id IS NOT NULL');
      assert.equal((await one('SELECT work_id FROM public.server_claim_consolidation_work_v1($1)', [randomUUID()]))?.work_id, id, 'without the test the paused person\'s work is claimed');
    });
    assert.equal(await claim(), null);
    assert.equal((await workOf(id)).state, 'DISCARDED');
  });
}

// ----------------------------------------------------------------------------------------------------- erasure, cleanup
const cognitionRows = (ids) => count(`SELECT (SELECT count(*) FROM cognition_private.consolidation_work WHERE user_id = ANY($1::uuid[]))
    + (SELECT count(*) FROM cognition_private.reconciliation_items WHERE user_id = ANY($1::uuid[]))
    + (SELECT count(*) FROM cognition_private.decision_records WHERE user_id = ANY($1::uuid[]))
    + (SELECT count(*) FROM cognition_private.activation_modes WHERE user_id = ANY($1::uuid[]))
    + (SELECT count(*) FROM cognition_private.understanding_revisions WHERE user_id = ANY($1::uuid[]))
    + (SELECT count(*) FROM cognition_private.evidence_items WHERE user_id = ANY($1::uuid[]))
    + (SELECT count(*) FROM cognition_private.consent_heads WHERE user_id = ANY($1::uuid[]))`, [ids]);
async function erase(label = 'E1') {
  for (const u of committedUsers.splice(0)) {
    if ((await count('SELECT count(*) FROM public.users WHERE id = $1', [u])) === 0) { await q('DELETE FROM auth.users WHERE id = $1', [u]).catch(() => undefined); continue; }
    const [del_] = await rows(`INSERT INTO personal_data_private.account_deletions (user_id, command_id, status, requested_at, final_at)
        VALUES ($1, gen_random_uuid(), 'SCHEDULED', clock_timestamp() - interval '8 days', clock_timestamp() - interval '1 day') RETURNING id`, [u]);
    const [{ outcome }] = await server('SELECT public.server_erase_account_v1($1) AS outcome', [del_.id]);
    assert.equal(outcome, 'ERASED', `${label}: the account is erased`);
    assert.equal(await cognitionRows([u]), 0, `${label}: every cognition row of the account is erased`);
    await replica(async () => {
      await q('DELETE FROM personal_data_private.account_deletions WHERE user_id = $1', [u]);
      await q('DELETE FROM auth.users WHERE id = $1', [u]);
    });
  }
}

runVerifier('0271', async (setStage) => {
  await a.connect(); await b.connect(); await c.connect();
  await q("SET lock_timeout = '20s'"); await q("SET statement_timeout = '120s'");
  await b.query("SET lock_timeout = '20s'"); await c.query("SET lock_timeout = '20s'");
  const report = createScenarioReport('0271', {
    query: q,
    restore: async () => {
      await c.query('ROLLBACK').catch(() => undefined);
      await q('ROLLBACK').catch(() => undefined); await q('RESET ROLE').catch(() => undefined); await q("SET statement_timeout = '120s'").catch(() => undefined);
    },
  });
  setStage('catalogue'); await catalogue(report);
  setStage('0270 residual'); await residual(report);
  setStage('consolidation work'); await work(report);
  setStage('reconciliation'); await reconciliation(report);
  setStage('live hints'); await liveHints(report);
  setStage('controls'); await controls(report); await closeLiveGate();
  setStage('erasure');
  await report.section('E1 the account erasure removes every work row, item and cognition row of the persons', async () => {
    const left = await count(`SELECT (SELECT count(*) FROM cognition_private.consolidation_work WHERE user_id = ANY($1::uuid[]))
      + (SELECT count(*) FROM cognition_private.reconciliation_items WHERE user_id = ANY($1::uuid[]))`, [committedUsers]);
    assert.ok(left >= 2 && committedUsers.length >= 2, 'the run left committed persons with work rows and items to erase');
    const ids = [...committedUsers];
    await erase();
    assert.equal(await cognitionRows(ids), 0);
    await removeText();
  });
  report.print();
  report.assertAllPassed();
}, async () => {
  try {
    await c.query('ROLLBACK').catch(() => undefined);
    await q('ROLLBACK').catch(() => undefined); await closeLiveGate().catch(() => undefined);
    await q('SELECT cognition_private.operator_set_consolidation_policy_v1(12, 3, 120)').catch(() => undefined);
    await erase('cleanup'); await removeText();
  } finally {
    await a.end().catch(() => undefined); await b.end().catch(() => undefined); await c.end().catch(() => undefined);
  }
});
