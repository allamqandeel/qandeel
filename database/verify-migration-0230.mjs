// CROSS-TOPIC-KNOWLEDGE-LINKS-01 (QAN-BL-INTEL-13), Task 6 Final Product Outcome Correction, outcome 2 - verification of
// migration 0230 (the bounded AUTOMATIC re-drive of an exhausted post-response recovery) on a real PostgreSQL with the whole
// chain applied. Synthetic data only: no provider is called and no text of any real conversation exists in this file. Every
// behaviour scenario runs inside one transaction and is rolled back, except G6, which needs two committed connections and
// erases its own account afterwards.
//
//   G0  catalogue: the function (owner postgres, empty search_path, SECURITY DEFINER, executable by service_role only); the
//       origin column (NOT NULL DEFAULT 'OPERATOR'), its two CHECKs and the unique AUTOMATIC index; forward-only (no CREATE OR
//       REPLACE, no DROP, the only ALTER TABLE is 0224's audit table)
//   G1  REDRIVEN: the current owner of an exhausted provider effect clears its used recovery under the fence, the audit row
//       records origin AUTOMATIC (exhausted / interrupted / honoured attempts), the unchanged 0224 re-claim then takes the
//       effect over once more and the owner completes; a second call by the same attempt is NOT_EXHAUSTED (one per delivery)
//   G2  the bound: exhausted again at attempt 4 -> REDRIVEN once more; at attempt 5 (0022's ceiling) DELIVERY_CEILING and the
//       execution finishes exhausted - two AUTOMATIC rows in its life, exactly 0224's re-drive bound
//   G3  FENCED: a stale attempt (a newer delivery joined), a terminal execution; NOT_EXHAUSTED: an unclaimed effect, a claim
//       whose recovery was never used, a recovery this very attempt is running; 22023 for a managed / unknown key; no
//       application role but service_role can call it
//   G4  MEMORY_WRITE: nothing committed twice -> REDRIVEN, the A2 recovery re-claims it and the writer commits exactly one
//       Memory; a COMMITTED write is NOT_EXHAUSTED (never re-run), and a committed Memory the person FORGOT before the
//       recovery is completed from its canonical standing (WITHDRAWN, NO_FRESH_EVIDENCE): one row, still DELETED
//   G5  the table's own backstops: an AUTOMATIC row that is pending, or honoured at 2 or 5, is refused 23514; a second
//       AUTOMATIC row for the same execution and attempt 23505; the operator re-drive is unchanged and records OPERATOR
//   G6  two committed connections race the automatic re-drive of the same delivery: one REDRIVEN, the other waits on the
//       execution row and answers NOT_EXHAUSTED; exactly one AUTOMATIC row
//   N1  negative control: without the fence a TERMINAL execution's recovery is cleared (REDRIVEN instead of FENCED)
//   N2  negative control: without the delivery ceiling (and with the table backstop dropped) attempt 5 is re-driven
//   N3  negative control: without the committed-Memory guard a committed write is re-driven (a re-drive spent on a write
//       that must never re-run)
//   N4  negative control: without the earlier-attempt comparison a recovery this attempt is running is re-driven (a second
//       request in the same delivery)
// SECTION 2 (Task 6 OC stream A, P1): the audited re-arm of a TRANSPORT-quarantined outbox event.
//   O0  catalogue: both functions (owner postgres, empty search_path, SECURITY DEFINER, service_role only); the audit table
//       (RLS on, no application role may read it), its shape CHECK and the unique AUTOMATIC index
//   O1  the operator command: a MAX_ATTEMPTS_EXCEEDED event -> REARMED (RETRY, attempts 0, due now, audited OPERATOR with the
//       quarantined attempts) and claimable again by the unchanged 0019 claim; the same command -> ALREADY_REARMED; a reused
//       command id -> 22023; an event that is not quarantined -> NOT_QUARANTINED
//   O2  poison stays quarantined: an INVALID_EVENT is NOT_TRANSPORT for the operator and skipped by the automatic re-arm
//   O3  the automatic bound: re-armed, re-quarantined after its attempts, five times (automatic_number 1 - 5); the sixth
//       automatic call re-arms nothing and the event stays QUARANTINED; the operator can still re-arm it (an audited human
//       override); a batch is clamped like 0019's claim
//   O4  only rows created at or after 0220's ordering epoch are re-armed automatically; the operator can re-arm an older one
//   O5  the table's backstops: automatic_number 6 or 0 -> 23514, an operator row without a command id -> 23514, a second
//       AUTOMATIC row with the same number -> 23505; the account erasure removes the person's re-arm rows with the event
//   ON1 negative control: without the transport-class guard the operator re-arms a poison event
//   ON2 negative control: without the automatic cap (backstop dropped) a sixth automatic re-arm happens
//   ON3 negative control: without the transport-class filter the automatic re-arm re-arms a poison event
//   ON4 negative control: without the epoch filter a pre-epoch event is re-armed automatically
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import process from 'node:process';
import pg from 'pg';
import { runVerifier } from './public-runtime-verifier-support.mjs';
import { createScenarioReport } from './verifier-scenarios.mjs';

const URL_ = process.env.DATABASE_URL;
const client = new pg.Client({ connectionString: URL_ });
const q = (text, params = []) => client.query(text, params);
const rows = async (text, params = []) => (await q(text, params)).rows;
const one = async (text, params = []) => (await rows(text, params))[0];
const owner = () => q('RESET ROLE');
async function svc(text, params = []) {
  await q('SET ROLE service_role');
  const result = await rows(text, params);
  await q('RESET ROLE');
  return result;
}
const svcOne = async (text, params = []) => (await svc(text, params))[0];
async function rejected(operation, codes, message) {
  await q('SAVEPOINT expect_refusal');
  try {
    await operation();
  } catch (error) {
    await q('ROLLBACK TO SAVEPOINT expect_refusal');
    await q('RELEASE SAVEPOINT expect_refusal');
    assert.ok(codes.includes(error.code), `expected ${codes.join('/')}, got ${error.code}: ${error.message}`);
    if (message) assert.match(error.message, message);
    return error;
  }
  await q('RELEASE SAVEPOINT expect_refusal');
  throw new assert.AssertionError({ message: `expected a refusal ${codes.join('/')}` });
}

