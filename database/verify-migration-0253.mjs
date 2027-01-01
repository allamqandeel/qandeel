// Real-PostgreSQL verifier for migration 0253 (INTEL-SEMANTIC-REVIEW-01, ARC 1 stage 1, WP1.1 completion: every required
// reader re-pointed to the current and as-of projections of the understanding-revision ledger; the A1-H1 proof on the
// Replay digest). Synthetic data only: no provider is called; every unit, name and wording is placeholder text, and every
// revision is a SYNTHETIC LEDGER ROW (stage 1 forms none). Every scenario runs inside one transaction that is ROLLED BACK.
//
//   C0  catalogue: the primitives postgres-owned in cognition_private, no application role executes any; the three
//       relations inlinable (LANGUAGE sql, STABLE, no SET, not SECURITY DEFINER) and inlined into a reader (no Function
//       Scan); the declared edits are exactly the migration's (isr-01-0253-anchor.mjs), each reverses to the pre-0253 body
//       (which names nothing of 0253) and every earlier edit is still in the live body; no re-pointed reader reads a raw
//       first name / first binding / unit result
//   I1  EMPTY LEDGER = TODAY: on a fixture world (two Sessions, established topics with Homes, first names, a wording, a
//       continuity binding, unit results of every attributed kind) every re-pointed reader answers byte for byte what its
//       pre-0253 body answers (the bodies re-derived by reversing 0253's counted edits); the relations equal their tables
//       (current and as-of at every position); every topic is in force
//   N1  NAME: a revision changes the current name everywhere a present reader shows it, and NOT an as-of reading before it
//       (the Replay resolver at the Session's positions up to its bound; known after it, and from the start of a later
//       Session); the person's alias keeps precedence; A1-H1 name equality over every position (v2: revised ones too)
//   A1  REATTRIBUTION: a focus re-attributed - the current readers (positions, Session topics, conversations, call
//       attention) follow it, the as-of projection does not before its bound and does after; a unit re-attributed on its
//       own; the newest in force wins between a unit's own and its focus's; an unattributed or ambiguous unit is never
//       attributed by its focus's revision
//   K1  the other kinds (GIST, RELATION, SPLIT, READING_VERSION) projected current and as-of, content-free
//   D1  A1-R2 on synthetic rows: a MERGE and a RETIREMENT, then the responsibility rolled back to LEGACY - both stay in
//       force; the retired / merged topic is not drawn, not offered to the reply, not resolvable, not an attention topic;
//       history keeps it; a REINSTATEMENT restores it exactly
//   D2  A1-R4 on synthetic rows: ACTIVE -> LEGACY; the legacy readers (the establishment dossier, the reply's topics, the
//       attention topics, the attribution readers) read the current projection: no talk is re-bound to a retired topic,
//       revised attribution is what a legacy reader sees
//   F1  read fences through the projections (annex §4): a revision naming a barred topic, resting on a barred
//       conversation, on a barred unit or on an evidence item citing a barred unit is not read - current and as-of
//   E1  erasure: 0237's topic deletion erases the revisions naming it and the readers answer as before them; the account
//       erasure leaves nothing
//   H1  A1-H1 ON THE DIGEST: Replays opened before revisions keep their bound digest exactly (every point, every
//       version) through the re-pointed projection; the same through the pre-0253 projection ("the old way"); a Replay
//       opened after the revisions binds the as-of state and also re-derives exactly
//   X1..X6 NEGATIVE CONTROLS (each an in-place weakening, restored by the rollback): the as-of projection reading the
//       current view is caught by the digest equality; the resolver ignoring the bound is caught by the name equality; the
//       read fence removed; the status filter removed; the name relation ignoring revisions; the unit relation ignoring
//       focus-level revisions
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import process from 'node:process';
import { createPersonalReplayRuntime, runVerifier } from './replay-personal-verifier-support.mjs';
import { createScenarioReport } from './verifier-scenarios.mjs';
import { fixtureCall } from './live-call-0189-anchor.mjs';
import { createSemanticWorld } from './isr-01-0253-semantic-world.mjs';
import { SESSION_MAP_0326, before0326 } from './r3-0326-anchor.mjs';
import { before0328, holder0328 } from './r3-0328-anchor.mjs'; // R3 WP2 (0328, declared: V1's and V2's text lives in a private core)
import { EDITED_0253, LEDGER_READERS_ADDED_0253, RETURNED_0303, declaredEdits0253, returned0303, reverse0253 } from './isr-01-0253-anchor.mjs';
import { before0329 } from './r3-0329-anchor.mjs'; // R3 WP4-B (0329, declared: one shared body for one message or many)

const rt = createPersonalReplayRuntime(process.env.DATABASE_URL);
const { q, rows, asRole } = rt;
const owner = () => asRole('postgres');
const semantic = createSemanticWorld(rt);
const one = async (sql, v = []) => (await rows(sql, v))[0];
const PLACEHOLDER = 'نص اصطناعي';
const OPEN = 'public.open_my_replay_selection_v1(uuid,uuid,uuid,uuid,uuid)';
const RELATIONS = ['cognition_private.current_thread_names_v1()', 'cognition_private.projected_focus_bindings_v1(uuid,integer)',
  'cognition_private.projected_unit_results_v1(uuid,integer)'];
const EXPECTED_EDITED = [
  'cognition_private.understanding_name_at_v1(uuid,uuid,uuid,integer)', 'cognition_private.understanding_status_at_v1(uuid,uuid,uuid,integer)',
  'cognition_private.understanding_attribution_at_v1(uuid,text,uuid,uuid,integer)', 'replay_private.resolve_thread_name_at_v1(uuid,uuid,uuid,integer)',
  'public.get_session_historical_projection_v1(uuid,integer)', 'public.get_user_current_personal_world_v1()',
  'public.get_session_historical_projection_v2(uuid,integer)', 'public.server_read_call_attention_threads_v1(uuid,uuid,integer)',
  'public.get_my_reading_context_v5(uuid,text[],real[],text,integer,integer)', 'public.get_my_unified_reading_context_v1(uuid,text[],real[],text,integer,integer)',
  'public.get_my_thread_knowledge_v2(uuid,integer,integer,text)',
  'andeel_reply_intent_private.topic_names_v1(uuid)', 'andeel_reply_intent_private.resolve_topic_v1(uuid,uuid,text)',
  'andeel_reply_intent_private.topic_positions_v1(uuid,uuid)', 'public.get_my_thread_conversations_v1(uuid,timestamp with time zone,uuid,integer)',
  'public.session_thread_ids_v1(uuid,uuid)', 'public.conversation_thread_cu_relation_v1(uuid,uuid)', 'voice_private.call_attention_turn_threads_v1(uuid)',
  'public.derive_conversation_effective_live_focus_v1(public.conversation_units)',
  'public.derive_conversation_thread_lifecycle_transitions_v1(public.conversation_units)',
  'public.get_conversation_thread_lifecycle_runtime_context_v1(uuid,uuid)', 'public.derive_thread_reading_appearances_for_grounding_v1()',
  'public.build_hypothesis_subject_grounding_universe_v1(uuid)', 'public.get_conversation_thread_identity_dossier_page_v1(uuid,bigint,uuid,integer)',
];
// Earlier edits each re-pointed reader carried before 0253, still present after it.
const EARLIER_MARKS = {
  'replay_private.resolve_thread_name_at_v1(uuid,uuid,uuid,integer)': ['INTEL-RECOVERY-01 (0210)'],
  'public.get_user_current_personal_world_v1()': ['ISR-01 (0236)', 'INTEL-RECOVERY-01 (0210)'],
  'public.get_session_historical_projection_v2(uuid,integer)': ['INTEL-RECOVERY-01 (0210)'],
  'public.server_read_call_attention_threads_v1(uuid,uuid,integer)': ['INTEL-RECOVERY-01 (0210)'],
  'public.get_my_reading_context_v5(uuid,text[],real[],text,integer,integer)': ['ISR-01 (0236)'],
  'public.get_my_thread_knowledge_v2(uuid,integer,integer,text)': ['ISR-01 (0236)'],
  'public.conversation_thread_cu_relation_v1(uuid,uuid)': ['INTEL-04 (0194)'],
  'public.derive_conversation_effective_live_focus_v1(public.conversation_units)': ['R1-01'],
};

