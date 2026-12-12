// CROSS-TOPIC-KNOWLEDGE-LINKS-01 (QAN-BL-INTEL-13): Durable Semantic Recovery (the Product Owner's clarification,
// 2026-12-05) - verification of migration 0221 on a real PostgreSQL (the whole chain applied). Synthetic data only: no
// provider is called and no text of any real conversation exists in this file. Every behaviour scenario runs inside one
// transaction that is rolled back, except R11, which needs two committed connections and erases its own account after.
//
//   R0  catalogue: the recovery command and the recreated claim (owner, definer, empty search_path, volatility, the server
//       channel only), the two internals no role's; the claim's row = 0191's plus provider_free; the queue key is a UNIQUE
//       constraint of 0190's name over 0190's columns, call_id nullable, the two CHECKs, the per-session call-less index,
//       provider_free NOT NULL DEFAULT false; 0191's analysis policy unchanged
//   R1  the table: a call-less USER / ASSISTANT half refused, provider_free on a half refused, one call-less index per
//       session (another session may reuse it), ON CONFLICT (call_id, call_turn_index, half) still infers the key
//   R2  ENQUEUED: every unestablished, unqueued written exchange of the session up to and including this one, oldest
//       first, call-less, numbered 1..n; a later exchange is not taken; attempt_count seeded from the paid-failure history
//       (an unreachable provider never counted; capped at three); the reply derived when not named; ALREADY_QUEUED (for
//       this one and an earlier one) writes nothing
//   R3  ALREADY_ESTABLISHED writes nothing; IN_PROGRESS while another live work lease of the session exists, the
//       caller's own lease passed over, a lapsed lease and another session's lease ignored; refusals (no reply, another
//       person, a call turn, nulls) and roles
//   R4  STRANDED (0210 D2): an exchange before the session's latest analysed USER turn is queued provider_free; the claim
//       hands the flag to the worker
//   R5  the claim and the settlement on NULL keys: CLAIMED with a NULL call, WAITING under another live claim, a lapsed
//       claim reclaimed, RELEASE refunds, PROVIDER_FAILURE backoff then PARKED at the bound (seeded attempts included),
//       INTEGRITY twice -> ABANDONED_INTEGRITY and the head moves on, COMPLETE refused until committed and then settled,
//       IDLE; a NULL call refused for a half; another holder untouched
//   R6  one order: a call that begins after a call-less item does not adopt it again, its USER half waits behind it
//       (CALL_HALF_OUT_OF_ORDER) and commits once the call-less item is settled; the recovery during a live call is
//       refused (LIVE_CALL_IN_PROGRESS); after the call ENDED a recovery is appended on the call, after the call-less items
//   R7  the deferral of a session with no call appends call-less behind its open items (DEFERRED), NOT_DEFERRED with
//       nothing open; negative control: 0210's deferral, re-installed, refuses the same state (CALL_ANALYSIS_ORDER_INVALID)
//   R8  0220's readiness unchanged: a live call-less item (each live state) reads PENDING, ABANDONED_INTEGRITY reads NEVER,
//       committed + COMPLETE reads ESTABLISHED, nothing queued reads NOT_ESTABLISHED
//   R9  negative control: 0191's head and claim, re-installed, never see a call-less item (IDLE: the recovery would never run)
//   R10 the account erasure removes the person's call-less items; a deleted turn takes its item with it
//   R11 concurrency (two committed connections): the same recovery twice at once - one ENQUEUED, the other waits on the
//       order's lock and answers ALREADY_QUEUED; exactly one item per exchange
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import process from 'node:process';
import pg from 'pg';
import { createPersonalReplayRuntime, runVerifier } from './replay-personal-verifier-support.mjs';
import { createScenarioReport } from './verifier-scenarios.mjs';
import { VOICE_CONSENT_V3, grantableVoiceConsent } from './qandeel-voice-0188-anchor.mjs';

const rt = createPersonalReplayRuntime(process.env.DATABASE_URL);
const { q, rows, asRole } = rt;
const owner = () => asRole('postgres');
const rejected = (operation, codes, message) => rt.rejected(operation, codes, message);

const ENQUEUE = 'public.server_enqueue_text_exchange_recovery_v1(uuid,uuid,uuid,uuid,uuid)';
const CLAIM = 'public.server_claim_call_analysis_item_v1(uuid,uuid)';
const SETTLE = 'public.server_settle_call_analysis_item_v1(uuid,uuid,integer,text,uuid,text,text)';
const DEFER = 'public.server_defer_text_exchange_to_analysis_order_v1(uuid,uuid,uuid,uuid)';
const HEAD = 'voice_private.call_analysis_head_v1(uuid)';
const LOCK = 'voice_private.lock_session_analysis_order_v1(uuid,uuid)';
const NEXT_INDEX = 'voice_private.next_session_analysis_index_v1(uuid,voice_private.calls)';
const READINESS = 'public.server_post_response_readiness_v1(uuid,uuid,uuid)';
const RECORD = 'public.server_record_semantic_analysis_diagnostics_v1(uuid,uuid,uuid,text,text,text,text[],integer)';
const migration = (name) => readFileSync(new URL(`./migrations/${name}`, import.meta.url), 'utf8').replace(/\r\n/gu, '\n');
const M0191 = migration('0191_s8b_05_live_call_ordered_halves_v1.sql');
const M0210 = migration('0210_intel_recovery_01_v1.sql');
function statement(text, head, end) {
  const start = text.indexOf(head);
  assert.ok(start >= 0 && text.indexOf(head, start + 1) < 0, `exactly one ${head.slice(0, 80)}`);
  const stop = text.indexOf(end, start);
  assert.ok(stop > start, `the end of ${head.slice(0, 80)}`);
  return text.slice(start, stop + end.length);
}
const STMT_0191_HEAD = statement(M0191, 'CREATE FUNCTION voice_private.call_analysis_head_v1(', '$$;');
const STMT_0191_CLAIM = statement(M0191, 'CREATE FUNCTION public.server_claim_call_analysis_item_v1(', 'END$$;');
const STMT_0210_DEFER = statement(M0210, 'CREATE FUNCTION public.server_defer_text_exchange_to_analysis_order_v1(', 'END$$;');

