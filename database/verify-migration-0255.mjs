// Real-PostgreSQL verifier for migration 0255 (INTEL-SEMANTIC-REVIEW-01, ARC 1 Final Corrective Round, B-4: sensitive
// inference in STORAGE and USE). Synthetic data only: no provider is called, and the only "sensitive" words here are
// synthetic fixture sentences. The detector itself is the API's (cognition/sensitive-inference.ts, Jest); this verifier
// proves that an exclusion the re-evaluation job records binds every reader through the one read fence, and nothing else.
//
//   C0  catalogue: the exclusions table default-deny (RLS, owner postgres, no application-role privilege), its foreign keys
//       cascade with the account, the Reading and the topic, it is registered for the account erasure; the two server
//       functions SECURITY DEFINER, search_path '', service_role only; the three live definitions carry 0255's ONE marked
//       edit and every earlier edit; current_thread_names_v1 still inlinable; neither server function reads a mode
//   R1  READING: the review reader returns each stored Reading's texts and ONLY its supporting Memories' contents; recording
//       an exclusion bars exactly that Reading - reading_barred_v1, barred_ids_v1, the READING read filter (every reply door,
//       retrieval and the owner's view read through them) - while a stated one and an ordinary one stay; the review
//       reader no longer offers it; a repeat is a no-op
//   T1  THREAD_NAME: the review reader returns ANDEEL's name and the PERSON's units of the establishing conversation (not
//       ANDEEL's); recording the exclusion removes the name from the current-names relation and from the reply's topic
//       names (the topic itself stays in force and unnamed by ANDEEL); another topic keeps its name
//   D1  DEFAULT-DENY: another person's ids and unknown ids are skipped (nothing recorded, nothing revealed); invalid input
//       refused; an unknown category refused by the table; no application role other than service_role executes them
//   N1  NEGATIVE CONTROL (the Reading bar): reading_barred_v1 without 0255's marked line -> the excluded Reading is no longer
//       barred and the read filter supplies it again
//   N2  NEGATIVE CONTROL (the barred ids): barred_ids_v1 without 0255's marked line -> the excluded Reading leaves the set
//   N3  NEGATIVE CONTROL (the name): current_thread_names_v1 without 0255's exclusion -> the excluded name is read again
//   E1  the account erasure removes every exclusion with the person (the Reading and topic keys cascade too: C0); nothing remains
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import process from 'node:process';
import pg from 'pg';
import { createScenarioReport } from './verifier-scenarios.mjs';
import { runVerifier } from './public-runtime-verifier-support.mjs';
import { reverse0259, setBasedBar0259Applied } from './isr-01-0259-anchor.mjs';

const a = new pg.Client({ connectionString: process.env.DATABASE_URL });
const q = (sql, v = []) => a.query(sql, v);
const rows = async (sql, v = []) => (await q(sql, v)).rows;
const one = async (sql, v = []) => (await rows(sql, v))[0];
const committedUsers = [];
const MARK = 'ISR-01 0255 B-4';
const RULE = 'isr01-sensitive-inference-v1';
const READER = 'public.server_read_sensitive_inference_review_v1(uuid,text,uuid,integer)';
const RECORDER = 'public.server_record_sensitive_inference_exclusions_v1(uuid,jsonb,text)';
const READING_BARRED = 'cognition_private.reading_barred_v1(uuid,uuid)';
const BARRED_IDS = 'cognition_private.barred_ids_v1(uuid,text)';
const NAMES = 'cognition_private.current_thread_names_v1()';

