// Real-PostgreSQL verifier for migration 0288 (INTEL-SEMANTIC-REVIEW-01, ARC 2 / Stage 4, Step 2: Personal Knowledge
// Formation and Evolution): the ONE atomic formation commit, its marker / admission and the pending-matter facet of a
// Memory. Synthetic data only: no provider is called and no text of any real conversation exists in this file. Every
// call of the formation command is the product function exactly as the API calls it (service_role) on a real fixture: a
// person, a session, a turn, a RUNNING fenced execution at attempt 1 with MEMORY_WRITE and the capture effect claimed.
//
//   C0  catalogue: the formation command SECURITY DEFINER, owned by postgres, search_path pinned, executable by
//       service_role and by neither anon / authenticated / PUBLIC; the five cognition_private functions executable by no
//       application role; the three pending columns, their CHECK and the partial index; KNOWLEDGE_FORMATION in the closed
//       source vocabulary (constraint and transition core); exactly one function sets the marker; the two episode
//       commands (definer, postgres, pinned, service_role only) and cognition_private.formation_episodes (postgres, RLS on,
//       no policy, no application grant, its keys and CHECKs, ACCOUNT_CASCADE in the erasure coverage registry)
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
//   EP1..EP10 episode-level formation (section 5). The fixture is real: each turn is the formation command itself, and its
//       execution is finished by the product's own finish command. "Quiet" is made by back-dating ONE column as superuser:
//       post_response_intelligence_effects.completed_at of the UNDERSTANDING_CAPTURE_PROVIDER effect (the only instant the
//       claim reads); an expired lease by back-dating formation_episodes.lease_until. Nothing else is touched.
//   EP1 not due: a recent last capture; a LEGACY person (quiet); a quiet stretch that formed only ONE Memory
//   EP2 due once quiet: one row at attempt 1 with formed / known / readings; the row CLAIMED under a future lease; a
//       second ask returns nothing while the lease holds
//   EP3 the commit: a new Reading on the two formed Memories, a standing move by KNOWLEDGE_FORMATION, the open matter
//       RESOLVED, the row DONE; a repeat is NO_OP; the stretch is never due again; one more Memory is not enough, a
//       second makes the next stretch due with ONLY the two new Memories as formed
//   EP4 fences: bad p_quiet_ms / p_lease_ms 22023; a wrong attempt NO_OP; pendingOpen / malformed 22023; nothing written
//   EP5 recovery: an expired lease is claimed again at attempt 2, then 3; a stale attempt's commit is NO_OP; after the
//       third lost lease the row is EXHAUSTED and never offered again
//   EP6 READING_FORMATION HELD after the claim: COMPLETED, the row DONE, nothing formed
//   EP7 a RUNNING execution in the conversation: not due (and due as soon as it is finished)
//   EP8 no starvation: older quiet conversations that formed one Memory each never fill the claim's limit
//   EP9 a long stretch (fourteen Memories) is read in parts of at most twelve, in order; nothing is skipped
//   EP10 the claim as the canonical Evidence primitive's reader (2026-12-23, with the 0028 re-anchor): known is exactly
//       the primitive's own answer for the claimed person less what the stretch formed; a live Memory the primitive
//       refuses is absent; no Memory, Reading or conversation of another person appears
//   E1  the account erasure removes everything (the formation_episodes rows included); nothing remains
import './before-one-path.mjs'; // 0304 (declared): a person as they stood before the one path began with the agreement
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
const CLAIM = 'SELECT episode_id, user_id, session_id, attempt, material FROM public.server_claim_formation_episode_v1($1::integer, $2::integer)';
const COMPLETE = 'SELECT public.server_complete_formation_episode_v1($1::uuid, $2::integer, $3::jsonb) AS answer';
const [QUIET_MS, LEASE_MS] = [60000, 600000];
const MARKER ="SELECT set_config('qandeel.knowledge_formation_writer', 'FORMATION', true)";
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
  await report.section('C0 catalogue: the command and the two episode commands (definer, postgres, pinned, service_role only), the five internals, the pending facet, the source vocabulary, one marker writer, formation_episodes (RLS, no grant, erasure coverage)', async () => {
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
    const INTERNALS = { 'cognition_private.formation_writer_v1()': false, 'cognition_private.formation_active_v1(uuid)': false,
      'cognition_private.formation_writer_admitted_v1(uuid,text)': false, 'cognition_private.knowledge_formation_shape_valid_v1(jsonb)': false,
      'cognition_private.apply_knowledge_formation_v1(uuid,uuid,jsonb,uuid[])': true };   // true: SECURITY DEFINER (the one applying part)
    for (const [fn, definer] of Object.entries(INTERNALS)) {
      const r = await one(`SELECT p.prosecdef AS d, pg_get_userbyid(p.proowner) AS o, p.proconfig AS cfg, has_function_privilege('service_role', p.oid, 'EXECUTE') AS s,
        has_function_privilege('authenticated', p.oid, 'EXECUTE') AS au, has_function_privilege('anon', p.oid, 'EXECUTE') AS an,
        EXISTS (SELECT 1 FROM aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) x WHERE x.grantee = 0) AS pub FROM pg_proc p WHERE p.oid = $1::regprocedure`, [fn]);
      assert.deepEqual([r.d, r.o, r.cfg, r.s, r.au, r.an, r.pub], [definer, 'postgres', ['search_path=""'], false, false, false, false], `${fn}: owner-only`);
    }
    // The two episode commands.
    const posture = { d: true, o: 'postgres', cfg: ['search_path=""'], s: true, au: false, an: false, pub: false };
    assert.deepEqual(await rows(`SELECT p.oid::regprocedure::text AS f, pg_get_function_result(p.oid) AS r, pg_get_function_identity_arguments(p.oid) AS args,
      p.prosecdef AS d, pg_get_userbyid(p.proowner) AS o, p.proconfig AS cfg, has_function_privilege('service_role', p.oid, 'EXECUTE') AS s,
      has_function_privilege('authenticated', p.oid, 'EXECUTE') AS au, has_function_privilege('anon', p.oid, 'EXECUTE') AS an,
      EXISTS (SELECT 1 FROM aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) x WHERE x.grantee = 0) AS pub
      FROM pg_proc p WHERE p.pronamespace = 'public'::regnamespace AND p.proname IN ('server_claim_formation_episode_v1', 'server_complete_formation_episode_v1') ORDER BY p.proname`), [
      { f: 'server_claim_formation_episode_v1(integer,integer)', r: 'TABLE(episode_id uuid, user_id uuid, session_id uuid, attempt integer, material jsonb)',
        args: 'p_quiet_ms integer, p_lease_ms integer', ...posture },
      { f: 'server_complete_formation_episode_v1(uuid,integer,jsonb)', r: 'text', args: 'p_episode_id uuid, p_attempt integer, p_formation jsonb', ...posture }], 'the two episode commands');
    // The watermark table.
    const TABLE = 'cognition_private.formation_episodes';
    const ANY = 'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER';
    assert.deepEqual(await one(`SELECT pg_get_userbyid(c.relowner) AS o, c.relrowsecurity AS rls, (SELECT count(*) FROM pg_policy WHERE polrelid = c.oid)::int AS policies,
      has_table_privilege('service_role', c.oid, '${ANY}') AS s, has_table_privilege('authenticated', c.oid, '${ANY}') AS au, has_table_privilege('anon', c.oid, '${ANY}') AS an,
      EXISTS (SELECT 1 FROM aclexplode(coalesce(c.relacl, acldefault('r', c.relowner))) x WHERE x.grantee = 0) AS pub FROM pg_class c WHERE c.oid = $1::regclass`, [TABLE]),
    { o: 'postgres', rls: true, policies: 0, s: false, au: false, an: false, pub: false }, 'formation_episodes: postgres, RLS on, no policy, no application grant');
    assert.deepEqual((await rows(`SELECT a.attname AS c, format_type(a.atttypid, a.atttypmod) AS t, a.attnotnull AS nn FROM pg_attribute a
      WHERE a.attrelid = $1::regclass AND a.attnum > 0 AND NOT a.attisdropped ORDER BY a.attnum`, [TABLE])).map((c) => `${c.c} ${c.t}${c.nn ? ' NOT NULL' : ''}`), [
      'id uuid NOT NULL', 'user_id uuid NOT NULL', 'session_id uuid NOT NULL', 'through_execution_id uuid NOT NULL', 'through_at timestamp with time zone NOT NULL',
      'state text NOT NULL', 'attempt integer NOT NULL', 'claimed_at timestamp with time zone NOT NULL', 'lease_until timestamp with time zone NOT NULL',
      'completed_at timestamp with time zone'], 'the watermark row');
    const cons = Object.fromEntries((await rows('SELECT conname AS n, pg_get_constraintdef(oid) AS d FROM pg_constraint WHERE conrelid = $1::regclass', [TABLE])).map((c) => [c.n, c.d]));
    assert.equal(cons.cognition_formation_episodes_once, 'UNIQUE (session_id, through_execution_id)');
    assert.match(cons.cognition_formation_episodes_state_check ?? '', /ARRAY\['CLAIMED'::text, 'DONE'::text, 'EXHAUSTED'::text\]/u);
    assert.match(cons.cognition_formation_episodes_attempt_check ?? '', /attempt >= 1.*attempt <= 3/u);
    assert.match(cons.cognition_formation_episodes_done_check ?? '', /\(state = 'CLAIMED'::text\) = \(completed_at IS NULL\)/u);
    assert.match(cons.cognition_formation_episodes_user_fk ?? '', /FOREIGN KEY \(user_id\) REFERENCES (public\.)?users\(id\) ON DELETE CASCADE/u);
    assert.match(cons.cognition_formation_episodes_session_fk ?? '', /FOREIGN KEY \(session_id, user_id\) REFERENCES (public\.)?conversation_sessions\(id, user_id\) ON DELETE CASCADE/u);
    assert.deepEqual(await rows('SELECT coverage FROM account_erasure_private.coverage_registry WHERE relation = $1', [TABLE]), [{ coverage: 'ACCOUNT_CASCADE' }], 'the erasure coverage registry row');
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
      // The expected refusal is taken inside its own savepoint (verifier-hazard contract H2), as well as inside control()'s
      // rolled-back transaction: the refusal never leaves the transaction ABORTED for a statement that follows it.
      await q('SAVEPOINT refusal');
      try {
        await q("SELECT * FROM public.background_create_system_hypothesis_v1($1, $2, 'قراءة قديمة', 'BEHAVIORAL', 'GENERAL', 'PERSONAL', '{}', '{}')", [u, randomUUID()]);
        return null;
      } catch (e) { await q('ROLLBACK TO SAVEPOINT refusal'); return [e.code, e.message, e.detail]; }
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

// ---------------------------------------------------------------------------------------------------------- EP1 ... EP8
const claim = (quiet = QUIET_MS, lease = LEASE_MS) => server(CLAIM, [quiet, lease]);
/** The episode commit as the API calls it. `formation` may be any JSON value. */
const complete = async (episode, attempt, formation) => (await server(COMPLETE, [episode, attempt, JSON.stringify(formation)]))[0].answer;
/** The product's own finish of a fenced execution at attempt 1 (RUNNING -> COMPLETED). */
const finish = async (x) => assert.equal((await server(
  "SELECT public.finish_post_response_intelligence_execution_v2($1, 'COMPLETED', 'COMPLETED', 'VERIFIER_0288', 1) AS ok", [x]))[0].ok, true, 'the execution is finished');
/** One finished turn of a conversation: the formation command (COMPLETED) on a real execution, then the product's finish. */
async function turn(u, s, memories, formation = formationOf()) {
  const x = await execution(u, s);
  assert.equal(await form(x, memories, formation), 'COMPLETED');
  await finish(x);
  return x;
}
/** BACK-DATING (superuser; replica, because the fenced-completion guard admits only the owner's fenced command): the
 *  capture effect's completed_at, and nothing else, is moved `minutes` into the past. */
async function captureAgo(x, minutes) {
  await replica(async () => assert.equal((await q(`UPDATE public.post_response_intelligence_effects SET completed_at = clock_timestamp() - make_interval(mins => $2::integer)
    WHERE execution_id = $1 AND effect_key = 'UNDERSTANDING_CAPTURE_PROVIDER' AND state = 'COMPLETED'`, [x, minutes])).rowCount, 1, 'one capture effect back-dated'));
}
/** BACK-DATING (superuser): the lease of a CLAIMED row, and nothing else, is made to have expired a second ago. */
const expireLease = async (episode) => assert.equal((await q(
  "UPDATE cognition_private.formation_episodes SET lease_until = clock_timestamp() - interval '1 second' WHERE id = $1 AND state = 'CLAIMED'", [episode])).rowCount, 1, 'one lease expired');
const episodesOf = (s) => rows(`SELECT d.id, d.user_id AS u, d.through_execution_id AS through, d.state, d.attempt, d.lease_until > clock_timestamp() AS leased, d.completed_at IS NOT NULL AS completed,
  d.through_at = (SELECT f.completed_at FROM public.post_response_intelligence_effects f WHERE f.execution_id = d.through_execution_id AND f.effect_key = 'UNDERSTANDING_CAPTURE_PROVIDER') AS at
  FROM cognition_private.formation_episodes d WHERE d.session_id = $1 ORDER BY d.through_at`, [s]);
/** What the claim must say of a Memory: read from the tables, never from the claim. */
const item = async (m) => {
  const r = await one(`SELECT m.type, m.content, (SELECT a.subject FROM public.memory_subject_attributions a WHERE a.memory_id = m.id) AS subject, p.temporal, p.pending_state AS pending
    FROM public.memories m JOIN public.memory_retrieval_profiles p ON p.memory_id = m.id WHERE m.id = $1`, [m.id]);
  assert.deepEqual([r.type, r.content, r.subject, r.temporal], ['PERSONAL_FACT', m.content, 'SELF', 'CURRENT'], 'the fixture Memory');
  return { id: m.id, ...r };
};
const readingItem = async (id) => ({ id, ...await one(
  'SELECT version, status, statement, supporting_evidence_ids || contradicting_evidence_ids AS evidence FROM public.hypotheses WHERE id = $1', [id]) });
const byId = (list) => [...list].sort((x, y) => x.id.localeCompare(y.id));
/** A person with what was ALREADY known (two Memories of two other conversations, each the only Memory of its own: k1
 *  with an OPEN pending matter and a Reading r0 on it, k2 plain) and one conversation `s` whose two finished turns formed
 *  m1 and m2. Nothing is back-dated here: the stretch is not quiet yet. */
async function stretch(modes = { READING_FORMATION: 'ACTIVE' }) {
  const u = await person(modes);
  const [k1, k2, m1, m2] = [newMemory(), newMemory(), newMemory(), newMemory()];
  const r0 = readingOf([k1.id]);
  await turn(u, await newSession(u), [k1], formationOf({ readings: [r0], pendingOpen: [k1.id] }));
  await turn(u, await newSession(u), [k2]);
  const s = await newSession(u);
  const [x1, x2] = [await turn(u, s, [m1]), await turn(u, s, [m2])];
  return { u, s, k1, k2, r0, m1, m2, x1, x2 };
}
/** The stretch, quiet: x1's capture 180 minutes ago, x2's (the watermark) 170 minutes ago. */
async function quietStretch(modes) {
  const f = await stretch(modes);
  await captureAgo(f.x1, 180); await captureAgo(f.x2, 170);
  return f;
}
/** The one row a claim must return for `f`: its identity checked. */
function claimed(got, f, attempt) {
  assert.equal(got.length, 1, 'the claim returns exactly one row');
  assert.deepEqual([got[0].user_id, got[0].session_id, got[0].attempt], [f.u, f.s, attempt], 'the due stretch, at this attempt');
  return got[0];
}

async function episodes(report) {
  // One person walked forwards through EP1 -> EP2 -> EP3: a failure in one invalidates the next.
  const f = await stretch();
  let episode;

  await report.section('EP1 not due: a recent last capture (ACTIVE, two Memories); a LEGACY person, quiet; a quiet stretch that formed only ONE Memory', async () => {
    const act = await formed(f.u);
    assert.deepEqual([act.readings, act.pending, (await readingRow(f.r0.id))?.status], [1, 1, 'ACTIVE'], 'the fixture: one Reading, one open matter');
    assert.deepEqual(await claim(), [], 'recent: nothing is due');
    const legacyPerson = await quietStretch({});
    assert.equal(await count('SELECT count(*) FROM cognition_private.activation_modes WHERE user_id = $1', [legacyPerson.u]), 0, 'LEGACY: no activation row');
    assert.equal(await memoriesOf(legacyPerson.u), 4, 'LEGACY: the same Memories');
    assert.deepEqual(await claim(), [], 'LEGACY, quiet: nothing is due');
    // ONE Memory: two finished, quiet turns of an ACTIVE person; only the first formed a Memory.
    const u1 = await person({ READING_FORMATION: 'ACTIVE' });
    const s1 = await newSession(u1);
    const [y1, y2] = [await turn(u1, s1, [newMemory()]), await turn(u1, s1, [])];
    await captureAgo(y1, 180); await captureAgo(y2, 170);
    assert.deepEqual(await claim(), [], 'one Memory: nothing is due');
    assert.equal(await count('SELECT count(*) FROM cognition_private.formation_episodes'), 0, 'an ask that found nothing wrote no watermark row');
  });

  await report.section('EP2 due once quiet: one row, attempt 1, formed = the two Memories, known = the others (the open matter first, OPEN), readings; CLAIMED under a future lease; the lease holds', async () => {
    await captureAgo(f.x1, 180); await captureAgo(f.x2, 170);
    const got = claimed(await claim(), f, 1);
    episode = got.episode_id;
    assert.deepEqual(Object.keys(got.material).sort(), ['formed', 'known', 'readings']);
    assert.deepEqual(got.material.formed, [await item(f.m1), await item(f.m2)], 'formed: exactly the two Memories of the stretch (id, type, content, subject, temporal, pending)');
    const [k1, k2] = [await item(f.k1), await item(f.k2)];
    assert.deepEqual([k1.pending, k2.pending], ['OPEN', null]);
    assert.deepEqual(got.material.known, [k1, k2], 'known: the person\'s other live Memories, the open matter first, never a formed one');
    assert.deepEqual(got.material.readings, [await readingItem(f.r0.id)], 'readings: id, version, status, statement, evidence');
    assert.deepEqual(got.material.readings[0], { id: f.r0.id, version: 3, status: 'ACTIVE', statement: f.r0.statement, evidence: [`memory:${f.k1.id}`] });
    assert.deepEqual(await episodesOf(f.s), [{ id: episode, u: f.u, through: f.x2, state: 'CLAIMED', attempt: 1, leased: true, completed: false, at: true }],
      'the watermark row: CLAIMED through the last capture, its lease in the future');
    assert.deepEqual(await claim(), [], 'a second immediate ask returns nothing: the lease holds');
    assert.deepEqual((await episodesOf(f.s)).map((e) => [e.state, e.attempt]), [['CLAIMED', 1]], 'and changes nothing');
    evidence.EP2 = { formed: got.material.formed.length, known: got.material.known.map((k) => k.pending), readings: got.material.readings.length };
  });

  await report.section('EP3 the commit: COMPLETED, the new Reading ACTIVE on the two formed Memories, the move SUPPORTED by KNOWLEDGE_FORMATION, the matter RESOLVED, DONE; a repeat NO_OP; one more Memory is not enough, a second is', async () => {
    const rNew = readingOf([f.m1.id, f.m2.id]);
    const before = await readingRow(f.r0.id);
    const move = { readingId: f.r0.id, expectedVersion: before.version, supporting: [], contradicting: [], standing: 'SUPPORTED' };
    assert.equal(await complete(episode, 1, formationOf({ readings: [rNew], moves: [move], pendingResolved: [f.k1.id] })), 'COMPLETED');
    assert.deepEqual(await readingRow(rNew.id), { origin: 'SYSTEM_GENERATED', status: 'ACTIVE', scope: `CONVERSATION_SESSION:${f.s}`, version: 4,
      supporting: [`memory:${f.m1.id}`, `memory:${f.m2.id}`], contradicting: [] }, 'the new Reading: ACTIVE, of this conversation, on the two formed Memories');
    assert.deepEqual(await transitionsOf(rNew.id), [{ from: 'CANDIDATE', to: 'ACTIVE', source: 'SYSTEM_GENERATION_ACTIVATION', v: 3 }]);
    assert.deepEqual(await readingRow(f.r0.id), { ...before, status: 'SUPPORTED', version: before.version + 1 }, 'the move is applied');
    assert.deepEqual((await transitionsOf(f.r0.id)).at(-1), { from: 'ACTIVE', to: 'SUPPORTED', source: 'KNOWLEDGE_FORMATION', v: before.version }, 'its lifecycle row');
    assert.deepEqual(await pendingOf(f.k1.id), { state: 'RESOLVED', since: true, closed: true }, 'the open matter is resolved');
    assert.deepEqual(await episodesOf(f.s), [{ id: episode, u: f.u, through: f.x2, state: 'DONE', attempt: 1, leased: true, completed: true, at: true }], 'the row is DONE, completed_at set');
    assert.equal((await one("SELECT current_setting('qandeel.knowledge_formation_writer', true) AS m")).m || '', '', 'the marker does not outlive the commit');
    // A repeat: NO_OP, nothing written.
    const after = await formed(f.u);
    assert.deepEqual(after, { readings: 2, updates: 0, transitions: 3, formation: 1, pending: 1 });
    const again = formationOf({ readings: [readingOf([f.m1.id])], moves: [{ ...move, expectedVersion: before.version + 1, standing: 'WEAK' }], pendingDropped: [f.k1.id] });
    assert.equal(await complete(episode, 1, again), 'NO_OP', 'a repeat');
    assert.deepEqual([await formed(f.u), (await readingRow(f.r0.id)).status, (await pendingOf(f.k1.id)).state], [after, 'SUPPORTED', 'RESOLVED'], 'the repeat wrote nothing');
    // DONE: the same stretch is never due again.
    assert.deepEqual(await claim(), [], 'after DONE the stretch is not due');
    // One MORE Memory in a later, quiet turn (its capture back-dated 120 minutes, after the watermark): still not due.
    const [m3, m4] = [newMemory(), newMemory()];
    const x3 = await turn(f.u, f.s, [m3]);
    await captureAgo(x3, 120);
    assert.deepEqual(await claim(), [], 'one new Memory: not due');
    assert.equal((await episodesOf(f.s)).length, 1, 'and no row for it');
    // A second new Memory (its capture back-dated 60 minutes): due again, and formed holds only the two NEW Memories.
    const x4 = await turn(f.u, f.s, [m4]);
    await captureAgo(x4, 60);
    const next = claimed(await claim(), f, 1);
    assert.notEqual(next.episode_id, episode, 'a new watermark row');
    assert.deepEqual(next.material.formed, [await item(m3), await item(m4)], 'formed: only the two new Memories');
    assert.deepEqual(next.material.known, [await item(f.m2), await item(f.m1), await item(f.k2), await item(f.k1)], 'known: everything else, the earlier stretch included, newest first');
    assert.equal(next.material.known.at(-1).pending, 'RESOLVED');
    assert.deepEqual(byId(next.material.readings), byId([await readingItem(f.r0.id), await readingItem(rNew.id)]), 'readings: both live Readings at their current versions');
    assert.deepEqual((await episodesOf(f.s)).map((e) => [e.through, e.state, e.attempt]), [[f.x2, 'DONE', 1], [x4, 'CLAIMED', 1]]);
    assert.equal(await complete(next.episode_id, 1, formationOf()), 'COMPLETED', 'an empty formation commits the stretch');
    assert.deepEqual([await formed(f.u), (await episodesOf(f.s)).map((e) => e.state)], [after, ['DONE', 'DONE']], 'and forms nothing');
    assert.deepEqual(await claim(), [], 'nothing is due');
    evidence.EP3 = after;
  });

  await report.section('EP4 fences: bad p_quiet_ms / p_lease_ms 22023; a wrong attempt NO_OP; a non-empty pendingOpen and a malformed formation 22023 INVALID_KNOWLEDGE_FORMATION; nothing written', async () => {
    const g = await quietStretch();
    const invalid = (e) => e.code === '22023' && e.message === 'COGNITION_REQUEST_INVALID';
    for (const [quiet, lease] of [[59999, LEASE_MS], [86400001, LEASE_MS], [0, LEASE_MS], [-60000, LEASE_MS], [null, LEASE_MS],
      [QUIET_MS, 29999], [QUIET_MS, 600001], [QUIET_MS, 0], [QUIET_MS, null]]) {
      await assert.rejects(() => claim(quiet, lease), invalid, `p_quiet_ms ${quiet}, p_lease_ms ${lease}`);
    }
    assert.deepEqual(await episodesOf(g.s), [], 'a refused ask claims nothing');
    const got = claimed(await claim(60000, 30000), g, 1);   // both lower bounds are admitted
    const [before, row] = [await formed(g.u), await episodesOf(g.s)];
    const full = { readings: [readingOf([g.m1.id, g.m2.id])], pendingResolved: [g.k1.id],
      moves: [{ readingId: g.r0.id, expectedVersion: 3, supporting: [], contradicting: [], standing: 'SUPPORTED' }] };
    for (const attempt of [2, 3, 0]) assert.equal(await complete(got.episode_id, attempt, formationOf(full)), 'NO_OP', `attempt ${attempt} does not hold the claim`);
    assert.equal(await complete(randomUUID(), 1, formationOf(full)), 'NO_OP', 'an episode that does not exist');
    const bad = (e) => e.code === '22023' && e.message === 'INVALID_KNOWLEDGE_FORMATION';
    const { pendingDropped: _dropped, ...missingKey } = formationOf(full);
    const malformed = {
      'a non-empty pendingOpen (a formed Memory)': formationOf({ ...full, pendingOpen: [g.m1.id] }),
      'a non-empty pendingOpen (any uuid)': formationOf({ pendingOpen: [randomUUID()] }),
      'a missing key': missingKey,
      'an extra key': { ...formationOf(full), extra: [] },
      'not an object': [],
      'JSON null': null,
      'three readings': formationOf({ readings: [readingOf([g.m1.id]), readingOf([g.m1.id]), readingOf([g.m1.id])] }),
      'a bad standing': formationOf({ moves: [{ ...full.moves[0], standing: 'REJECTED' }] }),
      'a bad uuid in pendingResolved': formationOf({ pendingResolved: ['x'] }),
    };
    for (const [name, formation] of Object.entries(malformed)) await assert.rejects(() => complete(got.episode_id, 1, formation), bad, name);
    await assert.rejects(() => server(COMPLETE, [got.episode_id, 1, null]), bad, 'SQL NULL formation');
    await assert.rejects(() => server(COMPLETE, [got.episode_id, null, JSON.stringify(formationOf())]), bad, 'SQL NULL attempt');
    await assert.rejects(() => server(COMPLETE, [null, 1, JSON.stringify(formationOf())]), bad, 'SQL NULL episode');
    assert.deepEqual([await formed(g.u), await episodesOf(g.s), (await pendingOf(g.k1.id)).state, (await readingRow(g.r0.id)).version], [before, row, 'OPEN', 3],
      'nothing was written; the row is still CLAIMED at attempt 1');
    assert.deepEqual([row[0].state, row[0].attempt], ['CLAIMED', 1]);
    assert.equal(await complete(got.episode_id, 1, formationOf(full)), 'COMPLETED', 'the holder still commits a well-formed formation');
    assert.deepEqual([(await formed(g.u)).readings, (await episodesOf(g.s))[0].state, (await pendingOf(g.k1.id)).state], [2, 'DONE', 'RESOLVED']);
    evidence.EP4 = Object.keys(malformed).length + 3;
  });

  await report.section('EP5 recovery: an expired lease is claimed again at attempt 2, then 3; the stale attempt 1 commits NO_OP; after the third lost lease the row is EXHAUSTED, returned to nobody, never offered again', async () => {
    const g = await quietStretch();
    const first = claimed(await claim(), g, 1);
    const before = await formed(g.u);
    const full = formationOf({ readings: [readingOf([g.m1.id, g.m2.id])], pendingResolved: [g.k1.id] });
    await expireLease(first.episode_id);
    const second = claimed(await claim(), g, 2);
    assert.equal(second.episode_id, first.episode_id, 'the same watermark row');
    assert.deepEqual(second.material, first.material, 'the same material');
    assert.deepEqual((await episodesOf(g.s)).map((e) => [e.state, e.attempt, e.leased, e.completed]), [['CLAIMED', 2, true, false]]);
    assert.equal(await complete(first.episode_id, 1, full), 'NO_OP', 'the stale attempt 1');
    assert.deepEqual(await claim(), [], 'attempt 2 holds the lease');
    await expireLease(first.episode_id);
    claimed(await claim(), g, 3);
    assert.equal(await complete(first.episode_id, 1, full), 'NO_OP', 'the stale attempt 1, again');
    assert.equal(await complete(first.episode_id, 2, full), 'NO_OP', 'the stale attempt 2');
    assert.deepEqual([await formed(g.u), (await episodesOf(g.s)).map((e) => [e.state, e.attempt, e.leased, e.completed])], [before, [['CLAIMED', 3, true, false]]], 'no stale commit wrote anything');
    await expireLease(first.episode_id);
    assert.deepEqual(await claim(), [], 'the third lease was lost: no row is returned');
    assert.deepEqual((await episodesOf(g.s)).map((e) => [e.id, e.state, e.attempt, e.completed]), [[first.episode_id, 'EXHAUSTED', 3, true]], 'EXHAUSTED, completed_at set');
    assert.deepEqual(await claim(), [], 'it is not offered again');
    assert.equal(await complete(first.episode_id, 3, full), 'NO_OP', 'an EXHAUSTED row commits nothing');
    assert.deepEqual([await formed(g.u), (await episodesOf(g.s)).map((e) => e.state), (await pendingOf(g.k1.id)).state], [before, ['EXHAUSTED'], 'OPEN']);
  });

  await report.section('EP6 mode change: READING_FORMATION HELD after the claim - COMPLETED, the row DONE, no Reading / move / pending change', async () => {
    const g = await quietStretch();
    const got = claimed(await claim(), g, 1);
    const [before, r0] = [await formed(g.u), await readingRow(g.r0.id)];
    await setMode(g.u, 'READING_FORMATION', 'HELD');
    const rNew = readingOf([g.m1.id, g.m2.id]);
    const formation = formationOf({ readings: [rNew], pendingResolved: [g.k1.id],
      moves: [{ readingId: g.r0.id, expectedVersion: r0.version, supporting: [g.m1.id], contradicting: [], standing: 'SUPPORTED' }] });
    assert.equal(await complete(got.episode_id, 1, formation), 'COMPLETED');
    assert.deepEqual((await episodesOf(g.s)).map((e) => [e.state, e.attempt, e.completed]), [['DONE', 1, true]], 'the row is DONE');
    assert.deepEqual([await formed(g.u), await readingRow(g.r0.id), await readingRow(rNew.id), await pendingOf(g.k1.id)],
      [before, r0, undefined, { state: 'OPEN', since: true, closed: false }], 'nothing was formed');
    assert.deepEqual(await claim(), [], 'a HELD person is offered nothing');
  });

  await report.section('EP7 a RUNNING execution in the conversation: not due; due as soon as it is finished', async () => {
    const g = await quietStretch();
    const running = await execution(g.u, g.s);
    assert.equal((await one('SELECT state FROM public.post_response_intelligence_executions WHERE id = $1', [running])).state, 'RUNNING');
    assert.deepEqual(await claim(), [], 'a RUNNING execution: the stretch is not whole');
    assert.deepEqual(await episodesOf(g.s), []);
    await finish(running);   // its capture never completed: the watermark is still x2
    const got = claimed(await claim(), g, 1);
    assert.deepEqual((await episodesOf(g.s)).map((e) => [e.through, e.state]), [[g.x2, 'CLAIMED']]);
    assert.equal(await complete(got.episode_id, 1, formationOf()), 'COMPLETED');
    assert.deepEqual(await claim(), [], 'nothing is left due by this verifier');
  });

  await report.section('EP8 no starvation: twenty-one older quiet conversations that formed ONE Memory each do not keep a due stretch waiting', async () => {
    // The claim looks at twenty conversations an ask. Were the "two Memories" test made AFTER that limit, these twenty-one
    // (older than the due stretch, never due themselves, never given a watermark row) would fill it on every ask, for ever.
    const u = await person({ READING_FORMATION: 'ACTIVE' });
    for (let n = 0; n < 21; n += 1) await captureAgo(await turn(u, await newSession(u), [newMemory()]), 3000 + n);
    const g = await quietStretch();
    const got = claimed(await claim(), g, 1);
    assert.equal(await complete(got.episode_id, 1, formationOf()), 'COMPLETED');
    assert.deepEqual(await claim(), [], 'nothing is left due by this verifier');
    assert.equal(await count('SELECT count(*) FROM cognition_private.formation_episodes WHERE user_id = $1', [u]), 0, 'the short conversations were given no row');
  });

  await report.section('EP9 a long stretch is read in parts, never cut: fourteen Memories over seven turns -> a part of twelve, then the remaining two; nothing skipped', async () => {
    const u = await person({ READING_FORMATION: 'ACTIVE' });
    const s = await newSession(u);
    const formed = [];
    const turns = [];
    for (let n = 0; n < 7; n += 1) {
      const pair = [newMemory(), newMemory()];
      formed.push(...pair.map((m) => m.id));
      turns.push(await turn(u, s, pair));
    }
    for (const [n, x] of turns.entries()) await captureAgo(x, 300 - n);   // oldest first, all quiet
    const first = claimed(await claim(), { u, s }, 1);
    const ids = (list) => list.map((m) => m.id).sort();
    assert.deepEqual(ids(first.material.formed), formed.slice(0, 12).sort(), 'the first part: the twelve of the first six turns');
    assert.deepEqual((await episodesOf(s)).map((e) => [e.through, e.state, e.at]), [[turns[5], 'CLAIMED', true]], 'its watermark stops at the sixth turn');
    assert.equal(await complete(first.episode_id, 1, formationOf()), 'COMPLETED');
    const second = claimed(await claim(), { u, s }, 1);
    assert.deepEqual(ids(second.material.formed), formed.slice(12).sort(), 'the next part: the remaining two');
    assert.ok(second.material.known.some((k) => k.id === formed[0]), 'what the first part read is now known to the second');
    assert.equal(await complete(second.episode_id, 1, formationOf()), 'COMPLETED');
    assert.deepEqual((await episodesOf(s)).map((e) => [e.through, e.state]), [[turns[5], 'DONE'], [turns[6], 'DONE']]);
    assert.deepEqual(await claim(), [], 'nothing is left due by this verifier');
    evidence.EP9 = [first.material.formed.length, second.material.formed.length];
  });

  // The claim is the canonical Evidence primitive's one READER (verify-migration-0028.mjs admits it by name and asserts
  // its authority). This section is its behaviour: what it hands to formation as `known` is the claimed person's own
  // canonical Evidence, decided by the one primitive, and never anything of anybody else.
  await report.section('EP10 known is the claimed person\'s own canonical Evidence and nothing else: a live Memory the canonical primitive refuses is absent; another person\'s Memory, Reading or conversation never appears', async () => {
    const g = await quietStretch();
    const other = await stretch();   // another ACTIVE person, four live Memories and a Reading of their own; recent, so nothing of theirs is due
    // Two LIVE Memories of g's own that the primitive refuses (a derived insight; a fact with no SELF attribution). No
    // product command writes either as ACTIVE, so they are inserted as the superuser.
    const refused = [randomUUID(), randomUUID()];
    await q(`INSERT INTO public.memories (id, user_id, scope, type, content, source, confidence, importance, status)
             VALUES ($1, $3, 'USER', 'DERIVED_INSIGHT', 'synthetic refused insight', 'USER_STATED', 0.9, 0.6, 'ACTIVE'),
                    ($2, $3, 'USER', 'PERSONAL_FACT', 'synthetic unattributed fact', 'USER_STATED', 0.9, 0.6, 'ACTIVE')`, [...refused, g.u]);
    const sorted = (list) => [...list].sort();
    const liveOf = async (u) => sorted((await rows(
      "SELECT id FROM public.memories WHERE user_id = $1 AND status = 'ACTIVE' AND (expires_at IS NULL OR expires_at > CURRENT_TIMESTAMP)", [u])).map((r) => r.id));
    const canonicalOf = async (u) => sorted((await rows('SELECT memory_id FROM public.canonical_eligible_memory_ids_v1($1, CURRENT_TIMESTAMP)', [u])).map((r) => r.memory_id));
    const mine = [g.k1.id, g.k2.id, g.m1.id, g.m2.id];
    const theirs = [other.k1.id, other.k2.id, other.m1.id, other.m2.id];
    assert.deepEqual(await liveOf(g.u), sorted([...mine, ...refused]), 'the fixture: the two refused Memories are live Memories of this person');
    assert.deepEqual(await canonicalOf(g.u), sorted(mine), 'the canonical primitive refuses both and nothing else');
    assert.deepEqual(await canonicalOf(other.u), sorted(theirs), 'the other person has canonical Evidence of their own in the same database');

    const got = claimed(await claim(), g, 1);
    const known = sorted(got.material.known.map((k) => k.id));
    const formedIds = sorted(got.material.formed.map((m) => m.id));
    assert.deepEqual(formedIds, sorted([g.m1.id, g.m2.id]));
    assert.deepEqual(known, (await canonicalOf(g.u)).filter((id) => !formedIds.includes(id)), 'known = the primitive\'s own answer for this person, less what the stretch formed');
    assert.ok(refused.every((id) => !known.includes(id) && !formedIds.includes(id)), 'a live Memory the primitive refuses is handed to nobody');
    // Everything the claim names - Memories, the Memories its Readings cite, the Readings, the conversation - is this person's.
    const cited = got.material.readings.flatMap((r) => r.evidence.map((e) => e.replace(/^memory:/u, '')));
    const named = [...new Set([...known, ...formedIds, ...cited])];
    assert.deepEqual(sorted((await rows('SELECT id FROM public.memories WHERE id = ANY($1::uuid[]) AND user_id = $2', [named, g.u])).map((r) => r.id)), sorted(named),
      'every Memory the claim names is the claimed person\'s');
    assert.ok(theirs.every((id) => !named.includes(id)), 'no Memory of the other person appears');
    const readingIds = got.material.readings.map((r) => r.id);
    assert.deepEqual(readingIds, [g.r0.id], 'the Readings are this person\'s own');
    assert.ok(!readingIds.includes(other.r0.id), 'the other person\'s Reading does not appear');
    assert.ok(!JSON.stringify(got.material).includes(other.u) && !JSON.stringify(got).includes(other.s), 'the row names no other person and no other conversation');
    assert.deepEqual(await episodesOf(other.s), [], 'the other person\'s conversation was given no row');

    assert.equal(await complete(got.episode_id, 1, formationOf()), 'COMPLETED');
    assert.deepEqual(await claim(), [], 'nothing is left due by this verifier');
    evidence.EP10 = { live: mine.length + refused.length, canonical: mine.length, known: known.length, refused: refused.length, foreign: theirs.length };
    evidence.EP = (await rows('SELECT state, count(*)::int AS n FROM cognition_private.formation_episodes GROUP BY state ORDER BY state')).map((r) => `${r.state}:${r.n}`).join(' ');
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
      (SELECT count(*) FROM cognition_private.formation_episodes WHERE user_id = $1)::int AS episodes,
      (SELECT count(*) FROM cognition_private.activation_modes WHERE user_id = $1)::int AS modes,
      (SELECT count(*) FROM cognition_private.consent_heads WHERE user_id = $1)::int AS heads`, [u]);
    assert.deepEqual(left, { memories: 0, profiles: 0, readings: 0, updates: 0, transitions: 0, executions: 0, episodes: 0, modes: 0, heads: 0 }, `${label}: nothing of the person remains`);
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
  setStage('episodes'); await episodes(report);
  setStage('account');
  await report.section('E1 the account erasure removes everything (formation_episodes included); nothing remains', async () => {
    const [users, held] = [committedUsers.length, await count('SELECT count(*) FROM cognition_private.formation_episodes')];
    assert.ok(held >= 6, 'the erasure is proven on a database that holds watermark rows');
    await erase(); await removeText();
    assert.equal(await count('SELECT count(*) FROM cognition_private.formation_episodes'), 0, 'no watermark row of anyone remains');
    evidence.E1 = { users, episodes: held };
  });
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
