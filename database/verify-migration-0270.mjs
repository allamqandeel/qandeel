// Real-PostgreSQL verifier for migration 0270 (INTEL-SEMANTIC-REVIEW-01, ARC 1 stage 2, WP2.1 / WP2.2 / WP2.5): the
// interpretation writer, topic gists and unsettled analysis. Requires DATABASE_URL (a disposable database carrying every
// migration through 0270). Synthetic fixtures only; every person it commits is erased through the account erasure (E1).
//
//   C1  the ledger admits the INTERPRETATION and CONSOLIDATION families and still refuses an unknown one
//   C2  the three wrappers have exactly the arguments and the answer of the functions they wrap; the six public functions
//       reach the server channel only; no application role executes an internal; nothing but the wrappers sets the marker
//   L1  a LEGACY person: the present commit writes its interpretation exactly as before; the three wrappers refuse and
//       write nothing; the marker is '' afterwards; the topics reader supplies nothing
//   A1  an ACTIVE person: the present writer is stopped (0252) on a direct write and through the present commit; the
//       interpreted commit writes the same tables; the marker is '' afterwards
//   A2  the marker alone admits a write to an INTERPRETATION table of an ACTIVE person - and never to a table of another
//       responsibility, never to the Reading meaning index
//   H1  a HELD person is refused even with the marker; a SHADOW person's interpreted commit is refused (no new writer)
//   P1  the marker never weakens a consent refusal: an ACTIVE person who paused - the interpreted commit is discarded by
//       the 0236 fence (DISCARD_NOT_PERMITTED), nothing interpreted is written, the marker is '' afterwards
//   P2  ... nor a deletion: work begun before it is DISCARD_CONSENT_CHANGED, new work in the barred conversation DISCARD_SUPPRESSED
//   P3  ... nor the consent epoch: evidence of an earlier epoch (withdrawn, granted again) - discarded, marker or not
//   K1  ANDEEL's names: under ACTIVE the present writer answers DISCARDED and the wrapper records; under HELD, LEGACY
//       and SHADOW the wrapper answers DISCARDED; a paused ACTIVE person is still discarded through the wrapper
//   S1  statements: recorded once, replayed, immutable (no other statement, no UPDATE, no DELETE); NOT_FOUND for an item
//       that does not exist or is another person's; DISCARDED when the person paused or the responsibility is HELD; the
//       table owner's own INSERT meets the same fence
//   S2  the topics reader: current name, gist, last-alive, in-session and the ledger head (the id of an APPLIED NAME
//       revision; NULL for a topic with no revision); a barred topic is not supplied; a gist resting on a barred
//       conversation is not supplied while its topic still is; nothing under HELD
//   S3  erasure by lineage: the conversation's deletion bars the statement at once; the worker erases an item resting
//       only on it with its statement (cascade) and KEEPS an item with independent evidence WITHOUT its statement
//   S4  the governed erasure's cascade: deleting an item inside the gate deletes its statement; outside it is refused
//   U1  unsettled analysis: the latest outcome per turn decides; oldest first; the consolidation attempts bound it; the
//       session filter; each read is logged
//   U2  the 90-day prune keeps unsettled analysis while it is offered and prunes the settled and the exhausted
//   U3  the conversation's deletion erases its unsettled analysis and keeps a settled outcome
//   N1  NEGATIVE CONTROL: the write fence without 0270's admission - the marked interpreted write is stopped under ACTIVE
//   N2  NEGATIVE CONTROL: an admission that does not require ACTIVE - the marked write is written under HELD
//   N3  NEGATIVE CONTROL: without the statement fence - a paused person's statement is written
//   N4  NEGATIVE CONTROL: the read fence without its completeness rule - the statement of a re-evaluated item is readable
//   N5  NEGATIVE CONTROL: the prune without 0270's clause - unsettled analysis older than 90 days is deleted
//   E1  the account erasure removes every statement, item and decision record of the persons
import './before-one-path.mjs'; // 0304 (declared): a person as they stood before the one path began with the agreement
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import process from 'node:process';
import pg from 'pg';
import { createScenarioReport } from './verifier-scenarios.mjs';
import { runVerifier } from './public-runtime-verifier-support.mjs';

const URL_ = process.env.DATABASE_URL;
const a = new pg.Client({ connectionString: URL_ }); // the owner: fixtures, operator acts
const b = new pg.Client({ connectionString: URL_ }); // the person's commands and the worker (service_role)
const q = (sql, v = []) => a.query(sql, v);
const rows = async (sql, v = []) => (await a.query(sql, v)).rows;
const one = async (sql, v = []) => (await rows(sql, v))[0];
const count = async (sql, v = []) => Number((await one(`SELECT (${sql}) AS n`, v)).n);
const committedUsers = [];
const TEXT_VERSION = 'COGNITIVE_ANALYSIS_V9270';
let textInstalled = false;
const FENCE = 'cognition_private.knowledge_write_fence_v1()';
const ADMITTED = 'cognition_private.interpretation_writer_admitted_v1(uuid,text)';
const READABLE = 'cognition_private.evidence_statement_readable_v1(uuid,uuid)';
const PRUNE = 'public.server_prune_cognitive_decisions_v1(integer)';
const WRAPPED = [
  ['server_commit_interpreted_exchange_v1', 'server_commit_finalized_exchange_v1'],
  ['server_commit_interpreted_call_half_v1', 'server_commit_call_analysis_half_v1'],
  ['server_record_interpreted_thread_knowledge_v1', 'server_record_thread_semantic_knowledge_v1'],
];
const PUBLIC_NEW = [...WRAPPED.map(([w]) => w), 'server_record_evidence_statement_v1', 'server_read_interpretation_topics_v1', 'server_unsettled_analysis_v1'];
const UNSETTLED = ['PARTLY_UNDERSTOOD', 'NOT_YET_CLEAR', 'FAILED_OWED'];

// ------------------------------------------------------------------------------------------------------------ helpers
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
async function replica(work) {
  await q('BEGIN');
  await q("SET LOCAL session_replication_role = 'replica'");
  try { await work(); await q('COMMIT'); } catch (e) { await q('ROLLBACK'); throw e; }
}
/** The fence's refusal with `detail`; nothing the work began is kept. */
async function refused(work, detail) {
  let error = null;
  try { await work(); } catch (e) { error = e; }
  await q('ROLLBACK').catch(() => undefined);
  await q('RESET ROLE').catch(() => undefined);
  assert.deepEqual([error?.code, error?.message, error?.detail], ['PT409', 'COGNITION_KNOWLEDGE_DISCARDED', detail],
    `refused with the fence's identity (${detail}); got ${error?.code} ${error?.message} ${error?.detail}`);
}
/** Any other refusal, by SQLSTATE; rolled back. */
async function refusedCode(work, code, message = null) {
  let error = null;
  try { await work(); } catch (e) { error = e; }
  await q('ROLLBACK').catch(() => undefined);
  await q('RESET ROLE').catch(() => undefined);
  assert.equal(error?.code, code, `refused with ${code} (got ${error?.code}: ${error?.message})`);
  if (message) assert.match(error.message, message);
}
/** In-place disablement for a negative control: the live definition rewritten inside the caller's transaction. */
async function rewrite(fn, from, to) {
  const body = (await one('SELECT pg_get_functiondef($1::regprocedure) d', [fn])).d;
  assert.equal(body.split(from).length - 1, 1, `${fn}: the control's edit matches once`);
  const weakened = body.replace(from, () => to);
  assert.notEqual(weakened, body, `${fn}: the control's edit changed the definition`);
  await q(weakened);
}
const marker = async () => (await one("SELECT coalesce(current_setting('qandeel.cognition_writer', true), '') AS m")).m;
const setMarker = () => q("SELECT set_config('qandeel.cognition_writer', 'INTERPRETATION', true)");

