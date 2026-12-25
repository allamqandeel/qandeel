// Real-PostgreSQL verifier for migration 0290 (INTEL-SEMANTIC-REVIEW-01, ARC 2 / Stage 4, Knowledge Integrity): the
// recorded sources of a Memory, the two atomic commands that write them with it, many-to-one replacement, and the
// dependencies' part in deletion, in the read fences and in erasure. Synthetic data only: no provider is called and no
// text of any real conversation exists in this file. Every Memory, sentence, correction, forget and deletion is made by
// the product's own commands as the API calls them (service_role) on 0288 / 0289's fixture: a person, a conversation, a
// turn, a RUNNING fenced execution at attempt 1 with MEMORY_WRITE and the capture effect claimed.
//
// SUPERUSER SHORTCUTS (each named where it is taken; nothing else is written around the product):
//   * "quiet" is made by back-dating ONE column, post_response_intelligence_effects.completed_at (0288's own shortcut)
//   * D1's independent support: one public.memory_typed_confirmations row (0256's own fixture of the person's act)
//   * C1: one residue row inserted with the foreign keys suspended; erasure_remaining_v1 / erase_knowledge_organization_v1
//     read / called directly where a finished run can no longer be stepped (0289's own shortcut)
//   * the reads of cognition_private tables and functions (no application role may read them)
//
//   C0  catalogue: the table (postgres, RLS on, no policy, no application privilege, identifiers only, its four foreign
//       keys, ACCOUNT_CASCADE in the erasure coverage registry); the two commands (definer, postgres, search_path pinned,
//       service_role only); the four internals executable by no application role; the two deletion closures carry the
//       same union; the bar's relations are still inlinable SQL; the erasure step and its residue check carry the edit
//   L1  multi-source provenance: a new Memory's earlier turn and known Memory are recorded with it (v7 and formation v2);
//       a Memory with no other source records nothing; a Memory the command did not write records nothing; the earlier
//       command (v6) still writes none
//   L2  atomicity: a malformed lineage, a turn of another conversation or person, the source turn itself, another person's
//       Memory, an unknown Memory, the Memory itself and a forgotten Memory each refuse the WHOLE command (22023) - no
//       Memory, no row, the effect still CLAIMED - and the same command with a valid lineage then completes
//   L3  many-to-one: one replacement written once replaces every record of the same mistake (none stays ACTIVE, none is
//       kept as history, each names the replacement); a Memory that really ended stays as history; a record the command
//       did not end, and another person's, are untouched; a record ended earlier is replaced too; the Picture sentence
//       that rested on a replaced record drops out and the reply's read holds none of them (its version moves)
//   D1  a forgotten Memory's dependents (to the fixpoint) are barred AT ONCE - not servable, their Picture sentence not
//       valid, not in the reply's read, whose knowledge version moves - while an independent Memory and one the person's
//       own act supports stay; the erasure then removes exactly the closure; CONTROL: with no recorded source (a
//       Memory written before 0290) nothing follows the forgotten Memory
//   S1  a deleted conversation: a Memory of another conversation that rests on one of its Memories is barred at once and
//       erased with it; a Memory of the other conversation with no such source stays
//   C1  consent erasure: no recorded source remains; a row is residue of the run and the erasure removes it
//   I1  isolation: nothing of another person is ever written, replaced or barred (L2, L3 and D1 each carry the control)
//   E1  the account erasure leaves no row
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
const TEXT_VERSION = 'COGNITIVE_ANALYSIS_V9290';
const SOURCES = 'cognition_private.memory_evidence_sources';
const PICTURE = 'cognition_private.personal_picture';
const CLAIM2 = 'SELECT episode_id, user_id, session_id, attempt, material FROM public.server_claim_formation_episode_v2($1::integer, $2::integer)';
const COMPLETE2 = 'SELECT public.server_complete_formation_episode_v2($1::uuid, $2::integer, $3::jsonb, $4::jsonb) AS answer';
const READ = 'SELECT public.server_active_knowledge_v1($1::uuid, $2::uuid[], $3::text[], $4::uuid[], $5::uuid[], $6::text[], $7::text[], $8::text) AS k';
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
  "SELECT outcome FROM cognition_private.operator_set_activation_mode_v1($1, $2, $3, 'VERIFY_0290')", [u, responsibility, mode])).outcome, 'CHANGED');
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
async function execution(u, s) {
  const [turn, id] = [randomUUID(), randomUUID()];
  await q(`INSERT INTO public.conversation_turns (id, session_id, user_id, role, status, content, processing_path, routing_reason, completed_at)
           VALUES ($1, $2, $3, 'USER', 'COMPLETED', 'synthetic fixture turn', 'FAST', 'RUNTIME_ROUTING_V2_FAST_DEFAULT', clock_timestamp())`, [turn, s, u]);
  await q(`INSERT INTO public.post_response_intelligence_executions (id, event_id, user_id, session_id, source_turn_id, event_version, processing_path,
             safety_disposition, state, current_stage, attempt_count) VALUES ($1, $2, $3, $4, $5, '2.0', 'FAST', 'ALLOW', 'RUNNING', 'VERIFIER_0290', 1)`,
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
const V6 = `SELECT public.complete_post_response_personal_capture_v6(${CAPTURE_PARAMS}, $30::integer) AS answer`;
const V7 = `SELECT public.complete_post_response_personal_capture_v7(${CAPTURE_PARAMS}, $30::jsonb, $31::integer) AS answer`;
const FORM2 = `SELECT public.complete_post_response_knowledge_formation_v2(${CAPTURE_PARAMS}, $30::jsonb, $31::jsonb, $32::integer) AS answer`;
/** The 29 capture arguments. `memories` are new SELF Memories {id, content}; `o.ended` ends, `o.forget` forgets, and
 *  `o.correct` ([{old, id, content}]) replaces earlier Memories. Nothing else is commanded. */
function captureArgs(x, memories, o = {}) {
  const c = o.correct ?? [];
  return [x, memories.map((m) => m.id), memories.map(() => 'PERSONAL_FACT'), memories.map((m) => m.content), memories.map(() => 0.65),
    memories.map(() => null), memories.map(() => null), memories.map(() => 'CURRENT'), memories.map((m) => m.subject ?? 'SELF'), memories.map((m) => m.name ?? null), memories.map((m) => m.relation ?? null),
    [], [], [], [], [], [], o.ended ?? [], o.forget ?? [], c.map((k) => k.old), c.map((k) => k.id), c.map(() => 'PERSONAL_FACT'), c.map((k) => k.content),
    c.map(() => 0.65), c.map(() => null), c.map(() => 'CURRENT'), c.map((k) => k.name ?? null), c.map((k) => k.relation ?? null), []];
}
const newMemory = () => { serial += 1; return { id: randomUUID(), content: `حقيقة اصطناعية رقم ${serial} (${randomUUID().slice(0, 8)}) للاختبار.` }; };
const lineageOf = (parts = {}) => ({ sources: [], supersedes: [], ...parts });
const cites = (memory, turnIds = [], memoryIds = []) => ({ memoryId: memory.id ?? memory, turnIds, memoryIds: memoryIds.map((m) => m.id ?? m) });
const formationOf = () => ({ readings: [], moves: [], pendingOpen: [], pendingResolved: [], pendingDropped: [] });
const finish = async (x) => assert.equal((await server(
  "SELECT public.finish_post_response_intelligence_execution_v2($1, 'COMPLETED', 'COMPLETED', 'VERIFIER_0290', 1) AS ok", [x]))[0].ok, true, 'the execution is finished');
const v7 = async (x, list, o = {}) => (await server(V7, [...captureArgs(x, list, o), JSON.stringify(o.lineage ?? lineageOf()), 1]))[0].answer;
/** One finished turn: the capture command v7 (COMPLETED) on a real execution, then the product's finish. */
async function capture(u, s, list, o = {}) {
  const e = await execution(u, s);
  assert.equal(await v7(e.x, list, o), 'COMPLETED', 'the capture command');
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
/** A Memory's recorded sources as sorted "turn:<id>" / "memory:<id>" lines. */
const sourcesOf = async (m) => sorted((await rows(`SELECT source_turn_id AS t, source_memory_id AS m FROM ${SOURCES} WHERE memory_id = $1`, [m.id ?? m]))
  .map((r) => (r.t ? `turn:${r.t}` : `memory:${r.m}`)));
const rowsOf = (u) => count(`SELECT count(*) FROM ${SOURCES} WHERE user_id = $1`, [u]);
const memoriesOf = (u) => count('SELECT count(*) FROM public.memories WHERE user_id = $1', [u]);
const statusOf = async (m) => (await one('SELECT status FROM public.memories WHERE id = $1', [m.id ?? m]))?.status;
const effectOf = async (x) => (await one("SELECT state FROM public.post_response_intelligence_effects WHERE execution_id = $1 AND effect_key = 'UNDERSTANDING_CAPTURE_PROVIDER'", [x]))?.state;
const barred = async (u, m) => (await one("SELECT cognition_private.subject_barred_v1($1, 'MEMORY', $2) AS b", [u, m.id ?? m])).b;
const servable = async (u, list) => sorted((await rows('SELECT s AS id FROM cognition_private.servable_memory_ids_v1($1, $2::uuid[]) s', [u, ids(list)])).map((r) => r.id));
const validOf = (u) => rows('SELECT id FROM cognition_private.personal_picture_valid_v1($1) ORDER BY formed_at, id', [u]);
const read = async (u, retained) => (await server(READ, [u, [], [], [], ids(retained), [], [], null]))[0].k;
const eraseRun = async (run, budget) => (await server('SELECT * FROM public.server_erase_cognitive_run_v1($1, $2)', [run, budget]))[0];
const remaining = async (run) => (await one('SELECT cognition_private.erasure_remaining_v1(r) AS x FROM cognition_private.erasure_runs r WHERE r.id = $1', [run])).x;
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

// ------------------------------------------------------------------------------------------------------------------- C0
async function catalogue(report) {
  await section(report, 'C0 catalogue: the table (default-deny, identifiers only, four foreign keys, erasure coverage); the two commands (definer, postgres, pinned, service_role only); the internals; the two closures; the bar relations; the erasure step and residue check', async () => {
    const t = await one(`SELECT c.relrowsecurity AS rls, pg_get_userbyid(c.relowner) AS o,
      (SELECT count(*) FROM pg_policy p WHERE p.polrelid = c.oid)::int AS policies FROM pg_class c WHERE c.oid = '${SOURCES}'::regclass`);
    assert.deepEqual(t, { rls: true, o: 'postgres', policies: 0 }, 'default-deny: RLS on, no policy, postgres');
    for (const role of ['anon', 'authenticated', 'service_role']) {
      assert.equal((await one(`SELECT has_table_privilege($1, '${SOURCES}', 'SELECT,INSERT,UPDATE,DELETE') AS x`, [role])).x, false, `${role} holds no privilege on the table`);
    }
    assert.deepEqual(await rows(`SELECT a.attname AS c, format_type(a.atttypid, a.atttypmod) AS t FROM pg_attribute a
      WHERE a.attrelid = '${SOURCES}'::regclass AND a.attnum > 0 AND NOT a.attisdropped ORDER BY a.attnum`),
    [{ c: 'memory_id', t: 'uuid' }, { c: 'user_id', t: 'uuid' }, { c: 'source_turn_id', t: 'uuid' }, { c: 'source_memory_id', t: 'uuid' }, { c: 'created_at', t: 'timestamp with time zone' }, { c: 'reviewed_at', t: 'timestamp with time zone' }],
    'identifiers and a time: no text');
    assert.deepEqual((await rows(`SELECT confrelid::regclass::text AS r, confdeltype AS d FROM pg_constraint WHERE conrelid = '${SOURCES}'::regclass AND contype = 'f' ORDER BY 1, conname`)),
      [{ r: 'conversation_turns', d: 'c' }, { r: 'memories', d: 'c' }, { r: 'memories', d: 'c' }, { r: 'users', d: 'c' }], 'each row goes with its Memory, its source and the account');
    assert.deepEqual(await rows("SELECT coverage FROM account_erasure_private.coverage_registry WHERE relation = 'cognition_private.memory_evidence_sources'"), [{ coverage: 'ACCOUNT_CASCADE' }]);
    const fns = await rows(`SELECT p.proname AS f, p.prosecdef AS d, pg_get_userbyid(p.proowner) AS o, p.proconfig AS cfg, pg_get_function_result(p.oid) AS r,
      has_function_privilege('service_role', p.oid, 'EXECUTE') AS s, has_function_privilege('authenticated', p.oid, 'EXECUTE') AS au, has_function_privilege('anon', p.oid, 'EXECUTE') AS an,
      EXISTS (SELECT 1 FROM aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) x WHERE x.grantee = 0 AND x.privilege_type = 'EXECUTE') AS pub
      FROM pg_proc p WHERE p.pronamespace = 'public'::regnamespace
        AND p.proname IN ('complete_post_response_personal_capture_v7', 'complete_post_response_knowledge_formation_v2') ORDER BY 1`);
    assert.deepEqual(fns.map((f) => [f.f, f.d, f.o, f.cfg, f.r, f.s, f.au, f.an, f.pub]), [
      ['complete_post_response_knowledge_formation_v2', true, 'postgres', ['search_path=""'], 'text', true, false, false, false],
      ['complete_post_response_personal_capture_v7', true, 'postgres', ['search_path=""'], 'text', true, false, false, false]], 'the two commands');
    const internals = ['capture_lineage_shape_valid_v1', 'apply_capture_lineage_v1', 'memory_source_independent_v1', 'memories_resting_on_barred_v1',
      'memory_is_current_v1', 'memories_pending_review_v1', 'capture_unlabelled_v1', 'capture_relations_for_v4_v1', 'apply_capture_person_labels_v1',
      'apply_capture_review_v1', 'undo_capture_review_v1'];
    assert.equal(await count('SELECT count(*) FROM pg_proc p WHERE p.pronamespace = \'cognition_private\'::regnamespace AND p.proname = ANY ($1::text[])', [internals]), internals.length, 'the internals');
    // The capture's read of what is known, next version: the server channel only, like v2.
    assert.deepEqual(await one(`SELECT p.prosecdef AS d, pg_get_userbyid(p.proowner) AS o, has_function_privilege('service_role', p.oid, 'EXECUTE') AS s,
      has_function_privilege('authenticated', p.oid, 'EXECUTE') AS au, has_function_privilege('anon', p.oid, 'EXECUTE') AS an
      FROM pg_proc p WHERE p.oid = 'public.background_known_memories_v3(uuid,integer)'::regprocedure`), { d: true, o: 'postgres', s: true, au: false, an: false }, 'the known-items read v3');
    assert.match((await one("SELECT prosrc AS s FROM pg_proc WHERE oid = 'cognition_private.barred_subjects_v1(uuid)'::regprocedure")).s,
      /FROM cognition_private\.memories_pending_review_v1\(p_user_id\) r/u, 'the one definition of "barred" reads what is held for review');
    // The capture commands of earlier migrations are not edited: nothing of the new rules is written into them.
    for (const fn of ['complete_post_response_personal_capture_v4', 'complete_post_response_personal_capture_core_v6']) {
      assert.ok(!/0290/u.test((await one("SELECT prosrc AS s FROM pg_proc WHERE pronamespace = 'public'::regnamespace AND proname = $1", [fn])).s), `${fn} is as its own migration wrote it`);
    }
    assert.ok(!/memory_label_stale_v1|memory_label_rederive_name_v1/u.test((await one("SELECT prosrc AS s FROM pg_proc WHERE proname = 'memory_carry_correction_label_v1'")).s),
      'the request-path label trigger tests no word');
    assert.ok(!/INSERT|UPDATE|DELETE/u.test((await one("SELECT prosrc AS s FROM pg_proc WHERE proname = 'memory_carry_correction_label_v1'")).s),
      'and copies no label unjudged');
    assert.equal(await count(`SELECT count(*) FROM pg_roles r CROSS JOIN pg_proc p WHERE r.rolname IN ('anon', 'authenticated', 'service_role')
      AND p.pronamespace = 'cognition_private'::regnamespace AND has_function_privilege(r.rolname, p.oid, 'EXECUTE')`), 0, 'no application role executes an internal');
    // The two closures carry the same union, and the bar's relations are inlinable SQL that read the new branch.
    const union = /UNION SELECT s\.memory_id FROM cognition_private\.memory_evidence_sources s\s+WHERE s\.user_id = (?:u|p_user) AND s\.source_memory_id = ANY \(v_mem\)\s+AND NOT cognition_private\.memory_source_independent_v1\((?:u|p_user), s\.memory_id\)/u;
    for (const fn of ['cognition_private.memory_deletion_closure_v1(uuid,uuid[])', 'cognition_private.expand_erasure_v1(cognition_private.erasure_runs)']) {
      assert.match((await one('SELECT prosrc AS s FROM pg_proc WHERE oid = $1::regprocedure', [fn])).s, union, `${fn} carries the dependency union`);
    }
    assert.equal(await count(`SELECT count(*) FROM pg_proc WHERE oid IN ('cognition_private.barred_subjects_v1(uuid)'::regprocedure, 'cognition_private.barred_set_v1(uuid)'::regprocedure)
      AND NOT prosecdef AND proconfig IS NULL AND provolatile = 's' AND prolang = (SELECT oid FROM pg_language WHERE lanname = 'sql')`), 2, 'the bar relations stay inlinable SQL');
    assert.match((await one("SELECT prosrc AS s FROM pg_proc WHERE oid = 'cognition_private.barred_subjects_v1(uuid)'::regprocedure")).s,
      /unnest\(cognition_private\.memories_resting_on_barred_v1\(p_user_id\)\)/u, 'the one definition of "barred" reads the dependents');
    const plan = (await rows("EXPLAIN SELECT EXISTS (SELECT 1 FROM cognition_private.barred_subjects_v1($1::uuid) b WHERE b.kind = 'MEMORY' AND b.id = $2::uuid)",
      [randomUUID(), randomUUID()])).map((r) => r['QUERY PLAN']).join('\n');
    assert.ok(!/Function Scan on barred_subjects_v1/u.test(plan) && /subject_id = /u.test(plan), `the relation is still inlined:\n${plan}`);
    // The helper under the bar's relation never reads the relation (no recursion).
    for (const fn of ['memory_source_independent_v1', 'memories_resting_on_barred_v1', 'memory_is_current_v1', 'memories_pending_review_v1']) {
      assert.ok(!/barred_subjects_v1|barred_set_v1|subject_barred_v1|barred_ids_v1/u.test((await one('SELECT prosrc AS s FROM pg_proc WHERE proname = $1', [fn])).s), `${fn} does not read the bar`);
    }
    assert.match((await one("SELECT prosrc AS s FROM pg_proc WHERE oid = 'cognition_private.erase_knowledge_organization_v1(cognition_private.erasure_runs)'::regprocedure")).s,
      /DELETE FROM cognition_private\.memory_evidence_sources s WHERE s\.user_id = p_run\.user_id AND p_run\.origin = 'CONSENT_ERASURE'/u, 'the erasure step');
    assert.ok((await one("SELECT prosrc AS s FROM pg_proc WHERE oid = 'cognition_private.erasure_remaining_v1(cognition_private.erasure_runs)'::regprocedure")).s
      .includes("p_run.origin = 'CONSENT_ERASURE' AND EXISTS (SELECT 1 FROM cognition_private.memory_evidence_sources x WHERE x.user_id = p_run.user_id)"), 'the residue check');
    // A client role is refused.
    for (const role of ['anon', 'authenticated']) {
      await q(`SET ROLE ${role}`);
      try {
        await assert.rejects(q(`SELECT count(*) FROM ${SOURCES}`), (e) => e.code === '42501', `${role} cannot read the table`);
        await assert.rejects(q(V7, [...captureArgs(randomUUID(), []), JSON.stringify(lineageOf()), 1]), (e) => e.code === '42501', `${role} cannot call the command`);
      } finally { await q('RESET ROLE'); }
    }
  });
}

// ------------------------------------------------------------------------------------------------------------------- L1
async function provenance(report) {
  await section(report, 'L1 a new Memory\'s earlier turn and known Memory are recorded with it; one with no other source, and one the command did not write, record nothing; v6 writes none; formation v2 writes them too', async () => {
    const P = await world();
    const k = newMemory();
    const first = await capture(P.u, P.S, [k]);
    assert.deepEqual([await sourcesOf(k), await rowsOf(P.u)], [[], 0], 'a Memory that cites nothing records nothing');
    const [m1, m2] = [newMemory(), newMemory()];
    const second = await capture(P.u, P.S, [m1, m2], { lineage: lineageOf({ sources: [cites(m1, [first.turn], [k])] }) });
    assert.deepEqual(await sourcesOf(m1), sorted([`turn:${first.turn}`, `memory:${k.id}`]), 'the earlier turn and the known Memory');
    assert.deepEqual([await sourcesOf(m2), await rowsOf(P.u)], [[], 2], 'the other Memory of the same command records nothing');
    // A Memory the command does not write (its words are an exact repeat of a known Memory): nothing is recorded for it.
    const repeat = { id: randomUUID(), content: k.content };
    await capture(P.u, P.S, [repeat], { lineage: lineageOf({ sources: [cites(repeat, [second.turn], [m1])] }) });
    assert.deepEqual([await statusOf(repeat), await rowsOf(P.u)], [undefined, 2], 'not written, so nothing recorded');
    // The earlier command is unchanged and records nothing.
    const old = await execution(P.u, P.S);
    const viaV6 = newMemory();
    assert.equal((await server(V6, [...captureArgs(old.x, [viaV6]), 1]))[0].answer, 'COMPLETED');
    await finish(old.x);
    assert.deepEqual([await statusOf(viaV6), await rowsOf(P.u)], ['ACTIVE', 2], 'v6 still completes and writes no source');
    // The formation command, next version (formation ACTIVE): the same provenance in the same transaction.
    const F = await world({ READING_FORMATION: 'ACTIVE' });
    const fk = newMemory();
    const f1 = await capture(F.u, F.L, [fk]);
    const fm = newMemory();
    const e = await execution(F.u, F.L);
    assert.equal((await server(FORM2, [...captureArgs(e.x, [fm]), JSON.stringify(lineageOf({ sources: [cites(fm, [f1.turn], [fk])] })), JSON.stringify(formationOf()), 1]))[0].answer, 'COMPLETED');
    await finish(e.x);
    assert.deepEqual(await sourcesOf(fm), sorted([`turn:${f1.turn}`, `memory:${fk.id}`]), 'formation v2 records them');
    // A repeated command of an execution that no longer holds the claim writes nothing.
    assert.equal(await v7(e.x, [newMemory()], { lineage: lineageOf() }), 'NO_OP', 'NO_OP outside a claimed effect');
    evidence.L1 = { rows: await rowsOf(P.u) + await rowsOf(F.u) };
  });
}

// ------------------------------------------------------------------------------------------------------------------- L2
async function atomicity(report) {
  await section(report, 'L2 atomicity: a malformed lineage and every source that is not the person\'s own, or is no longer there, refuses the WHOLE command - no Memory, no row, the effect still CLAIMED; the valid command then completes', async () => {
    const P = await world();
    const O = await world();
    const k = newMemory();
    const first = await capture(P.u, P.S, [k]);
    const otherSession = await capture(P.u, P.L, [newMemory()]);
    const theirs = newMemory();
    const theirTurn = await capture(O.u, O.S, [theirs]);
    const gone = newMemory();
    await capture(P.u, P.S, [gone]);
    await capture(P.u, P.S, [], { forget: [gone.id] });
    assert.deepEqual([await statusOf(gone), await barred(P.u, gone)], ['DELETED', true], 'the forgotten Memory');
    const e = await execution(P.u, P.S);
    const m = newMemory();
    const before = [await memoriesOf(P.u), await rowsOf(P.u), await memoriesOf(O.u), await rowsOf(O.u)];
    const u = randomUUID();
    const malformed = [null, [], {}, { sources: [] }, { supersedes: [] }, { sources: {}, supersedes: [] }, { sources: [], supersedes: [], extra: [] },
      lineageOf({ sources: [{ memoryId: 'x', turnIds: [first.turn], memoryIds: [] }] }),
      lineageOf({ sources: [{ memoryId: m.id, turnIds: [], memoryIds: [] }] }),                                     // an entry with no source
      lineageOf({ sources: [{ memoryId: m.id, turnIds: [first.turn] }] }),
      lineageOf({ sources: [{ memoryId: m.id, turnIds: ['nope'], memoryIds: [] }] }),
      lineageOf({ sources: [{ memoryId: m.id, turnIds: [1], memoryIds: [] }] }),
      lineageOf({ sources: [{ memoryId: m.id, turnIds: [], memoryIds: Array.from({ length: 7 }, () => randomUUID()) }] }),   // more than six sources
      lineageOf({ sources: [cites(m, [first.turn]), cites(m, [], [k])] }),                                          // the same Memory twice
      lineageOf({ sources: Array.from({ length: 9 }, () => cites(randomUUID(), [first.turn])) }),
      lineageOf({ supersedes: [{ memoryId: u, targetIds: [] }] }),
      lineageOf({ supersedes: [{ memoryId: u, targetIds: Array.from({ length: 9 }, () => randomUUID()) }] }),
      lineageOf({ supersedes: [{ memoryId: u, targetIds: [k.id] }, { memoryId: u, targetIds: [k.id] }] }),
      lineageOf({ supersedes: Array.from({ length: 3 }, () => ({ memoryId: randomUUID(), targetIds: [k.id] })) })];
    for (const lineage of malformed) {
      await refused(() => server(V7, [...captureArgs(e.x, [m]), JSON.stringify(lineage), 1]), 'INVALID_CAPTURE_LINEAGE');
    }
    const unavailable = {
      'a turn of another conversation of the person': cites(m, [otherSession.turn]),
      'the source turn itself': cites(m, [e.turn]),
      'another person\'s turn': cites(m, [theirTurn.turn]),
      'an unknown turn': cites(m, [randomUUID()]),
      'another person\'s Memory': cites(m, [], [theirs]),
      'an unknown Memory': cites(m, [], [randomUUID()]),
      'the Memory itself': cites(m, [], [m]),
      'a forgotten Memory': cites(m, [], [gone]),
      'a good source beside a bad one': cites(m, [first.turn], [k, theirs]),
    };
    for (const [label, source] of Object.entries(unavailable)) {
      await refused(() => server(V7, [...captureArgs(e.x, [m]), JSON.stringify(lineageOf({ sources: [source] })), 1]), 'CAPTURE_SOURCE_UNAVAILABLE');
      assert.deepEqual([await statusOf(m), await effectOf(e.x)], [undefined, 'CLAIMED'], `${label}: the Memory is not written and the effect is still CLAIMED`);
    }
    assert.deepEqual([await memoriesOf(P.u), await rowsOf(P.u), await memoriesOf(O.u), await rowsOf(O.u)], before, 'nothing was written by any refused command, for either person');
    // The same command with a valid lineage completes, on the same execution.
    assert.equal(await v7(e.x, [m], { lineage: lineageOf({ sources: [cites(m, [first.turn], [k])] }) }), 'COMPLETED');
    assert.deepEqual([await statusOf(m), await effectOf(e.x), (await sourcesOf(m)).length], ['ACTIVE', 'COMPLETED', 2], 'the Memory and its two sources, together');
    await finish(e.x);
    evidence.L2 = { malformed: malformed.length, unavailable: Object.keys(unavailable).length };
  });
}

// ------------------------------------------------------------------------------------------------------------------- L3
async function manyToOne(report) {
  await section(report, 'L3 many-to-one: one replacement, written once, replaces every record of the same mistake; a Memory that really ended stays as history; a record not ended by the command and another person\'s are untouched; a record ended earlier is replaced too', async () => {
    const P = await world({ READING_FORMATION: 'ACTIVE', PICTURE: 'ACTIVE' });
    const O = await world();
    const [k1, k2, k3, history, live, endedBefore] = Array.from({ length: 6 }, newMemory);
    await quiet(P, [k1, k2, k3, history, live, endedBefore]);
    const theirs = newMemory();
    await capture(O.u, O.S, [theirs]);
    // DERIVED knowledge on the records (0289's episode commands): one Picture sentence on a record of the mistake, one on an untouched Memory.
    const [g] = await server(CLAIM2, [QUIET_MS, LEASE_MS]);
    assert.deepEqual([g?.user_id, g?.session_id], [P.u, P.S], 'the due stretch');
    assert.equal((await server(COMPLETE2, [g.episode_id, g.attempt, JSON.stringify(formationOf()), JSON.stringify({ keys: [], pictureDrop: [],
      pictureAdd: [{ sentence: 'جملة اصطناعية على سجل الخطأ', memoryIds: [k2.id], readingIds: [] }, { sentence: 'جملة اصطناعية على معرفة باقية', memoryIds: [live.id], readingIds: [] }] })]))[0].answer, 'COMPLETED');
    assert.equal((await validOf(P.u)).length, 2, 'before: both sentences are valid');
    await capture(P.u, P.L, [], { ended: [endedBefore.id] });
    const right = newMemory();
    const before = await memoriesOf(P.u);
    const beforeRead = await read(P.u, [k1, k2, k3, history, live, endedBefore]);
    await capture(P.u, P.L, [], {
      correct: [{ old: k1.id, ...right }],
      // The further records are sent as endings too (capture v4's own validation of each), and one Memory really ended.
      ended: [k2.id, k3.id, history.id],
      lineage: lineageOf({ sources: [cites(right, [], [k1])], supersedes: [{ memoryId: right.id, targetIds: [k2.id, k3.id, live.id, theirs.id, endedBefore.id, randomUUID()] }] }),
    });
    assert.equal(await memoriesOf(P.u), before + 1, 'the replacement is written ONCE');
    assert.deepEqual([await statusOf(right), await statusOf(k1), await statusOf(k2), await statusOf(k3), await statusOf(endedBefore)],
      ['ACTIVE', 'SUPERSEDED', 'SUPERSEDED', 'SUPERSEDED', 'SUPERSEDED'], 'no record of the mistake stays ACTIVE, now or as history');
    assert.equal((await one('SELECT supersedes_memory_id AS s FROM public.memories WHERE id = $1', [right.id])).s, k1.id, 'the replacement succeeds its own target');
    const command = (await one("SELECT id FROM public.background_memory_commands WHERE user_id = $1 AND kind = 'CORRECT' AND new_memory_id = $2", [P.u, right.id])).id;
    assert.deepEqual(await rows(`SELECT memory_id AS m, primary_memory_id AS p, disposition AS d, command_id AS c FROM public.memory_equivalence_dispositions
      WHERE user_id = $1 ORDER BY memory_id`, [P.u]),
    sorted([k2.id, k3.id, endedBefore.id]).map((m) => ({ m, p: right.id, d: 'CORRECTED', c: command })), 'each further record names the replacement and its command');
    // What really ended stays valid history; what the command did not end stays as it was; another person's is untouched.
    assert.deepEqual(await one(`SELECT m.status, p.temporal, p.ended_at IS NOT NULL AS ended FROM public.memories m JOIN public.memory_retrieval_profiles p ON p.memory_id = m.id WHERE m.id = $1`, [history.id]),
      { status: 'ACTIVE', temporal: 'PAST', ended: true }, 'a Memory that was true and ended is kept as history');
    assert.deepEqual([await statusOf(live), await statusOf(theirs)], ['ACTIVE', 'ACTIVE'], 'a record the command did not end, and another person\'s Memory');
    assert.equal(await count('SELECT count(*) FROM public.memory_equivalence_dispositions WHERE user_id = $1', [O.u]), 0, 'nothing of the other person');
    // The replaced records are no longer served, and a later deletion of the replacement takes every one of them.
    assert.deepEqual(await servable(P.u, [right, k1, k2, k3, endedBefore, history, live]), sorted([right.id, history.id, live.id]), 'only the replacement and the untouched Memories are servable');
    const closure = (await one('SELECT cognition_private.memory_deletion_closure_v1($1, $2::uuid[]) AS c', [P.u, [right.id]])).c;
    assert.deepEqual(sorted(closure), sorted([right.id, k1.id, k2.id, k3.id, endedBefore.id]), 'the replacement\'s deletion closure: itself and every record it replaced');
    assert.deepEqual(await sourcesOf(right), [`memory:${k1.id}`], 'the replacement keeps what it rests on');
    // DERIVED knowledge and the reply's read follow through the existing mechanisms: the sentence that rested on a replaced
    // record is no longer valid, the other still is; the read holds the replacement and none of the replaced records; its
    // version moved, so a context built before the correction is stale.
    assert.equal((await validOf(P.u)).length, 1, 'the Picture sentence on a replaced record dropped out');
    const afterRead = await read(P.u, [right, k1, k2, k3, history, live, endedBefore]);
    const text = JSON.stringify(afterRead);
    for (const m of [k1, k2, k3, endedBefore]) assert.ok(!text.includes(m.id) && !text.includes(m.content), 'the read of the reply holds no replaced record');
    assert.deepEqual([afterRead.state, afterRead.picture.length, afterRead.version !== beforeRead.version], ['ACTIVE', 1, true], 'one sentence left, and the knowledge version moved');
    evidence.L3 = { replaced: 4, kept_as_history: 1, sentences_dropped: 1 };
  });
}

// ------------------------------------------------------------------------------------------------------------------- D1
async function deletion(report) {
  await section(report, 'D1 a forgotten Memory\'s dependents are barred at once (not servable, their sentence not valid, not in the reply\'s read, the version moves); an independent Memory and one the person\'s own act supports stay; the erasure removes exactly the closure', async () => {
    const W = await world({ READING_FORMATION: 'ACTIVE', PICTURE: 'ACTIVE' });
    const O = await world();
    const [k, other, d1, d2, both, independent, confirmed] = Array.from({ length: 7 }, newMemory);
    const first = await quiet(W, [k, other, independent]);
    await quiet(W, [d1, both, confirmed], { lineage: lineageOf({ sources: [cites(d1, [first.turn], [k]), cites(both, [], [k, other]), cites(confirmed, [], [k])] }) });
    const third = await quiet(W, [d2], { lineage: lineageOf({ sources: [cites(d2, [], [d1])] }) });
    // The person's own act names `confirmed` (superuser: 0256's fixture of a typed confirmation).
    await q(`INSERT INTO public.memory_typed_confirmations (memory_id, user_id, source_turn_id, basis, command_id) VALUES ($1, $2, $3, 'EXPLICIT_MEMORY_COMMAND', gen_random_uuid())`,
      [confirmed.id, W.u, third.turn]);
    const theirs = newMemory();
    await capture(O.u, O.S, [theirs]);
    // The Personal Picture: one sentence on a dependent, one on the independent Memory (0289's episode commands).
    const [g] = await server(CLAIM2, [QUIET_MS, LEASE_MS]);
    assert.deepEqual([g?.user_id, g?.session_id], [W.u, W.S], 'the due stretch');
    assert.equal((await server(COMPLETE2, [g.episode_id, g.attempt, JSON.stringify(formationOf()), JSON.stringify({ keys: [], pictureDrop: [],
      pictureAdd: [{ sentence: 'جملة اصطناعية على معرفة تابعة', memoryIds: [d1.id], readingIds: [] }, { sentence: 'جملة اصطناعية على معرفة مستقلة', memoryIds: [independent.id], readingIds: [] }] })]))[0].answer, 'COMPLETED');
    const all = [k, other, d1, d2, both, independent, confirmed];
    assert.deepEqual([await servable(W.u, all), (await validOf(W.u)).length], [sorted(ids(all)), 2], 'before: everything is servable and both sentences are valid');
    const beforeRead = await read(W.u, all);
    assert.equal(beforeRead.state, 'ACTIVE');
    // CONTROL (another person, the same commands with NO recorded source - a Memory written before 0290): the forget
    // bars the forgotten Memory and nothing else. The recorded source is what makes a dependent follow the deletion.
    const N = await world();
    const [nk, nd] = [newMemory(), newMemory()];
    await capture(N.u, N.S, [nk]);
    await capture(N.u, N.S, [nd]);
    await capture(N.u, N.L, [], { forget: [nk.id] });
    assert.deepEqual([await barred(N.u, nk), await barred(N.u, nd), await servable(N.u, [nk, nd])], [true, false, [nd.id]], 'CONTROL: with no recorded source nothing follows the forgotten Memory');
    // THE FORGET, by the capture's own command (a turn of the live conversation).
    await capture(W.u, W.L, [], { forget: [k.id] });
    const run = await one("SELECT id, state FROM cognition_private.erasure_runs WHERE user_id = $1 AND origin = 'OWNER_DELETION' AND subject_kind = 'MEMORY' AND subject_id = $2", [W.u, k.id]);
    assert.equal(run?.state, 'PENDING', 'the forget opened its run; nothing has been erased yet');
    const gone = [k, d1, d2, both];
    const kept = [other, independent, confirmed];
    for (const m of gone) assert.equal(await barred(W.u, m), true, 'at once: the forgotten Memory and what rests on it (to the fixpoint) are barred');
    for (const m of kept) assert.equal(await barred(W.u, m), false, 'an independent Memory, the other source and the Memory the person\'s act supports are not');
    assert.equal(await barred(O.u, theirs), false, 'nor anything of another person');
    assert.deepEqual(await servable(W.u, all), sorted(ids(kept)), 'servable: exactly the kept Memories');
    assert.equal((await validOf(W.u)).length, 1, 'the sentence on the dependent is no longer valid; the other still is');
    const afterRead = await read(W.u, all);
    assert.equal(afterRead.state, 'ACTIVE');
    assert.notEqual(afterRead.version, beforeRead.version, 'the person\'s knowledge version moved: an active context built before is stale');
    const text = JSON.stringify(afterRead);
    for (const m of gone) assert.ok(!text.includes(m.id) && !text.includes(m.content), 'the reply\'s read holds nothing of the closure');
    assert.deepEqual([afterRead.picture.length, beforeRead.picture.length], [1, 2], 'and one sentence instead of two');
    // THE ERASURE removes exactly the closure.
    await eraseToEnd(run.id);
    assert.deepEqual([await count('SELECT count(*) FROM public.memories WHERE id = ANY ($1::uuid[])', [ids(gone)]),
      await count("SELECT count(*) FROM public.memories WHERE id = ANY ($1::uuid[]) AND status = 'ACTIVE'", [ids(kept)])], [0, 3], 'the closure is erased; the kept Memories stand');
    assert.equal(await count(`SELECT count(*) FROM ${SOURCES} s WHERE s.user_id = $1 AND (s.memory_id = ANY ($2::uuid[]) OR s.source_memory_id = ANY ($2::uuid[]))`, [W.u, ids(gone)]), 0,
      'no recorded source names an erased Memory');
    assert.deepEqual([await sourcesOf(confirmed), await remaining(run.id)], [[], false], 'the kept Memory no longer cites the erased one, and the run has no residue');
    evidence.D1 = { barred_at_once: gone.length, kept: kept.length };
  });

  await section(report, 'S1 a deleted conversation: a Memory of another conversation that rests on one of its Memories is barred at once and erased with it; a Memory with no such source stays', async () => {
    const W = await world();
    const [m1, m2, m3, m4] = Array.from({ length: 4 }, newMemory);
    const a1 = await capture(W.u, W.S, [m1]);
    await capture(W.u, W.S, [m4], { lineage: lineageOf({ sources: [cites(m4, [a1.turn])] }) });
    await capture(W.u, W.L, [m2, m3], { lineage: lineageOf({ sources: [cites(m2, [], [m1])] }) });
    assert.equal((await server('SELECT outcome FROM public.server_delete_my_cognitive_subject_v1($1, $2, $3, $4)', [W.u, randomUUID(), 'SESSION', W.S]))[0].outcome, 'DELETED');
    assert.deepEqual([await barred(W.u, m1), await barred(W.u, m4), await barred(W.u, m2), await barred(W.u, m3)], [true, true, true, false],
      'at once: the conversation\'s Memories and the Memory elsewhere that rests on one of them; not the unrelated Memory');
    assert.deepEqual(await servable(W.u, [m1, m2, m3, m4]), [m3.id]);
    const run = await one("SELECT id FROM cognition_private.erasure_runs WHERE user_id = $1 AND origin = 'OWNER_DELETION' AND subject_kind = 'SESSION' AND subject_id = $2", [W.u, W.S]);
    await eraseToEnd(run.id);
    assert.deepEqual([await count('SELECT count(*) FROM public.memories WHERE id = ANY ($1::uuid[])', [[m1.id, m2.id, m4.id]]), await statusOf(m3), await rowsOf(W.u)], [0, 'ACTIVE', 0],
      'erased with the conversation; the unrelated Memory stands; no recorded source remains');
    evidence.S1 = { erased: 3, kept: 1 };
  });

  await section(report, 'C1 consent erasure: no recorded source remains; a row is residue of the run and the erasure removes it', async () => {
    const G = await world();
    const [k, m] = [newMemory(), newMemory()];
    const first = await capture(G.u, G.S, [k]);
    await capture(G.u, G.S, [m], { lineage: lineageOf({ sources: [cites(m, [first.turn], [k])] }) });
    assert.equal(await rowsOf(G.u), 2);
    const [answer] = await server('SELECT outcome, run_state FROM public.server_erase_cognitive_understanding_now_v1($1, $2)', [G.u, randomUUID()]);
    assert.deepEqual([answer.outcome, answer.run_state], ['ERASED', 'ERASED'], 'the consent erasure ran to its end');
    assert.equal(await rowsOf(G.u), 0, 'no recorded source remains');
    const run = (await one("SELECT id FROM cognition_private.erasure_runs WHERE user_id = $1 AND origin = 'CONSENT_ERASURE'", [G.u])).id;
    assert.equal(await remaining(run), false, 'the finished run has no residue');
    // RESIDUE PROBE (superuser, rolled back, the foreign keys suspended): a row of the person.
    assert.deepEqual(await control(async () => {
      await q("SET LOCAL session_replication_role = 'replica'");
      await q(`INSERT INTO ${SOURCES} (memory_id, user_id, source_memory_id) VALUES ($1, $2, $3)`, [randomUUID(), G.u, randomUUID()]);
      const before = await remaining(run);
      const erased = Number((await one('SELECT cognition_private.erase_knowledge_organization_v1(r) AS n FROM cognition_private.erasure_runs r WHERE r.id = $1', [run])).n);
      return [before, erased, await remaining(run), await rowsOf(G.u)];
    }), [true, 1, false, 0], 'a row is residue of a consent erasure, and is erased');
    // An owner deletion's step does not sweep the table: only what the foreign keys take with the erased Memories.
    assert.match((await one("SELECT prosrc AS s FROM pg_proc WHERE oid = 'cognition_private.erase_knowledge_organization_v1(cognition_private.erasure_runs)'::regprocedure")).s,
      /p_run\.origin = 'CONSENT_ERASURE';/u);
  });
}

// ------------------------------------------------------------------------------------------------------------------- E1
async function erase(label = 'E1') {
  for (const u of committedUsers.splice(0)) {
    const [del] = await rows(`INSERT INTO personal_data_private.account_deletions (user_id, command_id, status, requested_at, final_at)
        VALUES ($1, gen_random_uuid(), 'SCHEDULED', clock_timestamp() - interval '8 days', clock_timestamp() - interval '1 day') RETURNING id`, [u]);
    const [{ outcome }] = await server('SELECT public.server_erase_account_v1($1) AS outcome', [del.id]);
    assert.equal(outcome, 'ERASED', `${label}: the account is erased`);
    const [left] = await rows(`SELECT (SELECT count(*) FROM ${SOURCES} WHERE user_id = $1)::int AS sources,
      (SELECT count(*) FROM ${PICTURE} WHERE user_id = $1)::int AS sentences,
      (SELECT count(*) FROM public.memories WHERE user_id = $1)::int AS memories,
      (SELECT count(*) FROM public.memory_equivalence_dispositions WHERE user_id = $1)::int AS dispositions,
      (SELECT count(*) FROM public.post_response_intelligence_executions WHERE user_id = $1)::int AS executions`, [u]);
    assert.deepEqual(left, { sources: 0, sentences: 0, memories: 0, dispositions: 0, executions: 0 }, `${label}: nothing of the person remains`);
    await replica(async () => {
      await q('DELETE FROM personal_data_private.account_deletions WHERE user_id = $1', [u]);
      await q('DELETE FROM auth.users WHERE id = $1', [u]);
    });
  }
}


// ------------------------------------------------------------------------------------------------------------------- R1
const KNOWN3 = 'SELECT memory_id, origin_turn_id, rests_on, review FROM public.background_known_memories_v3($1::uuid, $2::integer)';
const labelOf = async (m) => (await one('SELECT person_name AS name, person_relation AS relation FROM public.memory_person_labels WHERE memory_id = $1', [m.id ?? m])) ?? null;
const subjectOf = async (u, m) => (await one('SELECT public.memory_subject_v1($1, $2) AS s', [u, m.id ?? m])).s;
const reviewedOf = async (m) => (await rows(`SELECT reviewed_at IS NOT NULL AS r FROM ${SOURCES} WHERE memory_id = $1 AND source_memory_id IS NOT NULL ORDER BY source_memory_id`, [m.id ?? m])).map((r) => r.r);

async function review(report) {
  await section(report, 'R1 knowledge that rests on knowledge which changed: nothing is decided for the model; the dependent is held back from the reply until the capture has shown it to the model, which sees it first, marked; what the model leaves alone is served again; independent knowledge is never held', async () => {
    const P = await world({ READING_FORMATION: 'ACTIVE', PICTURE: 'ACTIVE' });
    const [base, sibling, apart, dependent, own, wrong, onWrong, pastSource] = Array.from({ length: 8 }, newMemory);
    const first = await quiet(P, [base, sibling, wrong, pastSource]);
    await quiet(P, [apart]);
    await capture(P.u, P.L, [], { ended: [pastSource.id] });
    // Three statements that record a known Memory as a source; one of them is also supported by the person's own act,
    // and one cites a Memory that is ALREADY history when it is written.
    const onPast = newMemory();
    const formed = await quiet(P, [dependent, own, onWrong, onPast], { lineage: lineageOf({ sources: [
      cites(dependent, [], [base]), cites(own, [], [base]), cites(onWrong, [], [wrong]), cites(onPast, [], [pastSource])] }) });
    await q(`INSERT INTO public.memory_typed_confirmations (memory_id, user_id, source_turn_id, basis, command_id) VALUES ($1, $2, $3, 'EXPLICIT_MEMORY_COMMAND', gen_random_uuid())`,
      [own.id, P.u, formed.turn]);
    assert.deepEqual(await reviewedOf(onPast), [true], 'a source cited as history is not something to review later');
    const all = [base, sibling, apart, dependent, own, wrong, onWrong, onPast];
    assert.deepEqual(await servable(P.u, all), sorted(ids(all)), 'before: everything is servable');
    // A derived sentence on the dependent.
    const [g] = await server(CLAIM2, [QUIET_MS, LEASE_MS]);
    assert.deepEqual([g?.user_id, g?.session_id], [P.u, P.S], 'the due stretch');
    assert.equal((await server(COMPLETE2, [g.episode_id, g.attempt, JSON.stringify(formationOf()), JSON.stringify({ keys: [], pictureDrop: [],
      pictureAdd: [{ sentence: 'جملة اصطناعية على معرفة تابعة', memoryIds: [dependent.id], readingIds: [] }, { sentence: 'جملة اصطناعية على معرفة مستقلة', memoryIds: [apart.id], readingIds: [] }] })]))[0].answer, 'COMPLETED');
    assert.equal((await validOf(P.u)).length, 2, 'before: both sentences are valid');
    // What the capture is shown: how the known Memories hang together, by identity.
    const turnA = await execution(P.u, P.L);
    const shown = await server(KNOWN3, [turnA.turn, 40]);
    const of = (list, m) => list.find((r) => r.memory_id === m.id);
    assert.deepEqual(of(shown, dependent).rests_on, [base.id], 'the dependent names what it rests on');
    assert.ok(of(shown, base).origin_turn_id === first.turn && of(shown, sibling).origin_turn_id === first.turn && of(shown, apart).origin_turn_id !== first.turn,
      'Memories formed from one message share its turn');
    assert.ok(shown.every((r) => r.review === false), 'nothing is to review yet');
    const beforeRead = await read(P.u, all);
    // The person's base knowledge ENDS, and a mistaken Memory is CORRECTED, in the turn's one command. Nothing else is touched.
    const right = newMemory();
    assert.equal(await v7(turnA.x, [], { ended: [base.id], correct: [{ old: wrong.id, ...right }], lineage: lineageOf({ sources: [cites(right, [], [wrong])] }) }), 'COMPLETED');
    await finish(turnA.x);
    assert.deepEqual([await statusOf(dependent), await statusOf(onWrong), await statusOf(own), await statusOf(sibling)], ['ACTIVE', 'ACTIVE', 'ACTIVE', 'ACTIVE'], 'no dependent is ended, corrected or erased by the change');
    assert.deepEqual([await barred(P.u, dependent), await barred(P.u, onWrong)], [true, true], 'what rests on the ended and on the corrected Memory is held back');
    assert.deepEqual([await barred(P.u, own), await barred(P.u, sibling), await barred(P.u, apart), await barred(P.u, right), await barred(P.u, onPast)], [false, false, false, false, false],
      'never: what the person\'s own act supports, what was only formed beside it, what is independent, the replacement itself, what cited history');
    assert.deepEqual(await servable(P.u, [dependent, onWrong, own, sibling, apart, right, onPast]), sorted([own.id, sibling.id, apart.id, right.id, onPast.id]), 'the held ones are not servable');
    assert.equal((await validOf(P.u)).length, 1, 'the Picture sentence on a held Memory is not valid meanwhile');
    const heldRead = await read(P.u, [...all, right]);
    const heldText = JSON.stringify(heldRead);
    for (const m of [dependent, onWrong]) assert.ok(!heldText.includes(m.id) && !heldText.includes(m.content), 'the reply\'s read holds no held Memory');
    assert.ok(heldRead.version !== beforeRead.version, 'the knowledge version moved: an active context built before the change is stale');
    assert.equal(await count(`SELECT count(*) FROM cognition_private.erasure_run_subjects WHERE user_id = $1`, [P.u]), 0, 'nothing is queued for erasure by a hold');
    // The next request shows the held Memories FIRST, marked; nothing else is marked.
    const turnB = await execution(P.u, P.L);
    const next = await server(KNOWN3, [turnB.turn, 40]);
    assert.deepEqual(sorted(next.slice(0, 2).map((r) => r.memory_id)), sorted([dependent.id, onWrong.id]), 'the Memories to review come first');
    assert.deepEqual(sorted(next.filter((r) => r.review).map((r) => r.memory_id)), sorted([dependent.id, onWrong.id]), 'and only they are marked');
    assert.deepEqual(sorted((await server(KNOWN3, [turnB.turn, 1])).map((r) => r.memory_id)).length, 1, 'the bound of the read still holds');
    // The model's decision, in that turn's one command: it corrects the one built on the mistake, cites the other in a
    // new statement and leaves it as it is. The command says what it was shown.
    const [fixed, later] = [newMemory(), newMemory()];
    assert.equal(await v7(turnB.x, [later], { correct: [{ old: onWrong.id, ...fixed }],
      lineage: lineageOf({ sources: [cites(later, [], [dependent]), cites(fixed, [], [onWrong, right])], reviewed: [dependent.id, onWrong.id] }) }), 'COMPLETED');
    await finish(turnB.x);
    assert.deepEqual([await statusOf(onWrong), await statusOf(fixed), await statusOf(dependent)], ['SUPERSEDED', 'ACTIVE', 'ACTIVE'], 'a held Memory can be corrected; the other stands');
    assert.deepEqual([await barred(P.u, dependent), await barred(P.u, fixed), await barred(P.u, later)], [false, false, false], 'what the model looked at and left is served again');
    assert.deepEqual(await reviewedOf(dependent), [true], 'the dependency records that it was looked at');
    assert.equal((await validOf(P.u)).length, 2, 'and its Picture sentence is valid again');
    assert.ok((await read(P.u, [...all, right, fixed, later])).version !== heldRead.version, 'the version moved again');
    // A command that names a Memory it was not shown as "to review" changes nothing of a dependency that is not pending.
    assert.deepEqual(await reviewedOf(later), [false], 'a dependency whose source is current stays open: a later change will ask again');
    // Another person's command cannot release anything of this person.
    const O = await world();
    const turnO = await execution(O.u, O.S);
    const [x2, d2] = [newMemory(), newMemory()];
    await capture(P.u, P.L, [x2]);
    await capture(P.u, P.L, [d2], { lineage: lineageOf({ sources: [cites(d2, [], [x2])] }) });
    await capture(P.u, P.L, [], { ended: [x2.id] });
    assert.equal(await barred(P.u, d2), true, 'held');
    assert.equal(await v7(turnO.x, [], { lineage: lineageOf({ reviewed: [d2.id] }) }), 'COMPLETED');
    assert.equal(await barred(P.u, d2), true, 'another person\'s command releases nothing');
    // A malformed list refuses the whole command.
    const turnC = await execution(P.u, P.L);
    for (const bad of [{ reviewed: 'x' }, { reviewed: ['not-a-uuid'] }, { reviewed: [1] }, { reviewed: Array.from({ length: 41 }, () => randomUUID()) }]) {
      await refused(() => v7(turnC.x, [], { lineage: lineageOf(bad) }), 'INVALID_CAPTURE_LINEAGE');
    }
    evidence.R1 = { held: 2, never_held: 5, released: 1, corrected_while_held: 1 };
  });
}

// ------------------------------------------------------------------------------------------------------------------- P1
async function personLabels(report) {
  await section(report, 'P1 who a Memory is about is the model\'s reading: someone else\'s fact with no label is kept as someone else\'s, with no label and no invented person; a correction takes the label given, whatever words occur where; with none given the corrected Memory\'s label stands', async () => {
    const P = await world();
    const unlabelled = { ...newMemory(), subject: 'OTHER' };
    const named = { ...newMemory(), subject: 'OTHER', name: 'سلمى', relation: 'أختي' };
    const mine = newMemory();
    const before = await count('SELECT count(*) FROM public.memory_person_labels');
    await capture(P.u, P.S, [unlabelled, named, mine]);
    assert.deepEqual([await subjectOf(P.u, unlabelled), await labelOf(unlabelled)], ['OTHER', null], 'kept as someone else\'s; no label row, no placeholder left');
    assert.deepEqual(await labelOf(named), { name: 'سلمى', relation: 'أختي' }, 'a given label is kept as given');
    assert.equal(await count('SELECT count(*) FROM public.memory_person_labels') - before, 1, 'exactly one label row was written');
    assert.equal(await count("SELECT count(*) FROM public.memory_person_labels WHERE person_relation = '?'"), 0, 'no placeholder anywhere');
    // The label the model gives for the replacement is taken as given: the name occurs in neither the old nor the new words.
    const r1 = newMemory();
    await capture(P.u, P.S, [], { correct: [{ old: named.id, ...r1, name: 'منى', relation: 'أخت المستخدم الكبرى' }] });
    assert.deepEqual(await labelOf(r1), { name: 'منى', relation: 'أخت المستخدم الكبرى' }, 'the given label, as given');
    // A relation only: the model says the name no longer stands.
    const r2 = newMemory();
    await capture(P.u, P.S, [], { correct: [{ old: r1.id, ...r2, relation: 'أختي' }] });
    assert.deepEqual(await labelOf(r2), { name: null, relation: 'أختي' }, 'the label given is the whole label');
    // No label given: the corrected Memory's label stands, with no test of its words.
    const r3 = newMemory();
    await capture(P.u, P.S, [], { correct: [{ old: r2.id, ...r3 }] });
    assert.deepEqual(await labelOf(r3), { name: null, relation: 'أختي' }, 'the corrected Memory\'s label stands');
    // The unlabelled Memory corrected with no label stays unlabelled; corrected with one, it gains it.
    const [u1, u2] = [newMemory(), newMemory()];
    await capture(P.u, P.S, [], { correct: [{ old: unlabelled.id, ...u1 }] });
    assert.deepEqual([await subjectOf(P.u, u1), await labelOf(u1)], ['OTHER', null], 'still someone else\'s, still no label');
    await capture(P.u, P.S, [], { correct: [{ old: u1.id, ...u2, relation: 'جاري' }] });
    assert.deepEqual(await labelOf(u2), { name: null, relation: 'جاري' }, 'the model may say who it is later');
    // The person's own Memory never carries a label (0173, unchanged).
    const e = await execution(P.u, P.S);
    await refused(() => v7(e.x, [], { correct: [{ old: mine.id, ...newMemory(), name: 'x' }] }), 'INVALID_UNDERSTANDING_CAPTURE');
    evidence.P1 = { unlabelled_kept: 1, labels_as_given: 3 };
  });
}

runVerifier('0290', async (setStage) => {
  await a.connect();
  await q("SET lock_timeout = '20s'");
  await q("SET statement_timeout = '120s'");
  assert.equal(await count('SELECT count(*) FROM cognition_private.consent_texts'), 0, 'the verifier runs on a database whose catalogue is empty');
  assert.deepEqual(await server(CLAIM2, [QUIET_MS, LEASE_MS]), [], 'no stretch of an earlier run is due');
  const report = createScenarioReport('0290', {
    query: q,
    restore: async () => { await q('ROLLBACK').catch(() => undefined); await q('RESET ROLE').catch(() => undefined); },
  });
  setStage('catalogue'); await catalogue(report);
  setStage('provenance'); await provenance(report);
  setStage('atomicity'); await atomicity(report);
  setStage('many-to-one'); await manyToOne(report);
  setStage('deletion'); await deletion(report);
  setStage('review'); await review(report);
  setStage('person-labels'); await personLabels(report);
  setStage('account');
  await section(report, 'E1 the account erasure leaves no recorded source (nor anything else of the person)', async () => {
    const people = [...committedUsers];
    assert.ok(await count(`SELECT count(*) FROM ${SOURCES} WHERE user_id = ANY ($1::uuid[])`, [people]) > 0, 'the erasure is proven on a database that holds recorded sources');
    await erase(); await removeText();
    assert.equal(await count(`SELECT count(*) FROM ${SOURCES}`), 0, 'no recorded source of anyone remains');
    evidence.E1 = { people: people.length };
  });
  report.print();
  console.log(`0290 EVIDENCE ${JSON.stringify(evidence)}`);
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