const migration = readFileSync(new URL('./migrations/0230_cross_topic_knowledge_links_01_automatic_recovery_redrive_v1.sql', import.meta.url), 'utf8');
const AUTO = 'public.redrive_post_response_recovery_automatically_v1(uuid,text,integer)';
const TABLE = 'public.post_response_intelligence_recovery_redrives';
const AUTOMATIC_CHECK = 'post_response_intelligence_recovery_redrives_automatic_check';
const HONOURED_CHECK = 'post_response_intelligence_recovery_redrives_honoured_check';
const REARM = 'public.rearm_quarantined_runtime_event_v1(uuid,uuid)';
const AUTO_REARM = 'public.rearm_transport_quarantined_runtime_events_v1(integer)';
const REARMS = 'public.runtime_event_outbox_rearms';
const REARM_SHAPE_CHECK = 'runtime_event_outbox_rearms_origin_shape_check';

// ------------------------------------------------------------------ fixtures (synthetic person, session, answered turn)
async function fixture() {
  const f = { user: randomUUID(), session: randomUUID(), turn: randomUUID(), assistant: randomUUID(), event: randomUUID(), x: randomUUID() };
  await owner();
  await q('INSERT INTO auth.users (id) VALUES ($1)', [f.user]);
  await q("INSERT INTO public.conversation_sessions (id, user_id, status, channel) VALUES ($1, $2, 'ACTIVE', 'TEXT')", [f.session, f.user]);
  await q('SET ROLE authenticated');
  await q("SELECT set_config('request.jwt.claims', $1, true)", [JSON.stringify({ sub: f.user, role: 'authenticated' })]);
  await q('SELECT * FROM public.create_user_conversation_turn($1, $2, $3, $4)', [f.turn, f.session, 'synthetic sentence one.', null]);
  await owner();
  await svc('SELECT * FROM public.claim_conversation_turn($1, $2, $3, $4, $5)', [f.session, f.user, f.turn, 'FAST', 'RUNTIME_ROUTING_V2_FAST_DEFAULT']);
  await svc('SELECT * FROM public.finalize_conversation_turn_v2($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)',
    [f.session, f.user, f.turn, f.assistant, 'synthetic reply.', 'ALLOW', f.event, null, null, null]);
  const acquired = await join(f, f.x);
  assert.deepEqual([acquired.id, acquired.attempt_count], [f.x, 1]);
  return f;
}
// A delivery of the same execution through the fenced acquire (the application's).
const join = (f, id = randomUUID()) => svcOne('SELECT * FROM public.acquire_post_response_intelligence_execution_v2($1, $2, $3, $4, $5, $6, $7, $8)',
  [id, f.event, f.user, f.session, f.turn, '2.0', 'FAST', 'ALLOW']);
const auto = async (x, effect, attempt) => (await svcOne('SELECT public.redrive_post_response_recovery_automatically_v1($1, $2, $3) AS r', [x, effect, attempt])).r;
const claim = async (x, effect, attempt) => (await svcOne('SELECT public.claim_post_response_intelligence_effect_v2($1, $2, $3) AS ok', [x, effect, attempt])).ok;
const reclaim = async (x, effect, attempt) => (await svcOne('SELECT public.reclaim_post_response_intelligence_effect_v1($1, $2, $3) AS r', [x, effect, attempt])).r;
const recover = (x, attempt) => svcOne('SELECT * FROM public.recover_post_response_memory_write_v1($1, $2)', [x, attempt]);
const completeIntent = async (x, attempt) => (await svcOne("SELECT public.complete_post_response_intent_provider_effect_v2($1, 'INTENT_NOT_AUTHORIZED', NULL, $2) AS ok", [x, attempt])).ok;
const completeMemory = async (x, code, reference, attempt) => (await svcOne('SELECT public.complete_post_response_memory_write_effect_v2($1, $2, $3, $4) AS ok', [x, code, reference, attempt])).ok;
const finish = async (x, state, outcome, stage, attempt) => (await svcOne('SELECT public.finish_post_response_intelligence_execution_v2($1, $2, $3, $4, $5) AS ok', [x, state, outcome, stage, attempt])).ok;
const redrive = async (x, command = randomUUID()) => (await svcOne('SELECT public.redrive_post_response_recovery_v1($1, $2) AS r', [x, command])).r;
const write = (f, memory, attempt) => svcOne("SELECT * FROM public.background_record_memory_v2($1, $2, 'PERSONAL_FACT', 'synthetic fact one', 0.9, 0.6, NULL, $3)", [f.turn, memory, attempt]);
const claimRow = (x, effect) => one('SELECT * FROM public.post_response_intelligence_effect_claims WHERE execution_id = $1 AND effect_key = $2', [x, effect]);
const effectRow = (x, effect) => one('SELECT * FROM public.post_response_intelligence_effects WHERE execution_id = $1 AND effect_key = $2', [x, effect]);
const executionOf = (x) => one('SELECT state, outcome_code, current_stage, attempt_count FROM public.post_response_intelligence_executions WHERE id = $1', [x]);
const automaticRows = (x) => rows(`SELECT effect_key, exhausted_at_attempt, interrupted_attempt, honoured_at IS NOT NULL AS honoured, honoured_attempt, origin
  FROM ${TABLE} WHERE execution_id = $1 AND origin = 'AUTOMATIC' ORDER BY honoured_attempt`, [x]);
const memoriesOf = async (user) => (await one('SELECT count(*)::int AS n FROM public.memories WHERE user_id = $1', [user])).n;
const published = (f) => q("UPDATE public.runtime_event_outbox SET status = 'PUBLISHED', published_at = clock_timestamp(), transport_message_id = '1-0' WHERE event_id = $1", [f.event]);

