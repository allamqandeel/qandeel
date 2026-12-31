// Real-PostgreSQL verifier for migration 0247 (INTEL-SEMANTIC-REVIEW-01, ARC 1 stage 1, WP1.0: the person's own deletion of a
// topic, a Reading and a conversation; DEC-05, DEC-06, DEC-11). Synthetic data only: no provider is called and no text of
// any real conversation exists in this file.
//
//   C0  catalogue: the person command is service_role's only (definer, postgres-owned, pinned search_path, a 2 s lock wait);
//       the internals no role's; the counted edits are in the live definitions
//   P1  TOPIC deletion end to end: DELETED; from the commit the topic page refuses it, the world and both read filters drop
//       it; the run is already EXPANDED; the worker erases it; a repeat answers DELETED (same command) / ALREADY_DELETED
//   P2  READING deletion: barred at once on both filters; erased by the worker; the other Reading is kept
//   P3  CONVERSATION deletion, the read filters immediately after the commit: the catalog omits it, the conversation, the
//       topic established in it, its Memory and its Reading are barred at once (the lineage closure, DEC-11); the other
//       conversation's knowledge is untouched; the worker erases; ACCOUNT erasure later leaves nothing
//   P4  DEFAULT-DENY: another person's topic / Reading / conversation and an unknown id answer NOT_FOUND and mark nothing;
//       an invalid kind is refused; a command id that names another act is COMMAND_CONFLICT and marks nothing
//   R1  RACE command-first: an analysis begun before the deletion writes after it - refused (COGNITION_KNOWLEDGE_DISCARDED)
//   R2  RACE writer-first: an analysis write holding the person's shared lock makes the command wait; the command commits
//       after it and its closure covers what was written (barred at once, then erased)
//   K1  DEC-05 independent evidence KEPT: an evidence item citing the deleted conversation and another one loses only the
//       deleted references and is re-evaluated by 0238's rule (kept); a Reading supported also by another conversation's
//       Memory is kept and re-evaluated by the existing confidence core (the erased Memory is no longer its evidence)
//   K2  DEC-05 only-evidence DELETED: an item whose remaining support is ANDEEL's PROPOSED words, an item whose only other
//       reference confirmed deleted words, an item whose other support is suppressed, an item citing only the deleted
//       conversation, a Reading resting only on it - all erased; decision records name each outcome
//   B1  DEC-06 bookkeeping never rebuilds: every id the retained records name (decision records, the closure) is refused
//       by the resurrection guard; a new write naming a closure item is refused by the write fence
//   N1  NEGATIVE CONTROL: without the closure bar the topic established in a deleted conversation is still supplied and a
//       new write naming its Memory proceeds
//   N2  NEGATIVE CONTROL: without the evidence re-evaluation the independently supported item is erased whole
//   N3  NEGATIVE CONTROL: without the kept-Reading re-evaluation no confidence is recomputed
//   N4  NEGATIVE CONTROL: without the catalog edit a deleted conversation is still listed
//   N5  NEGATIVE CONTROL: without the ownership check another person's topic would be marked
//   E1  the account erasure still removes everything (marks, runs, closures, decisions); nothing remains
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import process from 'node:process';
import pg from 'pg';
import { createScenarioReport } from './verifier-scenarios.mjs';
import { runVerifier } from './public-runtime-verifier-support.mjs';
import { setBasedBar0259Applied } from './isr-01-0259-anchor.mjs';
import { derivedBar0262Applied } from './isr-01-0262-anchor.mjs';

const URL_ = process.env.DATABASE_URL;
const a = new pg.Client({ connectionString: URL_ });
const b = new pg.Client({ connectionString: URL_ });
const q = (sql, v = []) => a.query(sql, v);
const rows = async (sql, v = []) => (await a.query(sql, v)).rows;
const one = async (sql, v = []) => (await rows(sql, v))[0];
const committedUsers = [];
const CMD = 'public.server_delete_my_cognitive_subject_v1(uuid,uuid,text,uuid)';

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
/** The person's deletion command, committed on the other connection (as the API calls it, service_role). */
const del = async (u, kind, id, command = randomUUID(), on = b) =>
  (await on.query('SELECT outcome FROM public.server_delete_my_cognitive_subject_v1($1, $2, $3, $4)', [u, command, kind, id])).rows[0].outcome;
