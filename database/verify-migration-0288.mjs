// Real-PostgreSQL verifier for migration 0288 (INTEL-SEMANTIC-REVIEW-01, ARC 2 / Stage 4, Step 2: Personal Knowledge
// Formation and Evolution): the ONE atomic formation commit, its marker / admission and the pending-matter facet of a
// Memory. Synthetic data only: no provider is called and no text of any real conversation exists in this file. Every
// call of the formation command is the product function exactly as the API calls it (service_role) on a real fixture: a
// person, a session, a turn, a RUNNING fenced execution at attempt 1 with MEMORY_WRITE and the capture effect claimed.
//
//   C0  catalogue: the formation command SECURITY DEFINER, owned by postgres, search_path pinned, executable by
//       service_role and by neither anon / authenticated / PUBLIC; the three cognition_private functions executable by no
//       application role; the three pending columns, their CHECK and the partial index; KNOWLEDGE_FORMATION in the closed
//       source vocabulary (constraint and transition core); exactly one function sets the marker
//   L1  LEGACY person (no activation row): COMPLETED; the Memory exactly as v6 writes it for a twin person; NO Reading, NO
//       pending state, NO KNOWLEDGE_FORMATION lifecycle row
//   A1  ACTIVE (READING_FORMATION): the Memory, its pending matter OPEN, and the new Reading - SYSTEM_GENERATED, ACTIVE,
//       scope CONVERSATION_SESSION:<session>, supported by that Memory, CANDIDATE -> ACTIVE by SYSTEM_GENERATION_ACTIVATION
//   A2  ACTIVE, a later execution: a move (the current version) appends a Memory created in the same call, records the
//       hypothesis_updates row and moves the standing to SUPPORTED by KNOWLEDGE_FORMATION; the first matter is RESOLVED
//   A3  ACTIVE, skip-not-fail: a stale move and a Reading citing a Memory that does not exist are each skipped whole; the
//       call is COMPLETED and its Memory stands; a pending matter is never opened on a Memory of an earlier execution
//   A4  ACTIVE: standing RETIRED by KNOWLEDGE_FORMATION; an open matter is DROPPED
//   N1  the legacy Reading writer is still stopped for the ACTIVE person: unmarked it is refused on the real insert path;
//       the marker admits READING_FORMATION tables only (never a HELD CONSOLIDATION table, never an INTERPRETATION table,
//       never another person, never a LEGACY / HELD person), and the marker does not survive the formation call
//   H1  HELD (READING_FORMATION): the formation part writes nothing; the Memory follows v6's own rules
//   S1  shape: a malformed p_formation raises 22023 INVALID_KNOWLEDGE_FORMATION and writes nothing (no Memory either)
//   F1  fence: a repeat for a completed execution and a wrong p_attempt answer NO_OP and write nothing
//   E1  the account erasure removes everything; nothing remains
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import process from 'node:process';
import pg from 'pg';
import { createScenarioReport } from './verifier-scenarios.mjs';
import { runVerifier } from './public-runtime-verifier-support.mjs';

const a = new pg.Client({ connectionString: process.env.DATABASE_URL });
const q = (sql, v = []) => a.query(sql, v);
const rows = async (sql, v = []) => (await a.query(sql, v)).rows;
const one = async (sql, v = []) => (await rows(sql, v))[0];
const count = async (sql, v = []) => Number((await one(`SELECT (${sql}) AS n`, v)).n);
const committedUsers = [];
const TEXT_VERSION = 'COGNITIVE_ANALYSIS_V9288';
const FORMATION = 'public.complete_post_response_knowledge_formation_v1';
const STOPPED = 'cognition_private.legacy_writer_stopped_v1';
const ADMITTED = 'cognition_private.formation_writer_admitted_v1';
const MARKER = "SELECT set_config('qandeel.knowledge_formation_writer', 'FORMATION', true)";
const evidence = {};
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
/** `work` inside a transaction that is always rolled back. */
async function control(work) {
  await q('BEGIN');
  try { return await work(); } finally { await q('ROLLBACK').catch(() => undefined); await q('RESET ROLE').catch(() => undefined); }
}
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
  "SELECT outcome FROM cognition_private.operator_set_activation_mode_v1($1, $2, $3, 'VERIFY_0288')", [u, responsibility, mode])).outcome, 'CHANGED');
