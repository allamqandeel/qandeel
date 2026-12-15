// Real-PostgreSQL verifier for migration 0250 (INTEL-SEMANTIC-REVIEW-01, ARC 1 stage 1, DEC-01: what the consent screen and
// its settings management read and command) and for the operator installer database/install-cognitive-consent-text.mjs.
// Synthetic data only: no provider is called and no text of any real conversation exists in this file. The APPROVED
// consent text is installed here, on this throw-away database only, and removed again before the verifier ends.
//
//   C0  catalogue: the three server functions are service_role's only (definer, postgres-owned, pinned search_path; the
//       erase command waits at most 2 s for the person's lock); the deferral table is default-deny, cascades from the
//       account and is registered; no cognition_private internal is executable; the catalogue is EMPTY at the start
//   T0  TRANSITION: with the empty catalogue no text is served and nobody is asked (ask_now false for every state)
//   I1  the installer: refuses a non-proof database before connecting; reads the approved files as bytes and checks them
//       against SHA256SUMS; installs through 0235's operator function; a second run is ALREADY_INSTALLED; the catalogue holds
//       the files' exact bytes and the SHA256SUMS digests as the one current text
//   V1  the view serves EXACTLY the installed bytes and their digests; a person with no decision is asked
//   V2  "Not now" (deferral): not asked again for the same version; no consent state, epoch or event changes; only the
//       current version may be deferred; a person who decided is NOT_ASKED
//   V3  grant / pause / resume / withdraw through 0235's routes, and the person's state in the view after each (withdrawn:
//       the 30-day erasure due date, no erasure yet); a renewal ends the withdrawal
//   V4  a NEW version: the person who granted V1 and the person who deferred V1 are both asked again
//   X1  "delete everything QANDEEL understood about me" now, from GRANTED: the WITHDRAW act under this command id, use
//       stops at the commit (read filter empty, an earlier epoch's write discarded), 0237's consent-erasure scope erased in
//       the same transaction, the account / evidence / explicit Memory kept, the view says ERASED; a repeat is the same run
//   X2  from WITHDRAWN (30 days pending): the due time is brought forward, the withdrawal's one run is reused, ERASED
//   X3  NOT_GRANTED (never granted): the existing knowledge is erased now through 0237 (DEC-17, migration 0256; proven in
//       full by verify-migration-0256.mjs) - no withdrawal is invented: the state stays NOT_GRANTED
//       RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 Final Corrective Round (DEC-17, 2026-12-15; a declared re-anchor): the
//       reported gap (NOT_GRANTED, nothing erased) is closed by 0256; the scenario now pins the closed behaviour.
//   X4  a command id spent on another act or another person: COMMAND_CONFLICT, nothing happens
//   X5  RACE: a renewal sent while the erase command holds the lock waits; the erasure stands, consent is granted after
//   N1  NEGATIVE CONTROL: without the deferral clause the person who said "Not now" would be asked again at once
//   N2  NEGATIVE CONTROL: without bringing the due time forward 0237 CANCELS the erasure - nothing would be deleted "now"
//   N3  NEGATIVE CONTROL: without the in-command pass a renewal before the worker's cycle cancels the person's deletion
//   N4  NEGATIVE CONTROL: without the SHA256SUMS check one changed character would be installed as the current text
//   E1  the account erasure removes the deferral with everything else; nothing remains
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import process from 'node:process';
import pg from 'pg';
import { createScenarioReport } from './verifier-scenarios.mjs';
import { runVerifier } from './public-runtime-verifier-support.mjs';
import {
  CONSENT_DIR, ConsentInstallRefused, approvedConsentTextV1, approvedDigests, assertProofDatabase, installCognitiveConsentTextV1,
} from './install-cognitive-consent-text.mjs';

