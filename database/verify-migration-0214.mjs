// CROSS-TOPIC-KNOWLEDGE-LINKS-01 (RECOVERY-01 Task 6; the Product Owner's "OpenAI Intelligence Adoption, Hybrid Retrieval,
// Adaptive Knowledge Context & CP-2 Completion" directive, 2026-12-04) - verification of migration 0214 on a real
// PostgreSQL (the whole chain applied). Synthetic data only: every vector below is constructed by hand or by random(), no
// provider is called, and no text of any real conversation exists in this file.
//
//   K0  catalogue: the four new relations (owner, RLS, no role privilege, erasure registry); every new or redefined
//       function's owner, definer posture, empty search_path and role surface; v1 of the read retired from every role;
//       v2 = v1 plus the five door ranks; the pure helpers' laws (keys, terms, text, hash, configuration, vector, cosine)
//   L1  the cost ledger: the embedding operation is known and bills INPUT_TOKEN only; the family is admitted; a call settles
//       through settle v2 (PROVIDER_REPORTED) UNPRICED without a Price Card and RATED with one; an OUTPUT_TOKEN card, an
//       output usage, a gateway-measured usage and the provider-partitioned settle v1 are refused; every other pair keeps
//       its partition
//   R1  Reading Retrieval Keys (the Option R pattern of 0213 S9): proposed while the candidate claim is open (replaceable),
//       refused at the write boundary when malformed or out of law, persisted with the Readings in the SAME transaction
//       (keys in their order, terms sorted, an entry with neither writes nothing), an identical replay writes nothing, a
//       different payload under the same identity and a proposal that does not name the durable set fail closed; keys
//       and Reading relationships of one generation persist together; a generation that proposed nothing is unaffected
//   E1  the embedding index: the work read (current Readings without a vector of THIS configuration, their exact text and
//       hash); the writer (identity, stale text, another person's Reading, shape and vector law, identical replay, a
//       different vector refused); configurations never mix (512 / 768 / 1536); a status change keeps the vector; a
//       retired configuration is removed in bounded deletes; the statement under the hash cannot change (0130)
//   C2  the hybrid read v2: exactly v1's rows, columns and order without a query embedding or Reading terms; the
//       Reading-terms door (by matches, bounded); the meaning door (by cosine, bounded, one configuration, current Readings
//       only, the similarity never returned); per-door ranks; isolation; refusals; timing at abundance (0214 EVIDENCE)
//   C1  committed: the four relations' rows of a person are removed by the account erasure
//
// RE-ANCHORED by CROSS-TOPIC-KNOWLEDGE-LINKS-01 (migrations 0216 / 0218, 2026-12-05, §2 / §3), openly: 0216 narrows the
// index to ONE configuration (text-embedding-3-small at 768 dimensions; pgvector storage, every other configuration
// refused by the configuration law the work read, the writer, the retirement and the reads share). Where 0216 is applied
// (detected as 0216's own verifier does: the configuration law refuses 512), the configuration this verifier exercises
// is 768 and every "configurations never mix" assertion becomes the stronger one 0216 makes true: another configuration
// is REFUSED (22023) rather than merely disjoint. Where 0216 is not applied, every assertion below is exactly 0214's
// original (configuration 512, 768 and 1536 admitted and kept apart). Each re-anchored line names what it replaces.
import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import process from 'node:process';
import { createPersonalReplayRuntime, runVerifier } from './replay-personal-verifier-support.mjs';
import { createScenarioReport } from './verifier-scenarios.mjs';
import { attributeFixtureSelf } from './verifier-memory-subject-fixture.mjs';
import { ADAPTIVE_READ_PROBE } from './reading-context-adaptive-0215.mjs';

/** Performance evidence (printed as `0214 EVIDENCE {...}`, like 0213's). */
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

const KEYS_VALID = 'public.reading_retrieval_keys_valid_v1(text[])';
const TERM_VALID = 'public.reading_retrieval_term_valid_v1(text)';
const PROPOSE_KEYS = 'public.propose_post_response_reading_retrieval_keys_v1(uuid,jsonb)';
const PERSIST_KEYS = 'public.persist_authorized_reading_retrieval_keys_v1(uuid)';
const PROPOSE_REL = 'public.propose_post_response_reading_relationships_v1(uuid,jsonb)';
const GEN_WRAPPER = 'public.persist_post_response_hypothesis_generation_v1(uuid)';
const TEXT = 'public.reading_embedding_text_v1(text,text[])';
const SHA = 'public.reading_embedding_sha256_v1(text)';
const CONFIG = 'public.reading_embedding_configuration_valid_v1(text,integer)';
const VECTOR = 'public.reading_embedding_vector_valid_v1(real[],integer)';
const SIMILARITY = 'public.reading_embedding_similarity_v1(real[],real[])';
const WORK = 'public.server_read_reading_embedding_work_v1(text,integer,integer)';
const RECORD = 'public.server_record_reading_embeddings_v1(uuid,text,integer,jsonb)';
const RETIRE = 'public.server_retire_reading_embedding_configuration_v1(text,integer,integer)';
const CONTEXT1 = 'public.get_my_reading_context_v1(uuid,text[],integer,integer)';
const CONTEXT2 = 'public.get_my_reading_context_v2(uuid,text[],real[],text,integer,integer,integer)';
const TABLES = ['public.reading_retrieval_keys', 'public.reading_retrieval_terms', 'public.reading_retrieval_key_proposals', 'public.reading_embeddings'];
const MODEL = 'text-embedding-3-small';
const EMBEDDING = ['OPENAI', MODEL, 'OPENAI_EMBEDDINGS_CREATE', 'READING_RETRIEVAL_EMBEDDING'];
const BEGIN_V1 = 'SELECT * FROM public.begin_ai_provider_call_v1($1::uuid,$2::uuid,$3::uuid,$4::uuid,$5::text,$6::text,$7::text,$8::text,$9::text)';
const SETTLE_V1 = 'SELECT * FROM public.settle_ai_provider_call_v1($1::uuid,$2::uuid,$3::text,$4::text,$5::jsonb)';
const SETTLE_V2 = 'SELECT * FROM public.settle_ai_provider_call_v2($1::uuid,$2::uuid,$3::text,$4::text,$5::jsonb,$6::text)';
const RANKS = ['recent_rank', 'topic_rank', 'evidence_terms_rank', 'reading_terms_rank', 'meaning_rank'];
/**
 * RE-ANCHORED by CTKL-01 (0216, §2): the configuration under test. Detected once, before any scenario, from the
 * configuration law itself: false for 512 only where 0216 narrowed it to 768. D replaces the literal 512 of 0214's
 * original (still 512 where 0216 is not applied); OTHER is a length of ANOTHER configuration (0214's original used 768
 * as the wrong length for 512; under 0216 the wrong length for 768 is 512).
 */
let oneConfiguration = null;
let D = null;
let OTHER = null;
async function detectConfiguration() {
  await owner();
  const [{ ok512, ok768 }] = await rows(`SELECT public.reading_embedding_configuration_valid_v1($1, 512) AS ok512, public.reading_embedding_configuration_valid_v1($1, 768) AS ok768`, [MODEL]);
  assert.equal(ok768, true, 'text-embedding-3-small at 768 is admitted on every chain');
  oneConfiguration = !ok512;
  D = oneConfiguration ? 768 : 512;
  OTHER = oneConfiguration ? 512 : 768;
  evidence.configuration = oneConfiguration ? 'ONE (0216: text-embedding-3-small / 768)' : 'MANY (0214: 512 / 768 / 1536)';
}

