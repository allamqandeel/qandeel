// CROSS-TOPIC-KNOWLEDGE-LINKS-01 (RECOVERY-01 Task 6): the Analysis Execution Architecture correction (the Product Owner's
// "Live Intelligence & Analysis Execution Recovery" decision, 2026-12-05) - verification of migration 0220 on a real
// PostgreSQL (the whole chain applied). Synthetic data only: no provider is called and no text of any real conversation
// exists in this file. Every behaviour scenario runs inside one transaction that is rolled back.
//
//   E0  catalogue: the three server functions (owner, definer posture, empty search_path, volatility, service_role only),
//       the write lease policy (15 s, no role's), 0191's policy and functions unchanged; the write lease acquire is 0191's
//       acquire statement plus exactly the declared edits; the housekeeping is 0213's statement plus exactly the declared
//       block; the two readiness indexes; the ordering epoch (an immutable constant no role's, = the migration's
//       transaction time); the ledger outcome CHECK = 0022's plus exactly FRONTIER_NOT_ESTABLISHED (with SKIPPED, through
//       0022's own finish command), an unknown code still refused
//   E1  the write lease = 0191's acquire rule on every branch (differential, the same state through both): NOT_FOUND,
//       NOT_REQUIRED (a text Session; an ENDED call with nothing open), ACQUIRED (an unended call; an ENDED call with an
//       open item), BUSY with the reservation; refusals and roles
//   E2  the lease against the worker: 15 s vs the worker's 120 s; the worker's claim is BUSY under a write lease; BUSY +
//       reservation honoured by the worker's next claim; a lapsed short lease is taken by the worker; release is fenced by
//       holder (an old holder cannot release a new owner's lease); a give-up release clears only its own reservation
//   E3  readiness frontier (four states) against the universe builder's and the 0072 helper's on every state: no reply
//       yet, an ASSISTANT source, a text exchange before / after establishment (NOT_ESTABLISHED: nothing durable pending), a
//       call exchange with its halves alive (PENDING) / established, a USER half abandoned while its reply's half is still
//       alive (PENDING: live wins) and then PREDECESSOR_ABANDONED (NEVER), an ASSISTANT half abandoned after a COMPLETE USER
//       half (NEVER), each live queue state PENDING / CLAIMED / RETRY_WAIT / PARKED (PENDING), an EXCHANGE item alive
//       (PENDING) / abandoned (NEVER); refusals (a foreign turn, another Session, nulls) and roles
//   E4  the predecessor rule: none; an earlier turn with no execution; RUNNING (also with a QUARANTINED outbox row);
//       COMPLETED / SKIPPED / QUARANTINED / FAILED; an outbox QUARANTINED with no execution; another person never; another
//       Session of the same person counts; a later turn never; a ConversationTurnFailed never; the order (created_at, id)
//       including an equal created_at; the earliest returned; the ordering epoch (a row created before it never blocks,
//       the same row at the epoch does)
//   E5  the housekeeping: no work - no clock advance under 0220, and the 0213 body DID advance it (negative control, the
//       0213 statement re-installed in a savepoint); work - the same effect under both bodies; world-only unchanged;
//       refusals unchanged
//   E6  performance: the readiness read for one person with 5,000 and 20,000 ConversationTurnCompleted rows beside other
//       people's rows; EXPLAIN ANALYZE and timings printed as 0220 EVIDENCE
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import process from 'node:process';
import { createPersonalReplayRuntime, runVerifier } from './replay-personal-verifier-support.mjs';
import { createScenarioReport } from './verifier-scenarios.mjs';
import { attributeFixtureSelf } from './verifier-memory-subject-fixture.mjs';
import { VOICE_CONSENT_V3 } from './qandeel-voice-0188-anchor.mjs';

const evidence = {};
const timed = async (runs, fn) => {
  const samples = [];
  for (let i = 0; i < runs; i += 1) { const t0 = performance.now(); await fn(); samples.push(performance.now() - t0); }
  samples.sort((x, y) => x - y);
  const at = (f) => Number(samples[Math.min(samples.length - 1, Math.floor(f * samples.length))].toFixed(2));
  return { runs, p50: at(0.5), p95: at(0.95), max: Number(samples.at(-1).toFixed(2)) };
};

const rt = createPersonalReplayRuntime(process.env.DATABASE_URL);
const { q, rows, asRole } = rt;
const owner = () => asRole('postgres');
const rejected = (operation, codes, message) => rt.rejected(operation, codes, message);

const WRITE_LEASE = 'public.server_acquire_session_semantic_write_lease_v1(uuid,uuid,uuid)';
const READINESS = 'public.server_post_response_readiness_v1(uuid,uuid,uuid)';
const HOUSEKEEPING = 'public.background_reevaluate_withdrawn_hypothesis_evidence_v2(uuid,uuid,integer)';
const POLICY = 'voice_private.session_semantic_write_lease_policy_v1()';
const EPOCH = 'voice_private.post_response_ordering_epoch_v1()';
const OUTCOMES_0022 = ['COMPLETED', 'SAFETY_SKIPPED', 'NOT_ELIGIBLE', 'INTENT_NOT_AUTHORIZED', 'ASSEMBLY_NOT_READY', 'AUTHORITY_REJECTED',
  'CANONICAL_MISMATCH', 'LEGACY_UNSUPPORTED', 'POISON_EVENT', 'MAX_ATTEMPTS', 'INDETERMINATE_EFFECT', 'EXECUTION_FAILED'];
const outcomeCheck = (codes) => `CHECK (((outcome_code IS NULL) OR (outcome_code = ANY (ARRAY[${codes.map((c) => `'${c}'::text`).join(', ')}]))))`;
const LEASE_0191 = 'public.server_acquire_session_semantic_lease_v1(uuid,uuid,uuid)';
const RELEASE_0191 = 'public.server_release_session_semantic_lease_v1(uuid,uuid)';
const migration = (name) => readFileSync(new URL(`./migrations/${name}`, import.meta.url), 'utf8').replace(/\r\n/gu, '\n');
const M0191 = migration('0191_s8b_05_live_call_ordered_halves_v1.sql');
const M0213 = migration('0213_cross_topic_knowledge_links_01_v1.sql');
const M0220 = migration('0220_cross_topic_knowledge_links_01_analysis_execution_v1.sql');
/** One CREATE FUNCTION statement of a migration, from its head to the end of its dollar-quoted body. */
function statement(text, head, end) {
  const start = text.indexOf(head);
  assert.ok(start >= 0 && text.indexOf(head, start + 1) < 0, `exactly one ${head.slice(0, 80)}`);
  const stop = text.indexOf(end, start);
  assert.ok(stop > start, `the end of ${head.slice(0, 80)}`);
  return text.slice(start, stop + end.length);
}
const bodyOf = (stmt) => stmt.slice(stmt.indexOf('$$') + 2, stmt.lastIndexOf('$$'));
const STMT_0191_ACQUIRE = statement(M0191, 'CREATE FUNCTION public.server_acquire_session_semantic_lease_v1(', 'END$$;');
const STMT_0213_HOUSEKEEPING = statement(M0213, 'CREATE FUNCTION public.background_reevaluate_withdrawn_hypothesis_evidence_v2(', 'END;$$;');
/** The predecessor read of 0220's readiness as written in the migration, with the person, the source's created_at and id as $1..$3. */
const PREDECESSOR_STATEMENT = (() => {
  const body = bodyOf(statement(M0220, 'CREATE FUNCTION public.server_post_response_readiness_v1(', 'END$$;'));
  const start = body.indexOf('  SELECT t.id INTO v_predecessor');
  assert.ok(start >= 0, 'the predecessor read of 0220');
  const stmt = body.slice(start, body.indexOf('LIMIT 1;', start) + 'LIMIT 1'.length);
  return stmt.replace(' INTO v_predecessor', '').replaceAll('p_user_id', '$1')
    .replace('(source_row.created_at, source_row.id)', '($2::timestamptz, $3::uuid)');
})();
const STMT_0220_HOUSEKEEPING = statement(M0220, 'CREATE OR REPLACE FUNCTION public.background_reevaluate_withdrawn_hypothesis_evidence_v2(', 'END;$$;');

// ------------------------------------------------------------------ helpers (the 0191 verifier's fixtures)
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
  await rows("SELECT * FROM voice_private.set_voice_launch_capability_v1($1, $2, $3, 'verify-0220', 'real-PostgreSQL proof')",
    [scope, flag, requirements]);
}
const grant = async (user) =>
  (await one('SELECT * FROM public.server_grant_voice_recording_consent_v1($1, $2, $3)', [user, randomUUID(), VOICE_CONSENT_V3])).outcome;