const URL_ = process.env.DATABASE_URL;
const a = new pg.Client({ connectionString: URL_ });
const b = new pg.Client({ connectionString: URL_ });
const q = (sql, v = []) => a.query(sql, v);
const rows = async (sql, v = []) => (await a.query(sql, v)).rows;
const one = async (sql, v = []) => (await rows(sql, v))[0];
const committedUsers = [];
const V1 = 'COGNITIVE_ANALYSIS_V1';
const SERVER = ['server_cognitive_consent_view_v1(uuid)', 'server_defer_cognitive_consent_v1(uuid,text)', 'server_erase_cognitive_understanding_now_v1(uuid,uuid)'];
let installed = false;

async function server(sql, v = [], on = a) {
  await on.query('SET ROLE service_role');
  try { return (await on.query(sql, v)).rows; } finally { await on.query('RESET ROLE').catch(() => undefined); }
}
const count = async (sql, v = []) => Number((await one(`SELECT (${sql}) AS n`, v)).n);
const has = async (rel, id, col = 'id') => (await count(`SELECT count(*) FROM ${rel} WHERE ${col} = $1`, [id])) > 0;
const view = async (u) => (await server('SELECT * FROM public.server_cognitive_consent_view_v1($1)', [u]))[0];
const defer = async (u, version = V1) => (await server('SELECT outcome FROM public.server_defer_cognitive_consent_v1($1, $2)', [u, version]))[0].outcome;
const eraseNow = async (u, command = randomUUID(), on = a) => (await server('SELECT * FROM public.server_erase_cognitive_understanding_now_v1($1, $2)', [u, command], on))[0];
const act = async (fn, u, extra = [], command = randomUUID()) =>
  (await server(`SELECT * FROM public.${fn}($1, $2${extra.map((_, i) => `, $${i + 3}`).join('')})`, [u, command, ...extra]))[0];
const grant = async (u, version = V1) => (await act('server_grant_cognitive_consent_v1', u, [version])).outcome;
const head = (u) => one('SELECT consent_state, epoch, withdrawn_at, erase_due_at FROM cognition_private.consent_heads WHERE user_id = $1', [u]);
const events = (u) => count('SELECT count(*) FROM cognition_private.consent_events WHERE user_id = $1', [u]);
async function replica(work) {
  await q('BEGIN');
  await q("SET LOCAL session_replication_role = 'replica'");
  try { await work(); await q('COMMIT'); } catch (e) { await q('ROLLBACK'); throw e; }
}
/** Run `work` in a transaction that is always rolled back (in-place disablements live and die in it). */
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
/** Units of the session written as the owner (the 0210 / 0237 fixture): one turn per entry. */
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
/** A person's knowledge in the layers 0237's consent erasure covers (topic, Reading, analysis Memory) and keeps. */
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
const ALL_DERIVED = { topic: true, reading: true, analysed: true };
const NONE_DERIVED = { topic: false, reading: false, analysed: false };
const KEPT = { account: true, session: true, units: 2, explicit: true };

async function install() {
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
    assert.equal(await count(`SELECT (SELECT count(*) FROM cognition_private.consent_deferrals WHERE user_id = $1)
      + (SELECT count(*) FROM cognition_private.consent_heads WHERE user_id = $1) + (SELECT count(*) FROM cognition_private.erasure_runs WHERE user_id = $1)`, [u]), 0,
    `${label}: the deferral, the head and the runs leave with the account`);
  }
}

