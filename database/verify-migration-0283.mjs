// Real-PostgreSQL verifier for migration 0283 (INTEL-SEMANTIC-REVIEW-01, ARC 1 Stage 3, lane F1; Product Owner finding F-1):
// STEWARDSHIP's consent lineage. A STEWARDSHIP act is fenced in flight by its triggering episode (the episode's last turn
// must be of the CURRENT consent epoch) and cites the person's earlier units as HISTORICAL LINEAGE (permitted when told, no
// withdrawal since, nothing barred) - instead of being discarded for ever after any consent command. Every other writer is
// fenced exactly as before. Synthetic data only: no provider is called, every text is placeholder text. Scenarios S0, P*, N*
// and NC run inside one transaction that is ROLLED BACK; C1 / C2 use separate connections and COMMITTED fixtures, which
// leave through the governed account erasure.
//
//   S0  catalogue: the existing fences keep name, function and arguments (exact complements by WHEN); the stewardship
//       twins; the internals executable by no application role; the act writer carries both edits and 0282's note
//   POSITIVE CONTROLS (a historical unit, told at an earlier epoch, is cited by a STEWARDSHIP act of a fresh episode)
//   P1  no consent change                                                       -> APPLIED
//   P2  GRANT (a re-grant under a new consent version: the epoch moved, no withdrawal) -> APPLIED
//   P3  PAUSE then RESUME; the unit was told before the pause                    -> APPLIED
//   P4  SUPPRESS of an unrelated unit; another unit cited                        -> APPLIED
//   P5  every evidence path of the act writer after PAUSE + RESUME: MERGE (IDENTITY item), REDESCRIBE (item + statement),
//       SPLIT (item written at the split site + statement), MOVE, RETIRE with a move, RELATE, REINSTATE -> APPLIED each
//   NEGATIVE CONTROLS
//   N1  the cited unit was told DURING a pause (its stamp is not permitted)      -> SKIPPED_NOT_PERMITTED
//   N2  the cited unit was told before a WITHDRAW, consent then GRANTED again    -> SKIPPED_NOT_PERMITTED (as source; and as a
//       further reference of an item whose source was told after the re-grant); a unit told after the re-grant -> APPLIED
//   N3  the person is PAUSED now                                                 -> SKIPPED_NOT_PERMITTED
//   N4  the person has WITHDRAWN                                                 -> SKIPPED_NOT_PERMITTED
//   N5  the cited unit is suppressed                                             -> DISCARDED_SUPPRESSED
//   N6  the cited unit's conversation is suppressed                              -> DISCARDED_SUPPRESSED
//   N7  the item's subject topic is suppressed                                   -> DISCARDED_SUPPRESSED
//   N8  consent changed AFTER the triggering episode ended (PAUSE + RESUME; SUPPRESS; GRANT) -> DISCARDED_CONSENT_CHANGED
//   N9  a STEWARDSHIP act without an episode, with an unknown one, with another person's -> REJECTED, nothing written
//   N10 the cited unit was erased (it no longer exists)                          -> REJECTED (foreign key); another person's
//       unit as the source                                                       -> SKIPPED_NOT_PERMITTED
//   N11 REGRESSION: a PERSON act, an OPERATOR act and the direct evidence writer (STEWARDSHIP, INTERPRETATION, CONSOLIDATION)
//       still fence the cited unit as the SOURCE with strict epoch equality (DISCARDED_CONSENT_CHANGED after a consent
//       command, APPLIED without one); the act's mark ends with the act (applied or refused) and a forged mark of another
//       transaction or person is inert
//   N12 REVIVAL: no stewardship act revives a suppressed unit, topic or focus - MERGE of a topic with a suppressed member,
//       MERGE into a suppressed topic, MOVE of a suppressed unit or into a suppressed topic, RETIRE moving a suppressed unit,
//       SPLIT of a suppressed unit, REINSTATE of a suppressed topic, REINSTATE of a merge whose member was then suppressed
//       -> DISCARDED_SUPPRESSED, nothing written, the subject still barred
//   NC  NEGATIVE CONTROL OF THE FIX: with 0283's routing reverted (inside a rolled-back transaction) P2 - P4 are
//       DISCARDED_CONSENT_CHANGED again; P1 (no consent change) is APPLIED either way
//   C1  CONCURRENCY, act first: the act holds the person's fence lock; a PAUSE on another connection waits for its commit;
//       the act is APPLIED and the epoch advances after it
//   C2  CONCURRENCY, command first: a SUPPRESS (and a PAUSE) holds the person's lock; the act on another connection waits,
//       then is DISCARDED_CONSENT_CHANGED (SKIPPED_NOT_PERMITTED for the PAUSE) with nothing written
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import process from 'node:process';
import pg from 'pg';
import { createScenarioReport } from './verifier-scenarios.mjs';

const a = new pg.Client({ connectionString: process.env.DATABASE_URL });
const q = (sql, v = []) => a.query(sql, v).catch((e) => { if (process.env.VERIFY_DEBUG) console.error('SQLERR', e.code, e.message, e.detail ?? '', String(sql).slice(0, 110)); throw e; });
const rows = async (sql, v = []) => (await q(sql, v)).rows;
const one = async (sql, v = []) => (await rows(sql, v))[0];
const TEXT_VERSION = 'COGNITIVE_ANALYSIS_V9283';
const TEXT_VERSION_2 = 'COGNITIVE_ANALYSIS_V9284';
const ACT = 'public.server_record_understanding_act_v1';
const observed = [];
const see = (control, outcome, detail = '') => { observed.push({ control, outcome, detail }); console.log(`0283 ${control} observed: ${outcome}${detail ? ` (${detail})` : ''}`); };

async function server(sql, v = []) {
  await q('SET ROLE service_role');
  try { return await rows(sql, v); } finally { await q('RESET ROLE').catch(() => undefined); }
}
async function rolledBack(work) {
  await q('BEGIN');
  try { return await work(); } finally { await q('ROLLBACK').catch(() => undefined); await q('RESET ROLE').catch(() => undefined); }
}
async function replica(work) {
  await q("SET LOCAL session_replication_role = 'replica'");
  try { await work(); } finally { await q("SET LOCAL session_replication_role = 'origin'"); }
}

