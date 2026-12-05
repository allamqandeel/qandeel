// CROSS-TOPIC-KNOWLEDGE-LINKS-01 (RECOVERY-01 Task 6; the Product Owner's "Final Corrective Execution & CP-2 Completion"
// directive, 2026-12-05, §7) - verification of migration 0217 (F-5: how a provider attempt ended) on a real PostgreSQL
// (the whole chain applied). Synthetic data only: no provider is called; the Price Card below is a fixture registered
// inside this verifier's transaction and rolled back with it (production cards are a database-owner act, never a migration).
//
//   T0  catalogue: the two nullable columns and their CHECKs; settle v3's owner, definer posture, empty search_path and
//       role surface (service_role only); settle v1 / v2 unchanged and still reachable by the server channel
//   T1  every end settles: COMPLETED / REFUSED -> SUCCEEDED; INCOMPLETE / PROVIDER_FAILED / UNTERMINATED / CANCELLED /
//       TIMED_OUT / TRANSPORT_FAILED -> FAILED; the end and the partial-output fact are stored; a cancellation before the
//       provider carries no end and is not rated
//   T2  the money law with a Price Card for GPT-6 Luna's four kinds: a success and a FAILED attempt with the same COMPLETE
//       usage are rated the SAME amount (consumed usage is never discarded); unknown usage is USAGE_UNKNOWN; reasoning has
//       no kind of its own (it is inside OUTPUT_TOKEN, never added twice); a bounded retry is two calls, each rated once
//   T3  refusals: an end that contradicts the outcome, an end without the output fact (or the reverse), an end on a
//       cancellation before the provider, an unknown end, a client role - all refused before anything is written
//   T4  replay: the identical settlement is ALREADY_SETTLED; a replay that disagrees about the end or the output is PT409
//   T5  the legacy settlements (v1, v2) still settle, leaving the end NULL ("not recorded", never a guess)
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import process from 'node:process';
import { createPersonalReplayRuntime, runVerifier } from './replay-personal-verifier-support.mjs';
import { createScenarioReport } from './verifier-scenarios.mjs';

const rt = createPersonalReplayRuntime(process.env.DATABASE_URL);
const { q, rows, asRole } = rt;
const owner = () => asRole('postgres');

const LUNA = 'gpt-6-luna';
const SETTLE_V3_SIG = 'public.settle_ai_provider_call_v3(uuid,uuid,text,text,jsonb,text,text,boolean)';
const BEGIN_V1 = 'SELECT * FROM public.begin_ai_provider_call_v1($1::uuid,$2::uuid,$3::uuid,$4::uuid,$5::text,$6::text,$7::text,$8::text,$9::text)';
const SETTLE_V1 = 'SELECT * FROM public.settle_ai_provider_call_v1($1::uuid,$2::uuid,$3::text,$4::text,$5::jsonb)';
const SETTLE_V2 = 'SELECT * FROM public.settle_ai_provider_call_v2($1::uuid,$2::uuid,$3::text,$4::text,$5::jsonb,$6::text)';
const SETTLE_V3 = 'SELECT * FROM public.settle_ai_provider_call_v3($1::uuid,$2::uuid,$3::text,$4::text,$5::jsonb,$6::text,$7::text,$8::boolean)';
const ENDS = ['COMPLETED', 'REFUSED', 'INCOMPLETE', 'PROVIDER_FAILED', 'UNTERMINATED', 'CANCELLED', 'TIMED_OUT', 'TRANSPORT_FAILED'];
const SUCCESS_ENDS = new Set(['COMPLETED', 'REFUSED']);
const USAGE = { INPUT_TOKEN: 1000000, CACHE_READ_INPUT_TOKEN: 2000000, CACHE_WRITE_INPUT_TOKEN: 400000, OUTPUT_TOKEN: 300000 };
// Synthetic per-million fixture prices (the shape of GPT-6 Luna's card; never a production registration).
const CARD = { INPUT_TOKEN: 0.10, CACHE_READ_INPUT_TOKEN: 0.01, CACHE_WRITE_INPUT_TOKEN: 0.125, OUTPUT_TOKEN: 0.50 };
const EXPECTED_TOTAL = 0.10 + 0.02 + 0.05 + 0.15;

