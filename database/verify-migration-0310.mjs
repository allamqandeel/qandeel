// Real-PostgreSQL verifier for migration 0310 (ISR-01 ARC 2, QAN-BL-INTEL-49): a confirmed forgetting reaches what is stored. Synthetic data only.
// The reading that finds the matter is played here by `luna`: she names only what she was GIVEN, so a reading that is not given a fact cannot name it.
//   C0  catalogue: default-deny; one naming function
//   K1  the failure as it happened: asked in a later conversation, the question pointing at no stored fact; found before the yes. With the yes the
//       fact is deleted and barred, its older message is withheld, no door gives it (reply, by identity, Read, by meaning, Reflect), nor a Reading
//       that rests on it, an intention or a context of it; what the person kept is given as before
//   K2  the yes comes before the finding: until then nothing known or said before is supplied, no intention is ended for it, and a try that failed
//       changes nothing; once found only the matter is gone
//   K3  said in an older learned conversation and stored as no fact: its words are withheld there
//   K4  retried and interrupted: a lost worker, a second naming, a second yes; one deletion. A no, an unknown fact, somebody else's fact: none
//   K5  the question did point at one fact: another one that says the same matter goes too, and one from the same message about something else stays
//   K6  a fact corrected between the finding and the yes is the same fact
//   K7  given: never a deleted conversation or fact, nor what was forgotten before, nor without permission; what the budget leaves out of the added
//       reading is not withheld for that
//   K8  history: the conversation reads as it was said; the forgetting is reported only once it is recorded
//   N1  NEGATIVE CONTROL: with the reading given what it was given before, K1 ends with the fact ACTIVE and supplied
//   N2  NEGATIVE CONTROL: without the hold, K2 supplies the fact between the yes and the finding
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createScenarioReport } from './verifier-scenarios.mjs';
import { runVerifier } from './public-runtime-verifier-support.mjs';
import { a, capture, commandOf, continuity, control, count, erase, exchange, fact, finalize, newSession, one, open, q, replica, replyKnowledge, rows, section, server, statusOf, turn, unifiedPerson, withdraw } from './unified-verifier-support.mjs';
import { claim as claimReflection, command, complete, context, contextsOf, material, memory, only, said } from './reflection-verifier-support.mjs';
import { reading, reflect, state, want, world } from './initiative-verifier-support.mjs';

const MARK = '[removed at their request]';
const claim = async (u, budget = 48_000, run = server) => (await run('SELECT public.server_claim_forget_scope_v1(NULL, $1, $2) AS s', [u, budget]))[0].s;
const name = async (scope, words, ids = [], run = server) => (await run('SELECT public.server_name_forgotten_words_v1($1, $2, $3::uuid[], $4::jsonb, $5::uuid[]) AS r', [scope.scopeId, scope.userId, scope.originTurnIds, JSON.stringify(words), ids]))[0].r;
const withheld = async (u, s) => new Map((await server('SELECT * FROM public.server_withheld_words_v1($1, $2)', [u, s])).map((r) => [r.turn_id, r.words]));
const learned = (u, s, turns) => q('INSERT INTO cognition_private.learned_turns (turn_id, user_id, session_id) SELECT x, $2, $3 FROM unnest($1::uuid[]) x ON CONFLICT DO NOTHING', [turns, u, s]);
const marks = (u) => count("SELECT count(*) FROM cognition_private.suppression_marks WHERE user_id = $1 AND subject_kind = 'MEMORY'", [u]);
const again = (scope) => q("UPDATE cognition_private.forget_scopes SET retry_at = '-infinity' WHERE id = $1", [scope.scopeId]);

/** She names, whole, the messages of the matter and the facts that are it - of those she was given. */
const luna = (scope, turns, memories) => [
  scope.turns.filter((t) => t.turnId === scope.requestTurnId || turns.includes(t.turnId)).map((t) => ({ turnId: t.turnId, start: 0, end: Array.from(t.content).length })),
  (scope.facts ?? []).map((f) => f.memoryId).filter((id) => memories.includes(id))];
