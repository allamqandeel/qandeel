// CROSS-TOPIC-KNOWLEDGE-LINKS-01 (RECOVERY-01 Task 6; the Product Owner's "Overnight Review, Corrective Execution &
// Completion Directive", 2026-12-05, §3) - verification of migration 0215, the Adaptive Knowledge Context read, on a real
// PostgreSQL (the whole chain applied). Synthetic data only: every vector below is constructed by hand or by random(), no
// provider is called, and no text of any real conversation exists in this file.
//
//   A0  catalogue: v3 and the supply v2 (owner, definer posture, empty search_path, role surface); v2 of the read and v1 of
//       the supply retired from every role; v3 = v2 plus the related rank; the supply bound 1..384; Option R's bound of 8
//       unchanged
//   A1  separate doors: a topic with more Readings than the bound no longer evicts the turn's term-matched Readings (v2,
//       called by its owner for contrast, loses them); each door is bounded by the door limit and reports its own rank
//   A2  the recency window: revised since the person's PREVIOUS conversation began (a first conversation: since it began)
//   A3  the meaning floor: only Readings at or above the calibrated similarity; the floor travels with the query and is
//       required with it; out-of-range and NaN floors refused
//   A4  the related door (Option R, one hop, both directions): what a relevance door's Reading relates to and what relates
//       to it, current only; never seeded by recency alone; never a seed itself
//   A5  isolation and refusals: another person's conversation, no caller, anon, door limits, term count; v2 and the
//       supply v2 unreachable from the client
//   A6  the supply v2: one to 384 distinct Readings of the open turn's person; 385, duplicates, another person's refused;
//       first record wins; v1 unreachable
//   A7  timing at accumulation: 1,100 and 5,000 Readings of one person, all doors open at the 64 bound, the meaning door at
//       512 / 768 / 1536 dimensions (plain-SQL exact cosine; 0216 moves it to pgvector) - printed as 0215 EVIDENCE
//
// RE-ANCHORED by CROSS-TOPIC-KNOWLEDGE-LINKS-01 (migrations 0216 / 0218, 2026-12-05, §2 / §3), openly:
//   - 0218 retires v3 from every client role (v4, rank-only, replaces it for the person). Where 0218 is applied (detected
//     by RANK_READ_PROBE, as 0214 detects 0215), v3's unchanged body is called by its OWNER under the person's own claims
//     (auth.uid() is the same person; every refusal below is still the body's own) - this replaces the call as
//     authenticated - and A0 / A5 assert the stronger surface: v3 granted to no role, authenticated refused too.
//   - 0216 narrows the index to text-embedding-3-small at 768. Where it is applied (detected by the configuration law
//     refusing 512, as 0216's verifier does), A3 runs at 768 instead of 512 and A7 times 768 alone instead of
//     512 / 768 / 1536 (the other two can no longer be stored). Where neither is applied, every assertion is 0215's own.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import process from 'node:process';
import { createPersonalReplayRuntime, runVerifier } from './replay-personal-verifier-support.mjs';
import { createScenarioReport } from './verifier-scenarios.mjs';
import { attributeFixtureSelf } from './verifier-memory-subject-fixture.mjs';
import { RANK_READ_PROBE } from './reading-context-rank-0218.mjs';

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

const CONTEXT3 = 'public.get_my_reading_context_v3(uuid,text[],real[],text,integer,real,integer)';
const CONTEXT2 = 'public.get_my_reading_context_v2(uuid,text[],real[],text,integer,integer,integer)';
const SUPPLY2 = 'public.record_turn_reading_supply_v2(uuid,uuid[])';
const SUPPLY1 = 'public.record_turn_reading_supply_v1(uuid,uuid[])';
const MODEL = 'text-embedding-3-small';
const RANKS = ['recent_rank', 'topic_rank', 'evidence_terms_rank', 'reading_terms_rank', 'meaning_rank', 'related_rank'];
const DOOR = 64;
/**
 * RE-ANCHORED by CTKL-01 (0216 / 0218): detected once before the scenarios. v3Retired: 0218 applied (v4 exists, v3 left
 * every client role). D: the configuration A3 / A7 exercise - 768 where 0216 is applied, 0215's original 512 elsewhere.
 */
