// Real-PostgreSQL verifier for migration 0256 (INTEL-SEMANTIC-REVIEW-01, ARC 1 stage 1, Final Corrective Round, package c2:
// independent knowledge identity, B-2 / DEC-14; deleting the open conversation, DEC-15). Synthetic data only: no provider is
// called and no text of any real conversation exists in this file. Every scenario runs in one transaction, rolled back.
//
//   C0  catalogue: the anchors erasable all-or-none, the attribution's origin erasable, the two closure kinds; the internals no
//       role's; every counted edit live and every earlier edit kept; the superseded originated-topic recursion gone
//   T1  A TOPIC FOUNDED IN THE DELETED CONVERSATION, ALSO DISCUSSED IN ANOTHER (unit results + a focus binding there): KEPT.
//       Barred from the command until the worker's detach (no gap); then the same id, the same Home, its relation understood
//       elsewhere; the deleted origin, ANDEEL's first name, the wording, the name vector and the relation understood in the
//       deleted conversation gone; name NONE, origin null on every reader; the topic's conversations list only the survivor
//   T2  RE-DERIVED NAME: the person's alias survives (USER_ALIAS); with no alias a NAME revision resting on the surviving
//       conversation is ANDEEL's name; one resting on the deleted conversation is erased with it
//   T3  KEPT ON A 0238 EVIDENCE ITEM: the person's own STATED word in another conversation is enough
//   T4  UNSUPPORTED KNOWLEDGE ERASED: only ANDEEL's words elsewhere, only an IDENTITY_AMBIGUOUS candidacy elsewhere, only
//       PROPOSED evidence, only a suppressed unit, only a deleted second conversation - each topic erased
//   T5  AN ORIGINATED TOPIC (founded elsewhere, originated from an erased topic): kept, the origin row erased with its source
//   M1  MEMORIES: reconfirmed elsewhere -> kept (the attribution's deleted command id erased, origin_erased_at set, subject
//       kept); a relation capture confirmed elsewhere -> kept (the run id erased; the relaxed check holds); only in the deleted
//       conversation -> erased; supported only in a suppressed conversation -> erased
//   I1  IDENTITY: the erased focus cannot return (the resurrection guard), so its uuid_v5 is never re-derived; the kept id
//       answers a re-derivation with its primary key (23505); the guard admits nothing but the detach
//   H1  A1-H1: a Replay not showing the deleted knowledge re-derives exactly after the erasure; a Replay rebuilt after it
//       (showing the kept topic) re-derives exactly; the as-of name equality holds; the resolver never answers the deleted name
//   D1  DEC-15: deleting the OPEN conversation with a live call up ends the call by the existing server end path (SERVER_ENDED,
//       the recording sealed by RECOVERY) in the command; nothing is held back; the worker erases it all
//   D2  DEC-15 IN FLIGHT: an analysis begun before the deletion is refused on every late knowledge write (Memory terms, a
//       Reading, an establishment, a topic vector, a call's attention); a Replay of the deleted conversation does not open;
//       a late evidence write after the erasure is refused by the database; the session cannot return
//   N1..N8 NEGATIVE CONTROLS: each mechanism disabled in place and the failure it prevents shown
//   E1  the account erasure removes a person with a detached topic and a kept Memory entirely
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import process from 'node:process';
import { createPersonalReplayRuntime, runVerifier } from './replay-personal-verifier-support.mjs';
import { createScenarioReport } from './verifier-scenarios.mjs';
import { fixtureCall } from './live-call-0189-anchor.mjs';
import { EDITED_0259, reverse0259, setBasedBar0259Applied } from './isr-01-0259-anchor.mjs';
import { holder0328 } from './r3-0328-anchor.mjs'; // R3 WP2 (0328, declared: V1's and V2's text lives in a private core)

const rt = createPersonalReplayRuntime(process.env.DATABASE_URL);
const { q, rows, asRole } = rt;
const owner = () => asRole('postgres');
const one = async (sql, v = []) => (await rows(sql, v))[0];
const count = async (sql, v = []) => Number((await one(`SELECT (${sql}) AS n`, v)).n);
const has = async (rel, id, col = 'id') => (await count(`SELECT count(*) FROM ${rel} WHERE ${col} = $1`, [id])) > 0;
const PLACEHOLDER = 'نص اصطناعي';
const OPEN = 'public.open_my_replay_selection_v1(uuid,uuid,uuid,uuid,uuid)';
const CMD = 'public.server_delete_my_cognitive_subject_v1(uuid,uuid,text,uuid)';
const EDITED = {
  'public.reject_conversation_thread_mutation_v1()': ['ISR-01 (0256) DEC-14', 'personal_erasure_authorized_v1() THEN RETURN OLD;'],
  'public.guard_memory_provenance_record_v1()': ['ISR-01 (0256) DEC-14', 'personal_erasure_authorized_v1() THEN RETURN OLD;'],
  'cognition_private.expand_erasure_v1(cognition_private.erasure_runs)': ['erasure_topic_supported_v1(u, c, v_sl)', 'erasure_memory_supported_v1(u, m, v_sl)',
    'session_evidence_residue_v1(u, p_run.subject_id)', 'THE MULTI-SOURCE RULE'],
  'cognition_private.erasure_step_v1(cognition_private.erasure_runs,integer)': ['erasure_detach_kept_origins_v1(p_run)', 'erasure_withdraw_replays_v1(p_run)',
    'erase_session_replays_and_voice_v1(p_run)', 'erasure_reevaluate_evidence_items_v1(p_run)', 'erase_knowledge_embeddings_v1(p_run)'],
  'cognition_private.in_deletion_closure_v1(uuid,text,uuid)': ["p_kind || '_KEPT'", "r.origin = 'OWNER_DELETION'"],
  'cognition_private.barred_ids_v1(uuid,text)': ["p_kind || '_KEPT'", 'readings_resting_on_barred_memories_v1(p_user_id)', 'ISR-01 0255 B-4'],
  'public.get_session_historical_projection_v1(uuid,integer)': ['coalesce(t.established_session_id = p_session_id, false)', 'projected_focus_bindings_v1(p_session_id, p_tc)'],
  'public.get_session_historical_projection_v2(uuid,integer)': ["'null'::jsonb", 'current_thread_names_v1()'],
  'public.get_user_current_personal_world_v1()': ["'null'::jsonb", 'current_thread_names_v1()', 'thread_in_force_v1(caller, t.id, NULL, NULL)', 'ISR-01 (0236)'],
  'public.get_my_thread_knowledge_v2(uuid,integer,integer,text)': ["'null'::jsonb", 'ISR-01 (0236)'],
  'public.get_my_thread_conversations_v1(uuid,timestamp with time zone,uuid,integer)': ["subject_barred_v1(caller, 'SESSION', l.sid)", 'projected_unit_results_v1(NULL, NULL)'],
  [CMD]: ["end_call_v1(c.id, 'SERVER_ENDED', 'RECOVERY')", 'expand_erasure_v1(v_run)', 'server_suppress_cognitive_subjects_v1'],
};
const INTERNALS = ['cognition_private.erasure_unit_independent_v1(uuid,uuid,uuid[])', 'cognition_private.erasure_item_independent_v1(uuid,uuid,uuid[])',
  'cognition_private.erasure_topic_supported_v1(uuid,uuid,uuid[])', 'cognition_private.erasure_memory_supported_v1(uuid,uuid,uuid[])',
  'cognition_private.erasure_detach_kept_origins_v1(cognition_private.erasure_runs)'];

