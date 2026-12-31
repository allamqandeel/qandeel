// Real-PostgreSQL verifier for migration 0263 (INTEL-SEMANTIC-REVIEW-01, ARC 1 G2 Closure, package d6, QAN-BL-INTEL-25):
// THE TOPIC-DERIVED BAR. A Reading resting only on barred topics or Memories - a topic KEPT by an open owner-deletion run
// included - is barred in every reader until the run ends; the readers that did not read the topic bar now do. Synthetic
// data only: no provider is called, every text is placeholder text. Every scenario runs inside one transaction that is
// ROLLED BACK, so nothing is left behind.
//
//   C0  catalogue: 0263's counted edits carried by the live bodies and reversing exactly; every earlier edit of the edited
//       functions kept (0249 / 0259 / 0262 in the derived Readings, 0253 in the attention context and the resolver, 0256 in
//       the session map and the conversations page); privileges unchanged; the bar relations inlinable; THE READER AUDIT -
//       every SQL reader of topic-derived knowledge reads the one bar (its bar call present in its body)
//   K1  a topic KEPT by an open run (founded in a deleted conversation, discussed in another): while the run is open, a
//       Reading bound only to it is barred in every reader of the one relation, and every topic reader hides the topic
//       (attention context, reply resolver, reply names, map, topic page, knowledge links, conversations, session map with its
//       Reading withheld); a Reading with a live Memory, or also bound to an unbarred topic, is never barred. After the run
//       (DEC-14): the topic remains, so its knowledge returns (the person's alias names it again; the Reading is read again)
//   K2  an ERASED topic (only in the deleted conversation): its Reading is barred at once and erased with it; it never returns
//   K3  a FORGOTTEN topic (the person's own mark): its Reading is barred at once, the topic hidden on every reader
//   E1  EQUIVALENCE on 16 seeded random worlds (topic and Memory marks, open / ended / consent-erasure runs naming topics, kept
//       topics, Memories and kept Memories, Readings with random evidence and 0-2 topic bindings): live = the REFERENCE written
//       out from the tables; the pre-0263 body (0263's edits reversed) is a subset; every newly barred Reading is bound to a
//       barred topic; the delta is EMPTY in the worlds with no barred topic
//   N1  NEGATIVE CONTROL: the derived-bar edit reversed - K1's Reading is readable while the run is open, and the reference
//       catches it on the random worlds
//   N2..N5 NEGATIVE CONTROLS: each reader edit reversed - the attention context offers the kept topic, the resolver resolves
//       it, the session map names it and shows its Reading, the conversations page lists its conversation
// RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 2 Stage 5 (0294, QAN-BL-INTEL-43, 2026-12-23; declared): 0294's counted edits of the
// derived Readings (the barred set read once) are undone before the body is compared.
import { SESSION_MAP_0326, before0326 } from './r3-0326-anchor.mjs';
import { before0328, holder0328 } from './r3-0328-anchor.mjs'; // R3 WP2 (0328, declared: V1's and V2's text lives in a private core)
import { before0294 } from './isr-01-0294-anchor.mjs';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import process from 'node:process';
import { createPersonalReplayRuntime, runVerifier } from './replay-personal-verifier-support.mjs';
import { createScenarioReport } from './verifier-scenarios.mjs';
import { fixtureCall } from './live-call-0189-anchor.mjs';
import { declaredEdits0262, referenceHeld0262, reverse0262 } from './isr-01-0262-anchor.mjs';
import { declaredEdits0253 } from './isr-01-0253-anchor.mjs';
import {
  ATTENTION_0263, CONVERSATIONS_0263, EDITED_0263, RESOLVE_TOPIC_0263, RESTING_0263, SESSION_MAP_0263, declaredEdits0263, referenceTopics0263, reverse0263,
} from './isr-01-0263-anchor.mjs';

const rt = createPersonalReplayRuntime(process.env.DATABASE_URL);
const { q, rows, asRole } = rt;
const owner = () => asRole('postgres');
const one = async (sql, v = []) => (await rows(sql, v))[0];
const count = async (sql, v = []) => Number((await one(`SELECT (${sql}) AS n`, v)).n);
const has = async (rel, id) => (await count(`SELECT count(*) FROM ${rel} WHERE id = $1`, [id])) > 0;
const PLACEHOLDER = 'نص اصطناعي';
const SCRATCH = 'isr0263_old';
const ALIAS = 'اسم اصطناعي للموضوع';

/**
 * THE READER AUDIT: every SQL function that serves topic-derived knowledge (topic names, knowledge links, sub-topics, Replay
 * names, the live attention context, the reply gatherer, retrieval, the map / PEEK, the Readings lists) and the bar call its
 * body makes. The bar calls all resolve to the one relation (0259's barred_set_v1 / barred_subjects_v1).
 */
