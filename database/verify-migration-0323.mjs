// Real-PostgreSQL verifier for migration 0323 (Protection & Memory Control Completion, the leaving boundary; QAN-BL-INTEL-52 o).
// Two connections stand for two servers. Synthetic data only; no provider.
//   C0  catalogue: default-deny; the account erasure covers the table
//   L1  each change (a withdrawal, a pause, a deletion, a confirmed forgetting) commits only after the time of a request another server let go is over, and
//       nothing is let go after it; asked again meanwhile, it is waited for again
//   L2  no wait: nothing was let go; only something is given; another person's request
//   V1  a sentence is not given to the voice after each change, at every door; it is before, and when it was written after the change
//   V2  a sentence whose connection opened late is asked about again; another person's attempt is not
//   V3  the reply that tells the forgetting its own message confirmed is spoken; a change after it still stops it
//   N1  NEGATIVE CONTROL: without the wait, a change commits while a request let go before it can still leave
//   N2  NEGATIVE CONTROL: the doors as they were give the sentence to the voice after a withdrawal
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import process from 'node:process';
import pg from 'pg';
import { createScenarioReport } from './verifier-scenarios.mjs';
import { runVerifier } from './public-runtime-verifier-support.mjs';
import { a, call, commandOf, control, count, erase, exchange, finalize, newSession, one, open, q, replica, rows, section, server, turn, unifiedPerson } from './unified-verifier-support.mjs';

const b = new pg.Client({ connectionString: process.env.DATABASE_URL });
const other = async (sql, v = []) => (await b.query(sql, v)).rows;
const head = async (u) => Number((await one('SELECT coalesce((SELECT epoch FROM cognition_private.consent_heads WHERE user_id = $1), 1) AS e', [u])).e);
const begin = async (u, epoch, id = randomUUID(), run = server) =>
  ({ id, ...(await run("SELECT * FROM public.begin_ai_provider_call_v4($1, $2, NULL, NULL, 'OPENAI', 'gpt-6-luna', 'OPENAI_RESPONSES_CREATE', 'CONVERSATION_REPLY', 'FAST', $3)", [id, u, epoch]))[0] });
const until = async (u) => (await one('SELECT leaves_before AS t FROM cognition_private.request_leaves WHERE user_id = $1', [u]))?.t ?? null;
const consent = async (u, action, ...more) => (await other(`SELECT outcome FROM public.${action}($1, gen_random_uuid()${more.map((_, i) => `, $${i + 2}`).join('')})`, [u, ...more]))[0].outcome;
/** The people of this run: Z1 counts their rows, not the whole table (an earlier proof on the same database may leave rows of people it removed without the erasure). */
const people = [];
async function someone() { const u = await unifiedPerson(); people.push(u); return { u, s: await newSession(u) }; }
/** How long the other server's change took to commit. */
async function took(work) { const at = performance.now(); await work(); return performance.now() - at; }

/** Every change that takes something away, prepared here and committed by the other server. */
const CHANGES = {
  withdrawal: async ({ u }) => async () => assert.equal(await consent(u, 'server_withdraw_cognitive_consent_v1'), 'WITHDRAWN'),
  pause: async ({ u }) => async () => assert.equal(await consent(u, 'server_pause_cognitive_analysis_v1'), 'PAUSED'),
  'deleted conversation': async ({ u }) => {
    const gone = await newSession(u); await exchange(u, gone);
    return async () => assert.equal((await other("SELECT outcome FROM public.server_delete_my_cognitive_subject_v1($1, $2, 'SESSION', $3)", [u, randomUUID(), gone]))[0].outcome, 'DELETED');
  },
  'confirmed forgetting': async (x) => async () => { await confirmForgetting(x); },
};
async function confirmForgetting({ u }) {
  const s = await newSession(u);
  const asked = await exchange(u, s, 'انسى الحكاية دي خالص');
  assert.equal(await open(u, asked, 'FORGET', 'انسى الحكاية دي خالص', []), 'OPENED');
  const t = await turn(u, s, { content: 'أيوه', status: 'GENERATING' });
  assert.equal((await finalize(u, s, t, { outcome: 'TARGET_NOT_FOUND', answers: (await commandOf(asked)).id }))[0].outcome, 'TARGET_NOT_FOUND');
  return { s, t };
}

const active = (c) => q("UPDATE voice_private.calls SET state = 'ACTIVE', started_at = clock_timestamp() WHERE id = $1", [c]);

