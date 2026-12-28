// Real-PostgreSQL verifier for migration 0262 (INTEL-SEMANTIC-REVIEW-01, ARC 1 G2 Closure, package d4): §6A THE EXACT
// DERIVED-KNOWLEDGE BAR (a Reading resting only on barred Memories - a Memory KEPT by an open owner-deletion run included - is
// barred; at the run's end it is kept on its independent evidence and re-evaluated, or erased; deleted content never
// returns), §6B the person's Memory commands under HELD (the database half: FORGET and CORRECT through the one product
// function with every responsibility HELD), and §4 THE REVIEWED OPERATOR REPAIR PATH UNDER HELD. Synthetic data only: no
// provider is called, every text is placeholder text. Every scenario runs inside one transaction that is ROLLED BACK (the
// synthetic consent text included), so nothing is left behind.
//
//   C0  catalogue: 0262's counted edits carried by the live bodies and reversing exactly; the one relation's marked lines and
//       inlinability kept; the review table private, append-only, account-cascaded; the repair service_role's alone, no mode
//       change and no writer call in it, no log statement
//   A1  a Reading resting ONLY on a Memory kept by an open owner-deletion run is barred while the run is open (reading_barred,
//       the one relation, the API filter, the unbarred knowledge items) and read again once the run has ended (DEC-14: the
//       kept Memory is independent valid evidence)
//   A2  a Reading resting on a deleted Memory AND a kept one (0247's READING_KEPT): barred during the run; at the run's end
//       re-evaluated by the confidence core (one evaluation, READING_REEVALUATION APPLIED) and read again
//   A3  a Reading resting only on deleted evidence is erased with it, and the deleted Memory never returns (its re-insert is
//       refused; a Reading citing it again stays barred)
//   A4  mixed evidence (a kept Memory and a live one) is never barred
//   A5  EQUIVALENCE on 16 seeded random worlds (marks of both reasons, open / ended / consent-erasure runs naming Memories and
//       kept Memories, Readings with random supporting / contradicting evidence and topic bindings): live = the per-item
//       REFERENCE of the rule; the pre-0262 body (re-derived by reversing 0262's edits) is a subset; the delta is non-empty
//       where barred-but-unmarked Memories exist and EMPTY in the marks-only worlds (unchanged cases unchanged)
//   B1  every responsibility HELD: the person's FORGET and CORRECT (server_finalize_memory_control_turn_v2, as the API calls
//       it) execute and bind at once; no mode moves
//   R1  the review: refused without one, refused with a malformed one, refused when the reviewer is the operator (and the
//       table's own CHECK refuses it too); nothing written by a refusal
//   R2  a reviewed repair of a HELD operator revert applies through the ledger: the revision written, the held record settled,
//       the review recorded (ids and codes only); a replay answers as recorded; a revision not held, not an operator's, or
//       STEWARDSHIP not HELD is refused
//   R3  evidence integrity: an evidence item resting on a deleted conversation is REJECTED; a revision of a barred topic is
//       DISCARDED_SUPPRESSED by 0236's fence; neither written
//   R4  the legacy writer stays stopped: after a repair STEWARDSHIP is still HELD, the stops are unchanged, the ordinary
//       writer still holds OPERATOR and STEWARDSHIP revisions, and the person's own correction still applies
//   NA1 NEGATIVE CONTROL: 0262's derived-bar edit reversed - A1's Reading is readable while the run is open
//   NA2 NEGATIVE CONTROL: the re-evaluation at the run's end removed - A2's Reading comes back un-evaluated; and made while
//       the run is open (step 7's place before 0262) it is refused by the fence (DISCARDED_SUPPRESSED)
//   NR1 NEGATIVE CONTROL: the review refusal removed - an unreviewed repair applies
//   NR2 NEGATIVE CONTROL: the distinct-reviewer check removed - the table's CHECK still refuses; both removed, it applies
//   NR3 NEGATIVE CONTROL: the evidence check removed - the repair resting on a deleted conversation's evidence applies
//   NR4 NEGATIVE CONTROL: 0236's fence trigger disabled - the barred topic's revision applies
//   NR5 NEGATIVE CONTROL: the writer's HELD rule (0258) removed - the ordinary writer applies an OPERATOR revision under HELD
// RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 2 Stage 5 (0294, QAN-BL-INTEL-43, 2026-12-23; declared): 0294's counted edits of the
// derived Readings (the barred set read once) are undone before the body is compared.
import { before0294 } from './isr-01-0294-anchor.mjs';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import process from 'node:process';
import pg from 'pg';
import { runVerifier } from './public-runtime-verifier-support.mjs';
import { createScenarioReport } from './verifier-scenarios.mjs';
import { EDITED_0262, RESTING_0262, RUN_0262, STEP_0262, declaredEdits0262, referenceHeld0262, reverse0262 } from './isr-01-0262-anchor.mjs';

const URL_ = process.env.DATABASE_URL;
if (!URL_) throw new Error('DATABASE_URL is required. Add it to the ignored local .env file.');
const client = new pg.Client({ connectionString: URL_ });
const q = (s, v = []) => client.query(s, v);
const rows = async (s, v = []) => (await q(s, v)).rows;
const one = async (s, v = []) => (await rows(s, v))[0];
const count = async (s, v = []) => Number((await one(`SELECT (${s}) AS n`, v)).n);
const has = async (rel, id) => (await count(`SELECT count(*) FROM ${rel} WHERE id = $1`, [id])) > 0;
const owner = () => q('RESET ROLE');
const TEXT_VERSION = 'COGNITIVE_ANALYSIS_V9262';
const SCRATCH = 'isr0262_old';
const REPAIR = 'public.server_apply_reviewed_operator_repair_v1(uuid,jsonb,jsonb)';
const REVISION = 'public.server_record_understanding_revision_v1(uuid,jsonb)';
const RESPONSIBILITIES = ['INTERPRETATION', 'RECONCILIATION', 'CONSOLIDATION', 'STEWARDSHIP', 'READING_FORMATION', 'PICTURE', 'INITIATIVE', 'RETRIEVAL'];

// ------------------------------------------------------------------------------------------------------------ helpers
async function server(sql, v = []) {
  await q('SET ROLE service_role');
  try { return await rows(sql, v); } finally { await owner().catch(() => undefined); }
}
async function replica(work) {
  await owner();
  await q("SET LOCAL session_replication_role = 'replica'");
  const out = await work();
  await q("SET LOCAL session_replication_role = 'origin'");
  return out;
}
/** Replaces exactly one occurrence of `from` in the live definition of `fn` and installs it (inside the scenario). */
async function rewrite(fn, from, to) {
  await owner();
  const body = (await one('SELECT pg_get_functiondef($1::regprocedure) d', [fn])).d;
  assert.equal(body.split(from).length - 1, 1, `${fn}: the control's weakening matches once`);
  await q(body.replace(from, () => to));
}

