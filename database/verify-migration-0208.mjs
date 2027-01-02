// Real-PostgreSQL verifier for migration 0208 (S8B-07 CP2-B, REPLAY-DIST-01: the Product Owner's D-1 … D-6, Q-1 … Q-5,
// N-1 … N-5, C-1 and the FINAL IMPLEMENTATION AUTHORIZATION, 2026-11-30). No seam body is replaced anywhere in this
// verifier, no gate is opened by a migration, and the shared Public seam stays closed (N-1-B): every Replay path below
// runs through the production I-06C and CW2-08 bodies 0208 ships, with the two operator gates set through their own
// operator functions inside rolled-back transactions.
//
//   T-DB-01  catalogue: the replaced functions keep signature, owner and grants; the new relations are sealed and
//            append-only; the new definers are pinned; the five narrowed guards are 0169's prefix exactly; the census
//            carries exactly nine edits; the bridge-exclusivity predicate names every relation the catalogue says can
//            reference a Public experience; gates closed; the Public seam unchanged; the Replay census 36
//   T-DB-02  M-1 the source half: the creator's own voice AND ANDEEL's voice and analysis prepare, with the creator as
//            the sole approver; another person's unit, a unit of another Session or a role mismatch keep the refusal
//   T-DB-03  M-2a the analytical seam: the creator alone for a wholly-own MY_WORLD projection; everything else UNRESOLVED
//   T-DB-04  M-2b the prerequisite seam: the two real gates, the individual entitlement, the Q-2 basis (no evaluation
//            claimed), PUBLISH delegated to the shared Public seam; each dimension refuses on its own
//   T-DB-05  M-2c the hint v2: NOT_AVAILABLE / PUBLIC_PUBLICATION_NOT_OPEN, truthful; reading writes nothing
//   T-DB-06  N-1-B the real path to the closed Public gate: authorization, package, the same export set for save, share
//            and publish; upload, verify, attach; the gate's refusal and the rollback; owner withdrawal, the key due
//   T-DB-07  M-3 the historical names: BASELINE / BOUND / GROUNDING_RESOLUTION / NONE; a missing row is never evidence;
//            no early name; a rename after the Session never changes the past; read v2; isolation; ACL
//   T-DB-08  M-3 concurrency, on real separate connections with committed data: a new Session and its first message
//            during a rename (both orders), a rename during a semantic commit and the reverse, concurrent renames,
//            several active Sessions, a mixed stress run with zero deadlocks and exactly one evidence per pair,
//            another person never waits, REPEATABLE READ refused, the rename gives way (55P03) and the writer never does
//   T-DB-09  M-3 performance: semantic commit latency, baseline vs during continuous renames; rename cost at 10, 100
//            and 1000 Sessions (numbers printed and, with EVIDENCE_DIR, written as JSON)
//   T-DB-10  M-4 account erasure: save, share, upload running, upload stopped, publish prepared, publish refused at the
//            gate, an identity exclusive to Replay - each ERASED with nothing left; an identity also used independently
//            and a published or foreign-artifact package - BLOCKED for exactly that residue, nothing deleted
//   T-DB-11  isolation: a stranger reaches nothing; another person's rows are untouched by an erasure
//   T-DB-12  after every scenario: the production seam bodies are 0208's, both gates closed, nothing left behind
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import pg from 'pg';
import { createPersonalReplayRuntime, runVerifier } from './replay-personal-verifier-support.mjs';
import { createScenarioReport } from './verifier-scenarios.mjs';
import { fixtureCall } from './live-call-0189-anchor.mjs';
import { withoutPartRefusal0342 } from './replay-parts-0342-anchor.mjs';

const POOL = 'qandeel_replay_media';
const GATE = 'REPLAY_AUDIO_DISTRIBUTION';
const rt = createPersonalReplayRuntime(process.env.DATABASE_URL);
const { asRole } = rt;
const evidence = {};
const progress = { scenario: 'catalogue', step: '', errors: [] };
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
const step = (label) => { progress.step = label; };

const SEAMS = Object.freeze({
  APPROVERS: 'public.derive_replay_distribution_required_approvers_v1(uuid)',
  ANALYTICAL: 'public.resolve_replay_analytical_distribution_authority_v1(uuid)',
  PREREQUISITES: 'public.resolve_replay_distribution_prerequisites_v1(uuid,text)',
  PUBLIC: 'public.resolve_public_publication_prerequisites_v1(uuid,uuid)',
});
const G = Object.freeze({
  READ: 'public.read_my_replay_video_availability_v1(uuid,uuid)',
  READ2: 'public.read_my_replay_video_availability_v2(uuid,uuid)',
  PREPARE: 'public.prepare_my_replay_video_package_v1(uuid,uuid,uuid,text)',
  PUBLISH: 'public.publish_my_replay_video_v1(uuid,uuid)',
  WITHDRAW: 'public.withdraw_my_replay_video_publication_v1(uuid,uuid)',
  MOMENT2: 'public.read_my_replay_moment_analysis_v2(uuid,uuid,integer)',
});
const NEW_DEFINERS = Object.freeze({
  'replay_private.read_my_replay_video_availability_v2(uuid,uuid)': ['authenticated'],
  'replay_private.read_my_replay_moment_analysis_v2(uuid,uuid,integer)': ['authenticated'],
  'public.read_my_replay_video_availability_v2(uuid,uuid)': ['authenticated'],
  'public.read_my_replay_moment_analysis_v2(uuid,uuid,integer)': ['authenticated'],
  'replay_private.resolve_thread_name_at_v1(uuid,uuid,uuid,integer)': [],
  'public.reject_conversation_name_evidence_mutation_v1()': [],
  'public.conversation_naming_lock_key_v1(uuid)': [],
  'account_erasure_private.replay_bridge_experiences_v1(uuid)': [],
  'account_erasure_private.replay_bridge_manifests_v1(uuid)': [],
  'account_erasure_private.replay_bridge_identity_v1(uuid)': [],
  'account_erasure_private.replay_erasable_packages_v1(uuid)': [],
  'account_erasure_private.erase_replay_distribution_v1(uuid,uuid)': [],
});
const NAME_TABLES = Object.freeze(['public.conversation_session_alias_baselines', 'public.conversation_thread_alias_session_bounds']);
const GUARDS = Object.freeze(['public.reject_replay_distribution_mutation_v1()', 'public.reject_publication_package_mutation_v1()',
  'public.reject_public_experience_history_mutation_v1()', 'public.reject_publication_approval_state_mutation_v1()',
  'public.reject_public_command_history_mutation_v1()']);
const CLIENT_ROLES = Object.freeze(['anon', 'authenticated', 'service_role', POOL]);
// The relations the erasure module itself deletes; every OTHER relation that can reference a Public experience must be
// named by the bridge-exclusivity predicate (T-DB-01 pins this against the catalogue).
const BRIDGE_DELETED = new Set(['public_experience_controllers', 'public_experience_versions', 'public_experience_lifecycle_events',
  'publication_package_manifest_versions', 'public_experience_draft_commands', 'public_experiences', 'public_experience_review_ready_commands',
  'publication_package_manifest_items', 'publication_manifest_required_approvers', 'publication_package_item_provenance',
  'publication_package_item_authority', 'replay_public_distribution_artifacts']);
const DIGEST = (c) => `sha256:${c.repeat(64)}`;
const pct = (xs, p) => { const s = [...xs].sort((a, b) => a - b); return s.length ? s[Math.min(s.length - 1, Math.floor((p / 100) * s.length))] : null; };
const ms = (t0) => Number(process.hrtime.bigint() - t0) / 1e6;
const round = (x) => Math.round(x * 100) / 100;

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

// ------------------------------------------------------------------ fixtures (verify-0207's, direct rows)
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
/** Committed units, alternating by the turns given; returns the units (id, sp, role) in order. */
async function conversation(user, session, turns) {
  await owner();
  let sp = Number((await rows('SELECT coalesce((SELECT current_sp FROM public.session_semantic_clocks WHERE session_id = $1), 0) AS sp',
    [session]))[0].sp);
  const out = [];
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
      const unit = randomUUID();
      const body = `${content}, sentence ${u + 1}`;
      await q(`INSERT INTO public.conversation_units (id, user_id, session_id, source_turn_id, commit_batch_id, source_role, speaker_state,
                 source_modality, ordinal_within_turn, source_span_start, source_span_end, committed_text, source_content_sha256, session_position)
               VALUES ($1, $2, $3, $4, $5, $6, 'RESOLVED', $7, $8, 0, $9, $10, sha256(convert_to($10, 'UTF8')), $11)`,
      [unit, user, session, id, batch, turn.role, v ? v.modality : 'TEXT', u, [...body].length, body, sp]);
      out.push({ id: unit, sp, role: turn.role });
    }
  }
  await q('UPDATE public.session_semantic_clocks SET current_sp = $2 WHERE session_id = $1', [session, sp]);
  return out;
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
/** A one-moment V2 Replay of the person's own voice note (3000 ms), FINALIZED. */
async function noteReplay(A = null) {
  const user = A ?? await human();
  const session = await newSession(user);
  const note = await noteRecording(user, session);
  const units = await conversation(user, session, withTail([
    { role: 'USER', units: 1, voice: { recording: note, modality: 'VOICE_NOTE', a: 0, b: 3000 }, duration: 3000 }]));
  await rt.setGate();
  return { user, session, note, units, ...(await replayOf(user, session, 1, 1)) };
}
/** A V2 Replay of a call: the person's voice, then ANDEEL's voice (and its analysis), both selected. */
async function callReplay(A = null) {
  const user = A ?? await human();
  const session = await newSession(user);
  const c = await callRecording(user, session, { USER: [[0, 3000]], QANDEEL: [[3000, 6000]] });
  const units = await conversation(user, session, withTail([
    { role: 'USER', units: 1, voice: { recording: c.recording, modality: 'LIVE_CALL_SPEECH', a: 0, b: 3000 } },
    { role: 'ASSISTANT', units: 1, voice: { recording: c.recording, modality: 'LIVE_CALL_SPEECH', a: 3000, b: 6000 } }]));
  await rt.setGate();
  return { user, session, units, ...(await replayOf(user, session, 1, 2)) };
}
async function gate(open, launch = open) {
  await owner();
  await rows(`SELECT * FROM voice_private.set_voice_launch_capability_v1($1, $2, $3, 'verify-0208', 'real-PostgreSQL proof')`,
    [GATE, open ? 'ENABLED' : 'DISABLED', launch ? 'SATISFIED' : 'UNSATISFIED']);
}
async function personalGate(open, launch = open) {
  await owner();
  await rows(`SELECT * FROM replay_private.set_replay_launch_capability_v1('PERSONAL_REPLAY', $1, $2, 'verify-0208', 'real-PostgreSQL proof')`,
    [open ? 'ENABLED' : 'DISABLED', launch ? 'SATISFIED' : 'UNSATISFIED']);
}
const hint = async (r, user = r.user) => (await rt.call(user, G.READ, [r.replay, r.version]))[0];
const hint2 = async (r, user = r.user) => (await rt.call(user, G.READ2, [r.replay, r.version]))[0];
const prepare = async (r, destination, { user = r.user, command = randomUUID() } = {}) =>
  (await rt.call(user, G.PREPARE, [command, r.replay, r.version, destination]))[0];
const publish = async (user, pkg, command = randomUUID()) => (await rt.call(user, G.PUBLISH, [command, pkg]))[0];
const unpublish = async (user, pkg, command = randomUUID()) => (await rt.call(user, G.WITHDRAW, [command, pkg]))[0];
const exportAudio = (user, pkg, paces = [], command = randomUUID()) =>
  tm('SELECT * FROM public.server_request_transient_export_audio_v1($1, $2, $3, $4::integer[])', [user, pkg, command, paces]);
