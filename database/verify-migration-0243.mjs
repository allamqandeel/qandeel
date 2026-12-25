// Real-PostgreSQL verifier for migration 0243 (INTEL-SEMANTIC-REVIEW-01, ARC 1, WP1.7: unified retrieval - the first, inert
// slice). It REFUSES to run without the pgvector extension: every meaning scenario exercises pgvector's own vector type,
// its cosine operator and a real HNSW index (the Product Owner's directive of 2026-12-15 §3 B). Synthetic data only: no
// provider is called; the vectors are deterministic fixtures whose cosines are computed here and compared.
//
//   C0  catalogue: pgvector present (its version printed); the vectors are extensions.vector(768); a valid HNSW index with
//       vector_cosine_ops; default-deny, postgres-owned, registered ACCOUNT_CASCADE, cascading from every item kind; 0236's
//       write fence installed; the search STABLE; the three server functions service_role's only; 0237's live erasure
//       carries the 0238 / 0239 / 0240 / 0242 / 0243 edits
//   D1  embed once per content digest: RECORDED, then DUPLICATE (no-op); another item of the same text REUSED with no
//       vector sent; NEEDS_VECTOR when none exists; a stale digest refused; a changed text REPLACES (one current vector)
//   M1  REAL cosine ordering: the database's similarities (pgvector <=>) equal the cosines computed here (1e-5) and its
//       meaning ranks follow the computed order; the HNSW index is usable by pgvector's planner for that operator
//   H1  the staged hybrid search and its explanation: WORDS, MEANING, STRUCTURE, TIME per hit, ordered by strength
//   H2  the relevance cut: time alone never makes a candidate; meaning offers its evidence head (0227's sqrt(2 ln n)), else
//       the nearest alone; the consumer's limit is honoured and required
//   H3  candidates only: the search writes nothing anywhere (a census of every knowledge table before and after)
//   L1  modes: LEGACY (the default) and HELD - the writer records nothing, the work reader and the search answer nothing
//   F1  the fences: a deleted item is excluded at once (read fence) and refused by the writer; a pause keeps retrieval but
//       refuses embedding; a withdrawal answers nothing; a stale epoch is DISCARDED_CONSENT_CHANGED; a direct insert of a
//       barred item's vector is refused by 0236's trigger
//   R1  RACE command-first: the writer waits for the deletion's transaction, then records nothing
//   R2  RACE writer-first: the deletion waits for the writer's transaction; then the vector is never searched and the
//       erasure removes it
//   X1  deletion by item through 0237: a Reading, a Memory and a topic deleted by the person lose their vectors in the
//       run (the other items keep theirs)
//   X2  the 30-day consent erasure removes every knowledge vector of the person, the kept explicit Memory's included
//   N1  NEGATIVE CONTROL: the search without its read bar supplies a deleted item
//   N2  NEGATIVE CONTROL: the search without its mode check answers for a LEGACY person
//   N3  NEGATIVE CONTROL: 0237 without 0243's edits ends a consent erasure with the explicit Memory's vector standing
//   N4  NEGATIVE CONTROL: the writer without its digest check replaces a vector on a duplicate request
//   N5  NEGATIVE CONTROL: without the writer's fence AND the trigger, a deleted item's vector would be recorded
//   N6  NEGATIVE CONTROL: the cut weakened to admit TIME supplies a candidate with no relevance evidence
//   N7  NEGATIVE CONTROL: pgvector's L2 operator in place of the cosine operator breaks the computed cosine order
//   A1  the account erasure removes every vector with the account; nothing remains
import './before-one-path.mjs'; // 0304 (declared): a person as they stood before the one path began with the agreement
import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import process from 'node:process';
import pg from 'pg';
import { createScenarioReport } from './verifier-scenarios.mjs';
import { runVerifier } from './public-runtime-verifier-support.mjs';
import { SEARCH_BAR_WEAKENING_0259, setBasedBar0259Applied } from './isr-01-0259-anchor.mjs';

const URL_ = process.env.DATABASE_URL;
const a = new pg.Client({ connectionString: URL_ });
const b = new pg.Client({ connectionString: URL_ });
const c = new pg.Client({ connectionString: URL_ });
const q = (sql, v = []) => a.query(sql, v);
const rows = async (sql, v = []) => (await a.query(sql, v)).rows;
const one = async (sql, v = []) => (await rows(sql, v))[0];
const committedUsers = [];
const TEXT_VERSION = 'COGNITIVE_ANALYSIS_V9243';
let textInstalled = false;
const MODEL = 'text-embedding-3-small';
const DIMS = 768;
const RESP = 'INTERPRETATION';
const TABLE = 'cognition_private.knowledge_embeddings';
const SEARCH = 'public.server_unified_retrieval_v1(uuid,text,text[],real[],text,integer,text[],uuid,uuid,timestamptz,integer)';
const WRITER = 'public.server_record_knowledge_embedding_v1(uuid,text,bigint,text,uuid,text,integer,text,real[])';
const WORK = 'public.server_read_knowledge_embedding_work_v1(uuid,text,text,integer,integer)';
const STEP = 'cognition_private.erasure_step_v1(cognition_private.erasure_runs,integer)';
const REMAINING = 'cognition_private.erasure_remaining_v1(cognition_private.erasure_runs)';

// ------------------------------------------------------------------------------------------------------------ vectors
/** A 768-dimension fixture vector of norm `norm` at cosine `cos` to the query axis e0 (its rest on axis `axis`). */
function vec(cos, norm = 1, axis = 1) {
  const v = new Array(DIMS).fill(0);
  v[0] = norm * cos;
  v[axis] = norm * Math.sqrt(Math.max(0, 1 - cos * cos));
  if (cos === 1) v[axis] = 0;
  return v;
}
const QUERY = (() => { const v = new Array(DIMS).fill(0); v[0] = 1; return v; })();
const cosine = (x, y) => {
  let d = 0; let nx = 0; let ny = 0;
  for (let i = 0; i < x.length; i += 1) { d += x[i] * y[i]; nx += x[i] * x[i]; ny += y[i] * y[i]; }
  return d / Math.sqrt(nx * ny);
};
const sha = (t) => createHash('sha256').update(t, 'utf8').digest('hex');

