// Real-PostgreSQL verifier for migration 0317 (Protection & Memory Control Completion, parts 2 and 3; QAN-BL-INTEL-47, QAN-BL-INTEL-52 a to c).
// Synthetic data only; no provider.
//   C0  catalogue: default-deny
//   S1  the sending: refused after a withdrawal, a pause, a deletion and a confirmed forgetting, with no attempt recorded; not after what only gives; the
//       message's own stamp when no number is given; read again, it goes
//   S2  the return: what it cost is recorded, and the answer may not be used
//   S3  the saving: refused, the message still open; saved once it was read again
//   S4  one order: a change under way makes the sending wait and refuses it; a sending under way makes the change wait
//   S5  another person's change changes nothing; nobody's number or attempt reaches another
//   F1  the forget search never gives a deleted conversation or what was said while analysis was not permitted, mandatory or not; the request itself is given;
//       it finishes, and what it did not give stays withheld, whole
//   F2  the request's own conversation deleted: nothing is asked when nothing says what the matter is, and nothing is released
//   W1  after a withdrawal, a reply reaches a model only if it is on record that it was given nothing; the person's own messages always do; no row changes
//   W2  an opening does not; nor anything of a deleted conversation, at the doors that asked no bar
//   W3  a spoken exchange a deletion cut through is not given; one before it is
//   N1-N3  NEGATIVE CONTROLS: without each rule, what it holds back is given
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import process from 'node:process';
import pg from 'pg';
import { createScenarioReport } from './verifier-scenarios.mjs';
import { runVerifier } from './public-runtime-verifier-support.mjs';
import { a, call, capture, commandOf, control, count, erase, exchange, fact, finalize, half, newSession, one, open, q, replica, rows, section, server, turn, unifiedPerson, withdraw } from './unified-verifier-support.mjs';

const MARK = '[removed at their request]';
const direct = async (sql, v) => (await q(sql, v)).rows;
const head = async (u) => Number((await one('SELECT coalesce((SELECT epoch FROM cognition_private.consent_heads WHERE user_id = $1), 1) AS e', [u])).e);
const begin = async (u, { epoch = null, s = null, t = null, id = randomUUID() } = {}, run = server) =>
  ({ id, ...(await run("SELECT * FROM public.begin_ai_provider_call_v4($1, $2, $3, $4, 'OPENAI', 'gpt-6-luna', 'OPENAI_RESPONSES_CREATE', 'CONVERSATION_REPLY', 'FAST', $5)", [id, u, s, t, epoch]))[0] });
const settle = async (u, id, epoch = null) => (await server(`SELECT * FROM public.settle_ai_provider_call_v4($1, $2, 'SUCCEEDED', 'COMPLETE',
  '{"INPUT_TOKEN": 3, "CACHE_READ_INPUT_TOKEN": 0, "CACHE_WRITE_INPUT_TOKEN": 0, "OUTPUT_TOKEN": 4}'::jsonb, 'PROVIDER_REPORTED', 'COMPLETED', true, $3)`, [id, u, epoch]))[0];
