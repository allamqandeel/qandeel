// Real-PostgreSQL verifier for migration 0276 (INTEL-SEMANTIC-REVIEW-01, QAN-BL-INTEL-26 open point 2): A DELETED
// CONVERSATION'S PERSONAL MEASUREMENTS ARE ERASED WITH IT. Synthetic data only: no provider is called, every text is
// placeholder text. Every scenario runs inside one transaction that is ROLLED BACK.
//
//   C0  CATALOGUE: the three new functions (pinned search path, no application role, the eraser and the check are
//       invokers and open nothing); the two counted edits are in the live erasure step (step 9, once) and residue check
//       (once) and every earlier edit is still there; the guard trigger is on both doors; the governed boundary is still
//       opened by the two governed erasures alone (no function of 0276 opens it); 0273's 27 read bars are untouched; no
//       measurement row of a deleted conversation exists after the migration (its backfill)
//   D1  THE REAL PATH, real rows, the real commands. Person u: conversation A (an energy measurement calculated,
//       corrected and calculated again - events, observations, results, snapshots, a supersession - an evaluation of its
//       result, and a binding to a goal), conversation B (the same kinds), and a measurement of u's own GOAL (not keyed to
//       any conversation). Person v: conversation C with a measurement. u deletes A
//       (server_delete_my_cognitive_subject_v1): from the commit A's rows are hidden from their owner (0273, unchanged);
//       the erasure run finishes ERASED and EVERY measurement row and the binding of A are gone; B's rows, the GOAL
//       measurement, the target and every row of v are exactly as before, and still read by their owners
//   D2  ANOTHER MODULE HOLDS THE EVIDENCE (the residue read is stubbed to PUBLIC for the scenario - a declared fixture):
//       the run ends BLOCKED, the conversation and its turns stay, AND ITS MEASUREMENTS ARE ERASED all the same
//   D3  THE GUARD: from the deletion command's commit nothing is measured in, or bound to, the deleted conversation
//       (55000), while the run is open and after it ended BLOCKED; the kept conversation still accepts both; another
//       person is unaffected
//   D4  THE BOUNDARY: outside the governed erasure the eraser deletes nothing (the immutability guards refuse it, 55000);
//       no application role may execute the new functions; inside the boundary it erases only the conversations it is
//       given, of the person it is given
//   B1  THE BACKFILL, replayed exactly as the migration ships it (the $backfill$ block of the file): the rows the
//       PRE-0276 erasure left (made by the real pre-0276 path: the two counted edits reversed, a conversation deleted and
//       erased - its measurements dangle; and a conversation deleted whose run has not erased yet) are erased; the kept
//       conversation's rows, the GOAL measurement and another person's rows are untouched; A SECOND REPLAY changes nothing
//       and opens nothing (idempotent); the boundary is closed after each
//   N1  NEGATIVE CONTROL: the pre-0276 step and residue check (the counted edits reversed) - the same deletion ends
//       ERASED and the deleted conversation's measurement rows REMAIN, with a dangling session id (D1 fails without 0276)
//   N2  NEGATIVE CONTROL: without the guard trigger a measurement IS recorded in a conversation under deletion (D3 fails)
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { createPersonalReplayRuntime, runVerifier } from './replay-personal-verifier-support.mjs';
import { createScenarioReport } from './verifier-scenarios.mjs';

const rt = createPersonalReplayRuntime(process.env.DATABASE_URL);
const { q, rows, asRole } = rt;
const owner = () => asRole('postgres');
const one = async (sql, v = []) => (await rows(sql, v))[0];
const PLACEHOLDER = 'نص اصطناعي';
const MIGRATION = readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'migrations',
  '0276_intel_semantic_review_01_conversation_deletion_measurement_erasure_v1.sql'), 'utf8').replace(/\r\n/gu, '\n');
const STEP = 'cognition_private.erasure_step_v1(cognition_private.erasure_runs,integer)';
const REMAINING = 'cognition_private.erasure_remaining_v1(cognition_private.erasure_runs)';
const ERASER = 'cognition_private.erase_conversation_measurements_v1(uuid,text[])';
const CHECK = 'cognition_private.conversation_measurements_remain_v1(uuid,uuid)';
const GUARD = 'cognition_private.refuse_deleted_conversation_measurement_v1()';
const NEW = Object.freeze([ERASER, CHECK, GUARD]);
/** The conversation-keyed measurement tables: [table, the predicate naming conversation $1]. */
const BY_CONTEXT = "context_kind = 'CONVERSATION_SESSION' AND lower(context_id) = $1::text";
const KEYED = Object.freeze([
  ['him_measurement_events', BY_CONTEXT],
  ['him_measurement_observations', BY_CONTEXT],
  ['him_calculation_results', BY_CONTEXT],
  ['him_calibration_evaluations', BY_CONTEXT],
  ['him_metric_snapshots', BY_CONTEXT],
  ['him_session_context_bindings', 'conversation_session_id = $1::uuid'],
]);
/** Every table that holds a person's measurement rows (the whole footprint, for the "untouched" comparisons). */
const FOOTPRINT = Object.freeze(['him_measurement_events', 'him_measurement_observations', 'him_calculation_results', 'him_calibration_evaluations',
  'him_metric_snapshots', 'him_energy_calculation_supersessions', 'him_session_context_bindings', 'him_measurement_targets']);

