#!/usr/bin/env node
// INTEL-SEMANTIC-REVIEW-01, ARC 1 stage 1, WP1.7 (migrations 0243 / 0250) - RETRIEVAL READINESS EVIDENCE on real pgvector.
//
// DETERMINISTIC FAKE VECTORS ONLY. No embedding provider is called, no key is read, nothing costs anything: every vector is
// computed inside PostgreSQL from a fixed sine hash (a clustered synthetic corpus: CLUSTERS centroids, each item its
// centroid plus its own deterministic noise of amplitude NOISE). The numbers measure the ENGINE (the plan, the index, the scan), never the
// semantic quality of any embedding model.
//
// For each corpus size (Readings per person; default 5000 and 50000) it builds one ACTIVE synthetic person with that many
// Readings, their 768-dim vectors in cognition_private.knowledge_embeddings (the 0243 HNSW cosine index) and a few word
// terms, plus a second synthetic person of the same size (so the global HNSW index holds other people's rows too), then:
//   1. LATENCY of the hybrid query as it is implemented - server_unified_retrieval_v1 (words + an EXACT per-person cosine
//      over the person's current vectors + structure) and the reply consumer get_my_unified_reading_context_v1 (as the
//      authenticated person) - median and p95 over RUNS queries, after one warm-up;
//   2. RECALL of pgvector's HNSW (the approximate index the table carries) against brute force: recall@10 of
//      "ORDER BY embedding <=> q LIMIT 10" restricted to the person, at several hnsw.ef_search values with
//      hnsw.iterative_scan = relaxed_order, against the exact top 10 (sequential scan), with the latencies of both.
// The search itself never uses the approximate index (its MEANING stage is exact by design, 0243); the recall section is
// the evidence for whether it could, and at what cost.
//
// Run ONLY on a disposable isr_* clone (it refuses anything else). It installs a synthetic consent text version
// (COGNITIVE_ANALYSIS_V9251) for its synthetic people and leaves its rows behind: drop the database afterwards.
//   DATABASE_URL=postgres://postgres:postgres@127.0.0.1:55640/isr_s1g_ready node scripts/intel-semantic-review-01/isr-retrieval-readiness.mjs [--sizes=5000,50000] [--runs=20] [--queries=20] [--noise=1.5]

import { randomUUID } from 'node:crypto';
import process from 'node:process';
import pg from 'pg';

const arg = (key, fallback) => process.argv.find((a) => a.startsWith(`--${key}=`))?.slice(key.length + 3) ?? fallback;
const SIZES = arg('sizes', '5000,50000').split(',').map(Number);
const RUNS = Number(arg('runs', '20'));
const QUERIES = Number(arg('queries', '20'));
const CLUSTERS = 64;
/** The noise's amplitude against the centroid's (1): larger is a harder neighbourhood for the approximate index. */
const NOISE = Number(arg('noise', '1.5'));
const K = 10;
const EF = [40, 100, 200, 400];
const MODEL = 'text-embedding-3-small';
const DIMS = 768;
const RESP = 'INTERPRETATION';
const TEXT_VERSION = 'COGNITIVE_ANALYSIS_V9251';

const url = new URL(process.env.DATABASE_URL ?? '');
if (!['127.0.0.1', 'localhost'].includes(url.hostname) || !/^\/isr_[a-z0-9_]+$/u.test(url.pathname)) {
  throw new Error('isr-retrieval-readiness runs only on a local disposable isr_* database');
}
const db = new pg.Client({ connectionString: url.toString() });
const q = (sql, v = []) => db.query(sql, v);
const ms = (t0) => Number(process.hrtime.bigint() - t0) / 1e6;
const pct = (xs, p) => { const s = [...xs].sort((x, y) => x - y); return Number(s[Math.min(s.length - 1, Math.floor(p * s.length))].toFixed(2)); };
const stat = (xs) => ({ medianMs: pct(xs, 0.5), p95Ms: pct(xs, 0.95), maxMs: pct(xs, 1) });

