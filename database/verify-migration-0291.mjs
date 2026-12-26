// Real-PostgreSQL verifier for migration 0291 (INTEL-SEMANTIC-REVIEW-01, ARC 2 / Stage 5, contract CA-S5-10): Personal
// Knowledge Formation without the removed limits. Synthetic data only: no provider is called and no text of any real
// conversation exists in this file. Every Memory, correction, forget and formation is made by the product's own commands as
// the API calls them (service_role), on 0290's fixture: a person, a conversation, a turn, a RUNNING fenced execution.
//
// SUPERUSER SHORTCUTS (each named where it is taken): "quiet" back-dates post_response_intelligence_effects.completed_at;
// F3 writes the row of an executed foreground command and of a preference as their own commands leave them; the reads of
// cognition_private; the negative control of I1 inside a rolled-back transaction.
//
//   C0 catalogue   F1 what a message says is kept whole   F2 the protections stand   F3 an executed command, and only that
//   F4 what the exception of 1.7 refuses   F5 a covered compound   Z1 the SQL limits (cognitive-freedom-sql-register.json)
//   K1 what the capture sees   D1 - D3 the deeper pass   I1 full-meaning indexing   E1 account erasure
import './before-one-path.mjs'; // 0304 (declared): a person as they stood before the one path began with the agreement
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import process from 'node:process';
import pg from 'pg';
import { createScenarioReport } from './verifier-scenarios.mjs';
import { runVerifier } from './public-runtime-verifier-support.mjs';
import { sharedCorrections0315Applied } from './isr-01-0315-anchor.mjs'; // ISR-01, the final focused package (0315; declared)

const a = new pg.Client({ connectionString: process.env.DATABASE_URL });
const q = (sql, v = []) => a.query(sql, v);
const rows = async (sql, v = []) => (await a.query(sql, v)).rows;
const one = async (sql, v = []) => (await rows(sql, v))[0];
const count = async (sql, v = []) => Number((await one(`SELECT (${sql}) AS n`, v)).n);
const committedUsers = [];
const TEXT_VERSION = 'COGNITIVE_ANALYSIS_V9291';
const PICTURE = 'cognition_private.personal_picture';
const CLAIM3 = 'SELECT episode_id, user_id, session_id, attempt, material FROM public.server_claim_formation_episode_v3($1::integer, $2::integer, $3::integer, $4::integer)';
const COMPLETE3 = 'SELECT public.server_complete_formation_episode_v3($1::uuid, $2::integer, $3::jsonb, $4::jsonb) AS answer';
const KNOWN4 = 'SELECT memory_id, content, review FROM public.background_known_memories_v4($1::uuid, $2::uuid[], $3::text[], $4::integer)';
const TURN_COMMANDS = 'SELECT memory_command, preference_changed FROM public.background_turn_commands_v1($1::uuid)';
const WORK = 'SELECT * FROM public.server_read_knowledge_embedding_work_v1($1, $2, $3, $4, $5)';
const RECORD = 'SELECT outcome FROM public.server_record_knowledge_embedding_v1($1, $2, $3, $4, $5, $6, $7, $8, $9)';
const SEARCH = 'SELECT * FROM public.server_unified_retrieval_v1($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)';
const [MODEL, DIMS] = ['text-embedding-3-small', 768];
const COMMANDS = ['complete_post_response_personal_capture_v8', 'background_known_memories_v4', 'background_turn_commands_v1', 'server_claim_formation_episode_v3', 'server_complete_formation_episode_v3'];
const INTERNALS = ['complete_post_response_personal_capture_write_v8', 'complete_post_response_personal_capture_core_v8', 'complete_post_response_personal_capture_attempts_v8',
  'post_response_personal_capture_result_valid_v5', 'post_response_personal_capture_skipped_result_valid_v2'];
const [QUIET_MS, LEASE_MS] = [3600000, 600000];
const evidence = {};
let textInstalled = false;
let serial = 0;
let ago = 9000;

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
/** `work` inside a transaction that is always rolled back. */
async function control(work) {
  await q('BEGIN');
  try { return await work(); } finally { await q('ROLLBACK').catch(() => undefined); await q('RESET ROLE').catch(() => undefined); }
}
const section = (report, name, body) => report.section(name, async () => {
  try { await body(); } catch (e) { if (process.env.VERIFY_DEBUG) console.error(name, e); throw e; }
});
const sorted = (list) => [...list].sort();
const ids = (list) => list.map((x) => x.id);
async function installText() {
  if (textInstalled) return;
  await q("SELECT * FROM cognition_private.install_consent_text_v1($1, 'نص موافقة اصطناعي للاختبار', 'synthetic test consent text')", [TEXT_VERSION]);
  textInstalled = true;
}
async function removeText() {
  if (!textInstalled) return;
  await replica(() => q('DELETE FROM cognition_private.consent_texts WHERE version = $1', [TEXT_VERSION]));
  textInstalled = false;
}
const setMode = async (u, responsibility, mode) => assert.equal((await one(
  "SELECT outcome FROM cognition_private.operator_set_activation_mode_v1($1, $2, $3, 'VERIFY_0291')", [u, responsibility, mode])).outcome, 'CHANGED');
async function person(modes = {}) {
  await installText();
  const id = randomUUID();
  await q('INSERT INTO auth.users(id) VALUES ($1)', [id]);
  committedUsers.push(id);
  assert.equal((await server('SELECT outcome FROM public.server_grant_cognitive_consent_v1($1, $2, $3)', [id, randomUUID(), TEXT_VERSION]))[0].outcome, 'GRANTED');
  for (const [r, m] of Object.entries(modes)) await setMode(id, r, m);
  return id;
}
async function newSession(u) {
  const id = randomUUID();
  await q("INSERT INTO public.conversation_sessions (id, user_id, status, channel) VALUES ($1, $2, 'ACTIVE', 'TEXT')", [id, u]);
  return id;
}
/** A person with a LIVE conversation `L` (never due) and a conversation `S` (its turns are back-dated where a stretch is wanted). */
async function world(modes = {}) {
  const u = await person(modes);
  return { u, L: await newSession(u), S: await newSession(u) };
}
/** A completed turn of the conversation and its RUNNING, FENCED execution at attempt 1, both effects claimed. */
async function execution(u, s, foreground = async () => undefined) {
  const [turn, id] = [randomUUID(), randomUUID()];
  await q(`INSERT INTO public.conversation_turns (id, session_id, user_id, role, status, content, processing_path, routing_reason, completed_at)
           VALUES ($1, $2, $3, 'USER', 'COMPLETED', 'synthetic fixture turn', 'FAST', 'RUNTIME_ROUTING_V2_FAST_DEFAULT', clock_timestamp())`, [turn, s, u]);
  await foreground(turn);   // what the turn itself executed, before its background execution begins
  await q(`INSERT INTO public.post_response_intelligence_executions (id, event_id, user_id, session_id, source_turn_id, event_version, processing_path,
             safety_disposition, state, current_stage, attempt_count) VALUES ($1, $2, $3, $4, $5, '2.0', 'FAST', 'ALLOW', 'RUNNING', 'VERIFIER_0291', 1)`,
  [id, randomUUID(), u, s, turn]);
  await q('INSERT INTO public.post_response_intelligence_fenced_executions (execution_id) VALUES ($1)', [id]);
  for (const key of ['MEMORY_WRITE', 'UNDERSTANDING_CAPTURE_PROVIDER']) {
    assert.equal((await server('SELECT public.claim_post_response_intelligence_effect_v2($1, $2, 1) AS ok', [id, key]))[0].ok, true, `the fenced ${key} claim`);
  }
  return { x: id, turn };
}
const CAST = ['uuid[]', 'text[]', 'text[]', 'double precision[]', 'timestamptz[]', 'text[]', 'text[]', 'text[]', 'text[]', 'text[]', 'uuid[]', 'text[]', 'text[]',
  'uuid[]', 'text[]', 'uuid[]', 'uuid[]', 'uuid[]', 'uuid[]', 'uuid[]', 'text[]', 'text[]', 'double precision[]', 'text[]', 'text[]', 'text[]', 'text[]', 'uuid[]'];
