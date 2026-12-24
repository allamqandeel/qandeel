// CROSS-TOPIC-KNOWLEDGE-LINKS-01 (RECOVERY-01 Task 6) - verification of migration 0218: get_my_reading_context_v4, the
// rank-only meaning door (no similarity floor; the Product Owner forbids a universal threshold) and the read whose plan
// does not depend on row estimates (F-3). 0218 is written against reading_embedding_similarity_v1 alone, so this
// verifier runs on either index storage and says which one it found: pgvector's extensions.vector(768) (0216 applied:
// API CI) or 0214's real[] with its exact SQL cosine (a chain without 0216). Synthetic data only: every vector below is
// built by hand or by a seeded pseudo-random generator; no provider is called.
//
//   R0  catalogue: v4's owner, definer posture, volatility and empty search_path; v3's columns exactly; a body that ranks
//       by the similarity function, keeps the first p_meaning_limit and names no floor and no storage-specific operator;
//       v4 reaches authenticated only, v3 no role at all (retired), PUBLIC neither
//   R1  validation: p_meaning_limit is 1..64, required exactly when a query embedding is given
//   R2  top-k, hand-built vectors: for every k the meaning door returns exactly the k nearest current Readings by exact
//       cosine (computed here, in JS), ties by id; k beyond the person's vectors returns them all
//   R3  top-k, seeded pseudo-random 768-d vectors: the same, on a fixture whose cosine gaps exceed the float4 bound; a
//       larger k delivers more candidates (k = 1, 3, 8, ... - no value of k is the policy)
//   R4  k = 1 returns ONE Reading (k = 3, 6: three, six) even for an unrelated query (a seeded random direction; a direction orthogonal to every
//       Reading - all similarities 0 - returns the smallest id); never a non-current Reading, never another person's
//   R5  identical results: v4 returns exactly what v3 returns (v3 called as its owner under the person's claims) - every
//       lexical profile, and with a query v4 at limit L equals v3 at floor -1 and door limit L; a smaller k is v3's prefix
//   R6  F-3 at 5,000 and 20,000 Readings (768-d vectors for each): STALE statistics (analyzed before the person existed),
//       then ANALYZE. Every read is timed; the lexical read on every storage, and the full read on pgvector's storage,
//       is bound by the reply's foreground wait budget (5,000 ms, QIR_NON_HI_FOREGROUND_WAIT_BUDGET_MS - a resource limit,
//       beyond which the reply proceeds without the context); v3 measured once beside it for contrast (capped at 60 s).
//       On pgvector's storage the cost of ranking through the similarity function is measured against pgvector's
//       operator written directly (the trade-off of a storage-agnostic 0218). Printed as 0218 EVIDENCE.
import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import process from 'node:process';
import { createPersonalReplayRuntime, runVerifier } from './replay-personal-verifier-support.mjs';
import { createScenarioReport } from './verifier-scenarios.mjs';
import { attributeFixtureSelf } from './verifier-memory-subject-fixture.mjs';
import { SUPPLY_READ_PROBE, readV4AsPerson } from './reading-context-supply-0227.mjs';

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

const CONTEXT4 = 'public.get_my_reading_context_v4(uuid,text[],real[],text,integer,integer,integer)';
const CONTEXT3 = 'public.get_my_reading_context_v3(uuid,text[],real[],text,integer,real,integer)';
const RECORD = 'public.server_record_reading_embeddings_v1(uuid,text,integer,jsonb)';
const MODEL = 'text-embedding-3-small';
const DIMS = 768;
const DOOR = 64;
const RANKS = ['recent_rank', 'topic_rank', 'evidence_terms_rank', 'reading_terms_rank', 'meaning_rank', 'related_rank'];
/** The reply's foreground wait budget for a non-HI source (REPLY_KNOWLEDGE_WAIT_MS, apps/api/src/conversation/personal-reply-request.service.ts). */
const FOREGROUND_WAIT_BUDGET_MS = 5000;
/** pgvector accumulates cosine in float4: |error| <= ~dims x float4 epsilon (768 x 6e-8 ~ 4.6e-5). A fixture is unambiguous when its gaps exceed twice this. */
const FLOAT4_COSINE_BOUND = 5e-5;
const ACTIVE_STATUSES = "('CANDIDATE', 'ACTIVE', 'SUPPORTED', 'MIXED', 'WEAK', 'REOPENED')";