// ----------------------------------------------------------------------------------------------------------- fixtures
async function person() {
  const id = randomUUID();
  await q('INSERT INTO auth.users(id) VALUES ($1)', [id]);
  committedUsers.push(id);
  return id;
}
const command = (fn, u, extra = []) => b.query(`SELECT * FROM public.${fn}($1, $2${extra.map((_, i) => `, $${i + 3}`).join('')})`, [u, randomUUID(), ...extra]);
async function installText() {
  if (textInstalled) return;
  await q("SELECT * FROM cognition_private.install_consent_text_v1($1, 'نص موافقة اصطناعي للاختبار', 'synthetic test consent text')", [TEXT_VERSION]);
  textInstalled = true;
}
async function removeText() {
  if (!textInstalled) return;
  // Test-only cleanup: a consent text is immutable for every role; the synthetic one is removed around its guard.
  await replica(() => q('DELETE FROM cognition_private.consent_texts WHERE version = $1', [TEXT_VERSION]));
  textInstalled = false;
}
const grant = async (u) => assert.equal((await command('server_grant_cognitive_consent_v1', u, [TEXT_VERSION])).rows[0].outcome, 'GRANTED');
async function granted(mode = null) {
  await installText();
  const u = await person();
  await grant(u);
  if (mode) await setMode(u, 'INTERPRETATION', mode);
  return u;
}
const pause = async (u) => assert.equal((await command('server_pause_cognitive_analysis_v1', u)).rows[0].outcome, 'PAUSED');
const suppress = async (u, kind, ids) => (await command('server_suppress_cognitive_subjects_v1', u, [kind, ids])).rows[0].outcome;
const setMode = (u, responsibility, mode, reason = 'VERIFY_0270') =>
  q('SELECT * FROM cognition_private.operator_set_activation_mode_v1($1, $2, $3, $4)', [u, responsibility, mode, reason]);
async function newSession(u) {
  const id = randomUUID();
  await q("INSERT INTO public.conversation_sessions (id, user_id, status, channel) VALUES ($1, $2, 'ACTIVE', 'TEXT')", [id, u]);
  return id;
}
/** Committed units, one turn each, numbered on from the session's clock; the turns are inserted with their triggers. */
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
    out.push({ id: unit, sp, turn, s, role });
  }
  await q(`INSERT INTO public.session_semantic_clocks (session_id, user_id, current_sp) VALUES ($1, $2, $3)
           ON CONFLICT (session_id) DO UPDATE SET current_sp = excluded.current_sp`, [s, u, sp]);
  return out;
}
/** A topic established at `unit` with its focus binding (written around the triggers: an earlier understanding; no Home - nothing here reads one). */
async function topic(u, s, unit) {
  const [id, focus, handle] = [randomUUID(), randomUUID(), randomUUID()];
  await replica(async () => {
    await q(`INSERT INTO public.conversation_emerging_focuses (id, user_id, session_id, grounding_handle_id, started_cu_id, started_sp, started_event_sequence)
             VALUES ($1, $2, $3, $4, $5, $6, 1)`, [focus, u, s, handle, unit.id, unit.sp]);
    await q(`INSERT INTO public.conversation_threads (id, user_id, grounding_emerging_focus_id, established_session_id, established_cu_id, established_sp,
               established_event_sequence, establishment_path) VALUES ($1, $2, $3, $4, $5, $6, 2, 'TE-01')`, [id, u, focus, s, unit.id, unit.sp]);
    await q(`INSERT INTO public.conversation_thread_focus_bindings (emerging_focus_id, binding_id, thread_id, user_id, session_id, bound_cu_id, bound_sp,
               same_sp_event_sequence, binding_kind) VALUES ($1, gen_random_uuid(), $2, $3, $4, $5, $6, 2, 'ESTABLISHMENT')`, [focus, id, u, s, unit.id, unit.sp]);
  });
  return id;
}
/** The present writer of an INTERPRETATION table itself (triggers on): an emerging focus at `unit`. */
async function presentFocus(u, s, unit) {
  const handle = randomUUID();
  await replica(() => q(`INSERT INTO public.conversation_reference_handles (id, user_id, session_id, first_cu_id, first_sp, first_event_sequence)
           VALUES ($1, $2, $3, $4, $5, 1)`, [handle, u, s, unit.id, unit.sp]));
  return () => q(`INSERT INTO public.conversation_emerging_focuses (id, user_id, session_id, grounding_handle_id, started_cu_id, started_sp,
    started_event_sequence) VALUES (gen_random_uuid(), $1, $2, $3, $4, $5, 1)`, [u, s, handle, unit.id, unit.sp]);
}
const focusesOf = (u) => count('SELECT count(*) FROM public.conversation_emerging_focuses WHERE user_id = $1', [u]);
/** A Reading the analysis generated (READING_FORMATION's table; triggers on). */
const generatedReading = (u, s) => q(`INSERT INTO public.hypotheses (id, user_id, statement, type, domain, scope, origin, status)
    VALUES (gen_random_uuid(), $1, 'synthetic generated reading', 'BEHAVIORAL', 'GENERAL', $2, 'SYSTEM_GENERATED', 'CANDIDATE')`, [u, `CONVERSATION_SESSION:${s}`]);

// --------------------------------------------------------------- the written exchange through the text path's commands
const ROUTE = ['FAST', 'RUNTIME_ROUTING_V2_FAST_DEFAULT'];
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
const exchangeSql = (fn) => {
  const jsonb = new Set([6, 7, 8, 9, 10, 13, 14, 15, 16, 17]);
  return `SELECT * FROM public.${fn}(${Array.from({ length: 44 }, (_, i) => (jsonb.has(i + 1) ? `$${i + 1}::jsonb` : `$${i + 1}`)).join(',')})`;
};
function payload(content, unitId) {
  return {
    units: [{ unit_id: unitId, span_start: 0, span_end: Array.from(content).length }],
    bundles: [{ unit_id: unitId, functions: ['INFORM_REPORT'], sequence_position: 'UNMARKED', target_cu_id: null, references: [],
      claim_attributions: [], attention: { kind: 'NO_INDEPENDENT_FOCUS', reason: 'INCIDENTAL_OR_SUBORDINATE',
        emerging_focus_id: null, creates_focus: false, grounding_reference_index: null } }],
    threads: [{ unit_id: unitId, decision: 'NO_ESTABLISHMENT', no_establishment_reason: 'NO_INDEPENDENT_FOCUS', emerging_focus_id: null, path: null,
      thread_id: null, home_anchor_id: null, thread_established_event_id: null, evidence: [], explicit_selection_grounding: null, origin_state: 'NONE', origin_thread_ids: [] }],
    lifecycles: [{ unit_id: unitId, outcome: 'NO_THREAD_ACTION', emerging_focus_id: null, thread_id: null, binding_kind: null, focus_binding_id: null,
      identity_evidence: [], prior_identity_evidence: [], candidate_thread_ids: [], lifecycle_transitions: [] }],
    live: [{ unit_id: unitId, effective_kind: 'NONE', effective_ref: null, transition: false, reason_code: null, transition_event_id: null }],
  };
}
/** One exchange committed WITH its interpretation, through the present commit (0226) or the interpreted one (0270). */
async function commitExchange(e, fn = 'server_commit_finalized_exchange_v1') {
  const u = payload(e.content, randomUUID());
  const r = payload(e.reply, randomUUID());
  const clock = await one('SELECT (SELECT nullif(current_sp, 0) FROM public.session_semantic_clocks WHERE session_id = $1) AS sp', [e.s]);
  const world = await one('SELECT COALESCE((SELECT current_version FROM public.conversation_world_thread_identity_clocks WHERE user_id = $1), 0)::text AS v', [e.u]);
  return (await server(exchangeSql(fn), [null, e.s, e.u, e.userTurn, randomUUID(), JSON.stringify(u.units), JSON.stringify(u.bundles), JSON.stringify(u.threads),
    JSON.stringify(u.lifecycles), JSON.stringify(u.live), e.assistantTurn, randomUUID(), JSON.stringify(r.units), JSON.stringify(r.bundles),
    JSON.stringify(r.threads), JSON.stringify(r.lifecycles), JSON.stringify(r.live), ...PROVENANCE, ...FOCUS_PROVENANCE, ...THREAD_PROVENANCE,
    ...CONTINUITY_PROVENANCE, 'live-focus-reducer-v1', clock.sp, world.v]))[0];
}
const interpreted = (e) => commitExchange(e, 'server_commit_interpreted_exchange_v1');
/** What the exchange left: its units (evidence) and its interpretations. */
const leftBy = (e) => one(`SELECT (SELECT count(*)::int FROM public.conversation_units u WHERE u.source_turn_id IN ($1, $2)) AS units,
    (SELECT count(*)::int FROM public.conversation_unit_focus_semantics f JOIN public.conversation_units u ON u.id = f.cu_id
      WHERE u.source_turn_id IN ($1, $2)) AS interpretations`, [e.userTurn, e.assistantTurn]);
