// Real-PostgreSQL verifier for migration 0235 (INTEL-SEMANTIC-REVIEW-01, ARC 1 stage 1: the cognitive-analysis consent,
// the immediate-exclusion fences, activation modes and decision records). Synthetic data only: no provider is called and
// no text of any real conversation exists in this file.
//
//   C0  catalogue: eight cognition tables, RLS on, postgres-owned, no direct privilege for any application role; the server
//       functions definers, service_role's only; the cognition_private internals no role's; the catalogue EMPTY; every
//       table registered for account erasure with a cascading foreign key to the account
//   B1  the states: GATE_NOT_INSTALLED permits analysis (transition); with a text installed NOT_GRANTED does not; grant
//       (idempotent; command conflict); pause (formation stops, knowledge stays usable); resume; withdraw (use stops; erasure
//       due in 30 days); renewal cancels the erasure; a new version makes the grant VERSION_NOT_CURRENT
//   B2  the write fence: PROCEED; a changed epoch → DISCARD_CONSENT_CHANGED; a barred input → DISCARD_SUPPRESSED; not
//       permitted → DISCARD_NOT_PERMITTED
//   B3  the read filter (A1-P7): a suppressed subject is never supplied from the commit of the command; nothing is supplied
//       after a withdrawal; a pause keeps existing knowledge usable
//   B4  append-only and guarded: the acts, marks, mode history, decision records and texts cannot be changed or deleted;
//       the head and the mode change only through their commands
//   B5  activation modes: LEGACY by default; operator change; automatic HELD only from ACTIVE / SHADOW; history recorded
//   B6  decision records: content-free fields only; 90-day retention prune removes only what is older; reads are logged
//   R1  RACE, the command commits first (A1-P8): a job that began before a withdrawal and commits after it is discarded
//   R2  RACE, the writer commits first (A1-P8): the deletion waits for the writer's committing transaction, then bars it;
//       a retry of the same job (the old epoch) is discarded
//   E1  the account erasure removes every cognition row of the account
//   N1  NEGATIVE CONTROL: a write fence that ignores the epoch lets the late result of R1 through
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import process from 'node:process';
import pg from 'pg';
import { createScenarioReport } from './verifier-scenarios.mjs';
import { runVerifier } from './public-runtime-verifier-support.mjs';

const URL_ = process.env.DATABASE_URL;
const a = new pg.Client({ connectionString: URL_ });
const b = new pg.Client({ connectionString: URL_ });
const q = (sql, v = []) => a.query(sql, v);
const rows = async (sql, v = []) => (await a.query(sql, v)).rows;
const one = async (sql, v = []) => (await rows(sql, v))[0];
const TABLES = ['consent_texts', 'consent_heads', 'consent_events', 'suppression_marks', 'activation_modes', 'activation_mode_events',
  'decision_records', 'decision_record_reads'];
const SERVER = ['server_cognitive_consent_state_v1(uuid)', 'server_grant_cognitive_consent_v1(uuid,uuid,text)', 'server_pause_cognitive_analysis_v1(uuid,uuid)',
  'server_resume_cognitive_analysis_v1(uuid,uuid)', 'server_withdraw_cognitive_consent_v1(uuid,uuid)', 'server_suppress_cognitive_subjects_v1(uuid,uuid,text,uuid[])',
  'server_cognition_begin_v1(uuid)', 'server_cognition_read_filter_v1(uuid,text,uuid[])', 'server_due_withdrawn_cognition_v1(integer)',
  'server_activation_mode_v1(uuid,text)', 'server_hold_cognitive_responsibility_v1(uuid,text,text)', 'server_record_cognitive_decision_v1(uuid,jsonb)',
  'server_read_cognitive_decisions_v1(uuid,text,text,timestamptz,integer)', 'server_prune_cognitive_decisions_v1(integer)'];
const TEXT = (n) => ({ ar: `نص موافقة اصطناعي للاختبار ${n}`, en: `synthetic test consent text ${n}` });
const committedUsers = [];

