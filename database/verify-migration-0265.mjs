// Real-PostgreSQL verifier for migration 0265 (INTEL-SEMANTIC-REVIEW-01, ARC 1 G2 Final Acceptance Directions, item AI-01:
// the provider disclosures of the reply, the Shared World and the Public World, each bound to its own agreement before data
// is sent). Synthetic persons only: no provider is called and no conversation content exists in this file. Every scenario
// that approves or installs a text runs inside a transaction that is ROLLED BACK: the catalogue stays EMPTY (0265 installs
// nothing; the texts are PROPOSED).
//
//   C0  catalogue: empty registers; internals no application role's; the three server functions service_role's only; with
//       nothing installed every service answers covered (the transition) and the view says NOT_INSTALLED, nothing asked
//   C1  0265's deploy guard passes on the empty state and REFUSES once anything is approved or installed
//   C2  the API and the phone carry the same PROPOSED texts, row for row; each names OpenAI and DeepSeek in both languages
//   I1  the installation guard: an unapproved text, a wrong digest, wrong providers, a text naming a provider it does not
//       list (or not naming one it lists) - refused; the approved PROPOSED texts install with {DEEPSEEK, OPENAI};
//       approvals immutable; a text immutable except its retirement
//   S1  installed, not agreed (NOT_ASKED) - refused; declined - refused; agreed - covered for each named provider; an
//       unknown person or provider - refused; invalid arguments raise
//   S2  a provider the agreed text does not name - refused (a text naming only OpenAI: DeepSeek refused)
//   S3  re-ask: a newer version makes the agreement VERSION_NOT_CURRENT (refused) until the person agrees to it; an act on
//       the old version answers VERSION_NOT_CURRENT
//   S4  INDEPENDENCE: the analysis consent refused (installed, not granted) while the reply is agreed - the reply is covered;
//       the reply declined while the analysis consent covers - the analysis answer is unchanged
//   S5  SHARED_WORLD (PROPOSED rule): covered only when the requester is a current member and every current member agreed;
//       a former member does not count; no World or an unknown World - refused
//   S6  the person's act: idempotent per command; a reused command for another act conflicts; append-only; the view
//   N1  NEGATIVE CONTROL: without the agreement condition (rolled back), the not-agreed person would be covered
//   N2  NEGATIVE CONTROL: without the installation guard (rolled back), an unapproved text would install
//   N3  NEGATIVE CONTROL: without the members' rule (rolled back), a World with a non-agreeing member would be covered
//   E1  the account erasure removes the person's acts; nothing remains
import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import process from 'node:process';
import pg from 'pg';
import { createScenarioReport } from './verifier-scenarios.mjs';
import { runVerifier } from './public-runtime-verifier-support.mjs';

const a = new pg.Client({ connectionString: process.env.DATABASE_URL });
const q = (sql, v = []) => a.query(sql, v);
const rows = async (sql, v = []) => (await a.query(sql, v)).rows;
const one = async (sql, v = []) => (await rows(sql, v))[0];
const sha = (text) => createHash('sha256').update(text, 'utf8').digest('hex');
const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
const MIGRATION = read('./migrations/0265_intel_semantic_review_01_provider_disclosures_v1.sql');
const COVERED_FN = 'public.server_provider_disclosure_covered_v1(uuid,text,text,uuid)';
const SERVICES = ['REPLY', 'SHARED_WORLD', 'PUBLIC_WORLD'];
const SERVER_FNS = [COVERED_FN, 'public.server_provider_disclosure_view_v1(uuid)', 'public.server_decide_provider_disclosure_v1(uuid,uuid,text,text,text)'];

