// Real-PostgreSQL verifier for migration 0260 (INTEL-SEMANTIC-REVIEW-01, ARC 1 G2 Closure, package d2: the Final PO
// Decisions §3 - a provider refusal for missing consent is classified separately from technical failures and never leads to
// an automatic HELD). Synthetic persons only: no provider is called and no conversation content exists in this file.
//
//   C0  catalogue: the hold rule skips the reserved reason PROVIDER_NOT_COVERED exactly once; it stays an internal no
//       application role executes; the recorder stays service_role's only; the trigger is 0259's
//   R1  ACTIVE: N refusals in a row (PROVIDER_NOT_COVERED, through the API's recorder) hold nothing - the mode stays ACTIVE,
//       no event, no hold record - and every refused item is still offered as owed work (never dropped)
//   R2  then N technical failures in a row still hold, at the Nth; the hold record names exactly the technical failures
//   R3  interleaved: refusals between technical failures neither count nor reset the count; the third technical one holds
//   R4  SHADOW and RETRIEVAL (0259, DEC-16) alike: N refusals hold nothing; N RETRIEVAL_UNAVAILABLE failures hold
//   R5  whoever records it: a refusal written through the generic recorder (the trigger's path) holds nothing either
//   N1  NEGATIVE CONTROL: without 0260's clause (rolled back), the same N refusals put the responsibility in HELD
//   K1  section 3, the not-covered reply's Memory filter: of the person's Memories, the usable ones that are NOT
//       analysis-produced (0237's rule) - the explicit "remember" Memory, a plain one and an explicit chain's later version
//       kept; a captured, a SYSTEM_DERIVED and a MACHINE_ASR Memory not (and not erased); the read filter unchanged
//   K2  explicit Memories stay governed as today: a suppressed explicit Memory is barred by both filters alike
//   K3  catalogue: SECURITY DEFINER, service_role only, composing the read filter and 0237's rule
//   N2  NEGATIVE CONTROL: without the analysis condition (rolled back), the analysed Memories would be supplied
//   E1  the account erasure removes every row of the persons; nothing remains
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import process from 'node:process';
import pg from 'pg';
import { createScenarioReport } from './verifier-scenarios.mjs';
import { runVerifier } from './public-runtime-verifier-support.mjs';

const a = new pg.Client({ connectionString: process.env.DATABASE_URL });
const q = (sql, v = []) => a.query(sql, v);
const rows = async (sql, v = []) => (await a.query(sql, v)).rows;
const one = async (sql, v = []) => (await rows(sql, v))[0];
const count = async (sql, v = []) => Number((await one(`SELECT (${sql}) AS n`, v)).n);
const committedUsers = [];
const HOLD_FN = 'cognition_private.hold_on_repeated_failure_v1(uuid,text,boolean)';
const RECORDER = 'public.server_record_cognitive_failure_v1(uuid,jsonb)';
const CLAUSE = "       -- ISR-01 (0260, G2 Closure §3): a provider refusal for missing consent is not a failure of the writer\n       AND d.reason_code IS DISTINCT FROM 'PROVIDER_NOT_COVERED'\n";
/** The policy's default (0241): three failures within one hour. */
const N = 3;

async function server(sql, v = []) {
  await q('SET ROLE service_role');
  try { return (await q(sql, v)).rows; } finally { await q('RESET ROLE').catch(() => undefined); }
}
async function replica(work) {
  await q('BEGIN');
  await q("SET LOCAL session_replication_role = 'replica'");
  try { await work(); await q('COMMIT'); } catch (e) { await q('ROLLBACK'); throw e; }
}
async function person() {
  const id = randomUUID();
  await q('INSERT INTO auth.users(id) VALUES ($1)', [id]);
  committedUsers.push(id);
  return id;
}
const setMode = (u, responsibility, mode) =>
  q('SELECT * FROM cognition_private.operator_set_activation_mode_v1($1, $2, $3, $4)', [u, responsibility, mode, 'VERIFY_0260']);