// An execution whose INTENT_PROVIDER recovery is exhausted at attempt 3 and NOT finished: claimed at 1, re-claimed at 2
// (both deliveries died), and the delivery at 3 now reads RECOVERY_EXHAUSTED from the unchanged 0224 re-claim.
async function exhaustedAt3() {
  const f = await fixture();
  assert.equal(await claim(f.x, 'INTENT_PROVIDER', 1), true);
  assert.equal((await join(f)).attempt_count, 2);
  assert.equal(await reclaim(f.x, 'INTENT_PROVIDER', 2), 'RECLAIMED');
  assert.equal((await join(f)).attempt_count, 3);
  assert.equal(await reclaim(f.x, 'INTENT_PROVIDER', 3), 'RECOVERY_EXHAUSTED');
  return f;
}
// MEMORY_WRITE: claimed at 1, re-claimed at 2 (NOT_COMMITTED), optionally committed at 2, then the delivery at 3 joins.
async function memoryAt3({ commit }) {
  const f = await fixture();
  assert.equal(await claim(f.x, 'MEMORY_WRITE', 1), true);
  assert.equal((await join(f)).attempt_count, 2);
  assert.deepEqual([(await recover(f.x, 2)).outcome], ['RECLAIMED']);
  if (commit) {
    f.memory = randomUUID();
    assert.equal((await write(f, f.memory, 2)).outcome, 'CREATED');
  }
  assert.equal((await join(f)).attempt_count, 3);
  return f;
}
async function erase(user) {
  await owner();
  const del = await one(`INSERT INTO personal_data_private.account_deletions (user_id, command_id, status, requested_at, final_at)
      VALUES ($1, gen_random_uuid(), 'SCHEDULED', clock_timestamp() - interval '8 days', clock_timestamp() - interval '1 day') RETURNING id`, [user]);
  assert.equal((await one('SELECT public.server_erase_account_v1($1) AS outcome', [del.id])).outcome, 'ERASED');
}

// ------------------------------------------------------------------ G0 catalogue
async function verifyCatalogue(report) {
  await report.section('G0 the function: owner postgres, empty search_path, SECURITY DEFINER, executable by service_role only', async () => {
    const p = await one('SELECT pg_get_userbyid(p.proowner) AS owner, p.prosecdef AS definer, p.proconfig AS config FROM pg_proc p WHERE p.oid = $1::regprocedure', [AUTO]);
    assert.deepEqual([p.owner, p.definer, p.config], ['postgres', true, ['search_path=""']]);
    for (const [role, expected] of [['anon', false], ['authenticated', false], ['service_role', true], ['public', false]]) {
      const ok = role === 'public'
        ? (await one("SELECT EXISTS (SELECT 1 FROM pg_proc p, aclexplode(p.proacl) a WHERE p.oid = $1::regprocedure AND a.grantee = 0) AS ok", [AUTO])).ok
        : (await one('SELECT has_function_privilege($1, $2, \'EXECUTE\') AS ok', [role, AUTO])).ok;
      assert.equal(ok, expected, role);
    }
  });
  await report.section('G0 the origin column, its two CHECKs and the unique AUTOMATIC index on 0224\'s audit table', async () => {
    const c = await one(`SELECT a.attnotnull AS notnull, pg_get_expr(d.adbin, d.adrelid) AS def FROM pg_attribute a LEFT JOIN pg_attrdef d ON d.adrelid = a.attrelid AND d.adnum = a.attnum
      WHERE a.attrelid = $1::regclass AND a.attname = 'origin' AND NOT a.attisdropped`, [TABLE]);
    assert.deepEqual([c.notnull, c.def], [true, "'OPERATOR'::text"]);
    const constraints = (await rows('SELECT conname FROM pg_constraint WHERE conrelid = $1::regclass ORDER BY 1', [TABLE])).map((r) => r.conname);
    for (const name of ['post_response_intelligence_recovery_redrives_origin_check', AUTOMATIC_CHECK, HONOURED_CHECK]) assert.ok(constraints.includes(name), name);
    const index = await one("SELECT indexdef FROM pg_indexes WHERE schemaname = 'public' AND indexname = 'post_response_intelligence_recovery_redrives_automatic'");
    assert.match(index.indexdef, /UNIQUE INDEX .* \(execution_id, honoured_attempt\) WHERE \(origin = 'AUTOMATIC'::text\)/u);
    // 0224's table stays as unreachable as 0224 left it.
    for (const role of ['anon', 'authenticated', 'service_role']) assert.equal((await one('SELECT has_table_privilege($1, $2, \'SELECT\') AS ok', [role, TABLE])).ok, false, role);
  });
  await report.section('G0 forward-only: no CREATE OR REPLACE, no DROP, ALTER TABLE only on 0224\'s audit table and section 2\'s own new table', async () => {
    const code = migration.replace(/--[^\n]*/gu, '');
    assert.doesNotMatch(code, /CREATE\s+OR\s+REPLACE/iu);
    assert.doesNotMatch(code, /\bDROP\s/iu);
    const altered = [...code.matchAll(/ALTER\s+TABLE\s+([a-z_.]+)/giu)].map((m) => m[1]);
    assert.deepEqual([...new Set(altered)], [TABLE, REARMS]);
  });
  await report.section('O0 the two re-arm functions: owner postgres, empty search_path, SECURITY DEFINER, executable by service_role only', async () => {
    for (const fn of [REARM, AUTO_REARM]) {
      const p = await one('SELECT pg_get_userbyid(p.proowner) AS owner, p.prosecdef AS definer, p.proconfig AS config FROM pg_proc p WHERE p.oid = $1::regprocedure', [fn]);
      assert.deepEqual([p.owner, p.definer, p.config], ['postgres', true, ['search_path=""']], fn);
      for (const [role, expected] of [['anon', false], ['authenticated', false], ['service_role', true]]) {
        assert.equal((await one('SELECT has_function_privilege($1, $2, \'EXECUTE\') AS ok', [role, fn])).ok, expected, `${fn} ${role}`);
      }
      assert.equal((await one('SELECT EXISTS (SELECT 1 FROM pg_proc p, aclexplode(p.proacl) a WHERE p.oid = $1::regprocedure AND a.grantee = 0) AS ok', [fn])).ok, false, `${fn} PUBLIC`);
    }
  });
  await report.section('O0 the re-arm audit table: RLS on, unreadable by every application role, its shape CHECK and unique AUTOMATIC index', async () => {
    assert.equal((await one('SELECT relrowsecurity AS rls FROM pg_class WHERE oid = $1::regclass', [REARMS])).rls, true);
    for (const role of ['anon', 'authenticated', 'service_role']) assert.equal((await one('SELECT has_table_privilege($1, $2, \'SELECT\') AS ok', [role, REARMS])).ok, false, role);
    const constraints = (await rows('SELECT conname FROM pg_constraint WHERE conrelid = $1::regclass ORDER BY 1', [REARMS])).map((r) => r.conname);
    assert.ok(constraints.includes(REARM_SHAPE_CHECK), REARM_SHAPE_CHECK);
    const index = await one("SELECT indexdef FROM pg_indexes WHERE schemaname = 'public' AND indexname = 'runtime_event_outbox_rearms_automatic'");
    assert.match(index.indexdef, /UNIQUE INDEX .* \(event_id, automatic_number\) WHERE \(origin = 'AUTOMATIC'::text\)/u);
  });
}