const bare = (fn) => fn.replace(/\(.*$/u, '');
const sha256 = (text) => createHash('sha256').update(text, 'utf8').digest('hex');
const scopeOf = (session) => `CONVERSATION_SESSION:${session}`;
const scalar = async (sql, values = []) => { await owner(); return Object.values((await rows(sql, values))[0])[0]; };
/** A synthetic vector: zero everywhere except the given coordinates. */
const vec = (weights) => { const v = new Array(DIMS).fill(0); for (const [i, w] of Object.entries(weights)) v[Number(i)] = w; return v; };
/** A seeded pseudo-random generator (mulberry32): the same vectors on every run. */
function prng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const randomVector = (next) => Array.from({ length: DIMS }, () => next() - 0.5);
const unit = (v) => { const n = Math.hypot(...v); return v.map((x) => x / n); };
const mix = (a, b, w) => unit(a.map((x, i) => x + w * b[i]));
/** float4 rounding, as PostgreSQL stores a real. */
const f4 = (v) => Array.from(new Float32Array(v));
/** Exact cosine in double precision over the float4 values actually stored. */
const cosine = (a, b) => { const [x, y] = [f4(a), f4(b)]; let d = 0; let na = 0; let nb = 0; for (let i = 0; i < x.length; i += 1) { d += x[i] * y[i]; na += x[i] * x[i]; nb += y[i] * y[i]; } return d / Math.sqrt(na * nb); };
/** PostgreSQL orders uuids bytewise: the lowercase hex text order. */
const byId = (x, y) => (x < y ? -1 : x > y ? 1 : 0);
/** The k nearest by exact cosine (JS), ties by id - the meaning door's contract. */
const topK = (query, fixture, k) => fixture.map((x) => ({ id: x.id, s: cosine(query, x.v) }))
  .sort((a, b) => (b.s - a.s) || byId(a.id, b.id)).slice(0, k).map((x) => x.id);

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
  [id, user, statement ?? `verifier-0218 statement (${id.slice(-4)}).`, scope, status, supporting]);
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
async function setStatus(ids, status) {
  await rt.asReplica(async () => { await q('UPDATE public.hypotheses SET status = $2 WHERE id = ANY($1)', [ids, status]); });
  await nextTransaction();
}
async function revisedDaysAgo(ids, days) {
  await rt.asReplica(async () => { await q('UPDATE public.hypotheses SET updated_at = clock_timestamp() - make_interval(days => $2) WHERE id = ANY($1)', [ids, days]); });
  await owner();
}
async function startedDaysAgo(session, days) {
  await rt.asReplica(async () => { await q('UPDATE public.conversation_sessions SET created_at = clock_timestamp() - make_interval(days => $2) WHERE id = $1', [session, days]); });
  await owner();
}
/** A Thread established in `session` at `unit` (the 0215 fixture). */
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
  await q("INSERT INTO public.post_response_intelligence_executions (id, event_id, user_id, session_id, source_turn_id, event_version, processing_path, safety_disposition, state, current_stage) VALUES ($1, $2, $3, $4, $5, '2.0', 'FAST', 'ALLOW', 'RUNNING', 'VERIFIER_0218')",
    [id, randomUUID(), user, session, turn]);
  return id;
}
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
/** A vector through the writer (service_role), for a Reading whose embedding text is its statement (no keys here). */
async function embed(user, id, embedding) {
  await owner();
  const [{ statement }] = await rows('SELECT statement FROM public.hypotheses WHERE id = $1', [id]);
  await asRole('service_role');
  const [{ n }] = await rows(`SELECT ${bare(RECORD)}($1, $2, $3, $4::jsonb) AS n`,
    [user, MODEL, DIMS, JSON.stringify([{ hypothesisId: id, contentSha256: sha256(statement), embedding }])]);
  await owner();
  assert.equal(n, 1, 'the vector is written');
}
// D-CTKL-05: v4 returns the conversation's start INSTANT where v3 returned its UTC day; for the row-for-row comparisons
// both are reduced to that UTC day (conversation_day), so 'v4 equals v3' still means every other column is identical.
const pad = (n) => String(n).padStart(2, '0');
const utcDayOfInstant = (v) => (v === null ? null : new Date(v).toISOString().slice(0, 10));
const dayOfDate = (v) => (v === null ? null : v instanceof Date ? `${v.getFullYear()}-${pad(v.getMonth() + 1)}-${pad(v.getDate())}` : String(v).slice(0, 10));
const withDay = (list, column, toDay) => list.map(({ [column]: value, ...rest }) => ({ ...rest, conversation_day: toDay(value) }));
// RE-ANCHORED by CROSS-TOPIC-KNOWLEDGE-LINKS-01 (0227, Task 6 workstream C), openly: 0227 retires v4 from every client role
// (v5 replaces it for the person). Where 0227 is applied (detected once, SUPPLY_READ_PROBE) v4 is called by its owner under
// the person's own claims - the same rows - and R0 expects authenticated to hold v4 no longer. Nothing else changes.
let v4Retired = false;
let callV4 = (who, fn, args) => rt.call(who, fn, args);
/** The read v4 as the person (authenticated, their own claims; RE-ANCHORED (0227): by its owner under them once retired). */
const read = async (who, session, terms = null, { embedding = null, k = null, limit = DOOR } = {}) =>
  withDay(await callV4(who, CONTEXT4, [session, terms, embedding, embedding ? MODEL : null, embedding ? DIMS : null, embedding ? (k ?? DOOR) : null, limit]), 'conversation_started_at', utcDayOfInstant);