async function replica(work) {
  await q('BEGIN');
  await q("SET LOCAL session_replication_role = 'replica'");
  try { await work(); await q('COMMIT'); } catch (e) { await q('ROLLBACK'); throw e; }
}
const count = async (sql, v = []) => Number((await one(`SELECT (${sql}) AS n`, v)).n);
const has = async (rel, id, col = 'id') => (await count(`SELECT count(*) FROM ${rel} WHERE ${col} = $1`, [id])) > 0;
const marks = async (u) => count('SELECT count(*) FROM cognition_private.suppression_marks WHERE user_id = $1', [u]);
const filter = async (fn, u, kind, ids) => (await server(`SELECT subject_id FROM public.${fn}($1, $2, $3)`, [u, kind, ids])).map((r) => r.subject_id).sort();
const usable = (u, kind, ids) => filter('server_cognition_read_filter_v1', u, kind, ids);
const visible = (u, kind, ids) => filter('server_cognition_suppression_filter_v1', u, kind, ids);
const runOf = async (u, kind, id) => one('SELECT id, state FROM cognition_private.erasure_runs WHERE user_id = $1 AND subject_kind = $2 AND subject_id = $3', [u, kind, id]);
async function workerErases(run) {
  const claimed = (await server('SELECT run_id FROM public.server_claim_cognitive_erasures_v1(500)')).map((r) => r.run_id);
  assert.ok(claimed.includes(run), 'the worker claims the run the person\'s command opened');
  for (let i = 0; i < 60; i += 1) {
    const [r] = await server('SELECT * FROM public.server_erase_cognitive_run_v1($1, $2)', [run, 11]);
    if (r.outcome !== 'IN_PROGRESS') return r.outcome;
  }
  throw new Error('the erasure did not finish in 60 passes');
}
async function lockWaiter(on) {
  const pid = (await on.query('SELECT pg_backend_pid() p')).rows[0].p;
  return async () => {
    for (let i = 0; i < 80; i += 1) {
      await new Promise((r) => setTimeout(r, 100));
      if ((await one("SELECT wait_event_type IN ('Lock', 'Timeout') w FROM pg_stat_activity WHERE pid = $1", [pid]))?.w === true) return true;
    }
    return false;
  };
}
/** In-place disablement of a live function for a negative control; the original definition is always restored. */
async function without(fn, replacement, work) {
  const original = (await one('SELECT pg_get_functiondef($1::regprocedure) d', [fn])).d;
  await q(replacement);
  try { await work(); } finally { await q(original); }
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
    out.push({ id: unit, sp, turn, s });
  }
  await q(`INSERT INTO public.session_semantic_clocks (session_id, user_id, current_sp) VALUES ($1, $2, $3)
           ON CONFLICT (session_id) DO UPDATE SET current_sp = excluded.current_sp`, [s, u, sp]);
  return out;
}
let homeX = 0;
async function topic(u, s, unit) {
  const [id, focus, handle] = [randomUUID(), randomUUID(), randomUUID()];
  homeX += 1;
  const x = homeX;
  await replica(async () => {
    await q(`INSERT INTO public.conversation_emerging_focuses (id, user_id, session_id, grounding_handle_id, started_cu_id, started_sp, started_event_sequence)
             VALUES ($1, $2, $3, $4, $5, $6, 1)`, [focus, u, s, handle, unit.id, unit.sp]);
    await q(`INSERT INTO public.conversation_threads (id, user_id, grounding_emerging_focus_id, established_session_id, established_cu_id, established_sp,
               established_event_sequence, establishment_path) VALUES ($1, $2, $3, $4, $5, $6, 2, 'TE-01')`, [id, u, focus, s, unit.id, unit.sp]);
    await q(`INSERT INTO public.conversation_thread_homes (thread_id, home_anchor_id, user_id, address_scheme, placement_x, placement_y, placement_attempt,
               placement_base_x, placement_base_y, world_fingerprint, origin_fingerprint, placement_engine_version, established_session_id, established_cu_id,
               established_sp, established_event_sequence)
             VALUES ($1, gen_random_uuid(), $2, 'QANDEEL_OSDAP_V1', $6, 9, 0, $6, 9, decode(repeat('ab', 32), 'hex'), decode(repeat('cd', 32), 'hex'),
                     'canonical-home-placement-engine-v1', $3, $4, $5, 2)`, [id, u, s, unit.id, unit.sp, x]);
  });
  return { id, focus };
}
async function reading(u, { s = null, supporting = [] } = {}) {
  const id = randomUUID();
  await replica(() => q(`INSERT INTO public.hypotheses (id, user_id, statement, type, domain, scope, origin, status, supporting_evidence_ids)
           VALUES ($1, $2, 'synthetic fixture reading', 'BEHAVIORAL', 'GENERAL', $3, 'SYSTEM_GENERATED', 'CANDIDATE', $4)`,
    [id, u, s ? `CONVERSATION_SESSION:${s}` : 'PERSONAL', supporting.map((m) => `memory:${m}`)]));
  return id;
}
async function memory(u) {
  const id = randomUUID();
  await replica(() => q(`INSERT INTO public.memories (id, user_id, scope, type, content, source, confidence, importance, status)
           VALUES ($1, $2, 'USER', 'PERSONAL_FACT', 'synthetic fixture memory', 'USER_STATED', 0.9, 0.5, 'ACTIVE')`, [id, u]));
  return id;
}
/** The person's explicit "remember" in conversation `s`: the Memory rests on that conversation. */
async function remembered(u, s, turn) {
  const [m, command] = [randomUUID(), randomUUID()];
  await replica(async () => {
    await q(`INSERT INTO public.memories (id, user_id, scope, type, content, source, confidence, importance, status)
             VALUES ($1, $2, 'USER', 'PERSONAL_FACT', $3, 'USER_STATED', 0.9, 0.5, 'ACTIVE')`, [m, u, `synthetic fixture memory ${m}`]);
    await q(`INSERT INTO public.memory_control_commands (id, user_id, session_id, source_turn_id, kind, outcome, result_memory_id)
             VALUES ($1, $2, $3, $4, 'REMEMBER', 'REMEMBERED', $5)`, [command, u, s, turn, m]);
    await q(`INSERT INTO public.memory_subject_attributions (memory_id, user_id, subject, basis, command_id)
             VALUES ($1, $2, 'SELF', 'EXPLICIT_STATEMENT', $3)`, [m, u, command]);
  });
  return m;
}
async function execution(u, s, turn) {
  const id = randomUUID();
  await q(`INSERT INTO public.post_response_intelligence_executions (id, event_id, user_id, session_id, source_turn_id, event_version, state, current_stage)
           VALUES ($1, gen_random_uuid(), $2, $3, $4, '1.0', 'RUNNING', 'RECEIVED')`, [id, u, s, turn]);
  return id;
}
/** A 0238 evidence item written for real (every trigger on): refs = [{unit, owner, confirms?}]. */
async function item(u, refs, { subject = null } = {}) {
  const id = randomUUID();
  await q('BEGIN');
  try {
    await q(`INSERT INTO cognition_private.evidence_items (id, user_id, responsibility, item_class, item_kind, subject_id)
             VALUES ($1, $2, 'CONSOLIDATION', 'KNOWLEDGE', 'MEMORY_FACT', $3)`, [id, u, subject]);
    for (const [i, r] of refs.entries()) {
      await q(`INSERT INTO cognition_private.evidence_references (item_id, reference_ordinal, user_id, cu_id, speaker, owner, confirmation_route, confirms_ordinal)
               VALUES ($1, $2, $3, $4, 'USER', $5, $6, $7)`, [id, i, u, r.unit.id, r.owner, r.confirms === undefined ? null : 'EXPLICIT_ACCEPTANCE', r.confirms ?? null]);
    }
    await q('COMMIT');
  } catch (e) { await q('ROLLBACK'); throw e; }
  return id;
}
const refsOf = async (i) => (await rows('SELECT reference_ordinal o, cu_id FROM cognition_private.evidence_references WHERE item_id = $1 ORDER BY 1', [i])).map((r) => r.cu_id);
/** A late knowledge write by analysis run `exec`, naming Memory `m` (0236's fenced memory_retrieval_terms), rolled back. */
async function lateWrite(exec, u, m) {
  await q('BEGIN');
  try {
    await q("SELECT set_config('qandeel.post_response_owner', $1, true)", [`${exec}:1`]);
    await q('INSERT INTO public.memory_retrieval_terms (memory_id, user_id, term) VALUES ($1, $2, $3)', [m, u, 'late-synthetic']);
    return { refused: false };
  } catch (e) {
    return { refused: true, code: e.code, message: e.message, detail: e.detail };
  } finally { await q('ROLLBACK'); }
}
async function topicPage(u, thread) {
  await q('BEGIN');
  try {
    const [r] = await asPerson(u, 'SELECT readings FROM public.get_my_thread_knowledge_v2($1, 16, 0, NULL)', [thread]);
    await q('COMMIT');
    return (r?.readings ?? []).map((x) => x.id).sort();
  } catch (e) {
    await q('ROLLBACK');
    if (e.code === '42501' || e.code === 'P0002') return 'REFUSED';
    throw e;
  }
}
const world = async (u) => ((await asPerson(u, 'SELECT threads FROM public.get_user_current_personal_world_v1()'))[0]?.threads ?? []).map((t) => t.id);
// RE-ANCHORED by R3 WP3 (0327; declared): the person's list is read through v2 (the same bar); v1 is retired.
const catalog = async (u) => (await asPerson(u, 'SELECT id FROM public.list_conversation_sessions_v2(100)')).map((r) => r.id);

