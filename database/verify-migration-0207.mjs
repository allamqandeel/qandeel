// Real-PostgreSQL verifier for migration 0207 (S8B-07 CP2-B, delivering the finished Replay video; the PO's "FINAL EXECUTION
// AUTHORIZATION", 2026-11-30, P-1 – P-9 and controls A – F; contract v0.2 FINAL with its annex).
//
//   C1  catalogue: the six relations (keys, cascades, guards, no grant to any role, the registry), the definers the Replay
//       pool role's only and pinned, the internals nobody's, the descriptor pin (V1 unchanged, V2 exact), both I-06C seams
//       still fail-closed, the 0196 rules (one artifact writer, no lock, no dynamic SQL), no public replay function, the
//       Replay census 36, every gate closed, 0207 follows 0206
//   F1  the fingerprint: the layout's parts and the coverage rule (a part before the last exact on the grid, the last
//       covered by its final unit), part 1's priming, the lease; a part without one never becomes READY; the release
//       stamps both deadlines (each only earlier), a failed set ends them now, a lost source ends them in the sweep
//   F2  the deadlines never move later (the guard), and a retried release keeps the first
//   E1  the check before a delivery: the owner, the export finished, the gate, the source, the destination package on the
//       export's version; the evidence: the three phone words, idempotent, COMMAND_REUSED, PUBLISHED refused from a phone
//   U1  the upload: reserve (idempotent, COMMAND_REUSED, FILE_TOO_LARGE, a live call, a closed gate, not publishable);
//       the attempt's key in the ledger before its first byte and held; one attempt at a time; never after VERIFIED (no
//       replacement); INTERRUPTED, REFUSED, the attempt cap; the heartbeat refuses on a live call
//   U2  commit: re-checks everything; a retried commit answers the same object after the fingerprints are gone; cancel,
//       expiry and withdrawal races; the claim never takes a held or attached key, and an erased key is never re-entered
//   P1  D-07, end to end through the REAL I-06C chain (both seams and the Public prerequisite replaced by verifier probes
//       inside the rolled-back transaction): a V2 Replay's DOWNLOAD and PUBLISH packages prepared, approved and
//       authorized; the export audio fingerprinted; the video reserved, verified, committed and attached; I-06C commits
//       the publication; a second person is served the key; the sweep writes PUBLISHED; the owner's withdrawal stops the
//       next read and makes the key due; the source's end does not remove a published video
//   P2  a publication that ends (an approval withdrawn) is withdrawn by the sweep; one never published within an hour
//   G0  the creator's path (G-1; the PO's "G-1 FINAL AUTHORIZATION", 2026-11-30): four INVOKER wrappers, four
//       replay_private definers, `authenticated` only, auth.uid() alone; the four frozen I-06C acts still nobody's
//   G1  the creator's path end to end, as the human under the `authenticated` role: a closed gate or a production seam
//       hides and refuses everything; «إنشاء فيديو» authorizes a DOWNLOAD package alone; «مشاركة» its own SHARE package;
//       the publish confirmation its own PUBLISH package (S5-02's Public draft, READY, not authorized); retries and fresh
//       commands never duplicate a package, a draft or a publication; a stranger reaches nothing; no DOWNLOAD or SHARE
//       package publishes; the publication only after the video is attached; saving and sharing go on after it;
//       «إلغاء النشر» is never gated, stops the serving at once and makes the key due
//   A1  account erasure: every row goes with the account; every key it held is due now
//   S1  after every scenario rolled back: the production seam bodies are byte for byte what they were
//
// Every scenario runs inside one transaction that is rolled back. Packages for the narrow scenarios are fixture surgery
// (session_replication_role = replica, as verify-0206); P1 builds them through I-06C itself. No media byte exists here:
// the store's keys are rows only (the bytes are the API proofs' and the device session's).
import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import process from 'node:process';
import { createPersonalReplayRuntime, runVerifier } from './replay-personal-verifier-support.mjs';
import { createScenarioReport } from './verifier-scenarios.mjs';
import { endFixtureCall, fixtureCall } from './live-call-0189-anchor.mjs';
import { withoutPartRefusal0342 } from './replay-parts-0342-anchor.mjs';
import { voiceInternals0207 } from './replay-rb2-census.mjs';

const M0206 = '0206_s8b_07_replay_export_audio_v1.sql';
const M0207 = '0207_s8b_07_replay_distribution_delivery_v1.sql';
const POOL = 'qandeel_replay_media';
const GATE = 'REPLAY_AUDIO_DISTRIBUTION';
const rt = createPersonalReplayRuntime(process.env.DATABASE_URL);
const { asRole } = rt;
/** Every query error of the running scenario (code, first line, the statement), so a failure names its FIRST cause. */
const noted = (sql, run) => {
  progress.step = sql.slice(0, 120).replace(/\s+/gu, ' ');
  const step = progress.step;
  return run().catch((error) => {
    if (progress.errors.length < 8) progress.errors.push(`${error?.code ?? '?'} ${String(error?.message ?? error).split('\n')[0]} [${step}]`);
    throw error;
  });
};
const q = (sql, values) => noted(sql, () => rt.q(sql, values));
const rows = (sql, values) => noted(sql, () => rt.rows(sql, values));
const owner = () => asRole('postgres');

const RELATIONS = Object.freeze(['voice_private.export_audio_fingerprints', 'voice_private.export_delivery_windows',
  'voice_private.distribution_delivery_evidence',
  'voice_private.public_media_uploads', 'voice_private.public_media_objects', 'voice_private.public_media_erasures']);
const F = Object.freeze({
  FINGERPRINT: 'public.server_record_export_audio_fingerprint_v1(uuid,uuid,integer,text,text,integer,text)',
  DESTINATIONS: 'public.server_read_export_destinations_v1(uuid,uuid)',
  CHECK: 'public.server_check_export_delivery_v1(uuid,uuid,uuid)',
  RECORD: 'public.server_record_export_delivery_v1(uuid,uuid,uuid,text)',
  BEGIN: 'public.server_begin_public_media_upload_v1(uuid,uuid,uuid,uuid,bigint,text)',
  START: 'public.server_start_public_media_attempt_v1(uuid,uuid)',
  HEARTBEAT: 'public.server_heartbeat_public_media_attempt_v1(uuid)',
  FINISH: 'public.server_finish_public_media_attempt_v1(uuid,text)',
  COMMIT: 'public.server_commit_public_media_v1(uuid,uuid)',
  CANCEL: 'public.server_cancel_public_media_upload_v1(uuid,uuid)',
  STATUS: 'public.server_read_public_media_upload_v1(uuid,uuid)',
  WITHDRAW: 'public.server_withdraw_public_media_v1(uuid,uuid)',
  RESOLVE: 'public.server_resolve_public_media_v1(text,uuid)',
  SWEEP: 'public.server_sweep_public_media_v1(integer)',
  CLAIM: 'public.server_claim_public_media_erasures_v1(integer,integer)',
  ERASED: 'public.server_complete_public_media_erasure_v1(text,uuid)',
});
const G = Object.freeze({
  READ: 'public.read_my_replay_video_availability_v1(uuid,uuid)',
  PREPARE: 'public.prepare_my_replay_video_package_v1(uuid,uuid,uuid,text)',
  PUBLISH: 'public.publish_my_replay_video_v1(uuid,uuid)',
  WITHDRAW: 'public.withdraw_my_replay_video_publication_v1(uuid,uuid)',
});
const G_DEFINERS = Object.freeze(Object.values(G).map((fn) => fn.replace(/^public\./u, 'replay_private.')));
const FROZEN_I06C = Object.freeze(['public.prepare_replay_distribution_package_v1', 'public.approve_replay_distribution_v1',
  'public.withdraw_replay_distribution_approval_v1', 'public.authorize_replay_distribution_v1']);
const REPLACED = Object.freeze(['public.server_complete_transient_media_job_v1(uuid,uuid,bigint,bigint,text,bigint,bigint,bigint,integer)',
  'public.server_release_transient_media_v1(uuid,uuid)']);
const ANALYTICAL_SEAM = 'public.resolve_replay_analytical_distribution_authority_v1(uuid)';
const PREREQUISITE_SEAM = 'public.resolve_replay_distribution_prerequisites_v1(uuid,text)';
const PUBLIC_SEAM = 'public.resolve_public_publication_prerequisites_v1(uuid,uuid)';
const NO_KEY = /storage_key|object_key|url|path|bucket|recording_id|transcript|content|body/u;
const DIGEST = (c) => `sha256:${c.repeat(64)}`;
const num = (v) => (v === null || v === undefined ? v : Number(v));
const HOUR = 3_600_000;
/** The scenario and the last step under way, for the watchdog's report (a verifier never hangs silently). */
const progress = { scenario: 'catalogue', step: '', errors: [] };
const step = (label) => { progress.step = label; };

async function rejected(operation, codes, message = null) {
  await q('SAVEPOINT rj');
  let error;
  try { await operation(); } catch (caught) { error = caught; } finally { await q('ROLLBACK TO SAVEPOINT rj'); await q('RELEASE SAVEPOINT rj'); }
  await owner();
  assert.ok(error, 'operation unexpectedly succeeded');
  assert.ok(codes.includes(error.code), `unexpected rejection ${error.code}: ${error.message}`);
  if (message) assert.match(`${error.message} ${error.constraint ?? ''}`, message);
  return error;
}
async function tm(sql, values = []) {
  await asRole(POOL);
  const result = await rows(sql, values);
  await owner();
  return result;
}
async function replica(work) {
  await owner();
  await q("SET LOCAL session_replication_role = 'replica'");
  try { await work(); } finally { await q("SET LOCAL session_replication_role = 'origin'"); }
}

// ------------------------------------------------------------------ fixtures (verify-0206's, direct rows)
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
async function noteRecording(user, session) {
  const id = randomUUID();
  await owner();
  await q(`WITH n AS (SELECT clock_timestamp() AS t)
           INSERT INTO voice_private.recordings (id, user_id, session_id, recording_kind, begin_command_id, accepted_at,
                                                 retention_expires_at, recording_state)
           SELECT $1, $2, $3, 'VOICE_NOTE', gen_random_uuid(), n.t, n.t + interval '30 days', 'STORED' FROM n`, [id, user, session]);
  await q(`INSERT INTO voice_private.recording_objects (recording_id, track, segment_index, storage_key, object_state,
                                                        content_type, byte_size, upload_deadline, stored_at)
           VALUES ($1, 'NOTE', 0, $2, 'STORED', 'audio/mp4', 2048, clock_timestamp(), clock_timestamp())`, [id, `voice-note/${randomUUID()}`]);
  return id;
}
async function callRecording(user, session, tracks) {
  const id = randomUUID();
  await owner();
  const [{ t }] = await rows('SELECT clock_timestamp()::text AS t');
  const call = await fixtureCall(q, rows, { id: randomUUID(), user, session, startedAt: t });
  await q(`UPDATE voice_private.calls SET state = 'ENDED', end_reason = 'USER_ENDED', ended_at = clock_timestamp(), grace_until = NULL,
             seat_lease_until = NULL WHERE id = $1`, [call]);
  await q(`INSERT INTO voice_private.recordings (id, user_id, session_id, recording_kind, call_id, started_at, retention_expires_at,
                                                 recording_state, sealed_by)
           VALUES ($1, $2, $3, 'LIVE_CALL', $4, $5::timestamptz, $5::timestamptz + interval '30 days', 'STORED', 'WRITER')`,
  [id, user, session, call, t]);
  for (const [track, pieces] of Object.entries(tracks)) {
    for (const [index, [start, end]] of pieces.entries()) {
      await q(`INSERT INTO voice_private.recording_objects (recording_id, track, segment_index, storage_key, object_state, content_type,
                 byte_size, clock_start_ms, clock_end_ms, upload_deadline, stored_at)
               VALUES ($1, $2, $3, $4, 'STORED', 'audio/ogg', 1000, $5, $6, clock_timestamp(), clock_timestamp())`,
      [id, track, index, `voice-call/${randomUUID()}`, start, end]);
    }
  }
  return { recording: id, call };
}
async function conversation(user, session, turns) {
  await owner();
  let sp = Number((await rows('SELECT coalesce((SELECT current_sp FROM public.session_semantic_clocks WHERE session_id = $1), 0) AS sp',
    [session]))[0].sp);
  for (const [t, turn] of turns.entries()) {
    const id = randomUUID();
    const batch = randomUUID();
    const content = `message ${t + 1}`;
    await q(`INSERT INTO public.conversation_turns (id, session_id, user_id, role, status, content)
             VALUES ($1, $2, $3, $4, 'COMPLETED', $5)`, [id, session, user, turn.role, content]);
    await q(`INSERT INTO public.conversation_unit_commit_batches (id, user_id, session_id, source_turn_id, canonical_fingerprint,
               source_content_sha256, unit_count, evaluator_version, policy_version, segmentation_provider, segmentation_model,
               segmentation_prompt_version)
             VALUES ($1, $2, $3, $4, sha256($5::bytea), sha256($5::bytea), $6, 'v1', 'v1', 'PROBE', 'probe', 'v1')`,
    [batch, user, session, id, Buffer.from(`${session}:${id}`), turn.units]);
    const v = turn.voice;
    if (v) {
      const assistant = turn.role === 'ASSISTANT';
      await q(`INSERT INTO public.conversation_turn_voice_sources
                 (turn_id, user_id, session_id, source_role, source_modality, transcript_origin, asr_confidence_band, recording_id,
                  anchor_start_ms, anchor_end_ms, spoken, delivery_state)
               VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)`,
      [id, user, session, turn.role, v.modality, assistant ? null : 'MACHINE_ASR', assistant ? null : 'HIGH', v.recording,
        v.a, v.b, assistant ? true : null, assistant ? 'COMPLETE' : null]);
      if (turn.duration !== undefined) {
        await q(`INSERT INTO voice_private.note_transcriptions (recording_id, user_id, session_id, state, duration_ms, committed_turn_id)
                 VALUES ($1, $2, $3, 'COMMITTED', $4, $5)`, [v.recording, user, session, turn.duration, id]);
      }
    }
    for (let u = 0; u < turn.units; u += 1) {
      sp += 1;
      const body = `${content}, sentence ${u + 1}`;
      await q(`INSERT INTO public.conversation_units (id, user_id, session_id, source_turn_id, commit_batch_id, source_role, speaker_state,
                 source_modality, ordinal_within_turn, source_span_start, source_span_end, committed_text, source_content_sha256, session_position)
               VALUES (gen_random_uuid(), $1, $2, $3, $4, $5, 'RESOLVED', $6, $7, 0, $8, $9, sha256(convert_to($9, 'UTF8')), $10)`,
      [user, session, id, batch, turn.role, v ? v.modality : 'TEXT', u, [...body].length, body, sp]);
    }
  }
  await q('UPDATE public.session_semantic_clocks SET current_sp = $2 WHERE session_id = $1', [session, sp]);
}
const withTail = (turns) => [...turns, { role: turns.length % 2 === 0 ? 'USER' : 'ASSISTANT', units: 1 }];
async function replayOf(user, session, first, last) {
  const created = await rt.create(user, randomUUID(), session, first, last);
  assert.equal(created.outcome, 'CREATED', `fixture: the draft is created (${created.outcome})`);
  const previewed = await rt.preview(user, randomUUID(), created.replay_id, created.draft_revision);
  assert.equal(previewed.outcome, 'PREVIEW_READY', `fixture: the draft previews (${previewed.outcome})`);
  const finalized = await rt.finalize(user, randomUUID(), created.replay_id, previewed.replay_version_id);
  assert.equal(finalized.outcome, 'FINALIZED', `fixture: the version is finalized (${finalized.outcome})`);
  return { replay: created.replay_id, version: previewed.replay_version_id };
}
/** A one-moment V2 Replay of the person's own voice note (3000 ms), FINALIZED: one part, 141 AAC units. */
async function noteReplay(A = null) {
  const user = A ?? await human();
  const session = await newSession(user);
  const note = await noteRecording(user, session);
  await conversation(user, session, withTail([
    { role: 'USER', units: 1, voice: { recording: note, modality: 'VOICE_NOTE', a: 0, b: 3000 }, duration: 3000 }]));
  await rt.setGate();
  return { user, session, note, ...(await replayOf(user, session, 1, 1)) };
}
/** A 25-minute call: two parts, [0, 1 200 000) and [1 200 000, 1 500 000) (0206 E4). */
async function longReplay() {
  const user = await human();
  const session = await newSession(user);
  const long = await callRecording(user, session, { USER: [[0, 1_500_000]], QANDEEL: [] });
  await conversation(user, session, withTail([{ role: 'USER', units: 1, voice: { recording: long.recording, modality: 'LIVE_CALL_SPEECH', a: 0, b: 1_500_000 } }]));
  await rt.setGate();
  return { user, session, long, ...(await replayOf(user, session, 1, 1)) };
}
/** An I-06C package of `r` by fixture surgery (verify-0206's); PUBLISH packages get their Public bridge row too. */
async function packageOf(r, { destination = 'DOWNLOAD', authorized = destination !== 'PUBLISH_TO_PUBLIC_WORLD' } = {}) {
  const id = randomUUID();
  await replica(async () => {
    await q(`INSERT INTO public.replay_distribution_package_versions (id, replay_id, replay_version_id, source_manifest_version_id,
               source_class, destination_action, package_revision, authority_requirement_state, source_authority_resolution,
               analytical_authority_resolution, required_approver_count, authority_request_fingerprint, sanitization_contract_id,
               audience_safe_reference, created_at)
             SELECT $1, v.replay_id, v.id, v.source_manifest_version_id, 'MY_WORLD', $3,
                    coalesce((SELECT max(p.package_revision) FROM public.replay_distribution_package_versions p WHERE p.replay_id = v.replay_id), 0) + 1,
                    'RESOLVED_NO_HUMAN_REQUIREMENT', 'RESOLVED_NO_HUMAN_REQUIREMENT', 'RESOLVED_NO_HUMAN_REQUIREMENT', 0, $4,
                    'QANDEEL_REPLAY_EXPORT_SANITIZATION_V1', $5, clock_timestamp()
               FROM public.replay_versions v WHERE v.id = $2`,
    [id, r.version, destination, DIGEST('f'), `rdx1_${randomBytes(16).toString('hex')}`]);
    if (destination === 'PUBLISH_TO_PUBLIC_WORLD') {
      await q(`INSERT INTO public.replay_public_distribution_artifacts (package_item_id, public_manifest_version_id, public_experience_id,
                 public_body_form, public_source_class,
                 distribution_package_version_id, destination_action, replay_version_id, audience_safe_reference, created_at)
               SELECT gen_random_uuid(), gen_random_uuid(), gen_random_uuid(), 'RESERVED', 'REPLAY_ARTIFACT', p.id, p.destination_action, p.replay_version_id,
                      p.audience_safe_reference, clock_timestamp()
                 FROM public.replay_distribution_package_versions p WHERE p.id = $1`, [id]);
    }
    if (authorized) {
      await q(`INSERT INTO public.replay_distribution_authorizations (distribution_package_version_id, destination_action, replay_id,
                 replay_version_id, authorized_by_user_id, authority_request_fingerprint, effective_approval_count, distribution_state,
                 safety_state, moderation_state, entitlement_state, feature_state, launch_state, prerequisite_clearance_basis,
                 published_experience_version_id, authorized_at)
               VALUES ($1, $2, $3, $4, $5, $6, 0, $7, 'SAFETY_ALLOW', 'MODERATION_ALLOW', 'ENTITLED', 'FEATURE_ENABLED', 'LAUNCH_CLEARED',
                       'verify-0207 fixture', $8, clock_timestamp())`,
      [id, destination, r.replay, r.version, r.user, DIGEST('f'),
        destination === 'PUBLISH_TO_PUBLIC_WORLD' ? 'PUBLIC_PUBLICATION_COMMITTED' : 'AUTHORIZED_FOR_DELIVERY',
        destination === 'PUBLISH_TO_PUBLIC_WORLD' ? randomUUID() : null]);
    }
  });
  return id;
}
async function gate(open) {
  await owner();
  await rows(`SELECT * FROM voice_private.set_voice_launch_capability_v1($1, $2, $3, 'verify-0207', 'real-PostgreSQL proof')`,
    [GATE, open ? 'ENABLED' : 'DISABLED', open ? 'SATISFIED' : 'UNSATISFIED']);
}
const exportAudio = (user, pkg, paces = [], command = randomUUID()) =>
  tm('SELECT * FROM public.server_request_transient_export_audio_v1($1, $2, $3, $4::integer[])', [user, pkg, command, paces]);
