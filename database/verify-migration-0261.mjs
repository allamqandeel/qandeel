// Real-PostgreSQL verifier for migration 0261 (INTEL-SEMANTIC-REVIEW-01 ARC 1 G2 Closure: VOICE_RECORDING_V5, the Product
// Owner's Final Decisions & G2 Closure Directions, 2026-12-15, §1 - DEC-22 row 31 and "VOICE_RECORDING_V5 is approved.
// Consent is re-asked before any voice processing that the new version covers"). Synthetic data only: no provider is called,
// no object store is touched, and no text of any real conversation exists in this file. Behaviour runs inside one
// transaction that is rolled back.
//
//   C1  V5 is the one current text under the guarded digests (stored and recomputed); V1 - V4 are history, byte-unchanged
//       (their pinned digests, recomputed from the stored text); V5 = V4's fifteen lines word for word with exactly ONE new
//       line, K-16 (the approved sentence), right after K-07; the decisions stay the last two lines; the served text is V5
//   C2  the API and the phone carry exactly V5's rows (apps/api/.../voice-consent-text.ts, apps/mobile/.../voice-note-copy.ts)
//   C3  COGNITIVE_ANALYSIS_V1 byte-exact (its SHA256SUMS) and NOT installed: the cognition consent catalogue is empty
//   R1  a person who accepted only V4 is VERSION_NOT_CURRENT: their next voice message is refused (CONSENT_REQUIRED) and V4
//       can no longer be granted; once they accept V5 the same message is accepted
//   R2  the same person's next call is refused at admission (server_begin_call_v1: CONSENT_REQUIRED) - before the call
//       starts, so before any audio could reach the recognizer; once they accept V5 it is BEGUN and ACTIVE
//   R3  activation re-checks the current text: a call begun under V5 is refused at activation (CONSENT_REQUIRED, no
//       recording opened) once a newer text is current - the API opens the recognizer only on ACTIVE
//   N1  NEGATIVE CONTROL: with the "current text" condition removed from voice_private.consent_state_v1 (re-installed in the
//       rolled-back transaction), the V4-only person's voice message is accepted and their call begun (R1 / R2 fail)
//   N2  NEGATIVE CONTROL: with V4 current again (the state before 0261, in the rolled-back transaction), the same V4-only
//       person is admitted - the refusal is V5's
//   N3  NEGATIVE CONTROL: 0261's own deploy guard refuses a changed V4 (its stored text altered), and a V5 that is not current
import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import process from 'node:process';
import { createPersonalReplayRuntime, runVerifier } from './replay-personal-verifier-support.mjs';
import { createScenarioReport } from './verifier-scenarios.mjs';
import {
  VOICE_CONSENT_V3, VOICE_CONSENT_V3_AR_SHA256, VOICE_CONSENT_V3_EN_SHA256, VOICE_CONSENT_V4, VOICE_CONSENT_V4_AR_SHA256,
  VOICE_CONSENT_V4_EN_SHA256, VOICE_CONSENT_V5, VOICE_CONSENT_V5_AR_SHA256, VOICE_CONSENT_V5_EN_SHA256,
  VOICE_CONSENT_V6, VOICE_CONSENT_V6_AR_SHA256, VOICE_CONSENT_V6_EN_SHA256, voiceConsentV6Applied,
} from './andeel-voice-0188-anchor.mjs';
import { VOICE_CONSENT_V1, VOICE_CONSENT_V2, VOICE_CONSENT_V2_AR_SHA256, VOICE_CONSENT_V2_EN_SHA256 } from './andeel-voice-0187-anchor.mjs';

export const MIGRATION_0261 = '0261_intel_semantic_review_01_voice_consent_v5_v1.sql';
const V1_AR_SHA256 = '1c2f6a050372da5175a918d040c1259031df798beff5eacfd2a947f3dc4d3f3d';
const V1_EN_SHA256 = 'ea01b715e384c14a239f4e18c0366d77006bb86d931ff326ee95e93c88bd1426';
const K16 = { ar: 'أثناء المكالمات، يُرسل صوتك إلى Speechmatics لتحويله إلى نص.', en: 'During calls, your voice is sent to Speechmatics to be converted to text.' };

