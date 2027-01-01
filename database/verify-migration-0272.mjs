// Real-PostgreSQL verification for migration 0272 - INTEL-SEMANTIC-REVIEW-01 ARC 1 stage 2, corrective completion
// (QAN-BL-INTEL-29 points 2, 3, 5, 6, 7, 9a: the database half).
//
// Committed scenarios write through the commands the server uses; their synthetic persons are removed by the governed
// account erasure (E1). The Replay scenarios (T*) run inside a transaction that is rolled back, on the Replay runtime's
// own connection. Negative controls rewrite the live definition inside a transaction that is rolled back.
//
//   C1  catalogue: the two server-channel definers; the private internals; the five identity guards; the column and its
//       CHECK; the resume trigger; no new table; every edited server function keeps its definer identity and grants
//   P1  PROVENANCE, directly: a LEGACY writer naming the interpretation identity is refused on a first name and on a
//       relation; its own label is written as before; the marker of a LEGACY person is 0271's refusal, not an admission
//   P2  PROVENANCE, through the commands: the frozen chain's commit carrying the interpretation identity is refused and
//       leaves nothing; with its own constants it commits as before; the interpreted commit and the interpreted knowledge
//       of an ACTIVE person carry the identity on all three batches and on the name
//   H1  HEARING: the preview of spans equals an independent computation of rule UNIT_HEARING_V1 AND the committed summary
//       of units later cut on exactly those spans (a call turn and a voice note); it wrote nothing
//   H2  the preview's read fence: LEGACY / HELD / a pause / a deleted conversation / a written turn / another person's
//       turn / a map of another text / a recording gone - no row; a malformed request is refused
//   D1  DETACHED: refused unless the unit is currently attributed to the named topic; applied, every reader of a unit's
//       topic reads no topic NOW and the earlier positions of its conversation still read the topic; a later
//       re-attribution wins; the field on another kind is refused; LEGACY answers NOT_ACTIVE and writes nothing
//   G1  GROUNDED REVISION: applied whole (item, statement, revision); each refusal - the revision's, the item's, a pause -
//       leaves none of the three and one content-free record; LEGACY / SHADOW / HELD answered as the writers answer
//   G2  the reconciliation decision with grounded elements: one refused element takes the others with it; then applied whole
//   S1  STALENESS, two steps: version moved alone - not stale; topic changed alone - not stale; both - STALE for a NAME,
//       a RELATION, a RETIREMENT and a re-attribution naming the changed topic; a decision naming an unchanged topic applies
//   A1  AUTOMATIC HELD (CONSOLIDATION): repeated terminal failures put it in HELD; enqueue answers HELD_OWED and the scope
//       is owed ONCE; nothing is claimed; the operator's release queues the owed scope again and settles its record
//   A2  AUTOMATIC HELD (RECONCILIATION): the same through reconciliation work; a queued row is owed once; the decision
//       answers HELD_OWED; the release queues the still-open item again
//   L1  LEGACY: every edited or new server function answers a LEGACY person as before and writes nothing
//   T1  REPLAY INTEGRITY, non-vacuous: Replays exist; a rename, a re-attribution (unit and strand) and a detachment are
//       recorded after them; the as-of projection at every Replay position is unchanged row for row; the digest equality
//       has no mismatch; the current view DID change; a later Replay binds the new state
//   B1  A LATER REVISION AND AN EARLIER BATCH: the T-03D conversation committed through the frozen chain; then a plain
//       re-attribution of a unit with its own Live Focus transition, of an attending unit, and a detachment - the earlier
//       batches still answer COMPLETE, what they committed is unchanged row for row, the runtime context is answered, the
//       next exchange commits through the frozen chain and the one after it through the interpreted wrapper
//   N1..N5 NEGATIVE CONTROLS
//   M1  MEMORY CAPTURE under CONSOLIDATION: LEGACY / SHADOW / ACTIVE - the present writer's precheck answers PROCEED, its
//       write lands, none of its five relations is stopped and the stopped-writer read does not name CONSOLIDATION; HELD -
//       stopped as before (the precheck, the write, the read); the interpretation's present writer is still stopped
//   N7  NEGATIVE CONTROL: 0271's exception only - CONSOLIDATION ACTIVE refuses the Memory capture
//   N6  NEGATIVE CONTROL: the check judging on the current projection only (0253's) - ONE plain re-attribution makes the
//       earlier batch PARTIAL and the runtime context of every later turn is refused
//   E1  the account erasure removes every row of the persons, detached revisions and statements included
import './before-one-path.mjs'; // 0304 (declared): a person as they stood before the one path began with the agreement
import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import process from 'node:process';
import pg from 'pg';
import { createScenarioReport } from './verifier-scenarios.mjs';
import { createPersonalReplayRuntime, runVerifier } from './replay-personal-verifier-support.mjs';
import { grantableVoiceConsent } from './andeel-voice-0188-anchor.mjs';
import { createSemanticWorld } from './isr-01-0253-semantic-world.mjs';
import { CORE_0328 } from './r3-0328-anchor.mjs'; // R3 WP2 (0328, declared: V1's and V2's text lives in a private core)

const URL_ = process.env.DATABASE_URL;
const a = new pg.Client({ connectionString: URL_ }); // the owner: fixtures, operator acts
const b = new pg.Client({ connectionString: URL_ }); // the person's commands
const rt = createPersonalReplayRuntime(URL_);         // the Replay scenarios (always rolled back)
const q = (sql, v = []) => a.query(sql, v);
const rows = async (sql, v = []) => (await a.query(sql, v)).rows;
const one = async (sql, v = []) => (await rows(sql, v))[0];
const count = async (sql, v = []) => Number((await one(`SELECT (${sql}) AS n`, v)).n);
const committedUsers = [];
const TEXT_VERSION = 'COGNITIVE_ANALYSIS_V9272';
const IDENTITY = 'isr-01-interpretation-v1';
let textInstalled = false;
const sha256 = (text) => createHash('sha256').update(text, 'utf8').digest('hex');
const cp = (text) => Array.from(text).length;
const DECIDE = 'public.server_decide_reconciliation_v1(uuid,uuid,uuid,jsonb)';
const PREVIEW = 'public.server_preview_unit_hearing_v1(uuid,jsonb)';
const UNIT_RESULTS = 'cognition_private.projected_unit_results_v1(uuid,integer)';
const ENQUEUE = 'public.server_enqueue_consolidation_v1(uuid,jsonb)';
const GROUNDED = 'cognition_private.record_grounded_revision_v1(uuid,jsonb,text,jsonb)';
const PUBLIC_NEW = ['server_preview_unit_hearing_v1', 'server_record_grounded_revision_v1'];
const PRIVATE_NEW = ['interpretation_identity_v1', 'guard_interpretation_identity_v1', 'hearing_span_summary_v1', 'record_grounded_revision_v1',
  'consolidation_owed_open_v1', 'resume_owed_consolidation_v1'];
const EDITED_SERVER = ['public.server_record_understanding_revision_v1(uuid,jsonb)', DECIDE, ENQUEUE, 'public.server_claim_consolidation_work_v1(uuid)'];
const GUARDED = { conversation_focus_commit_batches: 'focus_prompt_version', conversation_thread_commit_batches: 'thread_prompt_version',
  conversation_thread_semantic_commit_batches: 'continuity_prompt_version', conversation_thread_semantic_names: 'prompt_version',
  conversation_thread_semantic_relations: 'prompt_version' };

