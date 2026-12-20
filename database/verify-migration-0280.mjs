// Real-PostgreSQL verifier for migration 0280 (ANDEEL FULL IDENTITY MIGRATION-01: the brand-only consent and
// provider-disclosure versions, the Product Owner's D-1 and the authorization of 2026-12-19).
//
//   C1  each new version is its predecessor with the brand rule alone applied (record §4: «قنديل» → «أنديل»; "a QANDEEL" →
//       "an ANDEEL"; QANDEEL / Qandeel as a word → ANDEEL), in both languages: VOICE_RECORDING_V6 = V5,
//       PROVIDER_DISCLOSURE_{REPLY,SHARED_WORLD,PUBLIC_WORLD}_V2 = V1, MATCHING_ONBOARDING_ASSISTANCE_V2 = V1; the new version
//       is the one current text of its catalogue, the predecessor stays installed as history with its digests; the stored
//       digests are the words' own; purpose and providers are the predecessor's
//   C2  nothing widened or activated: disclosure enforcement is still OFF (no row), the providers of every approval are
//       its predecessor's, the cognition consent catalogue is still empty, the operator-installed matching enrollment
//       catalogue carries no new version
//   R1  the re-ask (rolled back): a person who agreed to V5 is VERSION_NOT_CURRENT; V5 can no longer be granted; V6 is
//       granted and current
//   R2  the re-ask (rolled back): onboarding V1 can no longer be granted (CONSENT_VERSION_NOT_CURRENT); V2 is granted
//   R3  the re-ask (rolled back, REPLY enforced inside the transaction only): an act on V1 is VERSION_NOT_CURRENT; V2 is agreed
//       and covers both named providers
import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import process from 'node:process';
import pg from 'pg';

const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
const rows = async (sql, values = []) => (await client.query(sql, values)).rows;
const one = async (sql, values = []) => (await rows(sql, values))[0];
const sha256 = (text) => createHash('sha256').update(text, 'utf8').digest('hex');
let stage = 'connect';

/** The brand rule (apps/api/src/capabilities/brand-identity.ts brandOnlyText; record §4). */
const brandOnly = (text) => text
  .replace(/قنديل/gu, 'أنديل')
  .replace(/(?<![-_/.@A-Za-z0-9])\b(a|A) (QANDEEL|Qandeel)(?![-_A-Za-z0-9])/gu, (_, article) => `${article}n ANDEEL`)
  .replace(/(?<![-_/.@A-Za-z0-9[])QANDEEL(?![-_A-Za-z0-9\]])/gu, 'ANDEEL')
  .replace(/(?<![-_/.@A-Za-z0-9])Qandeel(?![-_A-Za-z0-9])/gu, 'ANDEEL');

async function asUser(role, user) {
  await client.query(`SET LOCAL ROLE ${role}`);
  await client.query("SELECT set_config('request.jwt.claims', $1, true)", [JSON.stringify({ sub: user, role })]);
}
async function asOwner() {
  await client.query('RESET ROLE');
  await client.query("SELECT set_config('request.jwt.claims', '{}', true)");
}
async function person() {
  const id = randomUUID();
  await client.query('INSERT INTO auth.users (id) VALUES ($1)', [id]);
  return id;
}

