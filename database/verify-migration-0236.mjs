// Real-PostgreSQL verifier for migration 0236 (INTEL-SEMANTIC-REVIEW-01, ARC 1 stage 1, WP1.0: the immediate-exclusion
// fences on the present architecture's knowledge paths). Synthetic data only: no provider is called and no text of any
// real conversation exists in this file.
//
//   C0  catalogue: the evidence stamps (default-deny, postgres-owned, no role privilege, registered, cascading from the
//       account, append-only); the 32 write-fence triggers (BEFORE INSERT, per row, enabled, each with its declared
//       lineage); the precheck service_role's only; no application role executes a cognition_private internal; the five
//       rewritten definitions carry the fence and keep 0213's capture order
//   T1  TRANSITION: with no consent act (GATE_NOT_INSTALLED) the exchange chain records its knowledge, no head and no stamp
//       is created, the precheck answers PROCEED
//   W1  the exchange chain (server_commit_finalized_exchange_v1), RACE command-first: a suppression of the conversation
//       commits after the exchange was said and before its analysis commits: the analysis records NO interpretation, the
//       units still commit with the explicit uncertain outcome; new analysis in the barred conversation is DISCARD_SUPPRESSED
//   W2  the exchange chain, RACE writer-first: the suppression waits for the analysis's committing transaction, then bars
//       the conversation: the reading of the conversation supplies nothing, a retry is discarded
//   W3  the thread understanding (server_record_thread_semantic_knowledge_v1), RACE command-first: DISCARDED, nothing
//       recorded; RACE writer-first: the suppression of the topic waits, then the relation and the topic are never supplied
//   W4  the post-response knowledge under its execution's owner token (Memory and Reading index terms, a generated
//       Reading), RACE command-first: refused; the person's own act (no token) is not analysis and is not fenced
//   W5  the meaning index (server_record_reading_embeddings_v1) and its work reader: a barred Reading is never offered and
//       its late vector is refused
//   P1  PAUSE, RACE command-first (a committed synthetic consent text): the analysis begun before the pause records
//       nothing; the turns of the paused period still commit as evidence (uncertain); knowledge stays usable while paused
//   P2  RESUME, no backfill: the turn said while paused, and the exchange begun before the pause, are never analysed after
//       the resume (fence and precheck); a turn said after the resume is analysed
//   P3  WITHDRAW, RACE writer-first: the withdrawal waits for the analysis's commit, then nothing is supplied by any fenced
//       read and nothing more is recorded
//   F1  the read fences at read time (A1-P7): get_my_reading_context_v5, get_my_thread_knowledge_v2,
//       server_read_thread_relations_v1 (thread_relations_known_v1) and the embedding work reader drop a barred Reading,
//       Memory link, topic or conversation from the commit of the command on
//   N1  NEGATIVE CONTROL: the write-fence trigger bypassed - the late analysis of W1 would be recorded
//   N2  NEGATIVE CONTROL: the evidence fence without its epoch check - the late result is let through
//   N3  NEGATIVE CONTROL: get_my_reading_context_v5 without the Reading bar - the barred Reading is supplied
//   E1  the account erasure removes every stamp with the account; the synthetic consent text is removed; nothing remains
import './before-one-path.mjs'; // 0304 (declared): a person as they stood before the one path began with the agreement
import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import process from 'node:process';
import pg from 'pg';
import { createScenarioReport } from './verifier-scenarios.mjs';
import { runVerifier } from './public-runtime-verifier-support.mjs';
import { grantableVoiceConsent } from './andeel-voice-0188-anchor.mjs';

const URL_ = process.env.DATABASE_URL;
const a = new pg.Client({ connectionString: URL_ });
const b = new pg.Client({ connectionString: URL_ });
const c = new pg.Client({ connectionString: URL_ }); // a second writer (D1)
const q = (sql, v = []) => a.query(sql, v);
const rows = async (sql, v = []) => (await a.query(sql, v)).rows;
const one = async (sql, v = []) => (await rows(sql, v))[0];
const committedUsers = [];
const TEXT_VERSION = 'COGNITIVE_ANALYSIS_V9000';
let textInstalled = false;
const sha256 = (text) => createHash('sha256').update(text, 'utf8').digest('hex');

const EXPECTED_TRIGGERS = {
  'public.conversation_unit_focus_semantics': ['CU:cu_id', 'LINEAGE_CU:target_cu_id', 'SESSION:session_id'],
  'public.conversation_emerging_focus_attention_events': ['CU:cu_id', 'EMERGING_FOCUS:emerging_focus_id', 'SESSION:session_id'],
  'public.conversation_thread_semantic_unit_results': ['CU:cu_id', 'THREAD:thread_id', 'THREAD:candidate_thread_ids', 'EMERGING_FOCUS:emerging_focus_id', 'SESSION:session_id'],
  'public.conversation_emerging_focuses': ['CU:started_cu_id', 'SESSION:session_id'],
  'public.conversation_reference_handles': ['CU:first_cu_id', 'SESSION:session_id'],
  'public.conversation_reference_resolutions': ['CU:cu_id', 'SESSION:session_id'],
  'public.conversation_reference_resolution_candidates': ['CU:cu_id', 'SESSION:session_id'],
  'public.conversation_claim_attributions': ['CU:cu_id', 'SESSION:session_id'],
  'public.conversation_threads': ['CU:established_cu_id', 'SESSION:established_session_id', 'EMERGING_FOCUS:grounding_emerging_focus_id'],
  'public.conversation_thread_homes': ['CU:established_cu_id', 'THREAD:thread_id'],
  'public.conversation_thread_focus_bindings': ['CU:bound_cu_id', 'THREAD:thread_id', 'EMERGING_FOCUS:emerging_focus_id', 'SESSION:session_id'],
  'public.conversation_thread_establishment_events': ['CU:cu_id', 'THREAD:thread_id', 'EMERGING_FOCUS:emerging_focus_id', 'SESSION:session_id'],
  'public.conversation_thread_establishment_evidence': ['LINEAGE_CU:cu_id', 'THREAD:thread_id', 'SESSION:session_id'],
  'public.conversation_thread_identity_evidence': ['LINEAGE_CU:cu_id', 'THREAD:thread_id', 'SESSION:session_id'],
  'public.conversation_thread_lifecycle_events': ['CU:cu_id', 'THREAD:thread_id', 'SESSION:session_id'],
  'public.conversation_live_focus_transitions': ['CU:cu_id', 'SESSION:session_id'],
  'public.hypotheses': ['CONTEXT', 'READING:competing_hypothesis_ids'],
  'public.hypothesis_updates': ['CONTEXT', 'READING:hypothesis_id'],
  'public.confidence_evaluations': ['CONTEXT', 'READING:target_id', 'READING:alternative_hypothesis_ids'],
  'public.information_gaps': ['CONTEXT', 'READING:related_hypothesis_ids'],
  'public.thread_reading_bindings': ['CONTEXT', 'READING:hypothesis_id', 'THREAD:thread_id', 'SESSION:session_id'],
  'public.hypothesis_reading_relationships': ['EXECUTION:execution_id', 'READING:hypothesis_id', 'READING:related_hypothesis_ids'],
  'public.hypothesis_subject_groundings': ['EXECUTION:execution_id', 'READING:hypothesis_id', 'SESSION:session_id', 'EMERGING_FOCUS:emerging_focus_id'],
  'public.reading_retrieval_keys': ['EXECUTION:execution_id', 'READING:hypothesis_id'],
  'public.reading_retrieval_terms': ['CONTEXT_ONLY', 'READING:hypothesis_id'],
  'public.memories': ['CONTEXT_ONLY', 'MEMORY:supersedes_memory_id'],
  'public.memory_subject_attributions': ['CONTEXT_ONLY', 'EXECUTION:execution_id', 'MEMORY:memory_id'],
  'public.memory_person_labels': ['EXECUTION:execution_id', 'MEMORY:memory_id'],
  'public.memory_compound_coverages': ['EXECUTION:execution_id', 'MEMORY:compound_memory_id', 'MEMORY:covering_memory_ids'],
  'public.memory_retrieval_terms': ['CONTEXT_ONLY', 'MEMORY:memory_id'],
  'public.reading_embeddings': ['READING:hypothesis_id'],
  'voice_private.call_attention_events': ['CALL:call_id', 'SESSION:session_id', 'THREAD:thread_ref'],
};
/** Knowledge tables a later migration fences with the same trigger, declared there and proven by its own verifier
 * (0238's two evidence tables; 0242's understanding-revision ledger, ISR-01 WP1.1; 0243's knowledge vectors, ISR-01 WP1.7). */
const LATER_FENCED = new Set(['cognition_private.evidence_items', 'cognition_private.evidence_references', 'cognition_private.understanding_revisions', 'cognition_private.knowledge_embeddings']);
const REWRITTEN = ['public.get_my_reading_context_v5(uuid,text[],real[],text,integer,integer)', 'public.get_my_thread_knowledge_v2(uuid,integer,integer,text)',
  'public.server_read_thread_relations_v1(uuid,uuid[],uuid,integer)', 'public.server_read_reading_embedding_work_v1(text,integer,integer)',
  'public.server_record_thread_semantic_knowledge_v1(uuid,uuid,text,jsonb,text,uuid,integer)',
  'public.read_him_brain_context_for_turn_v1(uuid,uuid,uuid)', 'public.background_read_him_brain_context_source_v1(uuid)',
  'public.get_user_current_personal_world_v1()', 'replay_private.read_my_replay_moment_analysis_v4(uuid,uuid,integer)',
  'voice_private.settle_call_attention_half_v1(uuid,integer,text)', 'public.server_cognition_read_filter_v1(uuid,text,uuid[])'];
/** The owner's own view never asks for usable knowledge (consent bars use, not the view); the reply / analysis readers do. */
const OWNER_VIEW = ['public.get_my_thread_knowledge_v2(uuid,integer,integer,text)', 'public.server_read_thread_relations_v1(uuid,uuid[],uuid,integer)',
  'public.get_user_current_personal_world_v1()', 'replay_private.read_my_replay_moment_analysis_v4(uuid,uuid,integer)'];

