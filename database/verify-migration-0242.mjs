// Real-PostgreSQL verifier for migration 0242 (INTEL-SEMANTIC-REVIEW-01, ARC 1 stage 1, WP1.1 first slice: the
// understanding-revision ledger, its current and as-of projections, the A1-H1 precondition proof). Synthetic data only:
// no provider is called; every turn, unit, name and wording is placeholder text carrying no meaning.
//
//   C0  catalogue: both tables default-deny, postgres-owned, no role privilege, registered ACCOUNT_CASCADE and cascading
//       from the account; 0236's write fence on the ledger (BEFORE INSERT, its declared lineage) firing before the
//       validation; the Session bounds AFTER INSERT; the append-only guard on both; the writer and the two readers
//       service_role's only; no application role executes a cognition_private internal; 0237's live erasure carries
//       0242's edits beside 0238's / 0239's / 0240's; INERT - no present reader is re-pointed (the Replay name resolver,
//       the moment read and the API read nothing of the ledger), and only the writer reads a mode
//   L1  LEGACY (every person today): the writer answers NOT_ACTIVE, writes nothing, records nothing
//   H1  A1-H1 PRECONDITION: on fixtures (grounding wording, ANDEEL's first name, a rename bounded inside a Session and
//       known from the start of a later Session, a topic with no name, positions before establishment) the as-of name
//       equals replay_private.resolve_thread_name_at_v1 at every (topic, Session, position) - text, source and evidence
//   M1  modes: HELD - HELD_OWED, a content-free record, nothing written; SHADOW - SHADOW_ONLY / REJECTED + reason, the
//       record only, nothing of the revision or its bounds remains; ACTIVE - APPLIED with its record
//   A1  append-only and supersession: a revision computed against an older head is REJECTED (REVISION_BASIS_STALE, CA-01
//       item 8); against the head it supersedes it; current = the latest in force; UPDATE / DELETE refused to the owner;
//       a replayed id answers as recorded; another person's id is a conflict; refusals of the shape and of ownership
//   T1  temporal position and NO HINDSIGHT (A1-H2): an out-of-Session revision is known in each Session only after that
//       Session's head at commit, at once in the world, and from the start of a Session begun later; an in-Session one is
//       a same-position event at the Session's head (the writer cannot name a position); at every position where a
//       revision is not known the as-of name still equals the resolver's (checked over the whole grid)
//   K1  merge / retirement / reinstatement: a merge needs IDENTITY evidence; merged / retired topics keep their identity
//       row; a reinstatement restores exactly, only the one in force; Replay before the merge still shows ACTIVE
//   F1  fences: a paused person's revision is not recorded (SKIPPED_NOT_PERMITTED); a deleted topic's is
//       DISCARDED_SUPPRESSED (a direct insert refused); a withdrawn person's current projection answers nothing; the as-of
//       read answers the owner while withdrawn, never a deleted topic
//   R1  RACE command-first: the revision waits for the deletion's transaction, then records nothing
//   R2  RACE writer-first: the deletion waits for the revision's transaction; then it is never read, and 0237 erases it
//   X1  0237 THREAD deletion erases the topic's revisions (both sides of a relation) and their bounds; nothing returns
//   X2  0237 conversation deletion (a voice conversation, BLOCKED): the revisions anchored in it are erased by step 1
//       inside the gate; the other conversation's revision is kept
//   X3  the 30-day consent erasure erases the whole ledger (every topic is in its closure)
//   N1  NEGATIVE CONTROL: without the basis check a stale result supersedes a newer revision
//   N2  NEGATIVE CONTROL: without the Session bound a revision is visible in the past (hindsight detected by T1's check)
//   N3  NEGATIVE CONTROL: without the write fence a paused person's revision is recorded
//   N4  NEGATIVE CONTROL: 0237 without 0242's edits leaves a BLOCKED conversation's revision standing
//   N5  NEGATIVE CONTROL: an as-of name that ignores the rename's Session bound is caught by the A1-H1 equality
//   N6  NEGATIVE CONTROL: the writer without its mode check writes for a LEGACY person
//   E1  the account erasure removes the ledger and its bounds with the account; nothing remains
import './before-one-path.mjs'; // 0304 (declared): a person as they stood before the one path began with the agreement
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import process from 'node:process';
import pg from 'pg';
import { createScenarioReport } from './verifier-scenarios.mjs';
import { runVerifier } from './public-runtime-verifier-support.mjs';
import { REACH_CALL_0246, REACH_OFF_0246, replayErasure0246Applied, voiceDeletionEnd0246 } from './isr-01-0246-anchor.mjs';
import { LEDGER_READERS_ADDED_0253, readers0253Applied } from './isr-01-0253-anchor.mjs';
import { holder0329 } from './r3-0329-anchor.mjs'; // R3 WP4-B (0329, declared: one shared body for one message or many)

const URL_ = process.env.DATABASE_URL;
const a = new pg.Client({ connectionString: URL_ });
const b = new pg.Client({ connectionString: URL_ });
const c = new pg.Client({ connectionString: URL_ });
const q = (sql, v = []) => a.query(sql, v);
const rows = async (sql, v = []) => (await a.query(sql, v)).rows;
const one = async (sql, v = []) => (await rows(sql, v))[0];
const committedUsers = [];
const TEXT_VERSION = 'COGNITIVE_ANALYSIS_V9242';
let textInstalled = false;
const PLACEHOLDER = 'نص اصطناعي';
const WRITER = 'public.server_record_understanding_revision_v1(uuid,jsonb)';
const READERS = ['public.server_read_understanding_as_of_v1(uuid,uuid[],uuid,integer)', 'public.server_read_understanding_current_v1(uuid,uuid[])'];
const TABLES = ['cognition_private.understanding_revision_session_bounds', 'cognition_private.understanding_revisions'];
const FENCE_ARGS = ['CU:source_cu_id', 'LINEAGE_CU:subject_cu_id', 'THREAD:thread_id', 'THREAD:related_thread_id', 'EMERGING_FOCUS:subject_focus_id',
  'READING:reading_id', 'SESSION:anchor_session_id'];

// ------------------------------------------------------------------------------------------------------ the session helpers
async function server(sql, v = [], client = a) {
  await client.query('SET ROLE service_role');
  try { return (await client.query(sql, v)).rows; } finally { await client.query('RESET ROLE').catch(() => undefined); }
}
const command = (fn, u, extra = [], client = b) => client.query(`SELECT * FROM public.${fn}($1, $2${extra.map((_, i) => `, $${i + 3}`).join('')})`, [u, randomUUID(), ...extra]);
const suppress = async (u, kind, ids, client = b) => (await command('server_suppress_cognitive_subjects_v1', u, [kind, ids], client)).rows[0].outcome;
const setMode = async (u, mode, responsibility) => (await one(
  'SELECT outcome FROM cognition_private.operator_set_activation_mode_v1($1, $2, $3, \'VERIFY_0242\')', [u, responsibility, mode])).outcome;
/** One revision through the writer: defaults to an OPERATOR NAME (STEWARDSHIP's mode) computed against "no revision yet". */
const revise = async (u, r, client = a) => (await server('SELECT * FROM public.server_record_understanding_revision_v1($1, $2::jsonb)',
  [u, JSON.stringify({ revisionId: randomUUID(), kind: 'NAME', author: 'OPERATOR', reasonCode: 'VERIFY_0242', basisRevisionId: null, ...r })], client))[0];
const nameAt = (u, t, s, p) => one('SELECT * FROM cognition_private.understanding_name_at_v1($1, $2, $3, $4)', [u, t, s, p]);
const resolverAt = (u, t, s, p) => one('SELECT * FROM replay_private.resolve_thread_name_at_v1($1, $2, $3, $4)', [u, t, s, p]);
const statusAt = (u, t, s = null, p = null) => one('SELECT * FROM cognition_private.understanding_status_at_v1($1, $2, $3, $4)', [u, t, s, p]);
const equality = async (u) => {
  const r = await one('SELECT * FROM cognition_private.as_of_name_equality_v1($1)', [u]);
  return { checked: Number(r.checked), mismatched: Number(r.mismatched), revised: Number(r.revised) };
};
const ledger = async (where, v) => Number((await one(`SELECT count(*) n FROM cognition_private.understanding_revisions WHERE ${where}`, v)).n);
const bounds = async (where, v) => Number((await one(`SELECT count(*) n FROM cognition_private.understanding_revision_session_bounds WHERE ${where}`, v)).n);
const decisions = (u) => rows(`SELECT mode, outcome, reason_code, responsibility FROM cognition_private.decision_records
    WHERE user_id = $1 AND decision_kind = 'UNDERSTANDING_REVISION' ORDER BY recorded_at, id`, [u]);
const pids = new Map();
let refIndex = 0;
async function waitsOnLock(client) {
  const pid = pids.get(client);
  for (let i = 0; i < 80; i += 1) {
    await new Promise((r) => setTimeout(r, 100));
    if ((await one('SELECT wait_event_type = \'Lock\' w FROM pg_stat_activity WHERE pid = $1', [pid]))?.w === true) return true;
  }
  return false;
}

