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
//       reading stays withheld
//   K8  history: the conversation reads as it was said; the forgetting is reported only once it is recorded
//   A1-A9 option A+ (PO, 2026-12-26): read in parts, each item once, what is stored first; what was read is settled at once and what was not stays
//       held, whatever time goes by or tries fail; bounded tries, a durable unfinished state and its ways back; told truthfully before and after;
//       learning and intentions go on with what is not held; understandings, names and intentions too; older conversations; ownership, permission
//   B1  one rule for every yes: it came first and was about ONE stored fact. That fact goes with it; everything else said or known before is held at
//       every door until it was read - after five failures, every later try and 400 days - then the matter goes and the rest is given again; what
//       the person is told follows it
//   B2  the same when the person named the fact themselves and no question was asked
//   N4  NEGATIVE CONTROL: with the hold only where the yes was about no stored fact, B1 gives the other fact of the matter and its message
//   N1  NEGATIVE CONTROL: with the reading given what it was given before, K1 ends with the fact ACTIVE and supplied
//   N3  NEGATIVE CONTROL: with stored facts given only what room is left, the fact is never read and is given again (A2, A3 hold two more)
//   N2  NEGATIVE CONTROL: without the hold, K2 supplies the fact between the yes and the finding
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createScenarioReport } from './verifier-scenarios.mjs';
import { runVerifier } from './public-runtime-verifier-support.mjs';
import { a, capture, commandOf, continuity, control, count, erase, exchange, fact, finalize, newSession, one, open, q, replica, replyKnowledge, rows, section, server, statusOf, turn, unifiedPerson, withdraw } from './unified-verifier-support.mjs';
import { claim as claimReflection, command, complete, context, contextsOf, material, memory, only, said } from './reflection-verifier-support.mjs';
import { reading, reflect, state, want, world } from './initiative-verifier-support.mjs';
import { holder0329 } from './r3-0329-anchor.mjs'; // R3 WP4-B (0329, declared: one shared body for one message or many)

const MARK = '[removed at their request]';
const claim = async (u, budget = 48_000, run = server) => (await run('SELECT public.server_claim_forget_scope_v1(NULL, $1, $2) AS s', [u, budget]))[0].s;
const name = async (scope, words, ids = [], run = server) => (await run('SELECT public.server_name_forgotten_words_v1($1, $2, $3::uuid[], $4::jsonb, $5::uuid[], $6) AS r', [scope.scopeId, scope.userId, scope.originTurnIds, JSON.stringify(words), ids, scope.attempt]))[0].r;
const withheld = async (u, s) => new Map((await server('SELECT * FROM public.server_withheld_words_v1($1, $2)', [u, s])).map((r) => [r.turn_id, r.words]));
const learned = (u, s, turns) => q('INSERT INTO cognition_private.learned_turns (turn_id, user_id, session_id) SELECT x, $2, $3 FROM unnest($1::uuid[]) x ON CONFLICT DO NOTHING', [turns, u, s]);
const marks = (u) => count("SELECT count(*) FROM cognition_private.suppression_marks WHERE user_id = $1 AND subject_kind = 'MEMORY'", [u]);
const facts = (scope) => scope.kept.filter((i) => i.kind === 'MEMORY').map((i) => i.id);
const stateOf = async (u, asked) => (await server('SELECT public.server_forgetting_state_v1($1, $2) AS s', [u, (await commandOf(asked)).id]))[0].s;
const scopeOf = (scope) => one('SELECT * FROM cognition_private.forget_scopes WHERE id = $1', [scope.scopeId ?? scope]);
/** Time goes by for this person's forgettings: the instant of their next try. */
const later = (u, by) => q(`UPDATE cognition_private.forget_scopes SET retry_at = CASE WHEN isfinite(retry_at) THEN retry_at - $2::interval ELSE retry_at END WHERE user_id = $1`, [u, by]);
/** Her readings until it is finished; how many parts it took. */
async function finish(u, turns, ids, budget) {
  for (let n = 1; n < 40; n += 1) {
    const scope = await claim(u, budget);
    assert.ok(scope, 'there is a part to read');
    const r = await name(scope, ...luna(scope, turns, ids));
    if (r === 'NAMED') return n;
    assert.equal(r, 'MORE');
  }
  throw new Error('never finished');
}
/** Is a forgetting what holds this intention? (Quiet hours off: a hold names only the reason that lasts longest.) */
const waitsFor = async (u, id) => {
  await q('UPDATE public.activity_preferences SET quiet_hours_enabled = false WHERE user_id = $1', [u]);
  return (await rows('SELECT h.code FROM cognition_private.initiatives i CROSS JOIN LATERAL cognition_private.initiative_hold_v1(i, true) h WHERE i.id = $1', [id]))[0]?.code === 'FORGETTING';
};
/** Five tries in a row that brought nothing. */
async function fail(u, budget) {
  let last = null;
  for (let n = 1; n <= 5; n += 1) {
    const scope = await claim(u, budget); assert.ok(scope, `try ${n}`); last = scope;
    assert.equal(await claim(u, budget), null, 'a pause after each');
    await later(u, n < 5 ? '9 minutes' : '0');
  }
  return last;
}
const again = (scope) => q("UPDATE cognition_private.forget_scopes SET retry_at = '-infinity' WHERE id = $1", [scope.scopeId]);