// The deterministic vector of item n of cluster c (SQL, so 50 000 x 768 floats never cross the wire).
// h(x) = fract(sin(x) * 43758.5453) - 0.5: a fixed pseudo-random value per (seed, coordinate), so centroids and noise span
// all 768 dimensions (a plain phase-shifted sine would lie in a 2-dimensional subspace and make every neighbourhood trivial).
const H = (x) => `((sin(${x}) * 43758.5453) - floor(sin(${x}) * 43758.5453) - 0.5)`;
const VECTOR_SQL = (n, c) => `(SELECT array_agg((${H(`(${c})::float8 * 12.9898 + j * 78.233`)} + ${NOISE} * ${H(`(${n})::float8 * 39.3467 + j * 11.135 + 0.5`)})::real ORDER BY j)
                                FROM generate_series(1, ${DIMS}) j)`;

async function replica(work) {
  await q('BEGIN');
  await q("SET LOCAL session_replication_role = 'replica'");
  try { await work(); await q('COMMIT'); } catch (e) { await q('ROLLBACK'); throw e; }
}

async function person() {
  const u = randomUUID();
  await q('INSERT INTO auth.users(id) VALUES ($1)', [u]);
  const granted = (await q('SELECT outcome FROM public.server_grant_cognitive_consent_v1($1, $2, $3)', [u, randomUUID(), TEXT_VERSION])).rows[0].outcome;
  if (granted !== 'GRANTED') throw new Error(`consent: ${granted}`);
  const mode = (await q("SELECT outcome FROM cognition_private.operator_set_activation_mode_v1($1, $2, 'ACTIVE', 'ISR_READINESS')", [u, RESP])).rows[0].outcome;
  if (mode !== 'CHANGED') throw new Error(`mode: ${mode}`);
  const s = randomUUID();
  await q("INSERT INTO public.conversation_sessions (id, user_id, status, channel) VALUES ($1, $2, 'ACTIVE', 'TEXT')", [s, u]);
  return { u, s };
}

async function corpus(size) {
  const p = await person();
  const t0 = process.hrtime.bigint();
  await replica(async () => {
    await q(`INSERT INTO public.hypotheses (id, user_id, statement, type, domain, scope, origin, status)
             SELECT gen_random_uuid(), $1, 'synthetic reading ' || n, 'BEHAVIORAL', 'GENERAL',
                    CASE WHEN n % 100 = 0 THEN 'CONVERSATION_SESSION:' || $2::text ELSE 'PERSONAL' END, 'SYSTEM_GENERATED', 'CANDIDATE'
               FROM generate_series(1, $3) n`, [p.u, p.s, size]);
    await q(`INSERT INTO public.reading_retrieval_terms (hypothesis_id, user_id, term)
             SELECT h.id, h.user_id, 'term' || (substr(h.statement, 19)::int % 500) FROM public.hypotheses h WHERE h.user_id = $1`, [p.u]);
    // The vectors, keyed to each item's CURRENT digest (the search joins on it), written with the fence trigger off: this is
    // a synthetic load, not the writer under test (the writer is verify-migration-0243 / 0250's).
    await q(`INSERT INTO cognition_private.knowledge_embeddings (user_id, item_kind, item_id, hypothesis_id, embedding_model, dimensions, text_format, content_sha256, embedding)
             SELECT $1, 'READING', i.item_id, i.item_id, $2, $3, 1, i.content_sha256,
                    ${VECTOR_SQL('x.n', '(x.n % ' + CLUSTERS + ')')}::extensions.vector
               FROM cognition_private.knowledge_items_v1($1, 'READING', NULL) i
               JOIN (SELECT h.id, substr(h.statement, 19)::int AS n FROM public.hypotheses h WHERE h.user_id = $1) x ON x.id = i.item_id`,
    [p.u, MODEL, DIMS]);
  });
  const loadMs = ms(t0);
  const stored = Number((await q('SELECT count(*) n FROM cognition_private.knowledge_embeddings WHERE user_id = $1', [p.u])).rows[0].n);
  if (stored !== size) throw new Error(`corpus: ${stored} vectors for ${size} Readings`);
  return { ...p, loadMs };
}