// ------------------------------------------------------------------ G1-G5, N1-N4 (one rolled-back transaction)
async function verifyBehaviour(report) {
  await q('BEGIN');
  try {
    await report.isolated('G1 REDRIVEN: the current owner clears the used recovery, audited AUTOMATIC; the unchanged re-claim takes over once more; one per delivery', async () => {
      const f = await exhaustedAt3();
      assert.equal(await auto(f.x, 'INTENT_PROVIDER', 3), 'REDRIVEN');
      assert.deepEqual(await automaticRows(f.x), [{ effect_key: 'INTENT_PROVIDER', exhausted_at_attempt: 2, interrupted_attempt: 1, honoured: true, honoured_attempt: 3, origin: 'AUTOMATIC' }]);
      const cleared = await claimRow(f.x, 'INTENT_PROVIDER');
      assert.deepEqual([cleared.claim_attempt, cleared.recovered_from_attempt, cleared.recovery_disposition, cleared.recovered_at], [2, null, null, null]);
      assert.equal((await effectRow(f.x, 'INTENT_PROVIDER')).state, 'CLAIMED', 'the effect stays CLAIMED: only its recovery is cleared');
      assert.equal(await auto(f.x, 'INTENT_PROVIDER', 3), 'NOT_EXHAUSTED', 'nothing to re-drive before the re-claim');
      assert.equal(await reclaim(f.x, 'INTENT_PROVIDER', 3), 'RECLAIMED');
      assert.equal(await auto(f.x, 'INTENT_PROVIDER', 3), 'NOT_EXHAUSTED', 'this attempt is running its recovery: one re-drive per delivery');
      assert.equal(await completeIntent(f.x, 3), true);
      assert.equal(await finish(f.x, 'SKIPPED', 'INTENT_NOT_AUTHORIZED', 'INTENT', 3), true);
      assert.equal((await automaticRows(f.x)).length, 1);
      const e = await executionOf(f.x);
      assert.deepEqual([e.state, e.attempt_count], ['SKIPPED', 3]);
    });

    await report.isolated('G2 the bound: re-driven again at attempt 4, DELIVERY_CEILING at 5 (0022), two AUTOMATIC rows in the execution\'s life', async () => {
      const f = await exhaustedAt3();
      assert.equal(await auto(f.x, 'INTENT_PROVIDER', 3), 'REDRIVEN');
      assert.equal(await reclaim(f.x, 'INTENT_PROVIDER', 3), 'RECLAIMED');
      assert.equal((await join(f)).attempt_count, 4);
      assert.equal(await reclaim(f.x, 'INTENT_PROVIDER', 4), 'RECOVERY_EXHAUSTED');
      assert.equal(await auto(f.x, 'INTENT_PROVIDER', 4), 'REDRIVEN');
      assert.equal(await reclaim(f.x, 'INTENT_PROVIDER', 4), 'RECLAIMED');
      assert.equal((await join(f)).attempt_count, 5);
      assert.equal(await reclaim(f.x, 'INTENT_PROVIDER', 5), 'RECOVERY_EXHAUSTED');
      assert.equal(await auto(f.x, 'INTENT_PROVIDER', 5), 'DELIVERY_CEILING');
      assert.equal((await claimRow(f.x, 'INTENT_PROVIDER')).recovered_from_attempt, 3, 'the ceiling clears nothing');
      assert.equal(await finish(f.x, 'QUARANTINED', 'INDETERMINATE_EFFECT', 'INTENT_PROVIDER_RECOVERY_EXHAUSTED', 5), true);
      assert.deepEqual((await automaticRows(f.x)).map((r) => [r.honoured_attempt, r.exhausted_at_attempt, r.interrupted_attempt]), [[3, 2, 1], [4, 3, 2]]);
      // The saturated epoch (0022's LEAST(+1, 5)): a later join changes nothing.
      const after = await join(f);
      assert.deepEqual([after.state, after.attempt_count], ['QUARANTINED', 5]);
    });

    await report.isolated('G3 FENCED for a stale attempt and a terminal execution; NOT_EXHAUSTED for an unclaimed effect and an unused recovery; 22023; service_role only', async () => {
      const f = await exhaustedAt3();
      assert.equal(await auto(f.x, 'INTENT_PROVIDER', 2), 'FENCED', 'a stale attempt');
      assert.equal(await auto(f.x, 'INTENT_PROVIDER', 4), 'FENCED', 'an attempt that is not the owner');
      assert.equal(await auto(f.x, 'ASSOCIATION_PROVIDER', 3), 'NOT_EXHAUSTED', 'an effect never claimed');
      for (const key of ['HYPOTHESIS_UPDATE_BATCH', 'CONFIDENCE_BATCH', 'NOT_AN_EFFECT', null]) {
        await rejected(() => auto(f.x, key, 3), ['22023'], /EFFECT_NOT_RECOVERABLE/u);
      }
      for (const role of ['authenticated', 'anon']) {
        await q('SAVEPOINT role_refusal');
        await q(`SET ROLE ${role}`);
        await assert.rejects(q('SELECT public.redrive_post_response_recovery_automatically_v1($1, $2, $3)', [f.x, 'INTENT_PROVIDER', 3]), (error) => error.code === '42501');
        await q('ROLLBACK TO SAVEPOINT role_refusal');
        await owner();
      }
      assert.equal((await automaticRows(f.x)).length, 0);
      assert.equal(await finish(f.x, 'QUARANTINED', 'INDETERMINATE_EFFECT', 'INTENT_PROVIDER_RECOVERY_EXHAUSTED', 3), true);
      assert.equal(await auto(f.x, 'INTENT_PROVIDER', 3), 'FENCED', 'a terminal execution is never reopened by the automatic path');
      assert.equal((await claimRow(f.x, 'INTENT_PROVIDER')).recovered_from_attempt, 1);
      // A claim whose recovery was never used: the dispatcher re-claims it normally, nothing is re-driven.
      const g = await fixture();
      assert.equal(await claim(g.x, 'INTENT_PROVIDER', 1), true);
      assert.equal((await join(g)).attempt_count, 2);
      assert.equal((await join(g)).attempt_count, 3);
      assert.equal(await auto(g.x, 'INTENT_PROVIDER', 3), 'NOT_EXHAUSTED');
      assert.equal(await reclaim(g.x, 'INTENT_PROVIDER', 3), 'RECLAIMED');
    });

    await report.isolated('G4 MEMORY_WRITE uncommitted twice: REDRIVEN, the A2 recovery re-claims it and the writer commits exactly one Memory', async () => {
      const f = await memoryAt3({ commit: false });
      assert.equal((await recover(f.x, 3)).outcome, 'RECOVERY_EXHAUSTED');
      assert.equal(await auto(f.x, 'MEMORY_WRITE', 3), 'REDRIVEN');
      const r = await recover(f.x, 3);
      assert.deepEqual([r.outcome, r.disposition], ['RECLAIMED', 'NOT_COMMITTED']);
      const memory = randomUUID();
      assert.equal((await write(f, memory, 3)).outcome, 'CREATED');
      assert.equal(await completeMemory(f.x, 'FRESH_EVIDENCE_CREATED', `memory:${memory}`, 3), true);
      assert.equal(await memoriesOf(f.user), 1);
      assert.deepEqual((await automaticRows(f.x)).map((row) => [row.effect_key, row.honoured_attempt]), [['MEMORY_WRITE', 3]]);
    });

    await report.isolated('G4 a COMMITTED write is NOT_EXHAUSTED (never re-run); FORGOTTEN before the recovery it completes WITHDRAWN / NO_FRESH_EVIDENCE, one row, still DELETED', async () => {
      const f = await memoryAt3({ commit: true });
      await q("UPDATE public.memories SET status = 'DELETED' WHERE id = $1", [f.memory]);
      assert.equal(await auto(f.x, 'MEMORY_WRITE', 3), 'NOT_EXHAUSTED');
      assert.equal((await claimRow(f.x, 'MEMORY_WRITE')).recovered_from_attempt, 1, 'nothing cleared');
      const r = await recover(f.x, 3);
      assert.deepEqual([r.outcome, r.result_reference, r.disposition], ['COMPLETED', null, 'WITHDRAWN']);
      const effect = await effectRow(f.x, 'MEMORY_WRITE');
      assert.deepEqual([effect.state, effect.result_code, effect.result_reference], ['COMPLETED', 'NO_FRESH_EVIDENCE', null]);
      assert.equal(await memoriesOf(f.user), 1);
      assert.equal((await one('SELECT status FROM public.memories WHERE id = $1', [f.memory])).status, 'DELETED', 'the forgotten Memory is not resurrected');
      assert.equal((await automaticRows(f.x)).length, 0);
    });

    await report.isolated('G5 the table backstops: a pending or out-of-range AUTOMATIC row 23514, a duplicate 23505; the operator re-drive is unchanged and records OPERATOR', async () => {
      const f = await exhaustedAt3();
      const insert = (honouredAt, attempt) => q(`INSERT INTO ${TABLE} (command_id, execution_id, effect_key, exhausted_at_attempt, interrupted_attempt, honoured_at, honoured_attempt, origin)
        VALUES (gen_random_uuid(), $1, 'INTENT_PROVIDER', 2, 1, ${honouredAt ? 'clock_timestamp()' : 'NULL'}, $2, 'AUTOMATIC')`, [f.x, attempt]);
      await rejected(() => insert(false, null), ['23514'], new RegExp(AUTOMATIC_CHECK, 'u'));
      await rejected(() => insert(true, 5), ['23514'], new RegExp(AUTOMATIC_CHECK, 'u'));
      await rejected(() => q(`INSERT INTO ${TABLE} (command_id, execution_id, effect_key, exhausted_at_attempt, interrupted_attempt, honoured_at, honoured_attempt, origin)
        VALUES (gen_random_uuid(), $1, 'INTENT_PROVIDER', 1, 0, clock_timestamp(), 2, 'AUTOMATIC')`, [f.x]), ['23514'], new RegExp(AUTOMATIC_CHECK, 'u'));
      await rejected(() => q(`INSERT INTO ${TABLE} (command_id, execution_id, effect_key, exhausted_at_attempt, interrupted_attempt, origin) VALUES (gen_random_uuid(), $1, 'INTENT_PROVIDER', 2, 1, 'SYSTEM')`, [f.x]), ['23514']);
      assert.equal(await auto(f.x, 'INTENT_PROVIDER', 3), 'REDRIVEN');
      await rejected(() => insert(true, 3), ['23505'], /post_response_intelligence_recovery_redrives_automatic/u);
      // The operator override: an execution that ended exhausted is re-driven exactly as 0224 does it, recorded OPERATOR.
      const g = await exhaustedAt3();
      assert.equal(await finish(g.x, 'QUARANTINED', 'INDETERMINATE_EFFECT', 'INTENT_PROVIDER_RECOVERY_EXHAUSTED', 3), true);
      await published(g);
      const command = randomUUID();
      assert.equal(await redrive(g.x, command), 'REDRIVEN');
      assert.equal((await one(`SELECT origin FROM ${TABLE} WHERE command_id = $1`, [command])).origin, 'OPERATOR');
    });

    const definition = async (fn) => (await one('SELECT pg_get_functiondef($1::regprocedure) AS d', [fn])).d;
    const install = (text) => q(text);
    const withoutBackstops = async (text) => {
      await install(text);
      await q(`ALTER TABLE ${TABLE} DROP CONSTRAINT ${AUTOMATIC_CHECK}, DROP CONSTRAINT ${HONOURED_CHECK}`);
    };
    // A probe counts only the canonical ASSERTION failing: any other error (a fixture defect) is not a rejection.
    const assertionOnly = (body) => async () => {
      try { await body(); } catch (error) { if (error instanceof assert.AssertionError) throw error; console.log(`0230 probe fixture error (not a rejection): ${error.message}`); }
    };

    await report.probe('N1 negative control: without the fence a TERMINAL execution\'s recovery is cleared', {
      pristine: await definition(AUTO),
      mutate: (text) => text.replace("IF NOT public.post_response_owner_fence_v1(p_execution_id, p_attempt, NULL) THEN RETURN 'FENCED'; END IF;", ''),
      apply: install,
      reject: assertionOnly(async () => {
        const f = await exhaustedAt3();
        assert.equal(await finish(f.x, 'QUARANTINED', 'INDETERMINATE_EFFECT', 'INTENT_PROVIDER_RECOVERY_EXHAUSTED', 3), true);
        assert.equal(await auto(f.x, 'INTENT_PROVIDER', 3), 'FENCED', 'a terminal execution was re-driven');
      }),
    });

    await report.probe('N2 negative control: without the delivery ceiling (table backstop dropped) attempt 5 is re-driven', {
      pristine: await definition(AUTO),
      mutate: (text) => text.replace("IF p_attempt >= 5 THEN RETURN 'DELIVERY_CEILING'; END IF;", ''),
      apply: withoutBackstops,
      reject: assertionOnly(async () => {
        const f = await exhaustedAt3();
        assert.equal(await auto(f.x, 'INTENT_PROVIDER', 3), 'REDRIVEN');
        assert.equal(await reclaim(f.x, 'INTENT_PROVIDER', 3), 'RECLAIMED');
        assert.equal((await join(f)).attempt_count, 4);
        assert.equal(await reclaim(f.x, 'INTENT_PROVIDER', 4), 'RECOVERY_EXHAUSTED');
        assert.equal(await auto(f.x, 'INTENT_PROVIDER', 4), 'REDRIVEN');
        assert.equal(await reclaim(f.x, 'INTENT_PROVIDER', 4), 'RECLAIMED');
        assert.equal((await join(f)).attempt_count, 5);
        assert.equal(await reclaim(f.x, 'INTENT_PROVIDER', 5), 'RECOVERY_EXHAUSTED');
        assert.equal(await auto(f.x, 'INTENT_PROVIDER', 5), 'DELIVERY_CEILING', 'the ceiling attempt was re-driven');
      }),
    });

    await report.probe('N3 negative control: without the committed-Memory guard a committed write is re-driven', {
      pristine: await definition(AUTO),
      mutate: (text) => text.replace('IF EXISTS (SELECT 1 FROM public.memory_subject_attributions a', 'IF false AND EXISTS (SELECT 1 FROM public.memory_subject_attributions a'),
      apply: install,
      reject: assertionOnly(async () => {
        const f = await memoryAt3({ commit: true });
        assert.equal(await auto(f.x, 'MEMORY_WRITE', 3), 'NOT_EXHAUSTED', 'a committed write was re-driven');
      }),
    });

    await report.probe('N4 negative control: without the earlier-attempt comparison a recovery this attempt is running is re-driven', {
      pristine: await definition(AUTO),
      mutate: (text) => text.replace(' OR v_claim.claim_attempt >= p_attempt', ''),
      apply: withoutBackstops,
      reject: assertionOnly(async () => {
        const f = await fixture();
        assert.equal(await claim(f.x, 'INTENT_PROVIDER', 1), true);
        assert.equal((await join(f)).attempt_count, 2);
        assert.equal(await reclaim(f.x, 'INTENT_PROVIDER', 2), 'RECLAIMED');
        assert.equal(await auto(f.x, 'INTENT_PROVIDER', 2), 'NOT_EXHAUSTED', 'a running recovery was re-driven');
      }),
    });
  } finally {
    await q('ROLLBACK').catch(() => undefined);
    await owner().catch(() => undefined);
  }
}