const CAPTURE_PARAMS = `$1, ${CAST.map((t, i) => `$${i + 2}::${t}`).join(', ')}`;
const V8 = `SELECT public.complete_post_response_personal_capture_v8(${CAPTURE_PARAMS}, $30::jsonb, $31::integer) AS answer`;
/** The 29 capture arguments. `memories` are new Memories {id, content, type?, temporal?, expires?, slot?, importance?, subject?,
 *  name?, relation?, terms?}; `o.ended` ends, `o.forget` forgets, `o.correct` ([{old, id, content, type?, temporal?}]) replaces. */
function captureArgs(x, memories, o = {}) {
  const c = o.correct ?? [];
  const terms = [...memories, ...c].flatMap((m) => (m.terms ?? []).map((term) => [m.id, term]));
  return [x, memories.map((m) => m.id), memories.map((m) => m.type ?? 'PERSONAL_FACT'), memories.map((m) => m.content), memories.map((m) => m.importance ?? 0.6),
    memories.map((m) => m.expires ?? null), memories.map((m) => m.slot ?? null), memories.map((m) => m.temporal ?? 'CURRENT'), memories.map((m) => m.subject ?? 'SELF'),
    memories.map((m) => m.name ?? null), memories.map((m) => m.relation ?? null),
    [], [], [], terms.map((t) => t[0]), terms.map((t) => t[1]), [], o.ended ?? [], o.forget ?? [], c.map((k) => k.old), c.map((k) => k.id), c.map((k) => k.type ?? 'PERSONAL_FACT'),
    c.map((k) => k.content), c.map(() => 0.6), c.map(() => null), c.map((k) => k.temporal ?? 'CURRENT'), c.map((k) => k.name ?? null), c.map((k) => k.relation ?? null), []];
}
/** A synthetic text of about `length` characters, no two stretches alike. */
const longText = (length) => { serial += 1; let t = ''; for (let i = 0; t.length < length; i += 1) t += `جزء${serial}رقم${i} من كلام اصطناعي طويل. `; return t.trim(); };
const axis = (n) => { const v = new Array(DIMS).fill(0); v[n] = 1; return v; };
const newMemory = () => { serial += 1; return { id: randomUUID(), content: `حقيقة اصطناعية رقم ${serial} (${randomUUID().slice(0, 8)}) للاختبار.` }; };
const lineageOf = (parts = {}) => ({ sources: [], supersedes: [], ...parts });
const cites = (memory, turnIds = [], memoryIds = []) => ({ memoryId: memory.id ?? memory, turnIds, memoryIds: memoryIds.map((m) => m.id ?? m) });
const precheck = async (u, turn) => (await server('SELECT public.server_cognition_evidence_v1($1, ARRAY[$2::uuid]) AS o', [u, turn]))[0].o;
const mayBegin = async (u, turn) => (await server('SELECT public.server_asked_deletion_capture_v1($1, $2) AS ok', [u, turn]))[0].ok;
/** The numeric limits of one function's text: its comparisons with, and cuts to, a written number other than 0 and 1. */
const limitsOf = (body) => (body.replace(/--[^\n]*/gu, '').match(/[\w.)\]']*(?: *-> *'\w+'\))? *(?:NOT BETWEEN [\d.]+ AND [\d.]+|(?:>=?|<=?) *(?:[2-9]|\d{2,})[\d.]*|\bLIMIT \(?(?:[2-9]|\d{2,})\d*|\binterval '[^']+')/gu) ?? []).map((t) => t.trim());
const SQL_REGISTER = JSON.parse(readFileSync(new URL('../scripts/intel-semantic-review-01/stage5/cognitive-freedom-sql-register.json', import.meta.url), 'utf8'));
const formationOf = () => ({ readings: [], moves: [], pendingOpen: [], pendingResolved: [], pendingDropped: [] });
const finish = async (x) => assert.equal((await server(
  "SELECT public.finish_post_response_intelligence_execution_v2($1, 'COMPLETED', 'COMPLETED', 'VERIFIER_0291', 1) AS ok", [x]))[0].ok, true, 'the execution is finished');
const v8 = async (x, list, o = {}) => (await server(V8, [...captureArgs(x, list, o), JSON.stringify(o.lineage ?? lineageOf()), 1]))[0].answer;
/** One finished turn: the capture command v8 (COMPLETED) on a real execution, then the product's finish. */
async function capture(u, s, list, o = {}) {
  const e = await execution(u, s);
  assert.equal(await v8(e.x, list, o), 'COMPLETED', 'the capture command');
  await finish(e.x);
  return e;
}
async function captureAgo(x, minutes) {
  await replica(async () => assert.equal((await q(`UPDATE public.post_response_intelligence_effects SET completed_at = clock_timestamp() - make_interval(mins => $2::integer)
    WHERE execution_id = $1 AND effect_key = 'UNDERSTANDING_CAPTURE_PROVIDER' AND state = 'COMPLETED'`, [x, minutes])).rowCount, 1, 'one capture effect back-dated'));
}
/** One quiet (back-dated) turn of the person's `S` conversation. */
async function quiet(w, list, o = {}) {
  const e = await capture(w.u, w.S, list, o);
  ago -= 3;
  await captureAgo(e.x, ago);
  return e;
}
const memoriesOf = (u) => count('SELECT count(*) FROM public.memories WHERE user_id = $1', [u]);
const statusOf = async (m) => (await one('SELECT status FROM public.memories WHERE id = $1', [m.id ?? m]))?.status;
const effectOf = async (x) => (await one("SELECT state FROM public.post_response_intelligence_effects WHERE execution_id = $1 AND effect_key = 'UNDERSTANDING_CAPTURE_PROVIDER'", [x]))?.state;
const eraseRun = async (run, budget) => (await server('SELECT * FROM public.server_erase_cognitive_run_v1($1, $2)', [run, budget]))[0];
/** A run stepped to its end by the product's own worker command. */
async function eraseToEnd(run) {
  for (let pass = 0; pass < 8; pass += 1) {
    const r = await eraseRun(run, 64);
    if (r.outcome === 'ERASED') return;
  }
  assert.fail('the erasure run did not end');
}
/** 22023 with this message, and nothing written. */
async function refused(work, message) {
  await assert.rejects(work, (e) => e.code === '22023' && e.message === message, `refused: ${message}`);
}

