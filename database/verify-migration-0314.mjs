// Real-PostgreSQL verifier for migration 0314 (ISR-01 Stage 7, the refinement): what is over stays known; an understanding may grow from another; how it
// stands is given. Synthetic data only.
//   C0  catalogue: default-deny, erased with the account; a joined context is not an ended one
//   A1  a part of their life that is over: given and marked when what is nearest to the message is a part of it, not when a fact of it is merely
//       found; Reflect sees it when the conversation came back to it
//   A2  returning to it opens nothing: only Luna does, and she may leave it over while she writes on it; one joined never comes back
//   A3  a message ANDEEL begins with is not given it, unless what she means to come back about names it
//   B1  growing changes nothing of the earlier one: words, standing, version, evidence; both are given; what grew is recorded and shown to Reflect
//   B2  Luna's own move on the earlier one leaves the later one standing; an understanding named from nowhere, from another person or from what is barred is not formed
//   T1  the evidence deleted: the direct one, the one that grew from it, and the one that grew from that; what is independent stands
//   T2  one origin of two: withheld; the row stays; formed anew from what remains, it is given
//   T3  the earlier one itself deleted by the person; a conversation deleted, before and after the erasure
//   T4  a forgetting: what grew from what is held is held; from what was forgotten, gone; what was not found is given again
//   T5  the consent withdrawn and given again
//   T6  what is over, opened or not, gives nothing of what was deleted
//   T7  what was written over an understanding that grew from the deleted: a name, a description, what she means to come back about
//   P1  how an understanding stands is given as Luna left it
//   N1  NEGATIVE CONTROL: with the question as it was, what grew from the deleted is given
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import process from 'node:process';
import pg from 'pg';
import { createScenarioReport } from './verifier-scenarios.mjs';
import { runVerifier } from './public-runtime-verifier-support.mjs';
import { a, control, count, erase, exchange, fact, finalize, newSession, one, open, commandOf, q, replica, rows, section, server, turn, unifiedPerson, withdraw } from './unified-verifier-support.mjs';
import { claim, command, complete, context, EMPTY, contextsOf, material, memory, only, said } from './reflection-verifier-support.mjs';
import { local, reading, reflect, want, world, zone, choose } from './initiative-verifier-support.mjs';

