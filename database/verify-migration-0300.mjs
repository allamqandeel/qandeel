// Real-PostgreSQL verifier for migration 0300 (ISR-01 ARC 2 / Stage 5, Steps 2 and 3): what a reply is given of what ANDEEL knows.
// Synthetic data only.
//   C0  catalogue: default-deny, cascading, service role only
//   P1  for everybody not on the unified path it answers OTHER_PATH and reads nothing; another person's conversation is refused
//   K1  what a message brought stays beside it while the conversation is on that subject, goes with it, and is back on its return
//   K2  a focus that became a topic is the same subject; an exchange that is not read yet keeps what it brought
//   K3  a corrected fact is given in its present form; a forgotten one is gone from its place, and so are its words
//   E1  another conversation's unlearned exchanges: in their place in time, whole, newest first within the budget, masked, gone once learned
//   X1  contexts: of the live topic, of what was found, those in place; none whose basis changed; none without coverage
//   O1  the note: Luna's own once a reflection wrote one, the sentences she wrote before until then
//   R1  the record: the person's own message only, a second try replaces it, and the account's erasure leaves nothing
//   N1  NEGATIVE CONTROL: without the live focus K1 fails
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createScenarioReport } from './verifier-scenarios.mjs';
import { runVerifier } from './public-runtime-verifier-support.mjs';
import { claim, command, complete, context, memory, only, said } from './reflection-verifier-support.mjs';
import { a, activate, commandOf, count, erase, exchange, fact, finalize, newSession, one, open, person, q, replica, section, server, turn, unifiedPerson } from './unified-verifier-support.mjs';

const FUNCTIONS = ['server_living_reply_knowledge_v1', 'server_record_turn_supply_v1'];
const NO_TOPICS = { topics: [], reattributions: [], openMatters: [], acts: [] };
const give = async (u, s, t, { terms = [], covered = true, elsewhere = 6000 } = {}) =>
  (await server('SELECT public.server_living_reply_knowledge_v1($1, $2, $3, $4, $5::text[], NULL, NULL, NULL, $6) AS r', [u, s, t, covered, terms, elsewhere]))[0].r;
const brought = async (u, t, { m = [], r = [], c = [] }) => (await server('SELECT public.server_record_turn_supply_v1($1, $2, $3::uuid[], $4::uuid[], $5::uuid[]) AS r', [u, t, m, r, c]))[0].r;
/** The live focus as the exchange `t` left it. */
const focus = (u, s, t, kind, ref) => replica(async () => {
  const at = await one(`SELECT max(x.session_position) AS sp, max(x.commit_batch_id::text)::uuid AS batch, max(x.id::text)::uuid AS cu FROM public.conversation_units x JOIN public.conversation_turns y ON y.id = x.source_turn_id
    WHERE $1 IN (y.id, y.source_turn_id)`, [t]);
  const last = await one('SELECT to_kind, to_ref FROM public.conversation_live_focus_transitions WHERE session_id = $1 ORDER BY session_position DESC LIMIT 1', [s]);
  const reason = kind === 'NONE' ? 'STABLE_DEPARTURE_NO_REPLACEMENT' : !last || last.to_kind === 'NONE' ? 'NEW_INDEPENDENT_FOCUS' : kind === 'THREAD' && last.to_kind === 'EMERGING' ? 'THREAD_PROMOTION' : 'FOCUS_REPLACEMENT';
  await q(`INSERT INTO public.conversation_live_focus_transitions (event_id, user_id, session_id, cu_id, commit_batch_id, session_position, same_sp_event_sequence, from_kind, from_ref, to_kind, to_ref, reason_code)
           VALUES (gen_random_uuid(), $1, $2, $3, $4, $5, 3, $6, $7, $8, $9, $10)`, [u, s, at.cu, at.batch, at.sp, last?.to_kind ?? 'NONE', last?.to_ref ?? null, kind, ref, reason]);
});
const now = (u, s, content = 'والرسالة دي') => turn(u, s, { content, status: 'GENERATING' });
/** A person who learned two facts, in a conversation that ended. */
async function knows(facts = [fact(), fact()], more = {}) {
  const u = await unifiedPerson();
  await only(u);
  const s = await newSession(u);
  const t = await said(u, s, 'كلام قديم', 3000);
  const c = await claim();
  assert.equal(await complete(c, { learned: [{ turnId: t, command: command(facts) }], topics: NO_TOPICS, ...more }), 'COMPLETED');
  return { u, facts, before: s };
}

