// Real-PostgreSQL verifier for migration 0251 (INTEL-SEMANTIC-REVIEW-01, ARC 1 stage 1, WP1.7 completed: the knowledge
// embedding index worker's claim, the stage's kinds, the paused-lineage refusal and the ONE retrieval consumer - the reply's
// unified Reading context under ACTIVE only). It REFUSES to run without pgvector: every meaning scenario uses pgvector's own
// vector(768), its cosine operator and the real HNSW index. Synthetic data only: no provider is called; the vectors are
// deterministic fixtures whose cosines are computed here.
//
//   C0  catalogue: the consumer's responsibility (INTERPRETATION, one place) and the stage's kinds; the lease table
//       default-deny, postgres-owned, registered ACCOUNT_CASCADE; the claim / release / mode read service_role's only; the
//       consumer authenticated's only and STABLE; 0251's two counted edits present and 0243's lines intact
//   W1  the claim: LEGACY, HELD and a paused person are never claimed; SHADOW and ACTIVE with due work are; nothing due is
//       not claimed; a held lease is never claimed twice (two concurrent claimers); a released lease is claimable again
//   W2  the stage's kinds: an episode digest (WP2.2's, simulated inside a rolled-back transaction) is never offered
//   W3  never a paused-period turn: an explicit Memory made in a paused turn is never offered and the writer refuses it,
//       after the resume too; a topic established on a paused turn likewise; a Memory of a permitted turn is embedded
//   W4  a LATE index write is refused: work claimed and begun (epoch E), then a FORGET (the 0244 suppression command), a
//       pause + resume, a withdrawal, a deletion - each lands while "embedding" and the write records nothing
//   R1  the consumer under ACTIVE: the exact hit first, the neighbours next (offered by 0227's sqrt(2 ln n) over the
//       person's own distribution, computed here), each explained; the conversation's Readings by STRUCTURE; the words;
//       the topic's present name and the conversation's start; the Readings only
//   R2  modes: LEGACY, SHADOW and HELD answer nothing (the reply keeps v5, which still answers for the same person)
//   R3  deleted, forgotten or suppressed items are never returned - at once after the command's commit, while their vectors
//       still stand in the table and in pgvector's HNSW index (which alone would still return them)
//   R4  isolation: another person's identical Reading (same vector, same words) is never returned; another person's
//       conversation is refused (42501); anon cannot call; service_role cannot call
//   R5  dimension 768 enforced: a 767- or 1536-length query is refused; a 767-length vector cannot be stored
//   R6  SHADOW as the API runs it: the service-role search with the consumer's arguments (Readings, the conversation as the
//       anchor) answers under SHADOW exactly what the consumer answers once ACTIVE; the content-free comparison record the
//       API writes (responsibility RETRIEVAL, SHADOW_ONLY, ids and a code) is accepted by 0235's decision record
//   N1  NEGATIVE CONTROL: the work reader without the stage-kind filter offers the episode digest
//   N2  NEGATIVE CONTROL: the work reader without the paused-lineage filter offers the paused Memory; the writer without
//       the lineage records its vector
//   N3  NEGATIVE CONTROL: the claim without its lease check claims a leased person twice
//   N4  NEGATIVE CONTROL: the writer without its epoch comparison records a late result after a pause + resume
//   N5  NEGATIVE CONTROL: the consumer without its ACTIVE check serves a SHADOW person from the new path
//   N6  NEGATIVE CONTROL: the consumer without its owner check answers on another person's conversation
//   N7  NEGATIVE CONTROL: the search without its read bar lets the consumer return a deleted Reading
//   A1  the account erasure removes the leases and the vectors with the account
import './before-one-path.mjs'; // 0304 (declared): a person as they stood before the one path began with the agreement
import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import process from 'node:process';
import pg from 'pg';
import { createScenarioReport } from './verifier-scenarios.mjs';
import { runVerifier } from './public-runtime-verifier-support.mjs';
import { SEARCH_BAR_WEAKENING_0259, WORK_PAUSED_WEAKENING_0259, before0291, setBasedBar0259Applied } from './isr-01-0259-anchor.mjs';

const URL_ = process.env.DATABASE_URL;
const a = new pg.Client({ connectionString: URL_ });
const b = new pg.Client({ connectionString: URL_ });
const c = new pg.Client({ connectionString: URL_ });
const q = (sql, v = []) => a.query(sql, v);
const rows = async (sql, v = []) => (await a.query(sql, v)).rows;
const one = async (sql, v = []) => (await rows(sql, v))[0];
const committedUsers = [];
const TEXT_VERSION = 'COGNITIVE_ANALYSIS_V9250';
let textInstalled = false;
const MODEL = 'text-embedding-3-small';
const DIMS = 768;
// RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 Final Corrective Round (DEC-16, 2026-12-15; a declared re-anchor): once 0259
// is applied the consumer's one responsibility (and the index's, whose leases and writes it governs) is RETRIEVAL, its own
// responsibility; before, INTERPRETATION. Every scenario below runs unchanged under the responsibility the database names.
let RESP = 'INTERPRETATION';
const TABLE = 'cognition_private.knowledge_embeddings';
const LEASES = 'cognition_private.knowledge_index_leases';
const SEARCH = 'public.server_unified_retrieval_v1(uuid,text,text[],real[],text,integer,text[],uuid,uuid,timestamptz,integer)';
const WRITER = 'public.server_record_knowledge_embedding_v1(uuid,text,bigint,text,uuid,text,integer,text,real[])';
const WORK = 'public.server_read_knowledge_embedding_work_v1(uuid,text,text,integer,integer)';
const CLAIM = 'public.server_claim_knowledge_index_work_v1(text,integer,integer,integer)';
const RELEASE = 'public.server_release_knowledge_index_lease_v1(uuid,uuid)';
const MODE = 'public.server_reply_retrieval_mode_v1(uuid)';
const CONSUMER = 'public.get_my_unified_reading_context_v1(uuid,text[],real[],text,integer,integer)';
const ITEMS = 'cognition_private.knowledge_items_v1(uuid,text,uuid)';

