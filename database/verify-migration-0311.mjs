// Real-PostgreSQL verifier for migration 0311 (ISR-01 ARC 2, Stage 7): what changed stays known, with what it rests on. Synthetic data only.
//   C0  catalogue: default-deny; no new table; every new column belongs to a table the account erasure already empties
//   D1  a description records what it was written from; an ordinary change (ended, passed, corrected) takes it from use and gives it to Reflect
//       once more as earlier words, a setting aside does not; written again it is given at once, over the fact as it is now
//   D2  the date alone restores nothing (T5): after a forgetting neither a newer date nor a copied record brings words back; without a record the
//       old rule holds
//   T1  a fact forgotten through its new or its old words (T2): no trace at any door, the words before it included
//   T3  a conversation with a suggestion of ANDEEL's is deleted: what rests on it is gone; T10 it never was a fact
//   T6  a description over a Reading that rests on something forgotten
//   H1  a yes whose matter is still looked for HOLDS the derived words (T7, CA-S7-13): not given, not lost; read whole and not found: given again
//   H2  found, or something left unread: gone; words without a record are gone at the yes; what was written before a second yes is held by it too
//   B1  the late marks of a finished deletion (T8, CA-S7-14): words written since from what remains stay; words written before it finished do not;
//       words that saw a marked message do not, directly or through an understanding or earlier words; twice and interrupted: the same end
//   B2  two deletions at once; a deletion while Luna thinks discards her answer
//   A1  a correction of what was learned from the same message is carried out, with its note; repeated: once (CA-S7-15)
//   A2  against something newer it is not, and is counted (T12); a further record of the same mistake goes too
//   A3  two connections at once: Read's newer correction against Reflect's older one, one answer landed twice, a deletion against words landing
//   P1  what has passed: given when asked for, marked; not near, not standing; theirs to see, correct, forget (T9); a Reading may rest on it; said again it is current
//   P2  what replaced it is past too; in the other worlds neither is offered
//   L1  the days: first said, learned over, the words before; no date where the message is not known
//   I1  INTEL-50: a day is a day and an hour an hour, also after a wait
//   N1  NEGATIVE CONTROL: with the trigger as it was, B1 loses the clean words
//   N2  NEGATIVE CONTROL: with the marks of a deletion ignored, B1 keeps words that saw the marked message
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import process from 'node:process';
import pg from 'pg';
import { createScenarioReport } from './verifier-scenarios.mjs';
import { runVerifier } from './public-runtime-verifier-support.mjs';
import { a, capture, commandOf, control, count, erase, exchange, fact, finalize, newSession, one, open, q, replica, replyKnowledge, rows, section, server, statusOf, turn, unifiedPerson, withdraw } from './unified-verifier-support.mjs';
import { claim, command, complete, EMPTY, context, contextsOf, material, memory, noteOf, only, said } from './reflection-verifier-support.mjs';
import { asOwner, forget, get, local, reading, reflect, want, whole, world, complete as completeWith } from './initiative-verifier-support.mjs';

const OPEN_WORDS = 'وصف نضيف';
const line = (sentence, more) => ({ sentence, memoryIds: [], readingIds: [], unitIds: [], ...more });
const unitOf = async (t, role = 'USER') => (await one(`SELECT u.id FROM public.conversation_units u JOIN public.conversation_turns x ON x.id = u.source_turn_id WHERE x.${role === 'USER' ? 'id' : 'source_turn_id'} = $1`, [t])).id;
const words = async (u, id) => (await contextsOf(u)).find((c) => c.id === id) ?? null;
const learned = (t, list = [], more = {}) => [{ turnId: t, command: { ...command(list, more.links), ...more.fields } }];
/** One conversation of theirs, thought over: `give(turn, claim)` is what Luna answers. */
async function think(u, content, give, terms = []) {
  const s = await newSession(u); const t = await said(u, s, content, 600); await only(u);
  const c = await claim(); assert.ok(c, 'the stretch is claimed');
  const m = await material(c, terms); const answer = await give(t, c, m);
  assert.equal(await complete(c, { learned: learned(t), ...answer }), 'COMPLETED');
  return { s, t, m, c };
}
const change = (c, more) => ({ ...c, created: false, name: null, description: null, add: [], remove: [], joins: [], ...more });
const suppress = async (u, kind, id) => server('SELECT * FROM public.server_suppress_cognitive_subjects_v1($1, $2, $3, $4::uuid[])', [u, randomUUID(), kind, [id]]);
/** The physical erasure as cognitive-erasure.worker.ts drives it; `passes`: interrupted after so many. */
async function work(u, passes = 200, run = server) {
  for (const { id } of await rows("SELECT id FROM cognition_private.erasure_runs WHERE user_id = $1 AND state IN ('PENDING', 'EXPANDED') ORDER BY requested_at", [u])) {
    for (let n = 0; n < passes; n += 1) if ((await run('SELECT * FROM public.server_erase_cognitive_run_v1($1, 50)', [id]))[0].outcome !== 'IN_PROGRESS') break;
  }
}
const deleteMemory = async (u, id) => { await q('SELECT 1 FROM public.server_mark_memory_deleted_v1($1, $2)', [u, id]); await suppress(u, 'MEMORY', id); };
const claimScope = async (u) => (await server('SELECT public.server_claim_forget_scope_v1(NULL, $1, 48000) AS s', [u]))[0].s;
const nameScope = async (scope, turns = [], ids = []) => (await server('SELECT public.server_name_forgotten_words_v1($1, $2, $3::uuid[], $4::jsonb, $5::uuid[], $6) AS r', [scope.scopeId, scope.userId, scope.originTurnIds,
  JSON.stringify(scope.turns.filter((t) => t.turnId === scope.requestTurnId || turns.includes(t.turnId)).map((t) => ({ turnId: t.turnId, start: 0, end: Array.from(t.content).length }))), ids, scope.attempt]))[0].r;