// ----------------------------------------------------------------------------------------------------------- fixtures
async function human() {
  const id = randomUUID();
  await owner();
  await q('INSERT INTO auth.users(id) VALUES ($1)', [id]);
  return id;
}
let textInstalled = false;
async function granted() {
  const u = await human();
  if (!textInstalled) {
    await q("SELECT * FROM cognition_private.install_consent_text_v1($1, 'نص موافقة اصطناعي للتحقق', 'synthetic verifier consent text')", [TEXT_VERSION]);
    textInstalled = true;
  }
  assert.equal((await server('SELECT outcome FROM public.server_grant_cognitive_consent_v1($1, gen_random_uuid(), $2)', [u, TEXT_VERSION]))[0].outcome, 'GRANTED');
  return u;
}
const setMode = (u, responsibility, mode) => q('SELECT * FROM cognition_private.operator_set_activation_mode_v1($1, $2, $3, $4)', [u, responsibility, mode, 'VERIFY_0262']);
const modeOf = async (u, r) => (await server('SELECT mode FROM public.server_activation_mode_v1($1, $2)', [u, r]))[0].mode;
async function newSession(u) {
  const id = randomUUID();
  await owner();
  await q("INSERT INTO public.conversation_sessions (id, user_id, status, channel) VALUES ($1, $2, 'ACTIVE', 'TEXT')", [id, u]);
  return id;
}
async function units(u, s, n) {
  await owner();
  let sp = Number((await one('SELECT coalesce((SELECT current_sp FROM public.session_semantic_clocks WHERE session_id = $1), 0) AS sp', [s])).sp);
  const out = [];
  for (let i = 0; i < n; i += 1) {
    const [turn, batch, unit] = [randomUUID(), randomUUID(), randomUUID()];
    sp += 1;
    await q("INSERT INTO public.conversation_turns (id, session_id, user_id, role, status, content) VALUES ($1, $2, $3, 'USER', 'COMPLETED', 'x')", [turn, s, u]);
    await q(`INSERT INTO public.conversation_unit_commit_batches (id, user_id, session_id, source_turn_id, canonical_fingerprint, source_content_sha256,
               unit_count, evaluator_version, policy_version, segmentation_provider, segmentation_model, segmentation_prompt_version)
             VALUES ($1, $2, $3, $4, sha256($5::bytea), sha256($5::bytea), 1, 'v1', 'v1', 'PROBE', 'probe', 'v1')`, [batch, u, s, turn, Buffer.from(`${s}:${turn}`)]);
    await q(`INSERT INTO public.conversation_units (id, user_id, session_id, source_turn_id, commit_batch_id, source_role, speaker_state, source_modality,
               ordinal_within_turn, source_span_start, source_span_end, committed_text, source_content_sha256, session_position)
             VALUES ($1, $2, $3, $4, $5, 'USER', 'RESOLVED', 'TEXT', 0, 0, 1, 'x', sha256(convert_to('x', 'UTF8')), $6)`, [unit, u, s, turn, batch, sp]);
    out.push({ id: unit, sp, s, turn });
  }
  await q(`INSERT INTO public.session_semantic_clocks (session_id, user_id, current_sp) VALUES ($1, $2, $3)
           ON CONFLICT (session_id) DO UPDATE SET current_sp = excluded.current_sp`, [s, u, sp]);
  return out;
}
/** A topic established at `unit` (its identity only; written around the triggers: an earlier, LEGACY understanding). */
async function topic(u, unit) {
  const [id, focus] = [randomUUID(), randomUUID()];
  await replica(async () => {
    await q(`INSERT INTO public.conversation_emerging_focuses (id, user_id, session_id, grounding_handle_id, started_cu_id, started_sp, started_event_sequence)
             VALUES ($1, $2, $3, gen_random_uuid(), $4, $5, 1)`, [focus, u, unit.s, unit.id, unit.sp]);
    await q(`INSERT INTO public.conversation_threads (id, user_id, grounding_emerging_focus_id, established_session_id, established_cu_id, established_sp,
               established_event_sequence, establishment_path) VALUES ($1, $2, $3, $4, $5, $6, 2, 'TE-01')`, [id, u, focus, unit.s, unit.id, unit.sp]);
  });
  return id;
}
/** The person's explicit "remember" in `unit`'s conversation: the Memory rests on that conversation (0256's fixture). */
async function remembered(u, unit) {
  const m = randomUUID();
  await replica(async () => {
    const command = randomUUID();
    await q(`INSERT INTO public.memories (id, user_id, scope, type, content, source, confidence, importance, status)
             VALUES ($1, $2, 'USER', 'PERSONAL_FACT', 'synthetic fixture memory', 'USER_STATED', 0.9, 0.5, 'ACTIVE')`, [m, u]);
    await q(`INSERT INTO public.memory_control_commands (id, user_id, session_id, source_turn_id, kind, outcome, result_memory_id)
             VALUES ($1, $2, $3, $4, 'REMEMBER', 'REMEMBERED', $5)`, [command, u, unit.s, unit.turn, m]);
    await q("INSERT INTO public.memory_subject_attributions (memory_id, user_id, subject, basis, command_id) VALUES ($1, $2, 'SELF', 'EXPLICIT_STATEMENT', $3)", [m, u, command]);
  });
  return m;
}
const reconfirmed = (u, unit, m) => replica(() => q(`INSERT INTO public.memory_control_commands (id, user_id, session_id, source_turn_id, kind, outcome,
    target_memory_id, result_memory_id) VALUES (gen_random_uuid(), $1, $2, $3, 'REMEMBER', 'RECONFIRMED', $4, $4)`, [u, unit.s, unit.turn, m]));
async function reading(u, supporting, contradicting = []) {
  const id = randomUUID();
  await replica(() => q(`INSERT INTO public.hypotheses (id, user_id, statement, type, domain, scope, origin, status, supporting_evidence_ids, contradicting_evidence_ids)
           VALUES ($1, $2, 'synthetic fixture reading', 'BEHAVIORAL', 'GENERAL', 'PERSONAL', 'SYSTEM_GENERATED', 'CANDIDATE', $3, $4)`,
  [id, u, supporting.map((m) => `memory:${m}`), contradicting.map((m) => `memory:${m}`)]));
  return id;
}
/** A 0238 evidence item about `subject` resting on `unit` (speaker USER, owner STATED), through its own triggers. */
async function item(u, unit, subject) {
  const id = randomUUID();
  await owner();
  await q(`INSERT INTO cognition_private.evidence_items (id, user_id, responsibility, item_class, item_kind, subject_id)
           VALUES ($1, $2, 'CONSOLIDATION', 'KNOWLEDGE', 'MEMORY_FACT', $3)`, [id, u, subject]);
  await q(`INSERT INTO cognition_private.evidence_references (item_id, reference_ordinal, user_id, cu_id, speaker, owner)
           VALUES ($1, 0, $2, $3, 'USER', 'STATED')`, [id, u, unit.id]);
  return id;
}

