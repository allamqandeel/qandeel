// CROSS-TOPIC-KNOWLEDGE-LINKS-01 / QAN-BL-INTEL-13: the integrity of the corrected Analysis Execution Architecture (AEA-DESIGN-v1,
// Addenda A-D), proven on a real PostgreSQL with the whole chain applied. Synthetic data only: no provider is called and no
// text of any real conversation exists in this file.
//
// What this verifier is. The primitives are each proven by their own migration verifier (cited per scenario below). This one
// proves their COMPOSITION in the order the corrected runtime drives them - the request path writes the turn and its
// ConversationTurnCompleted row, the live path establishes the exchange through the 0222 v2 commit, the consumer asks the 0220
// readiness BEFORE the 0022 acquire, the dispatcher drives the real knowledge writers inside the execution, the call-analysis
// worker drives the 0221 queue - with each "instance" a separate PostgreSQL connection and every RPC its own committed
// transaction under service_role (the PostgREST shape), so commit instants (0201), MVCC visibility and real lock waits are the
// ones production has. Every committed fixture person is removed at the end THROUGH the governed account erasure, and the
// verifier asserts that nothing of them is left.
//
// The integrity properties, asserted concretely in every scenario where they apply:
//   ATTRIBUTION   every knowledge write is the execution's of its source turn (the attribution / relationship / effect rows)
//   OWNERSHIP     a stale owner (a terminated execution's delivery, a lapsed claim token, a fenced lease holder) is refused
//   EXACTLY-ONCE  redeliveries, duplicate deliveries and concurrent instances never duplicate a row of knowledge
//   CORRECTION    a correction / withdrawal is reflected (Memory status, evidence standing, reliance, detached links)
//   FRONTIER      readiness ESTABLISHED before candidate generation; the grounding universe cut at the source's frontier
//   SAME-SP       every knowledge event is anchored at the Session's head at ITS commit (never before its source exchange's
//                 positions: no backdating), positions are strictly monotone in commit order, every one is covered by a
//                 commit-instant row of 0201
//   ISOLATION     another person's turns never order, block or reach this person's work; their ids are refused
//   HISTORY       a sealed position never learns what was acquired later (the Layer-A projection, 0072)
//   TIME          the source turn's own time is kept on the turn; the knowledge's acquisition time is the event's own
//
//   S1  intention then negation                              S5  a correction arrives before an earlier computation finishes
//   S2  a later turn develops an earlier Reading             S6  a stalled worker resumes after losing ownership
//   S3  multiple turns update related knowledge              S7  multi-instance work for the same person (two connections)
//   S4  topic change mid-analysis                            S8  evidence withdrawn mid-computation
//   S1 runs in the backlog order (the negation is written before the intention is analysed - the 0223 case)
//   S1c the two orders of S1 (backlog / in order) reach the SAME outcome: the source-event order (0223), never the
//       acquisition order, decides what the negation's capture may act on
//   S6 runs twice: S6a the post-response ledger (0022), S6b the call-analysis queue (0221 claim token + lease fence)
//   N1  NEGATIVE CONTROL: the readiness predecessor rule removed - S1's ordering fails (the negation is reported ready
//       while the intention is unanalysed)
//   N2  NEGATIVE CONTROL: the post-response Memory writer accepts a terminated execution - S6a's stale write succeeds
//   N3  NEGATIVE CONTROL: the call-analysis settlement ignores the claim token - S6b's stale worker resets the new owner's claim
//   N4  NEGATIVE CONTROL: the withdrawn-evidence housekeeping effect removed - S8's withdrawn link stays on the Reading
//   S9  C-16 (0224, the fenced bounded recovery of an interrupted post-response effect), with the fenced v2 commands:
//       S9a a provider effect interrupted by a worker death, recovered ONCE on the other instance; the completed Memory effect
//           reused; the interrupted owner's late completion / write / finish fenced; one Memory, one Reading, Same-SP + instants
//       S9b / S9b2 a committed Memory write interrupted, then CORRECTED / FORGOTTEN (the real request-path command) before the
//           recovery: completed NO_FRESH_EVIDENCE from the Memory's current standing, the writer never re-run
//       S9c an uncommitted Memory write interrupted, then a later correction: re-claimed once, the re-run writer answers
//           SUPERSEDED_BY_LATER_COMMAND
//       S9d a second interruption of the same effect: RECOVERY_EXHAUSTED; an execution that ENDED there (before 0230, or at
//           the ceiling) is a durable observable terminal, never re-driven automatically; the next turn ready
//       S9e the bound is per interrupted effect: CANDIDATE recovered on B, then HYPOTHESIS_PERSISTENCE recovered on A
//   S10 Task 6 OC outcome 2 (0230, the bounded AUTOMATIC re-drive of an exhausted recovery):
//       S10a a recovery interrupted again is re-driven automatically by the next delivery on the other instance, which
//            completes the effect; the dead owners are fenced; one AUTOMATIC audit row
//       S10b an uncommitted Memory write interrupted twice, then a later correction: re-driven, re-claimed, and the re-run
//            writer answers SUPERSEDED_BY_LATER_COMMAND - nothing corrected comes back
//       S10c a committed Memory write interrupted twice, then FORGOTTEN: never re-driven (NOT_EXHAUSTED), completed from its
//            standing (WITHDRAWN, NO_FRESH_EVIDENCE) - the forgotten Memory is not resurrected
//       S10d the bound: every delivery dies - re-driven at 3 and at 4, the ceiling (attempt 5) ends it durably; the next
//            turn ready
//   N5  NEGATIVE CONTROL: the fence without its attempt comparison - S9a's interrupted owner finishes the execution
//   N6  NEGATIVE CONTROL: the re-claim without its recovery bound - S9d's second interruption is re-claimed again
//   N7  NEGATIVE CONTROL: a blind MEMORY_WRITE replay - S9b's corrected Memory is not completed from its standing
//   N8  NEGATIVE CONTROL: the automatic re-drive without its fence - S9d's ended execution is re-driven
//   N9  NEGATIVE CONTROL: the automatic re-drive without its committed-Memory guard - S10c's committed write is re-driven
//   N10 NEGATIVE CONTROL: the automatic re-drive without its delivery ceiling - S10d's attempt 5 is re-driven (the table's
//       own AUTOMATIC backstop refuses the row: defence in depth, so the control fails at the ceiling assertion's refusal)
//   (S6a keeps proving the UNFENCED 0022 path - a v1 claim has no claims row and is untouched by 0224; the production
//   dispatcher now takes the S9a path.)
// Each negative control runs the SAME scenario code on one connection inside one transaction in which exactly one function is
// replaced by a weakened copy of its LIVE definition (pg_get_functiondef), then rolled back; the weakening must change the
// text and the scenario must fail at the named property.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import process from 'node:process';
import pg from 'pg';
import { createPersonalReplayRuntime, runVerifier } from './replay-personal-verifier-support.mjs';
import { createScenarioReport } from './verifier-scenarios.mjs';

const LABEL = 'ctkl-01-aea-integrity';
const evidence = {};
const rt = createPersonalReplayRuntime(process.env.DATABASE_URL);
const owner = rt.client;
const instanceA = new pg.Client({ connectionString: process.env.DATABASE_URL });
const instanceB = new pg.Client({ connectionString: process.env.DATABASE_URL });
const persons = [];

const ROUTE = ['FAST', 'RUNTIME_ROUTING_V2_FAST_DEFAULT'];
const PROVENANCE = ['cu-anchor-mapper-v1', 'stage-1.2-cu-commitment-v1', 'OPENAI', 'gpt-5-mini', 'cu-segmentation-anchored-v1'];
const FOCUS_PROVENANCE = ['conversational-focus-evaluator-v1', 'stage-1.2-1.3-reference-attention-v1', 'OPENAI', 'gpt-5-mini', 'focus-resolution-anchored-v2', 1];
const THREAD_PROVENANCE = ['thread-establishment-evaluator-v1', 'stage-1.3-thread-establishment-v1', 'OPENAI', 'gpt-5-mini', 'thread-establishment-evidence-path-v1', 1];
const CONTINUITY_PROVENANCE = ['thread-continuity-evaluator-v1', 'stage-1.3-thread-lifecycle-v1', 'OPENAI', 'gpt-5-mini', 'thread-continuity-identity-v1', 1, 'thread-lifecycle-reducer-v1'];
const LF_REDUCER_VERSION = 'live-focus-reducer-v1';
/**
 * ISR-01 0249 (DEC-11): a Memory FORGET binds its 0235 suppression in its own transaction, which advances the person's
 * epoch; the analysis of every turn stamped before it - the FORGET exchange's own included - is then refused by the
 * 0236 fence, and the API completes it provider-free (the explicit "uncertain" outcome). Detected at the start.
 */
let FORGET_BINDS = false;
const KNOWLEDGE_HISTORY = ['historical_material_events', 'historical_reading_events', 'historical_confidence_events', 'historical_gap_events',
  'historical_evidence_participation_events', 'historical_reading_relation_events'];

// ------------------------------------------------------------------------------------------------------------------ the context
/**
 * The scenario context. COMMITTED: every owner fixture and every RPC is its own transaction (an RPC under service_role on the
 * named instance's connection). WEAKENED (negative controls): everything runs on ONE connection inside the caller's open
 * transaction - an RPC is a savepoint under service_role, and the per-transaction Session capture context is reset after it
 * as a commit would - so a function replaced inside that transaction is the one the scenario meets.
 */
function committedContext() {
  const ctx = {
    committed: true,
    instances: { A: instanceA, B: instanceB, LIVE: owner },
    async own(sql, values = []) { return (await owner.query(sql, values)).rows; },
    async ownTx(work) {
      await owner.query('BEGIN');
      try {
        const out = await work(owner);
        await owner.query('COMMIT');
        return out;
      } catch (error) {
        await owner.query('ROLLBACK');
        throw error;
      }
    },
    async rpc(inst, sql, values = []) {
      const c = ctx.instances[inst];
      await c.query('BEGIN');
      try {
        await c.query('SET LOCAL ROLE service_role');
        const out = (await c.query(sql, values)).rows;
        await c.query('COMMIT');
        return out;
      } catch (error) {
        await c.query('ROLLBACK');
        throw error;
      }
    },
  };
  return ctx;
}
function weakenedContext(c) {
  let n = 0;
  const ctx = {
    committed: false,
    instances: { A: c, B: c, LIVE: c },
    async own(sql, values = []) { return (await c.query(sql, values)).rows; },
    async ownTx(work) {
      const out = await work(c);
      await c.query('RESET ROLE');
      return out;
    },
    async rpc(_inst, sql, values = []) {
      n += 1;
      await c.query(`SAVEPOINT rpc_${n}`);
      try {
        await c.query('SET LOCAL ROLE service_role');
        const out = (await c.query(sql, values)).rows;
        await c.query('RESET ROLE');
        await c.query(`RELEASE SAVEPOINT rpc_${n}`);
        await c.query("SELECT set_config('qandeel.historical_capture_context', '', true)");
        return out;
      } catch (error) {
        await c.query(`ROLLBACK TO SAVEPOINT rpc_${n}`);
        await c.query(`RELEASE SAVEPOINT rpc_${n}`);
        throw error;
      }
    },
  };
  return ctx;
}
/** Expects a refusal of `operation` with one of `codes` and a message matching `pattern`. */
async function refused(operation, codes, pattern) {
  try {
    await operation();
  } catch (error) {
    assert.ok(codes.includes(error.code), `expected ${codes.join('/')} but got ${error.code}: ${error.message}`);
    if (pattern) assert.match(error.message, pattern);
    return error;
  }
  throw new Error(`expected a refusal (${codes.join('/')}${pattern ? ` ${pattern}` : ''}) but the operation succeeded`);
}
const one = async (ctx, inst, sql, values) => (await ctx.rpc(inst, sql, values))[0];

// ------------------------------------------------------------------------------------------------------------------ fixtures
async function human(ctx) {
  const id = randomUUID();
  await ctx.own('INSERT INTO auth.users(id) VALUES ($1)', [id]);
  if (ctx.committed) persons.push(id);
  return id;
}
async function newSession(ctx, user) {
  const id = randomUUID();
  await ctx.own("INSERT INTO public.conversation_sessions (id, user_id, status, channel) VALUES ($1, $2, 'ACTIVE', 'TEXT')", [id, user]);
  return id;
}
/**
 * The request path of one written message: the person's turn (authenticated), the orchestrator's claim and the finalization
 * (service_role), which writes the reply and its ConversationTurnCompleted outbox row. The turn admission windows (0131)
 * count the person's recent USER turns, so the person's earlier fixture turns are moved back together first (their order
 * kept - the 0220 / 0221 verifiers' fixture). With `generating`, the turn is left GENERATING for a Memory command to finalize.
 */
async function writtenTurn(ctx, user, session, content, reply, { generating = false } = {}) {
  const userTurn = randomUUID();
  const assistantTurn = generating ? null : randomUUID();
  const eventId = randomUUID();
  await ctx.ownTx(async (c) => {
    await c.query("UPDATE public.conversation_turns SET created_at = created_at - interval '2 days' WHERE user_id = $1", [user]);
    await c.query('SET LOCAL ROLE authenticated');
    await c.query("SELECT set_config('request.jwt.claims', $1, true)", [JSON.stringify({ sub: user, role: 'authenticated' })]);
    await c.query('SELECT * FROM public.create_user_conversation_turn($1, $2, $3, $4)', [userTurn, session, content, null]);
    await c.query('RESET ROLE');
    await c.query('SET LOCAL ROLE service_role');
    await c.query('SELECT * FROM public.claim_conversation_turn($1, $2, $3, $4, $5)', [session, user, userTurn, ...ROUTE]);
    if (!generating) {
      await c.query('SELECT * FROM public.finalize_conversation_turn_v2($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)',
        [session, user, userTurn, assistantTurn, reply, 'ALLOW', eventId, null, null, null]);
    }
    await c.query('RESET ROLE');
    await c.query("SELECT set_config('request.jwt.claims', '', true)");
    await c.query('UPDATE public.conversation_turns SET created_at = clock_timestamp() WHERE id = $1', [userTurn]);
    if (assistantTurn) await c.query('UPDATE public.conversation_turns SET created_at = clock_timestamp() WHERE id = $1', [assistantTurn]);
  });
  return { user, session, userTurn, assistantTurn, content, reply, eventId };
}
const points = (value) => Array.from(value);
/** uncertain: the provider-free completion (0236): the explicit "uncertain" outcome, which carries no interpretation. */
function payload(content, { uncertain = false } = {}) {
  const id = randomUUID();
  return {
    units: [{ unit_id: id, span_start: 0, span_end: points(content).length }],
    bundles: [{ unit_id: id, functions: [uncertain ? 'FUNCTION_UNRESOLVED' : 'INFORM_REPORT'], sequence_position: 'UNMARKED', target_cu_id: null, references: [], claim_attributions: [],
      attention: { kind: 'NO_INDEPENDENT_FOCUS', reason: uncertain ? 'UNRESOLVED_ATTENTION' : 'INCIDENTAL_OR_SUBORDINATE', emerging_focus_id: null, creates_focus: false, grounding_reference_index: null } }],
    threads: [{ unit_id: id, decision: 'NO_ESTABLISHMENT', no_establishment_reason: 'NO_INDEPENDENT_FOCUS', emerging_focus_id: null, path: null,
      thread_id: null, home_anchor_id: null, thread_established_event_id: null, evidence: [], explicit_selection_grounding: null, origin_state: 'NONE', origin_thread_ids: [] }],
    lifecycles: [{ unit_id: id, outcome: 'NO_THREAD_ACTION', emerging_focus_id: null, thread_id: null, binding_kind: null, focus_binding_id: null,
      identity_evidence: [], prior_identity_evidence: [], candidate_thread_ids: [], lifecycle_transitions: [] }],
    live: [{ unit_id: id, effective_kind: 'NONE', effective_ref: null, transition: false, reason_code: null, transition_event_id: null }],
  };
}
const clockOf = async (ctx, session) =>
  (await ctx.own('SELECT current_sp AS sp, same_sp_event_sequence::bigint AS seq FROM public.session_semantic_clocks WHERE session_id = $1', [session]))[0]
  ?? { sp: 0, seq: '0' };
const identityVersionOf = async (ctx, user) =>
  (await ctx.own('SELECT COALESCE((SELECT current_version FROM public.conversation_world_thread_identity_clocks WHERE user_id = $1), 0)::text AS v', [user]))[0].v;
