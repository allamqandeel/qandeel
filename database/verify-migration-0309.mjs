// Real-PostgreSQL verifier for migration 0309 (ISR-01 ARC 2 / Stage 6B): the moment, and the opening message. Synthetic data only.
//   C0  catalogue: default-deny; the due query uses its index
//   H1  every protection holds it back, says until when, counts itself once, and ends nothing; the longest one is named
//   H2  four paid looks for one person in 24 hours; a look never sent is not counted; the fifth waits
//   M1  what Luna is given: what it rests on with what replaced it, what became known since, the last words and opening; nothing withheld
//   S1  SPEAK: one completed message that answers none, in the conversation they last wrote in, its notice in the same commit, nothing of what about
//   S2  WAIT and LET_GO; no usable answer; a mark of the reply grammar is refused
//   D1  CA-S6B-05: each thing it depended on changes while she is asked: nothing is stored and nothing is delivered
//   D2  CA-S6B-03: one source lost at each point: waiting, claimed, spoken; its notice is taken back
//   T1  two workers at once; a worker lost before the answer, and after it; one opening whatever happens
//   L1  held to its end: it lapses with what held it, and Reflect sees it once
//   R1  the readers: Reply, Read, Reflect, a call, the way there; and none of them takes it for the person's words
//   R2  deletion of the conversation, forgetting, the export, the account
//   R3  a deletion counts for every later look from the moment it is asked, before anything is erased: no earlier opening brings its words back,
//       a look begun before it stores nothing, a lost worker is given it without them; what stands apart from it stays, and can carry a new intention
//       (negative control: the reader as it was gives the deleted words)
//   N1  NEGATIVE CONTROLS: without the mark a stale opening is stored; without the hold it is asked at night
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import process from 'node:process';
import pg from 'pg';
import { createScenarioReport } from './verifier-scenarios.mjs';
import { runVerifier } from './public-runtime-verifier-support.mjs';
import { a, call, capture, continuity, control, count, erase, exchange, fact, newSession, one, q, replica, rows, section, server, turn, withdraw } from './unified-verifier-support.mjs';
import { claim, only, said } from './reflection-verifier-support.mjs';
import { asOwner, choose, forget, get, reading, reflect, settings, state, want, whole, world, zone, ZONE } from './initiative-verifier-support.mjs';

/** Everything they said is learned, and was said a while ago. */
async function rested(u, hours = 30) {
  await replica(() => q("UPDATE public.conversation_turns SET created_at = created_at - make_interval(hours => $2) WHERE user_id = $1 AND created_at > clock_timestamp() - make_interval(hours => $2)", [u, hours]));
  await q('INSERT INTO cognition_private.learned_turns (turn_id, user_id, session_id) SELECT id, user_id, session_id FROM public.conversation_turns WHERE user_id = $1 AND role = \'USER\' ON CONFLICT DO NOTHING', [u]);
  await q("UPDATE cognition_private.initiatives SET next_at = 'infinity' WHERE user_id <> $1 AND state IN ('WAITING', 'CLAIMED')", [u]);
}
/** An intention whose moment is now. */
async function due(x, rests = {}, more = {}) {
  const id = randomUUID();
  const r = { memory: [x.m1.id], reading: [], unit: [], from: -1, until: 48, formed: -24, ...rests, ...more };
  await q(`INSERT INTO cognition_private.initiatives (id, user_id, about, memory_ids, reading_ids, unit_ids, from_local, until_local, from_at, until_at, next_at, formed_at)
    SELECT $1, $2, 'عايزة أسأله عن المطعم', $3::uuid[], $4::uuid[], $5::uuid[], f AT TIME ZONE $6, u AT TIME ZONE $6, f, u, f, clock_timestamp() + make_interval(hours => $9)
      FROM (SELECT clock_timestamp() + make_interval(hours => $7) AS f, clock_timestamp() + make_interval(hours => $8) AS u) z`, [id, x.u, r.memory, r.reading, r.unit, ZONE, r.from, r.until, r.formed]);
  return id;
}
const ready = async (choice = 'ALLOW') => { const x = await world({ choice }); await settings(x.u, choice); await q('UPDATE public.activity_preferences SET quiet_hours_enabled = false WHERE user_id = $1', [x.u]); await rested(x.u); return x; };
const look = async () => (await server('SELECT public.server_claim_initiative_v1(60000) AS r'))[0].r;
const see = async (c, terms = []) => (await server('SELECT public.server_initiative_material_v1($1, $2, $3::text[], 3000) AS r', [c.initiativeId, c.attempt, terms]))[0].r;
const answer = async (c, verdict) => (await server('SELECT public.server_complete_initiative_v1($1, $2, $3::jsonb) AS r', [c.initiativeId, c.attempt, JSON.stringify(verdict)]))[0].r;
const release = async (c, why, asked) => (await server('SELECT public.server_release_initiative_v1($1, $2, $3, $4) AS r', [c.initiativeId, c.attempt, why, asked]))[0].r;
const SPEAK = { act: 'SPEAK', text: 'عامل إيه في موضوع المطعم؟' };
const openings = (u) => rows("SELECT * FROM public.conversation_turns WHERE user_id = $1 AND idempotency_key LIKE 'initiative:%'", [u]);
const notices = (u) => rows('SELECT * FROM public.activity_items WHERE user_id = $1', [u]);
const speak = async (x, rests) => { const id = await due(x, rests); const c = await look(); assert.equal(c?.initiativeId, id); const r = await answer(c, SPEAK); assert.equal(r.outcome, 'SPOKEN', JSON.stringify(r)); return { id, ...r }; };
const wake = (id) => q("UPDATE cognition_private.initiatives SET next_at = clock_timestamp() WHERE id = $1", [id]);
/** The hour of the person's own clock, as quiet hours. */
const quietNow = async (u, from = -60, until = 90) => q(`UPDATE public.activity_preferences SET quiet_hours_enabled = true, quiet_hours_start = (m + $3 + 1440) % 1440, quiet_hours_end = (m + $4 + 1440) % 1440
  FROM (SELECT (extract(hour FROM t) * 60 + extract(minute FROM t))::integer AS m FROM (SELECT clock_timestamp() AT TIME ZONE $2 AS t) z) y WHERE user_id = $1`, [u, ZONE, from, until]);