// ------------------------------------------------------------------------------------------------ commands and readers
const del = async (u, kind, id) => (await server('SELECT outcome FROM public.server_delete_my_cognitive_subject_v1($1, gen_random_uuid(), $2, $3)', [u, kind, id]))[0].outcome;
const suppress = async (u, kind, ids) => (await server('SELECT * FROM public.server_suppress_cognitive_subjects_v1($1, gen_random_uuid(), $2, $3::uuid[])', [u, kind, ids]))[0].outcome;
const runOf = async (u, kind, id) => one('SELECT * FROM cognition_private.erasure_runs WHERE user_id = $1 AND subject_kind = $2 AND subject_id = $3', [u, kind, id]);
const pass = async (run, budget) => (await server('SELECT * FROM public.server_erase_cognitive_run_v1($1, $2)', [run, budget]))[0];
async function erase(run) {
  for (let i = 0; i < 60; i += 1) {
    const r = await pass(run, 64);
    if (!['IN_PROGRESS', 'RETRY'].includes(r.outcome)) return r.outcome;
  }
  throw new Error('the erasure did not finish');
}
/** Expands the run and takes ONE step, so it stays open (EXPANDED). */
async function openRun(run) {
  const r = await pass(run, 1);
  assert.equal(r.outcome, 'IN_PROGRESS', 'the run is open');
  assert.equal((await one('SELECT state FROM cognition_private.erasure_runs WHERE id = $1', [run])).state, 'EXPANDED');
}
const kinds = async (run, id) => (await rows('SELECT kind FROM cognition_private.erasure_run_subjects WHERE run_id = $1 AND id = $2 ORDER BY 1', [run, id])).map((r) => r.kind);
const readingBarred = async (u, r) => (await one('SELECT cognition_private.reading_barred_v1($1, $2) b', [u, r])).b;
/** Every reader of the bar, for Reading `r`: [reading_barred, in the relation, withheld by the API filter, absent from the unbarred items]. */
async function barredEverywhere(u, r) {
  return [
    await readingBarred(u, r),
    (await count("SELECT count(*) FROM cognition_private.barred_set_v1($1) b WHERE b.kind = 'READING' AND b.id = $2", [u, r])) > 0,
    (await server("SELECT subject_id FROM public.server_cognition_read_filter_v1($1, 'READING', $2)", [u, [r]])).length === 0,
    (await count("SELECT count(*) FROM cognition_private.unbarred_knowledge_items_v1($1) i WHERE i.item_kind = 'READING' AND i.item_id = $2", [u, r])) === 0,
  ];
}
const evaluations = (r) => count('SELECT count(*) FROM public.confidence_evaluations WHERE target_id = $1', [r]);
const reevaluation = async (u, r) => (await rows("SELECT outcome FROM cognition_private.decision_records WHERE user_id = $1 AND decision_kind = 'READING_REEVALUATION' AND subject_ids[1] = $2",
  [u, r])).map((x) => x.outcome);

/** Two conversations: Mk remembered in A and reconfirmed in B (KEPT when A is deleted), Ma remembered only in A (erased). */
async function keptWorld() {
  const u = await human();
  const [A, B] = [await newSession(u), await newSession(u)];
  const [a1, a2] = await units(u, A, 2);
  const [b1, b2] = await units(u, B, 2);
  const mk = await remembered(u, a1);
  await reconfirmed(u, b1, mk);
  const ma = await remembered(u, a2);
  const live = await remembered(u, b2);
  return { u, A, B, mk, ma, live };
}

// ---------------------------------------------------------------------------------------------- the revision fixtures
const revisionOf = (t, extra = {}) => ({ revisionId: randomUUID(), kind: 'NAME', author: 'OPERATOR', reasonCode: 'VERIFY_0262', basisRevisionId: null,
  threadId: t, nameText: 'اسم اصطناعي', ...extra });
const write = async (u, rev) => (await server(`SELECT * FROM ${REVISION.replace('(uuid,jsonb)', '')}($1, $2::jsonb)`, [u, JSON.stringify(rev)]))[0];
const repair = (u, review, revs) => server(`SELECT * FROM ${REPAIR.replace('(uuid,jsonb,jsonb)', '')}($1, $2::jsonb, $3::jsonb)`,
  [u, review === null ? null : JSON.stringify(review), JSON.stringify(revs)]);
const review = (extra = {}) => ({ operatorId: randomUUID(), reviewerId: randomUUID(), reasonCode: 'BULK_REVERT_REVIEWED', ...extra });
/** A granted person with STEWARDSHIP HELD and a topic; `held` operator reverts recorded HELD_OWED by the ordinary writer. */
async function heldWorld(n = 1) {
  const u = await granted();
  const s = await newSession(u);
  const [unit, other] = await units(u, s, 2);
  const t = await topic(u, unit);
  await setMode(u, 'STEWARDSHIP', 'HELD');
  const held = [];
  for (let i = 0; i < n; i += 1) {
    const rev = revisionOf(t);
    assert.equal((await write(u, rev)).outcome, 'HELD_OWED', 'HELD: the operator revert is owed (the default)');
    held.push(rev);
  }
  return { u, s, unit, other, t, held };
}
const written = (id) => count('SELECT count(*) FROM cognition_private.understanding_revisions WHERE id = $1', [id]);
const reviews = (u) => count('SELECT count(*) FROM cognition_private.operator_repair_reviews WHERE user_id = $1', [u]);
const owedOpen = (u, id) => count(`SELECT count(*) FROM cognition_private.decision_records d WHERE d.user_id = $1 AND d.outcome = 'HELD_OWED'
    AND d.subject_ids[1] = $2 AND cognition_private.owed_unsettled_v1(d)`, [u, id]);