/** A consenting person; `modes` are activation modes (none = LEGACY: no activation row at all). */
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
/** A completed turn of the session and its RUNNING, FENCED execution at attempt 1, both effects claimed (0249's fixture). */
async function execution(u, s) {
  const [turn, id] = [randomUUID(), randomUUID()];
  await q(`INSERT INTO public.conversation_turns (id, session_id, user_id, role, status, content, processing_path, routing_reason, completed_at)
           VALUES ($1, $2, $3, 'USER', 'COMPLETED', 'synthetic fixture turn', 'FAST', 'RUNTIME_ROUTING_V2_FAST_DEFAULT', clock_timestamp())`, [turn, s, u]);
  await q(`INSERT INTO public.post_response_intelligence_executions (id, event_id, user_id, session_id, source_turn_id, event_version, processing_path,
             safety_disposition, state, current_stage, attempt_count) VALUES ($1, $2, $3, $4, $5, '2.0', 'FAST', 'ALLOW', 'RUNNING', 'VERIFIER_0288', 1)`,
  [id, randomUUID(), u, s, turn]);
  await q('INSERT INTO public.post_response_intelligence_fenced_executions (execution_id) VALUES ($1)', [id]);
  for (const key of ['MEMORY_WRITE', 'UNDERSTANDING_CAPTURE_PROVIDER']) {
    assert.equal((await server('SELECT public.claim_post_response_intelligence_effect_v2($1, $2, 1) AS ok', [id, key]))[0].ok, true, `the fenced ${key} claim`);
  }
  return id;
}
const CAST = ['uuid[]', 'text[]', 'text[]', 'double precision[]', 'timestamptz[]', 'text[]', 'text[]', 'text[]', 'text[]', 'text[]', 'uuid[]', 'text[]', 'text[]',
  'uuid[]', 'text[]', 'uuid[]', 'uuid[]', 'uuid[]', 'uuid[]', 'uuid[]', 'text[]', 'text[]', 'double precision[]', 'text[]', 'text[]', 'text[]', 'text[]', 'uuid[]'];
const CAPTURE_PARAMS = `$1, ${CAST.map((t, i) => `$${i + 2}::${t}`).join(', ')}`;
const V6 = `SELECT public.complete_post_response_personal_capture_v6(${CAPTURE_PARAMS}, $30::integer) AS answer`;
const FORM = `SELECT ${FORMATION}(${CAPTURE_PARAMS}, $30::jsonb, $31::integer) AS answer`;
/** The 29 capture arguments: `memories` are new SELF Memories {id, content}; nothing else is commanded. */
const captureArgs = (x, memories) => [x, memories.map((m) => m.id), memories.map(() => 'PERSONAL_FACT'), memories.map((m) => m.content), memories.map(() => 0.65),
  memories.map(() => null), memories.map(() => null), memories.map(() => 'CURRENT'), memories.map(() => 'SELF'), memories.map(() => null), memories.map(() => null),
  [], [], [], [], [], [], [], [], [], [], [], [], [], [], [], [], [], []];
const newMemory = () => { serial += 1; return { id: randomUUID(), content: `حقيقة اصطناعية رقم ${serial} للاختبار.` }; };
const formationOf = (parts = {}) => ({ readings: [], moves: [], pendingOpen: [], pendingResolved: [], pendingDropped: [], ...parts });
const readingOf = (supporting, fields = {}) => {
  serial += 1;
  return { id: randomUUID(), statement: `قراءة اصطناعية رقم ${serial}`, type: 'BEHAVIORAL', domain: 'GENERAL', supporting, contradicting: [], ...fields };
};
/** The formation command as the API calls it. `formation` may be any JSON value (S1 passes malformed ones). */
const form = async (x, memories, formation, attempt = 1) =>
  (await server(FORM, [...captureArgs(x, memories), JSON.stringify(formation), attempt]))[0].answer;
const readingRow = (id) => one(`SELECT origin, status, scope, version, supporting_evidence_ids AS supporting, contradicting_evidence_ids AS contradicting
  FROM public.hypotheses WHERE id = $1`, [id]);
const transitionsOf = (id) => rows(`SELECT before_status AS "from", after_status AS "to", source, before_version AS v FROM public.hypothesis_lifecycle_transitions
  WHERE hypothesis_id = $1 ORDER BY after_version`, [id]);
const pendingOf = (id) => one(`SELECT pending_state AS state, pending_since IS NOT NULL AS since, pending_closed_at IS NOT NULL AS closed
  FROM public.memory_retrieval_profiles WHERE memory_id = $1`, [id]);