let v3Retired = null;
let oneConfiguration = null;
let D = null;
async function detectChain() {
  await asRole('postgres');
  v3Retired = (await rows(RANK_READ_PROBE))[0].v4;
  const [{ ok512, ok768 }] = await rows('SELECT public.reading_embedding_configuration_valid_v1($1, 512) AS ok512, public.reading_embedding_configuration_valid_v1($1, 768) AS ok768', [MODEL]);
  assert.equal(ok768, true, 'text-embedding-3-small at 768 is admitted on every chain');
  oneConfiguration = !ok512;
  D = oneConfiguration ? 768 : 512;
  evidence.chain = { v3Retired, configuration: oneConfiguration ? 'ONE (0216: 768)' : 'MANY (0214: 512 / 768 / 1536)' };
}
/** v3 as the person: as authenticated where it is granted; by its owner under the person's claims where 0218 retired it. */
async function callV3(who, args) {
  if (!v3Retired) return rt.call(who, CONTEXT3, args);
  await asRole('postgres', who);
  const out = await rows(`SELECT * FROM ${bare(CONTEXT3)}($1, $2, $3, $4, $5, $6, $7)`, args);
  await asRole('postgres');
  return out;
}
const bare = (fn) => fn.replace(/\(.*$/u, '');
const vec = (dims, weights) => { const v = new Array(dims).fill(0); for (const [i, w] of Object.entries(weights)) v[Number(i)] = w; return v; };
const scopeOf = (session) => `CONVERSATION_SESSION:${session}`;
const scalar = async (sql, values = []) => { await owner(); return Object.values((await rows(sql, values))[0])[0]; };

async function human() {
  const id = randomUUID();
  await rt.provisionHumans([id]);
  return id;
}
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
async function reading(user, scope, { status = 'ACTIVE', supporting = [], statement = null } = {}) {
  const id = randomUUID();
  await owner();
  await q(`INSERT INTO public.hypotheses (id, user_id, statement, type, domain, scope, origin, status, version, supporting_evidence_ids, contradicting_evidence_ids, assumptions)
           VALUES ($1, $2, $3, 'BEHAVIORAL', 'WORK', $4, 'SYSTEM_GENERATED', $5, 1, $6, '{}', ARRAY['Deadlines matter to you.'])`,
  [id, user, statement ?? `verifier-0215 statement (${id.slice(-4)}).`, scope, status, supporting]);
  return id;
}
async function memory(user, content, term) {
  const id = randomUUID();
  await owner();
  await q("INSERT INTO public.memories (id, user_id, scope, type, content, source, confidence, importance, status) VALUES ($1, $2, 'USER', 'PERSONAL_FACT', $3, 'USER_STATED', 0.9, 0.5, 'ACTIVE')",
    [id, user, content]);
  await attributeFixtureSelf(rt.client, id, user);
  await rt.asReplica(async () => { await q('INSERT INTO public.memory_retrieval_terms (memory_id, user_id, term) VALUES ($1, $2, $3)', [id, user, term]); });
  await owner();
  return id;
}
/** Sets Readings' revision time to `days` ago (around the triggers). */
async function revisedDaysAgo(ids, days) {
  await rt.asReplica(async () => { await q('UPDATE public.hypotheses SET updated_at = clock_timestamp() - make_interval(days => $2) WHERE id = ANY($1)', [ids, days]); });
  await owner();
}
/** Sets a conversation's start to `days` ago (around the triggers): the fixtures of one transaction share one clock. */
async function startedDaysAgo(session, days) {
  await rt.asReplica(async () => { await q('UPDATE public.conversation_sessions SET created_at = clock_timestamp() - make_interval(days => $2) WHERE id = $1', [session, days]); });
  await owner();
}
/** A Thread established in `session` at `unit` (the 0213 fixture, without a Home: the read never looks at one). */
async function thread(user, session, unit, wording) {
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
  });
  await owner();
  return id;
}
/** Current topic bindings of Readings (the rows 0072 / 0210's command writes; written around the triggers here). */
async function bindAll(user, session, unit, threadId, ids) {
  await rt.asReplica(async () => {
    await q(`INSERT INTO public.thread_reading_bindings (binding_id, user_id, session_id, thread_id, hypothesis_id, bound_sp, bound_event_sequence, world_version)
             SELECT gen_random_uuid(), $1, $2, $3, x, $4, 1, 1 FROM unnest($5::uuid[]) x`, [user, session, threadId, unit.sp, ids]);
  });
  await owner();
}
async function execution(user, session, turn) {
  const id = randomUUID();
  await owner();
  await q("INSERT INTO public.post_response_intelligence_executions (id, event_id, user_id, session_id, source_turn_id, event_version, processing_path, safety_disposition, state, current_stage) VALUES ($1, $2, $3, $4, $5, '2.0', 'FAST', 'ALLOW', 'RUNNING', 'VERIFIER_0215')",
    [id, randomUUID(), user, session, turn]);
  return id;
}
/** An Option R record: `from` relates to `to` (written around the triggers; 0213 S9 proves the command path). */
async function relate(user, from, to, exec, turn) {
  await rt.asReplica(async () => {
    await q('INSERT INTO public.hypothesis_reading_relationships (hypothesis_id, user_id, related_hypothesis_ids, execution_id, source_turn_id) VALUES ($1, $2, $3, $4, $5)',
      [from, user, to, exec, turn]);
  });
  await owner();
}
async function indexTerms(user, hypothesisId, list) {
  await owner();
  for (const term of list) await q('INSERT INTO public.reading_retrieval_terms (hypothesis_id, user_id, term) VALUES ($1, $2, $3)', [hypothesisId, user, term]);
}
async function embed(user, hypothesisId, dims, embedding) {
  await owner();
  await q(`INSERT INTO public.reading_embeddings (hypothesis_id, user_id, embedding_model, dimensions, text_format, content_sha256, embedding)
           SELECT h.id, h.user_id, $3, $4, 1, public.reading_embedding_sha256_v1(h.statement), $5::real[] FROM public.hypotheses h WHERE h.id = $1 AND h.user_id = $2`,
  [hypothesisId, user, MODEL, dims, embedding]);
}
/** The read v3 as the person (authenticated, their own claims; RE-ANCHORED (0218): by its owner under them once retired). */
const read = (who, session, terms = null, { embedding = null, dims = null, floor = null, limit = DOOR } = {}) =>
  callV3(who, [session, terms, embedding, embedding ? MODEL : null, dims, floor, limit]);