// ------------------------------------------------------------------ fixtures (the 0213 ones, reduced to what 0214 needs)
const bare = (fn) => fn.replace(/\(.*$/u, '');
const sha256 = (text) => createHash('sha256').update(text, 'utf8').digest('hex');
/** A synthetic vector: zero everywhere except the given coordinates. */
const vec = (dims, weights) => { const v = new Array(dims).fill(0); for (const [i, w] of Object.entries(weights)) v[Number(i)] = w; return v; };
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
  [id, user, statement ?? `verifier-0214 statement (${id.slice(-4)}).`, scope, status, supporting]);
  return id;
}
const scopeOf = (session) => `CONVERSATION_SESSION:${session}`;
async function memory(user, content) {
  const id = randomUUID();
  await owner();
  await q("INSERT INTO public.memories (id, user_id, scope, type, content, source, confidence, importance, status) VALUES ($1, $2, 'USER', 'PERSONAL_FACT', $3, 'USER_STATED', 0.9, 0.5, 'ACTIVE')",
    [id, user, content]);
  await attributeFixtureSelf(rt.client, id, user);
  return id;
}
/** Moves Readings back in time (around the triggers), so that fresh ones are the recent set. */
async function age(ids, days) {
  await rt.asReplica(async () => { await q('UPDATE public.hypotheses SET updated_at = clock_timestamp() - make_interval(days => $2) WHERE id = ANY($1)', [ids, days]); });
  await owner();
}
/** Moves Readings forward in creation time, so the global, newest-first work read lists them first. */
async function newest(ids) {
  await rt.asReplica(async () => { await q("UPDATE public.hypotheses SET created_at = clock_timestamp() + interval '1 day' WHERE id = ANY($1)", [ids]); });
  await owner();
}
/** Index terms of a Reading, written as the owner (the shape persistence writes; R1 proves the command path). */
async function indexTerms(user, hypothesisId, list) {
  await owner();
  for (const term of list) await q('INSERT INTO public.reading_retrieval_terms (hypothesis_id, user_id, term) VALUES ($1, $2, $3)', [hypothesisId, user, term]);
}
async function record(user, dims, entries, model = MODEL) {
  await asRole('service_role');
  const [{ n }] = await rows(`SELECT ${bare(RECORD)}($1, $2, $3, $4::jsonb) AS n`, [user, model, dims, JSON.stringify(entries)]);
  await owner();
  return n;
}
async function work(dims, limit = 64, model = MODEL) {
  await asRole('service_role');
  const out = await rows(`SELECT * FROM ${bare(WORK)}($1, $2, $3)`, [model, dims, limit]);
  await owner();
  return out;
}
const statementOf = async (id) => { await owner(); return (await rows('SELECT statement FROM public.hypotheses WHERE id = $1', [id]))[0].statement; };
/** An entry for the writer, of the Reading's current embedding text (statement, then keys). */
async function entry(id, embedding, keys = null) {
  const statement = await statementOf(id);
  const text = keys && keys.length ? `${statement}\n${keys.join('\n')}` : statement;
  return { hypothesisId: id, contentSha256: sha256(text), embedding };
}
// RE-ANCHORED by CROSS-TOPIC-KNOWLEDGE-LINKS-01 (migration 0215, 2026-12-05): once 0215 retires v2 from the client roles,
// its unchanged body is called by its owner under the person's own claims (auth.uid() is the same person; a refusal is
// the body's own).
let v2Retired = null;
async function readV2(who, args) {
  if (v2Retired === null) { await owner(); v2Retired = (await rows(ADAPTIVE_READ_PROBE))[0].v3; }
  if (!v2Retired) return rt.call(who, CONTEXT2, args);
  await asRole('postgres', who);
  const out = await rows(`SELECT * FROM ${bare(CONTEXT2)}($1, $2, $3, $4, $5, $6, $7)`, args);
  await owner();
  return out;
}
const context = (who, session, termList, embedding = null, dims = null, recent = 32, relevant = 16, model = embedding ? MODEL : null) =>
  readV2(who, [session, termList, embedding, model, dims, recent, relevant]);
async function contextV1(who, session, termList, recent = 32, relevant = 16) {
  // v1 is retired from every client role; the owner calls it with the person's claims, to compare row for row.
  await asRole('postgres', who);
  const out = await rows(`SELECT * FROM ${bare(CONTEXT1)}($1, $2, $3, $4)`, [session, termList, recent, relevant]);
  await owner();
  return out;
}
const withoutRanks = (list) => list.map((r) => Object.fromEntries(Object.entries(r).filter(([k]) => !RANKS.includes(k))));
const scalar = async (sql, values = []) => { await owner(); return Object.values((await rows(sql, values))[0])[0]; };