const memoryShape = (id) => one(`SELECT m.scope, m.type, m.source, m.confidence, m.importance, m.status, m.content,
    (SELECT jsonb_build_object('slot', p.slot, 'temporal', p.temporal, 'indexed', p.semantic_indexed, 'pending', p.pending_state) FROM public.memory_retrieval_profiles p WHERE p.memory_id = m.id) AS profile,
    (SELECT jsonb_agg(jsonb_build_array(s.subject, s.basis)) FROM public.memory_subject_attributions s WHERE s.memory_id = m.id) AS subjects
  FROM public.memories m WHERE m.id = $1`, [id]);
/** Everything the formation part can write for a person, counted. */
const formed = async (u) => one(`SELECT (SELECT count(*) FROM public.hypotheses WHERE user_id = $1)::int AS readings,
  (SELECT count(*) FROM public.hypothesis_updates WHERE user_id = $1)::int AS updates,
  (SELECT count(*) FROM public.hypothesis_lifecycle_transitions WHERE user_id = $1)::int AS transitions,
  (SELECT count(*) FROM public.hypothesis_lifecycle_transitions WHERE user_id = $1 AND source = 'KNOWLEDGE_FORMATION')::int AS formation,
  (SELECT count(*) FROM public.memory_retrieval_profiles WHERE user_id = $1 AND (pending_state IS NOT NULL OR pending_since IS NOT NULL))::int AS pending`, [u]);
const NOTHING_FORMED = { readings: 0, updates: 0, transitions: 0, formation: 0, pending: 0 };
const memoriesOf = (u) => count('SELECT count(*) FROM public.memories WHERE user_id = $1', [u]);
const effectOf = async (x) => (await one("SELECT state FROM public.post_response_intelligence_effects WHERE execution_id = $1 AND effect_key = 'UNDERSTANDING_CAPTURE_PROVIDER'", [x]))?.state;
const stopped = async (u, relation) => (await one(`SELECT ${STOPPED}($1, $2) AS s`, [u, relation])).s;
const admitted = async (u, relation) => (await one(`SELECT ${ADMITTED}($1, $2) AS s`, [u, relation])).s;