// ------------------------------------------------------------------------------------------------------------ fixtures
let placement = 0;
async function human() {
  const id = randomUUID();
  await rt.provisionHumans([id]);
  await owner();
  return id;
}
async function replica(work) {
  await owner();
  await q("SET LOCAL session_replication_role = 'replica'");
  // A failure aborts the transaction (the scenario rolls back): only a success restores the role, so the real error shows.
  const out = await work();
  await q("SET LOCAL session_replication_role = 'origin'");
  return out;
}
async function newSession(u) {
  const id = randomUUID();
  await owner();
  await q("INSERT INTO public.conversation_sessions (id, user_id, status, channel) VALUES ($1, $2, 'ACTIVE', 'TEXT')", [id, u]);
  return id;
}
/** `n` committed USER turns of one unit each; the clock advanced to the last. */
async function units(u, s, n = 1) {
  await owner();
  let sp = Number((await one('SELECT coalesce((SELECT current_sp FROM public.session_semantic_clocks WHERE session_id = $1), 0) AS sp', [s])).sp);
  const out = [];
  for (let i = 0; i < n; i += 1) {
    const [turn, batch, unit] = [randomUUID(), randomUUID(), randomUUID()];
    sp += 1;
    await q("INSERT INTO public.conversation_turns (id, session_id, user_id, role, status, content) VALUES ($1, $2, $3, 'USER', 'COMPLETED', $4)", [turn, s, u, PLACEHOLDER]);
    await q(`INSERT INTO public.conversation_unit_commit_batches (id, user_id, session_id, source_turn_id, canonical_fingerprint, source_content_sha256,
               unit_count, evaluator_version, policy_version, segmentation_provider, segmentation_model, segmentation_prompt_version)
             VALUES ($1, $2, $3, $4, sha256($5::bytea), sha256($5::bytea), 1, 'v1', 'v1', 'PROBE', 'probe', 'v1')`, [batch, u, s, turn, Buffer.from(`${s}:${turn}`)]);
    await q(`INSERT INTO public.conversation_units (id, user_id, session_id, source_turn_id, commit_batch_id, source_role, speaker_state, source_modality,
               ordinal_within_turn, source_span_start, source_span_end, committed_text, source_content_sha256, session_position)
             VALUES ($1, $2, $3, $4, $5, 'USER', 'RESOLVED', 'TEXT', 0, 0, 1, 'x', sha256(convert_to('x', 'UTF8')), $6)`, [unit, u, s, turn, batch, sp]);
    out.push({ id: unit, sp, s, batch, turn });
  }
  await q(`INSERT INTO public.session_semantic_clocks (session_id, user_id, current_sp) VALUES ($1, $2, $3)
           ON CONFLICT (session_id) DO UPDATE SET current_sp = excluded.current_sp`, [s, u, sp]);
  return out;
}
async function focus(u, unit) {
  const [id, handle] = [randomUUID(), randomUUID()];
  await replica(() => q(`INSERT INTO public.conversation_emerging_focuses (id, user_id, session_id, grounding_handle_id, started_cu_id, started_sp,
             started_event_sequence) VALUES ($1, $2, $3, $4, $5, $6, 1)`, [id, u, unit.s, handle, unit.id, unit.sp]));
  return { id, handle };
}
const bind = (u, f, thread, unit, kind) => replica(() => q(`INSERT INTO public.conversation_thread_focus_bindings (emerging_focus_id, binding_id,
    thread_id, user_id, session_id, bound_cu_id, bound_sp, same_sp_event_sequence, binding_kind) VALUES ($1, gen_random_uuid(), $2, $3, $4, $5, $6, 2, $7)`,
[f, thread, u, unit.s, unit.id, unit.sp, kind]));
const result = (u, unit, outcome, f = null, thread = null, candidates = []) => replica(() => q(`INSERT INTO public.conversation_thread_semantic_unit_results
    (cu_id, commit_batch_id, user_id, session_id, session_position, outcome, emerging_focus_id, thread_id, candidate_thread_ids, thread_layer_event_sequence)
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::uuid[], 2)`, [unit.id, unit.batch, u, unit.s, unit.sp, outcome, f, thread, candidates]));
/** A topic established at `unit` (its focus, Home, availability, ESTABLISHMENT binding and unit result), named if asked. */
async function topic(u, unit, { wording = null, firstName = null } = {}) {
  const f = await focus(u, unit);
  const id = randomUUID();
  placement += 1;
  await replica(async () => {
    await q(`INSERT INTO public.conversation_threads (id, user_id, grounding_emerging_focus_id, established_session_id, established_cu_id, established_sp,
               established_event_sequence, establishment_path) VALUES ($1, $2, $3, $4, $5, $6, 2, 'TE-01')`, [id, u, f.id, unit.s, unit.id, unit.sp]);
    await q("INSERT INTO public.conversation_world_spatial_authorities (user_id, address_scheme, created_at) VALUES ($1, 'QANDEEL_OSDAP_V1', now()) ON CONFLICT DO NOTHING", [u]);
    await q(`INSERT INTO public.conversation_thread_homes (thread_id, home_anchor_id, user_id, address_scheme, placement_x, placement_y, placement_attempt,
               placement_base_x, placement_base_y, world_fingerprint, origin_fingerprint, placement_engine_version, established_session_id, established_cu_id,
               established_sp, established_event_sequence)
             VALUES ($1, gen_random_uuid(), $2, 'QANDEEL_OSDAP_V1', $3, 0, 0, $3, 0, sha256('w'::bytea), sha256('o'::bytea), 'canonical-home-placement-engine-v1',
               $4, $5, $6, 2)`, [id, u, placement * 1000, unit.s, unit.id, unit.sp]);
    await q('INSERT INTO public.historical_thread_availability (thread_id, user_id, world_version) VALUES ($1, $2, 1000000)', [id, u]);
    await q(`INSERT INTO public.conversation_thread_identity_evidence (thread_id, evidence_ordinal, user_id, session_id, cu_id, reference_index, exact_surface,
               source_kind, created_at) VALUES ($1, 0, $2, $3, $4, $5, 'x', 'ESTABLISHMENT', now())`, [id, u, unit.s, unit.id, 0]);
    if (wording) {
      await q(`INSERT INTO public.conversation_reference_resolutions (cu_id, reference_index, user_id, session_id, session_position,
                 same_sp_event_sequence, anchor_text, anchor_occurrence, span_start, span_end, state, resolved_handle_id)
               VALUES ($1, $8, $2, $3, $4, 1, $5, 1, 0, $6, 'RESOLVED', $7)`, [unit.id, u, unit.s, unit.sp, wording, [...wording].length, f.handle, 0]);
    }
    if (firstName) {
      await q("INSERT INTO public.conversation_thread_semantic_names (thread_id, user_id, name_text, prompt_version) VALUES ($1, $2, $3, 'probe-v1')", [id, u, firstName]);
    }
  });
  await bind(u, f.id, id, unit, 'ESTABLISHMENT');
  await result(u, unit, 'ESTABLISH_NEW', f.id, id);
  return { id, focus: f.id };
}
/**
 * The fixture world. Session 1 (SP 1..6): A established at 1 (first name, wording) and attended at 2; B at 3 (wording
 * only) attended at 4; C at 5 (first name); 6 no topic action. Session 2 (SP 1..3): a new focus bound to A by Session
 * continuity at 1, attended at 2; 3 an ambiguous unit on another focus. With `full`, Session 0 first: the frozen T-03D
 * Session 1 and its quiet exchange through the FINAL semantic chain (SP 1..7; the manager's and Ahmed's topics), so the
 * runtime-context readers answer on a complete history.
 */