async function human() {
  const id = randomUUID();
  await rt.provisionHumans([id]);
  return id;
}
async function refused(operation, codes, message) {
  await q('SAVEPOINT refusal');
  try {
    await operation();
  } catch (error) {
    await q('ROLLBACK TO SAVEPOINT refusal');
    await owner();
    assert.ok(codes.includes(error.code), `refused with ${error.code} (${error.message})`);
    if (message) assert.match(`${error.message} ${error.detail ?? ''}`, message);
    return error;
  }
  await q('ROLLBACK TO SAVEPOINT refusal');
  await owner();
  return assert.fail('the operation was not refused');
}
const scalar = async (sql, values = []) => { await owner(); return Object.values((await rows(sql, values))[0])[0]; };

async function verifyCatalogue(report) {
  await report.section('T0 the two facts and settle v3: nullable columns with their CHECKs; owner, definer posture, empty search_path, service_role only; v1 / v2 kept', async () => {
    await owner();
    const cols = await rows(`SELECT column_name, data_type, is_nullable FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'ai_provider_calls' AND column_name IN ('termination', 'output_received') ORDER BY 1`);
    assert.deepEqual(cols, [{ column_name: 'output_received', data_type: 'boolean', is_nullable: 'YES' }, { column_name: 'termination', data_type: 'text', is_nullable: 'YES' }]);
    const checks = Object.fromEntries((await rows(`SELECT conname, pg_get_constraintdef(oid) AS def FROM pg_constraint
      WHERE conrelid = 'public.ai_provider_calls'::regclass AND conname IN ('ai_provider_calls_termination_check', 'ai_provider_calls_termination_shape_check')`)).map((r) => [r.conname, r.def]));
    for (const end of ENDS) assert.match(checks.ai_provider_calls_termination_check, new RegExp(`'${end}'`, 'u'), end);
    assert.match(checks.ai_provider_calls_termination_shape_check, /termination IS NULL\) = \(output_received IS NULL\)/u);
    const [fn] = await rows(`SELECT pg_get_userbyid(p.proowner) AS owner, p.prosecdef AS definer, p.proconfig AS config FROM pg_proc p WHERE p.oid = $1::regprocedure`, [SETTLE_V3_SIG]);
    assert.deepEqual([fn.owner, fn.definer, fn.config], ['postgres', true, ['search_path=""']]);
    for (const [role, allowed] of [['service_role', true], ['authenticated', false], ['anon', false]]) {
      assert.equal(await scalar('SELECT has_function_privilege($1, $2, \'EXECUTE\') AS ok', [role, SETTLE_V3_SIG]), allowed, role);
    }
    for (const legacy of ['public.settle_ai_provider_call_v1(uuid,uuid,text,text,jsonb)', 'public.settle_ai_provider_call_v2(uuid,uuid,text,text,jsonb,text)']) {
      assert.equal(await scalar('SELECT has_function_privilege(\'service_role\', $1, \'EXECUTE\') AS ok', [legacy]), true, legacy);
    }
  });
}

