// Real-PostgreSQL verifier for migration 0244 (INTEL-SEMANTIC-REVIEW-01, ARC 1 stage 1, WP1.0: the person's own deletion
// commands reach the immediate exclusion of 0236 and the governed erasure of 0237). Synthetic data only: no provider is
// called and no text of any real conversation exists in this file.
//
//   C0  catalogue: the two entry points are service_role's only (definer, postgres-owned, pinned search_path, a 2 s lock
//       wait on the command); the internals are executed by no application role; the install instant is fixed
//   P1  END TO END through the product function: a typed Memory FORGET (server_finalize_memory_control_turn_v2, FORGOTTEN)
//       commits the tombstone; the person's command (server_record_person_deletions_v1) records exactly that Memory's
//       mark (command id = the FORGET row's id) and opens the OWNER_DELETION erasure in the same transaction; from that
//       commit a late write naming the Memory is refused and the read filters drop it; the worker's claim + passes erase
//       the Memory and its control record; nothing resurrectable (the id is refused for ever, nothing is pending, a repeat
//       records nothing)
//   P2  the two-step FORGET (a question, then the answering turn that deletes) is recorded for the ANSWERING turn only
//   P3  the capture's FORGET (background_memory_commands) is found by the sweep and recorded the same way
//   P4  idempotent and exact: a repeated command is the 0235 replay of the same command; a FORGET of one Memory never
//       marks another; another person's deletion is not touched by a call for this person
//   P5  a contended person lock: the command waits at most 2 s, fails whole (55P03), the delete stays committed and the
//       deletion stays pending for the sweep, which records it once the lock is free
//   N1  NEGATIVE CONTROL: before the person's command the same late write PROCEEDS and the read filter still supplies the
//       forgotten Memory - the tombstone alone binds nothing; the command is what binds
//   N2  NEGATIVE CONTROL: a FORGET committed before the install instant is not swept (the cut-over: past tombstones are
//       left to a Product Owner decision)
//   E1  the account erasure still removes everything; nothing remains
//
// SUPERSEDED by 0249 (ISR-01 DEC-11, the Product Owner's Stage 1 Completion Decisions, 2026-12-15: "No gap is accepted
// between confirming a deletion and preventing use on every path"). Once 0249 is applied the after-commit path this file
// proves no longer exists: the suppression is bound INSIDE the deleting transaction (a deferred constraint trigger on the
// deletion records), 0244's two entry points are dropped, and the sweep is removed from the worker. On such a database
// this verifier proves the retirement (S0: the entry points are gone, the internal reader stays and is empty, the install
// instant is unchanged) and the account erasure; verify-migration-0249.mjs proves the successor (every scenario above, at
// the FORGET's own commit, plus the races and the historical tombstones of DEC-12).
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import process from 'node:process';
import pg from 'pg';
import { createScenarioReport } from './verifier-scenarios.mjs';
import { runVerifier } from './public-runtime-verifier-support.mjs';

const URL_ = process.env.DATABASE_URL;
const a = new pg.Client({ connectionString: URL_ });
const b = new pg.Client({ connectionString: URL_ });
const q = (sql, v = []) => a.query(sql, v);
const rows = async (sql, v = []) => (await a.query(sql, v)).rows;
const one = async (sql, v = []) => (await rows(sql, v))[0];
const committedUsers = [];

async function server(sql, v = [], on = a) {
  await on.query('SET ROLE service_role');
  try { return (await on.query(sql, v)).rows; } finally { await on.query('RESET ROLE').catch(() => undefined); }
}
const count = async (sql, v = []) => Number((await one(`SELECT (${sql}) AS n`, v)).n);
const has = async (rel, id, col = 'id') => (await count(`SELECT count(*) FROM ${rel} WHERE ${col} = $1`, [id])) > 0;
const marksOf = async (u) => rows('SELECT subject_kind, subject_id, command_id, reason FROM cognition_private.suppression_marks WHERE user_id = $1 ORDER BY marked_at', [u]);
const record = (u, turn, on = a) => server('SELECT * FROM public.server_record_person_deletions_v1($1, $2)', [u, turn], on);
const pending = async () => server('SELECT * FROM public.server_pending_person_deletions_v1(500)');
const filter = async (fn, u, kind, ids) => (await server(`SELECT subject_id FROM public.${fn}($1, $2, $3)`, [u, kind, ids])).map((r) => r.subject_id);
async function replica(work) {
  await q('BEGIN');
  await q("SET LOCAL session_replication_role = 'replica'");
  try { await work(); await q('COMMIT'); } catch (e) { await q('ROLLBACK'); throw e; }
}

