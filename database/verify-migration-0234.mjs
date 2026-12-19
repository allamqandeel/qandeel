// Real-PostgreSQL verifier for migration 0234 (RECOVERY-01 Task 11, permanent voice messages: the Product Owner's option
// A). Synthetic data only: no provider is called, no object store is touched (the database only names keys) and no text of
// any real conversation exists in this file. The behaviour runs inside one transaction that is rolled back.
//
//   C0  catalogue: the archive table (columns, CHECKs, RLS on, no grant to any client role); its BEFORE DELETE trigger and
//       the recordings' AFTER UPDATE trigger; the three voice_private internals (postgres-owned, pinned, no role's); the
//       five server functions (postgres-owned, definers, pinned, service_role only); both erasure-queue key checks admit
//       voice-reply/ and still refuse voice-transient/; the coverage row; every voice gate still DISABLED / UNSATISFIED
//   C1  the forward replacements: each 0234 statement is its origin statement with exactly the declared edits, and the live
//       body is that statement's body
//   C2  VOICE_RECORDING_V4 current under the guarded digests, the API's rows line for line; V3 history; V4 differs from V3
//       in exactly K-03 and K-08; V3 can no longer be granted
//   B1  a voice note accepted now has no automatic expiry ('infinity'); a 30-day note stays valid; any other expiry is
//       refused by the CHECK
//   B2  the archive: claim (a fresh key, two minutes), the source read under that key only, SIZE_MISMATCH, STORED (the
//       stream becomes permanent, its PCM rows leave), idempotent; the owner's reads (the archive, the session's replies);
//       another person reads nothing
//   B3  never claimed: a reply to a 30-day note, one still inside its first 20 seconds, one about to expire, a failed one
//   B4  the owner deletes the note: the archive row leaves, its key is queued now, the reply is no longer readable or
//       playable; a deleted note's pending archive cannot be accepted
//   B5  a lapsed upload is re-claimed under a new key and the lapsed key is queued after its grace
//   B6  the store's reconcile: an unknown voice-reply key is queued, an archived one is kept
//   B7  the account erasure queues and tracks every archived key (media_pending) and removes the archive rows
//   B8  the Fast Voice Path's sweep leaves an archived (permanent) reply alone
//   N1  NEGATIVE CONTROL: a claim without the "note is permanent" condition (re-installed in the rolled-back transaction)
//       claims a reply to a 30-day note (B3 fails)
import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import process from 'node:process';
import { createPersonalReplayRuntime, runVerifier } from './replay-personal-verifier-support.mjs';
import { createScenarioReport } from './verifier-scenarios.mjs';
import { VOICE_CONSENT_V3, VOICE_CONSENT_V4, VOICE_CONSENT_V4_AR_SHA256, VOICE_CONSENT_V4_EN_SHA256, VOICE_CONSENT_V5, voiceConsentV5Applied, VOICE_CONSENT_V6, voiceConsentV6Applied } from './andeel-voice-0188-anchor.mjs';
import { MIGRATION_0234, SUBSTITUTIONS, substitutedBody, substitutedStatement } from './recovery-01-task-11-0234-substitutions.mjs';
import { extractStatement } from './voice-foundation-0183-substitutions.mjs';

const rt = createPersonalReplayRuntime(process.env.DATABASE_URL);
const { q, rows, asRole } = rt;
const owner = () => asRole('postgres');
const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8').replace(/\r\n/gu, '\n');
const M0234 = read(`./migrations/${MIGRATION_0234}`);
const API_CONSENT = read('../apps/api/src/voice-media/voice-consent-text.ts');
const sha256 = (text) => createHash('sha256').update(text, 'utf8').digest('hex');

const INTERNALS = ['voice_private.queue_reply_archive_key_v1()', 'voice_private.live_reply_note_permanent_v1(uuid,uuid)', 'voice_private.forget_note_replies_v1()'];
const SERVER = ['public.server_claim_live_reply_archives_v1(integer)', 'public.server_read_live_reply_archive_source_v1(uuid,text,integer)',
  'public.server_accept_live_reply_archive_v1(uuid,text,bigint)', 'public.server_read_live_reply_archive_v1(uuid,uuid)',
  'public.server_read_session_voice_replies_v1(uuid,uuid,uuid[])'];