// ---------------------------------------------------------------------------------------------------------------- scenarios
async function catalogue(report) {
  await report.section('C0 catalogue: service_role-only definers, a default-deny registered table, no internal executable, an empty catalogue', async () => {
    for (const f of SERVER) {
      const r = await one(`SELECT p.prosecdef d, pg_get_userbyid(p.proowner) o, has_function_privilege('service_role', p.oid, 'EXECUTE') s,
        has_function_privilege('authenticated', p.oid, 'EXECUTE') au, has_function_privilege('anon', p.oid, 'EXECUTE') an,
        array_to_string(p.proconfig, ',') cfg FROM pg_proc p WHERE p.oid = $1::regprocedure`, [`public.${f}`]);
      const cfg = f.startsWith('server_erase_') ? 'search_path="",lock_timeout=2s' : 'search_path=""';
      assert.deepEqual(r, { d: true, o: 'postgres', s: true, au: false, an: false, cfg }, f);
    }
    const rel = 'cognition_private.consent_deferrals';
    assert.deepEqual(await one('SELECT c.relrowsecurity rls, pg_get_userbyid(c.relowner) owner FROM pg_class c WHERE c.oid = $1::regclass', [rel]), { rls: true, owner: 'postgres' });
    for (const role of ['anon', 'authenticated', 'service_role']) {
      assert.equal((await one("SELECT has_table_privilege($1, $2, 'SELECT,INSERT,UPDATE,DELETE') p", [role, rel])).p, false, `${role} on ${rel}`);
    }
    assert.equal((await one('SELECT coverage FROM account_erasure_private.coverage_registry WHERE relation = $1', [rel]))?.coverage, 'ACCOUNT_CASCADE');
    assert.equal((await one("SELECT confdeltype d FROM pg_constraint WHERE conrelid = $1::regclass AND contype = 'f' AND confrelid = 'public.users'::regclass", [rel]))?.d, 'c');
    assert.deepEqual(await rows(`SELECT p.oid::regprocedure::text f FROM pg_proc p WHERE p.pronamespace = 'cognition_private'::regnamespace
      AND (has_function_privilege('service_role', p.oid, 'EXECUTE') OR has_function_privilege('authenticated', p.oid, 'EXECUTE')
           OR has_function_privilege('anon', p.oid, 'EXECUTE'))`), [], 'no application role executes a cognition_private internal (the install function included)');
    assert.equal(await count('SELECT count(*) FROM cognition_private.consent_texts'), 0, 'the catalogue is empty (DEC-01: nothing is installed by the migration)');
  });

  await report.section('T0 TRANSITION: with the empty catalogue no text is served and nobody is asked', async () => {
    const u = await person();
    const v = await view(u);
    assert.deepEqual({ state: v.consent_state, current: v.current_version, ar: v.text_ar, en: v.text_en, ask: v.ask_now, erasure: v.erasure_state },
      { state: 'GATE_NOT_INSTALLED', current: null, ar: null, en: null, ask: false, erasure: null });
    assert.equal(await defer(u), 'VERSION_NOT_CURRENT', 'nothing to defer while nothing is installed');
    // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 Final Corrective Round (DEC-17, 2026-12-15; a declared re-anchor): a
    // person who never granted may erase now (0256); with nothing held the run is ERASED at once and no withdrawal exists.
    assert.equal((await eraseNow(u)).outcome, 'ERASED', 'never granted: erased now, nothing withdrawn (DEC-17)');
    assert.equal((await view(u)).consent_state, 'GATE_NOT_INSTALLED', 'still in the transition: no consent was withdrawn');
  });
}

