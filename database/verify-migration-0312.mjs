// Real-PostgreSQL verifier for migration 0312 (ISR-01 ARC 2, QAN-BL-INTEL-52): what a reply may carry follows the permission in force. Synthetic
// data only; no provider. What the assembled request then holds is proven over the real service classes by
// scripts/intel-semantic-review-01/intel-52/what-a-reply-carries.ts.
//   C0  catalogue: default-deny; the service role alone reads a permission
//   P1  the permission as it stands, in one answer: never given, given (to this provider, not to another), paused, resumed, withdrawn just now and
//       some time ago, given again, given to an earlier text; a request without a person or a provider is refused
//   W1  withdrawn: every reply the app wrote about what is stored - a correction and what it replaced, the list of what matches, the list of
//       everything, a no - is the mark at each door (written, spoken, said elsewhere); the person's messages and every other reply are not; no row
//       changes; nobody else is touched; paused it is given; given again after a renewal
//   W2  a question ANDEEL asked after the withdrawal is hers to see; one from before it, one that was under way, and the answer to it are not
//   W3  the erasure that follows a withdrawal takes away no record this rests on
//   W4  what a forgetting removed stays removed after the renewal, and the reading that finds it is given what it was given
//   N1  NEGATIVE CONTROL: with the words given as before 0312, W1 gives all of them
import assert from 'node:assert/strict';
import { createScenarioReport } from './verifier-scenarios.mjs';
import { runVerifier } from './public-runtime-verifier-support.mjs';
import { a, call, commandOf, control, count, erase, exchange, fact, capture, finalize, half, newSession, one, open, q, replica, rows, section, server, turn, unifiedPerson, withdraw } from './unified-verifier-support.mjs';

const MARK = '[removed at their request]';
const permission = async (u, provider = 'OPENAI') => (await server('SELECT public.server_reply_permission_v1($1, $2) AS r', [u, provider]))[0].r;
const consent = async (u, action, ...more) => (await server(`SELECT outcome FROM public.${action}($1, gen_random_uuid()${more.map((_, i) => `, $${i + 2}`).join('')})`, [u, ...more]))[0].outcome;
const textNow = async (u) => (await one('SELECT consent_version AS v FROM cognition_private.consent_heads WHERE user_id = $1', [u])).v;
const earlier = (u, by) => replica(async () => {
  await q('UPDATE cognition_private.consent_heads SET withdrawn_at = withdrawn_at - $2::interval, erase_due_at = erase_due_at - $2::interval WHERE user_id = $1', [u, by]);
  await q('UPDATE public.conversation_turns SET created_at = created_at - $2::interval WHERE user_id = $1', [u, by]);
  await q('UPDATE public.memory_control_commands SET created_at = created_at - $2::interval WHERE user_id = $1', [u, by]);
});
const replyOf = async (t) => (await one("SELECT id, content FROM public.conversation_turns WHERE source_turn_id = $1 AND role = 'ASSISTANT'", [t]));
/** The words a written reply's history holds for these turns. */
const written = async (u, s, ids) => {
  const marked = new Map((await server('SELECT * FROM public.server_withheld_words_v1($1, $2)', [u, s])).map((r) => [r.turn_id, r.words]));
  return ids.map((id) => marked.get(id) ?? null);
};
const spoken = async (ids) => {
  const given = new Map((await rows('SELECT t.id, public.shown_words_v1(t.id, t.content) AS w FROM public.conversation_turns t WHERE t.id = ANY($1::uuid[])', [ids])).map((r) => [r.id, r.w]));
  return ids.map((id) => given.get(id));
};

