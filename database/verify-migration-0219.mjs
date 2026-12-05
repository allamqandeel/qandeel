// CROSS-TOPIC-KNOWLEDGE-LINKS-01 (RECOVERY-01 Task 6), CP-2: D-CTKL-14 (the Product Owner, 2026-12-04) - verification of
// migration 0219, the topic knowledge read v2 with its formation keyset cursor, on a real PostgreSQL (the whole chain
// applied). Synthetic data only: no provider is called and no text of any real conversation exists in this file.
//
//   K0  catalogue: v2 (owner, definer posture, empty search_path, authenticated only, its defaults); v1 retired from every
//       role; v2's row = v1's row plus `next_after text`
//   K1  the record's §7 item 9 scenario: a Reading forms between two pages. The offset walk of v1 (by its owner, for
//       contrast) reads one Reading twice and never sees the fresh one; the keyset walk of v2 reads every Reading exactly
//       once and the fresh one at its end
//   K2  the order is formation-stable: revising a seen Reading, unbinding one, binding one again in another conversation
//       move nothing; an older Reading newly bound to the topic during the walk lands after the cursor and is read; the
//       offset form (both v1 and v2) is NOT complete under an unbinding - why the cursor exists
//   K3  the two forms: neither is the first page; offset and keyset pages agree on still knowledge; an offset page also
//       answers its cursor; the facets of every Reading equal v1's; reading_count is the whole; as_of is the read's instant
//   K4  the last page: next_after NULL (also when the count is an exact multiple of the limit, and for an empty topic)
//   K5  ownership and refusals: another person's topic, an unknown topic, a topic without a Home, no caller - FORBIDDEN; a
//       foreign cursor only positions the reader's own walk; anon, service_role and v1 unreachable; limit bounds, a
//       negative offset, offset and cursor together, and every malformed cursor refused
//   K6  accumulation: 400 Readings of one topic walked by the cursor at 64 - complete; page timing printed as 0219 EVIDENCE
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import process from 'node:process';
import { createPersonalReplayRuntime, runVerifier } from './replay-personal-verifier-support.mjs';
import { createScenarioReport } from './verifier-scenarios.mjs';

const evidence = {};
const timed = async (runs, fn) => {
  const samples = [];
  for (let i = 0; i < runs; i += 1) { const t0 = performance.now(); await fn(); samples.push(performance.now() - t0); }
  samples.sort((x, y) => x - y);
  const at = (f) => Number(samples[Math.min(samples.length - 1, Math.floor(f * samples.length))].toFixed(2));
  return { runs, p50: at(0.5), p95: at(0.95), max: Number(samples.at(-1).toFixed(2)) };
};

const rt = createPersonalReplayRuntime(process.env.DATABASE_URL);
const { q, rows, asRole } = rt;
const owner = () => asRole('postgres');