async function scenarios(report) {
  await section(report, 'C0 catalogue', async () => {
    assert.deepEqual((await rows(`SELECT p.proname AS f FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace WHERE n.nspname = 'public' AND p.proname ~ 'initiative|opening' AND p.proname !~ 'hbs' AND has_function_privilege('authenticated', p.oid, 'EXECUTE') ORDER BY 1`)).map((r) => r.f),
      ['opening_after_message_v1', 'own_opening_session_v1']);
    assert.equal(await count("SELECT count(*) FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace WHERE n.nspname = 'cognition_private' AND p.proname ~ 'initiative|opening' AND has_function_privilege('service_role', p.oid, 'EXECUTE')"), 0);
    assert.equal(await count("SELECT count(*) FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace WHERE p.proname ~ 'initiative|opening' AND n.nspname IN ('public', 'cognition_private', 'activity_private') AND has_function_privilege('anon', p.oid, 'EXECUTE')"), 0);
  });
  await section(report, 'H1 what holds it', async () => {
    const holds = {
      TALKING: async (x) => { await exchange(x.u, x.s, 'لسه بقولك حاجة'); },
      QUIET_HOURS: (x) => quietNow(x.u),
      PAUSED: (x) => asOwner(x.u, "SELECT * FROM public.set_own_activity_snooze_v1(clock_timestamp() + interval '3 hours')"),
      FORGETTING: async (x) => { await replica(() => q("INSERT INTO cognition_private.forget_scopes (id, user_id, session_id, request_turn_id, confirm_turn_id, confirmed_at, state, origin_turn_ids, attempts, retry_at, created_at) VALUES (gen_random_uuid(), $1, $2, $3, $3, now(), 'CONFIRMED', '{}', 0, now(), now())", [x.u, x.s, x.t1])); },
      NOT_USABLE: (x) => replica(() => q("DELETE FROM cognition_private.activation_modes WHERE user_id = $1 AND responsibility = 'READING_FORMATION'", [x.u])),
      OPENED_24H: async (x) => { await speak(x, { memory: [x.m2.id] }); await q("UPDATE cognition_private.initiatives SET ended_at = ended_at - interval '1 hour' WHERE user_id = $1", [x.u]); },
      UNANSWERED_48H: async (x) => { await speak(x); await q("UPDATE cognition_private.initiatives SET ended_at = ended_at - interval '30 hours' WHERE user_id = $1", [x.u]); },
      OPENED_7D: async (x) => { for (const days of [6, 4, 2]) { await speak(x, { memory: [x.m2.id] }); await q("UPDATE cognition_private.initiatives SET ended_at = clock_timestamp() - make_interval(days => $2) WHERE user_id = $1 AND ended_at > clock_timestamp() - interval '1 day'", [x.u, days]); } },
    };
    for (const [code, make] of Object.entries(holds)) {
      const x = await ready();
      await make(x);
      const id = await due(x);
      assert.equal(await look(), null, code);
      const i = await get(id);
      assert.deepEqual([i.state, i.held_by, i.held, i.looks.length], ['WAITING', code, { [code]: 1 }, 0], code);
      assert.ok(i.next_at > new Date(), code);
      if (code === 'QUIET_HOURS') assert.equal(await count("SELECT round(extract(epoch FROM next_at - clock_timestamp()) / 60) FROM cognition_private.initiatives WHERE id = $1", [id]).then((n) => Math.abs(n - 90) <= 1), true, 'until their own hour');
      await wake(id); assert.equal(await look(), null); assert.deepEqual((await get(id)).held, { [code]: 1 }, 'one hold is counted once');
    }
    const x = await ready();
    assert.equal(await count('SELECT count(*) FROM voice_private.calls WHERE user_id = $1', [x.u]), 0);
    await call(x.u, x.s); const id = await due(x);
    assert.equal(await look(), null); assert.equal((await get(id)).held_by, 'TALKING', 'a call');
    await replica(() => q("UPDATE voice_private.calls SET created_at = created_at - interval '1 hour', connect_deadline = clock_timestamp() - interval '1 second' WHERE user_id = $1", [x.u]));
    await quietNow(x.u); await wake(id); assert.equal(await look(), null);
    assert.deepEqual((await get(id)).held, { TALKING: 1, QUIET_HOURS: 1 });
    await settings(x.u, 'ALLOW', false); await q('UPDATE public.activity_preferences SET quiet_hours_enabled = false WHERE user_id = $1', [x.u]);
    assert.equal((await look())?.initiativeId, id, 'freed as soon as they free it');
  });
  await section(report, 'H2 the looks', async () => {
    const x = await ready();
    const ids = []; for (let n = 0; n < 5; n += 1) ids.push(await due(x, { from: -5 + n / 10 }, { from: -5 }));
    const c = await look(); assert.equal(await release(c, 'NOT_ASKED', false), true); assert.equal((await get(c.initiativeId)).looks.length, 0, 'never sent, never counted');
    for (let n = 0; n < 4; n += 1) { const k = await look(); assert.ok(k, `look ${n}`); assert.equal((await answer(k, { act: 'LET_GO' })).outcome, 'LET_GO'); }
    await q("UPDATE cognition_private.initiatives SET next_at = clock_timestamp() WHERE user_id = $1 AND state = 'WAITING'", [x.u]);
    assert.equal(await look(), null);
    const left = await one("SELECT * FROM cognition_private.initiatives WHERE user_id = $1 AND state = 'WAITING'", [x.u]);
    assert.equal(left.held_by, 'LOOKS'); assert.ok(left.next_at > new Date(Date.now() + 23 * 3600e3), 'it stays due and is looked at when the day is over');
    await q("UPDATE cognition_private.initiatives SET looks = ARRAY(SELECT l - interval '25 hours' FROM unnest(looks) l) WHERE user_id = $1", [x.u]); await wake(left.id);
    assert.equal((await look()).initiativeId, left.id);
  });
  await section(report, 'M1 what she is given', async () => {
    const x = await ready('REDUCE');
    const r = await reading(x.u, [x.m1]);
    const u1 = (await said(x.u, x.s, 'المدير الجديد هيغير المنيو', 900)); await rested(x.u);
    const unit = (await one('SELECT id FROM public.conversation_units WHERE source_turn_id = $1', [u1])).id;
    const id = await due(x, { reading: [r], unit: [unit] });
    const t = await exchange(x.u, x.s, 'المطعم قفل خلاص'); const [fixed, later] = [{ old: x.m1.id, ...fact() }, fact()];
    await capture(x.u, x.s, t, [later], [fixed]); await rested(x.u, 2);
    await q("UPDATE cognition_private.initiatives SET formed_at = clock_timestamp() - interval '10 hours' WHERE id = $1", [id]);
    const c = await look(); assert.equal(c.initiativeId, id);
    const m = await see(c);
    assert.equal(m.less, true); assert.equal(m.intention.about, 'عايزة أسأله عن المطعم');
    const by = Object.fromEntries(m.items.map((i) => [i.id, i]));
    assert.deepEqual([by[x.m1.id].rests, by[x.m1.id].replaced, by[fixed.id].rests, by[fixed.id].since], [true, true, true, true], 'the old one, and what stands in its place');
    assert.deepEqual([by[later.id].rests, by[later.id].since], [false, true], 'what became known since');
    assert.deepEqual(m.words.map((w) => w.text), ['المدير الجديد هيغير المنيو']); assert.deepEqual(m.readings.map((k) => k.id), [r]);
    assert.equal(m.conversation.at(-2).text, 'المطعم قفل خلاص'); assert.equal(m.lastOpening, null);
    assert.equal(await see({ ...c, attempt: c.attempt + 1 }), null, 'only the one who holds it');
  });
  await section(report, 'S1 SPEAK', async () => {
    const x = await ready();
    const other = await newSession(x.u); await exchange(x.u, other, 'محادثة أحدث'); await rested(x.u, 26);
    const done = await speak(x);
    const [t] = await openings(x.u);
    assert.deepEqual([t.id, t.session_id, t.role, t.status, t.source_turn_id, t.content], [done.turnId, other, 'ASSISTANT', 'COMPLETED', null, SPEAK.text], 'where they last wrote');
    assert.equal(await count('SELECT count(*) FROM public.conversation_units WHERE source_turn_id = $1', [t.id]), 0);
    const [n, ...more] = await notices(x.u); assert.equal(more.length, 0);
    assert.deepEqual([n.kind, n.disclosure_max, n.body_ar, n.body_en, n.secondary_ar, n.context_label_ar, n.entry_destination], ['PROACTIVE', 'L1', 'بدأ أنديل حديثًا معك.', 'ANDEEL started a conversation with you.', null, null, 'PERSONAL_CONVERSATION']);
    const i = await get(done.id); assert.deepEqual([i.state, i.about, i.turn_id, i.activity], ['SPOKEN', null, t.id, 'PUBLISHED']); assert.equal(+n.expires_at, +i.until_at);
    assert.equal(JSON.stringify(n).includes('المطعم'), false);
    const y = await ready(); await q("UPDATE public.conversation_sessions SET status = 'CLOSED', closed_at = now() WHERE user_id = $1", [y.u]);
    const fresh = await speak(y); assert.notEqual(fresh.sessionId, y.s, 'none is left: a new one');
  });
  await section(report, 'S2 WAIT, LET_GO, no usable answer', async () => {
    const x = await ready(); const id = await due(x);
    let c = await look();
    for (const bad of [{ act: 'SPEAK', text: ' ' }, { act: 'SPEAK', text: 'كلام [[INTENT]]' }, { act: 'NAG' }, { act: 'WAIT', from: 'بكرة', until: 'بعده' }, { act: 'WAIT', from: '2020-01-01', until: '2020-01-02' }]) await assert.rejects(() => answer(c, bad), /COGNITION_REQUEST_INVALID/, JSON.stringify(bad));
    assert.equal(await release(c, 'NO_ANSWER', true), true);
    let i = await get(id); assert.deepEqual([i.state, i.failures, i.held_by, i.looks.length], ['WAITING', 1, 'NO_ANSWER', 1]);
    await wake(id); c = await look();
    const day = (await one("SELECT to_char(clock_timestamp() AT TIME ZONE $1 + interval '3 days', 'YYYY-MM-DD') AS d", [ZONE])).d;
    assert.equal((await answer(c, { act: 'WAIT', from: `${day}T18:00`, until: day })).outcome, 'WAITING');
    assert.equal(await count("SELECT count(*) FROM cognition_private.initiatives WHERE id = $1 AND to_char(from_at AT TIME ZONE $2, 'YYYY-MM-DD HH24:MI') = $3 AND to_char(until_at AT TIME ZONE $2, 'HH24:MI') = '23:59' AND next_at = from_at AND failures = 0", [id, ZONE, `${day} 18:00`]), 1);
    assert.equal(await look(), null, 'not before the moment she named');
    await wake(id); c = await look(); assert.equal((await answer(c, { act: 'LET_GO' })).outcome, 'LET_GO');
    i = await get(id); assert.deepEqual([i.state, i.about, i.memory_ids.length], ['LET_GO', null, 0]);
    assert.equal((await openings(x.u)).length + (await notices(x.u)).length, 0);
  });
  await section(report, 'D1 the world changed while she was asked', async () => {
    const changes = {
      'a new message': [async (x) => { await turn(x.u, x.s, { content: 'بالمناسبة', status: 'RECEIVED' }); }, 'HELD:TALKING'],
      'a call begun': [async (x) => { await call(x.u, x.s); }, 'HELD:TALKING'],
      'knowledge corrected': [async (x) => { await replica(() => q("UPDATE public.memories SET status = 'SUPERSEDED' WHERE id = $1", [x.m1.id])); }, /^CHANGED:.*RESTS_ON/],
      'knowledge ended': [async (x) => { await q("UPDATE public.memory_retrieval_profiles SET ended_at = now(), temporal = 'PAST', ended_execution_id = (SELECT id FROM public.post_response_intelligence_executions WHERE user_id = $2 LIMIT 1) WHERE memory_id = $1", [x.m1.id, x.u]); }, /^CHANGED:.*RESTS_ON/],
      'something else learned': [async (x) => { await replica(() => q("INSERT INTO public.memories (id, user_id, scope, type, content, source, confidence, importance, status, version) SELECT gen_random_uuid(), user_id, scope, type, 'حقيقة تانية', source, confidence, importance, status, 1 FROM public.memories WHERE id = $1", [x.m1.id])); }, 'CHANGED:KNOWLEDGE'],
      'the intention itself changed': [async (x, id) => { await q("UPDATE cognition_private.initiatives SET about = 'سبب تاني' WHERE id = $1", [id]); }, 'CHANGED:INTENTION'],
      'consent withdrawn': [async (x) => { await withdraw(x.u); }, 'GONE'],
      'turned off': [async (x) => { await choose(x.u, 'OFF'); }, 'GONE'],
      'asked for less': [async (x) => { await choose(x.u, 'REDUCE'); }, 'CHANGED:CONTROLS'],
      'quiet hours': [(x) => quietNow(x.u), 'HELD:QUIET_HOURS'],
      paused: [(x) => asOwner(x.u, "SELECT * FROM public.set_own_activity_snooze_v1(clock_timestamp() + interval '3 hours')"), 'HELD:PAUSED'],
      'another zone': [(x) => zone(x.u, 'Asia/Tokyo'), /^(GONE|CHANGED:.*CLOCK)/],
      'its evidence deleted': [async (x) => { await server("SELECT * FROM public.server_suppress_cognitive_subjects_v1($1, gen_random_uuid(), 'MEMORY', $2::uuid[])", [x.u, [x.m1.id]]); }, 'GONE'],
      'its evidence withheld': [async (x) => { await forget(x.u, x.s, x.m1.id, [whole(x.t1, 'المطعم القديم وصاحبه')]); }, 'GONE'],
    };
    for (const [name, [change, expected]] of Object.entries(changes)) {
      const x = await ready(); const id = await due(x); const c = await look(); assert.equal(c?.initiativeId, id, name);
      await change(x, id);
      const r = await answer(c, SPEAK); const said = r.why ? `${r.outcome}:${r.why}` : r.outcome;
      if (typeof expected === 'string') assert.equal(said, expected, name); else assert.match(said, expected, name);
      assert.equal((await openings(x.u)).length + (await notices(x.u)).length, 0, `${name}: nothing is stored or delivered`);
      const i = await get(id);
      if (r.outcome === 'CHANGED') { assert.equal(i.state, 'WAITING', name); assert.equal(await count('SELECT count(*) FROM cognition_private.initiatives WHERE id = $1 AND next_at <= clock_timestamp()', [id]), 1, 'it returns to her with what is so now'); assert.equal((await look())?.initiativeId, id, name); }
    }
  });
  await section(report, 'D2 one source lost', async () => {
    const x = await ready(); const spoken = await speak(x, { memory: [x.m1.id, x.m2.id] }); const waiting = await due(x, { memory: [x.m1.id, x.m2.id] }); const lapsed = await due(x, { memory: [x.m1.id] }, { from: -5, until: -1 }); const other = await due(x, { memory: [x.m2.id] });
    await look(); assert.equal((await get(lapsed)).state, 'LAPSED');
    await forget(x.u, x.s, x.m1.id, [whole(x.t1, 'المطعم القديم وصاحبه')]);
    assert.deepEqual(await state(waiting), ['WITHDRAWN', 'SOURCE_LOST', null]); assert.deepEqual((await state(lapsed)).slice(0, 1), ['WITHDRAWN']);
    assert.deepEqual([(await get(spoken.id)).activity, (await notices(x.u))[0].withdrawn_at !== null], ['WITHDRAWN', true], 'its notice is taken back');
    assert.deepEqual([(await state(other))[0], (await state(other))[2]], ['WAITING', null], 'what rests on none of it stays, without her old words');
  });
  await section(report, 'T1 two workers, lost workers', async () => {
    const b = new pg.Client({ connectionString: process.env.DATABASE_URL }); await b.connect();
    try {
      const x = await ready(); const id = await due(x);
      await q('BEGIN'); const c = (await q('SELECT public.server_claim_initiative_v1(60000) AS r')).rows[0].r; assert.equal(c.initiativeId, id);
      assert.equal((await b.query('SELECT public.server_claim_initiative_v1(60000) AS r')).rows[0].r, null, 'the second meets it later');
      await q('COMMIT'); assert.equal((await b.query('SELECT public.server_claim_initiative_v1(60000) AS r')).rows[0].r, null, 'it is held');
      const second = await due(x, { memory: [x.m2.id] }); assert.equal(await look(), null); assert.equal((await get(second)).held_by, 'ANOTHER', 'one at a time');
      // Lost before the answer: taken again once the lease is over; the late answer of the first counts for nothing.
      await q("UPDATE cognition_private.initiatives SET lease_until = clock_timestamp() - interval '1 second', next_at = clock_timestamp() WHERE id = $1", [id]);
      const again = await look(); assert.deepEqual([again.initiativeId, again.attempt], [id, c.attempt + 1]);
      assert.equal((await answer(c, SPEAK)).outcome, 'GONE'); assert.equal((await openings(x.u)).length, 0);
      // The same answer committed twice, at once, by two connections: one opening, one notice.
      const call2 = (client) => client.query('SELECT public.server_complete_initiative_v1($1, $2, $3::jsonb) AS r', [again.initiativeId, again.attempt, JSON.stringify(SPEAK)]).then((r) => r.rows[0].r.outcome);
      assert.deepEqual((await Promise.all([call2(a), call2(b)])).sort(), ['GONE', 'SPOKEN']);
      assert.equal((await openings(x.u)).length, 1); assert.equal((await notices(x.u)).length, 1); assert.equal(await look(), null);
      // A message of theirs that is being taken while she answers waits for the commit, or is seen by it.
      const y = await ready(); await due(y); const d = await look();
      await b.query('BEGIN'); await b.query("INSERT INTO public.conversation_turns (id, session_id, user_id, role, status, content) VALUES (gen_random_uuid(), $1, $2, 'USER', 'RECEIVED', 'أنا هنا')", [y.s, y.u]);
      const late = answer(d, SPEAK); await new Promise((r) => { setTimeout(r, 300); }); await b.query('COMMIT');
      assert.equal((await late).outcome, 'HELD'); assert.equal((await openings(y.u)).length, 0);
      // The whole commit is one: a notice that cannot be written leaves no opening behind.
      const z = await ready(); await due(z); const e = await look();
      await control(async () => {
        await q("ALTER TABLE public.activity_items ADD CONSTRAINT broken CHECK (kind <> 'PROACTIVE') NOT VALID"); await q('SAVEPOINT s');
        await assert.rejects(() => q('SELECT public.server_complete_initiative_v1($1, $2, $3::jsonb)', [e.initiativeId, e.attempt, JSON.stringify(SPEAK)])); await q('ROLLBACK TO SAVEPOINT s');
        assert.deepEqual([(await openings(z.u)).length, (await get(e.initiativeId)).state], [0, 'CLAIMED']);
      });
      assert.equal((await answer(e, SPEAK)).outcome, 'SPOKEN', 'and it is said when it is tried again');
    } finally { await b.end(); }
  });
  await section(report, 'L1 held to its end', async () => {
    const x = await ready(); const id = await due(x, {}, { until: 1 }); await quietNow(x.u, -60, 300);
    assert.equal(await look(), null); let i = await get(id); assert.equal(+i.next_at, +i.until_at, 'never past its own last moment');
    await q("UPDATE cognition_private.initiatives SET until_at = clock_timestamp() - interval '1 minute', next_at = clock_timestamp() - interval '1 minute' WHERE id = $1", [id]);
    assert.equal(await look(), null); i = await get(id);
    assert.deepEqual([i.state, i.ended_why, i.about !== null], ['LAPSED', 'QUIET_HOURS', true]);
    const seen = (r) => r.m.comeBack.waiting.filter((w) => w.passed).map((w) => w.id);
    assert.deepEqual(seen(await reflect(x, ({ m }) => ({ seen: m.comeBack.waiting.filter((w) => w.passed).map((w) => w.id) }))), [id]);
    assert.deepEqual(await state(id), ['LAPSED', 'SEEN', null]); assert.deepEqual(seen(await reflect(x, {})), []);
  });
  await section(report, 'R1 the readers', async () => {
    const x = await ready();
    const before = await continuity(x.u, x.s, ZONE); assert.equal('opened' in before, false, 'nothing is added where there is none');
    const done = await speak(x); await q('UPDATE public.conversation_turns SET created_at = clock_timestamp() - interval \'20 minutes\' WHERE id = $1', [done.turnId]);
    const reply = await said(x.u, x.s, 'قفلناه الحمد لله', 600); await only(x.u);
    const k = await continuity(x.u, x.s, ZONE);
    assert.equal(k.opened.length, 1); assert.match(k.opened[0].at, /^\d{4}-\d\d-\d\dT\d\d:\d\d$/u); assert.equal('words' in k.opened[0], false, 'its words stand in the conversation'); assert.equal(k.conversations, before.conversations, 'an opening is no conversation');
    assert.deepEqual((await server('SELECT public.server_openings_before_v1($1, $2) AS r', [x.u, reply]))[0].r, [SPEAK.text]);
    assert.deepEqual((await server('SELECT public.server_openings_before_v1($1, $2) AS r', [x.u, x.t2]))[0].r, []);
    const c = await claim(); assert.deepEqual(c.openings.map((o) => [o.beforeTurnId, o.text]), [[reply, SPEAK.text]]);
    assert.equal(c.units.some((u) => u.text === SPEAK.text), false, 'never one of the units');
    const live = await call(x.u, x.s);
    const window = await asOwner(x.u, 'SELECT * FROM public.call_context_exchanges_v1($1, $2, 20)', [x.s, live]);
    assert.equal(window.find((r) => r.user_content === 'هدى بتدرس صيدلة').reply_content, `رد اصطناعي\n\n${SPEAK.text}`); assert.equal(window.filter((r) => r.reply_content.includes(SPEAK.text)).length, 1);
    const item = (await notices(x.u))[0].id;
    assert.equal((await asOwner(x.u, 'SELECT public.own_opening_session_v1($1) AS s', [item]))[0].s, x.s);
    const stranger = await ready(); assert.equal((await asOwner(stranger.u, 'SELECT public.own_opening_session_v1($1) AS s', [item]))[0].s, null);
    assert.equal((await asOwner(stranger.u, 'SELECT public.opening_after_message_v1($1) AS s', [x.t2]))[0].s, null);
    // A conversation that begins with it: its words are told, because no reply stands before them.
    const y = await ready(); await q("UPDATE public.conversation_sessions SET status = 'CLOSED', closed_at = now() WHERE user_id = $1", [y.u]);
    const fresh = await speak(y); await turn(y.u, fresh.sessionId, { content: 'أهلا' });
    assert.equal((await continuity(y.u, fresh.sessionId, ZONE)).opened[0].words, SPEAK.text);
  });
  await section(report, 'R2 forgetting, deletion, episodes', async () => {
    const x = await ready(); const done = await speak(x);
    assert.equal((await rows('SELECT * FROM cognition_private.derive_episodes_v1($1, $2, 1800000)', [x.u, x.s])).at(-1).user_turn_count, 0);
    // The words of the matter in the opening are forgotten there as in any message.
    const asked = await turn(x.u, x.s, { content: 'انسى المطعم', status: 'GENERATING' });
    await replica(() => q("INSERT INTO cognition_private.forget_scopes (id, user_id, session_id, request_turn_id, confirm_turn_id, confirmed_at, state, origin_turn_ids, attempts, retry_at, created_at) VALUES ($1, $2, $3, $4, $4, now(), 'CONFIRMED', '{}', 0, now(), now())", [randomUUID(), x.u, x.s, asked]));
    const scope = (await server('SELECT public.server_claim_forget_scope_v1(NULL, $1, 60000) AS r', [x.u]))[0].r;
    assert.ok(JSON.stringify(scope).includes(done.turnId), 'the opening is read for the words to forget');
    await server('SELECT public.server_name_forgotten_words_v1($1, $2, $3::uuid[], $4::jsonb) AS r', [scope.scopeId, x.u, scope.originTurnIds, JSON.stringify([{ turnId: asked, start: null, end: null }, { turnId: done.turnId, start: 0, end: SPEAK.text.length }])]);
    assert.equal(await count("SELECT count(*) FROM cognition_private.openings_between_v1($1, NULL, NULL) o WHERE o.words LIKE '%المطعم%'", [x.s]), 0);
    assert.deepEqual((await one('SELECT activity FROM cognition_private.initiatives WHERE id = $1', [done.id])).activity !== null, true);
  });
  const removeConversation = async (u, s) => assert.equal((await server("SELECT outcome FROM public.server_delete_my_cognitive_subject_v1($1, $2, 'SESSION', $3)", [u, randomUUID(), s]))[0].outcome, 'DELETED');
  await section(report, 'R3 a deletion counts at once for what comes after', async () => {
    const SECRET = 'لما قلتي بكره نفسي كنتِ تقصدي إيه؟';
    /** Their last conversation, with an opening in it that says their words again; and something else that is due. */
    const quoted = async () => {
      const x = await ready(); const night = await newSession(x.u); await exchange(x.u, night, 'بكره نفسي'); await rested(x.u, 26);
      const first = await due(x, { memory: [x.m2.id] }); const c = await look(); assert.equal(c.initiativeId, first);
      const r = await answer(c, { act: 'SPEAK', text: SECRET }); assert.deepEqual([r.outcome, r.sessionId], ['SPOKEN', night]);
      await replica(() => q("UPDATE cognition_private.initiatives SET ended_at = ended_at - interval '3 days' WHERE id = $1", [first])); await rested(x.u, 72);
      return { ...x, night, first, second: await due(x) };
    };
    const x = await quoted();
    let c = await look(); assert.equal(c.initiativeId, x.second);
    assert.equal((await see(c)).lastOpening.text, SECRET, 'while it is theirs to keep, she knows what she said last');
    await removeConversation(x.u, x.night);
    assert.equal(await count('SELECT count(*) FROM public.conversation_turns WHERE session_id = $1 AND content = $2', [x.night, SECRET]), 1, 'nothing is erased yet');
    // The look that began before it: what is written is not said, and she is asked again with what is so now.
    const stale = await answer(c, SPEAK); assert.equal(stale.outcome, 'CHANGED'); assert.match(stale.why, /FORGETTING/u); assert.equal((await openings(x.u)).length, 1);
    const without = async (m, what) => { assert.equal(m.lastOpening, null, what); assert.equal(/بكره نفسي/u.test(JSON.stringify(m)), false, what); };
    c = await look(); assert.equal(c.initiativeId, x.second); let m = await see(c); await without(m, 'no word of it is given');
    assert.deepEqual(m.items.filter((i) => i.rests).map((i) => i.id), [x.m1.id]); assert.equal(m.conversation.length > 0, true, 'their other conversations stay');
    // A worker lost here: the next one is given the same.
    await q("UPDATE cognition_private.initiatives SET lease_until = clock_timestamp() - interval '1 second', next_at = clock_timestamp() WHERE id = $1", [x.second]);
    c = await look(); assert.equal(c.initiativeId, x.second); m = await see(c); await without(m, 'nor after a lost worker');
    // NEGATIVE CONTROL: the reader as it was.
    await control(async () => {
      const was = (await one("SELECT pg_get_functiondef('public.server_initiative_material_v1(uuid,integer,text[],integer)'::regprocedure) AS d")).d;
      const guard = "AND o.activity IS DISTINCT FROM 'WITHDRAWN' AND NOT cognition_private.subject_barred_v1(v_row.user_id, 'SESSION', t.session_id)"; assert.equal(was.split(guard).length, 2);
      await q(was.replace(guard, () => ''));
      // (0317: the words themselves are withheld too, whoever asks for them; as it was, they were not)
      await q(`CREATE OR REPLACE FUNCTION cognition_private.memory_exchange_withheld_v1(p_user_id uuid, p_turn_id uuid) RETURNS boolean LANGUAGE sql STABLE AS $$ SELECT false $$`);
      const old = (await q('SELECT public.server_initiative_material_v1($1, $2, $3::text[], 3000) AS r', [c.initiativeId, c.attempt, []])).rows[0].r;
      await assert.rejects(() => without(old, 'defective'), assert.AssertionError); assert.equal(old.lastOpening.text, SECRET, 'the defect gives the deleted words');
    });
    assert.equal((await answer(c, SPEAK)).outcome, 'SPOKEN', 'and what stands apart from it is said'); assert.notEqual((await openings(x.u)).find((t) => t.content === SPEAK.text).session_id, x.night);

    // An opening that stands in ANOTHER conversation and rested on what was said in the deleted one.
    const y = await ready(); const night = await newSession(y.u); const u1 = await said(y.u, night, 'بكره نفسي', 900); await exchange(y.u, y.s, 'كلام في محادثة تانية'); await rested(y.u, 26);
    const unit = (await one('SELECT id FROM public.conversation_units WHERE source_turn_id = $1', [u1])).id;
    const first = await due(y, { memory: [], unit: [unit] }); c = await look(); assert.equal(c.initiativeId, first);
    const r = await answer(c, { act: 'SPEAK', text: SECRET }); assert.deepEqual([r.outcome, r.sessionId], ['SPOKEN', y.s]);
    await replica(() => q("UPDATE cognition_private.initiatives SET ended_at = ended_at - interval '3 days' WHERE id = $1", [first])); await rested(y.u, 72);
    const second = await due(y, { memory: [y.m2.id] }); const lost = await due(y, { memory: [y.m2.id], unit: [unit] });
    await removeConversation(y.u, night);
    assert.deepEqual(await state(lost), ['WITHDRAWN', 'SOURCE_LOST', null]); assert.equal((await notices(y.u))[0].withdrawn_at !== null, true, 'its notice is taken back');
    c = await look(); assert.equal(c.initiativeId, second); m = await see(c); await without(m, 'not from the conversation it was said in either');
    assert.equal(m.conversation.some((w) => w.text === 'كلام في محادثة تانية'), true, 'the rest of that conversation stays');
    assert.equal((await answer(c, { act: 'LET_GO' })).outcome, 'LET_GO');
    // Nothing stands between her and a new intention from what is still theirs to use.
    let again; const made = await reflect(y, async () => { again = await want({ memoryIds: [y.m2.id] }); return { form: [again] }; });
    assert.equal(made.m.comeBack !== null, true); assert.deepEqual([(await get(again.id)).state, (await get(again.id)).memory_ids], ['WAITING', [y.m2.id]]);
  });
  await section(report, 'N1 negative controls', async () => {
    const x = await ready(); const id = await due(x); const c = await look();
    await control(async () => {
      await q("CREATE OR REPLACE FUNCTION cognition_private.initiative_mark_v1(p_initiative cognition_private.initiatives) RETURNS jsonb LANGUAGE sql STABLE AS $$ SELECT p_initiative.mark $$");
      await q("UPDATE public.memory_retrieval_profiles SET ended_at = now(), temporal = 'PAST', ended_execution_id = (SELECT id FROM public.post_response_intelligence_executions WHERE user_id = $2 LIMIT 1) WHERE memory_id = $1", [x.m1.id, x.u]);
      assert.equal((await q('SELECT public.server_complete_initiative_v1($1, $2, $3::jsonb) AS r', [id, c.attempt, JSON.stringify(SPEAK)])).rows[0].r.outcome, 'SPOKEN', 'without the mark the stale one is said');
    });
    const y = await ready(); await quietNow(y.u); await due(y);
    await control(async () => {
      await q("CREATE OR REPLACE FUNCTION cognition_private.initiative_hold_v1(p_initiative cognition_private.initiatives, p_looks boolean) RETURNS TABLE (code text, ends_at timestamptz) LANGUAGE sql STABLE AS $$ SELECT NULL::text, NULL::timestamptz WHERE false $$");
      assert.equal((await q('SELECT public.server_claim_initiative_v1(60000) AS r')).rows[0].r?.userId, y.u, 'without the hold it is asked at night');
    });
  });
}

runVerifier('0309', async (setStage) => {
  await a.connect();
  await q("SET lock_timeout = '20s'");
  await q("SET statement_timeout = '120s'");
  const report = createScenarioReport('0309', { query: q, restore: async () => { await q('ROLLBACK').catch(() => undefined); await q('RESET ROLE').catch(() => undefined); } });
  setStage('scenarios'); await scenarios(report);
  setStage('account'); await section(report, 'Z9 the account erasure leaves nothing', async () => { await erase(); assert.equal(await count('SELECT count(*) FROM cognition_private.initiatives'), 0); assert.equal(await count("SELECT count(*) FROM public.conversation_turns WHERE idempotency_key LIKE 'initiative:%'"), 0); });
  report.print();
  report.assertAllPassed();
}, async () => {
  try { await q('ROLLBACK').catch(() => undefined); await q('RESET ROLE').catch(() => undefined); await erase(); } finally { await a.end().catch(() => undefined); }
});
