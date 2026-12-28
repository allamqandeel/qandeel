// CROSS-TOPIC-KNOWLEDGE-LINKS-01, TASK 6 Final Product Outcome Correction, stream B (QAN-BL-INTEL-14): verification of
// migration 0231 on a real PostgreSQL (the whole chain applied). Synthetic data only: no provider is called and no text of
// any real conversation exists in this file. Every behaviour scenario runs inside one transaction that is rolled back.
//
//   C0  catalogue: the settlement keeps its signature, owner, definer, empty search_path, VOLATILE and the server channel
//       only; 0191's policy is unchanged (3, 2 s, 300 s, 2000 per day, 2, 120 s); the recovery wake's partial index is
//       its predicate; the four analysis families of the refund are the establishment's four bindings (source pin)
//   (Since 0231 an item's FIRST attempt is not counted in the daily budget; U1 - U5, B1 and R1 therefore begin with that
//   first attempt - an unpaid failure that began nothing - so that the probe they measure is a counted retry.)
//   U1  an unpaid probe (PROVIDER_UNREACHABLE / DEFERRED / TRANSPORT) whose claim began no analysis provider attempt gives
//       its attempt back - the attempt count, the backoff and the parked state are 0225's
//   U2  an analysis-family ledger row started since the claim (PENDING, FAILED usage unknown, SUCCEEDED) keeps the attempt
//       counted; a row started BEFORE the claim, or of a family outside the analysis (the reply), does not
//   U3  a paid class (PROVIDER_TIMEOUT / PROVIDER_REJECTED / PROVIDER_INVALID_OUTPUT) is never given back, row or not
//   U4  a row CANCELLED_BEFORE_PROVIDER alone (the request never left) is given back
//   U5  a settlement by a token that no longer holds the session lease (NOT_HOLDER) gives nothing back; RELEASE refunds
//       once, as before (no double refund)
//   B1  THE DAILY CEILING: at 2,000 counted attempts the claim parks the head DURABLY (PARKED, DAILY_BUDGET_EXHAUSTED,
//       next attempt the next UTC midnight, attempt count unchanged, nothing deleted), the recovery wake does not touch it,
//       and the same item is claimed again as soon as the budget allows - a deferral, never a drop
//   F1  THE FIRST ATTEMPT IS NOT RATIONED: a heavy caller (2,001 items in one UTC day) has every item's first attempt
//       claimed that day while a retry storm of the same person is capped at 2,000 and parks DAILY_BUDGET_EXHAUSTED (a
//       deferral, never a drop); the daily count stays at 2,000 throughout, and a first attempt's RELEASE or unpaid
//       settlement gives nothing back (only a counted attempt is returned)
//   N1  NEGATIVE CONTROL: 0225's settlement re-installed (in the rolled-back transaction) gives nothing back (U1 fails)
//   N2  NEGATIVE CONTROL: a ledger-blind refund (the ledger condition removed) gives back an attempt that began a paid
//       request (U2 fails)
//   N4  NEGATIVE CONTROL: a claim that counts first attempts again (the first-attempt condition removed) parks the heavy
//       caller's first attempts DAILY_BUDGET_EXHAUSTED (F1 fails)
//   N5  NEGATIVE CONTROL: a settlement that gives back an uncounted first attempt (both "counted only" conditions removed)
//       takes a retry's count away (F1's last part fails)
//   THE CLAIM RACE (two committed connections; the person is erased afterwards):
//   R1  a claim that waited on the session lease while another connection claimed AND settled the same item (its lease
//       dropped) answers WAITING: the item stays in its retry wait, its attempt count and the daily budget unchanged, the
//       lease free - the locked item decides, not the head read before the lease
//   N3  NEGATIVE CONTROL: 0221's claim re-installed (committed for the two connections, restored byte-identically after)
//       claims the same not-yet-due item a second time (R1 fails)
import './before-one-path.mjs'; // 0304 (declared): a person as they stood before the one path began with the agreement
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import process from 'node:process';
import pg from 'pg';
import { createPersonalReplayRuntime, runVerifier } from './replay-personal-verifier-support.mjs';
import { createScenarioReport } from './verifier-scenarios.mjs';

const rt = createPersonalReplayRuntime(process.env.DATABASE_URL);
const { q, rows, asRole } = rt;
const owner = () => asRole('postgres');