async function claimSet(set) {
  const claimed = await tm('SELECT * FROM public.server_claim_transient_media_jobs_v1(25)');
  await owner();
  return rows(`SELECT id, lease_id, run_ordinal, expected_duration_ms FROM voice_private.transient_media_artifacts
                WHERE set_id = $1 AND job_state = 'RUNNING' AND id = ANY($2::uuid[]) ORDER BY run_ordinal`,
  [set, claimed.map((c) => c.job_id)]);
}
const record = async (job, kept, { asc = DIGEST('c'), preroll = job.run_ordinal === 1 ? DIGEST('d') : null, units = job.run_ordinal === 1 ? 1 : 0, kd = DIGEST('b') } = {}) =>
  (await tm(`SELECT public.server_record_export_audio_fingerprint_v1($1, $2, $3, $4, $5, $6, $7) AS ok`,
    [job.id, job.lease_id, kept, kd, asc, units, preroll]))[0].ok;
const complete = async (job, ms) => (await tm(`SELECT public.server_complete_transient_media_job_v1($1, $2, 1000, $3, $4, 10, 5, 100, 3) AS o`,
  [job.id, job.lease_id, ms, DIGEST('a')]))[0].o;
const release = (user, artifact) => tm('SELECT * FROM public.server_release_transient_media_v1($1, $2)', [user, artifact]);
/** The set's working-copy window (B′, D2 (a)). */
async function windowOf(set) {
  await owner();
  return (await rows('SELECT * FROM voice_private.export_delivery_windows WHERE set_id = $1', [set]))[0] ?? null;
}
async function fingerprintsOf(set) {
  await owner();
  return rows('SELECT * FROM voice_private.export_audio_fingerprints WHERE set_id = $1 ORDER BY part_ordinal', [set]);
}
/** A finished export of a one-part Replay: the set requested, fingerprinted, READY and released (the phone's DONE). */
async function finishedExport(r, pkg) {
  const [part] = await exportAudio(r.user, pkg);
  const [job] = await claimSet(part.set_id);
  assert.equal(await record(job, 141), true);
  assert.equal(await complete(job, 3000), 'READY');
  await release(r.user, part.artifact_id);
  return part.set_id;
}
const destinations = (user, set) => tm('SELECT * FROM public.server_read_export_destinations_v1($1, $2)', [user, set]);
const check = async (user, set, pkg) => (await tm('SELECT * FROM public.server_check_export_delivery_v1($1, $2, $3)', [user, set, pkg]))[0];
const evidence = async (user, command, pkg, outcome) =>
  (await tm('SELECT public.server_record_export_delivery_v1($1, $2, $3, $4) AS o', [user, command, pkg, outcome]))[0].o;
const begin = async (user, command, pkg, set, size = 1000, sha = DIGEST('e')) =>
  (await tm('SELECT * FROM public.server_begin_public_media_upload_v1($1, $2, $3, $4, $5, $6)', [user, command, pkg, set, size, sha]))[0];
const start = (user, upload) => tm('SELECT * FROM public.server_start_public_media_attempt_v1($1, $2)', [user, upload]);
const heartbeat = async (attempt) => (await tm('SELECT public.server_heartbeat_public_media_attempt_v1($1) AS ok', [attempt]))[0].ok;
const finish = async (attempt, outcome) => (await tm('SELECT public.server_finish_public_media_attempt_v1($1, $2) AS o', [attempt, outcome]))[0].o;
const commit = async (user, upload) => (await tm('SELECT * FROM public.server_commit_public_media_v1($1, $2)', [user, upload]))[0];
const status = async (user, upload) => (await tm('SELECT * FROM public.server_read_public_media_upload_v1($1, $2)', [user, upload]))[0];
const sweep = async () => (await tm('SELECT * FROM public.server_sweep_public_media_v1(100)'))[0];
const claim = () => tm('SELECT * FROM public.server_claim_public_media_erasures_v1(100, 0)');
/**
 * Is the key due, on the database clock that owns it. Declared by S8B-07 CP2-B REPLAY-DIST-01 (equal strength): a
 * JavaScript clock on Windows advances in ~15.6 ms steps and can trail PostgreSQL's, so a due_at compared with the JavaScript clock
 * failed locally on keys made due a moment earlier.
 */
async function dueNow(key) {
  await owner();
  return (await rows('SELECT due_at <= clock_timestamp() AS due FROM voice_private.public_media_erasures WHERE storage_key = $1', [key]))[0]?.due === true;
}
async function ledger(key) {
  await owner();
  return (await rows('SELECT * FROM voice_private.public_media_erasures WHERE storage_key = $1', [key]))[0] ?? null;
}
async function uploadRow(id) {
  await owner();
  return (await rows('SELECT * FROM voice_private.public_media_uploads WHERE id = $1', [id]))[0];
}
/** Moves instants of a row back by `ms` (fixture time travel; the guards are not the subject here, the CHECKs still hold). */
async function age(table, columns, where, values, ms) {
  const set = [columns].flat().map((c) => `${c} = ${c} - make_interval(secs => ${ms / 1000})`).join(', ');
  await replica(() => q(`UPDATE ${table} SET ${set} WHERE ${where}`, values));
}
const UPLOAD_TIMES = ['created_at', 'expires_at'];
async function liveCall(user) {
  await owner();
  const session = await newSession(user);
  const [{ t }] = await rows('SELECT clock_timestamp()::text AS t');
  return fixtureCall(q, rows, { id: randomUUID(), user, session, startedAt: t });
}
/** A narrow publishable fixture: a one-moment Replay, its DOWNLOAD and PUBLISH packages, a finished export. */
async function publishable() {
  const r = await noteReplay();
  await gate(true);
  const download = await packageOf(r);
  const publish = await packageOf(r, { destination: 'PUBLISH_TO_PUBLIC_WORLD' });
  const set = await finishedExport(r, download);
  return { ...r, download, publish, set };
}
/** Reserve, attempt, verify. */
async function verifiedUpload(f, command = randomUUID()) {
  const b = await begin(f.user, command, f.publish, f.set);
  const [a] = await start(f.user, b.upload_id);
  assert.equal(await finish(a.attempt_id, 'VERIFIED'), 'VERIFIED');
  return { upload: b.upload_id, attempt: a.attempt_id, key: a.storage_key };
}

