#!/usr/bin/env node
// INTEL-SEMANTIC-REVIEW-01, ARC 1 stage 1, WP1.7 / B-1 (migrations 0243 / 0251 / 0259) - RETRIEVAL READINESS EVIDENCE on real
// pgvector, BEFORE and AFTER the set-based read bar, on the SAME data and the SAME machine.
//
// DETERMINISTIC FAKE VECTORS ONLY. No embedding provider is called, no key is read, nothing costs anything: every vector is
// computed inside PostgreSQL from a fixed sine hash (a clustered synthetic corpus: CLUSTERS centroids, each item its
// centroid plus its own deterministic noise of amplitude NOISE). The numbers measure the ENGINE (the plan, the bar, the
// scan), never the semantic quality of any embedding model. Every text is placeholder text.
//
// Three commands (run ONLY on a disposable isr_* clone; it refuses anything else):
//   build    --sizes=500,5000,50000 --state=<file.json>
//            per size, one synthetic person with that many Readings (768-dim vectors in cognition_private.knowledge_embeddings
//            keyed to each Reading's CURRENT digest, word terms) and a tenth as many Memories, carrying EVERY read-bar reason
//            at scale (B-1): Reading marks (0.5 %), Readings of a deleted conversation (1 %), an owner deletion's lineage
//            closure (0.5 %), Readings resting only on a FORGOTTEN Memory (0.5 %, derived) beside Readings that keep another
//            support (not barred), forgotten Memories (5 % of Memories); plus a second person of the same size (the global
//            HNSW index holds other people's rows too). Writes the synthetic ids to <file.json> (outside the repository).
//   exclude  --state=<file.json>  (a corpus built before 0255: adds 0255's excluded Readings to the FULL people, as build does)
//   measure  --state=<file.json> --raw=<file.json> --plans=<dir> [--runs=20] [--runs-large=10] [--queries=20]
//            [--concurrency=1,4,8] [--per-client=10] [--per-client-large=3]
//            measures whichever bar the database carries (per-item: knowledge_item_barred_v1; set-based: 0259's
//            unbarred_knowledge_items_v1) - p50 / p95 of the bar alone and of the full hybrid query (the engine and the
//            authenticated reply consumer), the concurrency effect (1 / 4 / 8 parallel clients), the EXPLAIN (ANALYZE,
//            BUFFERS) plans (the hybrid's inner statements through auto_explain), the meaning stage against an exact
//            brute-force cosine ranking, and each query's ranked result (kept in <raw> outside the repository, for compare).
//   compare  --before=<raw.json> --after=<raw.json> --out=<report.json>
//            AGGREGATES ONLY: the before / after table, identical unbarred sets, recall@10 of every query's ranked result
//            after vs before, and the meaning stage's exactness.
//
//   DATABASE_URL=postgres://postgres:postgres@127.0.0.1:55640/isr_<tag>_bench node scripts/intel-semantic-review-01/isr-retrieval-readiness.mjs build --state=...

import { randomUUID } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import process from 'node:process';
import pg from 'pg';

const command = process.argv[2];
const arg = (key, fallback) => process.argv.find((a) => a.startsWith(`--${key}=`))?.slice(key.length + 3) ?? fallback;
const CLUSTERS = 64;
const NOISE = Number(arg('noise', '1.5'));
const K = 10;
const MODEL = 'text-embedding-3-small';
const DIMS = 768;
const TEXT_VERSION = 'COGNITIVE_ANALYSIS_V9251';
const TERMS = ['term7', 'term42'];

const ms = (t0) => Number(process.hrtime.bigint() - t0) / 1e6;
const pct = (xs, p) => { const s = [...xs].sort((x, y) => x - y); return Number(s[Math.min(s.length - 1, Math.max(0, Math.ceil(p * s.length) - 1))].toFixed(2)); };
const stat = (xs) => ({ n: xs.length, p50Ms: pct(xs, 0.5), p95Ms: pct(xs, 0.95), maxMs: pct(xs, 1) });