// ------------------------------------------------------------------------------------------------------------ helpers
async function server(sql, v = [], client = a) {
  await client.query('SET ROLE service_role');
  try { return (await client.query(sql, v)).rows; } finally { await client.query('RESET ROLE').catch(() => undefined); }
}
const command = (fn, u, extra = [], client = b) => client.query(`SELECT * FROM public.${fn}($1, $2${extra.map((_, i) => `, $${i + 3}`).join('')})`, [u, randomUUID(), ...extra]);
const suppress = async (u, kind, ids, client = b) => (await command('server_suppress_cognitive_subjects_v1', u, [kind, ids], client)).rows[0].outcome;
const setMode = async (u, mode, responsibility = RESP) => (await one(
  "SELECT outcome FROM cognition_private.operator_set_activation_mode_v1($1, $2, $3, 'VERIFY_0243')", [u, responsibility, mode])).outcome;
const epochOf = async (u) => Number((await server('SELECT epoch FROM public.server_cognition_begin_v1($1)', [u]))[0].epoch);
const digestOf = async (u, kind, id) => (await one('SELECT content_sha256 FROM cognition_private.knowledge_items_v1($1, $2, $3)', [u, kind, id]))?.content_sha256;
/** The writer, as the API calls it (service_role). `vector` null: reuse by digest. */
async function record(u, kind, id, vector, { digest = null, epoch = null, client = a, responsibility = RESP } = {}) {
  const d = digest ?? await digestOf(u, kind, id) ?? '0'.repeat(64);
  const e = epoch ?? await epochOf(u);
  return (await server(`SELECT outcome FROM ${WRITER.replace(/\(.*$/u, '')}($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
    [u, responsibility, e, kind, id, MODEL, DIMS, d, vector], client))[0].outcome;
}
async function search(u, { terms = [], query = QUERY, kinds = null, thread = null, session = null, since = null, limit = 32, responsibility = RESP } = {}) {
  return server(`SELECT * FROM ${SEARCH.replace(/\(.*$/u, '')}($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
    [u, responsibility, terms, query, MODEL, DIMS, kinds, thread, session, since, limit]);
}
const work = (u, responsibility = RESP) => server(`SELECT * FROM ${WORK.replace(/\(.*$/u, '')}($1, $2, $3, $4, 64)`, [u, responsibility, MODEL, DIMS]);
const vectors = async (where, v = []) => Number((await one(`SELECT count(*) n FROM ${TABLE} WHERE ${where}`, v)).n);
const pids = new Map();
async function waitsOnLock(client) {
  const pid = pids.get(client);
  for (let i = 0; i < 80; i += 1) {
    await new Promise((r) => setTimeout(r, 100));
    if ((await one("SELECT wait_event_type = 'Lock' w FROM pg_stat_activity WHERE pid = $1", [pid]))?.w === true) return true;
  }
  return false;
}
async function rewrite(fn, from, to) {
  const body = (await one('SELECT pg_get_functiondef($1::regprocedure) d', [fn])).d;
  const found = body.split(from).length - 1;
  assert.equal(found, 1, `the negative control's anchor occurs once in ${fn}`);
  await q(body.replace(from, to));
}

// ------------------------------------------------------------------------------------------------------------ fixtures
async function replica(work_) {
  await q('BEGIN');
  await q("SET LOCAL session_replication_role = 'replica'");
  try { await work_(); await q('COMMIT'); } catch (e) { await q('ROLLBACK'); throw e; }
}
async function person(mode = 'SHADOW') {
  const id = randomUUID();
  await q('INSERT INTO auth.users(id) VALUES ($1)', [id]);
  committedUsers.push(id);
  if (textInstalled) assert.equal((await command('server_grant_cognitive_consent_v1', id, [TEXT_VERSION])).rows[0].outcome, 'GRANTED');
  if (mode !== 'LEGACY') assert.equal(await setMode(id, mode), 'CHANGED');
  return id;
}
async function newSession(u) {
  const id = randomUUID();
  await q("INSERT INTO public.conversation_sessions (id, user_id, status, channel) VALUES ($1, $2, 'ACTIVE', 'TEXT')", [id, u]);
  return id;
}
let fixtureSerial = 0;
async function reading(u, { s = null, terms = [] } = {}) {
  const id = randomUUID();
  fixtureSerial += 1;
  await replica(async () => {
    await q(`INSERT INTO public.hypotheses (id, user_id, statement, type, domain, scope, origin, status)
             VALUES ($1, $2, $3, 'BEHAVIORAL', 'GENERAL', $4, 'SYSTEM_GENERATED', 'CANDIDATE')`,
    [id, u, `synthetic reading ${fixtureSerial}`, s ? `CONVERSATION_SESSION:${s}` : 'PERSONAL']);
    for (const t of terms) await q('INSERT INTO public.reading_retrieval_terms (hypothesis_id, user_id, term) VALUES ($1, $2, $3)', [id, u, t]);
  });
  return id;
}
async function memory(u, { terms = [], content = null, source = 'USER_STATED' } = {}) {
  const id = randomUUID();
  fixtureSerial += 1;
  await replica(async () => {
    await q(`INSERT INTO public.memories (id, user_id, scope, type, content, source, confidence, importance, status)
             VALUES ($1, $2, 'USER', 'PERSONAL_FACT', $3, $4, 0.9, 0.5, 'ACTIVE')`, [id, u, content ?? `synthetic memory ${fixtureSerial}`, source]);
    for (const t of terms) await q('INSERT INTO public.memory_retrieval_terms (memory_id, user_id, term) VALUES ($1, $2, $3)', [id, u, t]);
  });
  return id;
}
/** A named topic (the 0237 fixture: a unit, an emerging focus, the topic), established in `s`. */
async function topic(u, s, name) {
  const [id, focus, handle, turn, batch, unit] = [randomUUID(), randomUUID(), randomUUID(), randomUUID(), randomUUID(), randomUUID()];
  await replica(async () => {
    await q("INSERT INTO public.conversation_turns (id, session_id, user_id, role, status, content) VALUES ($1, $2, $3, 'USER', 'COMPLETED', 'x')", [turn, s, u]);
    await q(`INSERT INTO public.conversation_unit_commit_batches (id, user_id, session_id, source_turn_id, canonical_fingerprint, source_content_sha256,
               unit_count, evaluator_version, policy_version, segmentation_provider, segmentation_model, segmentation_prompt_version)
             VALUES ($1, $2, $3, $4, sha256($5::bytea), sha256($5::bytea), 1, 'v1', 'v1', 'PROBE', 'probe', 'v1')`, [batch, u, s, turn, Buffer.from(`${s}:${turn}`)]);
    await q(`INSERT INTO public.conversation_units (id, user_id, session_id, source_turn_id, commit_batch_id, source_role, speaker_state, source_modality,
               ordinal_within_turn, source_span_start, source_span_end, committed_text, source_content_sha256, session_position)
             VALUES ($1, $2, $3, $4, $5, 'USER', 'RESOLVED', 'TEXT', 0, 0, 1, 'x', sha256(convert_to('x', 'UTF8')), 1)`, [unit, u, s, turn, batch]);
    await q(`INSERT INTO public.conversation_emerging_focuses (id, user_id, session_id, grounding_handle_id, started_cu_id, started_sp, started_event_sequence)
             VALUES ($1, $2, $3, $4, $5, 1, 1)`, [focus, u, s, handle, unit]);
    await q(`INSERT INTO public.conversation_threads (id, user_id, grounding_emerging_focus_id, established_session_id, established_cu_id, established_sp,
               established_event_sequence, establishment_path) VALUES ($1, $2, $3, $4, $5, 1, 2, 'TE-01')`, [id, u, focus, s, unit]);
    await q("INSERT INTO public.conversation_thread_semantic_names (thread_id, user_id, name_text, prompt_version) VALUES ($1, $2, $3, 'probe-v1')", [id, u, name]);
  });
  return id;
}
async function bind(u, s, thread, hypothesis) {
  await replica(() => q(`INSERT INTO public.thread_reading_bindings (binding_id, user_id, session_id, thread_id, hypothesis_id, bound_sp, bound_event_sequence, world_version)
           VALUES (gen_random_uuid(), $1, $2, $3, $4, 1, 1, 1)`, [u, s, thread, hypothesis]));
}
async function installText() {
  if (textInstalled) return;
  await q("SELECT * FROM cognition_private.install_consent_text_v1($1, 'نص موافقة اصطناعي للاختبار', 'synthetic test consent text')", [TEXT_VERSION]);
  textInstalled = true;
}
const runOf = async (u, kind, id) => (await one('SELECT id FROM cognition_private.erasure_runs WHERE user_id = $1 AND subject_kind = $2 AND subject_id = $3', [u, kind, id]))?.id;
async function toEnd(run) {
  for (let i = 0; i < 30; i += 1) {
    const [r] = await server('SELECT * FROM public.server_erase_cognitive_run_v1($1, 64)', [run]);
    if (!['IN_PROGRESS', 'RETRY'].includes(r.outcome)) return r;
  }
  throw new Error('the erasure run did not finish');
}
async function consentErasureRun(u) {
  assert.equal((await command('server_withdraw_cognitive_consent_v1', u)).rows[0].outcome, 'WITHDRAWN');
  await replica(() => q("UPDATE cognition_private.consent_heads SET withdrawn_at = withdrawn_at - interval '31 days', erase_due_at = withdrawn_at - interval '1 day' WHERE user_id = $1", [u]));
  await server('SELECT * FROM public.server_claim_cognitive_erasures_v1(500)');
  const run = (await one("SELECT id FROM cognition_private.erasure_runs WHERE user_id = $1 AND origin = 'CONSENT_ERASURE'", [u]))?.id;
  assert.ok(run, 'the due withdrawal is scheduled');
  return run;
}
/** A searchable person with one item of each present kind, each indexed (H1's layout). */
async function hybridPerson() {
  const u = await person();
  const s = await newSession(u);
  const T = await topic(u, s, 'gamma topic');
  const R1 = await reading(u, { terms: ['alpha'] });
  const R2 = await reading(u, { s });
  await bind(u, s, T, R2);
  const M1 = await memory(u, { terms: ['beta'] });
  const M2 = await memory(u);
  const M3 = await memory(u);
  for (const [kind, id, v] of [['TOPIC_NAME_GIST', T, vec(0.5)], ['READING', R1, vec(-0.2)], ['READING', R2, vec(0.3)],
    ['MEMORY_ITEM', M1, vec(0.95)], ['MEMORY_ITEM', M2, vec(0.8)], ['MEMORY_ITEM', M3, vec(0.1)]]) {
    assert.equal(await record(u, kind, id, v), 'RECORDED', `${kind} indexed`);
  }
  return { u, s, T, R1, R2, M1, M2, M3 };
}

// ------------------------------------------------------------------------------------------------------------------- C0
async function catalogue(report) {
  await report.section('C0 catalogue: real pgvector (vector(768), HNSW cosine), default-deny, registered, cascading, fenced, candidates-only', async () => {
    const ext = await one("SELECT x.extversion v, n.nspname s FROM pg_extension x JOIN pg_namespace n ON n.oid = x.extnamespace WHERE x.extname = 'vector'");
    console.log(`[0243] pgvector ${ext.v} in schema ${ext.s}`);
    assert.equal(ext.s, 'extensions');
    assert.equal((await one(`SELECT format_type(a.atttypid, a.atttypmod) t FROM pg_attribute a WHERE a.attrelid = $1::regclass AND a.attname = 'embedding'`, [TABLE])).t,
      'extensions.vector(768)');
    const idx = await one(`SELECT m.amname am, i.indisvalid valid, pg_get_indexdef(i.indexrelid) def FROM pg_index i JOIN pg_class c ON c.oid = i.indexrelid
                            JOIN pg_am m ON m.oid = c.relam WHERE i.indrelid = $1::regclass AND m.amname = 'hnsw'`, [TABLE]);
    assert.equal(idx?.am, 'hnsw'); assert.equal(idx.valid, true);
    assert.match(idx.def, /vector_cosine_ops/u);
    const r = await one(`SELECT c.relrowsecurity rls, pg_get_userbyid(c.relowner) owner FROM pg_class c WHERE c.oid = $1::regclass`, [TABLE]);
    assert.deepEqual(r, { rls: true, owner: 'postgres' });
    for (const role of ['anon', 'authenticated', 'service_role']) {
      assert.equal((await one("SELECT has_table_privilege($1, $2, 'SELECT,INSERT,UPDATE,DELETE') p", [role, TABLE])).p, false, `no ${role} privilege`);
    }
    assert.equal((await one('SELECT coverage FROM account_erasure_private.coverage_registry WHERE relation = $1', [TABLE]))?.coverage, 'ACCOUNT_CASCADE');
    const fks = (await rows(`SELECT confrelid::regclass::text p, confdeltype d FROM pg_constraint WHERE conrelid = $1::regclass AND contype = 'f' ORDER BY 1`, [TABLE]));
    assert.deepEqual(fks, [{ p: 'cognition_private.conversation_episodes', d: 'c' }, { p: 'conversation_threads', d: 'c' }, { p: 'hypotheses', d: 'c' },
      { p: 'memories', d: 'c' }, { p: 'users', d: 'c' }], 'every vector cascades from its item and the account');
    const fence = await rows(`SELECT t.tgtype, t.tgenabled, encode(t.tgargs, 'escape') args FROM pg_trigger t WHERE t.tgrelid = $1::regclass AND NOT t.tgisinternal
                               AND t.tgfoid = 'cognition_private.knowledge_write_fence_v1()'::regprocedure`, [TABLE]);
    assert.equal(fence.length, 1); assert.equal(fence[0].tgtype, 7); assert.equal(fence[0].tgenabled, 'O');
    assert.match(fence[0].args, /READING:hypothesis_id.*MEMORY:memory_id.*THREAD:thread_id.*SESSION:session_id/u);
    assert.equal((await one('SELECT provolatile v FROM pg_proc WHERE oid = $1::regprocedure', [SEARCH])).v, 's', 'the search is STABLE: it cannot write');
    for (const fn of [SEARCH, WRITER, WORK]) {
      assert.deepEqual(await one(`SELECT p.prosecdef d, has_function_privilege('service_role', p.oid, 'EXECUTE') s, has_function_privilege('authenticated', p.oid, 'EXECUTE') au,
          has_function_privilege('anon', p.oid, 'EXECUTE') an FROM pg_proc p WHERE p.oid = $1::regprocedure`, [fn]), { d: true, s: true, au: false, an: false }, fn);
    }
    for (const fn of [STEP, REMAINING]) {
      const src = (await one('SELECT prosrc s FROM pg_proc WHERE oid = $1::regprocedure', [fn])).s;
      for (const marker of ['erasure_evidence_items_v1(', 'erasure_hearing_sessions_v1(', 'erasure_episode_sessions_v1(', 'erasure_understanding_revisions_v1(']) assert.ok(src.includes(marker), `${fn} keeps ${marker}`);
      assert.ok(src.includes('erase_knowledge_embeddings_v1(') || src.includes('erasure_embedding_targeted_v1('), `${fn} carries 0243's edit`);
    }
  });
}

// ------------------------------------------------------------------------------------------------------------- D1, M1
async function dedupeAndOrder(report) {
  await report.section('D1 embed once per digest: RECORDED, DUPLICATE (no-op), REUSED without a vector, NEEDS_VECTOR, STALE refused, REPLACED on change', async () => {
    const u = await person();
    const m = await memory(u, { content: 'synthetic same text' });
    const twin = await memory(u, { content: 'synthetic same text' });
    const lone = await memory(u, { content: 'synthetic lone text' });
    assert.equal(await digestOf(u, 'MEMORY_ITEM', m), sha('synthetic same text'), 'the digest is the sha256 of the item\'s own text');
    assert.equal(await record(u, 'MEMORY_ITEM', lone, null), 'NEEDS_VECTOR', 'no vector of that digest exists: the caller must embed');
    assert.equal(await record(u, 'MEMORY_ITEM', m, vec(0.7)), 'RECORDED');
    const first = await one(`SELECT created_at, embedding::text e FROM ${TABLE} WHERE item_id = $1`, [m]);
    assert.equal(await record(u, 'MEMORY_ITEM', m, vec(0.1)), 'DUPLICATE', 'a duplicate request is a no-op');
    assert.deepEqual(await one(`SELECT created_at, embedding::text e FROM ${TABLE} WHERE item_id = $1`, [m]), first, 'nothing was rewritten');
    const pending = await work(u);
    assert.deepEqual(pending.map((w) => [w.item_id, w.vector_known]).sort(), [[lone, false], [twin, true]].sort(), 'the work names the twin as already known');
    assert.equal(await record(u, 'MEMORY_ITEM', twin, null), 'REUSED', 'the same text is embedded once: the stored vector is reused');
    assert.equal((await one(`SELECT embedding::text e FROM ${TABLE} WHERE item_id = $1`, [twin])).e, first.e);
    assert.equal(await record(u, 'MEMORY_ITEM', lone, vec(0.2), { digest: sha('another text') }), 'STALE', 'a vector of another text is refused');
    const t = await topic(u, await newSession(u), 'old name');
    assert.equal(await record(u, 'TOPIC_NAME_GIST', t, vec(0.4)), 'RECORDED');
    const oldDigest = await digestOf(u, 'TOPIC_NAME_GIST', t);
    await replica(() => q("UPDATE public.conversation_thread_semantic_names SET name_text = 'new name' WHERE thread_id = $1", [t]));
    assert.equal(await record(u, 'TOPIC_NAME_GIST', t, vec(0.4), { digest: oldDigest }), 'STALE');
    assert.equal(await record(u, 'TOPIC_NAME_GIST', t, vec(0.6)), 'REPLACED', 'a changed text replaces the item\'s vector');
    assert.equal(await vectors('item_id = $1', [t]), 1, 'one current vector per item');
    assert.equal((await one(`SELECT content_sha256 d FROM ${TABLE} WHERE item_id = $1`, [t])).d, sha('new name'));
    assert.equal(await record(u, 'EPISODE_DIGEST', randomUUID(), vec(0.5)), 'NOT_FOUND', 'no digest exists before WP2.2');
  });

  await report.section('M1 REAL cosine ordering: pgvector\'s similarities equal the computed cosines and rank in the computed order; HNSW serves the operator', async () => {
    const u = await person();
    const s = await newSession(u);
    const T = await topic(u, s, 'anchor');
    // Different norms on purpose: cosine ignores them, L2 would not (N7).
    const fixtures = [[0.93, 3.0, 1], [0.81, 0.5, 2], [0.62, 2.0, 3], [0.35, 1.0, 4], [0.05, 0.7, 5], [-0.4, 1.5, 6], [0.71, 1.2, 7]];
    const ids = [];
    for (const [cos, norm, axis] of fixtures) {
      const r = await reading(u);
      await bind(u, s, T, r);
      const v = vec(cos, norm, axis);
      assert.equal(await record(u, 'READING', r, v), 'RECORDED');
      ids.push({ id: r, expected: cosine(QUERY, v) });
    }
    const expectedOrder = [...ids].sort((x, y) => y.expected - x.expected).map((x) => x.id);
    const hits = (await search(u, { thread: T, kinds: ['READING'] })).filter((h) => h.item_kind === 'READING');
    assert.equal(hits.length, ids.length, 'every bound Reading is a structural candidate, each with its similarity');
    for (const h of hits) {
      const e = ids.find((x) => x.id === h.item_id).expected;
      assert.ok(Math.abs(h.similarity - e) < 1e-5, `pgvector cosine ${h.similarity} = computed ${e}`);
    }
    assert.deepEqual([...hits].sort((x, y) => x.meaning_rank - y.meaning_rank).map((h) => h.item_id), expectedOrder, 'meaning ranks follow the computed cosine order');
    const raw = await rows(`SELECT item_id, 1 - (embedding OPERATOR(extensions.<=>) $2::real[]::extensions.vector) sim FROM ${TABLE} WHERE user_id = $1
                            ORDER BY embedding OPERATOR(extensions.<=>) $2::real[]::extensions.vector`, [u, QUERY]);
    assert.deepEqual(raw.filter((x) => ids.some((i) => i.id === x.item_id)).map((x) => x.item_id), expectedOrder, 'the raw operator orders the same way');
    await q('BEGIN');
    try {
      await q('SET LOCAL enable_seqscan = off');
      const plan = (await rows(`EXPLAIN SELECT item_id FROM ${TABLE} ORDER BY embedding OPERATOR(extensions.<=>) $1::real[]::extensions.vector LIMIT 3`, [QUERY]))
        .map((p) => p['QUERY PLAN']).join('\n');
      assert.match(plan, /Index Scan using cognition_knowledge_embeddings_hnsw_idx/u, 'pgvector\'s planner serves the cosine operator from the HNSW index');
    } finally { await q('ROLLBACK'); }
  });
}

// ---------------------------------------------------------------------------------------------------------- H1, H2, H3
async function hybrid(report) {
  await report.section('H1 the staged hybrid search: words, meaning, structure, time per hit, explained and ordered by strength', async () => {
    const f = await hybridPerson();
    const since = new Date(Date.now() - 3_600_000).toISOString();
    const hits = await search(f.u, { terms: ['alpha', 'beta'], thread: f.T, since });
    const got = hits.map((h) => [h.item_id, h.stages, h.rank]);
    assert.deepEqual(got, [
      [f.M1, ['WORDS', 'MEANING', 'TIME'], 1],
      [f.T, ['STRUCTURE', 'TIME'], 2],
      [f.R2, ['STRUCTURE', 'TIME'], 3],
      [f.R1, ['WORDS', 'TIME'], 4],
    ], 'M1 (words + meaning), the anchor topic and its bound Reading (structure, by similarity), R1 (words)');
    const m1 = hits[0];
    assert.equal(m1.word_hits, 1); assert.equal(m1.meaning_rank, 1); assert.equal(m1.meaning_offered, true);
    assert.ok(Math.abs(m1.similarity - 0.95) < 1e-5); assert.equal(m1.mode, 'SHADOW');
    assert.equal(hits[3].word_hits, 1); assert.equal(hits[3].meaning_offered, false);
    assert.ok(hits.every((h) => !('embedding_text' in h) && !('content' in h)), 'ids and numbers only: no content leaves');
    const kinds = await search(f.u, { terms: ['alpha', 'beta'], thread: f.T, kinds: ['MEMORY_ITEM'] });
    assert.deepEqual(kinds.map((h) => h.item_id), [f.M1], 'the consumer\'s kinds bound the search');
    const topicWords = await search(f.u, { terms: ['gamma'], query: null });
    assert.deepEqual(topicWords.map((h) => [h.item_id, h.stages]), [[f.T, ['WORDS']]], 'a topic\'s name is searched by words; no query vector: no meaning stage');
  });

  await report.section('H2 the relevance cut: time alone never; meaning offers its evidence head (sqrt(2 ln n)), else the nearest; the consumer\'s limit', async () => {
    const f = await hybridPerson();
    const since = new Date(Date.now() - 3_600_000).toISOString();
    const hits = await search(f.u, { since });
    assert.deepEqual(hits.map((h) => [h.item_id, h.stages]), [[f.M1, ['MEANING', 'TIME']]], 'no head over the bar: the nearest alone; timely M2 / M3 are cut');
    // A clear head over a background: 14 orthogonal vectors and two near the query.
    const u = await person();
    const heads = [];
    for (let i = 0; i < 16; i += 1) {
      const m = await memory(u);
      const v = i < 2 ? vec(i === 0 ? 0.9 : 0.85, 1, 10 + i) : vec(0.02 * ((i % 3) - 1), 1, 10 + i);
      assert.equal(await record(u, 'MEMORY_ITEM', m, v), 'RECORDED');
      if (i < 2) heads.push(m);
    }
    const head = await search(u, {});
    assert.deepEqual(head.map((h) => h.item_id), heads, 'both vectors over the person\'s bar are offered, nothing else');
    assert.ok(head.every((h) => h.meaning_margin >= h.meaning_bar && Math.abs(h.meaning_bar - Math.sqrt(2 * Math.log(16))) < 1e-9), 'the bar is sqrt(2 ln n)');
    assert.equal((await search(u, { limit: 1 })).length, 1, 'consumer-sized');
    for (const limit of [0, 33, null]) {
      await assert.rejects(search(u, { limit }), (e) => e.code === '22023', `the limit is required and bounded (${limit})`);
    }
  });

  await report.section('H3 candidates only: a search writes nothing (census of every knowledge table before and after)', async () => {
    const f = await hybridPerson();
    const census = async () => (await rows(`SELECT c.oid::regclass::text r, (xpath('/row/n/text()', query_to_xml(format('SELECT count(*) n FROM %s', c.oid::regclass), false, true, '')))[1]::text n
        FROM pg_class c JOIN pg_namespace s ON s.oid = c.relnamespace WHERE c.relkind = 'r' AND s.nspname IN ('public', 'cognition_private')
         AND (c.relname ~ '^(conversation_thread|hypothes|memor|reading_|thread_|knowledge_|decision_|conversation_episodes|evidence_)' ) ORDER BY 1`));
    const before = await census();
    for (let i = 0; i < 3; i += 1) await search(f.u, { terms: ['alpha', 'beta'], thread: f.T });
    assert.deepEqual(await census(), before, 'nothing created, bound, merged or split by retrieval');
  });
}

// ------------------------------------------------------------------------------------------------------- L1, F1, R1, R2
async function modesAndFences(report) {
  await report.section('L1 modes: LEGACY (default) and HELD record nothing and answer nothing; SHADOW and ACTIVE answer', async () => {
    const u = await person('LEGACY');
    const m = await memory(u, { terms: ['beta'] });
    assert.equal(await record(u, 'MEMORY_ITEM', m, vec(0.9)), 'NOT_ACTIVE');
    assert.equal(await vectors('user_id = $1', [u]), 0);
    assert.deepEqual(await work(u), []);
    assert.deepEqual(await search(u, { terms: ['beta'] }), []);
    assert.equal(Number((await one('SELECT count(*) n FROM cognition_private.activation_modes WHERE user_id = $1', [u])).n), 0, 'LEGACY creates no mode row');
    assert.equal(await setMode(u, 'ACTIVE'), 'CHANGED');
    assert.equal(await record(u, 'MEMORY_ITEM', m, vec(0.9)), 'RECORDED');
    assert.equal((await search(u, { terms: ['beta'] }))[0].mode, 'ACTIVE');
    assert.equal(await setMode(u, 'HELD'), 'CHANGED');
    assert.deepEqual(await search(u, { terms: ['beta'] }), [], 'HELD: nothing answered');
    assert.equal(await record(u, 'MEMORY_ITEM', await memory(u), vec(0.5)), 'NOT_ACTIVE', 'HELD: nothing recorded');
    assert.deepEqual(await search(u, { terms: ['beta'], responsibility: 'PICTURE' }), [], 'another responsibility keeps its own (LEGACY) mode');
  });

  await report.section('F1 fences: deletion excluded at once and refused; pause keeps retrieval, refuses embedding; withdrawal answers nothing; stale epoch; trigger', async () => {
    await installText();
    const f = await hybridPerson();
    const epoch = await epochOf(f.u);
    assert.equal(await suppress(f.u, 'MEMORY', [f.M1]), 'SUPPRESSED');
    assert.ok(!(await search(f.u, { terms: ['alpha', 'beta'], thread: f.T })).some((h) => h.item_id === f.M1), 'the deleted Memory is never supplied (read fence)');
    assert.equal(await record(f.u, 'MEMORY_ITEM', f.M1, vec(0.9), { digest: sha('x') }), 'DISCARDED_SUPPRESSED', 'the writer refuses a deleted item');
    assert.equal(await suppress(f.u, 'SESSION', [f.s]), 'SUPPRESSED');
    assert.ok(!(await search(f.u, { thread: f.T })).some((h) => h.item_id === f.R2), 'a Reading of a deleted conversation is never supplied');
    assert.ok((await epochOf(f.u)) > epoch, 'the commands advanced the person\'s epoch');
    const fresh = await memory(f.u);
    assert.equal(await record(f.u, 'MEMORY_ITEM', fresh, vec(0.2), { epoch }), 'DISCARDED_CONSENT_CHANGED', 'work begun under the old epoch records nothing');
    assert.equal(await vectors('item_id = $1', [fresh]), 0);
    assert.equal((await command('server_pause_cognitive_analysis_v1', f.u)).rows[0].outcome, 'PAUSED');
    assert.ok((await search(f.u, { terms: ['alpha'] })).some((h) => h.item_id === f.R1), 'a pause keeps existing knowledge in use');
    assert.equal(await record(f.u, 'READING', f.R1, vec(0.3)), 'DISCARDED_NOT_PERMITTED', 'a pause stops new embedding');
    assert.deepEqual(await work(f.u), [], 'no work is offered under a pause');
    await assert.rejects(replicaFree(() => q(`INSERT INTO ${TABLE} (user_id, item_kind, item_id, memory_id, embedding_model, dimensions, text_format, content_sha256, embedding)
        VALUES ($1, 'MEMORY_ITEM', $2, $2, $3, $4, 1, $5, $6::real[]::extensions.vector)`, [f.u, f.M3, MODEL, DIMS, sha('m3'), vec(0.1)])),
    (e) => e.code === 'PT409' && /COGNITION_KNOWLEDGE_DISCARDED/u.test(e.message), 'a direct insert under a pause meets 0236\'s trigger');
    assert.equal((await command('server_withdraw_cognitive_consent_v1', f.u)).rows[0].outcome, 'WITHDRAWN');
    assert.deepEqual(await search(f.u, { terms: ['alpha', 'beta'], thread: f.T }), [], 'a withdrawal: nothing is supplied');
  });

  await report.section('R1 RACE command-first: the writer waits for the deletion\'s transaction, then records nothing', async () => {
    const u = await person();
    const r = await reading(u);
    const digest = await digestOf(u, 'READING', r);
    const epoch = await epochOf(u);
    await b.query('BEGIN');
    try {
      assert.equal(await suppress(u, 'READING', [r]), 'SUPPRESSED');
      const pending = record(u, 'READING', r, vec(0.9), { digest, epoch, client: c });
      assert.ok(await waitsOnLock(c), 'the writer waits on the person\'s lock');
      await b.query('COMMIT');
      assert.equal(await pending, 'DISCARDED_SUPPRESSED');
    } finally { await b.query('ROLLBACK').catch(() => undefined); }
    assert.equal(await vectors('item_id = $1', [r]), 0);
  });

  await report.section('R2 RACE writer-first: the deletion waits for the writer; then the vector is never searched and 0237 erases it', async () => {
    const u = await person();
    const r = await reading(u, { terms: ['delta'] });
    await c.query('BEGIN');
    let pending = null;
    try {
      assert.equal(await record(u, 'READING', r, vec(0.9), { client: c }), 'RECORDED');
      pending = suppress(u, 'READING', [r]);
      assert.ok(await waitsOnLock(b), 'the deletion waits on the writer\'s transaction');
      await c.query('COMMIT');
    } finally { await c.query('ROLLBACK').catch(() => undefined); }
    assert.equal(await pending, 'SUPPRESSED');
    assert.equal(await vectors('item_id = $1', [r]), 1, 'committed before the command');
    assert.deepEqual(await search(u, { terms: ['delta'] }), [], 'never searched once deleted');
    assert.equal((await toEnd(await runOf(u, 'READING', r))).outcome, 'ERASED');
    assert.equal(await vectors('item_id = $1', [r]), 0, 'and erased with the Reading');
  });
}
/** A plain transaction (no replica): the triggers fire. */
async function replicaFree(work_) {
  await q('BEGIN');
  try { await work_(); await q('COMMIT'); } catch (e) { await q('ROLLBACK'); throw e; }
}

// --------------------------------------------------------------------------------------------------------------- X1, X2
async function erasure(report) {
  await report.section('X1 deletion by item through 0237: a Reading, a Memory and a topic lose their vectors; the other items keep theirs', async () => {
    const f = await hybridPerson();
    for (const [kind, id] of [['READING', f.R1], ['MEMORY', f.M1], ['THREAD', f.T]]) {
      assert.equal(await suppress(f.u, kind, [id]), 'SUPPRESSED');
      assert.equal((await toEnd(await runOf(f.u, kind, id))).outcome, 'ERASED');
      assert.equal(await vectors('item_id = $1', [id]), 0, `${kind}: its vector is erased in the run`);
    }
    // The topic's erasure also erases the Reading bound to it when no other support remains (0237's multi-source rule):
    // exactly the items still standing keep their vectors.
    const standing = [];
    for (const [rel, id] of [['public.hypotheses', f.R2], ['public.memories', f.M2], ['public.memories', f.M3]]) {
      if (Number((await one(`SELECT count(*) n FROM ${rel} WHERE id = $1`, [id])).n) === 1) standing.push(id);
    }
    assert.ok(standing.includes(f.M2) && standing.includes(f.M3), 'the Memories outside the closure stand');
    assert.deepEqual((await rows(`SELECT item_id FROM ${TABLE} WHERE user_id = $1`, [f.u])).map((x) => x.item_id).sort(), standing.sort(),
      'the items still standing keep their vectors, and only they');
  });
  await report.section('X2 the 30-day consent erasure removes every knowledge vector of the person, the kept explicit Memory\'s included', async () => {
    const u = await person();
    const explicit = await memory(u, { source: 'USER_STATED' });
    assert.equal(await record(u, 'MEMORY_ITEM', explicit, vec(0.5)), 'RECORDED');
    const r = await reading(u);
    assert.equal(await record(u, 'READING', r, vec(0.4)), 'RECORDED');
    const run = await consentErasureRun(u);
    assert.equal((await toEnd(run)).outcome, 'ERASED');
    assert.equal(await vectors('user_id = $1', [u]), 0, 'no knowledge vector of the person remains');
  });
}

// -------------------------------------------------------------------------------------------------------- negative controls
async function controls(report) {
  await report.section('N1 NEGATIVE CONTROL: the search without its read bar supplies a deleted item', async () => {
    const f = await hybridPerson();
    assert.equal(await suppress(f.u, 'MEMORY', [f.M1]), 'SUPPRESSED');
    await q('BEGIN');
    try {
      // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 Final Corrective Round (B-1, 2026-12-15; a declared re-anchor): once 0259 is applied the
      // search's bar is the set-based relation in its FROM clause; the same weakening reads the person's items without it.
      await rewrite(SEARCH, ...((await setBasedBar0259Applied(rows)) ? SEARCH_BAR_WEAKENING_0259
        : ['       AND NOT cognition_private.knowledge_item_barred_v1(p_user_id, i.item_kind, i.item_id, i.session_id)\n', '\n']));
      assert.ok((await search(f.u, { terms: ['beta'] })).some((h) => h.item_id === f.M1), 'weakened: the deleted Memory is supplied');
    } finally { await q('ROLLBACK'); }
    assert.ok(!(await search(f.u, { terms: ['beta'] })).some((h) => h.item_id === f.M1));
  });
  await report.section('N2 NEGATIVE CONTROL: the search without its mode check answers for a LEGACY person', async () => {
    const u = await person('LEGACY');
    await memory(u, { terms: ['beta'] });
    await q('BEGIN');
    try {
      await rewrite(SEARCH, "  IF v_mode NOT IN ('SHADOW', 'ACTIVE') THEN RETURN; END IF;\n", '');
      assert.equal((await search(u, { terms: ['beta'], query: null })).length, 1, 'weakened: LEGACY behaviour would change');
    } finally { await q('ROLLBACK'); }
    assert.deepEqual(await search(u, { terms: ['beta'], query: null }), []);
  });
  await report.section('N3 NEGATIVE CONTROL: 0237 without 0243\'s edits ends a consent erasure with the explicit Memory\'s vector standing', async () => {
    const u = await person();
    const explicit = await memory(u);
    assert.equal(await record(u, 'MEMORY_ITEM', explicit, vec(0.5)), 'RECORDED');
    const run = await consentErasureRun(u);
    await q('BEGIN');
    try {
      await rewrite(STEP, '\n    n := n + cognition_private.erase_knowledge_embeddings_v1(p_run);', '');
      await rewrite(REMAINING, `\n      OR EXISTS (SELECT 1 FROM cognition_private.knowledge_embeddings x WHERE x.user_id = p_run.user_id
                    AND cognition_private.erasure_embedding_targeted_v1(p_run, x.item_kind, x.item_id, x.session_id))`, '');
      const [r] = await server('SELECT * FROM public.server_erase_cognitive_run_v1($1, 64)', [run]);
      assert.equal(r.outcome, 'ERASED', 'without the edits the run finishes');
      assert.equal(await vectors('user_id = $1', [u]), 1, 'and the explicit Memory\'s vector would remain');
    } finally { await q('ROLLBACK'); }
    assert.equal((await toEnd(run)).outcome, 'ERASED');
    assert.equal(await vectors('user_id = $1', [u]), 0);
  });
  await report.section('N4 NEGATIVE CONTROL: the writer without its digest check replaces a vector on a duplicate request', async () => {
    const u = await person();
    const m = await memory(u);
    assert.equal(await record(u, 'MEMORY_ITEM', m, vec(0.5)), 'RECORDED');
    await q('BEGIN');
    try {
      await rewrite(WRITER, "    RETURN QUERY SELECT 'DUPLICATE'::text; RETURN;\n", '    NULL;\n');
      // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 2 Stage 5 (0291, 2026-12-23; declared): the writer now removes only entries that are
      // no current part of the item, so the same weakening no longer churns the vector: the table's own uniqueness refuses it.
      const parts = (await one("SELECT to_regprocedure('cognition_private.knowledge_text_parts_v1(text,text)') IS NOT NULL AS applied")).applied;
      if (parts) await assert.rejects(record(u, 'MEMORY_ITEM', m, vec(0.1)), (e) => e.code === '23505', 'weakened: only the key stands between the duplicate and a second vector');
      else assert.equal(await record(u, 'MEMORY_ITEM', m, vec(0.1)), 'REPLACED', 'weakened: the duplicate would churn the vector');
    } finally { await q('ROLLBACK'); }
    assert.equal(await record(u, 'MEMORY_ITEM', m, vec(0.1)), 'DUPLICATE');
  });
  await report.section('N5 NEGATIVE CONTROL: without the writer\'s fence and the trigger, a deleted item\'s vector would be recorded', async () => {
    const u = await person();
    const r = await reading(u);
    const digest = await digestOf(u, 'READING', r);
    assert.equal(await suppress(u, 'READING', [r]), 'SUPPRESSED');
    const epoch = await epochOf(u);
    await q('BEGIN');
    try {
      await rewrite(WRITER, "  IF v_fence <> 'PROCEED' THEN\n", '  IF false THEN\n');
      await q('SAVEPOINT trig');
      await assert.rejects(record(u, 'READING', r, vec(0.9), { digest, epoch }), (e) => e.code === 'PT409', 'the trigger alone still refuses');
      await q('ROLLBACK TO SAVEPOINT trig');
      await q(`ALTER TABLE ${TABLE} DISABLE TRIGGER cognition_knowledge_embeddings_cognition_fence`);
      assert.equal(await record(u, 'READING', r, vec(0.9), { digest, epoch }), 'RECORDED', 'weakened twice: the deleted Reading\'s vector is recorded');
    } finally { await q('ROLLBACK'); }
    assert.equal(await record(u, 'READING', r, vec(0.9), { digest, epoch }), 'DISCARDED_SUPPRESSED');
  });
  await report.section('N6 NEGATIVE CONTROL: the cut weakened to admit TIME supplies candidates with no relevance evidence', async () => {
    const f = await hybridPerson();
    const since = new Date(Date.now() - 3_600_000).toISOString();
    await q('BEGIN');
    try {
      await rewrite(SEARCH, '     WHERE s.hits > 0 OR s.offered OR s.structural\n', '     WHERE s.hits > 0 OR s.offered OR s.structural OR s.timely\n');
      const ids = (await search(f.u, { since })).map((h) => h.item_id);
      assert.ok(ids.includes(f.M3) && ids.includes(f.M2), 'weakened: time-only items become candidates');
    } finally { await q('ROLLBACK'); }
    assert.deepEqual((await search(f.u, { since })).map((h) => h.item_id), [f.M1]);
  });
  await report.section('N7 NEGATIVE CONTROL: pgvector\'s L2 operator in place of the cosine operator breaks the computed cosine order', async () => {
    const u = await person();
    const s = await newSession(u);
    const T = await topic(u, s, 'anchor');
    const near = await reading(u); const far = await reading(u);
    await bind(u, s, T, near); await bind(u, s, T, far);
    assert.equal(await record(u, 'READING', near, vec(0.95, 3.0, 1)), 'RECORDED');
    assert.equal(await record(u, 'READING', far, vec(0.8, 0.5, 2)), 'RECORDED');
    const order = async () => (await search(u, { thread: T, kinds: ['READING'] })).sort((x, y) => x.meaning_rank - y.meaning_rank).map((h) => h.item_id);
    assert.deepEqual(await order(), [near, far], 'cosine: the nearer direction first, whatever the norm');
    await q('BEGIN');
    try {
      await rewrite(SEARCH, '1 - (e.embedding OPERATOR(extensions.<=>) v_query)', '- (e.embedding OPERATOR(extensions.<->) v_query)');
      assert.deepEqual(await order(), [far, near], 'weakened: L2 distance orders by the norm, not the direction');
    } finally { await q('ROLLBACK'); }
  });
}

// ------------------------------------------------------------------------------------------------------- account erasure
async function erase(label = 'A1') {
  for (const u of committedUsers.splice(0)) {
    const [del] = await rows(`INSERT INTO personal_data_private.account_deletions (user_id, command_id, status, requested_at, final_at)
        VALUES ($1, gen_random_uuid(), 'SCHEDULED', clock_timestamp() - interval '8 days', clock_timestamp() - interval '1 day') RETURNING id`, [u]);
    const [{ outcome }] = await server('SELECT public.server_erase_account_v1($1) AS outcome', [del.id]);
    assert.equal(outcome, 'ERASED', `${label}: the account is erased`);
    assert.equal(await vectors('user_id = $1', [u]), 0, `${label}: vectors erased with the account`);
    await q('BEGIN');
    await q("SET LOCAL session_replication_role = 'replica'");
    await q('DELETE FROM personal_data_private.account_deletions WHERE user_id = $1', [u]);
    await q('DELETE FROM auth.users WHERE id = $1', [u]);
    await q('COMMIT');
  }
}
async function removeText() {
  if (!textInstalled) return;
  await q('BEGIN');
  await q("SET LOCAL session_replication_role = 'replica'");
  await q('DELETE FROM cognition_private.consent_texts WHERE version = $1', [TEXT_VERSION]);
  await q('COMMIT');
  textInstalled = false;
}

runVerifier('0243', async (setStage) => {
  await a.connect(); await b.connect(); await c.connect();
  // REFUSE without pgvector: the meaning scenarios must exercise the real operator and index (no emulation).
  const vector = await a.query("SELECT extversion FROM pg_extension WHERE extname = 'vector'");
  if (vector.rowCount !== 1) throw new Error('verify-migration-0243 requires the pgvector extension (migration 0216): refusing to run without the real operator');
  for (const client of [a, b, c]) {
    pids.set(client, (await client.query('SELECT pg_backend_pid() p')).rows[0].p);
    await client.query("SET lock_timeout = '20s'");
    await client.query("SET statement_timeout = '120s'");
  }
  await b.query('SET ROLE service_role');
  const report = createScenarioReport('0243', {
    query: q,
    restore: async () => {
      await q('ROLLBACK').catch(() => undefined); await q('RESET ROLE').catch(() => undefined);
      await b.query('ROLLBACK').catch(() => undefined); await b.query('SET ROLE service_role').catch(() => undefined);
      await c.query('ROLLBACK').catch(() => undefined); await c.query('RESET ROLE').catch(() => undefined);
    },
  });
  setStage('catalogue'); await catalogue(report);
  setStage('dedupe-order'); await dedupeAndOrder(report);
  setStage('hybrid'); await hybrid(report);
  setStage('modes-fences'); await modesAndFences(report);
  setStage('erasure'); await erasure(report);
  setStage('controls'); await controls(report);
  setStage('account');
  await report.section('A1 the account erasure removes every vector with the account; nothing remains', async () => {
    const before = await vectors('user_id = ANY ($1)', [committedUsers]);
    assert.ok(before > 0, 'the run left vectors to erase');
    await erase();
    await removeText();
    assert.equal(await vectors('true'), 0, 'the run leaves nothing behind');
  });
  report.print();
  report.assertAllPassed();
}, async () => {
  try { await q('ROLLBACK').catch(() => undefined); await c.query('ROLLBACK').catch(() => undefined); await erase('cleanup'); await removeText(); } finally {
    await a.end().catch(() => undefined); await b.end().catch(() => undefined); await c.end().catch(() => undefined);
  }
});