const KEY = /^voice-reply\/[0-9a-f-]{36}$/u;
const PCM_A = Buffer.from([1, 0, 2, 0]);
const PCM_B = Buffer.from([3, 0, 4, 0, 5, 0]);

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
async function turn(user, session, { role, content, source = null }) {
  const id = randomUUID();
  await owner();
  await q(`INSERT INTO public.conversation_turns (id, session_id, user_id, role, status, content, processing_path, routing_reason, source_turn_id, completed_at)
           VALUES ($1, $2, $3, $4, 'COMPLETED', $5, 'FAST', 'RUNTIME_ROUTING_V2_FAST_DEFAULT', $6, clock_timestamp())`,
  [id, session, user, role, content, source]);
  return id;
}
/** A STORED voice note: permanent ('infinity') or a 30-day note accepted before 0234. */
async function storedNote(user, session, { permanent = true } = {}) {
  const id = randomUUID();
  await owner();
  await q(`WITH n AS (SELECT clock_timestamp() - interval '1 hour' AS t)
           INSERT INTO voice_private.recordings (id, user_id, session_id, recording_kind, begin_command_id, accepted_at,
                                                 retention_expires_at, recording_state)
           SELECT $1, $2, $3, 'VOICE_NOTE', $4, n.t, CASE WHEN $5 THEN 'infinity'::timestamptz ELSE n.t + interval '30 days' END, 'STORED' FROM n`,
  [id, user, session, randomUUID(), permanent]);
  await q(`INSERT INTO voice_private.recording_objects (recording_id, track, segment_index, storage_key, object_state,
                                                        content_type, byte_size, upload_deadline, stored_at)
           VALUES ($1, 'NOTE', 0, $2, 'STORED', 'audio/mp4', 2048, clock_timestamp(), clock_timestamp())`, [id, `voice-note/${randomUUID()}`]);
  return id;
}
/**
 * A voice-note exchange whose spoken reply finished: the USER turn and its voice source, the assistant turn, the reply's
 * stream (COMPLETE unless `state`) and its READY segments.
 */