const NOTHING = { units: 0, interpretations: 0 };
const WRITTEN = { units: 2, interpretations: 2 };
/** The interpreted commit inside one transaction: its answer and the marker read after it, before the commit. */
async function interpretedWithMarker(e) {
  await q('BEGIN');
  try {
    const r = await interpreted(e);
    const m = await marker();
    await q('COMMIT');
    return { r, m };
  } catch (error) { await q('ROLLBACK'); throw error; }
}
const HALF_SQL = `SELECT * FROM public.server_commit_interpreted_call_half_v1(${Array.from({ length: 40 }, (_, i) => `$${i + 1}`).join(',')})`;
const halfArgs = (u, s) => [null, s, u, ...Array.from({ length: 37 }, () => null)];
const KNOWLEDGE = (fn) => `SELECT public.${fn}($1, $2, $3, $4::jsonb, $5, $6, $7) AS o`;
const understand = async (fn, u, thread, name, at) => (await server(KNOWLEDGE(fn), [u, thread, name, '[]', 'verify-0270-v1', at.s, at.sp]))[0].o;
const nameOf = async (thread) => (await one('SELECT (SELECT name_text FROM public.conversation_thread_semantic_names WHERE thread_id = $1) AS n', [thread])).n;

// ---------------------------------------------------------------------------------- evidence items, statements, topics
const ref = (unit, owner = 'STATED') => ({ cuId: unit.id, owner });
const item = (references, extra = {}) => ({ itemId: randomUUID(), responsibility: 'INTERPRETATION', itemClass: 'KNOWLEDGE', itemKind: 'TOPIC_GIST',
  promptVersion: 'verify-0270-v1', references, ...extra });
async function applied(u, it) {
  const [r] = await server('SELECT outcome, reason_code, item_id FROM public.server_record_evidence_item_v1($1, $2::jsonb)', [u, JSON.stringify(it)]);
  assert.deepEqual([r.outcome, r.item_id], ['APPLIED', it.itemId], `the evidence item is applied (${r.reason_code})`);
  return it.itemId;
}
const state = async (u, itemId, text) => (await server('SELECT public.server_record_evidence_statement_v1($1, $2, $3) AS o', [u, itemId, text]))[0].o;
const statementOf = async (itemId) => (await one('SELECT (SELECT statement FROM cognition_private.evidence_statements WHERE item_id = $1) AS s', [itemId])).s;
const readable = async (u, itemId) => (await one('SELECT cognition_private.evidence_statement_readable_v1($1, $2) AS r', [u, itemId])).r;
const has = async (rel, id, col = 'id') => (await count(`SELECT count(*) FROM ${rel} WHERE ${col} = $1`, [id])) > 0;
async function revise(u, revision) {
  const full = { revisionId: randomUUID(), author: 'INTERPRETATION', reasonCode: 'VERIFY_0270', promptVersion: 'verify-0270-v1', ...revision };
  const [r] = await server('SELECT outcome, reason_code, revision_id FROM public.server_record_understanding_revision_v1($1, $2::jsonb)', [u, JSON.stringify(full)]);
  assert.deepEqual([r.outcome, r.revision_id], ['APPLIED', full.revisionId], `the revision is applied (${r.reason_code})`);
  return full.revisionId;
}
const topics = (u, s = null) => server('SELECT thread_id, name_text, gist, last_alive_at IS NOT NULL AS alive, in_session, head_revision_id FROM public.server_read_interpretation_topics_v1($1, $2)', [u, s]);
const topicOf = async (u, thread, s = null) => (await topics(u, s)).find((t) => t.thread_id === thread) ?? null;
/** The person's deletion command and the worker that erases what it opened. */
const del = async (u, kind, id) => (await b.query('SELECT outcome FROM public.server_delete_my_cognitive_subject_v1($1, $2, $3, $4)', [u, randomUUID(), kind, id])).rows[0].outcome;
async function workerErases(u, kind, id) {
  const run = (await one('SELECT id FROM cognition_private.erasure_runs WHERE user_id = $1 AND subject_kind = $2 AND subject_id = $3', [u, kind, id])).id;
  const claimed = (await server('SELECT run_id FROM public.server_claim_cognitive_erasures_v1(500)')).map((r) => r.run_id);
  assert.ok(claimed.includes(run), 'the worker claims the run the person\'s command opened');
  for (let i = 0; i < 60; i += 1) {
    const [r] = await server('SELECT * FROM public.server_erase_cognitive_run_v1($1, $2)', [run, 11]);
    if (r.outcome !== 'IN_PROGRESS') return r.outcome;
  }
  throw new Error('the erasure did not finish in 60 passes');
}

// ------------------------------------------------------------------------------------------------- unsettled analysis
const decide = async (u, record) => (await server('SELECT public.server_record_cognitive_decision_v1($1, $2::jsonb) AS id', [u, JSON.stringify(record)]))[0].id;
const OUTCOME_OF = { KNOWLEDGE_CHANGED: 'APPLIED', UNDERSTOOD_NOTHING_NEW: 'NO_CHANGE', PARTLY_UNDERSTOOD: 'APPLIED', NOT_YET_CLEAR: 'NO_CHANGE', FAILED_OWED: 'FAILED_OWED' };
const analysed = (u, s, turn, cognitive, responsibility = 'INTERPRETATION') => decide(u, { responsibility, mode: 'ACTIVE', decisionKind: 'ANALYSIS_OUTCOME',
  outcome: OUTCOME_OF[cognitive], reasonCode: cognitive, subjectIds: [turn], sessionId: s });