/** A person with two conversations: A (to delete) and B (kept), each with a topic, a Reading, a Memory. */
async function twoConversations() {
  const u = await person();
  const [A, B] = [await newSession(u), await newSession(u)];
  const [a1, a2] = await units(u, A, ['USER', 'USER']);
  const [b1, b2] = await units(u, B, ['USER', 'ASSISTANT']);
  const [tA, tB] = [await topic(u, A, a1), await topic(u, B, b1)];
  const [mA, mB] = [await remembered(u, A, a2.turn), await remembered(u, B, b1.turn)];
  const [rA, rB] = [await reading(u, { s: A }), await reading(u, { s: B })];
  return { u, A, B, a1, a2, b1, b2, tA, tB, mA, mB, rA, rB };
}

// --------------------------------------------------------------------------------------------------------------- catalogue
async function catalogue(report) {
  await report.section('C0 catalogue: the command is service_role\'s only; the internals no role\'s; the counted edits are live', async () => {
    const r = await one(`SELECT p.prosecdef d, pg_get_userbyid(p.proowner) o, has_function_privilege('service_role', p.oid, 'EXECUTE') s,
      has_function_privilege('authenticated', p.oid, 'EXECUTE') au, has_function_privilege('anon', p.oid, 'EXECUTE') an,
      array_to_string(p.proconfig, ',') cfg FROM pg_proc p WHERE p.oid = $1::regprocedure`, [CMD]);
    assert.deepEqual(r, { d: true, o: 'postgres', s: true, au: false, an: false, cfg: 'search_path="",lock_timeout=2s' });
    assert.deepEqual(await rows(`SELECT p.oid::regprocedure::text f FROM pg_proc p WHERE p.pronamespace = 'cognition_private'::regnamespace
      AND (has_function_privilege('service_role', p.oid, 'EXECUTE') OR has_function_privilege('authenticated', p.oid, 'EXECUTE')
           OR has_function_privilege('anon', p.oid, 'EXECUTE'))`), [], 'no application role executes a cognition_private internal');
    const src = async (f) => (await one('SELECT prosrc FROM pg_proc WHERE oid = $1::regprocedure', [f])).prosrc;
    // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 Final Corrective Round (B-1, 2026-12-15; a declared re-anchor): once 0259 is
    // applied the per-item bar reads the set-based relation, whose closure branch is owner_deletion_closure_v1 (the same rows).
    if (await setBasedBar0259Applied(rows)) {
      assert.match(await src('cognition_private.subject_barred_v1(uuid,text,uuid)'), /barred_subjects_v1\(p_user_id\) b WHERE b\.kind = p_kind AND b\.id = p_subject_id/u);
      assert.match(await src('cognition_private.barred_subjects_v1(uuid)'), /owner_deletion_closure_v1\(p_user_id\)/u);
      assert.match(await src('cognition_private.in_deletion_closure_v1(uuid,text,uuid)'), /owner_deletion_closure_v1\(p_user_id\)/u);
      assert.match(await src('cognition_private.barred_ids_v1(uuid,text)'), /barred_set_v1\(p_user_id\) b WHERE b\.kind = p_kind/u);
      assert.match(await src('cognition_private.owner_deletion_closure_v1(uuid)'), /erasure_run_subjects/u);
    } else {
      assert.match(await src('cognition_private.subject_barred_v1(uuid,text,uuid)'), /in_deletion_closure_v1\(p_user_id, p_kind, p_subject_id\)/u);
      assert.match(await src('cognition_private.barred_ids_v1(uuid,text)'), /erasure_run_subjects/u);
    }
    assert.match(await src('public.list_conversation_sessions_v1(integer)'), /subject_barred_v1\(u, 'SESSION', s\.id\)/u);
    const step = await src('cognition_private.erasure_step_v1(cognition_private.erasure_runs,integer)');
    // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 G2 Closure (§6A / DEC-14, 2026-12-15; a declared re-anchor): once 0262 is
    // applied the kept-Reading re-evaluation is made once at the run's completion (erase_run_v1), after its kept Memories are
    // read again, not at step 7 while the run is open (a derived-barred Reading would be refused by the write fence there).
    if (await derivedBar0262Applied(rows)) {
      assert.ok(!step.includes('erasure_reevaluate_kept_readings_v1('), 'the step no longer re-evaluates while the run is open');
      assert.equal((await src('cognition_private.erase_run_v1(uuid,integer)')).split('erasure_reevaluate_kept_readings_v1(v_run)').length - 1, 1,
        'the run completion re-evaluates the kept Readings once');
    } else assert.ok(step.includes('erasure_reevaluate_kept_readings_v1(p_run)'), 'the live erasure step carries erasure_reevaluate_kept_readings_v1(p_run)');
    for (const needle of ['erasure_reevaluate_evidence_items_v1(p_run)', 'erasure_evidence_items_v1(r)',
      'erasure_understanding_revisions_v1(r)', 'erase_knowledge_embeddings_v1(p_run)', 'erasure_hearing_sessions_v1(r)', 'erasure_episode_sessions_v1(r)',
      'erasure_withdraw_replays_v1(p_run)', 'erase_session_replays_and_voice_v1(p_run)']) {
      assert.ok(step.includes(needle), `the live erasure step carries ${needle} (this and every earlier counted edit)`);
    }
    assert.match(await src(CMD), /public\.server_suppress_cognitive_subjects_v1\(p_user_id, p_command_id, p_subject_kind, ARRAY\[p_subject_id\]\)/u,
      'the 0235 command, unchanged, for the one subject');
    assert.match(await src(CMD), /cognition_private\.expand_erasure_v1\(v_run\)/u, '0237\'s closure, unchanged');
  });
}