const item = (kind, id) => ({ kind, id });
const change = (c, more) => ({ ...c, created: false, name: null, description: null, add: [], remove: [], joins: [], ...more });
const unitOf = async (t) => (await one('SELECT id FROM public.conversation_units WHERE source_turn_id = $1', [t])).id;
const row = (id) => one('SELECT * FROM cognition_private.living_contexts WHERE id = $1', [id]);
const nameOf = async (u, c) => (await contextsOf(u)).find((x) => x.id === c.id)?.name ?? null;
const learned = (t, list = []) => [{ turnId: t, command: command(list) }];
async function think(u, content, give, terms = [], supplied = []) {
  const s = await newSession(u); const t = await said(u, s, content, 600); await only(u);
  if (supplied.length > 0) await server('SELECT public.server_record_turn_supply_v1($1, $2, $3::uuid[], $4::uuid[], $5::uuid[])', [u, t, [], [], supplied]);
  const c = await claim(); assert.ok(c, 'the stretch is claimed');
  const m = await material(c, terms); const answer = await give(t, c, m);
  assert.equal(await complete(c, { learned: learned(t), ...answer }), 'COMPLETED');
  return { s, t, m, c };
}
/** The person's own command (person-deletion.service.ts). */
const remove = async (u, kind, id) => assert.equal((await server('SELECT outcome FROM public.server_delete_my_cognitive_subject_v1($1, $2, $3, $4)', [u, randomUUID(), kind, id]))[0].outcome, 'DELETED');
const forgetFact = async (u, id) => { await q('SELECT 1 FROM public.server_mark_memory_deleted_v1($1, $2)', [u, id]); await server('SELECT * FROM public.server_suppress_cognitive_subjects_v1($1, $2, $3, $4::uuid[])', [u, randomUUID(), 'MEMORY', [id]]); };
async function work(u, passes = 200) {
  for (const { id } of await rows("SELECT id FROM cognition_private.erasure_runs WHERE user_id = $1 AND state IN ('PENDING', 'EXPANDED') ORDER BY requested_at", [u]))
    for (let n = 0; n < passes; n += 1) if ((await server('SELECT * FROM public.server_erase_cognitive_run_v1($1, 50)', [id]))[0].outcome !== 'IN_PROGRESS') break;
}
/** Every place a model's request is written from, as text. */
async function everywhere(u) {
  const s = await newSession(u); const t = await said(u, s, 'كلام عام', 600); await only(u);
  const reply = (await server("SELECT public.server_living_reply_knowledge_v1($1, $2, $3, true, '{}', NULL, NULL, NULL, 4000) AS k", [u, s, t]))[0].k;
  const c = await claim(); const m = c ? await material(c) : null;
  if (c) await complete(c, { learned: learned(t) });
  const scopes = await rows('SELECT i.content FROM cognition_private.forget_scopes f CROSS JOIN LATERAL cognition_private.forget_items_v1(f, f.origin_turn_ids) i WHERE f.user_id = $1', [u]);
  return JSON.stringify([reply, m, scopes]);
}
const stored = (u, name) => count(`SELECT (SELECT count(*) FROM cognition_private.living_contexts WHERE user_id = $1 AND name = $2) + (SELECT count(*) FROM cognition_private.living_context_versions WHERE user_id = $1 AND name = $2)`, [u, name]);

const grown = (supporting, grewFrom, statement = `فهم ${randomUUID()}`) => ({ id: randomUUID(), statement, type: 'INTERPRETIVE', domain: 'GENERAL', supporting, contradicting: [], grewFrom });
const form = (u, ...readings) => think(u, 'كلام فيه فهم', () => ({ formation: { ...EMPTY, readings } }));
const usable = async (u, ids) => { const got = (await rows('SELECT * FROM cognition_private.reply_reading_ids_v1($1, $2::uuid[])', [u, ids])).map((r) => Object.values(r)[0]); return ids.map((id) => got.includes(id)); };
const held = (id) => one('SELECT statement, status, version, supporting_evidence_ids, contradicting_evidence_ids FROM public.hypotheses WHERE id = $1', [id]);
const sources = async (id) => (await rows('SELECT source_reading_id AS s FROM cognition_private.reading_sources WHERE reading_id = $1 ORDER BY 1', [id])).map((r) => r.s);
/** Two conversations with a fact each, and a line of understandings: one from the first fact, one grown from it over the second fact, one from that. */
async function line() {
  const u = await unifiedPerson(); await only(u);
  const [m1, m2, m3] = [fact(), fact(), fact()];
  const x = await think(u, 'حكاية أولى', (t) => ({ learned: learned(t, [m1]) }));
  const y = await think(u, 'حكاية تانية', (t) => ({ learned: learned(t, [m2, m3]) }));
  const first = { ...grown([m1.id], []) }; const free = { ...grown([m3.id], []) };
  await form(u, first, free);
  const second = grown([m2.id], [first.id]); await form(u, second);
  const third = grown([m3.id], [second.id]); await form(u, third);
  const mixed = grown([m2.id], [first.id, free.id]); const beside = grown([m2.id], [free.id]); await form(u, mixed, beside);
  return { u, m1, m2, m3, x, y, first, second, third, mixed, beside, free, all: [first, second, third, mixed, beside, free].map((r) => r.id) };
}
const reply = async (u, terms, words = 'كلام عام') => { const s = await newSession(u); const t = await said(u, s, words, 600); await only(u);
  const k = (await server('SELECT public.server_living_reply_knowledge_v1($1, $2, $3, true, $4::text[], NULL, NULL, NULL, 4000) AS k', [u, s, t, terms]))[0].k;
  await complete(await claim(), { learned: learned(t) }); return k; };