// ------------------------------------------------------------------------------------------------------------------- C0
async function catalogue(report) {
  await report.section('C0 catalogue: the command (definer, postgres, pinned, service_role only), the three internals, the pending facet, the source vocabulary, one marker writer', async () => {
    const fns = await rows(`SELECT p.oid::regprocedure::text AS f, p.pronargs AS n, p.prosecdef AS d, pg_get_userbyid(p.proowner) AS o, p.proconfig AS cfg,
      pg_get_function_result(p.oid) AS r, has_function_privilege('service_role', p.oid, 'EXECUTE') AS s, has_function_privilege('authenticated', p.oid, 'EXECUTE') AS au,
      has_function_privilege('anon', p.oid, 'EXECUTE') AS an,
      EXISTS (SELECT 1 FROM aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) x WHERE x.grantee = 0 AND x.privilege_type = 'EXECUTE') AS pub
      FROM pg_proc p WHERE p.pronamespace = 'public'::regnamespace AND p.proname = 'complete_post_response_knowledge_formation_v1'`);
    assert.equal(fns.length, 1, 'one formation command');
    const [f] = fns;
    assert.deepEqual([f.n, f.r, f.d, f.o, f.cfg, f.s, f.au, f.an, f.pub], [31, 'text', true, 'postgres', ['search_path=""'], true, false, false, false]);
    const v6 = (await one("SELECT pg_get_function_identity_arguments(p.oid) AS args FROM pg_proc p WHERE p.pronamespace = 'public'::regnamespace AND p.proname = 'complete_post_response_personal_capture_v6'")).args;
    const mine = (await one('SELECT pg_get_function_identity_arguments($1::regprocedure) AS args', [f.f])).args;
    assert.equal(mine, v6.replace(/, p_attempt integer$/u, ', p_formation jsonb, p_attempt integer'), 'v6\'s 29 parameters, then p_formation, then p_attempt');
    for (const fn of ['cognition_private.formation_writer_v1()', 'cognition_private.formation_active_v1(uuid)', 'cognition_private.formation_writer_admitted_v1(uuid,text)']) {
      const r = await one(`SELECT pg_get_userbyid(p.proowner) AS o, p.proconfig AS cfg, has_function_privilege('service_role', p.oid, 'EXECUTE') AS s,
        has_function_privilege('authenticated', p.oid, 'EXECUTE') AS au, has_function_privilege('anon', p.oid, 'EXECUTE') AS an,
        EXISTS (SELECT 1 FROM aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) x WHERE x.grantee = 0) AS pub FROM pg_proc p WHERE p.oid = $1::regprocedure`, [fn]);
      assert.deepEqual([r.o, r.cfg, r.s, r.au, r.an, r.pub], ['postgres', ['search_path=""'], false, false, false, false], `${fn}: owner-only`);
    }
    assert.deepEqual(await rows(`SELECT column_name AS c, data_type AS t, is_nullable AS n FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'memory_retrieval_profiles' AND column_name LIKE 'pending%' ORDER BY ordinal_position`), [
      { c: 'pending_state', t: 'text', n: 'YES' }, { c: 'pending_since', t: 'timestamp with time zone', n: 'YES' }, { c: 'pending_closed_at', t: 'timestamp with time zone', n: 'YES' }]);
    const check = (await one("SELECT pg_get_constraintdef(oid) AS d FROM pg_constraint WHERE conname = 'memory_retrieval_profiles_pending_check' AND conrelid = 'public.memory_retrieval_profiles'::regclass"))?.d;
    assert.match(check ?? '', /pending_state = 'OPEN'::text.*pending_closed_at IS NULL.*ARRAY\['RESOLVED'::text, 'DROPPED'::text\]/u, 'the pending CHECK');
    assert.match((await one("SELECT pg_get_indexdef('public.memory_retrieval_profiles_pending_open_idx'::regclass) AS d")).d, /\(user_id, pending_since\) WHERE \(pending_state = 'OPEN'::text\)/u);
    assert.match((await one("SELECT pg_get_constraintdef(oid) AS d FROM pg_constraint WHERE conname = 'hypothesis_lifecycle_transitions_source_check'")).d,
      /ARRAY\['AUTHENTICATED_TRANSITION'::text, 'SYSTEM_GENERATION_ACTIVATION'::text, 'KNOWLEDGE_FORMATION'::text\]/u);
    assert.equal(await count(`SELECT count(*) FROM pg_proc WHERE oid = 'public.transition_hypothesis_core_v1(uuid,uuid,integer,text,text)'::regprocedure
      AND prosrc LIKE '%''SYSTEM_GENERATION_ACTIVATION'',''KNOWLEDGE_FORMATION'')%'`), 1, 'the transition core admits the source');
    assert.deepEqual(await rows("SELECT p.oid::regprocedure::text AS f FROM pg_proc p WHERE p.prosrc LIKE '%set_config(''qandeel.knowledge_formation_writer''%'"), [{ f: 'cognition_private.apply_knowledge_formation_v1(uuid,uuid,jsonb,uuid[])' }], 'exactly one function sets the marker (the internal applying part, shared by the turn and the episode commit)');
    assert.equal(await count(`SELECT count(*) FROM pg_proc WHERE oid = '${STOPPED}(uuid,text)'::regprocedure AND prosrc LIKE '%AND NOT cognition_private.formation_writer_admitted_v1(p_user_id, p_relation)%'`), 1, 'the one counted edit of the stop');
    assert.deepEqual(await rows(`SELECT p.oid::regprocedure::text f FROM pg_proc p WHERE p.pronamespace = 'cognition_private'::regnamespace
      AND (has_function_privilege('service_role', p.oid, 'EXECUTE') OR has_function_privilege('authenticated', p.oid, 'EXECUTE') OR has_function_privilege('anon', p.oid, 'EXECUTE'))`), [],
    'no application role executes a cognition_private internal');
  });
}

// ------------------------------------------------------------------------------------------------------------------- L1
async function legacy(report) {
  await report.section('L1 LEGACY person: COMPLETED, the Memory exactly as v6 writes it, no Reading, no pending state, no KNOWLEDGE_FORMATION row', async () => {
    const [u, twin] = [await person(), await person()];
    const [x, twinX] = [await execution(u, await newSession(u)), await execution(twin, await newSession(twin))];
    const m = newMemory();
    const twinM = { id: randomUUID(), content: m.content };
    assert.equal(await count('SELECT count(*) FROM cognition_private.activation_modes WHERE user_id = $1', [u]), 0, 'no activation row');
    assert.equal(await form(x, [m], formationOf({ readings: [readingOf([m.id])], pendingOpen: [m.id] })), 'COMPLETED');
    assert.equal((await server(V6, [...captureArgs(twinX, [twinM]), 1]))[0].answer, 'COMPLETED', 'the twin: v6 itself');
    const shape = await memoryShape(m.id);
    assert.ok(shape, 'the Memory is written');
    assert.deepEqual(shape, await memoryShape(twinM.id), 'the Memory, its living state and its attribution: exactly v6\'s');
    assert.deepEqual([await memoriesOf(u), await memoriesOf(twin), await effectOf(x), await effectOf(twinX)], [1, 1, 'COMPLETED', 'COMPLETED']);
    assert.deepEqual(await formed(u), NOTHING_FORMED, 'the formation part wrote nothing for a LEGACY person');
    evidence.L1 = shape.profile;
  });
}