/** Asked for in words, the question pointing at `candidates` (none: at an understanding, or at nothing stored). */
async function ask(u, s, candidates = []) {
  const t = await exchange(u, s, 'انسى الحكاية دي خالص');
  assert.equal(await open(u, t, 'FORGET', 'انسى الحكاية دي خالص', candidates), 'OPENED');
  return t;
}
async function yes(u, s, asked, target = null, retried = null) {
  const t = retried ?? await turn(u, s, { content: 'أيوه', status: 'GENERATING' });
  const outcome = target ? 'FORGOTTEN' : 'TARGET_NOT_FOUND';
  assert.equal((await finalize(u, s, t, { outcome, target, answers: (await commandOf(asked)).id }))[0].outcome, outcome);
  return t;
}
/** Which of these Memories each door gives: a reply that asks for them by identity, Read, by meaning, and what the background is shown. */
async function given(u, ids, run = server) {
  const mine = (text) => ids.filter((id) => text.includes(id));
  return {
    reply: mine(run === server ? await replyKnowledge(u, ids) : JSON.stringify((await run("SELECT public.server_personal_reply_knowledge_v1($1, true, '{}', NULL, NULL, NULL, $2::uuid[], '{}', '{}', '{}', NULL) AS k", [u, ids]))[0].k)),
    read: mine(JSON.stringify(await run("SELECT subject_id AS id FROM public.server_cognition_read_filter_v1($1, 'MEMORY', $2::uuid[])", [u, ids]))),
    meaning: mine(JSON.stringify(await rows("SELECT item_id AS id FROM cognition_private.unbarred_knowledge_items_v1($1) WHERE item_kind = 'MEMORY_ITEM'", [u]))),
  };
}
const every = (ids) => ({ reply: ids, read: ids, meaning: ids });
/** Two things told and learned in an older conversation, and a new one in which the first is asked to be forgotten. */
async function scene() {
  const x = await world();
  await learned(x.u, x.s, [x.t1, x.t2]);
  return { ...x, now: await newSession(x.u) };
}

