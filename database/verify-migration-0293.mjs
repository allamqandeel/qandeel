// Real-PostgreSQL verifier for migration 0293 (INTEL-SEMANTIC-REVIEW-01, ARC 2 / Stage 5): the shared history and committed
// Memory outcomes a reply is told, the Memory request a reply asks the person to confirm, the existing executor on a live
// call, and the call's page. Synthetic data only: no provider is called and no text of any real conversation exists here.
// Memories are made, forgotten and corrected by the product's own commands as the API calls them (service_role).
//
// SUPERUSER SHORTCUTS: turns, a call and its half, and a voice source with no recording behind it are inserted as fixtures
// (0233 / 0249's own); a call's half is closed as the call authority would.
//
//   C0  catalogue: the wording table default-deny, its three cascading foreign keys, erasure coverage; the three functions
//       definer, postgres, pinned, service_role only; the internals executable by no application role
//   H1  the shared history: days in the person's zone (an unknown zone is UTC), this conversation never "last talked";
//       another person's conversation is refused; no conversation, no number
//   O1  outcomes: what THIS conversation's capture kept or corrected since ANDEEL's previous reply, named; what another
//       conversation wrote, or what came before that reply, is not; a forgotten statement is never named; consent withdrawn,
//       nothing is told
//   P1  opening: changes no Memory; words the person did not say are UNGROUNDED; an unfinished exchange is not ready; once a
//       turn; another person's or a forgotten Memory is refused; nothing found is told as NOT_DONE; LOW hearing opens nothing
//   P2  the answer: a later yes deletes through the existing executor and is told as FORGOTTEN; a declined question changes
//       nothing; an answer that is not the very next turn's is refused
//   P3  a correction holds its wording until answered, once; another command, a deletion and a withdrawal each erase it
//   L1  a live call: the command commits, the half stays the call's to close, and the reply comes back to be spoken; a spoken
//       forget is refused in the turn that says it, and a MEDIUM answer is refused
//   M1  a message that asks to forget and says more, through the product's own commands: forgotten without new knowledge; with it;
//       with a correction; the forgotten words said again; an unclear or foreign request; a spoken one confirmed by voice; and
//       what is formed and retrieved afterwards. What a forgotten Memory was formed from is named by digest, before its erasure
//       and after it
//   W1  the call's page: 200 rows a kind
//   N1  NEGATIVE CONTROL: an opener without the grounding opens a question on words nobody said (P1 fails)
//   E1  the account erasure leaves no wording, command or Memory of the people
import './before-one-path.mjs'; // 0304 (declared): a person as they stood before the one path began with the agreement
import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import process from 'node:process';
import pg from 'pg';
import { createScenarioReport } from './verifier-scenarios.mjs';
import { runVerifier } from './public-runtime-verifier-support.mjs';

const a = new pg.Client({ connectionString: process.env.DATABASE_URL });
const q = (sql, v = []) => a.query(sql, v);
const rows = async (sql, v = []) => (await a.query(sql, v)).rows;
const one = async (sql, v = []) => (await rows(sql, v))[0];
const count = async (sql, v = []) => Number((await one(`SELECT (${sql}) AS n`, v)).n);
const TEXT_VERSION = 'COGNITIVE_ANALYSIS_V9293';
const WORDINGS = 'cognition_private.memory_correction_wordings';
const committedUsers = [];
let textInstalled = false;
let serial = 0;