// ------------------------------------------------------------------------------------------------------------ helpers
async function server(sql, v = [], client = a) {
  await client.query('SET ROLE service_role');
  try { return (await client.query(sql, v)).rows; } finally { await client.query('RESET ROLE').catch(() => undefined); }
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
const invalid = (work) => assert.rejects(work, (e) => e.code === '22023');
async function rewrite(fn, from, to) {
  const body = (await one('SELECT pg_get_functiondef($1::regprocedure) d', [fn])).d;
  assert.equal(body.split(from).length - 1, 1, `${fn}: the control's edit matches once`);
  const weakened = body.replace(from, () => to);
  assert.notEqual(weakened, body, `${fn}: the control's edit changed the definition`);
  await q(weakened);
}
/** `work` inside a transaction that is always rolled back (a negative control, or a what-if). */
async function control(work) {
  await q('BEGIN');
  try { return await work(); } finally { await q('ROLLBACK').catch(() => undefined); await q('RESET ROLE').catch(() => undefined); }
}
/** The error of `work` inside a rolled-back transaction (null when it did not fail). */
async function failure(work) {
  let error = null;
  await q('BEGIN');
  try { await work(); } catch (e) { error = e; } finally { await q('ROLLBACK').catch(() => undefined); await q('RESET ROLE').catch(() => undefined); }
  return error;
}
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
const setMode = (u, responsibility, mode) =>
  q('SELECT * FROM cognition_private.operator_set_activation_mode_v1($1, $2, $3, $4)', [u, responsibility, mode, 'VERIFY_0272']);
const modeOf = async (u, responsibility) => (await server('SELECT mode FROM public.server_activation_mode_v1($1, $2)', [u, responsibility]))[0]?.mode ?? null;
async function granted(modes = {}) {
  await installText();
  const u = await person();
  assert.equal((await command('server_grant_cognitive_consent_v1', u, [TEXT_VERSION])).rows[0].outcome, 'GRANTED');
  for (const [r, m] of Object.entries(modes)) await setMode(u, r, m);
  return u;
}
const pause = async (u) => assert.equal((await command('server_pause_cognitive_analysis_v1', u)).rows[0].outcome, 'PAUSED');
const resume = async (u) => (await command('server_resume_cognitive_analysis_v1', u)).rows[0].outcome;
const del = async (u, kind, id) => (await b.query('SELECT outcome FROM public.server_delete_my_cognitive_subject_v1($1, $2, $3, $4)', [u, randomUUID(), kind, id])).rows[0].outcome;
async function newSession(u) {
  const id = randomUUID();
  await q("INSERT INTO public.conversation_sessions (id, user_id, status, channel) VALUES ($1, $2, 'ACTIVE', 'TEXT')", [id, u]);
  return id;
}
/** Committed units, one turn each, numbered on from the session's clock. */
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
/** A topic established at `unit` with its focus binding (written around the triggers: an earlier understanding). */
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
/** The unit attributed to the topic by an earlier interpretation (its unit result; written around the triggers). */
async function attributed(u, unit, thread) {
  const focus = (await one('SELECT grounding_emerging_focus_id f FROM public.conversation_threads WHERE id = $1', [thread])).f;
  await replica(() => q(`INSERT INTO public.conversation_thread_semantic_unit_results (cu_id, commit_batch_id, user_id, session_id, session_position, outcome,
      emerging_focus_id, thread_id, candidate_thread_ids, thread_layer_event_sequence)
    VALUES ($1, gen_random_uuid(), $2, $3, $4, 'ATTEND_EXISTING', $5, $6, '{}', NULL)`, [unit.id, u, unit.s, unit.sp, focus, thread]));
}
/** The person's world thread identity version moved, as an establishment elsewhere in their world leaves it (fixture). */
const moveIdentityVersion = (u) => replica(() => q(`INSERT INTO public.conversation_world_thread_identity_clocks (user_id, current_version) VALUES ($1, 1)
    ON CONFLICT (user_id) DO UPDATE SET current_version = public.conversation_world_thread_identity_clocks.current_version + 1`, [u]));

// --------------------------------------------------------------- the written exchange through the text path's commands
const ROUTE = ['FAST', 'RUNTIME_ROUTING_V2_FAST_DEFAULT'];
async function exchange(u, s) {
  const userTurn = randomUUID();
  const assistantTurn = randomUUID();
  await asPerson(u, 'SELECT * FROM create_user_conversation_turn($1, $2, $3, $4)', [userTurn, s, 'fixture: a written message', null]);
  await server('SELECT * FROM claim_conversation_turn($1, $2, $3, $4, $5)', [s, u, userTurn, ...ROUTE]);
  await server('SELECT * FROM finalize_conversation_turn_v2($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)',
    [s, u, userTurn, assistantTurn, 'fixture: a reply', 'ALLOW', randomUUID(), null, null, null]);
  return { u, s, userTurn, assistantTurn, content: 'fixture: a written message', reply: 'fixture: a reply' };
}
const PROVENANCE = ['cu-anchor-mapper-v1', 'stage-1.2-cu-commitment-v1', 'OPENAI', 'gpt-5-mini', 'cu-segmentation-anchored-v1'];
const FOCUS_PROVENANCE = ['conversational-focus-evaluator-v1', 'stage-1.2-1.3-reference-attention-v1', 'OPENAI', 'gpt-5-mini', 'focus-resolution-anchored-v2', 1];
const THREAD_PROVENANCE = ['thread-establishment-evaluator-v1', 'stage-1.3-thread-establishment-v1', 'OPENAI', 'gpt-5-mini', 'thread-establishment-evidence-path-v1', 1];
const CONTINUITY_PROVENANCE = ['thread-continuity-evaluator-v1', 'stage-1.3-thread-lifecycle-v1', 'OPENAI', 'gpt-5-mini', 'thread-continuity-identity-v1', 1, 'thread-lifecycle-reducer-v1'];
/** The three provenances with the prompt version replaced (the fifth label of each). */
const provenanceWith = (version) => [FOCUS_PROVENANCE, THREAD_PROVENANCE, CONTINUITY_PROVENANCE].flatMap((p) => p.map((x, i) => (i === 4 ? version ?? x : x)));
const chainSql = (fn) => {
  const jsonb = fn === 'public.server_commit_interpreted_exchange_v1' ? new Set([6, 7, 8, 9, 10, 13, 14, 15, 16, 17]) : new Set([5, 6, 7, 8, 9, 12, 13, 14, 15, 16]);
  return `SELECT * FROM ${fn}(${Array.from({ length: 44 }, (_, i) => (jsonb.has(i + 1) ? `$${i + 1}::jsonb` : `$${i + 1}`)).join(',')})`;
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
const halves = (e) => {
  const u = payload(e.content, randomUUID());
  const r = payload(e.reply, randomUUID());
  return [e.userTurn, randomUUID(), JSON.stringify(u.units), JSON.stringify(u.bundles), JSON.stringify(u.threads), JSON.stringify(u.lifecycles), JSON.stringify(u.live),
    e.assistantTurn, randomUUID(), JSON.stringify(r.units), JSON.stringify(r.bundles), JSON.stringify(r.threads), JSON.stringify(r.lifecycles), JSON.stringify(r.live)];
};
const clockOf = (e) => one(`SELECT (SELECT nullif(current_sp, 0) FROM public.session_semantic_clocks WHERE session_id = $1) AS sp,
    coalesce((SELECT same_sp_event_sequence FROM public.session_semantic_clocks WHERE session_id = $1), 0)::text AS seq,
    COALESCE((SELECT current_version FROM public.conversation_world_thread_identity_clocks WHERE user_id = $2), 0)::text AS v`, [e.s, e.u]);
/** The interpreted commit (0270) of one exchange; `version`: the prompt version of the focus / thread / continuity judgement. */
async function interpreted(e, version = null) {
  const c = await clockOf(e);
  return server(chainSql('public.server_commit_interpreted_exchange_v1'), [null, e.s, e.u, ...halves(e), ...PROVENANCE, ...provenanceWith(version), 'live-focus-reducer-v1', c.sp, c.v]);
}
/** The frozen chain's own commit (no marker), as the present writer's definer calls it (postgres-only). */
async function legacyCommit(e, version = null) {
  const c = await clockOf(e);
  return rows(chainSql('public.commit_finalized_exchange_with_full_semantic_chain_v1'), [e.s, e.u, ...halves(e), ...PROVENANCE, ...provenanceWith(version),
    'live-focus-reducer-v1', c.sp, c.seq, c.v]);
}
const batchVersions = async (e) => one(`SELECT
    (SELECT array_agg(DISTINCT x.focus_prompt_version) FROM public.conversation_focus_commit_batches x WHERE x.session_id = $1) AS focus,
    (SELECT array_agg(DISTINCT x.thread_prompt_version) FROM public.conversation_thread_commit_batches x WHERE x.session_id = $1) AS thread,
    (SELECT array_agg(DISTINCT x.continuity_prompt_version) FROM public.conversation_thread_semantic_commit_batches x WHERE x.session_id = $1) AS continuity,
    (SELECT count(*)::int FROM public.conversation_units x WHERE x.session_id = $1) AS units`, [e.s]);
const KNOWLEDGE = 'SELECT public.server_record_interpreted_thread_knowledge_v1($1, $2, $3, $4::jsonb, $5, $6, $7) AS o';

// ----------------------------------------------------------------------------------------- evidence items and revisions
const ref = (unit, owner = 'STATED') => ({ cuId: unit.id, owner });
const itemOf = (responsibility, references, subjectId) =>
  ({ itemId: randomUUID(), responsibility, itemClass: 'KNOWLEDGE', itemKind: 'TOPIC_GIST', promptVersion: 'verify-0272-v1', references, subjectId });
async function evidence(u, responsibility, references, subjectId) {
  const it = itemOf(responsibility, references, subjectId);
  const [r] = await server('SELECT outcome, reason_code, item_id FROM public.server_record_evidence_item_v1($1, $2::jsonb)', [u, JSON.stringify(it)]);
  assert.deepEqual([r.outcome, r.item_id], ['APPLIED', it.itemId], `the evidence item is applied (${r.reason_code})`);
  return it.itemId;
}
const revisionOf = (author, fields) => ({ revisionId: randomUUID(), author, reasonCode: 'VERIFY_0272', promptVersion: 'verify-0272-v1', basisRevisionId: null, ...fields });
const record = async (u, revision) => {
  const [r] = await server('SELECT outcome, reason_code, revision_id FROM public.server_record_understanding_revision_v1($1, $2::jsonb)', [u, JSON.stringify(revision)]);
  return [r.outcome, r.reason_code];
};
async function revise(u, author, fields) {
  const full = revisionOf(author, fields);
  const [o, reason] = await record(u, full);
  assert.equal(o, 'APPLIED', `the revision is applied (${reason})`);
  return full.revisionId;
}
const headOf = async (thread) => (await one('SELECT cognition_private.revision_head_v1($1) AS h', [thread])).h;
const revisionsOf = (u) => count('SELECT count(*) FROM cognition_private.understanding_revisions WHERE user_id = $1', [u]);
const itemsHeld = (u) => count('SELECT count(*) FROM cognition_private.evidence_items WHERE user_id = $1', [u]);
const statementsOf = (u) => count('SELECT count(*) FROM cognition_private.evidence_statements WHERE user_id = $1', [u]);
const referencesOf = (u) => count('SELECT count(*) FROM cognition_private.evidence_references WHERE user_id = $1', [u]);
const three = async (u) => [await itemsHeld(u), await statementsOf(u), await referencesOf(u), await revisionsOf(u)];
const recordsOf = async (u, kind) => (await rows(`SELECT responsibility, mode, outcome, reason_code FROM cognition_private.decision_records
    WHERE user_id = $1 AND decision_kind = $2 ORDER BY recorded_at, id`, [u, kind])).map((r) => [r.responsibility, r.mode, r.outcome, r.reason_code]);
const allRecords = (u) => count('SELECT count(*) FROM cognition_private.decision_records WHERE user_id = $1', [u]);
const grounded = async (u, item, statement, revision) => {
  const [r] = await server('SELECT outcome, reason_code FROM public.server_record_grounded_revision_v1($1, $2::jsonb, $3, $4::jsonb)',
    [u, JSON.stringify(item), statement, JSON.stringify(revision)]);
  return [r.outcome, r.reason_code];
};
const unitTopic = async (cu, s = null, p = null) => (await one('SELECT (SELECT x.thread_id FROM cognition_private.projected_unit_results_v1($1, $2) x WHERE x.cu_id = $3) AS t', [s, p, cu])).t;

// ---------------------------------------------------------------------------------------------- consolidation work
const enqueue = async (u, work) => {
  const [r] = await server('SELECT outcome, work_id FROM public.server_enqueue_consolidation_v1($1, $2::jsonb)', [u, JSON.stringify(work)]);
  return [r.outcome, r.work_id];
};
const topicWork = (thread, s, extra = {}) => ({ scopeKind: 'TOPIC', scopeId: thread, sessionId: s, trigger: 'SIGNAL', signals: ['STATED_FACT'], ...extra });
const openWork = async (u) => (await rows("SELECT scope_kind, scope_id, trigger, state FROM cognition_private.consolidation_work WHERE user_id = $1 AND state IN ('PENDING', 'CLAIMED') ORDER BY created_at, id", [u]))
  .map((r) => [r.scope_kind, r.scope_id, r.trigger, r.state]);
/** The queue is global and oldest-first: what earlier scenarios left open is put aside (fixture hygiene, owner). */
const putAside = () => q(`UPDATE cognition_private.consolidation_work SET state = 'DISCARDED', claim_token = NULL, lease_until = NULL, settled_at = clock_timestamp()
    WHERE state IN ('PENDING', 'CLAIMED')`);
async function claim(token = randomUUID()) {
  const r = await server('SELECT * FROM public.server_claim_consolidation_work_v1($1)', [token]);
  return r.length ? { token, ...r[0] } : null;
}
const settle = async (u, id, token, outcome, cognitive = null) =>
  (await server('SELECT public.server_settle_consolidation_work_v1($1, $2, $3, $4, $5) AS o', [u, id, token, outcome, cognitive]))[0].o;
const decideItem = async (u, itemId, token, decision) => {
  const [r] = await server('SELECT outcome, reason_code FROM public.server_decide_reconciliation_v1($1, $2, $3, $4::jsonb)', [u, itemId, token, JSON.stringify(decision)]);
  return [r.outcome, r.reason_code];
};
const policy = (units_, attempts, lease) => q('SELECT cognition_private.operator_set_consolidation_policy_v1($1, $2, $3)', [units_, attempts, lease]);
const holdThreshold = async (responsibility) => Number((await one('SELECT * FROM cognition_private.activation_hold_policy WHERE responsibility = $1', [responsibility])).failure_threshold);
const owed = async (u, responsibility) => (await server('SELECT decision_kind, outcome, subject_ids FROM public.server_owed_cognitive_work_v1($1, $2, 100)', [u, responsibility]))
  .map((r) => [r.decision_kind, r.outcome, r.subject_ids[0]]);

// ------------------------------------------------------------------------- the live call (verify-migration-0271.mjs's path)
const LIVE = 'PERSONAL_LIVE_CALL';
let liveGateOpened = false;
async function openLiveGate() {
  if (liveGateOpened) return;
  await q("SELECT * FROM voice_private.set_voice_launch_capability_v1($1, 'ENABLED', 'SATISFIED', 'verify-0272', 'real-PostgreSQL proof')", [LIVE]);
  liveGateOpened = true;
}
async function closeLiveGate() {
  if (!liveGateOpened) return;
  await q("SELECT * FROM voice_private.set_voice_launch_capability_v1($1, 'DISABLED', 'UNSATISFIED', 'verify-0272', 'closed again after the proof')", [LIVE]);
  liveGateOpened = false;
}
const srv1 = async (sql, v = []) => (await server(sql, v))[0];
async function activeCall() {
  const u = await granted();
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
async function spokenTurn(x, ms = 1000) {
  await audio(x, 'USER', x.end.USER + ms);
  const r = await srv1('SELECT * FROM public.server_commit_live_call_turn_v1($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)',
    [x.u, x.call, x.epoch, randomUUID(), randomUUID(), 'SPEECH', 'fixture: spoken words', 'HIGH', x.end.USER - ms, x.end.USER, [], randomUUID(), randomUUID()]);
  assert.equal(r.outcome, 'COMMITTED');
  assert.equal((await srv1('SELECT * FROM public.server_store_call_turn_safety_v1($1, $2, $3, $4)', [x.u, x.call, r.call_turn_index, 'ALLOW'])).outcome, 'STORED');
  return { idx: r.call_turn_index, turn: r.turn_id, from: x.end.USER - ms, to: x.end.USER };
}
const endCall = async (x) => assert.equal((await srv1('SELECT * FROM public.server_end_call_v1($1, $2, $3, $4)', [x.u, x.call, x.epoch, 'USER_ENDED'])).outcome, 'ENDED');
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
  return { id: unit, sp, s, turn };
}
const attend = (x, from, to, events) => server(`SELECT outcome FROM public.server_record_call_attention_evaluation_v1($1, $2, 1, 'USER', $3, $4, $5, $6, $7, 300, 1200, 900, 60, $8::jsonb)`,
  [x.u, x.call, from, to, 'DEVELOPMENTS', to + 50, to + 400, JSON.stringify(events)]).then((r) => r[0].outcome);
const setEvent = (key, anchor, evidence_, threadRef) => ({ op: 'SET', subjectKey: key, label: `subject ${key}`, kind: 'TOPIC', confidence: 'HIGH', threadRef, anchorClockMs: anchor, evidenceClockMs: evidence_ });
const settleHalf = (x, idx) => server('SELECT outcome, confirmed, expired FROM public.server_settle_call_attention_v1($1, $2, $3, $4)', [x.u, x.call, idx, 'USER'])
  .then((r) => [r[0].outcome, r[0].confirmed, r[0].expired]);
const complete = (x, idx) => q("UPDATE voice_private.call_analysis_queue SET queue_state = 'COMPLETE', settled_at = clock_timestamp() WHERE call_id = $1 AND call_turn_index = $2 AND half = 'USER'", [x.call, idx]);
/** A call whose one spoken turn established a topic while the live subject names ANOTHER topic: an open item and its claimed work. */
async function disagreement() {
  await putAside();
  const x = await activeCall();
  const [earlier] = await units(x.u, x.s, ['USER']);
  const other = await topic(x.u, x.s, earlier);
  const t = await spokenTurn(x);
  const unit = await unitOn(x.u, x.s, t.turn);
  const thread = await topic(x.u, x.s, unit);
  assert.equal(await attend(x, 0, t.to, [setEvent('topic', t.from, t.to, other)]), 'RECORDED', 'the subject is set while the writer runs');
  await setMode(x.u, 'RECONCILIATION', 'ACTIVE');
  await complete(x, t.idx);
  await settleHalf(x, t.idx);
  const [it] = await itemsOf(x.u);
  assert.equal(it?.state, 'OPEN', 'the disagreement opened an item');
  const got = await claim();
  assert.deepEqual([got?.scope_kind, got?.scope_id], ['RECONCILIATION', it.id], 'its work is claimed');
  return { x, u: x.u, s: x.s, t, unit, earlier, thread, other, it, got };
}
const itemsOf = (u) => rows(`SELECT id, state, reason_code, revision_ids, basis_identity_version::text AS basis FROM cognition_private.reconciliation_items
    WHERE user_id = $1 ORDER BY detected_at, id`, [u]);

// ----------------------------------------------------------------------------------------------------- hearing fixtures
/** A committed USER call turn holding `text`, with its LIVE_CALL_SPEECH voice source. */
async function callTurn(u, s, text) {
  const [recording, turn] = [randomUUID(), randomUUID()];
  await replica(async () => {
    await q(`INSERT INTO voice_private.recordings (id, user_id, session_id, recording_kind, call_id, started_at, retention_expires_at, recording_state, sealed_by)
             VALUES ($1, $2, $3, 'LIVE_CALL', gen_random_uuid(), now(), now() + interval '30 days', 'STORED', 'WRITER')`, [recording, u, s]);
    await q("INSERT INTO public.conversation_turns (id, session_id, user_id, role, status, content) VALUES ($1, $2, $3, 'USER', 'COMPLETED', $4)", [turn, s, u, text]);
    await q(`INSERT INTO public.conversation_turn_voice_sources (turn_id, user_id, session_id, source_role, source_modality, transcript_origin, asr_confidence_band,
               recording_id, anchor_start_ms, anchor_end_ms) VALUES ($1, $2, $3, 'USER', 'LIVE_CALL_SPEECH', 'MACHINE_ASR', 'MEDIUM', $4, 0, 1000)`, [turn, u, s, recording]);
  });
  return { recording, turn, text, kind: 'LIVE_CALL_TURN', source: turn, modality: 'LIVE_CALL_SPEECH' };
}
/** A Voice Note recording committed to a USER turn holding `text`. */
async function voiceNote(u, s, text) {
  const [recording, turn] = [randomUUID(), randomUUID()];
  await replica(async () => {
    await q(`INSERT INTO voice_private.recordings (id, user_id, session_id, recording_kind, begin_command_id, accepted_at, retention_expires_at, recording_state)
             VALUES ($1, $2, $3, 'VOICE_NOTE', gen_random_uuid(), now(), now() + interval '30 days', 'STORED')`, [recording, u, s]);
    await q("INSERT INTO public.conversation_turns (id, session_id, user_id, role, status, content) VALUES ($1, $2, $3, 'USER', 'COMPLETED', $4)", [turn, s, u, text]);
    await q(`INSERT INTO public.conversation_turn_voice_sources (turn_id, user_id, session_id, source_role, source_modality, transcript_origin, asr_confidence_band,
               recording_id, anchor_start_ms, anchor_end_ms) VALUES ($1, $2, $3, 'USER', 'VOICE_NOTE', 'MACHINE_ASR', 'MEDIUM', $4, 0, 1000)`, [turn, u, s, recording]);
    await q(`INSERT INTO voice_private.note_transcriptions (recording_id, user_id, session_id, state, transcript_text, transcript_sha256, asr_confidence_band, committed_turn_id)
             VALUES ($1, $2, $3, 'COMMITTED', NULL, $4, 'MEDIUM', $5)`, [recording, u, s, sha256(text), turn]);
  });
  return { recording, turn, text, kind: 'VOICE_NOTE', source: recording, modality: 'VOICE_NOTE' };
}
async function textTurn(u, s, text) {
  const turn = randomUUID();
  await replica(() => q("INSERT INTO public.conversation_turns (id, session_id, user_id, role, status, content) VALUES ($1, $2, $3, 'USER', 'COMPLETED', $4)", [turn, s, u, text]));
  return { turn, text };
}
/** Units of one turn in NORMAL mode (every unit trigger fires): `spans` are code-point [start, end) of the turn's text. */
async function cut(u, s, turn, text, spans, modality) {
  let sp = Number((await one(`SELECT greatest(coalesce((SELECT current_sp FROM public.session_semantic_clocks WHERE session_id = $1), 0),
                                         coalesce((SELECT max(session_position) FROM public.conversation_units WHERE session_id = $1), 0)) AS sp`, [s])).sp);
  const batch = randomUUID();
  await q(`INSERT INTO public.conversation_unit_commit_batches (id, user_id, session_id, source_turn_id, canonical_fingerprint, source_content_sha256,
             unit_count, evaluator_version, policy_version, segmentation_provider, segmentation_model, segmentation_prompt_version)
           VALUES ($1, $2, $3, $4, sha256($5::bytea), sha256(convert_to($7, 'UTF8')), $6, 'v1', 'v1', 'PROBE', 'probe', 'v1')`,
  [batch, u, s, turn, Buffer.from(`${s}:${turn}:${batch}`), spans.length, text]);
  const ids = [];
  for (const [i, [start, end]] of spans.entries()) {
    const id = randomUUID();
    sp += 1;
    await q(`INSERT INTO public.conversation_units (id, user_id, session_id, source_turn_id, commit_batch_id, source_role, speaker_state, source_modality,
               ordinal_within_turn, source_span_start, source_span_end, committed_text, source_content_sha256, session_position)
             VALUES ($1, $2, $3, $4, $5, 'USER', 'RESOLVED', $6, $7, $8, $9, $10, sha256(convert_to($11, 'UTF8')), $12)`,
    [id, u, s, turn, batch, modality, i, start, end, Array.from(text).slice(start, end).join(''), text, sp]);
    ids.push(id);
  }
  await q(`INSERT INTO public.session_semantic_clocks (session_id, user_id, current_sp) VALUES ($1, $2, $3)
           ON CONFLICT (session_id) DO UPDATE SET current_sp = excluded.current_sp`, [s, u, sp]);
  return ids;
}
/** A synthetic map of `text` whose words are the space-separated tokens, with the given confidences. */
function mapOf(text, confidences, { thresholdHigh = 0.85, highImpact } = {}) {
  const starts = []; const ends = [];
  const chars = Array.from(text);
  let i = 0;
  while (i < chars.length) {
    while (i < chars.length && chars[i] === ' ') i += 1;
    if (i >= chars.length) break;
    const start = i;
    while (i < chars.length && chars[i] !== ' ') i += 1;
    starts.push(start); ends.push(i);
  }
  assert.equal(starts.length, confidences.length, 'the fixture names one confidence per word');
  return { textSha256: sha256(text), textLength: chars.length, thresholdHigh, starts, ends, confidences, highImpact: highImpact ?? confidences.map(() => false) };
}
const recordMap = async (u, t, map) => (await server('SELECT * FROM public.server_record_heard_word_map_v1($1, $2, $3, $4::jsonb)', [u, t.kind, t.source, JSON.stringify(map)]))[0];
const T1 = 'أنا مش رايح الشغل بكرة';
const T1_MAP = () => mapOf(T1, [0.98, 0.6, 0.9, null, 0.7], { highImpact: [false, true, false, false, true] });
/** Rule UNIT_HEARING_V1, computed here independently of the database: the words overlapping [start, end). */
function expected(map, [start, end]) {
  let words = 0; let doubtful = 0; let high = 0;
  for (let i = 0; i < map.starts.length; i += 1) {
    if (!(map.starts[i] < end && map.ends[i] > start)) continue;
    words += 1;
    const c = map.confidences[i];
    if (c === null || c < map.thresholdHigh) { doubtful += 1; if (map.highImpact[i]) high += 1; }
  }
  return { doubtful: doubtful > 0, word_count: words, doubtful_count: doubtful, high_impact_doubtful_count: high };
}
const preview = async (u, list) => (await server(`SELECT * FROM ${PREVIEW.replace('(uuid,jsonb)', '')}($1, $2::jsonb)`, [u, JSON.stringify(list)]));
const asUnits = (t, spans) => spans.map(([spanStart, spanEnd], i) => ({ ref: `u${i}`, turnId: t.turn, spanStart, spanEnd }));
const hearingRows = (u) => count(`SELECT (SELECT count(*) FROM cognition_private.unit_hearing_confidences WHERE user_id = $1)
    + (SELECT count(*) FROM cognition_private.decision_records WHERE user_id = $1)`, [u]);

// ---------------------------------------------------------------------------------------------------------- scenarios
async function catalogue(report) {
  await report.section('C1 catalogue: two server-channel definers; private internals; five identity guards; the column; the resume trigger; no new table', async () => {
    const fns = await rows(`SELECT p.proname, p.prosecdef, p.proconfig::text AS cfg, pg_get_userbyid(p.proowner) AS owner,
        has_function_privilege('service_role', p.oid, 'EXECUTE') AS srv, has_function_privilege('anon', p.oid, 'EXECUTE') AS anon,
        has_function_privilege('authenticated', p.oid, 'EXECUTE') AS auth FROM pg_proc p
       WHERE p.pronamespace = 'public'::regnamespace AND p.proname = ANY($1::text[]) ORDER BY p.proname`, [PUBLIC_NEW]);
    assert.deepEqual(fns.map((f) => f.proname), [...PUBLIC_NEW].sort());
    for (const f of fns) assert.deepEqual([f.prosecdef, f.cfg, f.owner, f.srv, f.anon, f.auth], [true, '{"search_path=\\"\\""}', 'postgres', true, false, false], f.proname);
    assert.equal((await one(`SELECT provolatile v FROM pg_proc WHERE oid = '${PREVIEW}'::regprocedure`)).v, 's', 'the preview is STABLE: it cannot write');
    const internals = await rows(`SELECT p.proname, pg_get_userbyid(p.proowner) AS owner, has_function_privilege('service_role', p.oid, 'EXECUTE') AS srv,
        has_function_privilege('authenticated', p.oid, 'EXECUTE') AS auth, has_function_privilege('anon', p.oid, 'EXECUTE') AS anon FROM pg_proc p
       WHERE p.pronamespace = 'cognition_private'::regnamespace AND p.proname = ANY($1::text[]) ORDER BY p.proname`, [PRIVATE_NEW]);
    assert.deepEqual(internals.map((f) => f.proname), [...PRIVATE_NEW].sort());
    for (const f of internals) assert.deepEqual([f.owner, f.srv, f.auth, f.anon], ['postgres', false, false, false], `${f.proname}: no application role executes it`);
    for (const fn of EDITED_SERVER) {
      const f = await one(`SELECT p.prosecdef, p.proconfig::text AS cfg, pg_get_userbyid(p.proowner) AS owner, has_function_privilege('service_role', p.oid, 'EXECUTE') AS srv,
          has_function_privilege('authenticated', p.oid, 'EXECUTE') AS auth, has_function_privilege('anon', p.oid, 'EXECUTE') AS anon FROM pg_proc p WHERE p.oid = $1::regprocedure`, [fn]);
      assert.deepEqual([f.prosecdef, f.cfg, f.owner, f.srv, f.auth, f.anon], [true, '{"search_path=\\"\\""}', 'postgres', true, false, false], `${fn} keeps its identity and grants`);
    }
    const guards = await rows(`SELECT c.relname, t.tgargs, t.tgtype FROM pg_trigger t JOIN pg_class c ON c.oid = t.tgrelid JOIN pg_proc p ON p.oid = t.tgfoid
        WHERE NOT t.tgisinternal AND p.proname = 'guard_interpretation_identity_v1' AND t.tgenabled = 'O' ORDER BY c.relname`);
    assert.deepEqual(guards.map((g) => [g.relname, g.tgargs.toString('utf8').replace(/\0/gu, '')]), Object.entries(GUARDED).sort(([x], [y]) => (x < y ? -1 : 1)),
      'the guard is on exactly the five provenance tables, each on its own prompt-version column');
    for (const g of guards) assert.equal(g.tgtype & 0b10111, 0b10111, `${g.relname}: BEFORE INSERT OR UPDATE, per row`);
    const col = await one(`SELECT a.attnotnull, pg_get_expr(d.adbin, d.adrelid) AS dflt FROM pg_attribute a LEFT JOIN pg_attrdef d ON d.adrelid = a.attrelid AND d.adnum = a.attnum
        WHERE a.attrelid = 'cognition_private.understanding_revisions'::regclass AND a.attname = 'detached'`);
    assert.deepEqual([col.attnotnull, col.dflt], [true, 'false']);
    assert.equal(await count(`SELECT count(*) FROM pg_trigger WHERE NOT tgisinternal AND tgrelid = 'cognition_private.activation_modes'::regclass
        AND tgname = 'cognition_activation_modes_resume_owed_consolidation' AND tgenabled = 'O'`), 1);
    // No table was added: every cognition_private table is one the erasure registry already knew, or 0271's policy row.
    assert.deepEqual((await rows(`SELECT c.relname FROM pg_class c WHERE c.relnamespace = 'cognition_private'::regnamespace AND c.relkind = 'r'
        AND NOT c.relrowsecurity`)).map((r) => r.relname), [], 'every cognition_private table is still default-deny');
    assert.equal((await one('SELECT cognition_private.interpretation_identity_v1() AS i')).i, IDENTITY);
  });
}

async function provenance(report) {
  await report.section('P1 a LEGACY writer naming the interpretation identity is refused (name, relation); its own label is written as before', async () => {
    const u = await granted();
    const s = await newSession(u);
    const [u1, u2] = await units(u, s, ['USER', 'USER']);
    const t1 = await topic(u, s, u1);
    const t2 = await topic(u, s, u2);
    const name = (version) => q('INSERT INTO public.conversation_thread_semantic_names (thread_id, user_id, name_text, prompt_version) VALUES ($1, $2, $3, $4)', [t1, u, 'اسم اصطناعي', version]);
    const cols = (await rows(`SELECT column_name FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'conversation_thread_semantic_relations'`)).map((r) => r.column_name);
    assert.ok(cols.includes('prompt_version'));
    const refusedIdentity = (e) => assert.deepEqual([e?.code, e?.message], ['23514', 'COGNITION_INTERPRETATION_IDENTITY_WITHOUT_WRITER'], `refused as the identity guard refuses (${e?.code} ${e?.message})`);
    refusedIdentity(await failure(() => name(IDENTITY)));
    // The guard is the trigger's own: any writer, any statement shape (an UPDATE of the column as well).
    const viaUpdate = await failure(async () => {
      await q("SET LOCAL session_replication_role = 'replica'");
      await name('probe-v1');
      await q("SET LOCAL session_replication_role = 'origin'");
      await q('UPDATE public.conversation_thread_semantic_names SET prompt_version = $2 WHERE thread_id = $1', [t1, IDENTITY]);
    });
    assert.ok(viaUpdate && (viaUpdate.code === '23514' || viaUpdate.message !== undefined), 'an UPDATE to the identity does not pass either');
    assert.equal(viaUpdate.message === 'COGNITION_INTERPRETATION_IDENTITY_WITHOUT_WRITER' || /immutable|append|APPEND|IMMUTABLE/u.test(viaUpdate.message), true, viaUpdate.message);
    // The marker alone is not a way in: the person's INTERPRETATION must be ACTIVE (LEGACY here, then SHADOW, then HELD).
    const marked = () => failure(async () => { await setMarker(); await name(IDENTITY); });
    refusedIdentity(await marked());
    for (const mode of ['SHADOW', 'HELD']) { await setMode(u, 'INTERPRETATION', mode); refusedIdentity(await marked()); }
    await setMode(u, 'INTERPRETATION', 'LEGACY');
    // The present writer's own label: written exactly as before (LEGACY unchanged).
    await control(async () => {
      await name('thread-knowledge-v1');
      assert.equal((await one('SELECT prompt_version v FROM public.conversation_thread_semantic_names WHERE thread_id = $1', [t1])).v, 'thread-knowledge-v1');
    });
    // The guard function itself on each guarded column, whatever the table's other rules: asked directly.
    for (const [table, column] of Object.entries(GUARDED)) {
      const tg = await one(`SELECT pg_get_triggerdef(t.oid) d FROM pg_trigger t JOIN pg_proc p ON p.oid = t.tgfoid
          WHERE t.tgrelid = $1::regclass AND p.proname = 'guard_interpretation_identity_v1'`, [`public.${table}`]);
      assert.ok(tg.d.includes(`guard_interpretation_identity_v1('${column}')`) && tg.d.includes('BEFORE INSERT OR UPDATE'), `${table}.${column}`);
    }
    void t2;
  });

  await report.section('P2 through the commands: the frozen chain carrying the identity is refused whole; the interpreted writer of an ACTIVE person carries it', async () => {
    // LEGACY: the present writer with the interpretation's identity - refused, nothing of the exchange lands.
    const legacy = await granted();
    const e1 = await exchange(legacy, await newSession(legacy));
    const refusedCommit = await failure(() => legacyCommit(e1, IDENTITY));
    assert.deepEqual([refusedCommit?.code, refusedCommit?.message], ['23514', 'COGNITION_INTERPRETATION_IDENTITY_WITHOUT_WRITER']);
    assert.deepEqual(await batchVersions(e1), { focus: null, thread: null, continuity: null, units: 0 }, 'nothing landed');
    // ... and with its own constants it commits exactly as before.
    await legacyCommit(e1);
    assert.deepEqual(await batchVersions(e1), { focus: [FOCUS_PROVENANCE[4]], thread: [THREAD_PROVENANCE[4]], continuity: [CONTINUITY_PROVENANCE[4]], units: 2 });
    // SHADOW: the present writer still writes, and still may not name the identity.
    const shadow = await granted({ INTERPRETATION: 'SHADOW' });
    const e2 = await exchange(shadow, await newSession(shadow));
    assert.equal((await failure(() => legacyCommit(e2, IDENTITY)))?.message, 'COGNITION_INTERPRETATION_IDENTITY_WITHOUT_WRITER');
    // ACTIVE: the interpreted commit carries the interpretation's identity on all three batches.
    const active = await granted({ INTERPRETATION: 'ACTIVE' });
    const s3 = await newSession(active);
    const e3 = await exchange(active, s3);
    await interpreted(e3, IDENTITY);
    assert.deepEqual(await batchVersions(e3), { focus: [IDENTITY], thread: [IDENTITY], continuity: [IDENTITY], units: 2 });
    // ... and the interpreted knowledge (a first name) carries it too.
    const [cu] = await units(active, s3, ['USER']);
    const t = await topic(active, s3, cu);
    assert.equal((await server(KNOWLEDGE, [active, t, 'اسم اصطناعي', '[]', IDENTITY, s3, cu.sp]))[0].o, 'RECORDED');
    assert.equal((await one('SELECT prompt_version v FROM public.conversation_thread_semantic_names WHERE thread_id = $1', [t])).v, IDENTITY);
  });
}

async function hearing(report) {
  const SPANS = [[0, cp(T1)], [0, 6], [7, 11], [4, 9], [12, 17], [18, 22]];
  await report.section('H1 the preview equals the rule computed independently AND the committed summary of units cut on those spans; it writes nothing', async () => {
    const u = await granted({ INTERPRETATION: 'SHADOW' });
    const s = await newSession(u);
    for (const t of [await callTurn(u, s, T1), await voiceNote(u, s, T1)]) {
      const map = T1_MAP();
      assert.equal((await recordMap(u, t, map)).outcome, 'RECORDED', 'the map is recorded before any unit of the turn commits');
      const before = await hearingRows(u);
      const seen = await preview(u, asUnits(t, SPANS));
      assert.equal(await hearingRows(u), before, 'the preview wrote nothing (no summary, no record)');
      assert.deepEqual(seen.map((r) => r.ref), SPANS.map((_, i) => `u${i}`), 'one row per span, in the request\'s order');
      for (const [i, r] of seen.entries()) {
        assert.deepEqual({ doubtful: r.doubtful, word_count: r.word_count, doubtful_count: r.doubtful_count, high_impact_doubtful_count: r.high_impact_doubtful_count },
          expected(map, SPANS[i]), `${t.modality} span ${SPANS[i]}: the rule, computed independently`);
        assert.equal(r.source_modality, t.modality);
      }
      assert.ok(seen.some((r) => r.doubtful) && seen.some((r) => !r.doubtful), 'the spans cover both verdicts');
      // The units then commit on exactly those spans: the committed summary is the preview, row for row.
      const ids = await cut(u, s, t.turn, T1, SPANS, t.modality);
      const committed = await rows(`SELECT unit_id, word_count, doubtful_count, high_impact_doubtful_count, source_modality FROM cognition_private.unit_hearing_confidences
          WHERE unit_id = ANY($1::uuid[])`, [ids]);
      assert.equal(committed.length, ids.length, 'every unit got its committed summary');
      for (const [i, id] of ids.entries()) {
        const c = committed.find((r) => r.unit_id === id);
        const p = seen[i];
        assert.deepEqual([c.doubtful_count > 0, c.word_count, c.doubtful_count, c.high_impact_doubtful_count, c.source_modality],
          [p.doubtful, p.word_count, p.doubtful_count, p.high_impact_doubtful_count, p.source_modality], `span ${SPANS[i]}: preview == committed summary`);
      }
      // ... and the governed reader of committed hearing says the same of them.
      const read = await server('SELECT unit_id, doubtful_count FROM public.server_read_unit_hearing_v1($1, $2)', [u, ids]);
      assert.deepEqual(read.map((r) => [r.unit_id, r.doubtful_count > 0]).sort(), ids.map((id, i) => [id, seen[i].doubtful]).sort());
    }
  });

  await report.section('H2 the preview\'s read fence and its request', async () => {
    const u = await granted({ INTERPRETATION: 'SHADOW' });
    const s = await newSession(u);
    const t = await callTurn(u, s, T1);
    await recordMap(u, t, T1_MAP());
    const ask = (who = u, turn = t) => preview(who, asUnits(turn, [[0, cp(T1)]]));
    assert.equal((await ask()).length, 1, 'SHADOW: answered');
    // a written turn; a turn with no map; another person's turn; a span beyond the text
    assert.deepEqual(await ask(u, await textTurn(u, s, T1)), [], 'a written turn has no hearing');
    assert.deepEqual(await ask(u, await callTurn(u, s, T1)), [], 'no map, no row');
    const other = await granted({ INTERPRETATION: 'SHADOW' });
    assert.deepEqual(await ask(other), [], 'another person reads nothing of this turn');
    assert.deepEqual(await preview(u, [{ ref: 'x', turnId: t.turn, spanStart: 0, spanEnd: cp(T1) + 1 }]), [], 'a span beyond the text is no span of it');
    // a map of ANOTHER text (the turn's text changed under it) is not applied
    const skew = await callTurn(u, s, `${T1}.`);
    await q('BEGIN'); await q("SET LOCAL session_replication_role = 'replica'");
    await q(`INSERT INTO cognition_private.heard_word_maps SELECT (jsonb_populate_record(NULL::cognition_private.heard_word_maps,
        to_jsonb(m) || jsonb_build_object('id', gen_random_uuid(), 'turn_id', $2::uuid))).* FROM cognition_private.heard_word_maps m WHERE m.turn_id = $1`, [t.turn, skew.turn]);
    await q('COMMIT');
    assert.equal(await count('SELECT count(*) FROM cognition_private.heard_word_maps WHERE turn_id = $1', [skew.turn]), 1, 'the skewed map is there');
    assert.deepEqual(await ask(u, skew), [], 'a map of another text is not applied');
    // the modes
    for (const [mode, n] of [['LEGACY', 0], ['HELD', 0], ['ACTIVE', 1], ['SHADOW', 1]]) {
      await setMode(u, 'INTERPRETATION', mode);
      assert.equal((await ask()).length, n, `${mode}: ${n ? 'answered' : 'silent'}`);
    }
    // the recording gone (what 0239's reader refuses for a voice note)
    const s2 = await newSession(u);
    const note = await voiceNote(u, s2, T1);
    await recordMap(u, note, T1_MAP());
    assert.equal((await ask(u, note)).length, 1);
    await control(async () => {
      await q("SET LOCAL session_replication_role = 'replica'");
      await q("UPDATE voice_private.recordings SET recording_state = 'EXPIRED', terminal_at = clock_timestamp() WHERE id = $1", [note.recording]);
      await q("SET LOCAL session_replication_role = 'origin'");
      assert.deepEqual(await ask(u, note), [], 'the recording gone: no hearing of it');
    });
    // a deleted conversation; then a pause
    assert.equal(await del(u, 'SESSION', s2), 'DELETED');
    assert.deepEqual(await ask(u, note), [], 'a deleted conversation is not read');
    assert.equal((await ask()).length, 1, 'the other conversation still is');
    await pause(u);
    assert.deepEqual(await ask(), [], 'a pause: nothing');
    // the request
    for (const bad of [null, {}, [{ ref: 'a', turnId: t.turn, spanStart: 2, spanEnd: 2 }], [{ ref: 'a', turnId: t.turn, spanStart: 0 }],
      [{ ref: 'a', turnId: 'x', spanStart: 0, spanEnd: 1 }], [{ ref: 'a', turnId: t.turn, spanStart: 0, spanEnd: 1, text: 'x' }],
      [{ ref: 'a', turnId: t.turn, spanStart: 0.5, spanEnd: 1 }],
      [{ ref: 'a', turnId: t.turn, spanStart: 0, spanEnd: 1 }, { ref: 'a', turnId: t.turn, spanStart: 1, spanEnd: 2 }]]) {
      await invalid(() => server(`SELECT * FROM public.server_preview_unit_hearing_v1($1, $2::jsonb)`, [u, JSON.stringify(bad)]));
    }
    await assert.rejects(() => asPerson(u, 'SELECT * FROM public.server_preview_unit_hearing_v1($1, $2::jsonb)', [u, '[]']), (e) => e.code === '42501', 'the person\'s own role cannot call it');
  });
}

async function detached(report) {
  await report.section('D1 a unit moved to no topic: only from its current topic; read as no topic from that instant on, never earlier; a later re-attribution wins', async () => {
    const u = await granted({ CONSOLIDATION: 'ACTIVE' });
    const s = await newSession(u);
    const [u1, u2, u3, u4] = await units(u, s, ['USER', 'USER', 'USER', 'USER']);
    const A = await topic(u, s, u1);
    const B = await topic(u, s, u2);
    await attributed(u, u3, A);
    const ev = await evidence(u, 'CONSOLIDATION', [ref(u3)], A);
    const detach = async (thread, unit) => record(u, revisionOf('CONSOLIDATION', { kind: 'REATTRIBUTION', threadId: thread, subjectCuId: unit.id, detached: true,
      evidenceItemId: ev, basisRevisionId: await headOf(thread) }));
    const before = await revisionsOf(u);
    // Not from a topic the unit is not attributed to; not a unit with no attribution at all.
    assert.deepEqual(await detach(B, u3), ['REJECTED', 'REVISION_DETACH_NOT_ATTRIBUTED']);
    assert.deepEqual(await detach(A, u4), ['REJECTED', 'REVISION_DETACH_NOT_ATTRIBUTED']);
    assert.equal(await revisionsOf(u), before, 'a refused detachment writes no revision');
    // The field belongs to a unit's REATTRIBUTION only, and is a boolean.
    await invalid(() => record(u, revisionOf('CONSOLIDATION', { kind: 'NAME', threadId: A, nameText: 'اسم', detached: true, evidenceItemId: ev })));
    await invalid(() => record(u, revisionOf('CONSOLIDATION', { kind: 'REATTRIBUTION', threadId: A, subjectCuId: u3.id, detached: 'yes', evidenceItemId: ev })));
    const focusA = (await one('SELECT grounding_emerging_focus_id f FROM public.conversation_threads WHERE id = $1', [A])).f;
    await invalid(() => record(u, revisionOf('CONSOLIDATION', { kind: 'REATTRIBUTION', threadId: A, subjectFocusId: focusA, detached: true, evidenceItemId: ev })));
    // Before: every reader says topic A.
    const readers = async () => ({
      now: await unitTopic(u3.id),
      atItsOwnPosition: await unitTopic(u3.id, s, u3.sp),
      atTheHeadThen: await unitTopic(u3.id, s, u4.sp),
      // the newest re-attribution in view, if any: [] none, [null] detached, [topic] moved
      attribution: (await rows("SELECT x.thread_id FROM cognition_private.understanding_attribution_at_v1($1, 'UNIT', $2, NULL, NULL) x", [u, u3.id])).map((r) => r.thread_id),
      judgeReads: (await one('SELECT cognition_private.consolidation_units_v1($1, $2::uuid[]) AS j', [u, [u3.id]])).j[0].threadId ?? null,
      positionsOfA: (await rows('SELECT sp FROM andeel_reply_intent_private.topic_positions_v1($1, $2) ORDER BY sp', [u, A])).map((r) => Number(r.sp)).includes(u3.sp),
      positionsOfB: (await rows('SELECT sp FROM andeel_reply_intent_private.topic_positions_v1($1, $2) ORDER BY sp', [u, B])).map((r) => Number(r.sp)).includes(u3.sp),
    });
    assert.deepEqual(await readers(), { now: A, atItsOwnPosition: A, atTheHeadThen: A, attribution: [], judgeReads: A, positionsOfA: true, positionsOfB: false });
    // Detached from its topic.
    assert.deepEqual(await detach(A, u3), ['APPLIED', null]);
    const row = await one('SELECT detached, thread_id, subject_cu_id, revision_kind FROM cognition_private.understanding_revisions WHERE user_id = $1 AND detached', [u]);
    assert.deepEqual(row, { detached: true, thread_id: A, subject_cu_id: u3.id, revision_kind: 'REATTRIBUTION' }, 'recorded in the ledger of the topic the unit leaves');
    // Now: no topic for every reader of the current understanding; the positions that were before the revision: unchanged.
    assert.deepEqual(await readers(), { now: null, atItsOwnPosition: A, atTheHeadThen: A, attribution: [null], judgeReads: null, positionsOfA: false, positionsOfB: false });
    assert.equal(await count('SELECT count(*) FROM cognition_private.projected_unit_results_v1(NULL, NULL) x WHERE x.cu_id = $1', [u3.id]), 1, 'the unit\'s result is still one row');
    // The conversation goes on: at the later position the unit has no topic; at the earlier ones it still has.
    const [u5] = await units(u, s, ['USER']);
    assert.deepEqual([await unitTopic(u3.id, s, u5.sp), await unitTopic(u3.id, s, u4.sp), await unitTopic(u3.id, s, u3.sp)], [null, A, A], 'from its instant on, never earlier');
    // Detaching again is refused (it has no topic); a later re-attribution is the newest assertion and wins.
    assert.deepEqual(await detach(A, u3), ['REJECTED', 'REVISION_DETACH_NOT_ATTRIBUTED']);
    await revise(u, 'CONSOLIDATION', { kind: 'REATTRIBUTION', threadId: B, subjectCuId: u3.id, evidenceItemId: ev, basisRevisionId: await headOf(B) });
    assert.deepEqual([(await readers()).now, (await readers()).positionsOfB, await unitTopic(u3.id, s, u5.sp)], [B, true, null], 'B now; still no topic where only the detachment was known');
    assert.deepEqual(await detach(A, u3), ['REJECTED', 'REVISION_DETACH_NOT_ATTRIBUTED'], 'it is B\'s now');
    assert.deepEqual(await detach(B, u3), ['APPLIED', null]);
    assert.equal((await readers()).now, null);
    // A deleted topic's detachment is not read (0253's fence, unchanged): the unit falls back to what may be read.
    assert.equal(await del(u, 'THREAD', B), 'DELETED');
    assert.notEqual(await unitTopic(u3.id), B, 'never a deleted topic');
  });

  await report.section('N1 NEGATIVE CONTROL: the projection without the detached reading - the unit is still read under the topic it left', async () => {
    const u = await granted({ CONSOLIDATION: 'ACTIVE' });
    const s = await newSession(u);
    const [u1, u2] = await units(u, s, ['USER', 'USER']);
    const A = await topic(u, s, u1);
    await attributed(u, u2, A);
    const ev = await evidence(u, 'CONSOLIDATION', [ref(u2)], A);
    await revise(u, 'CONSOLIDATION', { kind: 'REATTRIBUTION', threadId: A, subjectCuId: u2.id, detached: true, evidenceItemId: ev });
    assert.equal(await unitTopic(u2.id), null);
    await control(async () => {
      await rewrite(UNIT_RESULTS, 'CASE WHEN r.detached THEN NULL ELSE r.thread_id END', 'r.thread_id');
      assert.equal(await unitTopic(u2.id), A, 'weakened: the detached unit is read under the topic it left');
    });
    // ... and the validation without its rule lets a unit "leave" a topic it never belonged to.
    const [u3] = await units(u, s, ['USER']);
    const wrong = revisionOf('CONSOLIDATION', { kind: 'REATTRIBUTION', threadId: A, subjectCuId: u3.id, detached: true, evidenceItemId: ev, basisRevisionId: await headOf(A) });
    await control(async () => {
      await rewrite('cognition_private.validate_understanding_revision_v1()', 'IF NEW.detached AND ', 'IF false AND NEW.detached AND ');
      assert.deepEqual(await record(u, wrong), ['APPLIED', null], 'weakened: recorded');
    });
    assert.deepEqual(await record(u, wrong), ['REJECTED', 'REVISION_DETACH_NOT_ATTRIBUTED']);
  });
}

async function groundedRevision(report) {
  await report.section('G1 the item, its statement and the revision are written whole or not at all; every refusal is answered and recorded once', async () => {
    const u = await granted({ CONSOLIDATION: 'ACTIVE' });
    const s = await newSession(u);
    const [u1, u2] = await units(u, s, ['USER', 'USER']);
    const A = await topic(u, s, u1);
    const mk = async (fields = {}, itemFields = {}) => {
      const item = { ...itemOf('CONSOLIDATION', [ref(u1), ref(u2)], A), ...itemFields };
      return { item, revision: revisionOf('CONSOLIDATION', { kind: 'NAME', threadId: A, nameText: 'اسم مؤسَّس', evidenceItemId: item.itemId, basisRevisionId: await headOf(A), ...fields }) };
    };
    // 1. applied whole
    const ok = await mk();
    assert.deepEqual(await three(u), [0, 0, 0, 0]);
    assert.deepEqual(await grounded(u, ok.item, 'جملة اصطناعية تصف الدليل', ok.revision), ['APPLIED', null]);
    assert.deepEqual(await three(u), [1, 1, 2, 1], 'the item, its statement, its two references, the revision');
    assert.equal((await one('SELECT evidence_item_id e FROM cognition_private.understanding_revisions WHERE id = $1', [ok.revision.revisionId])).e, ok.item.itemId);
    assert.equal((await one('SELECT reference_count n FROM cognition_private.evidence_statements WHERE item_id = $1', [ok.item.itemId])).n, 2, 'the statement carries the item\'s own count');
    const kept = await three(u);
    const records = await allRecords(u);
    // 2. the revision is refused (its basis is stale): nothing of the three remains; one record says so
    const stale = await mk({ basisRevisionId: null, nameText: 'اسم آخر' });
    const [o2, r2] = await grounded(u, stale.item, 'جملة ثانية', stale.revision);
    assert.deepEqual([o2, r2], ['REJECTED', 'REVISION_BASIS_STALE']);
    assert.deepEqual(await three(u), kept, 'no item, no statement, no reference, no revision of the refused call');
    assert.equal(await count('SELECT count(*) FROM cognition_private.evidence_items WHERE id = $1', [stale.item.itemId]), 0);
    assert.equal(await allRecords(u), records + 1, 'exactly one decision record of the refused call');
    assert.deepEqual((await recordsOf(u, 'UNDERSTANDING_REVISION')).at(-1), ['CONSOLIDATION', 'ACTIVE', 'REJECTED', 'REVISION_BASIS_STALE']);
    const last = await one(`SELECT subject_ids, to_jsonb(d) - 'id' - 'user_id' - 'subject_ids' - 'recorded_at' AS rest FROM cognition_private.decision_records d
        WHERE d.user_id = $1 ORDER BY d.recorded_at DESC, d.id DESC LIMIT 1`, [u]);
    assert.deepEqual(last.subject_ids, [stale.revision.revisionId, A]);
    assert.ok(!JSON.stringify(last.rest).includes('جملة') && !JSON.stringify(last.rest).includes('اسم'), 'the record is content-free');
    // 3. the item is refused (it cites a unit that is not the person's): nothing remains
    const foreign = await mk({}, { references: [{ cuId: randomUUID(), owner: 'STATED' }] });
    const [o3] = await grounded(u, foreign.item, 'جملة ثالثة', foreign.revision);
    assert.notEqual(o3, 'APPLIED');
    assert.deepEqual(await three(u), kept, 'a refused item takes its statement and its revision with it');
    // 4. no statement is a legitimate grounded revision
    const bare = await mk({ nameText: 'اسم بلا جملة' });
    assert.deepEqual(await grounded(u, bare.item, null, bare.revision), ['APPLIED', null]);
    assert.deepEqual(await three(u), [kept[0] + 1, kept[1], kept[2] + 2, kept[3] + 1]);
    // 5. the revision must rest on THAT item; the statement is one bounded line
    const other = await mk();
    await invalid(() => grounded(u, other.item, 'جملة', { ...other.revision, evidenceItemId: ok.item.itemId }));
    await invalid(() => grounded(u, other.item, ' جملة ', other.revision));
    await invalid(() => grounded(u, other.item, 'سطر\nسطر', other.revision));
    // 6. a pause: answered as the fence answers, nothing written
    const kept2 = await three(u);
    await pause(u);
    const paused = await mk({ nameText: 'اسم بعد التوقف' });
    const [o6] = await grounded(u, paused.item, 'جملة', paused.revision);
    assert.ok(['SKIPPED_NOT_PERMITTED', 'DISCARDED_CONSENT_CHANGED'].includes(o6), `a pause is answered, not raised (${o6})`);
    assert.deepEqual(await three(u), kept2);
    assert.equal(await resume(u), 'RESUMED');
    // 7. the modes: HELD owes; SHADOW keeps nothing; LEGACY is not active
    for (const [mode, expectedOutcome] of [['HELD', 'HELD_OWED'], ['SHADOW', 'SHADOW_ONLY'], ['LEGACY', 'NOT_ACTIVE']]) {
      await setMode(u, 'CONSOLIDATION', mode);
      const m = await mk({ nameText: 'اسم تحت وضع آخر' });
      assert.equal((await grounded(u, m.item, 'جملة', m.revision))[0], expectedOutcome, mode);
      assert.deepEqual(await three(u), kept2, `${mode}: nothing of the three is kept`);
    }
    await assert.rejects(() => asPerson(u, 'SELECT * FROM public.server_record_grounded_revision_v1($1, $2::jsonb, NULL, $3::jsonb)', [u, '{}', '{}']), (e) => e.code === '42501');
  });

  await report.section('N2 NEGATIVE CONTROL: the three writers called one after another (the pre-0272 way) leave an item and a statement with no revision', async () => {
    const u = await granted({ CONSOLIDATION: 'ACTIVE' });
    const s = await newSession(u);
    const [u1] = await units(u, s, ['USER']);
    const A = await topic(u, s, u1);
    await revise(u, 'CONSOLIDATION', { kind: 'NAME', threadId: A, nameText: 'اسم أول', evidenceItemId: await evidence(u, 'CONSOLIDATION', [ref(u1)], A) });
    const start = await three(u);
    const item = itemOf('CONSOLIDATION', [ref(u1)], A);
    const revision = revisionOf('CONSOLIDATION', { kind: 'NAME', threadId: A, nameText: 'اسم ثان', evidenceItemId: item.itemId });   // basis stale
    await control(async () => {
      await server('SELECT * FROM public.server_record_evidence_item_v1($1, $2::jsonb)', [u, JSON.stringify(item)]);
      assert.equal((await server('SELECT public.server_record_evidence_statement_v1($1, $2, $3) AS o', [u, item.itemId, 'جملة يتيمة']))[0].o, 'RECORDED');
      assert.deepEqual(await record(u, revision), ['REJECTED', 'REVISION_BASIS_STALE']);
      assert.deepEqual(await three(u), [start[0] + 1, start[1] + 1, start[2] + 1, start[3]], 'the orphan: an item and a statement no revision rests on');
    });
    assert.deepEqual(await grounded(u, item, 'جملة يتيمة', revision), ['REJECTED', 'REVISION_BASIS_STALE']);
    assert.deepEqual(await three(u), start, 'the grounded writer leaves none');
    // ... and the grounded writer itself without its rollback would leave them.
    await control(async () => {
      await rewrite(GROUNDED, "RAISE EXCEPTION 'GROUNDED_REVISION_REFUSED' USING ERRCODE = 'P0001', DETAIL = COALESCE(v_rev.o, 'REJECTED'), HINT = COALESCE(v_rev.r, '');",
        "RETURN QUERY SELECT v_rev.o, v_rev.r, NULL::uuid; RETURN;");
      const again = { ...item, itemId: randomUUID() };
      const [r] = await rows('SELECT outcome FROM cognition_private.record_grounded_revision_v1($1, $2::jsonb, $3, $4::jsonb)',
        [u, JSON.stringify(again), 'جملة يتيمة', JSON.stringify({ ...revision, revisionId: randomUUID(), evidenceItemId: again.itemId })]);
      assert.equal(r.outcome, 'REJECTED');
      assert.deepEqual(await three(u), [start[0] + 1, start[1] + 1, start[2] + 1, start[3]], 'weakened: the refused revision leaves its item and statement');
    });
  });

  await report.section('G2 the reconciliation decision with grounded elements: one refused element takes every other with it; then applied whole', async () => {
    const d = await disagreement();
    const start = await three(d.u);
    const element = async (name, basis) => {
      const item = itemOf('RECONCILIATION', [ref(d.unit)], d.thread);
      return { item, statement: `جملة ${name}`, revision: revisionOf('RECONCILIATION', { kind: 'NAME', threadId: d.thread, nameText: name, evidenceItemId: item.itemId, basisRevisionId: basis }) };
    };
    const good = await element('اسم جديد', await headOf(d.thread));
    const badItem = itemOf('RECONCILIATION', [ref(d.unit)], d.thread);
    const bad = { item: badItem, statement: 'جملة مرفوضة', revision: revisionOf('RECONCILIATION', { kind: 'NAME', threadId: randomUUID(), nameText: 'اسم', evidenceItemId: badItem.itemId }) };
    const [o, reason] = await decideItem(d.u, d.it.id, d.got.token, { verdict: 'BOTH_REFINED', reasonCode: 'BOTH_PARTIAL', revisions: [good, bad] });
    assert.equal(o, 'STILL_OPEN', `refused as a whole (${reason})`);
    assert.deepEqual(await three(d.u), start, 'no item, no statement, no revision of either element');
    assert.equal((await itemsOf(d.u))[0].state, 'STILL_OPEN');
    // a malformed grounded element is a malformed decision
    await invalid(() => decideItem(d.u, d.it.id, d.got.token, { verdict: 'BOTH_REFINED', reasonCode: 'BOTH_PARTIAL', revisions: [{ revision: good.revision }] }));
    await invalid(() => decideItem(d.u, d.it.id, d.got.token, { verdict: 'BOTH_REFINED', reasonCode: 'BOTH_PARTIAL', revisions: [{ ...good, extra: 1 }] }));
    // applied whole: the grounded element and a plain revision (0271's form) side by side
    const ev = await evidence(d.u, 'RECONCILIATION', [ref(d.unit)], d.other);
    const base = await three(d.u);
    const plain = revisionOf('RECONCILIATION', { kind: 'NAME', threadId: d.other, nameText: 'اسم الآخر', evidenceItemId: ev, basisRevisionId: await headOf(d.other) });
    assert.deepEqual(await decideItem(d.u, d.it.id, d.got.token, { verdict: 'BOTH_REFINED', reasonCode: 'BOTH_PARTIAL', revisions: [good, plain] }), ['APPLIED', 'BOTH_REFINED']);
    assert.deepEqual(await three(d.u), [base[0] + 1, base[1] + 1, base[2] + 1, base[3] + 2]);
    assert.deepEqual((await itemsOf(d.u))[0].revision_ids.sort(), [good.revision.revisionId, plain.revisionId].sort(), 'the item names both revisions');
    await endCall(d.x);
  });
}

async function staleness(report) {
  await report.section('S1 the decision is STALE exactly when the identity version moved AND a topic it names changed since the detection - for every kind', async () => {
    const d = await disagreement();
    const u = d.u;
    const ev = await evidence(u, 'RECONCILIATION', [ref(d.unit)], d.thread);
    const decisionOf = (revision) => ({ verdict: 'LIVE_ADOPTED', reasonCode: 'LIVE_CLEARER', revisions: [revision] });
    const name = async (thread, text = 'اسم مقترح') => revisionOf('RECONCILIATION', { kind: 'NAME', threadId: thread, nameText: text, evidenceItemId: ev, basisRevisionId: await headOf(thread) });
    const whatIf = (decision) => control(() => decideItem(u, d.it.id, d.got.token, decision));
    const basis = d.it.basis;
    // 0. nothing moved: the decision would apply
    assert.deepEqual(await whatIf(decisionOf(await name(d.thread))), ['APPLIED', 'LIVE_ADOPTED']);
    // 1. the identity version moved, no topic of the decision changed: not stale
    await moveIdentityVersion(u);
    assert.notEqual((await one('SELECT current_version::text v FROM public.conversation_world_thread_identity_clocks WHERE user_id = $1', [u])).v, basis, 'the version moved');
    assert.deepEqual(await whatIf(decisionOf(await name(d.thread))), ['APPLIED', 'LIVE_ADOPTED'], 'version alone is not staleness');
    // 2. ... and a topic changed alone (the version as at detection): not stale either - shown in a what-if
    await control(async () => {
      await q('SET LOCAL session_replication_role = \'replica\'');
      await q('UPDATE public.conversation_world_thread_identity_clocks SET current_version = $2 WHERE user_id = $1', [u, basis]);
      await q('SET LOCAL session_replication_role = \'origin\'');
      await revise(u, 'RECONCILIATION', await name(d.thread, 'اسم أحدث'));
      assert.deepEqual(await decideItem(u, d.it.id, d.got.token, decisionOf(await name(d.thread))), ['APPLIED', 'LIVE_ADOPTED'], 'a changed topic alone is not staleness');
    });
    // 3. both: the topic the decision names was renamed after the detection, and the version moved.
    await revise(u, 'RECONCILIATION', await name(d.thread, 'اسم أحدث'));
    const before = await three(u);
    const records = await recordsOf(u, 'RECONCILIATION');
    const earlierUnit = d.earlier;
    const candidates = {
      NAME: await name(d.thread),
      RELATION: revisionOf('RECONCILIATION', { kind: 'RELATION', threadId: d.other, relatedThreadId: d.thread, relation: 'RELATED', evidenceItemId: ev, basisRevisionId: await headOf(d.other) }),
      RETIREMENT: revisionOf('RECONCILIATION', { kind: 'RETIREMENT', threadId: d.thread, evidenceItemId: ev, basisRevisionId: await headOf(d.thread) }),
      REATTRIBUTION: revisionOf('RECONCILIATION', { kind: 'REATTRIBUTION', threadId: d.thread, subjectCuId: earlierUnit.id, evidenceItemId: ev, basisRevisionId: await headOf(d.thread) }),
    };
    for (const [kind, revision] of Object.entries(candidates)) {
      assert.deepEqual(await decideItem(u, d.it.id, d.got.token, decisionOf(revision)), ['STALE', 'STALE'], `${kind}: computed against an older understanding of the topic`);
      const [it] = await itemsOf(u);
      assert.deepEqual([it.state, it.reason_code, it.revision_ids], ['STILL_OPEN', 'STALE', []], `${kind}: the item stays open`);
    }
    assert.deepEqual(await three(u), before, 'nothing was written by a stale decision');
    assert.equal((await recordsOf(u, 'RECONCILIATION')).length, records.length + Object.keys(candidates).length, 'each refusal is recorded');
    assert.deepEqual((await recordsOf(u, 'RECONCILIATION')).at(-1), ['RECONCILIATION', 'ACTIVE', 'NO_CHANGE', 'STALE']);
    // 4. the grounded form is judged the same
    const item = itemOf('RECONCILIATION', [ref(d.unit)], d.thread);
    const groundedName = { item, statement: 'جملة', revision: { ...(await name(d.thread)), evidenceItemId: item.itemId } };
    assert.deepEqual(await decideItem(u, d.it.id, d.got.token, decisionOf(groundedName)), ['STALE', 'STALE']);
    assert.deepEqual(await three(u), before);
    // 5. NEGATIVE CONTROL: without the rule the stale decision overwrites the newer understanding
    await control(async () => {
      await rewrite(DECIDE, 'OR (v_version <> v_item.basis_identity_version\n', 'OR (false AND v_version <> v_item.basis_identity_version\n');
      assert.deepEqual(await decideItem(u, d.it.id, d.got.token, decisionOf(candidates.NAME)), ['APPLIED', 'LIVE_ADOPTED'], 'weakened: the stale decision is applied');
    });
    // 6. a decision naming only a topic that did NOT change is applied on the same moved version
    assert.deepEqual(await decideItem(u, d.it.id, d.got.token, decisionOf(await name(d.other, 'اسم الآخر'))), ['APPLIED', 'LIVE_ADOPTED']);
    await endCall(d.x);
  });
}

async function automaticHold(report) {
  await report.section('A1 repeated CONSOLIDATION failures -> automatic HELD; HELD_OWED once; nothing claimed; the release queues the owed scope and settles its record', async () => {
    await putAside();
    const n = await holdThreshold('CONSOLIDATION');
    assert.ok(n >= 2, 'the hold is for REPEATED failure');
    const u = await granted({ CONSOLIDATION: 'ACTIVE' });
    const s = await newSession(u);
    const us = await units(u, s, Array.from({ length: n + 2 }, () => 'USER'));
    const topics = [];
    for (const unit of us) topics.push(await topic(u, s, unit));
    await policy(null, 1, null);   // one attempt is terminal: each failed row is one FAILED_OWED outcome record (0271)
    try {
      for (let i = 0; i < n; i += 1) {
        assert.equal(await modeOf(u, 'CONSOLIDATION'), 'ACTIVE', `still ACTIVE before failure ${i + 1}`);
        const [o, id] = await enqueue(u, topicWork(topics[i], s));
        assert.equal(o, 'ENQUEUED');
        const got = await claim();
        assert.equal(got?.work_id, id);
        assert.equal(await settle(u, id, got.token, 'FAILED'), 'FAILED_OWED');
      }
    } finally { await policy(null, 3, null); }
    assert.equal(await modeOf(u, 'CONSOLIDATION'), 'HELD', '0241\'s rule held the responsibility on the repeated failure 0271 recorded');
    assert.equal((await recordsOf(u, 'AUTOMATIC_HOLD')).length, 1, 'exactly one AUTOMATIC_HOLD record');
    assert.deepEqual((await rows(`SELECT from_mode AS f, to_mode AS t, actor, reason FROM cognition_private.activation_mode_events WHERE user_id = $1 AND responsibility = 'CONSOLIDATION' AND to_mode = 'HELD'`, [u])),
      [{ f: 'ACTIVE', t: 'HELD', actor: 'AUTOMATIC_HOLD', reason: 'REPEATED_FAILURE' }]);
    // Under HELD: the offer is owed - once per scope, however often it is offered; no row; nothing to claim.
    const held = topics[n];
    for (let i = 0; i < 3; i += 1) assert.deepEqual(await enqueue(u, topicWork(held, s)), ['HELD_OWED', null]);
    assert.deepEqual(await recordsOf(u, 'CONSOLIDATION_OWED'), [['CONSOLIDATION', 'HELD', 'HELD_OWED', 'RESPONSIBILITY_HELD']], 'owed ONCE');
    assert.deepEqual(await openWork(u), [], 'no work row under HELD');
    assert.equal(await claim(), null, 'claims stop');
    assert.deepEqual((await owed(u, 'CONSOLIDATION')).filter(([kind]) => kind === 'CONSOLIDATION_OWED'), [['CONSOLIDATION_OWED', 'HELD_OWED', held]]);
    // The operator releases the hold: the owed scope is queued again, its record settled; work resumes.
    await setMode(u, 'CONSOLIDATION', 'ACTIVE');
    assert.deepEqual(await openWork(u), [['TOPIC', held, 'OWED', 'PENDING']], 'the release queued exactly the owed scope that may still run');
    assert.deepEqual((await recordsOf(u, 'CONSOLIDATION_OWED')).at(-1), ['CONSOLIDATION', 'ACTIVE', 'NO_CHANGE', 'OWED_TAKEN_UP']);
    assert.deepEqual((await owed(u, 'CONSOLIDATION')).filter(([kind, , id]) => kind === 'CONSOLIDATION_OWED' && id === held), [], 'no longer owed: it is queued');
    const got = await claim();
    assert.deepEqual([got?.scope_id, got?.trigger, got?.mode], [held, 'OWED', 'ACTIVE'], 'claims resume');
    assert.equal(await settle(u, got.work_id, got.token, 'DONE', 'UNDERSTOOD_NOTHING_NEW'), 'DONE');
    assert.equal(await modeOf(u, 'CONSOLIDATION'), 'ACTIVE', 'the failures before the release do not hold it again');
    // Offered again afterwards: ordinary work, no owed record.
    const owedRecords = (await recordsOf(u, 'CONSOLIDATION_OWED')).length;
    assert.equal((await enqueue(u, topicWork(held, s)))[0], 'ENQUEUED');
    assert.equal((await recordsOf(u, 'CONSOLIDATION_OWED')).length, owedRecords);
    await putAside();
    // Held again (the operator), another scope owed, and that topic then deleted by the person: the release does not
    // queue it (what may no longer be processed is never resumed).
    await setMode(u, 'CONSOLIDATION', 'HELD');
    assert.deepEqual(await enqueue(u, topicWork(topics[n + 1], s)), ['HELD_OWED', null]);
    assert.equal(await del(u, 'THREAD', topics[n + 1]), 'DELETED');
    await setMode(u, 'CONSOLIDATION', 'ACTIVE');
    assert.deepEqual(await openWork(u), [], 'the owed work of a deleted topic is not resumed');
  });

  await report.section('A2 repeated RECONCILIATION failures -> automatic HELD; a queued row is owed once; the decision is HELD_OWED; the release queues the open item', async () => {
    const n = await holdThreshold('RECONCILIATION');
    const d = await disagreement();
    const u = d.u;
    const epoch = (await one('SELECT epoch::text AS e FROM cognition_private.consent_heads WHERE user_id = $1', [u])).e;
    const requeue = () => q("SELECT * FROM cognition_private.enqueue_consolidation_work_v1($1, $2, 'RECONCILIATION', $3, 'DISAGREEMENT', '{}', NULL, NULL, 'ACTIVE', $4)", [u, d.s, d.it.id, epoch]);
    await policy(null, 1, null);
    try {
      let got = d.got;
      for (let i = 0; i < n; i += 1) {
        assert.equal(await modeOf(u, 'RECONCILIATION'), 'ACTIVE', `still ACTIVE before failure ${i + 1}`);
        assert.equal(await settle(u, got.work_id, got.token, 'FAILED'), 'FAILED_OWED');
        // the same open item is offered to a worker again (the owner stands for the next settlement's offer)
        await requeue();
        if (i < n - 1) got = await claim();
      }
    } finally { await policy(null, 3, null); }
    assert.equal(await modeOf(u, 'RECONCILIATION'), 'HELD', 'reconciliation work\'s failures drive 0241\'s rule');
    assert.equal((await recordsOf(u, 'AUTOMATIC_HOLD')).length, 1);
    // The queued row under HELD: not claimed; owed once.
    assert.equal(await claim(), null, 'claims stop');
    assert.equal(await claim(), null);
    assert.deepEqual(await recordsOf(u, 'CONSOLIDATION_OWED'), [['RECONCILIATION', 'HELD', 'HELD_OWED', 'RESPONSIBILITY_HELD']], 'owed ONCE');
    assert.deepEqual(await openWork(u), []);
    assert.equal((await itemsOf(u))[0].state, 'OPEN', 'the item is kept');
    // A late decision by the last holder under HELD changes nothing.
    const outcome = await decideItem(u, d.it.id, d.got.token, { verdict: 'DURABLE_STANDS', reasonCode: 'DURABLE_CLEARER', revisions: [] });
    assert.ok(['HELD_OWED', 'NOT_HOLDER'].includes(outcome[0]), `nothing is decided under HELD (${outcome[0]})`);
    assert.equal((await itemsOf(u))[0].state, 'OPEN');
    // The release: the open item's work is queued again and can be decided.
    await setMode(u, 'RECONCILIATION', 'ACTIVE');
    assert.deepEqual(await openWork(u), [['RECONCILIATION', d.it.id, 'DISAGREEMENT', 'PENDING']]);
    assert.deepEqual((await recordsOf(u, 'CONSOLIDATION_OWED')).at(-1), ['RECONCILIATION', 'ACTIVE', 'NO_CHANGE', 'OWED_TAKEN_UP']);
    const got = await claim();
    assert.equal(got?.scope_id, d.it.id);
    assert.deepEqual(await decideItem(u, d.it.id, got.token, { verdict: 'DURABLE_STANDS', reasonCode: 'DURABLE_CLEARER', revisions: [] }), ['NO_CHANGE', 'DURABLE_STANDS']);
    await endCall(d.x);
  });

  await report.section('N3 NEGATIVE CONTROL: without the once-rule every offer under HELD writes another owed record', async () => {
    const u = await granted({ CONSOLIDATION: 'ACTIVE' });
    const s = await newSession(u);
    const [cu] = await units(u, s, ['USER']);
    const t = await topic(u, s, cu);
    await setMode(u, 'CONSOLIDATION', 'HELD');
    await control(async () => {
      await rewrite(ENQUEUE, "WHERE NOT cognition_private.consolidation_owed_open_v1(p_user_id, 'CONSOLIDATION', v_scope)", 'WHERE true');
      await enqueue(u, topicWork(t, s)); await enqueue(u, topicWork(t, s));
      assert.equal((await recordsOf(u, 'CONSOLIDATION_OWED')).length, 2, 'weakened: owed twice');
    });
    await enqueue(u, topicWork(t, s)); await enqueue(u, topicWork(t, s));
    assert.equal((await recordsOf(u, 'CONSOLIDATION_OWED')).length, 1);
    // ... and without the resume the release leaves the owed scope waiting for a trigger that may never come.
    await control(async () => {
      await q('ALTER TABLE cognition_private.activation_modes DISABLE TRIGGER cognition_activation_modes_resume_owed_consolidation');
      await setMode(u, 'CONSOLIDATION', 'ACTIVE');
      assert.deepEqual(await openWork(u), [], 'weakened: nothing is queued on release');
    });
    await setMode(u, 'CONSOLIDATION', 'SHADOW');
    assert.deepEqual(await openWork(u), [['TOPIC', t, 'OWED', 'PENDING']], 'a release to SHADOW resumes as well');
    await putAside();
  });
}

// ------------------------------------------------------------------ the present Memory capture under CONSOLIDATION ACTIVE
const STOPPED = 'cognition_private.legacy_writer_stopped_v1(uuid,text)';
const STOPPED_SET = 'cognition_private.legacy_stopped_responsibilities_v1(uuid)';
const EXEMPT = "AND (m.mode = 'HELD' OR (m.mode = 'ACTIVE' AND m.responsibility NOT IN ('RECONCILIATION', 'CONSOLIDATION')))";
const EXEMPT_0271 = "AND (m.mode = 'HELD' OR (m.mode = 'ACTIVE' AND m.responsibility <> 'RECONCILIATION'))";
const CAPTURE_RELATIONS = ['public.memories', 'public.memory_subject_attributions', 'public.memory_retrieval_terms', 'public.memory_person_labels', 'public.memory_compound_coverages'];
/** A post-response analysis run of a turn (0236's fixture): the owner of the present writers' writes. */
async function captureRun(u) {
  const s = await newSession(u);
  const [unit] = await units(u, s, ['USER']);
  const id = randomUUID();
  await q(`INSERT INTO public.post_response_intelligence_executions (id, event_id, user_id, session_id, source_turn_id, event_version, state, current_stage)
           VALUES ($1, gen_random_uuid(), $2, $3, $4, '1.0', 'RUNNING', 'RECEIVED')`, [id, u, s, unit.turn]);
  return { x: id, turn: unit.turn };
}
/** The present Memory capture's write under its run's owner token: 'WRITTEN', or the refusal's [code, message, detail]. */
async function captureMemory(run, u, { commit = true } = {}) {
  if (commit) await q('BEGIN'); else await q('SAVEPOINT capture');
  try {
    await q("SELECT set_config('qandeel.post_response_owner', $1, true)", [`${run.x}:1`]);
    await q(`INSERT INTO public.memories (id, user_id, scope, type, content, source, confidence, importance, status)
             VALUES (gen_random_uuid(), $1, 'USER', 'PERSONAL_FACT', 'synthetic captured memory', 'USER_STATED', 0.6, 0.5, 'ACTIVE')`, [u]);
    if (commit) await q('COMMIT');
    return 'WRITTEN';
  } catch (e) {
    await q(commit ? 'ROLLBACK' : 'ROLLBACK TO SAVEPOINT capture');
    return [e.code, e.message, e.detail];
  }
}
const REFUSED_STOPPED = ['PT409', 'COGNITION_KNOWLEDGE_DISCARDED', 'DISCARD_LEGACY_WRITER_STOPPED'];
const capturedOf = (u) => count("SELECT count(*) FROM public.memories WHERE user_id = $1 AND content = 'synthetic captured memory'", [u]);
const stopsOf = async (u) => (await server('SELECT responsibility FROM public.server_legacy_writer_stops_v1($1)', [u])).map((r) => r.responsibility);
const precheckOf = async (u, run) => (await server('SELECT public.server_cognition_legacy_evidence_v1($1, $2, $3) AS o', [u, 'CONSOLIDATION', [run.turn]]))[0].o;
const captureStopped = async (u) => Promise.all(CAPTURE_RELATIONS.map(async (r) => (await one(`SELECT ${STOPPED.replace('(uuid,text)', '')}($1, $2) AS s`, [u, r])).s));

async function memoryCapture(report) {
  await report.section('M1 the present Memory capture under CONSOLIDATION: LEGACY and SHADOW write; ACTIVE writes and is not reported stopped; HELD is stopped as before', async () => {
    const u = await granted();
    const run = await captureRun(u);
    const seen = [];
    for (const mode of ['LEGACY', 'SHADOW', 'ACTIVE', 'HELD']) {
      if (mode !== 'LEGACY') await setMode(u, 'CONSOLIDATION', mode);
      seen.push([mode, await precheckOf(u, run), await captureMemory(run, u), [...new Set(await captureStopped(u))], await stopsOf(u)]);
    }
    assert.deepEqual(seen, [
      ['LEGACY', 'PROCEED', 'WRITTEN', [false], []],
      ['SHADOW', 'PROCEED', 'WRITTEN', [false], []],
      ['ACTIVE', 'PROCEED', 'WRITTEN', [false], []],
      ['HELD', 'DISCARD_LEGACY_WRITER_STOPPED', REFUSED_STOPPED, [true], ['CONSOLIDATION']],
    ], 'the precheck, the write, the stop of each of the five capture relations and the reported stops, per mode');
    assert.equal(await capturedOf(u), 3, 'three Memories landed (LEGACY, SHADOW, ACTIVE); HELD wrote none');
    // The exemption is CONSOLIDATION's alone: the interpretation's present writer is still stopped under ACTIVE.
    const other = await granted({ CONSOLIDATION: 'ACTIVE', INTERPRETATION: 'ACTIVE', RECONCILIATION: 'ACTIVE' });
    assert.deepEqual(await stopsOf(other), ['INTERPRETATION'], 'ACTIVE for all three: only the interpretation\'s present writer is stopped');
    assert.equal((await one(`SELECT ${STOPPED.replace('(uuid,text)', '')}($1, 'public.conversation_emerging_focuses') AS s`, [other])).s, true);
    assert.equal(await captureMemory(await captureRun(other), other), 'WRITTEN', 'and that person\'s Memory capture writes');
  });
  await report.section('N7 NEGATIVE CONTROL: the stop with 0271\'s exception only - CONSOLIDATION ACTIVE stops the present Memory capture (no Memory is formed)', async () => {
    const u = await granted({ CONSOLIDATION: 'ACTIVE' });
    const run = await captureRun(u);
    await control(async () => {
      await rewrite(STOPPED, EXEMPT, EXEMPT_0271);
      await rewrite(STOPPED_SET, EXEMPT, EXEMPT_0271);
      assert.deepEqual([await precheckOf(u, run), await captureMemory(run, u, { commit: false }), await stopsOf(u)],
        ['DISCARD_LEGACY_WRITER_STOPPED', REFUSED_STOPPED, ['CONSOLIDATION']], 'without 0272\'s exemption the ACTIVE person\'s Memory capture is refused (M1 fails)');
    });
    assert.equal(await captureMemory(run, u), 'WRITTEN', 'with it the same write lands');
  });
}

async function legacy(report) {
  await report.section('L1 a LEGACY person: every edited or new server function answers as before and writes nothing', async () => {
    const u = await granted();
    const s = await newSession(u);
    const [u1, u2] = await units(u, s, ['USER', 'USER']);
    const A = await topic(u, s, u1);
    await attributed(u, u2, A);
    const t = await callTurn(u, s, T1);
    await recordMap(u, t, T1_MAP());
    const before = [await allRecords(u), ...(await three(u)), await count('SELECT count(*) FROM cognition_private.consolidation_work WHERE user_id = $1', [u])];
    const item = itemOf('CONSOLIDATION', [ref(u2)], A);
    assert.deepEqual(await preview(u, asUnits(t, [[0, cp(T1)]])), [], 'the preview is silent');
    assert.deepEqual(await record(u, revisionOf('CONSOLIDATION', { kind: 'REATTRIBUTION', threadId: A, subjectCuId: u2.id, detached: true, evidenceItemId: item.itemId })), ['NOT_ACTIVE', null]);
    assert.deepEqual(await record(u, revisionOf('CONSOLIDATION', { kind: 'NAME', threadId: A, nameText: 'اسم', evidenceItemId: item.itemId })), ['NOT_ACTIVE', null]);
    assert.deepEqual(await grounded(u, item, 'جملة', revisionOf('CONSOLIDATION', { kind: 'NAME', threadId: A, nameText: 'اسم', evidenceItemId: item.itemId })), ['NOT_ACTIVE', null]);
    assert.deepEqual(await enqueue(u, topicWork(A, s)), ['NOT_ACTIVE', null]);
    assert.deepEqual(await decideItem(u, randomUUID(), randomUUID(), { verdict: 'DURABLE_STANDS', reasonCode: 'DURABLE_CLEARER', revisions: [] }), ['NOT_HOLDER', null]);
    assert.deepEqual([await allRecords(u), ...(await three(u)), await count('SELECT count(*) FROM cognition_private.consolidation_work WHERE user_id = $1', [u])], before, 'nothing was written');
    // The projections with an empty ledger answer the stored rows (the unit's stored topic), and the units of a LEGACY
    // person's voice turn still get their committed summary from the shared computation.
    assert.equal(await unitTopic(u2.id), A);
    assert.equal(await count('SELECT count(*) FROM cognition_private.understanding_revisions WHERE user_id = $1', [u]), 0);
    const [whole] = await cut(u, s, t.turn, T1, [[0, cp(T1)]], 'LIVE_CALL_SPEECH');
    const sum = await one('SELECT word_count, doubtful_count, high_impact_doubtful_count FROM cognition_private.unit_hearing_confidences WHERE unit_id = $1', [whole]);
    const want = expected(T1_MAP(), [0, cp(T1)]);
    assert.deepEqual(sum, { word_count: want.word_count, doubtful_count: want.doubtful_count, high_impact_doubtful_count: want.high_impact_doubtful_count });
  });
}

// ------------------------------------------------------------------------------------- the Replay scenarios (rolled back)
const tq = (sql, v = []) => rt.q(sql, v);
const trows = (sql, v = []) => rt.rows(sql, v);
const tone = async (sql, v = []) => (await trows(sql, v))[0];
const owner = () => rt.asRole('postgres');
let placement = 0;
async function treplica(work) {
  await owner();
  await tq("SET LOCAL session_replication_role = 'replica'");
  const out = await work();
  await tq("SET LOCAL session_replication_role = 'origin'");
  return out;
}
async function tsession(u) {
  const id = randomUUID();
  await owner();
  await tq("INSERT INTO public.conversation_sessions (id, user_id, status, channel) VALUES ($1, $2, 'ACTIVE', 'TEXT')", [id, u]);
  return id;
}
async function tunits(u, s, n) {
  await owner();
  let sp = Number((await tone('SELECT coalesce((SELECT current_sp FROM public.session_semantic_clocks WHERE session_id = $1), 0) AS sp', [s])).sp);
  const out = [];
  for (let i = 0; i < n; i += 1) {
    const [turn, batch, unit] = [randomUUID(), randomUUID(), randomUUID()];
    sp += 1;
    await tq("INSERT INTO public.conversation_turns (id, session_id, user_id, role, status, content) VALUES ($1, $2, $3, 'USER', 'COMPLETED', 'نص اصطناعي')", [turn, s, u]);
    await tq(`INSERT INTO public.conversation_unit_commit_batches (id, user_id, session_id, source_turn_id, canonical_fingerprint, source_content_sha256,
               unit_count, evaluator_version, policy_version, segmentation_provider, segmentation_model, segmentation_prompt_version)
             VALUES ($1, $2, $3, $4, sha256($5::bytea), sha256($5::bytea), 1, 'v1', 'v1', 'PROBE', 'probe', 'v1')`, [batch, u, s, turn, Buffer.from(`${s}:${turn}`)]);
    await tq(`INSERT INTO public.conversation_units (id, user_id, session_id, source_turn_id, commit_batch_id, source_role, speaker_state, source_modality,
               ordinal_within_turn, source_span_start, source_span_end, committed_text, source_content_sha256, session_position)
             VALUES ($1, $2, $3, $4, $5, 'USER', 'RESOLVED', 'TEXT', 0, 0, 1, 'x', sha256(convert_to('x', 'UTF8')), $6)`, [unit, u, s, turn, batch, sp]);
    out.push({ id: unit, sp, s, batch, turn });
  }
  await tq(`INSERT INTO public.session_semantic_clocks (session_id, user_id, current_sp) VALUES ($1, $2, $3)
           ON CONFLICT (session_id) DO UPDATE SET current_sp = excluded.current_sp`, [s, u, sp]);
  return out;
}
async function tfocus(u, unit) {
  const [id, handle] = [randomUUID(), randomUUID()];
  await treplica(() => tq(`INSERT INTO public.conversation_emerging_focuses (id, user_id, session_id, grounding_handle_id, started_cu_id, started_sp,
             started_event_sequence) VALUES ($1, $2, $3, $4, $5, $6, 1)`, [id, u, unit.s, handle, unit.id, unit.sp]));
  return { id, handle };
}
const tbind = (u, f, thread, unit, kind) => treplica(() => tq(`INSERT INTO public.conversation_thread_focus_bindings (emerging_focus_id, binding_id,
    thread_id, user_id, session_id, bound_cu_id, bound_sp, same_sp_event_sequence, binding_kind) VALUES ($1, gen_random_uuid(), $2, $3, $4, $5, $6, 2, $7)`,
[f, thread, u, unit.s, unit.id, unit.sp, kind]));
const tresult = (u, unit, outcome, f = null, thread = null, candidates = []) => treplica(() => tq(`INSERT INTO public.conversation_thread_semantic_unit_results
    (cu_id, commit_batch_id, user_id, session_id, session_position, outcome, emerging_focus_id, thread_id, candidate_thread_ids, thread_layer_event_sequence)
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::uuid[], 2)`, [unit.id, unit.batch, u, unit.s, unit.sp, outcome, f, thread, candidates]));
/** A topic established at `unit` (verify-migration-0253.mjs's fixture: focus, Home, availability, binding, unit result). */
async function ttopic(u, unit, { wording = null, firstName = null } = {}) {
  const f = await tfocus(u, unit);
  const id = randomUUID();
  placement += 1;
  await treplica(async () => {
    await tq(`INSERT INTO public.conversation_threads (id, user_id, grounding_emerging_focus_id, established_session_id, established_cu_id, established_sp,
               established_event_sequence, establishment_path) VALUES ($1, $2, $3, $4, $5, $6, 2, 'TE-01')`, [id, u, f.id, unit.s, unit.id, unit.sp]);
    await tq("INSERT INTO public.conversation_world_spatial_authorities (user_id, address_scheme, created_at) VALUES ($1, 'QANDEEL_OSDAP_V1', now()) ON CONFLICT DO NOTHING", [u]);
    await tq(`INSERT INTO public.conversation_thread_homes (thread_id, home_anchor_id, user_id, address_scheme, placement_x, placement_y, placement_attempt,
               placement_base_x, placement_base_y, world_fingerprint, origin_fingerprint, placement_engine_version, established_session_id, established_cu_id,
               established_sp, established_event_sequence)
             VALUES ($1, gen_random_uuid(), $2, 'QANDEEL_OSDAP_V1', $3, 0, 0, $3, 0, sha256('w'::bytea), sha256('o'::bytea), 'canonical-home-placement-engine-v1',
               $4, $5, $6, 2)`, [id, u, placement * 1000, unit.s, unit.id, unit.sp]);
    await tq('INSERT INTO public.historical_thread_availability (thread_id, user_id, world_version) VALUES ($1, $2, 1000000)', [id, u]);
    await tq(`INSERT INTO public.conversation_thread_identity_evidence (thread_id, evidence_ordinal, user_id, session_id, cu_id, reference_index, exact_surface,
               source_kind, created_at) VALUES ($1, 0, $2, $3, $4, 0, 'x', 'ESTABLISHMENT', now())`, [id, u, unit.s, unit.id]);
    if (wording) {
      await tq(`INSERT INTO public.conversation_reference_resolutions (cu_id, reference_index, user_id, session_id, session_position,
                 same_sp_event_sequence, anchor_text, anchor_occurrence, span_start, span_end, state, resolved_handle_id)
               VALUES ($1, 0, $2, $3, $4, 1, $5, 1, 0, $6, 'RESOLVED', $7)`, [unit.id, u, unit.s, unit.sp, wording, [...wording].length, f.handle]);
    }
    if (firstName) {
      await tq("INSERT INTO public.conversation_thread_semantic_names (thread_id, user_id, name_text, prompt_version) VALUES ($1, $2, $3, 'probe-v1')", [id, u, firstName]);
    }
  });
  await tbind(u, f.id, id, unit, 'ESTABLISHMENT');
  await tresult(u, unit, 'ESTABLISH_NEW', f.id, id);
  return { id, focus: f.id };
}
/** verify-migration-0253.mjs's world: Session 1 (A at 1, attended at 2; B at 3, attended at 4; C at 5; 6 nothing), Session 2 (a strand bound to A at 1, attended at 2; 3 ambiguous). */
async function world() {
  const u = randomUUID();
  await rt.provisionHumans([u]);
  await owner();
  const s1 = await tsession(u);
  const x = await tunits(u, s1, 6);
  const A = await ttopic(u, x[0], { wording: 'أ', firstName: 'اسم أ' });
  await tresult(u, x[1], 'ATTEND_EXISTING', A.focus, A.id);
  const B = await ttopic(u, x[2], { wording: 'ب' });
  await tresult(u, x[3], 'ATTEND_EXISTING', B.focus, B.id);
  const C = await ttopic(u, x[4], { firstName: 'اسم ج' });
  await tresult(u, x[5], 'NO_THREAD_ACTION');
  const s2 = await tsession(u);
  const y = await tunits(u, s2, 3);
  const F2 = await tfocus(u, y[0]);
  await tbind(u, F2.id, A.id, y[0], 'SESSION_CONTINUITY');
  await tresult(u, y[0], 'ACTIVATE_EXISTING_IN_SESSION', F2.id, A.id);
  await tresult(u, y[1], 'ATTEND_EXISTING', F2.id, A.id);
  const F3 = await tfocus(u, y[2]);
  await tresult(u, y[2], 'IDENTITY_AMBIGUOUS', F3.id, null, [B.id, C.id]);
  return { u, s1, s2, a: x, b: y, A, B, C, F2: F2.id };
}
/** A ledger row through the ledger's own triggers (fence, validation, Session bounds), as an operator repair writes one. */
async function trevision(w, fields) {
  await owner();
  const id = randomUUID();
  const r = { kind: 'NAME', ...fields };
  const head = (await tone('SELECT cognition_private.revision_head_v1($1) h', [r.thread])).h;
  await tq(`INSERT INTO cognition_private.understanding_revisions (id, user_id, revision_kind, author, reason_code, thread_id, subject_cu_id, subject_focus_id,
             name_text, supersedes_revision_id, detached) VALUES ($1, $2, $3, 'OPERATOR', 'VERIFY_0272', $4, $5, $6, $7, $8, $9)`,
  [id, w.u, r.kind, r.thread, r.cu ?? null, r.focus ?? null, r.name ?? null, head, r.detached ?? false]);
  return id;
}
async function openReplay(u, s) {
  await rt.setGate();
  const [r] = await rt.call(u, 'public.open_my_replay_selection_v1(uuid,uuid,uuid,uuid,uuid)', [randomUUID(), s, null, null, null]);
  await owner();
  assert.equal(r.outcome, 'OPENED', 'the Replay opens');
  return r;
}
const digestEquality = async (u) => {
  await owner();
  const r = await tone('SELECT * FROM cognition_private.replay_digest_equality_v1($1)', [u]);
  return Object.fromEntries(Object.entries(r).map(([k, v]) => [k, Number(v)]));
};
const tunitTopic = async (cu, s = null, p = null) => (await tone('SELECT (SELECT x.thread_id FROM cognition_private.projected_unit_results_v1($1, $2) x WHERE x.cu_id = $3) AS t', [s, p, cu])).t;
/**
 * 0253 declares projection v2's displayed topic name to be the PRESENT name ("the newest alias, as before"); the name a
 * Replay shows at a position is replay_private.resolve_thread_name_at_v1, compared on its own below. The present name is
 * therefore taken out of v2 before the row-for-row comparison; everything else of v2 is compared.
 */
function withoutPresentNames(value) {
  if (Array.isArray(value)) return value.map(withoutPresentNames);
  if (value && typeof value === 'object') {
    if (value.source === 'QANDEEL_NAME' && typeof value.text === 'string') return { ...value, text: '<the present name>' };
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, withoutPresentNames(v)]));
  }
  return value;
}
/** The as-of state at every Replay position of both conversations, row for row: the projections Replay binds and the relations under them. */
async function asOf(w) {
  const out = {};
  for (const [s, head] of [[w.s1, w.a.length], [w.s2, w.b.length]]) {
    for (let p = 1; p <= head; p += 1) {
      out[`v1:${s}:${p}`] = JSON.parse(JSON.stringify(await rt.call(w.u, 'public.get_session_historical_projection_v1(uuid,integer)', [s, p])));
      out[`v2:${s}:${p}`] = withoutPresentNames(JSON.parse(JSON.stringify(await rt.call(w.u, 'public.get_session_historical_projection_v2(uuid,integer)', [s, p]))));
      await owner();
      out[`units:${s}:${p}`] = await trows(`SELECT cu_id, session_position, outcome, emerging_focus_id, thread_id FROM cognition_private.projected_unit_results_v1($1, $2)
          WHERE user_id = $3 ORDER BY session_id, session_position, cu_id`, [s, p, w.u]);
      out[`strands:${s}:${p}`] = await trows(`SELECT emerging_focus_id, thread_id, binding_kind FROM cognition_private.projected_focus_bindings_v1($1, $2)
          WHERE user_id = $3 ORDER BY emerging_focus_id, thread_id`, [s, p, w.u]);
      for (const t of [w.A.id, w.B.id, w.C.id]) {
        out[`name:${t}:${s}:${p}`] = await trows('SELECT * FROM replay_private.resolve_thread_name_at_v1($1, $2, $3, $4)', [w.u, t, s, p]);
      }
    }
  }
  await owner();
  return out;
}
const currentView = async (w) => {
  await owner();
  return {
    units: await trows('SELECT cu_id, thread_id FROM cognition_private.projected_unit_results_v1(NULL, NULL) WHERE user_id = $1 ORDER BY session_id, session_position', [w.u]),
    names: await trows('SELECT thread_id, name FROM andeel_reply_intent_private.topic_names_v1($1) ORDER BY 1', [w.u]),
  };
};
/** The revisions of the proof, recorded AFTER the Replays: a rename, a unit moved, a strand moved, two units detached. */
async function reviseWorld(w) {
  await trevision(w, { thread: w.A.id, name: 'اسم بعد العرض' });
  await trevision(w, { kind: 'REATTRIBUTION', thread: w.B.id, cu: w.a[1].id });
  await trevision(w, { kind: 'REATTRIBUTION', thread: w.C.id, focus: w.F2 });
  await trevision(w, { kind: 'REATTRIBUTION', thread: w.B.id, cu: w.a[3].id, detached: true });
  await trevision(w, { kind: 'REATTRIBUTION', thread: w.C.id, cu: w.b[1].id, detached: true });
}
async function replayIntegrity(report) {
  const scenario = async (name, body) => {
    await owner();
    await tq('BEGIN');
    try { await report.isolated(name, body); } finally { await tq('ROLLBACK').catch(() => undefined); }
  };
  await scenario('T1 Replays exist, then a rename, re-attributions and detachments: every Replay position is unchanged row for row; no digest mismatch; the current view changed', async () => {
    const w = await world();
    await openReplay(w.u, w.s1);
    await openReplay(w.u, w.s2);
    const bound = await digestEquality(w.u);
    assert.deepEqual([bound.replays, bound.projections, bound.point_mismatches, bound.projection_mismatches, bound.unavailable], [2, 2, 0, 0, 0]);
    assert.ok(bound.points >= w.a.length, 'the Replays bound real points (the proof is not vacuous)');
    const before = await asOf(w);
    const viewBefore = await currentView(w);
    await reviseWorld(w);
    // (a) the as-of projection at every Replay position: unchanged, row for row
    const after = await asOf(w);
    assert.deepEqual(Object.keys(after), Object.keys(before));
    for (const key of Object.keys(before)) assert.deepEqual(after[key], before[key], `${key}: unchanged by revisions recorded after it`);
    // (b) the digests Replay bound: zero mismatches, with the Replays present
    assert.deepEqual(await digestEquality(w.u), bound, 'every bound digest re-derives exactly after the revisions');
    // ... while the CURRENT understanding did change (the revisions are real and are read)
    const viewAfter = await currentView(w);
    assert.notDeepEqual(viewAfter, viewBefore);
    assert.deepEqual([await tunitTopic(w.a[1].id), await tunitTopic(w.a[3].id), await tunitTopic(w.b[0].id), await tunitTopic(w.b[1].id)], [w.B.id, null, w.C.id, null],
      'now: the moved unit, the detached unit, the moved strand, the unit detached from the strand\'s new topic');
    assert.equal(viewAfter.names.find((n) => n.thread_id === w.A.id).name, 'اسم بعد العرض');
    // The conversation goes on and a Replay is opened after the revisions: it binds the new state, and re-derives exactly;
    // the positions the earlier Replays bound still answer as they did.
    const more = await tunits(w.u, w.s2, 2);
    await openReplay(w.u, w.s2);
    const later = await digestEquality(w.u);
    assert.deepEqual([later.replays, later.projections, later.point_mismatches, later.projection_mismatches, later.unavailable], [3, 3, 0, 0, 0]);
    assert.ok(later.points > bound.points);
    assert.deepEqual([await tunitTopic(w.b[1].id, w.s2, more[1].sp), await tunitTopic(w.b[1].id, w.s2, w.b[2].sp)], [null, w.A.id], 'detached from the later position on, never earlier');
    const again = await asOf(w);
    // (the grown conversation's own projection documents now carry its new live head: its relations and names are compared)
    const grown = (key) => key.startsWith(`v1:${w.s2}:`) || key.startsWith(`v2:${w.s2}:`);
    for (const key of Object.keys(before).filter((k) => !grown(k))) assert.deepEqual(again[key], before[key], `${key}: still unchanged`);
  });

  await scenario('N4 NEGATIVE CONTROL: the as-of projection reading the CURRENT view is caught by the digest equality', async () => {
    const w = await world();
    await openReplay(w.u, w.s2);
    await reviseWorld(w);
    assert.equal((await digestEquality(w.u)).point_mismatches, 0, 'with the as-of view: equal');
    // RE-ANCHORED by R3 WP2 (0328, declared): V1's text lives in its core.
    const live = (await tone('SELECT pg_get_functiondef(coalesce(to_regprocedure($1), $2::regprocedure)) d', [CORE_0328['public.get_session_historical_projection_v1(uuid,integer)'], 'public.get_session_historical_projection_v1(uuid,integer)'])).d;
    const weakened = live.split('projected_focus_bindings_v1(p_session_id, p_tc)').join('projected_focus_bindings_v1(NULL, NULL)');
    assert.notEqual(weakened, live);
    await tq(weakened);
    assert.ok((await digestEquality(w.u)).point_mismatches > 0, 'weakened: hindsight in a bound point is detected');
  });

  await scenario('N5 NEGATIVE CONTROL: the unit relation ignoring the revision\'s instant shows the detachment at positions before it - caught row for row', async () => {
    const w = await world();
    await openReplay(w.u, w.s1);
    const before = await asOf(w);
    await reviseWorld(w);
    assert.deepEqual((await asOf(w))[`units:${w.s1}:${w.a[3].sp}`], before[`units:${w.s1}:${w.a[3].sp}`]);
    const live = (await tone(`SELECT pg_get_functiondef('${UNIT_RESULTS}'::regprocedure) d`)).d;
    const weakened = live.split('p_session_id, p_sp)').join('NULL, NULL)');
    assert.notEqual(weakened, live);
    await tq(weakened);
    const broken = await asOf(w);
    assert.notDeepEqual(broken[`units:${w.s1}:${w.a[3].sp}`], before[`units:${w.s1}:${w.a[3].sp}`], 'weakened: the detachment leaks into a position before it');
    assert.equal(broken[`units:${w.s1}:${w.a[3].sp}`].find((r) => r.cu_id === w.a[3].id).thread_id, null);
  });
  // ------------------------------------------------------------------ a later revision and an earlier committed batch
  const semantic = createSemanticWorld(rt);
  const CHECK = 'public.conversation_full_semantic_batch_state_v1(uuid,uuid,uuid,uuid)';
  const SHORT_CIRCUIT = `  IF cognition_private.full_semantic_batch_state_as_committed_v1(p_session_id, p_user_id, p_source_turn_id, p_batch_id) = 'COMPLETE' THEN
    RETURN 'COMPLETE';
  END IF;
`;
  /** The full-chain state of every committed batch of the conversation, by the public check and by the as-committed one. */
  const batchStates = async (u, s) => (await trows(`SELECT public.conversation_full_semantic_batch_state_v1(b.session_id, b.user_id, b.source_turn_id, b.id) AS state,
        cognition_private.full_semantic_batch_state_as_committed_v1(b.session_id, b.user_id, b.source_turn_id, b.id) AS committed
      FROM public.conversation_unit_commit_batches b WHERE b.session_id = $1 AND b.user_id = $2
      ORDER BY (SELECT min(x.session_position) FROM public.conversation_units x WHERE x.commit_batch_id = b.id)`, [s, u])).map((r) => [r.state, r.committed]);
  /** What the batches committed (their unit results, bindings and Live Focus transitions), as one digest. */
  const committedRows = async (s) => (await tone(`SELECT md5(coalesce((SELECT string_agg(r::text, '|' ORDER BY r.cu_id) FROM public.conversation_thread_semantic_unit_results r WHERE r.session_id = $1), '')
        || coalesce((SELECT string_agg(x::text, '|' ORDER BY x.binding_id) FROM public.conversation_thread_focus_bindings x WHERE x.session_id = $1), '')
        || coalesce((SELECT string_agg(t::text, '|' ORDER BY t.event_id) FROM public.conversation_live_focus_transitions t WHERE t.session_id = $1), '')) AS d`, [s])).d;
  /** The T-03D conversation committed through the frozen chain by a person who granted the consent (rolled back with the scenario). */
  async function committedConversation() {
    const u = randomUUID();
    await rt.provisionHumans([u]);
    await owner();
    await tq("SELECT * FROM cognition_private.install_consent_text_v1($1, 'نص موافقة اصطناعي للاختبار', 'synthetic test consent text')", [TEXT_VERSION]);
    await rt.asRole('service_role');
    assert.equal((await tone('SELECT outcome FROM public.server_grant_cognitive_consent_v1($1, gen_random_uuid(), $2)', [u, TEXT_VERSION])).outcome, 'GRANTED');
    await owner();
    const w = await semantic.sessionOne(u);
    await owner();
    return { u, ...w };
  }
  /** The three later revisions: a unit with its own recorded transition and an attending unit moved to the other topic; a unit moved to no topic. */
  async function reviseCommitted(w, { plainOnly = false } = {}) {
    await trevision(w, { kind: 'REATTRIBUTION', thread: w.threads.manager, cu: w.ids.u3 });
    if (plainOnly) return;
    await trevision(w, { kind: 'REATTRIBUTION', thread: w.threads.manager, cu: w.ids.a1 });
    await trevision(w, { kind: 'REATTRIBUTION', thread: w.threads.ahmed, cu: w.ids.a2, detached: true });
  }
  /** One more written exchange of the conversation through 0270's interpreted wrapper (no focus change: the Live Focus stays). */
  async function interpretedNext(w, liveRef) {
    const e = { u: w.u, s: w.session, userTurn: randomUUID(), assistantTurn: randomUUID(), content: 'fixture: a written message', reply: 'fixture: a reply' };
    await rt.asRole('authenticated', w.u);
    await trows('SELECT * FROM create_user_conversation_turn($1, $2, $3, $4)', [e.userTurn, e.s, e.content, null]);
    await rt.asRole('service_role');
    await trows('SELECT * FROM claim_conversation_turn($1, $2, $3, $4, $5)', [e.s, e.u, e.userTurn, ...ROUTE]);
    await trows('SELECT * FROM finalize_conversation_turn_v2($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)', [e.s, e.u, e.userTurn, e.assistantTurn, e.reply, 'ALLOW', randomUUID(), null, null, null]);
    await owner();
    const c = await tone(`SELECT (SELECT nullif(current_sp, 0) FROM public.session_semantic_clocks WHERE session_id = $1) AS sp,
        COALESCE((SELECT current_version FROM public.conversation_world_thread_identity_clocks WHERE user_id = $2), 0)::text AS v`, [e.s, e.u]);
    const half = (content) => {
      const p = payload(content, randomUUID());
      p.live[0] = { ...p.live[0], effective_kind: 'THREAD', effective_ref: liveRef };
      return [randomUUID(), JSON.stringify(p.units), JSON.stringify(p.bundles), JSON.stringify(p.threads), JSON.stringify(p.lifecycles), JSON.stringify(p.live)];
    };
    await rt.asRole('service_role');
    try {
      return await trows(chainSql('public.server_commit_interpreted_exchange_v1'), [null, e.s, e.u, e.userTurn, ...half(e.content), e.assistantTurn, ...half(e.reply),
        ...PROVENANCE, ...provenanceWith(IDENTITY), 'live-focus-reducer-v1', c.sp, c.v]);
    } finally { await owner(); }
  }
  /** The runtime context every next commit of the conversation is prepared from, as the server reads it: answered, or its refusal. */
  async function runtimeContext(w) {
    await tq('SAVEPOINT context');
    await rt.asRole('service_role');
    const out = await trows('SELECT * FROM public.get_conversation_full_semantic_runtime_context_v1($1, $2)', [w.session, w.u]).then(() => 'ANSWERED', (e) => [e.code, e.message]);
    await tq('ROLLBACK TO SAVEPOINT context');
    await owner();
    return out;
  }
  const headSp = async (s) => Number((await tone('SELECT current_sp FROM public.session_semantic_clocks WHERE session_id = $1', [s])).current_sp);

  await scenario('B1 a later re-attribution or detachment never makes an earlier committed batch incomplete: its state and rows unchanged; the next exchanges commit (frozen chain, interpreted wrapper)', async () => {
    const w = await committedConversation();
    const before = await batchStates(w.u, w.session);
    assert.ok(before.length === 2 && before.every(([state, committed]) => state === 'COMPLETE' && committed === 'COMPLETE'), `both committed batches are COMPLETE (${before})`);
    const rowsBefore = await committedRows(w.session);
    await reviseCommitted(w);
    assert.deepEqual([await tunitTopic(w.ids.u3), await tunitTopic(w.ids.a1), await tunitTopic(w.ids.a2)], [w.threads.manager, w.threads.manager, null],
      'the current understanding changed: two units read under the other topic, one under no topic');
    assert.deepEqual(await batchStates(w.u, w.session), before, 'the earlier batches are still COMPLETE: judged on what they committed');
    assert.equal(await committedRows(w.session), rowsBefore, 'nothing the batches committed was rewritten');
    assert.equal(await runtimeContext(w), 'ANSWERED', 'the runtime context of the conversation is still answered (the next turn is prepared)');
    // The frozen chain (the LEGACY person's writer) commits the next exchange of the same conversation.
    const head = await headSp(w.session);
    await semantic.quietExchange(w.u, w);
    await owner();
    assert.equal(await headSp(w.session), head + 2, 'the next exchange committed through the frozen chain');
    // The interpreted wrapper (the person now ACTIVE for the interpretation) commits the one after it.
    await tq('SELECT * FROM cognition_private.operator_set_activation_mode_v1($1, $2, $3, $4)', [w.u, 'INTERPRETATION', 'ACTIVE', 'VERIFY_0272']);
    await interpretedNext(w, w.threads.ahmed);
    assert.equal(await headSp(w.session), head + 4, 'the next exchange committed through the interpreted wrapper');
    const after = await batchStates(w.u, w.session);
    assert.ok(after.length > before.length && after.every(([state]) => state === 'COMPLETE'), `every batch of the conversation is COMPLETE (${after})`);
    assert.equal(await runtimeContext(w), 'ANSWERED', 'and the runtime context is answered for the turn after them');
    assert.deepEqual(after.slice(0, 2), before, 'the two earlier batches answer exactly as before the revisions');
  });
  await scenario('N6 NEGATIVE CONTROL: the check judging on the current projection only (0253) - ONE plain re-attribution makes the earlier batch PARTIAL and the runtime context of the next turn is refused', async () => {
    const w = await committedConversation();
    const def = (await tone('SELECT pg_get_functiondef($1::regprocedure) d', [CHECK])).d;
    assert.equal(def.split(SHORT_CIRCUIT).length - 1, 1, 'the control removes exactly the as-committed judgment');
    await tq(def.replace(SHORT_CIRCUIT, () => ''));
    assert.ok((await batchStates(w.u, w.session)).every(([state]) => state === 'COMPLETE'), 'without revisions the 0253 check still answers COMPLETE');
    await reviseCommitted(w, { plainOnly: true });
    const states = await batchStates(w.u, w.session);
    // RE-ANCHORED by ARC 2 Stage 6A (0303 section 6, declared): what a conversation was committed as is re-derived from what was
    // committed, so the control's cause is gone at its root - without the as-committed judgment too, the batches stay COMPLETE, the
    // context is answered, and a conversation whose subject was moved goes on.
    if ((await tone("SELECT to_regprocedure('cognition_private.moved_topic_v1(uuid,uuid,uuid)') IS NOT NULL AS x")).x) {
      assert.ok(states.every((pair) => pair.every((state) => state === 'COMPLETE')), `every batch stays COMPLETE (${states})`);
      const told = async () => (await tone('SELECT session_focus_thread_bindings b FROM public.get_conversation_full_semantic_runtime_context_v1($1, $2)', [w.session, w.u])).b;
      const before = await told();
      assert.ok(before.length > 0 && before.every((b) => !('current_thread_id' in b)), 'no subject moved: told exactly as before');
      const bound = before.find((b) => b.thread_id !== w.threads.manager);
      await trevision(w, { kind: 'REATTRIBUTION', thread: w.threads.manager, focus: bound.emerging_focus_id });
      const after = await told();
      assert.deepEqual(after.map(({ current_thread_id: _now, ...b }) => b), before, 'the bindings are the committed ones');
      assert.equal(after.find((b) => b.emerging_focus_id === bound.emerging_focus_id).current_thread_id, w.threads.manager, 'and the topic the subject belongs to now is told beside it');
      const live = (await tone('SELECT live_focus_ref r FROM public.conversation_session_live_focus_before_v1($1, NULL)', [w.session])).r;
      await tq('SELECT * FROM cognition_private.operator_set_activation_mode_v1($1, $2, $3, $4)', [w.u, 'INTERPRETATION', 'ACTIVE', 'VERIFY_0272']);
      await interpretedNext(w, live);
      assert.equal(await runtimeContext(w), 'ANSWERED', 'the conversation goes on after its subject was moved');
      assert.ok((await batchStates(w.u, w.session)).every(([state]) => state === 'COMPLETE'), 'and what follows is complete');
      return;
    }
    assert.ok(states.some(([state]) => state === 'PARTIAL'), `a plain re-attribution (possible since 0242) makes an earlier batch PARTIAL under the 0253 check (${states})`);
    assert.ok(states.every(([, committed]) => committed === 'COMPLETE'), 'while what the batches committed is complete');
    assert.deepEqual(await runtimeContext(w), ['55000', 'INCOMPLETE_PRIOR_SEMANTIC_HISTORY'],
      'and the runtime context of every later turn of the conversation is refused (B1 fails without the fix)');
  });
}