/** The analysis commit's token as the worker / the request reads it BEFORE its provider work (0222: current_sp and the identity version). */
const tokenOf = async (ctx, e) => ({ sp: (await clockOf(ctx, e.session)).sp, version: await identityVersionOf(ctx, e.user) });
const EXCHANGE_SQL = `SELECT * FROM public.commit_finalized_exchange_with_full_semantic_chain_v2(
  $1,$2,$3,$4,$5::jsonb,$6::jsonb,$7::jsonb,$8::jsonb,$9::jsonb,$10,$11,$12::jsonb,$13::jsonb,$14::jsonb,$15::jsonb,$16::jsonb,
  $17,$18,$19,$20,$21,$22,$23,$24,$25,$26,$27,$28,$29,$30,$31,$32,$33,$34,$35,$36,$37,$38,$39,$40,$41,$42,$43)`;
/** The establishment of a written exchange through the 0222 v2 commit, with a token read earlier (or now). */
async function establish(ctx, e, { inst = 'LIVE', token = null, batches = null, uncertain = false } = {}) {
  const u = payload(e.content, { uncertain });
  const a = payload(e.reply, { uncertain });
  const t = token ?? await tokenOf(ctx, e);
  const b = batches ?? [randomUUID(), randomUUID()];
  const out = await ctx.rpc(inst, EXCHANGE_SQL, [e.session, e.user, e.userTurn, b[0], JSON.stringify(u.units), JSON.stringify(u.bundles), JSON.stringify(u.threads),
    JSON.stringify(u.lifecycles), JSON.stringify(u.live), e.assistantTurn, b[1], JSON.stringify(a.units), JSON.stringify(a.bundles),
    JSON.stringify(a.threads), JSON.stringify(a.lifecycles), JSON.stringify(a.live), ...PROVENANCE, ...FOCUS_PROVENANCE, ...THREAD_PROVENANCE,
    ...CONTINUITY_PROVENANCE, LF_REDUCER_VERSION, t.sp, t.version]);
  await positionsOf(ctx, e);
  return out;
}
/** The exchange's own Session Positions (the units of its two turns). */
async function positionsOf(ctx, e) {
  const [r] = await ctx.own(`SELECT min(session_position) AS lo, max(session_position) AS hi, count(*)::int AS n FROM public.conversation_units
                              WHERE source_turn_id = ANY($1::uuid[])`, [[e.userTurn, e.assistantTurn].filter(Boolean)]);
  e.sp = { lo: r.lo, hi: r.hi, units: r.n };
  return e.sp;
}
/** One written exchange, finalized by the request path and established by the live path. */
async function exchange(ctx, user, session, content, reply) {
  const e = await writtenTurn(ctx, user, session, content, reply);
  assert.equal((await establish(ctx, e)).length, 1, 'the live path established the exchange');
  return e;
}

// ------------------------------------------------------------------------------------------------------------------ the consumer and the dispatcher
const readiness = async (ctx, inst, e) => {
  const r = await one(ctx, inst, 'SELECT * FROM public.server_post_response_readiness_v1($1, $2, $3)', [e.user, e.session, e.userTurn]);
  return { frontier: r.frontier, pending: r.pending_predecessor_turn_id };
};
/** The consumer's delivery: readiness first; acquire only when ready (no attempt consumed otherwise). */
// fenced: the application's fenced acquire (0224); the scenarios written before 0224 keep 0022's acquire and its semantics.
async function deliver(ctx, inst, e, { expectReady = true, fenced = false } = {}) {
  const ready = await readiness(ctx, inst, e);
  if (expectReady) {
    assert.deepEqual([ready.frontier, ready.pending], ['ESTABLISHED', null], `the delivery of ${e.content} is ready`);
  }
  if (ready.pending !== null) return { ready, execution: null };
  const row = await one(ctx, inst, `SELECT * FROM public.acquire_post_response_intelligence_execution_${fenced ? 'v2' : 'v1'}($1, $2, $3, $4, $5, $6, $7, $8)`,
    [randomUUID(), e.eventId, e.user, e.session, e.userTurn, '2.0', 'FAST', 'ALLOW']);
  return { ready, execution: row };
}
const acquire = async (ctx, inst, e, fenced = false) => one(ctx, inst, `SELECT * FROM public.acquire_post_response_intelligence_execution_${fenced ? 'v2' : 'v1'}($1, $2, $3, $4, $5, $6, $7, $8)`,
  [randomUUID(), e.eventId, e.user, e.session, e.userTurn, '2.0', 'FAST', 'ALLOW']);
const claim = async (ctx, inst, exec, key) => (await one(ctx, inst, 'SELECT public.claim_post_response_intelligence_effect_v1($1, $2) AS ok', [exec, key])).ok;
const finish = async (ctx, inst, exec, state = 'COMPLETED', code = 'COMPLETED', stage = 'DONE') =>
  (await one(ctx, inst, 'SELECT public.finish_post_response_intelligence_execution_v1($1, $2, $3, $4) AS ok', [exec, state, code, stage])).ok;
const recordMemory = async (ctx, inst, e, memoryId, type, content) =>
  one(ctx, inst, 'SELECT * FROM public.background_record_memory_v1($1, $2, $3, $4, 0.9, 0.6, NULL)', [e.userTurn, memoryId, type, content]);
/** MEMORY_WRITE: the claim, the one writer, the typed completion. */
async function memoryWrite(ctx, inst, exec, e, type, content) {
  assert.equal(await claim(ctx, inst, exec, 'MEMORY_WRITE'), true, 'MEMORY_WRITE claimed');
  const id = randomUUID();
  const r = await recordMemory(ctx, inst, e, id, type, content);
  assert.deepEqual([r.outcome, r.memory_id], ['CREATED', id], `the Memory of ${e.content}`);
  assert.equal((await one(ctx, inst, 'SELECT public.complete_post_response_memory_write_effect_v1($1, $2, $3) AS ok', [exec, 'FRESH_EVIDENCE_CREATED', `memory:${id}`])).ok, true);
  return id;
}
const scopeOf = (session) => `CONVERSATION_SESSION:${session}`;
const candidate = (id, session, statement, supporting) => ({ hypothesisId: id, statement, type: 'BEHAVIORAL', domain: 'WORK', scope: scopeOf(session),
  supportingEvidenceIds: supporting, contradictingEvidenceIds: [], assumptions: [], disconfirmingConditions: [] });
/** The generation up to the open candidate claim (intent authorized, universe built at the source's frontier). */
async function beginGeneration(ctx, inst, exec, e, evidenceIds) {
  assert.equal(await claim(ctx, inst, exec, 'INTENT_PROVIDER'), true);
  assert.equal((await one(ctx, inst, 'SELECT public.complete_post_response_intent_provider_effect_v1($1, $2, $3::jsonb) AS ok', [exec, 'INTENT_AUTHORIZED', JSON.stringify({
    problem: { text: e.content, source: 'CURRENT_USER_TURN', sourceTurnId: e.userTurn }, domain: 'WORK',
    scope: { kind: 'CONVERSATION_SESSION', sessionId: e.session, serialized: scopeOf(e.session) }, evidenceIds })])).ok, true, 'the intent is durable');
  const universe = (await one(ctx, inst, 'SELECT public.build_hypothesis_subject_grounding_universe_v1($1) AS u', [exec])).u;
  assert.equal(await claim(ctx, inst, exec, 'CANDIDATE_PROVIDER'), true, 'the candidate claim is open (the provider call)');
  return universe;
}
/** The durable candidate set (optionally with the 0213 relationship proposal) and the ONE atomic persistence. */
async function persistGeneration(ctx, inst, exec, candidates, relationships = null) {
  if (relationships) assert.equal((await one(ctx, inst, 'SELECT public.propose_post_response_reading_relationships_v1($1, $2::jsonb) AS ok', [exec, JSON.stringify(relationships)])).ok, true);
  assert.equal((await one(ctx, inst, 'SELECT public.complete_post_response_candidate_provider_effect_v1($1, $2, $3::jsonb) AS ok', [exec, 'VALIDATED_CANDIDATES', JSON.stringify(candidates)])).ok, true);
  assert.equal(await claim(ctx, inst, exec, 'HYPOTHESIS_PERSISTENCE'), true);
  return (await one(ctx, inst, 'SELECT public.persist_post_response_hypothesis_generation_v1($1) AS ok', [exec])).ok;
}
/** The association provider's authorized commands, made durable, and the update batch (exact expectedVersion). */
async function associate(ctx, inst, exec, commands) {
  assert.equal(await claim(ctx, inst, exec, 'ASSOCIATION_PROVIDER'), true, 'ASSOCIATION_PROVIDER claimed');
  assert.equal((await one(ctx, inst, 'SELECT public.complete_post_response_association_provider_effect_v1($1, $2, $3::jsonb) AS ok', [exec, 'AUTHORIZED_COMMANDS', JSON.stringify(commands)])).ok, true);
  return updateBatch(ctx, inst, exec, commands.length);
}
async function updateBatch(ctx, inst, exec, n) {
  const invocation = Array.from({ length: n }, () => ({ updateId: randomUUID(), confidenceEvaluationId: randomUUID() }));
  const ok = (await one(ctx, inst, 'SELECT public.execute_post_response_hypothesis_update_batch_v1($1, $2::jsonb) AS ok', [exec, JSON.stringify(invocation)])).ok;
  const [effect] = await ctx.own("SELECT state, result_code, result_payload FROM public.post_response_intelligence_effects WHERE execution_id = $1 AND effect_key = 'HYPOTHESIS_UPDATE_BATCH'", [exec]);
  return { ok, effect };
}
const confidenceBatch = async (ctx, inst, exec) => (await one(ctx, inst, 'SELECT public.execute_post_response_confidence_batch_v1($1) AS s', [exec])).s;
const gapSync = async (ctx, inst, exec) => (await one(ctx, inst, 'SELECT public.sync_post_response_information_gaps_v1($1) AS g', [exec])).g;
const housekeep = async (ctx, inst, e) => (await one(ctx, inst, 'SELECT public.background_reevaluate_withdrawn_hypothesis_evidence_v2($1, $2, 32) AS n', [e.user, e.userTurn])).n;
const CAPTURE_V4 = `SELECT public.complete_post_response_personal_capture_v4($1, $2::uuid[], $3::text[], $4::text[], $5::double precision[], $6::timestamptz[],
  $7::text[], $8::text[], $9::text[], $10::text[], $11::text[], $12::uuid[], $13::text[], $14::text[], $15::uuid[], $16::text[], $17::uuid[], $18::uuid[],
  $19::uuid[], $20::uuid[], $21::uuid[], $22::text[], $23::text[], $24::double precision[], $25::text[], $26::text[], $27::uuid[]) AS answer`;
/** The understanding capture's corrections, exactly as the repository sends them (the 0186 verifier's argument shape). */
const correctionArgs = (exec, corrections) => [exec, [], [], [], [], [], [], [], [], [], [], [], [], [], [], [], [], [], [],
  corrections.map((c) => c.target), corrections.map((c) => c.newId), corrections.map((c) => c.type), corrections.map((c) => c.content),
  corrections.map(() => 0.65), corrections.map(() => null), corrections.map(() => 'CURRENT'), []];
const reliance = async (ctx, inst, user, ids) =>
  Object.fromEntries((await ctx.rpc(inst, 'SELECT * FROM public.background_hypothesis_evidence_reliance_v1($1, $2::uuid[])', [user, ids])).map((r) => [r.hypothesis_id, r.evidence_change]));
const standing = async (ctx, user, memoryId) => (await ctx.own('SELECT public.personal_evidence_standing_v1($1, $2, CURRENT_TIMESTAMP) AS s', [user, `memory:${memoryId}`]))[0].s;
/** A Memory command in the person's NEXT message, finalized by the request path (0152 / 0186 server_finalize_memory_control_turn_v2). */
async function memoryCommand(ctx, user, session, { kind, outcome, target, content = null, type = null }) {
  const t = await writtenTurn(ctx, user, session, kind === 'FORGET' ? 'انسى الموضوع ده.' : 'لا، صحح المعلومة دي.', null, { generating: true });
  t.assistantTurn = randomUUID();
  const writes = outcome === 'CORRECTED';
  const r = await ctx.rpc('LIVE', 'SELECT * FROM public.server_finalize_memory_control_turn_v2($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23)',
    [session, user, t.userTurn, t.assistantTurn, kind, outcome, target, writes ? randomUUID() : null, writes ? type : null, content,
      writes ? 0.98 : null, writes ? 0.65 : null, null, [], null, null, null, `reply:${outcome}`, 'reply:TARGET_CHANGED', writes ? 'reply:EXISTING' : null,
      randomUUID(), null, null]);
  assert.deepEqual(r.map((x) => x.outcome), [outcome], `the Memory command ${kind} answered ${outcome}`);
  await ctx.own('UPDATE public.conversation_turns SET created_at = clock_timestamp() WHERE id = ANY($1::uuid[])', [[t.userTurn, t.assistantTurn]]);
  return t;
}

// ------------------------------------------------------------------------------------------------------------------ the integrity assertions
/** Every knowledge event of the Session (the historical families post-response writes), in commit order of the clock. */
async function knowledgeEventsOf(ctx, session) {
  const union = KNOWLEDGE_HISTORY.map((t) => `SELECT '${t}' AS family, event_kind, session_position AS sp, same_sp_event_sequence::bigint AS seq, world_version::bigint AS wv, created_at,
      ${t === 'historical_material_events' ? 'memory_id' : t === 'historical_gap_events' ? 'information_gap_id' : t === 'historical_reading_relation_events' ? 'hypothesis_a' : 'hypothesis_id'} AS subject
    FROM public.${t} WHERE session_id = $1`).join(' UNION ALL ');
  return ctx.own(`${union} ORDER BY sp, seq`, [session]);
}
/**
 * SAME-SP + TIME + no backdating, for the events one writer committed: run `write` between two reads of the clock; every
 * knowledge event it anchored in the Session is at the head at its commit (the clock's position after it, a sequence the
 * write itself reserved), never before its source exchange's positions, and its acquisition time is after the source turn's.
 */
async function anchored(ctx, e, label, write) {
  const before = await clockOf(ctx, e.session);
  const out = await write();
  const after = await clockOf(ctx, e.session);
  const events = (await knowledgeEventsOf(ctx, e.session)).filter((ev) =>
    (ev.sp > before.sp || (ev.sp === before.sp && BigInt(ev.seq) > BigInt(before.seq))) && (ev.sp < after.sp || (ev.sp === after.sp && BigInt(ev.seq) <= BigInt(after.seq))));
  for (const ev of events) {
    assert.equal(ev.sp, after.sp, `${label}: ${ev.family} ${ev.event_kind} is at the Session's head at its commit (${after.sp}), not ${ev.sp}`);
    assert.ok(ev.sp >= e.sp.hi, `${label}: ${ev.family} ${ev.event_kind} at SP ${ev.sp} is never before its source exchange's positions (${e.sp.lo}..${e.sp.hi})`);
  }
  // TIME is asserted on committed transactions only: inside a negative control's one transaction every row's acquisition time
  // is that transaction's start, which precedes the turns it writes (clock_timestamp), so the comparison carries no meaning.
  if (events.length && ctx.committed) {
    const [{ t }] = await ctx.own('SELECT created_at AS t FROM public.conversation_turns WHERE id = $1', [e.userTurn]);
    for (const ev of events) assert.ok(ev.created_at > t, `${label}: the knowledge's acquisition time is after its source turn's own time`);
  }
  return { out, before, after, events };
}
/** SAME-SP across the whole Session: one slot per writer, none beyond the clock, and (committed) every position covered by exactly one commit instant. */
async function sessionIntegrity(ctx, session, label) {
  const events = await knowledgeEventsOf(ctx, session);
  // One Same-SP slot per committing writer (historical_capture_begin_v1 reserves one slot and one World version per
  // (person, Session) per transaction, 0072): every event of a slot carries the same World version, and no two writers
  // (World versions) share a slot.
  const bySlot = new Map();
  const byVersion = new Map();
  for (const ev of events) {
    const slot = `${ev.sp}:${ev.seq}`;
    bySlot.set(slot, (bySlot.get(slot) ?? new Set()).add(String(ev.wv)));
    byVersion.set(String(ev.wv), (byVersion.get(String(ev.wv)) ?? new Set()).add(slot));
  }
  for (const [slot, versions] of bySlot) assert.equal(versions.size, 1, `${label}: the Same-SP slot ${slot} belongs to exactly one writer`);
  for (const [version, slots] of byVersion) assert.equal(slots.size, 1, `${label}: the writer of World version ${version} holds exactly one Same-SP slot`);
  const [clock] = await ctx.own('SELECT current_sp AS sp, same_sp_event_sequence::bigint AS seq FROM public.session_semantic_clocks WHERE session_id = $1', [session]);
  for (const ev of events) {
    assert.ok(ev.sp < clock.sp || (ev.sp === clock.sp && BigInt(ev.seq) <= BigInt(clock.seq)), `${label}: no event beyond the clock`);
  }
  if (!ctx.committed) return { events: events.length, instants: null };
  const instants = await ctx.own(`SELECT from_sp, from_event_sequence::bigint AS fs, through_sp, through_event_sequence::bigint AS ts, xact_id::text AS x
                                    FROM public.session_semantic_commit_instants WHERE session_id = $1 ORDER BY through_sp, through_event_sequence`, [session]);
  const cmp = (a, b) => (a[0] !== b[0] ? a[0] - b[0] : Number(BigInt(a[1]) - BigInt(b[1])));
  for (let i = 1; i < instants.length; i += 1) {
    assert.deepEqual([instants[i].from_sp, String(instants[i].fs)], [instants[i - 1].through_sp, String(instants[i - 1].ts)], `${label}: the commit-instant chain is contiguous`);
  }
  for (const ev of events) {
    const covering = instants.filter((r) => cmp([r.from_sp, r.fs], [ev.sp, ev.seq]) < 0 && cmp([ev.sp, ev.seq], [r.through_sp, r.ts]) <= 0);
    assert.equal(covering.length, 1, `${label}: ${ev.family} ${ev.event_kind} at (${ev.sp}, ${ev.seq}) is covered by exactly one commit instant`);
  }
  return { events: events.length, instants: instants.length };
}
/** HISTORY: the person's Layer-A projection at a Session Position (authenticated, the person's own claims). */
async function projectionAt(ctx, user, session, tc) {
  return ctx.ownTx(async (c) => {
    await c.query('SET LOCAL ROLE authenticated');
    await c.query("SELECT set_config('request.jwt.claims', $1, true)", [JSON.stringify({ sub: user, role: 'authenticated' })]);
    const [p] = (await c.query('SELECT readings, materials FROM public.get_session_historical_projection_v2($1, $2)', [session, tc])).rows;
    await c.query('RESET ROLE');
    await c.query("SELECT set_config('request.jwt.claims', '', true)");
    return p;
  });
}
const knows = (projection, family, id) => (projection?.[family] ?? []).some((x) => x.id === id || x.memoryId === id || x.hypothesisId === id);
const countOf = async (ctx, sql, values) => (await ctx.own(sql, values))[0].n;

