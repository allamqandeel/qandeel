// Real-PostgreSQL verifier for migration 0318 (Protection & Memory Control Completion, part 2: the person's own view; QAN-BL-INTEL-47, QAN-BL-INTEL-26).
// Synthetic data only; no provider.
//   C0  catalogue: default-deny
//   V1  before anything is forgotten, every door of the person's view gives both matters
//   V2  a confirmed forgetting, still being searched: what is in the matter's place is shown by no door; what is elsewhere is, although no model is given it yet
//   V3  finished: the matter by no door, the rest by every one; a Reading resting on both goes; the same in a new connection
//   V4  asked for in words alone, its place unknown: nothing unread is shown, the conversations stay; and as it is read, the rest comes back
//   V5  asked for in words, on a topic: that topic only
//   V6  a search that failed takes no protection away
//   V7  a deleted conversation: by no door and not in the export, at once
//   V8  another person, and a withdrawal: their own view is unchanged
//   N1-N2  NEGATIVE CONTROLS: without the question the forgotten matter is shown, by every door
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import process from 'node:process';
import pg from 'pg';
import { createScenarioReport } from './verifier-scenarios.mjs';
import { runVerifier } from './public-runtime-verifier-support.mjs';
import { a, capture, commandOf, control, count, erase, exchange, fact, finalize, newSession, one, open, q, replica, rows, section, server, turn, unifiedPerson, withdraw } from './unified-verifier-support.mjs';
import { attributed, said, topic } from './topic-changes-verifier-support.mjs';
import { asOwner, reading } from './initiative-verifier-support.mjs';