// ----------------------------------------------------------------------------------------------------- erasure, cleanup
const cognitionRows = (ids) => count(`SELECT (SELECT count(*) FROM cognition_private.consolidation_work WHERE user_id = ANY($1::uuid[]))
    + (SELECT count(*) FROM cognition_private.reconciliation_items WHERE user_id = ANY($1::uuid[]))
    + (SELECT count(*) FROM cognition_private.decision_records WHERE user_id = ANY($1::uuid[]))
    + (SELECT count(*) FROM cognition_private.activation_modes WHERE user_id = ANY($1::uuid[]))
    + (SELECT count(*) FROM cognition_private.understanding_revisions WHERE user_id = ANY($1::uuid[]))
    + (SELECT count(*) FROM cognition_private.evidence_items WHERE user_id = ANY($1::uuid[]))
    + (SELECT count(*) FROM cognition_private.evidence_statements WHERE user_id = ANY($1::uuid[]))
    + (SELECT count(*) FROM cognition_private.heard_word_maps WHERE user_id = ANY($1::uuid[]))
    + (SELECT count(*) FROM cognition_private.unit_hearing_confidences WHERE user_id = ANY($1::uuid[]))
    + (SELECT count(*) FROM cognition_private.consent_heads WHERE user_id = ANY($1::uuid[]))`, [ids]);