// Query i: a fresh deterministic member of cluster i (not a stored item: its own noise seed is beyond the corpus).
async function queryVector(i) {
  return (await q(`SELECT ${VECTOR_SQL(`(10000000 + ${i})`, `(${i * 7} % ${CLUSTERS})`)} AS v`)).rows[0].v;
}

async function asPerson(u, sql, v) {
  await q('BEGIN');
  try {
    await q('SET LOCAL ROLE authenticated');
    await q("SELECT set_config('request.jwt.claims', $1, true)", [JSON.stringify({ sub: u, role: 'authenticated' })]);
    return (await q(sql, v)).rows;
  } finally { await q('ROLLBACK'); }
}

/** Where the hybrid query's time goes: the item listing, the item listing with the read bar, the exact cosine scan alone. */
async function breakdown(p, query) {
  const time = async (sql, v) => { await q(sql, v); const xs = []; for (let i = 0; i < 5; i += 1) { const t0 = process.hrtime.bigint(); await q(sql, v); xs.push(ms(t0)); } return pct(xs, 0.5); };
  return {
    itemsMedianMs: await time("SELECT count(*) FROM cognition_private.knowledge_items_v1($1, 'READING', NULL)", [p.u]),
    itemsWithReadBarMedianMs: await time("SELECT count(*) FROM cognition_private.knowledge_items_v1($1, 'READING', NULL) i WHERE NOT cognition_private.knowledge_item_barred_v1($1, i.item_kind, i.item_id, i.session_id)", [p.u]),
    exactCosineScanMedianMs: await time('SELECT max(1 - (embedding OPERATOR(extensions.<=>) $2::real[]::extensions.vector)) FROM cognition_private.knowledge_embeddings WHERE user_id = $1', [p.u, query]),
  };
}

async function latency(p, queries) {
  const search = [];
  const consumer = [];
  const terms = ['term7', 'term42'];
  const runSearch = (v) => q(`SELECT * FROM public.server_unified_retrieval_v1($1, $2, $3, $4, $5, $6, ARRAY['READING'], NULL, $7, NULL, 32)`, [p.u, RESP, terms, v, MODEL, DIMS, p.s]);
  const runConsumer = (v) => asPerson(p.u, 'SELECT id, retrieval_rank FROM public.get_my_unified_reading_context_v1($1, $2, $3, $4, $5, 32)', [p.s, terms, v, MODEL, DIMS]);
  await runSearch(queries[0]); await runConsumer(queries[0]);
  let answered = 0;
  for (let r = 0; r < RUNS; r += 1) {
    const v = queries[r % queries.length];
    let t0 = process.hrtime.bigint(); const rows = (await runSearch(v)).rows; search.push(ms(t0));
    answered = Math.max(answered, rows.length);
    t0 = process.hrtime.bigint(); await runConsumer(v); consumer.push(ms(t0));
  }
  const plan = (await q(`EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON) SELECT * FROM public.server_unified_retrieval_v1($1, $2, $3, $4, $5, $6, ARRAY['READING'], NULL, $7, NULL, 32)`,
    [p.u, RESP, terms, queries[0], MODEL, DIMS, p.s])).rows[0]['QUERY PLAN'][0];
  return { unifiedSearch: stat(search), replyConsumer: stat(consumer), candidatesReturned: answered, searchPlanTopNode: plan.Plan['Node Type'],
    sharedBuffersHit: plan.Plan['Shared Hit Blocks'], sharedBuffersRead: plan.Plan['Shared Read Blocks'] };
}

const KNN = 'SELECT item_id FROM cognition_private.knowledge_embeddings WHERE user_id = $1 ORDER BY embedding OPERATOR(extensions.<=>) $2::real[]::extensions.vector LIMIT ' + K;