const unsettled = (u, s = null, limit = 100) => server('SELECT decision_id, source_turn_id, session_id, cognitive_outcome, attempts FROM public.server_unsettled_analysis_v1($1, $2, $3)', [u, s, limit]);
const age = (ids) => replica(() => q("UPDATE cognition_private.decision_records SET recorded_at = recorded_at - interval '91 days' WHERE id = ANY($1::uuid[])", [ids]));
const prune = async () => Number((await server('SELECT public.server_prune_cognitive_decisions_v1(1000) AS n'))[0].n);
const recordIds = async (ids) => (await rows('SELECT id FROM cognition_private.decision_records WHERE id = ANY($1::uuid[])', [ids])).map((r) => r.id).sort();

// ---------------------------------------------------------------------------------------------------------- scenarios
async function catalogue(report) {
  await report.section('C1 the ledger admits INTERPRETATION and CONSOLIDATION and refuses an unknown family', async () => {
    const u = await person();
    const begin = (family) => server('SELECT * FROM public.begin_ai_provider_call_v1($1::uuid,$2::uuid,$3::uuid,$4::uuid,$5::text,$6::text,$7::text,$8::text,$9::text)',
      [randomUUID(), u, null, null, 'OPENAI', 'gpt-5-mini', 'OPENAI_RESPONSES_CREATE', family, null]);
    for (const family of ['INTERPRETATION', 'CONSOLIDATION']) {
      await begin(family);
      assert.equal(await count('SELECT count(*) FROM public.ai_provider_calls WHERE user_id = $1 AND feature_family = $2', [u, family]), 1, `${family} is admitted`);
    }
    await refusedCode(() => begin('INTERPRETATION_UNKNOWN'), '23514');
    const def = (await one("SELECT pg_get_constraintdef(oid) d FROM pg_constraint WHERE conname = 'ai_provider_calls_feature_family_check'")).d;
    const families = def.match(/'[A-Z_]+'::text/gu).map((f) => f.slice(1, f.indexOf("'", 1)));
    assert.deepEqual(families.slice(families.indexOf('LIVE_ATTENTION_EVALUATION'), families.indexOf('VOICE_NOTE_TRANSCRIPTION')),
      ['LIVE_ATTENTION_EVALUATION', 'INTERPRETATION', 'CONSOLIDATION'], 'exactly the two families, after the text families');
    assert.equal(families.at(-1), 'READING_RETRIEVAL_EMBEDDING', '0214\'s family is kept');
    assert.match((await one('SELECT prosrc s FROM pg_proc WHERE oid = $1::regprocedure', ['public.server_settle_call_analysis_item_v1(uuid,uuid,integer,text,uuid,text,text)'])).s,
      /'THREAD_CONTINUITY',\s+'INTERPRETATION'/u, '0231\'s refund counts an INTERPRETATION row as an analysis attempt');
  });
  await report.section('C2 the wrappers have the wrapped arguments and answers; server channel only; the marker has three setters', async () => {
    for (const [wrapper, wrapped] of WRAPPED) {
      const [w, o] = await Promise.all([wrapper, wrapped].map((n) => one(`SELECT pg_get_function_identity_arguments(p.oid) args, pg_get_function_result(p.oid) result
          FROM pg_proc p WHERE p.pronamespace = 'public'::regnamespace AND p.proname = $1`, [n])));
      assert.deepEqual(w, o, `${wrapper} has the arguments and the answer of ${wrapped}`);
    }
    const posture = await rows(`SELECT p.proname, p.prosecdef definer, pg_get_userbyid(p.proowner) owner, p.proconfig config,
        has_function_privilege('service_role', p.oid, 'EXECUTE') service, has_function_privilege('authenticated', p.oid, 'EXECUTE') authed,
        has_function_privilege('anon', p.oid, 'EXECUTE') anon FROM pg_proc p WHERE p.pronamespace = 'public'::regnamespace AND p.proname = ANY($1::text[])`, [PUBLIC_NEW]);
    assert.deepEqual(posture.map((p) => p.proname).sort(), [...PUBLIC_NEW].sort(), 'one of each');
    for (const p of posture) assert.deepEqual([p.definer, p.owner, p.config, p.service, p.authed, p.anon], [true, 'postgres', ['search_path=""'], true, false, false], p.proname);
    assert.equal(await count(`SELECT count(*) FROM pg_roles r CROSS JOIN pg_proc p WHERE r.rolname IN ('anon', 'authenticated', 'service_role')
        AND p.pronamespace = 'cognition_private'::regnamespace AND has_function_privilege(r.rolname, p.oid, 'EXECUTE')`), 0, 'no application role executes an internal');
    assert.equal(await count(`SELECT count(*) FROM pg_roles r WHERE r.rolname IN ('anon', 'authenticated', 'service_role')
        AND has_table_privilege(r.rolname, 'cognition_private.evidence_statements', 'SELECT,INSERT,UPDATE,DELETE')`), 0, 'no application role touches the statements');
    const setters = (await rows("SELECT p.proname FROM pg_proc p WHERE p.prosrc LIKE '%set_config(''qandeel.cognition_writer''%' ORDER BY 1")).map((r) => r.proname);
    // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 Stage 2 focused completion (0278, 2026-12-18; declared; D-2): the establishment
    // at the consolidation instant is the new chain's own writer of a topic and its Home, and sets the marker around those two
    // inserts only (restored before anything else is written). 0236's fence still decides: only a person whose INTERPRETATION is ACTIVE.
    const established = (await rows("SELECT to_regprocedure('public.server_establish_consolidated_topic_v1(uuid,jsonb,text,jsonb)') IS NOT NULL AS ok"))[0].ok;
    // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 Stage 3 (0281, 2026-12-20; declared; Stage 3 contract §2.2 SPLIT): a SPLIT's
    // topic is established at the act's instant by 0278's rules; its establishment sets the marker around its topic inserts only,
    // and only for a person whose INTERPRETATION is ACTIVE (restored before anything else is written).
    const split = (await rows("SELECT to_regprocedure('cognition_private.act_establish_split_topic_v1(uuid,uuid,uuid[])') IS NOT NULL AS ok"))[0].ok;
    assert.deepEqual(setters, [...WRAPPED.map(([w]) => w), ...(established ? ['server_establish_consolidated_topic_v1'] : []),
      ...(split ? ['act_establish_split_topic_v1'] : [])].sort(), 'only the three wrappers (and, from 0278, the consolidated establishment; from 0281, a SPLIT\'s establishment) set the marker');
    assert.equal((await one("SELECT coverage c FROM account_erasure_private.coverage_registry WHERE relation = 'cognition_private.evidence_statements'")).c, 'ACCOUNT_CASCADE');
  });
}

