// CROSS-TOPIC-KNOWLEDGE-LINKS-01 (QAN-BL-INTEL-13), candidate controlled amendment rule C-16 - verification of migration
// 0224 (the fenced, bounded recovery of an interrupted post-response effect) on a real PostgreSQL with the whole chain
// applied. Synthetic data only: no provider is called and no text of any real conversation exists in this file. Every
// behaviour scenario runs inside one transaction and is rolled back, except F4, which needs two committed connections and
// erases its own accounts afterwards.
//
//   F0  catalogue: the three 0224 tables (RLS on, no role's, erasure coverage), every 0224 function owned by postgres with an
//       empty search_path, SECURITY DEFINER where it acts, the commands executable by service_role only, the internals by no
//       role; the five guard triggers; the migration rewrites no earlier function (no CREATE OR REPLACE)
//   F1  the fence: a stale attempt (after a newer delivery joined) cannot claim, complete, finish, write a Memory or sync;
//       the current owner cannot complete a claim it does not hold; on a FENCED execution (the fenced acquire) the v1
//       surface is closed (review F2, the probe's P1 / P2 / P3 reproduced and now failing closed): a stale v1 finish, a
//       stale v1 claim + completion, a stale managed v1 command, a direct attribution / proposal insert are all refused
//       55000; an UNFENCED execution (0022's acquire: earlier verifiers, old code) keeps its pre-0224 semantics; the
//       rolling deploy: an old-code execution joined by the fenced acquire becomes fenced and the old owner is shut out
//   F2  the bounded re-claim: RECLAIMED once (idempotent for its owner), the stale owner FENCED, the next interruption
//       RECOVERY_EXHAUSTED and the effect stays CLAIMED (durable, observable) until the owner finishes the execution at
//       <EFFECT>_RECOVERY_EXHAUSTED; a pre-0224 claim is recovered from 0; MEMORY_WRITE / a managed key refused 22023;
//       NOT_CLAIMED; a CANDIDATE re-claim removes the interrupted plan's Reading proposals; the re-claimed owner completes
//   F3  MEMORY_WRITE recovery (A2): NOT_COMMITTED -> RECLAIMED and the writer re-runs once (the stale writer OWNER_FENCED);
//       a second uncommitted interruption RECOVERY_EXHAUSTED; a committed write is completed from the Memory's standing as
//       personal_evidence_standing_v1 states it (review F6: the disposition EQUALS the canonical engine's answer, read
//       directly): CURRENT -> FRESH_EVIDENCE_CREATED, exactly one Memory; DELETED / DISABLED -> WITHDRAWN, SUPERSEDED and a
//       recorded correction -> CORRECTED, EXPIRED -> LAPSED -> NO_FRESH_EVIDENCE; an ENDED fact (standing CURRENT) is
//       recorded ENDED and completed NO_FRESH_EVIDENCE - the conservative recovery rule on top of the one engine (review
//       R2-PO1); also after a second interruption; an attempt reconciling its own committed write records no recovery
//   F4  concurrency (two committed connections): a take-over and a stale completion serialize on the execution row; the
//       stale completion that waited answers false; a stale finish that won first leaves the late joiner a settled execution
//   F5  the account erasure removes the claims, fenced-execution and re-drive rows with the account's executions
//   F6  the re-drive (review F3; round 2 R2-M1 / R2-N3): REDRIVEN records an audited request and re-arms the outbox event
//       and changes nothing else (the execution stays QUARANTINED); the redelivery's fenced acquire honours it - clears the
//       effect's used recovery, reopens the execution and joins it as a new attempt (the exhausted attempt is fenced out) -
//       and that attempt recovers the effect once and completes; REDRIVE_PENDING while a request waits; liveness: an event
//       the publisher quarantines at its MAX_ATTEMPTS leaves the execution QUARANTINED and the person's later turn is not
//       held behind it (0220's predecessor rule); idempotent by command id
//       (ALREADY_REDRIVEN, a reused id for another execution 22023); NOT_EXHAUSTED for a running, completed or otherwise
//       quarantined execution; DELIVERY_CEILING at attempt 4; EVENT_NOT_REDELIVERABLE for a quarantined outbox event; a
//       MEMORY_WRITE exhaustion is re-driven through the A2 recovery
//   N1  negative control: the fence without its attempt comparison lets the stale owner complete (the canonical check fails)
//   N2  negative control: the re-claim without its recovery bound re-claims a second time
//   N3  negative control: a MEMORY_WRITE recovery that ignores the committed attribution (a blind replay) re-runs the writer;
//       N3-hazard shows what that does: 0152 answers ALREADY_RECORDED (no duplicate row is possible) and the recovered
//       effect hands a forgotten Memory to Association as fresh Evidence (resurrection)
//   N4  negative control: without the execution guard the stale v1 finish of P1 settles the new owner's execution
//   N5  negative control: without the fenced-execution branch of the owner check the stale v1 claim + completion of P2 land
//   N8  negative control: a re-drive that reopens the execution itself (round 2) holds the person's later turn behind an
//       undeliverable event
//   N9  negative control: a recovery without the ENDED rule hands an ended Memory out as fresh Evidence
//   N6  negative control: a recovery that does not ask the canonical standing engine hands a corrected Memory out as fresh
//   N7  negative control: a re-drive without its delivery ceiling reopens an execution whose next delivery cannot recover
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
  // On a refusal the role is restored by the enclosing savepoint's rollback (a RESET in an aborted transaction would mask it).
  const result = await rows(text, params);
  await q('RESET ROLE');
  return result;
}
const svcOne = async (text, params = []) => (await svc(text, params))[0];
async function rejected(operation, codes, message) {
  // Inside a scenario's savepoint: a nested savepoint keeps the transaction usable after the refusal.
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

const migration = readFileSync(new URL('./migrations/0224_cross_topic_knowledge_links_01_fenced_effect_recovery_v1.sql', import.meta.url), 'utf8');

const FENCE = 'public.post_response_owner_fence_v1(uuid,integer,text)';
const RECLAIM = 'public.reclaim_post_response_intelligence_effect_v1(uuid,text,integer)';
const RECOVER = 'public.recover_post_response_memory_write_v1(uuid,integer)';
const EXECUTION_GUARD = 'public.post_response_fenced_execution_guard_v1()';
const TOKEN_OK = 'public.post_response_owner_token_ok_v1(uuid,text)';
const REDRIVE = 'public.redrive_post_response_recovery_v1(uuid,uuid)';
const COMMANDS = [
  'public.acquire_post_response_intelligence_execution_v2(uuid,uuid,uuid,uuid,uuid,text,text,text)',
  REDRIVE,
  'public.claim_post_response_intelligence_effect_v2(uuid,text,integer)',
  RECLAIM,
  RECOVER,
  'public.list_post_response_intelligence_effects_v2(uuid)',
  'public.finish_post_response_intelligence_execution_v2(uuid,text,text,text,integer)',
  'public.complete_post_response_memory_write_effect_v2(uuid,text,text,integer)',
  'public.complete_post_response_intent_provider_effect_v2(uuid,text,jsonb,integer)',
  'public.complete_post_response_association_provider_effect_v2(uuid,text,jsonb,integer)',
  'public.complete_post_response_candidate_provider_effect_v2(uuid,text,jsonb,integer)',
  'public.propose_post_response_reading_relationships_v2(uuid,jsonb,integer)',
  'public.propose_post_response_reading_retrieval_keys_v2(uuid,jsonb,integer)',
  'public.complete_post_response_grounded_candidates_v2(uuid,text,jsonb,jsonb,integer)',
  'public.persist_post_response_hypothesis_generation_v2(uuid,integer)',
  'public.execute_post_response_hypothesis_update_batch_v2(uuid,jsonb,integer)',
  'public.execute_post_response_confidence_batch_v2(uuid,integer)',
  'public.complete_post_response_him_brain_context_materialization_v2(uuid,text,jsonb,integer)',
  'public.background_record_memory_v2(uuid,uuid,text,text,double precision,double precision,timestamptz,integer)',
];
const INTERNALS = [
  FENCE,
  'public.post_response_owner_token_v1(uuid,integer)',
  'public.post_response_owner_enter_v1(uuid,integer)',
  'public.post_response_owner_leave_v1()',
  'public.post_response_fenced_completion_guard_v1()',
  'public.post_response_fenced_write_guard_v1()',
  EXECUTION_GUARD,
  TOKEN_OK,
];
const TABLES = ['post_response_intelligence_effect_claims', 'post_response_intelligence_fenced_executions', 'post_response_intelligence_recovery_redrives'];

// ------------------------------------------------------------------ fixtures (synthetic person, session, answered turn)
// fenced (the default) acquires the way the application does (the fenced acquire); { fenced: false } the way 0022's
// acquire does (every earlier verifier, an old-code instance during a rolling deploy).
async function fixture({ fenced = true } = {}) {
  const f = { user: randomUUID(), session: randomUUID(), turn: randomUUID(), assistant: randomUUID(), event: randomUUID(), x: randomUUID(), fenced };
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
  assert.equal(acquired.id, f.x);
  assert.equal(acquired.attempt_count, 1);
  return f;
}
// A delivery of the same execution: a new delivery id joins the RUNNING execution (the fenced acquire for a fenced fixture,
// 0022 / 0220's acquire, unchanged, for an unfenced one; joinV1 / joinV2 force one).
const acquireWith = (version) => (f, id = randomUUID()) => svcOne(`SELECT * FROM public.acquire_post_response_intelligence_execution_${version}($1, $2, $3, $4, $5, $6, $7, $8)`,
  [id, f.event, f.user, f.session, f.turn, '2.0', 'FAST', 'ALLOW']);
const joinV1 = acquireWith('v1');
const joinV2 = acquireWith('v2');
const join = (f, id) => (f.fenced ? joinV2 : joinV1)(f, id);
const isFenced = async (x) => (await one('SELECT count(*)::int AS n FROM public.post_response_intelligence_fenced_executions WHERE execution_id = $1', [x])).n === 1;
const executionOf = (x) => one('SELECT state, outcome_code, current_stage, attempt_count, terminal_at FROM public.post_response_intelligence_executions WHERE id = $1', [x]);
const finishV1 = async (x, state, outcome, stage) => (await svcOne('SELECT public.finish_post_response_intelligence_execution_v1($1, $2, $3, $4) AS ok', [x, state, outcome, stage])).ok;
const redrive = async (x, command = randomUUID()) => (await svcOne('SELECT public.redrive_post_response_recovery_v1($1, $2) AS r', [x, command])).r;
// A later answered turn of the SAME person in the same Session (its own event), and 0220's readiness asked for it.
async function laterTurn(f) {
  const t = { turn: randomUUID(), assistant: randomUUID(), event: randomUUID() };
  await q('SET ROLE authenticated');
  await q("SELECT set_config('request.jwt.claims', $1, true)", [JSON.stringify({ sub: f.user, role: 'authenticated' })]);
  await q('SELECT * FROM public.create_user_conversation_turn($1, $2, $3, $4)', [t.turn, f.session, 'synthetic sentence two.', null]);
  await owner();
  // Every scenario runs in ONE transaction, so both turns carry the same now(): the readiness order (created_at, id) would
  // then fall to the random ids and the "earlier turn" would be earlier only half the time. The later turn is later.
  await q("UPDATE public.conversation_turns SET created_at = (SELECT p.created_at FROM public.conversation_turns p WHERE p.id = $2) + interval '1 millisecond' WHERE id = $1", [t.turn, f.turn]);
  await svc('SELECT * FROM public.claim_conversation_turn($1, $2, $3, $4, $5)', [f.session, f.user, t.turn, 'FAST', 'RUNTIME_ROUTING_V2_FAST_DEFAULT']);
  await svc('SELECT * FROM public.finalize_conversation_turn_v2($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)',
    [f.session, f.user, t.turn, t.assistant, 'synthetic reply two.', 'ALLOW', t.event, null, null, null]);
  return t;
}
const predecessorOf = async (f, t) => (await svcOne('SELECT * FROM public.server_post_response_readiness_v1($1, $2, $3)', [f.user, f.session, t.turn])).pending_predecessor_turn_id;
// The publisher giving up on the re-armed event (runtime-event.publisher.ts: its next claim exceeds MAX_ATTEMPTS).
const publisherQuarantines = (f) => q("UPDATE public.runtime_event_outbox SET status = 'QUARANTINED', published_at = NULL, transport_message_id = NULL, last_error_code = 'MAX_ATTEMPTS_EXCEEDED' WHERE event_id = $1", [f.event]);
const redriveRow = (command) => one('SELECT execution_id, effect_key, exhausted_at_attempt, interrupted_attempt, honoured_at IS NOT NULL AS honoured, honoured_attempt FROM public.post_response_intelligence_recovery_redrives WHERE command_id = $1', [command]);
const standing = async (f) => (await one("SELECT public.personal_evidence_standing_v1($1, 'memory:' || $2::text, CURRENT_TIMESTAMP) AS s", [f.user, f.memory])).s;
const outboxOf = (f) => one('SELECT status, published_at, transport_message_id, next_attempt_at <= CURRENT_TIMESTAMP AS due FROM public.runtime_event_outbox WHERE event_id = $1', [f.event]);
// The publisher's acknowledgement of the turn's event (0019's ack, as the owner: a published event is what the re-drive re-arms).
const published = (f) => q("UPDATE public.runtime_event_outbox SET status = 'PUBLISHED', published_at = clock_timestamp(), transport_message_id = '1-0' WHERE event_id = $1", [f.event]);
// An execution whose INTENT_PROVIDER recovery was exhausted: claimed at 1, re-claimed at 2, interrupted again; attempt
// `at` (>= 3) sees RECOVERY_EXHAUSTED and finishes the execution at INTENT_PROVIDER_RECOVERY_EXHAUSTED.
async function exhaustedIntent({ at = 3 } = {}) {
  const f = await fixture();
  assert.equal(await claim(f.x, 'INTENT_PROVIDER', 1), true);
  assert.equal((await join(f)).attempt_count, 2);
  assert.equal(await reclaim(f.x, 'INTENT_PROVIDER', 2), 'RECLAIMED');
  for (let attempt = 3; attempt <= at; attempt += 1) assert.equal((await join(f)).attempt_count, attempt);
  assert.equal(await reclaim(f.x, 'INTENT_PROVIDER', at), 'RECOVERY_EXHAUSTED');
  assert.equal(await finish(f.x, 'QUARANTINED', 'INDETERMINATE_EFFECT', 'INTENT_PROVIDER_RECOVERY_EXHAUSTED', at), true);
  await published(f);
  return f;
}
const claim = async (x, effect, attempt) => (await svcOne('SELECT public.claim_post_response_intelligence_effect_v2($1, $2, $3) AS ok', [x, effect, attempt])).ok;
const claimV1 = async (x, effect) => (await svcOne('SELECT public.claim_post_response_intelligence_effect_v1($1, $2) AS ok', [x, effect])).ok;
const reclaim = async (x, effect, attempt) => (await svcOne('SELECT public.reclaim_post_response_intelligence_effect_v1($1, $2, $3) AS r', [x, effect, attempt])).r;
const recover = (x, attempt) => svcOne('SELECT * FROM public.recover_post_response_memory_write_v1($1, $2)', [x, attempt]);
const completeMemory = async (x, code, reference, attempt) => (await svcOne('SELECT public.complete_post_response_memory_write_effect_v2($1, $2, $3, $4) AS ok', [x, code, reference, attempt])).ok;
const completeIntent = async (x, attempt) => (await svcOne("SELECT public.complete_post_response_intent_provider_effect_v2($1, 'INTENT_NOT_AUTHORIZED', NULL, $2) AS ok", [x, attempt])).ok;
const finish = async (x, state, outcome, stage, attempt) => (await svcOne('SELECT public.finish_post_response_intelligence_execution_v2($1, $2, $3, $4, $5) AS ok', [x, state, outcome, stage, attempt])).ok;
const write = (f, memory, attempt, content = 'synthetic fact one') => svcOne(
  "SELECT * FROM public.background_record_memory_v2($1, $2, 'PERSONAL_FACT', $3, 0.9, 0.6, NULL, $4)", [f.turn, memory, content, attempt]);
const claimRow = (x, effect) => one('SELECT * FROM public.post_response_intelligence_effect_claims WHERE execution_id = $1 AND effect_key = $2', [x, effect]);
const effectRow = (x, effect) => one('SELECT * FROM public.post_response_intelligence_effects WHERE execution_id = $1 AND effect_key = $2', [x, effect]);
const memoriesOf = async (user) => (await one('SELECT count(*)::int AS n FROM public.memories WHERE user_id = $1', [user])).n;

// A committed Memory write at attempt 1 that was interrupted before its effect completed, and the take-over at attempt 2.
async function committedThenInterrupted() {
  const f = await fixture();
  assert.equal(await claim(f.x, 'MEMORY_WRITE', 1), true);
  f.memory = randomUUID();
  const written = await write(f, f.memory, 1);
  assert.deepEqual([written.outcome, written.memory_id], ['CREATED', f.memory]);
  assert.equal((await join(f)).attempt_count, 2);
  return f;
}
async function expectRecovered(f, attempt, disposition) {
  const r = await recover(f.x, attempt);
  const fresh = disposition === 'CURRENT';
  assert.deepEqual([r.outcome, r.result_reference, r.disposition], ['COMPLETED', fresh ? `memory:${f.memory}` : null, disposition]);
  const effect = await effectRow(f.x, 'MEMORY_WRITE');
  assert.deepEqual([effect.state, effect.result_code, effect.result_reference],
    ['COMPLETED', fresh ? 'FRESH_EVIDENCE_CREATED' : 'NO_FRESH_EVIDENCE', fresh ? `memory:${f.memory}` : null]);
  assert.equal(await memoriesOf(f.user), 1, 'the recovery never re-ran the writer');
  return r;
}
async function erase(user) {
  await owner();
  const del = await one(`INSERT INTO personal_data_private.account_deletions (user_id, command_id, status, requested_at, final_at)
      VALUES ($1, gen_random_uuid(), 'SCHEDULED', clock_timestamp() - interval '8 days', clock_timestamp() - interval '1 day') RETURNING id`, [user]);
  assert.equal((await one('SELECT public.server_erase_account_v1($1) AS outcome', [del.id])).outcome, 'ERASED');
}

// ------------------------------------------------------------------ F0 catalogue
async function verifyCatalogue(report) {
  await report.section('F0 the three 0224 tables: RLS on, no role reaches them, the erasure coverage rows; the claims PK/FK/CHECKs', async () => {
    for (const table of TABLES) {
      const t = await one('SELECT c.relrowsecurity AS rls, pg_get_userbyid(c.relowner) AS owner FROM pg_class c WHERE c.oid = $1::regclass', [`public.${table}`]);
      assert.deepEqual([t.rls, t.owner], [true, 'postgres'], table);
      for (const role of ['anon', 'authenticated', 'service_role']) {
        for (const privilege of ['SELECT', 'INSERT', 'UPDATE', 'DELETE']) {
          assert.equal((await one('SELECT has_table_privilege($1, $2, $3) AS ok', [role, `public.${table}`, privilege])).ok, false, `${table} ${role} ${privilege}`);
        }
      }
      assert.equal((await one('SELECT coverage FROM account_erasure_private.coverage_registry WHERE relation = $1', [table])).coverage, 'ACCOUNT_CASCADE', table);
    }
    const constraints = (await rows("SELECT conname FROM pg_constraint WHERE conrelid = 'public.post_response_intelligence_effect_claims'::regclass ORDER BY 1")).map((r) => r.conname);
    assert.deepEqual(constraints, ['post_response_intelligence_effect_claims_attempt_check', 'post_response_intelligence_effect_claims_disposition_check',
      'post_response_intelligence_effect_claims_effect_fk', 'post_response_intelligence_effect_claims_key_check', 'post_response_intelligence_effect_claims_pk',
      'post_response_intelligence_effect_claims_recovery_check']);
  });
  await report.section('F0 every 0224 function: owner postgres, empty search_path; the commands service_role only, the internals no role', async () => {
    for (const fn of [...COMMANDS, ...INTERNALS]) {
      const p = await one('SELECT pg_get_userbyid(p.proowner) AS owner, p.prosecdef AS definer, p.proconfig AS config FROM pg_proc p WHERE p.oid = $1::regprocedure', [fn]);
      assert.ok(p, `${fn} exists`);
      assert.equal(p.owner, 'postgres', `${fn} owner`);
      assert.deepEqual(p.config, ['search_path=""'], `${fn} search_path`);
      // The token is a pure IMMUTABLE expression (it reads nothing); everything else acts as its owner.
      if (fn !== 'public.post_response_owner_token_v1(uuid,integer)') assert.equal(p.definer, true, `${fn} SECURITY DEFINER`);
      const can = async (role) => (await one('SELECT has_function_privilege($1, $2, \'EXECUTE\') AS ok', [role, fn])).ok;
      assert.equal(await can('anon'), false, `${fn} anon`);
      assert.equal(await can('authenticated'), false, `${fn} authenticated`);
      assert.equal(await can('service_role'), COMMANDS.includes(fn), `${fn} service_role`);
    }
  });
  await report.section('F0 the five guard triggers exist, are enabled and run the fenced guards', async () => {
    const found = await rows(`SELECT c.relname, t.tgname, t.tgenabled, p.proname FROM pg_trigger t JOIN pg_class c ON c.oid = t.tgrelid JOIN pg_proc p ON p.oid = t.tgfoid
      WHERE t.tgname IN ('post_response_intelligence_effects_fenced_completion', 'memory_subject_attributions_fenced_memory_write',
                         'hypothesis_reading_relationship_proposals_fenced', 'reading_retrieval_key_proposals_fenced',
                         'post_response_intelligence_executions_fenced_settlement') ORDER BY t.tgname`);
    assert.deepEqual(found.map((r) => [r.relname, r.tgenabled, r.proname]), [
      ['hypothesis_reading_relationship_proposals', 'O', 'post_response_fenced_write_guard_v1'],
      ['memory_subject_attributions', 'O', 'post_response_fenced_write_guard_v1'],
      ['post_response_intelligence_effects', 'O', 'post_response_fenced_completion_guard_v1'],
      ['post_response_intelligence_executions', 'O', 'post_response_fenced_execution_guard_v1'],
      ['reading_retrieval_key_proposals', 'O', 'post_response_fenced_write_guard_v1'],
    ]);
  });
  await report.section('F0 forward-only: 0224 rewrites no earlier function or table (no CREATE OR REPLACE, no DROP, no ALTER TABLE of an earlier table)', async () => {
    const code = migration.replace(/--[^\n]*/gu, '');
    assert.doesNotMatch(code, /CREATE\s+OR\s+REPLACE/iu);
    assert.doesNotMatch(code, /\bDROP\s/iu);
    const altered = [...code.matchAll(/ALTER\s+TABLE\s+([a-z_.]+)/giu)].map((m) => m[1]);
    assert.deepEqual([...new Set(altered)].sort(), TABLES.map((t) => `public.${t}`).sort());
  });
}

// ------------------------------------------------------------------ F1-F3, F5, N1-N3 (one rolled-back transaction)
async function verifyBehaviour(report) {
  await q('BEGIN');
  try {
    await report.isolated('F1 a stale attempt cannot claim, complete, finish or write a Memory once a newer delivery joined', async () => {
      const f = await fixture();
      assert.equal(await claim(f.x, 'MEMORY_WRITE', 1), true);
      assert.equal((await claimRow(f.x, 'MEMORY_WRITE')).claim_attempt, 1);
      assert.equal(await claim(f.x, 'INTENT_PROVIDER', 2), false, 'a claim by an attempt that is not the owner');
      assert.equal((await join(f)).attempt_count, 2);
      assert.equal(await claim(f.x, 'INTENT_PROVIDER', 1), false);
      assert.equal(await completeMemory(f.x, 'NO_FRESH_EVIDENCE', null, 1), false);
      assert.equal(await finish(f.x, 'COMPLETED', 'COMPLETED', 'DONE', 1), false);
      assert.equal((await write(f, randomUUID(), 1)).outcome, 'OWNER_FENCED');
      // The current owner cannot complete or write under a claim it does not hold (it must recover it first).
      assert.equal(await completeMemory(f.x, 'NO_FRESH_EVIDENCE', null, 2), false);
      assert.equal((await write(f, randomUUID(), 2)).outcome, 'OWNER_FENCED');
      assert.equal(await memoriesOf(f.user), 0);
      assert.deepEqual([(await effectRow(f.x, 'MEMORY_WRITE')).state, (await one('SELECT state FROM public.post_response_intelligence_executions WHERE id = $1', [f.x])).state], ['CLAIMED', 'RUNNING']);
    });

    await report.isolated('F1 a FENCED execution: P1 a stale v1 finish after a newer delivery joined is refused 55000; the new owner keeps its run', async () => {
      const f = await fixture();
      assert.equal(await isFenced(f.x), true);
      assert.equal((await join(f)).attempt_count, 2);
      assert.equal(await finish(f.x, 'COMPLETED', 'COMPLETED', 'DONE', 1), false, 'the stale fenced finish');
      await rejected(() => finishV1(f.x, 'COMPLETED', 'COMPLETED', 'DONE'), ['55000'], /POST_RESPONSE_EXECUTION_FENCED/u);
      // Old code that joined LAST through 0022's acquire holds the newest attempt, yet has no fenced command: still refused.
      assert.equal((await joinV1(f)).attempt_count, 3);
      await rejected(() => finishV1(f.x, 'COMPLETED', 'COMPLETED', 'DONE'), ['55000'], /POST_RESPONSE_EXECUTION_FENCED/u);
      const e = await executionOf(f.x);
      assert.deepEqual([e.state, e.current_stage, e.terminal_at], ['RUNNING', 'ACQUIRED', null]);
      assert.equal(await claim(f.x, 'MEMORY_WRITE', 3), true, 'the current owner runs on');
      assert.equal(await finish(f.x, 'COMPLETED', 'COMPLETED', 'DONE', 3), true);
    });

    await report.isolated('F1 a FENCED execution: P2 a stale v1 claim + completion and P3 a stale managed v1 command are refused 55000, nothing lands', async () => {
      const f = await fixture();
      assert.equal((await join(f)).attempt_count, 2);
      await rejected(() => claimV1(f.x, 'MEMORY_WRITE'), ['55000'], /POST_RESPONSE_EFFECT_FENCED/u);
      assert.equal(await effectRow(f.x, 'MEMORY_WRITE'), undefined, 'the stale claim left no effect');
      assert.equal(await claim(f.x, 'MEMORY_WRITE', 2), true);
      await rejected(() => svc("SELECT public.complete_post_response_memory_write_effect_v1($1, 'NO_FRESH_EVIDENCE', NULL)", [f.x]), ['55000'], /POST_RESPONSE_EFFECT_FENCED/u);
      await rejected(() => svc('SELECT public.execute_post_response_confidence_batch_v1($1)', [f.x]), ['55000', '42501']);
      assert.equal(await effectRow(f.x, 'CONFIDENCE_BATCH'), undefined, 'the stale managed command left no effect');
      assert.equal((await effectRow(f.x, 'MEMORY_WRITE')).state, 'CLAIMED');
      assert.equal(await completeMemory(f.x, 'NO_FRESH_EVIDENCE', null, 2), true, 'the owner completes through its fenced command');
    });

    await report.isolated('F1 an UNFENCED execution (0022 acquire) keeps the pre-0224 semantics: the v1 claim, completion and finish work', async () => {
      const f = await fixture({ fenced: false });
      assert.equal(await isFenced(f.x), false);
      assert.equal(await claimV1(f.x, 'INTENT_PROVIDER'), true);
      assert.equal((await svcOne("SELECT public.complete_post_response_intent_provider_effect_v1($1, 'INTENT_NOT_AUTHORIZED', NULL) AS ok", [f.x])).ok, true);
      assert.equal((await join(f)).attempt_count, 2);
      assert.equal(await finishV1(f.x, 'COMPLETED', 'COMPLETED', 'DONE'), true, 'exactly as before 0224');
    });

    await report.isolated('F1 rolling deploy: an old-code execution joined by the fenced acquire becomes fenced; the old owner is shut out of every write', async () => {
      const f = await fixture({ fenced: false });
      assert.equal(await claimV1(f.x, 'INTENT_PROVIDER'), true, 'old code at attempt 1');
      assert.equal((await joinV2(f)).attempt_count, 2, 'new code joins');
      assert.equal(await isFenced(f.x), true);
      await rejected(() => svc("SELECT public.complete_post_response_intent_provider_effect_v1($1, 'INTENT_NOT_AUTHORIZED', NULL)", [f.x]), ['55000'], /POST_RESPONSE_EFFECT_FENCED/u);
      await rejected(() => finishV1(f.x, 'COMPLETED', 'COMPLETED', 'DONE'), ['55000'], /POST_RESPONSE_EXECUTION_FENCED/u);
      assert.equal(await reclaim(f.x, 'INTENT_PROVIDER', 2), 'RECLAIMED', 'new code recovers the old claim (from 0)');
      assert.deepEqual(Object.values(await one('SELECT claim_attempt, recovered_from_attempt FROM public.post_response_intelligence_effect_claims WHERE execution_id = $1', [f.x])), [2, 0]);
      assert.equal(await completeIntent(f.x, 2), true);
    });

    await report.isolated('F1 no bypass: a direct 0024 completion, attribution or Reading proposal of a fenced claim is refused 55000 POST_RESPONSE_EFFECT_FENCED', async () => {
      const f = await fixture();
      assert.equal(await claim(f.x, 'MEMORY_WRITE', 1), true);
      await rejected(() => svc("SELECT public.complete_post_response_memory_write_effect_v1($1, 'NO_FRESH_EVIDENCE', NULL)", [f.x]), ['55000'], /POST_RESPONSE_EFFECT_FENCED/u);
      await rejected(() => svc("SELECT * FROM public.background_record_memory_v1($1, $2, 'PERSONAL_FACT', 'synthetic fact one', 0.9, 0.6, NULL)", [f.turn, randomUUID()]), ['55000'], /POST_RESPONSE_EFFECT_FENCED/u);
      assert.equal(await memoriesOf(f.user), 0, 'the refused write left no Memory (atomic with its attribution)');
      assert.equal(await claim(f.x, 'CANDIDATE_PROVIDER', 1), true);
      await rejected(() => q("INSERT INTO public.hypothesis_reading_relationship_proposals (execution_id, user_id, relationships) VALUES ($1, $2, '[]')", [f.x, f.user]), ['55000'], /POST_RESPONSE_EFFECT_FENCED/u);
      await rejected(() => q("INSERT INTO public.reading_retrieval_key_proposals (execution_id, user_id, proposal) VALUES ($1, $2, '[]')", [f.x, f.user]), ['55000'], /POST_RESPONSE_EFFECT_FENCED/u);
      // The owner, through the fenced command, completes.
      assert.equal(await completeMemory(f.x, 'NO_FRESH_EVIDENCE', null, 1), true);
      assert.equal((await one("SELECT current_setting('qandeel.post_response_owner', true) AS v")).v, '', 'the owner setting does not outlive the fenced command');
    });

    await report.isolated('F1 on an unfenced execution a 0022 claim (no claims row) keeps working; a fenced command of the current owner completes it', async () => {
      const f = await fixture({ fenced: false });
      assert.equal(await claimV1(f.x, 'INTENT_PROVIDER'), true);
      assert.equal(await claimRow(f.x, 'INTENT_PROVIDER'), undefined);
      assert.equal((await svcOne("SELECT public.complete_post_response_intent_provider_effect_v1($1, 'INTENT_NOT_AUTHORIZED', NULL) AS ok", [f.x])).ok, true);
      assert.equal(await claim(f.x, 'INTENT_PROVIDER', 1), false, 'a completed effect is never claimed again');
      assert.equal(await finish(f.x, 'COMPLETED', 'COMPLETED', 'DONE', 1), true);
      assert.equal(await finish(f.x, 'COMPLETED', 'COMPLETED', 'DONE', 1), false, 'a settled execution has no owner');
    });

    await report.isolated('F2 the bounded re-claim: RECLAIMED once, the stale owner FENCED, the next interruption RECOVERY_EXHAUSTED, then a durable terminal', async () => {
      const f = await fixture();
      assert.equal(await claim(f.x, 'INTENT_PROVIDER', 1), true);
      assert.equal((await join(f)).attempt_count, 2);
      assert.equal(await reclaim(f.x, 'INTENT_PROVIDER', 2), 'RECLAIMED');
      const taken = await claimRow(f.x, 'INTENT_PROVIDER');
      assert.deepEqual([taken.claim_attempt, taken.recovered_from_attempt, taken.recovery_disposition], [2, 1, 'RECLAIMED']);
      assert.equal(await reclaim(f.x, 'INTENT_PROVIDER', 2), 'RECLAIMED', 'idempotent for its owner');
      assert.equal((await claimRow(f.x, 'INTENT_PROVIDER')).recovered_at.getTime(), taken.recovered_at.getTime());
      assert.equal(await reclaim(f.x, 'INTENT_PROVIDER', 1), 'FENCED');
      assert.equal(await completeIntent(f.x, 1), false, 'the interrupted attempt never completes');
      assert.equal((await join(f)).attempt_count, 3);
      assert.equal(await reclaim(f.x, 'INTENT_PROVIDER', 3), 'RECOVERY_EXHAUSTED');
      assert.equal(await completeIntent(f.x, 3), false);
      const still = await claimRow(f.x, 'INTENT_PROVIDER');
      assert.deepEqual([still.claim_attempt, still.recovered_from_attempt, (await effectRow(f.x, 'INTENT_PROVIDER')).state], [2, 1, 'CLAIMED']);
      assert.equal(await finish(f.x, 'QUARANTINED', 'INDETERMINATE_EFFECT', 'INTENT_PROVIDER_RECOVERY_EXHAUSTED', 3), true);
      const settled = await one('SELECT state, outcome_code, current_stage FROM public.post_response_intelligence_executions WHERE id = $1', [f.x]);
      assert.deepEqual([settled.state, settled.outcome_code, settled.current_stage], ['QUARANTINED', 'INDETERMINATE_EFFECT', 'INTENT_PROVIDER_RECOVERY_EXHAUSTED']);
      assert.equal(await reclaim(f.x, 'INTENT_PROVIDER', 3), 'FENCED', 'a settled execution is never recovered again');
    });

    await report.isolated('F2 the re-claimed owner completes; a pre-0224 claim recovers from 0; MEMORY_WRITE and a managed key refused 22023; NOT_CLAIMED', async () => {
      const f = await fixture({ fenced: false });
      assert.equal(await claim(f.x, 'INTENT_PROVIDER', 1), true);
      assert.equal(await claimV1(f.x, 'ASSOCIATION_PROVIDER'), true, 'a claim made before 0224 (no claims row)');
      assert.equal((await joinV2(f)).attempt_count, 2);
      assert.equal(await reclaim(f.x, 'INTENT_PROVIDER', 2), 'RECLAIMED');
      assert.equal(await completeIntent(f.x, 2), true);
      assert.equal(await reclaim(f.x, 'INTENT_PROVIDER', 2), 'NOT_CLAIMED', 'a completed effect');
      assert.equal(await reclaim(f.x, 'HYPOTHESIS_PERSISTENCE', 2), 'NOT_CLAIMED', 'an effect never claimed');
      assert.equal(await reclaim(f.x, 'ASSOCIATION_PROVIDER', 2), 'RECLAIMED');
      const legacy = await claimRow(f.x, 'ASSOCIATION_PROVIDER');
      assert.deepEqual([legacy.claim_attempt, legacy.recovered_from_attempt], [2, 0]);
      for (const key of ['MEMORY_WRITE', 'HYPOTHESIS_UPDATE_BATCH', 'NOT_AN_EFFECT', null]) {
        await rejected(() => svc('SELECT public.reclaim_post_response_intelligence_effect_v1($1, $2, 2)', [f.x, key]), ['22023'], /EFFECT_NOT_RECLAIMABLE/u);
      }
    });

    await report.isolated('F2 a CANDIDATE re-claim removes the interrupted plan\'s Reading proposals; the stale owner cannot propose again', async () => {
      const f = await fixture();
      assert.equal(await claim(f.x, 'CANDIDATE_PROVIDER', 1), true);
      await q("SELECT set_config('qandeel.post_response_owner', $1, true)", [`${f.x}:1`]);
      await q("INSERT INTO public.hypothesis_reading_relationship_proposals (execution_id, user_id, relationships) VALUES ($1, $2, '[]')", [f.x, f.user]);
      await q("INSERT INTO public.reading_retrieval_key_proposals (execution_id, user_id, proposal) VALUES ($1, $2, '[]')", [f.x, f.user]);
      await q("SELECT set_config('qandeel.post_response_owner', '', true)");
      assert.equal((await join(f)).attempt_count, 2);
      assert.equal(await reclaim(f.x, 'CANDIDATE_PROVIDER', 2), 'RECLAIMED');
      const left = await one(`SELECT (SELECT count(*) FROM public.hypothesis_reading_relationship_proposals WHERE execution_id = $1)::int AS r,
                                     (SELECT count(*) FROM public.reading_retrieval_key_proposals WHERE execution_id = $1)::int AS k`, [f.x]);
      assert.deepEqual([left.r, left.k], [0, 0]);
      assert.equal((await svcOne("SELECT public.propose_post_response_reading_relationships_v2($1, '[]', 1) AS ok", [f.x])).ok, false);
      await q("SELECT set_config('qandeel.post_response_owner', $1, true)", [`${f.x}:1`]);
      await rejected(() => q("INSERT INTO public.reading_retrieval_key_proposals (execution_id, user_id, proposal) VALUES ($1, $2, '[]')", [f.x, f.user]), ['55000'], /POST_RESPONSE_EFFECT_FENCED/u);
      await q("SELECT set_config('qandeel.post_response_owner', '', true)");
    });

    await report.isolated('F3 NOT_COMMITTED: re-claimed once, the writer re-runs (the stale writer OWNER_FENCED), a second uncommitted interruption RECOVERY_EXHAUSTED', async () => {
      const f = await fixture();
      assert.equal(await claim(f.x, 'MEMORY_WRITE', 1), true);
      assert.equal((await join(f)).attempt_count, 2);
      const r = await recover(f.x, 2);
      assert.deepEqual([r.outcome, r.result_reference, r.disposition], ['RECLAIMED', null, 'NOT_COMMITTED']);
      const row = await claimRow(f.x, 'MEMORY_WRITE');
      assert.deepEqual([row.claim_attempt, row.recovered_from_attempt, row.recovery_disposition], [2, 1, 'NOT_COMMITTED']);
      assert.equal((await recover(f.x, 2)).outcome, 'RECLAIMED', 'idempotent for its owner');
      assert.equal((await recover(f.x, 1)).outcome, 'FENCED');
      assert.equal((await write(f, randomUUID(), 1)).outcome, 'OWNER_FENCED');
      assert.equal((await join(f)).attempt_count, 3);
      const again = await recover(f.x, 3);
      assert.deepEqual([again.outcome, again.disposition], ['RECOVERY_EXHAUSTED', 'NOT_COMMITTED']);
      assert.equal((await write(f, randomUUID(), 3)).outcome, 'OWNER_FENCED');
      assert.equal(await memoriesOf(f.user), 0);
    });

    await report.isolated('F3 NOT_COMMITTED then the re-run commits once and completes FRESH_EVIDENCE_CREATED', async () => {
      const f = await fixture();
      assert.equal(await claim(f.x, 'MEMORY_WRITE', 1), true);
      assert.equal((await join(f)).attempt_count, 2);
      assert.equal((await recover(f.x, 2)).outcome, 'RECLAIMED');
      const m = randomUUID();
      assert.deepEqual(Object.values(await write(f, m, 2)), ['CREATED', m]);
      assert.equal(await completeMemory(f.x, 'FRESH_EVIDENCE_CREATED', `memory:${m}`, 2), true);
      assert.equal(await memoriesOf(f.user), 1);
    });

    await report.isolated('F3 committed then interrupted: completed from CURRENT, never re-run, exactly one Memory', async () => {
      const f = await committedThenInterrupted();
      await expectRecovered(f, 2, 'CURRENT');
      const row = await claimRow(f.x, 'MEMORY_WRITE');
      assert.deepEqual([row.claim_attempt, row.recovered_from_attempt, row.recovery_disposition], [2, 1, 'CURRENT']);
      assert.equal((await recover(f.x, 2)).outcome, 'NOT_CLAIMED', 'a completed effect is not recovered twice');
    });

    await report.isolated('F3 committed during the recovery attempt and interrupted again: completed from CURRENT at the third attempt (nothing re-runs)', async () => {
      const f = await fixture();
      assert.equal(await claim(f.x, 'MEMORY_WRITE', 1), true);
      assert.equal((await join(f)).attempt_count, 2);
      assert.equal((await recover(f.x, 2)).outcome, 'RECLAIMED');
      f.memory = randomUUID();
      assert.equal((await write(f, f.memory, 2)).outcome, 'CREATED');
      assert.equal((await join(f)).attempt_count, 3);
      await expectRecovered(f, 3, 'CURRENT');
      const row = await claimRow(f.x, 'MEMORY_WRITE');
      assert.deepEqual([row.claim_attempt, row.recovered_from_attempt], [3, 1], 'the originally interrupted attempt is kept');
    });

    await report.isolated('F3 an attempt reconciling its OWN committed write completes from CURRENT and records no recovery', async () => {
      const f = await fixture();
      assert.equal(await claim(f.x, 'MEMORY_WRITE', 1), true);
      f.memory = randomUUID();
      assert.equal((await write(f, f.memory, 1)).outcome, 'CREATED');
      await expectRecovered(f, 1, 'CURRENT');
      const row = await claimRow(f.x, 'MEMORY_WRITE');
      assert.deepEqual([row.claim_attempt, row.recovered_from_attempt, row.recovery_disposition], [1, null, null]);
    });

    // What lands between the committed write and the recovery -> the canonical standing personal_evidence_standing_v1 gives.
    const expected = { FORGOTTEN: 'WITHDRAWN', WITHDRAWN: 'WITHDRAWN', SUPERSEDED: 'CORRECTED', CORRECTED: 'CORRECTED', ENDED: 'CURRENT', EXPIRED: 'LAPSED' };
    const landed = {
      FORGOTTEN: (f) => q("UPDATE public.memories SET status = 'DELETED' WHERE id = $1", [f.memory]),
      WITHDRAWN: (f) => q("UPDATE public.memories SET status = 'DISABLED' WHERE id = $1", [f.memory]),
      SUPERSEDED: (f) => q("UPDATE public.memories SET status = 'SUPERSEDED' WHERE id = $1", [f.memory]),
      CORRECTED: async (f) => {
        const correction = randomUUID();
        await q(`INSERT INTO public.memories (id, user_id, type, content, source, confidence, importance, status, supersedes_memory_id)
                 VALUES ($1, $2, 'PERSONAL_FACT', 'synthetic fact one, corrected', 'USER_STATED', 0.9, 0.6, 'ACTIVE', $3)`, [correction, f.user, f.memory]);
        await q("UPDATE public.memories SET status = 'SUPERSEDED' WHERE id = $1", [f.memory]);
        await q("INSERT INTO public.memory_equivalence_dispositions (memory_id, user_id, command_id, primary_memory_id, disposition) VALUES ($1, $2, gen_random_uuid(), $3, 'CORRECTED')",
          [f.memory, f.user, correction]);
        f.extraMemories = 1;
      },
      ENDED: (f) => q(`INSERT INTO public.memory_retrieval_profiles (memory_id, user_id, semantic_indexed, temporal, key_version, ended_at, ended_execution_id)
                       VALUES ($1, $2, false, 'PAST', 1, clock_timestamp(), $3)
                       ON CONFLICT (memory_id) DO UPDATE SET temporal = 'PAST', ended_at = EXCLUDED.ended_at, ended_execution_id = EXCLUDED.ended_execution_id`, [f.memory, f.user, f.x]),
      EXPIRED: (f) => q("UPDATE public.memories SET status = 'EXPIRED' WHERE id = $1", [f.memory]),
    };
    for (const [event, land] of Object.entries(landed)) {
      const disposition = expected[event];
      // R2-PO1: an ENDED Memory keeps the standing CURRENT (the one engine is unchanged) but the recovery records ENDED.
      const recorded = event === 'ENDED' ? 'ENDED' : disposition;
      const fresh = recorded === 'CURRENT';
      await report.isolated(`F3 committed, then ${event} lands before the recovery: the canonical standing is ${disposition}, recorded ${recorded}, NO_FRESH_EVIDENCE, never resurrected`, async () => {
        const f = await committedThenInterrupted();
        await land(f);
        const canonical = await standing(f);
        assert.equal(canonical, disposition, 'the canonical engine, asked directly');
        const r = await recover(f.x, 2);
        assert.deepEqual([r.outcome, r.result_reference, r.disposition], ['COMPLETED', fresh ? `memory:${f.memory}` : null, recorded]);
        const effect = await effectRow(f.x, 'MEMORY_WRITE');
        assert.deepEqual([effect.result_code, effect.result_reference], fresh ? ['FRESH_EVIDENCE_CREATED', `memory:${f.memory}`] : ['NO_FRESH_EVIDENCE', null]);
        assert.equal(await memoriesOf(f.user), 1 + (f.extraMemories ?? 0), 'nothing was written by the recovery');
        assert.equal((await claimRow(f.x, 'MEMORY_WRITE')).recovery_disposition, recorded);
      });
    }

    await report.isolated('F5 the account erasure removes the claims, fenced-execution and re-drive rows with the account\'s executions', async () => {
      const f = await exhaustedIntent();
      assert.equal(await redrive(f.x), 'REDRIVEN');
      const counts = async () => Promise.all(TABLES.map(async (t) => (await one(`SELECT count(*)::int AS n FROM public.${t} WHERE execution_id = $1`, [f.x])).n));
      assert.deepEqual(await counts(), [1, 1, 1]);
      await erase(f.user);
      assert.deepEqual(await counts(), [0, 0, 0]);
    });

    // ---------------------------------------------------------------- F6 the re-drive (review F3)
    await report.isolated('F6 REDRIVEN records an audited request and re-arms the event, nothing else; the redelivery\'s fenced acquire honours it as a new attempt, which recovers once and completes', async () => {
      const f = await exhaustedIntent();
      const command = randomUUID();
      assert.equal(await redrive(f.x, command), 'REDRIVEN');
      // R2-M1: the command changes no execution state - terminal until a delivery reaches it.
      const e = await executionOf(f.x);
      assert.deepEqual([e.state, e.outcome_code, e.current_stage, e.attempt_count], ['QUARANTINED', 'INDETERMINATE_EFFECT', 'INTENT_PROVIDER_RECOVERY_EXHAUSTED', 3]);
      assert.deepEqual(Object.values(await redriveRow(command)), [f.x, 'INTENT_PROVIDER', 3, 1, false, null]);
      assert.equal((await claimRow(f.x, 'INTENT_PROVIDER')).recovered_from_attempt, 1, 'the used recovery is cleared only when the request is honoured');
      const o = await outboxOf(f);
      assert.deepEqual([o.status, o.published_at, o.transport_message_id, o.due], ['RETRY', null, null, true]);
      assert.equal(await redrive(f.x, command), 'ALREADY_REDRIVEN', 'idempotent by command id');
      assert.equal(await redrive(f.x), 'REDRIVE_PENDING', 'one pending request per execution');
      assert.equal((await one('SELECT count(*)::int AS n FROM public.post_response_intelligence_recovery_redrives WHERE execution_id = $1', [f.x])).n, 1);
      // The redelivery: the fenced acquire honours the request and joins as a NEW attempt (the epoch is bumped, R2-N3).
      const joined = await join(f);
      assert.deepEqual([joined.state, joined.current_stage, joined.attempt_count], ['RUNNING', 'RECOVERY_REDRIVEN', 4]);
      assert.deepEqual(Object.values(await redriveRow(command)), [f.x, 'INTENT_PROVIDER', 3, 1, true, 4]);
      const c = await claimRow(f.x, 'INTENT_PROVIDER');
      assert.deepEqual([c.claim_attempt, c.recovered_from_attempt, c.recovery_disposition, c.recovered_at], [2, null, null, null]);
      // R2-N3: the attempt that ended the execution cannot act in the reopened window.
      assert.equal(await reclaim(f.x, 'INTENT_PROVIDER', 3), 'FENCED');
      assert.equal(await finish(f.x, 'COMPLETED', 'COMPLETED', 'DONE', 3), false);
      assert.equal(await redrive(f.x), 'NOT_EXHAUSTED', 'a running execution is not re-driven again');
      assert.equal(await reclaim(f.x, 'INTENT_PROVIDER', 4), 'RECLAIMED');
      assert.deepEqual(Object.values(await one('SELECT claim_attempt, recovered_from_attempt FROM public.post_response_intelligence_effect_claims WHERE execution_id = $1', [f.x])), [4, 2]);
      assert.equal(await completeIntent(f.x, 4), true);
      assert.equal(await finish(f.x, 'COMPLETED', 'COMPLETED', 'DONE', 4), true);
    });

    await report.isolated('F6 a re-drive command id names one execution (22023); NOT_EXHAUSTED for a completed or otherwise quarantined execution and an unknown id', async () => {
      const f = await exhaustedIntent();
      const command = randomUUID();
      assert.equal(await redrive(f.x, command), 'REDRIVEN');
      const g = await fixture();
      await rejected(() => redrive(g.x, command), ['22023'], /RECOVERY_REDRIVE_COMMAND_REUSED/u);
      assert.equal(await finish(g.x, 'QUARANTINED', 'INDETERMINATE_EFFECT', 'INTENT_PROVIDER', 1), true);
      assert.equal(await redrive(g.x), 'NOT_EXHAUSTED', 'a typed quarantine at the effect stage is not an exhausted recovery');
      const h = await fixture();
      assert.equal(await finish(h.x, 'COMPLETED', 'COMPLETED', 'DONE', 1), true);
      assert.equal(await redrive(h.x), 'NOT_EXHAUSTED');
      assert.equal(await redrive(randomUUID()), 'NOT_EXHAUSTED');
      await rejected(() => svc('SELECT public.redrive_post_response_recovery_v1($1, NULL)', [h.x]), ['22023'], /INVALID_RECOVERY_REDRIVE/u);
    });

    await report.isolated('F6 DELIVERY_CEILING at attempt 4; EVENT_NOT_REDELIVERABLE for a quarantined event; neither changes anything', async () => {
      const f = await exhaustedIntent({ at: 4 });
      assert.equal(await redrive(f.x), 'DELIVERY_CEILING');
      assert.equal((await executionOf(f.x)).state, 'QUARANTINED');
      const g = await exhaustedIntent();
      await q("UPDATE public.runtime_event_outbox SET status = 'QUARANTINED', published_at = NULL, transport_message_id = NULL, last_error_code = 'MAX_ATTEMPTS_EXCEEDED' WHERE event_id = $1", [g.event]);
      assert.equal(await redrive(g.x), 'EVENT_NOT_REDELIVERABLE');
      assert.equal((await executionOf(g.x)).state, 'QUARANTINED');
      assert.notEqual((await claimRow(g.x, 'INTENT_PROVIDER')).recovered_from_attempt, null, 'the used recovery stays recorded');
      assert.equal((await one('SELECT count(*)::int AS n FROM public.post_response_intelligence_recovery_redrives WHERE execution_id IN ($1, $2)', [f.x, g.x])).n, 0);
    });

    const undeliverableRedrive = async () => {
      const f = await exhaustedIntent();
      // The original publication used the publisher's last attempt, so the re-armed event can never be delivered.
      await q('UPDATE public.runtime_event_outbox SET attempt_count = 5 WHERE event_id = $1', [f.event]);
      const command = randomUUID();
      assert.equal(await redrive(f.x, command), 'REDRIVEN');
      const t = await laterTurn(f);
      assert.equal(await predecessorOf(f, t), null, 'a later turn is not held behind the re-armed, undelivered execution');
      await publisherQuarantines(f);
      assert.equal((await executionOf(f.x)).state, 'QUARANTINED');
      assert.equal(await predecessorOf(f, t), null, 'a later turn is never held behind an execution no delivery can reach');
      return { f, t, command };
    };
    await report.isolated('F6 liveness (R2-M1): an undeliverable re-drive leaves the execution QUARANTINED, the request visibly un-honoured, and the person\'s later turn ready', async () => {
      const { f, command } = await undeliverableRedrive();
      assert.deepEqual(Object.values(await redriveRow(command)).slice(4), [false, null]);
      assert.equal(await redrive(f.x), 'EVENT_NOT_REDELIVERABLE');
      // The same rule, positively: a RUNNING earlier execution DOES hold the later turn (0220, unchanged).
      const g = await fixture();
      const u = await laterTurn(g);
      assert.equal(await predecessorOf(g, u), g.turn);
    });

    await report.isolated('F6 a MEMORY_WRITE exhaustion is re-driven through the A2 recovery: NOT_COMMITTED re-claimed once, the writer runs, FRESH evidence', async () => {
      const f = await fixture();
      assert.equal(await claim(f.x, 'MEMORY_WRITE', 1), true);
      assert.equal((await join(f)).attempt_count, 2);
      assert.equal((await recover(f.x, 2)).outcome, 'RECLAIMED');
      assert.equal((await join(f)).attempt_count, 3);
      assert.equal((await recover(f.x, 3)).outcome, 'RECOVERY_EXHAUSTED');
      assert.equal(await finish(f.x, 'QUARANTINED', 'INDETERMINATE_EFFECT', 'MEMORY_WRITE_RECOVERY_EXHAUSTED', 3), true);
      await published(f);
      assert.equal(await redrive(f.x), 'REDRIVEN');
      assert.equal((await join(f)).attempt_count, 4);
      const r = await recover(f.x, 4);
      assert.deepEqual([r.outcome, r.disposition], ['RECLAIMED', 'NOT_COMMITTED']);
      const m = randomUUID();
      assert.deepEqual(Object.values(await write(f, m, 4)), ['CREATED', m]);
      assert.equal(await completeMemory(f.x, 'FRESH_EVIDENCE_CREATED', `memory:${m}`, 4), true);
      assert.equal(await memoriesOf(f.user), 1);
    });

    // ---------------------------------------------------------------- negative controls (weakened inside the savepoint)
    const definition = async (fn) => (await one('SELECT pg_get_functiondef($1::regprocedure) AS d', [fn])).d;
    const install = (text) => q(text);
    // A probe counts only the canonical ASSERTION failing: any other error (a fixture defect) is not a rejection, so a probe
    // can never pass for the wrong reason.
    const assertionOnly = (body) => async () => {
      try { await body(); } catch (error) { if (error instanceof assert.AssertionError) throw error; console.log(`0224 probe fixture error (not a rejection): ${error.message}`); }
    };

    await report.probe('N1 negative control: the fence without its attempt comparison lets the stale owner complete', {
      pristine: await definition(FENCE),
      mutate: (text) => text.replace(' OR v_attempt IS DISTINCT FROM p_attempt', ''),
      apply: install,
      reject: assertionOnly(async () => {
        // An UNFENCED execution: on a fenced one the execution-level guard refuses the stale completion as well (defence in
        // depth), which would hide what this probe isolates - the fence check's own attempt comparison.
        const f = await fixture({ fenced: false });
        assert.equal(await claim(f.x, 'MEMORY_WRITE', 1), true);
        assert.equal((await join(f)).attempt_count, 2);
        assert.equal(await completeMemory(f.x, 'NO_FRESH_EVIDENCE', null, 1), false, 'the stale owner completed');
      }),
    });

    await report.probe('N2 negative control: the re-claim without its recovery bound re-claims a second time', {
      pristine: await definition(RECLAIM),
      mutate: (text) => text.replace("  IF FOUND AND v_claim.recovered_from_attempt IS NOT NULL THEN RETURN 'RECOVERY_EXHAUSTED'; END IF;\n", ''),
      apply: install,
      reject: assertionOnly(async () => {
        const f = await fixture();
        assert.equal(await claim(f.x, 'INTENT_PROVIDER', 1), true);
        await join(f);
        assert.equal(await reclaim(f.x, 'INTENT_PROVIDER', 2), 'RECLAIMED');
        await join(f);
        assert.equal(await reclaim(f.x, 'INTENT_PROVIDER', 3), 'RECOVERY_EXHAUSTED', 'a second recovery was granted');
      }),
    });

    const BLIND = (text) => text.replace('  IF v_memory IS NULL THEN\n    IF v_found', '  v_memory := NULL;\n  IF v_memory IS NULL THEN\n    IF v_found');
    await report.probe('N3 negative control: a MEMORY_WRITE recovery that ignores the committed attribution (blind replay)', {
      pristine: await definition(RECOVER),
      mutate: BLIND,
      apply: install,
      reject: assertionOnly(async () => {
        const f = await committedThenInterrupted();
        await landed.FORGOTTEN(f);
        const r = await recover(f.x, 2);
        assert.deepEqual([r.outcome, r.disposition], ['COMPLETED', 'WITHDRAWN'], 'the committed write was replayed');
      }),
    });

    await report.probe('N4 negative control: without the execution guard the stale v1 finish of P1 settles the new owner\'s execution', {
      pristine: await definition(EXECUTION_GUARD),
      mutate: (text) => text.replace("RAISE EXCEPTION 'POST_RESPONSE_EXECUTION_FENCED'", "RETURN NEW; RAISE EXCEPTION 'POST_RESPONSE_EXECUTION_FENCED'"),
      apply: install,
      reject: assertionOnly(async () => {
        const f = await fixture();
        assert.equal((await join(f)).attempt_count, 2);
        await rejected(() => finishV1(f.x, 'COMPLETED', 'COMPLETED', 'DONE'), ['55000'], /POST_RESPONSE_EXECUTION_FENCED/u);
      }),
    });

    await report.probe('N5 negative control: without the fenced-execution branch of the owner check the stale v1 claim + completion of P2 land', {
      pristine: await definition(TOKEN_OK),
      mutate: (text) => text.replace('IF EXISTS (SELECT 1 FROM public.post_response_intelligence_fenced_executions f WHERE f.execution_id = p_execution_id) THEN',
        'IF false THEN'),
      apply: install,
      reject: assertionOnly(async () => {
        const f = await fixture();
        assert.equal((await join(f)).attempt_count, 2);
        await rejected(() => claimV1(f.x, 'MEMORY_WRITE'), ['55000'], /POST_RESPONSE_EFFECT_FENCED/u);
      }),
    });

    await report.probe('N6 negative control: a recovery that does not ask the canonical standing engine hands a corrected Memory out as fresh', {
      pristine: await definition(RECOVER),
      mutate: (text) => text.replace("public.personal_evidence_standing_v1(v_user, 'memory:' || v_memory::text, CURRENT_TIMESTAMP)", "'CURRENT'"),
      apply: install,
      reject: assertionOnly(async () => {
        const f = await committedThenInterrupted();
        await landed.CORRECTED(f);
        const r = await recover(f.x, 2);
        assert.deepEqual([r.outcome, r.result_reference, r.disposition], ['COMPLETED', null, await standing(f)], 'the corrected Memory was handed out');
      }),
    });

    await report.probe('N7 negative control: a re-drive without its delivery ceiling reopens an execution whose next delivery cannot recover', {
      pristine: await definition(REDRIVE),
      mutate: (text) => text.replace("IF e.attempt_count + 1 >= 5 THEN RETURN 'DELIVERY_CEILING'; END IF;", ''),
      apply: install,
      reject: assertionOnly(async () => {
        const f = await exhaustedIntent({ at: 4 });
        assert.equal(await redrive(f.x), 'DELIVERY_CEILING', 'the execution was reopened at the ceiling');
      }),
    });

    await report.probe('N8 negative control: a re-drive that reopens the execution itself holds the person\'s later turn behind an undeliverable event', {
      pristine: await definition(REDRIVE),
      mutate: (text) => text.replace("  -- The execution stays terminal until the re-armed delivery's fenced acquire honours the request (review R2-M1).",
        "  PERFORM public.post_response_owner_enter_v1(p_execution_id, e.attempt_count);\n  UPDATE public.post_response_intelligence_executions x SET state = 'RUNNING', outcome_code = NULL, current_stage = 'RECOVERY_REDRIVEN', terminal_at = NULL WHERE x.id = p_execution_id;\n  PERFORM public.post_response_owner_leave_v1();"),
      apply: install,
      reject: assertionOnly(async () => { await undeliverableRedrive(); }),
    });

    await report.probe('N9 negative control: a recovery without the ENDED rule hands an ended Memory out as fresh Evidence', {
      pristine: await definition(RECOVER),
      mutate: (text) => text.replace('p.ended_at IS NOT NULL', 'false'),
      apply: install,
      reject: assertionOnly(async () => {
        const f = await committedThenInterrupted();
        await landed.ENDED(f);
        const r = await recover(f.x, 2);
        assert.deepEqual([r.outcome, r.result_reference, r.disposition], ['COMPLETED', null, 'ENDED'], 'the ended Memory was handed out');
      }),
    });

    await report.isolated('N3-hazard what a blind replay does: 0152 answers ALREADY_RECORDED (no duplicate row) and a FORGOTTEN Memory is handed out as fresh Evidence', async () => {
      const pristine = await definition(RECOVER);
      const weakened = BLIND(pristine);
      assert.notEqual(weakened, pristine);
      await install(weakened);
      const f = await committedThenInterrupted();
      await landed.FORGOTTEN(f);
      const r = await recover(f.x, 2);
      assert.deepEqual([r.outcome, r.disposition], ['RECLAIMED', 'NOT_COMMITTED']);
      const replay = await write(f, randomUUID(), 2);
      assert.deepEqual([replay.outcome, replay.memory_id], ['ALREADY_RECORDED', f.memory]);
      // The pre-C-16 dispatcher turned a written id into fresh Evidence: the forgotten Memory is resurrected for Association.
      assert.equal(await completeMemory(f.x, 'FRESH_EVIDENCE_CREATED', `memory:${f.memory}`, 2), true);
      assert.equal((await one('SELECT status FROM public.memories WHERE id = $1', [f.memory])).status, 'DELETED');
      assert.equal((await effectRow(f.x, 'MEMORY_WRITE')).result_code, 'FRESH_EVIDENCE_CREATED');
      assert.equal(await memoriesOf(f.user), 1, 'no duplicate row: 0152 replays the attribution');
    });
  } finally {
    await q('ROLLBACK').catch(() => undefined);
    await owner().catch(() => undefined);
  }
}

// ------------------------------------------------------------------ F4 concurrency (two committed connections)
async function verifyConcurrency(report) {
  await report.section('F4 a take-over and a stale completion serialize on the execution row: the stale completion that waited answers false', async () => {
    const second = new pg.Client({ connectionString: URL_ });
    await second.connect();
    let f = null;
    try {
      await q('BEGIN');
      f = await fixture();
      assert.equal(await claim(f.x, 'MEMORY_WRITE', 1), true);
      await q('COMMIT');
      // The newer delivery joins and holds the execution row lock.
      await q('BEGIN');
      assert.equal((await join(f)).attempt_count, 2);
      await second.query("SET lock_timeout = '10s'");
      await second.query('SET ROLE service_role');
      let settled = false;
      const stale = second.query("SELECT public.complete_post_response_memory_write_effect_v2($1, 'NO_FRESH_EVIDENCE', NULL, 1) AS ok", [f.x])
        .then((r) => { settled = true; return r.rows[0].ok; });
      await new Promise((resolve) => { setTimeout(resolve, 400); });
      assert.equal(settled, false, 'the stale completion waits on the execution row lock');
      await q('COMMIT');
      assert.equal(await stale, false, 'after the take-over committed, the stale completion is fenced');
      await owner();
      assert.equal((await effectRow(f.x, 'MEMORY_WRITE')).state, 'CLAIMED');
      // The reverse order: a stale finish that holds the lock first settles the execution; the late joiner is not counted.
      await q('BEGIN');
      assert.equal((await svcOne('SELECT public.reclaim_post_response_intelligence_effect_v1($1, $2, 2) AS r', [f.x, 'INTENT_PROVIDER'])).r, 'NOT_CLAIMED');
      assert.equal((await svcOne("SELECT public.finish_post_response_intelligence_execution_v2($1, 'QUARANTINED', 'INDETERMINATE_EFFECT', 'MEMORY_WRITE_RECOVERY_EXHAUSTED', 2) AS ok", [f.x])).ok, true);
      let joined = false;
      const late = second.query('SELECT * FROM public.acquire_post_response_intelligence_execution_v1($1, $2, $3, $4, $5, $6, $7, $8)',
        [randomUUID(), f.event, f.user, f.session, f.turn, '2.0', 'FAST', 'ALLOW']).then((r) => { joined = true; return r.rows[0]; });
      await new Promise((resolve) => { setTimeout(resolve, 400); });
      assert.equal(joined, false, 'the late joiner waits on the same lock');
      await q('COMMIT');
      const seen = await late;
      assert.deepEqual([seen.state, seen.attempt_count], ['QUARANTINED', 2], 'a settled execution is not taken over');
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

runVerifier('0224', async (setStage) => {
  await client.connect();
  await q("SET lock_timeout = '10s'");
  await q("SET statement_timeout = '600s'");
  const report = createScenarioReport('0224', { query: q, restore: () => owner() });
  setStage('catalogue');
  await verifyCatalogue(report);
  setStage('behaviour');
  await verifyBehaviour(report);
  setStage('concurrency');
  await verifyConcurrency(report);
  report.print();
  report.assertAllPassed();
}, () => client.end().catch(() => undefined));
