// Real-PostgreSQL verifier for migration 0297 (ISR-01 ARC 2 / Stage 5, Steps 2 and 3): the forgetting foundation. Synthetic data only.
//   C0  catalogue: default-deny tables, cascading, covered by the account erasure; server functions for the service role only
//   S1  the switch: off by default; refused until every responsibility it stands on is ACTIVE; a person without it is untouched
//   F1  something said and not learned yet: the question opens with no Memory behind it; the yes moves the epoch and is told as FORGOTTEN
//   F2  fail closed: from the confirmation until the words are found, every earlier word of the conversation and every unlearned
//       word elsewhere is withheld; learned conversations elsewhere are not
//   F3  found: only the places named are withheld (several in one message, from either speaker), the two replies and the yes always,
//       the request whole when nothing in it was named; the rest of the conversation is back
//   F4  a stored fact: found before the yes, its own message whole when nothing in it was named; a fact the finding did not read is read again
//   F5  a no: nothing is withheld
//   F6  a Memory deleted in the app: the message it came from, whole, with no model
//   F7  the previous path reads the same withheld words after the switch is turned back
//   E1  the epoch: work begun before the forgetting is refused; work begun after it learns the rest; a withdrawal of consent is never passed over
//   N1  NEGATIVE CONTROL: without the fail-closed rule F2 fails
//   Z1  the account erasure leaves nothing
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createScenarioReport } from './verifier-scenarios.mjs';
import { runVerifier } from './public-runtime-verifier-support.mjs';
import { a, activate, capture, commandOf, continuity, control, count, erase, exchange, fact, finalize, newSession, one, open, person, q, rows, section, server, statusOf, turn, unifiedPerson, withdraw } from './unified-verifier-support.mjs';
import { holder0329 } from './r3-0329-anchor.mjs'; // R3 WP4-B (0329, declared: one shared body for one message or many)

const MARK = '[removed at their request]';
const TABLES = ['forget_scopes', 'learned_turns', 'read_starts', 'unified_people', 'withheld_words'];
const withheld = async (u, s) => new Map((await server('SELECT * FROM public.server_withheld_words_v1($1, $2)', [u, s])).map((r) => [r.turn_id, r.words]));
const claim = async (u) => (await server('SELECT public.server_claim_forget_scope_v1(NULL, $1, 48000) AS s', [u]))[0].s;
const name = async (scope, words) => (await server('SELECT public.server_name_forgotten_words_v1($1, $2, $3::uuid[], $4::jsonb) AS r', [scope.scopeId, scope.userId, scope.originTurnIds, JSON.stringify(words)]))[0].r;
const replyOf = async (t) => (await one("SELECT id FROM public.conversation_turns WHERE source_turn_id = $1 AND role = 'ASSISTANT'", [t])).id;
const epoch = async (u) => Number((await one('SELECT epoch FROM cognition_private.consent_heads WHERE user_id = $1', [u])).epoch);
const begin = async (u, turns) => (await server('SELECT public.server_read_begin_v1($1, $2::uuid[]) AS r', [u, turns]))[0].r;
const fence = async (u, t) => (await one("SELECT cognition_private.evidence_fence_v1($1, $2::uuid[], '{}'::uuid[], '[]'::jsonb, false) AS r", [u, [t]])).r;
const place = (text, part) => { const start = Array.from(text.slice(0, text.indexOf(part))).length; return { start, end: start + Array.from(part).length }; };
async function ask(u, s, words, memories = []) {
  const t = await exchange(u, s, words);
  assert.equal(await open(u, t, 'FORGET', words, memories), 'OPENED');
  return t;
}
async function yes(u, s, asked, target = null) {
  const t = await turn(u, s, { content: 'أيوه', status: 'GENERATING' });
  const outcome = target ? 'FORGOTTEN' : 'TARGET_NOT_FOUND';
  assert.equal((await finalize(u, s, t, { outcome, target, answers: (await commandOf(asked)).id }))[0].outcome, outcome);
  return t;
}

