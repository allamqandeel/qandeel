// Real-PostgreSQL verifier for migration 0299 (ISR-01 ARC 2 / Stage 5, Steps 2 and 3): Reflect's claim, what it is shown and its one write.
// Synthetic data only.
//   C0  catalogue: default-deny, cascading, service role only
//   R1  when a stretch is due: a pause, going on elsewhere, or words close to leaving the window; never before it is read
//   R2  one write: facts, a Reading, an open matter, a context, the note and the marker of what was learned
//   R3  all or nothing: a refused part leaves nothing written and the stretch unlearned
//   R4  a forgetting after the claim discards it; the next reading is shown the mark, never the words
//   R5  one worker at a time; a lost worker's stretch is taken again, and its late answer writes nothing
//   R6  a forgetting removes the note, every description and version, and the name of what held the deleted fact, at once
//   R7  contexts: joined, changed, closed; nothing of another person is linked; a description is withheld once its basis changed
//   R8  the separate formation and consolidation passes offer nothing of this person, and offer everybody else's as before
//   R9  a withdrawal of consent erases contexts and note
//   N1  NEGATIVE CONTROL: without the trigger R6 fails
//   Z1  the account erasure leaves nothing
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createScenarioReport } from './verifier-scenarios.mjs';
import { runVerifier } from './public-runtime-verifier-support.mjs';
import { a, activate, call, capture, commandOf, control, count, erase, exchange, fact, finalize, half, newSession, one, open, person, q, replica, rows, section, server, statusOf, turn, unifiedPerson } from './unified-verifier-support.mjs';
import { EMPTY, ago, claim, command, complete, context, contextsOf, material, memory, noteOf, only, read, record, said } from './reflection-verifier-support.mjs';

const TABLES = ['reflections', 'living_contexts', 'living_context_links', 'living_context_versions', 'opening_notes'];
const FUNCTIONS = ['server_claim_reflection_v1', 'server_reflection_material_v1', 'server_complete_reflection_v1', 'server_reflection_topics_done_v1', 'server_release_reflection_v1'];
/** A person whose one exchange was reflected on: a fact, a context holding it, another holding something else, and a note. */
async function understood() {
  const u = await unifiedPerson();
  await only(u);
  const s = await newSession(u);
  const [f, other] = [fact(), fact()];
  const t = await said(u, s, `قلت ${f.content}`);
  const c = await claim();
  const [work, home] = [context('الشغل', [memory(f.id)]), context('البيت', [memory(other.id)])];
  assert.equal(await complete(c, { learned: [{ turnId: t, command: command([f, other]) }], contexts: [work, home], note: [{ sentence: 'هو بيشتغل كتير.', memoryIds: [f.id], readingIds: [] }],
    topics: { topics: [], reattributions: [], openMatters: [], acts: [] } }), 'COMPLETED');
  return { u, s, t, f, other, work, home, c };
}
async function forgets() {
  const { u, s, f, work, home } = await understood();
  await complete({ ...(await (async () => { await said(u, s, 'كلام تاني', 500); return claim(); })()) }, { contexts: [{ ...work, created: false, description: 'وصف جديد', name: null }], topics: { topics: [], reattributions: [], openMatters: [], acts: [] } });
  assert.equal(await count('SELECT count(*) FROM cognition_private.living_context_versions WHERE user_id = $1', [u]), 1);
  const ask = await exchange(u, s, 'انسى الموضوع ده');
  assert.equal(await open(u, ask, 'FORGET', 'انسى الموضوع ده', [f.id]), 'OPENED');
  const yes = await turn(u, s, { content: 'أيوه', status: 'GENERATING' });
  await finalize(u, s, yes, { outcome: 'FORGOTTEN', target: f.id, answers: (await commandOf(ask)).id });
  assert.equal(await statusOf(f.id), 'DELETED');
  assert.equal(await count('SELECT count(*) FROM cognition_private.opening_notes WHERE user_id = $1', [u]), 0, 'the note is gone');
  assert.equal(await count('SELECT count(*) FROM cognition_private.living_contexts WHERE user_id = $1 AND description IS NOT NULL', [u]), 0, 'every description is gone');
  assert.equal(await count('SELECT count(*) FROM cognition_private.living_context_versions WHERE user_id = $1', [u]), 0, 'and what they were before');
  assert.equal((await one('SELECT name FROM cognition_private.living_contexts WHERE id = $1', [work.id])).name, null, 'the name of what held it');
  assert.equal((await one('SELECT name FROM cognition_private.living_contexts WHERE id = $1', [home.id])).name, 'البيت', 'another context keeps its name and what it holds');
  assert.equal(await count('SELECT count(*) FROM cognition_private.reflections WHERE user_id = $1 AND topics IS NOT NULL', [u]), 0);
}