const modeOf = async (u, responsibility) => (await server('SELECT mode FROM public.server_activation_mode_v1($1, $2)', [u, responsibility]))[0].mode;
const events = (u, responsibility) => rows(`SELECT from_mode AS f, to_mode AS t, actor FROM cognition_private.activation_mode_events
                                             WHERE user_id = $1 AND responsibility = $2 ORDER BY mode_version`, [u, responsibility]);
const holdRecords = (u, responsibility) => rows(`SELECT subject_ids FROM cognition_private.decision_records
                                                  WHERE user_id = $1 AND responsibility = $2 AND decision_kind = 'AUTOMATIC_HOLD'`, [u, responsibility]);
/** The API's recorder (0241 / 0259), as cognition-gate.service.ts recordFailure calls it. */
async function record(u, responsibility, mode, reasonCode, decisionKind = 'EVIDENCE_ITEM') {
  const [r] = await server('SELECT decision_id, mode, held FROM public.server_record_cognitive_failure_v1($1, $2::jsonb)',
    [u, JSON.stringify({ responsibility, mode, decisionKind, reasonCode, subjectIds: [randomUUID()] })]);
  return r;
}
const refuse = (u, responsibility = 'INTERPRETATION', mode = 'ACTIVE') => record(u, responsibility, mode, 'PROVIDER_NOT_COVERED');
const failTechnically = (u, responsibility = 'INTERPRETATION', mode = 'ACTIVE', reason = 'PROVIDER_TIMEOUT') => record(u, responsibility, mode, reason);
const owedIds = async (u, responsibility) =>
  (await server('SELECT decision_id FROM public.server_owed_cognitive_work_v1($1, $2, 100)', [u, responsibility])).map((r) => r.decision_id);

async function catalogue(report) {
  await report.section('C0 catalogue: the hold rule skips PROVIDER_NOT_COVERED once; internal stays internal; recorder service_role-only; 0259 trigger', async () => {
    const src = (await one('SELECT p.prosrc s FROM pg_proc p WHERE p.oid = $1::regprocedure', [HOLD_FN])).s;
    assert.equal(src.split(CLAUSE).length - 1, 1, 'the clause is in the count exactly once');
    assert.ok(src.indexOf(CLAUSE) < src.indexOf('LIMIT v_policy.failure_threshold'), 'inside the counted failures');
    const hold = await one(`SELECT has_function_privilege('service_role', $1::regprocedure, 'EXECUTE') s, has_function_privilege('authenticated', $1::regprocedure, 'EXECUTE') au,
      has_function_privilege('anon', $1::regprocedure, 'EXECUTE') an`, [HOLD_FN]);
    assert.deepEqual(hold, { s: false, au: false, an: false }, 'the hold rule is no application role\'s');
    const rec = await one(`SELECT p.prosecdef d, has_function_privilege('service_role', p.oid, 'EXECUTE') s, has_function_privilege('authenticated', p.oid, 'EXECUTE') au,
      has_function_privilege('anon', p.oid, 'EXECUTE') an FROM pg_proc p WHERE p.oid = $1::regprocedure`, [RECORDER]);
    assert.deepEqual(rec, { d: true, s: true, au: false, an: false });
    assert.equal(await count(`SELECT count(*) FROM pg_trigger t WHERE NOT t.tgisinternal AND t.tgenabled = 'O'
      AND t.tgrelid = 'cognition_private.decision_records'::regclass AND t.tgfoid = 'cognition_private.decision_hold_on_failure_v1()'::regprocedure
      AND pg_get_triggerdef(t.oid) LIKE '%''RETRIEVAL''%'`), 1, 'the automatic-hold trigger is 0259\'s, unchanged');
    assert.equal(await count("SELECT count(*) FROM cognition_private.activation_hold_policy WHERE failure_threshold <> 3 OR window_seconds <> 3600"), 0,
      'the policy is at its default (three within an hour)');
  });
}

