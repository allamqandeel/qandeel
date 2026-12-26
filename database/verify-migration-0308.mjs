// Real-PostgreSQL verifier for migration 0308 (ISR-01 ARC 2 / Stage 6B): what ANDEEL means to come back to the person about.
// Synthetic data only.
//   C0  catalogue: default-deny, the erasure registry, and the commit's one signature
//   F1  formed in the reflection's own commit, on the person's own clock; each entry that is not readable, over, or rests on nothing costs itself
//   F2  no event, kind or matter is needed: one resting only on something long known is stored like any other
//   P1  without a recorded choice nothing is asked and nothing is kept; changing another setting is no choice; Off is
//   V1  changed, moved, let go, kept by silence
//   S1  Reflect sees a waiting one when its conversation concerns it, not otherwise; and one that went by unsaid, once
//   W1  one source of two forgotten, deleted, barred or erased takes the whole intention and its words; one that rests on none of it stays
//   W2  withdrawn while a worker holds it; with the notice of one already said; at the end of consent; when turned Off (memory unchanged)
//   K1  a corrected or ended source withdraws nothing
//   Z1  another zone, summer time, and a zone that does not exist
//   N1  NEGATIVE CONTROLS: without the trigger, and asking for EVERY source to be lost, W1 fails
//   Z9  the consent erasure and the account erasure leave nothing
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createScenarioReport } from './verifier-scenarios.mjs';
import { runVerifier } from './public-runtime-verifier-support.mjs';
import { a, capture, control, count, erase, exchange, fact, finalize, newSession, one, q, replica, rows, section, server, turn, unifiedPerson, withdraw } from './unified-verifier-support.mjs';
import { EMPTY, claim, command, context, material, memory, only, said } from './reflection-verifier-support.mjs';

import { asOwner, choose, complete, forget, get, LINK, local, reading, reflect, settings, state, want, whole, world, zone, ZONE } from './initiative-verifier-support.mjs';