// ------------------------------------------------------------------------------------------------------------ the fixtures
async function person() {
  const id = randomUUID();
  await q('INSERT INTO auth.users(id) VALUES ($1)', [id]);
  committedUsers.push(id);
  if (textInstalled) assert.equal((await command('server_grant_cognitive_consent_v1', id, [TEXT_VERSION])).rows[0].outcome, 'GRANTED');
  return id;
}
/** A person whose new path is ACTIVE for the given responsibilities (evidence items need INTERPRETATION). */
async function activePerson(responsibilities = ['STEWARDSHIP', 'INTERPRETATION', 'RECONCILIATION']) {
  const u = await person();
  for (const r of responsibilities) assert.equal(await setMode(u, 'ACTIVE', r), 'CHANGED');
  return u;
}
async function newSession(u) {
  const id = randomUUID();
  await q("INSERT INTO public.conversation_sessions (id, user_id, status, channel) VALUES ($1, $2, 'ACTIVE', 'TEXT')", [id, u]);
  return id;
}
async function replica(work) {
  await q('BEGIN');
  await q("SET LOCAL session_replication_role = 'replica'");
  try { await work(); await q('COMMIT'); } catch (e) { await q('ROLLBACK'); throw e; }
}
/** `n` USER units of the session (one turn each), the clock advanced to the last. */
async function units(u, s, n = 1, { voice = false } = {}) {
  let sp = Number((await one('SELECT coalesce((SELECT current_sp FROM public.session_semantic_clocks WHERE session_id = $1), 0) AS sp', [s])).sp);
  const out = [];
  for (let i = 0; i < n; i += 1) {
    const [turn, batch, unit] = [randomUUID(), randomUUID(), randomUUID()];
    sp += 1;
    await q("INSERT INTO public.conversation_turns (id, session_id, user_id, role, status, content) VALUES ($1, $2, $3, 'USER', 'COMPLETED', $4)", [turn, s, u, PLACEHOLDER]);
    if (voice && i === 0) {
      await replica(async () => {
        const recording = randomUUID();
        await q(`INSERT INTO voice_private.recordings (id, user_id, session_id, recording_kind, begin_command_id, accepted_at, retention_expires_at, recording_state)
                 VALUES ($1, $2, $3, 'VOICE_NOTE', gen_random_uuid(), now(), now() + interval '30 days', 'STORED')`, [recording, u, s]);
        await q(`INSERT INTO public.conversation_turn_voice_sources (turn_id, user_id, session_id, source_role, source_modality, transcript_origin, asr_confidence_band,
                   recording_id, anchor_start_ms, anchor_end_ms) VALUES ($1, $2, $3, 'USER', 'VOICE_NOTE', 'MACHINE_ASR', 'MEDIUM', $4, 0, 1000)`, [turn, u, s, recording]);
      });
    }
    await q(`INSERT INTO public.conversation_unit_commit_batches (id, user_id, session_id, source_turn_id, canonical_fingerprint, source_content_sha256,
               unit_count, evaluator_version, policy_version, segmentation_provider, segmentation_model, segmentation_prompt_version)
             VALUES ($1, $2, $3, $4, sha256($5::bytea), sha256($5::bytea), 1, 'v1', 'v1', 'PROBE', 'probe', 'v1')`, [batch, u, s, turn, Buffer.from(`${s}:${turn}`)]);
    await q(`INSERT INTO public.conversation_units (id, user_id, session_id, source_turn_id, commit_batch_id, source_role, speaker_state, source_modality,
               ordinal_within_turn, source_span_start, source_span_end, committed_text, source_content_sha256, session_position)
             VALUES ($1, $2, $3, $4, $5, 'USER', 'RESOLVED', $7, 0, 0, 1, 'x', sha256(convert_to('x', 'UTF8')), $6)`,
    [unit, u, s, turn, batch, sp, voice && i === 0 ? 'VOICE_NOTE' : 'TEXT']);
    out.push({ id: unit, sp, s });
  }
  await q(`INSERT INTO public.session_semantic_clocks (session_id, user_id, current_sp) VALUES ($1, $2, $3)
           ON CONFLICT (session_id) DO UPDATE SET current_sp = excluded.current_sp`, [s, u, sp]);
  return out;
}
/** A topic established at `unit` (the 0208 / 0210 fixture), with its grounding wording and ANDEEL's first name if given. */
async function topic(u, unit, { wording = null, firstName = null } = {}) {
  const [id, focus, handle] = [randomUUID(), randomUUID(), randomUUID()];
  await replica(async () => {
    await q(`INSERT INTO public.conversation_emerging_focuses (id, user_id, session_id, grounding_handle_id, started_cu_id, started_sp, started_event_sequence)
             VALUES ($1, $2, $3, $4, $5, $6, 1)`, [focus, u, unit.s, handle, unit.id, unit.sp]);
    await q(`INSERT INTO public.conversation_threads (id, user_id, grounding_emerging_focus_id, established_session_id, established_cu_id, established_sp,
               established_event_sequence, establishment_path) VALUES ($1, $2, $3, $4, $5, $6, 2, 'TE-01')`, [id, u, focus, unit.s, unit.id, unit.sp]);
    if (wording) {
      await q(`INSERT INTO public.conversation_reference_resolutions (cu_id, reference_index, user_id, session_id, session_position,
                 same_sp_event_sequence, anchor_text, anchor_occurrence, span_start, span_end, state, resolved_handle_id)
               VALUES ($1, $8, $2, $3, $4, 1, $5, 1, 0, $6, 'RESOLVED', $7)`, [unit.id, u, unit.s, unit.sp, wording, [...wording].length, handle, refIndex++]);
    }
    if (firstName) {
      await q('INSERT INTO public.conversation_thread_semantic_names (thread_id, user_id, name_text, prompt_version) VALUES ($1, $2, $3, \'probe-v1\')', [id, u, firstName]);
    }
  });
  return { id, focus };
}
/** The person's rename (0208's writer, as the person, autocommit on its own connection). */
async function rename(u, thread, alias) {
  await c.query("SELECT set_config('request.jwt.claims', $1, false)", [JSON.stringify({ sub: u, role: 'authenticated' })]);
  await c.query('SET ROLE authenticated');
  try { await c.query('SELECT * FROM public.set_conversation_thread_alias_v1($1, $2)', [thread, alias]); } finally {
    await c.query('RESET ROLE'); await c.query("SELECT set_config('request.jwt.claims', '', false)");
  }
}
/** A 0238 evidence item resting on the person's own unit (INTERPRETATION must be ACTIVE). */
async function evidence(u, unit, itemClass = 'IDENTITY') {
  const itemId = randomUUID();
  const [r] = await server('SELECT * FROM public.server_record_evidence_item_v1($1, $2::jsonb)', [u, JSON.stringify({
    itemId, responsibility: 'INTERPRETATION', itemClass, itemKind: 'TOPIC_IDENTITY', references: [{ cuId: unit.id, owner: 'STATED' }] })]);
  assert.equal(r.outcome, 'APPLIED', 'the evidence item is recorded');
  return itemId;
}
async function installText() {
  if (textInstalled) return;
  await q("SELECT * FROM cognition_private.install_consent_text_v1($1, 'نص موافقة اصطناعي للاختبار', 'synthetic test consent text')", [TEXT_VERSION]);
  textInstalled = true;
}
async function refusedDirect(sql, v, test, message) {
  await q('BEGIN');
  try { await assert.rejects(q(sql, v), test, message); } finally { await q('ROLLBACK'); }
}
async function rewrite(fn, from, to) {
  const body = (await one('SELECT pg_get_functiondef($1::regprocedure) d', [fn])).d;
  assert.equal(body.split(from).length - 1, 1, `${fn}: the control's edit matches once`);
  await q(body.replace(from, () => to));
}
const runOf = async (u, kind, id) => (await one(`SELECT id FROM cognition_private.erasure_runs
    WHERE user_id = $1 AND origin = 'OWNER_DELETION' AND subject_kind = $2 AND subject_id = $3`, [u, kind, id]))?.id;
async function toEnd(run) {
  for (let i = 0; i < 30; i += 1) {
    const [r] = await server('SELECT * FROM public.server_erase_cognitive_run_v1($1, 64)', [run]);
    if (!['IN_PROGRESS', 'RETRY'].includes(r.outcome)) return r;
  }
  throw new Error('the erasure run did not finish');
}

