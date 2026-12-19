// Real-PostgreSQL verifier for migration 0269 (INTEL-SEMANTIC-REVIEW-01, ARC 1 Stage 1 closure; the Product Owner's
// "QANDEEL — AI-01 Disclosure Approval & Stage 1 Closure", 2026-12-17): the APPROVED provider disclosures are installed
// byte-exact, and requiring people to agree is a SEPARATE operator act that stays off. Synthetic persons only: no provider is
// called and no conversation content exists in this file. Every scenario that starts enforcement or records an act runs
// inside a transaction that is ROLLED BACK.
//
//   C1  the catalogue: exactly the three approved texts, current, byte-equal to the API's and the phone's rows (A-01 … A-10,
//       A-02 without «عند توفرها» / "once they are available"), approved with their SHA-256 and {DEEPSEEK, OPENAI}
//   C2  installation is not enforcement: nothing enforced; every person covered for every service and provider (the
//       transition); the view serves no text and asks nothing; an act answers VERSION_NOT_CURRENT
//   C3  the enforcement register and its operator act are no application role's; a row is never changed or removed; a
//       service is enforced once
//   S1  enforcement started for the replies only (rolled back): not asked - refused, the view serves the approved text and
//       asks; agreed - covered; declined (withdrawn) - refused; the other services stay in the transition (independence)
//   S2  the Shared World rule (APPROVED): covered only when every current member agreed; a member who has not agreed joins -
//       processing stops; a member withdraws - processing stops
//   N1  NEGATIVE CONTROL: without the in-force condition (0265's state, rolled back), installing the texts alone would have
//       refused every person who had not agreed - the separation is what keeps the current conversations running
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import process from 'node:process';
import pg from 'pg';
import { createScenarioReport } from './verifier-scenarios.mjs';
import { runVerifier } from './public-runtime-verifier-support.mjs';

const a = new pg.Client({ connectionString: process.env.DATABASE_URL });
const q = (sql, v = []) => a.query(sql, v);
const rows = async (sql, v = []) => (await a.query(sql, v)).rows;
const one = async (sql, v = []) => (await rows(sql, v))[0];
const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
const SERVICES = ['REPLY', 'SHARED_WORLD', 'PUBLIC_WORLD'];
const PROVIDERS = ['DEEPSEEK', 'OPENAI'];
const IDS = { REPLY: 4, SHARED_WORLD: 3, PUBLIC_WORLD: 3 };
const COVERED_FN = 'public.server_provider_disclosure_covered_v1';

async function server(sql, v = []) {
  await q('SET ROLE service_role');
  try { return (await q(sql, v)).rows; } finally { await q('RESET ROLE').catch(() => undefined); }
}
async function rolled(work) {
  await q('BEGIN');
  try { return await work(); } finally { await q('ROLLBACK').catch(() => undefined); }
}
async function person() {
  const id = randomUUID();
  await q('INSERT INTO auth.users(id) VALUES ($1)', [id]);
  return id;
}
const covered = async (u, service, provider, world = null) =>
  (await server(`SELECT ${COVERED_FN}($1, $2, $3, $4) AS c`, [u, service, provider, world]))[0].c;
const decide = async (u, service, version, decision) =>
  (await server('SELECT outcome FROM public.server_decide_provider_disclosure_v1($1, $2, $3, $4, $5)', [u, randomUUID(), service, version, decision]))[0].outcome;
const view = (u) => server('SELECT * FROM public.server_provider_disclosure_view_v1($1)', [u]);
const enforce = async (service) => (await one('SELECT disclosure_private.start_enforcement_v1($1, $2) AS r', [service, 'VERIFY_0269 (rolled back)'])).r;
// RE-ANCHORED by ANDEEL FULL IDENTITY MIGRATION-01 (migration 0280, 2026-12-19, the Product Owner's D-1; a declared re-anchor):
// 0280 approves and installs V2 of each text - V1 with the product name alone changed - as current, providers unchanged,
// enforcement untouched (OFF); V1 stays installed as history. Every act below is on the current version (V2 once 0280 is
// applied, V1 before); verify-migration-0280 proves V2 and its re-ask.
let CURRENT_SUFFIX = 'V1';
const version = (service) => `PROVIDER_DISCLOSURE_${service}_${CURRENT_SUFFIX}`;
const refusal = async (work) => { await q('SAVEPOINT r'); try { await work(); return null; } catch (e) { return e.message; } finally { await q('ROLLBACK TO SAVEPOINT r'); } };
/** A Shared World's membership episodes (FKs set aside: the World's own rows are not under test here). */
async function join(worldId, user) {
  await q("SET LOCAL session_replication_role = 'replica'");
  await q(`INSERT INTO public.shared_world_membership_episodes (id, world_id, user_id, joined_at, ended_at, end_reason)
           VALUES ($1, $2, $3, clock_timestamp() - interval '1 day', NULL, NULL)`, [randomUUID(), worldId, user]);
  await q("SET LOCAL session_replication_role = 'origin'");
}

