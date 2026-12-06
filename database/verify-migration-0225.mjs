// CROSS-TOPIC-KNOWLEDGE-LINKS-01 (QAN-BL-INTEL-13), Task 6 workstream B4 (PO Q4): verification of migration 0225 on a real
// PostgreSQL (the whole chain applied). Synthetic data only: no provider is called and no text of any real conversation
// exists in this file. Every behaviour scenario runs inside one transaction that is rolled back.
//
//   P0  catalogue: the settlement keeps its signature, owner, definer, empty search_path, VOLATILE and the server channel
//       only; 0191's analysis policy is unchanged (3, 2 s, 300 s, 2000 per day, 2, 120 s)
//   P1  an UNPAID failure (PROVIDER_UNREACHABLE) parks with the bounded retries' own doubling capped at the parked delay:
//       2 s, 4 s (RETRY_WAIT, unchanged), then PARKED 8, 16, 32, 64, 128, 256, 300, 300 s
//   P2  DEFERRED and TRANSPORT (the other unpaid classes) park 8 s at the bound
//   P3  a paid class at the bound (PROVIDER_TIMEOUT / PROVIDER_REJECTED, should one ever reach it) still parks the fixed
//       300 s - no paid retry is accelerated
//   P4  the claim still refuses before next_attempt_at (WAITING), counts every probe in the person's daily attempt budget,
//       and parks BUDGET_EXHAUSTED at the budget (unchanged). TASK 6 OC-B re-anchor (declared): its probes are emitted
//       requests (a PENDING analysis ledger row each), because since 0231 a probe that provably began no provider attempt
//       gives its daily attempt back (verify-migration-0231.mjs U1), and an item's first attempt is not counted (F1)
//   P5  a stale holder's settlement is NOT_HOLDER and changes nothing; RELEASE refunds (unchanged)
//   N1  NEGATIVE CONTROL: 0221's settlement re-installed (in the rolled-back transaction) parks the same unpaid failure
//       300 s - P1 detects the defect this migration corrects
//   ROUND 3 (the review's B4 recovery signal and S1 lock order):
//   W1  the recovery signal: a PARKED PROVIDER_UNREACHABLE / DEFERRED item is woken (its next attempt now, the session
//       answered) ONCE in its life - woken, probed and parked again it keeps its own backoff and is not woken again;
//       TRANSPORT and RETRY_WAIT items are never woken; the limit holds
//   L1  the settlement takes the session lease row before the item (the claim's and the heartbeat's order; the
//       two-connection deadlock proof is t6/b/r3-lock-order-probe.mjs)
//   N2  NEGATIVE CONTROL: a wake without its once-per-item mark wakes the same item twice (W1 fails)
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import process from 'node:process';
import { createPersonalReplayRuntime, runVerifier } from './replay-personal-verifier-support.mjs';
import { createScenarioReport } from './verifier-scenarios.mjs';

const rt = createPersonalReplayRuntime(process.env.DATABASE_URL);
const { q, rows, asRole } = rt;
const owner = () => asRole('postgres');

const SETTLE = 'public.server_settle_call_analysis_item_v1(uuid,uuid,integer,text,uuid,text,text)';
const WAKE = 'public.server_wake_recovered_call_analysis_v1(integer)';
const migration = (name) => readFileSync(new URL(`./migrations/${name}`, import.meta.url), 'utf8').replace(/\r\n/gu, '\n');
const M0221 = migration('0221_cross_topic_knowledge_links_01_durable_semantic_recovery_v1.sql');
function statement(text, head, end) {
  const start = text.indexOf(head);
  assert.ok(start >= 0 && text.indexOf(head, start + 1) < 0, `exactly one ${head.slice(0, 80)}`);
  const stop = text.indexOf(end, start);
  assert.ok(stop > start, `the end of ${head.slice(0, 80)}`);
  return text.slice(start, stop + end.length);
}
const STMT_0221_SETTLE = statement(M0221, 'CREATE OR REPLACE FUNCTION public.server_settle_call_analysis_item_v1(', 'END$$;');