async function erase(label = 'E1') {
  for (const u of committedUsers.splice(0)) {
    if ((await count('SELECT count(*) FROM public.users WHERE id = $1', [u])) === 0) { await q('DELETE FROM auth.users WHERE id = $1', [u]).catch(() => undefined); continue; }
    const [del_] = await rows(`INSERT INTO personal_data_private.account_deletions (user_id, command_id, status, requested_at, final_at)
        VALUES ($1, gen_random_uuid(), 'SCHEDULED', clock_timestamp() - interval '8 days', clock_timestamp() - interval '1 day') RETURNING id`, [u]);
    const [{ outcome }] = await server('SELECT public.server_erase_account_v1($1) AS outcome', [del_.id]);
    assert.equal(outcome, 'ERASED', `${label}: the account is erased`);
    assert.equal(await cognitionRows([u]), 0, `${label}: every cognition row of the account is erased`);
    await replica(async () => {
      await q('DELETE FROM personal_data_private.account_deletions WHERE user_id = $1', [u]);
      await q('DELETE FROM auth.users WHERE id = $1', [u]);
    });
  }
}

/** VERIFY_DEBUG=1 prints a failing scenario's whole error (the report keeps one line). */
function verbose(report) {
  for (const k of ['section', 'isolated']) {
    const inner = report[k].bind(report);
    report[k] = (name, body) => inner(name, async () => {
      try { return await body(); } catch (e) { if (process.env.VERIFY_DEBUG) console.error(name, e); throw e; }
    });
  }
  return report;
}

