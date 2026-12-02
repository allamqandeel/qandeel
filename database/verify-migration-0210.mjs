// INTEL-RECOVERY-01 - verification of migration 0210 on a real PostgreSQL (the whole chain applied).
//
//   T0  catalogue: the focus writer is exactly its origin statement plus the declared edit (re-derived here); the two new
//       server commands are postgres-owned, service_role only; the diagnostics table is RLS-enabled, granted to no role,
//       registered for the account erasure and cascades from the user, the session and the turn
//   T1  one analysis order for written and spoken messages (P16): a written exchange completed while a call's halves
//       are still open joins the END of the order (after every turn of that call), is idempotent, and the head of the
//       order is still the earliest open half; nothing is deferred when nothing is open; a call in progress refuses; a
//       turn of another person, an uncompleted or unpaired exchange is refused
//   T2  diagnostics are codes, never words: the writer proves the turn is the caller's (the failure-class read too); a word, a sentence, a lower-case
//       code, too many codes, a FAILED row without its class or a class on an ESTABLISHED row are refused
//   The focus-continuity behaviour (an identity-free return to an earlier focus stored, contradictory grounding refused)
//   is proved by verify-migration-0066 against the deployed body (its RE-ANCHORED E. assertions).
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import process from 'node:process';
import { createPersonalReplayRuntime, runVerifier } from './replay-personal-verifier-support.mjs';
import { createScenarioReport } from './verifier-scenarios.mjs';
import { VOICE_CONSENT_V3 } from './qandeel-voice-0188-anchor.mjs';
import { readFileSync } from 'node:fs';
import { SUBSTITUTIONS, TAG, substitutedBody, substitutedStatement } from './intel-recovery-0210-substitutions.mjs';

const rt = createPersonalReplayRuntime(process.env.DATABASE_URL);
const { q, rows, asRole } = rt;
const owner = () => asRole('postgres');
const rejected = (operation, codes, message) => rt.rejected(operation, codes, message);

const DEFER = 'public.server_defer_text_exchange_to_analysis_order_v1(uuid,uuid,uuid,uuid)';
const RECORD = 'public.server_record_semantic_analysis_diagnostics_v1(uuid,uuid,uuid,text,text,text,text[],integer)';
const READ_CLASS = 'public.server_read_semantic_failure_class_v1(uuid,uuid)';
const READ_COMMAND = 'public.server_read_turn_is_memory_command_v1(uuid,uuid)';
const PERSIST = 'public.persist_conversation_unit_focus_semantics_v1(public.conversation_units,uuid,jsonb,bigint)';
const DIAGNOSTICS = 'voice_private.semantic_analysis_diagnostics';
const LIVE = 'PERSONAL_LIVE_CALL';
const MIGRATION = readFileSync(new URL('./migrations/0210_intel_recovery_01_v1.sql', import.meta.url), 'utf8');