/** The retired read v3, by its owner under the person's claims (no role holds it any more). */
async function readV3(who, session, terms = null, { embedding = null, floor = null, limit = DOOR } = {}) {
  await asRole('postgres', who);
  const out = await rows(`SELECT * FROM ${bare(CONTEXT3)}($1, $2, $3, $4, $5, $6, $7)`, [session, terms, embedding, embedding ? MODEL : null, embedding ? DIMS : null, floor, limit]);
  await owner();
  return withDay(out, 'conversation_started_on', dayOfDate);
}
const ids = (list, rank) => list.filter((r) => r[rank] !== null).sort((x, y) => x[rank] - y[rank]).map((r) => r.id);
const meant = async (who, session, query, k) => ids(await read(who, session, null, { embedding: query, k }), 'meaning_rank');
/** The plan's row estimate for a query (EXPLAIN, not executed). */
async function estimate(sql, values) {
  await owner();
  const [plan] = await rows(`EXPLAIN (FORMAT JSON) ${sql}`, values);
  return plan['QUERY PLAN'][0].Plan['Plan Rows'];
}
async function storage() {
  await owner();
  const [s] = await rows(`SELECT format_type(a.atttypid, a.atttypmod) AS column_type,
                                 (SELECT x.extversion FROM pg_extension x WHERE x.extname = 'vector') AS pgvector
                            FROM pg_attribute a WHERE a.attrelid = 'public.reading_embeddings'::regclass AND a.attname = 'embedding'`);
  return { columnType: s.column_type, pgvector: s.pgvector, isPgvector: s.pgvector !== null && s.column_type === 'extensions.vector(768)' };
}

// ------------------------------------------------------------------ R0 catalogue
async function verifyCatalogue(report) {
  await report.section('R0 v4: owner, definer, STABLE, empty search_path; v3\'s columns; rank-only storage-agnostic body; authenticated only; v3 retired from every role', async () => {
    evidence.storage = await storage();
    const [p] = await rows(`SELECT pg_get_userbyid(proowner) AS owner, prosecdef AS definer, provolatile AS volatility, proconfig AS config, prosrc AS body,
                                   pg_get_function_result(oid) AS result FROM pg_proc WHERE oid = $1::regprocedure`, [CONTEXT4]);
    assert.deepEqual([p.owner, p.definer, p.volatility, p.config], ['postgres', true, 's', ['search_path=""']]);
    // D-CTKL-05: v4 returns v3's columns exactly, except the conversation's day becomes its start instant (read in the
    // person's zone by the API); nothing else differs.
    const v3Result = await scalar('SELECT pg_get_function_result($1::regprocedure) AS r', [CONTEXT3]);
    assert.ok(v3Result.includes('conversation_started_on date'), 'v3 returns the conversation day');
    assert.equal(p.result, v3Result.replace('conversation_started_on date', 'conversation_started_at timestamp with time zone'),
      'v4 returns v3\'s columns exactly, the conversation day replaced by its start instant');
    assert.ok(!/similar|cosine|score|distance/iu.test(p.result), 'no similarity is returned');
    assert.equal(p.body.split('public.reading_embedding_similarity_v1(e.embedding, p_query_embedding)').length - 1, 1, 'one similarity call, on the stored vector');
    assert.match(p.body, /ORDER BY sc\.similarity DESC, cur\.id LIMIT p_meaning_limit/u, 'ranked, ties by id, the first p_meaning_limit kept');
    assert.doesNotMatch(p.body, /min_similarity|>=\s*p_meaning|extensions\.|<=>/iu, 'no floor, no storage-specific operator or type');
    await owner();
    for (const role of ['anon', 'authenticated', 'service_role', 'qandeel_replay_media']) {
      if (!(await scalar('SELECT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = $1) AS e', [role]))) continue;
      assert.equal(await scalar("SELECT has_function_privilege($1, $2, 'EXECUTE') AS ok", [role, CONTEXT4]), role === 'authenticated' && !v4Retired, `${role} on v4`);
      assert.equal(await scalar("SELECT has_function_privilege($1, $2, 'EXECUTE') AS ok", [role, CONTEXT3]), false, `${role} on the retired v3`);
    }
    for (const fn of [CONTEXT4, CONTEXT3]) assert.equal(await scalar("SELECT has_function_privilege('public', $1, 'EXECUTE') AS ok", [fn]), false, `PUBLIC on ${fn}`);
  });
}