// ------------------------------------------------------------------ catalogue
async function verifyCatalogue(report) {
  await report.section('C1a the six relations: owner postgres, no grant, the account cascades, the guards, the registry', async () => {
    await owner();
    for (const rel of RELATIONS) {
      const [{ owner: o }] = await rows('SELECT pg_get_userbyid(c.relowner) AS owner FROM pg_class c WHERE c.oid = $1::regclass', [rel]);
      assert.equal(o, 'postgres', `${rel} is postgres-owned`);
      const grants = await rows(`SELECT grantee FROM information_schema.role_table_grants WHERE table_schema = 'voice_private'
                                  AND table_name = $1`, [rel.split('.')[1]]);
      assert.deepEqual(grants.filter((g) => g.grantee !== 'postgres'), [], `${rel}: no role holds any privilege`);
      const cols = (await rows('SELECT a.attname FROM pg_attribute a WHERE a.attrelid = $1::regclass AND a.attnum > 0 AND NOT a.attisdropped',
        [rel])).map((x) => x.attname);
      assert.ok(!cols.some((c) => /url|path|file_name|recipient|target|component|package_name|app|content|transcript|text$/u.test(c)),
        `${rel}: no URL, path, file name, recipient, target app or content column (P-2)`);
    }
    const fks = await rows(`SELECT conrelid::regclass::text rel, confrelid::regclass::text ref, confdeltype del FROM pg_constraint
                             WHERE contype = 'f' AND conrelid = ANY($1::regclass[]) ORDER BY 1, 2`, [RELATIONS]);
    assert.deepEqual(fks.map((x) => [x.rel, x.ref, x.del]), [
      ['voice_private.distribution_delivery_evidence', 'users', 'c'],
      ['voice_private.export_audio_fingerprints', 'users', 'c'],
      ['voice_private.export_delivery_windows', 'users', 'c'],
      ['voice_private.public_media_objects', 'users', 'c'],
      ['voice_private.public_media_uploads', 'users', 'c']], 'the account cascades; no reference into I-06C, Public or transient relations (0196 V-16)');
    const into = await rows(`SELECT conrelid::regclass::text rel FROM pg_constraint WHERE contype = 'f' AND confrelid = ANY($1::regclass[])`, [RELATIONS]);
    assert.deepEqual(into, [], 'nothing references the new relations');
    for (const t of ['export_audio_fingerprints_guard', 'export_delivery_windows_guard', 'distribution_delivery_evidence_guard', 'public_media_objects_guard',
      'public_media_erasures_guard', 'public_media_objects_removed', 'public_media_uploads_removed', 'transient_media_artifacts_export_end']) {
      const [{ enabled }] = await rows('SELECT tgenabled enabled FROM pg_trigger WHERE tgname = $1', [t]);
      assert.equal(enabled, 'O', `${t} is enabled`);
    }
    const publicTriggers = await rows(`SELECT t.tgname FROM pg_trigger t JOIN pg_proc p ON p.oid = t.tgfoid
        JOIN pg_class c ON c.oid = t.tgrelid JOIN pg_namespace n ON n.oid = c.relnamespace
       WHERE NOT t.tgisinternal AND n.nspname = 'public' AND p.proname = ANY($1::name[])`,
    [voiceInternals0207().map((s) => s.split('.')[1].split('(')[0])]);
    assert.deepEqual(publicTriggers, [], 'no 0207 trigger on any public relation');
    const reg = await rows(`SELECT relation, coverage FROM account_erasure_private.coverage_registry WHERE relation = ANY($1::text[]) ORDER BY 1`, [RELATIONS]);
    assert.deepEqual(reg.map((x) => [x.relation, x.coverage]), RELATIONS.filter((x) => !x.endsWith('erasures')).sort().map((x) => [x, 'ACCOUNT_CASCADE']),
      'ACCT-03 progress: five relations go with the account row; the key ledger holds no user id');
  });

  await report.section('C1b ACL: every definer the Replay pool role\'s only and pinned; the internals nobody\'s; the reads name no key but the server\'s', async () => {
    await owner();
    for (const fn of [...Object.values(F), ...voiceInternals0207(), ...REPLACED]) {
      const [p] = await rows(`SELECT pg_get_userbyid(p.proowner) AS owner, p.prosecdef AS definer, p.proconfig
                                FROM pg_proc p WHERE p.oid = $1::regprocedure`, [fn]);
      assert.ok(p, `${fn} exists`);
      assert.equal(p.owner, 'postgres', `${fn} is postgres-owned`);
      assert.equal(p.definer, true, `${fn} is SECURITY DEFINER`);
      assert.ok((p.proconfig ?? []).some((c) => c === 'search_path=' || c === 'search_path=""'), `${fn} pins search_path`);
      const pool = fn.startsWith('public.server_');
      for (const role of ['public', 'anon', 'authenticated', 'service_role', POOL]) {
        assert.equal(await rt.canExecute(role, fn), role === POOL && pool, `${role} on ${fn}`);
      }
    }
    assert.equal(voiceInternals0207().length, 17, 'seventeen internals, named in the ACL block (D2 (a): the window guard and its read)');
    for (const fn of [F.DESTINATIONS, F.CHECK, F.BEGIN, F.STATUS]) {
      assert.deepEqual((await rt.resultColumns(fn)).filter((c) => NO_KEY.test(c)), [], `${fn} names no key, URL, path or content`);
    }
    assert.deepEqual(await rt.resultColumns(F.RESOLVE), ['storage_key', 'byte_size', 'sha256'], 'the public read names the key, server side only');
  });

  await report.section('G0 the creator path: four INVOKER wrappers and four definers, authenticated only; nothing frozen granted', async () => {
    await owner();
    for (const fn of Object.values(G)) {
      const p = await rt.functionPosture(fn);
      assert.equal(p.owner, 'postgres', `G0 ${fn} is postgres-owned`);
      assert.equal(p.secdef, false, `G0 ${fn} is SECURITY INVOKER`);
      assert.ok((p.config ?? []).some((c) => c === 'search_path=' || c === 'search_path=""'), `G0 ${fn} pins search_path`);
      assert.match(p.prosrc.trim(), /^SELECT [^;]+ FROM replay_private\.\w+\([^;]*\) [a-z]+;$/su, `G0 ${fn} is one call into its definer`);
      assert.deepEqual((await rt.inputParameters(fn)).filter((n) => /user|owner|actor|creator|author|approver|member|audience|manifest|digest|authority/u.test(n)), [],
        `G0 ${fn} takes no human identity, audience or authority`);
    }
    for (const fn of G_DEFINERS) {
      const p = await rt.functionPosture(fn);
      assert.equal(p.secdef, true, `G0 ${fn} is SECURITY DEFINER`);
      assert.ok((p.config ?? []).some((c) => c === 'search_path=' || c === 'search_path=""'), `G0 ${fn} pins search_path`);
      assert.match(p.prosrc, /auth\.uid\(\)/u, `G0 ${fn} derives the human from auth.uid()`);
      assert.doesNotMatch(p.prosrc.replace(/--[^\n]*/gu, ''), /\bEXECUTE\s/u, `G0 ${fn} runs no dynamic SQL`);
    }
    for (const fn of [...Object.values(G), ...G_DEFINERS]) {
      for (const role of ['public', 'anon', 'authenticated', 'service_role', POOL]) {
        assert.equal(await rt.canExecute(role, fn), role === 'authenticated', `G0 ${role} on ${fn}`);
      }
    }
    const frozen = await rows(`SELECT p.oid::regprocedure::text sig FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
                                WHERE n.nspname || '.' || p.proname = ANY($1::text[])`, [FROZEN_I06C]);
    assert.equal(frozen.length, 4, 'G0 the four I-06C acts exist');
    for (const f of frozen) {
      for (const role of ['public', 'anon', 'authenticated', 'service_role', POOL]) {
        assert.equal(await rt.canExecute(role, f.sig), false, `G0 nothing frozen was granted: ${role} on ${f.sig}`);
      }
    }
  });

  await report.section('C1c the descriptor pin: V1 unchanged, V2 exactly 0195\'s; both seams fail closed; 0196 rules; census 36; gates closed; order', async () => {
    await owner();
    const [{ def }] = await rows(`SELECT pg_get_constraintdef(oid) def FROM pg_constraint
                                   WHERE conname = 'replay_distribution_export_descriptors_policy_check'`);
    for (const v of ['ORIGINAL_TEXT_ONLY', 'EXACT_SOURCE_TEXT\'', 'PRESENTATION_PACING_DECLARED', 'ORIGINAL_MEDIA_PRESERVED',
      'EXACT_SOURCE_TEXT_AUDIO_TRANSCRIPT_DERIVED', 'ORIGINAL_SOURCE_CLOCK_WITH_DECLARED_TEXT_PACING', 'PRESERVE_ORIGINAL_MEDIUM_ONLY',
      'WHOLE_ITEM_ONLY_PROVEN_SAFE', 'PERCEPTIBLE_DISCONTINUITY_REQUIRED', 'BOUND_HISTORICAL_PROJECTION_DIGEST',
      'EMPHASIS_WITHOUT_MEANING_CREATION', 'EXPLANATORY_MOTION_ONLY', 'DERIVED_CAPTION_DISTINCT_FROM_SOURCE', 'EQUIVALENT_TRUTH_REQUIRED',
      'NO_EDITORIAL_ANNOTATION']) assert.ok(def.includes(v), `the pin holds ${v}`);
    const [{ sanitization }] = await rows(`SELECT pg_get_constraintdef(oid) sanitization FROM pg_constraint
                                            WHERE conname = 'replay_distribution_export_descriptors_sanitization_check'`);
    assert.match(sanitization, /QANDEEL_REPLAY_EXPORT_SANITIZATION_V1/u, 'the sanitization id is unchanged');
    const dist01 = await assertProductionSeams('C1c');
    await owner();
    const writers = (await rows(`SELECT p.proname FROM pg_proc p WHERE p.prosrc ~* 'INSERT\\s+INTO\\s+voice_private\\.transient_media_artifacts'`)).map((x) => x.proname);
    assert.deepEqual(writers, ['server_request_transient_media_v1'], 'one artifact writer');
    const src = (await rows(`SELECT string_agg(p.prosrc, E'\\n') s FROM pg_proc p
                              WHERE p.oid = ANY($1::regprocedure[])`, [[...Object.values(F), ...voiceInternals0207()]]))[0].s;
    assert.doesNotMatch(src, /pg_advisory|LOCK TABLE|\bEXECUTE\s|retention_expires_at\s*=|UPDATE voice_private\.recordings/u,
      'no lock, no dynamic SQL, no retention written');
    const named = await rows(`SELECT p.proname FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
                               WHERE n.nspname = 'public' AND p.oid = ANY($1::regprocedure[]) AND p.proname ~ 'replay'`, [Object.values(F)]);
    assert.deepEqual(named, [], '0169 A03: no new public function is named replay');
    const [{ n }] = await rows(`SELECT count(*)::int n FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
        WHERE c.relkind = 'r' AND ((n.nspname = 'public' AND c.relname ~ '^replay') OR n.nspname = 'replay_private')`);
    assert.equal(n, 36, '0169 A03: the Replay census is unchanged');
    const [{ open }] = await rows('SELECT voice_private.capability_enabled_v1($1) open', [GATE]);
    assert.equal(open, false, 'REPLAY_AUDIO_DISTRIBUTION is DISABLED');
    const [{ closed }] = await rows(`SELECT count(*)::int closed FROM voice_private.voice_launch_capability_states
                                      WHERE feature_flag_state = 'DISABLED' AND launch_requirements_state = 'UNSATISFIED'`);
    assert.equal(closed, 4, 'every voice scope closed');
    const files = readdirSync(new URL('./migrations/', import.meta.url)).filter((x) => /^\d{4}_.*\.sql$/u.test(x)).sort();
    if (dist01) {
      // RE-ANCHORED by REPLAY-RECOVERY-01 (2026-12-01, a declared re-anchor): exactly 0209, the source-first Replay, follows 0208.
      // RE-ANCHORED by INTEL-RECOVERY-01 (2026-12-02, a declared re-anchor): exactly 0210, the intelligence recovery, follows 0209.
      // RE-ANCHORED by MAP-RECOVERY-01 (2026-12-03, amendment R-5, FIX-2; a declared re-anchor): exactly 0211, the topic relations read, follows 0210.
      // RE-ANCHORED by SEMANTIC-ZOOM-RICHNESS-01 (2026-12-03; a declared re-anchor): exactly 0212 follows 0211. Previously: slice(-6), ending at 0211.
      // RE-ANCHORED by CROSS-TOPIC-KNOWLEDGE-LINKS-01 (2026-12-05; a declared re-anchor): exactly 0213 follows 0212 and 0214 follows 0213. Previously: slice(-7), ending at 0212.
      // RE-ANCHORED by CROSS-TOPIC-KNOWLEDGE-LINKS-01 (0222, Addendum D, QAN-BL-INTEL-13, 2026-12-05; a declared re-anchor): exactly 0215 .. 0222, the CROSS-TOPIC-KNOWLEDGE-LINKS-01 migrations, follow 0214 in filename order (this pin had not been carried past 0214). Previously: slice(-9), ending at 0214.
      // RE-ANCHORED by CROSS-TOPIC-KNOWLEDGE-LINKS-01 (0223, capture source order, QAN-BL-INTEL-13, 2026-12-05; a declared re-anchor found by the PR #427 bounded CI corrective action, record §18.15): 0223 follows 0222. Previously: ending at 0222.
      // RE-ANCHORED by the TASK 6 Final Product Outcome Correction (2026-12-06; a declared re-anchor): 0229, 0230, 0231 follow 0228.
      // RE-ANCHORED by RECOVERY-01 Task 8 (Dynamic Vocal Performance, 2026-12-07; a declared re-anchor): exactly 0232 follows 0231.
      // RE-ANCHORED by RECOVERY-01 Task 9 (Identity, Capability Awareness & Personal Adaptation, 2026-12-07; a declared re-anchor found by the PR #431 CI verify-api): exactly 0233 follows 0232.
      // RE-ANCHORED by RECOVERY-01 Task 11 (iOS Real Experience, permanent voice messages, 2026-12-12; a declared re-anchor): exactly 0234 follows 0233.
      // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 (cognitive consent foundation, 2026-12-14; a declared re-anchor): exactly 0235 follows 0234.
      // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 (immediate-exclusion fences, 2026-12-15; a declared re-anchor): exactly 0236 follows 0235.
      // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 (erasure, 2026-12-15; a declared re-anchor): exactly 0237 follows 0236.
      // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 (evidence & ownership, 2026-12-15; a declared re-anchor): exactly 0238 follows 0237.
      // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 (unit hearing confidence, 2026-12-15; a declared re-anchor): exactly 0239 follows 0238.
      // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 (episodes, 2026-12-15; a declared re-anchor): exactly 0240 follows 0239.
      // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 (activation hold, 2026-12-15; a declared re-anchor): exactly 0241 follows 0240.
      // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 (revision ledger, 2026-12-15; a declared re-anchor): exactly 0242 follows 0241.
      // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 (unified retrieval, 2026-12-15; a declared re-anchor): exactly 0243 follows 0242.
      // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 (person commands, 2026-12-15; a declared re-anchor): exactly 0244 follows 0243.
      // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 (episode silence 5 min, 2026-12-15; a declared re-anchor): exactly 0245 follows 0244.
      // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 (Replay and recording reach, 2026-12-15; a declared re-anchor): exactly 0246 follows 0245.
      // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 (person deletion routes, 2026-12-15; a declared re-anchor): exactly 0247 follows 0246.
      // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 (erasure re-arm after a call, 2026-12-15; a declared re-anchor): exactly 0248 follows 0247.
      // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 (FORGET atomicity, 2026-12-15; a declared re-anchor): exactly 0249 follows 0248.
      // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 (consent surface, 2026-12-15; a declared re-anchor): exactly 0250 follows 0249.
      // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 (unified retrieval consumer, 2026-12-15; a declared re-anchor): exactly 0251 follows 0250.
      // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 (HELD semantics, 2026-12-15; a declared re-anchor): exactly 0252 follows 0251.
      // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 (revision readers, 2026-12-15; a declared re-anchor): exactly 0253 follows 0252.
      // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 (public Replay erasure, 2026-12-15; a declared re-anchor): exactly 0254 follows 0253.
      // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 (sensitive inference, 2026-12-15; a declared re-anchor): exactly 0255 follows 0254.
      // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 (knowledge identity, 2026-12-15; a declared re-anchor): exactly 0256 follows 0255.
      // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 (provider binding, 2026-12-15; a declared re-anchor): exactly 0257 follows 0256.
      // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 (HELD complete, 2026-12-15; a declared re-anchor): exactly 0258 follows 0257.
      // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 (set-based bar, 2026-12-15; a declared re-anchor): exactly 0259 follows 0258.
      // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 (provider refusal, 2026-12-15; a declared re-anchor): exactly 0260 follows 0259.
      // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 (voice consent V5, 2026-12-15; a declared re-anchor): exactly 0261 follows 0260.
      // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 (derived bar and reviewed repair, 2026-12-15; a declared re-anchor): exactly 0262 follows 0261.
      // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 (topic derived bar, 2026-12-15; a declared re-anchor): exactly 0263 follows 0262.
      // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 (resume consent, 2026-12-15; a declared re-anchor): exactly 0264 follows 0263.
      // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 (provider disclosures, 2026-12-15; a declared re-anchor): exactly 0265 follows 0264.
      // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 (projection direct path, 2026-12-15; a declared re-anchor): exactly 0266 follows 0265.
      // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 (disclosure erasure coverage, 2026-12-15; a declared re-anchor): exactly 0267 follows 0266.
      // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 G2 device round (discard controlled outcome, 2026-12-17; a declared re-anchor): exactly 0268 follows 0267. RE-ANCHORED again by its Stage 1 closure (provider disclosure install, 2026-12-17; declared): exactly 0269 follows 0268. RE-ANCHORED again by its ARC 1 Stage 2 (interpretation writer, 2026-12-17; declared): exactly 0270 follows 0269. RE-ANCHORED again by its ARC 1 Stage 2 (consolidation and reconciliation, 2026-12-17; declared): exactly 0271 follows 0270. RE-ANCHORED again by its ARC 1 Stage 2 (corrective completion, 2026-12-18; declared): exactly 0272 follows 0271. RE-ANCHORED again by its ARC 1 Stage 2 (owner-table read bar, 2026-12-18; declared): exactly 0273 follows 0272.
      // RE-ANCHORED by ANDEEL FULL IDENTITY MIGRATION-01 (2026-12-19; declared): 0279 and 0280 follow 0278 (73 -> 75).
      // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 Stage 3 (2026-12-21; declared): 0281 .. 0287 follow 0280 (75 -> 82).
      // RE-ANCHORED by Stage 6A (2026-12-24; declared): 0303 and 0304 follow 0302 (97 -> 99).
      // RE-ANCHORED by Stage 6B (2026-12-25; declared): 0308, 0309 and 0310 follow 0307 (102 -> 105).
      // RE-ANCHORED by ISR-01 Stage 7 and QAN-BL-INTEL-52 (2026-12-26; declared): 0311 and 0312 follow 0310 (105 -> 107).
      // RE-ANCHORED by QAN-BL-INTEL-47 (2026-12-26; declared): 0313 follows 0312 (107 -> 108).
      // RE-ANCHORED by ISR-01 Stage 7, the refinement (2026-12-26; declared): 0314 follows 0313 (108 -> 109).
      // RE-ANCHORED by ISR-01, the final focused package (2026-12-27; declared): 0315 follows 0314 (109 -> 110).
      // RE-ANCHORED by R3 WP4-A (the Product Owner's authorization of 2026-12-31; declared): 0326 follows 0325 (120 -> 121).
      // RE-ANCHORED by R3 WP3 (declared): 0327 follows 0326 (121 -> 122).
      // RE-ANCHORED by R3 WP2 (declared): 0328 follows 0327 (122 -> 123).
      // RE-ANCHORED by R3 WP5 (the Product Owner's authorization of 2027-01-01; declared): with R3 WP4-B: 0329 to 0332, 0340 and 0341 follow 0328 (123 -> 129).
      assert.deepEqual(files.slice(-130), [M0206, M0207, '0208_s8b_07_replay_dist_01_v1.sql', '0209_replay_recovery_01_source_first_v1.sql', '0210_intel_recovery_01_v1.sql',
        '0211_map_recovery_01_v1.sql', '0212_semantic_zoom_richness_01_v1.sql', '0213_cross_topic_knowledge_links_01_v1.sql', '0214_cross_topic_knowledge_links_01_semantic_retrieval_v1.sql',
        // RE-ANCHORED by CROSS-TOPIC-KNOWLEDGE-LINKS-01 (Task 6 final consolidated completion, 2026-12-06; a declared re-anchor): exactly 0224 (fenced bounded effect recovery), 0225 (unpaid PARKED backoff), 0226 (analysis claim fence, heartbeat, head of order), 0227 (adaptive meaning supply) and 0228 (memory compound coverage and corrected label; CANDIDATE) follow 0223.
        '0215_cross_topic_knowledge_links_01_adaptive_knowledge_context_v1.sql', '0216_cross_topic_knowledge_links_01_pgvector_v1.sql', '0217_cross_topic_knowledge_links_01_provider_call_termination_v1.sql', '0218_cross_topic_knowledge_links_01_rank_only_meaning_v1.sql', '0219_cross_topic_knowledge_links_01_thread_knowledge_keyset_v1.sql', '0220_cross_topic_knowledge_links_01_analysis_execution_v1.sql', '0221_cross_topic_knowledge_links_01_durable_semantic_recovery_v1.sql', '0222_cross_topic_knowledge_links_01_exact_input_revalidation_v1.sql', '0223_cross_topic_knowledge_links_01_capture_source_order_v1.sql', '0224_cross_topic_knowledge_links_01_fenced_effect_recovery_v1.sql', '0225_cross_topic_knowledge_links_01_parked_unpaid_backoff_v1.sql', '0226_cross_topic_knowledge_links_01_analysis_claim_fence_v1.sql', '0227_cross_topic_knowledge_links_01_adaptive_meaning_supply_v1.sql', '0228_cross_topic_knowledge_links_01_memory_compound_and_correction_label_v1.sql', '0229_cross_topic_knowledge_links_01_memory_integrity_residuals_v1.sql', '0230_cross_topic_knowledge_links_01_automatic_recovery_redrive_v1.sql', '0231_cross_topic_knowledge_links_01_unpaid_probe_attempt_refund_v1.sql', '0232_voice_recovery_01_task_08_dynamic_vocal_performance_v1.sql', '0233_recovery_01_task_09_identity_capabilities_adaptation_v1.sql', '0234_recovery_01_task_11_permanent_voice_messages_v1.sql', '0235_intel_semantic_review_01_cognitive_consent_foundation_v1.sql', '0236_intel_semantic_review_01_immediate_exclusion_fences_v1.sql', '0237_intel_semantic_review_01_erasure_v1.sql', '0238_intel_semantic_review_01_evidence_ownership_v1.sql', '0239_intel_semantic_review_01_unit_hearing_confidence_v1.sql', '0240_intel_semantic_review_01_episodes_v1.sql', '0241_intel_semantic_review_01_activation_hold_v1.sql', '0242_intel_semantic_review_01_revision_ledger_v1.sql', '0243_intel_semantic_review_01_unified_retrieval_v1.sql', '0244_intel_semantic_review_01_person_commands_v1.sql', '0245_intel_semantic_review_01_episode_silence_5min_v1.sql', '0246_intel_semantic_review_01_replay_recording_erasure_v1.sql', '0247_intel_semantic_review_01_person_deletion_routes_v1.sql', '0248_intel_semantic_review_01_erasure_rearm_after_call_v1.sql', '0249_intel_semantic_review_01_forget_atomicity_v1.sql', '0250_intel_semantic_review_01_consent_surface_v1.sql', '0251_intel_semantic_review_01_retrieval_consumer_v1.sql', '0252_intel_semantic_review_01_held_semantics_v1.sql', '0253_intel_semantic_review_01_revision_readers_v1.sql', '0254_intel_semantic_review_01_replay_public_erasure_v1.sql', '0255_intel_semantic_review_01_sensitive_inference_v1.sql', '0256_intel_semantic_review_01_knowledge_identity_v1.sql', '0257_intel_semantic_review_01_provider_binding_v1.sql', '0258_intel_semantic_review_01_held_semantics_complete_v1.sql', '0259_intel_semantic_review_01_set_based_bar_v1.sql', '0260_intel_semantic_review_01_provider_refusal_classification_v1.sql', '0261_intel_semantic_review_01_voice_consent_v5_v1.sql', '0262_intel_semantic_review_01_derived_bar_held_repair_v1.sql', '0263_intel_semantic_review_01_topic_derived_bar_v1.sql', '0264_intel_semantic_review_01_resume_consent_v1.sql', '0265_intel_semantic_review_01_provider_disclosures_v1.sql', '0266_intel_semantic_review_01_projection_direct_path_v1.sql', '0267_intel_semantic_review_01_disclosure_erasure_coverage_v1.sql', '0268_intel_semantic_review_01_discard_controlled_outcome_v1.sql', '0269_intel_semantic_review_01_provider_disclosure_install_v1.sql', '0270_intel_semantic_review_01_interpretation_writer_v1.sql', '0271_intel_semantic_review_01_consolidation_reconciliation_v1.sql', '0272_intel_semantic_review_01_stage2_corrective_v1.sql', '0273_intel_semantic_review_01_owner_table_bar_v1.sql',
      // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 Stage 2 targeted semantic correction (2026-12-18; declared): exactly 0274, 0275 and 0276 follow 0273.
      '0274_intel_semantic_review_01_stage2_discovery_correction_v1.sql', '0275_intel_semantic_review_01_reconciliation_reconsideration_v1.sql', '0276_intel_semantic_review_01_conversation_deletion_measurement_erasure_v1.sql',
      // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 Stage 2 semantic completion (2026-12-18; declared): exactly 0277 (one read function) follows 0276.
      '0277_intel_semantic_review_01_stage2_semantic_completion_v1.sql',
      // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 Stage 2 focused completion (2026-12-18; declared): exactly 0278 follows 0277.
      '0278_intel_semantic_review_01_stage2_focused_completion_v1.sql',
      // RE-ANCHORED by ANDEEL FULL IDENTITY MIGRATION-01 (2026-12-19; declared): exactly 0279 follows 0278, and 0280 follows 0279.
      '0279_andeel_identity_db_rename_v1.sql', '0280_andeel_identity_brand_consent_versions_v1.sql',
      // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 Stage 3 (2026-12-21; declared, PO "Stage 3 — Final CI Disposition" §1): exactly 0281 .. 0287, the
      // seven approved Stage 3 migrations, follow 0280 in filename order. No other assertion of this verifier changes.
      '0281_intel_semantic_review_01_stewardship_acts_v1.sql',
      '0282_intel_semantic_review_01_person_corrections_v1.sql',
      '0283_intel_semantic_review_01_stewardship_consent_lineage_v1.sql',
      '0284_intel_semantic_review_01_topic_vectors_v1.sql',
      '0285_intel_semantic_review_01_stewardship_world_bar_v1.sql',
      '0286_intel_semantic_review_01_stewardship_considerations_v1.sql',
      '0287_intel_semantic_review_01_reconciliation_label_only_v1.sql',
      // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 2 Stage 4 (2026-12-22; declared): exactly 0288 (knowledge formation)
      // follows 0287 and exactly 0289 (knowledge organization) follows 0288.
      '0288_intel_semantic_review_01_knowledge_formation_v1.sql',
      '0289_intel_semantic_review_01_knowledge_organization_v1.sql',
      // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 2 Stage 4, Knowledge Integrity (2026-12-22; declared): exactly 0290
      // (knowledge provenance) follows 0289.
      '0290_intel_semantic_review_01_knowledge_provenance_v1.sql',
      // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 2 Stage 5 (2026-12-23; declared): exactly 0291 (knowledge formation without
      // the removed limits), 0292 (the Personal reply's knowledge read) and 0293 (the reply's continuity) follow 0290.
      '0291_intel_semantic_review_01_stage5_knowledge_formation_v1.sql',
      '0292_intel_semantic_review_01_personal_reply_knowledge_v1.sql',
      '0293_intel_semantic_review_01_reply_continuity_v1.sql',
      // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 2 Stage 5 (QAN-BL-INTEL-43, 2026-12-23; declared): exactly 0294 follows 0293.
      '0294_intel_semantic_review_01_write_fence_cost_v1.sql',
      // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 2 Stage 5 (Checkpoint A correction, 2026-12-23; declared): exactly 0295 follows 0294.
      '0295_intel_semantic_review_01_correction_not_lost_v1.sql',
      // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 2 Stage 5 (integration preparation, 2026-12-24; declared): exactly 0296 .. 0302 follow 0295.
      '0296_intel_semantic_review_01_lean_reply_knowledge_v1.sql',
      '0297_intel_semantic_review_01_withheld_words_v1.sql',
      '0298_intel_semantic_review_01_reading_updates_v1.sql',
      '0299_intel_semantic_review_01_reflection_v1.sql',
      '0300_intel_semantic_review_01_living_supply_v1.sql',
      '0301_intel_semantic_review_01_forgotten_evidence_v1.sql',
      '0302_intel_semantic_review_01_heard_words_v1.sql',
      // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 2 Stage 6A (2026-12-24; declared): exactly 0303 and 0304 follow 0302.
      '0303_intel_semantic_review_01_changes_integrity_v1.sql',
      '0304_intel_semantic_review_01_one_path_v1.sql',
      '0305_intel_semantic_review_01_lasting_knowledge_v1.sql',
      '0306_intel_semantic_review_01_matter_of_its_own_v1.sql',
      '0307_intel_semantic_review_01_forgotten_support_v1.sql',
      '0308_intel_semantic_review_01_initiatives_v1.sql', '0309_intel_semantic_review_01_opening_message_v1.sql',
      '0310_intel_semantic_review_01_forgotten_knowledge_v1.sql',
      // RE-ANCHORED by ISR-01 Stage 7 and QAN-BL-INTEL-52 (2026-12-26; declared): 0311, then 0312 follow 0310.
      '0311_intel_semantic_review_01_growth_v1.sql', '0312_intel_semantic_review_01_ordinary_speech_v1.sql',
      // RE-ANCHORED by QAN-BL-INTEL-47 (2026-12-26; declared): 0313 follows 0312.
      '0313_intel_semantic_review_01_names_forgotten_v1.sql',
      // RE-ANCHORED by ISR-01 Stage 7, the refinement (2026-12-26; declared): 0314 follows 0313.
      '0314_intel_semantic_review_01_understanding_grows_v1.sql',
      // RE-ANCHORED by ISR-01, the final focused package (2026-12-27; declared): 0315 follows 0314.
      '0315_intel_semantic_review_01_shared_corrections_v1.sql',
      // RE-ANCHORED by Protection & Memory Control (2026-12-28; declared): 0316 .. 0324 follow 0315.
      '0316_protection_memory_control_erasure_fair_share_v1.sql',
      '0317_protection_memory_control_supply_and_sending_v1.sql',
      '0318_protection_memory_control_own_view_v1.sql',
      '0319_protection_memory_control_held_knowledge_v1.sql',
      '0320_protection_memory_control_natural_answers_v1.sql',
      '0321_protection_memory_control_direct_correction_v1.sql',
      '0322_protection_memory_control_older_knowledge_review_v1.sql',
      '0323_protection_memory_control_leaving_boundary_v1.sql',
      '0324_protection_memory_control_unread_messages_v1.sql', '0325_r3_late_correction_during_the_call_v1.sql', '0326_r3_wp4a_unified_foundation_v1.sql', '0327_r3_wp3_conversation_continuity_v1.sql', '0328_r3_wp2_cosmos_scalability_v1.sql', '0329_r3_wp4b_long_conversation_v1.sql', '0330_r3_wp4b_fuller_understanding_v1.sql', '0331_r3_wp4b_whole_memory_list_v1.sql', '0332_r3_wp4b_refusal_and_new_request_v1.sql', '0340_r3_wp5_reminders_v1.sql', '0341_r3_wp5_reminders_and_forgetting_v1.sql', '0342_r3_wp6_replay_parts_v1.sql'],
        '0207 follows 0206; exactly 0208 follows 0207, 0209 follows 0208, 0210 follows 0209, 0211 follows 0210, 0212 follows 0211, 0213 follows 0212, 0214 follows 0213, and 0215 .. 0223 follow 0214, and 0224 .. 0267 follow 0223');
    } else {
      assert.equal(files.at(-1), M0207, '0207 is the last migration');
      assert.equal(files.at(-2), M0206, '0207 follows 0206');
    }
    const text = readFileSync(new URL(`./migrations/${M0207}`, import.meta.url), 'utf8').replace(/^\s*--.*$/gmu, '');
    assert.doesNotMatch(text, /set_voice_launch_capability|ENABLED'\s*,\s*'SATISFIED/u, '0207 opens no gate');
    assert.doesNotMatch(text, /CREATE (OR REPLACE )?FUNCTION public\.(resolve_replay|authorize_replay|prepare_replay|approve_replay|withdraw_replay|publish_public|resolve_public)/u,
      '0207 changes no I-06C or Public function');
  });
}

