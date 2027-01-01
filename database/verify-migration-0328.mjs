// Real-PostgreSQL verifier for migration 0328 (R3 WP2): the live map at any size. Synthetic data only; no provider.
//   C0  catalogue: the live map is the person's alone; the two cores are nobody's; every function 0328 rewrote keeps its own role
//   C1  everything the map asks of the server only reads: no map read can write a row or ask for work, so none can reach a model
//   P1  a person of 300 topics and 299 links reads all of them, now and at a position (257 used to refuse the whole map)
//   P2  a world of 256 topics or fewer is given whole, exactly as V2 gives it
//   P3  a large world: every topic is in the light index; a region gives what V2 gives of its topics, whole, and nothing of the others
//   P4  a Reading related to one in the region, and what this conversation itself formed, come with it, however far
//   P5  what is forgotten is withheld from the live map exactly as from V2: a topic, a Reading, a fact
//   P6  a merged topic with a live link neither appears nor refuses the current world     N6  NEGATIVE CONTROL: the link is there
//   P7  a region asked for wrongly is refused; another person's conversation is refused
//   P8  the words of a Reading, read alone, are the words read with the whole world
//   P10 the definitions 0328 replaced, put back beside it, say the same of the same knowledge     N10 NEGATIVE CONTROL: they refuse 300 topics' links
//   P9  a relation corrected by the person or by ANDEEL's review is the one the map draws; understood again later, it answers over a review, never over the person
//   P12 a Shared World of 1,200 places: its reader has every place, the first and the last; a member without a place's message does not have the place;
//       someone outside has none, and someone who left has none     N12 NEGATIVE CONTROL: the read 0328 replaced had the oldest 400 and never the newest
//   Z1  the account erasure leaves nothing
// With `--wire` (npm run prove:live-map:postgrest; needs POSTGREST_URL and POSTGREST_JWT_SECRET) the same worlds are read as the phone reads them: the API's own
// compiled map route, its own data client, and a REAL PostgREST - the one part nothing above, and no stand-in of a proof server, can show:
//   W1  the regions the phone names reach the function: a small world whole, a large one's region exactly as the database gives it
//   W2  the function reads the regions as a JSON list     N-W2 NEGATIVE CONTROL: as the array text a database driver writes, they are refused
//   W3  another person's conversation is not found, and nobody without an identity, nor the server's own role, can ask
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createScenarioReport } from './verifier-scenarios.mjs';
import { runVerifier } from './public-runtime-verifier-support.mjs';
import { BEFORE_0328 } from './r3-0328-anchor.mjs';
import { largeSharedWorld } from './shared-field-fixture.mjs';
import { a, control, erase, newSession, one, q, replica, rows, section, server, unifiedPerson } from './unified-verifier-support.mjs';

const LIVE = 'public.get_session_live_map_v1(uuid,integer,jsonb,uuid)';
const STEP = 500_000;
const COLUMNS = 'session_id, live_head, tc, sealed, revision, moments, emerging_focuses, live_focus, threads, thread_reading_appearances, readings, reading_relations, evidence_participations, materials, gaps, questions, question_appearances, confidences';
const claims = (u) => q("SELECT set_config('request.jwt.claims', $1, true), set_config('request.jwt.claim.sub', $2, true)", [JSON.stringify({ sub: u, role: 'authenticated' }), u]);
/** One of the person's own reads, as the app asks it. */
async function mine(u, sql, v = []) {
  await q('BEGIN');
  try { await claims(u); await q('SET LOCAL ROLE authenticated'); return (await q(sql, v)).rows; } finally { await q('ROLLBACK'); }
}
const refused = async (work, code) => { let e; try { await work(); } catch (x) { e = x; } assert.equal(e?.code, code, e?.message); };
const forget = (u, kind, id) => server('SELECT * FROM public.server_suppress_cognitive_subjects_v1($1, $2, $3, $4)', [u, randomUUID(), kind, [id]]);

/**
 * A person of `n` topics laid on a line, each linked to the next, each with one Reading resting on one fact; learned before the
 * open conversation began. Reading 0 is related to the last Reading. Everything the map draws, and nothing else.
 */