// ------------------------------------------------------------------------------------------------------------ helpers
async function server(sql, v = []) {
  await q('SET ROLE service_role');
  try { return (await q(sql, v)).rows; } finally { await q('RESET ROLE').catch(() => undefined); }
}
async function replica(work) {
  await q('BEGIN');
  await q("SET LOCAL session_replication_role = 'replica'");
  try { await work(); await q('COMMIT'); } catch (e) { await q('ROLLBACK'); throw e; }
}
const sorted = (...ids) => [...ids].sort();
const review = async (u, kind) => server(`SELECT subject_id, formed_texts, person_words FROM ${READER.replace(/\(.*$/u, '')}($1, $2, NULL, 100)`, [u, kind]);
const exclude = async (u, items) => (await server(`SELECT subject_kind, subject_id FROM ${RECORDER.replace(/\(.*$/u, '')}($1, $2::jsonb, $3)`,
  [u, JSON.stringify(items), RULE])).map((r) => `${r.subject_kind}:${r.subject_id}`);
const barred = async (u, h) => (await one(`SELECT ${READING_BARRED.replace(/\(.*$/u, '')}($1, $2) AS b`, [u, h])).b;
const barredIds = async (u) => (await rows(`SELECT unnest(${BARRED_IDS.replace(/\(.*$/u, '')}($1, 'READING')) AS id`, [u])).map((r) => r.id).sort();
const readFilter = async (u, ids) => (await server('SELECT subject_id FROM public.server_cognition_read_filter_v1($1, $2, $3)', [u, 'READING', ids]))
  .map((r) => r.subject_id).sort();
const currentName = async (u, t) => (await one('SELECT name_text FROM cognition_private.current_thread_names_v1() WHERE user_id = $1 AND thread_id = $2', [u, t]))?.name_text ?? null;
const topicNames = async (u) => Object.fromEntries((await rows('SELECT thread_id, name FROM andeel_reply_intent_private.topic_names_v1($1)', [u])).map((r) => [r.thread_id, r.name]));
/** A function rewritten from its live definition inside the caller's open transaction (rolled back by the caller). */
async function rewrite(fn, mutate) {
  const def = (await one('SELECT pg_get_functiondef($1::regprocedure) AS d', [fn])).d.replace(/\r\n/gu, '\n');
  const weakened = mutate(def);
  assert.notEqual(weakened, def, `the weakening of ${fn} matched nothing, so nothing would be proven`);
  await q(weakened);
}
const withoutMarkedLine = (def) => def.split('\n').filter((l) => !l.includes(MARK)).join('\n');