const ROUTE = ['FAST', 'RUNTIME_ROUTING_V2_FAST_DEFAULT'];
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
/** A completed written exchange through the text path's own commands (as verify-migration-0221.mjs). */
async function textExchange(user, session) {
  await owner();
  await q("UPDATE public.conversation_turns SET created_at = created_at - interval '2 days' WHERE user_id = $1", [user]);
  await asRole('authenticated', user);
  const userTurn = randomUUID();
  await rows('SELECT * FROM create_user_conversation_turn($1, $2, $3, $4)', [userTurn, session, 'fixture: a written message', null]);
  await asRole('service_role');
  await rows('SELECT * FROM claim_conversation_turn($1, $2, $3, $4, $5)', [session, user, userTurn, ...ROUTE]);
  const assistantTurn = randomUUID();
  await rows('SELECT * FROM finalize_conversation_turn_v2($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)',
    [session, user, userTurn, assistantTurn, 'fixture: a reply', 'ALLOW', randomUUID(), null, null, null]);
  await owner();
  await q('UPDATE public.conversation_turns SET created_at = clock_timestamp() WHERE id = ANY($1::uuid[])', [[userTurn, assistantTurn]]);
  return { userTurn, assistantTurn };
}
/** One person, one session, one call-less EXCHANGE item at the head of the order (0221's durable recovery). */
async function queuedItem() {
  const A = await human();
  const s = await newSession(A);
  const e = await textExchange(A, s);
  const [r] = await server('SELECT public.server_enqueue_text_exchange_recovery_v1($1, $2, $3, $4, NULL) AS o', [A, s, e.userTurn, e.assistantTurn]);
  assert.equal(r.o, 'ENQUEUED');
  return { A, s, e };
}
const claim = (session, token) => one('SELECT * FROM public.server_claim_call_analysis_item_v1($1, $2)', [session, token]);
const settle = (session, idx, token, outcome, code = null) =>
  one('SELECT outcome, queue_state, next_attempt_at, extract(epoch FROM next_attempt_at - clock_timestamp())::float8 AS in_s FROM public.server_settle_call_analysis_item_v1($1, NULL, $2, $3, $4, $5, $6)',
    [session, idx, 'EXCHANGE', token, outcome, code]);
const due = (session) => q("UPDATE voice_private.call_analysis_queue SET next_attempt_at = clock_timestamp() - interval '1 second' WHERE session_id = $1 AND next_attempt_at IS NOT NULL", [session]);
const wake = async (limit = 50) => (await server('SELECT session_id FROM public.server_wake_recovered_call_analysis_v1($1)', [limit])).map((r) => r.session_id);
const near = (actual, expected, label) => assert.ok(Math.abs(actual - expected) <= 1.5, `${label}: ${actual.toFixed(2)} s, expected about ${expected} s`);

/**
 * A PENDING analysis ledger row of the person's, as AI-COST-01's begin writes it before a provider request (TASK 6 OC-B
 * re-anchor: since 0231 a probe that began no provider attempt gives its daily attempt back, so P4 - which counts probes
 * in the budget - makes its probes emitted requests).
 */
async function emittedRequest(user) {
  await owner();
  await q("INSERT INTO public.ai_provider_calls (id, user_id, provider, requested_model, operation, feature_family, attempt_number, call_state, started_at) VALUES ($1, $2, 'OPENAI', 'fixture-model', 'OPENAI_RESPONSES_CREATE', 'CU_SEGMENTATION', 1, 'PENDING', clock_timestamp())", [randomUUID(), user]);
}

/** Fails the item `n` times with `code` (each probe an emitted request when `emitted`); returns each settlement's (state, delay in seconds). */
async function failTimes(x, n, code, { emitted = false } = {}) {
  const out = [];
  for (let i = 0; i < n; i += 1) {
    await owner();
    await due(x.s);
    const token = randomUUID();
    const c = await claim(x.s, token);
    assert.equal(c.outcome, 'CLAIMED', `attempt ${i + 1} claimed`);
    if (emitted) await emittedRequest(x.A);
    const r = await settle(x.s, c.call_turn_index, token, 'PROVIDER_FAILURE', code);
    assert.equal(r.outcome, 'SETTLED');
    out.push([r.queue_state, r.in_s]);
  }
  return out;
}