// ------------------------------------------------------------------------------------------------------------- helpers
async function server(sql, v = []) {
  await q('SET ROLE service_role');
  try { return (await q(sql, v)).rows; } finally { await q('RESET ROLE').catch(() => undefined); }
}
async function replica(work) {
  await q('BEGIN');
  await q("SET LOCAL session_replication_role = 'replica'");
  try { await work(); await q('COMMIT'); } catch (e) { await q('ROLLBACK'); throw e; }
}
async function control(work) {
  await q('BEGIN');
  try { return await work(); } finally { await q('ROLLBACK').catch(() => undefined); await q('RESET ROLE').catch(() => undefined); }
}
const section = (report, name, body) => report.section(name, async () => {
  try { await body(); } catch (e) { if (process.env.VERIFY_DEBUG) console.error(name, e); throw e; }
});
async function person() {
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
const withdraw = async (u) => assert.equal((await server('SELECT outcome FROM public.server_withdraw_cognitive_consent_v1($1, $2)', [u, randomUUID()]))[0].outcome, 'WITHDRAWN');
async function newSession(u) {
  const id = randomUUID();
  await q("INSERT INTO public.conversation_sessions (id, user_id, status, channel) VALUES ($1, $2, 'ACTIVE', 'TEXT')", [id, u]);
  return id;
}
async function turn(u, s, { role = 'USER', content = 'كلام اصطناعي', source = null, status = 'COMPLETED', at = null } = {}) {
  const id = randomUUID();
  await q(`INSERT INTO public.conversation_turns (id, session_id, user_id, role, status, content, processing_path, routing_reason, source_turn_id, completed_at, created_at)
           VALUES ($1, $2, $3, $4, $5, $6, 'FAST', 'RUNTIME_ROUTING_V2_FAST_DEFAULT', $7, coalesce($8::timestamptz, clock_timestamp()), coalesce($8::timestamptz, clock_timestamp()))`,
  [id, s, u, role, status, content, source, at]);
  return id;
}
async function exchange(u, s, content = 'كلام اصطناعي', at = null) {
  const user = await turn(u, s, { content, at });
  await turn(u, s, { role: 'ASSISTANT', content: 'رد اصطناعي', source: user, at });
  return user;
}
const CAST = ['uuid[]', 'text[]', 'text[]', 'double precision[]', 'timestamptz[]', 'text[]', 'text[]', 'text[]', 'text[]', 'text[]', 'uuid[]', 'text[]', 'text[]',
  'uuid[]', 'text[]', 'uuid[]', 'uuid[]', 'uuid[]', 'uuid[]', 'uuid[]', 'text[]', 'text[]', 'double precision[]', 'text[]', 'text[]', 'text[]', 'text[]', 'uuid[]'];
const V7 = `SELECT public.complete_post_response_personal_capture_v7($1, ${CAST.map((t, i) => `$${i + 2}::${t}`).join(', ')}, $30::jsonb, $31::integer) AS answer`;
const fact = () => { serial += 1; return { id: randomUUID(), content: `حقيقة اصطناعية رقم ${serial} (${randomUUID().slice(0, 8)}) للاختبار.` }; };
/** The product's capture of one completed turn: new Memories, and corrections ({old, id, content}). */
async function capture(u, s, source, list, corrections = []) {
  const x = randomUUID();
  await q(`INSERT INTO public.post_response_intelligence_executions (id, event_id, user_id, session_id, source_turn_id, event_version, processing_path,
             safety_disposition, state, current_stage, attempt_count) VALUES ($1, $2, $3, $4, $5, '2.0', 'FAST', 'ALLOW', 'RUNNING', 'VERIFIER_0293', 1)`, [x, randomUUID(), u, s, source]);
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
async function reading(u, s, source) {
  const x = randomUUID();
  await q(`INSERT INTO public.post_response_intelligence_executions (id, event_id, user_id, session_id, source_turn_id, event_version, processing_path,
             safety_disposition, state, current_stage, attempt_count) VALUES ($1, $2, $3, $4, $5, '2.0', 'FAST', 'ALLOW', 'RUNNING', 'VERIFIER_0293', 1)`, [x, randomUUID(), u, s, source]);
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
  const end = async () => server("SELECT public.finish_post_response_intelligence_execution_v2($1, 'COMPLETED', 'COMPLETED', 'VERIFIER_0293', 1)", [x]);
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
const digest = (text) => createHash('sha256').update(text, 'utf8').digest('hex');
/** What a reply is given when the conversation asks for these Memories by identity. */
const replyKnowledge = async (u, held) => JSON.stringify((await server("SELECT public.server_personal_reply_knowledge_v1($1, true, '{}', NULL, NULL, NULL, $2::uuid[], '{}', '{}', '{}', NULL) AS k", [u, held]))[0].k);
const continuity = async (u, s, zone = 'UTC') => (await server('SELECT public.server_reply_continuity_v1($1, $2, $3) AS k', [u, s, zone]))[0].k;
const open = async (u, t, kind, words, ids, wording = null) =>
  (await server('SELECT public.server_open_memory_confirmation_v1($1, $2, $3, $4, $5::uuid[], $6) AS r', [u, t, kind, words, ids, wording]))[0].r;
const commandOf = (t) => one('SELECT id, outcome, candidate_memory_ids AS candidates FROM public.memory_control_commands WHERE source_turn_id = $1', [t]);
const wordingOf = async (u, c) => (await server('SELECT public.server_memory_correction_wording_v1($1, $2) AS w', [u, c]))[0].w;
const statusOf = async (m) => (await one('SELECT status FROM public.memories WHERE id = $1', [m])).status;
/** The existing executor, exactly as the API calls it. */
const finalize = (u, s, t, { kind = 'FORGET', outcome, target = null, answers = null, made = null }) => server(
  'SELECT * FROM public.server_finalize_memory_control_turn_v2($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23)',
  [s, u, t, randomUUID(), kind, outcome, target, made?.id ?? null, made ? 'PERSONAL_FACT' : null, made?.content ?? null, made ? 0.98 : null, made ? 0.6 : null, null, [], answers,
    null, null, `reply:${outcome}`, 'reply:TARGET_CHANGED', made ? 'reply:EXISTING' : null, randomUUID(), null, null]);
async function call(u, s) {
  const id = randomUUID();
  await q(`INSERT INTO voice_private.calls (id, user_id, session_id, client_instance_id, state, connection_epoch, connect_deadline, seat_lease_until)
           VALUES ($1, $2, $3, $4, 'CONNECTING', 1, clock_timestamp() + interval '10 minutes', clock_timestamp() + interval '10 minutes')`, [id, u, s, randomUUID()]);
  return id;
}
async function half(u, s, c, index, content, band) {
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
async function erase() {
  for (const u of committedUsers.splice(0)) {
    await removeFixtures(u);
    const del = await one(`INSERT INTO personal_data_private.account_deletions (user_id, command_id, status, requested_at, final_at)
        VALUES ($1, gen_random_uuid(), 'SCHEDULED', clock_timestamp() - interval '8 days', clock_timestamp() - interval '1 day') RETURNING id`, [u]);
    assert.equal((await server('SELECT public.server_erase_account_v1($1) AS outcome', [del.id]))[0].outcome, 'ERASED', 'the account is erased');
    assert.deepEqual(await one(`SELECT (SELECT count(*) FROM ${WORDINGS} WHERE user_id = $1)::int AS wordings,
      (SELECT count(*) FROM public.memory_control_commands WHERE user_id = $1)::int AS commands, (SELECT count(*) FROM public.memories WHERE user_id = $1)::int AS memories,
      (SELECT count(*) FROM cognition_private.asked_deletions WHERE user_id = $1)::int AS asked,
      (SELECT count(*) FROM cognition_private.forgets_left WHERE user_id = $1)::int AS left_over`, [u]),
    { wordings: 0, commands: 0, memories: 0, asked: 0, left_over: 0 }, 'nothing of the person remains');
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

// ----------------------------------------------------------------------------------------------------------- scenarios
async function catalogue(report) {
  await section(report, 'C0 catalogue', async () => {
    assert.deepEqual(await one(`SELECT c.relrowsecurity AS rls, pg_get_userbyid(c.relowner) AS o, (SELECT count(*) FROM pg_policy p WHERE p.polrelid = c.oid)::int AS policies
      FROM pg_class c WHERE c.oid = '${WORDINGS}'::regclass`), { rls: true, o: 'postgres', policies: 0 });
    for (const role of ['anon', 'authenticated', 'service_role']) {
      assert.equal((await one(`SELECT has_table_privilege($1, '${WORDINGS}', 'SELECT,INSERT,UPDATE,DELETE') AS x`, [role])).x, false, `${role} holds no privilege on the wordings`);
    }
    assert.deepEqual(await rows(`SELECT confrelid::regclass::text AS r, confdeltype AS d FROM pg_constraint WHERE conrelid = '${WORDINGS}'::regclass AND contype = 'f' ORDER BY 1`),
      [{ r: 'conversation_sessions', d: 'c' }, { r: 'memory_control_commands', d: 'c' }, { r: 'users', d: 'c' }]);
    assert.deepEqual(await rows('SELECT coverage FROM account_erasure_private.coverage_registry WHERE relation = $1', [WORDINGS]), [{ coverage: 'ACCOUNT_CASCADE' }]);
    const names = ['background_turn_memory_supply_v1', 'record_turn_memory_supply_v1', 'server_memory_correction_wording_v1', 'server_open_memory_confirmation_v1', 'server_reply_continuity_v1'];
    assert.deepEqual((await rows(`SELECT p.proname AS f, p.prosecdef AS d, pg_get_userbyid(p.proowner) AS o, p.proconfig AS cfg, has_function_privilege('service_role', p.oid, 'EXECUTE') AS s,
      has_function_privilege('authenticated', p.oid, 'EXECUTE') AS au, has_function_privilege('anon', p.oid, 'EXECUTE') AS an
      FROM pg_proc p WHERE p.pronamespace = 'public'::regnamespace AND p.proname = ANY ($1::text[]) ORDER BY 1`, [names])).map((f) => [f.f, f.d, f.o, f.cfg, f.s, f.au, f.an]),
    names.map((f) => [f, true, 'postgres', ['search_path=""'], true, false, false]));
    assert.equal(await count(`SELECT count(*) FROM pg_roles r CROSS JOIN pg_proc p WHERE r.rolname IN ('anon', 'authenticated', 'service_role')
      AND p.pronamespace = 'cognition_private'::regnamespace AND has_function_privilege(r.rolname, p.oid, 'EXECUTE')`), 0, 'no application role executes an internal');
  });
}

async function history(report) {
  await section(report, 'H1 the shared history is counted facts, in the person\'s own days', async () => {
    const u = await person();
    const [old, now] = [await newSession(u), await newSession(u)];
    assert.deepEqual(await continuity(u, now), { outcomes: [], forgottenFrom: [] }, 'a first conversation has no history');
    await exchange(u, old, 'قديم', '2026-05-10T22:30:00Z');
    await exchange(u, now);
    const k = await continuity(u, now, 'Africa/Cairo');
    assert.deepEqual([k.knownSince, k.lastTalkedOn, k.conversations], ['2026-05-11', '2026-05-11', 2], 'the day it was where the person is');
    assert.equal((await continuity(u, now, 'Nowhere/Unknown')).lastTalkedOn, '2026-05-10', 'an unknown zone is UTC');
    const stranger = await person();
    await assert.rejects(continuity(stranger, now), (e) => e.code === '22023', 'another person\'s conversation');
  });
}

async function outcomes(report) {
  await section(report, 'O1 what was really committed since the previous reply, and nothing forgotten is named', async () => {
    const u = await person();
    const [s, other] = [await newSession(u), await newSession(u)];
    const [before, kept, elsewhere] = [fact(), fact(), fact()];
    const t0 = await exchange(u, s);
    await capture(u, s, t0, [before]);
    const t1 = await exchange(u, s);
    assert.deepEqual((await continuity(u, s)).outcomes, [], 'what came before the previous reply was already told');
    await capture(u, s, t1, [kept]);
    await capture(u, other, await exchange(u, other), [elsewhere]);
    assert.deepEqual((await continuity(u, s)).outcomes, [{ outcome: 'KEPT', what: kept.content }], 'only this conversation\'s');
    const t2 = await exchange(u, s);
    const fixed = { old: kept.id, ...fact() };
    await capture(u, s, t2, [], [fixed]);
    assert.deepEqual((await continuity(u, s)).outcomes, [{ outcome: 'CORRECTED', what: fixed.content }]);
    const ask = await turn(u, s, { content: 'انسى الكلام ده', status: 'GENERATING' });
    assert.equal((await finalize(u, s, ask, { outcome: 'FORGOTTEN', target: fixed.id }))[0].outcome, 'FORGOTTEN');
    const told = await continuity(u, s);
    assert.deepEqual(told.outcomes, [{ outcome: 'FORGOTTEN' }], 'the app\'s own reply is not ANDEEL\'s previous reply, and the statement is gone from the answer');
    assert.ok(!JSON.stringify(told).includes(fixed.content) && !JSON.stringify(told).includes(kept.content), 'no forgotten word comes back');
    await withdraw(u);
    assert.deepEqual((await continuity(u, s)).outcomes, [], 'consent withdrawn: nothing is told');
  });
}

async function confirmation(report) {
  await section(report, 'P1 opening a question changes no Memory and needs the person\'s own words', async () => {
    const u = await person();
    const s = await newSession(u);
    const [m, other] = [fact(), fact()];
    await capture(u, s, await exchange(u, s), [m, other]);
    const t = await exchange(u, s, 'مش عايزك تفتكر الحكاية دي تاني');
    assert.equal(await open(u, t, 'FORGET', 'امسح كل حاجة', [m.id]), 'UNGROUNDED', 'words nobody said');
    assert.equal(await commandOf(t), undefined, 'nothing was recorded');
    const pending = await turn(u, s, { content: 'لسه ماردتش', status: 'GENERATING' });
    assert.equal(await open(u, pending, 'FORGET', 'لسه ماردتش', [m.id]), 'SOURCE_NOT_READY');
    await q("UPDATE public.conversation_turns SET status = 'CANCELLED' WHERE id = $1", [pending]);
    assert.equal(await open(u, t, 'FORGET', 'مش عايزك تفتكر الحكاية دي', [m.id]), 'OPENED');
    assert.equal(await open(u, t, 'FORGET', 'مش عايزك تفتكر الحكاية دي', [m.id]), 'ALREADY_RECORDED');
    assert.equal(await statusOf(m.id), 'ACTIVE', 'the Memory stands');
    assert.deepEqual((await commandOf(t)).candidates, [m.id]);
    const stranger = await person();
    const foreign = fact();
    const ss = await newSession(stranger);
    await capture(stranger, ss, await exchange(stranger, ss), [foreign]);
    const t2 = await exchange(u, s, 'انسى دي');
    await assert.rejects(open(u, t2, 'FORGET', 'انسى دي', [foreign.id]), (e) => e.code === '42501', 'another person\'s Memory');
    assert.equal(await open(u, t2, 'FORGET', 'انسى دي', []), 'NOT_FOUND');
    assert.deepEqual((await continuity(u, s)).outcomes, [{ outcome: 'NOT_DONE' }], 'the reply will know nothing was done');
    const c = await call(u, s);
    const heard = await half(u, s, c, 1, 'انسى موضوع السفر', 'LOW');
    assert.equal(await open(u, heard, 'FORGET', 'انسى موضوع السفر', [other.id]), 'NOT_HEARD');
    assert.deepEqual((await commandOf(heard)).candidates, [], 'no question is waiting');
    await removeFixtures(u);
  });

  await section(report, 'P2 the very next turn answers it through the existing executor', async () => {
    const u = await person();
    const s = await newSession(u);
    const [m, stays] = [fact(), fact()];
    await capture(u, s, await exchange(u, s), [m, stays]);
    const t = await exchange(u, s, 'شيل الموضوع ده من دماغك');
    assert.equal(await open(u, t, 'FORGET', 'شيل الموضوع ده', [m.id]), 'OPENED');
    const command = (await commandOf(t)).id;
    const yes = await turn(u, s, { content: 'أيوه', status: 'GENERATING' });
    await assert.rejects(finalize(u, s, yes, { outcome: 'FORGOTTEN', target: stays.id, answers: command }), (e) => e.code === '42501', 'only what was asked about');
    const done = (await finalize(u, s, yes, { outcome: 'FORGOTTEN', target: m.id, answers: command }))[0];
    assert.deepEqual([done.outcome, done.assistant_turn.content, done.user_turn.status], ['FORGOTTEN', 'reply:FORGOTTEN', 'COMPLETED'], 'a written turn is finalized as before');
    assert.deepEqual([await statusOf(m.id), await statusOf(stays.id)], ['DELETED', 'ACTIVE']);
    assert.deepEqual((await continuity(u, s)).outcomes, [{ outcome: 'FORGOTTEN' }]);
    const t2 = await exchange(u, s, 'وشيل دي كمان');
    assert.equal(await open(u, t2, 'FORGET', 'وشيل دي كمان', [stays.id]), 'OPENED');
    const second = (await commandOf(t2)).id;
    await exchange(u, s, 'كلام تاني خالص');
    const late = await turn(u, s, { content: 'أيوه', status: 'GENERATING' });
    // RE-ANCHORED by 0320 (Protection & Memory Control, PO 2026-12-28; declared): the question stays open until it is settled or replaced, and Luna reads which
    // message answers it; a message is never taken for a yes by its place. Before 0320 only the very next message could answer.
    if ((await one("SELECT to_regprocedure('public.server_open_memory_question_v1(uuid,uuid,uuid)') IS NOT NULL AS x")).x) {
      assert.equal((await finalize(u, s, late, { outcome: 'CLARIFICATION_DECLINED', answers: second }))[0].outcome, 'CLARIFICATION_DECLINED');
    } else await assert.rejects(finalize(u, s, late, { outcome: 'FORGOTTEN', target: stays.id, answers: second }), (e) => e.code === '42501', 'a later yes answers nothing');
    assert.equal(await statusOf(stays.id), 'ACTIVE');
  });

  await section(report, 'P3 a correction holds its wording only while it waits', async () => {
    const u = await person();
    const s = await newSession(u);
    const m = fact();
    await capture(u, s, await exchange(u, s), [m]);
    const ask = async (wording) => {
      const t = await exchange(u, s, 'صلح المعلومة دي');
      const target = (await one("SELECT id FROM public.memories WHERE user_id = $1 AND status = 'ACTIVE'", [u])).id;
      assert.equal(await open(u, t, 'CORRECT', 'صلح المعلومة دي', [target], wording), 'OPENED');
      return { command: (await commandOf(t)).id, target };
    };
    const first = await ask('صياغة أولى');
    const second = await ask('صياغة تانية');
    assert.deepEqual([await wordingOf(u, first.command), await wordingOf(u, second.command)], [null, 'صياغة تانية'], 'another command of the conversation erased the first');
    assert.equal(await wordingOf(await person(), second.command), null, 'nobody else reads it');
    const yes = await turn(u, s, { content: 'أيوه', status: 'GENERATING' });
    const made = { id: randomUUID(), content: 'صياغة تانية' };
    assert.equal((await finalize(u, s, yes, { kind: 'CORRECT', outcome: 'CORRECTED', target: second.target, answers: second.command, made }))[0].outcome, 'CORRECTED');
    assert.deepEqual([await statusOf(m.id), await statusOf(made.id), await wordingOf(u, second.command)], ['SUPERSEDED', 'ACTIVE', null], 'answered: the wording is a Memory now and is held nowhere else');
    const third = await ask('صياغة تالتة');
    assert.equal(await wordingOf(u, third.command), 'صياغة تالتة');
    assert.equal((await server("SELECT s.outcome FROM public.server_suppress_cognitive_subjects_v1($1, $2, 'SESSION', ARRAY[$3::uuid]) s", [u, randomUUID(), s]))[0].outcome, 'SUPPRESSED');
    assert.equal(await count(`SELECT count(*) FROM ${WORDINGS} WHERE user_id = $1`, [u]), 0, 'the person\'s deletion erased it');
    const w = await person();
    const ws = await newSession(w);
    const wm = fact();
    await capture(w, ws, await exchange(w, ws), [wm]);
    const wt = await exchange(w, ws, 'صلح المعلومة دي');
    assert.equal(await open(w, wt, 'CORRECT', 'صلح المعلومة دي', [wm.id], 'صياغة'), 'OPENED');
    assert.equal(await count(`SELECT count(*) FROM ${WORDINGS} WHERE user_id = $1`, [w]), 1);
    await withdraw(w);
    assert.equal(await count(`SELECT count(*) FROM ${WORDINGS} WHERE user_id = $1`, [w]), 0, 'a withdrawal erased it');
  });
}

async function mixed(report) {
  await section(report, 'M1 a message that asks to forget and says more: the rest is kept, the forgotten part never comes back', async () => {
    const u = await person();
    const s = await newSession(u);
    const [job, home, sister] = [fact(), fact(), fact()];
    const first = await exchange(u, s, 'رسالة الشغل القديم');
    await capture(u, s, first, [job]);
    const second = await exchange(u, s, 'رسالة السكن');
    await capture(u, s, second, [home, sister]);
    await unitOf(u, s, first, 1);
    await unitOf(u, s, second, 2);

    // (2) Luna reads the whole message: the forget and the new fact in one command.
    const both = await reading(u, s, await exchange(u, s, 'انسى شغلي القديم، أنا بدأت شغل جديد'));
    const fresh = fact();
    assert.equal(await both.land((await both.read()).epoch, [fresh], { forget: [job.id] }), 'COMPLETED');
    await both.end();
    assert.deepEqual([await statusOf(job.id), await statusOf(fresh.id)], ['DELETED', 'ACTIVE'], 'forgotten, and the new fact kept');

    // (1) A forget that says nothing else, answered by a yes in the next turn: nothing is written.
    const ask = await exchange(u, s, 'شيل موضوع السكن');
    assert.equal(await open(u, ask, 'FORGET', 'شيل موضوع السكن', [home.id]), 'OPENED');
    await unitOf(u, s, ask, 3);
    const asked = await reading(u, s, ask);
    const early = await asked.read();
    assert.ok(early.known.some((k) => k.id === home.id), 'what this first reading saw');
    const yes = await turn(u, s, { content: 'أيوه', status: 'GENERATING' });
    assert.equal((await finalize(u, s, yes, { outcome: 'FORGOTTEN', target: home.id, answers: (await commandOf(ask)).id }))[0].outcome, 'FORGOTTEN');
    const before = await count('SELECT count(*) FROM public.memories WHERE user_id = $1', [u]);
    // Read before the yes, landed after it: the whole reading is discarded, new fact included.
    const more = fact();
    await assert.rejects(asked.land(early.epoch, [more]), (e) => e.code === 'PT409', 'work begun before the deletion never lands');
    // CONTROL: without the epoch check the same reading, which saw the forgotten Memory, would have landed.
    await control(async () => {
      const def = (await one("SELECT pg_get_functiondef('cognition_private.own_forget_capture_v1(uuid,text,text,uuid[])'::regprocedure) AS s")).s;
      const anchor = ' AND h.epoch = v_read::bigint';
      assert.equal(def.split(anchor).length - 1, 1);
      await q(def.replace(anchor, ''));
      assert.equal(await asked.land(early.epoch, [more]), 'COMPLETED', 'the control shows the check is what refuses it');
    });
    // Read again after it: what was forgotten is not shown, the independent fact is kept, and (4) the same words are not.
    const again = await asked.read();
    assert.ok(!again.known.some((k) => k.id === home.id || k.content === home.content), 'the second reading does not see it');
    assert.equal(await asked.land(again.epoch, [more, { id: randomUUID(), content: home.content }]), 'COMPLETED');
    await asked.end();
    assert.equal(await count('SELECT count(*) FROM public.memories WHERE user_id = $1', [u]), before + 1, 'only the independent fact');
    assert.equal(await count("SELECT count(*) FROM public.memories WHERE user_id = $1 AND content = $2 AND status <> 'DELETED'", [u, home.content]), 0);
    // When the erasure ran first, nothing could recognize the forgotten words any more: the deletion wins, the message is refused.
    const goes = fact();
    await capture(u, s, await exchange(u, s, 'رسالة رابعة'), [goes]);
    const third = await exchange(u, s, 'انسى الخبر الرابع، وعندي خبر');
    assert.equal(await open(u, third, 'FORGET', 'انسى الخبر الرابع', [goes.id]), 'OPENED');
    const late = await reading(u, s, third);
    const lateYes = await turn(u, s, { content: 'أيوه', status: 'GENERATING' });
    assert.equal((await finalize(u, s, lateYes, { outcome: 'FORGOTTEN', target: goes.id, answers: (await commandOf(third)).id }))[0].outcome, 'FORGOTTEN');
    const erased = (await one("SELECT id FROM cognition_private.erasure_runs WHERE user_id = $1 AND subject_id = $2", [u, goes.id])).id;
    for (let pass = 0; pass < 8; pass += 1) if ((await server('SELECT outcome FROM public.server_erase_cognitive_run_v1($1, 64)', [erased]))[0].outcome === 'ERASED') break;
    await assert.rejects(async () => late.land((await late.read()).epoch, [fact(), { id: randomUUID(), content: goes.content }]), (e) => e.code === 'PT409', 'erased: nothing of the message lands');
    await late.end();
    // The answer's own turn carries no new knowledge and stays a source of nothing.
    const answer = await reading(u, s, yes);
    assert.equal(await answer.land((await answer.read()).epoch, []), 'COMPLETED');
    await answer.end();

    // (3) A correction and a forget in one message.
    const two = await reading(u, s, await exchange(u, s, 'صلح دي وانسى دي'));
    const fixed = { old: fresh.id, ...fact() };
    assert.equal(await two.land((await two.read()).epoch, [], { forget: [sister.id], correct: [fixed] }), 'COMPLETED');
    await two.end();
    assert.deepEqual([await statusOf(sister.id), await statusOf(fresh.id), await statusOf(fixed.id)], ['DELETED', 'SUPERSEDED', 'ACTIVE']);

    // (5) Unclear, or someone else's: nothing is deleted, and the rest of the message is ordinary knowledge.
    const unclear = await exchange(u, s, 'انسى الموضوع ده');
    assert.equal(await open(u, unclear, 'FORGET', 'انسى الموضوع ده', [fixed.id, more.id]), 'OPENED', 'a question between two');
    const waiting = await reading(u, s, unclear);
    const kept = fact();
    assert.equal(await waiting.land((await waiting.read()).epoch, [kept]), 'COMPLETED');
    const stranger = await person();
    const theirs = fact();
    const ss = await newSession(stranger);
    await capture(stranger, ss, await exchange(stranger, ss), [theirs]);
    await waiting.end();
    const foreign = await reading(u, s, await exchange(u, s, 'انسى اللي عند حد تاني'));
    await foreign.land((await foreign.read()).epoch, [], { forget: [theirs.id] });   // never this person's to forget: nothing of anyone's changes (below)
    await foreign.end();
    assert.deepEqual([await statusOf(fixed.id), await statusOf(more.id), await statusOf(kept.id), await statusOf(theirs.id)], ['ACTIVE', 'ACTIVE', 'ACTIVE', 'ACTIVE']);

    // (6) By voice: the request, then a clearly heard yes, while the first message is still being read.
    const c = await call(u, s);
    const said = await half(u, s, c, 1, 'انسى الموضوع التاني، وأنا سافرت', 'HIGH');
    assert.equal(await open(u, said, 'FORGET', 'انسى الموضوع التاني', [more.id]), 'OPENED');
    await replica(() => q("UPDATE public.conversation_turns SET status = 'COMPLETED', completed_at = clock_timestamp() WHERE id = $1", [said]));
    await turn(u, s, { role: 'ASSISTANT', content: 'تأكيد؟', source: said });
    const spoken = await reading(u, s, said);
    const stale = await spoken.read();
    const spokenYes = await half(u, s, c, 2, 'أيوه', 'HIGH');
    assert.equal((await finalize(u, s, spokenYes, { outcome: 'FORGOTTEN', target: more.id, answers: (await commandOf(said)).id }))[0].outcome, 'FORGOTTEN');
    const trip = fact();
    await assert.rejects(spoken.land(stale.epoch, [trip]), (e) => e.code === 'PT409');
    assert.equal(await spoken.land((await spoken.read()).epoch, [trip]), 'COMPLETED');
    await spoken.end();
    assert.deepEqual([await statusOf(more.id), await statusOf(trip.id)], ['DELETED', 'ACTIVE']);

    // (7) Afterwards: what is formed and what is retrieved.
    const gone = [job, home, sister, more];
    const next = await reading(u, s, await exchange(u, s, 'كلام عادي بعدها'));
    const seen = await next.read();
    assert.deepEqual(seen.known.filter((k) => gone.some((g) => g.id === k.id || g.content === k.content)), [], 'the next capture does not see them');
    for (const id of [fixed.id, kept.id, trip.id]) assert.ok(seen.known.some((k) => k.id === id), 'the legitimate knowledge is there');
    await assert.rejects(next.land(seen.epoch, [fact()], { cite: [job.id] }), 'nothing new may rest on what was forgotten');
    await next.end();
    const reply = await replyKnowledge(u, [...gone, fixed, kept, trip].map((m) => m.id));
    for (const g of gone) assert.ok(!reply.includes(g.id) && !reply.includes(g.content), 'no reply is given it');
    for (const m of [fixed, kept, trip]) assert.ok(reply.includes(m.content), 'a reply is given the rest');
    const from = (await continuity(u, s)).forgottenFrom;
    assert.ok(from.includes(digest('رسالة الشغل القديم')) && from.includes(digest('رسالة السكن')), 'the messages they came from are named by digest');
    for (const asking of ['انسى شغلي القديم، أنا بدأت شغل جديد', 'شيل موضوع السكن', 'صلح دي وانسى دي', 'انسى الموضوع التاني، وأنا سافرت']) assert.ok(from.includes(digest(asking)), 'and the messages that asked');
    assert.ok(!from.includes(digest('كلام عادي بعدها')) && !from.includes(digest('انسى الموضوع ده')), 'and no other message is');
    assert.ok(from.every((d) => /^[0-9a-f]{64}$/u.test(d)));
    assert.deepEqual((await continuity(stranger, ss)).forgottenFrom, [], 'isolation');
    // After the erasure has removed the forgotten knowledge itself, they are still named.
    for (const r of await rows("SELECT id FROM cognition_private.erasure_runs WHERE user_id = $1 AND origin = 'OWNER_DELETION' AND subject_kind = 'MEMORY'", [u])) {
      for (let pass = 0; pass < 8; pass += 1) if ((await server('SELECT outcome FROM public.server_erase_cognitive_run_v1($1, 64)', [r.id]))[0].outcome === 'ERASED') break;
    }
    assert.deepEqual([...(await continuity(u, s)).forgottenFrom].sort(), [...from].sort(), 'the same after the erasure');
    for (const m of [fixed, kept, trip]) assert.equal(await statusOf(m.id), 'ACTIVE', 'the erasure took nothing else');
    // The record behind it holds two identifiers and a number, belongs to one person, and no application role can read or write it.
    assert.deepEqual(await rows("SELECT a.attname AS name, format_type(a.atttypid, NULL) AS type FROM pg_attribute a WHERE a.attrelid = 'cognition_private.asked_deletions'::regclass AND a.attnum > 0 AND NOT a.attisdropped ORDER BY a.attnum"),
      [{ name: 'source_turn_id', type: 'uuid' }, { name: 'epoch_after', type: 'bigint' }, { name: 'user_id', type: 'uuid' }], 'no column can hold content');
    assert.ok(await count('SELECT count(*) FROM cognition_private.asked_deletions WHERE user_id = $1', [u]) > 0);
    assert.equal(await count('SELECT count(*) FROM cognition_private.asked_deletions d JOIN public.conversation_turns t ON t.id = d.source_turn_id WHERE t.user_id <> d.user_id'), 0, 'each names its own person\'s message');
    assert.equal(await count("SELECT count(*) FROM pg_roles r WHERE NOT r.rolsuper AND r.rolname IN ('anon', 'authenticated', 'service_role') AND has_table_privilege(r.oid, 'cognition_private.asked_deletions', 'SELECT, INSERT, UPDATE, DELETE')"), 0);
    await assert.rejects(server('SELECT * FROM cognition_private.asked_deletions'), (e) => e.code === '42501');
  });
}

/** 0295 (Checkpoint A, t11): a correction the person stated is not lost behind a question nobody answered. */
async function statedCorrection(report) {
  await section(report, 'M3 a stated correction is kept while the question about it waits; forgetting still waits for the yes, and the yes still reaches what it names', async () => {
    const u = await person();
    const s = await newSession(u);
    const wedding = { id: randomUUID(), content: 'فرح أختي دينا بعد شهرين.' };
    const [other, ended, dear] = [fact(), fact(), fact()];
    await capture(u, s, await exchange(u, s, 'الفرح بعد شهرين'), [wedding, other, ended, dear]);
    const OCTOBER = 'فرح أختي دينا بعد أربع شهور، في أكتوبر.';
    const SAID = 'لا استنى، أنا قلتلك فرح دينا بعد شهرين؟ قصدي بعد أربع شهور، في أكتوبر. أنا اللي لخبطت.';
    const told = async (t) => (await server('SELECT memory_command AS c FROM public.background_turn_commands_v1($1)', [t]))[0].c;

    // The original message: the reply asked, the person did not answer, the reading proposed the same correction.
    const t11 = await exchange(u, s, SAID);
    assert.equal(await open(u, t11, 'CORRECT', 'قصدي بعد أربع شهور، في أكتوبر', [wedding.id], OCTOBER), 'OPENED');
    const r = await reading(u, s, t11);
    assert.equal(await told(t11), null, 'a correction that was only asked about is not reported as carried out');
    const fixed = { old: wedding.id, id: randomUUID(), content: OCTOBER };
    const { epoch } = await r.read();
    // CONTROL: with the rule as it was, the same answer leaves the old date current.
    await control(async () => {
      const def = (await one("SELECT pg_get_functiondef(p.oid) AS s FROM pg_proc p WHERE p.proname = 'complete_post_response_personal_capture_write_v8'")).s;
      const anchor = "AND c.outcome NOT IN ('CLARIFICATION_REQUIRED', 'SUBJECT_CLARIFICATION_REQUIRED')";
      assert.equal(def.split(anchor).length - 1, 1);
      await q(def.replace(anchor, ''));
      assert.equal(await r.land(epoch, [], { correct: [fixed] }), 'COMPLETED');
      assert.equal(await statusOf(wedding.id), 'ACTIVE', 'the control loses the correction, as Checkpoint A did');
    });
    // A forget proposed on the same message is not carried out here, whatever the open question is about.
    assert.equal(await r.land(epoch, [], { correct: [fixed], forget: [other.id] }), 'COMPLETED');
    await r.end();
    assert.deepEqual([await statusOf(wedding.id), await statusOf(fixed.id), await statusOf(other.id)], ['SUPERSEDED', 'ACTIVE', 'ACTIVE'], 'corrected, and nothing forgotten');
    assert.deepEqual(await one('SELECT result_code AS c, result_payload ->> \'skippedOperations\' AS n FROM public.post_response_intelligence_effects WHERE execution_id = $1 AND effect_key = \'UNDERSTANDING_CAPTURE_PROVIDER\'', [r.x]),
      { c: 'UNDERSTANDING_RECORDED', n: '1' }, 'the forget that was not carried out is counted');
    const known = await replyKnowledge(u, [wedding.id, fixed.id]);
    // RE-ANCHORED by ISR-01 Stage 7 (0311, D2 / CA-S7-02; declared): the old date is no fact any more. It comes only beside October, as the words October took the place of.
    const given = JSON.parse(known); const stated = given.items?.find((x) => x.id === fixed.id) ?? given.find?.((x) => x.id === fixed.id);
    assert.ok(stated?.content.includes(OCTOBER) && (given.items ?? given).every((x) => x.id !== wedding.id && !String(x.content).includes(wedding.content)), 'the reply is given October and not the old date');
    if (stated.before !== undefined) assert.equal(stated.before?.content, wedding.content, 'and what it said before, as before');
    assert.ok((await continuity(u, s)).outcomes.some((o) => o.outcome === 'CORRECTED' && o.what === OCTOBER), 'the next reply is told what was corrected');

    // A forget awaiting the yes: nothing it names is moved out of the yes's reach, and nothing is forgotten before it.
    const ask = await exchange(u, s, 'انسى الموضوع ده');
    assert.equal(await open(u, ask, 'FORGET', 'انسى الموضوع ده', [dear.id]), 'OPENED');
    const w = await reading(u, s, ask);
    assert.equal(await told(ask), 'FORGET', 'a forget is reported as the foreground\'s, asked or done');
    const [moved, independent] = [{ old: dear.id, id: randomUUID(), content: fact().content }, { old: ended.id, id: randomUUID(), content: fact().content }];
    assert.equal(await w.land((await w.read()).epoch, [], { correct: [moved, independent] }), 'COMPLETED');
    await w.end();
    assert.deepEqual([await statusOf(dear.id), (await one('SELECT status FROM public.memories WHERE id = $1', [moved.id])) ?? null, await statusOf(ended.id), await statusOf(independent.id)], ['ACTIVE', null, 'SUPERSEDED', 'ACTIVE']);
    const yes = await turn(u, s, { content: 'أيوه', status: 'GENERATING' });
    assert.equal((await finalize(u, s, yes, { outcome: 'FORGOTTEN', target: dear.id, answers: (await commandOf(ask)).id }))[0].outcome, 'FORGOTTEN');
    assert.equal(await statusOf(dear.id), 'DELETED', 'the yes reaches it');

    // A command that WAS carried out keeps its message's changes to itself, as before.
    const done = await exchange(u, s, 'صححها');
    const made = { id: randomUUID(), content: fact().content };
    await q(`INSERT INTO public.memory_control_commands (id, user_id, session_id, source_turn_id, kind, outcome, target_memory_id) VALUES (gen_random_uuid(), $1, $2, $3, 'DISABLE', 'DISABLED', $4)`, [u, s, done, fixed.id]);
    const d = await reading(u, s, done);
    assert.equal(await told(done), 'DISABLE');
    assert.equal(await d.land((await d.read()).epoch, [], { correct: [{ old: other.id, ...made }] }), 'COMPLETED');
    await d.end();
    assert.equal(await statusOf(other.id), 'ACTIVE', 'the foreground\'s alone');
  });
}

async function forgetsLeft(report) {
  await section(report, 'M2 a forget asked for and not carried out is told to the next reply, by name, once, and only while it is still held', async () => {
    const [u, s] = await person().then(async (id) => [id, await newSession(id)]);
    const five = Array.from({ length: 5 }, fact);
    await capture(u, s, await exchange(u, s, 'كلام أول'), five);
    const other = await person();
    const foreign = fact();
    const theirs = await newSession(other);
    await capture(other, theirs, await exchange(other, theirs, 'كلام'), [foreign]);
    const asking = await exchange(u, s, 'انسى الخمس حاجات دول كلهم');
    const r = await reading(u, s, asking);
    const left = [five[3].id, five[4].id];
    const epoch = (await r.read()).epoch;
    for (const bad of [['x'], 'x', [7]]) await assert.rejects(r.land(epoch, [], { left: bad }), (e) => e.code === '22023', 'a malformed list writes nothing');
    assert.equal(await count('SELECT count(*) FROM cognition_private.forgets_left WHERE user_id = $1', [u]), 0);
    assert.equal(await r.land(epoch, [], { forget: five.slice(0, 3).map((m) => m.id), left: [...left, foreign.id, randomUUID()] }), 'COMPLETED');
    await r.end();
    assert.deepEqual((await rows('SELECT memory_id AS id FROM cognition_private.forgets_left WHERE source_turn_id = $1', [asking])).map((x) => x.id).sort(), [...left].sort(), 'the person\'s own only');
    const told = async () => (await continuity(u, s)).outcomes;
    const named = (list) => list.filter((o) => o.outcome === 'NOT_FORGOTTEN').map((o) => o.what).sort();
    assert.equal((await told()).filter((o) => o.outcome === 'FORGOTTEN' && !('what' in o)).length, 3);
    assert.deepEqual(named(await told()), [five[3].content, five[4].content].sort());
    assert.deepEqual(named((await continuity(u, await newSession(u))).outcomes), [], 'this conversation only');
    // Forgotten afterwards: it is not named again. A reply given: nothing is repeated.
    const more = await reading(u, s, await turn(u, s, { content: 'وده كمان' }));
    assert.equal(await more.land((await more.read()).epoch, [], { forget: [five[3].id] }), 'COMPLETED');
    await more.end();
    assert.deepEqual(named(await told()), [five[4].content]);
    await exchange(u, s, 'تمام');
    assert.deepEqual(named(await told()), []);
    // What the message's own command already put to the person is not repeated as undone.
    const [a, b] = [fact(), fact()];
    await capture(u, s, await exchange(u, s, 'حاجتين'), [a, b]);
    const ask = await exchange(u, s, 'انسى الاتنين');
    assert.equal(await open(u, ask, 'FORGET', 'انسى الاتنين', [a.id]), 'OPENED');
    const owned = await reading(u, s, ask);
    assert.equal(await owned.land((await owned.read()).epoch, [], { left: [a.id, b.id] }), 'COMPLETED');
    await owned.end();
    assert.deepEqual(named(await told()), [b.content]);
    assert.equal(await count("SELECT count(*) FROM pg_attribute WHERE attrelid = 'cognition_private.forgets_left'::regclass AND attnum > 0 AND NOT attisdropped AND format_type(atttypid, NULL) NOT IN ('uuid', 'timestamp with time zone')"), 0, 'no column can hold content');
    await assert.rejects(server('SELECT * FROM cognition_private.forgets_left'), (e) => e.code === '42501');
  });
}

async function liveCall(report) {
  await section(report, 'L1 a live call: asked by voice, confirmed by voice, spoken by the call', async () => {
    const u = await person();
    const s = await newSession(u);
    const m = fact();
    await capture(u, s, await exchange(u, s), [m]);
    const c = await call(u, s);
    const said = await half(u, s, c, 1, 'انسى موضوع السفر ده', 'HIGH');
    await assert.rejects(finalize(u, s, said, { outcome: 'FORGOTTEN', target: m.id }), (e) => e.code === '42501', 'never in the turn that says it');
    assert.equal(await open(u, said, 'FORGET', 'انسى موضوع السفر', [m.id]), 'OPENED');
    const command = (await commandOf(said)).id;
    await replica(() => q("UPDATE public.conversation_turns SET status = 'COMPLETED', completed_at = clock_timestamp() WHERE id = $1", [said]));
    await turn(u, s, { role: 'ASSISTANT', content: 'تأكيد؟', source: said });
    const unsure = await half(u, s, c, 2, 'أيوه', 'MEDIUM');
    await assert.rejects(finalize(u, s, unsure, { outcome: 'FORGOTTEN', target: m.id, answers: command }), (e) => e.code === '42501', 'an answer not heard clearly');
    assert.equal(await statusOf(m.id), 'ACTIVE');
    await replica(() => q("UPDATE public.conversation_turns SET status = 'CANCELLED' WHERE id = $1", [unsure]));
    const yes = await half(u, s, c, 3, 'أيوه', 'HIGH');
    const done = (await finalize(u, s, yes, { outcome: 'FORGOTTEN', target: m.id, answers: command }))[0];
    assert.deepEqual([done.outcome, done.assistant_turn], ['FORGOTTEN', { content: 'reply:FORGOTTEN' }], 'the committed outcome\'s reply, to be spoken');
    assert.equal(await statusOf(m.id), 'DELETED');
    assert.deepEqual(await one(`SELECT t.status, (SELECT count(*) FROM public.conversation_turns x WHERE x.source_turn_id = t.id)::int AS replies FROM public.conversation_turns t WHERE t.id = $1`, [yes]),
      { status: 'GENERATING', replies: 0 }, 'the call closes its own exchange');
    await removeFixtures(u);
  });

  await section(report, 'W1 the call\'s page is 200 rows a kind', async () => {
    const def = (await one("SELECT prosrc AS s FROM pg_proc WHERE oid = 'public.call_context_exchanges_v1(uuid,uuid,integer)'::regprocedure")).s;
    assert.equal(def.split('0), 200)').length - 1, 2, 'both kinds');
    assert.ok(!def.includes('0), 24)'));
    const u = await person();
    const s = await newSession(u);
    const pairs = 30;
    for (let i = 0; i < pairs; i += 1) await exchange(u, s, `كلام ${i}`);
    assert.equal((await rows('SELECT 1 FROM public.call_context_exchanges_v1($1, $2, $3)', [s, randomUUID(), pairs * 2])).length, pairs, 'every exchange before the call');
  });
}

async function supply(report) {
  await section(report, 'S1 what a reply was given is recorded for its own turn and read only by that turn\'s execution', async () => {
    const u = await person();
    const s = await newSession(u);
    const [m, n] = [fact(), fact()];
    await capture(u, s, await exchange(u, s), [m, n]);
    const t = await turn(u, s, { content: 'كلام جديد' });
    const status = (id, value) => replica(async () => q('UPDATE public.conversation_turns SET status = $2 WHERE id = $1', [id, value]));
    const record = async (id, ids) => (await server('SELECT public.record_turn_memory_supply_v1($1, $2::uuid[]) AS r', [id, ids]))[0].r;
    const read = async (id) => (await server('SELECT public.background_turn_memory_supply_v1($1) AS r', [id]))[0].r;
    await status(t, 'GENERATING');
    const stranger = await person();
    const theirs = fact();
    const other = await newSession(stranger);
    await capture(stranger, other, await exchange(stranger, other), [theirs]);
    await assert.rejects(record(t, [m.id, theirs.id]), (e) => e.code === '42501', 'another person\'s Memory');
    await assert.rejects(record(t, [m.id, m.id]), (e) => e.code === '22023', 'the same Memory twice');
    assert.equal(await record(t, [m.id, n.id]), true);
    assert.equal(await record(t, [m.id]), true, 'the first record stands');
    await assert.rejects(read(t), (e) => e.code === '42501', 'no execution of this turn is running');
    await q(`INSERT INTO public.post_response_intelligence_executions (id, event_id, user_id, session_id, source_turn_id, event_version, processing_path,
             safety_disposition, state, current_stage, attempt_count) VALUES ($1, $2, $3, $4, $5, '2.0', 'FAST', 'ALLOW', 'RUNNING', 'VERIFIER_0293', 1)`, [randomUUID(), randomUUID(), u, s, t]);
    assert.deepEqual([...await read(t)].sort(), [m.id, n.id].sort());
    await status(t, 'COMPLETED');
    assert.equal(await record(t, [m.id]), false, 'a turn that is no longer open records nothing');
  });
}

async function negative(report) {
  await section(report, 'N1 NEGATIVE CONTROL: without the grounding a question opens on words nobody said', async () => {
    const u = await person();
    const s = await newSession(u);
    const m = fact();
    await capture(u, s, await exchange(u, s), [m]);
    const t = await exchange(u, s, 'كلام عادي');
    await control(async () => {
      const def = (await one("SELECT replace(pg_get_functiondef('public.server_open_memory_confirmation_v1(uuid,uuid,text,text,uuid[],text)'::regprocedure), E'\\r', '') AS d")).d;
      const anchor = "THEN RETURN 'UNGROUNDED'; END IF;";
      assert.equal(def.split(anchor).length - 1, 1, 'the grounding is one statement');
      const broken = def.replace(anchor, 'THEN NULL; END IF;');
      assert.notEqual(broken, def);
      await q(broken);
      assert.equal(await open(u, t, 'FORGET', 'امسح كل حاجة', [m.id]), 'OPENED', 'the broken opener is caught by P1');
    });
    assert.equal(await open(u, t, 'FORGET', 'امسح كل حاجة', [m.id]), 'UNGROUNDED', 'the committed one refuses');
  });
}

runVerifier('0293', async (setStage) => {
  await a.connect();
  await q("SET lock_timeout = '20s'");
  await q("SET statement_timeout = '120s'");
  assert.equal(await count('SELECT count(*) FROM cognition_private.consent_texts'), 0, 'the verifier runs on a database whose catalogue is empty');
  const report = createScenarioReport('0293', {
    query: q,
    restore: async () => { await q('ROLLBACK').catch(() => undefined); await q('RESET ROLE').catch(() => undefined); },
  });
  setStage('catalogue'); await catalogue(report);
  setStage('history'); await history(report);
  setStage('outcomes'); await outcomes(report);
  setStage('confirmation'); await confirmation(report);
  setStage('mixed'); await mixed(report);
  setStage('stated-correction'); await statedCorrection(report);
  setStage('forgets-left'); await forgetsLeft(report);
  setStage('live-call'); await liveCall(report);
  setStage('supply'); await supply(report);
  setStage('negative'); await negative(report);
  setStage('account');
  await section(report, 'E1 the account erasure leaves nothing', async () => { await erase(); });
  report.print();
  report.assertAllPassed();
}, async () => {
  try {
    await q('ROLLBACK').catch(() => undefined);
    await q('RESET ROLE').catch(() => undefined);
    await erase();
  } finally {
    await a.end().catch(() => undefined);
  }
});