// ------------------------------------------------------------------ behaviour
const LEFT = `SELECT (SELECT count(*) FROM voice_private.export_audio_fingerprints) + (SELECT count(*) FROM voice_private.public_media_uploads)
    + (SELECT count(*) FROM voice_private.public_media_objects) + (SELECT count(*) FROM voice_private.public_media_erasures)
    + (SELECT count(*) FROM voice_private.distribution_delivery_evidence) AS n`;
async function verifyBehaviour(report) {
  await owner();
  const [{ n: before }] = await rows(LEFT);
  const scenario = async (name, body) => {
    progress.scenario = name;
    progress.step = '';
    progress.errors = [];
    await owner();
    await q('BEGIN');
    try {
      if (!(await report.isolated(name, body))) for (const e of progress.errors) console.log(`0207 DIAG ${name.slice(0, 2)}: ${e}`);
    } finally {
      await q('ROLLBACK').catch(() => undefined);
    }
  };
  {
    await scenario('F1 the fingerprint: the layout\'s parts, the coverage rule, part 1\'s priming, the lease; none → never READY', async () => {
      const r = await longReplay();
      await gate(true);
      const pkg = await packageOf(r);
      const set = await exportAudio(r.user, pkg);
      assert.deepEqual(set.map((x) => num(x.expected_duration_ms)), [1_200_000, 300_000]);
      const [j1, j2] = await claimSet(set[0].set_id);
      // Part 1 of 2 ends on the grid: exactly 1 200 000 × 48 / 1024 = 56 250 units.
      await rejected(() => record(j1, 56_249), ['P0001'], /EXPORT_FINGERPRINT_MISMATCH/u);
      await rejected(() => record(j1, 56_251), ['P0001'], /EXPORT_FINGERPRINT_MISMATCH/u);
      await rejected(() => record(j1, 56_250, { preroll: null, units: 0 }), ['P0001'], /EXPORT_FINGERPRINT_MISMATCH/u);
      assert.equal(await record({ ...j1, lease_id: randomUUID() }, 56_250), false, 'another lease writes nothing');
      assert.equal(await record(j1, 56_250), true);
      assert.equal(await record(j1, 56_250), true, 'a retried attempt writes it again before READY');
      // The last part (300 000 ms = 14 400 000 samples) is covered by its final unit: 14 063 (14 062.5 rounded up).
      await rejected(() => record(j2, 14_062), ['P0001'], /EXPORT_FINGERPRINT_MISMATCH/u);
      await rejected(() => record(j2, 14_064), ['P0001'], /EXPORT_FINGERPRINT_MISMATCH/u);
      await rejected(() => record(j2, 14_063, { preroll: DIGEST('d'), units: 1 }), ['P0001'], /EXPORT_FINGERPRINT_MISMATCH/u);
      assert.equal(await record(j2, 14_063), true);
      const fp = await fingerprintsOf(set[0].set_id);
      assert.deepEqual(fp.map((x) => [x.part_ordinal, x.part_count, num(x.part_start_ms), num(x.part_length_ms), num(x.presentation_ms), x.kept_units, x.preroll_units]),
        [[1, 2, 0, 1_200_000, 1_500_000, 56_250, 1], [2, 2, 1_200_000, 300_000, 1_500_000, 14_063, 0]]);
      assert.ok(fp.every((x) => x.package_id === pkg && x.replay_version_id === r.version && x.user_id === r.user), 'bound to the export package, the version, the owner');
      const [{ digest }] = await rows('SELECT layout_digest digest FROM voice_private.export_audio_layouts WHERE package_id = $1', [pkg]);
      assert.ok(fp.every((x) => x.layout_digest === digest), 'bound to the layout');
      assert.ok(fp.every((x) => !('deliver_until' in x)), 'D2 (a): the fingerprint carries no working-copy deadline');
      const w = await windowOf(set[0].set_id);
      assert.deepEqual([w.user_id, w.package_id, w.replay_version_id, w.layout_digest, w.deliver_until], [r.user, pkg, r.version, digest, null],
        'D2 (a): one window per set, bound to the owner, the export package, the version and the layout; no deliverable copy before the release');
      assert.ok(fp.every((x) => new Date(x.valid_until) - new Date(x.created_at) === 6 * HOUR), 'valid_until = created + 6 h (EXPORT_FINGERPRINT_MAX_AGE)');
      // A part with no fingerprint never becomes READY.
      const s = await noteReplay();
      const spkg = await packageOf(s);
      const [sp] = await exportAudio(s.user, spkg);
      const [sj] = await claimSet(sp.set_id);
      assert.equal(await complete(sj, 3000), 'FAILED');
      await owner();
      const [a] = await rows('SELECT job_state, failure_class FROM voice_private.transient_media_artifacts WHERE id = $1', [sj.id]);
      assert.deepEqual([a.job_state, a.failure_class], ['FAILED', 'DECODE_FAILED'], 'AC-12: no fingerprint, no READY');
      // A fingerprinted part completes as 0196 always did.
      assert.equal(await complete(j1, 1_200_000), 'READY');
    });

    await scenario('F2 the deadlines: the release stamps both (1 h), only ever earlier; a failed set ends them now; a lost source in the sweep', async () => {
      const r = await noteReplay();
      await gate(true);
      const pkg = await packageOf(r);
      const [part] = await exportAudio(r.user, pkg);
      const [job] = await claimSet(part.set_id);
      assert.equal(await record(job, 141), true);
      assert.equal(await complete(job, 3000), 'READY');
      await release(r.user, part.artifact_id);
      const [fp] = await fingerprintsOf(part.set_id);
      let w = await windowOf(part.set_id);
      const [{ now }] = await rows('SELECT clock_timestamp() now');
      assert.ok(Math.abs(new Date(w.deliver_until) - (new Date(now).getTime() + HOUR)) < 5_000, 'deliver_until = release + 1 h (the window)');
      assert.ok(new Date(fp.valid_until) <= new Date(w.deliver_until), 'valid_until ≤ release + 1 h');
      const first = w.deliver_until;
      await release(r.user, part.artifact_id);
      w = await windowOf(part.set_id);
      assert.equal(new Date(w.deliver_until).getTime(), new Date(first).getTime(), 'a second release keeps the first deadline');
      await rejected(() => q(`UPDATE voice_private.export_audio_fingerprints SET valid_until = valid_until + interval '1 second' WHERE set_id = $1`,
        [part.set_id]), ['42501'], /EXPORT_FINGERPRINT_IMMUTABLE/u);
      await rejected(() => q(`UPDATE voice_private.export_delivery_windows SET deliver_until = NULL WHERE set_id = $1`,
        [part.set_id]), ['42501'], /EXPORT_DELIVERY_WINDOW_IMMUTABLE/u);
      await rejected(() => q(`UPDATE voice_private.export_delivery_windows SET deliver_until = deliver_until + interval '1 second' WHERE set_id = $1`,
        [part.set_id]), ['42501'], /EXPORT_DELIVERY_WINDOW_IMMUTABLE/u);
      for (const [col, v] of [['package_id', randomUUID()], ['replay_version_id', randomUUID()], ['user_id', r.user], ['layout_digest', DIGEST('9')]]) {
        if (col === 'user_id') continue;
        await rejected(() => q(`UPDATE voice_private.export_delivery_windows SET ${col} = $2 WHERE set_id = $1`, [part.set_id, v]),
          ['42501'], /EXPORT_DELIVERY_WINDOW_IMMUTABLE/u);
      }
      await rejected(() => q(`UPDATE voice_private.export_audio_fingerprints SET kept_digest = $2 WHERE set_id = $1`,
        [part.set_id, DIGEST('9')]), ['42501'], /EXPORT_FINGERPRINT_IMMUTABLE/u);
      // A failed set: now.
      const s = await noteReplay();
      const spkg = await packageOf(s);
      const [sp] = await exportAudio(s.user, spkg);
      const [sj] = await claimSet(sp.set_id);
      assert.equal(await record(sj, 141), true);
      await tm(`SELECT public.server_fail_transient_media_job_v1($1, $2, 'DECODE_FAILED', 1, 1, 1, 1)`, [sj.id, sj.lease_id]);
      const [failed] = await fingerprintsOf(sp.set_id);
      const failedWindow = await windowOf(sp.set_id);
      const [{ now2 }] = await rows('SELECT clock_timestamp() now2');
      assert.ok(new Date(failed.valid_until) <= new Date(now2) && new Date(failedWindow.deliver_until) <= new Date(now2), 'a failed set: both now');
      // A lost source (the note deleted by its owner): the sweep ends both.
      await owner();
      await q("UPDATE voice_private.recordings SET recording_state = 'DELETED', deleted_reason = 'OWNER', terminal_at = clock_timestamp() WHERE id = $1", [r.note]);
      assert.ok((await sweep()).fingerprints >= 1, 'a lost source: both deadlines end now, and the row past both goes');
      assert.deepEqual(await fingerprintsOf(part.set_id), []);
      assert.equal(await windowOf(part.set_id), null, 'and its window: a lost source ends the copy now, and the row past it goes');
      assert.deepEqual(await destinations(r.user, part.set_id), [], 'and no destination is offered');
    });

    await scenario('E1 the check before a delivery and the evidence after it: every refusal, the four words, idempotent', async () => {
      const f = await publishable();
      const share = await packageOf(f, { destination: 'SHARE_EXTERNALLY' });
      const B = await human();
      assert.deepEqual((await destinations(f.user, f.set)).map((x) => [x.destination_action, x.destination_state]).sort(),
        [['DOWNLOAD', 'AUTHORIZED'], ['PUBLISH_TO_PUBLIC_WORLD', 'PUBLISHABLE'], ['SHARE_EXTERNALLY', 'AUTHORIZED']]);
      assert.ok((await destinations(f.user, f.set)).every((x) => num(x.deliverable_for_ms) > HOUR - 60_000 && num(x.deliverable_for_ms) <= HOUR),
        'the server-known deadline (P-1, control C)');
      assert.deepEqual(await destinations(B, f.set), [], 'another person: nothing');
      for (const pkg of [f.download, share, f.publish]) assert.equal((await check(f.user, f.set, pkg)).allowed, true);
      assert.deepEqual(Object.values(await check(B, f.set, f.download)).slice(0, 2), [false, 'NOT_AUTHORIZED'], 'not the owner');
      // A package of another version, an unauthorized one, a stranger's.
      const other = await noteReplay(f.user);
      const otherPkg = await packageOf(other);
      assert.equal((await check(f.user, f.set, otherPkg)).allowed, false, 'another version\'s package');
      const unauthorized = await packageOf(f, { authorized: false });
      assert.equal((await check(f.user, f.set, unauthorized)).allowed, false, 'not AUTHORIZED_FOR_DELIVERY');
      // An unfinished export (not released): no deliverable copy.
      const [part] = await exportAudio(other.user, otherPkg);
      const [job] = await claimSet(part.set_id);
      await record(job, 141);
      await complete(job, 3000);
      assert.deepEqual(Object.values(await check(f.user, part.set_id, otherPkg)).slice(0, 2), [false, 'NOT_AUTHORIZED'], 'not yet DONE');
      // The gate closed.
      await gate(false);
      assert.equal((await check(f.user, f.set, f.download)).allowed, false, 'a closed gate');
      assert.deepEqual(await destinations(f.user, f.set), [], 'a closed gate offers nothing (production)');
      await gate(true);
      // The source gone: SOURCE_UNAVAILABLE, so the phone deletes its working copy.
      await owner();
      await q("UPDATE voice_private.recordings SET recording_state = 'DELETED', deleted_reason = 'OWNER', terminal_at = clock_timestamp() WHERE id = $1", [f.note]);
      assert.deepEqual(Object.values(await check(f.user, f.set, f.download)).slice(0, 2), [false, 'SOURCE_UNAVAILABLE']);
      // The evidence records what happened, after the check; the source's end does not unmake it.
      const c1 = randomUUID();
      assert.equal(await evidence(f.user, c1, f.download, 'SAVED_TO_DEVICE'), 'RECORDED');
      assert.equal(await evidence(f.user, c1, f.download, 'SAVED_TO_DEVICE'), 'ALREADY_RECORDED');
      await rejected(() => evidence(f.user, c1, f.download, 'HANDED_TO_SHARE_SHEET'), ['23505'], /COMMAND_REUSED/u);
      assert.equal(await evidence(f.user, randomUUID(), share, 'HANDED_TO_SHARE_SHEET'), 'RECORDED');
      assert.equal(await evidence(f.user, randomUUID(), share, 'SHARE_COMPLETED'), 'RECORDED');
      await rejected(() => evidence(f.user, randomUUID(), f.download, 'SHARE_COMPLETED'), ['22023'], /DELIVERY_OUTCOME_MISMATCH/u);
      await rejected(() => evidence(f.user, randomUUID(), f.publish, 'PUBLISHED'), ['22023'], /PUBLIC_MEDIA_REQUEST_INVALID/u);
      await rejected(() => evidence(B, randomUUID(), f.download, 'SAVED_TO_DEVICE'), ['P0002'], /PUBLIC_MEDIA_NOT_AVAILABLE/u);
      await owner();
      const rowsOf = await rows('SELECT * FROM voice_private.distribution_delivery_evidence WHERE user_id = $1 ORDER BY recorded_at', [f.user]);
      assert.deepEqual(rowsOf.map((x) => [x.destination_action, x.outcome]),
        [['DOWNLOAD', 'SAVED_TO_DEVICE'], ['SHARE_EXTERNALLY', 'HANDED_TO_SHARE_SHEET'], ['SHARE_EXTERNALLY', 'SHARE_COMPLETED']]);
      await rejected(() => q('UPDATE voice_private.distribution_delivery_evidence SET outcome = outcome WHERE user_id = $1', [f.user]),
        ['42501'], /DELIVERY_EVIDENCE_IMMUTABLE/u);
    });

    await scenario('U1 reserve and attempt: idempotent, refusals, the key ledgered before its first byte, one attempt, never after VERIFIED', async () => {
      const f = await publishable();
      const command = randomUUID();
      const b = await begin(f.user, command, f.publish, f.set);
      assert.equal(b.upload_state, 'RESERVED');
      assert.ok(num(b.expires_in_ms) <= 30 * 60_000 && num(b.expires_in_ms) > 29 * 60_000, 'least(now + 30 min, valid_until)');
      assert.equal((await begin(f.user, command, f.publish, f.set)).upload_id, b.upload_id, 'the same command, the same reservation');
      await rejected(() => begin(f.user, command, f.publish, f.set, 1001), ['23505'], /COMMAND_REUSED/u);
      await rejected(() => begin(f.user, randomUUID(), f.publish, f.set, 4_294_967_297), ['54000'], /FILE_TOO_LARGE/u);
      await rejected(() => begin(f.user, randomUUID(), f.download, f.set), ['P0002'], /PUBLIC_MEDIA_NOT_AVAILABLE/u);
      const B = await human();
      await rejected(() => begin(B, randomUUID(), f.publish, f.set), ['P0002'], /PUBLIC_MEDIA_NOT_AVAILABLE/u);
      await gate(false);
      await rejected(() => begin(f.user, randomUUID(), f.publish, f.set), ['P0002'], /PUBLIC_MEDIA_NOT_AVAILABLE/u);
      await gate(true);
      // The attempt: its key is in the ledger, held, before the first byte; the rows name the export's parts.
      const [a, ...more] = await start(f.user, b.upload_id);
      assert.equal(more.length, 0, 'one part');
      assert.match(a.storage_key, /^replay-public\/[0-9a-f-]{36}$/u);
      assert.deepEqual([num(a.presentation_ms), a.part_ordinal, num(a.part_length_ms), a.kept_units, a.preroll_units], [3000, 1, 3000, 141, 1]);
      const held = await ledger(a.storage_key);
      assert.ok(held && held.erased_at === null && held.held_until !== null, 'ledgered and held before any byte');
      assert.deepEqual(await claim(), [], 'a held key is never claimed');
      await rejected(() => start(f.user, b.upload_id), ['55000'], /PUBLIC_MEDIA_STATE/u);
      assert.equal(await heartbeat(a.attempt_id), true);
      // A live call stops the stream; no new attempt or reservation starts during one.
      const call = await liveCall(f.user);
      assert.equal(await heartbeat(a.attempt_id), false, 'control D: the heartbeat refuses during a live call');
      await rejected(() => begin(f.user, randomUUID(), f.publish, f.set), ['P0001'], /LIVE_CALL_ACTIVE/u);
      await owner();
      await endFixtureCall(q, rows, call);
      // INTERRUPTED: the reservation stands, the key is due; a new attempt has a new key.
      assert.equal(await finish(a.attempt_id, 'INTERRUPTED'), 'RESERVED');
      assert.ok(await dueNow(a.storage_key), 'the interrupted key is due');
      const [a2] = await start(f.user, b.upload_id);
      assert.notEqual(a2.storage_key, a.storage_key, 'no key is ever written by two attempts');
      assert.equal(await finish(a.attempt_id, 'VERIFIED'), 'LEASE_LOST', 'a stale attempt cannot verify');
      assert.equal(await finish(a2.attempt_id, 'VERIFIED'), 'VERIFIED');
      assert.equal((await uploadRow(b.upload_id)).storage_key, a2.storage_key);
      // Never after VERIFIED: no attempt, so no byte can replace the verified object.
      await rejected(() => start(f.user, b.upload_id), ['55000'], /PUBLIC_MEDIA_STATE/u);
      assert.equal(await finish(a2.attempt_id, 'VERIFIED'), 'LEASE_LOST', 'a verified attempt is over');
      // A refusal: REFUSED, its key due; the attempt cap.
      const c = await begin(f.user, randomUUID(), f.publish, f.set);
      const [ca] = await start(f.user, c.upload_id);
      assert.equal(await finish(ca.attempt_id, 'AUDIO_MISMATCH'), 'REFUSED');
      assert.deepEqual([(await status(f.user, c.upload_id)).upload_state, (await status(f.user, c.upload_id)).refusal], ['REFUSED', 'AUDIO_MISMATCH']);
      assert.ok(await dueNow(ca.storage_key), 'a refused key is due now');
      const d = await begin(f.user, randomUUID(), f.publish, f.set);
      for (let i = 0; i < 5; i += 1) {
        const [x] = await start(f.user, d.upload_id);
        assert.equal(await finish(x.attempt_id, 'INTERRUPTED'), 'RESERVED');
      }
      assert.deepEqual(await start(f.user, d.upload_id), [], 'a sixth attempt: no key, no row');
      assert.deepEqual([(await status(f.user, d.upload_id)).upload_state, (await status(f.user, d.upload_id)).refusal], ['REFUSED', 'ATTEMPTS'],
        'and the end stands');
    });

    await scenario('U2 commit: everything asked again; a retry after success answers the same object without fingerprints; cancel, expiry, withdrawal', async () => {
      const f = await publishable();
      const v = await verifiedUpload(f);
      // A live call refuses the commit.
      const call = await liveCall(f.user);
      await rejected(() => commit(f.user, v.upload), ['P0001'], /LIVE_CALL_ACTIVE/u);
      await owner();
      await endFixtureCall(q, rows, call);
      const B = await human();
      await rejected(() => commit(B, v.upload), ['P0002'], /PUBLIC_MEDIA_NOT_AVAILABLE/u);
      const done = await commit(f.user, v.upload);
      assert.equal(done.outcome, 'COMMITTED');
      assert.equal(await ledger(v.key), null, 'the object row holds the key; it left the ledger');
      assert.deepEqual(await fingerprintsOf(f.set), [], 'D2 (a): the commit deleted the set’s fingerprints in its own transaction (contract §6)');
      assert.ok((await windowOf(f.set))?.deliver_until, 'D2 (a): the working copy keeps its own window');
      assert.deepEqual((await destinations(f.user, f.set)).map((x) => [x.destination_action, x.destination_state]).sort(),
        [['DOWNLOAD', 'AUTHORIZED'], ['PUBLISH_TO_PUBLIC_WORLD', 'ATTACHED']], 'saving still offered after the publish; the video attached');
      const kept = await check(f.user, f.set, f.download);
      assert.equal(kept.allowed, true, 'D2 (a): saving and sharing continue after the publish, within the copy’s deadline');
      // The set cannot publish again: a second PUBLISH package of the same version is neither offered nor reservable.
      const second = await packageOf(f, { destination: 'PUBLISH_TO_PUBLIC_WORLD' });
      assert.ok(!(await destinations(f.user, f.set)).some((x) => x.package_id === second), 'D2 (a): no fingerprint, no second PUBLISH offered');
      assert.equal((await check(f.user, f.set, second)).allowed, false, 'and its check refuses');
      await rejected(() => begin(f.user, randomUUID(), second, f.set), ['P0001', '55000', 'P0002', '42501'], null);
      const again = await commit(f.user, v.upload);
      assert.deepEqual([again.outcome, again.media_id], ['ALREADY_COMMITTED', done.media_id], 'a retried commit: the same object');
      await owner();
      const [m] = await rows('SELECT * FROM voice_private.public_media_objects WHERE id = $1', [done.media_id]);
      assert.deepEqual([m.media_state, m.package_id, m.storage_key, m.sanitization_contract_id], ['ATTACHED', f.publish, v.key, 'QANDEEL_REPLAY_EXPORT_SANITIZATION_V1']);
      assert.deepEqual(await claim(), [], 'an attached key is never claimed');
      await rejected(() => q('UPDATE voice_private.public_media_objects SET storage_key = $2 WHERE id = $1', [m.id, `replay-public/${randomUUID()}`]),
        ['42501'], /PUBLIC_MEDIA_IMMUTABLE/u);
      // One object per package: a second upload for it is refused.
      await rejected(() => begin(f.user, randomUUID(), f.publish, f.set), ['P0002'], /PUBLIC_MEDIA_NOT_AVAILABLE/u);
      // The owner withdraws: never served again, the key due now; an erased key is never re-entered.
      assert.equal((await tm('SELECT public.server_withdraw_public_media_v1($1, $2) AS ok', [f.user, f.publish]))[0].ok, true);
      assert.equal((await tm('SELECT public.server_withdraw_public_media_v1($1, $2) AS ok', [B, f.publish]))[0].ok, false);
      const due = await claim();
      assert.deepEqual(due.map((x) => x.storage_key), [v.key], 'the withdrawn key is claimed for DELETE → HEAD 404');
      assert.equal((await tm('SELECT public.server_complete_public_media_erasure_v1($1, $2) AS ok', [v.key, due[0].lease_id]))[0].ok, true);
      assert.ok((await ledger(v.key)).erased_at, 'erased_at recorded');
      await rejected(() => q('UPDATE voice_private.public_media_erasures SET erased_at = NULL WHERE storage_key = $1', [v.key]),
        ['42501'], /PUBLIC_MEDIA_IMMUTABLE/u);
      // Cancel between VERIFY and COMMIT; expiry; an approval withdrawn before the commit.
      const g = await publishable();
      const w = await verifiedUpload(g);
      assert.equal((await tm('SELECT public.server_cancel_public_media_upload_v1($1, $2) AS s', [g.user, w.upload]))[0].s, 'CANCELLED');
      await rejected(() => commit(g.user, w.upload), ['55000'], /PUBLIC_MEDIA_STATE/u);
      assert.ok(await dueNow(w.key), 'the cancelled verified key is due now');
      const x = await verifiedUpload(g);
      await age('voice_private.public_media_uploads', UPLOAD_TIMES, 'id = $1', [x.upload], 31 * 60_000);
      assert.deepEqual(Object.values(await commit(g.user, x.upload)), ['EXPIRED', null], 'an expired upload commits nothing');
      assert.equal((await status(g.user, x.upload)).upload_state, 'EXPIRED', 'and the end stands');
      assert.ok(await dueNow(x.key), 'its key due now');
      const y = await verifiedUpload(g);
      await replica(() => q(`INSERT INTO public.replay_distribution_authorizations (distribution_package_version_id, destination_action, replay_id,
                 replay_version_id, authorized_by_user_id, authority_request_fingerprint, effective_approval_count, distribution_state,
                 safety_state, moderation_state, entitlement_state, feature_state, launch_state, prerequisite_clearance_basis,
                 published_experience_version_id, authorized_at)
               VALUES ($1, 'PUBLISH_TO_PUBLIC_WORLD', $2, $3, $4, $5, 0, 'PUBLIC_PUBLICATION_COMMITTED', 'SAFETY_ALLOW', 'MODERATION_ALLOW',
                       'ENTITLED', 'FEATURE_ENABLED', 'LAUNCH_CLEARED', 'verify-0207 race', $6, clock_timestamp())`,
      [g.publish, g.replay, g.version, g.user, DIGEST('f'), randomUUID()]));
      assert.deepEqual(Object.values(await commit(g.user, y.upload)), ['CANCELLED', null]);
      assert.equal((await status(g.user, y.upload)).upload_state, 'CANCELLED', 'a package published without its media first: refused, erased');
      // The sweep expires a forgotten reservation and makes its key due.
      const h = await publishable();
      const z = await begin(h.user, randomUUID(), h.publish, h.set);
      const [za] = await start(h.user, z.upload_id);
      await age('voice_private.public_media_uploads', UPLOAD_TIMES, 'id = $1', [z.upload_id], 31 * 60_000);
      await age('voice_private.public_media_erasures', 'held_until', 'storage_key = $1', [za.storage_key], 5 * 60_000);
      assert.ok((await sweep()).expired >= 1);
      assert.equal((await status(h.user, z.upload_id)).upload_state, 'EXPIRED');
      assert.ok((await claim()).some((k) => k.storage_key === za.storage_key), 'an abandoned attempt\'s key is erased once its hold has passed');
    });

    await scenario('P1 D-07 end to end through the real I-06C chain: prepare, approve, export, verify, attach, publish, serve, withdraw', async () => {
      await d07();
    });

    await scenario('G1 the creator path, as the human: create, share, publish, unpublish; gates, strangers, retries, no reuse', async () => {
      await g1();
    });
    await scenario('A1 account erasure: every row goes with the account, every key it held due now', async () => {
      const f = await publishable();
      const v = await verifiedUpload(f);
      const done = await commit(f.user, v.upload);
      const g = await publishable();
      const b = await begin(g.user, randomUUID(), g.publish, g.set);
      const [ga] = await start(g.user, b.upload_id);
      await evidence(f.user, randomUUID(), f.download, 'SAVED_TO_DEVICE');
      await owner();
      // The cascade itself, on the new relations: the account row's delete reaches every one of them.
      await q('DELETE FROM voice_private.public_media_objects WHERE user_id = $1', [f.user]);
      await q('DELETE FROM voice_private.public_media_uploads WHERE user_id = $1', [g.user]);
      const k1 = await ledger(v.key);
      const k2 = await ledger(ga.storage_key);
      assert.ok(k1 && await dueNow(k1.storage_key), 'the attached key re-enters the ledger, due now');
      assert.ok(k2 && await dueNow(k2.storage_key), 'the attempt key is due now');
      assert.equal(done.outcome, 'COMMITTED');
      const [{ cascades }] = await rows(`SELECT count(*)::int cascades FROM pg_constraint
          WHERE contype = 'f' AND confdeltype = 'c' AND confrelid = 'public.users'::regclass AND conrelid = ANY($1::regclass[])`,
      [RELATIONS.filter((x) => !x.endsWith('erasures'))]);
      assert.equal(cascades, 5, 'ON DELETE CASCADE from the account row on all five (D2 (a): the window too)');
    });
  }
  await report.section('S1 after the rolled-back scenarios: the production seam bodies are unchanged; nothing is left behind', async () => {
    await owner();
    await assertProductionSeams('AC-20');
    await owner();
    const prerequisites = (await rows('SELECT prosrc FROM pg_proc WHERE oid = $1::regprocedure', [PREREQUISITE_SEAM]))[0].prosrc;
    const publicSeam = (await rows('SELECT prosrc FROM pg_proc WHERE oid = $1::regprocedure', [PUBLIC_SEAM]))[0].prosrc;
    assert.ok(!prerequisites.includes('VERIFIER PROBE') && !publicSeam.includes('VERIFIER PROBE') && publicSeam.includes('NOT_EVALUATED'),
      'no probe body survives');
    const [{ n }] = await rows(LEFT);
    assert.equal(Number(n), Number(before), 'the run leaves nothing behind');
  });
}