async function refusals(report) {
  let held = null; // R2 walks on from R1's person (a lifecycle: it fails fast with R1)
  await report.section(`R1 ACTIVE: ${N} refusals in a row hold nothing (no event, no record); every refused item is still owed`, async () => {
    const u = await person();
    await setMode(u, 'INTERPRETATION', 'ACTIVE');
    const ids = [];
    held = u;
    for (let i = 0; i < N; i += 1) {
      const r = await refuse(u);
      assert.deepEqual([r.held, r.mode], [false, 'ACTIVE'], `refusal ${i + 1} holds nothing`);
      ids.push(r.decision_id);
    }
    assert.equal(await modeOf(u, 'INTERPRETATION'), 'ACTIVE');
    assert.deepEqual(await events(u, 'INTERPRETATION'), [{ f: 'LEGACY', t: 'ACTIVE', actor: 'OPERATOR' }], 'no automatic mode change');
    assert.deepEqual(await holdRecords(u, 'INTERPRETATION'), [], 'no hold record');
    assert.deepEqual((await owedIds(u, 'INTERPRETATION')).sort(), [...ids].sort(), 'the refused work stays owed (never dropped)');
    assert.equal(await count(`SELECT count(*) FROM cognition_private.decision_records WHERE user_id = $1 AND outcome = 'FAILED_OWED'
      AND reason_code = 'PROVIDER_NOT_COVERED'`, [u]), N, 'each refusal is recorded under its own reason');
  });

  await report.section(`R2 then ${N} technical failures in a row still hold, on the last; the hold record names only them`, async () => {
    assert.ok(held, 'R1 ran');
    const u = held;
    const technical = [];
    for (let i = 0; i < N; i += 1) {
      const r = await failTechnically(u);
      technical.push(r.decision_id);
      assert.deepEqual([r.held, r.mode], i < N - 1 ? [false, 'ACTIVE'] : [true, 'HELD'], `technical failure ${i + 1}`);
    }
    assert.deepEqual(await events(u, 'INTERPRETATION'), [{ f: 'LEGACY', t: 'ACTIVE', actor: 'OPERATOR' }, { f: 'ACTIVE', t: 'HELD', actor: 'AUTOMATIC_HOLD' }]);
    assert.deepEqual((await holdRecords(u, 'INTERPRETATION')).map((r) => r.subject_ids), [technical], 'the hold names the technical failures, no refusal');
  });

  await report.section('R3 interleaved: refusals neither count nor reset the count; the third technical failure holds', async () => {
    const u = await person();
    await setMode(u, 'INTERPRETATION', 'ACTIVE');
    const seq = ['REFUSE', 'FAIL', 'REFUSE', 'FAIL', 'REFUSE', 'REFUSE'];
    for (const step of seq) {
      const r = step === 'REFUSE' ? await refuse(u) : await failTechnically(u, 'INTERPRETATION', 'ACTIVE', 'PROVIDER_ERROR');
      assert.deepEqual([r.held, r.mode], [false, 'ACTIVE'], `${step}: two technical failures and any refusals hold nothing`);
    }
    const r = await failTechnically(u, 'INTERPRETATION', 'ACTIVE', 'PROVIDER_ERROR');
    assert.deepEqual([r.held, r.mode], [true, 'HELD'], 'the third technical failure holds');
  });

  await report.section(`R4 SHADOW and RETRIEVAL (DEC-16) alike: ${N} refusals hold nothing; ${N} RETRIEVAL_UNAVAILABLE failures hold`, async () => {
    const u = await person();
    await setMode(u, 'RECONCILIATION', 'SHADOW');
    await setMode(u, 'RETRIEVAL', 'ACTIVE');
    for (let i = 0; i < N; i += 1) {
      assert.equal((await refuse(u, 'RECONCILIATION', 'SHADOW')).held, false);
      assert.equal((await record(u, 'RETRIEVAL', 'ACTIVE', 'PROVIDER_NOT_COVERED', 'REPLY_READING_RETRIEVAL')).held, false);
    }
    assert.deepEqual([await modeOf(u, 'RECONCILIATION'), await modeOf(u, 'RETRIEVAL')], ['SHADOW', 'ACTIVE']);
    for (let i = 0; i < N; i += 1) {
      await failTechnically(u, 'RECONCILIATION', 'SHADOW');
      await record(u, 'RETRIEVAL', 'ACTIVE', 'RETRIEVAL_UNAVAILABLE', 'REPLY_READING_RETRIEVAL');
    }
    assert.deepEqual([await modeOf(u, 'RECONCILIATION'), await modeOf(u, 'RETRIEVAL')], ['HELD', 'HELD'], 'technical failures still hold both');
  });

  await report.section('R5 the trigger\'s path: refusals written by the generic recorder hold nothing; technical ones hold', async () => {
    const u = await person();
    await setMode(u, 'CONSOLIDATION', 'ACTIVE');
    const generic = (reasonCode) => server('SELECT public.server_record_cognitive_decision_v1($1, $2::jsonb) AS id', [u, JSON.stringify({
      responsibility: 'CONSOLIDATION', mode: 'ACTIVE', decisionKind: 'EVIDENCE_ITEM', outcome: 'FAILED_OWED', reasonCode, subjectIds: [randomUUID()] })]);
    for (let i = 0; i < N + 2; i += 1) await generic('PROVIDER_NOT_COVERED');
    assert.equal(await modeOf(u, 'CONSOLIDATION'), 'ACTIVE', `${N + 2} refusals through the trigger hold nothing`);
    for (let i = 0; i < N; i += 1) await generic('PROVIDER_TIMEOUT');
    assert.equal(await modeOf(u, 'CONSOLIDATION'), 'HELD', 'the trigger still holds on technical failures');
  });
}

