// Real-PostgreSQL verifier for migration 0284 (INTEL-SEMANTIC-REVIEW-01, ARC 1 Stage 3, finding F-2): TOPIC VECTORS for
// knowledge stewardship - item kind TOPIC in 0243's one knowledge index, its fenced writer, its narrow read and its erasure.
// Synthetic data only: no provider is called, every text is placeholder text, every vector is a constant. Every scenario
// runs inside one transaction that is ROLLED BACK.
//
//   C1  catalogue: the kind check admits TOPIC with thread_id = item_id and nothing else of it; the write fence still
//       installed; the two server functions SECURITY DEFINER, service_role only (PUBLIC, anon, authenticated: none); the
//       cognition_private helpers executed by no application role; the read STABLE
//   T1  TOPIC TEXT FORMAT 1: the digest the read gives is sha256 of the name and gist exactly as 0281's world read releases
//       them (one line feed, an absent part left out); a topic with no text gives no digest
//   W1  THE WRITER: RECORDED, then CURRENT with its vector; once per digest (DUPLICATE); a digest that is not the topic's
//       current text's is STALE and writes nothing; a changed name makes the vector STALE (never returned) and the new one
//       REPLACES it; a twin text REUSES a stored vector with no vector given; none stored is NEEDS_VECTOR; another person's
//       topic, a topic not in force, a topic with no text NOT_FOUND; malformed requests refused
//   F1  THE FENCE: LEGACY / HELD - NOT_ACTIVE, nothing read; no consent (withdrawn) - DISCARDED, nothing read; a moved epoch -
//       DISCARDED_CONSENT_CHANGED; a barred topic (its own mark, or its founding conversation's) - DISCARDED, nothing written,
//       and a direct write of the index for it refused by the write fence
//   R1  THE READ: a stale vector is never returned; a suppressed topic's vector is never returned (no row at all); a merged /
//       retired topic none; another person's ids nothing; bounds (200) and configuration enforced
//   E1  ERASURE: the topic's governed deletion erases its vector; a topic KEPT by a conversation's deletion (0256) loses its
//       vector too (its text rested on the erased material); a consent erasure erases every TOPIC vector of the person; the
//       account's deletion cascades; nothing remains (the residue check counts none)
//   G1  DEFAULT-DENY: anon / authenticated cannot call either function nor read the index; service_role cannot read the index
//       directly, only through the read
import './before-one-path.mjs'; // 0304 (declared): a person as they stood before the one path began with the agreement
import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import process from 'node:process';
import pg from 'pg';
import { createScenarioReport } from './verifier-scenarios.mjs';

const a = new pg.Client({ connectionString: process.env.DATABASE_URL });
const q = (sql, v = []) => a.query(sql, v).catch((e) => { if (process.env.VERIFY_DEBUG) console.error('SQLERR', e.code, e.message, e.detail ?? '', String(sql).slice(0, 110)); throw e; });
const rows = async (sql, v = []) => (await q(sql, v)).rows;
const one = async (sql, v = []) => (await rows(sql, v))[0];
const TEXT_VERSION = 'COGNITIVE_ANALYSIS_V9284';
const MODEL = 'text-embedding-3-small';
const DIMS = 768;
const READ = 'public.server_read_stewardship_topic_vectors_v1(uuid,uuid[],text,integer)';
const WRITE = 'public.server_record_stewardship_topic_vector_v1(uuid,bigint,uuid,text,integer,text,real[])';
const sha = (text) => createHash('sha256').update(text, 'utf8').digest('hex');
/** A constant unit-ish vector (never zero), different per seed. */
const vec = (seed) => Array.from({ length: DIMS }, (_, i) => (i === seed % DIMS ? 1 : 0.001));

async function server(sql, v = []) {
  await q('SET ROLE service_role');
  try { return await rows(sql, v); } finally { await q('RESET ROLE').catch(() => undefined); }
}
async function rolledBack(work) {
  await q('BEGIN');
  try { return await work(); } finally { await q('ROLLBACK').catch(() => undefined); await q('RESET ROLE').catch(() => undefined); }
}
async function errorOf(work) {
  await q('SAVEPOINT probe');
  try { await work(); await q('RELEASE SAVEPOINT probe'); return null; } catch (e) { await q('ROLLBACK TO SAVEPOINT probe'); await q('RESET ROLE').catch(() => undefined); return e; }
}
async function replica(work) {
  await q("SET LOCAL session_replication_role = 'replica'");
  try { await work(); } finally { await q("SET LOCAL session_replication_role = 'origin'"); }
}