async function pairs() {
  stage = 'C1 the new versions';
  const voice = await rows("SELECT version, is_current, purpose, text_ar, text_en, text_ar_sha256, text_en_sha256 FROM voice_private.consent_texts WHERE version IN ('VOICE_RECORDING_V5', 'VOICE_RECORDING_V6') ORDER BY version");
  const disclosure = await rows(`SELECT t.service, t.version, t.is_current, t.text_ar, t.text_en, t.text_ar_sha256, t.text_en_sha256, t.providers::text AS providers,
      a.text_ar_sha256 = t.text_ar_sha256 AND a.text_en_sha256 = t.text_en_sha256 AND a.providers = t.providers AS approved
    FROM disclosure_private.texts t JOIN disclosure_private.approved_texts a USING (service, version) ORDER BY t.service, t.version`);
  const onboarding = await rows(`SELECT consent_version AS version, is_current, purpose, text_ar, text_en, sha256_ar AS text_ar_sha256, sha256_en AS text_en_sha256
    FROM introductions_preparation_private.consent_texts ORDER BY consent_version`);
  const check = (label, [before, after], extra = () => undefined) => {
    assert.ok(before && after, `C1 ${label}: both versions are installed`);
    assert.deepEqual([before.is_current, after.is_current], [false, true], `C1 ${label}: the new version is current, its predecessor history`);
    for (const row of [before, after]) {
      assert.deepEqual([row.text_ar_sha256, row.text_en_sha256], [sha256(row.text_ar), sha256(row.text_en)], `C1 ${label} ${row.version}: the stored digests are the words' own`);
    }
    assert.equal(after.text_ar, brandOnly(before.text_ar), `C1 ${label}: the Arabic is its predecessor's under the brand rule alone`);
    assert.equal(after.text_en, brandOnly(before.text_en), `C1 ${label}: the English is its predecessor's under the brand rule alone`);
    assert.notEqual(after.text_ar + after.text_en, before.text_ar + before.text_en, `C1 ${label}: the brand changed`);
    assert.doesNotMatch(after.text_ar + after.text_en, /قنديل|QANDEEL|Qandeel/u, `C1 ${label}: the former name is gone`);
    extra(before, after);
  };
  check('voice', voice, (b, a) => assert.equal(a.purpose, b.purpose));
  assert.deepEqual(voice.map((r) => r.version), ['VOICE_RECORDING_V5', 'VOICE_RECORDING_V6']);
  assert.equal((await one("SELECT count(*)::int n FROM voice_private.consent_texts WHERE is_current")).n, 1, 'C1 voice: one current text');
  for (const service of ['PUBLIC_WORLD', 'REPLY', 'SHARED_WORLD']) {
    const pair = disclosure.filter((r) => r.service === service);
    assert.deepEqual(pair.map((r) => r.version), [`PROVIDER_DISCLOSURE_${service}_V1`, `PROVIDER_DISCLOSURE_${service}_V2`], `C1 ${service}: V1 and V2 only`);
    check(service, pair, (b, a) => {
      assert.ok(b.approved && a.approved, `C1 ${service}: each installed text is its approval`);
      assert.equal(a.providers, b.providers, `C1 ${service}: the providers are V1's`);
    });
  }
  check('onboarding', onboarding, (b, a) => assert.equal(a.purpose, b.purpose));
  assert.deepEqual(onboarding.map((r) => r.version), ['MATCHING_ONBOARDING_ASSISTANCE_V1', 'MATCHING_ONBOARDING_ASSISTANCE_V2']);
  console.log('0280 C1 the new versions are their predecessors under the brand rule alone pass');

  stage = 'C2 nothing widened or activated';
  assert.equal((await one('SELECT count(*)::int n FROM disclosure_private.enforcement')).n, 0, 'C2 disclosure enforcement is still OFF');
  assert.equal((await one('SELECT count(*)::int n FROM disclosure_private.approved_texts')).n, 6, 'C2 six approvals: V1 and V2 of three services');
  assert.equal((await one('SELECT count(*)::int n FROM cognition_private.consent_texts')).n, 0, 'C2 the cognition consent catalogue is still empty');
  const enrollment = await rows("SELECT n.nspname || '.' || c.relname AS t FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname = 'matching_enrollment_private' AND c.relname LIKE '%consent_text%' AND c.relkind = 'r'");
  for (const { t } of enrollment) {
    const [{ n }] = await rows(`SELECT count(*)::int n FROM ${t} x WHERE to_jsonb(x)::text ~ '(ANDEEL|أنديل)'`);
    assert.equal(n, 0, `C2 ${t}: no brand-only version was installed (the operator installs this catalogue)`);
  }
  console.log('0280 C2 nothing widened or activated pass');
}