// ------------------------------------------------------------------------------------------------------ the session helpers
async function server(sql, v = [], c = a) {
  await c.query('SET ROLE service_role');
  try { return (await c.query(sql, v)).rows; } finally { await c.query('RESET ROLE').catch(() => undefined); }
}
async function asPerson(u, sql, v = []) {
  await q('SET ROLE authenticated');
  await q("SELECT set_config('request.jwt.claims', $1, false)", [JSON.stringify({ sub: u, role: 'authenticated' })]);
  try { return await rows(sql, v); } finally {
    await q('RESET ROLE').catch(() => undefined);
    await q("SELECT set_config('request.jwt.claims', '', false)").catch(() => undefined);
  }
}
/** The person's command, committed on the other connection (the person's own act racing the worker on `a`). */
const command = (fn, u, extra = []) => b.query(`SELECT * FROM public.${fn}($1, $2${extra.map((_, i) => `, $${i + 3}`).join('')})`, [u, randomUUID(), ...extra]);
const suppress = async (u, kind, ids) => (await command('server_suppress_cognitive_subjects_v1', u, [kind, ids])).rows[0].outcome;
const pause = async (u) => (await command('server_pause_cognitive_analysis_v1', u)).rows[0].outcome;
const resume = async (u) => (await command('server_resume_cognitive_analysis_v1', u)).rows[0].outcome;
const evidence = async (u, ids) => (await server('SELECT public.server_cognition_evidence_v1($1, $2) AS o', [u, ids]))[0].o;

/** A statement that must be refused by the write fence, with the fence's outcome; nothing it began is kept. */
async function discarded(work, outcome) {
  await q('SAVEPOINT fence');
  let error = null;
  try { await work(); } catch (e) { error = e; }
  await q('ROLLBACK TO SAVEPOINT fence');
  await q('RELEASE SAVEPOINT fence');
  assert.ok(error, `the write fence refused (${outcome})`);
  assert.equal(error.code, 'PT409', error.message);
  assert.match(error.message, /COGNITION_KNOWLEDGE_DISCARDED/u);
  assert.equal(error.detail, outcome, 'the refusal states the fence outcome');
}
/** The same, outside any transaction (the statement is its own transaction). */
async function discardedNow(work, outcome) {
  await q('BEGIN');
  try { await discarded(work, outcome); } finally { await q('ROLLBACK'); }
}
async function waitsOnLock(client) {
  const pid = (await client.query('SELECT pg_backend_pid() p')).rows[0].p;
  return async () => {
    for (let i = 0; i < 80; i += 1) {
      await new Promise((r) => setTimeout(r, 100));
      if ((await one('SELECT wait_event_type = \'Lock\' w FROM pg_stat_activity WHERE pid = $1', [pid]))?.w === true) return true;
    }
    return false;
  };
}

// ------------------------------------------------------------------------------------------------------------ the fixtures
async function person() {
  const id = randomUUID();
  await q('INSERT INTO auth.users(id) VALUES ($1)', [id]);
  committedUsers.push(id);
  return id;
}
async function newSession(u) {
  const id = randomUUID();
  await q("INSERT INTO public.conversation_sessions (id, user_id, status, channel) VALUES ($1, $2, 'ACTIVE', 'TEXT')", [id, u]);
  return id;
}
const ROUTE = ['FAST', 'RUNTIME_ROUTING_V2_FAST_DEFAULT'];
/** A completed written exchange through the text path's own commands (as verify-migration-0226.mjs). */
async function exchange(u, s) {
  await q("UPDATE public.conversation_turns SET created_at = created_at - interval '2 days' WHERE user_id = $1", [u]);
  const userTurn = randomUUID();
  const assistantTurn = randomUUID();
  await asPerson(u, 'SELECT * FROM create_user_conversation_turn($1, $2, $3, $4)', [userTurn, s, 'fixture: a written message', null]);
  await server('SELECT * FROM claim_conversation_turn($1, $2, $3, $4, $5)', [s, u, userTurn, ...ROUTE]);
  await server('SELECT * FROM finalize_conversation_turn_v2($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)',
    [s, u, userTurn, assistantTurn, 'fixture: a reply', 'ALLOW', randomUUID(), null, null, null]);
  await q('UPDATE public.conversation_turns SET created_at = clock_timestamp() WHERE id = ANY($1::uuid[])', [[userTurn, assistantTurn]]);
  return { u, s, userTurn, assistantTurn, content: 'fixture: a written message', reply: 'fixture: a reply' };
}
const PROVENANCE = ['cu-anchor-mapper-v1', 'stage-1.2-cu-commitment-v1', 'OPENAI', 'gpt-5-mini', 'cu-segmentation-anchored-v1'];
const FOCUS_PROVENANCE = ['conversational-focus-evaluator-v1', 'stage-1.2-1.3-reference-attention-v1', 'OPENAI', 'gpt-5-mini', 'focus-resolution-anchored-v2', 1];
const THREAD_PROVENANCE = ['thread-establishment-evaluator-v1', 'stage-1.3-thread-establishment-v1', 'OPENAI', 'gpt-5-mini', 'thread-establishment-evidence-path-v1', 1];
const CONTINUITY_PROVENANCE = ['thread-continuity-evaluator-v1', 'stage-1.3-thread-lifecycle-v1', 'OPENAI', 'gpt-5-mini', 'thread-continuity-identity-v1', 1, 'thread-lifecycle-reducer-v1'];
const EXCHANGE_SQL = (() => {
  const jsonb = new Set([6, 7, 8, 9, 10, 13, 14, 15, 16, 17]);
  return `SELECT * FROM public.server_commit_finalized_exchange_v1(${Array.from({ length: 44 }, (_, i) => (jsonb.has(i + 1) ? `$${i + 1}::jsonb` : `$${i + 1}`)).join(',')})`;
})();
/** One unit per turn: an interpretation (INFORM_REPORT), or the provider-free completion's explicit uncertain outcome. */
function payload(content, unitId, uncertain) {
  return {
    units: [{ unit_id: unitId, span_start: 0, span_end: Array.from(content).length }],
    bundles: [{ unit_id: unitId, functions: [uncertain ? 'FUNCTION_UNRESOLVED' : 'INFORM_REPORT'], sequence_position: 'UNMARKED', target_cu_id: null, references: [],
      claim_attributions: [], attention: { kind: 'NO_INDEPENDENT_FOCUS', reason: uncertain ? 'UNRESOLVED_ATTENTION' : 'INCIDENTAL_OR_SUBORDINATE',
        emerging_focus_id: null, creates_focus: false, grounding_reference_index: null } }],
    threads: [{ unit_id: unitId, decision: 'NO_ESTABLISHMENT', no_establishment_reason: 'NO_INDEPENDENT_FOCUS', emerging_focus_id: null, path: null,
      thread_id: null, home_anchor_id: null, thread_established_event_id: null, evidence: [], explicit_selection_grounding: null, origin_state: 'NONE', origin_thread_ids: [] }],
    lifecycles: [{ unit_id: unitId, outcome: 'NO_THREAD_ACTION', emerging_focus_id: null, thread_id: null, binding_kind: null, focus_binding_id: null,
      identity_evidence: [], prior_identity_evidence: [], candidate_thread_ids: [], lifecycle_transitions: [] }],
    live: [{ unit_id: unitId, effective_kind: 'NONE', effective_ref: null, transition: false, reason_code: null, transition_event_id: null }],
  };
}
/** The written path's commit of one exchange (no order: the session has no queued item), on `c`. */
async function commitExchange(e, { uncertain = false, c = a } = {}) {
  const u = payload(e.content, randomUUID(), uncertain);
  const r = payload(e.reply, randomUUID(), uncertain);
  const [clock] = (await c.query('SELECT (SELECT nullif(current_sp, 0) FROM public.session_semantic_clocks WHERE session_id = $1) AS sp', [e.s])).rows;
  const [world] = (await c.query('SELECT COALESCE((SELECT current_version FROM public.conversation_world_thread_identity_clocks WHERE user_id = $1), 0)::text AS v', [e.u])).rows;
  return (await server(EXCHANGE_SQL, [null, e.s, e.u, e.userTurn, randomUUID(), JSON.stringify(u.units), JSON.stringify(u.bundles), JSON.stringify(u.threads),
    JSON.stringify(u.lifecycles), JSON.stringify(u.live), e.assistantTurn, randomUUID(), JSON.stringify(r.units), JSON.stringify(r.bundles),
    JSON.stringify(r.threads), JSON.stringify(r.lifecycles), JSON.stringify(r.live), ...PROVENANCE, ...FOCUS_PROVENANCE, ...THREAD_PROVENANCE,
    ...CONTINUITY_PROVENANCE, 'live-focus-reducer-v1', clock.sp, world.v], c))[0];
}
/** What the exchange left: its units (evidence) and its interpretations (focus functions other than the uncertain one). */
async function leftBy(e) {
  return one(`SELECT (SELECT count(*)::int FROM public.conversation_units u WHERE u.source_turn_id IN ($1, $2)) AS units,
                     (SELECT count(*)::int FROM public.conversation_unit_focus_semantics f JOIN public.conversation_units u ON u.id = f.cu_id
                       WHERE u.source_turn_id IN ($1, $2) AND f.functions <> ARRAY['FUNCTION_UNRESOLVED']::text[]) AS interpretations,
                     (SELECT count(*)::int FROM public.conversation_unit_focus_semantics f JOIN public.conversation_units u ON u.id = f.cu_id
                       WHERE u.source_turn_id IN ($1, $2) AND f.functions = ARRAY['FUNCTION_UNRESOLVED']::text[]) AS uncertain`, [e.userTurn, e.assistantTurn]);
}
/** Units of the session written as the owner (the 0210 fixture): one turn per entry, numbered on from the session's clock. */
async function units(u, s, roles) {
  let sp = Number((await one('SELECT coalesce((SELECT current_sp FROM public.session_semantic_clocks WHERE session_id = $1), 0) AS sp', [s])).sp);
  const out = [];
  for (const role of roles) {
    const [turn, batch, unit] = [randomUUID(), randomUUID(), randomUUID()];
    sp += 1;
    await q("INSERT INTO public.conversation_turns (id, session_id, user_id, role, status, content) VALUES ($1, $2, $3, $4, 'COMPLETED', 'x')", [turn, s, u, role]);
    await q(`INSERT INTO public.conversation_unit_commit_batches (id, user_id, session_id, source_turn_id, canonical_fingerprint, source_content_sha256,
               unit_count, evaluator_version, policy_version, segmentation_provider, segmentation_model, segmentation_prompt_version)
             VALUES ($1, $2, $3, $4, sha256($5::bytea), sha256($5::bytea), 1, 'v1', 'v1', 'PROBE', 'probe', 'v1')`, [batch, u, s, turn, Buffer.from(`${s}:${turn}`)]);
    await q(`INSERT INTO public.conversation_units (id, user_id, session_id, source_turn_id, commit_batch_id, source_role, speaker_state, source_modality,
               ordinal_within_turn, source_span_start, source_span_end, committed_text, source_content_sha256, session_position)
             VALUES ($1, $2, $3, $4, $5, $6, 'RESOLVED', 'TEXT', 0, 0, 1, 'x', sha256(convert_to('x', 'UTF8')), $7)`, [unit, u, s, turn, batch, role, sp]);
    out.push({ id: unit, sp, turn });
  }
  await q('UPDATE public.session_semantic_clocks SET current_sp = $2 WHERE session_id = $1', [s, sp]);
  return out;
}
/** A topic established at `unit` with a Home (the 0210 fixture, written around the triggers, committed). */
async function topic(u, s, unit) {
  const [id, focus, handle] = [randomUUID(), randomUUID(), randomUUID()];
  await q('BEGIN');
  await q("SET LOCAL session_replication_role = 'replica'");
  await q(`INSERT INTO public.conversation_emerging_focuses (id, user_id, session_id, grounding_handle_id, started_cu_id, started_sp, started_event_sequence)
           VALUES ($1, $2, $3, $4, $5, $6, 1)`, [focus, u, s, handle, unit.id, unit.sp]);
  await q(`INSERT INTO public.conversation_threads (id, user_id, grounding_emerging_focus_id, established_session_id, established_cu_id, established_sp,
             established_event_sequence, establishment_path) VALUES ($1, $2, $3, $4, $5, $6, 2, 'TE-01')`, [id, u, focus, s, unit.id, unit.sp]);
  await q(`INSERT INTO public.conversation_thread_homes (thread_id, home_anchor_id, user_id, address_scheme, placement_x, placement_y, placement_attempt,
             placement_base_x, placement_base_y, world_fingerprint, origin_fingerprint, placement_engine_version, established_session_id, established_cu_id,
             established_sp, established_event_sequence)
           VALUES ($1, gen_random_uuid(), $2, 'QANDEEL_OSDAP_V1', $6, 9, 0, $6, 9, decode(repeat('ab', 32), 'hex'), decode(repeat('cd', 32), 'hex'),
                   'canonical-home-placement-engine-v1', $3, $4, $5, 2)`, [id, u, s, unit.id, unit.sp, unit.sp]);
  await q('COMMIT');
  return id;
}
const understand = async (u, thread, name, relations, at, c = a) =>
  (await server('SELECT public.server_record_thread_semantic_knowledge_v1($1, $2, $3, $4::jsonb, $5, $6, $7) AS o',
    [u, thread, name, JSON.stringify(relations), 'probe-understanding-v1', at.s, at.sp], c))[0].o;