// ------------------------------------------------------------------------------------------------------------ the fixtures
async function person() {
  const id = randomUUID();
  await q('INSERT INTO auth.users(id) VALUES ($1)', [id]);
  committedUsers.push(id);
  return id;
}
async function newSession(u) {
  const id = randomUUID();
  await q("INSERT INTO public.conversation_sessions (id, user_id, status, channel) VALUES ($1, $2, 'ACTIVE', 'TEXT')", [id, u]);
  return id;
}
async function userTurn(u, s, status = 'COMPLETED') {
  const id = randomUUID();
  await q(`INSERT INTO public.conversation_turns (id, session_id, user_id, role, status, content, processing_path, routing_reason, completed_at)
           VALUES ($1, $2, $3, 'USER', $4, 'synthetic fixture turn', 'FAST', 'RUNTIME_ROUTING_V2_FAST_DEFAULT', CASE WHEN $4 = 'COMPLETED' THEN clock_timestamp() END)`,
  [id, s, u, status]);
  return id;
}
async function memory(u, content = 'synthetic fixture memory') {
  const id = randomUUID();
  await q(`INSERT INTO public.memories (id, user_id, scope, type, content, source, confidence, importance, status)
           VALUES ($1, $2, 'USER', 'PERSONAL_FACT', $3, 'USER_STATED', 0.9, 0.5, 'ACTIVE')`, [id, u, content]);
  return id;
}
const V2 = 'SELECT * FROM public.server_finalize_memory_control_turn_v2($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23)';
/** The product function exactly as the API calls it, for a FORGET outcome (typed), as service_role. */
async function finalizeForget(u, s, turn, { outcome = 'FORGOTTEN', target = null, candidates = [], answers = null } = {}) {
  const r = await server(V2, [s, u, turn, randomUUID(), 'FORGET', outcome, target, null, null, null, null, null, null, candidates, answers, null, null,
    `reply:${outcome}`, outcome === 'FORGOTTEN' ? 'reply:TARGET_CHANGED' : null, null, randomUUID(), null, null]);
  return r.map((x) => x.outcome);
}
/** The person's typed FORGET of `m` in a fresh turn of `s`: the product function commits the tombstone. Returns the turn. */
async function forget(u, s, m) {
  const turn = await userTurn(u, s, 'GENERATING');
  assert.deepEqual(await finalizeForget(u, s, turn, { target: m }), ['FORGOTTEN']);
  assert.equal((await one('SELECT status FROM public.memories WHERE id = $1', [m])).status, 'DELETED', 'the existing behaviour: the tombstone');
  return turn;
}
/** A post-response analysis run of a turn (work that started before or after the command). */
async function execution(u, s, turn) {
  const id = randomUUID();
  await q(`INSERT INTO public.post_response_intelligence_executions (id, event_id, user_id, session_id, source_turn_id, event_version, state, current_stage)
           VALUES ($1, gen_random_uuid(), $2, $3, $4, '1.0', 'RUNNING', 'RECEIVED')`, [id, u, s, turn]);
  return id;
}
/** A late knowledge write by that run naming the Memory (0236's fenced memory_retrieval_terms), inside its transaction. */
async function lateWrite(exec, u, m) {
  await q('BEGIN');
  try {
    await q("SELECT set_config('qandeel.post_response_owner', $1, true)", [`${exec}:1`]);
    await q('SAVEPOINT w');
    try {
      await q('INSERT INTO public.memory_retrieval_terms (memory_id, user_id, term) VALUES ($1, $2, $3)', [m, u, 'late-synthetic']);
      await q('RELEASE SAVEPOINT w');
      return { refused: false };
    } catch (e) {
      await q('ROLLBACK TO SAVEPOINT w');
      return { refused: true, code: e.code, message: e.message, detail: e.detail };
    }
  } finally { await q('ROLLBACK'); }
}
const runOf = async (u, id) => (await one("SELECT id, state FROM cognition_private.erasure_runs WHERE user_id = $1 AND subject_kind = 'MEMORY' AND subject_id = $2", [u, id]));
/** The worker's cycle: its claim, then bounded passes of the claimed run until the database says it is done. */
async function workerErases(run) {
  const claimed = (await server('SELECT run_id FROM public.server_claim_cognitive_erasures_v1(500)')).map((r) => r.run_id);
  assert.ok(claimed.includes(run), 'the worker claims the run the person\'s command opened');
  for (let i = 0; i < 60; i += 1) {
    const [r] = await server('SELECT * FROM public.server_erase_cognitive_run_v1($1, $2)', [run, 11]);
    if (r.outcome !== 'IN_PROGRESS') return r.outcome;
  }
  throw new Error('the erasure did not finish in 60 passes');
}