// ------------------------------------------------------------------------------------------------------------------ S1
/**
 * S1 intention then negation. Two exchanges of one Session; the later one's delivery reaches instance B first and is NOT
 * acquired while the earlier turn has no ended execution; instance A analyses the intention (Memory + Reading + Confidence +
 * gaps); then B analyses the negation, whose understanding capture CORRECTS the intention (0186 capture v4). The corrected
 * Memory stops being relied on; a redelivery of the negation writes nothing more.
 */
async function scenarioS1(ctx, { backlog = true } = {}) {
  const P = await human(ctx);
  const Q = await human(ctx);
  const s = await newSession(ctx, P);
  const intention = await exchange(ctx, P, s, 'ناوي أسيب الشغل الشهر الجاي.', 'إيه اللي خلاك تفكر في كده؟');
  // BACKLOG: the negation is written (and established) before the intention is analysed; otherwise only after.
  let negation = backlog ? await exchange(ctx, P, s, 'لا خلاص، مش هسيب الشغل.', 'تمام، إيه اللي غير رأيك؟') : null;
  if (backlog) {
    // ORDER: the negation's delivery, reaching instance B first, waits for the intention (no execution yet) and acquires nothing.
    const early = await deliver(ctx, 'B', negation, { expectReady: false });
    assert.deepEqual([early.ready.frontier, early.ready.pending, early.execution], ['ESTABLISHED', intention.userTurn, null], 'S1 the later turn waits for the earlier one');
    assert.equal(await countOf(ctx, 'SELECT count(*)::int AS n FROM public.post_response_intelligence_executions WHERE source_turn_id = $1', [negation.userTurn]), 0, 'S1 nothing acquired');
  }
  // Instance A: the intention.
  const { execution: x1 } = await deliver(ctx, 'A', intention);
  if (backlog) assert.equal((await readiness(ctx, 'B', negation)).pending, intention.userTurn, 'S1 a RUNNING earlier execution still blocks the later one');
  const m1w = await anchored(ctx, intention, 'S1 intention Memory', () => memoryWrite(ctx, 'A', x1.id, intention, 'GOAL', 'ناوي أسيب الشغل الشهر الجاي'));
  const m1 = m1w.out;
  await beginGeneration(ctx, 'A', x1.id, intention, [`memory:${m1}`]);
  const R1 = randomUUID();
  const gen = await anchored(ctx, intention, 'S1 intention Reading', () => persistGeneration(ctx, 'A', x1.id, [candidate(R1, s, 'You are weighing leaving your job.', [`memory:${m1}`])]));
  assert.equal(gen.out, true, 'S1 the Reading persisted');
  assert.equal((await anchored(ctx, intention, 'S1 Confidence', () => confidenceBatch(ctx, 'A', x1.id))).out, 'COMPLETED');
  await anchored(ctx, intention, 'S1 gaps', () => gapSync(ctx, 'A', x1.id));
  assert.equal(await finish(ctx, 'A', x1.id), true);
  // ATTRIBUTION: the Memory is the intention execution's.
  const [attr] = await ctx.own('SELECT execution_id, basis FROM public.memory_subject_attributions WHERE memory_id = $1', [m1]);
  assert.deepEqual([attr.execution_id, attr.basis], [x1.id, 'FIRST_PERSON_CAPTURE'], 'S1 the Memory is attributed to its execution');
  if (!backlog) negation = await exchange(ctx, P, s, 'لا خلاص، مش هسيب الشغل.', 'تمام، إيه اللي غير رأيك؟');
  // TIME: in the backlog order the intention's Memory is acquired AFTER the negation's turn was written (the 0223 case).
  const [{ acquired_after: acquiredAfter }] = await ctx.own('SELECT m.created_at > t.created_at AS acquired_after FROM public.memories m, public.conversation_turns t WHERE m.id = $1 AND t.id = $2', [m1, negation.userTurn]);
  if (ctx.committed) assert.equal(acquiredAfter, backlog, `S1 the intention's Memory is acquired ${backlog ? 'after' : 'before'} the negation's turn`);
  // Instance B: the negation, now ready; its capture is offered the intention and corrects it.
  const { execution: x2 } = await deliver(ctx, 'B', negation);
  assert.equal(x2.attempt_count, 1, 'S1 the wait consumed no attempt');
  assert.equal(await claim(ctx, 'B', x2.id, 'UNDERSTANDING_CAPTURE_PROVIDER'), true);
  const offered = (await ctx.rpc('B', 'SELECT memory_id FROM public.background_known_memories_v2($1, 40)', [negation.userTurn])).map((r) => r.memory_id);
  assert.deepEqual(offered, [m1], 'S1 the negation\'s capture is offered the intention (0223: its origin precedes the negation)');
  const m2 = randomUUID();
  const cap = await anchored(ctx, negation, 'S1 negation capture', async () =>
    (await one(ctx, 'B', CAPTURE_V4, correctionArgs(x2.id, [{ target: m1, newId: m2, type: 'GOAL', content: 'مش هسيب الشغل' }]))).answer);
  assert.equal(cap.out, 'COMPLETED');
  const memories = await ctx.own('SELECT id, status, supersedes_memory_id FROM public.memories WHERE user_id = $1 ORDER BY created_at, id', [P]);
  assert.deepEqual(memories.map((m) => [m.id, m.status, m.supersedes_memory_id]), [[m1, 'SUPERSEDED', null], [m2, 'ACTIVE', m1]], 'S1 the intention is CORRECTED by the negation');
  const [captured] = await ctx.own("SELECT result_code, result_payload FROM public.post_response_intelligence_effects WHERE execution_id = $1 AND effect_key = 'UNDERSTANDING_CAPTURE_PROVIDER'", [x2.id]);
  assert.deepEqual([captured.result_code, captured.result_payload], ['UNDERSTANDING_RECORDED', { memoryIds: [m2], indexedMemoryIds: [], updatedMemoryIds: [], retiredMemoryIds: [m1] }],
    'S1 the capture result names the correction and nothing skipped');
  assert.equal(await standing(ctx, P, m1), 'CORRECTED', 'S1 evidence standing CORRECTED');
  assert.notEqual((await reliance(ctx, 'B', P, [R1]))[R1], 'NONE', 'S1 the Reading built on the intention is no longer relied on');
  // EXACTLY-ONCE: a redelivery of the negation (another instance) joins the same execution and writes nothing more.
  const again = await acquire(ctx, 'A', negation);
  assert.deepEqual([again.id, again.attempt_count], [x2.id, 2], 'S1 a redelivery joins the same execution');
  assert.equal(await claim(ctx, 'A', x2.id, 'UNDERSTANDING_CAPTURE_PROVIDER'), false, 'S1 the capture is never claimed twice');
  assert.equal(await finish(ctx, 'B', x2.id), true);
  assert.equal(await countOf(ctx, 'SELECT count(*)::int AS n FROM public.memories WHERE user_id = $1', [P]), 2, 'S1 no duplicate Memory');
  assert.equal(await countOf(ctx, 'SELECT count(*)::int AS n FROM public.hypotheses WHERE user_id = $1', [P]), 1, 'S1 no duplicate Reading');
  // SAME-SP / HISTORY: in the backlog order the intention's knowledge was acquired after the negation was established - it
  // sits at the head then, never at the intention's own (sealed) positions; the projection at those positions does not know it.
  const head = backlog ? negation.sp.hi : intention.sp.hi;
  assert.ok(m1w.events.length >= 1 && m1w.events.every((ev) => ev.sp === head), 'S1 the intention Memory is anchored at the head of its commit');
  if (backlog) {
    const atIntention = await projectionAt(ctx, P, s, intention.sp.hi);
    assert.equal(knows(atIntention, 'materials', m1) || knows(atIntention, 'readings', R1), false, 'S1 the sealed position of the intention never learns it later');
  }
  const atHead = await projectionAt(ctx, P, s, negation.sp.hi);
  assert.equal(knows(atHead, 'readings', R1), true, 'S1 the head knows the Reading');
  const integrity = await sessionIntegrity(ctx, s, 'S1');
  // ISOLATION: another person's ids are refused; their readiness is never ordered behind this person's turns.
  await refused(() => ctx.rpc('B', 'SELECT * FROM public.server_post_response_readiness_v1($1, $2, $3)', [Q, s, intention.userTurn]), ['22023'], /POST_RESPONSE_READINESS_REQUEST_INVALID/u);
  const sq = await newSession(ctx, Q);
  const theirs = await exchange(ctx, Q, sq, 'يومي كان عادي.', 'تمام.');
  assert.deepEqual(await readiness(ctx, 'B', theirs), { frontier: 'ESTABLISHED', pending: null }, 'S1 another person is never ordered behind this person');
  assert.deepEqual(await reliance(ctx, 'B', Q, [R1]), {}, 'S1 another person never reaches this person\'s Reading');
  // The order-independent outcome (S1c compares the two orders on it).
  const outcome = { intention: [memories[0].status, await standing(ctx, P, m1)], negation: memories[1].status, captureCode: captured.result_code,
    captureShape: Object.fromEntries(Object.entries(captured.result_payload).map(([k, v]) => [k, v.length])), offered: offered.length,
    reliance: (await reliance(ctx, 'B', P, [R1]))[R1] };
  return { integrity, capture: cap.out, outcome };
}

// ------------------------------------------------------------------------------------------------------------------ S1c
/**
 * S1c the permanent two-order control: the same intention and negation, analysed (a) with no backlog - the intention fully
 * analysed before the negation is written - and (b) under backlog - the negation written before the intention's execution
 * runs (S1). The person's outcome is the same in both orders: the intention CORRECTED, the capture's typed result naming the
 * correction with nothing skipped, the Reading's reliance withheld. (Before 0223, (b) left the intention ACTIVE.)
 */
async function scenarioS1c(ctx) {
  const noBacklog = await scenarioS1(ctx, { backlog: false });
  const backlog = await scenarioS1(ctx, { backlog: true });
  assert.deepEqual(backlog.outcome, noBacklog.outcome, 'S1c the outcome does not depend on the analysis order');
  assert.deepEqual(noBacklog.outcome.intention, ['SUPERSEDED', 'CORRECTED'], 'S1c the intention is corrected in both orders');
  return { noBacklog: noBacklog.outcome, backlog: backlog.outcome };
}

// --------------------------------------------------------------------------------------------------------- shared steps
const readingOf = async (ctx, id) => (await ctx.own('SELECT version, status, supporting_evidence_ids AS supporting FROM public.hypotheses WHERE id = $1', [id]))[0];
const association = (R, version, memoryId) => [{ hypothesisId: R, expectedVersion: version, evidenceId: `memory:${memoryId}`, evidenceRole: 'SUPPORTING' }];
/** One exchange fully analysed by one instance: Memory, a Reading on it, Confidence, gaps, finished. */
async function analysed(ctx, inst, user, session, content, reply, statement, type = 'PERSONAL_FACT') {
  const e = await exchange(ctx, user, session, content, reply);
  const { execution: x } = await deliver(ctx, inst, e);
  const m = (await anchored(ctx, e, `${content} Memory`, () => memoryWrite(ctx, inst, x.id, e, type, content))).out;
  await beginGeneration(ctx, inst, x.id, e, [`memory:${m}`]);
  const R = randomUUID();
  assert.equal((await anchored(ctx, e, `${content} Reading`, () => persistGeneration(ctx, inst, x.id, [candidate(R, session, statement, [`memory:${m}`])]))).out, true);
  assert.equal((await anchored(ctx, e, `${content} Confidence`, () => confidenceBatch(ctx, inst, x.id))).out, 'COMPLETED');
  await anchored(ctx, e, `${content} gaps`, () => gapSync(ctx, inst, x.id));
  assert.equal(await finish(ctx, inst, x.id), true);
  return { e, x: x.id, m, R };
}
/** The post-response of a Memory-command turn: its exchange established by the live path, its delivery acquired and ended. */
async function commandTurnDone(ctx, inst, t) {
  const { execution } = await deliver(ctx, inst, t);
  assert.equal(await finish(ctx, inst, execution.id), true);
}

// ------------------------------------------------------------------------------------------------------------------ S2
/**
 * S2 a later turn develops an earlier Reading. The first exchange forms R1 on Memory m1. A later exchange's execution records
 * m2, its authorized association grows R1 (exact expectedVersion 1 -> 2), and its own generation forms R2 related to R1
 * (0213 relationship proposal, judged at persistence). Every write is the later execution's (attribution), anchored at the
 * head of its commit. A redelivery of the later exchange joins its execution and changes nothing; a third exchange's
 * association with the stale expectedVersion 1 is rejected whole and R1 stays at version 2. The history at the first
 * exchange's position still shows R1 at version 1.
 */