/** Asked for in words that point at nothing stored, and the yes that came before it was found. */
async function yesFirst(u, s) {
  const t = await exchange(u, s, 'انسى الحكاية دي خالص');
  assert.equal(await open(u, t, 'FORGET', 'انسى الحكاية دي خالص', []), 'OPENED');
  const answer = await turn(u, s, { content: 'أيوه', status: 'GENERATING' });
  await finalize(u, s, answer, { outcome: 'TARGET_NOT_FOUND', answers: (await commandOf(t)).id });
}
const replyItems = async (u, ids, terms = []) => (await server("SELECT public.server_personal_reply_knowledge_v1($1, true, $3::text[], NULL, NULL, NULL, $2::uuid[], '{}', '{}', '{}', NULL) AS k", [u, ids, terms]))[0].k;
const past = (id) => replica(() => q("UPDATE public.memories SET created_at = clock_timestamp() - interval '9 days', expires_at = clock_timestamp() - interval '2 days' WHERE id = $1", [id]));
/** Two facts from two conversations, a part of their life over both, a note on each. */
async function life() {
  const u = await unifiedPerson(); await only(u);
  const [m1, m2] = [fact(), fact()]; const both = context('العيلة', [memory(m1.id), memory(m2.id)]); const second = context('الشغل', [memory(m2.id)]);
  const one1 = await think(u, 'حكاية أولى', () => ({ }), []);
  const x = await think(u, 'حكاية تانية', async (t) => ({ learned: [...learned(t, [m1, m2])], contexts: [both, second], note: [line('على الأولى.', { memoryIds: [m1.id] }), line('على التانية.', { memoryIds: [m2.id] })] }));
  return { u, s: x.s, t0: one1.t, t: x.t, m1, m2, both, second };
}