// ---------------------------------------------------------------------------------------------------------- A1 ... A4
async function active(report) {
  // One person walked forwards (A2 moves A1's Reading, A3 / A4 its successors): a failure in one invalidates the next.
  const u = await person({ READING_FORMATION: 'ACTIVE' });
  const s = await newSession(u);
  const [m1, m2, m3] = [newMemory(), newMemory(), newMemory()];
  const r1 = readingOf([m1.id], { statement: '  قراءة اصطناعية أولى  ' });

  await report.section('A1 ACTIVE: the Memory, its pending matter OPEN, the new Reading ACTIVE on that Memory (CANDIDATE -> ACTIVE, SYSTEM_GENERATION_ACTIVATION)', async () => {
    const x = await execution(u, s);
    assert.equal(await form(x, [m1], formationOf({ readings: [r1], pendingOpen: [m1.id] })), 'COMPLETED');
    assert.equal((await memoryShape(m1.id))?.status, 'ACTIVE', 'the Memory');
    assert.deepEqual(await pendingOf(m1.id), { state: 'OPEN', since: true, closed: false }, 'the pending matter is open on it');
    assert.deepEqual(await readingRow(r1.id), { origin: 'SYSTEM_GENERATED', status: 'ACTIVE', scope: `CONVERSATION_SESSION:${s}`, version: 3,
      supporting: [`memory:${m1.id}`], contradicting: [] }, 'the new Reading');
    assert.equal((await one('SELECT statement FROM public.hypotheses WHERE id = $1', [r1.id])).statement, 'قراءة اصطناعية أولى', 'its statement, trimmed');
    assert.deepEqual(await transitionsOf(r1.id), [{ from: 'CANDIDATE', to: 'ACTIVE', source: 'SYSTEM_GENERATION_ACTIVATION', v: 2 }]);
    assert.deepEqual(await formed(u), { readings: 1, updates: 0, transitions: 1, formation: 0, pending: 1 });
    assert.equal((await one("SELECT current_setting('qandeel.knowledge_formation_writer', true) AS m")).m || '', '', 'the marker does not outlive the call');
  });

  await report.section('A2 ACTIVE, a later execution: evidence appended (hypothesis_updates), standing SUPPORTED by KNOWLEDGE_FORMATION, the first matter RESOLVED', async () => {
    const x = await execution(u, s);
    const before = await readingRow(r1.id);
    const move = { readingId: r1.id, expectedVersion: before.version, supporting: [m2.id], contradicting: [], standing: 'SUPPORTED' };
    assert.equal(await form(x, [m2], formationOf({ moves: [move], pendingResolved: [m1.id] })), 'COMPLETED');
    assert.deepEqual(await readingRow(r1.id), { ...before, status: 'SUPPORTED', version: before.version + 2, supporting: [`memory:${m1.id}`, `memory:${m2.id}`] });
    assert.deepEqual(await rows('SELECT evidence_id AS e, evidence_role AS r, before_version AS b, after_version AS a FROM public.hypothesis_updates WHERE hypothesis_id = $1', [r1.id]),
      [{ e: `memory:${m2.id}`, r: 'SUPPORTING', b: before.version, a: before.version + 1 }], 'the canonical update row');
    assert.deepEqual((await transitionsOf(r1.id)).at(-1), { from: 'ACTIVE', to: 'SUPPORTED', source: 'KNOWLEDGE_FORMATION', v: before.version + 1 });
    assert.deepEqual(await pendingOf(m1.id), { state: 'RESOLVED', since: true, closed: true }, 'the first matter is resolved');
    assert.deepEqual(await pendingOf(m2.id), { state: null, since: false, closed: false }, 'a Memory nobody named pending has no pending state');
  });

  await report.section('A3 ACTIVE skip-not-fail: a stale move and a Reading on a Memory that does not exist are skipped; COMPLETED; the Memory stands', async () => {
    const x = await execution(u, s);
    const before = await readingRow(r1.id);
    const stale = { readingId: r1.id, expectedVersion: before.version - 1, supporting: [m3.id], contradicting: [], standing: 'WEAK' };
    const ghost = readingOf([randomUUID()]);
    const half = readingOf([m3.id, randomUUID()]);   // its first attach succeeds, its second is ineligible: all or nothing
    const counts = await formed(u);
    assert.equal(await form(x, [m3], formationOf({ moves: [stale], readings: [ghost, half], pendingOpen: [m3.id, m2.id], pendingResolved: [m1.id] })), 'COMPLETED');
    assert.equal((await memoryShape(m3.id))?.status, 'ACTIVE', 'the valid Memory is written');
    assert.deepEqual(await readingRow(r1.id), before, 'the stale move changed nothing (version, status, evidence)');
    assert.deepEqual([await readingRow(ghost.id), await readingRow(half.id)], [undefined, undefined], 'a Reading with ineligible evidence does not exist');
    assert.deepEqual(await pendingOf(m3.id), { state: 'OPEN', since: true, closed: false }, 'this call\'s own Memory is opened');
    assert.deepEqual(await pendingOf(m2.id), { state: null, since: false, closed: false }, 'a Memory of an earlier execution is never opened');
    assert.deepEqual(await pendingOf(m1.id), { state: 'RESOLVED', since: true, closed: true }, 'a closed matter is not closed again');
    assert.deepEqual(await formed(u), { ...counts, pending: counts.pending + 1 }, 'nothing else was formed');
  });

  await report.section('A4 ACTIVE: standing RETIRED by KNOWLEDGE_FORMATION; an open matter DROPPED', async () => {
    const x = await execution(u, s);
    const before = await readingRow(r1.id);
    const move = { readingId: r1.id, expectedVersion: before.version, supporting: [], contradicting: [], standing: 'RETIRED' };
    assert.equal(await form(x, [], formationOf({ moves: [move], pendingDropped: [m3.id] })), 'COMPLETED');
    assert.deepEqual(await readingRow(r1.id), { ...before, status: 'RETIRED', version: before.version + 1 });
    assert.deepEqual((await transitionsOf(r1.id)).at(-1), { from: before.status, to: 'RETIRED', source: 'KNOWLEDGE_FORMATION', v: before.version });
    assert.deepEqual(await pendingOf(m3.id), { state: 'DROPPED', since: true, closed: true });
    // A retired Reading is no longer movable: the move is skipped, the call still completes.
    const again = { ...move, expectedVersion: before.version + 1, standing: 'ACTIVE' };
    assert.equal(await form(await execution(u, s), [], formationOf({ moves: [again] })), 'COMPLETED');
    assert.equal((await readingRow(r1.id)).status, 'RETIRED');
    evidence.A = await formed(u);
  });

  await report.section('N1 the legacy Reading writer stays stopped for the ACTIVE person; the marker admits READING_FORMATION tables of an ACTIVE person only', async () => {
    const wide = await person({ READING_FORMATION: 'ACTIVE', CONSOLIDATION: 'HELD', INTERPRETATION: 'ACTIVE' });
    const [held, plain] = [await person({ READING_FORMATION: 'HELD' }), await person()];
    const x = await execution(u, s);
    const READING_TABLES = ['public.hypotheses', 'public.hypothesis_updates', 'public.confidence_evaluations', 'public.thread_reading_bindings',
      'public.information_gaps'];   // 0258 maps information gaps to READING_FORMATION too
    for (const t of READING_TABLES) assert.equal(await stopped(u, t), true, `unmarked: ${t} is stopped`);
    assert.deepEqual([await admitted(u, 'public.hypotheses'), await stopped(wide, 'public.memories'), await stopped(wide, 'public.conversation_threads')], [false, true, true]);
    // The real unmarked insert path: the present writer's create, under its run's owner token, is refused.
    const refused = await control(async () => {
      await q("SELECT set_config('qandeel.post_response_owner', $1, true)", [`${x}:1`]);
      try {
        await q("SELECT * FROM public.background_create_system_hypothesis_v1($1, $2, 'قراءة قديمة', 'BEHAVIORAL', 'GENERAL', 'PERSONAL', '{}', '{}')", [u, randomUUID()]);
        return null;
      } catch (e) { return [e.code, e.message, e.detail]; }
    });
    assert.deepEqual(refused, ['PT409', 'COGNITION_KNOWLEDGE_DISCARDED', 'DISCARD_LEGACY_WRITER_STOPPED'], 'the unmarked legacy Reading writer is refused');
    await control(async () => {
      await q(MARKER);
      for (const t of READING_TABLES) assert.deepEqual([await stopped(u, t), await admitted(u, t)], [false, true], `marked: ${t} is the formation writer's`);
      assert.deepEqual([await stopped(wide, 'public.hypotheses'), await stopped(wide, 'public.memories'), await stopped(wide, 'public.conversation_threads'),
        await stopped(wide, 'public.conversation_emerging_focuses')], [false, true, true, true], 'marked: a HELD CONSOLIDATION table and an INTERPRETATION table stay stopped');
      assert.deepEqual([await admitted(wide, 'public.memories'), await admitted(wide, 'public.conversation_threads'), await admitted(u, 'public.memories'),
        await admitted(u, 'public.conversation_threads'), await admitted(u, 'public.not_a_knowledge_table')], [false, false, false, false, false]);
      assert.deepEqual([await stopped(held, 'public.hypotheses'), await admitted(held, 'public.hypotheses')], [true, false], 'marked: HELD still stops it');
      assert.deepEqual([await stopped(plain, 'public.hypotheses'), await admitted(plain, 'public.hypotheses'), await admitted(null, 'public.hypotheses')], [false, false, false], 'marked: a LEGACY person is not admitted (and was never stopped)');
      await q("SELECT set_config('qandeel.knowledge_formation_writer', 'formation', true)");
      assert.equal(await stopped(u, 'public.hypotheses'), true, 'any other marker value is not the marker');
    });
    assert.equal(await stopped(u, 'public.hypotheses'), true, 'the marker is transaction-local');
  });
}