async function placed() {
  const { u, facts: [f, g] } = await knows();
  const s = await newSession(u);
  const [work, home] = [randomUUID(), randomUUID()];
  const t1 = await said(u, s, 'عن الشغل', 600);
  assert.equal(await brought(u, t1, { m: [f.id] }), true);
  await focus(u, s, t1, 'THREAD', work);
  let t = await now(u, s);
  let r = await give(u, s, t);
  assert.deepEqual(r.inPlace, [{ said: 'عن الشغل', memories: [f.id], readings: [], contexts: [] }]);
  assert.deepEqual(r.items.map((x) => x.id), [f.id], 'only what is in place: nothing stands because it is known');
  await q("UPDATE public.conversation_turns SET status = 'CANCELLED' WHERE id = $1", [t]);
  const t2 = await said(u, s, 'عن البيت', 500);
  await brought(u, t2, { m: [g.id] });
  await focus(u, s, t2, 'THREAD', home);
  t = await now(u, s);
  r = await give(u, s, t);
  assert.deepEqual(r.inPlace.map((x) => x.said), ['عن البيت'], 'the subject changed: what the first one brought went with it');
  assert.deepEqual(r.items.map((x) => x.id), [g.id]);
  await q("UPDATE public.conversation_turns SET status = 'CANCELLED' WHERE id = $1", [t]);
  const t3 = await said(u, s, 'نرجع للشغل', 400);
  await focus(u, s, t3, 'THREAD', work);
  r = await give(u, s, await now(u, s));
  assert.deepEqual(r.inPlace.map((x) => x.said), ['عن الشغل'], 'and it is back with the subject');
}