// ------------------------------------------------------------------------------------------------------------ fixtures
async function person() {
  const id = randomUUID();
  await q('INSERT INTO auth.users(id) VALUES ($1)', [id]);
  committedUsers.push(id);
  return id;
}
async function memory(u, content) {
  const id = randomUUID();
  await q(`INSERT INTO public.memories (id, user_id, scope, type, content, source, confidence, importance, status)
           VALUES ($1, $2, 'USER', 'PERSONAL_FACT', $3, 'USER_STATED', 0.9, 0.5, 'ACTIVE')`, [id, u, content]);
  return id;
}
async function reading(u, statement, supporting, { assumptions = [], contradicting = [] } = {}) {
  const id = randomUUID();
  await replica(() => q(`INSERT INTO public.hypotheses (id, user_id, statement, type, domain, scope, origin, status, supporting_evidence_ids,
             contradicting_evidence_ids, assumptions)
           VALUES ($1, $2, $3, 'BEHAVIORAL', 'GENERAL', 'PERSONAL', 'SYSTEM_GENERATED', 'CANDIDATE', $4, $5, $6)`,
  [id, u, statement, supporting.map((m) => `memory:${m}`), contradicting.map((m) => `memory:${m}`), assumptions]));
  return id;
}
/** A topic ANDEEL named, established in one conversation holding the given units ([role, text] in order). */
async function topic(u, name, units) {
  const [id, s, focus, handle, turn, batch] = [randomUUID(), randomUUID(), randomUUID(), randomUUID(), randomUUID(), randomUUID()];
  const unitIds = units.map(() => randomUUID());
  await replica(async () => {
    await q("INSERT INTO public.conversation_sessions (id, user_id, status, channel) VALUES ($1, $2, 'ACTIVE', 'TEXT')", [s, u]);
    await q("INSERT INTO public.conversation_turns (id, session_id, user_id, role, status, content) VALUES ($1, $2, $3, 'USER', 'COMPLETED', 'x')", [turn, s, u]);
    await q(`INSERT INTO public.conversation_unit_commit_batches (id, user_id, session_id, source_turn_id, canonical_fingerprint, source_content_sha256,
               unit_count, evaluator_version, policy_version, segmentation_provider, segmentation_model, segmentation_prompt_version)
             VALUES ($1, $2, $3, $4, sha256($5::bytea), sha256($5::bytea), $6, 'v1', 'v1', 'PROBE', 'probe', 'v1')`,
    [batch, u, s, turn, Buffer.from(`${s}:${turn}`), units.length]);
    for (const [i, [role, text]] of units.entries()) {
      await q(`INSERT INTO public.conversation_units (id, user_id, session_id, source_turn_id, commit_batch_id, source_role, speaker_state, source_modality,
                 ordinal_within_turn, source_span_start, source_span_end, committed_text, source_content_sha256, session_position)
               VALUES ($1, $2, $3, $4, $5, $6, 'RESOLVED', 'TEXT', $7, 0, length($8::text), $8, sha256(convert_to($8, 'UTF8')), $9)`,
      [unitIds[i], u, s, turn, batch, role, i, text, i + 1]);
    }
    await q(`INSERT INTO public.conversation_emerging_focuses (id, user_id, session_id, grounding_handle_id, started_cu_id, started_sp, started_event_sequence)
             VALUES ($1, $2, $3, $4, $5, 1, 1)`, [focus, u, s, handle, unitIds[0]]);
    await q(`INSERT INTO public.conversation_threads (id, user_id, grounding_emerging_focus_id, established_session_id, established_cu_id, established_sp,
               established_event_sequence, establishment_path) VALUES ($1, $2, $3, $4, $5, 1, 2, 'TE-01')`, [id, u, focus, s, unitIds[0]]);
    await q("INSERT INTO public.conversation_thread_semantic_names (thread_id, user_id, name_text, prompt_version) VALUES ($1, $2, $3, 'probe-v1')", [id, u, name]);
  });
  return id;
}