/** A spoken message whose reply is being said, in a call and to a voice note. */
async function speaking({ u, s }) {
  const t = await turn(u, s, { status: 'GENERATING' });
  const c = await call(u, s); const reply = randomUUID();
  await replica(async () => {
    await active(c);
    await q('INSERT INTO voice_private.call_exchanges (call_id, call_turn_index, user_id, session_id, user_turn_id, committed_epoch) VALUES ($1, 1, $2, $3, $4, 1)', [c, u, s, t]);
    await q("INSERT INTO voice_private.live_reply_streams (reply_id, user_id, session_id, source_turn_id, expires_at) VALUES ($1, $2, $3, $4, clock_timestamp() + interval '10 minutes')", [reply, u, s, t]);
  });
  return { u, s, t, c, reply };
}
const TTS = 'gemini-3.8-flash-tts';
const DOORS = {
  call: async (x, epoch, id = randomUUID(), run = server) => (await run('SELECT outcome FROM public.server_begin_call_reply_speech_v2($1, $2, 1, 1, $3, $4, $5)', [x.u, x.c, id, TTS, epoch]))[0].outcome,
  'voice note': async (x, epoch, id = randomUUID(), run = server) => (await run('SELECT outcome FROM public.server_admit_live_reply_segment_v2($1, $2, 0, $3, $4, 40, 60, $5)', [x.u, x.reply, id, TTS, epoch]))[0].outcome,
  'voice note, again': async (x, epoch, id = randomUUID(), run = server) => (await run('SELECT outcome FROM public.server_retry_live_reply_segment_v2($1, $2, 0, $3, $4, $5, 60, $6)', [x.u, x.reply, randomUUID(), id, TTS, epoch]))[0].outcome,
};
const still = async (u, id, epoch) => (await server('SELECT may_leave AS m FROM public.server_speech_may_still_leave_v1($1, $2, $3)', [u, id, epoch]))[0].m;