// ------------------------------------------------------------------------------------------------------- H1 / S1 / F1
async function refusals(report) {
  await report.section('H1 HELD (READING_FORMATION): the formation part writes nothing; the Memory follows v6', async () => {
    const u = await person({ READING_FORMATION: 'HELD' });
    const x = await execution(u, await newSession(u));
    const m = newMemory();
    assert.equal(await form(x, [m], formationOf({ readings: [readingOf([m.id])], pendingOpen: [m.id] })), 'COMPLETED');
    assert.deepEqual([(await memoryShape(m.id))?.status, await formed(u)], ['ACTIVE', NOTHING_FORMED]);
  });

  await report.section('S1 shape: a malformed p_formation raises 22023 INVALID_KNOWLEDGE_FORMATION and writes nothing (no Memory either)', async () => {
    const u = await person({ READING_FORMATION: 'ACTIVE' });
    const x = await execution(u, await newSession(u));
    const m = newMemory();
    const ok = formationOf();
    const move = { readingId: randomUUID(), expectedVersion: 1, supporting: [], contradicting: [], standing: null };
    const { pendingDropped: _dropped, ...missingKey } = ok;
    const malformed = {
      'a missing key': missingKey,
      'an extra key': { ...ok, extra: [] },
      'not an object': [],
      'JSON null': null,
      'three readings': { ...ok, readings: [readingOf([m.id]), readingOf([m.id]), readingOf([m.id])] },
      'five moves': { ...ok, moves: [move, move, move, move, move] },
      'a bad uuid in pendingOpen': { ...ok, pendingOpen: ['not-a-uuid'] },
      'a bad Reading id': { ...ok, readings: [readingOf([m.id], { id: 'x' })] },
      'a Reading with no support': { ...ok, readings: [readingOf([])] },
      'a Reading with an empty statement': { ...ok, readings: [readingOf([m.id], { statement: '   ' })] },
      'a bad standing': { ...ok, moves: [{ ...move, standing: 'REJECTED' }] },
      'a zero expectedVersion': { ...ok, moves: [{ ...move, expectedVersion: 0 }] },
      'a bad evidence uuid in a move': { ...ok, moves: [{ ...move, supporting: ['memory:x'] }] },
    };
    for (const [name, formation] of Object.entries(malformed)) {
      await assert.rejects(() => form(x, [m], formation), (e) => e.code === '22023' && e.message === 'INVALID_KNOWLEDGE_FORMATION', name);
    }
    // SQL NULL is a malformed command too.
    await assert.rejects(() => server(FORM, [...captureArgs(x, [m]), null, 1]), (e) => e.code === '22023' && e.message === 'INVALID_KNOWLEDGE_FORMATION', 'SQL NULL');
    assert.deepEqual([await memoriesOf(u), await formed(u), await effectOf(x)], [0, NOTHING_FORMED, 'CLAIMED'], 'nothing was written and the effect is still claimed');
    assert.equal(await form(x, [m], ok), 'COMPLETED', 'the same execution still serves a well-formed command');
    assert.equal(await memoriesOf(u), 1);
    evidence.S1 = Object.keys(malformed).length + 1;
  });

  await report.section('F1 fence: a repeat for a completed execution answers NO_OP; a wrong p_attempt answers NO_OP; neither writes', async () => {
    const u = await person({ READING_FORMATION: 'ACTIVE' });
    const s = await newSession(u);
    const [x, y] = [await execution(u, s), await execution(u, s)];
    const [m, late, other] = [newMemory(), newMemory(), newMemory()];
    assert.equal(await form(x, [m], formationOf({ pendingOpen: [m.id] })), 'COMPLETED');
    const [before, memories] = [await formed(u), await memoriesOf(u)];
    const more = formationOf({ readings: [readingOf([m.id])], pendingResolved: [m.id], pendingOpen: [late.id] });
    assert.equal(await form(x, [late], more), 'NO_OP', 'the effect is already COMPLETED');
    assert.equal(await form(y, [other], formationOf({ readings: [readingOf([m.id])], pendingResolved: [m.id], pendingOpen: [other.id] }), 2), 'NO_OP', 'a wrong attempt');
    assert.deepEqual([await formed(u), await memoriesOf(u), await effectOf(y)], [before, memories, 'CLAIMED'], 'neither wrote anything');
    assert.deepEqual(await pendingOf(m.id), { state: 'OPEN', since: true, closed: false });
  });
}

