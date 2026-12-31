// CROSS-TOPIC-KNOWLEDGE-LINKS-01 (RECOVERY-01 Task 6; the Product Owner's Final Decisions, Controlled Contract Amendment &
// Parallel Execution Authorization, 2026-12-03) - verification of migration 0213 on a real PostgreSQL (the whole chain
// applied). Every check below converts one of the discovery report's executable findings into an implementation proof.
//
//   K0  catalogue: the disclosure anchor on the relation ledger (nullable, checked, cascaded, indexed, no client grant); the
//       redefined statements in place; the batch core is 0150's statement with exactly the one widened predicate
//       (re-derived here from 0150's own file); 0032's wrapper pins kept; owners, definer posture, empty search_path and
//       the role surface of every new or redefined function; live state v2 = v1 plus one column; (K0d) the three Step B
//       relations (owner, RLS, no role privilege, erasure registry, cascades) and the reliance leaf re-created parse-once
//   S1  the semantic revision (SRS, S2): a RECORDED relation or name advances the person's World Semantic Clock by exactly
//       one, stamped on every new relation record as its anchor at the Session's Live Head (a same-SP event); a rename
//       advances it world-only; ALREADY_RECORDED and a refused write advance nothing; the person's temporal snapshot v2
//       shows it, another person's does not; the understood position and the anchor are distinct facts
//   S2  the relation law: anchored records enter the 0072 law (progressively at the Live Head, each position its own); a
//       record made after the Live Head moved on is known only from its anchor, never at the sealed positions it talks about
//       (INTEL-10 closed); a legacy record (no anchor) keeps 0210's law; the latest record by commit order wins; a later
//       Session inherits by baseline, an earlier open Session by its own events only; the Replay moment read never moves
//   S3  INTEL-09: the person's correction from inside an open Session (v2) is an event of THAT Session at its Live Head -
//       disclosed there, at no earlier position, and in no other open Session; v1 stays world-only; the anchor is refused
//       without a legitimate connection (a closed Session, another person's, one that does not know the Reading, none)
//   S4  PG-02 inside the Session's own execution (v2): the detachment is disclosed in that Session; world-only otherwise
//   S5  E-C: one topic's accumulated present-tense knowledge across the person's conversations; the reliance gate as
//       projection v2 applies it; bounded pages with a total; nothing of another person; the projection's own refusals
//   S6  the reply context: the most recently updated Readings AND the ones relevant to this turn (topic continuity,
//       evidence terms), each with its topic's present name and its conversation's day; recency alone no longer decides
//       (Step B, §10: the read's relevance predicates are two sets built once and the chosen rows fetched by key - proven
//       identical row for row to the per-row shape on five abundance profiles, CONTEXT_SELECTION_PROOF_v1; S6 pins the rows)
//   S8  D-CTKL-15: the appearance recorder writes at the Session's open head only; a sealed or uncommitted position, an
//       unreserved same-SP sequence and a World version ahead of the clock are REFUSED at the write boundary (nothing
//       written, the sealed position byte-identical), the idempotent answer for an existing open appearance is kept.
//   S7  cross-session Reading evolution: a Reading of conversation A, bound to a topic of conversation B, is an association
//       target in B's own execution; its growth appears in B from that position and never in A's history; a Reading of
//       another conversation NOT in B's context, or another person's, is still rejected whole
//   S9  D-CTKL-10 (Option R, Step B): a relationship between Readings is a Reading's own fact - proposed by the generation
//       while its candidate claim is open (replaceable), judged against the durable candidate set and canonical truth when
//       the Readings are persisted, in the SAME transaction; another person's, a retired, an unknown, a self, a duplicate,
//       an over-long or a malformed relation is refused at the write boundary; a proposal that does not match the durable
//       set, or a related Reading retired meanwhile, fails the persistence closed (no Reading without the relations it was
//       authorized with); an identical replay writes nothing; a generation that proposed nothing persists as before; the
//       topic knowledge read shows the forward relation; the roles stay where §8 put them
//   S10 §12 / D-CTKL-11 (Step B) the reply's supply: the Readings a reply received are recorded for the person's OPEN
//       turn only (service_role; the turn's own person and Session; one to eight of the person's Readings; the first
//       record is the record, an identical replay a no-op, a different one refused); they enter the Session's context
//       only once the turn COMPLETED - never while it generates, never from a failed turn - where the Session's own
//       execution develops them as that Session's event, with no binding of its own (no topic of the Session bound them)
//   C1  committed: two connections serialize on the person's World Semantic Clock in commit order; a rolled-back writer
//       leaves no revision behind; the fixture - the Step B relations included - is removed through the account erasure
import assert from 'node:assert/strict';
import { before0315Standing } from './isr-01-0315-anchor.mjs'; // ISR-01, the final focused package (0315; declared)
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import process from 'node:process';
import { createPersonalReplayRuntime, runVerifier } from './replay-personal-verifier-support.mjs';
import { createScenarioReport } from './verifier-scenarios.mjs';
import { attributeFixtureSelf } from './verifier-memory-subject-fixture.mjs';
import { HYBRID_READ_PROBE } from './reading-embedding-cost-family-0214.mjs';
import { ADAPTIVE_READ_PROBE } from './reading-context-adaptive-0215.mjs';
import { KEYSET_READ_PROBE } from './topic-knowledge-keyset-0219.mjs';

/** Performance evidence (printed as `0213 EVIDENCE {...}`, like 0208's): the new reads against the baseline they replace. */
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

const UNDERSTAND = 'public.server_record_thread_semantic_knowledge_v1(uuid,uuid,text,jsonb,text,uuid,integer)';
const SERVER_READ = 'public.server_read_thread_relations_v1(uuid,uuid[],uuid,integer)';
const ALIAS = 'public.set_conversation_thread_alias_v1(uuid,text)';
const LIVE1 = 'public.get_session_live_state_v1(uuid)';
const LIVE2 = 'public.get_session_live_state_v2(uuid)';
const DISAGREE1 = 'public.record_understanding_disagreement_v1(uuid,uuid,integer)';
const DISAGREE2 = 'public.record_understanding_disagreement_v2(uuid,uuid,integer,uuid)';
const DISAGREE2_PRIVATE = 'understanding_private.record_understanding_disagreement_v2(uuid,uuid,integer,uuid)';
const ANCHOR_CHECK = 'understanding_private.assert_session_correction_anchor_v1(uuid,uuid,uuid)';
const PG02_1 = 'public.background_reevaluate_withdrawn_hypothesis_evidence_v1(uuid,integer)';
const PG02_2 = 'public.background_reevaluate_withdrawn_hypothesis_evidence_v2(uuid,uuid,integer)';
const SESSION_THREADS = 'public.session_thread_ids_v1(uuid,uuid)';
const IN_CONTEXT = 'public.reading_in_session_context_v1(uuid,uuid,uuid)';
const KNOWLEDGE = 'public.get_my_thread_knowledge_v1(uuid,integer,integer)';
const CONTEXT = 'public.get_my_reading_context_v1(uuid,text[],integer,integer)';
const BACKGROUND = 'public.background_apply_hypothesis_evidence_update_v1(uuid,uuid,uuid,uuid,integer,text,text)';
const BACKGROUND_IDS = 'public.background_session_context_reading_ids_v1(uuid,uuid)';
const SUPPLY = 'public.record_turn_reading_supply_v1(uuid,uuid[])';
const PROPOSE = 'public.propose_post_response_reading_relationships_v1(uuid,jsonb)';
const PERSIST_REL = 'public.persist_authorized_reading_relationships_v1(uuid)';
const GEN_WRAPPER = 'public.persist_post_response_hypothesis_generation_v1(uuid)';
const L1 = 'public.personal_evidence_standing_v1(uuid,text,timestamptz)';
const STEP_B_TABLES = ['public.conversation_turn_reading_supplies', 'public.hypothesis_reading_relationships', 'public.hypothesis_reading_relationship_proposals'];
const BATCH_CORE = 'public.execute_post_response_hypothesis_update_batch_v1_core(uuid,jsonb)';
const READ = 'public.get_my_thread_relations_v1(uuid,integer)';
const MOMENT3 = 'public.read_my_replay_moment_analysis_v3(uuid,uuid,integer)';
const PROJECTION = 'public.get_session_historical_projection_v2(uuid,integer)';
const LEDGER = 'public.conversation_thread_semantic_relations';
const FOCUS = 'focus-resolution-anchored-v4';
const MIGRATION_0150 = readFileSync(new URL('./migrations/0150_data_api_stale_state_non_retryable_sqlstate_v1.sql', import.meta.url), 'utf8');
const MIGRATION_0213 = readFileSync(new URL('./migrations/0213_cross_topic_knowledge_links_01_v1.sql', import.meta.url), 'utf8');