const [MATTER, OTHER] = ['موضوع الحكاية القديمة', 'موضوع السباحة'];
/** A topic of one conversation, one message, one Memory of it, one Reading on the Memory, bound to the topic, with a gap. */
async function told(u, content, name) {
  const s = await newSession(u); const unit = await said(u, s, content); const thread = await topic(u, unit, name);
  await attributed(null, unit, thread);
  const m = fact(); await capture(u, s, unit.turn, [m]);
  await replica(async () => {
    await q("INSERT INTO public.conversation_world_spatial_authorities (user_id, address_scheme, created_at) VALUES ($1, 'QANDEEL_OSDAP_V1', now()) ON CONFLICT DO NOTHING", [u]);
    await q(`INSERT INTO public.conversation_thread_homes (thread_id, home_anchor_id, user_id, address_scheme, placement_x, placement_y, placement_attempt, placement_base_x, placement_base_y,
               world_fingerprint, origin_fingerprint, placement_engine_version, established_session_id, established_cu_id, established_sp, established_event_sequence)
             VALUES ($1, gen_random_uuid(), $2, 'QANDEEL_OSDAP_V1', $3, 0, 0, $3, 0, sha256('w'::bytea), sha256('o'::bytea), 'canonical-home-placement-engine-v1', $4, $5, $6, 2)`,
      [thread, u, name.length, s, unit.id, unit.sp]);
    await q("INSERT INTO public.memory_retrieval_terms (memory_id, user_id, term) VALUES ($1, $2, 'اصطناعيه') ON CONFLICT DO NOTHING", [m.id, u]);
  });
  return { s, unit, thread, m, name, r: await read(u, [m], s, thread, unit.sp) };
}
async function read(u, memories, s, thread, sp) {
  const r = await reading(u, memories);
  await replica(() => q(`INSERT INTO public.thread_reading_bindings (binding_id, user_id, session_id, thread_id, hypothesis_id, bound_sp, bound_event_sequence, world_version)
    VALUES (gen_random_uuid(), $1, $2, $3, $4, $5, 5, 1)`, [u, s, thread, r, sp]));
  return r;
}
async function world() {
  const u = await unifiedPerson();
  const [x, y] = [await told(u, 'كلام عن الحكاية', MATTER), await told(u, 'كلام عن السباحة', OTHER)];
  return { u, x, y, both: await read(u, [x.m, y.m], y.s, y.thread, y.unit.sp), now: await newSession(u) };
}
const exported = async (u, run = rows) => (await run('SELECT personal_data_private.build_personal_export_v1($1) AS e', [u]))[0].e;
/** What each door of the person's own view gives of one matter: true, by all of it that door has. `run` reads as the person. */
async function doors(w, k, { run = (sql, v) => asOwner(w.u, sql, v), service = server, base = rows } = {}) {
  const map = (await run('SELECT threads FROM public.get_user_current_personal_world_v1()'))[0].threads.find((t) => t.id === k.thread);
  const opened = (await run('SELECT thread, readings, reading_count FROM public.get_my_thread_knowledge_v2($1)', [k.thread]))[0];
  const e = await exported(w.u, base);
  const has = async (sql, v) => (await run(sql, v)).length > 0;
  return {
    memory: await has('SELECT 1 FROM public.memories WHERE id = $1', [k.m.id]),
    terms: await has('SELECT 1 FROM public.memory_retrieval_terms WHERE memory_id = $1', [k.m.id]),
    list: (await service("SELECT * FROM public.server_cognition_suppression_filter_v1($1, 'MEMORY', $2::uuid[])", [w.u, [k.m.id]])).length === 1,
    reading: await has('SELECT 1 FROM public.hypotheses WHERE id = $1', [k.r]),
    reliance: await has('SELECT * FROM public.hypothesis_evidence_reliance_v1($1::uuid[])', [[k.r]]),
    publish: (await base('SELECT public_compose_source_private.understanding_state_v1($1, $2, 1) AS s', [w.u, k.r]))[0].s === 'SHOWN',
    map: map?.name.text === k.name, topic: opened.thread.name.text === k.name, topicReading: opened.readings.some((r) => r.id === k.r),
    exportMemory: JSON.stringify(e.memory).includes(k.m.content),
    exportReading: e.understanding.length,
  };
}
const see = (yes, readings) => ({ memory: yes, terms: yes, list: yes, reading: yes, reliance: yes, publish: yes, map: yes, topic: yes, topicReading: yes, exportMemory: yes, exportReading: readings });
const modelGiven = async (w, k) => (await server("SELECT subject_id FROM public.server_cognition_read_filter_v1($1, 'MEMORY', $2::uuid[])", [w.u, [k.m.id]])).length === 1;
const claim = async (u, budget = 48_000) => (await server('SELECT public.server_claim_forget_scope_v1(NULL, $1, $2) AS s', [u, budget]))[0].s;
/** She names, whole, these messages and facts of what she was given. */
const name = async (scope, turns, ids) => (await server('SELECT public.server_name_forgotten_words_v1($1, $2, $3::uuid[], $4::jsonb, $5::uuid[], $6) AS r', [scope.scopeId, scope.userId, scope.originTurnIds,
  JSON.stringify(scope.turns.filter((t) => turns.includes(t.turnId)).map((t) => ({ turnId: t.turnId, start: 0, end: Array.from(t.content).length }))),
  (scope.kept ?? []).map((k) => k.id).filter((id) => ids.includes(id)), scope.attempt]))[0].r;
async function finish(w, turns, ids) { for (let n = 0; n < 20; n += 1) { const s = await claim(w.u); assert.ok(s); if (await name(s, turns, ids) === 'NAMED') return; } throw new Error('never finished'); }
/** Pointed at the stored fact, and done. */
async function forgetFact(w) {
  const t = await turn(w.u, w.now, { content: 'انسى المعلومة دي', status: 'GENERATING' });
  assert.equal((await finalize(w.u, w.now, t, { outcome: 'FORGOTTEN', target: w.x.m.id }))[0].outcome, 'FORGOTTEN'); return t;
}
/** Asked for in words that point at no stored fact, then a yes. */
async function forgetWords(w, thread = null) {
  const unit = await said(w.u, w.now, 'انسى الحكاية دي خالص'); await turn(w.u, w.now, { role: 'ASSISTANT', content: 'رد', source: unit.turn });
  if (thread) await attributed(null, unit, thread);
  assert.equal(await open(w.u, unit.turn, 'FORGET', 'انسى الحكاية دي خالص', []), 'OPENED');
  const yes = await turn(w.u, w.now, { content: 'أيوه', status: 'GENERATING' });
  assert.equal((await finalize(w.u, w.now, yes, { outcome: 'TARGET_NOT_FOUND', answers: (await commandOf(unit.turn)).id }))[0].outcome, 'TARGET_NOT_FOUND');
  return unit.turn;
}