async function erase(label = 'E1') {
  for (const u of committedUsers.splice(0)) {
    const [del] = await rows(`INSERT INTO personal_data_private.account_deletions (user_id, command_id, status, requested_at, final_at)
        VALUES ($1, gen_random_uuid(), 'SCHEDULED', clock_timestamp() - interval '8 days', clock_timestamp() - interval '1 day') RETURNING id`, [u]);
    const [{ outcome }] = await server('SELECT public.server_erase_account_v1($1) AS outcome', [del.id]);
    assert.equal(outcome, 'ERASED', `${label}: the account is erased`);
    const [left] = await rows(`SELECT (SELECT count(*) FROM public.memories WHERE user_id = $1)::int AS memories,
      (SELECT count(*) FROM cognition_private.knowledge_embeddings WHERE user_id = $1)::int AS embeddings,
      (SELECT count(*) FROM cognition_private.formation_episodes WHERE user_id = $1)::int AS episodes,
      (SELECT count(*) FROM public.post_response_intelligence_executions WHERE user_id = $1)::int AS executions`, [u]);
    assert.deepEqual(left, { memories: 0, embeddings: 0, episodes: 0, executions: 0 }, `${label}: nothing of the person remains`);
    await replica(async () => {
      await q('DELETE FROM personal_data_private.account_deletions WHERE user_id = $1', [u]);
      await q('DELETE FROM auth.users WHERE id = $1', [u]);
    });
  }
}


const epochOf = async (turn) => Number((await server('SELECT read_epoch FROM public.background_turn_commands_v1($1::uuid)', [turn]))[0].read_epoch);
const commandsOf = async (turn) => (await server(TURN_COMMANDS, [turn]))[0];
const pendingOf = async (m) => (await one('SELECT pending_state AS s FROM public.memory_retrieval_profiles WHERE memory_id = $1', [m.id ?? m]))?.s ?? null;
/** One claim; a stretch of another scenario's person is never due here (each scenario commits what it made due). */
const claim3 = async (u, accumulated = 6, budget = 6000) => (await server(CLAIM3, [QUIET_MS, LEASE_MS, accumulated, budget])).filter((r) => r.user_id === u);
const complete3 = async (g, formation) => (await server(COMPLETE3, [g.episode_id, g.attempt, JSON.stringify(formation), JSON.stringify({ keys: [], pictureDrop: [], pictureAdd: [] })]))[0].answer;

// ------------------------------------------------------------------------------------------------------------------- C0
async function catalogue(report) {
  await section(report, 'C0 catalogue: the five commands (definer, postgres, pinned, service_role only); every internal executable by no application role; earlier versions untouched; the parts relation inlinable; one formation writer', async () => {
    const fns = await rows(`SELECT p.proname AS f, p.prosecdef AS d, pg_get_userbyid(p.proowner) AS o, p.proconfig AS cfg,
      has_function_privilege('service_role', p.oid, 'EXECUTE') AS s, has_function_privilege('authenticated', p.oid, 'EXECUTE') AS au, has_function_privilege('anon', p.oid, 'EXECUTE') AS an
      FROM pg_proc p WHERE p.pronamespace = 'public'::regnamespace AND p.proname = ANY ($1::text[]) ORDER BY 1`, [COMMANDS]);
    assert.deepEqual(fns.map((f) => [f.f, f.d, f.o, f.cfg, f.s, f.au, f.an]), sorted(COMMANDS).map((f) => [f, true, 'postgres', ['search_path=""'], true, false, false]));
    assert.equal(await count(`SELECT count(*) FROM pg_proc p CROSS JOIN pg_roles r WHERE r.rolname IN ('anon', 'authenticated', 'service_role')
      AND ((p.pronamespace = 'public'::regnamespace AND p.proname = ANY ($1::text[])) OR p.pronamespace = 'cognition_private'::regnamespace)
      AND has_function_privilege(r.rolname, p.oid, 'EXECUTE')`, [INTERNALS]), 0, 'no application role executes an internal');
    assert.equal(await count("SELECT count(*) FROM pg_proc p WHERE p.pronamespace = 'public'::regnamespace AND p.proname = ANY ($1::text[])", [INTERNALS]), INTERNALS.length);
    // The earlier versions stand, with their own bounds.
    assert.match((await one("SELECT prosrc AS s FROM pg_proc WHERE proname = 'complete_post_response_personal_capture_v4'")).s, /item_count > 6 OR index_count > 4 OR forget_count > 3 OR correct_count > 2/u);
    for (const name of ['complete_post_response_personal_capture_v7', 'complete_post_response_knowledge_formation_v2', 'background_known_memories_v3',
      'server_claim_formation_episode_v2', 'server_complete_formation_episode_v2']) {
      assert.ok(!/0291/u.test((await one("SELECT prosrc AS s FROM pg_proc WHERE proname = $1", [name])).s), `${name} is as its own migration wrote it`);
    }
    // No cognitive limit survives in the write: its text is v4's with the declared substitutions.
    const write = (await one("SELECT prosrc AS s FROM pg_proc WHERE proname = 'complete_post_response_personal_capture_write_v8'")).s;
    for (const old of [/> 280/u, /15 days/u, /item_count > 6\b/u, /EXIT WHEN command_turn/u, /> 64\)/u]) assert.ok(!old.test(write), `${old} is gone`);
    assert.match(write, /forget_count > 3/u, 'a capture still forgets at most three Memories');
    assert.equal(await count(`SELECT count(*) FROM pg_proc WHERE oid = 'cognition_private.knowledge_text_parts_v1(text,text)'::regprocedure
      AND NOT prosecdef AND proconfig IS NULL AND prolang = (SELECT oid FROM pg_language WHERE lanname = 'sql')`), 1, 'the parts relation stays inlinable SQL');
    assert.equal(await count("SELECT count(*) FROM pg_proc p WHERE position('set_config(''qandeel.knowledge_formation_writer'', ''FORMATION''' IN p.prosrc) > 0"), 1, 'one formation writer');
    for (const role of ['anon', 'authenticated']) {
      await q(`SET ROLE ${role}`);
      try {
        await assert.rejects(q(V8, [...captureArgs(randomUUID(), []), JSON.stringify(lineageOf()), 1]), (e) => e.code === '42501');
        await assert.rejects(q(KNOWN4, [randomUUID(), [], [], 6000]), (e) => e.code === '42501');
        await assert.rejects(q(CLAIM3, [QUIET_MS, LEASE_MS, 6, 6000]), (e) => e.code === '42501');
      } finally { await q('RESET ROLE'); }
    }
  });
}