const rt = createPersonalReplayRuntime(process.env.DATABASE_URL);
const { q, rows, asRole } = rt;
const owner = () => asRole('postgres');
const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8').replace(/\r\n/gu, '\n');
const sha256 = (text) => createHash('sha256').update(text, 'utf8').digest('hex');
const M0261 = read(`./migrations/${MIGRATION_0261}`);
const GUARD = M0261.slice(M0261.indexOf('DO $$\nBEGIN\n  IF (SELECT count(*) FROM voice_private.consent_texts) <> 5'), M0261.lastIndexOf('END$$;') + 'END$$;'.length);

// ------------------------------------------------------------------ helpers
async function server(sql, values = []) {
  await asRole('service_role');
  const result = await rows(sql, values);
  await owner();
  return result;
}
const one = async (sql, values = []) => (await server(sql, values))[0];
async function human() {
  const id = randomUUID();
  await rt.provisionHumans([id]);
  return id;
}
async function newSession(user) {
  const id = randomUUID();
  await owner();
  await q("INSERT INTO public.conversation_sessions (id, user_id, status, channel) VALUES ($1, $2, 'ACTIVE', 'TEXT')", [id, user]);
  return id;
}
async function openGates() {
  await owner();
  for (const scope of ['PERSONAL_VOICE_NOTE', 'PERSONAL_LIVE_CALL']) {
    await rows("SELECT * FROM voice_private.set_voice_launch_capability_v1($1, 'ENABLED', 'SATISFIED', 'verify-0261', 'real-PostgreSQL proof')", [scope]);
  }
}
const grant = async (user, version) => (await one('SELECT * FROM public.server_grant_voice_recording_consent_v1($1, $2, $3)', [user, randomUUID(), version])).outcome;
const consentState = async (user) => (await one('SELECT * FROM public.server_voice_consent_state_v1($1)', [user]));
/** A person who accepted VOICE_RECORDING_V4 before 0261 and nothing since: their open grant names V4. */
async function v4OnlyPerson() {
  const user = await human();
  await owner();
  await q(`INSERT INTO voice_private.recording_consents (id, user_id, purpose, consent_version, grant_command_id, granted_at)
           VALUES (gen_random_uuid(), $1, 'VOICE_RECORDING', $2, gen_random_uuid(), clock_timestamp() - interval '1 day')`, [user, VOICE_CONSENT_V4]);
  return user;
}
/** A voice note waiting for its upload's acceptance (0234 B1's shape). */
async function pendingNote(user, session) {
  const recording = randomUUID();
  await owner();
  await q(`INSERT INTO voice_private.recordings (id, user_id, session_id, recording_kind, begin_command_id, recording_state, upload_deadline)
           VALUES ($1, $2, $3, 'VOICE_NOTE', $4, 'PENDING_UPLOAD', clock_timestamp() + interval '10 minutes')`, [recording, user, session, randomUUID()]);
  await q(`INSERT INTO voice_private.recording_objects (recording_id, track, segment_index, storage_key, object_state, content_type, byte_size, upload_deadline)
           VALUES ($1, 'NOTE', 0, $2, 'PENDING_UPLOAD', 'audio/mp4', 2048, clock_timestamp() + interval '10 minutes')`, [recording, `voice-note/${randomUUID()}`]);
  return recording;
}
const acceptNote = async (user, recording) => (await one('SELECT outcome FROM public.server_accept_voice_note_v1($1, $2, 2048)', [user, recording])).outcome;
const begin = async (user, session, call = randomUUID()) =>
  ({ call, ...(await one('SELECT * FROM public.server_begin_call_v1($1, $2, $3, $4)', [user, session, call, randomUUID()])) });
const activate = (user, call, epoch = 1) => one('SELECT * FROM public.server_activate_call_v1($1, $2, $3)', [user, call, epoch]);
const recordingOfCall = async (call) => (await rows('SELECT id FROM voice_private.recordings WHERE call_id = $1', [call]))[0] ?? null;
/** Runs 0261's deploy guard as written in the migration; returns the error message, or null when it passes. */
/**
 * RE-ANCHORED by ANDEEL FULL IDENTITY MIGRATION-01 (migration 0280, 2026-12-19, the Product Owner's D-1; a declared re-anchor):
 * 0280 installs VOICE_RECORDING_V6 - V5 with the product name alone changed - as the one current text and keeps V5 as history,
 * word for word. Once 0280 is applied the catalogue holds V6 current after V5, and the behaviour below - which is 0261's own
 * (the re-ask from V4 to V5) - runs on 0261's state, restored inside its rolled-back transaction: V6 removed, V5 current
 * again. verify-migration-0280 proves V6 and its own re-ask. Without 0280 nothing here changes.
 */