async function installer(report) {
  await report.section('I1 the installer: proof databases only; the files checked against SHA256SUMS; installed once, byte for byte', async () => {
    for (const url of ['postgres://postgres:postgres@db.example.com:5432/isr_x', 'postgres://postgres:postgres@127.0.0.1:5432/postgres',
      'postgres://postgres:postgres@127.0.0.1:5432/qre2', 'not a url']) {
      assert.throws(() => assertProofDatabase(url), ConsentInstallRefused, url);
    }
    assert.doesNotThrow(() => assertProofDatabase('postgres://postgres:postgres@127.0.0.1:55640/isr_s1c_a'));
    const sums = approvedDigests();
    const text = approvedConsentTextV1();
    assert.equal(text.sha256Ar, '95cdfbef8163f846249758f73988230e3a844a59249d94849bd0c8853c717266', 'the README digest of the Arabic text');
    assert.equal(text.sha256En, '287c95077e5db9a3d0a3b9a25fa26b658699efc04dbea2af236cf83b9f527b43', 'the README digest of the English text');
    assert.equal(sums.get(`${V1}.ar.txt`), text.sha256Ar);
    assert.equal((await install()).result, 'INSTALLED');
    assert.equal((await installCognitiveConsentTextV1(a)).result, 'ALREADY_INSTALLED', 'idempotent');
    const row = await one("SELECT version, text_ar, text_en, text_ar_sha256, text_en_sha256 FROM cognition_private.consent_texts WHERE is_current");
    assert.equal(row.version, V1);
    assert.ok(Buffer.from(row.text_ar, 'utf8').equals(readFileSync(join(CONSENT_DIR, `${V1}.ar.txt`))), 'the Arabic bytes are the file\'s');
    assert.ok(Buffer.from(row.text_en, 'utf8').equals(readFileSync(join(CONSENT_DIR, `${V1}.en.txt`))), 'the English bytes are the file\'s');
    assert.deepEqual([row.text_ar_sha256, row.text_en_sha256], [sums.get(`${V1}.ar.txt`), sums.get(`${V1}.en.txt`)]);
    assert.equal(await count("SELECT count(*) FROM cognition_private.consent_texts WHERE purpose = 'COGNITIVE_ANALYSIS'"), 1, 'one text');
  });
}

async function consentStates(report) {
  await report.section('V1 the view serves exactly the installed bytes and digests; a person with no decision is asked', async () => {
    const u = await person();
    const v = await view(u);
    assert.equal(v.consent_state, 'NOT_GRANTED');
    assert.equal(v.current_version, V1);
    assert.ok(Buffer.from(v.text_ar, 'utf8').equals(readFileSync(join(CONSENT_DIR, `${V1}.ar.txt`))), 'Arabic: the exact bytes');
    assert.ok(Buffer.from(v.text_en, 'utf8').equals(readFileSync(join(CONSENT_DIR, `${V1}.en.txt`))), 'English: the exact bytes');
    assert.deepEqual([v.text_ar_sha256, v.text_en_sha256], [approvedDigests().get(`${V1}.ar.txt`), approvedDigests().get(`${V1}.en.txt`)]);
    assert.equal(v.ask_now, true);
    assert.equal(v.analysis_permitted, false, 'consent is binding once a text is installed');
  });

  await report.section('V2 "Not now": not asked again for that version; no consent act; only the current version; a decided person is NOT_ASKED', async () => {
    const u = await person();
    await view(u);
    const [before, evBefore] = [await head(u), await events(u)];
    assert.equal(await defer(u), 'DEFERRED');
    assert.equal(await defer(u), 'DEFERRED', 'idempotent');
    const v = await view(u);
    assert.deepEqual({ state: v.consent_state, ask: v.ask_now, deferred: v.deferred_version }, { state: 'NOT_GRANTED', ask: false, deferred: V1 });
    assert.deepEqual(await head(u), before, 'no head change (no epoch advance)');
    assert.equal(await events(u), evBefore, 'no consent act');
    assert.equal(await defer(u, 'COGNITIVE_ANALYSIS_V2'), 'VERSION_NOT_CURRENT');
    const g = await person();
    assert.equal(await grant(g), 'GRANTED');
    assert.equal(await defer(g), 'NOT_ASKED');
    assert.equal(await count('SELECT count(*) FROM cognition_private.consent_deferrals WHERE user_id = $1', [g]), 0);
    assert.equal(await grant(u), 'GRANTED', 'a deferral never blocks a later grant');
    assert.equal((await view(u)).consent_state, 'GRANTED_CURRENT');
  });

  await report.section('V3 grant / pause / resume / withdraw and the state after each; a renewal ends the withdrawal', async () => {
    const u = await person();
    const shown = async () => { const v = await view(u); return [v.consent_state, v.ask_now, v.analysis_permitted, v.knowledge_usable]; };
    assert.equal(await grant(u), 'GRANTED');
    assert.deepEqual(await shown(), ['GRANTED_CURRENT', false, true, true]);
    assert.equal((await act('server_pause_cognitive_analysis_v1', u)).outcome, 'PAUSED');
    assert.deepEqual(await shown(), ['PAUSED', false, false, true], 'paused: formation stops, knowledge stays in use');
    assert.equal((await act('server_resume_cognitive_analysis_v1', u)).outcome, 'RESUMED');
    assert.deepEqual(await shown(), ['GRANTED_CURRENT', false, true, true]);
    assert.equal((await act('server_withdraw_cognitive_consent_v1', u)).outcome, 'WITHDRAWN');
    assert.deepEqual(await shown(), ['WITHDRAWN', false, false, false], 'withdrawn: use stops; not asked');
    const v = await view(u);
    const days = (v.erase_due_at.getTime() - v.withdrawn_at.getTime()) / 86400000;
    assert.equal(days, 30, 'the erasure due date: 30 days after the withdrawal (OD-1)');
    assert.equal(v.erasure_state, null, 'nothing erased yet');
    assert.equal(await grant(u), 'GRANTED');
    const r = await view(u);
    assert.deepEqual([r.consent_state, r.withdrawn_at, r.erase_due_at], ['GRANTED_CURRENT', null, null], 'renewed: the erasure is cancelled');
  });

  await report.section('V4 a NEW version: the person who granted V1 and the person who deferred V1 are both asked again', async () => {
    const [g, d] = [await person(), await person()];
    assert.equal(await grant(g), 'GRANTED');
    assert.equal(await defer(d), 'DEFERRED');
    await rolledBack(async () => {
      await q("SELECT * FROM cognition_private.install_consent_text_v1('COGNITIVE_ANALYSIS_V2', 'نص اصطناعي للنسخة الثانية', 'synthetic second version')");
      const [vg, vd] = [await view(g), await view(d)];
      assert.deepEqual([vg.consent_state, vg.current_version, vg.ask_now, vg.analysis_permitted], ['VERSION_NOT_CURRENT', 'COGNITIVE_ANALYSIS_V2', true, false]);
      assert.deepEqual([vd.consent_state, vd.ask_now, vd.deferred_version], ['NOT_GRANTED', true, V1]);
      assert.equal(vg.text_en, 'synthetic second version', 'the CURRENT text is served');
    });
    assert.equal((await view(g)).consent_state, 'GRANTED_CURRENT', 'rolled back: V1 is current again');
  });
}