const KNOWLEDGE2 = 'public.get_my_thread_knowledge_v2(uuid,integer,integer,text)';
const KNOWLEDGE1 = 'public.get_my_thread_knowledge_v1(uuid,integer,integer)';
const CURSOR = /^k1\.[1-9][0-9]{0,17}\.[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/u;
const bare = (fn) => fn.replace(/\(.*$/u, '');
const scopeOf = (session) => `CONVERSATION_SESSION:${session}`;
const scalar = async (sql, values = []) => { await owner(); return Object.values((await rows(sql, values))[0])[0]; };

// ------------------------------------------------------------------ fixtures (the 0213 ones)
async function human() {
  const id = randomUUID();
  await rt.provisionHumans([id]);
  return id;
}
/** The production boundary is ONE writer per transaction; the behaviour runs under one ROLLBACK, so it ends the capture context by hand (0213). */
async function nextTransaction() {
  await owner();
  await q("SELECT set_config('qandeel.historical_capture_context', '', true)");
}
async function refused(operation, codes, message) {
  await q('SAVEPOINT refusal');
  try {
    await operation();
  } catch (error) {
    await q('ROLLBACK TO SAVEPOINT refusal');
    await owner();
    assert.ok(codes.includes(error.code), `refused with ${error.code} (${error.message})`);
    if (message) assert.match(`${error.message} ${error.detail ?? ''}`, message);
    return error;
  }
  await q('ROLLBACK TO SAVEPOINT refusal');
  await owner();
  return assert.fail('the operation was not refused');
}
async function reading(user, scope, statement) {
  const id = randomUUID();
  await owner();
  await q(`INSERT INTO public.hypotheses (id, user_id, statement, type, domain, scope, origin, status, version, supporting_evidence_ids, contradicting_evidence_ids, assumptions)
           VALUES ($1, $2, $3, 'BEHAVIORAL', 'WORK', $4, 'SYSTEM_GENERATED', 'ACTIVE', 1, '{}', '{}', ARRAY['Deadlines matter to you.'])`,
  [id, user, statement ?? `verifier-0219 statement (${id.slice(-4)}).`, scope]);
  return id;
}
/** A Thread established at `unit`, with a Home unless told otherwise (the 0213 fixture). */
let placeCount = 0;
async function thread(user, session, unit, wording, { home = true } = {}) {
  const [id, focus, handle] = [randomUUID(), randomUUID(), randomUUID()];
  await rt.asReplica(async () => {
    await q(`INSERT INTO public.conversation_emerging_focuses (id, user_id, session_id, grounding_handle_id, started_cu_id, started_sp,
               started_event_sequence) VALUES ($1, $2, $3, $4, $5, $6, 1)`, [focus, user, session, handle, unit.id, unit.sp]);
    await q(`INSERT INTO public.conversation_threads (id, user_id, grounding_emerging_focus_id, established_session_id, established_cu_id,
               established_sp, established_event_sequence, establishment_path) VALUES ($1, $2, $3, $4, $5, $6, 2, 'TE-01')`,
    [id, user, focus, session, unit.id, unit.sp]);
    await q(`INSERT INTO public.conversation_reference_resolutions (cu_id, reference_index, user_id, session_id, session_position,
               same_sp_event_sequence, anchor_text, anchor_occurrence, span_start, span_end, state, resolved_handle_id)
             VALUES ($1, 0, $2, $3, $4, 1, $5, 1, 0, $6, 'RESOLVED', $7)`, [unit.id, user, session, unit.sp, wording, [...wording].length, handle]);
    if (home) {
      await q(`INSERT INTO public.conversation_thread_homes (thread_id, home_anchor_id, user_id, address_scheme, placement_x, placement_y, placement_attempt,
                 placement_base_x, placement_base_y, world_fingerprint, origin_fingerprint, placement_engine_version, established_session_id,
                 established_cu_id, established_sp, established_event_sequence)
               VALUES ($1, gen_random_uuid(), $2, 'QANDEEL_OSDAP_V1', $6, 9, 0, $6, 9, decode(repeat('ab', 32), 'hex'), decode(repeat('cd', 32), 'hex'),
                       'canonical-home-placement-engine-v1', $3, $4, $5, 2)`, [id, user, session, unit.id, unit.sp, placeCount += 1]);
    }
  });
  await owner();
  return id;
}
/**
 * One production write: a capture transaction of `session` (the person's World Semantic Clock +1), in which `hypothesisId`
 * (formed here when not given) appears in the topic at the Session's open head through the ONE appearance recorder.
 */
async function formAndBind(user, session, threadId, { hypothesisId = null, statement = null } = {}) {
  await nextTransaction();
  await q('SELECT * FROM public.historical_capture_begin_v1($1, $2, false)', [user, session]);
  const id = hypothesisId ?? await reading(user, scopeOf(session), statement);
  const [ctx] = await rows('SELECT * FROM public.historical_capture_context_v1($1)', [user]);
  const [bound] = await rows('SELECT * FROM public.record_thread_reading_appearance_v1($1, $2, $3, $4, $5, $6, $7)',
    [user, session, threadId, id, ctx.session_position, ctx.same_sp_event_sequence, ctx.world_version]);
  await nextTransaction();
  return { id, binding: bound.binding_id, worldVersion: Number(ctx.world_version) };
}
async function unbind(user, session, bindingId) {
  await nextTransaction();
  await rows('SELECT * FROM public.unbind_reading_from_thread_v1($1, $2, $3)', [user, session, bindingId]);
  await nextTransaction();
}
/** Sets Readings' revision time to `minutes` ago (around the triggers): v1's order, for the contrast. */
async function revisedMinutesAgo(ids, minutes) {
  await rt.asReplica(async () => { await q('UPDATE public.hypotheses SET updated_at = clock_timestamp() - make_interval(mins => $2) WHERE id = ANY($1)', [ids, minutes]); });
  await owner();
}
/** The read v2 as the person (authenticated, their own claims). */
const v2 = async (who, threadId, { limit = 32, offset = null, after = null } = {}) => (await rt.call(who, KNOWLEDGE2, [threadId, limit, offset, after]))[0];
/** v1, retired from every role by 0219: its unchanged body, by its owner, under the person's claims. */
async function v1(who, threadId, limit = 32, offset = 0) {
  await asRole('postgres', who);
  const [out] = await rows(`SELECT * FROM ${bare(KNOWLEDGE1)}($1, $2, $3)`, [threadId, limit, offset]);
  await owner();
  return out;
}
/** A whole keyset walk of v2 at `limit`; `between(pageIndex)` runs after each page (changing knowledge mid-walk). */
async function keysetWalk(who, threadId, limit, between = async () => {}) {
  const seen = [];
  const pages = [];
  let after = null;
  for (let i = 0; i < 1000; i += 1) {
    const page = await v2(who, threadId, { limit, after });
    pages.push(page);
    seen.push(...page.readings.map((r) => r.id));
    if (page.next_after === null) break;
    assert.match(page.next_after, CURSOR, 'the cursor has the documented shape');
    assert.equal(page.readings.length, limit, 'a page followed by a cursor is full');
    after = page.next_after;
    await between(i);
  }
  return { seen, pages };
}
const duplicates = (list) => list.length - new Set(list).size;

// ------------------------------------------------------------------ K0 catalogue
async function verifyCatalogue(report) {
  await report.section('K0 v2: owner, definer posture, empty search_path, authenticated only, its defaults; v1 retired from every role; v2 = v1 plus the cursor', async () => {
    await owner();
    for (const [fn, granted] of [[KNOWLEDGE2, ['authenticated']], [KNOWLEDGE1, []]]) {
      const [p] = await rows('SELECT pg_get_userbyid(proowner) AS owner, prosecdef AS definer, proconfig AS config, provolatile AS volatility FROM pg_proc WHERE oid = $1::regprocedure', [fn]);
      assert.deepEqual([p.owner, p.definer, p.config, p.volatility], ['postgres', true, ['search_path=""'], 's'], fn);
      for (const role of ['anon', 'authenticated', 'service_role']) {
        assert.equal(await scalar("SELECT has_function_privilege($1, $2, 'EXECUTE') AS ok", [role, fn]), granted.includes(role), `${role} on ${fn}`);
      }
      assert.equal(await scalar("SELECT has_function_privilege('public', $1, 'EXECUTE') AS ok", [fn]), false, `PUBLIC on ${fn}`);
    }
    const [{ r1, r2, a2 }] = await rows('SELECT pg_get_function_result($1::regprocedure) AS r1, pg_get_function_result($2::regprocedure) AS r2, pg_get_function_arguments($2::regprocedure) AS a2', [KNOWLEDGE1, KNOWLEDGE2]);
    assert.equal(r2, r1.replace(/\)$/u, ', next_after text)'), 'v2 answers v1\'s row plus the cursor');
    assert.equal(a2, 'p_thread_id uuid, p_limit integer DEFAULT 32, p_offset integer DEFAULT NULL::integer, p_after text DEFAULT NULL::text');
  });
}

// ------------------------------------------------------------------ K1..K6 behaviour
async function verifyBehaviour(report) {
  await owner();
  await q('BEGIN');
  try {
    await report.isolated('K1 §7 item 9: a Reading forms between two pages - v1\'s offset walk reads one twice and never the fresh one; v2\'s keyset walk reads every Reading once, the fresh one at its end', async () => {
      const A = await human();
      const conv = await rt.provisionConversation(A, { turns: 2, unitsPerTurn: 1 });
      await owner();
      const X = await thread(A, conv.session, conv.units[0], 'الشغل');
      const before = [];
      for (let i = 0; i < 5; i += 1) before.push((await formAndBind(A, conv.session, X)).id);
      // v1's order is "most recently revised first": the five, each revised a different time ago.
      for (const [i, id] of before.entries()) await revisedMinutesAgo([id], 10 + i);
      await nextTransaction();
      // Both walks read their first page of two; then a Reading forms in the topic; then both walks go on.
      const offsetSeen = (await v1(A, X, 2, 0)).readings.map((r) => r.id);
      const first = await v2(A, X, { limit: 2 });
      const keysetSeen = first.readings.map((r) => r.id);
      const fresh = (await formAndBind(A, conv.session, X, { statement: 'Formed between two pages.' })).id;
      for (let offset = 2; ; offset += 2) {
        const page = await v1(A, X, 2, offset);
        if (page.readings.length === 0) break;
        offsetSeen.push(...page.readings.map((r) => r.id));
      }
      let after = first.next_after;
      while (after !== null) {
        const page = await v2(A, X, { limit: 2, after });
        keysetSeen.push(...page.readings.map((r) => r.id));
        after = page.next_after;
      }
      // The demonstrated gap, reproduced: one duplicate, the fresh Reading never seen.
      assert.equal(duplicates(offsetSeen), 1, 'offset: one Reading read twice');
      assert.equal(offsetSeen.includes(fresh), false, 'offset: the fresh Reading never seen');
      assert.deepEqual(new Set(offsetSeen), new Set(before), 'offset: only what existed at page one');
      // The correction: complete, in formation order, the fresh Reading last.
      assert.equal(duplicates(keysetSeen), 0, 'keyset: no duplicate');
      assert.deepEqual(keysetSeen, [...before, fresh], 'keyset: every Reading once, in formation order, the fresh one at the end');
      evidence.paragraph7item9 = { offsetReads: offsetSeen.length, offsetDuplicates: duplicates(offsetSeen), offsetSawFresh: false, keysetReads: keysetSeen.length, keysetDuplicates: 0, keysetSawFresh: true };
    });

    await report.isolated('K2 formation-stable: revising, unbinding and re-binding seen Readings move nothing; an older Reading newly bound mid-walk is read at the end; the offset form misses one under an unbinding', async () => {
      const A = await human();
      const s1 = await rt.provisionConversation(A, { turns: 2, unitsPerTurn: 1 });
      await owner();
      const X = await thread(A, s1.session, s1.units[0], 'النوم');
      const Y = await thread(A, s1.session, s1.units[1], 'السفر');
      const formed = [];
      for (let i = 0; i < 6; i += 1) formed.push(await formAndBind(A, s1.session, X));
      // An older Reading of another topic only: formed before the walk, bound to X during it.
      const elsewhere = await formAndBind(A, s1.session, Y, { statement: 'Formed in another topic before the walk.' });
      const s2 = await rt.provisionConversation(A, { turns: 1, unitsPerTurn: 1 });
      await owner();
      const order = formed.map((f) => f.id);
      const { seen } = await keysetWalk(A, X, 2, async (i) => {
        if (i !== 0) return;
        // After page one (formed[0], formed[1]) has been read:
        await rt.asReplica(async () => { await q("UPDATE public.hypotheses SET updated_at = clock_timestamp() WHERE id = $1", [formed[0].id]); });
        await unbind(A, s1.session, formed[1].binding); // a seen Reading leaves the topic
        await formAndBind(A, s2.session, X, { hypothesisId: formed[2].id }); // an unseen one appears again, in another conversation
        await formAndBind(A, s2.session, X, { hypothesisId: elsewhere.id }); // an older Reading enters the topic
      });
      assert.equal(duplicates(seen), 0);
      assert.deepEqual(seen, [...order, elsewhere.id], 'every Reading once; the one that entered during the walk at its end; nothing shifted');
      const now = await v2(A, X);
      assert.deepEqual(now.readings.map((r) => r.id), [order[0], ...order.slice(2), elsewhere.id], 'the unbound Reading no longer answers; the order is unchanged');
      assert.equal(now.reading_count, 6);
      assert.deepEqual(now.readings.find((r) => r.id === order[2]).appearances.map((a) => a.sessionId).sort(), [s1.session, s2.session].sort(), 'a second appearance, the same place');
      // Why the cursor exists: the offset form is incomplete under an unbinding - a SEEN Reading leaves, the order shifts
      // back by one, and the next offset page skips the Reading that moved onto page one.
      const one = await v2(A, X, { limit: 2, offset: 0 });
      assert.deepEqual(one.readings.map((r) => r.id), [order[0], order[2]]);
      assert.equal(one.next_after, `k1.${formed[2].worldVersion}.${order[2]}`, 'the cursor is the formation key of the page\'s last Reading (its FIRST binding\'s revision)');
      await unbind(A, s1.session, formed[0].binding);
      assert.deepEqual((await v2(A, X, { limit: 2, offset: 2 })).readings.map((r) => r.id), [order[4], order[5]], `offset: ${order[3]} is skipped once ${order[0]} left the topic`);
      assert.deepEqual((await v2(A, X, { limit: 2, after: one.next_after })).readings.map((r) => r.id), [order[3], order[4]], 'keyset: nothing skipped');
    });

    await report.isolated('K3 the two forms: neither is the first page; offset and keyset agree on still knowledge; an offset page answers its cursor; the facets equal v1\'s; reading_count and as_of', async () => {
      const A = await human();
      const conv = await rt.provisionConversation(A, { turns: 2, unitsPerTurn: 1 });
      await owner();
      const X = await thread(A, conv.session, conv.units[0], 'الشغل');
      const ids = [];
      for (let i = 0; i < 7; i += 1) ids.push((await formAndBind(A, conv.session, X)).id);
      const plain = await v2(A, X);
      assert.deepEqual(Object.keys(plain).sort(), [...Object.keys(await v1(A, X)), 'next_after'].sort(), 'v1\'s row plus the cursor');
      assert.deepEqual([plain.reading_count, plain.readings.length, plain.next_after], [7, 7, null]);
      assert.ok(plain.as_of instanceof Date, 'as_of: the read\'s instant');
      assert.deepEqual(plain.readings.map((r) => r.id), ids, 'formation order: oldest first');
      assert.deepEqual(await v2(A, X, { offset: 0 }), plain, 'neither form, and offset 0, are the same first page');
      // The facets of every Reading are v1's, Reading for Reading (only the order and the cursor differ).
      const fromV1 = Object.fromEntries((await v1(A, X)).readings.map((r) => [r.id, r]));
      for (const r of plain.readings) assert.deepEqual(r, fromV1[r.id], `the facets of ${r.id}`);
      assert.deepEqual([plain.thread, plain.sessions, plain.relations], await v1(A, X).then((k) => [k.thread, k.sessions, k.relations]));
      // Pages: the offset page and the keyset page agree; an offset page also answers its cursor.
      const o1 = await v2(A, X, { limit: 3, offset: 0 });
      const o2 = await v2(A, X, { limit: 3, offset: 3 });
      const k2 = await v2(A, X, { limit: 3, after: o1.next_after });
      assert.deepEqual(o1.readings.map((r) => r.id), ids.slice(0, 3));
      assert.deepEqual(k2.readings, o2.readings);
      assert.equal(k2.next_after, o2.next_after);
      assert.match(o1.next_after, new RegExp(`^k1\\.\\d+\\.${ids[2]}$`, 'u'), 'the key of the page\'s last Reading');
      assert.deepEqual([o1.reading_count, k2.reading_count], [7, 7], 'the total is the whole, whatever the page');
      assert.deepEqual((await v2(A, X, { limit: 3, offset: 9 })).readings, []);
    });

    await report.isolated('K4 the last page: next_after NULL - also at an exact multiple of the limit and for an empty topic', async () => {
      const A = await human();
      const conv = await rt.provisionConversation(A, { turns: 2, unitsPerTurn: 1 });
      await owner();
      const X = await thread(A, conv.session, conv.units[0], 'الشغل');
      const empty = await thread(A, conv.session, conv.units[1], 'فارغ');
      const e = await v2(A, empty);
      assert.deepEqual([e.reading_count, e.readings, e.next_after], [0, [], null], 'an empty topic: one empty page, no cursor');
      for (let i = 0; i < 4; i += 1) await formAndBind(A, conv.session, X);
      const exact = await keysetWalk(A, X, 2);
      assert.deepEqual(exact.pages.map((p) => [p.readings.length, p.next_after === null]), [[2, false], [2, true]], 'four at two: the second page is the last, no empty third');
      const odd = await keysetWalk(A, X, 3);
      assert.deepEqual(odd.pages.map((p) => [p.readings.length, p.next_after === null]), [[3, false], [1, true]]);
      assert.equal((await v2(A, X, { limit: 4 })).next_after, null);
      assert.equal((await v2(A, X, { limit: 2, offset: 2 })).next_after, null, 'the offset form\'s last page too');
    });

    await report.isolated('K5 ownership and refusals: another person\'s, unknown and Home-less topics and no caller are FORBIDDEN; a foreign cursor only positions; anon, service_role and v1 unreachable; bounds and malformed cursors refused', async () => {
      const A = await human();
      const B = await human();
      const convA = await rt.provisionConversation(A, { turns: 2, unitsPerTurn: 1 });
      await owner();
      const X = await thread(A, convA.session, convA.units[0], 'الشغل');
      for (let i = 0; i < 3; i += 1) await formAndBind(A, convA.session, X);
      const cursorA = (await v2(A, X, { limit: 1 })).next_after;
      const unplaced = await thread(A, convA.session, convA.units[1], 'السفر', { home: false });
      await refused(() => v2(B, X), ['42501'], /FORBIDDEN/u);
      await refused(() => v2(B, X, { after: cursorA }), ['42501'], /FORBIDDEN/u);
      await refused(() => v2(A, randomUUID()), ['42501'], /FORBIDDEN/u);
      await refused(() => v2(A, unplaced), ['42501'], /FORBIDDEN/u);
      await refused(() => v2(null, X), ['42501'], /FORBIDDEN/u);
      // Another person reads nothing of A: their own topic, walked from A's cursor, answers their own Readings only.
      const convB = await rt.provisionConversation(B, { turns: 1, unitsPerTurn: 1 });
      await owner();
      const Z = await thread(B, convB.session, convB.units[0], 'الشغل');
      const theirs = [];
      for (let i = 0; i < 2; i += 1) theirs.push((await formAndBind(B, convB.session, Z)).id);
      const fromForeign = await v2(B, Z, { after: cursorA });
      assert.ok(fromForeign.readings.every((r) => theirs.includes(r.id)), 'a foreign cursor positions the reader\'s own walk, nothing more');
      assert.equal(fromForeign.reading_count, 2);
      // The roles.
      await refused(async () => { await asRole('anon'); await rows(`SELECT * FROM ${bare(KNOWLEDGE2)}($1, 32, NULL, NULL)`, [X]); }, ['42501'], /permission denied/u);
      await refused(async () => { await asRole('service_role'); await rows(`SELECT * FROM ${bare(KNOWLEDGE2)}($1, 32, NULL, NULL)`, [X]); }, ['42501'], /permission denied/u);
      await refused(async () => { await asRole('authenticated', A); await rows(`SELECT * FROM ${bare(KNOWLEDGE1)}($1, 32, 0)`, [X]); }, ['42501'], /permission denied/u);
      // The request: limit 1..64, offset >= 0, offset and cursor never together, the cursor exactly its shape.
      const id = randomUUID();
      const bad = [
        { limit: 0 }, { limit: 65 }, { limit: null }, { offset: -1 }, { offset: 0, after: cursorA },
        { after: '' }, { after: 'k1.' }, { after: `k2.1.${id}` }, { after: `k1.0.${id}` }, { after: `k1.01.${id}` }, { after: `k1.-1.${id}` },
        { after: `k1.1234567890123456789.${id}` }, { after: `k1.1.${id.toUpperCase()}` }, { after: `k1.1.${id}x` }, { after: `k1.1.${id}\n` },
        { after: `K1.1.${id}` }, { after: `k1.1.${id.replaceAll('-', '')}` }, { after: `k1.1:${id}` }, { after: `k1.1.${id}.2` }, { after: 'not a cursor' },
      ];
      for (const args of bad) await refused(() => v2(A, X, args), ['22023'], /THREAD_KNOWLEDGE_REQUEST_INVALID/u);
      await refused(() => rt.call(A, KNOWLEDGE2, [null, 32, null, null]), ['22023'], /THREAD_KNOWLEDGE_REQUEST_INVALID/u);
      // The bounds themselves are accepted, and the largest key the shape admits is a valid position (after everything).
      assert.equal((await v2(A, X, { limit: 64 })).readings.length, 3);
      assert.equal((await v2(A, X, { limit: 1 })).readings.length, 1);
      assert.deepEqual((await v2(A, X, { after: `k1.999999999999999999.${'f'.repeat(8)}-ffff-ffff-ffff-${'f'.repeat(12)}` })).readings, []);
      evidence.refusedCursors = bad.length;
    });

    await report.isolated('K6 accumulation: 400 Readings of one topic walked by the cursor at 64 - complete, in formation order; page timing', async () => {
      const P = await human();
      const conv = await rt.provisionConversation(P, { turns: 1, unitsPerTurn: 1 });
      await owner();
      const X = await thread(P, conv.session, conv.units[0], 'الشغل');
      await q(`INSERT INTO public.hypotheses (id, user_id, statement, type, domain, scope, origin, status, version, supporting_evidence_ids, contradicting_evidence_ids, assumptions)
               SELECT gen_random_uuid(), $1, 'verifier-0219 accumulation ' || g, 'BEHAVIORAL', 'WORK', 'verifier-0219 accumulation', 'SYSTEM_GENERATED', 'ACTIVE', 1, '{}', '{}', ARRAY['x']
                 FROM generate_series(1, 400) g`, [P]);
      const all = (await rows("SELECT id FROM public.hypotheses WHERE user_id = $1 AND scope = 'verifier-0219 accumulation' ORDER BY id", [P])).map((r) => r.id);
      // Bindings around the triggers (0215's fixture), ten Readings per revision: ties broken by the Reading id.
      await rt.asReplica(async () => {
        await q(`INSERT INTO public.thread_reading_bindings (binding_id, user_id, session_id, thread_id, hypothesis_id, bound_sp, bound_event_sequence, world_version)
                 SELECT gen_random_uuid(), $1, $2, $3, x.id, $4, 1, 1000 + (x.n / 10) FROM unnest($5::uuid[]) WITH ORDINALITY AS x(id, n)`, [P, conv.session, X, conv.units[0].sp, all]);
      });
      await owner();
      for (const t of ['hypotheses', 'thread_reading_bindings']) await q(`ANALYZE public.${t}`);
      const expected = all.map((id, i) => ({ id, key: 1000 + Math.floor((i + 1) / 10) }))
        .sort((x, y) => (x.key - y.key) || (x.id < y.id ? -1 : x.id > y.id ? 1 : 0)).map((x) => x.id);
      const { seen, pages } = await keysetWalk(P, X, 64);
      assert.equal(pages.length, 7, '400 at 64: six full pages and one of 16');
      assert.equal(duplicates(seen), 0);
      assert.deepEqual(seen, expected, 'complete, in formation order (revision, then id)');
      const middle = pages[2].next_after;
      evidence.accumulation = {
        readings: 400, pages: pages.length,
        firstPage64: await timed(10, () => v2(P, X, { limit: 64 })),
        keysetPage64: await timed(10, () => v2(P, X, { limit: 64, after: middle })),
        offsetPage64: await timed(10, () => v2(P, X, { limit: 64, offset: 192 })),
        v1OffsetPage64: await timed(10, () => v1(P, X, 64, 192)),
      };
    });
  } finally {
    await q('ROLLBACK');
    await owner();
  }
}

runVerifier('0219', async (setStage) => {
  await rt.client.connect();
  await q("SET lock_timeout = '10s'");
  await q("SET statement_timeout = '300s'");
  const report = createScenarioReport('0219', { query: q, restore: () => owner() });
  setStage('catalogue');
  await verifyCatalogue(report);
  setStage('behaviour');
  await verifyBehaviour(report);
  report.print();
  console.log(`0219 EVIDENCE ${JSON.stringify(evidence)}`);
  report.assertAllPassed();
}, () => rt.client.end().catch(() => undefined));