// ------------------------------------------------------------------------------------------------------------------- F1
async function freedom(report) {
  await section(report, 'F1 what a message says is kept whole: twelve facts, a statement of thousands of characters with every term, a passing state with no end, with a far end and of someone else, a passing correction, importance as judged', async () => {
    const P = await world();
    const many = Array.from({ length: 12 }, newMemory);
    const long = { ...newMemory(), content: `${longText(5200)} والعلامة الأخيرة زمردة.`, importance: 0.9, terms: Array.from({ length: 300 }, (_, i) => `كلمة${i}`) };
    const passing = { ...newMemory(), type: 'TEMPORARY_STATE', temporal: 'TEMPORARY' };
    const labelled = { ...newMemory(), type: 'PERSONAL_FACT', temporal: 'TEMPORARY', importance: 0.3 };
    const far = { ...newMemory(), type: 'TEMPORARY_STATE', temporal: 'TEMPORARY', expires: new Date(Date.now() + 90 * 86400000).toISOString() };
    const theirs = { ...newMemory(), type: 'TEMPORARY_STATE', temporal: 'TEMPORARY', subject: 'OTHER', name: 'سلمى', relation: 'أختي' };
    const theirsFar = { ...newMemory(), type: 'TEMPORARY_STATE', temporal: 'TEMPORARY', subject: 'OTHER', relation: 'جاري', expires: new Date(Date.now() + 30 * 86400000).toISOString() };
    const all = [...many, long, passing, labelled, far, theirs, theirsFar];
    const e = await capture(P.u, P.S, all);
    assert.equal(await memoriesOf(P.u), all.length, 'every fact of the message is written');
    const stored = await one('SELECT content, importance FROM public.memories WHERE id = $1', [long.id]);
    assert.deepEqual([stored.content, stored.importance], [long.content, 0.9], 'the long statement is stored whole, with its judged importance');
    assert.equal(await count('SELECT count(*) FROM public.memory_retrieval_terms WHERE memory_id = $1', [long.id]), long.terms.length, 'and found by every one of its terms');
    assert.deepEqual(await rows('SELECT m.id, m.type, p.temporal, m.expires_at IS NULL AS open FROM public.memories m JOIN public.memory_retrieval_profiles p ON p.memory_id = m.id WHERE m.id = ANY ($1::uuid[]) ORDER BY array_position($1::uuid[], m.id)',
      [ids([passing, labelled, far, theirs, theirsFar])]),
    [{ id: passing.id, type: 'TEMPORARY_STATE', temporal: 'TEMPORARY', open: true }, { id: labelled.id, type: 'PERSONAL_FACT', temporal: 'TEMPORARY', open: true },
      { id: far.id, type: 'TEMPORARY_STATE', temporal: 'TEMPORARY', open: false }, { id: theirs.id, type: 'TEMPORARY_STATE', temporal: 'TEMPORARY', open: true },
      { id: theirsFar.id, type: 'TEMPORARY_STATE', temporal: 'TEMPORARY', open: false }], 'a passing state needs no end, may have a far one, and may be someone else\'s');
    const result = (await one("SELECT result_code AS c, result_payload AS p FROM public.post_response_intelligence_effects WHERE execution_id = $1 AND effect_key = 'UNDERSTANDING_CAPTURE_PROVIDER'", [e.x]));
    assert.deepEqual([result.c, result.p.memoryIds.length], ['UNDERSTANDING_RECORDED', all.length], 'the typed result names every one');
    const now = newMemory();
    await capture(P.u, P.S, [], { correct: [{ old: many[0].id, ...now, type: 'TEMPORARY_STATE', temporal: 'TEMPORARY' }] });
    assert.deepEqual([await statusOf(many[0]), await one('SELECT m.type, p.temporal FROM public.memories m JOIN public.memory_retrieval_profiles p ON p.memory_id = m.id WHERE m.id = $1', [now.id])],
      ['SUPERSEDED', { type: 'TEMPORARY_STATE', temporal: 'TEMPORARY' }], 'a correction may be a passing state');
    // More than two corrections in one message.
    const fixes = many.slice(1, 5).map((m) => ({ old: m.id, ...newMemory() }));
    await capture(P.u, P.S, [], { correct: fixes, ended: ids(many.slice(5, 9)) });
    assert.deepEqual((await rows('SELECT DISTINCT status AS s FROM public.memories WHERE id = ANY ($1::uuid[])', [ids(many.slice(1, 5))])).map((r) => r.s), ['SUPERSEDED'], 'four corrections in one message');
    evidence.F1 = { facts: all.length, longest: [...long.content].length, terms: 300 };
  });

  await section(report, 'F2 the protections stand: a fourth forget, an end on what does not pass, a slot on someone else\'s fact, an over-long payload, a foreign target and a malformed lineage refuse the WHOLE command; an unclaimed effect answers NO_OP', async () => {
    const P = await world();
    const O = await world();
    const known = Array.from({ length: 4 }, newMemory);
    await capture(P.u, P.S, known);
    const theirs = newMemory();
    await capture(O.u, O.S, [theirs]);
    const e = await execution(P.u, P.S);
    const before = await memoriesOf(P.u);
    const invalid = (list, o) => refused(() => v8(e.x, list, o), 'INVALID_UNDERSTANDING_CAPTURE');
    await invalid([newMemory()], { forget: ids(known) });
    await invalid([{ ...newMemory(), expires: new Date(Date.now() + 86400000).toISOString() }]);
    await invalid([{ ...newMemory(), subject: 'OTHER', relation: 'جاري', slot: 'RESIDENCE' }]);
    await invalid([{ ...newMemory(), content: 'ا'.repeat(20001) }]);
    await refused(() => v8(e.x, [newMemory()], { lineage: { sources: [] } }), 'INVALID_CAPTURE_LINEAGE');
    const citing = newMemory();
    await refused(() => v8(e.x, [citing], { lineage: lineageOf({ sources: [cites(citing, [], [theirs])] }) }), 'CAPTURE_SOURCE_UNAVAILABLE');
    assert.deepEqual([await memoriesOf(P.u), await effectOf(e.x)], [before, 'CLAIMED'], 'nothing was written and the effect is still claimed');
    // Another person's Memory is neither forgotten, ended nor corrected.
    assert.equal(await v8(e.x, [], { forget: [theirs.id] }), 'COMPLETED');
    assert.equal(await statusOf(theirs), 'ACTIVE', 'isolation');
    assert.equal(await v8(e.x, [newMemory()]), 'NO_OP', 'the effect is no longer claimed');
    await finish(e.x);
    evidence.F2 = { refused: 6 };
  });

  await section(report, 'F3 a turn that also held an executed memory command keeps its other knowledge; what the command withdrew does not come back under any type, a FORGET included; only an EXECUTED command is reported', async () => {
    const P = await world();
    const [old, keep] = [newMemory(), newMemory()];
    await capture(P.u, P.S, [old]);
    const plain = await execution(P.u, P.S);
    assert.deepEqual(await commandsOf(plain.turn), { memory_command: null, preference_changed: false }, 'a turn that executed nothing');
    await finish(plain.x);
    // The foreground's disabling, by the product's own command shape (superuser: the row 0152's command writes, and its effect).
    const e = await execution(P.u, P.S, async (turn) => {
      await q("UPDATE public.memories SET status = 'DISABLED' WHERE id = $1", [old.id]);
      await q(`INSERT INTO public.memory_control_commands (id, user_id, session_id, source_turn_id, kind, outcome, target_memory_id) VALUES (gen_random_uuid(), $1, $2, $3, 'DISABLE', 'DISABLED', $4)`, [P.u, P.S, turn, old.id]);
    });
    assert.deepEqual(await commandsOf(e.turn), { memory_command: 'DISABLE', preference_changed: false }, 'the executed command, by its record');
    const back = { ...newMemory(), content: old.content, type: 'GOAL' };
    assert.equal(await v8(e.x, [keep, back]), 'COMPLETED');
    await finish(e.x);
    assert.deepEqual([await statusOf(keep), await statusOf(back)], ['ACTIVE', undefined], 'the other knowledge is kept; the withdrawn words are not brought back');
    // A FORGET moves the person's consent epoch (0249): the message that asked for it still carries the rest of what it says, and
    // only a reading that began after the deletion may land it (1.7).
    const gone = await execution(P.u, P.S, async (turn) => {
      await q("UPDATE public.memories SET status = 'DELETED' WHERE id = $1", [keep.id]);
      await q(`INSERT INTO public.memory_control_commands (id, user_id, session_id, source_turn_id, kind, outcome, target_memory_id) VALUES (gen_random_uuid(), $1, $2, $3, 'FORGET', 'FORGOTTEN', $4)`, [P.u, P.S, turn, keep.id]);
    });
    assert.deepEqual(await commandsOf(gone.turn), { memory_command: 'FORGET', preference_changed: false });
    // The worker's own first question (0236's precheck, unchanged) and the one that lets this message's capture alone begin.
    assert.deepEqual([await precheck(P.u, gone.turn), await mayBegin(P.u, gone.turn), await mayBegin(P.u, e.turn), await mayBegin(randomUUID(), gone.turn)],
      ['DISCARD_CONSENT_CHANGED', true, false, false], 'only the message that asked, only for its own person');
    const [fresh, again, now] = [newMemory(), { ...newMemory(), content: keep.content, type: 'GOAL' }, await epochOf(gone.turn)];
    for (const [readEpoch, why] of [[undefined, 'a reading that names no epoch'], [now - 1, 'a reading that began before the deletion']]) {
      await assert.rejects(v8(gone.x, [fresh], { lineage: lineageOf(readEpoch ? { readEpoch } : {}) }), (x) => x.code === 'PT409', why);
    }
    for (const readEpoch of [0, null, '3', 1.5]) await refused(v8(gone.x, [fresh], { lineage: lineageOf({ readEpoch }) }), 'INVALID_CAPTURE_LINEAGE');
    assert.equal(await v8(gone.x, [fresh, again], { lineage: lineageOf({ readEpoch: now }) }), 'COMPLETED');
    await finish(gone.x);
    assert.deepEqual([await statusOf(fresh), await statusOf(again), await statusOf(keep)], ['ACTIVE', undefined, 'DELETED'], 'the rest is kept; the forgotten words are not brought back');
    // A preference the turn's own finalization changed: both carry the transaction's instant.
    const p = await execution(P.u, P.S, (turn) => q(`INSERT INTO public.interaction_preferences (user_id, reply_length, version, updated_at)
      SELECT user_id, 'ALWAYS_BRIEF', 1, completed_at FROM public.conversation_turns WHERE id = $1`, [turn]));
    assert.deepEqual(await commandsOf(p.turn), { memory_command: null, preference_changed: true });
    await finish(p.x);
    const n = await execution(P.u, P.S);
    assert.deepEqual(await commandsOf(n.turn), { memory_command: null, preference_changed: false }, 'the next turn changed none');
    await finish(n.x);
    await assert.rejects(server(TURN_COMMANDS, [n.turn]), (x) => x.code === '42501', 'only for a RUNNING execution\'s own turn');
    evidence.F3 = { kept: 2, suppressed: 2 };
  });

  await section(report, 'Z1 cognitive freedom in SQL: every numeric limit in the live text of the commands this path runs, inherited ones included, is registered with its disposition; the removed ones are absent', async () => {
    const found = {};
    for (const p of await rows(`SELECT n.nspname || '.' || p.proname AS name, p.prosrc AS body FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
        WHERE n.nspname || '.' || p.proname = ANY ($1::text[]) ORDER BY 1`, [Object.keys(SQL_REGISTER.functions)])) {
      assert.ok(!(p.name in found), `${p.name} has one definition`);
      found[p.name] = [...new Set(limitsOf(p.body))].sort();
    }
    assert.deepEqual(found, Object.fromEntries(Object.entries(SQL_REGISTER.functions).map(([k, v]) => [k, Object.keys(v).sort()])));
    for (const [name, limits] of Object.entries(SQL_REGISTER.functions)) for (const [text, disposition] of Object.entries(limits)) assert.match(disposition, /^(?:PROTECTION|RESOURCE_BUDGET|TECHNICAL|STORE_SIZE): \S/u, `${name}: ${text}`);
    const write = (await one("SELECT prosrc AS s FROM pg_proc WHERE proname = 'complete_post_response_personal_capture_write_v8'")).s;
    for (const removed of [/item_count > 6\b/u, /correct_count > 2\b/u, /> 280\b/u, /interval '15 days'/u, /EXIT WHEN command_turn/u]) assert.doesNotMatch(write, removed);
    // CONTROL: the older version still carries them, so their absence above is seen by the same reading.
    const older = limitsOf((await one("SELECT prosrc AS s FROM pg_proc WHERE proname = 'complete_post_response_personal_capture_v4'")).s);
    assert.ok(older.some((l) => l.includes('> 280')) && older.some((l) => l.includes('item_count > 6')));
    evidence.Z1 = { functions: Object.keys(found).length, limits: Object.values(found).flat().length };
  });

  await section(report, 'F5 a message of twelve facts: the compound statement it was first kept as is covered by all of them', async () => {
    const P = await world();
    const parts = Array.from({ length: 12 }, (_, i) => ({ ...newMemory(), content: `كلمة${i} شيء${i}` }));
    const compound = { id: randomUUID(), content: parts.map((p) => p.content).join(' و') };
    const e = await execution(P.u, P.S);
    await replica(async () => {
      await q("INSERT INTO public.memories (id, user_id, scope, type, content, source, confidence, importance, status) VALUES ($1, $2, 'USER', 'PERSONAL_FACT', $3, 'USER_STATED', 0.8, 0.6, 'ACTIVE')", [compound.id, P.u, compound.content]);
      await q("INSERT INTO public.memory_subject_attributions (memory_id, user_id, subject, basis, execution_id) VALUES ($1, $2, 'SELF', 'FIRST_PERSON_CAPTURE', $3)", [compound.id, P.u, e.x]);
    });
    assert.equal(await v8(e.x, parts), 'COMPLETED');
    assert.deepEqual((await one('SELECT covering_memory_ids AS c FROM public.memory_compound_coverages WHERE compound_memory_id = $1', [compound.id]))?.c, ids(parts));
    await finish(e.x);
  });

  await section(report, 'F4 the exception is only the deletion asked for in the SAME message, only for this turn\'s own Memories: any other act of the person keeps the whole refusal', async () => {
    const P = await world();
    const [asked, other, mine] = [newMemory(), newMemory(), newMemory()];
    await capture(P.u, P.S, [asked, other]);
    const forget = async (turn, m) => {
      await q("UPDATE public.memories SET status = 'DELETED' WHERE id = $1", [m.id]);
      await q(`INSERT INTO public.memory_control_commands (id, user_id, session_id, source_turn_id, kind, outcome, target_memory_id) VALUES (gen_random_uuid(), $1, $2, $3, 'FORGET', 'FORGOTTEN', $4)`, [P.u, P.S, turn, m.id]);
    };
    const e = await execution(P.u, P.S, (turn) => forget(turn, asked));
    assert.equal(await mayBegin(P.u, e.turn), true);
    const current = async () => ({ lineage: lineageOf({ readEpoch: await epochOf(e.turn) }) });
    // Only the tables that hold a Memory: a Reading or a Thread of the same turn stays refused, and so does another execution's write.
    const exempt = async (relation, owner = `${e.x}:1`, sources = [e.turn]) => {
      let answer;
      await control(async () => {
        await q("SELECT set_config('qandeel.capture_read_epoch', $1, true)", [String((await one('SELECT epoch FROM cognition_private.consent_heads WHERE user_id = $1', [P.u])).epoch)]);
        answer = (await one('SELECT cognition_private.own_forget_capture_v1($1, $2, $3, $4::uuid[]) AS ok', [P.u, owner, relation, sources])).ok;
      });
      return answer;
    };
    assert.equal(await exempt('public.memories'), true);
    for (const relation of ['public.hypotheses', 'public.conversation_threads', 'public.memory_embeddings', 'cognition_private.understanding_revisions', 'cognition_private.knowledge_embeddings']) {
      assert.equal(await exempt(relation), false, relation);
    }
    assert.equal(await exempt('public.memories', `${randomUUID()}:1`), false, 'an execution that is not this one');
    assert.equal(await exempt('public.memories', `${e.x}:1`, [e.turn, randomUUID()]), false, 'another turn among the sources');
    // A second deletion, asked for elsewhere, while this message is read: refused, whatever epoch the reading names.
    const later = await execution(P.u, P.L, (turn) => forget(turn, other));
    await assert.rejects(async () => v8(e.x, [mine], await current()), (x) => x.code === 'PT409', 'another message\'s deletion');
    assert.equal(await mayBegin(P.u, e.turn), false, 'nor would its reading begin');
    await finish(later.x); await finish(e.x);
    // A withdrawal and a new consent: the message was never covered by it.
    const W = await world();
    const w = newMemory();
    await capture(W.u, W.S, [w]);
    const held = await execution(W.u, W.S, async (turn) => {
      await q("UPDATE public.memories SET status = 'DELETED' WHERE id = $1", [w.id]);
      await q(`INSERT INTO public.memory_control_commands (id, user_id, session_id, source_turn_id, kind, outcome, target_memory_id) VALUES (gen_random_uuid(), $1, $2, $3, 'FORGET', 'FORGOTTEN', $4)`, [W.u, W.S, turn, w.id]);
    });
    assert.equal((await server('SELECT outcome FROM public.server_withdraw_cognitive_consent_v1($1, $2)', [W.u, randomUUID()]))[0].outcome, 'WITHDRAWN');
    const epoch = async () => lineageOf({ readEpoch: await epochOf(held.turn) });
    await assert.rejects(async () => v8(held.x, [newMemory()], { lineage: await epoch() }), (x) => x.code === 'PT409', 'withdrawn');
    assert.equal(await mayBegin(W.u, held.turn), false, 'withdrawn: no reading begins');
    assert.equal((await server('SELECT outcome FROM public.server_grant_cognitive_consent_v1($1, $2, $3)', [W.u, randomUUID(), TEXT_VERSION]))[0].outcome, 'GRANTED');
    await assert.rejects(async () => v8(held.x, [newMemory()], { lineage: await epoch() }), (x) => x.code === 'PT409', 'consent given again later');
    assert.equal(await mayBegin(W.u, held.turn), false);
    assert.equal(await memoriesOf(W.u), 1);
    await finish(held.x);
    evidence.F4 = { refused: 10 };
  });
}