async function catalogue(report) {
  await section(report, 'T0 every reader that gives a topic name to a model asks whether it is withheld', async () => {
    const readers = ['consolidation_topics_v1', 'read_my_andeel_capability_availability_v1', 'server_read_call_attention_threads_v1', (await holder0329(rows, 'public.server_read_interpretation_topics_v1(uuid,uuid)')).replace(/^public\.|\(.*$/gu, ''), 'server_read_pending_correction_v1',
      'server_read_sensitive_inference_review_v1', 'server_read_stewardship_world_v1', 'server_read_understanding_current_v1', 'stewardship_topic_texts_v1'];
    assert.deepEqual((await rows("SELECT p.proname AS f FROM pg_proc p WHERE p.proname = ANY ($1) AND p.prosrc LIKE '%topic_name_withheld_v1%' ORDER BY 1", [readers])).map((r) => r.f), readers);
  });
  await section(report, 'C0 catalogue', async () => {
    for (const t of TABLES) {
      const c = await one(`SELECT relrowsecurity AS rls, pg_get_userbyid(relowner) AS o FROM pg_class WHERE oid = ('cognition_private.' || $1)::regclass`, [t]);
      assert.deepEqual(c, { rls: true, o: 'postgres' });
      assert.equal(await count(`SELECT count(*) FROM pg_roles r WHERE r.rolname IN ('anon', 'authenticated', 'service_role') AND has_table_privilege(r.rolname, 'cognition_private.' || $1, 'SELECT,INSERT,UPDATE,DELETE')`, [t]), 0);
      assert.equal(await count('SELECT count(*) FROM account_erasure_private.coverage_registry WHERE relation = $1', [`cognition_private.${t}`]), 1);
    }
    assert.equal(await count(`SELECT count(*) FROM pg_roles r CROSS JOIN pg_proc p WHERE r.rolname IN ('anon', 'authenticated', 'service_role')
      AND p.pronamespace = 'cognition_private'::regnamespace AND has_function_privilege(r.rolname, p.oid, 'EXECUTE')`), 0, 'no application role executes an internal');
    assert.equal(await count(`SELECT count(*) FROM pg_proc p WHERE p.pronamespace = 'public'::regnamespace AND p.proname IN ('server_unified_v1', 'server_withheld_words_v1',
      'server_claim_forget_scope_v1', 'server_name_forgotten_words_v1', 'server_read_begin_v1') AND p.prosecdef AND has_function_privilege('service_role', p.oid, 'EXECUTE')
      AND NOT has_function_privilege('authenticated', p.oid, 'EXECUTE') AND NOT has_function_privilege('anon', p.oid, 'EXECUTE')`), 5);
  });
}

async function theSwitch(report) {
  await section(report, 'S1 a person who agreed before 0304 is not on the path', async () => {
    const u = await person();
    assert.equal((await server('SELECT public.server_unified_v1($1) AS r', [u]))[0].r, false);
    const s = await newSession(u);
    const t = await exchange(u, s, 'كلام لم يُحفظ');
    assert.equal(await open(u, t, 'FORGET', 'كلام لم يُحفظ', []), 'NOT_FOUND', 'the previous path as it was');
    assert.equal((await withheld(u, s)).size, 0);
    assert.deepEqual(await begin(u, [t]), { unified: false, withheld: false });
    assert.equal(await count('SELECT count(*) FROM cognition_private.forget_scopes WHERE user_id = $1', [u]) + await count('SELECT count(*) FROM cognition_private.read_starts WHERE user_id = $1', [u]), 0);
  });
}

async function unlearned(report) {
  let state;
  await section(report, 'F1 forgetting what is not learned yet', async () => {
    const u = await unifiedPerson();
    const [s, other, learned] = [await newSession(u), await newSession(u), await newSession(u)];
    const texts = { said: 'أختي اتطلقت الشهر اللي فات وأنا بدأت شغل جديد', again: 'الوضع بعد انفصالها صعب', elsewhere: 'كلمت أختي عن المحامي', old: 'أحب القهوة' };
    const said = await exchange(u, s, texts.said);
    const again = await exchange(u, s, texts.again);
    const elsewhere = await exchange(u, other, texts.elsewhere);
    const old = await exchange(u, learned, texts.old);
    await q('INSERT INTO cognition_private.learned_turns (turn_id, user_id, session_id) VALUES ($1, $2, $3)', [old, u, learned]);
    const asked = await ask(u, s, 'انسى موضوع أختي');
    assert.equal((await withheld(u, s)).size, 0, 'asked is not confirmed');
    const before = await epoch(u);
    const confirmed = await yes(u, s, asked);
    assert.equal(await epoch(u), before + 1, 'the epoch moves with the forgetting');
    // RE-ANCHORED by 0310 (QAN-BL-INTEL-49, option A+): confirmed is not done; it is FORGOTTEN once it was found (F3).
    assert.deepEqual((await continuity(u, s)).outcomes, [{ outcome: 'NOT_DONE' }]);
    state = { u, s, other, learned, texts, said, again, elsewhere, old, asked, confirmed };
  });
  await section(report, 'F2 fail closed until the words are found', async () => {
    const { u, s, other, learned, said, again, elsewhere, old, asked, confirmed } = state;
    const here = await withheld(u, s);
    for (const t of [said, await replyOf(said), again, asked, await replyOf(asked), confirmed, await replyOf(confirmed)]) assert.equal(here.get(t), MARK);
    assert.equal((await withheld(u, other)).get(elsewhere), MARK, 'unlearned elsewhere');
    // RE-ANCHORED by 0310 (QAN-BL-INTEL-49): the question pointed at no stored fact, so what is learned may be the matter too, until it is found.
    assert.equal((await withheld(u, learned)).get(old), MARK, 'learned elsewhere is held too');
    const next = await exchange(u, s, 'كلام جديد بعدها');
    assert.equal((await withheld(u, s)).has(next), false, 'what is said afterwards is never withheld');
    await control(async () => {
      const def = (await one('SELECT pg_get_functiondef($1::regprocedure) AS d', [await holder0329(rows, 'cognition_private.withheld_spans_but_v1(uuid,uuid)')])).d;
      const broken = def.replace('s.named_at IS NULL AND t.created_at <= s.confirmed_at', 's.named_at IS NULL AND false AND t.created_at <= s.confirmed_at');
      assert.notEqual(broken, def);
      await q(broken);
      assert.notEqual((await withheld(u, s)).get(said), MARK, 'N1: the broken rule shows the words');
    });
  });
  await section(report, 'F3 found: only the matter is withheld', async () => {
    const { u, s, other, learned, texts, said, again, elsewhere, asked, confirmed } = state;
    const scope = await claim(u);
    assert.ok(scope.turns.some((t) => t.turnId === said) && scope.turns.some((t) => t.turnId === elsewhere) && scope.confirmed);
    assert.deepEqual(scope.unread, []);
    assert.equal(await claim(u), null, 'one worker at a time, and a pause after a try that found nothing');
    const small = await control(async () => {
      await q("UPDATE cognition_private.forget_scopes SET retry_at = '-infinity' WHERE id = $1", [scope.scopeId]);
      return (await server('SELECT public.server_claim_forget_scope_v1($1, $2, 1024) AS s', [scope.scopeId, u]))[0].s;
    });
    assert.ok(small.turns.length > 0, 'the budget reads the newest first');
    assert.equal(await name(scope, [{ turnId: said, ...place(texts.said, 'أختي اتطلقت الشهر اللي فات') }, { turnId: again }, { turnId: elsewhere, ...place(texts.elsewhere, 'أختي عن المحامي') }, { turnId: await replyOf(said) }]), 'NAMED');
    const here = await withheld(u, s);
    assert.equal(here.get(said), `${MARK} وأنا بدأت شغل جديد`);
    for (const t of [again, await replyOf(said), asked, await replyOf(asked), confirmed, await replyOf(confirmed)]) assert.equal(here.get(t), MARK);
    assert.equal(here.has(await replyOf(again)), false, 'the rest is back');
    assert.equal((await withheld(u, other)).get(elsewhere), `كلمت ${MARK}`);
    assert.equal((await withheld(u, learned)).size, 0, 'found not to be the matter: it stands');
    assert.equal((await one('SELECT content FROM public.conversation_turns WHERE id = $1', [said])).content, texts.said, 'the conversation itself is unchanged');
    assert.equal(await claim(u), null, 'nothing waits');
    assert.equal(await name(scope, []), 'NO_OP', 'named once');
  });
  await section(report, 'F3b the next finding is not shown what was forgotten before, and is not taken before it', async () => {
    const { u, s, said } = state;
    const first = await ask(u, s, 'وانسى موضوع الشغل الجديد');
    await yes(u, s, first);
    const second = await ask(u, s, 'وانسى حاجة كمان');
    await yes(u, s, second);
    const scope = await claim(u);
    assert.equal(scope.requestTurnId, first, 'the earlier one first');
    const shown = scope.turns.find((t) => t.turnId === said);
    assert.equal(shown.shown, `${MARK} وأنا بدأت شغل جديد`);
    assert.equal(scope.turns.find((t) => t.turnId === first).shown, undefined, 'its own words are there to be found');
    assert.equal(await claim(u), null, 'the next waits for it');
    assert.equal(await name(scope, [{ turnId: first }, { turnId: said, ...place(state.texts.said, 'بدأت شغل جديد') }]), 'NAMED');
    const next = await claim(u);
    assert.equal(next.requestTurnId, second);
    assert.equal(next.turns.find((t) => t.turnId === said).shown, `${MARK} وأنا ${MARK}`);
    assert.equal(await name(next, [{ turnId: second }]), 'NAMED');
  });
  await section(report, 'E1 the epoch refuses what began before and lets what began after learn the rest', async () => {
    const { u, s } = state;
    const t = await exchange(u, s, 'حاجة تانية خالص');
    await begin(u, [t]);
    assert.equal(await fence(u, t), 'PROCEED');
    const asked = await ask(u, s, 'وانسى الحتة دي كمان');
    await yes(u, s, asked);
    assert.notEqual(await fence(u, t), 'PROCEED', 'in flight: refused');
    await begin(u, [t]);
    assert.equal(await fence(u, t), 'PROCEED', 'begun after it: learned');
    await withdraw(u);
    await begin(u, [t]);
    assert.notEqual(await fence(u, t), 'PROCEED', 'consent withdrawn is never passed over');
  });
}

async function stored(report) {
  await section(report, 'F4 a stored fact, found before the yes', async () => {
    const u = await unifiedPerson();
    const [s, now] = [await newSession(u), await newSession(u)];
    const [m, late] = [fact(), fact()];
    const [origin, second] = [await exchange(u, s, 'قلت لك إني خايف من العملية'), await exchange(u, s, 'وكلام تاني خالص')];
    await capture(u, s, origin, [m]);
    await capture(u, s, second, [late]);
    const asked = await ask(u, now, 'انسى موضوع العملية', [m.id]);
    const scope = await claim(u);
    assert.equal(scope.confirmed, false);
    assert.deepEqual(scope.originTurnIds, [origin]);
    assert.equal(await name(scope, []), 'NAMED');
    assert.equal((await withheld(u, s)).size, 0, 'not confirmed yet');
    await yes(u, now, asked, m.id);
    assert.equal(await statusOf(m.id), 'DELETED');
    const there = await withheld(u, s);
    assert.equal(there.get(origin), MARK, 'nothing in it was named: whole');
    assert.equal(there.has(second), false);
    assert.equal((await withheld(u, now)).get(asked), MARK);
    // The question named two facts and the finding read one: it reads again.
    const again = await ask(u, now, 'وانسى دي', [late.id]);
    const first = await claim(u);
    await yes(u, now, again, late.id);
    assert.equal(await name({ ...first, originTurnIds: [] }, []), 'READ_AGAIN');
    assert.equal((await withheld(u, s)).get(second), MARK, 'still withheld');
  });
  await section(report, 'F5 a no withholds nothing', async () => {
    const u = await unifiedPerson();
    const s = await newSession(u);
    await exchange(u, s, 'كلام');
    const asked = await ask(u, s, 'انسى الكلام');
    const no = await turn(u, s, { content: 'لا', status: 'GENERATING' });
    await finalize(u, s, no, { outcome: 'CLARIFICATION_DECLINED', answers: (await commandOf(asked)).id });
    assert.equal(await claim(u), null);
    assert.equal((await withheld(u, s)).size, 0);
  });
  await section(report, 'F6 / F7 a Memory deleted in the app, and the previous path afterwards', async () => {
    const u = await unifiedPerson();
    const s = await newSession(u);
    const m = fact();
    const [origin, rest] = [await exchange(u, s, 'سر صغير'), await exchange(u, s, 'كلام عادي')];
    await capture(u, s, origin, [m]);
    const direct = await turn(u, s, { content: 'انسى السر', status: 'GENERATING' });
    await finalize(u, s, direct, { outcome: 'FORGOTTEN', target: m.id });
    assert.equal((await withheld(u, s)).get(rest), MARK, 'an immediate command is confirmed at once and waits for its words');
    const scope = await claim(u);
    await name(scope, []);
    const listed = async () => { const w = await withheld(u, s); return [w.get(origin), w.has(rest), w.get(direct)]; };
    assert.deepEqual(await listed(), [MARK, false, MARK]);
    const n = fact();
    const t = await exchange(u, s, 'حاجة من القائمة');
    await capture(u, s, t, [n]);
    assert.equal((await server('SELECT outcome FROM public.server_suppress_cognitive_subjects_v1($1, $2, $3, $4::uuid[])', [u, randomUUID(), 'MEMORY', [n.id]]))[0]?.outcome, 'SUPPRESSED');
    assert.equal((await withheld(u, s)).get(t), MARK, 'the message it came from, whole');
    assert.equal(await claim(u), null, 'and no model');
  });
}

runVerifier('0297', async (setStage) => {
  await a.connect();
  await q("SET lock_timeout = '20s'");
  await q("SET statement_timeout = '120s'");
  const report = createScenarioReport('0297', { query: q, restore: async () => { await q('ROLLBACK').catch(() => undefined); await q('RESET ROLE').catch(() => undefined); } });
  setStage('catalogue'); await catalogue(report);
  setStage('switch'); await theSwitch(report);
  setStage('unlearned'); await unlearned(report);
  setStage('stored'); await stored(report);
  setStage('account'); await section(report, 'Z1 the account erasure leaves nothing', async () => { await erase(); });
  assert.equal((await rows('SELECT 1')).length, 1);
  report.print();
  report.assertAllPassed();
}, async () => {
  try { await q('ROLLBACK').catch(() => undefined); await q('RESET ROLE').catch(() => undefined); await erase(); } finally { await a.end().catch(() => undefined); }
});