// ------------------------------------------------------------------------------------------------------------ scenarios
async function catalogue(report) {
  await report.section('C0 catalogue: default-deny table, cascading keys, registered; service_role-only functions; the marked edits and every earlier edit', async () => {
    const t = await one(`SELECT c.relrowsecurity rls, pg_get_userbyid(c.relowner) o,
        has_table_privilege('service_role', c.oid, 'SELECT,INSERT,UPDATE,DELETE') s, has_table_privilege('authenticated', c.oid, 'SELECT,INSERT,UPDATE,DELETE') au,
        has_table_privilege('anon', c.oid, 'SELECT,INSERT,UPDATE,DELETE') an FROM pg_class c WHERE c.oid = 'cognition_private.sensitive_inference_exclusions'::regclass`);
    assert.deepEqual(t, { rls: true, o: 'postgres', s: false, au: false, an: false });
    assert.deepEqual(await rows(`SELECT confrelid::regclass::text r, confdeltype d FROM pg_constraint
        WHERE conrelid = 'cognition_private.sensitive_inference_exclusions'::regclass AND contype = 'f' ORDER BY 1`),
    [{ r: 'conversation_threads', d: 'c' }, { r: 'hypotheses', d: 'c' }, { r: 'users', d: 'c' }], 'every key cascades');
    assert.equal((await one("SELECT coverage FROM account_erasure_private.coverage_registry WHERE relation = 'cognition_private.sensitive_inference_exclusions'")).coverage, 'ACCOUNT_CASCADE');
    assert.deepEqual(await rows("SELECT column_name FROM information_schema.columns WHERE table_schema = 'cognition_private' AND table_name = 'sensitive_inference_exclusions' AND data_type = 'text' ORDER BY 1"),
      [{ column_name: 'rule_version' }, { column_name: 'subject_kind' }], 'no free-text column: codes and a version only');
    for (const f of [READER, RECORDER]) {
      const r = await one(`SELECT p.prosecdef d, pg_get_userbyid(p.proowner) o, has_function_privilege('service_role', p.oid, 'EXECUTE') s,
        has_function_privilege('authenticated', p.oid, 'EXECUTE') au, has_function_privilege('anon', p.oid, 'EXECUTE') an,
        array_to_string(p.proconfig, ',') cfg, p.prosrc ~ 'activation_modes|server_activation_mode_v1' mode FROM pg_proc p WHERE p.oid = $1::regprocedure`, [f]);
      assert.deepEqual(r, { d: true, o: 'postgres', s: true, au: false, an: false, cfg: 'search_path=""', mode: false }, f);
    }
    assert.deepEqual(await rows(`SELECT p.oid::regprocedure::text f FROM pg_proc p WHERE p.pronamespace = 'cognition_private'::regnamespace
      AND (has_function_privilege('service_role', p.oid, 'EXECUTE') OR has_function_privilege('authenticated', p.oid, 'EXECUTE')
           OR has_function_privilege('anon', p.oid, 'EXECUTE'))`), [], 'no application role executes a cognition_private internal');
    const earlier = { [READING_BARRED]: ['ISR-01 0249 DEC-11', 'suppression_marks', 'subject_barred_v1'],
      [BARRED_IDS]: ['ISR-01 0249 DEC-11', 'erasure_run_subjects', 'suppression_marks'], [NAMES]: ['name_revision_at_v1(t.user_id, t.id, NULL, NULL)', 'coalesce(v.name_text, n.name_text)'] };
    // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 Final Corrective Round (B-1, 2026-12-15; a declared re-anchor): once 0259
    // is applied the two Reading primitives are defined over the set-based relation barred_set_v1, which carries 0255's
    // marked comment once (its branch); each primitive's body before 0259 (the live body with exactly 0259's counted edit
    // undone) is checked as before.
    const setBased = await setBasedBar0259Applied(rows);
    if (setBased) {
      const set = (await one("SELECT prosrc FROM pg_proc WHERE oid = 'cognition_private.barred_set_v1(uuid)'::regprocedure")).prosrc;
      assert.equal(set.split(MARK).length - 1, 1, 'barred_set_v1: exactly one 0255 branch');
      assert.ok(set.includes("FROM cognition_private.sensitive_inference_exclusions x WHERE x.user_id = p_user_id AND x.subject_kind = 'READING'"), 'barred_set_v1: the excluded Readings');
    }
    for (const [fn, marks] of Object.entries(earlier)) {
      const live = (await one('SELECT prosrc FROM pg_proc WHERE oid = $1::regprocedure', [fn])).prosrc;
      const src = setBased && fn !== NAMES ? reverse0259(live.replace(/\r\n/gu, '\n'), fn) : live;
      assert.equal(src.split(MARK).length - 1, 1, `${fn}: exactly one 0255 edit`);
      for (const m of marks) assert.ok(src.includes(m), `${fn}: keeps ${m}`);
    }
    const inl = await one(`SELECT p.prosecdef d, p.proconfig IS NULL c, p.provolatile v, l.lanname l FROM pg_proc p JOIN pg_language l ON l.oid = p.prolang
      WHERE p.oid = $1::regprocedure`, [NAMES]);
    assert.deepEqual(inl, { d: false, c: true, v: 's', l: 'sql' }, 'the current-names relation stays inlinable');
  });
}

