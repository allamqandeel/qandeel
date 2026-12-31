// Real-PostgreSQL verifier for migration 0326 (R3 WP4-A): the unified foundation. Synthetic data only; no provider.
//   C0  catalogue: the allowance is nobody's to write; each new function is only its own role's
//   P1  no consent text: analysis refused, no provider covered, nothing claimed; the owner's allowance alone opens it; the other states answer as before
//   L1  a paused person does not hold up another's learning            N1  NEGATIVE CONTROL: before 0326 the other is never reached
//   L2  words said during a pause, or before one, are left aside and the later ones are learned once; a deletion asked for changes nothing
//                                                                       N2  NEGATIVE CONTROL: before 0326 every reflection is discarded, again and again
//   L3  an event delivered and lost is delivered again, waits longer each time, five times at most, then lets the later turns go on; nothing healthy is touched
//   L4  a stretch whose execution is gone is not recorded as learned   L5  what waits is counted by cause, without anybody's name or word
//   M1  a Reading stands on its topic in a later conversation, not in one that began before it was known; Replay's V1 answers exactly as before
//   M2  the person's own words stand under it; not a corrected fact's, not a hidden Reading's
//   M3  a deleted conversation, a barred topic and a forgotten Reading place nothing
//   M4  a Reading formed without a new fact is recorded in its conversation   N4  NEGATIVE CONTROL
//   M5  the matters still open, and only those
//   M6  the words a Reading rests on, from any conversation: as of that moment, for their owner, never deleted, forgotten or waiting for review
//   Z1  the account erasure leaves nothing
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createScenarioReport } from './verifier-scenarios.mjs';
import { runVerifier } from './public-runtime-verifier-support.mjs';
import { a, control, count, erase, fact, newSession, one, q, replica, rows, section, server, unifiedPerson } from './unified-verifier-support.mjs';
import { claim, command, complete, EMPTY, only, said } from './reflection-verifier-support.mjs';

const act = async (u, fn) => (await server(`SELECT outcome FROM public.server_${fn}_cognitive_analysis_v1($1, $2)`, [u, randomUUID()]))[0].outcome;
const learnFrom = async (...people) => { await only(...people); await q("UPDATE cognition_private.unified_people SET since = clock_timestamp() - interval '2 hours' WHERE user_id = ANY ($1)", [people]); };
const learned = async (t) => await count('SELECT count(*) FROM cognition_private.learned_turns WHERE turn_id = $1', [t]) === 1;