// --------------------------------------------------------------------------------------------------------------- scenarios
async function scenarios(report) {
  await report.section('P1 TOPIC deletion: DELETED; refused and dropped at once on every reader; erased by the worker; idempotent', async () => {
    const x = await twoConversations();
    assert.deepEqual((await world(x.u)).sort(), [x.tA.id, x.tB.id].sort(), 'control: both topics are in the world');
    assert.notEqual(await topicPage(x.u, x.tA.id), 'REFUSED', 'control: the topic page opens');
    const command = randomUUID();
    assert.equal(await del(x.u, 'THREAD', x.tA.id, command), 'DELETED');
    assert.equal(await topicPage(x.u, x.tA.id), 'REFUSED', 'the topic page refuses it from the commit');
    assert.deepEqual(await world(x.u), [x.tB.id], 'the world drops it');
    assert.deepEqual(await usable(x.u, 'THREAD', [x.tA.id, x.tB.id]), [x.tB.id], 'the read filter (use)');
    assert.deepEqual(await visible(x.u, 'THREAD', [x.tA.id, x.tB.id]), [x.tB.id], 'the owner\'s view');
    const run = await runOf(x.u, 'THREAD', x.tA.id);
    assert.equal(run.state, 'EXPANDED', 'the closure was computed in the command\'s own transaction');
    assert.equal(await del(x.u, 'THREAD', x.tA.id, command), 'DELETED', 'the same command again: the same answer');
    assert.equal(await del(x.u, 'THREAD', x.tA.id), 'ALREADY_DELETED', 'another command: already deleted, nothing new');
    assert.equal(await count("SELECT count(*) FROM cognition_private.consent_events WHERE user_id = $1 AND act = 'SUPPRESS'", [x.u]), 1, 'one act only');
    assert.equal(await workerErases(run.id), 'ERASED');
    assert.equal(await has('public.conversation_threads', x.tA.id), false);
    assert.deepEqual([await has('public.conversation_threads', x.tB.id), await has('public.conversation_sessions', x.A)], [true, true],
      'the other topic and the conversation are kept (§4.4)');
    assert.equal(await del(x.u, 'THREAD', x.tA.id, command), 'DELETED', 'after the erasure the same command still answers DELETED');
  });

  await report.section('P2 READING deletion: barred at once on both filters, erased by the worker; the other Reading kept', async () => {
    const x = await twoConversations();
    assert.equal(await del(x.u, 'READING', x.rB), 'DELETED');
    assert.deepEqual(await usable(x.u, 'READING', [x.rA, x.rB]), [x.rA]);
    assert.deepEqual(await visible(x.u, 'READING', [x.rA, x.rB]), [x.rA]);
    assert.equal(await workerErases((await runOf(x.u, 'READING', x.rB)).id), 'ERASED');
    assert.deepEqual([await has('public.hypotheses', x.rB), await has('public.hypotheses', x.rA)], [false, true]);
  });

  await report.section('P3 CONVERSATION deletion: catalog, conversation, its topic, Memory and Reading barred at once; the other kept; erased', async () => {
    const x = await twoConversations();
    assert.deepEqual((await catalog(x.u)).sort(), [x.A, x.B].sort(), 'control: both listed');
    assert.equal(await del(x.u, 'SESSION', x.A), 'DELETED');
    // Immediately after the commit, before any worker cycle (DEC-04 / DEC-11).
    assert.deepEqual(await catalog(x.u), [x.B], 'the catalog omits it');
    assert.deepEqual(await visible(x.u, 'SESSION', [x.A, x.B]), [x.B], 'the conversation (owner\'s view)');
    assert.deepEqual(await usable(x.u, 'THREAD', [x.tA.id, x.tB.id]), [x.tB.id], 'the topic established in it');
    assert.deepEqual(await world(x.u), [x.tB.id], 'and the world');
    assert.deepEqual(await usable(x.u, 'MEMORY', [x.mA, x.mB]), [x.mB], 'the Memory formed in it (derived knowledge, via the closure)');
    assert.deepEqual(await visible(x.u, 'MEMORY', [x.mA, x.mB]), [x.mB], 'also in the owner\'s Memory list');
    assert.deepEqual(await usable(x.u, 'READING', [x.rA, x.rB]), [x.rB], 'the Reading formed in it');
    const run = await runOf(x.u, 'SESSION', x.A);
    assert.equal(run.state, 'EXPANDED');
    assert.equal(await workerErases(run.id), 'ERASED');
    assert.deepEqual([await has('public.conversation_sessions', x.A), await has('public.conversation_threads', x.tA.id), await has('public.memories', x.mA),
      await has('public.hypotheses', x.rA)], [false, false, false, false], 'everything of A is erased');
    assert.deepEqual([await has('public.conversation_sessions', x.B), await has('public.conversation_threads', x.tB.id), await has('public.memories', x.mB),
      await has('public.hypotheses', x.rB)], [true, true, true, true], 'B is untouched');
  });

  await report.section('P4 + N5 DEFAULT-DENY: another person\'s ids and unknown ids are NOT_FOUND; invalid kinds refused; a reused command conflicts', async () => {
    const x = await twoConversations();
    const intruder = await person();
    for (const [kind, id] of [['THREAD', x.tA.id], ['READING', x.rA], ['SESSION', x.A], ['THREAD', randomUUID()], ['SESSION', randomUUID()]]) {
      assert.equal(await del(intruder, kind, id), 'NOT_FOUND', `${kind}: not found for another person (no existence leak)`);
    }
    assert.deepEqual([await marks(intruder), await marks(x.u)], [0, 0], 'nothing is marked for either person');
    assert.deepEqual(await usable(x.u, 'THREAD', [x.tA.id]), [x.tA.id], 'the owner\'s topic is untouched');
    const invalid = await del(intruder, 'MEMORY', x.mA).then(() => null, (e) => e);
    assert.equal(invalid?.code, '22023', 'a Memory is deleted by FORGET (0244), not here: the kind is refused');
    const command = randomUUID();
    assert.equal(await del(x.u, 'READING', x.rA, command), 'DELETED');
    assert.equal(await del(x.u, 'READING', x.rB, command), 'COMMAND_CONFLICT', 'the same command id for another subject');
    assert.deepEqual(await usable(x.u, 'READING', [x.rB]), [x.rB], 'and nothing was marked by it');
    await without(CMD, (await one('SELECT pg_get_functiondef($1::regprocedure) d', [CMD])).d.replace(/IF NOT \(CASE p_subject_kind[\s\S]*?END\) THEN/u, 'IF false THEN'), async () => {
      assert.equal(await del(intruder, 'THREAD', x.tA.id), 'DELETED', 'N5 without the ownership check another person\'s topic is accepted');
      assert.equal(await marks(intruder), 1, 'N5 and marked');
    });
    assert.equal(await del(intruder, 'THREAD', x.tB.id), 'NOT_FOUND', 'restored');
  });

  await report.section('R1 RACE command-first: an analysis begun before the deletion writes after it and is refused', async () => {
    const x = await twoConversations();
    const exec = await execution(x.u, x.B, x.b1.turn);
    assert.equal((await lateWrite(exec, x.u, x.mB)).refused, false, 'control: before the command the write proceeds');
    assert.equal(await del(x.u, 'SESSION', x.A), 'DELETED');
    const late = await lateWrite(exec, x.u, x.mB);
    assert.deepEqual([late.refused, late.code], [true, 'PT409']);
    assert.match(late.message, /COGNITION_KNOWLEDGE_DISCARDED/u, 'the epoch the work began with is stale: the late result is discarded');
  });

  await report.section('R2 RACE writer-first: the command waits for the writer and its closure covers what was written', async () => {
    const x = await twoConversations();
    const exec = await execution(x.u, x.A, x.a1.turn);
    const late = randomUUID();
    await q('BEGIN');
    await q("SELECT set_config('qandeel.post_response_owner', $1, true)", [`${exec}:1`]);
    await q(`INSERT INTO public.memories (id, user_id, scope, type, content, source, confidence, importance, status)
             VALUES ($1, $2, 'USER', 'PERSONAL_FACT', 'synthetic fixture memory', 'USER_STATED', 0.9, 0.5, 'ACTIVE')`, [late, x.u]);
    await q(`INSERT INTO public.memory_subject_attributions (memory_id, user_id, subject, basis, execution_id) VALUES ($1, $2, 'SELF', 'MODEL_ASSISTED_CAPTURE', $3)`,
      [late, x.u, exec]);
    const waiting = await lockWaiter(b);
    const pending = del(x.u, 'SESSION', x.A);
    assert.equal(await waiting(), true, 'the command waits for the writer holding the person\'s shared lock');
    await q('COMMIT');
    assert.equal(await pending, 'DELETED');
    assert.deepEqual(await usable(x.u, 'MEMORY', [late]), [], 'the Memory written just before is barred at once (in the closure)');
    assert.equal(await count("SELECT count(*) FROM cognition_private.erasure_run_subjects WHERE kind = 'MEMORY' AND id = $1", [late]), 1);
    assert.equal(await workerErases((await runOf(x.u, 'SESSION', x.A)).id), 'ERASED');
    assert.equal(await has('public.memories', late), false, 'and erased');
  });

  await report.section('K1 + K2 DEC-05: independent evidence kept and re-evaluated; knowledge resting only on the conversation deleted', async () => {
    const x = await twoConversations();
    const [a3] = await units(x.u, x.A, ['USER']);
    const [b3, b4] = await units(x.u, x.B, ['USER', 'USER']);
    const independent = await item(x.u, [{ unit: a3, owner: 'STATED' }, { unit: b3, owner: 'STATED' }]);
    const andeelOnly = await item(x.u, [{ unit: a3, owner: 'STATED' }, { unit: x.b2, owner: 'PROPOSED' }]);
    const confirmsDeleted = await item(x.u, [{ unit: a3, owner: 'STATED' }, { unit: b4, owner: 'CONFIRMED', confirms: 0 }]);
    const onlyA = await item(x.u, [{ unit: a3, owner: 'STATED' }]);
    const suppressedElsewhere = await item(x.u, [{ unit: a3, owner: 'STATED' }, { unit: b4, owner: 'STATED' }]);
    const aboutTopicA = await item(x.u, [{ unit: b3, owner: 'STATED' }], { subject: x.tA.id });
    await replica(() => q(`INSERT INTO cognition_private.suppression_marks (user_id, subject_kind, subject_id, reason, command_id)
             VALUES ($1, 'UNIT', $2, 'OWNER_DELETION', gen_random_uuid())`, [x.u, b4.id]));
    const keptReading = await reading(x.u, { supporting: [x.mA, x.mB] });
    const onlyReading = await reading(x.u, { supporting: [x.mA] });
    assert.equal(await del(x.u, 'SESSION', x.A), 'DELETED');
    // RE-ANCHORED by 0313 (2026-12-26, declared; the Product Owner's decision of 2026-12-25, QAN-BL-INTEL-47 item 2): K1 keeps the other and
    // re-evaluates it, and it is not given again with the text it had - Luna may form it anew.
    assert.deepEqual(await usable(x.u, 'READING', [keptReading, onlyReading]), [], 'K2 the Reading resting only on A is barred at once; K1 the other is kept and withheld');
    const run = await runOf(x.u, 'SESSION', x.A);
    assert.equal(await count("SELECT count(*) FROM cognition_private.erasure_run_subjects WHERE run_id = $1 AND kind = 'READING_KEPT' AND id = $2", [run.id, keptReading]), 1);
    const before = await count("SELECT count(*) FROM public.confidence_evaluations WHERE target_id = $1", [keptReading]);
    assert.equal(await workerErases(run.id), 'ERASED');
    // K1
    assert.equal(await has('cognition_private.evidence_items', independent), true, 'K1 the independently supported item is KEPT');
    assert.deepEqual(await refsOf(independent), [b3.id], 'K1 only its deleted reference is removed');
    assert.equal((await one('SELECT cognition_private.evidence_item_refusal_v1($1) r', [independent])).r, null, 'K1 it passes 0238\'s rule on what remains');
    assert.equal(await count(`SELECT count(*) FROM cognition_private.decision_records WHERE decision_kind = 'EVIDENCE_ITEM_REEVALUATION' AND outcome = 'APPLIED'
      AND reason_code = 'KEPT_ON_INDEPENDENT_EVIDENCE' AND subject_ids[1] = $1`, [independent]), 1, 'K1 a content-free record of the re-evaluation');
    assert.equal(await has('public.hypotheses', keptReading), true, 'K1 the Reading supported also by B\'s Memory is kept');
    const [evaluation] = await rows(`SELECT supporting_evidence_ids s FROM public.confidence_evaluations WHERE target_id = $1 ORDER BY created_at DESC, id DESC LIMIT 1`, [keptReading]);
    assert.equal(await count('SELECT count(*) FROM public.confidence_evaluations WHERE target_id = $1', [keptReading]), before + 1, 'K1 re-evaluated once');
    assert.deepEqual(evaluation.s, [`memory:${x.mB}`], 'K1 by the existing confidence core: the erased Memory is no longer its evidence');
    assert.equal(await count(`SELECT count(*) FROM cognition_private.decision_records WHERE decision_kind = 'READING_REEVALUATION' AND outcome = 'APPLIED' AND subject_ids[1] = $1`,
      [keptReading]), 1);
    // K2
    for (const [label, id, code] of [['rests only on ANDEEL\'s PROPOSED words', andeelOnly, 'EVIDENCE_ITEM_RESTS_ONLY_ON_PROPOSED_HYPOTHETICAL_INFERRED'],
      ['its only other reference confirmed deleted words', confirmsDeleted, 'EVIDENCE_ITEM_WITHOUT_REFERENCE'],
      ['its other support is suppressed', suppressedElsewhere, 'EVIDENCE_REMAINING_SUPPORT_BARRED']]) {
      assert.equal(await has('cognition_private.evidence_items', id), false, `K2 erased: ${label}`);
      assert.equal(await count(`SELECT count(*) FROM cognition_private.decision_records WHERE decision_kind = 'EVIDENCE_ITEM_REEVALUATION' AND outcome = 'REJECTED'
        AND reason_code = $2 AND subject_ids[1] = $1`, [id, code]), 1, `K2 recorded: ${code}`);
    }
    // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 Final Corrective Round (B-2 / DEC-14, 2026-12-15; a declared re-anchor): A's
    // topic rests on the person's own STATED word in B (the item about it), independent valid evidence, so DEC-14 keeps the topic
    // (delete-on-origin is not approved) and with it that item; only the item citing A alone is erased whole (0238).
    assert.deepEqual([await has('cognition_private.evidence_items', onlyA), await has('cognition_private.evidence_items', aboutTopicA),
      await has('public.conversation_threads', x.tA.id)], [false, true, true],
      'K2 the item citing only A is erased whole (0238); A\'s topic and the item about it, resting on B, are kept (DEC-14)');
    assert.deepEqual([await has('public.hypotheses', onlyReading), await has('public.memories', x.mA), await has('public.memories', x.mB)], [false, false, true],
      'K2 the Reading resting only on A and A\'s Memory are erased; B\'s Memory is kept');
  });

  await report.section('B1 DEC-06: bookkeeping never rebuilds - retained ids are refused by the resurrection guard; a new write naming a closure item is fenced', async () => {
    const x = await twoConversations();
    assert.equal(await del(x.u, 'SESSION', x.A), 'DELETED');
    // A write that would rebuild from the deleted conversation's knowledge, begun AFTER the command (a fresh epoch): fenced by the closure.
    const [fresh] = await units(x.u, x.B, ['USER']);
    const exec = await execution(x.u, x.B, fresh.turn);
    const w = await lateWrite(exec, x.u, x.mA);
    assert.deepEqual([w.refused, w.code, w.detail], [true, 'PT409', 'DISCARD_SUPPRESSED'], 'a new write naming A\'s Memory is refused');
    const run = await runOf(x.u, 'SESSION', x.A);
    assert.equal(await workerErases(run.id), 'ERASED');
    const retained = await rows(`SELECT kind, id FROM cognition_private.erasure_run_subjects WHERE run_id = $1 AND kind IN ('THREAD', 'READING', 'MEMORY', 'SESSION_EVIDENCE')`, [run.id]);
    assert.ok(retained.length >= 4, 'the retained, content-free bookkeeping names the erased ids');
    // A fresh unit and focus of the kept conversation (a current epoch), so that only the resurrection guard can refuse.
    const [anchor] = await units(x.u, x.B, ['USER']);
    const focus = randomUUID();
    await replica(() => q(`INSERT INTO public.conversation_emerging_focuses (id, user_id, session_id, grounding_handle_id, started_cu_id, started_sp, started_event_sequence)
             VALUES ($1, $2, $3, gen_random_uuid(), $4, $5, 1)`, [focus, x.u, x.B, anchor.id, anchor.sp]));
    const reinsert = {
      THREAD: (id) => q(`INSERT INTO public.conversation_threads (id, user_id, grounding_emerging_focus_id, established_session_id, established_cu_id, established_sp,
               established_event_sequence, establishment_path) VALUES ($1, $2, $3, $4, $5, $6, 2, 'TE-01')`, [id, x.u, focus, x.B, anchor.id, anchor.sp]),
      READING: (id) => q(`INSERT INTO public.hypotheses (id, user_id, statement, type, domain, scope, origin, status) VALUES ($1, $2, 'rebuilt', 'BEHAVIORAL', 'GENERAL', 'PERSONAL', 'USER_PROVIDED', 'CANDIDATE')`, [id, x.u]),
      MEMORY: (id) => q(`INSERT INTO public.memories (id, user_id, scope, type, content, source, confidence, importance, status)
           VALUES ($1, $2, 'USER', 'PERSONAL_FACT', 'rebuilt', 'USER_STATED', 0.9, 0.5, 'ACTIVE')`, [id, x.u]),
      SESSION_EVIDENCE: (id) => q("INSERT INTO public.conversation_sessions (id, user_id, status, channel) VALUES ($1, $2, 'ACTIVE', 'TEXT')", [id, x.u]),
    };
    for (const r of retained) {
      await q('BEGIN');
      try {
        const e = await reinsert[r.kind](r.id).then(() => null, (err) => err);
        assert.ok(e && e.code === '55000' && /COGNITION_ERASED_SUBJECT_CANNOT_RETURN/u.test(e.message), `${r.kind} ${r.id}: the resurrection guard refuses it (${e?.message})`);
      } finally { await q('ROLLBACK'); }
    }
  });
}

