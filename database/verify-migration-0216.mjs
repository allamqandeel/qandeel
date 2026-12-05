// CROSS-TOPIC-KNOWLEDGE-LINKS-01 (RECOVERY-01 Task 6; the Product Owner's decisions of 2026-12-05: pgvector approved and
// required, text-embedding-3-small at 768 dimensions approved) - verification of migration 0216 on a real PostgreSQL WITH
// pgvector (the whole chain applied; API CI installs the pinned postgresql-17-pgvector). Synthetic data only: every vector
// below is constructed by hand or by a seeded pseudo-random generator, no provider is called, and no text of any real
// conversation exists in this file. Without pgvector the chain itself does not build (0216 creates the extension), so
// this verifier has no local skip: it runs where pgvector is installed, or it fails.
//
//   P0  catalogue: pgvector in the schema extensions and none of its functions in public; the stored embedding is
//       extensions.vector(768) under the configuration and vector CHECKs, its Reading's cascade key and erasure entry; no approximate (HNSW / IVFFlat) index; the one
//       configuration (768); owners, definer posture, empty search_path and role surface of every redefined function
//   P1  dimensions: 768 is the only storable length - a 1536 or 512 vector is refused by the column, a 768 vector
//       labelled with another configuration by the configuration CHECK, the zero vector by the vector CHECK, NaN and
//       infinities by pgvector; every server command and the read refuse another configuration; mixed dimensions are
//       impossible (one length in the table)
//   P2  the distance: reading_embedding_similarity_v1 is cosine on hand-built vectors and agrees with an exact
//       double-precision cosine on seeded 768-d pairs (pgvector accumulates in single precision: the bound is stated);
//       the stored vectors scored by the operator equal the function; a replay is compared exactly (one float4 ulp is a
//       conflict)
//   P3  the read (0218's v4, the one read path) with real pgvector vectors: the rank-only meaning door's k nearest are
//       the related topic's Readings, in pgvector's cosine-distance order, never through a lexical door
//   P4  lifecycle: retirement and rejection remove a Reading from the meaning door and reopening restores it with its
//       unchanged vector (no re-embedding); the work read; a stale text refused; a retired configuration removes the
//       vectors and makes them work again (a Reading is never deleted but with its account: C1, and P0's cascade keys)
//   P5  isolation: another person's identical vectors are never a candidate; the read refuses another person's
//       conversation, anon and the server channel; the writer refuses another person's Reading; no client reads the table
//   (v4 against v3, and F-3 at 5,000 / 20,000 Readings on this storage: database/verify-migration-0218.mjs)
//   C1  committed: a person's vectors are removed by the account erasure
import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import process from 'node:process';
import { createPersonalReplayRuntime, runVerifier } from './replay-personal-verifier-support.mjs';
import { createScenarioReport } from './verifier-scenarios.mjs';
import { SUPPLY_READ_PROBE, readV4AsPerson } from './reading-context-supply-0227.mjs';
import { attributeFixtureSelf } from './verifier-memory-subject-fixture.mjs';

const evidence = {};

const rt = createPersonalReplayRuntime(process.env.DATABASE_URL);
const { q, rows, asRole } = rt;
const owner = () => asRole('postgres');

/** The one read path (0218): the rank-only meaning door. */
const CONTEXT4 = 'public.get_my_reading_context_v4(uuid,text[],real[],text,integer,integer,integer)';
const RECORD = 'public.server_record_reading_embeddings_v1(uuid,text,integer,jsonb)';
const WORK = 'public.server_read_reading_embedding_work_v1(text,integer,integer)';
const RETIRE = 'public.server_retire_reading_embedding_configuration_v1(text,integer,integer)';
const SIMILARITY = 'public.reading_embedding_similarity_v1(real[],real[])';
const CONFIG = 'public.reading_embedding_configuration_valid_v1(text,integer)';
const MODEL = 'text-embedding-3-small';
const DIMS = 768;
const DOOR = 64;
/** pgvector accumulates cosine in float4: |error| <= ~dims x float4 epsilon (768 x 6e-8 ~ 4.6e-5) at worst; typically ~1e-6. */
const FLOAT4_COSINE_BOUND = 5e-5;