// ------------------------------------------------------------------------------------------------------------------- K1
async function known(report) {
  await section(report, 'K1 what the capture sees: more than forty when they fit; the reply\'s own Memories first, then what shares words with the message, then the latest; whole items within the token budget; never another person\'s; never by kind', async () => {
    const P = await world();
    const O = await world();
    const oldest = { ...newMemory(), terms: ['زمرد'] };
    const supplied = newMemory();
    await capture(P.u, P.S, [oldest]);
    await capture(P.u, P.S, [supplied]);
    const rest = Array.from({ length: 60 }, newMemory);
    for (let i = 0; i < 60; i += 20) await capture(P.u, P.S, rest.slice(i, i + 20));
    const long = { ...newMemory(), content: longText(3000) };
    await capture(P.u, P.S, [long]);
    const theirs = { ...newMemory(), terms: ['زمرد'] };
    await capture(O.u, O.S, [theirs]);
    const e = await execution(P.u, P.S);
    const see = async (suppliedIds, terms, budget) => (await server(KNOWN4, [e.turn, suppliedIds, terms, budget]));
    const all = await see([], [], 100000);
    assert.equal(all.length, 63, 'every current Memory, when they fit: no count');
    assert.equal(all.find((r) => r.memory_id === long.id).content, long.content, 'whole');
    const chosen = await see([supplied.id, theirs.id], ['زمرد'], 100000);
    assert.deepEqual(chosen.slice(0, 2).map((r) => r.memory_id), [supplied.id, oldest.id], 'the reply\'s own first, then what shares words with the message');
    assert.ok(!chosen.some((r) => r.memory_id === theirs.id), 'another person\'s Memory is never seen, even when named');
    const few = await see([supplied.id], ['زمرد'], 400);
    const cost = few.reduce((n, r) => n + Math.floor(Buffer.byteLength(r.content) / 3) + 40, 0);
    assert.ok(few.length >= 2 && cost <= 400, `within the budget (${cost})`);
    assert.ok(!few.some((r) => r.memory_id === long.id) && few.some((r) => rest.some((m) => m.id === r.memory_id)), 'an item that does not fit is passed over, not cut, and keeps no other out');
    await finish(e.x);
    evidence.K1 = { seen: all.length, small: few.length };
  });
}

