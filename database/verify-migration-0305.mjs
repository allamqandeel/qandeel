// Real-PostgreSQL verifier for migration 0305 (ISR-01 ARC 2 / Stage 6A, WP6A.2 - 6A.4): setting aside, looking again, what was asked for, and a
// note that may rest on words. Synthetic data only.
//   C0  catalogue: default-deny; what is new says nothing about any item yet
//   A1  a set-aside item is active, visible, findable and marked; it is no nearest guess, no context brings it and the note lets it go
//   A2  the next reflection has it only when a reply of the stretch was given it; brought back, it is where it was
//   A3  knowledge written again in the words of a set-aside item is that item, brought back, never a second one
//   A4  forgetting reaches a set-aside item as any other
//   L1  what the conversation touches first; then what was to be looked at again; then what was not looked at for longest
//   L2  what is due comes once and hides nothing; an item's date moves only when a completed reflection had it
//   K1  asked for: by command, by Luna, inherited by a correction and by many corrected into one
//   N1  a sentence resting on the person's words alone is given; forgotten or barred words, or no words of theirs, take it away
//   N2  a set-aside item of another person, or one that is gone, is not touched
//   X1  NEGATIVE CONTROL: without the mark the item is a nearest guess and shown again
//   Z1  the account erasure leaves nothing
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createScenarioReport } from './verifier-scenarios.mjs';
import { runVerifier } from './public-runtime-verifier-support.mjs';
import { a, count, erase, fact, newSession, one, q, replica, rows, section, server, statusOf, unifiedPerson } from './unified-verifier-support.mjs';
import { claim, command, complete, context, contextsOf, material, memory, noteOf, only, said } from './reflection-verifier-support.mjs';

const profile = (id) => one('SELECT set_aside_at IS NOT NULL AS aside, look_again_at, shown_at, asked_at IS NOT NULL AS asked FROM public.memory_retrieval_profiles WHERE memory_id = $1', [id]);
/** One stretch of the person's own, reflected on. */
async function stretch(u, s, words, commandOf, rest = {}) {
  const t = await said(u, s, words, 600);
  const c = await claim();
  assert.equal(c?.sessionId, s);
  const shown = await material(c, rest.terms ?? []);
  assert.equal(await complete(c, { learned: [{ turnId: t, command: commandOf(shown, t) }], contexts: rest.contexts ?? [], note: rest.note?.(c) ?? null }), 'COMPLETED');
  return { t, c, shown };
}
async function world(n = 3) {
  const u = await unifiedPerson(); await only(u);
  const s = await newSession(u);
  const facts = Array.from({ length: n }, () => fact());
  const home = context('الشغل', facts.slice(0, 2).map((f) => memory(f.id)));
  await stretch(u, s, 'كلام أول', () => command(facts), { contexts: [home], note: () => [{ sentence: 'جملة على التانية.', memoryIds: [facts[1].id], readingIds: [] }] });
  return { u, s, facts, home };
}
const living = async (u, s, terms) => {
  const t = await one("SELECT id FROM public.conversation_turns WHERE session_id = $1 AND role = 'USER' ORDER BY created_at DESC, id DESC LIMIT 1", [s]);
  return (await server('SELECT public.server_living_reply_knowledge_v1($1, $2, $3, true, $4::text[], NULL, NULL, NULL, 0) AS k', [u, s, t.id, terms]))[0].k;
};
const nearest = async (u, terms) => (await server("SELECT public.server_personal_reply_knowledge_v1($1, true, $2::text[], NULL, NULL, NULL, '{}', '{}', '{}', '{}', NULL) AS k", [u, terms]))[0].k;