async function world({ full = false } = {}) {
  const u = await human();
  let s0 = null;
  if (full) {
    const t03d = await semantic.sessionOne(u);
    await semantic.quietExchange(u, t03d);
    await owner();
    s0 = { session: t03d.session, units: Object.values(t03d.ids), threads: Object.values(t03d.threads) };
  }
  const s1 = await newSession(u);
  const a = await units(u, s1, 6);
  const A = await topic(u, a[0], { wording: 'أ', firstName: 'اسم أ' });
  await result(u, a[1], 'ATTEND_EXISTING', A.focus, A.id);
  const B = await topic(u, a[2], { wording: 'ب' });
  await result(u, a[3], 'ATTEND_EXISTING', B.focus, B.id);
  const C = await topic(u, a[4], { firstName: 'اسم ج' });
  await result(u, a[5], 'NO_THREAD_ACTION');
  const s2 = await newSession(u);
  const b = await units(u, s2, 3);
  const F2 = await focus(u, b[0]);
  await bind(u, F2.id, A.id, b[0], 'SESSION_CONTINUITY');
  await result(u, b[0], 'ACTIVATE_EXISTING_IN_SESSION', F2.id, A.id);
  await result(u, b[1], 'ATTEND_EXISTING', F2.id, A.id);
  const F3 = await focus(u, b[2]);
  await result(u, b[2], 'IDENTITY_AMBIGUOUS', F3.id, null, [B.id, C.id]);
  return { u, s0, s1, s2, a, b, A, B, C, F2: F2.id, F3: F3.id };
}
/** A SYNTHETIC LEDGER ROW (stage 1 forms none): through the ledger's own triggers (fence, validation, Session bounds). */
async function revision(w, fields) {
  await owner();
  const id = randomUUID();
  const r = { kind: 'NAME', author: 'OPERATOR', reason: 'VERIFY_0253', ...fields };
  const head = (await one('SELECT cognition_private.revision_head_v1($1) h', [r.thread])).h;
  await q(`INSERT INTO cognition_private.understanding_revisions (id, user_id, revision_kind, author, reason_code, thread_id, related_thread_id, relation,
             subject_cu_id, subject_focus_id, reading_id, name_text, reinstates_revision_id, supersedes_revision_id, evidence_item_id, anchor_session_id,
             source_cu_id)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17)`,
  [id, w.u, r.kind, r.author, r.reason, r.thread, r.related ?? null, r.relation ?? null, r.cu ?? null, r.focus ?? null, r.reading ?? null,
    r.name ?? null, r.reinstates ?? null, head, r.evidence ?? null, r.session ?? null, r.source ?? null]);
  return id;
}
/** An IDENTITY / KNOWLEDGE evidence item resting on the person's own unit (0238's writer; INTERPRETATION ACTIVE in this rolled-back transaction). */
async function evidenceItem(w, unit, itemClass = 'IDENTITY') {
  await owner();
  await setMode(w.u, 'INTERPRETATION', 'ACTIVE');
  await asRole('service_role');
  const itemId = randomUUID();
  const [r] = await rows('SELECT * FROM public.server_record_evidence_item_v1($1, $2::jsonb)', [w.u, JSON.stringify({
    itemId, responsibility: 'INTERPRETATION', itemClass, itemKind: 'TOPIC_IDENTITY', references: [{ cuId: unit.id, owner: 'STATED' }] })]);
  await owner();
  assert.equal(r.outcome, 'APPLIED', 'the evidence item is recorded');
  return itemId;
}
async function setMode(u, responsibility, mode) {
  await owner();
  const [r] = await rows("SELECT outcome FROM cognition_private.operator_set_activation_mode_v1($1, $2, $3, 'VERIFY_0253')", [u, responsibility, mode]);
  return r.outcome;
}
async function suppress(u, kind, ids) {
  await owner();
  return (await one('SELECT * FROM public.server_suppress_cognitive_subjects_v1($1, gen_random_uuid(), $2, $3::uuid[])', [u, kind, ids])).outcome;
}

// ------------------------------------------------------------------------------------------------------------ readers
const as = (u, fn, args = []) => rt.call(u, fn, args);
const topicNames = async (u) => Object.fromEntries((await rows('SELECT thread_id, name FROM andeel_reply_intent_private.topic_names_v1($1)', [u]))
  .map((r) => [r.thread_id, r.name]));
const resolveTopic = async (u, s, text) => (await rows('SELECT thread_id FROM andeel_reply_intent_private.resolve_topic_v1($1, $2, $3)', [u, s, text])).map((r) => r.thread_id);
const positions = async (u, t) => (await rows('SELECT session_id, sp FROM andeel_reply_intent_private.topic_positions_v1($1, $2) ORDER BY 1, 2', [u, t]))
  .map((r) => `${r.session_id}:${r.sp}`);
const sessionTopics = async (u, s) => (await rows('SELECT thread_id FROM public.session_thread_ids_v1($1, $2)', [u, s])).map((r) => r.thread_id).sort();
const resolver = (u, t, s, p) => one('SELECT * FROM replay_private.resolve_thread_name_at_v1($1, $2, $3, $4)', [u, t, s, p]);
const worldThreads = async (u) => {
  const [r] = await as(u, 'public.get_user_current_personal_world_v1()');
  return r.threads;
};
const worldIds = async (u) => (await worldThreads(u)).map((t) => t.threadId ?? t.thread_id ?? t.id).sort();
const v1 = async (u, s, tc) => (await as(u, 'public.get_session_historical_projection_v1(uuid,integer)', [s, tc]))[0];
const v1Topics = async (u, s, tc) => (await v1(u, s, tc)).threads.map((t) => t.threadId ?? t.id).sort();
const dossier = async (u) => {
  const v = (await one('SELECT coalesce((SELECT current_version FROM public.conversation_world_thread_identity_clocks WHERE user_id = $1), 0)::bigint v', [u])).v;
  return (await rows('SELECT thread_id FROM public.get_conversation_thread_identity_dossier_page_v1($1, $2, NULL, 64)', [u, v])).map((r) => r.thread_id).sort();
};
const unitThread = async (cu, s = null, p = null) => (await one('SELECT thread_id FROM cognition_private.projected_unit_results_v1($1, $2) WHERE cu_id = $3', [s, p, cu]))?.thread_id ?? null;
const focusThread = async (f, s = null, p = null) => (await one('SELECT thread_id FROM cognition_private.projected_focus_bindings_v1($1, $2) WHERE emerging_focus_id = $3', [s, p, f]))?.thread_id ?? null;
const attention = async (u, call) => (await rows('SELECT thread_id FROM public.server_read_call_attention_threads_v1($1, $2, 16)', [u, call])).map((r) => r.thread_id).sort();
const sorted = (...ids) => [...ids].sort();