runVerifier('0272', async (setStage) => {
  await a.connect(); await b.connect(); await rt.client.connect();
  await q("SET lock_timeout = '20s'"); await q("SET statement_timeout = '120s'");
  await b.query("SET lock_timeout = '20s'"); await tq("SET lock_timeout = '20s'"); await tq("SET statement_timeout = '120s'");
  const report = verbose(createScenarioReport('0272', {
    query: q,
    restore: async () => {
      await q('ROLLBACK').catch(() => undefined); await q('RESET ROLE').catch(() => undefined); await q("SET statement_timeout = '120s'").catch(() => undefined);
    },
  }));
  setStage('catalogue'); await catalogue(report);
  // The Replay scenarios first: their persons are 0253's fixture world (no consent text is installed yet).
  setStage('replay integrity');
  const replayReport = verbose(createScenarioReport('0272', { query: tq, restore: () => owner() }));
  await replayIntegrity(replayReport);
  setStage('provenance'); await provenance(report);
  setStage('hearing'); await hearing(report);
  setStage('detached'); await detached(report);
  setStage('grounded revision'); await groundedRevision(report);
  setStage('staleness'); await staleness(report);
  setStage('automatic hold'); await automaticHold(report); await closeLiveGate();
  setStage('memory capture'); await memoryCapture(report);
  setStage('legacy'); await legacy(report);
  setStage('erasure');
  await report.section('E1 the account erasure removes every row of the persons - detached revisions, statements, maps, work, items', async () => {
    const left = await count(`SELECT (SELECT count(*) FROM cognition_private.understanding_revisions WHERE detached AND user_id = ANY($1::uuid[]))
      + (SELECT count(*) FROM cognition_private.evidence_statements WHERE user_id = ANY($1::uuid[]))`, [committedUsers]);
    assert.ok(left >= 2 && committedUsers.length >= 2, 'the run left detached revisions and statements to erase');
    const ids = [...committedUsers];
    await erase();
    assert.equal(await cognitionRows(ids), 0);
    await removeText();
    await tq('BEGIN'); await owner();
    assert.equal(Number((await tone('SELECT count(*) n FROM replay_private.replay_launch_capability_states')).n), 0, 'the Replay scenarios committed nothing');
    await tq('ROLLBACK');
  });
  report.print();
  replayReport.print();
  report.assertAllPassed();
  replayReport.assertAllPassed();
}, async () => {
  try {
    await tq('ROLLBACK').catch(() => undefined);
    await q('ROLLBACK').catch(() => undefined); await closeLiveGate().catch(() => undefined);
    await q('SELECT cognition_private.operator_set_consolidation_policy_v1(12, 3, 120)').catch(() => undefined);
    await erase('cleanup'); await removeText();
  } finally {
    await a.end().catch(() => undefined); await b.end().catch(() => undefined); await rt.client.end().catch(() => undefined);
  }
});
