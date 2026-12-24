// Real-PostgreSQL verifier for migration 0252 (INTEL-SEMANTIC-REVIEW-01, ARC 1 stage 1, WP1.6): the HELD SEMANTICS of the
// Product Owner's DEC-10 and DEC-03, and DEC-08 (technical data recorded during a pause never becomes analysis).
// Synthetic data only: no provider is called and no text of any real conversation exists in this file.
//
//   C0  catalogue: the internals belong to no application role; the owed-evidence trigger AFTER INSERT on the person's turns
//       (USER only); the counted edits in place and every earlier edit of the touched functions kept (0236's inline fence,
//       0239's reader fences)
//   L1  LEGACY and SHADOW keep the present writer: the exchange chain's interpretation, ANDEEL's name and a generated
//       Reading are written exactly as before, and nothing is owed (a LEGACY person writes no decision record at all)
//   L2  ACTIVE stops the present writer of THAT responsibility only (§9.3): the interpretation of an exchange is refused
//       (DISCARD_LEGACY_WRITER_STOPPED) and its units commit with the provider-free uncertain outcome; ANDEEL's name is
//       DISCARDED; a generated Reading is written while READING_FORMATION is LEGACY and refused once it is HELD; the
//       person's own Memory act is never stopped
//   H1  DEC-10 a/b: ACTIVE -> HELD (DEC-03's automatic hold, three failures): the faulty writer stops (0238's writer records
//       HELD_OWED and writes nothing) and the LEGACY WRITER DOES NOT RESUME (interpretation refused, name DISCARDED) -
//       neither while HELD nor after the conversation goes on
//   H2  DEC-10 c: reading correct, permitted knowledge continues: the personal world, the topic page, the reply's Reading
//       context, the read filters and the current projection answer exactly the same under LEGACY, ACTIVE and HELD
//   H3  DEC-10 d: corrections, deletions and consents are kept: the person's rename and Memory correction made before
//       the hold stay in force; while HELD the person renames again, deletes a topic (suppression and erasure complete)
//       and pauses / resumes; after recovery every one of them is still in force and the deleted topic stays deleted
//   H4  DEC-10 e: owed work is not lost: every turn of the person committed while HELD is owed (EVIDENCE_OWED, per HELD
//       responsibility, never ANDEEL's turns, never for a LEGACY person); after the operator's recovery it is offered
//       oldest first, once, beside the failed items, and settled by its processing
//   H5  DEC-10 f: the conversation is not disrupted: under HELD the text path's own commands commit the exchange, the
//       reply and their units (the provider-free completion); the refusal carries 0236's identity, which the API treats as
//       terminal (never retried)
//   D1  DEC-03: three failures within one hour hold (the default), per person and responsibility; the operator sets
//       another number (five) and it is honoured; failures of another responsibility hold nothing here
//   D2  DEC-03 safe recovery: no service_role function leaves HELD; the operator act does; the count restarts (the old
//       failures do not re-hold); the owed work recorded before the recovery is all offered and processed once
//   D3  owed work survives the 90-day retention prune while it is owed; once settled it ages out as before; other
//       records are pruned as before
//   P1  DEC-08: a unit committed during a pause keeps its hearing summary (evidence) but it is never supplied for
//       interpretation, during the pause or after it ends; units of permitted turns are supplied as before
//   P2  DEC-08: a turn committed during a pause is never owed, even while HELD; a late result resting on it after the
//       pause ended is discarded by the 0236 fence (DISCARD_NOT_PERMITTED)
//   N1  NEGATIVE CONTROL: the write fence without the legacy stop - the present writer writes under HELD
//   N2  NEGATIVE CONTROL: the inline fence without the legacy stop - ANDEEL's name is recorded under HELD
//   N3  NEGATIVE CONTROL: without the owed-evidence trigger - a turn committed while HELD is owed by nobody (lost)
//   N4  NEGATIVE CONTROL: the prune without its exemption - unsettled owed work older than 90 days is deleted
//   N5  NEGATIVE CONTROL: the hearing reader without the DEC-08 exclusion - the paused unit's hearing is supplied
//   E1  the account erasure removes every row of the persons; the policy is back at its default; nothing remains
import './before-one-path.mjs'; // 0304 (declared): a person as they stood before the one path began with the agreement
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import process from 'node:process';
import pg from 'pg';
import { createScenarioReport } from './verifier-scenarios.mjs';
import { runVerifier } from './public-runtime-verifier-support.mjs';

const URL_ = process.env.DATABASE_URL;
const a = new pg.Client({ connectionString: URL_ }); // the owner: fixtures, operator acts, the present writers
const b = new pg.Client({ connectionString: URL_ }); // the person's commands (service_role)
const q = (sql, v = []) => a.query(sql, v);
const rows = async (sql, v = []) => (await a.query(sql, v)).rows;
const one = async (sql, v = []) => (await rows(sql, v))[0];
const count = async (sql, v = []) => Number((await one(`SELECT (${sql}) AS n`, v)).n);
const committedUsers = [];
const TEXT_VERSION = 'COGNITIVE_ANALYSIS_V9251';
let textInstalled = false;
const STOP = 'cognition_private.legacy_writer_stopped_v1(uuid,text)';
const OWED_TRIGGER_FN = 'cognition_private.record_held_evidence_owed_v1()';
const FENCE = 'cognition_private.knowledge_write_fence_v1()';
const INLINE = 'cognition_private.thread_understanding_fence_v1(uuid,uuid,uuid,integer,jsonb)';
const HEARING = 'public.server_read_unit_hearing_v1(uuid,uuid[])';
const PRUNE = 'public.server_prune_cognitive_decisions_v1(integer)';

