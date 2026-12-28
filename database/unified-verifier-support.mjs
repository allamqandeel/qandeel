// Shared fixtures of the unified-intelligence verifiers (ISR-01 ARC 2 / Stage 5, Steps 2 and 3): synthetic people, turns and the product's
// own commands as the API calls them (service_role), exactly as verify-migration-0293 makes them. No provider, no real text.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import process from 'node:process';
import pg from 'pg';
import { asBefore0304 } from './one-path-verifier-support.mjs';

export const a = new pg.Client({ connectionString: process.env.DATABASE_URL });
export const q = (sql, v = []) => a.query(sql, v);
export const rows = async (sql, v = []) => (await a.query(sql, v)).rows;
export const one = async (sql, v = []) => (await rows(sql, v))[0];
export const count = async (sql, v = []) => Number((await one(`SELECT (${sql}) AS n`, v)).n);
const TEXT_VERSION = 'COGNITIVE_ANALYSIS_V9297';
const committedUsers = [];
let textInstalled = false;
let serial = 0;

export async function server(sql, v = []) {
  await q('SET ROLE service_role');
  try { return (await q(sql, v)).rows; } finally { await q('RESET ROLE').catch(() => undefined); }
}
let inControl = false;
export async function replica(work) {
  // Inside a control the transaction is the control's: its own COMMIT here would keep whatever the control then changes (found on 0313 N2).
  if (inControl) {
    await q("SET LOCAL session_replication_role = 'replica'");
    await work(); await q("SET LOCAL session_replication_role = 'origin'"); return;
  }
  await q('BEGIN');
  await q("SET LOCAL session_replication_role = 'replica'");
  try { await work(); await q('COMMIT'); } catch (e) { await q('ROLLBACK'); throw e; }
}
export async function control(work) {
  await q('BEGIN'); inControl = true;
  try {
    const { at } = await one('SELECT transaction_timestamp()::text AS at');
    const out = await work();
    assert.equal((await one('SELECT transaction_timestamp()::text AS at')).at, at, 'a control stays in its own transaction, so that nothing of it is left');
    return out;
  } finally { inControl = false; await q('ROLLBACK').catch(() => undefined); await q('RESET ROLE').catch(() => undefined); }
}
export const section = (report, name, body) => report.section(name, async () => {
  try { await body(); } catch (e) { if (process.env.VERIFY_DEBUG) console.error(name, e); throw e; }
});
/** Someone who agreed before 0304: no responsibility is active and nothing is learned until a scenario says so. */
export async function person() { const u = await unifiedPerson(); await asBefore0304(q, u); return u; }
/** Someone who agreed: since 0304 that is the whole of it. */
export async function unifiedPerson() {
  if (!textInstalled) {
    await q("SELECT * FROM cognition_private.install_consent_text_v1($1, 'نص موافقة اصطناعي للاختبار', 'synthetic test consent text')", [TEXT_VERSION]);
    textInstalled = true;
  }
  const id = randomUUID();
  await q('INSERT INTO auth.users(id) VALUES ($1)', [id]);
  committedUsers.push(id);
  assert.equal((await server('SELECT outcome FROM public.server_grant_cognitive_consent_v1($1, $2, $3)', [id, randomUUID(), TEXT_VERSION]))[0].outcome, 'GRANTED');
  return id;
}
export const withdraw = async (u) => assert.equal((await server('SELECT outcome FROM public.server_withdraw_cognitive_consent_v1($1, $2)', [u, randomUUID()]))[0].outcome, 'WITHDRAWN');
export async function newSession(u) {
  const id = randomUUID();
  await q("INSERT INTO public.conversation_sessions (id, user_id, status, channel) VALUES ($1, $2, 'ACTIVE', 'TEXT')", [id, u]);
  return id;
}
export async function turn(u, s, { role = 'USER', content = 'كلام اصطناعي', source = null, status = 'COMPLETED', at = null } = {}) {
  const id = randomUUID();
  await q(`INSERT INTO public.conversation_turns (id, session_id, user_id, role, status, content, processing_path, routing_reason, source_turn_id, completed_at, created_at)
           VALUES ($1, $2, $3, $4, $5, $6, 'FAST', 'RUNTIME_ROUTING_V2_FAST_DEFAULT', $7, coalesce($8::timestamptz, clock_timestamp()), coalesce($8::timestamptz, clock_timestamp()))`,
  [id, s, u, role, status, content, source, at]);
  return id;
}
export async function exchange(u, s, content = 'كلام اصطناعي', at = null) {
  const user = await turn(u, s, { content, at });
  await turn(u, s, { role: 'ASSISTANT', content: 'رد اصطناعي', source: user, at });
  return user;
}
const CAST = ['uuid[]', 'text[]', 'text[]', 'double precision[]', 'timestamptz[]', 'text[]', 'text[]', 'text[]', 'text[]', 'text[]', 'uuid[]', 'text[]', 'text[]',
  'uuid[]', 'text[]', 'uuid[]', 'uuid[]', 'uuid[]', 'uuid[]', 'uuid[]', 'text[]', 'text[]', 'double precision[]', 'text[]', 'text[]', 'text[]', 'text[]', 'uuid[]'];