async function verifyCatalogue(report) {
  await report.section('P0 the settlement: postgres, definer, empty search_path, VOLATILE, service_role only; 0191\'s policy unchanged', async () => {
    await owner();
    const [fn] = await rows(`SELECT p.prosecdef AS definer, p.provolatile AS vol, pg_get_userbyid(p.proowner) AS owner, p.proconfig AS config,
        has_function_privilege('service_role', p.oid, 'EXECUTE') AS service, has_function_privilege('authenticated', p.oid, 'EXECUTE') AS authed,
        has_function_privilege('anon', p.oid, 'EXECUTE') AS anon, p.prosrc FROM pg_proc p WHERE p.oid = $1::regprocedure`, [SETTLE]);
    assert.deepEqual([fn.definer, fn.vol, fn.owner, fn.config, fn.service, fn.authed, fn.anon], [true, 'v', 'postgres', ['search_path=""'], true, false, false]);
    assert.ok(fn.prosrc.includes("WHEN p_failure_code IN ('PROVIDER_UNREACHABLE', 'DEFERRED', 'TRANSPORT')"), 'the unpaid classes');
    const [p] = await rows('SELECT * FROM voice_private.call_analysis_policy_v1()');
    assert.deepEqual([p.max_provider_attempts, p.retry_base_seconds, p.parked_retry_seconds, p.daily_attempt_budget, p.integrity_confirmations, p.item_lease_seconds],
      [3, 2, 300, 2000, 2, 120]);
  });
  await report.section('L1 the settlement locks the session lease row before the item; W0 the recovery signal: postgres, definer, empty search_path, VOLATILE, service_role only; one nullable mark column', async () => {
    await owner();
    const [fn] = await rows('SELECT p.prosrc FROM pg_proc p WHERE p.oid = $1::regprocedure', [SETTLE]);
    const lease = fn.prosrc.indexOf('PERFORM 1 FROM voice_private.session_semantic_leases l WHERE l.session_id = p_session_id FOR UPDATE;');
    const item = fn.prosrc.indexOf('FROM voice_private.call_analysis_queue q');
    assert.ok(lease > 0 && item > lease, 'the lease row first, then the item');
    const [w] = await rows(`SELECT p.prosecdef AS definer, p.provolatile AS vol, pg_get_userbyid(p.proowner) AS owner, p.proconfig AS config,
        has_function_privilege('service_role', p.oid, 'EXECUTE') AS service, has_function_privilege('authenticated', p.oid, 'EXECUTE') AS authed,
        has_function_privilege('anon', p.oid, 'EXECUTE') AS anon FROM pg_proc p WHERE p.oid = $1::regprocedure`, [WAKE]);
    assert.deepEqual([w.definer, w.vol, w.owner, w.config, w.service, w.authed, w.anon], [true, 'v', 'postgres', ['search_path=""'], true, false, false]);
    const [col] = await rows("SELECT a.attnotnull AS nn, format_type(a.atttypid, a.atttypmod) AS t FROM pg_attribute a WHERE a.attrelid = 'voice_private.call_analysis_queue'::regclass AND a.attname = 'recovery_woken_at' AND NOT a.attisdropped");
    assert.deepEqual([col.nn, col.t], [false, 'timestamp with time zone']);
  });
}