function connect() {
  const url = new URL(process.env.DATABASE_URL ?? '');
  if (!['127.0.0.1', 'localhost'].includes(url.hostname) || !/^\/isr_[a-z0-9_]+$/u.test(url.pathname)) {
    throw new Error('isr-retrieval-readiness runs only on a local disposable isr_* database');
  }
  return new pg.Client({ connectionString: url.toString() });
}
const db = command === 'compare' ? null : connect();
const q = (sql, v = [], on = db) => on.query(sql, v);

// The deterministic vector of item n of cluster c (SQL, so 50 000 x 768 floats never cross the wire).
// h(x) = fract(sin(x) * 43758.5453) - 0.5: a fixed pseudo-random value per (seed, coordinate), so centroids and noise span
// all 768 dimensions (a plain phase-shifted sine would lie in a 2-dimensional subspace and make every neighbourhood trivial).
const H = (x) => `((sin(${x}) * 43758.5453) - floor(sin(${x}) * 43758.5453) - 0.5)`;
const VECTOR_SQL = (n, c) => `(SELECT array_agg((${H(`(${c})::float8 * 12.9898 + j * 78.233`)} + ${NOISE} * ${H(`(${n})::float8 * 39.3467 + j * 11.135 + 0.5`)})::real ORDER BY j)
                                FROM generate_series(1, ${DIMS}) j)`;
/** 0255 (B-4) exclusions for a FULL person ($2), only where 0255 is installed: 0.5% of the Readings. Also run by `exclude`. */
const has0255 = async () => (await q("SELECT to_regclass('cognition_private.sensitive_inference_exclusions') IS NOT NULL AS t")).rows[0].t;
const EXCLUSIONS_SQL = `INSERT INTO cognition_private.sensitive_inference_exclusions (user_id, subject_kind, subject_id, hypothesis_id, rule_version, categories)
  SELECT $1::uuid, 'READING', h.id, h.id, 'readiness', ARRAY['HEALTH'] FROM public.hypotheses h
   WHERE $2::boolean AND to_regclass('cognition_private.sensitive_inference_exclusions') IS NOT NULL
     AND h.user_id = $1 AND substr(h.statement, 19)::int % 200 = 31 ON CONFLICT DO NOTHING`;

async function replica(work) {
  await q('BEGIN');
  await q("SET LOCAL session_replication_role = 'replica'");
  try { await work(); await q('COMMIT'); } catch (e) { await q('ROLLBACK'); throw e; }
}

// ------------------------------------------------------------------------------------------------------------------ build
async function person() {
  const u = randomUUID();
  await q('INSERT INTO auth.users(id) VALUES ($1)', [u]);
  const granted = (await q('SELECT outcome FROM public.server_grant_cognitive_consent_v1($1, $2, $3)', [u, randomUUID(), TEXT_VERSION])).rows[0].outcome;
  if (granted !== 'GRANTED') throw new Error(`consent: ${granted}`);
  const [s, deleted] = [randomUUID(), randomUUID()];
  await q("INSERT INTO public.conversation_sessions (id, user_id, status, channel) VALUES ($1, $2, 'ACTIVE', 'TEXT'), ($3, $2, 'ACTIVE', 'TEXT')", [s, u, deleted]);
  return { u, s, deleted };
}