async function scenarioS2(ctx) {
  const P = await human(ctx);
  const s = await newSession(ctx, P);
  const first = await analysed(ctx, 'A', P, s, 'الشغل بقى ضغط كبير عليا.', 'من إمتى حاسس بكده؟', 'Work pressure is weighing on you.');
  const later = await exchange(ctx, P, s, 'المدير بيزود الشغل كل أسبوع.', 'وده بيأثر عليك إزاي؟');
  const { execution: x2 } = await deliver(ctx, 'B', later);
  const m2 = (await anchored(ctx, later, 'S2 later Memory', () => memoryWrite(ctx, 'B', x2.id, later, 'PERSONAL_FACT', 'المدير بيزود الشغل كل أسبوع'))).out;
  // The association provider reads R1's CURRENT version (its persistence, Confidence and gaps have each versioned it).
  const v0 = (await readingOf(ctx, first.R)).version;
  const grown = await anchored(ctx, later, 'S2 association', () => associate(ctx, 'B', x2.id, association(first.R, v0, m2)));
  assert.deepEqual([grown.out.ok, grown.out.effect.result_code], [true, 'UPDATES_APPLIED'], `S2 the later turn develops R1 (${JSON.stringify(grown.out.effect)} ${JSON.stringify(await readingOf(ctx, first.R))})`);
  assert.deepEqual([(await readingOf(ctx, first.R)).version, (await readingOf(ctx, first.R)).supporting.includes(`memory:${m2}`)], [v0 + 1, true], 'S2 R1 advanced one version with the later evidence');
  await beginGeneration(ctx, 'B', x2.id, later, [`memory:${m2}`]);
  const R2 = randomUUID();
  const persisted = await anchored(ctx, later, 'S2 related Reading', () => persistGeneration(ctx, 'B', x2.id,
    [candidate(R2, s, 'Your manager keeps adding to your workload.', [`memory:${m2}`])], [{ hypothesisId: R2, relatedReadingIds: [first.R] }]));
  assert.equal(persisted.out, true);
  // ATTRIBUTION: the relationship, the Memory and the update are the later execution's, of the later turn.
  const [rel] = await ctx.own('SELECT related_hypothesis_ids AS related, execution_id, source_turn_id FROM public.hypothesis_reading_relationships WHERE hypothesis_id = $1', [R2]);
  assert.deepEqual([rel.related, rel.execution_id, rel.source_turn_id], [[first.R], x2.id, later.userTurn], 'S2 the relationship is the later execution\'s');
  const [attr] = await ctx.own('SELECT execution_id FROM public.memory_subject_attributions WHERE memory_id = $1', [m2]);
  assert.equal(attr.execution_id, x2.id, 'S2 the later Memory is the later execution\'s');
  assert.equal((await anchored(ctx, later, 'S2 Confidence', () => confidenceBatch(ctx, 'B', x2.id))).out, 'COMPLETED');
  // EXACTLY-ONCE: a redelivery (instance A) joins the execution; no effect is claimed again; the batch is never re-applied.
  const again = await acquire(ctx, 'A', later);
  assert.deepEqual([again.id, again.attempt_count], [x2.id, 2], 'S2 the redelivery joins the execution');
  for (const key of ['MEMORY_WRITE', 'ASSOCIATION_PROVIDER', 'CANDIDATE_PROVIDER', 'HYPOTHESIS_PERSISTENCE']) {
    assert.equal(await claim(ctx, 'A', x2.id, key), false, `S2 ${key} is never claimed twice`);
  }
  // The confidence batch is never generically claimable (0035 CONFIDENCE_BATCH_MANAGED); its replay re-applies nothing.
  await refused(() => claim(ctx, 'A', x2.id, 'CONFIDENCE_BATCH'), ['22023'], /CONFIDENCE_BATCH_MANAGED/u);
  const confEventsBefore = await countOf(ctx, 'SELECT count(*)::int AS n FROM public.historical_confidence_events WHERE session_id = $1', [s]);
  assert.equal(await confidenceBatch(ctx, 'A', x2.id), 'COMPLETED', 'S2 the confidence batch replay answers its durable result');
  assert.equal(await countOf(ctx, 'SELECT count(*)::int AS n FROM public.historical_confidence_events WHERE session_id = $1', [s]), confEventsBefore, 'S2 the confidence replay writes no event');
  const vBefore = (await readingOf(ctx, first.R)).version;
  const replayed = await updateBatch(ctx, 'A', x2.id, 1);
  assert.equal((await readingOf(ctx, first.R)).version, vBefore, `S2 the update batch is never applied twice (${JSON.stringify(replayed.ok)})`);
  assert.equal(await finish(ctx, 'B', x2.id), true);
  assert.equal(await countOf(ctx, 'SELECT count(*)::int AS n FROM public.hypothesis_reading_relationships WHERE user_id = $1', [P]), 1, 'S2 one relationship');
  assert.equal(await countOf(ctx, 'SELECT count(*)::int AS n FROM public.hypotheses WHERE user_id = $1', [P]), 2, 'S2 two Readings');
  // A STALE association (a third exchange that read R1 at version 1) is rejected whole.
  const third = await exchange(ctx, P, s, 'النهارده كان أهدى شوية.', 'حلو، إيه اللي اختلف؟');
  const { execution: x3 } = await deliver(ctx, 'A', third);
  const m3 = await memoryWrite(ctx, 'A', x3.id, third, 'PERSONAL_FACT', 'النهارده كان أهدى شوية');
  const vStale = (await readingOf(ctx, first.R)).version;
  const stale = await associate(ctx, 'A', x3.id, association(first.R, v0, m3));
  assert.deepEqual([stale.ok, stale.effect.state], [false, 'COMPLETED'], 'S2 a stale expectedVersion completes with a typed rejection');
  assert.notEqual(stale.effect.result_code, 'UPDATES_APPLIED');
  assert.equal((await readingOf(ctx, first.R)).version, vStale, 'S2 R1 never moves on a stale version');
  assert.equal(await finish(ctx, 'A', x3.id), true);
  // HISTORY: the first exchange's sealed position knows R1 as it was then; the later head knows it developed.
  const versionAt = async (tc) => ((await projectionAt(ctx, P, s, tc))?.readings ?? []).find((r) => r.id === first.R || r.hypothesisId === first.R);
  const atFirst = await versionAt(first.e.sp.hi);
  const atLater = await versionAt(later.sp.hi);
  assert.ok(atFirst && atLater, 'S2 the projection knows R1 at both positions');
  const [vFirst, vLater] = [atFirst.versionAtTc ?? atFirst.version, atLater.versionAtTc ?? atLater.version];
  assert.equal(vFirst, v0, 'S2 the first position knows R1 as of then');
  assert.ok(vLater > v0, 'S2 the later head knows the developed R1');
  return { integrity: await sessionIntegrity(ctx, s, 'S2'), staleCode: stale.effect.result_code, versions: [v0, vFirst, vLater] };
}

// ------------------------------------------------------------------------------------------------------------------ S3
/**
 * S3 multiple turns update related knowledge, across two Sessions of one person. R1 forms in Session 1. Two more exchanges
 * are written - the first in Session 1, the second in Session 2 - before either is analysed: the Session 2 delivery waits
 * for the Session 1 turn (the person's order spans Sessions, 0220). The Session 1 execution grows R1 (1 -> 2); then the
 * Session 2 execution forms R4 related to R1 across Sessions. Confidence and gaps of every turn; each Session's history is
 * intact, and Session 1's earlier position never learns the later version.
 */
async function scenarioS3(ctx) {
  const P = await human(ctx);
  const s1 = await newSession(ctx, P);
  const s2 = await newSession(ctx, P);
  const first = await analysed(ctx, 'A', P, s1, 'بفكر أغير مجال شغلي.', 'إيه المجال اللي في بالك؟', 'You are considering a career change.');
  const e3 = await exchange(ctx, P, s1, 'كلمت صاحبي في شركة برمجة.', 'وقالك إيه؟');
  const e4 = await exchange(ctx, P, s2, 'بدأت كورس برمجة أونلاين.', 'حلو، عامل إيه فيه؟');
  const early = await deliver(ctx, 'B', e4, { expectReady: false });
  assert.deepEqual([early.ready.pending, early.execution], [e3.userTurn, null], 'S3 a later turn of another Session waits for the person\'s earlier turn');
  const { execution: x3 } = await deliver(ctx, 'A', e3);
  const m3 = await memoryWrite(ctx, 'A', x3.id, e3, 'PERSONAL_FACT', 'كلمت صاحبي في شركة برمجة');
  const v0 = (await readingOf(ctx, first.R)).version;
  const grown = await anchored(ctx, e3, 'S3 association', () => associate(ctx, 'A', x3.id, association(first.R, v0, m3)));
  assert.equal(grown.out.ok, true, 'S3 R1 grows in its own Session');
  // No generation in this execution: the confidence batch is the persistence's successor (0035 refuses it without one), and
  // the update batch carried R1's own confidence evaluation.
  await refused(() => confidenceBatch(ctx, 'A', x3.id), ['42501'], /CONFIDENCE_PERSISTENCE_UNAVAILABLE/u);
  await anchored(ctx, e3, 'S3 gaps 3', () => gapSync(ctx, 'A', x3.id));
  assert.equal((await readiness(ctx, 'B', e4)).pending, e3.userTurn, 'S3 still waiting while the earlier execution runs');
  assert.equal(await finish(ctx, 'A', x3.id), true);
  const { execution: x4 } = await deliver(ctx, 'B', e4);
  const m4 = (await anchored(ctx, e4, 'S3 Memory 4', () => memoryWrite(ctx, 'B', x4.id, e4, 'PERSONAL_FACT', 'بدأت كورس برمجة أونلاين'))).out;
  await beginGeneration(ctx, 'B', x4.id, e4, [`memory:${m4}`]);
  const R4 = randomUUID();
  assert.equal((await anchored(ctx, e4, 'S3 Reading 4', () => persistGeneration(ctx, 'B', x4.id, [candidate(R4, s2, 'You are preparing for the change.', [`memory:${m4}`])],
    [{ hypothesisId: R4, relatedReadingIds: [first.R] }]))).out, true);
  assert.equal((await anchored(ctx, e4, 'S3 Confidence 4', () => confidenceBatch(ctx, 'B', x4.id))).out, 'COMPLETED');
  await anchored(ctx, e4, 'S3 gaps 4', () => gapSync(ctx, 'B', x4.id));
  assert.equal(await finish(ctx, 'B', x4.id), true);
  const [rel] = await ctx.own('SELECT related_hypothesis_ids AS related, execution_id FROM public.hypothesis_reading_relationships WHERE hypothesis_id = $1', [R4]);
  assert.deepEqual([rel?.related, rel?.execution_id], [[first.R], x4.id], 'S3 the related knowledge spans the Sessions, attributed to its execution');
  assert.ok((await readingOf(ctx, first.R)).version > v0);
  // Each Session's knowledge events are its own: no event of Session 2's execution is anchored in Session 1.
  const inS1 = await countOf(ctx, `SELECT count(*)::int AS n FROM public.historical_reading_events WHERE hypothesis_id = $1 AND session_id = $2`, [R4, s1]);
  assert.equal(inS1, 0, 'S3 a Session 2 Reading is never anchored in Session 1');
  const atFirst = ((await projectionAt(ctx, P, s1, first.e.sp.hi))?.readings ?? []).find((r) => r.id === first.R || r.hypothesisId === first.R);
  assert.equal(atFirst?.versionAtTc ?? atFirst?.version, v0, 'S3 Session 1\'s earlier position never learns the later version');
  return { s1: await sessionIntegrity(ctx, s1, 'S3 s1'), s2: await sessionIntegrity(ctx, s2, 'S3 s2') };
}

// ------------------------------------------------------------------------------------------------------------------ S4
/**
 * S4 topic change mid-analysis. The first exchange's execution builds its grounding universe (the source's frontier), then
 * the person changes topic: the next exchange is written and its analysis token read. The first execution's knowledge writes
 * advance only the Same-SP sequence, so the live path's 0222 commit with the token read BEFORE them still commits. The first
 * execution's universe frontier never moves to the new head; the new exchange's delivery waits until the first execution
 * ends and then builds its own frontier.
 */
async function scenarioS4(ctx) {
  const P = await human(ctx);
  const s = await newSession(ctx, P);
  const work = await exchange(ctx, P, s, 'مشروع الشغل اتأخر تاني.', 'إيه اللي أخره؟');
  const { execution: x1 } = await deliver(ctx, 'A', work);
  const m1 = await memoryWrite(ctx, 'A', x1.id, work, 'PERSONAL_FACT', 'مشروع الشغل اتأخر تاني');
  const u1 = await beginGeneration(ctx, 'A', x1.id, work, [`memory:${m1}`]);
  assert.equal(u1.frontierSp, work.sp.hi, 'S4 the universe is cut at the source exchange\'s frontier');
  // The topic changes: the next message is written; the live path reads its token now (its provider work would run here).
  const family = await writtenTurn(ctx, P, s, 'أختي هتتجوز الشهر الجاي.', 'مبروك! إنت مبسوط؟');
  const token = await tokenOf(ctx, family);
  const R1 = randomUUID();
  const persisted = await anchored(ctx, work, 'S4 Reading', () => persistGeneration(ctx, 'A', x1.id, [candidate(R1, s, 'The project delays frustrate you.', [`memory:${m1}`])]));
  assert.equal(persisted.out, true);
  const moved = await clockOf(ctx, s);
  assert.equal(moved.sp, token.sp, 'S4 post-response knowledge never moves current_sp');
  assert.equal((await establish(ctx, family, { token })).length, 1, 'S4 the live path commits with the token read before the knowledge writes (0222)');
  assert.ok(family.sp.lo > work.sp.hi);
  assert.equal((await readiness(ctx, 'B', family)).pending, work.userTurn, 'S4 the new topic\'s delivery waits for the first execution');
  // The first execution's universe frontier does not move to the new head.
  const u1again = (await one(ctx, 'A', 'SELECT public.build_hypothesis_subject_grounding_universe_v1($1) AS u', [x1.id])).u;
  assert.equal(u1again.frontierSp, work.sp.hi, 'S4 the first execution\'s frontier stays at its source');
  assert.equal((await anchored(ctx, work, 'S4 Confidence after the topic change', () => confidenceBatch(ctx, 'A', x1.id))).out, 'COMPLETED');
  assert.equal(await finish(ctx, 'A', x1.id), true);
  const { execution: x2 } = await deliver(ctx, 'B', family);
  const m2 = await memoryWrite(ctx, 'B', x2.id, family, 'PERSONAL_FACT', 'أختي هتتجوز الشهر الجاي');
  const u2 = await beginGeneration(ctx, 'B', x2.id, family, [`memory:${m2}`]);
  assert.equal(u2.frontierSp, family.sp.hi, 'S4 the new topic\'s universe is cut at its own frontier');
  assert.equal(await finish(ctx, 'B', x2.id, 'COMPLETED', 'COMPLETED', 'DONE'), true);
  const [rEvent] = await ctx.own("SELECT session_position AS sp FROM public.historical_reading_events WHERE hypothesis_id = $1 AND event_kind = 'CREATED'", [R1]);
  assert.equal(rEvent?.sp, work.sp.hi, 'S4 the first topic\'s Reading is anchored where the head was at its commit, never at the new topic');
  return { integrity: await sessionIntegrity(ctx, s, 'S4'), frontiers: [u1.frontierSp, u1again.frontierSp, u2.frontierSp] };
}

// ------------------------------------------------------------------------------------------------------------------ S5
/**
 * S5 a correction arrives before an earlier computation finishes. A first exchange records m0. The next exchange's execution
 * builds its generation on m0 (its intent names it; the candidate claim is open - the provider is working). Meanwhile the
 * person's next message corrects m0 through a Memory command (the request path, 0152 / 0186 v2). The earlier execution then
 * resumes: its own write of m0's words is refused (SUPERSEDED_BY_LATER_COMMAND: a later command withdrew them), and its
 * Reading built on the corrected Memory does not persist as relying on it.
 */
async function scenarioS5(ctx) {
  const P = await human(ctx);
  const s = await newSession(ctx, P);
  const e0 = await exchange(ctx, P, s, 'أنا بشتغل في شركة كبيرة.', 'بتشتغل إيه فيها؟');
  const { execution: x0 } = await deliver(ctx, 'A', e0);
  const m0 = await memoryWrite(ctx, 'A', x0.id, e0, 'PERSONAL_FACT', 'أنا بشتغل في شركة كبيرة');
  assert.equal(await finish(ctx, 'A', x0.id), true);
  const e1 = await exchange(ctx, P, s, 'الشغل في الشركة دي مرهق.', 'مرهق إزاي؟');
  const { execution: x1 } = await deliver(ctx, 'A', e1);
  await beginGeneration(ctx, 'A', x1.id, e1, [`memory:${m0}`]);
  // The correction (request path) while the earlier computation is still open.
  const t2 = await memoryCommand(ctx, P, s, { kind: 'CORRECT', outcome: 'CORRECTED', target: m0, content: 'أنا بشتغل في شركة صغيرة.', type: 'PERSONAL_FACT' });
  t2.reply = 'reply:CORRECTED';
  await establish(ctx, t2);
  const [{ result_memory_id: m0b }] = await ctx.own('SELECT result_memory_id FROM public.memory_control_commands WHERE source_turn_id = $1', [t2.userTurn]);
  assert.equal(await standing(ctx, P, m0), 'CORRECTED', 'S5 the correction is reflected at once');
  assert.equal((await readiness(ctx, 'B', t2)).pending, e1.userTurn, 'S5 the correcting turn\'s post-response waits for the earlier execution');
  // The earlier execution resumes: its write of the withdrawn words is refused.
  assert.equal(await claim(ctx, 'A', x1.id, 'MEMORY_WRITE'), true);
  const r = await recordMemory(ctx, 'A', e1, randomUUID(), 'PERSONAL_FACT', 'أنا بشتغل في شركة كبيرة');
  assert.equal(r.outcome, 'SUPERSEDED_BY_LATER_COMMAND', 'S5 an earlier message never brings back words a later command corrected');
  // Its Reading on the corrected Memory.
  const R1 = randomUUID();
  // The durable candidate set naming the corrected Memory is refused whole (22023, the evidence-eligibility gate); no Reading.
  await refused(() => persistGeneration(ctx, 'A', x1.id, [candidate(R1, s, 'Your work at the company exhausts you.', [`memory:${m0}`])]), ['22023'], /Evidence is not eligible/u);
  const persisted = 'REFUSED 22023 Evidence is not eligible.';
  const r1 = await readingOf(ctx, R1);
  assert.ok(!r1, 'S5 no Reading persists on corrected evidence');
  assert.equal(await finish(ctx, 'A', x1.id), true);
  await commandTurnDone(ctx, 'B', t2);
  const memories = await ctx.own('SELECT id, status FROM public.memories WHERE user_id = $1 ORDER BY created_at, id', [P]);
  assert.deepEqual(memories.map((m) => [m.id, m.status]), [[m0, 'SUPERSEDED'], [m0b, 'ACTIVE']], 'S5 exactly the corrected Memory and its successor');
  return { integrity: await sessionIntegrity(ctx, s, 'S5'), persistence: persisted, readingPersisted: Boolean(r1), relied: r1 ? (await reliance(ctx, 'A', P, [R1]))[R1] : null };
}