// ------------------------------------------------------------------ helpers (the 0191 / 0220 verifiers' fixtures)
const LIVE = 'PERSONAL_LIVE_CALL';
const ROUTE = ['FAST', 'RUNTIME_ROUTING_V2_FAST_DEFAULT'];
const PROVENANCE = ['cu-anchor-mapper-v1', 'stage-1.2-cu-commitment-v1', 'OPENAI', 'gpt-5-mini', 'cu-segmentation-anchored-v1'];
const FOCUS_PROVENANCE = ['conversational-focus-evaluator-v1', 'stage-1.2-1.3-reference-attention-v1', 'OPENAI', 'gpt-5-mini', 'focus-resolution-anchored-v2', 1];
const THREAD_PROVENANCE = ['thread-establishment-evaluator-v1', 'stage-1.3-thread-establishment-v1', 'OPENAI', 'gpt-5-mini', 'thread-establishment-evidence-path-v1', 1];
const CONTINUITY_PROVENANCE = ['thread-continuity-evaluator-v1', 'stage-1.3-thread-lifecycle-v1', 'OPENAI', 'gpt-5-mini', 'thread-continuity-identity-v1', 1, 'thread-lifecycle-reducer-v1'];
const LF_REDUCER_VERSION = 'live-focus-reducer-v1';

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
async function setGate(scope = LIVE, flag = 'ENABLED', requirements = 'SATISFIED') {
  await owner();
  await rows("SELECT * FROM voice_private.set_voice_launch_capability_v1($1, $2, $3, 'verify-0221', 'real-PostgreSQL proof')", [scope, flag, requirements]);
}
const grant = async (user) =>
  (await one('SELECT * FROM public.server_grant_voice_recording_consent_v1($1, $2, $3)', [user, randomUUID(), await grantableVoiceConsent(one)])).outcome;
async function activeCall(user, session) {
  await setGate();
  assert.equal(await grant(user), 'GRANTED');
  const call = randomUUID();
  assert.equal((await one('SELECT * FROM public.server_begin_call_v1($1, $2, $3, $4)', [user, session, call, randomUUID()])).outcome, 'BEGUN');
  const a = await one('SELECT * FROM public.server_activate_call_v1($1, $2, 1)', [user, call]);
  assert.equal(a.outcome, 'ACTIVE');
  return { user, session, call, recording: a.recording_id, epoch: 1, next: { USER: 0, QANDEEL: 0 }, end: { USER: 0, QANDEEL: 0 } };
}
async function audio(x, track, endMs) {
  const r = await one('SELECT * FROM public.server_add_call_segment_v2($1, $2, $3, $4, $5, $6, $7, 4096, 20)',
    [x.user, x.recording, x.epoch, track, x.next[track], x.end[track], endMs]);
  assert.equal(r.outcome, 'ADDED', `${track} ${x.end[track]}-${endMs}`);
  x.next[track] += 1;
  x.end[track] = endMs;
}
const COMMIT_SQL = 'SELECT * FROM public.server_commit_live_call_turn_v1($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)';
async function spokenTurn(x, content = 'أنا بخير والحمد لله') {
  await audio(x, 'USER', x.end.USER + 1000);
  const r = await one(COMMIT_SQL, [x.user, x.call, x.epoch, randomUUID(), randomUUID(), 'SPEECH', content, 'HIGH', x.end.USER - 1000, x.end.USER, [], randomUUID(), randomUUID()]);
  assert.equal(r.outcome, 'COMMITTED');
  assert.equal((await one('SELECT * FROM public.server_store_call_turn_safety_v1($1, $2, $3, $4)', [x.user, x.call, r.call_turn_index, 'ALLOW'])).outcome, 'STORED');
  return { idx: r.call_turn_index, turn: r.turn_id, content };
}
const endCall = async (x) => (await one('SELECT * FROM public.server_end_call_v1($1, $2, $3, $4)', [x.user, x.call, x.epoch, 'USER_ENDED'])).outcome;
const points = (value) => Array.from(value);
const clockOf = async (session) =>
  (await rows('SELECT current_sp AS sp, same_sp_event_sequence::text AS seq FROM public.session_semantic_clocks WHERE session_id = $1', [session]))[0];
const versionOf = async (user) =>
  (await rows('SELECT COALESCE((SELECT current_version FROM public.conversation_world_thread_identity_clocks WHERE user_id = $1), 0)::text AS v', [user]))[0].v;
const tokenOf = async (x) => ({ ...(await clockOf(x.session)), version: await versionOf(x.user) });
function payload(content) {
  const id = randomUUID();
  return {
    units: [{ unit_id: id, span_start: 0, span_end: points(content).length }],
    bundles: [{ unit_id: id, functions: ['INFORM_REPORT'], sequence_position: 'UNMARKED', target_cu_id: null, references: [], claim_attributions: [],
      attention: { kind: 'NO_INDEPENDENT_FOCUS', reason: 'INCIDENTAL_OR_SUBORDINATE', emerging_focus_id: null, creates_focus: false, grounding_reference_index: null } }],
    threads: [{ unit_id: id, decision: 'NO_ESTABLISHMENT', no_establishment_reason: 'NO_INDEPENDENT_FOCUS', emerging_focus_id: null, path: null,
      thread_id: null, home_anchor_id: null, thread_established_event_id: null, evidence: [], explicit_selection_grounding: null, origin_state: 'NONE', origin_thread_ids: [] }],
    lifecycles: [{ unit_id: id, outcome: 'NO_THREAD_ACTION', emerging_focus_id: null, thread_id: null, binding_kind: null, focus_binding_id: null,
      identity_evidence: [], prior_identity_evidence: [], candidate_thread_ids: [], lifecycle_transitions: [] }],
    live: [{ unit_id: id, effective_kind: 'NONE', effective_ref: null, transition: false, reason_code: null, transition_event_id: null }],
  };
}
// RE-ANCHORED by CTKL-01 Addendum D (0222): the server commits through the v2 coordinators (the expected token is current_sp and
// the identity version; the Same-SP event sequence is no input). v1 is revoked from every role.
const HALF_SQL = `SELECT * FROM public.commit_conversation_units_call_half_v2($1,$2,$3,$4,$5,$6,$7,$8::jsonb,$9::jsonb,$10::jsonb,$11::jsonb,$12::jsonb,
  $13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,$25,$26,$27,$28,$29,$30,$31,$32,$33,$34,$35,$36,$37,$38,$39)`;
async function commitHalf(x, idx, half, turn, content) {
  const p = payload(content);
  const token = await tokenOf(x);
  return one(HALF_SQL, [x.session, x.user, x.call, idx, half, turn, randomUUID(), JSON.stringify(p.units), JSON.stringify(p.bundles), JSON.stringify(p.threads),
    JSON.stringify(p.lifecycles), JSON.stringify(p.live), ...PROVENANCE, ...FOCUS_PROVENANCE, ...THREAD_PROVENANCE, ...CONTINUITY_PROVENANCE,
    LF_REDUCER_VERSION, token.sp, token.version]);
}
const EXCHANGE_SQL = `SELECT * FROM public.commit_finalized_exchange_with_full_semantic_chain_v2(
  $1,$2,$3,$4,$5::jsonb,$6::jsonb,$7::jsonb,$8::jsonb,$9::jsonb,$10,$11,$12::jsonb,$13::jsonb,$14::jsonb,$15::jsonb,$16::jsonb,
  $17,$18,$19,$20,$21,$22,$23,$24,$25,$26,$27,$28,$29,$30,$31,$32,$33,$34,$35,$36,$37,$38,$39,$40,$41,$42,$43)`;