const bare = (fn) => fn.replace(/\(.*$/u, '');
const sha256 = (text) => createHash('sha256').update(text, 'utf8').digest('hex');
const scopeOf = (session) => `CONVERSATION_SESSION:${session}`;
const scalar = async (sql, values = []) => { await owner(); return Object.values((await rows(sql, values))[0])[0]; };
/** A synthetic vector: zero everywhere except the given coordinates. */
const vec = (dims, weights) => { const v = new Array(dims).fill(0); for (const [i, w] of Object.entries(weights)) v[Number(i)] = w; return v; };
/** A seeded pseudo-random generator (mulberry32): the same vectors on every run. */
function prng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const randomVector = (next, dims = DIMS) => Array.from({ length: dims }, () => next() - 0.5);
const unit = (v) => { const n = Math.hypot(...v); return v.map((x) => x / n); };
const mix = (a, b, w) => unit(a.map((x, i) => x + w * b[i]));
/** float4 rounding, as PostgreSQL stores a real. */
const f4 = (v) => Array.from(new Float32Array(v));
/** Exact cosine in double precision over the float4 values actually stored. */
const cosine = (a, b) => { const [x, y] = [f4(a), f4(b)]; let d = 0; let na = 0; let nb = 0; for (let i = 0; i < x.length; i += 1) { d += x[i] * y[i]; na += x[i] * x[i]; nb += y[i] * y[i]; } return d / Math.sqrt(na * nb); };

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
  [id, user, statement ?? `verifier-0216 statement (${id.slice(-4)}).`, scope, status, supporting]);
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
const statementOf = async (id) => { await owner(); return (await rows('SELECT statement FROM public.hypotheses WHERE id = $1', [id]))[0].statement; };
/** An entry for the writer, of the Reading's current embedding text (its statement; no keys in these fixtures). */
async function entry(id, embedding) {
  return { hypothesisId: id, contentSha256: sha256(await statementOf(id)), embedding };
}
async function record(user, entries, { dims = DIMS, model = MODEL } = {}) {
  await asRole('service_role');
  const [{ n }] = await rows(`SELECT ${bare(RECORD)}($1, $2, $3, $4::jsonb) AS n`, [user, model, dims, JSON.stringify(entries)]);
  await owner();
  return n;
}
async function work(dims = DIMS, limit = 64) {
  await asRole('service_role');
  const out = await rows(`SELECT * FROM ${bare(WORK)}($1, $2, $3)`, [MODEL, dims, limit]);
  await owner();
  return out;
}
/** A direct row in the index, around the writer (the column's and the CHECKs' own refusals). */
const insertVector = (user, hypothesisId, dims, embedding) => q(
  `INSERT INTO public.reading_embeddings (hypothesis_id, user_id, embedding_model, dimensions, text_format, content_sha256, embedding)
   SELECT h.id, h.user_id, $3, $4, 1, public.reading_embedding_sha256_v1(h.statement), $5::real[] FROM public.hypotheses h WHERE h.id = $1 AND h.user_id = $2`,
  [hypothesisId, user, MODEL, dims, embedding]);
// RE-ANCHORED by CROSS-TOPIC-KNOWLEDGE-LINKS-01 (0227, Task 6 workstream C), openly: 0227 retires v4 from every client role;
// where it is applied (SUPPLY_READ_PROBE, detected once) v4 is called by its owner under the person's own claims - the same
// rows. Nothing else changes.
let callV4 = (who, fn, args) => rt.call(who, fn, args);
/** The read v4 as the person (authenticated, their own claims; RE-ANCHORED (0227): by its owner under them once retired); k is the meaning door's limit. */
const read = (who, session, terms = null, { embedding = null, k = DOOR, limit = DOOR, dims = DIMS } = {}) =>
  callV4(who, CONTEXT4, [session, terms, embedding, embedding ? MODEL : null, embedding ? dims : null, embedding ? k : null, limit]);
