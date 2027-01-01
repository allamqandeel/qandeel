// Real-PostgreSQL verifier for migration 0330 (R3 WP4-B, AM-02): an understanding that now lives whole in a fuller one. Synthetic data only; no provider.
//   C0  catalogue: default-deny; the standing is of its own and is never reached from what is over or was wrong
//   A1  Luna absorbs: it leaves what is current with its words, evidence and history whole; the fuller one is recorded as grown from it; she is not shown it again
//   A2  it is not wrong anywhere: the person's knowledge of the topic, its history at each moment, and the copy of their data say so
//   A3  a part of their life that held it holds the fuller one
//   A4  a topic that held it holds the fuller one; one it was taken out of does not
//   B1  only hers, current, usable and undisputed: another person's, one that no longer holds, one being withheld and one the person disagrees with are left; a refused step leaves it whole and the fuller one is still formed
//   B2  the same answer may move one and absorb it; absorbing into two is one
//   R1  the fuller one no longer holds: it stands again as it stood, through every step; while it holds, nothing returns
//   F1  forgotten in the earlier: the fuller is withheld; forgotten in the fuller: the earlier stands again and says nothing of it
//   F2  a forgetting looks for its words in an absorbed one too
//   N1  NEGATIVE CONTROL: without the return, what the person never asked to forget would be lost
//   Z1  the account erasure leaves nothing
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
async function ask(u, s) {
  const t = await exchange(u, s, 'انسى الحكاية دي خالص');
  assert.equal(await open(u, t, 'FORGET', 'انسى الحكاية دي خالص', []), 'OPENED');
  const answer = await turn(u, s, { content: 'أيوه', status: 'GENERATING' });
  await finalize(u, s, answer, { outcome: 'TARGET_NOT_FOUND', answers: (await commandOf(t)).id });
}
const retire = (u, id) => held(id).then((h) => think(u, 'مبقتش كده', () => ({ formation: { ...EMPTY, moves: [{ readingId: id, expectedVersion: h.version, supporting: [], contradicting: [], standing: 'RETIRED' }] } })));
const fuller = (supporting, absorbs, statement) => ({ ...grown(supporting, [], statement), absorbs });
const statusNow = async (...ids) => Promise.all(ids.map(async (id) => (await held(id))?.status));
async function two() {
  const u = await unifiedPerson(); await only(u); const [m1, m2, m3] = [fact(), fact(), fact()];
  await think(u, 'حكاية', (t) => ({ learned: learned(t, [m1, m2, m3]) }));
  const [early, other] = [grown([m1.id], []), grown([m2.id], [])]; await form(u, early, other);
  return { u, m1, m2, m3, early, other };
}