/** One reader call as a value: its rows, or the refusal's code (a refusal is part of what a reader answers). */
async function capture(work) {
  await q('SAVEPOINT capture');
  try {
    const value = await work();
    await q('RELEASE SAVEPOINT capture');
    return JSON.parse(JSON.stringify(value));
  } catch (error) {
    await q('ROLLBACK TO SAVEPOINT capture');
    await owner();
    return { refused: error.code ?? 'ERROR', message: String(error.message).slice(0, 120) };
  }
}
/** Every re-pointed reader over the fixture world, as values. */
async function snapshot(w, call) {
  const out = {};
  const threads = [w.A.id, w.B.id, w.C.id, ...(w.s0?.threads ?? [])];
  out.world = await capture(() => as(w.u, 'public.get_user_current_personal_world_v1()'));
  for (const [s, head] of [[w.s1, 6], [w.s2, 3], ...(w.s0 ? [[w.s0.session, 7]] : [])]) {
    for (let p = 1; p <= head; p += 1) {
      out[`v1:${s}:${p}`] = await capture(() => as(w.u, 'public.get_session_historical_projection_v1(uuid,integer)', [s, p]));
      out[`v2:${s}:${p}`] = await capture(() => as(w.u, 'public.get_session_historical_projection_v2(uuid,integer)', [s, p]));
      for (const t of threads) out[`name:${t}:${s}:${p}`] = await capture(() => resolver(w.u, t, s, p));
    }
    out[`session-topics:${s}`] = await capture(() => rows('SELECT * FROM public.session_thread_ids_v1($1, $2)', [w.u, s]));
    out[`focus-context:${s}`] = await capture(() => rows('SELECT * FROM public.get_conversation_focus_thread_runtime_context_v1($1, $2)', [s, w.u]));
    out[`lifecycle-context:${s}`] = await capture(() => rows('SELECT * FROM public.get_conversation_thread_lifecycle_runtime_context_v1($1, $2)', [s, w.u]));
    out[`reading-context:${s}`] = await capture(() => as(w.u, 'public.get_my_reading_context_v5(uuid,text[],real[],text,integer,integer)',
      [s, ['أ', 'ب'], null, null, null, 8]));
    out[`unified-reading-context:${s}`] = await capture(() => as(w.u, 'public.get_my_unified_reading_context_v1(uuid,text[],real[],text,integer,integer)', [s, ['أ', 'ب'], null, null, null, 8]));
  }
  for (const t of threads) {
    out[`positions:${t}`] = await capture(() => rows('SELECT * FROM andeel_reply_intent_private.topic_positions_v1($1, $2)', [w.u, t]));
    out[`conversations:${t}`] = await capture(() => as(w.u, 'public.get_my_thread_conversations_v1(uuid,timestamp with time zone,uuid,integer)', [t, null, null, 50]));
    out[`knowledge:${t}`] = await capture(() => as(w.u, 'public.get_my_thread_knowledge_v2(uuid,integer,integer,text)', [t, 32, null, null]));
    for (const unit of [...w.a, ...w.b, ...(w.s0?.units ?? []).map((id) => ({ id }))]) {
      out[`cu-relation:${unit.id}:${t}`] = await capture(() => rows('SELECT * FROM public.conversation_thread_cu_relation_v1($1, $2)', [unit.id, t]));
    }
  }
  for (const unit of [...w.a, ...w.b, ...(w.s0?.units ?? []).map((id) => ({ id, turn: id }))]) {
    out[`live-focus:${unit.id}`] = await capture(() => rows(`SELECT d.* FROM public.conversation_units c
        CROSS JOIN LATERAL public.derive_conversation_effective_live_focus_v1(c) d WHERE c.id = $1`, [unit.id]));
    out[`lifecycle:${unit.id}`] = await capture(() => rows(`SELECT public.derive_conversation_thread_lifecycle_transitions_v1(c) AS d
        FROM public.conversation_units c WHERE c.id = $1`, [unit.id]));
    out[`turn-attention:${unit.turn}`] = await capture(() => rows('SELECT * FROM voice_private.call_attention_turn_threads_v1($1) x', [unit.turn]));
  }
  out.names = await capture(() => rows('SELECT * FROM andeel_reply_intent_private.topic_names_v1($1) ORDER BY 1', [w.u]));
  for (const text of ['اسم أ', 'اسم ج', 'أ', 'ب', 'لا شيء']) {
    out[`resolve:${text}`] = await capture(() => rows('SELECT * FROM andeel_reply_intent_private.resolve_topic_v1($1, $2, $3)', [w.u, w.s1, text]));
  }
  out.dossier = await capture(() => dossier(w.u));
  out.attention = await capture(() => rows('SELECT * FROM public.server_read_call_attention_threads_v1($1, $2, 16)', [w.u, call]));
  return out;
}
/** Installs every re-pointed reader's pre-0253 body (0253's counted edits reversed), inside the open transaction. */
async function installPre0253() {
  await owner();
  for (const fn of EDITED_0253) {
    const live = before0329(fn, before0328(fn, (await one('SELECT pg_get_functiondef($1::regprocedure) d', [fn])).d));
    // RE-ANCHORED by R3 WP4-A (0326, declared): the pre-0253 session map is the live one without 0326's edits either.
    const before = reverse0253(fn === SESSION_MAP_0326 ? before0326(fn, live) : live, fn);
    assert.ok(!before.includes('0253') && !/current_thread_names_v1|projected_(focus_bindings|unit_results)_v1|thread_in_force_v1|name_revision_at_v1|revision_readable_v1/u.test(before),
      `${fn}: the reversed body is the pre-0253 body`);
    await q(before);
  }
}
async function rewrite(fn, from, to) {
  await owner();
  const body = (await one('SELECT pg_get_functiondef($1::regprocedure) d', [fn])).d;
  assert.equal(body.split(from).length - 1, 1, `${fn}: the control's weakening matches once`);
  await q(body.replace(from, () => to));
}
async function openReplay(u, s) {
  await rt.setGate();
  const [r] = await rt.call(u, OPEN, [randomUUID(), s, null, null, null]);
  await owner();
  assert.equal(r.outcome, 'OPENED', 'the Replay opens');
  return r;
}
const digestEquality = async (u) => {
  await owner();
  const r = await one('SELECT * FROM cognition_private.replay_digest_equality_v1($1)', [u]);
  return Object.fromEntries(Object.entries(r).map(([k, v]) => [k, Number(v)]));
};
const nameEquality = async (u, version = 'v2') => {
  const r = await one(`SELECT * FROM cognition_private.as_of_name_equality_${version}($1)`, [u]);
  return { checked: Number(r.checked), mismatched: Number(r.mismatched), revised: Number(r.revised) };
};

// ------------------------------------------------------------------------------------------------------------ scenarios
async function verifyCatalogue(report) {
  await report.section('C0 catalogue: private primitives, inlinable relations, the declared edits exactly, earlier edits kept, no raw reader left', async () => {
    await owner();
    assert.deepEqual([...EDITED_0253].sort(), [...EXPECTED_EDITED].sort(), 'the migration edits exactly the declared readers');
    const added = (await rows(`SELECT p.oid::regprocedure::text f FROM pg_proc p WHERE p.pronamespace = 'cognition_private'::regnamespace
        AND p.proname IN ('revision_readable_v1', 'revision_in_view_v1', 'name_revision_at_v1', 'focus_revision_at_v1', 'unit_revision_at_v1',
          'current_thread_names_v1', 'projected_focus_bindings_v1', 'projected_unit_results_v1', 'thread_in_force_v1', 'understanding_latest_at_v1',
          'understanding_facets_at_v1', 'understanding_relation_at_v1', 'as_of_name_equality_v2', 'replay_digest_equality_v1') ORDER BY 1`)).map((r) => r.f);
    assert.equal(added.length, 14, 'every primitive exists');
    for (const fn of added) {
      const p = await one('SELECT pg_get_userbyid(proowner) o FROM pg_proc WHERE oid = $1::regprocedure', [fn]);
      assert.equal(p.o, 'postgres', `${fn}: postgres-owned`);
      for (const role of ['anon', 'authenticated', 'service_role']) {
        assert.equal((await one("SELECT has_function_privilege($1, $2::regprocedure, 'EXECUTE') x", [role, fn])).x, false, `${fn}: ${role} cannot execute it`);
      }
    }
    for (const fn of RELATIONS) {
      const p = await one(`SELECT p.prosecdef, p.proconfig, p.provolatile, l.lanname FROM pg_proc p JOIN pg_language l ON l.oid = p.prolang
          WHERE p.oid = $1::regprocedure`, [fn]);
      assert.deepEqual([p.prosecdef, p.proconfig, p.provolatile, p.lanname], [false, null, 's', 'sql'], `${fn}: inlinable`);
    }
    const plan = (await rows(`EXPLAIN SELECT b.thread_id FROM cognition_private.projected_focus_bindings_v1(NULL, NULL) b
        JOIN cognition_private.projected_unit_results_v1($1::uuid, 3) r ON r.emerging_focus_id = b.emerging_focus_id
        LEFT JOIN cognition_private.current_thread_names_v1() n ON n.thread_id = b.thread_id WHERE b.session_id = $1::uuid`, [randomUUID()]))
      .map((r) => r['QUERY PLAN']).join('\n');
    assert.ok(!/Function Scan/u.test(plan), 'the relations are inlined into the reader (no Function Scan)');
    for (const fn of EDITED_0253) {
      const live = before0329(fn, before0328(fn, (await one('SELECT pg_get_functiondef($1::regprocedure) d', [fn])).d));
      const edits = declaredEdits0253(fn);
      assert.ok(edits.length > 0, `${fn}: declared edits`);
      // RE-ANCHORED by ARC 2 Stage 6A (0303, declared): four of them read the committed relations again.
      if (!returned0303(live, fn)) for (const e of edits) assert.equal(live.split(e.to).length - 1, e.count, `${fn}: carries 0253's edit ${e.count} time(s)`);
      reverse0253(live, fn);
      for (const mark of EARLIER_MARKS[fn] ?? []) assert.ok(live.includes(mark), `${fn}: keeps ${mark}`);
    }
    const raw = await rows(`SELECT p.oid::regprocedure::text f FROM pg_proc p WHERE p.oid = ANY ($1::regprocedure[])
        AND p.oid <> 'replay_private.resolve_thread_name_at_v1(uuid,uuid,uuid,integer)'::regprocedure
        AND p.pronamespace <> 'cognition_private'::regnamespace
        AND (p.prosrc ~ 'public\\.conversation_thread_semantic_names[^_]' OR p.prosrc ~ 'FROM public\\.conversation_thread_focus_bindings '
             OR p.prosrc ~ 'JOIN public\\.conversation_thread_focus_bindings ' OR p.prosrc ~ 'FROM public\\.conversation_thread_semantic_unit_results '
             OR p.prosrc ~ 'JOIN public\\.conversation_thread_semantic_unit_results ')`, [await Promise.all(EDITED_0253.map((fn) => holder0328(rows, fn)))]);
    assert.deepEqual(raw.map((r) => r.f).filter((f) => !RETURNED_0303.some((fn) => fn.replace('public.', '').startsWith(f.replace('public.', '').split('(')[0]))), [], 'no re-pointed reader reads a raw first name, first binding or unit result');
    assert.ok(LEDGER_READERS_ADDED_0253.length > 0);
    assert.equal(Number((await one("SELECT count(*) n FROM pg_indexes WHERE indexname = 'isr01_semantic_unit_results_focus_idx'")).n), 1, 'the focus index');
    assert.equal(Number((await one('SELECT count(*) n FROM cognition_private.understanding_revisions')).n), 0, 'stage 1: the ledger is empty');
  });
}