// ------------------------------------------------------------------ K0 catalogue
async function verifyCatalogue(report) {
  await report.section('K0a the four new relations: owned by postgres, row-level security on, no role privilege, erased with the account', async () => {
    await owner();
    for (const table of TABLES) {
      const [t] = await rows('SELECT pg_get_userbyid(relowner) AS owner, relrowsecurity AS rls FROM pg_class WHERE oid = $1::regclass', [table]);
      assert.deepEqual([t.owner, t.rls], ['postgres', true], table);
      for (const role of ['anon', 'authenticated', 'service_role']) {
        for (const privilege of ['SELECT', 'INSERT', 'UPDATE', 'DELETE']) {
          assert.equal(await scalar('SELECT has_table_privilege($1, $2, $3) AS ok', [role, table, privilege]), false, `${role} ${privilege} ${table}`);
        }
      }
      assert.equal(await scalar('SELECT coverage FROM account_erasure_private.coverage_registry WHERE relation = $1', [table.replace(/^public\./u, '')]), 'ACCOUNT_CASCADE', table);
    }
    const fks = await rows(`SELECT conrelid::regclass::text AS rel, conname, pg_get_constraintdef(oid) AS def FROM pg_constraint
      WHERE contype = 'f' AND conrelid = ANY($1::regclass[]) ORDER BY 1, 2`, [TABLES]);
    for (const fk of fks) assert.match(fk.def, /ON DELETE CASCADE$/u, `${fk.rel}.${fk.conname} cascades`);
    assert.deepEqual(fks.filter((fk) => /REFERENCES hypotheses\(id, user_id\)/u.test(fk.def)).map((fk) => fk.rel).sort(),
      ['reading_embeddings', 'reading_retrieval_keys', 'reading_retrieval_terms'], 'keys, terms and vectors belong to their Reading AND its owner (composite key)');
  });
  await report.section('K0b owners, definer posture, empty search_path and the role surface of every new or redefined function; v1 of the read retired', async () => {
    await owner();
    const expected = [
      [KEYS_VALID, false, []], [TERM_VALID, false, []], [TEXT, false, []], [SHA, false, []], [CONFIG, false, []], [VECTOR, false, []], [SIMILARITY, false, []],
      [PROPOSE_KEYS, true, ['service_role']], [PERSIST_KEYS, true, []], [GEN_WRAPPER, true, ['service_role']],
      [WORK, true, ['service_role']], [RECORD, true, ['service_role']], [RETIRE, true, ['service_role']],
      // RE-ANCHORED by CTKL-01 (0215): v2 leaves every role once v3 exists.
      [CONTEXT2, true, (await rows(ADAPTIVE_READ_PROBE))[0].v3 ? [] : ['authenticated']], [CONTEXT1, true, []],
    ];
    for (const [fn, definer, granted] of expected) {
      const [p] = await rows('SELECT pg_get_userbyid(proowner) AS owner, prosecdef AS definer, proconfig AS config FROM pg_proc WHERE oid = $1::regprocedure', [fn]);
      assert.deepEqual([p.owner, p.definer, p.config], ['postgres', definer, ['search_path=""']], fn);
      for (const role of ['anon', 'authenticated', 'service_role']) {
        assert.equal(await scalar("SELECT has_function_privilege($1, $2, 'EXECUTE') AS ok", [role, fn]), granted.includes(role), `${role} on ${fn}`);
      }
    }
    const [{ v1, v2 }] = await rows('SELECT pg_get_function_result($1::regprocedure) AS v1, pg_get_function_result($2::regprocedure) AS v2', [CONTEXT1, CONTEXT2]);
    assert.equal(v2, v1.replace(/\)$/u, ', recent_rank integer, topic_rank integer, evidence_terms_rank integer, reading_terms_rank integer, meaning_rank integer)'),
      'v2 is v1 plus the five door ranks, and no similarity');
    const wrapper = await scalar('SELECT prosrc FROM pg_proc WHERE oid = $1::regprocedure', [GEN_WRAPPER]);
    const order = ['persist_post_response_hypothesis_generation_v1_core', 'persist_authorized_subject_groundings_v1',
      'persist_authorized_reading_relationships_v1', 'persist_authorized_reading_retrieval_keys_v1'].map((name) => wrapper.indexOf(name));
    assert.ok(order.every((at, i) => at > 0 && (i === 0 || at > order[i - 1])), 'the wrapper: the Readings, their groundings, their relationships, then their keys - one transaction');
  });
  await report.section('K0c the pure laws: keys, index terms, the embedding text and its hash, the configuration, the vector, exact cosine', async () => {
    await owner();
    const keysValid = (keys) => scalar(`SELECT ${bare(KEYS_VALID)}($1::text[]) AS ok`, [keys]);
    assert.equal(await keysValid(['ضغط الشغل', 'deadline stress', 'نهاية الشهر']), true);
    assert.equal(await keysValid(Array.from({ length: 16 }, (_, i) => `key ${i}`)), true);
    assert.equal(await keysValid(['x'.repeat(48)]), true);
    for (const bad of [[], Array.from({ length: 17 }, (_, i) => `key ${i}`), ['x'.repeat(49)], [' padded'], ['line\nbreak'], ['same', 'same'], ['']]) {
      assert.equal(await keysValid(bad), false, JSON.stringify(bad));
    }
    assert.equal(await scalar(`SELECT ${bare(KEYS_VALID)}(NULL::text[]) AS ok`), false);
    const termValid = (t) => scalar(`SELECT ${bare(TERM_VALID)}($1) AS ok`, [t]);
    for (const good of ['قهوه', 'ok', 'x'.repeat(48)]) assert.equal(await termValid(good), true, good);
    for (const bad of ['x', 'x'.repeat(49), 'two words', '']) assert.equal(await termValid(bad), false, bad);
    assert.equal(await scalar(`SELECT ${bare(TEXT)}('A statement.', NULL) AS t`), 'A statement.');
    assert.equal(await scalar(`SELECT ${bare(TEXT)}('A statement.', '{}') AS t`), 'A statement.');
    assert.equal(await scalar(`SELECT ${bare(TEXT)}('A statement.', ARRAY['ضغط', 'deadline']) AS t`), 'A statement.\nضغط\ndeadline');
    assert.equal(await scalar(`SELECT ${bare(SHA)}($1) AS h`, ['A statement.\nضغط\ndeadline']), sha256('A statement.\nضغط\ndeadline'), 'the hash is sha256 of the UTF-8 text, as the API computes it');
    // RE-ANCHORED by CTKL-01 (0216): 512 and 1536 are admitted only where 0216 is not applied (replaces [MODEL, 512, true]
    // and [MODEL, 1536, true]); 768 and every refusal are unchanged.
    for (const [model, dims, ok] of [[MODEL, 512, !oneConfiguration], [MODEL, 768, true], [MODEL, 1536, !oneConfiguration], [MODEL, 256, false], [MODEL, 3072, false],
      ['text-embedding-3-large', 1536, false], [null, 512, false], [MODEL, null, false]]) {
      assert.equal(await scalar(`SELECT ${bare(CONFIG)}($1, $2) AS ok`, [model, dims]), ok, `${model}/${dims}`);
    }
    const vectorValid = (v, dims) => scalar(`SELECT ${bare(VECTOR)}($1::real[], $2) AS ok`, [v, dims]);
    assert.equal(await vectorValid(vec(512, { 0: 1 }), 512), true);
    assert.equal(await vectorValid(vec(511, { 0: 1 }), 512), false, 'a wrong length');
    assert.equal(await vectorValid(vec(512, {}), 512), false, 'the zero vector has no direction');
    assert.equal(await vectorValid([...vec(511, { 0: 1 }), 'NaN'], 512), false, 'NaN');
    assert.equal(await vectorValid([...vec(511, { 0: 1 }), 'Infinity'], 512), false, 'Infinity');
    assert.equal(await vectorValid([...vec(511, { 0: 1 }), null], 512), false, 'a NULL element');
    assert.equal(await scalar(`SELECT ${bare(VECTOR)}('{{1,0},{0,1}}'::real[], 4) AS ok`), false, 'two dimensions of array');
    const cosine = (a, b) => scalar(`SELECT ${bare(SIMILARITY)}($1::real[], $2::real[]) AS s`, [a, b]);
    assert.equal(await cosine([1, 0, 0], [1, 0, 0]), 1);
    assert.equal(await cosine([1, 0, 0], [-2, 0, 0]), -1);
    assert.equal(await cosine([1, 0, 0], [0, 3, 0]), 0);
    assert.ok(Math.abs((await cosine([1, 1, 0], [1, 0, 0])) - Math.SQRT1_2) < 1e-12, 'cos 45 degrees, in double precision');
    assert.equal(await cosine([0, 0, 0], [1, 0, 0]), null, 'no direction, no similarity');
    assert.equal(await cosine(null, [1, 0, 0]), null, 'STRICT');
  });
}