const V7 = `SELECT public.complete_post_response_personal_capture_v7($1, ${CAST.map((t, i) => `$${i + 2}::${t}`).join(', ')}, $30::jsonb, $31::integer) AS answer`;
export const fact = () => { serial += 1; return { id: randomUUID(), content: `حقيقة اصطناعية رقم ${serial} (${randomUUID().slice(0, 8)}) للاختبار.` }; };
/** The product's capture of one completed turn: new Memories, and corrections ({old, id, content}). */
export async function capture(u, s, source, list, corrections = []) {
  const x = randomUUID();
  await q(`INSERT INTO public.post_response_intelligence_executions (id, event_id, user_id, session_id, source_turn_id, event_version, processing_path,
             safety_disposition, state, current_stage, attempt_count) VALUES ($1, $2, $3, $4, $5, '2.0', 'FAST', 'ALLOW', 'RUNNING', 'VERIFIER_UNIFIED', 1)`, [x, randomUUID(), u, s, source]);
  await q('INSERT INTO public.post_response_intelligence_fenced_executions (execution_id) VALUES ($1)', [x]);
  for (const key of ['MEMORY_WRITE', 'UNDERSTANDING_CAPTURE_PROVIDER']) {
    assert.equal((await server('SELECT public.claim_post_response_intelligence_effect_v2($1, $2, 1) AS ok', [x, key]))[0].ok, true, `the fenced ${key} claim`);
  }
  const none = list.map(() => null);
  const c = corrections;
  assert.equal((await server(V7, [x, list.map((m) => m.id), list.map(() => 'PERSONAL_FACT'), list.map((m) => m.content), list.map(() => 0.6), none, none, list.map(() => 'CURRENT'),
    list.map(() => 'SELF'), none, none, [], [], [], [], [], [], [], [], c.map((k) => k.old), c.map((k) => k.id), c.map(() => 'PERSONAL_FACT'), c.map((k) => k.content),
    c.map(() => 0.6), c.map(() => null), c.map(() => 'CURRENT'), c.map(() => null), c.map(() => null), [], JSON.stringify({ sources: [], supersedes: [] }), 1]))[0].answer, 'COMPLETED', 'the capture');
}
const V8 = V7.replace('capture_v7', 'capture_v8');
/** A background execution of an exchange, its capture claimed: what is read now, then what is landed (v8) with that reading's epoch. */
export async function reading(u, s, source) {
  const x = randomUUID();
  await q(`INSERT INTO public.post_response_intelligence_executions (id, event_id, user_id, session_id, source_turn_id, event_version, processing_path,
             safety_disposition, state, current_stage, attempt_count) VALUES ($1, $2, $3, $4, $5, '2.0', 'FAST', 'ALLOW', 'RUNNING', 'VERIFIER_UNIFIED', 1)`, [x, randomUUID(), u, s, source]);
  await q('INSERT INTO public.post_response_intelligence_fenced_executions (execution_id) VALUES ($1)', [x]);
  for (const key of ['MEMORY_WRITE', 'UNDERSTANDING_CAPTURE_PROVIDER']) await server('SELECT public.claim_post_response_intelligence_effect_v2($1, $2, 1)', [x, key]);
  const read = async () => ({
    epoch: Number((await server('SELECT read_epoch AS e FROM public.background_turn_commands_v1($1)', [source]))[0].e),
    known: (await server("SELECT memory_id AS id, content FROM public.background_known_memories_v4($1, '{}'::uuid[], '{}'::text[], 6000)", [source])),
  });
  const land = async (epoch, list, { forget = [], correct = [], cite = [], left = null } = {}) => {
    const none = list.map(() => null);
    return (await server(V8, [x, list.map((m) => m.id), list.map(() => 'PERSONAL_FACT'), list.map((m) => m.content), list.map(() => 0.6), none, none, list.map(() => 'CURRENT'),
      list.map(() => 'SELF'), none, none, [], [], [], [], [], [], [], forget, correct.map((k) => k.old), correct.map((k) => k.id), correct.map(() => 'PERSONAL_FACT'), correct.map((k) => k.content),
      correct.map(() => 0.6), correct.map(() => null), correct.map(() => 'CURRENT'), correct.map(() => null), correct.map(() => null), [],
      JSON.stringify({ sources: cite.map((id) => ({ memoryId: list[0].id, turnIds: [], memoryIds: [id] })), supersedes: [], readEpoch: epoch, ...(left ? { forgetLeft: left } : {}) }), 1]))[0].answer;
  };
  const end = async () => server("SELECT public.finish_post_response_intelligence_execution_v2($1, 'COMPLETED', 'COMPLETED', 'VERIFIER_UNIFIED', 1)", [x]);
  return { x, read, land, end };
}
/** The one unit the establishment makes of an exchange (0249's fixture): what an erasure marks. */
async function unitOf(u, s, turnId, position) {
  const [batch, unit] = [randomUUID(), randomUUID()];
  await replica(async () => {
    await q(`INSERT INTO public.conversation_unit_commit_batches (id, user_id, session_id, source_turn_id, canonical_fingerprint, source_content_sha256,
               unit_count, evaluator_version, policy_version, segmentation_provider, segmentation_model, segmentation_prompt_version)
             VALUES ($1, $2, $3, $4, sha256($5::bytea), sha256($5::bytea), 1, 'v1', 'v1', 'PROBE', 'probe', 'v1')`, [batch, u, s, turnId, Buffer.from(turnId)]);
    await q(`INSERT INTO public.conversation_units (id, user_id, session_id, source_turn_id, commit_batch_id, source_role, speaker_state, source_modality,
               ordinal_within_turn, source_span_start, source_span_end, committed_text, source_content_sha256, session_position)
             VALUES ($1, $2, $3, $4, $5, 'USER', 'RESOLVED', 'TEXT', 0, 0, 1, 'x', sha256(convert_to('x', 'UTF8')), $6)`, [unit, u, s, turnId, batch, position]);
  });
}
/** What a reply is given when the conversation asks for these Memories by identity. */
export const replyKnowledge = async (u, held) => JSON.stringify((await server("SELECT public.server_personal_reply_knowledge_v1($1, true, '{}', NULL, NULL, NULL, $2::uuid[], '{}', '{}', '{}', NULL) AS k", [u, held]))[0].k);
export const continuity = async (u, s, zone = 'UTC') => (await server('SELECT public.server_reply_continuity_v1($1, $2, $3) AS k', [u, s, zone]))[0].k;
export const open = async (u, t, kind, words, ids, wording = null) =>
  (await server('SELECT public.server_open_memory_confirmation_v1($1, $2, $3, $4, $5::uuid[], $6) AS r', [u, t, kind, words, ids, wording]))[0].r;