const READERS = Object.freeze({
  'public.server_read_call_attention_threads_v1(uuid,uuid,integer)': ["subject_barred_v1(p_user_id, 'THREAD', t.id)"],
  'andeel_reply_intent_private.resolve_topic_v1(uuid,uuid,text)': ["subject_barred_v1(p_user_id, 'THREAD', x.thread_id)", 'topic_names_v1(p_user_id)'],
  'andeel_reply_intent_private.topic_names_v1(uuid)': ['barred_set_v1(p_user_id)'],
  'public.get_session_historical_projection_v2(uuid,integer)': ["barred_ids_v1(auth.uid(), 'THREAD')", "barred_ids_v1(auth.uid(), 'READING')"],
  'public.get_my_thread_conversations_v1(uuid,timestamp with time zone,uuid,integer)': ["subject_barred_v1(caller, 'THREAD', p_thread_id)"],
  'public.get_user_current_personal_world_v1()': ["barred_ids_v1(caller, 'THREAD')"],
  'public.get_my_thread_knowledge_v2(uuid,integer,integer,text)': ['barred_set_v1(', "subject_barred_v1(caller, 'THREAD'"],
  'public.server_read_thread_relations_v1(uuid,uuid[],uuid,integer)': ["barred_ids_v1(p_user_id, 'THREAD')"], // R3 WP2 (0328, declared): the same bar, read once
  'public.get_my_reading_context_v5(uuid,text[],real[],text,integer,integer)': ["barred_ids_v1(auth.uid(), 'READING')", "barred_ids_v1(auth.uid(), 'THREAD')"],
  'public.server_unified_retrieval_v1(uuid,text,text[],real[],text,integer,text[],uuid,uuid,timestamp with time zone,integer)': ['unbarred_knowledge_items_v1(p_user_id)'],
  'public.server_cognition_read_filter_v1(uuid,text,uuid[])': ['barred_set_v1('],
  'replay_private.read_my_replay_moment_analysis_v4(uuid,uuid,integer)': ["barred_ids_v1((SELECT auth.uid()), 'THREAD')", "barred_ids_v1((SELECT auth.uid()), 'READING')"],
});