async function corpus(size, forgetting) {
  const p = await person();
  const t0 = process.hrtime.bigint();
  const memories = Math.max(10, Math.floor(size / 10));
  await replica(async () => {
    await q(`INSERT INTO public.memories (id, user_id, type, content, source, confidence, importance, status)
             SELECT gen_random_uuid(), $1, 'PERSONAL_FACT', 'synthetic memory ' || n, 'USER_STATED', 0.9, 0.5, 'ACTIVE'
               FROM generate_series(1, $2) n`, [p.u, memories]);
    // Memories numbered by their content; every 20th is FORGOTTEN (the 0235 mark; its row stays ACTIVE here, so the bar alone
    // must exclude it and the Readings resting only on it).
    await q(`CREATE TEMP TABLE bench_mem ON COMMIT DROP AS
             SELECT m.id, substr(m.content, 18)::int AS n FROM public.memories m WHERE m.user_id = $1`, [p.u]);
    const forgotten = '(SELECT b.id FROM bench_mem b WHERE b.n = 20)';
    const kept = '(SELECT b.id FROM bench_mem b WHERE b.n = 1)';
    await q(`INSERT INTO public.hypotheses (id, user_id, statement, type, domain, scope, origin, status, supporting_evidence_ids)
             SELECT gen_random_uuid(), $1, 'synthetic reading ' || n, 'BEHAVIORAL', 'GENERAL',
                    CASE WHEN n % 100 = 0 THEN 'CONVERSATION_SESSION:' || $2::text
                         WHEN n % 100 = 50 THEN 'CONVERSATION_SESSION:' || $3::text ELSE 'PERSONAL' END,
                    'SYSTEM_GENERATED', 'CANDIDATE',
                    CASE WHEN n % 200 = 21 THEN ARRAY['memory:' || ${forgotten}::text]
                         WHEN n % 200 = 22 THEN ARRAY['memory:' || ${forgotten}::text, 'memory:' || ${kept}::text]
                         ELSE '{}'::text[] END
               FROM generate_series(1, $4) n`, [p.u, p.s, p.deleted, size]);
    await q(`INSERT INTO public.reading_retrieval_terms (hypothesis_id, user_id, term)
             SELECT h.id, h.user_id, 'term' || (substr(h.statement, 19)::int % 500) FROM public.hypotheses h WHERE h.user_id = $1`, [p.u]);
    // THE BAR REASONS (each a real 0235 / 0237 row, written with the guards off: a synthetic load, not the commands under test).
    await q(`INSERT INTO cognition_private.suppression_marks (user_id, subject_kind, subject_id, reason, command_id)
             SELECT $1::uuid, 'SESSION'::text, $2::uuid, 'OWNER_DELETION'::text, gen_random_uuid()
             UNION ALL SELECT $1::uuid, 'MEMORY', b.id, 'OWNER_DELETION', gen_random_uuid() FROM bench_mem b WHERE $3 AND b.n % 20 = 0
             UNION ALL SELECT $1::uuid, 'READING', h.id, 'OWNER_DELETION', gen_random_uuid() FROM public.hypotheses h
                        WHERE h.user_id = $1 AND substr(h.statement, 19)::int % 200 = 7`, [p.u, p.deleted, forgetting]);
    const run = randomUUID();
    await q(`INSERT INTO cognition_private.erasure_runs (id, user_id, origin, subject_kind, subject_id, command_id, state, expanded_at)
             SELECT $1, $2, 'OWNER_DELETION', 'READING', h.id, gen_random_uuid(), 'EXPANDED', clock_timestamp()
               FROM public.hypotheses h WHERE h.user_id = $2 AND h.statement = 'synthetic reading 13'`, [run, p.u]);
    await q(`INSERT INTO cognition_private.erasure_run_subjects (run_id, user_id, kind, id)
             SELECT $1, $2, 'READING', h.id FROM public.hypotheses h WHERE h.user_id = $2 AND substr(h.statement, 19)::int % 200 = 13`, [run, p.u]);
    // 0255 (B-4), where installed: FULL also carries Readings excluded as an unstated sensitive inference (0.5%).
    if (await has0255()) await q(EXCLUSIONS_SQL, [p.u, forgetting]);
    // The vectors, keyed to each item's CURRENT digest (the search joins on it) - barred Readings included, so a bar that
    // misses one would show it.
    await q(`INSERT INTO cognition_private.knowledge_embeddings (user_id, item_kind, item_id, hypothesis_id, embedding_model, dimensions, text_format, content_sha256, embedding)
             SELECT $1, 'READING', i.item_id, i.item_id, $2, $3, 1, i.content_sha256,
                    ${VECTOR_SQL('x.n', '(x.n % ' + CLUSTERS + ')')}::extensions.vector
               FROM cognition_private.knowledge_items_v1($1, 'READING', NULL) i
               JOIN (SELECT h.id, substr(h.statement, 19)::int AS n FROM public.hypotheses h WHERE h.user_id = $1) x ON x.id = i.item_id`,
    [p.u, MODEL, DIMS]);
  });
  const stored = Number((await q('SELECT count(*) n FROM cognition_private.knowledge_embeddings WHERE user_id = $1', [p.u])).rows[0].n);
  if (stored !== size) throw new Error(`corpus: ${stored} vectors for ${size} Readings`);
  return { ...p, size, memories, forgetting, loadMs: Math.round(ms(t0)) };
}