async function person(client = a) {
  const id = randomUUID();
  await client.query('INSERT INTO auth.users(id) VALUES ($1)', [id]);
  return id;
}
async function server(sql, v = []) {
  await q('SET ROLE service_role');
  try { return await rows(sql, v); } finally { await q('RESET ROLE'); }
}
const state = async (u) => (await server('SELECT * FROM public.server_cognitive_consent_state_v1($1)', [u]))[0];
const begin = async (u) => (await server('SELECT * FROM public.server_cognition_begin_v1($1)', [u]))[0];
const install = (v, n) => q('SELECT * FROM cognition_private.install_consent_text_v1($1, $2, $3)', [v, TEXT(n).ar, TEXT(n).en]);
const grant = async (u, v, cmd = randomUUID()) => (await server('SELECT * FROM public.server_grant_cognitive_consent_v1($1, $2, $3)', [u, cmd, v]))[0];
const act = async (fn, u, cmd = randomUUID()) => (await server(`SELECT * FROM public.${fn}($1, $2)`, [u, cmd]))[0];
const suppress = async (u, kind, ids, cmd = randomUUID()) => (await server('SELECT * FROM public.server_suppress_cognitive_subjects_v1($1, $2, $3, $4)', [u, cmd, kind, ids]))[0];
const fence = async (u, epoch, subjects = []) => (await one('SELECT cognition_private.write_fence_v1($1, $2, $3) AS f', [u, epoch, JSON.stringify(subjects)])).f;
const readable = async (u, kind, ids) => (await server('SELECT subject_id FROM public.server_cognition_read_filter_v1($1, $2, $3)', [u, kind, ids])).map((r) => r.subject_id).sort();
const refused = async (sql, v, code) => {
  await q('SAVEPOINT refused');
  let error = null;
  try { await q(sql, v); } catch (e) { error = e; }
  try { assert.ok(error, `not refused: ${sql}`); if (code) assert.match(String(error.message), code, sql); } finally { await q('ROLLBACK TO SAVEPOINT refused'); }
};

async function catalogue(report) {
  await report.section('C0 catalogue', async () => {
    for (const t of TABLES) {
      const r = await one(`SELECT c.relrowsecurity rls, pg_get_userbyid(c.relowner) owner FROM pg_class c WHERE c.oid = $1::regclass`, [`cognition_private.${t}`]);
      assert.deepEqual(r, { rls: true, owner: 'postgres' }, `${t} default-deny`);
      for (const role of ['anon', 'authenticated', 'service_role']) {
        const [{ p }] = await rows('SELECT has_table_privilege($1, $2, \'SELECT,INSERT,UPDATE,DELETE\') p', [role, `cognition_private.${t}`]);
        assert.equal(p, false, `${role} on ${t}`);
      }
    }
    for (const f of SERVER) {
      const r = await one(`SELECT p.prosecdef d, pg_get_userbyid(p.proowner) o, has_function_privilege('service_role', p.oid, 'EXECUTE') s,
        has_function_privilege('authenticated', p.oid, 'EXECUTE') au, has_function_privilege('anon', p.oid, 'EXECUTE') an,
        array_to_string(p.proconfig, ',') cfg FROM pg_proc p WHERE p.oid = $1::regprocedure`, [`public.${f}`]);
      assert.deepEqual(r, { d: true, o: 'postgres', s: true, au: false, an: false, cfg: 'search_path=""' }, f);
    }
    const internal = await rows(`SELECT p.oid::regprocedure::text f FROM pg_proc p WHERE p.pronamespace = 'cognition_private'::regnamespace
      AND (has_function_privilege('service_role', p.oid, 'EXECUTE') OR has_function_privilege('authenticated', p.oid, 'EXECUTE'))`);
    assert.deepEqual(internal, [], 'no application role executes a cognition_private internal');
    assert.equal(Number((await one('SELECT count(*) n FROM cognition_private.consent_texts')).n), 0, 'the catalogue is empty');
    for (const t of TABLES.filter((x) => x !== 'consent_texts')) {
      assert.equal((await one('SELECT coverage FROM account_erasure_private.coverage_registry WHERE relation = $1', [`cognition_private.${t}`]))?.coverage, 'ACCOUNT_CASCADE', `${t} registered`);
      const fk = await one(`SELECT confdeltype d FROM pg_constraint WHERE conrelid = $1::regclass AND contype = 'f' AND confrelid = 'public.users'::regclass`, [`cognition_private.${t}`]);
      assert.equal(fk?.d, 'c', `${t} cascades from the account`);
    }
  });
}