/** Establishes a written exchange through the full coordinator (the API's commit), as the worker or the request would. */
async function establish(user, session, e) {
  const x = { user, session };
  const u = payload(e.content);
  const a = payload(e.reply);
  const token = await tokenOf(x);
  return server(EXCHANGE_SQL, [session, user, e.userTurn, randomUUID(), JSON.stringify(u.units), JSON.stringify(u.bundles), JSON.stringify(u.threads),
    JSON.stringify(u.lifecycles), JSON.stringify(u.live), e.assistantTurn, randomUUID(), JSON.stringify(a.units), JSON.stringify(a.bundles),
    JSON.stringify(a.threads), JSON.stringify(a.lifecycles), JSON.stringify(a.live), ...PROVENANCE, ...FOCUS_PROVENANCE, ...THREAD_PROVENANCE,
    ...CONTINUITY_PROVENANCE, LF_REDUCER_VERSION, token.sp, token.version]);
}
/** A completed written exchange through the text path's own commands. */
async function textExchange(user, session, { finalize = true, content = 'كان يوم طويل في الشغل.', reply = 'إيه اللي خلاه طويل؟' } = {}) {
  await owner();
  await q("UPDATE public.conversation_turns SET created_at = created_at - interval '2 days' WHERE user_id = $1", [user]);
  await asRole('authenticated', user);
  const userTurn = randomUUID();
  await rows('SELECT * FROM create_user_conversation_turn($1, $2, $3, $4)', [userTurn, session, content, null]);
  await asRole('service_role');
  await rows('SELECT * FROM claim_conversation_turn($1, $2, $3, $4, $5)', [session, user, userTurn, ...ROUTE]);
  let assistantTurn = null;
  if (finalize) {
    assistantTurn = randomUUID();
    await rows('SELECT * FROM finalize_conversation_turn_v2($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)',
      [session, user, userTurn, assistantTurn, reply, 'ALLOW', randomUUID(), null, null, null]);
  }
  await owner();
  await q('UPDATE public.conversation_turns SET created_at = clock_timestamp() WHERE id = $1', [userTurn]);
  if (assistantTurn) await q('UPDATE public.conversation_turns SET created_at = clock_timestamp() WHERE id = $1', [assistantTurn]);
  return { userTurn, assistantTurn, content, reply };
}
const enqueue = async (user, session, e, ownLease = null, assistant = e.assistantTurn) =>
  (await one('SELECT public.server_enqueue_text_exchange_recovery_v1($1, $2, $3, $4, $5) AS outcome', [user, session, e.userTurn, assistant, ownLease])).outcome;
const defer = async (user, session, e) =>
  (await one('SELECT public.server_defer_text_exchange_to_analysis_order_v1($1, $2, $3, $4) AS outcome', [user, session, e.userTurn, e.assistantTurn])).outcome;
const claim = (session, token) => one('SELECT * FROM public.server_claim_call_analysis_item_v1($1, $2)', [session, token]);
const settle = (session, callId, idx, half, token, outcome, code = null) =>
  one('SELECT * FROM public.server_settle_call_analysis_item_v1($1, $2, $3, $4, $5, $6, $7)', [session, callId, idx, half, token, outcome, code]);
const readiness = async (user, session, turn) => (await one('SELECT * FROM public.server_post_response_readiness_v1($1, $2, $3)', [user, session, turn])).frontier;
const recordFailure = (user, session, turn, cls) =>
  server('SELECT public.server_record_semantic_analysis_diagnostics_v1($1, $2, $3, $4, $5, $6, $7, $8)', [user, session, turn, 'TEXT', 'FAILED', cls, [], null]);
/** The session's order as the head reads it: call-less first, then each call's items. */
const orderOf = async (session) => {
  await owner();
  return rows(`SELECT q.call_id, q.call_turn_index AS idx, q.half, q.queue_state AS state, q.turn_id, q.assistant_turn_id, q.attempt_count AS attempts,
      q.provider_free, q.integrity_failures FROM voice_private.call_analysis_queue q LEFT JOIN voice_private.calls c ON c.id = q.call_id
      WHERE q.session_id = $1 ORDER BY (q.call_id IS NOT NULL), c.created_at, c.id, q.call_turn_index, CASE q.half WHEN 'EXCHANGE' THEN 0 WHEN 'USER' THEN 1 ELSE 2 END`, [session]);
};
const due = (session) => q("UPDATE voice_private.call_analysis_queue SET next_attempt_at = clock_timestamp() - interval '1 second' WHERE session_id = $1 AND next_attempt_at IS NOT NULL", [session]);
async function lease(user, session, turn, { live = true } = {}) {
  const id = randomUUID();
  await owner();
  await q(`INSERT INTO public.conversation_turn_work_leases (user_turn_id, user_id, session_id, lease_id, acquired_at, expires_at)
           VALUES ($1, $2, $3, $4, clock_timestamp() - interval '200 seconds', clock_timestamp() + CASE WHEN $5 THEN interval '100 seconds' ELSE interval '-1 second' END)`,
  [turn, user, session, id, live]);
  return id;
}
async function erase(user) {
  await owner();
  const [del] = await rows(`INSERT INTO personal_data_private.account_deletions (user_id, command_id, status, requested_at, final_at)
      VALUES ($1, gen_random_uuid(), 'SCHEDULED', clock_timestamp() - interval '8 days', clock_timestamp() - interval '1 day') RETURNING id`, [user]);
  assert.equal((await one('SELECT public.server_erase_account_v1($1) AS outcome', [del.id])).outcome, 'ERASED');
}