// ------------------------------------------------------------------------------------------------------- negative controls
async function controls(report) {
  await report.section('N1 NEGATIVE CONTROL: without the closure bar the derived topic is supplied and a new write naming A\'s Memory proceeds', async () => {
    // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 Final Corrective Round (B-1, 2026-12-15; a declared re-anchor): once 0259 is applied
    // the closure is the relation owner_deletion_closure_v1 (in_deletion_closure_v1 and the set-based bar both read it); the same
    // weakening empties it.
    const setBased = await setBasedBar0259Applied(rows);
    await without(setBased ? 'cognition_private.owner_deletion_closure_v1(uuid)' : 'cognition_private.in_deletion_closure_v1(uuid,text,uuid)', setBased
      ? `CREATE OR REPLACE FUNCTION cognition_private.owner_deletion_closure_v1(p_user_id uuid) RETURNS TABLE (kind text, id uuid)
       LANGUAGE sql STABLE AS $$ SELECT NULL::text, NULL::uuid WHERE false $$`
      : `CREATE OR REPLACE FUNCTION cognition_private.in_deletion_closure_v1(p_user_id uuid, p_kind text, p_id uuid) RETURNS boolean
       LANGUAGE sql STABLE SET search_path = '' AS $$ SELECT false $$`, async () => {
        const x = await twoConversations();
        assert.equal(await del(x.u, 'SESSION', x.A), 'DELETED');
        assert.deepEqual(await usable(x.u, 'THREAD', [x.tA.id, x.tB.id]), [x.tA.id, x.tB.id].sort(), 'N1 the topic established in A is still supplied');
        assert.deepEqual(await usable(x.u, 'MEMORY', [x.mA]), [x.mA], 'N1 A\'s Memory is still supplied');
        const [fresh] = await units(x.u, x.B, ['USER']);
        assert.equal((await lateWrite(await execution(x.u, x.B, fresh.turn), x.u, x.mA)).refused, false, 'N1 a new write naming it proceeds');
      });
  });

  await report.section('N2 NEGATIVE CONTROL: without the evidence re-evaluation the independently supported item is erased whole', async () => {
    const fn = 'cognition_private.erasure_reevaluate_evidence_items_v1(cognition_private.erasure_runs)';
    await without(fn, `CREATE OR REPLACE FUNCTION ${fn.replace('(cognition_private.erasure_runs)', '(p_run cognition_private.erasure_runs)')} RETURNS bigint
       LANGUAGE sql VOLATILE SET search_path = '' AS $$ SELECT 0::bigint $$`, async () => {
        const x = await twoConversations();
        const [a3] = await units(x.u, x.A, ['USER']);
        const [b3] = await units(x.u, x.B, ['USER']);
        const independent = await item(x.u, [{ unit: a3, owner: 'STATED' }, { unit: b3, owner: 'STATED' }]);
        assert.equal(await del(x.u, 'SESSION', x.A), 'DELETED');
        assert.equal(await workerErases((await runOf(x.u, 'SESSION', x.A)).id), 'ERASED');
        assert.equal(await has('cognition_private.evidence_items', independent), false, 'N2 erased whole (the K1 assertion would fail)');
      });
  });

  await report.section('N3 NEGATIVE CONTROL: without the kept-Reading re-evaluation no confidence is recomputed', async () => {
    const fn = 'cognition_private.erasure_reevaluate_kept_readings_v1(cognition_private.erasure_runs)';
    await without(fn, `CREATE OR REPLACE FUNCTION ${fn.replace('(cognition_private.erasure_runs)', '(p_run cognition_private.erasure_runs)')} RETURNS bigint
       LANGUAGE sql VOLATILE SET search_path = '' AS $$ SELECT 0::bigint $$`, async () => {
        const x = await twoConversations();
        const kept = await reading(x.u, { supporting: [x.mA, x.mB] });
        assert.equal(await del(x.u, 'SESSION', x.A), 'DELETED');
        assert.equal(await workerErases((await runOf(x.u, 'SESSION', x.A)).id), 'ERASED');
        assert.equal(await has('public.hypotheses', kept), true);
        assert.equal(await count('SELECT count(*) FROM public.confidence_evaluations WHERE target_id = $1', [kept]), 0, 'N3 no re-evaluation (the K1 assertion would fail)');
      });
  });

  await report.section('N4 NEGATIVE CONTROL: without the catalog edit a deleted conversation is still listed', async () => {
    const fn = 'public.list_conversation_sessions_v2(integer,timestamptz,uuid)';
    const live = (await one('SELECT pg_get_functiondef($1::regprocedure) d', [fn])).d;
    await without(fn, live.replace("         AND NOT cognition_private.subject_barred_v1(u, 'SESSION', s.id)\n", ''), async () => {
      const x = await twoConversations();
      assert.equal(await del(x.u, 'SESSION', x.A), 'DELETED');
      assert.deepEqual((await catalog(x.u)).sort(), [x.A, x.B].sort(), 'N4 still listed');
    });
  });
}