async function scenarios(report) {
  await section(report, 'C0 catalogue', async () => {
    for (const t of TABLES) {
      assert.deepEqual(await one('SELECT relrowsecurity AS rls, pg_get_userbyid(relowner) AS o FROM pg_class WHERE oid = $1::regclass', [`cognition_private.${t}`]), { rls: true, o: 'postgres' });
      assert.equal(await count("SELECT count(*) FROM account_erasure_private.coverage_registry WHERE relation = $1 AND coverage = 'ACCOUNT_CASCADE'", [`cognition_private.${t}`]), 1);
      assert.equal(await count("SELECT count(*) FROM pg_roles r WHERE r.rolname IN ('anon', 'authenticated', 'service_role') AND has_table_privilege(r.rolname, $1, 'SELECT')", [`cognition_private.${t}`]), 0);
    }
    assert.equal(await count(`SELECT count(*) FROM pg_roles r CROSS JOIN pg_proc p WHERE r.rolname IN ('anon', 'authenticated', 'service_role')
      AND p.pronamespace = 'cognition_private'::regnamespace AND has_function_privilege(r.rolname, p.oid, 'EXECUTE')`), 0);
    assert.equal(await count(`SELECT count(*) FROM pg_proc p WHERE p.proname = ANY ($1) AND has_function_privilege('service_role', p.oid, 'EXECUTE')
      AND NOT has_function_privilege('authenticated', p.oid, 'EXECUTE') AND NOT has_function_privilege('anon', p.oid, 'EXECUTE')`, [FUNCTIONS]), FUNCTIONS.length);
  });
  await section(report, 'R1 when a stretch is due', async () => {
    const u = await unifiedPerson();
    await only(u);
    const [s, s2] = [await newSession(u), await newSession(u)];
    const first = await said(u, s, 'أول كلام', 60);
    assert.equal(await claim(), null, 'the conversation goes on');
    const c0 = await claim({ text: 256, budget: 256, quiet: 300_000, onCall: 128 });
    assert.equal(c0, null, 'a few words are no workload');
    await said(u, s, 'كلام طويل '.repeat(60), 50);
    const c1 = await claim({ text: 256 });
    assert.equal(c1.kind, 'STRETCH');
    assert.equal(c1.turns.length, 2, 'whole exchanges, oldest first');
    assert.equal(c1.turns[0].turnId, first);
    assert.deepEqual(c1.units.map((x) => x.speaker), ['USER', 'ASSISTANT', 'USER', 'ASSISTANT']);
    assert.equal(await complete(c1), 'COMPLETED');
    const t3 = await said(u, s, 'كلام تالت', 40);
    assert.equal(await claim(), null);
    await said(u, s2, 'محادثة تانية', 30);
    const c2 = await claim();
    assert.deepEqual([c2.sessionId, c2.turns.map((x) => x.turnId), c2.before.length], [s, [t3], 4], 'going on elsewhere; what was said before is given for its meaning');
    await complete(c2);
    // A message that is not read yet is waited for, and what follows it waits with it.
    const [w] = [await newSession(u)];
    const read1 = await said(u, w, 'مقروءة', 500);
    await said(u, w, 'لسه ما اتقرتش', 450, { unread: true });
    await said(u, w, 'اللي بعدها', 440);
    const c3 = await claim({ quiet: 60_000 });
    assert.equal(c3?.sessionId === w ? c3.turns.length : 0, 0, 'not while it is being read');
    if (c3) await complete(c3);
    await q("UPDATE public.conversation_turns SET created_at = created_at - interval '20 minutes' WHERE session_id = $1", [w]);
    let c4 = await claim({ quiet: 60_000 });
    while (c4 && c4.sessionId !== w) { await complete(c4); c4 = await claim({ quiet: 60_000 }); }
    assert.equal(c4.turns[0].turnId, read1, 'a reading that never came does not hold the rest back');
    assert.equal(c4.turns.length, 2);
    await complete(c4);
    // The call's own window is smaller.
    const k = await newSession(u);
    const line = await call(u, k);
    const h = await half(u, k, line, 0, 'كلام في المكالمة '.repeat(20), 'HIGH');
    await q("UPDATE public.conversation_turns SET status = 'COMPLETED', completed_at = clock_timestamp() WHERE id = $1", [h]);
    await read(u, k, h); await record(u, k, h);
    let c5 = await claim({ onCall: 200 });
    while (c5 && c5.sessionId !== k) { await complete(c5); c5 = await claim({ onCall: 200 }); }
    assert.deepEqual([c5.sessionId, c5.turns[0].channel, c5.turns[0].band], [k, 'CALL', 'HIGH']);
    await complete(c5);
  });
  await section(report, 'R2 one write of everything', async () => {
    const u = await unifiedPerson();
    await only(u);
    const s = await newSession(u);
    const [t1, t2] = [await said(u, s, 'مستني رد الشركة', 700), await said(u, s, 'وقلقان', 690)];
    const c = await claim();
    const m0 = await material(c, ['اصطناعي']);
    assert.deepEqual([m0.known, m0.readings, m0.contexts, m0.note], [[], [], [], []]);
    const [f1, f2] = [fact(), fact()];
    const readingId = randomUUID();
    const held = context('الشغل الجديد', [memory(f1.id), { kind: 'READING', id: readingId }]);
    assert.equal(await complete(c, {
      learned: [{ turnId: t1, command: command([f1]) }, { turnId: t2, command: command([f2], { sources: [{ memoryId: f2.id, turnIds: [t1], memoryIds: [f1.id] }] }) }],
      formation: { ...EMPTY, pendingOpen: [f1.id], readings: [{ id: readingId, statement: 'القلق مرتبط بانتظار الرد.', type: 'INTERPRETIVE', domain: 'GENERAL', supporting: [f1.id, f2.id], contradicting: [] }] },
      contexts: [held, context('مالوش أساس', [memory(randomUUID())])],
      note: [{ sentence: 'مستني رد وقلقان منه.', memoryIds: [f1.id], readingIds: [readingId] }, { sentence: 'جملة على حاجة مش موجودة.', memoryIds: [randomUUID()], readingIds: [] }],
    }), 'COMPLETED');
    for (const f of [f1, f2]) assert.equal(await statusOf(f.id), 'ACTIVE');
    assert.equal(await count('SELECT count(*) FROM public.hypotheses WHERE id = $1 AND user_id = $2', [readingId, u]), 1);
    assert.equal(await count("SELECT count(*) FROM public.memory_retrieval_profiles WHERE memory_id = $1 AND pending_state = 'OPEN'", [f1.id]), 1);
    assert.deepEqual((await contextsOf(u)).map((x) => [x.id, x.name, x.memory_ids, x.reading_ids]), [[held.id, 'الشغل الجديد', [f1.id], [readingId]]], 'a context that rests on nothing is not one');
    assert.deepEqual(await noteOf(u), ['مستني رد وقلقان منه.']);
    assert.equal(await count('SELECT count(*) FROM cognition_private.learned_turns WHERE turn_id = ANY ($1)', [[t1, t2]]), 2);
    assert.equal(await claim(), null, 'learned once');
    assert.equal(await complete(c), 'NO_OP');
    // The next stretch is shown what it touches.
    await said(u, s, 'الرد وصل', 650);
    const next = await claim();
    const m1 = await material(next, ['اصطناعي']);
    assert.deepEqual([m1.known.map((k) => k.id).sort(), m1.readings.map((r) => r.id), m1.contexts.map((x) => x.name), m1.note], [[f1.id, f2.id].sort(), [readingId], ['الشغل الجديد'], ['مستني رد وقلقان منه.']]);
    assert.equal(m1.known.find((k) => k.id === f1.id).pending, 'OPEN');
    await complete(next);
  });
  await section(report, 'R3 all or nothing', async () => {
    const [u, stranger] = [await unifiedPerson(), await unifiedPerson()];
    await only(u);
    const s = await newSession(u);
    const foreign = await said(stranger, await newSession(stranger), 'كلام حد تاني', 30);
    const t = await said(u, s, 'كلام', 700);
    const c = await claim();
    const f = fact();
    await assert.rejects(complete(c, { learned: [{ turnId: t, command: command([f], { sources: [{ memoryId: f.id, turnIds: [foreign], memoryIds: [] }] }) }], contexts: [context('س', [memory(f.id)])], note: [{ sentence: 'ج', memoryIds: [f.id], readingIds: [] }] }));
    await assert.rejects(complete(c, { learned: [{ turnId: foreign, command: command([f]) }] }), /INVALID_REFLECTION/u);
    assert.equal(await count('SELECT (SELECT count(*) FROM public.memories WHERE user_id = $1) + (SELECT count(*) FROM cognition_private.learned_turns WHERE user_id = $1) + (SELECT count(*) FROM cognition_private.living_contexts WHERE user_id = $1)', [u]), 0);
    assert.equal(await complete(c, { learned: [{ turnId: t, command: command([f]) }] }), 'COMPLETED', 'the same worker may still land a right answer');
  });
  await section(report, 'R4 a forgetting after the claim', async () => {
    const u = await unifiedPerson();
    await only(u);
    const s = await newSession(u);
    const t = await said(u, s, 'السر هو الموضوع الاصطناعي', 700);
    const f = fact();
    const old = await newSession(u);
    await capture(u, old, await turn(u, old, { at: ago(7100) }), [f]);
    const c = await claim();
    const ask = await exchange(u, s, 'انسى السر');
    assert.equal(await open(u, ask, 'FORGET', 'انسى السر', [f.id]), 'OPENED');
    assert.equal(await complete(c, { learned: [{ turnId: t, command: command([fact()]) }] }), 'DISCARDED');
    assert.equal(await claim(), null, 'nothing is learned while its words are not found');
    const scope = await one('SELECT id FROM cognition_private.forget_scopes WHERE user_id = $1', [u]);
    const taken = (await server('SELECT public.server_claim_forget_scope_v1(NULL, $1, 48000) AS r', [u]))[0].r;
    assert.equal(taken.scopeId, scope.id);
    await server('SELECT public.server_name_forgotten_words_v1($1, $2, $3::uuid[], $4::jsonb)', [scope.id, u, taken.originTurnIds, JSON.stringify([{ turnId: t, start: 0, end: 5 }])]);
    assert.equal(await claim(), null, 'held while the question can be answered');
    const yes = await turn(u, s, { content: 'أيوه', status: 'GENERATING' });
    await finalize(u, s, yes, { outcome: 'FORGOTTEN', target: f.id, answers: (await commandOf(ask)).id });
    assert.equal(await claim({ quiet: 1000 }), null, 'its last messages are still being read');
    for (const x of await rows('SELECT id, role FROM public.conversation_turns WHERE session_id = $1 AND id <> $2 AND source_turn_id IS DISTINCT FROM $2 ORDER BY created_at', [s, t])) { await read(u, s, x.id); if (x.role === 'USER') await record(u, s, x.id); }
    await new Promise((done) => setTimeout(done, 1100));
    const again = await claim({ quiet: 1000 });
    assert.deepEqual(again.turns.map((x) => x.turnId), [t, ask, yes]);
    assert.ok(again.units.every((x) => !x.text.includes('السر')), 'the words are not shown again');
    assert.equal(again.units[0].withheld, true);
    assert.equal(await complete(again), 'COMPLETED');
  });
  await section(report, 'R5 one worker at a time', async () => {
    const u = await unifiedPerson();
    await only(u);
    const [s, s2] = [await newSession(u), await newSession(u)];
    const t = await said(u, s, 'كلام', 700);
    await said(u, s2, 'كلام تاني', 600);
    const c = await claim();
    assert.equal(await claim(), null, 'the person is being reflected on');
    await q("UPDATE cognition_private.reflections SET lease_until = clock_timestamp() - interval '1 second' WHERE id = $1", [c.reflectionId]);
    const c2 = await claim();
    assert.deepEqual([c2.reflectionId, c2.attempt, c2.sessionId], [c.reflectionId, 2, s]);
    assert.equal(await material(c), null, 'the lost worker reads nothing');
    assert.equal(await complete(c, { learned: [{ turnId: t, command: command([fact()]) }] }), 'NO_OP', 'and writes nothing');
    await q("UPDATE cognition_private.reflections SET lease_until = clock_timestamp() - interval '1 second' WHERE id = $1", [c.reflectionId]);
    assert.equal(await claim(), null, 'a second try waits longer');
    assert.equal(await complete(c2), 'COMPLETED');
    const c3 = await claim();
    assert.equal(c3.sessionId, s2);
    await server('SELECT public.server_release_reflection_v1($1, $2)', [c3.reflectionId, c3.attempt]);
    const c4 = await claim();
    assert.deepEqual([c4.sessionId, c4.attempt], [s2, 1], 'nothing was asked: free again at once');
    await complete(c4, { topics: { topics: [], reattributions: [], openMatters: [], acts: [{}] } });
    const waiting = await claim({ topics: true });
    assert.deepEqual([waiting.kind, waiting.proposal.acts.length], ['TOPICS', 1]);
    await server("SELECT public.server_reflection_topics_done_v1($1, $2, '{\"acts\": [1]}'::jsonb, 60000)", [waiting.reflectionId, waiting.attempt]);
    assert.equal(await claim(), null, 'later');
    await server('SELECT public.server_reflection_topics_done_v1($1, $2, NULL, 0)', [waiting.reflectionId, waiting.attempt]);
    assert.equal(await count('SELECT count(*) FROM cognition_private.reflections WHERE user_id = $1 AND topics IS NOT NULL', [u]), 0);
  });
  await section(report, 'R6 a forgetting removes the derived words', forgets);
  await section(report, 'R7 contexts', async () => {
    const { u, s, f, other, work, home } = await understood();
    const stranger = await understood();
    await only(u);
    await said(u, s, 'كلام', 500);
    let c = await claim();
    const fixed = { old: f.id, ...fact() };
    await complete(c, { learned: [{ turnId: c.turns[0].turnId, command: command([], { correct: [fixed] }) }], contexts: [{ ...home, created: false, name: null, description: null, add: [memory(fixed.id), memory(stranger.f.id)] }] });
    let now = new Map((await contextsOf(u)).map((x) => [x.id, x]));
    assert.equal(now.get(work.id).description, null, 'its basis changed: withheld until it is written again');
    assert.equal(await count("SELECT count(*) FROM cognition_private.living_contexts WHERE id = $1 AND description IS NOT NULL", [work.id]), 1);
    assert.deepEqual(now.get(home.id).memory_ids.sort(), [other.id, fixed.id].sort(), 'nothing of another person');
    assert.deepEqual(await noteOf(u), [], 'the note rested on it');
    await said(u, s, 'كلام', 400);
    c = await claim();
    await complete(c, { contexts: [{ ...home, created: false, name: 'البيت والشغل', description: 'الاتنين واحد', remove: [memory(fixed.id)], add: [], joins: [work.id] }] });
    now = await contextsOf(u);
    assert.deepEqual(now.map((x) => [x.id, x.name, x.description, x.memory_ids]), [[home.id, 'البيت والشغل', 'الاتنين واحد', [other.id]]], 'written over what it holds now, it is given at once (0311); what was taken off stays off');
    await said(u, s, 'كلام', 390);
    c = await claim();
    await complete(c, { contexts: [{ ...home, created: false, name: null, description: null, add: [], closed: true }, { ...stranger.work, created: false, name: 'اختراق' }] });
    // RE-ANCHORED by ISR-01 Stage 7, the refinement (2026-12-26; declared, PO authorization section 3): what is over is no longer lost, it is given as over (0314).
    assert.deepEqual((await contextsOf(u)).map((x) => [x.id, x.is_over]), [[home.id, true]], 'the one closed, marked; the one joined into it never returns');
    assert.equal((await one('SELECT state FROM cognition_private.living_contexts WHERE id = $1', [home.id])).state, 'CLOSED');
    assert.equal((await one('SELECT name FROM cognition_private.living_contexts WHERE id = $1', [stranger.work.id])).name, 'الشغل');
  });
  await section(report, 'R8 the previous passes', async () => {
    const old = await person();
    await activate(old);
    const u = await unifiedPerson();
    await only(u);
    for (const p of [old, u]) {
      const s = await newSession(p);
      await capture(p, s, await turn(p, s, { at: ago(3000) }), [fact()]);
      await q("UPDATE public.conversation_turns SET created_at = created_at - interval '1 hour' WHERE user_id = $1", [p]);
      await q(`INSERT INTO cognition_private.consolidation_work (user_id, session_id, scope_kind, scope_id, trigger, consent_epoch, mode_at_enqueue)
        SELECT $1, $2, 'EPISODE', gen_random_uuid(), 'EPISODE_BOUNDARY', epoch, 'ACTIVE' FROM cognition_private.consent_heads WHERE user_id = $1`, [p, s]);
    }
    const offered = async (u1) => {
      const who = [];
      await q('BEGIN');
      try { for (let i = 0; i < 6; i += 1) { const r = await rows('SELECT user_id FROM public.server_claim_consolidation_work_v1(gen_random_uuid())'); if (r.length === 0 || r[0].user_id === null) break; who.push(r[0].user_id); } } finally { await q('ROLLBACK'); }
      return who.includes(u1);
    };
    assert.deepEqual([await offered(old), await offered(u)], [true, false]);
    assert.equal(await count("SELECT count(*) FROM pg_proc WHERE proname = 'server_claim_formation_episode_v3' AND prosrc LIKE '%NOT cognition_private.unified_v1(e.user_id)%'"), 1);
    await q('DELETE FROM cognition_private.consolidation_work WHERE user_id = ANY ($1)', [[old, u]]);
  });
  await section(report, 'R9 a withdrawal of consent', async () => {
    const { u } = await understood();
    assert.equal((await server('SELECT outcome FROM public.server_erase_cognitive_understanding_now_v1($1, $2)', [u, randomUUID()]))[0].outcome, 'ERASED');
    assert.equal(await claim({ quiet: 1000 }), null);
    assert.equal(await count('SELECT (SELECT count(*) FROM cognition_private.living_contexts WHERE user_id = $1) + (SELECT count(*) FROM cognition_private.opening_notes WHERE user_id = $1)', [u]), 0);
  });
  await section(report, 'N1 NEGATIVE CONTROL', async () => {
    await q('ALTER TABLE cognition_private.suppression_marks DISABLE TRIGGER suppression_marks_erase_derived_words');
    await q('ALTER TABLE cognition_private.forget_scopes DISABLE TRIGGER forget_scopes_erase_derived_words');
    try { await assert.rejects(forgets(), /the note is gone/u); } finally {
      await q('ALTER TABLE cognition_private.suppression_marks ENABLE TRIGGER suppression_marks_erase_derived_words');
      await q('ALTER TABLE cognition_private.forget_scopes ENABLE TRIGGER forget_scopes_erase_derived_words');
    }
  });
  await section(report, 'Z1 the account erasure leaves nothing', async () => {
    await erase();
    for (const t of TABLES) assert.equal(await count(`SELECT count(*) FROM cognition_private.${t}`), 0, t);
  });
}

runVerifier('0299', async (setStage) => {
  await a.connect();
  await q("SET lock_timeout = '20s'");
  await q("SET statement_timeout = '120s'");
  const report = createScenarioReport('0299', { query: q, restore: async () => { await q('ROLLBACK').catch(() => undefined); await q('RESET ROLE').catch(() => undefined); } });
  setStage('scenarios'); await scenarios(report);
  assert.equal((await rows('SELECT 1')).length, 1);
  report.print();
  report.assertAllPassed();
}, async () => {
  try { await q('ROLLBACK').catch(() => undefined); await q('RESET ROLE').catch(() => undefined); await erase(); } finally { await a.end().catch(() => undefined); }
});