// ------------------------------------------------------------------------------------------------------------------ S6
/**
 * S6a a stalled post-response worker resumes after losing ownership. Instance A acquires the execution and claims MEMORY_WRITE,
 * then stalls before its provider answer. The delivery is redelivered to instance B, which joins the execution, finds the
 * CLAIMED effect and quarantines the execution (INDETERMINATE_EFFECT, the dispatcher's canonical rule). A resumes: its write
 * is refused (MEMORY_WRITE_EXECUTION_NOT_ASSOCIATED, 42501) and nothing of it lands; the person's next turn is not blocked.
 */
async function scenarioS6PostResponse(ctx) {
  const P = await human(ctx);
  const s = await newSession(ctx, P);
  const e = await exchange(ctx, P, s, 'نمت قليل جدًا امبارح.', 'إيه اللي صحاك؟');
  const { execution: x } = await deliver(ctx, 'A', e);
  assert.equal(await claim(ctx, 'A', x.id, 'MEMORY_WRITE'), true, 'S6a A claims');
  const redelivered = await acquire(ctx, 'B', e);
  assert.deepEqual([redelivered.id, redelivered.attempt_count], [x.id, 2], 'S6a the redelivery joins the execution');
  const claimed = (await ctx.own("SELECT effect_key FROM public.post_response_intelligence_effects WHERE execution_id = $1 AND state = 'CLAIMED'", [x.id])).map((r) => r.effect_key);
  assert.deepEqual(claimed, ['MEMORY_WRITE'], 'S6a B finds the CLAIMED effect');
  assert.equal(await finish(ctx, 'B', x.id, 'QUARANTINED', 'INDETERMINATE_EFFECT', 'EFFECT_RECOVERY'), true, 'S6a B quarantines (never a replay)');
  await refused(() => recordMemory(ctx, 'A', e, randomUUID(), 'PERSONAL_FACT', 'نمت قليل جدًا امبارح'), ['42501'], /MEMORY_WRITE_EXECUTION_NOT_ASSOCIATED/u);
  assert.equal(await countOf(ctx, 'SELECT count(*)::int AS n FROM public.memories WHERE user_id = $1', [P]), 0, 'S6a the stale owner wrote nothing');
  assert.equal(await finish(ctx, 'A', x.id), false, 'S6a the stale owner cannot finish a quarantined execution');
  const next = await exchange(ctx, P, s, 'النهارده أحسن.', 'كويس.');
  assert.deepEqual(await readiness(ctx, 'B', next), { frontier: 'ESTABLISHED', pending: null }, 'S6a a quarantined execution has ended: the next turn is ready');
  const { execution: xn } = await deliver(ctx, 'B', next);
  assert.equal(await finish(ctx, 'B', xn.id), true);
  return { quarantined: true };
}
/**
 * S6b a stalled call-analysis worker resumes after losing ownership (the 0221 call-less EXCHANGE item). Worker A claims the
 * item and stalls; its item claim and its Session lease lapse; worker B reclaims (attempt 2) and holds the Session lease. A's
 * late RELEASE is NOT_HOLDER and neither resets B's claim nor drops B's lease (fenced by holder). B commits the exchange
 * (0222 v2) and settles COMPLETE. A's late commit of the same exchange is answered from storage (no second unit), and its
 * late COMPLETE is ALREADY_SETTLED. Readiness: ESTABLISHED.
 */
async function scenarioS6CallAnalysis(ctx) {
  const P = await human(ctx);
  const s = await newSession(ctx, P);
  const e = await writtenTurn(ctx, P, s, 'اتخانقت مع أخويا.', 'على إيه؟');
  assert.equal((await one(ctx, 'LIVE', 'SELECT public.server_enqueue_text_exchange_recovery_v1($1, $2, $3, $4, NULL) AS o', [P, s, e.userTurn, e.assistantTurn])).o, 'ENQUEUED');
  const claimItem = (inst, token) => one(ctx, inst, 'SELECT * FROM public.server_claim_call_analysis_item_v1($1, $2)', [s, token]);
  const settle = (inst, token, outcome) => one(ctx, inst, 'SELECT * FROM public.server_settle_call_analysis_item_v1($1, NULL, 1, $2, $3, $4, NULL)', [s, 'EXCHANGE', token, outcome]);
  const tA = randomUUID();
  const cA = await claimItem('A', tA);
  assert.deepEqual([cA.outcome, cA.call_id, cA.half, cA.turn_id, cA.attempt_count], ['CLAIMED', null, 'EXCHANGE', e.userTurn, 1], 'S6b A claims the call-less item');
  const tokenA = await tokenOf(ctx, e);
  // A stalls: its item claim and its Session lease lapse.
  await ctx.own("UPDATE voice_private.call_analysis_queue SET lease_until = clock_timestamp() - interval '1 second' WHERE session_id = $1", [s]);
  await ctx.own("UPDATE voice_private.session_semantic_leases SET lease_until = clock_timestamp() - interval '1 second' WHERE session_id = $1", [s]);
  const tB = randomUUID();
  const cB = await claimItem('B', tB);
  assert.deepEqual([cB.outcome, cB.attempt_count], ['CLAIMED', 2], 'S6b B reclaims the lapsed item');
  const leaseOf = async () => (await ctx.own('SELECT holder FROM voice_private.session_semantic_leases WHERE session_id = $1', [s]))[0]?.holder ?? null;
  assert.equal(await leaseOf(), tB, 'S6b B holds the Session lease');
  // A resumes: its RELEASE is refused and fenced.
  assert.equal((await settle('A', tA, 'RELEASE')).outcome, 'NOT_HOLDER', 'S6b the stale worker is NOT_HOLDER');
  const [item] = await ctx.own('SELECT queue_state, claim_token, attempt_count FROM voice_private.call_analysis_queue WHERE session_id = $1', [s]);
  assert.deepEqual([item.queue_state, item.claim_token, item.attempt_count], ['CLAIMED', tB, 2], 'S6b B\'s claim is untouched');
  assert.equal(await leaseOf(), tB, 'S6b B\'s Session lease is untouched (fenced by holder)');
  // B commits and settles.
  assert.equal((await establish(ctx, e, { inst: 'B' })).length, 1);
  assert.deepEqual([(await settle('B', tB, 'COMPLETE')).outcome], ['SETTLED'], 'S6b B settles COMPLETE');
  const units = await countOf(ctx, 'SELECT count(*)::int AS n FROM public.conversation_units WHERE source_turn_id = ANY($1::uuid[])', [[e.userTurn, e.assistantTurn]]);
  // A's late commit of the same exchange (its own batch ids, its stale token) and its late COMPLETE.
  let late;
  try {
    late = (await establish(ctx, e, { inst: 'A', token: tokenA })).map((r) => r.outcome ?? r.commit_outcome ?? Object.keys(r).join(','));
  } catch (error) {
    late = `REFUSED ${error.code} ${error.message}`;
  }
  assert.equal(await countOf(ctx, 'SELECT count(*)::int AS n FROM public.conversation_units WHERE source_turn_id = ANY($1::uuid[])', [[e.userTurn, e.assistantTurn]]), units,
    `S6b the stale worker's commit writes no second unit (${JSON.stringify(late)})`);
  assert.equal((await settle('A', tA, 'COMPLETE')).outcome, 'ALREADY_SETTLED', 'S6b the stale worker\'s COMPLETE is ALREADY_SETTLED');
  assert.deepEqual(await readiness(ctx, 'B', e), { frontier: 'ESTABLISHED', pending: null }, 'S6b the exchange is established');
  return { lateCommit: late, units };
}

// ------------------------------------------------------------------------------------------------------------------ S7
/**
 * S7 multi-instance work for the same person: two instances (two connections, real transactions and lock waits) race on
 * the same delivery and the same effects - one execution (attempts 1 and 2), each effect claimed by exactly one, one Memory
 * (CREATED / ALREADY_RECORDED under the owner lock), one Reading, one update batch application, one finish - and a later
 * turn's delivery stays ordered behind the running execution.
 */
async function scenarioS7(ctx) {
  const P = await human(ctx);
  const s = await newSession(ctx, P);
  const first = await analysed(ctx, 'A', P, s, 'بدأت أجري الصبح.', 'من إمتى؟', 'You are building a morning habit.');
  const e = await exchange(ctx, P, s, 'جريت خمسة كيلو النهارده.', 'برافو! حاسس بإيه؟');
  const e2 = await exchange(ctx, P, s, 'رجلي بتوجعني شوية.', 'خد بالك من نفسك.');
  assert.equal((await readiness(ctx, 'A', e)).pending, null);
  const both = (fa, fb) => Promise.all([fa('A'), fb('B')]);
  // Two FIRST deliveries at once. 0022's acquire inserts ON CONFLICT (source_turn_id) DO NOTHING, but the row is also unique on
  // event_id, a NON-arbiter index: when both inserts race, the loser can be refused 23505 on event_id instead of joining (a
  // PostgreSQL ON CONFLICT property). Either way there is ONE execution; a refused delivery is a failed delivery, and its
  // redelivery joins as attempt 2. The branch taken is recorded as evidence (it is timing-dependent).
  const settled = await Promise.allSettled([acquire(ctx, 'A', e), acquire(ctx, 'B', e)]);
  const firstAcquire = settled.map((r) => (r.status === 'fulfilled' ? 'JOINED' : `REFUSED ${r.reason.code}`));
  for (const r of settled) {
    if (r.status === 'rejected') assert.deepEqual([r.reason.code, /post_response_intelligence_executions_event_id_key/u.test(r.reason.message)], ['23505', true], `S7 a racing first delivery is refused only on the event identity (${r.reason.message})`);
  }
  assert.ok(settled.some((r) => r.status === 'fulfilled'), 'S7 at least one racing delivery acquires');
  const [xa, xb] = await Promise.all(settled.map((r, k) => (r.status === 'fulfilled' ? r.value : acquire(ctx, k === 0 ? 'A' : 'B', e))));
  assert.equal(xa.id, xb.id, 'S7 one execution for two concurrent deliveries');
  assert.deepEqual([xa.attempt_count, xb.attempt_count].sort(), [1, 2], 'S7 attempts 1 and 2');
  assert.equal(await countOf(ctx, 'SELECT count(*)::int AS n FROM public.post_response_intelligence_executions WHERE source_turn_id = $1', [e.userTurn]), 1, 'S7 one execution row');
  const x = xa.id;
  assert.equal((await readiness(ctx, 'B', e2)).pending, e.userTurn, 'S7 the later turn stays ordered behind the running execution');
  const claims = await both((i) => claim(ctx, i, x, 'MEMORY_WRITE'), (i) => claim(ctx, i, x, 'MEMORY_WRITE'));
  assert.deepEqual([...claims].sort(), [false, true], 'S7 MEMORY_WRITE claimed by exactly one instance');
  const ids = [randomUUID(), randomUUID()];
  const records = await both((i) => recordMemory(ctx, i, e, ids[0], 'PERSONAL_FACT', 'جريت خمسة كيلو النهارده'), (i) => recordMemory(ctx, i, e, ids[1], 'PERSONAL_FACT', 'جريت خمسة كيلو النهارده'));
  assert.deepEqual(records.map((r) => r.outcome).sort(), ['ALREADY_RECORDED', 'CREATED'], 'S7 one Memory under the owner lock');
  const m = records.find((r) => r.outcome === 'CREATED').memory_id;
  assert.equal(records.find((r) => r.outcome === 'ALREADY_RECORDED').memory_id, m, 'S7 the replay names the same Memory');
  assert.equal((await one(ctx, 'A', 'SELECT public.complete_post_response_memory_write_effect_v1($1, $2, $3) AS ok', [x, 'FRESH_EVIDENCE_CREATED', `memory:${m}`])).ok, true);
  // One association, its batch raced by both instances: applied once.
  const v0 = (await readingOf(ctx, first.R)).version;
  assert.equal(await claim(ctx, 'A', x, 'ASSOCIATION_PROVIDER'), true);
  assert.equal((await one(ctx, 'A', 'SELECT public.complete_post_response_association_provider_effect_v1($1, $2, $3::jsonb) AS ok', [x, 'AUTHORIZED_COMMANDS', JSON.stringify(association(first.R, v0, m))])).ok, true);
  const batches = await both((i) => updateBatch(ctx, i, x, 1), (i) => updateBatch(ctx, i, x, 1));
  assert.deepEqual(batches.map((b) => b.ok).sort(), [false, true], 'S7 the update batch applies exactly once');
  assert.equal((await readingOf(ctx, first.R)).version, v0 + 1, 'S7 R1 advanced exactly one version');
  await beginGeneration(ctx, 'A', x, e, [`memory:${m}`]);
  const R = randomUUID();
  assert.equal((await one(ctx, 'A', 'SELECT public.complete_post_response_candidate_provider_effect_v1($1, $2, $3::jsonb) AS ok', [x, 'VALIDATED_CANDIDATES', JSON.stringify([candidate(R, s, 'Running makes you proud.', [`memory:${m}`])])])).ok, true);
  const persistClaims = await both((i) => claim(ctx, i, x, 'HYPOTHESIS_PERSISTENCE'), (i) => claim(ctx, i, x, 'HYPOTHESIS_PERSISTENCE'));
  assert.deepEqual([...persistClaims].sort(), [false, true], 'S7 HYPOTHESIS_PERSISTENCE claimed by exactly one instance');
  const winner = persistClaims[0] ? 'A' : 'B';
  assert.equal((await one(ctx, winner, 'SELECT public.persist_post_response_hypothesis_generation_v1($1) AS ok', [x])).ok, true);
  const conf = (await Promise.allSettled([confidenceBatch(ctx, 'A', x), confidenceBatch(ctx, 'B', x)])).map((r) => (r.status === 'fulfilled' ? r.value : `REFUSED ${r.reason.code}`));
  assert.equal(conf.filter((c) => c === 'COMPLETED').length >= 1, true, `S7 the confidence batch completes (${JSON.stringify(conf)})`);
  const finishes = await both((i) => finish(ctx, i, x), (i) => finish(ctx, i, x));
  assert.deepEqual([...finishes].sort(), [false, true], 'S7 finished by exactly one instance');
  assert.equal(await countOf(ctx, 'SELECT count(*)::int AS n FROM public.memories WHERE user_id = $1', [P]), 2, 'S7 no duplicate Memory');
  assert.equal(await countOf(ctx, 'SELECT count(*)::int AS n FROM public.hypotheses WHERE user_id = $1', [P]), 2, 'S7 no duplicate Reading');
  const confidenceEvents = await countOf(ctx, "SELECT count(*)::int AS n FROM public.historical_confidence_events WHERE hypothesis_id = $1", [R]);
  assert.ok(confidenceEvents <= 1, 'S7 at most one confidence event per Reading per batch');
  const { execution: x2 } = await deliver(ctx, 'B', e2);
  assert.equal(await finish(ctx, 'B', x2.id), true);
  return { integrity: await sessionIntegrity(ctx, s, 'S7'), firstAcquire, confidence: conf };
}

// ------------------------------------------------------------------------------------------------------------------ S8
/**
 * S8 evidence withdrawn mid-computation. R0 rests on m0. The next exchange's execution builds a generation on m0 (and its own
 * m1); while its provider works, the person's next message FORGETS m0 (the request path). The withdrawal is reflected at
 * once (standing WITHDRAWN, reliance on R0 withheld); the resumed generation never persists a Reading relying on m0; the
 * execution's housekeeping detaches the withdrawn link from R0 (a history event, attributed), and a replay detaches nothing.
 */
