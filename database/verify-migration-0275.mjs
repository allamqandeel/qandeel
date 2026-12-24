// Real-PostgreSQL verification for migration 0275 - INTEL-SEMANTIC-REVIEW-01 ARC 1 stage 2, corrective completion:
// the evidence-triggered reconsideration of open and stale reconciliation items, and the hearing of a unit made
// available to the consolidation.
//
// Committed scenarios write through the commands the server uses; their synthetic persons are removed by the governed
// account erasure (E1). Negative controls and what-ifs rewrite a live definition inside a transaction that is rolled back.
//
//   C1  catalogue: the backlog reader (the server channel only); the private internals; the three triggers; the columns,
//       the two terminal states and the bound; every edited server function keeps its identity; 0242's writer is untouched
//   R1  AN OPEN ITEM: no new evidence - never offered again, however often it is looked at (ANDEEL's own unit is not
//       evidence); a new unit of the person in its conversation - offered EXACTLY ONCE, re-based; the reconsidered scope
//       shows the new unit; left open again with nothing new - nothing
//   R2  evidence of the item's TOPICS: a unit of another conversation is evidence only once it is attributed to a topic the
//       item names; a consolidation of such a topic that wrote a revision offers the item at its settlement
//   R3  A STALE ITEM: refused as STALE, it is re-based on the current world at its work's settlement and offered once; the
//       same decision is then applied; a STALE refusal about a topic the item does not name is offered again as well
//   R4  THE BOUND: the last reconsideration left open ends the item UNRESOLVED with its record; nothing reopens it; the
//       backlog shows it; with the default bound an item costs exactly bound + 1 work rows
//   R5  SUPERSEDED: the durable reading came to name the live reading's topic - the item ends, nothing is offered
//   R6  HELD stops it (and the release looks once); a pause stops it; another mode stops it
//   R7  LEGACY: no item, no row, no effect - the reconsideration, the triggers and the backlog
//   T1  the triggers: unit results committed -> the item is offered; a failing reconsideration fails neither the commit of
//       unit results nor a settlement
//   H1  HEARING: the scope read answers each unit's turn and hearingDoubtful = the committed summary's verdict = the rule
//       computed independently (a call turn, a voice note); a written unit is not doubtful; a recording gone is not
//   N1..N4 NEGATIVE CONTROLS
//   E1  the account erasure removes every row of the persons
import './before-one-path.mjs'; // 0304 (declared): a person as they stood before the one path began with the agreement
import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import process from 'node:process';
import pg from 'pg';
import { createScenarioReport } from './verifier-scenarios.mjs';
import { runVerifier } from './replay-personal-verifier-support.mjs';
import { grantableVoiceConsent } from './andeel-voice-0188-anchor.mjs';

const URL_ = process.env.DATABASE_URL;
const a = new pg.Client({ connectionString: URL_ }); // the owner: fixtures, operator acts
const b = new pg.Client({ connectionString: URL_ }); // the person's commands
const q = (sql, v = []) => a.query(sql, v);
const rows = async (sql, v = []) => (await a.query(sql, v)).rows;
const one = async (sql, v = []) => (await rows(sql, v))[0];
const count = async (sql, v = []) => Number((await one(`SELECT (${sql}) AS n`, v)).n);
const committedUsers = [];
const TEXT_VERSION = 'COGNITIVE_ANALYSIS_V9275';
let textInstalled = false;
const sha256 = (text) => createHash('sha256').update(text, 'utf8').digest('hex');
const cp = (text) => Array.from(text).length;
const DECIDE = 'public.server_decide_reconciliation_v1(uuid,uuid,uuid,jsonb)';
const SETTLE = 'public.server_settle_consolidation_work_v1(uuid,uuid,uuid,text,text)';
const READ = 'public.server_read_consolidation_scope_v1(uuid,uuid,uuid)';
const BACKLOG = 'public.server_reconciliation_backlog_v1(uuid)';
const RECONSIDER = 'cognition_private.reconsider_reconciliation_v1(uuid,uuid,uuid[],boolean)';
const UNITS = 'cognition_private.consolidation_units_v1(uuid,uuid[])';
const PRIVATE_NEW = ['operator_set_reconsideration_bound_v1', 'reconciliation_evidence_v1', 'reconciliation_evidence_baseline_v1',
  'reconsider_reconciliation_v1', 'reconsider_on_unit_results_v1', 'reconsider_on_release_v1'];
const TRIGGERS = { 'cognition_private.reconciliation_items': 'cognition_reconciliation_items_evidence_baseline',
  'public.conversation_thread_semantic_unit_results': 'conversation_thread_semantic_unit_results_reconsider',
  'cognition_private.activation_modes': 'cognition_activation_modes_resume_reconciliation_evidence' };
const UNIT_RESULTS_TRIGGER = TRIGGERS['public.conversation_thread_semantic_unit_results'];