async function erase(label = 'E1') {
  for (const u of committedUsers.splice(0)) {
    const [d] = await rows(`INSERT INTO personal_data_private.account_deletions (user_id, command_id, status, requested_at, final_at)
        VALUES ($1, gen_random_uuid(), 'SCHEDULED', clock_timestamp() - interval '8 days', clock_timestamp() - interval '1 day') RETURNING id`, [u]);
    const [{ outcome }] = await server('SELECT public.server_erase_account_v1($1) AS outcome', [d.id]);
    assert.equal(outcome, 'ERASED', `${label}: the account is erased`);
    const [{ n }] = await rows(`SELECT (SELECT count(*) FROM cognition_private.erasure_runs WHERE user_id = $1)
      + (SELECT count(*) FROM cognition_private.erasure_run_subjects WHERE user_id = $1)
      + (SELECT count(*) FROM cognition_private.consent_heads WHERE user_id = $1)
      + (SELECT count(*) FROM cognition_private.consent_events WHERE user_id = $1)
      + (SELECT count(*) FROM cognition_private.suppression_marks WHERE user_id = $1)
      + (SELECT count(*) FROM cognition_private.decision_records WHERE user_id = $1)
      + (SELECT count(*) FROM cognition_private.evidence_items WHERE user_id = $1)
      + (SELECT count(*) FROM cognition_private.evidence_references WHERE user_id = $1)
      + (SELECT count(*) FROM public.conversation_sessions WHERE user_id = $1)
      + (SELECT count(*) FROM public.memories WHERE user_id = $1)
      + (SELECT count(*) FROM public.hypotheses WHERE user_id = $1) AS n`, [u]);
    assert.equal(Number(n), 0, `${label}: marks, runs, closures, decisions, evidence and every item leave with the account`);
    await q('BEGIN');
    await q("SET LOCAL session_replication_role = 'replica'");
    await q('DELETE FROM personal_data_private.account_deletions WHERE user_id = $1', [u]);
    await q('DELETE FROM auth.users WHERE id = $1', [u]);
    await q('COMMIT');
  }
}

runVerifier('0247', async (setStage) => {
  await a.connect(); await b.connect();
  await q("SET lock_timeout = '20s'"); await q("SET statement_timeout = '180s'");
  await b.query('SET ROLE service_role');
  const report = createScenarioReport('0247', {
    query: q,
    restore: async () => {
      await q('ROLLBACK').catch(() => undefined); await q('RESET ROLE').catch(() => undefined);
      await b.query('ROLLBACK').catch(() => undefined); await b.query('SET ROLE service_role').catch(() => undefined);
    },
  });
  setStage('catalogue'); await catalogue(report);
  setStage('scenarios'); await scenarios(report);
  setStage('controls'); await controls(report);
  setStage('erasure');
  await report.section('E1 the account erasure removes everything the deletions recorded; nothing remains', async () => { await erase(); });
  report.print();
  report.assertAllPassed();
}, async () => {
  try { await q('ROLLBACK').catch(() => undefined); await b.query('ROLLBACK').catch(() => undefined); await erase('cleanup'); } finally {
    await a.end().catch(() => undefined); await b.end().catch(() => undefined);
  }
});