async function controls(report) {
  await report.section('N1 NEGATIVE CONTROL: without 0260\'s clause the same refusals put the responsibility in HELD', async () => {
    await q('BEGIN');
    try {
      const def = (await one('SELECT pg_get_functiondef($1::regprocedure) d', [HOLD_FN])).d;
      const next = def.split(CLAUSE).join('');
      assert.notEqual(next, def, 'the disablement must change the rule');
      await q(next);
      const u = randomUUID();
      await q('INSERT INTO auth.users(id) VALUES ($1)', [u]);
      await setMode(u, 'INTERPRETATION', 'ACTIVE');
      let last;
      for (let i = 0; i < N; i += 1) last = await refuse(u);
      assert.deepEqual([last.held, last.mode], [true, 'HELD'], 'without the clause, refusals would hold the writer (the gap 0260 closes)');
    } finally {
      await q('ROLLBACK');
    }
    assert.equal((await one('SELECT p.prosrc s FROM pg_proc p WHERE p.oid = $1::regprocedure', [HOLD_FN])).s.split(CLAUSE).length - 1, 1, 'restored');
  });
}

// ------------------------------------------------------------------ the not-covered reply's Memory filter (section 3)
const FILTER = 'public.server_cognition_read_filter_not_analysis_v1(uuid,uuid[])';
const READ_FILTER = (u, ids) => server("SELECT subject_id FROM public.server_cognition_read_filter_v1($1, 'MEMORY', $2::uuid[])", [u, ids]);
const notAnalysed = (u, ids) => server('SELECT subject_id FROM public.server_cognition_read_filter_not_analysis_v1($1, $2::uuid[])', [u, ids]);
const idsOf = (list) => list.map((r) => r.subject_id).sort();
async function memoryRow(u, source = 'USER_STATED', supersedes = null) {
  const id = randomUUID();
  await replica(() => q(`INSERT INTO public.memories (id, user_id, scope, type, content, source, confidence, importance, status, supersedes_memory_id)
           VALUES ($1, $2, 'USER', 'PERSONAL_FACT', 'synthetic fixture memory', $3, 0.9, 0.5, $4, $5)`,
    [id, u, source, source === 'SYSTEM_DERIVED' ? 'PENDING_CONFIRMATION' : 'ACTIVE', supersedes])); // 0004: a SYSTEM_DERIVED Memory is never ACTIVE
  return id;
}
/** The person's explicit "remember" command produced it (0237: never analysis). FKs are not this file's subject (replica). */
const remembered = (u, m) => replica(() => q(`INSERT INTO public.memory_control_commands (id, user_id, session_id, source_turn_id, kind, outcome, result_memory_id)
           VALUES (gen_random_uuid(), $1, gen_random_uuid(), gen_random_uuid(), 'REMEMBER', 'REMEMBERED', $2)`, [u, m]));
