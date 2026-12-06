// MAP-RECOVERY-01 FIX-2 - verification of migration 0211 on a real PostgreSQL (the whole chain applied).
//
//   R0  catalogue: the rule reaches no role; the two reads reach `authenticated` only; 0210's reader and ledger stay
//       server-only; projection v2 keeps v1's exact shape (0198); 0210 is untouched (its reader is the one rule's source)
//   R1  the CURRENT Personal World's relations: related later, corrected, withdrawn; only the caller's own topics with a
//       Home; nothing of another person; no caller refused
//   R2  as known at a past position of a COVERED conversation: nothing before it was understood, each position its own
//       understanding (also from another session, by 0210's commit-instant law); an endpoint the projection does not
//       disclose at that position is never named; the projection's own refusals (a stranger, a position out of range)
//   R3  the Replay moment read v3: v2's answer byte for byte, and the relations among the moment's own Threads as known
//       at its TC; a rename or a relation after the conversation never changes an old Replay; a stranger reads nothing
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import process from 'node:process';
import { createPersonalReplayRuntime, runVerifier } from './replay-personal-verifier-support.mjs';
import { createScenarioReport } from './verifier-scenarios.mjs';

const rt = createPersonalReplayRuntime(process.env.DATABASE_URL);
const { q, rows, asRole } = rt;
const owner = () => asRole('postgres');

const RULE = 'public.thread_relations_known_v1(uuid,uuid[],uuid,integer)';
const READ = 'public.get_my_thread_relations_v1(uuid,integer)';
const MOMENT3 = 'public.read_my_replay_moment_analysis_v3(uuid,uuid,integer)';
const MOMENT3_PRIVATE = 'replay_private.read_my_replay_moment_analysis_v3(uuid,uuid,integer)';
const MOMENT2 = 'public.read_my_replay_moment_analysis_v2(uuid,uuid,integer)';
const SERVER_READ = 'public.server_read_thread_relations_v1(uuid,uuid[],uuid,integer)';
const UNDERSTAND = 'public.server_record_thread_semantic_knowledge_v1(uuid,uuid,text,jsonb,text,uuid,integer)';
const LEDGER = 'public.conversation_thread_semantic_relations';
const FOCUS = 'focus-resolution-anchored-v4';

async function human() {
  const id = randomUUID();
  await rt.provisionHumans([id]);
  return id;
}
async function newSession(user) {
  const id = randomUUID();
  await owner();
  await q("INSERT INTO public.conversation_sessions (id, user_id, status, channel) VALUES ($1, $2, 'ACTIVE', 'TEXT')", [id, user]);
  return id;
}
/** Units of a session, numbered on from its clock (the 0210 fixture). */
async function units(user, session, count) {
  await owner();
  let sp = Number((await rows('SELECT coalesce((SELECT current_sp FROM public.session_semantic_clocks WHERE session_id = $1), 0) AS sp', [session]))[0].sp);
  const out = [];
  for (let i = 0; i < count; i += 1) {
    const [turn, batch, unit] = [randomUUID(), randomUUID(), randomUUID()];
    sp += 1;
    await q("INSERT INTO public.conversation_turns (id, session_id, user_id, role, status, content) VALUES ($1, $2, $3, 'USER', 'COMPLETED', 'x')", [turn, session, user]);
    await q(`INSERT INTO public.conversation_unit_commit_batches (id, user_id, session_id, source_turn_id, canonical_fingerprint,
               source_content_sha256, unit_count, evaluator_version, policy_version, segmentation_provider, segmentation_model,
               segmentation_prompt_version)
             VALUES ($1, $2, $3, $4, sha256($5::bytea), sha256($5::bytea), 1, 'v1', 'v1', 'PROBE', 'probe', 'v1')`,
    [batch, user, session, turn, Buffer.from(`${session}:${turn}`)]);
    await q(`INSERT INTO public.conversation_units (id, user_id, session_id, source_turn_id, commit_batch_id, source_role, speaker_state,
               source_modality, ordinal_within_turn, source_span_start, source_span_end, committed_text, source_content_sha256, session_position)
             VALUES ($1, $2, $3, $4, $5, 'USER', 'RESOLVED', 'TEXT', 0, 0, 1, 'x', sha256(convert_to('x', 'UTF8')), $6)`,
    [unit, user, session, turn, batch, sp]);
    out.push({ id: unit, sp });
  }
  await q('UPDATE public.session_semantic_clocks SET current_sp = $2 WHERE session_id = $1', [session, sp]);
  return out;
}
/**
 * A Thread established at `unit` (the 0208 fixture): its grounding wording, its world availability and, unless
 * `home` is false, a Home. `worldVersion` decides whether a COVERED conversation's projection knows it.
 */