/** The PROPOSED texts, as the phone's copy module writes them (C2 proves the API carries the same rows). */
function proposedTexts() {
  const mobile = read('../apps/mobile/src/understanding/provider-disclosure-copy.ts');
  const unquote = (literal) => literal.slice(1, -1).replace(/\\'/gu, '\'');
  const deletion = mobile.match(/const DELETION = \{ ar: ('(?:[^'\\]|\\.)*'), en: ('(?:[^'\\]|\\.)*') \};/u);
  assert.ok(deletion, 'the phone\'s shared deletion sentence');
  const texts = {};
  for (const service of SERVICES) {
    const start = mobile.indexOf(`  ${service}: Object.freeze({`);
    assert.ok(start > 0, `the phone's ${service} block`);
    const block = mobile.slice(start, mobile.indexOf('    ]),', start));
    // RE-ANCHORED by ANDEEL FULL IDENTITY MIGRATION-01 (migration 0280, 2026-12-19, the Product Owner's D-1; a declared
    // re-anchor): the phone carries V2 - V1 with the product name alone changed. 0265's mechanics are version-agnostic, so
    // this file installs the phone's words under 0265's own first version, V1 (shipped keeps the phone's own version).
    const shipped = block.match(/version: '([A-Z_0-9]+)'/u)[1];
    const version = shipped.replace(/_V2$/u, '_V1');
    const parsed = [];
    for (const match of block.matchAll(/\{ id: '(A-\d\d)', (?:\.\.\.DELETION|ar: ('(?:[^'\\]|\\.)*'), en: ('(?:[^'\\]|\\.)*'))/gu)) {
      parsed.push(match[2] === undefined ? { id: match[1], ar: unquote(deletion[1]), en: unquote(deletion[2]) } : { id: match[1], ar: unquote(match[2]), en: unquote(match[3]) });
    }
    // The long rows are written on their own lines: id, then ar, then en.
    for (const match of block.matchAll(/id: '(A-\d\d)',\n\s+ar: ('(?:[^'\\]|\\.)*'),\n\s+en: ('(?:[^'\\]|\\.)*'),/gu)) parsed.push({ id: match[1], ar: unquote(match[2]), en: unquote(match[3]) });
    parsed.sort((x, y) => x.id.localeCompare(y.id));
    texts[service] = { version, shipped, rows: parsed, ar: parsed.map((r) => r.ar).join('\n\n'), en: parsed.map((r) => r.en).join('\n\n') };
  }
  return texts;
}
const TEXTS = proposedTexts();
const PROVIDERS = ['DEEPSEEK', 'OPENAI'];

async function server(sql, v = []) {
  await q('SET ROLE service_role');
  try { return (await q(sql, v)).rows; } finally { await q('RESET ROLE').catch(() => undefined); }
}
// RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 Stage 1 closure (2026-12-17; a declared re-anchor): 0269 installs the
// APPROVED texts and adds enforcement as a separate act (off). This file proves 0265 as written, so each rolled-back scenario
// starts from 0265's own state: the installed texts and approvals are set aside inside the transaction (triggers held, the
// table owner's act, rolled back), and every service is enforced, so that an installed text is in force exactly as under
// 0265. Outside the transactions the base is 0269's (three approvals, three texts, no act). 0269's own verifier proves the rest.
const WITH_0269 = async () => (await one("SELECT to_regclass('disclosure_private.enforcement') IS NOT NULL AS x")).x;
const BASE = { approved_texts: 0, texts: 0, decisions: 0 };
async function as0265() {
  if (!(await WITH_0269())) return;
  await q('ALTER TABLE disclosure_private.texts DISABLE TRIGGER disclosure_texts_immutable');
  await q('ALTER TABLE disclosure_private.approved_texts DISABLE TRIGGER disclosure_approved_texts_immutable');
  await q('DELETE FROM disclosure_private.texts'); await q('DELETE FROM disclosure_private.approved_texts');
  await q('ALTER TABLE disclosure_private.texts ENABLE TRIGGER disclosure_texts_immutable');
  await q('ALTER TABLE disclosure_private.approved_texts ENABLE TRIGGER disclosure_approved_texts_immutable');
  await q("INSERT INTO disclosure_private.enforcement (service, reference) SELECT s, 'VERIFY_0265 as 0265 (rolled back)' FROM unnest(ARRAY['REPLY', 'SHARED_WORLD', 'PUBLIC_WORLD']) s");
}
/** One scenario, rolled back whatever happens: nothing it approves, installs or records survives. */
async function rolled(work) {
  await q('BEGIN');
  try { await as0265(); return await work(); } finally { await q('ROLLBACK').catch(() => undefined); }
}
async function person() {
  const id = randomUUID();
  await q('INSERT INTO auth.users(id) VALUES ($1)', [id]);
  return id;
}
const approve = (service, version, ar, en, providers) =>
  q('SELECT disclosure_private.record_approval_v1($1, $2, $3, $4, $5::text[], $6)', [service, version, sha(ar), sha(en), providers, 'VERIFY_0265 synthetic approval']);
const install = (service, version, ar, en, providers) => q('SELECT disclosure_private.install_text_v1($1, $2, $3, $4, $5::text[]) AS r', [service, version, ar, en, providers]);
/** Approves and installs the PROPOSED text of a service (in a rolled-back scenario only). */
async function installProposed(service) {
  const text = TEXTS[service];
  await approve(service, text.version, text.ar, text.en, PROVIDERS);
  assert.equal((await install(service, text.version, text.ar, text.en, PROVIDERS)).rows[0].r, 'INSTALLED');
  return text.version;
}
const covered = async (u, service, provider, world = null) =>
  (await server(`SELECT ${COVERED_FN.split('(')[0]}($1, $2, $3, $4) AS c`, [u, service, provider, world]))[0].c;
const decide = async (u, service, version, decision, command = randomUUID()) =>
  (await server('SELECT outcome FROM public.server_decide_provider_disclosure_v1($1, $2, $3, $4, $5)', [u, command, service, version, decision]))[0].outcome;
const view = (u) => server('SELECT * FROM public.server_provider_disclosure_view_v1($1)', [u]);
const sqlState = async (work) => { try { await work(); return null; } catch (e) { return e.message; } };
/** Runs 0265's deploy guard (section 5) as written; null when it passes, its message when it refuses. */
async function guardRefusal() {
  const start = MIGRATION.indexOf('DO $$\nDECLARE\n  v_unapproved');
  const end = MIGRATION.indexOf('END$$;', start) + 'END$$;'.length;
  assert.ok(start > 0 && end > start, 'the deploy guard block');
  await q('SAVEPOINT guard');
  try { await q(MIGRATION.slice(start, end)); return null; } catch (e) { return e.message; } finally { await q('ROLLBACK TO SAVEPOINT guard'); }
}
/** A Shared World and its membership episodes (FKs set aside: the World's own rows are not under test here). */
async function world(members) {
  const id = randomUUID();
  await q("SET LOCAL session_replication_role = 'replica'");
  for (const [user, ended] of members) {
    await q(`INSERT INTO public.shared_world_membership_episodes (id, world_id, user_id, joined_at, ended_at, end_reason)
             VALUES ($1, $2, $3, clock_timestamp() - interval '1 day', $4, $5)`, [randomUUID(), id, user, ended ? new Date() : null, ended ? 'LEFT' : null]);
  }
  await q("SET LOCAL session_replication_role = 'origin'");
  return id;
}

async function catalogue(report) {
  await report.section('C0 catalogue: empty; internals no application role\'s; server functions service_role only; the transition answers covered', async () => {
    for (const table of ['approved_texts', 'texts', 'decisions']) {
      assert.equal(Number((await one(`SELECT count(*) n FROM disclosure_private.${table}`)).n), BASE[table], `${table}: the base`);
    }
    assert.deepEqual(await rows(`SELECT r.rolname, p.proname FROM pg_roles r CROSS JOIN pg_proc p
      WHERE r.rolname IN ('anon', 'authenticated', 'service_role') AND p.pronamespace = 'disclosure_private'::regnamespace
        AND has_function_privilege(r.rolname, p.oid, 'EXECUTE')`), [], 'no application role executes an internal');
    assert.deepEqual(await rows(`SELECT r.rolname, c.relname FROM pg_roles r CROSS JOIN pg_class c
      WHERE r.rolname IN ('anon', 'authenticated', 'service_role') AND c.relnamespace = 'disclosure_private'::regnamespace AND c.relkind = 'r'
        AND has_table_privilege(r.rolname, c.oid, 'SELECT,INSERT,UPDATE,DELETE')`), [], 'no application role reads or writes a table');
    for (const fn of SERVER_FNS) {
      assert.deepEqual(await one(`SELECT p.prosecdef d, has_function_privilege('service_role', p.oid, 'EXECUTE') s,
        has_function_privilege('authenticated', p.oid, 'EXECUTE') au, has_function_privilege('anon', p.oid, 'EXECUTE') an
        FROM pg_proc p WHERE p.oid = $1::regprocedure`, [fn]), { d: true, s: true, au: false, an: false }, fn);
    }
    await rolled(async () => {
      const u = await person();
      for (const service of SERVICES) {
        for (const provider of PROVIDERS) assert.equal(await covered(u, service, provider), true, `${service} ${provider}: the transition`);
      }
      assert.deepEqual((await view(u)).map((r) => [r.service, r.state, r.current_version, r.text_ar, r.ask_now]),
        SERVICES.map((service) => [service, 'NOT_INSTALLED', null, null, false]), 'nothing installed, nothing asked');
    });
  });

  await report.section('C1 0265\'s deploy guard passes on the empty state and refuses once anything is approved or installed', async () => {
    await rolled(async () => {
      assert.equal(await guardRefusal(), null, 'passes on the empty state');
      await installProposed('REPLY');
      assert.match(await guardRefusal() ?? '', /must stay EMPTY/u, 'refuses an installed text');
    });
  });

  await report.section('C2 the API and the phone carry the same PROPOSED texts row for row; each names OpenAI and DeepSeek in both languages', async () => {
    const api = read('../apps/api/src/model-router/provider-disclosure-text.ts');
    // RE-ANCHORED (0269, 2026-12-17; declared): the texts were APPROVED and installed by 0269.
    assert.match(api, (await WITH_0269()) ? /status: 'APPROVED \(Arabic and English\)/u : /status: 'PROPOSED \(Arabic and English\)/u, 'the API copy status');
    const ids = [...api.matchAll(/id: '(A-\d\d)'/gu)].map((m) => m[1]);
    assert.deepEqual(ids, ['A-01', 'A-02', 'A-03', 'A-04', 'A-05', 'A-06', 'A-07', 'A-08', 'A-09', 'A-10'], 'the API rows, in order');
    for (const service of SERVICES) {
      const text = TEXTS[service];
      assert.equal(text.version, `PROVIDER_DISCLOSURE_${service}_V1`);
      assert.ok(api.includes(`version: '${text.shipped}', providers: Object.freeze(['DEEPSEEK', 'OPENAI'] as const)`), `${service}: the API names both providers`);
      for (const row of text.rows) for (const line of [row.ar, row.en]) assert.ok(api.includes(`'${line.replace(/'/gu, '\\\'')}'`), `${row.id}: the API carries "${line.slice(0, 30)}"`);
      for (const language of ['ar', 'en']) for (const name of ['OpenAI', 'DeepSeek']) assert.ok(text[language].includes(name), `${service} ${language} names ${name}`);
    }
    assert.deepEqual(TEXTS.REPLY.rows.map((r) => r.id), ['A-01', 'A-02', 'A-03', 'A-04']);
    assert.deepEqual(TEXTS.SHARED_WORLD.rows.map((r) => r.id), ['A-05', 'A-06', 'A-07']);
    assert.deepEqual(TEXTS.PUBLIC_WORLD.rows.map((r) => r.id), ['A-08', 'A-09', 'A-10']);
  });
}

async function installation(report) {
  await report.section('I1 the installation guard refuses what is not exactly approved; the PROPOSED texts install; records immutable', async () => {
    await rolled(async () => {
      const { version, ar, en } = TEXTS.PUBLIC_WORLD;
      const refused = async (work) => { await q('SAVEPOINT i'); const m = await sqlState(work); await q('ROLLBACK TO SAVEPOINT i'); return m; };
      assert.equal(await refused(() => install('PUBLIC_WORLD', version, ar, en, PROVIDERS)), 'PROVIDER_DISCLOSURE_TEXT_NOT_APPROVED', 'unapproved');
      await approve('PUBLIC_WORLD', version, ar, en, PROVIDERS);
      assert.equal(await refused(() => install('PUBLIC_WORLD', version, ar, `${en} `, PROVIDERS)), 'PROVIDER_DISCLOSURE_TEXT_NOT_APPROVED', 'one character more');
      assert.equal(await refused(() => install('PUBLIC_WORLD', version, ar, en, ['OPENAI'])), 'PROVIDER_DISCLOSURE_TEXT_NOT_APPROVED', 'other providers');
      const onlyOpenAi = { ar: 'نص اصطناعي يذكر OpenAI وDeepSeek', en: 'Synthetic text naming OpenAI and DeepSeek' };
      await approve('REPLY', 'PROVIDER_DISCLOSURE_REPLY_V7', onlyOpenAi.ar, onlyOpenAi.en, ['OPENAI']);
      assert.equal(await refused(() => install('REPLY', 'PROVIDER_DISCLOSURE_REPLY_V7', onlyOpenAi.ar, onlyOpenAi.en, ['OPENAI'])),
        'PROVIDER_DISCLOSURE_TEXT_PROVIDERS_MISMATCH', 'a provider named but not listed');
      await approve('REPLY', 'PROVIDER_DISCLOSURE_REPLY_V8', 'نص اصطناعي يذكر OpenAI', 'Synthetic text', ['OPENAI']);
      assert.equal(await refused(() => install('REPLY', 'PROVIDER_DISCLOSURE_REPLY_V8', 'نص اصطناعي يذكر OpenAI', 'Synthetic text', ['OPENAI'])),
        'PROVIDER_DISCLOSURE_TEXT_PROVIDERS_MISMATCH', 'a listed provider not named in one language');
      for (const service of ['REPLY', 'SHARED_WORLD']) await installProposed(service);
      assert.equal((await install('PUBLIC_WORLD', version, ar, en, PROVIDERS)).rows[0].r, 'INSTALLED', 'exactly the approved text installs');
      assert.equal(await refused(() => q("UPDATE disclosure_private.approved_texts SET approval_reference = 'x'")), 'PROVIDER_DISCLOSURE_RECORD_IS_IMMUTABLE');
      assert.equal(await refused(() => q("UPDATE disclosure_private.texts SET text_en = 'x' WHERE service = 'REPLY'")), 'PROVIDER_DISCLOSURE_TEXT_IS_IMMUTABLE');
      assert.equal(await refused(() => q("DELETE FROM disclosure_private.texts WHERE service = 'REPLY'")), 'PROVIDER_DISCLOSURE_TEXT_IS_IMMUTABLE');
      assert.deepEqual(await rows('SELECT service, providers FROM disclosure_private.texts WHERE is_current ORDER BY service'),
        [{ service: 'PUBLIC_WORLD', providers: PROVIDERS }, { service: 'REPLY', providers: PROVIDERS }, { service: 'SHARED_WORLD', providers: PROVIDERS }]);
    });
  });
}

async function scenarios(report) {
  await report.section('S1 installed: not agreed and declined refused; agreed covered for each named provider; unknown refused; invalid raises', async () => {
    await rolled(async () => {
      const version = await installProposed('REPLY');
      const [never, declined, agreed] = [await person(), await person(), await person()];
      assert.equal(await decide(declined, 'REPLY', version, 'DECLINED'), 'DECLINED');
      assert.equal(await decide(agreed, 'REPLY', version, 'AGREED'), 'AGREED');
      for (const provider of PROVIDERS) {
        assert.equal(await covered(never, 'REPLY', provider), false, `not agreed (${provider}): nothing may be sent`);
        assert.equal(await covered(declined, 'REPLY', provider), false, `declined (${provider})`);
        assert.equal(await covered(agreed, 'REPLY', provider), true, `agreed (${provider}): sent`);
      }
      assert.equal(await covered(agreed, 'REPLY', 'GEMINI'), false, 'a provider no text names');
      assert.equal(await covered(randomUUID(), 'REPLY', 'OPENAI'), false, 'an unknown person');
      assert.equal(await covered(agreed, 'PUBLIC_WORLD', 'OPENAI'), true, 'another service, still in its transition');
      for (const args of [[agreed, 'ANALYSIS', 'OPENAI', null], [agreed, 'REPLY', null, null], [agreed, 'REPLY', 'OPENAI', randomUUID()]]) {
        await q('SAVEPOINT s');
        assert.match(await sqlState(() => covered(...args)) ?? '', /PROVIDER_DISCLOSURE_REQUEST_INVALID/u, JSON.stringify(args.slice(1)));
        await q('ROLLBACK TO SAVEPOINT s');
      }
    });
  });

  await report.section('S2 a provider the agreed text does not name is refused (a text naming only OpenAI: DeepSeek refused)', async () => {
    await rolled(async () => {
      const text = { ar: 'قنديل في العالم العام - نص اصطناعي يذكر OpenAI', en: 'ANDEEL in Public World - synthetic text naming OpenAI' };
      await approve('PUBLIC_WORLD', 'PROVIDER_DISCLOSURE_PUBLIC_WORLD_V2', text.ar, text.en, ['OPENAI']);
      await install('PUBLIC_WORLD', 'PROVIDER_DISCLOSURE_PUBLIC_WORLD_V2', text.ar, text.en, ['OPENAI']);
      const u = await person();
      assert.equal(await decide(u, 'PUBLIC_WORLD', 'PROVIDER_DISCLOSURE_PUBLIC_WORLD_V2', 'AGREED'), 'AGREED');
      assert.equal(await covered(u, 'PUBLIC_WORLD', 'OPENAI'), true);
      assert.equal(await covered(u, 'PUBLIC_WORLD', 'DEEPSEEK'), false, 'DeepSeek is not named: refused');
    });
  });

  await report.section('S3 re-ask: a newer version is VERSION_NOT_CURRENT (refused) until agreed; an act on the old version is refused', async () => {
    await rolled(async () => {
      const v1 = await installProposed('REPLY');
      const u = await person();
      assert.equal(await decide(u, 'REPLY', v1, 'AGREED'), 'AGREED');
      const v2 = { ar: `${TEXTS.REPLY.ar}\n\nفقرة اصطناعية.`, en: `${TEXTS.REPLY.en}\n\nA synthetic paragraph.` };
      await approve('REPLY', 'PROVIDER_DISCLOSURE_REPLY_V2', v2.ar, v2.en, PROVIDERS);
      await install('REPLY', 'PROVIDER_DISCLOSURE_REPLY_V2', v2.ar, v2.en, PROVIDERS);
      assert.equal(await covered(u, 'REPLY', 'OPENAI'), false, 'agreed to V1 only: refused under V2');
      assert.deepEqual((await view(u)).filter((r) => r.service === 'REPLY').map((r) => [r.state, r.decided_version, r.current_version, r.ask_now]),
        [['VERSION_NOT_CURRENT', v1, 'PROVIDER_DISCLOSURE_REPLY_V2', true]]);
      assert.equal(await decide(u, 'REPLY', v1, 'AGREED'), 'VERSION_NOT_CURRENT', 'an act on the old version');
      assert.equal(await decide(u, 'REPLY', 'PROVIDER_DISCLOSURE_REPLY_V2', 'AGREED'), 'AGREED');
      assert.equal(await covered(u, 'REPLY', 'OPENAI'), true);
    });
  });

  await report.section('S4 INDEPENDENCE: analysis refused, reply agreed - the reply is covered; reply declined - the analysis answer is unchanged', async () => {
    await rolled(async () => {
      const version = await installProposed('REPLY');
      const [agreed, declined] = [await person(), await person()];
      assert.equal(await decide(agreed, 'REPLY', version, 'AGREED'), 'AGREED');
      assert.equal(await decide(declined, 'REPLY', version, 'DECLINED'), 'DECLINED');
      const analysisOf = async (u, provider) => (await server('SELECT public.server_cognitive_provider_covered_v1($1, $2) AS c', [u, provider]))[0].c;
      // The analysis consent in its transition (nothing installed): 0257 covers OpenAI for everyone - declining the reply changes nothing.
      assert.deepEqual([await analysisOf(declined, 'OPENAI'), await analysisOf(agreed, 'OPENAI')], [true, true]);
      // A synthetic analysis text installed (rolled back), the person never granted it: analysis refused - the reply still covered.
      await q("SELECT * FROM cognition_private.install_consent_text_v2('COGNITIVE_ANALYSIS_V8', 'نص اصطناعي', 'synthetic', ARRAY['OPENAI', 'DEEPSEEK'])");
      assert.equal(await analysisOf(agreed, 'OPENAI'), false, 'the analysis consent refused');
      assert.equal(await covered(agreed, 'REPLY', 'OPENAI'), true, 'the reply is not blocked by the analysis refusal');
      assert.equal(await covered(agreed, 'REPLY', 'DEEPSEEK'), true);
      assert.equal(await covered(declined, 'REPLY', 'OPENAI'), false);
    });
  });

  await report.section('S5 SHARED_WORLD: the requester a current member and every current member agreed; former members do not count', async () => {
    await rolled(async () => {
      const version = await installProposed('SHARED_WORLD');
      const [x, y, former, outsider] = [await person(), await person(), await person(), await person()];
      const w = await world([[x, false], [y, false], [former, true]]);
      assert.equal(await decide(x, 'SHARED_WORLD', version, 'AGREED'), 'AGREED');
      assert.equal(await covered(x, 'SHARED_WORLD', 'DEEPSEEK', w), false, 'a current member has not agreed: refused');
      assert.equal(await decide(y, 'SHARED_WORLD', version, 'AGREED'), 'AGREED');
      assert.equal(await covered(x, 'SHARED_WORLD', 'DEEPSEEK', w), true, 'every current member agreed (the former member does not count)');
      assert.equal(await covered(x, 'SHARED_WORLD', 'DEEPSEEK'), false, 'no World: refused');
      assert.equal(await covered(x, 'SHARED_WORLD', 'DEEPSEEK', randomUUID()), false, 'an unknown World: refused');
      assert.equal(await decide(outsider, 'SHARED_WORLD', version, 'AGREED'), 'AGREED');
      assert.equal(await covered(outsider, 'SHARED_WORLD', 'DEEPSEEK', w), false, 'the requester is not a member: refused');
      assert.equal(await covered(y, 'SHARED_WORLD', 'OPENAI', w), true);
    });
  });

  await report.section('S6 the person\'s act: idempotent per command, a reused command conflicts, append-only; the view serves the text exactly', async () => {
    await rolled(async () => {
      const version = await installProposed('PUBLIC_WORLD');
      const u = await person();
      const command = randomUUID();
      assert.equal(await decide(u, 'PUBLIC_WORLD', version, 'DECLINED', command), 'DECLINED');
      assert.equal(await decide(u, 'PUBLIC_WORLD', version, 'DECLINED', command), 'DECLINED', 'the same command again');
      assert.equal(await decide(u, 'PUBLIC_WORLD', version, 'AGREED', command), 'COMMAND_CONFLICT', 'the command reused for another act');
      assert.equal(Number((await one('SELECT count(*) n FROM disclosure_private.decisions WHERE user_id = $1', [u])).n), 1);
      await q('SAVEPOINT s');
      assert.equal(await sqlState(() => q("UPDATE disclosure_private.decisions SET decision = 'AGREED' WHERE user_id = $1", [u])), 'PROVIDER_DISCLOSURE_RECORD_IS_IMMUTABLE');
      await q('ROLLBACK TO SAVEPOINT s');
      await q('SAVEPOINT s');
      assert.equal(await sqlState(() => q('DELETE FROM disclosure_private.decisions WHERE user_id = $1', [u])), 'PROVIDER_DISCLOSURE_RECORD_IS_IMMUTABLE');
      await q('ROLLBACK TO SAVEPOINT s');
      const [row] = (await view(u)).filter((r) => r.service === 'PUBLIC_WORLD');
      assert.deepEqual([row.state, row.ask_now, row.text_ar, row.text_en, row.text_ar_sha256, row.text_en_sha256, row.providers],
        ['DECLINED', false, TEXTS.PUBLIC_WORLD.ar, TEXTS.PUBLIC_WORLD.en, sha(TEXTS.PUBLIC_WORLD.ar), sha(TEXTS.PUBLIC_WORLD.en), PROVIDERS]);
      assert.equal(await decide(u, 'PUBLIC_WORLD', version, 'AGREED'), 'AGREED', 'a later act is a new command');
      assert.equal(await covered(u, 'PUBLIC_WORLD', 'OPENAI'), true);
    });
  });
}

/** Re-installs the covered function with one clause removed (inside the rolled-back scenario only). */
async function withoutClause(clause) {
  const [{ def }] = await rows('SELECT pg_get_functiondef($1::regprocedure) AS def', [COVERED_FN]);
  assert.equal(def.split(clause).length - 1, 1, 'the clause is in the function exactly once');
  await q(def.replace(clause, ''));
}

async function controls(report) {
  await report.section('N1 NEGATIVE CONTROL: without the agreement condition, the not-agreed person would be covered', async () => {
    await rolled(async () => {
      await installProposed('REPLY');
      const u = await person();
      assert.equal(await covered(u, 'REPLY', 'OPENAI'), false);
      await withoutClause("  IF v_state.state <> 'AGREED' OR NOT p_provider = ANY (v_state.current_providers) THEN RETURN false; END IF;\n");
      assert.equal(await covered(u, 'REPLY', 'OPENAI'), true, 'the condition is what refuses');
    });
  });

  await report.section('N2 NEGATIVE CONTROL: without the installation guard, an unapproved text would install', async () => {
    await rolled(async () => {
      await approve('REPLY', 'PROVIDER_DISCLOSURE_REPLY_V3', 'نص OpenAI', 'Text OpenAI', ['OPENAI']);
      await q('ALTER TABLE disclosure_private.texts DISABLE TRIGGER disclosure_texts_install_guarded');
      assert.equal((await install('REPLY', 'PROVIDER_DISCLOSURE_REPLY_V3', 'نص آخر', 'Another text', ['OPENAI'])).rows[0].r, 'INSTALLED',
        'the guard is what refuses');
    });
  });

  await report.section('N3 NEGATIVE CONTROL: without the members\' rule, a World with a non-agreeing member would be covered', async () => {
    await rolled(async () => {
      const version = await installProposed('SHARED_WORLD');
      const [x, y] = [await person(), await person()];
      const w = await world([[x, false], [y, false]]);
      assert.equal(await decide(x, 'SHARED_WORLD', version, 'AGREED'), 'AGREED');
      assert.equal(await covered(x, 'SHARED_WORLD', 'OPENAI', w), false);
      const [{ def }] = await rows('SELECT pg_get_functiondef($1::regprocedure) AS def', [COVERED_FN]);
      const start = def.indexOf('    IF EXISTS (SELECT 1 FROM public.shared_world_membership_episodes e');
      const end = def.indexOf('    END IF;\n', start) + '    END IF;\n'.length;
      assert.ok(start > 0 && end > start, 'the members\' rule');
      await q(def.slice(0, start) + def.slice(end));
      assert.equal(await covered(x, 'SHARED_WORLD', 'OPENAI', w), true, 'the rule is what refuses');
    });
  });
}

async function erasure(report) {
  await report.section('E1 the account erasure removes the person\'s acts; nothing remains', async () => {
    await rolled(async () => {
      const version = await installProposed('REPLY');
      const u = await person();
      assert.equal(await decide(u, 'REPLY', version, 'AGREED'), 'AGREED');
      assert.equal(await decide(u, 'REPLY', version, 'DECLINED'), 'DECLINED');
      const [del] = await rows(`INSERT INTO personal_data_private.account_deletions (user_id, command_id, status, requested_at, final_at)
        VALUES ($1, gen_random_uuid(), 'SCHEDULED', clock_timestamp() - interval '8 days', clock_timestamp() - interval '1 day') RETURNING id`, [u]);
      const [{ outcome }] = await server('SELECT public.server_erase_account_v1($1) AS outcome', [del.id]);
      assert.equal(outcome, 'ERASED');
      assert.equal(Number((await one('SELECT count(*) n FROM disclosure_private.decisions WHERE user_id = $1', [u])).n), 0, 'the acts left with the account');
      assert.equal(Number((await one('SELECT count(*) n FROM disclosure_private.texts')).n), 1, 'the catalogue is not the person\'s');
    });
  });
}

runVerifier('0265', async (setStage) => {
  await a.connect();
  await q("SET lock_timeout = '20s'"); await q("SET statement_timeout = '120s'");
  const report = createScenarioReport('0265', {
    query: q,
    restore: async () => { await q('ROLLBACK').catch(() => undefined); await q('RESET ROLE').catch(() => undefined); },
  });
  if (await WITH_0269()) Object.assign(BASE, { approved_texts: 3, texts: 3, decisions: 0 });
  // RE-ANCHORED by ANDEEL FULL IDENTITY MIGRATION-01 (0280, declared): 0280 approves and installs the three V2 texts (V1 history).
  if ((await one("SELECT count(*)::int n FROM disclosure_private.approved_texts WHERE version LIKE '%\\_V2'")).n === 3) Object.assign(BASE, { approved_texts: 6, texts: 6 });
  setStage('catalogue'); await catalogue(report);
  setStage('installation'); await installation(report);
  setStage('scenarios'); await scenarios(report);
  setStage('controls'); await controls(report);
  setStage('erasure'); await erasure(report);
  setStage('final');
  await report.section('Z the run left nothing: the registers and the acts stay EMPTY', async () => {
    for (const table of ['approved_texts', 'texts', 'decisions']) {
      assert.equal(Number((await one(`SELECT count(*) n FROM disclosure_private.${table}`)).n), BASE[table], `${table}: the base`);
    }
  });
  report.print();
  report.assertAllPassed();
}, async () => {
  try { await q('ROLLBACK').catch(() => undefined); } finally {
    await a.end().catch(() => undefined);
  }
});