const ids = (list, rank) => list.filter((r) => r[rank] !== null).sort((x, y) => x[rank] - y[rank]).map((r) => r.id);
// ------------------------------------------------------------------ P0 catalogue
async function verifyCatalogue(report) {
  await report.section('P0 pgvector in extensions (none of it in public); vector(768) under its CHECKs; no approximate index; one configuration; the role surface', async () => {
    await owner();
    const [ext] = await rows("SELECT n.nspname AS schema, x.extversion AS version FROM pg_extension x JOIN pg_namespace n ON n.oid = x.extnamespace WHERE x.extname = 'vector'");
    assert.ok(ext, 'pgvector is installed');
    assert.equal(ext.schema, 'extensions');
    evidence.pgvector = ext.version;
    assert.equal(await scalar(`SELECT count(*)::int AS n FROM pg_depend d JOIN pg_extension x ON x.oid = d.refobjid
                                JOIN pg_proc p ON p.oid = d.objid AND d.classid = 'pg_proc'::regclass
                               WHERE x.extname = 'vector' AND d.deptype = 'e' AND p.pronamespace = 'public'::regnamespace`), 0, 'no pgvector function in public');
    assert.equal(await scalar("SELECT format_type(atttypid, atttypmod) AS t FROM pg_attribute WHERE attrelid = 'public.reading_embeddings'::regclass AND attname = 'embedding'"),
      'extensions.vector(768)');
    const checks = Object.fromEntries((await rows("SELECT conname, pg_get_constraintdef(oid) AS def, convalidated FROM pg_constraint WHERE conrelid = 'public.reading_embeddings'::regclass AND contype = 'c'"))
      .map((c) => [c.conname, c]));
    assert.match(checks.reading_embeddings_vector_check.def, /vector_dims\(embedding\) = dimensions/u);
    assert.match(checks.reading_embeddings_vector_check.def, /vector_norm\(embedding\) > /u);
    assert.match(checks.reading_embeddings_configuration_check.def, /reading_embedding_configuration_valid_v1\(embedding_model, dimensions\)/u);
    assert.ok(Object.values(checks).every((c) => c.convalidated), 'every CHECK validated');
    // A vector belongs to its Reading AND its owner, and goes with them (the 0214 keys, unchanged by the type change).
    assert.deepEqual((await rows("SELECT pg_get_constraintdef(oid) AS def FROM pg_constraint WHERE conrelid = 'public.reading_embeddings'::regclass AND contype = 'f'")).map((r) => r.def),
      ['FOREIGN KEY (hypothesis_id, user_id) REFERENCES hypotheses(id, user_id) ON DELETE CASCADE']);
    assert.equal(await scalar("SELECT coverage FROM account_erasure_private.coverage_registry WHERE relation = 'reading_embeddings'"), 'ACCOUNT_CASCADE');
    assert.deepEqual((await rows(`SELECT DISTINCT am.amname FROM pg_index i JOIN pg_class c ON c.oid = i.indexrelid JOIN pg_am am ON am.oid = c.relam
                                  WHERE i.indrelid = 'public.reading_embeddings'::regclass`)).map((r) => r.amname), ['btree'], 'no HNSW / IVFFlat index: the read is an exact per-owner scan');
    for (const [model, dims, ok] of [[MODEL, 768, true], [MODEL, 512, false], [MODEL, 1536, false], [MODEL, 256, false], [MODEL, 3072, false], ['text-embedding-3-large', 768, false], [null, 768, false], [MODEL, null, false]]) {
      assert.equal(await scalar(`SELECT ${bare(CONFIG)}($1, $2) AS ok`, [model, dims]), ok, `${model}/${dims}`);
    }
    for (const [fn, definer, granted] of [[RECORD, true, ['service_role']], [WORK, true, ['service_role']], [RETIRE, true, ['service_role']],
      [SIMILARITY, false, []], [CONFIG, false, []]]) {
      const [p] = await rows('SELECT pg_get_userbyid(proowner) AS owner, prosecdef AS definer, proconfig AS config FROM pg_proc WHERE oid = $1::regprocedure', [fn]);
      assert.deepEqual([p.owner, p.definer, p.config], ['postgres', definer, ['search_path=""']], fn);
      for (const role of ['anon', 'authenticated', 'service_role']) {
        assert.equal(await scalar("SELECT has_function_privilege($1, $2, 'EXECUTE') AS ok", [role, fn]), granted.includes(role), `${role} on ${fn}`);
      }
      assert.equal(await scalar("SELECT has_function_privilege('public', $1, 'EXECUTE') AS ok", [fn]), false, `PUBLIC on ${fn}`);
    }
    const [sim] = await rows('SELECT provolatile, proisstrict FROM pg_proc WHERE oid = $1::regprocedure', [SIMILARITY]);
    assert.deepEqual([sim.provolatile, sim.proisstrict], ['i', true], 'the similarity stays IMMUTABLE and STRICT');
    for (const privilege of ['SELECT', 'INSERT', 'UPDATE', 'DELETE']) {
      for (const role of ['anon', 'authenticated', 'service_role']) {
        assert.equal(await scalar('SELECT has_table_privilege($1, $2, $3) AS ok', [role, 'public.reading_embeddings', privilege]), false, `${role} ${privilege}`);
      }
    }
  });
}