// ------------------------------------------------------------------------------------------------------------ fixtures
async function human() {
  const id = randomUUID();
  await rt.provisionHumans([id]);
  await owner();
  return id;
}
/** `sql` run as role `role` with `u`'s own claims; the rows, or the SQLSTATE it was refused with. */
async function as(role, u, sql, v = []) {
  await owner();
  await q('SAVEPOINT run_as');
  try {
    await asRole(role, u ?? undefined);
    const out = await rows(sql, v);
    await owner();
    await q('RELEASE SAVEPOINT run_as');
    return out;
  } catch (e) {
    await q('ROLLBACK TO SAVEPOINT run_as');
    return e.code ?? 'ERROR';
  } finally { await owner(); }
}
const mine = async (u, sql, v = []) => {
  const out = await as('authenticated', u, sql, v);
  assert.ok(Array.isArray(out), `the person's own call is answered (${out}): ${sql}`);
  return out;
};
async function conversation(u) {
  const s = randomUUID();
  await owner();
  await q("INSERT INTO public.conversation_sessions (id, user_id, status, channel) VALUES ($1, $2, 'ACTIVE', 'TEXT')", [s, u]);
  for (let i = 0; i < 2; i += 1) {
    await q("INSERT INTO public.conversation_turns (id, session_id, user_id, role, status, content) VALUES ($1, $2, $3, 'USER', 'COMPLETED', $4)", [randomUUID(), s, u, PLACEHOLDER]);
  }
  return s;
}
/**
 * The real measurement of a conversation, by the person's own commands: an energy answer, its calculation, a correction
 * and its calculation (so: 1 event, 2 observations, 2 results, 2 snapshots, 1 supersession), an evaluation of the first
 * result (the owner's fixture row: no application command writes one), and - with `goal` - the conversation's binding.
 */
async function measure(u, s, goal = null) {
  const [o1] = await mine(u, "SELECT id FROM public.create_hse_energy_measurement($1, 'HIGH', now())", [s]);
  await mine(u, 'SELECT id FROM public.calculate_hse_energy_measurement($1)', [o1.id]);
  const [o2] = await mine(u, "SELECT id FROM public.correct_hse_energy_measurement($1, 'LOW', now())", [o1.id]);
  await mine(u, 'SELECT id FROM public.calculate_hse_energy_measurement($1)', [o2.id]);
  await owner();
  await q(`INSERT INTO public.him_calibration_evaluations (id, user_id, model_id, model_version, metric_key, definition_version, context_kind, context_id,
             calculation_result_id, reference_outcome, comparison_status, bias_state, confidence_calibration_state, evaluated_at, provenance, evaluator_id, evaluator_version)
           SELECT gen_random_uuid(), r.user_id, r.model_id, r.model_version, r.metric_key, r.definition_version, r.context_kind, r.context_id, r.id, '{}'::jsonb,
                  'RECORDED_NOT_EVALUATED', 'UNASSESSED', 'UNASSESSED', clock_timestamp(), 'QANDEEL_HIM_CALIBRATION_RUNTIME_V1', 'verifier', 1
             FROM public.him_calculation_results r WHERE r.user_id = $1 AND r.context_kind = 'CONVERSATION_SESSION' AND r.context_id = $2::text
            ORDER BY r.calculated_at, r.id LIMIT 1`, [u, s]);
  if (goal) await mine(u, "SELECT id FROM public.set_him_session_context_binding_v1($1, $2, 'GOAL', $3)", [u, s, goal]);
}
/** A measurement of the person's own GOAL: keyed to the target, to no conversation. Returns the target id. */
async function goalMeasurement(u) {
  const [t] = await mine(u, "SELECT id FROM public.create_him_motivation_measurement_target('GOAL', $1)", [PLACEHOLDER]);
  const [o] = await mine(u, "SELECT id FROM public.create_hse_motivation_measurement($1, 'HIGH', now())", [t.id]);
  await mine(u, 'SELECT id FROM public.calculate_hse_motivation_measurement($1)', [o.id]);
  return t.id;
}
/** How many rows each conversation-keyed table holds for conversation `s` (as the owner of the database). */
async function keyed(s) {
  await owner();
  const out = {};
  for (const [table, where] of KEYED) out[table] = (await one(`SELECT count(*)::int AS n FROM public.${table} WHERE ${where}`, [s])).n;
  out.him_energy_calculation_supersessions = (await one(`SELECT count(*)::int AS n FROM public.him_energy_calculation_supersessions x
      WHERE x.superseded_observation_id IN (SELECT o.id FROM public.him_measurement_observations o WHERE ${BY_CONTEXT})
         OR x.measurement_event_id IN (SELECT e.id FROM public.him_measurement_events e WHERE ${BY_CONTEXT})`, [s])).n;
  return out;
}
const NONE = Object.freeze({ him_measurement_events: 0, him_measurement_observations: 0, him_calculation_results: 0, him_calibration_evaluations: 0,
  him_metric_snapshots: 0, him_session_context_bindings: 0, him_energy_calculation_supersessions: 0 });