async function scenarios(report) {
  await section(report, 'C0 catalogue', async () => {
    for (const fn of ['cognition_private.absorb_reading_v1(uuid,uuid,uuid)', 'cognition_private.return_absorbed_readings_v1(uuid,uuid)'])
      for (const role of ['anon', 'authenticated', 'service_role']) assert.equal((await one('SELECT has_function_privilege($1, $2, $3) AS ok', [role, fn, 'EXECUTE'])).ok, false);
    const may = async (from, to) => (await one('SELECT public.hypothesis_lifecycle_transition_allowed_v1($1, $2) AS ok', [from, to])).ok;
    for (const live of ['ACTIVE', 'SUPPORTED', 'MIXED', 'WEAK']) assert.deepEqual([await may(live, 'ABSORBED'), await may('ABSORBED', live)], [true, true]);
    for (const over of ['CANDIDATE', 'REJECTED', 'RETIRED', 'REOPENED', 'ABSORBED']) assert.deepEqual([await may(over, 'ABSORBED'), await may('ABSORBED', over)], [false, false]);
    assert.deepEqual([await may('SUPPORTED', 'ACTIVE'), await may('RETIRED', 'ACTIVE')], [true, false], 'the other steps are as they were');
  });

  await section(report, 'A1 it lives in the fuller one', async () => {
    const x = await two(); const before = await held(x.early.id); const full = fuller([x.m1.id, x.m3.id], [x.early.id]); await form(x.u, full);
    const now = await held(x.early.id);
    assert.deepEqual({ ...now, status: before.status, version: before.version }, before, 'its words and its evidence are whole'); assert.equal(now.status, 'ABSORBED');
    assert.deepEqual([await usable(x.u, [x.early.id, x.other.id, full.id]), await sources(full.id)], [[false, true, true], [x.early.id]]);
    assert.deepEqual((await one('SELECT before_status AS b, after_status AS a FROM public.hypothesis_lifecycle_transitions WHERE hypothesis_id = $1 ORDER BY after_version DESC LIMIT 1', [x.early.id])), { b: 'ACTIVE', a: 'ABSORBED' });
    const seen = (await think(x.u, 'كلام', () => ({}), ['اصطناعي'])).m.readings.map((r) => r.id);
    assert.deepEqual([seen.includes(x.early.id), seen.includes(x.other.id), seen.includes(full.id)], [false, true, true], 'what still says something of its own stays');
  });

  await section(report, 'A2 never told as wrong', async () => {
    const x = await two(); await form(x.u, fuller([x.m1.id], [x.early.id])); await retire(x.u, x.other.id);
    const steps = await rows("SELECT to_status AS s FROM public.historical_reading_events WHERE hypothesis_id = $1 ORDER BY to_version", [x.early.id]);
    assert.equal(steps.at(-1).s, 'ABSORBED'); assert.ok(steps.slice(0, -1).some((e) => e.s === 'ACTIVE'), 'and before it, what it was then');
    const copy = (await one('SELECT personal_data_private.build_personal_export_v1($1) AS d', [x.u])).d; const list = (function find(v) { if (v && typeof v === 'object') { if (Array.isArray(v.understanding)) return v.understanding; for (const k of Object.values(v)) { const f = find(k); if (f) return f; } } return null; })(copy);
    const said2 = (r) => list.find((e) => e.statement === r.statement)?.status;
    assert.deepEqual([said2(x.early), said2(x.other)], ['part of a fuller understanding', 'withdrawn']);
  });

  await section(report, 'A3 the part of their life that held it', async () => {
    const x = await two(); const c = context('المذاكرة', [item('READING', x.early.id)]); await think(x.u, 'جزء', () => ({ contexts: [c] }));
    const full = fuller([x.m1.id], [x.early.id]); await form(x.u, full);
    assert.deepEqual((await contextsOf(x.u)).find((k) => k.id === c.id)?.reading_ids ?? (await one('SELECT reading_ids AS r FROM cognition_private.living_contexts_v1($1) WHERE id = $2', [x.u, c.id])).r, [full.id]);
  });

  await section(report, 'A4 the topics that held it', async () => {
    const x = await two(); const born = (await one('SELECT session_id AS s FROM public.conversation_units WHERE user_id = $1 LIMIT 1', [x.u])).s;
    const [held1, left] = [randomUUID(), randomUUID()];
    await replica(async () => {
      for (const t of [held1, left]) await q(`INSERT INTO public.conversation_threads (id, user_id, grounding_emerging_focus_id, established_session_id, established_cu_id, established_sp, established_event_sequence, establishment_path)
        VALUES ($1, $2, gen_random_uuid(), $3, gen_random_uuid(), 1, 2, 'TE-01')`, [t, x.u, born]);
      await q(`INSERT INTO public.thread_reading_bindings (binding_id, user_id, session_id, thread_id, hypothesis_id, bound_sp, bound_event_sequence, world_version, unbound_sp, unbound_event_sequence)
        VALUES (gen_random_uuid(), $1, $2, $3, $5, 1, 3, 1, NULL, NULL), (gen_random_uuid(), $1, $2, $4, $5, 1, 3, 1, 1, 4)`, [x.u, born, held1, left, x.early.id]);
    });
    const full = fuller([x.m3.id], [x.early.id]);
    await think(x.u, 'كلام فيه فهم', async (t) => {
      await replica(() => q('INSERT INTO public.session_semantic_clocks (session_id, user_id, current_sp, same_sp_event_sequence) SELECT session_id, user_id, 1, 0 FROM public.conversation_turns WHERE id = $1 ON CONFLICT (session_id) DO UPDATE SET current_sp = 1', [t]));
      return { formation: { ...EMPTY, readings: [full] } };
    });
    assert.deepEqual((await rows('SELECT DISTINCT thread_id AS t FROM public.thread_reading_bindings WHERE hypothesis_id = $1 AND unbound_sp IS NULL', [full.id])).map((r) => r.t), [held1], 'where it was, and not where it was taken out of');
  });

  await section(report, 'B1 what may not be absorbed is left', async () => {
    const x = await two(); const stranger = await two(); await only(x.u); await retire(x.u, x.other.id);
    const full = fuller([x.m1.id], [stranger.early.id, x.other.id, randomUUID()]); await form(x.u, full);
    assert.deepEqual(await statusNow(full.id, stranger.early.id, x.other.id), ['ACTIVE', 'ACTIVE', 'RETIRED']); assert.deepEqual(await sources(full.id), []);
    { const r = await two(); const full2 = fuller([r.m3.id], [r.early.id]); const fn = "'public.transition_hypothesis_core_v1(uuid,uuid,integer,text,text)'::regprocedure"; const def = (await one(`SELECT pg_get_functiondef(${fn}) AS d`)).d;
      try { await q(def.replace(/\bBEGIN\b/u, "BEGIN IF p_status = 'ABSORBED' THEN RAISE EXCEPTION 'X' USING ERRCODE = 'PT409'; END IF;")); await form(r.u, full2); assert.deepEqual([await statusNow(r.early.id, full2.id), await sources(full2.id)], [['ACTIVE', 'ACTIVE'], []], 'a refused step leaves it whole, and the fuller one is formed'); } finally { await q(def); } }
    const y = await two(); const h = await held(y.early.id);
    await replica(() => q(`INSERT INTO public.understanding_contests (id, user_id, hypothesis_id, command_id, contested_version, lifecycle, reevaluation_before_status, reevaluation_after_status, reevaluation_after_version, confidence_evaluation_id, created_at)
      VALUES ($1, $2, $3, $4, $5, 'UNDER_REVIEW', 'ACTIVE', 'MIXED', $6, $7, now())`, [randomUUID(), y.u, y.early.id, randomUUID(), h.version, h.version + 1, randomUUID()]));
    await form(y.u, fuller([y.m1.id], [y.early.id, y.other.id])); assert.deepEqual(await statusNow(y.early.id, y.other.id), ['ACTIVE', 'ABSORBED'], 'a disagreement of theirs stays open, in sight');
    await replica(() => q('DELETE FROM public.understanding_contests WHERE user_id = $1', [y.u]));
    const z = await two(); await forgetFact(z.u, z.m1.id); await form(z.u, fuller([z.m3.id], [z.early.id])); assert.deepEqual(await statusNow(z.early.id), ['ACTIVE'], 'withheld: it enters nothing');
  });

  await section(report, 'B2 in one answer', async () => {
    const x = await two(); const h = await held(x.early.id); const [one1, two2] = [fuller([x.m3.id], [x.early.id, x.early.id]), fuller([x.m2.id, x.m3.id], [x.early.id])];
    await think(x.u, 'كلام', () => ({ formation: { ...EMPTY, moves: [{ readingId: x.early.id, expectedVersion: h.version, supporting: [x.m2.id], contradicting: [], standing: 'SUPPORTED' }], readings: [one1, two2] } }));
    assert.deepEqual([...(await statusNow(x.early.id, one1.id, two2.id)), await sources(one1.id), await sources(two2.id)], ['ABSORBED', 'ACTIVE', 'ACTIVE', [x.early.id], []], 'it enters the first; the second is formed all the same');
    await retire(x.u, one1.id); assert.deepEqual(await statusNow(x.early.id), ['SUPPORTED'], 'as it stood when it entered');
  });

  await section(report, 'R1 it stands again when none holds it', async () => {
    const x = await two(); const middle = fuller([x.m3.id], [x.early.id]); await form(x.u, middle); const top = fuller([x.m2.id], [middle.id]); await form(x.u, top);
    await form(x.u, grown([x.m3.id], [])); assert.deepEqual(await statusNow(x.early.id, middle.id, top.id), ['ABSORBED', 'ABSORBED', 'ACTIVE'], 'nothing returns while it holds');
    await retire(x.u, top.id); assert.deepEqual(await statusNow(x.early.id, middle.id, top.id), ['ABSORBED', 'ACTIVE', 'RETIRED']);
    await retire(x.u, middle.id); assert.deepEqual(await statusNow(x.early.id, middle.id), ['ACTIVE', 'RETIRED']);
  });

  const afterForgetting = async () => { const x = await two(); const full = fuller([x.m3.id], [x.early.id]); await form(x.u, full); await forgetFact(x.u, x.m3.id); await work(x.u); return { ...x, full }; };
  await section(report, 'F1 what is forgotten', async () => {
    const x = await two(); const full = fuller([x.m3.id], [x.early.id]); await form(x.u, full);
    await forgetFact(x.u, x.m1.id); assert.deepEqual(await usable(x.u, [x.early.id, full.id, x.other.id]), [false, false, true]);
    assert.ok(!(await everywhere(x.u)).includes(full.statement)); await work(x.u); await form(x.u); assert.deepEqual(await usable(x.u, [x.early.id, full.id, x.other.id]), [false, false, true]);
    const y = await afterForgetting(); assert.deepEqual(await usable(y.u, [y.early.id, y.full.id]), [false, false]); await form(y.u);
    assert.deepEqual([await statusNow(y.early.id), await usable(y.u, [y.early.id, y.full.id])], [['ACTIVE'], [true, false]]); assert.ok(!(await everywhere(y.u)).includes(y.full.statement));
  });
  await section(report, 'N1 NEGATIVE CONTROL: without the return it would be lost', async () => {
    const y = await afterForgetting(); const fn = "'cognition_private.return_absorbed_readings_v1(uuid,uuid)'::regprocedure"; const def = (await one(`SELECT pg_get_functiondef(${fn}) AS d`)).d;
    try { await q(def.replace('BEGIN', 'BEGIN RETURN 0;')); await form(y.u); assert.deepEqual(await usable(y.u, [y.early.id]), [false]); } finally { await q(def); }
    await form(y.u); assert.deepEqual(await usable(y.u, [y.early.id]), [true]);
  });
  await section(report, 'F2 a forgetting looks in it too', async () => {
    const x = await two(); await form(x.u, fuller([x.m3.id], [x.early.id])); const s = await newSession(x.u); await ask(x.u, s);
    const given = (await rows('SELECT i.id FROM cognition_private.forget_scopes f CROSS JOIN LATERAL cognition_private.forget_items_v1(f, f.origin_turn_ids) i WHERE f.user_id = $1', [x.u])).map((r) => r.id);
    assert.ok(given.includes(x.early.id) && given.includes(x.other.id));
  });
}

runVerifier('0330', async (setStage) => {
  await a.connect();
  await q("SET lock_timeout = '20s'");
  await q("SET statement_timeout = '120s'");
  const report = createScenarioReport('0330', { query: q, restore: async () => { await q('ROLLBACK').catch(() => undefined); await q('RESET ROLE').catch(() => undefined); } });
  setStage('scenarios'); await scenarios(report);
  setStage('account'); await section(report, 'Z1 the account erasure leaves nothing', async () => {
    assert.ok(await count('SELECT count(*) FROM cognition_private.reading_sources WHERE absorbed') > 0); await erase();
    assert.equal(await count('SELECT count(*) FROM cognition_private.reading_sources WHERE absorbed'), 0);
  });
  report.print();

  report.assertAllPassed();
}, async () => {
  try { await q('ROLLBACK').catch(() => undefined); await q('RESET ROLE').catch(() => undefined); await erase(); } finally { await a.end().catch(() => undefined); }
});