/** W1: the recovery signal wakes a parked provider-path item once in its life; returns the evidence. */
async function recoveryWake() {
  const x = await queuedItem();
  const parked = await failTimes(x, 3, 'PROVIDER_UNREACHABLE');
  assert.equal(parked[2][0], 'PARKED');
  assert.equal((await claim(x.s, randomUUID())).outcome, 'WAITING', 'parked: waiting for its probe');
  const deferred = await queuedItem();
  await failTimes(deferred, 3, 'DEFERRED');
  const transport = await queuedItem();
  await failTimes(transport, 3, 'TRANSPORT');
  const retrying = await queuedItem();
  await failTimes(retrying, 1, 'PROVIDER_UNREACHABLE');
  const first = await wake();
  assert.ok(first.includes(x.s) && first.includes(deferred.s), 'the provider-path items are woken');
  assert.ok(!first.includes(transport.s), 'a TRANSPORT item is not woken (the provider is not its cause)');
  assert.ok(!first.includes(retrying.s), 'a RETRY_WAIT item is not woken (it is not parked)');
  const token = randomUUID();
  const probe = await claim(x.s, token);
  assert.equal(probe.outcome, 'CLAIMED', 'the woken item is probed now');
  const again = await settle(x.s, probe.call_turn_index, token, 'PROVIDER_FAILURE', 'PROVIDER_UNREACHABLE');
  assert.equal(again.queue_state, 'PARKED');
  near(again.in_s, 16, 'the failed probe keeps its own backoff');
  const second = await wake();
  assert.ok(!second.includes(x.s), 'woken once in its life: never a busy loop');
  assert.equal((await claim(x.s, randomUUID())).outcome, 'WAITING');
  // the limit
  const more = [await queuedItem(), await queuedItem()];
  for (const m of more) await failTimes(m, 3, 'PROVIDER_UNREACHABLE');
  assert.equal((await wake(1)).length, 1, 'at most the limit');
  return { woken: first.length, transportWoken: false, secondWake: second.includes(x.s) };
}