async function claimSet(set) {
  const claimed = await tm('SELECT * FROM public.server_claim_transient_media_jobs_v1(25)');
  await owner();
  return rows(`SELECT id, lease_id, run_ordinal, expected_duration_ms FROM voice_private.transient_media_artifacts
                WHERE set_id = $1 AND job_state = 'RUNNING' AND id = ANY($2::uuid[]) ORDER BY run_ordinal`,
  [set, claimed.map((c) => c.job_id)]);
}
const record = async (job, kept) =>
  (await tm(`SELECT public.server_record_export_audio_fingerprint_v1($1, $2, $3, $4, $5, $6, $7) AS ok`,
    [job.id, job.lease_id, kept, DIGEST('b'), DIGEST('c'), job.run_ordinal === 1 ? 1 : 0, job.run_ordinal === 1 ? DIGEST('d') : null]))[0].ok;
const complete = async (job, duration) => (await tm(`SELECT public.server_complete_transient_media_job_v1($1, $2, 1000, $3, $4, 10, 5, 100, 3) AS o`,
  [job.id, job.lease_id, duration, DIGEST('a')]))[0].o;
const release = (user, artifact) => tm('SELECT * FROM public.server_release_transient_media_v1($1, $2)', [user, artifact]);
/** A finished export of a one-part Replay: requested, fingerprinted, READY and released. */
async function finishedExport(r, pkg, duration = 3000, kept = 141) {
  const [part] = await exportAudio(r.user, pkg);
  const [job] = await claimSet(part.set_id);
  assert.equal(await record(job, kept), true);
  assert.equal(await complete(job, duration), 'READY');
  await release(r.user, part.artifact_id);
  return part.set_id;
}
const destinations = (user, set) => tm('SELECT * FROM public.server_read_export_destinations_v1($1, $2)', [user, set]);
const check = async (user, set, pkg) => (await tm('SELECT * FROM public.server_check_export_delivery_v1($1, $2, $3)', [user, set, pkg]))[0];
const deliveryEvidence = async (user, pkg, outcome) =>
  (await tm('SELECT public.server_record_export_delivery_v1($1, $2, $3, $4) AS o', [user, randomUUID(), pkg, outcome]))[0].o;
const begin = async (user, pkg, set, size = 1000, sha = DIGEST('e')) =>
  (await tm('SELECT * FROM public.server_begin_public_media_upload_v1($1, $2, $3, $4, $5, $6)', [user, randomUUID(), pkg, set, size, sha]))[0];
const start = (user, upload) => tm('SELECT * FROM public.server_start_public_media_attempt_v1($1, $2)', [user, upload]);
const finish = async (attempt, outcome) => (await tm('SELECT public.server_finish_public_media_attempt_v1($1, $2) AS o', [attempt, outcome]))[0].o;
const commit = async (user, upload) => (await tm('SELECT * FROM public.server_commit_public_media_v1($1, $2)', [user, upload]))[0];
/** Is the key due, on the database clock that owns it (as 0207 does; a JavaScript clock can trail it by a fraction of a ms). */
async function dueNow(key) {
  await owner();
  return (await rows('SELECT due_at <= clock_timestamp() AS due FROM voice_private.public_media_erasures WHERE storage_key = $1', [key]))[0]?.due === true;
}
async function ledger(key) {
  await owner();
  return (await rows('SELECT * FROM voice_private.public_media_erasures WHERE storage_key = $1', [key]))[0] ?? null;
}
/** The whole distribution a creator can reach: DOWNLOAD (authorized), its finished export, SHARE and PUBLISH packages. */
async function distributed(r, { share = true, publishPackage = true } = {}) {
  const made = await prepare(r, 'DOWNLOAD');
  assert.equal(made.outcome, 'PREPARED', `«إنشاء فيديو» prepares through the production seams (${made.outcome})`);
  const set = await finishedExport(r, made.package_id);
  const shared = share ? await prepare(r, 'SHARE_EXTERNALLY') : null;
  if (share) assert.equal(shared.outcome, 'PREPARED');
  const pub = publishPackage ? await prepare(r, 'PUBLISH_TO_PUBLIC_WORLD') : null;
  if (publishPackage) assert.equal(pub.outcome, 'PREPARED');
  return { download: made.package_id, share: shared?.package_id ?? null, publish: pub?.package_id ?? null, set };
}
async function experienceOf(pkg) {
  await owner();
  return (await rows('SELECT public_experience_id e FROM public.replay_public_distribution_artifacts WHERE distribution_package_version_id = $1', [pkg]))[0]?.e ?? null;
}

// ------------------------------------------------------------------ names fixtures (verify-0204's seedThread)
async function seedThread(user, session, unit, sp, wording = null) {
  const thread = randomUUID();
  const focus = randomUUID();
  const handle = randomUUID();
  await replica(async () => {
    await q(`INSERT INTO public.conversation_emerging_focuses (id, user_id, session_id, grounding_handle_id, started_cu_id, started_sp,
               started_event_sequence) VALUES ($1, $2, $3, $4, $5, $6, 1)`, [focus, user, session, handle, unit, sp]);
    await q(`INSERT INTO public.conversation_threads (id, user_id, grounding_emerging_focus_id, established_session_id, established_cu_id,
               established_sp, established_event_sequence, establishment_path) VALUES ($1, $2, $3, $4, $5, $6, 2, 'TE-01')`,
    [thread, user, focus, session, unit, sp]);
    if (wording) {
      await q(`INSERT INTO public.conversation_reference_resolutions (cu_id, reference_index, user_id, session_id, session_position,
                 same_sp_event_sequence, anchor_text, anchor_occurrence, span_start, span_end, state, resolved_handle_id)
               VALUES ($1, 0, $2, $3, $4, 1, $5, 1, 0, $6, 'RESOLVED', $7)`, [unit, user, session, sp, wording, [...wording].length, handle]);
    }
  });
  return thread;
}
/** A Thread the historical projection knows (its world availability and Home seeded too), established at `unit`. */
async function coveredThread(user, session, unit, wording, worldVersion) {
  const thread = await seedThread(user, session, unit.id, unit.sp, wording);
  await replica(async () => {
    await q('INSERT INTO public.historical_thread_availability (thread_id, user_id, world_version) VALUES ($1, $2, $3)', [thread, user, worldVersion]);
    await q(`INSERT INTO public.conversation_thread_homes (thread_id, home_anchor_id, user_id, address_scheme, placement_x, placement_y, placement_attempt,
               placement_base_x, placement_base_y, world_fingerprint, origin_fingerprint, placement_engine_version, established_session_id,
               established_cu_id, established_sp, established_event_sequence)
             VALUES ($1, gen_random_uuid(), $2, 'QANDEEL_OSDAP_V1', 7, 9, 0, 7, 9, decode(repeat('ab', 32), 'hex'), decode(repeat('cd', 32), 'hex'),
                     'canonical-home-placement-engine-v1', $3, $4, $5, 2)`, [thread, user, session, unit.id, unit.sp]);
  });
  return thread;
}
const alias = async (user, thread, text) => (await rt.call(user, 'public.set_conversation_thread_alias_v1(uuid,text)', [thread, text]))[0];
async function nameAt(user, thread, session, sp) {
  await owner();
  return (await rows('SELECT * FROM replay_private.resolve_thread_name_at_v1($1, $2, $3, $4)', [user, thread, session, sp]))[0];
}

// ------------------------------------------------------------------ erasure (verify-0169's request and coordinator)
async function requestDeletion(user) {
  await owner();
  const [row] = await rows(
    `INSERT INTO personal_data_private.account_deletions (user_id, command_id, status, requested_at, final_at)
     VALUES ($1, gen_random_uuid(), 'SCHEDULED', clock_timestamp() - interval '8 days', clock_timestamp() - interval '1 day')
     RETURNING id`, [user]);
  return row.id;
}
async function erase(user) {
  const id = await requestDeletion(user);
  await asRole('service_role');
  const [{ outcome }] = await rows('SELECT public.server_erase_account_v1($1) AS outcome', [id]);
  await owner();
  const [p] = await rows('SELECT residue_classes, last_outcome FROM account_erasure_private.deletion_progress WHERE deletion_id = $1', [id]);
  return { outcome, classes: p?.residue_classes ?? null };
}
/** Every row anywhere that names `user` through the bridge or the distribution, as counts (0 everywhere when erased). */
async function footprint(user) {
  await owner();
  const [row] = await rows(`SELECT
      (SELECT count(*) FROM public.replays WHERE created_by_user_id = $1)::int replays,
      (SELECT count(*) FROM public.replay_distribution_package_versions p JOIN public.replays r ON r.id = p.replay_id WHERE r.created_by_user_id = $1)::int packages,
      (SELECT count(*) FROM public.replay_distribution_approvals WHERE approver_user_id = $1)::int approvals,
      (SELECT count(*) FROM public.replay_distribution_authorizations WHERE authorized_by_user_id = $1)::int authorizations,
      (SELECT count(*) FROM public.public_experience_controllers WHERE controller_user_id = $1)::int controls,
      (SELECT count(*) FROM public.public_experience_draft_commands WHERE actor_user_id = $1)::int drafts,
      (SELECT count(*) FROM public.publication_package_manifest_versions WHERE publisher_user_id = $1)::int manifests,
      (SELECT count(*) FROM public.publication_manifest_approvals WHERE approver_user_id = $1)::int public_approvals,
      (SELECT count(*) FROM public.public_identities WHERE user_id = $1)::int identities,
      (SELECT count(*) FROM public.public_identity_commands WHERE actor_user_id = $1)::int identity_commands,
      (SELECT count(*) FROM voice_private.public_media_objects WHERE user_id = $1)::int media,
      (SELECT count(*) FROM voice_private.public_media_uploads WHERE user_id = $1)::int uploads,
      (SELECT count(*) FROM voice_private.export_audio_fingerprints f WHERE EXISTS (SELECT 1 FROM voice_private.transient_media_artifacts t WHERE t.set_id = f.set_id AND t.user_id = $1))::int fingerprints,
      (SELECT count(*) FROM voice_private.export_delivery_windows WHERE user_id = $1)::int windows,
      (SELECT count(*) FROM voice_private.distribution_delivery_evidence WHERE user_id = $1)::int delivery,
      (SELECT count(*) FROM public.conversation_thread_aliases WHERE user_id = $1)::int aliases,
      (SELECT count(*) FROM public.conversation_session_alias_baselines WHERE user_id = $1)::int baselines,
      (SELECT count(*) FROM public.conversation_thread_alias_session_bounds WHERE user_id = $1)::int bounds,
      (SELECT count(*) FROM public.users WHERE id = $1)::int users`, [user]);
  return row;
}
const NOTHING = (f) => Object.entries(f).filter(([, n]) => n !== 0);