// ----------------------------------------------------------------------------------------------------------- fixtures
const setMode = (u, responsibility, mode) => q('SELECT * FROM cognition_private.operator_set_activation_mode_v1($1, $2, $3, $4)', [u, responsibility, mode, 'VERIFY_0283']);
async function person(modes = { STEWARDSHIP: 'ACTIVE' }) {
  const u = randomUUID();
  await q('INSERT INTO auth.users(id) VALUES ($1)', [u]);
  if ((await one('SELECT count(*)::int n FROM cognition_private.consent_texts WHERE version = $1', [TEXT_VERSION])).n === 0) {
    await q("SELECT * FROM cognition_private.install_consent_text_v1($1, 'نص موافقة اصطناعي للاختبار', 'synthetic test consent text')", [TEXT_VERSION]);
  }
  assert.equal((await rows('SELECT * FROM public.server_grant_cognitive_consent_v1($1, $2, $3)', [u, randomUUID(), TEXT_VERSION]))[0].outcome, 'GRANTED');
  for (const [r, m] of Object.entries(modes)) await setMode(u, r, m);
  return u;
}
async function newSession(u) {
  const id = randomUUID();
  await q("INSERT INTO public.conversation_sessions (id, user_id, status, channel) VALUES ($1, $2, 'ACTIVE', 'TEXT')", [id, u]);
  return id;
}
/** One turn per role, each with one unit (the turn is stamped with the epoch it is said in, 0236). */
async function units(u, s, roles) {
  let sp = Number((await one('SELECT coalesce((SELECT current_sp FROM public.session_semantic_clocks WHERE session_id = $1), 0) AS sp', [s])).sp);
  const out = [];
  for (const role of roles) {
    const [turn, batch, unit] = [randomUUID(), randomUUID(), randomUUID()];
    sp += 1;
    await q(`INSERT INTO public.conversation_turns (id, session_id, user_id, role, status, content, created_at)
             VALUES ($1, $2, $3, $4, 'COMPLETED', 'x', clock_timestamp() + make_interval(secs => $5))`, [turn, s, u, role, sp]);
    await q(`INSERT INTO public.conversation_unit_commit_batches (id, user_id, session_id, source_turn_id, canonical_fingerprint, source_content_sha256,
               unit_count, evaluator_version, policy_version, segmentation_provider, segmentation_model, segmentation_prompt_version)
             VALUES ($1, $2, $3, $4, sha256($5::bytea), sha256($5::bytea), 1, 'v1', 'v1', 'PROBE', 'probe', 'v1')`, [batch, u, s, turn, Buffer.from(`${s}:${turn}`)]);
    await q(`INSERT INTO public.conversation_units (id, user_id, session_id, source_turn_id, commit_batch_id, source_role, speaker_state, source_modality,
               ordinal_within_turn, source_span_start, source_span_end, committed_text, source_content_sha256, session_position)
             VALUES ($1, $2, $3, $4, $5, $6, 'RESOLVED', 'TEXT', 0, 0, 1, 'x', sha256(convert_to('x', 'UTF8')), $7)`, [unit, u, s, turn, batch, role, sp]);
    out.push({ id: unit, sp, turn, s, role, batch });
  }
  await q(`INSERT INTO public.session_semantic_clocks (session_id, user_id, current_sp) VALUES ($1, $2, $3)
           ON CONFLICT (session_id) DO UPDATE SET current_sp = excluded.current_sp`, [s, u, sp]);
  return out;
}
let placement = 0;
const unitResult = (u, unit, outcome, focus = null, thread = null) => replica(() => q(`INSERT INTO public.conversation_thread_semantic_unit_results
    (cu_id, commit_batch_id, user_id, session_id, session_position, outcome, emerging_focus_id, thread_id, candidate_thread_ids, thread_layer_event_sequence)
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8, '{}'::uuid[], 2)`, [unit.id, unit.batch, u, unit.s, unit.sp, outcome, focus, thread]));
/** A topic established at `unit` (written around the triggers: an earlier understanding), 0281's own shape. */
async function establishedTopic(u, unit, firstName) {
  const [id, focus, handle] = [randomUUID(), randomUUID(), randomUUID()];
  placement += 1;
  await replica(async () => {
    await q(`INSERT INTO public.conversation_emerging_focuses (id, user_id, session_id, grounding_handle_id, started_cu_id, started_sp, started_event_sequence)
             VALUES ($1, $2, $3, $4, $5, $6, 1)`, [focus, u, unit.s, handle, unit.id, unit.sp]);
    await q(`INSERT INTO public.conversation_threads (id, user_id, grounding_emerging_focus_id, established_session_id, established_cu_id, established_sp,
               established_event_sequence, establishment_path) VALUES ($1, $2, $3, $4, $5, $6, 2, 'TE-01')`, [id, u, focus, unit.s, unit.id, unit.sp]);
    await q("INSERT INTO public.conversation_world_spatial_authorities (user_id, address_scheme, created_at) VALUES ($1, 'QANDEEL_OSDAP_V1', now()) ON CONFLICT DO NOTHING", [u]);
    await q(`INSERT INTO public.conversation_thread_homes (thread_id, home_anchor_id, user_id, address_scheme, placement_x, placement_y, placement_attempt,
               placement_base_x, placement_base_y, world_fingerprint, origin_fingerprint, placement_engine_version, established_session_id, established_cu_id,
               established_sp, established_event_sequence)
             VALUES ($1, gen_random_uuid(), $2, 'QANDEEL_OSDAP_V1', $3, 0, 0, $3, 0, sha256('w'::bytea), sha256('o'::bytea), 'canonical-home-placement-engine-v1',
               $4, $5, $6, 2)`, [id, u, placement * 1000, unit.s, unit.id, unit.sp]);
    await q('INSERT INTO public.historical_thread_availability (thread_id, user_id, world_version) VALUES ($1, $2, 1000000)', [id, u]);
    await q(`INSERT INTO public.conversation_thread_identity_evidence (thread_id, evidence_ordinal, user_id, session_id, cu_id, reference_index, exact_surface,
               source_kind, created_at) VALUES ($1, 0, $2, $3, $4, 0, 'x', 'ESTABLISHMENT', now())`, [id, u, unit.s, unit.id]);
    await q("INSERT INTO public.conversation_thread_semantic_names (thread_id, user_id, name_text, prompt_version) VALUES ($1, $2, $3, 'probe-v1')", [id, u, firstName]);
    await q(`INSERT INTO public.conversation_thread_focus_bindings (emerging_focus_id, binding_id, thread_id, user_id, session_id, bound_cu_id, bound_sp,
               same_sp_event_sequence, binding_kind) VALUES ($1, gen_random_uuid(), $2, $3, $4, $5, $6, 2, 'ESTABLISHMENT')`, [focus, id, u, unit.s, unit.id, unit.sp]);
  });
  await unitResult(u, unit, 'ESTABLISH_NEW', focus, id);
  return { id, focus, handle };
}
/**
 * The person (consent granted: epoch 2) and one conversation of six units, all told at epoch 2: topic A at x0 (attended at
 * x1), topic B at x2 (attended at x3, whose unit names a reference no dossier holds: a SPLIT can establish from it), x4 and
 * x5 unrelated (analysed, no topic).
 */
async function world(modes = { STEWARDSHIP: 'ACTIVE' }) {
  const u = await person(modes);
  const s = await newSession(u);
  const x = await units(u, s, ['USER', 'USER', 'USER', 'USER', 'USER', 'USER']);
  const A = await establishedTopic(u, x[0], 'اسم أ');
  await unitResult(u, x[1], 'ATTEND_EXISTING', A.focus, A.id);
  const B = await establishedTopic(u, x[2], 'اسم ب');
  await unitResult(u, x[3], 'ATTEND_EXISTING', B.focus, B.id);
  await unitResult(u, x[4], 'NO_THREAD_ACTION');
  await unitResult(u, x[5], 'NO_THREAD_ACTION');
  await replica(() => q(`INSERT INTO public.conversation_reference_resolutions (cu_id, reference_index, user_id, session_id, session_position,
      same_sp_event_sequence, anchor_text, anchor_occurrence, span_start, span_end, state, resolved_handle_id)
      VALUES ($1, 0, $2, $3, $4, 1, 'موضوع جانبي', 1, 0, 11, 'RESOLVED', $5)`, [x[3].id, u, s, x[3].sp, B.handle]));
  return { u, s, x, A, B };
}
const EPISODE_SQL = `INSERT INTO cognition_private.conversation_episodes (id, user_id, session_id, episode_kind, call_id, ordinal, first_turn_id,
    last_turn_id, turn_count, user_turn_count, written_count, voice_note_count, started_at, last_activity_at, boundary_at, boundary_kind, silence_ms, rule_version)
    VALUES ($1, $2, $3, 'MESSAGE_RUN', NULL, 1, $1, $1, 1, 1, 1, 0, now() - interval '2 hours', now() - interval '90 minutes',
            now() - interval '80 minutes', 'SILENCE', 300000, 'EPISODE_V1')`;
/** An ended episode of the person NOW: one turn in a conversation of its own (stamped with the current epoch). */
async function episodeOf(u) {
  const s = await newSession(u);
  const [unit] = await units(u, s, ['USER']);
  await q(EPISODE_SQL, [unit.turn, u, s]);
  return unit.turn;
}