async function behaviour(report) {
  await q('BEGIN');
  try {
    await report.isolated('B1 the states and the person\'s four acts', async () => {
      const u = await person();
      let s = await state(u);
      assert.equal(s.consent_state, 'GATE_NOT_INSTALLED'); assert.equal(s.analysis_permitted, true);
      await install('COGNITIVE_ANALYSIS_V1', 1);
      s = await state(u);
      assert.deepEqual([s.consent_state, s.analysis_permitted, s.knowledge_usable, s.current_version], ['NOT_GRANTED', false, false, 'COGNITIVE_ANALYSIS_V1']);
      assert.equal((await grant(u, 'COGNITIVE_ANALYSIS_V9')).outcome, 'VERSION_NOT_CURRENT');
      assert.equal((await act('server_pause_cognitive_analysis_v1', u)).outcome, 'NOT_GRANTED');
      const cmd = randomUUID();
      const g = await grant(u, 'COGNITIVE_ANALYSIS_V1', cmd);
      assert.equal(g.outcome, 'GRANTED');
      assert.deepEqual(await grant(u, 'COGNITIVE_ANALYSIS_V1', cmd), g, 'a replayed command answers the same');
      assert.equal((await act('server_pause_cognitive_analysis_v1', u, cmd)).outcome, 'COMMAND_CONFLICT');
      assert.equal((await grant(u, 'COGNITIVE_ANALYSIS_V1')).epoch, g.epoch, 'a grant of the granted version changes nothing');
      s = await state(u);
      assert.deepEqual([s.consent_state, s.analysis_permitted], ['GRANTED_CURRENT', true]);
      const p = await act('server_pause_cognitive_analysis_v1', u);
      assert.equal(p.outcome, 'PAUSED'); assert.ok(Number(p.epoch) > Number(g.epoch));
      s = await state(u);
      assert.deepEqual([s.consent_state, s.analysis_permitted, s.knowledge_usable], ['PAUSED', false, true]);
      assert.equal((await act('server_resume_cognitive_analysis_v1', u)).outcome, 'RESUMED');
      assert.equal((await act('server_resume_cognitive_analysis_v1', u)).outcome, 'NOT_PAUSED');
      const w = await act('server_withdraw_cognitive_consent_v1', u);
      assert.equal(w.outcome, 'WITHDRAWN');
      const [{ days }] = await rows('SELECT round(extract(epoch FROM erase_due_at - withdrawn_at) / 86400) days FROM cognition_private.consent_heads WHERE user_id = $1', [u]);
      assert.equal(Number(days), 30, 'automatic erasure due 30 days after withdrawal (OD-1)');
      s = await state(u);
      assert.deepEqual([s.consent_state, s.analysis_permitted, s.knowledge_usable], ['WITHDRAWN', false, false]);
      assert.equal((await grant(u, 'COGNITIVE_ANALYSIS_V1')).outcome, 'GRANTED', 'renewal');
      s = await state(u);
      assert.deepEqual([s.consent_state, s.erase_due_at], ['GRANTED_CURRENT', null], 'renewal cancels the erasure');
      await install('COGNITIVE_ANALYSIS_V2', 2);
      s = await state(u);
      assert.deepEqual([s.consent_state, s.analysis_permitted, s.knowledge_usable], ['VERSION_NOT_CURRENT', false, true]);
      const acts = await rows('SELECT act FROM cognition_private.consent_events WHERE user_id = $1 ORDER BY recorded_at', [u]);
      assert.deepEqual(acts.map((r) => r.act), ['GRANT', 'PAUSE', 'RESUME', 'WITHDRAW', 'GRANT']);
    });

    await report.isolated('B2 the write fence', async () => {
      await install('COGNITIVE_ANALYSIS_V1', 1);
      const u = await person();
      assert.equal(await fence(u, 1, []), 'DISCARD_NOT_PERMITTED', 'not granted');
      const { epoch } = await grant(u, 'COGNITIVE_ANALYSIS_V1');
      const session = randomUUID();
      assert.equal(await fence(u, epoch, [{ kind: 'SESSION', id: session }]), 'PROCEED');
      assert.equal(await fence(u, Number(epoch) - 1, []), 'DISCARD_CONSENT_CHANGED');
      const sup = await suppress(u, 'SESSION', [session]);
      assert.equal(await fence(u, sup.epoch, [{ kind: 'SESSION', id: session }]), 'DISCARD_SUPPRESSED');
      assert.equal(await fence(u, sup.epoch, [{ kind: 'UNIT', id: session }]), 'PROCEED', 'a mark bars its own kind only');
    });

    await report.isolated('B3 the read filter (A1-P7)', async () => {
      const u = await person();
      const [m1, m2] = [randomUUID(), randomUUID()];
      assert.deepEqual(await readable(u, 'MEMORY', [m1, m2]), [m1, m2].sort(), 'before any act');
      await suppress(u, 'MEMORY', [m1]);
      assert.deepEqual(await readable(u, 'MEMORY', [m1, m2]), [m2], 'the barred item is never supplied');
      assert.deepEqual((await suppress(u, 'MEMORY', [m1])).outcome, 'NOTHING_TO_SUPPRESS');
      await install('COGNITIVE_ANALYSIS_V1', 1);
      await grant(u, 'COGNITIVE_ANALYSIS_V1');
      await act('server_pause_cognitive_analysis_v1', u);
      assert.deepEqual(await readable(u, 'MEMORY', [m1, m2]), [m2], 'a pause keeps existing knowledge usable');
      await act('server_withdraw_cognitive_consent_v1', u);
      assert.deepEqual(await readable(u, 'MEMORY', [m1, m2]), [], 'nothing after a withdrawal');
    });

    await report.isolated('B4 append-only and guarded', async () => {
      await install('COGNITIVE_ANALYSIS_V1', 1);
      const u = await person();
      await grant(u, 'COGNITIVE_ANALYSIS_V1');
      await suppress(u, 'READING', [randomUUID()]);
      await refused('UPDATE cognition_private.consent_events SET act = act WHERE user_id = $1', [u], /APPEND_ONLY/u);
      await refused('DELETE FROM cognition_private.consent_events WHERE user_id = $1', [u], /APPEND_ONLY/u);
      await refused('DELETE FROM cognition_private.suppression_marks WHERE user_id = $1', [u], /APPEND_ONLY/u);
      await refused('UPDATE cognition_private.consent_heads SET epoch = 1 WHERE user_id = $1', [u], /ONLY_BY_ITS_COMMANDS/u);
      await refused("UPDATE cognition_private.consent_texts SET text_ar = 'x'", [], /IMMUTABLE/u);
      await refused('DELETE FROM cognition_private.consent_texts', [], /IMMUTABLE/u);
    });

    await report.isolated('B5 activation modes', async () => {
      const u = await person();
      const mode = async () => (await server('SELECT * FROM public.server_activation_mode_v1($1, $2)', [u, 'INTERPRETATION']))[0];
      assert.equal((await mode()).mode, 'LEGACY');
      assert.equal((await server('SELECT * FROM public.server_hold_cognitive_responsibility_v1($1, $2, $3)', [u, 'INTERPRETATION', 'REPEATED_FAILURE']))[0].outcome, 'NOT_HELD');
      await q('SELECT * FROM cognition_private.operator_set_activation_mode_v1($1, $2, $3, $4)', [u, 'INTERPRETATION', 'ACTIVE', 'STAGE_ACCEPTED']);
      assert.equal((await mode()).mode, 'ACTIVE');
      assert.equal((await server('SELECT * FROM public.server_hold_cognitive_responsibility_v1($1, $2, $3)', [u, 'INTERPRETATION', 'REPEATED_FAILURE']))[0].outcome, 'CHANGED');
      assert.deepEqual(await mode(), { mode: 'HELD', mode_version: '2' });
      const h = await rows('SELECT from_mode, to_mode, actor FROM cognition_private.activation_mode_events WHERE user_id = $1 ORDER BY mode_version', [u]);
      assert.deepEqual(h, [{ from_mode: 'LEGACY', to_mode: 'ACTIVE', actor: 'OPERATOR' }, { from_mode: 'ACTIVE', to_mode: 'HELD', actor: 'AUTOMATIC_HOLD' }]);
      await refused('UPDATE cognition_private.activation_modes SET mode = $2 WHERE user_id = $1', [u, 'ACTIVE'], /ONLY_BY_ITS_COMMANDS/u);
    });

    await report.isolated('B6 decision records', async () => {
      const u = await person();
      const rec = { responsibility: 'INTERPRETATION', mode: 'SHADOW', decisionKind: 'ATTRIBUTE_UNIT', outcome: 'SHADOW_ONLY', reasonCode: 'SAME_SUBJECT',
        subjectIds: [randomUUID()], consentEpoch: 3, promptVersion: 'interp-v1', model: 'gpt-6-luna', reasoningEffort: 'low', costMicroUsd: 120, durationMs: 900 };
      const [{ id }] = await server('SELECT public.server_record_cognitive_decision_v1($1, $2) AS id', [u, JSON.stringify(rec)]);
      assert.ok(id);
      await refused('SELECT public.server_record_cognitive_decision_v1($1, $2)', [u, JSON.stringify({ ...rec, rationale: 'free text' })], /FIELD_NOT_ALLOWED/u);
      await refused('SELECT public.server_record_cognitive_decision_v1($1, $2)', [u, JSON.stringify({ ...rec, reasonCode: 'the person said that ...' })], /reason_check/u);
      await q(`INSERT INTO cognition_private.decision_records (user_id, responsibility, mode, decision_kind, outcome, recorded_at)
        VALUES ($1, 'INTERPRETATION', 'SHADOW', 'OLD_DECISION', 'NO_CHANGE', clock_timestamp() - interval '91 days')`, [u]);
      const [{ n }] = await server('SELECT public.server_prune_cognitive_decisions_v1(1000) AS n');
      assert.ok(Number(n) >= 1, 'the 91-day-old record is pruned');
      const left = await rows('SELECT decision_kind FROM cognition_private.decision_records WHERE user_id = $1', [u]);
      assert.deepEqual(left, [{ decision_kind: 'ATTRIBUTE_UNIT' }], 'only what is older than 90 days leaves');
      const read = await server('SELECT id FROM public.server_read_cognitive_decisions_v1($1, $2, $3, NULL, 10)', [u, 'diagnostic.operator', 'INCIDENT_REVIEW']);
      assert.deepEqual(read.map((r) => r.id), [id]);
      assert.deepEqual(await rows('SELECT reader, purpose_code, rows_read FROM cognition_private.decision_record_reads WHERE user_id = $1', [u]),
        [{ reader: 'diagnostic.operator', purpose_code: 'INCIDENT_REVIEW', rows_read: 1 }], 'the read is logged');
    });
  } finally {
    await q('ROLLBACK');
  }
}