/** The functions 0326 edited as they were before it (the named edits taken back), inside a control. */
async function before0326(edits) {
  const sql = readFileSync(new URL('./migrations/0326_r3_wp4a_unified_foundation_v1.sql', import.meta.url), 'utf8').replaceAll('\r', '');
  const texts = [...sql.matchAll(/\((\d+), '([^']+)',\s*\$e\$([\s\S]*?)\$e\$,\s*\$e\$([\s\S]*?)\$e\$\)/gu)];
  assert.equal(texts.length, 11, 'eleven edits, each from and to');
  for (const [, n, fn, was, becomes] of texts.reverse()) {
    if (!edits.includes(Number(n))) continue;
    const { def } = await one("SELECT replace(pg_get_functiondef($1::regprocedure), E'\\r', '') AS def", [fn]);
    const parts = def.split(becomes);
    assert.equal(parts.length, 2, `edit ${n} is there once`);
    await q(parts.join(was));
  }
}

const reading = (facts, more = {}) => ({ ...EMPTY, readings: [{ id: randomUUID(), statement: 'استنتاج اصطناعي للاختبار.', type: 'INTERPRETIVE', domain: 'GENERAL', supporting: facts.map((x) => x.id), contradicting: [], ...more }] });

// ---------------------------------------------------------------------------------------------------------------- a conversation the map can show
const unitOf = (t) => one('SELECT id, session_id s, session_position sp FROM public.conversation_units WHERE source_turn_id = $1', [t]);
/** Opens the conversation's place in time over what was said in it: its head, and what the person's world knew when it began. */
async function place(u, s, baseline) {
  await replica(async () => {
    await q(`INSERT INTO public.session_semantic_clocks (session_id, user_id, current_sp) VALUES ($1, $2, (SELECT max(session_position) FROM public.conversation_units WHERE session_id = $1))
             ON CONFLICT (session_id) DO UPDATE SET current_sp = excluded.current_sp`, [s, u]);
    await q("INSERT INTO public.session_historical_coverage (session_id, user_id, coverage_state) VALUES ($1, $2, 'COVERED') ON CONFLICT DO NOTHING", [s, u]);
    await q('INSERT INTO public.session_historical_baselines (session_id, user_id, baseline_world_version) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING', [s, u, baseline]);
  });
}
const worldNow = async (u) => Number((await one('SELECT coalesce((SELECT current_version FROM public.historical_world_semantic_clocks WHERE user_id = $1), 0) v', [u])).v);
let homes = 0;
/** A topic established by one message, with its home; the message attends to its focus. */
async function topic(u, t) {
  const x = await unitOf(t); const [id, focus] = [randomUUID(), randomUUID()]; homes += 1;
  await replica(async () => {
    await q(`INSERT INTO public.conversation_emerging_focuses (id, user_id, session_id, grounding_handle_id, started_cu_id, started_sp, started_event_sequence) VALUES ($1, $2, $3, gen_random_uuid(), $4, $5, 1)`, [focus, u, x.s, x.id, x.sp]);
    await q(`INSERT INTO public.conversation_threads (id, user_id, grounding_emerging_focus_id, established_session_id, established_cu_id, established_sp, established_event_sequence, establishment_path)
             VALUES ($1, $2, $3, $4, $5, $6, 2, 'TE-01')`, [id, u, focus, x.s, x.id, x.sp]);
    await q(`INSERT INTO public.conversation_thread_semantic_unit_results (cu_id, commit_batch_id, user_id, session_id, session_position, outcome, emerging_focus_id, thread_id, candidate_thread_ids, thread_layer_event_sequence)
             VALUES ($1, gen_random_uuid(), $2, $3, $4, 'ATTEND_EXISTING', $5, $6, '{}', NULL)`, [x.id, u, x.s, x.sp, focus, id]);
    await q("INSERT INTO public.conversation_world_spatial_authorities (user_id, address_scheme, created_at) VALUES ($1, 'QANDEEL_OSDAP_V1', now()) ON CONFLICT DO NOTHING", [u]);
    await q(`INSERT INTO public.conversation_thread_homes (thread_id, home_anchor_id, user_id, address_scheme, placement_x, placement_y, placement_attempt, placement_base_x, placement_base_y, world_fingerprint, origin_fingerprint,
               placement_engine_version, established_session_id, established_cu_id, established_sp, established_event_sequence)
             VALUES ($1, gen_random_uuid(), $2, 'QANDEEL_OSDAP_V1', $3, 0, 0, $3, 0, sha256('w'::bytea), sha256('o'::bytea), 'canonical-home-placement-engine-v1', $4, $5, $6, 2)`, [id, u, homes, x.s, x.id, x.sp]);
    await q('INSERT INTO public.historical_thread_availability (thread_id, user_id, world_version) VALUES ($1, $2, $3)', [id, u, await worldNow(u)]);
    await attend(u, x, focus);
  });
  return { id, focus };
}
const attend = (u, x, focus) => q(`INSERT INTO public.conversation_emerging_focus_attention_events (cu_id, user_id, session_id, session_position, same_sp_event_sequence, attention_kind, attention_reason, emerging_focus_id, grounding_reference_index)
  VALUES ($1, $2, $3, $4, 1, 'START_NEW_FOCUS', 'DIRECT_SUBJECT', $5, 0)`, [x.id, u, x.s, x.sp, focus]);
/** One of the person's own reads, as the app asks it. */
async function mine(u, sql, v = [], owner = false) {
  await q('BEGIN');
  try {
    await q("SELECT set_config('request.jwt.claims', $1, true), set_config('request.jwt.claim.sub', $2, true)", [JSON.stringify({ sub: u, role: 'authenticated' }), u]);
    if (!owner) await q('SET LOCAL ROLE authenticated');
    return (await q(sql, v)).rows;
  } finally { await q('ROLLBACK'); }
}
const map = async (u, s, version = 2) => (await mine(u, `SELECT * FROM public.get_session_historical_projection_v${version}($1, (SELECT live_head FROM public.get_session_historical_projection_v${version}($1, 1)))`, [s], version === 1))[0]; // V1 is granted to nobody
const forget = (u, kind, id) => server('SELECT * FROM public.server_suppress_cognitive_subjects_v1($1, $2, $3, $4)', [u, randomUUID(), kind, [id]]);
/** What Luna learned from one message, given through the product's own claim and completion. */
async function learn(u, t, facts, formation) {
  const c = await claim(); assert.equal(c?.userId, u);
  assert.match(await complete(c, { learned: [{ turnId: t, command: command(facts) }], formation }), /^COMPLETED/u);
}
/** A person with one conversation: a topic, a message on it, and a Reading of what it said, on that topic. */
async function world() {
  const u = await unifiedPerson(); await only(u);
  const s = await newSession(u); const t = await said(u, s, 'كلام الشخص في موضوعه', 900);
  await place(u, s, 0); const where = await topic(u, t);
  const f = [fact(), fact()]; const formation = reading(f);
  await learn(u, t, f, formation);
  return { u, s, t, f, where, id: formation.readings[0].id };
}
async function later(u, baseline, seconds = 100) { const s = await newSession(u); await said(u, s, 'محادثة بعدها', seconds); await place(u, s, baseline); return s; }

async function scenarios(report) {
  await section(report, 'C0 catalogue', async () => {
    for (const role of ['anon', 'authenticated', 'service_role']) {
      const { any } = await one("SELECT has_table_privilege($1, 'cognition_private.synthetic_analysis_allowance', 'SELECT, INSERT, UPDATE, DELETE, TRUNCATE') AS any", [role]);
      assert.equal(any, false, role);
      for (const [fn, who] of [['rearm_lost_runtime_events_v1(integer)', 'service_role'], ['server_learning_waiting_v1()', 'service_role'], ['get_my_open_matters_v1()', 'authenticated'], ['get_my_reading_words_v1(uuid,integer,uuid)', 'authenticated']]) {
        assert.equal((await one('SELECT has_function_privilege($1, $2, \'EXECUTE\') AS ok', [role, `public.${fn}`])).ok, role === who, `${role} ${fn}`);
      }
    }
  });
  await unifiedPerson(); // the text of these scenarios is installed outside every control
  await section(report, 'P1 no text is no agreement', () => control(async () => {
    const u = randomUUID(); await q('INSERT INTO auth.users(id) VALUES ($1)', [u]);
    await replica(async () => { await q('DELETE FROM cognition_private.consent_texts'); await q('DELETE FROM cognition_private.synthetic_analysis_allowance'); });
    const now = async () => [(await server('SELECT * FROM public.server_cognition_begin_v1($1)', [u]))[0].permitted, (await server("SELECT public.server_reply_permission_v1($1, 'OPENAI') r", [u]))[0].r];
    let [permitted, reply] = await now();
    assert.equal(permitted, false); assert.equal(reply.covered, false); assert.equal(reply.state, 'GATE_NOT_INSTALLED');
    const s = await newSession(u); const { id } = await one(`INSERT INTO public.conversation_turns (id, session_id, user_id, role, status, content, processing_path, routing_reason, completed_at)
      VALUES (gen_random_uuid(), $1, $2, 'USER', 'COMPLETED', 'كلام', 'FAST', 'RUNTIME_ROUTING_V2_FAST_DEFAULT', clock_timestamp()) RETURNING id`, [s, u]);
    assert.equal((await one('SELECT analysis_permitted p FROM cognition_private.evidence_epochs WHERE evidence_id = $1', [id])).p, false, 'what is said meanwhile is stamped as said without agreement');
    await q('INSERT INTO cognition_private.synthetic_analysis_allowance DEFAULT VALUES');
    [permitted, reply] = await now();
    assert.equal(permitted, true); assert.equal(reply.covered, true);
  }));
  await section(report, 'P1b the other states: refused, paused, withdrawn, an older version', () => control(async () => {
    await q('INSERT INTO cognition_private.synthetic_analysis_allowance DEFAULT VALUES ON CONFLICT DO NOTHING');
    const u = await unifiedPerson(); const none = randomUUID(); await q('INSERT INTO auth.users(id) VALUES ($1)', [none]);
    const permitted = async (x) => (await server('SELECT * FROM public.server_cognition_begin_v1($1)', [x]))[0].permitted;
    assert.equal(await permitted(none), false, 'never agreed'); assert.equal(await permitted(u), true);
    await act(u, 'pause'); assert.equal(await permitted(u), false, 'paused'); await act(u, 'resume'); assert.equal(await permitted(u), true);
    await q("SELECT * FROM cognition_private.install_consent_text_v1('COGNITIVE_ANALYSIS_V9298', 'نص أحدث', 'a newer text')");
    assert.equal(await permitted(u), false, 'an older version');
    await server('SELECT outcome FROM public.server_withdraw_cognitive_consent_v1($1, $2)', [u, randomUUID()]); assert.equal(await permitted(u), false, 'withdrawn');
  }));

  const held = async () => {
    const [paused, other] = [await unifiedPerson(), await unifiedPerson()];
    const [s1, s2] = [await newSession(paused), await newSession(other)];
    await said(paused, s1, 'قبل الإيقاف', 900); await act(paused, 'pause'); const t = await said(other, s2, 'شخص آخر', 700);
    await learnFrom(paused, other);
    return { paused, other, t };
  };
  await section(report, 'L1 a paused person does not hold up another', async () => {
    const p = await held(); const c = await claim();
    assert.equal(c?.userId, p.other); await complete(c, { learned: [{ turnId: p.t, command: command([fact()]) }] });
    assert.equal(await claim(), null); assert.ok(await learned(p.t));
  });
  await section(report, 'N1 before 0326 the other is never reached', () => control(async () => {
    const p = await held(); await before0326([2, 3, 4]);
    for (let i = 0; i < 3; i += 1) { const c = await claim(); assert.equal(c.userId, p.paused); await server('SELECT public.server_release_reflection_v1($1, $2)', [c.reflectionId, c.attempt]); }
  }));

  const paused = async (hiddenFirst) => {
    const u = await unifiedPerson(); const s = await newSession(u); let aside;
    if (!hiddenFirst) aside = await said(u, s, 'قبل الإيقاف', 900);
    await act(u, 'pause'); if (hiddenFirst) aside = await said(u, s, 'كلام وقت الإيقاف', 800);
    await act(u, 'resume'); const shown = await said(u, s, 'كلام بعده', 600);
    await learnFrom(u);
    return { u, aside, shown };
  };
  for (const [name, during] of [['during a pause', true], ['before a pause', false]]) {
    await section(report, `L2 words said ${name} are left aside, the later ones learned once`, async () => {
      const p = await paused(during); const c = await claim();
      assert.deepEqual(c.turns.map((x) => x.turnId), [p.shown]);
      assert.ok(!c.units.some((x) => x.turnId === p.aside));
      assert.match(await complete(c, { learned: [{ turnId: p.shown, command: command([fact()]) }] }), /^COMPLETED/u);
      assert.equal(await claim(), null); assert.equal(await learned(p.aside), false); assert.ok(await learned(p.shown));
    });
    await section(report, `N2 before 0326 (${name}) every reflection is discarded`, () => control(async () => {
      const p = await paused(during); await before0326([4]);
      for (let i = 0; i < 3; i += 1) { const c = await claim(); assert.equal(await complete(c, { learned: [{ turnId: p.shown, command: command([fact()]) }] }), 'DISCARDED'); }
    }));
  }
  await section(report, 'L2b a deletion the person asked for leaves the rest to be learned', async () => {
    const u = await unifiedPerson(); const s = await newSession(u); const t = await said(u, s, 'قبل الحذف', 900);
    await server('SELECT * FROM public.server_suppress_cognitive_subjects_v1($1, $2, $3, $4)', [u, randomUUID(), 'SESSION', [randomUUID()]]);
    await learnFrom(u); const c = await claim();
    assert.deepEqual(c?.turns.map((x) => x.turnId), [t]);
    assert.match(await complete(c, { learned: [{ turnId: t, command: command([fact()]) }] }), /^COMPLETED/u);
  });

  await section(report, 'L3 a delivered event that was lost', () => control(async () => {
    await replica(() => q("UPDATE public.runtime_event_outbox SET published_at = clock_timestamp() WHERE status = 'PUBLISHED'")); // only this scenario's
    const u = await unifiedPerson(); const s = await newSession(u);
    const [first, second, fine, young] = [await said(u, s, 'أول', 900, { unread: true }), await said(u, s, 'ثان', 800, { unread: true }), await said(u, s, 'ثالث', 700), await said(u, s, 'رابع', 600, { unread: true })];
    const event = async (t, minutes, seconds) => (await one(`INSERT INTO public.runtime_event_outbox (event_id, event_type, event_version, occurred_at, producer, subject_user_id, subject_session_id, subject_turn_id, classification, schema_ref, payload,
        contains_content, retention_class, status, attempt_count, next_attempt_at, published_at, transport_message_id, created_at)
      VALUES (gen_random_uuid(), 'ConversationTurnCompleted', '2.0', clock_timestamp(), 'conversation-service', $1, $2, $3, 'SENSITIVE', 'x', '{}', false, 'OPERATIONAL_EVENT_V1', 'PUBLISHED', 1, clock_timestamp(),
        clock_timestamp() - make_interval(mins => $4), '1-0', voice_private.post_response_ordering_epoch_v1() + make_interval(secs => $5)) RETURNING event_id id`, [u, s, t, minutes, seconds])).id;
    const e = { first: await event(first, 20, 1), second: await event(second, 20, 2), fine: await event(fine, 20, 3), young: await event(young, 1, 4) };
    const rearm = async () => (await server('SELECT public.rearm_lost_runtime_events_v1(20) n'))[0].n;
    const state = async (id) => (await one('SELECT status FROM public.runtime_event_outbox WHERE event_id = $1', [id])).status;
    const again = (minutes) => q("UPDATE public.runtime_event_outbox SET status = 'PUBLISHED', published_at = clock_timestamp() - make_interval(mins => $2), transport_message_id = '2-0' WHERE event_id = $1", [e.first, minutes]);
    const waitsOn = async (t) => (await server('SELECT pending_predecessor_turn_id p FROM public.server_post_response_readiness_v1($1, $2, $3)', [u, s, t]))[0].p;
    assert.equal(await waitsOn(second), first, 'the later turn waits on the lost one: without a new delivery, for ever');
    assert.equal(await rearm(), 1);
    assert.deepEqual([await state(e.first), await state(e.second), await state(e.fine), await state(e.young)], ['RETRY', 'PUBLISHED', 'PUBLISHED', 'PUBLISHED']);
    await again(20); assert.equal(await rearm(), 0, 'the second time after half an hour'); await again(31); assert.equal(await rearm(), 1);
    for (const minutes of [61, 121, 241]) { await again(minutes); assert.equal(await rearm(), 1); }
    await again(479); assert.equal(await rearm(), 0); await again(481); assert.equal(await rearm(), 1);
    assert.equal(await state(e.first), 'QUARANTINED'); assert.deepEqual((await rows('SELECT automatic_number n FROM public.runtime_event_outbox_rearms WHERE event_id = $1 ORDER BY 1', [e.first])).map((x) => x.n), [1, 2, 3, 4, 5]);
    assert.equal(await waitsOn(second), null, 'the later turn goes on');
    assert.equal(await rearm(), 1); assert.equal(await state(e.second), 'RETRY', 'and is itself delivered again');
  }));
  await section(report, 'L4 what could not be written is not recorded as learned', () => control(async () => {
    const u = await unifiedPerson(); const s = await newSession(u); const t = await said(u, s, 'كلام', 700); await learnFrom(u);
    const c = await claim(); await replica(() => q('DELETE FROM public.post_response_intelligence_executions WHERE source_turn_id = $1', [t]));
    await q('SAVEPOINT refused'); await assert.rejects(complete(c, { formation: reading([]) })); await q('ROLLBACK TO refused'); await q('RESET ROLE');
    assert.equal(await learned(t), false);
  }));
  await section(report, 'L5 what waits, by cause', () => control(async () => {
    const u = await unifiedPerson(); const s = await newSession(u);
    await said(u, s, 'جاهز ولم يؤخذ', 2500); await said(u, s, 'لم يصل', 2400, { unread: true });
    await only(u); await q("UPDATE cognition_private.unified_people SET since = clock_timestamp() - interval '2 hours' WHERE user_id = $1", [u]);
    const answer = await server('SELECT * FROM public.server_learning_waiting_v1()');
    assert.deepEqual(answer.map((x) => [x.cause, x.turns, x.people]), [['NOT_PROCESSED', 1, 1], ['READY_NOT_TAKEN', 1, 1]]);
    assert.ok(answer.every((x) => x.oldest_seconds >= 2300 && Object.keys(x).length === 4));
    await act(u, 'pause'); assert.deepEqual(await server('SELECT * FROM public.server_learning_waiting_v1()'), [], 'a paused person waits for nothing');
  }));

  const w = await world(); const after = await later(w.u, await worldNow(w.u));
  await section(report, 'M1 the Reading stands on its topic in a later conversation', async () => {
    const birth = await map(w.u, w.s); assert.deepEqual(birth.thread_reading_appearances.map((x) => [x.threadId, x.hypothesisId]), [[w.where.id, w.id]], 'where it was formed, once');
    const next = await map(w.u, after);
    assert.deepEqual(next.thread_reading_appearances.map((x) => [x.threadId, x.hypothesisId, x.boundSp, x.current]), [[w.where.id, w.id, 1, true]]);
    assert.deepEqual((await map(w.u, after, 1)).thread_reading_appearances, [], 'what Replay is built from is unchanged');
    const early = await later(w.u, 0, 90);
    const seen = await map(w.u, early); assert.deepEqual([seen.readings, seen.thread_reading_appearances], [[], []], 'a conversation that began before it was known does not know it');
  });
  await section(report, 'M2 the person\'s own words under it', async () => {
    const birth = await map(w.u, w.s); const r = birth.readings.find((x) => x.id === w.id); const { sp } = await unitOf(w.t);
    assert.deepEqual(r.subjectGroundings, [{ emergingFocusId: w.where.focus, groundedAtSp: sp }]);
    assert.equal(birth.moments.find((m) => m.sp === sp).committedText, 'كلام الشخص في موضوعه');
    assert.deepEqual((await map(w.u, w.s, 1)).readings.find((x) => x.id === w.id).subjectGroundings, []);
    assert.deepEqual((await map(w.u, after)).readings.find((x) => x.id === w.id).subjectGroundings, [], 'words of another conversation are not placed in this one');
    await control(async () => {
      await forget(w.u, 'READING', w.id);
      await q("SELECT set_config('request.jwt.claims', $1, true), set_config('request.jwt.claim.sub', $2, true)", [JSON.stringify({ sub: w.u, role: 'authenticated' }), w.u]);
      const { readings } = await one('SELECT readings FROM public.get_session_historical_projection_v2($1, $2)', [w.s, sp]);
      assert.ok(readings.filter((x) => x.id === w.id).every((x) => x.statement === null && x.subjectGroundings.length === 0));
    });
  });
  await section(report, 'M3 nothing is placed from a deleted conversation, on a barred topic, or of a forgotten Reading', async () => {
    for (const [kind, id] of [['SESSION', w.s], ['THREAD', w.where.id], ['READING', w.id], ['MEMORY', w.f[0].id]]) {
      await control(async () => {
        await forget(w.u, kind, id);
        await q("SELECT set_config('request.jwt.claims', $1, true), set_config('request.jwt.claim.sub', $2, true)", [JSON.stringify({ sub: w.u, role: 'authenticated' }), w.u]);
        assert.deepEqual((await one('SELECT thread_reading_appearances x FROM public.get_session_historical_projection_v2($1, 1)', [after])).x, [], kind);
      });
    }
  });
  const again = async () => { // a second message with nothing new in it, from which Luna forms a Reading over what is known
    const t = await said(w.u, w.s, 'كلام بلا حقيقة جديدة', 400); await place(w.u, w.s, 0); await only(w.u);
    const c = await claim(); const formation = reading(w.f); assert.match(await complete(c, { formation }), /^COMPLETED/u); assert.ok(await learned(t));
    return one("SELECT session_id s, session_position sp FROM public.historical_reading_events WHERE hypothesis_id = $1 AND event_kind = 'CREATED'", [formation.readings[0].id]);
  };
  await section(report, 'N4 before 0326 a Reading without a new fact has no conversation', () => control(async () => { await before0326([6]); assert.equal((await again()).s, null); }));
  await section(report, 'M4 a Reading without a new fact is recorded in its conversation', async () => { const e = await again(); assert.equal(e.s, w.s); assert.ok(e.sp > 0); });
  await section(report, 'M5 the matters still open, and only those', async () => {
    const open = (id, more = '') => replica(() => q(`INSERT INTO public.memory_retrieval_profiles (memory_id, user_id, semantic_indexed, pending_state, pending_since) VALUES ($1, $2, false, 'OPEN', clock_timestamp())
      ON CONFLICT (memory_id) DO UPDATE SET pending_state = 'OPEN', pending_since = excluded.pending_since${more}`, [id, w.u]));
    const ask = () => mine(w.u, 'SELECT * FROM public.get_my_open_matters_v1()');
    assert.deepEqual(await ask(), []); await open(w.f[0].id);
    const [m, ...rest] = await ask(); assert.deepEqual([m.memory_id, m.content, m.thread_ids, rest.length], [w.f[0].id, w.f[0].content, [w.where.id], 0]);
    await open(w.f[1].id, ', set_aside_at = clock_timestamp()'); await open(w.f[0].id, ", passed_at = clock_timestamp() - interval '1 hour', last_stated_at = clock_timestamp() - interval '2 hours'");
    assert.deepEqual(await ask(), [], 'one was set aside, one has passed');
  });
  await section(report, 'M6 the words a Reading rests on, from any conversation', async () => {
    const words = (u, s, tc, id = w.id) => mine(u, 'SELECT * FROM public.get_my_reading_words_v1($1, $2, $3)', [s, tc, id]);
    const [x, ...rest] = await words(w.u, after, 1); assert.deepEqual([x.said, x.session_id, x.this_conversation, rest.length], ['كلام الشخص في موضوعه', w.s, false, 0]);
    assert.deepEqual(await words(w.u, w.s, 1), [], 'before it was formed there is nothing to open'); assert.equal((await words(w.u, w.s, 2))[0].this_conversation, true);
    await control(async () => { // the same fact told again after that moment: not known there yet
      const t = await said(w.u, w.s, 'قيل بعد ذلك', 50); await replica(() => q('INSERT INTO cognition_private.memory_evidence_sources (memory_id, user_id, source_turn_id, created_at) VALUES ($1, $2, $3, now())', [w.f[0].id, w.u, t]));
      await q("SELECT set_config('request.jwt.claims', $1, true), set_config('request.jwt.claim.sub', $2, true)", [JSON.stringify({ sub: w.u, role: 'authenticated' }), w.u]);
      assert.deepEqual((await rows('SELECT said FROM public.get_my_reading_words_v1($1, 1, $2)', [after, w.id])).map((r) => r.said), ['كلام الشخص في موضوعه']);
    });
    const other = await unifiedPerson(); await assert.rejects(words(other, after, 1)); // a conversation that is not theirs: refused as the map refuses it
    for (const [kind, id] of [['SESSION', w.s], ['READING', w.id], ['MEMORY', w.f[0].id]]) await control(async () => {
      await forget(w.u, kind, id);
      await q("SELECT set_config('request.jwt.claims', $1, true), set_config('request.jwt.claim.sub', $2, true)", [JSON.stringify({ sub: w.u, role: 'authenticated' }), w.u]);
      assert.deepEqual(await rows('SELECT * FROM public.get_my_reading_words_v1($1, 1, $2)', [after, w.id]), [], kind);
    });
  });
  await section(report, 'Z1 the account erasure leaves nothing', async () => { await erase(); });
}

runVerifier('0326', async (setStage) => {
  await a.connect();
  await q("SET lock_timeout = '20s'"); await q("SET statement_timeout = '120s'");
  const report = createScenarioReport('0326', { query: q, restore: async () => { await q('ROLLBACK').catch(() => undefined); await q('RESET ROLE').catch(() => undefined); } });
  setStage('scenarios'); await scenarios(report);
  report.print();
  report.assertAllPassed();
}, async () => {
  try { await q('ROLLBACK').catch(() => undefined); await q('RESET ROLE').catch(() => undefined); await erase(); } finally { await a.end().catch(() => undefined); }
});