let clock = Date.now() - 3_600_000;
const at = () => { clock += 1000; return new Date(clock).toISOString(); };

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
/** Committed turns of one unit each, `roles` in order (USER by default); the clock advanced to the last. */
async function units(u, s, roles) {
  await owner();
  const list = typeof roles === 'number' ? Array(roles).fill('USER') : roles;
  let sp = Number((await one('SELECT coalesce((SELECT current_sp FROM public.session_semantic_clocks WHERE session_id = $1), 0) AS sp', [s])).sp);
  const out = [];
  for (const role of list) {
    const [turn, batch, unit] = [randomUUID(), randomUUID(), randomUUID()];
    sp += 1;
    await q("INSERT INTO public.conversation_turns (id, session_id, user_id, role, status, content) VALUES ($1, $2, $3, $4, 'COMPLETED', $5)", [turn, s, u, role, PLACEHOLDER]);
    await q(`INSERT INTO public.conversation_unit_commit_batches (id, user_id, session_id, source_turn_id, canonical_fingerprint, source_content_sha256,
               unit_count, evaluator_version, policy_version, segmentation_provider, segmentation_model, segmentation_prompt_version)
             VALUES ($1, $2, $3, $4, sha256($5::bytea), sha256($5::bytea), 1, 'v1', 'v1', 'PROBE', 'probe', 'v1')`, [batch, u, s, turn, Buffer.from(`${s}:${turn}`)]);
    await q(`INSERT INTO public.conversation_units (id, user_id, session_id, source_turn_id, commit_batch_id, source_role, speaker_state, source_modality,
               ordinal_within_turn, source_span_start, source_span_end, committed_text, source_content_sha256, session_position)
             VALUES ($1, $2, $3, $4, $5, $6, 'RESOLVED', 'TEXT', 0, 0, 1, 'x', sha256(convert_to('x', 'UTF8')), $7)`, [unit, u, s, turn, batch, role, sp]);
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
const vector = () => `[${Array.from({ length: 768 }, (_, i) => (i === 0 ? 1 : 0)).join(',')}]`;
/** A topic established at `unit` (its focus, Home, availability, ESTABLISHMENT binding and unit result), named if asked. */
async function topic(u, unit, { wording = null, firstName = null, embedded = false } = {}) {
  const f = await focus(u, unit);
  // The canonical identity (0068): the uuid_v5 of the owner and the grounding focus.
  const id = (await one('SELECT thread_id FROM public.canonical_thread_identities_v1($1, $2)', [u, f.id])).thread_id;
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
    if (embedded) {
      await q(`INSERT INTO cognition_private.knowledge_embeddings (user_id, item_kind, item_id, thread_id, embedding_model, dimensions, text_format,
                 content_sha256, embedding) VALUES ($1, 'TOPIC_NAME_GIST', $2, $2, 'text-embedding-3-small', 768, 1, encode(sha256('n'::bytea), 'hex'), $3::extensions.vector)`,
      [u, id, vector()]);
    }
  });
  await bind(u, f.id, id, unit, 'ESTABLISHMENT');
  await result(u, unit, 'ESTABLISH_NEW', f.id, id);
  return { id, focus: f.id };
}
const relation = (u, x, y, s, sp) => replica(() => q(`INSERT INTO public.conversation_thread_semantic_relations (thread_id, related_thread_id, user_id, relation,
    understood_session_id, understood_sp, prompt_version) VALUES (least($1::uuid, $2::uuid), greatest($1::uuid, $2::uuid), $3, 'RELATED', $4, $5, 'probe-v1')`,
[x, y, u, s, sp]));
const alias = (u, t, text) => replica(() => q('INSERT INTO public.conversation_thread_aliases (thread_id, user_id, alias) VALUES ($1, $2, $3)', [t, u, text]));
/** The person's explicit "remember" in conversation `s` (command + attribution): the Memory rests on that conversation. */
async function remembered(u, unit) {
  const [m, command] = [randomUUID(), randomUUID()];
  await replica(async () => {
    await q(`INSERT INTO public.memories (id, user_id, scope, type, content, source, confidence, importance, status)
             VALUES ($1, $2, 'USER', 'PERSONAL_FACT', 'synthetic fixture memory', 'USER_STATED', 0.9, 0.5, 'ACTIVE')`, [m, u]);
    await q(`INSERT INTO public.memory_control_commands (id, user_id, session_id, source_turn_id, kind, outcome, result_memory_id)
             VALUES ($1, $2, $3, $4, 'REMEMBER', 'REMEMBERED', $5)`, [command, u, unit.s, unit.turn, m]);
    await q(`INSERT INTO public.memory_subject_attributions (memory_id, user_id, subject, basis, command_id)
             VALUES ($1, $2, 'SELF', 'EXPLICIT_STATEMENT', $3)`, [m, u, command]);
  });
  return { m, command };
}
const reconfirmed = (u, unit, m) => replica(() => q(`INSERT INTO public.memory_control_commands (id, user_id, session_id, source_turn_id, kind, outcome,
    target_memory_id, result_memory_id) VALUES (gen_random_uuid(), $1, $2, $3, 'REMEMBER', 'RECONFIRMED', $4, $4)`, [u, unit.s, unit.turn, m]));