async function activeCall(existing = null) {
  const user = existing?.user ?? await human();
  const session = existing?.session ?? await newSession(user);
  await setGate();
  if (!existing) assert.equal(await grant(user), 'GRANTED');
  const client = randomUUID();
  const call = randomUUID();
  assert.equal((await one('SELECT * FROM public.server_begin_call_v1($1, $2, $3, $4)', [user, session, call, client])).outcome, 'BEGUN');
  const a = await one('SELECT * FROM public.server_activate_call_v1($1, $2, 1)', [user, call]);
  assert.equal(a.outcome, 'ACTIVE');
  return { user, session, client, call, recording: a.recording_id, epoch: 1, next: { USER: 0, QANDEEL: 0 }, end: { USER: 0, QANDEEL: 0 } };
}
async function audio(x, track, endMs) {
  const r = await one('SELECT * FROM public.server_add_call_segment_v2($1, $2, $3, $4, $5, $6, $7, 4096, 20)',
    [x.user, x.recording, x.epoch, track, x.next[track], x.end[track], endMs]);
  assert.equal(r.outcome, 'ADDED', `${track} ${x.end[track]}-${endMs}`);
  x.next[track] += 1;
  x.end[track] = endMs;
}
const COMMIT_SQL = 'SELECT * FROM public.server_commit_live_call_turn_v1($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)';
const commitArgs = (x, o = {}) => [x.user, x.call, x.epoch, o.turn ?? randomUUID(), o.commit ?? randomUUID(), 'SPEECH',
  o.content ?? 'أنا بخير والحمد لله', o.band ?? 'HIGH', o.start ?? 0, o.end ?? x.end.USER, [], randomUUID(), randomUUID()];
const safety = async (x, idx, disposition = 'ALLOW') =>
  (await one('SELECT * FROM public.server_store_call_turn_safety_v1($1, $2, $3, $4)', [x.user, x.call, idx, disposition])).outcome;
const segment = async (x, idx, seq, text, start, endMs) =>
  (await one('SELECT * FROM public.server_register_call_reply_segment_v1($1, $2, $3, $4, $5, $6, $7, $8, $9)',
    [x.user, x.call, x.epoch, idx, seq, text, start, endMs, []])).outcome;
const finish = async (x, idx, state, produced) =>
  (await one('SELECT * FROM public.server_finish_call_reply_generation_v1($1, $2, $3, $4, $5, $6)', [x.user, x.call, x.epoch, idx, state, produced])).outcome;
const close = (x, idx, reason) =>
  one('SELECT * FROM public.server_close_live_call_exchange_v1($1, $2, $3, $4, $5, $6, $7)', [x.user, x.call, x.epoch, idx, reason, randomUUID(), randomUUID()]);
const endCall = async (x, reason = 'USER_ENDED') => (await one('SELECT * FROM public.server_end_call_v1($1, $2, $3, $4)', [x.user, x.call, x.epoch, reason])).outcome;
async function spokenTurn(x, o = {}) {
  await audio(x, 'USER', x.end.USER + 1000);
  const r = await one(COMMIT_SQL, commitArgs(x, { ...o, start: x.end.USER - 1000 }));
  assert.equal(r.outcome, 'COMMITTED');
  assert.equal(await safety(x, r.call_turn_index, 'ALLOW'), 'STORED');
  return { idx: r.call_turn_index, turn: r.turn_id, content: o.content ?? 'أنا بخير والحمد لله' };
}
async function playedReply(x, idx, text = 'تمام، احكيلي أكتر.') {
  assert.equal(await segment(x, idx, 0, text, 0, 400), 'REGISTERED');
  assert.equal(await finish(x, idx, 'COMPLETE', 400), 'FINISHED');
  const start = x.end.QANDEEL;
  const p = await one('SELECT * FROM public.server_confirm_call_playout_v1($1, $2, $3, $4, $5, $6)', [x.user, x.call, x.epoch, idx, 400, start]);
  assert.equal(p.outcome, 'ADVANCED');
  await audio(x, 'QANDEEL', start + 400);
  const c = await close(x, idx, 'PLAYED_OUT');
  assert.equal(c.outcome, 'CLOSED');
  return { turn: c.assistant_turn_id, content: text };
}
const points = (value) => Array.from(value);
const clockOf = async (session) =>
  (await rows('SELECT current_sp AS sp, same_sp_event_sequence::text AS seq FROM public.session_semantic_clocks WHERE session_id = $1', [session]))[0];
const versionOf = async (user) =>
  (await rows('SELECT COALESCE((SELECT current_version FROM public.conversation_world_thread_identity_clocks WHERE user_id = $1), 0)::text AS v', [user]))[0].v;