async function writer(report) {
  await report.section('L1 LEGACY: the present commit is unaffected; the wrappers refuse and write nothing; the reader is silent', async () => {
    const u = await granted();
    const s = await newSession(u);
    const e1 = await exchange(u, s);
    await commitExchange(e1);
    assert.deepEqual(await leftBy(e1), WRITTEN, 'the present writer writes its interpretation as before');
    const e2 = await exchange(u, s);
    await refused(() => interpreted(e2), 'DISCARD_INTERPRETATION_NOT_ACTIVE');
    assert.deepEqual(await leftBy(e2), NOTHING);
    assert.equal(await marker(), '');
    await refused(() => server(HALF_SQL, halfArgs(u, s)), 'DISCARD_INTERPRETATION_NOT_ACTIVE');
    const [cu] = await units(u, await newSession(u), ['USER']);
    const t = await topic(u, cu.s, cu);
    assert.equal(await understand('server_record_interpreted_thread_knowledge_v1', u, t, 'اسم اصطناعي', cu), 'DISCARDED');
    assert.equal(await nameOf(t), null);
    assert.equal(await understand('server_record_thread_semantic_knowledge_v1', u, t, 'اسم اصطناعي', cu), 'RECORDED', 'the present name writer is unaffected');
    assert.deepEqual(await topics(u, s), [], 'nothing is supplied to an interpretation that does not run');
  });
  await report.section('A1 ACTIVE: the present writer is stopped; the interpreted commit writes the same tables; the marker is reset', async () => {
    const u = await granted('ACTIVE');
    const s = await newSession(u);
    const [cu] = await units(u, s, ['USER']);
    const before = await focusesOf(u);
    await refused(await presentFocus(u, s, cu), 'DISCARD_LEGACY_WRITER_STOPPED');
    const e = await exchange(u, s);
    await refused(() => commitExchange(e), 'DISCARD_LEGACY_WRITER_STOPPED');
    assert.deepEqual(await leftBy(e), NOTHING);
    const { m } = await interpretedWithMarker(e);
    assert.deepEqual(await leftBy(e), WRITTEN, 'the interpretation writer writes the frozen tables through the same commit');
    assert.equal(m, '', 'the marker is reset before the wrapper returns');
    assert.equal(await focusesOf(u), before);
    await refused(await presentFocus(u, s, cu), 'DISCARD_LEGACY_WRITER_STOPPED');
  });
  await report.section('A2 the marker admits an INTERPRETATION table of an ACTIVE person only', async () => {
    const u = await granted('ACTIVE');
    await setMode(u, 'READING_FORMATION', 'ACTIVE');
    const s = await newSession(u);
    const [cu] = await units(u, s, ['USER']);
    const insert = await presentFocus(u, s, cu);
    const before = await focusesOf(u);
    await q('BEGIN'); await setMarker(); await insert(); await q('COMMIT');
    assert.equal(await focusesOf(u), before + 1, 'the marked write proceeds');
    await refused(async () => { await q('BEGIN'); await setMarker(); await generatedReading(u, s); }, 'DISCARD_LEGACY_WRITER_STOPPED');
    const admitted = async (relation) => {
      await q('BEGIN');
      try { await setMarker(); return (await one('SELECT cognition_private.interpretation_writer_admitted_v1($1, $2) AS x', [u, relation])).x; } finally { await q('ROLLBACK'); }
    };
    assert.deepEqual([await admitted('public.conversation_threads'), await admitted('public.reading_embeddings'), await admitted('public.memories'),
      await admitted('cognition_private.evidence_items')], [true, false, false, false], 'never the Reading meaning index, another responsibility or an unmapped table');
    assert.equal((await one('SELECT cognition_private.interpretation_writer_admitted_v1($1, $2) AS x', [u, 'public.conversation_threads'])).x, false, 'never without the marker');
  });
  await report.section('H1 HELD is refused even with the marker; SHADOW has no new writer', async () => {
    const u = await granted('ACTIVE');
    const s = await newSession(u);
    const [cu] = await units(u, s, ['USER']);
    const e = await exchange(u, s);
    await setMode(u, 'INTERPRETATION', 'HELD');
    const insert = await presentFocus(u, s, cu);
    await refused(async () => { await q('BEGIN'); await setMarker(); await insert(); }, 'DISCARD_LEGACY_WRITER_STOPPED');
    await refused(() => interpreted(e), 'DISCARD_INTERPRETATION_NOT_ACTIVE');
    assert.deepEqual(await leftBy(e), NOTHING);
    const shadow = await granted('SHADOW');
    const e2 = await exchange(shadow, await newSession(shadow));
    await refused(() => interpreted(e2), 'DISCARD_INTERPRETATION_NOT_ACTIVE');
    assert.deepEqual(await leftBy(e2), NOTHING);
    await commitExchange(e2);
    assert.deepEqual(await leftBy(e2), WRITTEN, 'under SHADOW the present writer writes');
  });
}

async function privacy(report) {
  await report.section('P1 the marker never weakens a pause: the interpreted commit is discarded by the 0236 fence', async () => {
    const u = await granted('ACTIVE');
    const s = await newSession(u);
    const e = await exchange(u, s);
    await pause(u);
    await refused(() => interpreted(e), 'DISCARD_NOT_PERMITTED');
    assert.deepEqual(await leftBy(e), NOTHING);
    assert.equal(await marker(), '');
    const [cu] = await units(u, s, ['USER']);
    const insert = await presentFocus(u, s, cu);
    await refused(async () => { await q('BEGIN'); await setMarker(); await insert(); }, 'DISCARD_NOT_PERMITTED');
  });
  await report.section('P2 ... nor a deletion: the conversation suppressed before the commit', async () => {
    const u = await granted('ACTIVE');
    const s = await newSession(u);
    const e = await exchange(u, s);
    assert.equal(await suppress(u, 'SESSION', [s]), 'SUPPRESSED');
    // The deletion moved the person's consent epoch on: the work that began before it meets that first (0236 W1).
    await refused(() => interpreted(e), 'DISCARD_CONSENT_CHANGED');
    assert.deepEqual(await leftBy(e), NOTHING);
    const later = await exchange(u, s);
    await refused(() => interpreted(later), 'DISCARD_SUPPRESSED');
    assert.deepEqual(await leftBy(later), NOTHING, 'new work in the barred conversation');
    assert.equal(await marker(), '');
  });
  await report.section('P3 ... nor the consent epoch: evidence of an earlier epoch is discarded, marker or not', async () => {
    const u = await granted('ACTIVE');
    const s = await newSession(u);
    const e = await exchange(u, s);
    const epoch = async () => Number((await one('SELECT epoch FROM cognition_private.consent_heads WHERE user_id = $1', [u])).epoch);
    const first = await epoch();
    assert.equal((await command('server_withdraw_cognitive_consent_v1', u)).rows[0].outcome, 'WITHDRAWN');
    await grant(u);
    assert.ok((await epoch()) > first, 'a withdrawal and a new grant begin a new consent epoch');
    await refused(() => interpreted(e), 'DISCARD_CONSENT_CHANGED');
    assert.deepEqual(await leftBy(e), NOTHING);
  });
  await report.section('K1 ANDEEL\'s names: the wrapper records under ACTIVE only; a pause still discards through it', async () => {
    const u = await granted('ACTIVE');
    const s = await newSession(u);
    const [cu, cu2] = await units(u, s, ['USER', 'USER']);
    const t = await topic(u, s, cu);
    assert.equal(await understand('server_record_thread_semantic_knowledge_v1', u, t, 'اسم اصطناعي', cu), 'DISCARDED', 'the present name writer is stopped (0252)');
    assert.equal(await nameOf(t), null);
    await q('BEGIN');
    const answer = await understand('server_record_interpreted_thread_knowledge_v1', u, t, 'اسم اصطناعي', cu);
    const m = await marker();
    await q('COMMIT');
    assert.deepEqual([answer, m, await nameOf(t)], ['RECORDED', '', 'اسم اصطناعي']);
    const t2 = await topic(u, s, cu2);
    await pause(u);
    assert.equal(await understand('server_record_interpreted_thread_knowledge_v1', u, t2, 'اسم ثان', cu2), 'DISCARDED', 'a paused person is still discarded');
    assert.equal(await nameOf(t2), null);
    for (const mode of ['HELD', 'SHADOW']) {
      const p = await granted(mode);
      const [c] = await units(p, await newSession(p), ['USER']);
      const pt = await topic(p, c.s, c);
      assert.equal(await understand('server_record_interpreted_thread_knowledge_v1', p, pt, 'اسم اصطناعي', c), 'DISCARDED', mode);
      assert.equal(await nameOf(pt), null, mode);
      assert.equal(await marker(), '');
    }
  });
}