async function readings(report, w) {
  await report.section('R1 READING: the review page; an exclusion bars exactly that Reading on every fence; stated and ordinary Readings stay', async () => {
    const weighed = (await one('SELECT prosrc FROM pg_proc WHERE oid = $1::regprocedure', [READER])).prosrc.includes('h.contradicting_evidence_ids');
    const page = (await review(w.u, 'READING')).map((r) => ({ ...r, person_words: [...r.person_words].sort() }));
    const byId = Object.fromEntries(page.map((r) => [r.subject_id, r]));
    assert.deepEqual(Object.keys(byId).sort(), sorted(w.inferred, w.stated, w.ordinary));
    assert.deepEqual(byId[w.inferred], { subject_id: w.inferred, formed_texts: ['The person may be depressed.', 'Low mood lasts weeks.'],
      // RE-ANCHORED by 0322 (Protection & Memory Control, declared; was: only what supports it): the check hears what formation hears, what was said against it too.
      person_words: ['I am tired all the time.', ...(weighed ? ['synthetic contradicting memory'] : [])] }, 'the Reading\'s texts and its own Memories');
    assert.deepEqual(await readFilter(w.u, [w.inferred, w.stated, w.ordinary]), sorted(w.inferred, w.stated, w.ordinary), 'before: all three readable');
    assert.deepEqual(await exclude(w.u, [{ kind: 'READING', id: w.inferred, categories: ['HEALTH'] }]), [`READING:${w.inferred}`]);
    assert.deepEqual(await exclude(w.u, [{ kind: 'READING', id: w.inferred, categories: ['HEALTH'] }]), [], 'a repeat is a no-op');
    assert.equal(await barred(w.u, w.inferred), true, 'reading_barred_v1');
    assert.equal(await barred(w.u, w.stated), false);
    assert.equal(await barred(w.u, w.ordinary), false);
    assert.deepEqual(await barredIds(w.u), [w.inferred], 'barred_ids_v1');
    assert.deepEqual(await readFilter(w.u, [w.inferred, w.stated, w.ordinary]), sorted(w.stated, w.ordinary), 'the READING read filter');
    assert.deepEqual((await review(w.u, 'READING')).map((r) => r.subject_id).sort(), sorted(w.stated, w.ordinary), 'not offered for review again');
    assert.deepEqual(await rows(`SELECT subject_kind, subject_id, hypothesis_id, thread_id, rule_version, categories FROM cognition_private.sensitive_inference_exclusions WHERE user_id = $1`, [w.u]),
      [{ subject_kind: 'READING', subject_id: w.inferred, hypothesis_id: w.inferred, thread_id: null, rule_version: RULE, categories: ['HEALTH'] }]);
    assert.ok(await one('SELECT 1 AS x FROM public.hypotheses WHERE id = $1', [w.inferred]), 'nothing is deleted or rewritten');
  });
}

async function names(report, w) {
  await report.section('T1 THREAD_NAME: the review page holds the person\'s words only; an exclusion removes the name from every current reader', async () => {
    const page = await review(w.u, 'THREAD_NAME');
    const byId = Object.fromEntries(page.map((r) => [r.subject_id, r]));
    assert.deepEqual(byId[w.sensitiveTopic], { subject_id: w.sensitiveTopic, formed_texts: ['synthetic name: depression at work'],
      person_words: ['work wears me out', 'every evening I am exhausted'] }, 'ANDEEL\'s name and the PERSON\'s units, in order (never ANDEEL\'s)');
    assert.equal(await currentName(w.u, w.sensitiveTopic), 'synthetic name: depression at work');
    assert.deepEqual(await exclude(w.u, [{ kind: 'THREAD_NAME', id: w.sensitiveTopic, categories: ['HEALTH'] }]), [`THREAD_NAME:${w.sensitiveTopic}`]);
    assert.equal(await currentName(w.u, w.sensitiveTopic), null, 'the current-names relation');
    assert.equal(await currentName(w.u, w.plainTopic), 'synthetic name: the job search', 'another topic keeps its name');
    const topics = await topicNames(w.u);
    assert.ok(w.sensitiveTopic in topics, 'the topic itself stays in force');
    assert.equal(topics[w.sensitiveTopic], null, 'the reply\'s topic names: ANDEEL\'s name is not read');
    assert.equal(topics[w.plainTopic], 'synthetic name: the job search');
    assert.ok(!(await review(w.u, 'THREAD_NAME')).some((r) => r.subject_id === w.sensitiveTopic), 'not offered for review again');
  });
}