export const commandOf = (t) => one('SELECT id, outcome, candidate_memory_ids AS candidates FROM public.memory_control_commands WHERE source_turn_id = $1', [t]);
export const statusOf = async (m) => (await one('SELECT status FROM public.memories WHERE id = $1', [m])).status;
/** The existing executor, exactly as the API calls it. */
export const finalize = (u, s, t, { kind = 'FORGET', outcome, target = null, answers = null, made = null }) => server(
  'SELECT * FROM public.server_finalize_memory_control_turn_v2($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23)',
  [s, u, t, randomUUID(), kind, outcome, target, made?.id ?? null, made ? 'PERSONAL_FACT' : null, made?.content ?? null, made ? 0.98 : null, made ? 0.6 : null, null, [], answers,
    null, null, `reply:${outcome}`, 'reply:TARGET_CHANGED', made ? 'reply:EXISTING' : null, randomUUID(), null, null]);
export async function call(u, s) {
  const id = randomUUID();
  await q(`INSERT INTO voice_private.calls (id, user_id, session_id, client_instance_id, state, connection_epoch, connect_deadline, seat_lease_until)
           VALUES ($1, $2, $3, $4, 'CONNECTING', 1, clock_timestamp() + interval '10 minutes', clock_timestamp() + interval '10 minutes')`, [id, u, s, randomUUID()]);
  return id;
}
export async function half(u, s, c, index, content, band) {
  const id = await turn(u, s, { content, status: 'GENERATING' });
  await q(`INSERT INTO public.conversation_call_turns (turn_id, user_id, session_id, call_id, call_turn_index, turn_role, turn_channel)
           VALUES ($1, $2, $3, $4, $5, 'USER', 'SPEECH')`, [id, u, s, c, index]);
  await replica(() => q(`INSERT INTO public.conversation_turn_voice_sources (turn_id, user_id, session_id, source_role, source_modality, transcript_origin, asr_confidence_band, recording_id, anchor_start_ms, anchor_end_ms)
           VALUES ($1, $2, $3, 'USER', 'LIVE_CALL_SPEECH', 'MACHINE_ASR', $4, $5, 0, 10)`, [id, u, s, band, randomUUID()]));
  return id;
}
async function removeFixtures(u) {
  await replica(async () => {
    await q('DELETE FROM public.conversation_turn_voice_sources WHERE user_id = $1', [u]);
    await q('DELETE FROM public.conversation_call_turns WHERE user_id = $1', [u]);
    await q('DELETE FROM voice_private.calls WHERE user_id = $1', [u]);
  });
}
export async function erase() {
  for (const u of committedUsers.splice(0)) {
    await removeFixtures(u);
    const del = await one(`INSERT INTO personal_data_private.account_deletions (user_id, command_id, status, requested_at, final_at)
        VALUES ($1, gen_random_uuid(), 'SCHEDULED', clock_timestamp() - interval '8 days', clock_timestamp() - interval '1 day') RETURNING id`, [u]);
    assert.equal((await server('SELECT public.server_erase_account_v1($1) AS outcome', [del.id]))[0].outcome, 'ERASED', 'the account is erased');
    assert.equal(await count(`SELECT (SELECT count(*) FROM cognition_private.unified_people WHERE user_id = $1) + (SELECT count(*) FROM cognition_private.learned_turns WHERE user_id = $1)
      + (SELECT count(*) FROM cognition_private.read_starts WHERE user_id = $1) + (SELECT count(*) FROM cognition_private.forget_scopes WHERE user_id = $1)
      + (SELECT count(*) FROM cognition_private.withheld_words WHERE user_id = $1) + (SELECT count(*) FROM public.memories WHERE user_id = $1)`, [u]), 0, 'nothing of the person remains');
    await replica(async () => {
      await q('DELETE FROM personal_data_private.account_deletions WHERE user_id = $1', [u]);
      await q('DELETE FROM auth.users WHERE id = $1', [u]);
    });
  }
  if (textInstalled) {
    await replica(() => q('DELETE FROM cognition_private.consent_texts WHERE version = $1', [TEXT_VERSION]));
    textInstalled = false;
  }
}

const UNIFIED_RESPONSIBILITIES = ['INTERPRETATION', 'RECONCILIATION', 'CONSOLIDATION', 'STEWARDSHIP', 'READING_FORMATION', 'PICTURE', 'RETRIEVAL'];
export async function activate(u) {
  for (const responsibility of UNIFIED_RESPONSIBILITIES) {
    assert.equal((await one("SELECT outcome FROM cognition_private.operator_set_activation_mode_v1($1, $2, 'ACTIVE', 'VERIFY_UNIFIED')", [u, responsibility])).outcome, 'CHANGED');
  }
}