/** A message being answered. */
const asking = (u, s, content) => turn(u, s, { content, status: 'GENERATING' });
/** The app's own answer to a message, with its Memory command. */
async function appSays(u, s, content, options) {
  const t = await asking(u, s, content);
  await finalize(u, s, t, options);
  return t;
}
/** ANDEEL's reply, then the question it opened. */
async function sheAsks(u, s, t, wording, ids) {
  await q("UPDATE public.conversation_turns SET status = 'COMPLETED', completed_at = clock_timestamp() WHERE id = $1", [t]);
  const reply = await turn(u, s, { role: 'ASSISTANT', content: 'أصحّح ده عندي؟', source: t });
  const words = (await one('SELECT content FROM public.conversation_turns WHERE id = $1', [t])).content;
  assert.equal(await open(u, t, 'CORRECT', words, ids, wording), 'OPENED');
  return reply;
}
async function scene() {
  const u = await unifiedPerson();
  const s = await newSession(u);
  const [m1, m2] = [fact(), fact()];
  const told = await exchange(u, s, 'كلام عن حياتي');
  assert.equal((await server('SELECT public.server_record_turn_given_nothing_v1($1, $2) AS r', [u, told]))[0].r, true);
  await capture(u, s, told, [m1, m2]);
  const list = await appSays(u, s, 'فاكر إيه؟', { kind: 'INSPECT', outcome: 'INSPECTED' });
  const which = await appSays(u, s, 'صححي المعلومة', { kind: 'DISABLE', outcome: 'TARGET_NOT_FOUND' });
  const ask = await asking(u, s, 'لأ بقت كده');
  const question = await sheAsks(u, s, ask, 'الصياغة الجديدة للاختبار', [m1.id]);
  const made = fact();
  const yes = await appSays(u, s, 'أيوه', { kind: 'CORRECT', outcome: 'CORRECTED', target: m1.id, answers: (await commandOf(ask)).id, made });
  const replies = [(await replyOf(list)).id, (await replyOf(which)).id, question, (await replyOf(yes)).id];
  return { u, s, m1, m2, made, told, replies, ordinary: (await replyOf(told)).id, messages: [told, list, which, ask, yes] };
}