// ----------------------------------------------------------------------------------------------------------- fixtures
const setMode = (u, responsibility, mode) => q('SELECT * FROM cognition_private.operator_set_activation_mode_v1($1, $2, $3, $4)', [u, responsibility, mode, 'VERIFY_0284']);
async function person(modes = { STEWARDSHIP: 'ACTIVE' }) {
  const u = randomUUID();
  await q('INSERT INTO auth.users(id) VALUES ($1)', [u]);
  if ((await one('SELECT count(*)::int n FROM cognition_private.consent_texts WHERE version = $1', [TEXT_VERSION])).n === 0) {
    await q("SELECT * FROM cognition_private.install_consent_text_v1($1, 'نص موافقة اصطناعي للاختبار', 'synthetic test consent text')", [TEXT_VERSION]);
  }
  assert.equal((await rows('SELECT * FROM public.server_grant_cognitive_consent_v1($1, $2, $3)', [u, randomUUID(), TEXT_VERSION]))[0].outcome, 'GRANTED');
  for (const [r, m] of Object.entries(modes)) await setMode(u, r, m);
  return u;
}
async function newSession(u) {
  const id = randomUUID();
  await q("INSERT INTO public.conversation_sessions (id, user_id, status, channel) VALUES ($1, $2, 'ACTIVE', 'TEXT')", [id, u]);
  return id;
}
async function units(u, s, n) {
  let sp = Number((await one('SELECT coalesce((SELECT current_sp FROM public.session_semantic_clocks WHERE session_id = $1), 0) AS sp', [s])).sp);
  const out = [];
  for (let i = 0; i < n; i += 1) {
    const [turn, batch, unit] = [randomUUID(), randomUUID(), randomUUID()];
    sp += 1;
    await q(`INSERT INTO public.conversation_turns (id, session_id, user_id, role, status, content, created_at)
             VALUES ($1, $2, $3, 'USER', 'COMPLETED', 'x', clock_timestamp() + make_interval(secs => $4))`, [turn, s, u, sp]);
    await q(`INSERT INTO public.conversation_unit_commit_batches (id, user_id, session_id, source_turn_id, canonical_fingerprint, source_content_sha256,
               unit_count, evaluator_version, policy_version, segmentation_provider, segmentation_model, segmentation_prompt_version)
             VALUES ($1, $2, $3, $4, sha256($5::bytea), sha256($5::bytea), 1, 'v1', 'v1', 'PROBE', 'probe', 'v1')`, [batch, u, s, turn, Buffer.from(`${s}:${turn}`)]);
    await q(`INSERT INTO public.conversation_units (id, user_id, session_id, source_turn_id, commit_batch_id, source_role, speaker_state, source_modality,
               ordinal_within_turn, source_span_start, source_span_end, committed_text, source_content_sha256, session_position)
             VALUES ($1, $2, $3, $4, $5, 'USER', 'RESOLVED', 'TEXT', 0, 0, 1, 'x', sha256(convert_to('x', 'UTF8')), $6)`, [unit, u, s, turn, batch, sp]);
    out.push({ id: unit, sp, turn, s, batch });
  }
  await q(`INSERT INTO public.session_semantic_clocks (session_id, user_id, current_sp) VALUES ($1, $2, $3)
           ON CONFLICT (session_id) DO UPDATE SET current_sp = excluded.current_sp`, [s, u, sp]);
  return out;
}
const unitResult = (u, unit, outcome, focus = null, thread = null) => replica(() => q(`INSERT INTO public.conversation_thread_semantic_unit_results
    (cu_id, commit_batch_id, user_id, session_id, session_position, outcome, emerging_focus_id, thread_id, candidate_thread_ids, thread_layer_event_sequence)
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8, '{}'::uuid[], 2)`, [unit.id, unit.batch, u, unit.s, unit.sp, outcome, focus, thread]));
/** A topic established at `unit` with ANDEEL's first name `name` (null: none) - written around the triggers, no Home. */
async function topic(u, unit, name) {
  const [id, focus, handle] = [randomUUID(), randomUUID(), randomUUID()];
  await replica(async () => {
    await q(`INSERT INTO public.conversation_emerging_focuses (id, user_id, session_id, grounding_handle_id, started_cu_id, started_sp, started_event_sequence)
             VALUES ($1, $2, $3, $4, $5, $6, 1)`, [focus, u, unit.s, handle, unit.id, unit.sp]);
    await q(`INSERT INTO public.conversation_threads (id, user_id, grounding_emerging_focus_id, established_session_id, established_cu_id, established_sp,
               established_event_sequence, establishment_path) VALUES ($1, $2, $3, $4, $5, $6, 2, 'TE-01')`, [id, u, focus, unit.s, unit.id, unit.sp]);
    await q(`INSERT INTO public.conversation_thread_focus_bindings (emerging_focus_id, binding_id, thread_id, user_id, session_id, bound_cu_id, bound_sp,
               same_sp_event_sequence, binding_kind) VALUES ($1, gen_random_uuid(), $2, $3, $4, $5, $6, 2, 'ESTABLISHMENT')`, [focus, id, u, unit.s, unit.id, unit.sp]);
    await q(`INSERT INTO public.conversation_thread_identity_evidence (thread_id, evidence_ordinal, user_id, session_id, cu_id, reference_index, exact_surface,
               source_kind, created_at) VALUES ($1, 0, $2, $3, $4, 0, 'x', 'ESTABLISHMENT', now())`, [id, u, unit.s, unit.id]);
    if (name !== null) await q("INSERT INTO public.conversation_thread_semantic_names (thread_id, user_id, name_text, prompt_version) VALUES ($1, $2, $3, 'probe-v1')", [id, u, name]);
  });
  await unitResult(u, unit, 'ESTABLISH_NEW', focus, id);
  return { id, focus, handle };
}
/** A person in `modes` with one conversation and three topics: t1 'اسم أ', t2 'اسم ب', t3 with no name. */
async function world(modes = { STEWARDSHIP: 'ACTIVE' }) {
  const u = await person(modes);
  const s = await newSession(u);
  const x = await units(u, s, 4);
  const t1 = await topic(u, x[0], 'اسم أ');
  const t2 = await topic(u, x[1], 'اسم ب');
  const t3 = await topic(u, x[2], null);
  return { u, s, x, t1: t1.id, t2: t2.id, t3: t3.id, T1: t1 };
}
const epochOf = async (u) => Number((await one('SELECT coalesce((SELECT epoch FROM cognition_private.consent_heads WHERE user_id = $1), 1) e', [u])).e);
const read = (u, ids, model = MODEL, dims = DIMS) => server(`SELECT thread_id, content_sha256, vector_state, embedding, vector_known FROM ${READ.replace(/\(.*/u, '')}($1, $2, $3, $4) ORDER BY thread_id`, [u, ids, model, dims]);
async function write(u, thread, digest, vector, { epoch = null, model = MODEL, dims = DIMS } = {}) {
  const e = epoch ?? await epochOf(u);
  return (await server(`SELECT outcome FROM ${WRITE.replace(/\(.*/u, '')}($1, $2, $3, $4, $5, $6, $7)`, [u, e, thread, model, dims, digest, vector]))[0].outcome;
}
const topicRows = async (u) => Number((await one("SELECT count(*)::int n FROM cognition_private.knowledge_embeddings WHERE user_id = $1 AND item_kind = 'TOPIC'", [u])).n);
const rename = (thread, name) => replica(() => q('UPDATE public.conversation_thread_semantic_names SET name_text = $2 WHERE thread_id = $1', [thread, name]));
const mark = (u, kind, id) => replica(() => q(`INSERT INTO cognition_private.suppression_marks (user_id, subject_kind, subject_id, reason, command_id)
    VALUES ($1, $2, $3, 'OWNER_DELETION', gen_random_uuid())`, [u, kind, id]));