async function scenarioS8(ctx) {
  const P = await human(ctx);
  const s = await newSession(ctx, P);
  const first = await analysed(ctx, 'A', P, s, 'أنا بدخن علبة في اليوم.', 'من إمتى؟', 'Smoking is part of your daily routine.');
  const e1 = await exchange(ctx, P, s, 'بحاول أقلل السجاير.', 'إزاي بتحاول؟');
  const { execution: x1 } = await deliver(ctx, 'A', e1);
  const m1 = await memoryWrite(ctx, 'A', x1.id, e1, 'GOAL', 'بحاول أقلل السجاير');
  await beginGeneration(ctx, 'A', x1.id, e1, [`memory:${first.m}`, `memory:${m1}`]);
  const t2 = await memoryCommand(ctx, P, s, { kind: 'FORGET', outcome: 'FORGOTTEN', target: first.m });
  t2.reply = 'reply:FORGOTTEN';
  await establish(ctx, t2, { uncertain: FORGET_BINDS });
  assert.equal(await standing(ctx, P, first.m), 'WITHDRAWN', 'S8 the withdrawal is reflected at once');
  assert.notEqual((await reliance(ctx, 'A', P, [first.R]))[first.R], 'NONE', 'S8 reliance on R0 is withheld');
  const R1 = randomUUID();
  // The durable candidate set naming the withdrawn Memory is refused whole (22023, the evidence-eligibility gate); no Reading.
  await refused(() => persistGeneration(ctx, 'A', x1.id, [candidate(R1, s, 'You are trying to cut down.', [`memory:${first.m}`, `memory:${m1}`])]), ['22023'], /Evidence is not eligible/u);
  const persisted = 'REFUSED 22023 Evidence is not eligible.';
  const r1 = await readingOf(ctx, R1);
  assert.ok(!r1, 'S8 no Reading persists on the withdrawn Memory');
  const detached = await anchored(ctx, e1, 'S8 housekeeping', () => housekeep(ctx, 'A', e1));
  assert.ok(detached.out >= 1, `S8 the housekeeping detaches the withdrawn link (${detached.out})`);
  const r0 = await readingOf(ctx, first.R);
  assert.equal(r0.supporting.includes(`memory:${first.m}`), false, 'S8 R0 no longer carries the withdrawn link');
  assert.ok(detached.events.some((ev) => ev.subject === first.R), 'S8 the detachment is a history event of R0 at the head');
  assert.equal(await housekeep(ctx, 'A', e1), 0, 'S8 a replay detaches nothing');
  assert.equal(await finish(ctx, 'A', x1.id), true);
  await commandTurnDone(ctx, 'B', t2);
  return { integrity: await sessionIntegrity(ctx, s, 'S8'), detached: detached.out, persistence: persisted, readingPersisted: Boolean(r1), r0Status: r0.status };
}

// ------------------------------------------------------------------------------------------------------------------ S9 (C-16)
// The fenced commands of 0224: every command carries the delivery's attempt (the execution's attempt_count at its acquire).
const claimF = async (ctx, inst, exec, key, attempt) => (await one(ctx, inst, 'SELECT public.claim_post_response_intelligence_effect_v2($1, $2, $3) AS ok', [exec, key, attempt])).ok;
const reclaimF = async (ctx, inst, exec, key, attempt) => (await one(ctx, inst, 'SELECT public.reclaim_post_response_intelligence_effect_v1($1, $2, $3) AS r', [exec, key, attempt])).r;
const recoverF = (ctx, inst, exec, attempt) => one(ctx, inst, 'SELECT * FROM public.recover_post_response_memory_write_v1($1, $2)', [exec, attempt]);
// Task 6 OC (0230): the automatic re-drive the dispatcher asks for when it finds its interrupted effect exhausted.
const autoF = async (ctx, inst, exec, key, attempt) => (await one(ctx, inst, 'SELECT public.redrive_post_response_recovery_automatically_v1($1, $2, $3) AS r', [exec, key, attempt])).r;
const automaticOf = async (ctx, exec) => (await ctx.own("SELECT effect_key, exhausted_at_attempt, interrupted_attempt, honoured_attempt FROM public.post_response_intelligence_recovery_redrives WHERE execution_id = $1 AND origin = 'AUTOMATIC' ORDER BY honoured_attempt", [exec]))
  .map((r) => [r.effect_key, r.exhausted_at_attempt, r.interrupted_attempt, r.honoured_attempt]);
const recordMemoryF = (ctx, inst, e, memoryId, type, content, attempt) =>
  one(ctx, inst, 'SELECT * FROM public.background_record_memory_v2($1, $2, $3, $4, 0.9, 0.6, NULL, $5)', [e.userTurn, memoryId, type, content, attempt]);
const completeMemoryF = async (ctx, inst, exec, code, reference, attempt) =>
  (await one(ctx, inst, 'SELECT public.complete_post_response_memory_write_effect_v2($1, $2, $3, $4) AS ok', [exec, code, reference, attempt])).ok;
const finishF = async (ctx, inst, exec, attempt, state = 'COMPLETED', code = 'COMPLETED', stage = 'DONE') =>
  (await one(ctx, inst, 'SELECT public.finish_post_response_intelligence_execution_v2($1, $2, $3, $4, $5) AS ok', [exec, state, code, stage, attempt])).ok;
const intentPayload = (e, evidenceIds) => JSON.stringify({ problem: { text: e.content, source: 'CURRENT_USER_TURN', sourceTurnId: e.userTurn }, domain: 'WORK',
  scope: { kind: 'CONVERSATION_SESSION', sessionId: e.session, serialized: scopeOf(e.session) }, evidenceIds });
const completeIntentF = async (ctx, inst, exec, e, evidenceIds, attempt) =>
  (await one(ctx, inst, 'SELECT public.complete_post_response_intent_provider_effect_v2($1, $2, $3::jsonb, $4) AS ok', [exec, 'INTENT_AUTHORIZED', intentPayload(e, evidenceIds), attempt])).ok;
const claimsOf = async (ctx, exec) => Object.fromEntries((await ctx.own(`SELECT f.effect_key, f.state, c.claim_attempt, c.recovered_from_attempt, c.recovery_disposition
    FROM public.post_response_intelligence_effects f LEFT JOIN public.post_response_intelligence_effect_claims c USING (execution_id, effect_key)
   WHERE f.execution_id = $1`, [exec])).map((r) => [r.effect_key, [r.state, r.claim_attempt, r.recovered_from_attempt, r.recovery_disposition]]));

/**
 * S9a a provider effect interrupted by a worker's death and transferred to another instance (C-16). Instance A (attempt 1)
 * writes the Memory (completed) and claims INTENT_PROVIDER, then dies during the provider call. The delivery is redelivered to
 * instance B, which joins (attempt 2), REUSES the completed Memory effect, re-claims INTENT_PROVIDER once (its one bounded
 * recovery) and finishes the whole chain - Reading, Confidence, gaps - under its attempt. A's late completion, write and finish
 * are fenced. Exactly one Memory and one Reading; every knowledge event anchored at the head of its commit; commit instants
 * contiguous (the Replay authority).
 */
async function scenarioS9a(ctx, { fenced = true } = {}) {
  const P = await human(ctx);
  const s = await newSession(ctx, P);
  const e = await exchange(ctx, P, s, 'بقيت بجري كل يوم الصبح.', 'من إمتى؟');
  const { execution: x } = await deliver(ctx, 'A', e, { fenced });
  assert.equal(x.attempt_count, 1);
  assert.equal(await claimF(ctx, 'A', x.id, 'MEMORY_WRITE', 1), true);
  const m = randomUUID();
  const written = (await anchored(ctx, e, 'S9a Memory', () => recordMemoryF(ctx, 'A', e, m, 'PERSONAL_FACT', 'بقيت بجري كل يوم الصبح', 1))).out;
  assert.deepEqual([written.outcome, written.memory_id], ['CREATED', m]);
  assert.equal(await completeMemoryF(ctx, 'A', x.id, 'FRESH_EVIDENCE_CREATED', `memory:${m}`, 1), true);
  assert.equal(await claimF(ctx, 'A', x.id, 'INTENT_PROVIDER', 1), true, 'S9a A claims the intent provider effect and dies during the call');
  const redelivered = await acquire(ctx, 'B', e, fenced);
  assert.deepEqual([redelivered.id, redelivered.attempt_count], [x.id, 2], 'S9a the redelivery joins the execution on instance B');
  const before = await claimsOf(ctx, x.id);
  assert.deepEqual(before.MEMORY_WRITE.slice(0, 2), ['COMPLETED', 1], 'S9a the completed Memory effect is reused, never re-run');
  assert.deepEqual(before.INTENT_PROVIDER.slice(0, 3), ['CLAIMED', 1, null], 'S9a B finds the interrupted claim');
  assert.equal(await reclaimF(ctx, 'B', x.id, 'INTENT_PROVIDER', 2), 'RECLAIMED', 'S9a B recovers the interrupted effect once');
  // The interrupted owner comes back (its provider answer arrives late).
  assert.equal(await completeIntentF(ctx, 'A', x.id, e, [`memory:${m}`], 1), false, 'S9a the interrupted owner\'s late completion is fenced');
  assert.equal((await recordMemoryF(ctx, 'A', e, randomUUID(), 'PERSONAL_FACT', 'بقيت بجري كل يوم الصبح', 1)).outcome, 'OWNER_FENCED', 'S9a the interrupted owner writes no Memory');
  assert.equal(await finishF(ctx, 'A', x.id, 1), false, 'S9a the interrupted owner cannot finish');
  // B: its ONE extra provider request answered, the chain completes under attempt 2.
  assert.equal(await completeIntentF(ctx, 'B', x.id, e, [`memory:${m}`], 2), true, 'S9a B completes the recovered effect');
  await one(ctx, 'B', 'SELECT public.build_hypothesis_subject_grounding_universe_v1($1) AS u', [x.id]);
  assert.equal(await claimF(ctx, 'B', x.id, 'CANDIDATE_PROVIDER', 2), true);
  const R = randomUUID();
  assert.equal((await one(ctx, 'B', 'SELECT public.complete_post_response_candidate_provider_effect_v2($1, $2, $3::jsonb, $4) AS ok',
    [x.id, 'VALIDATED_CANDIDATES', JSON.stringify([candidate(R, s, 'You built a morning running habit.', [`memory:${m}`])]), 2])).ok, true);
  assert.equal(await claimF(ctx, 'B', x.id, 'HYPOTHESIS_PERSISTENCE', 2), true);
  assert.equal((await anchored(ctx, e, 'S9a Reading', async () => (await one(ctx, 'B', 'SELECT public.persist_post_response_hypothesis_generation_v2($1, 2) AS ok', [x.id])).ok)).out, true);
  assert.equal((await anchored(ctx, e, 'S9a Confidence', async () => (await one(ctx, 'B', 'SELECT public.execute_post_response_confidence_batch_v2($1, 2) AS s', [x.id])).s)).out, 'COMPLETED');
  await anchored(ctx, e, 'S9a gaps', () => one(ctx, 'B', 'SELECT public.sync_post_response_information_gaps_v1($1) AS g', [x.id]));
  assert.equal(await finishF(ctx, 'B', x.id, 2), true);
  assert.equal(await countOf(ctx, 'SELECT count(*)::int AS n FROM public.memories WHERE user_id = $1', [P]), 1, 'S9a exactly one Memory');
  assert.equal(await countOf(ctx, 'SELECT count(*)::int AS n FROM public.hypotheses WHERE user_id = $1', [P]), 1, 'S9a exactly one Reading');
  const after = await claimsOf(ctx, x.id);
  assert.deepEqual(after.INTENT_PROVIDER, ['COMPLETED', 2, 1, 'RECLAIMED'], 'S9a the recovery is durable and attributed');
  return { claims: after, integrity: await sessionIntegrity(ctx, s, 'S9a') };
}

/**
 * S9b a committed Memory write interrupted before its effect completed, then the person corrects / forgets that Memory (the
 * real request-path command) BEFORE the recovery. The recovering instance completes the effect from the Memory's CURRENT
 * standing - NO_FRESH_EVIDENCE - so no corrected or forgotten Memory is ever handed to Association; the writer is never
 * re-run and the command's own turn waits for, then follows, the recovered execution.
 */
async function scenarioS9b(ctx, { kind, outcome, standingIs, disposition }) {
  const P = await human(ctx);
  const s = await newSession(ctx, P);
  const e0 = await exchange(ctx, P, s, 'أنا ساكن في الإسكندرية.', 'من زمان؟');
  const { execution: x0 } = await deliver(ctx, 'A', e0, { fenced: true });
  assert.equal(await claimF(ctx, 'A', x0.id, 'MEMORY_WRITE', 1), true);
  const m0 = randomUUID();
  assert.equal((await recordMemoryF(ctx, 'A', e0, m0, 'PERSONAL_FACT', 'أنا ساكن في الإسكندرية', 1)).outcome, 'CREATED');
  // A dies after the write committed and before its effect completed.
  const t2 = await memoryCommand(ctx, P, s, kind === 'CORRECT'
    ? { kind, outcome, target: m0, content: 'أنا ساكن في القاهرة.', type: 'PERSONAL_FACT' } : { kind, outcome, target: m0 });
  t2.reply = `reply:${outcome}`;
  await establish(ctx, t2, { uncertain: FORGET_BINDS && kind === 'FORGET' });
  assert.equal(await standing(ctx, P, m0), standingIs, `S9b the ${kind} is reflected at once`);
  assert.equal((await readiness(ctx, 'B', t2)).pending, e0.userTurn, 'S9b the command turn\'s post-response waits for the interrupted execution');
  assert.equal((await acquire(ctx, 'B', e0, true)).attempt_count, 2);
  const r = await recoverF(ctx, 'B', x0.id, 2);
  assert.deepEqual([r.outcome, r.result_reference, r.disposition], ['COMPLETED', null, disposition], 'S9b the committed write is completed from its current standing');
  const [effect] = await ctx.own("SELECT result_code, result_reference FROM public.post_response_intelligence_effects WHERE execution_id = $1 AND effect_key = 'MEMORY_WRITE'", [x0.id]);
  assert.deepEqual([effect.result_code, effect.result_reference], ['NO_FRESH_EVIDENCE', null], `S9b a ${disposition} Memory is never fresh Evidence`);
  assert.equal(await completeMemoryF(ctx, 'A', x0.id, 'FRESH_EVIDENCE_CREATED', `memory:${m0}`, 1), false, 'S9b the interrupted owner cannot resurrect it');
  assert.equal(await finishF(ctx, 'B', x0.id, 2), true);
  await commandTurnDone(ctx, 'B', t2);
  const memories = await ctx.own('SELECT id, status FROM public.memories WHERE user_id = $1 ORDER BY created_at, id', [P]);
  assert.equal(memories.filter((x) => x.id === m0).length, 1, 'S9b the writer was never re-run');
  assert.equal(memories.length, kind === 'CORRECT' ? 2 : 1, 'S9b only the command wrote (a correction\'s successor)');
  return { disposition: r.disposition, memories: memories.map((x) => x.status), integrity: await sessionIntegrity(ctx, s, `S9b ${kind}`) };
}

/**
 * S9c a Memory write interrupted BEFORE it committed, then a later correction lands before the recovery. The recovering
 * instance re-claims once (NOT_COMMITTED) and runs the ONE writer again, which re-checks the person's state at ITS commit and
 * answers SUPERSEDED_BY_LATER_COMMAND: an earlier message never brings back words a later command corrected.
 */
async function scenarioS9c(ctx) {
  const P = await human(ctx);
  const s = await newSession(ctx, P);
  const e0 = await exchange(ctx, P, s, 'أنا بشتغل في شركة كبيرة.', 'بتشتغل إيه فيها؟');
  // The earlier turn only establishes the Memory the correction targets: written through the pre-0224 surface, unfenced.
  const { execution: x0 } = await deliver(ctx, 'A', e0);
  const m0 = await memoryWrite(ctx, 'A', x0.id, e0, 'PERSONAL_FACT', 'أنا بشتغل في شركة كبيرة');
  assert.equal(await finish(ctx, 'A', x0.id), true);
  const e1 = await exchange(ctx, P, s, 'أنا بشتغل في شركة كبيرة فعلًا.', 'تمام.');
  const { execution: x1 } = await deliver(ctx, 'A', e1, { fenced: true });
  assert.equal(await claimF(ctx, 'A', x1.id, 'MEMORY_WRITE', 1), true, 'S9c A claims and dies before its write');
  const t2 = await memoryCommand(ctx, P, s, { kind: 'CORRECT', outcome: 'CORRECTED', target: m0, content: 'أنا بشتغل في شركة صغيرة.', type: 'PERSONAL_FACT' });
  t2.reply = 'reply:CORRECTED';
  await establish(ctx, t2);
  assert.equal((await acquire(ctx, 'B', e1, true)).attempt_count, 2);
  const r = await recoverF(ctx, 'B', x1.id, 2);
  assert.deepEqual([r.outcome, r.disposition], ['RECLAIMED', 'NOT_COMMITTED'], 'S9c nothing committed: re-claimed once');
  const replay = await recordMemoryF(ctx, 'B', e1, randomUUID(), 'PERSONAL_FACT', 'أنا بشتغل في شركة كبيرة', 2);
  assert.equal(replay.outcome, 'SUPERSEDED_BY_LATER_COMMAND', 'S9c the re-run writer honours the later correction');
  assert.equal((await recordMemoryF(ctx, 'A', e1, randomUUID(), 'PERSONAL_FACT', 'أنا بشتغل في شركة كبيرة', 1)).outcome, 'OWNER_FENCED', 'S9c the interrupted owner writes nothing');
  assert.equal(await completeMemoryF(ctx, 'B', x1.id, 'NO_FRESH_EVIDENCE', null, 2), true);
  assert.equal(await finishF(ctx, 'B', x1.id, 2), true);
  await commandTurnDone(ctx, 'B', t2);
  const memories = await ctx.own('SELECT id, status FROM public.memories WHERE user_id = $1 ORDER BY created_at, id', [P]);
  assert.deepEqual(memories.map((x) => x.status), ['SUPERSEDED', 'ACTIVE'], 'S9c exactly the corrected Memory and its successor');
  return { recovered: r.outcome, writer: replay.outcome, integrity: await sessionIntegrity(ctx, s, 'S9c') };
}