/** VERIFIER-ONLY seam probes, inside the scenario's transaction (verify-0105's, replay-distribution-verifier-support). */
// RE-ANCHORED by S8B-07 CP2-B REPLAY-DIST-01 (2026-11-30, the PO's FINAL IMPLEMENTATION AUTHORIZATION; declared, equal or
// stronger): 0208 replaces both I-06C seams with production bodies (D-2 analytical; the gated prerequisites with a true
// basis, M-2b) and the approvers (M-1). Before 0208 each pin holds as 0207 wrote it; after 0208 the production bodies must
// carry 0208's own rules and no verifier probe, and the creator's own Personal conversation (ANDEEL's voice and analysis
// included) is offered, never another person's.
async function dist01Applied() {
  await owner();
  return (await rows(`SELECT to_regprocedure('replay_private.resolve_thread_name_at_v1(uuid,uuid,uuid,integer)') IS NOT NULL AS on`))[0].on;
}
async function assertProductionSeams(label) {
  const analytical = (await rows('SELECT prosrc FROM pg_proc WHERE oid = $1::regprocedure', [ANALYTICAL_SEAM]))[0].prosrc;
  const prerequisites = (await rows('SELECT prosrc FROM pg_proc WHERE oid = $1::regprocedure', [PREREQUISITE_SEAM]))[0].prosrc;
  assert.ok(!analytical.includes('VERIFIER PROBE') && !prerequisites.includes('VERIFIER PROBE'), `${label}: no verifier probe`);
  if (!(await dist01Applied())) {
    assert.ok(analytical.includes('UNRESOLVED'), `${label}: the analytical seam answers UNRESOLVED`);
    assert.ok(prerequisites.includes("'NOT_EVALUATED'") && !prerequisites.includes("'CLEARED'"), `${label}: NOT_EVALUATED, never CLEARED`);
    return false;
  }
  for (const t of ['UNRESOLVED_ADDITIONAL_HUMAN_REQUIREMENT', 'RESOLVED_EXACT_HUMAN_REQUIREMENT', 'REPLAY-DIST-01 D-2', "m.source_class = 'MY_WORLD'"]) {
    assert.ok(analytical.includes(t), `${label}: the 0208 analytical seam holds ${t}`);
  }
  for (const t of ["'PERSONAL_REPLAY'", "'REPLAY_AUDIO_DISTRIBUTION'", "ELSE 'REFUSED'", 'no evaluation claimed', 'shared Public publication seam']) {
    assert.ok(prerequisites.includes(t), `${label}: the 0208 prerequisite seam holds ${t}`);
  }
  assert.ok(!prerequisites.includes("'NOT_EVALUATED'"), `${label}: 0208 claims no NOT_EVALUATED state`);
  return true;
}
async function simulateSeams() {
  await owner();
  await q(`CREATE OR REPLACE FUNCTION public.resolve_replay_analytical_distribution_authority_v1(p_analytical_projection_version_id uuid)
           RETURNS TABLE(resolution_state text, required_approvers uuid[], resolution_basis text)
           LANGUAGE plpgsql SECURITY DEFINER STABLE SET search_path='' AS $probe$
           BEGIN
             RETURN QUERY SELECT 'RESOLVED_NO_HUMAN_REQUIREMENT'::text, ARRAY[]::uuid[],
               'S8B-07 CP2-B VERIFIER PROBE: simulated subject authority {creator} inside a verifier transaction'::text;
           END$probe$`);
  await q(`CREATE OR REPLACE FUNCTION public.resolve_replay_distribution_prerequisites_v1(p_distribution_package_version_id uuid, p_destination_action text)
           RETURNS TABLE(clearance text, safety_state text, moderation_state text, entitlement_state text,
                         feature_state text, launch_state text, clearance_basis text)
           LANGUAGE plpgsql SECURITY DEFINER STABLE SET search_path='' AS $probe$
           BEGIN
             RETURN QUERY SELECT 'CLEARED'::text, 'SAFETY_ALLOW'::text, 'MODERATION_ALLOW'::text, 'ENTITLED'::text,
               'FEATURE_ENABLED'::text, 'LAUNCH_CLEARED'::text,
               'S8B-07 CP2-B VERIFIER PROBE: simulated CW2-08 clearance inside a verifier transaction'::text;
           END$probe$`);
  await rt.clearPrerequisites();
}