async function denial(report, w) {
  await report.section('D1 DEFAULT-DENY: foreign and unknown ids skipped; invalid input refused; no application role but service_role', async () => {
    const other = await person();
    const foreign = await reading(other, 'synthetic foreign reading', []);
    assert.deepEqual(await exclude(w.u, [{ kind: 'READING', id: foreign, categories: ['HEALTH'] }, { kind: 'READING', id: randomUUID(), categories: ['HEALTH'] },
      { kind: 'THREAD_NAME', id: randomUUID(), categories: ['HEALTH'] }]), [], 'nothing recorded, nothing revealed');
    assert.equal(await barred(other, foreign), false);
    assert.deepEqual(await review(other, 'THREAD_NAME'), []);
    for (const [args, label] of [[[w.u, '[]', 'bad version!'], 'version'], [[w.u, '{}', RULE], 'not an array'], [[null, '[]', RULE], 'no person'],
      [[w.u, JSON.stringify(Array.from({ length: 501 }, () => ({ kind: 'READING', id: randomUUID(), categories: ['HEALTH'] }))), RULE], 'over 500']]) {
      await assert.rejects(server('SELECT * FROM public.server_record_sensitive_inference_exclusions_v1($1, $2::jsonb, $3)', args), (e) => e.code === '22023', label);
    }
    await assert.rejects(server('SELECT * FROM public.server_read_sensitive_inference_review_v1($1, $2, NULL, 10)', [w.u, 'MEMORY']), (e) => e.code === '22023');
    await assert.rejects(exclude(w.u, [{ kind: 'READING', id: w.ordinary, categories: ['WEATHER'] }]), (e) => e.code === '23514', 'an unknown category');
    for (const role of ['authenticated', 'anon']) {
      await q(`SET ROLE ${role}`);
      try {
        await assert.rejects(q('SELECT * FROM public.server_read_sensitive_inference_review_v1($1, $2, NULL, 10)', [w.u, 'READING']), (e) => e.code === '42501', role);
      } finally { await q('RESET ROLE'); }
    }
  });
}