// ------------------------------------------------------------------ R0 catalogue
async function verifyCatalogue(report) {
  await report.section('R0a the recovery command and the recreated claim: postgres, definer, empty search_path, VOLATILE, service_role only; the internals no role\'s', async () => {
    await owner();
    for (const [fn, volatility, granted] of [[ENQUEUE, 'v', ['service_role']], [CLAIM, 'v', ['service_role']], [SETTLE, 'v', ['service_role']],
      [DEFER, 'v', ['service_role']], [LOCK, 'v', []], [NEXT_INDEX, 's', []], [HEAD, 's', []]]) {
      const [p] = await rows('SELECT pg_get_userbyid(proowner) AS owner, prosecdef AS definer, proconfig AS config, provolatile AS volatility FROM pg_proc WHERE oid = $1::regprocedure', [fn]);
      assert.deepEqual([p.owner, p.definer, p.config, p.volatility], ['postgres', true, ['search_path=""'], volatility], fn);
      for (const role of ['anon', 'authenticated', 'service_role']) {
        assert.equal((await rows("SELECT has_function_privilege($1, $2, 'EXECUTE') AS ok", [role, fn]))[0].ok, granted.includes(role), `${role} on ${fn}`);
      }
      assert.equal((await rows("SELECT has_function_privilege('public', $1, 'EXECUTE') AS ok", [fn]))[0].ok, false, `PUBLIC on ${fn}`);
    }
    const [sig] = await rows('SELECT pg_get_function_arguments($1::regprocedure) AS args, pg_get_function_result($1::regprocedure) AS result, pg_get_function_result($2::regprocedure) AS claim', [ENQUEUE, CLAIM]);
    assert.deepEqual([sig.args, sig.result], ['p_user_id uuid, p_session_id uuid, p_user_turn_id uuid, p_assistant_turn_id uuid, p_own_work_lease_id uuid DEFAULT NULL::uuid', 'text']);
    // The claim's row is 0191's plus provider_free (the API reads the columns by name).
    const claim0191 = STMT_0191_CLAIM.slice(STMT_0191_CLAIM.indexOf('RETURNS TABLE (') + 'RETURNS TABLE ('.length, STMT_0191_CLAIM.indexOf(')\nLANGUAGE'));
    const expected = `TABLE(${claim0191.replace(/\s+/gu, ' ').trim().replace('timestamptz', 'timestamp with time zone')}, provider_free boolean)`;
    assert.equal(sig.claim, expected);
  });
  await report.section('R0b the queue: the key is UNIQUE under 0190\'s name over 0190\'s columns; call_id nullable; the two CHECKs; the per-session call-less index; provider_free', async () => {
    await owner();
    const cons = Object.fromEntries((await rows(`SELECT conname, contype, pg_get_constraintdef(oid) AS def FROM pg_constraint
        WHERE conrelid = 'voice_private.call_analysis_queue'::regclass`)).map((r) => [r.conname, r]));
    assert.deepEqual([cons.call_analysis_queue_pk.contype, cons.call_analysis_queue_pk.def], ['u', 'UNIQUE (call_id, call_turn_index, half)']);
    assert.equal(Object.values(cons).filter((c) => c.contype === 'p').length, 0, 'no primary key remains (a key column may be NULL)');
    assert.equal(cons.call_analysis_queue_call_less_check.def, "CHECK (((call_id IS NOT NULL) OR (half = 'EXCHANGE'::text)))");
    assert.equal(cons.call_analysis_queue_provider_free_check.def, "CHECK (((NOT provider_free) OR (half = 'EXCHANGE'::text)))");
    assert.ok(cons.call_analysis_queue_call_fk && cons.call_analysis_queue_turn_fk && cons.call_analysis_queue_user_fk, 'the cascading keys are kept');
    const cols = Object.fromEntries((await rows(`SELECT attname, attnotnull, pg_get_expr(d.adbin, d.adrelid) AS dflt FROM pg_attribute a
        LEFT JOIN pg_attrdef d ON d.adrelid = a.attrelid AND d.adnum = a.attnum
        WHERE a.attrelid = 'voice_private.call_analysis_queue'::regclass AND a.attnum > 0 AND NOT a.attisdropped`)).map((r) => [r.attname, r]));
    assert.equal(cols.call_id.attnotnull, false, 'call_id nullable');
    for (const c of ['call_turn_index', 'half', 'user_id', 'session_id', 'turn_id']) assert.equal(cols[c].attnotnull, true, `${c} stays NOT NULL`);
    assert.deepEqual([cols.provider_free.attnotnull, cols.provider_free.dflt], [true, 'false']);
    const [{ idx }] = await rows("SELECT indexdef AS idx FROM pg_indexes WHERE schemaname = 'voice_private' AND indexname = 'call_analysis_queue_call_less_order_idx'");
    assert.equal(idx, 'CREATE UNIQUE INDEX call_analysis_queue_call_less_order_idx ON voice_private.call_analysis_queue USING btree (session_id, call_turn_index) WHERE (call_id IS NULL)');
    const [p] = await rows('SELECT * FROM voice_private.call_analysis_policy_v1()');
    assert.deepEqual([p.max_provider_attempts, p.retry_base_seconds, p.parked_retry_seconds, p.daily_attempt_budget, p.integrity_confirmations, p.item_lease_seconds],
      [3, 2, 300, 2000, 2, 120], '0191\'s L5 / B3 constants unchanged');
    const head = (await rows('SELECT prosrc FROM pg_proc WHERE oid = $1::regprocedure', [HEAD]))[0].prosrc;
    assert.match(head, /LEFT JOIN voice_private\.calls c ON c\.id = q\.call_id/u);
    // RE-ANCHORED by CROSS-TOPIC-KNOWLEDGE-LINKS-01 T6-B R3-5 (migration 0226; declared): on a chain that carries 0226 the
    // head orders a session's call-less items by their USER turn (created_at, id) before the index; 0221's own order
    // (call-less first, then each call as 0191 orders it) is otherwise the same.
    const sourceOrdered = (await rows("SELECT to_regproc('public.server_read_text_exchange_analysis_state_v1') IS NOT NULL AS x"))[0].x;
    assert.match(head, sourceOrdered
      ? /ORDER BY \(q\.call_id IS NOT NULL\), c\.created_at, c\.id, t\.created_at, t\.id, q\.call_turn_index,/u
      : /ORDER BY \(q\.call_id IS NOT NULL\), c\.created_at, c\.id, q\.call_turn_index,/u);
  });
}