async function world(n) {
  const u = await unifiedPerson(); const born = await newSession(u); const s = await newSession(u);
  const topics = Array.from({ length: n }, () => ({ id: randomUUID(), focus: randomUUID(), unit: randomUUID(), reading: randomUUID(), fact: randomUUID() }))
    .sort((x, y) => (x.id < y.id ? -1 : 1));
  const col = (k) => topics.map((t) => t[k]);
  await replica(async () => {
    await q("INSERT INTO public.conversation_world_spatial_authorities (user_id, address_scheme, created_at) VALUES ($1, 'QANDEEL_OSDAP_V1', now()) ON CONFLICT DO NOTHING", [u]);
    await q(`INSERT INTO public.conversation_units (id, user_id, session_id, source_turn_id, commit_batch_id, source_role, speaker_state, source_modality, ordinal_within_turn, source_span_start, source_span_end, committed_text, source_content_sha256, session_position)
             SELECT x, $1, $2, gen_random_uuid(), gen_random_uuid(), 'USER', 'RESOLVED', 'TEXT', 0, 0, 1, 'x', sha256('x'), i FROM unnest($3::uuid[]) WITH ORDINALITY z(x, i)`, [u, born, col('unit')]);
    await q(`INSERT INTO public.conversation_emerging_focuses (id, user_id, session_id, grounding_handle_id, started_cu_id, started_sp, started_event_sequence)
             SELECT f, $1, $2, gen_random_uuid(), c, i, 1 FROM unnest($3::uuid[], $4::uuid[]) WITH ORDINALITY z(f, c, i)`, [u, born, col('focus'), col('unit')]);
    await q(`INSERT INTO public.conversation_threads (id, user_id, grounding_emerging_focus_id, established_session_id, established_cu_id, established_sp, established_event_sequence, establishment_path)
             SELECT t, $1, f, $2, c, i, 2, 'TE-01' FROM unnest($3::uuid[], $4::uuid[], $5::uuid[]) WITH ORDINALITY z(t, f, c, i)`, [u, born, col('id'), col('focus'), col('unit')]);
    await q(`INSERT INTO public.conversation_thread_homes (thread_id, home_anchor_id, user_id, address_scheme, placement_x, placement_y, placement_attempt, placement_base_x, placement_base_y, world_fingerprint, origin_fingerprint,
               placement_engine_version, established_session_id, established_cu_id, established_sp, established_event_sequence)
             SELECT t, gen_random_uuid(), $1, 'QANDEEL_OSDAP_V1', i * ${STEP}, 0, 0, i * ${STEP}, 0, sha256('w'::bytea), sha256('o'::bytea), 'canonical-home-placement-engine-v1', $2, c, i, 2
               FROM unnest($3::uuid[], $4::uuid[]) WITH ORDINALITY z(t, c, i)`, [u, born, col('id'), col('unit')]);
    await q('INSERT INTO public.conversation_thread_semantic_names (thread_id, user_id, name_text, prompt_version) SELECT t, $1, $3 || i, $4 FROM unnest($2::uuid[]) WITH ORDINALITY z(t, i)', [u, col('id'), 'موضوع ', 'v1']);
    await q('INSERT INTO public.historical_thread_availability (thread_id, user_id, world_version) SELECT t, $1, i FROM unnest($2::uuid[]) WITH ORDINALITY z(t, i)', [u, col('id')]);
    await q(`INSERT INTO public.conversation_thread_semantic_relations (thread_id, related_thread_id, user_id, relation, understood_session_id, understood_sp, prompt_version)
             SELECT x, y, $1, 'RELATED', $2, 1, 'v1' FROM unnest($3::uuid[], $4::uuid[]) z(x, y)`, [u, born, col('id').slice(0, -1), col('id').slice(1)]);
    await q("INSERT INTO public.memories (id, user_id, type, content, source, confidence, importance, status) SELECT m, $1, 'PERSONAL_FACT', $3 || i, 'USER_STATED', 0.9, 0.6, 'ACTIVE' FROM unnest($2::uuid[]) WITH ORDINALITY z(m, i)", [u, col('fact'), 'حقيقة ']);
    await q("INSERT INTO public.historical_material_events (event_id, user_id, memory_id, event_kind, to_status, memory_version, world_version) SELECT gen_random_uuid(), $1, m, 'CREATED', 'ACTIVE', 1, 1000 FROM unnest($2::uuid[]) m", [u, col('fact')]);
    await q(`INSERT INTO public.hypotheses (id, user_id, statement, type, domain, scope, origin, status, supporting_evidence_ids, contradicting_evidence_ids, assumptions, disconfirming_conditions)
             SELECT h, $1, $4 || i, 'INTERPRETIVE', 'GENERAL', 'USER', 'SYSTEM_GENERATED', 'ACTIVE', ARRAY['memory:' || m], '{}', '{}', '{}' FROM unnest($2::uuid[], $3::uuid[]) WITH ORDINALITY z(h, m, i)`, [u, col('reading'), col('fact'), 'استنتاج ']);
    await q("INSERT INTO public.historical_reading_events (event_id, user_id, hypothesis_id, event_kind, to_status, to_version, world_version) SELECT gen_random_uuid(), $1, h, 'CREATED', 'ACTIVE', 1, 2000 FROM unnest($2::uuid[]) h", [u, col('reading')]);
    await q(`INSERT INTO public.historical_evidence_participation_events (event_id, user_id, hypothesis_id, evidence_id, evidence_role, event_kind, reading_version, world_version)
             SELECT gen_random_uuid(), $1, h, 'memory:' || m, 'SUPPORTING', 'ATTACHED', 1, 2000 FROM unnest($2::uuid[], $3::uuid[]) z(h, m)`, [u, col('reading'), col('fact')]);
    await q(`INSERT INTO public.thread_reading_bindings (binding_id, user_id, session_id, thread_id, hypothesis_id, bound_sp, bound_event_sequence, world_version)
             SELECT gen_random_uuid(), $1, $2, t, h, 1, 3, 2000 FROM unnest($3::uuid[], $4::uuid[]) z(t, h)`, [u, born, col('id'), col('reading')]);
    const pair = [topics[0].reading, topics[n - 1].reading].sort();
    await q("INSERT INTO public.historical_reading_relation_events (event_id, user_id, hypothesis_a, hypothesis_b, event_kind, world_version) VALUES (gen_random_uuid(), $1, $2, $3, 'LEGACY_BASELINE', 2000)", [u, ...pair]);
    await q('INSERT INTO public.historical_world_semantic_clocks (user_id, current_version) VALUES ($1, 3000) ON CONFLICT (user_id) DO UPDATE SET current_version = 3000', [u]);
    await q(`INSERT INTO public.conversation_units (id, user_id, session_id, source_turn_id, commit_batch_id, source_role, speaker_state, source_modality, ordinal_within_turn, source_span_start, source_span_end, committed_text, source_content_sha256, session_position, created_at)
             VALUES (gen_random_uuid(), $1, $2, gen_random_uuid(), gen_random_uuid(), 'USER', 'RESOLVED', 'TEXT', 0, 0, 1, 'x', sha256('x'), 1, now() + interval '1 second')`, [u, s]);
    for (const [id, head] of [[born, n], [s, 1]]) {
      await q('INSERT INTO public.session_semantic_clocks (session_id, user_id, current_sp) VALUES ($1, $2, $3) ON CONFLICT (session_id) DO UPDATE SET current_sp = excluded.current_sp', [id, u, head]);
      await q("INSERT INTO public.session_historical_coverage (session_id, user_id, coverage_state) VALUES ($1, $2, 'COVERED') ON CONFLICT DO NOTHING", [id, u]);
      await q('INSERT INTO public.session_historical_baselines (session_id, user_id, baseline_world_version) VALUES ($1, $2, 3000) ON CONFLICT (session_id) DO UPDATE SET baseline_world_version = 3000', [id, u]);
    }
  });
  return { u, s, born, topics };
}
const V2 = `SELECT ${COLUMNS} FROM public.get_session_historical_projection_v2($1, 1)`;
const LIVE_SQL = `SELECT ${COLUMNS}, detail_thread_ids, recent_thread_ids FROM public.get_session_live_map_v1($1, 1, $2::jsonb, $3)`;
const over = (from, to) => JSON.stringify([[String(from * STEP), '-10', String(to * STEP), '10']]);
const split = ({ detail_thread_ids: detail, recent_thread_ids: _recent, ...map }) => ({ detail, map });
const v2 = async (w) => (await mine(w.u, V2, [w.s]))[0];
const live = async (w, regions, reading = null) => split((await mine(w.u, LIVE_SQL, [w.s, regions, reading]))[0]);
/** What V2 says of these topics alone, everything else of it as it is. */
function within(map, ids) {
  const placed = map.thread_reading_appearances.filter((x) => ids.has(x.threadId)); const known = new Set(placed.map((x) => x.hypothesisId));
  const participations = map.evidence_participations.filter((x) => known.has(x.readingId ?? x.hypothesisId)); const facts = new Set(participations.map((x) => x.memoryId ?? x.materialId));
  return { thread_reading_appearances: placed, readings: map.readings.filter((x) => known.has(x.id)), evidence_participations: participations, materials: map.materials.filter((x) => facts.has(x.id)) };
}
const sameKnowledge = (map, expected, why) => { for (const key of Object.keys(expected)) assert.deepEqual(map[key], expected[key], `${why}: ${key}`); };