async function eraseNowScenarios(report) {
  await report.section('X1 delete everything now, from GRANTED: withdrawn under this command, use stops, erased in the same transaction, essentials kept', async () => {
    const u = await person();
    assert.equal(await grant(u), 'GRANTED');
    const k = await knowledgeOf(u);
    const epochBefore = Number((await head(u)).epoch);
    assert.deepEqual(await derived(k), ALL_DERIVED);
    const command = randomUUID();
    const r = await eraseNow(u, command);
    assert.deepEqual([r.outcome, r.run_state], ['ERASED', 'ERASED']);
    assert.deepEqual(await derived(k), NONE_DERIVED, 'the topic, the Reading and the analysis Memory are erased now');
    assert.deepEqual(await keptOf(k), KEPT, 'the account, the conversation\'s evidence and the explicit Memory are kept');
    assert.equal(await count("SELECT count(*) FROM cognition_private.consent_events WHERE user_id = $1 AND command_id = $2 AND act = 'WITHDRAW'", [u, command]), 1,
      'the withdrawal is the person\'s act, under this command');
    const v = await view(u);
    assert.deepEqual([v.consent_state, v.erasure_state, v.knowledge_usable, v.ask_now], ['WITHDRAWN', 'ERASED', false, false]);
    assert.equal((await server('SELECT * FROM public.server_cognition_read_filter_v1($1, $2, $3)', [u, 'MEMORY', [k.explicit]])).length, 0,
      'use stopped at the commit (the read filter supplies nothing)');
    assert.equal((await one('SELECT cognition_private.write_fence_v1($1, $2, $3::jsonb) o', [u, epochBefore, '[]'])).o, 'DISCARD_CONSENT_CHANGED',
      'a write begun before is discarded (0235\'s write fence, as the committing writer calls it)');
    const again = await eraseNow(u, command);
    assert.deepEqual([again.outcome, again.run_state], ['ERASED', 'ERASED'], 'a repeat reports the same run');
    assert.equal(await count("SELECT count(*) FROM cognition_private.erasure_runs WHERE user_id = $1 AND origin = 'CONSENT_ERASURE'", [u]), 1, 'one run');
    assert.equal(await grant(u), 'GRANTED', 'consent can be given again afterwards');
    assert.deepEqual(await derived(k), NONE_DERIVED, 'nothing returns');
  });

  await report.section('X2 from WITHDRAWN (30 days pending): the due time comes forward, the withdrawal\'s one run, ERASED', async () => {
    const u = await person();
    assert.equal(await grant(u), 'GRANTED');
    const k = await knowledgeOf(u);
    assert.equal((await act('server_withdraw_cognitive_consent_v1', u)).outcome, 'WITHDRAWN');
    const withdrawn = await head(u);
    const ev = await events(u);
    const r = await eraseNow(u);
    assert.deepEqual([r.outcome, r.run_state], ['ERASED', 'ERASED']);
    assert.equal(r.withdrawn_at.getTime(), withdrawn.withdrawn_at.getTime(), 'the same withdrawal');
    const h = await head(u);
    assert.equal((await one(`SELECT erase_due_at <= clock_timestamp() AND erase_due_at = withdrawn_at + interval '1 microsecond' d
      FROM cognition_private.consent_heads WHERE user_id = $1`, [u])).d, true, 'due now (one microsecond after the withdrawal)');
    assert.equal(Number(h.epoch), Number(withdrawn.epoch), 'no further consent act');
    assert.equal(await events(u), ev);
    assert.deepEqual(await derived(k), NONE_DERIVED);
    assert.deepEqual(await keptOf(k), KEPT);
    assert.equal((await view(u)).erasure_state, 'ERASED');
    assert.equal((await eraseNow(u)).outcome, 'ERASED', 'a second request with another command: the same finished run');
    assert.equal(await count("SELECT count(*) FROM cognition_private.erasure_runs WHERE user_id = $1 AND origin = 'CONSENT_ERASURE'", [u]), 1);
  });

  // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 Final Corrective Round (DEC-17, 2026-12-15; a declared re-anchor): the
  // reported gap is closed by 0256 - a person who never granted erases their existing knowledge now; no withdrawal.
  await report.section('X3 NOT_GRANTED (never granted): erased now through 0237, no withdrawal invented (DEC-17, 0256)', async () => {
    const u = await person();
    const k = await knowledgeOf(u);
    const r = await eraseNow(u);
    assert.deepEqual([r.outcome, r.run_state, r.withdrawn_at], ['ERASED', 'ERASED', null]);
    assert.deepEqual(await derived(k), NONE_DERIVED);
    assert.deepEqual(await keptOf(k), KEPT);
    assert.equal(await count("SELECT count(*) FROM cognition_private.consent_events WHERE user_id = $1 AND act = 'ERASE'", [u]), 1, "the person's act");
    assert.equal(await count("SELECT count(*) FROM cognition_private.consent_events WHERE user_id = $1 AND act = 'WITHDRAW'", [u]), 0, 'no withdrawal');
    assert.equal((await view(u)).consent_state, 'NOT_GRANTED');
  });

  await report.section('X4 a command id spent on another act or another person: COMMAND_CONFLICT, nothing happens', async () => {
    const [u, w] = [await person(), await person()];
    assert.equal(await grant(u), 'GRANTED');
    assert.equal(await grant(w), 'GRANTED');
    const pauseCommand = randomUUID();
    assert.equal((await act('server_pause_cognitive_analysis_v1', u, [], pauseCommand)).outcome, 'PAUSED');
    assert.equal((await eraseNow(u, pauseCommand)).outcome, 'COMMAND_CONFLICT', 'a pause\'s command');
    const withdrawCommand = randomUUID();
    assert.equal((await act('server_withdraw_cognitive_consent_v1', w, [], withdrawCommand)).outcome, 'WITHDRAWN');
    assert.equal((await eraseNow(w, withdrawCommand)).outcome, 'COMMAND_CONFLICT', 'the plain withdrawal\'s command is not an erase command');
    const theirs = randomUUID();
    assert.equal((await eraseNow(w, theirs)).outcome, 'ERASED');
    assert.equal((await eraseNow(u, theirs)).outcome, 'COMMAND_CONFLICT', 'another person\'s erase command');
    assert.equal((await view(u)).consent_state, 'PAUSED', 'nothing happened to this person');
  });

  await report.section('X5 RACE: a renewal sent while the erase command holds the lock waits; the erasure stands, consent is granted after', async () => {
    const u = await person();
    assert.equal(await grant(u), 'GRANTED');
    const k = await knowledgeOf(u);
    await b.query('BEGIN');
    const r = await eraseNow(u, randomUUID(), b);
    assert.equal(r.outcome, 'ERASED');
    const pending = server("SELECT outcome FROM public.server_grant_cognitive_consent_v1($1, gen_random_uuid(), 'COGNITIVE_ANALYSIS_V1')", [u]);
    let settled = false;
    void pending.then(() => { settled = true; }, () => { settled = true; });
    await new Promise((res) => setTimeout(res, 600));
    assert.equal(settled, false, 'the renewal waits for the person\'s lock');
    await b.query('COMMIT');
    assert.equal((await pending)[0].outcome, 'GRANTED');
    assert.deepEqual(await derived(k), NONE_DERIVED, 'the erasure stands');
    assert.equal((await view(u)).consent_state, 'GRANTED_CURRENT');
  });
}