// ------------------------------------------------------------------ P1..P7 behaviour (one transaction, rolled back)
async function verifyBehaviour(report) {
  await owner();
  await q('BEGIN');
  try {
    await report.isolated('P1 dimensions: 768 is the only storable length; every command and the read refuse another configuration; one length in the table', async () => {
      const A = await human();
      const conv = await rt.provisionConversation(A, { turns: 1, unitsPerTurn: 1 });
      await owner();
      const r = await reading(A, scopeOf(conv.session));
      const ok = unit(randomVector(prng(1)));
      await refused(() => insertVector(A, r, 1536, unit(randomVector(prng(2), 1536))), ['22000'], /expected 768 dimensions, not 1536/u);
      await refused(() => insertVector(A, r, 512, unit(randomVector(prng(3), 512))), ['22000'], /expected 768 dimensions, not 512/u);
      await refused(() => insertVector(A, r, 1536, ok), ['23514'], /reading_embeddings_configuration_check/u);
      await refused(() => insertVector(A, r, 512, ok), ['23514'], /reading_embeddings_configuration_check/u);
      await refused(() => insertVector(A, r, DIMS, vec(DIMS, {})), ['23514'], /reading_embeddings_vector_check/u);
      await refused(() => insertVector(A, r, DIMS, [...ok.slice(1), 'NaN']), ['22000'], /NaN not allowed in vector/u);
      await refused(() => insertVector(A, r, DIMS, [...ok.slice(1), 'Infinity']), ['22000'], /infinite value not allowed in vector/u);
      // The server commands and the read: another configuration is a malformed request, never a second index.
      for (const [dims, embedding] of [[1536, unit(randomVector(prng(4), 1536))], [512, unit(randomVector(prng(5), 512))], [DIMS, unit(randomVector(prng(6), 1536))]]) {
        await refused(async () => record(A, [await entry(r, embedding)], { dims }), ['22023'], /READING_EMBEDDING_REQUEST_INVALID/u);
      }
      for (const dims of [512, 1536]) {
        await refused(() => work(dims), ['22023'], /READING_EMBEDDING_REQUEST_INVALID/u);
        await refused(async () => { await asRole('service_role'); await rows(`SELECT ${bare(RETIRE)}($1, $2, 10)`, [MODEL, dims]); }, ['22023'], /READING_EMBEDDING_REQUEST_INVALID/u);
        await refused(() => read(A, conv.session, null, { embedding: unit(randomVector(prng(7), dims)), dims }), ['22023'], /READING_CONTEXT_REQUEST_INVALID/u);
      }
      await refused(() => read(A, conv.session, null, { embedding: unit(randomVector(prng(8), 512)), dims: DIMS }), ['22023'], /READING_CONTEXT_REQUEST_INVALID/u);
      assert.equal(await record(A, [await entry(r, ok)]), 1, 'the one configuration is written');
      assert.deepEqual(await rows('SELECT DISTINCT dimensions, extensions.vector_dims(embedding) AS length FROM public.reading_embeddings'), [{ dimensions: DIMS, length: DIMS }],
        'mixed dimensions are impossible: one length in the whole table');
    });

    await report.isolated('P2 the distance: cosine on hand-built vectors; agrees with exact double cosine on seeded 768-d pairs; the operator equals the function; exact replay', async () => {
      const similarity = (a, b) => scalar(`SELECT ${bare(SIMILARITY)}($1::real[], $2::real[]) AS s`, [a, b]);
      assert.equal(await similarity([1, 0, 0], [1, 0, 0]), 1);
      assert.equal(await similarity([1, 0, 0], [-2, 0, 0]), -1);
      assert.equal(await similarity([1, 0, 0], [0, 3, 0]), 0);
      assert.ok(Math.abs((await similarity([1, 1, 0], [1, 0, 0])) - Math.SQRT1_2) < 1e-6, 'cos 45 degrees');
      assert.equal(await similarity([0, 0, 0], [1, 0, 0]), null, 'no direction, no similarity');
      assert.equal(await similarity(null, [1, 0, 0]), null, 'STRICT');
      const next = prng(42);
      let maxError = 0;
      for (let i = 0; i < 24; i += 1) {
        const [a, b] = [randomVector(next), i % 3 === 0 ? mix(randomVector(next), randomVector(next), 0.2) : randomVector(next)];
        maxError = Math.max(maxError, Math.abs((await similarity(a, b)) - cosine(a, b)));
      }
      assert.ok(maxError <= FLOAT4_COSINE_BOUND, `pgvector's cosine within the float4 accumulation bound (${maxError})`);
      evidence.cosineMaxAbsError768 = maxError;
      // Stored vectors scored by the operator equal the function, row for row.
      const A = await human();
      const query = unit(randomVector(next));
      const stored = [];
      for (let i = 0; i < 6; i += 1) { const r = await reading(A, 'verifier-0216 distance'); stored.push(r); assert.equal(await record(A, [await entry(r, unit(randomVector(next)))]), 1); }
      for (const row of await rows(`SELECT 1 - (e.embedding OPERATOR(extensions.<=>) $2::real[]::extensions.vector) AS op, ${bare(SIMILARITY)}(e.embedding::real[], $2::real[]) AS fn
                                      FROM public.reading_embeddings e WHERE e.user_id = $1`, [A, query])) {
        assert.equal(row.op, row.fn);
      }
      // A replay is compared on the stored float4 values: the same vector is a no-op, one float4 ulp different a conflict.
      const v = unit(randomVector(next));
      const r = await reading(A, 'verifier-0216 replay');
      assert.equal(await record(A, [await entry(r, v)]), 1);
      assert.equal(await record(A, [await entry(r, v)]), 0, 'an identical replay writes nothing');
      const nudged = f4(v);
      const bits = new Uint32Array(new Float32Array([nudged[0]]).buffer);
      bits[0] += 1;
      nudged[0] = new Float32Array(bits.buffer)[0];
      await refused(async () => record(A, [await entry(r, nudged)]), ['22023'], /READING_EMBEDDING_IDENTITY_CONFLICT/u);
    });

    // A synthetic meaning space: three topics, each a seeded direction; a Reading is its topic plus a little of another.
    const space = (() => { const next = prng(2026); return { work: unit(randomVector(next)), family: unit(randomVector(next)), sport: unit(randomVector(next)), noise: () => unit(randomVector(next)) }; })();
    async function meaningFixture(user, session) {
      const out = { work: [], family: [], sport: [] };
      for (const topic of ['work', 'family', 'sport']) {
        for (let i = 0; i < 4; i += 1) {
          const id = await reading(user, scopeOf(session), { statement: `verifier-0216 ${topic} reading ${i}.` });
          const v = mix(space[topic], space.noise(), 0.25 + 0.1 * i);
          out[topic].push({ id, v });
          assert.equal(await record(user, [await entry(id, v)]), 1);
        }
      }
      await revisedDaysAgo(Object.values(out).flat().map((x) => x.id), 400);
      return out;
    }

    await report.isolated('P3 the read v4 with real vectors: the k nearest are the related topic\'s Readings, in pgvector\'s distance order; through the meaning door only', async () => {
      const A = await human();
      const conv = await rt.provisionConversation(A, { turns: 1, unitsPerTurn: 1 });
      await owner();
      await startedDaysAgo(conv.session, 0);
      const fx = await meaningFixture(A, conv.session);
      await nextTransaction();
      const query = mix(space.work, space.noise(), 0.3);
      const all = Object.values(fx).flat();
      const k = fx.work.length;
      const expected = all.map((x) => ({ id: x.id, s: cosine(query, x.v) })).sort((a, b) => b.s - a.s).slice(0, k);
      assert.deepEqual(new Set(expected.map((x) => x.id)), new Set(fx.work.map((x) => x.id)), 'the fixture\'s k nearest are its work Readings');
      const out = await read(A, conv.session, null, { embedding: query, k });
      assert.deepEqual(ids(out, 'meaning_rank'), expected.map((x) => x.id), 'the work Readings, in exact cosine order');
      // The same order as pgvector's cosine distance on the stored vectors, ascending, ties by id.
      assert.deepEqual(ids(out, 'meaning_rank'), (await rows(`SELECT e.hypothesis_id AS id FROM public.reading_embeddings e WHERE e.user_id = $1
                                                              ORDER BY e.embedding OPERATOR(extensions.<=>) $2::real[]::extensions.vector, e.hypothesis_id LIMIT $3`, [A, query, k])).map((r) => r.id));
      for (const row of out.filter((x) => x.meaning_rank !== null)) assert.equal(row.selection, 'MEANING');
      assert.ok(!Object.keys(out[0] ?? {}).some((key) => /similar|cosine|score|distance/iu.test(key)), 'no similarity is returned');
      assert.equal(out.some((row) => [...fx.family, ...fx.sport].some((x) => x.id === row.id)), false, 'no other topic at k = 4');
      evidence.meaningSpace = { readings: all.length, k, similarities: expected.map((x) => Number(x.s.toFixed(4))) };
    });

    await report.isolated('P4 lifecycle: retirement / rejection leave the meaning door, reopening returns with the same vector; work; stale text; configuration retirement', async () => {
      const A = await human();
      const conv = await rt.provisionConversation(A, { turns: 1, unitsPerTurn: 1 });
      await owner();
      await startedDaysAgo(conv.session, 0);
      const fx = await meaningFixture(A, conv.session);
      await nextTransaction();
      const query = mix(space.work, space.noise(), 0.3);
      // k = every vector: the whole ranking is observed, so a removal is a removal and a return is a return.
      const meant = async () => ids(await read(A, conv.session, null, { embedding: query, k: 12 }), 'meaning_rank');
      const before = await meant();
      assert.equal(before.length, 12);
      const [first, second] = before;
      const vectorOf = async (id) => (await rows('SELECT embedding::real[] AS v, created_at FROM public.reading_embeddings WHERE hypothesis_id = $1', [id]))[0];
      const kept = await vectorOf(first);
      await setStatus([first], 'RETIRED');
      assert.deepEqual(await meant(), before.filter((id) => id !== first), 'a retired Reading is never a candidate');
      await setStatus([second], 'REJECTED');
      assert.deepEqual(await meant(), before.filter((id) => id !== first && id !== second), 'a rejected Reading is never a candidate');
      assert.equal((await work()).some((w) => [first, second].includes(w.hypothesis_id)), false, 'a retired Reading is no work');
      await setStatus([first, second], 'REOPENED');
      assert.deepEqual(await meant(), before, 'reopened: back in its place');
      assert.deepEqual(await vectorOf(first), kept, 'with its unchanged vector (never re-embedded)');
      assert.equal((await work()).some((w) => w.hypothesis_id === first), false, 'reopened: nothing to embed');
      // A new Reading is work until its vector exists; a vector of another text is refused.
      const fresh = await reading(A, scopeOf(conv.session), { statement: 'verifier-0216 a new reading.' });
      assert.ok((await work()).some((w) => w.hypothesis_id === fresh && w.content_sha256 === sha256('verifier-0216 a new reading.')), 'a new Reading is work, with its text\'s hash');
      await refused(async () => record(A, [{ ...(await entry(fresh, query)), contentSha256: sha256('another text') }]), ['22023'], /READING_EMBEDDING_STALE/u);
      // Retiring the configuration (the invalidation of the index) removes the vectors; the Readings become work again.
      await asRole('service_role');
      const [{ n }] = await rows(`SELECT ${bare(RETIRE)}($1, $2, 10000) AS n`, [MODEL, DIMS]);
      await owner();
      assert.ok(n >= 12, `the configuration's vectors are removed (${n})`);
      assert.deepEqual(await meant(), [], 'no vector, no meaning door');
      assert.ok((await work(DIMS, 64)).some((w) => fx.work.some((x) => x.id === w.hypothesis_id)), 'the Readings are work again');
    });

    await report.isolated('P5 isolation: identical vectors of another person never a candidate; another person\'s conversation, anon, the server channel refused; the writer\'s owner law', async () => {
      const A = await human();
      const B = await human();
      const convA = await rt.provisionConversation(A, { turns: 1, unitsPerTurn: 1 });
      const convB = await rt.provisionConversation(B, { turns: 1, unitsPerTurn: 1 });
      await owner();
      const query = mix(space.work, space.noise(), 0.3);
      const mine = await reading(A, 'verifier-0216 isolation');
      const theirs = await reading(B, 'verifier-0216 isolation');
      assert.equal(await record(A, [await entry(mine, query)]), 1);
      assert.equal(await record(B, [await entry(theirs, query)]), 1);
      await revisedDaysAgo([mine, theirs], 400);
      await nextTransaction();
      assert.deepEqual(ids(await read(A, convA.session, null, { embedding: query }), 'meaning_rank').filter((id) => [mine, theirs].includes(id)), [mine]);
      assert.deepEqual(ids(await read(B, convB.session, null, { embedding: query }), 'meaning_rank').filter((id) => [mine, theirs].includes(id)), [theirs]);
      await refused(() => read(B, convA.session, null, { embedding: query }), ['42501'], /FORBIDDEN/u);
      await refused(() => read(null, convA.session), ['42501'], /FORBIDDEN/u);
      await refused(async () => { await asRole('anon'); await rows(`SELECT * FROM ${bare(CONTEXT4)}($1, NULL, NULL, NULL, NULL, NULL, 64)`, [convA.session]); }, ['42501'], /permission denied/u);
      await refused(async () => { await asRole('service_role'); await rows(`SELECT * FROM ${bare(CONTEXT4)}($1, NULL, NULL, NULL, NULL, NULL, 64)`, [convA.session]); }, ['42501'], /permission denied/u);
      await refused(async () => record(B, [await entry(mine, query)]), ['42501'], /FORBIDDEN/u);
      await refused(async () => { await asRole('authenticated', A); await rows(`SELECT ${bare(RECORD)}($1, $2, ${DIMS}, '[]'::jsonb)`, [A, MODEL]); }, ['42501'], /permission denied/u);
      await refused(async () => { await asRole('authenticated', A); await rows('SELECT count(*) FROM public.reading_embeddings'); }, ['42501'], /permission denied/u);
    });

  } finally {
    await q('ROLLBACK');
    await owner();
  }
}