async function scenarios(report) {
  await section(report, 'C0 catalogue', async () => {
    const doors = ['server_admit_live_reply_segment_v2', 'server_begin_call_reply_speech_v2', 'server_retry_live_reply_segment_v2', 'server_speech_may_still_leave_v1'];
    assert.deepEqual((await rows(`SELECT p.proname AS n FROM pg_proc p WHERE p.pronamespace = 'public'::regnamespace AND p.proname = ANY ($1) AND p.prosecdef
      AND has_function_privilege('service_role', p.oid, 'EXECUTE') AND NOT has_function_privilege('authenticated', p.oid, 'EXECUTE') AND NOT has_function_privilege('anon', p.oid, 'EXECUTE') ORDER BY 1`, [doors])).map((r) => r.n), doors);
    assert.equal(await count(`SELECT count(*) FROM pg_roles r CROSS JOIN pg_proc p WHERE r.rolname IN ('anon', 'authenticated', 'service_role') AND p.pronamespace = 'cognition_private'::regnamespace AND has_function_privilege(r.rolname, p.oid, 'EXECUTE')`), 0);
    assert.equal(await count(`SELECT count(*) FROM pg_roles r WHERE r.rolname IN ('anon', 'authenticated', 'service_role') AND has_table_privilege(r.rolname, 'cognition_private.request_leaves', 'SELECT, INSERT, UPDATE, DELETE')`), 0);
    assert.equal((await one("SELECT coverage AS c FROM account_erasure_private.coverage_registry WHERE relation = 'cognition_private.request_leaves'")).c, 'ACCOUNT_CASCADE');
  });

  for (const [kind, prepare] of Object.entries(CHANGES)) {
    await section(report, `L1 a ${kind} on another server`, async () => {
      const x = await someone(); const change = await prepare(x);
      const read = await head(x.u);
      const sent = await begin(x.u, read);
      assert.equal(sent.begin_outcome, 'BEGUN');
      await new Promise((r) => setTimeout(r, 300));
      assert.equal((await begin(x.u, read, sent.id)).begin_outcome, 'ALREADY_BEGUN');
      const last = await until(x.u);
      const ms = await took(change);
      assert.ok(ms > 900 && ms < 4000, `it waited for the last time given (${Math.round(ms)} ms)`);
      assert.ok((await one('SELECT clock_timestamp() AS t')).t >= last, 'committed only once nothing let go can still leave');
      for (const id of [sent.id, randomUUID()]) assert.equal((await begin(x.u, read, id)).begin_outcome, 'KNOWLEDGE_CHANGED');
      assert.equal(+await until(x.u), +last, 'nothing is let go after it');
    });
  }

  await section(report, 'L2 no wait', async () => {
    const x = await someone(); const y = await someone();
    await begin(y.u, await head(y.u));
    assert.ok(await took(await CHANGES.pause(x)) < 600, 'another person\'s request');
    await begin(x.u, await head(x.u));
    assert.ok(await took(async () => assert.equal(await consent(x.u, 'server_resume_cognitive_analysis_v1'), 'RESUMED')) < 600, 'what only gives');
    await new Promise((r) => setTimeout(r, 1300));
    assert.ok(await took(await CHANGES.withdrawal(x)) < 600, 'nothing was let go of late');
  });

  for (const [kind, prepare] of Object.entries(CHANGES)) {
    await section(report, `V1 the voice, after a ${kind}`, async () => {
      const x = await speaking(await someone()); const change = await prepare(x);
      const read = await head(x.u);
      const first = randomUUID();
      const given = await DOORS.call(x, read, first);
      assert.equal(given, 'BEGUN');
      assert.equal(await still(x.u, first, read), true);
      assert.ok(await took(change) > 900, 'the change waits for a sentence too');
      for (const [door, ask] of Object.entries(DOORS)) for (const epoch of [read, null]) {
        const id = randomUUID();
        assert.equal(await ask(x, epoch, id), 'KNOWLEDGE_CHANGED', `${door}, ${epoch === null ? 'by its message' : 'by its number'}`);
        assert.equal(await count('SELECT count(*) FROM public.ai_provider_calls WHERE id = $1', [id]), 0, 'no attempt is on record');
      }
      assert.equal(await still(x.u, first, read), false);
      assert.equal(await DOORS.call(x, await head(x.u)), 'BEGUN', 'written after it, it is said');
    });
  }

  await section(report, 'V2 asked again', async () => {
    const x = await speaking(await someone()); const y = await someone(); const id = randomUUID(); const read = await head(x.u);
    await DOORS.call(x, read, id);
    assert.equal(await still(x.u, id, read), true);
    assert.equal(await still(y.u, id, await head(y.u)), false, 'another person\'s attempt');
    assert.equal(await still(x.u, randomUUID(), read), false, 'no such attempt');
  });

  await section(report, 'V3 the reply that tells its own forgetting', async () => {
    const x = await someone(); const read = await head(x.u);
    const { s, t } = await confirmForgetting(x);
    assert.ok(await head(x.u) > read);
    const c = await call(x.u, s);
    await replica(async () => { await active(c); await q('INSERT INTO voice_private.call_exchanges (call_id, call_turn_index, user_id, session_id, user_turn_id, committed_epoch) VALUES ($1, 1, $2, $3, $4, 1)', [c, x.u, s, t]); });
    assert.equal(await DOORS.call({ u: x.u, c }, read), 'BEGUN');
    const t2 = await turn(x.u, s, { status: 'GENERATING' });
    const replyTo = (id) => replica(() => q('UPDATE voice_private.call_exchanges SET user_turn_id = $2 WHERE call_id = $1', [c, id]));
    await replyTo(t2);
    assert.equal(await DOORS.call({ u: x.u, c }, read), 'KNOWLEDGE_CHANGED', 'another reply, written before it');
    await replyTo(t);
    assert.equal(await DOORS.call({ u: x.u, c }, read), 'BEGUN');
    await (await CHANGES.pause(x))();
    assert.equal(await DOORS.call({ u: x.u, c }, read), 'KNOWLEDGE_CHANGED');
  });

  await section(report, 'N1 NEGATIVE CONTROL: without the wait', async () => {
    const x = await someone();
    await control(async () => {
      await q('CREATE OR REPLACE FUNCTION cognition_private.wait_for_leaving_v1(p_user_id uuid) RETURNS void LANGUAGE sql AS $$ SELECT $$');
      const direct = async (sql, v) => (await q(sql, v)).rows;
      await begin(x.u, await head(x.u), randomUUID(), direct);
      assert.equal((await direct('SELECT outcome FROM public.server_withdraw_cognitive_consent_v1($1, gen_random_uuid())', [x.u]))[0].outcome, 'WITHDRAWN');
      assert.ok(await until(x.u) > (await one('SELECT clock_timestamp() AS t')).t, 'withdrawn, and the request may still leave');
    });
  });
  await section(report, 'N2 NEGATIVE CONTROL: the voice as it was', async () => {
    const x = await speaking(await someone()); await (await CHANGES.withdrawal(x))();
    assert.equal((await server('SELECT outcome FROM public.server_begin_call_reply_speech_v1($1, $2, 1, 1, $3, $4)', [x.u, x.c, randomUUID(), TTS]))[0].outcome, 'BEGUN');
  });
}

runVerifier('0323', async (setStage) => {
  await a.connect(); await b.connect();
  for (const run of [q, (sql) => b.query(sql)]) { await run("SET lock_timeout = '20s'"); await run("SET statement_timeout = '60s'"); }
  await b.query('SET ROLE service_role');
  const report = createScenarioReport('0323', { query: q, restore: async () => { await q('ROLLBACK').catch(() => undefined); await q('RESET ROLE').catch(() => undefined); } });
  setStage('scenarios'); await scenarios(report);
  setStage('account');
  await section(report, 'Z1 the account erasure leaves nothing', async () => {
    await replica(async () => { for (const t of ['call_exchanges', 'live_reply_streams']) await q(`DELETE FROM voice_private.${t}`); });
    const left = () => count('SELECT count(*) FROM cognition_private.request_leaves WHERE user_id = ANY ($1::uuid[])', [people]);
    assert.ok(await left() > 0, 'there is something to erase');
    await erase(); assert.equal(await left(), 0);
  });
  report.print();
  report.assertAllPassed();
}, async () => {
  try { await q('ROLLBACK').catch(() => undefined); await q('RESET ROLE').catch(() => undefined); await erase(); } finally { await Promise.all([a, b].map((c) => c.end().catch(() => undefined))); }
});