/** A model capture formed it (0237: an execution's attribution is analysis). */
const captured = (u, m) => replica(async () => {
  const exec = randomUUID();
  await q(`INSERT INTO public.post_response_intelligence_executions (id, event_id, user_id, session_id, source_turn_id, event_version, state, current_stage)
           VALUES ($1, gen_random_uuid(), $2, gen_random_uuid(), gen_random_uuid(), '1.0', 'RUNNING', 'RECEIVED')`, [exec, u]);
  await q(`INSERT INTO public.memory_subject_attributions (memory_id, user_id, subject, basis, execution_id)
           VALUES ($1, $2, 'SELF', 'MODEL_ASSISTED_CAPTURE', $3)`, [m, u, exec]);
});
async function replyKnowledgeWorld() {
  const u = await person();
  const explicit = await memoryRow(u); await remembered(u, explicit);
  const capturedMemory = await memoryRow(u); await captured(u, capturedMemory);
  const derived = await memoryRow(u, 'SYSTEM_DERIVED');
  const asr = await memoryRow(u, 'MACHINE_ASR');
  const plain = await memoryRow(u); // neither an explicit command nor analysis (0237 keeps it on consent erasure)
  const restated = await memoryRow(u, 'MACHINE_ASR', explicit); // an analysis version of an explicit chain: the chain is explicit
  return { u, explicit, capturedMemory, derived, asr, plain, restated, all: [explicit, capturedMemory, derived, asr, plain, restated] };
}