async function build() {
  await db.connect();
  if (!(await q("SELECT extversion FROM pg_extension WHERE extname = 'vector'")).rows[0]) throw new Error('pgvector is required');
  if ((await q('SELECT 1 FROM cognition_private.consent_texts WHERE version = $1 AND is_current', [TEXT_VERSION])).rowCount !== 1) {
    await q("SELECT * FROM cognition_private.install_consent_text_v1($1, 'نص موافقة اصطناعي للاختبار', 'synthetic test consent text')", [TEXT_VERSION]);
  }
  const people = [];
  for (const size of arg('sizes', '500,5000,50000').split(',').map(Number)) {
    // Two people per size, both in the one global index: FULL carries every bar reason (forgotten Memories, so derived
    // Readings exist); PLAIN the same minus the forgotten Memories (the shape of the G2 readiness corpus, where the derived-
    // Reading computation short-circuits).
    people.push({ ...(await corpus(size, true)), variant: 'FULL' });
    people.push({ ...(await corpus(size, false)), variant: 'PLAIN' });
    process.stderr.write(`built ${size}\n`);
  }
  await q('ANALYZE');
  writeFileSync(arg('state'), JSON.stringify({ people }, null, 2));
}

// ---------------------------------------------------------------------------------------------------------------- measure
async function queryVector(i) {
  return (await q(`SELECT ${VECTOR_SQL(`(10000000 + ${i})`, `(${i * 7} % ${CLUSTERS})`)} AS v`)).rows[0].v;
}

/** The bar the database carries now, and the query that applies it to the person's knowledge items. */
async function barShape() {
  const set = (await q("SELECT to_regprocedure('cognition_private.unbarred_knowledge_items_v1(uuid)') IS NOT NULL AS s")).rows[0].s;
  return {
    set,
    sql: set ? 'SELECT i.item_kind, i.item_id FROM cognition_private.unbarred_knowledge_items_v1($1) i'
      : 'SELECT i.item_kind, i.item_id FROM cognition_private.knowledge_items_v1($1, NULL, NULL) i WHERE NOT cognition_private.knowledge_item_barred_v1($1, i.item_kind, i.item_id, i.session_id)',
  };
}

async function asPerson(on, u, sql, v) {
  await on.query('BEGIN');
  try {
    await on.query('SET LOCAL ROLE authenticated');
    await on.query("SELECT set_config('request.jwt.claims', $1, true)", [JSON.stringify({ sub: u, role: 'authenticated' })]);
    return (await on.query(sql, v)).rows;
  } finally { await on.query('ROLLBACK'); }
}

const SEARCH = (resp) => `SELECT item_kind, item_id, rank, similarity, meaning_rank FROM public.server_unified_retrieval_v1($1, '${resp}', $2, $3, $4, $5, ARRAY['READING'], NULL, $6, NULL, 32)`;

async function withPlans(work) {
  const notices = [];
  const listen = (n) => notices.push(n.message);
  db.on('notice', listen);
  await q("LOAD 'auto_explain'");
  await q("SET auto_explain.log_min_duration = 0; SET auto_explain.log_nested_statements = on; SET auto_explain.log_analyze = on; SET auto_explain.log_buffers = on; SET client_min_messages = log");
  try { await work(); } finally {
    await q("SET client_min_messages = notice; SET auto_explain.log_min_duration = -1");
    db.off('notice', listen);
  }
  return notices;
}

const BUDGET_MS = Number(arg('budget-s', '60')) * 1000;
const TIMEOUT_MS = Number(arg('timeout-s', '600')) * 1000;

/** Runs `once` up to `max` times, stopping early when the time budget is spent (at least one run); a statement that exceeds
 *  the timeout is recorded as such - never as a measurement. */