// ------------------------------------------------------------------------------------------------------------ helpers
async function server(sql, v = [], client = a) {
  await client.query('SET ROLE service_role');
  try { return (await client.query(sql, v)).rows; } finally { await client.query('RESET ROLE').catch(() => undefined); }
}
async function replica(work) {
  await q('BEGIN');
  await q("SET LOCAL session_replication_role = 'replica'");
  try { await work(); await q('COMMIT'); } catch (e) { await q('ROLLBACK'); throw e; }
}
/** The live definition with every occurrence of `from` (exactly `times`) replaced: a weakening, proven to have landed. */
async function rewrite(fn, from, to, times = 1) {
  const body = (await one('SELECT pg_get_functiondef($1::regprocedure) d', [fn])).d;
  assert.equal(body.split(from).length - 1, times, `${fn}: the control's edit matches ${times} time(s)`);
  const weakened = body.split(from).join(to);
  assert.notEqual(weakened, body, `${fn}: the control's edit changed the definition`);
  await q(weakened);
}
/** `work` inside a transaction that is always rolled back (a negative control, or a what-if). */
async function control(work) {
  await q('BEGIN');
  try { return await work(); } finally { await q('ROLLBACK').catch(() => undefined); await q('RESET ROLE').catch(() => undefined); }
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
const setMode = (u, responsibility, mode) =>
  q('SELECT * FROM cognition_private.operator_set_activation_mode_v1($1, $2, $3, $4)', [u, responsibility, mode, 'VERIFY_0275']);
async function granted(modes = {}) {
  await installText();
  const u = await person();
  assert.equal((await command('server_grant_cognitive_consent_v1', u, [TEXT_VERSION])).rows[0].outcome, 'GRANTED');
  for (const [r, m] of Object.entries(modes)) await setMode(u, r, m);
  return u;
}
const pause = async (u) => assert.equal((await command('server_pause_cognitive_analysis_v1', u)).rows[0].outcome, 'PAUSED');
const resume = async (u) => (await command('server_resume_cognitive_analysis_v1', u)).rows[0].outcome;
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
const UNIT_RESULT = `INSERT INTO public.conversation_thread_semantic_unit_results (cu_id, commit_batch_id, user_id, session_id, session_position, outcome,
      emerging_focus_id, thread_id, candidate_thread_ids, thread_layer_event_sequence)
    VALUES ($1, gen_random_uuid(), $2, $3, $4, 'ATTEND_EXISTING', $5, $6, '{}', NULL)`;
const focusOf = async (thread) => (await one('SELECT grounding_emerging_focus_id f FROM public.conversation_threads WHERE id = $1', [thread])).f;
/** The unit attributed to the topic by an earlier interpretation (its unit result; written around the triggers). */
async function attributed(u, unit, thread) {
  const focus = await focusOf(thread);
  await replica(() => q(UNIT_RESULT, [unit.id, u, unit.s, unit.sp, focus, thread]));
}
/** The person's world thread identity version moved, as an establishment elsewhere in their world leaves it (fixture). */
const moveIdentityVersion = (u) => replica(() => q(`INSERT INTO public.conversation_world_thread_identity_clocks (user_id, current_version) VALUES ($1, 1)
    ON CONFLICT (user_id) DO UPDATE SET current_version = public.conversation_world_thread_identity_clocks.current_version + 1`, [u]));
const versionOf = async (u) => (await one('SELECT COALESCE((SELECT current_version FROM public.conversation_world_thread_identity_clocks WHERE user_id = $1), 0)::text AS v', [u])).v;

// ----------------------------------------------------------------------------------------- evidence items and revisions
const ref = (unit, owner = 'STATED') => ({ cuId: unit.id, owner });
async function evidence(u, responsibility, references, subjectId) {
  const it = { itemId: randomUUID(), responsibility, itemClass: 'KNOWLEDGE', itemKind: 'TOPIC_GIST', promptVersion: 'verify-0275-v1', references, subjectId };
  const [r] = await server('SELECT outcome, reason_code, item_id FROM public.server_record_evidence_item_v1($1, $2::jsonb)', [u, JSON.stringify(it)]);
  assert.deepEqual([r.outcome, r.item_id], ['APPLIED', it.itemId], `the evidence item is applied (${r.reason_code})`);
  return it.itemId;
}
const revisionOf = (author, fields) => ({ revisionId: randomUUID(), author, reasonCode: 'VERIFY_0275', promptVersion: 'verify-0275-v1', basisRevisionId: null, ...fields });
async function revise(u, author, fields) {
  const full = revisionOf(author, fields);
  const [r] = await server('SELECT outcome, reason_code FROM public.server_record_understanding_revision_v1($1, $2::jsonb)', [u, JSON.stringify(full)]);
  assert.equal(r.outcome, 'APPLIED', `the revision is applied (${r.reason_code})`);
  return full.revisionId;
}
const headOf = async (thread) => (await one('SELECT cognition_private.revision_head_v1($1) AS h', [thread])).h;
const recordsOf = async (u, kind) => (await rows(`SELECT responsibility, mode, outcome, reason_code FROM cognition_private.decision_records
    WHERE user_id = $1 AND decision_kind = $2 ORDER BY recorded_at, id`, [u, kind])).map((r) => [r.responsibility, r.mode, r.outcome, r.reason_code]);
const reasonsOf = async (u) => (await recordsOf(u, 'RECONCILIATION')).map((r) => r[3]);
const allRecords = (u) => count('SELECT count(*) FROM cognition_private.decision_records WHERE user_id = $1', [u]);

// ---------------------------------------------------------------------------------------------- consolidation work
const enqueue = async (u, work) => {
  const [r] = await server('SELECT outcome, work_id FROM public.server_enqueue_consolidation_v1($1, $2::jsonb)', [u, JSON.stringify(work)]);
  return [r.outcome, r.work_id];
};
const openWork = async (u) => (await rows("SELECT scope_kind, scope_id, trigger, state FROM cognition_private.consolidation_work WHERE user_id = $1 AND state IN ('PENDING', 'CLAIMED') ORDER BY created_at, id", [u]))
  .map((r) => [r.scope_kind, r.scope_id, r.trigger, r.state]);
const workRowsOf = (u, scopeId) => count('SELECT count(*) FROM cognition_private.consolidation_work WHERE user_id = $1 AND scope_id = $2', [u, scopeId]);
/** The queue is global and oldest-first: what earlier scenarios left open is put aside (fixture hygiene, owner). */
const putAside = () => q(`UPDATE cognition_private.consolidation_work SET state = 'DISCARDED', claim_token = NULL, lease_until = NULL, settled_at = clock_timestamp()
    WHERE state IN ('PENDING', 'CLAIMED')`);
async function claim(token = randomUUID()) {
  const r = await server('SELECT * FROM public.server_claim_consolidation_work_v1($1)', [token]);
  return r.length ? { token, ...r[0] } : null;
}
const settle = async (u, id, token, outcome, cognitive = null) =>
  (await server('SELECT public.server_settle_consolidation_work_v1($1, $2, $3, $4, $5) AS o', [u, id, token, outcome, cognitive]))[0].o;
const decideItem = async (u, itemId, token, decision) => {
  const [r] = await server('SELECT outcome, reason_code FROM public.server_decide_reconciliation_v1($1, $2, $3, $4::jsonb)', [u, itemId, token, JSON.stringify(decision)]);
  return [r.outcome, r.reason_code];
};
const scope = async (u, id, token) => (await server('SELECT public.server_read_consolidation_scope_v1($1, $2, $3) AS s', [u, id, token]))[0].s;
const backlog = async (u) => (await server('SELECT state, reason_code, items, reconsiderations FROM public.server_reconciliation_backlog_v1($1)', [u]))
  .map((r) => [r.state, r.reason_code, r.items, r.reconsiderations]);
const boundOf = async () => Number((await one("SELECT max_reconsiderations n FROM cognition_private.consolidation_policy WHERE policy_key = 'CONSOLIDATION_V1'")).n);
const setBound = (n) => q('SELECT cognition_private.operator_set_reconsideration_bound_v1($1)', [n]);
const DEFAULT_BOUND = 3;
/** The reconsideration, as its triggers call it: the items of conversation `s` and those naming a topic of `threads`. */
const look = async (u, s, threads = [], every = false) =>
  Number((await one(`SELECT ${RECONSIDER.replace('(uuid,uuid,uuid[],boolean)', '')}($1, $2, $3::uuid[], $4) AS n`, [u, s, threads, every])).n);

// ------------------------------------------------------------------------- the live call (verify-migration-0271.mjs's path)
const LIVE = 'PERSONAL_LIVE_CALL';
let liveGateOpened = false;
async function openLiveGate() {
  if (liveGateOpened) return;
  await q("SELECT * FROM voice_private.set_voice_launch_capability_v1($1, 'ENABLED', 'SATISFIED', 'verify-0275', 'real-PostgreSQL proof')", [LIVE]);
  liveGateOpened = true;
}
async function closeLiveGate() {
  if (!liveGateOpened) return;
  await q("SELECT * FROM voice_private.set_voice_launch_capability_v1($1, 'DISABLED', 'UNSATISFIED', 'verify-0275', 'closed again after the proof')", [LIVE]);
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
const ITEM = `SELECT id, state, reason_code, revision_ids, reconsiderations, evidence_seen, durable_thread_ids, basis_identity_version::text AS basis,
    rebased_at IS NOT NULL AS rebased, (rebased_at > detected_at) AS rebased_later FROM cognition_private.reconciliation_items`;
const itemsOf = (u) => rows(`${ITEM} WHERE user_id = $1 ORDER BY detected_at, id`, [u]);
const itemOf = async (id) => one(`${ITEM} WHERE id = $1`, [id]);
const evidenceOf = async (id) => Number((await one('SELECT cognition_private.reconciliation_evidence_v1(i) AS n FROM cognition_private.reconciliation_items i WHERE i.id = $1', [id])).n);
/**
 * A call whose one spoken turn established a topic (`thread`) while the live subject names ANOTHER topic (`other`): an
 * open item and its claimed work. `mode`: the person's RECONCILIATION mode at the settlement.
 */
async function disagreement() {
  await putAside();
  const x = await activeCall();
  const [earlier] = await units(x.u, x.s, ['USER']);
  const other = await topic(x.u, x.s, earlier);
  const t = await spokenTurn(x);
  const unit = await unitOn(x.u, x.s, t.turn);
  const thread = await topic(x.u, x.s, unit);
  assert.equal(await attend(x, 0, t.to, [setEvent('topic', t.from, t.to, other)]), 'RECORDED', 'the subject is set while the writer runs');
  await setMode(x.u, 'RECONCILIATION', 'ACTIVE');
  await complete(x, t.idx);
  await settleHalf(x, t.idx);
  const [it] = await itemsOf(x.u);
  assert.equal(it?.state, 'OPEN', 'the disagreement opened an item');
  assert.deepEqual([it.reconsiderations, it.rebased, it.evidence_seen], [0, false, await evidenceOf(it.id)], 'detected: never reconsidered; its evidence is what exists now');
  const got = await claim();
  assert.deepEqual([got?.scope_kind, got?.scope_id], ['RECONCILIATION', it.id], 'its work is claimed');
  return { x, u: x.u, s: x.s, t, unit, earlier, thread, other, it, got };
}
const STILL_OPEN = { verdict: 'STILL_OPEN', reasonCode: 'NOT_SETTLED', revisions: [] };
/** The holder decides STILL_OPEN and settles its work: the item waits. */
async function leaveOpen(d, got = d.got) {
  assert.deepEqual(await decideItem(d.u, d.it.id, got.token, STILL_OPEN), ['NO_CHANGE', 'STILL_OPEN']);
  assert.equal(await settle(d.u, got.work_id, got.token, 'DONE', 'NOT_YET_CLEAR'), 'DONE');
}
const waiting = async (d) => {
  const it = await itemOf(d.it.id);
  return [it.state, it.reconsiderations, await openWork(d.u)];
};
const OFFERED = (d) => [['RECONCILIATION', d.it.id, 'DISAGREEMENT', 'PENDING']];

// ----------------------------------------------------------------------------------------------------- hearing fixtures
/** A committed USER call turn holding `text`, with its LIVE_CALL_SPEECH voice source. */
async function callTurn(u, s, text) {
  const [recording, turn] = [randomUUID(), randomUUID()];
  await replica(async () => {
    await q(`INSERT INTO voice_private.recordings (id, user_id, session_id, recording_kind, call_id, started_at, retention_expires_at, recording_state, sealed_by)
             VALUES ($1, $2, $3, 'LIVE_CALL', gen_random_uuid(), now(), now() + interval '30 days', 'STORED', 'WRITER')`, [recording, u, s]);
    await q("INSERT INTO public.conversation_turns (id, session_id, user_id, role, status, content) VALUES ($1, $2, $3, 'USER', 'COMPLETED', $4)", [turn, s, u, text]);
    await q(`INSERT INTO public.conversation_turn_voice_sources (turn_id, user_id, session_id, source_role, source_modality, transcript_origin, asr_confidence_band,
               recording_id, anchor_start_ms, anchor_end_ms) VALUES ($1, $2, $3, 'USER', 'LIVE_CALL_SPEECH', 'MACHINE_ASR', 'MEDIUM', $4, 0, 1000)`, [turn, u, s, recording]);
  });
  return { recording, turn, text, kind: 'LIVE_CALL_TURN', source: turn, modality: 'LIVE_CALL_SPEECH' };
}
/** A Voice Note recording committed to a USER turn holding `text`. */
async function voiceNote(u, s, text) {
  const [recording, turn] = [randomUUID(), randomUUID()];
  await replica(async () => {
    await q(`INSERT INTO voice_private.recordings (id, user_id, session_id, recording_kind, begin_command_id, accepted_at, retention_expires_at, recording_state)
             VALUES ($1, $2, $3, 'VOICE_NOTE', gen_random_uuid(), now(), now() + interval '30 days', 'STORED')`, [recording, u, s]);
    await q("INSERT INTO public.conversation_turns (id, session_id, user_id, role, status, content) VALUES ($1, $2, $3, 'USER', 'COMPLETED', $4)", [turn, s, u, text]);
    await q(`INSERT INTO public.conversation_turn_voice_sources (turn_id, user_id, session_id, source_role, source_modality, transcript_origin, asr_confidence_band,
               recording_id, anchor_start_ms, anchor_end_ms) VALUES ($1, $2, $3, 'USER', 'VOICE_NOTE', 'MACHINE_ASR', 'MEDIUM', $4, 0, 1000)`, [turn, u, s, recording]);
    await q(`INSERT INTO voice_private.note_transcriptions (recording_id, user_id, session_id, state, transcript_text, transcript_sha256, asr_confidence_band, committed_turn_id)
             VALUES ($1, $2, $3, 'COMMITTED', NULL, $4, 'MEDIUM', $5)`, [recording, u, s, sha256(text), turn]);
  });
  return { recording, turn, text, kind: 'VOICE_NOTE', source: recording, modality: 'VOICE_NOTE' };
}
async function textTurn(u, s, text) {
  const turn = randomUUID();
  await replica(() => q("INSERT INTO public.conversation_turns (id, session_id, user_id, role, status, content) VALUES ($1, $2, $3, 'USER', 'COMPLETED', $4)", [turn, s, u, text]));
  return { turn, text, modality: 'TEXT' };
}
/** Units of one turn in NORMAL mode (every unit trigger fires): `spans` are code-point [start, end) of the turn's text. */
async function cut(u, s, turn, text, spans, modality) {
  let sp = Number((await one(`SELECT greatest(coalesce((SELECT current_sp FROM public.session_semantic_clocks WHERE session_id = $1), 0),
                                         coalesce((SELECT max(session_position) FROM public.conversation_units WHERE session_id = $1), 0)) AS sp`, [s])).sp);
  const batch = randomUUID();
  await q(`INSERT INTO public.conversation_unit_commit_batches (id, user_id, session_id, source_turn_id, canonical_fingerprint, source_content_sha256,
             unit_count, evaluator_version, policy_version, segmentation_provider, segmentation_model, segmentation_prompt_version)
           VALUES ($1, $2, $3, $4, sha256($5::bytea), sha256(convert_to($7, 'UTF8')), $6, 'v1', 'v1', 'PROBE', 'probe', 'v1')`,
  [batch, u, s, turn, Buffer.from(`${s}:${turn}:${batch}`), spans.length, text]);
  const ids = [];
  for (const [i, [start, end]] of spans.entries()) {
    const id = randomUUID();
    sp += 1;
    await q(`INSERT INTO public.conversation_units (id, user_id, session_id, source_turn_id, commit_batch_id, source_role, speaker_state, source_modality,
               ordinal_within_turn, source_span_start, source_span_end, committed_text, source_content_sha256, session_position)
             VALUES ($1, $2, $3, $4, $5, 'USER', 'RESOLVED', $6, $7, $8, $9, $10, sha256(convert_to($11, 'UTF8')), $12)`,
    [id, u, s, turn, batch, modality, i, start, end, Array.from(text).slice(start, end).join(''), text, sp]);
    ids.push(id);
  }
  await q(`INSERT INTO public.session_semantic_clocks (session_id, user_id, current_sp) VALUES ($1, $2, $3)
           ON CONFLICT (session_id) DO UPDATE SET current_sp = excluded.current_sp`, [s, u, sp]);
  return ids;
}
/** A synthetic map of `text` whose words are the space-separated tokens, with the given confidences. */
function mapOf(text, confidences, { thresholdHigh = 0.85, highImpact } = {}) {
  const starts = []; const ends = [];
  const chars = Array.from(text);
  let i = 0;
  while (i < chars.length) {
    while (i < chars.length && chars[i] === ' ') i += 1;
    if (i >= chars.length) break;
    const start = i;
    while (i < chars.length && chars[i] !== ' ') i += 1;
    starts.push(start); ends.push(i);
  }
  assert.equal(starts.length, confidences.length, 'the fixture names one confidence per word');
  return { textSha256: sha256(text), textLength: chars.length, thresholdHigh, starts, ends, confidences, highImpact: highImpact ?? confidences.map(() => false) };
}
const recordMap = async (u, t, map) => (await server('SELECT * FROM public.server_record_heard_word_map_v1($1, $2, $3, $4::jsonb)', [u, t.kind, t.source, JSON.stringify(map)]))[0];
const T1 = 'أنا مش رايح الشغل بكرة';
const T1_MAP = () => mapOf(T1, [0.98, 0.6, 0.9, null, 0.7], { highImpact: [false, true, false, false, true] });
/** Rule UNIT_HEARING_V1, computed here independently of the database: is a word overlapping [start, end) doubtful? */
function doubtful(map, [start, end]) {
  for (let i = 0; i < map.starts.length; i += 1) {
    if (!(map.starts[i] < end && map.ends[i] > start)) continue;
    const c = map.confidences[i];
    if (c === null || c < map.thresholdHigh) return true;
  }
  return false;
}

// ---------------------------------------------------------------------------------------------------------- scenarios
async function catalogue(report) {
  await report.section('C1 catalogue: the backlog reader; the private internals; three triggers; the columns, two terminal states and the bound; edited functions keep their identity', async () => {
    const f = await one(`SELECT p.prosecdef, p.proconfig::text AS cfg, pg_get_userbyid(p.proowner) AS owner, p.provolatile AS v,
        has_function_privilege('service_role', p.oid, 'EXECUTE') AS srv, has_function_privilege('anon', p.oid, 'EXECUTE') AS anon,
        has_function_privilege('authenticated', p.oid, 'EXECUTE') AS auth FROM pg_proc p WHERE p.oid = $1::regprocedure`, [BACKLOG]);
    assert.deepEqual([f.prosecdef, f.cfg, f.owner, f.v, f.srv, f.anon, f.auth], [true, '{"search_path=\\"\\""}', 'postgres', 's', true, false, false], 'the backlog reader cannot write and is the server channel\'s only');
    const internals = await rows(`SELECT p.proname, pg_get_userbyid(p.proowner) AS owner, has_function_privilege('service_role', p.oid, 'EXECUTE') AS srv,
        has_function_privilege('authenticated', p.oid, 'EXECUTE') AS auth, has_function_privilege('anon', p.oid, 'EXECUTE') AS anon FROM pg_proc p
       WHERE p.pronamespace = 'cognition_private'::regnamespace AND p.proname = ANY($1::text[]) ORDER BY p.proname`, [PRIVATE_NEW]);
    assert.deepEqual(internals.map((x) => x.proname), [...PRIVATE_NEW].sort());
    for (const x of internals) assert.deepEqual([x.owner, x.srv, x.auth, x.anon], ['postgres', false, false, false], `${x.proname}: no application role executes it`);
    for (const fn of [SETTLE, DECIDE, READ]) {
      const e = await one(`SELECT p.prosecdef, p.proconfig::text AS cfg, pg_get_userbyid(p.proowner) AS owner, has_function_privilege('service_role', p.oid, 'EXECUTE') AS srv,
          has_function_privilege('authenticated', p.oid, 'EXECUTE') AS auth, has_function_privilege('anon', p.oid, 'EXECUTE') AS anon FROM pg_proc p WHERE p.oid = $1::regprocedure`, [fn]);
      assert.deepEqual([e.prosecdef, e.cfg, e.owner, e.srv, e.auth, e.anon], [true, '{"search_path=\\"\\""}', 'postgres', true, false, false], `${fn} keeps its identity and grants`);
    }
    for (const [rel, name] of Object.entries(TRIGGERS)) {
      assert.equal(await count("SELECT count(*) FROM pg_trigger t WHERE NOT t.tgisinternal AND t.tgenabled = 'O' AND t.tgrelid = $1::regclass AND t.tgname = $2", [rel, name]), 1, `${name} on ${rel}`);
    }
    // The commit's trigger is per statement and AFTER INSERT (it reads the inserted rows together and never per row).
    const tg = await one('SELECT (tgtype & 1) = 0 AS per_statement, (tgtype & 2) = 0 AS after, (tgtype & 4) = 4 AS ins, tgnewtable FROM pg_trigger WHERE tgname = $1', [UNIT_RESULTS_TRIGGER]);
    assert.deepEqual([tg.per_statement, tg.after, tg.ins, tg.tgnewtable], [true, true, true, 'inserted']);
    const columns = (await rows(`SELECT column_name FROM information_schema.columns WHERE table_schema = 'cognition_private' AND table_name = 'reconciliation_items'
        AND column_name = ANY($1::text[]) ORDER BY column_name`, [['reconsiderations', 'evidence_seen', 'rebased_at']])).map((r) => r.column_name);
    assert.deepEqual(columns, ['evidence_seen', 'rebased_at', 'reconsiderations']);
    const states = (await one("SELECT pg_get_constraintdef(oid) d FROM pg_constraint WHERE conname = 'cognition_reconciliation_items_state_check'")).d;
    for (const state of ['OPEN', 'DURABLE_STANDS', 'LIVE_ADOPTED', 'BOTH_REFINED', 'STILL_OPEN', 'DISCARDED', 'SUPERSEDED', 'UNRESOLVED']) assert.ok(states.includes(`'${state}'`), `state ${state}`);
    // The bound: the policy's, three by default, within one..three, the operator's alone.
    assert.equal(await boundOf(), DEFAULT_BOUND);
    await assert.rejects(() => setBound(0), (e) => e.code === '23514');
    await assert.rejects(() => setBound(DEFAULT_BOUND + 1), (e) => e.code === '23514');
    await assert.rejects(() => server('SELECT cognition_private.operator_set_reconsideration_bound_v1(1)'), (e) => e.code === '42501', 'no application role tunes the bound');
    assert.equal(await boundOf(), DEFAULT_BOUND);
    // 0242's writer and validation carry no edit of this migration: a reconciliation revision is anchored as before.
    assert.equal(await count(`SELECT count(*) FROM pg_proc p WHERE p.proname IN ('server_record_understanding_revision_v1', 'validate_understanding_revision_v1',
        'record_grounded_revision_v1') AND p.prosrc LIKE '%0275%'`), 0, 'the revision writer, its validation and the grounded writer are not edited');
    assert.equal(await count("SELECT count(*) FROM pg_proc p WHERE p.oid = $1::regprocedure AND p.prosrc LIKE '%> v_item.detected_at%'", [DECIDE]), 0,
      'the stale rule compares with the re-based instant everywhere');
  });
}

async function openItems(report) {
  await report.section('R1 an open item: no new evidence -> never offered again; a new unit of the person -> offered exactly once, re-based; the reconsidered scope shows it', async () => {
    const d = await disagreement();
    const first = await scope(d.u, d.got.work_id, d.got.token);
    assert.deepEqual([first.reconsiderations, first.units.map((x) => x.cuId), Object.keys(first.item).includes('reconsiderations')], [0, [d.unit.id], false],
      'the first judgement reads the turn alone; the item keeps 0271\'s shape');
    await leaveOpen(d);
    assert.deepEqual(await waiting(d), ['STILL_OPEN', 0, []], 'left open: it waits, nothing is queued');
    const records = await allRecords(d.u);
    // However often it is looked at - by its conversation, by its topics, by "every item" - nothing new is nothing.
    for (let i = 0; i < DEFAULT_BOUND + 1; i += 1) {
      assert.equal(await look(d.u, d.s), 0);
      assert.equal(await look(d.u, null, [d.thread, d.other]), 0);
      assert.equal(await look(d.u, null, [], true), 0);
    }
    // ANDEEL's own unit in the conversation is not evidence.
    await units(d.u, d.s, ['ASSISTANT']);
    assert.equal(await look(d.u, d.s), 0, 'ANDEEL\'s words are not the person\'s evidence');
    assert.deepEqual([await waiting(d), await allRecords(d.u)], [['STILL_OPEN', 0, []], records], 'nothing was offered, nothing was recorded');
    // A new unit of the person in the item's conversation: offered once.
    const [later] = await units(d.u, d.s, ['USER']);
    assert.equal(await look(d.u, d.s), 1, 'new evidence: the item is offered');
    const it = await itemOf(d.it.id);
    assert.deepEqual([it.state, it.reason_code, it.reconsiderations, it.rebased, it.rebased_later, it.evidence_seen, it.durable_thread_ids],
      ['OPEN', null, 1, true, true, await evidenceOf(d.it.id), [d.thread]], 're-based on the current world, its evidence seen');
    assert.deepEqual(await openWork(d.u), OFFERED(d));
    assert.deepEqual((await recordsOf(d.u, 'RECONCILIATION')).at(-1), ['RECONCILIATION', 'ACTIVE', 'NO_CHANGE', 'RECONSIDERATION_OFFERED']);
    assert.equal(await allRecords(d.u), records + 1, 'ONE content-free record of the offer');
    // ... exactly once: an item in the queue is not offered again, by any look.
    for (let i = 0; i < DEFAULT_BOUND; i += 1) assert.equal(await look(d.u, d.s) + await look(d.u, null, [], true), 0);
    assert.deepEqual([await openWork(d.u), (await itemOf(d.it.id)).reconsiderations, await allRecords(d.u)], [OFFERED(d), 1, records + 1]);
    // The reconsidered judgement is shown what is new: the turn's unit and the person's later unit, not the earlier ones.
    const got = await claim();
    assert.equal(got?.scope_id, d.it.id);
    const again = await scope(d.u, got.work_id, got.token);
    assert.equal(again.reconsiderations, 1);
    assert.deepEqual(again.units.filter((x) => x.speaker === 'USER').map((x) => [x.cuId, x.turnId]), [[d.unit.id, d.t.turn], [later.id, later.turn]]);
    assert.ok(!again.units.some((x) => x.cuId === d.earlier.id), 'a unit said before the disputed turn is not new');
    // Left open again with nothing new: it waits again; nothing is offered.
    await leaveOpen(d, got);
    assert.deepEqual(await waiting(d), ['STILL_OPEN', 1, []]);
    assert.equal(await look(d.u, d.s) + await look(d.u, null, [], true), 0);
    assert.deepEqual(await backlog(d.u), [['STILL_OPEN', 'NOT_SETTLED', 1, 1]], 'the waiting item is readable');
    await endCall(d.x);
  });

  await report.section('N1 NEGATIVE CONTROL: without the evidence test an item left open is offered again with nothing new', async () => {
    const d = await disagreement();
    await leaveOpen(d);
    assert.equal(await look(d.u, d.s), 0, 'as declared: nothing new, nothing offered');
    await control(async () => {
      await rewrite(RECONSIDER, 'ELSIF v_evidence > v_item.evidence_seen OR', 'ELSIF true OR');
      assert.equal(await look(d.u, d.s), 1, 'weakened: a blind retry');
      assert.deepEqual(await openWork(d.u), OFFERED(d));
    });
    assert.deepEqual(await waiting(d), ['STILL_OPEN', 0, []]);
    await endCall(d.x);
  });

  await report.section('R2 evidence of the item\'s topics: a unit elsewhere counts once attributed to a named topic; a consolidation\'s revision of one offers the item at its settlement', async () => {
    const d = await disagreement();
    await leaveOpen(d);
    // A unit of the person in ANOTHER conversation is not evidence of this item ...
    const s2 = await newSession(d.u);
    const [far] = await units(d.u, s2, ['USER']);
    assert.equal(await look(d.u, s2) + await look(d.u, d.s) + await look(d.u, null, [d.thread, d.other]), 0, 'another conversation\'s unit bears on nothing here');
    // ... until it is attributed to a topic the item names (the durable topic of its turn).
    await attributed(d.u, far, d.thread);
    assert.equal(await look(d.u, s2, [randomUUID()]), 0, 'looked at for another topic: not this item');
    assert.equal(await look(d.u, s2, [d.thread]), 1, 'looked at for the topic it names: offered');
    let got = await claim();
    const shown = await scope(d.u, got.work_id, got.token);
    assert.ok(shown.units.some((x) => x.cuId === far.id && x.threadId === d.thread), 'the judge is shown the unit that came to the topic');
    await leaveOpen(d, got);
    assert.deepEqual(await waiting(d), ['STILL_OPEN', 1, []]);
    // A consolidation of the topic the LIVE reading named concludes with a revision: the item is offered at that settlement.
    await setMode(d.u, 'CONSOLIDATION', 'ACTIVE');
    assert.equal((await enqueue(d.u, { scopeKind: 'TOPIC', scopeId: d.other, sessionId: s2, trigger: 'SIGNAL', signals: ['STATED_FACT'] }))[0], 'ENQUEUED');
    got = await claim();
    assert.deepEqual([got?.scope_kind, got?.scope_id], ['TOPIC', d.other]);
    // ... a settlement that concluded nothing is no evidence:
    await control(async () => {
      assert.equal(await settle(d.u, got.work_id, got.token, 'DONE', 'UNDERSTOOD_NOTHING_NEW'), 'DONE');
      assert.deepEqual(await waiting(d), ['STILL_OPEN', 1, []], 'a consolidation that changed nothing offers nothing');
    });
    const ev = await evidence(d.u, 'CONSOLIDATION', [ref(d.earlier)], d.other);
    await revise(d.u, 'CONSOLIDATION', { kind: 'NAME', threadId: d.other, nameText: 'اسم بعد المراجعة', evidenceItemId: ev, basisRevisionId: await headOf(d.other) });
    assert.equal(await settle(d.u, got.work_id, got.token, 'DONE', 'KNOWLEDGE_CHANGED'), 'DONE');
    assert.deepEqual(await waiting(d), ['OPEN', 2, OFFERED(d)], 'what the consolidation concluded about a named topic is new evidence');
    await endCall(d.x);
  });
}

async function staleItems(report) {
  await report.section('R3 a stale item is re-based on the current world at its work\'s settlement, offered once, and can then be decided', async () => {
    const d = await disagreement();
    const u = d.u;
    const decisionOf = (revision) => ({ verdict: 'LIVE_ADOPTED', reasonCode: 'LIVE_CLEARER', revisions: [revision] });
    // The durable understanding moves after the detection: the turn's unit is re-attributed (to the topic it is in), and
    // the person's world version moves.
    const ev = await evidence(u, 'RECONCILIATION', [ref(d.unit)], d.other);
    const move = async () => revisionOf('RECONCILIATION', { kind: 'REATTRIBUTION', threadId: d.other, subjectCuId: d.unit.id, evidenceItemId: ev, basisRevisionId: await headOf(d.other) });
    await attributed(u, d.earlier, d.thread);
    const ev2 = await evidence(u, 'RECONCILIATION', [ref(d.earlier)], d.thread);
    await revise(u, 'RECONCILIATION', { kind: 'REATTRIBUTION', threadId: d.thread, subjectCuId: d.unit.id, evidenceItemId: ev2, basisRevisionId: await headOf(d.thread) });
    await moveIdentityVersion(u);
    const basis = d.it.basis;
    assert.notEqual(await versionOf(u), basis, 'the version moved since the detection');
    assert.deepEqual(await decideItem(u, d.it.id, d.got.token, decisionOf(await move())), ['STALE', 'STALE'], 'computed on the world of the detection: refused');
    let it = await itemOf(d.it.id);
    assert.deepEqual([it.state, it.reason_code, it.reconsiderations, it.rebased], ['STILL_OPEN', 'STALE', 0, false]);
    // Its work is settled: the item is re-based and offered - once.
    assert.equal(await settle(u, d.got.work_id, d.got.token, 'DONE', 'NOT_YET_CLEAR'), 'DONE');
    it = await itemOf(d.it.id);
    assert.deepEqual([it.state, it.reason_code, it.reconsiderations, it.rebased, it.rebased_later, it.basis], ['OPEN', null, 1, true, true, await versionOf(u)],
      're-based: the version of now, the instant of now');
    assert.deepEqual(await openWork(u), OFFERED(d));
    assert.equal((await reasonsOf(u)).filter((r) => r === 'RECONSIDERATION_OFFERED').length, 1);
    assert.equal(await look(u, d.s) + await look(u, null, [], true), 0, 'offered once');
    const got = await claim();
    assert.equal(got?.scope_id, d.it.id);
    // N2 NEGATIVE CONTROL: the stale rule still reading the detection's instant refuses the re-based item for ever.
    await control(async () => {
      // RE-ANCHORED by Stage 6A (0304; declared): the basis is also the instant the worker read the world (the disagreements of a call are decided together).
      const basis = (await one('SELECT pg_get_functiondef($1::regprocedure) d', [DECIDE])).d.includes('GREATEST(v_item.read_at, ')
        ? 'GREATEST(v_item.read_at, v_item.rebased_at, v_item.detected_at)' : 'COALESCE(v_item.rebased_at, v_item.detected_at)';
      await rewrite(DECIDE, `> ${basis}`, '> v_item.detected_at', DEFAULT_BOUND + 1);
      assert.deepEqual(await decideItem(u, d.it.id, got.token, decisionOf(await move())), ['STALE', 'STALE'], 'weakened: re-basing changed nothing');
    });
    // As declared: the same decision, made on the current world, is applied.
    const revision = await move();
    assert.deepEqual(await decideItem(u, d.it.id, got.token, decisionOf(revision)), ['APPLIED', 'LIVE_ADOPTED']);
    it = await itemOf(d.it.id);
    assert.deepEqual([it.state, it.revision_ids], ['LIVE_ADOPTED', [revision.revisionId]]);
    assert.equal(await settle(u, got.work_id, got.token, 'DONE', 'KNOWLEDGE_CHANGED'), 'DONE');
    assert.deepEqual(await waiting(d), ['LIVE_ADOPTED', 1, []], 'a decided item is never offered again');
    // ... and a newer assertion written AFTER the re-basing still makes a decision stale (A1-L4 holds on the new basis).
    await endCall(d.x);

    // A STALE refusal about a topic the item does NOT name (no evidence of its own) is offered again all the same.
    const e = await disagreement();
    const [side] = await units(e.u, await newSession(e.u), ['USER']);
    const third = await topic(e.u, side.s, side);
    const ev3 = await evidence(e.u, 'RECONCILIATION', [ref(e.unit)], third);
    const name = async (text) => revisionOf('RECONCILIATION', { kind: 'NAME', threadId: third, nameText: text, evidenceItemId: ev3, basisRevisionId: await headOf(third) });
    await moveIdentityVersion(e.u);
    await revise(e.u, 'RECONCILIATION', await name('اسم أحدث'));
    const seen = (await itemOf(e.it.id)).evidence_seen;
    assert.equal(await evidenceOf(e.it.id), seen, 'the third topic is not the item\'s: its evidence did not grow');
    assert.deepEqual(await decideItem(e.u, e.it.id, e.got.token, decisionOf(await name('اسم مقترح'))), ['STALE', 'STALE']);
    assert.equal(await settle(e.u, e.got.work_id, e.got.token, 'DONE', 'NOT_YET_CLEAR'), 'DONE');
    assert.deepEqual(await waiting(e), ['OPEN', 1, OFFERED(e)]);
    const again = await claim();
    assert.deepEqual(await decideItem(e.u, e.it.id, again.token, decisionOf(await name('اسم مقترح'))), ['APPLIED', 'LIVE_ADOPTED']);
    await endCall(e.x);
  });

  await report.section('R3b a newer assertion written after the re-basing still makes the decision stale: A1-L4 holds on the new basis', async () => {
    const d = await disagreement();
    const u = d.u;
    await leaveOpen(d);
    await units(u, d.s, ['USER']);
    assert.equal(await look(u, d.s), 1);
    const got = await claim();
    const ev = await evidence(u, 'RECONCILIATION', [ref(d.unit)], d.thread);
    const name = async (text) => revisionOf('RECONCILIATION', { kind: 'NAME', threadId: d.thread, nameText: text, evidenceItemId: ev, basisRevisionId: await headOf(d.thread) });
    await moveIdentityVersion(u);
    await revise(u, 'RECONCILIATION', await name('اسم أحدث'));
    assert.deepEqual(await decideItem(u, d.it.id, got.token, { verdict: 'LIVE_ADOPTED', reasonCode: 'LIVE_CLEARER', revisions: [await name('اسم مقترح')] }), ['STALE', 'STALE']);
    assert.equal((await one('SELECT name_text n FROM cognition_private.understanding_name_at_v1($1, $2, NULL, NULL)', [u, d.thread])).n, 'اسم أحدث', 'the newer assertion stands');
    await endCall(d.x);
  });
}

async function bound(report) {
  /** One round: new evidence, the offer, the claim, left open, settled. Answers what the look offered. */
  const round = async (d) => {
    await units(d.u, d.s, ['USER']);
    const offered = await look(d.u, d.s);
    if (offered === 0) return 0;
    const got = await claim();
    assert.equal(got?.scope_id, d.it.id);
    await leaveOpen(d, got);
    return offered;
  };

  await report.section('R4 the bound: the last reconsideration left open ends the item UNRESOLVED with its record; nothing reopens it; an item costs bound + 1 work rows', async () => {
    // The default bound, counted: bound offers, then the end.
    const d = await disagreement();
    await leaveOpen(d);
    const n = await boundOf();
    for (let i = 1; i <= n; i += 1) {
      assert.equal((await itemOf(d.it.id)).state, 'STILL_OPEN', `still waiting before offer ${i}`);
      assert.equal(await round(d), 1, `offer ${i} of ${n}`);
    }
    // The settlement of the last offer's work found the item open with its reconsiderations used up.
    let it = await itemOf(d.it.id);
    assert.deepEqual([it.state, it.reason_code, it.reconsiderations], ['UNRESOLVED', 'RECONSIDERATION_BOUND_REACHED', n]);
    assert.deepEqual((await recordsOf(d.u, 'RECONCILIATION')).at(-1), ['RECONCILIATION', 'ACTIVE', 'NO_CHANGE', 'RECONSIDERATION_BOUND_REACHED']);
    const reasons = await reasonsOf(d.u);
    assert.deepEqual([reasons.filter((r) => r === 'RECONSIDERATION_OFFERED').length, reasons.filter((r) => r === 'RECONSIDERATION_BOUND_REACHED').length], [n, 1]);
    assert.equal(await workRowsOf(d.u, d.it.id), n + 1, 'the first judgement and one row per reconsideration: never more');
    assert.deepEqual(await backlog(d.u), [['UNRESOLVED', 'RECONSIDERATION_BOUND_REACHED', 1, n]], 'the end is readable, not dropped');
    // Terminal: more evidence offers nothing and records nothing.
    const records = await allRecords(d.u);
    assert.equal(await round(d), 0);
    assert.equal(await look(d.u, null, [], true), 0);
    assert.deepEqual([(await itemOf(d.it.id)).state, await openWork(d.u), await allRecords(d.u), await workRowsOf(d.u, d.it.id)], ['UNRESOLVED', [], records, n + 1]);
    await endCall(d.x);

    // The operator's bound of one: one offer, then the end; a late holder decides nothing.
    await setBound(1);
    try {
      const e = await disagreement();
      await leaveOpen(e);
      await units(e.u, e.s, ['USER']);
      assert.equal(await look(e.u, e.s), 1);
      const got = await claim();
      assert.deepEqual(await decideItem(e.u, e.it.id, got.token, STILL_OPEN), ['NO_CHANGE', 'STILL_OPEN']);
      // N3 NEGATIVE CONTROL: without the bound the item is offered again, and again.
      await control(async () => {
        await rewrite(RECONSIDER, 'ELSIF v_item.reconsiderations >= v_bound THEN', 'ELSIF false THEN');
        assert.equal(await settle(e.u, got.work_id, got.token, 'DONE', 'NOT_YET_CLEAR'), 'DONE');
        await units(e.u, e.s, ['USER']);
        assert.equal(await look(e.u, e.s), 1, 'weakened: offered beyond the bound');
        assert.equal((await itemOf(e.it.id)).reconsiderations, 2);
      });
      assert.equal(await settle(e.u, got.work_id, got.token, 'DONE', 'NOT_YET_CLEAR'), 'DONE');
      it = await itemOf(e.it.id);
      assert.deepEqual([it.state, it.reason_code, it.reconsiderations, await openWork(e.u)], ['UNRESOLVED', 'RECONSIDERATION_BOUND_REACHED', 1, []]);
      assert.deepEqual(await decideItem(e.u, e.it.id, got.token, STILL_OPEN), ['NOT_HOLDER', null], 'its work is settled: nobody holds it');
      await endCall(e.x);
    } finally { await setBound(DEFAULT_BOUND); }
  });

  await report.section('R5 SUPERSEDED: the durable reading came to name the live reading\'s topic - the item ends with its record; nothing is offered', async () => {
    const d = await disagreement();
    // An item in the queue is not judged here: its holder is.
    await attributed(d.u, d.unit, d.other);
    assert.equal(await look(d.u, d.s), 0);
    assert.equal((await itemOf(d.it.id)).state, 'OPEN', 'in the queue: left to its holder');
    await leaveOpen(d);
    // The settlement looked: the turn's durable topics now include the live reading's topic.
    const it = await itemOf(d.it.id);
    assert.deepEqual([it.state, it.reason_code, it.reconsiderations, await openWork(d.u)], ['SUPERSEDED', 'DISAGREEMENT_GONE', 0, []]);
    assert.deepEqual((await recordsOf(d.u, 'RECONCILIATION')).at(-1), ['RECONCILIATION', 'ACTIVE', 'NO_CHANGE', 'DISAGREEMENT_GONE']);
    await units(d.u, d.s, ['USER']);
    assert.equal(await look(d.u, d.s), 0, 'terminal');
    assert.deepEqual(await backlog(d.u), [['SUPERSEDED', 'DISAGREEMENT_GONE', 1, 0]]);
    await endCall(d.x);
  });
}

async function stopped(report) {
  await report.section('R6 HELD stops it and the release looks once; a pause stops it; a mode other than ACTIVE stops it', async () => {
    // HELD
    const d = await disagreement();
    await leaveOpen(d);
    await setMode(d.u, 'RECONCILIATION', 'HELD');
    await units(d.u, d.s, ['USER']);
    const records = await allRecords(d.u);
    for (let i = 0; i < DEFAULT_BOUND; i += 1) assert.equal(await look(d.u, d.s) + await look(d.u, null, [], true), 0, 'HELD: nothing is offered');
    assert.deepEqual([await waiting(d), await allRecords(d.u)], [['STILL_OPEN', 0, []], records], 'HELD: no work, no record, the item kept');
    // The operator's release: what arrived under the hold is looked at, once.
    await setMode(d.u, 'RECONCILIATION', 'ACTIVE');
    assert.deepEqual(await waiting(d), ['OPEN', 1, OFFERED(d)]);
    assert.equal(await look(d.u, null, [], true), 0);
    await endCall(d.x);

    // A release with nothing new offers nothing.
    const e = await disagreement();
    await leaveOpen(e);
    await setMode(e.u, 'RECONCILIATION', 'HELD');
    await setMode(e.u, 'RECONCILIATION', 'ACTIVE');
    assert.deepEqual(await waiting(e), ['STILL_OPEN', 0, []]);
    // SHADOW decides nothing: nothing is offered.
    await units(e.u, e.s, ['USER']);
    await setMode(e.u, 'RECONCILIATION', 'SHADOW');
    assert.equal(await look(e.u, e.s), 0, 'SHADOW: nothing is offered');
    await setMode(e.u, 'RECONCILIATION', 'ACTIVE');
    // A pause: analysis is not permitted - nothing is offered; after it, the evidence is still new.
    await pause(e.u);
    assert.equal(await look(e.u, e.s), 0, 'paused: nothing is offered');
    assert.deepEqual(await waiting(e), ['STILL_OPEN', 0, []]);
    assert.equal(await resume(e.u), 'RESUMED');
    assert.equal(await look(e.u, e.s), 1, 'permitted again: the unseen evidence counts');
    await endCall(e.x);
  });

  await report.section('R7 LEGACY: no item, no row, no effect - the reconsideration, the commit\'s trigger and the backlog', async () => {
    const u = await granted();
    const s = await newSession(u);
    const [u1, u2] = await units(u, s, ['USER', 'USER']);
    const t = await topic(u, s, u1);
    const before = await count(`SELECT (SELECT count(*) FROM cognition_private.reconciliation_items WHERE user_id = $1)
        + (SELECT count(*) FROM cognition_private.consolidation_work WHERE user_id = $1) + (SELECT count(*) FROM cognition_private.decision_records WHERE user_id = $1)`, [u]);
    assert.equal(await look(u, s, [t]) + await look(u, null, [], true), 0);
    // The commit's trigger fires for a LEGACY person's unit results as for anybody's - and does nothing.
    await control(async () => {
      await q(`ALTER TABLE public.conversation_thread_semantic_unit_results ENABLE ALWAYS TRIGGER ${UNIT_RESULTS_TRIGGER}`);
      await q("SET LOCAL session_replication_role = 'replica'");
      await q(UNIT_RESULT, [u2.id, u, s, u2.sp, await focusOf(t), t]);
      assert.equal(await count('SELECT count(*) FROM public.conversation_thread_semantic_unit_results WHERE cu_id = $1', [u2.id]), 1, 'the unit result is written');
      assert.equal(await count(`SELECT (SELECT count(*) FROM cognition_private.reconciliation_items WHERE user_id = $1)
          + (SELECT count(*) FROM cognition_private.consolidation_work WHERE user_id = $1) + (SELECT count(*) FROM cognition_private.decision_records WHERE user_id = $1)`, [u]), before);
    });
    assert.deepEqual(await backlog(u), []);
    assert.equal(await count('SELECT count(*) FROM cognition_private.reconciliation_items WHERE user_id = $1', [u]), 0);
  });
}

async function triggers(report) {
  await report.section('T1 unit results committed -> the item is offered; a failing reconsideration fails neither the commit nor a settlement', async () => {
    const d = await disagreement();
    await leaveOpen(d);
    const [later] = await units(d.u, d.s, ['USER']);
    assert.deepEqual(await waiting(d), ['STILL_OPEN', 0, []], 'the unit alone (no unit result yet) triggered nothing');
    const focus = await focusOf(d.thread);
    // The commit of its unit result (the fixture's row is written around the other triggers, with this one enabled).
    await control(async () => {
      await q(`ALTER TABLE public.conversation_thread_semantic_unit_results ENABLE ALWAYS TRIGGER ${UNIT_RESULTS_TRIGGER}`);
      await q("SET LOCAL session_replication_role = 'replica'");
      await q(UNIT_RESULT, [later.id, d.u, d.s, later.sp, focus, d.thread]);
      assert.deepEqual(await waiting(d), ['OPEN', 1, OFFERED(d)], 'the commit of unit results offered the item');
    });
    // A reconsideration that fails: the unit result is committed all the same, and so is a settlement.
    await control(async () => {
      await rewrite(RECONSIDER, '  -- A LEGACY person has no item: nothing is locked, nothing is read further.\n', "  RAISE EXCEPTION 'VERIFY_0275_FAILURE';\n");
      await assert.rejects(() => look(d.u, d.s), /VERIFY_0275_FAILURE/u, 'the weakening landed: the reconsideration fails');
    });
    await control(async () => {
      await rewrite(RECONSIDER, '  -- A LEGACY person has no item: nothing is locked, nothing is read further.\n', "  RAISE EXCEPTION 'VERIFY_0275_FAILURE';\n");
      await q(`ALTER TABLE public.conversation_thread_semantic_unit_results ENABLE ALWAYS TRIGGER ${UNIT_RESULTS_TRIGGER}`);
      await q("SET LOCAL session_replication_role = 'replica'");
      await q(UNIT_RESULT, [later.id, d.u, d.s, later.sp, focus, d.thread]);
      assert.equal(await count('SELECT count(*) FROM public.conversation_thread_semantic_unit_results WHERE cu_id = $1', [later.id]), 1, 'the commit stands');
      assert.deepEqual(await waiting(d), ['STILL_OPEN', 0, []], 'nothing was offered; the evidence is still unseen');
      await q("SET LOCAL session_replication_role = 'origin'");
      await setMode(d.u, 'CONSOLIDATION', 'ACTIVE');
      assert.equal((await enqueue(d.u, { scopeKind: 'ITEM', scopeId: later.turn, sessionId: d.s, trigger: 'OWED', signals: [] }))[0], 'ENQUEUED');
      const got = await claim();
      assert.equal(await settle(d.u, got.work_id, got.token, 'DONE', 'UNDERSTOOD_NOTHING_NEW'), 'DONE', 'the settlement stands');
    });
    // As declared, the same settlement of a consolidation of the item's conversation offers it (the unseen unit).
    await setMode(d.u, 'CONSOLIDATION', 'ACTIVE');
    assert.equal((await enqueue(d.u, { scopeKind: 'ITEM', scopeId: later.turn, sessionId: d.s, trigger: 'OWED', signals: [] }))[0], 'ENQUEUED');
    const got = await claim();
    assert.deepEqual([got?.scope_kind, got?.scope_id], ['ITEM', later.turn]);
    assert.equal(await settle(d.u, got.work_id, got.token, 'DONE', 'UNDERSTOOD_NOTHING_NEW'), 'DONE');
    assert.deepEqual(await waiting(d), ['OPEN', 1, OFFERED(d)]);
    await endCall(d.x);
  });
}

async function hearing(report) {
  const SPANS = [[0, cp(T1)], [0, 6], [7, 11], [4, 9], [12, 17], [18, 22]];
  await report.section('H1 the scope read answers each unit\'s turn and its committed hearing: the summary\'s verdict, the rule computed independently; written and gone are not doubtful', async () => {
    await putAside();
    const u = await granted({ INTERPRETATION: 'SHADOW', CONSOLIDATION: 'ACTIVE' });
    const s = await newSession(u);
    /** The units of one turn as an ITEM consolidation reads them; `during` runs while the work is held. */
    const readItem = async (turn, during = async () => undefined) => {
      assert.equal((await enqueue(u, { scopeKind: 'ITEM', scopeId: turn, sessionId: s, trigger: 'OWED', signals: [] }))[0], 'ENQUEUED');
      const got = await claim();
      assert.deepEqual([got?.scope_kind, got?.scope_id], ['ITEM', turn]);
      const read = await scope(u, got.work_id, got.token);
      await during(got);
      assert.equal(await settle(u, got.work_id, got.token, 'DONE', 'UNDERSTOOD_NOTHING_NEW'), 'DONE');
      return read.units;
    };
    const map = T1_MAP();
    const verdicts = SPANS.map((span) => doubtful(map, span));
    assert.ok(verdicts.includes(true) && verdicts.includes(false), 'the spans cover both verdicts');
    let note = null;
    let noteIds = [];
    for (const t of [await callTurn(u, s, T1), await voiceNote(u, s, T1)]) {
      assert.equal((await recordMap(u, t, map)).outcome, 'RECORDED');
      const ids = await cut(u, s, t.turn, T1, SPANS, t.modality);
      const committed = await rows('SELECT unit_id, doubtful_count FROM cognition_private.unit_hearing_confidences WHERE unit_id = ANY($1::uuid[])', [ids]);
      assert.equal(committed.length, ids.length, 'every voice unit has its committed summary');
      const read = await readItem(t.turn, async (got) => {
        // N4 NEGATIVE CONTROL: the units read without the summary's verdict - no unit is doubtful.
        await control(async () => {
          await rewrite(UNITS, 'COALESCE((SELECT h.doubtful_count > 0 FROM', 'COALESCE((SELECT false AND h.doubtful_count > 0 FROM');
          assert.ok(!(await scope(u, got.work_id, got.token)).units.some((x) => x.hearingDoubtful), 'weakened: doubtful hearing is hidden from the consolidation');
        });
      });
      assert.deepEqual(read.map((x) => x.cuId).sort(), [...ids].sort());
      for (const [i, id] of ids.entries()) {
        const x = read.find((r) => r.cuId === id);
        const c = committed.find((r) => r.unit_id === id);
        assert.deepEqual([x.hearingDoubtful, x.turnId, x.speaker], [verdicts[i], t.turn, 'USER'], `${t.modality} span ${SPANS[i]}: the rule, computed independently`);
        assert.equal(x.hearingDoubtful, c.doubtful_count > 0, `${t.modality} span ${SPANS[i]}: the committed summary's own verdict`);
      }
      // The governed reader of committed hearing (0239) says the same of them.
      const governed = await server('SELECT unit_id, doubtful_count FROM public.server_read_unit_hearing_v1($1, $2)', [u, ids]);
      assert.deepEqual(governed.map((r) => [r.unit_id, r.doubtful_count > 0]).sort(), read.map((x) => [x.cuId, x.hearingDoubtful]).sort());
      if (t.kind === 'VOICE_NOTE') { note = t; noteIds = ids; }
    }
    // A written unit is not doubtful (it has no summary at all).
    const w = await textTurn(u, s, 'كلام مكتوب بوضوح');
    const [wid] = await cut(u, s, w.turn, w.text, [[0, cp(w.text)]], 'TEXT');
    assert.equal(await count('SELECT count(*) FROM cognition_private.unit_hearing_confidences WHERE unit_id = $1', [wid]), 0);
    assert.deepEqual((await readItem(w.turn)).map((x) => [x.cuId, x.hearingDoubtful, x.turnId]), [[wid, false, w.turn]]);
    // A Voice Note whose recording is gone keeps no usable hearing (0239's read fence): its units read as not doubtful.
    await control(async () => {
      await q("SET LOCAL session_replication_role = 'replica'");
      await q("UPDATE voice_private.recordings SET recording_state = 'EXPIRED', terminal_at = clock_timestamp() WHERE id = $1", [note.recording]);
      await q("SET LOCAL session_replication_role = 'origin'");
      assert.deepEqual(await server('SELECT unit_id FROM public.server_read_unit_hearing_v1($1, $2)', [u, noteIds]), [], 'the governed reader refuses it');
      const gone = await readItem(note.turn);
      assert.deepEqual([gone.length, gone.some((x) => x.hearingDoubtful)], [noteIds.length, false], 'the recording gone: no hearing of it is supplied');
    });
  });
}

// ----------------------------------------------------------------------------------------------------- erasure, cleanup
const cognitionRows = (ids) => count(`SELECT (SELECT count(*) FROM cognition_private.consolidation_work WHERE user_id = ANY($1::uuid[]))
    + (SELECT count(*) FROM cognition_private.reconciliation_items WHERE user_id = ANY($1::uuid[]))
    + (SELECT count(*) FROM cognition_private.decision_records WHERE user_id = ANY($1::uuid[]))
    + (SELECT count(*) FROM cognition_private.activation_modes WHERE user_id = ANY($1::uuid[]))
    + (SELECT count(*) FROM cognition_private.understanding_revisions WHERE user_id = ANY($1::uuid[]))
    + (SELECT count(*) FROM cognition_private.evidence_items WHERE user_id = ANY($1::uuid[]))
    + (SELECT count(*) FROM cognition_private.heard_word_maps WHERE user_id = ANY($1::uuid[]))
    + (SELECT count(*) FROM cognition_private.unit_hearing_confidences WHERE user_id = ANY($1::uuid[]))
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

/** VERIFY_DEBUG=1 prints a failing scenario's whole error (the report keeps one line). */
function verbose(report) {
  const inner = report.section.bind(report);
  report.section = (name, body) => inner(name, async () => {
    try { return await body(); } catch (e) { if (process.env.VERIFY_DEBUG) console.error(name, e); throw e; }
  });
  return report;
}

runVerifier('0275', async (setStage) => {
  await a.connect(); await b.connect();
  await q("SET lock_timeout = '20s'"); await q("SET statement_timeout = '120s'");
  await b.query("SET lock_timeout = '20s'");
  const report = verbose(createScenarioReport('0275', {
    query: q,
    restore: async () => {
      await q('ROLLBACK').catch(() => undefined); await q('RESET ROLE').catch(() => undefined); await q("SET statement_timeout = '120s'").catch(() => undefined);
      await setBound(DEFAULT_BOUND).catch(() => undefined);
    },
  }));
  setStage('catalogue'); await catalogue(report);
  setStage('open items'); await openItems(report);
  setStage('stale items'); await staleItems(report);
  setStage('the bound'); await bound(report);
  setStage('stopped'); await stopped(report);
  setStage('triggers'); await triggers(report); await closeLiveGate();
  setStage('hearing'); await hearing(report);
  setStage('erasure');
  await report.section('E1 the account erasure removes every row of the persons - reconsidered items, their work and their records', async () => {
    const left = await count('SELECT count(*) FROM cognition_private.reconciliation_items WHERE reconsiderations > 0 AND user_id = ANY($1::uuid[])', [committedUsers]);
    assert.ok(left >= 2 && committedUsers.length >= 2, 'the run left reconsidered items to erase');
    const ids = [...committedUsers];
    await erase();
    assert.equal(await cognitionRows(ids), 0);
    await removeText();
  });
  report.print();
  report.assertAllPassed();
}, async () => {
  try {
    await q('ROLLBACK').catch(() => undefined); await closeLiveGate().catch(() => undefined);
    await setBound(DEFAULT_BOUND).catch(() => undefined);
    await erase('cleanup'); await removeText();
  } finally {
    await a.end().catch(() => undefined); await b.end().catch(() => undefined);
  }
});