async function recall(p, queries) {
  const exact = [];
  const exactMs = [];
  await q('BEGIN');
  try {
    await q('SET LOCAL enable_indexscan = off');
    await q('SET LOCAL enable_bitmapscan = off');
    const plan = (await q(`EXPLAIN ${KNN}`, [p.u, queries[0]])).rows.map((r) => r['QUERY PLAN']).join(' ');
    if (/hnsw/u.test(plan)) throw new Error('the brute-force baseline used the index');
    for (const v of queries) { const t0 = process.hrtime.bigint(); exact.push((await q(KNN, [p.u, v])).rows.map((r) => r.item_id)); exactMs.push(ms(t0)); }
  } finally { await q('ROLLBACK'); }
  const ann = [];
  for (const ef of EF) {
    const hits = [];
    const annMs = [];
    let indexUsed = false;
    await q('BEGIN');
    try {
      await q(`SET LOCAL hnsw.ef_search = ${ef}`);
      await q("SET LOCAL hnsw.iterative_scan = 'relaxed_order'");
      await q('SET LOCAL enable_seqscan = off');
      await q('SET LOCAL enable_sort = off');
      indexUsed = /cognition_knowledge_embeddings_hnsw_idx/u.test((await q(`EXPLAIN ${KNN}`, [p.u, queries[0]])).rows.map((r) => r['QUERY PLAN']).join(' '));
      await q(KNN, [p.u, queries[0]]);
      for (let i = 0; i < queries.length; i += 1) {
        const t0 = process.hrtime.bigint();
        const got = (await q(KNN, [p.u, queries[i]])).rows.map((r) => r.item_id);
        annMs.push(ms(t0));
        const truth = new Set(exact[i]);
        hits.push(got.filter((id) => truth.has(id)).length / K);
      }
    } finally { await q('ROLLBACK'); }
    ann.push({ efSearch: ef, indexUsed, recallAt10: Number((hits.reduce((x, y) => x + y, 0) / hits.length).toFixed(4)), minRecallAt10: Math.min(...hits), latency: stat(annMs) });
  }
  return { bruteForce: stat(exactMs), hnsw: ann };
}

async function main() {
  await db.connect();
  const version = (await q("SELECT extversion FROM pg_extension WHERE extname = 'vector'")).rows[0]?.extversion;
  if (!version) throw new Error('pgvector is required');
  const index = (await q("SELECT indexdef FROM pg_indexes WHERE indexname = 'cognition_knowledge_embeddings_hnsw_idx'")).rows[0]?.indexdef;
  const installed = (await q("SELECT 1 FROM cognition_private.consent_texts WHERE version = $1 AND is_current", [TEXT_VERSION])).rowCount === 1;
  if (!installed) await q("SELECT * FROM cognition_private.install_consent_text_v1($1, 'نص موافقة اصطناعي للاختبار', 'synthetic test consent text')", [TEXT_VERSION]);
  const queries = [];
  for (let i = 0; i < QUERIES; i += 1) queries.push(await queryVector(i));
  const results = [];
  for (const size of SIZES) {
    const p = await corpus(size);
    const other = await corpus(size);
    const t0 = process.hrtime.bigint();
    await q('ANALYZE cognition_private.knowledge_embeddings');
    await q('ANALYZE public.hypotheses');
    const analyzeMs = ms(t0);
    const total = Number((await q('SELECT count(*) n FROM cognition_private.knowledge_embeddings')).rows[0].n);
    results.push({ readingsPerPerson: size, vectorsInTable: total, loadMs: Number((p.loadMs + other.loadMs).toFixed(0)), analyzeMs: Number(analyzeMs.toFixed(0)),
      ...(await latency(p, queries)), costBreakdown: await breakdown(p, queries[0]), recall: await recall(p, queries) });
    process.stderr.write(`size ${size} done\n`);
  }
  console.log(JSON.stringify({
    evidence: 'ISR-01 WP1.7 retrieval readiness', vectors: `DETERMINISTIC FAKE VECTORS ONLY (SQL sine hash, ${CLUSTERS} clusters, noise amplitude ${NOISE}); no embedding provider called, no key read, no cost`,
    postgres: (await q('SHOW server_version')).rows[0].server_version, pgvector: version, index, dimensions: DIMS, k: K, runs: RUNS, queries: QUERIES, results,
  }, null, 2));
}

main().then(() => db.end(), async (e) => { console.error(e); await db.end().catch(() => undefined); process.exit(1); });