async function scenarios(report) {
  await section(report, 'C0 each function is only its own role\'s', async () => {
    for (const [fn, who] of [[LIVE, ['authenticated']], ['public.live_map_at_v1(uuid,integer,uuid[],uuid[])', []], ['public.session_knowledge_at_v1(uuid,integer,uuid[])', []], ['public.get_session_historical_projection_v1(uuid,integer)', []],
      ['public.get_session_historical_projection_v2(uuid,integer)', ['authenticated']], ['public.get_my_thread_relations_v1(uuid,integer)', ['authenticated']], ['public.get_user_current_personal_world_v1()', ['authenticated']],
      ['public.get_my_reading_words_v1(uuid,integer,uuid)', ['authenticated']], ['public.server_read_thread_relations_v1(uuid,uuid[],uuid,integer)', ['service_role']]]) {
      for (const role of ['anon', 'authenticated', 'service_role']) assert.equal((await one("SELECT has_function_privilege($1, $2, 'EXECUTE') ok", [role, fn])).ok, who.includes(role), `${fn} ${role}`);
    }
    const p = await one('SELECT prosecdef, proowner::regrole::text AS owner, proconfig::text AS config FROM pg_proc WHERE oid = $1::regprocedure', [LIVE]);
    assert.deepEqual([p.prosecdef, p.owner, /search_path=/u.test(p.config)], [true, 'postgres', true]);
  });

  const big = await world(300);
  await section(report, 'P1 300 topics and their 299 links, now and at a position', async () => {
    const now = (await mine(big.u, 'SELECT relations FROM public.get_my_thread_relations_v1(NULL, NULL)'))[0].relations;
    const then = (await mine(big.u, 'SELECT relations FROM public.get_my_thread_relations_v1($1, 1)', [big.s]))[0].relations;
    assert.equal(now.length, 299); assert.deepEqual(then, now);
    assert.equal((await mine(big.u, 'SELECT threads FROM public.get_user_current_personal_world_v1()'))[0].threads.length, 300);
  });
  await section(report, 'P2 a world of 256 or fewer is given whole', async () => {
    const small = await world(5); const whole = await v2(small);
    assert.equal(whole.readings.length, 5);
    for (const regions of ['[]', over(1, 1)]) assert.deepEqual(await live(small, regions), { detail: null, map: whole });
  });
  const whole = await v2(big); const ids = (from, to) => new Set(big.topics.slice(from - 1, to).map((t) => t.id));
  await section(report, 'P3 every topic, and what is known in the region', async () => {
    assert.equal(whole.readings.length, 300);
    const index = await live(big, null);
    assert.deepEqual(index.map.threads, whole.threads); assert.deepEqual([index.map.readings, index.map.materials, index.detail], [[], [], []]);
    const seen = await live(big, over(100, 120));
    assert.deepEqual(seen.map.threads, whole.threads); assert.deepEqual(new Set(seen.detail), ids(100, 120));
    sameKnowledge(seen.map, within(whole, ids(100, 120)), 'the region');
    for (const key of ['session_id', 'live_head', 'tc', 'sealed', 'revision', 'moments', 'emerging_focuses', 'live_focus']) assert.deepEqual(seen.map[key], whole[key], key);
    const two = await live(big, JSON.stringify([...JSON.parse(over(10, 12)), ...JSON.parse(over(200, 201))]));
    sameKnowledge(two.map, within(whole, new Set([...ids(10, 12), ...ids(200, 201)])), 'two regions');
    const everywhere = await live(big, over(0, 400)); assert.deepEqual({ ...everywhere.map }, whole, 'the regions together are the whole');
  });
  await section(report, 'P10 the definitions before 0328 say the same of the same knowledge', async () => {
    const reads = [[`SELECT ${COLUMNS} FROM public.get_session_historical_projection_v1($1, 1)`, [big.s]], [V2, [big.s]], ['SELECT threads FROM public.get_user_current_personal_world_v1()', []],
      ['SELECT * FROM public.get_my_reading_words_v1($1, 1, $2)', [big.s, big.topics[7].reading]]];
    const all = async () => { const out = []; for (const [sql, v] of reads) out.push(await rows(sql, v)); return out; };
    await control(async () => {
      await claims(big.u); const now = await all();
      for (const text of Object.values(BEFORE_0328)) await q(text);
      assert.equal((await one('SELECT prosrc LIKE $1 AS new FROM pg_proc WHERE oid = $2::regprocedure', ['%session_knowledge_at_v1%', 'public.get_session_historical_projection_v1(uuid,integer)'])).new, false);
      assert.deepEqual(await all(), now);
    });
    await control(async () => {
      for (const text of Object.values(BEFORE_0328)) await q(text);
      await claims(big.u); await q('SAVEPOINT refused');
      await assert.rejects(q('SELECT relations FROM public.get_my_thread_relations_v1(NULL, NULL)'), undefined, 'N10 NEGATIVE CONTROL: before 0328 the links of 300 topics are refused'); await q('ROLLBACK TO SAVEPOINT refused');
    });
  });
  await section(report, 'P4 what is related or held open comes with it, however far', async () => {
    const seen = await live(big, over(1, 3)); assert.deepEqual(new Set(seen.detail), new Set([...ids(1, 3), ...ids(300, 300)]));
    assert.equal(seen.map.reading_relations.length, 1);
    const held = await live(big, over(100, 100), big.topics[199].reading); assert.deepEqual(new Set(held.detail), new Set([...ids(100, 100), ...ids(200, 200)]));
  });
  await section(report, 'P11 the topics spoken of last, this conversation\'s first', () => control(async () => {
    const speak = (t, session, days) => replica(() => q(`INSERT INTO public.conversation_thread_focus_bindings (emerging_focus_id, binding_id, thread_id, user_id, session_id, bound_cu_id, bound_sp, same_sp_event_sequence, binding_kind, created_at)
      VALUES (gen_random_uuid(), gen_random_uuid(), $1, $2, $3, $4, 1, 2, 'SESSION_CONTINUITY', now() - make_interval(days => $5))`, [t.id, big.u, session, t.unit, days]));
    const [today, lastWeek, here] = [big.topics[60], big.topics[61], big.topics[250]];
    await speak(lastWeek, big.born, 7); await speak(today, big.born, 0); await speak(here, big.s, 30); await claims(big.u);
    const seen = await one(LIVE_SQL, [big.s, over(1, 1), null]);
    assert.deepEqual(seen.recent_thread_ids, [here.id, today.id, lastWeek.id]);
    for (const t of [today, lastWeek, here]) assert.ok(seen.detail_thread_ids.includes(t.id), 'what is known in them is ready with the map');
  }));
  await section(report, 'P5 what is forgotten is withheld as V2 withholds it', async () => {
    const t = big.topics[109];
    for (const [kind, id] of [['THREAD', t.id], ['READING', t.reading], ['MEMORY', t.fact]]) await control(async () => {
      await forget(big.u, kind, id); await claims(big.u);
      const after = (await rows(V2, [big.s]))[0]; const seen = split((await rows(LIVE_SQL, [big.s, over(100, 120), null]))[0]);
      assert.notDeepEqual(after, whole, kind); assert.deepEqual(seen.map.threads, after.threads, kind); for (const [key, expected] of Object.entries(within(after, ids(100, 120)))) {
        const all = new Set(after[key].map((x) => JSON.stringify(x))); const given = seen.map[key].map((x) => JSON.stringify(x));
        assert.ok(given.every((x) => all.has(x)), `${kind}: nothing but what V2 says: ${key}`); assert.ok(expected.every((x) => given.includes(JSON.stringify(x))), `${kind}: ${key}`);
      }
      const words = JSON.stringify(seen.map); const [name, statement, fact] = ['موضوع 110"', 'استنتاج 110"', 'حقيقة 110"'];
      assert.ok(!words.includes({ THREAD: name, READING: statement, MEMORY: fact }[kind]), `${kind}: its words are not there`);
      const relations = (await one('SELECT relations FROM public.get_my_thread_relations_v1($1, 1)', [big.s])).relations; const shown = new Set(after.threads.map((x) => x.id));
      assert.ok(relations.every((r) => shown.has(r.a) && shown.has(r.b)), kind);
    });
  });
  const merge = (u, s, t) => replica(() => q(`INSERT INTO cognition_private.understanding_revisions (id, user_id, thread_id, revision_kind, related_thread_id, author, reason_code, schema_version)
    VALUES (gen_random_uuid(), $1, $2, 'MERGE', $3, 'PERSON', 'PERSON_CORRECTION', 1)`, [u, t.id, s.id]));
  await section(report, 'P6 a merged topic with a live link', () => control(async () => {
    const [into, gone] = [big.topics[50], big.topics[49]]; await merge(big.u, into, gone); await claims(big.u);
    const threads = new Set((await one('SELECT threads FROM public.get_user_current_personal_world_v1()')).threads.map((x) => x.id));
    assert.equal(threads.has(gone.id), false); assert.equal(threads.size, 299);
    const { relations } = await one('SELECT relations FROM public.get_my_thread_relations_v1(NULL, NULL)'); assert.equal(relations.length, 297);
    assert.ok(relations.every((r) => threads.has(r.a) && threads.has(r.b)), 'a link only between topics the world shows');
    assert.equal(Number((await one('SELECT count(*) n FROM public.conversation_thread_semantic_relations WHERE $1 IN (thread_id, related_thread_id)', [gone.id])).n), 2, 'N6 its links are still recorded');
  }));
  await section(report, 'P9 a corrected relation', () => control(async () => {
    const pair = (n) => [big.topics[n].id, big.topics[n + 1].id];
    const correct = (from, to, relation, author = 'PERSON') => replica(() => q(`INSERT INTO cognition_private.understanding_revisions (id, user_id, thread_id, revision_kind, related_thread_id, relation, author, reason_code, schema_version)
      VALUES (gen_random_uuid(), $1, $2, 'RELATION', $3, $4, $5, 'PERSON_CORRECTION', 1)`, [big.u, from, to, relation, author]));
    const kinds = async () => new Map((await one('SELECT relations FROM public.get_my_thread_relations_v1(NULL, NULL)')).relations.map((r) => [`${r.a}|${r.b}`, r.kind]));
    const [a1, b1] = pair(10); await correct(b1, a1, 'NOT_RELATED');                                  // the person: these two are not related
    const [a2, b2] = pair(20); await correct(b2, a2, 'PART_OF', 'OPERATOR');                       // told from the other side
    const [a3, b3] = [big.topics[30].id, big.topics[40].id]; await correct(a3, b3, 'CONTAINS');       // a pair nothing had related
    await claims(big.u); const now = await kinds();
    assert.deepEqual([now.has(`${a1}|${b1}`), now.get(`${a2}|${b2}`), now.get(`${a3}|${b3}`), now.size], [false, 'CONTAINS', 'CONTAINS', 299]);
    await replica(() => q("INSERT INTO public.conversation_thread_semantic_relations (thread_id, related_thread_id, user_id, relation, understood_session_id, understood_sp, prompt_version, created_at) VALUES ($1, $2, $3, 'RELATED', $4, 1, 'v2', now() + interval '1 hour'), ($5, $6, $3, 'RELATED', $4, 1, 'v2', now() + interval '1 hour')",
      [a1, b1, big.u, big.born, a2, b2]));
    const later = await kinds(); assert.deepEqual([later.has(`${a1}|${b1}`), later.get(`${a2}|${b2}`)], [later.has(`${a1}|${b1}`), 'RELATED'], 'understood again: it answers over a review, never over the person');
  }));
  await section(report, 'C1 the map only reads', async () => {
    const reads = ['get_session_live_map_v1', 'get_session_historical_projection_v2', 'get_my_thread_relations_v1', 'get_user_current_personal_world_v1', 'get_my_reading_words_v1', 'get_my_open_matters_v1', 'list_own_shared_semantic_field_v3', 'read_own_shared_semantic_place_v2'];
    const found = await rows("SELECT p.proname, p.provolatile FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace WHERE n.nspname = 'public' AND p.proname = ANY($1) ORDER BY 1", [reads]);
    assert.deepEqual([...new Set(found.map((f) => f.proname))].sort(), [...reads].sort());
    assert.deepEqual(found.filter((f) => f.provolatile === 'v').map((f) => f.proname), [], 'PostgreSQL itself refuses a write inside them');
  });
  await section(report, 'P7 what is asked for wrongly is refused', async () => {
    for (const bad of ['{}', '[[1,2,3,4]]', '[["1","2","3"]]', '[["1","2","3","x"]]', JSON.stringify(Array(9).fill(['1', '2', '3', '4']))]) await refused(() => live(big, bad), '22023');
    const other = await unifiedPerson(); await assert.rejects(mine(other, LIVE_SQL, [big.s, '[]', null]), /FORBIDDEN/u);
    assert.deepEqual((await mine(other, 'SELECT threads FROM public.get_user_current_personal_world_v1()'))[0].threads, []);
  });
  await section(report, 'P8 a Reading\'s words read alone', async () => {
    const t = big.topics[5]; const before = (await mine(big.u, 'SELECT * FROM public.get_my_reading_words_v1($1, 1, $2)', [big.s, t.reading]));
    assert.ok(Array.isArray(before));
    await control(async () => { await forget(big.u, 'READING', t.reading); await claims(big.u); assert.deepEqual(await rows('SELECT * FROM public.get_my_reading_words_v1($1, 1, $2)', [big.s, t.reading]), []); });
  });
  await section(report, 'P12 a Shared World of any size', async () => {
    const [first, second, outside] = [await unifiedPerson(), await unifiedPerson(), await unifiedPerson()];
    await control(async () => {
      const w = await largeSharedWorld({ q, replica, first, second, places: 1200 });
      const read = async (u, fn = 'v3') => { await claims(u); const got = await rows(`SELECT * FROM public.list_own_shared_semantic_field_${fn}($1, NULL)`, [w]); return fn === 'v3' ? got[0].places : got; };
      const said = (places) => places.map((p) => Number(/(\d+)$/u.exec(p.meaning)[1]));
      const mineAll = await read(first); assert.deepEqual(said(mineAll), Array.from({ length: 1200 }, (_, i) => i + 1));
      assert.deepEqual(Object.keys(mineAll[0]).sort(), ['meaning', 'place_id', 'semantic_region', 'world_x', 'world_y']); assert.equal(typeof mineAll[0].world_x, 'string');
      assert.match(mineAll[1199].meaning, /Mona/u, 'the safe meaning, with whose it is');
      assert.deepEqual(said(await read(second)), Array.from({ length: 1200 }, (_, i) => i + 1).filter((n) => n % 100 !== 4), 'a place whose message is not theirs is not theirs');
      assert.deepEqual(await read(outside), []);
      assert.deepEqual(said(await read(first, 'v2')), Array.from({ length: 400 }, (_, i) => i + 1), 'N12 the read before: the newest place is never in it');
      await replica(() => q('UPDATE public.shared_world_membership_episodes SET ended_at = now() WHERE world_id = $1 AND user_id = $2', [w, second]));
      assert.deepEqual(await read(second), []);
    });
  });
  await section(report, 'Z1 the account erasure leaves nothing', async () => { await erase(); });
}