async function restore0261State() {
  await owner();
  await q("SET LOCAL session_replication_role = 'replica'");
  await q("DELETE FROM voice_private.consent_texts WHERE version = 'VOICE_RECORDING_V6'");
  await q("UPDATE voice_private.consent_texts SET is_current = true WHERE version = 'VOICE_RECORDING_V5'");
  await q("SET LOCAL session_replication_role = 'origin'");
}

async function guardRefusal() {
  await owner();
  await q('SAVEPOINT guard_0261');
  try {
    await q(GUARD);
    return null;
  } catch (error) {
    return error.message;
  } finally {
    await q('ROLLBACK TO SAVEPOINT guard_0261');
    await q('RELEASE SAVEPOINT guard_0261');
  }
}
/** The approved rows of a TypeScript row table (`{ id: 'K-..', ar: '…', en: '…' }`, quotes unescaped), in order. */
function kRows(text) {
  const unquote = (s) => s.slice(1, -1).replace(/\\(.)/gu, '$1');
  return [...text.matchAll(/\{\s*id: '(K-\d{2})',\s*ar: ('(?:[^'\\]|\\.)*'),(?:\s*\/\/[^\n]*)?\s*en: ('(?:[^'\\]|\\.)*'),?[^}]*\}/gu)]
    .map((m) => ({ id: m[1], ar: unquote(m[2]), en: unquote(m[3]) }));
}