// ------------------------------------------------------------------ O1-O5, ON1-ON4 (section 2; one rolled-back transaction)
// An answered turn with its ConversationTurnCompleted outbox row (no execution: the event never reached the consumer).
async function outboxFixture() {
  const f = { user: randomUUID(), session: randomUUID(), turn: randomUUID(), assistant: randomUUID(), event: randomUUID() };
  await owner();
  await q('INSERT INTO auth.users (id) VALUES ($1)', [f.user]);
  await q("INSERT INTO public.conversation_sessions (id, user_id, status, channel) VALUES ($1, $2, 'ACTIVE', 'TEXT')", [f.session, f.user]);
  await q('SET ROLE authenticated');
  await q("SELECT set_config('request.jwt.claims', $1, true)", [JSON.stringify({ sub: f.user, role: 'authenticated' })]);
  await q('SELECT * FROM public.create_user_conversation_turn($1, $2, $3, $4)', [f.turn, f.session, 'synthetic sentence two.', null]);
  await owner();
  await svc('SELECT * FROM public.claim_conversation_turn($1, $2, $3, $4, $5)', [f.session, f.user, f.turn, 'FAST', 'RUNTIME_ROUTING_V2_FAST_DEFAULT']);
  await svc('SELECT * FROM public.finalize_conversation_turn_v2($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)',
    [f.session, f.user, f.turn, f.assistant, 'synthetic reply two.', 'ALLOW', f.event, null, null, null]);
  return f;
}
// The publisher's own path to a quarantine: the row is IN_FLIGHT under a claim token with the given attempts, then the
// UNCHANGED 0019 quarantine_runtime_event records the code (MAX_ATTEMPTS_EXCEEDED: transport class; INVALID_EVENT: poison).
async function quarantine(f, code = 'MAX_ATTEMPTS_EXCEEDED', attempts = 6) {
  const token = randomUUID();
  await owner();
  await q("UPDATE public.runtime_event_outbox SET status = 'IN_FLIGHT', attempt_count = $2, claim_token = $3, claimed_at = clock_timestamp(), lease_expires_at = clock_timestamp() + interval '30 seconds' WHERE event_id = $1", [f.event, attempts, token]);
  assert.equal((await svcOne('SELECT public.quarantine_runtime_event($1, $2, $3) AS ok', [f.event, token, code])).ok, true);
}
const outboxOf = (f) => one('SELECT status, attempt_count, last_error_code, next_attempt_at <= clock_timestamp() AS due FROM public.runtime_event_outbox WHERE event_id = $1', [f.event]);
const rearm = async (f, command = randomUUID()) => (await svcOne('SELECT public.rearm_quarantined_runtime_event_v1($1, $2) AS r', [f.event, command])).r;
const autoRearm = async (batch = 100) => (await svcOne('SELECT public.rearm_transport_quarantined_runtime_events_v1($1) AS n', [batch])).n;
const rearmRows = (f) => rows(`SELECT rearm_number, origin, automatic_number, command_id IS NOT NULL AS has_command, quarantined_attempts FROM ${REARMS} WHERE event_id = $1 ORDER BY rearm_number`, [f.event]);
const claimedByOutbox = async (f) => (await svc('SELECT event_id, attempt_count FROM public.claim_runtime_events(100, 30, $1)', [randomUUID()])).find((r) => r.event_id === f.event);
const preEpoch = async (f) => { await owner(); await q("UPDATE public.runtime_event_outbox SET created_at = voice_private.post_response_ordering_epoch_v1() - interval '1 second' WHERE event_id = $1", [f.event]); };