const SETTLE = 'public.server_settle_call_analysis_item_v1(uuid,uuid,integer,text,uuid,text,text)';
const WAKE = 'public.server_wake_recovered_call_analysis_v1(integer)';
const migration = (name) => readFileSync(new URL(`./migrations/${name}`, import.meta.url), 'utf8').replace(/\r\n/gu, '\n');
const source = (path) => readFileSync(new URL(`../apps/api/src/${path}`, import.meta.url), 'utf8');
/** The text of every non-spec TypeScript source under a directory. */
function listSources(dir) {
  return readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((d) => d.isFile() && d.name.endsWith('.ts') && !d.name.endsWith('.spec.ts'))
    .map((d) => readFileSync(join(d.parentPath ?? d.path, d.name), 'utf8'));
}
const M0225 = migration('0225_cross_topic_knowledge_links_01_parked_unpaid_backoff_v1.sql');
const M0231 = migration('0231_cross_topic_knowledge_links_01_unpaid_probe_attempt_refund_v1.sql');
function statement(text, head, end) {
  const start = text.indexOf(head);
  assert.ok(start >= 0 && text.indexOf(head, start + 1) < 0, `exactly one ${head.slice(0, 80)}`);
  const stop = text.indexOf(end, start);
  assert.ok(stop > start, `the end of ${head.slice(0, 80)}`);
  return text.slice(start, stop + end.length);
}
const STMT_0225_SETTLE = statement(M0225, 'CREATE OR REPLACE FUNCTION public.server_settle_call_analysis_item_v1(', 'END$$;');
const M0221 = migration('0221_cross_topic_knowledge_links_01_durable_semantic_recovery_v1.sql');
const STMT_0221_CLAIM = statement(M0221, 'CREATE FUNCTION public.server_claim_call_analysis_item_v1(', 'END$$;').replace(/^CREATE FUNCTION/u, 'CREATE OR REPLACE FUNCTION');
const CLAIM = 'public.server_claim_call_analysis_item_v1(uuid,uuid)';
const ANALYSIS_FAMILIES = ['CU_SEGMENTATION', 'FOCUS_RESOLUTION', 'THREAD_FORMATION', 'THREAD_CONTINUITY'];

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
/** A completed written exchange through the text path's own commands (as verify-migration-0225.mjs). */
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
async function attemptsToday(user) {
  await owner();
  const r = await rows("SELECT attempts FROM voice_private.call_analysis_attempt_days WHERE user_id = $1 AND attempt_day = (clock_timestamp() AT TIME ZONE 'UTC')::date", [user]);
  return r.length === 0 ? 0 : r[0].attempts;
}
async function itemOf(session) {
  await owner();
  const [i] = await rows('SELECT queue_state, attempt_count, last_failure, next_attempt_at, recovery_woken_at FROM voice_private.call_analysis_queue WHERE session_id = $1', [session]);
  return i;
}

/**
 * A ledger row of the person's, as AI-COST-01's begin (PENDING) or settlement writes it; `startedOffset` moves its start
 * (seconds, negative = before now). Inserted as the owner: the ledger has no insert trigger (0135 guards UPDATE / DELETE).
 */
async function ledgerRow(user, { family = 'CU_SEGMENTATION', state = 'PENDING', startedOffset = 0 } = {}) {
  await owner();
  const settled = state !== 'PENDING';
  const termination = state === 'FAILED_USAGE_UNKNOWN' ? 'TRANSPORT_FAILED' : state === 'SUCCEEDED_USAGE_UNKNOWN' ? 'COMPLETED' : null;
  await q(`INSERT INTO public.ai_provider_calls (id, user_id, provider, requested_model, operation, feature_family, processing_path,
             attempt_number, call_state, usage_completeness, started_at, settled_at, settlement_digest, termination, output_received)
           VALUES ($1, $2, 'OPENAI', 'fixture-model', 'OPENAI_RESPONSES_CREATE', $3::text, $4::text, 1, $5::text, $6::text,
                   clock_timestamp() + make_interval(secs => $7::double precision),
                   CASE WHEN $8::boolean THEN clock_timestamp() + make_interval(secs => $7::double precision) END,
                   CASE WHEN $8::boolean THEN repeat('a', 64) END, $9::text, CASE WHEN $9::text IS NULL THEN NULL ELSE false END)`,
    [randomUUID(), user, family, family === 'CONVERSATION_REPLY' ? 'FAST' : null, state, settled ? 'ABSENT' : null, startedOffset, settled, termination]);
}

/** One claim of the item, an optional ledger effect while it is held, and its settlement. */
async function probe(x, code, { emit = null, outcome = 'PROVIDER_FAILURE' } = {}) {
  await owner();
  await due(x.s);
  const token = randomUUID();
  const c = await claim(x.s, token);
  assert.equal(c.outcome, 'CLAIMED', 'claimed');
  if (emit) await ledgerRow(x.A, emit);
  const r = await settle(x.s, c.call_turn_index, token, outcome, code);
  assert.equal(r.outcome, 'SETTLED');
  return r;
}

/**
 * An item's first attempt (0231: not counted in the daily budget), failed unpaid with no ledger row, so that the next
 * claim of the item is a counted retry - the probes the scenarios below measure.
 */
async function firstAttempt(x) {
  const r = await probe(x, 'DEFERRED');
  assert.equal(r.queue_state, 'RETRY_WAIT');
  assert.equal((await itemOf(x.s)).attempt_count, 1);
}

