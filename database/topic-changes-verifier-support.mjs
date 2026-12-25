// A person, their messages, topics and requests to change them, as the 0303 and 0306 verifiers use them.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { continuity, newSession, one, q, replica, server, unifiedPerson } from './unified-verifier-support.mjs';

/** One message of the person's (or ANDEEL's) with its one unit; each a second after the one before. */
let tick = 0;
export async function said(u, s, content, role = 'USER') {
  tick += 1;
  const [t, batch, id] = [randomUUID(), randomUUID(), randomUUID()];
  const sp = Number((await one('SELECT coalesce((SELECT current_sp FROM public.session_semantic_clocks WHERE session_id = $1), 0) AS sp', [s])).sp) + 1;
  await q(`INSERT INTO public.conversation_turns (id, session_id, user_id, role, status, content, processing_path, routing_reason, completed_at, created_at)
           VALUES ($1, $2, $3, $4, 'COMPLETED', $5, 'FAST', 'RUNTIME_ROUTING_V2_FAST_DEFAULT', clock_timestamp(), clock_timestamp() - interval '4 minutes' + make_interval(secs => $6))`, [t, s, u, role, content, tick]);
  await replica(async () => {
    await q(`INSERT INTO public.conversation_unit_commit_batches (id, user_id, session_id, source_turn_id, canonical_fingerprint, source_content_sha256,
               unit_count, evaluator_version, policy_version, segmentation_provider, segmentation_model, segmentation_prompt_version)
             VALUES ($1, $2, $3, $4, sha256($5::bytea), sha256($5::bytea), 1, 'v1', 'v1', 'PROBE', 'probe', 'v1')`, [batch, u, s, t, Buffer.from(t)]);
    await q(`INSERT INTO public.conversation_units (id, user_id, session_id, source_turn_id, commit_batch_id, source_role, speaker_state, source_modality,
               ordinal_within_turn, source_span_start, source_span_end, committed_text, source_content_sha256, session_position)
             VALUES ($1, $2, $3, $4, $5, $6, 'RESOLVED', 'TEXT', 0, 0, $7, $8, sha256(convert_to($8, 'UTF8')), $9)`, [id, u, s, t, batch, role, [...content].length, content, sp]);
    await q('INSERT INTO public.session_semantic_clocks (session_id, user_id, current_sp) VALUES ($1, $2, $3) ON CONFLICT (session_id) DO UPDATE SET current_sp = excluded.current_sp', [s, u, sp]);
  });
  return { id, turn: t, sp, s };
}
export async function topic(u, unit, name) {
  const [id, focus] = [randomUUID(), randomUUID()];
  await replica(async () => {
    await q(`INSERT INTO public.conversation_emerging_focuses (id, user_id, session_id, grounding_handle_id, started_cu_id, started_sp, started_event_sequence)
             VALUES ($1, $2, $3, gen_random_uuid(), $4, $5, 1)`, [focus, u, unit.s, unit.id, unit.sp]);
    await q(`INSERT INTO public.conversation_threads (id, user_id, grounding_emerging_focus_id, established_session_id, established_cu_id, established_sp,
               established_event_sequence, establishment_path) VALUES ($1, $2, $3, $4, $5, $6, 2, 'TE-01')`, [id, u, focus, unit.s, unit.id, unit.sp]);
    await q(`INSERT INTO public.conversation_thread_focus_bindings (emerging_focus_id, binding_id, thread_id, user_id, session_id, bound_cu_id, bound_sp,
               same_sp_event_sequence, binding_kind) VALUES ($1, gen_random_uuid(), $2, $3, $4, $5, $6, 2, 'ESTABLISHMENT')`, [focus, id, u, unit.s, unit.id, unit.sp]);
    await q("INSERT INTO public.conversation_thread_semantic_names (thread_id, user_id, name_text, prompt_version) VALUES ($1, $2, $3, 'probe-v1')", [id, u, name]);
  });
  return id;
}
/** The unit analysed: on the topic (through its strand) or, with none, on no topic. */
export const attributed = async (w, unit, thread) => replica(async () => {
  const focus = thread === null ? null : (await one('SELECT grounding_emerging_focus_id AS f FROM public.conversation_threads WHERE id = $1', [thread])).f;
  await q(`INSERT INTO public.conversation_thread_semantic_unit_results (cu_id, commit_batch_id, user_id, session_id, session_position, outcome, emerging_focus_id, thread_id, candidate_thread_ids, thread_layer_event_sequence)
           SELECT u.id, u.commit_batch_id, u.user_id, u.session_id, u.session_position, $2, $3, $4, '{}', 2 FROM public.conversation_units u WHERE u.id = $1`, [unit.id, thread === null ? 'NO_THREAD_ACTION' : 'ATTEND_EXISTING', focus, thread]);
  await q(`INSERT INTO public.conversation_reference_resolutions (cu_id, reference_index, user_id, session_id, session_position, same_sp_event_sequence, anchor_text, anchor_occurrence, span_start, span_end, state, resolved_handle_id)
           SELECT u.id, 0, u.user_id, u.session_id, u.session_position, 1, left(u.committed_text, 3), 1, 0, 3, 'RESOLVED', gen_random_uuid() FROM public.conversation_units u WHERE u.id = $1`, [unit.id]);
});
export const topicOf = async (unit) => (await one('SELECT thread_id AS t FROM cognition_private.projected_unit_results_v1(NULL, NULL) WHERE cu_id = $1', [unit]))?.t ?? null;
export async function world(names = ['الشغل', 'المكتب', 'السفر']) {
  const u = await unifiedPerson(); const s = await newSession(u); const topics = [];
  for (const name of names) topics.push(await topic(u, await said(u, s, `كلام عن ${name}`), name));
  return { u, s, topics };
}
export const openChange = async (u, s, unit, kind, threadIds, { id = randomUUID(), alias = null } = {}) =>
  ({ id, answer: (await server('SELECT public.server_open_topic_change_v1($1, $2, $3) AS r', [u, JSON.stringify({ id, sessionId: s, sourceCuId: unit.id, kind, threadIds }), alias]))[0].r });
export const act = async (u, body, extra = {}) => {
  const threads = [body.threadId, body.intoThreadId, body.fromThreadId, body.toThreadId].filter(Boolean);
  const basis = Object.fromEntries((await server('SELECT * FROM public.server_read_understanding_heads_v1($1, $2::uuid[])', [u, threads])).map((r) => [r.thread_id, r.head_revision_id]));
  return (await server('SELECT * FROM public.server_record_understanding_act_v1($1, $2)', [u, JSON.stringify({ author: 'PERSON', reasonCode: 'PERSON_NATURAL_CORRECTION', basis, ...body, ...extra })]))[0];
};
export const propose = async (w, unit, id = randomUUID(), body = { kind: 'MERGE', threadId: w.topics[0], intoThreadId: w.topics[1] }, kind = 'SAME_AS') => { const [r] = await server('SELECT * FROM public.server_propose_pending_correction_v1($1, $2)',
  [w.u, JSON.stringify({ pendingId: id, sessionId: w.s, sourceCuId: unit.id, correctionKind: kind, certainty: 'TENTATIVE', act: body })]); assert.equal(r.outcome, 'PROPOSED', r.reason_code); return id; };
export const resolve = async (u, id, resolution, unit) => (await server('SELECT * FROM public.server_resolve_pending_correction_v1($1, $2, $3, $4, NULL)', [u, id, resolution, unit.id]))[0].outcome;
export const changes = async (w) => (await continuity(w.u, w.s)).changes ?? [];