let clock = Date.now() - 3_600_000;
const at = () => { clock += 1000; return new Date(clock).toISOString(); };
let worldVersion = 900_000_000;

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
async function units(u, s, n) {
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
const result = (u, unit, outcome, f = null, thread = null) => replica(() => q(`INSERT INTO public.conversation_thread_semantic_unit_results
    (cu_id, commit_batch_id, user_id, session_id, session_position, outcome, emerging_focus_id, thread_id, candidate_thread_ids, thread_layer_event_sequence)
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8, '{}'::uuid[], 2)`, [unit.id, unit.batch, u, unit.s, unit.sp, outcome, f, thread]));
/** A topic established at `unit` (0256's fixture: its focus, Home, availability, ESTABLISHMENT binding and unit result), named if asked. */
async function topic(u, unit, { wording = null, firstName = null } = {}) {
  const f = await focus(u, unit);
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
               source_kind, created_at) VALUES ($1, 0, $2, $3, $4, 0, 'x', 'ESTABLISHMENT', now())`, [id, u, unit.s, unit.id]);
    if (wording) {
      await q(`INSERT INTO public.conversation_reference_resolutions (cu_id, reference_index, user_id, session_id, session_position,
                 same_sp_event_sequence, anchor_text, anchor_occurrence, span_start, span_end, state, resolved_handle_id)
               VALUES ($1, 0, $2, $3, $4, 1, $5, 1, 0, $6, 'RESOLVED', $7)`, [unit.id, u, unit.s, unit.sp, wording, [...wording].length, f.handle]);
    }
    if (firstName) {
      await q("INSERT INTO public.conversation_thread_semantic_names (thread_id, user_id, name_text, prompt_version) VALUES ($1, $2, $3, 'probe-v1')", [id, u, firstName]);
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
/** The person's explicit "remember" in `unit`'s conversation: the Memory rests on that conversation. */
async function remembered(u, unit) {
  const [m, command] = [randomUUID(), randomUUID()];
  await replica(async () => {
    await q(`INSERT INTO public.memories (id, user_id, scope, type, content, source, confidence, importance, status)
             VALUES ($1, $2, 'USER', 'PERSONAL_FACT', 'synthetic fixture memory', 'USER_STATED', 0.9, 0.5, 'ACTIVE')`, [m, u]);
    await q(`INSERT INTO public.memory_control_commands (id, user_id, session_id, source_turn_id, kind, outcome, result_memory_id)
             VALUES ($1, $2, $3, $4, 'REMEMBER', 'REMEMBERED', $5)`, [command, u, unit.s, unit.turn, m]);
    await q("INSERT INTO public.memory_subject_attributions (memory_id, user_id, subject, basis, command_id) VALUES ($1, $2, 'SELF', 'EXPLICIT_STATEMENT', $3)", [m, u, command]);
  });
  return m;
}
/** A Reading (supporting Memories `mems`) bound to `topics` in `unit`'s conversation, created there (its historical event). */
async function reading(u, unit, topics, mems = []) {
  const id = randomUUID();
  await replica(async () => {
    await q(`INSERT INTO public.hypotheses (id, user_id, statement, type, domain, scope, origin, status, supporting_evidence_ids, contradicting_evidence_ids)
             VALUES ($1, $2, 'synthetic fixture reading', 'BEHAVIORAL', 'GENERAL', 'PERSONAL', 'SYSTEM_GENERATED', 'CANDIDATE', $3, '{}')`,
    [id, u, mems.map((m) => `memory:${m}`)]);
    await q(`INSERT INTO public.historical_reading_events (event_id, user_id, hypothesis_id, event_kind, from_status, to_status, from_version, to_version,
               session_id, session_position, same_sp_event_sequence, world_version) VALUES ($1, $2, $3, 'CREATED', NULL, 'CANDIDATE', NULL, 1, $4, $5, 0, $6)`,
    [randomUUID(), u, id, unit.s, unit.sp, worldVersion += 1]);
    for (const t of topics) {
      await q(`INSERT INTO public.thread_reading_bindings (binding_id, user_id, session_id, thread_id, hypothesis_id, bound_sp, bound_event_sequence, world_version)
               VALUES (gen_random_uuid(), $1, $2, $3, $4, $5, 1, $6)`, [u, unit.s, t, id, unit.sp, worldVersion += 1]);
    }
  });
  return id;
}

/**
 * 0256's world plus Readings and a live call. S1 (to delete): A established at 1 (first name, wording), attended at 2; B
 * established at 3, only there. S2 (kept): A continued at 1-2 (so A is KEPT); X established at 3; the person's alias for A;
 * A-X related in S2. Readings: RA bound only to A; RAM bound to A with a live Memory of S2; RAX bound to A and X; RB bound
 * only to B. A call in S2 (the attention context).
 */
async function world() {
  const u = await human();
  const s1 = await newSession(u);
  const a = await units(u, s1, 4);
  const A = await topic(u, a[0], { wording: 'أ', firstName: 'اسم أ' });
  await result(u, a[1], 'ATTEND_EXISTING', A.focus, A.id);
  const B = await topic(u, a[2], { firstName: 'اسم ب' });
  await result(u, a[3], 'ATTEND_EXISTING', B.focus, B.id);
  const s2 = await newSession(u);
  const b = await units(u, s2, 4);
  const F2 = await focus(u, b[0]);
  await bind(u, F2.id, A.id, b[0], 'SESSION_CONTINUITY');
  await result(u, b[0], 'ACTIVATE_EXISTING_IN_SESSION', F2.id, A.id);
  await result(u, b[1], 'ATTEND_EXISTING', F2.id, A.id);
  const X = await topic(u, b[2], { firstName: 'اسم س' });
  await relation(u, A.id, X.id, s2, 3);
  await alias(u, A.id, ALIAS);
  const mx = await remembered(u, b[3]);
  const RA = await reading(u, b[1], [A.id]);
  const RAM = await reading(u, b[1], [A.id], [mx]);
  const RAX = await reading(u, b[2], [A.id, X.id]);
  const RB = await reading(u, a[3], [B.id]);
  const call = await fixtureCall(q, rows, { id: randomUUID(), user: u, session: s2, startedAt: at() });
  return { u, s1, s2, a, b, A: A.id, B: B.id, X: X.id, RA, RAM, RAX, RB, call };
}

// ---------------------------------------------------------------------------------------------------- commands, readers
async function srv(sql, v = []) {
  await asRole('service_role');
  try { return await rows(sql, v); } finally { await owner().catch(() => undefined); }
}
const del = async (u, kind, id) => (await srv('SELECT outcome FROM public.server_delete_my_cognitive_subject_v1($1, gen_random_uuid(), $2, $3)', [u, kind, id]))[0].outcome;
const suppress = async (u, kind, ids) => (await srv('SELECT * FROM public.server_suppress_cognitive_subjects_v1($1, gen_random_uuid(), $2, $3::uuid[])', [u, kind, ids]))[0].outcome;
const runOf = async (u, kind, id) => one('SELECT id, state FROM cognition_private.erasure_runs WHERE user_id = $1 AND subject_kind = $2 AND subject_id = $3', [u, kind, id]);
async function erase(run) {
  for (let i = 1; i <= 40; i += 1) {
    const [r] = await srv('SELECT * FROM public.server_erase_cognitive_run_v1($1, 64)', [run]);
    if (!['IN_PROGRESS', 'RETRY'].includes(r.outcome)) return r.outcome;
  }
  throw new Error('the erasure did not finish in 40 passes');
}
const kinds = async (run, id) => (await rows('SELECT kind FROM cognition_private.erasure_run_subjects WHERE run_id = $1 AND id = $2 ORDER BY 1', [run, id])).map((r) => r.kind);
const as = (u, fn, args = []) => rt.call(u, fn, args);
/** A person's call in a savepoint: its rows, or the refusal's code. */
async function tryAs(u, fn, args) {
  await owner();
  await q('SAVEPOINT reader');
  try {
    const out = await as(u, fn, args);
    await q('RELEASE SAVEPOINT reader');
    await owner();
    return out;
  } catch (e) {
    await q('ROLLBACK TO SAVEPOINT reader');
    await owner();
    return e.code ?? 'ERROR';
  }
}
/** Every reader of the one relation, for Reading `r`: [reading_barred, in the relation, withheld by the API filter, absent from the unbarred items]. */
async function barredEverywhere(u, r) {
  return [
    (await one('SELECT cognition_private.reading_barred_v1($1, $2) b', [u, r])).b,
    (await count("SELECT count(*) FROM cognition_private.barred_set_v1($1) b WHERE b.kind = 'READING' AND b.id = $2", [u, r])) > 0,
    (await srv("SELECT subject_id FROM public.server_cognition_read_filter_v1($1, 'READING', $2)", [u, [r]])).length === 0,
    (await count("SELECT count(*) FROM cognition_private.unbarred_knowledge_items_v1($1) i WHERE i.item_kind = 'READING' AND i.item_id = $2", [u, r])) === 0,
  ];
}
const NONE = [false, false, false, false];
const ALL = [true, true, true, true];
/** What every topic reader shows of topic `t` (and Reading `r`) to person `w.u`, with the call and conversation `s` of `w`. */
async function topicReaders(w, t, r, s = w.s2) {
  const attention = (await srv('SELECT thread_id, name FROM public.server_read_call_attention_threads_v1($1, $2, 16)', [w.u, w.call]))
    .find((x) => x.thread_id === t)?.name ?? null;
  let resolved = null;
  for (const name of [ALIAS, 'اسم أ', 'اسم س']) {
    const hit = (await rows('SELECT thread_id FROM andeel_reply_intent_private.resolve_topic_v1($1, $2, $3)', [w.u, s, name]))[0]?.thread_id ?? null;
    if (hit === t) resolved = hit;
  }
  const named = (await rows('SELECT thread_id FROM andeel_reply_intent_private.topic_names_v1($1)', [w.u])).some((x) => x.thread_id === t);
  const drawn = ((await as(w.u, 'public.get_user_current_personal_world_v1()'))[0].threads ?? []).some((x) => x.id === t);
  const page = await tryAs(w.u, 'public.get_my_thread_knowledge_v2(uuid,integer,integer,text)', [t, 32, null, null]);
  const links = (await srv('SELECT thread_id, related_thread_id FROM public.server_read_thread_relations_v1($1, $2::uuid[], NULL, NULL)', [w.u, [w.A, w.X]]))
    .some((x) => x.thread_id === t || x.related_thread_id === t);
  const conversations = (await as(w.u, CONVERSATIONS_0263, [t, null, null, 50])).map((x) => x.session_id);
  const [map] = await as(w.u, SESSION_MAP_0263, [s, (await one('SELECT current_sp FROM public.session_semantic_clocks WHERE session_id = $1', [s])).current_sp]);
  const mapped = map.threads.find((x) => x.id === t) ?? null;
  const mappedReading = map.readings.find((x) => x.id === r) ?? null;
  return {
    attention, resolved: resolved === t, named, drawn, page: typeof page === 'string' ? page : 'READ', links, conversations,
    map: mapped && { name: mapped.name, origin: mapped.origin },
    mapReading: mappedReading && { statement: mappedReading.statement, evidenceChange: mappedReading.evidenceChange },
  };
}
async function rewriteBody(fn, body) {
  await owner();
  await q(body);
  assert.ok(!(await one('SELECT prosrc FROM pg_proc WHERE oid = $1::regprocedure', [fn])).prosrc.includes('ISR-01 (0263'), `${fn}: the control installs the pre-0263 body`);
}
// RE-ANCHORED by R3 WP4-A (0326, declared): what 0326 added to the session map reads 0263's bar, so it is undone first.
const pre0263 = async (fn) => { const d = before0294(before0328(fn, (await one('SELECT pg_get_functiondef($1::regprocedure) d', [fn])).d)); return reverse0263(fn === SESSION_MAP_0326 ? before0326(fn, d) : d, fn); };

// ------------------------------------------------------------------------------------------------------------ catalogue
async function verifyCatalogue(report) {
  await report.section('C0 catalogue: the counted edits, every earlier edit kept, privileges unchanged, and THE READER AUDIT', async () => {
    await owner();
    assert.deepEqual(EDITED_0263, [RESTING_0263, ATTENTION_0263, RESOLVE_TOPIC_0263, SESSION_MAP_0263, CONVERSATIONS_0263], 'the declared edits are exactly these five functions');
    for (const fn of EDITED_0263) {
      const live = before0294(before0328(fn, (await one('SELECT pg_get_functiondef($1::regprocedure) d', [fn])).d.replace(/\r\n/gu, '\n')));
      for (const e of declaredEdits0263(fn)) assert.equal(live.split(e.to).length - 1, e.count, `${fn}: carries 0263's edit`);
      assert.ok(!reverse0263(live, fn).includes('0263'), `${fn}: reverses to the pre-0263 body`);
    }
    // Earlier counted edits byte for byte (their `to` texts are carried whole by the live bodies).
    const resting = before0294((await one('SELECT pg_get_functiondef($1::regprocedure) d', [RESTING_0263])).d.replace(/\r\n/gu, '\n'));
    for (const e of declaredEdits0262(RESTING_0263)) assert.equal(resting.split(e.to).length - 1, e.count, '0262\'s edit kept verbatim');
    for (const mark of ['THEN substr(e, 8)::uuid END', 'v_closure := v_barred || cognition_private.memory_deletion_closure_v1(p_user_id, v_barred);',
      "AND NOT cognition_private.subject_barred_v1(p_user_id, 'THREAD', b.thread_id))"]) assert.ok(resting.includes(mark), `0249 / 0259 kept: ${mark}`);
    for (const fn of [ATTENTION_0263, RESOLVE_TOPIC_0263]) {
      const live = (await one('SELECT pg_get_functiondef($1::regprocedure) d', [fn])).d.replace(/\r\n/gu, '\n');
      for (const e of declaredEdits0253(fn)) assert.equal(live.split(e.to).length - 1, e.count, `${fn}: 0253's edit kept verbatim`);
    }
    const map = (await one('SELECT prosrc FROM pg_proc WHERE oid = $1::regprocedure', [await holder0328(rows, SESSION_MAP_0263)])).prosrc;
    assert.ok(map.includes("'origin', CASE WHEN t.established_session_id IS NULL THEN 'null'::jsonb /* ISR-01 (0256) DEC-14 */"), 'the session map keeps 0256\'s edit');
    const pages = (await one('SELECT prosrc FROM pg_proc WHERE oid = $1::regprocedure', [CONVERSATIONS_0263])).prosrc;
    assert.ok(pages.includes("AND NOT cognition_private.subject_barred_v1(caller, 'SESSION', l.sid) -- ISR-01 (0256) DEC-14: never a deleted conversation"), 'the page keeps 0256\'s edit');
    // Privileges unchanged: the server readers service_role's, the person's readers authenticated's.
    for (const [fn, role, can] of [[ATTENTION_0263, 'service_role', true], [ATTENTION_0263, 'authenticated', false], [RESOLVE_TOPIC_0263, 'authenticated', false],
      [RESOLVE_TOPIC_0263, 'service_role', false], [SESSION_MAP_0263, 'authenticated', true], [SESSION_MAP_0263, 'anon', false],
      [CONVERSATIONS_0263, 'authenticated', true], [CONVERSATIONS_0263, 'anon', false]]) {
      assert.equal((await one("SELECT has_function_privilege($1, $2::regprocedure, 'EXECUTE') p", [role, fn])).p, can, `${fn}: ${role} ${can ? 'executes' : 'does not'}`);
    }
    assert.equal(await count(`SELECT count(*) FROM pg_roles r CROSS JOIN pg_proc p WHERE r.rolname IN ('anon', 'authenticated', 'service_role')
      AND p.pronamespace = 'cognition_private'::regnamespace AND has_function_privilege(r.rolname, p.oid, 'EXECUTE')`), 0, 'no application role executes an internal');
    assert.equal(await count(`SELECT count(*) FROM pg_proc WHERE oid IN ('cognition_private.barred_subjects_v1(uuid)'::regprocedure, 'cognition_private.barred_set_v1(uuid)'::regprocedure)
      AND NOT prosecdef AND proconfig IS NULL AND provolatile = 's' AND prolang = (SELECT oid FROM pg_language WHERE lanname = 'sql')`), 2, 'the relations stay inlinable SQL');
    // THE READER AUDIT: every reader's body reads the one bar.
    for (const [fn, marks] of Object.entries(READERS)) {
      const src = (await one('SELECT prosrc FROM pg_proc WHERE oid = $1::regprocedure', [await holder0328(rows, fn)])).prosrc.replaceAll('barred_ids_v1(auth.uid(),', 'barred_ids_v1(caller,');
      for (const mark of marks.map((m) => m.replaceAll('barred_ids_v1(auth.uid(),', 'barred_ids_v1(caller,'))) assert.ok(src.includes(mark), `${fn} reads the bar: ${mark}`);
    }
    // Every helper the readers call resolves to the one relation.
    for (const fn of ['cognition_private.subject_barred_v1(uuid,text,uuid)', 'cognition_private.barred_ids_v1(uuid,text)', 'cognition_private.reading_barred_v1(uuid,uuid)',
      'cognition_private.unbarred_knowledge_items_v1(uuid)']) {
      assert.match((await one('SELECT prosrc FROM pg_proc WHERE oid = $1::regprocedure', [fn])).prosrc, /barred_set_v1|barred_subjects_v1|barred_ids_v1/u, `${fn} is the one relation`);
    }
    assert.equal(await count('SELECT count(*) FROM cognition_private.consent_texts'), 0, 'the consent catalogue is empty');
    assert.equal(await count("SELECT count(*) FROM cognition_private.activation_modes WHERE mode <> 'LEGACY'"), 0, 'nobody activated');
  });
}