// ---------------------------------------------------------------------------------------------------------- catalogue
async function catalogue(report) {
  await report.section('C0 catalogue: the counted edits, the one relation kept, the review table and the repair private and bounded', async () => {
    assert.deepEqual(EDITED_0262, [RESTING_0262, STEP_0262, RUN_0262], 'the declared edits are exactly these three functions');
    for (const fn of EDITED_0262) {
      const live = before0294((await one('SELECT pg_get_functiondef($1::regprocedure) d', [fn])).d.replace(/\r\n/gu, '\n'));
      for (const e of declaredEdits0262(fn)) assert.equal(live.split(e.to).length - 1, e.count, `${fn}: carries 0262's edit`);
      assert.ok(!reverse0262(live, fn).includes('0262'), `${fn}: reverses to the pre-0262 body`);
    }
    const resting = (await one('SELECT prosrc FROM pg_proc WHERE oid = $1::regprocedure', [RESTING_0262])).prosrc;
    assert.ok(resting.includes('THEN substr(e, 8)::uuid END') && resting.includes('v_closure := v_barred || cognition_private.memory_deletion_closure_v1(p_user_id, v_barred);'),
      '0259\'s probe and 0249\'s FORGET chain closure kept');
    const set = (await one("SELECT prosrc FROM pg_proc WHERE oid = 'cognition_private.barred_set_v1(uuid)'::regprocedure")).prosrc;
    assert.ok(set.includes('unnest(cognition_private.readings_resting_on_barred_memories_v1(p_user_id)) r(id) UNION ALL -- ISR-01 0249 DEC-11: derived Readings'),
      'the one relation keeps 0249\'s marked line byte for byte');
    assert.equal(await count(`SELECT count(*) FROM pg_proc WHERE oid IN ('cognition_private.barred_subjects_v1(uuid)'::regprocedure,
      'cognition_private.barred_set_v1(uuid)'::regprocedure) AND NOT prosecdef AND proconfig IS NULL AND provolatile = 's' AND prolang = (SELECT oid FROM pg_language WHERE lanname = 'sql')`), 2,
    'the relations stay inlinable SQL');
    // The review table.
    const t = await one(`SELECT c.relrowsecurity rls, pg_get_userbyid(c.relowner) o FROM pg_class c WHERE c.oid = 'cognition_private.operator_repair_reviews'::regclass`);
    assert.deepEqual([t.rls, t.o], [true, 'postgres']);
    for (const role of ['anon', 'authenticated', 'service_role']) {
      assert.equal((await one("SELECT has_table_privilege($1, 'cognition_private.operator_repair_reviews', 'SELECT,INSERT,UPDATE,DELETE') p", [role])).p, false, `${role}: no privilege on the reviews`);
    }
    assert.equal(await count("SELECT count(*) FROM account_erasure_private.coverage_registry WHERE relation = 'cognition_private.operator_repair_reviews' AND coverage = 'ACCOUNT_CASCADE'"), 1);
    assert.equal(await count("SELECT count(*) FROM pg_trigger WHERE tgrelid = 'cognition_private.operator_repair_reviews'::regclass AND tgfoid = 'cognition_private.guard_append_only_v1()'::regprocedure"), 1, 'append-only');
    const cols = (await rows(`SELECT attname, format_type(atttypid, atttypmod) t FROM pg_attribute WHERE attrelid = 'cognition_private.operator_repair_reviews'::regclass
      AND attnum > 0 AND NOT attisdropped ORDER BY attnum`)).map((r) => `${r.attname}:${r.t}`);
    assert.deepEqual(cols, ['id:uuid', 'user_id:uuid', 'responsibility:text', 'operator_id:uuid', 'reviewer_id:uuid', 'reason_code:text', 'revision_ids:uuid[]',
      'recorded_at:timestamp with time zone'], 'ids and codes only');
    // The repair.
    for (const [role, can] of [['service_role', true], ['authenticated', false], ['anon', false]]) {
      assert.equal((await one('SELECT has_function_privilege($1, $2, \'EXECUTE\') p', [role, REPAIR])).p, can, `${role} on the repair`);
    }
    const src = (await one('SELECT prosrc, prosecdef, proconfig FROM pg_proc WHERE oid = $1::regprocedure', [REPAIR]));
    assert.ok(src.prosecdef && src.proconfig.includes('search_path=""'));
    assert.ok(!/RAISE (NOTICE|LOG|INFO|WARNING|DEBUG)|operator_set_activation_mode_v1|activation_modes|server_record_understanding_revision_v1|set_config/u.test(src.prosrc),
      'no log, no mode change, no writer call');
    assert.equal(await count(`SELECT count(*) FROM pg_roles r CROSS JOIN pg_proc p WHERE r.rolname IN ('anon', 'authenticated', 'service_role')
      AND p.pronamespace = 'cognition_private'::regnamespace AND has_function_privilege(r.rolname, p.oid, 'EXECUTE')`), 0, 'no application role executes an internal');
    assert.equal(await count('SELECT count(*) FROM cognition_private.consent_texts'), 0, 'the consent catalogue is empty');
    assert.equal(await count("SELECT count(*) FROM cognition_private.activation_modes WHERE mode <> 'LEGACY'"), 0, 'nobody activated');
  });
}

// ----------------------------------------------------------------------------------------------------------- §6A
async function derived(report, scenario) {
  await scenario('A1 a Reading resting only on a KEPT Memory of an open run is barred everywhere while the run is open, read again after it', async () => {
    const w = await keptWorld();
    const r = await reading(w.u, [w.mk]);
    assert.deepEqual(await barredEverywhere(w.u, r), [false, false, false, false], 'before the deletion it is read');
    assert.equal(await del(w.u, 'SESSION', w.A), 'DELETED');
    const run = await runOf(w.u, 'SESSION', w.A);
    assert.deepEqual(await kinds(run.id, w.mk), ['MEMORY_KEPT'], 'the Memory is kept on its independent support');
    assert.deepEqual(await barredEverywhere(w.u, r), [true, true, true, true], 'the derived bar from the deletion\'s commit');
    await openRun(run.id);
    assert.deepEqual(await barredEverywhere(w.u, r), [true, true, true, true], 'barred while the run is open');
    assert.equal(await erase(run.id), 'ERASED');
    assert.deepEqual(await barredEverywhere(w.u, r), [false, false, false, false], 'DEC-14: read again on its kept, independent evidence');
    assert.equal(await has('public.hypotheses', r), true);
  });
  await scenario('A2 a Reading resting on a deleted and a kept Memory: barred during the run, re-evaluated at its end, kept and withheld', async () => {
    const w = await keptWorld();
    const r = await reading(w.u, [w.ma, w.mk]);
    assert.equal(await del(w.u, 'SESSION', w.A), 'DELETED');
    const run = await runOf(w.u, 'SESSION', w.A);
    await openRun(run.id);
    assert.deepEqual(await kinds(run.id, r), ['READING_KEPT'], '0247\'s multi-source rule keeps it');
    assert.deepEqual(await barredEverywhere(w.u, r), [true, true, true, true], 'barred while the run is open');
    assert.equal(await evaluations(r), 0);
    assert.equal(await erase(run.id), 'ERASED');
    assert.equal(await has('public.memories', w.ma), false, 'the deleted Memory is erased');
    assert.deepEqual(await reevaluation(w.u, r), ['APPLIED'], 'one re-evaluation, at the run\'s end');
    assert.equal(await evaluations(r), 1, 'by the existing confidence core');
    // RE-ANCHORED by 0313 (2026-12-26, declared; the Product Owner's decision of 2026-12-25, QAN-BL-INTEL-47 item 2): kept, and not read again
    // with the text it had; the bar itself is lifted as before, the withholding of 0307 holds it.
    assert.equal((await rows('SELECT cognition_private.reading_withheld_v1($1, $2) AS w', [w.u, r]))[0].w, true, 'withheld: its text carries what was deleted');
    assert.deepEqual(await barredEverywhere(w.u, r), [false, false, true, true], 'no bar is left on it, and neither the filter nor retrieval gives it');
    assert.equal(await pass(run.id, 64).then((x) => x.outcome), 'ALREADY_FINISHED');
    assert.equal(await evaluations(r), 1, 'idempotent');
  });
  await scenario('A3 a Reading resting only on deleted evidence is erased; the deleted Memory never returns', async () => {
    const w = await keptWorld();
    const r = await reading(w.u, [w.ma]);
    assert.equal(await del(w.u, 'SESSION', w.A), 'DELETED');
    const run = await runOf(w.u, 'SESSION', w.A);
    assert.deepEqual(await kinds(run.id, r), ['READING']);
    assert.equal(await readingBarred(w.u, r), true, 'barred from the commit');
    assert.equal(await erase(run.id), 'ERASED');
    assert.deepEqual([await has('public.hypotheses', r), await has('public.memories', w.ma)], [false, false], 'erased');
    await q('SAVEPOINT back');
    const e = await q(`INSERT INTO public.memories (id, user_id, scope, type, content, source, confidence, importance, status)
       VALUES ($1, $2, 'USER', 'PERSONAL_FACT', 'rebuilt', 'USER_STATED', 0.9, 0.5, 'ACTIVE')`, [w.ma, w.u]).then(() => null, (x) => x);
    await q('ROLLBACK TO SAVEPOINT back');
    assert.ok(e && /COGNITION_ERASED_SUBJECT_CANNOT_RETURN/u.test(e.message), `the deleted Memory cannot return (${e?.message})`);
    const again = await reading(w.u, [w.ma]);
    assert.equal(await readingBarred(w.u, again), true, 'a Reading citing the deleted Memory again stays barred (its closure row)');
  });
  await scenario('A4 a Reading with a kept Memory and a live one is never barred', async () => {
    const w = await keptWorld();
    const r = await reading(w.u, [w.mk, w.live]);
    const r2 = await reading(w.u, [w.live], [w.mk]);
    assert.equal(await del(w.u, 'SESSION', w.A), 'DELETED');
    const run = await runOf(w.u, 'SESSION', w.A);
    await openRun(run.id);
    assert.deepEqual([await readingBarred(w.u, r), await readingBarred(w.u, r2)], [false, false], 'a live support keeps it');
    assert.equal(await erase(run.id), 'ERASED');
    assert.deepEqual([await readingBarred(w.u, r), await readingBarred(w.u, r2)], [false, false]);
  });

  await scenario('A5 EQUIVALENCE on 16 random worlds: live = the per-item reference; pre-0262 a subset; the delta only where barred Memories are unmarked', async () => {
    await owner();
    await q(`CREATE SCHEMA ${SCRATCH}`);
    const live = before0294((await one('SELECT pg_get_functiondef($1::regprocedure) d', [RESTING_0262])).d.replace(/\r\n/gu, '\n'));
    const pre = reverse0262(live, RESTING_0262);
    const head = 'FUNCTION cognition_private.readings_resting_on_barred_memories_v1(';
    await q(pre.replace(head, `FUNCTION ${SCRATCH}.readings_resting_on_barred_memories_v1(`));
    await q(referenceHeld0262(pre).replace(head, `FUNCTION ${SCRATCH}.reference_v1(`));
    let delta = 0;
    for (let seed = 1; seed <= 16; seed += 1) {
      const marksOnly = seed > 12;
      const u = await randomWorld(seed, marksOnly);
      const sets = await one(`SELECT ARRAY(SELECT x FROM unnest(cognition_private.readings_resting_on_barred_memories_v1($1)) x ORDER BY 1) live,
          ARRAY(SELECT x FROM unnest(${SCRATCH}.readings_resting_on_barred_memories_v1($1)) x ORDER BY 1) old,
          ARRAY(SELECT x FROM unnest(${SCRATCH}.reference_v1($1)) x ORDER BY 1) ref`, [u]);
      assert.deepEqual(sets.live, sets.ref, `seed ${seed}: live = the per-item reference`);
      assert.ok(sets.old.every((x) => sets.live.includes(x)), `seed ${seed}: nothing barred before is un-barred`);
      const d = sets.live.filter((x) => !sets.old.includes(x));
      if (marksOnly) assert.equal(d.length, 0, `seed ${seed}: marks only - unchanged`);
      for (const x of d) {
        assert.ok(await count(`SELECT count(*) FROM public.hypotheses h, unnest(h.supporting_evidence_ids || h.contradicting_evidence_ids) e
            WHERE h.id = $1 AND e LIKE 'memory:%' AND cognition_private.subject_barred_v1($2, 'MEMORY', substr(e, 8)::uuid)
              AND NOT EXISTS (SELECT 1 FROM cognition_private.suppression_marks m WHERE m.user_id = $2 AND m.subject_kind = 'MEMORY' AND 'memory:' || m.subject_id::text = e)`, [x, u]) > 0,
        `seed ${seed}: a newly barred Reading cites a barred, unmarked Memory`);
      }
      for (const x of sets.live) assert.equal(await readingBarred(u, x), true, `seed ${seed}: the one relation bars it`);
      delta += d.length;
    }
    assert.ok(delta > 0, `the rule is exercised (${delta} newly barred Readings)`);
  });
}