async function spokenReply({ user = null, permanent = true, voice = true, finishedAgo = '1 minute', expiresIn = '14 minutes', state = 'COMPLETE' } = {}) {
  const who = user ?? await human();
  const session = await newSession(who);
  const userTurn = await turn(who, session, { role: 'USER', content: 'سؤال' });
  let recording = null;
  if (voice) {
    recording = await storedNote(who, session, { permanent });
    await q(`INSERT INTO public.conversation_turn_voice_sources (turn_id, user_id, session_id, source_role, source_modality, transcript_origin,
               asr_confidence_band, recording_id, anchor_start_ms, anchor_end_ms) VALUES ($1, $2, $3, 'USER', 'VOICE_NOTE', 'MACHINE_ASR', 'HIGH', $4, 0, 4200)`,
    [userTurn, who, session, recording]);
  }
  const reply = randomUUID();
  const done = state === 'COMPLETE' || state === 'WITHHELD_TAIL';
  const assistant = done ? await turn(who, session, { role: 'ASSISTANT', content: 'رد', source: userTurn }) : null;
  await owner();
  await q(`INSERT INTO voice_private.live_reply_streams (reply_id, user_id, session_id, source_turn_id, state, segment_count, audio_ms,
             assistant_turn_id, created_at, expires_at, finished_at)
           VALUES ($1, $2, $3, $4, $5, 2, 5, $6, clock_timestamp() - $7::interval - interval '10 seconds',
                   clock_timestamp() + $8::interval, clock_timestamp() - $7::interval)`,
  [reply, who, session, userTurn, state, assistant, finishedAgo, expiresIn]);
  for (const [index, pcm] of [PCM_A, PCM_B].entries()) {
    await q(`INSERT INTO voice_private.live_reply_segments (user_id, reply_id, segment_index, state, call_id, pcm)
             VALUES ($1, $2, $3, 'READY', $4, $5)`, [who, reply, index, randomUUID(), pcm]);
  }
  return { user: who, session, userTurn, reply, recording };
}
const claim = async (limit = 50) => server('SELECT * FROM public.server_claim_live_reply_archives_v1($1)', [limit]);
const claimOf = async (reply) => (await claim()).find((c) => c.reply_id === reply);
const source = async (reply, key, index) => (await server('SELECT * FROM public.server_read_live_reply_archive_source_v1($1, $2, $3)', [reply, key, index]))[0]?.pcm ?? null;
const accept = async (reply, key, size) => (await one('SELECT * FROM public.server_accept_live_reply_archive_v1($1, $2, $3)', [reply, key, size])).outcome;
const readArchive = async (user, reply) => server('SELECT * FROM public.server_read_live_reply_archive_v1($1, $2)', [user, reply]);
const sessionReplies = async (user, session, turns) => server('SELECT * FROM public.server_read_session_voice_replies_v1($1, $2, $3::uuid[])', [user, session, turns]);
const WAV_BYTES = 44 + PCM_A.length + PCM_B.length;
const queued = async (key) => (await rows('SELECT not_before FROM introduction_sharing_private.media_erasure_queue WHERE storage_key = $1', [key]))[0] ?? null;
async function archived(options = {}) {
  const fixture = await spokenReply(options);
  const claimed = await claimOf(fixture.reply);
  assert.ok(claimed, 'the fixture is claimed');
  assert.equal(await accept(fixture.reply, claimed.storage_key, WAV_BYTES), 'STORED');
  return { ...fixture, key: claimed.storage_key };
}
async function openGate() {
  await owner();
  await rows(`SELECT * FROM voice_private.set_voice_launch_capability_v1('PERSONAL_VOICE_NOTE', 'ENABLED', 'SATISFIED', 'verify-0234', 'real-PostgreSQL proof')`);
}
const grant = async (user, version) => (await one('SELECT * FROM public.server_grant_voice_recording_consent_v1($1, $2, $3)', [user, randomUUID(), version])).outcome;