// --------------------------------------------------------------------------------------------------------------- catalogue
async function catalogue(report) {
  await report.section('C0 catalogue: the entry points are service_role\'s only; the internals no role\'s; the install instant is fixed', async () => {
    for (const [f, cfg] of [['server_record_person_deletions_v1(uuid,uuid)', 'search_path="",lock_timeout=2s'], ['server_pending_person_deletions_v1(integer)', 'search_path=""']]) {
      const r = await one(`SELECT p.prosecdef d, pg_get_userbyid(p.proowner) o, has_function_privilege('service_role', p.oid, 'EXECUTE') s,
        has_function_privilege('authenticated', p.oid, 'EXECUTE') au, has_function_privilege('anon', p.oid, 'EXECUTE') an,
        array_to_string(p.proconfig, ',') cfg FROM pg_proc p WHERE p.oid = $1::regprocedure`, [`public.${f}`]);
      assert.deepEqual(r, { d: true, o: 'postgres', s: true, au: false, an: false, cfg }, f);
    }
    assert.deepEqual(await rows(`SELECT p.oid::regprocedure::text f FROM pg_proc p WHERE p.pronamespace = 'cognition_private'::regnamespace
      AND (has_function_privilege('service_role', p.oid, 'EXECUTE') OR has_function_privilege('authenticated', p.oid, 'EXECUTE')
           OR has_function_privilege('anon', p.oid, 'EXECUTE'))`), [], 'no application role executes a cognition_private internal');
    const [x, y] = [await one('SELECT cognition_private.person_commands_installed_at_v1() t'), await one('SELECT cognition_private.person_commands_installed_at_v1() t')];
    assert.ok(x.t instanceof Date && x.t.getTime() === y.t.getTime() && x.t.getTime() <= Date.now(), 'a fixed past instant');
    assert.match((await one("SELECT prosrc FROM pg_proc WHERE oid = 'public.server_record_person_deletions_v1(uuid,uuid)'::regprocedure")).prosrc,
      /public\.server_suppress_cognitive_subjects_v1\(p_user_id, r\.command_id, r\.subject_kind, ARRAY\[r\.subject_id\]\)/u, 'the 0235 command, unchanged, for one subject');
  });
}