const FULL = Object.freeze({ him_measurement_events: 1, him_measurement_observations: 2, him_calculation_results: 2, him_calibration_evaluations: 1,
  him_metric_snapshots: 2, him_session_context_bindings: 0, him_energy_calculation_supersessions: 1 });
/** Every measurement row of the given people except those of the conversations `without` - whole rows, as text. */
async function footprint(users, without = []) {
  await owner();
  const out = {};
  for (const table of FOOTPRINT) {
    const exclude = table === 'him_session_context_bindings' ? 'x.conversation_session_id::text <> ALL ($2::text[])'
      : table === 'him_measurement_targets' ? '$2::text[] IS NOT NULL'
        : table === 'him_energy_calculation_supersessions'
          ? "x.measurement_event_id NOT IN (SELECT e.id FROM public.him_measurement_events e WHERE e.context_kind = 'CONVERSATION_SESSION' AND lower(e.context_id) = ANY ($2::text[]))"
          : "NOT (x.context_kind = 'CONVERSATION_SESSION' AND lower(x.context_id) = ANY ($2::text[]))";
    out[table] = (await rows(`SELECT to_jsonb(x)::text AS r FROM public.${table} x WHERE x.user_id = ANY ($1::uuid[]) AND ${exclude} ORDER BY 1`, [users, without])).map((r) => r.r);
  }
  return out;
}
const total = (f) => Object.values(f).reduce((n, list) => n + list.length, 0);
async function srv(sql, v = []) {
  await asRole('service_role');
  try { return await rows(sql, v); } finally { await owner().catch(() => undefined); }
}
const del = async (u, id) => (await srv("SELECT outcome FROM public.server_delete_my_cognitive_subject_v1($1, gen_random_uuid(), 'SESSION', $2)", [u, id]))[0].outcome;
const runOf = async (u, id) => one("SELECT id, state, residue_classes FROM cognition_private.erasure_runs WHERE user_id = $1 AND subject_kind = 'SESSION' AND subject_id = $2", [u, id]);
async function erase(run) {
  for (let i = 1; i <= 40; i += 1) {
    const [r] = await srv('SELECT * FROM public.server_erase_cognitive_run_v1($1, 64)', [run]);
    if (!['IN_PROGRESS', 'RETRY'].includes(r.outcome)) return r.outcome;
  }
  throw new Error('the erasure did not finish in 40 passes');
}
const sessionExists = async (s) => (await one('SELECT count(*)::int AS n FROM public.conversation_sessions WHERE id = $1', [s])).n === 1;
const boundaryClosed = async () => {
  await owner();
  const r = await one("SELECT (SELECT count(*)::int FROM personal_data_private.erasure_authorizations) AS n, coalesce(current_setting('qandeel.personal_erasure', true), '') AS s");
  assert.deepEqual([r.n, r.s], [0, ''], 'the governed erasure boundary is closed');
};
/** u with conversations A (bound to a goal) and B and a GOAL measurement; v with conversation C. All measured. */
async function world() {
  const [u, v] = [await human(), await human()];
  const w = { u, v, a: await conversation(u), b: await conversation(u), c: await conversation(v) };
  w.goal = await goalMeasurement(u);
  await measure(u, w.a, w.goal);
  await measure(u, w.b);
  await measure(v, w.c);
  assert.deepEqual(await keyed(w.a), { ...FULL, him_session_context_bindings: 1 }, 'A: the whole measurement footprint exists');
  assert.deepEqual(await keyed(w.b), FULL, 'B: the whole measurement footprint exists');
  assert.deepEqual(await keyed(w.c), FULL, 'C: the whole measurement footprint exists');
  return w;
}

