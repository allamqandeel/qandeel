// Real-PostgreSQL verifier for migration 0258 (INTEL-SEMANTIC-REVIEW-01, ARC 1 Stage 1 Final Corrective Round: B-3 / DEC-18
// provider binding, DEC-17 erase-now without prior consent, DEC-19 resume needs the current version) and for the operator
// installer's providers (database/install-cognitive-consent-text.mjs). Synthetic data only: no provider is called and no text
// of any real conversation exists in this file. The APPROVED consent text is installed here, on this throw-away database
// only, and removed again before the verifier ends; synthetic versions are installed inside rolled-back transactions.
//
//   C0  catalogue: the two server functions are service_role's only (definer, postgres-owned, pinned search_path); no
//       cognition_private internal is executable by an application role; every version carries its providers (NOT NULL,
//       CHECK); the catalogue is EMPTY
//   P1  the providers of a version: 0235's three-argument install records the contract's {OPENAI} (T-6); v2 records the
//       providers it is given (sorted, distinct); none, NULL or an unknown provider is refused; the providers are as
//       immutable as the words (only the retirement as current is an update)
//   P2  the installer installs COGNITIVE_ANALYSIS_V1 with {OPENAI} (the provider its approved text names) and refuses the same
//       version installed with any other providers
//   B1  the consent IN FORCE covers a provider (B-3): the transition covers OpenAI only; NOT_GRANTED and WITHDRAWN cover
//       nothing; GRANTED / PAUSED / VERSION_NOT_CURRENT cover their own version's providers; an unknown person nothing
//   B2  a PROVIDER CHANGE is mechanical: with V1 (OpenAI) granted, DeepSeek is refused for everyone; installing V2 naming
//       DeepSeek covers nobody until the person grants V2 - and then OpenAI is no longer covered for them
//   R1  DEC-19: paused, then a newer version is current: resume is refused (VERSION_NOT_CURRENT; no state, epoch or event
//       change); granting the current version resumes under it (GRANTED_CURRENT, analysis permitted); with no newer version
//       resume is unchanged (RESUMED)
//   X1  DEC-17 in the transition (no text): a never-granted person's knowledge is erased now through 0237 (the topic, the
//       Reading, the analysis Memory; kept: the account, the evidence, the explicit Memory); the act ERASE, no withdrawal;
//       still GATE_NOT_INSTALLED and analysed; the epoch advanced (an earlier write is discarded); view v2: held -> not held,
//       the request ERASED
//   X2  DEC-17 with a text installed, NOT_GRANTED: the same; still NOT_GRANTED and still asked
//   X3  DEC-04 immediate exclusion without the worker's cycle: with the in-command pass removed, every subject of the closure
//       is barred at the commit (suppression marks, reason CONSENT_ERASURE); the worker then completes the run
//   X4  the same command again: the same run; a command id spent on another act: COMMAND_CONFLICT, nothing happens; a
//       later request with nothing held: ERASED at once
//   X5  a request run is never re-judged: a PENDING request run (no withdrawal) is expanded and erased by 0237's pass
//   N1  NEGATIVE CONTROL: without the guard's providers clause a version's providers could be rewritten at retirement
//   N2  NEGATIVE CONTROL: without the state rule a NOT_GRANTED person would be covered (data would go out unconsented)
//   N3  NEGATIVE CONTROL: without the DEC-19 clause the resume "succeeds" and the person sits VERSION_NOT_CURRENT
//   N4  NEGATIVE CONTROL: without the DEC-17 route the never-granted person's request erases nothing (0250's gap)
//   N5  NEGATIVE CONTROL: without the marks (and without the pass) nothing is barred at the commit
//   N6  NEGATIVE CONTROL: without the erase_run_v1 clause a request run is CANCELLED by 0237's withdrawal re-judgement
//   E1  the account erasure removes the request runs and heads with everything else; nothing remains
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import process from 'node:process';
import pg from 'pg';
import { createScenarioReport } from './verifier-scenarios.mjs';
import { runVerifier } from './public-runtime-verifier-support.mjs';
import { ConsentInstallRefused, installCognitiveConsentTextV1 } from './install-cognitive-consent-text.mjs';

const URL_ = process.env.DATABASE_URL;
const a = new pg.Client({ connectionString: URL_ });
const q = (sql, v = []) => a.query(sql, v);
const rows = async (sql, v = []) => (await a.query(sql, v)).rows;
const one = async (sql, v = []) => (await rows(sql, v))[0];
const committedUsers = [];
const V1 = 'COGNITIVE_ANALYSIS_V1';
const V2 = 'COGNITIVE_ANALYSIS_V2';
const SERVER = ['server_cognitive_provider_covered_v1(uuid,text)', 'server_cognitive_consent_view_v2(uuid)'];
let installed = false;