// --------------------------------------------------------------------------------------------------------------- scenarios
async function scenarios(report) {
  await report.section('P1 + N1 END TO END: FORGET -> the command -> immediate exclusion -> the worker erases -> nothing resurrectable', async () => {
    const u = await person();
    const s = await newSession(u);
    const m = await memory(u);
    const kept = await memory(u, 'synthetic other memory');
    const before = await userTurn(u, s);
    const turn = await forget(u, s, m);
    const deletion = await one('SELECT id FROM public.memory_control_commands WHERE source_turn_id = $1', [turn]);

    // N1: the tombstone alone binds nothing - the deletion is pending, a late write proceeds, the read filter supplies it.
    assert.deepEqual((await pending()).filter((p) => p.user_id === u), [{ user_id: u, source_turn_id: turn }], 'N1 the committed FORGET is pending');
    const early = await execution(u, s, before);
    assert.equal((await lateWrite(early, u, m)).refused, false, 'N1 without the person\'s command a late write naming the forgotten Memory proceeds');
    assert.deepEqual(await filter('server_cognition_read_filter_v1', u, 'MEMORY', [m]), [m], 'N1 without the command the read filter still supplies it');
    assert.deepEqual(await marksOf(u), [], 'N1 no mark yet');

    // The person's command, after the FORGET's commit.
    assert.deepEqual(await record(u, turn), [{ command_id: deletion.id, subject_kind: 'MEMORY', subject_id: m, outcome: 'SUPPRESSED' }]);
    assert.deepEqual(await marksOf(u), [{ subject_kind: 'MEMORY', subject_id: m, command_id: deletion.id, reason: 'OWNER_DELETION' }], 'exactly the deleted subject');
    assert.equal(await count("SELECT count(*) FROM cognition_private.consent_events WHERE user_id = $1 AND act = 'SUPPRESS' AND command_id = $2", [u, deletion.id]), 1,
      'the person\'s act, under the deletion\'s id');
    const run = await runOf(u, m);
    assert.equal(run?.state, 'PENDING', 'the erasure was opened in the command\'s transaction');
    assert.equal(await count("SELECT count(*) FROM cognition_private.consent_heads WHERE user_id = $1 AND consent_state = 'NOT_GRANTED'", [u]), 1,
      'whatever the consent state (GATE_NOT_INSTALLED): suppression binds');

    // Immediate exclusion from the command's commit: work that began before (and work that begins after) is refused.
    const lateOld = await lateWrite(early, u, m);
    assert.equal(lateOld.refused, true, 'a late write of work begun before the command is refused');
    assert.equal(lateOld.code, 'PT409'); assert.match(lateOld.message, /COGNITION_KNOWLEDGE_DISCARDED/u);
    const after = await userTurn(u, s);
    const fresh = await lateWrite(await execution(u, s, after), u, m);
    assert.deepEqual([fresh.refused, fresh.code, fresh.detail], [true, 'PT409', 'DISCARD_SUPPRESSED'], 'work begun after the command meets the mark itself');
    assert.deepEqual(await filter('server_cognition_read_filter_v1', u, 'MEMORY', [m, kept]), [kept], 'the read filter drops it (use)');
    assert.deepEqual(await filter('server_cognition_suppression_filter_v1', u, 'MEMORY', [m, kept]), [kept], 'and the owner\'s own view drops it');
    assert.deepEqual((await pending()).filter((p) => p.user_id === u), [], 'nothing pending');

    // The worker erases it; nothing resurrectable.
    assert.equal(await workerErases(run.id), 'ERASED');
    assert.equal(await has('public.memories', m), false, 'the forgotten Memory is erased, not a tombstone');
    assert.equal(await has('public.memories', kept), true, 'the other Memory is kept');
    assert.equal(await count('SELECT count(*) FROM public.memory_control_commands WHERE user_id = $1', [u]), 0, 'the FORGET record naming it is erased');
    assert.equal(await count('SELECT count(*) FROM public.memory_retrieval_terms WHERE memory_id = $1', [m]), 0);
    await q('BEGIN');
    try {
      await q('SAVEPOINT r');
      const error = await q(`INSERT INTO public.memories (id, user_id, scope, type, content, source, confidence, importance, status)
           VALUES ($1, $2, 'USER', 'PERSONAL_FACT', 'synthetic fixture memory', 'USER_STATED', 0.9, 0.5, 'ACTIVE')`, [m, u]).then(() => null, (e) => e);
      assert.ok(error && error.code === '55000' && /COGNITION_ERASED_SUBJECT_CANNOT_RETURN/u.test(error.message), 'the id can never be inserted again');
    } finally { await q('ROLLBACK'); }
    assert.deepEqual(await record(u, turn), [], 'a repeat records nothing');
    assert.deepEqual((await pending()).filter((p) => p.user_id === u), [], 'nothing pending after the erasure');
    assert.equal(await has('public.conversation_turns', turn), true, 'the conversation itself stays');
  });

  await report.section('P2 the two-step FORGET is recorded for the answering turn that deleted, never for the question', async () => {
    const u = await person();
    const s = await newSession(u);
    const [m1, m2] = [await memory(u, 'synthetic fact one'), await memory(u, 'synthetic fact two')];
    const question = await userTurn(u, s, 'GENERATING');
    assert.deepEqual(await finalizeForget(u, s, question, { outcome: 'CLARIFICATION_REQUIRED', candidates: [m1, m2] }), ['CLARIFICATION_REQUIRED']);
    assert.deepEqual(await record(u, question), [], 'the question deletes nothing and records nothing');
    const asked = await one('SELECT id FROM public.memory_control_commands WHERE source_turn_id = $1', [question]);
    const answer = await userTurn(u, s, 'GENERATING');
    assert.deepEqual(await finalizeForget(u, s, answer, { target: m2, answers: asked.id }), ['FORGOTTEN']);
    const deleting = await one('SELECT id FROM public.memory_control_commands WHERE source_turn_id = $1', [answer]);
    assert.deepEqual(await record(u, answer), [{ command_id: deleting.id, subject_kind: 'MEMORY', subject_id: m2, outcome: 'SUPPRESSED' }]);
    assert.deepEqual((await marksOf(u)).map((x) => x.subject_id), [m2], 'only the chosen Memory');
    assert.equal((await one('SELECT status FROM public.memories WHERE id = $1', [m1])).status, 'ACTIVE');
  });

  await report.section('P3 the capture\'s FORGET (background_memory_commands) is swept and recorded the same way', async () => {
    const u = await person();
    const s = await newSession(u);
    const turn = await userTurn(u, s);
    const exec = await execution(u, s, turn);
    const m = await memory(u);
    const id = randomUUID();
    // The fixture of what complete_post_response_personal_capture_v6 commits for a recognised "forget that" (0223 v4 body).
    await replica(async () => {
      await q(`INSERT INTO public.background_memory_commands (id, user_id, session_id, source_turn_id, execution_id, kind, target_memory_id)
               VALUES ($1, $2, $3, $4, $5, 'FORGET', $6)`, [id, u, s, turn, exec, m]);
      await q("UPDATE public.memories SET status = 'DELETED' WHERE id = $1", [m]);
    });
    assert.deepEqual((await pending()).filter((p) => p.user_id === u), [{ user_id: u, source_turn_id: turn }], 'the sweep finds it');
    assert.deepEqual(await record(u, turn), [{ command_id: id, subject_kind: 'MEMORY', subject_id: m, outcome: 'SUPPRESSED' }]);
    const run = await runOf(u, m);
    assert.equal(await workerErases(run.id), 'ERASED');
    assert.deepEqual([await has('public.memories', m), await has('public.background_memory_commands', id)], [false, false], 'erased with its command record');
  });

  await report.section('P4 idempotent and exact: a replay is the same command; one Memory never marks another; persons are isolated', async () => {
    const [u, v] = [await person(), await person()];
    const [s, sv] = [await newSession(u), await newSession(v)];
    const [m, other] = [await memory(u), await memory(u, 'synthetic other memory')];
    const mv = await memory(v);
    const turn = await forget(u, s, m);
    const turnV = await forget(v, sv, mv);
    assert.deepEqual(await record(u, turnV), [], 'a call for this person never records another person\'s deletion');
    assert.deepEqual(await marksOf(v), []);
    const deletion = await one('SELECT id FROM public.memory_control_commands WHERE source_turn_id = $1', [turn]);
    const [{ outcome: first }] = await record(u, turn);
    assert.equal(first, 'SUPPRESSED');
    const epoch = Number((await one('SELECT epoch FROM cognition_private.consent_heads WHERE user_id = $1', [u])).epoch);
    // The same command again (an API retry racing the sweep): 0235's replay - no second act, no epoch change.
    const [replayed] = await server('SELECT * FROM public.server_suppress_cognitive_subjects_v1($1, $2, $3, $4)', [u, deletion.id, 'MEMORY', [m]]);
    assert.equal(replayed.outcome, 'SUPPRESSED');
    assert.equal(Number((await one('SELECT epoch FROM cognition_private.consent_heads WHERE user_id = $1', [u])).epoch), epoch, 'no second act');
    assert.equal(await count("SELECT count(*) FROM cognition_private.consent_events WHERE user_id = $1 AND act = 'SUPPRESS'", [u]), 1);
    assert.deepEqual((await marksOf(u)).map((x) => x.subject_id), [m], 'the other Memory is not marked');
    assert.equal(await has('public.memories', other), true);
    assert.deepEqual(await record(v, turnV), [{ command_id: (await one('SELECT id FROM public.memory_control_commands WHERE source_turn_id = $1', [turnV])).id,
      subject_kind: 'MEMORY', subject_id: mv, outcome: 'SUPPRESSED' }]);
  });

  await report.section('P5 a contended lock: the command fails whole after 2 s, the delete stays, the sweep records it once free', async () => {
    const u = await person();
    const s = await newSession(u);
    const m = await memory(u);
    const turn = await forget(u, s, m);
    await b.query('BEGIN');
    try {
      await b.query('SELECT pg_advisory_xact_lock(cognition_private.person_lock_key_v1($1))', [u]);
      const t0 = Date.now();
      const error = await record(u, turn).then(() => null, (e) => e);
      assert.ok(error, 'refused while another transaction holds the person\'s lock');
      assert.equal(error.code, '55P03', error.message);
      assert.ok(Date.now() - t0 < 10_000, 'bounded wait');
    } finally { await b.query('ROLLBACK'); }
    assert.equal((await one('SELECT status FROM public.memories WHERE id = $1', [m])).status, 'DELETED', 'the delete is never undone');
    assert.deepEqual(await marksOf(u), [], 'nothing of the failed command committed');
    const listed = (await pending()).filter((p) => p.user_id === u);
    assert.deepEqual(listed, [{ user_id: u, source_turn_id: turn }], 'it stays pending');
    for (const p of listed) assert.equal((await record(p.user_id, p.source_turn_id))[0].outcome, 'SUPPRESSED', 'the sweep records it');
    assert.deepEqual((await pending()).filter((p) => p.user_id === u), []);
  });

  await report.section('N2 NEGATIVE CONTROL: a FORGET committed before the install instant is not swept (the cut-over)', async () => {
    const u = await person();
    const s = await newSession(u);
    const m = await memory(u);
    const turn = await forget(u, s, m);
    await replica(() => q("UPDATE public.memory_control_commands SET created_at = cognition_private.person_commands_installed_at_v1() - interval '1 day' WHERE source_turn_id = $1", [turn]));
    assert.deepEqual((await pending()).filter((p) => p.user_id === u), [], 'not listed');
    assert.deepEqual(await record(u, turn), [], 'and the command records nothing for it');
    assert.equal((await one('SELECT status FROM public.memories WHERE id = $1', [m])).status, 'DELETED', 'the past tombstone stays as it was');
  });
}

