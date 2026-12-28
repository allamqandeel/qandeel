// Real-PostgreSQL verifier for migration 0313 (QAN-BL-INTEL-47): the name Luna gave a part of the person's life goes with what it was written from.
// Synthetic data only.
//   C0  catalogue: default-deny; no new table
//   R1  a name records what it was written from; repeated it keeps its record; a new one is written over what is there, the earlier words' origin with it
//   D1  a deleted conversation takes the names written from it, before any erasure ran, at every door; another part of their life keeps its own
//   D2  what it held is not taken with the name; Luna names it again from what remains, and that name survives the end of the same deletion
//   D3  through an understanding: a name over a Reading, over one that rests on the deleted fact, and over two origins of which one is deleted
//   D5  an understanding that also rests on something else is not given again with its old text, from the command and after the erasure; its row
//       stays, and Luna may form it anew; a name over a fact learned in a deleted conversation goes too, though it was written in another
//   D4  joined: a name written over words that ended in another context; the ended one is not left stored either
//   F1  a forgetting: a name the matter was found in goes; one that rests on what was found goes; another stays, and is held meanwhile
//   U1  a name without a record: goes with the next deletion, is held and read for a forgetting, and is not lost when nothing was found
//   W1  the consent withdrawn and given again: names are given again only as far as what they rest on may be used
//   M1  the rows from before 0313: recorded from what is there, never less than it was; the names a past deletion left are removed
//   N1  NEGATIVE CONTROL: with the erasure as it was, D1's name is given to a model after the deletion
//   N2  NEGATIVE CONTROL: with the reading as it was, a name resting on a withheld fact is given
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import process from 'node:process';
import pg from 'pg';
import { createScenarioReport } from './verifier-scenarios.mjs';
import { runVerifier } from './public-runtime-verifier-support.mjs';
import { a, control, count, erase, exchange, fact, finalize, newSession, one, open, commandOf, q, replica, rows, section, server, turn, unifiedPerson, withdraw } from './unified-verifier-support.mjs';
import { claim, command, complete, context, contextsOf, material, memory, only, said } from './reflection-verifier-support.mjs';
import { reading } from './initiative-verifier-support.mjs';