async function d07() {
  step('d07 fixture');
  const r = await noteReplay();
  await gate(true);
  await simulateSeams();
  // The creator's Public identity and a DRAFT Public Experience (I-05A primitives).
  const experience = randomUUID();
  await rt.actAs(r.user);
  await rt.ensureIdentity(randomUUID(), randomUUID(), 'PSEUDONYM', 'replay publisher');
  await rows('SELECT * FROM public.create_public_experience_draft_v1($1, $2)', [randomUUID(), experience]);
  // DOWNLOAD and PUBLISH packages of the V2 version, through I-06C itself (the widened descriptor pin admits V2).
  const prep = async (destination, pub = {}) => {
    const pkg = randomUUID();
    await rt.actAs(r.user);
    const [p] = await rows('SELECT * FROM public.prepare_replay_distribution_package_v1($1, $2, $3, $4, $5, $6, $7, $8, $9)',
      [randomUUID(), r.replay, r.version, pkg, destination, pub.experience ?? null, pub.manifest ?? null, pub.version ?? null, pub.item ?? null]);
    assert.ok(p, `I-06C prepared the ${destination} package`);
    return pkg;
  };
  step('d07 prepare DOWNLOAD');
  const download = await prep('DOWNLOAD');
  const pub = { experience, manifest: randomUUID(), version: randomUUID(), item: randomUUID() };
  step('d07 prepare PUBLISH');
  const publish = await prep('PUBLISH_TO_PUBLIC_WORLD', pub);
  await owner();
  const [descriptor] = await rows('SELECT * FROM public.replay_distribution_export_descriptors WHERE distribution_package_version_id = $1', [publish]);
  assert.deepEqual([descriptor.source_medium_class, descriptor.exact_text_policy, descriptor.timing_integrity_policy],
    ['ORIGINAL_MEDIA_PRESERVED', 'EXACT_SOURCE_TEXT_AUDIO_TRANSCRIPT_DERIVED', 'ORIGINAL_SOURCE_CLOCK_WITH_DECLARED_TEXT_PACING'],
    'AC-21: a V2 descriptor states the V2 tuple exactly');
  await rt.actAs(r.user);
  await rows('SELECT * FROM public.approve_replay_distribution_v1($1, $2, $3)', [randomUUID(), download, null]);
  await rows('SELECT * FROM public.approve_replay_distribution_v1($1, $2, $3)', [randomUUID(), publish, randomUUID()]);
  const [authorized] = await rows('SELECT * FROM public.authorize_replay_distribution_v1($1, $2, $3)', [randomUUID(), download, null]);
  assert.equal(authorized.distribution_state, 'AUTHORIZED_FOR_DELIVERY');
  await rows('SELECT * FROM public.commit_public_experience_ready_for_review_v1($1, $2, $3)', [randomUUID(), experience, pub.version]);
  // The export from the DOWNLOAD package, finished and fingerprinted; the PUBLISH package is offered.
  const set = await finishedExport(r, download);
  assert.deepEqual((await destinations(r.user, set)).map((x) => [x.destination_action, x.destination_state]).sort(),
    [['DOWNLOAD', 'AUTHORIZED'], ['PUBLISH_TO_PUBLIC_WORLD', 'PUBLISHABLE']]);
  // The video: reserved, verified, committed; then the publication through I-06C.
  const v = await verifiedUpload({ ...r, publish, set });
  const done = await commit(r.user, v.upload);
  assert.equal(done.outcome, 'COMMITTED');
  const [{ ref }] = await rows('SELECT audience_safe_reference ref FROM public.replay_distribution_export_descriptors WHERE distribution_package_version_id = $1', [publish]);
  const viewer = await human();
  assert.deepEqual(await tm('SELECT * FROM public.server_resolve_public_media_v1($1, $2)', [ref, viewer]), [], 'AC-15: nothing is served before the publication');
  await rt.actAs(r.user);
  step('d07 authorize PUBLISH');
  const [published] = await rows('SELECT * FROM public.authorize_replay_distribution_v1($1, $2, $3)', [randomUUID(), publish, randomUUID()]);
  assert.equal(published.distribution_state, 'PUBLIC_PUBLICATION_COMMITTED');
  await owner();
  // A second person is served the key (server side), byte range by byte range.
  const [served] = await tm('SELECT * FROM public.server_resolve_public_media_v1($1, $2)', [ref, viewer]);
  assert.ok(served, 'E: a second person is served the published video');
  assert.deepEqual([served.storage_key, num(served.byte_size), served.sha256], [v.key, 1000, DIGEST('e')]);
  assert.deepEqual(await tm('SELECT * FROM public.server_resolve_public_media_v1($1, $2)', [`rdx1_${'0'.repeat(32)}`, viewer]), [], 'an unknown reference: nothing');
  // The sweep writes PUBLISHED (the server's word), once.
  assert.equal((await sweep()).published, 1);
  assert.equal((await sweep()).published, 0);
  const pubEvidence = await rows("SELECT * FROM voice_private.distribution_delivery_evidence WHERE package_id = $1 AND outcome = 'PUBLISHED'", [publish]);
  assert.equal(pubEvidence.length, 1, 'PUBLISHED recorded by the server');
  assert.equal((await status(r.user, v.upload)).media_state, 'PUBLISHED');
  assert.deepEqual((await destinations(r.user, set)).filter((x) => x.destination_action === 'PUBLISH_TO_PUBLIC_WORLD').map((x) => x.destination_state),
    ['PUBLISHED'], 'the creator sees it published');
  // The source's end does not remove the published video (PRIV-06, AC-17).
  await owner();
  await q("UPDATE voice_private.recordings SET recording_state = 'DELETED', deleted_reason = 'OWNER', terminal_at = clock_timestamp() WHERE id = $1", [r.note]);
  await sweep();
  const [still] = await tm('SELECT * FROM public.server_resolve_public_media_v1($1, $2)', [ref, viewer]);
  assert.equal(still?.storage_key, v.key, 'AC-17: the source\'s end does not unpublish');
  // The owner's withdrawal: the next read refuses; the key is due now (DELETE → HEAD 404 is the reaper's, U2).
  assert.equal((await tm('SELECT public.server_withdraw_public_media_v1($1, $2) AS ok', [r.user, publish]))[0].ok, true);
  assert.deepEqual(await tm('SELECT * FROM public.server_resolve_public_media_v1($1, $2)', [ref, viewer]), [], 'AC-15: the withdrawal is immediate');
  assert.ok(await dueNow(v.key), 'the withdrawn key is due now');
  // P2: a publication that ends — an approval withdrawn through I-06C — is withdrawn by the sweep.
  const s = await noteReplay();
  await simulateSeams();
  const exp2 = randomUUID();
  await rt.actAs(s.user);
  await rt.ensureIdentity(randomUUID(), randomUUID(), 'PSEUDONYM', 'second publisher');
  await rows('SELECT * FROM public.create_public_experience_draft_v1($1, $2)', [randomUUID(), exp2]);
  const dl2 = randomUUID();
  await rows('SELECT * FROM public.prepare_replay_distribution_package_v1($1, $2, $3, $4, $5, NULL, NULL, NULL, NULL)', [randomUUID(), s.replay, s.version, dl2, 'DOWNLOAD']);
  const pub2 = { manifest: randomUUID(), version: randomUUID(), item: randomUUID() };
  const pk2 = randomUUID();
  await rows('SELECT * FROM public.prepare_replay_distribution_package_v1($1, $2, $3, $4, $5, $6, $7, $8, $9)',
    [randomUUID(), s.replay, s.version, pk2, 'PUBLISH_TO_PUBLIC_WORLD', exp2, pub2.manifest, pub2.version, pub2.item]);
  await rows('SELECT * FROM public.approve_replay_distribution_v1($1, $2, $3)', [randomUUID(), dl2, null]);
  const approval = randomUUID();
  await rows('SELECT * FROM public.approve_replay_distribution_v1($1, $2, $3)', [approval, pk2, randomUUID()]);
  await rows('SELECT * FROM public.authorize_replay_distribution_v1($1, $2, $3)', [randomUUID(), dl2, null]);
  await rows('SELECT * FROM public.commit_public_experience_ready_for_review_v1($1, $2, $3)', [randomUUID(), exp2, pub2.version]);
  const set2 = await finishedExport(s, dl2);
  const v2 = await verifiedUpload({ ...s, publish: pk2, set: set2 });
  await commit(s.user, v2.upload);
  await rt.actAs(s.user);
  await rows('SELECT * FROM public.authorize_replay_distribution_v1($1, $2, $3)', [randomUUID(), pk2, randomUUID()]);
  await owner();
  assert.equal((await sweep()).published, 1);
  await rt.actAs(s.user);
  await rows('SELECT * FROM public.withdraw_replay_distribution_approval_v1($1, $2, $3)', [randomUUID(), approval, randomUUID()]);
  await owner();
  const [{ ref: ref2 }] = await rows('SELECT audience_safe_reference ref FROM public.replay_distribution_export_descriptors WHERE distribution_package_version_id = $1', [pk2]);
  assert.deepEqual(await tm('SELECT * FROM public.server_resolve_public_media_v1($1, $2)', [ref2, viewer]), [], 'an approval withdrawn: nothing is served');
  assert.ok((await sweep()).withdrawn >= 1);
  await owner();
  const [m2] = await rows('SELECT media_state, withdrawal_reason FROM voice_private.public_media_objects WHERE package_id = $1', [pk2]);
  assert.deepEqual([m2.media_state, m2.withdrawal_reason], ['WITHDRAWN', 'PUBLICATION_ENDED']);
  // An object never published within the hour.
  const g = await publishable();
  const w = await verifiedUpload(g);
  const gm = await commit(g.user, w.upload);
  await age('voice_private.public_media_objects', 'attached_at', 'id = $1', [gm.media_id], HOUR + 60_000);
  await sweep();
  await owner();
  const [m3] = await rows('SELECT media_state, withdrawal_reason FROM voice_private.public_media_objects WHERE id = $1', [gm.media_id]);
  assert.deepEqual([m3.media_state, m3.withdrawal_reason], ['WITHDRAWN', 'NOT_PUBLISHED']);
}