// ------------------------------------------------------------------------------------------------------------------- E1
async function deeper(report) {
  await section(report, 'D1 the deeper pass while the conversation goes on: not at five new Memories, due at six; it stops before an exchange still being worked on; nothing is read twice; it opens a matter on the person\'s own and on someone else\'s Memory, and closes it later', async () => {
    const W = await world({ READING_FORMATION: 'ACTIVE', PICTURE: 'ACTIVE' });
    const five = Array.from({ length: 4 }, newMemory);
    const other = { ...newMemory(), subject: 'OTHER', relation: 'أختي' };
    await capture(W.u, W.L, [...five, other]);
    assert.deepEqual(await claim3(W.u), [], 'five new Memories and no pause: not due');
    const sixth = newMemory();
    await capture(W.u, W.L, [sixth]);
    // An exchange still being worked on: what it writes later may never fall behind the watermark.
    const working = await execution(W.u, W.L);
    const [g] = await claim3(W.u);
    assert.equal(g.session_id, W.L, 'due at six, in the middle of the conversation');
    assert.deepEqual(sorted(g.material.formed.map((m) => m.id)), sorted(ids([...five, other, sixth])));
    assert.deepEqual([g.material.formed.find((m) => m.id === other.id).evidence, g.material.formed.find((m) => m.id === sixth.id).evidence], [await sharedCorrections0315Applied(rows), true], 'what a Reading may rest on is marked');
    assert.match(g.material.formed[0].said, /^\d{4}-\d{2}-\d{2}$/u, 'dated');
    assert.equal(await complete3(g, { ...formationOf(), pendingOpen: [sixth.id, other.id] }), 'COMPLETED');
    assert.deepEqual([await pendingOf(sixth), await pendingOf(other), await pendingOf(five[0])], ['OPEN', 'OPEN', null], 'matters opened, on the person\'s own and on someone else\'s');
    assert.equal(await complete3(g, formationOf()), 'NO_OP', 'committed once');
    const late = newMemory();
    assert.equal(await v8(working.x, [late]), 'COMPLETED');
    await finish(working.x);
    assert.deepEqual(await claim3(W.u), [], 'one new Memory, no pause: not due');
    const more = Array.from({ length: 5 }, newMemory);
    await capture(W.u, W.L, more);
    const [h] = await claim3(W.u);
    assert.deepEqual(sorted(h.material.formed.map((m) => m.id)), sorted(ids([late, ...more])), 'the late one is read, and nothing is read twice');
    assert.deepEqual(sorted(h.material.known.slice(0, 2).map((m) => m.id)), sorted([sixth.id, other.id]), 'open matters come first in what was known');
    const known0 = five[0];
    assert.equal(await complete3(h, { ...formationOf(), pendingOpen: [known0.id], pendingResolved: [sixth.id], pendingDropped: [other.id] }), 'COMPLETED');
    assert.deepEqual([await pendingOf(known0), await pendingOf(sixth), await pendingOf(other)], ['OPEN', 'RESOLVED', 'DROPPED'], 'a matter may open on something known before, and closes');
    evidence.D1 = { due_at: 6 };
  });

  await section(report, 'D2 at a pause one new Memory is enough; a long stretch is read in parts by budget and wholly; the known part is not forty items; LEGACY and another person get nothing; a foreign Memory never opens', async () => {
    const W = await world({ READING_FORMATION: 'ACTIVE' });
    const L = await world();
    const only = newMemory();
    await quiet(W, [only]);
    await quiet(L, [newMemory()]);
    const [g] = await claim3(W.u);
    assert.deepEqual(g.material.formed.map((m) => m.id), [only.id], 'one Memory at a pause');
    const theirs = newMemory();
    await capture(L.u, L.S, [theirs]);
    assert.equal(await complete3(g, { ...formationOf(), pendingOpen: [only.id, theirs.id] }), 'COMPLETED');
    assert.deepEqual([await pendingOf(only), await pendingOf(theirs)], ['OPEN', null], 'another person\'s Memory opens nothing');
    assert.deepEqual(await claim3(L.u), [], 'a person whose READING_FORMATION is not ACTIVE is never offered');
    const parts = [];
    for (let i = 0; i < 4; i += 1) { const m = { ...newMemory(), content: longText(1500) }; parts.push(m); await quiet(W, [m]); }
    const readParts = [];
    for (let i = 0; i < 6; i += 1) {
      const [p] = await claim3(W.u, 6, 1100);
      if (!p) break;
      readParts.push(p.material.formed.map((m) => m.id));
      assert.equal(await complete3(p, formationOf()), 'COMPLETED');
    }
    assert.ok(readParts.length > 1, 'the stretch was read in parts');
    assert.deepEqual(readParts.flat(), ids(parts), 'every Memory once, in order');
    const W2 = await world({ READING_FORMATION: 'ACTIVE' });
    const known = Array.from({ length: 50 }, newMemory);
    await quiet(W2, known);
    assert.equal(await complete3((await claim3(W2.u, 6, 100000))[0], formationOf()), 'COMPLETED');
    await quiet(W2, [newMemory()]);
    assert.equal((await claim3(W2.u, 6, 100000))[0].material.known.length, 50, 'what was known is not cut at forty');
    for (const bad of [[1, LEASE_MS, 6, 6000], [QUIET_MS, 1, 6, 6000], [QUIET_MS, LEASE_MS, 0, 6000], [QUIET_MS, LEASE_MS, 6, 1]]) {
      await refused(() => server(CLAIM3, bad), 'COGNITION_REQUEST_INVALID');
    }
    evidence.D2 = { parts: readParts.length, known: 50 };
  });

  await section(report, 'D3 a new understanding may rest on anything the person said, not on their 64 newest Memories; whose words they are still decides; the older evidence path keeps its window', async () => {
    const W = await world({ READING_FORMATION: 'ACTIVE' });
    const [first, sister] = [newMemory(), { ...newMemory(), subject: 'OTHER', name: 'سارة' }];
    await quiet(W, [first, sister]);
    for (let i = 0; i < 4; i += 1) await quiet(W, Array.from({ length: 20 }, newMemory));
    assert.equal(await complete3((await claim3(W.u, 6, 100000))[0], formationOf()), 'COMPLETED');
    const last = newMemory();
    await quiet(W, [last]);
    const windowed = (await rows('SELECT memory_id AS id FROM public.canonical_eligible_memory_ids_v1($1, CURRENT_TIMESTAMP)', [W.u])).map((r) => r.id);
    assert.ok(windowed.length === 64 && !windowed.includes(first.id), 'the older path still sees its 64 newest');
    const [g] = await claim3(W.u, 6, 100000);
    const evidenceOf = (id) => [...g.material.known, ...g.material.formed].find((m) => m.id === id)?.evidence;
    assert.deepEqual([evidenceOf(first.id), evidenceOf(last.id), evidenceOf(sister.id)], [true, true, await sharedCorrections0315Applied(rows)], 'the first thing they said is evidence; what they told of someone else is since 0315');
    const reading = (supporting) => ({ id: randomUUID(), statement: 'قراءة اصطناعية للاختبار', type: 'INTERPRETIVE', domain: 'GENERAL', supporting, contradicting: [] });
    const [across, borrowed] = [reading([last.id, first.id]), reading([last.id, sister.id])];
    assert.equal(await complete3(g, { ...formationOf(), readings: [across, borrowed] }), 'COMPLETED');
    assert.deepEqual(await rows('SELECT id, status, supporting_evidence_ids AS s FROM public.hypotheses WHERE user_id = $1 ORDER BY id = $2 DESC', [W.u, across.id]),
      [{ id: across.id, status: 'ACTIVE', s: [`memory:${last.id}`, `memory:${first.id}`] },
        ...(await sharedCorrections0315Applied(rows) ? [{ id: borrowed.id, status: 'ACTIVE', s: [`memory:${last.id}`, `memory:${sister.id}`] }] : [])], 'formed across the whole time; on what they told of someone else since 0315');
    await assert.rejects(q("SELECT * FROM public.background_attach_hypothesis_evidence_v1($1, $2, $3, 'CONTRADICTING')", [W.u, across.id, `memory:${sister.id}`]), (e) => e.code === '22023');
    // Pending matters: any number at once, old or new, the person's or someone else's; closed only where one is open.
    const everyone = (await rows("SELECT id FROM public.memories WHERE user_id = $1 AND status = 'ACTIVE' ORDER BY id", [W.u])).map((r) => r.id);
    await quiet(W, [newMemory()]);
    assert.equal(await complete3((await claim3(W.u, 6, 100000))[0], { ...formationOf(), pendingOpen: everyone }), 'COMPLETED');
    assert.equal(await count("SELECT count(*) FROM public.memory_retrieval_profiles WHERE user_id = $1 AND pending_state = 'OPEN'", [W.u]), everyone.length, 'every matter it named is open');
    evidence.D3 = { memories: 83, pendingOpened: everyone.length };
  });
}