// ------------------------------------------------------------------ R1..R6 behaviour (one transaction, rolled back)
async function verifyBehaviour(report) {
  const { isPgvector } = await storage();
  await owner();
  await q('BEGIN');
  try {
    await report.isolated('R1 validation: p_meaning_limit is 1..64, required exactly with a query embedding', async () => {
      const A = await human();
      const conv = await rt.provisionConversation(A, { turns: 1, unitsPerTurn: 1 });
      await owner();
      const query = unit(randomVector(prng(1)));
      const call = (embedding, k) => callV4(A, CONTEXT4, [conv.session, null, embedding, embedding ? MODEL : null, embedding ? DIMS : null, k, DOOR]);
      for (const k of [0, -1, 65, 1000]) await refused(() => call(query, k), ['22023'], /READING_CONTEXT_REQUEST_INVALID/u);
      await refused(() => call(query, null), ['22023'], /READING_CONTEXT_REQUEST_INVALID/u);
      await refused(() => call(null, 5), ['22023'], /READING_CONTEXT_REQUEST_INVALID/u);
      for (const k of [1, 64]) assert.ok(Array.isArray(await call(query, k)), `k = ${k} is accepted`);
      assert.ok(Array.isArray(await call(null, null)), 'no query, no limit: the door is closed');
    });

    await report.isolated('R2 top-k, hand-built vectors: exactly the k nearest current Readings by exact cosine, ties by id; k beyond the vectors returns them all', async () => {
      const A = await human();
      const conv = await rt.provisionConversation(A, { turns: 1, unitsPerTurn: 1 });
      await owner();
      await startedDaysAgo(conv.session, 0);
      // cosines to the query e0: 1, 0.8, 0.6, 0 (twice: a tie, by id), -0.6, -1.
      const shapes = [vec({ 0: 1 }), vec({ 0: 4, 1: 3 }), vec({ 0: 3, 1: 4 }), vec({ 2: 1 }), vec({ 3: 2 }), vec({ 0: -3, 4: 4 }), vec({ 0: -5 })];
      const fixture = [];
      for (const v of shapes) { const id = await reading(A, scopeOf(conv.session)); await embed(A, id, v); fixture.push({ id, v }); }
      await revisedDaysAgo(fixture.map((x) => x.id), 400);
      await nextTransaction();
      const query = vec({ 0: 1 });
      for (const k of [1, 2, 3, 4, 5, 7, 64]) {
        assert.deepEqual(await meant(A, conv.session, query, k), topK(query, fixture, k), `k = ${k}`);
      }
      const [tieA, tieB] = [fixture[3].id, fixture[4].id].sort(byId);
      assert.deepEqual((await meant(A, conv.session, query, 5)).slice(3), [tieA, tieB], 'equal similarities are ordered by id');
      const out = await read(A, conv.session, null, { embedding: query, k: 3 });
      for (const row of out.filter((x) => x.meaning_rank !== null)) assert.equal(row.selection, 'MEANING');
    });

    await report.isolated('R3 top-k, seeded pseudo-random 768-d vectors: exactly the JS exact-cosine top-k for every k', async () => {
      const A = await human();
      const conv = await rt.provisionConversation(A, { turns: 1, unitsPerTurn: 1 });
      await owner();
      await startedDaysAgo(conv.session, 0);
      const next = prng(218);
      const query = unit(randomVector(next));
      const fixture = [];
      for (let i = 0; i < 40; i += 1) {
        const v = i % 4 === 0 ? mix(query, randomVector(next), 1 + i / 10) : unit(randomVector(next));
        const id = await reading(A, scopeOf(conv.session));
        await embed(A, id, v);
        fixture.push({ id, v });
      }
      await revisedDaysAgo(fixture.map((x) => x.id), 400);
      await nextTransaction();
      const sims = fixture.map((x) => cosine(query, x.v)).sort((a, b) => b - a);
      const minGap = Math.min(...sims.slice(1).map((s, i) => sims[i] - s));
      assert.ok(minGap > 2 * FLOAT4_COSINE_BOUND, `the fixture is unambiguous at float4 precision (smallest gap ${minGap})`);
      const delivered = [];
      for (const k of [1, 2, 3, 7, 8, 10, 39, 40, 64]) {
        const got = await meant(A, conv.session, query, k);
        assert.deepEqual(got, topK(query, fixture, k), `k = ${k}`);
        delivered.push(got.length);
      }
      // No k is the policy: a larger k delivers more candidates (each smaller k's answer is the larger one's prefix), up to the person's vectors.
      assert.deepEqual(delivered, [1, 2, 3, 7, 8, 10, 39, 40, 40]);
      for (const seed of [7, 8, 9]) {
        const other = unit(randomVector(prng(seed)));
        const s2 = fixture.map((x) => cosine(other, x.v)).sort((a, b) => b - a);
        if (Math.min(...s2.slice(0, 11).slice(1).map((s, i) => s2[i] - s)) <= 2 * FLOAT4_COSINE_BOUND) continue;
        assert.deepEqual(await meant(A, conv.session, other, 10), topK(other, fixture, 10), `query seed ${seed}, k = 10`);
      }
      evidence.topK = { readings: fixture.length, minGap: Number(minGap.toFixed(6)), top: sims.slice(0, 5).map((s) => Number(s.toFixed(4))) };
    });

    await report.isolated('R4 k = 1 returns one Reading for an unrelated query; orthogonal query -> the smallest id; never a non-current Reading or another person\'s', async () => {
      const A = await human();
      const B = await human();
      const conv = await rt.provisionConversation(A, { turns: 1, unitsPerTurn: 1 });
      await owner();
      await startedDaysAgo(conv.session, 0);
      const next = prng(4);
      const topic = unit(randomVector(next));
      const fixture = [];
      for (let i = 0; i < 6; i += 1) {
        const v = vec(Object.fromEntries(Array.from({ length: 8 }, (_, j) => [j, next() - 0.5])));
        const id = await reading(A, scopeOf(conv.session));
        await embed(A, id, v);
        fixture.push({ id, v });
      }
      await revisedDaysAgo(fixture.map((x) => x.id), 400);
      await nextTransaction();
      const unrelated = unit(randomVector(prng(999)));
      const best = await meant(A, conv.session, unrelated, 1);
      assert.equal(best.length, 1, 'one Reading, however unrelated (no floor)');
      for (const k of [3, 6]) assert.deepEqual(await meant(A, conv.session, unrelated, k), topK(unrelated, fixture, k), `unrelated query, k = ${k}: k Readings`);
      assert.deepEqual(best, topK(unrelated, fixture, 1), 'the nearest one');
      evidence.unrelatedBest = Number(cosine(unrelated, fixture.find((x) => x.id === best[0]).v).toFixed(4));
      const orthogonal = vec({ 700: 1 });
      assert.deepEqual(await meant(A, conv.session, orthogonal, 1), [fixture.map((x) => x.id).sort(byId)[0]], 'all similarities 0: the smallest id');
      // A non-current nearest Reading is skipped; k = 1 then returns the next one.
      const near = topK(topic, fixture, 2);
      await setStatus([near[0]], 'RETIRED');
      assert.deepEqual(await meant(A, conv.session, topic, 1), [near[1]], 'a retired Reading is never a candidate');
      await setStatus([near[0]], 'REOPENED');
      assert.deepEqual(await meant(A, conv.session, topic, 1), [near[0]], 'reopened: back');
      // Another person's identical vector, the nearest possible, is never a candidate.
      const theirs = await reading(B, 'verifier-0218 theirs');
      await embed(B, theirs, topic);
      await nextTransaction();
      assert.deepEqual(await meant(A, conv.session, topic, 1), [near[0]], 'never another person\'s Reading');
    });

    await report.isolated('R5 identical results: v4 equals v3 on every lexical profile; with a query, v4 at k = L equals v3 at floor -1, door L; a smaller k is v3\'s prefix', async () => {
      const A = await human();
      const B = await human();
      const conv = await rt.provisionConversation(A, { turns: 1, unitsPerTurn: 1 });
      await owner();
      await startedDaysAgo(conv.session, 1);
      const X = await thread(A, conv.session, conv.units[0], 'الشغل');
      const m = await memory(A, 'بشرب قهوة قبل الشغل', 'قهوه');
      const next = prng(55);
      const topic = unit(randomVector(next));
      const meaningIds = [];
      for (let i = 0; i < 12; i += 1) {
        const id = await reading(A, scopeOf(conv.session), { statement: `verifier-0218 meaning ${i}.` });
        await embed(A, id, mix(topic, randomVector(next), 0.5 + i / 4));
        meaningIds.push(id);
      }
      const termed = await reading(A, scopeOf(conv.session), { supporting: [`memory:${m}`] });
      const indexed = await reading(A, scopeOf(conv.session));
      await indexTerms(A, indexed, ['قهوه']);
      const crowd = [];
      for (let i = 0; i < 12; i += 1) crowd.push(await reading(A, scopeOf(conv.session), { statement: `verifier-0218 topic ${i}.` }));
      await bindAll(A, conv.session, conv.units[0], X, crowd);
      const exec = await execution(A, conv.session, conv.units[0].turn);
      const relatedForward = await reading(A, 'verifier-0218 related');
      const relatedBackward = await reading(A, 'verifier-0218 related');
      await relate(A, indexed, [relatedForward], exec, conv.units[0].turn);
      await relate(A, relatedBackward, [meaningIds[0]], exec, conv.units[0].turn);
      const retired = await reading(A, scopeOf(conv.session), { status: 'RETIRED' });
      await embed(A, retired, topic);
      const theirs = await reading(B, 'verifier-0218 theirs');
      await embed(B, theirs, topic);
      await revisedDaysAgo([...meaningIds, termed, indexed, relatedForward, relatedBackward], 40);
      await revisedDaysAgo(crowd.slice(0, 6), 0);
      await nextTransaction();
      const query = mix(topic, randomVector(next), 0.3);
      for (const [terms, limit] of [[null, DOOR], [['قهوه', 'شغل'], DOOR], [['قهوه'], 5], [['شغل', 'قهوه', 'غير'], 1]]) {
        const now = await read(A, conv.session, terms, { limit });
        assert.ok(now.length > 0);
        assert.deepEqual(now, await readV3(A, conv.session, terms, { limit }), `lexical ${JSON.stringify([terms, limit])}`);
      }
      for (const [terms, limit] of [[['قهوه'], DOOR], [null, DOOR], [['قهوه'], 5], [null, 3]]) {
        assert.deepEqual(await read(A, conv.session, terms, { embedding: query, k: limit, limit }),
          await readV3(A, conv.session, terms, { embedding: query, floor: -1, limit }), `with a query ${JSON.stringify([terms, limit])}`);
      }
      const v3Meaning = ids(await readV3(A, conv.session, ['قهوه'], { embedding: query, floor: -1 }), 'meaning_rank');
      for (const k of [1, 4]) assert.deepEqual(ids(await read(A, conv.session, ['قهوه'], { embedding: query, k }), 'meaning_rank'), v3Meaning.slice(0, k), `k = ${k}: v3's prefix`);
      const full = await read(A, conv.session, ['قهوه'], { embedding: query });
      for (const rank of RANKS) assert.ok(ids(full, rank).length > 0, `the fixture opens the ${rank} door`);
      await refused(() => read(B, conv.session, null, { embedding: query, k: 3 }), ['42501'], /FORBIDDEN/u);
      await refused(async () => { await asRole('anon'); await rows(`SELECT * FROM ${bare(CONTEXT4)}($1, NULL, NULL, NULL, NULL, NULL, 64)`, [conv.session]); }, ['42501'], /permission denied/u);
      await refused(async () => { await asRole('service_role'); await rows(`SELECT * FROM ${bare(CONTEXT4)}($1, NULL, NULL, NULL, NULL, NULL, 64)`, [conv.session]); }, ['42501'], /permission denied/u);
      await refused(async () => { await asRole('authenticated', A); await rows(`SELECT * FROM ${bare(CONTEXT3)}($1, NULL, NULL, NULL, NULL, NULL, 64)`, [conv.session]); }, ['42501'], /permission denied/u);
    });

    for (const total of [5000, 20000]) {
      await report.isolated(`R6 F-3 at ${total.toLocaleString('en-US')} Readings: stale statistics, then ANALYZE; within the foreground budget; equal to v3`, async () => {
        const tables = ['hypotheses', 'reading_retrieval_terms', 'thread_reading_bindings', 'hypothesis_reading_relationships', 'reading_embeddings', 'memories', 'memory_retrieval_terms'];
        const analyze = async () => { await owner(); for (const t of tables) await q(`ANALYZE public.${t}`); };
        // Statistics first, while the person does not exist: every estimate for them is now stale (F-3's fresh-table case).
        await analyze();
        const P = await human();
        const conv = await rt.provisionConversation(P, { turns: 1, unitsPerTurn: 1 });
        await owner();
        await startedDaysAgo(conv.session, 0);
        const X = await thread(P, conv.session, conv.units[0], 'الشغل');
        const m = await memory(P, 'بشرب قهوة قبل الشغل', 'قهوه');
        // The accumulated Readings are a synthetic fixture: written as the replica (no per-row capture triggers - the
        // historical capture of a Reading is not what this measures, and under stale statistics it dominates the setup).
        await rt.asReplica(async () => {
          await q(`INSERT INTO public.hypotheses (id, user_id, statement, type, domain, scope, origin, status, version, supporting_evidence_ids, contradicting_evidence_ids, assumptions)
                   SELECT gen_random_uuid(), $1, 'verifier-0218 accumulation ' || g, 'BEHAVIORAL', 'WORK', 'verifier-0218 accumulation', 'SYSTEM_GENERATED',
                          CASE WHEN g % 50 = 0 THEN 'RETIRED' ELSE 'ACTIVE' END, 1,
                          CASE WHEN g % 10 = 0 THEN ARRAY['memory:' || $3::text] ELSE '{}' END, '{}', ARRAY['x']
                     FROM generate_series(1, $2) g`, [P, total, m]);
        });
        await owner();
        const all = (await rows("SELECT id FROM public.hypotheses WHERE user_id = $1 AND scope = 'verifier-0218 accumulation' ORDER BY id", [P])).map((r) => r.id);
        await bindAll(P, conv.session, conv.units[0], X, all.filter((_, i) => i % 7 === 0));
        await q("INSERT INTO public.reading_retrieval_terms (hypothesis_id, user_id, term) SELECT x, $1, 'شغل' FROM unnest($2::uuid[]) x", [P, all.filter((_, i) => i % 5 === 0)]);
        const exec = await execution(P, conv.session, conv.units[0].turn);
        await rt.asReplica(async () => {
          await q(`INSERT INTO public.hypothesis_reading_relationships (hypothesis_id, user_id, related_hypothesis_ids, execution_id, source_turn_id)
                   SELECT a, $1, ARRAY[b], $2, $3 FROM unnest($4::uuid[], $5::uuid[]) AS z(a, b)`,
          [P, exec, conv.units[0].turn, all.filter((_, i) => i % 7 === 0).slice(0, 100), all.filter((_, i) => i % 7 === 3).slice(0, 100)]);
          await q('UPDATE public.hypotheses SET updated_at = clock_timestamp() - make_interval(mins => (random() * 100000)::int) WHERE user_id = $1', [P]);
        });
        await owner();
        // One 768-d vector per Reading (seeded in SQL), in whatever type the index stores (real[] is assigned to it).
        await q('SELECT setseed(0.218)');
        await q(`INSERT INTO public.reading_embeddings (hypothesis_id, user_id, embedding_model, dimensions, text_format, content_sha256, embedding)
                 SELECT h.id, h.user_id, $2, $3, 1, public.reading_embedding_sha256_v1(h.statement),
                        ARRAY(SELECT (random() - 0.5)::real FROM generate_series(1, $3) WHERE h.id IS NOT NULL)
                   FROM public.hypotheses h WHERE h.user_id = $1`, [P, MODEL, DIMS]);
        const probe = unit(Array.from({ length: DIMS }, (_, i) => Math.sin(i + 1)));
        const actual = Number(await scalar(`SELECT count(*) AS n FROM public.hypotheses WHERE user_id = $1 AND status IN ${ACTIVE_STATUSES}`, [P]));
        const perPhase = {};
        for (const phase of ['stale', 'analyzed']) {
          if (phase === 'analyzed') await analyze();
          await nextTransaction();
          const estimates = {
            readings: await estimate(`SELECT 1 FROM public.hypotheses WHERE user_id = $1 AND status IN ${ACTIVE_STATUSES}`, [P]),
            vectors: await estimate("SELECT 1 FROM public.reading_embeddings WHERE user_id = $1 AND embedding_model = 'text-embedding-3-small' AND dimensions = 768 AND text_format = 1", [P]),
          };
          if (phase === 'stale') assert.ok(estimates.readings * 4 < actual, `the experiment is real: the stale estimate (${estimates.readings}) is far below the ${actual} Readings`);
          const full = () => read(P, conv.session, ['قهوه', 'شغل'], { embedding: probe, k: DOOR });
          const result = {
            estimates,
            lexical: await timed(5, () => read(P, conv.session, ['قهوه', 'شغل'])),
            allDoors: await timed(5, full),
          };
          // v3 (0215's body), once, for contrast (capped: a quadratic plan is reported, not waited for).
          await q('SAVEPOINT reference');
          await q("SET LOCAL statement_timeout = '60s'");
          const t0 = performance.now();
          let reference = null;
          try {
            reference = await readV3(P, conv.session, ['قهوه', 'شغل'], { embedding: probe, floor: -1 });
            result.v3Ms = Number((performance.now() - t0).toFixed(2));
            await q('RELEASE SAVEPOINT reference');
          } catch (error) {
            await q('ROLLBACK TO SAVEPOINT reference');
            await owner();
            result.v3Ms = `not finished in 60 s (${error.code})`;
          }
          await q("SET LOCAL statement_timeout = '300s'");
          const rowsNow = await full();
          if (reference) assert.deepEqual(rowsNow, reference, `${phase}: v4 returns exactly v3's rows`);
          assert.ok(result.lexical.max <= FOREGROUND_WAIT_BUDGET_MS, `${phase}: the lexical read within the foreground wait budget (${result.lexical.max} ms)`);
          // The full read's cost is the storage's (a per-owner exact scan): bound on pgvector's storage, reported on 0214's SQL cosine.
          if (isPgvector) assert.ok(result.allDoors.max <= FOREGROUND_WAIT_BUDGET_MS, `${phase}: the full read within the foreground wait budget (${result.allDoors.max} ms)`);
          const doorRows = Object.fromEntries(RANKS.map((rank) => [rank, ids(rowsNow, rank).length]));
          assert.ok(RANKS.every((rank) => doorRows[rank] <= DOOR) && rowsNow.length <= RANKS.length * DOOR, 'every door within its bound');
          assert.equal(doorRows.meaning_rank, DOOR, 'k = 64: the meaning door returns 64');
          result.rows = rowsNow.length;
          result.doorRows = doorRows;
          perPhase[phase] = result;
        }
        if (isPgvector) {
          // The trade-off of a storage-agnostic 0218, measured: ranking through the similarity function versus pgvector's
          // operator written directly, over this person's vectors (the same top 64, ties by id).
          const where = 'FROM public.reading_embeddings e WHERE e.user_id = $1 AND e.embedding_model = $2 AND e.dimensions = $3 AND e.text_format = 1';
          const viaFunction = `SELECT e.hypothesis_id ${where} ORDER BY public.reading_embedding_similarity_v1(e.embedding, $4::real[]) DESC, e.hypothesis_id LIMIT 64`;
          const viaOperator = `SELECT e.hypothesis_id ${where} ORDER BY e.embedding OPERATOR(extensions.<=>) $4::real[]::extensions.vector, e.hypothesis_id LIMIT 64`;
          const args = [P, MODEL, DIMS, probe];
          assert.deepEqual(await rows(viaFunction, args), await rows(viaOperator, args), 'the same ranking either way');
          perPhase.rankingCost = { viaFunction: await timed(5, () => rows(viaFunction, args)), viaOperator: await timed(5, () => rows(viaOperator, args)) };
        }
        perPhase.readings = actual;
        evidence[`accumulation${total}`] = perPhase;
      });
    }
  } finally {
    await q('ROLLBACK');
    await owner();
  }
}

runVerifier('0218', async (setStage) => {
  await rt.client.connect();
  await q("SET lock_timeout = '10s'");
  await q("SET statement_timeout = '300s'");
  const report = createScenarioReport('0218', { query: q, restore: () => owner() });
  v4Retired = (await rows(SUPPLY_READ_PROBE))[0].v5;
  callV4 = readV4AsPerson(rt, v4Retired);
  setStage('catalogue');
  await verifyCatalogue(report);
  setStage('behaviour');
  await verifyBehaviour(report);
  report.print();
  console.log(`0218 EVIDENCE ${JSON.stringify(evidence)}`);
  report.assertAllPassed();
}, () => rt.client.end().catch(() => undefined));