async function verifyOutboxRearm(report) {
  await q('BEGIN');
  try {
    await report.isolated('O1 the operator command: REARMED (RETRY, attempts 0, due, audited OPERATOR), claimable again; idempotent per command; a reused command 22023; NOT_QUARANTINED', async () => {
      const f = await outboxFixture();
      assert.equal(await rearm(f), 'NOT_QUARANTINED', 'a PENDING event is not re-armed');
      await quarantine(f);
      const command = randomUUID();
      assert.equal(await rearm(f, command), 'REARMED');
      const o = await outboxOf(f);
      assert.deepEqual([o.status, o.attempt_count, o.last_error_code, o.due], ['RETRY', 0, 'TRANSPORT_UNAVAILABLE', true]);
      assert.deepEqual(await rearmRows(f), [{ rearm_number: 1, origin: 'OPERATOR', automatic_number: null, has_command: true, quarantined_attempts: 6 }]);
      assert.equal(await rearm(f, command), 'ALREADY_REARMED');
      const other = await outboxFixture();
      await quarantine(other);
      await rejected(() => svc('SELECT public.rearm_quarantined_runtime_event_v1($1, $2)', [other.event, command]), ['22023'], /RUNTIME_EVENT_REARM_COMMAND_REUSED/u);
      const claimed = await claimedByOutbox(f);
      assert.equal(claimed?.attempt_count, 1, 'the unchanged 0019 claim takes it with a fresh attempt ceiling');
      await rejected(() => svc('SELECT public.rearm_quarantined_runtime_event_v1(NULL, $1)', [randomUUID()]), ['22023']);
    });

    await report.isolated('O2 poison stays quarantined: INVALID_EVENT is NOT_TRANSPORT for the operator and never re-armed automatically', async () => {
      const f = await outboxFixture();
      await quarantine(f, 'INVALID_EVENT', 1);
      assert.equal(await rearm(f), 'NOT_TRANSPORT');
      await autoRearm();
      const o = await outboxOf(f);
      assert.deepEqual([o.status, o.last_error_code], ['QUARANTINED', 'INVALID_EVENT']);
      assert.deepEqual(await rearmRows(f), []);
    });

    await report.isolated('O3 the automatic bound: five automatic re-arms (1 - 5), the sixth re-arms nothing; the operator can still override; the batch is clamped', async () => {
      const f = await outboxFixture();
      for (let n = 1; n <= 5; n += 1) {
        await quarantine(f, 'MAX_ATTEMPTS_EXCEEDED', 6);
        assert.ok((await autoRearm()) >= 1, `automatic re-arm ${n}`);
        const o = await outboxOf(f);
        assert.deepEqual([o.status, o.attempt_count], ['RETRY', 0], `re-arm ${n}`);
      }
      await quarantine(f, 'MAX_ATTEMPTS_EXCEEDED', 6);
      await autoRearm();
      assert.equal((await outboxOf(f)).status, 'QUARANTINED', 'the sixth automatic re-arm did not happen');
      assert.deepEqual((await rearmRows(f)).map((r) => [r.origin, r.automatic_number]), [1, 2, 3, 4, 5].map((n) => ['AUTOMATIC', n]));
      assert.equal(await rearm(f), 'REARMED', 'the audited operator override still works');
      assert.equal((await rearmRows(f)).at(-1).origin, 'OPERATOR');
      const a = await outboxFixture(); const b = await outboxFixture();
      await quarantine(a); await quarantine(b);
      assert.equal(await autoRearm(1), 1, 'a batch of one re-arms one');
      assert.equal(await autoRearm(0), 1, 'a batch below one is clamped to one (as 0019\'s claim)');
    });

    await report.isolated('O4 only rows created since 0220\'s ordering epoch are re-armed automatically; the operator can re-arm an older one', async () => {
      const f = await outboxFixture();
      await quarantine(f);
      await preEpoch(f);
      await autoRearm();
      assert.equal((await outboxOf(f)).status, 'QUARANTINED');
      assert.equal(await rearm(f), 'REARMED');
    });

    await report.isolated('O5 the table backstops (23514 / 23505) and the account erasure removes the person\'s re-arm rows', async () => {
      const f = await outboxFixture();
      await quarantine(f);
      assert.equal(await autoRearm(), 1);
      await owner();
      await rejected(() => q(`INSERT INTO ${REARMS} (event_id, rearm_number, origin, automatic_number, quarantined_attempts) VALUES ($1, 9, 'AUTOMATIC', 6, 6)`, [f.event]), ['23514']);
      await rejected(() => q(`INSERT INTO ${REARMS} (event_id, rearm_number, origin, automatic_number, quarantined_attempts) VALUES ($1, 9, 'AUTOMATIC', 0, 6)`, [f.event]), ['23514']);
      await rejected(() => q(`INSERT INTO ${REARMS} (event_id, rearm_number, origin, quarantined_attempts) VALUES ($1, 9, 'OPERATOR', 6)`, [f.event]), ['23514']);
      await rejected(() => q(`INSERT INTO ${REARMS} (event_id, rearm_number, origin, automatic_number, quarantined_attempts) VALUES ($1, 9, 'AUTOMATIC', 1, 6)`, [f.event]), ['23505']);
      await erase(f.user);
      assert.equal((await rearmRows(f)).length, 0, 'the erasure took the re-arm rows with the event');
    });

    const definition = async (fn) => (await one('SELECT pg_get_functiondef($1::regprocedure) AS d', [fn])).d;
    const install = (text) => q(text);
    const assertionOnly = (body) => async () => {
      try { await body(); } catch (error) { if (error instanceof assert.AssertionError) throw error; console.log(`0230 probe fixture error (not a rejection): ${error.message}`); }
    };

    await report.probe('ON1 negative control: without the transport-class guard the operator re-arms a poison event', {
      pristine: await definition(REARM),
      mutate: (text) => text.replace("IF o.last_error_code IS DISTINCT FROM 'MAX_ATTEMPTS_EXCEEDED' THEN RETURN 'NOT_TRANSPORT'; END IF;", ''),
      apply: install,
      reject: assertionOnly(async () => {
        const f = await outboxFixture();
        await quarantine(f, 'INVALID_EVENT', 1);
        assert.equal(await rearm(f), 'NOT_TRANSPORT', 'a poison event was re-armed');
      }),
    });

    await report.probe('ON2 negative control: without the automatic cap (backstop dropped) a sixth automatic re-arm happens', {
      pristine: await definition(AUTO_REARM),
      mutate: (text) => text.replace('IF v_automatic > 5 THEN CONTINUE; END IF;', '').replace("AND r.automatic_number >= 5", "AND r.automatic_number >= 50"),
      apply: async (text) => { await install(text); await q(`ALTER TABLE ${REARMS} DROP CONSTRAINT ${REARM_SHAPE_CHECK}`); },
      reject: assertionOnly(async () => {
        const f = await outboxFixture();
        for (let n = 1; n <= 6; n += 1) { await quarantine(f, 'MAX_ATTEMPTS_EXCEEDED', 6); await autoRearm(); }
        assert.equal((await outboxOf(f)).status, 'QUARANTINED', 'a sixth automatic re-arm happened');
      }),
    });

    await report.probe('ON3 negative control: without the transport-class filter the automatic re-arm re-arms a poison event', {
      pristine: await definition(AUTO_REARM),
      mutate: (text) => text.replace("AND o.last_error_code = 'MAX_ATTEMPTS_EXCEEDED'", ''),
      apply: install,
      reject: assertionOnly(async () => {
        const f = await outboxFixture();
        await quarantine(f, 'INVALID_EVENT', 1);
        await autoRearm();
        assert.equal((await outboxOf(f)).status, 'QUARANTINED', 'a poison event was re-armed automatically');
      }),
    });

    await report.probe('ON4 negative control: without the epoch filter a pre-epoch event is re-armed automatically', {
      pristine: await definition(AUTO_REARM),
      mutate: (text) => text.replace('AND o.created_at >= voice_private.post_response_ordering_epoch_v1()', ''),
      apply: install,
      reject: assertionOnly(async () => {
        const f = await outboxFixture();
        await quarantine(f);
        await preEpoch(f);
        await autoRearm();
        assert.equal((await outboxOf(f)).status, 'QUARANTINED', 'a pre-epoch event was re-armed automatically');
      }),
    });
  } finally {
    await q('ROLLBACK').catch(() => undefined);
    await owner().catch(() => undefined);
  }
}