// The races commit: two sessions, as a worker and the person's command. Their persons are erased at the end (E1).
async function races(report) {
  const installedHere = Number((await one('SELECT count(*) n FROM cognition_private.consent_texts')).n) === 0;
  assert.ok(installedHere, 'the races run on a database whose catalogue is empty');
  await report.section('R1 RACE: the command commits first; the late result is discarded (A1-P8)', async () => {
    const u = await person(); committedUsers.push(u);
    const { epoch } = await begin(u); // the job starts (GATE_NOT_INSTALLED: permitted)
    await b.query('SELECT * FROM public.server_suppress_cognitive_subjects_v1($1, $2, $3, $4)', [u, randomUUID(), 'SESSION', [randomUUID()]]);
    assert.equal(await fence(u, epoch, []), 'DISCARD_CONSENT_CHANGED', 'the late result records nothing');
  });
  await report.section('R2 RACE: the writer commits first; the command waits, then bars a retry (A1-P8)', async () => {
    const u = await person(); committedUsers.push(u);
    const session = randomUUID();
    const { epoch } = await begin(u);
    await q('BEGIN');
    assert.equal(await fence(u, epoch, [{ kind: 'SESSION', id: session }]), 'PROCEED');
    const pid = (await b.query('SELECT pg_backend_pid() p')).rows[0].p;
    const command = b.query('SELECT * FROM public.server_suppress_cognitive_subjects_v1($1, $2, $3, $4)', [u, randomUUID(), 'SESSION', [session]]);
    let waiting = false;
    for (let i = 0; i < 50 && !waiting; i += 1) {
      await new Promise((r) => setTimeout(r, 100));
      waiting = (await one('SELECT wait_event_type = \'Lock\' w FROM pg_stat_activity WHERE pid = $1', [pid]))?.w === true;
    }
    assert.ok(waiting, 'the deletion waits for the writer\'s committing transaction');
    await q('COMMIT');
    assert.equal((await command).rows[0].outcome, 'SUPPRESSED');
    assert.equal(await fence(u, epoch, [{ kind: 'SESSION', id: session }]), 'DISCARD_CONSENT_CHANGED', 'a retry of the same job is discarded');
    const now = (await begin(u)).epoch;
    assert.equal(await fence(u, now, [{ kind: 'SESSION', id: session }]), 'DISCARD_SUPPRESSED', 'new work on the barred conversation is discarded');
  });
  await report.section('N1 NEGATIVE CONTROL: a fence ignoring the epoch lets the late result of R1 through', async () => {
    await q('BEGIN');
    try {
      const u = await person();
      const { epoch } = await begin(u);
      await suppress(u, 'SESSION', [randomUUID()]);
      const body = (await one("SELECT pg_get_functiondef('cognition_private.write_fence_v1(uuid,bigint,jsonb)'::regprocedure) d")).d;
      const check = "  IF p_epoch IS NULL OR v_head.epoch <> p_epoch THEN RETURN 'DISCARD_CONSENT_CHANGED'; END IF;\n";
      assert.equal(body.split(check).length - 1, 1, 'the epoch check is present');
      await q(body.replace(check, ''));
      assert.equal(await fence(u, epoch, []), 'PROCEED', 'without the epoch check the late result would be recorded');
    } finally { await q('ROLLBACK'); }
  });
  await report.section('E1 the account erasure removes every cognition row', async () => {
    for (const u of committedUsers) {
      await q('BEGIN');
      try {
        await q("SELECT set_config('qandeel.account_erasure', txid_current()::text, true)");
        await q('INSERT INTO account_erasure_private.erasure_authorizations (transaction_id, deletion_id) VALUES (txid_current(), $1)', [randomUUID()]);
        await q('DELETE FROM public.users WHERE id = $1', [u]);
        await q('DELETE FROM auth.users WHERE id = $1', [u]);
        await q('DELETE FROM account_erasure_private.erasure_authorizations WHERE transaction_id = txid_current()');
        await q('COMMIT');
      } catch (e) { await q('ROLLBACK'); throw e; }
      for (const t of TABLES.filter((x) => x !== 'consent_texts')) {
        assert.equal(Number((await one(`SELECT count(*) n FROM cognition_private.${t} WHERE user_id = $1`, [u])).n), 0, `${t} erased`);
      }
    }
  });
}

runVerifier('0235', async (setStage) => {
  await a.connect(); await b.connect();
  await q("SET lock_timeout = '10s'"); await q("SET statement_timeout = '120s'");
  await b.query('SET ROLE service_role'); await b.query("SET lock_timeout = '10s'");
  const report = createScenarioReport('0235', { query: q, restore: async () => undefined });
  setStage('catalogue'); await catalogue(report);
  setStage('behaviour'); await behaviour(report);
  setStage('races'); await races(report);
  report.print();
  report.assertAllPassed();
  const [{ residue }] = await rows(`SELECT (SELECT count(*) FROM cognition_private.consent_heads) + (SELECT count(*) FROM cognition_private.consent_texts)
    + (SELECT count(*) FROM cognition_private.suppression_marks) + (SELECT count(*) FROM cognition_private.decision_records) AS residue`);
  assert.equal(Number(residue), 0, 'the run leaves nothing behind');
}, async () => { await a.end().catch(() => undefined); await b.end().catch(() => undefined); });
