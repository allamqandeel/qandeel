// Real-PostgreSQL verifier for migration 0241 (INTEL-SEMANTIC-REVIEW-01, ARC 1 stage 1, WP1.6: the automatic HELD on
// repeated failure, the owed work) and the ROLLBACK DRILLS A1-R1 ... A1-R4 (contract §9.4, CB-7) on the stage-1
// foundation. Synthetic data only: no provider is called and no text of any real conversation exists in this file.
//
//   C0  catalogue: the policy table default-deny, postgres-owned, no role privilege, one row per responsibility at the
//       conservative default (3 failures / 1 hour); the two server functions definers, service_role's only; no application
//       role executes a cognition_private internal (the operator acts included); the trigger AFTER INSERT on the decision
//       records, enabled, for FAILED_OWED under SHADOW / ACTIVE only
//   C1  the present path reads no mode: every function that reads a person's activation mode is one of the new path's
//       (0235's mode functions, 0238's writer and SHADOW comparison, 0239's reader, 0240's episode reader, 0241, 0242's
//       revision writer, 0243's mode gate of unified retrieval, 0251's index claim); with 0252 (DEC-10) also the STOP of the
//       present writer under ACTIVE / HELD (read by 0236's fences) and the trigger that records owed evidence while HELD
//   H1  ACTIVE: the third failure within the window puts the responsibility in HELD - one event (AUTOMATIC_HOLD,
//       REPEATED_FAILURE), one content-free AUTOMATIC_HOLD record naming the three failure records; a later failure adds nothing
//   H2  SHADOW: the same; HELD stops the new path (the 0238 writer records the work as owed and writes nothing)
//   H3  LEGACY never auto-holds (no mode row, no event, no lock, no consent head created); HELD stays HELD; a failure of a
//       non-mode responsibility (LEGACY_SEMANTIC) never holds a mode
//   H4  what counts: only FAILED_OWED - REJECTED, DISCARDED_*, SKIPPED_NOT_PERMITTED, HELD_OWED, NO_CHANGE do not; only the
//       same person and responsibility; only within the window; failures through the generic recorder count (the trigger)
//   H5  the count restarts at every mode change: a re-activation is not re-held by the failures that held it; SHADOW
//       failures do not count under ACTIVE
//   H6  leaving HELD is the documented act only: no service_role function leaves HELD; the operator act does (OPERATOR)
//   H7  the numbers are configuration: the operator sets a responsibility's threshold and window (bounded); nothing else
//       changes the policy
//   H8  RACE: two concurrent failures of one person are serialised - exactly one hold, by the failure that reached the
//       threshold
//   H9  the trigger never waits: while a writer holds the person's lock SHARED, a failure is recorded at once and the hold
//       is left to the next failure
//   O1  the owed work: oldest first, one entry per item, settled by the item's later decision, per person and responsibility,
//       the read logged (OD-7)
//   A1-R1  ACTIVE -> HELD -> ACTIVE mid-conversation: no evidence lost, owed work processed oldest first, nothing duplicated
//   A1-R2  corrections made, then rollback (ACTIVE -> HELD -> LEGACY): the rollback writes nothing but the mode; the knowledge
//          formed after activation and the person's corrections stay in force; the legacy writer rebuilds nothing
//          [foundation scope: merge and retirement do not exist before WP1.1 / WP3.1]
//   A1-R3  an item deleted by the person after activation, then rollback: deleted in every surface in every mode; owed work
//          resting on it is discarded, never applied; a consent act persists through every mode change
//   A1-R4  ACTIVE -> LEGACY for one responsibility: the others keep their mode; the legacy writer of ANDEEL's names writes
//          on a topic the person renamed and the person's name stays current [foundation scope: no current projection
//          before WP1.1]
//   P5L the deleted fact never returns when a later conversation touches the same subject (§4.6 s.4, A1-P5)
//   N1  NEGATIVE CONTROL: without the trigger, repeated failures hold nothing
//   N2  NEGATIVE CONTROL: without the restart at the mode change, a re-activation is re-held at once by the old failures
//   N3  NEGATIVE CONTROL: the owed list without its settlement offers an applied item again (it would be duplicated)
//   N4  NEGATIVE CONTROL: without the window, failures of hours ago hold the responsibility
//   N5  NEGATIVE CONTROL (the drills' own checks): a rollback that also drops knowledge formed after activation, or writes
//       anything but the mode, is detected by the drill's digest and its write census
//   E1  the account erasure removes every row of the drill persons; the policy is back at its default; nothing remains
import './before-one-path.mjs'; // 0304 (declared): a person as they stood before the one path began with the agreement
import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import process from 'node:process';
import pg from 'pg';
import { createScenarioReport } from './verifier-scenarios.mjs';
import { runVerifier } from './public-runtime-verifier-support.mjs';
import { RESPONSIBILITIES_0259, setBasedBar0259Applied } from './isr-01-0259-anchor.mjs';
import { holder0329 } from './r3-0329-anchor.mjs'; // R3 WP4-B (0329, declared: one shared body for one message or many)

const URL_ = process.env.DATABASE_URL;
const a = new pg.Client({ connectionString: URL_ }); // the owner: fixtures, operator acts
const b = new pg.Client({ connectionString: URL_ }); // service_role: the person's commands, a concurrent failure
const c = new pg.Client({ connectionString: URL_ }); // the owner: a writer holding the person's lock SHARED
const q = (sql, v = []) => a.query(sql, v);
const rows = async (sql, v = []) => (await a.query(sql, v)).rows;
const one = async (sql, v = []) => (await rows(sql, v))[0];
const committedUsers = [];
const TEXT_VERSION = 'COGNITIVE_ANALYSIS_V9241';
let textInstalled = false;
const RESPONSIBILITIES = ['INTERPRETATION', 'RECONCILIATION', 'CONSOLIDATION', 'STEWARDSHIP', 'READING_FORMATION', 'PICTURE', 'INITIATIVE'];
const SERVER = ['public.server_record_cognitive_failure_v1(uuid,jsonb)', 'public.server_owed_cognitive_work_v1(uuid,text,integer)'];
const HOLD_FN = 'cognition_private.hold_on_repeated_failure_v1(uuid,text,boolean)';
const OWED_FN = SERVER[1];
// ISR-01 0252 (DEC-10) adds the two mode readers of the HELD semantics: the present writer's stop (read by 0236's fences)
// and the owed-evidence trigger. They are listed only once 0252 is installed (see owedEvidenceInstalled).
const MODE_READERS_0252 = ['cognition_private.legacy_writer_stopped_v1', 'cognition_private.record_held_evidence_owed_v1'];
// RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 Final Corrective Round (B-6, 2026-12-15; a declared re-anchor): 0258's
// stopped-writer read (the mode-aware precheck of every present writer, before any provider) reads the person's modes; it
// is listed only once 0258 is installed. The census is not loosened: every other mode reader is still named exactly.
const MODE_READERS_0258 = ['cognition_private.legacy_stopped_responsibilities_v1'];
const MODE_READERS = ['cognition_private.change_mode_v1', 'cognition_private.hold_on_repeated_failure_v1', 'cognition_private.knowledge_mode_active_v1',
  'cognition_private.shadow_legacy_identity_ownership_v1',
  'public.server_activation_mode_v1', 'public.server_claim_knowledge_index_work_v1', 'public.server_hold_cognitive_responsibility_v1', 'public.server_read_conversation_episodes_v1', 'public.server_read_unit_hearing_v1',
  'public.server_record_cognitive_failure_v1', 'public.server_record_evidence_item_v1', 'public.server_record_understanding_revision_v1'];