async function scenarios(report) {
  await section(report, 'C0 catalogue', async () => {
    assert.equal(await count(`SELECT count(*) FROM pg_roles r CROSS JOIN pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace WHERE r.rolname IN ('anon', 'authenticated', 'service_role') AND n.nspname = 'cognition_private'
      AND (p.proname LIKE '%initiative%' OR p.proname IN ('person_zone_v1', 'apply_come_back_v1', 'reflection_come_back_v1', 'local_moment_v1', 'memories_now_v1')) AND has_function_privilege(r.rolname, p.oid, 'EXECUTE')`), 0);
    assert.equal(await count("SELECT count(*) FROM information_schema.role_table_grants WHERE table_name = 'initiatives' AND grantee IN ('anon', 'authenticated', 'service_role', 'PUBLIC')"), 0);
    assert.equal(await count("SELECT count(*) FROM account_erasure_private.coverage_registry WHERE relation = 'cognition_private.initiatives' AND coverage = 'ACCOUNT_CASCADE'"), 1);
    assert.deepEqual(await rows(`SELECT p.pronargs::int AS n, has_function_privilege('service_role', p.oid, 'EXECUTE') AS server, has_function_privilege('authenticated', p.oid, 'EXECUTE') AS person
      FROM pg_proc p WHERE p.proname = 'server_complete_reflection_v1'`), [{ n: 8, server: true, person: false }]);
    assert.deepEqual(await rows("SELECT has_function_privilege('authenticated', p.oid, 'EXECUTE') AS person, has_function_privilege('anon', p.oid, 'EXECUTE') AS nobody, has_function_privilege('service_role', p.oid, 'EXECUTE') AS server FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace WHERE p.proname = 'set_own_proactive_choice_v1' AND n.nspname = 'public'"),
      [{ person: true, nobody: false, server: false }]);
    assert.ok((await rows("EXPLAIN SELECT id FROM cognition_private.initiatives WHERE state IN ('WAITING', 'CLAIMED') AND next_at <= now()")).length > 0);
  });
  await section(report, 'F1 formed on their own clock', async () => {
    const x = await world();
    const bad = {};
    let good; let day;
    const r = await reflect(x, async ({ unit, m }) => {
      assert.equal(m.comeBack.less, false); assert.deepEqual(m.comeBack.waiting, []);
      assert.equal(m.comeBack.now.slice(0, 13), (await local(0)).slice(0, 13), 'the hour is theirs');
      good = await want({ memoryIds: [x.m1.id], unitIds: [unit] });
      const date = (await local(72)).slice(0, 10);
      day = await want({ unitIds: [unit] }, { from: date, until: date });
      for (const [name, change] of Object.entries({ unreadable: { from: 'بكرة' }, impossible: { from: '2026-13-45' }, backwards: { from: good.until, until: good.from }, over: { from: await local(-9), until: await local(-3) },
        nothing: { unitIds: [] }, unknown: { unitIds: [], memoryIds: [randomUUID()] }, wordless: { about: null } })) bad[name] = { ...await want({ unitIds: [unit] }), ...change };
      return { form: [good, ...Object.values(bad), day] };
    });
    const i = await get(good.id);
    assert.equal(i.state, 'WAITING'); assert.equal(i.about, good.about); assert.deepEqual(i.unit_ids, [r.unit]);
    assert.equal(await count(`SELECT count(*) FROM cognition_private.initiatives WHERE id = $1 AND to_char(from_at AT TIME ZONE $2, 'YYYY-MM-DD"T"HH24:MI') = $3 AND next_at = from_at`, [good.id, ZONE, good.from]), 1);
    const d = await one("SELECT to_char(from_local, 'HH24:MI') AS a, to_char(until_local, 'HH24:MI') AS b FROM cognition_private.initiatives WHERE id = $1", [day.id]);
    assert.deepEqual(d, { a: '00:00', b: '23:59' }, 'a day alone is that day');
    for (const [name, b] of Object.entries(bad)) assert.equal(await get(b.id), undefined, name);
  });
  await section(report, 'F2 from understanding alone', async () => {
    const x = await world();
    const r0 = await reading(x.u, [x.m1, x.m2]);
    const [old, understood] = [await want({ memoryIds: [x.m2.id] }), await want({ readingIds: [r0] })];
    await reflect(x, { form: [old, understood] }, { words: 'صباح الخير' });
    assert.equal((await get(old.id)).state, 'WAITING'); assert.equal((await get(understood.id)).state, 'WAITING');
    // Through a context: what it was written from is what the intention rests on.
    const c = context('البيت', [memory(x.m1.id), memory(x.m2.id)]);
    const viaContext = await want({ contextIds: [c.id] });
    await reflect(x, { form: [viaContext] }, { more: () => ({ contexts: [c] }), words: 'صباح النور' });
    assert.deepEqual((await get(viaContext.id)).memory_ids, [x.m1.id, x.m2.id].sort());
  });
  await section(report, 'P1 permission', async () => {
    const x = await world({ choice: null });
    const w = await want({ memoryIds: [x.m1.id] });
    assert.equal((await reflect(x, { form: [w] })).m.comeBack, null, 'never asked: she is not asked for any');
    assert.equal(await get(w.id), undefined, 'and none is kept');
    await settings(x.u, 'ALLOW', false);
    assert.equal((await one('SELECT proactive_chosen_at AS at FROM public.activity_preferences WHERE user_id = $1', [x.u])).at, null, 'another setting is no choice');
    assert.equal((await reflect(x, { form: [w] })).m.comeBack, null);
    await settings(x.u, 'REDUCE', false);
    assert.equal((await reflect(x, { form: [w] })).m.comeBack.less, true, 'less is permission, and their wish is told');
    assert.equal((await get(w.id)).state, 'WAITING');
    const at = (await one('SELECT proactive_chosen_at AS at FROM public.activity_preferences WHERE user_id = $1', [x.u])).at;
    await settings(x.u, 'REDUCE', true);
    assert.deepEqual((await one('SELECT proactive_chosen_at AS at FROM public.activity_preferences WHERE user_id = $1', [x.u])).at, at, 'saved again unchanged: the same choice');
    // The page saves every setting at once: what follows the choice in the statement is kept too (an edit of 0308 once swallowed shared_alerts).
    for (const shared of [false, true]) { await settings(x.u, 'REDUCE', shared); assert.equal((await one('SELECT shared_alerts AS v FROM public.activity_preferences WHERE user_id = $1', [x.u])).v, shared, 'the setting they changed is saved'); }
    const y = await world({ z: null });
    assert.equal((await reflect(y, null)).m.comeBack, null, 'nobody whose clock is unknown');
    const z = await world({ choice: 'OFF' });
    assert.equal((await reflect(z, null)).m.comeBack, null);
    await assert.rejects(asOwner(x.u, "SELECT * FROM public.set_own_proactive_choice_v1('MORE')"), /ACTIVITY_PREFERENCES_INVALID/u);
    await assert.rejects(asOwner(x.u, "UPDATE public.activity_preferences SET proactive_chosen_at = now()"), /permission denied/u);
  });
  await section(report, 'V1 changed, moved, let go, kept', async () => {
    const x = await world();
    const [kept, moved, reworded, dropped] = [await want({ memoryIds: [x.m1.id] }), await want({ memoryIds: [x.m1.id] }), await want({ memoryIds: [x.m1.id] }), await want({ memoryIds: [x.m1.id] })];
    await reflect(x, { form: [kept, moved, reworded, dropped] });
    const [from, until] = [await local(90), await local(99)];
    const { m } = await reflect(x, { change: [{ id: moved.id, from, until }, { id: reworded.id, about: 'سبب بكلام تاني', memoryIds: [x.m2.id] }], letGo: [dropped.id, randomUUID()] });
    assert.equal(m.comeBack.waiting.length, 4); assert.deepEqual(m.comeBack.waiting.find((w) => w.id === kept.id), { id: kept.id, about: kept.about, from: kept.from, until: kept.until, passed: false, memoryIds: [x.m1.id], readingIds: [], contextIds: [] });
    assert.deepEqual(await state(kept.id), ['WAITING', null, kept.about]);
    const [a1, b1] = [await get(moved.id), await get(reworded.id)];
    assert.equal(a1.about, moved.about); assert.equal(await count("SELECT count(*) FROM cognition_private.initiatives WHERE id = $1 AND to_char(from_local, 'YYYY-MM-DD\"T\"HH24:MI') = $2 AND next_at = from_at", [moved.id, from]), 1);
    assert.equal(b1.about, 'سبب بكلام تاني'); assert.deepEqual(b1.memory_ids, [x.m1.id, x.m2.id].sort(), 'what it came from stays with it');
    assert.deepEqual(await state(dropped.id), ['LET_GO', 'IN_REFLECTION', null]); assert.deepEqual((await get(dropped.id)).memory_ids, []);
    const other = await world();
    await reflect(other, { letGo: [kept.id], change: [{ id: kept.id, about: 'كلام غيره' }] });
    assert.deepEqual(await state(kept.id), ['WAITING', null, kept.about], 'nobody else reaches it');
  });
  await section(report, 'S1 what Reflect sees', async () => {
    const x = await world();
    const mine = await want({ memoryIds: [x.m1.id] });
    const first = await reflect(x, { form: [mine] });
    const apart = await want({}); // resting on a conversation this one is not
    await q("INSERT INTO cognition_private.initiatives (id, user_id, about, unit_ids, from_local, until_local, from_at, until_at, next_at) VALUES ($1, $2, 'سبب', $3, now() + interval '1 day', now() + interval '2 days', now() + interval '1 day', now() + interval '2 days', now() + interval '1 day')", [apart.id, x.u, [first.unit]]);
    const seen = async (budgetless = false) => { const r = await reflect(x, null); return r.m.comeBack.waiting.map((w) => w.id).sort(); };
    assert.deepEqual(await seen(), [mine.id], 'the one this request already concerns');
    // Went by unsaid: shown once, with what held it known to the record.
    await q("UPDATE cognition_private.initiatives SET until_at = now() - interval '1 minute', from_at = now() - interval '1 day', next_at = now(), held_by = 'QUIET_HOURS' WHERE id = $1", [apart.id]);
    const r = await reflect(x, ({ m }) => ({ seen: m.comeBack.waiting.filter((w) => w.passed).map((w) => w.id) }));
    assert.deepEqual(r.m.comeBack.waiting.filter((w) => w.passed).map((w) => w.id), [apart.id]);
    assert.deepEqual(await state(apart.id), ['LAPSED', 'SEEN', null]);
    assert.deepEqual(await seen(), [mine.id], 'and never again');
  });
  const lost = async (x, id, why = 'SOURCE_LOST') => { assert.deepEqual(await state(id), ['WITHDRAWN', why, null]); const i = await get(id); assert.deepEqual([i.memory_ids, i.reading_ids, i.unit_ids, i.context_ids], [[], [], [], []]); };
  /** Two intentions: one resting on what will be lost and on something kept, one resting only on what is kept. */
  const two = async () => { const x = await world(); const r0 = await reading(x.u, [x.m1, x.m2]); const [both, viaReading, apart] = [await want({ memoryIds: [x.m1.id, x.m2.id] }), await want({ readingIds: [r0] }), await want({ memoryIds: [x.m2.id] })];
    await reflect(x, { form: [both, viaReading, apart] }); return { ...x, both, viaReading, apart }; };
  await section(report, 'W1 one source lost is enough', async () => {
    const x = await two();
    await forget(x.u, x.s, x.m1.id, [whole(x.t1, 'المطعم القديم وصاحبه')]);
    await lost(x, x.both.id); await lost(x, x.viaReading.id);
    assert.deepEqual(await state(x.apart.id), ['WAITING', null, null], 'the other one stays, without the words that might tell it');
    // Only words were forgotten (no Memory of them): the unit it rests on.
    const y = await world(); let w; let keep;
    const r = await reflect(y, async ({ unit }) => { w = await want({ unitIds: [unit], memoryIds: [y.m2.id] }); keep = await want({ memoryIds: [y.m2.id] }); return { form: [w, keep] }; }, { words: 'سر صغير' });
    await forget(y.u, y.s, y.m1.id, [{ turnId: r.t, start: 0, end: 3 }]);
    await lost(y, w.id); assert.equal((await get(keep.id)).state, 'WAITING');
    // The conversation it came from is deleted, even in part.
    const d = await world(); let k; let k2;
    const rd = await reflect(d, async ({ unit }) => { k = await want({ unitIds: [unit], memoryIds: [d.m2.id] }); k2 = await want({ memoryIds: [d.m2.id] }); return { form: [k, k2] }; });
    await q("INSERT INTO cognition_private.suppression_marks (user_id, subject_kind, subject_id, reason, command_id) VALUES ($1, 'SESSION', $2, 'OWNER_DELETION', $3)", [d.u, rd.s, randomUUID()]);
    await lost(d, k.id); assert.equal((await get(k2.id)).state, 'WAITING');
    // The row itself is gone (after the erasure run): it can neither be shown nor formed again on it.
    const g = await two();
    await replica(() => q('DELETE FROM public.memories WHERE id = $1', [g.m1.id]));
    assert.equal(await count('SELECT count(*) FROM cognition_private.initiatives i WHERE i.id = $1 AND cognition_private.initiative_sources_stand_v1(i.user_id, i.memory_ids, i.reading_ids, i.unit_ids)', [g.both.id]), 0);
    const { m } = await reflect(g, null); assert.equal(m.comeBack.waiting.some((v) => v.id === g.both.id), false);
  });
  const held = (id) => q("UPDATE cognition_private.initiatives SET state = 'CLAIMED', attempt = 1, lease_until = now() + interval '3 minutes', mark = '{}' WHERE id = $1", [id]);
  const spoken = async (x, id) => { const t = await turn(x.u, x.s, { role: 'ASSISTANT', content: 'افتكرتك النهارده' });
    await q("SELECT cognition_private.end_initiative_v1($1, 'SPOKEN', 'SPOKEN')", [id]); await q("UPDATE cognition_private.initiatives SET activity = 'PUBLISHED', turn_id = $2 WHERE id = $1", [id, t]);
    assert.equal((await server(`SELECT outcome FROM public.server_publish_activity_candidate_v1($1, $2, $3, 'QANDEEL', 'PROACTIVE', 2, false, false, 'PERSONAL', NULL, NULL, NULL, 'PERSONAL_CONVERSATION', NULL, 'QANDEEL', 'بدأ أنديل حديثًا معك.', 'ANDEEL started a conversation with you.', NULL, NULL, false, 'L1', now(), NULL)`, [x.u, id, `initiative:${id}`]))[0].outcome, 'PUBLISHED'); return t; };
  const notice = async (u) => (await rows('SELECT withdrawn_at IS NOT NULL AS gone FROM public.activity_items WHERE user_id = $1', [u])).map((r) => r.gone);
  await section(report, 'W2 held, said, consent, Off', async () => {
    const x = await two(); await held(x.both.id); await spoken(x, x.viaReading.id);
    await forget(x.u, x.s, x.m1.id, [whole(x.t1, 'المطعم القديم وصاحبه')]);
    await lost(x, x.both.id); assert.equal((await get(x.both.id)).lease_until, null, 'its worker holds nothing any more');
    const s1 = await get(x.viaReading.id); assert.deepEqual([s1.state, s1.activity], ['SPOKEN', 'WITHDRAWN']); assert.deepEqual(await notice(x.u), [true]);
    const c = await two(); await held(c.apart.id); await spoken(c, c.both.id); await withdraw(c.u);
    await lost(c, c.apart.id, 'CONSENT_ENDED'); await lost(c, c.viaReading.id, 'CONSENT_ENDED'); assert.deepEqual(await notice(c.u), [true]);
    const o = await two(); await held(o.apart.id);
    const facts = () => rows('SELECT id, status, content, updated_at FROM public.memories WHERE user_id = $1 ORDER BY id', [o.u]); const before = await facts();
    await settings(o.u, 'OFF');
    await lost(o, o.apart.id, 'TURNED_OFF'); await lost(o, o.both.id, 'TURNED_OFF'); assert.deepEqual(await facts(), before, 'no memory is touched');
  });
  await section(report, 'K1 corrected or ended is not lost', async () => {
    const x = await two();
    const right = fact(); const t = await exchange(x.u, x.s, 'تصحيح');
    await capture(x.u, x.s, t, [], [{ old: x.m1.id, ...right }]);
    await q("UPDATE public.memory_retrieval_profiles SET ended_at = now(), temporal = 'PAST', ended_execution_id = (SELECT id FROM public.post_response_intelligence_executions WHERE user_id = $2 LIMIT 1) WHERE memory_id = $1", [x.m2.id, x.u]);
    for (const w of [x.both, x.viaReading, x.apart]) assert.equal((await get(w.id)).state, 'WAITING');
    const { m } = await reflect(x, null);
    assert.ok(m.comeBack.waiting.find((w) => w.id === x.both.id).memoryIds.includes(right.id), 'she is shown what says it now');
    // The corrected record's old words are forgotten: it goes, as one chain.
    await forget(x.u, x.s, right.id, [whole(t, 'تصحيح')]);
    await lost(x, x.both.id);
  });
  await section(report, 'Z1 zones and summer time', async () => {
    const x = await world(); const w = await want({ memoryIds: [x.m1.id] }); await reflect(x, { form: [w] });
    assert.equal((await zone(x.u, 'Not/AZone'))[0].r, false); assert.equal((await zone(x.u))[0].r, false, 'unchanged: nothing to do');
    assert.equal((await zone(x.u, 'America/New_York'))[0].r, true);
    assert.equal(await count(`SELECT count(*) FROM cognition_private.initiatives WHERE id = $1 AND to_char(from_at AT TIME ZONE 'America/New_York', 'YYYY-MM-DD"T"HH24:MI') = $2 AND next_at = from_at`, [w.id, w.from]), 1, 'the same hour where they are now');
    // 02:30 does not exist on the night clocks go forward, 01:30 happens twice when they go back: both are one readable moment.
    const r = await one("SELECT cognition_private.local_moment_v1('2027-03-14T02:30', false) AT TIME ZONE 'America/New_York' AS a, cognition_private.local_moment_v1('2027-11-07T01:30', false) AT TIME ZONE 'America/New_York' AS b");
    assert.ok(r.a instanceof Date && r.b instanceof Date);
  });
  await section(report, 'N1 negative controls', async () => {
    const x = await world(); const w = await want({ memoryIds: [x.m1.id, x.m2.id] });
    await control(async () => {
      await q("INSERT INTO cognition_private.initiatives (id, user_id, about, memory_ids, from_local, until_local, from_at, until_at, next_at) VALUES ($1, $2, 'سبب', $3, now(), now(), now(), now(), now())", [w.id, x.u, [x.m1.id, x.m2.id]]);
      await q('ALTER TABLE cognition_private.suppression_marks DISABLE TRIGGER suppression_marks_erase_derived_words');
      await q('ALTER TABLE cognition_private.forget_scopes DISABLE TRIGGER forget_scopes_erase_derived_words'); // a deleted Memory opens a forgetting of its origin (0297): the second guard
      await q("INSERT INTO cognition_private.suppression_marks (user_id, subject_kind, subject_id, reason, command_id) VALUES ($1, 'MEMORY', $2, 'OWNER_DELETION', $3)", [x.u, x.m1.id, randomUUID()]);
      assert.equal((await get(w.id)).state, 'WAITING', 'without the trigger it would wait on');
      assert.equal((await one('SELECT cognition_private.initiative_sources_stand_v1($1, $2::uuid[], $3::uuid[], $3::uuid[]) AS ok', [x.u, [x.m1.id, x.m2.id], []])).ok, false, 'and every read of it still refuses it');
      assert.equal((await one('SELECT count(*)::int AS n FROM cognition_private.servable_memory_ids_v1($1, $2::uuid[])', [x.u, [x.m1.id, x.m2.id]])).n, 1, 'though one of its two sources is still given: "every source lost" would have let it pass');
    });
  });
  await section(report, 'Z8 the consent erasure', async () => {
    const x = await two();
    const run = (origin) => q("SELECT cognition_private.erase_knowledge_organization_v1(jsonb_populate_record(NULL::cognition_private.erasure_runs, jsonb_build_object('id', gen_random_uuid(), 'user_id', $1::uuid, 'origin', $2::text, 'requested_at', now())))", [x.u, origin]);
    await run('OWNER_DELETION'); assert.equal(await count('SELECT count(*) FROM cognition_private.initiatives WHERE user_id = $1', [x.u]), 3, 'a deletion takes only what rested on it');
    await run('CONSENT_ERASURE'); assert.equal(await count('SELECT count(*) FROM cognition_private.initiatives WHERE user_id = $1', [x.u]), 0);
  });
}

runVerifier('0308', async (setStage) => {
  await a.connect();
  await q("SET lock_timeout = '20s'");
  await q("SET statement_timeout = '120s'");
  const report = createScenarioReport('0308', { query: q, restore: async () => { await q('ROLLBACK').catch(() => undefined); await q('RESET ROLE').catch(() => undefined); } });
  setStage('scenarios'); await scenarios(report);
  setStage('account'); await section(report, 'Z9 the account erasure leaves nothing', async () => {
    assert.ok(await count('SELECT count(*) FROM cognition_private.initiatives') > 10);
    await erase(); assert.equal(await count('SELECT count(*) FROM cognition_private.initiatives'), 0); });
  report.print();
  report.assertAllPassed();
}, async () => {
  try { await q('ROLLBACK').catch(() => undefined); await q('RESET ROLE').catch(() => undefined); await erase(); } finally { await a.end().catch(() => undefined); }
});