const relationsOf = async (u, threads) => server('SELECT thread_id, related_thread_id, relation FROM public.server_read_thread_relations_v1($1, $2, NULL, NULL)', [u, threads]);
/** A Reading of the person (written as the owner; `origin` USER_PROPOSED is the person's own, never analysis). */
async function reading(u, s, statement, origin = 'USER_PROPOSED') {
  const id = randomUUID();
  await q(`INSERT INTO public.hypotheses (id, user_id, statement, type, domain, scope, origin, status) VALUES ($1, $2, $3, 'BEHAVIORAL', 'GENERAL', $4, $5, 'CANDIDATE')`,
    [id, u, statement, `CONVERSATION_SESSION:${s}`, origin]);
  return id;
}
async function bind(u, s, thread, hypothesis, sp) {
  await q('BEGIN');
  await q("SET LOCAL session_replication_role = 'replica'");
  await q(`INSERT INTO public.thread_reading_bindings (binding_id, user_id, session_id, thread_id, hypothesis_id, bound_sp, bound_event_sequence, world_version)
           VALUES (gen_random_uuid(), $1, $2, $3, $4, $5, 1, 1)`, [u, s, thread, hypothesis, sp]);
  await q('COMMIT');
}
const contextOf = async (u, s) => (await asPerson(u, 'SELECT id FROM public.get_my_reading_context_v5($1, NULL, NULL, NULL, NULL, 16)', [s])).map((r) => r.id).sort();
async function topicKnowledge(u, thread) {
  await q('BEGIN');
  try {
    const [r] = await asPerson(u, 'SELECT readings FROM public.get_my_thread_knowledge_v2($1, 16, 0, NULL)', [thread]);
    await q('COMMIT');
    return (r.readings ?? []).map((x) => x.id).sort();
  } catch (e) {
    await q('ROLLBACK');
    if (e.code === '42501') return 'FORBIDDEN';
    throw e;
  }
}
/** A RUNNING post-response execution of the exchange's source turn (the owner token names it in its writers' transactions). */
async function execution(e) {
  const id = randomUUID();
  await q(`INSERT INTO public.post_response_intelligence_executions (id, event_id, user_id, session_id, source_turn_id, event_version, state, current_stage)
           VALUES ($1, gen_random_uuid(), $2, $3, $4, '1.0', 'RUNNING', 'RECEIVED')`, [id, e.u, e.s, e.userTurn]);
  return id;
}
const owned = (executionId) => q("SELECT set_config('qandeel.post_response_owner', $1, true)", [`${executionId}:1`]);
async function memory(u) {
  const id = randomUUID();
  await q(`INSERT INTO public.memories (id, user_id, scope, type, content, source, confidence, importance, status)
           VALUES ($1, $2, 'USER', 'PERSONAL_FACT', 'synthetic fixture memory', 'USER_STATED', 0.9, 0.5, 'ACTIVE')`, [id, u]);
  return id;
}
const MODEL = 'text-embedding-3-small';
const DIMS = 768; // the one configuration valid both before 0216 (512 | 768 | 1536) and on pgvector (768)
const VECTOR = Array.from({ length: DIMS }, () => 1 / Math.sqrt(DIMS));
const work = async () => server('SELECT hypothesis_id, content_sha256 FROM public.server_read_reading_embedding_work_v1($1, $2, 64)', [MODEL, DIMS]);
const embed = (u, entries) => server('SELECT public.server_record_reading_embeddings_v1($1, $2, $3, $4::jsonb) AS n', [u, MODEL, DIMS, JSON.stringify(entries)]);
async function newest(ids) {
  await q('BEGIN');
  await q("SET LOCAL session_replication_role = 'replica'");
  await q("UPDATE public.hypotheses SET created_at = clock_timestamp() + interval '1 day' WHERE id = ANY($1)", [ids]);
  await q('COMMIT');
}