/** U1: three unpaid probes that began nothing are given back; their states and delays are 0225's. Returns the evidence. */
async function unpaidRefund() {
  const evidence = {};
  for (const code of ['PROVIDER_UNREACHABLE', 'DEFERRED', 'TRANSPORT']) {
    const x = await queuedItem();
    const got = [];
    for (let i = 0; i < 3; i += 1) got.push(await probe(x, code));
    assert.deepEqual(got.map((r) => r.queue_state), ['RETRY_WAIT', 'RETRY_WAIT', 'PARKED'], code);
    near(got[0].in_s, 2, `${code} 1`);
    near(got[1].in_s, 4, `${code} 2`);
    near(got[2].in_s, 8, `${code} parked`);
    const item = await itemOf(x.s);
    assert.equal(item.attempt_count, 3, `${code}: the attempt count is unchanged (the paid bound and the backoff read it)`);
    const left = await attemptsToday(x.A);
    assert.equal(left, 0, `${code}: three probes that began no provider attempt spend no daily attempt`);
    evidence[code] = { states: got.map((r) => r.queue_state), attemptCount: item.attempt_count, dailyAttempts: left };
  }
  return evidence;
}

/** U2: a ledger row of the analysis since the claim keeps the attempt counted; one before it, or of the reply, does not. */
async function ledgerKeepsPaid() {
  const evidence = {};
  for (const state of ['PENDING', 'FAILED_USAGE_UNKNOWN', 'SUCCEEDED_USAGE_UNKNOWN']) {
    const x = await queuedItem();
    await firstAttempt(x);
    await probe(x, 'PROVIDER_UNREACHABLE', { emit: { state, family: ANALYSIS_FAMILIES[evidence.n = ((evidence.n ?? -1) + 1) % 4] } });
    const left = await attemptsToday(x.A);
    assert.equal(left, 1, `an analysis request begun under the claim (${state}) keeps the attempt counted`);
    evidence[state] = left;
  }
  for (const family of ANALYSIS_FAMILIES) {
    const x = await queuedItem();
    await firstAttempt(x);
    await probe(x, 'DEFERRED', { emit: { state: 'FAILED_USAGE_UNKNOWN', family } });
    assert.equal(await attemptsToday(x.A), 1, `${family} counts`);
  }
  const before = await queuedItem();
  await firstAttempt(before);
  await ledgerRow(before.A, { state: 'FAILED_USAGE_UNKNOWN', startedOffset: -30 });
  await probe(before, 'PROVIDER_UNREACHABLE');
  assert.equal(await attemptsToday(before.A), 0, 'a row started before the claim is not this claim\'s');
  const reply = await queuedItem();
  await firstAttempt(reply);
  await probe(reply, 'PROVIDER_UNREACHABLE', { emit: { state: 'SUCCEEDED_USAGE_UNKNOWN', family: 'CONVERSATION_REPLY' } });
  assert.equal(await attemptsToday(reply.A), 0, 'the person\'s reply is not the analysis');
  evidence.beforeClaim = 0;
  evidence.reply = 0;
  return evidence;
}

/** Today's UTC date as the database sees it. */
async function today() {
  await owner();
  return (await rows("SELECT (clock_timestamp() AT TIME ZONE 'UTC')::date::text AS d"))[0].d;
}
/**
 * F1: one person. A retry storm on one item (its earlier retries of the day stand as 1,997 counted attempts; its last
 * three are real) reaches the budget and parks DAILY_BUDGET_EXHAUSTED. Then, the same UTC day, the person's 2,001 analysis
 * items of another session each get their first attempt (the establishment's completion is the owner's write: what is
 * measured is the claim). A first attempt's RELEASE and unpaid settlement give nothing back.
 */