async function verifyBehaviour(report) {
  const scenario = async (name, body) => {
    await owner();
    await q('BEGIN');
    try {
      await report.isolated(name, body);
    } finally {
      await q('ROLLBACK').catch(() => undefined);
    }
  };

  await scenario('I1 EMPTY LEDGER = TODAY: every re-pointed reader answers byte for byte its pre-0253 body; the relations equal their tables', async () => {
    const w = await world({ full: true });
    const call = await fixtureCall(q, rows, { id: randomUUID(), user: w.u, session: w.s2, startedAt: new Date().toISOString() });
    await owner();
    for (const [s, p] of [[null, null], [w.s1, 1], [w.s1, 6], [w.s2, 2]]) {
      assert.deepEqual(await rows('SELECT * FROM cognition_private.projected_focus_bindings_v1($1, $2) WHERE user_id = $3 ORDER BY emerging_focus_id', [s, p, w.u]),
        await rows('SELECT * FROM public.conversation_thread_focus_bindings WHERE user_id = $1 ORDER BY emerging_focus_id', [w.u]), `bindings at ${s}:${p}`);
      assert.deepEqual(await rows('SELECT * FROM cognition_private.projected_unit_results_v1($1, $2) WHERE user_id = $3 ORDER BY cu_id', [s, p, w.u]),
        await rows('SELECT * FROM public.conversation_thread_semantic_unit_results WHERE user_id = $1 ORDER BY cu_id', [w.u]), `unit results at ${s}:${p}`);
    }
    assert.deepEqual(await rows('SELECT * FROM cognition_private.current_thread_names_v1() WHERE user_id = $1 ORDER BY thread_id', [w.u]),
      await rows('SELECT thread_id, user_id, name_text FROM public.conversation_thread_semantic_names WHERE user_id = $1 ORDER BY thread_id', [w.u]), 'names');
    for (const t of [w.A.id, w.B.id, w.C.id]) {
      assert.equal((await one('SELECT cognition_private.thread_in_force_v1($1, $2, NULL, NULL) x', [w.u, t])).x, true);
    }
    const now = await snapshot(w, call);
    // The fixture is not vacuous: the readers see its topics.
    assert.deepEqual(sorted(...now.dossier), sorted(w.A.id, w.B.id, w.C.id, ...w.s0.threads), 'the dossier sees the topics');
    assert.ok(now['v1:' + w.s2 + ':1'][0].threads.some((t) => (t.threadId ?? t.id) === w.A.id), 'the continuity binding shows in the past');
    assert.equal(now['name:' + w.A.id + ':' + w.s1 + ':1'].name_source, 'QANDEEL_NAME');
    for (const key of [`focus-context:${w.s0.session}`, `lifecycle-context:${w.s0.session}`, ...w.s0.units.map((id) => `cu-relation:${id}:${w.s0.threads[0]}`),
      ...w.s0.units.map((id) => `live-focus:${id}`), ...w.s0.units.map((id) => `lifecycle:${id}`)]) {
      assert.ok(!now[key]?.refused, `${key} answers on the complete semantic history (${now[key]?.refused})`);
    }
    assert.ok(now[`lifecycle-context:${w.s0.session}`][0].session_focus_thread_bindings.length === 2, 'the T-03D bindings are read');
    const refused = Object.values(now).filter((v) => v?.refused).length;
    console.log(`0253 I1 readers compared: ${Object.keys(now).length} (refusals compared as refusals: ${refused})`);
    await installPre0253();
    const before = await snapshot(w, call);
    assert.equal(Object.keys(now).length, Object.keys(before).length);
    for (const key of Object.keys(now)) assert.deepEqual(now[key], before[key], `${key}: identical to the pre-0253 body`);
  });

  await scenario('N1 NAME: the current name changes everywhere it is shown; an as-of reading before the revision does not; alias first; A1-H1 names', async () => {
    const w = await world();
    const call = await fixtureCall(q, rows, { id: randomUUID(), user: w.u, session: w.s2, startedAt: new Date().toISOString() });
    await owner();
    const rev = await revision(w, { thread: w.A.id, name: 'اسم جديد' });
    // Current: every present reader shows the revised name.
    assert.equal((await topicNames(w.u))[w.A.id], 'اسم جديد', 'the reply\'s topic names');
    assert.deepEqual(await resolveTopic(w.u, w.s1, 'اسم جديد'), [w.A.id], 'the reply resolves the revised name');
    assert.ok(JSON.stringify(await worldThreads(w.u)).includes('اسم جديد'), 'the world');
    assert.ok(!JSON.stringify(await worldThreads(w.u)).includes('اسم أ'), 'the first name is no longer the current name');
    assert.ok(JSON.stringify((await as(w.u, 'public.get_session_historical_projection_v2(uuid,integer)', [w.s1, 3]))).includes('اسم جديد'), 'v2: present names');
    assert.ok(JSON.stringify(await rows('SELECT * FROM public.server_read_call_attention_threads_v1($1, $2, 16)', [w.u, call])).includes('اسم جديد'), 'attention');
    assert.ok(JSON.stringify(await as(w.u, 'public.get_my_thread_knowledge_v2(uuid,integer,integer,text)', [w.A.id, 32, null, null])).includes('اسم جديد'), 'knowledge');
    // As-of: not before the revision's bound in each Session; after it; and from the start of a later Session.
    for (let p = 1; p <= 6; p += 1) {
      const r = await resolver(w.u, w.A.id, w.s1, p);
      assert.deepEqual([r.name_text, r.name_source], ['اسم أ', 'QANDEEL_NAME'], `s1 position ${p} keeps the name it had then`);
    }
    for (let p = 1; p <= 3; p += 1) assert.equal((await resolver(w.u, w.A.id, w.s2, p)).name_text, 'اسم أ', `s2 position ${p}`);
    await units(w.u, w.s1, 1);
    assert.deepEqual({ ...(await resolver(w.u, w.A.id, w.s1, 7)) }, { name_text: 'اسم جديد', name_source: 'QANDEEL_NAME', evidence: 'BOUND' }, 'known after its bound');
    const s3 = await newSession(w.u);
    await units(w.u, s3, 1);
    assert.deepEqual({ ...(await resolver(w.u, w.A.id, s3, 1)) }, { name_text: 'اسم جديد', name_source: 'QANDEEL_NAME', evidence: 'LATER_SESSION' });
    // A1-H1 names: the as-of projection equals the resolver at every position, revised ones included.
    const eq = await nameEquality(w.u);
    assert.equal(eq.mismatched, 0, 'the as-of name equals the Replay resolver everywhere');
    assert.ok(eq.revised >= 2 && eq.checked > eq.revised, 'revised positions are compared too');
    assert.equal((await nameEquality(w.u, 'v1')).mismatched, 0, 'v1 (revised positions excluded) unchanged');
    // A newer revision supersedes; the person's alias keeps precedence over every ANDEEL name.
    await revision(w, { thread: w.A.id, name: 'اسم أحدث' });
    assert.equal((await topicNames(w.u))[w.A.id], 'اسم أحدث', 'the latest in force');
    await as(w.u, 'public.set_conversation_thread_alias_v1(uuid,text)', [w.A.id, 'اسمي']);
    await owner();
    assert.equal((await topicNames(w.u))[w.A.id], 'اسمي', 'the alias first');
    await units(w.u, w.s1, 1);
    assert.equal((await resolver(w.u, w.A.id, w.s1, 8)).name_source, 'USER_ALIAS');
    assert.equal((await nameEquality(w.u)).mismatched, 0);
    // A topic named only by a revision appears in the current names.
    await revision(w, { thread: w.B.id, name: 'اسم ب' });
    assert.equal((await topicNames(w.u))[w.B.id], 'اسم ب');
    void rev;
  });

  await scenario('A1 REATTRIBUTION: current readers follow a re-attributed focus / unit; the as-of projection only after the bound; newest wins', async () => {
    const w = await world();
    const call = await fixtureCall(q, rows, { id: randomUUID(), user: w.u, session: w.s2, startedAt: new Date().toISOString() });
    await owner();
    assert.deepEqual(await sessionTopics(w.u, w.s2), [w.A.id]);
    assert.deepEqual(await v1Topics(w.u, w.s2, 3), [w.A.id], 'the past of Session 2 holds A by continuity');
    // The continuity focus of Session 2 re-attributed from A to C.
    await revision(w, { kind: 'REATTRIBUTION', thread: w.C.id, focus: w.F2 });
    assert.equal(await focusThread(w.F2), w.C.id, 'current binding');
    assert.deepEqual([await unitThread(w.b[0].id), await unitThread(w.b[1].id)], [w.C.id, w.C.id], 'the focus\'s attributed units follow it');
    assert.equal(await unitThread(w.b[2].id), null, 'an ambiguous unit is never attributed by a focus revision');
    assert.deepEqual(await sessionTopics(w.u, w.s2), [w.C.id], 'the Session\'s topics');
    assert.ok((await positions(w.u, w.C.id)).includes(`${w.s2}:1`), 'C\'s positions');
    assert.ok(!(await positions(w.u, w.A.id)).some((x) => x.startsWith(w.s2)), 'A has none in Session 2 any more');
    const conv = await as(w.u, 'public.get_my_thread_conversations_v1(uuid,timestamp with time zone,uuid,integer)', [w.C.id, null, null, 50]);
    assert.ok(conv.some((r) => r.session_id === w.s2), 'C\'s conversations');
    await owner();
    assert.ok((await attention(w.u, call)).includes(w.C.id), 'the call\'s attention topics');
    // As-of: unchanged up to the bound (Session 2 head 3), the revision after it.
    for (let p = 1; p <= 3; p += 1) {
      assert.equal(await focusThread(w.F2, w.s2, p), w.A.id, `as-of binding at ${p}`);
      assert.deepEqual(await v1Topics(w.u, w.s2, p), p >= 1 ? [w.A.id] : [], `the past at ${p} is unchanged`);
    }
    await units(w.u, w.s2, 1);
    assert.equal(await focusThread(w.F2, w.s2, 4), w.C.id, 'known after its bound');
    assert.deepEqual(await v1Topics(w.u, w.s2, 4), [w.C.id], 'the past from position 4 shows it');
    // A unit re-attributed on its own; the newest of a unit's own and its focus's revision is in force.
    await revision(w, { kind: 'REATTRIBUTION', thread: w.B.id, cu: w.a[1].id });
    assert.equal(await unitThread(w.a[1].id), w.B.id, 'the unit\'s own revision');
    assert.equal(await unitThread(w.a[0].id), w.A.id, 'its neighbour is untouched');
    await revision(w, { kind: 'REATTRIBUTION', thread: w.C.id, focus: w.A.focus });
    assert.equal(await unitThread(w.a[1].id), w.C.id, 'a newer focus revision wins');
    await revision(w, { kind: 'REATTRIBUTION', thread: w.B.id, cu: w.a[1].id });
    assert.equal(await unitThread(w.a[1].id), w.B.id, 'a newer unit revision wins again');
    assert.equal(await unitThread(w.a[5].id), null, 'a unit with no topic action is never attributed by a focus revision');
    assert.equal(await unitThread(w.a[1].id, w.s1, 6), w.A.id, 'as-of in Session 1 before the bound: the stored attribution');
    // Establishment facts are not projected: A was established by its own focus.
    assert.equal((await one('SELECT grounding_emerging_focus_id g FROM public.conversation_threads WHERE id = $1', [w.A.id])).g, w.A.focus);
  });

  await scenario('K1 GIST, RELATION, SPLIT, READING_VERSION: projected current and as-of, content-free', async () => {
    const w = await world();
    const facets = async (s = null, p = null) => ({ ...(await one('SELECT * FROM cognition_private.understanding_facets_at_v1($1, $2, $3, $4)', [w.u, w.A.id, s, p])) });
    assert.deepEqual(await facets(), { gist_evidence_item_id: null, split_from_thread_id: null, reading_id: null }, 'no revision: the present sources stand');
    const item = await evidenceItem(w, w.a[0], 'KNOWLEDGE');
    await revision(w, { kind: 'GIST', thread: w.A.id, evidence: item });
    await revision(w, { kind: 'SPLIT', thread: w.A.id, related: w.B.id });
    const reading = randomUUID();
    await replica(() => q(`INSERT INTO public.hypotheses (id, user_id, statement, type, domain, scope, origin, status, version)
        VALUES ($1, $2, $3, 'CAUSAL', 'GENERAL', $4, 'SYSTEM_GENERATED', 'CANDIDATE', 1)`, [reading, w.u, PLACEHOLDER, `CONVERSATION_SESSION:${w.s1}`]));
    await revision(w, { kind: 'READING_VERSION', thread: w.A.id, reading });
    await revision(w, { kind: 'RELATION', thread: w.A.id, related: w.C.id, relation: 'PART_OF' });
    assert.deepEqual(await facets(), { gist_evidence_item_id: item, split_from_thread_id: w.B.id, reading_id: reading });
    assert.deepEqual(await facets(w.s1, 6), { gist_evidence_item_id: null, split_from_thread_id: null, reading_id: null }, 'not before the bound');
    const rel = (s, p) => one('SELECT cognition_private.understanding_relation_at_v1($1, $2, $3, $4, $5) r', [w.u, w.A.id, w.C.id, s, p]);
    assert.equal((await rel(null, null)).r, 'PART_OF');
    assert.equal((await rel(w.s1, 6)).r, null);
    await revision(w, { kind: 'RELATION', thread: w.A.id, related: w.C.id, relation: 'NOT_RELATED' });
    assert.equal((await rel(null, null)).r, 'NOT_RELATED', 'the latest in force');
  });

  await scenario('D1 A1-R2 (synthetic rows): MERGE and RETIREMENT stay in force through a rollback to LEGACY; never drawn or offered; history keeps them; reinstatement exact', async () => {
    const w = await world();
    const call = await fixtureCall(q, rows, { id: randomUUID(), user: w.u, session: w.s1, startedAt: new Date().toISOString() });
    await owner();
    const identity = await evidenceItem(w, w.a[3]);
    await setMode(w.u, 'STEWARDSHIP', 'ACTIVE');
    await setMode(w.u, 'RECONCILIATION', 'ACTIVE');
    const merge = await revision(w, { kind: 'MERGE', author: 'RECONCILIATION', thread: w.B.id, related: w.A.id, evidence: identity });
    const retire = await revision(w, { kind: 'RETIREMENT', thread: w.C.id });
    // The rollback: every responsibility back to LEGACY. Corrections stay in force in every mode (§9.4).
    for (const r of ['STEWARDSHIP', 'RECONCILIATION', 'INTERPRETATION']) await setMode(w.u, r, 'LEGACY');
    assert.equal((await one("SELECT count(*) n FROM cognition_private.activation_modes WHERE user_id = $1 AND mode <> 'LEGACY'", [w.u])).n, '0');
    assert.deepEqual(await worldIds(w.u), [w.A.id], 'the world draws neither the merged nor the retired topic');
    assert.deepEqual(Object.keys(await topicNames(w.u)).sort(), [w.A.id], 'the reply is not offered them');
    assert.deepEqual(await resolveTopic(w.u, w.s1, 'اسم ج'), [], 'the retired topic is not resolvable by its name');
    assert.deepEqual(await dossier(w.u), [w.A.id], 'the establishment dossier holds no retired or merged topic: nothing is rebuilt from it');
    assert.ok(!(await attention(w.u, call)).some((t) => t === w.B.id || t === w.C.id), 'no attention topic');
    // History keeps them: attribution and the historical projection.
    assert.deepEqual(await sessionTopics(w.u, w.s1), sorted(w.A.id, w.B.id, w.C.id), 'the Session\'s topics are its history');
    assert.deepEqual(await v1Topics(w.u, w.s1, 6), sorted(w.A.id, w.B.id, w.C.id), 'the past still shows them');
    assert.equal((await one('SELECT count(*) n FROM public.conversation_threads WHERE id = ANY ($1)', [[w.B.id, w.C.id]])).n, '2', 'identity rows kept');
    // A reinstatement restores exactly.
    await revision(w, { kind: 'REINSTATEMENT', thread: w.C.id, reinstates: retire });
    assert.deepEqual(await worldIds(w.u), sorted(w.A.id, w.C.id), 'C restored, B still merged');
    assert.deepEqual(await resolveTopic(w.u, w.s1, 'اسم ج'), [w.C.id]);
    assert.deepEqual(await dossier(w.u), sorted(w.A.id, w.C.id));
    void merge;
  });

  await scenario('D2 A1-R4 (synthetic rows): ACTIVE -> LEGACY: legacy readers read the current projection; no talk re-bound to a retired topic', async () => {
    const w = await world();
    await setMode(w.u, 'STEWARDSHIP', 'ACTIVE');
    await revision(w, { kind: 'REATTRIBUTION', thread: w.C.id, focus: w.F2 });
    await revision(w, { kind: 'RETIREMENT', thread: w.B.id });
    await revision(w, { thread: w.A.id, name: 'اسم مصحح' });
    await setMode(w.u, 'STEWARDSHIP', 'LEGACY');
    // The legacy writers' readers (no mode read: §9.3) see the revised data.
    assert.equal(await focusThread(w.F2), w.C.id, 'the legacy lifecycle reads the re-attributed binding');
    assert.deepEqual(await sessionTopics(w.u, w.s2), [w.C.id], 'the legacy Session-topic reader carries the current attribution');
    assert.deepEqual(await dossier(w.u), sorted(w.A.id, w.C.id), 'the establishment dossier: the retired topic is not a candidate');
    assert.equal((await topicNames(w.u))[w.A.id], 'اسم مصحح', 'the reply uses the corrected name');
    assert.equal((await topicNames(w.u))[w.B.id], undefined);
    // The legacy name writer cannot overwrite a correction: ANDEEL's first-name record wins only where none exists, and
    // the projection puts the correction above it.
    assert.equal((await one('SELECT name_text FROM public.conversation_thread_semantic_names WHERE thread_id = $1', [w.A.id])).name_text, 'اسم أ', 'the first record stays');
    const readers = await rows("SELECT count(*) n FROM pg_proc p WHERE p.oid = ANY ($1::regprocedure[]) AND p.prosrc ~ 'activation_modes|server_activation_mode_v1'", [EDITED_0253]);
    assert.equal(readers[0].n, '0', 'no re-pointed reader reads a mode');
  });

  await scenario('F1 read fences through the projections: barred topic, conversation, unit, evidence - not read, current and as-of', async () => {
    const w = await world();
    // A NAME revision anchored in Session 2 (an in-Session correction resting on its unit).
    await revision(w, { thread: w.A.id, name: 'اسم من المحادثة', session: w.s2, source: w.b[1].id });
    assert.equal((await topicNames(w.u))[w.A.id], 'اسم من المحادثة');
    await units(w.u, w.s2, 1);
    assert.equal((await resolver(w.u, w.A.id, w.s2, 4)).name_text, 'اسم من المحادثة', 'same-position event, known at the head');
    // A unit-level re-attribution of an S1 unit, and a merge resting on evidence citing another S1 unit.
    await revision(w, { kind: 'REATTRIBUTION', thread: w.C.id, cu: w.a[3].id });
    assert.equal(await unitThread(w.a[3].id), w.C.id);
    const identity = await evidenceItem(w, w.a[5]);
    await revision(w, { kind: 'MERGE', author: 'RECONCILIATION', thread: w.B.id, related: w.A.id, evidence: identity });
    assert.equal((await one('SELECT status FROM cognition_private.understanding_status_at_v1($1, $2, NULL, NULL)', [w.u, w.B.id])).status, 'MERGED');
    // The person deletes Session 2: the revision resting on it is not read any more - the first name returns, as-of too.
    assert.equal(await suppress(w.u, 'SESSION', [w.s2]), 'SUPPRESSED');
    assert.equal((await topicNames(w.u))[w.A.id], 'اسم أ', 'current: the barred correction is not read');
    assert.equal((await one('SELECT name_text FROM cognition_private.understanding_name_at_v1($1, $2, NULL, NULL)', [w.u, w.A.id])).name_text, 'اسم أ');
    // The unit: its own re-attribution is not read.
    assert.equal(await suppress(w.u, 'UNIT', [w.a[3].id]), 'SUPPRESSED');
    assert.equal(await unitThread(w.a[3].id), w.B.id, 'the barred unit\'s re-attribution is not read');
    // The evidence: a merge resting on a barred unit is not in force.
    assert.equal(await suppress(w.u, 'UNIT', [w.a[5].id]), 'SUPPRESSED');
    assert.equal((await one('SELECT status FROM cognition_private.understanding_status_at_v1($1, $2, NULL, NULL)', [w.u, w.B.id])).status, 'ACTIVE');
    assert.equal((await one('SELECT cognition_private.thread_in_force_v1($1, $2, NULL, NULL) x', [w.u, w.B.id])).x, true);
    // The topic: a re-attribution TO a barred topic is not read; the stored attribution stands.
    await revision(w, { kind: 'REATTRIBUTION', thread: w.C.id, focus: w.B.focus });
    assert.equal(await focusThread(w.B.focus), w.C.id);
    assert.equal(await suppress(w.u, 'THREAD', [w.C.id]), 'SUPPRESSED');
    assert.equal(await focusThread(w.B.focus), w.B.id, 'a re-attribution to a barred topic is not read');
    assert.equal(await focusThread(w.B.focus, w.s1, 6), w.B.id, 'nor as-of');
  });

  await scenario('E1 erasure: 0237 topic deletion erases the revisions naming it; the readers answer as before them; the account erasure leaves nothing', async () => {
    const w = await world();
    const before = { topics: await sessionTopics(w.u, w.s2), names: await topicNames(w.u) };
    await revision(w, { kind: 'REATTRIBUTION', thread: w.C.id, focus: w.F2 });
    await revision(w, { thread: w.C.id, name: 'اسم ج جديد' });
    assert.deepEqual(await sessionTopics(w.u, w.s2), [w.C.id]);
    assert.equal(await suppress(w.u, 'THREAD', [w.C.id]), 'SUPPRESSED');
    const run = (await one(`SELECT id FROM cognition_private.erasure_runs WHERE user_id = $1 AND origin = 'OWNER_DELETION' AND subject_kind = 'THREAD'
        AND subject_id = $2`, [w.u, w.C.id])).id;
    let end;
    for (let i = 0; i < 30; i += 1) {
      await asRole('service_role');
      [end] = await rows('SELECT * FROM public.server_erase_cognitive_run_v1($1, 64)', [run]);
      await owner();
      if (!['IN_PROGRESS', 'RETRY'].includes(end.outcome)) break;
    }
    assert.equal(end.outcome, 'ERASED');
    assert.equal(Number((await one('SELECT count(*) n FROM cognition_private.understanding_revisions WHERE user_id = $1', [w.u])).n), 0, 'the revisions naming it are erased');
    assert.deepEqual(await sessionTopics(w.u, w.s2), before.topics, 'the attribution is what it was before the revisions');
    assert.equal((await topicNames(w.u))[w.A.id], before.names[w.A.id]);
    // The account erasure: nothing of the person's ledger remains.
    await revision(w, { thread: w.A.id, name: 'اسم أخير' });
    const [del] = await rows(`INSERT INTO personal_data_private.account_deletions (user_id, command_id, status, requested_at, final_at)
        VALUES ($1, gen_random_uuid(), 'SCHEDULED', clock_timestamp() - interval '8 days', clock_timestamp() - interval '1 day') RETURNING id`, [w.u]);
    await asRole('service_role');
    const [{ outcome }] = await rows('SELECT public.server_erase_account_v1($1) AS outcome', [del.id]);
    await owner();
    assert.equal(outcome, 'ERASED');
    assert.deepEqual([Number((await one('SELECT count(*) n FROM cognition_private.understanding_revisions WHERE user_id = $1', [w.u])).n),
      Number((await one('SELECT count(*) n FROM cognition_private.understanding_revision_session_bounds WHERE user_id = $1', [w.u])).n)], [0, 0]);
  });

  await scenario('H1 A1-H1 ON THE DIGEST: every bound point and version re-derives exactly - new way and old way - before and after revisions', async () => {
    const w = await world();
    const r1 = await openReplay(w.u, w.s1);
    const r2 = await openReplay(w.u, w.s2);
    const bound = await digestEquality(w.u);
    assert.deepEqual(bound, { replays: 2, projections: 2, points: 9, point_mismatches: 0, projection_mismatches: 0, unavailable: 0 },
      'the re-pointed projection reproduces every bound digest (empty ledger)');
    // The old way: the pre-0253 projection reproduces them too (same transaction, then the live bodies back).
    await q('SAVEPOINT old_way');
    await installPre0253();
    assert.deepEqual(await digestEquality(w.u), bound, 'the pre-0253 projection reproduces the same digests');
    await q('ROLLBACK TO SAVEPOINT old_way');
    // Revisions after the Replays: their bound digests are unchanged (as-of: never hindsight).
    await revision(w, { kind: 'REATTRIBUTION', thread: w.C.id, focus: w.F2 });
    await revision(w, { kind: 'REATTRIBUTION', thread: w.B.id, cu: w.a[1].id });
    await revision(w, { thread: w.A.id, name: 'اسم بعد' });
    await revision(w, { kind: 'RETIREMENT', thread: w.B.id });
    assert.deepEqual(await digestEquality(w.u), bound, 'revisions recorded after a Replay leave its digest exactly as bound');
    // A Replay opened after them (the conversation went on) binds the as-of state, and also re-derives exactly.
    await units(w.u, w.s2, 2);
    const r3 = await openReplay(w.u, w.s2);
    const after = await digestEquality(w.u);
    assert.deepEqual(after, { replays: 3, projections: 3, points: 14, point_mismatches: 0, projection_mismatches: 0, unavailable: 0 });
    const last = await one(`SELECT pt.point_digest d FROM public.replay_versions v JOIN public.replay_analytical_projection_points pt
        ON pt.projection_version_id = v.analytical_projection_version_id WHERE v.id = $1 ORDER BY pt.selected_ordinal DESC LIMIT 1 OFFSET 1`, [r3.replay_version_id]);
    const early = await one(`SELECT pt.point_digest d FROM public.replay_versions v JOIN public.replay_analytical_projection_points pt
        ON pt.projection_version_id = v.analytical_projection_version_id WHERE v.id = $1 ORDER BY pt.selected_ordinal LIMIT 1`, [r3.replay_version_id]);
    const earlyBefore = await one(`SELECT pt.point_digest d FROM public.replay_versions v JOIN public.replay_analytical_projection_points pt
        ON pt.projection_version_id = v.analytical_projection_version_id WHERE v.id = $1 ORDER BY pt.selected_ordinal LIMIT 1`, [r2.replay_version_id]);
    assert.equal(early.d, earlyBefore.d, 'an early position of the later Replay binds what was known then');
    assert.ok(last.d, 'the later position is bound');
    void r1;
  });

  // ---------------------------------------------------------------------------------------------- negative controls
  await scenario('X1 NEGATIVE CONTROL: the as-of projection reading the CURRENT view is caught by the digest equality (A1-H1)', async () => {
    const w = await world();
    await openReplay(w.u, w.s2);
    await revision(w, { kind: 'REATTRIBUTION', thread: w.C.id, focus: w.F2 });
    assert.equal((await digestEquality(w.u)).point_mismatches, 0, 'with the as-of view: equal');
    const live = (await one('SELECT pg_get_functiondef($1::regprocedure) d', [await holder0328(rows, 'public.get_session_historical_projection_v1(uuid,integer)')])).d;
    const weakened = live.split('projected_focus_bindings_v1(p_session_id, p_tc)').join('projected_focus_bindings_v1(NULL, NULL)');
    assert.notEqual(weakened, live);
    await q(weakened);
    assert.ok((await digestEquality(w.u)).point_mismatches > 0, 'weakened: hindsight in a bound point is detected');
  });

  await scenario('X2 NEGATIVE CONTROL: the Replay resolver ignoring the revision\'s bound is caught by the A1-H1 name equality', async () => {
    const w = await world();
    await revision(w, { thread: w.A.id, name: 'اسم جديد' });
    assert.equal((await nameEquality(w.u)).mismatched, 0);
    await rewrite('replay_private.resolve_thread_name_at_v1(uuid,uuid,uuid,integer)',
      'cognition_private.name_revision_at_v1(p_user_id, p_thread_id, p_session_id, p_sp)', 'cognition_private.name_revision_at_v1(p_user_id, p_thread_id, NULL, NULL)');
    assert.ok((await nameEquality(w.u)).mismatched > 0, 'weakened: the revised name shown before it was known is detected');
  });

  await scenario('X3 NEGATIVE CONTROL: without the read fence a revision resting on a deleted conversation is still read', async () => {
    const w = await world();
    await revision(w, { thread: w.A.id, name: 'اسم من المحادثة', session: w.s2, source: w.b[1].id });
    assert.equal(await suppress(w.u, 'SESSION', [w.s2]), 'SUPPRESSED');
    assert.equal((await topicNames(w.u))[w.A.id], 'اسم أ');
    await rewrite('cognition_private.revision_readable_v1(uuid)', 'SELECT NOT EXISTS (', 'SELECT true OR EXISTS (');
    assert.equal((await topicNames(w.u))[w.A.id], 'اسم من المحادثة', 'weakened: the barred correction is read');
  });

  await scenario('X4 NEGATIVE CONTROL: without the status filter a retired topic is offered to the reply again', async () => {
    const w = await world();
    await revision(w, { kind: 'RETIREMENT', thread: w.C.id });
    assert.equal((await topicNames(w.u))[w.C.id], undefined);
    await rewrite('andeel_reply_intent_private.topic_names_v1(uuid)', '     AND cognition_private.thread_in_force_v1(p_user_id, th.id, NULL, NULL);', ';');
    assert.equal((await topicNames(w.u))[w.C.id], 'اسم ج', 'weakened: the retired topic is offered');
  });

  await scenario('X5 NEGATIVE CONTROL: the names relation ignoring revisions leaves the first name current', async () => {
    const w = await world();
    await revision(w, { thread: w.A.id, name: 'اسم جديد' });
    assert.equal((await topicNames(w.u))[w.A.id], 'اسم جديد');
    await rewrite('cognition_private.current_thread_names_v1()', 'coalesce(v.name_text, n.name_text)', 'n.name_text');
    assert.equal((await topicNames(w.u))[w.A.id], 'اسم أ', 'weakened: the correction is not current');
  });

  await scenario('X6 NEGATIVE CONTROL: the unit relation ignoring focus-level revisions leaves the units on the old topic', async () => {
    const w = await world();
    await revision(w, { kind: 'REATTRIBUTION', thread: w.C.id, focus: w.F2 });
    assert.deepEqual(await sessionTopics(w.u, w.s2), [w.C.id]);
    await rewrite('cognition_private.projected_unit_results_v1(uuid,integer)',
      'AND (r.subject_cu_id = u.cu_id OR (u.thread_id IS NOT NULL AND r.subject_focus_id = u.emerging_focus_id))', 'AND r.subject_cu_id = u.cu_id');
    assert.deepEqual(await sessionTopics(w.u, w.s2), sorted(w.A.id, w.C.id), 'weakened: the stored attribution leaks beside the revised one');
  });
}

runVerifier('0253', async (setStage) => {
  await rt.client.connect();
  await q("SET lock_timeout = '10s'");
  await q("SET statement_timeout = '120s'");
  await owner();
  const report = createScenarioReport('0253', { query: q, restore: () => owner() });
  setStage('catalogue');
  await verifyCatalogue(report);
  setStage('behaviour');
  await verifyBehaviour(report);
  setStage('after');
  await report.section('Z1 after every scenario: nothing was committed - the ledger is empty, the gate closed', async () => {
    await owner();
    assert.equal(Number((await one('SELECT count(*) n FROM cognition_private.understanding_revisions')).n), 0);
    assert.equal(Number((await one('SELECT count(*) n FROM replay_private.replay_launch_capability_states')).n), 0);
  });
  report.print();
  report.assertAllPassed();
}, () => rt.client.end().catch(() => undefined));