// --------------------------------------------------------------------------------------------------------------- erase
async function erase(label = 'E1') {
  for (const u of committedUsers.splice(0)) {
    const [del] = await rows(`INSERT INTO personal_data_private.account_deletions (user_id, command_id, status, requested_at, final_at)
        VALUES ($1, gen_random_uuid(), 'SCHEDULED', clock_timestamp() - interval '8 days', clock_timestamp() - interval '1 day') RETURNING id`, [u]);
    const [{ outcome }] = await server('SELECT public.server_erase_account_v1($1) AS outcome', [del.id]);
    assert.equal(outcome, 'ERASED', `${label}: the account is erased`);
    const [left] = await rows(`SELECT (SELECT count(*) FROM public.memories WHERE user_id = $1)::int AS memories,
      (SELECT count(*) FROM public.memory_retrieval_profiles WHERE user_id = $1)::int AS profiles,
      (SELECT count(*) FROM public.hypotheses WHERE user_id = $1)::int AS readings,
      (SELECT count(*) FROM public.hypothesis_updates WHERE user_id = $1)::int AS updates,
      (SELECT count(*) FROM public.hypothesis_lifecycle_transitions WHERE user_id = $1)::int AS transitions,
      (SELECT count(*) FROM public.post_response_intelligence_executions WHERE user_id = $1)::int AS executions,
      (SELECT count(*) FROM cognition_private.activation_modes WHERE user_id = $1)::int AS modes,
      (SELECT count(*) FROM cognition_private.consent_heads WHERE user_id = $1)::int AS heads`, [u]);
    assert.deepEqual(left, { memories: 0, profiles: 0, readings: 0, updates: 0, transitions: 0, executions: 0, modes: 0, heads: 0 }, `${label}: nothing of the person remains`);
    await replica(async () => {
      await q('DELETE FROM personal_data_private.account_deletions WHERE user_id = $1', [u]);
      await q('DELETE FROM auth.users WHERE id = $1', [u]);
    });
  }
}

runVerifier('0288', async (setStage) => {
  await a.connect();
  await q("SET lock_timeout = '20s'");
  await q("SET statement_timeout = '120s'");
  assert.equal(await count('SELECT count(*) FROM cognition_private.consent_texts'), 0, 'the verifier runs on a database whose catalogue is empty');
  const report = createScenarioReport('0288', {
    query: q,
    restore: async () => { await q('ROLLBACK').catch(() => undefined); await q('RESET ROLE').catch(() => undefined); },
  });
  setStage('catalogue'); await catalogue(report);
  setStage('legacy'); await legacy(report);
  setStage('active'); await active(report);
  setStage('refusals'); await refusals(report);
  setStage('account');
  await report.section('E1 the account erasure removes everything; nothing remains', async () => { await erase(); await removeText(); });
  report.print();
  console.log(`0288 EVIDENCE ${JSON.stringify(evidence)}`);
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