// ------------------------------------------------------------------ fixtures (the 0210 / 0211 / 0151 / 0034 ones)
const bare = (fn) => fn.replace(/\(.*$/u, '');
// RE-ANCHORED by CROSS-TOPIC-KNOWLEDGE-LINKS-01 (migration 0219, D-CTKL-14, 2026-12-05): 0219 retires v1 of the topic
// knowledge read from every role (v2 = v1's row plus the formation keyset cursor is the one read path; 0219's own verifier
// proves v2's facets equal v1's Reading for Reading). Once it is applied, v1's unchanged body is called by its owner under
// the person's own claims (auth.uid() is the same person), so every assertion below keeps proving v1 exactly.
async function knowledgeV1(who, args) {
  if (!(await rows(KEYSET_READ_PROBE))[0].v2) return rt.call(who, KNOWLEDGE, args);
  await asRole('postgres', who);
  const out = await rows(`SELECT * FROM ${bare(KNOWLEDGE)}($1, $2, $3)`, args);
  await owner();
  return out;
}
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
/** Units of a session, numbered on from its clock (the 0210 fixture). The Live Head moves with them. */
async function units(user, session, count) {
  await owner();
  let sp = Number((await rows('SELECT coalesce((SELECT current_sp FROM public.session_semantic_clocks WHERE session_id = $1), 0) AS sp', [session]))[0].sp);
  const out = [];
  for (let i = 0; i < count; i += 1) {
    const [turn, batch, unit] = [randomUUID(), randomUUID(), randomUUID()];
    sp += 1;
    await q("INSERT INTO public.conversation_turns (id, session_id, user_id, role, status, content) VALUES ($1, $2, $3, 'USER', 'COMPLETED', 'x')", [turn, session, user]);
    await q(`INSERT INTO public.conversation_unit_commit_batches (id, user_id, session_id, source_turn_id, canonical_fingerprint,
               source_content_sha256, unit_count, evaluator_version, policy_version, segmentation_provider, segmentation_model,
               segmentation_prompt_version)
             VALUES ($1, $2, $3, $4, sha256($5::bytea), sha256($5::bytea), 1, 'v1', 'v1', 'PROBE', 'probe', 'v1')`,
    [batch, user, session, turn, Buffer.from(`${session}:${turn}`)]);
    await q(`INSERT INTO public.conversation_units (id, user_id, session_id, source_turn_id, commit_batch_id, source_role, speaker_state,
               source_modality, ordinal_within_turn, source_span_start, source_span_end, committed_text, source_content_sha256, session_position)
             VALUES ($1, $2, $3, $4, $5, 'USER', 'RESOLVED', 'TEXT', 0, 0, 1, 'x', sha256(convert_to('x', 'UTF8')), $6)`,
    [unit, user, session, turn, batch, sp]);
    out.push({ id: unit, sp, turn });
  }
  await q('UPDATE public.session_semantic_clocks SET current_sp = $2 WHERE session_id = $1', [session, sp]);
  return out;
}
/** A Thread established at `unit` (the 0208 / 0211 fixture): grounding wording, world availability, and a Home unless told otherwise. */
let placeCount = 0;
async function thread(user, session, unit, wording, { worldVersion = null, home = true } = {}) {
  const [id, focus, handle] = [randomUUID(), randomUUID(), randomUUID()];
  await rt.asReplica(async () => {
    await q(`INSERT INTO public.conversation_emerging_focuses (id, user_id, session_id, grounding_handle_id, started_cu_id, started_sp,
               started_event_sequence) VALUES ($1, $2, $3, $4, $5, $6, 1)`, [focus, user, session, handle, unit.id, unit.sp]);
    await q(`INSERT INTO public.conversation_threads (id, user_id, grounding_emerging_focus_id, established_session_id, established_cu_id,
               established_sp, established_event_sequence, establishment_path) VALUES ($1, $2, $3, $4, $5, $6, 2, 'TE-01')`,
    [id, user, focus, session, unit.id, unit.sp]);
    await q(`INSERT INTO public.conversation_reference_resolutions (cu_id, reference_index, user_id, session_id, session_position,
               same_sp_event_sequence, anchor_text, anchor_occurrence, span_start, span_end, state, resolved_handle_id)
             VALUES ($1, 0, $2, $3, $4, 1, $5, 1, 0, $6, 'RESOLVED', $7)`, [unit.id, user, session, unit.sp, wording, [...wording].length, handle]);
    if (worldVersion !== null) {
      await q('INSERT INTO public.historical_thread_availability (thread_id, user_id, world_version) VALUES ($1, $2, $3)', [id, user, worldVersion]);
    }
    if (home) {
      await q(`INSERT INTO public.conversation_thread_homes (thread_id, home_anchor_id, user_id, address_scheme, placement_x, placement_y, placement_attempt,
                 placement_base_x, placement_base_y, world_fingerprint, origin_fingerprint, placement_engine_version, established_session_id,
                 established_cu_id, established_sp, established_event_sequence)
               VALUES ($1, gen_random_uuid(), $2, 'QANDEEL_OSDAP_V1', $6, 9, 0, $6, 9, decode(repeat('ab', 32), 'hex'), decode(repeat('cd', 32), 'hex'),
                       'canonical-home-placement-engine-v1', $3, $4, $5, 2)`, [id, user, session, unit.id, unit.sp, placeCount += 1]);
    }
  });
  await owner();
  return id;
}
/** A continued topic of a Session (a focus binding of the 0066 family, written around the triggers). */
async function continueThread(user, session, unit, threadId) {
  await rt.asReplica(async () => {
    const focus = randomUUID();
    await q(`INSERT INTO public.conversation_emerging_focuses (id, user_id, session_id, grounding_handle_id, started_cu_id, started_sp,
               started_event_sequence) VALUES ($1, $2, $3, $4, $5, $6, 1)`, [focus, user, session, randomUUID(), unit.id, unit.sp]);
    await q(`INSERT INTO public.conversation_thread_focus_bindings (emerging_focus_id, binding_id, thread_id, user_id, session_id, bound_cu_id, bound_sp,
               same_sp_event_sequence, binding_kind) VALUES ($1, $2, $3, $4, $5, $6, $7, 2, 'SESSION_CONTINUITY')`,
    [focus, randomUUID(), threadId, user, session, unit.id, unit.sp]);
  });
  await owner();
}
/** ANDEEL's understanding, recorded by the server's own command (0210 / 0213) at a committed position. */
async function understand(user, threadId, relations, at, name = null) {
  await asRole('service_role');
  const [{ outcome }] = await rows(`SELECT ${bare(UNDERSTAND)}($1, $2, $3, $4::jsonb, $5, $6, $7) AS outcome`,
    [user, threadId, name, JSON.stringify(relations.map(([relatedThreadId, relation]) => ({ relatedThreadId, relation }))), FOCUS, at.session, at.sp]);
  await owner();
  return outcome;
}
const relate = (user, a, b, relation, at) => understand(user, a, [[b, relation]], at);
/** The stored orientation of a pair as the person stated it from `a`'s side. */
const pair = (a, b, kind) => (a < b ? { a, b, kind } : { a: b, b: a, kind: kind === 'PART_OF' ? 'CONTAINS' : kind === 'CONTAINS' ? 'PART_OF' : kind });
const sortPairs = (list) => [...list].sort((x, y) => (x.a === y.a ? (x.b < y.b ? -1 : 1) : x.a < y.a ? -1 : 1));
const relationsNow = async (user) => (await rt.call(user, READ, [null, null]))[0].relations;
const relationsAt = async (user, session, tc) => (await rt.call(user, READ, [session, tc]))[0].relations;
async function serverRelationsAt(user, ids, session, tc) {
  await asRole('service_role');
  const out = await rows(`SELECT thread_id AS a, related_thread_id AS b, relation AS kind FROM ${bare(SERVER_READ)}($1, $2, $3, $4)`, [user, ids, session, tc]);
  await owner();
  return out;
}
const worldVersion = async (user) => { await owner(); return Number((await rows('SELECT coalesce((SELECT current_version FROM public.historical_world_semantic_clocks WHERE user_id = $1), 0) AS v', [user]))[0].v); };
const liveHead = async (session) => { await owner(); return (await rows('SELECT current_sp FROM public.session_semantic_clocks WHERE session_id = $1', [session]))[0]?.current_sp ?? null; };
const ledger = async (user) => { await owner(); return rows(`SELECT thread_id AS a, related_thread_id AS b, relation, understood_session_id, understood_sp, anchor_session_id, anchor_session_position,
  anchor_same_sp_event_sequence::int AS anchor_seq, anchor_world_version::int AS anchor_wv FROM ${LEDGER} WHERE user_id = $1 ORDER BY id`, [user]); };
const liveState2 = async (user, session) => (await rt.call(user, LIVE2, [session]))[0];
/**
 * The production boundary is ONE writer per transaction, and a transaction's capture context ends with its COMMIT. The
 * behaviour sections run under one ROLLBACK, so between two writers they end the capture context by hand - the one thing a
 * COMMIT does to a transaction-local setting - and nothing else: the World Semantic Clock row, the same-SP sequence and
 * every written row stay exactly as the writer left them. C1 proves the same with real transactions on two connections.
 */
async function nextTransaction() {
  await owner();
  await q("SELECT set_config('qandeel.historical_capture_context', '', true)");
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
/** A Reading of the person, inserted as the owner inside the CURRENT capture context (its CREATED event takes that context). */
async function reading(user, scope, { status = 'ACTIVE', supporting = [], contradicting = [], statement = null } = {}) {
  const id = randomUUID();
  await owner();
  await q(`INSERT INTO public.hypotheses (id, user_id, statement, type, domain, scope, origin, status, version, supporting_evidence_ids, contradicting_evidence_ids, assumptions)
           VALUES ($1, $2, $3, 'BEHAVIORAL', 'WORK', $4, 'SYSTEM_GENERATED', $5, 1, $6, $7, ARRAY['Deadlines matter to you.'])`,
  [id, user, statement ?? `verifier-0213 statement (${id.slice(-4)}).`, scope, status, supporting, contradicting]);
  return id;
}
const scopeOf = (session) => `CONVERSATION_SESSION:${session}`;
/** A Memory of the person's own (the 0151 fixture: ACTIVE, USER_STATED, attributed SELF before any link). */
async function memory(user, content) {
  const id = randomUUID();
  await owner();
  await q("INSERT INTO public.memories (id, user_id, scope, type, content, source, confidence, importance, status) VALUES ($1, $2, 'USER', 'PERSONAL_FACT', $3, 'USER_STATED', 0.9, 0.5, 'ACTIVE')",
    [id, user, content]);
  await attributeFixtureSelf(rt.client, id, user);
  return id;
}
const forget = async (user, memoryId) => { await owner(); await rows('SELECT id FROM public.server_mark_memory_deleted_v1($1, $2)', [user, memoryId]); };
const readingEvents = async (hypothesisId) => { await owner(); return rows(`SELECT event_kind, to_status, to_version, session_id, session_position, same_sp_event_sequence::int AS seq, world_version::int AS wv
  FROM public.historical_reading_events WHERE hypothesis_id = $1 ORDER BY world_version, to_version`, [hypothesisId]); };
const project = async (user, session, tc) => (await rt.call(user, PROJECTION, [session, tc]))[0];
const readingAt = (projection, id) => (projection.readings ?? []).find((r) => r.id === id) ?? null;
/** A Reading bound to a Thread (the 0072 appearance command, as the owner, at an explicit position of a Session). */
async function bind(user, session, threadId, hypothesisId, sp, seq, wv) {
  await owner();
  return (await rows('SELECT * FROM public.record_thread_reading_appearance_v1($1, $2, $3, $4, $5, $6, $7)', [user, session, threadId, hypothesisId, sp, seq, wv]))[0];
}
async function execution(user, session, turn) {
  const id = randomUUID();
  await owner();
  await q("INSERT INTO public.post_response_intelligence_executions (id, event_id, user_id, session_id, source_turn_id, event_version, processing_path, safety_disposition, state, current_stage) VALUES ($1, $2, $3, $4, $5, '2.0', 'FAST', 'ALLOW', 'RUNNING', 'VERIFIER_0213')",
    [id, randomUUID(), user, session, turn]);
  return id;
}
const batchCoreFrom0150 = () => {
  const lines = MIGRATION_0150.split('\n');
  const start = lines.findIndex((l) => l.startsWith('CREATE OR REPLACE FUNCTION public.execute_post_response_hypothesis_update_batch_v1_core('));
  const end = lines.findIndex((l, i) => i > start && l === 'END;$$;');
  assert.ok(start >= 0 && end > start, '0150 holds the batch core statement');
  const statement = lines.slice(start, end + 1).join('\n');
  const needle = "      AND h.scope='CONVERSATION_SESSION:'||execution_row.session_id::text\n";
  assert.equal(statement.split(needle).length - 1, 1, 'the 0150 predicate occurs exactly once');
  return statement.replace(needle, () => "      -- CTKL-01 (0213): the Session's own Readings AND the Readings in its context (bound to one of its topics).\n"
    + "      AND (h.scope='CONVERSATION_SESSION:'||execution_row.session_id::text\n"
    + "           OR public.reading_in_session_context_v1(execution_row.user_id, execution_row.session_id, h.id))\n");
};

// ------------------------------------------------------------------ K0 catalogue
async function verifyCatalogue(report) {
  await report.section('K0a the disclosure anchor on the relation ledger: nullable, checked, cascaded from the Session, indexed, no client grant', async () => {
    await owner();
    const columns = await rows(`SELECT column_name, data_type, is_nullable FROM information_schema.columns WHERE table_schema = 'public'
      AND table_name = 'conversation_thread_semantic_relations' AND column_name LIKE 'anchor_%' ORDER BY ordinal_position`);
    assert.deepEqual(columns, [
      { column_name: 'anchor_session_id', data_type: 'uuid', is_nullable: 'YES' },
      { column_name: 'anchor_session_position', data_type: 'integer', is_nullable: 'YES' },
      { column_name: 'anchor_same_sp_event_sequence', data_type: 'bigint', is_nullable: 'YES' },
      { column_name: 'anchor_world_version', data_type: 'bigint', is_nullable: 'YES' },
    ]);
    const constraints = (await rows(`SELECT conname, contype, pg_get_constraintdef(oid) AS def FROM pg_constraint WHERE conrelid = $1::regclass AND conname LIKE '%anchor%' ORDER BY conname`, [LEDGER]));
    assert.deepEqual(constraints.map((c) => [c.conname, c.contype]), [
      ['conversation_thread_semantic_relations_anchor_check', 'c'], ['conversation_thread_semantic_relations_anchor_session_fk', 'f']]);
    assert.match(constraints[1].def, /REFERENCES conversation_sessions\(id\) ON DELETE CASCADE/u);
    assert.equal((await rows("SELECT count(*)::int AS n FROM pg_indexes WHERE schemaname = 'public' AND indexname = 'conversation_thread_semantic_relations_anchor_idx'"))[0].n, 1);
    for (const role of ['anon', 'authenticated', 'service_role']) {
      for (const table of [LEDGER, 'public.thread_reading_bindings', 'public.conversation_thread_semantic_names']) {
        const [{ t }] = await rows("SELECT has_table_privilege($1, $2, 'SELECT') AS t", [role, table]);
        assert.equal(t, false, `${role} never reads ${table}`);
      }
    }
  });
  await report.section('K0b owners, definer posture, empty search_path and the role surface of every new or redefined function', async () => {
    await owner();
    const expected = [
      [UNDERSTAND, true, ['service_role']], [SERVER_READ, true, ['service_role']], [ALIAS, true, ['authenticated']],
      [LIVE2, true, ['authenticated']], [LIVE1, true, ['authenticated']],
      [ANCHOR_CHECK, true, []], [DISAGREE2_PRIVATE, true, ['authenticated']], [DISAGREE2, false, ['authenticated']],
      [PG02_2, true, ['service_role']], [PG02_1, true, ['service_role']],
      [SESSION_THREADS, true, []], [IN_CONTEXT, true, []],
      // RE-ANCHORED by CROSS-TOPIC-KNOWLEDGE-LINKS-01 (migration 0214, 2026-12-05): 0214 retires v1 of the read from every client
      // role (v2, its exact superset, is the one read path; 0214's own verifier proves v2 = v1 row for row without a query).
      // RE-ANCHORED by CROSS-TOPIC-KNOWLEDGE-LINKS-01 (migration 0219, D-CTKL-14): 0219 retires v1 of the topic knowledge read
      // from every role (v2, v1's row plus the formation keyset cursor, is the one read path; proven by verify-migration-0219.mjs).
      [KNOWLEDGE, true, (await rows(KEYSET_READ_PROBE))[0].v2 ? [] : ['authenticated']], [CONTEXT, true, (await rows(HYBRID_READ_PROBE))[0].v2 ? [] : ['authenticated']],
      [BACKGROUND, true, ['service_role']], [BACKGROUND_IDS, true, ['service_role']], [BATCH_CORE, true, []],
      // RE-ANCHORED by CROSS-TOPIC-KNOWLEDGE-LINKS-01 (migration 0215, 2026-12-05): 0215 retires v1 of the supply from every
      // role (v2, the same law for one to 384 Readings, is the one supply path; 0215's own verifier proves it).
      [SUPPLY, true, (await rows(ADAPTIVE_READ_PROBE))[0].v3 ? [] : ['service_role']], [PROPOSE, true, ['service_role']], [PERSIST_REL, true, []], [GEN_WRAPPER, true, ['service_role']],
    ];
    for (const [fn, definer, granted] of expected) {
      const [p] = await rows('SELECT pg_get_userbyid(proowner) AS owner, prosecdef AS definer, proconfig AS config FROM pg_proc WHERE oid = $1::regprocedure', [fn]);
      // The alias keeps 0208's own lock_timeout (the rename gives way first in any wait cycle); every other function carries none.
      assert.deepEqual([p.owner, p.definer, p.config], ['postgres', definer, fn === ALIAS ? ['search_path=""', 'lock_timeout=500ms'] : ['search_path=""']], fn);
      for (const role of ['anon', 'authenticated', 'service_role']) {
        const [{ ok }] = await rows("SELECT has_function_privilege($1, $2, 'EXECUTE') AS ok", [role, fn]);
        assert.equal(ok, granted.includes(role), `${role} on ${fn}`);
      }
    }
    const [{ v1, v2 }] = await rows('SELECT pg_get_function_result($1::regprocedure) AS v1, pg_get_function_result($2::regprocedure) AS v2', [LIVE1, LIVE2]);
    assert.equal(v2, v1.replace(/\)$/u, ', world_version bigint)'), 'live state v2 is v1 plus one column');
    const [{ d1, d2 }] = await rows('SELECT pg_get_function_result($1::regprocedure) AS d1, pg_get_function_result($2::regprocedure) AS d2', [DISAGREE1, DISAGREE2]);
    assert.equal(d2, d1, 'the v2 correction answers v1\'s exact row');
  });
  await report.section('K0c the redefined statements in place: the batch core is 0150\'s statement with exactly the one widened predicate; 0032\'s pins kept', async () => {
    await owner();
    const derived = batchCoreFrom0150();
    assert.ok(MIGRATION_0213.includes(derived), '0213 writes the re-derived batch core verbatim');
    const [{ src }] = await rows('SELECT prosrc AS src FROM pg_proc WHERE oid = $1::regprocedure', [BATCH_CORE]);
    const body = derived.slice(derived.indexOf('$$') + 2, derived.lastIndexOf('$$'));
    assert.equal(src, body, 'the deployed batch core is the derived body');
    assert.equal((src.match(/reading_in_session_context_v1/gu) ?? []).length, 1);
    const [{ background }] = await rows('SELECT pg_get_functiondef($1::regprocedure) AS background', [BACKGROUND]);
    assert.match(background, /apply_hypothesis_evidence_update_core_v1/u);
    assert.match(background, /CONVERSATION_SESSION:'\s*\|\|\s*p_session_id::text/u, '0032: the background target is bound to the conversation-session scope');
    assert.doesNotMatch(background, /auth\.uid|set_config|request\.jwt|jwt\.claims|conversation_sessions/u, '0032: no JWT, no Session state');
    assert.match(background, /record_thread_reading_appearance_v1/u, 'a cross-conversation growth appears in this Session');
    for (const [fn, marker] of [[UNDERSTAND, 'CTKL-01 (0213)'], [SERVER_READ, 'anchor_world_version'], [ALIAS, 'CTKL-01 (0213)']]) {
      const [{ s }] = await rows('SELECT prosrc AS s FROM pg_proc WHERE oid = $1::regprocedure', [fn]);
      assert.ok(s.includes(marker), `${fn} carries ${marker}`);
    }
    const [{ writer }] = await rows('SELECT prosrc AS writer FROM pg_proc WHERE oid = $1::regprocedure', [UNDERSTAND]);
    assert.equal((writer.match(/historical_capture_begin_v1/gu) ?? []).length, 1, 'one capture, after the deltas are known');
    assert.ok(writer.indexOf("RETURN 'ALREADY_RECORDED'") < writer.indexOf('historical_capture_begin_v1'), 'nothing to write: no capture, no revision');
  });
  await report.section('K0d Step B: the three new relations (owner, RLS, no role privilege, erasure registry, cascades) and the reliance leaf (parse-once plpgsql, STABLE, the caller\'s rights, the 0186 law)', async () => {
    await owner();
    for (const t of STEP_B_TABLES) {
      const [c] = await rows('SELECT relrowsecurity AS rls, pg_get_userbyid(relowner) AS owner FROM pg_class WHERE oid = $1::regclass', [t]);
      assert.deepEqual([c.rls, c.owner], [true, 'postgres'], t);
      for (const role of ['anon', 'authenticated', 'service_role']) {
        for (const priv of ['SELECT', 'INSERT', 'UPDATE', 'DELETE']) {
          const [{ ok }] = await rows('SELECT has_table_privilege($1, $2, $3) AS ok', [role, t, priv]);
          assert.equal(ok, false, `${role} ${priv} on ${t}`);
        }
      }
      const [{ n }] = await rows("SELECT count(*)::int AS n FROM account_erasure_private.coverage_registry WHERE relation = $1::regclass::text AND coverage = 'ACCOUNT_CASCADE'", [t]);
      assert.equal(n, 1, `${t} is registered ACCOUNT_CASCADE`);
      const fks = await rows('SELECT confrelid::regclass::text AS target, confdeltype AS on_delete FROM pg_constraint WHERE conrelid = $1::regclass AND contype = \'f\' ORDER BY 1', [t]);
      assert.ok(fks.length >= 2 && fks.every((k) => k.on_delete === 'c'), `${t}: every reference cascades (${JSON.stringify(fks)})`);
      assert.ok(fks.some((k) => k.target === 'users'), `${t} references the account`);
    }
    const [leaf] = await rows('SELECT l.lanname AS lang, p.provolatile AS volatility, p.prosecdef AS definer, p.proconfig AS config, p.prosrc AS src FROM pg_proc p JOIN pg_language l ON l.oid = p.prolang WHERE p.oid = $1::regprocedure', [L1]);
    assert.deepEqual([leaf.lang, leaf.volatility, leaf.definer, leaf.config], ['plpgsql', 's', false, ['search_path=""']], 'the reliance leaf: parse-once, STABLE, the caller\'s rights (0186\'s posture)');
    assert.equal((leaf.src.match(/personal_evidence_memory_id_v1\(/gu) ?? []).length, 1, 'the evidence link is parsed exactly once per call');
    const order = ['WITHDRAWN', 'CORRECTED', 'NOT_SELF', 'UNATTRIBUTED', 'LAPSED', 'CURRENT'].map((st) => before0315Standing(leaf.src).indexOf(`THEN '${st}'`)).concat(before0315Standing(leaf.src).indexOf("ELSE 'OTHER'")); // (0315; declared)
    assert.ok(order.every((i, k) => i >= 0 && (k === 0 || i > order[k - 1])), `the 0186 standings in the 0186 order (${order})`);
    for (const [fn, marker] of [[IN_CONTEXT, 'conversation_turn_reading_supplies'], [BACKGROUND_IDS, 'LIMIT 32'], [GEN_WRAPPER, 'persist_authorized_reading_relationships_v1'], [GEN_WRAPPER, 'persist_authorized_subject_groundings_v1'], [KNOWLEDGE, 'relatedReadingIds']]) {
      const [{ src }] = await rows('SELECT prosrc AS src FROM pg_proc WHERE oid = $1::regprocedure', [fn]);
      assert.ok(src.includes(marker), `${fn} carries ${marker}`);
    }
  });
}

// ------------------------------------------------------------------ behaviour
async function verifyBehaviour(report) {
  await owner();
  await q('BEGIN');
  try {
    await report.isolated('S1 the semantic revision: exactly one per RECORDED write, stamped as the anchor at the Live Head; none for ALREADY_RECORDED or a refusal; names and renames too', async () => {
      const user = await human();
      const stranger = await human();
      const session = await newSession(user);
      const [u1, u2, u3] = await units(user, session, 3);
      const cafe = await thread(user, session, u1, 'الكافيه');
      const menu = await thread(user, session, u2, 'المنيو');
      const strangerSession = await newSession(stranger);
      await units(stranger, strangerSession, 1);
      const v0 = await worldVersion(user);
      const s0 = await worldVersion(stranger);
      assert.deepEqual(await liveState2(user, session), { session_id: session, live_head: 3, live_focus_kind: 'NONE', live_focus_ref: null, live_focus_sp: null, world_version: String(v0) });
      // A relation and a name in ONE judgement: one revision.
      assert.equal(await understand(user, menu, [[cafe, 'PART_OF']], { session, sp: u3.sp }, 'منيو الكافيه'), 'RECORDED');
      assert.equal(await worldVersion(user), v0 + 1, 'one revision for the whole judgement');
      let [record] = await ledger(user);
      assert.deepEqual([record.anchor_session_id, record.anchor_session_position, record.anchor_wv, record.understood_session_id, record.understood_sp],
        [session, 3, v0 + 1, session, 3], 'anchored at the Live Head of the understood Session, with its own revision');
      assert.ok(record.anchor_seq >= 1, 'a same-SP event of the open head');
      assert.equal(await liveHead(session), 3, 'no position is fabricated by a record');
      assert.equal((await liveState2(user, session)).world_version, String(v0 + 1), 'the temporal snapshot v2 shows the revision');
      await nextTransaction();
      // The same judgement again, from either side: nothing written, nothing advanced.
      assert.equal(await understand(user, menu, [[cafe, 'PART_OF']], { session, sp: u3.sp }), 'ALREADY_RECORDED');
      assert.equal(await understand(user, menu, [[cafe, 'PART_OF']], { session, sp: u3.sp }, 'اسم تاني'), 'ALREADY_RECORDED', 'a later name never wins; nothing is written');
      assert.equal((await rows('SELECT name_text FROM public.conversation_thread_semantic_names WHERE thread_id = $1', [menu]))[0].name_text, 'منيو الكافيه');
      assert.equal(await worldVersion(user), v0 + 1, 'ALREADY_RECORDED spends no revision');
      assert.equal((await ledger(user)).length, 1);
      await nextTransaction();
      // A refused judgement advances nothing (the whole transaction rolls back).
      await refused(() => understand(user, cafe, [[cafe, 'RELATED']], { session, sp: u3.sp }), ['22023'], /THREAD_UNDERSTANDING_INVALID/u);
      await refused(() => understand(user, cafe, [[menu, 'RELATED']], { session, sp: u3.sp + 1 }), ['22023'], /THREAD_UNDERSTANDING_INVALID/u);
      assert.equal(await worldVersion(user), v0 + 1, 'a refusal spends no revision');
      await nextTransaction();
      // The understood position and the anchor are distinct facts: the Live Head moves on, then a judgement about an
      // earlier position is recorded - anchored where ANDEEL actually held it.
      const [u4, u5] = await units(user, session, 2);
      assert.equal(await understand(user, menu, [[cafe, 'RELATED']], { session, sp: u4.sp }), 'RECORDED');
      [, record] = await ledger(user);
      assert.deepEqual([record.understood_sp, record.anchor_session_position, record.anchor_wv], [u4.sp, u5.sp, v0 + 2], 'understood at 4, held from 5');
      await nextTransaction();
      // A rename: a world-only revision (no Session anchor on anything; the alias row is the same as before).
      const before = (await liveState2(user, session)).world_version;
      const [aliasRow] = await rt.call(user, ALIAS, [cafe, '  الكافيه   بتاعي ']);
      assert.deepEqual([aliasRow.thread_id, aliasRow.alias], [cafe, 'الكافيه بتاعي']);
      assert.equal(await worldVersion(user), Number(before) + 1, 'a rename is one revision');
      assert.equal(await liveHead(session), 5, 'and no position');
      await nextTransaction();
      // Another person's world is untouched by any of it; a stranger's alias on this topic is refused as before.
      assert.equal(await worldVersion(stranger), s0);
      assert.equal((await liveState2(stranger, strangerSession)).world_version, String(s0));
      await refused(() => rt.call(stranger, ALIAS, [cafe, 'x']), ['42501'], /FORBIDDEN/u);
      assert.deepEqual(await rt.call(user, LIVE2, [strangerSession]), [], 'the Session of another person is invisible, as in v1');
      await refused(async () => { await asRole('anon'); await q(`SELECT * FROM ${bare(LIVE2)}($1)`, [session]); }, ['42501']);
    });

    await report.isolated('S2a the relation law: anchored records progressively at the Live Head (each position its own); a record after the head moved on is known only from its anchor (INTEL-10)', async () => {
      const A = await human();
      const conv = await rt.provisionConversation(A, { turns: 2, unitsPerTurn: 1 });
      await owner();
      const base = conv.baseline;
      const [p1, p2] = conv.units;
      const garden = await thread(A, conv.session, p1, 'الجنينة', { worldVersion: base + 1 });
      const house = await thread(A, conv.session, p2, 'البيت', { worldVersion: base + 2 });
      const p3 = await rt.commitMessage(A, conv);
      assert.equal(await relate(A, house, garden, 'RELATED', { session: conv.session, sp: p3.sp }), 'RECORDED');
      await nextTransaction();
      const p4 = await rt.commitMessage(A, conv);
      const roses = await thread(A, conv.session, p4, 'الورد', { worldVersion: await worldVersion(A) });
      assert.equal(await relate(A, roses, garden, 'PART_OF', { session: conv.session, sp: p4.sp }), 'RECORDED');
      await nextTransaction();
      const p5 = await rt.commitMessage(A, conv);
      assert.equal(await relate(A, house, garden, 'CONTAINS', { session: conv.session, sp: p5.sp }), 'RECORDED');
      await nextTransaction();
      const p6 = await rt.commitMessage(A, conv);
      assert.equal(await relate(A, roses, garden, 'NOT_RELATED', { session: conv.session, sp: p6.sp }), 'RECORDED');
      await nextTransaction();
      const seen = [];
      for (const tc of [1, 2, 3, 4, 5, 6]) seen.push(await relationsAt(A, conv.session, tc));
      assert.deepEqual(seen, [
        [], [], [pair(house, garden, 'RELATED')],
        sortPairs([pair(house, garden, 'RELATED'), pair(roses, garden, 'PART_OF')]),
        sortPairs([pair(house, garden, 'CONTAINS'), pair(roses, garden, 'PART_OF')]),
        [pair(house, garden, 'CONTAINS')],
      ], 'nothing before it was understood; each position keeps its own; the correction and the withdrawal in place');
      // INTEL-10: with the head at 6, a judgement ABOUT position 3 (the house and the garden were merely related, not
      // one inside the other) is held from 6 - positions 3, 4 and 5 are sealed and keep what was known then.
      assert.equal(await relate(A, house, garden, 'RELATED', { session: conv.session, sp: 3 }), 'RECORDED');
      await nextTransaction();
      const last = (await ledger(A)).at(-1);
      assert.deepEqual([last.understood_sp, last.anchor_session_position], [3, 6], 'understood at 3, held from 6');
      const after = [];
      for (const tc of [1, 2, 3, 4, 5, 6]) after.push(await relationsAt(A, conv.session, tc));
      assert.deepEqual(after.slice(0, 5), seen.slice(0, 5), 'the sealed positions are what they were');
      assert.deepEqual(after[5], [pair(house, garden, 'RELATED')], 'the open head knows it');
      assert.deepEqual(await relationsNow(A), [pair(house, garden, 'RELATED')], 'and so does the current world');
      // The server rule agrees position by position (the one source both reads wrap).
      assert.deepEqual(sortPairs(await serverRelationsAt(A, [garden, house, roses], conv.session, 4)), sortPairs([pair(house, garden, 'RELATED'), pair(roses, garden, 'PART_OF')]));
    });

    await report.isolated('S2b a legacy record keeps 0210\'s law; the latest record by commit order wins; a later Session inherits by baseline, an earlier open Session by its own events only', async () => {
      const A = await human();
      const conv = await rt.provisionConversation(A, { turns: 3, unitsPerTurn: 1 });
      await owner();
      const base = conv.baseline;
      const [p1, p2, p3] = conv.units;
      const garden = await thread(A, conv.session, p1, 'الجنينة', { worldVersion: base + 1 });
      const house = await thread(A, conv.session, p2, 'البيت', { worldVersion: base + 2 });
      // A record written before this migration: no anchor. 0210's commit-instant law decides it (understood_sp <= TC).
      const [low, high] = garden < house ? [garden, house] : [house, garden];
      await rt.asReplica(async () => {
        await q(`INSERT INTO ${LEDGER} (thread_id, related_thread_id, user_id, relation, understood_session_id, understood_sp, prompt_version, created_at)
                 VALUES ($1, $2, $3, 'RELATED', $4, $5, $6, clock_timestamp() - interval '1 hour')`, [low, high, A, conv.session, p2.sp, FOCUS]);
      });
      await owner();
      assert.deepEqual([await relationsAt(A, conv.session, 1), await relationsAt(A, conv.session, 2), await relationsAt(A, conv.session, 3)],
        [[], [pair(house, garden, 'RELATED')], [pair(house, garden, 'RELATED')]], 'the legacy record: known from the position it was understood at');
      // An earlier open Session of the person (its baseline cut before any of this) and a later one (cut after).
      const earlier = await rt.provisionConversation(A, { turns: 1, unitsPerTurn: 1 });
      await owner();
      await rt.asReplica(async () => { await q('UPDATE public.session_historical_baselines SET baseline_world_version = $2 WHERE session_id = $1', [earlier.session, base]); });
      await owner();
      // The correction, anchored (the head of the conversation is 3).
      assert.equal(await relate(A, house, garden, 'PART_OF', { session: conv.session, sp: p3.sp }), 'RECORDED');
      await nextTransaction();
      const [legacy, anchored] = await ledger(A);
      assert.equal(legacy.anchor_wv, null);
      assert.ok(anchored.anchor_wv > 0);
      assert.deepEqual(await relationsNow(A), [pair(house, garden, 'PART_OF')], 'the anchored record is the later one by commit order');
      assert.deepEqual(await relationsAt(A, conv.session, 2), [pair(house, garden, 'RELATED')], 'at 2 the legacy record is the only one known');
      assert.deepEqual(await relationsAt(A, conv.session, 3), [pair(house, garden, 'PART_OF')], 'at 3 the correction is known (its anchor)');
      const later = await rt.provisionConversation(A, { turns: 1, unitsPerTurn: 1 });
      await owner();
      assert.ok(later.baseline >= anchored.anchor_wv, 'the later conversation\'s baseline includes the correction');
      // The projection names only the Threads it discloses: the server rule decides what is KNOWN there.
      // (Compared in the stored orientation: the ledger keeps a pair lower-id-first, so the kind depends on the ids drawn.)
      assert.deepEqual(await serverRelationsAt(A, [garden, house], later.session, 1), [pair(house, garden, 'PART_OF')], 'inherited by baseline');
      assert.deepEqual(await serverRelationsAt(A, [garden, house], earlier.session, 1), [pair(house, garden, 'RELATED')],
        'the earlier open Session knows the legacy record (0210\'s law) and never the anchored one: not its event, above its baseline');
      // A legacy pair corrected twice: the higher commit order wins among anchored records.
      await units(A, conv.session, 0);
      const p4 = await rt.commitMessage(A, conv);
      assert.equal(await relate(A, house, garden, 'RELATED', { session: conv.session, sp: p4.sp }), 'RECORDED');
      await nextTransaction();
      assert.deepEqual(await relationsNow(A), [pair(house, garden, 'RELATED')]);
      assert.deepEqual(await relationsAt(A, conv.session, 3), [pair(house, garden, 'PART_OF')], 'position 3 keeps its own');
      // Isolation and the projection's refusals are the 0211 ones, unchanged.
      assert.deepEqual(await relationsNow(await human()), []);
      await refused(() => rt.call(A, READ, [conv.session, 9]), ['22023', 'P0001'], /SESSION_POSITION_NOT_ADDRESSABLE/u);
    });

    await report.isolated('S2c the Replay moment read v3 never moves: not for a later understanding, not for one recorded about a sealed position after the head moved on', async () => {
      const A = await human();
      const conv = await rt.provisionConversation(A, { turns: 2, unitsPerTurn: 1 });
      await owner();
      const base = conv.baseline;
      const garden = await thread(A, conv.session, conv.units[0], 'الجنينة', { worldVersion: base + 1 });
      const house = await thread(A, conv.session, conv.units[1], 'البيت', { worldVersion: base + 2 });
      const m3 = await rt.commitMessage(A, conv);
      assert.equal(await relate(A, house, garden, 'RELATED', { session: conv.session, sp: m3.sp }), 'RECORDED');
      await nextTransaction();
      const m4 = await rt.commitMessage(A, conv);
      assert.equal(await relate(A, house, garden, 'PART_OF', { session: conv.session, sp: m4.sp }), 'RECORDED');
      await nextTransaction();
      await rt.commitMessage(A, conv);
      await rt.setGate();
      const r = await rt.bringTo(A, conv, 'FINALIZED', { first: 1, last: 4 });
      const read = async (ordinal) => (await rt.call(A, MOMENT3, [r.replay, r.version, ordinal]))[0];
      const seen = [];
      for (let ordinal = 1; ordinal <= 4; ordinal += 1) {
        const v3 = await read(ordinal);
        assert.equal(v3.outcome, 'AVAILABLE');
        seen.push([v3.tc, v3.thread_relations]);
      }
      assert.deepEqual(seen, [[1, []], [2, []], [3, [pair(house, garden, 'RELATED')]], [4, [pair(house, garden, 'PART_OF')]]]);
      // Understood again at the open head, and understood again ABOUT position 3: every sealed moment keeps what it knew.
      assert.equal(await relate(A, house, garden, 'NOT_RELATED', { session: conv.session, sp: conv.liveHead }), 'RECORDED');
      await nextTransaction();
      assert.equal(await relate(A, house, garden, 'CONTAINS', { session: conv.session, sp: 3 }), 'RECORDED');
      await nextTransaction();
      for (let ordinal = 1; ordinal <= 4; ordinal += 1) {
        assert.deepEqual((await read(ordinal)).thread_relations, seen[ordinal - 1][1], `moment ${ordinal} is immutable`);
      }
      assert.deepEqual(await relationsNow(A), [pair(house, garden, 'CONTAINS')], 'the present knows the latest judgement');
      const B = await human();
      assert.ok((await rt.call(B, MOMENT3, [r.replay, r.version, 3])).every((x) => x.outcome !== 'AVAILABLE'));
    });

    await report.isolated('S3 INTEL-09: the correction from inside an open Session is that Session\'s event at its Live Head; v1 stays world-only; no anchor without a legitimate connection', async () => {
      const A = await human();
      // The earlier open Session: its baseline is cut before the Reading exists, so it never knows the Reading.
      const other = await rt.provisionConversation(A, { turns: 1, unitsPerTurn: 1 });
      await owner();
      const conv = await rt.provisionConversation(A, { turns: 3, unitsPerTurn: 1 });
      await owner();
      // The Reading becomes ACTIVE in `conv`, as a captured step of that Session (the owner's lifecycle core).
      await q(`SELECT * FROM public.historical_capture_begin_v1($1, $2, false)`, [A, conv.session]);
      const h = await reading(A, scopeOf(conv.session), { status: 'CANDIDATE' });
      await q('SELECT 1 FROM public.transition_hypothesis_core_v1($1, $2, 1, $3, $4)', [A, h, 'ACTIVE', 'AUTHENTICATED_TRANSITION']);
      await nextTransaction();
      const p4 = await rt.commitMessage(A, conv);
      assert.equal(readingAt(await project(A, conv.session, 4), h)?.statusAtTc, 'ACTIVE');
      // The correction, from inside the open Session.
      const [row] = await rt.call(A, DISAGREE2, [randomUUID(), h, 2, conv.session]);
      assert.equal(row.outcome, 'RECORDED');
      assert.deepEqual([row.contested_version, row.reevaluated_version], [2, 3]);
      assert.ok(typeof row.confidence_evaluation_id === 'string');
      await nextTransaction();
      const events = await readingEvents(h);
      const mixed = events.find((e) => e.to_status === 'MIXED');
      assert.deepEqual([mixed.event_kind, mixed.session_id, mixed.session_position], ['STATUS_TRANSITION', conv.session, p4.sp], 'an event of THAT Session at its Live Head');
      assert.ok(mixed.seq >= 1, 'a same-SP event');
      assert.equal(readingAt(await project(A, conv.session, p4.sp), h)?.statusAtTc, 'MIXED', 'disclosed at the Live Head');
      assert.equal(readingAt(await project(A, conv.session, 3), h)?.statusAtTc, 'ACTIVE', 'no hindsight at an earlier position');
      assert.equal(readingAt(await project(A, other.session, 1), h), null, 'the earlier open Session never knows the Reading');
      const laterSession = await rt.provisionConversation(A, { turns: 1, unitsPerTurn: 1 });
      await owner();
      assert.equal(readingAt(await project(A, laterSession.session, 1), h)?.statusAtTc, 'MIXED', 'a later Session inherits the corrected state by baseline');
      // The admitted v1 path (an older client, or no open Session): world-only, as before.
      await q('SELECT * FROM public.historical_capture_begin_v1($1, $2, false)', [A, conv.session]);
      const h2 = await reading(A, scopeOf(conv.session), { status: 'ACTIVE' });
      await nextTransaction();
      assert.equal((await rt.call(A, DISAGREE1, [randomUUID(), h2, 1]))[0].outcome, 'RECORDED');
      await nextTransaction();
      const mixed2 = (await readingEvents(h2)).find((e) => e.to_status === 'MIXED');
      assert.deepEqual([mixed2.session_id, mixed2.session_position], [null, null], 'v1 anchors to no Session');
      // Refusals: a closed Session, another person's Session, a Session that does not know the Reading, no Session, no caller.
      await q('SELECT * FROM public.historical_capture_begin_v1($1, $2, false)', [A, conv.session]);
      const h3 = await reading(A, scopeOf(conv.session), { status: 'ACTIVE' });
      await nextTransaction();
      await refused(() => rt.call(A, DISAGREE2, [randomUUID(), h3, 1, other.session]), ['22023'], /UNDERSTANDING_SESSION_ANCHOR_INVALID.*does not know/su);
      const closed = await newSession(A);
      await units(A, closed, 1);
      await q('UPDATE public.conversation_sessions SET closed_at = clock_timestamp(), status = \'CLOSED\' WHERE id = $1', [closed]);
      await refused(() => rt.call(A, DISAGREE2, [randomUUID(), h3, 1, closed]), ['22023'], /UNDERSTANDING_SESSION_ANCHOR_INVALID/u);
      const B = await human();
      const theirs = await rt.provisionConversation(B, { turns: 1, unitsPerTurn: 1 });
      await owner();
      await refused(() => rt.call(A, DISAGREE2, [randomUUID(), h3, 1, theirs.session]), ['22023'], /UNDERSTANDING_SESSION_ANCHOR_INVALID/u);
      await refused(() => rt.call(B, DISAGREE2, [randomUUID(), h3, 1, theirs.session]), ['22023'], /UNDERSTANDING_SESSION_ANCHOR_INVALID/u, 'another person: the Reading is not theirs to anchor');
      await refused(() => rt.call(A, DISAGREE2, [randomUUID(), h3, 1, null]), ['22023'], /UNDERSTANDING_SESSION_ANCHOR_INVALID/u);
      await refused(async () => { await asRole('authenticated'); await q(`SELECT * FROM ${bare(DISAGREE2)}($1, $2, 1, $3)`, [randomUUID(), h3, conv.session]); }, ['42501']);
      assert.equal((await readingEvents(h3)).length, 1, 'a refusal records nothing');
      assert.equal((await rt.call(A, DISAGREE2, [randomUUID(), h3, 1, conv.session]))[0].outcome, 'RECORDED', 'the legitimate anchor succeeds');
      await nextTransaction();
      const viaV2 = (await rt.call(A, DISAGREE2, [randomUUID(), h3, 1, conv.session]))[0].outcome;
      await nextTransaction();
      const viaV1 = (await rt.call(A, DISAGREE1, [randomUUID(), h3, 1]))[0].outcome;
      assert.equal(viaV2, viaV1, 'a stale re-correction: v1 and v2 answer alike');
      assert.ok(['STALE', 'ALREADY_UNDER_REVIEW'].includes(viaV2), viaV2);
    });

    await report.isolated('S4 PG-02 inside the Session\'s own execution (v2): the detachment is that Session\'s event; world-only without an owning execution', async () => {
      const A = await human();
      const conv = await rt.provisionConversation(A, { turns: 2, unitsPerTurn: 1 });
      await owner();
      const m1 = await memory(A, 'بحب القهوة الصبح');
      const m2 = await memory(A, 'بنام متأخر');
      await q('SELECT * FROM public.historical_capture_begin_v1($1, $2, false)', [A, conv.session]);
      const h1 = await reading(A, scopeOf(conv.session), { supporting: [`memory:${m1}`] });
      await nextTransaction();
      const h2 = await reading(A, 'verifier-0213 world scope', { supporting: [`memory:${m2}`] });
      await nextTransaction();
      const p3 = await rt.commitMessage(A, conv);
      const turn = conv.units.at(-1).turn;
      const exec = await execution(A, conv.session, turn);
      await forget(A, m1);
      await nextTransaction();
      await asRole('service_role');
      const [{ n }] = await rows(`SELECT ${bare(PG02_2)}($1, $2, 32) AS n`, [A, turn]);
      await owner();
      assert.equal(n, 1);
      await nextTransaction();
      const advanced = (await readingEvents(h1)).find((e) => e.event_kind === 'VERSION_ADVANCED');
      assert.deepEqual([advanced.session_id, advanced.session_position], [conv.session, p3.sp], 'disclosed in the Session whose execution it is');
      assert.equal(readingAt(await project(A, conv.session, p3.sp), h1)?.versionAtTc, 2);
      assert.equal(readingAt(await project(A, conv.session, 2), h1)?.versionAtTc, 1, 'not at an earlier position');
      // No owning execution for the turn: world-only (the v1 behaviour, kept honest).
      await forget(A, m2);
      await nextTransaction();
      await asRole('service_role');
      const [{ n: n2 }] = await rows(`SELECT ${bare(PG02_2)}($1, $2, 32) AS n`, [A, randomUUID()]);
      await owner();
      assert.equal(n2, 1);
      const advanced2 = (await readingEvents(h2)).find((e) => e.event_kind === 'VERSION_ADVANCED');
      assert.deepEqual([advanced2.session_id, advanced2.session_position], [null, null]);
      assert.ok(exec);
      await refused(async () => { await asRole('service_role'); await q(`SELECT ${bare(PG02_2)}(NULL, $1, 32)`, [turn]); }, ['22023']);
      await refused(async () => { await asRole('authenticated', A); await q(`SELECT ${bare(PG02_2)}($1, $2, 32)`, [A, turn]); }, ['42501']);
    });

    await report.isolated('S5 E-C: one topic\'s accumulated knowledge across conversations; the reliance gate; bounded pages; nothing of another person', async () => {
      const A = await human();
      const s1 = await rt.provisionConversation(A, { turns: 2, unitsPerTurn: 1 });
      await owner();
      const X = await thread(A, s1.session, s1.units[0], 'الشغل', { worldVersion: s1.baseline + 1 });
      const Y = await thread(A, s1.session, s1.units[1], 'النوم', { worldVersion: s1.baseline + 2 });
      const m = await memory(A, 'بشتغل لحد الفجر');
      await q('SELECT * FROM public.historical_capture_begin_v1($1, $2, false)', [A, s1.session]);
      const r1 = await reading(A, scopeOf(s1.session), { supporting: [`memory:${m}`], statement: 'You work late when a deadline nears.' });
      const ctx1 = (await rows('SELECT * FROM public.historical_capture_context_v1($1)', [A]))[0];
      await bind(A, s1.session, X, r1, ctx1.session_position, ctx1.same_sp_event_sequence, ctx1.world_version);
      await nextTransaction();
      assert.equal(await relate(A, Y, X, 'RELATED', { session: s1.session, sp: 2 }), 'RECORDED');
      await nextTransaction();
      const s2 = await rt.provisionConversation(A, { turns: 1, unitsPerTurn: 1 });
      await owner();
      await continueThread(A, s2.session, s2.units[0], X);
      await q('SELECT * FROM public.historical_capture_begin_v1($1, $2, false)', [A, s2.session]);
      const r2 = await reading(A, scopeOf(s2.session), { statement: 'Mornings are hard after a late night.' });
      const ctx2 = (await rows('SELECT * FROM public.historical_capture_context_v1($1)', [A]))[0];
      await bind(A, s2.session, X, r2, ctx2.session_position, ctx2.same_sp_event_sequence, ctx2.world_version);
      await nextTransaction();
      // The reader's contest on r1, an exact-version Confidence on r2, an open gap about r1.
      assert.equal((await rt.call(A, DISAGREE2, [randomUUID(), r1, 1, s1.session]))[0].outcome, 'RECORDED');
      await nextTransaction();
      await q(`INSERT INTO public.confidence_evaluations (id, user_id, target_id, target_type, target_version, version, lifecycle_state, numeric_score, confidence_band, calibration_state,
                 stability, supporting_evidence_ids, contradicting_evidence_ids, assumptions, alternative_hypothesis_ids, missing_information_codes, policy_version, provenance)
               VALUES ($1, $2, $3, 'HYPOTHESIS', 1, 1, 'EVALUATED', NULL, NULL, 'UNCALIBRATED', 'UNASSESSED', '{}', '{}', ARRAY['An assumption.'], $4, $5, 'confidence-foundation-v1', 'QANDEEL_CONFIDENCE_RUNTIME')`,
      [randomUUID(), A, r2, [r1], ['UNVERIFIED_ASSUMPTIONS']]);
      await q(`INSERT INTO public.information_gaps (id, user_id, information_needed, why_it_matters, related_hypothesis_ids, user_answerability, status, version, provenance, open_epoch)
               VALUES ($1, $2, 'Whether the deadline is weekly.', 'It decides the pattern.', $3, 'UNASSESSED', 'OPEN', 1, 'QANDEEL_QUESTION_RUNTIME', 1)`, [randomUUID(), A, [r1]]);
      const page = async (limit, offset, who = A) => (await knowledgeV1(who, [X, limit, offset]))[0];
      evidence.threadKnowledgePage32 = await timed(20, () => page(32, 0));
      const k = await page(32, 0);
      assert.deepEqual(k.thread.name, { text: 'الشغل', source: 'GROUNDING_WORDING' });
      assert.deepEqual(k.thread.origin, { sessionId: s1.session, sp: 1 });
      assert.deepEqual(k.sessions.map((s) => [s.sessionId, s.firstSp, s.lastSp]).sort(), [[s1.session, 2, 2], [s2.session, 1, 1]].sort(), 'the conversations it grew in (one fixture transaction: both began at the same instant)');
      assert.deepEqual(k.relations, [pair(Y, X, 'RELATED')]);
      assert.equal(k.reading_count, 2);
      const byId = Object.fromEntries(k.readings.map((r) => [r.id, r]));
      assert.deepEqual(k.readings.map((r) => r.id), [r2, r1].sort((a, b) => (byId[a].lastRevised < byId[b].lastRevised ? 1 : byId[a].lastRevised > byId[b].lastRevised ? -1 : a < b ? -1 : 1)), 'most recently revised first');
      const one = byId[r1];
      assert.deepEqual([one.status, one.version, one.evidenceChange, one.statement], ['MIXED', 2, 'NONE', 'You work late when a deadline nears.']);
      assert.deepEqual(one.appearances, [{ sessionId: s1.session, boundSp: 2, at: one.appearances[0].at }]);
      assert.deepEqual(one.lineage.map((e) => [e.kind, e.sessionId, e.sp]), [['CREATED', s1.session, 2], ['STATUS_TRANSITION', s1.session, 2]]);
      assert.deepEqual(one.evidence, [{ id: `memory:${m}`, role: 'SUPPORTING', standing: 'CURRENT' }]);
      assert.deepEqual(one.contests.map((c) => [c.contestedVersion, c.lifecycle]), [[1, 'UNDER_REVIEW']]);
      assert.equal(one.confidence, null, 'no exact-version evaluation for version 2');
      assert.deepEqual(one.openGaps.map((g) => g.informationNeeded), ['Whether the deadline is weekly.']);
      const two = byId[r2];
      assert.deepEqual([two.appearances.map((a) => a.sessionId), two.confidence.targetVersion, two.confidence.missingInformationCodes, two.confidence.alternativeHypothesisIds],
        [[s2.session], 1, ['UNVERIFIED_ASSUMPTIONS'], [r1]]);
      // The reliance gate, exactly projection v2's: the Memory forgotten, r1's words are withheld, its facts stay.
      await forget(A, m);
      await nextTransaction();
      const gated = (await page(32, 0)).readings.find((r) => r.id === r1);
      assert.deepEqual([gated.evidenceChange, gated.statement, gated.assumptions, gated.openGaps[0].informationNeeded, gated.evidence[0].standing],
        ['NO_REMAINING_SUPPORT', null, [], null, 'WITHDRAWN'], 'its only support forgotten: no remaining support, the words withheld, the link standing WITHDRAWN');
      assert.deepEqual([gated.status, gated.version, gated.lineage.length], ['MIXED', 2, 2], 'what is not words stays');
      // Pages: the total is the whole, the page is the slice.
      const first = await page(1, 0);
      const second = await page(1, 1);
      assert.deepEqual([first.reading_count, first.readings.length, second.reading_count, second.readings.length], [2, 1, 2, 1]);
      assert.deepEqual([first.readings[0].id, second.readings[0].id], k.readings.map((r) => r.id));
      assert.deepEqual((await page(5, 2)).readings, []);
      // Refusals and isolation.
      const B = await human();
      await refused(() => page(32, 0, B), ['42501'], /FORBIDDEN/u);
      const unplaced = await thread(A, s1.session, await rt.commitMessage(A, s1), 'السفر', { home: false });
      await refused(() => knowledgeV1(A, [unplaced, 32, 0]), ['42501'], /FORBIDDEN/u);
      for (const [limit, offset] of [[0, 0], [65, 0], [32, -1], [null, 0]]) await refused(() => knowledgeV1(A, [X, limit, offset]), ['22023'], /THREAD_KNOWLEDGE_REQUEST_INVALID/u);
      await refused(async () => { await asRole('authenticated'); await q(`SELECT * FROM ${bare(KNOWLEDGE)}($1, 32, 0)`, [X]); }, ['42501']);
      await refused(async () => { await asRole('anon'); await q(`SELECT * FROM ${bare(KNOWLEDGE)}($1, 32, 0)`, [X]); }, ['42501']);
    });

    await report.isolated('S6 the reply context: recency AND relevance (topic continuity, evidence terms), each with its topic\'s present name and its conversation\'s day', async () => {
      const A = await human();
      const s1 = await rt.provisionConversation(A, { turns: 1, unitsPerTurn: 1 });
      await owner();
      const X = await thread(A, s1.session, s1.units[0], 'المشروع', { worldVersion: s1.baseline + 1 });
      const m = await memory(A, 'بشرب قهوة قبل الشغل');
      await rt.asReplica(async () => { await q("INSERT INTO public.memory_retrieval_terms (memory_id, user_id, term) VALUES ($1, $2, 'قهوه')", [m, A]); });
      await owner();
      await q('SELECT * FROM public.historical_capture_begin_v1($1, $2, false)', [A, s1.session]);
      const old = await reading(A, scopeOf(s1.session), { statement: 'An old reading bound to the project.' });
      const ctx = (await rows('SELECT * FROM public.historical_capture_context_v1($1)', [A]))[0];
      await bind(A, s1.session, X, old, ctx.session_position, ctx.same_sp_event_sequence, ctx.world_version);
      const termed = await reading(A, scopeOf(s1.session), { supporting: [`memory:${m}`], statement: 'An old reading with coffee as evidence.' });
      const plain = await reading(A, scopeOf(s1.session), { statement: 'An old reading nobody asked about.' });
      await nextTransaction();
      await rt.asReplica(async () => { await q("UPDATE public.hypotheses SET updated_at = clock_timestamp() - interval '30 days' WHERE id = ANY($1)", [[old, termed, plain]]); });
      await owner();
      await rt.call(A, ALIAS, [X, 'مشروع التخرج']);
      await nextTransaction();
      for (let i = 0; i < 40; i += 1) await reading(A, 'verifier-0213 recent scope', { statement: `recent ${i}` });
      const s2 = await rt.provisionConversation(A, { turns: 1, unitsPerTurn: 1 });
      await owner();
      await continueThread(A, s2.session, s2.units[0], X);
      // RE-ANCHORED by CROSS-TOPIC-KNOWLEDGE-LINKS-01 (migration 0214, 2026-12-05): once 0214 retires v1 from the client roles,
      // its unchanged body is called by its owner under the person's own claims (auth.uid() is the same person).
      const v1Retired = (await rows(HYBRID_READ_PROBE))[0].v2;
      const read = async (session, terms, recent = 32, relevant = 16, who = A) => {
        if (!v1Retired) return rt.call(who, CONTEXT, [session, terms, recent, relevant]);
        await asRole('postgres', who);
        const out = await rows(`SELECT * FROM ${bare(CONTEXT)}($1, $2, $3, $4)`, [session, terms, recent, relevant]);
        await owner();
        return out;
      };
      const inB = await read(s2.session, ['قهوه', 'شغل']);
      assert.equal(inB.filter((r) => r.selection === 'RECENT').length, 32, 'the recent set is what it was');
      // Performance against the baseline it replaces at reply time: the plain recency list (what listActive reads today).
      evidence.readingContext = {
        baselineRecencyList32: await timed(25, () => rows(
          "SELECT * FROM public.hypotheses WHERE user_id = $1 AND status IN ('CANDIDATE','ACTIVE','SUPPORTED','MIXED','WEAK','REOPENED') ORDER BY updated_at DESC LIMIT 32", [A])),
        groundedContext32plus16: await timed(25, () => read(s2.session, ['قهوه', 'شغل'])),
        recencyOnlyThroughTheNewRead: await timed(25, () => read(null, null)),
      };
      const found = Object.fromEntries(inB.filter((r) => r.selection !== 'RECENT').map((r) => [r.id, r]));
      assert.deepEqual(Object.keys(found).sort(), [old, termed].sort(), 'the old Readings relevant to this turn, and not the one nobody asked about');
      const ymd = (d) => (d instanceof Date ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` : String(d).slice(0, 10));
      assert.deepEqual([found[old].selection, found[old].topic_thread_id, found[old].topic_name, ymd(found[old].conversation_started_on)],
        ['TOPIC_CONTINUITY', X, 'مشروع التخرج', new Date().toISOString().slice(0, 10)], 'the present name of the topic (the alias of the person wins) and the day the conversation began, in UTC (D-CTKL-05: one clock for every date the context carries, whatever time zone the database session runs in)');
      assert.deepEqual([found[termed].selection, found[termed].topic_thread_id], ['EVIDENCE_TERMS', null]);
      assert.deepEqual(Object.keys(inB[0]).sort(), ['assumptions', 'competing_hypothesis_ids', 'contradicting_evidence_ids', 'conversation_started_on', 'created_at', 'disconfirming_conditions', 'domain', 'id', 'origin', 'scope',
        'selection', 'statement', 'status', 'supporting_evidence_ids', 'topic_name', 'topic_thread_id', 'type', 'updated_at', 'user_id', 'version'], 'the repository\'s columns plus the four facets');
      // Controls: no Session and no terms - recency alone, exactly the 32 most recent.
      const bare32 = await read(null, null);
      assert.equal(bare32.length, 32);
      assert.ok(bare32.every((r) => r.selection === 'RECENT') && !bare32.some((r) => [old, termed, plain].includes(r.id)));
      // A Session that never touched the topic: the terms still count, the topic does not.
      const s3 = await rt.provisionConversation(A, { turns: 1, unitsPerTurn: 1 });
      await owner();
      const inC = await read(s3.session, ['قهوه']);
      assert.deepEqual(inC.filter((r) => r.selection !== 'RECENT').map((r) => r.id), [termed]);
      // The relevant bound; the refusals; isolation.
      assert.equal((await read(s2.session, ['قهوه'], 32, 0)).length, 32);
      assert.equal((await read(s2.session, ['قهوه'], 4, 16)).filter((r) => r.selection === 'RECENT').length, 4);
      for (const [session, terms, recent, relevant] of [[s2.session, [], 0, 16], [s2.session, [], 33, 16], [s2.session, [], 32, 17], [s2.session, Array.from({ length: 65 }, (_, i) => `t${i}`), 32, 16]]) {
        await refused(() => read(session, terms, recent, relevant), ['22023'], /READING_CONTEXT_REQUEST_INVALID/u);
      }
      const B = await human();
      await refused(() => read(s2.session, ['قهوه'], 32, 16, B), ['42501'], /FORBIDDEN/u);
      assert.deepEqual(await read(null, ['قهوه'], 32, 16, B), []);
      await refused(async () => { await asRole('anon'); await q(`SELECT * FROM ${bare(CONTEXT)}(NULL, NULL, 32, 16)`); }, ['42501']);
    });

    await report.isolated('S8 D-CTKL-15 the appearance recorder writes at the Session\'s open head only: a sealed position, an uncommitted position, an unreserved sequence and a World version ahead of the clock are refused at the write boundary, not merely detected after the fact', async () => {
      const A = await human();
      const conv = await rt.provisionConversation(A, { turns: 2, unitsPerTurn: 1 }); // head 2
      await owner();
      const X = await thread(A, conv.session, conv.units[0], 'الجنينة', { worldVersion: conv.baseline + 1 });
      await q('SELECT * FROM public.historical_capture_begin_v1($1, $2, false)', [A, conv.session]);
      const h = await reading(A, scopeOf(conv.session), { statement: 'Known at position 2.' });
      const ctx = (await rows('SELECT * FROM public.historical_capture_context_v1($1)', [A]))[0];
      const bound = await bind(A, conv.session, X, h, ctx.session_position, ctx.same_sp_event_sequence, ctx.world_version);
      assert.equal(bound.bound_sp, 2, 'at the open head, from the capture context: recorded');
      await nextTransaction();
      await rt.commitMessage(A, conv); // 3
      const p4 = await rt.commitMessage(A, conv); // 4: positions 1..3 are sealed
      await owner();
      const before2 = await project(A, conv.session, 2);
      // h2 is formed under the Session's capture at the head (as production forms every Reading): known at 4, bound to nothing yet.
      await q('SELECT * FROM public.historical_capture_begin_v1($1, $2, false)', [A, conv.session]);
      const h2 = await reading(A, scopeOf(conv.session), { statement: 'A second Reading, bound to nothing yet.' });
      const ctx4 = (await rows('SELECT * FROM public.historical_capture_context_v1($1)', [A]))[0];
      const wv = Number((await rows('SELECT current_version FROM public.historical_world_semantic_clocks WHERE user_id = $1', [A]))[0].current_version);
      const seq = Number((await rows('SELECT same_sp_event_sequence FROM public.session_semantic_clocks WHERE session_id = $1', [conv.session]))[0].same_sp_event_sequence);
      // Negative controls: the owner role (the only role that can call it) asks for a SEALED position (2), an UNCOMMITTED
      // position (head + 1), a same-SP sequence the clock has not reserved, and a World version ahead of the clock.
      await refused(() => bind(A, conv.session, X, h2, 2, 1, wv), ['55000']);
      await refused(() => bind(A, conv.session, X, h2, p4.sp + 1, 1, wv), ['55000']);
      await refused(() => bind(A, conv.session, X, h2, p4.sp, seq + 7, wv), ['55000']);
      await refused(() => bind(A, conv.session, X, h2, p4.sp, 1, wv + 50), ['55000']);
      await owner();
      assert.equal((await rows('SELECT count(*)::int AS n FROM public.thread_reading_bindings WHERE hypothesis_id = $1', [h2]))[0].n, 0, 'nothing was written');
      const families = ({ revision, live_head, ...rest }) => rest; // the revision token follows the person's World clock by design
      assert.deepEqual(families(await project(A, conv.session, 2)), families(before2), 'the sealed position families are byte-identical: prevented, not detected');
      // The idempotent answer for an EXISTING open appearance is unchanged (it writes nothing, whatever the coordinates say).
      const again = await bind(A, conv.session, X, h, 2, 1, wv);
      assert.deepEqual([again.binding_id, again.bound_sp], [bound.binding_id, 2]);
      // The head, from the same capture context every production caller writes from: recorded.
      const ok = await bind(A, conv.session, X, h2, ctx4.session_position, ctx4.same_sp_event_sequence, ctx4.world_version);
      assert.equal(ok.bound_sp, p4.sp);
      await nextTransaction();
      assert.ok((await project(A, conv.session, p4.sp)).thread_reading_appearances.some((a) => a.hypothesisId === h2 && a.threadId === X), 'the head shows the appearance');
      // No application role may call the recorder.
      await refused(async () => { await asRole('service_role'); await q('SELECT * FROM public.record_thread_reading_appearance_v1($1, $2, $3, $4, $5, 1, $6)', [A, conv.session, X, h2, p4.sp, wv]); }, ['42501']);
      await refused(async () => { await asRole('authenticated', A); await q('SELECT * FROM public.record_thread_reading_appearance_v1($1, $2, $3, $4, $5, 1, $6)', [A, conv.session, X, h2, p4.sp, wv]); }, ['42501']);
      await owner();
    });

    await report.isolated('S7 cross-session Reading evolution: a Reading of A, bound to a topic of B, grows in B\'s own execution; B shows it from there, A\'s history never does; out-of-context targets stay rejected', async () => {
      const A = await human();
      const convA = await rt.provisionConversation(A, { turns: 2, unitsPerTurn: 1 });
      await owner();
      const X = await thread(A, convA.session, convA.units[0], 'الشغل', { worldVersion: convA.baseline + 1 });
      await q('SELECT * FROM public.historical_capture_begin_v1($1, $2, false)', [A, convA.session]);
      const rA = await reading(A, scopeOf(convA.session), { statement: 'Formed in conversation A.' });
      const ctxA = (await rows('SELECT * FROM public.historical_capture_context_v1($1)', [A]))[0];
      await bind(A, convA.session, X, rA, ctxA.session_position, ctxA.same_sp_event_sequence, ctxA.world_version);
      const rLoose = await reading(A, scopeOf(convA.session), { statement: 'Formed in A, bound to no topic of B.' });
      await nextTransaction();
      const headA = convA.liveHead;
      const convB = await rt.provisionConversation(A, { turns: 2, unitsPerTurn: 1 });
      await owner();
      await continueThread(A, convB.session, convB.units[1], X);
      // The read the API offers the provider's targets from (§4, service_role): exactly the Readings in B's context that
      // are not B's own - rA (bound to X, which B continues), never rLoose (bound to nothing of B's).
      await asRole('service_role');
      assert.deepEqual((await rows(`SELECT hypothesis_id FROM ${bare(BACKGROUND_IDS)}($1, $2)`, [A, convB.session])).map((r) => r.hypothesis_id), [rA], 'the Readings in B\'s context');
      assert.deepEqual(await rows(`SELECT hypothesis_id FROM ${bare(BACKGROUND_IDS)}($1, $2)`, [A, convA.session]), [], 'A\'s own Readings are A\'s own, not its context');
      await owner();
      // B's own execution: its fresh Memory, the model's authorized association with rA (and, in a second batch, with
      // a Reading of A that is NOT in B's context).
      const B = await human();
      const rTheirs = await reading(B, 'verifier-0213 their scope');
      const p3 = await rt.commitMessage(A, convB);
      p3.turn = convB.units.at(-1).turn;
      await owner();
      const exec = randomUUID();
      await rows('SELECT * FROM public.acquire_post_response_intelligence_execution_v1($1, $2, $3, $4, $5, $6, $7, $8)', [exec, randomUUID(), A, convB.session, p3.turn, '2.0', 'FAST', 'ALLOW']);
      await asRole('service_role');
      assert.equal((await rows('SELECT public.claim_post_response_intelligence_effect_v1($1, $2) AS ok', [exec, 'MEMORY_WRITE']))[0].ok, true);
      const fresh = randomUUID();
      assert.equal((await rows("SELECT * FROM public.background_record_memory_v1($1, $2, 'PERSONAL_FACT', 'قلت إن الشغل بيزيد آخر الشهر', 0.9, 0.6, NULL)", [p3.turn, fresh]))[0].outcome, 'CREATED');
      assert.equal((await rows('SELECT public.complete_post_response_memory_write_effect_v1($1, $2, $3) AS ok', [exec, 'FRESH_EVIDENCE_CREATED', `memory:${fresh}`]))[0].ok, true);
      assert.equal((await rows('SELECT public.claim_post_response_intelligence_effect_v1($1, $2) AS ok', [exec, 'ASSOCIATION_PROVIDER']))[0].ok, true);
      assert.equal((await rows('SELECT public.complete_post_response_association_provider_effect_v1($1, $2, $3::jsonb) AS ok',
        [exec, 'AUTHORIZED_COMMANDS', JSON.stringify([{ hypothesisId: rA, expectedVersion: 1, evidenceId: `memory:${fresh}`, evidenceRole: 'SUPPORTING' }])]))[0].ok, true);
      const invocation = [{ updateId: randomUUID(), confidenceEvaluationId: randomUUID() }];
      const [{ ok }] = await rows('SELECT public.execute_post_response_hypothesis_update_batch_v1($1, $2::jsonb) AS ok', [exec, JSON.stringify(invocation)]);
      await owner();
      assert.equal(ok, true, 'the batch applied');
      const [effect] = await rows("SELECT state, result_code, result_payload FROM public.post_response_intelligence_effects WHERE execution_id = $1 AND effect_key = 'HYPOTHESIS_UPDATE_BATCH'", [exec]);
      assert.deepEqual([effect.state, effect.result_code, effect.result_payload[0].afterVersion], ['COMPLETED', 'UPDATES_APPLIED', 2]);
      await nextTransaction();
      const [h] = await rows('SELECT version, supporting_evidence_ids FROM public.hypotheses WHERE id = $1', [rA]);
      assert.deepEqual([h.version, h.supporting_evidence_ids], [2, [`memory:${fresh}`]], 'the Reading of A grew');
      const advanced = (await readingEvents(rA)).find((e) => e.event_kind === 'VERSION_ADVANCED');
      assert.deepEqual([advanced.session_id, advanced.session_position], [convB.session, p3.sp], 'as an event of B at B\'s Live Head');
      const bindings = await rows('SELECT session_id, thread_id, bound_sp, unbound_sp FROM public.thread_reading_bindings WHERE hypothesis_id = $1 ORDER BY created_at', [rA]);
      assert.deepEqual(bindings, [{ session_id: convA.session, thread_id: X, bound_sp: 2, unbound_sp: null }, { session_id: convB.session, thread_id: X, bound_sp: p3.sp, unbound_sp: null }],
        'and it now appears in B, in the topic that connected them');
      const inB = await project(A, convB.session, p3.sp);
      assert.deepEqual([readingAt(inB, rA)?.versionAtTc, inB.thread_reading_appearances.some((a) => a.hypothesisId === rA && a.threadId === X)], [2, true], 'B\'s map shows the developed Reading from here on');
      const earlierInB = await project(A, convB.session, 2);
      // RE-ANCHORED by R3 WP4-A (0326, A4; the Product Owner's decision of 2026-12-31): what the person already held when a conversation began stands on its topic in that conversation too.
      assert.deepEqual([readingAt(earlierInB, rA)?.versionAtTc, earlierInB.thread_reading_appearances.filter((a) => a.hypothesisId === rA).map((a) => a.threadId)], [1, [X]],
        'before that, B knew the Reading as the person did (its baseline), and showed it so on its topic: the version it had then');
      for (const tc of [1, 2, headA]) assert.equal(readingAt(await project(A, convA.session, tc), rA)?.versionAtTc ?? null, tc >= 2 ? 1 : null, `A's history at ${tc} is untouched`);
      // A second execution of B whose association names a Reading of A that is NOT in B's context: rejected whole;
      // another person's Reading: rejected whole. Nothing moves.
      const batch = async (target, owner_ = A) => {
        const p = await rt.commitMessage(A, convB);
        p.turn = convB.units.at(-1).turn;
        await owner();
        const e = randomUUID();
        await rows('SELECT * FROM public.acquire_post_response_intelligence_execution_v1($1, $2, $3, $4, $5, $6, $7, $8)', [e, randomUUID(), A, convB.session, p.turn, '2.0', 'FAST', 'ALLOW']);
        await asRole('service_role');
        await rows('SELECT public.claim_post_response_intelligence_effect_v1($1, $2)', [e, 'MEMORY_WRITE']);
        const [{ outcome: recorded, memory_id: mem }] = await rows("SELECT * FROM public.background_record_memory_v1($1, $2, 'PERSONAL_FACT', $3, 0.9, 0.6, NULL)", [p.turn, randomUUID(), `حاجة تانية ${p.sp}`]);
        assert.equal(recorded, 'CREATED');
        await rows('SELECT public.complete_post_response_memory_write_effect_v1($1, $2, $3)', [e, 'FRESH_EVIDENCE_CREATED', `memory:${mem}`]);
        await rows('SELECT public.claim_post_response_intelligence_effect_v1($1, $2)', [e, 'ASSOCIATION_PROVIDER']);
        await rows('SELECT public.complete_post_response_association_provider_effect_v1($1, $2, $3::jsonb)',
          [e, 'AUTHORIZED_COMMANDS', JSON.stringify([{ hypothesisId: target, expectedVersion: 1, evidenceId: `memory:${mem}`, evidenceRole: 'SUPPORTING' }])]);
        const [{ ok: applied }] = await rows('SELECT public.execute_post_response_hypothesis_update_batch_v1($1, $2::jsonb) AS ok', [e, JSON.stringify([{ updateId: randomUUID(), confidenceEvaluationId: randomUUID() }])]);
        await owner();
        const [f] = await rows("SELECT state, result_code FROM public.post_response_intelligence_effects WHERE execution_id = $1 AND effect_key = 'HYPOTHESIS_UPDATE_BATCH'", [e]);
        await nextTransaction();
        void owner_;
        return [applied, f.state, f.result_code];
      };
      for (const target of [rLoose, rTheirs]) {
        const [applied, state, code] = await batch(target);
        assert.deepEqual([applied, state], [false, 'COMPLETED'], 'the command completed with a typed rejection, never an error');
        assert.notEqual(code, 'UPDATES_APPLIED', `${target === rLoose ? 'a Reading outside the context' : 'a Reading of another person'}: ${state} / ${code}`);
        const [{ version }] = await rows('SELECT version FROM public.hypotheses WHERE id = $1', [target]);
        assert.equal(version, 1, 'nothing moved');
      }
      // The per-target wrapper by itself (0032): the same universe; world-only, no appearance is recorded.
      const mem2 = await memory(A, 'حاجة تالتة');
      await asRole('service_role');
      const applied = await rows(`SELECT * FROM ${bare(BACKGROUND)}($1, $2, $3, $4, 2, $5, 'SUPPORTING')`, [A, convB.session, randomUUID(), rA, `memory:${mem2}`]);
      await owner();
      assert.equal(applied.length, 1);
      assert.equal(applied[0].hypothesis.version, 3);
      assert.equal((await rows('SELECT count(*)::int AS n FROM public.thread_reading_bindings WHERE hypothesis_id = $1', [rA]))[0].n, 2, 'no Session capture, no appearance');
      await asRole('service_role');
      assert.deepEqual(await rows(`SELECT * FROM ${bare(BACKGROUND)}($1, $2, $3, $4, 1, $5, 'SUPPORTING')`, [A, convB.session, randomUUID(), rLoose, `memory:${mem2}`]), [], 'a Reading outside the context: nothing');
      await owner();
    });
    await report.isolated('S9 D-CTKL-10 (Option R): a relationship between Readings is a Reading\'s own fact - proposed while the candidate claim is open, judged against the durable set and canonical truth at persistence in the same transaction; refused, replaced, matched or failed closed; shown forward by the topic knowledge read', async () => {
      const A = await human();
      const conv = await rt.provisionConversation(A, { turns: 2, unitsPerTurn: 1 });
      await owner();
      const X = await thread(A, conv.session, conv.units[0], 'الشغل', { worldVersion: conv.baseline + 1 });
      const rOwn = await reading(A, scopeOf(conv.session), { statement: 'A Reading of this conversation.' });
      const rOther = await reading(A, `CONVERSATION_SESSION:${randomUUID()}`, { statement: 'A Reading of another conversation of the same person.' });
      const rRetired = await reading(A, scopeOf(conv.session), { status: 'RETIRED', statement: 'A retired Reading.' });
      const B = await human();
      const rB = await reading(B, 'verifier-0213 their scope', { statement: 'Another person\'s Reading.' });
      const mem = await memory(A, 'بقول إن الشغل بيزيد آخر الشهر');
      const evidence = `memory:${mem}`;
      const candidate = (id, statement) => ({ assumptions: [], contradictingEvidenceIds: [], disconfirmingConditions: [], domain: 'WORK', hypothesisId: id, scope: scopeOf(conv.session), statement, supportingEvidenceIds: [evidence], type: 'BEHAVIORAL' });
      // One generation of this conversation: acquired, its intent authorized, its candidate claim open.
      const generation = async () => {
        const pos = await rt.commitMessage(A, conv);
        pos.turn = conv.units.at(-1).turn;
        await owner();
        const e = randomUUID();
        await rows('SELECT * FROM public.acquire_post_response_intelligence_execution_v1($1, $2, $3, $4, $5, $6, $7, $8)', [e, randomUUID(), A, conv.session, pos.turn, '2.0', 'FAST', 'ALLOW']);
        await asRole('service_role');
        assert.equal((await rows('SELECT public.claim_post_response_intelligence_effect_v1($1, $2) AS ok', [e, 'INTENT_PROVIDER']))[0].ok, true);
        assert.equal((await rows('SELECT public.complete_post_response_intent_provider_effect_v1($1, $2, $3::jsonb) AS ok', [e, 'INTENT_AUTHORIZED', JSON.stringify({
          problem: { text: 'الشغل بيزيد آخر الشهر', source: 'CURRENT_USER_TURN', sourceTurnId: pos.turn }, domain: 'WORK',
          scope: { kind: 'CONVERSATION_SESSION', sessionId: conv.session, serialized: scopeOf(conv.session) }, evidenceIds: [evidence] })]))[0].ok, true);
        assert.equal((await rows('SELECT public.claim_post_response_intelligence_effect_v1($1, $2) AS ok', [e, 'CANDIDATE_PROVIDER']))[0].ok, true);
        await owner();
        return { e, turn: pos.turn, sp: pos.sp };
      };
      const durable = async (e, candidates) => {
        await asRole('service_role');
        assert.equal((await rows('SELECT public.complete_post_response_candidate_provider_effect_v1($1, $2, $3::jsonb) AS ok', [e, 'VALIDATED_CANDIDATES', JSON.stringify(candidates)]))[0].ok, true, 'the candidate set became durable');
        assert.equal((await rows('SELECT public.claim_post_response_intelligence_effect_v1($1, $2) AS ok', [e, 'HYPOTHESIS_PERSISTENCE']))[0].ok, true);
        await owner();
      };
      // On a refusal the transaction is aborted; `refused` rolls back to its savepoint, which restores the role.
      const propose = async (e, relationships) => { await asRole('service_role'); const [{ ok }] = await rows(`SELECT ${bare(PROPOSE)}($1, $2::jsonb) AS ok`, [e, JSON.stringify(relationships)]); await owner(); return ok; };
      const persist = async (e) => { await asRole('service_role'); const [{ ok }] = await rows(`SELECT ${bare(GEN_WRAPPER)}($1) AS ok`, [e]); await owner(); return ok; };
      const relationshipsOf = () => rows('SELECT hypothesis_id, related_hypothesis_ids, execution_id, source_turn_id FROM public.hypothesis_reading_relationships WHERE user_id = $1 ORDER BY hypothesis_id', [A]);
      const g1 = await generation();
      const [c1, c2] = [randomUUID(), randomUUID()];
      // Refusals at the write boundary: nothing recorded.
      for (const [related, message] of [
        [[rB], /READING_RELATIONSHIP_RELATED_NOT_ADMISSIBLE/u], [[rRetired], /READING_RELATIONSHIP_RELATED_NOT_ADMISSIBLE/u], [[randomUUID()], /READING_RELATIONSHIP_RELATED_NOT_ADMISSIBLE/u],
        [[rOwn, rB], /READING_RELATIONSHIP_RELATED_NOT_ADMISSIBLE/u], [[c1], /READING_RELATIONSHIP_SELF/u], [[rOwn, rOwn], /READING_RELATIONSHIP_DUPLICATE/u],
        [Array.from({ length: 9 }, () => randomUUID()), /READING_RELATIONSHIP_LIMIT_EXCEEDED/u], [['not-a-reading'], /INVALID_READING_RELATIONSHIP_PROPOSAL/u],
      ]) await refused(() => propose(g1.e, [{ hypothesisId: c1, relatedReadingIds: related }]), ['22023'], message);
      for (const malformed of [
        { hypothesisId: c1, relatedReadingIds: [rOwn] }, [{ hypothesisId: c1, relatedReadingIds: [rOwn], kind: 'SIMILAR' }], [{ hypothesisId: c1 }],
        [{ hypothesisId: c1, relatedReadingIds: [rOwn] }, { hypothesisId: c1, relatedReadingIds: [] }], Array.from({ length: 6 }, () => ({ hypothesisId: randomUUID(), relatedReadingIds: [] })),
      ]) await refused(() => propose(g1.e, malformed), ['22023'], /INVALID_READING_RELATIONSHIP_PROPOSAL/u);
      assert.equal(await propose(randomUUID(), [{ hypothesisId: c1, relatedReadingIds: [rOwn] }]), false, 'an unknown execution: false, not an error');
      assert.deepEqual(await rows('SELECT 1 FROM public.hypothesis_reading_relationship_proposals WHERE user_id = $1', [A]), [], 'nothing recorded');
      // Accepted while the candidate claim is open; a re-run of the provider replaces it (the latest proposal is the proposal).
      assert.equal(await propose(g1.e, [{ hypothesisId: c1, relatedReadingIds: [rOther] }, { hypothesisId: c2, relatedReadingIds: [] }]), true);
      assert.equal(await propose(g1.e, [{ hypothesisId: c1, relatedReadingIds: [rOwn, rOther] }, { hypothesisId: c2, relatedReadingIds: [] }]), true);
      assert.deepEqual((await rows('SELECT relationships FROM public.hypothesis_reading_relationship_proposals WHERE execution_id = $1', [g1.e]))[0].relationships,
        [{ hypothesisId: c1, relatedReadingIds: [rOwn, rOther] }, { hypothesisId: c2, relatedReadingIds: [] }]);
      // The candidate set becomes durable: the proposal is closed; then the Readings and their relationships persist together.
      await durable(g1.e, [candidate(c1, 'You push harder at the end of the month.'), candidate(c2, 'Work pressure is a monthly cycle for you.')]);
      await refused(() => propose(g1.e, [{ hypothesisId: c1, relatedReadingIds: [rOwn] }, { hypothesisId: c2, relatedReadingIds: [] }]), ['55000'], /READING_RELATIONSHIP_PROPOSAL_NOT_OPEN/u);
      assert.equal(await persist(g1.e), true, 'persisted');
      await nextTransaction();
      const recorded = await relationshipsOf();
      assert.deepEqual(recorded, [{ hypothesis_id: c1, related_hypothesis_ids: [rOwn, rOther], execution_id: g1.e, source_turn_id: g1.turn }], 'c1 relates to the two it named, in its order; c2, which named nothing, has no row');
      assert.deepEqual((await rows('SELECT status FROM public.hypotheses WHERE id = ANY($1::uuid[])', [[c1, c2]])).map((h) => h.status), ['ACTIVE', 'ACTIVE'], 'both Readings persisted');
      // Replays write nothing: the frozen core's bounded no-op, the relationship writer's identical answer.
      assert.equal(await persist(g1.e), false, 'the frozen core answers a retry as a bounded no-op');
      assert.equal((await rows(`SELECT ${bare(PERSIST_REL)}($1) AS n`, [g1.e]))[0].n, 0, 'an identical replay inserts nothing and refuses nothing');
      assert.deepEqual(await relationshipsOf(), recorded);
      // The same identity with a different payload fails closed (never replaced).
      await refused(async () => {
        await q('UPDATE public.hypothesis_reading_relationship_proposals SET relationships = $2::jsonb WHERE execution_id = $1', [g1.e, JSON.stringify([{ hypothesisId: c1, relatedReadingIds: [rOwn] }, { hypothesisId: c2, relatedReadingIds: [] }])]);
        await rows(`SELECT ${bare(PERSIST_REL)}($1)`, [g1.e]);
      }, ['22023'], /READING_RELATIONSHIP_IDENTITY_CONFLICT/u);
      // A proposal that does not name exactly the durable candidate set: the whole persistence fails closed.
      const g2 = await generation();
      const [c3, c4] = [randomUUID(), randomUUID()];
      assert.equal(await propose(g2.e, [{ hypothesisId: c3, relatedReadingIds: [rOwn] }]), true);
      await durable(g2.e, [candidate(c3, 'Third statement of the person.'), candidate(c4, 'Fourth statement of the person.')]);
      await refused(() => persist(g2.e), ['55000'], /READING_RELATIONSHIP_PROPOSAL_MISMATCH/u);
      await nextTransaction();
      assert.deepEqual(await rows('SELECT id FROM public.hypotheses WHERE id = ANY($1::uuid[])', [[c3, c4]]), [], 'no Reading without the relations it was authorized with');
      assert.equal((await rows("SELECT state FROM public.post_response_intelligence_effects WHERE execution_id = $1 AND effect_key = 'HYPOTHESIS_PERSISTENCE'", [g2.e]))[0].state, 'CLAIMED', 'the persistence claim is still open for the retry');
      // A related Reading retired between the proposal and the persistence: re-verified against canonical truth, fails closed.
      const g3 = await generation();
      const c5 = randomUUID();
      assert.equal(await propose(g3.e, [{ hypothesisId: c5, relatedReadingIds: [rOwn] }]), true);
      await durable(g3.e, [candidate(c5, 'Fifth statement of the person.')]);
      await refused(async () => {
        await q("UPDATE public.hypotheses SET status = 'RETIRED' WHERE id = $1", [rOwn]);
        await persist(g3.e);
      }, ['55000'], /READING_RELATIONSHIP_RELATED_NOT_ADMISSIBLE/u);
      await nextTransaction();
      assert.deepEqual(await rows('SELECT id FROM public.hypotheses WHERE id = $1', [c5]), [], 'nothing persisted');
      assert.equal(await persist(g3.e), true, 'with rOwn current again, the same generation persists');
      await nextTransaction();
      assert.deepEqual((await relationshipsOf()).map((r) => [r.hypothesis_id, r.related_hypothesis_ids]), [[c1, [rOwn, rOther]], [c5, [rOwn]]].sort((x, y) => (x[0] < y[0] ? -1 : 1)));
      // A generation that proposed nothing persists exactly as before Step B.
      const g4 = await generation();
      const c6 = randomUUID();
      await durable(g4.e, [candidate(c6, 'Sixth statement of the person.')]);
      assert.equal(await persist(g4.e), true);
      await nextTransaction();
      assert.deepEqual([(await rows('SELECT status FROM public.hypotheses WHERE id = $1', [c6]))[0].status, (await relationshipsOf()).length], ['ACTIVE', 2], 'no proposal, no relation, the Reading itself unaffected');
      // E-C shows the forward relation of a Reading in the topic; a Reading that relates to nothing shows null.
      for (const h of [c1, c2]) {
        await q('SELECT * FROM public.historical_capture_begin_v1($1, $2, false)', [A, conv.session]);
        const ctx = (await rows('SELECT * FROM public.historical_capture_context_v1($1)', [A]))[0];
        await bind(A, conv.session, X, h, ctx.session_position, ctx.same_sp_event_sequence, ctx.world_version);
        await nextTransaction();
      }
      const page = (await knowledgeV1(A, [X, 32, 0]))[0];
      assert.deepEqual([page.readings.find((r) => r.id === c1)?.relatedReadingIds, page.readings.find((r) => r.id === c2)?.relatedReadingIds], [[rOwn, rOther], null], 'the topic knowledge read shows the forward relation');
      await refused(() => knowledgeV1(B, [X, 32, 0]), ['42501'], /FORBIDDEN/u);
      // The roles: the proposal reaches service_role only; the relationship writer reaches no role (the wrapper calls it).
      await refused(async () => { await asRole('authenticated', A); await rows(`SELECT ${bare(PROPOSE)}($1, '[]'::jsonb)`, [g1.e]); }, ['42501']);
      await refused(async () => { await asRole('service_role'); await rows(`SELECT ${bare(PERSIST_REL)}($1)`, [g1.e]); }, ['42501']);
      await refused(async () => { await asRole('authenticated', A); await rows(`SELECT ${bare(PERSIST_REL)}($1)`, [g1.e]); }, ['42501']);
    });
    await report.isolated('S10 §12 / D-CTKL-11 the reply\'s supply: recorded for the person\'s open turn only (first record wins, an identical replay is a no-op); in the Session\'s context once the turn COMPLETED, never from a failed turn; developed there as that Session\'s event, without an appearance', async () => {
      const A = await human();
      const convA = await rt.provisionConversation(A, { turns: 2, unitsPerTurn: 1 });
      await owner();
      const X = await thread(A, convA.session, convA.units[0], 'الشغل', { worldVersion: convA.baseline + 1 });
      await q('SELECT * FROM public.historical_capture_begin_v1($1, $2, false)', [A, convA.session]);
      const rX = await reading(A, scopeOf(convA.session), { statement: 'Formed in A, bound to its topic.' });
      const ctxA = (await rows('SELECT * FROM public.historical_capture_context_v1($1)', [A]))[0];
      await bind(A, convA.session, X, rX, ctxA.session_position, ctxA.same_sp_event_sequence, ctxA.world_version);
      const rLoose = await reading(A, scopeOf(convA.session), { statement: 'Formed in A, bound to nothing.' });
      await nextTransaction();
      const B = await human();
      const rB = await reading(B, 'verifier-0213 their scope');
      const convB = await rt.provisionConversation(A, { turns: 1, unitsPerTurn: 1 });
      await owner();
      // An open USER turn of B (its reply being generated), as the Conversation Runtime leaves it while it finalizes.
      const openTurn = async () => { const t = randomUUID(); await owner(); await q("INSERT INTO public.conversation_turns (id, session_id, user_id, role, status, content) VALUES ($1, $2, $3, 'USER', 'GENERATING', 'x')", [t, convB.session, A]); return t; };
      // RE-ANCHORED by CROSS-TOPIC-KNOWLEDGE-LINKS-01 (migration 0215, 2026-12-05): once 0215 retires v1 from service_role, its
      // unchanged body is called by its owner (the law it enforces does not depend on the caller's role).
      const supplyRetired = (await rows(ADAPTIVE_READ_PROBE))[0].v3;
      const supply = async (turn, ids) => { await asRole(supplyRetired ? 'postgres' : 'service_role'); const [{ ok }] = await rows(`SELECT ${bare(SUPPLY)}($1, $2::uuid[]) AS ok`, [turn, ids]); await owner(); return ok; };
      const inContext = async (h) => { await owner(); return (await rows(`SELECT ${bare(IN_CONTEXT)}($1, $2, $3) AS ok`, [A, convB.session, h]))[0].ok; };
      const contextIds = async () => { await asRole('service_role'); const out = (await rows(`SELECT hypothesis_id FROM ${bare(BACKGROUND_IDS)}($1, $2)`, [A, convB.session])).map((r) => r.hypothesis_id); await owner(); return out; };
      const t1 = await openTurn();
      assert.deepEqual([await inContext(rX), await contextIds()], [false, []], 'B knows nothing of rX before a reply of B received it');
      await refused(async () => { await asRole('authenticated', A); await rows(`SELECT ${bare(SUPPLY)}($1, $2::uuid[])`, [t1, [rX]]); }, ['42501']);
      await refused(() => supply(t1, [rB]), ['42501'], /FORBIDDEN/u);
      await refused(() => supply(t1, [rX, rB]), ['42501'], /FORBIDDEN/u);
      for (const ids of [[], [rX, rX], Array.from({ length: 9 }, () => randomUUID())]) await refused(() => supply(t1, ids), ['22023'], /INVALID_READING_SUPPLY/u);
      assert.equal(await supply(randomUUID(), [rX]), false, 'an unknown turn: false');
      assert.equal(await supply(convB.units[0].turn, [rX]), false, 'a turn that is not open takes nothing');
      assert.equal(await supply(t1, [rX]), true, 'the open turn of the person takes its supply');
      assert.equal(await supply(t1, [rX]), true, 'an identical replay is a no-op');
      await refused(() => supply(t1, [rX, rLoose]), ['22023'], /READING_SUPPLY_CONFLICT/u);
      await refused(() => supply(t1, [rLoose]), ['22023'], /READING_SUPPLY_CONFLICT/u);
      assert.deepEqual((await rows('SELECT user_id, session_id, hypothesis_ids FROM public.conversation_turn_reading_supplies WHERE source_turn_id = $1', [t1]))[0],
        { user_id: A, session_id: convB.session, hypothesis_ids: [rX] }, 'the turn\'s own person and Session; the first record is the record');
      assert.deepEqual([await inContext(rX), await contextIds()], [false, []], 'while the turn still generates, its supply is not the Session\'s context');
      await q("UPDATE public.conversation_turns SET status = 'COMPLETED' WHERE id = $1", [t1]);
      assert.deepEqual([await inContext(rX), await contextIds(), await inContext(rLoose)], [true, [rX], false], 'once the reply completed, what it received is in B\'s context - and only that');
      // B's own execution develops rX: B's event at B's Live Head, B's projection shows it, no appearance (no topic of B bound it).
      const pos = await rt.commitMessage(A, convB);
      pos.turn = convB.units.at(-1).turn;
      await owner();
      const e = randomUUID();
      await rows('SELECT * FROM public.acquire_post_response_intelligence_execution_v1($1, $2, $3, $4, $5, $6, $7, $8)', [e, randomUUID(), A, convB.session, pos.turn, '2.0', 'FAST', 'ALLOW']);
      await asRole('service_role');
      assert.equal((await rows('SELECT public.claim_post_response_intelligence_effect_v1($1, $2) AS ok', [e, 'MEMORY_WRITE']))[0].ok, true);
      const fresh = randomUUID();
      assert.equal((await rows("SELECT * FROM public.background_record_memory_v1($1, $2, 'PERSONAL_FACT', 'قلت إن الشغل بيزيد آخر الشهر', 0.9, 0.6, NULL)", [pos.turn, fresh]))[0].outcome, 'CREATED');
      assert.equal((await rows('SELECT public.complete_post_response_memory_write_effect_v1($1, $2, $3) AS ok', [e, 'FRESH_EVIDENCE_CREATED', `memory:${fresh}`]))[0].ok, true);
      assert.equal((await rows('SELECT public.claim_post_response_intelligence_effect_v1($1, $2) AS ok', [e, 'ASSOCIATION_PROVIDER']))[0].ok, true);
      assert.equal((await rows('SELECT public.complete_post_response_association_provider_effect_v1($1, $2, $3::jsonb) AS ok',
        [e, 'AUTHORIZED_COMMANDS', JSON.stringify([{ hypothesisId: rX, expectedVersion: 1, evidenceId: `memory:${fresh}`, evidenceRole: 'SUPPORTING' }])]))[0].ok, true);
      const [{ ok }] = await rows('SELECT public.execute_post_response_hypothesis_update_batch_v1($1, $2::jsonb) AS ok', [e, JSON.stringify([{ updateId: randomUUID(), confidenceEvaluationId: randomUUID() }])]);
      await owner();
      assert.equal(ok, true, 'the batch applied');
      const [effect] = await rows("SELECT state, result_code, result_payload FROM public.post_response_intelligence_effects WHERE execution_id = $1 AND effect_key = 'HYPOTHESIS_UPDATE_BATCH'", [e]);
      assert.deepEqual([effect.state, effect.result_code, effect.result_payload[0].afterVersion], ['COMPLETED', 'UPDATES_APPLIED', 2]);
      await nextTransaction();
      assert.equal((await rows('SELECT version FROM public.hypotheses WHERE id = $1', [rX]))[0].version, 2, 'the Reading grew');
      const advanced = (await readingEvents(rX)).find((ev) => ev.event_kind === 'VERSION_ADVANCED');
      assert.deepEqual([advanced.session_id, advanced.session_position], [convB.session, pos.sp], 'as an event of B at B\'s Live Head');
      assert.deepEqual(await rows('SELECT session_id, thread_id FROM public.thread_reading_bindings WHERE hypothesis_id = $1', [rX]), [{ session_id: convA.session, thread_id: X }], 'no topic of B bound it');
      const inB = await project(A, convB.session, pos.sp);
      // RE-ANCHORED by R3 WP4-A (0326, A4; the Product Owner's decision of 2026-12-31): what the person already held when a conversation began stands on its topic in that conversation too.
      assert.deepEqual([readingAt(inB, rX)?.versionAtTc, inB.thread_reading_appearances.filter((a) => a.hypothesisId === rX).map((a) => a.threadId)], [2, [X]], 'B\'s projection shows the developed Reading, on the topic it has');
      assert.equal(readingAt(await project(A, convA.session, convA.liveHead), rX)?.versionAtTc, 1, 'A\'s history is untouched');
      // A failed turn supplies nothing, and takes nothing more.
      const t2 = await openTurn();
      assert.equal(await supply(t2, [rLoose]), true);
      await q("UPDATE public.conversation_turns SET status = 'FAILED' WHERE id = $1", [t2]);
      assert.deepEqual([await inContext(rLoose), (await contextIds()).includes(rLoose), await supply(t2, [rLoose])], [false, false, false], 'a failed turn supplied nothing');
    });
  } finally {
    await q('ROLLBACK');
    await owner();
  }
}

// ------------------------------------------------------------------ C1 committed
async function verifyCommitted(report) {
  const second = createPersonalReplayRuntime(process.env.DATABASE_URL);
  await second.client.connect();
  const fixture = [];
  try {
    await report.section('C1 two connections serialize on the person\'s World Semantic Clock in commit order; a rolled-back writer leaves no revision', async () => {
      const user = await human();
      fixture.push(user);
      await q('BEGIN');
      const session = await newSession(user);
      const [u1, u2, u3] = await units(user, session, 3);
      const cafe = await thread(user, session, u1, 'الكافيه');
      const menu = await thread(user, session, u2, 'المنيو');
      await q('COMMIT');
      const v0 = await worldVersion(user);
      // Connection 1 begins a relation and holds the clock; connection 2's rename must wait for it.
      await q('BEGIN');
      await asRole('service_role');
      assert.equal((await rows(`SELECT ${bare(UNDERSTAND)}($1, $2, NULL, $3::jsonb, $4, $5, $6) AS outcome`,
        [user, menu, JSON.stringify([{ relatedThreadId: cafe, relation: 'PART_OF' }]), FOCUS, session, u3.sp]))[0].outcome, 'RECORDED');
      await owner();
      let renamed = false;
      const rename = (async () => {
        await second.asRole('authenticated', user);
        const out = await second.rows(`SELECT * FROM ${bare(ALIAS)}($1, $2)`, [cafe, 'كافيه الصبح']);
        renamed = true;
        await second.asRole('postgres');
        return out;
      })();
      await new Promise((resolve) => { setTimeout(resolve, 300); });
      assert.equal(renamed, false, 'the rename waits behind the open relation (one clock, one order)');
      await q('ROLLBACK');
      await rename;
      assert.equal(await worldVersion(user), v0 + 1, 'the rolled-back relation left no revision; the rename took the next one');
      assert.deepEqual(await ledger(user), [], 'and no record');
      // Now the relation, committed: the next revision, after the rename, in commit order.
      await q('BEGIN');
      await asRole('service_role');
      await rows(`SELECT ${bare(UNDERSTAND)}($1, $2, NULL, $3::jsonb, $4, $5, $6)`, [user, menu, JSON.stringify([{ relatedThreadId: cafe, relation: 'PART_OF' }]), FOCUS, session, u3.sp]);
      await owner();
      await q('COMMIT');
      const [record] = await ledger(user);
      assert.deepEqual([record.anchor_wv, await worldVersion(user), (await liveState2(user, session)).world_version], [v0 + 2, v0 + 2, String(v0 + 2)]);
      await owner();
      // Step B: one row of each new relation for this person (a supply of a completed turn, a relationship, a proposal),
      // committed, so the erasure below has something to remove.
      const openTurn = randomUUID();
      await q("INSERT INTO public.conversation_turns (id, session_id, user_id, role, status, content) VALUES ($1, $2, $3, 'USER', 'GENERATING', 'x')", [openTurn, session, user]);
      const h1 = await reading(user, scopeOf(session), { statement: 'Erasure fixture one.' });
      const h2 = await reading(user, scopeOf(session), { statement: 'Erasure fixture two.' });
      await asRole('service_role');
      assert.equal((await rows(`SELECT ${bare(SUPPLY)}($1, $2::uuid[]) AS ok`, [openTurn, [h1]]))[0].ok, true);
      await owner();
      await q("UPDATE public.conversation_turns SET status = 'COMPLETED' WHERE id = $1", [openTurn]);
      const exec = await execution(user, session, openTurn);
      await q('INSERT INTO public.hypothesis_reading_relationships (hypothesis_id, user_id, related_hypothesis_ids, execution_id, source_turn_id) VALUES ($1, $2, $3::uuid[], $4, $5)', [h1, user, [h2], exec, openTurn]);
      await q("INSERT INTO public.hypothesis_reading_relationship_proposals (execution_id, user_id, relationships) VALUES ($1, $2, '[]'::jsonb)", [exec, user]);
      for (const t of STEP_B_TABLES) assert.equal((await rows(`SELECT count(*)::int AS n FROM ${t} WHERE user_id = $1`, [user]))[0].n, 1, `${t} holds the fixture row`);
    });
  } finally {
    await second.client.end().catch(() => undefined);
    // The committed fixture leaves through the account erasure (the Product path), then the auth rows.
    await owner();
    for (const user of fixture) {
      const [del] = await rows(`INSERT INTO personal_data_private.account_deletions (user_id, command_id, status, requested_at, final_at)
          VALUES ($1, gen_random_uuid(), 'SCHEDULED', clock_timestamp() - interval '8 days', clock_timestamp() - interval '1 day') RETURNING id`, [user]);
      await asRole('service_role');
      const [{ outcome }] = await rows('SELECT public.server_erase_account_v1($1) AS outcome', [del.id]);
      await owner();
      assert.equal(outcome, 'ERASED');
      for (const t of STEP_B_TABLES) assert.equal((await rows(`SELECT count(*)::int AS n FROM ${t} WHERE user_id = $1`, [user]))[0].n, 0, `${t}: erased with the account`);
    }
    await rt.removeFixtureHumans(fixture);
  }
}

runVerifier('0213', async (setStage) => {
  await rt.client.connect();
  await q("SET lock_timeout = '10s'");
  await q("SET statement_timeout = '120s'");
  const report = createScenarioReport('0213', { query: q, restore: () => owner() });
  setStage('catalogue');
  await verifyCatalogue(report);
  setStage('behaviour');
  await verifyBehaviour(report);
  setStage('committed');
  await verifyCommitted(report);
  report.print();
  console.log(`0213 EVIDENCE ${JSON.stringify(evidence)}`);
  report.assertAllPassed();
}, () => rt.client.end().catch(() => undefined));