/** G-1: the creator's own path through the four wrappers, as the human under the authenticated role (rt.call). */
async function g1() {
  step('g1 fixture');
  const r = await noteReplay();
  const A = r.user;
  const read = async (user = A, replay = r.replay, version = r.version) => (await rt.call(user, G.READ, [replay, version]))[0];
  const prepare = async (command, destination, user = A, replay = r.replay, version = r.version) =>
    (await rt.call(user, G.PREPARE, [command, replay, version, destination]))[0];
  const publish = async (command, pkg, user = A) => (await rt.call(user, G.PUBLISH, [command, pkg]))[0];
  const unpublish = async (command, pkg, user = A) => (await rt.call(user, G.WITHDRAW, [command, pkg]))[0];
  const hint = async (user, replay, version) => { const h = await read(user, replay, version); return [h.create_available, h.share_available, h.publish_available]; };
  const packagesOf = async () => {
    await owner();
    return rows(`SELECT p.id, p.destination_action, z.distribution_state FROM public.replay_distribution_package_versions p
                   LEFT JOIN public.replay_distribution_authorizations z ON z.distribution_package_version_id = p.id
                  WHERE p.replay_id = $1 ORDER BY p.package_revision`, [r.replay]);
  };
  const drafts = async () => {
    await owner();
    return Number((await rows(`SELECT count(*) n FROM public.public_experience_controllers c WHERE c.controller_user_id = $1`, [A]))[0].n);
  };

  step('g1 production posture');
  // Production: REPLAY_AUDIO_DISTRIBUTION closed and both seams fail closed. Nothing is offered and nothing is prepared.
  assert.deepEqual(await hint(A, r.replay, r.version), [false, false, false], 'a closed gate: no «إنشاء فيديو»');
  assert.equal((await prepare(randomUUID(), 'DOWNLOAD')).outcome, 'NOT_AVAILABLE_NOW', 'a closed gate refuses');
  await gate(true);
  if (await dist01Applied()) {
    await owner();
    assert.deepEqual(await hint(A, r.replay, r.version), [true, true, true],
      'after 0208 the PRODUCTION seams offer the creator «إنشاء فيديو», sharing and the Replay half of publishing');
    const v2 = (await rt.call(A, 'public.read_my_replay_video_availability_v2(uuid,uuid)', [r.replay, r.version]))[0];
    assert.deepEqual([v2.create_available, v2.share_available, v2.publish_state], [true, true, 'PUBLIC_PUBLICATION_NOT_OPEN'],
      'after 0208 the hint v2 says the truth: publishing waits on the closed shared Public gate (N-1-B)');
    const stranger = await human();
    assert.deepEqual(await hint(stranger, r.replay, r.version), [false, false, false], 'after 0208 a stranger is offered nothing');
    await gate(false);
    assert.deepEqual(await hint(A, r.replay, r.version), [false, false, false], 'after 0208 a closed gate still offers nothing');
    await gate(true);
  } else {
    assert.deepEqual(await hint(A, r.replay, r.version), [false, false, false], 'the analytical seam as production: no «إنشاء فيديو»');
    assert.equal((await prepare(randomUUID(), 'DOWNLOAD')).outcome, 'NOT_AVAILABLE_NOW', 'the production seam refuses');
  }
  assert.deepEqual(await packagesOf(), [], 'nothing was prepared');

  step('g1 create video');
  await simulateSeams();
  await rt.actAs(A);
  await rt.ensureIdentity(randomUUID(), randomUUID(), 'PSEUDONYM', 'video creator');
  await owner();
  const h = await hint(A, r.replay, r.version);
  assert.deepEqual(h, [true, true, true], 'the hint offers «إنشاء فيديو», sharing and publishing');
  // «إنشاء فيديو»: a DOWNLOAD package, prepared, approved by the creator and authorized; nothing else.
  const c1 = randomUUID();
  const made = await prepare(c1, 'DOWNLOAD');
  assert.deepEqual([made.outcome, made.destination_action], ['PREPARED', 'DOWNLOAD']);
  const download = made.package_id;
  assert.deepEqual((await packagesOf()).map((x) => [x.id, x.destination_action, x.distribution_state]),
    [[download, 'DOWNLOAD', 'AUTHORIZED_FOR_DELIVERY']], '«إنشاء فيديو» is no consent to share or publish: a DOWNLOAD package alone');
  const [appr] = await rows('SELECT approver_user_id FROM public.replay_distribution_approvals WHERE distribution_package_version_id = $1', [download]);
  assert.equal(appr.approver_user_id, A, 'approved by the creator, as auth.uid()');
  assert.deepEqual([(await prepare(c1, 'DOWNLOAD')).outcome, (await prepare(c1, 'DOWNLOAD')).package_id], ['ALREADY_PREPARED', download], 'a retried command answers its package');
  assert.deepEqual([(await prepare(randomUUID(), 'DOWNLOAD')).outcome, (await prepare(randomUUID(), 'DOWNLOAD')).package_id], ['ALREADY_PREPARED', download],
    'a fresh command reuses the standing package: no duplicate');
  const reused = await prepare(c1, 'SHARE_EXTERNALLY');
  assert.deepEqual([reused.outcome, reused.package_id], ['COMMAND_CONFLICT', null], 'a command id names one request: the bounded word, no raw 23505');
  assert.equal((await packagesOf()).length, 1, 'a conflicting command wrote nothing');

  step('g1 stranger');
  const B = await human();
  assert.deepEqual(await hint(B, r.replay, r.version), [false, false, false], 'a stranger is offered nothing on another\'s Replay');
  assert.equal((await prepare(randomUUID(), 'DOWNLOAD', B)).outcome, 'NOT_AVAILABLE_NOW', 'a stranger prepares nothing');
  assert.equal((await prepare(c1, 'DOWNLOAD', B)).outcome, 'NOT_AVAILABLE_NOW', 'another human\'s command id answers a stranger nothing');
  assert.equal((await publish(randomUUID(), download, B)).outcome, 'NOT_AVAILABLE_NOW');
  assert.equal((await unpublish(randomUUID(), download, B)).outcome, 'NOT_AVAILABLE_NOW');
  assert.equal((await packagesOf()).length, 1, 'the stranger changed nothing');

  step('g1 QANDEEL material');
  // A Replay that includes QANDEEL's own reply: I-06C's source half is unresolved (fail-closed), so the hint offers nothing
  // and the press prepares nothing (the HONOR dry run found the hint offering what the server then refused).
  const qs = await newSession(A);
  await conversation(A, qs, withTail([{ role: 'USER', units: 1 }, { role: 'ASSISTANT', units: 1 }]));
  const withAndeel = await replayOf(A, qs, 1, 2);
  await owner();
  if (await dist01Applied()) {
    // After 0208 (M-1) the source half admits ANDEEL's reply in the creator's own Personal conversation: the ONE
    // derivation resolves it to exactly the creator, where 0207 pinned the refusal. This fixture's version is typed only:
    // it binds no source window (no audio digest), so «إنشاء فيديو» is still not offered for IT and nothing is prepared.
    // The voiced case (A's voice and QANDEEL's, both selected, prepared and approved by the creator alone) is
    // verify-0208's T-DB-02a.
    await owner();
    const [derived] = await rows('SELECT * FROM public.derive_replay_distribution_required_approvers_v1($1)', [withAndeel.version]);
    assert.deepEqual([derived.source_authority_resolution, derived.required_approvers, derived.required_approver_count],
      ['RESOLVED_EXACT_HUMAN_REQUIREMENT', [A], 1], 'after 0208 (M-1) ANDEEL\'s reply resolves to exactly the creator');
    const [{ windowless }] = await rows(`SELECT c.source_window_binding_digest IS NULL AS windowless FROM public.replay_versions v
                                           JOIN public.replay_render_contract_versions c ON c.id = v.render_contract_version_id
                                          WHERE v.id = $1`, [withAndeel.version]);
    assert.equal(windowless, true, 'this typed version binds no source window');
    assert.deepEqual(await hint(A, withAndeel.replay, withAndeel.version), [false, false, false], 'a version with no source window: no «إنشاء فيديو»');
    assert.equal((await prepare(randomUUID(), 'DOWNLOAD', A, withAndeel.replay, withAndeel.version)).outcome, 'NOT_AVAILABLE_NOW',
      'a version with no source window: nothing prepared');
    assert.deepEqual(await hint(B, withAndeel.replay, withAndeel.version), [false, false, false], 'a stranger is still offered nothing');
  } else {
    assert.deepEqual(await hint(A, withAndeel.replay, withAndeel.version), [false, false, false], 'ANDEEL-authored material: no «إنشاء فيديو»');
    assert.equal((await prepare(randomUUID(), 'DOWNLOAD', A, withAndeel.replay, withAndeel.version)).outcome, 'NOT_AVAILABLE_NOW',
      'ANDEEL-authored material: nothing prepared');
  }
  assert.deepEqual(await hint(A, r.replay, r.version), [true, true, true], 'the creator\'s own material is still offered');

  step('g1 one working copy');
  const set = await finishedExport(r, download);
  await owner();
  const [{ n: artifacts }] = await rows("SELECT count(*)::int n FROM voice_private.transient_media_artifacts WHERE user_id = $1", [A]);
  assert.deepEqual((await destinations(A, set)).map((x) => [x.destination_action, x.destination_state]), [['DOWNLOAD', 'AUTHORIZED']]);
  // «مشاركة»: its own package, its own approval and authorization, on the export's very version; the same working copy.
  const shared = await prepare(randomUUID(), 'SHARE_EXTERNALLY');
  assert.equal(shared.outcome, 'PREPARED', '«مشاركة» prepares its own package');
  assert.notEqual(shared.package_id, download, 'sharing has its own package');
  assert.deepEqual((await destinations(A, set)).map((x) => [x.destination_action, x.destination_state]).sort(),
    [['DOWNLOAD', 'AUTHORIZED'], ['SHARE_EXTERNALLY', 'AUTHORIZED']]);
  assert.equal((await check(A, set, shared.package_id)).allowed, true, 'the working copy may be shared');
  await owner();
  const bound = await rows(`SELECT p.id, p.replay_id, p.replay_version_id, p.source_manifest_version_id FROM public.replay_distribution_package_versions p
                             WHERE p.id = ANY($1::uuid[]) ORDER BY p.package_revision`, [[download, shared.package_id]]);
  assert.ok(bound.every((x) => x.replay_id === r.replay && x.replay_version_id === r.version && x.source_manifest_version_id === bound[0].source_manifest_version_id),
    'both packages bind the same Replay, version and source');
  assert.equal((await windowOf(set)).package_id, download, 'the export set stays bound to its own package');
  assert.equal(Number((await rows("SELECT count(*)::int n FROM voice_private.transient_media_artifacts WHERE user_id = $1", [A]))[0].n), artifacts,
    'sharing produced nothing again');

  step('g1 no reuse to publish');
  assert.equal((await publish(randomUUID(), download)).outcome, 'NOT_AVAILABLE_NOW', 'a DOWNLOAD package never publishes');
  assert.equal((await publish(randomUUID(), shared.package_id)).outcome, 'NOT_AVAILABLE_NOW', 'a SHARE package never publishes');
  await rejected(() => begin(A, randomUUID(), download, set), ['P0001', '55000', 'P0002', '42501']);

  step('g1 publish prepare');
  const drafted = await drafts();
  const cp = randomUUID();
  const prepared = await prepare(cp, 'PUBLISH_TO_PUBLIC_WORLD');
  assert.equal(prepared.outcome, 'PREPARED', 'the publish confirmation prepares its own package');
  const pub = prepared.package_id;
  assert.equal(await drafts(), drafted + 1, 'one Public draft, the creator\'s own (S5-02)');
  await owner();
  const [life] = await rows(`SELECT e.current_lifecycle FROM public.replay_public_distribution_artifacts a
                               JOIN public.public_experiences e ON e.id = a.public_experience_id WHERE a.distribution_package_version_id = $1`, [pub]);
  assert.equal(life.current_lifecycle, 'READY_FOR_REVIEW', 'the draft is READY through S5-02\'s own check');
  assert.equal((await rows('SELECT 1 FROM public.replay_distribution_authorizations WHERE distribution_package_version_id = $1', [pub])).length, 0,
    'preparing a PUBLISH package publishes nothing');
  assert.deepEqual((await destinations(A, set)).filter((x) => x.destination_action === 'PUBLISH_TO_PUBLIC_WORLD').map((x) => [x.package_id, x.destination_state]),
    [[pub, 'PUBLISHABLE']]);
  assert.deepEqual([(await prepare(cp, 'PUBLISH_TO_PUBLIC_WORLD')).outcome, (await prepare(randomUUID(), 'PUBLISH_TO_PUBLIC_WORLD')).package_id],
    ['ALREADY_PREPARED', pub], 'a retry or a fresh command: the same package');
  assert.equal(await drafts(), drafted + 1, 'no duplicate draft');

  step('g1 publish after attach');
  const cx = randomUUID();
  assert.equal((await publish(cx, pub)).outcome, 'VIDEO_NOT_ATTACHED', 'the publication waits for the attached video');
  await owner();
  assert.equal((await rows('SELECT 1 FROM public.replay_distribution_authorizations WHERE distribution_package_version_id = $1', [pub])).length, 0);
  const v = await verifiedUpload({ user: A, publish: pub, set });
  assert.equal((await commit(A, v.upload)).outcome, 'COMMITTED');
  const done = await publish(cx, pub);
  assert.deepEqual([done.outcome, done.package_id], ['PUBLISHED', pub]);
  await owner();
  const [z] = await rows('SELECT distribution_state, authorized_by_user_id FROM public.replay_distribution_authorizations WHERE distribution_package_version_id = $1', [pub]);
  assert.deepEqual([z.distribution_state, z.authorized_by_user_id], ['PUBLIC_PUBLICATION_COMMITTED', A]);
  const [{ ref }] = await rows('SELECT audience_safe_reference ref FROM public.replay_distribution_export_descriptors WHERE distribution_package_version_id = $1', [pub]);
  const viewer = await human();
  const [served] = await tm('SELECT * FROM public.server_resolve_public_media_v1($1, $2)', [ref, viewer]);
  assert.equal(served?.storage_key, v.key, 'a second person is served the published video');
  assert.equal((await publish(cx, pub)).outcome, 'ALREADY_PUBLISHED', 'a retried publish');
  assert.equal((await publish(randomUUID(), pub)).outcome, 'ALREADY_PUBLISHED', 'a fresh publish: no second publication');
  assert.deepEqual([(await prepare(randomUUID(), 'PUBLISH_TO_PUBLIC_WORLD')).outcome], ['ALREADY_PREPARED'], 'no duplicate publication');
  // Saving and sharing go on after the publication, within the working copy's own deadline (D2 (a)).
  assert.equal((await check(A, set, download)).allowed, true, 'saving after the publication');
  assert.equal((await check(A, set, shared.package_id)).allowed, true, 'sharing after the publication');
  assert.deepEqual(await fingerprintsOf(set), [], 'the publication deleted the fingerprints');

  step('g1 unpublish');
  // «إلغاء النشر» with every new distribution closed.
  await gate(false);
  assert.deepEqual(await hint(A, r.replay, r.version), [false, false, false], 'a closed gate: nothing new is offered');
  assert.equal((await prepare(randomUUID(), 'SHARE_EXTERNALLY')).outcome, 'NOT_AVAILABLE_NOW', 'a closed gate prepares nothing, not even the standing package');
  const cw = randomUUID();
  const off = await unpublish(cw, pub);
  assert.deepEqual([off.outcome, off.package_id], ['UNPUBLISHED', pub], '«إلغاء النشر» is never gated');
  assert.deepEqual(await tm('SELECT * FROM public.server_resolve_public_media_v1($1, $2)', [ref, viewer]), [], 'the serving stops at once');
  await owner();
  const [m] = await rows('SELECT media_state, withdrawal_reason FROM voice_private.public_media_objects WHERE package_id = $1', [pub]);
  assert.deepEqual([m.media_state, m.withdrawal_reason], ['WITHDRAWN', 'OWNER']);
  const [{ due }] = await rows('SELECT due_at <= clock_timestamp() AS due FROM voice_private.public_media_erasures WHERE storage_key = $1', [v.key]);
  assert.equal(due, true, 'the key is due now, on the database clock that owns it');
  assert.equal((await unpublish(cw, pub)).outcome, 'ALREADY_UNPUBLISHED', 'a retried unpublish');
  assert.equal((await unpublish(randomUUID(), pub)).outcome, 'ALREADY_UNPUBLISHED', 'a fresh unpublish');
  assert.equal((await unpublish(randomUUID(), download)).outcome, 'NOT_AVAILABLE_NOW', 'a DOWNLOAD package has nothing to unpublish');
  // A new publication needs a new video: this set's fingerprints are gone.
  await gate(true);
  const again = await prepare(randomUUID(), 'PUBLISH_TO_PUBLIC_WORLD');
  assert.equal(again.outcome, 'PREPARED', 'the unpublished package is not reused');
  assert.notEqual(again.package_id, pub);
  assert.deepEqual((await destinations(A, set)).filter((x) => x.package_id === again.package_id), [], 'the same set cannot publish again');
  // A command id names one request: reused on another package, publish and «إلغاء النشر» answer the bounded word and act on nothing.
  assert.deepEqual(Object.values(await publish(cx, again.package_id)), ['COMMAND_CONFLICT', null], 'a publish command reused on another package');
  assert.deepEqual(Object.values(await unpublish(cw, again.package_id)), ['COMMAND_CONFLICT', null], 'an unpublish command reused on another package');
  await owner();
  assert.equal((await rows('SELECT 1 FROM public.replay_distribution_authorizations WHERE distribution_package_version_id = $1', [again.package_id])).length, 0, 'nothing was published');
  assert.equal((await rows(`SELECT 1 FROM public.replay_distribution_approvals a WHERE a.distribution_package_version_id = $1
                               AND EXISTS (SELECT 1 FROM public.derive_replay_distribution_effective_approvals_v1($1) e WHERE e.effective_state <> 'EFFECTIVE')`, [again.package_id])).length, 0,
    'nothing was withdrawn');
}

runVerifier('0207', async (setStage) => {
  // The watchdog: a scenario still running after 5 minutes is reported with its last step, and the run fails.
  setTimeout(() => {
    process.stdout.write(`0207 WATCHDOG: no end after 300 s in "${progress.scenario}", last step "${progress.step}"
`);
    process.exit(2);
  }, 300_000).unref();
  await rt.client.connect();
  await q("SET lock_timeout = '10s'");
  await q("SET statement_timeout = '120s'");
  const report = createScenarioReport('0207', { query: q, restore: () => owner() });
  setStage('catalogue');
  await verifyCatalogue(report);
  setStage('behaviour');
  const restore0342 = await withoutPartRefusal0342(q, rows); // R3 WP6 (0342, `QAN-BL-REPLAY-SEL-01`, 2027-01-01; a declared re-anchor)
  await verifyBehaviour(report);
  await owner();
  await restore0342();
  report.print();
  report.assertAllPassed();
  await owner();
  const [{ open }] = await rows('SELECT voice_private.capability_enabled_v1($1) open', [GATE]);
  assert.equal(open, false, 'the run leaves the gate closed');
}, () => rt.client.end().catch(() => undefined));