// ------------------------------------------------------------------ T-DB-01 catalogue
async function verifyCatalogue(report) {
  await report.section('T-DB-01a the new definers: postgres-owned, SECURITY DEFINER, search_path pinned; executable by exactly their roles', async () => {
    await owner();
    // RE-ANCHORED by SEMANTIC-ZOOM-RICHNESS-01 (0212, amendment section 3 P-1; a declared re-anchor): where the moment read v4
    // exists, the moment read v2 (wrapper and definer) is RETIRED - no role executes it. Everything else here is unchanged.
    const [{ zoomed }] = await rows("SELECT to_regprocedure('public.read_my_replay_moment_analysis_v4(uuid,uuid,integer)') IS NOT NULL AS zoomed");
    for (const [fn, granted] of Object.entries(NEW_DEFINERS)) {
      const roles = zoomed && fn.includes('read_my_replay_moment_analysis_v2(') ? [] : granted;
      const [p] = await rows(`SELECT pg_get_userbyid(p.proowner) owner, p.prosecdef, p.proconfig, p.provolatile FROM pg_proc p
                               WHERE p.oid = $1::regprocedure`, [fn]);
      assert.equal(p.owner, 'postgres', `${fn} owner`);
      if (!fn.startsWith('public.read_my') && !fn.endsWith('mutation_v1()') && !fn.includes('lock_key')) {
        assert.equal(p.prosecdef, true, `${fn} is SECURITY DEFINER`);
      }
      assert.ok((p.proconfig ?? []).includes('search_path=""') || (p.proconfig ?? []).includes('search_path=') , `${fn} pins search_path`);
      for (const role of [...CLIENT_ROLES, 'public']) {
        if (role !== 'public' && !(await rows('SELECT 1 FROM pg_roles WHERE rolname = $1', [role])).length) continue;
        const [{ ok }] = role === 'public'
          ? await rows(`SELECT EXISTS (SELECT 1 FROM pg_proc p, aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
                                        WHERE p.oid = $1::regprocedure AND a.grantee = 0 AND a.privilege_type = 'EXECUTE') ok`, [fn])
          : await rows('SELECT has_function_privilege($1, $2::regprocedure, \'EXECUTE\') ok', [role, fn]);
        assert.equal(ok, roles.includes(role), `${fn}: EXECUTE by ${role} is ${roles.includes(role)}`);
      }
    }
    // The wrappers are INVOKER: auth.uid() alone decides, through the definer.
    for (const fn of ['public.read_my_replay_video_availability_v2(uuid,uuid)', 'public.read_my_replay_moment_analysis_v2(uuid,uuid,integer)']) {
      assert.equal((await rows('SELECT prosecdef FROM pg_proc WHERE oid = $1::regprocedure', [fn]))[0].prosecdef, false, `${fn} is INVOKER`);
    }
  });
  await report.section('T-DB-01b the replaced functions keep signature, owner and grants; the seams stay postgres-only', async () => {
    await owner();
    for (const fn of [SEAMS.APPROVERS, SEAMS.ANALYTICAL, SEAMS.PREREQUISITES]) {
      const [p] = await rows('SELECT pg_get_userbyid(proowner) owner, prosecdef, provolatile, proacl::text acl FROM pg_proc WHERE oid = $1::regprocedure', [fn]);
      assert.deepEqual([p.owner, p.prosecdef, p.provolatile], ['postgres', true, 's'], `${fn}: postgres, DEFINER, STABLE`);
      for (const role of CLIENT_ROLES) {
        assert.equal((await rows('SELECT has_function_privilege($1, $2::regprocedure, \'EXECUTE\') ok', [role, fn]))[0].ok, false, `${fn}: no ${role}`);
      }
    }
    const [a] = await rows(`SELECT pg_get_userbyid(proowner) owner, prosecdef, proconfig FROM pg_proc
                             WHERE oid = 'public.set_conversation_thread_alias_v1(uuid,text)'::regprocedure`);
    assert.deepEqual([a.owner, a.prosecdef], ['postgres', true]);
    assert.ok(a.proconfig.includes('lock_timeout=500ms'), 'the rename gives way first: lock_timeout 500ms');
    const [{ dt }] = await rows("SELECT setting::int dt FROM pg_settings WHERE name = 'deadlock_timeout'");
    assert.ok(500 < dt, `the rename's lock_timeout (500 ms) is below deadlock_timeout (${dt} ms)`);
    for (const [role, want] of [['authenticated', true], ['anon', false], ['service_role', false]]) {
      assert.equal((await rows('SELECT has_function_privilege($1, \'public.set_conversation_thread_alias_v1(uuid,text)\'::regprocedure, \'EXECUTE\') ok', [role]))[0].ok, want);
    }
    const [t] = await rows(`SELECT pg_get_userbyid(proowner) owner, prosecdef FROM pg_proc
                             WHERE oid = 'public.provision_session_semantic_clock_v1()'::regprocedure`);
    assert.deepEqual([t.owner, t.prosecdef], ['postgres', true]);
  });
  await report.section('T-DB-01c the name-evidence relations: postgres-owned, RLS on, no grant to any role, append-only, cascading', async () => {
    await owner();
    for (const rel of NAME_TABLES) {
      const [c] = await rows(`SELECT pg_get_userbyid(c.relowner) owner, c.relrowsecurity rls, c.relacl::text acl FROM pg_class c WHERE c.oid = $1::regclass`, [rel]);
      assert.deepEqual([c.owner, c.rls], ['postgres', true], `${rel}`);
      for (const role of CLIENT_ROLES) {
        for (const priv of ['SELECT', 'INSERT', 'UPDATE', 'DELETE']) {
          assert.equal((await rows('SELECT has_table_privilege($1, $2::regclass, $3) ok', [role, rel, priv]))[0].ok, false, `${rel}: no ${priv} for ${role}`);
        }
      }
      const fks = await rows(`SELECT confrelid::regclass::text parent, confdeltype FROM pg_constraint WHERE conrelid = $1::regclass AND contype = 'f' ORDER BY 1`, [rel]);
      assert.ok(fks.length >= 1 && fks.every((f) => f.confdeltype === 'c'), `${rel}: every foreign key cascades (the erasure removes it with its parent)`);
      const [{ n }] = await rows(`SELECT count(*)::int n FROM pg_trigger WHERE tgrelid = $1::regclass AND NOT tgisinternal
                                    AND tgfoid = 'public.reject_conversation_name_evidence_mutation_v1()'::regprocedure`, [rel]);
      assert.equal(n, 1, `${rel}: the append-only guard`);
    }
  });
  await report.section('T-DB-01d the five guards: exactly 0169\'s prefix, and nothing else', async () => {
    await owner();
    for (const fn of GUARDS) {
      const [{ src }] = await rows('SELECT prosrc src FROM pg_proc WHERE oid = $1::regprocedure', [fn]);
      assert.equal(src.split("current_setting('qandeel.account_erasure', true) = pg_catalog.txid_current()::text").length - 1, 1, `${fn}: one erasure exemption`);
      assert.ok(src.includes('account_erasure_private.erasure_authorized_v1()'), `${fn}: only the authorized erasure`);
      assert.ok(src.indexOf('qandeel.account_erasure') < src.indexOf('RAISE'), `${fn}: the exemption precedes the refusal`);
    }
    for (const fn of ['public.reject_public_publication_state_mutation_v1()', 'public.reject_replay_post_finalization_mutation_v1()']) {
      const [{ src }] = await rows('SELECT prosrc src FROM pg_proc WHERE oid = $1::regprocedure', [fn]);
      assert.equal(src.includes('qandeel.account_erasure'), false, `${fn} is NOT narrowed: a published or reconciled Replay stays outside the module`);
    }
  });
  await report.section('T-DB-01e the census carries exactly the nine edits; coverage stays uncovered for PUBLIC and REPLAY_OUTSIDE_PERSONAL', async () => {
    await owner();
    const [{ src }] = await rows("SELECT prosrc src FROM pg_proc WHERE oid = 'account_erasure_private.residue_classes_v1(uuid,uuid[])'::regprocedure");
    const n = (s) => src.split(s).length - 1;
    assert.equal(n('replay_bridge_experiences_v1(p_user)'), 2);
    assert.equal(n('replay_bridge_identity_v1(p_user)'), 2);
    assert.equal(n('replay_bridge_manifests_v1(p_user)'), 2);
    assert.equal(n('replay_erasable_packages_v1(p_user)'), 3);
    assert.equal(n('replay_reconciliation_commands c WHERE c.replay_id = r.id'), 1, 'the reconciliation probe is unchanged');
    assert.equal(n("m.source_class <> 'MY_WORLD'"), 1, 'the non-Personal source probe is unchanged');
    assert.equal(n('public.public_experience_publish_commands x WHERE x.actor_user_id = p_user)'), 1, 'the publish probe is unchanged');
    const cov = Object.fromEntries((await rows('SELECT residue_class, covered FROM account_erasure_private.residue_class_coverage')).map((r) => [r.residue_class, r.covered]));
    assert.deepEqual([cov.PUBLIC, cov.REPLAY_OUTSIDE_PERSONAL, cov.REPLAY], [false, false, true], 'no project-wide claim');
    const [{ mod }] = await rows("SELECT prosrc mod FROM pg_proc WHERE oid = 'account_erasure_private.erase_personal_replays_v1(uuid,uuid)'::regprocedure");
    assert.equal(mod.split('erase_replay_distribution_v1(p_deletion_id, p_user)').length - 1, 1, 'the Personal module calls the distribution module once');
    assert.ok(mod.indexOf('erase_replay_distribution_v1') < mod.indexOf('DELETE FROM'), '... before any of its own deletes');
    assert.equal(/replay_distribution_|replay_public_distribution/u.test(mod.replace('erase_replay_distribution_v1', '')), false,
      'the Personal module still names no distribution relation itself (0169)');
  });
  await report.section('T-DB-01f the bridge-exclusivity predicate names every relation the catalogue says can reference a Public experience', async () => {
    await owner();
    const refs = await rows(`SELECT DISTINCT conrelid::regclass::text child FROM pg_constraint
                              WHERE contype = 'f' AND confrelid::regclass::text IN ('public_experiences', 'public_experience_versions',
                                    'publication_package_manifest_versions', 'publication_package_manifest_items')`);
    const [{ src }] = await rows("SELECT prosrc src FROM pg_proc WHERE oid = 'account_erasure_private.replay_bridge_experiences_v1(uuid)'::regprocedure");
    const missing = refs.map((r) => r.child).filter((c) => !BRIDGE_DELETED.has(c))
      .filter((c) => !src.includes(`${c.includes('.') ? c : `public.${c}`} x`));
    assert.deepEqual(missing, [], 'every other referencing relation is checked before an experience counts as the bridge\'s alone');
    evidence.bridgeReferencingRelations = refs.length;
  });
  await report.section('T-DB-01g posture: both gates closed, the shared Public seam unchanged and closed, the Replay census 36', async () => {
    await owner();
    assert.equal((await rows('SELECT voice_private.capability_enabled_v1($1) open', [GATE]))[0].open, false, 'REPLAY_AUDIO_DISTRIBUTION closed');
    assert.equal((await rows(`SELECT count(*)::int n FROM replay_private.replay_launch_capability_states WHERE feature_flag_state = 'ENABLED'`))[0].n, 0,
      'PERSONAL_REPLAY opened by nothing');
    const [{ src }] = await rows('SELECT prosrc src FROM pg_proc WHERE oid = $1::regprocedure', [SEAMS.PUBLIC]);
    assert.ok(src.includes('NOT_EVALUATED') && !src.includes("'CLEARED'"), 'the shared Public seam: NOT_EVALUATED, never CLEARED (N-1-B)');
    const [{ n }] = await rows(`SELECT count(*)::int n FROM pg_class c JOIN pg_namespace s ON s.oid = c.relnamespace
                                 WHERE c.relkind = 'r' AND ((s.nspname = 'public' AND c.relname ~ '^replay') OR s.nspname = 'replay_private')`);
    assert.equal(n, 36);
    const [{ src: prq }] = await rows('SELECT prosrc src FROM pg_proc WHERE oid = $1::regprocedure', [SEAMS.PREREQUISITES]);
    assert.equal(/evaluated (?!inside)|SAFETY_EVALUATED|was evaluated/u.test(prq.replace('no evaluation claimed', '')), false, 'the basis claims no evaluation');
  });
}