/**
 * S9d a second interruption of the same effect: A (attempt 1) and then B (attempt 2, the one recovery) both die holding
 * INTENT_PROVIDER; the third delivery reads RECOVERY_EXHAUSTED. Since 0230 the dispatcher re-drives it automatically there
 * (S10a); THIS scenario stands for an execution that ENDED at INTENT_PROVIDER_RECOVERY_EXHAUSTED - before 0230, or at the
 * delivery ceiling - which is a durable, observable terminal (never an unlimited retry): the claim row stays as the record,
 * the automatic re-drive refuses it (FENCED: only the audited operator re-drive reopens it), and the next turn is not blocked.
 */
async function scenarioS9d(ctx) {
  const P = await human(ctx);
  const s = await newSession(ctx, P);
  const e = await exchange(ctx, P, s, 'عايز أتعلم عزف العود.', 'جميل.');
  const { execution: x } = await deliver(ctx, 'A', e, { fenced: true });
  assert.equal(await claimF(ctx, 'A', x.id, 'INTENT_PROVIDER', 1), true);
  assert.equal((await acquire(ctx, 'B', e, true)).attempt_count, 2);
  assert.equal(await reclaimF(ctx, 'B', x.id, 'INTENT_PROVIDER', 2), 'RECLAIMED');
  // B dies during its one extra provider request.
  assert.equal((await acquire(ctx, 'A', e, true)).attempt_count, 3);
  assert.equal(await reclaimF(ctx, 'A', x.id, 'INTENT_PROVIDER', 3), 'RECOVERY_EXHAUSTED', 'S9d the second interruption exhausts the recovery');
  assert.equal(await finishF(ctx, 'A', x.id, 3, 'QUARANTINED', 'INDETERMINATE_EFFECT', 'INTENT_PROVIDER_RECOVERY_EXHAUSTED'), true);
  assert.equal(await completeIntentF(ctx, 'B', x.id, e, [], 2), false, 'S9d the recovering owner\'s late answer is fenced');
  assert.equal(await autoF(ctx, 'A', x.id, 'INTENT_PROVIDER', 3), 'FENCED', 'S9d an ended execution is never re-driven automatically');
  const [ended] = await ctx.own('SELECT state, outcome_code, current_stage FROM public.post_response_intelligence_executions WHERE id = $1', [x.id]);
  assert.deepEqual([ended.state, ended.outcome_code, ended.current_stage], ['QUARANTINED', 'INDETERMINATE_EFFECT', 'INTENT_PROVIDER_RECOVERY_EXHAUSTED']);
  const claims = await claimsOf(ctx, x.id);
  assert.deepEqual(claims.INTENT_PROVIDER, ['CLAIMED', 2, 1, 'RECLAIMED'], 'S9d the interrupted effect stays observable');
  const next = await exchange(ctx, P, s, 'هبدأ الأسبوع الجاي.', 'بالتوفيق.');
  assert.deepEqual(await readiness(ctx, 'B', next), { frontier: 'ESTABLISHED', pending: null }, 'S9d the exhausted execution has ended: the next turn is ready');
  const { execution: xn } = await deliver(ctx, 'B', next, { fenced: true });
  assert.equal(await finishF(ctx, 'B', xn.id, 1), true);
  return { terminal: `${ended.state}/${ended.outcome_code}/${ended.current_stage}`, claims };
}

/**
 * S9e the bound is per interrupted effect: CANDIDATE_PROVIDER interrupted on A (attempt 1) is recovered by B (attempt 2), which
 * then dies holding HYPOTHESIS_PERSISTENCE (one atomic command: CLAIMED means it did not commit); A (attempt 3) recovers the
 * persistence (its own one recovery, no provider request) and persists exactly one Reading.
 */
async function scenarioS9e(ctx) {
  const P = await human(ctx);
  const s = await newSession(ctx, P);
  const e = await exchange(ctx, P, s, 'بحب أقرا روايات تاريخية.', 'زي إيه؟');
  const { execution: x } = await deliver(ctx, 'A', e, { fenced: true });
  assert.equal(await claimF(ctx, 'A', x.id, 'MEMORY_WRITE', 1), true);
  const m = randomUUID();
  assert.equal((await recordMemoryF(ctx, 'A', e, m, 'STABLE_PREFERENCE', 'بحب أقرا روايات تاريخية', 1)).outcome, 'CREATED');
  assert.equal(await completeMemoryF(ctx, 'A', x.id, 'FRESH_EVIDENCE_CREATED', `memory:${m}`, 1), true);
  assert.equal(await claimF(ctx, 'A', x.id, 'INTENT_PROVIDER', 1), true);
  assert.equal(await completeIntentF(ctx, 'A', x.id, e, [`memory:${m}`], 1), true);
  await one(ctx, 'A', 'SELECT public.build_hypothesis_subject_grounding_universe_v1($1) AS u', [x.id]);
  assert.equal(await claimF(ctx, 'A', x.id, 'CANDIDATE_PROVIDER', 1), true, 'S9e A dies during the candidate provider call');
  assert.equal((await acquire(ctx, 'B', e, true)).attempt_count, 2);
  assert.equal(await reclaimF(ctx, 'B', x.id, 'CANDIDATE_PROVIDER', 2), 'RECLAIMED');
  const R = randomUUID();
  assert.equal((await one(ctx, 'B', 'SELECT public.complete_post_response_candidate_provider_effect_v2($1, $2, $3::jsonb, $4) AS ok',
    [x.id, 'VALIDATED_CANDIDATES', JSON.stringify([candidate(R, s, 'You enjoy historical novels.', [`memory:${m}`])]), 2])).ok, true);
  assert.equal(await claimF(ctx, 'B', x.id, 'HYPOTHESIS_PERSISTENCE', 2), true, 'S9e B dies before the persistence commits');
  assert.equal((await acquire(ctx, 'A', e, true)).attempt_count, 3);
  assert.equal(await reclaimF(ctx, 'A', x.id, 'CANDIDATE_PROVIDER', 3), 'NOT_CLAIMED', 'S9e the recovered candidate effect is complete');
  assert.equal(await reclaimF(ctx, 'A', x.id, 'HYPOTHESIS_PERSISTENCE', 3), 'RECLAIMED', 'S9e the persistence has its own one recovery');
  assert.equal((await one(ctx, 'B', 'SELECT public.persist_post_response_hypothesis_generation_v2($1, 2) AS ok', [x.id])).ok, false, 'S9e the dead owner cannot persist');
  assert.equal((await anchored(ctx, e, 'S9e Reading', async () => (await one(ctx, 'A', 'SELECT public.persist_post_response_hypothesis_generation_v2($1, 3) AS ok', [x.id])).ok)).out, true);
  assert.equal(await finishF(ctx, 'A', x.id, 3), true);
  assert.equal(await countOf(ctx, 'SELECT count(*)::int AS n FROM public.hypotheses WHERE user_id = $1', [P]), 1, 'S9e exactly one Reading');
  const claims = await claimsOf(ctx, x.id);
  assert.deepEqual([claims.CANDIDATE_PROVIDER, claims.HYPOTHESIS_PERSISTENCE], [['COMPLETED', 2, 1, 'RECLAIMED'], ['COMPLETED', 3, 2, 'RECLAIMED']]);
  return { claims, integrity: await sessionIntegrity(ctx, s, 'S9e') };
}

/**
 * S10a Task 6 OC (0230): A (attempt 1) dies holding INTENT_PROVIDER, B (attempt 2) recovers it once and dies too; A's delivery
 * (attempt 3) reads RECOVERY_EXHAUSTED and RE-DRIVES it automatically - the database clears the used recovery under the fence
 * and audits it - then recovers it once more through the unchanged re-claim and completes. B's late answer is fenced.
 */
async function scenarioS10a(ctx) {
  const P = await human(ctx);
  const s = await newSession(ctx, P);
  const e = await exchange(ctx, P, s, 'نفسي أتعلم الخط العربي.', 'حلو.');
  const { execution: x } = await deliver(ctx, 'A', e, { fenced: true });
  assert.equal(await claimF(ctx, 'A', x.id, 'MEMORY_WRITE', 1), true);
  const m = randomUUID();
  assert.equal((await recordMemoryF(ctx, 'A', e, m, 'STABLE_PREFERENCE', 'نفسي أتعلم الخط العربي', 1)).outcome, 'CREATED');
  assert.equal(await completeMemoryF(ctx, 'A', x.id, 'FRESH_EVIDENCE_CREATED', `memory:${m}`, 1), true);
  assert.equal(await claimF(ctx, 'A', x.id, 'INTENT_PROVIDER', 1), true);
  assert.equal((await acquire(ctx, 'B', e, true)).attempt_count, 2);
  assert.equal(await reclaimF(ctx, 'B', x.id, 'INTENT_PROVIDER', 2), 'RECLAIMED');
  assert.equal((await acquire(ctx, 'A', e, true)).attempt_count, 3);
  assert.equal(await reclaimF(ctx, 'A', x.id, 'INTENT_PROVIDER', 3), 'RECOVERY_EXHAUSTED', 'S10a the second interruption exhausts the one recovery');
  assert.equal(await autoF(ctx, 'B', x.id, 'INTENT_PROVIDER', 2), 'FENCED', 'S10a the dead recovering owner cannot re-drive');
  assert.equal(await autoF(ctx, 'A', x.id, 'INTENT_PROVIDER', 3), 'REDRIVEN', 'S10a the current owner re-drives it automatically');
  assert.equal(await reclaimF(ctx, 'A', x.id, 'INTENT_PROVIDER', 3), 'RECLAIMED', 'S10a and recovers it once more');
  assert.equal(await autoF(ctx, 'A', x.id, 'INTENT_PROVIDER', 3), 'NOT_EXHAUSTED', 'S10a one re-drive per delivery');
  assert.equal(await completeIntentF(ctx, 'B', x.id, e, [`memory:${m}`], 2), false, 'S10a B\'s late answer is fenced');
  assert.equal(await completeIntentF(ctx, 'A', x.id, e, [`memory:${m}`], 3), true);
  assert.equal(await finishF(ctx, 'A', x.id, 3), true);
  const claims = await claimsOf(ctx, x.id);
  assert.deepEqual(claims.INTENT_PROVIDER, ['COMPLETED', 3, 2, 'RECLAIMED'], 'S10a the recovery is durable and attributed');
  const audit = await automaticOf(ctx, x.id);
  assert.deepEqual(audit, [['INTENT_PROVIDER', 2, 1, 3]], 'S10a exactly one AUTOMATIC audit row');
  return { claims, audit, integrity: await sessionIntegrity(ctx, s, 'S10a') };
}

/**
 * S10b an uncommitted Memory write interrupted twice (A at 1, B at 2 after its re-claim), then a later correction lands; A's
 * delivery (attempt 3) reads RECOVERY_EXHAUSTED, re-drives it automatically, re-claims it (NOT_COMMITTED) and runs the ONE
 * writer again, which re-checks the person's state at its own commit: SUPERSEDED_BY_LATER_COMMAND.
 */
async function scenarioS10b(ctx) {
  const P = await human(ctx);
  const s = await newSession(ctx, P);
  const e0 = await exchange(ctx, P, s, 'أنا بشتغل مدرس.', 'بتدرّس إيه؟');
  const { execution: x0 } = await deliver(ctx, 'A', e0);
  const m0 = await memoryWrite(ctx, 'A', x0.id, e0, 'PERSONAL_FACT', 'أنا بشتغل مدرس');
  assert.equal(await finish(ctx, 'A', x0.id), true);
  const e1 = await exchange(ctx, P, s, 'أنا بشتغل مدرس فعلًا.', 'تمام.');
  const { execution: x1 } = await deliver(ctx, 'A', e1, { fenced: true });
  assert.equal(await claimF(ctx, 'A', x1.id, 'MEMORY_WRITE', 1), true, 'S10b A dies before its write');
  assert.equal((await acquire(ctx, 'B', e1, true)).attempt_count, 2);
  assert.equal((await recoverF(ctx, 'B', x1.id, 2)).outcome, 'RECLAIMED', 'S10b B re-claims and dies before its write');
  const t2 = await memoryCommand(ctx, P, s, { kind: 'CORRECT', outcome: 'CORRECTED', target: m0, content: 'أنا بشتغل مهندس.', type: 'PERSONAL_FACT' });
  t2.reply = 'reply:CORRECTED';
  await establish(ctx, t2);
  assert.equal((await acquire(ctx, 'A', e1, true)).attempt_count, 3);
  assert.equal((await recoverF(ctx, 'A', x1.id, 3)).outcome, 'RECOVERY_EXHAUSTED');
  assert.equal(await autoF(ctx, 'A', x1.id, 'MEMORY_WRITE', 3), 'REDRIVEN', 'S10b nothing committed: re-driven automatically');
  const r = await recoverF(ctx, 'A', x1.id, 3);
  assert.deepEqual([r.outcome, r.disposition], ['RECLAIMED', 'NOT_COMMITTED']);
  const replay = await recordMemoryF(ctx, 'A', e1, randomUUID(), 'PERSONAL_FACT', 'أنا بشتغل مدرس', 3);
  assert.equal(replay.outcome, 'SUPERSEDED_BY_LATER_COMMAND', 'S10b the re-run writer honours the later correction');
  assert.equal((await recordMemoryF(ctx, 'B', e1, randomUUID(), 'PERSONAL_FACT', 'أنا بشتغل مدرس', 2)).outcome, 'OWNER_FENCED', 'S10b the dead owner writes nothing');
  assert.equal(await completeMemoryF(ctx, 'A', x1.id, 'NO_FRESH_EVIDENCE', null, 3), true);
  assert.equal(await finishF(ctx, 'A', x1.id, 3), true);
  await commandTurnDone(ctx, 'B', t2);
  const memories = await ctx.own('SELECT id, status FROM public.memories WHERE user_id = $1 ORDER BY created_at, id', [P]);
  assert.deepEqual(memories.map((x) => x.status), ['SUPERSEDED', 'ACTIVE'], 'S10b exactly the corrected Memory and its successor');
  return { writer: replay.outcome, audit: await automaticOf(ctx, x1.id), integrity: await sessionIntegrity(ctx, s, 'S10b') };
}

/**
 * S10c a Memory write COMMITTED by the recovering owner (B, attempt 2) whose effect never completed, then the person FORGETS it
 * (the real request-path command); A's delivery (attempt 3) is refused the automatic re-drive (a committed write never re-runs)
 * and completes the effect from the Memory's current standing: WITHDRAWN, NO_FRESH_EVIDENCE; one row, still DELETED.
 */
async function scenarioS10c(ctx) {
  const P = await human(ctx);
  const s = await newSession(ctx, P);
  const e0 = await exchange(ctx, P, s, 'أنا عندي قطة اسمها لولو.', 'اسم لطيف.');
  const { execution: x0 } = await deliver(ctx, 'A', e0, { fenced: true });
  assert.equal(await claimF(ctx, 'A', x0.id, 'MEMORY_WRITE', 1), true, 'S10c A dies before its write');
  assert.equal((await acquire(ctx, 'B', e0, true)).attempt_count, 2);
  assert.equal((await recoverF(ctx, 'B', x0.id, 2)).outcome, 'RECLAIMED');
  const m0 = randomUUID();
  assert.equal((await recordMemoryF(ctx, 'B', e0, m0, 'PERSONAL_FACT', 'أنا عندي قطة اسمها لولو', 2)).outcome, 'CREATED', 'S10c B commits and dies before its effect completes');
  const t2 = await memoryCommand(ctx, P, s, { kind: 'FORGET', outcome: 'FORGOTTEN', target: m0 });
  t2.reply = 'reply:FORGOTTEN';
  await establish(ctx, t2, { uncertain: FORGET_BINDS });
  assert.equal((await acquire(ctx, 'A', e0, true)).attempt_count, 3);
  assert.equal(await autoF(ctx, 'A', x0.id, 'MEMORY_WRITE', 3), 'NOT_EXHAUSTED', 'S10c a committed write is never re-driven');
  const r = await recoverF(ctx, 'A', x0.id, 3);
  assert.deepEqual([r.outcome, r.result_reference, r.disposition], ['COMPLETED', null, 'WITHDRAWN'], 'S10c completed from the current standing');
  assert.equal(await completeMemoryF(ctx, 'B', x0.id, 'FRESH_EVIDENCE_CREATED', `memory:${m0}`, 2), false, 'S10c the dead owner cannot resurrect it');
  assert.equal(await finishF(ctx, 'A', x0.id, 3), true);
  await commandTurnDone(ctx, 'B', t2);
  const memories = await ctx.own('SELECT id, status FROM public.memories WHERE user_id = $1', [P]);
  assert.deepEqual(memories.map((x) => [x.id === m0, x.status]), [[true, 'DELETED']], 'S10c one row, still forgotten');
  return { disposition: r.disposition, audit: await automaticOf(ctx, x0.id), integrity: await sessionIntegrity(ctx, s, 'S10c') };
}