async function replyKnowledge(report) {
  await report.section('K1 the not-covered reply\'s Memory filter: usable AND not analysis-produced - explicit, plain and explicit-chain Memories kept; captured, SYSTEM_DERIVED, MACHINE_ASR not', async () => {
    const w = await replyKnowledgeWorld();
    assert.deepEqual(idsOf(await READ_FILTER(w.u, w.all)), [...w.all].sort(), 'the read filter (unchanged) supplies all six to a covered reply');
    assert.deepEqual(idsOf(await notAnalysed(w.u, w.all)), [w.explicit, w.plain, w.restated].sort(), 'the not-covered reply: no analysis-produced Memory');
    for (const m of [w.capturedMemory, w.derived, w.asr]) {
      assert.equal(await count('SELECT count(*) FROM public.memories WHERE id = $1', [m]), 1, 'the analysed Memory is not erased - only not supplied');
    }
  });

  await report.section('K2 explicit Memories stay governed as today: a deleted (suppressed) explicit Memory is barred by both filters alike', async () => {
    const w = await replyKnowledgeWorld();
    const [mark] = await server('SELECT * FROM public.server_suppress_cognitive_subjects_v1($1, gen_random_uuid(), $2, $3::uuid[])', [w.u, 'MEMORY', [w.explicit]]);
    assert.equal(mark.marked, 1);
    assert.deepEqual(idsOf(await READ_FILTER(w.u, [w.explicit, w.plain])), [w.plain], 'the read filter bars it');
    assert.deepEqual(idsOf(await notAnalysed(w.u, [w.explicit, w.plain])), [w.plain], 'and the not-covered filter exactly as the read filter');
  });

  await report.section('K3 catalogue: the filter is a service_role-only SECURITY DEFINER read composing the read filter and 0237\'s rule', async () => {
    const fn = await one(`SELECT p.prosecdef d, p.provolatile v, has_function_privilege('service_role', p.oid, 'EXECUTE') s,
      has_function_privilege('authenticated', p.oid, 'EXECUTE') au, has_function_privilege('anon', p.oid, 'EXECUTE') an FROM pg_proc p WHERE p.oid = $1::regprocedure`, [FILTER]);
    assert.deepEqual(fn, { d: true, v: 's', s: true, au: false, an: false });
    const src = (await one('SELECT p.prosrc s FROM pg_proc p WHERE p.oid = $1::regprocedure', [FILTER])).s;
    assert.ok(src.includes("public.server_cognition_read_filter_v1(p_user_id, 'MEMORY', p_memory_ids)") && src.includes('cognition_private.analysis_memory_chain_v1('));
  });

  await report.section('N2 NEGATIVE CONTROL: without the analysis condition (rolled back) the analysed Memories reach the not-covered reply', async () => {
    const w = await replyKnowledgeWorld();
    await q('BEGIN');
    try {
      const def = (await one('SELECT pg_get_functiondef($1::regprocedure) d', [FILTER])).d;
      const next = def.replace(/\n\s*WHERE NOT cognition_private\.analysis_memory_chain_v1\([^\n]*/u, '\n');
      assert.notEqual(next, def, 'the disablement must change the filter');
      await q(next);
      assert.deepEqual(idsOf(await notAnalysed(w.u, w.all)), [...w.all].sort(), 'without the condition every analysed Memory would be supplied');
    } finally {
      await q('ROLLBACK');
    }
    assert.deepEqual(idsOf(await notAnalysed(w.u, w.all)), [w.explicit, w.plain, w.restated].sort(), 'restored');
  });
}

async function eraseAccounts(label) {
  for (const u of committedUsers.splice(0)) {
    const [del] = await rows(`INSERT INTO personal_data_private.account_deletions (user_id, command_id, status, requested_at, final_at)
        VALUES ($1, gen_random_uuid(), 'SCHEDULED', clock_timestamp() - interval '8 days', clock_timestamp() - interval '1 day') RETURNING id`, [u]);
    const [{ outcome }] = await server('SELECT public.server_erase_account_v1($1) AS outcome', [del.id]);
    assert.equal(outcome, 'ERASED', `${label}: the account is erased`);
    assert.equal(await count(`SELECT (SELECT count(*) FROM cognition_private.decision_records WHERE user_id = $1)
      + (SELECT count(*) FROM cognition_private.decision_record_reads WHERE user_id = $1)
      + (SELECT count(*) FROM cognition_private.activation_modes WHERE user_id = $1)
      + (SELECT count(*) FROM cognition_private.activation_mode_events WHERE user_id = $1)
      + (SELECT count(*) FROM cognition_private.consent_heads WHERE user_id = $1)`, [u]), 0, `${label}: every cognition row leaves with the account`);
    await replica(async () => {
      await q('DELETE FROM personal_data_private.account_deletions WHERE user_id = $1', [u]);
      await q('DELETE FROM auth.users WHERE id = $1', [u]);
    });
  }
}

runVerifier('0260', async (setStage) => {
  await a.connect();
  await q("SET lock_timeout = '20s'"); await q("SET statement_timeout = '120s'");
  const report = createScenarioReport('0260', {
    query: q,
    restore: async () => { await q('ROLLBACK').catch(() => undefined); await q('RESET ROLE').catch(() => undefined); },
  });
  setStage('catalogue'); await catalogue(report);
  setStage('refusals'); await refusals(report);
  setStage('controls'); await controls(report);
  setStage('reply-knowledge'); await replyKnowledge(report);
  setStage('erasure');
  await report.section('E1 the account erasure removes every row of the persons; nothing remains', async () => {
    assert.ok(committedUsers.length >= 4, 'the run left committed persons to erase');
    await eraseAccounts('E1');
  });
  report.print();
  report.assertAllPassed();
}, async () => {
  try { await q('ROLLBACK').catch(() => undefined); await eraseAccounts('cleanup'); } finally {
    await a.end().catch(() => undefined);
  }
});