async function statements(report) {
  await report.section('S1 statements: recorded, replayed, immutable; NOT_FOUND; DISCARDED on a pause or a HELD responsibility', async () => {
    const u = await granted('ACTIVE');
    const other = await granted('ACTIVE');
    const s = await newSession(u);
    const [cu, cu2] = await units(u, s, ['USER', 'USER']);
    const it = await applied(u, item([ref(cu)], { sessionId: s, sourceCuId: cu.id }));
    assert.equal(await state(u, it, 'جملة اصطناعية عن الموضوع'), 'RECORDED');
    assert.equal(await state(u, it, 'جملة اصطناعية عن الموضوع'), 'RECORDED', 'a replay answers as recorded');
    assert.deepEqual([await statementOf(it), await readable(u, it)], ['جملة اصطناعية عن الموضوع', true]);
    await refusedCode(() => state(u, it, 'جملة أخرى'), '23505', /COGNITION_EVIDENCE_STATEMENT_IMMUTABLE/u);
    await refusedCode(() => q("UPDATE cognition_private.evidence_statements SET statement = 'y' WHERE item_id = $1", [it]), '55000', /APPEND_ONLY/u);
    await refusedCode(() => q('DELETE FROM cognition_private.evidence_statements WHERE item_id = $1', [it]), '55000', /APPEND_ONLY/u);
    assert.equal(await statementOf(it), 'جملة اصطناعية عن الموضوع');
    assert.equal(await state(u, randomUUID(), 'x'), 'NOT_FOUND');
    assert.equal(await state(other, it, 'x'), 'NOT_FOUND', 'another person\'s item is not found');
    assert.equal(await readable(other, it), false);
    await refusedCode(() => state(u, it, 'two\nlines'), '22023');
    await refusedCode(() => state(u, it, ''), '22023');
    const held = await applied(u, item([ref(cu2)], { sessionId: s, sourceCuId: cu2.id }));
    await setMode(u, 'INTERPRETATION', 'HELD');
    assert.equal(await state(u, held, 'x'), 'DISCARDED', 'HELD: no writer');
    await setMode(u, 'INTERPRETATION', 'ACTIVE');
    await pause(u);
    assert.equal(await state(u, held, 'x'), 'DISCARDED', 'a pause');
    await refused(() => q('INSERT INTO cognition_private.evidence_statements (item_id, user_id, statement, reference_count) VALUES ($1, $2, $3, 1)', [held, u, 'x']),
      'DISCARD_NOT_PERMITTED');
    assert.equal(await statementOf(held), null);
  });
  await report.section('S2 the topics reader: name, gist, last-alive, in-session, ledger head; the bar; silent under HELD', async () => {
    const u = await granted('ACTIVE');
    const s = await newSession(u);
    const s2 = await newSession(u);
    const [cu, cuB] = await units(u, s, ['USER', 'USER']);
    const [far] = await units(u, s2, ['USER']);
    const t = await topic(u, s, cu);
    const bare = await topic(u, s, cuB);
    assert.deepEqual(await topicOf(u, bare, s), { thread_id: bare, name_text: null, gist: null, alive: true, in_session: true, head_revision_id: null },
      'a topic with no revision: no head');
    const named = await revise(u, { kind: 'NAME', threadId: t, nameText: 'اسم الموضوع', basisRevisionId: null, evidenceItemId: await applied(u, item([ref(cu)], { subjectId: t })) });
    assert.equal((await topicOf(u, t, s)).head_revision_id, named, 'the head is the APPLIED NAME revision');
    const gistItem = await applied(u, item([ref(cu), ref(far)], { subjectId: t }));
    assert.equal(await state(u, gistItem, 'خلاصة اصطناعية للموضوع'), 'RECORDED');
    const gist = await revise(u, { kind: 'GIST', threadId: t, basisRevisionId: named, evidenceItemId: gistItem });
    assert.deepEqual(await topicOf(u, t, s), { thread_id: t, name_text: 'اسم الموضوع', gist: 'خلاصة اصطناعية للموضوع', alive: true, in_session: true, head_revision_id: gist });
    assert.equal((await topicOf(u, t, s2)).in_session, false, 'not bound in another conversation');
    assert.equal((await topicOf(u, t, null)).in_session, false);
    // The gist rests also on a unit of the second conversation: barring it bars the gist, not the topic.
    assert.equal(await suppress(u, 'SESSION', [s2]), 'SUPPRESSED');
    assert.equal(await readable(u, gistItem), false);
    assert.deepEqual([(await topicOf(u, t, s)).name_text, (await topicOf(u, t, s)).gist], ['اسم الموضوع', null], 'a gist resting on a barred conversation is not supplied');
    assert.equal(await suppress(u, 'THREAD', [bare]), 'SUPPRESSED');
    assert.equal(await topicOf(u, bare, s), null, 'a barred topic is not supplied');
    await setMode(u, 'INTERPRETATION', 'HELD');
    assert.deepEqual(await topics(u, s), [], 'HELD: the interpretation does not run');
    await setMode(u, 'INTERPRETATION', 'SHADOW');
    assert.equal((await topicOf(u, t, s)).name_text, 'اسم الموضوع', 'SHADOW reads what ACTIVE reads');
  });
  await report.section('S3 erasure by lineage: barred at the command; erased with its item; a kept item loses its statement', async () => {
    const u = await granted('ACTIVE');
    const [keep] = await units(u, await newSession(u), ['USER']);
    const gone = await newSession(u);
    const [g1, g2] = await units(u, gone, ['USER', 'USER']);
    const only = await applied(u, item([ref(g1)], { sessionId: gone, sourceCuId: g1.id }));
    const mixed = await applied(u, item([ref(keep), ref(g2)]));
    assert.equal(await state(u, only, 'جملة من المحادثة المحذوفة'), 'RECORDED');
    assert.equal(await state(u, mixed, 'جملة من محادثتين'), 'RECORDED');
    assert.deepEqual([await readable(u, only), await readable(u, mixed)], [true, true]);
    await del(u, 'SESSION', gone);
    assert.deepEqual([await readable(u, only), await readable(u, mixed)], [false, false], 'barred from the command\'s commit, before any physical erasure');
    await workerErases(u, 'SESSION', gone);
    assert.deepEqual([await has('cognition_private.evidence_items', only), await statementOf(only)], [false, null], 'the item and its statement are erased');
    assert.deepEqual([await has('cognition_private.evidence_items', mixed), await statementOf(mixed)], [true, null],
      'the item is kept on its independent evidence; the statement formed from the deleted words is not');
    assert.equal(await count('SELECT count(*) FROM cognition_private.evidence_references WHERE item_id = $1', [mixed]), 1);
  });
  await report.section('S4 the governed erasure cascades from the item; outside it the item cannot be deleted', async () => {
    const u = await granted('ACTIVE');
    const [cu] = await units(u, await newSession(u), ['USER']);
    const it = await applied(u, item([ref(cu)]));
    assert.equal(await state(u, it, 'جملة'), 'RECORDED');
    await refusedCode(() => q('DELETE FROM cognition_private.evidence_items WHERE id = $1', [it]), '55000', /APPEND_ONLY/u);
    await q('BEGIN');
    try {
      // The verifier stands in for 0237's gate (erase_run_v1 opens it for its own transaction): the two definers that
      // decide it are answered true here, in a transaction that is rolled back.
      await q("SELECT set_config('qandeel.personal_erasure', txid_current()::text, true)");
      await rewrite('personal_data_private.personal_erasure_authorized_v1()', 'SELECT EXISTS (', 'SELECT true OR EXISTS (');
      await q('DELETE FROM cognition_private.evidence_items WHERE id = $1', [it]);
      assert.equal(await statementOf(it), null, 'the statement goes with its item');
    } finally { await q('ROLLBACK'); }
    assert.equal(await statementOf(it), 'جملة');
  });
}

