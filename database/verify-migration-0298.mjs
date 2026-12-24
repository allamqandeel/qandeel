// Real-PostgreSQL verifier for migration 0298 (ISR-01 ARC 2 / Stage 5, Steps 2 and 3): what a reading changes at once. Synthetic data only.
//   C0  catalogue: default-deny, cascading, service role only; the functions of the previous path are not changed
//   U1  a correction: the old fact is replaced at once, under the same kind, owner and weight; every other fact stands
//   U2  one correction of two facts writes one; an ending ends; each message once
//   U3  read before the message has its record (a call half): it waits, and is applied when the record is made
//   U4  protections: another person's fact, a doubtful hearing, a person not on the unified path, an unowned message: nothing
//   U5  a forgetting between the reading and its change refuses it; so does a withdrawal of consent
//   N1  NEGATIVE CONTROL: without the record's trigger U3 fails
//   Z1  the account erasure leaves nothing
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createScenarioReport } from './verifier-scenarios.mjs';
import { runVerifier } from './public-runtime-verifier-support.mjs';
import { a, activate, capture, control, count, erase, exchange, fact, finalize, newSession, one, open, person, q, replica, rows, section, server, statusOf, turn, unifiedPerson, withdraw } from './unified-verifier-support.mjs';

const begin = (u, t) => server('SELECT public.server_read_begin_v1($1, $2::uuid[])', [u, [t]]);
const change = async (u, t, corrected = [], ended = []) => (await server('SELECT public.server_apply_read_updates_v1($1, $2, $3::jsonb) AS r',
  [u, t, JSON.stringify({ corrected: corrected.map((c) => ({ temporal: 'CURRENT', terms: ['كويت'], alsoIds: [], ...c })), ended })]))[0].r;
const record = async (u, s, t) => q(`INSERT INTO public.post_response_intelligence_executions (id, event_id, user_id, session_id, source_turn_id, event_version, processing_path,
    safety_disposition, state, current_stage, attempt_count) VALUES (gen_random_uuid(), gen_random_uuid(), $1, $2, $3, '2.0', 'FAST', 'ALLOW', 'RUNNING', 'VERIFIER_UNIFIED', 1)`, [u, s, t]);
/** A person with learned facts, and a new message being read. */
async function known(n, make = unifiedPerson) {
  const u = await make();
  const [s0, s] = [await newSession(u), await newSession(u)];
  const facts = Array.from({ length: n }, fact);
  await capture(u, s0, await exchange(u, s0), facts);
  const t = await exchange(u, s);
  await begin(u, t);
  return { u, s, t, facts };
}
const memory = (id) => one(`SELECT m.status, m.type, m.content, m.importance, p.ended_at IS NOT NULL AS ended, public.memory_subject_v1(m.user_id, m.id) AS owner
    FROM public.memories m LEFT JOIN public.memory_retrieval_profiles p ON p.memory_id = m.id WHERE m.id = $1`, [id]);

async function waits() {
  const { u, s, t, facts } = await known(1);
  const newId = randomUUID();
  assert.equal(await change(u, t, [{ memoryId: facts[0].id, newId, statement: 'الحقيقة الصحيحة.' }]), 'WAITING');
  assert.equal(await statusOf(facts[0].id), 'ACTIVE');
  await record(u, s, t);
  assert.equal(await statusOf(facts[0].id), 'SUPERSEDED');
  assert.equal(await statusOf(newId), 'ACTIVE');
  assert.equal(await count('SELECT count(*) FROM cognition_private.read_updates WHERE turn_id = $1 AND pending IS NULL AND applied >= 1', [t]), 1, 'its words are not kept here');
}