// ------------------------------------------------------------------------------------------------------------ behaviour
async function verifyBehaviour(scenario) {
  await scenario('K1 a KEPT topic of an open run: its Reading barred in every reader, the topic hidden on every reader; after the run its knowledge returns', async () => {
    const w = await world();
    const before = await topicReaders(w, w.A, w.RA);
    assert.deepEqual([before.attention, before.resolved, before.named, before.drawn, before.page, before.links, before.conversations.sort()],
      [ALIAS, true, true, true, 'READ', true, [w.s1, w.s2].sort()], 'before the deletion every reader shows the topic');
    assert.deepEqual([before.map.name, before.mapReading], [{ text: ALIAS, source: 'USER_ALIAS' }, { statement: 'synthetic fixture reading', evidenceChange: 'NONE' }]);
    assert.deepEqual(await barredEverywhere(w.u, w.RA), NONE, 'before the deletion the Reading is read');
    assert.equal(await del(w.u, 'SESSION', w.s1), 'DELETED');
    const run = await runOf(w.u, 'SESSION', w.s1);
    assert.equal(run.state, 'EXPANDED', 'the run is open');
    assert.deepEqual(await kinds(run.id, w.A), ['THREAD_KEPT'], 'A is kept on independent evidence');
    assert.deepEqual(await kinds(run.id, w.RA), [], 'RA is no subject of the run (bound to a kept topic, citing nothing deleted)');
    // While the run is open: barred in every reader of the one relation ...
    assert.deepEqual(await barredEverywhere(w.u, w.RA), ALL, 'RA (bound only to the kept topic) is barred everywhere');
    assert.deepEqual(await barredEverywhere(w.u, w.RAM), NONE, 'RAM (a live Memory supports it) is not barred');
    assert.deepEqual(await barredEverywhere(w.u, w.RAX), NONE, 'RAX (also bound to the unbarred X) is not barred');
    // ... and the topic hidden on every topic reader.
    const during = await topicReaders(w, w.A, w.RA);
    assert.deepEqual([during.attention, during.resolved, during.named, during.drawn, during.page, during.links, during.conversations],
      [null, false, false, false, '42501', false, []], 'the attention context, resolver, names, map, topic page, links and conversations hide it');
    assert.deepEqual(during.map, { name: { text: null, source: 'NONE' }, origin: null }, 'the session map: unnamed, no origin in the deleted conversation');
    assert.deepEqual(during.mapReading, { statement: null, evidenceChange: 'REVIEW_PENDING' }, 'the session map withholds its Reading');
    const x = await topicReaders(w, w.X, w.RAX);
    assert.deepEqual([x.attention, x.drawn, x.page, x.map.name.source, x.mapReading.evidenceChange], ['اسم س', true, 'READ', 'QANDEEL_NAME', 'NONE'], 'X is untouched');
    // DEC-14: the run ends; the topic remains, so its knowledge returns.
    assert.equal(await erase(run.id), 'ERASED');
    assert.deepEqual(await barredEverywhere(w.u, w.RA), NONE, 'after the run the Reading on the kept topic is read again');
    const after = await topicReaders(w, w.A, w.RA);
    assert.deepEqual([after.attention, after.resolved, after.named, after.drawn, after.page, after.links, after.conversations],
      [ALIAS, true, true, true, 'READ', true, [w.s2]], 'every reader shows the kept topic again (the person\'s alias; only the surviving conversation)');
    assert.deepEqual([after.map.name, after.mapReading.evidenceChange], [{ text: ALIAS, source: 'USER_ALIAS' }, 'NONE']);
    assert.equal(await count('SELECT count(*) FROM public.conversation_thread_semantic_names WHERE thread_id = $1', [w.A]), 0, 'the deleted first name never returns');
  });

  await scenario('K2 an ERASED topic: its Reading barred at once, erased with it, never returned', async () => {
    const w = await world();
    assert.deepEqual(await barredEverywhere(w.u, w.RB), NONE);
    assert.equal(await del(w.u, 'SESSION', w.s1), 'DELETED');
    const run = await runOf(w.u, 'SESSION', w.s1);
    assert.deepEqual(await kinds(run.id, w.B), ['THREAD'], 'B rests only on the deleted conversation');
    assert.deepEqual(await barredEverywhere(w.u, w.RB), ALL, 'its Reading barred at once');
    assert.equal(await erase(run.id), 'ERASED');
    assert.deepEqual([await has('public.conversation_threads', w.B), await has('public.hypotheses', w.RB)], [false, false], 'the topic and its Reading are erased');
    assert.deepEqual(await barredEverywhere(w.u, w.RB), ALL, 'deleted knowledge stays barred for good (its closure rows)');
  });

  await scenario('K3 a FORGOTTEN topic (the person\'s own mark): its Reading barred at once, the topic hidden on every reader', async () => {
    const w = await world();
    const RX = await reading(w.u, w.b[2], [w.X]);
    assert.deepEqual(await barredEverywhere(w.u, RX), NONE);
    assert.equal(await suppress(w.u, 'THREAD', [w.X]), 'SUPPRESSED');
    assert.deepEqual(await barredEverywhere(w.u, RX), ALL, 'barred at once');
    assert.deepEqual(await barredEverywhere(w.u, w.RAX), NONE, 'a Reading also bound to the unbarred A is kept');
    const x = await topicReaders(w, w.X, RX);
    assert.deepEqual([x.attention, x.named, x.drawn, x.page, x.conversations, x.map.name.source, x.mapReading.evidenceChange],
      [null, false, false, '42501', [], 'NONE', 'REVIEW_PENDING'], 'hidden on every reader');
  });

  await scenario('E1 EQUIVALENCE on 16 random worlds: live = the reference from the tables; pre-0263 a subset; the delta only on barred topics', async () => {
    await installScratch();
    let delta = 0;
    for (let seed = 1; seed <= 16; seed += 1) {
      const noTopicBar = seed > 12;
      const u = await randomWorld(seed, noTopicBar);
      const sets = await compare(u);
      assert.deepEqual(sets.live, sets.ref, `seed ${seed}: live = the reference`);
      assert.ok(sets.old.every((x) => sets.live.includes(x)), `seed ${seed}: nothing barred before is un-barred`);
      const d = sets.live.filter((x) => !sets.old.includes(x));
      if (noTopicBar) assert.equal(d.length, 0, `seed ${seed}: no barred topic - unchanged`);
      for (const r of d) {
        assert.ok(await count(`SELECT count(*) FROM public.thread_reading_bindings b WHERE b.hypothesis_id = $1
            AND cognition_private.subject_barred_v1($2, 'THREAD', b.thread_id)`, [r, u]) > 0, `seed ${seed}: a newly barred Reading is bound to a barred topic`);
        assert.deepEqual(await barredEverywhere(u, r), ALL, `seed ${seed}: barred in every reader`);
      }
      delta += d.length;
    }
    assert.ok(delta > 0, `the rule is exercised (${delta} newly barred Readings)`);
  });
}
/** The pre-0263 body and the REFERENCE (0262's and 0263's rules written out from the tables), installed in a scratch schema. */
async function installScratch() {
  await owner();
  await q(`CREATE SCHEMA ${SCRATCH}`);
  const pre = await pre0263(RESTING_0263);
  const head = 'FUNCTION cognition_private.readings_resting_on_barred_memories_v1(';
  await q(pre.replace(head, `FUNCTION ${SCRATCH}.readings_resting_on_barred_memories_v1(`));
  const reference = referenceTopics0263(referenceHeld0262(reverse0262(pre, RESTING_0263)));
  assert.ok(!/barred_subjects_v1|barred_set_v1|owner_deletion_closure_v1/u.test(reference), 'the reference reads the tables, not the relations');
  await q(reference.replace(head, `FUNCTION ${SCRATCH}.reference_v1(`));
}
const compare = (u) => one(`SELECT ARRAY(SELECT x FROM unnest(cognition_private.readings_resting_on_barred_memories_v1($1)) x ORDER BY 1) live,
    ARRAY(SELECT x FROM unnest(${SCRATCH}.readings_resting_on_barred_memories_v1($1)) x ORDER BY 1) old,
    ARRAY(SELECT x FROM unnest(${SCRATCH}.reference_v1($1)) x ORDER BY 1) ref`, [u]);