/** v2 of the read, retired from the client roles by 0215: its unchanged body, by its owner, under the person's claims. */
async function readV2(who, session, terms) {
  await asRole('postgres', who);
  const out = await rows(`SELECT * FROM ${bare(CONTEXT2)}($1, $2, NULL, NULL, NULL, 32, 16)`, [session, terms]);
  await owner();
  return out;
}
/** The ids a door returned, in the door's own rank order. */
const ids = (list, rank) => list.filter((r) => r[rank] !== null).sort((x, y) => x[rank] - y[rank]).map((r) => r.id);

// ------------------------------------------------------------------ A0 catalogue
async function verifyCatalogue(report) {
  await report.section('A0 v3 and the supply v2: owner, definer posture, empty search_path, role surface; v2 of the read and v1 of the supply retired; the bounds', async () => {
    await owner();
    // RE-ANCHORED by CTKL-01 (0218): v3 is granted to no role once 0218 retired it (replaces ['authenticated'] there).
    for (const [fn, granted] of [[CONTEXT3, v3Retired ? [] : ['authenticated']], [SUPPLY2, ['service_role']], [CONTEXT2, []], [SUPPLY1, []]]) {
      const [p] = await rows('SELECT pg_get_userbyid(proowner) AS owner, prosecdef AS definer, proconfig AS config FROM pg_proc WHERE oid = $1::regprocedure', [fn]);
      assert.deepEqual([p.owner, p.definer, p.config], ['postgres', true, ['search_path=""']], fn);
      for (const role of ['anon', 'authenticated', 'service_role']) {
        assert.equal(await scalar("SELECT has_function_privilege($1, $2, 'EXECUTE') AS ok", [role, fn]), granted.includes(role), `${role} on ${fn}`);
      }
      assert.equal(await scalar("SELECT has_function_privilege('public', $1, 'EXECUTE') AS ok", [fn]), false, `PUBLIC on ${fn}`);
    }
    const [{ v2, v3 }] = await rows('SELECT pg_get_function_result($1::regprocedure) AS v2, pg_get_function_result($2::regprocedure) AS v3', [CONTEXT2, CONTEXT3]);
    assert.equal(v3, v2.replace(/\)$/u, ', related_rank integer)'), 'v3 is v2 plus the related rank, and no similarity');
    assert.match(await scalar("SELECT pg_get_constraintdef(oid) AS d FROM pg_constraint WHERE conname = 'conversation_turn_reading_supplies_bound_check'"),
      /\(cardinality\(hypothesis_ids\) >= 1\) AND \(cardinality\(hypothesis_ids\) <= 384\)/u);
    assert.match(await scalar("SELECT pg_get_constraintdef(oid) AS d FROM pg_constraint WHERE conname = 'hypothesis_reading_relationships_bound_check'"),
      /\(cardinality\(related_hypothesis_ids\) >= 1\) AND \(cardinality\(related_hypothesis_ids\) <= 8\)/u,
      'Option R\'s relationship bound is a different law and unchanged');
  });
}