// ------------------------------------------------------------------------- the live call (verify-migration-0222.mjs's path)
const LIVE = 'PERSONAL_LIVE_CALL';
let liveGateOpened = false;
async function openLiveGate() {
  if (liveGateOpened) return;
  await q("SELECT * FROM voice_private.set_voice_launch_capability_v1($1, 'ENABLED', 'SATISFIED', 'verify-0236', 'real-PostgreSQL proof')", [LIVE]);
  liveGateOpened = true;
}
async function closeLiveGate() {
  if (!liveGateOpened) return;
  await q("SELECT * FROM voice_private.set_voice_launch_capability_v1($1, 'DISABLED', 'UNSATISFIED', 'verify-0236', 'closed again after the proof')", [LIVE]);
  liveGateOpened = false;
}
const srv1 = async (sql, v = []) => (await server(sql, v))[0];
/** An ACTIVE call of a new person, through the call's own commands. */
async function activeCall() {
  const u = await person();
  const s = await newSession(u);
  await openLiveGate();
  assert.equal((await srv1('SELECT * FROM public.server_grant_voice_recording_consent_v1($1, $2, $3)', [u, randomUUID(), await grantableVoiceConsent(srv1)])).outcome, 'GRANTED');
  const call = randomUUID();
  assert.equal((await srv1('SELECT * FROM public.server_begin_call_v1($1, $2, $3, $4)', [u, s, call, randomUUID()])).outcome, 'BEGUN');
  const on = await srv1('SELECT * FROM public.server_activate_call_v1($1, $2, 1)', [u, call]);
  assert.equal(on.outcome, 'ACTIVE');
  return { u, s, call, recording: on.recording_id, epoch: 1, next: { USER: 0, QANDEEL: 0 }, end: { USER: 0, QANDEEL: 0 } };
}
async function audio(x, track, endMs) {
  const r = await srv1('SELECT * FROM public.server_add_call_segment_v2($1, $2, $3, $4, $5, $6, $7, 4096, 20)',
    [x.u, x.recording, x.epoch, track, x.next[track], x.end[track], endMs]);
  assert.equal(r.outcome, 'ADDED');
  x.next[track] += 1;
  x.end[track] = endMs;
}
async function spokenTurn(x, content = 'fixture: spoken words') {
  await audio(x, 'USER', x.end.USER + 1000);
  const r = await srv1('SELECT * FROM public.server_commit_live_call_turn_v1($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)',
    [x.u, x.call, x.epoch, randomUUID(), randomUUID(), 'SPEECH', content, 'HIGH', x.end.USER - 1000, x.end.USER, [], randomUUID(), randomUUID()]);
  assert.equal(r.outcome, 'COMMITTED');
  assert.equal((await srv1('SELECT * FROM public.server_store_call_turn_safety_v1($1, $2, $3, $4)', [x.u, x.call, r.call_turn_index, 'ALLOW'])).outcome, 'STORED');
  return { idx: r.call_turn_index, turn: r.turn_id, content, from: x.end.USER - 1000, to: x.end.USER };
}
async function playedReply(x, idx, text = 'fixture: a reply') {
  assert.equal((await srv1('SELECT * FROM public.server_register_call_reply_segment_v1($1, $2, $3, $4, $5, $6, $7, $8, $9)',
    [x.u, x.call, x.epoch, idx, 0, text, 0, 400, []])).outcome, 'REGISTERED');
  assert.equal((await srv1('SELECT * FROM public.server_finish_call_reply_generation_v1($1, $2, $3, $4, $5, $6)', [x.u, x.call, x.epoch, idx, 'COMPLETE', 400])).outcome, 'FINISHED');
  const start = x.end.QANDEEL;
  assert.equal((await srv1('SELECT * FROM public.server_confirm_call_playout_v1($1, $2, $3, $4, $5, $6)', [x.u, x.call, x.epoch, idx, 400, start])).outcome, 'ADVANCED');
  await audio(x, 'QANDEEL', start + 400);
  const closed = await srv1('SELECT * FROM public.server_close_live_call_exchange_v1($1, $2, $3, $4, $5, $6, $7)', [x.u, x.call, x.epoch, idx, 'PLAYED_OUT', randomUUID(), randomUUID()]);
  assert.equal(closed.outcome, 'CLOSED');
  return { turn: closed.assistant_turn_id, content: text };
}
const HALF_SQL = (() => {
  const jsonb = new Set([9, 10, 11, 12, 13]);
  return `SELECT * FROM public.server_commit_call_analysis_half_v1(${Array.from({ length: 40 }, (_, i) => (jsonb.has(i + 1) ? `$${i + 1}::jsonb` : `$${i + 1}`)).join(',')})`;
})();
/** The worker's claim of the session's head item (one worker token per call: the session lease stays with it); asserts the half. */
async function claimHead(x, idx, half) {
  x.worker ??= randomUUID();
  const token = x.worker;
  const r = await srv1('SELECT * FROM public.server_claim_call_analysis_item_v1($1, $2)', [x.s, token]);
  assert.deepEqual([r.outcome, r.call_turn_index, r.half], ['CLAIMED', idx, half], JSON.stringify(r));
  return token;
}
/** The half commit through the real entry point (the claim fence, then 0222's coordinator), on connection `on`. */
async function commitHalf(x, token, idx, half, turn, content, { uncertain = false, on = a } = {}) {
  const p = payload(content, randomUUID(), uncertain);
  const [clock] = (await on.query('SELECT (SELECT nullif(current_sp, 0) FROM public.session_semantic_clocks WHERE session_id = $1) AS sp', [x.s])).rows;
  const [world] = (await on.query('SELECT COALESCE((SELECT current_version FROM public.conversation_world_thread_identity_clocks WHERE user_id = $1), 0)::text AS v', [x.u])).rows;
  return (await server(HALF_SQL, [token, x.s, x.u, x.call, idx, half, turn, randomUUID(), JSON.stringify(p.units), JSON.stringify(p.bundles),
    JSON.stringify(p.threads), JSON.stringify(p.lifecycles), JSON.stringify(p.live), ...PROVENANCE, ...FOCUS_PROVENANCE, ...THREAD_PROVENANCE,
    ...CONTINUITY_PROVENANCE, 'live-focus-reducer-v1', clock.sp, world.v], on))[0];
}
const endCall = async (x) => assert.equal((await srv1('SELECT * FROM public.server_end_call_v1($1, $2, $3, $4)', [x.u, x.call, x.epoch, 'USER_ENDED'])).outcome, 'ENDED');
/** A unit on an existing turn (the owner's fixture write, as units()), numbered on from the session's clock. */
async function unitOn(u, s, turn) {
  const sp = Number((await one('SELECT coalesce((SELECT current_sp FROM public.session_semantic_clocks WHERE session_id = $1), 0) AS sp', [s])).sp) + 1;
  const [batch, unit] = [randomUUID(), randomUUID()];
  await q(`INSERT INTO public.conversation_unit_commit_batches (id, user_id, session_id, source_turn_id, canonical_fingerprint, source_content_sha256,
             unit_count, evaluator_version, policy_version, segmentation_provider, segmentation_model, segmentation_prompt_version)
           VALUES ($1, $2, $3, $4, sha256($5::bytea), sha256($5::bytea), 1, 'v1', 'v1', 'PROBE', 'probe', 'v1')`, [batch, u, s, turn, Buffer.from(`${s}:${turn}`)]);
  await q(`INSERT INTO public.conversation_units (id, user_id, session_id, source_turn_id, commit_batch_id, source_role, speaker_state, source_modality,
             ordinal_within_turn, source_span_start, source_span_end, committed_text, source_content_sha256, session_position)
           VALUES ($1, $2, $3, $4, $5, 'USER', 'RESOLVED', 'LIVE_CALL_SPEECH', 0, 0, 1, 'x', sha256(convert_to('x', 'UTF8')), $6)`, [unit, u, s, turn, batch, sp]);
  await q(`INSERT INTO public.session_semantic_clocks (session_id, user_id, current_sp) VALUES ($1, $2, $3)
           ON CONFLICT (session_id) DO UPDATE SET current_sp = excluded.current_sp`, [s, u, sp]);
  return { id: unit, sp };
}
/** A turn's units and interpretations (as leftBy, for one turn). */
const halfLeft = async (turn) => leftBy({ userTurn: turn, assistantTurn: turn });
/** One provisional-attention evaluation through its writer (0204), on connection `on`. */
const attend = (x, from, to, events, on = a) => server(`SELECT outcome FROM public.server_record_call_attention_evaluation_v1($1, $2, 1, 'USER', $3, $4, $5, $6, $7, 300, 1200, 900, 60, $8::jsonb)`,
  [x.u, x.call, from, to, events ? 'DEVELOPMENTS' : 'NONE', to + 50, to + 400, events ? JSON.stringify(events) : null], on).then((r) => r[0].outcome);
const setEvent = (key, anchor, evidence, threadRef = null) => ({ op: 'SET', subjectKey: key, label: `subject ${key}`, kind: 'TOPIC', confidence: 'HIGH', threadRef, anchorClockMs: anchor, evidenceClockMs: evidence });
const attentionLeft = async (call) => one(`SELECT (SELECT count(*)::int FROM voice_private.call_attention_evaluations WHERE call_id = $1) AS evaluations,
  (SELECT count(*)::int FROM voice_private.call_attention_events WHERE call_id = $1 AND op = 'SET') AS sets`, [call]);
const settleHalf = (x, idx, half) => server('SELECT outcome, confirmed, expired FROM public.server_settle_call_attention_v1($1, $2, $3, $4)', [x.u, x.call, idx, half])
  .then((r) => [r[0].outcome, r[0].confirmed, r[0].expired]);

// ------------------------------------------------------------------------------------------------------------- catalogue
async function catalogue(report) {
  await report.section('C0 catalogue: the stamps, the 32 fence triggers, the precheck and filters, the rewritten definitions, the lock order', async () => {
    const t = await one("SELECT c.relrowsecurity rls, pg_get_userbyid(c.relowner) owner FROM pg_class c WHERE c.oid = 'cognition_private.evidence_epochs'::regclass");
    assert.deepEqual(t, { rls: true, owner: 'postgres' });
    for (const role of ['anon', 'authenticated', 'service_role']) {
      assert.equal((await one("SELECT has_table_privilege($1, 'cognition_private.evidence_epochs', 'SELECT,INSERT,UPDATE,DELETE') p", [role])).p, false, role);
    }
    assert.equal((await one("SELECT coverage FROM account_erasure_private.coverage_registry WHERE relation = 'cognition_private.evidence_epochs'"))?.coverage, 'ACCOUNT_CASCADE');
    assert.equal((await one("SELECT confdeltype d FROM pg_constraint WHERE conrelid = 'cognition_private.evidence_epochs'::regclass AND contype = 'f' AND confrelid = 'public.users'::regclass"))?.d, 'c');
    const stamps = await rows(`SELECT tgrelid::regclass::text rel, (tgtype & 1) = 1 AS per_row, (tgtype & 2) = 0 AS after, (tgtype & 4) = 4 AS ins
                                 FROM pg_trigger WHERE NOT tgisinternal AND tgfoid = 'cognition_private.stamp_evidence_epoch_v1()'::regprocedure ORDER BY 1`);
    assert.deepEqual(stamps, [{ rel: 'conversation_turns', per_row: true, after: true, ins: true }, { rel: 'voice_private.calls', per_row: true, after: true, ins: true }]);
    const fences = (await rows(`SELECT n.nspname || '.' || c.relname AS rel, t.tgtype, t.tgenabled, encode(t.tgargs, 'escape') AS args
                                 FROM pg_trigger t JOIN pg_class c ON c.oid = t.tgrelid JOIN pg_namespace n ON n.oid = c.relnamespace
                                WHERE NOT t.tgisinternal AND t.tgfoid = 'cognition_private.knowledge_write_fence_v1()'::regprocedure`))
      // DECLARED (ISR-01 WP1.3, 0238): the same fence on 0238's own two knowledge tables, declared and proven by
      // verify-migration-0238.mjs; every other trigger of this function still has to be one of 0236's 32.
      .filter((f) => !LATER_FENCED.has(f.rel));
    assert.equal(fences.length, 32, 'every knowledge table is fenced');
    for (const f of fences) {
      assert.ok(EXPECTED_TRIGGERS[f.rel], `${f.rel} declared`);
      assert.equal(f.tgtype, 7, `${f.rel}: BEFORE INSERT FOR EACH ROW`);
      assert.equal(f.tgenabled, 'O', `${f.rel}: enabled`);
      assert.deepEqual(f.args.split('\\000').filter(Boolean), EXPECTED_TRIGGERS[f.rel], `${f.rel}: its declared lineage`);
    }
    const pre = await one(`SELECT p.prosecdef d, pg_get_userbyid(p.proowner) o, has_function_privilege('service_role', p.oid, 'EXECUTE') s,
      has_function_privilege('authenticated', p.oid, 'EXECUTE') au, has_function_privilege('anon', p.oid, 'EXECUTE') an FROM pg_proc p
      WHERE p.oid = 'public.server_cognition_evidence_v1(uuid,uuid[])'::regprocedure`);
    assert.deepEqual(pre, { d: true, o: 'postgres', s: true, au: false, an: false });
    const view = await one(`SELECT p.prosecdef d, pg_get_userbyid(p.proowner) o, has_function_privilege('service_role', p.oid, 'EXECUTE') s,
      has_function_privilege('authenticated', p.oid, 'EXECUTE') au, has_function_privilege('anon', p.oid, 'EXECUTE') an FROM pg_proc p
      WHERE p.oid = 'public.server_cognition_suppression_filter_v1(uuid,text,uuid[])'::regprocedure`);
    assert.deepEqual(view, { d: true, o: 'postgres', s: true, au: false, an: false }, 'the owner-view filter is service_role only');
    for (const fn of OWNER_VIEW) {
      const src = (await one('SELECT prosrc s FROM pg_proc WHERE oid = $1::regprocedure', [fn])).s;
      assert.ok(!src.includes('knowledge_usable'), `${fn}: the owner's own view is not hidden by consent`);
    }
    const lock = (await one("SELECT prosrc s FROM pg_proc WHERE oid = 'cognition_private.lock_person_v1(uuid,boolean)'::regprocedure")).s;
    assert.ok(lock.indexOf('pg_try_advisory_xact_lock') < lock.indexOf('pg_advisory_xact_lock(') && lock.indexOf('pg_advisory_xact_lock(') < lock.indexOf('FOR UPDATE'),
      'the command tries the advisory lock without queueing, then waits; the head row after the advisory lock');
    assert.deepEqual(await rows(`SELECT p.oid::regprocedure::text f FROM pg_proc p WHERE p.pronamespace = 'cognition_private'::regnamespace
      AND (has_function_privilege('service_role', p.oid, 'EXECUTE') OR has_function_privilege('authenticated', p.oid, 'EXECUTE')
           OR has_function_privilege('anon', p.oid, 'EXECUTE'))`), [], 'no application role executes a cognition_private internal');
    for (const fn of REWRITTEN) {
      const p = await one('SELECT prosrc s, prosecdef d, pg_get_userbyid(proowner) o FROM pg_proc WHERE oid = $1::regprocedure', [fn]);
      assert.ok(p.s.includes('ISR-01 (0236)') && p.d && p.o === 'postgres', `${fn} carries the fence`);
    }
    const writer = (await one("SELECT prosrc s FROM pg_proc WHERE oid = 'public.server_record_thread_semantic_knowledge_v1(uuid,uuid,text,jsonb,text,uuid,integer)'::regprocedure")).s;
    assert.equal((writer.match(/historical_capture_begin_v1/gu) ?? []).length, 1, '0213: one capture');
    assert.ok(writer.indexOf("RETURN 'ALREADY_RECORDED'") < writer.indexOf("RETURN 'DISCARDED'")
      && writer.indexOf("RETURN 'DISCARDED'") < writer.indexOf('historical_capture_begin_v1'), 'nothing to change answers first; the fence precedes the capture');
  });
}