let placeCount = 0;
async function thread(user, session, unit, wording, { worldVersion = null, home = true } = {}) {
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
    if (worldVersion !== null) {
      await q('INSERT INTO public.historical_thread_availability (thread_id, user_id, world_version) VALUES ($1, $2, $3)', [id, user, worldVersion]);
    }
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
/** The one thing COMMIT does to the capture context: a new transaction starts with none (0072; CTKL-01, 0213). */
const fresh = async () => { await owner(); await q("SELECT set_config('qandeel.historical_capture_context', '', true)"); };
/** QANDEEL's understanding of a pair, recorded by the server's own command (0210) at a committed position. */
async function understand(user, threadId, relatedThreadId, relation, at) {
  await fresh();
  await asRole('service_role');
  const [{ outcome }] = await rows(`SELECT ${UNDERSTAND.replace(/\(uuid.*$/u, '')}($1, $2, NULL, $3::jsonb, $4, $5, $6) AS outcome`,
    [user, threadId, JSON.stringify([{ relatedThreadId, relation }]), FOCUS, at.session, at.sp]);
  await owner();
  return outcome;
}
/** The stored orientation of a pair as the person stated it from `a`'s side. */
const pair = (a, b, kind) => (a < b ? { a, b, kind } : { a: b, b: a, kind: kind === 'PART_OF' ? 'CONTAINS' : kind === 'CONTAINS' ? 'PART_OF' : kind });
const relationsNow = async (user) => (await rt.call(user, READ, [null, null]))[0].relations;
const relationsAt = async (user, session, tc) => (await rt.call(user, READ, [session, tc]))[0].relations;
async function refused(operation, codes, message) {
  await q('SAVEPOINT refusal');
  try {
    await operation();
  } catch (error) {
    await q('ROLLBACK TO SAVEPOINT refusal');
    await owner();
    assert.ok(codes.includes(error.code), `refused with ${error.code} (${error.message})`);
    if (message) assert.match(error.message, message);
    return;
  }
  await q('ROLLBACK TO SAVEPOINT refusal');
  await owner();
  assert.fail('the operation was not refused');
}

async function verifyCatalogue(report) {
  await report.section('R0a the rule reaches no role; the two reads reach authenticated only; postgres-owned, empty search_path', async () => {
    await owner();
    // RE-ANCHORED by SEMANTIC-ZOOM-RICHNESS-01 (0212, amendment section 3 P-1; a declared re-anchor): where the moment read v4
    // exists, the moment read v3 (wrapper and definer) is RETIRED - no role executes it. Previously: authenticated, always.
    const [{ zoomed }] = await rows("SELECT to_regprocedure('public.read_my_replay_moment_analysis_v4(uuid,uuid,integer)') IS NOT NULL AS zoomed");
    const moment3 = zoomed ? [] : ['authenticated'];
    const expected = [[RULE, false, []], [READ, true, ['authenticated']], [MOMENT3_PRIVATE, true, moment3], [MOMENT3, false, moment3]];
    for (const [fn, definer, granted] of expected) {
      const [p] = await rows('SELECT pg_get_userbyid(proowner) AS owner, prosecdef AS definer, proconfig AS config FROM pg_proc WHERE oid = $1::regprocedure', [fn]);
      assert.deepEqual([p.owner, p.definer, p.config], ['postgres', definer, ['search_path=""']], fn);
      for (const role of ['anon', 'authenticated', 'service_role']) {
        const [{ ok }] = await rows("SELECT has_function_privilege($1, $2, 'EXECUTE') AS ok", [role, fn]);
        assert.equal(ok, granted.includes(role), `${role} on ${fn}`);
      }
    }
  });
  await report.section('R0b 0210\'s reader and ledger stay server-only; projection v2 keeps v1\'s exact shape', async () => {
    await owner();
    for (const role of ['anon', 'authenticated']) {
      const [{ ok }] = await rows("SELECT has_function_privilege($1, $2, 'EXECUTE') AS ok", [role, SERVER_READ]);
      assert.equal(ok, false, `${role} never reaches ${SERVER_READ}`);
      const [{ t }] = await rows("SELECT has_table_privilege($1, $2, 'SELECT') AS t", [role, LEDGER]);
      assert.equal(t, false, `${role} never reads ${LEDGER}`);
    }
    const [{ v1, v2 }] = await rows(`SELECT pg_get_function_result('public.get_session_historical_projection_v1(uuid,integer)'::regprocedure) AS v1,
                                            pg_get_function_result('public.get_session_historical_projection_v2(uuid,integer)'::regprocedure) AS v2`);
    assert.equal(v2, v1);
    const [{ m2, m3 }] = await rows(`SELECT pg_get_function_result($1::regprocedure) AS m2, pg_get_function_result($2::regprocedure) AS m3`, [MOMENT2, MOMENT3]);
    assert.equal(m3, `${m2.replace(/\)$/u, '')}, thread_relations jsonb)`, 'v3 is v2 plus one column');
  });
}

async function verifyBehaviour(report) {
  await owner();
  await q('BEGIN');
  try {
    await report.isolated('R1 the current Personal World: related later, corrected, withdrawn; own topics with a Home only; isolation', async () => {
      const user = await human();
      const session = await newSession(user);
      const [u1, u2, u3, u4, u5, u6] = await units(user, session, 6);
      const work = await thread(user, session, u1, 'الشغل');
      const sleep = await thread(user, session, u2, 'النوم');
      const unplaced = await thread(user, session, u3, 'السفر', { home: false });
      assert.deepEqual(await relationsNow(user), [], 'independent until the conversation relates them');
      assert.equal(await understand(user, sleep, work, 'RELATED', { session, sp: u4.sp }), 'RECORDED');
      assert.equal(await understand(user, unplaced, work, 'RELATED', { session, sp: u4.sp }), 'RECORDED');
      assert.deepEqual(await relationsNow(user), [pair(sleep, work, 'RELATED')], 'a topic with no Home is not in the world, nor its relation');
      assert.equal(await understand(user, sleep, work, 'PART_OF', { session, sp: u5.sp }), 'RECORDED');
      assert.deepEqual(await relationsNow(user), [pair(sleep, work, 'PART_OF')], 'the correction is the current understanding');
      assert.equal(await understand(user, work, sleep, 'NOT_RELATED', { session, sp: u6.sp }), 'RECORDED');
      assert.deepEqual(await relationsNow(user), [], 'withdrawn');
      const stranger = await human();
      assert.deepEqual(await relationsNow(stranger), [], 'nothing of another person');
      await refused(async () => { await asRole('authenticated'); await q(`SELECT * FROM ${READ.replace(/\(uuid.*$/u, '')}(NULL, NULL)`); }, ['42501'], /FORBIDDEN/u);
      await refused(() => rt.call(user, READ, [session, null]), ['22023'], /SESSION_POSITION_NOT_ADDRESSABLE/u);
      await refused(async () => { await asRole('authenticated', user); await q(`SELECT ${RULE.replace(/\(uuid.*$/u, '')}($1, $2, NULL, NULL)`, [user, [work, sleep]]); }, ['42501']);
      await refused(async () => { await asRole('authenticated', user); await q(`SELECT * FROM ${SERVER_READ.replace(/\(uuid.*$/u, '')}($1, $2, NULL, NULL)`, [user, [work, sleep]]); }, ['42501']);
      await refused(async () => { await asRole('anon'); await q(`SELECT * FROM ${READ.replace(/\(uuid.*$/u, '')}(NULL, NULL)`); }, ['42501']);
    });

    await report.isolated('R2 as known at each past position: no hindsight, each its own; another session by its baseline, never by commit instant; no undisclosed endpoint', async () => {
      // RE-ANCHORED by CROSS-TOPIC-KNOWLEDGE-LINKS-01 (migration 0213, D-CTKL-02 / S2): a relation record carries the
      // disclosure anchor of the transaction that made it, and the read follows 0072's law over that anchor. The
      // understanding is recorded as the conversation advances, one transaction per record (the server's RPC), and what
      // another open Session knows is decided by its baseline - as for every other historical fact - not by commit instant.
      const A = await human();
      const conv = await rt.provisionConversation(A, { turns: 2, unitsPerTurn: 1 });
      await owner();
      const base = conv.baseline;
      const [p1, p2] = conv.units;
      const garden = await thread(A, conv.session, p1, 'الجنينة', { worldVersion: base + 1 });
      const house = await thread(A, conv.session, p2, 'البيت', { worldVersion: base + 2 });
      const message = async () => { await fresh(); const m = await rt.commitMessage(A, conv); await owner(); return m; };
      const p3 = await message();
      assert.equal(await understand(A, house, garden, 'RELATED', { session: conv.session, sp: p3.sp }), 'RECORDED');
      const p4 = await message();
      const roses = await thread(A, conv.session, p4, 'الورد', { worldVersion: base + 3 });
      assert.equal(await understand(A, roses, garden, 'PART_OF', { session: conv.session, sp: p4.sp }), 'RECORDED');
      const p5 = await message();
      assert.equal(await understand(A, house, garden, 'CONTAINS', { session: conv.session, sp: p5.sp }), 'RECORDED');
      const p6 = await message();
      assert.equal(await understand(A, roses, garden, 'NOT_RELATED', { session: conv.session, sp: p6.sp }), 'RECORDED');
      const seen = [];
      for (const tc of [1, 2, 3, 4, 5, 6]) seen.push(await relationsAt(A, conv.session, tc));
      assert.deepEqual(seen, [
        [], [],
        [pair(house, garden, 'RELATED')],
        [pair(house, garden, 'RELATED'), pair(roses, garden, 'PART_OF')].sort((x, y) => (x.a + x.b < y.a + y.b ? -1 : 1)).sort((x, y) => (x.a === y.a ? (x.b < y.b ? -1 : 1) : x.a < y.a ? -1 : 1)),
        [pair(house, garden, 'CONTAINS'), pair(roses, garden, 'PART_OF')].sort((x, y) => (x.a === y.a ? (x.b < y.b ? -1 : 1) : x.a < y.a ? -1 : 1)),
        [pair(house, garden, 'CONTAINS')],
      ], 'nothing before it was understood; each position keeps its own; the correction and the withdrawal in place');
      // The negative control (QAN-BL-INTEL-10): understood ABOUT position 4 (where the roses were established), recorded now
      // at Live Head 6: known from 6 only.
      assert.equal(await understand(A, roses, house, 'RELATED', { session: conv.session, sp: p4.sp }), 'RECORDED');
      assert.deepEqual(await relationsAt(A, conv.session, p4.sp), seen[3], 'position 4 keeps what it knew');
      assert.deepEqual(await relationsAt(A, conv.session, p5.sp), seen[4], 'and position 5');
      assert.deepEqual(await relationsAt(A, conv.session, p6.sp), [pair(house, garden, 'CONTAINS'), pair(roses, house, 'RELATED')]
        .sort((x, y) => (x.a === y.a ? (x.b < y.b ? -1 : 1) : x.a < y.a ? -1 : 1)), 'known from the Live Head it was made at');
      // A topic of ANOTHER session, related to the garden there, after this conversation reached position 6.
      const other = await newSession(A);
      const [o1, o2] = await units(A, other, 2);
      const elsewhere = await thread(A, other, o1, 'الشغل', { worldVersion: base + 50 });
      assert.equal(await understand(A, elsewhere, garden, 'RELATED', { session: other, sp: o2.sp }), 'RECORDED');
      const later = await message();
      // The control: this conversation began before that record, so by 0072's law it does not know it - not even at a
      // position committed after it (0210's commit-instant rule is withdrawn for anchored records).
      await asRole('service_role');
      const known = await rows(`SELECT thread_id FROM ${SERVER_READ.replace(/\(uuid.*$/u, '')}($1, $2, $3, $4)`, [A, [elsewhere, garden], conv.session, later.sp]);
      await owner();
      assert.equal(known.length, 0, 'an earlier open Session does not learn another Session\'s later record');
      const atLater = await relationsAt(A, conv.session, later.sp);
      assert.ok(atLater.every((r) => r.a !== elsewhere && r.b !== elsewhere), 'an endpoint the projection does not disclose is never named');
      assert.deepEqual(await relationsNow(A), [pair(house, garden, 'CONTAINS'), pair(roses, house, 'RELATED'), pair(elsewhere, garden, 'RELATED')]
        .sort((x, y) => (x.a === y.a ? (x.b < y.b ? -1 : 1) : x.a < y.a ? -1 : 1)), 'the current world knows all three');
      // A Session begun afterwards knows it from its first position: its baseline covers the record.
      const afterwards = await newSession(A);
      const [n1] = await units(A, afterwards, 1);
      await asRole('service_role');
      const byBaseline = await rows(`SELECT thread_id FROM ${SERVER_READ.replace(/\(uuid.*$/u, '')}($1, $2, $3, $4)`, [A, [elsewhere, garden], afterwards, n1.sp]);
      await owner();
      assert.equal(byBaseline.length, 1, 'known by the baseline of a Session begun afterwards');
      // The other conversation began after the garden, the house and the roses: its baseline discloses them (each relation
      // record is a semantic revision of the world, F3), so it names what was known of them by then, and its own record.
      const seenThere = await relationsAt(A, other, o2.sp);
      assert.deepEqual(seenThere, [pair(house, garden, 'CONTAINS'), pair(roses, house, 'RELATED'), pair(elsewhere, garden, 'RELATED')]
        .sort((x, y) => (x.a === y.a ? (x.b < y.b ? -1 : 1) : x.a < y.a ? -1 : 1)), 'the other conversation knows the world as it stood when it began, and its own record');
      // The projection's own refusals.
      const B = await human();
      await refused(() => rt.call(B, READ, [conv.session, 1]), ['42501', 'P0001'], /FORBIDDEN/u);
      await refused(() => rt.call(A, READ, [conv.session, later.sp + 1]), ['22023', 'P0001'], /SESSION_POSITION_NOT_ADDRESSABLE/u);
    });

    await report.isolated('R3 the Replay moment read v3: v2 byte for byte plus the relations known at each moment\'s TC; the past never moves', async () => {
      const A = await human();
      const conv = await rt.provisionConversation(A, { turns: 2, unitsPerTurn: 1 });
      await owner();
      const base = conv.baseline;
      const garden = await thread(A, conv.session, conv.units[0], 'الجنينة', { worldVersion: base + 1 });
      const house = await thread(A, conv.session, conv.units[1], 'البيت', { worldVersion: base + 2 });
      // One transaction per message and per record, as the server runs them (CTKL-01, 0213: the record is anchored at the
      // Live Head of its own transaction).
      const message = async () => { await fresh(); const m = await rt.commitMessage(A, conv); await owner(); return m; };
      const m3 = await message();
      assert.equal(await understand(A, house, garden, 'RELATED', { session: conv.session, sp: m3.sp }), 'RECORDED');
      const m4 = await message();
      assert.equal(await understand(A, house, garden, 'PART_OF', { session: conv.session, sp: m4.sp }), 'RECORDED');
      // One more message, so the fourth is sealed and its moment shows its own position.
      await message();
      await rt.setGate();
      const r = await rt.bringTo(A, conv, 'FINALIZED', { first: 1, last: 4 });
      const read = async (ordinal, user = A) => (await rt.call(user, MOMENT3, [r.replay, r.version, ordinal]))[0];
      const seen = [];
      for (let ordinal = 1; ordinal <= 4; ordinal += 1) {
        const v2 = (await rt.call(A, MOMENT2, [r.replay, r.version, ordinal]))[0];
        const v3 = await read(ordinal);
        assert.equal(v3.outcome, 'AVAILABLE', `moment ${ordinal}`);
        assert.deepEqual([v3.outcome, v3.selected_ordinal, v3.tc, v3.analysis, v3.thread_names], [v2.outcome, v2.selected_ordinal, v2.tc, v2.analysis, v2.thread_names],
          'v3 carries v2 byte for byte');
        const ids = new Set((v3.analysis.threads ?? []).map((t) => t.id));
        for (const relation of v3.thread_relations) assert.ok(ids.has(relation.a) && ids.has(relation.b), 'only the moment\'s own Threads');
        seen.push([v3.tc, v3.thread_relations]);
      }
      assert.deepEqual(seen, [[1, []], [2, []], [3, [pair(house, garden, 'RELATED')]], [4, [pair(house, garden, 'PART_OF')]]],
        'unrelated before, related where it was understood, the correction where it was corrected');
      // Understood again after the conversation: every moment of this Replay keeps what it knew.
      assert.equal(await understand(A, house, garden, 'NOT_RELATED', { session: conv.session, sp: conv.liveHead }), 'RECORDED');
      for (let ordinal = 1; ordinal <= 4; ordinal += 1) {
        assert.deepEqual((await read(ordinal)).thread_relations, seen[ordinal - 1][1], `moment ${ordinal}: a later understanding never changes an old Replay`);
      }
      // Nor does a record made now ABOUT an old position (the negative control): the sealed moments never move.
      assert.equal(await understand(A, house, garden, 'RELATED', { session: conv.session, sp: m3.sp }), 'RECORDED');
      for (let ordinal = 1; ordinal <= 4; ordinal += 1) {
        assert.deepEqual((await read(ordinal)).thread_relations, seen[ordinal - 1][1], `moment ${ordinal}: a late record about its position never reaches it`);
      }
      const B = await human();
      const stranger = await rt.call(B, MOMENT3, [r.replay, r.version, 3]);
      assert.ok(stranger.every((x) => x.outcome !== 'AVAILABLE' && x.thread_relations === null), 'a stranger reads no relation');
    });
  } finally {
    await q('ROLLBACK');
    await owner();
  }
}

runVerifier('0211', async (setStage) => {
  await rt.client.connect();
  await q("SET lock_timeout = '10s'");
  await q("SET statement_timeout = '120s'");
  const report = createScenarioReport('0211', { query: q, restore: () => owner() });
  setStage('catalogue');
  await verifyCatalogue(report);
  setStage('behaviour');
  await verifyBehaviour(report);
  report.print();
  report.assertAllPassed();
}, () => rt.client.end().catch(() => undefined));