async function reask() {
  stage = 'R1 voice re-ask';
  await client.query('BEGIN');
  try {
    const u = await person();
    // V5 current for one grant (the state before 0280), then V6 current again (catalogue flags only, triggers held).
    const current = async (version) => {
      await client.query("SET LOCAL session_replication_role = 'replica'");
      await client.query("UPDATE voice_private.consent_texts SET is_current = false WHERE purpose = 'VOICE_RECORDING' AND is_current");
      await client.query("UPDATE voice_private.consent_texts SET is_current = true WHERE purpose = 'VOICE_RECORDING' AND version = $1", [version]);
      await client.query("SET LOCAL session_replication_role = 'origin'");
    };
    const grant = async (version) => (await one('SELECT * FROM public.server_grant_voice_recording_consent_v1($1, $2, $3)', [u, randomUUID(), version])).outcome;
    const state = async () => one('SELECT consent_state, consent_version FROM public.server_voice_consent_state_v1($1)', [u]);
    await current('VOICE_RECORDING_V5');
    assert.equal(await grant('VOICE_RECORDING_V5'), 'GRANTED', 'R1 V5 granted while it was current');
    await current('VOICE_RECORDING_V6');
    assert.deepEqual(await state(), { consent_state: 'VERSION_NOT_CURRENT', consent_version: 'VOICE_RECORDING_V5' }, 'R1 a V5-only person is asked again');
    assert.notEqual(await grant('VOICE_RECORDING_V5'), 'GRANTED', 'R1 V5 can no longer be granted');
    assert.equal(await grant('VOICE_RECORDING_V6'), 'GRANTED', 'R1 V6 is granted');
    assert.deepEqual(await state(), { consent_state: 'GRANTED_CURRENT', consent_version: 'VOICE_RECORDING_V6' });
  } finally {
    await client.query('ROLLBACK').catch(() => undefined);
  }
  console.log('0280 R1 voice re-ask pass');

  stage = 'R2 onboarding re-ask';
  await client.query('BEGIN');
  try {
    // The two gates 0154 keeps closed, opened inside this transaction only (0154's validation fixture).
    for (const scope of ['PREPARATION', 'ONBOARDING_ASSISTANCE']) {
      await client.query("SELECT * FROM introductions_preparation_private.set_gate_v1($1, 'ENABLED', 'SATISFIED', 'verify-0280', 'validation-only fixture (rolled back)')", [scope]);
    }
    const u = await person();
    const grant = async (version) => {
      await asUser('authenticated', u);
      const { r } = await one('SELECT public.grant_own_matching_onboarding_assistance_v1($1, $2) AS r', [randomUUID(), version]);
      await asOwner();
      return r;
    };
    const refusedV1 = await grant('MATCHING_ONBOARDING_ASSISTANCE_V1');
    assert.equal(refusedV1.outcome, 'CONSENT_VERSION_NOT_CURRENT', 'R2 V1 can no longer be granted');
    assert.equal((await grant('MATCHING_ONBOARDING_ASSISTANCE_V2')).outcome, 'GRANTED', 'R2 V2 is granted');
  } finally {
    await client.query('ROLLBACK').catch(() => undefined);
  }
  console.log('0280 R2 onboarding re-ask pass');

  stage = 'R3 disclosure re-ask';
  await client.query('BEGIN');
  try {
    assert.equal((await one("SELECT disclosure_private.start_enforcement_v1('REPLY', 'VERIFY_0280 (rolled back)') AS r")).r, 'ENFORCED');
    const u = await person();
    await client.query('SET LOCAL ROLE service_role');
    const decide = async (version) => (await one('SELECT outcome FROM public.server_decide_provider_disclosure_v1($1, $2, $3, $4, $5)', [u, randomUUID(), 'REPLY', version, 'AGREED'])).outcome;
    const covered = async (provider) => (await one('SELECT public.server_provider_disclosure_covered_v1($1, $2, $3, $4) AS c', [u, 'REPLY', provider, null])).c;
    assert.equal(await covered('OPENAI'), false, 'R3 not asked yet: refused');
    assert.equal(await decide('PROVIDER_DISCLOSURE_REPLY_V1'), 'VERSION_NOT_CURRENT', 'R3 an act on V1 is refused');
    assert.equal(await decide('PROVIDER_DISCLOSURE_REPLY_V2'), 'AGREED', 'R3 V2 is agreed');
    assert.deepEqual([await covered('OPENAI'), await covered('DEEPSEEK')], [true, true], 'R3 V2 covers exactly the providers V1 named');
  } finally {
    await client.query('ROLLBACK').catch(() => undefined);
  }
  console.log('0280 R3 disclosure re-ask pass');
}

async function main() {
  await client.connect();
  await pairs();
  await reask();
  await client.end();
  console.log('verify-migration-0280: every check passed');
}

main().catch(async (error) => {
  console.error(`verify-migration-0280 FAILED at stage: ${stage}`);
  console.error(error);
  await client.end().catch(() => undefined);
  process.exitCode = 1;
});