// ---------------------------------------------------------------------------------------------------- the transition state
async function transition(report) {
  await report.section('T1 TRANSITION: no consent act - the chain records its knowledge; no head, no stamp; the precheck PROCEEDs', async () => {
    const u = await person();
    const e = await exchange(u, await newSession(u));
    assert.equal(await evidence(u, [e.userTurn, e.assistantTurn]), 'PROCEED');
    await commitExchange(e);
    assert.deepEqual(await leftBy(e), { units: 2, interpretations: 2, uncertain: 0 });
    assert.equal(Number((await one('SELECT count(*) n FROM cognition_private.consent_heads WHERE user_id = $1', [u])).n), 0, 'no head is created by a writer');
    assert.equal(Number((await one('SELECT count(*) n FROM cognition_private.evidence_epochs WHERE user_id = $1', [u])).n), 0, 'no stamp without a consent act');
  });
}

// ------------------------------------------------------------------------------------------------- the writers' races
async function writers(report) {
  await report.section('W1 RACE command-first, the exchange chain: the late analysis records no interpretation; the units still commit (uncertain)', async () => {
    const u = await person();
    const s = await newSession(u);
    const e = await exchange(u, s); // the work begins from this exchange (its stamp: epoch 1, permitted)
    assert.equal(await suppress(u, 'SESSION', [s]), 'SUPPRESSED'); // the person deletes the conversation; committed
    await discardedNow(() => commitExchange(e), 'DISCARD_CONSENT_CHANGED');
    assert.deepEqual(await leftBy(e), { units: 0, interpretations: 0, uncertain: 0 }, 'nothing of the late result');
    assert.equal(await evidence(u, [e.userTurn, e.assistantTurn]), 'DISCARD_CONSENT_CHANGED', 'the API precheck completes it provider-free');
    await commitExchange(e, { uncertain: true });
    assert.deepEqual(await leftBy(e), { units: 2, interpretations: 0, uncertain: 2 }, 'the evidence commits with the explicit uncertain outcome');
    const later = await exchange(u, s);
    assert.equal(await evidence(u, [later.userTurn, later.assistantTurn]), 'DISCARD_SUPPRESSED', 'new work in the barred conversation');
    await discardedNow(() => commitExchange(later), 'DISCARD_SUPPRESSED');
  });

  await report.section('W2 RACE writer-first, the exchange chain: the deletion waits for the committing analysis, then bars it', async () => {
    const u = await person();
    const s = await newSession(u);
    const e = await exchange(u, s);
    const r = await reading(u, s, 'synthetic reading of the conversation');
    assert.deepEqual(await contextOf(u, s), [r]);
    await q('BEGIN');
    await commitExchange(e); // PROCEED inside the committing transaction: the person's lock is held SHARED
    const waiting = await waitsOnLock(b);
    const deletion = suppress(u, 'SESSION', [s]);
    assert.ok(await waiting(), 'the deletion waits for the analysis\'s committing transaction');
    await q('COMMIT');
    assert.equal(await deletion, 'SUPPRESSED');
    assert.deepEqual(await leftBy(e), { units: 2, interpretations: 2, uncertain: 0 }, 'committed before the command: kept, then barred');
    assert.deepEqual(await contextOf(u, s), [], 'from the commit of the deletion, the barred conversation supplies nothing');
    const retry = await exchange(u, s);
    await discardedNow(() => commitExchange(retry), 'DISCARD_SUPPRESSED');
  });

  await report.section('W3 RACE both orders, the thread understanding: DISCARDED and nothing recorded; the waited deletion bars the topic', async () => {
    const u = await person();
    const s = await newSession(u);
    const [u1, u2] = await units(u, s, ['USER', 'USER']);
    const [t1, t2] = [await topic(u, s, u1), await topic(u, s, u2)];
    const at = { s, sp: u2.sp };
    // command first: a suppression (of something else) changes the epoch after the understood unit was said
    assert.equal(await suppress(u, 'MEMORY', [randomUUID()]), 'SUPPRESSED');
    assert.equal(await understand(u, t1, 'synthetic topic', [{ relatedThreadId: t2, relation: 'RELATED' }], at), 'DISCARDED');
    assert.equal(Number((await one('SELECT count(*) n FROM public.conversation_thread_semantic_names WHERE thread_id = $1', [t1])).n), 0, 'no name');
    assert.deepEqual(await relationsOf(u, [t1, t2]), [], 'no relation');
    // writer first, on a unit said after the command: recorded, then the topic's deletion waits and bars it
    const [u3] = await units(u, s, ['USER']);
    await q('BEGIN');
    assert.equal(await understand(u, t1, 'synthetic topic', [{ relatedThreadId: t2, relation: 'RELATED' }], { s, sp: u3.sp }), 'RECORDED');
    const waiting = await waitsOnLock(b);
    const deletion = suppress(u, 'THREAD', [t2]);
    assert.ok(await waiting(), 'the deletion waits for the understanding\'s commit');
    await q('COMMIT');
    assert.equal(await deletion, 'SUPPRESSED');
    assert.deepEqual(await relationsOf(u, [t1, t2]), [], 'the relation of the barred topic is never supplied again');
    assert.equal(await topicKnowledge(u, t2), 'FORBIDDEN', 'the barred topic answers as an unknown one');
    const [u4] = await units(u, s, ['USER']);
    assert.equal(await understand(u, t1, null, [{ relatedThreadId: t2, relation: 'PART_OF' }], { s, sp: u4.sp }), 'DISCARDED', 'new work on the barred topic');
  });

  await report.section('W4 RACE command-first, the post-response knowledge under its execution: refused; the person\'s own act is not fenced', async () => {
    const u = await person();
    const s = await newSession(u);
    const e = await exchange(u, s);
    const x = await execution(e);
    const m = await memory(u);
    const r = await reading(u, s, 'synthetic reading for the index');
    assert.equal(await suppress(u, 'MEMORY', [randomUUID()]), 'SUPPRESSED'); // any command changes the epoch
    await q('BEGIN');
    try {
      await owned(x);
      await discarded(() => q('INSERT INTO public.memory_retrieval_terms (memory_id, user_id, term) VALUES ($1, $2, $3)', [m, u, 'synthetic']), 'DISCARD_CONSENT_CHANGED');
      await discarded(() => q('INSERT INTO public.reading_retrieval_terms (hypothesis_id, user_id, term) VALUES ($1, $2, $3)', [r, u, 'synthetic']), 'DISCARD_CONSENT_CHANGED');
      await discarded(() => reading(u, s, 'a generated reading', 'SYSTEM_GENERATED'), 'DISCARD_CONSENT_CHANGED');
    } finally { await q('ROLLBACK'); }
    await q('INSERT INTO public.memory_retrieval_terms (memory_id, user_id, term) VALUES ($1, $2, $3)', [m, u, 'own-act']);
    assert.equal(Number((await one('SELECT count(*) n FROM public.memory_retrieval_terms WHERE memory_id = $1', [m])).n), 1, 'the person\'s own act');
    // an exchange said after the deletion proceeds; the barred Memory does not
    assert.equal(await suppress(u, 'MEMORY', [m]), 'SUPPRESSED');
    const fresher = await exchange(u, s);
    const z = await execution(fresher);
    await q('BEGIN');
    try {
      await owned(z);
      await q('INSERT INTO public.reading_retrieval_terms (hypothesis_id, user_id, term) VALUES ($1, $2, $3)', [r, u, 'synthetic']);
      await discarded(() => q('INSERT INTO public.memory_retrieval_terms (memory_id, user_id, term) VALUES ($1, $2, $3)', [m, u, 'again']), 'DISCARD_SUPPRESSED');
    } finally { await q('ROLLBACK'); }
  });

  await report.section('W5 the meaning index: a barred Reading is never offered to the work reader and its late vector is refused', async () => {
    const u = await person();
    const s = await newSession(u);
    const [keep, bar] = [await reading(u, s, 'synthetic kept reading'), await reading(u, s, 'synthetic barred reading')];
    await newest([keep, bar]);
    const before = await work();
    const shaOf = (id) => before.find((w) => w.hypothesis_id === id)?.content_sha256;
    assert.ok(shaOf(keep) && shaOf(bar), 'both are offered before the deletion');
    assert.equal(await suppress(u, 'READING', [bar]), 'SUPPRESSED');
    const after = (await work()).map((w) => w.hypothesis_id);
    assert.ok(after.includes(keep) && !after.includes(bar), 'the barred Reading is not offered from the commit of the deletion on');
    await discardedNow(() => embed(u, [{ hypothesisId: bar, contentSha256: shaOf(bar), embedding: VECTOR }]), 'DISCARD_SUPPRESSED');
    assert.equal(Number((await embed(u, [{ hypothesisId: keep, contentSha256: shaOf(keep), embedding: VECTOR }]))[0].n), 1, 'the kept one is indexed');
  });
}