async function controls(report, w) {
  for (const [name, fn, mutate, check] of [
    ['N1 NEGATIVE CONTROL (the Reading bar): reading_barred_v1 without 0255\'s line - the excluded Reading is readable again', READING_BARRED, withoutMarkedLine,
      async () => { assert.equal(await barred(w.u, w.inferred), false); assert.ok((await readFilter(w.u, [w.inferred])).includes(w.inferred)); }],
    ['N2 NEGATIVE CONTROL (the barred ids): barred_ids_v1 without 0255\'s line - the excluded Reading leaves the set', BARRED_IDS, withoutMarkedLine,
      async () => assert.ok(!(await barredIds(w.u)).includes(w.inferred))],
    ['N3 NEGATIVE CONTROL (the name): current_thread_names_v1 without 0255\'s exclusion - the excluded name is read again', NAMES,
      (def) => def.replace(/\n {5}AND NOT EXISTS \(SELECT 1 FROM cognition_private\.sensitive_inference_exclusions x[^\n]*\n[^\n]*\n/u, '\n'),
      async () => assert.equal(await currentName(w.u, w.sensitiveTopic), 'synthetic name: depression at work')],
  ]) {
    await report.section(name, async () => {
      await q('BEGIN');
      try {
        // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 Final Corrective Round (B-1, 2026-12-15; a declared re-anchor): once
        // 0259 is applied 0255's Reading line lives once, in barred_set_v1, which both primitives and the read filter read;
        // the same weakening removes it there.
        await rewrite(fn !== NAMES && await setBasedBar0259Applied(rows) ? 'cognition_private.barred_set_v1(uuid)' : fn, mutate);
        await check();
      } finally { await q('ROLLBACK'); }
      // The real definition is back: the item is excluded again.
      assert.equal(await barred(w.u, w.inferred), true);
      assert.equal(await currentName(w.u, w.sensitiveTopic), null);
    });
  }
}

async function cascade(report, w) {
  await report.section('E1 the account erasure removes every exclusion with the person (every key cascades: C0); nothing remains', async () => {
    assert.equal(Number((await one('SELECT count(*) n FROM cognition_private.sensitive_inference_exclusions WHERE user_id = $1', [w.u])).n), 2, 'before: two exclusions');
    await erase();
  });
}

async function erase(label = 'E1') {
  for (const u of committedUsers.splice(0)) {
    const [del] = await rows(`INSERT INTO personal_data_private.account_deletions (user_id, command_id, status, requested_at, final_at)
        VALUES ($1, gen_random_uuid(), 'SCHEDULED', clock_timestamp() - interval '8 days', clock_timestamp() - interval '1 day') RETURNING id`, [u]);
    const [{ outcome }] = await server('SELECT public.server_erase_account_v1($1) AS outcome', [del.id]);
    assert.equal(outcome, 'ERASED', `${label}: the account is erased`);
    assert.equal(Number((await one('SELECT count(*) n FROM cognition_private.sensitive_inference_exclusions WHERE user_id = $1', [u])).n), 0, `${label}: no exclusion remains`);
    await q('BEGIN');
    await q("SET LOCAL session_replication_role = 'replica'");
    await q('DELETE FROM personal_data_private.account_deletions WHERE user_id = $1', [u]);
    await q('DELETE FROM auth.users WHERE id = $1', [u]);
    await q('COMMIT');
  }
}

runVerifier('0255', async (setStage) => {
  await a.connect();
  await q("SET lock_timeout = '20s'");
  await q("SET statement_timeout = '120s'");
  assert.equal(Number((await one('SELECT count(*) n FROM cognition_private.consent_texts')).n), 0, 'the verifier runs on a database whose catalogue is empty');
  const report = createScenarioReport('0255', { query: q, restore: async () => { await q('RESET ROLE').catch(() => undefined); } });
  setStage('catalogue'); await catalogue(report);
  setStage('fixture');
  const u = await person();
  const tired = await memory(u, 'I am tired all the time.');
  const diabetes = await memory(u, 'I have diabetes.');
  const sleep = await memory(u, 'I scroll until 2 am.');
  const contradicting = await memory(u, 'synthetic contradicting memory');
  const w = {
    u,
    inferred: await reading(u, 'The person may be depressed.', [tired], { assumptions: ['Low mood lasts weeks.'], contradicting: [contradicting] }),
    stated: await reading(u, 'Diabetes may explain the afternoon slump.', [diabetes]),
    ordinary: await reading(u, 'Late screens may delay sleep.', [sleep]),
    sensitiveTopic: await topic(u, 'synthetic name: depression at work', [['USER', 'work wears me out'], ['ASSISTANT', 'synthetic assistant unit'], ['USER', 'every evening I am exhausted']]),
    plainTopic: await topic(u, 'synthetic name: the job search', [['USER', 'I am looking for a job']]),
  };
  setStage('readings'); await readings(report, w);
  setStage('names'); await names(report, w);
  setStage('denial'); await denial(report, w);
  setStage('controls'); await controls(report, w);
  setStage('cascade'); await cascade(report, w);
  report.print();
  report.assertAllPassed();
}, async () => {
  try {
    await q('ROLLBACK').catch(() => undefined);
    await erase('cleanup');
  } finally {
    await a.end().catch(() => undefined);
  }
});