async function scenarios(report) {
  await section(report, 'C0 catalogue', async () => {
    assert.deepEqual(await one("SELECT relrowsecurity AS rls, pg_get_userbyid(relowner) AS o FROM pg_class WHERE oid = 'cognition_private.read_updates'::regclass"), { rls: true, o: 'postgres' });
    assert.equal(await count("SELECT count(*) FROM account_erasure_private.coverage_registry WHERE relation = 'cognition_private.read_updates'"), 1);
    assert.equal(await count(`SELECT count(*) FROM pg_roles r CROSS JOIN pg_proc p WHERE r.rolname IN ('anon', 'authenticated', 'service_role')
      AND p.pronamespace = 'cognition_private'::regnamespace AND has_function_privilege(r.rolname, p.oid, 'EXECUTE')`), 0);
    assert.equal(await count(`SELECT count(*) FROM pg_proc p WHERE p.proname IN ('server_apply_read_updates_v1', 'server_turn_supply_v1') AND has_function_privilege('service_role', p.oid, 'EXECUTE')
      AND NOT has_function_privilege('authenticated', p.oid, 'EXECUTE') AND NOT has_function_privilege('anon', p.oid, 'EXECUTE')`), 2);
    assert.equal(await count(`SELECT count(*) FROM pg_proc p WHERE p.proname IN ('complete_post_response_personal_capture_write_v8', 'complete_post_response_personal_capture_core_v8')
      AND p.prosrc LIKE '%UNDERSTANDING_CAPTURE_PROVIDER%'`), 2, 'the previous path keeps its own writers');
  });
  await section(report, 'U1 a correction takes effect at once', async () => {
    const { u, s, t, facts } = await known(3);
    await record(u, s, t);
    const before = await memory(facts[1].id);
    const newId = randomUUID();
    assert.equal(await change(u, t, [{ memoryId: facts[1].id, newId, statement: 'الحقيقة الصحيحة.' }]), 'APPLIED');
    assert.equal(await statusOf(facts[1].id), 'SUPERSEDED');
    const after = await memory(newId);
    assert.deepEqual({ ...after }, { ...before, content: 'الحقيقة الصحيحة.' }, 'kind, owner and weight are the fact\'s own');
    for (const f of [facts[0], facts[2]]) assert.equal(await statusOf(f.id), 'ACTIVE');
    assert.equal(await change(u, t, [], [facts[0].id]), 'NO_OP', 'each message once');
    assert.equal((await memory(facts[0].id)).ended, false);
    assert.equal(await count("SELECT count(*) FROM public.post_response_intelligence_effects f JOIN public.post_response_intelligence_executions e ON e.id = f.execution_id WHERE e.source_turn_id = $1", [t]), 0, 'no effect of the previous path is touched');
  });
  await section(report, 'U2 two facts, one correction; an ending', async () => {
    const { u, s, t, facts } = await known(3);
    await record(u, s, t);
    const newId = randomUUID();
    assert.equal(await change(u, t, [{ memoryId: facts[0].id, newId, statement: 'الحقيقة الصحيحة.', alsoIds: [facts[1].id] }], [facts[2].id]), 'APPLIED');
    assert.deepEqual([(await memory(facts[0].id)).status, (await memory(facts[1].id)).status, (await memory(newId)).status], ['SUPERSEDED', 'SUPERSEDED', 'ACTIVE']);
    assert.deepEqual([(await memory(facts[2].id)).status, (await memory(facts[2].id)).ended], ['ACTIVE', true], 'an ending is history, not a mistake');
  });
  await section(report, 'U3 it waits for the message\'s record', waits);
  await section(report, 'U4 protections', async () => {
    const mine = await known(1);
    const other = await known(1);
    await record(mine.u, mine.s, mine.t);
    await assert.rejects(change(other.u, mine.t, [], [other.facts[0].id]));
    assert.equal(await change(mine.u, mine.t, [{ memoryId: other.facts[0].id, newId: randomUUID(), statement: 'كلام.' }], [other.facts[0].id]), 'APPLIED');
    assert.deepEqual([(await memory(other.facts[0].id)).status, (await memory(other.facts[0].id)).ended], ['ACTIVE', false]);
    const old = await known(1, async () => { const u = await person(); await activate(u); return u; });
    await record(old.u, old.s, old.t);
    assert.equal(await change(old.u, old.t, [], [old.facts[0].id]), 'NO_OP');
    const heard = await known(1);
    await record(heard.u, heard.s, heard.t);
    await replica(() => q(`INSERT INTO public.conversation_turn_voice_sources (turn_id, user_id, session_id, source_role, source_modality, transcript_origin, asr_confidence_band, recording_id, anchor_start_ms, anchor_end_ms)
      VALUES ($1, $2, $3, 'USER', 'VOICE_NOTE', 'MACHINE_ASR', 'MEDIUM', $4, 0, 1000)`, [heard.t, heard.u, heard.s, randomUUID()]));
    // 0302: which words were heard uncertainly is told to Luna; the band refuses nothing.
    assert.equal(await change(heard.u, heard.t, [], [heard.facts[0].id]), 'APPLIED');
    assert.equal((await memory(heard.facts[0].id)).ended, true);
  });
  await section(report, 'U5 refused after a forgetting or a withdrawal', async () => {
    const x = await known(2);
    await record(x.u, x.s, x.t);
    const direct = await turn(x.u, x.s, { content: 'انسى التانية', status: 'GENERATING' });
    await finalize(x.u, x.s, direct, { outcome: 'FORGOTTEN', target: x.facts[1].id });
    assert.equal(await change(x.u, x.t, [], [x.facts[0].id]), 'DISCARDED');
    await begin(x.u, x.t);
    assert.equal(await change(x.u, x.t, [], [x.facts[0].id]), 'APPLIED', 'read again, it applies');
    const y = await known(1);
    await record(y.u, y.s, y.t);
    await withdraw(y.u);
    assert.equal(await change(y.u, y.t, [], [y.facts[0].id]), 'DISCARDED');
  });
  await section(report, 'N1 NEGATIVE CONTROL: without the trigger the change never lands', async () => {
    await q('ALTER TABLE public.post_response_intelligence_executions DISABLE TRIGGER apply_waiting_read_updates');
    try { await assert.rejects(waits(), /ACTIVE/u); } finally { await q('ALTER TABLE public.post_response_intelligence_executions ENABLE TRIGGER apply_waiting_read_updates'); }
  });
}

runVerifier('0298', async (setStage) => {
  await a.connect();
  await q("SET lock_timeout = '20s'");
  await q("SET statement_timeout = '120s'");
  const report = createScenarioReport('0298', { query: q, restore: async () => { await q('ROLLBACK').catch(() => undefined); await q('RESET ROLE').catch(() => undefined); } });
  setStage('scenarios'); await scenarios(report);
  setStage('account'); await section(report, 'Z1 the account erasure leaves nothing', async () => { await erase(); });
  assert.equal((await rows('SELECT 1')).length, 1);
  report.print();
  report.assertAllPassed();
}, async () => {
  try { await q('ROLLBACK').catch(() => undefined); await q('RESET ROLE').catch(() => undefined); await erase(); } finally { await a.end().catch(() => undefined); }
});