// ------------------------------------------------------------------ helpers (the 0192 fixtures)
async function server(sql, values = []) {
  await asRole('service_role');
  const result = await rows(sql, values);
  await owner();
  return result;
}
const one = async (sql, values = []) => (await server(sql, values))[0];
async function human() {
  const id = randomUUID();
  await rt.provisionHumans([id]);
  return id;
}
async function newSession(user) {
  const id = randomUUID();
  await owner();
  await q("INSERT INTO public.conversation_sessions (id, user_id, status, channel) VALUES ($1, $2, 'ACTIVE', 'TEXT')", [id, user]);
  return id;
}
async function setGate(flag = 'ENABLED', requirements = 'SATISFIED') {
  await owner();
  await rows("SELECT * FROM voice_private.set_voice_launch_capability_v1($1, $2, $3, 'verify-0210', 'real-PostgreSQL proof')",
    [LIVE, flag, requirements]);
}
async function activeCall() {
  const user = await human();
  const session = await newSession(user);
  await setGate();
  assert.equal((await one('SELECT * FROM public.server_grant_voice_recording_consent_v1($1, $2, $3)', [user, randomUUID(), VOICE_CONSENT_V3])).outcome, 'GRANTED');
  const call = randomUUID();
  assert.equal((await one('SELECT * FROM public.server_begin_call_v1($1, $2, $3, $4)', [user, session, call, randomUUID()])).outcome, 'BEGUN');
  const a = await one('SELECT * FROM public.server_activate_call_v1($1, $2, 1)', [user, call]);
  assert.equal(a.outcome, 'ACTIVE');
  return { user, session, call, recording: a.recording_id, epoch: 1, next: 0, end: 0 };
}
/** A spoken turn committed with Safety stored: its USER half is queued. */
async function spokenTurn(x) {
  const r0 = await one('SELECT * FROM public.server_add_call_segment_v2($1, $2, $3, $4, $5, $6, $7, 4096, 20)',
    [x.user, x.recording, x.epoch, 'USER', x.next, x.end, x.end + 1000]);
  assert.equal(r0.outcome, 'ADDED');
  x.next += 1;
  x.end += 1000;
  const r = await one('SELECT * FROM public.server_commit_live_call_turn_v1($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)',
    [x.user, x.call, x.epoch, randomUUID(), randomUUID(), 'SPEECH', 'كنت بفكر أفتح كافيه', 'HIGH', x.end - 1000, x.end, [], randomUUID(), randomUUID()]);
  assert.equal(r.outcome, 'COMMITTED');
  assert.equal((await one('SELECT * FROM public.server_store_call_turn_safety_v1($1, $2, $3, $4)', [x.user, x.call, r.call_turn_index, 'ALLOW'])).outcome, 'STORED');
  return { idx: r.call_turn_index, turn: r.turn_id };
}
const endCall = async (x) => (await one('SELECT * FROM public.server_end_call_v1($1, $2, $3, $4)', [x.user, x.call, x.epoch, 'USER_ENDED'])).outcome;
/** A completed written exchange of the session (as the REST path leaves it). */
async function writtenExchange(user, session, status = 'COMPLETED') {
  const [u, a] = [randomUUID(), randomUUID()];
  await owner();
  await q(`INSERT INTO public.conversation_turns (id, session_id, user_id, role, status, content, processing_path, routing_reason, completed_at)
           VALUES ($1, $3, $4, 'USER', 'COMPLETED', 'المكان ده محتاج إيه؟', 'FAST', 'RUNTIME_ROUTING_V2_FAST_DEFAULT', clock_timestamp()),
                  ($2, $3, $4, 'ASSISTANT', $5, 'رد مكتوب', 'FAST', 'RUNTIME_ROUTING_V2_FAST_DEFAULT', CASE WHEN $5 = 'COMPLETED' THEN clock_timestamp() END)`,
  [u, a, session, user, status]);
  await q('UPDATE public.conversation_turns SET source_turn_id = $1 WHERE id = $2', [u, a]);
  return { u, a };
}
const defer = async (user, session, e) => (await one(`SELECT ${DEFER.replace(/\(uuid.*$/u, '')}($1, $2, $3, $4) AS outcome`, [user, session, e.u, e.a])).outcome;
const record = (user, session, turn, path, outcome, cls, codes, attempt = null) =>
  server(`SELECT ${RECORD.replace(/\(uuid.*$/u, '')}($1, $2, $3, $4, $5, $6, $7, $8)`, [user, session, turn, path, outcome, cls, codes, attempt]);
const head = async (session) => (await rows('SELECT call_id, call_turn_index, half FROM voice_private.call_analysis_head_v1($1)', [session]))[0];