// ------------------------------------------------------------------ behaviour (each scenario one rolled-back transaction)
async function verifyBehaviour(report) {
  const scenario = async (name, body) => {
    progress.scenario = name;
    progress.step = '';
    progress.errors = [];
    await owner();
    await q('BEGIN');
    try {
      if (!(await report.isolated(name, body))) for (const e of progress.errors) console.log(`0208 DIAG ${name.slice(0, 8)}: ${e}`);
    } finally {
      await q('ROLLBACK').catch(() => undefined);
    }
  };

  await scenario('T-DB-02a M-1 the creator\'s voice, ANDEEL\'s voice and analysis: prepared, the creator the sole approver', async () => {
    const r = await callReplay();
    await gate(true);
    await owner();
    const roles = await rows(`SELECT mi.personal_source_role role FROM public.replay_versions v
                                JOIN public.replay_selection_spec_items si ON si.selection_spec_version_id = v.selection_spec_version_id
                                JOIN public.replay_source_manifest_items mi ON mi.manifest_version_id = si.source_manifest_version_id
                                 AND mi.source_item_ordinal = si.source_item_ordinal WHERE v.id = $1 ORDER BY 1`, [r.version]);
    assert.deepEqual(roles.map((x) => x.role), ['ASSISTANT', 'USER'], 'the selection carries ANDEEL\'s reply and the person\'s own words');
    const [d] = await rows(`SELECT * FROM ${SEAMS.APPROVERS.replace('(uuid)', '($1)')}`, [r.version]);
    assert.deepEqual([d.source_authority_resolution, d.analytical_authority_resolution, d.authority_requirement_state, d.required_approvers, d.required_approver_count],
      ['RESOLVED_EXACT_HUMAN_REQUIREMENT', 'RESOLVED_EXACT_HUMAN_REQUIREMENT', 'RESOLVED_EXACT_HUMAN_REQUIREMENT', [r.user], 1],
      'D-1: exactly the creator, no ANDEEL approval and nobody else');
    assert.deepEqual(Object.values(await hint(r)), [true, true, true], 'the hint offers «إنشاء فيديو» for ANDEEL material (it hid it before 0208)');
    const made = await prepare(r, 'DOWNLOAD');
    assert.equal(made.outcome, 'PREPARED');
    await owner();
    const approvers = await rows('SELECT approver_user_id a FROM public.replay_distribution_required_approvers WHERE distribution_package_version_id = $1', [made.package_id]);
    assert.deepEqual(approvers.map((x) => x.a), [r.user], 'one required approver: the creator');
    const approvals = await rows('SELECT approver_user_id a FROM public.replay_distribution_approvals WHERE distribution_package_version_id = $1', [made.package_id]);
    assert.deepEqual(approvals.map((x) => x.a), [r.user], 'one approval, the creator\'s own press; no extra acknowledgement');
    const [z] = await rows('SELECT distribution_state, effective_approval_count FROM public.replay_distribution_authorizations WHERE distribution_package_version_id = $1', [made.package_id]);
    assert.deepEqual([z.distribution_state, Number(z.effective_approval_count)], ['AUTHORIZED_FOR_DELIVERY', 1]);
  });

  await scenario('T-DB-02b M-1 refusals kept: another person\'s unit, a unit of another Session, a role mismatch, another Session in the item', async () => {
    const r = await callReplay();
    const B = await human();
    const sb = await newSession(B);
    const [bUnit] = await conversation(B, sb, withTail([{ role: 'USER', units: 1 }]));
    const other = await newSession(r.user);
    const [otherUnit] = await conversation(r.user, other, withTail([{ role: 'USER', units: 1 }]));
    await gate(true);
    await owner();
    const [{ manifest }] = await rows('SELECT source_manifest_version_id manifest FROM public.replay_versions WHERE id = $1', [r.version]);
    const surgery = async (set, values) => replica(() => q(`UPDATE public.replay_source_manifest_items SET ${set}
                                                             WHERE manifest_version_id = $1 AND source_item_ordinal = 1`, [manifest, ...values]));
    const refused = async (label) => {
      await rejected(() => rows(`SELECT * FROM ${SEAMS.APPROVERS.replace('(uuid)', '($1)')}`, [r.version]), ['55000'], /SOURCE_AUTHORITY_UNRESOLVED/u);
      assert.deepEqual(Object.values(await hint(r)), [false, false, false], `${label}: the hint offers nothing`);
      assert.equal((await prepare(r, 'DOWNLOAD')).outcome, 'NOT_AVAILABLE_NOW', `${label}: nothing prepared`);
    };
    const [{ unit, role }] = await rows('SELECT personal_conversation_unit_id unit, personal_source_role role FROM public.replay_source_manifest_items WHERE manifest_version_id = $1 AND source_item_ordinal = 1', [manifest]);
    await q('SAVEPOINT m1');
    await surgery('personal_conversation_unit_id = $2', [bUnit.id]);
    await refused('another person\'s unit');
    await q('ROLLBACK TO SAVEPOINT m1');
    await surgery('personal_conversation_unit_id = $2', [otherUnit.id]);
    await refused('the creator\'s unit of another Session');
    await q('ROLLBACK TO SAVEPOINT m1');
    await surgery('personal_source_role = $2', [role === 'USER' ? 'ASSISTANT' : 'USER']);
    await refused('a role the unit does not have');
    await q('ROLLBACK TO SAVEPOINT m1');
    await surgery('personal_session_id = $2', [other]);
    await refused('an item of another Session than the manifest\'s');
    await q('ROLLBACK TO SAVEPOINT m1');
    assert.ok(unit, 'restored');
    assert.deepEqual(Object.values(await hint(r)), [true, true, true], 'the untouched Replay is offered');
    // A MY_WORLD item with no unit or no role cannot exist (0100's shape CHECK): the refusal for those is structural.
    await rejected(async () => {
      await q("SET LOCAL session_replication_role = 'replica'");
      await q(`UPDATE public.replay_source_manifest_items SET personal_conversation_unit_id = NULL
               WHERE manifest_version_id = $1 AND source_item_ordinal = 1`, [manifest]);
    }, ['23514']);
  });

  await scenario('T-DB-03 M-2a the analytical seam: the creator alone for a wholly-own projection; everything else UNRESOLVED', async () => {
    const r = await callReplay();
    await owner();
    const [{ p }] = await rows('SELECT analytical_projection_version_id p FROM public.replay_versions WHERE id = $1', [r.version]);
    const seam = async (id) => (await rows(`SELECT * FROM ${SEAMS.ANALYTICAL.replace('(uuid)', '($1)')}`, [id]))[0];
    const own = await seam(p);
    assert.deepEqual([own.resolution_state, own.required_approvers], ['RESOLVED_EXACT_HUMAN_REQUIREMENT', [r.user]]);
    assert.match(own.resolution_basis, /D-2/u);
    assert.equal((await seam(randomUUID())).resolution_state, 'UNRESOLVED_ADDITIONAL_HUMAN_REQUIREMENT', 'an unknown projection');
    await rejected(() => seam(null), ['22023']);
    const B = await human();
    await q('SAVEPOINT a1');
    await replica(() => q('UPDATE public.replays SET created_by_user_id = $2 WHERE id = $1', [r.replay, B]));
    const foreign = await seam(p);
    assert.deepEqual([foreign.resolution_state, foreign.required_approvers], ['UNRESOLVED_ADDITIONAL_HUMAN_REQUIREMENT', null],
      'a Replay whose creator is not the source\'s owner');
    await q('ROLLBACK TO SAVEPOINT a1');
    await replica(() => q('UPDATE public.conversation_sessions SET user_id = $2 WHERE id = $1', [r.session, B]));
    assert.equal((await seam(p)).resolution_state, 'UNRESOLVED_ADDITIONAL_HUMAN_REQUIREMENT', 'a Session that is not the owner\'s');
    await q('ROLLBACK TO SAVEPOINT a1');
  });

  await scenario('T-DB-04 M-2b the prerequisite seam: the two real gates, the entitlement, the Q-2 basis; each dimension refuses alone', async () => {
    const r = await noteReplay();
    await gate(true);
    const d = await distributed(r, { share: true, publishPackage: true });
    await owner();
    const seam = async (pkg, action) => (await rows(`SELECT * FROM public.resolve_replay_distribution_prerequisites_v1($1, $2)`, [pkg, action]))[0];
    const row = (x) => [x.clearance, x.safety_state, x.moderation_state, x.entitlement_state, x.feature_state, x.launch_state];
    const ok = await seam(d.download, 'DOWNLOAD');
    assert.deepEqual(row(ok), ['CLEARED', 'SAFETY_ALLOW', 'MODERATION_ALLOW', 'ENTITLED', 'FEATURE_ENABLED', 'LAUNCH_CLEARED']);
    assert.match(ok.clearance_basis, /Q-2, no evaluation claimed/u);
    assert.ok(ok.clearance_basis.length <= 240, '0104\'s 240 characters');
    const sh = await seam(d.share, 'SHARE_EXTERNALLY');
    assert.equal(sh.clearance, 'CLEARED');
    assert.match(sh.clearance_basis, /Q-2/u);
    const pb = await seam(d.publish, 'PUBLISH_TO_PUBLIC_WORLD');
    assert.equal(pb.clearance, 'CLEARED');
    assert.match(pb.clearance_basis, /shared Public publication seam, in the same commit \(N-1-B\)/u);
    assert.doesNotMatch(pb.clearance_basis, /Q-2/u);
    // The destination is the package's own.
    assert.deepEqual(row(await seam(d.download, 'SHARE_EXTERNALLY')).slice(0, 4), ['REFUSED', 'SAFETY_ALLOW', 'MODERATION_ALLOW', 'NOT_ENTITLED']);
    assert.deepEqual(row(await seam(randomUUID(), 'DOWNLOAD')).slice(0, 4), ['REFUSED', 'SAFETY_ALLOW', 'MODERATION_ALLOW', 'NOT_ENTITLED']);
    await rejected(() => seam(null, 'DOWNLOAD'), ['22023']);
    await rejected(() => seam(d.download, null), ['22023']);
    // Each gate alone.
    await q('SAVEPOINT g');
    await gate(false);
    assert.deepEqual(row(await seam(d.download, 'DOWNLOAD')), ['REFUSED', 'SAFETY_ALLOW', 'MODERATION_ALLOW', 'ENTITLED', 'FEATURE_DISABLED', 'LAUNCH_NOT_CLEARED']);
    assert.match((await seam(d.download, 'DOWNLOAD')).clearance_basis, /not open/u);
    await q('ROLLBACK TO SAVEPOINT g');
    await gate(true, false);
    assert.deepEqual(row(await seam(d.download, 'DOWNLOAD')).slice(4), ['FEATURE_ENABLED', 'LAUNCH_NOT_CLEARED'], 'REPLAY_AUDIO_DISTRIBUTION launch unsatisfied');
    assert.equal((await seam(d.download, 'DOWNLOAD')).clearance, 'REFUSED');
    await q('ROLLBACK TO SAVEPOINT g');
    await personalGate(false);
    assert.deepEqual(row(await seam(d.download, 'DOWNLOAD')).slice(4), ['FEATURE_DISABLED', 'LAUNCH_NOT_CLEARED'], 'PERSONAL_REPLAY closed');
    await q('ROLLBACK TO SAVEPOINT g');
    await personalGate(true, false);
    assert.deepEqual(row(await seam(d.download, 'DOWNLOAD')).slice(4), ['FEATURE_ENABLED', 'LAUNCH_NOT_CLEARED'], 'PERSONAL_REPLAY launch unsatisfied');
    await q('ROLLBACK TO SAVEPOINT g');
    // The individual entitlement: the Replay finalized under the PERSONAL_REPLAY gate.
    await replica(() => q("DELETE FROM replay_private.personal_replay_launch_evidence WHERE replay_id = $1 AND command_kind = 'FINALIZE'", [r.replay]));
    assert.deepEqual(row(await seam(d.download, 'DOWNLOAD')).slice(3), ['NOT_ENTITLED', 'FEATURE_ENABLED', 'LAUNCH_CLEARED'], 'no finalization evidence: not entitled');
    await q('ROLLBACK TO SAVEPOINT g');
    // Service availability and entitlement are separate: closing a gate leaves the entitlement as it is, and the reverse.
    assert.equal((await seam(d.download, 'DOWNLOAD')).clearance, 'CLEARED');
  });

  await scenario('T-DB-05 M-2c the hint v2: truthful; reading writes nothing; a stranger is offered nothing', async () => {
    const r = await noteReplay();
    const h0 = await hint2(r);
    assert.deepEqual(Object.values(h0), [false, false, 'NOT_AVAILABLE'], 'a closed gate');
    await gate(true);
    await owner();
    const [{ n: before }] = await rows('SELECT (SELECT count(*) FROM public.public_experiences) + (SELECT count(*) FROM public.replay_distribution_package_versions) + (SELECT count(*) FROM public.public_identities) n');
    const h = await hint2(r);
    assert.deepEqual(Object.values(h), [true, true, 'PUBLIC_PUBLICATION_NOT_OPEN'], 'create and share now; Public publication is not open (N-1-B)');
    assert.deepEqual(Object.values(await hint(r)), [true, true, true], 'v1 unchanged: the server path to the gate (N-1-B proof)');
    await owner();
    const [{ n: after }] = await rows('SELECT (SELECT count(*) FROM public.public_experiences) + (SELECT count(*) FROM public.replay_distribution_package_versions) + (SELECT count(*) FROM public.public_identities) n');
    assert.equal(Number(after), Number(before), 'reading the hint creates nothing - no Public row on the normal path');
    const B = await human();
    assert.deepEqual(Object.values(await hint2(r, B)), [false, false, 'NOT_AVAILABLE'], 'a stranger');
    const q2 = await callReplay(r.user);
    assert.deepEqual(Object.values(await hint2(q2)), [true, true, 'PUBLIC_PUBLICATION_NOT_OPEN'], 'ANDEEL material too (D-1)');
    await rejected(() => rt.call(null, G.READ2, [r.replay, r.version]), ['42501']);
    evidence.publishStateNow = h.publish_state;
  });

  await scenario('T-DB-06 N-1-B the real path to the closed Public gate: one export for save, share and publish; refused at the gate; rolled back; cleaned', async () => {
    const r = await noteReplay();
    await gate(true);
    const d = await distributed(r);
    // One file for all three destinations: the same export set, each destination its own package.
    const dest = (await destinations(r.user, d.set)).map((x) => [x.destination_action, x.package_id, x.destination_state]).sort();
    assert.deepEqual(dest, [['DOWNLOAD', d.download, 'AUTHORIZED'], ['PUBLISH_TO_PUBLIC_WORLD', d.publish, 'PUBLISHABLE'], ['SHARE_EXTERNALLY', d.share, 'AUTHORIZED']].sort(),
      'save, share and publish name the one working copy');
    assert.equal((await check(r.user, d.set, d.download)).allowed, true);
    assert.equal((await check(r.user, d.set, d.share)).allowed, true);
    const e = await experienceOf(d.publish);
    await owner();
    assert.equal((await rows('SELECT current_lifecycle l FROM public.public_experiences WHERE id = $1', [e]))[0].l, 'READY_FOR_REVIEW');
    // The upload of that same set, verified and attached to the PUBLISH package.
    const b = await begin(r.user, d.publish, d.set);
    const [a] = await start(r.user, b.upload_id);
    assert.equal(await finish(a.attempt_id, 'VERIFIED'), 'VERIFIED');
    assert.equal((await commit(r.user, b.upload_id)).outcome, 'COMMITTED');
    await owner();
    const [m] = await rows('SELECT id, media_state, storage_key FROM voice_private.public_media_objects WHERE package_id = $1', [d.publish]);
    assert.equal(m.media_state, 'ATTACHED');
    // Publishing reaches the shared Public seam, is refused there, and the whole subtransaction rolls back.
    const cmd = randomUUID();
    const refused = await publish(r.user, d.publish, cmd);
    assert.deepEqual([refused.outcome, refused.package_id], ['NOT_AVAILABLE_NOW', d.publish], 'the correct refusal at the closed Public gate');
    await owner();
    const left = await rows(`SELECT
        (SELECT count(*) FROM public.replay_distribution_authorizations WHERE distribution_package_version_id = $1)::int z,
        (SELECT count(*) FROM public.replay_distribution_authorization_commands WHERE id = $2 OR distribution_package_version_id = $1)::int zc,
        (SELECT count(*) FROM public.public_experience_publication_state WHERE experience_id = $3)::int ps,
        (SELECT count(*) FROM public.public_experience_publish_commands WHERE experience_id = $3)::int pc,
        (SELECT current_lifecycle FROM public.public_experiences WHERE id = $3) l`, [d.publish, cmd, e]);
    assert.deepEqual(Object.values(left[0]), [0, 0, 0, 0, 'READY_FOR_REVIEW'], 'nothing of the refused publication survives the rollback');
    const [{ ref }] = await rows('SELECT audience_safe_reference ref FROM public.replay_distribution_export_descriptors WHERE distribution_package_version_id = $1', [d.publish]);
    assert.deepEqual(await tm('SELECT * FROM public.server_resolve_public_media_v1($1, $2)', [ref, await human()]), [], 'nobody is served an unpublished video');
    // The owner's withdrawal ends it: the media withdrawn, its key due now; the erasure claim reaches it.
    const off = await unpublish(r.user, d.publish);
    assert.equal(off.package_id, d.publish);
    await owner();
    const [m2] = await rows('SELECT media_state, withdrawal_reason FROM voice_private.public_media_objects WHERE id = $1', [m.id]);
    assert.deepEqual([m2.media_state, m2.withdrawal_reason], ['WITHDRAWN', 'OWNER']);
    const k = await ledger(m.storage_key);
    assert.ok(k && await dueNow(k.storage_key), 'the key is due now (the storage DELETE → HEAD 404 is the API proof\'s)');
    const claimed = await tm('SELECT * FROM public.server_claim_public_media_erasures_v1(100, 0)');
    assert.ok(claimed.some((c) => c.storage_key === m.storage_key), 'the erasure worker claims it');
    // Saving and sharing are untouched.
    assert.equal((await check(r.user, d.set, d.download)).allowed, true);
    evidence.publishToGate = { refusal: refused.outcome, rolledBack: true };
  });

  await scenario('T-DB-07a M-3 the resolver: NONE before, the grounding wording once established, an alias only on positive evidence', async () => {
    const A = await human();
    const s1 = await newSession(A);
    const units = await conversation(A, s1, [{ role: 'USER', units: 1 }, { role: 'ASSISTANT', units: 1 }, { role: 'USER', units: 1 }]);
    const thread = await seedThread(A, s1, units[1].id, 2, 'the garden');
    assert.deepEqual(Object.values(await nameAt(A, thread, s1, 1)), [null, 'NONE', 'NONE'], 'no name before the Thread exists');
    assert.deepEqual(Object.values(await nameAt(A, thread, s1, 2)), ['the garden', 'GROUNDING_WORDING', 'GROUNDING_RESOLUTION']);
    // Renamed while the Session stands at 3: never shown at 3 or before (no early name), shown from 4.
    const set = await alias(A, thread, '  my   garden  ');
    assert.equal(set.alias, 'my garden', 'the alias is normalised as before');
    await owner();
    const [bound] = await rows(`SELECT b.known_after_sp FROM public.conversation_thread_alias_session_bounds b JOIN public.conversation_thread_aliases a ON a.id = b.alias_id
                                 WHERE a.thread_id = $1 AND b.session_id = $2`, [thread, s1]);
    assert.equal(bound.known_after_sp, 3);
    assert.equal((await nameAt(A, thread, s1, 3)).name_text, 'the garden', 'no early name');
    await conversation(A, s1, [{ role: 'ASSISTANT', units: 1 }]);
    assert.deepEqual(Object.values(await nameAt(A, thread, s1, 4)), ['my garden', 'USER_ALIAS', 'BOUND']);
    // A Session created after the alias: its baseline covers it from its first position.
    const s2 = await newSession(A);
    assert.deepEqual(Object.values(await nameAt(A, thread, s2, 1)), ['my garden', 'USER_ALIAS', 'BASELINE']);
    await owner();
    assert.equal((await rows('SELECT count(*)::int n FROM public.conversation_thread_alias_session_bounds WHERE session_id = $1', [s2]))[0].n, 0,
      'exactly one piece of evidence: the baseline, no bound');
    // A Session with no position yet at the rename: bound NULL, shown from its first position.
    const s3 = await newSession(A);
    await alias(A, thread, 'garden two');
    assert.deepEqual(Object.values(await nameAt(A, thread, s3, 1)), ['garden two', 'USER_ALIAS', 'BOUND']);
    assert.equal((await nameAt(A, thread, s1, 4)).name_text, 'my garden', 'the past of s1 is unchanged by the later rename');
    // A missing row is never evidence: an alias written without its bound (as before 0208) is never shown.
    await owner();
    await q('INSERT INTO public.conversation_thread_aliases (thread_id, user_id, alias) VALUES ($1, $2, $3)', [thread, A, 'no evidence']);
    assert.notEqual((await nameAt(A, thread, s1, 4)).name_text, 'no evidence');
    assert.notEqual((await nameAt(A, thread, s3, 1)).name_text, 'no evidence');
    // Isolation: another person's view of the Thread is NONE; their rename is FORBIDDEN with no existence oracle.
    const B = await human();
    assert.deepEqual(Object.values(await nameAt(B, thread, s1, 4)), [null, 'NONE', 'NONE']);
    await rejected(() => alias(B, thread, 'mine'), ['42501'], /FORBIDDEN/u);
    await rejected(() => alias(B, randomUUID(), 'mine'), ['42501'], /FORBIDDEN/u);
    await rejected(() => alias(A, thread, 'x'.repeat(61)), ['22023'], /INVALID_ALIAS/u);
    await rejected(() => nameAt(A, thread, s1, 0), ['22023']);
  });

  await scenario('T-DB-07b M-3 the evidence is append-only, sealed and erased with its parents; REPEATABLE READ is refused', async () => {
    const A = await human();
    const s1 = await newSession(A);
    const units = await conversation(A, s1, [{ role: 'USER', units: 1 }, { role: 'ASSISTANT', units: 1 }]);
    const thread = await seedThread(A, s1, units[0].id, 1, 'cats');
    await alias(A, thread, 'cats and dogs');
    await owner();
    await rejected(() => q('UPDATE public.conversation_thread_alias_session_bounds SET known_after_sp = 1 WHERE user_id = $1', [A]), ['55000']);
    await rejected(() => q('UPDATE public.conversation_session_alias_baselines SET alias_high_water = 1 WHERE user_id = $1', [A]), ['55000']);
    for (const role of ['authenticated', 'service_role', 'anon']) {
      await rejected(async () => { await asRole(role, A); await q('SELECT * FROM public.conversation_thread_alias_session_bounds'); }, ['42501']);
      await rejected(async () => { await asRole(role, A); await q('SELECT * FROM public.conversation_session_alias_baselines'); }, ['42501']);
      await rejected(async () => { await asRole(role, A); await q('SELECT * FROM replay_private.resolve_thread_name_at_v1($1, $2, $3, 1)', [A, thread, s1]); }, ['42501']);
    }
    await owner();
    // The isolation refusal needs a transaction that STARTS at REPEATABLE READ: a separate connection.
    const c = new pg.Client({ connectionString: process.env.DATABASE_URL });
    await c.connect();
    try {
      // Committed data is not visible to c (this scenario is uncommitted): c renames an unknown Thread, refused before the level check.
      await c.query('BEGIN ISOLATION LEVEL REPEATABLE READ');
      await c.query("SELECT set_config('request.jwt.claims', $1, true)", [JSON.stringify({ sub: A, role: 'authenticated' })]);
      await c.query('SET LOCAL ROLE authenticated');
      const error = await c.query('SELECT public.set_conversation_thread_alias_v1($1, $2)', [thread, 'x']).then(() => null, (e) => e);
      await c.query('ROLLBACK');
      assert.ok(error && ['42501', '25000'].includes(error.code), `a REPEATABLE READ rename is refused (${error?.code})`);
    } finally { await c.end(); }
  });

  await scenario('T-DB-07c M-3 read v2 over a COVERED conversation: absent before, the wording, the Arabic alias after; v1 unchanged; the past never moves', async () => {
    const A = await human();
    const conv = await rt.provisionConversation(A, { turns: 2, unitsPerTurn: 1 });
    await owner();
    const [{ baseline }] = await rows('SELECT baseline_world_version::bigint baseline FROM public.session_historical_baselines WHERE session_id = $1', [conv.session]);
    const thread = await coveredThread(A, conv.session, conv.units[1], 'the garden', Number(baseline) + 1);
    // Renamed while the conversation stands at 2 (in Arabic): known after 2.
    await alias(A, thread, 'حديقتي الصغيرة');
    for (let i = 0; i < 3; i += 1) await rt.commitMessage(A, conv);
    await rt.setGate();
    const r = await rt.bringTo(A, conv, 'FINALIZED', { first: 1, last: 4 });
    const read = async (ordinal, user = A) => (await rt.call(user, G.MOMENT2, [r.replay, r.version, ordinal]))[0];
    const seen = [];
    for (let ordinal = 1; ordinal <= 4; ordinal += 1) {
      const v1 = (await rt.call(A, 'public.read_my_replay_moment_analysis_v1(uuid,uuid,integer)', [r.replay, r.version, ordinal]))[0];
      const v2 = await read(ordinal);
      assert.equal(v2.outcome, 'AVAILABLE', `moment ${ordinal} is AVAILABLE`);
      assert.deepEqual([v2.outcome, v2.selected_ordinal, v2.tc, v2.analysis], [v1.outcome, v1.selected_ordinal, v1.tc, v1.analysis],
        'v2 carries the digest-verified v1 answer byte for byte');
      assert.deepEqual(v2.thread_names.map((n) => n.threadId), (v1.analysis.threads ?? []).map((t) => t.id), 'one name per analysis Thread, in order');
      for (const n of v2.thread_names) {
        assert.deepEqual(Object.keys(n).sort(), ['name', 'threadId'], 'no origin, no evidence class on the wire');
        assert.deepEqual(Object.keys(n.name).sort(), ['source', 'text']);
      }
      seen.push([v2.tc, v2.thread_names.map((n) => [n.name.text, n.name.source])]);
    }
    assert.deepEqual(seen, [
      [1, []],
      [2, [['the garden', 'GROUNDING_WORDING']]],
      [3, [['حديقتي الصغيرة', 'USER_ALIAS']]],
      [4, [['حديقتي الصغيرة', 'USER_ALIAS']]],
    ], 'absent before the Thread, its wording when established, the alias only after it was set; Arabic byte for byte');
    // A rename after the conversation: every moment of this Replay keeps its names.
    await alias(A, thread, 'a later name');
    for (let ordinal = 1; ordinal <= 4; ordinal += 1) {
      assert.deepEqual((await read(ordinal)).thread_names.map((n) => [n.name.text, n.name.source]), seen[ordinal - 1][1],
        `moment ${ordinal}: a rename after the call never changes an old Replay`);
    }
    const B = await human();
    const stranger = await rt.call(B, G.MOMENT2, [r.replay, r.version, 3]);
    assert.ok(stranger.every((x) => x.outcome !== 'AVAILABLE' && x.thread_names === null), 'a stranger reads no names');
    evidence.momentV2 = seen;
  });

  await scenario('T-DB-10a M-4 erasure: save, share, upload running, publish prepared, an identity exclusive to Replay - ERASED, nothing left', async () => {
    const r = await noteReplay();
    await gate(true);
    const d = await distributed(r);
    assert.ok(await deliveryEvidence(r.user, d.download, 'SAVED_TO_DEVICE'), 'saved to the phone');
    assert.ok(await deliveryEvidence(r.user, d.share, 'SHARE_COMPLETED'), 'shared from the phone');
    const b = await begin(r.user, d.publish, d.set);
    const [a] = await start(r.user, b.upload_id);
    const e = await experienceOf(d.publish);
    await owner();
    const [{ ref }] = await rows('SELECT public_identity_ref ref FROM public.public_identities WHERE user_id = $1', [r.user]);
    assert.ok(ref, 'the bridge provisioned the creator\'s Public Identity');
    assert.deepEqual(await rows('SELECT account_erasure_private.replay_bridge_identity_v1($1) i', [r.user]), [{ i: ref }], 'it is the bridge\'s alone');
    assert.deepEqual((await rows('SELECT account_erasure_private.replay_bridge_experiences_v1($1) e', [r.user]))[0].e, [e]);
    const done = await erase(r.user);
    assert.equal(done.outcome, 'ERASED', `no BLOCKED from in-scope Replay data (${JSON.stringify(done.classes)})`);
    assert.deepEqual(NOTHING(await footprint(r.user)), [], 'nothing of the account is left');
    await owner();
    assert.equal((await rows('SELECT count(*)::int n FROM public.public_experiences WHERE id = $1', [e]))[0].n, 0, 'the bridge\'s experience is gone');
    assert.equal((await rows('SELECT count(*)::int n FROM public.public_identities WHERE public_identity_ref = $1', [ref]))[0].n, 0, 'the bridge\'s identity is gone');
    const k = await ledger(a.storage_key);
    assert.ok(k && await dueNow(k.storage_key), 'the running attempt\'s key is due now: no orphan file');
  });

  await scenario('T-DB-10b M-4 erasure: upload stopped, publish refused at the gate (attached) - ERASED; every key due; no orphan', async () => {
    const r = await noteReplay();
    await gate(true);
    const d = await distributed(r);
    const b1 = await begin(r.user, d.publish, d.set);
    const [a1] = await start(r.user, b1.upload_id);
    assert.equal(await finish(a1.attempt_id, 'INTERRUPTED'), 'RESERVED', 'the stopped attempt ends; the reservation stands');
    const [a2] = await start(r.user, b1.upload_id);
    assert.equal(await finish(a2.attempt_id, 'VERIFIED'), 'VERIFIED');
    assert.equal((await commit(r.user, b1.upload_id)).outcome, 'COMMITTED');
    assert.equal((await publish(r.user, d.publish)).outcome, 'NOT_AVAILABLE_NOW', 'refused at the closed Public gate');
    const done = await erase(r.user);
    assert.equal(done.outcome, 'ERASED', JSON.stringify(done.classes));
    assert.deepEqual(NOTHING(await footprint(r.user)), []);
    for (const key of [a1.storage_key, a2.storage_key]) {
      const k = await ledger(key);
      assert.ok(k && await dueNow(k.storage_key), 'every key the account held is due now');
    }
  });

  await scenario('T-DB-10c M-4 an identity also used independently is kept: BLOCKED for PUBLIC alone, nothing deleted', async () => {
    const r = await noteReplay();
    await rt.actAs(r.user);
    await rt.ensureIdentity(randomUUID(), randomUUID(), 'PSEUDONYM', 'my own public name');
    await owner();
    await gate(true);
    const d = await distributed(r);
    await owner();
    assert.equal((await rows('SELECT account_erasure_private.replay_bridge_identity_v1($1) i', [r.user]))[0].i, null,
      'an identity the person established on their own is never the bridge\'s');
    assert.equal((await rows('SELECT cardinality(account_erasure_private.replay_bridge_experiences_v1($1)) n', [r.user]))[0].n, 1,
      'the bridge\'s own experience is still recognised');
    const [{ c }] = await rows('SELECT account_erasure_private.residue_classes_v1($1, ARRAY[]::uuid[]) c', [r.user]);
    assert.deepEqual([...new Set(c)].sort(), ['PUBLIC', 'REPLAY'], `the independent identity and the covered Replay - nothing outside Personal (${c})`);
    const before = await footprint(r.user);
    const done = await erase(r.user);
    assert.equal(done.outcome, 'BLOCKED');
    assert.deepEqual(done.classes, ['PUBLIC'], 'BLOCKED by the independent Public data alone, never by in-scope Replay data');
    assert.deepEqual(await footprint(r.user), before, 'nothing was deleted');
    assert.ok(d.publish);
  });

  await scenario('T-DB-10d M-4 an independent Public experience is never the bridge\'s; a foreign or published artifact stays outside', async () => {
    const r = await noteReplay();
    await rt.actAs(r.user);
    await rt.ensureIdentity(randomUUID(), randomUUID(), 'PSEUDONYM', 'writer');
    // The person's own draft, through the one public entry the person holds (0143); a refusal fails the scenario.
    const [own] = await rows('SELECT * FROM public.start_own_public_experience_draft_v1($1)', [randomUUID()]);
    assert.ok(own?.experience_id, `the person's own Public draft exists (${own?.outcome})`);
    await owner();
    await gate(true);
    await distributed(r);
    const bridge = (await rows('SELECT account_erasure_private.replay_bridge_experiences_v1($1) e', [r.user]))[0].e;
    assert.equal(bridge.includes(own?.experience_id), false, 'the person\'s own draft is not the bridge\'s');
    assert.equal(bridge.length, 1);
    // A PUBLISH package whose artifact names an experience the bridge did not draft (fixture surgery, as verify-0207):
    // the package is not erasable and the census keeps REPLAY_OUTSIDE_PERSONAL.
    const id = randomUUID();
    await replica(async () => {
      await q(`INSERT INTO public.replay_distribution_package_versions (id, replay_id, replay_version_id, source_manifest_version_id,
                 source_class, destination_action, package_revision, authority_requirement_state, source_authority_resolution,
                 analytical_authority_resolution, required_approver_count, authority_request_fingerprint, sanitization_contract_id,
                 audience_safe_reference, created_at)
               SELECT $1, v.replay_id, v.id, v.source_manifest_version_id, 'MY_WORLD', 'PUBLISH_TO_PUBLIC_WORLD', 99,
                      'RESOLVED_NO_HUMAN_REQUIREMENT', 'RESOLVED_NO_HUMAN_REQUIREMENT', 'RESOLVED_NO_HUMAN_REQUIREMENT', 0, $3,
                      'QANDEEL_REPLAY_EXPORT_SANITIZATION_V1', $4, clock_timestamp()
                 FROM public.replay_versions v WHERE v.id = $2`, [id, r.version, DIGEST('f'), `rdx1_${randomUUID().replace(/-/gu, '')}`]);
      await q(`INSERT INTO public.replay_public_distribution_artifacts (package_item_id, public_manifest_version_id, public_experience_id,
                 public_body_form, public_source_class, distribution_package_version_id, destination_action, replay_version_id,
                 audience_safe_reference, created_at)
               SELECT gen_random_uuid(), gen_random_uuid(), gen_random_uuid(), 'RESERVED', 'REPLAY_ARTIFACT', p.id, p.destination_action,
                      p.replay_version_id, p.audience_safe_reference, clock_timestamp()
                 FROM public.replay_distribution_package_versions p WHERE p.id = $1`, [id]);
    });
    assert.equal((await rows('SELECT $2 = ANY (account_erasure_private.replay_erasable_packages_v1($1)) x', [r.user, id]))[0].x, false);
    const [{ c }] = await rows('SELECT account_erasure_private.residue_classes_v1($1, ARRAY[]::uuid[]) c', [r.user]);
    assert.ok(c.includes('REPLAY_OUTSIDE_PERSONAL') && c.includes('PUBLIC'), `kept outside the module: ${c}`);
    const done = await erase(r.user);
    assert.equal(done.outcome, 'BLOCKED');
    assert.ok(done.classes.includes('REPLAY_OUTSIDE_PERSONAL'));
    await owner();
    assert.equal((await rows('SELECT count(*)::int n FROM public.public_experiences WHERE id = $1', [own?.experience_id ?? randomUUID()]))[0].n, own ? 1 : 0,
      'nothing independent deleted');
  });

  await scenario('T-DB-11 isolation: another person\'s Replays, packages and Public draft are untouched by an erasure', async () => {
    const a = await noteReplay();
    const b = await noteReplay();
    await gate(true);
    await distributed(a);
    await distributed(b);
    const before = await footprint(b.user);
    const e = await experienceOf((await rows(`SELECT p.id FROM public.replay_distribution_package_versions p JOIN public.replays r ON r.id = p.replay_id
                                                WHERE r.created_by_user_id = $1 AND p.destination_action = 'PUBLISH_TO_PUBLIC_WORLD'`, [b.user]))[0].id);
    assert.equal((await erase(a.user)).outcome, 'ERASED');
    assert.deepEqual(await footprint(b.user), before, 'B is untouched');
    await owner();
    assert.equal((await rows('SELECT count(*)::int n FROM public.public_experiences WHERE id = $1', [e]))[0].n, 1);
    assert.equal((await prepare(b, 'DOWNLOAD')).outcome, 'ALREADY_PREPARED', 'B goes on');
  });
}