// ------------------------------------------------------------------------------------------------------------ helpers
async function server(sql, v = [], c = a) {
  await c.query('SET ROLE service_role');
  try { return (await c.query(sql, v)).rows; } finally { await c.query('RESET ROLE').catch(() => undefined); }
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
/** The refusal of a stopped present writer (0252), or of the 0236 fence with `detail`; nothing it began is kept. */
async function refused(work, detail = 'DISCARD_LEGACY_WRITER_STOPPED') {
  let error = null;
  try { await work(); } catch (e) { error = e; }
  await q('ROLLBACK').catch(() => undefined);
  assert.deepEqual([error?.code, error?.message, error?.detail], ['PT409', 'COGNITION_KNOWLEDGE_DISCARDED', detail], `refused with 0236's identity (${detail})`);
}
/** In-place disablement for a negative control: the live definition rewritten inside the caller's transaction. */
async function rewrite(fn, from, to) {
  const body = (await one('SELECT pg_get_functiondef($1::regprocedure) d', [fn])).d;
  assert.equal(body.split(from).length - 1, 1, `${fn}: the control's edit matches once`);
  await q(body.replace(from, () => to));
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
async function granted() {
  await installText();
  const u = await person();
  assert.equal((await command('server_grant_cognitive_consent_v1', u, [TEXT_VERSION])).rows[0].outcome, 'GRANTED');
  return u;
}
const pause = async (u) => assert.equal((await command('server_pause_cognitive_analysis_v1', u)).rows[0].outcome, 'PAUSED');
const resume = async (u) => assert.equal((await command('server_resume_cognitive_analysis_v1', u)).rows[0].outcome, 'RESUMED');
const suppress = async (u, kind, ids) => (await command('server_suppress_cognitive_subjects_v1', u, [kind, ids])).rows[0].outcome;
async function newSession(u) {
  const id = randomUUID();
  await q("INSERT INTO public.conversation_sessions (id, user_id, status, channel) VALUES ($1, $2, 'ACTIVE', 'TEXT')", [id, u]);
  return id;
}
/** Committed units, one turn each, numbered on from the session's clock; the turns are inserted with their triggers. */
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
/** A topic established at `unit` with a Home (written around the triggers, committed: an earlier, LEGACY understanding). */
async function topic(u, s, unit) {
  const [id, focus, handle] = [randomUUID(), randomUUID(), randomUUID()];
  await replica(async () => {
    await q(`INSERT INTO public.conversation_emerging_focuses (id, user_id, session_id, grounding_handle_id, started_cu_id, started_sp, started_event_sequence)
             VALUES ($1, $2, $3, $4, $5, $6, 1)`, [focus, u, s, handle, unit.id, unit.sp]);
    await q(`INSERT INTO public.conversation_threads (id, user_id, grounding_emerging_focus_id, established_session_id, established_cu_id, established_sp,
               established_event_sequence, establishment_path) VALUES ($1, $2, $3, $4, $5, $6, 2, 'TE-01')`, [id, u, focus, s, unit.id, unit.sp]);
    await q(`INSERT INTO public.conversation_thread_homes (thread_id, home_anchor_id, user_id, address_scheme, placement_x, placement_y, placement_attempt,
               placement_base_x, placement_base_y, world_fingerprint, origin_fingerprint, placement_engine_version, established_session_id, established_cu_id,
               established_sp, established_event_sequence)
             VALUES ($1, gen_random_uuid(), $2, 'QANDEEL_OSDAP_V1', $6, 9, 0, $6, 9, decode(repeat('ab', 32), 'hex'), decode(repeat('cd', 32), 'hex'),
                     'canonical-home-placement-engine-v1', $3, $4, $5, 2)`, [id, u, s, unit.id, unit.sp, unit.sp]);
  });
  return id;
}
/** The present writer of a topic row itself (triggers on): an emerging focus at `unit`, the topic's grounding (its handle
 * written before, around the triggers, as an earlier LEGACY row). */
async function handleAt(u, s, unit) {
  const handle = randomUUID();
  await replica(() => q(`INSERT INTO public.conversation_reference_handles (id, user_id, session_id, first_cu_id, first_sp, first_event_sequence)
           VALUES ($1, $2, $3, $4, $5, 1)`, [handle, u, s, unit.id, unit.sp]));
  return handle;
}
async function presentFocus(u, s, unit, handle = null) {
  handle ??= await handleAt(u, s, unit);
  await q(`INSERT INTO public.conversation_emerging_focuses (id, user_id, session_id, grounding_handle_id, started_cu_id, started_sp,
    started_event_sequence) VALUES (gen_random_uuid(), $1, $2, $3, $4, $5, 1)`, [u, s, handle, unit.id, unit.sp]);
}
/** ANDEEL's understanding of a topic through the present writer (its name): RECORDED / ALREADY_RECORDED / DISCARDED. */
const understand = async (u, thread, name, at) =>
  (await server('SELECT public.server_record_thread_semantic_knowledge_v1($1, $2, $3, $4::jsonb, $5, $6, $7) AS o',
    [u, thread, name, '[]', 'probe-understanding-v1', at.s, at.sp]))[0].o;
const rename = (u, thread, alias) => asPerson(u, 'SELECT * FROM public.set_conversation_thread_alias_v1($1, $2)', [thread, alias]);
/** A Reading the analysis generated (SYSTEM_GENERATED: the present Reading writer's row, triggers on). */
const generatedReading = (u, s) => q(`INSERT INTO public.hypotheses (id, user_id, statement, type, domain, scope, origin, status)
    VALUES (gen_random_uuid(), $1, 'synthetic generated reading', 'BEHAVIORAL', 'GENERAL', $2, 'SYSTEM_GENERATED', 'CANDIDATE')`, [u, `CONVERSATION_SESSION:${s}`]);
async function personReading(u, s) {
  const id = randomUUID();
  await q(`INSERT INTO public.hypotheses (id, user_id, statement, type, domain, scope, origin, status) VALUES ($1, $2, 'synthetic reading', 'BEHAVIORAL', 'GENERAL', $3, 'USER_PROPOSED', 'CANDIDATE')`,
    [id, u, `CONVERSATION_SESSION:${s}`]);
  return id;
}
async function bind(u, s, thread, hypothesis, sp) {
  await replica(() => q(`INSERT INTO public.thread_reading_bindings (binding_id, user_id, session_id, thread_id, hypothesis_id, bound_sp, bound_event_sequence, world_version)
           VALUES (gen_random_uuid(), $1, $2, $3, $4, $5, 1, 1)`, [u, s, thread, hypothesis, sp]));
}
/** A Memory written by the person's own act (no post-response owner token: CONTEXT_ONLY, never fenced, never stopped). */
async function memory(u, supersedes = null) {
  const id = randomUUID();
  await q(`INSERT INTO public.memories (id, user_id, scope, type, content, source, confidence, importance, status, supersedes_memory_id)
           VALUES ($1, $2, 'USER', 'PERSONAL_FACT', 'synthetic fixture memory', 'USER_STATED', 0.9, 0.5, 'ACTIVE', $3)`, [id, u, supersedes]);
  return id;
}

// --------------------------------------------------------------- the written exchange through the text path's commands
const ROUTE = ['FAST', 'RUNTIME_ROUTING_V2_FAST_DEFAULT'];
async function exchange(u, s) {
  await q("UPDATE public.conversation_turns SET created_at = created_at - interval '2 days' WHERE user_id = $1", [u]);
  const userTurn = randomUUID();
  const assistantTurn = randomUUID();
  await asPerson(u, 'SELECT * FROM create_user_conversation_turn($1, $2, $3, $4)', [userTurn, s, 'fixture: a written message', null]);
  await server('SELECT * FROM claim_conversation_turn($1, $2, $3, $4, $5)', [s, u, userTurn, ...ROUTE]);
  await server('SELECT * FROM finalize_conversation_turn_v2($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)',
    [s, u, userTurn, assistantTurn, 'fixture: a reply', 'ALLOW', randomUUID(), null, null, null]);
  await q('UPDATE public.conversation_turns SET created_at = clock_timestamp() WHERE id = ANY($1::uuid[])', [[userTurn, assistantTurn]]);
  return { u, s, userTurn, assistantTurn, content: 'fixture: a written message', reply: 'fixture: a reply' };
}
const PROVENANCE = ['cu-anchor-mapper-v1', 'stage-1.2-cu-commitment-v1', 'OPENAI', 'gpt-5-mini', 'cu-segmentation-anchored-v1'];
const FOCUS_PROVENANCE = ['conversational-focus-evaluator-v1', 'stage-1.2-1.3-reference-attention-v1', 'OPENAI', 'gpt-5-mini', 'focus-resolution-anchored-v2', 1];
const THREAD_PROVENANCE = ['thread-establishment-evaluator-v1', 'stage-1.3-thread-establishment-v1', 'OPENAI', 'gpt-5-mini', 'thread-establishment-evidence-path-v1', 1];
const CONTINUITY_PROVENANCE = ['thread-continuity-evaluator-v1', 'stage-1.3-thread-lifecycle-v1', 'OPENAI', 'gpt-5-mini', 'thread-continuity-identity-v1', 1, 'thread-lifecycle-reducer-v1'];
const EXCHANGE_SQL = (() => {
  const jsonb = new Set([6, 7, 8, 9, 10, 13, 14, 15, 16, 17]);
  return `SELECT * FROM public.server_commit_finalized_exchange_v1(${Array.from({ length: 44 }, (_, i) => (jsonb.has(i + 1) ? `$${i + 1}::jsonb` : `$${i + 1}`)).join(',')})`;
})();
function payload(content, unitId, uncertain) {
  return {
    units: [{ unit_id: unitId, span_start: 0, span_end: Array.from(content).length }],
    bundles: [{ unit_id: unitId, functions: [uncertain ? 'FUNCTION_UNRESOLVED' : 'INFORM_REPORT'], sequence_position: 'UNMARKED', target_cu_id: null, references: [],
      claim_attributions: [], attention: { kind: 'NO_INDEPENDENT_FOCUS', reason: uncertain ? 'UNRESOLVED_ATTENTION' : 'INCIDENTAL_OR_SUBORDINATE',
        emerging_focus_id: null, creates_focus: false, grounding_reference_index: null } }],
    threads: [{ unit_id: unitId, decision: 'NO_ESTABLISHMENT', no_establishment_reason: 'NO_INDEPENDENT_FOCUS', emerging_focus_id: null, path: null,
      thread_id: null, home_anchor_id: null, thread_established_event_id: null, evidence: [], explicit_selection_grounding: null, origin_state: 'NONE', origin_thread_ids: [] }],
    lifecycles: [{ unit_id: unitId, outcome: 'NO_THREAD_ACTION', emerging_focus_id: null, thread_id: null, binding_kind: null, focus_binding_id: null,
      identity_evidence: [], prior_identity_evidence: [], candidate_thread_ids: [], lifecycle_transitions: [] }],
    live: [{ unit_id: unitId, effective_kind: 'NONE', effective_ref: null, transition: false, reason_code: null, transition_event_id: null }],
  };
}
/** The written path's commit of one exchange: its interpretation, or (uncertain) the provider-free completion. */
async function commitExchange(e, { uncertain = false } = {}) {
  const u = payload(e.content, randomUUID(), uncertain);
  const r = payload(e.reply, randomUUID(), uncertain);
  const clock = await one('SELECT (SELECT nullif(current_sp, 0) FROM public.session_semantic_clocks WHERE session_id = $1) AS sp', [e.s]);
  const world = await one('SELECT COALESCE((SELECT current_version FROM public.conversation_world_thread_identity_clocks WHERE user_id = $1), 0)::text AS v', [e.u]);
  return (await server(EXCHANGE_SQL, [null, e.s, e.u, e.userTurn, randomUUID(), JSON.stringify(u.units), JSON.stringify(u.bundles), JSON.stringify(u.threads),
    JSON.stringify(u.lifecycles), JSON.stringify(u.live), e.assistantTurn, randomUUID(), JSON.stringify(r.units), JSON.stringify(r.bundles),
    JSON.stringify(r.threads), JSON.stringify(r.lifecycles), JSON.stringify(r.live), ...PROVENANCE, ...FOCUS_PROVENANCE, ...THREAD_PROVENANCE,
    ...CONTINUITY_PROVENANCE, 'live-focus-reducer-v1', clock.sp, world.v]))[0];
}
/** What the exchange left: its turns, its units (evidence) and its interpretations (functions other than the uncertain one). */
const leftBy = (e) => one(`SELECT (SELECT count(*)::int FROM public.conversation_turns t WHERE t.id IN ($1, $2)) AS turns,
    (SELECT count(*)::int FROM public.conversation_units u WHERE u.source_turn_id IN ($1, $2)) AS units,
    (SELECT count(*)::int FROM public.conversation_unit_focus_semantics f JOIN public.conversation_units u ON u.id = f.cu_id
      WHERE u.source_turn_id IN ($1, $2) AND f.functions <> ARRAY['FUNCTION_UNRESOLVED']::text[]) AS interpretations,
    (SELECT count(*)::int FROM public.conversation_unit_focus_semantics f JOIN public.conversation_units u ON u.id = f.cu_id
      WHERE u.source_turn_id IN ($1, $2) AND f.functions = ARRAY['FUNCTION_UNRESOLVED']::text[]) AS uncertain`, [e.userTurn, e.assistantTurn]);

// ------------------------------------------------------------------------------------------ modes, failures, owed work
const setMode = (u, responsibility, mode, reason = 'VERIFY_0252') =>
  q('SELECT * FROM cognition_private.operator_set_activation_mode_v1($1, $2, $3, $4)', [u, responsibility, mode, reason]);
const modeOf = async (u, responsibility = 'INTERPRETATION') => (await server('SELECT mode FROM public.server_activation_mode_v1($1, $2)', [u, responsibility]))[0].mode;
async function fail(u, responsibility = 'INTERPRETATION', mode = 'ACTIVE', item = randomUUID()) {
  const [r] = await server('SELECT decision_id, mode, held FROM public.server_record_cognitive_failure_v1($1, $2::jsonb)',
    [u, JSON.stringify({ responsibility, mode, decisionKind: 'EVIDENCE_ITEM', reasonCode: 'PROVIDER_TIMEOUT', subjectIds: [item] })]);
  return r;
}
const generic = async (u, record) => (await server('SELECT public.server_record_cognitive_decision_v1($1, $2::jsonb) AS id', [u, JSON.stringify(record)]))[0].id;
const owed = async (u, responsibility = 'INTERPRETATION') =>
  server('SELECT decision_id, decision_kind, outcome, subject_ids FROM public.server_owed_cognitive_work_v1($1, $2, 100)', [u, responsibility]);
const owedOf = async (u, responsibility = 'INTERPRETATION') => (await owed(u, responsibility)).map((r) => [r.decision_kind, r.subject_ids[0]]);
const settle = (u, responsibility, kind, subject) => generic(u, { responsibility, mode: 'ACTIVE', decisionKind: kind, outcome: 'APPLIED', subjectIds: [subject] });
const ref = (unit, owner = 'STATED') => ({ cuId: unit.id, owner });
const item = (references, extra = {}) => ({ itemId: randomUUID(), responsibility: 'INTERPRETATION', itemClass: 'KNOWLEDGE', itemKind: 'TOPIC_FACT',
  promptVersion: 'verify-0252-v1', references, ...extra });
const record = async (u, it) => (await server('SELECT outcome, reason_code, item_id FROM public.server_record_evidence_item_v1($1, $2::jsonb)', [u, JSON.stringify(it)]))[0];
const itemsOf = async (u) => (await rows('SELECT id FROM cognition_private.evidence_items WHERE user_id = $1 ORDER BY id', [u])).map((r) => r.id);
const recordsOf = (u, kind) => rows(`SELECT responsibility, mode, outcome, reason_code AS reason, subject_ids, consent_epoch IS NOT NULL AS epoch
    FROM cognition_private.decision_records WHERE user_id = $1 AND decision_kind = $2 ORDER BY recorded_at, responsibility`, [u, kind]);

// ------------------------------------------------------------------------------------------------- the present readers
/** Everything the present readers supply about the person (ids, codes, names' sources; the reads of DEC-10 c). */
async function presentReads(u, s, thread, memories, readings) {
  const [w] = await asPerson(u, 'SELECT threads FROM public.get_user_current_personal_world_v1()');
  const world = (w?.threads ?? []).map((t) => [t.id, t.name?.source ?? null, t.name?.text ?? null]).sort();
  await q('BEGIN');
  const [k] = await asPerson(u, 'SELECT readings FROM public.get_my_thread_knowledge_v2($1, 16, 0, NULL)', [thread]);
  await q('COMMIT');
  const page = (k?.readings ?? []).map((x) => x.id).sort();
  const context = (await asPerson(u, 'SELECT id FROM public.get_my_reading_context_v5($1, NULL, NULL, NULL, NULL, 16)', [s])).map((r) => r.id).sort();
  const filter = async (kind, ids) => (await server('SELECT subject_id FROM public.server_cognition_read_filter_v1($1, $2, $3)', [u, kind, ids])).map((x) => x.subject_id).sort();
  const current = (await server('SELECT * FROM public.server_read_understanding_current_v1($1, $2)', [u, [thread]])).map((r) => JSON.stringify(r));
  return { world, page, context, memories: await filter('MEMORY', memories), readings: await filter('READING', readings), current };
}

// ------------------------------------------------------------------------------------------------------------- hearing
async function hearing(u, unit) {
  await q(`INSERT INTO cognition_private.unit_hearing_confidences (unit_id, user_id, session_id, source_turn_id, source_modality, rule_version, threshold_high,
             word_count, scored_word_count, min_confidence, doubtful_count, high_impact_doubtful_count, boundary_word_count, doubtful_starts, doubtful_ends,
             doubtful_confidences, doubtful_high_impact)
           VALUES ($1, $2, $3, $4, 'LIVE_CALL_SPEECH', 'UNIT_HEARING_V1', 0.85, 2, 2, 0.6, 1, 0, 0, '{0}', '{1}', '{0.6}', '{false}')`, [unit.id, u, unit.s, unit.turn]);
}
const readHearing = async (u, ids) => (await server('SELECT unit_id FROM public.server_read_unit_hearing_v1($1, $2)', [u, ids])).map((r) => r.unit_id).sort();

// ------------------------------------------------------------------------------------------------------------ catalogue
async function catalogue(report) {
  await report.section('C0 catalogue: internals no application role\'s; the owed-evidence trigger; the counted edits in place, earlier edits kept', async () => {
    for (const fn of ['cognition_private.legacy_writer_responsibility_v1(text)', STOP, OWED_TRIGGER_FN]) {
      const r = await one(`SELECT pg_get_userbyid(p.proowner) o, has_function_privilege('service_role', p.oid, 'EXECUTE') s,
        has_function_privilege('authenticated', p.oid, 'EXECUTE') au, has_function_privilege('anon', p.oid, 'EXECUTE') an,
        array_to_string(p.proconfig, ',') cfg FROM pg_proc p WHERE p.oid = $1::regprocedure`, [fn]);
      assert.deepEqual(r, { o: 'postgres', s: false, au: false, an: false, cfg: 'search_path=""' }, fn);
    }
    const trig = await rows(`SELECT t.tgenabled, pg_get_triggerdef(t.oid) def FROM pg_trigger t WHERE NOT t.tgisinternal
      AND t.tgrelid = 'public.conversation_turns'::regclass AND t.tgfoid = $1::regprocedure`, [OWED_TRIGGER_FN]);
    assert.equal(trig.length, 1);
    assert.equal(trig[0].tgenabled, 'O');
    assert.match(trig[0].def, /AFTER INSERT ON public\.conversation_turns FOR EACH ROW WHEN \(\(new\.role = 'USER'::text\)\)/u, 'after the turn commits; the person\'s turns only');
    const src = async (fn) => (await one('SELECT prosrc s FROM pg_proc WHERE oid = $1::regprocedure', [fn])).s;
    const fence = await src(FENCE);
    assert.ok(fence.indexOf('THEN RETURN NEW; END IF;') < fence.indexOf('ISR-01 (0252, DEC-10)'), 'the person\'s own act is exempt before the stop');
    assert.ok(fence.indexOf('DETAIL = v_outcome') < fence.indexOf('DISCARD_LEGACY_WRITER_STOPPED'), 'the stop follows the 0236 fence');
    assert.ok((await src(INLINE)).includes('ISR-01 (0252, DEC-10)'));
    assert.match(await src('public.server_record_thread_semantic_knowledge_v1(uuid,uuid,text,jsonb,text,uuid,integer)'), /ISR-01 \(0236\)[\s\S]*thread_understanding_fence_v1/u, '0236\'s inline fence kept');
    const hearingSrc = await src(HEARING);
    for (const kept of ["IF v_mode NOT IN ('SHADOW', 'ACTIVE') THEN RETURN; END IF;", 'cognition_private.heard_recording_gone_v1(vs.recording_id)',
      "NOT cognition_private.subject_barred_v1(p_user_id, 'UNIT', h.unit_id)", 'ISR-01 (0252, DEC-08)']) assert.ok(hearingSrc.includes(kept), `hearing reader: ${kept}`);
    assert.ok((await src(PRUNE)).includes('ISR-01 (0252, DEC-10)'));
    // The map names only fenced tables of the present path, by the contract's "Replaced" column; the new path's tables none.
    const mapped = await rows(`SELECT DISTINCT t.tgrelid::regclass::text r, cognition_private.legacy_writer_responsibility_v1(n.nspname || '.' || c.relname) resp
      FROM pg_trigger t JOIN pg_class c ON c.oid = t.tgrelid JOIN pg_namespace n ON n.oid = c.relnamespace
     WHERE NOT t.tgisinternal AND t.tgfoid = $1::regprocedure ORDER BY 1`, [FENCE]);
    const byResp = (r) => mapped.filter((m) => m.resp === r).length;
    // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 Final Corrective Round (B-6, 2026-12-15; a declared re-anchor): 0258 maps
    // what 0252 left unmapped - Memory capture (5 tables, CONSOLIDATION), information gaps and the Reading retrieval keys /
    // terms (READING_FORMATION), the Reading meaning index (the retrieval responsibility: reply_retrieval_responsibility_v1()).
    // 0252's own 23 entries are asserted unchanged and the new path's tables stay unmapped; once 0258 is installed exactly
    // four relations (the new path's) remain unmapped. Nothing is loosened: every count is still exact.
    const heldComplete = (await one("SELECT to_regprocedure('cognition_private.legacy_stopped_responsibilities_v1(uuid)') IS NOT NULL AS x")).x;
    const index = heldComplete ? (await one('SELECT cognition_private.reply_retrieval_responsibility_v1() AS r')).r : null;
    if (heldComplete) assert.equal(mapped.find((m) => m.r === 'reading_embeddings')?.resp, index, 'the meaning index follows the retrieval responsibility');
    assert.deepEqual([byResp('INTERPRETATION'), byResp('RECONCILIATION'), byResp('READING_FORMATION'), byResp('CONSOLIDATION'), byResp(null)],
      heldComplete ? [16 + (index === 'INTERPRETATION' ? 1 : 0), 1, 9, 5, 4] : [16, 1, 6, 0, 13],
      heldComplete ? "0252's 23 entries and 0258's 9 (Memory capture, gaps, Reading keys / terms, the meaning index); the new path's 4 unmapped"
        : '16 interpretation tables, the attention events, 6 Reading tables; 13 others (Memory capture, gaps, indexes and the new path) unmapped');
    for (const fresh of ['cognition_private.evidence_items', 'cognition_private.evidence_references', 'cognition_private.understanding_revisions',
      'cognition_private.knowledge_embeddings', ...(heldComplete ? [] : ['public.memories'])]) assert.equal(mapped.find((m) => m.r === fresh)?.resp ?? null, null, `${fresh} is not a stopped legacy table`);
  });
}

// ------------------------------------------------------------------------------------------------------ the legacy stop
async function legacyStop(report) {
  await report.section('L1 LEGACY and SHADOW keep the present writer: interpretation, name, generated Reading written; nothing owed', async () => {
    for (const mode of ['LEGACY', 'SHADOW']) {
      const u = await granted();
      const s = await newSession(u);
      if (mode !== 'LEGACY') for (const r of ['INTERPRETATION', 'READING_FORMATION', 'RECONCILIATION']) await setMode(u, r, mode);
      const e = await exchange(u, s);
      await commitExchange(e);
      assert.deepEqual(await leftBy(e), { turns: 2, units: 2, interpretations: 2, uncertain: 0 }, `${mode}: the present interpretation is written`);
      const [unit] = await units(u, s, ['USER']);
      const thread = await topic(u, s, unit);
      assert.equal(await understand(u, thread, 'اسم اصطناعي', unit), 'RECORDED', `${mode}: ANDEEL's name is written`);
      await generatedReading(u, s);
      await presentFocus(u, s, unit);
      assert.equal(await count("SELECT count(*) FROM public.hypotheses WHERE user_id = $1 AND origin = 'SYSTEM_GENERATED'", [u]), 1);
      assert.deepEqual(await recordsOf(u, 'EVIDENCE_OWED'), [], `${mode}: nothing is owed`);
      if (mode === 'LEGACY') assert.equal(await count('SELECT count(*) FROM cognition_private.decision_records WHERE user_id = $1', [u]), 0, 'LEGACY: no record at all');
    }
  });
  await report.section('L2 ACTIVE stops the present writer of that responsibility only; the units commit uncertain; the person\'s act is never stopped', async () => {
    const u = await granted();
    const s = await newSession(u);
    await setMode(u, 'INTERPRETATION', 'ACTIVE');
    const e = await exchange(u, s);
    await refused(() => commitExchange(e));
    assert.deepEqual(await leftBy(e), { turns: 2, units: 0, interpretations: 0, uncertain: 0 }, 'nothing of the refused chain is kept');
    await commitExchange(e, { uncertain: true });
    assert.deepEqual(await leftBy(e), { turns: 2, units: 2, interpretations: 0, uncertain: 2 }, 'the provider-free completion commits the units');
    const [unit] = await units(u, s, ['USER']);
    await refused(() => presentFocus(u, s, unit));
    const thread = await topic(u, s, unit);
    assert.equal(await understand(u, thread, 'اسم اصطناعي', unit), 'DISCARDED', 'ANDEEL\'s name: the inline writer is stopped');
    assert.equal(await count('SELECT count(*) FROM public.conversation_thread_semantic_names WHERE thread_id = $1', [thread]), 0);
    await generatedReading(u, s);
    assert.equal(await count("SELECT count(*) FROM public.hypotheses WHERE user_id = $1 AND origin = 'SYSTEM_GENERATED'", [u]), 1, 'READING_FORMATION is LEGACY: its writer writes');
    await setMode(u, 'READING_FORMATION', 'HELD');
    await refused(() => generatedReading(u, s));
    const m = await memory(u);
    assert.ok(await memory(u, m), 'the person\'s own Memory acts (a fact, its correction) are never stopped');
    assert.equal(await count("SELECT count(*) FROM public.hypotheses WHERE user_id = $1 AND origin = 'USER_PROPOSED'", [u]), 0);
    await personReading(u, s);
    assert.equal(await count("SELECT count(*) FROM public.hypotheses WHERE user_id = $1 AND origin = 'USER_PROPOSED'", [u]), 1, 'the person\'s own Reading is not a generated one');
  });
}

// ---------------------------------------------------------------------------------------------------------- DEC-10 HELD
async function held(report) {
  await report.section('H1 ACTIVE -> HELD (three failures): the faulty writer stops and the LEGACY WRITER DOES NOT RESUME', async () => {
    const u = await granted();
    const s = await newSession(u);
    await setMode(u, 'INTERPRETATION', 'ACTIVE');
    const [u1, u2] = await units(u, s, ['USER', 'USER']);
    assert.equal((await record(u, item([ref(u1)]))).outcome, 'APPLIED', 'the new writer under ACTIVE');
    const faulty = item([ref(u2)]);
    for (let i = 0; i < 3; i += 1) await fail(u, 'INTERPRETATION', 'ACTIVE', faulty.itemId);
    assert.equal(await modeOf(u), 'HELD', 'DEC-03: the third failure within the hour holds');
    const before = await itemsOf(u);
    assert.equal((await record(u, faulty)).outcome, 'HELD_OWED', 'the faulty writer stops: its work is owed');
    assert.deepEqual(await itemsOf(u), before, 'nothing written by the held writer');
    for (let turn = 0; turn < 2; turn += 1) {
      const e = await exchange(u, s);
      await refused(() => commitExchange(e));
      await commitExchange(e, { uncertain: true });
      assert.deepEqual(await leftBy(e), { turns: 2, units: 2, interpretations: 0, uncertain: 2 }, `turn ${turn + 1} while HELD: the legacy writer does not resume`);
    }
    const [later] = await units(u, s, ['USER']);
    await refused(() => presentFocus(u, s, later));
    const thread = await topic(u, s, later);
    assert.equal(await understand(u, thread, 'اسم اصطناعي', later), 'DISCARDED', 'ANDEEL\'s name: no legacy name while HELD');
    assert.equal(await modeOf(u), 'HELD', 'HELD stays HELD: nothing moves it back to LEGACY');
  });

  await report.section('H2 reading correct, permitted knowledge continues: the present readers answer the same under LEGACY, ACTIVE and HELD', async () => {
    const u = await granted();
    const s = await newSession(u);
    const [u1, , u3] = await units(u, s, ['USER', 'ASSISTANT', 'USER']);
    const thread = await topic(u, s, u1);
    assert.equal(await understand(u, thread, 'اسم اصطناعي', u1), 'RECORDED');
    const reading = await personReading(u, s);
    await bind(u, s, thread, reading, u3.sp);
    const m = await memory(u);
    const reads = () => presentReads(u, s, thread, [m], [reading]);
    const legacy = await reads();
    assert.equal(legacy.world.length, 1, 'the topic is in the world');
    assert.deepEqual(legacy.page, [reading]);
    assert.deepEqual([legacy.memories, legacy.readings], [[m], [reading]]);
    await setMode(u, 'INTERPRETATION', 'ACTIVE');
    assert.deepEqual(await reads(), legacy, 'ACTIVE: the same reads');
    for (let i = 0; i < 3; i += 1) await fail(u);
    assert.equal(await modeOf(u), 'HELD');
    assert.deepEqual(await reads(), legacy, 'HELD: the same reads - correct, permitted knowledge is still read');
  });

  await report.section('H3 corrections, deletions and consents are kept through ACTIVE -> HELD -> ACTIVE; acts made while HELD hold too', async () => {
    const u = await granted();
    const s = await newSession(u);
    const [u1, u2, u3] = await units(u, s, ['USER', 'USER', 'USER']);
    const [kept, deleted] = [await topic(u, s, u1), await topic(u, s, u2)];
    assert.equal(await understand(u, kept, 'اسم قنديل', u1), 'RECORDED');
    await rename(u, kept, 'اسم الشخص الأول');
    const m1 = await memory(u);
    const m2 = await memory(u, m1);
    await setMode(u, 'INTERPRETATION', 'ACTIVE');
    for (let i = 0; i < 3; i += 1) await fail(u);
    assert.equal(await modeOf(u), 'HELD');
    const nameOf = async () => {
      const [w] = await asPerson(u, 'SELECT threads FROM public.get_user_current_personal_world_v1()');
      return Object.fromEntries((w?.threads ?? []).map((t) => [t.id, [t.name?.source ?? null, t.name?.text ?? null]]));
    };
    assert.deepEqual((await nameOf())[kept], ['USER_ALIAS', 'اسم الشخص الأول'], 'the correction made before the hold stays in force');
    // While HELD: the person renames again, deletes a topic and pauses / resumes.
    await rename(u, kept, 'اسم الشخص الثاني');
    assert.equal(await suppress(u, 'THREAD', [deleted]), 'SUPPRESSED');
    const run = (await one('SELECT id FROM cognition_private.erasure_runs WHERE user_id = $1 AND subject_kind = $2 AND subject_id = $3', [u, 'THREAD', deleted])).id;
    for (let i = 0; i < 60; i += 1) if ((await server('SELECT * FROM public.server_erase_cognitive_run_v1($1, $2)', [run, 64]))[0].outcome !== 'IN_PROGRESS') break;
    assert.equal(await count('SELECT count(*) FROM public.conversation_threads WHERE id = $1', [deleted]), 0, 'the deletion runs in HELD (erased)');
    await pause(u);
    await resume(u);
    const head = await one('SELECT consent_state, epoch FROM cognition_private.consent_heads WHERE user_id = $1', [u]);
    assert.equal(head.consent_state, 'GRANTED');
    await setMode(u, 'INTERPRETATION', 'ACTIVE', 'OPERATOR_RECOVERY');
    assert.deepEqual((await nameOf())[kept], ['USER_ALIAS', 'اسم الشخص الثاني'], 'the correction made while HELD stays in force');
    assert.equal((await nameOf())[deleted], undefined, 'the deleted topic stays deleted');
    assert.equal(await suppress(u, 'THREAD', [deleted]), 'NOTHING_TO_SUPPRESS', 'and stays barred (already marked)');
    assert.deepEqual(await rows('SELECT id, status, supersedes_memory_id AS s FROM public.memories WHERE user_id = $1 ORDER BY created_at', [u]),
      [{ id: m1, status: 'ACTIVE', s: null }, { id: m2, status: 'ACTIVE', s: m1 }], 'the Memory correction is kept as written');
    assert.deepEqual(await one('SELECT consent_state, epoch FROM cognition_private.consent_heads WHERE user_id = $1', [u]), head, 'the consent acts are kept');
    assert.equal(await count('SELECT count(*) FROM public.conversation_units WHERE id = ANY($1)', [[u1.id, u2.id, u3.id]]), 3, 'the evidence is kept');
  });

  await report.section('H4 owed work is not lost: turns committed while HELD are owed, offered oldest first after recovery, processed once', async () => {
    const u = await granted();
    const s = await newSession(u);
    const bystander = await granted();
    const bs = await newSession(bystander);
    await setMode(u, 'INTERPRETATION', 'ACTIVE');
    await setMode(u, 'READING_FORMATION', 'ACTIVE');
    const failed = randomUUID();
    for (let i = 0; i < 3; i += 1) await fail(u, 'INTERPRETATION', 'ACTIVE', failed);
    assert.equal(await modeOf(u), 'HELD');
    const [t1, q1, t2] = await units(u, s, ['USER', 'ASSISTANT', 'USER']);
    const e = await exchange(u, s);
    await units(bystander, bs, ['USER']);
    assert.deepEqual(await recordsOf(bystander, 'EVIDENCE_OWED'), [], 'a LEGACY person: nothing');
    const owedRows = await recordsOf(u, 'EVIDENCE_OWED');
    assert.deepEqual(owedRows.map((r) => [r.responsibility, r.mode, r.outcome, r.reason, r.subject_ids[0], r.epoch]),
      [t1.turn, t2.turn, e.userTurn].map((t) => ['INTERPRETATION', 'HELD', 'HELD_OWED', 'RESPONSIBILITY_HELD', t, true]),
      'one owed record per turn of the person, only for the HELD responsibility; ANDEEL\'s turns owe nothing');
    assert.ok(!owedRows.some((r) => r.subject_ids[0] === q1.turn || r.subject_ids[0] === e.assistantTurn));
    // A second responsibility held: both owe the next turn, each apart.
    for (let i = 0; i < 3; i += 1) await fail(u, 'READING_FORMATION', 'ACTIVE');
    const [t3] = await units(u, s, ['USER']);
    const owedEvidence = async (r) => (await owedOf(u, r)).filter(([kind]) => kind === 'EVIDENCE_OWED');
    assert.deepEqual(await owedEvidence('READING_FORMATION'), [['EVIDENCE_OWED', t3.turn]], 'beside its own three failed items');
    // Safe recovery (the operator act), then the owed work oldest first: the failed item, then the turns.
    await setMode(u, 'INTERPRETATION', 'ACTIVE', 'OPERATOR_RECOVERY');
    const list = await owedOf(u);
    assert.deepEqual(list, [['EVIDENCE_ITEM', failed], ...[t1.turn, t2.turn, e.userTurn, t3.turn].map((t) => ['EVIDENCE_OWED', t])], 'nothing lost, oldest first');
    for (const [kind, subject] of list) await settle(u, 'INTERPRETATION', kind, subject);
    assert.deepEqual(await owedOf(u), [], 'all owed work processed');
    await settle(u, 'INTERPRETATION', 'EVIDENCE_OWED', t1.turn);
    assert.deepEqual(await owedOf(u), [], 'a redelivery offers nothing twice');
    assert.deepEqual(await owedEvidence('READING_FORMATION'), [['EVIDENCE_OWED', t3.turn]], 'the other responsibility\'s owed work stays owed');
    const [t4] = await units(u, s, ['USER']);
    assert.ok(!(await owedOf(u)).some(([, x]) => x === t4.turn), 'after recovery a new turn is not owed by the recovered responsibility');
  });

  await report.section('H5 the conversation is not disrupted: under HELD the exchange, the reply and their units commit; the refusal is 0236\'s terminal identity', async () => {
    const u = await granted();
    const s = await newSession(u);
    await setMode(u, 'INTERPRETATION', 'ACTIVE');
    for (let i = 0; i < 3; i += 1) await fail(u);
    const e = await exchange(u, s);
    assert.deepEqual(await rows('SELECT role, status FROM public.conversation_turns WHERE id IN ($1, $2) ORDER BY role DESC', [e.userTurn, e.assistantTurn]),
      [{ role: 'USER', status: 'COMPLETED' }, { role: 'ASSISTANT', status: 'COMPLETED' }], 'the turn and ANDEEL\'s reply are committed');
    let error = null;
    try { await commitExchange(e); } catch (x) { error = x; }
    assert.deepEqual([error?.code, error?.message], ['PT409', 'COGNITION_KNOWLEDGE_DISCARDED'], 'the identity the API recognises (isCognitionDiscardIdentity): terminal, never retried');
    await commitExchange(e, { uncertain: true });
    assert.deepEqual(await leftBy(e), { turns: 2, units: 2, interpretations: 0, uncertain: 2 }, 'the provider-free completion: the units are evidence');
  });
}

// ------------------------------------------------------------------------------------------------------------- DEC-03
async function dec03(report) {
  await report.section('D1 three failures within one hour hold by default; the operator sets five; another responsibility is apart', async () => {
    const u = await person();
    await setMode(u, 'INTERPRETATION', 'ACTIVE');
    await setMode(u, 'READING_FORMATION', 'ACTIVE');
    for (let i = 0; i < 2; i += 1) assert.equal((await fail(u)).held, false);
    for (let i = 0; i < 5; i += 1) await fail(u, 'READING_FORMATION');
    assert.equal(await modeOf(u), 'ACTIVE', 'failures of READING_FORMATION do not count for INTERPRETATION');
    assert.equal((await fail(u)).held, true, 'the third INTERPRETATION failure holds');
    await q("SELECT * FROM cognition_private.operator_set_hold_policy_v1('INTERPRETATION', 5, 3600, 'VERIFY_0252')");
    try {
      const v = await person();
      await setMode(v, 'INTERPRETATION', 'ACTIVE');
      for (let i = 0; i < 4; i += 1) assert.equal((await fail(v)).held, false, `failure ${i + 1} of 5`);
      assert.equal((await fail(v)).held, true, 'the configured fifth failure holds');
    } finally {
      await q("SELECT * FROM cognition_private.operator_set_hold_policy_v1('INTERPRETATION', 3, 3600, 'CONSERVATIVE_DEFAULT')");
    }
  });

  await report.section('D2 safe recovery: only the operator leaves HELD; the count restarts; every owed entry is offered once and processed', async () => {
    const u = await granted();
    const s = await newSession(u);
    await setMode(u, 'INTERPRETATION', 'ACTIVE');
    const items = [randomUUID(), randomUUID(), randomUUID()];
    for (const it of items) await fail(u, 'INTERPRETATION', 'ACTIVE', it);
    assert.equal(await modeOf(u), 'HELD');
    const [t1] = await units(u, s, ['USER']);
    const leaving = await rows(`SELECT p.oid::regprocedure::text f FROM pg_proc p WHERE p.prosecdef AND has_function_privilege('service_role', p.oid, 'EXECUTE')
                                  AND p.prosrc ~ 'change_mode_v1'`);
    assert.deepEqual(leaving.map((r) => r.f.split('.').pop()).sort(), ['server_hold_cognitive_responsibility_v1(uuid,text,text)'], 'the only service_role mode change is the hold itself');
    await setMode(u, 'INTERPRETATION', 'ACTIVE', 'OPERATOR_RECOVERY');
    for (let i = 0; i < 2; i += 1) assert.equal((await fail(u)).held, false, 'the old failures do not re-hold');
    assert.equal(await modeOf(u), 'ACTIVE');
    const list = await owedOf(u);
    assert.deepEqual(list.slice(0, 4), [...items.map((x) => ['EVIDENCE_ITEM', x]), ['EVIDENCE_OWED', t1.turn]], 'the owed work recorded before the recovery, oldest first');
    for (const [kind, subject] of list) await settle(u, 'INTERPRETATION', kind, subject);
    assert.deepEqual(await owedOf(u), []);
  });

  await report.section('D3 owed work survives the 90-day prune while owed; settled, it ages out; other records as before', async () => {
    const u = await person();
    const [owedId, settledId, noChange] = [randomUUID(), randomUUID(), randomUUID()];
    const old = "clock_timestamp() - interval '120 days'";
    await q(`INSERT INTO cognition_private.decision_records (user_id, responsibility, mode, decision_kind, outcome, subject_ids, recorded_at) VALUES
      ($1, 'INTERPRETATION', 'HELD', 'EVIDENCE_OWED', 'HELD_OWED', ARRAY[$2::uuid], ${old}),
      ($1, 'INTERPRETATION', 'HELD', 'EVIDENCE_OWED', 'HELD_OWED', ARRAY[$3::uuid], ${old}),
      ($1, 'INTERPRETATION', 'ACTIVE', 'EVIDENCE_OWED', 'APPLIED', ARRAY[$3::uuid], clock_timestamp() - interval '100 days'),
      ($1, 'INTERPRETATION', 'ACTIVE', 'EVIDENCE_ITEM', 'NO_CHANGE', ARRAY[$4::uuid], ${old})`, [u, owedId, settledId, noChange]);
    for (let i = 0; i < 20; i += 1) if (Number((await server('SELECT public.server_prune_cognitive_decisions_v1(1000) AS n'))[0].n) === 0) break;
    assert.deepEqual(await rows('SELECT outcome, subject_ids FROM cognition_private.decision_records WHERE user_id = $1', [u]),
      [{ outcome: 'HELD_OWED', subject_ids: [owedId] }], 'only the unsettled owed record stays');
    assert.deepEqual((await owedOf(u)), [['EVIDENCE_OWED', owedId]], 'and it is still offered');
  });
}

// ------------------------------------------------------------------------------------------------------------- DEC-08
async function dec08(report) {
  await report.section('P1 hearing of a unit committed during a pause is evidence only: never supplied, during or after the pause', async () => {
    const u = await granted();
    const s = await newSession(u);
    await setMode(u, 'INTERPRETATION', 'SHADOW');
    const [before] = await units(u, s, ['USER']);
    await hearing(u, before);
    await pause(u);
    const [during] = await units(u, s, ['USER']);
    await hearing(u, during);
    assert.equal(await count('SELECT count(*) FROM cognition_private.evidence_epochs WHERE evidence_id = $1 AND NOT analysis_permitted', [during.turn]), 1,
      'the turn is stamped "not permitted" (0236)');
    assert.deepEqual(await readHearing(u, [before.id, during.id]), [before.id], 'paused: only the permitted unit');
    await resume(u);
    const [after] = await units(u, s, ['USER']);
    await hearing(u, after);
    assert.deepEqual(await readHearing(u, [before.id, during.id, after.id]), [before.id, after.id].sort(), 'resumed: the paused unit never becomes analysis input');
    assert.equal(await count('SELECT count(*) FROM cognition_private.unit_hearing_confidences WHERE unit_id = $1', [during.id]), 1, 'the evidence itself is kept');
  });

  await report.section('P2 a paused turn is never owed, even while HELD; a late result resting on it after the pause is discarded', async () => {
    const u = await granted();
    const s = await newSession(u);
    await setMode(u, 'INTERPRETATION', 'ACTIVE');
    for (let i = 0; i < 3; i += 1) await fail(u);
    await pause(u);
    const [during] = await units(u, s, ['USER']);
    await resume(u);
    const [after] = await units(u, s, ['USER']);
    assert.deepEqual((await recordsOf(u, 'EVIDENCE_OWED')).map((r) => r.subject_ids[0]), [after.turn], 'only the permitted turn is owed');
    await setMode(u, 'INTERPRETATION', 'LEGACY', 'VERIFY_0252');
    await refused(() => q(`INSERT INTO public.conversation_unit_focus_semantics (cu_id, focus_commit_batch_id, user_id, session_id, session_position, same_sp_event_sequence,
        functions, sequence_position) VALUES ($1, gen_random_uuid(), $2, $3, $4, 1, ARRAY['INFORM_REPORT'], 'UNMARKED')`, [during.id, u, s, during.sp]), 'DISCARD_NOT_PERMITTED');
  });
}

// --------------------------------------------------------------------------------------------------- negative controls
async function controls(report) {
  const heldPerson = async () => {
    const u = await granted();
    const s = await newSession(u);
    await setMode(u, 'INTERPRETATION', 'ACTIVE');
    for (let i = 0; i < 3; i += 1) await fail(u);
    assert.equal(await modeOf(u), 'HELD');
    return { u, s };
  };
  await report.section('N1 NEGATIVE CONTROL: the write fence without the legacy stop - the present writer writes under HELD', async () => {
    const { u, s } = await heldPerson();
    const [unit] = await units(u, s, ['USER']);
    const handle = await handleAt(u, s, unit);
    await refused(() => presentFocus(u, s, unit, handle));
    await q('BEGIN');
    try {
      await rewrite(FENCE, "  IF cognition_private.legacy_writer_stopped_v1((v_row ->> 'user_id')::uuid, TG_TABLE_SCHEMA || '.' || TG_TABLE_NAME) THEN", '  IF false THEN');
      await presentFocus(u, s, unit, handle);
      assert.equal(await count('SELECT count(*) FROM public.conversation_emerging_focuses WHERE started_cu_id = $1', [unit.id]), 1, 'without the stop the legacy writer resumes');
    } finally { await q('ROLLBACK'); }
    await refused(() => presentFocus(u, s, unit, handle));
  });
  await report.section('N2 NEGATIVE CONTROL: the inline fence without the legacy stop - ANDEEL\'s name is recorded under HELD', async () => {
    const { u, s } = await heldPerson();
    const [unit] = await units(u, s, ['USER']);
    const thread = await topic(u, s, unit);
    await q('BEGIN');
    try {
      await rewrite(INLINE, "  IF v_outcome = 'PROCEED' AND cognition_private.legacy_writer_stopped_v1(", "  IF false AND cognition_private.legacy_writer_stopped_v1(");
      assert.equal((await rows('SELECT public.server_record_thread_semantic_knowledge_v1($1, $2, $3, $4::jsonb, $5, $6, $7) AS o',
        [u, thread, 'اسم اصطناعي', '[]', 'probe-understanding-v1', s, unit.sp]))[0].o, 'RECORDED', 'without the stop the legacy name is written');
    } finally { await q('ROLLBACK'); }
    assert.equal(await understand(u, thread, 'اسم اصطناعي', unit), 'DISCARDED');
  });
  await report.section('N3 NEGATIVE CONTROL: without the owed-evidence trigger, a turn committed while HELD is owed by nobody', async () => {
    const { u, s } = await heldPerson();
    await q('BEGIN');
    try {
      await q('ALTER TABLE public.conversation_turns DISABLE TRIGGER conversation_turns_cognition_owed_when_held');
      const [t] = await units(u, s, ['USER']);
      assert.deepEqual((await owedOf(u)).filter(([kind]) => kind === 'EVIDENCE_OWED'), [], 'the turn\'s work would be lost');
      assert.ok(t.turn);
    } finally { await q('ROLLBACK'); }
    const [t] = await units(u, s, ['USER']);
    assert.deepEqual((await owedOf(u)).filter(([kind]) => kind === 'EVIDENCE_OWED'), [['EVIDENCE_OWED', t.turn]]);
  });
  await report.section('N4 NEGATIVE CONTROL: the prune without its exemption deletes unsettled owed work older than 90 days', async () => {
    const u = await person();
    const owedId = randomUUID();
    await q('BEGIN');
    try {
      await q(`INSERT INTO cognition_private.decision_records (user_id, responsibility, mode, decision_kind, outcome, subject_ids, recorded_at)
               VALUES ($1, 'INTERPRETATION', 'HELD', 'EVIDENCE_OWED', 'HELD_OWED', ARRAY[$2::uuid], clock_timestamp() - interval '120 days')`, [u, owedId]);
      await rewrite(PRUNE, "       AND (x.outcome NOT IN ('HELD_OWED', 'FAILED_OWED') OR", '       AND (true OR');
      for (let i = 0; i < 20; i += 1) if (Number((await server('SELECT public.server_prune_cognitive_decisions_v1(1000) AS n'))[0].n) === 0) break;
      assert.equal(await count('SELECT count(*) FROM cognition_private.decision_records WHERE user_id = $1', [u]), 0, 'without the exemption owed work is lost');
    } finally { await q('ROLLBACK'); }
  });
  await report.section('N5 NEGATIVE CONTROL: the hearing reader without the DEC-08 exclusion supplies the paused unit', async () => {
    const u = await granted();
    const s = await newSession(u);
    await setMode(u, 'INTERPRETATION', 'SHADOW');
    await pause(u);
    const [during] = await units(u, s, ['USER']);
    await hearing(u, during);
    await resume(u);
    await q('BEGIN');
    try {
      await rewrite(HEARING, 'WHERE ee.evidence_id = h.source_turn_id AND NOT ee.analysis_permitted)', 'WHERE false)');
      assert.deepEqual(await readHearing(u, [during.id]), [during.id], 'without the exclusion the paused unit becomes analysis input');
    } finally { await q('ROLLBACK'); }
    assert.deepEqual(await readHearing(u, [during.id]), []);
  });
}

// ----------------------------------------------------------------------------------------------------- erasure, cleanup
async function erase(label = 'E1') {
  for (const u of committedUsers.splice(0)) {
    if ((await count('SELECT count(*) FROM public.users WHERE id = $1', [u])) === 0) { await q('DELETE FROM auth.users WHERE id = $1', [u]).catch(() => undefined); continue; }
    const [del] = await rows(`INSERT INTO personal_data_private.account_deletions (user_id, command_id, status, requested_at, final_at)
        VALUES ($1, gen_random_uuid(), 'SCHEDULED', clock_timestamp() - interval '8 days', clock_timestamp() - interval '1 day') RETURNING id`, [u]);
    const [{ outcome }] = await server('SELECT public.server_erase_account_v1($1) AS outcome', [del.id]);
    assert.equal(outcome, 'ERASED', `${label}: the account is erased`);
    assert.equal(await count(`SELECT (SELECT count(*) FROM cognition_private.decision_records WHERE user_id = $1)
      + (SELECT count(*) FROM cognition_private.activation_modes WHERE user_id = $1) + (SELECT count(*) FROM cognition_private.evidence_epochs WHERE user_id = $1)
      + (SELECT count(*) FROM cognition_private.unit_hearing_confidences WHERE user_id = $1) + (SELECT count(*) FROM cognition_private.consent_heads WHERE user_id = $1)`, [u]), 0,
    `${label}: every cognition row of the account is erased`);
    await replica(async () => {
      await q('DELETE FROM personal_data_private.account_deletions WHERE user_id = $1', [u]);
      await q('DELETE FROM auth.users WHERE id = $1', [u]);
    });
  }
}

runVerifier('0252', async (setStage) => {
  await a.connect(); await b.connect();
  await q("SET lock_timeout = '20s'"); await q("SET statement_timeout = '120s'");
  await b.query("SET lock_timeout = '20s'");
  const report = createScenarioReport('0252', {
    query: q,
    restore: async () => { await q('ROLLBACK').catch(() => undefined); await q('RESET ROLE').catch(() => undefined); await q("SET statement_timeout = '120s'").catch(() => undefined); },
  });
  setStage('catalogue'); await catalogue(report);
  setStage('legacy stop'); await legacyStop(report);
  setStage('DEC-10 held'); await held(report);
  setStage('DEC-03'); await dec03(report);
  setStage('DEC-08'); await dec08(report);
  setStage('controls'); await controls(report);
  setStage('erasure');
  await report.section('E1 the account erasure removes every row of the persons; the policy is at its default; nothing remains', async () => {
    assert.ok(committedUsers.length >= 15, 'the run left committed persons to erase');
    await erase();
    await removeText();
    assert.equal(await count("SELECT count(*) FROM cognition_private.activation_hold_policy WHERE failure_threshold <> 3 OR window_seconds <> 3600"), 0);
  });
  report.print();
  report.assertAllPassed();
}, async () => {
  try { await q('ROLLBACK').catch(() => undefined); await erase('cleanup'); await removeText(); } finally {
    await a.end().catch(() => undefined); await b.end().catch(() => undefined);
  }
});