async function controls(report) {
  await report.section('N1 NEGATIVE CONTROL: without the deferral clause the person who said "Not now" would be asked again at once', async () => {
    const u = await person();
    assert.equal(await defer(u), 'DEFERRED');
    assert.equal((await view(u)).ask_now, false, 'canonical: not asked');
    await rolledBack(async () => {
      await disable('public.server_cognitive_consent_view_v1(uuid)', 'AND v_deferred IS DISTINCT FROM v_text.version', 'AND true');
      assert.equal((await view(u)).ask_now, true, 'disabled: asked again');
    });
    assert.equal((await view(u)).ask_now, false, 'restored');
  });

  await report.section('N2 NEGATIVE CONTROL: without bringing the due time forward 0237 cancels the erasure - nothing deleted "now"', async () => {
    const u = await person();
    assert.equal(await grant(u), 'GRANTED');
    const k = await knowledgeOf(u);
    await rolledBack(async () => {
      await disable('public.server_erase_cognitive_understanding_now_v1(uuid,uuid)', "IF v_head.erase_due_at > v_head.withdrawn_at + interval '1 microsecond' THEN",
        "IF false THEN");
      const r = await eraseNow(u);
      assert.equal(r.run_state, 'CANCELLED', 'disabled: the run is cancelled by 0237\'s head re-check');
      assert.deepEqual(await derived(k), ALL_DERIVED, 'disabled: nothing is deleted');
    });
    assert.deepEqual(await derived(k), ALL_DERIVED, 'rolled back');
    assert.equal((await eraseNow(u)).outcome, 'ERASED', 'restored');
    assert.deepEqual(await derived(k), NONE_DERIVED);
  });

  await report.section('N3 NEGATIVE CONTROL: without the in-command pass a renewal before the worker\'s cycle cancels the person\'s deletion', async () => {
    const u = await person();
    assert.equal(await grant(u), 'GRANTED');
    const k = await knowledgeOf(u);
    await rolledBack(async () => {
      await disable('public.server_erase_cognitive_understanding_now_v1(uuid,uuid)',
        'SELECT e.outcome, e.run_state INTO v_pass, v_run.state FROM cognition_private.erase_run_v1(v_run.id, 64) e;', 'v_pass := NULL;');
      const r = await eraseNow(u);
      assert.equal(r.run_state, 'PENDING', 'disabled: nothing erased by the command');
      assert.equal(await grant(u), 'GRANTED', 'a renewal before the worker');
      const pass = (await server('SELECT * FROM public.server_erase_cognitive_run_v1($1, 64)', [
        (await one("SELECT id FROM cognition_private.erasure_runs WHERE user_id = $1 AND origin = 'CONSENT_ERASURE'", [u])).id]))[0];
      assert.equal(pass.outcome, 'CANCELLED', 'disabled: the worker finds the renewal and cancels');
      assert.deepEqual(await derived(k), ALL_DERIVED, 'disabled: the person\'s deletion did not happen');
    });
    assert.equal((await eraseNow(u)).outcome, 'ERASED', 'restored: the pass in the command fixes the closure');
    assert.equal(await grant(u), 'GRANTED');
    assert.deepEqual(await derived(k), NONE_DERIVED);
  });

  await report.section('N4 NEGATIVE CONTROL: without the SHA256SUMS check one changed character would be installed', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'isr-consent-'));
    try {
      cpSync(CONSENT_DIR, dir, { recursive: true });
      const file = join(dir, `${V1}.ar.txt`);
      const original = readFileSync(file, 'utf8');
      const changed = original.replace('قنديل', 'قنديلٌ');
      assert.notEqual(changed, original, 'the tamper changes the text');
      writeFileSync(file, changed, 'utf8');
      assert.throws(() => approvedConsentTextV1(dir), ConsentInstallRefused, 'canonical: refused before any database');
      const text = { ...approvedConsentTextV1(), textAr: changed };
      await assert.rejects(installCognitiveConsentTextV1(a, { text }), ConsentInstallRefused, 'canonical: the installer refuses a changed text');
      await rolledBack(async () => {
        await q("SELECT * FROM cognition_private.install_consent_text_v1('COGNITIVE_ANALYSIS_V2', $1, $2)", [changed, original]);
        const row = await one("SELECT text_ar_sha256 FROM cognition_private.consent_texts WHERE is_current");
        assert.notEqual(row.text_ar_sha256, approvedDigests().get(`${V1}.ar.txt`), 'disabled (0235 alone): the changed text becomes current');
      });
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
    assert.equal((await one("SELECT version FROM cognition_private.consent_texts WHERE is_current")).version, V1, 'restored');
  });
}