// ------------------------------------------------------------------ behaviour (one transaction, rolled back)
async function verifyBehaviour(report) {
  await owner();
  await q('BEGIN');
  try {
    await report.isolated('L1 the cost ledger: the embedding operation bills INPUT_TOKEN only, settles through v2 UNPRICED without a Price Card and RATED with one; nothing else moves', async () => {
      await owner();
      assert.equal(await scalar("SELECT public.ai_provider_operation_is_known_v1('OPENAI', 'OPENAI_EMBEDDINGS_CREATE') AS ok"), true);
      for (const provider of ['DEEPSEEK', 'GEMINI', 'ANTHROPIC', 'SPEECHMATICS', 'TEST_PROVIDER']) {
        assert.equal(await scalar("SELECT public.ai_provider_operation_is_known_v1($1, 'OPENAI_EMBEDDINGS_CREATE') AS ok", [provider]), false, provider);
      }
      assert.deepEqual(await scalar("SELECT public.ai_complete_usage_kinds_v2('OPENAI', 'OPENAI_EMBEDDINGS_CREATE') AS k"), ['INPUT_TOKEN']);
      for (const [provider, operation] of [['OPENAI', 'OPENAI_RESPONSES_CREATE'], ['DEEPSEEK', 'DEEPSEEK_CHAT_COMPLETIONS_CREATE'], ['ANTHROPIC', 'ANTHROPIC_MESSAGES_CREATE'],
        ['GEMINI', 'GEMINI_GENERATE_CONTENT'], ['TEST_PROVIDER', 'TEST_OPERATION']]) {
        assert.deepEqual(await scalar('SELECT public.ai_complete_usage_kinds_v2($1, $2) AS k', [provider, operation]), await scalar('SELECT public.ai_complete_usage_kinds_v1($1) AS k', [provider]), `${provider} keeps its partition`);
      }
      assert.deepEqual(await scalar("SELECT public.ai_complete_usage_kinds_v2('SPEECHMATICS', 'SPEECHMATICS_REALTIME_TRANSCRIPTION') AS k"), ['AUDIO_INPUT_MS']);
      assert.deepEqual(await scalar("SELECT public.ai_complete_usage_kinds_v2('GEMINI', 'GEMINI_SPEECH_GENERATION') AS k"), ['AUDIO_OUTPUT_TOKEN', 'INPUT_TOKEN']);
      const user = await human();
      const begin = async (fields = EMBEDDING) => {
        const call = randomUUID();
        await asRole('service_role');
        const [row] = await rows(BEGIN_V1, [call, user, null, null, ...fields, null]);
        await owner();
        assert.equal(row.begin_outcome, 'BEGUN');
        return call;
      };
      const settle = async (call, outcome, completeness, usage, source = 'PROVIDER_REPORTED') => {
        await asRole('service_role');
        const [row] = await rows(SETTLE_V2, [call, user, outcome, completeness, JSON.stringify(usage), source]);
        await owner();
        return row;
      };
      const refusedAs = (sql, values, codes, message) => refused(async () => { await asRole('service_role'); await rows(sql, values); }, codes, message);
      // An embedding call with no Session and no turn: the index worker's (one person, out of any conversation).
      const unpriced = await begin();
      await refusedAs(BEGIN_V1, [randomUUID(), user, null, null, 'OPENAI', MODEL, 'OPENAI_EMBEDDINGS_CREATE', 'READING_EMBEDDINGS', null], ['23514']);
      await refusedAs(BEGIN_V1, [randomUUID(), user, null, null, 'DEEPSEEK', MODEL, 'OPENAI_EMBEDDINGS_CREATE', 'READING_RETRIEVAL_EMBEDDING', null], ['23514']);
      await refusedAs(SETTLE_V2, [unpriced, user, 'SUCCEEDED', 'COMPLETE', JSON.stringify({ INPUT_TOKEN: 5, OUTPUT_TOKEN: 1 }), 'PROVIDER_REPORTED'], ['22023'], /INVALID_PROVIDER_CALL_SETTLEMENT/u);
      await refusedAs(SETTLE_V2, [unpriced, user, 'SUCCEEDED', 'COMPLETE', JSON.stringify({ INPUT_TOKEN: 5 }), 'GATEWAY_MEASURED'], ['22023'], /INVALID_PROVIDER_CALL_SETTLEMENT/u);
      await refusedAs(SETTLE_V1, [unpriced, user, 'SUCCEEDED', 'COMPLETE', JSON.stringify({ INPUT_TOKEN: 5 })], ['22023'], /INVALID_PROVIDER_CALL_SETTLEMENT/u);
      assert.deepEqual(await settle(unpriced, 'SUCCEEDED', 'COMPLETE', { INPUT_TOKEN: 42 }), { settle_outcome: 'SETTLED', call_state: 'SUCCEEDED_USAGE_REPORTED', rating_state: 'UNPRICED' });
      assert.deepEqual(await settle(unpriced, 'SUCCEEDED', 'COMPLETE', { INPUT_TOKEN: 42 }), { settle_outcome: 'ALREADY_SETTLED', call_state: 'SUCCEEDED_USAGE_REPORTED', rating_state: 'UNPRICED' });
      const failed = await begin();
      assert.deepEqual(await settle(failed, 'FAILED', 'ABSENT', {}), { settle_outcome: 'SETTLED', call_state: 'FAILED_USAGE_UNKNOWN', rating_state: 'USAGE_UNKNOWN' });
      // A Price Card: only INPUT_TOKEN fits the partition; registered by the owner here, rolled back with the section.
      await refused(() => q("SELECT public.register_ai_price_card_v1('PRODUCTION', 'OPENAI', $1, 'OPENAI_EMBEDDINGS_CREATE', 'OUTPUT_TOKEN', 0.02, 1000000, 'USD', now() - interval '1 hour', 'verifier-0214 fixture')", [MODEL]), ['23514']);
      await q("SELECT public.register_ai_price_card_v1('PRODUCTION', 'OPENAI', $1, 'OPENAI_EMBEDDINGS_CREATE', 'INPUT_TOKEN', 0.02, 1000000, 'USD', now() - interval '1 hour', 'verifier-0214 fixture')", [MODEL]);
      const rated = await begin();
      assert.deepEqual(await settle(rated, 'SUCCEEDED', 'COMPLETE', { INPUT_TOKEN: 2500000 }), { settle_outcome: 'SETTLED', call_state: 'SUCCEEDED_USAGE_REPORTED', rating_state: 'RATED' });
      const [rating] = await rows('SELECT rating_state, currency, total_amount::text AS total FROM public.ai_cost_ratings WHERE provider_call_id = $1 AND is_canonical', [rated]);
      assert.deepEqual([rating.rating_state, rating.currency, Number(rating.total)], ['RATED', 'USD', 0.05], '2.5 M input tokens at a synthetic 0.02 USD per million');
      assert.deepEqual(await rows('SELECT operation, feature_family, usage_source FROM public.ai_provider_calls WHERE id = $1', [rated]),
        [{ operation: 'OPENAI_EMBEDDINGS_CREATE', feature_family: 'READING_RETRIEVAL_EMBEDDING', usage_source: 'PROVIDER_REPORTED' }]);
      assert.deepEqual(await rows('SELECT usage_kind, quantity::text AS quantity FROM public.ai_provider_call_usage WHERE provider_call_id = $1', [rated]), [{ usage_kind: 'INPUT_TOKEN', quantity: '2500000' }]);
    });

    await report.isolated('R1 Reading Retrieval Keys: proposed while the candidate claim is open, refused out of law, persisted with the Readings in one transaction, replay-safe, fail closed on a mismatch or a conflicting payload', async () => {
      const A = await human();
      const conv = await rt.provisionConversation(A, { turns: 2, unitsPerTurn: 1 });
      await owner();
      const rOwn = await reading(A, scopeOf(conv.session), { statement: 'A Reading of this conversation.' });
      const mem = await memory(A, 'بقول إن الشغل بيزيد آخر الشهر');
      const evidenceId = `memory:${mem}`;
      const candidate = (id, statement) => ({ assumptions: [], contradictingEvidenceIds: [], disconfirmingConditions: [], domain: 'WORK', hypothesisId: id, scope: scopeOf(conv.session), statement, supportingEvidenceIds: [evidenceId], type: 'BEHAVIORAL' });
      const generation = async () => {
        const pos = await rt.commitMessage(A, conv);
        pos.turn = conv.units.at(-1).turn;
        await owner();
        const e = randomUUID();
        await rows('SELECT * FROM public.acquire_post_response_intelligence_execution_v1($1, $2, $3, $4, $5, $6, $7, $8)', [e, randomUUID(), A, conv.session, pos.turn, '2.0', 'FAST', 'ALLOW']);
        await asRole('service_role');
        assert.equal((await rows('SELECT public.claim_post_response_intelligence_effect_v1($1, $2) AS ok', [e, 'INTENT_PROVIDER']))[0].ok, true);
        assert.equal((await rows('SELECT public.complete_post_response_intent_provider_effect_v1($1, $2, $3::jsonb) AS ok', [e, 'INTENT_AUTHORIZED', JSON.stringify({
          problem: { text: 'الشغل بيزيد آخر الشهر', source: 'CURRENT_USER_TURN', sourceTurnId: pos.turn }, domain: 'WORK',
          scope: { kind: 'CONVERSATION_SESSION', sessionId: conv.session, serialized: scopeOf(conv.session) }, evidenceIds: [evidenceId] })]))[0].ok, true);
        assert.equal((await rows('SELECT public.claim_post_response_intelligence_effect_v1($1, $2) AS ok', [e, 'CANDIDATE_PROVIDER']))[0].ok, true);
        await owner();
        return { e, turn: pos.turn };
      };
      const durable = async (e, candidates) => {
        await asRole('service_role');
        assert.equal((await rows('SELECT public.complete_post_response_candidate_provider_effect_v1($1, $2, $3::jsonb) AS ok', [e, 'VALIDATED_CANDIDATES', JSON.stringify(candidates)]))[0].ok, true);
        assert.equal((await rows('SELECT public.claim_post_response_intelligence_effect_v1($1, $2) AS ok', [e, 'HYPOTHESIS_PERSISTENCE']))[0].ok, true);
        await owner();
      };
      const propose = async (e, proposal) => { await asRole('service_role'); const [{ ok }] = await rows(`SELECT ${bare(PROPOSE_KEYS)}($1, $2::jsonb) AS ok`, [e, JSON.stringify(proposal)]); await owner(); return ok; };
      const proposeRelations = async (e, relationships) => { await asRole('service_role'); const [{ ok }] = await rows(`SELECT ${bare(PROPOSE_REL)}($1, $2::jsonb) AS ok`, [e, JSON.stringify(relationships)]); await owner(); return ok; };
      const persist = async (e) => { await asRole('service_role'); const [{ ok }] = await rows(`SELECT ${bare(GEN_WRAPPER)}($1) AS ok`, [e]); await owner(); return ok; };
      const keysOf = () => rows('SELECT hypothesis_id, retrieval_keys, execution_id FROM public.reading_retrieval_keys WHERE user_id = $1 ORDER BY hypothesis_id', [A]);
      const termsOf = async (id) => (await rows('SELECT term FROM public.reading_retrieval_terms WHERE hypothesis_id = $1 ORDER BY term COLLATE "C"', [id])).map((r) => r.term);
      const keyed = (hypothesisId, retrievalKeys, retrievalTerms) => ({ hypothesisId, retrievalKeys, retrievalTerms });

      const g1 = await generation();
      const [c1, c2, c3] = [randomUUID(), randomUUID(), randomUUID()];
      // Refusals at the write boundary: nothing recorded.
      for (const malformed of [
        { hypothesisId: c1, retrievalKeys: [], retrievalTerms: [] }, [{ hypothesisId: c1, retrievalKeys: [] }], [{ hypothesisId: c1, retrievalKeys: [], retrievalTerms: [], extra: 1 }],
        [keyed('not-a-uuid', [], [])], [{ hypothesisId: c1, retrievalKeys: 'ضغط', retrievalTerms: [] }], [{ hypothesisId: c1, retrievalKeys: [1], retrievalTerms: [] }],
        [keyed(c1, [], []), keyed(c1, [], [])], Array.from({ length: 6 }, () => keyed(randomUUID(), [], [])),
      ]) await refused(() => propose(g1.e, malformed), ['22023'], /INVALID_READING_RETRIEVAL_KEY_PROPOSAL/u);
      for (const [keys, termList] of [
        [Array.from({ length: 17 }, (_, i) => `key ${i}`), []], [['x'.repeat(49)], []], [[' padded'], []], [['same', 'same'], []],
        [[], ['x']], [[], ['two words']], [[], ['dup', 'dup']], [[], Array.from({ length: 65 }, (_, i) => `t${i}`)],
      ]) await refused(() => propose(g1.e, [keyed(c1, keys, termList)]), ['22023'], /READING_RETRIEVAL_KEYS_INVALID/u);
      assert.equal(await propose(randomUUID(), [keyed(c1, ['ضغط'], [])]), false, 'an unknown execution: false, not an error');
      assert.deepEqual(await rows('SELECT 1 FROM public.reading_retrieval_key_proposals WHERE user_id = $1', [A]), [], 'nothing recorded');
      // Accepted while the candidate claim is open; a re-run of the provider replaces it.
      assert.equal(await propose(g1.e, [keyed(c1, ['old key'], ['old'])]), true);
      const final = [keyed(c1, ['ضغط نهاية الشهر', 'deadline pressure'], ['deadline', 'pressure', 'ضغط', 'نهايه']), keyed(c2, [], ['شهر']), keyed(c3, [], [])];
      assert.equal(await propose(g1.e, final), true);
      assert.deepEqual((await rows('SELECT proposal FROM public.reading_retrieval_key_proposals WHERE execution_id = $1', [g1.e]))[0].proposal, final, 'the latest proposal is the proposal');
      // The same generation also relates c1 to an earlier Reading (0213): both facts persist with the Readings.
      assert.equal(await proposeRelations(g1.e, [{ hypothesisId: c1, relatedReadingIds: [rOwn] }, { hypothesisId: c2, relatedReadingIds: [] }, { hypothesisId: c3, relatedReadingIds: [] }]), true);
      await durable(g1.e, [candidate(c1, 'You push harder at the end of the month.'), candidate(c2, 'Work pressure is a monthly cycle for you.'), candidate(c3, 'Third statement of the person.')]);
      await refused(() => propose(g1.e, final), ['55000'], /READING_RETRIEVAL_KEY_PROPOSAL_NOT_OPEN/u);
      assert.equal(await persist(g1.e), true, 'persisted');
      await nextTransaction();
      assert.deepEqual(await keysOf(), [{ hypothesis_id: c1, retrieval_keys: ['ضغط نهاية الشهر', 'deadline pressure'], execution_id: g1.e }], 'keys in the order written; c2 (terms only) and c3 (nothing) have no key row');
      assert.deepEqual(await termsOf(c1), ['deadline', 'pressure', 'ضغط', 'نهايه']);
      assert.deepEqual([await termsOf(c2), await termsOf(c3)], [['شهر'], []]);
      assert.deepEqual((await rows('SELECT related_hypothesis_ids FROM public.hypothesis_reading_relationships WHERE hypothesis_id = $1', [c1]))[0].related_hypothesis_ids, [rOwn], 'the relationship of the same generation, in the same transaction');
      // The embedding text of a keyed Reading is its statement, then its keys; of a Reading without keys, its statement.
      await newest([c1, c2]);
      // RE-ANCHORED by CTKL-01 (0216): work(D) replaces work(512).
      const listed = Object.fromEntries((await work(D)).filter((w) => [c1, c2].includes(w.hypothesis_id)).map((w) => [w.hypothesis_id, w]));
      assert.deepEqual([listed[c1]?.embedding_text, listed[c1]?.content_sha256], ['You push harder at the end of the month.\nضغط نهاية الشهر\ndeadline pressure', sha256('You push harder at the end of the month.\nضغط نهاية الشهر\ndeadline pressure')]);
      assert.equal(listed[c2]?.embedding_text, 'Work pressure is a monthly cycle for you.');
      // Replays write nothing; the same identity with a different payload fails closed.
      assert.equal(await persist(g1.e), false, 'the frozen core answers a retry as a bounded no-op');
      assert.equal(await scalar(`SELECT ${bare(PERSIST_KEYS)}($1) AS n`, [g1.e]), 0, 'an identical replay inserts nothing and refuses nothing');
      for (const changed of [[keyed(c1, ['ضغط نهاية الشهر'], ['deadline', 'pressure', 'ضغط', 'نهايه']), keyed(c2, [], ['شهر']), keyed(c3, [], [])],
        [keyed(c1, ['ضغط نهاية الشهر', 'deadline pressure'], ['deadline', 'pressure', 'ضغط', 'نهايه']), keyed(c2, ['new key'], ['شهر']), keyed(c3, [], [])]]) {
        await refused(async () => {
          await q('UPDATE public.reading_retrieval_key_proposals SET proposal = $2::jsonb WHERE execution_id = $1', [g1.e, JSON.stringify(changed)]);
          await rows(`SELECT ${bare(PERSIST_KEYS)}($1)`, [g1.e]);
        }, ['22023'], /READING_RETRIEVAL_KEY_IDENTITY_CONFLICT/u);
      }
      // A proposal that does not name exactly the durable candidate set: the whole persistence fails closed.
      const g2 = await generation();
      const [c4, c5] = [randomUUID(), randomUUID()];
      assert.equal(await propose(g2.e, [keyed(c4, ['ضغط'], ['ضغط'])]), true);
      await durable(g2.e, [candidate(c4, 'Fourth statement of the person.'), candidate(c5, 'Fifth statement of the person.')]);
      await refused(() => persist(g2.e), ['55000'], /READING_RETRIEVAL_KEY_PROPOSAL_MISMATCH/u);
      await nextTransaction();
      assert.deepEqual(await rows('SELECT id FROM public.hypotheses WHERE id = ANY($1::uuid[])', [[c4, c5]]), [], 'no Reading without the keys it was authorized with');
      assert.equal((await rows("SELECT state FROM public.post_response_intelligence_effects WHERE execution_id = $1 AND effect_key = 'HYPOTHESIS_PERSISTENCE'", [g2.e]))[0].state, 'CLAIMED', 'the persistence claim is still open for the retry');
      // A generation that proposed nothing persists exactly as before.
      const g3 = await generation();
      const c6 = randomUUID();
      await durable(g3.e, [candidate(c6, 'Sixth statement of the person.')]);
      assert.equal(await persist(g3.e), true);
      await nextTransaction();
      assert.deepEqual([(await rows('SELECT status FROM public.hypotheses WHERE id = $1', [c6]))[0].status, await termsOf(c6), (await keysOf()).length], ['ACTIVE', [], 1]);
      // The statement under the hash is immutable (0130): an embedding text can never change under its vector.
      await refused(() => q("UPDATE public.hypotheses SET statement = 'changed.' WHERE id = $1", [c1]), ['55000'], /CANONICAL_HISTORICAL_FIELD_IS_IMMUTABLE/u);
      await refused(() => q("UPDATE public.reading_retrieval_keys SET retrieval_keys = ARRAY['other'] WHERE hypothesis_id = $1", [c1]).then(async () => {
        // The owner may write the table (no trigger guards it), so the identity law is what refuses a changed key set:
        // the writer recomputes the text and a vector of the old text is STALE.
        await record(A, D, [await entry(c1, vec(D, { 0: 1 }), ['ضغط نهاية الشهر', 'deadline pressure'])]); // RE-ANCHORED (0216): D replaces 512
      }), ['22023'], /READING_EMBEDDING_STALE/u);
    });

    await report.isolated('E1 the embedding index: work, writer, identity, staleness, isolation, configurations never mixed, status changes keep the vector, retirement bounded', async () => {
      const A = await human();
      const B = await human();
      const [r1, r2, r3] = [await reading(A, 'verifier-0214 scope'), await reading(A, 'verifier-0214 scope'), await reading(A, 'verifier-0214 scope')];
      const retired = await reading(A, 'verifier-0214 scope', { status: 'RETIRED' });
      const theirs = await reading(B, 'verifier-0214 their scope');
      await newest([r1, r2, r3, retired, theirs]);
      // RE-ANCHORED by CTKL-01 (0216): in E1 and C2, D replaces every literal 512 of the configuration under test, and OTHER
      // replaces the literal 768 used as another configuration's length; each refusal keeps its single cause.
      for (const [model, dims, limit] of [[MODEL, 256, 4], ['text-embedding-3-large', D, 4], [MODEL, D, 0], [MODEL, D, 65], [MODEL, D, null]]) {
        await refused(() => work(dims, limit, model), ['22023'], /READING_EMBEDDING_REQUEST_INVALID/u);
      }
      const mine = (list) => list.filter((w) => [r1, r2, r3, retired, theirs].includes(w.hypothesis_id));
      const pending512 = mine(await work(D));
      assert.deepEqual(pending512.map((w) => w.hypothesis_id).sort(), [r1, r2, r3, theirs].sort(), 'current Readings of every person, never a retired one');
      for (const w of pending512) assert.equal(w.content_sha256, sha256(w.embedding_text));
      assert.equal(pending512.find((w) => w.hypothesis_id === theirs).user_id, B, 'each item names its own person');
      assert.equal((await work(D, 2)).length, 2, 'bounded');
      // The writer.
      const v1 = vec(D, { 0: 1 });
      const v2 = vec(D, { 1: 1 });
      assert.equal(await record(A, D, [await entry(r1, v1), await entry(r2, v2)]), 2);
      assert.equal(await record(A, D, [await entry(r1, v1), await entry(r2, v2)]), 0, 'an identical replay writes nothing');
      await refused(async () => record(A, D, [await entry(r1, v2)]), ['22023'], /READING_EMBEDDING_IDENTITY_CONFLICT/u);
      await refused(async () => record(A, D, [{ ...(await entry(r3, v1)), contentSha256: sha256('another text') }]), ['22023'], /READING_EMBEDDING_STALE/u);
      await refused(async () => record(A, D, [await entry(theirs, v1)]), ['42501'], /FORBIDDEN/u);
      await refused(async () => record(B, D, [await entry(r3, v1)]), ['42501'], /FORBIDDEN/u);
      await refused(() => record(A, D, [{ hypothesisId: randomUUID(), contentSha256: sha256('x'), embedding: v1 }]), ['42501'], /FORBIDDEN/u);
      for (const bad of [
        async () => [await entry(r3, vec(OTHER, { 0: 1 }))], async () => [await entry(r3, vec(D, {}))], async () => [{ ...(await entry(r3, v1)), extra: 1 }],
        async () => [{ hypothesisId: r3, contentSha256: 'ABC', embedding: v1 }], async () => [{ ...(await entry(r3, v1)), embedding: ['1', ...v1.slice(1)] }],
        async () => [await entry(r3, v1), await entry(r3, v1)], async () => [], async () => Array.from({ length: 65 }, () => ({ hypothesisId: randomUUID(), contentSha256: sha256('x'), embedding: v1 })),
      ]) await refused(async () => record(A, D, await bad()), ['22023'], /READING_EMBEDDING_REQUEST_INVALID/u);
      await refused(async () => record(A, 256, [await entry(r3, vec(256, { 0: 1 }))]), ['22023'], /READING_EMBEDDING_REQUEST_INVALID/u);
      await refused(async () => record(A, D, [await entry(r3, v1)], 'text-embedding-3-large'), ['22023'], /READING_EMBEDDING_REQUEST_INVALID/u);
      await refused(async () => record(null, D, [await entry(r3, v1)]), ['22023'], /READING_EMBEDDING_REQUEST_INVALID/u);
      for (const role of ['anon', 'authenticated']) {
        await refused(async () => { await asRole(role, A); await rows(`SELECT ${bare(RECORD)}($1, $2, $3, '[]'::jsonb)`, [A, MODEL, D]); }, ['42501']);
        await refused(async () => { await asRole(role, A); await rows(`SELECT * FROM ${bare(WORK)}($1, $2, 4)`, [MODEL, D]); }, ['42501']);
        await refused(async () => { await asRole(role, A); await rows(`SELECT ${bare(RETIRE)}($1, $2, 4)`, [MODEL, D]); }, ['42501']);
      }
      // Configurations never mix: what is done at 512 is still work at 768 and 1536.
      assert.deepEqual(mine(await work(D)).map((w) => w.hypothesis_id).sort(), [r3, theirs].sort());
      if (!oneConfiguration) {
        assert.deepEqual(mine(await work(768)).map((w) => w.hypothesis_id).sort(), [r1, r2, r3, theirs].sort());
        assert.equal(await record(A, 1536, [await entry(r1, vec(1536, { 0: 1 }))]), 1);
        assert.deepEqual(mine(await work(1536)).map((w) => w.hypothesis_id).sort(), [r2, r3, theirs].sort());
      } else {
        // RE-ANCHORED by CTKL-01 (0216): with one configuration there is no second one to stay apart from; it is REFUSED at
        // every boundary (replaces: work(768) still lists r1/r2, record(A, 1536) writes 1, work(1536) lists r2/r3/theirs).
        for (const dims of [512, 1536]) {
          await refused(() => work(dims), ['22023'], /READING_EMBEDDING_REQUEST_INVALID/u);
          await refused(async () => record(A, dims, [await entry(r1, vec(dims, { 0: 1 }))]), ['22023'], /READING_EMBEDDING_REQUEST_INVALID/u);
          await refused(async () => { await asRole('service_role'); await rows(`SELECT ${bare(RETIRE)}($1, $2, 4)`, [MODEL, dims]); }, ['22023'], /READING_EMBEDDING_REQUEST_INVALID/u);
        }
      }
      // A status change keeps the vector (no re-embedding); a retired Reading is no work.
      await q("UPDATE public.hypotheses SET status = 'RETIRED', version = version + 1 WHERE id = $1", [r2]);
      assert.equal(await scalar('SELECT count(*)::int AS n FROM public.reading_embeddings WHERE hypothesis_id = $1', [r2]), 1, 'the vector stays with the Reading');
      await q("UPDATE public.hypotheses SET status = 'REOPENED', version = version + 1 WHERE id = $1", [r2]);
      assert.deepEqual(mine(await work(D)).map((w) => w.hypothesis_id).sort(), [r3, theirs].sort(), 'reopened: its vector is current, nothing to re-embed');
      // Retiring a configuration: bounded deletes of that configuration only.
      // RE-ANCHORED by CTKL-01 (0216): A holds 3 vectors where 1536 was written above, 2 where it was refused.
      assert.equal(await scalar('SELECT count(*)::int AS n FROM public.reading_embeddings WHERE user_id = $1', [A]), oneConfiguration ? 2 : 3);
      await refused(async () => { await asRole('service_role'); await rows(`SELECT ${bare(RETIRE)}($1, $2, 0)`, [MODEL, D]); }, ['22023'], /READING_EMBEDDING_REQUEST_INVALID/u);
      const others = await scalar('SELECT count(*)::int AS n FROM public.reading_embeddings WHERE embedding_model = $1 AND dimensions = $3 AND user_id <> $2', [MODEL, A, D]);
      const removed = [];
      for (;;) {
        await asRole('service_role');
        const [{ n }] = await rows(`SELECT ${bare(RETIRE)}($1, $2, 1) AS n`, [MODEL, D]);
        await owner();
        removed.push(n);
        if (n === 0) break;
      }
      assert.deepEqual(removed, [...Array(2 + others).fill(1), 0], 'one row per call under a bound of one, until none is left');
      // RE-ANCHORED by CTKL-01 (0216): where 1536 exists it is untouched (0214's original); with one configuration, retiring
      // it leaves the person no vector at all (replaces [{ hypothesis_id: r1, dimensions: 1536 }] there).
      assert.deepEqual(await rows('SELECT hypothesis_id, dimensions FROM public.reading_embeddings WHERE user_id = $1', [A]),
        oneConfiguration ? [] : [{ hypothesis_id: r1, dimensions: 1536 }], oneConfiguration ? 'the only configuration retired: nothing left' : 'the 1536 configuration is untouched');
    });

    await report.isolated('C2 the hybrid read v2: v1 exactly without a query; the Reading-terms and meaning doors bounded, ranked, isolated, current only; refusals; timing at abundance', async () => {
      const A = await human();
      const B = await human();
      const conv = await rt.provisionConversation(A, { turns: 1, unitsPerTurn: 1 });
      await owner();
      const m = await memory(A, 'بشرب قهوة قبل الشغل');
      await rt.asReplica(async () => { await q("INSERT INTO public.memory_retrieval_terms (memory_id, user_id, term) VALUES ($1, $2, 'قهوه')", [m, A]); });
      await owner();
      const evidenceTermed = await reading(A, scopeOf(conv.session), { supporting: [`memory:${m}`], statement: 'An old Reading with coffee as evidence.' });
      const plain = await reading(A, scopeOf(conv.session), { statement: 'An old Reading nobody asked about.' });
      const [t1, t2, t3] = [await reading(A, scopeOf(conv.session), { statement: 'Old: two terms.' }), await reading(A, scopeOf(conv.session), { statement: 'Old: one term.' }), await reading(A, scopeOf(conv.session), { statement: 'Old: another term.' })];
      const crowd = [];
      for (let i = 0; i < 18; i += 1) crowd.push(await reading(A, scopeOf(conv.session), { statement: `Old crowd ${i}.` }));
      const [n1, n2, n3, n4, nRetired] = [await reading(A, 'verifier-0214 meaning'), await reading(A, 'verifier-0214 meaning'), await reading(A, 'verifier-0214 meaning'), await reading(A, 'verifier-0214 meaning'), await reading(A, 'verifier-0214 meaning')];
      const olds = [evidenceTermed, plain, t1, t2, t3, ...crowd, n1, n2, n3, n4, nRetired];
      await age(olds, 30);
      await age(crowd, 40);
      await nextTransaction();
      const recent = [];
      for (let i = 0; i < 6; i += 1) recent.push(await reading(A, 'verifier-0214 recent', { statement: `recent ${i}` }));
      await age(recent, 0);

      // Parity: no query embedding and no Reading terms - v2 is v1, row for row and in order (the five ranks aside).
      for (const [session, termList, r, rel] of [[conv.session, ['قهوه', 'شغل'], 4, 16], [null, null, 32, 16], [conv.session, ['قهوه'], 4, 0], [null, ['قهوه'], 32, 16]]) {
        const v2rows = await context(A, session, termList, null, null, r, rel);
        assert.deepEqual(withoutRanks(v2rows), await contextV1(A, session, termList, r, rel), `parity ${JSON.stringify([session !== null, termList, r, rel])}`);
      }
      const base = await context(A, conv.session, ['قهوه', 'شغل'], null, null, 4, 16);
      assert.deepEqual([base[0].id, base[0].selection, base[0].recent_rank, base[0].evidence_terms_rank, base[0].reading_terms_rank, base[0].meaning_rank],
        [evidenceTermed, 'EVIDENCE_TERMS', null, 1, null, null], 'the in-context group first, with its door rank');
      assert.deepEqual(base.slice(1).map((r) => [r.selection, r.recent_rank, r.topic_rank, r.evidence_terms_rank, r.reading_terms_rank, r.meaning_rank]),
        [1, 2, 3, 4].map((n) => ['RECENT', n, null, null, null, null]), 'then the recent door, ranked by recency');
      assert.ok(base.slice(1).every((r) => recent.includes(r.id)) && !base.some((r) => r.id === plain), 'four of the six fresh Readings; never the one nobody asked about');

      // The Reading-terms door: by the number of matches, bounded by the relevant limit, never another person's.
      await indexTerms(A, t1, ['قهوه', 'شغل']);
      await indexTerms(A, t2, ['قهوه']);
      await indexTerms(A, t3, ['سفر']);
      for (const c of crowd) await indexTerms(A, c, ['زحمه']);
      const theirs = await reading(B, 'verifier-0214 their scope', { statement: 'Their Reading.' });
      await indexTerms(B, theirs, ['قهوه', 'شغل']);
      const termed = await context(A, conv.session, ['قهوه', 'شغل'], null, null, 4, 16);
      const byTerms = termed.filter((r) => r.reading_terms_rank !== null).sort((x, y) => x.reading_terms_rank - y.reading_terms_rank);
      assert.deepEqual(byTerms.map((r) => [r.id, r.reading_terms_rank, r.selection]), [[t1, 1, 'READING_TERMS'], [t2, 2, 'READING_TERMS']], 'two matches before one; the unrelated term not at all');
      assert.ok(!termed.some((r) => r.id === theirs || r.user_id !== A), 'nothing of another person');
      assert.deepEqual(termed.filter((r) => r.selection !== 'READING_TERMS').map((r) => r.id), base.map((r) => r.id), 'the lexical doors are unchanged');
      const crowded = await context(A, conv.session, ['زحمه'], null, null, 4, 16);
      assert.deepEqual(crowded.filter((r) => r.reading_terms_rank !== null).map((r) => r.reading_terms_rank).sort((x, y) => x - y), Array.from({ length: 16 }, (_, i) => i + 1), 'eighteen match, the door gives sixteen');
      assert.equal((await context(A, conv.session, ['زحمه'], null, null, 4, 0)).filter((r) => r.reading_terms_rank !== null).length, 0, 'relevant limit 0 closes the door');

      // The meaning door: synthetic directions around the query e0.
      const q512 = vec(D, { 0: 1 }); // RE-ANCHORED (0216): the query of the configuration under test (D replaces 512)
      assert.equal(await record(A, D, [await entry(n1, vec(D, { 0: 1, 1: 0.1 })), await entry(n2, vec(D, { 0: 1, 1: 1 })), await entry(n3, vec(D, { 2: 1 })),
        await entry(n4, vec(D, { 0: -1 })), await entry(nRetired, vec(D, { 0: 1 }))]), 5);
      await q("UPDATE public.hypotheses SET status = 'RETIRED', version = version + 1 WHERE id = $1", [nRetired]);
      assert.equal(await record(B, D, [await entry(theirs, vec(D, { 0: 1 }))]), 1);
      const meant = await context(A, conv.session, null, q512, D, 4, 16);
      const byMeaning = meant.filter((r) => r.meaning_rank !== null).sort((x, y) => x.meaning_rank - y.meaning_rank);
      assert.deepEqual(byMeaning.map((r) => [r.id, r.meaning_rank, r.selection]), [[n1, 1, 'MEANING'], [n2, 2, 'MEANING'], [n3, 3, 'MEANING'], [n4, 4, 'MEANING']],
        'nearest first; a retired Reading never; another person\'s never');
      assert.ok(!Object.keys(meant[0]).some((k) => /similar|distance|score/u.test(k)), 'the similarity is never returned');
      assert.equal((await context(A, conv.session, null, q512, D, 4, 2)).filter((r) => r.meaning_rank !== null).length, 2, 'bounded by the relevant limit');
      if (!oneConfiguration) {
        assert.equal((await context(A, conv.session, null, vec(768, { 0: 1 }), 768, 4, 16)).filter((r) => r.meaning_rank !== null).length, 0, 'a query of another configuration finds no vector of this one');
      } else {
        // RE-ANCHORED by CTKL-01 (0216): a query of another configuration is refused outright (replaces "finds no vector").
        await refused(() => readV2(A, [conv.session, null, vec(OTHER, { 0: 1 }), MODEL, OTHER, 4, 16]), ['22023'], /READING_CONTEXT_REQUEST_INVALID/u);
        await refused(() => readV2(A, [conv.session, null, vec(1536, { 0: 1 }), MODEL, 1536, 4, 16]), ['22023'], /READING_CONTEXT_REQUEST_INVALID/u);
      }
      await q("UPDATE public.hypotheses SET status = 'REOPENED', version = version + 1 WHERE id = $1", [nRetired]);
      assert.deepEqual((await context(A, conv.session, null, q512, D, 4, 16)).filter((r) => r.meaning_rank === 1).map((r) => r.id), [nRetired], 'reopened, its unchanged vector counts again');
      // Doors together: a Reading found by two doors carries both ranks; the selection names the strongest kind.
      await indexTerms(A, n2, ['قهوه']);
      const both = (await context(A, conv.session, ['قهوه'], q512, D, 4, 16)).find((r) => r.id === n2);
      assert.deepEqual([both.selection, both.reading_terms_rank !== null, both.meaning_rank !== null], ['READING_TERMS', true, true]);

      // Refusals.
      for (const args of [
        [conv.session, null, q512, null, D, 4, 16], [conv.session, null, q512, MODEL, null, 4, 16], [conv.session, null, null, MODEL, D, 4, 16],
        [conv.session, null, vec(D - 1, { 0: 1 }), MODEL, D, 4, 16], [conv.session, null, vec(D, {}), MODEL, D, 4, 16], [conv.session, null, q512, 'text-embedding-3-large', D, 4, 16],
        [conv.session, null, vec(256, { 0: 1 }), MODEL, 256, 4, 16], [conv.session, null, [...vec(D - 1, { 0: 1 }), 'NaN'], MODEL, D, 4, 16],
        [conv.session, null, null, null, null, 0, 16], [conv.session, null, null, null, null, 33, 16], [conv.session, null, null, null, null, 4, 17],
        [conv.session, Array.from({ length: 65 }, (_, i) => `t${i}`), null, null, null, 4, 16],
      ]) await refused(() => readV2(A, args), ['22023'], /READING_CONTEXT_REQUEST_INVALID/u);
      await refused(() => readV2(B, [conv.session, null, null, null, null, 4, 16]), ['42501'], /FORBIDDEN/u);
      await refused(() => readV2(null, [null, null, null, null, null, 4, 16]), ['42501'], /FORBIDDEN/u);
      await refused(async () => { await asRole('anon'); await rows(`SELECT * FROM ${bare(CONTEXT2)}(NULL, NULL, NULL, NULL, NULL, 4, 16)`); }, ['42501']);
      await refused(async () => { await asRole('authenticated', A); await rows(`SELECT * FROM ${bare(CONTEXT1)}(NULL, NULL, 4, 16)`); }, ['42501'], /permission denied/u);

      // Timing at abundance (plain-SQL exact cosine; 0215 moves the distance to pgvector): one person, 1000 current Readings.
      const P = await human();
      await owner();
      await q(`INSERT INTO public.hypotheses (id, user_id, statement, type, domain, scope, origin, status, version, supporting_evidence_ids, contradicting_evidence_ids, assumptions)
               SELECT gen_random_uuid(), $1, 'verifier-0214 abundance ' || g, 'BEHAVIORAL', 'WORK', 'verifier-0214 abundance', 'SYSTEM_GENERATED', 'ACTIVE', 1, '{}', '{}', ARRAY['x']
                 FROM generate_series(1, 1000) g`, [P]);
      // RE-ANCHORED by CTKL-01 (0216): timed at every admitted configuration - 768 alone where 0216 is applied (replaces
      // 512 and 1536 there; the evidence names its keys by dimensions, so the record says which it measured).
      const timedDims = oneConfiguration ? [768] : [512, 1536];
      for (const dims of timedDims) {
        await q(`INSERT INTO public.reading_embeddings (hypothesis_id, user_id, embedding_model, dimensions, text_format, content_sha256, embedding)
                 SELECT h.id, h.user_id, $2, $3, 1, public.reading_embedding_sha256_v1(h.statement),
                        ARRAY(SELECT (random() - 0.5)::real FROM generate_series(1, $3) WHERE h.id IS NOT NULL)
                   FROM public.hypotheses h WHERE h.user_id = $1`, [P, MODEL, dims]);
      }
      const probe = (dims) => Array.from({ length: dims }, (_, i) => Math.sin(i + 1));
      evidence.hybridRead1000Readings = { lexicalOnly: await timed(10, () => context(P, null, ['قهوه', 'شغل'])) };
      for (const dims of timedDims) evidence.hybridRead1000Readings[`meaning${dims}`] = await timed(10, () => context(P, null, ['قهوه', 'شغل'], probe(dims), dims));
      assert.equal((await context(P, null, null, probe(timedDims.at(-1)), timedDims.at(-1))).filter((r) => r.meaning_rank !== null).length, 16);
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
    await report.section('C1 the account erasure removes a person\'s keys, index terms, proposals and vectors', async () => {
      const user = await human();
      fixture.push(user);
      await q('BEGIN');
      const conv = await rt.provisionConversation(user, { turns: 1, unitsPerTurn: 1 });
      await owner();
      const h = await reading(user, scopeOf(conv.session), { statement: 'Erasure fixture.' });
      const exec = randomUUID();
      await q("INSERT INTO public.post_response_intelligence_executions (id, event_id, user_id, session_id, source_turn_id, event_version, processing_path, safety_disposition, state, current_stage) VALUES ($1, $2, $3, $4, $5, '2.0', 'FAST', 'ALLOW', 'RUNNING', 'VERIFIER_0214')",
        [exec, randomUUID(), user, conv.session, conv.units.at(-1).turn]);
      await q('INSERT INTO public.reading_retrieval_keys (hypothesis_id, user_id, retrieval_keys, execution_id) VALUES ($1, $2, ARRAY[\'ضغط\'], $3)', [h, user, exec]);
      await indexTerms(user, h, ['ضغط']);
      await q("INSERT INTO public.reading_retrieval_key_proposals (execution_id, user_id, proposal) VALUES ($1, $2, '[]'::jsonb)", [exec, user]);
      assert.equal(await record(user, D, [await entry(h, vec(D, { 0: 1 }), ['ضغط'])]), 1, 'the writer, as service_role'); // RE-ANCHORED (0216): D replaces 512
      await q('COMMIT');
      for (const t of TABLES) assert.equal(await scalar(`SELECT count(*)::int AS n FROM ${t} WHERE user_id = $1`, [user]), 1, `${t} holds the fixture row`);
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
      for (const t of TABLES) assert.equal(await scalar(`SELECT count(*)::int AS n FROM ${t} WHERE user_id = $1`, [user]), 0, `${t}: erased with the account`);
    }
    await rt.removeFixtureHumans(fixture);
  }
}

runVerifier('0214', async (setStage) => {
  await rt.client.connect();
  await q("SET lock_timeout = '10s'");
  await q("SET statement_timeout = '120s'");
  const report = createScenarioReport('0214', { query: q, restore: () => owner() });
  await detectConfiguration();
  setStage('catalogue');
  await verifyCatalogue(report);
  setStage('behaviour');
  await verifyBehaviour(report);
  setStage('committed');
  await verifyCommitted(report);
  report.print();
  console.log(`0214 EVIDENCE ${JSON.stringify(evidence)}`);
  report.assertAllPassed();
}, () => rt.client.end().catch(() => undefined));