const item = (kind, id) => ({ kind, id });
const change = (c, more) => ({ ...c, created: false, name: null, description: null, add: [], remove: [], joins: [], ...more });
const unitOf = async (t) => (await one('SELECT id FROM public.conversation_units WHERE source_turn_id = $1', [t])).id;
const row = (id) => one('SELECT * FROM cognition_private.living_contexts WHERE id = $1', [id]);
const nameOf = async (u, c) => (await contextsOf(u)).find((x) => x.id === c.id)?.name ?? null;
const learned = (t, list = []) => [{ turnId: t, command: command(list) }];
async function think(u, content, give, terms = []) {
  const s = await newSession(u); const t = await said(u, s, content, 600); await only(u);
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
/** Two conversations; a fact and a part of their life from each. */
async function life() {
  const u = await unifiedPerson(); await only(u);
  const [m1, m2] = [fact(), fact()]; const first = context('خناقة الشقة', [memory(m1.id)]); const second = context('الشغل الجديد', [memory(m2.id)]);
  const x = await think(u, 'حكاية أولى', (t) => ({ learned: learned(t, [m1]), contexts: [first] }));
  const y = await think(u, 'حكاية تانية', (t) => ({ learned: learned(t, [m2]), contexts: [second] }));
  return { u, m1, m2, first, second, x, y };
}
async function ask(u, s) {
  const t = await exchange(u, s, 'انسى الحكاية دي خالص');
  assert.equal(await open(u, t, 'FORGET', 'انسى الحكاية دي خالص', []), 'OPENED');
  const answer = await turn(u, s, { content: 'أيوه', status: 'GENERATING' });
  await finalize(u, s, answer, { outcome: 'TARGET_NOT_FOUND', answers: (await commandOf(t)).id });
}
const claimScope = async (u) => (await server('SELECT public.server_claim_forget_scope_v1(NULL, $1, 48000) AS s', [u]))[0].s;
const nameScope = async (scope, ids = []) => (await server('SELECT public.server_name_forgotten_words_v1($1, $2, $3::uuid[], $4::jsonb, $5::uuid[], $6) AS r', [scope.scopeId, scope.userId, scope.originTurnIds,
  JSON.stringify(scope.turns.filter((t) => t.turnId === scope.requestTurnId).map((t) => ({ turnId: t.turnId, start: 0, end: Array.from(t.content).length }))), ids, scope.attempt]))[0].r;
const unrecorded = (u) => q('UPDATE cognition_private.living_contexts SET named_at = NULL, name_memory_ids = NULL, name_reading_ids = NULL, name_thread_ids = NULL, name_unit_ids = NULL, name_seen_unit_ids = NULL WHERE user_id = $1', [u]);

async function scenarios(report) {
  await section(report, 'C0 catalogue', async () => {
    assert.equal(await count(`SELECT count(*) FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace WHERE n.nspname = 'cognition_private' AND p.proname IN ('context_names_v1', 'record_context_name_v1', 'erase_context_names_v1')
      AND (has_function_privilege('anon', p.oid, 'EXECUTE') OR has_function_privilege('authenticated', p.oid, 'EXECUTE') OR has_function_privilege('service_role', p.oid, 'EXECUTE'))`), 0);
    assert.equal(await count("SELECT count(*) FROM pg_proc WHERE proname IN ('living_contexts_v1', 'apply_living_contexts_v1', 'forget_items_v1', 'erase_derived_words_v1', 'erase_touched_words_v1')"), 5, 'one of each');
  });

  await section(report, 'R1 what a name was written from', async () => {
    const { u, m1, m2, first, x } = await life();
    const r = await row(first.id);
    assert.deepEqual([r.name_memory_ids, r.name_reading_ids, r.name_thread_ids, r.name_unit_ids], [[m1.id], [], [], []]);
    assert.ok(r.name_seen_unit_ids.includes(await unitOf(x.t)) && r.named_at !== null);
    // said again with more in it: the same name, the same record
    await think(u, 'كلام عنها', () => ({ contexts: [change(first, { name: first.name, add: [memory(m2.id)] })] }));
    assert.deepEqual([(await row(first.id)).name_memory_ids, (await row(first.id)).named_at.getTime()], [[m1.id], r.named_at.getTime()]);
    // named anew: over what it holds now, and over what the earlier words came from
    const z = await think(u, 'اتغيرت', () => ({ contexts: [change(first, { name: 'اسم جديد' })] }));
    const n = await row(first.id);
    assert.deepEqual([...n.name_memory_ids].sort(), [m1.id, m2.id].sort());
    assert.ok(n.name_seen_unit_ids.includes(await unitOf(z.t)) && n.name_seen_unit_ids.includes(await unitOf(x.t)));
  });

  await section(report, 'D1 a deleted conversation', async () => {
    const { u, first, second, x } = await life();
    assert.deepEqual([await nameOf(u, first), await nameOf(u, second)], [first.name, second.name]);
    assert.ok((await everywhere(u)).includes(first.name), 'it is given while it stands');
    await remove(u, 'SESSION', x.s);
    assert.equal(await nameOf(u, first), null, 'from the deletion itself, before anything was erased');
    assert.equal(await stored(u, first.name), 0, 'and not kept anywhere');
    assert.ok(!(await everywhere(u)).includes(first.name));
    await work(u);
    const after = await everywhere(u);
    assert.ok(!after.includes(first.name));
    assert.ok(after.includes(second.name), 'the other part of their life keeps its name');
    assert.equal(await nameOf(u, second), second.name);
  });

  await section(report, 'D2 named again from what remains', async () => {
    const { u, m2, first, x } = await life();
    await think(u, 'كلام عن الاتنين', () => ({ contexts: [change(first, { add: [memory(m2.id)] })] }));
    await remove(u, 'SESSION', x.s);
    assert.equal(await nameOf(u, first), null);
    await work(u, 1); // under way
    assert.deepEqual((await contextsOf(u)).find((c) => c.id === first.id).memory_ids, [m2.id], 'what stands is still held');
    await think(u, 'كلام بعدها', () => ({ contexts: [change(first, { name: 'اسم من اللي فاضل' })] }));
    await work(u);
    assert.equal(await nameOf(u, first), 'اسم من اللي فاضل');
    assert.deepEqual((await row(first.id)).name_memory_ids, [m2.id]);
    assert.equal(await stored(u, first.name), 0);
  });

  await section(report, 'D3 through an understanding', async () => {
    const { u, m1, m2, second, x } = await life();
    const [only1, both] = [await reading(u, [m1]), await reading(u, [m1, m2])];
    const [over1, over2, plain] = [context('فهم من الأولى', [item('READING', only1)]), context('فهم من الاتنين', [item('READING', both)]), context('الشغل وناسه', [memory(m2.id)])];
    await think(u, 'كلام تالت', () => ({ contexts: [over1, over2, plain] }));
    assert.equal(await nameOf(u, over2), over2.name);
    await forgetFact(u, m1.id);
    assert.deepEqual([await nameOf(u, over1), await nameOf(u, over2)], [null, null], 'one origin of two is enough: the name may tell it');
    assert.deepEqual([await nameOf(u, plain), await nameOf(u, second)], [plain.name, second.name], 'an independent origin stands');
    await work(u);
    assert.deepEqual([await stored(u, over1.name), await stored(u, over2.name), await nameOf(u, plain)], [0, 0, plain.name]);
    assert.ok(x.s);
  });

  await section(report, 'D4 joined', async () => {
    const { u, first, second, x } = await life();
    await think(u, 'هما حاجة واحدة', () => ({ contexts: [change(second, { name: 'الشقة والشغل', joins: [first.id] })] }));
    assert.equal(await nameOf(u, second), 'الشقة والشغل');
    await remove(u, 'SESSION', x.s);
    assert.equal(await nameOf(u, second), null, 'it was written over the words that ended in it');
    assert.deepEqual([await stored(u, 'الشقة والشغل'), await stored(u, first.name)], [0, 0]);
  });

  await section(report, 'D5 what it taught', async () => {
    const { u, m1, m2, x } = await life();
    const [alone, both, other] = [await reading(u, [m1]), await reading(u, [m1, m2]), await reading(u, [m2])];
    const part = context('اسم اتكتب بعدين', [memory(m1.id)]);
    await think(u, 'كلام تالت', () => ({ contexts: [part] })); // named in another conversation, over the fact of the first
    const given = async () => { const text = JSON.stringify((await server("SELECT public.server_personal_reply_knowledge_v1($1, true, '{}', NULL, NULL, NULL, $2::uuid[], $3::uuid[], '{}', '{}', NULL) AS k", [u, [m1.id, m2.id], [alone, both, other]]))[0].k);
      return [m1.content, m2.content, alone, both, other].map((w) => text.includes(w)); };
    assert.deepEqual(await given(), [true, true, true, true, true]);
    await remove(u, 'SESSION', x.s);
    assert.deepEqual(await given(), [false, true, false, false, true], 'from the command');
    assert.equal(await nameOf(u, part), null);
    assert.ok(!(await everywhere(u)).includes(m1.content));
    await work(u);
    assert.deepEqual(await given(), [false, true, false, false, true], 'and after the erasure');
    assert.equal(await stored(u, part.name), 0);
    assert.equal(await count('SELECT count(*) FROM public.hypotheses WHERE id = $1', [both]), 1, 'what is kept is kept: withheld, not destroyed');
    const anew = await reading(u, [m2]);
    assert.equal((await rows('SELECT * FROM cognition_private.reply_reading_ids_v1($1, $2::uuid[])', [u, [anew, both]])).length, 1, 'formed anew from what remains');
  });

  await section(report, 'F1 a forgetting', async () => {
    const { u, m1, first, second } = await life(); const s = await newSession(u);
    await ask(u, s);
    assert.deepEqual([await nameOf(u, first), await nameOf(u, second)], [null, null], 'held while it is looked for');
    assert.equal(await stored(u, second.name), 1, 'held, not lost');
    const scope = await claimScope(u);
    assert.equal(await nameScope(scope, [m1.id]), 'NAMED');
    assert.deepEqual([await nameOf(u, first), await stored(u, first.name)], [null, 0]);
    assert.equal(await nameOf(u, second), second.name);
    const y = await life(); const s2 = await newSession(y.u); await ask(y.u, s2);
    assert.equal(await nameScope(await claimScope(y.u), [y.second.id]), 'NAMED');
    assert.deepEqual([await nameOf(y.u, y.first), await stored(y.u, y.second.name)], [y.first.name, 0], 'found in the name itself');
  });

  await section(report, 'U1 a name without a record', async () => {
    const x = await life(); await unrecorded(x.u); const s = await newSession(x.u);
    assert.equal(await nameOf(x.u, x.first), x.first.name);
    await ask(x.u, s);
    assert.equal(await stored(x.u, x.first.name), 1, 'held and read, not erased unread');
    const scope = await claimScope(x.u); assert.equal(await nameScope(scope), 'NAMED');
    assert.equal(await nameOf(x.u, x.first), x.first.name, 'nothing was found: it is given again');
    await remove(x.u, 'SESSION', x.y.s);
    assert.deepEqual([await nameOf(x.u, x.first), await nameOf(x.u, x.second)], [null, null], 'nothing says it did not come from there');
  });

  await section(report, 'W1 the consent withdrawn', async () => {
    const { u, first, second } = await life();
    await withdraw(u);
    const s = await newSession(u); const t = await turn(u, s, { content: 'كلام' });
    const given = JSON.stringify((await server("SELECT public.server_living_reply_knowledge_v1($1, $2, $3, false, '{}', NULL, NULL, NULL, 4000) AS k", [u, s, t]))[0].k);
    assert.ok(!given.includes(first.name) && !given.includes(second.name));
  });

  await section(report, 'M1 the rows from before', async () => {
    const x = await life(); const text = readFileSync(new URL('./migrations/0313_intel_semantic_review_01_names_forgotten_v1.sql', import.meta.url), 'utf8').replace(/\r/gu, '');
    const backfill = text.slice(text.indexOf('UPDATE cognition_private.living_contexts c SET named_at = c.created_at'), text.indexOf('DO $$\nDECLARE r record;'));
    await control(async () => {
      await unrecorded(x.u); await q(backfill);
      const r = await row(x.first.id);
      assert.deepEqual([r.name, r.name_memory_ids], [x.first.name, [x.m1.id]]);
      for (const t of [x.x.t, x.y.t]) assert.ok(r.name_seen_unit_ids.includes(await unitOf(t)), 'every reflection since');
      assert.ok(!(await row(x.second.id)).name_seen_unit_ids.includes(await unitOf(x.x.t)), 'none from before it was there');
    });
    await control(async () => {
      // as a deletion before 0313 left it: the mark is there, the name too
      await replica(() => q("INSERT INTO cognition_private.suppression_marks (user_id, subject_kind, subject_id, command_id, reason) VALUES ($1, 'SESSION', $2, gen_random_uuid(), 'OWNER_DELETION')", [x.u, x.x.s]));
      await unrecorded(x.u); assert.equal(await stored(x.u, x.first.name), 1);
      await q(backfill);
      assert.deepEqual([await stored(x.u, x.first.name), await nameOf(x.u, x.second)], [0, x.second.name]);
    });
  });

  await section(report, 'N1 NEGATIVE CONTROL: the erasure and the reading as they were', async () => {
    const { u, first, x } = await life();
    await control(async () => {
      await q(`CREATE OR REPLACE FUNCTION cognition_private.erase_context_names_v1(p_user_id uuid, p_unrecorded boolean) RETURNS void LANGUAGE sql AS $$ SELECT NULL::void $$`);
      await q(`CREATE OR REPLACE FUNCTION cognition_private.context_names_v1(p_user_id uuid) RETURNS SETOF uuid LANGUAGE sql STABLE AS $$ SELECT c.id FROM cognition_private.living_contexts c WHERE c.user_id = p_user_id $$`);
      await remove(u, 'SESSION', x.s);
      assert.equal(await nameOf(u, first), first.name, 'the name of what was deleted is given');
    });
  });

  await section(report, 'N2 NEGATIVE CONTROL: the reading as it was, for what is withheld and not erased', async () => {
    const { u, m1, first } = await life();
    await control(async () => {
      await replica(() => q("UPDATE public.memories SET status = 'DELETED' WHERE id = $1", [m1.id]));
      assert.equal(await nameOf(u, first), null);
      await q(`CREATE OR REPLACE FUNCTION cognition_private.context_names_v1(p_user_id uuid) RETURNS SETOF uuid LANGUAGE sql STABLE AS $$ SELECT c.id FROM cognition_private.living_contexts c WHERE c.user_id = p_user_id $$`);
      assert.equal(await nameOf(u, first), first.name);
    });
  });
}

runVerifier('0313', async (setStage) => {
  await a.connect();
  await q("SET lock_timeout = '20s'");
  await q("SET statement_timeout = '120s'");
  const report = createScenarioReport('0313', { query: q, restore: async () => { await q('ROLLBACK').catch(() => undefined); await q('RESET ROLE').catch(() => undefined); } });
  setStage('scenarios'); await scenarios(report);
  setStage('account'); await section(report, 'Z1 the account erasure leaves nothing', async () => { await erase(); });
  report.print();

  report.assertAllPassed();
}, async () => {
  try { await q('ROLLBACK').catch(() => undefined); await q('RESET ROLE').catch(() => undefined); await erase(); } finally { await a.end().catch(() => undefined); }
});