async function verifyBehaviour(report) {
  await q('BEGIN');
  try {
    await report.isolated('P1 PROVIDER_UNREACHABLE: RETRY_WAIT 2 s, 4 s, then PARKED 8, 16, 32, 64, 128, 256, 300, 300 s', async () => {
      const x = await queuedItem();
      const got = await failTimes(x, 10, 'PROVIDER_UNREACHABLE');
      const expected = [['RETRY_WAIT', 2], ['RETRY_WAIT', 4], ['PARKED', 8], ['PARKED', 16], ['PARKED', 32], ['PARKED', 64], ['PARKED', 128], ['PARKED', 256], ['PARKED', 300], ['PARKED', 300]];
      got.forEach(([state, delay], i) => { assert.equal(state, expected[i][0], `attempt ${i + 1}`); near(delay, expected[i][1], `attempt ${i + 1}`); });
    });
    await report.isolated('P2 DEFERRED and TRANSPORT park 8 s at the bound (the unpaid classes)', async () => {
      for (const code of ['DEFERRED', 'TRANSPORT']) {
        const x = await queuedItem();
        const got = await failTimes(x, 3, code);
        assert.equal(got[2][0], 'PARKED');
        near(got[2][1], 8, code);
      }
    });
    await report.isolated('P3 a paid class at the bound still parks the fixed 300 s (no paid retry is accelerated)', async () => {
      for (const code of ['PROVIDER_TIMEOUT', 'PROVIDER_REJECTED']) {
        const x = await queuedItem();
        const got = await failTimes(x, 4, code);
        assert.deepEqual(got.map(([s]) => s), ['RETRY_WAIT', 'RETRY_WAIT', 'PARKED', 'PARKED']);
        near(got[2][1], 300, code);
        near(got[3][1], 300, code);
      }
    });
    await report.isolated('P4 the claim refuses before next_attempt_at (WAITING), counts each probe in the daily budget, and parks BUDGET_EXHAUSTED at it', async () => {
      const x = await queuedItem();
      await failTimes(x, 3, 'PROVIDER_UNREACHABLE', { emitted: true });
      const waiting = await claim(x.s, randomUUID());
      assert.equal(waiting.outcome, 'WAITING', 'parked: not before its probe');
      await owner();
      const [d1] = await rows("SELECT attempts FROM voice_private.call_analysis_attempt_days WHERE user_id = $1 AND attempt_day = (clock_timestamp() AT TIME ZONE 'UTC')::date", [x.A]);
      // TASK 6 OC-B re-anchor (declared): since 0231 the item's first attempt is not counted (verify-migration-0231.mjs F1).
      assert.equal(d1.attempts, 2, 'three claims: the first attempt is not counted, two retries are; the refused claim consumed none');
      await q("UPDATE voice_private.call_analysis_attempt_days SET attempts = 2000 WHERE user_id = $1 AND attempt_day = (clock_timestamp() AT TIME ZONE 'UTC')::date", [x.A]);
      await due(x.s);
      const exhausted = await claim(x.s, randomUUID());
      assert.equal(exhausted.outcome, 'BUDGET_EXHAUSTED');
    });
    await report.isolated('P5 a stale holder is NOT_HOLDER and changes nothing; RELEASE refunds the attempt', async () => {
      const x = await queuedItem();
      const token = randomUUID();
      const c = await claim(x.s, token);
      assert.equal(c.outcome, 'CLAIMED');
      const stale = await settle(x.s, c.call_turn_index, randomUUID(), 'PROVIDER_FAILURE', 'PROVIDER_UNREACHABLE');
      assert.equal(stale.outcome, 'NOT_HOLDER');
      await owner();
      const [item] = await rows('SELECT queue_state, attempt_count FROM voice_private.call_analysis_queue WHERE session_id = $1', [x.s]);
      assert.deepEqual([item.queue_state, item.attempt_count], ['CLAIMED', 1]);
      const released = await settle(x.s, c.call_turn_index, token, 'RELEASE');
      assert.deepEqual([released.outcome, released.queue_state], ['SETTLED', 'PENDING']);
      await owner();
      const [after] = await rows('SELECT attempt_count FROM voice_private.call_analysis_queue WHERE session_id = $1', [x.s]);
      assert.equal(after.attempt_count, 0);
    });
    await report.isolated('W1 the recovery signal: a parked provider-path item is woken once in its life; TRANSPORT and RETRY_WAIT are not; the limit holds', async () => {
      await recoveryWake();
    });
    await report.isolated('N2 NEGATIVE CONTROL: a wake without its once-per-item mark wakes the same item twice (W1 fails)', async () => {
      await owner();
      const [{ def }] = await rows('SELECT pg_get_functiondef($1::regprocedure) AS def', [WAKE]);
      const weakened = def.replace('AND q.recovery_woken_at IS NULL ', '');
      assert.notEqual(weakened, def, 'the weakening matched nothing');
      await q(weakened);
      let error = null;
      try { await recoveryWake(); } catch (e) { error = e; }
      assert.ok(error, 'W1 passed against the defect');
      assert.match(error.message, /woken once in its life/u);
    });
    await report.isolated('N1 NEGATIVE CONTROL: 0221\'s settlement re-installed parks the same unpaid failure 300 s (P1 detects the defect)', async () => {
      await owner();
      await q(STMT_0221_SETTLE);
      const x = await queuedItem();
      const got = await failTimes(x, 4, 'PROVIDER_UNREACHABLE');
      assert.deepEqual(got.map(([s]) => s), ['RETRY_WAIT', 'RETRY_WAIT', 'PARKED', 'PARKED']);
      near(got[2][1], 300, '0221 at the bound');
      assert.ok(Math.abs(got[2][1] - 8) > 1.5, 'P1\'s 8 s expectation fails on 0221');
    });
  } finally {
    await q('ROLLBACK');
  }
}

runVerifier('0225', async (setStage) => {
  await rt.client.connect();
  await q("SET lock_timeout = '10s'");
  await q("SET statement_timeout = '600s'");
  const report = createScenarioReport('0225', { query: q, restore: () => owner() });
  setStage('catalogue');
  await verifyCatalogue(report);
  setStage('behaviour');
  await verifyBehaviour(report);
  report.print();
  report.assertAllPassed();
}, () => rt.client.end().catch(() => undefined));