async function unsettledAnalysis(report) {
  await report.section('U1 unsettled analysis: latest outcome wins, oldest first, bounded by consolidation attempts, logged', async () => {
    const u = await granted('ACTIVE');
    const s = await newSession(u);
    const other = await newSession(u);
    const [t1, t2, t3, t4] = (await units(u, s, ['USER', 'USER', 'USER', 'USER'])).map((x) => x.turn);
    const reads = () => count("SELECT count(*) FROM cognition_private.decision_record_reads WHERE user_id = $1 AND reader = 'cognition.unsettled-analysis' AND purpose_code = 'OWED_WORK'", [u]);
    const logged = await reads();
    const d1 = await analysed(u, s, t1, 'PARTLY_UNDERSTOOD');
    await analysed(u, s, t2, 'NOT_YET_CLEAR');
    await analysed(u, s, t2, 'KNOWLEDGE_CHANGED');
    const d3 = await analysed(u, s, t3, 'FAILED_OWED');
    await analysed(u, s, t4, 'UNDERSTOOD_NOTHING_NEW');
    assert.deepEqual((await unsettled(u, s)).map((r) => [r.decision_id, r.source_turn_id, r.session_id, r.cognitive_outcome, r.attempts]),
      [[d1, t1, s, 'PARTLY_UNDERSTOOD', 0], [d3, t3, s, 'FAILED_OWED', 0]], 'the settled turn and the understood one are not offered');
    assert.equal(await reads(), logged + 1, 'the read is logged');
    assert.deepEqual((await unsettled(u, null)).map((r) => r.source_turn_id), [t1, t3], 'every conversation');
    assert.deepEqual(await unsettled(u, other), [], 'another conversation');
    assert.deepEqual((await unsettled(u, s, 1)).map((r) => r.source_turn_id), [t1], 'oldest first, within the limit');
    await analysed(u, s, t1, 'NOT_YET_CLEAR', 'CONSOLIDATION');
    const again = await analysed(u, s, t1, 'NOT_YET_CLEAR', 'CONSOLIDATION');
    assert.deepEqual((await unsettled(u, s)).map((r) => [r.decision_id, r.cognitive_outcome, r.attempts]), [[d3, 'FAILED_OWED', 0], [again, 'NOT_YET_CLEAR', 2]],
      'the latest outcome of the turn is the one offered, with its attempts');
    await analysed(u, s, t1, 'NOT_YET_CLEAR', 'CONSOLIDATION');
    assert.deepEqual((await unsettled(u, s)).map((r) => r.source_turn_id), [t3], 'three consolidation attempts: no longer offered (never an endless loop)');
    await pause(u);
    assert.deepEqual((await unsettled(u, s)).map((r) => r.source_turn_id), [t3], 'a pause keeps the work (it is processed, or discarded, at the fence)');
    assert.equal((await command('server_withdraw_cognitive_consent_v1', u)).rows[0].outcome, 'WITHDRAWN');
    assert.deepEqual(await unsettled(u, s), [], 'a withdrawal: nothing is offered');
    assert.deepEqual((await rows("SELECT DISTINCT reason_code FROM cognition_private.decision_records WHERE user_id = $1 AND decision_kind = 'ANALYSIS_OUTCOME' ORDER BY 1", [u])).map((r) => r.reason_code),
      ['KNOWLEDGE_CHANGED', 'UNDERSTOOD_NOTHING_NEW'], 'and every unsettled outcome is erased with the person\'s owed work (none is left to stand as the latest)');
  });
  await report.section('U2 the 90-day prune keeps unsettled analysis while it is offered; the settled and the exhausted age out', async () => {
    const u = await granted('ACTIVE');
    const s = await newSession(u);
    const [t1, t2, t3] = (await units(u, s, ['USER', 'USER', 'USER'])).map((x) => x.turn);
    // Offered after one attempt: both outcomes are kept (the attempt count never ages out from under an offered turn).
    const kept = [await analysed(u, s, t1, 'PARTLY_UNDERSTOOD'), await analysed(u, s, t1, 'NOT_YET_CLEAR', 'CONSOLIDATION')].sort();
    const settled = [await analysed(u, s, t2, 'NOT_YET_CLEAR'), await analysed(u, s, t2, 'KNOWLEDGE_CHANGED')];
    const exhausted = [await analysed(u, s, t3, 'NOT_YET_CLEAR')];
    for (let i = 0; i < 3; i += 1) exhausted.push(await analysed(u, s, t3, 'NOT_YET_CLEAR', 'CONSOLIDATION'));
    await age([...kept, ...settled, ...exhausted]);
    await prune();
    assert.deepEqual(await recordIds([...kept, ...settled, ...exhausted]), kept, 'only the outcomes of a turn still offered outlive 90 days');
    assert.deepEqual((await unsettled(u, s)).map((r) => [r.source_turn_id, r.attempts]), [[t1, 1]]);
  });
  await report.section('U3 the conversation\'s deletion erases its unsettled analysis and keeps a settled outcome', async () => {
    const u = await granted('ACTIVE');
    const s = await newSession(u);
    const keep = await newSession(u);
    const [t1, t2] = (await units(u, s, ['USER', 'USER'])).map((x) => x.turn);
    const [k1] = (await units(u, keep, ['USER'])).map((x) => x.turn);
    const open = await analysed(u, s, t1, 'NOT_YET_CLEAR');
    const done = await analysed(u, s, t2, 'KNOWLEDGE_CHANGED');
    const elsewhere = await analysed(u, keep, k1, 'PARTLY_UNDERSTOOD');
    await refusedCode(() => q('DELETE FROM cognition_private.decision_records WHERE id = $1', [open]), '55000', /APPEND_ONLY/u);
    assert.equal(await suppress(u, 'SESSION', [s]), 'SUPPRESSED');
    assert.deepEqual(await recordIds([open, done, elsewhere]), [done, elsewhere].sort(), 'the deleted conversation\'s unsettled outcome is erased in the command');
    assert.deepEqual((await unsettled(u, null)).map((r) => r.decision_id), [elsewhere]);
  });
}