async function ask(u, s) {
  const t = await exchange(u, s, 'انسى الحكاية دي خالص');
  assert.equal(await open(u, t, 'FORGET', 'انسى الحكاية دي خالص', []), 'OPENED');
  const answer = await turn(u, s, { content: 'أيوه', status: 'GENERATING' });
  await finalize(u, s, answer, { outcome: 'TARGET_NOT_FOUND', answers: (await commandOf(t)).id });
}
const claimScope = async (u) => (await server('SELECT public.server_claim_forget_scope_v1(NULL, $1, 48000) AS s', [u]))[0].s;
const nameScope = async (scope, ids = []) => (await server('SELECT public.server_name_forgotten_words_v1($1, $2, $3::uuid[], $4::jsonb, $5::uuid[], $6) AS r', [scope.scopeId, scope.userId, scope.originTurnIds,
  JSON.stringify(scope.turns.filter((t) => t.turnId === scope.requestTurnId).map((t) => ({ turnId: t.turnId, start: 0, end: Array.from(t.content).length }))), ids, scope.attempt]))[0].r;

async function scenarios(report) {
  await section(report, 'C0 catalogue', async () => {
    for (const role of ['anon', 'authenticated', 'service_role']) assert.equal(await count("SELECT count(*) FROM information_schema.role_table_grants WHERE table_name = 'reading_sources' AND grantee = $1", [role]), 0);
    assert.equal(await count("SELECT count(*) FROM pg_class WHERE oid = 'cognition_private.reading_sources'::regclass AND relrowsecurity"), 1);
    assert.equal(await count("SELECT count(*) FROM account_erasure_private.coverage_registry WHERE relation = 'cognition_private.reading_sources' AND coverage = 'ACCOUNT_CASCADE'"), 1);
    assert.equal(await count("SELECT count(*) FROM pg_proc WHERE proname IN ('living_contexts_v1', 'reading_withheld_v1', 'apply_knowledge_formation_v1')"), 3, 'one of each');
    assert.equal(await count("SELECT count(*) FROM pg_proc p WHERE p.proname = 'living_contexts_v1' AND has_function_privilege('service_role', p.oid, 'EXECUTE')"), 0);
  });

  await section(report, 'A1 what is over is found and marked', async () => {
    const u = await unifiedPerson(); await only(u); const [m, m2] = [fact(), fact()]; const over = context('شغل المكتبة', [memory(m.id)]); const now = context('البيت', [memory(m2.id)]);
    await think(u, 'خلصت', (t) => ({ learned: learned(t, [m, m2]), contexts: [over, now] }));
    await think(u, 'قفلناها', () => ({ contexts: [change(over, { closed: true })] }));
    assert.deepEqual((await contextsOf(u)).map((c) => [c.name, c.is_over]).sort(), [['البيت', false], ['شغل المكتبة', true]]);
    await replica(async () => { for (const [id, term] of [[m.id, 'مكتبه'], [m2.id, 'بيت']]) await q('INSERT INTO public.memory_retrieval_terms (memory_id, user_id, term) VALUES ($1, $2, $3)', [id, u, term]); });
    const found = await reply(u, ['اصطناعي', 'مكتبه'], 'حكاية المكتبة'); const given = found.contexts.find((c) => c.id === over.id);
    assert.ok(given, 'the nearest to the message is a part of it'); assert.equal(given.over, true);
    const beside = await reply(u, ['اصطناعي', 'بيت'], 'حكاية البيت');
    assert.ok(beside.found.includes(m.id) && !beside.contexts.some((c) => c.id === over.id) && beside.contexts.some((c) => c.id === now.id), 'a fact of it that is found beside something nearer does not bring it');
    assert.ok(!(await reply(u, ['مالوشعلاقة'])).contexts.some((c) => c.id === over.id), 'not where nothing found it');
    const quiet = await think(u, 'كلام في حاجة تانية', () => ({}), ['مالوشعلاقة']);
    assert.ok(!quiet.m.contexts.some((c) => c.id === over.id) && quiet.m.contexts.some((c) => c.id === now.id), 'Reflect is not shown what this did not touch');
    assert.ok(!(await think(u, 'كلام فيه نفس الكلمة', () => ({}), ['اصطناعي'])).m.contexts.some((c) => c.id === over.id));
    const back = await think(u, 'رجعنا', () => ({}), [], [over.id]);
    assert.equal(back.m.contexts.find((c) => c.id === over.id)?.over, true, 'and is when the conversation comes back to it');
  });

  await section(report, 'A2 only Luna opens it', async () => {
    const u = await unifiedPerson(); await only(u); const [m, m2] = [fact(), fact()]; const over = context('القضية', [memory(m.id)]); const other = context('المحكمة', [memory(m2.id)]);
    await think(u, 'خلصت', (t) => ({ learned: learned(t, [m, m2]), contexts: [over, other] }));
    await think(u, 'قفلناها', () => ({ contexts: [change(over, { closed: true })] }));
    assert.ok((await think(u, 'افتكرتها', () => ({}), [], [over.id])).m.contexts.some((c) => c.id === over.id));
    assert.equal((await row(over.id)).state, 'CLOSED', 'speaking of it opens nothing');
    const before = (await row(over.id)).version;
    await think(u, 'معنى جديد', () => ({ contexts: [change(over, { closed: true, description: 'بص لها دلوقتي بشكل تاني' })] }));
    assert.deepEqual([(await row(over.id)).state, (await row(over.id)).description, (await row(over.id)).version > before], ['CLOSED', 'بص لها دلوقتي بشكل تاني', true]);
    await think(u, 'اتفتحت', () => ({ contexts: [change(over, { closed: false })] }));
    assert.equal((await row(over.id)).state, 'OPEN');
    await think(u, 'قفلناها تاني', () => ({ contexts: [change(over, { closed: true })] }));
    await think(u, 'هما حاجة واحدة', () => ({ contexts: [change(other, { joins: [over.id] })] }));
    assert.equal((await row(over.id)).state, 'JOINED');
    const later = await think(u, 'كلام تاني', () => ({}), ['اصطناعي'], [over.id]);
    assert.deepEqual([later.m.contexts.filter((c) => c.id === over.id).length, (await contextsOf(u)).map((c) => c.id)], [0, [other.id]], 'one that is another now is not a second one');
    await think(u, 'محاولة', () => ({ contexts: [change(over, { closed: false })] })).catch(() => undefined);
    assert.equal((await row(over.id)).state, 'JOINED');
  });

  await section(report, 'A3 a message ANDEEL begins with', async () => {
    const see = async (named) => {
      const x = await world(); const over = context('شغل المكتبة', [memory(x.m1.id)], { closed: true });
      let wanted; await reflect(x, async () => { wanted = await want({ memoryIds: [x.m1.id], contextIds: named ? [over.id] : [] }, { from: await local(-1) }); return { form: [wanted] }; }, { more: () => ({ contexts: [over] }) });
      const text = await one("SELECT prosrc FROM pg_proc WHERE proname = 'server_initiative_material_v1'"); assert.ok(text.prosrc.includes('NOT c.is_over OR c.id = ANY (v_row.context_ids)'));
      return { over: (await contextsOf(x.u)).find((c) => c.id === over.id)?.is_over, state: (await one('SELECT context_ids FROM cognition_private.initiatives WHERE id = $1', [wanted.id])).context_ids.includes(over.id) };
    };
    assert.deepEqual([await see(false), await see(true)], [{ over: true, state: false }, { over: true, state: true }]);
  });

  await section(report, 'B1 growing replaces nothing', async () => {
    const u = await unifiedPerson(); await only(u); const [m1, m2] = [fact(), fact()];
    await think(u, 'حكاية', (t) => ({ learned: learned(t, [m1, m2]) }));
    const early = grown([m1.id], []); await form(u, early); const before = await held(early.id);
    const late = grown([m2.id], [early.id, early.id]); await form(u, late);
    assert.deepEqual(await held(early.id), before, 'not its words, its standing, its version or its evidence');
    assert.deepEqual([await sources(late.id), await sources(early.id), await usable(u, [early.id, late.id])], [[early.id], [], [true, true]]);
    const seen = (await think(u, 'كلام', () => ({}), ['اصطناعي'])).m.readings.find((r) => r.id === late.id);
    assert.deepEqual(seen?.grewFrom, [early.id]);
    const third = { ...grown([m1.id], []) }; delete third.grewFrom; await form(u, third);
    assert.deepEqual([(await held(third.id)).status, await sources(third.id)], ['ACTIVE', []], 'as before, without it');
  });

  await section(report, 'B2 only Luna moves the earlier one', async () => {
    const x = await line(); const v = await held(x.first.id);
    await think(x.u, 'مبقتش كده', () => ({ formation: { ...EMPTY, moves: [{ readingId: x.first.id, expectedVersion: v.version, supporting: [], contradicting: [], standing: 'RETIRED' }] } }));
    assert.deepEqual([(await held(x.first.id)).status, (await held(x.first.id)).statement], ['RETIRED', v.statement]);
    assert.deepEqual(await usable(x.u, [x.second.id, x.third.id]), [true, true], 'what grew from it stands on its own');
    const elsewhere = await line();
    const [unknown, stranger] = [grown([x.m3.id], [randomUUID()]), grown([x.m3.id], [elsewhere.free.id])]; await only(x.u);
    await form(x.u, unknown, stranger);
    assert.deepEqual([await held(unknown.id), await held(stranger.id)], [undefined, undefined]);
    await forgetFact(x.u, x.m1.id);
    const barred = grown([x.m3.id], [x.first.id]); const through = grown([x.m3.id], [x.second.id]); await form(x.u, barred, through);
    assert.deepEqual([await held(barred.id), await held(through.id)], [undefined, undefined], 'nothing is formed out of what may not be used');
  });

  await section(report, 'T1 through every step', async () => {
    const x = await line(); assert.deepEqual(await usable(x.u, x.all), [true, true, true, true, true, true]);
    await forgetFact(x.u, x.m1.id);
    const now = [false, false, false, false, true, true];
    assert.deepEqual(await usable(x.u, x.all), now, 'from the deletion itself');
    const text = await everywhere(x.u); for (const r of [x.first, x.second, x.third, x.mixed]) assert.ok(!text.includes(r.statement));
    await work(x.u); assert.deepEqual(await usable(x.u, x.all), now, 'and after the erasure');
    assert.ok(!(await everywhere(x.u)).includes(x.third.statement));
    const later = JSON.stringify((await think(x.u, 'كلام', () => ({}), ['اصطناعي'])).m); for (const r of [x.first, x.second, x.third, x.mixed]) assert.ok(!later.includes(r.statement));
    assert.ok(later.includes(x.beside.statement), 'what is independent is still seen');
  });

  await section(report, 'T2 formed anew from what remains', async () => {
    const x = await line(); await forgetFact(x.u, x.m1.id); await work(x.u);
    assert.ok(await held(x.mixed.id), 'withheld, not destroyed');
    const [anew, further] = [grown([x.m2.id], [x.free.id]), grown([x.m3.id], [])]; await form(x.u, anew, further);
    assert.deepEqual(await usable(x.u, [anew.id, further.id, x.mixed.id]), [true, true, false]);
  });

  await section(report, 'T3 the understanding, or the conversation, deleted', async () => {
    const x = await line(); await remove(x.u, 'SESSION', x.x.s);
    const now = [false, false, false, false, true, true];
    assert.deepEqual(await usable(x.u, x.all), now); await work(x.u); assert.deepEqual(await usable(x.u, x.all), now);
    const y = await line();
    await server('SELECT * FROM public.server_suppress_cognitive_subjects_v1($1, $2, $3, $4::uuid[])', [y.u, randomUUID(), 'READING', [y.second.id]]);
    assert.deepEqual(await usable(y.u, y.all), [true, false, false, true, true, true], 'it, and what grew from it; not what it grew from');
    await work(y.u); assert.deepEqual(await usable(y.u, y.all), [true, false, false, true, true, true]);
    await control(async () => { await replica(() => q('DELETE FROM public.hypotheses WHERE id = $1', [y.free.id])); assert.deepEqual(await usable(y.u, [y.mixed.id, y.beside.id, y.first.id]), [false, false, true], 'one that is gone is known to be gone'); });
  });

  await section(report, 'T4 a forgetting', async () => {
    const x = await line(); const s = await newSession(x.u); await ask(x.u, s);
    assert.deepEqual(await usable(x.u, x.all), [false, false, false, false, false, false], 'held while it is looked for');
    assert.equal(await nameScope(await claimScope(x.u), [x.first.id]), 'NAMED');
    assert.deepEqual(await usable(x.u, x.all), [false, false, false, false, true, true]);
    await work(x.u); assert.deepEqual(await usable(x.u, x.all), [false, false, false, false, true, true]);
  });

  await section(report, 'T5 the permission withdrawn and given again', async () => {
    const x = await line(); await forgetFact(x.u, x.m1.id); await work(x.u);
    await withdraw(x.u); const s = await newSession(x.u); const t = await turn(x.u, s, { content: 'كلام' });
    const given = JSON.stringify((await server("SELECT public.server_living_reply_knowledge_v1($1, $2, $3, false, '{اصطناعي}', NULL, NULL, NULL, 4000) AS k", [x.u, s, t]))[0].k);
    for (const r of [x.first, x.second, x.third, x.mixed, x.beside, x.free]) assert.ok(!given.includes(r.statement));
    assert.equal((await server('SELECT outcome FROM public.server_grant_cognitive_consent_v1($1, $2, $3)', [x.u, randomUUID(), 'COGNITIVE_ANALYSIS_V9297']))[0].outcome, 'GRANTED');
    const back = await usable(x.u, x.all); assert.deepEqual(back.slice(0, 4), [false, false, false, false], 'a permission given again brings back nothing that was deleted');
  });

  await section(report, 'T6 what is over and what was deleted', async () => {
    const u = await unifiedPerson(); await only(u); const [m1, m2] = [fact(), fact()]; const [over, again, kept] = [context('فصل خلص', [memory(m1.id)]), context('فصل رجع', [memory(m1.id)]), context('فصل تاني', [memory(m2.id)])];
    const x = await think(u, 'حكاية', (t) => ({ learned: learned(t, [m1]), contexts: [over, again] }));
    await think(u, 'غيرها', (t) => ({ learned: learned(t, [m2]), contexts: [kept] }));
    await think(u, 'خلصوا', () => ({ contexts: [over, again, kept].map((c) => change(c, { closed: true })) }));
    await think(u, 'رجع', () => ({ contexts: [change(again, { closed: false })] }));
    await remove(u, 'SESSION', x.s);
    for (const step of [0, 1]) {
      const text = JSON.stringify([await reply(u, ['اصطناعي']), (await think(u, 'كلام', () => ({}), ['اصطناعي'], [over.id, again.id, kept.id])).m]);
      for (const w of [over.name, again.name, over.description, again.description, m1.content]) assert.ok(!text.includes(w), `${step}: ${w}`);
      assert.ok(text.includes(kept.name)); await work(u);
    }
    assert.deepEqual([await stored(u, over.name), await stored(u, again.name), await stored(u, kept.name)], [0, 0, 1]);
  });

  await section(report, 'T7 what was written over what grew', async () => {
    const x = await line(); await zone(x.u); await choose(x.u, 'ALLOW');
    const [over, apart] = [context('اتكتب من اللي كبر', [item('READING', x.third.id)]), context('اتكتب من المستقل', [item('READING', x.beside.id)])];
    let [lost, stays] = []; await reflect({ u: x.u }, async () => { [lost, stays] = [await want({ readingIds: [x.third.id] }, { about: 'سبب من اللي كبر' }), await want({ readingIds: [x.beside.id] }, { about: 'سبب مستقل' })]; return { form: [lost, stays] }; }, { more: () => ({ contexts: [over, apart] }) });
    assert.deepEqual([await nameOf(x.u, over), await nameOf(x.u, apart)], [over.name, apart.name]);
    await forgetFact(x.u, x.m1.id);
    for (const step of [0, 1]) {
      const text = await everywhere(x.u);
      for (const w of [over.name, over.description, lost.about]) assert.ok(!text.includes(w), `${step}: ${w}`);
      assert.equal(await nameOf(x.u, apart), apart.name); await work(x.u);
    }
    assert.equal(await stored(x.u, over.name), 0);
    const i = async (id) => one('SELECT state, about FROM cognition_private.initiatives WHERE id = $1', [id]);
    // (0308: a deletion takes the words of every intention; what one rests on decides whether it stands)
    assert.deepEqual([(await i(lost.id)).about, (await i(lost.id)).state === 'WAITING', (await i(stays.id)).state], [null, false, 'WAITING']);
  });

  await section(report, 'P1 how it stands', async () => {
    const x = await line(); const standing = async () => { const k = (await server("SELECT public.server_personal_reply_knowledge_v1($1, true, '{}', NULL, NULL, NULL, '{}', $2::uuid[], '{}', '{}', NULL) AS k", [x.u, [x.first.id]]))[0].k; return k.readings.find((r) => r.id === x.first.id)?.standing; };
    assert.equal(await standing(), 'ACTIVE');
    await think(x.u, 'مش متأكد', () => ({ formation: { ...EMPTY, moves: [{ readingId: x.first.id, expectedVersion: 0, supporting: [], contradicting: [x.m2.id], standing: 'MIXED' }].map((m) => ({ ...m, expectedVersion: x.version ?? 1 })) } })).catch(() => undefined);
    await replica(() => q("UPDATE public.hypotheses SET status = 'WEAK' WHERE id = $1", [x.first.id]));
    assert.equal(await standing(), 'WEAK');
  });

  await section(report, 'N1 NEGATIVE CONTROL: the question as it was', async () => {
    const x = await line(); await forgetFact(x.u, x.m1.id);
    await control(async () => {
      await q('DELETE FROM cognition_private.reading_sources WHERE user_id = $1', [x.u]);
      assert.deepEqual(await usable(x.u, x.all), [false, true, true, true, true, true], 'what grew from the deleted would be given');
    });
    assert.deepEqual(await usable(x.u, x.all), [false, false, false, false, true, true]);
  });
}

runVerifier('0314', async (setStage) => {
  await a.connect();
  await q("SET lock_timeout = '20s'");
  await q("SET statement_timeout = '120s'");
  const report = createScenarioReport('0314', { query: q, restore: async () => { await q('ROLLBACK').catch(() => undefined); await q('RESET ROLE').catch(() => undefined); } });
  setStage('scenarios'); await scenarios(report);
  setStage('account'); await section(report, 'Z1 the account erasure leaves nothing', async () => { await erase(); });
  report.print();

  report.assertAllPassed();
}, async () => {
  try { await q('ROLLBACK').catch(() => undefined); await q('RESET ROLE').catch(() => undefined); await erase(); } finally { await a.end().catch(() => undefined); }
});