// ----------------------------------------------------------------------------------------- the pre-0276 path (controls)
/** The counted edits of 0276, as [function, the text 0276 put in, the text it replaced]: read from the migration file. */
function edits() {
  const out = [];
  const re = /SELECT pg_temp\.isr01_0276_edit\('([^']+)', jsonb_build_array\(\s*jsonb_build_object\('count', 1,\s*'from', \$e\$([\s\S]*?)\$e\$,\s*'to', \$e\$([\s\S]*?)\$e\$\)\)\);/gu;
  for (const m of MIGRATION.matchAll(re)) out.push({ fn: m[1], from: m[2], to: m[3] });
  assert.deepEqual(out.map((e) => e.fn), [STEP, REMAINING], 'the migration declares exactly its two counted edits');
  return out;
}
/** Installs the pre-0276 bodies of the erasure step and the residue check (this transaction only). */
async function pre0276() {
  await owner();
  for (const e of edits()) {
    const def = (await one('SELECT pg_get_functiondef($1::regprocedure) AS d', [e.fn])).d.replace(/\r\n/gu, '\n');
    assert.equal(def.split(e.to).length - 1, 1, `${e.fn}: the live body carries 0276's edit exactly once`);
    await q(def.replace(e.to, () => e.from));
    assert.ok(!(await one('SELECT prosrc FROM pg_proc WHERE oid = $1::regprocedure', [e.fn])).prosrc.includes('0276'), `${e.fn}: the control installs the pre-0276 body`);
  }
}
/** The migration's own backfill block, executed as the migration executes it. */
function backfillBlock() {
  const m = MIGRATION.match(/\nDO \$backfill\$\n[\s\S]*?\n\$backfill\$;/u);
  assert.ok(m, 'the migration carries its $backfill$ block');
  return m[0];
}