async function timed(once, max) {
  const xs = [];
  const t0 = process.hrtime.bigint();
  for (let i = 0; i < max && (i === 0 || ms(t0) < BUDGET_MS); i += 1) {
    const t = process.hrtime.bigint();
    try { await once(i); } catch (e) {
      if (e.code === '57014') return { ...(xs.length ? stat(xs) : { n: 0 }), timedOut: true, timeoutS: TIMEOUT_MS / 1000 };
      throw e;
    }
    xs.push(ms(t));
  }
  return stat(xs);
}

async function measureSize(p, queries, resp, shape) {
  const runs = Number(arg('runs', '20'));
  const out = { size: p.size, variant: p.variant, memories: p.memories };
  await q(`SET statement_timeout = ${TIMEOUT_MS}`);
  // 1. THE BAR ALONE (the person's unbarred knowledge items), and the items without any bar as the reference cost.
  const barQuery = `SELECT count(*)::int n, md5(string_agg(x.item_kind || ':' || x.item_id::text, ',' ORDER BY x.item_kind, x.item_id)) d FROM (${shape.sql}) x`;
  out.allItems = Number((await q('SELECT count(*) n FROM cognition_private.knowledge_items_v1($1, NULL, NULL)', [p.u])).rows[0].n);
  out.itemsWithoutBar = await timed(() => q('SELECT count(*) FROM cognition_private.knowledge_items_v1($1, NULL, NULL)', [p.u]), 10);
  let last = null;
  out.barAlone = await timed(async () => { last = (await q(barQuery, [p.u])).rows[0]; }, runs);
  if (out.barAlone.timedOut) {
    // The per-item bar did not finish: its cost per item, measured on a sample of the person's Readings, extrapolated -
    // labelled as an estimate, never as a measurement.
    const sample = (await q('SELECT i.item_kind, i.item_id, i.session_id FROM cognition_private.knowledge_items_v1($1, NULL, NULL) i ORDER BY i.item_id LIMIT 20', [p.u])).rows;
    const t = process.hrtime.bigint();
    for (const r of sample) await q('SELECT cognition_private.knowledge_item_barred_v1($1, $2, $3, $4)', [p.u, r.item_kind, r.item_id, r.session_id]);
    const per = ms(t) / sample.length;
    out.barAloneEstimate = { perItemMs: Number(per.toFixed(2)), sampleItems: sample.length, estimatedTotalS: Math.round((per * out.allItems) / 1000) };
    out.skipped = `the bar alone exceeded the ${TIMEOUT_MS / 1000} s statement timeout; the hybrid query contains the bar, so it was not run`;
    await q('SET statement_timeout = 0');
    return out;
  }
  out.unbarredItems = last.n;
  out.unbarredDigest = last.d;
  // 2. THE HYBRID QUERY: the engine (service channel) and the reply consumer (authenticated, the person's own).
  const ranked = [];
  out.hybridSearch = await timed(async (r) => {
    const rows = (await q(SEARCH(resp), [p.u, TERMS, queries[r % queries.length], MODEL, DIMS, p.s])).rows;
    if (r < queries.length) ranked.push(rows.map((x) => ({ id: x.item_id, rank: x.rank, sim: x.similarity === null ? null : Number(x.similarity), mr: x.meaning_rank })));
  }, runs);
  out.replyConsumer = await timed((r) => asPerson(db, p.u, 'SELECT id FROM public.get_my_unified_reading_context_v1($1, $2, $3, $4, $5, 32)',
    [p.s, TERMS, queries[r % queries.length], MODEL, DIMS]), runs);
  // The ranked results of every query (for recall@10 after vs before): the queries the timed loop did not reach are run once
  // (at most 5 queries in all when one query takes more than 10 s).
  for (let r = ranked.length; r < (out.hybridSearch.p50Ms > 10000 ? Math.min(5, queries.length) : queries.length); r += 1) {
    const rows = (await q(SEARCH(resp), [p.u, TERMS, queries[r], MODEL, DIMS, p.s])).rows;
    ranked.push(rows.map((x) => ({ id: x.item_id, rank: x.rank, sim: x.similarity === null ? null : Number(x.similarity), mr: x.meaning_rank })));
  }
  out.ranked = ranked;
  // 3. THE MEANING STAGE against an exact brute-force cosine ranking over the same unbarred Readings (computed once, the
  //    digest above proves it is the set both bars produce; the index off).
  const exact = [];
  await q('BEGIN');
  try {
    await q(`CREATE TEMP TABLE bench_unbarred ON COMMIT DROP AS ${shape.sql.replace('$1', `'${p.u}'::uuid`).replace('$1', `'${p.u}'::uuid`).replace('$1', `'${p.u}'::uuid`)}`);
    await q('SET LOCAL enable_indexscan = off');
    await q('SET LOCAL enable_bitmapscan = off');
    for (let i = 0; i < ranked.length; i += 1) {
      exact.push((await q(`SELECT u.item_id AS id, 1 - (e.embedding OPERATOR(extensions.<=>) $2::real[]::extensions.vector) AS sim
                              FROM bench_unbarred u
                              JOIN cognition_private.knowledge_items_v1($1, 'READING', NULL) i ON i.item_kind = u.item_kind AND i.item_id = u.item_id
                              JOIN cognition_private.knowledge_embeddings e ON e.user_id = $1 AND e.item_kind = 'READING' AND e.item_id = i.item_id
                               AND e.embedding_model = $3 AND e.dimensions = $4 AND e.text_format = 1 AND e.content_sha256 = i.content_sha256
                             ORDER BY sim DESC, u.item_id LIMIT ${K}`, [p.u, queries[i], MODEL, DIMS])).rows.map((x) => ({ id: x.id, sim: Number(x.sim) })));
    }
  } finally { await q('ROLLBACK'); }
  out.exactTop = exact;
  // 4. CONCURRENCY: K parallel clients, each its own connection, each running the hybrid query in a loop (fewer per client
  //    when one query takes more than 10 s).
  out.concurrency = [];
  const slow = out.hybridSearch.p50Ms > 10000;
  for (const k of arg('concurrency', '1,4,8').split(',').map(Number)) {
    const per = slow ? 1 : Number(arg('per-client', '10'));
    const clients = Array.from({ length: k }, () => connect());
    await Promise.all(clients.map((c) => c.connect()));
    const lat = [];
    const t0 = process.hrtime.bigint();
    await Promise.all(clients.map(async (c, ci) => {
      for (let i = 0; i < per; i += 1) {
        const t = process.hrtime.bigint();
        await c.query(SEARCH(resp), [p.u, TERMS, queries[(ci * per + i) % queries.length], MODEL, DIMS, p.s]);
        lat.push(ms(t));
      }
    }));
    const wall = ms(t0);
    await Promise.all(clients.map((c) => c.end()));
    out.concurrency.push({ clients: k, ...stat(lat), wallMs: Math.round(wall), queriesPerSecond: Number((lat.length / (wall / 1000)).toFixed(3)) });
  }
  // 5. PLANS: the bar alone (EXPLAIN ANALYZE BUFFERS) and the hybrid's own statement (auto_explain, nested; statements
  //    shorter than a quarter of the hybrid's median are not logged, so the per-item bar's nested calls do not flood).
  out.plans = { bar: (await q(`EXPLAIN (ANALYZE, BUFFERS) ${barQuery}`, [p.u])).rows.map((r) => r['QUERY PLAN']).join('\n') };
  const notices = await withPlans(async () => {
    await q(`SET auto_explain.log_min_duration = ${Math.max(1, Math.floor(out.hybridSearch.p50Ms / 4))}`);
    await q(SEARCH(resp), [p.u, TERMS, queries[0], MODEL, DIMS, p.s]);
  });
  out.plans.hybrid = notices.map((n) => ({ n, d: Number(/duration: ([\d.]+) ms/u.exec(n)?.[1] ?? 0) }))
    .filter((x) => /WITH items AS MATERIALIZED/u.test(x.n)).sort((x, y) => y.d - x.d)[0]?.n ?? '(no nested plan captured)';
  await q('SET statement_timeout = 0');
  return out;
}