async function server(sql, v = []) {
  await q('SET ROLE service_role');
  try { return (await q(sql, v)).rows; } finally { await q('RESET ROLE').catch(() => undefined); }
}
const count = async (sql, v = []) => Number((await one(`SELECT (${sql}) AS n`, v)).n);
const has = async (rel, id, col = 'id') => (await count(`SELECT count(*) FROM ${rel} WHERE ${col} = $1`, [id])) > 0;
const view2 = async (u) => (await server('SELECT * FROM public.server_cognitive_consent_view_v2($1)', [u]))[0];
const covered = async (u, p) => (await server('SELECT public.server_cognitive_provider_covered_v1($1, $2) AS c', [u, p]))[0].c;
const coverage = async (u) => ({ OPENAI: await covered(u, 'OPENAI'), DEEPSEEK: await covered(u, 'DEEPSEEK') });
const eraseNow = async (u, command = randomUUID()) => (await server('SELECT * FROM public.server_erase_cognitive_understanding_now_v1($1, $2)', [u, command]))[0];
const act = async (fn, u, extra = [], command = randomUUID()) =>
  (await server(`SELECT * FROM public.${fn}($1, $2${extra.map((_, i) => `, $${i + 3}`).join('')})`, [u, command, ...extra]))[0];
const grant = async (u, version = V1) => (await act('server_grant_cognitive_consent_v1', u, [version])).outcome;
const pause = async (u) => (await act('server_pause_cognitive_analysis_v1', u)).outcome;
const resume = async (u) => (await act('server_resume_cognitive_analysis_v1', u)).outcome;
const head = (u) => one('SELECT consent_state, consent_version, epoch, withdrawn_at FROM cognition_private.consent_heads WHERE user_id = $1', [u]);
const events = (u, kind) => count(`SELECT count(*) FROM cognition_private.consent_events WHERE user_id = $1${kind ? ' AND act = $2' : ''}`, kind ? [u, kind] : [u]);
const installSynthetic = (version, providers) =>
  q('SELECT * FROM cognition_private.install_consent_text_v2($1, $2, $3, $4::text[])', [version, `نص اصطناعي ${version}`, `synthetic ${version}`, providers]);
async function replica(work) {
  await q('BEGIN');
  await q("SET LOCAL session_replication_role = 'replica'");
  try { await work(); await q('COMMIT'); } catch (e) { await q('ROLLBACK'); throw e; }
}
/** Run `work` in a transaction that is always rolled back (in-place disablements and synthetic versions live and die in it). */
async function rolledBack(work) {
  await q('BEGIN');
  try { return await work(); } finally { await q('ROLLBACK'); }
}
/** Replace a function's body in the open transaction; refuses a transform that changed nothing (a probe must bite). */
async function disable(fn, from, to) {
  const def = (await one('SELECT pg_get_functiondef($1::regprocedure) d', [fn])).d;
  const next = def.split(from).join(to);
  assert.notEqual(next, def, `the disablement of ${fn} must change its body`);
  await q(next);
}