// ------------------------------------------------------------------ T-DB-08 / T-DB-09: real connections, committed data
const PROVENANCE = ['v1', 'v1', 'PROBE', 'probe', 'v1'];
function connections(n) {
  return Promise.all(Array.from({ length: n }, async () => {
    const c = new pg.Client({ connectionString: process.env.DATABASE_URL });
    await c.connect();
    await c.query("SET statement_timeout = '60s'");
    return c;
  }));
}
async function as(c, role, uid) {
  await c.query('RESET ROLE');
  await c.query("SELECT set_config('request.jwt.claims', $1, false)", [uid ? JSON.stringify({ sub: uid, role }) : '']);
  if (role !== 'postgres') await c.query(`SET ROLE ${role}`);
}
/** One real semantic commit (0065's writer: the clock FOR UPDATE first) of one USER unit; returns its SP and latency. */
async function semanticCommit(c, user, session) {
  await as(c, 'postgres');
  const turn = randomUUID();
  const content = `hello ${turn.slice(0, 8)}`;
  await c.query(`INSERT INTO public.conversation_turns (id, session_id, user_id, role, status, content)
                 VALUES ($1, $2, $3, 'USER', 'COMPLETED', $4)`, [turn, session, user, content]);
  const t0 = process.hrtime.bigint();
  const res = await c.query('SELECT * FROM public.commit_conversation_units_v1($1,$2,$3,$4,$5::jsonb,$6,$7,$8,$9,$10)',
    [session, user, turn, randomUUID(), JSON.stringify([{ unit_id: randomUUID(), span_start: 0, span_end: [...content].length }]), ...PROVENANCE]);
  return { sp: res.rows.at(-1).session_position, ms: ms(t0) };
}
async function createSessionAs(c, user) {
  await as(c, 'authenticated', user);
  const id = randomUUID();
  await c.query('SELECT * FROM public.create_conversation_session_v2($1, $2)', [id, `verify-0208-${id}`]);
  await as(c, 'postgres');
  return id;
}
/**
 * One rename on its own connection, in AUTOCOMMIT: the statement is its own transaction, so a refusal (55P03, or any
 * other) is rolled back by the server and never leaves the connection ABORTED (25P02). Proven on every call: the
 * connection is idle before it (the protocol's ReadyForQuery status 'I', not 'T' in a transaction or 'E' aborted); the
 * next statement on it (the role reset) runs after it, which an ABORTED connection would refuse with 25P02; and the
 * status read after that round trip (current, not the one before the refusal) is idle again. The refusal itself is then
 * re-thrown unchanged, so the caller sees every error code.
 */
