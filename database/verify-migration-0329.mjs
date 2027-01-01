// Real-PostgreSQL verifier for migration 0329 (R3 WP4-B): a conversation of any length. Synthetic data only; no provider.
//   C0  catalogue: the shared bodies are nobody's; the topics read is the server's; the search of older words is the person's own, under their row security
//   E1  nothing forgotten: the four history reads say exactly what the definitions 0329 replaced say
//   F1  every kind of forgetting (Decision C): message by message, unit by unit and in all four histories, the same as the definitions replaced
//       N-F1 NEGATIVE CONTROL: with one of its conditions broken the comparison sees it
//   F2  forgetting between two reads: the next read already withholds it, and gives it back when the request is withdrawn
//   B1  a batch missing any one of its parts is refused with the same words as before     N-B1 NEGATIVE CONTROL: without the count it is not
//   A1  another person's conversation is refused
//   T1  the topics of a reading: v1 is what it was; v2 gives the ones named and the latest asked for, and never one that is withheld
//   T2  without consent there are none     T3  a request past its bound is refused
//   S1  words said before the page are found by what is rare in them, in their own words; nothing inside the page is given
//   S2  what was forgotten is withheld there as well; another person finds nothing
//   R1  what a Replay may show is not read through anything 0329 replaced but the one rule of forgetting, and that rule says the same
//   Z1  the account erasure leaves nothing
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createScenarioReport } from './verifier-scenarios.mjs';
import { runVerifier } from './public-runtime-verifier-support.mjs';
import { createSemanticWorld } from './isr-01-0253-semantic-world.mjs';
import { BEFORE_0329 } from './r3-0329-anchor.mjs';
import { a, activate, control, erase, newSession, one, person, q, replica, rows, section, server, unifiedPerson, withdraw } from './unified-verifier-support.mjs';