// ------------------------------------------------------------------ T0 catalogue
async function verifyCatalogue(report) {
  await report.section('T0a the focus writer is its origin statement plus the declared edit; the withdrawn rule is gone', async () => {
    const [substitution] = SUBSTITUTIONS;
    assert.ok(MIGRATION.includes(substitutedStatement(substitution)), '0210 writes the re-derived statement verbatim');
    const [{ src }] = await rows('SELECT prosrc AS src FROM pg_proc WHERE oid = $1::regprocedure', [PERSIST]);
    assert.equal(src, substitutedBody(substitution), 'the deployed body is the derived body');
    assert.ok(src.includes(TAG));
    assert.ok(!src.includes('Identity-free continuation is legitimate only for the current focus'));
    assert.ok(src.includes('Identity-specific continuity needs a RESOLVED reference'), 'contradictory grounding stays refused');
    assert.ok(src.includes("'UNKNOWN_FOCUS_CANDIDATE'"), 'an unknown focus stays refused');
  });
  await report.section('T0b the server commands: postgres-owned, SECURITY DEFINER with an empty search_path, service_role only', async () => {
    for (const fn of [DEFER, RECORD, READ_CLASS, READ_COMMAND]) {
      const [p] = await rows(`SELECT pg_get_userbyid(proowner) AS owner, prosecdef AS definer, proconfig AS config FROM pg_proc WHERE oid = $1::regprocedure`, [fn]);
      assert.deepEqual([p.owner, p.definer, p.config], ['postgres', true, ['search_path=""']], fn);
      for (const role of ['anon', 'authenticated']) {
        const [{ ok }] = await rows('SELECT has_function_privilege($1, $2, \'EXECUTE\') AS ok', [role, fn]);
        assert.equal(ok, false, `${role} cannot execute ${fn}`);
      }
      const [{ ok }] = await rows('SELECT has_function_privilege(\'service_role\', $1, \'EXECUTE\') AS ok', [fn]);
      assert.equal(ok, true, `service_role executes ${fn}`);
    }
  });
  await report.section('T0c the diagnostics: RLS, no grant, no policy, ACCOUNT_CASCADE, codes-only shape', async () => {
    const [t] = await rows(`SELECT pg_get_userbyid(c.relowner) AS owner, c.relrowsecurity AS rls,
        (SELECT count(*)::int FROM pg_policy p WHERE p.polrelid = c.oid) AS policies FROM pg_class c WHERE c.oid = $1::regclass`, [DIAGNOSTICS]);
    assert.deepEqual([t.owner, t.rls, t.policies], ['postgres', true, 0]);
    for (const role of ['anon', 'authenticated', 'service_role']) {
      for (const privilege of ['SELECT', 'INSERT', 'UPDATE', 'DELETE']) {
        const [{ ok }] = await rows('SELECT has_table_privilege($1, $2, $3) AS ok', [role, DIAGNOSTICS, privilege]);
        assert.equal(ok, false, `${role} ${privilege}`);
      }
    }
    const [{ coverage }] = await rows('SELECT coverage FROM account_erasure_private.coverage_registry WHERE relation = $1', [DIAGNOSTICS]);
    assert.equal(coverage, 'ACCOUNT_CASCADE');
    const fks = await rows("SELECT confrelid::regclass::text AS target, confdeltype AS del FROM pg_constraint WHERE conrelid = $1::regclass AND contype = 'f' ORDER BY 1", [DIAGNOSTICS]);
    assert.deepEqual(fks, [{ target: 'conversation_sessions', del: 'c' }, { target: 'conversation_turns', del: 'c' }, { target: 'users', del: 'c' }]);
    const columns = (await rows("SELECT attname FROM pg_attribute WHERE attrelid = $1::regclass AND attnum > 0 AND NOT attisdropped ORDER BY attnum", [DIAGNOSTICS])).map((r) => r.attname);
    assert.deepEqual(columns, ['id', 'user_id', 'session_id', 'source_turn_id', 'analysis_path', 'outcome', 'failure_class', 'codes', 'attempt', 'recorded_at'], 'no column can hold content');
  });
}