async function controls(report) {
  await report.section('N1 NEGATIVE CONTROL: the write fence without the admission - the marked write is stopped under ACTIVE', async () => {
    const u = await granted('ACTIVE');
    const s = await newSession(u);
    const [cu] = await units(u, s, ['USER']);
    const insert = await presentFocus(u, s, cu);
    await q('BEGIN');
    let error = null;
    try {
      await rewrite(FENCE, "IF NOT cognition_private.interpretation_writer_admitted_v1((v_row ->> 'user_id')::uuid, TG_TABLE_SCHEMA || '.' || TG_TABLE_NAME) THEN", 'IF true THEN');
      await setMarker();
      await q('SAVEPOINT control');
      try { await insert(); } catch (e) { error = e; await q('ROLLBACK TO SAVEPOINT control'); }
    } finally { await q('ROLLBACK'); }
    assert.deepEqual([error?.code, error?.detail], ['PT409', 'DISCARD_LEGACY_WRITER_STOPPED'], 'without 0270\'s clause no writer writes under ACTIVE');
    await q('BEGIN'); await setMarker(); await insert(); await q('COMMIT');
  });
  await report.section('N2 NEGATIVE CONTROL: an admission that does not require ACTIVE - the marked write is written under HELD', async () => {
    const u = await granted('HELD');
    const s = await newSession(u);
    const [cu] = await units(u, s, ['USER']);
    const insert = await presentFocus(u, s, cu);
    const before = await focusesOf(u);
    await q('BEGIN');
    try {
      await rewrite(ADMITTED, 'AND cognition_private.interpretation_active_v1(p_user_id)', '');
      await setMarker();
      await insert();
      assert.equal(await focusesOf(u), before + 1, 'without the ACTIVE conjunct a HELD responsibility has a writer');
    } finally { await q('ROLLBACK'); }
    await refused(async () => { await q('BEGIN'); await setMarker(); await insert(); }, 'DISCARD_LEGACY_WRITER_STOPPED');
    assert.equal(await focusesOf(u), before);
  });
  await report.section('N3 NEGATIVE CONTROL: without the statement fence - a paused person\'s statement is written', async () => {
    const u = await granted('ACTIVE');
    const [cu] = await units(u, await newSession(u), ['USER']);
    const it = await applied(u, item([ref(cu)]));
    await pause(u);
    await q('BEGIN');
    try {
      await q('ALTER TABLE cognition_private.evidence_statements DISABLE TRIGGER evidence_statements_cognition_fence');
      assert.equal(await state(u, it, 'جملة'), 'RECORDED', 'without the fence the pause does not stop the statement');
    } finally { await q('ROLLBACK'); }
    assert.equal(await state(u, it, 'جملة'), 'DISCARDED');
    assert.equal(await statementOf(it), null);
  });
  await report.section('N4 NEGATIVE CONTROL: the read fence without its completeness rule - a statement that lost a reference is readable', async () => {
    const u = await granted('ACTIVE');
    const [c1] = await units(u, await newSession(u), ['USER']);
    const [c2] = await units(u, await newSession(u), ['USER']);
    const it = await applied(u, item([ref(c1), ref(c2)]));
    assert.equal(await state(u, it, 'جملة من مرجعين'), 'RECORDED');
    await q('BEGIN');
    try {
      // One of the two references leaves around the guards (what any erasure path does to it): the item still stands on the other.
      await q("SET LOCAL session_replication_role = 'replica'");
      await q('DELETE FROM cognition_private.evidence_references WHERE item_id = $1 AND cu_id = $2', [it, c2.id]);
      await q("SET LOCAL session_replication_role = 'origin'");
      assert.equal(await readable(u, it), false, 'a statement that lost a reference is not readable');
      await rewrite(READABLE, 'AND s.reference_count = (SELECT count(*) FROM cognition_private.evidence_references r WHERE r.item_id = i.id)', '');
      assert.equal(await readable(u, it), true, 'without the rule it would be');
    } finally { await q('ROLLBACK'); }
    assert.equal(await readable(u, it), true);
  });
  await report.section('N5 NEGATIVE CONTROL: the prune without 0270\'s clause - unsettled analysis older than 90 days is deleted', async () => {
    const u = await granted('ACTIVE');
    const s = await newSession(u);
    const [t1] = (await units(u, s, ['USER'])).map((x) => x.turn);
    const kept = await analysed(u, s, t1, 'PARTLY_UNDERSTOOD');
    await age([kept]);
    await prune();
    assert.deepEqual(await recordIds([kept]), [kept]);
    await q('BEGIN');
    try {
      await rewrite(PRUNE, "AND NOT (x.decision_kind = 'ANALYSIS_OUTCOME' AND cardinality(x.subject_ids) >= 1", 'AND NOT (false');
      await prune();
      assert.deepEqual(await recordIds([kept]), [], 'without the clause the unsettled outcome is lost at 90 days');
    } finally { await q('ROLLBACK'); }
    assert.deepEqual(await recordIds([kept]), [kept]);
  });
}

// ----------------------------------------------------------------------------------------------------- erasure, cleanup
async function erase(label = 'E1') {
  for (const u of committedUsers.splice(0)) {
    if ((await count('SELECT count(*) FROM public.users WHERE id = $1', [u])) === 0) { await q('DELETE FROM auth.users WHERE id = $1', [u]).catch(() => undefined); continue; }
    const [del_] = await rows(`INSERT INTO personal_data_private.account_deletions (user_id, command_id, status, requested_at, final_at)
        VALUES ($1, gen_random_uuid(), 'SCHEDULED', clock_timestamp() - interval '8 days', clock_timestamp() - interval '1 day') RETURNING id`, [u]);
    const [{ outcome }] = await server('SELECT public.server_erase_account_v1($1) AS outcome', [del_.id]);
    assert.equal(outcome, 'ERASED', `${label}: the account is erased`);
    assert.equal(await count(`SELECT (SELECT count(*) FROM cognition_private.decision_records WHERE user_id = $1)
      + (SELECT count(*) FROM cognition_private.activation_modes WHERE user_id = $1) + (SELECT count(*) FROM cognition_private.evidence_statements WHERE user_id = $1)
      + (SELECT count(*) FROM cognition_private.evidence_items WHERE user_id = $1) + (SELECT count(*) FROM cognition_private.understanding_revisions WHERE user_id = $1)
      + (SELECT count(*) FROM cognition_private.decision_record_reads WHERE user_id = $1) + (SELECT count(*) FROM cognition_private.consent_heads WHERE user_id = $1)`, [u]), 0,
    `${label}: every cognition row of the account is erased`);
    await replica(async () => {
      await q('DELETE FROM personal_data_private.account_deletions WHERE user_id = $1', [u]);
      await q('DELETE FROM auth.users WHERE id = $1', [u]);
    });
  }
}

runVerifier('0270', async (setStage) => {
  await a.connect(); await b.connect();
  await q("SET lock_timeout = '20s'"); await q("SET statement_timeout = '120s'");
  await b.query("SET lock_timeout = '20s'");
  const report = createScenarioReport('0270', {
    query: q,
    restore: async () => { await q('ROLLBACK').catch(() => undefined); await q('RESET ROLE').catch(() => undefined); await q("SET statement_timeout = '120s'").catch(() => undefined); },
  });
  setStage('catalogue'); await catalogue(report);
  setStage('writer'); await writer(report);
  setStage('privacy'); await privacy(report);
  setStage('statements'); await statements(report);
  setStage('unsettled analysis'); await unsettledAnalysis(report);
  setStage('controls'); await controls(report);
  setStage('erasure');
  await report.section('E1 the account erasure removes every statement, item and decision record of the persons', async () => {
    const before = await count('SELECT count(*) FROM cognition_private.evidence_statements WHERE user_id = ANY($1::uuid[])', [committedUsers]);
    assert.ok(before >= 1 && committedUsers.length >= 1, 'the run left committed persons with statements to erase');
    await erase();
    await removeText();
  });
  report.print();
  report.assertAllPassed();
}, async () => {
  try { await q('ROLLBACK').catch(() => undefined); await erase('cleanup'); await removeText(); } finally {
    await a.end().catch(() => undefined); await b.end().catch(() => undefined);
  }
});