async function execution(u, unit) {
  const id = randomUUID();
  await owner();
  await q(`INSERT INTO public.post_response_intelligence_executions (id, event_id, user_id, session_id, source_turn_id, event_version, state, current_stage)
           VALUES ($1, gen_random_uuid(), $2, $3, $4, '1.0', 'RUNNING', 'RECEIVED')`, [id, u, unit.s, unit.turn]);
  return id;
}
/** A relation capture by an analysis run of `unit`'s conversation (subject OTHER), confirmed by the person's typed word in `confirm`. */
async function captured(u, unit, confirm = null) {
  const m = randomUUID();
  const exec = await execution(u, unit);
  await replica(async () => {
    await q(`INSERT INTO public.memories (id, user_id, scope, type, content, source, confidence, importance, status)
             VALUES ($1, $2, 'USER', 'PERSONAL_FACT', 'synthetic fixture memory', 'USER_STATED', 0.9, 0.5, 'ACTIVE')`, [m, u]);
    await q(`INSERT INTO public.memory_subject_attributions (memory_id, user_id, subject, basis, execution_id)
             VALUES ($1, $2, 'OTHER', 'MODEL_ASSISTED_RELATION_CAPTURE', $3)`, [m, u, exec]);
    if (confirm) {
      await q(`INSERT INTO public.memory_typed_confirmations (memory_id, user_id, source_turn_id, basis, command_id)
               VALUES ($1, $2, $3, 'EXPLICIT_MEMORY_COMMAND', gen_random_uuid())`, [m, u, confirm.turn]);
    }
  });
  return { m, exec };
}
/** A 0238 evidence item about `subject`, through its own triggers: refs = [{unit, owner}] (speaker USER). */
async function item(u, refs, subject, itemClass = 'KNOWLEDGE') {
  const id = randomUUID();
  await owner();
  await q(`INSERT INTO cognition_private.evidence_items (id, user_id, responsibility, item_class, item_kind, subject_id)
           VALUES ($1, $2, 'CONSOLIDATION', $3, 'MEMORY_FACT', $4)`, [id, u, itemClass, subject]);
  for (const [i, r] of refs.entries()) {
    await q(`INSERT INTO cognition_private.evidence_references (item_id, reference_ordinal, user_id, cu_id, speaker, owner)
             VALUES ($1, $2, $3, $4, $5, $6)`, [id, i, u, r.unit.id, r.speaker ?? 'USER', r.owner]);
  }
  return id;
}
/** A SYNTHETIC LEDGER ROW (stage 1 forms none): 0253's fixture, through the ledger's own triggers. */
async function revision(u, fields) {
  await owner();
  const id = randomUUID();
  const r = { kind: 'NAME', author: 'OPERATOR', reason: 'VERIFY_0256', ...fields };
  const head = (await one('SELECT cognition_private.revision_head_v1($1) h', [r.thread])).h;
  await q(`INSERT INTO cognition_private.understanding_revisions (id, user_id, revision_kind, author, reason_code, thread_id, name_text,
             supersedes_revision_id, anchor_session_id, source_cu_id) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
  [id, u, r.kind, r.author, r.reason, r.thread, r.name ?? null, head, r.session ?? null, r.source ?? null]);
  return id;
}

// ---------------------------------------------------------------------------------------------------- commands, readers
async function srv(sql, v = []) {
  await asRole('service_role');
  try { return await rows(sql, v); } finally { await owner().catch(() => undefined); }
}
const del = async (u, kind, id, command = randomUUID()) =>
  (await srv('SELECT outcome FROM public.server_delete_my_cognitive_subject_v1($1, $2, $3, $4)', [u, command, kind, id]))[0].outcome;
const suppress = async (u, kind, ids) => (await srv('SELECT * FROM public.server_suppress_cognitive_subjects_v1($1, gen_random_uuid(), $2, $3::uuid[])',
  [u, kind, ids]))[0].outcome;
const usable = async (u, kind, ids) => (await srv('SELECT subject_id FROM public.server_cognition_read_filter_v1($1, $2, $3)', [u, kind, ids]))
  .map((r) => r.subject_id).sort();
const runOf = async (u, kind, id) => one('SELECT id, state, residue_classes FROM cognition_private.erasure_runs WHERE user_id = $1 AND subject_kind = $2 AND subject_id = $3',
  [u, kind, id]);
async function erase(run) {
  for (let i = 1; i <= 40; i += 1) {
    const [r] = await srv('SELECT * FROM public.server_erase_cognitive_run_v1($1, 64)', [run]);
    if (!['IN_PROGRESS', 'RETRY'].includes(r.outcome)) return r.outcome;
  }
  throw new Error('the erasure did not finish in 40 passes');
}
const kinds = async (run, id) => (await rows('SELECT kind FROM cognition_private.erasure_run_subjects WHERE run_id = $1 AND id = $2 ORDER BY 1', [run, id])).map((r) => r.kind);
const as = (u, fn, args = []) => rt.call(u, fn, args);
const worldThreads = async (u) => (await as(u, 'public.get_user_current_personal_world_v1()'))[0].threads;
const worldOf = async (u, t) => (await worldThreads(u)).find((x) => x.id === t) ?? null;
const topicNames = async (u) => Object.fromEntries((await rows('SELECT thread_id, name FROM andeel_reply_intent_private.topic_names_v1($1)', [u])).map((r) => [r.thread_id, r.name]));
const conversations = async (u, t) => (await as(u, 'public.get_my_thread_conversations_v1(uuid,timestamp with time zone,uuid,integer)', [t, null, null, 50]))
  .map((r) => r.session_id).sort();
const knowledgeThread = async (u, t) => (await as(u, 'public.get_my_thread_knowledge_v2(uuid,integer,integer,text)', [t, 32, null, null]))[0].thread;
const resolver = (u, t, s, p) => one('SELECT * FROM replay_private.resolve_thread_name_at_v1($1, $2, $3, $4)', [u, t, s, p]);
const anchors = (t) => one(`SELECT t.grounding_emerging_focus_id g, t.established_session_id s, t.established_cu_id c, t.established_sp p,
    h.established_session_id hs, h.established_cu_id hc, h.established_sp hp, h.placement_x::text x, h.placement_y::text y, h.home_anchor_id a
    FROM public.conversation_threads t JOIN public.conversation_thread_homes h ON h.thread_id = t.id WHERE t.id = $1`, [t]);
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
  return r;
}
/** Opening a Replay of `s` as the person, in a savepoint: its outcome, or the refusal's code. */
async function tryOpen(u, s) {
  await rt.setGate();
  await q('SAVEPOINT open_replay');
  try {
    const [r] = await rt.call(u, OPEN, [randomUUID(), s, null, null, null]);
    await q('RELEASE SAVEPOINT open_replay');
    await owner();
    return r?.outcome ?? 'NONE';
  } catch (e) {
    await q('ROLLBACK TO SAVEPOINT open_replay');
    await owner();
    return e.code ?? 'ERROR';
  }
}
const digestEquality = async (u) => {
  await owner();
  const r = await one('SELECT * FROM cognition_private.replay_digest_equality_v1($1)', [u]);
  return Object.fromEntries(Object.entries(r).map(([k, v]) => [k, Number(v)]));
};
const nameEquality = async (u) => {
  const r = await one('SELECT * FROM cognition_private.as_of_name_equality_v2($1)', [u]);
  return { checked: Number(r.checked), mismatched: Number(r.mismatched) };
};
/** A late write under analysis run `exec`'s owner token (0236's fence), in a savepoint: its refusal or null. */
async function lateWrite(exec, sql, v) {
  await owner();
  await q('SAVEPOINT late');
  try {
    await q("SELECT set_config('qandeel.post_response_owner', $1, true)", [`${exec}:1`]);
    await q(sql, v);
    await q('ROLLBACK TO SAVEPOINT late');
    return null;
  } catch (e) {
    await q('ROLLBACK TO SAVEPOINT late');
    return { code: e.code, message: String(e.message) };
  } finally {
    await q("SELECT set_config('qandeel.post_response_owner', '', true)");
    await owner();
  }
}
async function refusal(sql, v = []) {
  await owner();
  await q('SAVEPOINT refusal');
  try {
    await q(sql, v);
    await q('ROLLBACK TO SAVEPOINT refusal');
    return null;
  } catch (e) {
    await q('ROLLBACK TO SAVEPOINT refusal');
    await owner();
    return { code: e.code, message: String(e.message) };
  }
}

/**
 * The fixture world. S1 (to delete): A established at 1 (first name, wording, a name vector), attended at 2; B established at 3
 * (first name), only there. S2 (kept): a new focus bound to A by continuity at 1, attended at 2; X established at 3; A-X
 * related as understood in S2, A-B as understood in S1.
 */
async function world() {
  const u = await human();
  const s1 = await newSession(u);
  const a = await units(u, s1, 4);
  const A = await topic(u, a[0], { wording: 'أ', firstName: 'اسم أ', embedded: true });
  await result(u, a[1], 'ATTEND_EXISTING', A.focus, A.id);
  const B = await topic(u, a[2], { firstName: 'اسم ب' });
  await result(u, a[3], 'ATTEND_EXISTING', B.focus, B.id);
  const s2 = await newSession(u);
  const b = await units(u, s2, 3);
  const F2 = await focus(u, b[0]);
  await bind(u, F2.id, A.id, b[0], 'SESSION_CONTINUITY');
  await result(u, b[0], 'ACTIVATE_EXISTING_IN_SESSION', F2.id, A.id);
  await result(u, b[1], 'ATTEND_EXISTING', F2.id, A.id);
  const X = await topic(u, b[2], { firstName: 'اسم س' });
  await relation(u, A.id, X.id, s2, 3);
  await relation(u, A.id, B.id, s1, 4);
  return { u, s1, s2, a, b, A, B, X, F2: F2.id };
}

// ------------------------------------------------------------------------------------------------------------ catalogue
async function verifyCatalogue(report) {
  await report.section('C0 catalogue: erasable anchors (all or none), the closure kinds, the internals no role\'s, every edit live, the recursion superseded', async () => {
    await owner();
    const nullable = await rows(`SELECT c.relname || '.' || a.attname f, a.attnotnull n FROM pg_attribute a JOIN pg_class c ON c.oid = a.attrelid
        WHERE c.oid IN ('public.conversation_threads'::regclass, 'public.conversation_thread_homes'::regclass)
          AND a.attname IN ('grounding_emerging_focus_id', 'established_session_id', 'established_cu_id', 'established_sp') ORDER BY 1`);
    assert.deepEqual(nullable.map((r) => r.n), Array(nullable.length).fill(false), 'every origin anchor is erasable');
    assert.equal(nullable.length, 7);
    for (const name of ['conversation_threads_origin_erasable_check', 'thread_homes_origin_erasable_check', 'memory_subject_attributions_origin_erased_check',
      'memory_subject_attributions_relation_capture_check']) {
      assert.equal(await count('SELECT count(*) FROM pg_constraint WHERE conname = $1', [name]), 1, `${name} exists`);
    }
    assert.match((await one("SELECT pg_get_constraintdef(oid) d FROM pg_constraint WHERE conname = 'cognition_erasure_run_subjects_kind_check'")).d, /THREAD_KEPT.*MEMORY_KEPT/su);
    for (const fn of INTERNALS) {
      const r = await one(`SELECT pg_get_userbyid(p.proowner) o, p.prosecdef d, has_function_privilege('service_role', p.oid, 'EXECUTE') s,
          has_function_privilege('authenticated', p.oid, 'EXECUTE') au, has_function_privilege('anon', p.oid, 'EXECUTE') an FROM pg_proc p WHERE p.oid = $1::regprocedure`, [fn]);
      assert.deepEqual(r, { o: 'postgres', d: false, s: false, au: false, an: false }, `${fn}: an internal`);
    }
    const cmd = await one(`SELECT has_function_privilege('service_role', $1::regprocedure, 'EXECUTE') s,
        has_function_privilege('authenticated', $1::regprocedure, 'EXECUTE') au`, [CMD]);
    assert.deepEqual(cmd, { s: true, au: false }, 'the person command stays service_role\'s only');
    // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 Final Corrective Round (B-1, 2026-12-15; a declared re-anchor): once 0259
    // is applied the closure primitives are defined over the set-based relation owner_deletion_closure_v1, which carries
    // this migration's K5 branch (its marked comment verbatim); each primitive's body before 0259 (the live body with exactly
    // 0259's counted edit undone) is checked as before.
    const setBased = await setBasedBar0259Applied(rows);
    if (setBased) {
      const closure = (await one("SELECT prosrc FROM pg_proc WHERE oid = 'cognition_private.owner_deletion_closure_v1(uuid)'::regprocedure")).prosrc;
      for (const mark of ['ISR-01 (0256) DEC-14 (K5)', "s.kind = k.kind || '_KEPT'", "r.state IN ('PENDING', 'EXPANDED')"]) assert.ok(closure.includes(mark), `the closure relation carries ${mark}`);
    }
    for (const [fn, marks] of Object.entries(EDITED)) {
      const live = (await one('SELECT prosrc FROM pg_proc WHERE oid = $1::regprocedure', [await holder0328(rows, fn)])).prosrc;
      const src = setBased && EDITED_0259.includes(fn) ? reverse0259(live.replace(/\r\n/gu, '\n'), fn) : live;
      for (const mark of marks) assert.ok(src.includes(mark), `${fn} carries ${mark}`);
    }
    const expand = (await one("SELECT prosrc FROM pg_proc WHERE oid = 'cognition_private.expand_erasure_v1(cognition_private.erasure_runs)'::regprocedure")).prosrc;
    assert.ok(!expand.includes('WITH RECURSIVE o(id)'), 'the originated-topic recursion is superseded (one engine)');
    const code = expand.replace(/--[^\n]*/gu, '');
    for (const kind of ['SESSION_EVIDENCE', 'THREAD', 'READING', 'READING_KEPT', 'MEMORY', 'EMERGING_FOCUS', 'INFORMATION_GAP', 'EXECUTION', 'EXECUTION_ROW',
      'CALL', 'UNIT_MARK', 'FOCUS_MARK', 'THREAD_KEPT', 'MEMORY_KEPT']) {
      assert.ok(code.includes(`SELECT '${kind}', unnest(`), `the expansion records ${kind} outside any comment`);
    }
    // The boundary is still opened by 0237's erase_run_v1 alone (0130's contract).
    const openers = await rows(`SELECT p.oid::regprocedure::text f FROM pg_proc p WHERE p.prosrc ~ 'set_config\\(''qandeel\\.personal_erasure'', pg_catalog\\.txid_current'
        OR p.prosrc ~ 'INSERT INTO personal_data_private\\.erasure_authorizations' ORDER BY 1`);
    assert.ok(!openers.some((r) => INTERNALS.includes(r.f) || r.f === CMD), 'neither the detach nor the command opens the boundary');
  });
}

// ------------------------------------------------------------------------------------------------------------ behaviour
async function verifyBehaviour(report) {
  const scenario = async (name, body) => {
    await owner();
    await q('BEGIN');
    try { await report.isolated(name, body); } finally { await q('ROLLBACK').catch(() => undefined); }
  };

  await scenario('T1 A topic founded in the deleted conversation and discussed in another is KEPT: no gap, identity continuous, nothing deleted returns', async () => {
    const w = await world();
    const home = await anchors(w.A.id);
    assert.equal(await del(w.u, 'SESSION', w.s1), 'DELETED');
    const run = await runOf(w.u, 'SESSION', w.s1);
    assert.equal(run.state, 'EXPANDED');
    assert.deepEqual(await kinds(run.id, w.A.id), ['THREAD_KEPT'], 'A is judged kept on independent evidence');
    assert.deepEqual(await kinds(run.id, w.B.id), ['THREAD'], 'B rests only on the deleted conversation: erased');
    // No gap (K5): until the worker detaches it, A is barred like the closure.
    assert.deepEqual(await usable(w.u, 'THREAD', [w.A.id, w.B.id, w.X.id]), [w.X.id], 'A and B barred at once; X untouched');
    assert.equal(await worldOf(w.u, w.A.id), null, 'not drawn before the detach');
    assert.deepEqual(await conversations(w.u, w.X.id), [w.s2], 'a surviving topic never lists the deleted conversation');
    assert.equal(await erase(run.id), 'ERASED');
    // Kept, the same identity.
    const after = await anchors(w.A.id);
    assert.deepEqual([after.x, after.y, after.a], [home.x, home.y, home.a], 'the same id, the same Home, the same anchor id');
    assert.deepEqual([after.g, after.s, after.c, after.p, after.hs, after.hc, after.hp], [null, null, null, null, null, null, null], 'the deleted origin is erased provenance');
    assert.equal(await has('public.conversation_sessions', w.s1), false, 'the deleted conversation is gone');
    assert.equal(await has('public.conversation_threads', w.B.id), false, 'B is erased');
    assert.equal(await has('public.conversation_emerging_focuses', w.A.focus), false, 'A\'s founding focus is erased');
    assert.equal(await count('SELECT count(*) FROM public.conversation_thread_semantic_names WHERE thread_id = $1', [w.A.id]), 0, 'ANDEEL\'s first name (founding judgement) is gone');
    assert.equal(await count("SELECT count(*) FROM cognition_private.knowledge_embeddings WHERE thread_id = $1", [w.A.id]), 0, 'the name vector formed from it is gone');
    assert.equal(await count('SELECT count(*) FROM public.conversation_thread_semantic_relations WHERE $1 IN (thread_id, related_thread_id)', [w.A.id]), 1,
      'the relation understood in the surviving conversation stays; the one understood in the deleted conversation is gone');
    assert.equal(await count('SELECT count(*) FROM public.conversation_thread_semantic_unit_results WHERE thread_id = $1', [w.A.id]), 2, 'its attribution in S2 stays');
    // Every reader: the neutral name, no origin, no deleted conversation.
    assert.deepEqual(await usable(w.u, 'THREAD', [w.A.id, w.X.id]), [w.A.id, w.X.id].sort(), 'readable again once detached');
    const drawn = await worldOf(w.u, w.A.id);
    assert.deepEqual([drawn.name, drawn.origin, drawn.home], [{ text: null, source: 'NONE' }, null, { x: home.x, y: home.y }], 'world: neutral name, no origin, same Home');
    assert.deepEqual((await worldOf(w.u, w.X.id)).origin, { sessionId: w.s2, sp: 3 }, 'a topic founded in the survivor keeps its origin');
    assert.equal((await knowledgeThread(w.u, w.A.id)).origin, null, 'the topic page: no origin');
    assert.deepEqual(await conversations(w.u, w.A.id), [w.s2], 'its conversations: only the survivor');
    assert.equal((await topicNames(w.u))[w.A.id] ?? null, null, 'the reply path has no name for it (no invented name)');
    for (let p = 1; p <= 3; p += 1) assert.equal((await resolver(w.u, w.A.id, w.s2, p))?.source ?? 'NONE', 'NONE', `the Replay resolver at S2:${p} never answers the deleted name`);
    const v1 = (await as(w.u, 'public.get_session_historical_projection_v1(uuid,integer)', [w.s2, 3]))[0].threads.find((t) => t.id === w.A.id);
    assert.deepEqual([v1.establishedInSession, v1.establishedSp, v1.groundingEmergingFocusId], [false, null, null], 'the Session-bound projection: a boolean false, as before');
    const v2 = (await as(w.u, 'public.get_session_historical_projection_v2(uuid,integer)', [w.s2, 3]))[0].threads.find((t) => t.id === w.A.id);
    assert.deepEqual([v2.name.source, v2.origin], ['NONE', null], 'V2: neutral name, no origin');
    // Idempotent: a second worker pass and a repeated command change nothing.
    assert.equal(await del(w.u, 'SESSION', w.s1), 'ALREADY_DELETED');
  });

  await scenario('T2 the name is re-derived from surviving evidence: the person\'s alias; else a NAME revision resting on the survivor; one resting on the deleted conversation erased', async () => {
    const w = await world();
    const P = await topic(w.u, (await units(w.u, w.s1, 1))[0], {}); // a third topic founded in S1 ...
    const [b4] = await units(w.u, w.s2, 1);
    await result(w.u, b4, 'ATTEND_EXISTING', w.F2, P.id); // ... discussed in S2 (independent)
    await alias(w.u, w.A.id, 'اسمي');
    const kept = await revision(w.u, { thread: P.id, name: 'اسم لاحق', session: w.s2, source: b4.id });
    const gone = await revision(w.u, { thread: P.id, name: 'اسم قديم', session: w.s1, source: w.a[1].id });
    assert.equal(await del(w.u, 'SESSION', w.s1), 'DELETED');
    assert.equal(await erase((await runOf(w.u, 'SESSION', w.s1)).id), 'ERASED');
    assert.deepEqual((await worldOf(w.u, w.A.id)).name, { text: 'اسمي', source: 'USER_ALIAS' }, 'the person\'s own name survives');
    assert.deepEqual([await has('cognition_private.understanding_revisions', kept), await has('cognition_private.understanding_revisions', gone)], [true, false]);
    assert.deepEqual((await worldOf(w.u, P.id)).name, { text: 'اسم لاحق', source: 'QANDEEL_NAME' }, 'the surviving revision names it');
    assert.equal((await topicNames(w.u))[P.id], 'اسم لاحق');
  });

  await scenario('T3 kept on a 0238 evidence item: the person\'s own STATED word in another conversation', async () => {
    const w = await world();
    const [a5] = await units(w.u, w.s1, 1);
    const T = await topic(w.u, a5);
    const [b4] = await units(w.u, w.s2, 1);
    await item(w.u, [{ unit: b4, owner: 'STATED' }], T.id);
    assert.equal(await del(w.u, 'SESSION', w.s1), 'DELETED');
    const run = await runOf(w.u, 'SESSION', w.s1);
    assert.deepEqual(await kinds(run.id, T.id), ['THREAD_KEPT']);
    assert.equal(await erase(run.id), 'ERASED');
    assert.equal((await anchors(T.id)).s, null, 'kept, detached');
  });

  await scenario('T4 unsupported knowledge is erased: ANDEEL\'s words, a mere candidacy, PROPOSED evidence, a suppressed unit, another deleted conversation', async () => {
    const w = await world();
    const s3 = await newSession(w.u);
    const c = await units(w.u, s3, ['USER', 'ASSISTANT', 'USER', 'USER']);
    const g = await focus(w.u, c[0]);
    const founded = [];
    for (let i = 0; i < 5; i += 1) founded.push(await topic(w.u, (await units(w.u, w.s1, 1))[0]));
    const [onlyAndeel, onlyCandidate, onlyProposed, onlySuppressed, onlyDeletedToo] = founded;
    await result(w.u, c[1], 'ATTEND_EXISTING', g.id, onlyAndeel.id); // an ASSISTANT unit attributed to it
    await result(w.u, c[0], 'IDENTITY_AMBIGUOUS', g.id, null, [onlyCandidate.id, w.X.id]);
    await item(w.u, [{ unit: c[1], owner: 'PROPOSED', speaker: 'ASSISTANT' }], onlyProposed.id);
    await result(w.u, c[3], 'ATTEND_EXISTING', g.id, onlySuppressed.id);
    await replica(() => q(`INSERT INTO cognition_private.suppression_marks (user_id, subject_kind, subject_id, reason, command_id)
             VALUES ($1, 'UNIT', $2, 'OWNER_DELETION', gen_random_uuid())`, [w.u, c[3].id]));
    const s4 = await newSession(w.u);
    const [d1] = await units(w.u, s4, 1);
    await result(w.u, d1, 'ATTEND_EXISTING', (await focus(w.u, d1)).id, onlyDeletedToo.id);
    assert.equal(await del(w.u, 'SESSION', s4), 'DELETED', 'its only other conversation is deleted first');
    assert.equal(await del(w.u, 'SESSION', w.s1), 'DELETED');
    const run = await runOf(w.u, 'SESSION', w.s1);
    for (const t of founded) assert.deepEqual(await kinds(run.id, t.id), ['THREAD'], 'no independent valid evidence: erased');
    assert.equal(await erase(run.id), 'ERASED');
    for (const t of founded) assert.equal(await has('public.conversation_threads', t.id), false);
  });

  await scenario('T5 an originated topic founded elsewhere is kept when its source topic is erased; the origin row goes with the source', async () => {
    const w = await world();
    const [b4] = await units(w.u, w.s2, 1);
    const O = await topic(w.u, b4);
    await replica(() => q('INSERT INTO public.conversation_thread_origin_members (thread_id, origin_member_ordinal, origin_thread_id) VALUES ($1, 0, $2)', [O.id, w.B.id]));
    assert.equal(await del(w.u, 'SESSION', w.s1), 'DELETED');
    const run = await runOf(w.u, 'SESSION', w.s1);
    assert.deepEqual([await kinds(run.id, w.B.id), await kinds(run.id, O.id)], [['THREAD'], ['THREAD_KEPT']], 'B erased; O judged and kept');
    assert.deepEqual(await usable(w.u, 'THREAD', [O.id]), [], 'barred until the run has passed its detach');
    assert.equal(await erase(run.id), 'ERASED');
    assert.equal(await has('public.conversation_threads', O.id), true);
    assert.deepEqual((await anchors(O.id)).s, w.s2, 'its own origin (the survivor) is untouched');
    assert.equal(await count('SELECT count(*) FROM public.conversation_thread_origin_members WHERE thread_id = $1', [O.id]), 0, 'the origin row naming B is erased');
    // A topic deletion's originated topics are judged the same way.
    const [b5] = await units(w.u, w.s2, 2);
    const Y = await topic(w.u, b5);
    await replica(() => q('INSERT INTO public.conversation_thread_origin_members (thread_id, origin_member_ordinal, origin_thread_id) VALUES ($1, 0, $2)', [Y.id, w.X.id]));
    assert.equal(await del(w.u, 'THREAD', w.X.id), 'DELETED');
    const xr = await runOf(w.u, 'THREAD', w.X.id);
    assert.deepEqual(await kinds(xr.id, Y.id), ['THREAD_KEPT']);
    assert.equal(await erase(xr.id), 'ERASED');
    assert.deepEqual([await has('public.conversation_threads', w.X.id), await has('public.conversation_threads', Y.id)], [false, true]);
  });

  await scenario('M1 Memories: reconfirmed / confirmed elsewhere kept with the deleted origin ids erased; resting only on deleted or suppressed conversations erased', async () => {
    const w = await world();
    const [x1, x2, x3, x4] = await units(w.u, w.s1, 4);
    const [y1, y2] = await units(w.u, w.s2, 2);
    const reconf = await remembered(w.u, x1);
    await reconfirmed(w.u, y1, reconf.m);
    const capture = await captured(w.u, x2, y2);
    const only = await remembered(w.u, x3);
    const s3 = await newSession(w.u);
    const [z1] = await units(w.u, s3, 1);
    const shadow = await remembered(w.u, x4);
    await reconfirmed(w.u, z1, shadow.m);
    assert.equal(await suppress(w.u, 'SESSION', [s3]), 'SUPPRESSED', 'its only other support is a suppressed conversation');
    assert.equal(await del(w.u, 'SESSION', w.s1), 'DELETED');
    const run = await runOf(w.u, 'SESSION', w.s1);
    assert.deepEqual([await kinds(run.id, reconf.m), await kinds(run.id, capture.m), await kinds(run.id, only.m), await kinds(run.id, shadow.m)],
      [['MEMORY_KEPT'], ['MEMORY_KEPT'], ['MEMORY'], ['MEMORY']]);
    assert.deepEqual(await usable(w.u, 'MEMORY', [reconf.m, capture.m]), [], 'no gap: barred until the detach');
    assert.equal(await erase(run.id), 'ERASED');
    assert.deepEqual([await has('public.memories', reconf.m), await has('public.memories', capture.m), await has('public.memories', only.m),
      await has('public.memories', shadow.m)], [true, true, false, false]);
    const attr = await rows('SELECT memory_id, subject, basis, command_id, execution_id, origin_erased_at IS NOT NULL erased FROM public.memory_subject_attributions WHERE memory_id = ANY ($1::uuid[]) ORDER BY subject',
      [[reconf.m, capture.m]]);
    assert.deepEqual(attr.map((r) => [r.subject, r.basis, r.command_id, r.execution_id, r.erased]),
      [['OTHER', 'MODEL_ASSISTED_RELATION_CAPTURE', null, null, true], ['SELF', 'EXPLICIT_STATEMENT', null, null, true]],
      'the subject stays; the deleted command / run ids are erased provenance');
    const origin = await one('SELECT * FROM public.memory_source_origin_v1($1, $2)', [w.u, reconf.m]);
    assert.deepEqual([origin.origin_kind, origin.origin_turn_id], ['COMMAND_TURN', y1.turn], 'its origin is re-derived from the surviving act');
    assert.deepEqual(await usable(w.u, 'MEMORY', [reconf.m, capture.m]), [reconf.m, capture.m].sort(), 'usable again');
  });

  await scenario('I1 identity: the erased focus cannot return, the kept id answers a re-derivation with its key; the guard admits nothing but the detach', async () => {
    const w = await world();
    assert.equal(await del(w.u, 'SESSION', w.s1), 'DELETED');
    const run = (await runOf(w.u, 'SESSION', w.s1)).id;
    const fk = await kinds(run, w.A.focus);
    assert.deepEqual(fk, ['EMERGING_FOCUS'], 'the founding focus is in the closure (erased, never re-derivable)');
    assert.equal(await erase(run), 'ERASED');
    const derived = await one('SELECT thread_id FROM public.canonical_thread_identities_v1($1, $2)', [w.u, w.A.focus]);
    assert.equal(derived.thread_id, w.A.id, 'the kept id is the uuid_v5 of the erased focus');
    const s5 = await newSession(w.u);
    const [n1] = await units(w.u, s5, 1);
    const back = await refusal(`INSERT INTO public.conversation_emerging_focuses (id, user_id, session_id, grounding_handle_id, started_cu_id, started_sp, started_event_sequence)
        VALUES ($1, $2, $3, gen_random_uuid(), $4, $5, 1)`, [w.A.focus, w.u, s5, n1.id, n1.sp]);
    assert.ok(back && back.code === '55000' && /COGNITION_ERASED_SUBJECT_CANNOT_RETURN/u.test(back.message), `the erased focus cannot return: ${back?.message}`);
    const f = await focus(w.u, n1);
    const clash = await refusal(`INSERT INTO public.conversation_threads (id, user_id, grounding_emerging_focus_id, established_session_id, established_cu_id, established_sp,
        established_event_sequence, establishment_path) VALUES ($1, $2, $3, $4, $5, $6, 2, 'TE-01')`, [w.A.id, w.u, f.id, s5, n1.id, n1.sp]);
    assert.equal(clash?.code, '23505', 'a re-derivation meeting the kept id is refused by its key');
    // The admission is exactly the detach: outside it, or changing anything else, refused.
    await owner();
    const plain = await refusal('UPDATE public.conversation_threads SET established_session_id = NULL, established_cu_id = NULL, established_sp = NULL, grounding_emerging_focus_id = NULL WHERE id = $1', [w.X.id]);
    assert.equal(plain?.code, '55000', 'no erasure: refused');
    const forged = await refusal(`WITH g AS (SELECT set_config('qandeel.personal_erasure', txid_current()::text, true), set_config('cognition.origin_detach', txid_current()::text, true))
        UPDATE public.conversation_threads SET establishment_path = 'TE-02' FROM g WHERE id = $1`, [w.X.id]);
    assert.equal(forged?.code, '55000', 'another column, even inside a forged boundary: refused');
    const forgedDetach = await refusal(`WITH g AS (SELECT set_config('qandeel.personal_erasure', txid_current()::text, true), set_config('cognition.origin_detach', txid_current()::text, true))
        UPDATE public.conversation_threads SET established_session_id = NULL, established_cu_id = NULL, established_sp = NULL, grounding_emerging_focus_id = NULL
          FROM g WHERE id = $1`, [w.X.id]);
    assert.equal(forgedDetach?.code, '55000', 'the detach\'s own shape without the authorization row (0130): refused');
    const kept = await remembered(w.u, n1);
    const attr = await refusal("UPDATE public.memory_subject_attributions SET subject = 'OTHER', basis = 'USER_CLARIFIED' WHERE memory_id = $1", [kept.m]);
    assert.equal(attr?.code, '55000', 'the attribution is still immutable');
    const attrForged = await refusal(`WITH g AS (SELECT set_config('qandeel.personal_erasure', txid_current()::text, true), set_config('cognition.origin_detach', txid_current()::text, true))
        UPDATE public.memory_subject_attributions SET command_id = NULL, origin_erased_at = now() FROM g WHERE memory_id = $1`, [kept.m]);
    assert.equal(attrForged?.code, '55000', 'its detach without the authorization row: refused');
  });

  await scenario('H1 A1-H1: Replays not showing the deleted knowledge and Replays rebuilt after it re-derive exactly; the as-of names hold', async () => {
    const w = await world();
    const s3 = await newSession(w.u);
    await units(w.u, s3, 3);
    await openReplay(w.u, s3);
    await openReplay(w.u, w.s2);
    const before = await digestEquality(w.u);
    assert.equal(before.point_mismatches + before.projection_mismatches, 0, 'bound');
    assert.equal(await del(w.u, 'SESSION', w.s1), 'DELETED');
    assert.equal(await erase((await runOf(w.u, 'SESSION', w.s1)).id), 'ERASED');
    const afterErase = await digestEquality(w.u);
    assert.deepEqual([afterErase.point_mismatches, afterErase.projection_mismatches], [0, 0], 'every remaining bound digest re-derives exactly');
    await units(w.u, w.s2, 1);
    const rebuilt = await openReplay(w.u, w.s2);
    assert.equal(rebuilt.outcome, 'OPENED', 'the kept topic\'s conversation is opened (rebuilt) afresh');
    const after = await digestEquality(w.u);
    assert.deepEqual([after.point_mismatches, after.projection_mismatches, after.unavailable], [0, 0, 0], 'the rebuilt Replay re-derives exactly');
    assert.ok(after.replays >= 2);
    assert.equal((await nameEquality(w.u)).mismatched, 0, 'the as-of name equality holds');
    assert.ok((await nameEquality(w.u)).checked > 0);
  });

  await scenario('D1 DEC-15: deleting the OPEN conversation ends its live call by the existing server end path; nothing is held back; all erased', async () => {
    const u = await human();
    const s = await newSession(u);
    await units(u, s, 2);
    const startedAt = at();
    const call = await fixtureCall(q, rows, { id: randomUUID(), user: u, session: s, startedAt });
    const recording = randomUUID();
    await q(`INSERT INTO voice_private.recordings (id, user_id, session_id, recording_kind, call_id, started_at, retention_expires_at, recording_state, writer_lease_until)
             VALUES ($1, $2, $3, 'LIVE_CALL', $4, $5::timestamptz, $5::timestamptz + interval '30 days', 'RECORDING', clock_timestamp() + interval '1 minute')`,
    [recording, u, s, call, startedAt]);
    const key = `voice-call/${randomUUID()}`;
    await q(`INSERT INTO voice_private.recording_objects (recording_id, track, segment_index, storage_key, object_state, content_type, byte_size, clock_start_ms,
               clock_end_ms, upload_deadline, stored_at) VALUES ($1, 'USER', 0, $2, 'STORED', 'audio/ogg', 1000, 0, 3000, clock_timestamp(), clock_timestamp())`, [recording, key]);
    assert.equal(await del(u, 'SESSION', s), 'DELETED');
    const c = await one('SELECT state, end_reason FROM voice_private.calls WHERE id = $1', [call]);
    assert.deepEqual([c.state, c.end_reason], ['ENDED', 'SERVER_ENDED'], 'the call is ended by the server end path');
    const r = await one('SELECT recording_state, sealed_by FROM voice_private.recordings WHERE id = $1', [recording]);
    assert.notEqual(r.recording_state, 'RECORDING');
    assert.equal(r.sealed_by, 'RECOVERY', 'its recording sealed as the sweep seals it');
    const run = await runOf(u, 'SESSION', s);
    assert.deepEqual([run.state, run.residue_classes], ['EXPANDED', null], 'no voice in flight: nothing held back');
    assert.equal(await erase(run.id), 'ERASED');
    assert.deepEqual([await has('public.conversation_sessions', s), await has('voice_private.calls', call), await has('voice_private.recordings', recording)],
      [false, false, false], 'the conversation, its call and its recording are gone');
    assert.equal(await count('SELECT count(*) FROM introduction_sharing_private.media_erasure_queue WHERE storage_key = $1', [key]), 1, 'its stored audio is queued for erasure');
  });

  await scenario('D2 DEC-15 in flight: late reply / capture / analysis / establishment / attention / vector writes refused; no Replay; no late evidence; no return', async () => {
    const w = await world();
    const [x] = await units(w.u, w.s1, 1);
    const mem = await remembered(w.u, x);
    const exec = await execution(w.u, x);
    const control = await lateWrite(exec, "INSERT INTO public.memory_retrieval_terms (memory_id, user_id, term) VALUES ($1, $2, 'late-synthetic')", [mem.m, w.u]);
    assert.equal(control, null, 'control: before the deletion the analysis writes');
    assert.equal(await del(w.u, 'SESSION', w.s1), 'DELETED');
    const late = {
      capture: await lateWrite(exec, "INSERT INTO public.memory_retrieval_terms (memory_id, user_id, term) VALUES ($1, $2, 'late-synthetic')", [mem.m, w.u]),
      reading: await lateWrite(exec, `INSERT INTO public.hypotheses (id, user_id, statement, type, domain, scope, origin, status)
          VALUES (gen_random_uuid(), $1, 'late', 'BEHAVIORAL', 'GENERAL', $2, 'SYSTEM_GENERATED', 'CANDIDATE')`, [w.u, `CONVERSATION_SESSION:${w.s1}`]),
      establishment: await lateWrite(exec, `INSERT INTO public.conversation_threads (id, user_id, grounding_emerging_focus_id, established_session_id, established_cu_id,
          established_sp, established_event_sequence, establishment_path) VALUES (gen_random_uuid(), $1, $2, $3, $4, $5, 2, 'TE-01')`, [w.u, w.B.focus, w.s1, x.id, x.sp]),
      vector: await lateWrite(exec, `INSERT INTO cognition_private.knowledge_embeddings (user_id, item_kind, item_id, thread_id, embedding_model, dimensions, text_format,
          content_sha256, embedding) VALUES ($1, 'TOPIC_NAME_GIST', $2, $2, 'text-embedding-3-small', 768, 1, encode(sha256('l'::bytea), 'hex'), $3::extensions.vector)`,
      [w.u, w.A.id, vector()]),
    };
    for (const [label, r] of Object.entries(late)) {
      // RE-ANCHORED by ISR-01 G2 (0268; a declared re-anchor): the fence refuses with PT409; the erased-subject guard keeps 55000.
      assert.ok(r && ((r.code === 'PT409' && r.message === 'COGNITION_KNOWLEDGE_DISCARDED') || (r.code === '55000' && /COGNITION_ERASED_SUBJECT_CANNOT_RETURN/u.test(r.message))), `${label}: the late result is refused (${r?.message})`);
    }
    const opened = await tryOpen(w.u, w.s1);
    assert.notEqual(opened, 'OPENED', `a Replay of the deleted conversation is never opened (${opened})`);
    assert.equal(await erase((await runOf(w.u, 'SESSION', w.s1)).id), 'ERASED');
    const evidence = await refusal("INSERT INTO public.conversation_turns (id, session_id, user_id, role, status, content) VALUES (gen_random_uuid(), $1, $2, 'USER', 'COMPLETED', 'x')",
      [w.s1, w.u]);
    assert.equal(evidence?.code, '23503', 'a late turn of the erased conversation is refused by the database');
    const reborn = await refusal("INSERT INTO public.conversation_sessions (id, user_id, status, channel) VALUES ($1, $2, 'ACTIVE', 'TEXT')", [w.s1, w.u]);
    assert.ok(reborn && /COGNITION_ERASED_SUBJECT_CANNOT_RETURN/u.test(reborn.message), 'the conversation cannot return under its id');
  });
}

// ------------------------------------------------------------------------------------------------------- negative controls
async function verifyControls(report) {
  const scenario = async (name, body) => {
    await owner();
    await q('BEGIN');
    try { await report.isolated(name, body); } finally { await q('ROLLBACK').catch(() => undefined); }
  };
  await scenario('N1 NEGATIVE CONTROL: without the judgement the supported topic is erased with its origin (delete-on-origin)', async () => {
    await rewrite('cognition_private.erasure_topic_supported_v1(uuid,uuid,uuid[])', 'SELECT EXISTS (SELECT 1 FROM cognition_private.projected_unit_results_v1',
      'SELECT false AND EXISTS (SELECT 1 FROM cognition_private.projected_unit_results_v1');
    await rewrite('cognition_private.erasure_topic_supported_v1(uuid,uuid,uuid[])', '      OR EXISTS (SELECT 1 FROM cognition_private.projected_focus_bindings_v1',
      '      OR false AND EXISTS (SELECT 1 FROM cognition_private.projected_focus_bindings_v1');
    const w = await world();
    assert.equal(await del(w.u, 'SESSION', w.s1), 'DELETED');
    assert.equal(await erase((await runOf(w.u, 'SESSION', w.s1)).id), 'ERASED');
    assert.equal(await has('public.conversation_threads', w.A.id), false, 'N1 erased (the T1 assertion would fail)');
  });
  await scenario('N2 NEGATIVE CONTROL: without the detach a kept topic still names the deleted conversation, and its erasure cannot finish', async () => {
    await rewrite('cognition_private.erasure_step_v1(cognition_private.erasure_runs,integer)', 'n := cognition_private.erasure_detach_kept_origins_v1(p_run);', 'n := 0;');
    const w = await world();
    assert.equal(await del(w.u, 'SESSION', w.s1), 'DELETED');
    const run = (await runOf(w.u, 'SESSION', w.s1)).id;
    const outcome = await refusal('SELECT 1 FROM generate_series(1, 40) g, LATERAL (SELECT * FROM public.server_erase_cognitive_run_v1($1, 64)) e', [run]);
    const thread = await one('SELECT established_session_id s FROM public.conversation_threads WHERE id = $1', [w.A.id]);
    assert.ok(outcome !== null || thread === undefined || thread.s === w.s1, 'N2 the topic is erased with its origin, or the run fails on the immutable anchor');
  });
  await scenario('N3 NEGATIVE CONTROL: without the guard admission the detach is refused (55000) and the run cannot pass step 6', async () => {
    await rewrite('public.reject_conversation_thread_mutation_v1()', "IF TG_OP = 'UPDATE' AND TG_TABLE_NAME IN ('conversation_threads', 'conversation_thread_homes') THEN",
      "IF false THEN");
    const w = await world();
    assert.equal(await del(w.u, 'SESSION', w.s1), 'DELETED');
    const failed = await refusal('SELECT * FROM public.server_erase_cognitive_run_v1($1, 64) e, generate_series(1, 8) g', [(await runOf(w.u, 'SESSION', w.s1)).id]);
    const state = await one('SELECT state, next_step FROM cognition_private.erasure_runs WHERE user_id = $1 AND subject_id = $2', [w.u, w.s1]);
    assert.ok(failed !== null || (state.state !== 'ERASED' && state.next_step <= 6), `N3 the detach is refused (${failed?.message ?? state.state})`);
  });
  await scenario('N4 NEGATIVE CONTROL: without the no-gap bar the kept topic is drawn before its detach, naming the deleted conversation', async () => {
    // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 Final Corrective Round (B-1, 2026-12-15; a declared re-anchor): once 0259
    // is applied the no-gap bar is one branch of the closure relation that both primitives read; the same weakening there.
    if (await setBasedBar0259Applied(rows)) {
      await rewrite('cognition_private.owner_deletion_closure_v1(uuid)', "s.kind = k.kind || '_KEPT'", "false AND s.kind = k.kind || '_KEPT'");
    } else {
      await rewrite('cognition_private.in_deletion_closure_v1(uuid,text,uuid)', "s.kind = p_kind || '_KEPT'", "false AND s.kind = p_kind || '_KEPT'");
      await rewrite('cognition_private.barred_ids_v1(uuid,text)', "s.kind = p_kind || '_KEPT'", "false AND s.kind = p_kind || '_KEPT'");
    }
    const w = await world();
    assert.equal(await del(w.u, 'SESSION', w.s1), 'DELETED');
    const drawn = await worldOf(w.u, w.A.id);
    assert.deepEqual(drawn?.origin, { sessionId: w.s1, sp: 1 }, 'N4 drawn, its origin the deleted conversation');
  });
  await scenario('N5 NEGATIVE CONTROL: without the coalesce the Session-bound projection answers null for a detached topic (a non-boolean the wire refuses)', async () => {
    await rewrite(await holder0328(rows, 'public.get_session_historical_projection_v1(uuid,integer)'), 'coalesce(t.established_session_id = p_session_id, false)', 't.established_session_id = p_session_id');
    const w = await world();
    assert.equal(await del(w.u, 'SESSION', w.s1), 'DELETED');
    assert.equal(await erase((await runOf(w.u, 'SESSION', w.s1)).id), 'ERASED');
    const v1 = (await as(w.u, 'public.get_session_historical_projection_v1(uuid,integer)', [w.s2, 3]))[0].threads.find((t) => t.id === w.A.id);
    assert.equal(v1.establishedInSession, null, 'N5 null');
  });
  await scenario('N6 NEGATIVE CONTROL: without the call end the open conversation\'s deletion is held back by its live call (BLOCKED)', async () => {
    await rewrite(CMD, "IF p_subject_kind = 'SESSION' THEN\n    PERFORM voice_private.end_call_v1", "IF false THEN\n    PERFORM voice_private.end_call_v1");
    const u = await human();
    const s = await newSession(u);
    await units(u, s, 1);
    const call = await fixtureCall(q, rows, { id: randomUUID(), user: u, session: s, startedAt: at() });
    assert.equal(await del(u, 'SESSION', s), 'DELETED');
    assert.equal((await one('SELECT state FROM voice_private.calls WHERE id = $1', [call])).state, 'ACTIVE', 'N6 the call stays up');
    assert.deepEqual((await runOf(u, 'SESSION', s)).residue_classes, ['VOICE'], 'N6 the evidence is held back');
  });
  await scenario('N7 NEGATIVE CONTROL: without the conversations-page bar a surviving topic lists the deleted conversation before the worker', async () => {
    await rewrite('public.get_my_thread_conversations_v1(uuid,timestamp with time zone,uuid,integer)',
      "       AND NOT cognition_private.subject_barred_v1(caller, 'SESSION', l.sid) -- ISR-01 (0256) DEC-14: never a deleted conversation\n", '');
    const w = await world();
    const [x] = await units(w.u, w.s1, 1);
    await result(w.u, x, 'ATTEND_EXISTING', (await focus(w.u, x)).id, w.X.id);
    assert.equal(await del(w.u, 'SESSION', w.s1), 'DELETED');
    assert.deepEqual(await conversations(w.u, w.X.id), [w.s1, w.s2].sort(), 'N7 the deleted conversation is listed');
  });
  await scenario('N8 NEGATIVE CONTROL: without the Memory judgement the Memory reconfirmed elsewhere is erased', async () => {
    await rewrite('cognition_private.erasure_memory_supported_v1(uuid,uuid,uuid[])', 'SELECT EXISTS (SELECT 1 FROM public.memory_control_commands k',
      'SELECT false AND EXISTS (SELECT 1 FROM public.memory_control_commands k');
    const w = await world();
    const [x] = await units(w.u, w.s1, 1);
    const [y] = await units(w.u, w.s2, 1);
    const r = await remembered(w.u, x);
    await reconfirmed(w.u, y, r.m);
    assert.equal(await del(w.u, 'SESSION', w.s1), 'DELETED');
    assert.equal(await erase((await runOf(w.u, 'SESSION', w.s1)).id), 'ERASED');
    assert.equal(await has('public.memories', r.m), false, 'N8 erased (the M1 assertion would fail)');
  });
}

runVerifier('0256', async (setStage) => {
  await rt.client.connect();
  await q("SET lock_timeout = '10s'");
  await q("SET statement_timeout = '180s'");
  await owner();
  const report = createScenarioReport('0256', { query: q, restore: () => owner() });
  setStage('catalogue');
  await verifyCatalogue(report);
  setStage('behaviour');
  await verifyBehaviour(report);
  setStage('controls');
  await verifyControls(report);
  setStage('erasure');
  await owner();
  await q('BEGIN');
  try {
    await report.isolated('E1 the account erasure removes a person with a detached topic and a kept Memory entirely', async () => {
      const w = await world();
      const [x] = await units(w.u, w.s1, 1);
      const [y] = await units(w.u, w.s2, 1);
      const r = await remembered(w.u, x);
      await reconfirmed(w.u, y, r.m);
      assert.equal(await del(w.u, 'SESSION', w.s1), 'DELETED');
      assert.equal(await erase((await runOf(w.u, 'SESSION', w.s1)).id), 'ERASED');
      assert.equal((await anchors(w.A.id)).s, null, 'detached');
      const [d] = await rows(`INSERT INTO personal_data_private.account_deletions (user_id, command_id, status, requested_at, final_at)
          VALUES ($1, gen_random_uuid(), 'SCHEDULED', clock_timestamp() - interval '8 days', clock_timestamp() - interval '1 day') RETURNING id`, [w.u]);
      const [{ outcome }] = await srv('SELECT public.server_erase_account_v1($1) AS outcome', [d.id]);
      assert.equal(outcome, 'ERASED');
      assert.equal(await count(`SELECT (SELECT count(*) FROM public.conversation_threads WHERE user_id = $1) + (SELECT count(*) FROM public.conversation_thread_homes WHERE user_id = $1)
          + (SELECT count(*) FROM public.memories WHERE user_id = $1) + (SELECT count(*) FROM public.memory_subject_attributions WHERE user_id = $1)
          + (SELECT count(*) FROM cognition_private.erasure_run_subjects WHERE user_id = $1) + (SELECT count(*) FROM public.conversation_sessions WHERE user_id = $1)`, [w.u]), 0,
      'nothing remains');
    });
  } finally { await q('ROLLBACK').catch(() => undefined); }
  report.print();
  report.assertAllPassed();
}, () => rt.client.end().catch(() => undefined));