async function scenarios(report) {
  await section(report, 'C0 catalogue', async () => {
    assert.deepEqual(await one("SELECT relrowsecurity AS rls, pg_get_userbyid(relowner) AS o FROM pg_class WHERE oid = 'cognition_private.turn_supplies'::regclass"), { rls: true, o: 'postgres' });
    assert.equal(await count("SELECT count(*) FROM account_erasure_private.coverage_registry WHERE relation = 'cognition_private.turn_supplies' AND coverage = 'ACCOUNT_CASCADE'"), 1);
    assert.equal(await count("SELECT count(*) FROM pg_roles r WHERE r.rolname IN ('anon', 'authenticated', 'service_role') AND has_table_privilege(r.rolname, 'cognition_private.turn_supplies', 'SELECT')"), 0);
    assert.equal(await count(`SELECT count(*) FROM pg_roles r CROSS JOIN pg_proc p WHERE r.rolname IN ('anon', 'authenticated', 'service_role')
      AND p.pronamespace = 'cognition_private'::regnamespace AND has_function_privilege(r.rolname, p.oid, 'EXECUTE')`), 0);
    assert.equal(await count(`SELECT count(*) FROM pg_proc p WHERE p.proname = ANY ($1) AND has_function_privilege('service_role', p.oid, 'EXECUTE')
      AND NOT has_function_privilege('authenticated', p.oid, 'EXECUTE') AND NOT has_function_privilege('anon', p.oid, 'EXECUTE')`, [FUNCTIONS]), FUNCTIONS.length);
  });
  await section(report, 'P1 the other path', async () => {
    const other = await person();
    await activate(other);
    const s = await newSession(other);
    const t = await now(other, s);
    assert.deepEqual(await give(other, s, t), { state: 'OTHER_PATH' });
    assert.equal(await brought(other, t, { m: [randomUUID()] }), false);
    const u = await unifiedPerson();
    await assert.rejects(give(u, s, t), /FORBIDDEN/u);
  });
  await section(report, 'K1 beside its message, with its subject', placed);
  await section(report, 'K2 one subject, and what is not read yet', async () => {
    const { u, facts: [f, g] } = await knows();
    const s = await newSession(u);
    const [emerging, topic] = [randomUUID(), randomUUID()];
    const t1 = await said(u, s, 'بداية موضوع', 600);
    await brought(u, t1, { m: [f.id] });
    await focus(u, s, t1, 'EMERGING', emerging);
    const t2 = await said(u, s, 'بقى موضوع', 500);
    await focus(u, s, t2, 'THREAD', topic);
    await replica(() => q(`INSERT INTO public.conversation_thread_focus_bindings (binding_id, user_id, session_id, thread_id, emerging_focus_id, binding_kind, bound_cu_id, bound_sp, same_sp_event_sequence)
      SELECT gen_random_uuid(), $1, $2, $3, $4, 'ESTABLISHMENT', x.cu_id, x.session_position, 2 FROM public.conversation_live_focus_transitions x WHERE x.session_id = $2 AND x.to_ref = $3`, [u, s, topic, emerging]));
    const t3 = await said(u, s, 'لسه بتتقري', 5, { unread: true });
    await brought(u, t3, { m: [g.id] });
    assert.deepEqual((await give(u, s, await now(u, s))).inPlace.map((x) => x.said), ['بداية موضوع', 'لسه بتتقري']);
  });
  await section(report, 'K3 corrected and forgotten', async () => {
    const { u, facts: [f, g] } = await knows();
    const s = await newSession(u);
    const topic = randomUUID();
    const t1 = await said(u, s, `فاكر ${f.content}`, 700);
    await brought(u, t1, { m: [f.id, g.id] });
    await focus(u, s, t1, 'THREAD', topic);
    const t2 = await said(u, s, 'لأ غلط', 690);
    const c = await claim();
    const right = { old: f.id, id: randomUUID(), content: `تصحيح ${f.content.slice(0, 20)}` };
    assert.equal(await complete(c, { learned: [{ turnId: t2, command: command([], { correct: [right] }) }], topics: NO_TOPICS }), 'COMPLETED');
    let r = await give(u, s, await now(u, s));
    assert.deepEqual(r.replaced, [{ from: f.id, to: right.id }]);
    assert.ok(r.items.some((x) => x.id === right.id && x.content === right.content) && !r.items.some((x) => x.id === f.id));
    // a confirmed forgetting: the fact, and the words of the message that stood beside it
    const ask = await exchange(u, s, 'انسى الموضوع ده');
    assert.equal(await open(u, ask, 'FORGET', 'انسى الموضوع ده', [g.id]), 'OPENED');
    const yes = await turn(u, s, { content: 'أيوه', status: 'GENERATING' });
    await finalize(u, s, yes, { outcome: 'FORGOTTEN', target: g.id, answers: (await commandOf(ask)).id });
    r = await give(u, s, await now(u, s));
    assert.ok(!r.items.some((x) => x.id === g.id));
    assert.ok(r.inPlace.every((x) => !x.said.includes(f.content)), 'until its words are found, the whole message is withheld');
    assert.ok(!JSON.stringify(r).includes(g.content));
  });
  await section(report, 'E1 said in another conversation', async () => {
    const { u } = await knows();
    const [a, b] = [await newSession(u), await newSession(u)];
    await said(u, a, 'الاجتماع الاتنين', 900);
    await said(u, b, 'لأ الاجتماع التلات', 800, { reply: 'تمام' });
    await said(u, a, 'وبعدين', 700);
    const t = await now(u, a);
    let r = await give(u, a, t);
    assert.deepEqual(r.elsewhere, [{ user: 'لأ الاجتماع التلات', reply: 'تمام', after: 'الاجتماع الاتنين' }]);
    await said(u, b, 'كلام أحدث', 60, { unread: true, reply: '' });
    r = await give(u, a, t);
    assert.deepEqual(r.elsewhere.map((x) => [x.user, x.reply, x.after]), [['لأ الاجتماع التلات', 'تمام', 'الاجتماع الاتنين'], ['كلام أحدث', '', 'وبعدين']], 'and what is not read or answered yet');
    assert.deepEqual((await give(u, a, t, { elsewhere: 60 })).elsewhere.map((x) => x.user), ['كلام أحدث'], 'newest first, whole');
    assert.deepEqual((await give(u, a, t, { covered: false })).elsewhere, []);
    const ask = await exchange(u, b, 'انسى حكاية الاجتماع');
    await open(u, ask, 'FORGET', 'انسى حكاية الاجتماع', []);
    const yes = await turn(u, b, { content: 'أيوه', status: 'GENERATING' });
    const cmd = await commandOf(ask);
    await finalize(u, b, yes, { outcome: 'TARGET_NOT_FOUND', target: null, answers: cmd.id });
    r = await give(u, a, t);
    assert.ok(!JSON.stringify(r.elsewhere).includes('التلات'), 'a forgetting reaches the other conversation at once');
    const { u: v } = await knows();
    const [c1, c2] = [await newSession(v), await newSession(v)];
    await said(v, c1, 'اتعلمت', 900);
    const c = await claim();
    assert.equal(await complete(c, { topics: NO_TOPICS }), 'COMPLETED');
    assert.deepEqual((await give(v, c2, await now(v, c2))).elsewhere, [], 'learned: the knowledge carries it now');
  });
  await section(report, 'X1 contexts', async () => {
    const facts = [fact(), fact(), fact()];
    const topic = randomUUID();
    const [work, home, alone] = [context('الشغل', [memory(facts[0].id)]), context('البيت', [memory(facts[1].id)]), context('السفر', [memory(facts[2].id)])];
    const { u } = await knows(facts, { contexts: [work, home, alone] });
    await q("INSERT INTO cognition_private.living_context_links (context_id, user_id, kind, item_id) VALUES ($1, $2, 'THREAD', $3)", [work.id, u, topic]);
    const s = await newSession(u);
    const t1 = await said(u, s, 'عن الشغل', 600);
    await focus(u, s, t1, 'THREAD', topic);
    let t = await now(u, s);
    let r = await give(u, s, t);
    assert.deepEqual(r.contexts.map((x) => [x.name, x.wanted]), [['الشغل', true]], 'the live topic\'s own, and nothing else');
    r = await give(u, s, t, { terms: ['اصطناعي'] });
    assert.equal(r.contexts[0].id, work.id);
    assert.deepEqual(new Set(r.contexts.map((x) => x.name)), new Set(['الشغل', 'البيت', 'السفر']), 'what was found brings what it belongs to');
    assert.deepEqual((await give(u, s, t, { covered: false })).contexts, []);
    await brought(u, t1, { c: [home.id] });
    r = await give(u, s, t);
    assert.deepEqual(r.contexts.map((x) => [x.name, x.wanted]), [['الشغل', true], ['البيت', false]], 'one in place is given, not brought again');
    await q("UPDATE public.memory_retrieval_profiles SET temporal = 'PAST', ended_at = clock_timestamp(), ended_execution_id = (SELECT id FROM public.post_response_intelligence_executions WHERE user_id = $2 LIMIT 1) WHERE memory_id = $1", [facts[0].id, u]);
    assert.deepEqual((await give(u, s, t)).contexts.map((x) => x.name), ['البيت'], 'one whose basis changed says nothing until it is described again');
  });
  await section(report, 'O1 the note', async () => {
    const u = await unifiedPerson();
    await only(u);
    const s = await newSession(u);
    const t0 = await said(u, s, 'كلام', 900);
    const early = await now(u, s);
    assert.deepEqual((await give(u, s, early)).note, []);
    await q("UPDATE public.conversation_turns SET status = 'CANCELLED' WHERE id = $1", [early]);
    const f = fact();
    const c = await claim();
    assert.equal(await complete(c, { learned: [{ turnId: t0, command: command([f]) }], note: [{ sentence: 'هو مستني رد.', memoryIds: [f.id], readingIds: [] }], topics: NO_TOPICS }), 'COMPLETED');
    const t = await now(u, s);
    assert.deepEqual((await give(u, s, t)).note.map((x) => x.sentence), ['هو مستني رد.']);
    assert.deepEqual((await give(u, s, t, { covered: false })).note, []);
    await q("UPDATE cognition_private.reflections SET state = 'CLAIMED', topics = NULL WHERE user_id = $1", [u]);
    assert.deepEqual((await give(u, s, t)).note, [], 'before a first reflection: what the Picture says (nothing here)');
  });
  await section(report, 'R1 the record', async () => {
    const { u, facts: [f, g] } = await knows();
    const stranger = await unifiedPerson();
    const s = await newSession(u);
    const t = await said(u, s, 'كلام', 60);
    assert.equal(await brought(stranger, t, { m: [f.id] }), false);
    await assert.rejects(brought(u, t, {}), /COGNITION_REQUEST_INVALID/u);
    assert.equal(await brought(u, t, { m: [f.id] }), true);
    assert.equal(await brought(u, t, { m: [g.id] }), true);
    assert.deepEqual((await one('SELECT memory_ids FROM cognition_private.turn_supplies WHERE turn_id = $1', [t])).memory_ids, [g.id]);
    // an id that is not this person's is never given back
    const { facts: [theirs] } = await knows();
    await only(u);
    await brought(u, t, { m: [theirs.id] });
    assert.ok(!(await give(u, s, await now(u, s))).items.some((x) => x.id === theirs.id));
    await erase();
    assert.equal(await count('SELECT count(*) FROM cognition_private.turn_supplies WHERE user_id = $1', [u]), 0);
  });
  await section(report, 'N1 negative control: no live focus', async () => {
    const def = (await one("SELECT pg_get_functiondef('cognition_private.exchange_focus_v1(uuid,uuid)'::regprocedure) AS d")).d;
    await q(def.replace('coalesce((SELECT b.thread_id', 'coalesce(p_session_id, (SELECT b.thread_id'));
    await assert.rejects(placed(), /the subject changed/u);
    await q(def);
  });
}
runVerifier('0300', async (setStage) => {
  await a.connect();
  await q("SET lock_timeout = '20s'");
  await q("SET statement_timeout = '120s'");
  const report = createScenarioReport('0300', { query: q, restore: async () => { await q('ROLLBACK').catch(() => undefined); await q('RESET ROLE').catch(() => undefined); } });
  setStage('scenarios'); await scenarios(report);
  assert.equal(await count('SELECT 1'), 1);
  report.print();
  report.assertAllPassed();
}, async () => {
  try { await q('ROLLBACK').catch(() => undefined); await q('RESET ROLE').catch(() => undefined); await erase(); } finally { await a.end().catch(() => undefined); }
});