// ------------------------------------------------------------------------------------------------------------ vectors
/** A 768-dimension fixture vector at cosine `cos` to the query axis e0 (its rest on axis `axis`). */
function vec(cos, axis = 1, length = DIMS) {
  const v = new Array(length).fill(0);
  v[0] = cos;
  v[axis] = Math.sqrt(Math.max(0, 1 - cos * cos));
  return v;
}
const QUERY = (() => { const v = new Array(DIMS).fill(0); v[0] = 1; return v; })();
const sha = (t) => createHash('sha256').update(t, 'utf8').digest('hex');
const name = (fn) => fn.replace(/\(.*$/u, '');

// ------------------------------------------------------------------------------------------------------------ helpers
async function server(sql, v = [], client = a) {
  await client.query('SET ROLE service_role');
  try { return (await client.query(sql, v)).rows; } finally { await client.query('RESET ROLE').catch(() => undefined); }
}
async function asPerson(u, sql, v = [], client = a) {
  await client.query('SET ROLE authenticated');
  await client.query("SELECT set_config('request.jwt.claims', $1, false)", [JSON.stringify({ sub: u, role: 'authenticated' })]);
  try { return (await client.query(sql, v)).rows; } finally {
    await client.query('RESET ROLE').catch(() => undefined);
    await client.query("SELECT set_config('request.jwt.claims', '', false)").catch(() => undefined);
  }
}
const command = (fn, u, extra = [], client = b) => client.query(`SELECT * FROM public.${fn}($1, $2${extra.map((_, i) => `, $${i + 3}`).join('')})`, [u, randomUUID(), ...extra]);
const suppress = async (u, kind, ids, client = b) => (await command('server_suppress_cognitive_subjects_v1', u, [kind, ids], client)).rows[0].outcome;
const setMode = async (u, mode, responsibility = RESP) => (await one(
  "SELECT outcome FROM cognition_private.operator_set_activation_mode_v1($1, $2, $3, 'VERIFY_0251')", [u, responsibility, mode])).outcome;
const epochOf = async (u) => Number((await server('SELECT epoch FROM public.server_cognition_begin_v1($1)', [u]))[0].epoch);
const digestOf = async (u, kind, id) => (await one(`SELECT content_sha256 FROM ${name(ITEMS)}($1, $2, $3)`, [u, kind, id]))?.content_sha256;
async function record(u, kind, id, vector, { digest = null, epoch = null, client = a } = {}) {
  const d = digest ?? await digestOf(u, kind, id) ?? '0'.repeat(64);
  const e = epoch ?? await epochOf(u);
  return (await server(`SELECT outcome FROM ${name(WRITER)}($1, $2, $3, $4, $5, $6, $7, $8, $9)`, [u, RESP, e, kind, id, MODEL, DIMS, d, vector], client))[0].outcome;
}
const work = (u, limit = 64) => server(`SELECT * FROM ${name(WORK)}($1, $2, $3, $4, $5)`, [u, RESP, MODEL, DIMS, limit]);
const claim = (client = a, limit = 64, lease = 300) => server(`SELECT * FROM ${name(CLAIM)}($1, $2, $3, $4)`, [MODEL, DIMS, lease, limit], client);
const claimed = async (u, client = a) => (await claim(client)).filter((r) => r.user_id === u);
const release = async (u, lease) => (await server(`SELECT ${name(RELEASE)}($1, $2) AS r`, [u, lease]))[0].r;
/** The consumer, as the reply calls it (authenticated, the person's own claims). */
async function context(u, s, { terms = [], query = QUERY, limit = 32, client = a } = {}) {
  return asPerson(u, `SELECT * FROM ${name(CONSUMER)}($1, $2, $3, $4, $5, $6)`,
    [s, terms, query, query ? MODEL : null, query ? DIMS : null, limit], client);
}
async function search(u, { kinds = null, terms = [], query = QUERY, limit = 32 } = {}) {
  return server(`SELECT * FROM ${name(SEARCH)}($1, $2, $3, $4, $5, $6, $7, NULL, NULL, NULL, $8)`, [u, RESP, terms, query, MODEL, DIMS, kinds, limit]);
}
const vectors = async (where, v = []) => Number((await one(`SELECT count(*) n FROM ${TABLE} WHERE ${where}`, v)).n);
async function rewrite(fn, from, to) {
  const body = (await one('SELECT pg_get_functiondef($1::regprocedure) d', [fn])).d;
  const found = body.split(from).length - 1;
  assert.equal(found, 1, `the negative control's anchor occurs once in ${fn}`);
  await q(body.replace(from, to));
}
const pids = new Map();
async function waitsOnLock(client) {
  const pid = pids.get(client);
  for (let i = 0; i < 80; i += 1) {
    await new Promise((r) => setTimeout(r, 100));
    if ((await one("SELECT wait_event_type = 'Lock' w FROM pg_stat_activity WHERE pid = $1", [pid]))?.w === true) return true;
  }
  return false;
}

// ------------------------------------------------------------------------------------------------------------ fixtures
async function replica(work_) {
  await q('BEGIN');
  await q("SET LOCAL session_replication_role = 'replica'");
  try { await work_(); await q('COMMIT'); } catch (e) { await q('ROLLBACK'); throw e; }
}
async function installText() {
  if (textInstalled) return;
  await q("SELECT * FROM cognition_private.install_consent_text_v1($1, 'نص موافقة اصطناعي للاختبار', 'synthetic test consent text')", [TEXT_VERSION]);
  textInstalled = true;
}
async function person(mode = 'SHADOW') {
  const id = randomUUID();
  await q('INSERT INTO auth.users(id) VALUES ($1)', [id]);
  committedUsers.push(id);
  assert.equal((await command('server_grant_cognitive_consent_v1', id, [TEXT_VERSION])).rows[0].outcome, 'GRANTED');
  if (mode !== 'LEGACY') assert.equal(await setMode(id, mode), 'CHANGED');
  return id;
}
async function newSession(u) {
  const id = randomUUID();
  await q("INSERT INTO public.conversation_sessions (id, user_id, status, channel) VALUES ($1, $2, 'ACTIVE', 'TEXT')", [id, u]);
  return id;
}
/** A turn inserted with its triggers (0236 stamps it with the person's epoch and whether analysis was permitted). */
async function turn(u, s) {
  const id = randomUUID();
  await q("INSERT INTO public.conversation_turns (id, session_id, user_id, role, status, content) VALUES ($1, $2, $3, 'USER', 'COMPLETED', 'x')", [id, s, u]);
  return id;
}
let serial = 0;
async function reading(u, { s = null, terms = [], statement = null } = {}) {
  const id = randomUUID();
  serial += 1;
  await replica(async () => {
    await q(`INSERT INTO public.hypotheses (id, user_id, statement, type, domain, scope, origin, status)
             VALUES ($1, $2, $3, 'BEHAVIORAL', 'GENERAL', $4, 'SYSTEM_GENERATED', 'CANDIDATE')`,
    [id, u, statement ?? `synthetic reading ${serial}`, s ? `CONVERSATION_SESSION:${s}` : 'PERSONAL']);
    for (const t of terms) await q('INSERT INTO public.reading_retrieval_terms (hypothesis_id, user_id, term) VALUES ($1, $2, $3)', [id, u, t]);
  });
  return id;
}
/** An explicit Memory; with `fromTurn`, the person's REMEMBER command of that turn made it (its lineage). */
async function memory(u, { s = null, fromTurn = null, content = null } = {}) {
  const id = randomUUID();
  serial += 1;
  await replica(async () => {
    await q(`INSERT INTO public.memories (id, user_id, scope, type, content, source, confidence, importance, status)
             VALUES ($1, $2, 'USER', 'PERSONAL_FACT', $3, 'USER_STATED', 0.9, 0.5, 'ACTIVE')`, [id, u, content ?? `synthetic memory ${serial}`]);
    if (fromTurn) {
      await q(`INSERT INTO public.memory_control_commands (id, user_id, session_id, source_turn_id, kind, outcome, result_memory_id)
               VALUES (gen_random_uuid(), $1, $2, $3, 'REMEMBER', 'REMEMBERED', $4)`, [u, s, fromTurn, id]);
    }
  });
  return id;
}
/** A named topic established on a unit of `turnId` (a fresh turn when none). */
async function topic(u, s, label, turnId = null) {
  const [id, focus, handle, batch, unit] = [randomUUID(), randomUUID(), randomUUID(), randomUUID(), randomUUID()];
  const t = turnId ?? randomUUID();
  await replica(async () => {
    if (!turnId) await q("INSERT INTO public.conversation_turns (id, session_id, user_id, role, status, content) VALUES ($1, $2, $3, 'USER', 'COMPLETED', 'x')", [t, s, u]);
    await q(`INSERT INTO public.conversation_unit_commit_batches (id, user_id, session_id, source_turn_id, canonical_fingerprint, source_content_sha256,
               unit_count, evaluator_version, policy_version, segmentation_provider, segmentation_model, segmentation_prompt_version)
             VALUES ($1, $2, $3, $4, sha256($5::bytea), sha256($5::bytea), 1, 'v1', 'v1', 'PROBE', 'probe', 'v1')`, [batch, u, s, t, Buffer.from(`${s}:${t}`)]);
    await q(`INSERT INTO public.conversation_units (id, user_id, session_id, source_turn_id, commit_batch_id, source_role, speaker_state, source_modality,
               ordinal_within_turn, source_span_start, source_span_end, committed_text, source_content_sha256, session_position)
             VALUES ($1, $2, $3, $4, $5, 'USER', 'RESOLVED', 'TEXT', 0, 0, 1, 'x', sha256(convert_to('x', 'UTF8')), 1)`, [unit, u, s, t, batch]);
    await q(`INSERT INTO public.conversation_emerging_focuses (id, user_id, session_id, grounding_handle_id, started_cu_id, started_sp, started_event_sequence)
             VALUES ($1, $2, $3, $4, $5, 1, 1)`, [focus, u, s, handle, unit]);
    await q(`INSERT INTO public.conversation_threads (id, user_id, grounding_emerging_focus_id, established_session_id, established_cu_id, established_sp,
               established_event_sequence, establishment_path) VALUES ($1, $2, $3, $4, $5, 1, 2, 'TE-01')`, [id, u, focus, s, unit]);
    await q("INSERT INTO public.conversation_thread_semantic_names (thread_id, user_id, name_text, prompt_version) VALUES ($1, $2, $3, 'probe-v1')", [id, u, label]);
  });
  return id;
}
async function bind(u, s, thread, hypothesis) {
  await replica(() => q(`INSERT INTO public.thread_reading_bindings (binding_id, user_id, session_id, thread_id, hypothesis_id, bound_sp, bound_event_sequence, world_version)
           VALUES (gen_random_uuid(), $1, $2, $3, $4, 1, 1, 1)`, [u, s, thread, hypothesis]));
}
/** The episode-digest source of WP2.2, simulated inside the caller's transaction (rolled back): one digest for `s`. */
async function simulateDigestSource(s) {
  await rewrite(ITEMS, "      -- EPISODE_DIGEST: no digest exists before WP2.2; nothing is yielded (header 1).\n",
    `      UNION ALL SELECT 'EPISODE_DIGEST', '${randomUUID()}'::uuid, 'simulated digest', clock_timestamp(), '${s}'::uuid
        WHERE (p_kind IS NULL OR p_kind = 'EPISODE_DIGEST')\n`);
}

// ------------------------------------------------------------------------------------------------------------------- C0
async function catalogue(report) {
  await report.section('C0 catalogue: one consumer responsibility, the stage\'s kinds, the lease table default-deny, grants, the counted edits', async () => {
    const ext = await one("SELECT x.extversion v FROM pg_extension x WHERE x.extname = 'vector'");
    console.log(`[0251] pgvector ${ext.v}`);
    assert.equal((await one('SELECT cognition_private.reply_retrieval_responsibility_v1() r')).r, RESP);
    assert.deepEqual((await one('SELECT cognition_private.knowledge_index_stage_kinds_v1() k')).k, ['TOPIC_NAME_GIST', 'MEMORY_ITEM', 'READING']);
    const t = await one('SELECT c.relrowsecurity rls, pg_get_userbyid(c.relowner) owner FROM pg_class c WHERE c.oid = $1::regclass', [LEASES]);
    assert.deepEqual(t, { rls: true, owner: 'postgres' });
    for (const role of ['anon', 'authenticated', 'service_role']) {
      assert.equal((await one("SELECT has_table_privilege($1, $2, 'SELECT,INSERT,UPDATE,DELETE') p", [role, LEASES])).p, false, `no ${role} privilege on the leases`);
    }
    assert.equal((await one('SELECT coverage FROM account_erasure_private.coverage_registry WHERE relation = $1', [LEASES]))?.coverage, 'ACCOUNT_CASCADE');
    assert.deepEqual(await rows("SELECT confrelid::regclass::text p, confdeltype d FROM pg_constraint WHERE conrelid = $1::regclass AND contype = 'f'", [LEASES]),
      [{ p: 'users', d: 'c' }]);
    for (const fn of [CLAIM, RELEASE, MODE]) {
      assert.deepEqual(await one(`SELECT p.prosecdef d, has_function_privilege('service_role', p.oid, 'EXECUTE') s, has_function_privilege('authenticated', p.oid, 'EXECUTE') au,
          has_function_privilege('anon', p.oid, 'EXECUTE') an, array_to_string(p.proconfig, ',') cfg FROM pg_proc p WHERE p.oid = $1::regprocedure`, [fn]),
      { d: true, s: true, au: false, an: false, cfg: 'search_path=""' }, fn);
    }
    assert.deepEqual(await one(`SELECT p.prosecdef d, p.provolatile v, has_function_privilege('service_role', p.oid, 'EXECUTE') s, has_function_privilege('authenticated', p.oid, 'EXECUTE') au,
        has_function_privilege('anon', p.oid, 'EXECUTE') an FROM pg_proc p WHERE p.oid = $1::regprocedure`, [CONSUMER]),
    { d: true, v: 's', s: false, au: true, an: false }, 'the consumer: authenticated only, STABLE (it cannot write)');
    // RE-ANCHORED by ARC 2 Stage 5 (0291; declared): read with exactly 0291's counted edits undone.
    const work_ = before0291((await one('SELECT prosrc s FROM pg_proc WHERE oid = $1::regprocedure', [WORK])).s, WORK);
    const writer = before0291((await one('SELECT prosrc s FROM pg_proc WHERE oid = $1::regprocedure', [WRITER])).s, WRITER);
    assert.equal(work_.split('cognition_private.knowledge_index_stage_kinds_v1()').length - 1, 1);
    // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 Final Corrective Round (B-1, 2026-12-15; a declared re-anchor): once 0259 is applied the
    // work reader bars and refuses paused lineage through the set-based relations (one anti-join each).
    const setBased = await setBasedBar0259Applied(rows);
    assert.equal(work_.split(setBased ? 'cognition_private.paused_lineage_items_v1(' : 'cognition_private.knowledge_item_paused_lineage_v1(').length - 1, 1);
    assert.equal(writer.split('cognition_private.knowledge_item_lineage_v1(p_user_id, p_item_kind, p_item_id)').length - 1, 1);
    for (const line of ["NOT IN ('SHADOW', 'ACTIVE')", setBased ? 'unbarred_knowledge_items_v1(' : 'knowledge_item_barred_v1(', 'e.content_sha256 = i.content_sha256']) assert.ok(work_.includes(line), `the work reader keeps ${line}`);
    for (const line of ["coalesce(v_epoch, 1) <> p_epoch", "'STALE'", "'DUPLICATE'", 'pg_advisory_xact_lock']) assert.ok(writer.includes(line), `the writer keeps ${line}`);
  });
}

// ---------------------------------------------------------------------------------------------------------- W1 .. W4
async function claims(report) {
  await report.section('W1 the claim: only SHADOW / ACTIVE with due work, once per lease, again after release', async () => {
    const legacy = await person('LEGACY'); await memory(legacy);
    const held = await person('ACTIVE'); await memory(held); assert.equal(await setMode(held, 'HELD'), 'CHANGED');
    const paused = await person('SHADOW'); await memory(paused);
    assert.equal((await command('server_pause_cognitive_analysis_v1', paused)).rows[0].outcome, 'PAUSED');
    const shadow = await person('SHADOW'); await memory(shadow);
    const active = await person('ACTIVE'); await memory(active);
    const done = await person('ACTIVE'); const dm = await memory(done);
    assert.equal(await record(done, 'MEMORY_ITEM', dm, vec(0.4)), 'RECORDED');
    const first = await claim();
    const ids = first.map((r) => r.user_id);
    for (const [u, label] of [[legacy, 'LEGACY'], [held, 'HELD'], [paused, 'a pause'], [done, 'nothing due']]) assert.ok(!ids.includes(u), `${label}: never claimed`);
    assert.ok(ids.includes(shadow) && ids.includes(active), 'SHADOW and ACTIVE with due work are claimed');
    assert.ok(first.every((r) => r.responsibility === RESP));
    assert.deepEqual(await claimed(shadow), [], 'a held lease is not claimed again');
    const lease = first.find((r) => r.user_id === shadow).lease_id;
    assert.equal(await release(shadow, randomUUID()), false, 'another lease id releases nothing');
    assert.equal(await release(shadow, lease), true);
    assert.equal((await claimed(shadow)).length, 1, 'released: claimable again');
    // Two concurrent claimers: a person is held by exactly one.
    const racer = await person('SHADOW'); await memory(racer);
    const [x, y] = await Promise.all([claimed(racer, b), claimed(racer, c)]);
    assert.equal(x.length + y.length, 1, 'two claimers never hold the same person');
  });

  await report.section('W2 the stage\'s kinds: an episode digest (WP2.2, simulated) is never offered', async () => {
    const u = await person();
    const s = await newSession(u);
    await memory(u);
    await q('BEGIN');
    try {
      await simulateDigestSource(s);
      const kinds = (await work(u)).map((w) => w.item_kind);
      assert.ok(kinds.includes('MEMORY_ITEM'));
      assert.ok(!kinds.includes('EPISODE_DIGEST'), 'the stage indexes no digest');
    } finally { await q('ROLLBACK'); }
  });

  await report.section('W3 never a paused-period turn: the paused Memory and topic are never offered nor recorded, after the resume too', async () => {
    const u = await person();
    const s = await newSession(u);
    const before = await turn(u, s);
    const permitted = await memory(u, { s, fromTurn: before });
    assert.equal((await command('server_pause_cognitive_analysis_v1', u)).rows[0].outcome, 'PAUSED');
    const during = await turn(u, s);
    assert.equal((await one('SELECT analysis_permitted p FROM cognition_private.evidence_epochs WHERE evidence_id = $1', [during]))?.p, false, '0236 stamped the paused turn');
    const pausedMemory = await memory(u, { s, fromTurn: during });
    const pausedTopic = await topic(u, s, 'paused topic', during);
    assert.equal((await command('server_resume_cognitive_analysis_v1', u)).rows[0].outcome, 'RESUMED');
    const offered = (await work(u)).map((w) => w.item_id);
    assert.ok(offered.includes(permitted), 'the Memory of a permitted turn is offered');
    assert.ok(!offered.includes(pausedMemory) && !offered.includes(pausedTopic), 'nothing of the paused turn is offered');
    assert.equal(await record(u, 'MEMORY_ITEM', pausedMemory, vec(0.5)), 'DISCARDED_NOT_PERMITTED', 'the writer refuses the paused Memory');
    assert.equal(await record(u, 'TOPIC_NAME_GIST', pausedTopic, vec(0.5)), 'DISCARDED_NOT_PERMITTED', 'and the paused topic');
    assert.equal(await record(u, 'MEMORY_ITEM', permitted, vec(0.5)), 'RECORDED');
    assert.equal(await vectors('user_id = $1', [u]), 1);
  });

  await report.section('W4 a LATE index write is refused: a FORGET, a pause + resume, a withdrawal, a deletion land while embedding', async () => {
    const u = await person();
    const [m1, m2, m3, m4] = [await memory(u), await memory(u), await memory(u), await memory(u)];
    const [lease] = await claimed(u);
    assert.ok(lease, 'claimed');
    const epoch = await epochOf(u);                       // the gate at work start (CognitionGateService.begin)
    const due = new Map((await work(u)).map((w) => [w.item_id, w.content_sha256]));
    assert.equal(due.size, 4);
    // ... the provider call is in flight; the person acts:
    assert.equal(await suppress(u, 'MEMORY', [m1]), 'SUPPRESSED');                   // the 0244 FORGET command
    assert.equal(await record(u, 'MEMORY_ITEM', m1, vec(0.9), { digest: due.get(m1), epoch }), 'DISCARDED_SUPPRESSED');
    assert.equal(await record(u, 'MEMORY_ITEM', m2, vec(0.9), { digest: due.get(m2), epoch }), 'DISCARDED_CONSENT_CHANGED', 'the epoch moved: the whole batch is late');
    const e2 = await epochOf(u);
    assert.equal((await command('server_pause_cognitive_analysis_v1', u)).rows[0].outcome, 'PAUSED');
    assert.equal((await command('server_resume_cognitive_analysis_v1', u)).rows[0].outcome, 'RESUMED');
    assert.equal(await record(u, 'MEMORY_ITEM', m3, vec(0.9), { digest: due.get(m3), epoch: e2 }), 'DISCARDED_CONSENT_CHANGED', 'a pause + resume in flight');
    await replica(() => q("UPDATE public.memories SET status = 'DELETED' WHERE id = $1", [m4]));
    assert.equal(await record(u, 'MEMORY_ITEM', m4, vec(0.9), { digest: due.get(m4) }), 'NOT_FOUND', 'a deleted Memory is no longer an item');
    const e3 = await epochOf(u);
    assert.equal((await command('server_withdraw_cognitive_consent_v1', u)).rows[0].outcome, 'WITHDRAWN');
    assert.equal(await record(u, 'MEMORY_ITEM', m3, vec(0.9), { digest: due.get(m3), epoch: e3 }), 'DISCARDED_NOT_PERMITTED', 'a withdrawal in flight');
    assert.equal(await vectors('user_id = $1', [u]), 0, 'no late write landed');
    assert.equal(await release(u, lease.lease_id), true);
    assert.deepEqual(await claimed(u), [], 'withdrawn: never claimed again');
  });

  await report.section('W5 RACE: a FORGET committing while the writer waits is never overtaken (command first, writer after)', async () => {
    const u = await person();
    const m = await memory(u);
    const digest = await digestOf(u, 'MEMORY_ITEM', m);
    const epoch = await epochOf(u);
    await b.query('BEGIN');
    try {
      assert.equal(await suppress(u, 'MEMORY', [m]), 'SUPPRESSED');
      const pending = record(u, 'MEMORY_ITEM', m, vec(0.9), { digest, epoch, client: c });
      assert.ok(await waitsOnLock(c), 'the writer waits on the person\'s lock');
      await b.query('COMMIT');
      assert.equal(await pending, 'DISCARDED_SUPPRESSED');
    } finally { await b.query('ROLLBACK').catch(() => undefined); }
    assert.equal(await vectors('item_id = $1', [m]), 0);
  });
}

// ---------------------------------------------------------------------------------------------------------- R1 .. R5
/** A person with a conversation and 33 Readings: an exact hit, two neighbours, 30 background ones; plus a Memory and a topic. */
async function corpus(mode = 'ACTIVE') {
  const u = await person(mode);
  const s = await newSession(u);
  const other = await newSession(u);
  const T = await topic(u, s, 'gamma topic');
  const exact = await reading(u, { s: other });
  const near1 = await reading(u, { s: other }); const near2 = await reading(u, { s: other });
  const background = [];
  for (let i = 0; i < 30; i += 1) background.push(await reading(u, { s: other }));
  const worded = background[0];
  await replica(() => q('INSERT INTO public.reading_retrieval_terms (hypothesis_id, user_id, term) VALUES ($1, $2, $3)', [worded, u, 'alpha']));
  const scoped = background[1];
  await replica(() => q('UPDATE public.hypotheses SET scope = $2 WHERE id = $1', [scoped, `CONVERSATION_SESSION:${s}`]));
  await bind(u, s, T, exact);
  const M = await memory(u);
  const sims = new Map([[exact, 1], [near1, 0.93], [near2, 0.9]]);
  background.forEach((id, i) => sims.set(id, -0.2 + (0.4 * i) / 29));
  for (const [id, cos] of sims) assert.equal(await record(u, 'READING', id, vec(cos, 1 + (serial % 700))), 'RECORDED');
  assert.equal(await record(u, 'MEMORY_ITEM', M, vec(0.99)), 'RECORDED');
  assert.equal(await record(u, 'TOPIC_NAME_GIST', T, vec(0.98)), 'RECORDED');
  return { u, s, other, T, exact, near1, near2, background, worded, scoped, M, sims };
}
/** 0227's rule, computed here: offered when the margin over the person's own distribution reaches sqrt(2 ln n), else the nearest. */
function offeredBy(sims) {
  const values = [...sims.values()];
  const n = values.length;
  const mean = values.reduce((x, y) => x + y, 0) / n;
  const sd = Math.sqrt(values.reduce((x, y) => x + (y - mean) ** 2, 0) / n);
  const bar = Math.sqrt(2 * Math.log(n));
  const head = [...sims].filter(([, v]) => (v - mean) / sd >= bar).map(([id]) => id);
  return head.length ? head : [[...sims].sort((x, y) => y[1] - x[1])[0][0]];
}

async function consumer(report) {
  await report.section('R1 ACTIVE: the exact hit first, the neighbours next, explained; STRUCTURE and WORDS; the grounding columns; Readings only', async () => {
    const f = await corpus();
    const expected = offeredBy(f.sims);
    assert.deepEqual(new Set(expected), new Set([f.exact, f.near1, f.near2]), 'the fixture: the head is the exact hit and its two neighbours');
    const hits = await context(f.u, f.s, { terms: ['alpha'] });
    const ids = hits.map((h) => h.id);
    assert.deepEqual(ids.slice(0, 3), [f.exact, f.near1, f.near2], 'the exact hit first, then its neighbours by cosine');
    assert.deepEqual(hits.map((h) => h.retrieval_rank), hits.map((_, i) => i + 1), 'in the search\'s own rank order (one engine, no fusion)');
    const byId = new Map(hits.map((h) => [h.id, h]));
    assert.ok(Math.abs(byId.get(f.exact).similarity - 1) < 1e-5, 'pgvector\'s cosine of the exact hit');
    assert.deepEqual(byId.get(f.exact).retrieval_stages, ['MEANING']);
    for (const n of [f.near1, f.near2]) {
      assert.deepEqual(byId.get(n).retrieval_stages, ['MEANING'], 'a neighbour by meaning alone');
      assert.ok(Math.abs(byId.get(n).similarity - f.sims.get(n)) < 1e-5);
      assert.ok(byId.get(n).meaning_margin >= Math.sqrt(2 * Math.log(f.sims.size)), 'offered on its margin');
    }
    assert.ok(ids.indexOf(f.near1) < ids.indexOf(f.near2), 'the nearer neighbour first');
    assert.deepEqual(byId.get(f.worded).retrieval_stages, ['WORDS'], 'the turn\'s words');
    assert.deepEqual(byId.get(f.scoped).retrieval_stages, ['STRUCTURE'], 'the conversation\'s own Reading');
    assert.equal(ids.length, 5, 'nothing without relevance evidence: the background stays out');
    assert.equal(byId.get(f.exact).topic_name, 'gamma topic');
    assert.equal(byId.get(f.exact).topic_thread_id, f.T);
    assert.ok(byId.get(f.scoped).conversation_started_at instanceof Date, 'the conversation\'s start, as v5 gives it');
    assert.ok(!ids.includes(f.M) && !ids.includes(f.T), 'Readings only');
    assert.ok(hits.every((h) => h.user_id === f.u));
    assert.equal((await context(f.u, f.s, { terms: ['alpha'], limit: 2 })).length, 2, 'consumer-sized');
    const lexical = await context(f.u, f.s, { terms: ['alpha'], query: null });
    assert.deepEqual(new Set(lexical.map((h) => h.id)), new Set([f.worded, f.scoped]), 'no query vector: words and structure only');
  });

  await report.section('R2 modes: LEGACY, SHADOW and HELD answer nothing (v5 keeps answering for the same person); the mode read', async () => {
    const f = await corpus('ACTIVE');
    assert.deepEqual(await server(`SELECT * FROM ${name(MODE)}($1)`, [f.u]), [{ responsibility: RESP, mode: 'ACTIVE' }]);
    for (const mode of ['SHADOW', 'HELD', 'LEGACY']) {
      assert.equal(await setMode(f.u, mode), 'CHANGED');
      assert.deepEqual(await context(f.u, f.s, { terms: ['alpha'] }), [], `${mode}: the consumer answers nothing`);
      assert.deepEqual(await server(`SELECT mode FROM ${name(MODE)}($1)`, [f.u]), [{ mode }]);
      const v5 = await asPerson(f.u, 'SELECT id FROM public.get_my_reading_context_v5($1, $2, NULL, NULL, NULL, 64)', [f.s, ['alpha']]);
      assert.ok(v5.some((h) => h.id === f.worded), `${mode}: the present read answers as before`);
    }
    const stranger = randomUUID();
    assert.deepEqual(await server(`SELECT * FROM ${name(MODE)}($1)`, [stranger]), [{ responsibility: RESP, mode: 'LEGACY' }], 'no row: LEGACY');
  });

  await report.section('R3 deleted, forgotten, suppressed: never returned at once, while their vectors still stand in the table and the HNSW index', async () => {
    const f = await corpus();
    assert.ok((await context(f.u, f.s)).some((h) => h.id === f.near1));
    assert.equal(await suppress(f.u, 'READING', [f.near1]), 'SUPPRESSED');
    assert.equal(await vectors('item_id = $1', [f.near1]), 1, 'the vector still stands (the erasure follows)');
    const own = (await one(`SELECT embedding::text e FROM ${TABLE} WHERE item_id = $1`, [f.near1])).e;
    await q('BEGIN');
    try {
      await q('SET LOCAL enable_seqscan = off');
      const ann = `SELECT item_id FROM ${TABLE} ORDER BY embedding OPERATOR(extensions.<=>) $1::extensions.vector LIMIT 3`;
      const plan = (await rows(`EXPLAIN ${ann}`, [own])).map((r) => r['QUERY PLAN']).join('\n');
      assert.match(plan, /cognition_knowledge_embeddings_hnsw_idx/u, 'the approximate search runs on the HNSW index');
      assert.ok((await rows(ann, [own])).some((r) => r.item_id === f.near1), 'pgvector\'s index alone would still return it');
    } finally { await q('ROLLBACK'); }
    assert.ok(!(await context(f.u, f.s)).some((h) => h.id === f.near1), 'the consumer never does, from the command\'s commit');
    assert.equal(await suppress(f.u, 'SESSION', [f.other]), 'SUPPRESSED');
    const left = (await context(f.u, f.s)).map((h) => h.id);
    assert.ok(!left.includes(f.exact) && !left.includes(f.near2), 'Readings of a deleted conversation are never returned');
    // A forgotten Memory (the 0244 FORGET: status DELETED + the suppression command) through the same search.
    assert.ok((await search(f.u, { kinds: ['MEMORY_ITEM'] })).some((h) => h.item_id === f.M));
    await replica(() => q("UPDATE public.memories SET status = 'DELETED' WHERE id = $1", [f.M]));
    assert.equal(await suppress(f.u, 'MEMORY', [f.M]), 'SUPPRESSED');
    assert.equal(await vectors('item_id = $1', [f.M]), 1);
    assert.deepEqual(await search(f.u, { kinds: ['MEMORY_ITEM'] }), [], 'a forgotten Memory is never returned');
    assert.equal(await suppress(f.u, 'THREAD', [f.T]), 'SUPPRESSED');
    assert.deepEqual(await search(f.u, { kinds: ['TOPIC_NAME_GIST'] }), [], 'a deleted topic is never returned');
    // A withdrawal: nothing at all.
    assert.equal((await command('server_withdraw_cognitive_consent_v1', f.u)).rows[0].outcome, 'WITHDRAWN');
    assert.deepEqual(await context(f.u, f.s, { terms: ['alpha'] }), []);
  });

  await report.section('R4 isolation: another person\'s identical Reading never returned; another person\'s conversation refused; anon and service_role cannot call', async () => {
    const f = await corpus();
    const g = await person('ACTIVE');
    const gs = await newSession(g);
    const twin = await reading(g, { s: gs, terms: ['alpha'] });
    assert.equal(await record(g, 'READING', twin, vec(1)), 'RECORDED');
    const mine = (await context(f.u, f.s, { terms: ['alpha'] })).map((h) => h.id);
    assert.ok(!mine.includes(twin) && mine.includes(f.exact), 'only the caller\'s own');
    assert.deepEqual((await context(g, gs, { terms: ['alpha'] })).map((h) => h.id), [twin]);
    await assert.rejects(context(f.u, gs), (e) => e.code === '42501', 'another person\'s conversation is refused');
    await q('SET ROLE anon');
    try {
      await assert.rejects(q(`SELECT * FROM ${name(CONSUMER)}($1, NULL, NULL, NULL, NULL, 5)`, [f.s]), (e) => e.code === '42501');
    } finally { await q('RESET ROLE'); }
    await assert.rejects(server(`SELECT * FROM ${name(CONSUMER)}($1, NULL, NULL, NULL, NULL, 5)`, [f.s]), (e) => e.code === '42501', 'service_role holds no grant');
  });

  await report.section('R5 dimension 768 enforced: a 767- or 1536-length query refused; a 767-length vector unstorable', async () => {
    const f = await corpus();
    for (const len of [767, 1536]) {
      await assert.rejects(context(f.u, f.s, { query: vec(1, 1, len) }), (e) => e.code === '22023', `a ${len}-length query`);
    }
    await assert.rejects(asPerson(f.u, `SELECT * FROM ${name(CONSUMER)}($1, NULL, $2, $3, 1536, 5)`, [f.s, vec(1, 1, 1536), MODEL]), (e) => e.code === '22023', 'the 1536 configuration');
    await assert.rejects(server(`SELECT outcome FROM ${name(WRITER)}($1, $2, $3, 'READING', $4, $5, $6, $7, $8)`,
      [f.u, RESP, await epochOf(f.u), f.exact, MODEL, DIMS, await digestOf(f.u, 'READING', f.exact), vec(1, 1, 767)]), (e) => e.code === '22023', 'the writer refuses 767');
    await q('BEGIN');
    try {
      await q("SET LOCAL session_replication_role = 'replica'");
      await assert.rejects(q(`INSERT INTO ${TABLE} (user_id, item_kind, item_id, hypothesis_id, embedding_model, dimensions, text_format, content_sha256, embedding)
          VALUES ($1, 'READING', $2, $2, $3, 767, 1, $4, $5::real[]::extensions.vector)`, [f.u, f.exact, MODEL, sha('x'), vec(1, 1, 767)]), () => true, 'vector(768) refuses 767');
    } finally { await q('ROLLBACK'); }
  });

  await report.section('R6 SHADOW as the API runs it: the same search answers what ACTIVE would supply; the content-free comparison record is accepted', async () => {
    const f = await corpus('SHADOW');
    const shadow = await server(`SELECT item_id, rank FROM ${name(SEARCH)}($1, $2, $3, $4, $5, $6, ARRAY['READING'], NULL, $7, NULL, 32) ORDER BY rank`,
      [f.u, RESP, ['alpha'], QUERY, MODEL, DIMS, f.s]);
    assert.ok(shadow.length > 0, 'the search answers under SHADOW');
    assert.deepEqual(await context(f.u, f.s, { terms: ['alpha'] }), [], 'the consumer supplies nothing under SHADOW');
    const ids = shadow.map((r) => r.item_id);
    const id = (await server('SELECT public.server_record_cognitive_decision_v1($1, $2::jsonb) AS id', [f.u, JSON.stringify({
      responsibility: 'RETRIEVAL', mode: 'SHADOW', decisionKind: 'REPLY_READING_RETRIEVAL', outcome: 'SHADOW_ONLY',
      reasonCode: `SHARED_0_OF_${ids.length}_PRESENT_0`, subjectIds: ids, sessionId: f.s })]))[0].id;
    const stored = await one('SELECT responsibility, mode, outcome, cardinality(subject_ids) n FROM cognition_private.decision_records WHERE id = $1', [id]);
    assert.deepEqual(stored, { responsibility: 'RETRIEVAL', mode: 'SHADOW', outcome: 'SHADOW_ONLY', n: ids.length });
    assert.equal(await setMode(f.u, 'ACTIVE'), 'CHANGED');
    assert.deepEqual((await context(f.u, f.s, { terms: ['alpha'] })).map((r) => r.id), ids, 'ACTIVE supplies exactly what SHADOW compared');
  });
}

// ---------------------------------------------------------------------------------------------------- negative controls
async function controls(report) {
  await report.section('N1 NEGATIVE CONTROL: the work reader without the stage-kind filter offers the episode digest', async () => {
    const u = await person();
    const s = await newSession(u);
    await q('BEGIN');
    try {
      await simulateDigestSource(s);
      assert.ok(!(await work(u)).some((w) => w.item_kind === 'EPISODE_DIGEST'));
      await rewrite(WORK, '     AND i.item_kind = ANY (cognition_private.knowledge_index_stage_kinds_v1())\n', '');
      assert.ok((await work(u)).some((w) => w.item_kind === 'EPISODE_DIGEST'), 'weakened: the digest is offered');
    } finally { await q('ROLLBACK'); }
  });
  await report.section('N2 NEGATIVE CONTROL: without the lineage filters the paused Memory is offered and its vector recorded', async () => {
    const u = await person();
    const s = await newSession(u);
    assert.equal((await command('server_pause_cognitive_analysis_v1', u)).rows[0].outcome, 'PAUSED');
    const m = await memory(u, { s, fromTurn: await turn(u, s) });
    assert.equal((await command('server_resume_cognitive_analysis_v1', u)).rows[0].outcome, 'RESUMED');
    assert.deepEqual(await work(u), []);
    await q('BEGIN');
    try {
      // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 Final Corrective Round (B-1, 2026-12-15; a declared re-anchor): once 0259 is applied the
      // paused-lineage refusal is an anti-join of the set-based relation; the same weakening removes it.
      await rewrite(WORK, ...((await setBasedBar0259Applied(rows)) ? WORK_PAUSED_WEAKENING_0259
        : ['     AND NOT cognition_private.knowledge_item_paused_lineage_v1(p_user_id, i.item_kind, i.item_id)\n', '']));
      assert.deepEqual((await work(u)).map((w) => w.item_id), [m], 'weakened: offered');
      await rewrite(WRITER, 'cognition_private.knowledge_item_lineage_v1(p_user_id, p_item_kind, p_item_id)', "'{}'::uuid[]");
      assert.equal(await record(u, 'MEMORY_ITEM', m, vec(0.5)), 'RECORDED', 'weakened: recorded');
    } finally { await q('ROLLBACK'); }
    assert.equal(await record(u, 'MEMORY_ITEM', m, vec(0.5)), 'DISCARDED_NOT_PERMITTED');
  });
  await report.section('N3 NEGATIVE CONTROL: the claim without its lease check claims a leased person twice', async () => {
    const u = await person();
    await memory(u);
    assert.equal((await claimed(u)).length, 1);
    await q('BEGIN');
    try {
      await rewrite(CLAIM, '     WHERE l.leased_until <= clock_timestamp()\n    RETURNING', '    RETURNING');
      await rewrite(CLAIM, '       AND (l.user_id IS NULL OR l.leased_until <= clock_timestamp())\n', '\n');
      assert.equal((await claimed(u)).length, 1, 'weakened: claimed a second time while leased');
    } finally { await q('ROLLBACK'); }
    assert.deepEqual(await claimed(u), []);
  });
  await report.section('N4 NEGATIVE CONTROL: the writer without its epoch comparison records a late result after a pause + resume', async () => {
    const u = await person();
    const m = await memory(u);
    const digest = await digestOf(u, 'MEMORY_ITEM', m);
    const epoch = await epochOf(u);
    assert.equal((await command('server_pause_cognitive_analysis_v1', u)).rows[0].outcome, 'PAUSED');
    assert.equal((await command('server_resume_cognitive_analysis_v1', u)).rows[0].outcome, 'RESUMED');
    await q('BEGIN');
    try {
      await rewrite(WRITER, "  IF v_fence = 'PROCEED' AND coalesce(v_epoch, 1) <> p_epoch THEN", '  IF false THEN');
      assert.equal(await record(u, 'MEMORY_ITEM', m, vec(0.5), { digest, epoch }), 'RECORDED', 'weakened: the late result lands');
    } finally { await q('ROLLBACK'); }
    assert.equal(await record(u, 'MEMORY_ITEM', m, vec(0.5), { digest, epoch }), 'DISCARDED_CONSENT_CHANGED');
  });
  await report.section('N5 NEGATIVE CONTROL: the consumer without its ACTIVE check serves a SHADOW person from the new path', async () => {
    const f = await corpus('ACTIVE');
    assert.equal(await setMode(f.u, 'SHADOW'), 'CHANGED');
    assert.deepEqual(await context(f.u, f.s, { terms: ['alpha'] }), []);
    await q('BEGIN');
    try {
      await rewrite(CONSUMER, "  IF coalesce(cognition_private.knowledge_mode_active_v1(caller, v_responsibility), 'LEGACY') <> 'ACTIVE' THEN RETURN; END IF;\n", '');
      assert.ok((await context(f.u, f.s, { terms: ['alpha'] })).length > 0, 'weakened: a SHADOW reply would be served by the new path');
    } finally { await q('ROLLBACK'); }
  });
  await report.section('N6 NEGATIVE CONTROL: the consumer without its owner check answers on another person\'s conversation', async () => {
    const f = await corpus();
    const g = await person('ACTIVE');
    const gs = await newSession(g);
    await assert.rejects(context(f.u, gs), (e) => e.code === '42501');
    await q('BEGIN');
    try {
      await rewrite(CONSUMER, '  IF NOT EXISTS (SELECT 1 FROM public.conversation_sessions s WHERE s.id = p_session_id AND s.user_id = caller) THEN', '  IF false THEN');
      assert.ok(Array.isArray(await context(f.u, gs)), 'weakened: another person\'s conversation is accepted');
    } finally { await q('ROLLBACK'); }
  });
  await report.section('N7 NEGATIVE CONTROL: the search without its read bar lets the consumer return a deleted Reading', async () => {
    const f = await corpus();
    assert.equal(await suppress(f.u, 'READING', [f.near1]), 'SUPPRESSED');
    await q('BEGIN');
    try {
      // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 Final Corrective Round (B-1, 2026-12-15; a declared re-anchor): once 0259 is applied the
      // search's bar is the set-based relation in its FROM clause; the same weakening reads the person's items without it.
      await rewrite(SEARCH, ...((await setBasedBar0259Applied(rows)) ? SEARCH_BAR_WEAKENING_0259
        : ['       AND NOT cognition_private.knowledge_item_barred_v1(p_user_id, i.item_kind, i.item_id, i.session_id)\n', '\n']));
      assert.ok((await context(f.u, f.s)).some((h) => h.id === f.near1), 'weakened: the deleted Reading is returned');
    } finally { await q('ROLLBACK'); }
    assert.ok(!(await context(f.u, f.s)).some((h) => h.id === f.near1));
  });
}

// ------------------------------------------------------------------------------------------------------- account erasure
async function erase(label = 'A1') {
  for (const u of committedUsers.splice(0)) {
    const [del] = await rows(`INSERT INTO personal_data_private.account_deletions (user_id, command_id, status, requested_at, final_at)
        VALUES ($1, gen_random_uuid(), 'SCHEDULED', clock_timestamp() - interval '8 days', clock_timestamp() - interval '1 day') RETURNING id`, [u]);
    const [{ outcome }] = await server('SELECT public.server_erase_account_v1($1) AS outcome', [del.id]);
    assert.equal(outcome, 'ERASED', `${label}: the account is erased`);
    assert.equal(Number((await one(`SELECT count(*) n FROM ${LEASES} WHERE user_id = $1`, [u])).n), 0, `${label}: leases erased`);
    assert.equal(await vectors('user_id = $1', [u]), 0, `${label}: vectors erased`);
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

runVerifier('0251', async (setStage) => {
  await a.connect(); await b.connect(); await c.connect();
  const vector = await a.query("SELECT extversion FROM pg_extension WHERE extname = 'vector'");
  if (vector.rowCount !== 1) throw new Error('verify-migration-0251 requires the pgvector extension (migration 0216): refusing to run without the real operator');
  for (const client of [a, b, c]) {
    pids.set(client, (await client.query('SELECT pg_backend_pid() p')).rows[0].p);
    await client.query("SET lock_timeout = '20s'");
    await client.query("SET statement_timeout = '120s'");
  }
  if (await setBasedBar0259Applied(rows)) RESP = 'RETRIEVAL';
  await installText();
  const report = createScenarioReport('0251', {
    query: q,
    restore: async () => {
      await q('ROLLBACK').catch(() => undefined); await q('RESET ROLE').catch(() => undefined);
      await b.query('ROLLBACK').catch(() => undefined); await b.query('RESET ROLE').catch(() => undefined);
      await c.query('ROLLBACK').catch(() => undefined); await c.query('RESET ROLE').catch(() => undefined);
    },
  });
  setStage('catalogue'); await catalogue(report);
  setStage('claims'); await claims(report);
  setStage('consumer'); await consumer(report);
  setStage('controls'); await controls(report);
  setStage('account');
  await report.section('A1 the account erasure removes the leases and the vectors with the account; nothing remains', async () => {
    assert.ok(Number((await one(`SELECT count(*) n FROM ${LEASES} WHERE user_id = ANY ($1)`, [committedUsers])).n) > 0, 'the run left leases to erase');
    await erase();
    await removeText();
    assert.equal(Number((await one(`SELECT count(*) n FROM ${LEASES}`)).n), 0);
    assert.equal(await vectors('true'), 0, 'the run leaves nothing behind');
  });
  report.print();
  report.assertAllPassed();
}, async () => {
  try { await q('ROLLBACK').catch(() => undefined); await c.query('ROLLBACK').catch(() => undefined); await erase('cleanup'); await removeText(); } finally {
    await a.end().catch(() => undefined); await b.end().catch(() => undefined); await c.end().catch(() => undefined);
  }
});