// ------------------------------------------------------------------ A1..A6 behaviour
async function verifyBehaviour(report) {
  await owner();
  await q('BEGIN');
  try {
    await report.isolated('A1 separate doors: a crowded topic no longer evicts the turn\'s term-matched Readings; each door bounded and ranked on its own', async () => {
      const A = await human();
      const conv = await rt.provisionConversation(A, { turns: 1, unitsPerTurn: 1 });
      await owner();
      await startedDaysAgo(conv.session, 1);
      const X = await thread(A, conv.session, conv.units[0], 'الشغل');
      const m = await memory(A, 'بشرب قهوة قبل الشغل', 'قهوه');
      // Older: one Reading with coffee as evidence, one indexed under the turn's word.
      const termed = await reading(A, scopeOf(conv.session), { supporting: [`memory:${m}`], statement: 'An old Reading with coffee as evidence.' });
      const indexed = await reading(A, scopeOf(conv.session), { statement: 'An old Reading indexed under coffee.' });
      await indexTerms(A, indexed, ['قهوه']);
      await revisedDaysAgo([termed, indexed], 40);
      // Newer: a topic with 70 Readings - more than the door's bound.
      const crowd = [];
      for (let i = 0; i < 70; i += 1) crowd.push(await reading(A, scopeOf(conv.session), { statement: `Topic crowd ${i}.` }));
      await bindAll(A, conv.session, conv.units[0], X, crowd);
      await revisedDaysAgo(crowd, 10);
      await nextTransaction();

      const v3 = await read(A, conv.session, ['قهوه']);
      assert.deepEqual(ids(v3, 'evidence_terms_rank'), [termed], 'the evidence door keeps its Reading whatever the topic holds');
      assert.deepEqual(ids(v3, 'reading_terms_rank'), [indexed], 'the Reading-terms door keeps its Reading');
      assert.equal(ids(v3, 'topic_rank').length, DOOR, 'the topic door is bounded by the door limit - and the caller sees it full (saturated)');
      assert.deepEqual(v3.filter((r) => r.topic_rank !== null).map((r) => r.topic_rank).sort((x, y) => x - y), Array.from({ length: DOOR }, (_, i) => i + 1), 'ranks 1..64');
      assert.equal(v3.find((r) => r.id === termed).selection, 'EVIDENCE_TERMS');
      // The demonstrated limitation, for contrast: v2 shared one bound of 16 between topic and evidence terms, by recency.
      const v2 = await readV2(A, conv.session, ['قهوه']);
      assert.equal(v2.some((r) => r.id === termed), false, 'v2: the crowded topic evicted the evidence-term Reading');
      // A smaller door limit bounds every door.
      const small = await read(A, conv.session, ['قهوه'], { limit: 5 });
      assert.equal(ids(small, 'topic_rank').length, 5);
      assert.deepEqual([ids(small, 'evidence_terms_rank'), ids(small, 'reading_terms_rank')], [[termed], [indexed]]);
      evidence.separateDoors = { topicReadings: crowd.length, topicDoorRows: ids(v3, 'topic_rank').length, evidenceKeptV3: true, evidenceKeptV2: false };
    });

    await report.isolated('A2 the recency window: revised since the person\'s previous conversation began; a first conversation: since it began', async () => {
      const A = await human();
      const first = await rt.provisionConversation(A, { turns: 1, unitsPerTurn: 1 });
      await owner();
      await startedDaysAgo(first.session, 10);
      const [before, between, after] = [await reading(A, 'verifier-0215 window'), await reading(A, 'verifier-0215 window'), await reading(A, 'verifier-0215 window')];
      await revisedDaysAgo([before], 20);
      await revisedDaysAgo([between], 5);
      await revisedDaysAgo([after], 0);
      await nextTransaction();
      // The conversation fixture brings Readings of its own; only this scenario's are judged.
      const mine = new Set([before, between, after]);
      const recentOf = async (session) => ids(await read(A, session), 'recent_rank').filter((id) => mine.has(id));
      // In the first conversation (started 10 days ago): only what was revised since it began, newest first.
      assert.deepEqual(await recentOf(first.session), [after, between], 'first conversation: since it began');
      const second = await rt.provisionConversation(A, { turns: 1, unitsPerTurn: 1 });
      await owner();
      await startedDaysAgo(second.session, 0);
      // In the next conversation: everything revised since the PREVIOUS one began - what is new since we last spoke.
      assert.deepEqual(await recentOf(second.session), [after, between], 'since the previous conversation began; older is not recent');
      // A Reading retired since is never a candidate.
      await rt.asReplica(async () => { await q("UPDATE public.hypotheses SET status = 'RETIRED' WHERE id = $1", [between]); });
      await nextTransaction();
      assert.deepEqual(await recentOf(second.session), [after]);
    });

    await report.isolated('A3 the meaning floor: only Readings at or above the calibrated similarity; the floor travels with the query and is required with it', async () => {
      const A = await human();
      const conv = await rt.provisionConversation(A, { turns: 1, unitsPerTurn: 1 });
      await owner();
      // RE-ANCHORED by CTKL-01 (0216): D (768 where 0216 is applied) replaces each literal 512 of this scenario.
      const [same, near, orthogonal, opposite] = [await reading(A, 'verifier-0215 meaning'), await reading(A, 'verifier-0215 meaning'), await reading(A, 'verifier-0215 meaning'), await reading(A, 'verifier-0215 meaning')];
      await embed(A, same, D, vec(D, { 0: 1 }));
      await embed(A, near, D, vec(D, { 0: 1, 1: 1 }));
      await embed(A, orthogonal, D, vec(D, { 1: 1 }));
      await embed(A, opposite, D, vec(D, { 0: -1 }));
      await revisedDaysAgo([same, near, orthogonal, opposite], 400);
      await startedDaysAgo(conv.session, 0);
      await nextTransaction();
      const query = vec(D, { 0: 1 });
      const meant = async (floor) => ids(await read(A, conv.session, null, { embedding: query, dims: D, floor }), 'meaning_rank');
      assert.deepEqual(await meant(0.9), [same]);
      assert.deepEqual(await meant(0.5), [same, near], 'cos 0.707 reaches 0.5');
      assert.deepEqual(await meant(0), [same, near, orthogonal]);
      assert.deepEqual(await meant(-1), [same, near, orthogonal, opposite], 'the floor -1 admits every vector: the door is the floor, never a count');
      assert.deepEqual(await meant(1), [same]);
      const row = (await read(A, conv.session, null, { embedding: query, dims: D, floor: 0.5 })).find((r) => r.id === near);
      assert.deepEqual([row.selection, row.meaning_rank], ['MEANING', 2]);
      assert.equal(Object.keys(row).some((k) => /similar|cosine|score|distance/iu.test(k)), false, 'no similarity is returned');
      // The floor and the query are a pair; out-of-range and NaN are refused.
      for (const args of [
        [conv.session, null, query, MODEL, D, null, DOOR], [conv.session, null, null, null, null, 0.5, DOOR],
        [conv.session, null, query, MODEL, D, 1.5, DOOR], [conv.session, null, query, MODEL, D, -1.01, DOOR], [conv.session, null, query, MODEL, D, 'NaN', DOOR],
      ]) await refused(() => callV3(A, args), ['22023'], /READING_CONTEXT_REQUEST_INVALID/u);
    });

    await report.isolated('A4 the related door: Option R one hop, both directions, from a relevance door only; current only; never a seed itself', async () => {
      const A = await human();
      const conv = await rt.provisionConversation(A, { turns: 1, unitsPerTurn: 1 });
      await owner();
      await startedDaysAgo(conv.session, 0);
      const exec = await execution(A, conv.session, conv.units[0].turn);
      const seed = await reading(A, 'verifier-0215 related', { statement: 'Seed: indexed under the turn\'s word.' });
      await indexTerms(A, seed, ['مدير']);
      const forward = await reading(A, 'verifier-0215 related', { statement: 'The seed relates to this one.' });
      const backward = await reading(A, 'verifier-0215 related', { statement: 'This one relates to the seed.' });
      const retired = await reading(A, 'verifier-0215 related', { statement: 'Related, then retired.', status: 'RETIRED' });
      const twoHops = await reading(A, 'verifier-0215 related', { statement: 'Related to the forward one only.' });
      const recentOnly = await reading(A, 'verifier-0215 related', { statement: 'Recent, not relevant.' });
      const ofRecent = await reading(A, 'verifier-0215 related', { statement: 'Related to the recent one only.' });
      const sibling = await reading(A, 'verifier-0215 related', { statement: 'Another seed, related to the first.' });
      await indexTerms(A, sibling, ['مدير']);
      await relate(A, seed, [forward, retired, sibling], exec, conv.units[0].turn);
      await relate(A, backward, [seed], exec, conv.units[0].turn);
      await relate(A, forward, [twoHops], exec, conv.units[0].turn);
      await relate(A, ofRecent, [recentOnly], exec, conv.units[0].turn);
      await revisedDaysAgo([seed, forward, backward, retired, twoHops, ofRecent, sibling], 400);
      await revisedDaysAgo([recentOnly], 0);
      await nextTransaction();
      const out = await read(A, conv.session, ['مدير']);
      assert.deepEqual(new Set(ids(out, 'related_rank')), new Set([forward, backward]), 'one hop, both directions, current only');
      assert.equal(out.find((r) => r.id === forward).selection, 'RELATED');
      assert.equal(out.find((r) => r.id === sibling).related_rank, null, 'a seed is never also counted as related');
      assert.equal(out.some((r) => r.id === twoHops), false, 'never a second hop');
      assert.equal(out.some((r) => r.id === ofRecent), false, 'recency alone opens no relation');
      assert.equal(out.some((r) => r.id === retired), false);
      // Without a relevance door, the related door stays shut.
      assert.deepEqual(ids(await read(A, conv.session, null), 'related_rank'), []);
    });

    await report.isolated('A5 isolation and refusals: the person\'s own conversation only; no caller, anon, door limit and term count refused; v2 and the supply v2 unreachable', async () => {
      const A = await human();
      const B = await human();
      const conv = await rt.provisionConversation(A, { turns: 1, unitsPerTurn: 1 });
      await owner();
      const theirs = await reading(B, 'verifier-0215 theirs');
      await indexTerms(B, theirs, ['قهوه']);
      await nextTransaction();
      assert.equal((await read(A, conv.session, ['قهوه'])).some((r) => r.id === theirs), false, 'another person\'s Reading is never a candidate');
      await refused(() => read(B, conv.session), ['42501'], /FORBIDDEN/u);
      await refused(() => read(null, conv.session), ['42501'], /FORBIDDEN/u);
      await refused(async () => { await asRole('anon'); await rows(`SELECT * FROM ${bare(CONTEXT3)}($1, NULL, NULL, NULL, NULL, NULL, 64)`, [conv.session]); }, ['42501'], /permission denied/u);
      for (const args of [[conv.session, null, null, null, null, null, 0], [conv.session, null, null, null, null, null, 65], [conv.session, null, null, null, null, null, null],
        [null, null, null, null, null, null, 64], [conv.session, Array.from({ length: 65 }, (_, i) => `t${i}`), null, null, null, null, 64]]) {
        await refused(() => callV3(A, args), ['22023'], /READING_CONTEXT_REQUEST_INVALID/u);
      }
      if (v3Retired) {
        // RE-ANCHORED by CTKL-01 (0218): the person's own role no longer reaches v3 either (an addition; nothing replaced).
        await refused(async () => { await asRole('authenticated', A); await rows(`SELECT * FROM ${bare(CONTEXT3)}($1, NULL, NULL, NULL, NULL, NULL, 64)`, [conv.session]); }, ['42501'], /permission denied/u);
      }
      await refused(async () => { await asRole('authenticated', A); await rows(`SELECT * FROM ${bare(CONTEXT2)}($1, NULL, NULL, NULL, NULL, 32, 16)`, [conv.session]); }, ['42501'], /permission denied/u);
      await refused(async () => { await asRole('authenticated', A); await rows(`SELECT ${bare(SUPPLY2)}($1, $2::uuid[])`, [randomUUID(), [randomUUID()]]); }, ['42501'], /permission denied/u);
      await refused(async () => { await asRole('service_role'); await rows(`SELECT * FROM ${bare(CONTEXT3)}($1, NULL, NULL, NULL, NULL, NULL, 64)`, [conv.session]); }, ['42501'], /permission denied/u);
    });

    await report.isolated('A6 the supply v2: one to 384 distinct Readings of the open turn\'s person; 385, duplicates, another person\'s refused; first record wins; v1 unreachable', async () => {
      const A = await human();
      const B = await human();
      const conv = await rt.provisionConversation(A, { turns: 1, unitsPerTurn: 1 });
      await owner();
      await q(`INSERT INTO public.hypotheses (id, user_id, statement, type, domain, scope, origin, status, version, supporting_evidence_ids, contradicting_evidence_ids, assumptions)
               SELECT gen_random_uuid(), $1, 'verifier-0215 supply ' || g, 'BEHAVIORAL', 'WORK', 'verifier-0215 supply', 'SYSTEM_GENERATED', 'ACTIVE', 1, '{}', '{}', ARRAY['x']
                 FROM generate_series(1, 385) g`, [A]);
      const mine = (await rows("SELECT id FROM public.hypotheses WHERE user_id = $1 AND scope = 'verifier-0215 supply' ORDER BY id", [A])).map((r) => r.id);
      const theirs = await reading(B, 'verifier-0215 theirs');
      const openTurn = async () => { const t = randomUUID(); await owner(); await q("INSERT INTO public.conversation_turns (id, session_id, user_id, role, status, content) VALUES ($1, $2, $3, 'USER', 'GENERATING', 'x')", [t, conv.session, A]); return t; };
      const supply = async (turn, list) => { await asRole('service_role'); const [{ ok }] = await rows(`SELECT ${bare(SUPPLY2)}($1, $2::uuid[]) AS ok`, [turn, list]); await owner(); return ok; };
      const t1 = await openTurn();
      for (const list of [[], [mine[0], mine[0]], mine, [mine[0], null]]) await refused(() => supply(t1, list), ['22023'], /INVALID_READING_SUPPLY/u);
      await refused(() => supply(t1, [mine[0], theirs]), ['42501'], /FORBIDDEN/u);
      assert.equal(await supply(randomUUID(), [mine[0]]), false, 'an unknown turn: false');
      assert.equal(await supply(conv.units[0].turn, [mine[0]]), false, 'a turn that is not open takes nothing');
      assert.equal(await supply(t1, mine.slice(0, 384)), true, 'the open turn takes a supply of 384');
      assert.equal(await supply(t1, mine.slice(0, 384)), true, 'an identical replay is a no-op');
      await refused(() => supply(t1, mine.slice(1, 385)), ['22023'], /READING_SUPPLY_CONFLICT/u);
      assert.equal(await scalar('SELECT cardinality(hypothesis_ids) AS n FROM public.conversation_turn_reading_supplies WHERE source_turn_id = $1', [t1]), 384);
      const t2 = await openTurn();
      await refused(async () => { await asRole('service_role'); await rows(`SELECT ${bare(SUPPLY1)}($1, $2::uuid[])`, [t2, [mine[0]]]); }, ['42501'], /permission denied/u);
      // The table's own bound holds below every function.
      const t3 = await openTurn();
      await refused(() => q('INSERT INTO public.conversation_turn_reading_supplies (source_turn_id, user_id, session_id, hypothesis_ids) VALUES ($1, $2, $3, $4)', [t3, A, conv.session, mine]), ['23514']);
    });

    await report.isolated('A7 timing at accumulation: 1,100 and 5,000 Readings, every door open at the 64 bound, meaning at 512 / 768 / 1536 (exact SQL cosine)', async () => {
      const results = {};
      for (const total of [1100, 5000]) {
        const P = await human();
        const conv = await rt.provisionConversation(P, { turns: 1, unitsPerTurn: 1 });
        await owner();
        await startedDaysAgo(conv.session, 0);
        const X = await thread(P, conv.session, conv.units[0], 'الشغل');
        const m = await memory(P, 'بشرب قهوة قبل الشغل', 'قهوه');
        await q(`INSERT INTO public.hypotheses (id, user_id, statement, type, domain, scope, origin, status, version, supporting_evidence_ids, contradicting_evidence_ids, assumptions)
                 SELECT gen_random_uuid(), $1, 'verifier-0215 accumulation ' || g, 'BEHAVIORAL', 'WORK', 'verifier-0215 accumulation', 'SYSTEM_GENERATED', 'ACTIVE', 1,
                        CASE WHEN g % 10 = 0 THEN ARRAY['memory:' || $3::text] ELSE '{}' END, '{}', ARRAY['x']
                   FROM generate_series(1, $2) g`, [P, total, m]);
        const all = (await rows("SELECT id FROM public.hypotheses WHERE user_id = $1 AND scope = 'verifier-0215 accumulation' ORDER BY id", [P])).map((r) => r.id);
        await bindAll(P, conv.session, conv.units[0], X, all.filter((_, i) => i % 7 === 0));
        await q("INSERT INTO public.reading_retrieval_terms (hypothesis_id, user_id, term) SELECT x, $1, 'شغل' FROM unnest($2::uuid[]) x", [P, all.filter((_, i) => i % 5 === 0)]);
        const exec = await execution(P, conv.session, conv.units[0].turn);
        await rt.asReplica(async () => {
          await q(`INSERT INTO public.hypothesis_reading_relationships (hypothesis_id, user_id, related_hypothesis_ids, execution_id, source_turn_id)
                   SELECT a, $1, ARRAY[b], $2, $3 FROM unnest($4::uuid[], $5::uuid[]) AS z(a, b)`,
          [P, exec, conv.units[0].turn, all.filter((_, i) => i % 7 === 0).slice(0, 100), all.filter((_, i) => i % 7 === 3).slice(0, 100)]);
        });
        await owner();
        await rt.asReplica(async () => { await q('UPDATE public.hypotheses SET updated_at = clock_timestamp() - make_interval(mins => (random() * 100000)::int) WHERE user_id = $1', [P]); });
        await owner();
        // Statistics as autovacuum keeps them in service (a fixture of thousands of rows inserted in one transaction is otherwise
        // planned as one row - the stale-statistics plan is reported in the record, not measured as the read's cost).
        const analyze = async () => { await owner(); for (const t of ['hypotheses', 'reading_retrieval_terms', 'thread_reading_bindings', 'hypothesis_reading_relationships', 'reading_embeddings', 'memories']) await q(`ANALYZE public.${t}`); };
        await analyze();
        const probe = (dims) => Array.from({ length: dims }, (_, i) => Math.sin(i + 1));
        const perTotal = { lexical: await timed(5, () => read(P, conv.session, ['قهوه', 'شغل'])) };
        // RE-ANCHORED by CTKL-01 (0216): 768 alone where 0216 is applied (replaces 512 / 768 / 1536 there).
        for (const dims of oneConfiguration ? [768] : [512, 768, 1536]) {
          await owner();
          await q(`INSERT INTO public.reading_embeddings (hypothesis_id, user_id, embedding_model, dimensions, text_format, content_sha256, embedding)
                   SELECT h.id, h.user_id, $2, $3, 1, public.reading_embedding_sha256_v1(h.statement),
                          ARRAY(SELECT (random() - 0.5)::real FROM generate_series(1, $3) WHERE h.id IS NOT NULL)
                     FROM public.hypotheses h WHERE h.user_id = $1`, [P, MODEL, dims]);
          await analyze();
          perTotal[`meaning${dims}`] = await timed(5, () => read(P, conv.session, ['قهوه', 'شغل'], { embedding: probe(dims), dims, floor: -1 }));
          perTotal[`storageBytes${dims}`] = Number(await scalar('SELECT sum(pg_column_size(embedding))::bigint AS n FROM public.reading_embeddings WHERE user_id = $1 AND dimensions = $2', [P, dims]));
        }
        const full = await read(P, conv.session, ['قهوه', 'شغل'], { embedding: probe(D), dims: D, floor: -1 }); // RE-ANCHORED (0216): D replaces 512
        perTotal.rows = full.length;
        perTotal.doorRows = Object.fromEntries(RANKS.map((rank) => [rank, ids(full, rank).length]));
        assert.ok(RANKS.every((rank) => perTotal.doorRows[rank] <= DOOR), 'no door exceeds its bound');
        assert.ok(full.length <= RANKS.length * DOOR, 'the union is at most six doors of 64');
        assert.equal(perTotal.doorRows.meaning_rank, DOOR, 'with the floor at -1 the meaning door fills its bound (saturated, visible to the caller)');
        results[total] = perTotal;
      }
      evidence.accumulation = results;
    });
  } finally {
    await q('ROLLBACK');
    await owner();
  }
}

runVerifier('0215', async (setStage) => {
  await rt.client.connect();
  await q("SET lock_timeout = '10s'");
  await q("SET statement_timeout = '300s'");
  await detectChain();
  const report = createScenarioReport('0215', { query: q, restore: () => owner() });
  setStage('catalogue');
  await verifyCatalogue(report);
  setStage('behaviour');
  await verifyBehaviour(report);
  report.print();
  console.log(`0215 EVIDENCE ${JSON.stringify(evidence)}`);
  report.assertAllPassed();
}, () => rt.client.end().catch(() => undefined));