async function scenarios(report) {
  await section(report, 'C0 catalogue', async () => {
    assert.equal(await count(`SELECT count(*) FROM pg_roles r CROSS JOIN pg_proc p WHERE r.rolname IN ('anon', 'authenticated', 'service_role') AND p.pronamespace = 'cognition_private'::regnamespace AND has_function_privilege(r.rolname, p.oid, 'EXECUTE')`), 0);
    assert.equal(await count("SELECT count(*) FROM pg_proc p WHERE p.proname = 'get_my_thread_knowledge_v1' AND has_function_privilege('authenticated', p.oid, 'EXECUTE')"), 0, 'the older topic reader is closed to everybody');
  });

  await section(report, 'V1 before anything is forgotten', async () => {
    const w = await world();
    assert.deepEqual([await doors(w, w.x), await doors(w, w.y)], [see(true, 3), see(true, 3)]);
  });

  await section(report, 'V2 V3 a confirmed forgetting, searched and then finished', async () => {
    const w = await world(); await forgetFact(w);
    for (const stage of ['searching', 'finished']) {
      assert.deepEqual(await doors(w, w.x), see(false, 1), `${stage}: the matter`);
      assert.deepEqual(await doors(w, w.y), see(true, 1), `${stage}: what is elsewhere`);
      assert.equal((await asOwner(w.u, 'SELECT 1 FROM public.hypotheses WHERE id = $1', [w.both])).length, 0, `${stage}: what rests on both`);
      assert.equal(await modelGiven(w, w.y), stage === 'finished', 'a model is given nothing unread');
      if (stage === 'searching') await finish(w, [w.x.unit.turn], [w.x.m.id]);
    }
    const e = await exported(w.u); assert.equal(e.memory.filter((m) => m.state === 'forgotten' && m.text === null).length, 1, 'still held, said to be, without its words');
    const other = new pg.Client({ connectionString: process.env.DATABASE_URL }); await other.connect();
    try { assert.equal(JSON.stringify((await other.query('SELECT personal_data_private.build_personal_export_v1($1) AS e', [w.u])).rows[0].e.memory).includes(w.x.m.content), false, 'and in a new connection'); } finally { await other.end(); }
  });

  await section(report, 'V4 asked for in words, its place unknown', async () => {
    const w = await world(); await forgetWords(w);
    assert.deepEqual([await doors(w, w.x), await doors(w, w.y)], [see(false, 0), see(false, 0)], 'nothing unread');
    assert.equal((await asOwner(w.u, 'SELECT 1 FROM public.conversation_sessions')).length, 3, 'their conversations stay');
    assert.equal((await asOwner(w.u, 'SELECT threads FROM public.get_user_current_personal_world_v1()'))[0].threads.length, 2, 'and the topics keep their places');
    await finish(w, [w.x.unit.turn], [w.x.m.id]);
    assert.deepEqual([await doors(w, w.x), await doors(w, w.y)], [see(false, 1), see(true, 1)], 'read: the rest comes back');
  });

  await section(report, 'V5 asked for in words, on a topic', async () => {
    const w = await world(); await forgetWords(w, w.x.thread);
    assert.deepEqual([await doors(w, w.x), await doors(w, w.y)], [see(false, 1), see(true, 1)]);
  });

  await section(report, 'V6 a search that failed', async () => {
    const w = await world(); await forgetFact(w);
    for (let n = 0; n < 5; n += 1) { assert.ok(await claim(w.u), `try ${n + 1}`); await q("UPDATE cognition_private.forget_scopes SET retry_at = retry_at - interval '2 hours' WHERE user_id = $1 AND isfinite(retry_at)", [w.u]); }
    assert.equal(await claim(w.u), null, 'given up for now');
    assert.deepEqual([await doors(w, w.x), await doors(w, w.y)], [see(false, 1), see(true, 1)]);
  });

  await section(report, 'V7 a deleted conversation', async () => {
    const w = await world();
    assert.equal((await server("SELECT outcome FROM public.server_delete_my_cognitive_subject_v1($1, $2, 'SESSION', $3)", [w.u, randomUUID(), w.x.s]))[0].outcome, 'DELETED');
    const e = await exported(w.u);
    assert.equal(e.conversations.length, 2); assert.equal(JSON.stringify(e).includes('كلام عن الحكاية'), false, 'not in the export, before anything is erased');
    assert.equal(JSON.stringify(e.memory).includes(w.x.m.content), false); assert.equal(e.understanding.length, 1);
    assert.equal(await count('SELECT count(*) FROM public.conversation_turns WHERE id = $1', [w.x.unit.turn]), 1, 'nothing is erased yet');
    assert.equal((await asOwner(w.u, 'SELECT 1 FROM public.memories WHERE id = $1', [w.x.m.id])).length + (await asOwner(w.u, 'SELECT 1 FROM public.hypotheses WHERE id = $1', [w.x.r])).length, 0);
    assert.deepEqual(await doors(w, w.y), see(true, 1));
  });

  await section(report, 'V8 another person, and a withdrawal', async () => {
    const [w, z] = [await world(), await world()]; await forgetFact(w); await withdraw(z.u);
    assert.deepEqual([await doors(z, z.x), await doors(z, z.y)], [see(true, 3), see(true, 3)], 'a withdrawal bars use, not the person\'s own view');
    assert.equal((await asOwner(z.u, 'SELECT 1 FROM public.memories WHERE user_id = $1', [w.u])).length, 0);
  });

  const inControl = (w, k) => doors(w, k, { base: rows, service: async (sql, v) => (await q(sql, v)).rows, run: async (sql, v = []) => {
    await q("SELECT set_config('request.jwt.claims', $1, true), set_config('request.jwt.claim.sub', $2, true)", [JSON.stringify({ sub: w.u, role: 'authenticated' }), w.u]);
    await q('SET LOCAL ROLE authenticated'); const out = (await q(sql, v)).rows; await q('RESET ROLE'); return out; } });
  await section(report, 'N1 N2 NEGATIVE CONTROLS: the doors without the question', async () => {
    const w = await world(); await forgetWords(w); await finish(w, [w.x.unit.turn], [w.x.m.id]);
    await control(async () => {
      assert.deepEqual(await inControl(w, w.x), see(false, 1), 'as it is');
      for (const [name, from, to] of [
        ['cognition_private.owner_hidden_v1(uuid,text)', "IF p_kind NOT IN ('MEMORY', 'READING') THEN RETURN v_barred", 'IF true THEN RETURN v_barred'],
        ['cognition_private.owner_name_hidden_v1(uuid,uuid)', 'IF NOT cognition_private.topic_name_withheld_v1(p_user_id, p_thread_id) THEN RETURN false', 'IF true THEN RETURN false']]) {
        const original = (await one('SELECT pg_get_functiondef($1::regprocedure) AS d', [name])).d; const weakened = original.replace(from, () => to);
        assert.notEqual(weakened, original); await q(weakened);
      }
      const shown = await inControl(w, w.x);
      assert.ok(shown.map && shown.topic && shown.reading && shown.topicReading && shown.exportReading === 3, 'the marks alone show it');
    });
  });
}

runVerifier('0318', async (setStage) => {
  await a.connect();
  await q("SET lock_timeout = '20s'");
  await q("SET statement_timeout = '120s'");
  const report = createScenarioReport('0318', { query: q, restore: async () => { await q('ROLLBACK').catch(() => undefined); await q('RESET ROLE').catch(() => undefined); } });
  setStage('scenarios'); await scenarios(report);
  setStage('account'); await section(report, 'Z1 the account erasure leaves nothing', async () => { await erase(); });
  report.print();
  report.assertAllPassed();
}, async () => {
  try { await q('ROLLBACK').catch(() => undefined); await q('RESET ROLE').catch(() => undefined); await erase(); } finally { await a.end().catch(() => undefined); }
});