async function heavyCaller() {
  const day = await today();
  const storm = await queuedItem();
  const A = storm.A;
  await firstAttempt(storm);
  await owner();
  await q("INSERT INTO voice_private.call_analysis_attempt_days (user_id, attempt_day, attempts) VALUES ($1, (clock_timestamp() AT TIME ZONE 'UTC')::date, 1997) ON CONFLICT (user_id, attempt_day) DO UPDATE SET attempts = 1997", [A]);
  for (let i = 0; i < 3; i += 1) await probe(storm, 'PROVIDER_UNREACHABLE', { emit: { state: 'FAILED_USAGE_UNKNOWN' } });
  assert.equal(await attemptsToday(A), 2000, 'the storm\'s retries are counted up to the budget');
  await due(storm.s);
  const capped = await claim(storm.s, randomUUID());
  assert.equal(capped.outcome, 'BUDGET_EXHAUSTED', 'the retry storm is capped');
  const parked = await itemOf(storm.s);
  assert.deepEqual([parked.queue_state, parked.last_failure], ['PARKED', 'DAILY_BUDGET_EXHAUSTED'], 'a durable deferral, never a drop');
  // The heavy caller's other session: 2,001 analysis items (copies of one queued exchange, numbered after it).
  const s2 = await newSession(A);
  const e2 = await textExchange(A, s2);
  const [r] = await server('SELECT public.server_enqueue_text_exchange_recovery_v1($1, $2, $3, $4, NULL) AS o', [A, s2, e2.userTurn, e2.assistantTurn]);
  assert.equal(r.o, 'ENQUEUED');
  await owner();
  await q(`INSERT INTO voice_private.call_analysis_queue (call_id, call_turn_index, half, user_id, session_id, turn_id, assistant_turn_id)
           SELECT NULL, q.call_turn_index + g, 'EXCHANGE', q.user_id, q.session_id, q.turn_id, q.assistant_turn_id
             FROM voice_private.call_analysis_queue q, generate_series(1, 2000) g WHERE q.session_id = $1`, [s2]);
  const token = randomUUID();
  let claimed = 0;
  for (let i = 0; i < 2001; i += 1) {
    const [c] = await rows('SELECT outcome, call_turn_index FROM public.server_claim_call_analysis_item_v1($1, $2)', [s2, token]);
    assert.equal(c.outcome, 'CLAIMED', `the first attempt of item ${i + 1} of 2,001 is claimed (got ${c.outcome})`);
    await q("UPDATE voice_private.call_analysis_queue SET queue_state = 'COMPLETE', claim_token = NULL, lease_until = NULL, settled_at = clock_timestamp() WHERE session_id = $1 AND call_id IS NULL AND call_turn_index = $2", [s2, c.call_turn_index]);
    claimed += 1;
  }
  const [{ open }] = await rows("SELECT count(*)::int AS open FROM voice_private.call_analysis_queue WHERE session_id = $1 AND queue_state <> 'COMPLETE'", [s2]);
  assert.equal(open, 0, 'every item of the heavy caller was analysed');
  assert.equal(await today(), day, 'the same UTC day');
  assert.equal(await attemptsToday(A), 2000, 'first attempts consumed nothing; the storm\'s count stands');
  assert.equal((await claim(storm.s, randomUUID())).outcome, 'WAITING', 'the capped retry still waits for its UTC midnight');
  await firstAttemptGivesNothingBack();
  return { firstAttemptsClaimed: claimed, stormCappedAt: 2000, stormParked: parked.last_failure, attemptsAfter: 2000 };
}
/** A first attempt gives nothing back: neither its RELEASE nor its unpaid settlement takes a retry's count. */
async function firstAttemptGivesNothingBack() {
  const rel = await queuedItem();
  await owner();
  await q("INSERT INTO voice_private.call_analysis_attempt_days (user_id, attempt_day, attempts) VALUES ($1, (clock_timestamp() AT TIME ZONE 'UTC')::date, 5)", [rel.A]);
  const t = randomUUID();
  const c = await claim(rel.s, t);
  assert.equal(c.outcome, 'CLAIMED');
  assert.equal((await settle(rel.s, c.call_turn_index, t, 'RELEASE')).queue_state, 'PENDING');
  assert.equal(await attemptsToday(rel.A), 5, 'a first attempt\'s RELEASE gives nothing back');
  await probe(rel, 'DEFERRED');
  assert.equal(await attemptsToday(rel.A), 5, 'a first attempt\'s unpaid settlement gives nothing back');
  await probe(rel, 'DEFERRED');
  assert.equal(await attemptsToday(rel.A), 5, 'its counted retry, provably unpaid, is given back');
}