async function scenarios(report) {
  await section(report, 'C0 catalogue', async () => {
    assert.equal(await count(`SELECT count(*) FROM pg_roles r CROSS JOIN pg_proc p WHERE r.rolname IN ('anon', 'authenticated', 'service_role')
      AND p.pronamespace = 'cognition_private'::regnamespace AND has_function_privilege(r.rolname, p.oid, 'EXECUTE')`), 0);
    assert.deepEqual(await rows(`SELECT pg_get_function_identity_arguments(p.oid) AS args, has_function_privilege('service_role', p.oid, 'EXECUTE') AS service,
      has_function_privilege('authenticated', p.oid, 'EXECUTE') OR has_function_privilege('anon', p.oid, 'EXECUTE') AS app FROM pg_proc p WHERE p.proname = 'server_name_forgotten_words_v1'`),
    [{ args: 'p_scope_id uuid, p_user_id uuid, p_origin_turn_ids uuid[], p_words jsonb, p_memory_ids uuid[]', service: true, app: false }]);
  });

  await section(report, 'K1 the question pointed at no stored fact, and the fact is forgotten all the same', async () => {
    const x = await scene();
    const [rests, apart] = [await reading(x.u, [x.m1, x.m2]), await reading(x.u, [x.m2])];
    const [mine, theirs] = [await want({ memoryIds: [x.m1.id] }), await want({ memoryIds: [x.m2.id] })];
    await reflect(x, { form: [mine, theirs] }, { more: () => ({ contexts: [context('الحكاية', [memory(x.m1.id)]), context('الدراسة', [memory(x.m2.id)])] }) });
    assert.deepEqual(await given(x.u, [x.m1.id, x.m2.id]), every([x.m1.id, x.m2.id]), 'both are known before');
    const asked = await ask(x.u, x.now);
    const scope = await claim(x.u);
    assert.equal(scope.confirmed, false);
    assert.deepEqual(scope.originTurnIds, []);
    assert.ok(scope.turns.some((t) => t.turnId === x.t1), 'the older message is given, though it was learned');
    assert.deepEqual(new Set(scope.facts.map((f) => f.memoryId)), new Set([x.m1.id, x.m2.id]), 'and what is stored');
    assert.deepEqual(scope.unread, []);
    assert.equal(await name(scope, ...luna(scope, [x.t1], [x.m1.id])), 'NAMED');
    assert.equal(await statusOf(x.m1.id), 'ACTIVE', 'nothing is forgotten before the yes');
    assert.deepEqual(await given(x.u, [x.m1.id, x.m2.id]), every([x.m1.id, x.m2.id]));
    await yes(x.u, x.now, asked);
    assert.equal(await statusOf(x.m1.id), 'DELETED');
    assert.equal(await count("SELECT count(*) FROM cognition_private.suppression_marks WHERE user_id = $1 AND subject_kind = 'MEMORY' AND subject_id = $2", [x.u, x.m1.id]), 1, 'with its bar');
    assert.equal(await count("SELECT count(*) FROM cognition_private.erasure_runs WHERE user_id = $1 AND subject_id = $2 AND origin = 'OWNER_DELETION'", [x.u, x.m1.id]), 1, 'and its erasure');
    assert.deepEqual(await given(x.u, [x.m1.id, x.m2.id]), every([x.m2.id]), 'at once, at every door; the other one stays');
    assert.deepEqual((await server("SELECT subject_id AS id FROM public.server_cognition_suppression_filter_v1($1, 'MEMORY', $2::uuid[])", [x.u, [x.m1.id, x.m2.id]])).map((r) => r.id), [x.m2.id], 'nor does their own list show it');
    assert.deepEqual((await server("SELECT subject_id AS id FROM public.server_cognition_read_filter_v1($1, 'READING', $2::uuid[])", [x.u, [rests, apart]])).map((r) => r.id), [apart], 'the Reading that rests on it goes with it');
    const there = await withheld(x.u, x.s);
    assert.deepEqual([there.get(x.t1), there.has(x.t2)], [MARK, false], 'its older words are withheld, the others are not');
    assert.deepEqual([(await state(mine.id)).slice(0, 2), (await state(theirs.id))[0]], [['WITHDRAWN', 'SOURCE_LOST'], 'WAITING']);
    const contexts = JSON.stringify(await contextsOf(x.u));
    assert.ok(!contexts.includes(x.m1.id) && !contexts.includes('الحكاية') && contexts.includes('الدراسة'));
    const s = await newSession(x.u);
    await said(x.u, s, 'كلام جديد بعدها', 600); await only(x.u);
    const c = await claimReflection();
    const before = JSON.stringify(await material(c));
    assert.ok(!before.includes(x.m1.id) && !before.includes(x.m1.content) && !before.includes(rests) && before.includes(x.m2.id), 'Reflect is not given it either');
    assert.equal(await complete(c), 'COMPLETED');
  });

  await section(report, 'K2 the yes came first: all is held until the matter is found, then only the matter is gone', async () => {
    const x = await scene();
    const [mine, theirs] = [await want({ memoryIds: [x.m1.id] }), await want({ memoryIds: [x.m2.id] })];
    await reflect(x, { form: [mine, theirs] });
    const asked = await ask(x.u, x.now);
    await yes(x.u, x.now, asked);
    const held = async () => {
      assert.deepEqual(await given(x.u, [x.m1.id, x.m2.id]), every([]), 'what the matter is has not been found: nothing known is supplied');
      const there = await withheld(x.u, x.s);
      assert.deepEqual([there.get(x.t1), there.get(x.t2)], [MARK, MARK]);
    };
    await held();
    assert.deepEqual([await statusOf(x.m1.id), await statusOf(x.m2.id)], ['ACTIVE', 'ACTIVE'], 'held, not deleted');
    assert.deepEqual([(await state(mine.id))[0], (await state(theirs.id))[0]], ['WAITING', 'WAITING'], 'no intention is ended by a hold');
    const later = await exchange(x.u, x.now, 'كلام بعدها');
    assert.equal((await withheld(x.u, x.now)).has(later), false, 'what is said afterwards is never held');
    const lost = await claim(x.u); // its worker never answers
    assert.ok(lost.confirmed && lost.facts.length === 2);
    await held();
    await again(lost);
    const scope = await claim(x.u);
    assert.equal(await name(scope, ...luna(scope, [x.t1], [x.m1.id])), 'NAMED');
    assert.deepEqual([await statusOf(x.m1.id), await statusOf(x.m2.id)], ['DELETED', 'ACTIVE']);
    assert.deepEqual(await given(x.u, [x.m1.id, x.m2.id]), every([x.m2.id]), 'the rest is back');
    const there = await withheld(x.u, x.s);
    assert.deepEqual([there.get(x.t1), there.has(x.t2)], [MARK, false]);
    assert.deepEqual([(await state(mine.id))[0], (await state(theirs.id))[0]], ['WITHDRAWN', 'WAITING']);
  });

  await section(report, 'K3 said in an older conversation and stored as no fact', async () => {
    const x = await scene();
    const only1 = await exchange(x.u, x.s, 'حكاية اتقالت وما اتخزنتش');
    await learned(x.u, x.s, [only1]);
    const asked = await ask(x.u, x.now);
    const scope = await claim(x.u);
    await name(scope, ...luna(scope, [only1], []));
    await yes(x.u, x.now, asked);
    assert.equal((await withheld(x.u, x.s)).get(only1), MARK);
    assert.deepEqual(await given(x.u, [x.m1.id, x.m2.id]), every([x.m1.id, x.m2.id]), 'and nothing else is lost');
  });

  await section(report, 'K4 retried, interrupted, refused', async () => {
    const x = await scene();
    const asked = await ask(x.u, x.now);
    const lost = await claim(x.u);
    assert.equal(await claim(x.u), null, 'one worker at a time');
    await again(lost);
    const scope = await claim(x.u);
    const answer = luna(scope, [x.t1], [x.m1.id]);
    const [words, ids] = answer;
    assert.equal(await name(scope, words, [...ids, randomUUID(), (await scene()).m1.id]), 'NAMED', 'a fact that is not theirs is no fact');
    assert.equal(await name(lost, words, [x.m2.id]), 'NO_OP', 'the worker that was given up on comes back too late');
    const confirmed = await yes(x.u, x.now, asked);
    await assert.rejects(finalize(x.u, x.now, confirmed, { outcome: 'TARGET_NOT_FOUND', answers: (await commandOf(asked)).id }).then((r) => { if (!r.length) throw new Error('nothing'); throw new Error(r[0].outcome === 'TARGET_NOT_FOUND' ? 'the same answer' : r[0].outcome); }));
    assert.deepEqual([await statusOf(x.m1.id), await statusOf(x.m2.id), await marks(x.u)], ['DELETED', 'ACTIVE', 1], 'deleted once');
    assert.equal(await claim(x.u), null, 'nothing waits');
    // The finding and the yes at once: whichever lands last deletes.
    const y = await scene();
    const now = await ask(y.u, y.now);
    const taken = await claim(y.u);
    await yes(y.u, y.now, now);
    assert.equal(await name(taken, ...luna(taken, [y.t1], [y.m1.id])), 'NAMED');
    assert.equal(await statusOf(y.m1.id), 'DELETED');
    // No.
    const z = await scene();
    const question = await ask(z.u, z.now);
    const found = await claim(z.u);
    await name(found, ...luna(found, [z.t1], [z.m1.id]));
    const no = await turn(z.u, z.now, { content: 'لا', status: 'GENERATING' });
    await finalize(z.u, z.now, no, { outcome: 'CLARIFICATION_DECLINED', answers: (await commandOf(question)).id });
    assert.deepEqual([await statusOf(z.m1.id), (await withheld(z.u, z.s)).size], ['ACTIVE', 0]);
  });

  await section(report, 'K5 the question pointed at one fact of the matter', async () => {
    const u = await unifiedPerson(); await only(u);
    const [s, now] = [await newSession(u), await newSession(u)];
    const [matter, beside] = ['المطعم القديم وصاحبه', 'وكمان بتعلم السباحة'];
    const t = await exchange(u, s, `${matter} ${beside}`);
    const [target, same, other] = [fact(), fact(), fact()];
    await capture(u, s, t, [target, same, other]); await learned(u, s, [t]);
    const asked = await ask(u, now, [target.id]);
    const scope = await claim(u);
    await name(scope, [{ turnId: asked, start: 0, end: 5 }, { turnId: t, start: 0, end: Array.from(matter).length }], [target.id, same.id]);
    await yes(u, now, asked, target.id);
    assert.deepEqual([await statusOf(target.id), await statusOf(same.id), await statusOf(other.id)], ['DELETED', 'DELETED', 'ACTIVE']);
    assert.deepEqual(await given(u, [target.id, same.id, other.id]), every([other.id]));
    assert.equal((await withheld(u, s)).get(t), `${MARK} ${beside}`, 'and what stands beside it in the message stays');
  });

  await section(report, 'K6 corrected between the finding and the yes', async () => {
    const x = await scene();
    const asked = await ask(x.u, x.now);
    const scope = await claim(x.u);
    await name(scope, ...luna(scope, [x.t1], [x.m1.id]));
    const newer = fact();
    await capture(x.u, x.s, await exchange(x.u, x.s, 'لا، غيرها'), [], [{ old: x.m1.id, id: newer.id, content: newer.content }]);
    await yes(x.u, x.now, asked);
    assert.equal(await statusOf(newer.id), 'DELETED');
    assert.deepEqual(await given(x.u, [x.m1.id, newer.id, x.m2.id]), every([x.m2.id]));
  });

  await section(report, 'K7 what the reading is given', async () => {
    const x = await scene();
    const gone = await newSession(x.u);
    const deleted = await exchange(x.u, gone, 'محادثة اتمسحت'); await learned(x.u, gone, [deleted]);
    assert.equal((await server("SELECT outcome FROM public.server_delete_my_cognitive_subject_v1($1, $2, 'SESSION', $3)", [x.u, randomUUID(), gone]))[0].outcome, 'DELETED');
    const first = await ask(x.u, x.now);
    const one1 = await claim(x.u);
    assert.ok(!one1.turns.some((t) => t.turnId === deleted), 'not a deleted conversation');
    await name(one1, ...luna(one1, [x.t1], [x.m1.id]));
    await yes(x.u, x.now, first);
    const second = await ask(x.u, x.now);
    const two = await claim(x.u);
    assert.deepEqual(two.facts.map((f) => f.memoryId), [x.m2.id], 'not what was forgotten before');
    assert.equal(two.turns.find((t) => t.turnId === x.t1).shown, MARK, 'nor its words');
    await name(two, ...luna(two, [], []));
    await yes(x.u, x.now, second);
    // The budget: what must be read is withheld whole when it does not fit; the added reading is only left out.
    const y = await scene();
    const long = 'كلمة '.repeat(2_000).trim();
    const old = await exchange(y.u, y.s, long); await learned(y.u, y.s, [old]);
    await ask(y.u, y.now);
    const small = await claim(y.u, 1024);
    assert.ok(!small.turns.some((t) => t.turnId === old) && !small.unread.includes(old));
    assert.ok(small.facts.some((f) => f.memoryId === y.m1.id), 'what is stored comes before earlier conversations');
    const z = await scene();
    const here = await exchange(z.u, z.now, long);
    await ask(z.u, z.now);
    assert.ok((await claim(z.u, 1024)).unread.includes(here));
    const w = await scene();
    await ask(w.u, w.now);
    await withdraw(w.u);
    const without = await claim(w.u);
    assert.ok(without === null || (without.facts.length === 0 && !without.turns.some((t) => t.turnId === w.t1)), 'nothing is added without permission');
  });

  await section(report, 'K8 what was said stands, and what is reported was done', async () => {
    const x = await scene();
    const told = (await one('SELECT content FROM public.conversation_turns WHERE id = $1', [x.t1])).content;
    const asked = await ask(x.u, x.now);
    assert.deepEqual((await continuity(x.u, x.now)).outcomes, [], 'asked is not done');
    const scope = await claim(x.u);
    await name(scope, ...luna(scope, [x.t1], [x.m1.id]));
    await yes(x.u, x.now, asked);
    assert.deepEqual((await continuity(x.u, x.now)).outcomes, [{ outcome: 'FORGOTTEN' }]);
    assert.deepEqual((await one('SELECT content, status FROM public.conversation_turns WHERE id = $1', [x.t1])), { content: told, status: 'COMPLETED' });
    // A deletion that cannot be bound takes the yes with it: the person is told nothing.
    const y = await scene();
    const again1 = await ask(y.u, y.now);
    const found = await claim(y.u);
    await name(found, ...luna(found, [y.t1], [y.m1.id]));
    await q("CREATE FUNCTION pg_temp.refuse() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'REFUSED'; END$$");
    await q("CREATE TRIGGER refuse BEFORE INSERT ON cognition_private.suppression_marks FOR EACH ROW WHEN (NEW.subject_kind = 'MEMORY') EXECUTE FUNCTION pg_temp.refuse()");
    const said1 = await turn(y.u, y.now, { content: 'أيوه', status: 'GENERATING' });
    try { await assert.rejects(yes(y.u, y.now, again1, null, said1), /REFUSED/u); } finally { await q('DROP TRIGGER refuse ON cognition_private.suppression_marks'); }
    assert.equal(await statusOf(y.m1.id), 'ACTIVE');
    assert.deepEqual((await continuity(y.u, y.now)).outcomes, [], 'no yes, no word of it');
    await yes(y.u, y.now, again1, null, said1);
    assert.equal(await statusOf(y.m1.id), 'DELETED', 'and the next try does it');
  });

  await section(report, 'N1 NEGATIVE CONTROL: the reading as it was given before', async () => {
    const x = await scene();
    const asked = await ask(x.u, x.now);
    await control(async () => {
      const def = (await one("SELECT pg_get_functiondef('public.server_claim_forget_scope_v1(uuid,uuid,integer)'::regprocedure) AS d")).d;
      const before = def.replace('WHERE v_permitted AND m.user_id', 'WHERE false AND m.user_id').replace('WHERE s.must OR (v_permitted AND', 'WHERE s.must OR (false AND');
      assert.notEqual(before, def);
      await q(before);
      const run = async (sql, v) => (await q(sql, v)).rows;
      const scope = await claim(x.u, 48_000, run);
      assert.ok(!scope.turns.some((t) => t.turnId === x.t1) && scope.facts.length === 0);
      await name(scope, ...luna(scope, [x.t1], [x.m1.id]), run);
      const t = await turn(x.u, x.now, { content: 'أيوه', status: 'GENERATING' });
      await q('SET CONSTRAINTS ALL IMMEDIATE');
      const told = (await run('SELECT * FROM public.server_finalize_memory_control_turn_v2($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23)',
        [x.now, x.u, t, randomUUID(), 'FORGET', 'TARGET_NOT_FOUND', null, null, null, null, null, null, null, [], (await commandOf(asked)).id, null, null, 'reply:FORGOTTEN', 'reply:TARGET_CHANGED', null, randomUUID(), null, null]))[0];
      assert.equal(told.assistant_turn?.content ?? told.finalized_assistant_turn?.content ?? Object.values(told).at(-1)?.content, 'reply:FORGOTTEN', 'the person is told');
      assert.equal(await statusOf(x.m1.id), 'ACTIVE', 'and the fact is there');
      assert.deepEqual(await given(x.u, [x.m1.id], run), every([x.m1.id]), 'and is given again');
    });
  });

  await section(report, 'N2 NEGATIVE CONTROL: without the hold', async () => {
    const x = await scene();
    await yes(x.u, x.now, await ask(x.u, x.now));
    await control(async () => {
      await q('CREATE OR REPLACE FUNCTION cognition_private.withheld_memories_v1(p_user_id uuid) RETURNS uuid[] LANGUAGE sql STABLE AS $$ SELECT cognition_private.memories_of_found_words_v1(p_user_id) $$');
      assert.deepEqual(await given(x.u, [x.m1.id], async (sql, v) => (await q(sql, v)).rows), every([x.m1.id]));
    });
  });
}

runVerifier('0310', async (setStage) => {
  await a.connect();
  await q("SET lock_timeout = '20s'");
  await q("SET statement_timeout = '120s'");
  const report = createScenarioReport('0310', { query: q, restore: async () => { await q('ROLLBACK').catch(() => undefined); await q('RESET ROLE').catch(() => undefined); } });
  setStage('scenarios'); await scenarios(report);
  setStage('account'); await section(report, 'Z1 the account erasure leaves nothing', async () => { await erase(); assert.equal(await count('SELECT count(*) FROM cognition_private.forget_scopes'), 0); });
  report.print();
  report.assertAllPassed();
}, async () => {
  try { await q('ROLLBACK').catch(() => undefined); await q('RESET ROLE').catch(() => undefined); await erase(); } finally { await a.end().catch(() => undefined); }
});