// ------------------------------------------------------------------ G6 concurrency (two committed connections)
async function verifyConcurrency(report) {
  await report.section('G6 two connections race the automatic re-drive of the same delivery: one REDRIVEN, the other waits and answers NOT_EXHAUSTED', async () => {
    const second = new pg.Client({ connectionString: URL_ });
    await second.connect();
    let f = null;
    try {
      await q('BEGIN');
      f = await exhaustedAt3();
      await q('COMMIT');
      await q('BEGIN');
      assert.equal(await auto(f.x, 'INTENT_PROVIDER', 3), 'REDRIVEN');
      await second.query("SET lock_timeout = '10s'");
      await second.query('SET ROLE service_role');
      let settled = false;
      const racing = second.query('SELECT public.redrive_post_response_recovery_automatically_v1($1, $2, 3) AS r', [f.x, 'INTENT_PROVIDER'])
        .then((r) => { settled = true; return r.rows[0].r; });
      await new Promise((resolve) => { setTimeout(resolve, 400); });
      assert.equal(settled, false, 'the second caller waits on the execution row lock');
      await q('COMMIT');
      assert.equal(await racing, 'NOT_EXHAUSTED', 'the loser sees the cleared recovery');
      await owner();
      assert.equal((await automaticRows(f.x)).length, 1);
      // A stale delivery racing a newer one: once attempt 4 joined, attempt 3's call is FENCED.
      await q('BEGIN');
      assert.equal(await reclaim(f.x, 'INTENT_PROVIDER', 3), 'RECLAIMED');
      assert.equal((await join(f)).attempt_count, 4);
      await q('COMMIT');
      // The statement text is held apart from the teardown below, whose best-effort ROLLBACK the H2 scan would otherwise
      // read as this call's swallowed refusal.
      const staleRedrive = 'SELECT public.redrive_post_response_recovery_automatically_v1($1, $2, 3) AS r';
      assert.equal((await second.query(staleRedrive, [f.x, 'INTENT_PROVIDER'])).rows[0].r, 'FENCED');
    } finally {
      await q('ROLLBACK').catch(() => undefined);
      await second.end().catch(() => undefined);
      await owner().catch(() => undefined);
      if (f) {
        await q('BEGIN');
        await erase(f.user);
        await q('COMMIT');
      }
    }
  });
}

runVerifier('0230', async (setStage) => {
  await client.connect();
  await q("SET lock_timeout = '10s'");
  await q("SET statement_timeout = '600s'");
  const report = createScenarioReport('0230', { query: q, restore: () => owner() });
  setStage('catalogue');
  await verifyCatalogue(report);
  setStage('behaviour');
  await verifyBehaviour(report);
  setStage('outbox re-arm');
  await verifyOutboxRearm(report);
  setStage('concurrency');
  await verifyConcurrency(report);
  report.print();
  report.assertAllPassed();
}, () => client.end().catch(() => undefined));