// ----------------------------------------------------------------------------------------------------------- consent
const grant = async (u, version = TEXT_VERSION) => (await server('SELECT * FROM public.server_grant_cognitive_consent_v1($1, $2, $3)', [u, randomUUID(), version]))[0];
const pause = async (u) => (await server('SELECT * FROM public.server_pause_cognitive_analysis_v1($1, $2)', [u, randomUUID()]))[0];
const resume = async (u) => (await server('SELECT * FROM public.server_resume_cognitive_analysis_v1($1, $2)', [u, randomUUID()]))[0];
const withdraw = async (u) => (await server('SELECT * FROM public.server_withdraw_cognitive_consent_v1($1, $2)', [u, randomUUID()]))[0];
const suppress = async (u, kind, ids) => (await server('SELECT * FROM public.server_suppress_cognitive_subjects_v1($1, $2, $3, $4)', [u, randomUUID(), kind, ids]))[0];
const headEpoch = async (u) => Number((await one('SELECT epoch FROM cognition_private.consent_heads WHERE user_id = $1', [u])).epoch);
/** The epoch a turn was said in, and whether analysis was permitted then ('unstamped' = the epoch-1 era). */
const stampOf = async (turn) => {
  const r = await one('SELECT epoch, analysis_permitted p FROM cognition_private.evidence_epochs WHERE evidence_id = $1', [turn]);
  return r === undefined ? 'unstamped' : `epoch ${r.epoch}${r.p ? '' : ' NOT permitted'}`;
};
async function installSecondVersion() {
  if ((await one('SELECT count(*)::int n FROM cognition_private.consent_texts WHERE version = $1', [TEXT_VERSION_2])).n === 0) {
    await q("SELECT * FROM cognition_private.install_consent_text_v1($1, 'نص موافقة اصطناعي ثان', 'second synthetic test consent text')", [TEXT_VERSION_2]);
  }
}

// ----------------------------------------------------------------------------------------------------------- acts
const head = async (t) => (await one('SELECT cognition_private.revision_head_v1($1) h', [t])).h;
const basis = async (...ts) => Object.fromEntries(await Promise.all(ts.map(async (t) => [t, await head(t)])));
async function act(u, body) {
  const [r] = await server(`SELECT outcome, reason_code, revision_ids, established_thread_id FROM ${ACT}($1, $2::jsonb)`,
    [u, JSON.stringify({ actId: randomUUID(), reasonCode: 'VERIFY_0283', promptVersion: 'verify-0283', model: 'verify-0283', reasoningEffort: 'none', ...body })]);
  return r;
}
/** A STEWARDSHIP evidence item about `subject`, first told at `source`, citing `refs` (the person's words: STATED). */
const ev = (subject, source, { kind = 'TOPIC_NAME', cls = 'KNOWLEDGE', refs = [source], statement = null } = {}) => ({
  item: { itemId: randomUUID(), responsibility: 'STEWARDSHIP', itemClass: cls, itemKind: kind, subjectId: subject, sessionId: source.s, sourceCuId: source.id,
          promptVersion: 'verify-0283', references: refs.map((r) => ({ cuId: r.id, owner: 'STATED' })) },
  ...(statement === null ? {} : { statement }) });
let renames = 0;
/** THE probe act: STEWARDSHIP renames topic A, its evidence first told at `unit` (by default x0, told at epoch 2). */
async function renameA(w, episodeId, unit = w.x[0], extra = {}) {
  renames += 1;
  return act(w.u, { kind: 'RENAME', author: 'STEWARDSHIP', threadId: w.A.id, name: `اسم أدق ${renames}`, basis: await basis(w.A.id),
    evidence: ev(w.A.id, unit, extra.evidence ?? {}), ...(episodeId === undefined ? {} : { episodeId }), ...(extra.body ?? {}) });
}
const written = async (u) => one(`SELECT (SELECT count(*) FROM cognition_private.evidence_items WHERE user_id = $1)::int AS items,
    (SELECT count(*) FROM cognition_private.understanding_revisions WHERE user_id = $1)::int AS revisions,
    (SELECT count(*) FROM cognition_private.evidence_statements WHERE user_id = $1)::int AS statements`, [u]);
const pick = (r) => ({ outcome: r.outcome, reason_code: r.reason_code });
const barred = async (u, kind, id) => (await one('SELECT cognition_private.subject_barred_v1($1, $2, $3) b', [u, kind, id])).b;
const topicOfUnit = async (cu) => (await one('SELECT (SELECT x.thread_id FROM cognition_private.projected_unit_results_v1(NULL, NULL) x WHERE x.cu_id = $1) AS t', [cu])).t;
const markNow = async () => (await one("SELECT coalesce(current_setting('qandeel.stewardship_act', true), '') m")).m;

/** Expects one refusal with nothing of the act written; returns the answer. */
async function refusedWhole(w, control, run, want) {
  const before = await written(w.u);
  const r = await run();
  assert.deepEqual(pick(r), want, `${control}: ${JSON.stringify(r)}`);
  assert.deepEqual(await written(w.u), before, `${control}: nothing of the act remains`);
  see(control, `${r.outcome}${r.reason_code ? ` / ${r.reason_code}` : ''}`);
  return r;
}
const DISCARDED_CHANGED = { outcome: 'DISCARDED_CONSENT_CHANGED', reason_code: 'ACT_EVIDENCE_REFUSED' };
const NOT_PERMITTED = { outcome: 'SKIPPED_NOT_PERMITTED', reason_code: 'ACT_EVIDENCE_REFUSED' };
const SUPPRESSED_ITEM = { outcome: 'DISCARDED_SUPPRESSED', reason_code: 'ACT_EVIDENCE_REFUSED' };