/** She names, whole, the messages of the matter and the facts that are it - of those she was given. */
const luna = (scope, turns, memories) => [
  scope.turns.filter((t) => t.turnId === scope.requestTurnId || turns.includes(t.turnId)).map((t) => ({ turnId: t.turnId, start: 0, end: Array.from(t.content).length })),
  (scope.kept ?? []).map((f) => f.id).filter((id) => memories.includes(id))];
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

/** The yes about ONE stored fact (m1) came before anything was read. m2 is the same matter, kept apart; m3 is about something else. */
async function pointed(asks = true) {
  const x = await scene();
  const t3 = await exchange(x.u, x.s, 'وكمان بتعلم السباحة'); const m3 = fact();
  await capture(x.u, x.s, t3, [m3]); await learned(x.u, x.s, [t3]);
  const [rests, apart] = [await reading(x.u, [x.m2]), await reading(x.u, [m3])];
  const [mine, theirs] = [await want({ memoryIds: [x.m2.id] }), await want({ memoryIds: [m3.id] })];
  await reflect(x, { form: [mine, theirs] }, { more: () => ({ contexts: [context('اسم الحكاية', [memory(x.m2.id)]), context('السباحة', [memory(m3.id)])] }) });
  let asked = null;
  if (asks) { asked = await ask(x.u, x.now, [x.m1.id]); await yes(x.u, x.now, asked, x.m1.id); }
  else {
    await exchange(x.u, x.now, 'كلام عادي');
    const t = await turn(x.u, x.now, { content: 'انسى الحكاية', status: 'GENERATING' });
    assert.equal((await finalize(x.u, x.now, t, { outcome: 'FORGOTTEN', target: x.m1.id }))[0].outcome, 'FORGOTTEN'); asked = t;
  }
  return { ...x, t3, m3, rests, apart, mine, theirs, asked };
}
/** What of the other fact of the matter, and of the one beside it, each surface gives: the doors, messages, Readings, names, intentions. */
async function surfaces(x, run = server) {
  const readings = (await run("SELECT subject_id AS id FROM public.server_cognition_read_filter_v1($1, 'READING', $2::uuid[])", [x.u, [x.rests, x.apart]])).map((r) => r.id);
  const messages = new Map((await run('SELECT * FROM public.server_withheld_words_v1($1, $2)', [x.u, x.s])).map((r) => [r.turn_id, r.words]));
  const names = (await contextsOf(x.u)).map((c) => c.name);
  const holds = async (i) => (await rows('SELECT cognition_private.initiative_held_v1(i) AS h FROM cognition_private.initiatives i WHERE i.id = $1', [i.id]))[0].h;
  const of = async (m, r, t, n, i) => ({ doors: await given(x.u, [m.id], run), reading: readings.includes(r), message: messages.get(t) !== MARK, name: names.includes(n), intention: !await holds(i) });
  return [await of(x.m2, x.rests, x.t2, 'اسم الحكاية', x.mine), await of(x.m3, x.apart, x.t3, 'السباحة', x.theirs)];
}
const NOTHING = { doors: every([]), reading: false, message: false, name: false, intention: false };
const ALL = (m) => ({ doors: every([m.id]), reading: true, message: true, name: true, intention: true });