async function scenarios(report) {
  await section(report, 'C0 the catalogue: default-deny', async () => {
    const f = await rows(`SELECT p.proname AS name, pg_get_userbyid(p.proowner) AS owner, p.provolatile AS v, p.proconfig AS config,
        ARRAY(SELECT r FROM unnest(ARRAY['anon','authenticated','service_role']) r WHERE has_function_privilege(r, p.oid, 'EXECUTE')) AS may
      FROM pg_proc p WHERE p.proname IN ('memory_exchange_withheld_v1', 'server_reply_permission_v1') ORDER BY 1`);
    assert.deepEqual(f.map(({ name, may }) => [name, may]), [['memory_exchange_withheld_v1', []], ['server_reply_permission_v1', ['service_role']]]);
    assert.ok(f.every(({ owner, v, config }) => owner === 'postgres' && v === 's' && /^search_path=(?:""|)$/u.test(config[0])));
  });

  await section(report, 'P1 the permission as it stands', async () => {
    const u = await unifiedPerson();
    assert.deepEqual(await permission(u), { covered: true, state: 'GRANTED_CURRENT', justWithdrawn: false });
    assert.deepEqual(await permission(u, 'ANOTHER'), { covered: false, state: 'GRANTED_CURRENT', justWithdrawn: false });
    assert.equal(await consent(u, 'server_pause_cognitive_analysis_v1'), 'PAUSED');
    assert.deepEqual(await permission(u), { covered: true, state: 'PAUSED', justWithdrawn: false });
    assert.equal(await consent(u, 'server_resume_cognitive_analysis_v1'), 'RESUMED');
    assert.equal((await permission(u)).state, 'GRANTED_CURRENT');
    const text = await textNow(u);
    await withdraw(u);
    assert.deepEqual(await permission(u), { covered: false, state: 'WITHDRAWN', justWithdrawn: true });
    await earlier(u, '6 minutes');
    assert.deepEqual(await permission(u), { covered: false, state: 'WITHDRAWN', justWithdrawn: false });
    assert.equal(await consent(u, 'server_grant_cognitive_consent_v1', text), 'GRANTED');
    assert.deepEqual(await permission(u), { covered: true, state: 'GRANTED_CURRENT', justWithdrawn: false });
    const stranger = (await one('SELECT gen_random_uuid() AS id')).id;
    assert.deepEqual(await permission(stranger), { covered: false, state: 'NOT_GRANTED', justWithdrawn: false });
    await control(async () => {
      await q("SELECT * FROM cognition_private.install_consent_text_v1('COGNITIVE_ANALYSIS_V9313', 'نص اصطناعي لاحق', 'a later synthetic text')");
      assert.equal((await permission(u)).state, 'VERSION_NOT_CURRENT');
    });
    for (const args of [[null, 'OPENAI'], [u, null]]) await assert.rejects(permission(...args), /COGNITION_REQUEST_INVALID/u);
  });

  await section(report, 'W1 withdrawn: the replies about what is stored are the mark, and nothing else is', async () => {
    const [x, other] = [await scene(), await scene()];
    const before = await rows('SELECT id, content, status FROM public.conversation_turns WHERE user_id = $1 ORDER BY id', [x.u]);
    const nothing = x.replies.map(() => null);
    assert.deepEqual(await written(x.u, x.s, x.replies), nothing);
    // RE-ANCHORED by Protection & Memory Control (0317, 2026-12-28; declared): after a withdrawal any other reply is given only while it is on record that it was given
    // nothing stored. This one is (scene); W2's is not, and is withheld too (0312 left every one of them as it was).
    assert.equal(await consent(x.u, 'server_pause_cognitive_analysis_v1'), 'PAUSED');
    assert.deepEqual(await written(x.u, x.s, x.replies), nothing, 'paused: what is stored may still be used');
    const text = await textNow(x.u);
    await withdraw(x.u);
    const marks = x.replies.map(() => MARK);
    assert.deepEqual(await written(x.u, x.s, x.replies), marks, 'written');
    assert.deepEqual(await spoken(x.replies), marks, 'spoken');
    assert.deepEqual(await written(x.u, x.s, [...x.messages, x.ordinary]), [...x.messages, x.ordinary].map(() => null), 'their messages, and a reply given nothing');
    // In a call opened now, the exchanges before it are read through the same door.
    const c = await call(x.u, x.s);
    const said = await half(x.u, x.s, c, 1, 'سؤال في المكالمة', 'HIGH');
    const context = JSON.stringify(await rows('SELECT * FROM public.call_context_exchanges_v1($1, $2, $3)', [x.s, c, 50]));
    assert.ok(context.includes(MARK) && context.includes('كلام عن حياتي') && !context.includes('reply:'), 'a call');
    assert.deepEqual((await rows('SELECT id, content, status FROM public.conversation_turns WHERE user_id = $1 AND id <> $2 ORDER BY id', [x.u, said])), before, 'no row changed');
    assert.deepEqual(await written(other.u, other.s, other.replies), nothing, 'nobody else');
    assert.equal(await consent(x.u, 'server_grant_cognitive_consent_v1', text), 'GRANTED');
    assert.deepEqual(await written(x.u, x.s, x.replies), nothing, 'given again');
  });

  await section(report, 'W2 her own question after the withdrawal, and no other', async () => {
    const x = await scene();
    const asked = await exchange(x.u, x.s, 'قبلها مباشرة');
    const under = await asking(x.u, x.s, 'رسالة قبل السحب'); // her reply to it is written after the withdrawal
    await withdraw(x.u);
    const late = await sheAsks(x.u, x.s, under, 'صياغة أولى', [x.m2.id]);
    const own = await sheAsks(x.u, x.s, await asking(x.u, x.s, 'لأ أنا نقلت'), 'صياغة ثانية', [x.m2.id]);
    assert.deepEqual(await written(x.u, x.s, [late, own, (await replyOf(asked)).id]), [MARK, null, MARK]); // (0317: nothing says what that reply was given)
    const again = await appSays(x.u, x.s, 'مش واضح', { kind: 'DISABLE', outcome: 'TARGET_NOT_FOUND' });
    assert.deepEqual(await written(x.u, x.s, [(await replyOf(again)).id, own]), [MARK, null], 'what the app then says about it');
  });

  await section(report, 'W3 after the erasure a withdrawal brings', async () => {
    const x = await scene();
    await withdraw(x.u);
    await earlier(x.u, '31 days');
    await server('SELECT * FROM public.server_claim_cognitive_erasures_v1(500)');
    const run = (await one("SELECT id FROM cognition_private.erasure_runs WHERE user_id = $1 AND origin = 'CONSENT_ERASURE'", [x.u])).id;
    let outcome = 'IN_PROGRESS';
    for (let i = 0; i < 60 && outcome === 'IN_PROGRESS'; i += 1) outcome = (await server('SELECT * FROM public.server_erase_cognitive_run_v1($1, 64)', [run]))[0].outcome;
    assert.equal(outcome, 'ERASED');
    assert.equal(await count('SELECT count(*) FROM public.memories WHERE id = $1', [x.m2.id]), 0, 'what analysis kept is gone');
    assert.deepEqual(await written(x.u, x.s, x.replies), x.replies.map(() => MARK), 'and the replies about it are still withheld');
  });

  await section(report, 'W4 beside a forgetting', async () => {
    const x = await scene();
    const text = await textNow(x.u);
    const t = await appSays(x.u, x.s, 'انسى المعلومة', { kind: 'FORGET', outcome: 'FORGOTTEN', target: x.m2.id });
    const removed = await written(x.u, x.s, [...x.messages, x.ordinary, ...x.replies]);
    assert.ok(removed.includes(MARK), 'the forgetting removed words');
    await withdraw(x.u);
    assert.deepEqual(await written(x.u, x.s, x.replies), x.replies.map(() => MARK));
    assert.equal((await spoken([(await replyOf(t)).id]))[0], MARK);
    await consent(x.u, 'server_grant_cognitive_consent_v1', text);
    assert.deepEqual(await written(x.u, x.s, [...x.messages, x.ordinary, ...x.replies]), removed, 'exactly what the forgetting removed');
    const finder = (await one("SELECT pg_get_functiondef('public.server_claim_forget_scope_v1(uuid,uuid,integer)'::regprocedure) AS d")).d;
    assert.ok(/shown_words_but_v1/u.test(finder) && !/shown_words_v1/u.test(finder), 'the reading that finds a matter is not touched');
  });

  await section(report, 'N1 NEGATIVE CONTROL: the words given as before', async () => {
    const x = await scene();
    await withdraw(x.u);
    await control(async () => {
      await q(`CREATE OR REPLACE FUNCTION cognition_private.shown_words_v1(p_user_id uuid, p_turn_id uuid, p_content text) RETURNS text LANGUAGE sql STABLE SET search_path = '' AS $$
        SELECT cognition_private.shown_words_but_v1(p_user_id, p_turn_id, p_content, NULL) $$`);
      assert.deepEqual((await rows('SELECT * FROM public.server_withheld_words_v1($1, $2)', [x.u, x.s])).filter((r) => x.replies.includes(r.turn_id)), []);
      assert.ok((await spoken(x.replies)).every((w) => w !== MARK), 'every one of them is given');
    });
  });
}

runVerifier('0312', async (setStage) => {
  await a.connect();
  await q("SET lock_timeout = '20s'");
  await q("SET statement_timeout = '120s'");
  const report = createScenarioReport('0312', { query: q, restore: async () => { await q('ROLLBACK').catch(() => undefined); await q('RESET ROLE').catch(() => undefined); } });
  setStage('scenarios'); await scenarios(report);
  setStage('account'); await section(report, 'Z1 the account erasure leaves nothing', async () => { await erase(); });
  report.print();

  report.assertAllPassed();
}, async () => {
  try { await q('ROLLBACK').catch(() => undefined); await q('RESET ROLE').catch(() => undefined); await erase(); } finally { await a.end().catch(() => undefined); }
});