async function renameAs(c, user, thread, text) {
  assert.equal(c.getTransactionStatus(), 'I', 'a rename runs in autocommit, outside any open transaction');
  await as(c, 'authenticated', user);
  const answer = await c.query('SELECT * FROM public.set_conversation_thread_alias_v1($1, $2)', [thread, text])
    .then((res) => ({ row: res.rows[0] }), (error) => ({ error }));
  await as(c, 'postgres');
  assert.equal(c.getTransactionStatus(), 'I', `the rename's own transaction ended (${answer.error?.code ?? 'committed'}); the connection is idle, never ABORTED`);
  if (answer.error !== undefined) throw answer.error;
  return answer.row;
}
/** The API's bounded retry for a rename that gave way (55P03). */
async function renameRetrying(c, user, thread, text, attempts = 20) {
  for (let i = 1; ; i += 1) {
    try { return { row: await renameAs(c, user, thread, text), attempts: i }; } catch (error) {
      if (error.code !== '55P03' || i >= attempts) throw error;
    }
  }
}
const sleep = (n) => new Promise((resolve) => { setTimeout(resolve, n); });
/** Exactly one evidence per (alias, Session) pair of the person: a covering baseline XOR a bound. */
async function evidenceInvariant(c, user) {
  await as(c, 'postgres');
  const res = await c.query(`SELECT a.id alias, s.session_id,
        EXISTS (SELECT 1 FROM public.conversation_session_alias_baselines b WHERE b.session_id = s.session_id AND b.alias_high_water >= a.id) base,
        EXISTS (SELECT 1 FROM public.conversation_thread_alias_session_bounds d WHERE d.alias_id = a.id AND d.session_id = s.session_id) bound
      FROM public.conversation_thread_aliases a JOIN public.session_semantic_clocks s ON s.user_id = a.user_id
     WHERE a.user_id = $1`, [user]);
  const bad = res.rows.filter((x) => x.base === x.bound);
  return { pairs: res.rows.length, bad };
}