// ------------------------------------------------------------------ behaviour
async function verifyBehaviour(report) {
  await q('BEGIN');
  try {
    await report.isolated('R1 the table: a call-less half refused, provider_free on a half refused, one call-less index per session, ON CONFLICT still infers the key', async () => {
      const A = await human();
      const s = await newSession(A);
      const s2 = await newSession(A);
      const e = await textExchange(A, s);
      await owner();
      const ins = (session, idx, half, assistant, extra = '') => q(`INSERT INTO voice_private.call_analysis_queue (call_id, call_turn_index, half, user_id, session_id, turn_id, assistant_turn_id${extra ? ', provider_free' : ''})
          VALUES (NULL, $1, $2, $3, $4, $5, $6${extra ? ', true' : ''})`, [idx, half, A, session, e.userTurn, assistant]);
      await rejected(() => ins(s, 1, 'USER', null), ['23514'], /call_analysis_queue_call_less_check/u);
      await rejected(() => ins(s, 1, 'ASSISTANT', null), ['23514'], /call_analysis_queue_call_less_check/u);
      await ins(s, 1, 'EXCHANGE', e.assistantTurn);
      await rejected(() => ins(s, 1, 'EXCHANGE', e.assistantTurn), ['23505'], /call_analysis_queue_call_less_order_idx/u);
      await ins(s2, 1, 'EXCHANGE', e.assistantTurn);
      // provider_free belongs to an EXCHANGE item only (a call's half, with its call named, is refused the flag).
      const x = await activeCall(A, await newSession(A));
      const t = await spokenTurn(x);
      await rejected(() => q("UPDATE voice_private.call_analysis_queue SET provider_free = true WHERE call_id = $1 AND half = 'USER'", [x.call]), ['23514'], /provider_free_check/u);
      // ON CONFLICT (call_id, call_turn_index, half) (the 0204 verifier, the CP1 corpus proof) still infers the key.
      await q(`INSERT INTO voice_private.call_analysis_queue (call_id, call_turn_index, half, user_id, session_id, turn_id, queue_state, settled_at)
               VALUES ($1, $2, 'USER', $3, $4, $5, 'COMPLETE', clock_timestamp())
               ON CONFLICT (call_id, call_turn_index, half) DO UPDATE SET queue_state = excluded.queue_state, settled_at = excluded.settled_at`, [x.call, t.idx, A, x.session, t.turn]);
      assert.deepEqual((await rows("SELECT queue_state FROM voice_private.call_analysis_queue WHERE call_id = $1 AND half = 'USER'", [x.call])).map((r) => r.queue_state), ['COMPLETE']);
    });

    await report.isolated('R2 ENQUEUED: earlier + this exchange oldest first, call-less 1..n, a later one not taken, attempts seeded from paid failures (capped); ALREADY_QUEUED writes nothing', async () => {
      const A = await human();
      const s = await newSession(A);
      const e1 = await textExchange(A, s);
      const e2 = await textExchange(A, s);
      const e3 = await textExchange(A, s);
      const e4 = await textExchange(A, s);
      // Paid history: e1 two timeouts and one unreachable (never counted) -> 2; e2 five paid -> capped at 3; e3 none -> 0.
      for (const cls of ['PROVIDER_TIMEOUT', 'PROVIDER_UNREACHABLE', 'PROVIDER_REJECTED']) await recordFailure(A, s, e1.userTurn, cls);
      for (const cls of ['PROVIDER_TIMEOUT', 'INTERNAL', 'STALE', 'PROVIDER_TIMEOUT', 'PROVIDER_REJECTED']) await recordFailure(A, s, e2.userTurn, cls);
      // The reply is derived when the caller does not name it (the post-response safety net knows only the turn).
      assert.equal(await enqueue(A, s, e3, null, null), 'ENQUEUED');
      const order = await orderOf(s);
      assert.deepEqual(order.map((i) => [i.call_id, i.idx, i.half, i.state, i.turn_id, i.assistant_turn_id, i.attempts, i.provider_free]), [
        [null, 1, 'EXCHANGE', 'PENDING', e1.userTurn, e1.assistantTurn, 2, false],
        [null, 2, 'EXCHANGE', 'PENDING', e2.userTurn, e2.assistantTurn, 3, false],
        [null, 3, 'EXCHANGE', 'PENDING', e3.userTurn, e3.assistantTurn, 0, false]], 'e4 (later) is not taken');
      assert.equal(await enqueue(A, s, e3), 'ALREADY_QUEUED');
      assert.equal(await enqueue(A, s, e1), 'ALREADY_QUEUED');
      assert.equal((await orderOf(s)).length, 3, 'ALREADY_QUEUED wrote nothing');
      // The next one joins after them.
      assert.equal(await enqueue(A, s, e4), 'ENQUEUED');
      assert.deepEqual((await orderOf(s)).map((i) => [i.idx, i.turn_id]).at(-1), [4, e4.userTurn]);
      // A named reply that is not this turn's is refused.
      await rejected(() => enqueue(A, s, { userTurn: e4.userTurn }, null, e3.assistantTurn), ['22023'], /TEXT_EXCHANGE_NOT_RECOVERABLE/u);
    });

    await report.isolated('R3 ALREADY_ESTABLISHED writes nothing; IN_PROGRESS while another live work lease of the session exists (own lease passed over; lapsed / other session ignored); refusals and roles', async () => {
      const A = await human();
      const B = await human();
      const s = await newSession(A);
      const other = await newSession(A);
      const e1 = await textExchange(A, s);
      assert.equal((await establish(A, s, e1)).length, 1, 'the full coordinator committed e1');
      assert.equal(await enqueue(A, s, e1), 'ALREADY_ESTABLISHED');
      assert.equal((await orderOf(s)).length, 0, 'nothing queued for an established exchange: no paid request after a success');
      const e2 = await textExchange(A, s);
      // Every exchange is admitted first: a live work lease holds the session at its in-flight bound (0131).
      const e3 = await textExchange(A, s);
      const noReply = await textExchange(A, s, { finalize: false });
      const eo = await textExchange(A, other);
      const mine = await lease(A, s, e2.userTurn);
      assert.equal(await enqueue(A, s, e2), 'IN_PROGRESS', 'a live lease the caller does not name');
      assert.equal(await enqueue(A, s, e2, randomUUID()), 'IN_PROGRESS', 'a lease id that is not the live one');
      assert.equal((await orderOf(s)).length, 0, 'IN_PROGRESS wrote nothing');
      // A lapsed lease and another session's live lease do not hold the recovery back.
      await q('UPDATE public.conversation_turn_work_leases SET expires_at = clock_timestamp() - interval \'1 second\' WHERE lease_id = $1', [mine]);

      await lease(A, other, eo.userTurn);
      assert.equal(await enqueue(A, s, e2), 'ENQUEUED', 'lapsed own-session lease, live other-session lease');
      // The request's own live lease is passed over.
      const own = await lease(A, s, e3.userTurn);
      assert.equal(await enqueue(A, s, e3, own), 'ENQUEUED', 'the caller\'s own lease');
      // Refusals: a turn with no reply, another person's exchange, a reply turn as the subject, nulls, a call turn.
      await rejected(() => enqueue(A, s, noReply, null, null), ['22023'], /TEXT_EXCHANGE_NOT_RECOVERABLE/u);
      await rejected(() => enqueue(B, s, e3), ['22023'], /TEXT_EXCHANGE_NOT_RECOVERABLE/u);
      await rejected(() => enqueue(A, s, { userTurn: e3.assistantTurn }, null, null), ['22023'], /TEXT_EXCHANGE_NOT_RECOVERABLE/u);
      await rejected(() => one('SELECT public.server_enqueue_text_exchange_recovery_v1(NULL, $1, $2, NULL, NULL)', [s, e3.userTurn]), ['22023'], /VOICE_REQUEST_INVALID/u);
      const x = await activeCall(A, await newSession(A));
      const t = await spokenTurn(x);
      await rejected(() => enqueue(A, x.session, { userTurn: t.turn }, null, null), ['22023'], /TEXT_EXCHANGE_NOT_RECOVERABLE/u);
      for (const role of ['anon', 'authenticated']) {
        await asRole(role, role === 'authenticated' ? A : undefined);
        await rejected(() => rows('SELECT public.server_enqueue_text_exchange_recovery_v1($1, $2, $3, NULL, NULL)', [A, s, e3.userTurn]), ['42501']);
        await owner();
      }
    });

    await report.isolated('R4 STRANDED (0210 D2): an exchange before the latest analysed USER turn is queued provider_free, and the claim hands the flag over', async () => {
      const A = await human();
      const s = await newSession(A);
      const old = await textExchange(A, s);
      const mid = await textExchange(A, s);
      assert.equal((await establish(A, s, mid)).length, 1);
      const fresh = await textExchange(A, s);
      assert.equal(await enqueue(A, s, fresh), 'ENQUEUED');
      assert.deepEqual((await orderOf(s)).map((i) => [i.idx, i.turn_id, i.provider_free]), [[1, old.userTurn, true], [2, fresh.userTurn, false]]);
      const c = await claim(s, randomUUID());
      assert.deepEqual([c.outcome, c.call_id, c.call_turn_index, c.half, c.turn_id, c.provider_free, c.attempt_count], ['CLAIMED', null, 1, 'EXCHANGE', old.userTurn, true, 1]);
    });

    await report.isolated('R5 the claim and the settlement on NULL keys: WAITING, lapsed claim reclaimed, RELEASE, backoff, PARKED at the bound, INTEGRITY twice -> ABANDONED, COMPLETE only when committed, IDLE', async () => {
      const A = await human();
      const s = await newSession(A);
      const e1 = await textExchange(A, s);
      const e2 = await textExchange(A, s);
      const e3 = await textExchange(A, s);
      await recordFailure(A, s, e2.userTurn, 'PROVIDER_TIMEOUT');
      await recordFailure(A, s, e2.userTurn, 'PROVIDER_TIMEOUT');
      assert.equal(await enqueue(A, s, e3), 'ENQUEUED');
      // e1: CLAIMED with a NULL call; another worker WAITS; the lapsed claim is reclaimed by another token.
      const t1 = randomUUID();
      const c1 = await claim(s, t1);
      assert.deepEqual([c1.outcome, c1.call_id, c1.call_turn_index, c1.half, c1.turn_id, c1.assistant_turn_id, c1.attempt_count, c1.provider_free],
        ['CLAIMED', null, 1, 'EXCHANGE', e1.userTurn, e1.assistantTurn, 1, false]);
      await owner();
      await q('UPDATE voice_private.session_semantic_leases SET lease_until = clock_timestamp() - interval \'1 second\' WHERE session_id = $1', [s]);
      const w = await claim(s, randomUUID());
      assert.deepEqual([w.outcome, w.call_id, w.call_turn_index], ['WAITING', null, 1], 'another worker waits for a live item claim');
      await q("UPDATE voice_private.call_analysis_queue SET lease_until = clock_timestamp() - interval '1 second' WHERE session_id = $1 AND call_turn_index = 1", [s]);
      const t2 = randomUUID();
      const c2 = await claim(s, t2);
      assert.deepEqual([c2.outcome, c2.call_turn_index, c2.attempt_count], ['CLAIMED', 1, 2], 'a dead worker\'s claim is reclaimed');
      assert.equal((await settle(s, null, 1, 'EXCHANGE', t1, 'RELEASE')).outcome, 'NOT_HOLDER', 'the dead worker cannot settle the new claim');
      // A NULL call names an EXCHANGE only.
      await rejected(() => settle(s, null, 1, 'USER', t2, 'RELEASE'), ['22023'], /VOICE_REQUEST_INVALID/u);
      // RELEASE refunds the attempt.
      assert.deepEqual(Object.values(await settle(s, null, 1, 'EXCHANGE', t2, 'RELEASE')).slice(0, 2), ['SETTLED', 'PENDING']);
      assert.equal((await orderOf(s))[0].attempts, 1);
      // A provider failure backs off; INTEGRITY twice abandons; the head moves on to e2.
      const t3 = randomUUID();
      assert.equal((await claim(s, t3)).outcome, 'CLAIMED');
      assert.equal((await settle(s, null, 1, 'EXCHANGE', t3, 'PROVIDER_FAILURE', 'PROVIDER_TIMEOUT')).queue_state, 'RETRY_WAIT');
      assert.equal((await claim(s, randomUUID())).outcome, 'WAITING', 'a backoff that is not due waits (no attempt spent)');
      assert.equal((await orderOf(s))[0].attempts, 2, 'waiting costs no attempt');
      await due(s);
      const t4 = randomUUID();
      assert.equal((await claim(s, t4)).outcome, 'CLAIMED');
      assert.equal((await settle(s, null, 1, 'EXCHANGE', t4, 'INTEGRITY_FAILURE', 'FULL_SEMANTIC_BATCH_INTEGRITY')).queue_state, 'RETRY_WAIT');
      await due(s);
      const t5 = randomUUID();
      assert.equal((await claim(s, t5)).outcome, 'CLAIMED');
      assert.equal((await settle(s, null, 1, 'EXCHANGE', t5, 'INTEGRITY_FAILURE', 'FULL_SEMANTIC_BATCH_INTEGRITY')).queue_state, 'ABANDONED_INTEGRITY');
      // e2 (seeded 2 paid failures): its first claim is attempt 3, the last paid one; a failure PARKS it (the bound).
      const t6 = randomUUID();
      const c6 = await claim(s, t6);
      assert.deepEqual([c6.outcome, c6.call_turn_index, c6.turn_id, c6.attempt_count], ['CLAIMED', 2, e2.userTurn, 3], 'the head skipped the abandoned item');
      assert.equal((await settle(s, null, 2, 'EXCHANGE', t6, 'PROVIDER_FAILURE', 'PROVIDER_UNREACHABLE')).queue_state, 'PARKED', 'one bound of three across request and worker');
      await due(s);
      const t7 = randomUUID();
      assert.deepEqual([(await claim(s, t7)).attempt_count], [4], 'a parked item is asked again (the worker decides provider-free past the bound)');
      // COMPLETE is refused until the exchange is committed, then settles.
      await rejected(() => settle(s, null, 2, 'EXCHANGE', t7, 'COMPLETE'), ['55000'], /CALL_ANALYSIS_ITEM_NOT_ESTABLISHED/u);
      assert.equal((await establish(A, s, e2)).length, 1);
      assert.deepEqual(Object.values(await settle(s, null, 2, 'EXCHANGE', t7, 'COMPLETE')).slice(0, 2), ['SETTLED', 'COMPLETE']);
      assert.equal((await settle(s, null, 2, 'EXCHANGE', t7, 'COMPLETE')).outcome, 'ALREADY_SETTLED');
      const t8 = randomUUID();
      assert.equal((await claim(s, t8)).turn_id, e3.userTurn);
      assert.equal((await establish(A, s, e3)).length, 1);
      assert.equal((await settle(s, null, 3, 'EXCHANGE', t8, 'COMPLETE')).queue_state, 'COMPLETE');
      assert.equal((await claim(s, randomUUID())).outcome, 'IDLE', 'an empty order is IDLE');
      assert.deepEqual((await orderOf(s)).map((i) => i.state), ['ABANDONED_INTEGRITY', 'COMPLETE', 'COMPLETE']);
    });

    await report.isolated('R6 one order: a later call does not re-adopt a call-less item, its USER half waits behind it (CALL_HALF_OUT_OF_ORDER); refused during the call; appended on the call after it ENDED', async () => {
      const A = await human();
      const s = await newSession(A);
      const e1 = await textExchange(A, s);
      assert.equal(await enqueue(A, s, e1), 'ENQUEUED');
      const x = await activeCall(A, s);
      await owner();
      assert.deepEqual((await rows('SELECT count(*)::int AS n FROM voice_private.call_analysis_queue WHERE turn_id = $1', [e1.userTurn]))[0].n, 1,
        'the activation\'s adoption does not queue the exchange twice');
      const t = await spokenTurn(x);
      await rejected(() => commitHalf(x, t.idx, 'USER', t.turn, t.content), ['55000'], /CALL_HALF_OUT_OF_ORDER/u);
      assert.deepEqual((await orderOf(s)).map((i) => [i.call_id, i.half, i.state]), [[null, 'EXCHANGE', 'PENDING'], [x.call, 'USER', 'PENDING']]);
      // The recovery of another exchange during the live call is refused (the call's order is never appended to).
      await owner();
      const pre = await rows('SELECT id FROM public.conversation_turns WHERE session_id = $1 AND role = \'USER\' ORDER BY created_at', [s]);
      assert.ok(pre.length >= 2);
      const e0 = { userTurn: randomUUID(), assistantTurn: randomUUID() };
      await q(`INSERT INTO public.conversation_turns (id, session_id, user_id, role, status, content, processing_path, routing_reason, completed_at, created_at)
               VALUES ($1, $3, $4, 'USER', 'COMPLETED', 'staged', 'FAST', 'RUNTIME_ROUTING_V2_FAST_DEFAULT', clock_timestamp(), clock_timestamp() - interval '10 days'),
                      ($2, $3, $4, 'ASSISTANT', 'COMPLETED', 'staged', 'FAST', 'RUNTIME_ROUTING_V2_FAST_DEFAULT', clock_timestamp(), clock_timestamp() - interval '10 days')`, [e0.userTurn, e0.assistantTurn, s, A]);
      await q('UPDATE public.conversation_turns SET source_turn_id = $1 WHERE id = $2', [e0.userTurn, e0.assistantTurn]);
      await rejected(() => enqueue(A, s, e0), ['55000'], /LIVE_CALL_IN_PROGRESS/u);
      // The call-less item settles (here: abandoned for integrity) -> the call's half is the head and commits.
      for (let i = 0; i < 2; i += 1) {
        await due(s);
        const tok = randomUUID();
        const c = await claim(s, tok);
        assert.deepEqual([c.outcome, c.call_id], ['CLAIMED', null]);
        await settle(s, null, 1, 'EXCHANGE', tok, 'INTEGRITY_FAILURE', 'FULL_SEMANTIC_BATCH_INTEGRITY');
      }
      assert.equal((await commitHalf(x, t.idx, 'USER', t.turn, t.content)).outcome, 'COMMITTED', 'the half commits once the earlier item is settled');
      // After the call ENDED, a recovery is appended on the call, after the call-less item and the call's items.
      assert.equal(await endCall(x), 'ENDED');
      assert.equal(await enqueue(A, s, e0), 'ENQUEUED');
      const order = await orderOf(s);
      assert.deepEqual(order.at(-1).call_id === x.call && order.at(-1).turn_id === e0.userTurn, true, JSON.stringify(order.map((i) => [i.call_id, i.idx, i.half])));
      assert.equal(order[0].call_id, null, 'the call-less item stays first');
    });

    await report.isolated('R7 the deferral of a session with no call appends call-less (DEFERRED), NOT_DEFERRED with nothing open; negative control: 0210\'s deferral refuses the same state', async () => {
      const A = await human();
      const s = await newSession(A);
      const e1 = await textExchange(A, s);
      assert.equal(await defer(A, s, e1), 'NOT_DEFERRED', 'nothing open: the text path establishes it');
      assert.equal(await enqueue(A, s, e1), 'ENQUEUED');
      const e2 = await textExchange(A, s);
      // Negative control: 0210's statement, in a savepoint, refuses a session with no call.
      await owner();
      await q('SAVEPOINT defer_0210');
      try {
        await q(STMT_0210_DEFER.replace('CREATE FUNCTION', 'CREATE OR REPLACE FUNCTION'));
        await rejected(() => defer(A, s, e2), ['55000'], /CALL_ANALYSIS_ORDER_INVALID/u);
      } finally {
        await owner();
        await q('ROLLBACK TO SAVEPOINT defer_0210');
        await q('RELEASE SAVEPOINT defer_0210');
      }
      assert.equal(await defer(A, s, e2), 'DEFERRED');
      assert.equal(await defer(A, s, e2), 'ALREADY_QUEUED');
      assert.deepEqual((await orderOf(s)).map((i) => [i.call_id, i.idx, i.turn_id]), [[null, 1, e1.userTurn], [null, 2, e2.userTurn]]);
    });

    await report.isolated('R8 0220\'s readiness: a live call-less item (each live state) PENDING, ABANDONED_INTEGRITY NEVER, committed + COMPLETE ESTABLISHED, nothing queued NOT_ESTABLISHED', async () => {
      const A = await human();
      const s = await newSession(A);
      const e1 = await textExchange(A, s);
      const e2 = await textExchange(A, s);
      assert.equal(await readiness(A, s, e2.userTurn), 'NOT_ESTABLISHED', 'nothing durable pending');
      assert.equal(await enqueue(A, s, e2), 'ENQUEUED');
      for (const [state, token, until, next] of [['PENDING', 'NULL', 'NULL', 'NULL'], ['CLAIMED', 'gen_random_uuid()', "clock_timestamp() + interval '1 minute'", 'NULL'],
        ['RETRY_WAIT', 'NULL', 'NULL', 'clock_timestamp()'], ['PARKED', 'NULL', 'NULL', 'clock_timestamp()']]) {
        await owner();
        await q(`UPDATE voice_private.call_analysis_queue SET queue_state = $2, claim_token = ${token}, lease_until = ${until}, next_attempt_at = ${next} WHERE turn_id = $1`, [e2.userTurn, state]);
        assert.equal(await readiness(A, s, e2.userTurn), 'PENDING', `${state}: live`);
        assert.equal(await readiness(A, s, e2.assistantTurn), 'PENDING', `${state}: its reply is the same exchange`);
      }
      await q("UPDATE voice_private.call_analysis_queue SET queue_state = 'PENDING', next_attempt_at = NULL WHERE turn_id = $1", [e2.userTurn]);
      for (let i = 0; i < 2; i += 1) {
        await due(s);
        const tok = randomUUID();
        assert.equal((await claim(s, tok)).turn_id, e1.userTurn);
        await settle(s, null, 1, 'EXCHANGE', tok, 'INTEGRITY_FAILURE', 'FULL_SEMANTIC_BATCH_INTEGRITY');
      }
      assert.equal(await readiness(A, s, e1.userTurn), 'NEVER', 'abandoned for integrity');
      assert.equal(await readiness(A, s, e2.userTurn), 'PENDING', 'a later exchange is not blocked by the abandoned one');
      const tok = randomUUID();
      assert.equal((await claim(s, tok)).turn_id, e2.userTurn, 'the head moved on');
      assert.equal((await establish(A, s, e2)).length, 1);
      assert.equal((await settle(s, null, 2, 'EXCHANGE', tok, 'COMPLETE')).queue_state, 'COMPLETE');
      assert.equal(await readiness(A, s, e2.userTurn), 'ESTABLISHED');
    });

    await report.isolated('R9 negative control: 0191\'s head and claim, re-installed, never see a call-less item (IDLE: the recovery would never run)', async () => {
      const A = await human();
      const s = await newSession(A);
      const e1 = await textExchange(A, s);
      assert.equal(await enqueue(A, s, e1), 'ENQUEUED');
      await owner();
      await q('SAVEPOINT order_0191');
      try {
        await q(STMT_0191_HEAD.replace('CREATE FUNCTION', 'CREATE OR REPLACE FUNCTION'));
        await q(`DROP FUNCTION ${CLAIM.replace('(uuid,uuid)', '(uuid, uuid)')}`);
        await q(STMT_0191_CLAIM);
        await q(`GRANT EXECUTE ON FUNCTION ${CLAIM} TO service_role`);
        assert.equal((await claim(s, randomUUID())).outcome, 'IDLE', '0191\'s order cannot see the call-less item');
      } finally {
        await owner();
        await q('ROLLBACK TO SAVEPOINT order_0191');
        await q('RELEASE SAVEPOINT order_0191');
      }
      assert.equal((await claim(s, randomUUID())).outcome, 'CLAIMED', '0221\'s order claims it');
    });

    await report.isolated('R10 the account erasure removes the person\'s call-less items; a deleted turn takes its item with it', async () => {
      const A = await human();
      const s = await newSession(A);
      const e1 = await textExchange(A, s);
      const e2 = await textExchange(A, s);
      assert.equal(await enqueue(A, s, e2), 'ENQUEUED');
      await owner();
      await q('DELETE FROM public.conversation_turns WHERE id = $1', [e1.assistantTurn]);
      assert.deepEqual((await orderOf(s)).map((i) => i.turn_id), [e2.userTurn], 'the item went with its reply');
      await erase(A);
      const [{ n }] = await rows('SELECT count(*)::int AS n FROM voice_private.call_analysis_queue WHERE user_id = $1', [A]);
      assert.equal(n, 0);
    });
  } finally {
    await q('ROLLBACK');
    await owner();
  }
  const [left] = await rows("SELECT count(*)::int AS n FROM voice_private.voice_launch_capability_states WHERE feature_flag_state <> 'DISABLED' OR launch_requirements_state <> 'UNSATISFIED'");
  assert.equal(left.n, 0, 'every scope DISABLED / UNSATISFIED again');
}