async function erase(label = 'E1') {
  for (const u of committedUsers.splice(0)) {
    const [del] = await rows(`INSERT INTO personal_data_private.account_deletions (user_id, command_id, status, requested_at, final_at)
        VALUES ($1, gen_random_uuid(), 'SCHEDULED', clock_timestamp() - interval '8 days', clock_timestamp() - interval '1 day') RETURNING id`, [u]);
    const [{ outcome }] = await server('SELECT public.server_erase_account_v1($1) AS outcome', [del.id]);
    assert.equal(outcome, 'ERASED', `${label}: the account is erased`);
    const [{ n }] = await rows(`SELECT (SELECT count(*) FROM cognition_private.erasure_runs WHERE user_id = $1)
      + (SELECT count(*) FROM cognition_private.consent_heads WHERE user_id = $1)
      + (SELECT count(*) FROM cognition_private.suppression_marks WHERE user_id = $1)
      + (SELECT count(*) FROM public.memory_control_commands WHERE user_id = $1)
      + (SELECT count(*) FROM public.memories WHERE user_id = $1) AS n`, [u]);
    assert.equal(Number(n), 0, `${label}: nothing of the person remains`);
    await q('BEGIN');
    await q("SET LOCAL session_replication_role = 'replica'");
    await q('DELETE FROM personal_data_private.account_deletions WHERE user_id = $1', [u]);
    await q('DELETE FROM auth.users WHERE id = $1', [u]);
    await q('COMMIT');
  }
}