// ------------------------------------------------------------------ T1 / T2 behaviour (one rolled-back transaction)
async function verifyBehaviour(report) {
  await owner();
  await q('BEGIN');
  try {
    await report.isolated('T1a a written exchange after a call with open halves joins the END of the order, once', async () => {
      const x = await activeCall();
      const t1 = await spokenTurn(x);
      const t2 = await spokenTurn(x);
      assert.equal(await endCall(x), 'ENDED');
      const before = await head(x.session);
      assert.equal(before.call_id, x.call);
      const e = await writtenExchange(x.user, x.session);
      assert.equal(await defer(x.user, x.session, e), 'DEFERRED');
      const [item] = await rows("SELECT call_turn_index, half, assistant_turn_id, queue_state FROM voice_private.call_analysis_queue WHERE turn_id = $1", [e.u]);
      assert.equal(item.half, 'EXCHANGE');
      assert.equal(item.assistant_turn_id, e.a);
      assert.equal(item.queue_state, 'PENDING');
      const [{ last }] = await rows('SELECT max(call_turn_index)::int AS last FROM voice_private.call_analysis_queue WHERE call_id = $1 AND turn_id <> $2', [x.call, e.u]);
      assert.ok(item.call_turn_index > last && item.call_turn_index > t2.idx && t2.idx > t1.idx, 'after every turn of the call');
      assert.deepEqual(await head(x.session), before, 'the head is still the earliest open half, never the written exchange');
      assert.equal(await defer(x.user, x.session, e), 'ALREADY_QUEUED');
      const e2 = await writtenExchange(x.user, x.session);
      assert.equal(await defer(x.user, x.session, e2), 'DEFERRED');
      const [second] = await rows('SELECT call_turn_index FROM voice_private.call_analysis_queue WHERE turn_id = $1', [e2.u]);
      assert.equal(second.call_turn_index, item.call_turn_index + 1, 'written exchanges keep their own order');
    });
    await report.isolated('T1b nothing open: NOT_DEFERRED (the written path establishes now); nothing queued', async () => {
      const user = await human();
      const session = await newSession(user);
      const e = await writtenExchange(user, session);
      assert.equal(await defer(user, session, e), 'NOT_DEFERRED');
      const [{ n }] = await rows('SELECT count(*)::int AS n FROM voice_private.call_analysis_queue WHERE session_id = $1', [session]);
      assert.equal(n, 0);
    });
    await report.isolated('T1c every open item settled: NOT_DEFERRED', async () => {
      const x = await activeCall();
      await spokenTurn(x);
      assert.equal(await endCall(x), 'ENDED');
      await q("UPDATE voice_private.call_analysis_queue SET queue_state = 'COMPLETE', settled_at = clock_timestamp() WHERE call_id = $1", [x.call]);
      assert.equal(await defer(x.user, x.session, await writtenExchange(x.user, x.session)), 'NOT_DEFERRED');
    });
    await report.isolated('T1d a call in progress refuses (a written turn is not admitted during a call); nothing written', async () => {
      const x = await activeCall();
      await spokenTurn(x);
      // A written exchange inserted by the owner around the admission guard (the guard is 0192's; this proves 0210 alone).
      await q('ALTER TABLE public.conversation_turns DISABLE TRIGGER USER');
      const e = await writtenExchange(x.user, x.session);
      await q('ALTER TABLE public.conversation_turns ENABLE TRIGGER USER');
      await rejected(() => defer(x.user, x.session, e), ['55000'], /LIVE_CALL_IN_PROGRESS/u);
      const [{ n }] = await rows('SELECT count(*)::int AS n FROM voice_private.call_analysis_queue WHERE turn_id = $1', [e.u]);
      assert.equal(n, 0);
    });
    await report.isolated('T1e another person, an uncompleted reply, an unpaired turn: TEXT_EXCHANGE_NOT_DEFERRABLE', async () => {
      const x = await activeCall();
      await spokenTurn(x);
      assert.equal(await endCall(x), 'ENDED');
      const mine = await writtenExchange(x.user, x.session);
      const stranger = await human();
      await rejected(() => defer(stranger, x.session, mine), ['22023'], /TEXT_EXCHANGE_NOT_DEFERRABLE/u);
      const pending = await writtenExchange(x.user, x.session, 'GENERATING');
      await rejected(() => defer(x.user, x.session, pending), ['22023'], /TEXT_EXCHANGE_NOT_DEFERRABLE/u);
      await rejected(() => defer(x.user, x.session, { u: mine.u, a: pending.a }), ['22023'], /TEXT_EXCHANGE_NOT_DEFERRABLE/u);
      await rejected(() => defer(x.user, x.session, { u: mine.u, a: null }), ['22023'], /VOICE_REQUEST_INVALID/u);
    });

    await report.isolated('T2a diagnostics: codes recorded for the caller\'s own turn; a foreign turn refused', async () => {
      const user = await human();
      const session = await newSession(user);
      const e = await writtenExchange(user, session);
      await record(user, session, e.u, 'TEXT', 'ESTABLISHED', null, ['FOCUS_GROUNDING_PROMOTED', 'THREAD_CONTINUITY_HELD_INVALID_PROVIDER_PAYLOAD'], 1);
      await record(user, session, e.u, 'CALL_HALF', 'FAILED', 'PROVIDER_TIMEOUT', [], 2);
      await record(user, session, e.u, 'TEXT', 'DEFERRED', null, [], null);
      const stored = await rows('SELECT analysis_path, outcome, failure_class, codes FROM voice_private.semantic_analysis_diagnostics WHERE source_turn_id = $1 ORDER BY id', [e.u]);
      assert.equal(stored.length, 3);
      assert.deepEqual(stored[0].codes, ['FOCUS_GROUNDING_PROMOTED', 'THREAD_CONTINUITY_HELD_INVALID_PROVIDER_PAYLOAD']);
      const stranger = await human();
      const strangerSession = await newSession(stranger);
      const latest = async (who) => (await one('SELECT public.server_read_semantic_failure_class_v1($1, $2) AS c', [who, e.u])).c;
      assert.equal(await latest(user), 'PROVIDER_TIMEOUT', 'the latest FAILED class of the turn');
      assert.equal(await latest(stranger), null, 'nothing of another person');
      await rejected(() => record(stranger, strangerSession, e.u, 'TEXT', 'ESTABLISHED', null, []), ['42501'], /DIAGNOSTICS_SOURCE_NOT_OWNED/u);
      await rejected(() => record(user, strangerSession, e.u, 'TEXT', 'ESTABLISHED', null, []), ['42501'], /DIAGNOSTICS_SOURCE_NOT_OWNED/u);
    });
    await report.isolated('T2b diagnostics hold no words: content-shaped codes, too many codes and an incoherent class are refused', async () => {
      const user = await human();
      const session = await newSession(user);
      const e = await writtenExchange(user, session);
      for (const codes of [['كافيه'], ['opening a cafe'], ['lower_case'], ['A B'], ['A', null], [''], Array.from({ length: 65 }, () => 'X'), ['X'.repeat(65)]]) {
        await rejected(() => record(user, session, e.u, 'TEXT', 'ESTABLISHED', null, codes), ['23514'], /semantic_analysis_diagnostics_codes_check/u);
      }
      await rejected(() => record(user, session, e.u, 'TEXT', 'FAILED', null, []), ['23514'], /semantic_analysis_diagnostics_class_check/u);
      await rejected(() => record(user, session, e.u, 'TEXT', 'ESTABLISHED', 'PROVIDER_TIMEOUT', []), ['23514'], /semantic_analysis_diagnostics_class_check/u);
      await rejected(() => record(user, session, e.u, 'TEXT', 'FAILED', 'SOMETHING_ELSE', []), ['23514'], /semantic_analysis_diagnostics_class_check/u);
      await rejected(() => record(user, session, e.u, 'VOICE', 'ESTABLISHED', null, []), ['23514'], /semantic_analysis_diagnostics_path_check/u);
    });
    await report.isolated('T3 a Memory command turn is read structurally and content-free, and only for its owner', async () => {
      const user = await human();
      const session = await newSession(user);
      const command = await writtenExchange(user, session);
      const ordinary = await writtenExchange(user, session);
      await owner();
      await q(`INSERT INTO public.memory_control_commands (id, user_id, session_id, source_turn_id, kind, outcome)
               VALUES ($1, $2, $3, $4, 'INSPECT', 'NOTHING_REMEMBERED')`, [randomUUID(), user, session, command.u]);
      const isCommand = async (who, turn) => (await one('SELECT public.server_read_turn_is_memory_command_v1($1, $2) AS c', [who, turn])).c;
      assert.equal(await isCommand(user, command.u), true, 'the turn that issued a Memory command');
      assert.equal(await isCommand(user, ordinary.u), false, 'an ordinary turn');
      assert.equal(await isCommand(await human(), command.u), false, 'nothing of another person');
    });
    await report.isolated('T2c the account erasure removes the person\'s diagnostics with the person', async () => {
      const user = await human();
      const session = await newSession(user);
      const e = await writtenExchange(user, session);
      await record(user, session, e.u, 'TEXT', 'ESTABLISHED', null, []);
      const [del] = await rows(`INSERT INTO personal_data_private.account_deletions (user_id, command_id, status, requested_at, final_at)
          VALUES ($1, gen_random_uuid(), 'SCHEDULED', clock_timestamp() - interval '8 days', clock_timestamp() - interval '1 day') RETURNING id`, [user]);
      assert.equal((await one('SELECT public.server_erase_account_v1($1) AS outcome', [del.id])).outcome, 'ERASED');
      const [{ n }] = await rows('SELECT count(*)::int AS n FROM voice_private.semantic_analysis_diagnostics WHERE user_id = $1', [user]);
      assert.equal(n, 0);
    });
  } finally {
    await q('ROLLBACK');
    await owner();
  }
  const [left] = await rows("SELECT count(*)::int AS n FROM voice_private.voice_launch_capability_states WHERE feature_flag_state <> 'DISABLED' OR launch_requirements_state <> 'UNSATISFIED'");
  assert.equal(left.n, 0, 'every scope DISABLED / UNSATISFIED again');
}

runVerifier('0210', async (setStage) => {
  await rt.client.connect();
  await q("SET lock_timeout = '10s'");
  await q("SET statement_timeout = '120s'");
  const report = createScenarioReport('0210', { query: q, restore: () => owner() });
  setStage('catalogue');
  await verifyCatalogue(report);
  setStage('behaviour');
  await verifyBehaviour(report);
  report.print();
  report.assertAllPassed();
}, () => rt.client.end().catch(() => undefined));