// ------------------------------------------------------------------ catalogue
async function verifyCatalogue(report) {
  await report.section('C1 V5 current under the guarded digests; V1 - V4 history, byte-unchanged; V5 = V4 + exactly K-16 after K-07', async () => {
    await owner();
    const texts = await rows('SELECT version, is_current, text_ar, text_en, text_ar_sha256, text_en_sha256 FROM voice_private.consent_texts ORDER BY version');
    const v6Applied = await voiceConsentV6Applied(rows);
    assert.deepEqual(texts.map((t) => [t.version, t.is_current]),
      [[VOICE_CONSENT_V1, false], [VOICE_CONSENT_V2, false], [VOICE_CONSENT_V3, false], [VOICE_CONSENT_V4, false], [VOICE_CONSENT_V5, !v6Applied],
        ...(v6Applied ? [[VOICE_CONSENT_V6, true]] : [])]);
    const pinned = {
      [VOICE_CONSENT_V1]: [V1_AR_SHA256, V1_EN_SHA256], [VOICE_CONSENT_V2]: [VOICE_CONSENT_V2_AR_SHA256, VOICE_CONSENT_V2_EN_SHA256],
      [VOICE_CONSENT_V3]: [VOICE_CONSENT_V3_AR_SHA256, VOICE_CONSENT_V3_EN_SHA256], [VOICE_CONSENT_V4]: [VOICE_CONSENT_V4_AR_SHA256, VOICE_CONSENT_V4_EN_SHA256],
      [VOICE_CONSENT_V5]: [VOICE_CONSENT_V5_AR_SHA256, VOICE_CONSENT_V5_EN_SHA256],
      [VOICE_CONSENT_V6]: [VOICE_CONSENT_V6_AR_SHA256, VOICE_CONSENT_V6_EN_SHA256],
    };
    for (const t of texts) {
      assert.deepEqual([sha256(t.text_ar), sha256(t.text_en)], pinned[t.version], `C1 ${t.version}: the text's own digests are the pinned ones`);
      assert.deepEqual([t.text_ar_sha256, t.text_en_sha256], pinned[t.version], `C1 ${t.version}: the recorded digests`);
    }
    const v4 = texts.find((t) => t.version === VOICE_CONSENT_V4);
    const v5 = texts.find((t) => t.version === VOICE_CONSENT_V5);
    for (const language of ['ar', 'en']) {
      const before = v4[`text_${language}`].split('\n');
      const now = v5[`text_${language}`].split('\n');
      assert.equal(before.length, 15, `C1 ${language}: V4 is K-01 ... K-15`);
      assert.deepEqual(now, [...before.slice(0, 7), K16[language], ...before.slice(7)], `C1 ${language}: V5 is V4 with exactly K-16 after K-07`);
      assert.deepEqual(now.slice(-2), before.slice(-2), `C1 ${language}: the two decisions stay the last two lines`);
    }
    const [served] = await server('SELECT * FROM public.server_read_voice_consent_text_v1()');
    assert.deepEqual([served.consent_version, served.text_ar_sha256, served.text_en_sha256],
      v6Applied ? [VOICE_CONSENT_V6, VOICE_CONSENT_V6_AR_SHA256, VOICE_CONSENT_V6_EN_SHA256] : [VOICE_CONSENT_V5, VOICE_CONSENT_V5_AR_SHA256, VOICE_CONSENT_V5_EN_SHA256],
      v6Applied ? 'C1 the served text is V6 (0280)' : 'C1 the served text is V5');
    await q('BEGIN');
    try {
      if (v6Applied) await restore0261State();
      assert.equal(await guardRefusal(), null, 'C1 0261\'s deploy guard passes on the installed state');
    } finally {
      await q('ROLLBACK');
    }
  });

  await report.section('C2 the API and the phone carry exactly V5\'s rows, K-16 after K-07', async () => {
    const api = read('../apps/api/src/voice-media/voice-consent-text.ts');
    const mobile = read('../apps/mobile/src/voice-note/voice-note-copy.ts');
    // RE-ANCHORED by ANDEEL FULL IDENTITY MIGRATION-01 (0280, declared): once 0280 is applied the current version is V6, and V5
    // stays in the API as VOICE_CONSENT_V5_ROWS, from which V6 is derived by the brand rule alone (verify-migration-0280).
    const v6Applied = await voiceConsentV6Applied(rows);
    const currentVersion = v6Applied ? 'VOICE_RECORDING_V6' : 'VOICE_RECORDING_V5';
    assert.ok(api.includes(`export const VOICE_CONSENT_VERSION = '${currentVersion}';`));
    assert.match(api, /export const VOICE_CONSENT_V4_VERSION = 'VOICE_RECORDING_V4';/u);
    if (v6Applied) assert.match(api, /export const VOICE_CONSENT_V5_VERSION = 'VOICE_RECORDING_V5';/u);
    assert.ok(mobile.includes(`export const VOICE_CONSENT_VERSION = '${currentVersion}';`));
    const [served] = await server('SELECT * FROM public.server_read_voice_consent_text_v1()');
    await owner();
    const [v5Stored] = await rows("SELECT text_ar, text_en FROM voice_private.consent_texts WHERE version = 'VOICE_RECORDING_V5'");
    const phone = kRows(mobile.slice(mobile.indexOf('export const VOICE_CONSENT_COPY_ROWS'), mobile.indexOf('];', mobile.indexOf('export const VOICE_CONSENT_COPY_ROWS'))));
    assert.deepEqual(phone.map((r) => r.id), ['K-01', 'K-02', 'K-03', 'K-04', 'K-05', 'K-06', 'K-07', 'K-16', 'K-08', 'K-09', 'K-10', 'K-11', 'K-12', 'K-13', 'K-14', 'K-15']);
    assert.equal(phone.map((r) => r.ar).join('\n'), served.text_ar, 'C2 the phone\'s Arabic rows are the installed V5');
    assert.equal(phone.map((r) => r.en).join('\n'), served.text_en, 'C2 the phone\'s English rows are the installed V5');
    const added = kRows(api.slice(api.indexOf('export const VOICE_CONSENT_V5_ADDED_ROW'), api.indexOf('export const VOICE_CONSENT_V5_ADDED_AFTER')));
    assert.deepEqual(added, [{ id: 'K-16', ...K16 }], 'C2 the API adds exactly K-16');
    assert.match(api, /export const VOICE_CONSENT_V5_ADDED_AFTER = 'K-07';/u);
    for (const line of [...v5Stored.text_ar.split('\n'), ...v5Stored.text_en.split('\n')]) {
      assert.ok(api.includes(line.replace(/'/gu, "\\'")), `C2 the API carries V5's "${line.slice(0, 40)}"`);
    }
  });

  await report.section('C3 COGNITIVE_ANALYSIS_V1 byte-exact (SHA256SUMS) and NOT installed: the cognition consent catalogue is empty', async () => {
    const dir = new URL('../docs/e2e/intel-semantic-review-01/consent/', import.meta.url);
    const sums = readFileSync(new URL('SHA256SUMS', dir), 'utf8').split('\n').filter(Boolean).map((line) => line.trim().split(/ [ *]/u));
    assert.ok(sums.length >= 2 && sums.some(([, name]) => name === 'COGNITIVE_ANALYSIS_V1.ar.txt') && sums.some(([, name]) => name === 'COGNITIVE_ANALYSIS_V1.en.txt'));
    for (const [digest, name] of sums) {
      assert.equal(createHash('sha256').update(readFileSync(new URL(name, dir))).digest('hex'), digest, `C3 ${name} is byte-exact`);
    }
    await owner();
    const [{ n }] = await rows('SELECT count(*)::int AS n FROM cognition_private.consent_texts');
    assert.equal(n, 0, 'C3 COGNITIVE_ANALYSIS_V1 is not installed');
  });
}

// ------------------------------------------------------------------ the re-ask
async function verifyBehaviour(report) {
  await q('BEGIN');
  try {
    if (await voiceConsentV6Applied(rows)) await restore0261State();
    await openGates();

    await report.isolated('R1 a V4-only person is asked again before the next voice message; V5 accepted, it is accepted', async () => {
      const user = await v4OnlyPerson();
      const session = await newSession(user);
      assert.deepEqual(await consentState(user), { consent_state: 'VERSION_NOT_CURRENT', consent_version: VOICE_CONSENT_V4 });
      const note = await pendingNote(user, session);
      assert.equal(await acceptNote(user, note), 'CONSENT_REQUIRED', 'R1 the V4-only person\'s voice message is refused');
      assert.equal(await grant(user, VOICE_CONSENT_V4), 'VERSION_NOT_CURRENT', 'R1 V4 can no longer be granted');
      assert.equal(await grant(user, VOICE_CONSENT_V5), 'GRANTED');
      assert.deepEqual(await consentState(user), { consent_state: 'GRANTED_CURRENT', consent_version: VOICE_CONSENT_V5 });
      assert.equal(await acceptNote(user, note), 'ACCEPTED', 'R1 once V5 is accepted, the same message is accepted');
      await owner();
      const grants = await rows('SELECT consent_version, revoked_at IS NOT NULL AS closed FROM voice_private.recording_consents WHERE user_id = $1 ORDER BY granted_at', [user]);
      assert.deepEqual(grants, [{ consent_version: VOICE_CONSENT_V4, closed: true }, { consent_version: VOICE_CONSENT_V5, closed: false }], 'R1 the V4 grant is closed by the V5 grant');
    });

    await report.isolated('R2 a V4-only person is asked again before the next call: admission refuses before the call starts; V5 accepted, BEGUN and ACTIVE', async () => {
      const user = await v4OnlyPerson();
      const session = await newSession(user);
      const refused = await begin(user, session);
      assert.equal(refused.outcome, 'CONSENT_REQUIRED', 'R2 the call is refused at admission');
      await owner();
      const [{ calls }] = await rows('SELECT count(*)::int AS calls FROM voice_private.calls WHERE user_id = $1', [user]);
      assert.equal(calls, 0, 'R2 no call exists, so no audio is ever taken');
      assert.equal(await grant(user, VOICE_CONSENT_V5), 'GRANTED');
      const begun = await begin(user, session);
      assert.equal(begun.outcome, 'BEGUN', 'R2 once V5 is accepted the call is admitted');
      const active = await activate(user, begun.call);
      assert.equal(active.outcome, 'ACTIVE');
      assert.ok(active.recording_id, 'R2 the call records');
    });

    await report.isolated('R3 activation re-checks the current text: a call begun under V5 is refused at activation once a newer text is current', async () => {
      const user = await human();
      const session = await newSession(user);
      assert.equal(await grant(user, VOICE_CONSENT_V5), 'GRANTED');
      const begun = await begin(user, session);
      assert.equal(begun.outcome, 'BEGUN');
      await owner();
      await rows("SELECT * FROM voice_private.install_consent_text_v1('VERIFY_0261_NEXT', 'نص', 'text')");
      const refused = await activate(user, begun.call);
      assert.equal(refused.outcome, 'CONSENT_REQUIRED', 'R3 activation refuses: the API opens the recognizer only on ACTIVE');
      assert.equal(await recordingOfCall(begun.call), null, 'R3 no recording was opened');
    });

    await report.isolated('N1 NEGATIVE CONTROL: without the "current text" condition the V4-only person\'s message is accepted and call begun', async () => {
      await owner();
      const [{ src }] = await rows("SELECT pg_get_functiondef('voice_private.consent_state_v1(uuid)'::regprocedure) AS src");
      const weakened = src.replace('WHERE t.purpose = \'VOICE_RECORDING\' AND t.version = v_version AND t.is_current)', 'WHERE t.purpose = \'VOICE_RECORDING\' AND t.version = v_version)');
      assert.notEqual(weakened, src, 'N1 the condition was found and removed');
      await q(weakened);
      const user = await v4OnlyPerson();
      const session = await newSession(user);
      assert.equal((await consentState(user)).consent_state, 'GRANTED_CURRENT', 'N1 V4 passes for current');
      assert.equal(await acceptNote(user, await pendingNote(user, session)), 'ACCEPTED', 'N1 R1 would fail: the message is accepted under V4');
      assert.equal((await begin(user, session)).outcome, 'BEGUN', 'N1 R2 would fail: the call is admitted under V4');
      assert.match(await guardRefusal() ?? '', /the voice consent state no longer requires the current text/u, 'N1 0261\'s guard refuses the weakened state');
    });

    await report.isolated('N2 NEGATIVE CONTROL: with V4 current again (before 0261) the same V4-only person is admitted - the refusal is V5\'s', async () => {
      await owner();
      await q("SET LOCAL session_replication_role = 'replica'");
      await q("UPDATE voice_private.consent_texts SET is_current = false WHERE purpose = 'VOICE_RECORDING' AND is_current");
      await q("UPDATE voice_private.consent_texts SET is_current = true WHERE purpose = 'VOICE_RECORDING' AND version = 'VOICE_RECORDING_V4'");
      await q("SET LOCAL session_replication_role = 'origin'");
      const user = await v4OnlyPerson();
      const session = await newSession(user);
      assert.equal((await consentState(user)).consent_state, 'GRANTED_CURRENT');
      assert.equal(await acceptNote(user, await pendingNote(user, session)), 'ACCEPTED');
      assert.equal((await begin(user, session)).outcome, 'BEGUN');
      assert.match(await guardRefusal() ?? '', /VOICE_RECORDING_V5 must be the current approved text/u, 'N2 0261\'s guard refuses a V5 that is not current');
    });

    await report.isolated('N3 NEGATIVE CONTROL: 0261\'s deploy guard refuses a V4 whose stored text changed by one character', async () => {
      await owner();
      await q("SET LOCAL session_replication_role = 'replica'");
      await q(`UPDATE voice_private.consent_texts SET text_en = text_en || '.', text_en_sha256 = encode(sha256(convert_to(text_en || '.', 'UTF8')), 'hex')
                WHERE version = 'VOICE_RECORDING_V4'`);
      await q("SET LOCAL session_replication_role = 'origin'");
      assert.match(await guardRefusal() ?? '', /V1 - V4 historical and unchanged/u, 'N3 a changed V4 is refused');
    });
  } finally {
    await q('ROLLBACK');
  }
}

runVerifier('0261', async (setStage) => {
  await rt.client.connect();
  await q("SET lock_timeout = '10s'");
  await q("SET statement_timeout = '120s'");
  const report = createScenarioReport('0261', { query: q, restore: () => owner() });
  setStage('catalogue');
  await verifyCatalogue(report);
  setStage('behaviour');
  await verifyBehaviour(report);
  report.print();
  report.assertAllPassed();
  await owner();
  const [{ residue }] = await rows(`SELECT (SELECT count(*) FROM voice_private.consent_texts WHERE version NOT LIKE 'VOICE_RECORDING_V_')
      + (SELECT count(*) FROM voice_private.recording_consents) + (SELECT count(*) FROM voice_private.calls)
      + (SELECT count(*) FROM voice_private.voice_launch_capability_states WHERE feature_flag_state <> 'DISABLED') AS residue`);
  assert.equal(Number(residue), 0, 'the run leaves nothing behind');
}, () => rt.client.end().catch(() => undefined));
