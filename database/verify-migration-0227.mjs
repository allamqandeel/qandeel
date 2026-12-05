// CROSS-TOPIC-KNOWLEDGE-LINKS-01 (Task 6, workstream C) - verification of migration 0227: get_my_reading_context_v5, whose
// meaning door CONSIDERS the nearest current Readings up to the door bound and OFFERS on its own only its evidence head (a
// margin over the person's own similarity distribution for the turn of at least sqrt(2 ln n)), else the single nearest. No
// fixed k, no absolute floor. Written against reading_embedding_similarity_v1 alone, so it runs on either index storage and
// says which one it found. Synthetic data only: every vector is hand-built or seeded; no provider is called. Every scenario
// runs inside one transaction that is rolled back.
//
//   V0  catalogue: v5's owner, definer posture, volatility and empty search_path; v4's columns exactly plus meaning_margin
//       and meaning_offered; a body with no p_meaning_limit, no floor and no storage-specific operator; v5 reaches
//       authenticated only, v4 no role at all (retired), PUBLIC neither
//   V1  validation: the embedding arguments are all or none; the door bound is 1..64; the seven-argument form is not v5
//   V2  no query: v5 returns exactly v4's rows (v4 called as its owner under the person's claims), the two new columns NULL
//   V3  margins and breadth: each meaning row's margin equals (s - mean) / sd over ALL the person's current scored Readings
//       (computed here, in JS, over the float4 values stored), not over the considered breadth; the ranks are the exact
//       cosine order; the breadth is the door bound (p_door_limit)
//   V4  the evidence head: three Readings near the query among sixty unrelated ones - exactly those three are offered,
//       nothing else reaches the read through the meaning door, whatever the door bound
//   V5  nothing stands out (an unrelated query): exactly ONE Reading - the nearest - is offered; an orthogonal query offers
//       the smallest id; never a non-current Reading (not offered, not in the background), never another person's
//   V6  corroboration: a considered, NOT offered Reading that another door brings is a row with its meaning rank and
//       margin, meaning_offered false, selected by the other door
//   V7  Option R is seeded by OFFERED meaning Readings only: what an offered Reading relates to is RELATED; what a merely
//       considered one relates to is not a row
//   V8  few Readings: n = 1 (no spread: margin NULL, the nearest offered); n = 2 (margins -1 / +1, below sqrt(2 ln 2): the
//       nearest alone)
//   V9  cost: 1,100 and 5,000 Readings, v4 at k = 1 (as its owner) beside v5, timed; printed as 0227 EVIDENCE
//   N1  NEGATIVE CONTROL: every considered Reading enters the union (v4's coupling of breadth and supply) - V4 fails
//   N2  NEGATIVE CONTROL: the background measured over the considered breadth only - V3 fails
//   N3  NEGATIVE CONTROL: Option R seeded by every considered Reading - V7 fails
import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import process from 'node:process';
import { createPersonalReplayRuntime, runVerifier } from './replay-personal-verifier-support.mjs';
import { createScenarioReport } from './verifier-scenarios.mjs';
import { attributeFixtureSelf } from './verifier-memory-subject-fixture.mjs';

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