async function verifyConcurrency(report) {
  const [main, c1, c2, c3, c4] = await connections(5);
  const humans = [];
  const seed = async () => {
    const A = randomUUID();
    humans.push(A);
    await as(main, 'postgres');
    await main.query('INSERT INTO auth.users(id) VALUES ($1)', [A]);
    return A;
  };
  const thread = async (A, session) => {
    const first = await semanticCommit(main, A, session);
    const unit = (await main.query('SELECT id FROM public.conversation_units WHERE session_id = $1 AND session_position = $2', [session, first.sp])).rows[0].id;
    const t = randomUUID();
    const focus = randomUUID();
    await main.query('BEGIN');
    await main.query("SET LOCAL session_replication_role = 'replica'");
    await main.query(`INSERT INTO public.conversation_emerging_focuses (id, user_id, session_id, grounding_handle_id, started_cu_id, started_sp,
                        started_event_sequence) VALUES ($1, $2, $3, gen_random_uuid(), $4, $5, 1)`, [focus, A, session, unit, first.sp]);
    await main.query(`INSERT INTO public.conversation_threads (id, user_id, grounding_emerging_focus_id, established_session_id, established_cu_id,
                        established_sp, established_event_sequence, establishment_path) VALUES ($1, $2, $3, $4, $5, $6, 2, 'TE-01')`,
    [t, A, focus, session, unit, first.sp]);
    await main.query('COMMIT');
    return t;
  };
  const resolve = async (A, t, s, sp) => {
    await as(main, 'postgres');
    return (await main.query('SELECT * FROM replay_private.resolve_thread_name_at_v1($1, $2, $3, $4)', [A, t, s, sp])).rows[0];
  };
  const waitingOn = async (c, kind) => {
    for (let i = 0; i < 50; i += 1) {
      const pid = c.processID;
      const res = await main.query('SELECT wait_event_type, wait_event FROM pg_stat_activity WHERE pid = $1', [pid]);
      if (res.rows[0]?.wait_event_type === 'Lock' && (!kind || res.rows[0].wait_event === kind)) return res.rows[0].wait_event;
      await sleep(20);
    }
    return null;
  };
  const sections = [];
  try {
    sections.push(await report.section('T-DB-08a a rename first, then a new Session and its first message: the baseline covers the alias from SP 1', async () => {
      const A = await seed();
      const s1 = await createSessionAs(main, A);
      const t = await thread(A, s1);
      await as(c1, 'authenticated', A);
      await c1.query('BEGIN');
      await c1.query('SELECT * FROM public.set_conversation_thread_alias_v1($1, $2)', [t, 'first name']);
      const creating = createSessionAs(c2, A);
      assert.equal(await waitingOn(c2, 'advisory'), 'advisory', 'the new Session waits on the person\'s naming lock');
      await c1.query('COMMIT');
      await as(c1, 'postgres');
      const s2 = await creating;
      const firstMessage = await semanticCommit(main, A, s2);
      assert.equal(firstMessage.sp, 1);
      assert.deepEqual(Object.values(await resolve(A, t, s2, 1)), ['first name', 'USER_ALIAS', 'BASELINE'], 'known before the Session began');
      const inv = await evidenceInvariant(main, A);
      assert.deepEqual(inv.bad, [], 'exactly one evidence per pair');
    }));
    sections.push(await report.section('T-DB-08b a new Session first, then a rename: the rename waits, then binds it; a held creation makes the rename give way (55P03)', async () => {
      const A = await seed();
      const s1 = await createSessionAs(main, A);
      const t = await thread(A, s1);
      await as(c1, 'authenticated', A);
      await c1.query('BEGIN');
      const s2 = randomUUID();
      await c1.query('SELECT * FROM public.create_conversation_session_v2($1, $2)', [s2, `verify-0208-${s2}`]);
      const renaming = renameAs(c2, A, t, 'second name');
      assert.equal(await waitingOn(c2, 'advisory'), 'advisory', 'the rename waits for the Session\'s creation');
      await sleep(100);
      await c1.query('COMMIT');
      await as(c1, 'postgres');
      await renaming;
      assert.deepEqual(Object.values(await resolve(A, t, s2, 1)), ['second name', 'USER_ALIAS', 'BOUND']);
      assert.deepEqual((await evidenceInvariant(main, A)).bad, []);
      // Held past the rename's own lock_timeout: the rename gives way, the Session is created.
      await as(c1, 'authenticated', A);
      await c1.query('BEGIN');
      const s3 = randomUUID();
      await c1.query('SELECT * FROM public.create_conversation_session_v2($1, $2)', [s3, `verify-0208-${s3}`]);
      const error = await renameAs(c2, A, t, 'third name').then(() => null, (e) => e);
      await c1.query('COMMIT');
      await as(c1, 'postgres');
      assert.equal(error?.code, '55P03', 'the rename gives way (lock_timeout), never the Session');
      assert.equal((await main.query('SELECT count(*)::int n FROM public.conversation_sessions WHERE id = $1', [s3])).rows[0].n, 1);
      assert.equal((await main.query("SELECT count(*)::int n FROM public.conversation_thread_aliases WHERE alias = 'third name' AND user_id = $1", [A])).rows[0].n, 0,
        'the refused rename wrote nothing');
    }));
    sections.push(await report.section('T-DB-08c a rename during a semantic commit waits for it: no early name; a commit during a rename waits and follows it', async () => {
      const A = await seed();
      const s1 = await createSessionAs(main, A);
      const t = await thread(A, s1);
      // (i) the commit holds the clock; the rename's FOR SHARE waits; the message being committed never shows the name.
      await as(c1, 'postgres');
      await c1.query('BEGIN');
      const turn = randomUUID();
      const content = 'a message in flight';
      await c1.query(`INSERT INTO public.conversation_turns (id, session_id, user_id, role, status, content) VALUES ($1, $2, $3, 'USER', 'COMPLETED', $4)`, [turn, s1, A, content]);
      const inflight = (await c1.query('SELECT * FROM public.commit_conversation_units_v1($1,$2,$3,$4,$5::jsonb,$6,$7,$8,$9,$10)',
        [s1, A, turn, randomUUID(), JSON.stringify([{ unit_id: randomUUID(), span_start: 0, span_end: content.length }]), ...PROVENANCE])).rows[0].session_position;
      const renaming = renameAs(c2, A, t, 'in flight');
      assert.ok(await waitingOn(c2), 'the rename waits for the commit in progress');
      await sleep(150);
      await c1.query('COMMIT');
      await renaming;
      assert.notEqual((await resolve(A, t, s1, inflight)).name_text, 'in flight', 'no early name: the message committed during the rename');
      const next = await semanticCommit(main, A, s1);
      assert.equal((await resolve(A, t, s1, next.sp)).name_text, 'in flight', 'shown from the next position');
      // (ii) the rename holds the person's clocks; the commit waits and lands after it, so it shows the name.
      await as(c2, 'authenticated', A);
      await c2.query('BEGIN');
      await c2.query('SELECT * FROM public.set_conversation_thread_alias_v1($1, $2)', [t, 'renamed first']);
      const t0 = process.hrtime.bigint();
      const committing = semanticCommit(c1, A, s1);
      assert.ok(await waitingOn(c1), 'the commit waits for the rename\'s FOR SHARE');
      await sleep(150);
      await c2.query('COMMIT');
      await as(c2, 'postgres');
      const landed = await committing;
      evidence.commitWaitBehindRenameMs = round(ms(t0));
      assert.equal((await resolve(A, t, s1, landed.sp)).name_text, 'renamed first', 'the rename preceded the message');
      assert.deepEqual((await evidenceInvariant(main, A)).bad, []);
    }));
    sections.push(await report.section('T-DB-08d concurrent renames and several active Sessions: serialised, every Session bound at its own position', async () => {
      const A = await seed();
      const sessions = [];
      for (let i = 0; i < 3; i += 1) sessions.push(await createSessionAs(main, A));
      const t = await thread(A, sessions[0]);
      for (let i = 0; i < 2; i += 1) await semanticCommit(main, A, sessions[1]);
      const results = await Promise.all([c1, c2, c3, c4].flatMap((c, k) => [0, 1, 2, 3, 4].map(async () => null).slice(0, 1).map(async () => {
        const out = [];
        for (let i = 0; i < 10; i += 1) out.push(await renameRetrying(c, A, t, `name ${k}-${i}`));
        return out;
      })));
      const all = results.flat();
      assert.equal(all.length, 40, 'every rename succeeded (retrying a 55P03 as the API does)');
      evidence.concurrentRenames = { renames: all.length, retried: all.filter((x) => x.attempts > 1).length, maxAttempts: Math.max(...all.map((x) => x.attempts)) };
      await as(main, 'postgres');
      const bounds = (await main.query(`SELECT b.session_id, b.known_after_sp, count(*)::int n FROM public.conversation_thread_alias_session_bounds b
                                          WHERE b.user_id = $1 GROUP BY 1, 2 ORDER BY 1`, [A])).rows;
      const clock = Object.fromEntries((await main.query('SELECT session_id, current_sp FROM public.session_semantic_clocks WHERE user_id = $1', [A])).rows.map((x) => [x.session_id, x.current_sp]));
      for (const b of bounds) assert.equal(b.known_after_sp, clock[b.session_id], 'each Session bound at its own position');
      assert.equal(bounds.reduce((n, b) => n + b.n, 0), 40 * 3, 'one bound per alias per Session');
      const newest = (await main.query('SELECT alias FROM public.conversation_thread_aliases WHERE user_id = $1 ORDER BY id DESC LIMIT 1', [A])).rows[0].alias;
      await semanticCommit(main, A, sessions[2]);
      const sp = (await main.query('SELECT current_sp FROM public.session_semantic_clocks WHERE session_id = $1', [sessions[2]])).rows[0].current_sp;
      assert.equal((await resolve(A, t, sessions[2], sp)).name_text, newest, 'the newest known alias');
      assert.deepEqual((await evidenceInvariant(main, A)).bad, []);
    }));
    sections.push(await report.section('T-DB-08e stress: writers in three Sessions, renames and new Sessions at once - zero deadlocks, zero writer failures, one evidence per pair', async () => {
      const A = await seed();
      const sessions = [];
      for (let i = 0; i < 3; i += 1) sessions.push(await createSessionAs(main, A));
      const t = await thread(A, sessions[0]);
      const until = Date.now() + 8000;
      const tally = { commits: 0, writerErrors: [], renames: 0, renameGaveWay: 0, sessions: 0, deadlocks: 0, other: [] };
      const loop = async (body) => { while (Date.now() < until) await body(); };
      const writer = (c, s) => loop(async () => {
        try { await semanticCommit(c, A, s); tally.commits += 1; } catch (e) { if (e.code === '40P01') tally.deadlocks += 1; tally.writerErrors.push(e.code); }
      });
      await Promise.all([
        writer(c1, sessions[0]), writer(c2, sessions[1]), writer(c3, sessions[2]),
        loop(async () => {
          try { await renameAs(c4, A, t, `stress ${tally.renames}`); tally.renames += 1; } catch (e) {
            if (e.code === '55P03') tally.renameGaveWay += 1; else if (e.code === '40P01') tally.deadlocks += 1; else tally.other.push(e.code);
          }
        }),
        loop(async () => { await createSessionAs(main, A); tally.sessions += 1; await sleep(50); }),
      ]);
      evidence.stress = { ...tally, writerErrors: tally.writerErrors.length, seconds: 8 };
      assert.equal(tally.deadlocks, 0, 'zero deadlocks');
      assert.deepEqual(tally.writerErrors, [], 'a conversation transaction never fails');
      assert.deepEqual(tally.other, [], 'a rename fails only by giving way');
      assert.ok(tally.renames > 0 && tally.commits > 0 && tally.sessions > 0, JSON.stringify(evidence.stress));
      const inv = await evidenceInvariant(main, A);
      evidence.stress.pairs = inv.pairs;
      assert.deepEqual(inv.bad, [], `exactly one evidence for each of ${inv.pairs} (alias, Session) pairs`);
    }));
    sections.push(await report.section('T-DB-08f another person never waits on a rename', async () => {
      const A = await seed();
      const B = await seed();
      const sa = await createSessionAs(main, A);
      const sb = await createSessionAs(main, B);
      const t = await thread(A, sa);
      await as(c1, 'authenticated', A);
      await c1.query('BEGIN');
      await c1.query('SELECT * FROM public.set_conversation_thread_alias_v1($1, $2)', [t, 'held']);
      const b1 = await semanticCommit(c2, B, sb);
      const b2 = await createSessionAs(c3, B);
      await c1.query('COMMIT');
      await as(c1, 'postgres');
      evidence.otherPersonCommitMs = round(b1.ms);
      assert.ok(b1.ms < 400 && b2, `B's commit (${round(b1.ms)} ms) and Session creation did not wait for A's held rename`);
    }));
    sections.push(await report.section('T-DB-09 performance: commit latency baseline vs during continuous renames; rename cost at 10, 100, 1000 Sessions', async () => {
      const A = await seed();
      const s = await createSessionAs(main, A);
      const t = await thread(A, s);
      const N = 60;
      const baseline = [];
      for (let i = 0; i < N; i += 1) baseline.push((await semanticCommit(c1, A, s)).ms);
      let stop = false;
      let renames = 0;
      let gaveWay = 0;
      const renamer = (async () => {
        while (!stop) {
          try { await renameAs(c2, A, t, `perf ${renames}`); renames += 1; } catch (e) { if (e.code === '55P03') gaveWay += 1; else throw e; }
        }
      })();
      const during = [];
      for (let i = 0; i < N; i += 1) during.push((await semanticCommit(c1, A, s)).ms);
      stop = true;
      await renamer;
      evidence.commitLatency = {
        runs: N,
        baseline: { p50: round(pct(baseline, 50)), p95: round(pct(baseline, 95)), max: round(Math.max(...baseline)) },
        duringRenames: { p50: round(pct(during, 50)), p95: round(pct(during, 95)), max: round(Math.max(...during)), renames, renameGaveWay: gaveWay },
      };
      console.log(`0208 T-DB-09 commit latency ms: ${JSON.stringify(evidence.commitLatency)}`);
      assert.ok(renames > 0, 'renames really ran during the commits');
      // Scaling: the rename writes one bound per Session of the person.
      const scaling = [];
      const C = await seed();
      const sc = await createSessionAs(main, C);
      const tc = await thread(C, sc);
      let have = 1;
      for (const target of [10, 100, 1000]) {
        await as(main, 'postgres');
        await main.query(`INSERT INTO public.conversation_sessions (id, user_id, status, channel)
                          SELECT gen_random_uuid(), $1, 'IDLE', 'TEXT' FROM generate_series(1, $2)`, [C, target - have]);
        have = target;
        const times = [];
        for (let i = 0; i < 7; i += 1) { const t0 = process.hrtime.bigint(); await renameAs(c3, C, tc, `scale ${target}-${i}`); times.push(ms(t0)); }
        const [{ n }] = (await main.query(`SELECT count(*)::int n FROM public.conversation_thread_alias_session_bounds b
                                             JOIN public.conversation_thread_aliases a ON a.id = b.alias_id WHERE a.alias = $1`, [`scale ${target}-6`])).rows;
        assert.equal(n, target, `one bound per Session at ${target}`);
        scaling.push({ sessions: target, p50: round(pct(times, 50)), max: round(Math.max(...times)) });
      }
      evidence.renameScaling = scaling;
      console.log(`0208 T-DB-09 rename scaling ms: ${JSON.stringify(scaling)}`);
      assert.ok(scaling.at(-1).p50 < 500, 'a rename at 1000 Sessions stays inside its own lock_timeout budget');
    }));
  } finally {
    // Committed fixtures removed with every guard and reference standing aside: fixture surgery, never Product behaviour.
    await as(main, 'postgres');
    await main.query('BEGIN');
    await main.query("SET LOCAL session_replication_role = 'replica'");
    const sessions = 'SELECT id FROM public.conversation_sessions WHERE user_id = ANY($1::uuid[])';
    for (const sql of [
      'DELETE FROM public.conversation_thread_alias_session_bounds WHERE user_id = ANY($1::uuid[])',
      'DELETE FROM public.conversation_session_alias_baselines WHERE user_id = ANY($1::uuid[])',
      'DELETE FROM public.conversation_thread_aliases WHERE user_id = ANY($1::uuid[])',
      'DELETE FROM public.conversation_threads WHERE user_id = ANY($1::uuid[])',
      'DELETE FROM public.conversation_emerging_focuses WHERE user_id = ANY($1::uuid[])',
      `DELETE FROM public.conversation_unit_commit_events WHERE session_id IN (${sessions})`,
      `DELETE FROM public.conversation_units WHERE session_id IN (${sessions})`,
      `DELETE FROM public.conversation_unit_commit_batches WHERE session_id IN (${sessions})`,
      `DELETE FROM public.conversation_turns WHERE session_id IN (${sessions})`,
      `DELETE FROM public.session_semantic_clocks WHERE session_id IN (${sessions})`,
      'DELETE FROM public.session_historical_baselines WHERE user_id = ANY($1::uuid[])',
      'DELETE FROM public.session_historical_coverage WHERE user_id = ANY($1::uuid[])',
      'DELETE FROM public.historical_world_semantic_clocks WHERE user_id = ANY($1::uuid[])',
      'DELETE FROM public.conversation_sessions WHERE user_id = ANY($1::uuid[])',
      'DELETE FROM public.users WHERE id = ANY($1::uuid[])',
      'DELETE FROM auth.users WHERE id = ANY($1::uuid[])',
    ]) await main.query(sql, [humans]);
    await main.query('COMMIT');
    for (const c of [main, c1, c2, c3, c4]) await c.end().catch(() => undefined);
  }
  return sections;
}