// ---------------------------------------------------------------------------------------------------------- scenarios
async function scenarios(report) {
  await report.section('S0 catalogue: the existing fences keep name, function and arguments (exact complements by WHEN); the stewardship twins; internals for no application role; the act writer edited', async () => {
    const t = await rows(`SELECT c.relname rel, t.tgname, t.tgtype, t.tgenabled e, t.tgfoid::regprocedure::text f, encode(t.tgargs, 'escape') args,
        pg_get_triggerdef(t.oid) def FROM pg_trigger t JOIN pg_class c ON c.oid = t.tgrelid
       WHERE NOT t.tgisinternal AND c.relnamespace = 'cognition_private'::regnamespace
         AND c.relname IN ('evidence_items', 'evidence_references', 'evidence_statements') AND (t.tgname LIKE '%fence') ORDER BY 1, 2`);
    assert.deepEqual(t.map((r) => [r.rel, r.tgname, r.tgtype, r.e, r.f, r.args]), [
      ['evidence_items', 'evidence_items_cognition_fence', 7, 'O', 'cognition_private.knowledge_write_fence_v1()', 'CU:source_cu_id\\000SESSION:session_id\\000'],
      ['evidence_items', 'evidence_items_stewardship_lineage_fence', 7, 'O', 'cognition_private.stewardship_item_fence_v1()', ''],
      ['evidence_references', 'evidence_references_cognition_fence', 7, 'O', 'cognition_private.knowledge_write_fence_v1()', 'LINEAGE_CU:cu_id\\000'],
      ['evidence_references', 'evidence_references_stewardship_lineage_fence', 7, 'O', 'cognition_private.stewardship_reference_fence_v1()', ''],
      ['evidence_statements', 'evidence_statements_cognition_fence', 7, 'O', 'cognition_private.evidence_statement_fence_v1()', ''],
      ['evidence_statements', 'evidence_statements_stewardship_lineage_fence', 7, 'O', 'cognition_private.stewardship_statement_fence_v1()', '']]);
    const when = Object.fromEntries(t.map((r) => [r.tgname, (r.def.match(/WHEN \((.*)\) EXECUTE/u) ?? [null, null])[1]]));
    assert.equal(when.evidence_items_cognition_fence, `(NOT ${when.evidence_items_stewardship_lineage_fence})`, 'the items pair is an exact complement');
    assert.equal(when.evidence_statements_cognition_fence, `(NOT ${when.evidence_statements_stewardship_lineage_fence})`, 'the statements pair is an exact complement');
    assert.equal(when.evidence_references_cognition_fence, null, 'the references fence of 0238 still fires for every reference');
    assert.match(when.evidence_items_stewardship_lineage_fence, /stewardship_lineage_applies_v1\(new\.user_id, new\.responsibility\)/u);
    // The fence functions of 0236 / 0270 are not redefined by 0283.
    for (const f of ['cognition_private.knowledge_write_fence_v1()', 'cognition_private.evidence_fence_v1(uuid,uuid[],uuid[],jsonb,boolean)', 'cognition_private.evidence_statement_fence_v1()']) {
      assert.doesNotMatch((await one('SELECT prosrc s FROM pg_proc WHERE oid = $1::regprocedure', [f])).s, /0283|stewardship_act/u, f);
    }
    const internals = await rows(`SELECT p.oid::regprocedure::text f, pg_get_userbyid(p.proowner) o,
        has_function_privilege('service_role', p.oid, 'EXECUTE') s, has_function_privilege('authenticated', p.oid, 'EXECUTE') au,
        has_function_privilege('anon', p.oid, 'EXECUTE') an FROM pg_proc p
       WHERE p.pronamespace = 'cognition_private'::regnamespace AND p.proname IN ('stewardship_act_episode_v1', 'stewardship_lineage_applies_v1',
         'stewardship_lineage_item_v1', 'historical_lineage_fence_v1', 'stewardship_item_fence_v1', 'stewardship_reference_fence_v1', 'stewardship_statement_fence_v1')`);
    assert.equal(internals.length, 7);
    for (const r of internals) assert.deepEqual([r.o, r.s, r.au, r.an], ['postgres', false, false, false], r.f);
    const src = (await one('SELECT prosrc s FROM pg_proc WHERE oid = $1::regprocedure', [`${ACT}(uuid,jsonb)`])).s;
    for (const m of ['STEWARDSHIP_ACT_WITHOUT_EPISODE', 'STEWARDSHIP_EPISODE_NOT_THE_PERSONS', "set_config('qandeel.stewardship_act', '', true)",
      'ISR-01 (0282): the quiet note']) assert.ok(src.includes(m), m);
    // RE-ANCHORED by 0303 (declared, Stage 6A D-2): the fixed number of acts per episode is gone from the writer.
    assert.equal(src.includes('STEWARDSHIP_EPISODE_ACT_BOUND'), !(await one("SELECT to_regclass('cognition_private.topic_changes_asked') IS NOT NULL AS yes")).yes);
    assert.deepEqual(await rows(`SELECT p.oid::regprocedure::text f FROM pg_proc p WHERE p.pronamespace = 'cognition_private'::regnamespace
      AND (has_function_privilege('service_role', p.oid, 'EXECUTE') OR has_function_privilege('authenticated', p.oid, 'EXECUTE')
           OR has_function_privilege('anon', p.oid, 'EXECUTE'))`), [], 'no application role executes a cognition_private internal');
  });

  // --------------------------------------------------------------------------------------------------- positive controls
  await report.section('P1 no consent change: a historical unit cited by a STEWARDSHIP act of a fresh episode -> APPLIED', () => rolledBack(async () => {
    const w = await world();
    const e = await episodeOf(w.u);
    const r = await renameA(w, e);
    assert.equal(r.outcome, 'APPLIED', JSON.stringify(r));
    see('P1', r.outcome, `unit ${await stampOf(w.x[0].turn)}, episode ${await stampOf(e)}, head epoch ${await headEpoch(w.u)}`);
  }));

  await report.section('P2 GRANT (a re-grant under a new consent version, no withdrawal): the epoch moved; the historical unit is cited -> APPLIED', () => rolledBack(async () => {
    const w = await world();
    await installSecondVersion();
    assert.equal((await grant(w.u, TEXT_VERSION_2)).outcome, 'GRANTED');
    const e = await episodeOf(w.u);
    const r = await renameA(w, e);
    assert.equal(r.outcome, 'APPLIED', JSON.stringify(r));
    assert.ok(await headEpoch(w.u) > 2, 'the epoch moved');
    see('P2', r.outcome, `unit ${await stampOf(w.x[0].turn)}, episode ${await stampOf(e)}, head epoch ${await headEpoch(w.u)}`);
  }));

  await report.section('P3 PAUSE then RESUME, the unit told before the pause -> APPLIED', () => rolledBack(async () => {
    const w = await world();
    assert.equal((await pause(w.u)).outcome, 'PAUSED');
    assert.equal((await resume(w.u)).outcome, 'RESUMED');
    const e = await episodeOf(w.u);
    const r = await renameA(w, e);
    assert.equal(r.outcome, 'APPLIED', JSON.stringify(r));
    see('P3', r.outcome, `unit ${await stampOf(w.x[0].turn)}, episode ${await stampOf(e)}, head epoch ${await headEpoch(w.u)}`);
  }));

  await report.section('P4 SUPPRESS of an unrelated unit; another unit cited -> APPLIED', () => rolledBack(async () => {
    const w = await world();
    assert.equal((await suppress(w.u, 'UNIT', [w.x[5].id])).outcome, 'SUPPRESSED');
    const e = await episodeOf(w.u);
    const r = await renameA(w, e);
    assert.equal(r.outcome, 'APPLIED', JSON.stringify(r));
    see('P4', r.outcome, `unit ${await stampOf(w.x[0].turn)}, episode ${await stampOf(e)}, head epoch ${await headEpoch(w.u)}`);
  }));

  await report.section('P5 every evidence path of the act writer after PAUSE + RESUME: MERGE, REDESCRIBE (+ statement), SPLIT (+ statement), MOVE, RETIRE with a move, RELATE, REINSTATE -> APPLIED', () => rolledBack(async () => {
    const results = [];
    const ok = async (label, w, body) => {
      const r = await act(w.u, { author: 'STEWARDSHIP', episodeId: await episodeOf(w.u), ...body });
      assert.equal(r.outcome, 'APPLIED', `${label}: ${JSON.stringify(r)}`);
      results.push(label);
      return r;
    };
    const changed = async () => { const w = await world(); await pause(w.u); await resume(w.u); return w; };
    let w = await changed();
    await ok('MERGE', w, { kind: 'MERGE', threadId: w.B.id, intoThreadId: w.A.id, basis: await basis(w.B.id, w.A.id),
      evidence: ev(w.A.id, w.x[0], { kind: 'TOPIC_IDENTITY_MERGE', cls: 'IDENTITY', refs: [w.x[0], w.x[2]] }) });
    await ok('REINSTATE', w, { kind: 'REINSTATE', threadId: w.B.id, basis: await basis(w.B.id), evidence: ev(w.B.id, w.x[2], { kind: 'TOPIC_REINSTATEMENT' }) });
    w = await changed();
    await ok('REDESCRIBE', w, { kind: 'REDESCRIBE', threadId: w.A.id, basis: await basis(w.A.id), evidence: ev(w.A.id, w.x[0], { kind: 'TOPIC_GIST', statement: 'وصف اصطناعي' }) });
    assert.equal((await written(w.u)).statements, 1, 'the statement is recorded');
    w = await changed();
    const split = await ok('SPLIT', w, { kind: 'SPLIT', fromThreadId: w.B.id, name: 'جانب', subjects: [{ cuId: w.x[3].id }], basis: await basis(w.B.id),
      evidence: ev(w.B.id, w.x[3], { kind: 'TOPIC_SPLIT', statement: 'وصف اصطناعي' }) });
    assert.equal(await topicOfUnit(w.x[3].id), split.established_thread_id, 'the unit lives in the new topic');
    w = await changed();
    await ok('MOVE', w, { kind: 'MOVE', toThreadId: w.B.id, subjects: [{ cuId: w.x[1].id }], basis: await basis(w.B.id), evidence: ev(w.A.id, w.x[1], { kind: 'UNIT_ATTRIBUTION' }) });
    w = await changed();
    await ok('RETIRE', w, { kind: 'RETIRE', threadId: w.A.id, moves: [{ cuId: w.x[1].id, toThreadId: w.B.id }], basis: await basis(w.A.id),
      evidence: ev(w.A.id, w.x[0], { kind: 'TOPIC_RETIREMENT' }) });
    w = await changed();
    await ok('RELATE', w, { kind: 'RELATE', threadId: w.A.id, relatedThreadId: w.B.id, relation: 'RELATED', basis: await basis(w.A.id),
      evidence: ev(w.A.id, w.x[0], { kind: 'TOPIC_RELATION' }) });
    see('P5', 'APPLIED x7', results.join(', '));
  }));

  // --------------------------------------------------------------------------------------------------- negative controls
  await report.section('N1 the cited unit was told DURING a pause (its stamp is not permitted) -> SKIPPED_NOT_PERMITTED, nothing written', () => rolledBack(async () => {
    const w = await world();
    await pause(w.u);
    const [during] = await units(w.u, w.s, ['USER']);
    await resume(w.u);
    const e = await episodeOf(w.u);
    assert.match(await stampOf(during.turn), /NOT permitted/u);
    await refusedWhole(w, 'N1', () => renameA(w, e, during), NOT_PERMITTED);
  }));

  await report.section('N2 the cited unit was told before a WITHDRAW, consent then GRANTED again -> SKIPPED_NOT_PERMITTED (as source, and as a further reference); a unit told after the re-grant -> APPLIED', () => rolledBack(async () => {
    const w = await world();
    assert.equal((await withdraw(w.u)).outcome, 'WITHDRAWN');
    assert.equal((await grant(w.u)).outcome, 'GRANTED');
    const [after] = await units(w.u, w.s, ['USER']);
    const e = await episodeOf(w.u);
    await refusedWhole(w, 'N2 (source told before the withdrawal)', () => renameA(w, e, w.x[0]), NOT_PERMITTED);
    await refusedWhole(w, 'N2 (reference told before the withdrawal)', () => renameA(w, e, after, { evidence: { refs: [after, w.x[0]] } }), NOT_PERMITTED);
    const r = await renameA(w, e, after);
    assert.equal(r.outcome, 'APPLIED', `told after the re-grant: ${JSON.stringify(r)}`);
    see('N2 (control: unit told after the re-grant)', r.outcome, `unit ${await stampOf(after.turn)}, head epoch ${await headEpoch(w.u)}`);
  }));

  await report.section('N3 the person is PAUSED now (episode before the pause, and an episode during it) -> SKIPPED_NOT_PERMITTED', () => rolledBack(async () => {
    const w = await world();
    const before = await episodeOf(w.u);
    await pause(w.u);
    await refusedWhole(w, 'N3 (episode before the pause)', () => renameA(w, before), NOT_PERMITTED);
    const during = await episodeOf(w.u);
    await refusedWhole(w, 'N3 (episode during the pause)', () => renameA(w, during), NOT_PERMITTED);
  }));

  await report.section('N4 the person has WITHDRAWN -> SKIPPED_NOT_PERMITTED', () => rolledBack(async () => {
    const w = await world();
    const e = await episodeOf(w.u);
    await withdraw(w.u);
    await refusedWhole(w, 'N4', () => renameA(w, e), NOT_PERMITTED);
  }));

  await report.section('N5 the cited unit is suppressed -> DISCARDED_SUPPRESSED', () => rolledBack(async () => {
    const w = await world();
    await suppress(w.u, 'UNIT', [w.x[1].id]);
    const e = await episodeOf(w.u);
    await refusedWhole(w, 'N5', () => renameA(w, e, w.x[1]), SUPPRESSED_ITEM);
  }));

  await report.section('N6 the cited unit’s conversation is suppressed -> DISCARDED_SUPPRESSED', () => rolledBack(async () => {
    const w = await world();
    await suppress(w.u, 'SESSION', [w.s]);
    const e = await episodeOf(w.u);
    await refusedWhole(w, 'N6', () => renameA(w, e), SUPPRESSED_ITEM);
  }));

  await report.section('N7 the item’s subject topic is suppressed -> DISCARDED_SUPPRESSED', () => rolledBack(async () => {
    const w = await world();
    await suppress(w.u, 'THREAD', [w.A.id]);
    const e = await episodeOf(w.u);
    await refusedWhole(w, 'N7', () => renameA(w, e), SUPPRESSED_ITEM);
  }));

  await report.section('N8 consent changed AFTER the triggering episode ended (PAUSE + RESUME; SUPPRESS; GRANT) -> DISCARDED_CONSENT_CHANGED', () => rolledBack(async () => {
    let w = await world();
    let e = await episodeOf(w.u);
    await pause(w.u); await resume(w.u);
    await refusedWhole(w, 'N8 (PAUSE + RESUME after the episode)', () => renameA(w, e), DISCARDED_CHANGED);
    w = await world();
    e = await episodeOf(w.u);
    await suppress(w.u, 'UNIT', [w.x[5].id]);
    await refusedWhole(w, 'N8 (SUPPRESS after the episode)', () => renameA(w, e), DISCARDED_CHANGED);
    w = await world();
    e = await episodeOf(w.u);
    await installSecondVersion();
    await grant(w.u, TEXT_VERSION_2);
    await refusedWhole(w, 'N8 (GRANT after the episode)', () => renameA(w, e), DISCARDED_CHANGED);
  }));

  await report.section('N9 a STEWARDSHIP act without an episode, with an unknown one, or with another person’s -> REJECTED, nothing written', () => rolledBack(async () => {
    const w = await world();
    const other = await world();
    const theirs = await episodeOf(other.u);
    await refusedWhole(w, 'N9 (no episodeId)', () => renameA(w, undefined), { outcome: 'REJECTED', reason_code: 'STEWARDSHIP_ACT_WITHOUT_EPISODE' });
    await refusedWhole(w, 'N9 (unknown episode)', () => renameA(w, randomUUID()), { outcome: 'REJECTED', reason_code: 'STEWARDSHIP_EPISODE_NOT_THE_PERSONS' });
    await refusedWhole(w, 'N9 (another person’s episode)', () => renameA(w, theirs), { outcome: 'REJECTED', reason_code: 'STEWARDSHIP_EPISODE_NOT_THE_PERSONS' });
    const d = await rows(`SELECT outcome, reason_code FROM cognition_private.decision_records WHERE user_id = $1 AND decision_kind = 'UNDERSTANDING_ACT' ORDER BY recorded_at`, [w.u]);
    assert.deepEqual(d.map((x) => x.reason_code), ['STEWARDSHIP_ACT_WITHOUT_EPISODE', 'STEWARDSHIP_EPISODE_NOT_THE_PERSONS', 'STEWARDSHIP_EPISODE_NOT_THE_PERSONS'], 'one content-free decision record each');
    assert.equal(await markNow(), '', 'no mark is left');
  }));

  await report.section('N10 the cited unit was erased -> REJECTED (it does not exist); another person’s unit as the source -> SKIPPED_NOT_PERMITTED', () => rolledBack(async () => {
    const w = await world();
    const e = await episodeOf(w.u);
    const gone = w.x[4];
    await replica(() => q('DELETE FROM public.conversation_units WHERE id = $1', [gone.id]));
    await refusedWhole(w, 'N10 (erased unit)', () => renameA(w, e, gone), { outcome: 'REJECTED', reason_code: 'EVIDENCE_ITEM_MALFORMED' });
    const other = await world();
    await refusedWhole(w, 'N10 (another person’s unit as source)', () => renameA(w, e, other.x[0], { evidence: { refs: [w.x[0]] } }), NOT_PERMITTED);
  }));

  await report.section('N11 REGRESSION: a PERSON act, an OPERATOR act and the direct evidence writer keep strict epoch equality on the cited unit; the mark ends with the act; a forged mark is inert', () => rolledBack(async () => {
    const direct = async (u, responsibility, unit, subject) => (await server('SELECT outcome, reason_code FROM public.server_record_evidence_item_v1($1, $2)', [u, JSON.stringify({
      itemId: randomUUID(), responsibility, itemClass: 'KNOWLEDGE', itemKind: 'TOPIC_NAME', subjectId: subject, sessionId: unit.s, sourceCuId: unit.id,
      references: [{ cuId: unit.id, owner: 'STATED' }] })]))[0];
    const modes = { STEWARDSHIP: 'ACTIVE', INTERPRETATION: 'ACTIVE', CONSOLIDATION: 'ACTIVE' };
    // Without a consent change the strict fence passes (the unit's epoch is the head's).
    let w = await world(modes);
    for (const resp of ['STEWARDSHIP', 'INTERPRETATION', 'CONSOLIDATION']) {
      assert.equal((await direct(w.u, resp, w.x[0], w.A.id)).outcome, 'APPLIED', `${resp} without a consent change`);
    }
    assert.equal((await act(w.u, { kind: 'RENAME', author: 'PERSON', threadId: w.A.id, name: 'اسم الشخص', basis: await basis(w.A.id), evidence: ev(w.A.id, w.x[0]) })).outcome, 'APPLIED');
    // After PAUSE + RESUME: every writer but the STEWARDSHIP act is discarded as before.
    w = await world(modes);
    await pause(w.u); await resume(w.u);
    const e = await episodeOf(w.u);
    for (const resp of ['STEWARDSHIP', 'INTERPRETATION', 'CONSOLIDATION']) {
      const r = await direct(w.u, resp, w.x[0], w.A.id);
      assert.equal(r.outcome, 'DISCARDED_CONSENT_CHANGED', `${resp}: ${JSON.stringify(r)}`);
      see(`N11 (direct ${resp} evidence writer after PAUSE + RESUME)`, r.outcome);
    }
    await refusedWhole(w, 'N11 (PERSON act with evidence after PAUSE + RESUME)', async () => act(w.u, { kind: 'RENAME', author: 'PERSON', threadId: w.A.id,
      name: 'اسم الشخص', basis: await basis(w.A.id), evidence: ev(w.A.id, w.x[0]) }), DISCARDED_CHANGED);
    await refusedWhole(w, 'N11 (OPERATOR act after PAUSE + RESUME)', async () => act(w.u, { kind: 'RENAME', author: 'OPERATOR', threadId: w.A.id,
      name: 'اسم المشغل', basis: await basis(w.A.id), evidence: ev(w.A.id, w.x[0]) }), DISCARDED_CHANGED);
    // The mark ends with the act: after an APPLIED act, and after one refused once the mark was set (a stale basis).
    assert.equal((await renameA(w, e)).outcome, 'APPLIED');
    assert.equal(await markNow(), '', 'no mark after an applied act');
    assert.equal((await direct(w.u, 'STEWARDSHIP', w.x[0], w.A.id)).outcome, 'DISCARDED_CONSENT_CHANGED', 'a direct write after the act is strict');
    const stale = await act(w.u, { kind: 'RENAME', author: 'STEWARDSHIP', threadId: w.A.id, name: 'اسم قديم', basis: { [w.A.id]: randomUUID() },
      evidence: ev(w.A.id, w.x[0]), episodeId: await episodeOf(w.u) });
    assert.deepEqual(pick(stale), { outcome: 'REJECTED', reason_code: 'REVISION_BASIS_STALE' });
    assert.equal(await markNow(), '', 'no mark after a refused act');
    assert.equal((await direct(w.u, 'STEWARDSHIP', w.x[0], w.A.id)).outcome, 'DISCARDED_CONSENT_CHANGED', 'a direct write after a refused act is strict');
    // A forged mark naming another transaction, or another person, is inert.
    const txid = (await one('SELECT txid_current()::text t')).t;
    for (const [label, mark] of [['another transaction', `${Number(txid) + 7}:${w.u}:${e}`], ['another person', `${txid}:${randomUUID()}:${e}`]]) {
      await q("SELECT set_config('qandeel.stewardship_act', $1, true)", [mark]);
      assert.equal((await direct(w.u, 'STEWARDSHIP', w.x[0], w.A.id)).outcome, 'DISCARDED_CONSENT_CHANGED', `forged mark: ${label}`);
    }
    await q("SELECT set_config('qandeel.stewardship_act', '', true)");
    see('N11 (mark after the act / forged mark)', 'strict: DISCARDED_CONSENT_CHANGED');
  }));

  await report.section('N12 REVIVAL: no stewardship act revives a suppressed unit, topic or focus - every act ON a suppressed subject is refused with nothing written; a merge / reinstatement that only carries a suppressed member leaves it barred and uncited', () => rolledBack(async () => {
    const st = async (w, body) => act(w.u, { author: 'STEWARDSHIP', episodeId: await episodeOf(w.u), ...body });
    const S = { outcome: 'DISCARDED_SUPPRESSED', reason_code: null };
    /** Nothing names the suppressed subject: no revision of the person is about it, no evidence reference cites it, and it is still barred. */
    const notRevived = async (w, kind, id, control) => {
      const named = await one(`SELECT (SELECT count(*) FROM cognition_private.understanding_revisions r WHERE r.user_id = $1
            AND $2 IN (r.subject_cu_id, r.thread_id, r.related_thread_id, r.subject_focus_id))::int AS revisions,
          (SELECT count(*) FROM cognition_private.evidence_references e WHERE e.user_id = $1 AND e.cu_id = $2)::int AS refs`, [w.u, id]);
      assert.deepEqual(named, { revisions: 0, refs: 0 }, `${control}: nothing is about the suppressed subject`);
      assert.ok(await barred(w.u, kind, id), `${control}: the subject is still barred`);
    };
    const refused = async (w, control, kind, id, run, want = S) => { await refusedWhole(w, control, run, want); await notRevived(w, kind, id, control); };
    // a. MERGE B into A while B's member x3 is suppressed: B is not suppressed, the merge applies; x3 is carried by the
    //    projection (the survivor's), never named or cited, and stays barred.
    let w = await world();
    await suppress(w.u, 'UNIT', [w.x[3].id]);
    const merged = await st(w, { kind: 'MERGE', threadId: w.B.id, intoThreadId: w.A.id, basis: await basis(w.B.id, w.A.id),
      evidence: ev(w.A.id, w.x[0], { kind: 'TOPIC_IDENTITY_MERGE', cls: 'IDENTITY', refs: [w.x[0], w.x[2]] }) });
    assert.equal(merged.outcome, 'APPLIED', JSON.stringify(merged));
    await notRevived(w, 'UNIT', w.x[3].id, 'N12a');
    see('N12a (MERGE of a topic with a suppressed member)', `${merged.outcome}; the member stays barred, no revision or reference names it`);
    // b. MERGE A into the suppressed topic B.
    w = await world();
    await suppress(w.u, 'THREAD', [w.B.id]);
    await refused(w, 'N12b (MERGE into a suppressed topic)', 'THREAD', w.B.id, async () => st(w, { kind: 'MERGE', threadId: w.A.id, intoThreadId: w.B.id,
      basis: await basis(w.A.id, w.B.id), evidence: ev(w.A.id, w.x[0], { kind: 'TOPIC_IDENTITY_MERGE', cls: 'IDENTITY' }) }));
    // c. MOVE the suppressed unit x1 to B; d. MOVE x1 into the suppressed topic B.
    w = await world();
    await suppress(w.u, 'UNIT', [w.x[1].id]);
    await refused(w, 'N12c (MOVE of a suppressed unit)', 'UNIT', w.x[1].id, async () => st(w, { kind: 'MOVE', toThreadId: w.B.id, subjects: [{ cuId: w.x[1].id }],
      basis: await basis(w.B.id), evidence: ev(w.A.id, w.x[0], { kind: 'UNIT_ATTRIBUTION' }) }));
    w = await world();
    await suppress(w.u, 'THREAD', [w.B.id]);
    await refused(w, 'N12d (MOVE into a suppressed topic)', 'THREAD', w.B.id, async () => st(w, { kind: 'MOVE', toThreadId: w.B.id, subjects: [{ cuId: w.x[1].id }],
      basis: await basis(w.B.id), evidence: ev(w.A.id, w.x[0], { kind: 'UNIT_ATTRIBUTION' }) }));
    // e. RETIRE A moving the suppressed unit x1 to B.
    w = await world();
    await suppress(w.u, 'UNIT', [w.x[1].id]);
    await refused(w, 'N12e (RETIRE moving a suppressed unit)', 'UNIT', w.x[1].id, async () => st(w, { kind: 'RETIRE', threadId: w.A.id,
      moves: [{ cuId: w.x[1].id, toThreadId: w.B.id }], basis: await basis(w.A.id), evidence: ev(w.A.id, w.x[0], { kind: 'TOPIC_RETIREMENT' }) }));
    // f. SPLIT the suppressed unit x3 out of B.
    w = await world();
    await suppress(w.u, 'UNIT', [w.x[3].id]);
    await refused(w, 'N12f (SPLIT of a suppressed unit)', 'UNIT', w.x[3].id, async () => st(w, { kind: 'SPLIT', fromThreadId: w.B.id, name: 'جانب',
      subjects: [{ cuId: w.x[3].id }], basis: await basis(w.B.id), evidence: ev(w.B.id, w.x[2], { kind: 'TOPIC_SPLIT' }) }));
    // g. REINSTATE a retired topic that was then suppressed (refused before any write: the retirement is not in force for it).
    w = await world();
    assert.equal((await st(w, { kind: 'RETIRE', threadId: w.B.id, moves: [], basis: await basis(w.B.id), evidence: ev(w.B.id, w.x[2], { kind: 'TOPIC_RETIREMENT' }) })).outcome, 'APPLIED');
    await suppress(w.u, 'THREAD', [w.B.id]);
    const g = await refusedWhole(w, 'N12g (REINSTATE of a suppressed topic)', async () => st(w, { kind: 'REINSTATE', threadId: w.B.id, basis: await basis(w.B.id),
      evidence: ev(w.A.id, w.x[0], { kind: 'TOPIC_REINSTATEMENT' }) }), { outcome: 'REJECTED', reason_code: 'REVISION_REINSTATEMENT_NOT_IN_FORCE' });
    assert.ok(g && await barred(w.u, 'THREAD', w.B.id), 'N12g: still barred');
    assert.equal((await one("SELECT count(*)::int n FROM cognition_private.understanding_revisions WHERE user_id = $1 AND thread_id = $2 AND revision_kind = 'REINSTATEMENT'", [w.u, w.B.id])).n, 0);
    // h. REINSTATE a merge whose member was suppressed after it: B comes back (B is not suppressed); x3 stays barred, uncited.
    w = await world();
    assert.equal((await st(w, { kind: 'MERGE', threadId: w.B.id, intoThreadId: w.A.id, basis: await basis(w.B.id, w.A.id),
      evidence: ev(w.A.id, w.x[0], { kind: 'TOPIC_IDENTITY_MERGE', cls: 'IDENTITY', refs: [w.x[0], w.x[2]] }) })).outcome, 'APPLIED');
    await suppress(w.u, 'UNIT', [w.x[3].id]);
    const back = await st(w, { kind: 'REINSTATE', threadId: w.B.id, basis: await basis(w.B.id), evidence: ev(w.A.id, w.x[0], { kind: 'TOPIC_REINSTATEMENT' }) });
    assert.equal(back.outcome, 'APPLIED', JSON.stringify(back));
    await notRevived(w, 'UNIT', w.x[3].id, 'N12h');
    see('N12h (REINSTATE of a merge whose member was then suppressed)', `${back.outcome}; the member stays barred, no revision or reference names it`);
    // i. MOVE a suppressed focus (strand).
    //    RE-ANCHORED by ISR-01 Stage 3 lane G (0285, declared): 0285 makes the lineage fence bar a cited unit whose strand is
    //    barred, and x0 is A's founding unit, of the strand A.focus itself - so citing x0 here would now be refused one step
    //    earlier, by the evidence fence (DISCARDED_SUPPRESSED / ACT_EVIDENCE_REFUSED), and 0242's revision fence on the focus
    //    would go unexercised. The evidence now rests on x4 (same conversation, of no strand), so this row still proves the
    //    REVISION fence refuses the MOVE of a suppressed focus, with the same answer S and nothing written. The evidence-side
    //    refusal is proven by verify-migration-0285.mjs F2 / NC-F2.
    w = await world();
    await suppress(w.u, 'EMERGING_FOCUS', [w.A.focus]);
    await refused(w, 'N12i (MOVE of a suppressed focus)', 'EMERGING_FOCUS', w.A.focus, async () => st(w, { kind: 'MOVE', toThreadId: w.B.id,
      subjects: [{ focusId: w.A.focus }], basis: await basis(w.B.id), evidence: ev(w.A.id, w.x[4], { kind: 'UNIT_ATTRIBUTION' }) }));
  }));

  await report.section('NC NEGATIVE CONTROL OF THE FIX: with 0283’s routing reverted, P2 - P4 are DISCARDED_CONSENT_CHANGED again (P1 APPLIED either way)', () => rolledBack(async () => {
    // Revert the routing for this transaction only: the evidence tables get back exactly the fences of 0238 / 0270 (no WHEN,
    // no stewardship twin), so the strict fences judge every row again.
    for (const [table, twin] of [['evidence_items', 'evidence_items_stewardship_lineage_fence'], ['evidence_statements', 'evidence_statements_stewardship_lineage_fence'],
      ['evidence_references', 'evidence_references_stewardship_lineage_fence']]) await q(`DROP TRIGGER ${twin} ON cognition_private.${table}`);
    await q('DROP TRIGGER evidence_items_cognition_fence ON cognition_private.evidence_items');
    await q(`CREATE TRIGGER evidence_items_cognition_fence BEFORE INSERT ON cognition_private.evidence_items FOR EACH ROW
             EXECUTE FUNCTION cognition_private.knowledge_write_fence_v1('CU:source_cu_id', 'SESSION:session_id')`);
    await q('DROP TRIGGER evidence_statements_cognition_fence ON cognition_private.evidence_statements');
    await q(`CREATE TRIGGER evidence_statements_cognition_fence BEFORE INSERT ON cognition_private.evidence_statements FOR EACH ROW
             EXECUTE FUNCTION cognition_private.evidence_statement_fence_v1()`);
    const cases = {
      P1: async () => { const w = await world(); return renameA(w, await episodeOf(w.u)); },
      // (P2 last: it makes a second consent text current, which the fixtures of the others do not grant.)
      P3: async () => { const w = await world(); await pause(w.u); await resume(w.u); return renameA(w, await episodeOf(w.u)); },
      P4: async () => { const w = await world(); await suppress(w.u, 'UNIT', [w.x[5].id]); return renameA(w, await episodeOf(w.u)); },
      P2: async () => { const w = await world(); await installSecondVersion(); await grant(w.u, TEXT_VERSION_2); return renameA(w, await episodeOf(w.u)); },
    };
    const got = {};
    for (const [k, run] of Object.entries(cases)) got[k] = pick(await run());
    assert.deepEqual(got, { P1: { outcome: 'APPLIED', reason_code: null }, P2: DISCARDED_CHANGED, P3: DISCARDED_CHANGED, P4: DISCARDED_CHANGED }, JSON.stringify(got));
    see('NC (routing reverted)', Object.entries(got).map(([k, v]) => `${k} ${v.outcome}`).join(', '));
  }));
}