/** The Supabase gateway's shape, minimally: `/rest/v1/*` to PostgREST, and `/auth/v1/user` answering a verified token. */
async function overTheWire(report) {
  const http = await import('node:http'); const { createHmac } = await import('node:crypto'); const require = (await import('node:module')).createRequire(import.meta.url);
  const postgrest = process.env.POSTGREST_URL; const secret = process.env.POSTGREST_JWT_SECRET; assert.ok(postgrest && secret, 'POSTGREST_URL and POSTGREST_JWT_SECRET are required');
  const sign = (text) => createHmac('sha256', secret).update(text).digest('base64url'); const part = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');
  const token = (given) => { const text = `${part({ alg: 'HS256', typ: 'JWT' })}.${part({ ...given, exp: Math.floor(Date.now() / 1000) + 600 })}`; return `${text}.${sign(text)}`; };
  const person = (u) => token({ sub: u, role: 'authenticated' });
  const sent = [];
  const gateway = http.createServer(async (request, response) => {
    const body = []; for await (const chunk of request) body.push(chunk); const text = Buffer.concat(body).toString('utf8'); const authorization = request.headers.authorization ?? '';
    if (request.url === '/auth/v1/user') {
      const [head, claimed, signature] = authorization.replace(/^Bearer /u, '').split('.'); const good = signature === sign(`${head}.${claimed}`);
      response.writeHead(good ? 200 : 401, { 'content-type': 'application/json' }).end(good ? JSON.stringify({ id: JSON.parse(Buffer.from(claimed, 'base64url').toString('utf8')).sub }) : '{}'); return;
    }
    sent.push({ path: request.url, text });
    const upstream = await fetch(`${postgrest.replace(/\/$/u, '')}${request.url.slice('/rest/v1'.length)}`, { method: request.method, headers: { authorization, 'content-type': 'application/json' }, body: text || undefined });
    response.writeHead(upstream.status, { 'content-type': 'application/json' }).end(await upstream.text());
  });
  await new Promise((resolve) => { gateway.listen(0, '127.0.0.1', resolve); });
  Object.assign(process.env, { SUPABASE_URL: `http://127.0.0.1:${gateway.address().port}`, SUPABASE_PUBLISHABLE_KEY: 'synthetic' });
  const load = (path, name) => require(`../apps/api/dist/${path}.js`)[name];
  const Repository = load('historical-projection/historical-projection.repository', 'HistoricalProjectionRepository'); const Auth = load('auth/supabase-auth.service', 'SupabaseAuthService');
  const Client = load('conversation/supabase-data-api.service', 'SupabaseDataApiService'); const Controller = load('conversation/conversation-historical-projection.controller', 'ConversationHistoricalProjectionController');
  const { Module } = require('@nestjs/common'); class WireModule {}
  Module({ controllers: [Controller], providers: [Auth, { provide: Repository, useValue: new Repository(new Client()) }] })(WireModule);
  const app = await require('@nestjs/core').NestFactory.create(WireModule, { logger: false }); await app.listen(0, '127.0.0.1');
  const map = async (u, s, regions) => {
    const got = await fetch(`${await app.getUrl()}/conversation/sessions/${s}/historical-projection?tc=1&depth=WORLD`, { headers: { authorization: `Bearer ${person(u)}`, 'x-andeel-map': '1', 'x-andeel-held': '', 'x-andeel-regions': regions } });
    return { status: got.status, body: await got.json() };
  };
  const ask = async (bearer, body) => {
    const got = await fetch(`${postgrest.replace(/\/$/u, '')}/rpc/get_session_live_map_v1`, { method: 'POST', headers: { ...(bearer ? { authorization: `Bearer ${bearer}` } : {}), 'content-type': 'application/json' }, body: JSON.stringify(body) });
    return { status: got.status, body: await got.json() };
  };
  try {
    const small = await world(5); const large = await world(300); const header = (from, to) => JSON.parse(over(from, to))[0].join(',');
    const words = (answer) => JSON.stringify(answer.body); const named = (answer) => large.topics.filter((t) => words(answer).includes(`"${t.reading}"`)).length;
    await section(report, 'W1 the map the phone asks for, through the real data service', async () => {
      for (const regions of ['', header(1, 5)]) {
        const got = await map(small.u, small.s, regions); assert.equal(got.status, 200, words(got));
        for (const t of small.topics) for (const id of [t.id, t.reading]) assert.ok(words(got).includes(id), 'a small world is given whole');
      }
      const got = await map(large.u, large.s, header(100, 120)); assert.equal(got.status, 200, words(got));
      for (const t of large.topics) assert.ok(words(got).includes(t.id), 'every topic');
      assert.equal(named(got), (await live(large, over(100, 120))).detail.length); assert.ok(large.topics.slice(99, 120).every((t) => words(got).includes(t.reading)), 'what is known in the region');
      const two = await map(large.u, large.s, `${header(10, 12)};${header(200, 201)}`); assert.equal(two.status, 200); assert.equal(named(two), 5, 'two regions');
      assert.deepEqual(sent.filter((x) => x.path === '/rest/v1/rpc/get_session_live_map_v1').map((x) => JSON.parse(x.text).p_regions.length), [0, 1, 1, 2], 'the client sends a JSON list, empty or not');
    });
    await section(report, 'W2 the regions are a JSON list on the wire', async () => {
      const body = { p_session_id: large.s, p_tc: 1, p_reading_id: null }; const mineToken = person(large.u);
      const row = (await ask(mineToken, { ...body, p_regions: JSON.parse(over(100, 120)) })).body[0];
      const same = (await mine(large.u, LIVE_SQL, [large.s, over(100, 120), null]))[0]; assert.deepEqual(row.readings, same.readings); assert.deepEqual(row.detail_thread_ids, same.detail_thread_ids);
      assert.equal((await ask(mineToken, { ...body, p_regions: null })).status, 200, 'none: the index alone');
      const wrong = await ask(mineToken, { ...body, p_regions: '{}' }); assert.deepEqual([wrong.status, wrong.body.code], [400, '22023'], 'N-W2 a database array\'s text is refused');
    });
    await section(report, 'W3 only the person\'s own', async () => {
      assert.equal((await map(small.u, large.s, '')).status, 404);
      const body = { p_session_id: large.s, p_tc: 1, p_regions: [], p_reading_id: null };
      for (const bearer of [null, token({ role: 'anon' }), token({ role: 'service_role' })]) { const got = await ask(bearer, body); assert.ok(['42501', 'PGRST202'].includes(got.body.code), words(got)); }
    });
  } finally { await app.close(); gateway.closeAllConnections(); await new Promise((resolve) => { gateway.close(resolve); }); }
}

runVerifier('0328', async (setStage) => {
  await a.connect();
  await q("SET lock_timeout = '20s'"); await q("SET statement_timeout = '120s'");
  const report = createScenarioReport('0328', { query: q, restore: async () => { await q('ROLLBACK').catch(() => undefined); await q('RESET ROLE').catch(() => undefined); } });
  setStage('scenarios'); await (process.argv.includes('--wire') ? overTheWire : scenarios)(report);
  report.print();
  report.assertAllPassed();
}, async () => {
  try { await q('ROLLBACK').catch(() => undefined); await q('RESET ROLE').catch(() => undefined); await erase(); } finally { await a.end().catch(() => undefined); }
});