// ------------------------------------------------------------------------------------------------------------ the fixtures
// (verify-migration-0250.mjs's fixtures, unchanged: the layers 0237's consent erasure covers and keeps.)
async function person() {
  const id = randomUUID();
  await q('INSERT INTO auth.users(id) VALUES ($1)', [id]);
  committedUsers.push(id);
  return id;
}
async function newSession(u) {
  const id = randomUUID();
  await q("INSERT INTO public.conversation_sessions (id, user_id, status, channel) VALUES ($1, $2, 'ACTIVE', 'TEXT')", [id, u]);
  return id;
}
async function units(u, s, roles) {
  let sp = Number((await one('SELECT coalesce((SELECT current_sp FROM public.session_semantic_clocks WHERE session_id = $1), 0) AS sp', [s])).sp);
  const out = [];
  for (const role of roles) {
    const [turn, batch, unit] = [randomUUID(), randomUUID(), randomUUID()];
    sp += 1;
    await q("INSERT INTO public.conversation_turns (id, session_id, user_id, role, status, content) VALUES ($1, $2, $3, $4, 'COMPLETED', 'x')", [turn, s, u, role]);
    await q(`INSERT INTO public.conversation_unit_commit_batches (id, user_id, session_id, source_turn_id, canonical_fingerprint, source_content_sha256,
               unit_count, evaluator_version, policy_version, segmentation_provider, segmentation_model, segmentation_prompt_version)
             VALUES ($1, $2, $3, $4, sha256($5::bytea), sha256($5::bytea), 1, 'v1', 'v1', 'PROBE', 'probe', 'v1')`, [batch, u, s, turn, Buffer.from(`${s}:${turn}`)]);
    await q(`INSERT INTO public.conversation_units (id, user_id, session_id, source_turn_id, commit_batch_id, source_role, speaker_state, source_modality,
               ordinal_within_turn, source_span_start, source_span_end, committed_text, source_content_sha256, session_position)
             VALUES ($1, $2, $3, $4, $5, $6, 'RESOLVED', 'TEXT', 0, 0, 1, 'x', sha256(convert_to('x', 'UTF8')), $7)`, [unit, u, s, turn, batch, role, sp]);
    out.push({ id: unit, sp, turn, s });
  }
  await q(`INSERT INTO public.session_semantic_clocks (session_id, user_id, current_sp) VALUES ($1, $2, $3)
           ON CONFLICT (session_id) DO UPDATE SET current_sp = excluded.current_sp`, [s, u, sp]);
  return out;
}
async function topic(u, s, unit) {
  const [id, focus, handle] = [randomUUID(), randomUUID(), randomUUID()];
  await replica(async () => {
    await q(`INSERT INTO public.conversation_emerging_focuses (id, user_id, session_id, grounding_handle_id, started_cu_id, started_sp, started_event_sequence)
             VALUES ($1, $2, $3, $4, $5, $6, 1)`, [focus, u, s, handle, unit.id, unit.sp]);
    await q(`INSERT INTO public.conversation_threads (id, user_id, grounding_emerging_focus_id, established_session_id, established_cu_id, established_sp,
               established_event_sequence, establishment_path) VALUES ($1, $2, $3, $4, $5, $6, 2, 'TE-01')`, [id, u, focus, s, unit.id, unit.sp]);
    await q(`INSERT INTO public.conversation_thread_homes (thread_id, home_anchor_id, user_id, address_scheme, placement_x, placement_y, placement_attempt,
               placement_base_x, placement_base_y, world_fingerprint, origin_fingerprint, placement_engine_version, established_session_id, established_cu_id,
               established_sp, established_event_sequence)
             VALUES ($1, gen_random_uuid(), $2, 'QANDEEL_OSDAP_V1', $6, 9, 0, $6, 9, decode(repeat('ab', 32), 'hex'), decode(repeat('cd', 32), 'hex'),
                     'canonical-home-placement-engine-v1', $3, $4, $5, 2)`, [id, u, s, unit.id, unit.sp, unit.sp]);
  });
  return { id, focus };
}
async function reading(u, s) {
  const id = randomUUID();
  await replica(() => q(`INSERT INTO public.hypotheses (id, user_id, statement, type, domain, scope, origin, status, supporting_evidence_ids)
           VALUES ($1, $2, 'synthetic fixture reading', 'BEHAVIORAL', 'GENERAL', $3, 'SYSTEM_GENERATED', 'CANDIDATE', '{}')`, [id, u, `CONVERSATION_SESSION:${s}`]));
  return id;
}
async function bind(u, s, thread, hypothesis, sp) {
  await replica(() => q(`INSERT INTO public.thread_reading_bindings (binding_id, user_id, session_id, thread_id, hypothesis_id, bound_sp, bound_event_sequence, world_version)
           VALUES (gen_random_uuid(), $1, $2, $3, $4, $5, 1, 1)`, [u, s, thread, hypothesis, sp]));
}
async function memory(u) {
  const id = randomUUID();
  await replica(() => q(`INSERT INTO public.memories (id, user_id, scope, type, content, source, confidence, importance, status)
           VALUES ($1, $2, 'USER', 'PERSONAL_FACT', 'synthetic fixture memory', 'USER_STATED', 0.9, 0.5, 'ACTIVE')`, [id, u]));
  return id;
}
async function remembered(u, s, turn, m) {
  await replica(() => q(`INSERT INTO public.memory_control_commands (id, user_id, session_id, source_turn_id, kind, outcome, result_memory_id)
           VALUES (gen_random_uuid(), $1, $2, $3, 'REMEMBER', 'REMEMBERED', $4)`, [u, s, turn, m]));
}
async function captured(u, s, turn) {
  const exec = randomUUID();
  await q(`INSERT INTO public.post_response_intelligence_executions (id, event_id, user_id, session_id, source_turn_id, event_version, state, current_stage)
           VALUES ($1, gen_random_uuid(), $2, $3, $4, '1.0', 'RUNNING', 'RECEIVED')`, [exec, u, s, turn]);
  const m = await memory(u);
  await replica(() => q(`INSERT INTO public.memory_subject_attributions (memory_id, user_id, subject, basis, execution_id)
           VALUES ($1, $2, 'SELF', 'MODEL_ASSISTED_CAPTURE', $3)`, [m, u, exec]));
  return m;
}
async function knowledgeOf(u) {
  const s = await newSession(u);
  const [ua, ub] = await units(u, s, ['USER', 'USER']);
  const t = await topic(u, s, ua);
  const r = await reading(u, s);
  await bind(u, s, t.id, r, ua.sp);
  const analysed = await captured(u, s, ua.turn);
  const explicit = await memory(u);
  await remembered(u, s, ub.turn, explicit);
  return { u, s, t, r, analysed, explicit };
}
const derived = async (k) => ({ topic: await has('public.conversation_threads', k.t.id), reading: await has('public.hypotheses', k.r), analysed: await has('public.memories', k.analysed) });
const keptOf = async (k) => ({
  account: await has('public.users', k.u), session: await has('public.conversation_sessions', k.s),
  units: await count('SELECT count(*) FROM public.conversation_units WHERE session_id = $1', [k.s]), explicit: await has('public.memories', k.explicit),
});
const barred = async (k) => ({
  topic: (await one("SELECT cognition_private.subject_barred_v1($1, 'THREAD', $2) b", [k.u, k.t.id])).b,
  reading: (await one("SELECT cognition_private.subject_barred_v1($1, 'READING', $2) b", [k.u, k.r])).b,
  analysed: (await one("SELECT cognition_private.subject_barred_v1($1, 'MEMORY', $2) b", [k.u, k.analysed])).b,
  focus: (await one("SELECT cognition_private.subject_barred_v1($1, 'EMERGING_FOCUS', $2) b", [k.u, k.t.focus])).b,
  explicit: (await one("SELECT cognition_private.subject_barred_v1($1, 'MEMORY', $2) b", [k.u, k.explicit])).b,
});
const ALL_DERIVED = { topic: true, reading: true, analysed: true };
const NONE_DERIVED = { topic: false, reading: false, analysed: false };
const KEPT = { account: true, session: true, units: 2, explicit: true };
const NOTHING_BARRED = { topic: false, reading: false, analysed: false, focus: false, explicit: false };
const CLOSURE_BARRED = { topic: true, reading: true, analysed: true, focus: true, explicit: false };