// -------------------------------------------------------------------------------------------- concurrency (committed)
const clients = [];
async function connection() {
  const c = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await c.connect();
  await c.query("SET lock_timeout = '20s'"); await c.query("SET statement_timeout = '120s'");
  await c.query('SET ROLE service_role');
  clients.push(c);
  return c;
}
const committedUsers = [];
let installedText = null; // { previousCurrent } when this verifier committed its consent text
async function committedWorld() {
  const had = (await one('SELECT count(*)::int n FROM cognition_private.consent_texts WHERE version = $1', [TEXT_VERSION])).n > 0;
  const previous = (await one("SELECT version FROM cognition_private.consent_texts WHERE purpose = 'COGNITIVE_ANALYSIS' AND is_current"))?.version ?? null;
  await q('BEGIN');
  try {
    const w = await world();
    // The historical lineage path: a consent change between the units and the episode.
    await pause(w.u); await resume(w.u);
    w.e = await episodeOf(w.u);
    await q('COMMIT');
    committedUsers.push(w.u);
    if (!had && installedText === null) installedText = { previous };
    return w;
  } catch (e) { await q('ROLLBACK').catch(() => undefined); throw e; }
}
async function waitingOn(pid, ms = 15_000) {
  const until = Date.now() + ms;
  while (Date.now() < until) {
    const row = (await a.query('SELECT wait_event_type t, wait_event e FROM pg_stat_activity WHERE pid = $1', [pid])).rows[0];
    if (row?.t === 'Lock') return `${row.t}/${row.e}`;
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
  return null;
}
/** `first` in a transaction held open on one connection; `second` starts on another and must wait; then the first commits. */
async function race(first, second) {
  const holder = await connection();
  const racer = await connection();
  await holder.query('BEGIN');
  try {
    const firstAnswer = await first(holder);
    const pid = (await racer.query('SELECT pg_backend_pid() AS p')).rows[0].p;
    let settled = false;
    const pending = second(racer).then((r) => { settled = true; return r; }, (e) => { settled = true; return { error: e.code, message: e.message }; });
    const waited = await waitingOn(pid);
    const settledWhileOpen = settled;
    await holder.query('COMMIT');
    return { firstAnswer, waited, settledWhileOpen, secondAnswer: await pending };
  } catch (e) { await holder.query('ROLLBACK').catch(() => undefined); throw e; }
}
const renameOn = async (c, w, episodeId) => (await c.query(`SELECT outcome, reason_code FROM ${ACT}($1, $2::jsonb)`, [w.u, JSON.stringify({
  actId: randomUUID(), kind: 'RENAME', author: 'STEWARDSHIP', reasonCode: 'VERIFY_0283', threadId: w.A.id, name: 'اسم أدق', basis: { [w.A.id]: await head(w.A.id) },
  evidence: ev(w.A.id, w.x[0]), episodeId, promptVersion: 'verify-0283', model: 'verify-0283', reasoningEffort: 'none' })])).rows[0];
const commandOn = async (c, fn, u, extra = []) => (await c.query(`SELECT outcome, epoch FROM public.${fn}($1, $2${extra.map((_, i) => `, $${i + 3}`).join('')})`, [u, randomUUID(), ...extra])).rows[0];

async function eraseCommitted() {
  for (const u of committedUsers.splice(0)) {
    const del = (await q(`INSERT INTO personal_data_private.account_deletions (user_id, command_id, status, requested_at, final_at)
        VALUES ($1, gen_random_uuid(), 'SCHEDULED', clock_timestamp() - interval '8 days', clock_timestamp() - interval '1 day') RETURNING id`, [u])).rows[0];
    const retiredBefore = (await q('SELECT digest FROM personal_data_private.retired_account_identifiers')).rows.map((r) => r.digest);
    await q('SET ROLE service_role');
    const outcome = (await q('SELECT public.server_erase_account_v1($1) AS outcome', [del.id])).rows[0].outcome;
    await q('RESET ROLE');
    assert.equal(outcome, 'ERASED', 'the committed person is erased');
    await q('BEGIN');
    await q("SET LOCAL session_replication_role = 'replica'");
    await q('DELETE FROM account_erasure_private.deletion_progress WHERE deletion_id = $1', [del.id]);
    await q('DELETE FROM personal_data_private.retired_account_identifiers WHERE NOT (digest = ANY($1::text[]))', [retiredBefore]);
    await q('DELETE FROM personal_data_private.account_deletions WHERE user_id = $1', [u]);
    await q('DELETE FROM auth.users WHERE id = $1', [u]);
    await q('COMMIT');
  }
  if (installedText !== null) {
    await q('BEGIN');
    await q("SET LOCAL session_replication_role = 'replica'");
    await q('DELETE FROM cognition_private.consent_texts WHERE version = $1', [TEXT_VERSION]);
    if (installedText.previous !== null) await q('UPDATE cognition_private.consent_texts SET is_current = true WHERE version = $1', [installedText.previous]);
    await q('COMMIT');
    installedText = null;
  }
}

async function concurrency(report) {
  await report.section('C1 CONCURRENCY, act first: the act holds the person’s fence lock; a PAUSE on another connection waits for its commit; the act is APPLIED, the epoch advances after it', async () => {
    try {
      const w = await committedWorld();
      const epochBefore = await headEpoch(w.u);
      const r = await race((c) => renameOn(c, w, w.e), (c) => commandOn(c, 'server_pause_cognitive_analysis_v1', w.u));
      assert.equal(r.firstAnswer.outcome, 'APPLIED', JSON.stringify(r.firstAnswer));
      assert.ok(r.waited !== null && !r.settledWhileOpen, `the PAUSE waits for the act (${r.waited})`);
      assert.deepEqual([r.secondAnswer.outcome, Number(r.secondAnswer.epoch)], ['PAUSED', epochBefore + 1], JSON.stringify(r.secondAnswer));
      const order = await one(`SELECT (SELECT max(recorded_at) FROM cognition_private.decision_records WHERE user_id = $1 AND decision_kind = 'UNDERSTANDING_ACT' AND outcome = 'APPLIED') AS act,
          (SELECT recorded_at FROM cognition_private.consent_events WHERE user_id = $1 AND act = 'PAUSE' ORDER BY epoch_after DESC LIMIT 1) AS pause`, [w.u]);
      assert.ok(order.act < order.pause, 'the act committed before the pause was recorded');
      assert.equal((await written(w.u)).revisions, 1, 'the act’s revision is committed');
      see('C1', `act ${r.firstAnswer.outcome}; PAUSE waited (${r.waited}) then ${r.secondAnswer.outcome}, epoch ${epochBefore} -> ${r.secondAnswer.epoch}`);
    } finally { await eraseCommitted(); }
  });

  await report.section('C2 CONCURRENCY, command first: a SUPPRESS (and a PAUSE) holds the person’s lock; the act on another connection waits, then is DISCARDED_CONSENT_CHANGED (SKIPPED_NOT_PERMITTED for the PAUSE), nothing written', async () => {
    try {
      let w = await committedWorld();
      let r = await race((c) => commandOn(c, 'server_suppress_cognitive_subjects_v1', w.u, ['UNIT', [w.x[5].id]]), (c) => renameOn(c, w, w.e));
      assert.equal(r.firstAnswer.outcome, 'SUPPRESSED', JSON.stringify(r.firstAnswer));
      assert.ok(r.waited !== null && !r.settledWhileOpen, `the act waits for the command (${r.waited})`);
      assert.deepEqual(pick(r.secondAnswer), DISCARDED_CHANGED, JSON.stringify(r.secondAnswer));
      assert.deepEqual(await written(w.u), { items: 0, revisions: 0, statements: 0 }, 'nothing of the act');
      see('C2 (SUPPRESS first)', `command ${r.firstAnswer.outcome}; act waited (${r.waited}) then ${r.secondAnswer.outcome}`);
      w = await committedWorld();
      r = await race((c) => commandOn(c, 'server_pause_cognitive_analysis_v1', w.u), (c) => renameOn(c, w, w.e));
      assert.equal(r.firstAnswer.outcome, 'PAUSED', JSON.stringify(r.firstAnswer));
      assert.ok(r.waited !== null && !r.settledWhileOpen, `the act waits for the pause (${r.waited})`);
      assert.deepEqual(pick(r.secondAnswer), NOT_PERMITTED, JSON.stringify(r.secondAnswer));
      assert.deepEqual(await written(w.u), { items: 0, revisions: 0, statements: 0 }, 'nothing of the act');
      see('C2 (PAUSE first)', `command ${r.firstAnswer.outcome}; act waited (${r.waited}) then ${r.secondAnswer.outcome}`);
    } finally { await eraseCommitted(); }
  });
}

async function main() {
  await a.connect();
  await q("SET lock_timeout = '20s'"); await q("SET statement_timeout = '120s'");
  const report = createScenarioReport('0283', { restore: () => q('RESET ROLE').catch(() => undefined) });
  await scenarios(report);
  await concurrency(report);
  const summary = report.print();
  console.log('0283 OBSERVED OUTCOMES');
  for (const o of observed) console.log(`  ${o.control.padEnd(64)} ${o.outcome}${o.detail ? `  [${o.detail}]` : ''}`);
  if (summary.failed > 0) {
    console.error(`verify-migration-0283 FAILED: ${summary.failed} of ${summary.total}`);
    process.exitCode = 1;
  } else {
    console.log(`verify-migration-0283: every check passed (${summary.total})`);
  }
}

main().catch(async (error) => {
  console.error('verify-migration-0283 FAILED');
  console.error(error);
  process.exitCode = 1;
}).finally(async () => {
  for (const c of [a, ...clients]) await c.end().catch(() => undefined);
});