const save = async (u, s, t, epoch = null, content = 'رد مولد') => (await server("SELECT * FROM public.finalize_conversation_turn_v3($1, $2, $3, $4, $5, 'ALLOW', $6, NULL, NULL, NULL, $7)", [s, u, t, randomUUID(), content, randomUUID(), epoch]))[0];
const attempts = (id) => count('SELECT count(*) FROM public.ai_provider_calls WHERE id = $1', [id]);
const consent = async (u, action, ...more) => (await server(`SELECT outcome FROM public.${action}($1, gen_random_uuid()${more.map((_, i) => `, $${i + 2}`).join('')})`, [u, ...more]))[0].outcome;
const textNow = async (u) => (await one('SELECT consent_version AS v FROM cognition_private.consent_heads WHERE user_id = $1', [u])).v;
const removeConversation = async (u, s) => assert.equal((await server("SELECT outcome FROM public.server_delete_my_cognitive_subject_v1($1, $2, 'SESSION', $3)", [u, randomUUID(), s]))[0].outcome, 'DELETED');
/** Asked for in words, then a yes: a confirmed forgetting that points at no stored fact. */
async function forget(u, s) {
  const asked = await exchange(u, s, 'انسى الحكاية دي خالص');
  assert.equal(await open(u, asked, 'FORGET', 'انسى الحكاية دي خالص', []), 'OPENED');
  const t = await turn(u, s, { content: 'أيوه', status: 'GENERATING' });
  assert.equal((await finalize(u, s, t, { outcome: 'TARGET_NOT_FOUND', answers: (await commandOf(asked)).id }))[0].outcome, 'TARGET_NOT_FOUND');
  return asked;
}
const claim = async (u, run = server) => (await run('SELECT public.server_claim_forget_scope_v1(NULL, $1, 48000) AS s', [u]))[0].s;
const name = async (scope, turns) => (await server('SELECT public.server_name_forgotten_words_v1($1, $2, $3::uuid[], $4::jsonb, $5::uuid[], $6) AS r', [scope.scopeId, scope.userId, scope.originTurnIds,
  JSON.stringify(scope.turns.filter((t) => turns.includes(t.turnId)).map((t) => ({ turnId: t.turnId, start: 0, end: Array.from(t.content).length }))), [], scope.attempt]))[0].r;
const replyOf = async (t) => (await one("SELECT id FROM public.conversation_turns WHERE source_turn_id = $1 AND role = 'ASSISTANT'", [t])).id;
const written = async (u, s, ids, run = server) => { const m = new Map((await run('SELECT * FROM public.server_withheld_words_v1($1, $2)', [u, s])).map((r) => [r.turn_id, r.words])); return ids.map((id) => m.get(id) ?? null); };
const shown = async (u, ids) => { const m = new Map((await rows('SELECT t.id, cognition_private.shown_words_v1($1, t.id, t.content) AS w FROM public.conversation_turns t WHERE t.id = ANY ($2::uuid[])', [u, ids])).map((r) => [r.id, r.w])); return ids.map((id) => m.get(id)); };
const givenNothing = async (u, t) => (await server('SELECT public.server_record_turn_given_nothing_v1($1, $2) AS r', [u, t]))[0].r;
async function someone() { const u = await unifiedPerson(); return { u, s: await newSession(u) }; }
const settled = async (promise) => { let done = false; promise.then(() => { done = true; }, () => { done = true; }); await new Promise((r) => setTimeout(r, 400)); return done; };

/** Every change that takes something away, as the product makes it. */
const CHANGES = {
  withdrawal: ({ u }) => withdraw(u),
  pause: async ({ u }) => assert.equal(await consent(u, 'server_pause_cognitive_analysis_v1'), 'PAUSED'),
  'deleted conversation': async ({ u }) => { const gone = await newSession(u); await exchange(u, gone); await removeConversation(u, gone); },
  'confirmed forgetting': async ({ u }) => { await forget(u, await newSession(u)); },
};