// ------------------------------------------------------------------ catalogue
async function verifyCatalogue(report) {
  await report.section('C0 the archive table, its triggers, the internals and the server functions; the key checks; the coverage row; scopes closed', async () => {
    const [table] = await rows(`SELECT pg_get_userbyid(c.relowner) AS owner, c.relrowsecurity AS rls FROM pg_class c
        WHERE c.oid = 'voice_private.live_reply_archives'::regclass`);
    assert.deepEqual(table, { owner: 'postgres', rls: true });
    for (const role of ['anon', 'authenticated', 'service_role']) {
      const [{ any }] = await rows(`SELECT has_table_privilege($1, 'voice_private.live_reply_archives', 'SELECT,INSERT,UPDATE,DELETE') AS any`, [role]);
      assert.equal(any, false, `C0 ${role} has no table privilege`);
    }
    const checks = (await rows(`SELECT conname FROM pg_constraint WHERE conrelid = 'voice_private.live_reply_archives'::regclass ORDER BY 1`)).map((r) => r.conname);
    assert.deepEqual(checks, ['live_reply_archives_audio_check', 'live_reply_archives_key_check', 'live_reply_archives_key_key', 'live_reply_archives_pk',
      'live_reply_archives_shape_check', 'live_reply_archives_size_check', 'live_reply_archives_state_check', 'live_reply_archives_stream_fk', 'live_reply_archives_user_fk']);
    const triggers = await rows(`SELECT tgname, tgrelid::regclass::text AS rel, tgfoid::regprocedure::text AS fn FROM pg_trigger
        WHERE tgname IN ('live_reply_archives_queue_key', 'recordings_forget_note_replies') ORDER BY 1`);
    assert.deepEqual(triggers, [
      { tgname: 'live_reply_archives_queue_key', rel: 'voice_private.live_reply_archives', fn: 'voice_private.queue_reply_archive_key_v1()' },
      { tgname: 'recordings_forget_note_replies', rel: 'voice_private.recordings', fn: 'voice_private.forget_note_replies_v1()' }]);
    for (const sig of [...INTERNALS, ...SERVER]) {
      const [f] = await rows(`SELECT pg_get_userbyid(p.proowner) AS owner, p.prosecdef AS definer, p.proconfig AS config,
          EXISTS (SELECT 1 FROM aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a WHERE a.grantee = 0) AS to_public
          FROM pg_proc p WHERE p.oid = $1::regprocedure`, [sig]);
      assert.deepEqual(f, { owner: 'postgres', definer: true, config: ['search_path=""'], to_public: false }, `C0 ${sig}`);
      for (const role of ['anon', 'authenticated', 'service_role']) {
        const [{ allowed }] = await rows('SELECT has_function_privilege($1, $2, \'EXECUTE\') AS allowed', [role, sig]);
        assert.equal(allowed, SERVER.includes(sig) && role === 'service_role', `C0 ${role} on ${sig}`);
      }
    }
    for (const [rel, con] of [['introduction_sharing_private.media_erasure_queue', 'media_erasure_queue_key_check'], ['account_erasure_private.media_pending', 'media_pending_key_check']]) {
      const [{ def }] = await rows('SELECT pg_get_constraintdef(oid) AS def FROM pg_constraint WHERE conname = $1 AND conrelid = $2::regclass', [con, rel]);
      assert.match(def, /\^\(intro-media\|voice-note\|voice-call\|voice-reply\)\/\[0-9a-f-\]\{36\}\$/u, `C0 ${con} admits voice-reply/`);
      assert.doesNotMatch(def, /voice-transient/u, `C0 ${con} refuses voice-transient/`);
    }
    assert.deepEqual(await rows(`SELECT coverage FROM account_erasure_private.coverage_registry WHERE relation = 'voice_private.live_reply_archives'`), [{ coverage: 'VOICE' }]);
    const states = await rows('SELECT feature_flag_state, launch_requirements_state FROM voice_private.voice_launch_capability_states');
    assert.ok(states.length === 4 && states.every((s) => s.feature_flag_state === 'DISABLED' && s.launch_requirements_state === 'UNSATISFIED'), 'C0 closed');
  });

  await report.section('C1 each forward replacement is its origin statement with exactly the declared edits; the live body is it', async () => {
    assert.equal(SUBSTITUTIONS.length, 3);
    for (const substitution of SUBSTITUTIONS) {
      const statement = substitutedStatement(substitution);
      assert.equal(M0234.split(statement).length - 1, 1, `C1 ${substitution.key}: 0234 writes the derived statement exactly once`);
      const written = extractStatement(M0234, substitution.header);
      assert.equal(written.statement, statement, `C1 ${substitution.key}: the statement`);
      const name = substitution.header.replace(/^FUNCTION /u, '').replace(/\($/u, '');
      const live = await rows(`SELECT p.prosrc FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace WHERE n.nspname || '.' || p.proname = $1`, [name]);
      assert.equal(live.length, 1, `C1 ${name} has one overload`);
      assert.equal(live[0].prosrc, substitutedBody(substitution.key), `C1 ${substitution.key}: the live body`);
    }
  });

  await report.section('C2 VOICE_RECORDING_V4 current (the API\'s rows), V3 history; V4 = V3 with exactly K-03 and K-08 replaced', async () => {
    const texts = await rows(`SELECT version, is_current, text_ar, text_en, text_ar_sha256, text_en_sha256 FROM voice_private.consent_texts ORDER BY version`);
    // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 G2 Closure (migration 0261, 2026-12-15, the PO's Final Decisions & G2 Closure Directions §1; a declared re-anchor): 0261 installs VOICE_RECORDING_V5 (V4 + K-16 after K-07) as current; V4 is history, word for word, and
    // the API still carries every V4 line (V5 keeps them all; verify-migration-0261 pins V5 itself).
    const v5Applied = await voiceConsentV5Applied(rows);
    // RE-ANCHORED by ANDEEL FULL IDENTITY MIGRATION-01 (migration 0280, 2026-12-19, the Product Owner's D-1; a declared re-anchor): 0280 installs VOICE_RECORDING_V6 (V5 with the product name alone changed) as current; V5 is history, word for word (verify-migration-0280 pins V6).
    const v6Applied = await voiceConsentV6Applied(rows);
    assert.deepEqual(texts.map((t) => [t.version, t.is_current]), [['VOICE_RECORDING_V1', false], ['VOICE_RECORDING_V2', false], [VOICE_CONSENT_V3, false], [VOICE_CONSENT_V4, !v5Applied],
      ...(v5Applied ? [[VOICE_CONSENT_V5, !v6Applied]] : []), ...(v6Applied ? [[VOICE_CONSENT_V6, true]] : [])]);
    const v4 = texts.find((t) => t.version === VOICE_CONSENT_V4);
    const v3 = texts.find((t) => t.version === VOICE_CONSENT_V3);
    assert.deepEqual([sha256(v4.text_ar), sha256(v4.text_en)], [VOICE_CONSENT_V4_AR_SHA256, VOICE_CONSENT_V4_EN_SHA256], 'C2 the guarded digests');
    assert.deepEqual([v4.text_ar_sha256, v4.text_en_sha256], [VOICE_CONSENT_V4_AR_SHA256, VOICE_CONSENT_V4_EN_SHA256], 'C2 the recorded digests');
    for (const language of ['ar', 'en']) {
      const now = v4[`text_${language}`].split('\n');
      const before = v3[`text_${language}`].split('\n');
      assert.equal(now.length, 15, `C2 ${language}: K-01 ... K-15`);
      const changed = now.map((line, i) => (line === before[i] ? null : `K-${String(i + 1).padStart(2, '0')}`)).filter(Boolean);
      assert.deepEqual(changed, ['K-03', 'K-08'], `C2 ${language}: exactly K-03 and K-08 changed`);
      // The API serves the same lines (apps/api/src/voice-media/voice-consent-text.ts).
      for (const line of now) assert.ok(API_CONSENT.includes(line.replace(/'/gu, "\\'")), `C2 ${language}: the API carries "${line.slice(0, 40)}"`);
    }
    assert.doesNotMatch(v4.text_ar.split('\n')[2], /30 يومًا من وصولها/u, 'C2 a voice message has no 30 days any more');
    const [served] = await server('SELECT * FROM public.server_read_voice_consent_text_v1()');
    assert.equal(served.consent_version, v6Applied ? VOICE_CONSENT_V6 : v5Applied ? VOICE_CONSENT_V5 : VOICE_CONSENT_V4, v6Applied ? 'C2 the served text is V6' : v5Applied ? 'C2 the served text is V5' : 'C2 the served text is V4');
  });
}

// ------------------------------------------------------------------ behaviour
async function verifyBehaviour(report) {
  await q('BEGIN');
  try {
    await report.isolated('B1 a note accepted now is permanent; a 30-day note stays valid; any other expiry is refused', async () => {
      await openGate();
      const user = await human();
      const session = await newSession(user);
      assert.notEqual(await grant(user, VOICE_CONSENT_V3), 'GRANTED', 'B1 V3 can no longer be granted');
      // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 G2 Closure (migration 0261, 2026-12-15, the PO's Final Decisions & G2 Closure Directions §1; a declared re-anchor): the grantable text is V5 once 0261 is applied (V4 is then refused, as V3 is here).
      assert.equal(await grant(user, await voiceConsentV6Applied(rows) ? VOICE_CONSENT_V6 : await voiceConsentV5Applied(rows) ? VOICE_CONSENT_V5 : VOICE_CONSENT_V4), 'GRANTED');
      const recording = randomUUID();
      await owner();
      await q(`INSERT INTO voice_private.recordings (id, user_id, session_id, recording_kind, begin_command_id, recording_state, upload_deadline)
               VALUES ($1, $2, $3, 'VOICE_NOTE', $4, 'PENDING_UPLOAD', clock_timestamp() + interval '10 minutes')`, [recording, user, session, randomUUID()]);
      await q(`INSERT INTO voice_private.recording_objects (recording_id, track, segment_index, storage_key, object_state, content_type, byte_size, upload_deadline)
               VALUES ($1, 'NOTE', 0, $2, 'PENDING_UPLOAD', 'audio/mp4', 2048, clock_timestamp() + interval '10 minutes')`, [recording, `voice-note/${randomUUID()}`]);
      const accepted = await one('SELECT outcome, retention_expires_at = \'infinity\'::timestamptz AS forever FROM public.server_accept_voice_note_v1($1, $2, 2048)', [user, recording]);
      assert.deepEqual(accepted, { outcome: 'ACCEPTED', forever: true });
      const [{ forever }] = await rows(`SELECT retention_expires_at = 'infinity'::timestamptz AS forever FROM voice_private.recordings WHERE id = $1`, [recording]);
      assert.equal(forever, true, 'B1 stored with no automatic expiry');
      assert.ok(await storedNote(user, session, { permanent: false }), 'B1 a 30-day note is still valid');
      // A stored note's expiry cannot be changed at all (0183's durability guard), and no note is stored with another expiry.
      await rt.rejected(() => q(`UPDATE voice_private.recordings SET retention_expires_at = accepted_at + interval '30 days' WHERE id = $1`, [recording]), ['55000'], /VOICE_RECORDING_IS_DURABLE/u);
      await rt.rejected(() => q(`INSERT INTO voice_private.recordings (id, user_id, session_id, recording_kind, begin_command_id, accepted_at, retention_expires_at, recording_state)
               VALUES ($1, $2, $3, 'VOICE_NOTE', $4, clock_timestamp(), clock_timestamp() + interval '10 days', 'STORED')`, [randomUUID(), user, session, randomUUID()]), ['23514']);
    });

    await report.isolated('B2 claim, source, accept, reads: the reply becomes permanent with its note and its PCM rows leave', async () => {
      const { user, session, userTurn, reply } = await spokenReply();
      const claimed = await claimOf(reply);
      assert.ok(claimed && KEY.test(claimed.storage_key), 'B2 claimed under a voice-reply key');
      assert.deepEqual([claimed.user_id, claimed.segment_count, Number(claimed.audio_ms)], [user, 2, 5]);
      assert.equal(await claimOf(reply), undefined, 'B2 not claimed twice while its upload may land');
      assert.deepEqual(await source(reply, claimed.storage_key, 0), PCM_A);
      assert.deepEqual(await source(reply, claimed.storage_key, 1), PCM_B);
      assert.equal(await source(reply, `voice-reply/${randomUUID()}`, 0), null, 'B2 another key reads nothing');
      assert.equal(await accept(reply, claimed.storage_key, WAV_BYTES + 2), 'SIZE_MISMATCH');
      assert.equal(await accept(reply, `voice-reply/${randomUUID()}`, WAV_BYTES), 'UNAVAILABLE');
      assert.deepEqual(await readArchive(user, reply), [], 'B2 nothing readable before it is stored');
      assert.equal(await accept(reply, claimed.storage_key, WAV_BYTES), 'STORED');
      assert.equal(await accept(reply, claimed.storage_key, WAV_BYTES), 'STORED', 'B2 idempotent');
      const [stream] = await rows(`SELECT expires_at = 'infinity'::timestamptz AS forever FROM voice_private.live_reply_streams WHERE reply_id = $1`, [reply]);
      assert.equal(stream.forever, true, 'B2 the stream is permanent');
      assert.deepEqual(await rows('SELECT segment_index FROM voice_private.live_reply_segments WHERE reply_id = $1', [reply]), [], 'B2 its PCM left PostgreSQL');
      const read = await readArchive(user, reply);
      assert.deepEqual(read.map((r) => [r.storage_key, Number(r.byte_size), Number(r.audio_ms)]), [[claimed.storage_key, WAV_BYTES, 5]]);
      assert.deepEqual(await sessionReplies(user, session, [userTurn]), [{ turn_id: userTurn, reply_id: reply, audio_ms: '5', playable: true }]);
      const stranger = await human();
      assert.deepEqual(await readArchive(stranger, reply), [], 'B2 another person reads nothing');
      assert.deepEqual(await sessionReplies(stranger, session, [userTurn]), [], 'B2 another person\'s session names nothing');
      assert.equal(await claimOf(reply), undefined, 'B2 an archived reply is never claimed again');
      await rt.rejected(() => server('SELECT * FROM public.server_claim_live_reply_archives_v1(0)'), ['22023'], /VOICE_REQUEST_INVALID/u);
    });

    await report.isolated('B3 never claimed: a 30-day note\'s reply, a reply in its first 20 seconds, one about to expire, a failed one, a typed one', async () => {
      const legacy = await spokenReply({ permanent: false });
      const fresh = await spokenReply({ finishedAgo: '5 seconds' });
      const expiring = await spokenReply({ expiresIn: '10 seconds' });
      const failed = await spokenReply({ state: 'FAILED' });
      const typed = await spokenReply({ voice: false });
      const claimed = (await claim()).map((c) => c.reply_id);
      for (const [why, fixture] of [['30-day', legacy], ['fresh', fresh], ['expiring', expiring], ['failed', failed], ['typed', typed]]) {
        assert.ok(!claimed.includes(fixture.reply), `B3 ${why} is not claimed`);
      }
      // A reply to a 30-day note keeps its 15-minute window and is played as before.
      assert.deepEqual((await sessionReplies(legacy.user, legacy.session, [legacy.userTurn])).map((r) => r.playable), [true]);
    });

    await report.isolated('B4 the owner deletes the note: the archive leaves, its key is queued now, the reply is not readable or playable', async () => {
      const a = await archived();
      assert.equal((await one('SELECT * FROM public.server_delete_voice_recording_v1($1, $2)', [a.user, a.recording])).outcome, 'DELETED');
      assert.deepEqual(await rows('SELECT reply_id FROM voice_private.live_reply_archives WHERE reply_id = $1', [a.reply]), []);
      const [{ due }] = await rows('SELECT not_before <= clock_timestamp() AS due FROM introduction_sharing_private.media_erasure_queue WHERE storage_key = $1', [a.key]);
      assert.equal(due, true, 'B4 the archived key is queued for erasure now');
      assert.deepEqual(await readArchive(a.user, a.reply), []);
      assert.deepEqual((await sessionReplies(a.user, a.session, [a.userTurn])).map((r) => r.playable), [false]);
      const [{ gone }] = await rows('SELECT expires_at <= clock_timestamp() AS gone FROM voice_private.live_reply_streams WHERE reply_id = $1', [a.reply]);
      assert.equal(gone, true, 'B4 the stream is no longer readable');
      // A pending archive whose note is deleted before the upload lands is refused and its key queued.
      const p = await spokenReply();
      const claimed = await claimOf(p.reply);
      assert.equal((await one('SELECT * FROM public.server_delete_voice_recording_v1($1, $2)', [p.user, p.recording])).outcome, 'DELETED');
      assert.equal(await accept(p.reply, claimed.storage_key, WAV_BYTES), 'UNAVAILABLE');
      assert.ok(await queued(claimed.storage_key), 'B4 the pending key is queued');
    });

    await report.isolated('B5 a lapsed upload is re-claimed under a new key; the lapsed key is queued after its grace', async () => {
      const { reply } = await spokenReply();
      const first = await claimOf(reply);
      await owner();
      await q(`UPDATE voice_private.live_reply_archives SET upload_deadline = clock_timestamp() - interval '1 second' WHERE reply_id = $1`, [reply]);
      assert.equal(await accept(reply, first.storage_key, WAV_BYTES), 'UNAVAILABLE', 'B5 a lapsed upload is not accepted');
      const second = await claimOf(reply);
      assert.ok(second && second.storage_key !== first.storage_key, 'B5 a new key');
      const [{ later }] = await rows('SELECT not_before > clock_timestamp() AS later FROM introduction_sharing_private.media_erasure_queue WHERE storage_key = $1', [first.storage_key]);
      assert.equal(later, true, 'B5 the lapsed key waits out its grace');
      assert.equal(await accept(reply, second.storage_key, WAV_BYTES), 'STORED');
    });

    await report.isolated('B6 the store\'s reconcile queues an unknown voice-reply key and keeps an archived one', async () => {
      const a = await archived();
      const unknown = `voice-reply/${randomUUID()}`;
      const [{ enqueued }] = await server('SELECT * FROM public.server_enqueue_unknown_voice_media_v1($1::text[])', [[a.key, unknown]]);
      assert.equal(enqueued, 1);
      assert.ok(await queued(unknown), 'B6 the unknown key is queued');
      assert.equal(await queued(a.key), null, 'B6 the archived key is kept');
    });

    await report.isolated('B7 the account erasure queues and tracks every archived key and removes the archive rows', async () => {
      const a = await archived();
      await owner();
      const [{ id: deletion }] = await rows(`INSERT INTO personal_data_private.account_deletions (user_id, command_id, status, requested_at, final_at)
          VALUES ($1, gen_random_uuid(), 'SCHEDULED', clock_timestamp() - interval '8 days', clock_timestamp() - interval '1 day') RETURNING id`, [a.user]);
      await asRole('service_role');
      const [{ outcome }] = await rows('SELECT public.server_erase_account_v1($1) AS outcome', [deletion]);
      await owner();
      assert.equal(outcome, 'ERASED');
      assert.ok(await queued(a.key), 'B7 queued');
      assert.deepEqual(await rows('SELECT deletion_id FROM account_erasure_private.media_pending WHERE storage_key = $1', [a.key]), [{ deletion_id: deletion }], 'B7 tracked');
      assert.deepEqual(await rows('SELECT reply_id FROM voice_private.live_reply_archives WHERE user_id = $1', [a.user]), [], 'B7 no archive row');
    });

    await report.isolated('B8 the Fast Voice Path\'s sweep leaves an archived reply alone', async () => {
      const a = await archived();
      await server('SELECT * FROM public.server_sweep_fast_voice_v1(100)');
      assert.deepEqual((await readArchive(a.user, a.reply)).map((r) => r.storage_key), [a.key]);
    });

    await report.isolated('N1 NEGATIVE CONTROL: without the "note is permanent" condition a reply to a 30-day note is claimed', async () => {
      const statement = extractStatement(M0234, 'FUNCTION public.server_claim_live_reply_archives_v1(').statement;
      const condition = '              AND voice_private.live_reply_note_permanent_v1(s.user_id, s.source_turn_id)\n';
      assert.equal(statement.split(condition).length - 1, 1, 'N1 the condition is present');
      await owner();
      await q(statement.replace('CREATE FUNCTION', 'CREATE OR REPLACE FUNCTION').replace(condition, ''));
      const legacy = await spokenReply({ permanent: false });
      assert.ok(await claimOf(legacy.reply), 'N1 B3 would fail');
    });
  } finally {
    await q('ROLLBACK');
  }
}

runVerifier('0234', async (setStage) => {
  await rt.client.connect();
  await q("SET lock_timeout = '10s'");
  await q("SET statement_timeout = '120s'");
  const report = createScenarioReport('0234', { query: q, restore: () => owner() });
  setStage('catalogue');
  await verifyCatalogue(report);
  setStage('behaviour');
  await verifyBehaviour(report);
  report.print();
  report.assertAllPassed();
  const [{ residue }] = await rows(`SELECT (SELECT count(*) FROM voice_private.live_reply_archives)
      + (SELECT count(*) FROM voice_private.voice_launch_capability_states WHERE feature_flag_state <> 'DISABLED') AS residue`);
  assert.equal(Number(residue), 0, 'the run leaves nothing behind');
}, () => rt.client.end().catch(() => undefined));