const del = async (u, kind, id) => (await rows('SELECT outcome FROM public.server_delete_my_cognitive_subject_v1($1, $2, $3, $4)', [u, randomUUID(), kind, id]))[0].outcome;
const runOf = (u, kind, id) => one('SELECT id, state FROM cognition_private.erasure_runs WHERE user_id = $1 AND subject_kind = $2 AND subject_id = $3', [u, kind, id]);
async function eraseToEnd(run) {
  for (let pass = 0; pass < 30; pass += 1) {
    const [r] = await rows('SELECT * FROM public.server_erase_cognitive_run_v1($1, 64)', [run]);
    if (r.run_state === 'ERASED' || r.outcome === 'ALREADY_FINISHED' || !['IN_PROGRESS', 'RETRY'].includes(r.outcome)) return r;
  }
  throw new Error('the erasure run did not finish');
}
const kinds = async (run, id) => (await rows('SELECT kind FROM cognition_private.erasure_run_subjects WHERE run_id = $1 AND id = $2 ORDER BY kind', [run, id])).map((r) => r.kind);

async function main() {
  await a.connect();
  await q("SET lock_timeout = '20s'"); await q("SET statement_timeout = '120s'");
  const report = createScenarioReport('0284', { restore: () => q('RESET ROLE').catch(() => undefined) });
  const inner = report.section.bind(report);
  report.section = (name, body) => inner(name, async () => {
    try { return await body(); } catch (e) { if (process.env.VERIFY_DEBUG) console.error(name, e); throw e; }
  });

  await report.section('C1 catalogue: the TOPIC kind, the fence, service_role-only functions, internals of no application role', async () => {
    const check = (await one("SELECT pg_get_constraintdef(oid) d FROM pg_constraint WHERE conname = 'cognition_knowledge_embeddings_kind_check'")).d;
    assert.match(check, /'TOPIC'::text THEN \(\(thread_id = item_id\) AND \(hypothesis_id IS NULL\) AND \(memory_id IS NULL\) AND \(episode_id IS NULL\) AND \(session_id IS NULL\)\)/u);
    for (const kind of ['READING', 'MEMORY_ITEM', 'TOPIC_NAME_GIST', 'EPISODE_DIGEST']) assert.ok(check.includes(`'${kind}'::text`), `${kind} still admitted`);
    assert.equal((await one(`SELECT count(*)::int n FROM pg_trigger t WHERE NOT t.tgisinternal AND t.tgrelid = 'cognition_private.knowledge_embeddings'::regclass
        AND t.tgfoid = 'cognition_private.knowledge_write_fence_v1()'::regprocedure`)).n, 1, 'the write fence');
    for (const fn of [READ, WRITE]) {
      const p = await one('SELECT p.prosecdef d, pg_get_userbyid(p.proowner) o, p.provolatile v FROM pg_proc p WHERE p.oid = $1::regprocedure', [fn]);
      assert.deepEqual([p.d, p.o], [true, 'postgres'], fn);
      assert.equal((await one("SELECT has_function_privilege('service_role', $1, 'EXECUTE') x", [fn])).x, true, `service_role ${fn}`);
      for (const role of ['anon', 'authenticated']) assert.equal((await one('SELECT has_function_privilege($1, $2, \'EXECUTE\') x', [role, fn])).x, false, `${role} ${fn}`);
      assert.equal((await one(`SELECT EXISTS (SELECT 1 FROM pg_proc p, aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) x
          WHERE p.oid = $1::regprocedure AND x.grantee = 0) e`, [fn])).e, false, `PUBLIC ${fn}`);
    }
    assert.equal((await one('SELECT provolatile v FROM pg_proc WHERE oid = $1::regprocedure', [READ])).v, 's', 'the read is STABLE');
    for (const fn of ['cognition_private.stewardship_topic_texts_v1(uuid,uuid[])', 'cognition_private.erasure_embedding_targeted_v1(cognition_private.erasure_runs,text,uuid,uuid)']) {
      for (const role of ['anon', 'authenticated', 'service_role']) assert.equal((await one('SELECT has_function_privilege($1, $2, \'EXECUTE\') x', [role, fn])).x, false, `${role} ${fn}`);
    }
    await rolledBack(async () => {
      const w = await world();
      // The shape: TOPIC with thread_id = item_id only.
      const bad = await errorOf(() => q(`INSERT INTO cognition_private.knowledge_embeddings (user_id, item_kind, item_id, thread_id, session_id, embedding_model, dimensions, text_format, content_sha256, embedding)
          VALUES ($1, 'TOPIC', $2, $2, $3, $4, $5, 1, $6, $7::real[]::extensions.vector)`, [w.u, w.t1, w.s, MODEL, DIMS, 'a'.repeat(64), vec(1)]));
      assert.equal(bad?.code, '23514', 'TOPIC with a session refused');
      const other = await errorOf(() => q(`INSERT INTO cognition_private.knowledge_embeddings (user_id, item_kind, item_id, thread_id, embedding_model, dimensions, text_format, content_sha256, embedding)
          VALUES ($1, 'TOPIC', $2, $3, $4, $5, 1, $6, $7::real[]::extensions.vector)`, [w.u, randomUUID(), w.t1, MODEL, DIMS, 'a'.repeat(64), vec(1)]));
      assert.equal(other?.code, '23514', 'TOPIC whose item is not its thread refused');
      const ok = await errorOf(() => q(`INSERT INTO cognition_private.knowledge_embeddings (user_id, item_kind, item_id, thread_id, embedding_model, dimensions, text_format, content_sha256, embedding)
          VALUES ($1, 'TOPIC', $2, $2, $3, $4, 1, $5, $6::real[]::extensions.vector)`, [w.u, w.t1, MODEL, DIMS, 'a'.repeat(64), vec(1)]));
      assert.equal(ok, null, 'TOPIC with thread_id = item_id accepted');
    });
  });

  await report.section('T1 TOPIC text format 1: the digest is of the name and gist exactly as the world read releases them', async () => {
    await rolledBack(async () => {
      const w = await world();
      const got = await read(w.u, [w.t1, w.t2, w.t3]);
      const by = Object.fromEntries(got.map((r) => [r.thread_id, r]));
      assert.equal(by[w.t1].content_sha256, sha('اسم أ'));
      assert.equal(by[w.t2].content_sha256, sha('اسم ب'));
      assert.equal(by[w.t3].content_sha256, null, 'no name and no gist: nothing to embed');
      assert.deepEqual(got.map((r) => r.vector_state), ['MISSING', 'MISSING', 'MISSING']);
      // Parity with 0281's world read (the API hashes the world's name and gist): the same text, so the same digest.
      const episode = w.x[0].turn;
      await replica(() => q(`INSERT INTO cognition_private.conversation_episodes (id, user_id, session_id, episode_kind, call_id, ordinal, first_turn_id, last_turn_id,
          turn_count, user_turn_count, written_count, voice_note_count, started_at, last_activity_at, boundary_at, boundary_kind, silence_ms, rule_version, derived_at)
          VALUES ($1, $2, $3, 'MESSAGE_RUN', NULL, 1, $1, $4, 4, 4, 4, 0, now() - interval '2 hours', now() - interval '90 minutes', now() - interval '80 minutes', 'SILENCE',
                  300000, 'EPISODE_V1', now())`, [episode, w.u, w.s, w.x[3].turn]));
      const worldRead = (await server('SELECT public.server_read_stewardship_world_v1($1, $2, $3) AS w', [w.u, w.s, episode]))[0].w;
      assert.ok(worldRead && Array.isArray(worldRead.topics) && worldRead.topics.length === 3, 'the world read releases the three topics');
      for (const t of worldRead.topics) {
        const text = [t.name, t.gist].filter((p) => typeof p === 'string' && p.length > 0).join('\n');
        assert.equal(by[t.threadId].content_sha256, text.length === 0 ? null : sha(text), `parity ${t.threadId}`);
      }
    });
  });

  await report.section('W1 the writer: recorded, once per digest, stale refused, replaced on a new text, reused by digest, not found', async () => {
    await rolledBack(async () => {
      const w = await world();
      const other = await world();
      assert.equal(await write(w.u, w.t1, sha('اسم أ'), vec(1)), 'RECORDED');
      let [r1] = (await read(w.u, [w.t1]));
      assert.deepEqual([r1.vector_state, r1.vector_known, r1.embedding.length, r1.embedding[1]], ['CURRENT', true, DIMS, 1]);
      assert.equal(await write(w.u, w.t1, sha('اسم أ'), vec(2)), 'DUPLICATE', 'once per digest');
      assert.equal(await write(w.u, w.t1, sha('اسم آخر'), vec(3)), 'STALE', 'a digest that is not the current text\'s');
      assert.equal(await topicRows(w.u), 1);
      // A changed name: the vector is STALE, never returned; the new one replaces it (one row per topic and model).
      await rename(w.t1, 'اسم جديد');
      [r1] = await read(w.u, [w.t1]);
      assert.deepEqual([r1.content_sha256, r1.vector_state, r1.embedding], [sha('اسم جديد'), 'STALE', null]);
      assert.equal(await write(w.u, w.t1, sha('اسم جديد'), vec(4)), 'REPLACED');
      [r1] = await read(w.u, [w.t1]);
      assert.deepEqual([r1.vector_state, r1.embedding[4]], ['CURRENT', 1]);
      assert.equal(await topicRows(w.u), 1);
      // A twin text reuses the stored vector with no vector given (no provider call); none stored: NEEDS_VECTOR.
      await rename(w.t2, 'اسم جديد');
      const [r2] = await read(w.u, [w.t2]);
      assert.deepEqual([r2.vector_state, r2.vector_known], ['MISSING', true]);
      assert.equal(await write(w.u, w.t2, sha('اسم جديد'), null), 'REUSED');
      assert.equal((await read(w.u, [w.t2]))[0].embedding[4], 1);
      await rename(w.t2, 'اسم ثالث');
      assert.equal(await write(w.u, w.t2, sha('اسم ثالث'), null), 'NEEDS_VECTOR');
      // NOT_FOUND: another person's topic (default-deny), a topic with no text.
      assert.equal(await write(other.u, w.t1, sha('اسم جديد'), vec(5)), 'NOT_FOUND', 'another person\'s topic');
      assert.equal(await write(w.u, w.t3, sha(''), vec(5)), 'NOT_FOUND', 'no text');
      assert.equal(await topicRows(other.u), 0);
      // Malformed: a bad digest, another configuration, a vector of another length, NULL ids.
      for (const [label, call] of [
        ['digest', () => write(w.u, w.t1, 'XYZ', vec(1))],
        ['model', () => write(w.u, w.t1, sha('اسم جديد'), vec(1), { model: 'text-embedding-3-large' })],
        ['dimensions', () => write(w.u, w.t1, sha('اسم جديد'), vec(1).slice(0, 512), { dims: 512 })],
        ['length', () => write(w.u, w.t1, sha('اسم جديد'), [1, 0])],
      ]) assert.equal((await errorOf(call))?.code, '22023', label);
    });
    await rolledBack(async () => {
      // A topic not in force (retired by an operator revision) is NOT_FOUND and has no row in the read.
      const w = await world();
      const head = (await one('SELECT cognition_private.revision_head_v1($1) h', [w.t2])).h;
      const [answer] = await server('SELECT * FROM public.server_record_understanding_revision_v1($1, $2)', [w.u, JSON.stringify({
        revisionId: randomUUID(), kind: 'RETIREMENT', author: 'OPERATOR', reasonCode: 'VERIFY_0284', threadId: w.t2, basisRevisionId: head })]);
      assert.equal(answer.outcome, 'APPLIED');
      assert.equal(await write(w.u, w.t2, sha('اسم ب'), vec(1)), 'NOT_FOUND');
      assert.deepEqual((await read(w.u, [w.t1, w.t2])).map((r) => r.thread_id), [w.t1]);
    });
  });

  await report.section('F1 the fence: mode, consent, epoch, the bar - refused, nothing written, nothing read', async () => {
    await rolledBack(async () => {
      for (const [modes, want] of [[{}, 'NOT_ACTIVE'], [{ STEWARDSHIP: 'HELD' }, 'NOT_ACTIVE']]) {
        const w = await world(modes);
        assert.equal(await write(w.u, w.t1, sha('اسم أ'), vec(1)), want, JSON.stringify(modes));
        assert.deepEqual(await read(w.u, [w.t1]), [], `${JSON.stringify(modes)}: nothing read`);
        assert.equal(await topicRows(w.u), 0);
      }
      const shadow = await world({ STEWARDSHIP: 'SHADOW' });
      assert.equal(await write(shadow.u, shadow.t1, sha('اسم أ'), vec(1)), 'RECORDED', 'SHADOW reads and writes');
      assert.equal((await read(shadow.u, [shadow.t1]))[0].vector_state, 'CURRENT');
    });
    await rolledBack(async () => {
      // A moved epoch: the work began under another consent.
      const w = await world();
      const e = await epochOf(w.u);
      assert.equal(await write(w.u, w.t1, sha('اسم أ'), vec(1), { epoch: e + 1 }), 'DISCARDED_CONSENT_CHANGED');
      assert.equal(await topicRows(w.u), 0);
      // Consent withdrawn: nothing read, nothing written.
      assert.equal(await write(w.u, w.t1, sha('اسم أ'), vec(1)), 'RECORDED');
      assert.equal((await server('SELECT * FROM public.server_withdraw_cognitive_consent_v1($1, $2)', [w.u, randomUUID()]))[0].outcome, 'WITHDRAWN');
      assert.deepEqual(await read(w.u, [w.t1, w.t2]), [], 'withdrawn: nothing read');
      assert.match(await write(w.u, w.t2, sha('اسم ب'), vec(2)), /^DISCARDED_/u, 'withdrawn: refused');
      assert.equal(await topicRows(w.u), 1);
    });
    await rolledBack(async () => {
      // A barred topic (its own mark) and a topic founded in a barred conversation: refused, and the index refuses it directly.
      const w = await world();
      await mark(w.u, 'THREAD', w.t1);
      assert.match(await write(w.u, w.t1, sha('اسم أ'), vec(1)), /^DISCARDED_/u, 'a barred topic');
      const direct = await errorOf(() => q(`INSERT INTO cognition_private.knowledge_embeddings (user_id, item_kind, item_id, thread_id, embedding_model, dimensions, text_format, content_sha256, embedding)
          VALUES ($1, 'TOPIC', $2, $2, $3, $4, 1, $5, $6::real[]::extensions.vector)`, [w.u, w.t1, MODEL, DIMS, sha('اسم أ'), vec(1)]));
      assert.ok(direct !== null, 'the write fence refuses a vector of a barred topic');
      await mark(w.u, 'SESSION', w.s);
      assert.match(await write(w.u, w.t2, sha('اسم ب'), vec(2)), /^DISCARDED_|^NOT_FOUND$/u, 'founded in a barred conversation');
      assert.equal(await topicRows(w.u), 0);
    });
  });

  await report.section('R1 the read: a stale vector never returned, a suppressed topic\'s vector never returned, default-deny, bounds', async () => {
    await rolledBack(async () => {
      const w = await world();
      const other = await world();
      assert.equal(await write(w.u, w.t1, sha('اسم أ'), vec(1)), 'RECORDED');
      assert.equal(await write(w.u, w.t2, sha('اسم ب'), vec(2)), 'RECORDED');
      await rename(w.t2, 'اسم مختلف');
      const got = await read(w.u, [w.t1, w.t2]);
      assert.equal(got.length, 2);
      assert.equal(got.find((r) => r.thread_id === w.t2).embedding, null, 'stale: no vector');
      assert.equal(got.find((r) => r.thread_id === w.t2).vector_state, 'STALE');
      assert.ok(got.find((r) => r.thread_id === w.t1).embedding !== null);
      // Suppressed after its vector was made: no row at all (the vector row stays until erasure, never released).
      await mark(w.u, 'THREAD', w.t1);
      assert.deepEqual((await read(w.u, [w.t1, w.t2])).map((r) => r.thread_id), [w.t2]);
      // Another person's ids: nothing. Bounds and configuration.
      assert.deepEqual(await read(other.u, [w.t1, w.t2]), []);
      assert.deepEqual(await read(w.u, []), []);
      const many = Array.from({ length: 201 }, () => randomUUID());
      assert.equal((await errorOf(() => read(w.u, many)))?.code, '22023', 'at most 200');
      assert.equal((await errorOf(() => read(w.u, [w.t2, null])))?.code, '22023', 'no NULL id');
      assert.equal((await errorOf(() => read(w.u, [w.t2], 'text-embedding-3-large')))?.code, '22023', 'the approved configuration only');
    });
  });

  await report.section('E1 erasure: a deleted topic, a kept topic, a consent erasure, the account - nothing remains', async () => {
    await rolledBack(async () => {
      // The topic's governed deletion.
      const w = await world();
      assert.equal(await write(w.u, w.t1, sha('اسم أ'), vec(1)), 'RECORDED');
      assert.equal(await write(w.u, w.t2, sha('اسم ب'), vec(2)), 'RECORDED');
      assert.equal(await del(w.u, 'THREAD', w.t1), 'DELETED');
      const run = await runOf(w.u, 'THREAD', w.t1);
      await eraseToEnd(run.id);
      assert.equal((await runOf(w.u, 'THREAD', w.t1)).state, 'ERASED');
      assert.equal(Number((await one("SELECT count(*)::int n FROM cognition_private.knowledge_embeddings WHERE item_kind = 'TOPIC' AND item_id = $1", [w.t1])).n), 0, 'the deleted topic\'s vector');
      assert.equal(await topicRows(w.u), 1, 'the other topic\'s vector stays');
    });
    await rolledBack(async () => {
      // A topic KEPT by its founding conversation's deletion (0256: discussed in another conversation): its vector goes.
      // The full run's later steps detach the kept topic (a Home-world update this verifier's Home-free fixture cannot
      // carry); the run's own step 0 - the one statement that erases knowledge vectors - is called with the expanded run.
      const w = await world();
      const s2 = await newSession(w.u);
      const [b, c] = await units(w.u, s2, 2);
      await unitResult(w.u, b, 'ATTEND_EXISTING', w.T1.focus, w.t1);
      const outside = (await topic(w.u, c, 'اسم د')).id;
      assert.equal(await write(w.u, w.t1, sha('اسم أ'), vec(1)), 'RECORDED');
      assert.equal(await write(w.u, outside, sha('اسم د'), vec(2)), 'RECORDED');
      assert.equal(await del(w.u, 'SESSION', w.s), 'DELETED');
      const run = await runOf(w.u, 'SESSION', w.s);
      assert.deepEqual(await kinds(run.id, w.t1), ['THREAD_KEPT'], 'kept on independent evidence');
      assert.deepEqual(await read(w.u, [w.t1]), [], 'barred until detached: never returned');
      const targeted = async (item) => (await one(`SELECT cognition_private.erasure_embedding_targeted_v1(r, 'TOPIC', $2, NULL) t
          FROM cognition_private.erasure_runs r WHERE r.id = $1`, [run.id, item])).t;
      assert.deepEqual([await targeted(w.t1), await targeted(outside)], [true, false]);
      await one('SELECT cognition_private.erase_knowledge_embeddings_v1(r) n FROM cognition_private.erasure_runs r WHERE r.id = $1', [run.id]);
      assert.equal(Number((await one("SELECT count(*)::int n FROM cognition_private.knowledge_embeddings WHERE item_kind = 'TOPIC' AND item_id = $1", [w.t1])).n), 0,
        'the kept topic\'s vector (made of a text resting on the erased conversation) is gone');
      assert.equal(Number((await one("SELECT count(*)::int n FROM cognition_private.knowledge_embeddings WHERE item_kind = 'TOPIC' AND item_id = $1", [outside])).n), 1,
        'a topic outside the closure keeps its vector');
      assert.equal(Number((await one('SELECT count(*)::int n FROM public.conversation_threads WHERE id = $1', [w.t1])).n), 1, 'the topic itself is kept');
    });
    await rolledBack(async () => {
      // A consent erasure: every TOPIC vector of the person.
      const w = await world();
      assert.equal(await write(w.u, w.t1, sha('اسم أ'), vec(1)), 'RECORDED');
      assert.equal(await write(w.u, w.t2, sha('اسم ب'), vec(2)), 'RECORDED');
      assert.equal((await server('SELECT * FROM public.server_withdraw_cognitive_consent_v1($1, $2)', [w.u, randomUUID()]))[0].outcome, 'WITHDRAWN');
      await replica(() => q("UPDATE cognition_private.consent_heads SET withdrawn_at = withdrawn_at - interval '31 days', erase_due_at = withdrawn_at - interval '1 day' WHERE user_id = $1", [w.u]));
      await server('SELECT * FROM public.server_claim_cognitive_erasures_v1(500)');
      const run = (await one("SELECT id FROM cognition_private.erasure_runs WHERE user_id = $1 AND origin = 'CONSENT_ERASURE'", [w.u]))?.id;
      assert.ok(run, 'the due withdrawal is scheduled');
      await eraseToEnd(run);
      assert.equal(await topicRows(w.u), 0, 'every TOPIC vector of the person');
      const residue = await one(`SELECT cognition_private.erasure_remaining_v1(r) n FROM cognition_private.erasure_runs r WHERE r.id = $1`, [run]);
      assert.ok(Number(residue.n) === 0 || residue.n === null, 'the residue check counts none');
    });
    await rolledBack(async () => {
      // The topic's and the account's foreign keys cascade.
      const w = await world();
      assert.equal(await write(w.u, w.t1, sha('اسم أ'), vec(1)), 'RECORDED');
      assert.equal(await write(w.u, w.t2, sha('اسم ب'), vec(2)), 'RECORDED');
      // The topic: its row cascades with the thread (the governed deletion above proves the real path end to end).
      assert.deepEqual(await one("SELECT confrelid = 'public.conversation_threads'::regclass t, confdeltype d FROM pg_constraint WHERE conname = 'cognition_knowledge_embeddings_thread_fk'"),
        { t: true, d: 'c' }, 'the topic foreign key cascades');
      assert.equal(Number((await one("SELECT count(*)::int n FROM cognition_private.knowledge_embeddings WHERE item_kind = 'TOPIC' AND thread_id IS NULL")).n), 0,
        'every TOPIC row carries its thread (the cascade reaches it)');
      // The account: the person's rows cascade with public.users (the account erasure removes the person's other rows first;
      // what is proved here is the foreign key and the registration) - ACCOUNT_CASCADE, unchanged by 0284.
      assert.deepEqual(await one("SELECT confrelid = 'public.users'::regclass t, confdeltype d FROM pg_constraint WHERE conname = 'cognition_knowledge_embeddings_user_fk'"),
        { t: true, d: 'c' }, 'the account foreign key cascades');
      assert.equal((await one("SELECT coverage FROM account_erasure_private.coverage_registry WHERE relation = 'cognition_private.knowledge_embeddings'")).coverage, 'ACCOUNT_CASCADE');
    });
  });

  await report.section('G1 default-deny: no client role calls the functions or reads the index; service_role only through the read', async () => {
    await rolledBack(async () => {
      const w = await world();
      assert.equal(await write(w.u, w.t1, sha('اسم أ'), vec(1)), 'RECORDED');
      for (const role of ['anon', 'authenticated']) {
        for (const call of [
          () => q(`SELECT * FROM ${READ.replace(/\(.*/u, '')}($1, $2, $3, $4)`, [w.u, [w.t1], MODEL, DIMS]),
          () => q(`SELECT * FROM ${WRITE.replace(/\(.*/u, '')}($1, 1, $2, $3, $4, $5, NULL)`, [w.u, w.t1, MODEL, DIMS, sha('اسم أ')]),
          () => q('SELECT count(*) FROM cognition_private.knowledge_embeddings'),
        ]) {
          await q(`SET ROLE ${role}`);
          const e = await errorOf(call);
          assert.equal(e?.code, '42501', `${role} refused`);
        }
      }
      await q('SET ROLE service_role');
      assert.equal((await errorOf(() => q('SELECT count(*) FROM cognition_private.knowledge_embeddings')))?.code, '42501', 'service_role reads only through the read');
      await q('RESET ROLE');
    });
  });

  const summary = report.print();
  await a.end();
  if (summary.failed > 0) {
    console.error(`verify-migration-0284 FAILED: ${summary.failed} of ${summary.total}`);
    process.exitCode = 1;
  } else {
    console.log(`verify-migration-0284: every check passed (${summary.total})`);
  }
}

main().catch(async (error) => {
  console.error('verify-migration-0284 FAILED');
  console.error(error);
  await a.end().catch(() => undefined);
  process.exitCode = 1;
});