const tokenOf = async (x) => ({ ...(await clockOf(x.session)), version: await versionOf(x.user) });
function payload(content) {
  if (!content) return { units: [], bundles: [], threads: [], lifecycles: [], live: [] };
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
const HALF_SQL = `SELECT * FROM public.commit_conversation_units_call_half_v1($1,$2,$3,$4,$5,$6,$7,$8::jsonb,$9::jsonb,$10::jsonb,$11::jsonb,$12::jsonb,
  $13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,$25,$26,$27,$28,$29,$30,$31,$32,$33,$34,$35,$36,$37,$38,$39,$40)`;
async function commitHalf(x, idx, half, turn, content) {
  const p = payload(content);
  const token = await tokenOf(x);
  return one(HALF_SQL, [x.session, x.user, x.call, idx, half, turn, randomUUID(), JSON.stringify(p.units), JSON.stringify(p.bundles), JSON.stringify(p.threads),
    JSON.stringify(p.lifecycles), JSON.stringify(p.live), ...PROVENANCE, ...FOCUS_PROVENANCE, ...THREAD_PROVENANCE, ...CONTINUITY_PROVENANCE,
    LF_REDUCER_VERSION, token.sp, token.seq, token.version]);
}
const EXCHANGE_SQL = `SELECT * FROM public.commit_finalized_exchange_with_full_semantic_chain_v1(
  $1,$2,$3,$4,$5::jsonb,$6::jsonb,$7::jsonb,$8::jsonb,$9::jsonb,$10,$11,$12::jsonb,$13::jsonb,$14::jsonb,$15::jsonb,$16::jsonb,
  $17,$18,$19,$20,$21,$22,$23,$24,$25,$26,$27,$28,$29,$30,$31,$32,$33,$34,$35,$36,$37,$38,$39,$40,$41,$42,$43,$44)`;
async function commitExchange(x, userTurn, userContent, assistantTurn, assistantContent) {
  const u = payload(userContent);
  const a = payload(assistantContent);
  const token = await tokenOf(x);
  return server(EXCHANGE_SQL, [x.session, x.user, userTurn, randomUUID(), JSON.stringify(u.units), JSON.stringify(u.bundles), JSON.stringify(u.threads),
    JSON.stringify(u.lifecycles), JSON.stringify(u.live), assistantTurn, randomUUID(), JSON.stringify(a.units), JSON.stringify(a.bundles),
    JSON.stringify(a.threads), JSON.stringify(a.lifecycles), JSON.stringify(a.live), ...PROVENANCE, ...FOCUS_PROVENANCE, ...THREAD_PROVENANCE,
    ...CONTINUITY_PROVENANCE, LF_REDUCER_VERSION, token.sp, token.seq, token.version]);
}
/** A completed text exchange through the text path's own commands (finalize writes its ConversationTurnCompleted). */
async function textExchange(user, session, content = 'كان يوم طويل في الشغل.', reply = 'إيه اللي خلاه طويل؟', { finalize = true } = {}) {
  // The turn admission windows (0131) count the person's recent USER turns: the earlier fixture turns are moved back in
  // time together (their order kept), so a scenario may stage more exchanges than one window admits.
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
const claim = (session, token) => one('SELECT * FROM public.server_claim_call_analysis_item_v1($1, $2)', [session, token]);
const settle = (x, idx, half, token, outcome, code = null) =>
  one('SELECT * FROM public.server_settle_call_analysis_item_v1($1, $2, $3, $4, $5, $6, $7)', [x.session, x.call, idx, half, token, outcome, code]);
const writeLease = (user, session, holder) => one(`SELECT * FROM ${WRITE_LEASE.replace(/\(.*$/u, '')}($1, $2, $3)`, [user, session, holder]);
const lease0191 = (user, session, holder) => one(`SELECT * FROM ${LEASE_0191.replace(/\(.*$/u, '')}($1, $2, $3)`, [user, session, holder]);
const release = (session, holder) => one('SELECT * FROM public.server_release_session_semantic_lease_v1($1, $2)', [session, holder]);
const leaseRow = async (session) => (await rows(`SELECT holder, holder_kind, reserved_by,
    extract(epoch FROM lease_until - acquired_at)::float8 AS held_for, extract(epoch FROM reserved_until - clock_timestamp())::float8 AS reserved_for,
    lease_until > clock_timestamp() AS live FROM voice_private.session_semantic_leases WHERE session_id = $1`, [session]))[0] ?? null;
const readiness = (user, session, turn) => one(`SELECT * FROM ${READINESS.replace(/\(.*$/u, '')}($1, $2, $3)`, [user, session, turn]);
/** Abandons the head item of the call's order for a confirmed integrity failure, through the worker's own commands (B3). */
async function abandonHead(x, idx, half) {
  const tok = randomUUID();
  const c1 = await claim(x.session, tok);
  assert.deepEqual([c1.outcome, c1.call_turn_index, c1.half], ['CLAIMED', idx, half], JSON.stringify(c1));
  assert.equal((await settle(x, idx, half, tok, 'INTEGRITY_FAILURE', 'FULL_SEMANTIC_BATCH_INTEGRITY')).queue_state, 'RETRY_WAIT');
  await q("UPDATE voice_private.call_analysis_queue SET next_attempt_at = clock_timestamp() - interval '1 second' WHERE call_id = $1 AND call_turn_index = $2 AND half = $3", [x.call, idx, half]);
  assert.equal((await claim(x.session, tok)).outcome, 'CLAIMED');
  assert.equal((await settle(x, idx, half, tok, 'INTEGRITY_FAILURE', 'FULL_SEMANTIC_BATCH_INTEGRITY')).queue_state, 'ABANDONED_INTEGRITY');
}
async function execution(user, session, turn, state = 'RUNNING') {
  const id = randomUUID();
  await owner();
  await q(`INSERT INTO public.post_response_intelligence_executions (id, event_id, user_id, session_id, source_turn_id, event_version, processing_path,
             safety_disposition, state, current_stage, outcome_code, terminal_at)
           VALUES ($1, $2, $3, $4, $5, '2.0', 'FAST', 'ALLOW', $6, 'VERIFIER_0220', $7, CASE WHEN $6 = 'RUNNING' THEN NULL ELSE clock_timestamp() END)`,
  [id, randomUUID(), user, session, turn, state, state === 'RUNNING' ? null : ({ COMPLETED: 'COMPLETED', SKIPPED: 'NOT_ELIGIBLE', QUARANTINED: 'MAX_ATTEMPTS', FAILED: 'EXECUTION_FAILED' })[state]]);
  return id;
}
/**
 * The frontier as the universe builder answers it (the dispatcher's only frontier read), and as the 0072 helper states it,
 * for a RUNNING execution of the source turn; the builder stores a universe only when established.
 */
async function builderFrontier(execId) {
  const [{ u }] = await server('SELECT public.build_hypothesis_subject_grounding_universe_v1($1) AS u', [execId]);
  await owner();
  const [{ c }] = await rows('SELECT public.post_response_source_causal_frontier_v1($1) AS c', [execId]);
  const builder = u.status === 'SOURCE_SEMANTIC_FRONTIER_NOT_ESTABLISHED' ? 'NOT_ESTABLISHED' : ('frontierSp' in u ? 'ESTABLISHED' : `UNEXPECTED ${JSON.stringify(u)}`);
  return { builder, helper: c.established ? 'ESTABLISHED' : 'NOT_ESTABLISHED' };
}
/** Asserts readiness against the builder and the helper: ESTABLISHED alike; PENDING, NOT_ESTABLISHED and NEVER are all "not established" to them. */
async function frontierAgrees(user, session, turn, execId, expected, label) {
  const r = await readiness(user, session, turn);
  const b = await builderFrontier(execId);
  assert.equal(r.frontier, expected, `${label}: readiness`);
  const asBuilder = expected === 'ESTABLISHED' ? 'ESTABLISHED' : 'NOT_ESTABLISHED';
  assert.deepEqual([b.builder, b.helper], [asBuilder, asBuilder], `${label}: the universe builder and the 0072 helper`);
  return { label, readiness: r.frontier, builder: b.builder, helper: b.helper };
}
// The A3 predecessor fixtures: turns and outbox rows staged directly (the order law is the turns' own (created_at, id)).
async function stagedTurn(user, session, at, { id = randomUUID(), role = 'USER' } = {}) {
  await owner();
  await q(`INSERT INTO public.conversation_turns (id, session_id, user_id, role, status, content, created_at) VALUES ($1, $2, $3, $4, 'COMPLETED', 'staged', $5)`,
    [id, session, user, role, at]);
  return id;
}
async function outbox(user, session, turn, { status = 'PENDING', type = 'ConversationTurnCompleted' } = {}) {
  await owner();
  await q(`INSERT INTO public.runtime_event_outbox (event_id, event_type, event_version, subject_user_id, subject_session_id, subject_turn_id, schema_ref, payload,
             status, published_at, transport_message_id)
           VALUES ($1, $2, CASE WHEN $2 = 'ConversationTurnCompleted' THEN '2.0' ELSE '1.0' END, $3, $4, $5, 'verifier-0220', '{}'::jsonb, $6,
                   CASE WHEN $6 = 'PUBLISHED' THEN clock_timestamp() END, CASE WHEN $6 = 'PUBLISHED' THEN 'verifier-0220' END)`,
  [randomUUID(), type, user, session, turn, status]);
}
const pendingOf = async (user, session, turn) => (await readiness(user, session, turn)).pending_predecessor_turn_id;
// The E5 housekeeping fixtures (the 0213 verifier's).
async function reading(user, scope, supporting = []) {
  const id = randomUUID();
  await owner();
  await q(`INSERT INTO public.hypotheses (id, user_id, statement, type, domain, scope, origin, status, version, supporting_evidence_ids, contradicting_evidence_ids, assumptions)
           VALUES ($1, $2, $3, 'BEHAVIORAL', 'WORK', $4, 'SYSTEM_GENERATED', 'ACTIVE', 1, $5, '{}', ARRAY['Deadlines matter to you.'])`,
  [id, user, `verifier-0220 statement (${id.slice(-4)}).`, scope, supporting]);
  return id;
}
async function memory(user, content) {
  const id = randomUUID();
  await owner();
  await q("INSERT INTO public.memories (id, user_id, scope, type, content, source, confidence, importance, status) VALUES ($1, $2, 'USER', 'PERSONAL_FACT', $3, 'USER_STATED', 0.9, 0.5, 'ACTIVE')",
    [id, user, content]);
  await attributeFixtureSelf(rt.client, id, user);
  return id;
}
const forget = async (user, memoryId) => { await owner(); await rows('SELECT id FROM public.server_mark_memory_deleted_v1($1, $2)', [user, memoryId]); };
async function nextTransaction() {
  await owner();
  await q("SELECT set_config('qandeel.historical_capture_context', '', true)");
}
const housekeep = async (user, turn, limit = 32) => {
  const [{ n }] = await server(`SELECT ${HOUSEKEEPING.replace(/\(.*$/u, '')}($1, $2, $3) AS n`, [user, turn, limit]);
  return n;
};
/** Runs `work` with the 0213 housekeeping statement re-installed, inside a savepoint that is rolled back (the negative control). */
async function under0213(work) {
  await owner();
  await q('SAVEPOINT body_0213');
  try {
    await q(STMT_0213_HOUSEKEEPING.replace('CREATE FUNCTION', 'CREATE OR REPLACE FUNCTION'));
    const src = (await rows("SELECT prosrc FROM pg_proc WHERE oid = $1::regprocedure", [HOUSEKEEPING]))[0].prosrc;
    assert.equal(src.includes('CTKL-01 (0220)'), false, 'the 0213 body is the one in place');
    return await work();
  } finally {
    await owner();
    await q('ROLLBACK TO SAVEPOINT body_0213');
    await q('RELEASE SAVEPOINT body_0213');
  }
}

// ------------------------------------------------------------------ E0 catalogue
async function verifyCatalogue(report) {
  await report.section('E0a the three server functions: postgres, definer, empty search_path, volatility, service_role only; the policy no role\'s; 0191\'s unchanged', async () => {
    await owner();
    for (const [fn, volatility, granted] of [[WRITE_LEASE, 'v', ['service_role']], [READINESS, 's', ['service_role']], [HOUSEKEEPING, 'v', ['service_role']],
      [POLICY, 'i', []], [EPOCH, 'i', []], [LEASE_0191, 'v', ['service_role']], [RELEASE_0191, 'v', ['service_role']]]) {
      const [p] = await rows('SELECT pg_get_userbyid(proowner) AS owner, prosecdef AS definer, proconfig AS config, provolatile AS volatility FROM pg_proc WHERE oid = $1::regprocedure', [fn]);
      assert.deepEqual([p.owner, p.definer, p.config, p.volatility], ['postgres', true, ['search_path=""'], volatility], fn);
      for (const role of ['anon', 'authenticated', 'service_role']) {
        assert.equal((await rows("SELECT has_function_privilege($1, $2, 'EXECUTE') AS ok", [role, fn]))[0].ok, granted.includes(role), `${role} on ${fn}`);
      }
      assert.equal((await rows("SELECT has_function_privilege('public', $1, 'EXECUTE') AS ok", [fn]))[0].ok, false, `PUBLIC on ${fn}`);
    }
    const [r] = await rows('SELECT pg_get_function_result($1::regprocedure) AS lease, pg_get_function_result($2::regprocedure) AS ready, pg_get_function_arguments($2::regprocedure) AS args, pg_get_function_result($3::regprocedure) AS lease0191', [WRITE_LEASE, READINESS, LEASE_0191]);
    assert.deepEqual([r.lease, r.ready, r.args], [r.lease0191, 'TABLE(frontier text, pending_predecessor_turn_id uuid)', 'p_user_id uuid, p_session_id uuid, p_source_turn_id uuid']);
    assert.deepEqual(await rows(`SELECT ${POLICY.replace('()', '')}() AS s`), [{ s: 15 }], 'the write lease is 15 s');
    const [p] = await rows('SELECT * FROM voice_private.call_analysis_policy_v1()');
    assert.deepEqual([p.item_lease_seconds, p.reservation_seconds], [120, 10], '0191\'s item lease and reservation are unchanged');
    // 0191's acquire and release are their 0191 statements (no later migration redefines them).
    const live0191 = (await rows('SELECT prosrc FROM pg_proc WHERE oid = $1::regprocedure', [LEASE_0191]))[0].prosrc;
    assert.equal(live0191, bodyOf(STMT_0191_ACQUIRE), '0191\'s acquire, live, is its 0191 statement');
  });
  await report.section('E0b the write lease is 0191\'s acquire statement plus exactly the declared edits; the housekeeping is 0213\'s plus exactly the declared block', async () => {
    await owner();
    const live = (await rows('SELECT prosrc FROM pg_proc WHERE oid = $1::regprocedure', [WRITE_LEASE]))[0].prosrc;
    const expected = bodyOf(STMT_0191_ACQUIRE)
      .replace('  policy record;\n', '  policy record;\n  v_write_lease_seconds integer;\n')
      .replace('  SELECT * INTO policy FROM voice_private.call_analysis_policy_v1();\n',
        '  SELECT * INTO policy FROM voice_private.call_analysis_policy_v1();\n  SELECT w.write_lease_seconds INTO v_write_lease_seconds FROM voice_private.session_semantic_write_lease_policy_v1() w;\n')
      .replace("'POST_RESPONSE', policy.item_lease_seconds)", "'POST_RESPONSE', v_write_lease_seconds)");
    assert.notEqual(expected, bodyOf(STMT_0191_ACQUIRE), 'the edits apply');
    assert.equal(live, expected, 'the write lease acquire = 0191\'s acquire with the write lease length only');
    const hk = (await rows('SELECT prosrc FROM pg_proc WHERE oid = $1::regprocedure', [HOUSEKEEPING]))[0].prosrc;
    assert.equal(hk, bodyOf(STMT_0220_HOUSEKEEPING), 'the live housekeeping is 0220\'s statement');
    const block = hk.slice(hk.indexOf('    -- CTKL-01 (0220)'), hk.indexOf('  END IF;\n  RETURN public.reevaluate_withdrawn'));
    const without = hk.replace(block, '    IF FOUND THEN\n      PERFORM public.historical_capture_begin_v1(execution_row.user_id, execution_row.session_id, false);\n    END IF;\n');
    assert.equal(without, bodyOf(STMT_0213_HOUSEKEEPING), 'the housekeeping = 0213\'s body with exactly the declared block in place of its unconditional capture');
    const sig = await rows('SELECT pg_get_function_arguments($1::regprocedure) AS a, pg_get_function_result($1::regprocedure) AS r', [HOUSEKEEPING]);
    assert.deepEqual(sig, [{ a: 'p_user_id uuid, p_source_turn_id uuid, p_limit integer DEFAULT 32', r: 'integer' }]);
  });
  await report.section('E0c the readiness indexes: the person\'s ConversationTurnCompleted rows by creation (the epoch bound); the Live Focus batches by source turn', async () => {
    await owner();
    const idx = Object.fromEntries((await rows("SELECT indexname, indexdef FROM pg_indexes WHERE indexname IN ('runtime_event_outbox_turn_completed_epoch_idx', 'conversation_live_focus_commit_batches_source_turn_idx')")).map((r) => [r.indexname, r.indexdef]));
    assert.match(idx.runtime_event_outbox_turn_completed_epoch_idx, /ON public\.runtime_event_outbox USING btree \(subject_user_id, created_at\) INCLUDE \(subject_turn_id, status\) WHERE \(event_type = 'ConversationTurnCompleted'::text\)$/u);
    assert.match(idx.conversation_live_focus_commit_batches_source_turn_idx, /ON public\.conversation_live_focus_commit_batches USING btree \(source_turn_id\)/u);
  });
  await report.section('E0d the ordering epoch (immutable, no role\'s, one recorded constant) and the ledger outcome CHECK (0022\'s plus exactly FRONTIER_NOT_ESTABLISHED)', async () => {
    await owner();
    const [e] = await rows(`SELECT ${EPOCH.replace('()', '')}() AS epoch, clock_timestamp() AS now, pg_get_functiondef($1::regprocedure) AS def`, [EPOCH]);
    assert.ok(e.epoch instanceof Date && e.epoch <= e.now, 'the epoch is a past instant');
    assert.match(e.def, /AS \$function\$\n {2}SELECT '[^']+'::timestamptz;\n\$function\$/u, 'the epoch is one recorded constant, not a clock read');
    const [{ def }] = await rows(`SELECT pg_get_constraintdef(oid) AS def FROM pg_constraint
                                   WHERE conrelid = 'public.post_response_intelligence_executions'::regclass AND conname = 'post_response_intelligence_executions_outcome_code_check'`);
    assert.equal(def, outcomeCheck([...OUTCOMES_0022, 'FRONTIER_NOT_ESTABLISHED']), 'every 0022 code kept, exactly one added');
    assert.match(M0220, /DROP CONSTRAINT post_response_intelligence_executions_outcome_code_check,\n {2}ADD CONSTRAINT post_response_intelligence_executions_outcome_code_check/u);
    const [{ pairing }] = await rows(`SELECT pg_get_constraintdef(oid) AS pairing FROM pg_constraint
                                       WHERE conrelid = 'public.post_response_intelligence_executions'::regclass AND conname = 'post_response_intelligence_executions_frontier_outcome_check'`);
    assert.equal(pairing, "CHECK (((outcome_code IS DISTINCT FROM 'FRONTIER_NOT_ESTABLISHED'::text) OR ((state = 'SKIPPED'::text) AND (current_stage = ANY (ARRAY['FRONTIER_NEVER'::text, 'FRONTIER_WAIT_CEILING'::text])))))",
      'FRONTIER_NOT_ESTABLISHED is bound to SKIPPED at FRONTIER_NEVER or FRONTIER_WAIT_CEILING');
    // Through 0022's own finish command: SKIPPED with the new code and either declared stage; every 0022 code still
    // accepted; an unknown code still refused (23514).
    await q('BEGIN');
    try {
      const A = await human();
      const s = await newSession(A);
      const finish = (id, state, code, stage) => server('SELECT public.finish_post_response_intelligence_execution_v1($1, $2, $3, $4) AS ok', [id, state, code, stage]);
      for (const stage of ['FRONTIER_NEVER', 'FRONTIER_WAIT_CEILING']) {
        const id = await execution(A, s, await stagedTurn(A, s, new Date().toISOString()));
        assert.deepEqual(await finish(id, 'SKIPPED', 'FRONTIER_NOT_ESTABLISHED', stage), [{ ok: true }]);
        await owner();
        assert.deepEqual(await rows('SELECT state, outcome_code, current_stage, terminal_at IS NOT NULL AS ended FROM public.post_response_intelligence_executions WHERE id = $1', [id]),
          [{ state: 'SKIPPED', outcome_code: 'FRONTIER_NOT_ESTABLISHED', current_stage: stage, ended: true }]);
      }
      for (const code of OUTCOMES_0022) {
        const id = await execution(A, s, await stagedTurn(A, s, new Date().toISOString()));
        assert.deepEqual(await finish(id, 'FAILED', code, 'VERIFIER_0220'), [{ ok: true }], `0022's ${code} is kept`);
      }
      const other = await execution(A, s, await stagedTurn(A, s, new Date().toISOString()));
      await rejected(() => finish(other, 'SKIPPED', 'FRONTIER_NEVER', 'FRONTIER_NEVER'), ['23514'], /outcome_code_check/u);
      // NEGATIVE CONTROLS of the pairing: the code with any other terminal state, or with any other stage, is refused.
      for (const state of ['COMPLETED', 'QUARANTINED', 'FAILED']) {
        await rejected(() => finish(other, state, 'FRONTIER_NOT_ESTABLISHED', 'FRONTIER_NEVER'), ['23514'], /frontier_outcome_check/u);
      }
      for (const stage of ['DELIVERY', 'FRONTIER_WAIT', 'frontier_never', 'CANDIDATE_GENERATION']) {
        await rejected(() => finish(other, 'SKIPPED', 'FRONTIER_NOT_ESTABLISHED', stage), ['23514'], /frontier_outcome_check/u);
      }
      // ... and every other code keeps its freedom of stage (the pairing binds only the new code).
      assert.deepEqual(await finish(other, 'SKIPPED', 'NOT_ELIGIBLE', 'FRONTIER_NEVER'), [{ ok: true }]);
    } finally {
      await q('ROLLBACK');
      await owner();
    }
    evidence.ledger = { outcomeCheck: def, pairingCheck: pairing, epoch: e.epoch.toISOString() };
  });
}

// ------------------------------------------------------------------ E1..E6 behaviour
async function verifyBehaviour(report) {
  await owner();
  await q('BEGIN');
  try {
    await report.isolated('E1 the write lease = 0191\'s acquire rule on every branch (the same state through both): NOT_FOUND, NOT_REQUIRED, ACQUIRED, BUSY + reservation; refusals and roles', async () => {
      // Each branch through 0191's acquire in a savepoint, then through the write lease on the identical state.
      const both = async (user, session, holder) => {
        await q('SAVEPOINT via_0191');
        const a = await lease0191(user, session, holder);
        const after0191 = await leaseRow(session);
        await q('ROLLBACK TO SAVEPOINT via_0191');
        await q('RELEASE SAVEPOINT via_0191');
        const b = await writeLease(user, session, holder);
        const afterWrite = await leaseRow(session);
        assert.equal(b.outcome, a.outcome, `the same outcome (${a.outcome})`);
        assert.equal(b.lease_until === null, a.lease_until === null);
        assert.deepEqual([afterWrite?.holder ?? null, afterWrite?.holder_kind ?? null, afterWrite?.reserved_by ?? null],
          [after0191?.holder ?? null, after0191?.holder_kind ?? null, after0191?.reserved_by ?? null], 'the same lease row (holder, kind, reservation)');
        return { outcome: b.outcome, write: afterWrite, lease0191: after0191 };
      };
      const branches = {};
      const textUser = await human();
      const textSession = await newSession(textUser);
      await textExchange(textUser, textSession);
      branches.notFoundForeign = (await both(textUser, (await newSession(await human())), randomUUID())).outcome;
      branches.notFoundUnknown = (await both(textUser, randomUUID(), randomUUID())).outcome;
      branches.textSession = (await both(textUser, textSession, randomUUID())).outcome;
      const x = await activeCall();
      const post = randomUUID();
      const acquired = await both(x.user, x.session, post);
      branches.unendedCall = acquired.outcome;
      assert.equal(acquired.write.holder_kind, 'POST_RESPONSE');
      assert.ok(Math.abs(acquired.write.held_for - 15) < 0.5 && Math.abs(acquired.lease0191.held_for - 120) < 0.5,
        `the only difference is the length: ${acquired.write.held_for} s vs 0191's ${acquired.lease0191.held_for} s`);
      assert.equal((await release(x.session, post)).outcome, 'RELEASED');
      const t = await spokenTurn(x);
      const worker = randomUUID();
      assert.equal((await claim(x.session, worker)).outcome, 'CLAIMED');
      const busy = await both(x.user, x.session, post);
      branches.workerHolds = busy.outcome;
      assert.deepEqual([busy.write.holder, busy.write.reserved_by], [worker, post], 'BUSY reserves the next turn for the caller');
      assert.ok(Math.abs(busy.write.reserved_for - 10) < 0.5, `0191's reservation: ${busy.write.reserved_for} s`);
      assert.equal((await settle(x, t.idx, 'USER', worker, 'RELEASE')).outcome, 'SETTLED');
      assert.equal((await release(x.session, post)).outcome, 'RELEASED');
      // An ENDED call with an open item still requires it; with nothing open it does not.
      assert.equal(await endCall(x), 'ENDED');
      branches.endedWithOpenItem = (await both(x.user, x.session, randomUUID())).outcome;
      await q("UPDATE voice_private.call_analysis_queue SET queue_state = 'COMPLETE', settled_at = clock_timestamp() WHERE session_id = $1", [x.session]);
      await q('UPDATE voice_private.session_semantic_leases SET holder = NULL, holder_kind = NULL, lease_until = NULL, acquired_at = NULL WHERE session_id = $1', [x.session]);
      branches.endedNothingOpen = (await both(x.user, x.session, randomUUID())).outcome;
      assert.deepEqual(branches, { notFoundForeign: 'NOT_FOUND', notFoundUnknown: 'NOT_FOUND', textSession: 'NOT_REQUIRED', unendedCall: 'ACQUIRED',
        workerHolds: 'BUSY', endedWithOpenItem: 'ACQUIRED', endedNothingOpen: 'NOT_REQUIRED' });
      for (const args of [[null, x.session, post], [x.user, null, post], [x.user, x.session, null]]) {
        await rejected(() => writeLease(...args), ['22023'], /VOICE_REQUEST_INVALID/u);
      }
      for (const role of ['anon', 'authenticated']) {
        await rejected(async () => { await asRole(role, x.user); await rows(`SELECT * FROM ${WRITE_LEASE.replace(/\(.*$/u, '')}($1, $2, $3)`, [x.user, x.session, post]); }, ['42501'], /permission denied/u);
      }
      evidence.writeLeaseBranches = branches;
    });

    await report.isolated('E2 the lease against the worker: 15 s vs 120 s; the claim BUSY under a write lease; the reservation honoured; a lapsed short lease taken by the worker; release fenced by holder; a give-up clears only its own reservation', async () => {
      const x = await activeCall();
      const t = await spokenTurn(x);
      const [postA, postB, worker, worker2] = [randomUUID(), randomUUID(), randomUUID(), randomUUID()];
      // A write lease held: the worker's claim is BUSY (the write is never interleaved into an item).
      const a = await writeLease(x.user, x.session, postA);
      assert.equal(a.outcome, 'ACQUIRED');
      const held = await leaseRow(x.session);
      assert.ok(Math.abs(held.held_for - 15) < 0.5, `the write lease: ${held.held_for} s`);
      assert.equal((await claim(x.session, worker)).outcome, 'BUSY', 'the worker waits for the short write');
      // The same holder renews (one write after another), another post-response holder is BUSY and reserves.
      assert.equal((await writeLease(x.user, x.session, postA)).outcome, 'ACQUIRED', 'the holder renews its own lease');
      assert.equal((await writeLease(x.user, x.session, postB)).outcome, 'BUSY');
      assert.equal((await leaseRow(x.session)).reserved_by, postB);
      // A give-up (B stops waiting) clears only its own reservation; A's lease stands.
      assert.equal((await release(x.session, postB)).outcome, 'RELEASED');
      assert.deepEqual([(await leaseRow(x.session)).holder, (await leaseRow(x.session)).reserved_by], [postA, null], 'B\'s give-up cleared its reservation, not A\'s lease');
      // A lapsed short lease (its holder died) is taken by the worker; the worker's lease is 120 s.
      await q("UPDATE voice_private.session_semantic_leases SET lease_until = clock_timestamp() - interval '1 second' WHERE session_id = $1", [x.session]);
      const c = await claim(x.session, worker);
      assert.deepEqual([c.outcome, c.call_turn_index, c.half], ['CLAIMED', t.idx, 'USER']);
      const w = await leaseRow(x.session);
      assert.deepEqual([w.holder, w.holder_kind], [worker, 'CALL_ANALYSIS']);
      assert.ok(Math.abs(w.held_for - 120) < 0.5, `the worker's item lease: ${w.held_for} s`);
      // The old holder, back from the dead, cannot release the new owner's lease.
      assert.equal((await release(x.session, postA)).outcome, 'RELEASED');
      assert.deepEqual([(await leaseRow(x.session)).holder, (await leaseRow(x.session)).live], [worker, true], 'fenced by holder: the worker still holds');
      // BUSY + reservation while the worker holds; a give-up of ANOTHER holder leaves this reservation alone.
      assert.equal((await writeLease(x.user, x.session, postA)).outcome, 'BUSY');
      assert.equal((await release(x.session, postB)).outcome, 'RELEASED');
      assert.equal((await leaseRow(x.session)).reserved_by, postA, 'B\'s give-up does not clear A\'s reservation');
      // The worker settles; its next claim honours A's reservation; A takes the lease (clearing its reservation), writes, releases.
      assert.equal((await settle(x, t.idx, 'USER', worker, 'RELEASE')).outcome, 'SETTLED');
      assert.equal((await claim(x.session, worker2)).outcome, 'BUSY', 'the reservation goes first');
      assert.equal((await writeLease(x.user, x.session, postA)).outcome, 'ACQUIRED');
      assert.equal((await leaseRow(x.session)).reserved_by, null, 'the taker\'s reservation is cleared');
      assert.equal((await release(x.session, postA)).outcome, 'RELEASED');
      assert.equal((await claim(x.session, worker2)).outcome, 'CLAIMED', 'released: the worker goes on');
      // A give-up of the reserving holder itself: its reservation is gone and the worker is not held back by it.
      assert.equal((await writeLease(x.user, x.session, postB)).outcome, 'BUSY');
      assert.equal((await settle(x, t.idx, 'USER', worker2, 'RELEASE')).outcome, 'SETTLED');
      assert.equal((await release(x.session, postB)).outcome, 'RELEASED');
      assert.equal((await claim(x.session, worker)).outcome, 'CLAIMED', 'no orphaned reservation (S2)');
      evidence.leaseLengths = { writeLeaseSeconds: Number(held.held_for.toFixed(3)), workerLeaseSeconds: Number(w.held_for.toFixed(3)) };
    });

    await report.isolated('E3 readiness frontier (ESTABLISHED / PENDING / NOT_ESTABLISHED / NEVER) against the universe builder\'s and the 0072 helper\'s on every state; live work wins; refusals and roles', async () => {
      const states = [];
      // A text exchange: no reply yet; then finalized, before establishment; then established by the full coordinator.
      const A = await human();
      const sa = await newSession(A);
      const tx = await textExchange(A, sa);
      const e1 = await execution(A, sa, tx.assistantTurn);
      states.push(await frontierAgrees(A, sa, tx.assistantTurn, e1, 'NOT_ESTABLISHED', 'an ASSISTANT turn as the source'));
      const e2 = await execution(A, sa, tx.userTurn);
      states.push(await frontierAgrees(A, sa, tx.userTurn, e2, 'NOT_ESTABLISHED', 'a text exchange before its establishment'));
      assert.equal((await commitExchange({ user: A, session: sa }, tx.userTurn, tx.content, tx.assistantTurn, tx.reply)).length, 1, 'the full coordinator committed the exchange');
      states.push(await frontierAgrees(A, sa, tx.userTurn, e2, 'ESTABLISHED', 'a text exchange after its establishment'));
      const pending = await textExchange(A, sa, 'لسه بفكر.', null, { finalize: false });
      const e0 = await execution(A, sa, pending.userTurn);
      states.push(await frontierAgrees(A, sa, pending.userTurn, e0, 'NOT_ESTABLISHED', 'a USER turn with no reply yet'));
      // A call exchange: half-established, then established.
      const x = await activeCall();
      const t1 = await spokenTurn(x);
      const r1 = await playedReply(x, t1.idx);
      const c1 = await execution(x.user, x.session, t1.turn);
      states.push(await frontierAgrees(x.user, x.session, t1.turn, c1, 'PENDING', 'a call exchange, no half established (both halves alive)'));
      assert.equal((await commitHalf(x, t1.idx, 'USER', t1.turn, t1.content)).outcome, 'COMMITTED');
      states.push(await frontierAgrees(x.user, x.session, t1.turn, c1, 'PENDING', 'a call exchange, the USER half only (the ASSISTANT half alive)'));
      assert.equal((await commitHalf(x, t1.idx, 'ASSISTANT', r1.turn, r1.content)).outcome, 'COMMITTED');
      states.push(await frontierAgrees(x.user, x.session, t1.turn, c1, 'ESTABLISHED', 'a call exchange, both halves'));
      // The USER half abandoned for a confirmed integrity failure: its reply's half is still alive until the next claim
      // marks it PREDECESSOR_ABANDONED - live work wins (PENDING), then NEVER.
      const t2 = await spokenTurn(x);
      const r2 = await playedReply(x, t2.idx);
      const c2 = await execution(x.user, x.session, t2.turn);
      await abandonHead(x, t2.idx, 'USER');
      await owner();
      assert.equal((await rows("SELECT queue_state FROM voice_private.call_analysis_queue WHERE call_id = $1 AND call_turn_index = $2 AND half = 'ASSISTANT'", [x.call, t2.idx]))[0].queue_state,
        'PENDING', 'the reply\'s half is still alive');
      states.push(await frontierAgrees(x.user, x.session, t2.turn, c2, 'PENDING', 'the USER half abandoned, its reply\'s half still alive (live wins)'));
      // NEVER: the USER half COMPLETE, the ASSISTANT half abandoned.
      const t3 = await spokenTurn(x);
      const r3 = await playedReply(x, t3.idx);
      const c3 = await execution(x.user, x.session, t3.turn);
      const head = await claim(x.session, randomUUID());
      assert.deepEqual([head.outcome, head.half, head.call_turn_index], ['CLAIMED', 'USER', t3.idx], 'the next claim passes the abandoned exchange');
      await owner();
      assert.equal((await rows("SELECT queue_state FROM voice_private.call_analysis_queue WHERE call_id = $1 AND call_turn_index = $2 AND half = 'ASSISTANT'", [x.call, t2.idx]))[0].queue_state,
        'ABANDONED_INTEGRITY', 'the abandoned USER half took its reply\'s half with it (PREDECESSOR_ABANDONED)');
      states.push(await frontierAgrees(x.user, x.session, t2.turn, c2, 'NEVER', 'the USER half abandoned, its reply\'s half PREDECESSOR_ABANDONED'));
      assert.ok(r2.turn);
      await q("UPDATE voice_private.call_analysis_queue SET queue_state = 'PENDING', claim_token = NULL, lease_until = NULL WHERE call_id = $1 AND queue_state = 'CLAIMED'", [x.call]);
      await q('UPDATE voice_private.session_semantic_leases SET holder = NULL, holder_kind = NULL, lease_until = NULL, acquired_at = NULL WHERE session_id = $1', [x.session]);
      assert.equal((await commitHalf(x, t3.idx, 'USER', t3.turn, t3.content)).outcome, 'COMMITTED');
      states.push(await frontierAgrees(x.user, x.session, t3.turn, c3, 'PENDING', 'the USER half COMPLETE, the ASSISTANT half open'));
      // Every live queue state is PENDING; a settled one is not (staged in the queue's own shapes, then undone).
      await owner();
      await q('SAVEPOINT live_states');
      const stage = (half, state) => q(`UPDATE voice_private.call_analysis_queue SET queue_state = $4,
          claim_token = CASE WHEN $4 = 'CLAIMED' THEN gen_random_uuid() END,
          lease_until = CASE WHEN $4 = 'CLAIMED' THEN clock_timestamp() + interval '1 minute' END,
          next_attempt_at = CASE WHEN $4 IN ('RETRY_WAIT', 'PARKED') THEN clock_timestamp() + interval '1 minute' END,
          settled_at = CASE WHEN $4 IN ('COMPLETE', 'ABANDONED_INTEGRITY') THEN clock_timestamp() END
        WHERE call_id = $1 AND call_turn_index = $2 AND half = $3`, [x.call, t3.idx, half, state]);
      const liveStates = {};
      for (const state of ['PENDING', 'CLAIMED', 'RETRY_WAIT', 'PARKED', 'ABANDONED_INTEGRITY']) {
        await stage('ASSISTANT', state);
        liveStates[state] = (await readiness(x.user, x.session, t3.turn)).frontier;
        await owner();
      }
      assert.deepEqual(liveStates, { PENDING: 'PENDING', CLAIMED: 'PENDING', RETRY_WAIT: 'PENDING', PARKED: 'PENDING', ABANDONED_INTEGRITY: 'NEVER' },
        'each live queue state is PENDING; abandoned with nothing alive is NEVER');
      // Live wins over abandoned whichever half is which.
      await stage('USER', 'ABANDONED_INTEGRITY');
      await stage('ASSISTANT', 'RETRY_WAIT');
      states.push(await frontierAgrees(x.user, x.session, t3.turn, c3, 'PENDING', 'the USER half abandoned, the ASSISTANT half RETRY_WAIT (live wins)'));
      await owner();
      await q('ROLLBACK TO SAVEPOINT live_states');
      await q('RELEASE SAVEPOINT live_states');
      evidence.liveQueueStates = liveStates;
      await abandonHead(x, t3.idx, 'ASSISTANT');
      states.push(await frontierAgrees(x.user, x.session, t3.turn, c3, 'NEVER', 'the ASSISTANT half abandoned after a COMPLETE USER half'));
      assert.ok(r3.turn);
      // NEVER: an EXCHANGE item (a written exchange in the session's order) abandoned - staged in the queue's terminal shape.
      assert.equal(await endCall(x), 'ENDED');
      const tx2 = await textExchange(x.user, x.session, 'كمان حاجة.', 'قول.');
      await owner();
      await q(`INSERT INTO voice_private.call_analysis_queue (call_id, call_turn_index, half, user_id, session_id, turn_id, assistant_turn_id, queue_state, settled_at, last_failure)
               VALUES ($1, 1000, 'EXCHANGE', $2, $3, $4, $5, 'ABANDONED_INTEGRITY', clock_timestamp(), 'FULL_SEMANTIC_BATCH_INTEGRITY')`,
      [x.call, x.user, x.session, tx2.userTurn, tx2.assistantTurn]);
      const c4 = await execution(x.user, x.session, tx2.userTurn);
      states.push(await frontierAgrees(x.user, x.session, tx2.userTurn, c4, 'NEVER', 'an EXCHANGE item abandoned'));
      // An EXCHANGE item still alive (adopted, not yet established): PENDING.
      const tx4 = await textExchange(x.user, x.session, 'وحاجة رابعة.', 'ماشي.');
      await owner();
      await q(`INSERT INTO voice_private.call_analysis_queue (call_id, call_turn_index, half, user_id, session_id, turn_id, assistant_turn_id, queue_state)
               VALUES ($1, 1001, 'EXCHANGE', $2, $3, $4, $5, 'PENDING')`,
      [x.call, x.user, x.session, tx4.userTurn, tx4.assistantTurn]);
      const c6 = await execution(x.user, x.session, tx4.userTurn);
      states.push(await frontierAgrees(x.user, x.session, tx4.userTurn, c6, 'PENDING', 'an EXCHANGE item alive'));
      // An item abandoned for ANOTHER exchange of the Session does not make this one NEVER.
      const tx3 = await textExchange(x.user, x.session, 'وحاجة تالتة.', 'تمام.');
      const c5 = await execution(x.user, x.session, tx3.userTurn);
      states.push(await frontierAgrees(x.user, x.session, tx3.userTurn, c5, 'NOT_ESTABLISHED', 'another exchange\'s abandoned and alive items: nothing durable of its own'));
      // Refusals: a turn of another person, of another Session of the person, unknown; nulls; client roles.
      const B = await human();
      const sb = await newSession(B);
      const theirs = await textExchange(B, sb);
      await rejected(() => readiness(A, sb, theirs.userTurn), ['22023'], /POST_RESPONSE_READINESS_REQUEST_INVALID/u);
      await rejected(() => readiness(A, sa, theirs.userTurn), ['22023'], /POST_RESPONSE_READINESS_REQUEST_INVALID/u);
      await rejected(() => readiness(x.user, sa, tx.userTurn), ['22023'], /POST_RESPONSE_READINESS_REQUEST_INVALID/u);
      await rejected(() => readiness(A, x.session, tx2.userTurn), ['22023'], /POST_RESPONSE_READINESS_REQUEST_INVALID/u);
      await rejected(() => readiness(A, sa, randomUUID()), ['22023'], /POST_RESPONSE_READINESS_REQUEST_INVALID/u);
      for (const args of [[null, sa, tx.userTurn], [A, null, tx.userTurn], [A, sa, null]]) {
        await rejected(() => readiness(...args), ['22023'], /POST_RESPONSE_READINESS_REQUEST_INVALID/u);
      }
      for (const role of ['anon', 'authenticated']) {
        await rejected(async () => { await asRole(role, A); await rows(`SELECT * FROM ${READINESS.replace(/\(.*$/u, '')}($1, $2, $3)`, [A, sa, tx.userTurn]); }, ['42501'], /permission denied/u);
      }
      evidence.frontierStates = states.map((s) => `${s.label}: ${s.readiness} (builder ${s.builder}, helper ${s.helper})`);
    });

    await report.isolated('E4 the predecessor rule: none; no execution / RUNNING (also with a QUARANTINED outbox row) pending; terminal not; outbox QUARANTINED without an execution not; another person never; another Session counts; later never; (created_at, id) order incl. equal created_at; the earliest; the ordering epoch', async () => {
      const A = await human();
      const B = await human();
      const s1 = await newSession(A);
      const s2 = await newSession(A);
      const sb = await newSession(B);
      const base = new Date('2026-01-01T10:00:00Z').getTime();
      const at = (minutes) => new Date(base + minutes * 60_000).toISOString();
      const source = await stagedTurn(A, s1, at(100));
      await outbox(A, s1, source);
      assert.equal(await pendingOf(A, s1, source), null, 'none: no earlier turn');
      // Another person's earlier delivered turn with no execution never counts; nor does a later turn of the person.
      const other = await stagedTurn(B, sb, at(1));
      await outbox(B, sb, other);
      const later = await stagedTurn(A, s1, at(200));
      await outbox(A, s1, later);
      assert.equal(await pendingOf(A, s1, source), null, 'another person never; a later turn never');
      // A ConversationTurnFailed of an earlier turn never counts; an earlier turn with no outbox row at all never counts.
      const failed = await stagedTurn(A, s1, at(10));
      await outbox(A, s1, failed, { type: 'ConversationTurnFailed' });
      await stagedTurn(A, s1, at(11));
      assert.equal(await pendingOf(A, s1, source), null, 'a failed turn, or a turn never delivered, is no predecessor');
      // An earlier turn whose event is QUARANTINED is not pending; terminal executions are not pending.
      const quarantined = await stagedTurn(A, s1, at(20));
      await outbox(A, s1, quarantined, { status: 'QUARANTINED' });
      const terminal = {};
      for (const [i, state] of ['COMPLETED', 'SKIPPED', 'QUARANTINED', 'FAILED'].entries()) {
        terminal[state] = await stagedTurn(A, s1, at(30 + i));
        await outbox(A, s1, terminal[state], { status: 'PUBLISHED' });
        await execution(A, s1, terminal[state], state);
      }
      assert.equal(await pendingOf(A, s1, source), null, 'QUARANTINED outbox, COMPLETED / SKIPPED / QUARANTINED / FAILED executions: none pending');
      // A RUNNING execution counts whatever its outbox status: the publish succeeded, the outbox ack failed into QUARANTINED.
      const runningQuarantined = await stagedTurn(A, s1, at(25));
      await outbox(A, s1, runningQuarantined, { status: 'QUARANTINED' });
      await execution(A, s1, runningQuarantined, 'RUNNING');
      assert.equal(await pendingOf(A, s1, source), runningQuarantined, 'RUNNING with a QUARANTINED outbox row: pending');
      // ... and the same outbox row's quarantine with that execution ended no longer counts.
      await q("UPDATE public.post_response_intelligence_executions SET state = 'SKIPPED', outcome_code = 'FRONTIER_NOT_ESTABLISHED', current_stage = 'FRONTIER_NEVER', terminal_at = clock_timestamp() WHERE source_turn_id = $1", [runningQuarantined]);
      assert.equal(await pendingOf(A, s1, source), null, 'that execution ended (SKIPPED, FRONTIER_NOT_ESTABLISHED): none pending');
      // RUNNING is pending.
      const running = await stagedTurn(A, s1, at(60));
      await outbox(A, s1, running, { status: 'PUBLISHED' });
      await execution(A, s1, running, 'RUNNING');
      assert.equal(await pendingOf(A, s1, source), running, 'RUNNING: pending');
      // An earlier turn with no execution yet (delivered or still to deliver) is pending, and the EARLIEST is returned -
      // another Session of the same person included.
      const absent = await stagedTurn(A, s2, at(50));
      await outbox(A, s2, absent, { status: 'RETRY' });
      assert.equal(await pendingOf(A, s1, source), absent, 'another Session of the person counts; the earliest of two pending');
      // The order law is (created_at, id): an equal created_at is broken by the id.
      const [lo, hi] = [randomUUID(), randomUUID()].sort();
      await stagedTurn(A, s2, at(40), { id: hi });
      await stagedTurn(A, s1, at(40), { id: lo });
      await outbox(A, s2, hi);
      await outbox(A, s1, lo);
      assert.equal(await pendingOf(A, s1, source), lo, 'the smaller id first at an equal created_at');
      assert.equal(await pendingOf(A, s2, hi), lo, 'hi waits for lo (equal created_at, smaller id)');
      assert.equal(await pendingOf(A, s1, lo), null, 'lo does not wait for hi (equal created_at, larger id) nor for anything later');
      await execution(A, s1, lo, 'COMPLETED');
      assert.equal(await pendingOf(A, s1, source), hi, 'once lo has ended, hi is the earliest pending');
      await execution(A, s2, hi, 'SKIPPED');
      await execution(A, s2, absent, 'COMPLETED');
      assert.equal(await pendingOf(A, s1, source), running, 'then the RUNNING one');
      await q("UPDATE public.post_response_intelligence_executions SET state = 'COMPLETED', outcome_code = 'COMPLETED', terminal_at = clock_timestamp() WHERE source_turn_id = $1", [running]);
      assert.equal(await pendingOf(A, s1, source), null, 'all ended: none');
      // The later turn now waits for the source (no execution yet), and the source's own row is never its own predecessor.
      assert.equal(await pendingOf(A, s1, later), source);
      // THE ORDERING EPOCH: an earlier delivered turn with no execution whose row was created before the epoch never blocks;
      // the same row created at the epoch does. (The row's creation is moved by the owner: a controlled backdate.)
      const pre = await stagedTurn(A, s1, at(5));
      await outbox(A, s1, pre, { status: 'PUBLISHED' });
      const epochRows = {};
      for (const [label, shift] of [['one microsecond before the epoch', "- interval '1 microsecond'"], ['a day before the epoch', "- interval '1 day'"],
        ['at the epoch', ''], ['after the epoch', "+ interval '1 second'"]]) {
        await q(`UPDATE public.runtime_event_outbox SET created_at = voice_private.post_response_ordering_epoch_v1() ${shift}
                  WHERE event_type = 'ConversationTurnCompleted' AND subject_turn_id = $1`, [pre]);
        epochRows[label] = await pendingOf(A, s1, source);
      }
      assert.deepEqual(epochRows, { 'one microsecond before the epoch': null, 'a day before the epoch': null, 'at the epoch': pre, 'after the epoch': pre },
        'a pre-epoch row never blocks; the same row at or after the epoch does');
      evidence.epochBound = Object.fromEntries(Object.entries(epochRows).map(([k, v]) => [k, v === null ? 'not pending' : 'pending']));
      evidence.predecessorRule = 'none / no-execution / RUNNING / RUNNING + outbox QUARANTINED / terminal x4 / outbox QUARANTINED without execution / other person / other Session / later / Failed event / equal created_at / earliest / epoch: all as stated';
    });

    await report.isolated('E5 the housekeeping: no work - no clock advance (and the 0213 body did advance it); work - the same effect under both bodies; world-only and refusals unchanged', async () => {
      const A = await human();
      const conv = await rt.provisionConversation(A, { turns: 2, unitsPerTurn: 1 });
      await owner();
      const p3 = await rt.commitMessage(A, conv);
      const turn = conv.units.at(-1).turn;
      await execution(A, conv.session, turn);
      await nextTransaction();
      // No work: nothing of the person names a WITHDRAWN Memory.
      const kept = await memory(A, 'بحب القهوة الصبح');
      await q('SELECT * FROM public.historical_capture_begin_v1($1, $2, false)', [A, conv.session]);
      await reading(A, `CONVERSATION_SESSION:${conv.session}`, [`memory:${kept}`]);
      await nextTransaction();
      const before = await clockOf(conv.session);
      const control = await under0213(async () => {
        const n = await housekeep(A, turn);
        await owner();
        const after = await clockOf(conv.session);
        await nextTransaction();
        return { n, advanced: BigInt(after.seq) - BigInt(before.seq) };
      });
      assert.deepEqual(control, { n: 0, advanced: 1n }, 'NEGATIVE CONTROL: the 0213 body advanced the Session clock with nothing to write');
      assert.equal(await housekeep(A, turn), 0);
      await owner();
      const after = await clockOf(conv.session);
      assert.deepEqual([after.sp, after.seq], [before.sp, before.seq], '0220: no work, no clock advance');
      await nextTransaction();
      // Work: a Reading whose only support is forgotten. The same effect under both bodies.
      const m = await memory(A, 'بنام متأخر');
      await q('SELECT * FROM public.historical_capture_begin_v1($1, $2, false)', [A, conv.session]);
      const h = await reading(A, `CONVERSATION_SESSION:${conv.session}`, [`memory:${m}`]);
      await nextTransaction();
      await forget(A, m);
      await nextTransaction();
      const effect = async () => {
        const start = await clockOf(conv.session);
        const n = await housekeep(A, turn);
        await owner();
        const end = await clockOf(conv.session);
        const [hyp] = await rows('SELECT version, supporting_evidence_ids FROM public.hypotheses WHERE id = $1', [h]);
        const events = await rows(`SELECT event_kind, session_id, session_position, same_sp_event_sequence::text AS seq FROM public.historical_reading_events
                                    WHERE hypothesis_id = $1 AND event_kind = 'VERSION_ADVANCED'`, [h]);
        const [w] = await rows('SELECT before_version, after_version, detached_supporting_evidence_ids AS detached FROM public.hypothesis_evidence_withdrawal_reevaluations WHERE hypothesis_id = $1', [h]);
        await nextTransaction();
        return { n, advanced: (BigInt(end.seq) - BigInt(start.seq)).toString(), version: hyp.version, links: hyp.supporting_evidence_ids,
          events: events.map((e) => [e.event_kind, e.session_id, e.session_position, BigInt(e.seq) - BigInt(start.seq)]), reevaluation: w };
      };
      const with0213 = await under0213(effect);
      const with0220 = await effect();
      assert.deepEqual(with0220, with0213, 'work: exactly the 0213 effect');
      assert.deepEqual([with0220.n, with0220.advanced, with0220.version, with0220.links, with0220.events],
        [1, '1', 2, [], [['VERSION_ADVANCED', conv.session, p3.sp, 1n]]], 'detached, disclosed in the Session whose execution it is, one clock step');
      // World-only (no execution owns the turn): unchanged.
      const m2 = await memory(A, 'بحب المشي');
      const h2 = await reading(A, 'verifier-0220 world scope', [`memory:${m2}`]);
      await nextTransaction();
      await forget(A, m2);
      await nextTransaction();
      const worldBefore = await clockOf(conv.session);
      assert.equal(await housekeep(A, randomUUID()), 1);
      await owner();
      assert.deepEqual(await clockOf(conv.session), worldBefore, 'world-only: no Session clock step');
      const [ev2] = await rows("SELECT session_id, session_position FROM public.historical_reading_events WHERE hypothesis_id = $1 AND event_kind = 'VERSION_ADVANCED'", [h2]);
      assert.deepEqual([ev2.session_id, ev2.session_position], [null, null]);
      await nextTransaction();
      // Refusals unchanged: no person; a limit out of bounds (the core's own refusal, with or without an owning execution).
      await rejected(() => housekeep(null, turn), ['22023'], /INVALID_PERSONAL_EVIDENCE_REEVALUATION/u);
      for (const limit of [0, 33, -1, null]) await rejected(() => housekeep(A, turn, limit), ['22023'], /INVALID_PERSONAL_EVIDENCE_REEVALUATION/u);
      await rejected(async () => { await asRole('authenticated', A); await q(`SELECT ${HOUSEKEEPING.replace(/\(.*$/u, '')}($1, $2, 32)`, [A, turn]); }, ['42501'], /permission denied/u);
      evidence.housekeeping = { noWork: { with0213ClockSteps: 1, with0220ClockSteps: 0 }, work: { n: with0220.n, clockSteps: Number(with0220.advanced), equalTo0213: true } };
    });

    await report.isolated('E6 performance: readiness for one person with 5,000 and then 20,000 ConversationTurnCompleted rows beside other people\'s; EXPLAIN ANALYZE', async () => {
      const P = await human();
      const others = [];
      for (let i = 0; i < 40; i += 1) others.push(await human());
      const sp = await newSession(P);
      const sessions = { [P]: sp };
      for (const o of others) sessions[o] = await newSession(o);
      /** n more terminal turns for `user`: a turn, its PUBLISHED ConversationTurnCompleted row and its COMPLETED execution each. */
      const bulk = async (user, n, fromMinute) => {
        await rt.asReplica(async () => {
          await q(`WITH g AS (SELECT gen_random_uuid() AS id, s FROM generate_series(1, $3::int) s)
                   , t AS (INSERT INTO public.conversation_turns (id, session_id, user_id, role, status, content, created_at)
                           SELECT g.id, $2, $1, 'USER', 'COMPLETED', 'bulk', timestamptz '2026-01-01' + make_interval(mins => $4::int + g.s) FROM g RETURNING id)
                   , o AS (INSERT INTO public.runtime_event_outbox (event_id, event_type, event_version, subject_user_id, subject_session_id, subject_turn_id,
                             schema_ref, payload, status, published_at, transport_message_id)
                           SELECT gen_random_uuid(), 'ConversationTurnCompleted', '2.0', $1, $2, t.id, 'verifier-0220', '{}'::jsonb, 'PUBLISHED', clock_timestamp(), 'bulk' FROM t RETURNING subject_turn_id)
                   INSERT INTO public.post_response_intelligence_executions (id, event_id, user_id, session_id, source_turn_id, event_version, processing_path,
                             safety_disposition, state, current_stage, outcome_code, terminal_at)
                   SELECT gen_random_uuid(), gen_random_uuid(), $1, $2, o.subject_turn_id, '2.0', 'FAST', 'ALLOW', 'COMPLETED', 'BULK', 'COMPLETED', clock_timestamp() FROM o`,
          [user, sessions[user], n, fromMinute]);
        });
        await owner();
      };
      // The predecessor statement of 0220's readiness, verbatim but for its three parameters.
      const PRED_SQL = PREDECESSOR_STATEMENT;
      const measure = async (label) => {
        // The newest turn, all earlier ones ended: the worst case walks every row of the person (and only the person's).
        const src = await stagedTurn(P, sp, '2027-01-01T00:00:00Z');
        await outbox(P, sp, src);
        for (const t of ['runtime_event_outbox', 'conversation_turns', 'post_response_intelligence_executions', 'conversation_live_focus_commit_batches']) await q(`ANALYZE public.${t}`);
        const [{ c }] = await rows('SELECT created_at AS c FROM public.conversation_turns WHERE id = $1', [src]);
        const plan = (await rows(`EXPLAIN (ANALYZE, BUFFERS, FORMAT TEXT) ${PRED_SQL}`, [P, c, src])).map((r) => r['QUERY PLAN']);
        const [{ n: mine }] = await rows("SELECT count(*)::int AS n FROM public.runtime_event_outbox WHERE subject_user_id = $1 AND event_type = 'ConversationTurnCompleted'", [P]);
        const [{ n: all }] = await rows("SELECT count(*)::int AS n FROM public.runtime_event_outbox WHERE event_type = 'ConversationTurnCompleted'");
        assert.equal(await pendingOf(P, sp, src), null, `${label}: no pending predecessor`);
        const worst = await timed(15, () => readiness(P, sp, src));
        // A pending predecessor early in the order (a turn whose execution never began).
        const early = await stagedTurn(P, sp, '2025-12-31T00:00:00Z');
        await outbox(P, sp, early, { status: 'PUBLISHED' });
        assert.equal(await pendingOf(P, sp, src), early, `${label}: the early pending predecessor`);
        const withPending = await timed(15, () => readiness(P, sp, src));
        await execution(P, sp, early, 'COMPLETED');
        await execution(P, sp, src, 'COMPLETED');
        const execMs = Number(plan.find((l) => /^Execution Time/u.test(l)).match(/[\d.]+/u)[0]);
        assert.ok(!plan.some((l) => /Seq Scan on (post_response_intelligence_executions|conversation_turns)/u.test(l)),
          `executions and turns are probed per candidate, never scanned:\n${plan.join('\n')}`);
        return { label, personRows: mine, allRows: all, explainExecutionMs: execMs, plan: plan.join(' | '), readinessWorst: worst, readinessWithPending: withPending };
      };
      await bulk(P, 5000, 0);
      for (const o of others) await bulk(o, 1500, 0);
      const at5k = await measure('5,000 rows for the person, 60,000 for forty others');
      await bulk(P, 15000, 6000);
      const at20k = await measure('20,000 rows for the person, 60,000 for forty others');
      evidence.performance = [at5k, at20k];
      // A guard against an unbounded plan, not a benchmark: well under a second at 20,000 rows of one person.
      assert.ok(at20k.readinessWorst.p95 < 1000, `readiness p95 ${at20k.readinessWorst.p95} ms at 20,000 rows`);
    });
  } finally {
    await q('ROLLBACK');
    await owner();
  }
}

runVerifier('0220', async (setStage) => {
  await rt.client.connect();
  await q("SET lock_timeout = '10s'");
  await q("SET statement_timeout = '600s'");
  const report = createScenarioReport('0220', { query: q, restore: () => owner() });
  setStage('catalogue');
  await verifyCatalogue(report);
  setStage('behaviour');
  await verifyBehaviour(report);
  report.print();
  console.log(`0220 EVIDENCE ${JSON.stringify(evidence, (_, v) => (typeof v === 'bigint' ? v.toString() : v))}`);
  report.assertAllPassed();
}, () => rt.client.end().catch(() => undefined));