const HISTORIES = Object.keys(BEFORE_0329).filter((k) => k.includes('_runtime_context_')).map((k) => k.slice('public.'.length, k.indexOf('(')));
const OLD = (name) => `before0329.${name}`;
/** The definitions 0329 replaced, in a schema of their own, calling each other and not the new ones. */
async function restoreBefore() {
  await q('DROP SCHEMA IF EXISTS before0329 CASCADE'); await q('CREATE SCHEMA before0329');
  const own = ['withheld_spans_v1', 'unit_withheld_v1', 'shown_unit_v1'];
  const names = [...own, ...Object.keys(BEFORE_0329).map((k) => k.replace(/^\w+\.|\(.*$/gu, ''))];
  const moved = (text) => text.replace(new RegExp(`\\b(?:public|cognition_private)\\.(${names.join('|')})\\b`, 'gu'), 'before0329.$1');
  await q(moved(BEFORE_0329['cognition_private.withheld_spans_but_v1(uuid,uuid)']));
  for (const name of own) for (const { d } of await rows("SELECT pg_get_functiondef(p.oid) AS d FROM pg_proc p WHERE p.proname = $1 AND p.pronamespace = 'cognition_private'::regnamespace", [name])) await q(moved(d));
  for (const [key, text] of Object.entries(BEFORE_0329)) if (!key.includes('withheld_spans_but_v1')) await q(moved(text));
}
const read = async (fn, s, u) => { try { return (await rows(`SELECT to_jsonb(x) AS x FROM ${fn}($1, $2) x`, [s, u])).map((r) => r.x); } catch (e) { return `${e.code} ${e.message}`; } };
/** Inside a transaction a refusal would end it: each read has its own savepoint. */
const safely = async (fn, s, u) => { await q('SAVEPOINT r'); const out = await read(fn, s, u); await q(typeof out === 'string' ? 'ROLLBACK TO SAVEPOINT r' : 'RELEASE SAVEPOINT r'); return out; };
async function sameHistories(x, note) {
  for (const name of HISTORIES) assert.deepEqual(await safely(`public.${name}`, x.s, x.u), await safely(OLD(name), x.s, x.u), `${note}: ${name}`);
}
const seen = { names: 0 };
/** Every message's spans and every unit of the person, by both. Answers how many units are withheld. */
async function sameForgetting(x, note, scopes = [null]) {
  for (const but of scopes) {
    const spans = (fn) => rows(`SELECT t.id, s.span_start, s.span_end FROM public.conversation_turns t CROSS JOIN LATERAL ${fn}(t.id, $2) s WHERE t.user_id = $1 GROUP BY 1, 2, 3 ORDER BY 1, 2 NULLS FIRST, 3`, [x.u, but]);
    assert.deepEqual(await spans('cognition_private.withheld_spans_but_v1'), await spans('before0329.withheld_spans_but_v1'), `${note}: messages`);
  }
  const units = await rows(`SELECT c.id, before0329.unit_withheld_v1(c.user_id, c.id) AS was, EXISTS (SELECT 1 FROM cognition_private.withheld_units_v1(c.user_id, c.session_id) w WHERE w.unit_id = c.id) AS now
    FROM public.conversation_units c WHERE c.user_id = $1 ORDER BY 1`, [x.u]);
  assert.ok(units.length > 0);
  for (const unit of units) assert.equal(unit.now, unit.was, `${note}: unit ${unit.id}`);
  const names = await rows(`SELECT t.id, before0329.topic_name_withheld_v1($1, t.id) AS was, cognition_private.topic_name_withheld_v1($1, t.id) AS now FROM public.conversation_threads t WHERE t.user_id = $1`, [x.u]);
  assert.ok(names.length > 0); for (const name of names) assert.equal(name.now, name.was, `${note}: the name of ${name.id}`);
  seen.names += names.filter((name) => name.was).length;
  return units.filter((unit) => unit.was).length;
}

async function world() {
  const u = await person();
  const semantic = createSemanticWorld({ q, rows });
  await q('BEGIN');
  const first = await semantic.sessionOne(u); await semantic.quietExchange(u, first);
  await q('COMMIT'); await q('RESET ROLE');
  await activate(u);
  const turns = (await rows('SELECT id, role, source_turn_id, content FROM public.conversation_turns WHERE session_id = $1 ORDER BY created_at, id', [first.session])).map((t) => t);
  const said = turns.filter((t) => t.role === 'USER').map((t) => t.id);
  const reply = (id) => turns.find((t) => t.source_turn_id === id).id;
  return { u, s: first.session, said, reply, threads: Object.values(first.threads), units: await rows('SELECT id, source_turn_id, source_span_start AS a, source_span_end AS b FROM public.conversation_units WHERE session_id = $1 ORDER BY session_position', [first.session]) };
}
/** One request to forget, as it stands at some moment. */
async function scope(x, { state = 'CONFIRMED', request, confirm = null, named = true, origin = [], words = [], examined = [], user = x.u, session = x.s }) {
  const id = randomUUID();
  await q("SET LOCAL session_replication_role = 'replica'");
  await q(`INSERT INTO cognition_private.forget_scopes (id, user_id, session_id, request_turn_id, confirm_turn_id, confirmed_at, state, named_at, origin_turn_ids)
           VALUES ($1, $2, $3, $4, $5, CASE WHEN $6 = 'CONFIRMED' THEN clock_timestamp() END, $6, CASE WHEN $7 THEN clock_timestamp() END, $8)`, [id, user, session, request, confirm, state, named, origin]);
  for (const [turn, from, to, unread = false] of words) await q('INSERT INTO cognition_private.withheld_words (scope_id, user_id, turn_id, span_start, span_end, unread) VALUES ($1, $2, $3, $4, $5, $6)', [id, user, turn, from, to, unread]);
  for (const [turn, done] of examined) await q("INSERT INTO cognition_private.forget_examined (scope_id, user_id, kind, item_id, read_at) VALUES ($1, $2, 'TURN', $3, CASE WHEN $4 THEN now() END)", [id, user, turn, done]);
  await q("SET LOCAL session_replication_role = 'origin'");
  return id;
}

async function scenarios(report) {
  const x = await world(); const [t1, t2] = x.said; const unit = x.units[0];
  await restoreBefore();

  await section(report, 'C0 catalogue', async () => {
    const can = async (role, fn) => (await one('SELECT has_function_privilege($1, $2, $3) AS ok', [role, fn, 'EXECUTE'])).ok;
    for (const fn of ['cognition_private.withheld_spans_of_v1(uuid[],uuid)', 'cognition_private.withheld_units_v1(uuid,uuid)', 'cognition_private.incomplete_batch_v1(uuid,uuid,integer)',
      'cognition_private.analysed_history_v1(uuid,uuid)', 'cognition_private.require_analysed_history_v1(uuid,uuid,integer,integer)']) {
      for (const role of ['anon', 'authenticated', 'service_role']) assert.equal(await can(role, fn), false, `${role} ${fn}`);
    }
    for (const [fn, who] of [['public.server_read_interpretation_topics_v2(uuid,uuid,uuid[],integer)', 'service_role'], ['public.conversation_exchanges_sharing_v1(uuid,integer,text[])', 'authenticated']]) {
      for (const role of ['anon', 'authenticated', 'service_role']) assert.equal(await can(role, fn), role === who, `${role} ${fn}`);
    }
    assert.equal((await one("SELECT prosecdef AS d FROM pg_proc WHERE proname = 'conversation_exchanges_sharing_v1'")).d, false, 'under the person\'s own row security');
    assert.equal(Number((await one("SELECT count(*) AS n FROM pg_proc WHERE proname = ANY ($1) AND provolatile = 'v'", [['withheld_spans_of_v1', 'withheld_units_v1', 'analysed_history_v1', 'incomplete_batch_v1', 'server_read_interpretation_topics_v2', 'conversation_exchanges_sharing_v1']])).n), 0, 'they only read');
  });

  await section(report, 'E1 nothing forgotten: the histories are what they were', async () => {
    await q('BEGIN');
    assert.equal(await sameForgetting(x, 'none'), 0); await sameHistories(x, 'none');
    const [full] = await read('public.get_conversation_full_semantic_runtime_context_v1', x.s, x.u);
    assert.equal(full.prior_cus.length, x.units.length); assert.ok(full.focus_candidates.length > 0 && full.reference_handles.length > 0);
    await q('ROLLBACK');
  });

  const half = Math.max(unit.a + 1, Math.floor((unit.a + unit.b) / 2));
  const STATES = {
    'asked, not confirmed': [{ state: 'REQUESTED', request: t1, named: false }, 0],
    'confirmed, its words not found yet': [{ request: t1, confirm: t2, named: false }],
    'confirmed, part of it read and nothing found': [{ request: t2, named: false, examined: [[t1, true], [x.reply(t1), false]] }],
    'the whole of a message': [{ request: t2, words: [[t1, null, null]] }],
    'part of a message': [{ request: t2, words: [[unit.source_turn_id, unit.a, half]] }],
    'the message that asked, and the one that said yes': [{ request: t1, confirm: t2 }],
    'the words of the message that asked are named: only they': [{ request: unit.source_turn_id, words: [[unit.source_turn_id, unit.a, half]] }],
    'the message a deleted memory came from': [{ request: t2, origin: [t1] }],
    'words that could not be read again': [{ request: t2, words: [[t1, null, null, true]] }],
    'two requests at once': [{ request: t2, words: [[t1, null, null]] }, null, { request: t1, confirm: t2, named: false }],
  };
  await section(report, 'F1 every kind of forgetting withholds what it did', async () => {
    for (const [note, [first, expected, second]] of Object.entries(STATES)) {
      await control(async () => {
        const ids = [await scope(x, first), ...(second ? [await scope(x, second)] : [])];
        const held = await sameForgetting(x, note, [null, ...ids]); await sameHistories(x, note);
        if (typeof expected === 'number') assert.equal(held, expected, note); else assert.ok(held > 0, `${note}: something is withheld`);
      });
    }
    assert.ok(seen.names > 0, 'some of the topic names were withheld, and some were not');
  });
  await section(report, 'N-F1 NEGATIVE CONTROL: a broken condition is seen', async () => {
    const def = (await one("SELECT pg_get_functiondef('cognition_private.withheld_spans_of_v1(uuid[],uuid)'::regprocedure) AS d")).d;
    for (const [from, to, state] of [['OR t.id = s.confirm_turn_id', '', STATES['the message that asked, and the one that said yes'][0]], ['s.named_at IS NULL AND t.created_at', 's.named_at IS NULL AND false AND t.created_at', STATES['confirmed, its words not found yet'][0]]]) {
      await control(async () => { await scope(x, state); assert.ok(def.includes(from)); await q(def.replace(from, to)); await assert.rejects(sameForgetting(x, 'broken'), { code: 'ERR_ASSERTION' }); });
    }
  });

  await section(report, 'F2 forgetting between two reads', async () => {
    await control(async () => {
      const words = async () => (await read('public.get_conversation_full_semantic_runtime_context_v1', x.s, x.u))[0].prior_cus.find((cu) => cu.cu_id === unit.id).committed_text;
      const before = await words(); const id = await scope(x, { request: t2, words: [[unit.source_turn_id, unit.a, half]] });
      const { m } = await one('SELECT cognition_private.withheld_mark_v1() AS m');
      assert.notEqual(before, m); assert.equal(await words(), m, 'the very next read');
      await q("SET LOCAL session_replication_role = 'replica'"); await q('DELETE FROM cognition_private.withheld_words WHERE scope_id = $1', [id]); await q('DELETE FROM cognition_private.forget_scopes WHERE id = $1', [id]); await q("SET LOCAL session_replication_role = 'origin'");
      assert.equal(await words(), before);
    });
  });

  const PARTS = ['conversation_focus_commit_batches', 'conversation_thread_commit_batches', 'conversation_thread_semantic_commit_batches', 'conversation_live_focus_commit_batches'];
  const UNIT_PARTS = ['conversation_unit_focus_semantics', 'conversation_emerging_focus_attention_events', 'conversation_thread_semantic_unit_results'];
  await section(report, 'B1 an incomplete batch is refused, whichever of its parts is missing', async () => {
    const batches = await rows('SELECT id FROM public.conversation_unit_commit_batches WHERE session_id = $1 ORDER BY committed_at, id', [x.s]);
    for (const [table, key, of] of [...PARTS.map((t) => [t, 'commit_batch_id', (b) => b.id]), ...UNIT_PARTS.map((t) => [t, 'cu_id', () => unit.id])]) {
      await control(async () => {
        await q("SET LOCAL session_replication_role = 'replica'");
        assert.equal((await q(`DELETE FROM public.${table} WHERE ${key} = $1`, [of(batches[0])])).rowCount > 0, true, table);
        await q("SET LOCAL session_replication_role = 'origin'");
        await sameHistories(x, table);
        assert.match(String(await safely('public.get_conversation_full_semantic_runtime_context_v1', x.s, x.u)), /^[0-9A-Z]{5} /u, `${table} refuses`);
      });
    }
  });
  await section(report, 'N-B1 NEGATIVE CONTROL: an old batch is caught by the count over all of them', async () => {
    await control(async () => {
      const fn = "'cognition_private.incomplete_batch_v1(uuid,uuid,integer)'::regprocedure"; const def = (await one(`SELECT pg_get_functiondef(${fn}) AS d`)).d;
      await q("SET LOCAL session_replication_role = 'replica'"); await q('DELETE FROM public.conversation_emerging_focus_attention_events WHERE cu_id = $1', [unit.id]); await q("SET LOCAL session_replication_role = 'origin'");
      const only = def.replace('LIMIT 20', 'LIMIT 0'); assert.notEqual(only, def); await q(only);
      assert.ok((await one('SELECT cognition_private.incomplete_batch_v1($1, $2, 1) AS b', [x.s, x.u])).b, 'seen without the newest twenty');
      const blind = only.replace('AND coalesce(n.attention, 0) = b.unit_count', ''); assert.notEqual(blind, only); await q(blind);
      assert.equal((await one('SELECT cognition_private.incomplete_batch_v1($1, $2, 1) AS b', [x.s, x.u])).b, null);
    });
  });

  await section(report, 'A1 another person is refused', async () => {
    const other = await unifiedPerson(); await q('BEGIN');
    for (const name of HISTORIES) { const now = await safely(`public.${name}`, x.s, other); assert.equal(now, await safely(OLD(name), x.s, other)); assert.match(String(now), /^42501 /u); }
    await q('ROLLBACK');
  });

  const topics = (ids, latest, u = x.u, s = x.s) => server('SELECT * FROM public.server_read_interpretation_topics_v2($1, $2, $3::uuid[], $4)', [u, s, ids, latest]);
  await section(report, 'T1 the topics of a reading', async () => {
    const was = await rows('SELECT * FROM before0329.server_read_interpretation_topics_v1($1, $2)', [x.u, x.s]); const byId = (list) => [...list].sort((m, n) => (m.thread_id < n.thread_id ? -1 : 1));
    assert.ok(was.length > 1); assert.deepEqual(byId(await server('SELECT * FROM public.server_read_interpretation_topics_v1($1, $2)', [x.u, x.s])), byId(was));
    const all = await topics([], 500); assert.deepEqual(byId(all), byId(was));
    assert.deepEqual(await topics([], 1), all.slice(0, 1)); assert.deepEqual(await topics([], 0), []);
    const last = all.at(-1).thread_id;
    assert.deepEqual((await topics([last, randomUUID()], 1)).map((t) => t.thread_id), [all[0].thread_id, last]);
    await control(async () => {
      await rows('SELECT * FROM public.server_suppress_cognitive_subjects_v1($1, $2, $3, $4)', [x.u, randomUUID(), 'THREAD', [last]]);
      assert.deepEqual((await rows('SELECT thread_id FROM public.server_read_interpretation_topics_v2($1, $2, $3::uuid[], 500)', [x.u, x.s, [last]])).filter((t) => t.thread_id === last), [], 'named, and still withheld');
    });
  });
  await section(report, 'T2 without consent none; T3 past its bound refused', async () => {
    const gone = await unifiedPerson(); const s = await newSession(gone); await withdraw(gone);
    assert.deepEqual(await topics([], 500, gone, s), []);
    for (const [ids, latest] of [[[], 501], [[], -1], [Array.from({ length: 501 }, () => randomUUID()), 1]]) await assert.rejects(topics(ids, latest), { code: '22023' });
  });

  await section(report, 'S1, S2 words said before the page', async () => {
    const u = await unifiedPerson(); const s = await newSession(u); const other = await unifiedPerson();
    const turns = Array.from({ length: 260 }, (_, i) => ({ id: randomUUID(), reply: randomUUID(), i, text: i === 3 ? 'جدّتي كانت بتعمل مُربّى التين' : i === 5 ? 'سر اصطناعي عن التين' : i === 250 ? 'التين تاني' : `كلام عادي رقم ${i}` }));
    await replica(async () => {
      for (const [role, id, text, source] of [['USER', 'id', 'text', null], ['ASSISTANT', 'reply', 'text', 'id']]) {
        await q(`INSERT INTO public.conversation_turns (id, session_id, user_id, role, status, content, source_turn_id, created_at, completed_at)
                 SELECT x.id, $1, $2, $3, 'COMPLETED', x.text, x.source, now() - interval '1 day' + x.i * interval '1 minute', now() FROM jsonb_to_recordset($4::jsonb) x(id uuid, text text, source uuid, i int)`,
          [s, u, role, JSON.stringify(turns.map((t) => ({ id: t[id], text: role === 'USER' ? t[text] : 'رد', source: source ? t[source] : null, i: t.i })))]);
      }
    });
    const mine = async (who, page, terms) => { await q("SELECT set_config('request.jwt.claims', $1, true), set_config('request.jwt.claim.sub', $2, true)", [JSON.stringify({ sub: who, role: 'authenticated' }), who]); await q('SET LOCAL ROLE authenticated');
      const out = await rows('SELECT user_content AS said FROM public.conversation_exchanges_sharing_v1($1, $2, $3)', [s, page, terms]); await q('RESET ROLE'); return out.map((r) => r.said); };
    await control(async () => {
      const found = await mine(u, 200, ['تين', 'عادي']);
      assert.ok(found.includes(turns[3].text) && found.includes(turns[5].text), 'the rare word leads, with its marks or without'); assert.ok(found.length <= 24);
      assert.equal(found.includes(turns[250].text), false, 'the page is not read twice');
      assert.deepEqual(await mine(u, 260, ['تين']), [], 'nothing is before a page that holds everything'); assert.deepEqual(await mine(u, 200, []), []); assert.deepEqual(await mine(u, 200, ['زرافه']), []);
      assert.deepEqual(await mine(other, 200, ['تين']), [], 'another person');
      await scope({ u, s }, { request: turns[9].id, words: [[turns[5].id, null, null]] });
      const now = await mine(u, 200, ['تين']); assert.ok(now.includes(turns[3].text)); assert.equal(now.includes(turns[5].text), false, 'its words are withheld');
    });
  });

  await section(report, 'R1 a Replay keeps its own permitted history', async () => {
    const names = Object.keys(BEFORE_0329).map((k) => k.replace(/^\w+\.|\(.*$/gu, '')).filter((name) => name !== 'withheld_spans_but_v1');
    const replay = await rows("SELECT p.proname AS f FROM pg_proc p WHERE p.proname LIKE '%replay%' AND p.prosrc ~ $1", [names.join('|')]);
    assert.deepEqual(replay, [], 'no Replay function reads a history or a topic list 0329 rewrote');
  });
  await q('DROP SCHEMA before0329 CASCADE');
}

runVerifier('0329', async (setStage) => {
  await a.connect();
  await q("SET lock_timeout = '20s'"); await q("SET statement_timeout = '120s'");
  const report = createScenarioReport('0329', { query: q, restore: async () => { await q('ROLLBACK').catch(() => undefined); await q('RESET ROLE').catch(() => undefined); } });
  setStage('scenarios'); await scenarios(report);
  report.print();
  report.assertAllPassed();
}, async () => {
  try { await q('ROLLBACK').catch(() => undefined); await q('RESET ROLE').catch(() => undefined); await q('DROP SCHEMA IF EXISTS before0329 CASCADE'); await erase(); } finally { await a.end().catch(() => undefined); }
});