async function verifyCatalogue(report) {
  await report.section('C0 the settlement: postgres, definer, empty search_path, VOLATILE, service_role only; policy unchanged; the wake index; the four analysis families are the establishment\'s bindings', async () => {
    await owner();
    const [fn] = await rows(`SELECT p.prosecdef AS definer, p.provolatile AS vol, pg_get_userbyid(p.proowner) AS owner, p.proconfig AS config,
        has_function_privilege('service_role', p.oid, 'EXECUTE') AS service, has_function_privilege('authenticated', p.oid, 'EXECUTE') AS authed,
        has_function_privilege('anon', p.oid, 'EXECUTE') AS anon, p.prosrc FROM pg_proc p WHERE p.oid = $1::regprocedure`, [SETTLE]);
    assert.deepEqual([fn.definer, fn.vol, fn.owner, fn.config, fn.service, fn.authed, fn.anon], [true, 'v', 'postgres', ['search_path=""'], true, false, false]);
    assert.ok(fn.prosrc.includes('CTKL-01 TASK 6 OC-B (0231): A PROBE THE LEDGER PROVES UNPAID'), 'the refund is installed');
    // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 Stage 2 (migration 0270, 2026-12-17; a declared re-anchor): once 0270 is
    // applied the refund counts a row of the INTERPRETATION family as an analysis attempt too (the one judgement that replaces
    // the establishment's); the four are kept, in order, and nothing else of the settlement changes (0270's guard pins it).
    const interpretation = (await rows("SELECT to_regprocedure('cognition_private.interpretation_writer_v1()') IS NOT NULL AS applied"))[0].applied;
    const four = ANALYSIS_FAMILIES.map((f) => `'${f}'`).join(', ');
    assert.ok(interpretation ? new RegExp(`AND c\\.feature_family IN \\(${four},\\s+'INTERPRETATION' /\\*[^*]*\\*/\\)\\) THEN`, 'u').test(fn.prosrc)
      : fn.prosrc.includes(`AND c.feature_family IN (${four})`), 'the four analysis families (and, with 0270, INTERPRETATION)');
    assert.ok(fn.prosrc.indexOf('INTO v_claimed_at') < fn.prosrc.indexOf('drop_session_semantic_lease_v1'), 'the claim instant is read before the lease is dropped');
    const lease = fn.prosrc.indexOf('PERFORM 1 FROM voice_private.session_semantic_leases l WHERE l.session_id = p_session_id FOR UPDATE;');
    assert.ok(lease > 0 && fn.prosrc.indexOf('FROM voice_private.call_analysis_queue q') > lease, 'the lease row first, then the item (0225 R3-2)');
    const [p] = await rows('SELECT * FROM voice_private.call_analysis_policy_v1()');
    assert.deepEqual([p.max_provider_attempts, p.retry_base_seconds, p.parked_retry_seconds, p.daily_attempt_budget, p.integrity_confirmations, p.item_lease_seconds],
      [3, 2, 300, 2000, 2, 120]);
    const [idx] = await rows("SELECT indexdef FROM pg_indexes WHERE schemaname = 'voice_private' AND indexname = 'call_analysis_queue_recovery_wake_idx'");
    assert.equal(idx.indexdef, "CREATE INDEX call_analysis_queue_recovery_wake_idx ON voice_private.call_analysis_queue USING btree (next_attempt_at) WHERE ((queue_state = 'PARKED'::text) AND (recovery_woken_at IS NULL))");
    // The refund's families are exactly the families of the establishment's four bindings (a fifth would be refunded).
    const establishment = source('live-focus/conversation-semantic-establishment.service.ts');
    // (By family name only: a database file never names the Thread-formation slice - its contract forbids it.)
    assert.equal((establishment.match(/BindingFactory,\n/gu) ?? []).length, 4, 'the establishment binds exactly four providers');
    assert.ok(source('conversation/conversation.module.ts').includes("createStructuredBrain('CU_SEGMENTATION', config, 'CU_SEGMENTATION',"));
    assert.ok(source('conversational-focus/focus-resolution-binding.ts').includes("createStructuredBrain('FOCUS_RESOLUTION', config, 'FOCUS_RESOLUTION',"));
    assert.ok(source('thread-lifecycle/thread-continuity-binding.ts').includes("createStructuredBrain('THREAD_CONTINUITY', config, 'THREAD_CONTINUITY',"));
    // Every structured brain of the API names one of the families; the four analysis families are created by exactly four
    // calls (one each), and no other family is created by a binding the establishment holds (checked by count above).
    const brains = listSources(fileURLToPath(new URL('../apps/api/src/', import.meta.url))).flatMap((text) => [...text.matchAll(/createStructuredBrain\('[A-Z_]+', config, '([A-Z_]+)'/gu)].map((m) => m[1]));
    assert.deepEqual(ANALYSIS_FAMILIES.map((f) => brains.filter((b) => b === f).length), [1, 1, 1, 1], 'each analysis family is one structured brain');
    // AI-COST-01 writes the PENDING row before the request and makes none without it (the premise of the proof).
    const accounting = source('ai-usage/ai-provider-call-accounting.ts');
    // RE-ANCHORED by Protection & Memory Control (0317, 2026-12-28; declared): the record has a name, since it may be asked again before the request leaves.
    const begin = accounting.indexOf('standing = await this.ledger.begin(begin);');
    const invoke = accounting.indexOf('value = await invoke();');
    assert.ok(begin > 0 && invoke > begin && accounting.slice(begin, invoke).includes('throw new AiProviderCallAccountingUnavailableError();'),
      'the ledger row is begun before the request, and a failed begin refuses the request');
    assert.ok(M0231.includes('CREATE INDEX call_analysis_queue_recovery_wake_idx'));
  });
}

async function verifyBehaviour(report) {
  await q('BEGIN');
  try {
    await report.isolated('U1 an unpaid probe that began no analysis provider attempt gives its attempt back; states, delays and the attempt count are 0225\'s', async () => {
      const evidence = await unpaidRefund();
      report.note?.(JSON.stringify(evidence));
    });
    await report.isolated('U2 an analysis ledger row since the claim (PENDING / FAILED / SUCCEEDED, each family) keeps the attempt; a row before the claim or of the reply does not', async () => {
      await ledgerKeepsPaid();
    });
    await report.isolated('U3 a paid class is never given back, with or without a ledger row', async () => {
      for (const code of ['PROVIDER_TIMEOUT', 'PROVIDER_REJECTED', 'PROVIDER_INVALID_OUTPUT']) {
        const x = await queuedItem();
        await probe(x, code); // its first attempt, not counted
        await probe(x, code);
        await probe(x, code, { emit: { state: 'FAILED_USAGE_UNKNOWN' } });
        assert.equal(await attemptsToday(x.A), 2, `${code} stays counted`);
      }
    });
    await report.isolated('U4 a row cancelled before the provider alone is given back', async () => {
      const x = await queuedItem();
      await firstAttempt(x);
      await probe(x, 'DEFERRED', { emit: { state: 'CANCELLED_BEFORE_PROVIDER', family: 'FOCUS_RESOLUTION' } });
      assert.equal(await attemptsToday(x.A), 0);
    });
    await report.isolated('U5 a token that no longer holds the lease gives nothing back (NOT_HOLDER); RELEASE refunds once', async () => {
      const x = await queuedItem();
      await firstAttempt(x);
      await due(x.s);
      const token = randomUUID();
      const c = await claim(x.s, token);
      assert.equal(c.outcome, 'CLAIMED');
      const stale = await settle(x.s, c.call_turn_index, randomUUID(), 'PROVIDER_FAILURE', 'PROVIDER_UNREACHABLE');
      assert.equal(stale.outcome, 'NOT_HOLDER');
      assert.equal(await attemptsToday(x.A), 1, 'a stale settlement changes nothing');
      const released = await settle(x.s, c.call_turn_index, token, 'RELEASE');
      assert.deepEqual([released.outcome, released.queue_state], ['SETTLED', 'PENDING']);
      assert.equal(await attemptsToday(x.A), 0, 'RELEASE refunds the attempt once');
      // a lease that expired and was taken by another claim: the old token's late settlement is NOT_HOLDER, nothing given back
      const t1 = randomUUID();
      const c1 = await claim(x.s, t1);
      assert.equal(c1.outcome, 'CLAIMED');
      await owner();
      await q("UPDATE voice_private.session_semantic_leases SET lease_until = clock_timestamp() - interval '1 second' WHERE session_id = $1", [x.s]);
      await q("UPDATE voice_private.call_analysis_queue SET lease_until = clock_timestamp() - interval '1 second' WHERE session_id = $1", [x.s]);
      const t2 = randomUUID();
      const c2 = await claim(x.s, t2);
      assert.equal(c2.outcome, 'CLAIMED', 'the expired claim is taken over');
      const late = await settle(x.s, c1.call_turn_index, t1, 'PROVIDER_FAILURE', 'DEFERRED');
      assert.equal(late.outcome, 'NOT_HOLDER');
      assert.equal(await attemptsToday(x.A), 2, 'two counted claims; the late one gave nothing back');
    });
    await report.isolated('B1 the daily ceiling: a durable PARKED deferral to the next UTC midnight, not woken, claimed again when the budget allows; nothing dropped', async () => {
      const x = await queuedItem();
      await firstAttempt(x);
      await owner();
      await due(x.s);
      await q("INSERT INTO voice_private.call_analysis_attempt_days (user_id, attempt_day, attempts) VALUES ($1, (clock_timestamp() AT TIME ZONE 'UTC')::date, 2000)", [x.A]);
      const refused = await claim(x.s, randomUUID());
      assert.equal(refused.outcome, 'BUDGET_EXHAUSTED');
      const [midnight] = await rows("SELECT (((clock_timestamp() AT TIME ZONE 'UTC')::date + 1)::timestamp AT TIME ZONE 'UTC') AS m");
      assert.equal(new Date(refused.next_attempt_at).getTime(), new Date(midnight.m).getTime(), 'deferred to the next UTC midnight');
      const parked = await itemOf(x.s);
      assert.deepEqual([parked.queue_state, parked.last_failure, parked.attempt_count], ['PARKED', 'DAILY_BUDGET_EXHAUSTED', 1], 'durable, uncounted');
      assert.equal(await attemptsToday(x.A), 2000, 'the refused claim consumed nothing');
      const woken = (await server('SELECT session_id FROM public.server_wake_recovered_call_analysis_v1($1)', [1000])).map((r) => r.session_id);
      assert.ok(!woken.includes(x.s), 'the provider recovery never wakes a budget deferral');
      assert.equal((await claim(x.s, randomUUID())).outcome, 'WAITING', 'still deferred');
      // the next day (simulated: the budget row of today moves to yesterday) the same item is claimed - nothing was dropped
      await owner();
      await q("UPDATE voice_private.call_analysis_attempt_days SET attempt_day = attempt_day - 1 WHERE user_id = $1", [x.A]);
      await due(x.s);
      const resumed = await claim(x.s, randomUUID());
      assert.equal(resumed.outcome, 'CLAIMED', 'the deferred item resumes');
      assert.equal(resumed.call_turn_index, refused.call_turn_index, 'the same item, in its order');
    });
    await report.isolated('N1 NEGATIVE CONTROL: 0225\'s settlement re-installed gives nothing back (U1 detects it)', async () => {
      await owner();
      await q(STMT_0225_SETTLE);
      let error = null;
      try { await unpaidRefund(); } catch (e) { error = e; }
      assert.ok(error, 'U1 passed against 0225');
      assert.match(error.message, /spend no daily attempt/u);
    });
    await report.isolated('N2 NEGATIVE CONTROL: a ledger-blind refund gives back an attempt that began a paid request (U2 detects it)', async () => {
      await owner();
      const [{ def }] = await rows('SELECT pg_get_functiondef($1::regprocedure) AS def', [SETTLE]);
      const from = "AND v_claimed_at IS NOT NULL AND v_item.attempt_count > 1\n     AND NOT EXISTS (";
      assert.equal(def.split(from).length, 2, 'the weakening applies exactly once');
      const weakened = def.replace(from, () => 'AND v_claimed_at IS NOT NULL AND v_item.attempt_count > 1\n     AND true OR NOT EXISTS (');
      await q(weakened);
      let error = null;
      try { await ledgerKeepsPaid(); } catch (e) { error = e; }
      assert.ok(error, 'U2 passed against a ledger-blind refund');
      assert.match(error.message, /keeps the attempt counted/u);
    });
    await report.isolated('F1 a heavy caller\'s 2,001 first attempts are all claimed the same UTC day while a retry storm is capped at 2,000 and parks DAILY_BUDGET_EXHAUSTED; a first attempt gives nothing back', async () => {
      report.note?.(JSON.stringify(await heavyCaller()));
    });
    await report.isolated('N4 NEGATIVE CONTROL: a claim that counts first attempts again parks the heavy caller\'s first attempts (F1 detects it)', async () => {
      await owner();
      const [{ def }] = await rows('SELECT pg_get_functiondef($1::regprocedure) AS def', [CLAIM]);
      const from = 'IF v_item.attempt_count > 0 THEN';
      assert.equal(def.split(from).length, 2, 'the weakening applies exactly once');
      await q(def.replace(from, () => 'IF v_item.attempt_count >= 0 THEN'));
      let error = null;
      try { await heavyCaller(); } catch (e) { error = e; }
      assert.ok(error, 'F1 passed against a claim that counts first attempts');
      assert.match(error.message, /first attempt of item/u);
    });
    await report.isolated('N5 NEGATIVE CONTROL: a settlement that gives back an uncounted first attempt takes a retry\'s count (F1 detects it)', async () => {
      await owner();
      const [{ def }] = await rows('SELECT pg_get_functiondef($1::regprocedure) AS def', [SETTLE]);
      const gates = ['IF v_item.attempt_count > 1 THEN', 'AND v_claimed_at IS NOT NULL AND v_item.attempt_count > 1'];
      for (const g of gates) assert.equal(def.split(g).length, 2, `the weakening applies exactly once: ${g}`);
      const weak = [[gates[0], 'IF true THEN', /a first attempt's RELEASE gives nothing back/u],
        [gates[1], 'AND v_claimed_at IS NOT NULL', /a first attempt's unpaid settlement gives nothing back/u]];
      for (const [from, to, expected] of weak) {
        await owner();
        await q(def.replace(from, () => to));
        let error = null;
        try { await firstAttemptGivesNothingBack(); } catch (e) { error = e; }
        assert.ok(error, `F1 passed against a settlement without: ${from}`);
        assert.match(error.message, expected);
      }
    });
  } finally {
    await q('ROLLBACK');
  }
}

// ------------------------------------------------------------------------------------------------- the claim race (R1 / N3)
const second = new pg.Client({ connectionString: process.env.DATABASE_URL }); // worker Y
const watch = new pg.Client({ connectionString: process.env.DATABASE_URL }); // observes Y's wait
const racePersons = [];
async function erase(user) {
  await owner();
  await q('BEGIN');
  try {
    const [del] = await rows(`INSERT INTO personal_data_private.account_deletions (user_id, command_id, status, requested_at, final_at)
        VALUES ($1, gen_random_uuid(), 'SCHEDULED', clock_timestamp() - interval '8 days', clock_timestamp() - interval '1 day') RETURNING id`, [user]);
    await q('SET LOCAL ROLE service_role');
    const [r] = await rows('SELECT public.server_erase_account_v1($1) AS outcome', [del.id]);
    assert.equal(r.outcome, 'ERASED');
    await q('COMMIT');
  } catch (error) {
    await q('ROLLBACK');
    throw error;
  }
}
/**
 * Worker X claims a due item in an open transaction; worker Y's claim (second connection) reads the head as due and waits
 * on the session lease row; X settles the attempt (RETRY_WAIT, lease dropped) and commits; Y's claim then answers.
 */
async function race() {
  await owner();
  const x = await queuedItem(); // committed: this runs outside any transaction
  racePersons.push(x.A);
  const first = randomUUID();
  const c0 = await claim(x.s, first);
  assert.equal(c0.outcome, 'CLAIMED');
  await settle(x.s, c0.call_turn_index, first, 'PROVIDER_FAILURE', 'DEFERRED');
  await owner();
  await due(x.s);
  const before = await attemptsToday(x.A);
  const tx = randomUUID();
  const ty = randomUUID();
  await q('BEGIN');
  let y;
  try {
    await q('SET LOCAL ROLE service_role');
    const [cx] = await rows('SELECT * FROM public.server_claim_call_analysis_item_v1($1, $2)', [x.s, tx]);
    assert.equal(cx.outcome, 'CLAIMED', 'X claims the due item');
    const yPid = (await second.query('SELECT pg_backend_pid() AS p')).rows[0].p;
    y = second.query('SELECT * FROM public.server_claim_call_analysis_item_v1($1, $2)', [x.s, ty]);
    let waiting = false;
    for (let i = 0; i < 100 && !waiting; i += 1) {
      const [a] = (await watch.query('SELECT wait_event_type FROM pg_stat_activity WHERE pid = $1', [yPid])).rows;
      waiting = a?.wait_event_type === 'Lock';
      if (!waiting) await new Promise((r) => setTimeout(r, 20));
    }
    assert.ok(waiting, 'Y waits on the session lease row X holds (the race is real, not a sequence)');
    const [sx] = await rows('SELECT * FROM public.server_settle_call_analysis_item_v1($1, NULL, $2, $3, $4, $5, $6)',
      [x.s, cx.call_turn_index, 'EXCHANGE', tx, 'PROVIDER_FAILURE', 'DEFERRED']);
    assert.deepEqual([sx.outcome, sx.queue_state], ['SETTLED', 'RETRY_WAIT']);
    await q('COMMIT');
  } catch (error) {
    await q('ROLLBACK').catch(() => undefined);
    throw error;
  }
  const [cy] = (await y).rows;
  const item = await itemOf(x.s);
  await owner();
  const [lease] = await rows('SELECT holder FROM voice_private.session_semantic_leases WHERE session_id = $1', [x.s]);
  return { y: cy.outcome, queueState: item.queue_state, attemptCount: item.attempt_count, dueInFuture: new Date(item.next_attempt_at) > new Date(), leaseHolder: lease?.holder ?? null,
    budgetBefore: before, budgetAfter: await attemptsToday(x.A) };
}
function assertRaceHeld(r) {
  assert.equal(r.y, 'WAITING', `the waiting claim answers WAITING (got ${r.y}): the locked item decides`);
  assert.deepEqual([r.queueState, r.attemptCount, r.dueInFuture, r.leaseHolder], ['RETRY_WAIT', 2, true, null], 'the item keeps its retry wait; the lease is free');
  assert.equal(r.budgetAfter, r.budgetBefore, 'the waiting claim consumed no attempt (and the DEFERRED probe of X, which began no provider attempt, was given back)');
}
async function verifyClaimRace(report) {
  await report.section('R1 a claim that waited on the lease while another claimed and settled the same item answers WAITING (two committed connections)', async () => {
    assertRaceHeld(await race());
  });
  await report.section('N3 NEGATIVE CONTROL: 0221\'s claim re-installed claims the same not-yet-due item a second time (R1 detects it)', async () => {
    await owner();
    const [{ def }] = await rows('SELECT pg_get_functiondef($1::regprocedure) AS def', [CLAIM]);
    const [{ src }] = await rows('SELECT prosrc AS src FROM pg_proc WHERE oid = $1::regprocedure', [CLAIM]);
    await q(STMT_0221_CLAIM);
    let error = null;
    let outcome = null;
    try {
      const r = await race();
      outcome = r.y;
      assertRaceHeld(r);
    } catch (e) { error = e; } finally {
      await owner();
      await q(def);
      const [{ src: restored }] = await rows('SELECT prosrc AS src FROM pg_proc WHERE oid = $1::regprocedure', [CLAIM]);
      assert.equal(restored, src, '0231\'s claim restored byte-identically');
    }
    assert.ok(error, 'R1 passed against 0221\'s claim');
    assert.equal(outcome, 'CLAIMED', 'the defect: a second claim of an item that is not due');
  });
}

runVerifier('0231', async (setStage) => {
  await rt.client.connect();
  await q("SET lock_timeout = '10s'");
  await q("SET statement_timeout = '600s'");
  const report = createScenarioReport('0231', { query: q, restore: () => owner() });
  setStage('catalogue');
  await verifyCatalogue(report);
  setStage('behaviour');
  await verifyBehaviour(report);
  setStage('claim race');
  await second.connect();
  await watch.connect();
  await second.query('SET ROLE service_role');
  await second.query("SET lock_timeout = '10s'");
  try {
    await verifyClaimRace(report);
  } finally {
    for (const user of racePersons.splice(0)) await erase(user);
  }
  report.print();
  report.assertAllPassed();
}, async () => {
  await second.end().catch(() => undefined);
  await watch.end().catch(() => undefined);
  await rt.client.end().catch(() => undefined);
});