/**
 * S10d the bound: every delivery dies holding INTENT_PROVIDER. Re-driven automatically at attempt 3 and at attempt 4; at the
 * delivery ceiling (attempt 5, 0022) the dispatcher ends it durably at EFFECT_RECOVERY without asking (the database would
 * answer DELIVERY_CEILING). Two AUTOMATIC rows, at most four requests; the person's next turn is ready.
 */
async function scenarioS10d(ctx) {
  const P = await human(ctx);
  const s = await newSession(ctx, P);
  const e = await exchange(ctx, P, s, 'بفكر أسافر أسوان.', 'إمتى؟');
  const { execution: x } = await deliver(ctx, 'A', e, { fenced: true });
  assert.equal(await claimF(ctx, 'A', x.id, 'INTENT_PROVIDER', 1), true);
  assert.equal((await acquire(ctx, 'B', e, true)).attempt_count, 2);
  assert.equal(await reclaimF(ctx, 'B', x.id, 'INTENT_PROVIDER', 2), 'RECLAIMED');
  for (const [inst, attempt] of [['A', 3], ['B', 4]]) {
    assert.equal((await acquire(ctx, inst, e, true)).attempt_count, attempt);
    assert.equal(await reclaimF(ctx, inst, x.id, 'INTENT_PROVIDER', attempt), 'RECOVERY_EXHAUSTED');
    assert.equal(await autoF(ctx, inst, x.id, 'INTENT_PROVIDER', attempt), 'REDRIVEN', `S10d re-driven at attempt ${attempt}`);
    assert.equal(await reclaimF(ctx, inst, x.id, 'INTENT_PROVIDER', attempt), 'RECLAIMED');
  }
  assert.equal((await acquire(ctx, 'A', e, true)).attempt_count, 5);
  assert.equal(await reclaimF(ctx, 'A', x.id, 'INTENT_PROVIDER', 5), 'RECOVERY_EXHAUSTED');
  assert.equal(await autoF(ctx, 'A', x.id, 'INTENT_PROVIDER', 5), 'DELIVERY_CEILING', 'S10d nothing is recovered at the ceiling');
  assert.equal(await finishF(ctx, 'A', x.id, 5, 'QUARANTINED', 'INDETERMINATE_EFFECT', 'EFFECT_RECOVERY'), true);
  const audit = await automaticOf(ctx, x.id);
  assert.deepEqual(audit, [['INTENT_PROVIDER', 2, 1, 3], ['INTENT_PROVIDER', 3, 2, 4]], 'S10d two AUTOMATIC re-drives in the execution\'s life');
  const next = await exchange(ctx, P, s, 'يمكن الشهر الجاي.', 'تمام.');
  assert.deepEqual(await readiness(ctx, 'B', next), { frontier: 'ESTABLISHED', pending: null }, 'S10d the ended execution does not block the next turn');
  const { execution: xn } = await deliver(ctx, 'B', next, { fenced: true });
  assert.equal(await finishF(ctx, 'B', xn.id, 1), true);
  return { audit, claims: await claimsOf(ctx, x.id) };
}

// ------------------------------------------------------------------------------------------------------------------ negative controls
/**
 * One negative control: on a dedicated connection, inside ONE transaction, replace `fn` by a weakened copy of its LIVE
 * definition, run the scenario on the weakened context and require it to FAIL at `pattern`; then roll back.
 */
async function negativeControl(fn, weaken, scenario, pattern) {
  const c = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await c.connect();
  try {
    await c.query("SET lock_timeout = '20s'");
    await c.query('BEGIN');
    const [{ def }] = (await c.query('SELECT pg_get_functiondef($1::regprocedure) AS def', [fn])).rows;
    const weakened = weaken(def);
    assert.notEqual(weakened, def, 'the weakening matched nothing, so nothing was proven');
    await c.query(weakened);
    let error = null;
    try { await scenario(weakenedContext(c)); } catch (caught) { error = caught; }
    assert.ok(error, 'the scenario PASSED against the weakened function: it proves nothing');
    assert.match(String(error.message), pattern, `the scenario failed at the named property (${error.message})`);
    return firstLine(error.message);
  } finally {
    await c.query('ROLLBACK').catch(() => undefined);
    await c.end().catch(() => undefined);
  }
}
const firstLine = (text) => String(text).split('\n')[0];
const READINESS_FN = 'public.server_post_response_readiness_v1(uuid,uuid,uuid)';
const RECORD_FN = 'public.background_record_memory_v1(uuid,uuid,text,text,double precision,double precision,timestamp with time zone)';
const SETTLE_FN = 'public.server_settle_call_analysis_item_v1(uuid,uuid,integer,text,uuid,text,text)';
const HOUSEKEEP_FN = 'public.background_reevaluate_withdrawn_hypothesis_evidence_v2(uuid,uuid,integer)';
const FENCE_FN = 'public.post_response_owner_fence_v1(uuid,integer,text)';
const RECLAIM_FN = 'public.reclaim_post_response_intelligence_effect_v1(uuid,text,integer)';
const RECOVER_FN = 'public.recover_post_response_memory_write_v1(uuid,integer)';
const AUTO_FN = 'public.redrive_post_response_recovery_automatically_v1(uuid,text,integer)';
const replaceOnce = (from, to) => (def) => {
  assert.equal(def.split(from).length - 1, 1, `the weakening applies exactly once: ${from.slice(0, 80)}`);
  return def.replace(from, () => to);
};

// ------------------------------------------------------------------------------------------------------------------ main
async function erasePersons() {
  for (const user of persons.splice(0)) {
    await owner.query('BEGIN');
    try {
      const [del] = (await owner.query(`INSERT INTO personal_data_private.account_deletions (user_id, command_id, status, requested_at, final_at)
          VALUES ($1, gen_random_uuid(), 'SCHEDULED', clock_timestamp() - interval '8 days', clock_timestamp() - interval '1 day') RETURNING id`, [user])).rows;
      await owner.query('SET LOCAL ROLE service_role');
      const [r] = (await owner.query('SELECT public.server_erase_account_v1($1) AS outcome', [del.id])).rows;
      assert.equal(r.outcome, 'ERASED');
      await owner.query('COMMIT');
    } catch (error) {
      await owner.query('ROLLBACK');
      throw error;
    }
  }
}

runVerifier(LABEL, async (setStage) => {
  await owner.connect();
  await instanceA.connect();
  await instanceB.connect();
  FORGET_BINDS = (await instanceA.query("SELECT to_regprocedure('cognition_private.bind_person_deletion_v1()') IS NOT NULL AS b")).rows[0].b;
  for (const c of [owner, instanceA, instanceB]) {
    await c.query("SET lock_timeout = '20s'");
    await c.query("SET statement_timeout = '600s'");
  }
  const report = createScenarioReport(LABEL, { restore: async () => { await owner.query('RESET ROLE').catch(() => undefined); } });
  setStage('scenarios');
  const ctx = committedContext();
  // A local iteration aid only (CI sets nothing, so every section runs): CTKL_AEA_ONLY=S2,N4 runs just those sections.
  const only = process.env.CTKL_AEA_ONLY ? new Set(process.env.CTKL_AEA_ONLY.split(',')) : null;
  const section = (name, body) => (!only || only.has(name.split(' ')[0]) ? report.section(name, body) : undefined);
  await section('S1 intention then negation', async () => { evidence.S1 = await scenarioS1(ctx); });
  await section('S1c the permanent two-order control: the same outcome with and without backlog', async () => { evidence.S1c = await scenarioS1c(ctx); });
  await section('S2 a later turn develops an earlier Reading', async () => { evidence.S2 = await scenarioS2(ctx); });
  await section('S3 multiple turns update related knowledge (across two Sessions)', async () => { evidence.S3 = await scenarioS3(ctx); });
  await section('S4 topic change mid-analysis', async () => { evidence.S4 = await scenarioS4(ctx); });
  await section('S5 a correction arrives before an earlier computation finishes', async () => { evidence.S5 = await scenarioS5(ctx); });
  await section('S6a a stalled post-response worker resumes after losing ownership', async () => { evidence.S6a = await scenarioS6PostResponse(ctx); });
  await section('S6b a stalled call-analysis worker resumes after losing ownership', async () => { evidence.S6b = await scenarioS6CallAnalysis(ctx); });
  await section('S7 multi-instance work for the same person (two connections)', async () => { evidence.S7 = await scenarioS7(ctx); });
  await section('S8 evidence withdrawn mid-computation', async () => { evidence.S8 = await scenarioS8(ctx); });
  await section('S9a C-16 a provider effect interrupted by a worker death, recovered once on another instance', async () => { evidence.S9a = await scenarioS9a(ctx); });
  await section('S9b C-16 a committed Memory write interrupted, then CORRECTED before the recovery', async () => { evidence.S9b = await scenarioS9b(ctx, { kind: 'CORRECT', outcome: 'CORRECTED', standingIs: 'CORRECTED', disposition: 'CORRECTED' }); });
  await section('S9b2 C-16 a committed Memory write interrupted, then FORGOTTEN before the recovery', async () => { evidence.S9b2 = await scenarioS9b(ctx, { kind: 'FORGET', outcome: 'FORGOTTEN', standingIs: 'WITHDRAWN', disposition: 'WITHDRAWN' }); });
  await section('S9c C-16 an uncommitted Memory write interrupted, then a later correction: the re-run writer honours it', async () => { evidence.S9c = await scenarioS9c(ctx); });
  await section('S9d C-16 a second interruption ends in a durable, observable terminal state', async () => { evidence.S9d = await scenarioS9d(ctx); });
  await section('S9e C-16 the bound is per interrupted effect (candidate, then persistence)', async () => { evidence.S9e = await scenarioS9e(ctx); });
  await section('S10a Task 6 OC a recovery interrupted again is re-driven automatically on the other instance and completes', async () => { evidence.S10a = await scenarioS10a(ctx); });
  await section('S10b Task 6 OC an uncommitted Memory write interrupted twice, then corrected: re-driven, the writer honours the correction', async () => { evidence.S10b = await scenarioS10b(ctx); });
  await section('S10c Task 6 OC a committed Memory write interrupted twice, then forgotten: never re-driven, not resurrected', async () => { evidence.S10c = await scenarioS10c(ctx); });
  await section('S10d Task 6 OC the bound: re-driven at 3 and 4, the ceiling ends it durably, the next turn ready', async () => { evidence.S10d = await scenarioS10d(ctx); });
  setStage('negative controls');
  await section('N1 NEGATIVE CONTROL: the readiness predecessor rule removed - S1\'s ordering fails', async () => {
    evidence.N1 = await negativeControl(READINESS_FN, replaceOnce('WHERE o.subject_user_id = p_user_id', 'WHERE false AND o.subject_user_id = p_user_id'),
      (w) => scenarioS1(w), /S1 the later turn waits for the earlier one/u);
  });
  await section('N2 NEGATIVE CONTROL: the Memory writer accepts a terminated execution - S6a\'s stale write succeeds', async () => {
    evidence.N2 = await negativeControl(RECORD_FN, replaceOnce("WHERE e.source_turn_id = p_source_turn_id AND e.state = 'RUNNING';", 'WHERE e.source_turn_id = p_source_turn_id;'),
      (w) => scenarioS6PostResponse(w), /expected a refusal \(42501 \/MEMORY_WRITE_EXECUTION_NOT_ASSOCIATED/u);
  });
  await section('N3 NEGATIVE CONTROL: the settlement ignores the claim token - S6b\'s stale worker resets the new owner\'s claim', async () => {
    evidence.N3 = await negativeControl(SETTLE_FN, replaceOnce("  IF v_item.claim_token IS DISTINCT FROM p_claim_token THEN\n    RETURN QUERY SELECT 'NOT_HOLDER'::text, v_item.queue_state, v_item.next_attempt_at; RETURN;\n  END IF;\n", ''),
      (w) => scenarioS6CallAnalysis(w), /S6b the stale worker is NOT_HOLDER/u);
  });
  await section('N4 NEGATIVE CONTROL: the withdrawn-evidence housekeeping removed - S8\'s withdrawn link stays', async () => {
    evidence.N4 = await negativeControl(HOUSEKEEP_FN, replaceOnce('RETURN public.reevaluate_withdrawn_hypothesis_evidence_core_v1(p_user_id, p_limit);', 'RETURN 0;'),
      (w) => scenarioS8(w), /S8 the housekeeping detaches the withdrawn link/u);
  });
  await section('N5 NEGATIVE CONTROL: the fence without its attempt comparison - the interrupted owner of S9a finishes', async () => {
    evidence.N5 = await negativeControl(FENCE_FN, replaceOnce(' OR v_attempt IS DISTINCT FROM p_attempt', ''),
      // An UNFENCED execution: on a fenced one the execution guard refuses the stale finish as well (defence in depth),
      // which would hide what this control isolates - the fence check's own attempt comparison.
      (w) => scenarioS9a(w, { fenced: false }), /S9a the interrupted owner cannot finish/u);
  });
  await section('N6 NEGATIVE CONTROL: the re-claim without its bound - the second interruption of S9d is re-claimed again', async () => {
    evidence.N6 = await negativeControl(RECLAIM_FN, replaceOnce("  IF FOUND AND v_claim.recovered_from_attempt IS NOT NULL THEN RETURN 'RECOVERY_EXHAUSTED'; END IF;\n", ''),
      (w) => scenarioS9d(w), /S9d the second interruption exhausts the recovery/u);
  });
  await section('N7 NEGATIVE CONTROL: a blind MEMORY_WRITE replay - the corrected Memory of S9b is not completed from its standing', async () => {
    evidence.N7 = await negativeControl(RECOVER_FN, replaceOnce('  IF v_memory IS NULL THEN\n    IF v_found', '  v_memory := NULL;\n  IF v_memory IS NULL THEN\n    IF v_found'),
      (w) => scenarioS9b(w, { kind: 'CORRECT', outcome: 'CORRECTED', standingIs: 'CORRECTED', disposition: 'CORRECTED' }), /S9b the committed write is completed from its current standing/u);
  });
  await section('N8 NEGATIVE CONTROL: the automatic re-drive without its fence - S9d\'s ended execution is re-driven', async () => {
    evidence.N8 = await negativeControl(AUTO_FN, replaceOnce("IF NOT public.post_response_owner_fence_v1(p_execution_id, p_attempt, NULL) THEN RETURN 'FENCED'; END IF;", ''),
      (w) => scenarioS9d(w), /S9d an ended execution is never re-driven automatically/u);
  });
  await section('N9 NEGATIVE CONTROL: the automatic re-drive without its committed-Memory guard - S10c\'s committed write is re-driven', async () => {
    evidence.N9 = await negativeControl(AUTO_FN, replaceOnce('IF EXISTS (SELECT 1 FROM public.memory_subject_attributions a', 'IF false AND EXISTS (SELECT 1 FROM public.memory_subject_attributions a'),
      (w) => scenarioS10c(w), /S10c a committed write is never re-driven/u);
  });
  await section('N10 NEGATIVE CONTROL: the automatic re-drive without its delivery ceiling - S10d\'s attempt 5 is re-driven', async () => {
    evidence.N10 = await negativeControl(AUTO_FN, replaceOnce("IF p_attempt >= 5 THEN RETURN 'DELIVERY_CEILING'; END IF;", ''),
      (w) => scenarioS10d(w), /post_response_intelligence_recovery_redrives_automatic_check/u);
  });
  setStage('erasure');
  await report.section('Z erasure', erasePersons);
  report.print();
  console.log(`${LABEL} EVIDENCE ${JSON.stringify(evidence, (_, v) => (typeof v === 'bigint' ? v.toString() : v))}`);
  report.assertAllPassed();
}, async () => { await instanceA.end().catch(() => undefined); await instanceB.end().catch(() => undefined); await owner.end().catch(() => undefined); });