const CONTEXT5 = 'public.get_my_reading_context_v5(uuid,text[],real[],text,integer,integer)';
const CONTEXT4 = 'public.get_my_reading_context_v4(uuid,text[],real[],text,integer,integer,integer)';
const RECORD = 'public.server_record_reading_embeddings_v1(uuid,text,integer,jsonb)';
const MODEL = 'text-embedding-3-small';
const DIMS = 768;
const DOOR = 64;
/** pgvector accumulates cosine in float4 (|error| <= ~4.6e-5 at 768 dimensions); margins are compared to this tolerance. */
const MARGIN_TOLERANCE = 1e-3;
const normalize = (text) => text.replace(/\r\n/gu, '\n');
const bare = (fn) => fn.replace(/\(.*$/u, '');
const sha256 = (text) => createHash('sha256').update(text, 'utf8').digest('hex');
const scopeOf = (session) => `CONVERSATION_SESSION:${session}`;
const scalar = async (sql, values = []) => { await owner(); return Object.values((await rows(sql, values))[0])[0]; };
const vec = (weights) => { const v = new Array(DIMS).fill(0); for (const [i, w] of Object.entries(weights)) v[Number(i)] = w; return v; };
function prng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const randomVector = (next) => Array.from({ length: DIMS }, () => next() - 0.5);
const unit = (v) => { const n = Math.hypot(...v); return v.map((x) => x / n); };
const mix = (a, b, w) => unit(a.map((x, i) => x + w * b[i]));
const f4 = (v) => Array.from(new Float32Array(v));
const cosine = (a, b) => { const [x, y] = [f4(a), f4(b)]; let d = 0; let na = 0; let nb = 0; for (let i = 0; i < x.length; i += 1) { d += x[i] * y[i]; na += x[i] * x[i]; nb += y[i] * y[i]; } return d / Math.sqrt(na * nb); };
const byId = (x, y) => (x < y ? -1 : x > y ? 1 : 0);

/**
 * The 0227 contract in JS (the oracle): every current Reading scored; centre, population spread and n over ALL of them;
 * the nearest `door` considered, ties by id; margin = (s - centre) / spread; offered when margin >= sqrt(2 ln n), else the
 * nearest alone.
 */
function oracle(query, fixture, door = DOOR) {
  const scored = fixture.map((x) => ({ id: x.id, s: cosine(query, x.v) })).sort((a, b) => (b.s - a.s) || byId(a.id, b.id));
  const n = scored.length;
  const centre = scored.reduce((t, x) => t + x.s, 0) / n;
  const spread = Math.sqrt(scored.reduce((t, x) => t + (x.s - centre) ** 2, 0) / n);
  const bar = n >= 2 ? Math.sqrt(2 * Math.log(n)) : null;
  const considered = scored.slice(0, door).map((x, i) => ({ ...x, rank: i + 1, margin: spread > 0 ? (x.s - centre) / spread : null }));
  const head = considered.filter((x) => x.margin !== null && bar !== null && x.margin >= bar);
  const offered = new Set((head.length ? head : considered.slice(0, 1)).map((x) => x.id));
  return { n, bar, considered: considered.map((x) => ({ ...x, offered: offered.has(x.id) })), offered: [...offered] };
}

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
  [id, user, statement ?? `verifier-0227 statement (${id.slice(-4)}).`, scope, status, supporting]);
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
async function execution(user, session, turn) {
  const id = randomUUID();
  await owner();
  await q("INSERT INTO public.post_response_intelligence_executions (id, event_id, user_id, session_id, source_turn_id, event_version, processing_path, safety_disposition, state, current_stage) VALUES ($1, $2, $3, $4, $5, '2.0', 'FAST', 'ALLOW', 'RUNNING', 'VERIFIER_0227')",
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
async function embed(user, id, embedding) {
  await owner();
  const [{ statement }] = await rows('SELECT statement FROM public.hypotheses WHERE id = $1', [id]);
  await asRole('service_role');
  const [{ n }] = await rows(`SELECT ${bare(RECORD)}($1, $2, $3, $4::jsonb) AS n`,
    [user, MODEL, DIMS, JSON.stringify([{ hypothesisId: id, contentSha256: sha256(statement), embedding }])]);
  await owner();
  assert.equal(n, 1, 'the vector is written');
}
/** The read v5 as the person (authenticated, their own claims). */
const read = (who, session, terms = null, { embedding = null, limit = DOOR } = {}) =>
  rt.call(who, CONTEXT5, [session, terms, embedding, embedding ? MODEL : null, embedding ? DIMS : null, limit]);
/** The retired read v4, by its owner under the person's claims (no role holds it any more). */
async function readV4(who, session, terms = null, { embedding = null, k = null, limit = DOOR } = {}) {
  await asRole('postgres', who);
  const out = await rows(`SELECT * FROM ${bare(CONTEXT4)}($1, $2, $3, $4, $5, $6, $7)`, [session, terms, embedding, embedding ? MODEL : null, embedding ? DIMS : null, embedding ? k : null, limit]);
  await owner();
  return out;
}
const meaningRows = (list) => list.filter((r) => r.meaning_rank !== null).sort((x, y) => x.meaning_rank - y.meaning_rank);
const offeredIds = (list) => meaningRows(list).filter((r) => r.meaning_offered === true).map((r) => r.id);
async function storage() {
  await owner();
  const [s] = await rows(`SELECT format_type(a.atttypid, a.atttypmod) AS column_type,
                                 (SELECT x.extversion FROM pg_extension x WHERE x.extname = 'vector') AS pgvector
                            FROM pg_attribute a WHERE a.attrelid = 'public.reading_embeddings'::regclass AND a.attname = 'embedding'`);
  return { columnType: s.column_type, pgvector: s.pgvector, isPgvector: s.pgvector !== null && s.column_type === 'extensions.vector(768)' };
}
/** A person with one conversation that began today, and Readings with the given vectors (revised long ago: not RECENT). */
async function personWith(vectors, { scope = null } = {}) {
  const A = await human();
  const conv = await rt.provisionConversation(A, { turns: 1, unitsPerTurn: 1 });
  await owner();
  await startedDaysAgo(conv.session, 0);
  const fixture = [];
  for (const v of vectors) { const id = await reading(A, scope ?? scopeOf(conv.session)); await embed(A, id, v); fixture.push({ id, v }); }
  await revisedDaysAgo(fixture.map((x) => x.id), 400);
  await nextTransaction();
  return { A, conv, fixture };
}

// ------------------------------------------------------------------ V0 catalogue
async function verifyCatalogue(report) {
  await report.section('V0 v5: owner, definer, STABLE, empty search_path; v4\'s columns + meaning_margin + meaning_offered; no k, no floor; authenticated only; v4 retired', async () => {
    evidence.storage = await storage();
    const [p] = await rows(`SELECT pg_get_userbyid(proowner) AS owner, prosecdef AS definer, provolatile AS volatility, proconfig AS config, prosrc AS body,
                                   pg_get_function_result(oid) AS result FROM pg_proc WHERE oid = $1::regprocedure`, [CONTEXT5]);
    assert.deepEqual([p.owner, p.definer, p.volatility, p.config], ['postgres', true, 's', ['search_path=""']]);
    const v4Result = await scalar('SELECT pg_get_function_result($1::regprocedure) AS r', [CONTEXT4]);
    assert.equal(p.result, `${v4Result.slice(0, -1)}, meaning_margin double precision, meaning_offered boolean)`, 'v4\'s columns exactly, then the two evidence columns');
    assert.equal(p.body.split('public.reading_embedding_similarity_v1(e.embedding, p_query_embedding)').length - 1, 1, 'one similarity call, on the stored vector');
    assert.match(p.body, /ORDER BY s\.similarity DESC, s\.id LIMIT p_door_limit/u, 'the breadth is the door bound, ties by id');
    assert.match(p.body, /stddev_pop\(s\.similarity\)/u, 'the spread is measured over the scored set');
    assert.match(p.body, /sqrt\(2 \* ln\(count\(\*\)::double precision\)\)/u, 'the bar is the person\'s own sqrt(2 ln n)');
    assert.doesNotMatch(p.body, /p_meaning_limit|min_similarity|extensions\.|<=>/iu, 'no k, no floor, no storage-specific operator or type');
    assert.equal(await scalar("SELECT to_regprocedure('public.get_my_reading_context_v5(uuid,text[],real[],text,integer,integer,integer)') IS NULL AS absent"), true, 'no seven-argument v5');
    for (const role of ['anon', 'authenticated', 'service_role', 'qandeel_replay_media']) {
      if (!(await scalar('SELECT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = $1) AS e', [role]))) continue;
      assert.equal(await scalar("SELECT has_function_privilege($1, $2, 'EXECUTE') AS ok", [role, CONTEXT5]), role === 'authenticated', `${role} on v5`);
      assert.equal(await scalar("SELECT has_function_privilege($1, $2, 'EXECUTE') AS ok", [role, CONTEXT4]), false, `${role} on the retired v4`);
    }
    for (const fn of [CONTEXT5, CONTEXT4]) assert.equal(await scalar("SELECT has_function_privilege('public', $1, 'EXECUTE') AS ok", [fn]), false, `PUBLIC on ${fn}`);
  });
}

// ------------------------------------------------------------------ the scenarios the negative controls re-run
async function scenarioMargins() {
  const next = prng(227);
  const query = unit(randomVector(next));
  const vectors = [];
  for (let i = 0; i < 90; i += 1) vectors.push(i % 9 === 0 ? mix(query, randomVector(next), 1.5 + i / 30) : unit(randomVector(next)));
  const { A, conv, fixture } = await personWith(vectors);
  for (const door of [DOOR, 10, 3]) {
    const expected = oracle(query, fixture, door);
    const got = meaningRows(await read(A, conv.session, null, { embedding: query, limit: door }));
    // Every considered Reading that is a row is offered here (no other door is open): compare to the oracle's offered ones.
    const want = expected.considered.filter((x) => x.offered);
    assert.deepEqual(got.map((r) => r.id), want.map((x) => x.id), `V3 door ${door}: the offered rows, in exact cosine order`);
    for (const r of got) {
      const x = expected.considered.find((c) => c.id === r.id);
      assert.equal(r.meaning_rank, x.rank, `V3 door ${door}: the meaning rank is the exact cosine rank`);
      assert.ok(Math.abs(r.meaning_margin - x.margin) <= MARGIN_TOLERANCE, `V3 door ${door}: the margin is measured over ALL ${expected.n} scored Readings (${r.meaning_margin} vs ${x.margin})`);
    }
  }
  return { query, fixture };
}
async function scenarioHead() {
  const next = prng(4227);
  const query = unit(randomVector(next));
  // Close enough that all three stand out together (three strong outliers also widen the spread - see the report: masking).
  const vectors = [mix(query, randomVector(next), 0.15), mix(query, randomVector(next), 0.2), mix(query, randomVector(next), 0.25)];
  for (let i = 0; i < 60; i += 1) vectors.push(unit(randomVector(next)));
  const { A, conv, fixture } = await personWith(vectors);
  const near = fixture.slice(0, 3).map((x) => x.id);
  const expected = oracle(query, fixture);
  assert.deepEqual([...expected.offered].sort(byId), [...near].sort(byId), 'V4 the fixture: the oracle offers exactly the three near Readings');
  for (const door of [DOOR, 40, 3]) {
    const out = await read(A, conv.session, null, { embedding: query, limit: door });
    assert.deepEqual([...offeredIds(out)].sort(byId), [...near].sort(byId), `V4 door ${door}: exactly the evidence head is offered`);
    assert.equal(out.length, 3, `V4 door ${door}: nothing the door merely considered reaches the read (${out.length} rows)`);
    for (const r of out) assert.equal(r.selection, 'MEANING');
  }
  return expected;
}
async function scenarioRelated() {
  const next = prng(7227);
  const query = unit(randomVector(next));
  const vectors = [mix(query, randomVector(next), 0.6)];
  for (let i = 0; i < 40; i += 1) vectors.push(unit(randomVector(next)));
  const { A, conv, fixture } = await personWith(vectors);
  const expected = oracle(query, fixture);
  assert.deepEqual(expected.offered, [fixture[0].id], 'V7 the fixture: one Reading stands out');
  const considered = expected.considered.find((x) => !x.offered).id;
  const exec = await execution(A, conv.session, conv.units[0].turn);
  const fromOffered = await reading(A, 'verifier-0227 related');
  const fromConsidered = await reading(A, 'verifier-0227 related');
  await relate(A, fixture[0].id, [fromOffered], exec, conv.units[0].turn);
  await relate(A, considered, [fromConsidered], exec, conv.units[0].turn);
  await revisedDaysAgo([fromOffered, fromConsidered], 400);
  await nextTransaction();
  const out = await read(A, conv.session, null, { embedding: query });
  const related = out.filter((r) => r.related_rank !== null).map((r) => r.id);
  assert.deepEqual(related, [fromOffered], 'V7 Option R reaches only from an OFFERED meaning Reading');
  assert.equal(out.find((r) => r.id === fromOffered).selection, 'RELATED');
  assert.ok(!out.some((r) => r.id === considered || r.id === fromConsidered), 'V7 a merely considered Reading seeds nothing and is no row');
}

// ------------------------------------------------------------------ V1..V9, N1..N3 (one transaction, rolled back)
async function verifyBehaviour(report) {
  const { isPgvector } = await storage();
  await owner();
  await q('BEGIN');
  try {
    await report.isolated('V1 validation: the embedding arguments all or none; the door bound 1..64', async () => {
      const A = await human();
      const conv = await rt.provisionConversation(A, { turns: 1, unitsPerTurn: 1 });
      await owner();
      const query = unit(randomVector(prng(1)));
      const call = (args) => rt.call(A, CONTEXT5, args);
      for (const limit of [0, -1, 65, null]) await refused(() => call([conv.session, null, query, MODEL, DIMS, limit]), ['22023'], /READING_CONTEXT_REQUEST_INVALID/u);
      await refused(() => call([conv.session, null, query, null, DIMS, DOOR]), ['22023'], /READING_CONTEXT_REQUEST_INVALID/u);
      await refused(() => call([conv.session, null, query, MODEL, null, DOOR]), ['22023'], /READING_CONTEXT_REQUEST_INVALID/u);
      await refused(() => call([conv.session, null, null, MODEL, DIMS, DOOR]), ['22023'], /READING_CONTEXT_REQUEST_INVALID/u);
      await refused(() => call([conv.session, null, query.slice(0, 512), MODEL, DIMS, DOOR]), ['22023'], /READING_CONTEXT_REQUEST_INVALID/u);
      for (const limit of [1, 64]) assert.ok(Array.isArray(await call([conv.session, null, query, MODEL, DIMS, limit])), `door ${limit} accepted`);
      assert.ok(Array.isArray(await call([conv.session, null, null, null, null, DOOR])), 'no query: the door is closed');
    });

    await report.isolated('V2 no query: v5 equals v4 row for row (the evidence columns NULL) on every lexical profile', async () => {
      const A = await human();
      const conv = await rt.provisionConversation(A, { turns: 1, unitsPerTurn: 1 });
      await owner();
      await startedDaysAgo(conv.session, 1);
      const m = await memory(A, 'بشرب قهوة قبل الشغل', 'قهوه');
      const termed = await reading(A, scopeOf(conv.session), { supporting: [`memory:${m}`] });
      const indexed = await reading(A, scopeOf(conv.session));
      await indexTerms(A, indexed, ['قهوه']);
      const plain = [];
      for (let i = 0; i < 6; i += 1) plain.push(await reading(A, scopeOf(conv.session)));
      const exec = await execution(A, conv.session, conv.units[0].turn);
      const relatedForward = await reading(A, 'verifier-0227 related');
      await relate(A, indexed, [relatedForward], exec, conv.units[0].turn);
      await revisedDaysAgo([termed, indexed, relatedForward], 40);
      await nextTransaction();
      for (const [terms, limit] of [[null, DOOR], [['قهوه', 'شغل'], DOOR], [['قهوه'], 2], [['قهوه'], 1]]) {
        const now = await read(A, conv.session, terms, { limit });
        assert.ok(now.length > 0);
        for (const r of now) assert.deepEqual([r.meaning_margin, r.meaning_offered], [null, null], 'no meaning evidence without a query');
        assert.deepEqual(now.map(({ meaning_margin: _m, meaning_offered: _o, ...rest }) => rest), await readV4(A, conv.session, terms, { limit }), `lexical ${JSON.stringify([terms, limit])}`);
      }
    });

    await report.isolated('V3 margins and breadth: the margin is measured over ALL the person\'s current scored Readings; ranks are exact cosine; breadth = the door bound', async () => {
      await scenarioMargins();
    });

    await report.isolated('V4 the evidence head: three near Readings among sixty unrelated - exactly those three are offered and nothing else is a row, at every door bound', async () => {
      const expected = await scenarioHead();
      evidence.head = { n: expected.n, bar: Number(expected.bar.toFixed(4)), margins: expected.considered.slice(0, 5).map((x) => Number(x.margin.toFixed(3))) };
    });

    await report.isolated('V5 nothing stands out: exactly the nearest is offered; orthogonal -> the smallest id; never a non-current or another person\'s Reading', async () => {
      const next = prng(5227);
      const vectors = [];
      // Eight non-zero coordinates each (as 0218's R4), so a query on coordinate 700 is orthogonal to every one of them.
      for (let i = 0; i < 30; i += 1) vectors.push(vec(Object.fromEntries(Array.from({ length: 8 }, (_, j) => [j, next() - 0.5]))));
      const { A, conv, fixture } = await personWith(vectors);
      const B = await human();
      const unrelated = unit(randomVector(prng(999)));
      const expected = oracle(unrelated, fixture);
      assert.ok(expected.considered.every((x) => x.margin < expected.bar), 'V5 the fixture: nothing stands out');
      const out = await read(A, conv.session, null, { embedding: unrelated });
      assert.deepEqual(offeredIds(out), [expected.considered[0].id], 'V5 the nearest alone is offered');
      assert.equal(out.length, 1, 'V5 one row: the unrelated turn is not handed the breadth');
      const orthogonal = vec({ 700: 1 });
      assert.deepEqual(offeredIds(await read(A, conv.session, null, { embedding: orthogonal })), [fixture.map((x) => x.id).sort(byId)[0]], 'V5 all similarities 0: the smallest id');
      // A retired nearest Reading is neither offered nor part of the background.
      const near = expected.considered[0].id;
      await setStatus([near], 'RETIRED');
      const without = oracle(unrelated, fixture.filter((x) => x.id !== near));
      const got = meaningRows(await read(A, conv.session, null, { embedding: unrelated }));
      assert.deepEqual(got.map((r) => r.id), without.offered, 'V5 a retired Reading is never offered');
      assert.ok(Math.abs(got[0].meaning_margin - without.considered[0].margin) <= MARGIN_TOLERANCE, 'V5 a retired Reading is not in the background either');
      await setStatus([near], 'REOPENED');
      const theirs = await reading(B, 'verifier-0227 theirs');
      await embed(B, theirs, unrelated);
      await nextTransaction();
      assert.deepEqual(offeredIds(await read(A, conv.session, null, { embedding: unrelated })), [near], 'V5 never another person\'s Reading');
      await refused(() => read(B, conv.session, null, { embedding: unrelated }), ['42501'], /FORBIDDEN/u);
      await refused(async () => { await asRole('anon'); await rows(`SELECT * FROM ${bare(CONTEXT5)}($1, NULL, NULL, NULL, NULL, 64)`, [conv.session]); }, ['42501'], /permission denied/u);
      await refused(async () => { await asRole('service_role'); await rows(`SELECT * FROM ${bare(CONTEXT5)}($1, NULL, NULL, NULL, NULL, 64)`, [conv.session]); }, ['42501'], /permission denied/u);
      await refused(async () => { await asRole('authenticated', A); await rows(`SELECT * FROM ${bare(CONTEXT4)}($1, NULL, NULL, NULL, NULL, NULL, 64)`, [conv.session]); }, ['42501'], /permission denied/u);
    });

    await report.isolated('V6 corroboration: a considered, not offered Reading that another door brings carries its meaning rank and margin, offered false', async () => {
      const next = prng(6227);
      const query = unit(randomVector(next));
      const vectors = [mix(query, randomVector(next), 0.6)];
      for (let i = 0; i < 40; i += 1) vectors.push(unit(randomVector(next)));
      const { A, conv, fixture } = await personWith(vectors);
      const expected = oracle(query, fixture);
      const deep = expected.considered.find((x) => !x.offered && x.rank > 5);
      await indexTerms(A, deep.id, ['قهوه']);
      await nextTransaction();
      const out = await read(A, conv.session, ['قهوه'], { embedding: query });
      const row = out.find((r) => r.id === deep.id);
      assert.ok(row, 'V6 the corroborated Reading is a row');
      assert.deepEqual([row.meaning_rank, row.meaning_offered, row.selection, row.reading_terms_rank], [deep.rank, false, 'READING_TERMS', 1]);
      assert.ok(Math.abs(row.meaning_margin - deep.margin) <= MARGIN_TOLERANCE, 'V6 its margin is carried');
      assert.equal(out.length, 2, 'V6 the offered head and the corroborated Reading, nothing else');
    });

    await report.isolated('V7 Option R is seeded by offered meaning Readings only', async () => {
      await scenarioRelated();
    });

    await report.isolated('V8 few Readings: n = 1 (margin NULL, the nearest offered); n = 2 (margins -1 / +1 below sqrt(2 ln 2): the nearest alone)', async () => {
      const one = await personWith([vec({ 0: 1, 1: 1 })]);
      const r1 = meaningRows(await read(one.A, one.conv.session, null, { embedding: vec({ 0: 1 }) }));
      assert.deepEqual(r1.map((r) => [r.id, r.meaning_rank, r.meaning_margin, r.meaning_offered]), [[one.fixture[0].id, 1, null, true]]);
      const two = await personWith([vec({ 0: 1 }), vec({ 1: 1 })]);
      const r2 = meaningRows(await read(two.A, two.conv.session, null, { embedding: vec({ 0: 3, 1: 1 }) }));
      assert.deepEqual(r2.map((r) => [r.id, r.meaning_offered]), [[two.fixture[0].id, true]], 'V8 the nearest alone');
      assert.ok(Math.abs(r2[0].meaning_margin - 1) <= MARGIN_TOLERANCE, 'V8 two Readings: the nearest stands one spread above the centre');
    });

    for (const total of [1100, 5000]) {
      await report.isolated(`V9 cost at ${total.toLocaleString('en-US')} Readings: v4 (k = 1) beside v5`, async () => {
        const P = await human();
        const conv = await rt.provisionConversation(P, { turns: 1, unitsPerTurn: 1 });
        await owner();
        await startedDaysAgo(conv.session, 0);
        await rt.asReplica(async () => {
          await q(`INSERT INTO public.hypotheses (id, user_id, statement, type, domain, scope, origin, status, version, supporting_evidence_ids, contradicting_evidence_ids, assumptions)
                   SELECT gen_random_uuid(), $1, 'verifier-0227 accumulation ' || g, 'BEHAVIORAL', 'WORK', 'verifier-0227 accumulation', 'SYSTEM_GENERATED', 'ACTIVE', 1, '{}', '{}', ARRAY['x']
                     FROM generate_series(1, $2) g`, [P, total]);
          await q('UPDATE public.hypotheses SET updated_at = clock_timestamp() - make_interval(days => 400) WHERE user_id = $1', [P]);
        });
        await owner();
        await q('SELECT setseed(0.227)');
        await q(`INSERT INTO public.reading_embeddings (hypothesis_id, user_id, embedding_model, dimensions, text_format, content_sha256, embedding)
                 SELECT h.id, h.user_id, $2, $3, 1, public.reading_embedding_sha256_v1(h.statement),
                        ARRAY(SELECT (random() - 0.5)::real FROM generate_series(1, $3) WHERE h.id IS NOT NULL)
                   FROM public.hypotheses h WHERE h.user_id = $1`, [P, MODEL, DIMS]);
        for (const t of ['hypotheses', 'reading_embeddings']) await q(`ANALYZE public.${t}`);
        await nextTransaction();
        const probe = unit(Array.from({ length: DIMS }, (_, i) => Math.sin(i + 1)));
        const runs = total > 2000 ? 3 : 5;
        const v4k1 = await timed(runs, () => readV4(P, conv.session, null, { embedding: probe, k: 1 }));
        const v4k16 = await timed(runs, () => readV4(P, conv.session, null, { embedding: probe, k: 16 }));
        const v5 = await timed(runs, () => read(P, conv.session, null, { embedding: probe }));
        const out = await read(P, conv.session, null, { embedding: probe });
        assert.ok(out.length >= 1 && out.length <= DOOR, 'within the door bound');
        evidence[`cost${total}`] = { storage: isPgvector ? 'pgvector' : 'real[] exact SQL cosine', v4k1, v4k16, v5, v5Rows: out.length };
      });
    }

    // The negative controls install a defective v5 (from its own live definition) and require the scenario to FAIL.
    const defective = async (mutate) => {
      await owner();
      const [{ def }] = await rows('SELECT pg_get_functiondef($1::regprocedure) AS def', [CONTEXT5]);
      const weakened = mutate(normalize(def));
      assert.notEqual(weakened, normalize(def), 'the weakening matched nothing, so nothing was proven');
      await q(weakened);
    };
    const mustFail = async (scenario, pattern) => {
      await q('SAVEPOINT control');
      let error = null;
      try { await scenario(); } catch (caught) { error = caught; } finally {
        await q('ROLLBACK TO SAVEPOINT control');
        await q('RELEASE SAVEPOINT control');
        await owner();
      }
      assert.ok(error, 'the scenario PASSED against the defective function: it proves nothing');
      assert.match(String(error.message), pattern, `the scenario failed for the right reason (${error.message})`);
    };
    await report.isolated('N1 NEGATIVE CONTROL: every considered Reading enters the union (v4\'s coupling) - irrelevant Readings reach the read', async () => {
      await defective((def) => def.replace('UNION SELECT mn.id FROM meaning mn WHERE mn.offered', 'UNION SELECT mn.id FROM meaning mn').replace('WHEN mn.offered THEN', 'WHEN mn.id IS NOT NULL THEN'));
      await mustFail(() => scenarioHead(), /V4 door 64: nothing the door merely considered/u);
    });
    await report.isolated('N2 NEGATIVE CONTROL: the background measured over the considered breadth only - the margins are wrong', async () => {
      await defective((def) => def.replace(/FROM scored s\n(\s+)\), considered AS MATERIALIZED/u, 'FROM (SELECT s2.* FROM scored s2 ORDER BY s2.similarity DESC, s2.id LIMIT p_door_limit) s\n$1), considered AS MATERIALIZED'));
      await mustFail(() => scenarioMargins(), /V3 door/u);
    });
    await report.isolated('N3 NEGATIVE CONTROL: Option R seeded by every considered Reading - a merely considered Reading\'s relation reaches the read', async () => {
      await defective((def) => def.replace('UNION SELECT mn.id FROM meaning mn WHERE mn.offered\n  ), related_ids', 'UNION SELECT mn.id FROM meaning mn WHERE mn.offered\n  ), seeds_all AS MATERIALIZED (SELECT sd.id FROM seeds sd UNION SELECT mn.id FROM meaning mn\n  ), related_ids')
        .replace('WHERE r.user_id = caller AND r.hypothesis_id IN (SELECT sd.id FROM seeds sd)', 'WHERE r.user_id = caller AND r.hypothesis_id IN (SELECT sd.id FROM seeds_all sd)'));
      await mustFail(() => scenarioRelated(), /V7 Option R reaches only from an OFFERED/u);
    });
  } finally {
    await q('ROLLBACK');
    await owner();
  }
}

runVerifier('0227', async (setStage) => {
  await rt.client.connect();
  await q("SET lock_timeout = '10s'");
  await q("SET statement_timeout = '600s'");
  const report = createScenarioReport('0227', { query: q, restore: () => owner() });
  setStage('catalogue');
  await q('BEGIN');
  try { await verifyCatalogue(report); } finally { await q('ROLLBACK'); await owner(); }
  setStage('behaviour');
  await verifyBehaviour(report);
  report.print();
  console.log(`0227 EVIDENCE ${JSON.stringify(evidence)}`);
  report.assertAllPassed();
}, () => rt.client.end().catch(() => undefined));