async function measure() {
  await db.connect();
  const state = JSON.parse(readFileSync(arg('state'), 'utf8'));
  const shape = await barShape();
  const resp = (await q('SELECT cognition_private.reply_retrieval_responsibility_v1() r')).rows[0].r;
  const queries = [];
  for (let i = 0; i < Number(arg('queries', '20')); i += 1) queries.push(await queryVector(i));
  const only = arg('sizes', null)?.split(',').map(Number) ?? null;
  const label = shape.set ? 'after' : 'before';
  const plansDir = arg('plans');
  if (plansDir) mkdirSync(plansDir, { recursive: true });
  const rawPath = arg('raw');
  const prior = (() => { try { return JSON.parse(readFileSync(rawPath, 'utf8')); } catch { return null; } })();
  const results = prior?.label === label ? prior.results : [];
  for (const p of state.people.filter((x) => only === null || only.includes(x.size))) {
    if (results.some((r) => r.size === p.size && r.variant === p.variant)) continue;   // resumable
    // The person's retrieval responsibility ACTIVE (whichever responsibility the database names: INTERPRETATION before 0259,
    // RETRIEVAL after - DEC-16); the operator act, as a synthetic person on a disposable clone.
    await q("SELECT * FROM cognition_private.operator_set_activation_mode_v1($1, $2, 'ACTIVE', 'ISR_READINESS')", [p.u, resp]);
    const r = await measureSize(p, queries, resp, shape);
    if (plansDir && r.plans) {
      writeFileSync(join(plansDir, `${label}_${r.size}_${r.variant}_bar.txt`), r.plans.bar);
      writeFileSync(join(plansDir, `${label}_${r.size}_${r.variant}_hybrid.txt`), r.plans.hybrid);
      delete r.plans;
    }
    results.push(r);
    writeFileSync(rawPath, JSON.stringify({
      label, setBasedBar: shape.set, responsibility: resp, postgres: (await q('SHOW server_version')).rows[0].server_version,
      pgvector: (await q("SELECT extversion FROM pg_extension WHERE extname = 'vector'")).rows[0].extversion, results,
    }, null, 2));
    process.stderr.write(`measured ${p.size} ${p.variant}\n`);
  }
}

