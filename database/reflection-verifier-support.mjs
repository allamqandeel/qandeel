// Shared by the verifiers of 0299 and 0300 (ISR-01 ARC 2 / Stage 5, Steps 2 and 3): one exchange read and recorded, and Reflect driven as
// its worker drives it. Synthetic data only.
import { randomUUID } from 'node:crypto';
import { one, q, replica, rows, server, turn } from './unified-verifier-support.mjs';

export const EMPTY = { readings: [], moves: [], pendingOpen: [], pendingResolved: [], pendingDropped: [] };
export const ago = (seconds) => new Date(Date.now() - seconds * 1000).toISOString();

/** The reading of a turn, as the establishment records it: its whole text as one unit. */
export async function read(u, s, id) {
  const [batch, unit] = [randomUUID(), randomUUID()];
  const t = await one('SELECT role, content FROM public.conversation_turns WHERE id = $1', [id]);
  await replica(async () => {
    await q(`INSERT INTO public.conversation_unit_commit_batches (id, user_id, session_id, source_turn_id, canonical_fingerprint, source_content_sha256,
               unit_count, evaluator_version, policy_version, segmentation_provider, segmentation_model, segmentation_prompt_version)
             VALUES ($1, $2, $3, $4, sha256($5::bytea), sha256($5::bytea), 1, 'v1', 'v1', 'PROBE', 'probe', 'v1')`, [batch, u, s, id, Buffer.from(id)]);
    await q(`INSERT INTO public.conversation_units (id, user_id, session_id, source_turn_id, commit_batch_id, source_role, speaker_state, source_modality,
               ordinal_within_turn, source_span_start, source_span_end, committed_text, source_content_sha256, session_position)
             VALUES ($1, $2, $3, $4, $5, $6, 'RESOLVED', 'TEXT', 0, 0, char_length($7), $7, sha256(convert_to($7, 'UTF8')),
               (SELECT coalesce(max(session_position), 0) + 1 FROM public.conversation_units WHERE session_id = $3))`, [unit, u, s, id, batch, t.role, t.content]);
  });
}
export const record = async (u, s, t) => { await q(`INSERT INTO public.post_response_intelligence_executions (id, event_id, user_id, session_id, source_turn_id, event_version, processing_path,
    safety_disposition, state, current_stage, attempt_count) VALUES (gen_random_uuid(), gen_random_uuid(), $1, $2, $3, '2.0', 'FAST', 'ALLOW', 'RUNNING', 'VERIFIER_UNIFIED', 1)`, [u, s, t]);
  await q("UPDATE public.post_response_intelligence_executions SET state = 'COMPLETED', outcome_code = 'COMPLETED', terminal_at = clock_timestamp() WHERE source_turn_id = $1", [t]); };
/** One exchange, read and recorded, `seconds` ago. */
export async function said(u, s, content, seconds = 600, { unread = false, reply = 'رد اصطناعي' } = {}) {
  await q("UPDATE cognition_private.unified_people SET since = clock_timestamp() - interval '2 hours' WHERE user_id = $1", [u]);
  const user = await turn(u, s, { content, at: ago(seconds) });
  const answer = await turn(u, s, { role: 'ASSISTANT', content: reply, source: user, at: ago(seconds - 1) });
  if (!unread) { await read(u, s, user); await read(u, s, answer); await record(u, s, user); }
  return user;
}
/** Only this person is reflected on (the scenarios share one database). */
export const only = async (...people) => { await q("UPDATE cognition_private.unified_people SET since = 'infinity' WHERE NOT user_id = ANY ($1)", [people]); };
export const claim = async ({ quiet = 300_000, lease = 30_000, budget = 12_000, text = 6_000, onCall = 1_100, topics = false } = {}) => {
  for (;;) {
    const c = (await server('SELECT public.server_claim_reflection_v1($1, $2, $3, $4, $5) AS c', [quiet, lease, budget, text, onCall]))[0].c;
    if (c?.kind !== 'TOPICS' || topics) return c;
    await server('SELECT public.server_reflection_topics_done_v1($1, $2, NULL, 0)', [c.reflectionId, c.attempt]);
  }
};
export const material = async (c, terms = []) => (await server('SELECT public.server_reflection_material_v1($1, $2, $3::text[], 6000) AS m', [c.reflectionId, c.attempt, terms]))[0].m;
/** One learned turn, field by field as the API sends it (post-response-intelligence.repository.ts captureCommandPayload). */
export const command = (list, { correct = [], sources = [] } = {}) => ({
  p_memory_ids: list.map((m) => m.id), p_types: list.map(() => 'PERSONAL_FACT'), p_contents: list.map((m) => m.content), p_importances: list.map(() => 0.6), p_expires_at: list.map(() => null),
  p_slots: list.map(() => null), p_temporals: list.map(() => 'CURRENT'), p_subjects: list.map(() => 'SELF'), p_person_names: list.map(() => null), p_person_relations: list.map(() => null),
  p_index_memory_ids: [], p_index_slots: [], p_index_temporals: [], p_term_memory_ids: list.map((m) => m.id), p_terms: list.map(() => 'اصطناعي'), p_reaffirmed_memory_ids: [], p_ended_memory_ids: [], p_forget_memory_ids: [],
  p_correct_memory_ids: correct.map((k) => k.old), p_correct_new_ids: correct.map((k) => k.id), p_correct_types: correct.map(() => 'PERSONAL_FACT'), p_correct_contents: correct.map((k) => k.content),
  p_correct_importances: correct.map(() => 0.6), p_correct_slots: correct.map(() => null), p_correct_temporals: correct.map(() => 'CURRENT'), p_correct_person_names: correct.map(() => null), p_correct_person_relations: correct.map(() => null),
  p_confirmed_memory_ids: [], p_lineage: { sources, supersedes: [] } });
export const complete = async (c, { learned = [], formation = EMPTY, contexts = [], note = null, topics = null } = {}) =>
  (await server('SELECT public.server_complete_reflection_v1($1, $2, $3::jsonb, $4::jsonb, $5::jsonb, $6::jsonb, $7::jsonb) AS r',
    [c.reflectionId, c.attempt, JSON.stringify(learned), JSON.stringify(formation), JSON.stringify(contexts), note === null ? null : JSON.stringify(note), topics === null ? null : JSON.stringify(topics)]))[0].r;
export const context = (name, add, more = {}) => ({ id: randomUUID(), created: true, name, description: `وصف ${name}`, closed: false, add, remove: [], joins: [], ...more });
export const memory = (id) => ({ kind: 'MEMORY', id });
export const contextsOf = (u) => rows('SELECT * FROM cognition_private.living_contexts_v1($1)', [u]);
export const noteOf = async (u) => (await rows('SELECT sentence FROM cognition_private.opening_note_v1($1)', [u])).map((r) => r.sentence);