async function scenarios(report) {
  await section(report, 'C0 catalogue', async () => {
    assert.equal(await count(`SELECT count(*) FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace WHERE n.nspname = 'cognition_private'
      AND (has_function_privilege('anon', p.oid, 'EXECUTE') OR has_function_privilege('authenticated', p.oid, 'EXECUTE') OR has_function_privilege('service_role', p.oid, 'EXECUTE'))
      AND p.proname IN ('passed_since_v1', 'memory_passed_since_v1', 'first_said_at_v1', 'present_memory_ids_v1', 'carry_passed_v1', 'memory_open_to_turn_v1', 'usable_unit_ids_v1', 'words_held_v1', 'context_words_v1',
        'living_contexts_v1', 'words_touched_v1', 'erase_touched_words_v1', 'words_before_v1', 'apply_living_contexts_v1', 'reflection_seen_units_v1', 'shown_moment_v1', 'apply_come_back_v1', 'erase_derived_words_trigger_v1')`), 0);
    assert.equal(await count("SELECT count(DISTINCT proname) FROM pg_proc WHERE proname IN ('living_contexts_v1', 'apply_living_contexts_v1', 'apply_come_back_v1') GROUP BY () HAVING count(*) = 3"), 3, 'one of each, no overload left behind');
    for (const t of ['living_contexts', 'living_context_versions', 'opening_notes', 'initiatives', 'reflections'])
      assert.ok(await count(`SELECT count(*) FROM account_erasure_private.coverage_registry c WHERE c::text LIKE '%${t}%'`) > 0, t);
  });

  await section(report, 'D1 an ordinary change', async () => {
    const x = await life(); const { u, m1, m2, both, second } = x;
    assert.deepEqual([(await words(u, both.id)).description, (await words(u, second.id)).description], [both.description, second.description], 'given at once');
    const row = await one('SELECT * FROM cognition_private.living_contexts WHERE id = $1', [both.id]);
    assert.deepEqual([[...row.rests_memory_ids].sort(), row.rests_reading_ids, row.rests_unit_ids, row.seen_unit_ids.length > 0], [[m1.id, m2.id].sort(), [], [], true]);
    // set aside: it is still so
    await think(u, 'كلام', (t) => ({ learned: learned(t, [], { fields: { p_set_aside_ids: [m1.id] } }) }));
    assert.equal((await words(u, both.id)).description, both.description);
    // ended
    await think(u, 'الأولى خلصت', (t) => ({ learned: learned(t, [], { fields: { p_ended_memory_ids: [m1.id], p_brought_back_ids: [m1.id] } }) }));
    const now = await words(u, both.id);
    assert.deepEqual([now.description, now.earlier, now.changed_at !== null], [null, both.description, true]);
    assert.equal((await words(u, second.id)).description, second.description, 'the other one rests on nothing that changed');
    const { m } = await think(u, 'كلام عن الأولى', () => ({}), []);
    assert.ok(!m.contexts.some((c) => c.earlier), 'only for one the stretch is about');
    // one the stretch is about: the live topic's own, or found by what it holds
    await q("INSERT INTO public.memory_retrieval_terms (memory_id, user_id, term) VALUES ($1, $2, 'كلمتها') ON CONFLICT DO NOTHING", [m1.id, u]);
    let seen;
    await think(u, 'كلمتها', (t, c, given) => { seen = given; return { contexts: [change(both, { description: OPEN_WORDS })] }; }, ['كلمتها']);
    const shown = seen.contexts.find((c) => c.id === both.id);
    assert.deepEqual([shown.earlier, shown.description, /^\d{4}-\d{2}-\d{2}$/u.test(shown.changedOn)], [both.description, null, true]);
    assert.deepEqual([(await words(u, both.id)).description, (await words(u, both.id)).earlier], [OPEN_WORDS, null], 'written again over what it holds now');
    // corrected: it follows the fact; the words before it one step back, for Reflect and for a reply that found it
    const right = { ...fact(), old: m2.id };
    await think(u, 'الصح كذا', (t) => ({ learned: learned(t, [], { links: { correct: [right] } }) }));
    const after = await words(u, second.id);
    assert.deepEqual([after.description, after.earlier, after.memory_ids], [null, second.description, [right.id]]);
    const item = (await replyItems(u, [right.id])).items.find((i) => i.id === right.id);
    assert.equal(item.before.content, m2.content);
    // passed
    const other = context('سفر', []); const m3 = fact();
    await think(u, 'مسافر', (t) => ({ learned: learned(t, [m3]), contexts: [{ ...other, add: [memory(m3.id)] }] }));
    assert.equal((await words(u, other.id)).description, other.description);
    await replica(() => q("UPDATE public.memories SET created_at = clock_timestamp() - interval '9 days', expires_at = clock_timestamp() - interval '1 millisecond' WHERE id = $1", [m3.id]));
    assert.deepEqual([(await words(u, other.id)).description, (await words(u, other.id)).earlier], [null, other.description]);
    // said again afterwards: it holds
    await think(u, 'لسه', (t) => ({ learned: learned(t, [], { fields: { p_reaffirmed_memory_ids: [m3.id] } }) }));
    await q('UPDATE public.memory_retrieval_profiles SET last_stated_at = clock_timestamp() WHERE memory_id = $1', [m3.id]);
    assert.equal((await words(u, other.id)).description, other.description, 'and so do the words over it');
  });

  await section(report, 'D2 a date restores nothing', async () => {
    const { u, m1, both, second } = await life();
    const before = await one('SELECT * FROM cognition_private.living_contexts WHERE id = $1', [both.id]);
    await deleteMemory(u, m1.id);
    await replica(() => q(`UPDATE cognition_private.living_contexts SET description = $2, updated_at = clock_timestamp() + interval '1 day', rests_memory_ids = $3::uuid[], rests_reading_ids = '{}', rests_thread_ids = '{}',
        rests_unit_ids = '{}', seen_unit_ids = $4::uuid[] WHERE id = $1`, [both.id, before.description, before.rests_memory_ids, before.seen_unit_ids]));
    const c = await words(u, both.id);
    assert.deepEqual([c.description, c.earlier], [null, null], 'T5: neither given nor told as earlier words');
    // without a record: the rule of before, all it holds must stand
    await replica(() => q('UPDATE cognition_private.living_contexts SET description = $2, rests_memory_ids = NULL, seen_unit_ids = NULL WHERE id = $1', [second.id, second.description]));
    assert.equal((await words(u, second.id)).description, second.description);
    await replica(() => q('UPDATE cognition_private.living_contexts SET rests_memory_ids = \'{}\' WHERE id = $1', [second.id]));
    assert.equal((await words(u, second.id)).description, null, 'a record that names nothing is no basis');
  });

  await section(report, 'T1 T2 forgotten through its new or its old words', async () => {
    for (const which of ['new', 'old']) {
      const x = await life(); const { u, m1, both } = x; const right = { ...fact(), old: m1.id };
      await think(u, 'الصح', (t) => ({ learned: learned(t, [], { links: { correct: [right] } }), contexts: [change(both, { description: 'وصف بعد التصحيح' })], note: [line('بعد التصحيح.', { memoryIds: [right.id] })] }));
      await think(u, 'كلام عادي', () => ({ contexts: [change(both, { description: 'وصف تاني' })] }));
      if (which === 'new') await deleteMemory(u, right.id);
      else { await yesFirst(u, await newSession(u)); assert.equal(await nameScope(await claimScope(u), [x.t]), 'NAMED'); } // the older message that said it
      const { m } = await think(u, 'بعدها', () => ({}));
      const all = JSON.stringify([await contextsOf(u), await noteOf(u), m, await replyItems(u, [m1.id, right.id]), await rows('SELECT description, name FROM cognition_private.living_context_versions WHERE user_id = $1', [u])]);
      // (the corrected fact was told in another message: it goes when it is named itself, as in the first case)
      for (const trace of [m1.content, ...(which === 'new' ? [right.content] : []), 'وصف بعد', 'وصف تاني', both.description]) assert.ok(!all.includes(trace), `${which}: ${trace}`);
      assert.equal(await count('SELECT count(*) FROM cognition_private.living_contexts WHERE user_id = $1 AND description IS NOT NULL', [u]), 0);
    }
  });

  await section(report, 'T3 T10 what ANDEEL suggested', async () => {
    const { u, second } = await life(); const between = context('بيننا', []);
    const talk = await think(u, 'مش عارف أنام', async (t) => { const mine = await unitOf(t, 'ASSISTANT'); return { contexts: [{ ...between, add: [{ kind: 'UNIT', id: mine }] }], note: [line('اقترحت عليه حاجة.', { unitIds: [mine] })] }; });
    assert.equal((await words(u, between.id)).description, between.description);
    assert.deepEqual(await noteOf(u), ['اقترحت عليه حاجة.']);
    assert.equal(await count('SELECT count(*) FROM public.memories WHERE user_id = $1', [u]), 2, 'and no fact of it');
    // the message it answered is forgotten: what it said to it goes too
    await control(async () => {
      await q("INSERT INTO cognition_private.suppression_marks (user_id, subject_kind, subject_id, command_id, reason) VALUES ($1, 'UNIT', $2, gen_random_uuid(), 'OWNER_DELETION')", [u, await unitOf(talk.t)]);
      assert.equal((await rows('SELECT * FROM cognition_private.usable_unit_ids_v1($1, $2::uuid[])', [u, [await unitOf(talk.t, 'ASSISTANT')]])).length, 0);
    });
    await suppress(u, 'SESSION', talk.s); await work(u);
    assert.equal(await words(u, between.id).then((c) => c?.description ?? null), null);
    assert.deepEqual(await noteOf(u), []);
    assert.equal(await count('SELECT count(*) FROM cognition_private.living_contexts WHERE description = $1', [between.description]), 0, 'erased, not hidden');
    await think(u, 'كلام جديد', () => ({ contexts: [change(second, { description: OPEN_WORDS })] }));
    assert.equal((await words(u, second.id)).description, OPEN_WORDS, 'T4: written afterwards from what remains');
  });

  await section(report, 'T6 a Reading that rests on something forgotten', async () => {
    const { u, s, m1, m2 } = await life(); const r = await reading(u, [m1, m2]); const c = context('فهم', []);
    await think(u, 'كلام', () => ({ contexts: [{ ...c, add: [{ kind: 'READING', id: r }] }] }));
    assert.equal((await words(u, c.id)).description, c.description);
    const now = await newSession(u); await yesFirst(u, now);
    assert.deepEqual([(await words(u, c.id)).description, (await words(u, c.id)).earlier], [null, null]);
    const scope = await claimScope(u); assert.equal(await nameScope(scope, [], [m1.id]), 'NAMED');
    assert.equal((await words(u, c.id)).description, null);
    assert.equal(await count('SELECT count(*) FROM cognition_private.living_contexts WHERE id = $1 AND description IS NOT NULL', [c.id]), 0);
    assert.ok(s);
  });

  await section(report, 'H1 held while it is looked for, given again when nothing was found', async () => {
    const { u, both, second } = await life(); const now = await newSession(u);
    await yesFirst(u, now);
    const none = async () => { assert.deepEqual((await contextsOf(u)).map((c) => [c.description, c.earlier]), [[null, null], [null, null]]); assert.deepEqual(await noteOf(u), []); };
    await none();
    assert.equal(await count('SELECT count(*) FROM cognition_private.living_contexts WHERE user_id = $1 AND description IS NOT NULL', [u]), 2, 'held, not lost');
    const lost = await claimScope(u); await none(); // its worker never answers
    await q("UPDATE cognition_private.forget_scopes SET retry_at = '-infinity' WHERE id = $1", [lost.scopeId]);
    const scope = await claimScope(u); assert.equal(await nameScope(scope), 'NAMED');
    assert.deepEqual((await one('SELECT found, unread_session_ids AS unread FROM cognition_private.forget_scopes WHERE id = $1', [scope.scopeId])), { found: false, unread: [] });
    assert.deepEqual([(await words(u, both.id)).description, (await words(u, second.id)).description], [both.description, second.description], 'nothing of them was forgotten: they are given again');
    assert.deepEqual(await noteOf(u), ['على الأولى.', 'على التانية.']);
  });

  await section(report, 'H2 found, unread, without a record', async () => {
    const found = await life(); let now = await newSession(found.u); await yesFirst(found.u, now);
    let scope = await claimScope(found.u); assert.equal(await nameScope(scope, [found.t], [found.m1.id]), 'NAMED');
    assert.equal(await count('SELECT count(*) FROM cognition_private.living_contexts WHERE user_id = $1 AND description IS NOT NULL', [found.u]), 0, 'found: all that was written before goes');
    assert.deepEqual(await noteOf(found.u), []);
    const left = await life(); now = await newSession(left.u); await yesFirst(left.u, now); scope = await claimScope(left.u);
    await q('UPDATE cognition_private.forget_scopes SET named_at = clock_timestamp(), found = false, unread_session_ids = $2::uuid[] WHERE id = $1', [scope.scopeId, [left.s]]);
    assert.equal(await count('SELECT count(*) FROM cognition_private.living_contexts WHERE user_id = $1 AND description IS NOT NULL', [left.u]), 0, 'something was left unread: nobody knows, so it goes');
    const bare = await life(); await replica(() => q('UPDATE cognition_private.living_contexts SET seen_unit_ids = NULL, rests_memory_ids = NULL WHERE id = $1', [bare.both.id]));
    now = await newSession(bare.u); await yesFirst(bare.u, now); scope = await claimScope(bare.u);
    assert.equal(await nameScope(scope), 'NAMED');
    assert.deepEqual([(await words(bare.u, bare.both.id)).description, (await words(bare.u, bare.second.id)).description], [null, bare.second.description], 'no record of what it rests on: not restored');
    // two at once: the first finds nothing, the second is still looked for
    const twice = await life(); now = await newSession(twice.u); await yesFirst(twice.u, now); await yesFirst(twice.u, now);
    scope = await claimScope(twice.u); assert.equal(await nameScope(scope), 'NAMED');
    assert.deepEqual((await contextsOf(twice.u)).map((c) => c.description), [null, null]);
    scope = await claimScope(twice.u); assert.equal(await nameScope(scope), 'NAMED');
    assert.equal((await words(twice.u, twice.both.id)).description, twice.both.description);
  });

  /** A deletion asked for; words written since: clean ones, and ones that had the old conversation before Luna. */
  const since = async () => {
    const x = await life(); const { u, m1, m2, second } = x;
    await deleteMemory(u, m1.id);
    assert.equal(await count('SELECT count(*) FROM cognition_private.living_contexts WHERE user_id = $1 AND description IS NOT NULL', [u]), 0, 'at once');
    const clean = await think(u, 'كلام جديد نضيف', () => ({ contexts: [change(second, { description: OPEN_WORDS })], note: [line('ملحوظة نضيفة.', { memoryIds: [m2.id] })] }));
    return { ...x, clean };
  };
  await section(report, 'B1 the late marks of a finished deletion', async () => {
    const x = await since(); const { u, second } = x;
    await work(u, 1); await work(u); await work(u);
    assert.ok(await count("SELECT count(*) FROM cognition_private.suppression_marks WHERE user_id = $1 AND subject_kind = 'UNIT'", [u]) > 0, 'the marks came');
    assert.equal((await words(u, second.id)).description, OPEN_WORDS, 'what was written since, from what remains, stays');
    assert.deepEqual(await noteOf(u), ['ملحوظة نضيفة.']);
    // it saw a message that is marked: directly
    const y = await since(); const marked = await unitOf(y.t);
    await q('UPDATE cognition_private.living_contexts SET seen_unit_ids = seen_unit_ids || $2::uuid WHERE id = $1', [y.second.id, marked]);
    await work(y.u);
    assert.equal(await count('SELECT count(*) FROM cognition_private.living_contexts WHERE id = $1 AND description IS NOT NULL', [y.second.id]), 0, 'it could have come from it');
    assert.deepEqual(await noteOf(y.u), ['ملحوظة نضيفة.'], 'and only that');
    // through what she was given meanwhile: earlier words that had seen it
    const z = await since(); const old = await unitOf(z.t);
    await q('UPDATE cognition_private.opening_notes SET seen_unit_ids = seen_unit_ids || $2::uuid WHERE user_id = $1', [z.u, old]);
    await think(z.u, 'كمان كلام', () => ({ contexts: [change(z.second, { description: 'على كلام شافها' })] }));
    await work(z.u);
    assert.equal((await words(z.u, z.second.id)).description, null, 'at second hand');
    // through a Reading formed from it
    const w = await since(); const r = await reading(w.u, [w.m1, w.m2]);
    await q('UPDATE cognition_private.living_contexts SET rests_reading_ids = ARRAY[$2::uuid] WHERE id = $1', [w.second.id, r]);
    await work(w.u);
    assert.equal(await count('SELECT count(*) FROM cognition_private.living_contexts WHERE id = $1 AND description IS NOT NULL', [w.second.id]), 0, 'through an understanding');
  });

  await section(report, 'B2 overlapping deletions, and one while she thinks', async () => {
    const x = await since(); const { u, m2, second } = x;
    await work(u, 1);
    await deleteMemory(u, m2.id); // the second, of what the clean words rest on
    assert.equal((await words(u, second.id)).description, null);
    const m3 = fact(); const fresh = context('جديد', []);
    await think(u, 'حاجة تالتة', (t) => ({ learned: learned(t, [m3]), contexts: [{ ...fresh, add: [memory(m3.id)] }] }));
    await work(u); await work(u);
    assert.equal((await words(u, fresh.id)).description, fresh.description, 'both finished; what came after both stays');
    const s = await newSession(u); const t = await said(u, s, 'كلام', 600); await only(u); const c = await claim();
    await deleteMemory(u, m3.id);
    assert.equal(await complete(c, { learned: learned(t), contexts: [change(fresh, { description: 'من اللي اتمسح' })] }), 'DISCARDED');
    assert.equal(await count("SELECT count(*) FROM cognition_private.living_contexts WHERE description = 'من اللي اتمسح'"), 0);
    // a mark on a message she was given, with no new consent: thought over again
    const c2 = await claim(); assert.ok(c2);
    await q("INSERT INTO cognition_private.suppression_marks (user_id, subject_kind, subject_id, command_id, reason) VALUES ($1, 'UNIT', $2, gen_random_uuid(), 'OWNER_DELETION')", [u, await unitOf(c2.turns[0].turnId)]);
    assert.equal(await complete(c2, { learned: learned(t), note: [line('x', { memoryIds: [m3.id] })] }), 'DISCARDED');
  });

  await section(report, 'A1 a correction from the same message', async () => {
    const u = await unifiedPerson(); await only(u); const s = await newSession(u); const t = await said(u, s, 'العملية بعد أربع أيام', 600);
    const [wrong, twin, right] = [fact(), fact(), fact()];
    await q('SELECT cognition_private.learn_turn_v1($1, $2, $3::jsonb)', [u, t, JSON.stringify(command([wrong, twin]))]);
    const c = await claim(); const part = context('العملية', [memory(right.id)]);
    const answer = { learned: learned(t, [], { links: { correct: [{ ...right, old: wrong.id }] } }), contexts: [part], note: [line('يوم ٣١.', { memoryIds: [right.id] })] };
    answer.learned[0].command.p_lineage.supersedes = [{ memoryId: right.id, targetIds: [twin.id] }];
    assert.equal(await complete(c, answer), 'COMPLETED');
    assert.deepEqual([await statusOf(wrong.id), await statusOf(twin.id), await statusOf(right.id)], ['SUPERSEDED', 'SUPERSEDED', 'ACTIVE'], 'and the further record of the same mistake');
    assert.deepEqual([await noteOf(u), (await words(u, part.id)).memory_ids], [['يوم ٣١.'], [right.id]]);
    assert.equal(await complete(c, answer), 'NO_OP', 'a second time changes nothing');
    assert.equal(await count('SELECT count(*) FROM public.memories WHERE user_id = $1 AND status = \'ACTIVE\' AND id = $2', [u, right.id]), 1);
    assert.equal(await count('SELECT corrections_left FROM cognition_private.reflections WHERE id = $1', [c.reflectionId]), 0);
  });

  await section(report, 'A2 against something newer', async () => {
    const u = await unifiedPerson(); await only(u); const s = await newSession(u); const t = await said(u, s, 'كلام قديم', 700);
    const c = await claim(); // she thinks over the older message
    const t2 = await said(u, s, 'كلام أحدث', 5); const [newer, right] = [fact(), fact()];
    await q('SELECT cognition_private.learn_turn_v1($1, $2, $3::jsonb)', [u, t2, JSON.stringify(command([newer]))]);
    assert.equal(await complete(c, { learned: learned(t, [], { links: { correct: [{ ...right, old: newer.id }] } }) }), 'COMPLETED_CORRECTION_LEFT', 'never silent');
    assert.deepEqual([await statusOf(newer.id), await count('SELECT count(*) FROM public.memories WHERE id = $1', [right.id]), await count('SELECT corrections_left FROM cognition_private.reflections WHERE id = $1', [c.reflectionId])], ['ACTIVE', 0, 1]);
    // learned from this very message, and said again by a later one meanwhile
    const u2 = await unifiedPerson(); await only(u2); const s2 = await newSession(u2); const old = await said(u2, s2, 'كلام', 700); const f = fact(); const fixed = fact();
    await q('SELECT cognition_private.learn_turn_v1($1, $2, $3::jsonb)', [u2, old, JSON.stringify(command([f]))]);
    const c2 = await claim(); await q('UPDATE public.memory_retrieval_profiles SET last_stated_at = clock_timestamp() WHERE memory_id = $1', [f.id]);
    assert.equal(await complete(c2, { learned: learned(old, [], { links: { correct: [{ ...fixed, old: f.id }] } }) }), 'COMPLETED_CORRECTION_LEFT');
    assert.equal(await statusOf(f.id), 'ACTIVE');
  });

  // Two connections, neither waiting for the other to be over before it starts.
  await section(report, 'A3 at the same time', async () => {
    const b = new pg.Client({ connectionString: process.env.DATABASE_URL }); await b.connect(); await b.query("SET lock_timeout = '20s'");
    const COMPLETE = 'SELECT public.server_complete_reflection_v1($1, $2, $3::jsonb, $4::jsonb, $5::jsonb, NULL, NULL) AS r'; const LEARN = 'SELECT cognition_private.learn_turn_v1($1, $2, $3::jsonb)';
    const args = (c, more) => [c.reflectionId, c.attempt, JSON.stringify(more), JSON.stringify(EMPTY), '[]'];
    const settled = (p) => Promise.race([p.then(() => true, () => true), new Promise((r) => { setTimeout(() => r(false), 400); })]);
    try {
      // Read keeps a newer message's correction, not yet committed, while Reflect lands the older message's.
      const u = await unifiedPerson(); await only(u); const s = await newSession(u); const old = await said(u, s, 'كلام', 700); const [f, byRead, byReflect] = [fact(), fact(), fact()];
      await q(LEARN, [u, old, JSON.stringify(command([f]))]);
      const c = await claim(); const newer = await said(u, s, 'لأ غلط', 5);
      await q('BEGIN'); await q(LEARN, [u, newer, JSON.stringify(command([], { correct: [{ ...byRead, old: f.id }] }))]);
      const landing = b.query(COMPLETE, args(c, learned(old, [], { links: { correct: [{ ...byReflect, old: f.id }] } }))); landing.catch(() => undefined);
      const early = await settled(landing); await q('COMMIT');
      const answer = (await landing).rows[0].r;
      assert.deepEqual([early, answer], [false, 'COMPLETED_CORRECTION_LEFT'], 'it waits, then finds the newer one: counted');
      assert.deepEqual([await statusOf(f.id), await statusOf(byRead.id), await count('SELECT count(*) FROM public.memories WHERE id = $1', [byReflect.id])], ['SUPERSEDED', 'ACTIVE', 0], 'the newer stands');
      // the same answer landed twice at once: once
      const v = await unifiedPerson(); await only(v); const sv = await newSession(v); const t = await said(v, sv, 'كلام', 700); const [g, h] = [fact(), fact()]; await q(LEARN, [v, t, JSON.stringify(command([g]))]);
      const cv = await claim(); const twice = args(cv, learned(t, [], { links: { correct: [{ ...h, old: g.id }] } }));
      const both = (await Promise.all([a.query(COMPLETE, twice), b.query(COMPLETE, twice)])).map((r) => r.rows[0].r).sort();
      assert.deepEqual([both, await statusOf(g.id), await statusOf(h.id)], [['COMPLETED', 'NO_OP'], 'SUPERSEDED', 'ACTIVE']);
      // a deletion not yet committed, while words that rest on what it deletes are landed
      const x = await life(); const sx = await newSession(x.u); const tx = await said(x.u, sx, 'كلام تاني', 600); await only(x.u); const cx = await claim();
      await q('BEGIN'); await q('SELECT 1 FROM public.server_mark_memory_deleted_v1($1, $2)', [x.u, x.m1.id]); await q("SELECT * FROM public.server_suppress_cognitive_subjects_v1($1, $2, 'MEMORY', $3::uuid[])", [x.u, randomUUID(), [x.m1.id]]);
      const words2 = args(cx, learned(tx)); words2[4] = JSON.stringify([change(x.both, { description: 'وصف فيه اللي اتمسح' })]);
      const late = b.query(COMPLETE, words2); late.catch(() => undefined); await settled(late); await q('COMMIT');
      const said2 = await late.then((r) => r.rows[0].r, (e) => e.code); await work(x.u);
      assert.ok(!JSON.stringify([await contextsOf(x.u), await rows('SELECT description FROM cognition_private.living_contexts WHERE user_id = $1', [x.u])]).includes('اللي اتمسح'), `nothing of it is left (${said2})`);
      assert.equal(said2, 'DISCARDED');
    } finally { await q('ROLLBACK').catch(() => undefined); await b.end().catch(() => undefined); }
  });

  await section(report, 'P1 what has passed', async () => {
    const x = await life(); const { u, m1, m2 } = x; await past(m1.id);
    await q("INSERT INTO public.memory_retrieval_terms (memory_id, user_id, term) VALUES ($1, $2, 'كلمتها') ON CONFLICT DO NOTHING", [m1.id, u]);
    const k = await replyItems(u, [], ['كلمتها']); const item = k.items.find((i) => i.id === m1.id);
    assert.deepEqual([item.passed, item.ended, k.items.find((i) => i.id === m2.id)?.passed ?? false], [true, false, false], 'found, and marked');
    const quiet = await replyItems(u, []);
    assert.ok(!JSON.stringify([quiet.nearest, quiet.core, quiet.unjudged, quiet.bundles]).includes(m1.id), 'never by itself');
    let given; await think(u, 'كلام عادي', (t, c, m) => { given = m; return {}; });
    assert.ok(!given.known.some((f) => f.id === m1.id), 'Reflect: not to fill the room');
    await think(u, 'كلمتها', (t, c, m) => { given = m; return {}; }, ['كلمتها']);
    assert.equal(given.known.find((f) => f.id === m1.id).passed, true);
    assert.ok((await rows('SELECT * FROM cognition_private.servable_memory_ids_v1($1, $2::uuid[]) s', [u, [m1.id]])).length === 1 && (await rows('SELECT * FROM cognition_private.present_memory_ids_v1($1, $2::uuid[]) s', [u, [m1.id]])).length === 0);
    assert.equal(await count('SELECT count(*) FROM cognition_private.formation_evidence_ids_v1($1, clock_timestamp()) e WHERE e::text LIKE \'%\' || $2::text || \'%\'', [u, m1.id]), 1, 'an understanding may rest on it');
    // theirs: seen, exported, corrected, forgotten
    assert.equal((await asOwner(u, "SELECT id FROM public.memories WHERE id = $1 AND status = 'ACTIVE'", [m1.id])).length, 1);
    assert.ok(JSON.stringify(await rows('SELECT personal_data_private.build_personal_export_v1($1) AS e', [u]).catch(async () => rows('SELECT * FROM personal_data_private.build_personal_export_v1($1)', [u]))).includes(m1.content));
    const s = await newSession(u); const t = await turn(u, s, { content: 'صححها', status: 'GENERATING' }); const right = { ...fact(), id: randomUUID() };
    await finalize(u, s, t, { kind: 'CORRECT', outcome: 'CORRECTED', target: m1.id, made: right });
    assert.deepEqual([await statusOf(m1.id), await statusOf(right.id)], ['SUPERSEDED', 'ACTIVE']);
    assert.equal(await count('SELECT count(*) FROM (SELECT cognition_private.memory_passed_since_v1($1, $2) AS at) z WHERE at IS NOT NULL', [u, right.id]), 1, 'corrected, and past all the same');
    const t2 = await turn(u, s, { content: 'انساها', status: 'GENERATING' });
    await finalize(u, s, t2, { outcome: 'FORGOTTEN', target: right.id });
    assert.equal(await statusOf(right.id), 'DELETED');
    assert.ok(!(await replyKnowledge(u, [m1.id, right.id])).includes(right.id));
  });

  await section(report, 'P2 what replaced it is past too', async () => {
    const { u, m1, m2 } = await life(); await past(m1.id); await past(m2.id); const [r1, r2] = [fact(), fact()];
    await think(u, 'الصح كذا', (t) => ({ learned: learned(t, [], { links: { correct: [{ ...r1, old: m1.id }] } }) }));
    const holds = learned(randomUUID(), [], { links: { correct: [{ ...r2, old: m2.id }] } })[0].command; holds.p_correct_holds_again = [m2.id];
    await think(u, 'ولسه كده', (t) => ({ learned: [{ turnId: t, command: holds }] }));
    const passed = async (id) => (await one('SELECT cognition_private.memory_passed_since_v1($1, $2) AS at', [u, id])).at !== null;
    assert.deepEqual([await passed(r1.id), await passed(r2.id)], [true, false], 'unless they said that it is so again');
    assert.equal(await count('SELECT count(*) FROM public.memory_retrieval_profiles WHERE memory_id = $1 AND ended_at IS NOT NULL', [r1.id]), 0, 'passed is not ended: how it turned out is not known');
    const item = async (id) => JSON.stringify(await rows('SELECT * FROM shared_knowledge_private.item_v1($1, $2)', [u, id]));
    assert.match(await item(r1.id), /EXPIRED/u); assert.ok(!(await item(r2.id)).includes('EXPIRED'));
  });

  await section(report, 'L1 the days', async () => {
    const { u, s, t, m1 } = await life(); const right = { ...fact(), old: m1.id };
    await replica(() => q("UPDATE public.conversation_turns SET created_at = created_at - interval '40 days' WHERE id = $1 OR source_turn_id = $1", [t]));
    await think(u, 'الصح', (x) => ({ learned: learned(x, [], { links: { correct: [right] } }) }));
    const item = (await replyItems(u, [right.id])).items.find((i) => i.id === right.id);
    const days = (at) => Math.round((Date.now() - Date.parse(at)) / 86_400_000);
    assert.deepEqual([days(item.firstSaidAt), days(item.lastStatedAt), item.endedAt], [40, 0, null]);
    assert.deepEqual([Object.keys(item.before).sort(), item.before.until > item.before.said], [['content', 'said', 'until'], true]);
    const later = await think(u, 'خلصت', (x) => ({ learned: learned(x, [], { fields: { p_ended_memory_ids: [right.id] } }) }));
    assert.equal(days((await replyItems(u, [right.id])).items.find((i) => i.id === right.id).endedAt), 0);
    const bare = fact(); await replica(() => q("INSERT INTO public.memories (id, user_id, scope, type, content, source, confidence, importance, status) VALUES ($1, $2, 'USER', 'PERSONAL_FACT', $3, 'USER_STATED', 0.9, 0.6, 'ACTIVE')", [bare.id, u, bare.content]));
    const unknown = (await one('SELECT cognition_private.first_said_at_v1($1, $2) AS at', [u, bare.id])).at;
    assert.equal(unknown, null, 'a storage time is no such day');
    assert.ok(s && later);
  });

  await section(report, 'I1 a day or an hour', async () => {
    const x = await world(); const day = (await local(30)).slice(0, 10);
    const [d, h] = [await want({ memoryIds: [x.m1.id] }, { from: day, until: await local(96) }), await want({ memoryIds: [x.m2.id] })];
    await reflect(x, { form: [d, h] });
    const { m } = await reflect(x, null);
    const shown = new Map(m.comeBack.waiting.map((w) => [w.id, w]));
    assert.deepEqual([shown.get(d.id).from, shown.get(d.id).until, shown.get(h.id).from], [day, d.until, h.from]);
    const next = (await local(40)).slice(0, 10); // never after its end (+48 h), whatever the hour of the run
    await reflect(x, { change: [{ ...h, about: null, from: next, until: null }] });
    const row = await get(h.id);
    assert.deepEqual([row.from_day, row.until_day], [true, false], 'what she left as it was keeps its form');
    assert.equal((await one('SELECT cognition_private.shown_moment_v1(from_local, from_day) AS t FROM cognition_private.initiatives WHERE id = $1', [h.id])).t, next);
    // forgotten meanwhile: its words go with everything of before (0308)
    await forget(x.u, await newSession(x.u), x.m1.id, [whole(x.t1, 'المطعم القديم وصاحبه')]);
    assert.deepEqual([(await get(d.id)).about, (await get(d.id)).seen_unit_ids], [null, null]);
    assert.ok(completeWith);
  });

  await section(report, 'N1 N2 NEGATIVE CONTROLS', async () => {
    const x = await since();
    await control(async () => {
      await q(`CREATE OR REPLACE FUNCTION cognition_private.erase_derived_words_trigger_v1() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$ BEGIN
        PERFORM cognition_private.erase_derived_words_v1(NEW.user_id, NULL); RETURN NULL; END $$`);
      await work(x.u, 200, async (sql, v) => (await q(sql, v)).rows);
      assert.equal((await words(x.u, x.second.id)).description, null, 'as it was: the clean words are lost');
    });
    await control(async () => {
      await q('UPDATE cognition_private.living_contexts SET seen_unit_ids = seen_unit_ids || $2::uuid WHERE id = $1', [x.second.id, await unitOf(x.t)]);
      await q(`CREATE OR REPLACE FUNCTION cognition_private.erase_derived_words_trigger_v1() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$ BEGIN RETURN NULL; END $$`);
      await work(x.u, 200, async (sql, v) => (await q(sql, v)).rows);
      assert.equal((await words(x.u, x.second.id)).description, OPEN_WORDS, 'with no look at the marks: words that saw the message stay');
    });
  });

  await section(report, 'T13 permission withdrawn', async () => {
    const { u } = await life(); await withdraw(u);
    await server('SELECT outcome FROM public.server_erase_cognitive_understanding_now_v1($1, $2)', [u, randomUUID()]);
    assert.equal(await count(`SELECT (SELECT count(*) FROM cognition_private.opening_notes WHERE user_id = $1) + (SELECT count(*) FROM cognition_private.living_context_versions WHERE user_id = $1)
      + (SELECT count(*) FROM cognition_private.living_contexts WHERE user_id = $1 AND (description IS NOT NULL OR rests_memory_ids IS NOT NULL OR seen_unit_ids IS NOT NULL))`, [u]), 0);
    assert.ok(capture);
  });
}

runVerifier('0311', async (setStage) => {
  await a.connect();
  await q("SET lock_timeout = '20s'");
  await q("SET statement_timeout = '120s'");
  const report = createScenarioReport('0311', { query: q, restore: async () => { await q('ROLLBACK').catch(() => undefined); await q('RESET ROLE').catch(() => undefined); } });
  setStage('scenarios'); await scenarios(report);
  setStage('account'); await section(report, 'Z1 the account erasure leaves nothing', async () => {
    await erase();
    assert.equal(await count('SELECT (SELECT count(*) FROM cognition_private.living_contexts) + (SELECT count(*) FROM cognition_private.living_context_versions) + (SELECT count(*) FROM cognition_private.opening_notes) + (SELECT count(*) FROM cognition_private.initiatives) + (SELECT count(*) FROM cognition_private.reflections)'), 0);
  });
  report.print();
  report.assertAllPassed();
}, async () => {
  try { await q('ROLLBACK').catch(() => undefined); await q('RESET ROLE').catch(() => undefined); await erase(); } finally { await a.end().catch(() => undefined); }
});