async function catalogue(report) {
  await report.section('C1 the catalogue: exactly the three approved texts, byte-equal to the API and the phone rows', async () => {
    const api = read('../apps/api/src/model-router/provider-disclosure-text.ts');
    const phone = read('../apps/mobile/src/understanding/provider-disclosure-copy.ts');
    for (const source of [api, phone]) assert.match(source, /status: 'APPROVED \(Arabic and English\)/u, 'the copy is APPROVED');
    const all = await rows(`SELECT t.service, t.version, t.text_ar, t.text_en, t.providers, t.is_current,
      a.text_ar_sha256 = t.text_ar_sha256 AND a.text_en_sha256 = t.text_en_sha256 AND a.providers = t.providers AS approved
      FROM disclosure_private.texts t JOIN disclosure_private.approved_texts a USING (service, version) ORDER BY t.service, t.version`);
    const v2 = all.some((r) => r.version.endsWith('_V2'));
    if (v2) {
      CURRENT_SUFFIX = 'V2';
      assert.deepEqual(all.filter((r) => r.version.endsWith('_V1')).map((r) => [r.service, r.version, r.is_current, r.approved, r.providers]),
        ['PUBLIC_WORLD', 'REPLY', 'SHARED_WORLD'].map((s) => [s, `PROVIDER_DISCLOSURE_${s}_V1`, false, true, PROVIDERS]), '0280: V1 is approved history, no longer current');
    }
    const installed = all.filter((r) => r.is_current);
    assert.deepEqual(installed.map((r) => [r.service, r.version, r.is_current, r.approved, r.providers]),
      ['PUBLIC_WORLD', 'REPLY', 'SHARED_WORLD'].map((s) => [s, version(s), true, true, PROVIDERS]));
    assert.equal(Number((await one('SELECT count(*) n FROM disclosure_private.approved_texts')).n), v2 ? 6 : 3, v2 ? 'six approvals (V1 and V2)' : 'three approvals');
    const escaped = (line) => `'${line.replace(/'/gu, '\\\'')}'`;
    for (const r of installed) {
      const [ar, en] = [r.text_ar.split('\n\n'), r.text_en.split('\n\n')];
      assert.equal(ar.length, IDS[r.service], `${r.service}: its rows`);
      assert.equal(en.length, IDS[r.service], `${r.service}: its rows (en)`);
      for (const line of [...ar, ...en]) {
        const deletion = line === ar.at(-1) || line === en.at(-1);
        for (const [name, source] of [['API', api], ['phone', phone]]) {
          assert.ok(source.includes(escaped(line)) || (deletion && r.service !== 'REPLY'), `${r.service} ${name} carries "${line.slice(0, 30)}"`);
        }
      }
    }
    const reply = installed.find((r) => r.service === 'REPLY');
    assert.ok(!reply.text_ar.includes('عند توفرها') && !reply.text_en.includes('once they are available'), 'A-02 as approved');
    assert.ok(reply.text_ar.includes('وفي المكالمات، تُرسل') && reply.text_en.includes('and in calls, your message'), 'A-02 as approved');
  });

  await report.section('C2 installation is not enforcement: nothing enforced, every person covered, nothing shown or asked', async () => {
    assert.equal(Number((await one('SELECT count(*) n FROM disclosure_private.enforcement')).n), 0, 'no service enforced');
    await rolled(async () => {
      const u = await person();
      for (const service of SERVICES) for (const provider of PROVIDERS) assert.equal(await covered(u, service, provider), true, `${service} ${provider}`);
      assert.deepEqual((await view(u)).map((r) => [r.service, r.state, r.current_version, r.text_ar, r.ask_now]),
        SERVICES.map((s) => [s, 'NOT_INSTALLED', null, null, false]), 'nothing served, nothing asked');
      for (const service of SERVICES) assert.equal(await decide(u, service, version(service), 'AGREED'), 'VERSION_NOT_CURRENT', `${service}: no act`);
    });
  });

  await report.section('C3 the enforcement register and its act are no application role\'s; immutable; enforced once', async () => {
    assert.deepEqual(await rows(`SELECT r.rolname, p.proname FROM pg_roles r CROSS JOIN pg_proc p
      WHERE r.rolname IN ('anon', 'authenticated', 'service_role') AND p.pronamespace = 'disclosure_private'::regnamespace
        AND has_function_privilege(r.rolname, p.oid, 'EXECUTE')`), [], 'no application role executes an internal');
    assert.deepEqual(await rows(`SELECT r.rolname FROM pg_roles r WHERE r.rolname IN ('anon', 'authenticated', 'service_role')
      AND has_table_privilege(r.rolname, 'disclosure_private.enforcement', 'SELECT,INSERT,UPDATE,DELETE')`), [], 'nor reads or writes the register');
    await rolled(async () => {
      assert.equal(await enforce('PUBLIC_WORLD'), 'ENFORCED');
      assert.match(await refusal(() => enforce('PUBLIC_WORLD')) ?? '', /disclosure_enforcement_pk/u, 'once');
      assert.equal(await refusal(() => q("UPDATE disclosure_private.enforcement SET reference = 'x'")), 'PROVIDER_DISCLOSURE_RECORD_IS_IMMUTABLE');
      assert.equal(await refusal(() => q('DELETE FROM disclosure_private.enforcement')), 'PROVIDER_DISCLOSURE_RECORD_IS_IMMUTABLE');
    });
  });
}

async function scenarios(report) {
  await report.section('S1 the replies enforced (rolled back): asked, agreed - covered, withdrawn - refused; the others unchanged', async () => {
    await rolled(async () => {
      assert.equal(await enforce('REPLY'), 'ENFORCED');
      const u = await person();
      assert.equal(await covered(u, 'REPLY', 'OPENAI'), false, 'not asked yet');
      const [reply] = await view(u);
      assert.deepEqual([reply.state, reply.current_version, reply.ask_now], ['NOT_ASKED', version('REPLY'), true]);
      const [{ text_ar }] = await rows("SELECT text_ar FROM disclosure_private.texts WHERE service = 'REPLY' AND version = $1", [version('REPLY')]);
      assert.equal(reply.text_ar, text_ar, 'the approved text is served');
      assert.equal(await decide(u, 'REPLY', version('REPLY'), 'AGREED'), 'AGREED');
      for (const provider of PROVIDERS) assert.equal(await covered(u, 'REPLY', provider), true, provider);
      assert.equal(await decide(u, 'REPLY', version('REPLY'), 'DECLINED'), 'DECLINED');
      assert.equal(await covered(u, 'REPLY', 'DEEPSEEK'), false, 'withdrawn');
      for (const service of ['SHARED_WORLD', 'PUBLIC_WORLD']) assert.equal(await covered(u, service, 'OPENAI'), true, `${service}: still the transition`);
    });
  });

  await report.section('S2 the Shared World rule: every current member agreed; a non-agreeing joiner or a withdrawal stops it', async () => {
    await rolled(async () => {
      assert.equal(await enforce('SHARED_WORLD'), 'ENFORCED');
      const [x, y, z] = [await person(), await person(), await person()];
      const w = randomUUID();
      await join(w, x); await join(w, y);
      assert.equal(await decide(x, 'SHARED_WORLD', version('SHARED_WORLD'), 'AGREED'), 'AGREED');
      assert.equal(await covered(x, 'SHARED_WORLD', 'OPENAI', w), false, 'y has not agreed');
      assert.equal(await decide(y, 'SHARED_WORLD', version('SHARED_WORLD'), 'AGREED'), 'AGREED');
      assert.equal(await covered(x, 'SHARED_WORLD', 'OPENAI', w), true, 'every current member agreed');
      await join(w, z);
      assert.equal(await covered(x, 'SHARED_WORLD', 'OPENAI', w), false, 'z joined without agreeing: processing stops');
      assert.equal(await decide(z, 'SHARED_WORLD', version('SHARED_WORLD'), 'AGREED'), 'AGREED');
      assert.equal(await covered(y, 'SHARED_WORLD', 'DEEPSEEK', w), true, 'z agreed: processing resumes');
      assert.equal(await decide(y, 'SHARED_WORLD', version('SHARED_WORLD'), 'DECLINED'), 'DECLINED');
      assert.equal(await covered(x, 'SHARED_WORLD', 'OPENAI', w), false, 'y withdrew: processing stops');
    });
  });
}

async function controls(report) {
  await report.section('N1 NEGATIVE CONTROL: without the in-force condition, installing alone would refuse everyone not agreed', async () => {
    await rolled(async () => {
      const u = await person();
      assert.equal(await covered(u, 'REPLY', 'OPENAI'), true);
      const [{ def }] = await rows("SELECT pg_get_functiondef('disclosure_private.state_v1(uuid,text)'::regprocedure) AS def");
      const clause = ' AND disclosure_private.in_force_v1(p_service)';
      assert.ok(def.includes(clause), 'the in-force condition');
      await q(def.replace(clause, ''));
      assert.equal(await covered(u, 'REPLY', 'OPENAI'), false, 'the condition is what keeps the transition');
    });
  });
}

runVerifier('0269', async (setStage) => {
  await a.connect();
  await q("SET lock_timeout = '20s'"); await q("SET statement_timeout = '120s'");
  const report = createScenarioReport('0269', {
    query: q,
    restore: async () => { await q('ROLLBACK').catch(() => undefined); await q('RESET ROLE').catch(() => undefined); },
  });
  setStage('catalogue'); await catalogue(report);
  setStage('scenarios'); await scenarios(report);
  setStage('controls'); await controls(report);
  setStage('final');
  await report.section('Z the run left nothing: no enforcement, no act', async () => {
    assert.equal(Number((await one('SELECT count(*) n FROM disclosure_private.enforcement')).n), 0);
    assert.equal(Number((await one('SELECT count(*) n FROM disclosure_private.decisions')).n), 0);
  });
  report.print();
  report.assertAllPassed();
}, async () => {
  try { await q('ROLLBACK').catch(() => undefined); } finally {
    await a.end().catch(() => undefined);
  }
});