async function scenarios(report) {
  await section(report, 'C0 catalogue', async () => {
    const doors = ['begin_ai_provider_call_v4', 'settle_ai_provider_call_v4', 'finalize_conversation_turn_v3', 'server_read_reading_embedding_work_v2', 'server_record_turn_given_nothing_v1'];
    assert.deepEqual((await rows(`SELECT p.proname AS n FROM pg_proc p WHERE p.pronamespace = 'public'::regnamespace AND p.proname = ANY ($1) AND p.prosecdef
      AND has_function_privilege('service_role', p.oid, 'EXECUTE') AND NOT has_function_privilege('authenticated', p.oid, 'EXECUTE') AND NOT has_function_privilege('anon', p.oid, 'EXECUTE') ORDER BY 1`, [doors])).map((r) => r.n), [...doors].sort());
    assert.equal(await count(`SELECT count(*) FROM pg_roles r CROSS JOIN pg_proc p WHERE r.rolname IN ('anon', 'authenticated', 'service_role') AND p.pronamespace = 'cognition_private'::regnamespace AND has_function_privilege(r.rolname, p.oid, 'EXECUTE')`), 0);
    assert.equal(await count(`SELECT count(*) FROM pg_roles r WHERE r.rolname IN ('anon', 'authenticated', 'service_role') AND has_table_privilege(r.rolname, 'cognition_private.turns_given_nothing', 'SELECT, INSERT, UPDATE, DELETE')`), 0);
  });

  for (const [kind, change] of Object.entries(CHANGES)) {
    await section(report, `S1 the sending, after a ${kind}`, async () => {
      const x = await someone();
      const t = await turn(x.u, x.s, { status: 'GENERATING' });
      const read = await head(x.u);
      assert.equal((await begin(x.u, { epoch: read })).begin_outcome, 'BEGUN', 'before it');
      await change(x);
      for (const under of [{ epoch: read }, { t, s: x.s }]) {
        const refused = await begin(x.u, under);
        assert.deepEqual([refused.begin_outcome, refused.attempt_number, Number(refused.knowledge_epoch)], ['KNOWLEDGE_CHANGED', null, await head(x.u)]);
        assert.equal(await attempts(refused.id), 0, 'no attempt is on record');
      }
      const again = await begin(x.u, { epoch: await head(x.u), t, s: x.s });
      assert.equal(again.begin_outcome, 'BEGUN', 'read again, it goes');
      assert.equal((await begin(x.u, { epoch: await head(x.u), t, s: x.s, id: again.id })).begin_outcome, 'ALREADY_BEGUN', 'asked twice, one attempt');
      assert.equal(await attempts(again.id), 1);
    });
  }

  await section(report, 'S1 what only gives takes nothing away', async () => {
    const x = await someone();
    assert.equal(await consent(x.u, 'server_pause_cognitive_analysis_v1'), 'PAUSED');
    const paused = await head(x.u);
    assert.equal(await consent(x.u, 'server_resume_cognitive_analysis_v1'), 'RESUMED');
    assert.equal((await begin(x.u, { epoch: paused })).begin_outcome, 'BEGUN', 'resumed');
    const text = await textNow(x.u);
    await withdraw(x.u);
    const withdrawn = await head(x.u);
    assert.equal(await consent(x.u, 'server_grant_cognitive_consent_v1', text), 'GRANTED');
    assert.ok(await head(x.u) > withdrawn);
    assert.equal((await begin(x.u, { epoch: withdrawn })).begin_outcome, 'BEGUN', 'granted again');
    assert.equal((await begin(x.u, { epoch: paused })).begin_outcome, 'KNOWLEDGE_CHANGED', 'the withdrawal between is not undone');
  });

  await section(report, 'S2 the return', async () => {
    const x = await someone();
    const t = await turn(x.u, x.s, { status: 'GENERATING' });
    const [kept, dropped, stamped] = [await begin(x.u, { epoch: await head(x.u) }), await begin(x.u, { epoch: await head(x.u) }), await begin(x.u, { t, s: x.s })];
    const read = await head(x.u);
    assert.equal((await settle(x.u, kept.id, read)).knowledge_stands, true);
    await withdraw(x.u);
    for (const [id, epoch] of [[dropped.id, read], [stamped.id, null]]) {
      const answer = await settle(x.u, id, epoch);
      assert.deepEqual([answer.settle_outcome, answer.knowledge_stands, Number(answer.knowledge_epoch)], ['SETTLED', false, await head(x.u)]);
      assert.equal(await count("SELECT count(*) FROM public.ai_provider_calls WHERE id = $1 AND settled_at IS NOT NULL", [id]), 1, 'what it cost is on record');
    }
  });

  await section(report, 'S3 the saving', async () => {
    const x = await someone();
    const t = await turn(x.u, x.s, { status: 'GENERATING' });
    await CHANGES['deleted conversation'](x);
    const refused = await save(x.u, x.s, t);
    assert.deepEqual([refused.user_turn, refused.assistant_turn, Number(refused.changed_epoch)], [null, null, await head(x.u)]);
    assert.equal((await one('SELECT status FROM public.conversation_turns WHERE id = $1', [t])).status, 'GENERATING');
    assert.equal(await count("SELECT count(*) FROM public.conversation_turns WHERE source_turn_id = $1", [t]), 0, 'nothing of the reply is kept');
    const done = await save(x.u, x.s, t, await head(x.u));
    assert.deepEqual([done.user_turn.status, done.assistant_turn.content, done.changed_epoch], ['COMPLETED', 'رد مولد', null]);
  });

  await section(report, 'S4 one order between a change and a sending', async () => {
    const x = await someone();
    const b = new pg.Client({ connectionString: process.env.DATABASE_URL });
    await b.connect();
    try {
      const read = await head(x.u);
      await b.query('BEGIN'); await b.query('SELECT outcome FROM public.server_pause_cognitive_analysis_v1($1, gen_random_uuid())', [x.u]);
      const waiting = begin(x.u, { epoch: read }, direct);
      assert.equal(await settled(waiting), false, 'the sending waits for the change');
      await b.query('COMMIT');
      assert.equal((await waiting).begin_outcome, 'KNOWLEDGE_CHANGED', 'and is refused by it');
      await b.query('BEGIN');
      const first = await begin(x.u, { epoch: await head(x.u) }, async (sql, v) => (await b.query(sql, v)).rows);
      assert.equal(first.begin_outcome, 'BEGUN');
      const now = await head(x.u);
      const change = q('SELECT outcome FROM public.server_withdraw_cognitive_consent_v1($1, gen_random_uuid())', [x.u]);
      assert.equal(await settled(change), false, 'the change waits for the sending');
      await b.query('COMMIT'); await change;
      assert.equal((await settle(x.u, first.id, now)).knowledge_stands, false, 'and its answer is not used');
    } finally { await b.query('ROLLBACK').catch(() => undefined); await b.end(); }
  });

  await section(report, 'S5 one person and another', async () => {
    const [x, y] = [await someone(), await someone()];
    const mine = await head(x.u); const t = await turn(x.u, x.s);
    await withdraw(y.u);
    const sent = await begin(x.u, { epoch: mine });
    assert.equal(sent.begin_outcome, 'BEGUN');
    await assert.rejects(begin(y.u, { epoch: await head(y.u), t, s: x.s }), 'another person\'s message');
    await assert.rejects(settle(y.u, sent.id, await head(y.u)), 'another person\'s attempt');
    assert.equal((await settle(x.u, sent.id, mine)).knowledge_stands, true);
  });

  /** An older conversation deleted, words said while paused in one still there, and an open one in which a forgetting is confirmed. */
  async function search() {
    const x = await someone();
    const gone = await newSession(x.u); const deleted = await exchange(x.u, gone, 'كلام في محادثة اتمسحت');
    const plain = await exchange(x.u, x.s, 'كلام مسموح عن الحكاية');
    await CHANGES.pause(x);
    const quiet = await exchange(x.u, x.s, 'كلام والتحليل واقف');
    assert.equal(await consent(x.u, 'server_resume_cognitive_analysis_v1'), 'RESUMED');
    await removeConversation(x.u, gone);
    const asked = await forget(x.u, x.s);
    return { ...x, gone, deleted, plain, quiet, asked };
  }
  const turnsOf = (scope) => scope.turns.map((t) => t.turnId);

  await section(report, 'F1 what the forget search is given', async () => {
    const x = await search();
    const barred = [x.deleted, await replyOf(x.deleted), x.quiet, await replyOf(x.quiet)];
    const scope = await claim(x.u);
    assert.deepEqual([scope.userId, scope.sessionId, Number(scope.knowledgeEpoch)], [x.u, x.s, await head(x.u)], 'whose it is, and the number it was read under');
    assert.ok(turnsOf(scope).includes(x.plain) && turnsOf(scope).includes(x.asked));
    assert.deepEqual([...turnsOf(scope), ...scope.unread].filter((id) => barred.includes(id)), [], 'and nothing that may not be given');
    assert.equal(await name(scope, [x.asked, x.plain]), 'NAMED', 'it finishes');
    assert.equal(await claim(x.u), null, 'and is not taken up again');
    assert.deepEqual(await shown(x.u, barred), barred.map(() => MARK), 'what it did not read stays withheld');
    assert.equal(await count("SELECT count(*) FROM cognition_private.forget_scopes WHERE user_id = $1 AND named_at IS NOT NULL AND found", [x.u]), 1, 'the matter was found');
  });

  await section(report, 'F1 found only where it was asked for: what could not be read says nothing of it', async () => {
    const x = await search();
    assert.equal(await name(await claim(x.u), [x.asked]), 'NAMED');
    assert.equal((await one('SELECT found FROM cognition_private.forget_scopes WHERE user_id = $1', [x.u])).found, false);
  });

  await section(report, 'F1 the request itself, made while analysis was paused', async () => {
    const x = await someone();
    const told = await exchange(x.u, x.s, 'حكاية قديمة');
    await CHANGES.pause(x);
    const asked = await forget(x.u, x.s);
    const scope = await claim(x.u);
    assert.ok(scope && turnsOf(scope).includes(asked), 'the person asked for it: it is given');
    assert.ok(turnsOf(scope).includes(told));
  });

  await section(report, 'F2 the request\'s own conversation deleted', async () => {
    const [x, y] = [await search(), await search()];
    const here = await newSession(x.u); const later = await exchange(x.u, here, 'كلام في محادثة تانية');
    await removeConversation(x.u, x.s);
    assert.equal(await claim(x.u), null, 'nothing says what the matter is: nothing is asked');
    assert.equal(await count('SELECT count(*) FROM cognition_private.forget_scopes WHERE user_id = $1 AND named_at IS NULL AND failures = 0 AND retry_at > clock_timestamp()', [x.u]), 1, 'not given up, not finished');
    assert.deepEqual(await shown(x.u, [x.plain, x.asked]), [MARK, MARK]);
    assert.equal(await count('SELECT count(*) FROM public.conversation_turns WHERE id = $1', [later]), 1);
    assert.equal((await claim(y.u)).userId, y.u, 'and another person\'s goes on');
  });

  /** Replies of every kind of record, then a withdrawal. */
  async function talk() {
    const x = await someone();
    const nothing = await exchange(x.u, x.s, 'أول رسالة'); // its reply is on record as given nothing
    assert.equal(await givenNothing(x.u, nothing), true);
    const unknown = await exchange(x.u, x.s, 'تاني رسالة');
    const after = await turn(x.u, x.s, { content: 'تالت رسالة', status: 'GENERATING' });
    assert.equal(await givenNothing(x.u, after), false, 'a reply before it may repeat something: this one is not on record');
    await save(x.u, x.s, after, await head(x.u));
    return { ...x, nothing, unknown, after };
  }

  await section(report, 'W1 after a withdrawal, a reply by its record', async () => {
    const x = await talk(); const text = await textNow(x.u);
    const before = await rows('SELECT id, content FROM public.conversation_turns WHERE user_id = $1 ORDER BY id', [x.u]);
    const said = [x.nothing, x.unknown, x.after]; const replies = await Promise.all(said.map(replyOf));
    assert.deepEqual(await written(x.u, x.s, [...said, ...replies]), said.concat(replies).map(() => null), 'before it, all is given');
    await withdraw(x.u);
    assert.deepEqual(await written(x.u, x.s, said), [null, null, null], 'the person\'s own words stay');
    assert.deepEqual(await written(x.u, x.s, replies), [null, MARK, MARK]);
    assert.deepEqual(await rows('SELECT id, content FROM public.conversation_turns WHERE user_id = $1 ORDER BY id', [x.u]), before, 'no row changed');
    const since = await exchange(x.u, x.s, 'بعد السحب');
    assert.deepEqual(await written(x.u, x.s, [await replyOf(since)]), [null], 'one written while nothing could be given');
    assert.equal(await consent(x.u, 'server_grant_cognitive_consent_v1', text), 'GRANTED');
    assert.deepEqual(await written(x.u, x.s, replies), [null, null, null], 'permitted again, they are given again');
    await assert.rejects(server('SELECT public.server_record_turn_given_nothing_v1(NULL, $1)', [since]));
    const y = await someone();
    assert.equal(await givenNothing(y.u, x.unknown), false, 'nobody records it of another\'s message');
  });

  await section(report, 'W1 paused, everything said before stays given', async () => {
    const x = await talk(); await CHANGES.pause(x);
    assert.deepEqual(await written(x.u, x.s, await Promise.all([x.nothing, x.unknown, x.after].map(replyOf))), [null, null, null]);
  });

  await section(report, 'W2 an opening, and a deleted conversation', async () => {
    const x = await someone();
    const opening = await turn(x.u, x.s, { role: 'ASSISTANT', content: 'فاكر موضوع امبارح؟' });
    const there = await newSession(x.u); const told = await exchange(x.u, there, 'كلام هناك');
    assert.deepEqual(await shown(x.u, [opening, told]), ['فاكر موضوع امبارح؟', 'كلام هناك']);
    await removeConversation(x.u, there);
    assert.deepEqual(await shown(x.u, [opening, told, await replyOf(told)]), ['فاكر موضوع امبارح؟', MARK, MARK]);
    await withdraw(x.u);
    assert.deepEqual(await shown(x.u, [opening]), [MARK]);
  });

  await section(report, 'W3 a spoken exchange a deletion cut through', async () => {
    const x = await someone(); const c = await call(x.u, x.s);
    const whole = await half(x.u, x.s, c, 1, 'كلام في مكالمة', 'HIGH');
    const first = await turn(x.u, x.s, { role: 'ASSISTANT', content: 'رد كامل', source: whole });
    const cut = await half(x.u, x.s, c, 2, 'كلام تاني', 'HIGH');
    await CHANGES['deleted conversation'](x);
    const second = await turn(x.u, x.s, { role: 'ASSISTANT', content: 'رد اتقطع', source: cut });
    assert.deepEqual(await shown(x.u, [whole, first, cut, second]), ['كلام في مكالمة', 'رد كامل', 'كلام تاني', MARK]);
  });

  await section(report, 'N1 NEGATIVE CONTROL: the sending without the check', async () => {
    const x = await someone(); const read = await head(x.u); await withdraw(x.u);
    await control(async () => {
      await q('CREATE OR REPLACE FUNCTION cognition_private.knowledge_stands_v1(p_user_id uuid, p_epoch bigint, p_turn_id uuid, p_head bigint) RETURNS boolean LANGUAGE sql STABLE AS $$ SELECT true $$');
      assert.equal((await begin(x.u, { epoch: read }, direct)).begin_outcome, 'BEGUN');
    });
  });
  await section(report, 'N2 NEGATIVE CONTROL: the forget search without its bar', async () => {
    const x = await search();
    await control(async () => {
      await q('CREATE OR REPLACE FUNCTION cognition_private.message_may_be_given_v1(p_user_id uuid, p_session_id uuid, p_turn_id uuid, p_source_turn_id uuid, p_request_turn_id uuid) RETURNS boolean LANGUAGE sql STABLE AS $$ SELECT true $$');
      const given = turnsOf(await claim(x.u, direct));
      assert.ok(given.includes(x.deleted) && given.includes(x.quiet), 'both are given');
    });
  });
  await section(report, 'N3 NEGATIVE CONTROL: replies without their record', async () => {
    const x = await talk(); await withdraw(x.u);
    await control(async () => {
      await q('CREATE OR REPLACE FUNCTION cognition_private.reply_given_nothing_v1(p_user_id uuid, p_reply_id uuid) RETURNS boolean LANGUAGE sql STABLE AS $$ SELECT true $$');
      assert.deepEqual(await written(x.u, x.s, [await replyOf(x.unknown)], direct), [null]);
    });
  });
}

runVerifier('0317', async (setStage) => {
  await a.connect();
  await q("SET lock_timeout = '20s'");
  await q("SET statement_timeout = '120s'");
  const report = createScenarioReport('0317', { query: q, restore: async () => { await q('ROLLBACK').catch(() => undefined); await q('RESET ROLE').catch(() => undefined); } });
  setStage('scenarios'); await scenarios(report);
  setStage('account'); await section(report, 'Z1 the account erasure leaves nothing', async () => { await erase(); assert.equal(await count('SELECT count(*) FROM cognition_private.turns_given_nothing'), 0); });
  report.print();
  report.assertAllPassed();
}, async () => {
  try { await q('ROLLBACK').catch(() => undefined); await q('RESET ROLE').catch(() => undefined); await erase(); } finally { await a.end().catch(() => undefined); }
});