async function installApproved() {
  const r = await installCognitiveConsentTextV1(a);
  installed = true;
  return r;
}
async function removeTexts() {
  if (!installed) return;
  await replica(() => q("DELETE FROM cognition_private.consent_texts WHERE purpose = 'COGNITIVE_ANALYSIS'"));
  installed = false;
}
async function eraseAccounts(label) {
  for (const u of committedUsers.splice(0)) {
    const [del] = await rows(`INSERT INTO personal_data_private.account_deletions (user_id, command_id, status, requested_at, final_at)
        VALUES ($1, gen_random_uuid(), 'SCHEDULED', clock_timestamp() - interval '8 days', clock_timestamp() - interval '1 day') RETURNING id`, [u]);
    const [{ outcome }] = await server('SELECT public.server_erase_account_v1($1) AS outcome', [del.id]);
    assert.equal(outcome, 'ERASED', `${label}: the account is erased`);
    assert.equal(await count(`SELECT (SELECT count(*) FROM cognition_private.consent_heads WHERE user_id = $1)
      + (SELECT count(*) FROM cognition_private.erasure_runs WHERE user_id = $1) + (SELECT count(*) FROM cognition_private.consent_events WHERE user_id = $1)
      + (SELECT count(*) FROM cognition_private.suppression_marks WHERE user_id = $1)`, [u]), 0,
    `${label}: the head, the events, the marks and the runs leave with the account`);
  }
}

// ---------------------------------------------------------------------------------------------------------------- scenarios
async function catalogue(report) {
  await report.section('C0 catalogue: service_role-only definers; no internal executable; every version carries its providers; empty', async () => {
    for (const f of SERVER) {
      const r = await one(`SELECT p.prosecdef d, pg_get_userbyid(p.proowner) o, has_function_privilege('service_role', p.oid, 'EXECUTE') s,
        has_function_privilege('authenticated', p.oid, 'EXECUTE') au, has_function_privilege('anon', p.oid, 'EXECUTE') an,
        array_to_string(p.proconfig, ',') cfg FROM pg_proc p WHERE p.oid = $1::regprocedure`, [`public.${f}`]);
      assert.deepEqual(r, { d: true, o: 'postgres', s: true, au: false, an: false, cfg: 'search_path=""' }, f);
    }
    assert.deepEqual(await rows(`SELECT p.oid::regprocedure::text f FROM pg_proc p WHERE p.pronamespace = 'cognition_private'::regnamespace
      AND (has_function_privilege('service_role', p.oid, 'EXECUTE') OR has_function_privilege('authenticated', p.oid, 'EXECUTE')
           OR has_function_privilege('anon', p.oid, 'EXECUTE'))`), [], 'no application role executes a cognition_private internal (install v2 included)');
    const col = await one(`SELECT a.attnotnull nn, format_type(a.atttypid, a.atttypmod) t FROM pg_attribute a
      WHERE a.attrelid = 'cognition_private.consent_texts'::regclass AND a.attname = 'analysis_providers'`);
    assert.deepEqual(col, { nn: true, t: 'text[]' });
    assert.equal(await count('SELECT count(*) FROM cognition_private.consent_texts'), 0, 'the catalogue is EMPTY (nothing installed by the migration)');
  });
}