/** A seeded random world: Memories, topics, marks of both kinds, runs of every state naming them, Readings with evidence and bindings. */
async function randomWorld(seed, noTopicBar) {
  let s = seed * 2654435761 % 4294967296;
  const rnd = () => { s = (s * 1664525 + 1013904223) % 4294967296; return s / 4294967296; };
  const u = await human();
  const S = await newSession(u);
  const us = await units(u, S, 4);
  const threads = [];
  for (const unit of us) threads.push((await topic(u, unit)).id);
  const mems = Array.from({ length: 8 }, () => randomUUID());
  await replica(async () => {
    for (const m of mems) {
      if (rnd() < 0.8) {
        await q(`INSERT INTO public.memories (id, user_id, type, content, source, confidence, importance, status)
                 VALUES ($1, $2, 'PERSONAL_FACT', 'synthetic', 'USER_STATED', 0.9, 0.5, 'ACTIVE')`, [m, u]);
      }
      if (rnd() < 0.2) {
        await q("INSERT INTO cognition_private.suppression_marks (user_id, subject_kind, subject_id, reason, command_id) VALUES ($1, 'MEMORY', $2, $3, gen_random_uuid())",
          [u, m, rnd() < 0.5 ? 'OWNER_DELETION' : 'CONSENT_ERASURE']);
      }
    }
    if (!noTopicBar) {
      for (const t of threads) {
        if (rnd() < 0.2) await q("INSERT INTO cognition_private.suppression_marks (user_id, subject_kind, subject_id, reason, command_id) VALUES ($1, 'THREAD', $2, 'OWNER_DELETION', gen_random_uuid())", [u, t]);
      }
    }
    for (const [state, origin] of [['EXPANDED', 'OWNER_DELETION'], ['PENDING', 'OWNER_DELETION'], ['ERASED', 'OWNER_DELETION'], ['EXPANDED', 'CONSENT_ERASURE']]) {
      const run = randomUUID();
      if (origin === 'OWNER_DELETION') {
        await q(`INSERT INTO cognition_private.erasure_runs (id, user_id, origin, subject_kind, subject_id, command_id, state, expanded_at, finished_at)
                 VALUES ($1, $2, 'OWNER_DELETION', 'SESSION', gen_random_uuid(), gen_random_uuid(), $3, CASE WHEN $3 <> 'PENDING' THEN clock_timestamp() END,
                         CASE WHEN $3 = 'ERASED' THEN clock_timestamp() END)`, [run, u, state]);
      } else {
        await q(`INSERT INTO cognition_private.erasure_runs (id, user_id, origin, withdrawn_at, state, expanded_at)
                 VALUES ($1, $2, 'CONSENT_ERASURE', clock_timestamp(), 'EXPANDED', clock_timestamp())`, [run, u]);
      }
      for (const m of mems) {
        const x = rnd();
        const kind = x < 0.1 ? 'MEMORY' : x < 0.25 ? 'MEMORY_KEPT' : null;
        if (kind) await q('INSERT INTO cognition_private.erasure_run_subjects (run_id, user_id, kind, id) VALUES ($1, $2, $3, $4)', [run, u, kind, m]);
      }
      for (const t of threads) {
        const x = rnd();
        // With no topic bar: topics named only by ended or consent-erasure runs' KEPT rows (which bar nothing).
        const kind = noTopicBar ? (x < 0.3 && (state === 'ERASED' || origin === 'CONSENT_ERASURE') ? 'THREAD_KEPT' : null)
          : x < 0.15 ? 'THREAD' : x < 0.4 ? 'THREAD_KEPT' : null;
        if (kind) await q('INSERT INTO cognition_private.erasure_run_subjects (run_id, user_id, kind, id) VALUES ($1, $2, $3, $4)', [run, u, kind, t]);
      }
    }
    const pool = () => [...mems.map((m) => `memory:${m}`), `other:${randomUUID()}`].map((x) => [rnd(), x]).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
    for (let i = 0; i < 16; i += 1) {
      const r = randomUUID();
      const [p, k, j] = [pool(), Math.floor(rnd() * 3), Math.floor(rnd() * 2)];
      await q(`INSERT INTO public.hypotheses (id, user_id, statement, type, domain, scope, origin, status, supporting_evidence_ids, contradicting_evidence_ids)
               VALUES ($1, $2, 'synthetic', 'BEHAVIORAL', 'GENERAL', 'PERSONAL', 'SYSTEM_GENERATED', 'CANDIDATE', $3, $4)`, [r, u, p.slice(0, k), p.slice(k, k + j)]);
      const n = Math.floor(rnd() * 3);
      const picked = new Set(Array.from({ length: n }, () => threads[Math.floor(rnd() * threads.length)]));
      for (const t of picked) {
        await q(`INSERT INTO public.thread_reading_bindings (binding_id, user_id, session_id, thread_id, hypothesis_id, bound_sp, bound_event_sequence, world_version)
                 VALUES (gen_random_uuid(), $1, $2, $3, $4, 1, 1, 1)`, [u, S, t, r]);
      }
    }
  });
  return u;
}