// ------------------------------------------------------------------------------------------------------------------- C0
async function catalogue(report) {
  await report.section('C0 catalogue: default-deny, registered, cascading, fenced then validated, bounded, append-only; inert', async () => {
    for (const rel of TABLES) {
      const t = await one(`SELECT c.relrowsecurity rls, pg_get_userbyid(c.relowner) owner FROM pg_class c WHERE c.oid = $1::regclass`, [rel]);
      assert.deepEqual(t, { rls: true, owner: 'postgres' }, `${rel}: default-deny, postgres-owned`);
      for (const role of ['anon', 'authenticated', 'service_role']) {
        assert.equal((await one('SELECT has_table_privilege($1, $2::regclass, \'SELECT,INSERT,UPDATE,DELETE\') p', [role, rel])).p, false, `${rel}: no ${role} privilege`);
      }
      assert.equal((await one('SELECT coverage FROM account_erasure_private.coverage_registry WHERE relation = $1', [rel]))?.coverage, 'ACCOUNT_CASCADE');
      assert.equal((await one(`SELECT confdeltype d FROM pg_constraint WHERE conrelid = $1::regclass AND contype = 'f' AND confrelid = 'public.users'::regclass`, [rel]))?.d, 'c');
    }
    const fence = await rows(`SELECT tgname, tgtype, tgenabled, encode(tgargs, 'escape') args FROM pg_trigger
                               WHERE NOT tgisinternal AND tgfoid = 'cognition_private.knowledge_write_fence_v1()'::regprocedure
                                 AND tgrelid = 'cognition_private.understanding_revisions'::regclass`);
    assert.equal(fence.length, 1, 'the 0236 write fence guards the ledger');
    assert.equal(fence[0].tgtype, 7, 'BEFORE INSERT FOR EACH ROW');
    assert.equal(fence[0].tgenabled, 'O');
    assert.deepEqual(fence[0].args.split('\\000').filter(Boolean), FENCE_ARGS, 'its declared lineage and subjects');
    const before = (await rows(`SELECT tgname FROM pg_trigger WHERE NOT tgisinternal AND tgrelid = 'cognition_private.understanding_revisions'::regclass
                                  AND (tgtype & 2) = 2 AND (tgtype & 4) = 4 ORDER BY tgname`)).map((r) => r.tgname);
    assert.deepEqual(before, ['understanding_revisions_cognition_fence', 'understanding_revisions_validate'], 'the fence fires first, then the validation');
    assert.equal((await one(`SELECT tgtype FROM pg_trigger WHERE tgfoid = 'cognition_private.bound_understanding_revision_v1()'::regprocedure`)).tgtype, 5,
      'the Session bounds: AFTER INSERT FOR EACH ROW');
    assert.equal(Number((await one(`SELECT count(*) n FROM pg_trigger WHERE NOT tgisinternal AND tgenabled = 'O' AND tgtype = 27
        AND tgfoid = 'cognition_private.guard_understanding_revision_v1()'::regprocedure`)).n), 2, 'append-only: BEFORE UPDATE OR DELETE on both tables');
    for (const fn of [WRITER, ...READERS]) {
      for (const [role, want] of [['service_role', true], ['authenticated', false], ['anon', false]]) {
        assert.equal((await one('SELECT has_function_privilege($1, $2::regprocedure, \'EXECUTE\') p', [role, fn])).p, want, `${fn}: ${role}`);
      }
    }
    assert.deepEqual(await rows(`SELECT p.oid::regprocedure::text f FROM pg_proc p WHERE p.pronamespace = 'cognition_private'::regnamespace
        AND (has_function_privilege('service_role', p.oid, 'EXECUTE') OR has_function_privilege('authenticated', p.oid, 'EXECUTE')
             OR has_function_privilege('anon', p.oid, 'EXECUTE'))`), [], 'no application role executes a cognition_private internal');
    for (const fn of ['cognition_private.erasure_step_v1(cognition_private.erasure_runs,integer)', 'cognition_private.erasure_remaining_v1(cognition_private.erasure_runs)']) {
      const src = (await one('SELECT prosrc s FROM pg_proc WHERE oid = $1::regprocedure', [fn])).s;
      for (const mark of ['erasure_understanding_revisions_v1(', 'erasure_evidence_items_v1(', 'erasure_episode_sessions_v1(', 'erasure_hearing_sessions_v1(']) {
        assert.ok(src.includes(mark), `${fn} carries ${mark}`);
      }
    }
    // INERT: nothing outside 0242's own family (and 0237's two erasure functions) reads the ledger.
    const readers = (await rows(`SELECT p.oid::regprocedure::text f FROM pg_proc p
        WHERE p.prosrc ~ 'understanding_revisions|understanding_revision_session_bounds|understanding_name_at_v1|understanding_status_at_v1|understanding_attribution_at_v1'
        ORDER BY 1`)).map((r) => r.f);
    assert.deepEqual([...readers].sort(), ['cognition_private.as_of_name_equality_v1(uuid)', 'cognition_private.bound_understanding_revision_v1()',
      'cognition_private.erasure_remaining_v1(cognition_private.erasure_runs)', 'cognition_private.erasure_step_v1(cognition_private.erasure_runs,integer)',
      'cognition_private.erasure_understanding_revisions_v1(uuid)', 'cognition_private.guard_understanding_revision_v1()', 'cognition_private.revision_head_v1(uuid)',
      'cognition_private.revision_known_at_v1(uuid,uuid,integer)', 'cognition_private.understanding_attribution_at_v1(uuid,text,uuid,uuid,integer)',
      'cognition_private.understanding_name_at_v1(uuid,uuid,uuid,integer)', 'cognition_private.understanding_status_at_v1(uuid,uuid,uuid,integer)',
      'cognition_private.validate_understanding_revision_v1()', 'server_read_understanding_as_of_v1(uuid,uuid[],uuid,integer)',
      'server_read_understanding_current_v1(uuid,uuid[])', 'server_record_understanding_revision_v1(uuid,jsonb)',
      // RE-ANCHORED by ISR-01 WP1.1 (0253): the readers are re-pointed there, by its declared list (isr-01-0253-anchor.mjs).
      ...(await readers0253Applied(rows) ? LEDGER_READERS_ADDED_0253 : []),
      // RE-ANCHORED by ISR-01 G2 (0262): the reviewed operator repair writes and reads the ledger through the person's own
      // revision path (0262's server_apply_reviewed_operator_repair_v1); declared here once 0262 is applied.
      ...((await rows("SELECT to_regprocedure('public.server_apply_reviewed_operator_repair_v1(uuid,jsonb,jsonb)') IS NOT NULL AS ok"))[0].ok
        ? ['server_apply_reviewed_operator_repair_v1(uuid,jsonb,jsonb)'] : []),
      // RE-ANCHORED by ISR-01 ARC 1 Stage 2 (0270; a declared re-anchor): the topics the interpretation reads take each topic's
      // current name and status from the ledger's own readers (0270's server_read_interpretation_topics_v1; SHADOW / ACTIVE
      // only, service_role only). No present reader is re-pointed by it.
      ...((await rows("SELECT to_regprocedure('cognition_private.interpretation_writer_v1()') IS NOT NULL AS ok"))[0].ok ? [(await holder0329(rows, 'public.server_read_interpretation_topics_v1(uuid,uuid)')).replace('public.', '')] : []),
      // RE-ANCHORED by ISR-01 ARC 1 Stage 2 (0271; a declared re-anchor): the topics a consolidation judges on take each topic's
      // current name and status from the ledger's own readers (consolidation_topics_v1, internal, behind a held claim), and
      // the reconciliation's decision reads the ledger for its stale rule (a newer re-attribution is never overwritten) and
      // writes only through the ledger's own writer. No present reader is re-pointed by either.
      ...((await rows("SELECT to_regclass('cognition_private.reconciliation_items') IS NOT NULL AS ok"))[0].ok ? ['cognition_private.consolidation_topics_v1(uuid)', 'server_decide_reconciliation_v1(uuid,uuid,uuid,jsonb)'] : []),
      // RE-ANCHORED by ISR-01 ARC 1 Stage 2 targeted semantic correction (0275, 2026-12-18; a declared re-anchor): the evidence of
      // a reconciliation item COUNTS the ledger revisions of the topics it names (a number, never content; internal, no
      // application role executes it). No present reader is re-pointed by it.
      ...((await rows("SELECT to_regprocedure('cognition_private.reconciliation_evidence_v1(cognition_private.reconciliation_items)') IS NOT NULL AS ok"))[0].ok
        ? ['cognition_private.reconciliation_evidence_v1(cognition_private.reconciliation_items)'] : []),
      // RE-ANCHORED by ISR-01 ARC 1 Stage 2 focused completion (0278, 2026-12-18; a declared re-anchor): the erasure expansion reads
      // the ledger's re-attributions to JUDGE a topic that has no founding conversation where its units are erased (ids only;
      // internal). No present reader is re-pointed by it.
      ...((await rows("SELECT to_regprocedure('public.server_establish_consolidated_topic_v1(uuid,jsonb,text,jsonb)') IS NOT NULL AS ok"))[0].ok
        ? ['cognition_private.expand_erasure_v1(cognition_private.erasure_runs)'] : []),
      // RE-ANCHORED by ISR-01 ARC 1 Stage 3 (0281, 2026-12-20; a declared re-anchor; Stage 3 contract §2.2 - §2.3): the act writer
      // writes ledger revisions through the ledger's own triggers and reads the ledger for an act's precedence (whether the
      // revision in force is the person's) and to reinstate exactly what an act took (service_role only; the two helpers
      // internal). No present reader is re-pointed by it.
      ...((await rows("SELECT to_regprocedure('public.server_record_understanding_act_v1(uuid,jsonb)') IS NOT NULL AS ok"))[0].ok
        ? ['cognition_private.act_person_decided_v1(uuid)',
          'cognition_private.act_revision_v1(uuid,uuid,text,text,text,text,uuid,uuid,text,uuid,uuid,text,uuid,uuid,uuid,uuid,text,text,text,boolean)',
          'server_record_understanding_act_v1(uuid,jsonb)',
          // rule M (contract §2.4): the merge closure and the survivor read each topic's current status (ids only; internal).
          'cognition_private.merge_closure_v1(uuid,uuid[])', 'cognition_private.merge_survivor_v1(uuid,uuid)',
          // the stewardship world read (contract §4): the topics in force, their attribution and the acts, for the STEWARDSHIP
          // role only (service_role; SHADOW / ACTIVE only). No present reader is re-pointed by it.
          'server_read_stewardship_world_v1(uuid,uuid,uuid)'] : []),
      // RE-ANCHORED by ISR-01 ARC 1 Stage 3 (0282, 2026-12-20; a declared re-anchor; Stage 3 contract §2.5): the person's
      // corrections read the ledger for ids and heads only - the basis an API act is computed against (the heads read), that a
      // proposed correction names the person's own topics in force, that a quiet note describes its act's own revision, and
      // the append-only guard's refusal. Every write goes through 0281's act writer. No present reader is re-pointed by them.
      ...((await rows("SELECT to_regprocedure('public.server_read_understanding_heads_v1(uuid,uuid[])') IS NOT NULL AS ok"))[0].ok
        ? ['cognition_private.guard_person_correction_record_v1()', 'cognition_private.record_understanding_note_v1(uuid,uuid,uuid,text,text,uuid,uuid)',
          'server_propose_pending_correction_v1(uuid,jsonb)', 'server_read_understanding_heads_v1(uuid,uuid[])'] : []),
      // RE-ANCHORED by ISR-01 ARC 1 Stage 3 contract §7 amendment 4 (0282 section 13, "World correction controls", lane D,
      // 2026-12-20; a declared re-anchor; previous pin: the 0282 list just above, ending at server_read_understanding_heads_v1):
      // the topic parts read takes the topic's current status from the ledger's own status reader (a merged or retired topic
      // offers no parts) and returns the person's own units attributed to it now (ids and their existing text; SHADOW /
      // ACTIVE only, service_role only). It writes nothing. No present reader is re-pointed by it.
      ...((await rows("SELECT to_regprocedure('public.server_read_topic_parts_v1(uuid,uuid)') IS NOT NULL AS ok"))[0].ok
        ? ['server_read_topic_parts_v1(uuid,uuid)'] : []),
      // RE-ANCHORED by ISR-01 ARC 1 Stage 3 (0284, finding F-2, with 0285's edit; 2026-12-20; a declared re-anchor, lane G;
      // previous pin: the list ended at 0282's topic parts read): TOPIC TEXT FORMAT 1 is the stewardship world read's topics,
      // names and gists exactly as that read (listed above with 0281) releases them, so it takes each topic's current status
      // and name from the ledger's own readers (understanding_status_at_v1 / understanding_name_at_v1; internal, behind the
      // service_role topic vector read and writer, SHADOW / ACTIVE only). It writes nothing. No present reader is re-pointed by it.
      ...((await rows("SELECT to_regprocedure('cognition_private.stewardship_topic_texts_v1(uuid,uuid[])') IS NOT NULL AS ok"))[0].ok
        ? ['cognition_private.stewardship_topic_texts_v1(uuid,uuid[])'] : []),
      // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 Stage 3 (0286, lane F3, the consideration memory; 2026-12-21; a declared
      // re-anchor, PO "Final PO Authorization"): the consideration writer reads the
      // ledger head of each topic it names, to record none when a head has moved (STALE). It writes no revision and re-points
      // no present reader (service_role only; STEWARDSHIP SHADOW / ACTIVE only).
      ...((await rows("SELECT to_regprocedure('public.server_record_stewardship_consideration_v1(uuid,bigint,uuid,text,uuid[],uuid[],uuid[],text)') IS NOT NULL AS ok"))[0].ok
        ? ['server_record_stewardship_consideration_v1(uuid,bigint,uuid,text,uuid[],uuid[],uuid[],text)'] : []),
      // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 2 Stage 5 (0297; declared): whether a topic's current name was made of forgotten words is asked of the
      // ledger's own name reader (a yes or no; internal). It re-points no present reader.
      ...((await rows("SELECT to_regprocedure('cognition_private.topic_name_withheld_v1(uuid,uuid)') IS NOT NULL AS ok"))[0].ok
        ? ['cognition_private.topic_name_withheld_v1(uuid,uuid)'] : []),
      // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 2 Stage 6A (0303; declared): what became of a change of topics the person asked for is told to the
      // Reply with the topics' current names (internal). It re-points no present reader.
      ...((await rows("SELECT to_regprocedure('cognition_private.topic_changes_v1(uuid,uuid)') IS NOT NULL AS ok"))[0].ok
        ? ['cognition_private.topic_changes_v1(uuid,uuid)'] : []),
      // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 2 Stage 6A (0304; declared): the settlement of a call's disagreements, as 0275's own settlement does,
      // re-bases a stale one on the revisions it now rests on (service_role only). It re-points no present reader.
      ...((await rows("SELECT to_regprocedure('public.server_settle_call_reconciliations_v1(uuid,uuid,jsonb)') IS NOT NULL AS ok"))[0].ok
        ? ['server_settle_call_reconciliations_v1(uuid,uuid,jsonb)'] : []),
      // RE-ANCHORED by R3 WP2 (0328; declared): the live map's set-based reads. A corrected relation is answered from the ledger (the person's correction,
      // or ANDEEL's own review), so the map no longer keeps what was corrected (the ledger's own fence, revision_in_view_v1, decides what is in view); the person's
      // whole world asks the ledger once which topics were ever revised, and only those are resolved one by one. They write nothing.
      ...((await rows("SELECT to_regprocedure('public.get_session_live_map_v1(uuid,integer,jsonb,uuid)') IS NOT NULL AS ok"))[0].ok
        ? ['get_my_thread_relations_v1(uuid,integer)', 'get_user_current_personal_world_v1()', 'server_read_thread_relations_v1(uuid,uuid[],uuid,integer)',
          'thread_relations_known_v1(uuid,uuid[],uuid,integer)'] : [])].sort(),
    'no present reader (Replay resolver, moment read, world, reply) is re-pointed in this slice (until 0253, by its declared list)');
    const modeReaders = (await rows(`SELECT p.oid::regprocedure::text f FROM pg_proc p WHERE p.prosrc ~ 'server_activation_mode_v1|activation_modes'
        AND p.prosrc ~ 'understanding' ORDER BY 1`)).map((r) => r.f);
    // RE-ANCHORED by ISR-01 G2 (0262): the reviewed operator repair is a second WRITER of the ledger and reads the mode as
    // the person's writer does; still no projection reads one.
    const repair0262 = (await rows("SELECT to_regprocedure('public.server_apply_reviewed_operator_repair_v1(uuid,jsonb,jsonb)') IS NOT NULL AS ok"))[0].ok;
    // RE-ANCHORED by ISR-01 ARC 1 Stage 2 (0270; a declared re-anchor): the topics the interpretation reads are the new path's
    // INPUT, not a projection of the product - supplied only while the interpretation runs (SHADOW / ACTIVE), exactly as
    // 0239's unit hearing is. The product's projections (current / as-of, Replay, world, reply) still read no mode.
    const topics0270 = (await rows("SELECT to_regprocedure('cognition_private.interpretation_writer_v1()') IS NOT NULL AS ok"))[0].ok;
    const establishment0278 = (await rows("SELECT to_regprocedure('public.server_establish_consolidated_topic_v1(uuid,jsonb,text,jsonb)') IS NOT NULL AS ok"))[0].ok;
    if (establishment0278) {
      const [src] = await rows("SELECT prosrc s FROM pg_proc WHERE oid = 'public.server_establish_consolidated_topic_v1(uuid,jsonb,text,jsonb)'::regprocedure");
      assert.match(src.s, /cognition_private\.record_grounded_revision_v1\(/u, '0278 establishment writes the ledger through the grounded revision');
      assert.match(src.s, /server_activation_mode_v1\(p_user_id, 'CONSOLIDATION'\)/u, '0278 establishment reads the CONSOLIDATION mode (its writer gate)');
    }
    assert.deepEqual(modeReaders, [
      // RE-ANCHORED by ISR-01 ARC 1 Stage 2 targeted semantic correction (0275, 2026-12-18; a declared re-anchor): the
      // reconsideration of a reconciliation item reads the RECONCILIATION mode (it acts only when ACTIVE) and counts ledger
      // revisions as evidence; it writes no revision and is no projection.
      ...((await rows("SELECT to_regprocedure('cognition_private.reconsider_reconciliation_v1(uuid,uuid,uuid[],boolean)') IS NOT NULL AS ok"))[0].ok
        ? ['cognition_private.reconsider_reconciliation_v1(uuid,uuid,uuid[],boolean)'] : []),
      // RE-ANCHORED by ISR-01 ARC 1 Stage 2 corrective completion (0272; a declared re-anchor): the grounded revision is a
      // WRITER of the ledger (an evidence item, its statement and the revision, all or none, through 0242's own writer) and
      // reads the mode only to record its refusal as that writer does; still no projection reads one.
      ...((await rows("SELECT to_regprocedure('cognition_private.record_grounded_revision_v1(uuid,jsonb,text,jsonb)') IS NOT NULL AS ok"))[0].ok
        ? ['cognition_private.record_grounded_revision_v1(uuid,jsonb,text,jsonb)'] : []),
      ...(repair0262 ? ['server_apply_reviewed_operator_repair_v1(uuid,jsonb,jsonb)'] : []),
      // RE-ANCHORED by ISR-01 ARC 1 Stage 2 (0271; a declared re-anchor): the reconciliation's decision is a WRITER of the ledger
      // (through 0242's own writer) and reads the RECONCILIATION mode as that writer does; still no projection reads one.
      ...((await rows("SELECT to_regclass('cognition_private.reconciliation_items') IS NOT NULL AS ok"))[0].ok ? ['server_decide_reconciliation_v1(uuid,uuid,uuid,jsonb)'] : []),
      // RE-ANCHORED by ISR-01 ARC 1 Stage 2 Final Concurrency Integrity Correction (0278, 2026-12-19; a declared re-anchor):
      // the consolidated establishment is a WRITER of the ledger (its founding revisions through 0272's grounded revision,
      // checked below) and reads the CONSOLIDATION mode only to refuse when LEGACY. It always was; the census's textual test
      // found it once its body named the understanding ledger. Still no projection reads a mode.
      ...(establishment0278 ? ['server_establish_consolidated_topic_v1(uuid,jsonb,text,jsonb)'] : []),
      ...(topics0270 ? [(await holder0329(rows, 'public.server_read_interpretation_topics_v1(uuid,uuid)')).replace('public.', '')] : []),
      // RE-ANCHORED by ISR-01 ARC 1 Stage 3 (0281, 2026-12-20; a declared re-anchor): the act writer is a WRITER of the ledger
      // (through the ledger's own triggers) and reads the STEWARDSHIP mode as 0242's writer does; still no projection reads one.
      // Its world read is the stewardship's INPUT (as 0270's topics are the interpretation's), supplied only while STEWARDSHIP
      // is SHADOW / ACTIVE; the product's projections still read no mode.
      ...((await rows("SELECT to_regprocedure('public.server_record_understanding_act_v1(uuid,jsonb)') IS NOT NULL AS ok"))[0].ok
        ? ['server_read_stewardship_world_v1(uuid,uuid,uuid)'] : []),
      // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 Stage 3 (0286, lane F3, 2026-12-21; a declared re-anchor, PO "Final PO
      // Authorization"): the consideration writer reads the STEWARDSHIP mode to refuse unless SHADOW / ACTIVE, as the act
      // writer does; it records the stewardship's own content-free memory, not a projection. Still no projection reads a mode.
      ...((await rows("SELECT to_regprocedure('public.server_record_stewardship_consideration_v1(uuid,bigint,uuid,text,uuid[],uuid[],uuid[],text)') IS NOT NULL AS ok"))[0].ok
        ? ['server_record_stewardship_consideration_v1(uuid,bigint,uuid,text,uuid[],uuid[],uuid[],text)'] : []),
      ...((await rows("SELECT to_regprocedure('public.server_record_understanding_act_v1(uuid,jsonb)') IS NOT NULL AS ok"))[0].ok
        ? ['server_record_understanding_act_v1(uuid,jsonb)'] : []),
      'server_record_understanding_revision_v1(uuid,jsonb)'], 'only the writers read a mode; the projections never do (§9.3)');
  });
}

// ------------------------------------------------------------------------------------------------------------- L1, H1
async function legacyAndEquality(report) {
  await report.section('L1 LEGACY (every person today): NOT_ACTIVE, nothing written, nothing recorded', async () => {
    const u = await person();
    const s = await newSession(u);
    const [unit] = await units(u, s, 1);
    const t = await topic(u, unit, { wording: 'كلمة' });
    for (const author of ['INTERPRETATION', 'RECONCILIATION', 'CONSOLIDATION', 'STEWARDSHIP', 'PERSON', 'OPERATOR']) {
      const r = await revise(u, { author, threadId: t.id, nameText: 'اسم' });
      assert.deepEqual([r.outcome, r.revision_id], ['NOT_ACTIVE', null], `${author}: LEGACY writes nothing`);
    }
    assert.equal(await ledger('user_id = $1', [u]), 0);
    assert.deepEqual(await decisions(u), [], 'no decision record either');
  });

  await report.section('H1 A1-H1 PRECONDITION: the as-of name equals resolve_thread_name_at_v1 at every (topic, Session, position) of a LEGACY person', async () => {
    const u = await person();
    const s1 = await newSession(u);
    const us1 = await units(u, s1, 3);
    const tWording = await topic(u, us1[1], { wording: 'كلمة   أولى' });
    const tFirst = await topic(u, us1[0], { wording: 'كلمة ثانية', firstName: 'اسم أول' });
    const tRenamed = await topic(u, us1[2], { firstName: 'اسم قنديل' });
    const tNone = await topic(u, us1[0]);
    await rename(u, tRenamed.id, 'اسم الشخص');        // bounded in s1 at its head (3)
    await units(u, s1, 2);                              // s1 positions 4, 5 know it
    const s2 = await newSession(u);                     // begun after the rename: known from its start (BASELINE)
    await units(u, s2, 2);
    const r = await equality(u);
    assert.equal(r.checked, 4 * (5 + 2), 'every topic x every Session x every position');
    assert.deepEqual([r.mismatched, r.revised], [0, 0], 'the ledger is empty and the projection equals the resolver everywhere');
    // Spot checks of the sources the grid crosses (the comparison is not vacuous).
    assert.deepEqual(await nameAt(u, tRenamed.id, s1, 3), { name_text: 'اسم قنديل', name_source: 'QANDEEL_NAME', evidence: 'ESTABLISHMENT_JUDGEMENT' });
    assert.deepEqual(await nameAt(u, tRenamed.id, s1, 4), { name_text: 'اسم الشخص', name_source: 'USER_ALIAS', evidence: 'BOUND' });
    assert.deepEqual(await nameAt(u, tRenamed.id, s2, 1), { name_text: 'اسم الشخص', name_source: 'USER_ALIAS', evidence: 'BASELINE' });
    assert.deepEqual(await nameAt(u, tWording.id, s1, 1), { name_text: null, name_source: 'NONE', evidence: 'NONE' }, 'before establishment');
    assert.deepEqual(await nameAt(u, tWording.id, s1, 2), { name_text: 'كلمة أولى', name_source: 'GROUNDING_WORDING', evidence: 'GROUNDING_RESOLUTION' });
    assert.equal((await nameAt(u, tFirst.id, s2, 1)).name_source, 'QANDEEL_NAME', 'QANDEEL\'s first name precedes the wording');
    assert.deepEqual(await nameAt(u, tNone.id, s1, 5), await resolverAt(u, tNone.id, s1, 5));
  });
}

// ------------------------------------------------------------------------------------------------------------- M1, A1
async function modesAndLedger(report) {
  await report.section('M1 modes: HELD owes, SHADOW records the verdict only, ACTIVE applies - one content-free record each', async () => {
    const u = await person();
    const s = await newSession(u);
    const [unit] = await units(u, s, 1);
    const t = await topic(u, unit, { wording: 'كلمة' });
    assert.equal(await setMode(u, 'HELD', 'STEWARDSHIP'), 'CHANGED');
    assert.equal((await revise(u, { threadId: t.id, nameText: 'اسم' })).outcome, 'HELD_OWED');
    assert.equal(await setMode(u, 'SHADOW', 'STEWARDSHIP'), 'CHANGED');
    assert.equal((await revise(u, { threadId: t.id, nameText: 'اسم' })).outcome, 'SHADOW_ONLY');
    const rejected = await revise(u, { threadId: t.id, nameText: 'اسم', basisRevisionId: randomUUID() });
    assert.deepEqual([rejected.outcome, rejected.reason_code], ['REJECTED', 'REVISION_BASIS_STALE'], 'SHADOW computes the full verdict');
    assert.deepEqual([await ledger('user_id = $1', [u]), await bounds('user_id = $1', [u])], [0, 0], 'nothing of HELD or SHADOW remains');
    assert.equal(await setMode(u, 'ACTIVE', 'STEWARDSHIP'), 'CHANGED');
    const applied = await revise(u, { threadId: t.id, nameText: 'اسم' });
    assert.equal(applied.outcome, 'APPLIED');
    assert.equal(await ledger('id = $1', [applied.revision_id]), 1);
    assert.deepEqual(await decisions(u), [
      { mode: 'HELD', outcome: 'HELD_OWED', reason_code: null, responsibility: 'STEWARDSHIP' },
      { mode: 'SHADOW', outcome: 'SHADOW_ONLY', reason_code: null, responsibility: 'STEWARDSHIP' },
      { mode: 'SHADOW', outcome: 'REJECTED', reason_code: 'REVISION_BASIS_STALE', responsibility: 'STEWARDSHIP' },
      { mode: 'ACTIVE', outcome: 'APPLIED', reason_code: null, responsibility: 'STEWARDSHIP' }]);
  });

  await report.section('A1 append-only ledger: supersession against the head only (CA-01 item 8), current = latest in force, never edited', async () => {
    const u = await activePerson();
    const s = await newSession(u);
    const [unit] = await units(u, s, 1);
    const t = await topic(u, unit, { firstName: 'اسم أول' });
    const r1 = await revise(u, { threadId: t.id, nameText: 'اسم ثان' });
    assert.equal(r1.outcome, 'APPLIED');
    const stale = await revise(u, { threadId: t.id, nameText: 'اسم قديم' });
    assert.deepEqual([stale.outcome, stale.reason_code], ['REJECTED', 'REVISION_BASIS_STALE'], 'computed against no revision: refused');
    const r2 = await revise(u, { threadId: t.id, nameText: 'اسم ثالث', basisRevisionId: r1.revision_id });
    assert.equal(r2.outcome, 'APPLIED');
    assert.equal((await one('SELECT supersedes_revision_id s FROM cognition_private.understanding_revisions WHERE id = $1', [r2.revision_id])).s, r1.revision_id);
    assert.deepEqual(await nameAt(u, t.id, null, null), { name_text: 'اسم ثالث', name_source: 'QANDEEL_NAME_REVISION', evidence: 'WORLD' });
    const [current] = await server('SELECT * FROM public.server_read_understanding_current_v1($1, $2)', [u, [t.id]]);
    assert.deepEqual([current.name_text, current.status, current.revision_count], ['اسم ثالث', 'ACTIVE', 2]);
    await assert.rejects(q('UPDATE cognition_private.understanding_revisions SET reason_code = \'X_Y_Z\' WHERE id = $1', [r1.revision_id]),
      (e) => e.code === '55000' && /APPEND_ONLY/u.test(e.message), 'an update is refused to the owner');
    await assert.rejects(q('DELETE FROM cognition_private.understanding_revisions WHERE id = $1', [r1.revision_id]),
      (e) => e.code === '55000' && /APPEND_ONLY/u.test(e.message), 'a delete is refused to the owner');
    await assert.rejects(q('DELETE FROM cognition_private.understanding_revision_session_bounds WHERE revision_id = $1', [r1.revision_id]),
      (e) => e.code === '55000', 'a bound is never removed alone');
    const id = r2.revision_id;
    const replay = (await server('SELECT * FROM public.server_record_understanding_revision_v1($1, $2::jsonb)', [u, JSON.stringify({
      revisionId: id, kind: 'NAME', author: 'STEWARDSHIP', reasonCode: 'VERIFY_0242', basisRevisionId: r1.revision_id, threadId: t.id, nameText: 'اسم ثالث' })]))[0];
    assert.deepEqual([replay.outcome, replay.revision_id], ['APPLIED', id], 'a replayed id answers as recorded');
    const other = await activePerson();
    const conflict = (await server('SELECT * FROM public.server_record_understanding_revision_v1($1, $2::jsonb)', [other, JSON.stringify({
      revisionId: id, kind: 'NAME', author: 'STEWARDSHIP', reasonCode: 'VERIFY_0242', basisRevisionId: null, threadId: t.id, nameText: 'x' })]))[0];
    assert.equal(conflict.outcome, 'REVISION_CONFLICT');
    const foreign = await revise(other, { threadId: t.id, nameText: 'اسم' });
    assert.deepEqual([foreign.outcome, foreign.reason_code], ['REJECTED', 'REVISION_SUBJECT_NOT_THE_PERSONS'], 'another person\'s topic');
    const shape = await revise(u, { kind: 'RELATION', threadId: t.id, basisRevisionId: r2.revision_id });
    assert.deepEqual([shape.outcome, shape.reason_code], ['REJECTED', 'REVISION_MALFORMED'], 'a relation without its other topic');
    const noEvidence = await revise(u, { author: 'INTERPRETATION', threadId: t.id, nameText: 'اسم', basisRevisionId: r2.revision_id });
    assert.deepEqual([noEvidence.outcome, noEvidence.reason_code], ['REJECTED', 'REVISION_MALFORMED'], 'a responsibility\'s revision rests on evidence (CA-01 item 2)');
    await assert.rejects(revise(u, { threadId: t.id, text: 'free text' }), (e) => e.code === '22023', 'no field can carry free text');
    assert.equal(await ledger('thread_id = $1', [t.id]), 2);
  });
}

// ------------------------------------------------------------------------------------------------------------------- T1
async function temporal(report) {
  await report.section('T1 temporal position and NO HINDSIGHT (A1-H2): bounded per Session, at once in the world, same-position in-Session', async () => {
    const u = await activePerson();
    const s1 = await newSession(u);
    const us1 = await units(u, s1, 3);
    const s2 = await newSession(u);
    const us2 = await units(u, s2, 2);
    const t = await topic(u, us1[0], { firstName: 'اسم أول' });
    // Out-of-Session (stewardship): s1's head is 3, s2's is 2.
    const r1 = await revise(u, { threadId: t.id, nameText: 'اسم مصحح' });
    assert.equal(r1.outcome, 'APPLIED');
    assert.deepEqual(await rows('SELECT session_id, known_sp, same_position FROM cognition_private.understanding_revision_session_bounds WHERE revision_id = $1 ORDER BY known_sp',
      [r1.revision_id]), [{ session_id: s2, known_sp: 2, same_position: false }, { session_id: s1, known_sp: 3, same_position: false }].sort((x, y) => x.known_sp - y.known_sp));
    for (const p of [1, 2, 3]) assert.equal((await nameAt(u, t.id, s1, p)).name_text, 'اسم أول', `s1 @${p}: unchanged (no hindsight)`);
    assert.equal((await nameAt(u, t.id, null, null)).name_text, 'اسم مصحح', 'the world shows it at once');
    await units(u, s1, 1);
    assert.deepEqual(await nameAt(u, t.id, s1, 4), { name_text: 'اسم مصحح', name_source: 'QANDEEL_NAME_REVISION', evidence: 'BOUND' }, 'known after the bound');
    const s3 = await newSession(u);
    await units(u, s3, 1);
    assert.deepEqual(await nameAt(u, t.id, s3, 1), { name_text: 'اسم مصحح', name_source: 'QANDEEL_NAME_REVISION', evidence: 'LATER_SESSION' }, 'a later Session knows it from its start');
    // In-Session: anchored at s2's head (2) whatever position the writer would name; same-position event.
    const ev = await evidence(u, us2[1]);
    const r2 = await revise(u, { author: 'INTERPRETATION', threadId: t.id, nameText: 'اسم جلسة', basisRevisionId: r1.revision_id, sessionId: s2,
      sourceCuId: us2[1].id, evidenceItemId: ev, promptVersion: 'probe-v1', model: 'probe-model', reasoningEffort: 'low' });
    assert.equal(r2.outcome, 'APPLIED');
    assert.equal((await one('SELECT anchor_sp FROM cognition_private.understanding_revisions WHERE id = $1', [r2.revision_id])).anchor_sp, 2);
    assert.equal((await nameAt(u, t.id, s2, 1)).name_text, 'اسم أول', 's2 @1: before the anchor, unchanged');
    assert.deepEqual(await nameAt(u, t.id, s2, 2), { name_text: 'اسم جلسة', name_source: 'QANDEEL_NAME_REVISION', evidence: 'SAME_POSITION' });
    assert.equal((await nameAt(u, t.id, s1, 4)).name_text, 'اسم مصحح', 's1 @4: the in-Session revision is bounded at s1\'s head (4)');
    await units(u, s1, 1);
    assert.equal((await nameAt(u, t.id, s1, 5)).name_text, 'اسم جلسة');
    // The whole grid: wherever no revision is known, the as-of name is the resolver's - no later knowledge in the past.
    const r = await equality(u);
    assert.ok(r.revised > 0 && r.checked > 0, 'both kinds of position exist');
    assert.equal(r.mismatched, 0, 'A1-H2: no revision is visible before its instant');
    // The as-of reader (the owner's Replay) and its read filter.
    const [asOf] = await server('SELECT * FROM public.server_read_understanding_as_of_v1($1, $2, $3, $4)', [u, [t.id], s1, 2]);
    assert.deepEqual([asOf.name_text, asOf.status], ['اسم أول', 'ACTIVE']);
  });
}

// ------------------------------------------------------------------------------------------------------------------- K1
async function mergeRetire(report) {
  await report.section('K1 merge (IDENTITY evidence), retirement, exact reinstatement; identity rows kept; the past unchanged', async () => {
    const u = await activePerson();
    const s = await newSession(u);
    const us = await units(u, s, 2);
    const a1 = await topic(u, us[0], { wording: 'أ' });
    const b1 = await topic(u, us[1], { wording: 'ب' });
    const knowledge = await evidence(u, us[1], 'KNOWLEDGE');
    const weak = await revise(u, { kind: 'MERGE', author: 'RECONCILIATION', threadId: b1.id, relatedThreadId: a1.id, evidenceItemId: knowledge });
    assert.deepEqual([weak.outcome, weak.reason_code], ['REJECTED', 'REVISION_MERGE_WITHOUT_IDENTITY_EVIDENCE'], 'relatedness never suffices (CA-01 item 4)');
    const identity = await evidence(u, us[1]);
    const merge = await revise(u, { kind: 'MERGE', author: 'RECONCILIATION', threadId: b1.id, relatedThreadId: a1.id, evidenceItemId: identity });
    assert.equal(merge.outcome, 'APPLIED');
    assert.deepEqual({ ...(await statusAt(u, b1.id)) }, { status: 'MERGED', merged_into_thread_id: a1.id, status_revision_id: merge.revision_id });
    assert.equal((await statusAt(u, b1.id, s, 2)).status, 'ACTIVE', 'Replay before the merge still shows the topic in force');
    assert.equal(Number((await one('SELECT count(*) n FROM public.conversation_threads WHERE id = $1', [b1.id])).n), 1, 'the identity row is kept (CA-01 item 5)');
    const retire = await revise(u, { kind: 'RETIREMENT', threadId: b1.id, basisRevisionId: merge.revision_id });
    assert.deepEqual([retire.outcome, retire.reason_code], ['REJECTED', 'REVISION_TOPIC_NOT_IN_FORCE']);
    const back = await revise(u, { kind: 'REINSTATEMENT', threadId: b1.id, reinstatesRevisionId: merge.revision_id, basisRevisionId: merge.revision_id });
    assert.equal(back.outcome, 'APPLIED');
    assert.deepEqual([(await statusAt(u, b1.id)).status, (await statusAt(u, b1.id)).merged_into_thread_id], ['ACTIVE', null], 'restored exactly');
    const again = await revise(u, { kind: 'REINSTATEMENT', threadId: b1.id, reinstatesRevisionId: merge.revision_id, basisRevisionId: back.revision_id });
    assert.deepEqual([again.outcome, again.reason_code], ['REJECTED', 'REVISION_REINSTATEMENT_NOT_IN_FORCE'], 'only the one in force');
    const gone = await revise(u, { kind: 'RETIREMENT', threadId: a1.id });
    assert.equal(gone.outcome, 'APPLIED');
    const [current] = await server('SELECT * FROM public.server_read_understanding_current_v1($1, $2)', [u, [a1.id]]);
    assert.equal(current.status, 'RETIRED', 'not drawn in the current world');
  });
}

// ------------------------------------------------------------------------------------------------------- F1, R1, R2
async function fences(report) {
  await installText();
  await report.section('F1 fences: paused - not recorded; deleted topic - discarded, never read; withdrawn - current answers nothing', async () => {
    const u = await activePerson();
    const s = await newSession(u);
    const [unit] = await units(u, s, 1);
    const t = await topic(u, unit, { wording: 'كلمة' });
    const t2 = await topic(u, unit, { wording: 'كلمة أخرى' });
    assert.equal((await command('server_pause_cognitive_analysis_v1', u)).rows[0].outcome, 'PAUSED');
    assert.equal((await revise(u, { threadId: t.id, nameText: 'اسم' })).outcome, 'SKIPPED_NOT_PERMITTED');
    assert.equal((await command('server_resume_cognitive_analysis_v1', u)).rows[0].outcome, 'RESUMED');
    assert.equal((await revise(u, { threadId: t2.id, nameText: 'اسم' })).outcome, 'APPLIED');
    assert.equal(await suppress(u, 'THREAD', [t.id]), 'SUPPRESSED');
    assert.equal((await revise(u, { threadId: t.id, nameText: 'اسم' })).outcome, 'DISCARDED_SUPPRESSED');
    await refusedDirect(`INSERT INTO cognition_private.understanding_revisions (id, user_id, revision_kind, author, reason_code, thread_id, name_text)
        VALUES (gen_random_uuid(), $1, 'NAME', 'PERSON', 'VERIFY_0242', $2, 'x')`, [u, t.id], (e) => e.code === 'PT409' && e.message === 'COGNITION_KNOWLEDGE_DISCARDED', 'a direct insert is refused too (0268: the fence controlled PT409)');
    const current = await server('SELECT * FROM public.server_read_understanding_current_v1($1, $2)', [u, [t.id, t2.id]]);
    assert.deepEqual(current.map((r) => r.thread_id), [t2.id], 'the deleted topic is never read');
    const asOf = await server('SELECT * FROM public.server_read_understanding_as_of_v1($1, $2, $3, 1)', [u, [t.id, t2.id], s]);
    assert.deepEqual(asOf.map((r) => r.thread_id), [t2.id], 'nor in Replay');
    assert.equal((await command('server_withdraw_cognitive_consent_v1', u)).rows[0].outcome, 'WITHDRAWN');
    assert.deepEqual(await server('SELECT * FROM public.server_read_understanding_current_v1($1, $2)', [u, [t2.id]]), [], 'withdrawn: no use');
    assert.equal((await server('SELECT * FROM public.server_read_understanding_as_of_v1($1, $2, $3, 1)', [u, [t2.id], s])).length, 1,
      'the owner\'s own Replay still answers (marks only)');
  });

  await report.section('R1 RACE command-first: the revision waits for the deletion\'s transaction, then records nothing', async () => {
    const u = await activePerson();
    const s = await newSession(u);
    const [unit] = await units(u, s, 1);
    const t = await topic(u, unit, { wording: 'كلمة' });
    await b.query('BEGIN');
    try {
      assert.equal(await suppress(u, 'THREAD', [t.id]), 'SUPPRESSED');
      const pending = revise(u, { threadId: t.id, nameText: 'اسم' }, c);
      assert.ok(await waitsOnLock(c), 'the writer waits on the person\'s lock');
      await b.query('COMMIT');
      assert.equal((await pending).outcome, 'DISCARDED_SUPPRESSED');
    } finally { await b.query('ROLLBACK').catch(() => undefined); }
    assert.equal(await ledger('thread_id = $1', [t.id]), 0);
  });

  await report.section('R2 RACE writer-first: the deletion waits for the revision; then it is never read and 0237 erases it', async () => {
    const u = await activePerson();
    const s = await newSession(u);
    const [unit] = await units(u, s, 1);
    const t = await topic(u, unit, { wording: 'كلمة' });
    await c.query('BEGIN');
    let pending = null;
    try {
      assert.equal((await revise(u, { threadId: t.id, nameText: 'اسم' }, c)).outcome, 'APPLIED');
      pending = suppress(u, 'THREAD', [t.id]);
      assert.ok(await waitsOnLock(b), 'the deletion waits on the revision\'s transaction');
      await c.query('COMMIT');
    } finally { await c.query('ROLLBACK').catch(() => undefined); }
    assert.equal(await pending, 'SUPPRESSED');
    assert.equal(await ledger('thread_id = $1', [t.id]), 1, 'committed before the command');
    assert.deepEqual(await server('SELECT * FROM public.server_read_understanding_current_v1($1, $2)', [u, [t.id]]), []);
    assert.equal((await toEnd(await runOf(u, 'THREAD', t.id))).outcome, 'ERASED');
    assert.equal(await ledger('thread_id = $1', [t.id]), 0, 'and erased with the topic');
  });
}

// -------------------------------------------------------------------------------------------------------- X1, X2, X3
async function coexistence(report) {
  await report.section('X1 0237 topic deletion erases its revisions (either side of a relation) and their bounds; nothing returns', async () => {
    const u = await activePerson();
    const s = await newSession(u);
    const [unit] = await units(u, s, 1);
    const t = await topic(u, unit, { wording: 'أ' });
    const other = await topic(u, unit, { wording: 'ب' });
    const own = await revise(u, { threadId: t.id, nameText: 'اسم' });
    const rel = await revise(u, { kind: 'RELATION', threadId: other.id, relatedThreadId: t.id, relation: 'RELATED' });
    const kept = await revise(u, { threadId: other.id, nameText: 'اسم آخر', basisRevisionId: rel.revision_id });
    assert.deepEqual([own.outcome, rel.outcome, kept.outcome], ['APPLIED', 'APPLIED', 'APPLIED']);
    assert.equal(await suppress(u, 'THREAD', [t.id]), 'SUPPRESSED');
    const run = await runOf(u, 'THREAD', t.id);
    assert.equal((await toEnd(run)).outcome, 'ERASED');
    assert.deepEqual([await ledger('id = $1', [own.revision_id]), await ledger('id = $1', [rel.revision_id])], [0, 0], 'erased (the relation names it)');
    assert.equal(await bounds('revision_id = ANY ($1)', [[own.revision_id, rel.revision_id]]), 0, 'with their bounds');
    // The later revision of the other topic superseded the erased relation but rests on nothing erased: KEPT, its pointer a
    // content-free dangling id; the topic's head is the newest surviving revision.
    assert.equal(await ledger('id = $1', [kept.revision_id]), 1, 'a later revision of a kept topic is kept');
    assert.ok(await bounds('revision_id = $1', [kept.revision_id]) > 0, 'with its bounds');
    assert.equal(Number((await one('SELECT count(*) n FROM cognition_private.erasure_understanding_revisions_v1($1)', [run])).n), 0, 'no residue');
    assert.equal((await revise(u, { threadId: other.id, nameText: 'اسم', basisRevisionId: kept.revision_id })).outcome, 'APPLIED', 'the other topic carries on');
  });

  await report.section('X2 0237 conversation deletion (voice, BLOCKED): the revisions anchored in it are erased in step 1; the other conversation keeps its own', async () => {
    const u = await activePerson();
    const home = await newSession(u);
    const [hu] = await units(u, home, 1);
    const t = await topic(u, hu, { wording: 'كلمة' });
    const voice = await newSession(u);
    const [vu] = await units(u, voice, 1, { voice: true });
    const ev = await evidence(u, vu);
    const anchored = await revise(u, { author: 'INTERPRETATION', threadId: t.id, nameText: 'اسم صوتي', sessionId: voice, sourceCuId: vu.id, evidenceItemId: ev });
    assert.equal(anchored.outcome, 'APPLIED');
    const evHome = await evidence(u, hu);
    const homeRev = await revise(u, { author: 'INTERPRETATION', kind: 'GIST', threadId: t.id, basisRevisionId: anchored.revision_id, sessionId: home,
      sourceCuId: hu.id, evidenceItemId: evHome });
    assert.equal(homeRev.outcome, 'APPLIED');
    assert.equal(await suppress(u, 'SESSION', [voice]), 'SUPPRESSED');
    const end = await toEnd(await runOf(u, 'SESSION', voice));
    // DECLARED RE-ANCHOR (ISR-01 s1f, 0246, isr-01-0246-anchor.mjs): with 0246 the conversation's reach erases a voice
    // conversation with no live call (ERASED, §4.4 row 2 / §4.6 s.8); the step this scenario proves still erases its own rows
    // (N4 keeps the voice-held path and proves it). Every other assertion is unchanged.
    const want = voiceDeletionEnd0246(await replayErasure0246Applied(rows));
    assert.equal(end.outcome, want.outcome, 'the voice evidence stays with the voice module - or, with 0246, is erased with the conversation');
    assert.equal(await ledger('id = $1', [anchored.revision_id]), 0, 'the revision anchored in the deleted conversation is erased inside the gate');
    assert.equal(await ledger('id = $1', [homeRev.revision_id]), 1, 'the later revision from the other conversation is kept');
    assert.equal(Number((await one('SELECT count(*) n FROM public.conversation_sessions WHERE id = $1', [voice])).n), want.stays, 'BLOCKED: the session row stays (with 0246: ERASED, it is gone)');
    assert.equal((await revise(u, { author: 'INTERPRETATION', threadId: t.id, nameText: 'اسم', sessionId: voice, evidenceItemId: evHome })).outcome,
      'DISCARDED_SUPPRESSED', 'nothing is anchored in it again');
  });

  await report.section('X3 the 30-day consent erasure erases the whole ledger', async () => {
    const u = await activePerson();
    const s = await newSession(u);
    const [unit] = await units(u, s, 1);
    const t = await topic(u, unit, { wording: 'كلمة' });
    assert.equal((await revise(u, { threadId: t.id, nameText: 'اسم' })).outcome, 'APPLIED');
    assert.equal((await command('server_withdraw_cognitive_consent_v1', u)).rows[0].outcome, 'WITHDRAWN');
    await q('BEGIN');
    await q("SET LOCAL session_replication_role = 'replica'");
    await q("UPDATE cognition_private.consent_heads SET withdrawn_at = withdrawn_at - interval '31 days', erase_due_at = withdrawn_at - interval '1 day' WHERE user_id = $1", [u]);
    await q('COMMIT');
    await server('SELECT * FROM public.server_claim_cognitive_erasures_v1(500)');
    const run = (await one("SELECT id FROM cognition_private.erasure_runs WHERE user_id = $1 AND origin = 'CONSENT_ERASURE'", [u]))?.id;
    assert.ok(run, 'the due withdrawal is scheduled');
    assert.equal((await toEnd(run)).outcome, 'ERASED');
    assert.deepEqual([await ledger('user_id = $1', [u]), await bounds('user_id = $1', [u])], [0, 0]);
  });
}

// ------------------------------------------------------------------------------------------------------- negative controls
async function controls(report) {
  await report.section('N1 NEGATIVE CONTROL: without the basis check a stale result supersedes a newer revision', async () => {
    const u = await activePerson();
    const s = await newSession(u);
    const [unit] = await units(u, s, 1);
    const t = await topic(u, unit, { wording: 'كلمة' });
    assert.equal((await revise(u, { threadId: t.id, nameText: 'اسم' })).outcome, 'APPLIED');
    await q('BEGIN');
    try {
      await rewrite('cognition_private.validate_understanding_revision_v1()', "    PERFORM cognition_private.revision_refuse_v1('REVISION_BASIS_STALE');\n", '');
      await q(`INSERT INTO cognition_private.understanding_revisions (id, user_id, revision_kind, author, reason_code, thread_id, name_text)
               VALUES (gen_random_uuid(), $1, 'NAME', 'PERSON', 'VERIFY_0242', $2, 'قديم')`, [u, t.id]);
      assert.equal(await ledger('thread_id = $1', [t.id]), 2, 'weakened: the stale result is recorded');
    } finally { await q('ROLLBACK'); }
    assert.deepEqual([(await revise(u, { threadId: t.id, nameText: 'قديم' })).reason_code], ['REVISION_BASIS_STALE'], 'with it, refused');
  });

  await report.section('N2 NEGATIVE CONTROL: without the Session bound a revision is visible in the past (hindsight)', async () => {
    const u = await activePerson();
    const s = await newSession(u);
    const us = await units(u, s, 2);
    const t = await topic(u, us[0], { firstName: 'اسم أول' });
    assert.equal((await revise(u, { threadId: t.id, nameText: 'لاحق' })).outcome, 'APPLIED');
    assert.equal((await equality(u)).mismatched, 0);
    await q('BEGIN');
    try {
      await rewrite('cognition_private.revision_known_at_v1(uuid,uuid,integer)', 'AND (b.known_sp IS NULL OR p_sp > b.known_sp)', '');
      assert.equal((await nameAt(u, t.id, s, 1)).name_text, 'لاحق', 'weakened: later knowledge appears at position 1');
      const r = await equality(u);
      assert.ok(r.revised > 0 && r.checked === 0, 'the grid sees the revision everywhere - T1\'s per-position check fails');
    } finally { await q('ROLLBACK'); }
    assert.equal((await nameAt(u, t.id, s, 1)).name_text, 'اسم أول');
  });

  await report.section('N3 NEGATIVE CONTROL: without the write fence a paused person\'s revision is recorded', async () => {
    const u = await activePerson();
    const s = await newSession(u);
    const [unit] = await units(u, s, 1);
    const t = await topic(u, unit, { wording: 'كلمة' });
    assert.equal((await command('server_pause_cognitive_analysis_v1', u)).rows[0].outcome, 'PAUSED');
    await q('BEGIN');
    try {
      await q('DROP TRIGGER understanding_revisions_cognition_fence ON cognition_private.understanding_revisions');
      await q('SET ROLE service_role');
      const [r] = (await q('SELECT * FROM public.server_record_understanding_revision_v1($1, $2::jsonb)', [u, JSON.stringify({ revisionId: randomUUID(),
        kind: 'NAME', author: 'OPERATOR', reasonCode: 'VERIFY_0242', basisRevisionId: null, threadId: t.id, nameText: 'اسم' })])).rows;
      await q('RESET ROLE');
      assert.equal(r.outcome, 'APPLIED', `weakened: the paused person's revision is recorded (${r.outcome} ${r.reason_code})`);
    } finally { await q('ROLLBACK'); }
    assert.equal((await revise(u, { threadId: t.id, nameText: 'اسم' })).outcome, 'SKIPPED_NOT_PERMITTED', 'with the fence, nothing');
  });

  await report.section('N4 NEGATIVE CONTROL: 0237 without 0242\'s edits leaves a BLOCKED conversation\'s revision standing', async () => {
    const u = await activePerson();
    const home = await newSession(u);
    const [hu] = await units(u, home, 1);
    const t = await topic(u, hu, { wording: 'كلمة' });
    const voice = await newSession(u);
    const [vu] = await units(u, voice, 1, { voice: true });
    const ev = await evidence(u, hu);
    const r = await revise(u, { author: 'INTERPRETATION', threadId: t.id, nameText: 'اسم', sessionId: voice, sourceCuId: vu.id, evidenceItemId: ev });
    assert.equal(r.outcome, 'APPLIED');
    assert.equal(await suppress(u, 'SESSION', [voice]), 'SUPPRESSED');
    const run = await runOf(u, 'SESSION', voice);
    await q('BEGIN');
    try {
      await rewrite('cognition_private.erasure_step_v1(cognition_private.erasure_runs,integer)',
        `    n := n + cognition_private.erase_where_v1('cognition_private.understanding_revisions',`, `    n := n + 0 * cognition_private.erase_where_v1('cognition_private.understanding_revisions', 'false') + 0 * length(`);
      await rewrite('cognition_private.erasure_remaining_v1(cognition_private.erasure_runs)',
        '      OR EXISTS (SELECT 1 FROM cognition_private.erasure_understanding_revisions_v1(p_run.id))', '');
      // DECLARED RE-ANCHOR (0246): the control stays on the voice-held path it was written for - 0246's reach removed too.
      if (await replayErasure0246Applied(rows)) await rewrite('cognition_private.erasure_step_v1(cognition_private.erasure_runs,integer)', REACH_CALL_0246, REACH_OFF_0246);
      await q('SET ROLE service_role');
      for (let i = 0; i < 30; i += 1) {
        const [x] = (await q('SELECT * FROM public.server_erase_cognitive_run_v1($1, 64)', [run])).rows;
        if (!['IN_PROGRESS', 'RETRY'].includes(x.outcome)) break;
      }
      await q('RESET ROLE');
      assert.equal(await ledger('id = $1', [r.revision_id]), 1, 'weakened: the revision outlives its deleted conversation');
    } finally { await q('ROLLBACK'); }
    assert.equal((await toEnd(run)).outcome, voiceDeletionEnd0246(await replayErasure0246Applied(rows)).outcome);
    assert.equal(await ledger('id = $1', [r.revision_id]), 0, 'with the edits, erased');
  });

  await report.section('N5 NEGATIVE CONTROL: an as-of name ignoring the rename\'s Session bound is caught by the A1-H1 equality', async () => {
    const u = await person();
    const s = await newSession(u);
    const us = await units(u, s, 2);
    const t = await topic(u, us[0], { firstName: 'اسم' });
    await rename(u, t.id, 'اسم الشخص');
    await units(u, s, 1);
    assert.equal((await equality(u)).mismatched, 0);
    await q('BEGIN');
    try {
      await rewrite('cognition_private.understanding_name_at_v1(uuid,uuid,uuid,integer)',
        'AND (d.known_after_sp IS NULL OR p_sp > d.known_after_sp)', '');
      assert.ok((await equality(u)).mismatched > 0, 'weakened: the person\'s later name appears in the past and the equality fails');
    } finally { await q('ROLLBACK'); }
  });

  await report.section('N6 NEGATIVE CONTROL: the writer without its mode check writes for a LEGACY person', async () => {
    const u = await person();
    const s = await newSession(u);
    const [unit] = await units(u, s, 1);
    const t = await topic(u, unit, { wording: 'كلمة' });
    await q('BEGIN');
    try {
      await rewrite(WRITER, "  IF v_mode = 'LEGACY' THEN\n", "  IF false THEN\n");
      await q('SET ROLE service_role');
      const [r] = (await q('SELECT * FROM public.server_record_understanding_revision_v1($1, $2::jsonb)', [u, JSON.stringify({ revisionId: randomUUID(),
        kind: 'NAME', author: 'OPERATOR', reasonCode: 'VERIFY_0242', basisRevisionId: null, threadId: t.id, nameText: 'اسم' })])).rows;
      await q('RESET ROLE');
      assert.equal(r.outcome, 'APPLIED', 'weakened: LEGACY is no longer inert');
    } finally { await q('ROLLBACK'); }
    assert.equal((await revise(u, { threadId: t.id, nameText: 'اسم' })).outcome, 'NOT_ACTIVE');
  });
}

async function erase(label = 'E1') {
  for (const u of committedUsers.splice(0)) {
    const [del] = await rows(`INSERT INTO personal_data_private.account_deletions (user_id, command_id, status, requested_at, final_at)
        VALUES ($1, gen_random_uuid(), 'SCHEDULED', clock_timestamp() - interval '8 days', clock_timestamp() - interval '1 day') RETURNING id`, [u]);
    const [{ outcome }] = await server('SELECT public.server_erase_account_v1($1) AS outcome', [del.id]);
    assert.equal(outcome, 'ERASED', `${label}: the account is erased`);
    assert.deepEqual([await ledger('user_id = $1', [u]), await bounds('user_id = $1', [u])], [0, 0], `${label}: the ledger leaves with the account`);
    await q('BEGIN');
    await q("SET LOCAL session_replication_role = 'replica'");
    await q('DELETE FROM personal_data_private.account_deletions WHERE user_id = $1', [u]);
    await q('DELETE FROM auth.users WHERE id = $1', [u]);
    await q('COMMIT');
  }
}
async function removeText() {
  if (!textInstalled) return;
  await q('BEGIN');
  await q("SET LOCAL session_replication_role = 'replica'");
  await q('DELETE FROM cognition_private.consent_texts WHERE version = $1', [TEXT_VERSION]);
  await q('COMMIT');
  textInstalled = false;
}

runVerifier('0242', async (setStage) => {
  await a.connect(); await b.connect(); await c.connect();
  for (const client of [a, b, c]) {
    pids.set(client, (await client.query('SELECT pg_backend_pid() p')).rows[0].p);
    await client.query("SET lock_timeout = '20s'");
    await client.query("SET statement_timeout = '120s'");
  }
  await b.query('SET ROLE service_role');
  const report = createScenarioReport('0242', {
    query: q,
    restore: async () => {
      await q('ROLLBACK').catch(() => undefined); await q('RESET ROLE').catch(() => undefined);
      await b.query('ROLLBACK').catch(() => undefined); await b.query('SET ROLE service_role').catch(() => undefined);
      await c.query('ROLLBACK').catch(() => undefined); await c.query('RESET ROLE').catch(() => undefined);
    },
  });
  setStage('catalogue'); await catalogue(report);
  setStage('legacy'); await legacyAndEquality(report);
  setStage('ledger'); await modesAndLedger(report);
  setStage('temporal'); await temporal(report);
  setStage('merge'); await mergeRetire(report);
  setStage('fences'); await fences(report);
  setStage('coexistence'); await coexistence(report);
  setStage('controls'); await controls(report);
  setStage('erasure');
  await report.section('E1 the account erasure removes the ledger and its bounds with the account; nothing remains', async () => {
    const before = Number((await one('SELECT count(*) n FROM cognition_private.understanding_revisions WHERE user_id = ANY ($1)', [committedUsers])).n);
    assert.ok(before > 0, 'the run left revisions to erase');
    await erase();
    await removeText();
    assert.equal(Number((await one('SELECT count(*) n FROM cognition_private.understanding_revisions')).n), 0, 'the run leaves nothing behind');
    assert.equal(Number((await one('SELECT count(*) n FROM cognition_private.understanding_revision_session_bounds')).n), 0);
  });
  report.print();
  report.assertAllPassed();
}, async () => {
  try { await q('ROLLBACK').catch(() => undefined); await c.query('ROLLBACK').catch(() => undefined); await erase('cleanup'); await removeText(); } finally {
    await a.end().catch(() => undefined); await b.end().catch(() => undefined); await c.end().catch(() => undefined);
  }
});