async function scenarios(report) {
  await section(report, 'C0 catalogue', async () => {
    assert.equal(await count(`SELECT count(*) FROM pg_roles r CROSS JOIN pg_proc p WHERE r.rolname IN ('anon', 'authenticated', 'service_role')
      AND p.pronamespace = 'cognition_private'::regnamespace AND has_function_privilege(r.rolname, p.oid, 'EXECUTE')`), 0);
    assert.deepEqual(await rows(`SELECT pg_get_function_identity_arguments(p.oid) AS args, has_function_privilege('service_role', p.oid, 'EXECUTE') AS service,
      has_function_privilege('authenticated', p.oid, 'EXECUTE') OR has_function_privilege('anon', p.oid, 'EXECUTE') AS app FROM pg_proc p WHERE p.proname = 'server_name_forgotten_words_v1'`),
    [{ args: 'p_scope_id uuid, p_user_id uuid, p_origin_turn_ids uuid[], p_words jsonb, p_kept_ids uuid[], p_attempt integer', service: true, app: false }]);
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
    assert.deepEqual(new Set(facts(scope)), new Set([x.m1.id, x.m2.id]), 'and what is stored');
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
    assert.ok(lost.confirmed && facts(lost).length === 2);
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
    assert.deepEqual(facts(two), [x.m2.id], 'not what was forgotten before');
    assert.equal(two.turns.find((t) => t.turnId === x.t1).shown, MARK, 'nor its words');
    await name(two, ...luna(two, [], []));
    await yes(x.u, x.now, second);
    // The budget: a message longer than a whole part cannot be read, so it is withheld whole, here and in an earlier conversation.
    const y = await scene();
    const long = 'كلمة '.repeat(2_000).trim();
    const old = await exchange(y.u, y.s, long); await learned(y.u, y.s, [old]);
    await ask(y.u, y.now);
    const small = await claim(y.u, 1024);
    assert.ok(!small.turns.some((t) => t.turnId === old) && small.unread.includes(old));
    assert.ok(facts(small).includes(y.m1.id), 'what is stored comes before earlier conversations');
    const z = await scene();
    const here = await exchange(z.u, z.now, long);
    await ask(z.u, z.now);
    assert.ok((await claim(z.u, 1024)).unread.includes(here));
    const w = await scene();
    await ask(w.u, w.now);
    await withdraw(w.u);
    const without = await claim(w.u);
    assert.ok(without === null || (without.kept.length === 0 && !without.turns.some((t) => t.turnId === w.t1)), 'nothing is added without permission');
  });

  await section(report, 'K8 what was said stands, and what is reported was done', async () => {
    const x = await scene();
    const told = (await one('SELECT content FROM public.conversation_turns WHERE id = $1', [x.t1])).content;
    const asked = await ask(x.u, x.now);
    assert.deepEqual((await continuity(x.u, x.now)).outcomes, [], 'asked is not done');
    assert.equal(await stateOf(x.u, asked), 'UNFINISHED');
    const scope = await claim(x.u);
    await name(scope, ...luna(scope, [x.t1], [x.m1.id]));
    assert.equal(await stateOf(x.u, asked), 'FOUND', 'the yes may be answered with it');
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

  // ---- Option A+ (PO, 2026-12-26) ----
  await section(report, 'A1 read in parts: what was read is settled at once, what was not stays held, and nothing is left out', async () => {
    const x = await scene();
    const long = 'كلام طويل عن حاجة تانية '.repeat(45).trim();
    const old = []; for (let n = 0; n < 3; n += 1) old.push(await exchange(x.u, x.s, long));
    const here = []; for (let n = 0; n < 6; n += 1) here.push(await exchange(x.u, x.now, long));
    await learned(x.u, x.s, old); await learned(x.u, x.now, here);
    const asked = await ask(x.u, x.now);
    await yes(x.u, x.now, asked);
    // The conversation that asked is longer than the part: what is stored is read all the same, and first.
    const first = await claim(x.u, 2048);
    assert.deepEqual(new Set(facts(first)), new Set([x.m1.id, x.m2.id]), 'stored knowledge is never crowded out by what was said');
    assert.equal(await name(first, ...luna(first, [x.t1], [x.m1.id])), 'MORE');
    assert.deepEqual([await statusOf(x.m1.id), await statusOf(x.m2.id)], ['DELETED', 'ACTIVE'], 'forgotten at once');
    assert.deepEqual(await given(x.u, [x.m1.id, x.m2.id]), every([x.m2.id]), 'and what she read and is not it is given again at once');
    assert.equal((await withheld(x.u, x.s)).get(x.t1), MARK, 'a message she has not read is held');
    assert.equal(await stateOf(x.u, asked), 'UNFINISHED');
    assert.deepEqual((await continuity(x.u, x.now)).outcomes, [{ outcome: 'NOT_DONE' }], 'not reported before it is finished');
    // Interrupted: the part that was read stands; the next one is what is left.
    const lost = await claim(x.u, 2048);
    assert.deepEqual(facts(lost), [], 'nothing is read twice');
    await again(lost);
    const next = await claim(x.u, 2048);
    assert.equal(await name(lost, ...luna(lost, [], [])), 'NO_OP', 'a try that was given up on records nothing');
    assert.equal(await name(next, ...luna(next, [x.t1], [])), 'MORE');
    assert.ok(await finish(x.u, [x.t1], [], 2048) >= 1);
    assert.equal(await stateOf(x.u, asked), 'FOUND');
    assert.deepEqual((await continuity(x.u, x.now)).outcomes, [{ outcome: 'FORGOTTEN' }]);
    assert.deepEqual([(await withheld(x.u, x.s)).get(x.t1), (await withheld(x.u, x.s)).size], [MARK, 1]);
    assert.equal((await scopeOf(first)).unread_session_ids.length, 0, 'every message was read');
  });

  await section(report, 'A2 it failed again and again: it rests, unfinished and on record; what was not read stays held whatever time goes by', async () => {
    const x = await scene();
    const asked = await ask(x.u, x.now);
    await yes(x.u, x.now, asked);
    const last = await fail(x.u);
    const held = async (why) => {
      assert.deepEqual(await given(x.u, [x.m1.id, x.m2.id]), every([]), why);
      assert.deepEqual([(await withheld(x.u, x.s)).get(x.t1), await statusOf(x.m1.id), await statusOf(x.m2.id), await stateOf(x.u, asked)], [MARK, 'ACTIVE', 'ACTIVE', 'UNFINISHED'], why);
    };
    assert.ok((await scopeOf(last)).paused_at);
    await held('five tries');
    for (const by of ['1 day', '400 days']) { await later(x.u, by); assert.equal(await claim(x.u), null, 'no request on its own'); await held(by); }
    // The person is told, once, and without "forgotten".
    assert.deepEqual((await continuity(x.u, x.now)).outcomes, [{ outcome: 'NOT_FORGOTTEN' }]);
    // They write: one try, and not again before an hour, nor without them; twelve in all.
    let tries = 0;
    for (let n = 0; n < 16; n += 1) {
      await exchange(x.u, x.now, 'كلام عادي');
      const scope = await claim(x.u); if (scope) tries += 1;
      await exchange(x.u, x.now, 'كلام عادي'); assert.equal(await claim(x.u), null, 'at most hourly');
      await later(x.u, '61 minutes');
    }
    assert.equal(tries, 12);
    await held('every try is used up');
    // Asked for again: taken up at once. (So does the server when told to.)
    assert.equal((await server('SELECT public.server_resume_forgetting_v1($1) AS n', [x.u]))[0].n, 1);
    await fail(x.u); await held('and failed again');
    const once = await ask(x.u, x.now);
    assert.equal(await finish(x.u, [x.t1], [x.m1.id]), 1);
    assert.deepEqual([await statusOf(x.m1.id), await statusOf(x.m2.id), await stateOf(x.u, asked)], ['DELETED', 'ACTIVE', 'FOUND']);
    assert.deepEqual(await given(x.u, [x.m1.id, x.m2.id]), every([x.m2.id]), 'recovered');
    assert.equal((await claim(x.u)).requestTurnId, once, 'and the new question is the next');
    // NEGATIVE CONTROL: the tries as they were: there is always another one.
    const y = await scene();
    await yes(y.u, y.now, await ask(y.u, y.now));
    await fail(y.u); await later(y.u, '1 day');
    await control(async () => {
      const def = (await one("SELECT pg_get_functiondef('public.server_claim_forget_scope_v1(uuid,uuid,integer)'::regprocedure) AS d")).d;
      const before = def.replace('f.paused_at IS NULL OR (f.resumes', 'true OR (f.resumes'); assert.notEqual(before, def); await q(before);
      assert.ok(await claim(y.u, 48_000, async (sql, v) => (await q(sql, v)).rows));
    });
  });

  await section(report, 'A3 part of it was read before it failed: that part is back, the rest is held', async () => {
    const x = await scene();
    await yes(x.u, x.now, await ask(x.u, x.now));
    const scope = await claim(x.u);
    // (as if the second fact had not been in the part)
    await q("DELETE FROM cognition_private.forget_examined WHERE scope_id = $1 AND item_id = $2", [scope.scopeId, x.m1.id]);
    assert.equal(await name(scope, ...luna(scope, [], [])), 'MORE');
    await fail(x.u); await later(x.u, '30 days');
    assert.deepEqual(await given(x.u, [x.m1.id, x.m2.id]), every([x.m2.id]));
    // NEGATIVE CONTROL: a hold that a limit ends gives the unread one back.
    await control(async () => {
      const def = (await one("SELECT pg_get_functiondef(p.oid) AS d FROM pg_proc p WHERE p.proname = 'unfinished_forgettings_v1'")).d;
      const broken = def.replace('f.named_at IS NULL', 'f.named_at IS NULL AND f.paused_at IS NULL'); assert.notEqual(broken, def); await q(broken);
      assert.deepEqual(await given(x.u, [x.m1.id], async (sql, v) => (await q(sql, v)).rows), every([x.m1.id]));
    });
  });

  await section(report, 'A4 she names nothing, though it is stored: the person is not told that it was forgotten', async () => {
    const x = await scene();
    const asked = await ask(x.u, x.now);
    assert.equal(await finish(x.u, [], []), 1);
    assert.equal(await stateOf(x.u, asked), 'NOT_FOUND');
    await yes(x.u, x.now, asked);
    assert.deepEqual((await continuity(x.u, x.now)).outcomes, [{ outcome: 'NOT_FORGOTTEN' }]);
    assert.deepEqual([await statusOf(x.m1.id), await given(x.u, [x.m1.id, x.m2.id])], ['ACTIVE', every([x.m1.id, x.m2.id])]);
    // NEGATIVE CONTROL: the report as it was: a yes recorded is a matter forgotten, whatever was found.
    await control(async () => {
      const def = (await one("SELECT pg_get_functiondef(p.oid) AS d FROM pg_proc p WHERE p.proname = 'server_reply_continuity_v1'")).d;
      const broken = def.replace('WHEN g.named_at IS NOT NULL AND g.found IS NOT FALSE THEN', 'WHEN g.named_at IS NOT NULL THEN'); assert.notEqual(broken, def); await q(broken);
      assert.deepEqual([await statusOf(x.m1.id), (await continuity(x.u, x.now)).outcomes], ['ACTIVE', [{ outcome: 'FORGOTTEN' }]]);
    });
    // Said again, more clearly: found.
    const clearer = await ask(x.u, x.now);
    await finish(x.u, [x.t1], [x.m1.id]);
    await yes(x.u, x.now, clearer);
    assert.deepEqual([await statusOf(x.m1.id), await stateOf(x.u, clearer), await stateOf(x.u, asked)], ['DELETED', 'FOUND', 'NOT_FOUND']);
  });

  await section(report, 'A5 finished after the yes was answered: the next reply says so, once, in whatever conversation', async () => {
    const x = await scene();
    const asked = await ask(x.u, x.now);
    await yes(x.u, x.now, asked);
    await exchange(x.u, x.now, 'كلام بعدها'); // answered while it is not finished
    assert.deepEqual((await continuity(x.u, x.now)).outcomes, []);
    await finish(x.u, [x.t1], [x.m1.id]);
    const other = await newSession(x.u);
    assert.deepEqual((await continuity(x.u, other)).outcomes, [{ outcome: 'FORGOTTEN' }]);
    assert.deepEqual((await continuity(x.u, x.now)).outcomes, [{ outcome: 'FORGOTTEN' }]);
    await exchange(x.u, other, 'كلام في محادثة تانية');
    assert.deepEqual([(await continuity(x.u, other)).outcomes, (await continuity(x.u, x.now)).outcomes], [[], []], 'told');
    // Finished later and nothing was found: what was held is given again, and she begins no conversation before they were told.
    const y = await scene();
    const theirs = await want({ memoryIds: [y.m2.id] });
    await reflect(y, { form: [theirs] });
    await yes(y.u, y.now, await ask(y.u, y.now));
    await exchange(y.u, y.now, 'كلام بعدها');
    await finish(y.u, [], []);
    assert.deepEqual([(await continuity(y.u, y.now)).outcomes, await given(y.u, [y.m1.id])], [[{ outcome: 'NOT_FORGOTTEN' }], every([y.m1.id])]);
    assert.equal(await waitsFor(y.u, theirs.id), true);
    await exchange(y.u, y.now, 'واتقاله');
    assert.equal(await waitsFor(y.u, theirs.id), false);
  });

  await section(report, 'A6 meanwhile: new messages are learned and what rests on nothing held is brought up; nothing of what is held is given', async () => {
    const x = await scene();
    const [mine, theirs] = [await want({ memoryIds: [x.m1.id] }), await want({ memoryIds: [x.m2.id] })];
    await reflect(x, { form: [mine, theirs] });
    const held = async (id) => (await one('SELECT cognition_private.initiative_held_v1(i) AS h FROM cognition_private.initiatives i WHERE i.id = $1', [id])).h;
    await yes(x.u, x.now, await ask(x.u, x.now));
    const scope = await claim(x.u);
    await q("DELETE FROM cognition_private.forget_examined WHERE scope_id = $1 AND item_id = $2", [scope.scopeId, x.m1.id]);
    await name(scope, ...luna(scope, [], []));
    await fail(x.u);
    assert.deepEqual([await held(mine.id), await held(theirs.id)], [true, false]);
    assert.deepEqual([await waitsFor(x.u, mine.id), await waitsFor(x.u, theirs.id)], [true, false], 'it is not what holds the other intention');
    assert.deepEqual([(await state(mine.id))[0], (await state(theirs.id))[0]], ['WAITING', 'WAITING']);
    const s = await newSession(x.u);
    const t = await said(x.u, s, 'كلام جديد بعدها', 0); await only(x.u);
    await new Promise((done) => { setTimeout(done, 1_200); });
    const c = await claimReflection({ quiet: 1_000 });
    assert.deepEqual(c?.turns.map((one1) => one1.turnId), [t], 'what they say now is learned while the old request rests');
    const given1 = JSON.stringify(await material(c));
    assert.ok(!given1.includes(x.m1.content) && given1.includes(x.m2.id));
    assert.equal(await complete(c), 'COMPLETED');
  });

  await section(report, 'A7 an understanding, a name, an intention: each is read, and forgotten when it is the matter', async () => {
    const x = await scene();
    const [gone, asked1, stays] = [await reading(x.u, [x.m2]), await reading(x.u, [x.m2]), await reading(x.u, [x.m2])];
    const [ends, waits] = [await want({ memoryIds: [x.m2.id] }), await want({ memoryIds: [x.m2.id] })];
    await reflect(x, { form: [ends, waits] }, { more: () => ({ contexts: [context('اسم فيه الحكاية', [memory(x.m2.id)]), context('الدراسة', [memory(x.m2.id)])] }) });
    const asked = await ask(x.u, x.now);
    assert.equal((await server('SELECT public.server_point_forgetting_v1($1, $2, $3) AS r', [x.u, asked, asked1]))[0].r, true, 'the reply pointed at it');
    assert.equal((await server('SELECT public.server_point_forgetting_v1($1, $2, $3) AS r', [(await scene()).u, asked, stays]))[0].r, false, 'nobody else can');
    const scope = await claim(x.u);
    const kinds = new Map(scope.kept.map((i) => [i.id, i.kind]));
    assert.deepEqual([kinds.get(gone), kinds.get(stays), kinds.get(ends.id)], ['READING', 'READING', 'INITIATIVE']);
    assert.equal(scope.kept.find((i) => i.id === asked1).asked, true);
    const named = scope.kept.find((i) => i.kind === 'CONTEXT' && i.content === 'اسم فيه الحكاية').id;
    assert.equal(await name(scope, ...luna(scope, [], [gone, ends.id, named])), 'NAMED');
    assert.equal(await stateOf(x.u, asked), 'FOUND');
    const readable = async () => (await server("SELECT subject_id AS id FROM public.server_cognition_read_filter_v1($1, 'READING', $2::uuid[])", [x.u, [gone, asked1, stays]])).map((r) => r.id).sort();
    assert.equal((await readable()).length, 3, 'nothing before the yes');
    await yes(x.u, x.now, asked);
    assert.deepEqual(await readable(), [stays]);
    assert.deepEqual([(await state(ends.id))[0], (await state(waits.id))[0]], ['WITHDRAWN', 'WAITING']);
    assert.deepEqual(new Set((await contextsOf(x.u)).map((c) => c.name)), new Set(['الدراسة', null]));
    assert.equal(await statusOf(x.m2.id), 'ACTIVE', 'the fact it rested on is hers to judge, and she did not name it');
  });

  await section(report, 'A8 more was said over the years than one forgetting reads: the rest stays held, and is read when they come back to it', async () => {
    const x = await scene();
    const long = 'كلام قديم طويل '.repeat(70).trim();
    const far = await newSession(x.u);
    const old = []; for (let n = 0; n < 12; n += 1) old.push(await exchange(x.u, far, long));
    await learned(x.u, far, old);
    await q("UPDATE public.conversation_turns SET created_at = created_at - interval '300 days' WHERE session_id = $1", [far]).catch(() => undefined);
    const asked = await ask(x.u, x.now);
    await yes(x.u, x.now, asked);
    const parts = await finish(x.u, [x.t1], [x.m1.id], 2048);
    assert.ok(parts >= 4 && parts <= 6, `${parts} parts: bounded`);
    const unread = async () => [...(await withheld(x.u, far)).values()].filter((w) => w === MARK).length;
    const before = await unread();
    assert.ok(before > 0, 'not read is not "not there"');
    assert.deepEqual(await given(x.u, [x.m1.id, x.m2.id]), every([x.m2.id]), 'what is stored was all read');
    assert.equal(await claim(x.u, 2048), null, 'and nothing is asked for it');
    const back = await exchange(x.u, far, 'رجعت للمحادثة دي'); await learned(x.u, far, [back]);
    for (let scope = await claim(x.u, 2048), n = 0; scope; scope = await claim(x.u, 2048), n += 1) { assert.ok(n < 20); assert.deepEqual(facts(scope), []); assert.equal(await name(scope, ...luna(scope, [old[0]], [])), 'NAMED'); }
    assert.equal(await unread(), 1, 'the one message that is the matter');
    assert.equal(await claim(x.u, 2048), null);
  });

  await section(report, 'A9 theirs alone, and only with permission', async () => {
    const [x, y] = [await scene(), await scene()];
    await yes(x.u, x.now, await ask(x.u, x.now));
    assert.deepEqual(await given(y.u, [y.m1.id, y.m2.id]), every([y.m1.id, y.m2.id]), 'nobody else is held');
    const scope = await claim(x.u);
    assert.ok(!JSON.stringify(scope).includes(y.m1.id));
    await again(scope);
    assert.equal((await server('SELECT outcome FROM public.server_pause_cognitive_analysis_v1($1, $2)', [x.u, randomUUID()]))[0].outcome, 'PAUSED');
    for (let n = 0; n < 3; n += 1) { const s = await claim(x.u); if (!s) break; assert.equal(s.kept.length, 0); await name(s, ...luna(s, [], [])); }
    const row = await scopeOf(scope);
    assert.deepEqual([row.named_at, row.paused_at], [null, null], 'what may not be read is not taken for read, and costs no try');
    assert.equal(await claim(x.u), null);
    const account = await count("SELECT count(*) FROM cognition_private.forget_examined WHERE user_id = $1", [x.u]);
    assert.ok(account > 0);
  });

  await section(report, 'B1 the yes came first and was about one stored fact: the same hold at every surface, the same end, and told truthfully', async () => {
    const x = await pointed();
    const held = async (why) => {
      assert.equal(await statusOf(x.m1.id), 'DELETED', why);
      assert.deepEqual([await statusOf(x.m2.id), await statusOf(x.m3.id)], ['ACTIVE', 'ACTIVE'], why);
      assert.deepEqual(await surfaces(x), [NOTHING, NOTHING], why);
      assert.equal(await stateOf(x.u, x.asked), 'UNFINISHED', why);
    };
    await held('before anything was read');
    assert.deepEqual((await continuity(x.u, x.now)).outcomes, [{ outcome: 'NOT_DONE' }], 'the fact is gone and it is not finished');
    // What they say next is learned and reflected on; Reflect is given nothing that is held.
    const s = await newSession(x.u);
    const later1 = await said(x.u, s, 'كلام جديد بعدها', 0); await only(x.u);
    await new Promise((done) => { setTimeout(done, 1_200); });
    const c = await claimReflection({ quiet: 1_000 });
    assert.deepEqual(c?.turns.map((one1) => one1.turnId), [later1]);
    const shown = JSON.stringify(await material(c));
    for (const m of [x.m1, x.m2, x.m3]) assert.ok(!shown.includes(m.content), 'Reflect');
    for (const n of ['اسم الحكاية', 'السباحة', x.rests, x.apart]) assert.ok(!shown.includes(n), 'nor a name or an understanding');
    assert.equal(await complete(c), 'COMPLETED');
    await exchange(x.u, x.now, 'كلام بعدها');
    // It fails, rests, is tried whenever they write until no try is left, and 400 days go by.
    await fail(x.u); await held('five failures');
    assert.deepEqual((await continuity(x.u, x.now)).outcomes, [{ outcome: 'NOT_DONE' }], 'told that it rests, and never "forgotten"');
    for (let n = 0; n < 14; n += 1) { await exchange(x.u, x.now, 'كلام عادي'); await claim(x.u); await later(x.u, '61 minutes'); }
    await later(x.u, '400 days'); assert.equal(await claim(x.u), null); await held('every try is used up');
    assert.deepEqual([(await state(x.mine.id))[0], (await state(x.theirs.id))[0]], ['WAITING', 'WAITING'], 'a hold ends no intention');
    // Taken up again: only the matter goes.
    await server('SELECT public.server_resume_forgetting_v1($1)', [x.u]);
    assert.equal(await finish(x.u, [x.t1, x.t2], [x.m2.id]), 1);
    const done = await surfaces(x);
    assert.deepEqual([done[0].doors, done[0].reading, done[0].message], [every([]), false, false]);
    assert.deepEqual(done[1], ALL(x.m3), 'what it had nothing to do with is given again, everywhere');
    assert.deepEqual([await statusOf(x.m2.id), await stateOf(x.u, x.asked), (await state(x.mine.id))[0]], ['DELETED', 'FOUND', 'WITHDRAWN']);
    assert.deepEqual((await continuity(x.u, x.now)).outcomes, [{ outcome: 'FORGOTTEN' }], 'and now they are told so');
    // Part by part: what was read is back before the rest is.
    const y = await pointed();
    const scope = await claim(y.u);
    await q('DELETE FROM cognition_private.forget_examined WHERE scope_id = $1 AND item_id = $2', [scope.scopeId, y.m2.id]);
    assert.equal(await name(scope, ...luna(scope, [y.t1], [])), 'MORE');
    assert.deepEqual([(await surfaces(y))[0].doors, (await surfaces(y))[1]], [every([]), ALL(y.m3)]);
    // Nothing else was the matter: the fact they named is forgotten, and that is what they are told.
    assert.equal(await finish(y.u, [y.t1], []), 1);
    assert.deepEqual([await stateOf(y.u, y.asked), (await surfaces(y))[0], (await continuity(y.u, y.now)).outcomes], ['FOUND', ALL(y.m2), [{ outcome: 'FORGOTTEN' }]]);
  });

  await section(report, 'B2 they named the fact themselves and no question was asked: the same rule', async () => {
    const x = await pointed(false);
    assert.deepEqual([await statusOf(x.m1.id), await surfaces(x)], ['DELETED', [NOTHING, NOTHING]]);
    assert.deepEqual((await continuity(x.u, x.now)).outcomes, [{ outcome: 'NOT_DONE' }]);
    await finish(x.u, [x.t1, x.t2], [x.m2.id]);
    assert.deepEqual([await statusOf(x.m2.id), (await surfaces(x))[1], (await continuity(x.u, x.now)).outcomes], ['DELETED', ALL(x.m3), [{ outcome: 'FORGOTTEN' }]]);
  });

  await section(report, 'N4 NEGATIVE CONTROL: the hold only where the yes was about no stored fact', async () => {
    const x = await pointed();
    await fail(x.u); await later(x.u, '400 days');
    assert.deepEqual(await surfaces(x), [NOTHING, NOTHING]);
    await control(async () => {
      const about = " AND EXISTS (SELECT 1 FROM public.memory_control_commands k WHERE k.source_turn_id = SCOPE.confirm_turn_id AND k.outcome = 'TARGET_NOT_FOUND')";
      for (const [fn, from, to] of [['unfinished_forgettings_v1', 'f.named_at IS NULL', `f.named_at IS NULL${about.replace('SCOPE', 'f')}`],
        [(await holder0329(rows, 'cognition_private.withheld_spans_but_v1(uuid,uuid)')).replace(/^cognition_private\.|\(.*$/gu, ''), 'WHERE p.user_id = t.user_id) OR t.session_id', `WHERE p.user_id = t.user_id${about.replace('SCOPE', 's')}) OR t.session_id`]]) {
        const def = (await one('SELECT pg_get_functiondef(p.oid) AS d FROM pg_proc p WHERE p.proname = $1', [fn])).d;
        const broken = def.replace(from, () => to); assert.notEqual(broken, def); await q(broken);
      }
      const [other] = await surfaces(x, async (sql, v) => (await q(sql, v)).rows);
      assert.deepEqual([other.doors, other.message, other.reading], [every([x.m2.id]), true, true], 'the fact of the matter, never read, is given for ever');
    });
  });

  await section(report, 'N1 NEGATIVE CONTROL: the reading as it was given before', async () => {
    const x = await scene();
    const asked = await ask(x.u, x.now);
    await control(async () => {
      const def = (await one("SELECT pg_get_functiondef(p.oid) AS d FROM pg_proc p WHERE p.proname = 'forget_items_v1'")).d;
      const before = def.replaceAll(', true, p.permitted', ', false, false').replace('s.must OR p.permitted', 's.must').replace('ELSE p_scope.parts < 4 END', 'ELSE false END');
      assert.notEqual(before, def);
      await q(before);
      const run = async (sql, v) => (await q(sql, v)).rows;
      const scope = await claim(x.u, 48_000, run);
      assert.ok(!scope.turns.some((t) => t.turnId === x.t1) && scope.kept.length === 0);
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

  await section(report, 'N3 NEGATIVE CONTROL: what is stored left to whatever room the conversation leaves', async () => {
    const x = await scene();
    const long = 'كلام طويل عن حاجة تانية '.repeat(45).trim();
    const here = []; for (let n = 0; n < 6; n += 1) here.push(await exchange(x.u, x.now, long));
    await learned(x.u, x.now, here);
    await yes(x.u, x.now, await ask(x.u, x.now));
    await control(async () => {
      const def = (await one("SELECT pg_get_functiondef(p.oid) AS d FROM pg_proc p WHERE p.proname = 'forget_items_v1'")).d;
      const before = def.replaceAll(', true, p.permitted', ', false, p.permitted').replace('THEN 1 ELSE 2 END', 'THEN 5 ELSE 5 END'); assert.notEqual(before, def); await q(before);
      const run = async (sql, v) => (await q(sql, v)).rows;
      const scope = await claim(x.u, 2048, run);
      assert.ok(!facts(scope).includes(x.m1.id), 'she never saw it');
      await name(scope, ...luna(scope, [x.t1], [x.m1.id]), run);
      await q('UPDATE cognition_private.forget_scopes SET named_at = clock_timestamp() WHERE id = $1', [scope.scopeId]); // one reading was all
      assert.deepEqual(await given(x.u, [x.m1.id], run), every([x.m1.id]), 'and it is given again');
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