async function superseded(report) {
  await report.section('S0 SUPERSEDED by 0249: the after-commit entry points are gone; the integrity reader stays and is empty; the install instant is fixed', async () => {
    assert.deepEqual(await rows(`SELECT p.oid::regprocedure::text f FROM pg_proc p WHERE p.pronamespace = 'public'::regnamespace
      AND p.proname IN ('server_record_person_deletions_v1', 'server_pending_person_deletions_v1')`), [], 'both entry points are dropped');
    assert.equal(await count('SELECT count(*) FROM cognition_private.pending_person_deletions_v1(NULL, NULL)'), 0, 'no committed FORGET is unbound');
    const [x, y] = [await one('SELECT cognition_private.person_commands_installed_at_v1() t'), await one('SELECT cognition_private.person_commands_installed_at_v1() t')];
    assert.ok(x.t instanceof Date && x.t.getTime() === y.t.getTime() && x.t.getTime() <= Date.now(), 'a fixed past instant');
    assert.deepEqual(await rows(`SELECT p.oid::regprocedure::text f FROM pg_proc p WHERE p.pronamespace = 'cognition_private'::regnamespace
      AND (has_function_privilege('service_role', p.oid, 'EXECUTE') OR has_function_privilege('authenticated', p.oid, 'EXECUTE')
           OR has_function_privilege('anon', p.oid, 'EXECUTE'))`), [], 'no application role executes a cognition_private internal');
    // The successor binds at the FORGET's own commit: a typed FORGET leaves nothing pending, with its mark under its id.
    const u = await person();
    const s = await newSession(u);
    const m = await memory(u);
    const turn = await forget(u, s, m);
    const deletion = await one('SELECT id FROM public.memory_control_commands WHERE source_turn_id = $1', [turn]);
    assert.deepEqual(await marksOf(u), [{ subject_kind: 'MEMORY', subject_id: m, command_id: deletion.id, reason: 'OWNER_DELETION' }], 'bound at the commit');
  });
}