async function verifyBehaviour(report) {
  await q('BEGIN');
  try {
    const user = await human();
    const begin = async (operation = 'OPENAI_RESPONSES_CREATE', provider = 'OPENAI', model = LUNA, family = 'CONVERSATION_REPLY') => {
      const call = randomUUID();
      await asRole('service_role');
      const [row] = await rows(BEGIN_V1, [call, user, null, null, provider, model, operation, family, 'FAST']);
      await owner();
      assert.equal(row.begin_outcome, 'BEGUN');
      return call;
    };
    const settle3 = async (call, outcome, completeness, usage, end, output) => {
      await asRole('service_role');
      const [row] = await rows(SETTLE_V3, [call, user, outcome, completeness, JSON.stringify(usage), 'PROVIDER_REPORTED', end, output]);
      await owner();
      return row;
    };
    const stored = async (call) => (await rows('SELECT call_state, termination, output_received FROM public.ai_provider_calls WHERE id = $1', [call]))[0];
    const total = async (call) => {
      const [r] = await rows('SELECT rating_state, total_amount::text AS total FROM public.ai_cost_ratings WHERE provider_call_id = $1 AND is_canonical', [call]);
      return r ? [r.rating_state, r.total === null ? null : Number(r.total)] : null;
    };

    await report.isolated('T1 every end settles with its outcome and is stored; a cancellation before the provider carries no end and is not rated', async () => {
      for (const end of ENDS) {
        const call = await begin();
        const outcome = SUCCESS_ENDS.has(end) ? 'SUCCEEDED' : 'FAILED';
        const row = await settle3(call, outcome, 'ABSENT', {}, end, end !== 'TRANSPORT_FAILED');
        assert.deepEqual([row.settle_outcome, row.call_state], ['SETTLED', `${outcome}_USAGE_UNKNOWN`], end);
        assert.deepEqual(await stored(call), { call_state: `${outcome}_USAGE_UNKNOWN`, termination: end, output_received: end !== 'TRANSPORT_FAILED' }, end);
      }
      const cancelled = await begin();
      const row = await settle3(cancelled, 'CANCELLED_BEFORE_PROVIDER', 'ABSENT', {}, null, null);
      assert.deepEqual([row.settle_outcome, row.call_state, row.rating_state], ['SETTLED', 'CANCELLED_BEFORE_PROVIDER', null]);
      assert.deepEqual(await stored(cancelled), { call_state: 'CANCELLED_BEFORE_PROVIDER', termination: null, output_received: null });
      assert.equal(await total(cancelled), null, 'a cancellation before the provider is never rated');
    });

    await report.isolated('T2 the money law with a Price Card for the four kinds: a success and a FAILED attempt of the same usage are rated the same; a retry is two calls rated once each; reasoning is never a kind', async () => {
      for (const [kind, price] of Object.entries(CARD)) {
        await q("SELECT public.register_ai_price_card_v1('PRODUCTION', 'OPENAI', $1, 'OPENAI_RESPONSES_CREATE', $2, $3, 1000000, 'USD', now() - interval '1 hour', 'verifier-0217 fixture')", [LUNA, kind, price]);
      }
      const ok = await begin();
      assert.deepEqual(await settle3(ok, 'SUCCEEDED', 'COMPLETE', USAGE, 'COMPLETED', true), { settle_outcome: 'SETTLED', call_state: 'SUCCEEDED_USAGE_REPORTED', rating_state: 'RATED' });
      const [state, amount] = await total(ok);
      assert.equal(state, 'RATED');
      assert.ok(Math.abs(amount - EXPECTED_TOTAL) < 1e-9, `rated ${amount}, expected ${EXPECTED_TOTAL}`);
      // An incomplete answer (its output bound) consumed the same usage: FAILED, and rated exactly as much - never discarded.
      const cut = await begin();
      assert.deepEqual(await settle3(cut, 'FAILED', 'COMPLETE', USAGE, 'INCOMPLETE', true), { settle_outcome: 'SETTLED', call_state: 'FAILED_USAGE_REPORTED', rating_state: 'RATED' });
      assert.deepEqual(await total(cut), ['RATED', amount]);
      // A stream with no terminal event reported no usage: FAILED, USAGE_UNKNOWN (never a guessed zero).
      const lost = await begin();
      assert.deepEqual(await settle3(lost, 'FAILED', 'ABSENT', {}, 'UNTERMINATED', true), { settle_outcome: 'SETTLED', call_state: 'FAILED_USAGE_UNKNOWN', rating_state: 'USAGE_UNKNOWN' });
      // A bounded retry: the transient first attempt (no usage) and the retry (completed) are two calls, each rated once.
      const first = await begin();
      const retry = await begin();
      await settle3(first, 'FAILED', 'ABSENT', {}, 'TRANSPORT_FAILED', false);
      await settle3(retry, 'SUCCEEDED', 'COMPLETE', USAGE, 'COMPLETED', true);
      assert.deepEqual([await total(first), await total(retry)], [['USAGE_UNKNOWN', null], ['RATED', amount]]);
      assert.equal(Number(await scalar('SELECT count(*) AS n FROM public.ai_cost_ratings WHERE provider_call_id = ANY($1::uuid[]) AND is_canonical', [[first, retry]])), 2);
      // The partition has no reasoning kind: reasoning is inside OUTPUT_TOKEN and cannot be added again.
      assert.deepEqual(await scalar("SELECT public.ai_complete_usage_kinds_v2('OPENAI', 'OPENAI_RESPONSES_CREATE') AS k"),
        ['CACHE_READ_INPUT_TOKEN', 'CACHE_WRITE_INPUT_TOKEN', 'INPUT_TOKEN', 'OUTPUT_TOKEN']);
      await refused(async () => { await asRole('service_role'); await rows(SETTLE_V3, [await begin(), user, 'SUCCEEDED', 'COMPLETE', JSON.stringify({ ...USAGE, REASONING_TOKEN: 5 }), 'PROVIDER_REPORTED', 'COMPLETED', true]); }, ['22023']);
    });

    await report.isolated('T3 refusals before anything is written: a contradicting end, a missing fact, an end on a cancellation before the provider, an unknown end, a client role', async () => {
      const call = await begin();
      const bad = [
        ['SUCCEEDED', 'INCOMPLETE', true], ['SUCCEEDED', 'UNTERMINATED', false], ['FAILED', 'COMPLETED', true], ['FAILED', 'REFUSED', true],
        ['FAILED', null, null], ['SUCCEEDED', 'COMPLETED', null], ['FAILED', null, true], ['CANCELLED_BEFORE_PROVIDER', 'CANCELLED', false],
        ['FAILED', 'SOMETHING_ELSE', false],
      ];
      for (const [outcome, end, output] of bad) {
        await refused(async () => { await asRole('service_role'); await rows(SETTLE_V3, [call, user, outcome, 'ABSENT', '{}', 'PROVIDER_REPORTED', end, output]); }, ['22023'], /INVALID_PROVIDER_CALL_SETTLEMENT/u);
      }
      for (const role of ['authenticated', 'anon']) {
        await refused(async () => { await asRole(role); await rows(SETTLE_V3, [call, user, 'FAILED', 'ABSENT', '{}', 'PROVIDER_REPORTED', 'TRANSPORT_FAILED', false]); }, ['42501']);
      }
      assert.deepEqual(await stored(call), { call_state: 'PENDING', termination: null, output_received: null }, 'nothing was written');
    });

    await report.isolated('T4 replay: identical -> ALREADY_SETTLED; a replay that disagrees about the end or the output -> PT409', async () => {
      const call = await begin();
      assert.equal((await settle3(call, 'FAILED', 'ABSENT', {}, 'TIMED_OUT', false)).settle_outcome, 'SETTLED');
      assert.equal((await settle3(call, 'FAILED', 'ABSENT', {}, 'TIMED_OUT', false)).settle_outcome, 'ALREADY_SETTLED');
      await refused(() => settle3(call, 'FAILED', 'ABSENT', {}, 'CANCELLED', false), ['PT409'], /AI_PROVIDER_CALL_SETTLEMENT_CONFLICT/u);
      await refused(() => settle3(call, 'FAILED', 'ABSENT', {}, 'TIMED_OUT', true), ['PT409'], /AI_PROVIDER_CALL_SETTLEMENT_CONFLICT/u);
      assert.deepEqual(await stored(call), { call_state: 'FAILED_USAGE_UNKNOWN', termination: 'TIMED_OUT', output_received: false });
    });

    await report.isolated('T5 the legacy settlements still settle and leave the end NULL (not recorded, never a guess)', async () => {
      const v1 = await begin();
      await asRole('service_role');
      assert.equal((await rows(SETTLE_V1, [v1, user, 'SUCCEEDED', 'ABSENT', '{}']))[0].settle_outcome, 'SETTLED');
      const v2 = await begin();
      await asRole('service_role');
      assert.equal((await rows(SETTLE_V2, [v2, user, 'FAILED', 'ABSENT', '{}', 'PROVIDER_REPORTED']))[0].settle_outcome, 'SETTLED');
      await owner();
      assert.deepEqual([(await stored(v1)).termination, (await stored(v2)).termination, (await stored(v2)).output_received], [null, null, null]);
    });
  } finally {
    await q('ROLLBACK');
    await owner();
  }
}

runVerifier('0217', async (setStage) => {
  await rt.client.connect();
  await q("SET lock_timeout = '10s'");
  await q("SET statement_timeout = '120s'");
  const report = createScenarioReport('0217', { query: q, restore: () => owner() });
  setStage('catalogue');
  await verifyCatalogue(report);
  setStage('behaviour');
  await verifyBehaviour(report);
  report.print();
  report.assertAllPassed();
}, () => rt.client.end().catch(() => undefined));