// ------------------------------------------------------------------ C1 committed
async function verifyCommitted(report) {
  const fixture = [];
  try {
    await report.section('C1 the account erasure removes a person\'s vectors', async () => {
      const user = await human();
      fixture.push(user);
      await q('BEGIN');
      const h = await reading(user, 'verifier-0216 erasure', { statement: 'verifier-0216 erasure fixture.' });
      assert.equal(await record(user, [await entry(h, unit(randomVector(prng(9))))]), 1, 'the writer, as service_role');
      await q('COMMIT');
      assert.equal(await scalar('SELECT count(*)::int AS n FROM public.reading_embeddings WHERE user_id = $1', [user]), 1);
    });
  } finally {
    await owner();
    for (const user of fixture) {
      const [del] = await rows(`INSERT INTO personal_data_private.account_deletions (user_id, command_id, status, requested_at, final_at)
          VALUES ($1, gen_random_uuid(), 'SCHEDULED', clock_timestamp() - interval '8 days', clock_timestamp() - interval '1 day') RETURNING id`, [user]);
      await asRole('service_role');
      const [{ outcome }] = await rows('SELECT public.server_erase_account_v1($1) AS outcome', [del.id]);
      await owner();
      assert.equal(outcome, 'ERASED');
      assert.equal(await scalar('SELECT count(*)::int AS n FROM public.reading_embeddings WHERE user_id = $1', [user]), 0, 'erased with the account');
    }
    await rt.removeFixtureHumans(fixture);
  }
}

runVerifier('0216', async (setStage) => {
  await rt.client.connect();
  await q("SET lock_timeout = '10s'");
  await q("SET statement_timeout = '300s'");
  const report = createScenarioReport('0216', { query: q, restore: () => owner() });
  callV4 = readV4AsPerson(rt, (await rows(SUPPLY_READ_PROBE))[0].v5);
  setStage('catalogue');
  await verifyCatalogue(report);
  setStage('behaviour');
  await verifyBehaviour(report);
  setStage('committed');
  await verifyCommitted(report);
  report.print();
  console.log(`0216 EVIDENCE ${JSON.stringify(evidence)}`);
  report.assertAllPassed();
}, () => rt.client.end().catch(() => undefined));