// ------------------------------------------------------------------------------------------------------------------- I1
async function indexing(report) {
  await section(report, 'I1 full-meaning indexing: a long statement is offered in parts that cover all of it, each an entry of the SAME item; a meaning that lives only in its last part finds it, once; a short one is one entry as before; a changed text\'s parts go, the item\'s deletion takes them all', async () => {
    const P = await world({ RETRIEVAL: 'ACTIVE' });
    const tail = 'والعلامة الأخيرة زمردة خضراء';
    const long = { ...newMemory(), content: `${longText(9000)} ${tail}.` };
    const short = newMemory();
    await capture(P.u, P.S, [long, short]);
    const work = await server(WORK, [P.u, 'RETRIEVAL', MODEL, DIMS, 64]);
    const longWork = work.filter((w) => w.item_id === long.id);
    const shortWork = work.filter((w) => w.item_id === short.id);
    assert.ok(longWork.length >= 5 && longWork.every((w) => Buffer.byteLength(w.embedding_text) <= 8000), 'parts, each within the embedding input');
    assert.equal(shortWork.length, 1, 'a short statement is one entry');
    const whole = (await one("SELECT embedding_text AS t FROM cognition_private.knowledge_items_v1($1, 'MEMORY_ITEM', $2)", [P.u, long.id])).t;
    let at = 0;
    for (const w of longWork) { const i = whole.indexOf(w.embedding_text); assert.ok(i >= 0 && i <= at, 'no gap between parts'); at = Math.max(at, i + w.embedding_text.length); }
    assert.equal(at, whole.length, 'the parts cover the whole statement');
    assert.ok(longWork.at(-1).embedding_text.includes(tail) && !longWork[0].embedding_text.includes(tail));
    const epoch = Number((await server('SELECT epoch FROM public.server_cognition_begin_v1($1)', [P.u]))[0].epoch);
    const record = async (item, sha, vector) => (await server(RECORD, [P.u, 'RETRIEVAL', epoch, 'MEMORY_ITEM', item.id, MODEL, DIMS, sha, vector]))[0].outcome;
    // The last part lies on the query's axis; every other part is far from it.
    for (const [i, w] of longWork.entries()) await record(long, w.content_sha256, axis(i === longWork.length - 1 ? 0 : 5 + i));
    await record(short, shortWork[0].content_sha256, axis(3));
    const entries = () => count('SELECT count(*) FROM cognition_private.knowledge_embeddings WHERE user_id = $1 AND memory_id = $2', [P.u, long.id]);
    assert.equal(await entries(), longWork.length, 'every part stands beside the others');
    assert.equal(await record(long, '0'.repeat(64), axis(0)), 'STALE', 'a digest of no current part is refused');
    assert.deepEqual((await server(WORK, [P.u, 'RETRIEVAL', MODEL, DIMS, 64])).length, 0, 'nothing is left to index');
    const found = await server(SEARCH, [P.u, 'RETRIEVAL', [], axis(0), MODEL, DIMS, null, null, null, null, 32]);
    assert.equal(found[0]?.item_id, long.id, 'found by a meaning that lives only in its last part');
    assert.equal(found.filter((r) => r.item_id === long.id).length, 1, 'and returned once');
    // CONTROL: with the last part's entry gone the same question no longer ranks it by meaning.
    await control(async () => {
      await q("SET LOCAL session_replication_role = 'replica'");
      await q('DELETE FROM cognition_private.knowledge_embeddings WHERE memory_id = $1 AND content_sha256 = $2', [long.id, longWork.at(-1).content_sha256]);
      const without = (await q(SEARCH, [P.u, 'RETRIEVAL', [], axis(0), MODEL, DIMS, null, null, null, null, 32])).rows;
      assert.ok(!without.some((r) => r.item_id === long.id && Number(r.semantic_similarity ?? 0) > 0.9), 'CONTROL: the last part is what found it');
    });
    const O = await world({ RETRIEVAL: 'ACTIVE' });
    assert.deepEqual(await server(SEARCH, [O.u, 'RETRIEVAL', [], axis(0), MODEL, DIMS, null, null, null, null, 32]), [], 'isolation');
    // Two identical parts are one entry and no error.
    const twice = { ...newMemory(), content: `${'ab'.repeat(6000)}.` };
    await capture(P.u, P.S, [twice]);
    for (const w of (await server(WORK, [P.u, 'RETRIEVAL', MODEL, DIMS, 64])).filter((x) => x.item_id === twice.id)) await record(twice, w.content_sha256, axis(9));
    assert.equal((await server(WORK, [P.u, 'RETRIEVAL', MODEL, DIMS, 64])).length, 0);
    await capture(P.u, P.S, [], { forget: [long.id] });
    const run = (await one("SELECT id FROM cognition_private.erasure_runs WHERE user_id = $1 AND origin = 'OWNER_DELETION' AND subject_kind = 'MEMORY' AND subject_id = $2", [P.u, long.id])).id;
    assert.ok(!(await server(SEARCH, [P.u, 'RETRIEVAL', [], axis(0), MODEL, DIMS, null, null, null, null, 32])).some((r) => r.item_id === long.id), 'forgotten: not found at once');
    await eraseToEnd(run);
    assert.equal(await entries(), 0, 'and every part goes with it');
    evidence.I1 = { parts: longWork.length };
  });
}