// ------------------------------------------------------- the live call, the per-table races and the lock (real entry points)
async function liveAndTables(report) {
  await report.section('W6 RACE both orders, the call half through server_commit_call_analysis_half_v1: refused late, the units commit uncertain; the command waits', async () => {
    const x = await activeCall();
    const t1 = await spokenTurn(x);
    const r1 = await playedReply(x, t1.idx);
    assert.equal(await suppress(x.u, 'MEMORY', [randomUUID()]), 'SUPPRESSED'); // a deletion after the first exchange was said
    const t2 = await spokenTurn(x);
    const r2 = await playedReply(x, t2.idx);
    await endCall(x); // the worker analyses a call's halves once the call no longer holds the session
    // command-first: the first exchange's halves, analysed after the command, are refused; their evidence commits uncertain
    let token = await claimHead(x, t1.idx, 'USER');
    await q('BEGIN');
    try { await discarded(() => commitHalf(x, token, t1.idx, 'USER', t1.turn, t1.content), 'DISCARD_CONSENT_CHANGED'); } finally { await q('ROLLBACK'); }
    assert.deepEqual(await halfLeft(t1.turn), { units: 0, interpretations: 0, uncertain: 0 }, 'nothing of the late result');
    assert.equal((await commitHalf(x, token, t1.idx, 'USER', t1.turn, t1.content, { uncertain: true })).outcome, 'COMMITTED', 'the provider-free completion');
    assert.deepEqual(await halfLeft(t1.turn), { units: 1, interpretations: 0, uncertain: 1 }, 'the evidence commits with the explicit uncertain outcome');
    token = await claimHead(x, t1.idx, 'ASSISTANT');
    assert.equal((await commitHalf(x, token, t1.idx, 'ASSISTANT', r1.turn, r1.content, { uncertain: true })).outcome, 'COMMITTED');
    // writer-first: the second exchange (said after the command) commits first; the deletion of the conversation waits for it
    token = await claimHead(x, t2.idx, 'USER');
    await q('BEGIN');
    assert.equal((await commitHalf(x, token, t2.idx, 'USER', t2.turn, t2.content)).outcome, 'COMMITTED', 'permitted under the current epoch');
    const waiting = await waitsOnLock(b);
    const deletion = suppress(x.u, 'SESSION', [x.s]);
    assert.ok(await waiting(), 'the deletion waits for the half\'s committing transaction');
    await q('COMMIT');
    assert.equal(await deletion, 'SUPPRESSED');
    assert.deepEqual(await halfLeft(t2.turn), { units: 1, interpretations: 1, uncertain: 0 }, 'committed before the command: kept (and barred)');
    token = await claimHead(x, t2.idx, 'ASSISTANT');
    await q('BEGIN');
    // its reply was said before the deletion of the conversation: the epoch decides first (DISCARD_SUPPRESSED is W8's and F1's)
    try { await discarded(() => commitHalf(x, token, t2.idx, 'ASSISTANT', r2.turn, r2.content), 'DISCARD_CONSENT_CHANGED'); } finally { await q('ROLLBACK'); }
    assert.equal((await commitHalf(x, token, t2.idx, 'ASSISTANT', r2.turn, r2.content, { uncertain: true })).outcome, 'COMMITTED', 'the barred conversation\'s evidence still commits');
  });

  await report.section('W7 RACE both orders, the live attention through server_record_call_attention_evaluation_v1 and its settlement: refused late; the settlement expires what it would confirm', async () => {
    // writer-first, then command-first, on one call
    const x = await activeCall();
    const t1 = await spokenTurn(x);
    await q('BEGIN');
    assert.equal(await attend(x, 0, t1.to, [setEvent('first', t1.from, t1.to)]), 'RECORDED', 'permitted under the call\'s epoch');
    const waiting = await waitsOnLock(b);
    const deletion = suppress(x.u, 'MEMORY', [randomUUID()]);
    assert.ok(await waiting(), 'the command waits for the evaluation\'s committing transaction');
    await q('COMMIT');
    assert.equal(await deletion, 'SUPPRESSED');
    assert.deepEqual(await attentionLeft(x.call), { evaluations: 1, sets: 1 }, 'committed before the command: kept');
    const t2 = await spokenTurn(x);
    await q('BEGIN');
    try { await discarded(() => attend(x, t1.to, t2.to, [setEvent('late', t2.from, t2.to)]), 'DISCARD_CONSENT_CHANGED'); } finally { await q('ROLLBACK'); }
    assert.deepEqual(await attentionLeft(x.call), { evaluations: 1, sets: 1 }, 'the late evaluation records nothing (its coverage row neither)');
    await endCall(x);
    // the settlement (server_settle_call_attention_v1 -> settle_call_attention_half_v1, also the sweep's): it confirms a subject
    // the turn's own topic layer carries only while the fence proceeds; otherwise the subject expires and the half still settles
    const settled = async (barTopic) => {
      const y = await activeCall();
      const t = await spokenTurn(y);
      const unit = await unitOn(y.u, y.s, t.turn);
      const thread = await topic(y.u, y.s, unit);
      assert.equal(await attend(y, 0, t.to, [setEvent('topic', t.from, t.to, thread)]), 'RECORDED');
      if (barTopic) assert.equal(await suppress(y.u, 'THREAD', [thread]), 'SUPPRESSED');
      await q("UPDATE voice_private.call_analysis_queue SET queue_state = 'COMPLETE', settled_at = clock_timestamp() WHERE call_id = $1 AND call_turn_index = $2 AND half = 'USER'", [y.call, t.idx]);
      const out = await settleHalf(y, t.idx, 'USER');
      await endCall(y);
      return out;
    };
    assert.deepEqual(await settled(false), ['SETTLED', 1, 0], 'control: its topic confirms it');
    assert.deepEqual(await settled(true), ['SETTLED', 0, 1], 'the deleted topic is never confirmed: the subject expires, the settlement still settles');
  });

  await report.section('W8 RACE both orders, hypothesis_updates and information_gaps under their execution: refused late; the command waits for a committing writer', async () => {
    for (const [table, insert] of [
      ['hypothesis_updates', (u, r) => q(`INSERT INTO public.hypothesis_updates (id, user_id, hypothesis_id, before_version, after_version, evidence_id, evidence_role)
           VALUES (gen_random_uuid(), $1, $2, 1, 2, 'memory:' || gen_random_uuid()::text, 'SUPPORTING')`, [u, r])],
      ['information_gaps', (u, r) => q(`INSERT INTO public.information_gaps (id, user_id, information_needed, why_it_matters, related_hypothesis_ids)
           VALUES (gen_random_uuid(), $1, 'synthetic need', 'synthetic reason', ARRAY[$2::uuid])`, [u, r])],
    ]) {
      const u = await person();
      const s = await newSession(u);
      const r = await reading(u, s, `synthetic reading for ${table}`);
      const count = async () => Number((await one(`SELECT count(*) n FROM public.${table} WHERE user_id = $1`, [u])).n);
      // writer-first
      const e1 = await exchange(u, s);
      const x1 = await execution(e1);
      await q('BEGIN');
      await owned(x1);
      await insert(u, r);
      const waiting = await waitsOnLock(b);
      const deletion = suppress(u, 'MEMORY', [randomUUID()]);
      assert.ok(await waiting(), `${table}: the command waits for the writer's committing transaction`);
      await q('COMMIT');
      assert.equal(await deletion, 'SUPPRESSED');
      assert.equal(await count(), 1, `${table}: committed before the command: kept`);
      // command-first: the same execution, retried after the command
      await q('BEGIN');
      try { await owned(x1); await discarded(() => insert(u, r), 'DISCARD_CONSENT_CHANGED'); } finally { await q('ROLLBACK'); }
      // a fresh execution of a turn said after the command, on a Reading deleted since
      assert.equal(await suppress(u, 'READING', [r]), 'SUPPRESSED');
      const x3 = await execution(await exchange(u, s));
      await q('BEGIN');
      try { await owned(x3); await discarded(() => insert(u, r), 'DISCARD_SUPPRESSED'); } finally { await q('ROLLBACK'); }
      assert.equal(await count(), 1, `${table}: nothing late was recorded`);
    }
  });

  await report.section('D1 LOCK ORDER: two writers and a command interleaved (the second writer holding a row the first needs) - no deadlock, no wait behind the command', async () => {
    const u = await person();
    const [s1, s2] = [await newSession(u), await newSession(u)];
    const [e1, e2] = [await exchange(u, s1), await exchange(u, s2)];
    const [x1, x2] = [await execution(e1), await execution(e2)];
    const [r1, r2] = [await reading(u, s1, 'synthetic reading one'), await reading(u, s2, 'synthetic reading two')];
    const row = 'SELECT id FROM public.conversation_sessions WHERE id = $1 FOR UPDATE';
    const update = (on, rr) => on.query(`INSERT INTO public.hypothesis_updates (id, user_id, hypothesis_id, before_version, after_version, evidence_id, evidence_role)
      VALUES (gen_random_uuid(), $1, $2, 1, 2, 'memory:' || gen_random_uuid()::text, 'SUPPORTING')`, [u, rr]);
    const gap = (on, rr) => on.query(`INSERT INTO public.information_gaps (id, user_id, information_needed, why_it_matters, related_hypothesis_ids)
      VALUES (gen_random_uuid(), $1, 'synthetic need', 'synthetic reason', ARRAY[$2::uuid])`, [u, rr]);
    // writer A (a): inside the fence, the person's lock SHARED
    await q('BEGIN');
    await owned(x1);
    await gap(a, r1);
    // the command (b): a deletion; it must not queue in front of the second writer
    const started = Date.now();
    const deletion = suppress(u, 'MEMORY', [randomUUID()]);
    await new Promise((r) => setTimeout(r, 150));
    // writer B (c): first a data row, then its fenced write
    await c.query('BEGIN');
    await c.query(row, [s2]);
    await c.query("SELECT set_config('qandeel.post_response_owner', $1, true)", [`${x2}:1`]);
    const tB = Date.now();
    await update(c, r2);
    assert.ok(Date.now() - tB < 500, 'the second writer\'s shared request is granted at once (the command does not queue in front of it)');
    // writer A now needs the row writer B holds: it waits for B, B commits, A commits, then the command
    const aNeedsRow = a.query(row, [s2]);
    await new Promise((r) => setTimeout(r, 100));
    await c.query('COMMIT');
    await aNeedsRow;
    await q('COMMIT');
    assert.equal(await deletion, 'SUPPRESSED', 'the command completes after both writers, with no deadlock');
    assert.ok(Date.now() - started < 15000);
    assert.equal(Number((await one(`SELECT (SELECT count(*) FROM public.information_gaps WHERE user_id = $1)
      + (SELECT count(*) FROM public.hypothesis_updates WHERE user_id = $1) AS n`, [u])).n), 2, 'both writers committed');
    await q('BEGIN');
    try { await owned(x1); await discarded(() => gap(a, r1), 'DISCARD_CONSENT_CHANGED'); } finally { await q('ROLLBACK'); }
  });

  await report.section('F2 the read filters and the owner\'s personal world (A1-P7): a Reading barred by its conversation; a barred topic leaves the world, a barred origin hides ANDEEL\'s name', async () => {
    const u = await person();
    const s = await newSession(u);
    const r = await reading(u, s, 'synthetic reading of the conversation');
    const m = await memory(u);
    const filter = async (fn, kind, ids) => (await server(`SELECT subject_id FROM public.${fn}($1, $2, $3)`, [u, kind, ids])).map((x) => x.subject_id);
    assert.deepEqual(await filter('server_cognition_read_filter_v1', 'READING', [r]), [r]);
    const other = await newSession(u);
    const [u1, u1b] = await units(u, other, ['USER', 'USER']);
    const [, , u2] = await units(u, s, ['USER', 'USER', 'USER']); // a third place: the homes are placed at (sp, 9)
    const [kept, barred, foreign] = [await topic(u, other, u1), await topic(u, other, u1b), await topic(u, s, u2)];
    const [n1] = await units(u, other, ['USER']);
    const [n2] = await units(u, s, ['USER']);
    assert.equal(await understand(u, kept, 'synthetic kept name', [], { s: other, sp: n1.sp }), 'RECORDED');
    assert.equal(await understand(u, foreign, 'synthetic foreign name', [], { s, sp: n2.sp }), 'RECORDED');
    const world = async () => {
      const [w] = await asPerson(u, 'SELECT threads FROM public.get_user_current_personal_world_v1()');
      return Object.fromEntries(w.threads.map((t) => [t.id, t.name.source]));
    };
    const before = await world();
    assert.ok(kept in before && barred in before && foreign in before);
    assert.equal(before[foreign], 'QANDEEL_NAME', 'control: the name shows before the deletion');
    assert.equal(await suppress(u, 'SESSION', [s]), 'SUPPRESSED');
    assert.deepEqual(await filter('server_cognition_read_filter_v1', 'READING', [r]), [], 'use: a Reading of a barred conversation is barred');
    assert.deepEqual(await filter('server_cognition_suppression_filter_v1', 'READING', [r]), [], 'the owner\'s view: the same');
    assert.deepEqual(await filter('server_cognition_suppression_filter_v1', 'MEMORY', [m]), [m]);
    assert.equal(await suppress(u, 'THREAD', [barred]), 'SUPPRESSED');
    const after = await world();
    assert.ok(!(barred in after), 'a barred topic leaves the personal world');
    assert.equal(after[kept], 'QANDEEL_NAME', 'a topic of another conversation keeps its name');
    assert.ok(foreign in after && after[foreign] === 'NONE', 'a topic established in a barred conversation shows no name or wording from it');
  });
}