// --------------------------------------------------------------------------------------------------- negative controls
async function verifyControls(scenario) {
  await scenario('N1 NEGATIVE CONTROL: the derived-bar edit reversed - K1\'s Reading is readable during the run; the reference catches it', async () => {
    await installScratch();
    await rewriteBody(RESTING_0263, await pre0263(RESTING_0263));
    const w = await world();
    assert.equal(await del(w.u, 'SESSION', w.s1), 'DELETED');
    assert.deepEqual(await barredEverywhere(w.u, w.RA), NONE, 'N1 read while every topic it rests on is barred (the K1 assertion would fail)');
    let caught = 0;
    for (let seed = 1; seed <= 4; seed += 1) {
      const sets = await compare(await randomWorld(seed, false));
      if (JSON.stringify(sets.live) !== JSON.stringify(sets.ref)) caught += 1;
    }
    assert.ok(caught > 0, `N1 the reference differs from the weakened bar (${caught} of 4 worlds; the E1 assertion would fail)`);
  });
  const reader = (name, fn, check) => scenario(name, async () => {
    await rewriteBody(fn, await pre0263(fn));
    const w = await world();
    assert.equal(await del(w.u, 'SESSION', w.s1), 'DELETED');
    await check(w, await topicReaders(w, w.A, w.RA));
  });
  await reader('N2 NEGATIVE CONTROL: the attention edit reversed - the kept topic is offered to the live call during the run', ATTENTION_0263,
    async (w, r) => assert.equal(r.attention, ALIAS, 'N2 offered by its name (the K1 assertion would fail)'));
  await reader('N3 NEGATIVE CONTROL: the resolver edit reversed - the reply resolves the kept topic during the run', RESOLVE_TOPIC_0263,
    async (w, r) => assert.equal(r.resolved, true, 'N3 resolved (the K1 assertion would fail)'));
  await reader('N4 NEGATIVE CONTROL: the session-map edit reversed - it names the kept topic and shows its Reading during the run', SESSION_MAP_0263,
    async (w, r) => assert.deepEqual([r.map.name.source, r.mapReading.statement], ['USER_ALIAS', 'synthetic fixture reading'], 'N4 named and shown (the K1 assertion would fail)'));
  await reader('N5 NEGATIVE CONTROL: the conversations edit reversed - the kept topic lists its surviving conversation during the run', CONVERSATIONS_0263,
    async (w, r) => assert.deepEqual(r.conversations, [w.s2], 'N5 listed (the K1 assertion would fail)'));
}

runVerifier('0263', async (setStage) => {
  await rt.client.connect();
  await q("SET lock_timeout = '10s'");
  await q("SET statement_timeout = '180s'");
  await owner();
  const report = createScenarioReport('0263', { query: q, restore: () => owner() });
  const only = process.env.VERIFY_0263_ONLY ? new RegExp(process.env.VERIFY_0263_ONLY, 'u') : null;
  const scenario = async (name, body) => {
    if (only && !only.test(name)) return;
    await owner();
    await q('BEGIN');
    try { await report.isolated(name, body); } finally { await q('ROLLBACK').catch(() => undefined); }
  };
  setStage('catalogue');
  if (!only) await verifyCatalogue(report);
  setStage('behaviour');
  await verifyBehaviour(scenario);
  setStage('controls');
  await verifyControls(scenario);
  report.print();
  report.assertAllPassed();
}, () => rt.client.end().catch(() => undefined));