runVerifier('0244', async (setStage) => {
  await a.connect(); await b.connect();
  await q("SET lock_timeout = '20s'"); await q("SET statement_timeout = '180s'");
  assert.equal(Number((await one('SELECT count(*) n FROM cognition_private.consent_texts')).n), 0, 'the verifier runs on a database whose catalogue is empty');
  const report = createScenarioReport('0244', {
    query: q,
    restore: async () => { await q('ROLLBACK').catch(() => undefined); await q('RESET ROLE').catch(() => undefined); await b.query('ROLLBACK').catch(() => undefined); },
  });
  const supersededBy0249 = (await one("SELECT to_regprocedure('public.server_record_person_deletions_v1(uuid,uuid)') IS NULL AND to_regprocedure('cognition_private.bind_person_deletion_v1()') IS NOT NULL AS s")).s;
  if (supersededBy0249) {
    setStage('superseded'); await superseded(report);
  } else {
    setStage('catalogue'); await catalogue(report);
    setStage('scenarios'); await scenarios(report);
  }
  setStage('erasure');
  await report.section('E1 the account erasure still removes everything; nothing remains', async () => { await erase(); });
  report.print();
  report.assertAllPassed();
}, async () => {
  try { await q('ROLLBACK').catch(() => undefined); await b.query('ROLLBACK').catch(() => undefined); await erase('cleanup'); } finally {
    await a.end().catch(() => undefined); await b.end().catch(() => undefined);
  }
});