// ------------------------------------------------------------------------------------------------------------ catalogue
async function verifyCatalogue(report) {
  await report.section('C0 catalogue: the new functions, the two counted edits, the guard on both doors, the boundary\'s openers, 0273 untouched, nothing orphaned', async () => {
    await owner();
    for (const fn of NEW) {
      const p = await one(`SELECT p.prosecdef, p.proconfig, pg_get_userbyid(p.proowner) AS o, p.prosrc,
          has_function_privilege('anon', p.oid, 'EXECUTE') OR has_function_privilege('authenticated', p.oid, 'EXECUTE')
            OR has_function_privilege('service_role', p.oid, 'EXECUTE') AS app FROM pg_proc p WHERE p.oid = $1::regprocedure`, [fn]);
      assert.deepEqual([p.proconfig, p.app], [['search_path=""'], false], `${fn}: pinned search path, no application role`);
      assert.equal(p.prosecdef, fn === GUARD, `${fn}: only the trigger guard is a definer`);
      assert.ok(!/set_config\('qandeel\.personal_erasure'|erasure_authorizations|session_replication_role|DISABLE TRIGGER/u.test(p.prosrc), `${fn}: opens no boundary and disables nothing`);
    }
    const step = (await one('SELECT prosrc FROM pg_proc WHERE oid = $1::regprocedure', [STEP])).prosrc;
    const call = 'cognition_private.erase_conversation_measurements_v1(p_run.user_id, ARRAY[p_run.subject_id::text])';
    assert.equal(step.split(call).length - 1, 1, 'the erasure step erases the measurements exactly once');
    assert.ok(step.indexOf('WHEN 9 THEN') < step.indexOf(call) && step.indexOf(call) < step.indexOf('WHEN 10 THEN'), 'in step 9, before the evidence step');
    assert.ok(step.includes("IF p_run.origin = 'OWNER_DELETION' AND p_run.subject_kind = 'SESSION' THEN\n      n := n + " + call.slice(0, 20)), 'only for a deleted conversation');
    for (const kept of ['erasure_detach_kept_origins_v1(p_run)', 'erasure_reevaluate_evidence_items_v1(p_run)', 'erasure_withdraw_replays_v1(p_run)',
      'erase_session_replays_and_voice_v1(p_run)', 'erase_knowledge_embeddings_v1(p_run)', 'erasure_understanding_revisions_v1(r)',
      'erasure_hearing_sessions_v1(r)', 'erasure_episode_sessions_v1(r)']) assert.ok(step.includes(kept), `the step keeps ${kept}`);
    const remaining = (await one('SELECT prosrc FROM pg_proc WHERE oid = $1::regprocedure', [REMAINING])).prosrc;
    assert.equal(remaining.split('cognition_private.conversation_measurements_remain_v1(p_run.user_id, p_run.subject_id)').length - 1, 1, 'the residue check reads the measurements exactly once');
    for (const kept of ['erasure_evidence_items_v1(p_run.id)', 'erasure_understanding_revisions_v1(p_run.id)', 'erasure_embedding_targeted_v1(',
      'erasure_episode_sessions_v1(p_run.id)', 'erasure_hearing_sessions_v1(p_run.id)']) assert.ok(remaining.includes(kept), `the residue check keeps ${kept}`);
    assert.equal((await one('SELECT cognition_private.erasure_step_count_v1() AS n')).n, 11, 'no step was added');
    const triggers = await rows(`SELECT t.tgrelid::regclass::text AS tbl, t.tgname, t.tgtype, t.tgenabled FROM pg_trigger t
        WHERE t.tgfoid = $1::regprocedure AND NOT t.tgisinternal ORDER BY 1`, [GUARD]);
    assert.deepEqual(triggers.map((t) => [t.tbl, t.tgname, t.tgtype, t.tgenabled]), [
      ['him_measurement_events', 'him_measurement_events_deleted_conversation', 7, 'O'],
      ['him_session_context_bindings', 'him_session_context_bindings_deleted_conversation', 7, 'O']], 'the guard: BEFORE INSERT FOR EACH ROW on both doors, enabled');
    // The governed boundary: 0276 adds no function that opens it (verify-migration-0130's census is unchanged).
    const openers = await rows(`SELECT n.nspname || '.' || p.proname AS fn FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
        WHERE p.prosrc ~ 'set_config\\(''qandeel\\.personal_erasure''' OR p.prosrc ~* 'INSERT\\s+INTO\\s+personal_data_private\\.erasure_authorizations' ORDER BY 1`);
    assert.deepEqual(openers.map((r) => r.fn), ['cognition_private.erase_run_v1', 'personal_data_private.erase_personal_account_v1'], 'only the governed erasures open the boundary');
    assert.equal((await one("SELECT count(*)::int AS n FROM pg_policy p WHERE p.polname LIKE '%\\_owner\\_read\\_bar' AND NOT p.polpermissive AND p.polcmd = 'r'")).n, 27, '0273\'s 27 read bars are untouched');
    assert.equal(MIGRATION.replace(/--[^\n]*/gu, '').match(/\b(CREATE|ALTER|DROP)\s+(TABLE|POLICY)\b|\bGRANT\b|\bALTER\s+TABLE\b/giu), null, 'the migration creates or alters no table or policy and grants nothing');
    // The backfill left nothing: no measurement row names a conversation that is gone or under an owner deletion.
    const orphans = await one(`SELECT count(*)::int AS n FROM (
          SELECT lower(m.context_id) AS sid FROM public.him_measurement_events m WHERE m.context_kind = 'CONVERSATION_SESSION'
          UNION ALL SELECT lower(m.context_id) FROM public.him_measurement_observations m WHERE m.context_kind = 'CONVERSATION_SESSION'
          UNION ALL SELECT lower(m.context_id) FROM public.him_calculation_results m WHERE m.context_kind = 'CONVERSATION_SESSION'
          UNION ALL SELECT lower(m.context_id) FROM public.him_calibration_evaluations m WHERE m.context_kind = 'CONVERSATION_SESSION'
          UNION ALL SELECT lower(m.context_id) FROM public.him_metric_snapshots m WHERE m.context_kind = 'CONVERSATION_SESSION'
          UNION ALL SELECT b.conversation_session_id::text FROM public.him_session_context_bindings b) x
        WHERE NOT EXISTS (SELECT 1 FROM public.conversation_sessions s WHERE s.id::text = x.sid)
           OR EXISTS (SELECT 1 FROM cognition_private.erasure_runs r WHERE r.origin = 'OWNER_DELETION' AND r.subject_kind = 'SESSION' AND r.subject_id::text = x.sid)`);
    assert.equal(orphans.n, 0, 'no measurement row of a deleted conversation exists');
    await boundaryClosed();
  });
}

// ------------------------------------------------------------------------------------------------------------ behaviour
async function verifyBehaviour(scenario) {
  await scenario('D1 THE REAL PATH: deleting conversation A erases every measurement row of A; B, the GOAL measurement and another person are untouched', async () => {
    const w = await world();
    const kept = await footprint([w.u, w.v], [w.a]);
    assert.ok(total(kept) > 20 && kept.him_measurement_targets.length === 1, 'the kept footprint: B, the GOAL measurement with its target, and person v');
    const readsBefore = (await mine(w.u, 'SELECT count(*)::int AS n FROM public.him_measurement_observations'))[0].n;
    assert.equal(readsBefore, 5, 'before: the owner reads the observations of A, B and the GOAL');
    assert.equal(await del(w.u, w.a), 'DELETED');
    const run = await runOf(w.u, w.a);
    assert.ok(['PENDING', 'EXPANDED'].includes(run.state), 'the run is open: nothing is erased yet');
    assert.deepEqual(await keyed(w.a), { ...FULL, him_session_context_bindings: 1 }, 'A\'s rows still exist at the commit');
    assert.equal((await mine(w.u, 'SELECT count(*)::int AS n FROM public.him_measurement_observations'))[0].n, 3, 'from the commit A\'s observations are not read by their owner (0273, unchanged)');
    assert.equal(await erase(run.id), 'ERASED', 'the conversation\'s erasure finishes');
    assert.deepEqual(await keyed(w.a), NONE, 'EVERY measurement row and the binding of A are erased');
    assert.equal(await sessionExists(w.a), false, 'with the conversation itself');
    assert.deepEqual(await footprint([w.u, w.v], [w.a]), kept, 'B\'s rows, the GOAL measurement, the target and every row of v are byte-identical');
    assert.equal(total(await footprint([w.u, w.v])), total(kept), 'and nothing else of either person remains');
    assert.equal((await mine(w.u, 'SELECT count(*)::int AS n FROM public.him_measurement_observations'))[0].n, 3, 'the owner still reads B\'s and the GOAL\'s observations');
    assert.equal((await mine(w.v, 'SELECT count(*)::int AS n FROM public.him_measurement_observations'))[0].n, 2, 'person v reads the same as before');
    assert.equal((await one('SELECT count(*)::int AS n FROM public.him_measurement_targets WHERE id = $1', [w.goal])).n, 1, 'the goal the conversation was bound to is the person\'s own and stays');
    await boundaryClosed();
  });

  await scenario('D2 ANOTHER MODULE HOLDS THE EVIDENCE: the run ends BLOCKED, the conversation stays, its measurements are erased all the same', async () => {
    const w = await world();
    const kept = await footprint([w.u, w.v], [w.a]);
    await owner();
    // The declared fixture: the residue read answers PUBLIC for every conversation (as a publication provenance would).
    const sig = await one("SELECT pg_get_function_identity_arguments(p.oid) AS a FROM pg_proc p WHERE p.oid = 'cognition_private.session_evidence_residue_v1'::regproc");
    await q(`CREATE OR REPLACE FUNCTION cognition_private.session_evidence_residue_v1(${sig.a}) RETURNS text[] LANGUAGE sql STABLE SET search_path = '' AS $f$ SELECT ARRAY['PUBLIC']::text[] $f$`);
    assert.equal(await del(w.u, w.a), 'DELETED');
    const run = await runOf(w.u, w.a);
    assert.equal(await erase(run.id), 'BLOCKED', 'the evidence is held: the run ends BLOCKED');
    assert.deepEqual((await runOf(w.u, w.a)).residue_classes, ['PUBLIC']);
    assert.equal(await sessionExists(w.a), true, 'the conversation row stays (another module holds it)');
    assert.equal((await one('SELECT count(*)::int AS n FROM public.conversation_turns WHERE session_id = $1', [w.a])).n, 2, 'and its turns');
    assert.deepEqual(await keyed(w.a), NONE, 'its measurement rows and its binding are erased all the same');
    assert.deepEqual(await footprint([w.u, w.v], [w.a]), kept, 'everything else is untouched');
    assert.equal(await as('authenticated', w.u, "SELECT id FROM public.create_hse_energy_measurement($1, 'HIGH', now())", [w.a]), '55000', 'and nothing is measured in it again');
  });

  await scenario('D3 THE GUARD: nothing is measured in, or bound to, a conversation under deletion; the kept conversation accepts both', async () => {
    const w = await world();
    assert.equal(await del(w.u, w.a), 'DELETED');
    assert.ok(['PENDING', 'EXPANDED'].includes((await runOf(w.u, w.a)).state), 'the run is open');
    assert.equal(await as('authenticated', w.u, "SELECT id FROM public.create_hse_energy_measurement($1, 'HIGH', now())", [w.a]), '55000', 'a new measurement in the deleted conversation is refused');
    assert.equal(await as('authenticated', w.u, "SELECT id FROM public.set_him_session_context_binding_v1($1, $2, 'GOAL', $3)", [w.u, w.a, (await mine(w.u, "SELECT id FROM public.create_him_motivation_measurement_target('GOAL', $1)", [`${PLACEHOLDER} 2`]))[0].id]),
      '55000', 'a new binding of the deleted conversation is refused');
    assert.equal((await mine(w.u, "SELECT id FROM public.create_hse_energy_measurement($1, 'LOW', now())", [w.b])).length, 1, 'the kept conversation is still measured');
    assert.equal((await mine(w.u, "SELECT id FROM public.set_him_session_context_binding_v1($1, $2, 'GOAL', $3)", [w.u, w.b, w.goal])).length, 1, 'and still bound');
    assert.equal((await mine(w.v, "SELECT id FROM public.create_hse_energy_measurement($1, 'LOW', now())", [w.c])).length, 1, 'another person is unaffected');
    assert.equal((await mine(w.u, "SELECT id FROM public.create_hse_motivation_measurement($1, 'LOW', now())", [w.goal])).length, 1, 'a measurement of a GOAL is unaffected');
    assert.equal(await erase((await runOf(w.u, w.a)).id), 'ERASED');
    assert.deepEqual(await keyed(w.a), NONE);
    assert.ok(['55000', '42501'].includes(await as('authenticated', w.u, "SELECT id FROM public.create_hse_energy_measurement($1, 'HIGH', now())", [w.a])), 'after the erasure it is refused as well');
    assert.deepEqual(await keyed(w.a), NONE, 'nothing returned');
  });

  await scenario('D4 THE BOUNDARY: outside the governed erasure the eraser deletes nothing; no application role executes it; inside, only what it is given', async () => {
    const w = await world();
    const before = await footprint([w.u, w.v]);
    await owner();
    for (const role of ['anon', 'authenticated', 'service_role']) {
      assert.equal(await as(role, w.u, 'SELECT cognition_private.erase_conversation_measurements_v1($1, $2)', [w.u, [w.a]]), '42501', `${role} cannot execute the eraser`);
      assert.equal(await as(role, w.u, 'SELECT cognition_private.conversation_measurements_remain_v1($1, $2)', [w.u, w.a]), '42501', `${role} cannot execute the check`);
    }
    await q('SAVEPOINT outside');
    let refused = null;
    try { await q('SELECT cognition_private.erase_conversation_measurements_v1($1, $2)', [w.u, [w.a]]); } catch (e) { refused = e.code; }
    await q('ROLLBACK TO SAVEPOINT outside');
    assert.equal(refused, '55000', 'outside the boundary the immutability guards refuse the erasure, even for the database owner');
    assert.deepEqual(await footprint([w.u, w.v]), before, 'nothing was deleted');
    assert.equal((await one('SELECT cognition_private.erase_conversation_measurements_v1($1, $2) AS n', [w.u, []])).n, '0', 'no conversation given: nothing');
    // Inside the boundary (opened here as the governed erasure opens it; the verifier is the database owner).
    const kept = await footprint([w.u, w.v], [w.a]);
    await q('INSERT INTO personal_data_private.erasure_authorizations (transaction_id, deletion_id) VALUES (txid_current(), $1)', [randomUUID()]);
    await q("SELECT set_config('qandeel.personal_erasure', txid_current()::text, true)");
    assert.equal((await one('SELECT cognition_private.erase_conversation_measurements_v1($1, $2) AS n', [w.v, [w.a]])).n, '0', 'another person\'s id with u\'s conversation: nothing is erased');
    assert.deepEqual(await footprint([w.u, w.v]), before, 'nothing was deleted for the wrong person');
    assert.equal((await one('SELECT cognition_private.erase_conversation_measurements_v1($1, $2) AS n', [w.u, [w.a]])).n, '10', 'A: 1 event, 2 observations, 2 results, 2 snapshots, 1 evaluation, 1 supersession and the binding');
    await q('DELETE FROM personal_data_private.erasure_authorizations WHERE transaction_id = txid_current()');
    await q("SELECT set_config('qandeel.personal_erasure', '', true)");
    assert.deepEqual(await keyed(w.a), NONE, 'A\'s rows are gone');
    assert.equal((await one('SELECT cognition_private.conversation_measurements_remain_v1($1, $2) AS r', [w.u, w.a])).r, false, 'the residue check agrees');
    assert.equal((await one('SELECT cognition_private.conversation_measurements_remain_v1($1, $2) AS r', [w.u, w.b])).r, true, 'and sees B\'s');
    assert.deepEqual(await footprint([w.u, w.v], [w.a]), kept, 'B, the GOAL measurement and person v are untouched');
  });

  await scenario('B1 THE BACKFILL as shipped: the rows earlier deletions left are erased; kept rows untouched; a second replay changes nothing', async () => {
    const w = await world();
    w.a2 = await conversation(w.u);
    await measure(w.u, w.a2);
    // (i) the real pre-0276 path: A deleted and erased - its measurement rows dangle.
    await pre0276();
    assert.equal(await del(w.u, w.a), 'DELETED');
    assert.equal(await erase((await runOf(w.u, w.a)).id), 'ERASED');
    assert.equal(await sessionExists(w.a), false, 'A is gone');
    assert.deepEqual(await keyed(w.a), FULL, 'pre-0276: A\'s measurement rows were left behind, naming a conversation that no longer exists');
    // (ii) A2 deleted, its run not yet erased (as a deletion blocked before 0276 would stand).
    assert.equal(await del(w.u, w.a2), 'DELETED');
    assert.deepEqual(await keyed(w.a2), FULL, 'A2\'s rows stand, their conversation under an owner deletion');
    const kept = await footprint([w.u, w.v], [w.a, w.a2]);
    const block = backfillBlock();
    await q(block);
    assert.deepEqual(await keyed(w.a), NONE, 'the backfill erased the dangling rows of A');
    assert.deepEqual(await keyed(w.a2), NONE, 'and the rows of the conversation under deletion');
    assert.deepEqual(await footprint([w.u, w.v], [w.a, w.a2]), kept, 'B, the GOAL measurement, the target and person v are byte-identical');
    assert.equal(total(await footprint([w.u, w.v])), total(kept), 'nothing else remains');
    await boundaryClosed();
    // Idempotent: the same block again.
    const events = async () => (await one('SELECT count(*)::int AS n FROM public.him_measurement_events')).n;
    const eventsBefore = await events();
    await q(block);
    assert.deepEqual(await footprint([w.u, w.v], [w.a, w.a2]), kept, 'a second replay changes nothing');
    assert.equal(await events(), eventsBefore, 'no row of anyone was deleted by it');
    await boundaryClosed();
  });
}

// ------------------------------------------------------------------------------------------------------------- controls
async function verifyControls(scenario) {
  await scenario('N1 NEGATIVE CONTROL: the pre-0276 step and residue check - the deletion ends ERASED and the measurement rows REMAIN (D1 fails without 0276)', async () => {
    const w = await world();
    await pre0276();
    assert.equal(await del(w.u, w.a), 'DELETED');
    assert.equal(await erase((await runOf(w.u, w.a)).id), 'ERASED', 'the pre-0276 erasure reports the conversation erased');
    assert.equal(await sessionExists(w.a), false, 'the conversation is gone');
    const left = await keyed(w.a);
    assert.deepEqual(left, FULL, 'and every measurement row of it is still there, naming the deleted conversation (the gap)');
    assert.equal((await one("SELECT count(*)::int AS n FROM public.him_measurement_observations WHERE context_id = $1::text AND response_code IN ('HIGH', 'LOW')", [w.a])).n, 2, 'with the person\'s structured answers');
  });

  await scenario('N2 NEGATIVE CONTROL: without the guard trigger a measurement is recorded in a conversation under deletion (D3 fails)', async () => {
    const w = await world();
    assert.equal(await del(w.u, w.a), 'DELETED');
    assert.equal(await as('authenticated', w.u, "SELECT id FROM public.create_hse_energy_measurement($1, 'HIGH', now())", [w.a]), '55000', 'with the guard: refused');
    await owner();
    await q('DROP TRIGGER him_measurement_events_deleted_conversation ON public.him_measurement_events');
    const made = await as('authenticated', w.u, "SELECT id FROM public.create_hse_energy_measurement($1, 'HIGH', now())", [w.a]);
    assert.ok(Array.isArray(made) && made.length === 1, 'without the guard: a new measurement is recorded in the deleted conversation');
  });
}

runVerifier('0276', async (setStage) => {
  await rt.client.connect();
  await q("SET lock_timeout = '10s'");
  await q("SET statement_timeout = '180s'");
  await owner();
  const report = createScenarioReport('0276', { query: q, restore: () => owner() });
  const only = process.env.VERIFY_0276_ONLY ? new RegExp(process.env.VERIFY_0276_ONLY, 'u') : null;
  const scenario = async (name, body) => {
    if (only && !only.test(name)) return;
    await owner();
    await q('BEGIN');
    try { await report.isolated(name, body); } finally { await q('ROLLBACK').catch(() => undefined); }
  };
  setStage('catalogue');
  if (!only) await verifyCatalogue(report);
  setStage('behaviour');
  await verifyBehaviour(scenario);
  setStage('controls');
  await verifyControls(scenario);
  report.print();
  report.assertAllPassed();
}, () => rt.client.end().catch(() => undefined));