async function scenarios(report) {
  await section(report, 'C0 catalogue', async () => {
    assert.equal(await count(`SELECT count(*) FROM pg_roles r CROSS JOIN pg_proc p WHERE r.rolname IN ('anon', 'authenticated', 'service_role')
      AND p.proname IN ('apply_item_standing_v1', 'asked_successors_v1', 'asked_to_remember_v1') AND has_function_privilege(r.rolname, p.oid, 'EXECUTE')`), 0);
    assert.equal(await count("SELECT count(*) FROM information_schema.columns WHERE table_name = 'memory_retrieval_profiles' AND column_name IN ('set_aside_at', 'look_again_at', 'shown_at', 'asked_at') AND is_nullable = 'YES' AND column_default IS NULL"), 4);
    assert.equal(await count("SELECT count(*) FROM pg_roles r WHERE r.rolname IN ('anon', 'authenticated') AND has_table_privilege(r.rolname, 'public.memory_retrieval_profiles', 'UPDATE')"), 0);
  });
  await section(report, 'A1 what setting aside does and does not', async () => {
    const { u, s, facts: [f1, f2, f3], home } = await world();
    assert.deepEqual(await noteOf(u), ['جملة على التانية.']);
    await stretch(u, s, 'كلام تاني', () => ({ ...command([]), p_set_aside_ids: [f2.id] }));
    assert.equal(await statusOf(f2.id), 'ACTIVE');
    assert.equal((await profile(f2.id)).aside, true);
    assert.equal(await count('SELECT count(*) FROM public.memories WHERE id = $1 AND expires_at IS NULL', [f2.id]), 1);
    assert.equal((await one('SELECT ended_at FROM public.memory_retrieval_profiles WHERE memory_id = $1', [f2.id])).ended_at, null, 'not an ending');
    assert.deepEqual(await noteOf(u), [], 'the note lets it go');
    const [c] = await contextsOf(u);
    assert.deepEqual([c.id, c.memory_ids, c.description], [home.id, [f1.id], 'وصف الشغل'], 'what the context says stands');
    const k = await nearest(u, ['اصطناعي']);
    const found = k.items.find((x) => x.id === f2.id);
    assert.ok(k.found.includes(f2.id), 'the search finds it');
    assert.equal(found.setAside, true);
    assert.equal(k.items.find((x) => x.id === f1.id).setAside, false);
    assert.equal(k.nearest.includes(f2.id), false, 'no guess brings it');
    assert.ok((await living(u, s, ['اصطناعي'])).items.some((x) => x.id === f2.id && x.setAside), 'the reply has it, marked');
    assert.equal(await count('SELECT count(*) FROM cognition_private.servable_memory_ids_v1($1, $2)', [u, [f2.id, f3.id]]), 2);
  });
  await section(report, 'A2 out of the ordinary list, back when a reply had it', async () => {
    const { u, s, facts: [f1, f2, f3] } = await world();
    await stretch(u, s, 'كلام تاني', () => ({ ...command([]), p_set_aside_ids: [f1.id] }));
    const { shown } = await stretch(u, s, 'كلام تالت', () => command([]), { terms: ['اصطناعي'] });
    assert.deepEqual(shown.known.map((x) => x.id).sort(), [f2.id, f3.id].sort(), 'not even for a word it shares');
    const t = await said(u, s, 'فاكر الموضوع ده', 500);
    await q('INSERT INTO cognition_private.turn_memory_supplies (source_turn_id, user_id, memory_ids) VALUES ($1, $2, $3)', [t, u, [f1.id]]);
    const c = await claim();
    const m = await material(c);
    assert.deepEqual([m.known[0].id, m.known[0].setAside, m.known[0].lookedAgain], [f1.id, true, false]);
    assert.equal(await complete(c, { learned: [{ turnId: t, command: { ...command([]), p_brought_back_ids: [f1.id] } }] }), 'COMPLETED');
    assert.equal((await profile(f1.id)).aside, false);
    assert.ok((await contextsOf(u))[0].memory_ids.includes(f1.id), 'where it was');
  });
  await section(report, 'A3 written again', async () => {
    const { u, s, facts: [f1, f2, f3] } = await world();
    await stretch(u, s, 'كلام تاني', () => ({ ...command([]), p_set_aside_ids: [f1.id, f2.id] }));
    await stretch(u, s, 'كلام تالت', () => command([{ ...fact(), content: f1.content }]));
    assert.equal(await count("SELECT count(*) FROM public.memories WHERE user_id = $1 AND status = 'ACTIVE'", [u]), 3, 'no second one');
    assert.deepEqual([(await profile(f1.id)).aside, (await profile(f2.id)).aside, (await profile(f3.id)).aside], [false, true, false]);
  });
  await section(report, 'A4 forgetting', async () => {
    const { u, s, facts: [f1] } = await world();
    await stretch(u, s, 'كلام تاني', () => ({ ...command([]), p_set_aside_ids: [f1.id] }));
    await q('SELECT 1 FROM public.server_mark_memory_deleted_v1($1, $2)', [u, f1.id]);
    assert.equal(await statusOf(f1.id), 'DELETED');
    assert.equal((await nearest(u, ['اصطناعي'])).items.some((x) => x.id === f1.id), false);
    await stretch(u, s, 'كلام تالت', () => ({ ...command([]), p_brought_back_ids: [f1.id], p_shown_ids: [f1.id] }));
    assert.equal(await statusOf(f1.id), 'DELETED');
  });
  await section(report, 'L1 and L2 the order of what is left, and what is due', async () => {
    const { u, s, facts: [f1, f2, f3] } = await world();
    await q('DELETE FROM public.memory_retrieval_terms WHERE user_id = $1', [u]);
    await q('DELETE FROM cognition_private.living_context_links WHERE user_id = $1', [u]);
    await q("UPDATE public.memory_retrieval_profiles SET shown_at = clock_timestamp() - CASE memory_id WHEN $1 THEN interval '1 day' WHEN $2 THEN interval '9 days' ELSE interval '5 days' END WHERE user_id = $3", [f1.id, f2.id, u]);
    const order = async (words, more) => (await stretch(u, s, words, (m) => ({ ...command([]), ...more?.(m) }))).shown.known;
    assert.deepEqual((await order('كلام')).map((x) => [x.id, x.lookedAgain]), [[f2.id, true], [f3.id, true], [f1.id, true]], 'the longest ago first');
    assert.equal(await count('SELECT count(*) FROM public.memory_retrieval_profiles WHERE user_id = $1 AND shown_at > clock_timestamp() - interval \'1 hour\'', [u]), 0, 'the write says what was shown; the read moves nothing');
    await order('كلام', () => ({ p_look_again_ids: [f1.id], p_look_again_days: ['3'] }));
    assert.equal((await order('كلام'))[0].id, f2.id, 'not before its day');
    await q("UPDATE public.memory_retrieval_profiles SET look_again_at = clock_timestamp() - interval '1 minute' WHERE memory_id = $1", [f1.id]);
    assert.equal((await nearest(u, [])).items.some((x) => x.id === f1.id), (await nearest(u, [])).items.some((x) => x.id === f3.id), 'being due hides nothing and brings nothing to a reply');
    const due = await order('كلام', (m) => ({ p_shown_ids: m.known.map((x) => x.id) }));
    assert.equal(due[0].id, f1.id, 'its day has come');
    assert.deepEqual([(await profile(f1.id)).look_again_at, await count("SELECT count(*) FROM public.memory_retrieval_profiles WHERE user_id = $1 AND shown_at > clock_timestamp() - interval '1 minute'", [u])], [null, 3], 'once');
  });
  await section(report, 'K1 asked for', async () => {
    const { u, s, facts: [f1, f2, f3] } = await world();
    const [g, h] = [randomUUID(), randomUUID()];
    await stretch(u, s, 'افتكر دي', () => ({ ...command([]), p_asked_ids: [f1.id] }));
    await stretch(u, s, 'بتاعة المصنع مش المكتب', () => command([], { correct: [{ old: f1.id, id: g, content: `معلومة متصلحة ${g.slice(0, 8)}.` }] }));
    assert.deepEqual([(await profile(g)).asked, (await profile(f2.id)).asked], [true, false]);
    const { shown } = await stretch(u, s, 'كلام', () => {
      const c = command([], { correct: [{ old: f3.id, id: h, content: `معلومة واحدة ${h.slice(0, 8)}.` }] });
      return { ...c, p_ended_memory_ids: [g], p_lineage: { sources: [], supersedes: [{ memoryId: h, targetIds: [g] }] } };
    });
    assert.equal(shown.known.find((x) => x.id === g).asked, true);
    assert.equal((await profile(h)).asked, true, 'many into one');
  });
  await section(report, 'N1 a note resting on words', async () => {
    const { u, s } = await world();
    const unitsOf = (c, speaker) => c.units.filter((x) => x.speaker === speaker).map((x) => x.cuId);
    const line = (sentence, unitIds) => ({ sentence, memoryIds: [], readingIds: [], unitIds });
    await stretch(u, s, 'مرهق جدا', () => command([]), { note: () => [line('من ولا حاجة.', [randomUUID()])] });
    assert.equal(await count('SELECT count(*) FROM cognition_private.opening_notes WHERE user_id = $1', [u]), 0, 'a sentence resting on nothing is not kept, and costs only itself');
    const u2 = await unifiedPerson(); await only(u2); const s2 = await newSession(u2);
    const w = await stretch(u2, s2, 'مرهق جدا', () => command([]), { note: (c) => [line('مرهق الأسبوع ده.', unitsOf(c, 'USER')), line('من كلام أنديل.', unitsOf(c, 'ASSISTANT'))] });
    assert.deepEqual(await noteOf(u2), ['مرهق الأسبوع ده.']);
    assert.deepEqual((await living(u2, s2, [])).note.map((x) => x.sentence), ['مرهق الأسبوع ده.']);
    await replica(() => q('UPDATE cognition_private.evidence_epochs SET analysis_permitted = false WHERE evidence_id = $1', [w.t]));
    assert.equal(await count('SELECT count(*) FROM cognition_private.evidence_epochs WHERE evidence_id = $1 AND NOT analysis_permitted', [w.t]), 1);
    assert.deepEqual(await noteOf(u2), [], 'words that may not be used take it away');
    // Any confirmed forgetting removes the whole note at once (0299), whatever it rests on.
    assert.equal(await count("SELECT count(*) FROM pg_trigger WHERE tgname IN ('suppression_marks_erase_derived_words', 'forget_scopes_erase_derived_words') AND tgenabled = 'O'"), 2);
  });
  await section(report, 'N2 only their own', async () => {
    const mine = await world(2); const other = await world(2); await only(mine.u);
    await stretch(mine.u, mine.s, 'كلام', () => ({ ...command([]), p_set_aside_ids: [other.facts[0].id], p_asked_ids: [other.facts[0].id], p_shown_ids: [other.facts[0].id], p_look_again_ids: [other.facts[0].id], p_look_again_days: ['5'] }));
    const p = await profile(other.facts[0].id);
    assert.deepEqual([p.aside, p.asked, p.look_again_at, p.shown_at], [false, false, null, null]);
  });
  await section(report, 'X1 negative control', async () => {
    const { u, s, facts: [f1] } = await world();
    await stretch(u, s, 'كلام تاني', () => ({ ...command([]), p_set_aside_ids: [f1.id] }));
    await q('UPDATE public.memory_retrieval_profiles SET set_aside_at = NULL WHERE memory_id = $1', [f1.id]);
    const { shown } = await stretch(u, s, 'كلام تالت', () => command([]));
    assert.ok(shown.known.some((x) => x.id === f1.id && !x.setAside));
  });
  await section(report, 'Z1 erasure', async () => {
    const { u, s, facts: [f1] } = await world();
    await stretch(u, s, 'كلام', () => ({ ...command([]), p_set_aside_ids: [f1.id], p_shown_ids: [f1.id] }));
    await erase();
    assert.equal((await rows('SELECT 1 FROM public.memory_retrieval_profiles WHERE user_id = $1 UNION ALL SELECT 1 FROM cognition_private.opening_notes WHERE user_id = $1', [u])).length, 0);
  });
}

runVerifier('0305', async (setStage) => {
  await a.connect();
  await q("SET lock_timeout = '20s'");
  await q("SET statement_timeout = '120s'");
  const report = createScenarioReport('0305', { query: q, restore: async () => { await q('ROLLBACK').catch(() => undefined); await q('RESET ROLE').catch(() => undefined); } });
  setStage('scenarios'); await scenarios(report);
  assert.equal((await rows('SELECT 1')).length, 1);
  report.print();
  report.assertAllPassed();
}, async () => {
  try { await q('ROLLBACK').catch(() => undefined); await q('RESET ROLE').catch(() => undefined); await erase(); } finally { await a.end().catch(() => undefined); }
});