const LEFT = `SELECT (SELECT count(*) FROM public.conversation_thread_aliases) + (SELECT count(*) FROM public.conversation_session_alias_baselines)
  + (SELECT count(*) FROM public.conversation_thread_alias_session_bounds) + (SELECT count(*) FROM public.replay_distribution_package_versions)
  + (SELECT count(*) FROM public.public_experiences) + (SELECT count(*) FROM public.conversation_sessions) + (SELECT count(*) FROM public.users) n`;

runVerifier('0208', async (setStage) => {
  setTimeout(() => {
    process.stdout.write(`0208 WATCHDOG: no end after 600 s in "${progress.scenario}", last step "${progress.step}"\n`);
    process.exit(2);
  }, 600_000).unref();
  await rt.client.connect();
  await q("SET lock_timeout = '10s'");
  await q("SET statement_timeout = '120s'");
  await owner();
  const [{ n: before }] = await rows(LEFT);
  const report = createScenarioReport('0208', { query: q, restore: () => owner() });
  setStage('catalogue');
  await verifyCatalogue(report);
  setStage('behaviour');
  const restore0342 = await withoutPartRefusal0342(q, rows); // R3 WP6 (0342, `QAN-BL-REPLAY-SEL-01`, 2027-01-01; a declared re-anchor)
  await verifyBehaviour(report);
  setStage('concurrency');
  progress.scenario = 'concurrency';
  await verifyConcurrency(report);
  await owner();
  await restore0342();
  setStage('after');
  await report.section('T-DB-12 after every scenario: the seams are 0208\'s, both gates closed, nothing left behind', async () => {
    await owner();
    const src = async (fn) => (await rows('SELECT prosrc FROM pg_proc WHERE oid = $1::regprocedure', [fn]))[0].prosrc;
    assert.match(await src(SEAMS.ANALYTICAL), /REPLAY-DIST-01 D-2/u);
    assert.match(await src(SEAMS.PREREQUISITES), /0208 REPLAY-DIST-01/u);
    assert.ok((await src(SEAMS.PUBLIC)).includes('NOT_EVALUATED'));
    for (const fn of Object.values(SEAMS)) assert.equal((await src(fn)).includes('VERIFIER PROBE'), false, `${fn}: no probe body`);
    assert.equal((await rows('SELECT voice_private.capability_enabled_v1($1) open', [GATE]))[0].open, false);
    const [{ n }] = await rows(LEFT);
    assert.equal(Number(n), Number(before), 'the run leaves nothing behind');
  });
  report.print();
  if (process.env.EVIDENCE_DIR) {
    mkdirSync(process.env.EVIDENCE_DIR, { recursive: true });
    writeFileSync(path.join(process.env.EVIDENCE_DIR, 'verify-0208-evidence.json'), `${JSON.stringify(evidence, null, 2)}\n`);
  }
  console.log(`0208 EVIDENCE ${JSON.stringify(evidence)}`);
  report.assertAllPassed();
}, () => rt.client.end().catch(() => undefined));