async function providers(report) {
  await report.section('P1 a version\'s providers: 0235\'s install = {OPENAI} (T-6); v2 as given; refusals; immutable but retirable', async () => {
    await rolledBack(async () => {
      await q("SELECT * FROM cognition_private.install_consent_text_v1('COGNITIVE_ANALYSIS_V7', 'نص', 'text')");
      assert.deepEqual((await one("SELECT analysis_providers p FROM cognition_private.consent_texts WHERE version = 'COGNITIVE_ANALYSIS_V7'")).p, ['OPENAI']);
      await installSynthetic('COGNITIVE_ANALYSIS_V8', ['OPENAI', 'DEEPSEEK', 'OPENAI']);
      assert.deepEqual((await one("SELECT analysis_providers p FROM cognition_private.consent_texts WHERE version = 'COGNITIVE_ANALYSIS_V8'")).p, ['DEEPSEEK', 'OPENAI'],
        'sorted and distinct');
      assert.deepEqual(await rows("SELECT version, is_current FROM cognition_private.consent_texts ORDER BY version"),
        [{ version: 'COGNITIVE_ANALYSIS_V7', is_current: false }, { version: 'COGNITIVE_ANALYSIS_V8', is_current: true }], 'the earlier version is retired');
      for (const [bad, code] of [[[], '23514'], [['ANTHROPIC'], '23514'], [['OPENAI', null], '23514'], [null, '22023']]) {
        await q('SAVEPOINT p');
        await assert.rejects(installSynthetic('COGNITIVE_ANALYSIS_V9', bad), (e) => e.code === code, JSON.stringify(bad));
        await q('ROLLBACK TO SAVEPOINT p');
      }
      await q('SAVEPOINT p');
      await assert.rejects(q("UPDATE cognition_private.consent_texts SET analysis_providers = ARRAY['DEEPSEEK'], is_current = false WHERE version = 'COGNITIVE_ANALYSIS_V8'"),
        /COGNITIVE_CONSENT_TEXT_IS_IMMUTABLE/u, 'the providers cannot change, not even at retirement');
      await q('ROLLBACK TO SAVEPOINT p');
      await q("UPDATE cognition_private.consent_texts SET is_current = false WHERE version = 'COGNITIVE_ANALYSIS_V8'");
    });
  });

  await report.section('P2 the installer installs COGNITIVE_ANALYSIS_V1 with {OPENAI}; the same version with other providers is refused', async () => {
    await rolledBack(async () => {
      await q("SELECT * FROM cognition_private.install_consent_text_v2($1, $2, $3, ARRAY['DEEPSEEK'])", [V1, ...(await approvedPair())]);
      await assert.rejects(installCognitiveConsentTextV1(a, { inTransaction: true }), ConsentInstallRefused, 'V1 recorded with DeepSeek is not the approved V1');
    });
    const r = await installApproved();
    assert.deepEqual([r.result, r.providers], ['INSTALLED', ['OPENAI']]);
    assert.deepEqual((await one('SELECT version, analysis_providers p FROM cognition_private.consent_texts WHERE is_current')), { version: V1, p: ['OPENAI'] });
    assert.equal((await installCognitiveConsentTextV1(a)).result, 'ALREADY_INSTALLED');
    await removeTexts();
  });
}
async function approvedPair() {
  const { approvedConsentTextV1 } = await import('./install-cognitive-consent-text.mjs');
  const t = approvedConsentTextV1();
  return [t.textAr, t.textEn];
}

async function binding(report) {
  await report.section('B1 the consent in force covers a provider: transition OpenAI only; NOT_GRANTED / WITHDRAWN nothing; granted / paused their version', async () => {
    const [t, ng, g, p, w] = [await person(), await person(), await person(), await person(), await person()];
    assert.deepEqual(await coverage(t), { OPENAI: true, DEEPSEEK: false }, 'the transition: the contract\'s provider (T-6), no other');
    assert.deepEqual(await coverage(randomUUID()), { OPENAI: false, DEEPSEEK: false }, 'an unknown person: nothing');
    await installApproved();
    for (const u of [g, p, w]) assert.equal(await grant(u), 'GRANTED');
    assert.equal(await pause(p), 'PAUSED');
    assert.equal((await act('server_withdraw_cognitive_consent_v1', w)).outcome, 'WITHDRAWN');
    assert.deepEqual(await coverage(ng), { OPENAI: false, DEEPSEEK: false }, 'NOT_GRANTED: no consent in force');
    assert.deepEqual(await coverage(t), { OPENAI: false, DEEPSEEK: false }, 'once a text is installed the transition is over');
    assert.deepEqual(await coverage(g), { OPENAI: true, DEEPSEEK: false }, 'GRANTED_CURRENT under V1: OpenAI only');
    assert.deepEqual(await coverage(p), { OPENAI: true, DEEPSEEK: false }, 'PAUSED under V1: its version\'s providers (the gate stops the analysis)');
    assert.deepEqual(await coverage(w), { OPENAI: false, DEEPSEEK: false }, 'WITHDRAWN: nothing');
    await removeTexts();
  });

  await report.section('B2 a provider change is mechanical: DeepSeek covered for nobody until a version naming it is installed AND granted', async () => {
    const [g, h] = [await person(), await person()];
    await installApproved();
    assert.equal(await grant(g), 'GRANTED');
    assert.equal(await grant(h), 'GRANTED');
    assert.deepEqual([await covered(g, 'DEEPSEEK'), await covered(h, 'DEEPSEEK')], [false, false], 'V1 names OpenAI: DeepSeek refused for everyone');
    await rolledBack(async () => {
      await installSynthetic(V2, ['DEEPSEEK']);
      assert.equal((await view2(g)).consent_state, 'VERSION_NOT_CURRENT');
      assert.deepEqual(await coverage(g), { OPENAI: true, DEEPSEEK: false }, 'still on V1: the new provider is not covered');
      assert.equal(await grant(g, V2), 'GRANTED');
      assert.deepEqual(await coverage(g), { OPENAI: false, DEEPSEEK: true }, 'granted V2: DeepSeek covered, OpenAI no longer');
      assert.deepEqual(await coverage(h), { OPENAI: true, DEEPSEEK: false }, 'the other person is unchanged until they grant');
    });
    await removeTexts();
  });
}