// ---------------------------------------------------------- pause, resume, withdraw (a committed synthetic consent text)
async function consent(report) {
  await q("SELECT * FROM cognition_private.install_consent_text_v1($1, 'نص موافقة اصطناعي للاختبار', 'synthetic test consent text')", [TEXT_VERSION]);
  textInstalled = true;
  const granted = async () => {
    const u = await person();
    assert.equal((await command('server_grant_cognitive_consent_v1', u, [TEXT_VERSION])).rows[0].outcome, 'GRANTED');
    return u;
  };

  await report.section('P1 RACE command-first, PAUSE: the analysis begun before records nothing; paused turns commit as evidence; knowledge stays usable', async () => {
    const u = await granted();
    const s = await newSession(u);
    const r = await reading(u, s, 'synthetic reading before the pause');
    const e = await exchange(u, s);
    assert.equal(await evidence(u, [e.userTurn]), 'PROCEED');
    assert.equal(await pause(u), 'PAUSED');
    await discardedNow(() => commitExchange(e), 'DISCARD_NOT_PERMITTED');
    const paused = await exchange(u, s); // the person keeps talking while paused
    assert.equal(await evidence(u, [paused.userTurn]), 'DISCARD_NOT_PERMITTED');
    await commitExchange(e, { uncertain: true });
    await commitExchange(paused, { uncertain: true });
    assert.deepEqual(await leftBy(paused), { units: 2, interpretations: 0, uncertain: 2 }, 'a paused period\'s turns commit as evidence');
    assert.deepEqual(await contextOf(u, s), [r], 'a pause keeps existing knowledge usable');
  });

  await report.section('P2 RESUME, no backfill: the paused turn and the exchange begun before the pause are never analysed; a new turn is', async () => {
    const u = await granted();
    const s = await newSession(u);
    const before = await exchange(u, s);
    assert.equal(await pause(u), 'PAUSED');
    const paused = await exchange(u, s);
    const stamp = await one('SELECT epoch, analysis_permitted FROM cognition_private.evidence_epochs WHERE evidence_id = $1', [paused.userTurn]);
    assert.equal(stamp.analysis_permitted, false, 'the paused turn is stamped not permitted');
    assert.equal(await resume(u), 'RESUMED');
    assert.equal(await evidence(u, [before.userTurn, before.assistantTurn]), 'DISCARD_CONSENT_CHANGED');
    assert.equal(await evidence(u, [paused.userTurn, paused.assistantTurn]), 'DISCARD_NOT_PERMITTED');
    await discardedNow(() => commitExchange(before), 'DISCARD_CONSENT_CHANGED');
    const x = await execution(paused);
    const r = await reading(u, s, 'synthetic reading');
    await q('BEGIN');
    try {
      await owned(x);
      await discarded(() => q('INSERT INTO public.reading_retrieval_terms (hypothesis_id, user_id, term) VALUES ($1, $2, $3)', [r, u, 'late']), 'DISCARD_NOT_PERMITTED');
    } finally { await q('ROLLBACK'); }
    await commitExchange(before, { uncertain: true });
    await commitExchange(paused, { uncertain: true });
    const after = await exchange(u, s);
    assert.equal(await evidence(u, [after.userTurn, after.assistantTurn]), 'PROCEED');
    await commitExchange(after);
    assert.deepEqual(await leftBy(after), { units: 2, interpretations: 2, uncertain: 0 }, 'a turn said after the resume is analysed');
  });

  await report.section('P3 RACE writer-first, WITHDRAW: the withdrawal waits for the analysis\'s commit; then nothing is supplied or recorded', async () => {
    const u = await granted();
    const s = await newSession(u);
    const r = await reading(u, s, 'synthetic reading');
    await newest([r]);
    assert.ok((await work()).some((w) => w.hypothesis_id === r), 'offered to the meaning work while granted');
    const e = await exchange(u, s);
    await q('BEGIN');
    await commitExchange(e);
    const waiting = await waitsOnLock(b);
    const withdrawal = command('server_withdraw_cognitive_consent_v1', u);
    assert.ok(await waiting(), 'the withdrawal waits');
    await q('COMMIT');
    assert.equal((await withdrawal).rows[0].outcome, 'WITHDRAWN');
    assert.deepEqual(await contextOf(u, s), [], 'nothing is supplied after a withdrawal');
    assert.ok(!(await work()).some((w) => w.hypothesis_id === r), 'no meaning work of a withdrawn person');
    const next = await exchange(u, s);
    await discardedNow(() => commitExchange(next), 'DISCARD_NOT_PERMITTED');
  });

  await ownerView(report, granted);
}

// ------------------------------------------------------------------------------------------------------- the read fences
/** P4 (run inside consent()): withdrawal bars USE, never the owner's own view. */
async function ownerView(report, granted) {
  await report.section('P4 WITHDRAW bars use, not the owner\'s view: the reply context and the use filter supply nothing; the topic page, the relations, the world and the owner filter still show', async () => {
    const u = await granted();
    const s = await newSession(u);
    const [u1, u2] = await units(u, s, ['USER', 'USER']);
    const [t1, t2] = [await topic(u, s, u1), await topic(u, s, u2)];
    const r = await reading(u, s, 'synthetic reading kept in view');
    await bind(u, s, t1, r, u1.sp);
    const [u3] = await units(u, s, ['USER']);
    assert.equal(await understand(u, t1, 'synthetic topic', [{ relatedThreadId: t2, relation: 'RELATED' }], { s, sp: u3.sp }), 'RECORDED');
    const m = await memory(u);
    const filter = async (fn, kind, ids) => (await server(`SELECT subject_id FROM public.${fn}($1, $2, $3)`, [u, kind, ids])).map((x) => x.subject_id);
    assert.deepEqual(await contextOf(u, s), [r]);
    assert.equal((await command('server_withdraw_cognitive_consent_v1', u)).rows[0].outcome, 'WITHDRAWN');
    assert.deepEqual(await contextOf(u, s), [], 'the reply context: nothing');
    assert.deepEqual(await filter('server_cognition_read_filter_v1', 'MEMORY', [m]), [], 'use: nothing');
    assert.deepEqual(await filter('server_cognition_suppression_filter_v1', 'MEMORY', [m]), [m], 'the owner\'s view: still shown');
    assert.deepEqual(await topicKnowledge(u, t1), [r], 'the topic page: still shown');
    assert.equal((await relationsOf(u, [t1, t2])).length, 1, 'the relations: still shown');
    const [w] = await asPerson(u, 'SELECT threads FROM public.get_user_current_personal_world_v1()');
    assert.deepEqual(w.threads.map((t) => t.id).sort(), [t1, t2].sort(), 'the personal world: still shown');
  });
}