/** A seeded random world (Memories, marks of both reasons, runs of every state, Readings with evidence and bindings). */
async function randomWorld(seed, marksOnly) {
  let s = seed * 2654435761 % 4294967296;
  const rnd = () => { s = (s * 1664525 + 1013904223) % 4294967296; return s / 4294967296; };
  const u = await human();
  const S = await newSession(u);
  const us = await units(u, S, 3);
  const threads = [await topic(u, us[0]), await topic(u, us[1]), await topic(u, us[2])];
  const mems = Array.from({ length: 8 }, () => randomUUID());
  await replica(async () => {
    for (const m of mems) {
      if (rnd() < 0.8) {
        await q(`INSERT INTO public.memories (id, user_id, type, content, source, confidence, importance, status)
                 VALUES ($1, $2, 'PERSONAL_FACT', 'synthetic', 'USER_STATED', 0.9, 0.5, 'ACTIVE')`, [m, u]);
      }
      if (rnd() < 0.2) {
        await q("INSERT INTO cognition_private.suppression_marks (user_id, subject_kind, subject_id, reason, command_id) VALUES ($1, 'MEMORY', $2, $3, gen_random_uuid())",
          [u, m, rnd() < 0.5 ? 'OWNER_DELETION' : 'CONSENT_ERASURE']);
      }
    }
    for (const t of threads) {
      if (rnd() < 0.25) await q("INSERT INTO cognition_private.suppression_marks (user_id, subject_kind, subject_id, reason, command_id) VALUES ($1, 'THREAD', $2, 'OWNER_DELETION', gen_random_uuid())", [u, t]);
    }
    if (!marksOnly) {
      for (const [state, origin] of [['EXPANDED', 'OWNER_DELETION'], ['PENDING', 'OWNER_DELETION'], ['ERASED', 'OWNER_DELETION'], ['EXPANDED', 'CONSENT_ERASURE']]) {
        const run = randomUUID();
        if (origin === 'OWNER_DELETION') {
          await q(`INSERT INTO cognition_private.erasure_runs (id, user_id, origin, subject_kind, subject_id, command_id, state, expanded_at, finished_at)
                   VALUES ($1, $2, 'OWNER_DELETION', 'SESSION', gen_random_uuid(), gen_random_uuid(), $3, CASE WHEN $3 <> 'PENDING' THEN clock_timestamp() END,
                           CASE WHEN $3 = 'ERASED' THEN clock_timestamp() END)`, [run, u, state]);
        } else {
          await q(`INSERT INTO cognition_private.erasure_runs (id, user_id, origin, withdrawn_at, state, expanded_at)
                   VALUES ($1, $2, 'CONSENT_ERASURE', clock_timestamp(), 'EXPANDED', clock_timestamp())`, [run, u]);
        }
        for (const m of mems) {
          const x = rnd();
          const kind = x < 0.12 ? 'MEMORY' : x < 0.3 ? 'MEMORY_KEPT' : null;
          if (kind) await q('INSERT INTO cognition_private.erasure_run_subjects (run_id, user_id, kind, id) VALUES ($1, $2, $3, $4)', [run, u, kind, m]);
        }
        for (const t of threads) {
          if (rnd() < 0.15) await q('INSERT INTO cognition_private.erasure_run_subjects (run_id, user_id, kind, id) VALUES ($1, $2, $3, $4)', [run, u, rnd() < 0.5 ? 'THREAD' : 'THREAD_KEPT', t]);
        }
      }
    }
    // Distinct ids, supporting and contradicting disjoint (the table's checks): a shuffled pool, cut in two.
    const pool = () => [...mems.map((m) => `memory:${m}`), `other:${randomUUID()}`].map((x) => [rnd(), x]).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
    for (let i = 0; i < 14; i += 1) {
      const r = randomUUID();
      const [p, k, j] = [pool(), Math.floor(rnd() * 4), Math.floor(rnd() * 2)];
      await q(`INSERT INTO public.hypotheses (id, user_id, statement, type, domain, scope, origin, status, supporting_evidence_ids, contradicting_evidence_ids)
               VALUES ($1, $2, 'synthetic', 'BEHAVIORAL', 'GENERAL', 'PERSONAL', 'SYSTEM_GENERATED', 'CANDIDATE', $3, $4)`,
      [r, u, p.slice(0, k), p.slice(k, k + j)]);
      if (rnd() < 0.3) {
        await q(`INSERT INTO public.thread_reading_bindings (binding_id, user_id, session_id, thread_id, hypothesis_id, bound_sp, bound_event_sequence, world_version)
                 VALUES (gen_random_uuid(), $1, $2, $3, $4, 1, 1, 1)`, [u, S, threads[Math.floor(rnd() * 3)], r]);
      }
    }
  });
  return u;
}