async function resumeRule(report) {
  await report.section('R1 DEC-19: a resume while a newer version is current is refused, nothing recorded; granting it resumes under it', async () => {
    const u = await person();
    const plain = await person();
    await installApproved();
    assert.equal(await grant(u), 'GRANTED');
    assert.equal(await grant(plain), 'GRANTED');
    assert.equal(await pause(u), 'PAUSED');
    assert.equal(await pause(plain), 'PAUSED');
    assert.equal(await resume(plain), 'RESUMED', 'no newer version: resume unchanged');
    assert.equal((await view2(plain)).consent_state, 'GRANTED_CURRENT');
    await rolledBack(async () => {
      await installSynthetic(V2, ['OPENAI']);
      const [before, ev] = [await head(u), await events(u)];
      assert.equal(await resume(u), 'VERSION_NOT_CURRENT');
      assert.deepEqual(await head(u), before, 'no state, version or epoch change');
      assert.equal(await events(u), ev, 'no consent event');
      const v = await view2(u);
      assert.deepEqual([v.consent_state, v.analysis_permitted, v.ask_now], ['PAUSED', false, false], 'still paused (and never asked automatically)');
      assert.equal(await grant(u, V2), 'GRANTED', 'the consent to the current version is obtained first');
      const after = await view2(u);
      assert.deepEqual([after.consent_state, after.consent_version, after.analysis_permitted], ['GRANTED_CURRENT', V2, true], 'resumed under the current version');
    });
    await removeTexts();
  });
}

async function eraseNeverGranted(report) {
  await report.section('X1 DEC-17 in the transition: erased now through 0237; ERASE, no withdrawal; still analysed; earlier writes discarded', async () => {
    const u = await person();
    const k = await knowledgeOf(u);
    const before = await view2(u);
    assert.deepEqual([before.consent_state, before.understanding_held, before.erasure_state], ['GATE_NOT_INSTALLED', true, null]);
    const epochBefore = Number((await head(u))?.epoch ?? 1);   // no head yet: 0235's default epoch
    const command = randomUUID();
    const r = await eraseNow(u, command);
    assert.deepEqual([r.outcome, r.run_state, r.withdrawn_at], ['ERASED', 'ERASED', null]);
    assert.deepEqual(await derived(k), NONE_DERIVED, 'the topic, the Reading and the analysis Memory are erased now');
    assert.deepEqual(await keptOf(k), KEPT, 'the account, the conversation\'s evidence and the explicit Memory are kept');
    assert.equal(await count("SELECT count(*) FROM cognition_private.consent_events WHERE user_id = $1 AND command_id = $2 AND act = 'ERASE'", [u, command]), 1);
    assert.equal(await events(u, 'WITHDRAW'), 0, 'no withdrawal invented');
    const h = await head(u);
    assert.deepEqual([h.consent_state, h.withdrawn_at], ['NOT_GRANTED', null]);
    assert.ok(Number(h.epoch) > epochBefore, 'the epoch advanced');
    assert.equal((await one('SELECT cognition_private.write_fence_v1($1, $2, $3::jsonb) o', [u, epochBefore, '[]'])).o, 'DISCARD_CONSENT_CHANGED',
      'a write begun before the request is discarded at its commit');
    const v = await view2(u);
    assert.deepEqual([v.consent_state, v.analysis_permitted, v.understanding_held, v.erasure_state], ['GATE_NOT_INSTALLED', true, false, 'ERASED'],
      'still in the transition and still analysed; nothing held; the request ERASED');
    assert.deepEqual(await coverage(u), { OPENAI: true, DEEPSEEK: false }, 'the provider binding is unchanged');
    const run = await one("SELECT origin, withdrawn_at, command_id, state FROM cognition_private.erasure_runs WHERE user_id = $1", [u]);
    assert.deepEqual(run, { origin: 'CONSENT_ERASURE', withdrawn_at: null, command_id: command, state: 'ERASED' }, '0237\'s consent erasure, as a request');
  });

  await report.section('X2 DEC-17 with a text installed, never granted: erased now; still NOT_GRANTED and still asked', async () => {
    const u = await person();
    const k = await knowledgeOf(u);
    await installApproved();
    const r = await eraseNow(u);
    assert.deepEqual([r.outcome, r.run_state], ['ERASED', 'ERASED']);
    assert.deepEqual(await derived(k), NONE_DERIVED);
    assert.deepEqual(await keptOf(k), KEPT);
    const v = await view2(u);
    assert.deepEqual([v.consent_state, v.ask_now, v.understanding_held, v.erasure_state], ['NOT_GRANTED', true, false, 'ERASED']);
    await removeTexts();
  });

  await report.section('X3 DEC-04: barred at the commit without the worker\'s cycle; the worker then completes the run', async () => {
    const u = await person();
    const k = await knowledgeOf(u);
    assert.deepEqual(await barred(k), NOTHING_BARRED);
    await rolledBack(async () => {
      await disable('cognition_private.erase_understanding_never_granted_v1(uuid,uuid)',
        'SELECT e.run_state INTO v_state FROM cognition_private.erase_run_v1(v_run.id, 64) e;', "v_state := 'EXPANDED';");
      const r = await eraseNow(u);
      assert.deepEqual([r.outcome, r.run_state], ['ERASING', 'EXPANDED'], 'no pass in the command');
      assert.deepEqual(await derived(k), ALL_DERIVED, 'nothing deleted yet');
      assert.deepEqual(await barred(k), CLOSURE_BARRED, 'yet every subject of the closure is barred at once; the explicit Memory is not');
      assert.equal((await server('SELECT * FROM public.server_cognition_read_filter_v1($1, $2, $3)', [u, 'MEMORY', [k.analysed, k.explicit]])).length, 1,
        'the read filter supplies the explicit Memory only');
      assert.equal(await count("SELECT count(*) FROM cognition_private.suppression_marks WHERE user_id = $1 AND reason = 'CONSENT_ERASURE'", [u]) >= 4, true);
      assert.equal((await view2(u)).erasure_state, 'EXPANDED');
      const runId = (await one("SELECT id FROM cognition_private.erasure_runs WHERE user_id = $1 AND origin = 'CONSENT_ERASURE'", [u])).id;
      assert.ok((await server('SELECT * FROM public.server_claim_cognitive_erasures_v1(500)')).some((c) => c.run_id === runId), 'the worker claims it');
      const pass = (await server('SELECT * FROM public.server_erase_cognitive_run_v1($1, 64)', [runId]))[0];
      assert.equal(pass.run_state, 'ERASED', 'the worker completes it');
      assert.deepEqual(await derived(k), NONE_DERIVED);
    });
  });

  await report.section('X4 the same command: the same run; a spent command id: COMMAND_CONFLICT; nothing held: ERASED at once', async () => {
    const u = await person();
    const k = await knowledgeOf(u);
    const command = randomUUID();
    assert.equal((await eraseNow(u, command)).outcome, 'ERASED');
    const ev = await events(u);
    assert.equal((await eraseNow(u, command)).outcome, 'ERASED', 'a repeat reports the same run');
    assert.equal(await events(u), ev, 'and records nothing');
    assert.equal(await count('SELECT count(*) FROM cognition_private.erasure_runs WHERE user_id = $1', [u]), 1);
    const other = await person();
    const spent = randomUUID();
    await installApproved();
    assert.equal((await act('server_grant_cognitive_consent_v1', other, [V1], spent)).outcome, 'GRANTED');
    const theirs = await head(other);
    assert.equal((await eraseNow(u, spent)).outcome, 'COMMAND_CONFLICT', 'another person\'s grant command');
    assert.deepEqual(await head(other), theirs);
    assert.equal(await count('SELECT count(*) FROM cognition_private.erasure_runs WHERE user_id = $1', [u]), 1, 'nothing happened');
    await removeTexts();
    assert.equal((await eraseNow(u)).outcome, 'ERASED', 'a later request with nothing held: erased at once');
    assert.deepEqual(await keptOf(k), KEPT);
  });

  await report.section('X5 a request run is never re-judged: a PENDING request run is expanded and erased by 0237\'s own pass', async () => {
    const u = await person();
    const k = await knowledgeOf(u);
    await rolledBack(async () => {
      const [{ id }] = await rows("INSERT INTO cognition_private.erasure_runs (user_id, origin, command_id) VALUES ($1, 'CONSENT_ERASURE', gen_random_uuid()) RETURNING id", [u]);
      const pass = (await server('SELECT * FROM public.server_erase_cognitive_run_v1($1, 64)', [id]))[0];
      assert.equal(pass.run_state, 'ERASED');
      assert.deepEqual(await derived(k), NONE_DERIVED);
    });
  });
}

