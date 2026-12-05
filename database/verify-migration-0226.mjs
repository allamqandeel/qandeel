// CROSS-TOPIC-KNOWLEDGE-LINKS-01 (QAN-BL-INTEL-13), Task 6 workstream B4 (PO Q4): verification of migration 0226 on a real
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
//       and parks BUDGET_EXHAUSTED at the budget (unchanged)
//   P5  a stale holder's settlement is NOT_HOLDER and changes nothing; RELEASE refunds (unchanged)
//   N1  NEGATIVE CONTROL: 0221's settlement re-installed (in the rolled-back transaction) parks the same unpaid failure
//       300 s - P1 detects the defect this migration corrects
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
const near = (actual, expected, label) => assert.ok(Math.abs(actual - expected) <= 1.5, `${label}: ${actual.toFixed(2)} s, expected about ${expected} s`);

/** Fails the item `n` times with `code`; returns each settlement's (state, delay in seconds). */
async function failTimes(x, n, code) {
  const out = [];
  for (let i = 0; i < n; i += 1) {
    await owner();
    await due(x.s);
    const token = randomUUID();
    const c = await claim(x.s, token);
    assert.equal(c.outcome, 'CLAIMED', `attempt ${i + 1} claimed`);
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
      await failTimes(x, 3, 'PROVIDER_UNREACHABLE');
      const waiting = await claim(x.s, randomUUID());
      assert.equal(waiting.outcome, 'WAITING', 'parked: not before its probe');
      await owner();
      const [d1] = await rows("SELECT attempts FROM voice_private.call_analysis_attempt_days WHERE user_id = $1 AND attempt_day = (clock_timestamp() AT TIME ZONE 'UTC')::date", [x.A]);
      assert.equal(d1.attempts, 3, 'three claims, three attempts; the refused claim consumed none');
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

runVerifier('0226', async (setStage) => {
  await rt.client.connect();
  await q("SET lock_timeout = '10s'");
  await q("SET statement_timeout = '600s'");
  const report = createScenarioReport('0226', { query: q, restore: () => owner() });
  setStage('catalogue');
  await verifyCatalogue(report);
  setStage('behaviour');
  await verifyBehaviour(report);
  report.print();
  report.assertAllPassed();
}, () => rt.client.end().catch(() => undefined));