// ----------------------------------------------------------------------------------------------------------- §6B (DB)
async function commands(report, scenario) {
  await scenario('B1 every responsibility HELD: the person\'s FORGET and CORRECT execute through the one product function and bind at once', async () => {
    const u = await granted();
    for (const r of RESPONSIBILITIES) await setMode(u, r, 'HELD');
    const s = await newSession(u);
    const V2 = 'SELECT * FROM public.server_finalize_memory_control_turn_v2($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23)';
    const turn = async () => {
      const id = randomUUID();
      await q(`INSERT INTO public.conversation_turns (id, session_id, user_id, role, status, content, processing_path, routing_reason)
               VALUES ($1, $2, $3, 'USER', 'GENERATING', 'synthetic fixture turn', 'FAST', 'RUNTIME_ROUTING_V2_FAST_DEFAULT')`, [id, s, u]);
      return id;
    };
    // The person's own REMEMBER, through the same function (also under HELD).
    const rememberNow = async (content) => {
      const id = randomUUID();
      const out = await server(V2, [s, u, await turn(), randomUUID(), 'REMEMBER', 'REMEMBERED', null, id, 'PERSONAL_FACT', content, 0.98, 0.65, null, [], null,
        'SELF', null, 'reply:REMEMBERED', null, 'reply:EXISTING', randomUUID(), null, null]);
      assert.deepEqual(out.map((r) => r.outcome), ['REMEMBERED'], `REMEMBER under HELD: ${JSON.stringify(out.map((r) => r.outcome))}`);
      return id;
    };
    const [m1, m2] = [await rememberNow('ذكرى اصطناعية أولى'), await rememberNow('ذكرى اصطناعية ثانية')];
    const forgot = await server(V2, [s, u, await turn(), randomUUID(), 'FORGET', 'FORGOTTEN', m1, null, null, null, null, null, null, [], null, null, null,
      'reply:FORGOTTEN', 'reply:TARGET_CHANGED', null, randomUUID(), null, null]);
    assert.deepEqual(forgot.map((r) => r.outcome), ['FORGOTTEN'], 'FORGET under HELD');
    // 0249's binding fires at the commit of the deleting transaction (a deferred constraint trigger); the scenario is rolled
    // back, so the commit point is reached by firing the deferred triggers now.
    await q('SET CONSTRAINTS ALL IMMEDIATE');
    assert.equal(await count("SELECT count(*) FROM cognition_private.suppression_marks WHERE user_id = $1 AND subject_kind = 'MEMORY' AND subject_id = $2", [u, m1]), 1, 'bound at once');
    // RE-ANCHORED by 0310 (QAN-BL-INTEL-49; declared): until what is stored was read for the matter, what was known before the forgetting is held;
    // what is said after it is not. This scenario is one transaction, so one instant: the forgetting is put just before what follows it.
    assert.deepEqual(await server("SELECT subject_id FROM public.server_cognition_read_filter_v1($1, 'MEMORY', $2)", [u, [m1, m2]]), [], 'held until it was read');
    await q("UPDATE cognition_private.forget_scopes SET confirmed_at = now() - interval '1 millisecond' WHERE user_id = $1", [u]);
    const fresh = randomUUID();
    const corrected = await server(V2, [s, u, await turn(), randomUUID(), 'CORRECT', 'CORRECTED', m2, fresh, 'PERSONAL_FACT', 'ملاحظة مصححة اصطناعية', 0.98, 0.65, null, [],
      null, null, null, 'reply:CORRECTED', 'reply:TARGET_CHANGED', 'reply:EXISTING', randomUUID(), null, null]);
    assert.deepEqual(corrected.map((r) => r.outcome), ['CORRECTED'], `CORRECT under HELD: ${JSON.stringify(corrected.map((r) => r.outcome))}`);
    assert.equal(await has('public.memories', fresh), true, 'the correction is written');
    assert.deepEqual((await server("SELECT subject_id FROM public.server_cognition_read_filter_v1($1, 'MEMORY', $2)", [u, [m1, fresh]])).map((r) => r.subject_id), [fresh],
      'the forgotten Memory is never supplied; the correction is');
    for (const r of RESPONSIBILITIES) assert.equal(await modeOf(u, r), 'HELD', 'no command moves a mode');
  });
}