runVerifier('0250', async (setStage) => {
  await a.connect(); await b.connect();
  await q("SET lock_timeout = '20s'"); await q("SET statement_timeout = '180s'");
  const report = createScenarioReport('0250', {
    query: q,
    restore: async () => { await q('ROLLBACK').catch(() => undefined); await q('RESET ROLE').catch(() => undefined); await b.query('ROLLBACK').catch(() => undefined); },
  });
  setStage('catalogue'); await catalogue(report);
  setStage('installer'); await installer(report);
  setStage('states'); await consentStates(report);
  setStage('erase-now'); await eraseNowScenarios(report);
  setStage('controls'); await controls(report);
  setStage('erasure');
  await report.section('E1 the account erasure removes the deferral with everything else; nothing remains', async () => {
    await eraseAccounts('E1');
    await removeTexts();
    assert.equal(await count('SELECT (SELECT count(*) FROM cognition_private.consent_deferrals) + (SELECT count(*) FROM cognition_private.consent_texts)'), 0);
  });
  report.print();
  report.assertAllPassed();
}, async () => {
  try { await q('ROLLBACK').catch(() => undefined); await b.query('ROLLBACK').catch(() => undefined); await eraseAccounts('cleanup'); await removeTexts(); } finally {
    await a.end().catch(() => undefined); await b.end().catch(() => undefined);
  }
});