async function reads(report) {
  await report.section('F1 the read fences at read time (A1-P7): Readings, Memory links, topics, relations, conversations', async () => {
    const u = await person();
    const s = await newSession(u);
    const [u1, u2] = await units(u, s, ['USER', 'USER']);
    const [t1, t2] = [await topic(u, s, u1), await topic(u, s, u2)];
    const [r1, r2] = [await reading(u, s, 'synthetic reading one'), await reading(u, s, 'synthetic reading two')];
    await bind(u, s, t1, r1, u1.sp);
    await bind(u, s, t1, r2, u1.sp);
    const [u3] = await units(u, s, ['USER']);
    assert.equal(await understand(u, t1, 'synthetic topic', [{ relatedThreadId: t2, relation: 'RELATED' }], { s, sp: u3.sp }), 'RECORDED');
    assert.deepEqual(await contextOf(u, s), [r1, r2].sort());
    assert.deepEqual(await topicKnowledge(u, t1), [r1, r2].sort());
    assert.equal((await relationsOf(u, [t1, t2])).length, 1);
    assert.equal(await suppress(u, 'READING', [r2]), 'SUPPRESSED');
    assert.deepEqual(await contextOf(u, s), [r1], 'v5: the barred Reading is never supplied');
    assert.deepEqual(await topicKnowledge(u, t1), [r1], 'the topic page: the barred Reading is never supplied');
    assert.equal(await suppress(u, 'THREAD', [t2]), 'SUPPRESSED');
    assert.deepEqual(await relationsOf(u, [t1, t2]), [], 'relations: none of a barred topic');
    assert.deepEqual(await topicKnowledge(u, t1), [r1], 'the other topic is still known');
    assert.equal(await topicKnowledge(u, t2), 'FORBIDDEN');
    // a Memory link of v5's evidence door, and the conversation itself
    const m = await memory(u);
    await q('INSERT INTO public.memory_retrieval_terms (memory_id, user_id, term) VALUES ($1, $2, $3)', [m, u, 'synthetic-link']);
    const linked = randomUUID();
    await q(`INSERT INTO public.hypotheses (id, user_id, statement, type, domain, scope, origin, status, supporting_evidence_ids, updated_at)
             VALUES ($1, $2, 'synthetic linked reading', 'BEHAVIORAL', 'GENERAL', 'GLOBAL', 'USER_PROPOSED', 'CANDIDATE', ARRAY['memory:' || $3::text], clock_timestamp() - interval '30 days')`,
    [linked, u, m]);
    const termed = async () => (await asPerson(u, "SELECT id FROM public.get_my_reading_context_v5($1, ARRAY['synthetic-link'], NULL, NULL, NULL, 16) WHERE selection = 'EVIDENCE_TERMS'", [s])).map((x) => x.id);
    assert.deepEqual(await termed(), [linked], 'the Memory link brings its Reading');
    assert.equal(await suppress(u, 'MEMORY', [m]), 'SUPPRESSED');
    assert.deepEqual(await termed(), [], 'a barred Memory links nothing');
    assert.equal(await suppress(u, 'SESSION', [s]), 'SUPPRESSED');
    assert.deepEqual(await contextOf(u, s), [], 'a barred conversation supplies nothing');
  });
}

// ---------------------------------------------------------------------------------------------------- negative controls
async function controls(report) {
  const rewrite = async (fn, from, to) => {
    const body = (await one('SELECT pg_get_functiondef($1::regprocedure) d', [fn])).d;
    assert.equal(body.split(from).length - 1, 1, `${fn}: the control's edit matches once`);
    await q(body.replace(from, to));
  };
  await report.section('N1 NEGATIVE CONTROL: the write-fence trigger bypassed - the late analysis of W1 would be recorded', async () => {
    const u = await person();
    const s = await newSession(u);
    const e = await exchange(u, s);
    assert.equal(await suppress(u, 'SESSION', [s]), 'SUPPRESSED');
    await q('BEGIN');
    try {
      await rewrite('cognition_private.knowledge_write_fence_v1()', '  IF v_person_act_possible AND cardinality(v_sources) = 0', '  RETURN NEW;\n  IF v_person_act_possible AND cardinality(v_sources) = 0');
      await commitExchange(e);
      assert.equal((await leftBy(e)).interpretations, 2, 'without the fence the barred conversation\'s late analysis is recorded');
    } finally { await q('ROLLBACK'); }
    assert.deepEqual(await leftBy(e), { units: 0, interpretations: 0, uncertain: 0 });
  });
  await report.section('N2 NEGATIVE CONTROL: the evidence fence without its epoch check lets the late result through', async () => {
    const u = await person();
    const e = await exchange(u, await newSession(u));
    assert.equal(await suppress(u, 'MEMORY', [randomUUID()]), 'SUPPRESSED');
    assert.equal(await evidence(u, [e.userTurn]), 'DISCARD_CONSENT_CHANGED');
    await q('BEGIN');
    try {
      await rewrite('cognition_private.evidence_fence_v1(uuid,uuid[],uuid[],jsonb,boolean)', "    ELSIF v_head.epoch <> 1 AND NOT cognition_private.begun_after_forgetting_v1(p_user_id, v_id, 1, v_head.epoch) THEN\n      RETURN 'DISCARD_CONSENT_CHANGED';\n", '');
      assert.equal((await one('SELECT cognition_private.evidence_fence_v1($1, $2, $3, $4, false) o', [u, [e.userTurn], [], '[]'])).o, 'PROCEED',
        'without the epoch check the late result would be recorded');
    } finally { await q('ROLLBACK'); }
  });
  await report.section('N3 NEGATIVE CONTROL: get_my_reading_context_v5 without the Reading bar supplies the barred Reading', async () => {
    const u = await person();
    const s = await newSession(u);
    const r = await reading(u, s, 'synthetic barred reading');
    assert.equal(await suppress(u, 'READING', [r]), 'SUPPRESSED');
    assert.deepEqual(await contextOf(u, s), []);
    await q('BEGIN');
    try {
      await rewrite('public.get_my_reading_context_v5(uuid,text[],real[],text,integer,integer)',
        "  isr_barred_readings uuid[] := cognition_private.barred_ids_v1(auth.uid(), 'READING');", "  isr_barred_readings uuid[] := '{}'::uuid[];");
      // (0318, declared: the door asks the person's own view too, which holds the same marks)
      await rewrite('public.get_my_reading_context_v5(uuid,text[],real[],text,integer,integer)',
        "  isr_barred_readings := isr_barred_readings || cognition_private.owner_hidden_v1(caller, 'READING'); /* 0318 */", '');
      assert.deepEqual(await contextOf(u, s), [r], 'without the bar the barred Reading is supplied');
    } finally { await q('ROLLBACK'); }
  });
}

// ----------------------------------------------------------------------------------------------------- erasure, cleanup
async function erase(label = 'E1') {
  // The governed account erasure (ACCT-DEL-01), as verify-migration-0204.mjs drives it: the stamps leave with the account.
  for (const u of committedUsers.splice(0)) {
    const [del] = await rows(`INSERT INTO personal_data_private.account_deletions (user_id, command_id, status, requested_at, final_at)
        VALUES ($1, gen_random_uuid(), 'SCHEDULED', clock_timestamp() - interval '8 days', clock_timestamp() - interval '1 day') RETURNING id`, [u]);
    const [{ outcome }] = await server('SELECT public.server_erase_account_v1($1) AS outcome', [del.id]);
    assert.equal(outcome, 'ERASED', `${label}: the account is erased`);
    const [{ n }] = await rows(`SELECT (SELECT count(*) FROM cognition_private.evidence_epochs WHERE user_id = $1)
      + (SELECT count(*) FROM cognition_private.consent_heads WHERE user_id = $1)
      + (SELECT count(*) FROM cognition_private.suppression_marks WHERE user_id = $1) AS n`, [u]);
    assert.equal(Number(n), 0, `${label}: stamps, head and marks erased with the account`);
    await q('BEGIN');
    await q("SET LOCAL session_replication_role = 'replica'");
    await q('DELETE FROM personal_data_private.account_deletions WHERE user_id = $1', [u]);
    await q('DELETE FROM auth.users WHERE id = $1', [u]);
    await q('COMMIT');
  }
}
async function removeText() {
  if (!textInstalled) return;
  // Test-only cleanup: a consent text is immutable for every role; the synthetic one is removed around its guard.
  await q('BEGIN');
  await q("SET LOCAL session_replication_role = 'replica'");
  await q('DELETE FROM cognition_private.consent_texts WHERE version = $1', [TEXT_VERSION]);
  await q('COMMIT');
  textInstalled = false;
}

runVerifier('0236', async (setStage) => {
  await a.connect(); await b.connect(); await c.connect();
  await c.query("SET lock_timeout = '20s'");
  await q("SET lock_timeout = '20s'"); await q("SET statement_timeout = '120s'");
  await b.query('SET ROLE service_role'); await b.query("SET lock_timeout = '20s'");
  assert.equal(Number((await one('SELECT count(*) n FROM cognition_private.consent_texts')).n), 0, 'the verifier runs on a database whose catalogue is empty');
  const report = createScenarioReport('0236', {
    query: q,
    restore: async () => { await q('ROLLBACK').catch(() => undefined); await q('RESET ROLE').catch(() => undefined); },
  });
  setStage('catalogue'); await catalogue(report);
  setStage('transition'); await transition(report);
  setStage('writers'); await writers(report);
  setStage('live and tables'); await liveAndTables(report); await closeLiveGate();
  setStage('reads'); await reads(report);
  setStage('controls'); await controls(report);
  setStage('consent'); await consent(report);
  setStage('erasure');
  await report.section('E1 the account erasure removes every stamp with the account; the synthetic text leaves; nothing remains', async () => {
    await erase();
    await removeText();
    const [{ residue }] = await rows(`SELECT (SELECT count(*) FROM cognition_private.consent_heads) + (SELECT count(*) FROM cognition_private.consent_texts)
      + (SELECT count(*) FROM cognition_private.suppression_marks) + (SELECT count(*) FROM cognition_private.evidence_epochs) AS residue`);
    assert.equal(Number(residue), 0, 'the run leaves nothing behind');
  });
  report.print();
  report.assertAllPassed();
}, async () => {
  try { await q('ROLLBACK').catch(() => undefined); await c.query('ROLLBACK').catch(() => undefined); await closeLiveGate(); await erase('cleanup'); await removeText(); } finally {
    await a.end().catch(() => undefined); await b.end().catch(() => undefined); await c.end().catch(() => undefined);
  }
});