runVerifier('0291', async (setStage) => {
  await a.connect();
  await q("SET lock_timeout = '20s'");
  await q("SET statement_timeout = '120s'");
  assert.equal(await count('SELECT count(*) FROM cognition_private.consent_texts'), 0, 'the verifier runs on a database whose catalogue is empty');
  const report = createScenarioReport('0291', {
    query: q,
    restore: async () => { await q('ROLLBACK').catch(() => undefined); await q('RESET ROLE').catch(() => undefined); },
  });
  setStage('catalogue'); await catalogue(report);
  setStage('freedom'); await freedom(report);
  setStage('known'); await known(report);
  setStage('deeper'); await deeper(report);
  setStage('indexing'); await indexing(report);
  setStage('account');
  await section(report, 'E1 the account erasure leaves nothing of the person', async () => {
    const people = committedUsers.length;
    await erase(); await removeText();
    evidence.E1 = { people };
  });
  report.print();
  console.log(`0291 EVIDENCE ${JSON.stringify(evidence)}`);
  report.assertAllPassed();
}, async () => {
  try {
    await q('ROLLBACK').catch(() => undefined);
    await q('RESET ROLE').catch(() => undefined);
    await erase('cleanup'); await removeText();
  } finally {
    await a.end().catch(() => undefined);
  }
});