// ------------------------------------------------------------------------------------------------------------ §4
async function repairPath(report, scenario) {
  await scenario('R1 the review: refused without one, malformed, or with the operator as reviewer; nothing written', async () => {
    const w = await heldWorld();
    const rev = w.held[0];
    const op = randomUUID();
    for (const [rv, code] of [[null, 'REPAIR_REVIEW_REQUIRED'], [{}, 'REPAIR_REVIEW_REQUIRED'], [review({ reviewerId: undefined }), 'REPAIR_REVIEW_REQUIRED'],
      [review({ reasonCode: 'no reason' }), 'REPAIR_REVIEW_REQUIRED'], [review({ note: 'x' }), 'REPAIR_REVIEW_REQUIRED'],
      [{ operatorId: op, reviewerId: op, reasonCode: 'BULK_REVERT_REVIEWED' }, 'REPAIR_REVIEWER_NOT_DISTINCT']]) {
      const out = await repair(w.u, rv, [rev]);
      assert.deepEqual(out.map((r) => [r.outcome, r.reason_code, r.revision_id]), [['REFUSED', code, null]], `refused: ${code}`);
    }
    assert.deepEqual([await written(rev.revisionId), await reviews(w.u), await owedOpen(w.u, rev.revisionId)], [0, 0, 1], 'nothing written; still owed');
    await q('SAVEPOINT direct');
    const e = await q(`INSERT INTO cognition_private.operator_repair_reviews (user_id, operator_id, reviewer_id, reason_code, revision_ids)
      VALUES ($1, $2, $2, 'BULK_REVERT_REVIEWED', ARRAY[$3::uuid])`, [w.u, op, rev.revisionId]).then(() => null, (x) => x);
    await q('ROLLBACK TO SAVEPOINT direct');
    assert.equal(e?.code, '23514', 'the table refuses operator = reviewer too');
  });
  await scenario('R2 a reviewed repair applies through the ledger, settles the held record, records the review; the scope refusals', async () => {
    const w = await heldWorld(2);
    const [rev, rev2] = w.held;
    const rv = review();
    const out = await repair(w.u, rv, [rev]);
    assert.deepEqual(out.map((r) => [r.outcome, r.reason_code, r.revision_id]), [['APPLIED', 'OPERATOR_REPAIR_REVIEWED', rev.revisionId]]);
    assert.equal(await written(rev.revisionId), 1, 'the revision is written');
    assert.equal((await one('SELECT author FROM cognition_private.understanding_revisions WHERE id = $1', [rev.revisionId])).author, 'OPERATOR');
    assert.equal(await owedOpen(w.u, rev.revisionId), 0, 'the held record is settled');
    assert.equal(await owedOpen(w.u, rev2.revisionId), 1, 'the other held revert stays owed');
    const rec = await one('SELECT * FROM cognition_private.operator_repair_reviews WHERE id = $1', [out[0].review_id]);
    assert.deepEqual([rec.operator_id, rec.reviewer_id, rec.reason_code, rec.revision_ids], [rv.operatorId, rv.reviewerId, rv.reasonCode, [rev.revisionId]]);
    assert.deepEqual((await rows(`SELECT outcome, reason_code, subject_ids FROM cognition_private.decision_records WHERE user_id = $1 AND decision_kind = 'UNDERSTANDING_REVISION'
      AND subject_ids[1] = $2 AND outcome = 'APPLIED'`, [w.u, rev.revisionId])).map((r) => [r.outcome, r.reason_code, r.subject_ids]),
    [['APPLIED', 'OPERATOR_REPAIR_REVIEWED', [rev.revisionId, w.t, out[0].review_id]]], 'one content-free record naming the review');
    const current = JSON.stringify(await server('SELECT * FROM public.server_read_understanding_current_v1($1, $2)', [w.u, [w.t]]));
    assert.ok(current.includes('اسم اصطناعي'), 'the repaired name is what is read');
    assert.deepEqual((await repair(w.u, review(), [rev])).map((r) => [r.outcome, r.reason_code]), [['APPLIED', 'REPAIR_ALREADY_APPLIED']], 'a replay answers as recorded');
    // Scope.
    assert.deepEqual((await repair(w.u, review(), [revisionOf(w.t)])).map((r) => [r.outcome, r.reason_code]), [['REFUSED', 'REPAIR_NOT_HELD_OWED']], 'never held: refused');
    assert.deepEqual((await repair(w.u, review(), [{ ...rev2, author: 'STEWARDSHIP' }])).map((r) => [r.outcome, r.reason_code]), [['REFUSED', 'REPAIR_NOT_AN_OPERATOR_REVISION']]);
    assert.deepEqual((await repair(w.u, review(), [{ ...rev2, threadId: randomUUID() }])).map((r) => [r.outcome, r.reason_code]), [['REFUSED', 'REPAIR_NOT_HELD_OWED']], 'another topic');
    const other = await granted();
    assert.deepEqual((await repair(other, review(), [rev2])).map((r) => [r.outcome, r.reason_code]), [['REFUSED', 'REPAIR_STEWARDSHIP_NOT_HELD']], 'another person (LEGACY)');
    await setMode(w.u, 'STEWARDSHIP', 'ACTIVE');
    assert.deepEqual((await repair(w.u, review(), [rev2])).map((r) => [r.outcome, r.reason_code]), [['REFUSED', 'REPAIR_STEWARDSHIP_NOT_HELD']], 'ACTIVE: the ordinary writer');
    assert.equal(await written(rev2.revisionId), 0);
  });
  await scenario('R3 evidence integrity: evidence of a deleted conversation REJECTED; a barred topic DISCARDED_SUPPRESSED by the fence; neither written', async () => {
    const w = await heldWorld();
    const s2 = await newSession(w.u);
    const [gone] = await units(w.u, s2, 1);
    const valid = await item(w.u, w.other, w.t);
    const stale = await item(w.u, gone, w.t);
    const [good, bad] = [revisionOf(w.t, { evidenceItemId: valid }), revisionOf(w.t, { evidenceItemId: stale })];
    for (const r of [good, bad]) assert.equal((await write(w.u, r)).outcome, 'HELD_OWED');
    assert.equal(await suppress(w.u, 'SESSION', [s2]), 'SUPPRESSED', 'the evidence\'s conversation is deleted');
    const out = await repair(w.u, review(), [bad, good]);
    assert.deepEqual(out.map((r) => [r.outcome, r.reason_code]), [['REJECTED', 'REPAIR_EVIDENCE_NOT_VALID'], ['APPLIED', 'OPERATOR_REPAIR_REVIEWED']]);
    assert.deepEqual([await written(bad.revisionId), await written(good.revisionId)], [0, 1]);
    assert.equal(await owedOpen(w.u, bad.revisionId), 0, 'the refusal is recorded (and settles it: never retried)');
    // A barred topic: its revision is refused by 0236's fence, through the ledger's own trigger.
    const t2 = await topic(w.u, w.other);
    const onBarred = revisionOf(t2);
    assert.equal((await write(w.u, onBarred)).outcome, 'HELD_OWED');
    assert.equal(await suppress(w.u, 'THREAD', [t2]), 'SUPPRESSED');
    assert.deepEqual((await repair(w.u, review(), [onBarred])).map((r) => r.outcome), ['DISCARDED_SUPPRESSED'], 'never revives barred knowledge');
    assert.equal(await written(onBarred.revisionId), 0);
  });
  await scenario('R4 the legacy writer stays stopped: mode HELD, stops unchanged, the ordinary writer still holds OPERATOR / STEWARDSHIP, PERSON applies', async () => {
    const w = await heldWorld();
    const stops = async () => (await server('SELECT responsibility FROM public.server_legacy_writer_stops_v1($1)', [w.u])).map((r) => r.responsibility).sort();
    const modeRow = () => one("SELECT * FROM cognition_private.activation_modes WHERE user_id = $1 AND responsibility = 'STEWARDSHIP'", [w.u]);
    const [before, row] = [await stops(), await modeRow()];
    assert.equal((await repair(w.u, review(), w.held))[0].outcome, 'APPLIED');
    assert.deepEqual([await stops(), await modeRow()], [before, row], 'nothing restarted: the stops and the mode row unchanged');
    for (const author of ['OPERATOR', 'STEWARDSHIP']) assert.equal((await write(w.u, revisionOf(w.t, { author }))).outcome, 'HELD_OWED', `${author} still held`);
    assert.equal((await write(w.u, revisionOf(w.t, { author: 'PERSON', basisRevisionId: w.held[0].revisionId }))).outcome, 'APPLIED', 'the person\'s correction applies');
  });
}