async function controls(report) {
  await report.section('N1 NEGATIVE CONTROL: without the guard\'s providers clause a version\'s providers could be rewritten at retirement', async () => {
    await rolledBack(async () => {
      await installSynthetic('COGNITIVE_ANALYSIS_V8', ['OPENAI']);
      await q('SAVEPOINT n');
      await assert.rejects(q("UPDATE cognition_private.consent_texts SET analysis_providers = ARRAY['DEEPSEEK'], is_current = false"), /IMMUTABLE/u, 'canonical: refused');
      await q('ROLLBACK TO SAVEPOINT n');
      await disable('cognition_private.guard_consent_text_v1()', 'AND NEW.analysis_providers = OLD.analysis_providers THEN', 'THEN');
      await q("UPDATE cognition_private.consent_texts SET analysis_providers = ARRAY['DEEPSEEK'], is_current = false");
      assert.deepEqual((await one('SELECT analysis_providers p FROM cognition_private.consent_texts')).p, ['DEEPSEEK'], 'disabled: rewritten');
    });
  });

  await report.section('N2 NEGATIVE CONTROL: without the state rule a NOT_GRANTED person would be covered', async () => {
    const u = await person();
    await rolledBack(async () => {
      await installSynthetic(V1, ['OPENAI']);
      assert.equal(await covered(u, 'OPENAI'), false, 'canonical: not covered');
      await disable('cognition_private.providers_in_force_v1(cognition_private.consent_heads)', "RETURN '{}'::text[];\nEND", "RETURN cognition_private.contract_analysis_providers_v1();\nEND");
      assert.equal(await covered(u, 'OPENAI'), true, 'disabled: covered without any consent');
    });
  });

  await report.section('N3 NEGATIVE CONTROL: without the DEC-19 clause the resume "succeeds" and the person sits VERSION_NOT_CURRENT', async () => {
    const u = await person();
    await rolledBack(async () => {
      await installSynthetic(V1, ['OPENAI']);
      assert.equal(await grant(u), 'GRANTED');
      assert.equal(await pause(u), 'PAUSED');
      await installSynthetic(V2, ['OPENAI']);
      await disable('public.server_resume_cognitive_analysis_v1(uuid,uuid)', 'AND t.version IS DISTINCT FROM v_head.consent_version', 'AND false');
      assert.equal(await resume(u), 'RESUMED', 'disabled: "resumed"');
      const v = await view2(u);
      assert.deepEqual([v.consent_state, v.analysis_permitted], ['VERSION_NOT_CURRENT', false], 'disabled: told resumed, analysed by nobody, no consent to V2');
    });
  });

  await report.section('N4 NEGATIVE CONTROL: without the DEC-17 route the never-granted person\'s request erases nothing', async () => {
    const u = await person();
    const k = await knowledgeOf(u);
    await rolledBack(async () => {
      await disable('public.server_erase_cognitive_understanding_now_v1(uuid,uuid)',
        'RETURN QUERY SELECT * FROM cognition_private.erase_understanding_never_granted_v1(p_user_id, p_command_id); RETURN;',
        "RETURN QUERY SELECT 'NOT_GRANTED'::text, NULL::text, NULL::timestamptz; RETURN;");
      assert.equal((await eraseNow(u)).outcome, 'NOT_GRANTED', 'disabled: 0250\'s gap');
      assert.deepEqual(await derived(k), ALL_DERIVED, 'disabled: nothing erased');
    });
    assert.equal((await eraseNow(u)).outcome, 'ERASED', 'restored');
    assert.deepEqual(await derived(k), NONE_DERIVED);
  });

  await report.section('N5 NEGATIVE CONTROL: without the marks (and without the pass) nothing is barred at the commit', async () => {
    const u = await person();
    const k = await knowledgeOf(u);
    await rolledBack(async () => {
      await disable('cognition_private.erase_understanding_never_granted_v1(uuid,uuid)',
        'SELECT e.run_state INTO v_state FROM cognition_private.erase_run_v1(v_run.id, 64) e;', "v_state := 'EXPANDED';");
      await disable('cognition_private.erase_understanding_never_granted_v1(uuid,uuid)',
        "WHERE s.run_id = v_run.id AND s.kind IN ('THREAD', 'READING', 'MEMORY', 'EMERGING_FOCUS')", 'WHERE false');
      assert.equal((await eraseNow(u)).run_state, 'EXPANDED');
      assert.deepEqual(await barred(k), NOTHING_BARRED, 'disabled: the knowledge stays in use until the worker\'s pass');
    });
  });

  await report.section('N6 NEGATIVE CONTROL: without the erase_run_v1 clause a request run is CANCELLED by the withdrawal re-judgement', async () => {
    const u = await person();
    const k = await knowledgeOf(u);
    await rolledBack(async () => {
      await disable('cognition_private.erase_run_v1(uuid,integer)', 'AND v_run.withdrawn_at IS NOT NULL   -- ISR-01 (0258, DEC-17)', '--');
      const [{ id }] = await rows("INSERT INTO cognition_private.erasure_runs (user_id, origin, command_id) VALUES ($1, 'CONSENT_ERASURE', gen_random_uuid()) RETURNING id", [u]);
      const pass = (await server('SELECT * FROM public.server_erase_cognitive_run_v1($1, 64)', [id]))[0];
      assert.equal(pass.run_state, 'CANCELLED', 'disabled: the person\'s request is cancelled');
      assert.deepEqual(await derived(k), ALL_DERIVED, 'disabled: nothing erased');
    });
  });
}

runVerifier('0258', async (setStage) => {
  await a.connect();
  await q("SET lock_timeout = '20s'"); await q("SET statement_timeout = '180s'");
  const report = createScenarioReport('0258', {
    query: q,
    restore: async () => { await q('ROLLBACK').catch(() => undefined); await q('RESET ROLE').catch(() => undefined); },
  });
  setStage('catalogue'); await catalogue(report);
  setStage('providers'); await providers(report);
  setStage('binding'); await binding(report);
  setStage('resume'); await resumeRule(report);
  setStage('erase-now'); await eraseNeverGranted(report);
  setStage('controls'); await controls(report);
  setStage('erasure');
  await report.section('E1 the account erasure removes the request runs, the marks and the heads with everything else; nothing remains', async () => {
    await eraseAccounts('E1');
    await removeTexts();
    assert.equal(await count('SELECT count(*) FROM cognition_private.consent_texts'), 0, 'the catalogue is EMPTY again');
  });
  report.print();
  report.assertAllPassed();
}, async () => {
  try { await q('ROLLBACK').catch(() => undefined); await eraseAccounts('cleanup'); await removeTexts(); } finally {
    await a.end().catch(() => undefined);
  }
});