// ------------------------------------------------------------------------------------------------------------ helpers
async function server(sql, v = [], on = a) {
  await on.query('SET ROLE service_role');
  try { return (await on.query(sql, v)).rows; } finally { await on.query('RESET ROLE').catch(() => undefined); }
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
const count = async (sql, v = []) => Number((await one(`SELECT (${sql}) AS n`, v)).n);
const has = async (rel, id, col = 'id') => (await count(`SELECT count(*) FROM ${rel} WHERE ${col} = $1`, [id])) > 0;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function lockWaiter(on) {
  const pid = (await on.query('SELECT pg_backend_pid() p')).rows[0].p;
  return async () => {
    for (let i = 0; i < 100; i += 1) {
      await sleep(100);
      if ((await one("SELECT wait_event_type = 'Lock' w FROM pg_stat_activity WHERE pid = $1", [pid]))?.w === true) return true;
    }
    return false;
  };
}
async function refusedNow(work, message) {
  await q('BEGIN');
  await q('SAVEPOINT r');
  let error = null;
  try { await work(); } catch (e) { error = e; }
  await q('ROLLBACK');
  assert.ok(error, `refused: ${message}`);
  return error;
}

// ----------------------------------------------------------------------------------------------------------- fixtures
async function person() {
  const id = randomUUID();
  await q('INSERT INTO auth.users(id) VALUES ($1)', [id]);
  committedUsers.push(id); // a person made inside a rolled-back control is gone already; erase() skips it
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
async function granted() {
  await installText();
  const u = await person();
  assert.equal((await command('server_grant_cognitive_consent_v1', u, [TEXT_VERSION])).rows[0].outcome, 'GRANTED');
  return u;
}
async function newSession(u) {
  const id = randomUUID();
  await q("INSERT INTO public.conversation_sessions (id, user_id, status, channel) VALUES ($1, $2, 'ACTIVE', 'TEXT')", [id, u]);
  return id;
}
/** Committed units of the session (the owner's fixture write, as verify-migration-0238.mjs): one turn per entry, in order. */
async function units(u, s, roles) {
  let sp = Number((await one('SELECT coalesce((SELECT current_sp FROM public.session_semantic_clocks WHERE session_id = $1), 0) AS sp', [s])).sp);
  const out = [];
  for (const role of roles) {
    const text = 'synthetic words';
    const [turn, batch, unit] = [randomUUID(), randomUUID(), randomUUID()];
    sp += 1;
    await q("INSERT INTO public.conversation_turns (id, session_id, user_id, role, status, content) VALUES ($1, $2, $3, $4, 'COMPLETED', $5)", [turn, s, u, role, text]);
    await q(`INSERT INTO public.conversation_unit_commit_batches (id, user_id, session_id, source_turn_id, canonical_fingerprint, source_content_sha256,
               unit_count, evaluator_version, policy_version, segmentation_provider, segmentation_model, segmentation_prompt_version)
             VALUES ($1, $2, $3, $4, sha256($5::bytea), sha256(convert_to($6, 'UTF8')), 1, 'v1', 'v1', 'PROBE', 'probe', 'v1')`,
    [batch, u, s, turn, Buffer.from(`${s}:${turn}`), text]);
    await q(`INSERT INTO public.conversation_units (id, user_id, session_id, source_turn_id, commit_batch_id, source_role, speaker_state, source_modality,
               ordinal_within_turn, source_span_start, source_span_end, committed_text, source_content_sha256, session_position)
             VALUES ($1, $2, $3, $4, $5, $6, 'RESOLVED', 'TEXT', 0, 0, $7, $8, sha256(convert_to($8, 'UTF8')), $9)`,
    [unit, u, s, turn, batch, role, Array.from(text).length, text, sp]);
    out.push({ id: unit, sp, turn, s, role });
  }
  await q(`INSERT INTO public.session_semantic_clocks (session_id, user_id, current_sp) VALUES ($1, $2, $3)
           ON CONFLICT (session_id) DO UPDATE SET current_sp = excluded.current_sp`, [s, u, sp]);
  return out;
}
/** A topic established at `unit` with a Home and its emerging focus (verify-migration-0237.mjs's fixture). */
async function topic(u, s, unit) {
  const [id, focus, handle] = [randomUUID(), randomUUID(), randomUUID()];
  await replica(async () => {
    await q(`INSERT INTO public.conversation_emerging_focuses (id, user_id, session_id, grounding_handle_id, started_cu_id, started_sp, started_event_sequence)
             VALUES ($1, $2, $3, $4, $5, $6, 1)`, [focus, u, s, handle, unit.id, unit.sp]);
    await q(`INSERT INTO public.conversation_threads (id, user_id, grounding_emerging_focus_id, established_session_id, established_cu_id, established_sp,
               established_event_sequence, establishment_path) VALUES ($1, $2, $3, $4, $5, $6, 2, 'TE-01')`, [id, u, focus, s, unit.id, unit.sp]);
    await q(`INSERT INTO public.conversation_thread_homes (thread_id, home_anchor_id, user_id, address_scheme, placement_x, placement_y, placement_attempt,
               placement_base_x, placement_base_y, world_fingerprint, origin_fingerprint, placement_engine_version, established_session_id, established_cu_id,
               established_sp, established_event_sequence)
             VALUES ($1, gen_random_uuid(), $2, 'QANDEEL_OSDAP_V1', $6, 9, 0, $6, 9, decode(repeat('ab', 32), 'hex'), decode(repeat('cd', 32), 'hex'),
                     'canonical-home-placement-engine-v1', $3, $4, $5, 2)`, [id, u, s, unit.id, unit.sp, unit.sp]);
  });
  return { id, focus };
}
async function memory(u, { supersedes = null, status = 'ACTIVE' } = {}) {
  const id = randomUUID();
  await replica(() => q(`INSERT INTO public.memories (id, user_id, scope, type, content, source, confidence, importance, status, supersedes_memory_id)
           VALUES ($1, $2, 'USER', 'PERSONAL_FACT', 'synthetic fixture memory', 'USER_STATED', 0.9, 0.5, $3, $4)`, [id, u, status, supersedes]));
  return id;
}
async function remembered(u, s, turn, m) {
  await replica(() => q(`INSERT INTO public.memory_control_commands (id, user_id, session_id, source_turn_id, kind, outcome, result_memory_id)
           VALUES (gen_random_uuid(), $1, $2, $3, 'REMEMBER', 'REMEMBERED', $4)`, [u, s, turn, m]));
}
/** ANDEEL's understanding of a topic through the present writer (its name), at a unit of the session. */
const understand = async (u, thread, name, at) =>
  (await server('SELECT public.server_record_thread_semantic_knowledge_v1($1, $2, $3, $4::jsonb, $5, $6, $7) AS o',
    [u, thread, name, '[]', 'probe-understanding-v1', at.s, at.sp]))[0].o;
const rename = (u, thread, alias) => asPerson(u, 'SELECT * FROM public.set_conversation_thread_alias_v1($1, $2)', [thread, alias]);
const worldNames = async (u) => {
  const [w] = await asPerson(u, 'SELECT threads FROM public.get_user_current_personal_world_v1()');
  return Object.fromEntries((w?.threads ?? []).map((t) => [t.id, t.name?.source ?? null]));
};

// --------------------------------------------------------------------------------------------- erasure (verify-0237)
const suppress = async (u, kind, ids) => (await command('server_suppress_cognitive_subjects_v1', u, [kind, ids])).rows[0].outcome;
const runOf = async (u, kind, id) => (await one('SELECT id FROM cognition_private.erasure_runs WHERE user_id = $1 AND subject_kind = $2 AND subject_id = $3', [u, kind, id]))?.id;
async function toEnd(run) {
  for (let i = 1; i <= 60; i += 1) {
    const [r] = await server('SELECT * FROM public.server_erase_cognitive_run_v1($1, $2)', [run, 64]);
    if (r.outcome !== 'IN_PROGRESS') return r;
  }
  throw new Error('the erasure did not finish in 60 passes');
}
async function deleteAndErase(u, kind, id) {
  assert.equal(await suppress(u, kind, [id]), 'SUPPRESSED');
  const run = await runOf(u, kind, id);
  assert.ok(run, `the deletion of a ${kind} recorded its erasure in the command's transaction`);
  return toEnd(run);
}

// ------------------------------------------------------------------------------------------ modes, failures, owed work
const setMode = (u, responsibility, mode, reason = 'VERIFY_0241') =>
  q('SELECT * FROM cognition_private.operator_set_activation_mode_v1($1, $2, $3, $4)', [u, responsibility, mode, reason]);
const modeOf = async (u, responsibility = 'INTERPRETATION') => (await server('SELECT mode FROM public.server_activation_mode_v1($1, $2)', [u, responsibility]))[0].mode;
const events = async (u, responsibility = 'INTERPRETATION') => rows(`SELECT from_mode AS f, to_mode AS t, actor, reason FROM cognition_private.activation_mode_events
                                                                        WHERE user_id = $1 AND responsibility = $2 ORDER BY mode_version`, [u, responsibility]);
const holdRecords = async (u, responsibility = 'INTERPRETATION') => rows(`SELECT mode, outcome, reason_code AS reason, subject_ids, prompt_version, model, session_id
    FROM cognition_private.decision_records WHERE user_id = $1 AND responsibility = $2 AND decision_kind = 'AUTOMATIC_HOLD' ORDER BY recorded_at`, [u, responsibility]);
const failure = (responsibility, mode, item = randomUUID(), extra = {}) => ({ responsibility, mode, decisionKind: 'EVIDENCE_ITEM', reasonCode: 'PROVIDER_TIMEOUT',
  subjectIds: [item], ...extra });
/** The API's recorder (0241): the failure and the rule in one transaction. */
async function fail(u, responsibility = 'INTERPRETATION', mode = 'ACTIVE', item = randomUUID(), on = a) {
  const [r] = await server('SELECT decision_id, mode, held FROM public.server_record_cognitive_failure_v1($1, $2::jsonb)', [u, JSON.stringify(failure(responsibility, mode, item))], on);
  return r;
}
/** The generic decision recorder (0235): any outcome; the trigger evaluates FAILED_OWED. */
const generic = async (u, record) => (await server('SELECT public.server_record_cognitive_decision_v1($1, $2::jsonb) AS id', [u, JSON.stringify(record)]))[0].id;
const owed = async (u, responsibility = 'INTERPRETATION') =>
  server(`SELECT decision_id, decision_kind, outcome, subject_ids FROM ${OWED_FN.replace('(uuid,text,integer)', '')}($1, $2, 100)`, [u, responsibility]);
const owedItems = async (u, responsibility) => (await owed(u, responsibility)).map((r) => r.subject_ids[0]);
/** ISR-01 0252 (DEC-10): whether a person's turn committed during HELD is recorded as owed work (and the legacy writer stops). */
const owedEvidenceInstalled = async () => (await one("SELECT to_regprocedure('cognition_private.record_held_evidence_owed_v1()') IS NOT NULL AS x")).x;
const heldCompleteInstalled = async () => (await one("SELECT to_regprocedure('cognition_private.legacy_stopped_responsibilities_v1(uuid)') IS NOT NULL AS x")).x;
/**
 * RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 2 / Stage 4 (migrations 0288 and 0289; the Product Owner's integration
 * authorization of 2026-12-23, record section 5B.14; a declared re-anchor). Stage 4 adds the ACTIVE tests of its own two
 * responsibilities: READING_FORMATION (0288, Personal Knowledge Formation) and PICTURE (0289, the organization). Each is
 * admitted to C1 BY NAME and only while its body is exactly the ACTIVE-only test below: it answers true for a person whose
 * row for that one responsibility is ACTIVE and false for everybody else (no row = LEGACY, SHADOW, HELD), so the present
 * path still reads no mode. A body that reads anything else, or any further reader, still fails C1.
 */
const STAGE4_ACTIVE_TESTS = Object.freeze({ 'cognition_private.formation_active_v1': 'READING_FORMATION', 'cognition_private.organization_active_v1': 'PICTURE' });
async function stage4ActiveTests() {
  const present = [];
  for (const [name, responsibility] of Object.entries(STAGE4_ACTIVE_TESTS)) {
    const found = await rows('SELECT p.prosrc AS src FROM pg_proc p WHERE p.oid = to_regprocedure($1)', [`${name}(uuid)`]);
    if (found.length === 0) continue;
    assert.equal(found[0].src.replace(/\s+/gu, ' ').trim(),
      `SELECT EXISTS (SELECT 1 FROM cognition_private.activation_modes m WHERE m.user_id = p_user_id AND m.responsibility = '${responsibility}' AND m.mode = 'ACTIVE')`,
      `${name} is exactly the ACTIVE test of ${responsibility}: false for a LEGACY, SHADOW or HELD person`);
    present.push(name);
  }
  return present;
}

// ---------------------------------------------------------------------------------------------- evidence items (0238)
const ref = (unit, owner = 'STATED') => ({ cuId: unit.id, owner });
const item = (references, extra = {}) => ({ itemId: randomUUID(), responsibility: 'INTERPRETATION', itemClass: 'KNOWLEDGE', itemKind: 'TOPIC_FACT',
  promptVersion: 'verify-0241-v1', references, ...extra });
async function record(u, it) {
  const [r] = await server('SELECT outcome, reason_code, item_id FROM public.server_record_evidence_item_v1($1, $2::jsonb)', [u, JSON.stringify(it)]);
  return r;
}
const itemsOf = async (u) => (await rows('SELECT id FROM cognition_private.evidence_items WHERE user_id = $1 ORDER BY id', [u])).map((r) => r.id);
const refCount = async (u) => count('SELECT count(*) FROM cognition_private.evidence_references WHERE user_id = $1', [u]);

// --------------------------------------------------------------------------------------------------- the drills' checks
/** Everything the person's knowledge consists of on the foundation, as one digest (ids, codes, states; no content). */
async function knowledgeDigest(u) {
  const parts = await Promise.all([
    rows('SELECT id, item_kind, subject_id FROM cognition_private.evidence_items WHERE user_id = $1 ORDER BY id', [u]),
    rows('SELECT item_id, reference_ordinal, cu_id, owner FROM cognition_private.evidence_references WHERE user_id = $1 ORDER BY item_id, reference_ordinal', [u]),
    rows('SELECT id FROM public.conversation_threads WHERE user_id = $1 ORDER BY id', [u]),
    rows('SELECT thread_id, alias FROM public.conversation_thread_aliases WHERE user_id = $1 ORDER BY id', [u]),
    rows('SELECT id, status, supersedes_memory_id FROM public.memories WHERE user_id = $1 ORDER BY id', [u]),
    rows('SELECT id FROM public.conversation_units WHERE user_id = $1 ORDER BY id', [u]),
    rows('SELECT subject_kind, subject_id FROM cognition_private.suppression_marks WHERE user_id = $1 ORDER BY subject_kind, subject_id', [u]),
    rows('SELECT consent_state, consent_version, epoch FROM cognition_private.consent_heads WHERE user_id = $1', [u]),
  ]);
  return createHash('sha256').update(JSON.stringify(parts)).digest('hex');
}
/** The tables a mode change (run inside `work`) wrote, from the transaction's own statistics; committed or rolled back. */
async function writeCensus(work, { commit = true } = {}) {
  // The session's pending (not yet flushed) counters may still hold earlier transactions' writes: the census is the
  // difference across `work`, read inside the one transaction (the xact counters are read live, not snapshotted).
  const census = async () => new Map((await rows(`SELECT schemaname || '.' || relname AS t, n_tup_ins + n_tup_upd + n_tup_del AS n
                                                   FROM pg_stat_xact_user_tables`)).map((r) => [r.t, Number(r.n)]));
  await q('BEGIN');
  try {
    const before = await census();
    await work();
    const after = await census();
    const touched = [...after].filter(([t, n]) => n > (before.get(t) ?? 0)).map(([t]) => t).sort();
    await q(commit ? 'COMMIT' : 'ROLLBACK');
    return touched;
  } catch (e) { await q('ROLLBACK'); throw e; }
}
const MODE_ONLY = ['cognition_private.activation_mode_events', 'cognition_private.activation_modes'];
const writesOnlyTheMode = (touched) => touched.every((t) => MODE_ONLY.includes(t));

// ------------------------------------------------------------------------------------------------------------ catalogue
async function catalogue(report) {
  await report.section('C0 catalogue: the policy default-deny at its conservative default; the server functions service_role\'s; the trigger', async () => {
    const t = await one(`SELECT c.relrowsecurity rls, pg_get_userbyid(c.relowner) owner FROM pg_class c WHERE c.oid = 'cognition_private.activation_hold_policy'::regclass`);
    assert.deepEqual(t, { rls: true, owner: 'postgres' });
    for (const role of ['anon', 'authenticated', 'service_role']) {
      const [{ p }] = await rows("SELECT has_table_privilege($1, 'cognition_private.activation_hold_policy', 'SELECT,INSERT,UPDATE,DELETE') p", [role]);
      assert.equal(p, false, `${role} on the policy`);
    }
    // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 Final Corrective Round (DEC-16, 2026-12-15; a declared re-anchor): once
    // 0259 is applied RETRIEVAL is its own responsibility with its own policy row at the same conservative default.
    const declared = (await setBasedBar0259Applied(rows)) ? RESPONSIBILITIES_0259 : RESPONSIBILITIES;
    assert.deepEqual(await rows('SELECT responsibility, failure_threshold, window_seconds, reason FROM cognition_private.activation_hold_policy ORDER BY responsibility'),
      [...declared].sort().map((r) => ({ responsibility: r, failure_threshold: 3, window_seconds: 3600, reason: 'CONSERVATIVE_DEFAULT' })),
      'one row per responsibility at the conservative default: three failures within one hour');
    for (const f of SERVER) {
      const r = await one(`SELECT p.prosecdef d, pg_get_userbyid(p.proowner) o, has_function_privilege('service_role', p.oid, 'EXECUTE') s,
        has_function_privilege('authenticated', p.oid, 'EXECUTE') au, has_function_privilege('anon', p.oid, 'EXECUTE') an,
        array_to_string(p.proconfig, ',') cfg FROM pg_proc p WHERE p.oid = $1::regprocedure`, [f]);
      assert.deepEqual(r, { d: true, o: 'postgres', s: true, au: false, an: false, cfg: 'search_path=""' }, f);
    }
    assert.deepEqual(await rows(`SELECT p.oid::regprocedure::text f FROM pg_proc p WHERE p.pronamespace = 'cognition_private'::regnamespace
      AND (has_function_privilege('service_role', p.oid, 'EXECUTE') OR has_function_privilege('authenticated', p.oid, 'EXECUTE')
           OR has_function_privilege('anon', p.oid, 'EXECUTE'))`), [], 'no application role executes a cognition_private internal (the operator acts included)');
    const trig = await rows(`SELECT t.tgname, t.tgenabled, t.tgtype, pg_get_triggerdef(t.oid) def FROM pg_trigger t
      WHERE t.tgrelid = 'cognition_private.decision_records'::regclass AND NOT t.tgisinternal
        AND t.tgfoid = 'cognition_private.decision_hold_on_failure_v1()'::regprocedure`);
    assert.equal(trig.length, 1, 'one hold trigger');
    assert.equal(trig[0].tgenabled, 'O');
    assert.match(trig[0].def, /AFTER INSERT ON cognition_private\.decision_records FOR EACH ROW WHEN/u);
    assert.match(trig[0].def, /'FAILED_OWED'/u);
    assert.match(trig[0].def, /'SHADOW'.*'ACTIVE'/u);
    assert.doesNotMatch(trig[0].def, /'LEGACY'/u, 'LEGACY is never named: a LEGACY decision never reaches the rule');
  });
  await report.section('C1 the present path reads no mode: every function reading a person\'s mode is the new path\'s', async () => {
    const readers = (await rows(`SELECT DISTINCT n.nspname || '.' || p.proname AS f FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
                                  WHERE p.prosrc ~ 'activation_modes|server_activation_mode_v1' ORDER BY 1`)).map((r) => r.f);
    assert.deepEqual(readers, [...MODE_READERS, ...(await owedEvidenceInstalled() ? MODE_READERS_0252 : []), ...(await heldCompleteInstalled() ? MODE_READERS_0258 : []),
      // RE-ANCHORED by ISR-01 G2 (0262; a declared re-anchor): the reviewed operator repair writes through the person's revision
      // path and reads the mode exactly as that writer does.
      ...((await rows("SELECT to_regprocedure('public.server_apply_reviewed_operator_repair_v1(uuid,jsonb,jsonb)') IS NOT NULL AS ok"))[0].ok
        ? ['public.server_apply_reviewed_operator_repair_v1'] : []),
      // RE-ANCHORED by ISR-01 ARC 1 Stage 2 (0270, the interpretation writer; a declared re-anchor): the new path's own three -
      // the ACTIVE test of the writer's admission and of its wrappers, the statement fence (its item's responsibility must
      // be ACTIVE), and the topics the interpretation reads (SHADOW / ACTIVE only). The present path still reads no mode.
      ...((await rows("SELECT to_regprocedure('cognition_private.interpretation_writer_v1()') IS NOT NULL AS ok"))[0].ok
        ? ['cognition_private.evidence_statement_fence_v1', 'cognition_private.interpretation_active_v1', (await holder0329(rows, 'public.server_read_interpretation_topics_v1(uuid,uuid)')).split('(')[0]] : []),
      // RE-ANCHORED by ISR-01 ARC 1 Stage 2 (0271, consolidation and reconciliation; a declared re-anchor): the new path's own
      // seven - the consolidation work's enqueue / backstop / claim / settle (CONSOLIDATION, or RECONCILIATION for its rows),
      // the reconciliation's detection in the settlement and its decision (RECONCILIATION), and the live hints supplied to
      // the interpretation (INTERPRETATION SHADOW / ACTIVE only). Each does nothing for a LEGACY person; the present path
      // still reads no mode.
      ...((await rows("SELECT to_regclass('cognition_private.reconciliation_items') IS NOT NULL AS ok"))[0].ok
        ? ['cognition_private.reconcile_settled_subject_v1', 'public.server_claim_consolidation_work_v1', 'public.server_consolidation_backstop_v1',
          'public.server_decide_reconciliation_v1', 'public.server_enqueue_consolidation_v1', 'public.server_read_call_attention_hints_v1',
          'public.server_settle_consolidation_work_v1'] : []),
      // RE-ANCHORED by ISR-01 ARC 1 Stage 2 corrective completion (0272; a declared re-anchor): the new path's own three - the
      // guard of the interpretation's prompt identity (it reads the INTERPRETATION mode ONLY for a row that names that
      // identity, which no present writer does: a present write never reaches the read), the grounded revision (the mode
      // of its refusal's record, as 0242's writer) and the hearing preview supplied to the interpretation (SHADOW / ACTIVE
      // only, as 0239's reader). Each does nothing for a LEGACY person; the present path still reads no mode.
      ...((await rows("SELECT to_regprocedure('cognition_private.record_grounded_revision_v1(uuid,jsonb,text,jsonb)') IS NOT NULL AS ok"))[0].ok
        ? ['cognition_private.guard_interpretation_identity_v1', 'cognition_private.record_grounded_revision_v1', 'public.server_preview_unit_hearing_v1'] : []),
      // RE-ANCHORED by ISR-01 ARC 1 Stage 2 targeted semantic correction (0274 / 0275, 2026-12-18; a declared re-anchor): the new
      // path's own two - the interpretation writer's read of a unit's current topic (answers nothing unless INTERPRETATION is
      // ACTIVE) and the reconsideration of a reconciliation item (acts only when RECONCILIATION is ACTIVE). The present path
      // still reads no mode.
      ...((await rows("SELECT to_regprocedure('public.server_read_unit_attribution_v1(uuid,uuid[])') IS NOT NULL AS ok"))[0].ok ? ['public.server_read_unit_attribution_v1'] : []),
      // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 Stage 2 semantic completion (0277, 2026-12-18; declared): the read of what a
      // person told before that is not a topic answers an ACTIVE interpretation only.
      ...((await rows("SELECT to_regprocedure('public.server_read_interpretation_earlier_v1(uuid,uuid,uuid[])') IS NOT NULL AS ok"))[0].ok ? ['public.server_read_interpretation_earlier_v1'] : []),
      // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 Stage 2 focused completion (0278, 2026-12-18; declared): the establishment at
      // the consolidation instant answers NOT_ACTIVE to a LEGACY person before anything, and the ended-conversations read answers
      // SHADOW / ACTIVE persons only. Both are the new path's.
      ...((await rows("SELECT to_regprocedure('public.server_establish_consolidated_topic_v1(uuid,jsonb,text,jsonb)') IS NOT NULL AS ok"))[0].ok
        ? ['public.server_consolidation_ended_conversations_v1', 'public.server_establish_consolidated_topic_v1'] : []),
      ...((await rows("SELECT to_regprocedure('cognition_private.reconsider_reconciliation_v1(uuid,uuid,uuid[],boolean)') IS NOT NULL AS ok"))[0].ok
        ? ['cognition_private.reconsider_reconciliation_v1'] : []),
      // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 Stage 3 (0281 / 0282 / 0283 / 0284, 2026-12-20; a declared re-anchor,
      // lane G; previous pin: the list ended at 0278 / 0275). STEWARDSHIP's own path - every one reads STEWARDSHIP's mode and
      // does nothing for a LEGACY person (NOT_ACTIVE, NULL or no row), so the present path still reads no mode:
      //   0281  the act writer (LEGACY: NOT_ACTIVE before anything; HELD: owed), the world read and the ended-episodes scan
      //         (SHADOW / ACTIVE only);
      //   0282  cognition_private.stewardship_mode_v1, the one accessor its person-correction surfaces call (each answers
      //         NOT_ACTIVE / nothing under LEGACY);
      //   0283  cognition_private.stewardship_statement_fence_v1, the STEWARDSHIP twin of 0270's statement fence (listed above
      //         with 0270): its item's responsibility must be ACTIVE;
      //   0284  the topic vector read and writer (SHADOW / ACTIVE only).
      ...((await rows("SELECT to_regprocedure('public.server_record_understanding_act_v1(uuid,jsonb)') IS NOT NULL AS ok"))[0].ok
        ? ['public.server_read_stewardship_world_v1', 'public.server_record_understanding_act_v1', 'public.server_stewardship_episodes_v1'] : []),
      ...((await rows("SELECT to_regprocedure('cognition_private.stewardship_mode_v1(uuid)') IS NOT NULL AS ok"))[0].ok
        ? ['cognition_private.stewardship_mode_v1'] : []),
      ...((await rows("SELECT to_regprocedure('cognition_private.stewardship_statement_fence_v1()') IS NOT NULL AS ok"))[0].ok
        ? ['cognition_private.stewardship_statement_fence_v1'] : []),
      // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 Stage 3 (0286, lane F3, the consideration memory; 2026-12-21; a declared
      // re-anchor, PO "Final PO Authorization"): the consideration read and writer read
      // STEWARDSHIP's mode and answer NOT_ACTIVE / nothing for a LEGACY or HELD person, so the present path still reads no mode.
      ...((await rows("SELECT to_regprocedure('public.server_record_stewardship_consideration_v1(uuid,bigint,uuid,text,uuid[],uuid[],uuid[],text)') IS NOT NULL AS ok"))[0].ok
        ? ['public.server_read_stewardship_considerations_v1', 'public.server_record_stewardship_consideration_v1'] : []),
      ...((await rows("SELECT to_regprocedure('public.server_read_stewardship_topic_vectors_v1(uuid,uuid[],text,integer)') IS NOT NULL AS ok"))[0].ok
        ? ['public.server_read_stewardship_topic_vectors_v1', 'public.server_record_stewardship_topic_vector_v1'] : []),
      // RE-ANCHORED by ISR-01 ARC 2 / Stage 4 (0288 / 0289; see STAGE4_ACTIVE_TESTS; declared): the two ACTIVE-only tests.
      ...(await stage4ActiveTests()),
      // RE-ANCHORED by ISR-01 ARC 2 / Stage 5 (0297; declared): the switch of the unified path refuses a person whose responsibilities are not ACTIVE.
      ...((await rows("SELECT to_regprocedure('public.server_set_unified_v1(uuid,boolean)') IS NOT NULL AS ok"))[0].ok ? ['public.server_set_unified_v1'] : []),
      // RE-ANCHORED by ISR-01 ARC 2 / Stage 6A (0304; declared): agreeing switches the responsibilities on, and the disagreements of a call are claimed together.
      ...((await rows("SELECT to_regprocedure('cognition_private.start_learning_v1(uuid)') IS NOT NULL AS ok"))[0].ok
        ? ['cognition_private.start_learning_v1', 'public.server_claim_call_reconciliations_v1'] : [])].sort(),
      'a mode change can change only what these functions do');
  });
}

// --------------------------------------------------------------------------------------------------- the automatic HELD
async function automaticHold(report) {
  await report.section('H1 ACTIVE: the third failure within the window holds; one event, one content-free hold record; nothing more after', async () => {
    const u = await person();
    await setMode(u, 'INTERPRETATION', 'ACTIVE');
    const f1 = await fail(u);
    const f2 = await fail(u);
    assert.deepEqual([f1.held, f1.mode, f2.held, f2.mode], [false, 'ACTIVE', false, 'ACTIVE'], 'two failures do not hold');
    const f3 = await fail(u);
    assert.deepEqual([f3.held, f3.mode], [true, 'HELD'], 'the third failure holds');
    assert.equal(await modeOf(u), 'HELD');
    assert.deepEqual(await events(u), [{ f: 'LEGACY', t: 'ACTIVE', actor: 'OPERATOR', reason: 'VERIFY_0241' },
      { f: 'ACTIVE', t: 'HELD', actor: 'AUTOMATIC_HOLD', reason: 'REPEATED_FAILURE' }]);
    assert.deepEqual(await holdRecords(u), [{ mode: 'ACTIVE', outcome: 'APPLIED', reason: 'REPEATED_FAILURE', subject_ids: [f1.decision_id, f2.decision_id, f3.decision_id],
      prompt_version: null, model: null, session_id: null }], 'one content-free record naming the three failure records');
    const f4 = await fail(u, 'INTERPRETATION', 'ACTIVE');
    assert.deepEqual([f4.held, f4.mode], [false, 'HELD'], 'a late failure of work begun under ACTIVE adds nothing');
    assert.equal((await events(u)).length, 2);
    assert.equal((await holdRecords(u)).length, 1);
    assert.equal(await modeOf(u, 'CONSOLIDATION'), 'LEGACY', 'only the failing responsibility is held');
  });

  await report.section('H2 SHADOW: three failures hold; HELD stops the new path (the 0238 writer records the work as owed, writes nothing)', async () => {
    const u = await person();
    const s = await newSession(u);
    const [said] = await units(u, s, ['USER']);
    await setMode(u, 'INTERPRETATION', 'SHADOW');
    assert.equal((await record(u, item([ref(said)]))).outcome, 'SHADOW_ONLY', 'control: the shadow writer runs');
    for (let i = 0; i < 3; i += 1) await fail(u, 'INTERPRETATION', 'SHADOW');
    assert.equal(await modeOf(u), 'HELD');
    assert.deepEqual((await events(u)).at(-1), { f: 'SHADOW', t: 'HELD', actor: 'AUTOMATIC_HOLD', reason: 'REPEATED_FAILURE' });
    assert.equal((await holdRecords(u))[0].mode, 'SHADOW');
    const it = item([ref(said)]);
    assert.deepEqual(Object.values(await record(u, it)), ['HELD_OWED', null, null], 'HELD: the work is recorded as owed');
    assert.deepEqual([await itemsOf(u), await refCount(u)], [[], 0], 'and nothing of it is written');
    assert.equal(await has('public.conversation_units', said.id), true, 'the evidence stays');
  });

  await report.section('H3 LEGACY never auto-holds (no row, no event, no lock); HELD stays HELD; a non-mode responsibility holds nothing', async () => {
    const u = await person();
    for (let i = 0; i < 5; i += 1) {
      assert.deepEqual(Object.values(await fail(u, 'INTERPRETATION', 'LEGACY')).slice(1), ['LEGACY', false]);
      assert.deepEqual(Object.values(await fail(u, 'INTERPRETATION', 'ACTIVE')).slice(1), ['LEGACY', false], 'a stale ACTIVE failure under LEGACY');
    }
    assert.equal(await count('SELECT count(*) FROM cognition_private.activation_modes WHERE user_id = $1', [u]), 0, 'no mode row: still LEGACY');
    assert.equal(await count('SELECT count(*) FROM cognition_private.activation_mode_events WHERE user_id = $1', [u]), 0, 'no event');
    assert.equal(await count('SELECT count(*) FROM cognition_private.consent_heads WHERE user_id = $1', [u]), 0,
      'no lock was taken: the person\'s lock creates a head, and none exists');
    assert.equal((await holdRecords(u)).length, 0);
    const held = await person();
    await setMode(held, 'INTERPRETATION', 'HELD');
    for (let i = 0; i < 4; i += 1) assert.equal((await fail(held, 'INTERPRETATION', 'ACTIVE')).held, false);
    assert.equal((await events(held)).length, 1, 'HELD stays HELD: no event');
    const active = await person();
    await setMode(active, 'INTERPRETATION', 'ACTIVE');
    for (let i = 0; i < 4; i += 1) {
      await generic(active, { responsibility: 'LEGACY_SEMANTIC', mode: 'ACTIVE', decisionKind: 'EVIDENCE_ITEM', outcome: 'FAILED_OWED', subjectIds: [randomUUID()] });
    }
    assert.equal(await modeOf(active), 'ACTIVE', 'the present path\'s failures never hold a responsibility');
  });

  await report.section('H4 only FAILED_OWED of the same person and responsibility within the window counts; the generic recorder counts', async () => {
    const u = await person();
    await setMode(u, 'INTERPRETATION', 'ACTIVE');
    await setMode(u, 'CONSOLIDATION', 'ACTIVE');
    await fail(u);
    await fail(u);
    for (const [outcome, reasonCode] of [['REJECTED', 'EVIDENCE_ITEM_WITHOUT_REFERENCE'], ['DISCARDED_CONSENT_CHANGED', undefined], ['DISCARDED_SUPPRESSED', undefined],
      ['SKIPPED_NOT_PERMITTED', undefined], ['HELD_OWED', undefined], ['NO_CHANGE', undefined]]) {
      await generic(u, { responsibility: 'INTERPRETATION', mode: 'ACTIVE', decisionKind: 'EVIDENCE_ITEM', outcome, ...(reasonCode ? { reasonCode } : {}), subjectIds: [randomUUID()] });
    }
    await fail(u, 'CONSOLIDATION');
    await fail(u, 'CONSOLIDATION');
    const other = await person();
    await setMode(other, 'INTERPRETATION', 'ACTIVE');
    await fail(other);
    assert.deepEqual([await modeOf(u), await modeOf(u, 'CONSOLIDATION'), await modeOf(other)], ['ACTIVE', 'ACTIVE', 'ACTIVE'],
      'two failures each, and verdicts, consent outcomes and owed work, hold nothing');
    // The window: a person whose mode changed three hours ago, with two failures of two hours ago (test-only time travel).
    const old = await person();
    await setMode(old, 'INTERPRETATION', 'ACTIVE');
    await replica(async () => {
      await q("UPDATE cognition_private.activation_modes SET changed_at = clock_timestamp() - interval '3 hours' WHERE user_id = $1", [old]);
      for (let i = 0; i < 2; i += 1) {
        await q(`INSERT INTO cognition_private.decision_records (user_id, responsibility, mode, decision_kind, outcome, subject_ids, recorded_at)
                 VALUES ($1, 'INTERPRETATION', 'ACTIVE', 'EVIDENCE_ITEM', 'FAILED_OWED', ARRAY[gen_random_uuid()], clock_timestamp() - interval '2 hours')`, [old]);
      }
    });
    assert.equal((await fail(old)).held, false, 'failures older than the window do not count');
    // The generic recorder: the trigger applies the rule (the third in-window failure).
    await generic(u, { responsibility: 'INTERPRETATION', mode: 'ACTIVE', decisionKind: 'EVIDENCE_ITEM', outcome: 'FAILED_OWED', subjectIds: [randomUUID()] });
    assert.equal(await modeOf(u), 'HELD', 'a failure recorded through the generic recorder counts');
    assert.equal(await modeOf(u, 'CONSOLIDATION'), 'ACTIVE');
  });

  await report.section('H5 the count restarts at every mode change: a re-activation is not re-held by old failures; SHADOW failures do not count under ACTIVE', async () => {
    const u = await person();
    await setMode(u, 'INTERPRETATION', 'ACTIVE');
    for (let i = 0; i < 3; i += 1) await fail(u);
    assert.equal(await modeOf(u), 'HELD');
    await setMode(u, 'INTERPRETATION', 'ACTIVE', 'OPERATOR_REACTIVATION');
    assert.equal((await fail(u)).held, false, 'the first failure after the re-activation does not re-hold');
    assert.equal((await fail(u)).held, false);
    assert.equal((await fail(u)).held, true, 'three new failures do');
    const v = await person();
    await setMode(v, 'INTERPRETATION', 'SHADOW');
    await fail(v, 'INTERPRETATION', 'SHADOW');
    await fail(v, 'INTERPRETATION', 'SHADOW');
    await setMode(v, 'INTERPRETATION', 'ACTIVE');
    assert.equal((await fail(v, 'INTERPRETATION', 'ACTIVE')).held, false, 'failures under SHADOW are not failures of the ACTIVE writer');
    assert.equal(await modeOf(v), 'ACTIVE');
  });

  await report.section('H6 leaving HELD is the documented act only: no service_role function leaves HELD; the operator act does', async () => {
    const u = await person();
    await setMode(u, 'INTERPRETATION', 'ACTIVE');
    for (let i = 0; i < 3; i += 1) await fail(u);
    assert.equal(await modeOf(u), 'HELD');
    assert.equal((await server('SELECT outcome FROM public.server_hold_cognitive_responsibility_v1($1, $2, $3)', [u, 'INTERPRETATION', 'REPEATED_FAILURE']))[0].outcome, 'NOT_HELD');
    assert.equal((await fail(u)).mode, 'HELD');
    const denied = await refusedNow(() => server('SELECT * FROM cognition_private.operator_set_activation_mode_v1($1, $2, $3, $4)', [u, 'INTERPRETATION', 'ACTIVE', 'NOT_ALLOWED']),
      'service_role cannot take the operator act');
    assert.equal(denied.code, '42501');
    const direct = await refusedNow(() => q("UPDATE cognition_private.activation_modes SET mode = 'ACTIVE' WHERE user_id = $1", [u]), 'a direct change');
    assert.match(direct.message, /ONLY_BY_ITS_COMMANDS/u);
    assert.equal(await modeOf(u), 'HELD');
    await setMode(u, 'INTERPRETATION', 'ACTIVE', 'OPERATOR_REACTIVATION');
    assert.deepEqual((await events(u)).at(-1), { f: 'HELD', t: 'ACTIVE', actor: 'OPERATOR', reason: 'OPERATOR_REACTIVATION' });
  });

  await report.section('H7 the numbers are configuration: the operator sets threshold and window (bounded); nothing else changes the policy', async () => {
    await q('BEGIN');
    try {
      await q('SAVEPOINT p');
      const set = (r, n, w, reason = 'VERIFY_0241') => q('SELECT * FROM cognition_private.operator_set_hold_policy_v1($1, $2, $3, $4)', [r, n, w, reason]);
      for (const [n, w] of [[1, 3600], [65, 3600], [3, 59], [3, 604801]]) {
        let e = null;
        try { await set('INTERPRETATION', n, w); } catch (err) { e = err; }
        await q('ROLLBACK TO SAVEPOINT p');
        assert.ok(e && /check/u.test(e.message), `out of bounds: ${n} / ${w}`);
      }
      for (const sql of ['UPDATE cognition_private.activation_hold_policy SET failure_threshold = 2', 'DELETE FROM cognition_private.activation_hold_policy']) {
        let e = null;
        try { await q(sql); } catch (err) { e = err; }
        await q('ROLLBACK TO SAVEPOINT p');
        assert.match(String(e?.message), /CHANGES_ONLY_BY_ITS_COMMAND/u, sql);
      }
      await set('INTERPRETATION', 2, 600);
      const u = await person();
      await setMode(u, 'INTERPRETATION', 'ACTIVE');
      await setMode(u, 'CONSOLIDATION', 'ACTIVE');
      await fail(u, 'CONSOLIDATION');
      await fail(u, 'CONSOLIDATION');
      assert.equal(await modeOf(u, 'CONSOLIDATION'), 'ACTIVE', 'another responsibility keeps the default');
      await fail(u);
      assert.equal((await fail(u)).held, true, 'two failures hold under the operator\'s policy');
    } finally { await q('ROLLBACK'); }
    assert.deepEqual(await rows("SELECT failure_threshold, window_seconds FROM cognition_private.activation_hold_policy WHERE responsibility = 'INTERPRETATION'"),
      [{ failure_threshold: 3, window_seconds: 3600 }]);
  });

  await report.section('H8 RACE: two concurrent failures of one person are serialised - exactly one hold, by the failure that reached the threshold', async () => {
    const u = await person();
    await setMode(u, 'INTERPRETATION', 'ACTIVE');
    await fail(u);
    await q('BEGIN');
    let second;
    try {
      const first = await fail(u);
      assert.equal(first.held, false);
      const waiting = await lockWaiter(b);
      second = fail(u, 'INTERPRETATION', 'ACTIVE', randomUUID(), b);
      assert.ok(await waiting(), 'the second failure waits for the first one\'s transaction');
      await q('COMMIT');
    } catch (e) { await q('ROLLBACK'); throw e; }
    const r = await second;
    assert.deepEqual([r.held, r.mode], [true, 'HELD'], 'the failure that reached three holds');
    assert.equal((await events(u)).filter((e) => e.actor === 'AUTOMATIC_HOLD').length, 1, 'exactly one hold');
    assert.equal((await holdRecords(u)).length, 1);
  });

  await report.section('H9 the trigger never waits: under a writer\'s SHARED lock a failure is recorded at once; the next failure holds', async () => {
    const u = await person();
    await setMode(u, 'INTERPRETATION', 'ACTIVE');
    await fail(u);
    await fail(u);
    await c.query('BEGIN');
    try {
      await c.query('SELECT cognition_private.lock_person_v1($1, false)', [u]);
      const t0 = Date.now();
      await q("SET statement_timeout = '5s'");
      const id = await generic(u, { responsibility: 'INTERPRETATION', mode: 'ACTIVE', decisionKind: 'EVIDENCE_ITEM', outcome: 'FAILED_OWED', subjectIds: [randomUUID()] });
      await q("SET statement_timeout = '120s'");
      assert.ok(id, 'the failure is recorded');
      assert.ok(Date.now() - t0 < 2500, `recorded without waiting (${Date.now() - t0} ms)`);
      assert.equal(await modeOf(u), 'ACTIVE', 'the evaluation is left to the next failure');
    } finally { await c.query('COMMIT'); }
    await generic(u, { responsibility: 'INTERPRETATION', mode: 'ACTIVE', decisionKind: 'EVIDENCE_ITEM', outcome: 'FAILED_OWED', subjectIds: [randomUUID()] });
    assert.equal(await modeOf(u), 'HELD', 'the next failure holds');
  });

  await report.section('O1 the owed work: oldest first, one entry per item, settled by its later decision, per person and responsibility, the read logged', async () => {
    const u = await granted();
    const s = await newSession(u);
    const [u1, u2, u3] = await units(u, s, ['USER', 'USER', 'USER']);
    await setMode(u, 'INTERPRETATION', 'ACTIVE');
    const e1 = item([ref(u1)]);
    assert.equal((await record(u, e1)).outcome, 'APPLIED');
    await setMode(u, 'INTERPRETATION', 'HELD');
    const [e2, e3] = [item([ref(u2)]), item([ref(u3)])];
    for (const it of [e2, e3, e2]) assert.equal((await record(u, it)).outcome, 'HELD_OWED');
    await generic(u, { responsibility: 'INTERPRETATION', mode: 'HELD', decisionKind: 'EVIDENCE_ITEM', outcome: 'FAILED_OWED' });
    const other = await granted();
    await setMode(other, 'INTERPRETATION', 'HELD');
    await setMode(u, 'CONSOLIDATION', 'HELD');
    const [o1] = await units(u, s, ['USER']);
    assert.equal((await record(u, item([ref(o1)], { responsibility: 'CONSOLIDATION', itemKind: 'MEMORY_FACT' }))).outcome, 'HELD_OWED');
    const reads = await count('SELECT count(*) FROM cognition_private.decision_record_reads WHERE user_id = $1', [u]);
    const list = await owed(u);
    // ISR-01 0252 (DEC-10): the person's turn committed while INTERPRETATION was HELD is owed too (EVIDENCE_OWED).
    const evidenceOwed = await owedEvidenceInstalled();
    assert.deepEqual(list.map((r) => [r.subject_ids[0], r.outcome]), [[e2.itemId, 'HELD_OWED'], [e3.itemId, 'HELD_OWED'], ...(evidenceOwed ? [[o1.turn, 'HELD_OWED']] : [])],
      'oldest first; one entry per item (the redelivered e2 once); a record without an item is not offered; another responsibility\'s apart');
    assert.deepEqual(await owedItems(other, 'INTERPRETATION'), [], 'another person\'s owed work is apart');
    assert.equal(await count('SELECT count(*) FROM cognition_private.decision_record_reads WHERE user_id = $1', [u]), reads + 1, 'the read is logged');
    assert.deepEqual(await rows("SELECT reader, purpose_code, rows_read FROM cognition_private.decision_record_reads WHERE user_id = $1 AND purpose_code = 'OWED_WORK' ORDER BY read_at DESC LIMIT 1", [u]),
      [{ reader: 'cognition.owed-work', purpose_code: 'OWED_WORK', rows_read: evidenceOwed ? 3 : 2 }]);
    await setMode(u, 'INTERPRETATION', 'ACTIVE', 'OPERATOR_REACTIVATION');
    assert.equal((await record(u, e2)).outcome, 'APPLIED');
    assert.deepEqual(await owedItems(u, 'INTERPRETATION'), [e3.itemId, ...(evidenceOwed ? [o1.turn] : [])], 'settled by its later decision');
    assert.equal((await record(u, e3)).outcome, 'APPLIED');
    if (evidenceOwed) {
      assert.deepEqual(await owedItems(u, 'INTERPRETATION'), [o1.turn], 'the owed evidence stays owed until it is processed');
      await generic(u, { responsibility: 'INTERPRETATION', mode: 'ACTIVE', decisionKind: 'EVIDENCE_OWED', outcome: 'APPLIED', subjectIds: [o1.turn] });
    }
    assert.deepEqual(await owedItems(u, 'INTERPRETATION'), []);
    assert.equal((await owedItems(u, 'CONSOLIDATION')).length, evidenceOwed ? 2 : 1, 'the other responsibility\'s owed work stays owed');
  });
}

// ----------------------------------------------------------------------------------------------------- the rollback drills
async function drills(report) {
  await report.section('A1-R1 ACTIVE -> HELD -> ACTIVE mid-conversation: no evidence lost; owed work processed oldest first; nothing duplicated', async () => {
    const u = await granted();
    const s = await newSession(u);
    await setMode(u, 'INTERPRETATION', 'ACTIVE');
    const unitsSql = 'SELECT count(*) FROM public.conversation_units WHERE session_id = $1';
    const unitsBefore = await count(unitsSql, [s]);
    const [u1, , u3] = await units(u, s, ['USER', 'ASSISTANT', 'USER']);
    const payloads = new Map();
    const make = (unit) => { const it = item([ref(unit)], { sourceCuId: unit.id, sessionId: s }); payloads.set(it.itemId, it); return it; };
    const e1 = make(u1);
    assert.equal((await record(u, e1)).outcome, 'APPLIED', 'knowledge formed after activation');
    // The work on u3 fails three times (its provider times out): the responsibility is held automatically.
    const e3 = make(u3);
    for (let i = 0; i < 3; i += 1) await fail(u, 'INTERPRETATION', 'ACTIVE', e3.itemId);
    assert.equal(await modeOf(u), 'HELD', 'ACTIVE -> HELD (automatic)');
    // The conversation goes on while HELD: evidence keeps being committed, the work is owed.
    const [u4, , u5] = await units(u, s, ['USER', 'ASSISTANT', 'USER']);
    const [e4, e5] = [make(u4), make(u5)];
    for (const it of [e4, e5]) assert.equal((await record(u, it)).outcome, 'HELD_OWED');
    assert.deepEqual(await itemsOf(u), [e1.itemId], 'nothing written while HELD');
    assert.equal(await count(unitsSql, [s]), unitsBefore + 6, 'every unit said is committed (the six of this section)');
    // HELD -> ACTIVE by the documented act; the owed work oldest first.
    await setMode(u, 'INTERPRETATION', 'ACTIVE', 'OPERATOR_REACTIVATION');
    const list = await owed(u);
    // ISR-01 0252 (DEC-10): the person's turns committed while HELD are owed as evidence (EVIDENCE_OWED), before the items
    // the new writer was asked for afterwards; processing one is recording its outcome under its kind.
    const evidenceOwed = await owedEvidenceInstalled();
    assert.deepEqual(list.map((r) => r.subject_ids[0]), [e3.itemId, ...(evidenceOwed ? [u4.turn, u5.turn] : []), e4.itemId, e5.itemId], 'the owed work, oldest first');
    for (const entry of list) {
      if (entry.decision_kind === 'EVIDENCE_OWED') {
        await generic(u, { responsibility: 'INTERPRETATION', mode: 'ACTIVE', decisionKind: 'EVIDENCE_OWED', outcome: 'APPLIED', subjectIds: [entry.subject_ids[0]] });
      } else assert.equal((await record(u, payloads.get(entry.subject_ids[0]))).outcome, 'APPLIED');
    }
    assert.deepEqual(await owed(u), [], 'all owed work processed');
    // A redelivery of everything (a restart, a retry): nothing is written twice.
    for (const it of [e1, e3, e4, e5]) assert.equal((await record(u, it)).outcome, 'APPLIED');
    assert.deepEqual(await itemsOf(u), [e1, e3, e4, e5].map((x) => x.itemId).sort(), 'each item exactly once');
    assert.equal(await refCount(u), 4, 'each reference exactly once');
    assert.equal(await count(unitsSql, [s]), unitsBefore + 6, 'no evidence lost (the six of this section)');
    assert.deepEqual((await events(u)).map((e) => [e.f, e.t, e.actor]), [['LEGACY', 'ACTIVE', 'OPERATOR'], ['ACTIVE', 'HELD', 'AUTOMATIC_HOLD'], ['HELD', 'ACTIVE', 'OPERATOR']]);
    const outcomes = await rows(`SELECT outcome, count(*)::int n FROM cognition_private.decision_records WHERE user_id = $1 AND responsibility = 'INTERPRETATION'
                                  GROUP BY outcome ORDER BY outcome`, [u]);
    assert.deepEqual(outcomes, [{ outcome: 'APPLIED', n: evidenceOwed ? 7 : 5 }, { outcome: 'FAILED_OWED', n: 3 }, { outcome: 'HELD_OWED', n: evidenceOwed ? 4 : 2 }],
      'the decision records show what was owed and what was done (4 items + the hold, and with 0252 the two owed turns)');
  });

  await report.section('A1-R2 corrections made, then rollback: the rollback writes only the mode; knowledge and corrections stay; nothing rebuilt [foundation scope]', async () => {
    const u = await granted();
    const s = await newSession(u);
    const [u1, , u3] = await units(u, s, ['USER', 'ASSISTANT', 'USER']);
    const t = await topic(u, s, u1);
    await setMode(u, 'INTERPRETATION', 'ACTIVE');
    const e1 = item([ref(u1)], { itemClass: 'IDENTITY', itemKind: 'TOPIC_IDENTITY', subjectId: t.id });
    const e2 = item([ref(u3)]);
    for (const it of [e1, e2]) assert.equal((await record(u, it)).outcome, 'APPLIED');
    // The person's corrections that exist on the foundation: a rename of the topic (a revision of its name) and a
    // correction of a Memory (the corrected version supersedes; the earlier stays as history).
    await rename(u, t.id, 'synthetic name the person chose');
    const m0 = await memory(u, { status: 'SUPERSEDED' });
    const m1 = await memory(u, { supersedes: m0 });
    assert.equal((await worldNames(u))[t.id], 'USER_ALIAS', 'control: the person\'s name is current');
    const before = await knowledgeDigest(u);
    const toHeld = await writeCensus(() => setMode(u, 'INTERPRETATION', 'HELD', 'ROLLBACK_DRILL'));
    const toLegacy = await writeCensus(() => setMode(u, 'INTERPRETATION', 'LEGACY', 'ROLLBACK_DRILL'));
    assert.ok(writesOnlyTheMode(toHeld) && toHeld.length > 0, `ACTIVE -> HELD writes only the mode (${toHeld.join(', ')})`);
    assert.ok(writesOnlyTheMode(toLegacy) && toLegacy.length > 0, `HELD -> LEGACY writes only the mode (${toLegacy.join(', ')})`);
    assert.equal(await knowledgeDigest(u), before, 'the knowledge formed after activation and the corrections are unchanged');
    assert.equal((await worldNames(u))[t.id], 'USER_ALIAS', 'the person\'s name stays current');
    assert.deepEqual(await rows('SELECT id, status FROM public.memories WHERE user_id = $1 ORDER BY status', [u]),
      [{ id: m1, status: 'ACTIVE' }, { id: m0, status: 'SUPERSEDED' }], 'the corrected Memory stays the current one');
    assert.deepEqual(Object.values(await record(u, item([ref(u1)], { itemClass: 'IDENTITY', itemKind: 'TOPIC_IDENTITY', subjectId: t.id }))),
      ['NOT_ACTIVE', null, null], 'under LEGACY the new writer writes nothing: nothing is rebuilt');
    assert.equal(await knowledgeDigest(u), before);
  });

  await report.section('A1-R3 an item deleted after activation, then rollback: deleted in every surface in every mode; owed work on it discarded; consent kept', async () => {
    const u = await granted();
    const s = await newSession(u);
    const [u1, u2] = await units(u, s, ['USER', 'USER']);
    const t = await topic(u, s, u1);
    const m = await memory(u);
    await remembered(u, s, u2.turn, m);
    await setMode(u, 'INTERPRETATION', 'ACTIVE');
    const onTopic = item([ref(u1)], { itemClass: 'IDENTITY', itemKind: 'TOPIC_IDENTITY', subjectId: t.id, sourceCuId: u1.id, sessionId: s });
    assert.equal((await record(u, onTopic)).outcome, 'APPLIED');
    await setMode(u, 'INTERPRETATION', 'HELD', 'ROLLBACK_DRILL');
    const late = item([ref(u1)], { itemClass: 'KNOWLEDGE', itemKind: 'TOPIC_FACT', subjectId: t.id, sourceCuId: u1.id, sessionId: s });
    assert.equal((await record(u, late)).outcome, 'HELD_OWED', 'work about the topic is owed while HELD');
    // The person deletes the topic and the Memory; the erasure completes.
    assert.equal((await deleteAndErase(u, 'THREAD', t.id)).outcome, 'ERASED');
    assert.equal((await deleteAndErase(u, 'MEMORY', m)).outcome, 'ERASED');
    const surfaces = async (label) => {
      assert.deepEqual([await has('public.conversation_threads', t.id), await has('public.memories', m), (await itemsOf(u)).includes(onTopic.itemId)],
        [false, false, false], `${label}: the topic, the Memory and the item resting on the topic are gone`);
      assert.deepEqual((await server('SELECT subject_id FROM public.server_cognition_read_filter_v1($1, $2, $3)', [u, 'THREAD', [t.id]])), [], `${label}: never supplied`);
      assert.deepEqual((await server('SELECT subject_id FROM public.server_cognition_read_filter_v1($1, $2, $3)', [u, 'MEMORY', [m]])), [], `${label}: never supplied`);
      assert.ok(!(t.id in (await worldNames(u))), `${label}: not in the person's world`);
      const back = await refusedNow(() => q(`INSERT INTO public.conversation_threads (id, user_id, grounding_emerging_focus_id, established_session_id, established_cu_id,
          established_sp, established_event_sequence, establishment_path) VALUES ($1, $2, $3, $4, $5, $6, 2, 'TE-01')`, [t.id, u, t.focus, s, u1.id, u1.sp]), 'resurrection');
      assert.match(back.message, /COGNITION_ERASED_SUBJECT_CANNOT_RETURN|COGNITION_KNOWLEDGE_DISCARDED/u, `${label}: cannot return under its id`);
    };
    await surfaces('HELD');
    // Rollback and re-activation: HELD -> ACTIVE (owed work processed), then ACTIVE -> LEGACY.
    await setMode(u, 'INTERPRETATION', 'ACTIVE', 'OPERATOR_REACTIVATION');
    const list = await owed(u);
    assert.deepEqual(list.map((r) => r.subject_ids[0]), [late.itemId], 'the owed work is offered');
    const processed = await record(u, late);
    assert.match(processed.outcome, /^DISCARDED_(SUPPRESSED|CONSENT_CHANGED)$/u, `owed work resting on deleted knowledge is discarded (${processed.outcome})`);
    assert.deepEqual(await owed(u), [], 'and it is settled');
    await surfaces('ACTIVE');
    await setMode(u, 'INTERPRETATION', 'LEGACY', 'ROLLBACK_DRILL');
    await surfaces('LEGACY');
    // A consent act persists through every mode change (CB-7: no consent dropped).
    assert.equal((await command('server_pause_cognitive_analysis_v1', u)).rows[0].outcome, 'PAUSED');
    for (const mode of ['ACTIVE', 'HELD', 'ACTIVE', 'LEGACY', 'ACTIVE']) {
      await setMode(u, 'INTERPRETATION', mode, 'ROLLBACK_DRILL');
      const [state] = await server('SELECT consent_state, analysis_permitted FROM public.server_cognitive_consent_state_v1($1)', [u]);
      assert.deepEqual([state.consent_state, state.analysis_permitted], ['PAUSED', false], `the pause stands under ${mode}`);
    }
    const [n1] = await units(u, s, ['USER']);
    assert.equal((await record(u, item([ref(n1)], { sourceCuId: n1.id, sessionId: s }))).outcome, 'SKIPPED_NOT_PERMITTED', 'nothing is formed while paused');
  });

  await report.section('A1-R4 ACTIVE -> LEGACY for one responsibility: the others keep their mode; the person\'s renamed topic keeps its name [foundation scope]', async () => {
    const u = await granted();
    const s = await newSession(u);
    const [u1, u2] = await units(u, s, ['USER', 'USER']);
    const t = await topic(u, s, u1);
    await setMode(u, 'INTERPRETATION', 'ACTIVE');
    await setMode(u, 'CONSOLIDATION', 'ACTIVE');
    const formed = item([ref(u1)], { itemClass: 'IDENTITY', itemKind: 'TOPIC_IDENTITY', subjectId: t.id });
    assert.equal((await record(u, formed)).outcome, 'APPLIED');
    await rename(u, t.id, 'synthetic name the person chose');
    const touched = await writeCensus(() => setMode(u, 'INTERPRETATION', 'LEGACY', 'ROLLBACK_DRILL'));
    assert.ok(writesOnlyTheMode(touched), `ACTIVE -> LEGACY writes only the mode (${touched.join(', ')})`);
    assert.deepEqual([await modeOf(u), await modeOf(u, 'CONSOLIDATION')], ['LEGACY', 'ACTIVE'], 'one responsibility only');
    assert.equal((await record(u, item([ref(u2)]))).outcome, 'NOT_ACTIVE', 'LEGACY: the new interpretation writer writes nothing');
    assert.equal((await record(u, item([ref(u2)], { responsibility: 'CONSOLIDATION', itemKind: 'MEMORY_FACT' }))).outcome, 'APPLIED', 'the other responsibility goes on');
    assert.ok((await itemsOf(u)).includes(formed.itemId), 'what was formed under ACTIVE is kept');
    // The legacy writer of ANDEEL's names acts on the topic the person renamed: the person's name stays current.
    const [n] = await units(u, s, ['USER']);
    assert.equal(await understand(u, t.id, 'synthetic name andeel proposed', { s, sp: n.sp }), 'RECORDED', 'the legacy writer writes');
    assert.equal((await worldNames(u))[t.id], 'USER_ALIAS', 'no conflicting assertion on revised data: the person\'s name is current');
  });

  await report.section('P5L a later conversation touching the same subject: the deleted topic never returns from the suppressed evidence (A1-P5)', async () => {
    const u = await granted();
    const s1 = await newSession(u);
    const [u1] = await units(u, s1, ['USER']);
    const t = await topic(u, s1, u1);
    await setMode(u, 'INTERPRETATION', 'ACTIVE');
    assert.equal((await deleteAndErase(u, 'THREAD', t.id)).outcome, 'ERASED');
    assert.equal(await count("SELECT count(*) FROM cognition_private.suppression_marks WHERE user_id = $1 AND subject_kind = 'UNIT' AND subject_id = $2", [u, u1.id]), 1,
      'the unit the topic was established from is suppressed');
    const s2 = await newSession(u);
    const [v1] = await units(u, s2, ['USER']);
    const rederived = item([ref(u1), ref(v1)], { itemClass: 'IDENTITY', itemKind: 'TOPIC_IDENTITY', sourceCuId: v1.id, sessionId: s2 });
    assert.deepEqual(Object.values(await record(u, rederived)), ['DISCARDED_SUPPRESSED', null, null], 'work in the later conversation resting on the suppressed words is discarded');
    assert.ok(!(await itemsOf(u)).includes(rederived.itemId));
    assert.equal((await record(u, item([ref(v1)], { sourceCuId: v1.id, sessionId: s2 }))).outcome, 'APPLIED', 'control: the later conversation\'s own words are analysed');
    assert.deepEqual(await server('SELECT subject_id FROM public.server_cognition_read_filter_v1($1, $2, $3)', [u, 'UNIT', [u1.id, v1.id]]), [{ subject_id: v1.id }],
      'the suppressed words are never supplied again');
    assert.ok(!(t.id in (await worldNames(u))), 'the deleted topic is not in the world');
    const late = await refusedNow(() => understand(u, t.id, 'synthetic late name', { s: s2, sp: v1.sp }).then((o) => { if (o !== 'RECORDED') throw new Error(o); }), 'late understanding');
    assert.ok(late, 'the present writer cannot understand the deleted topic again');
  });
}

// --------------------------------------------------------------------------------------------------------- negative controls
async function controls(report) {
  const rewrite = async (fn, from, to) => {
    const body = (await one('SELECT pg_get_functiondef($1::regprocedure) d', [fn])).d;
    assert.equal(body.split(from).length - 1, 1, `${fn}: the control's edit matches once`);
    await q(body.replace(from, to));
  };
  await report.section('N1 NEGATIVE CONTROL: without the trigger, repeated failures hold nothing', async () => {
    await q('BEGIN');
    try {
      await q('DROP TRIGGER cognition_decision_records_hold_on_repeated_failure ON cognition_private.decision_records');
      const u = await person();
      await setMode(u, 'INTERPRETATION', 'ACTIVE');
      for (let i = 0; i < 5; i += 1) assert.equal((await fail(u)).held, false);
      assert.equal(await modeOf(u), 'ACTIVE', 'without the trigger the faulty writer would go on');
    } finally { await q('ROLLBACK'); }
  });
  await report.section('N2 NEGATIVE CONTROL: without the restart at the mode change, a re-activation is re-held at once by the old failures', async () => {
    await q('BEGIN');
    try {
      await rewrite(HOLD_FN, '       AND d.recorded_at >= v_mode.changed_at\n', '');
      const u = await person();
      await setMode(u, 'INTERPRETATION', 'ACTIVE');
      for (let i = 0; i < 3; i += 1) await fail(u);
      await setMode(u, 'INTERPRETATION', 'ACTIVE', 'OPERATOR_REACTIVATION');
      assert.equal((await fail(u)).held, true, 'the first failure after the re-activation would re-hold');
    } finally { await q('ROLLBACK'); }
  });
  await report.section('N3 NEGATIVE CONTROL: the owed list without its settlement offers an applied item again', async () => {
    const u = await granted();
    const s = await newSession(u);
    const [u1] = await units(u, s, ['USER']);
    await setMode(u, 'INTERPRETATION', 'HELD');
    const it = item([ref(u1)]);
    assert.equal((await record(u, it)).outcome, 'HELD_OWED');
    await setMode(u, 'INTERPRETATION', 'ACTIVE');
    assert.equal((await record(u, it)).outcome, 'APPLIED');
    assert.deepEqual(await owedItems(u, 'INTERPRETATION'), [], 'with the settlement: nothing owed');
    await q('BEGIN');
    try {
      await rewrite(OWED_FN, "s.outcome NOT IN ('HELD_OWED', 'FAILED_OWED')", 's.outcome IS NULL');
      assert.deepEqual(await owedItems(u, 'INTERPRETATION'), [it.itemId], 'without it the applied item would be processed again');
    } finally { await q('ROLLBACK'); }
  });
  await report.section('N4 NEGATIVE CONTROL: without the window, failures of hours ago hold the responsibility', async () => {
    await q('BEGIN');
    try {
      await rewrite(HOLD_FN, '       AND d.recorded_at >= clock_timestamp() - make_interval(secs => v_policy.window_seconds)\n', '');
      const u = await person();
      await setMode(u, 'INTERPRETATION', 'ACTIVE');
      await q("SET LOCAL session_replication_role = 'replica'");
      await q("UPDATE cognition_private.activation_modes SET changed_at = clock_timestamp() - interval '3 hours' WHERE user_id = $1", [u]);
      for (let i = 0; i < 2; i += 1) {
        await q(`INSERT INTO cognition_private.decision_records (user_id, responsibility, mode, decision_kind, outcome, subject_ids, recorded_at)
                 VALUES ($1, 'INTERPRETATION', 'ACTIVE', 'EVIDENCE_ITEM', 'FAILED_OWED', ARRAY[gen_random_uuid()], clock_timestamp() - interval '2 hours')`, [u]);
      }
      await q("SET LOCAL session_replication_role = 'origin'");
      assert.equal((await fail(u)).held, true, 'without the window one new failure would hold');
    } finally { await q('ROLLBACK'); }
  });
  await report.section('N5 NEGATIVE CONTROL: a rollback that drops knowledge, or writes anything but the mode, is detected by the drills\' checks', async () => {
    const u = await granted();
    const s = await newSession(u);
    const [u1] = await units(u, s, ['USER']);
    await setMode(u, 'INTERPRETATION', 'ACTIVE');
    const it = item([ref(u1)]);
    assert.equal((await record(u, it)).outcome, 'APPLIED');
    const before = await knowledgeDigest(u);
    const touched = await writeCensus(async () => {
      await setMode(u, 'INTERPRETATION', 'LEGACY', 'ROLLBACK_DRILL');
      // The forbidden rollback: "return to before activation" by removing what the new writer formed.
      await q("SET LOCAL session_replication_role = 'replica'");
      await q('DELETE FROM cognition_private.evidence_references WHERE item_id = $1', [it.itemId]);
      await q('DELETE FROM cognition_private.evidence_items WHERE id = $1', [it.itemId]);
      await q("SET LOCAL session_replication_role = 'origin'");
      assert.notEqual(await knowledgeDigest(u), before, 'the digest detects the lost knowledge');
    }, { commit: false });
    assert.equal(writesOnlyTheMode(touched), false, `the write census detects it (${touched.join(', ')})`);
    assert.equal(await knowledgeDigest(u), before, 'rolled back: nothing changed');
  });
}

// ------------------------------------------------------------------------------------------------------------ erasure
async function erase(label = 'E1') {
  for (const u of committedUsers.splice(0)) {
    if (!(await has('public.users', u))) { await q('DELETE FROM auth.users WHERE id = $1', [u]).catch(() => undefined); continue; }
    const [del] = await rows(`INSERT INTO personal_data_private.account_deletions (user_id, command_id, status, requested_at, final_at)
        VALUES ($1, gen_random_uuid(), 'SCHEDULED', clock_timestamp() - interval '8 days', clock_timestamp() - interval '1 day') RETURNING id`, [u]);
    const [{ outcome }] = await server('SELECT public.server_erase_account_v1($1) AS outcome', [del.id]);
    assert.equal(outcome, 'ERASED', `${label}: the account is erased`);
    const [{ n }] = await rows(`SELECT (SELECT count(*) FROM cognition_private.evidence_items WHERE user_id = $1)
      + (SELECT count(*) FROM cognition_private.decision_records WHERE user_id = $1)
      + (SELECT count(*) FROM cognition_private.decision_record_reads WHERE user_id = $1)
      + (SELECT count(*) FROM cognition_private.activation_modes WHERE user_id = $1)
      + (SELECT count(*) FROM cognition_private.activation_mode_events WHERE user_id = $1)
      + (SELECT count(*) FROM cognition_private.consent_heads WHERE user_id = $1) AS n`, [u]);
    assert.equal(Number(n), 0, `${label}: every cognition row of the account is erased`);
    await replica(async () => {
      await q('DELETE FROM personal_data_private.account_deletions WHERE user_id = $1', [u]);
      await q('DELETE FROM auth.users WHERE id = $1', [u]);
    });
  }
}

runVerifier('0241', async (setStage) => {
  await a.connect(); await b.connect(); await c.connect();
  await q("SET lock_timeout = '20s'"); await q("SET statement_timeout = '120s'");
  await b.query("SET lock_timeout = '20s'"); await c.query("SET lock_timeout = '20s'");
  const report = createScenarioReport('0241', {
    query: q,
    restore: async () => { await q('ROLLBACK').catch(() => undefined); await q('RESET ROLE').catch(() => undefined); await q("SET statement_timeout = '120s'").catch(() => undefined); },
  });
  setStage('catalogue'); await catalogue(report);
  setStage('automatic hold'); await automaticHold(report);
  setStage('controls'); await controls(report);
  setStage('drills'); await drills(report);
  setStage('erasure');
  await report.section('E1 the account erasure removes every row of the drill persons; the policy is at its default; nothing remains', async () => {
    const persons = [...committedUsers];
    assert.ok(persons.length >= 10, 'the run left committed persons to erase');
    await erase();
    await removeText();
    assert.equal(await count('SELECT count(*) FROM cognition_private.consent_texts WHERE version = $1', [TEXT_VERSION]), 0);
    assert.equal(await count("SELECT count(*) FROM cognition_private.activation_hold_policy WHERE failure_threshold <> 3 OR window_seconds <> 3600 OR reason <> 'CONSERVATIVE_DEFAULT'"), 0);
  });
  report.print();
  report.assertAllPassed();
}, async () => {
  try { await q('ROLLBACK').catch(() => undefined); await c.query('ROLLBACK').catch(() => undefined); await erase('cleanup'); await removeText(); } finally {
    await a.end().catch(() => undefined); await b.end().catch(() => undefined); await c.end().catch(() => undefined);
  }
});