// ------------------------------------------------------------------ R11 concurrency (committed, then erased)
async function verifyConcurrency(report) {
  await report.section('R11 the same recovery twice at once: one ENQUEUED, the other waits on the order\'s lock and answers ALREADY_QUEUED; one item per exchange', async () => {
    const second = new pg.Client({ connectionString: process.env.DATABASE_URL });
    await second.connect();
    let A = null;
    try {
      await owner();
      A = await human();
      const s = await newSession(A);
      const e1 = await textExchange(A, s);
      const e2 = await textExchange(A, s);
      await q('BEGIN');
      await asRole('service_role');
      assert.equal((await rows('SELECT public.server_enqueue_text_exchange_recovery_v1($1, $2, $3, $4, NULL) AS o', [A, s, e2.userTurn, e2.assistantTurn]))[0].o, 'ENQUEUED');
      await second.query("SET lock_timeout = '20s'");
      await second.query('SET ROLE service_role');
      let settled = false;
      const racing = second.query('SELECT public.server_enqueue_text_exchange_recovery_v1($1, $2, $3, $4, NULL) AS o', [A, s, e2.userTurn, e2.assistantTurn])
        .then((r) => { settled = true; return r.rows[0].o; });
      await new Promise((resolve) => { setTimeout(resolve, 400); });
      assert.equal(settled, false, 'the second recovery waits on the order\'s lock');
      await q('COMMIT');
      assert.equal(await racing, 'ALREADY_QUEUED');
      await owner();
      const counts = await rows('SELECT turn_id, count(*)::int AS n FROM voice_private.call_analysis_queue WHERE session_id = $1 GROUP BY turn_id ORDER BY 2', [s]);
      assert.deepEqual(counts.map((c) => c.n), [1, 1], 'e1 and e2 once each');
      assert.deepEqual(new Set(counts.map((c) => c.turn_id)), new Set([e1.userTurn, e2.userTurn]));
    } finally {
      await q('ROLLBACK').catch(() => undefined);
      await second.end().catch(() => undefined);
      if (A) {
        await q('BEGIN');
        await erase(A);
        await q('COMMIT');
        await q("UPDATE voice_private.voice_launch_capability_states SET feature_flag_state = feature_flag_state WHERE false");
      }
      await owner();
    }
  });
}

runVerifier('0221', async (setStage) => {
  await rt.client.connect();
  await q("SET lock_timeout = '10s'");
  await q("SET statement_timeout = '600s'");
  const report = createScenarioReport('0221', { query: q, restore: () => owner() });
  setStage('catalogue');
  await verifyCatalogue(report);
  setStage('behaviour');
  await verifyBehaviour(report);
  setStage('concurrency');
  await verifyConcurrency(report);
  report.print();
  report.assertAllPassed();
}, () => rt.client.end().catch(() => undefined));