// --------------------------------------------------------------------------------------------------- negative controls
async function controls(report, scenario) {
  await scenario('NA1 NEGATIVE CONTROL: the derived-bar edit reversed - A1\'s Reading is readable while the run is open', async () => {
    await rewrite(RESTING_0262, 'FROM unnest(v_held) x);', 'FROM unnest(v_barred) x);');
    await rewrite(RESTING_0262, 'cardinality(v_held) = 0', 'cardinality(v_barred) = 0');
    const w = await keptWorld();
    const r = await reading(w.u, [w.mk]);
    assert.equal(await del(w.u, 'SESSION', w.A), 'DELETED');
    await openRun((await runOf(w.u, 'SESSION', w.A)).id);
    assert.deepEqual(await barredEverywhere(w.u, r), [false, false, false, false], 'NA1 read while its only evidence is barred (the A1 assertion would fail)');
  });
  await scenario('NA2 NEGATIVE CONTROL: without the end-of-run re-evaluation the kept Reading returns un-evaluated; made during the run it is refused', async () => {
    await rewrite(RUN_0262, '          PERFORM cognition_private.erasure_reevaluate_kept_readings_v1(v_run);\n', '');
    const w = await keptWorld();
    const r = await reading(w.u, [w.ma, w.mk]);
    assert.equal(await del(w.u, 'SESSION', w.A), 'DELETED');
    const run = await runOf(w.u, 'SESSION', w.A);
    await openRun(run.id);
    // Step 7's place before 0262: while the run is open, the Reading is derived-barred and the fence refuses its evaluation.
    await q('SELECT cognition_private.erasure_reevaluate_kept_readings_v1(r) FROM cognition_private.erasure_runs r WHERE r.id = $1', [run.id]);
    assert.deepEqual(await reevaluation(w.u, r), ['DISCARDED_SUPPRESSED'], 'NA2 during the run the re-evaluation is refused');
    assert.equal(await erase(run.id), 'ERASED');
    assert.equal(await evaluations(r), 0, 'NA2 the kept Reading is read again without a re-evaluation (the A2 assertion would fail)');
    assert.equal(await readingBarred(w.u, r), false);
  });
  await scenario('NR1 NEGATIVE CONTROL: the review refusal removed - an unreviewed repair applies', async () => {
    await rewrite(REPAIR, "    RETURN QUERY SELECT 'REFUSED'::text, 'REPAIR_REVIEW_REQUIRED'::text, NULL::uuid, NULL::uuid;\n    RETURN;\n",
      "    p_review := jsonb_build_object('operatorId', gen_random_uuid(), 'reviewerId', gen_random_uuid(), 'reasonCode', 'UNREVIEWED');\n");
    const w = await heldWorld();
    assert.deepEqual((await repair(w.u, null, w.held)).map((r) => r.outcome), ['APPLIED'], 'NR1 applied without a review (the R1 assertion would fail)');
  });
  await scenario('NR2 NEGATIVE CONTROL: the distinct-reviewer check removed - the table still refuses; both removed, it applies', async () => {
    await rewrite(REPAIR, '  IF v_operator = v_reviewer THEN', '  IF false THEN');
    const w = await heldWorld();
    const op = randomUUID();
    await q('SAVEPOINT nr2');
    const e = await repair(w.u, { operatorId: op, reviewerId: op, reasonCode: 'BULK_REVERT_REVIEWED' }, w.held).then(() => null, (x) => x);
    await q('ROLLBACK TO SAVEPOINT nr2');
    assert.equal(e?.code, '23514', `NR2 the table's CHECK is the second refusal: ${e?.code} ${e?.message}`);
    await q('ALTER TABLE cognition_private.operator_repair_reviews DROP CONSTRAINT cognition_operator_repair_reviews_distinct_check');
    assert.deepEqual((await repair(w.u, { operatorId: op, reviewerId: op, reasonCode: 'BULK_REVERT_REVIEWED' }, w.held)).map((r) => r.outcome), ['APPLIED'],
      'NR2 self-reviewed and applied (the R1 assertion would fail)');
  });
  await scenario('NR3 NEGATIVE CONTROL: the evidence check removed - a repair on a deleted conversation\'s evidence applies', async () => {
    await rewrite(REPAIR, '       AND NOT cognition_private.operator_repair_evidence_valid_v1(', '       AND false AND NOT cognition_private.operator_repair_evidence_valid_v1(');
    const w = await heldWorld();
    const s2 = await newSession(w.u);
    const [gone] = await units(w.u, s2, 1);
    const bad = revisionOf(w.t, { evidenceItemId: await item(w.u, gone, w.t) });
    assert.equal((await write(w.u, bad)).outcome, 'HELD_OWED');
    assert.equal(await suppress(w.u, 'SESSION', [s2]), 'SUPPRESSED');
    assert.deepEqual((await repair(w.u, review(), [bad])).map((r) => r.outcome), ['APPLIED'], 'NR3 applied on invalid evidence (the R3 assertion would fail)');
  });
  await scenario('NR4 NEGATIVE CONTROL: 0236\'s fence disabled - the barred topic\'s revision applies', async () => {
    await q('ALTER TABLE cognition_private.understanding_revisions DISABLE TRIGGER understanding_revisions_cognition_fence');
    const w = await heldWorld();
    assert.equal(await suppress(w.u, 'THREAD', [w.t]), 'SUPPRESSED');
    assert.deepEqual((await repair(w.u, review(), w.held)).map((r) => r.outcome), ['APPLIED'], 'NR4 barred knowledge revived (the R3 assertion would fail)');
  });
  await scenario('NR5 NEGATIVE CONTROL: the writer\'s HELD rule removed - the ordinary writer applies an OPERATOR revision under HELD', async () => {
    await rewrite(REVISION, "  IF v_mode = 'HELD' AND v_author <> 'PERSON' THEN", "  IF v_mode = 'HELD' AND false THEN");
    const w = await granted();
    const s = await newSession(w);
    const t = await topic(w, (await units(w, s, 1))[0]);
    await setMode(w, 'STEWARDSHIP', 'HELD');
    assert.equal((await write(w, revisionOf(t))).outcome, 'APPLIED', 'NR5 the operator\'s act restarts (the R4 assertion would fail)');
  });
}

runVerifier('0262', async (setStage) => {
  await client.connect();
  await q("SET lock_timeout = '20s'");
  await q("SET statement_timeout = '300s'");
  const report = createScenarioReport('0262', { query: q, restore: () => owner() });
  // VERIFY_0262_ONLY=<regex>: run only the matching scenarios (local diagnosis; CI runs all of them).
  const only = process.env.VERIFY_0262_ONLY ? new RegExp(process.env.VERIFY_0262_ONLY, 'u') : null;
  const scenario = async (name, body) => {
    if (only && !only.test(name)) return;
    await owner();
    await q('BEGIN');
    textInstalled = false;
    try { await report.isolated(name, body); } finally { await q('ROLLBACK').catch(() => undefined); textInstalled = false; }
  };
  setStage('catalogue'); await catalogue(report);
  setStage('§6A derived bar'); await derived(report, scenario);
  setStage('§6B commands under HELD'); await commands(report, scenario);
  setStage('§4 repair'); await repairPath(report, scenario);
  setStage('controls'); await controls(report, scenario);
  setStage('residue');
  await report.section('Z1 nothing remains: no consent text, no review, nobody activated', async () => {
    assert.equal(await count('SELECT count(*) FROM cognition_private.consent_texts'), 0);
    assert.equal(await count('SELECT count(*) FROM cognition_private.operator_repair_reviews'), 0);
    assert.equal(await count("SELECT count(*) FROM cognition_private.activation_modes WHERE mode <> 'LEGACY'"), 0);
  });
  report.print();
  report.assertAllPassed();
}, async () => { await q('ROLLBACK').catch(() => undefined); await client.end().catch(() => undefined); });