// ---------------------------------------------------------------------------------------------------------------- compare
const strip = (s) => (s ? { n: s.n, p50Ms: s.p50Ms ?? null, p95Ms: s.p95Ms ?? null, maxMs: s.maxMs ?? null, ...(s.timedOut ? { timedOut: true, timeoutS: s.timeoutS } : {}),
  ...(s.queriesPerSecond !== undefined ? { queriesPerSecond: s.queriesPerSecond } : {}) } : null);
function compare() {
  const before = JSON.parse(readFileSync(arg('before'), 'utf8'));
  const after = JSON.parse(readFileSync(arg('after'), 'utf8'));
  // The meaning stage is exact: every returned row's meaning rank r (<= 10) is the exact ranking's r-th item, same cosine.
  const exactness = (side) => {
    if (!side.ranked) return null;
    let checked = 0;
    let agree = 0;
    side.ranked.forEach((rr, i) => rr.forEach((x) => {
      if (x.mr === null || x.mr > K) return;
      checked += 1;
      const e = side.exactTop[i][x.mr - 1];
      if (e && e.id === x.id && Math.abs(e.sim - x.sim) < 1e-6) agree += 1;
    }));
    return { returnedRowsWithMeaningRankAtMost10: checked, agreeWithExactRanking: agree };
  };
  const ratio = (x, y) => (x?.p50Ms && y?.p50Ms ? Number((x.p50Ms / y.p50Ms).toFixed(1)) : null);
  const rows = before.results.map((b) => {
    const a = after.results.find((x) => x.size === b.size && x.variant === b.variant);
    const row = {
      variant: b.variant, readingsPerPerson: b.size, memoriesPerPerson: b.memories, knowledgeItems: b.allItems,
      itemsWithoutBar: { before: strip(b.itemsWithoutBar), after: strip(a.itemsWithoutBar) },
      barAlone: { before: strip(b.barAlone), after: strip(a.barAlone), speedupP50: ratio(b.barAlone, a.barAlone),
        ...(b.barAloneEstimate ? { beforeEstimate: b.barAloneEstimate } : {}) },
      hybridSearch: { before: strip(b.hybridSearch), after: strip(a.hybridSearch), speedupP50: ratio(b.hybridSearch, a.hybridSearch) },
      replyConsumer: { before: strip(b.replyConsumer), after: strip(a.replyConsumer), speedupP50: ratio(b.replyConsumer, a.replyConsumer) },
      concurrency: (a.concurrency ?? []).map((x) => ({ clients: x.clients, before: strip(b.concurrency?.find((y) => y.clients === x.clients)), after: strip(x) })),
      meaningStageVsExactBruteForce: { before: exactness(b), after: exactness(a) },
      unbarredItemsAfter: a.unbarredItems,
    };
    if (b.skipped) {
      row.beforeNotComparable = b.skipped;
      return row;
    }
    const recall = b.ranked.map((rb, i) => {
      const top = new Set(rb.slice(0, K).map((x) => x.id));
      const got = a.ranked[i].slice(0, K).filter((x) => top.has(x.id)).length;
      return top.size === 0 ? (a.ranked[i].length === 0 ? 1 : 0) : got / top.size;
    });
    row.unbarredItems = { before: b.unbarredItems, after: a.unbarredItems, identicalSet: b.unbarredDigest === a.unbarredDigest };
    row.queries = b.ranked.length;
    row.recallAt10AfterVsBefore = { mean: Number((recall.reduce((x, y) => x + y, 0) / recall.length).toFixed(4)), min: Math.min(...recall) };
    row.rankedResultsIdentical = b.ranked.every((rb, i) => JSON.stringify(rb.map((x) => [x.id, x.rank])) === JSON.stringify(a.ranked[i].map((x) => [x.id, x.rank])));
    return row;
  });
  writeFileSync(arg('out'), JSON.stringify({
    evidence: 'ISR-01 B-1 set-based read bar: retrieval performance before and after, same data, same machine',
    vectors: `DETERMINISTIC FAKE VECTORS ONLY (SQL sine hash, ${CLUSTERS} clusters, noise amplitude ${NOISE}); no provider called, no key read, no cost`,
    corpus: {
      FULL: ['READING mark 0.5%', 'Readings of a deleted conversation 1%', 'owner-deletion lineage closure 0.5%',
        'Readings resting only on a forgotten Memory 0.5% (derived, barred)', 'Readings resting on a forgotten and a kept Memory 0.5% (not barred)',
        'forgotten Memories 5% of Memories', 'Memories = Readings / 10', 'Readings excluded as an unstated sensitive inference 0.5% (0255, B-4)'],
      PLAIN: 'the same without forgotten Memories (the G2 readiness corpus shape: the derived-Reading computation short-circuits)',
      people: 'both variants of every size live in one database and one global HNSW index',
    },
    method: { budgetPerMetricS: BUDGET_MS / 1000, statementTimeoutS: TIMEOUT_MS / 1000, note: 'a metric runs up to its run count or until its time budget is spent (at least once); a timeout is recorded, never a figure' },
    before: { setBasedBar: before.setBasedBar, responsibility: before.responsibility }, after: { setBasedBar: after.setBasedBar, responsibility: after.responsibility },
    postgres: after.postgres, pgvector: after.pgvector, k: K, results: rows,
  }, null, 2));
}

/** A corpus built before 0255 was installed gains 0255's reason afterwards (the same rows `build` writes where it is). */
async function exclude() {
  await db.connect();
  if (!(await has0255())) throw new Error('0255 is not installed');
  const { people } = JSON.parse(readFileSync(arg('state'), 'utf8'));
  for (const p of people) await q(EXCLUSIONS_SQL, [p.u, p.variant === 'FULL']);
  await q('ANALYZE cognition_private.sensitive_inference_exclusions');
}

const main = command === 'build' ? build : command === 'exclude' ? exclude : command === 'measure' ? measure : command === 'compare' ? async () => compare() : null;
if (!main) { console.error('usage: build | exclude | measure | compare'); process.exit(2); }
main().then(() => db?.end(), async (e) => { console.error(e); await db?.end().catch(() => undefined); process.exit(1); });
