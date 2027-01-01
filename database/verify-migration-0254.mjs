// INTEL-SEMANTIC-REVIEW-01 (ISR-01), ARC 1 Stage 1 Final Corrective Round, work package c5 (blocker B-5) - migration 0254:
// the public and shared Replay reach of a conversation's deletion, the copies outside ANDEEL reported, and the re-arm of
// every held deletion (VOICE, REPLAY, PUBLIC) once what held it has gone. Real PostgreSQL; every scenario runs in its own
// transaction and is ROLLED BACK (nothing is committed).
//
//   C1  catalogue: the eight counted edits (and every earlier one) in place; the four Public guards keep their one
//       account-erasure exemption, the reach admitted before it; the publication state and the reconciliation evidence
//       stay un-narrowed; no application role reaches a new internal
//   C2  CENSUS of every place a Personal Replay can live: the Replay family (each relation reachable from public.replays
//       by the reach's recursive delete, REPLAY class), every outside relation carrying a Replay / version / package id or
//       a foreign key into the family (each named by the reach, with its disposition), the operator gates, the REPLAY hold
//   C3  CENSUS of every stored-object key column (each reached by the reach and its delete trigger, a content-free erasure
//       ledger, or not a Replay's)
//   C4  CENSUS of the Public bridge: every relation that can reference a Public experience, manifest, item, version or
//       identity is deleted by the bridge erasure or excludes the bridge in 0208's provenance predicate
//   C5  CENSUS of Shared World and notification payloads: a distribution package is MY_WORLD only, a Shared material has no
//       Replay kind, a REPLAY notification entry exists only from a Shared World and is not executable
//   S1  [B-5] a conversation whose Replay was SAVED, SHARED and PREPARED FOR PUBLIC WORLD (bridge draft, video uploaded and
//       attached): every reader refuses it at the command; the erasure ends ERASED; every ANDEEL-held copy is gone
//       (Replay, versions, packages, approvals, authorizations, artifacts, the bridge's Experience and Public rows, the
//       bridge-only identity, the delivery evidence, the public media and the working copies) and every key is in its
//       existing erasure lifecycle; no other person saw anything before or after; a later account erasure is ERASED
//   S2  [B-5] the person's other conversation and another person are untouched; publishing and exporting a Replay that is
//       not deleted still works (prepare, export, delivery evidence, PUBLISH prepared, video uploaded, the closed gate)
//   S3  [B-5] the export case: the copies saved to the phone / handed to the share sheet are REPORTED as outside ANDEEL
//       (one content-free record naming exactly the delivered packages), never claimed erased; no delivery, no record
//   S4  [B-5] an honest PUBLIC hold: a Replay whose Public artifact names an independent Experience stays (BLOCKED PUBLIC),
//       barred for every reader, its video not standing; the independent Experience untouched; the recordings erased
//   R1  [B-5] re-arm after a call: deleted during a live call with a Public draft -> BLOCKED (VOICE), the Replay and the
//       bridge already erased; the call ends -> the claim re-arms -> ERASED
//   R2  [B-5] re-arm after a call while a PUBLIC hold stays: BLOCKED (PUBLIC, VOICE) -> the call ends -> re-armed -> BLOCKED
//       (PUBLIC) with the recordings erased (the owed work done); not re-armed again (no cycle)
//   R3  [B-5] re-arm when a Public hold clears: a run BLOCKED (PUBLIC) under 0246's hold is re-armed and ends ERASED
//   N1  NEGATIVE CONTROL: without the hold narrowing the deletion ends BLOCKED (PUBLIC); the Replay and the bridge stay
//   N2  NEGATIVE CONTROL: without the bridge erasure the bridge's Experience is left behind
//   N3  NEGATIVE CONTROL: without a Public guard's admission the reach is refused
//   N4  NEGATIVE CONTROL: without the report no record says the copies left ANDEEL
//   N5  NEGATIVE CONTROL: without the delivery-evidence erasure it is left behind
//   N6  NEGATIVE CONTROL: without the re-arm generalisation a run held by PUBLIC and VOICE stays held after the call ends
//   N7  NEGATIVE CONTROL: outside the reach the four Public guards refuse the same DELETE
//   N8  NEGATIVE CONTROL: a new location (a Replay-id column, a storage key, a Public reference) fails the censuses
//   Z   nothing was committed
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createPersonalReplayRuntime, runVerifier } from './replay-personal-verifier-support.mjs';
import { createScenarioReport } from './verifier-scenarios.mjs';
import { fixtureCall } from './live-call-0189-anchor.mjs';
import { withoutPartRefusal0342 } from './replay-parts-0342-anchor.mjs';

const rt = createPersonalReplayRuntime(process.env.DATABASE_URL);
const { q, rows, asRole } = rt;
const owner = () => asRole('postgres');
const one = async (sql, v = []) => (await rows(sql, v))[0];
const count = async (sql, v = []) => Number((await one(`SELECT (${sql}) AS n`, v)).n);
const POOL = 'qandeel_replay_media';
const GATE = 'REPLAY_AUDIO_DISTRIBUTION';
const DIGEST = (c) => `sha256:${c.repeat(64)}`;
const G = Object.freeze({
  PREPARE: 'public.prepare_my_replay_video_package_v1(uuid,uuid,uuid,text)',
  PUBLISH: 'public.publish_my_replay_video_v1(uuid,uuid)',
  LIST: 'public.list_my_conversation_replays_v1(uuid)',
  READ: 'public.read_my_replay_v1(uuid)',
});
const REACH = 'cognition_private.erase_session_replays_and_voice_v1(cognition_private.erasure_runs)';
const HOLD = 'cognition_private.session_replays_v1(uuid,uuid)';
const BRIDGE = 'cognition_private.erase_replay_public_bridge_v1(uuid,uuid[],uuid)';
const REARMABLE = 'cognition_private.erasure_rearmable_v1(cognition_private.erasure_runs)';
const REARM = 'cognition_private.rearm_voice_held_erasures_v1(integer)';
const PUBLIC_GUARDS = Object.freeze(['public.reject_public_experience_history_mutation_v1()', 'public.reject_publication_package_mutation_v1()',
  'public.reject_publication_approval_state_mutation_v1()', 'public.reject_public_command_history_mutation_v1()']);
const EDITED = Object.freeze([HOLD, REACH, ...PUBLIC_GUARDS, REARMABLE, REARM]);
const MIGRATION = readFileSync(new URL('./migrations/0254_intel_semantic_review_01_replay_public_erasure_v1.sql', import.meta.url), 'utf8')
  .replace(/\r\n/gu, '\n');

// ------------------------------------------------------------------------------------------------------------ the census
/** Every Replay family relation other than the operator's gate is reached from public.replays by the recursive delete. */
const REPLAY_FAMILY_GLOBAL = Object.freeze({
  'replay_private.replay_launch_capability_events': 'GLOBAL: the operator\'s gate history (no person\'s data)',
  'replay_private.replay_launch_capability_states': 'GLOBAL: the operator\'s gate (no person\'s data)',
});
/** Kept by the REPLAY hold (0107 append-only reconciliation evidence; QAN-BL-ACCT-03): honest residue, never deleted here. */
const REPLAY_HOLD = Object.freeze(['public.replay_reconciliation_commands', 'public.replay_source_availability_reconciliation_events',
  'public.replay_distribution_reconciliation_events']);
/** Outside the family, every relation that names a Replay, a version or a package: each named by the reach. */
const OUTSIDE_FAMILY = Object.freeze({
  'cognition_private.replay_version_withdrawals': 'REACH 0246: deleted with the versions',
  'voice_private.distribution_delivery_evidence': 'REACH 0254: reported (COPIES_OUTSIDE_QANDEEL), then deleted',
  'voice_private.export_audio_fingerprints': 'REACH 0246: working copy fingerprints',
  'voice_private.export_audio_layouts': 'REACH 0246: export layouts',
  'voice_private.export_delivery_windows': 'REACH 0246: delivery windows',
  'voice_private.public_media_objects': 'REACH 0246: the uploaded video; the delete trigger releases its key',
  'voice_private.public_media_uploads': 'REACH 0246: the upload; the delete trigger releases its key',
  'voice_private.transient_media_artifacts': 'REACH 0246: playback / export working copies; the delete trigger brings the key due',
  'voice_private.transient_media_requests': 'REACH 0246: the requests (subject_id = version / package / recording)',
  // Found by a CHECK naming REPLAY: none holds a Personal Replay's content.
  'public.activity_items': 'NOTIFICATION: a REPLAY entry exists only from a Shared World and is not executable (C5)',
  'public.publication_package_item_provenance': 'PUBLIC: deleted by the bridge erasure (C4)',
  'public.andeel_reply_intents': 'OFFER: names the conversation and its turns, no Replay; cascades with the conversation',
  'cognition_private.erasure_runs': 'BOOKKEEPING: residue class codes only',
  'account_erasure_private.coverage_registry': 'BOOKKEEPING: the account erasure\'s class codes only',
  'account_erasure_private.deletion_progress': 'BOOKKEEPING: the account erasure\'s class codes only',
  'account_erasure_private.residue_class_coverage': 'BOOKKEEPING: the account erasure\'s class codes only',
  'voice_private.replay_pool_heartbeats': 'GLOBAL: the media worker\'s heartbeats (no person\'s data)',
  'voice_private.voice_launch_capability_states': 'GLOBAL: the operator\'s gates (no person\'s data)',
});
const ID_COLUMN = '^(replay_id|replay_version_id|package_id|distribution_package_version_id|source_manifest_version_id|replay_ids|replay_version_ids|package_ids)$';
/** Every stored-object key column. */
const STORAGE = Object.freeze({
  'voice_private.recording_objects': 'REACH 0246: queued to the media erasure queue',
  'voice_private.live_reply_archives': 'REACH 0246: a voice row of the conversation; its delete trigger queues the key',
  'voice_private.transient_media_artifacts': 'REACH 0246: its delete trigger brings the key due in the transient ledger',
  'voice_private.public_media_uploads': 'REACH 0246: its delete trigger releases the key to the public-media ledger',
  'voice_private.public_media_objects': 'REACH 0246: its delete trigger releases the key to the public-media ledger',
  'voice_private.transient_media_erasures': 'LEDGER: content-free key; the media worker erases the object',
  'voice_private.public_media_erasures': 'LEDGER: content-free key; the media worker erases the object',
  'introduction_sharing_private.media_erasure_queue': 'LEDGER: content-free key; the media worker erases the object',
  'account_erasure_private.media_pending': 'LEDGER: the account erasure\'s',
  'introduction_sharing_private.image_renditions': 'NOT A REPLAY: Introductions photos',
});
const STORAGE_COLUMN = '^(storage_key|object_key|storage_path|object_path|bucket_key)$';
const PUBLIC_TARGETS = Object.freeze(['public.public_experiences', 'public.public_experience_versions', 'public.publication_package_manifest_versions',
  'public.publication_package_manifest_items', 'public.publication_package_item_provenance', 'public.public_identities']);

async function catalogueRelations(where, values = []) {
  await owner();
  return (await rows(`SELECT DISTINCT n.nspname || '.' || c.relname AS rel FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
                       WHERE c.relkind IN ('r', 'p') AND n.nspname NOT IN ('pg_catalog', 'information_schema', 'pg_toast') AND (${where}) ORDER BY 1`, values))
    .map((x) => x.rel);
}
const FAMILY = "((n.nspname = 'public' AND (c.relname = 'replays' OR c.relname LIKE 'replay\\_%')) OR n.nspname = 'replay_private')";
/** The Replay census: [unclassified relations], [family relations the recursive delete does not reach]. */
async function replayCensus() {
  const family = await catalogueRelations(FAMILY);
  const outside = await catalogueRelations(`NOT ${FAMILY} AND (
      EXISTS (SELECT 1 FROM pg_attribute a WHERE a.attrelid = c.oid AND a.attnum > 0 AND NOT a.attisdropped AND a.attname ~ $1)
      OR EXISTS (SELECT 1 FROM pg_constraint k JOIN pg_class p ON p.oid = k.confrelid JOIN pg_namespace pn ON pn.oid = p.relnamespace
                  WHERE k.contype = 'f' AND k.conrelid = c.oid
                    AND ((pn.nspname = 'public' AND (p.relname = 'replays' OR p.relname LIKE 'replay\\_%')) OR pn.nspname = 'replay_private'))
      OR EXISTS (SELECT 1 FROM pg_constraint k WHERE k.contype = 'c' AND k.conrelid = c.oid AND pg_get_constraintdef(k.oid) ~ 'REPLAY'))`,
  [ID_COLUMN]);
  const fks = await rows(`SELECT k.conrelid::regclass::text child, k.confrelid::regclass::text parent FROM pg_constraint k
                           WHERE k.contype = 'f' AND k.conrelid <> k.confrelid AND k.confdeltype NOT IN ('n', 'd')`);
  const norm = (r) => (r.includes('.') ? r : `public.${r}`);
  const reached = new Set(['public.replays']);
  for (let grew = true; grew;) {
    grew = false;
    for (const f of fks) if (reached.has(norm(f.parent)) && !reached.has(norm(f.child))) { reached.add(norm(f.child)); grew = true; }
  }
  const known = new Set([...Object.keys(REPLAY_FAMILY_GLOBAL), ...Object.keys(OUTSIDE_FAMILY)]);
  return {
    family,
    unclassified: [...outside.filter((r) => !known.has(r)), ...family.filter((r) => !reached.has(r) && !(r in REPLAY_FAMILY_GLOBAL))],
    stale: Object.keys(OUTSIDE_FAMILY).filter((r) => !outside.includes(r)),
  };
}
async function storageCensus() {
  const found = await catalogueRelations(`EXISTS (SELECT 1 FROM pg_attribute a WHERE a.attrelid = c.oid AND a.attnum > 0 AND NOT a.attisdropped
                                                   AND a.attname ~ $1)`, [STORAGE_COLUMN]);
  return { unclassified: found.filter((r) => !(r in STORAGE)), stale: Object.keys(STORAGE).filter((r) => !found.includes(r)) };
}
async function bridgeCensus() {
  await owner();
  const refs = (await rows(`SELECT DISTINCT k.conrelid::regclass::text rel FROM pg_constraint k
                             WHERE k.contype = 'f' AND k.confrelid = ANY ($1::regclass[]) AND k.conrelid <> k.confrelid ORDER BY 1`, [PUBLIC_TARGETS]))
    .map((x) => x.rel.replace(/^public\./u, ''));
  const src = async (fn) => (await one('SELECT prosrc s FROM pg_proc WHERE oid = $1::regprocedure', [fn])).s;
  const erased = await src(BRIDGE);
  const excluded = `${await src('account_erasure_private.replay_bridge_experiences_v1(uuid)')}\n${await src('account_erasure_private.replay_bridge_identity_v1(uuid)')}`;
  const named = (s, rel) => new RegExp(`\\b${rel.replace('.', '\\.')}\\b`, 'u').test(s);
  return {
    refs,
    unclassified: refs.filter((rel) => !rel.startsWith('replay_') && !named(erased, rel) && !named(excluded, rel)),
  };
}

// ------------------------------------------------------------------------------------------------------------ fixtures
let clock = Date.now() - 3_600_000;
const at = () => { clock += 1000; return new Date(clock).toISOString(); };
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
async function replica(work) {
  await owner();
  await q("SET LOCAL session_replication_role = 'replica'");
  try { await work(); } finally { await q("SET LOCAL session_replication_role = 'origin'"); }
}
async function tm(sql, values = []) {
  await asRole(POOL);
  try { return await rows(sql, values); } finally { await owner().catch(() => undefined); }
}
async function srv(sql, v = []) {
  await asRole('service_role');
  try { return await rows(sql, v); } finally { await owner().catch(() => undefined); }
}
/** A call of the conversation with its recording (two objects): ENDED and STORED, or live (CONNECTING, RECORDING). */
async function callRecording(user, session, { live = false } = {}) {
  const id = randomUUID();
  await owner();
  const startedAt = at();
  const call = await fixtureCall(q, rows, { id: randomUUID(), user, session, startedAt });
  if (!live) {
    await q(`UPDATE voice_private.calls SET state = 'ENDED', end_reason = 'USER_ENDED', ended_at = clock_timestamp(), grace_until = NULL,
               seat_lease_until = NULL WHERE id = $1`, [call]);
  }
  await q(`INSERT INTO voice_private.recordings (id, user_id, session_id, recording_kind, call_id, started_at, retention_expires_at,
                                                 recording_state, sealed_by, writer_lease_until)
           VALUES ($1, $2, $3, 'LIVE_CALL', $4, $5::timestamptz, $5::timestamptz + interval '30 days',
                   CASE WHEN $6 THEN 'RECORDING' ELSE 'STORED' END, CASE WHEN $6 THEN NULL ELSE 'WRITER' END,
                   CASE WHEN $6 THEN clock_timestamp() + interval '1 minute' END)`, [id, user, session, call, startedAt, live]);
  const keys = [];
  for (const [index, [track, start, end]] of [['USER', 0, 3000], ['QANDEEL', 3000, 6000]].entries()) {
    const key = `voice-call/${randomUUID()}`;
    keys.push(key);
    await q(`INSERT INTO voice_private.recording_objects (recording_id, track, segment_index, storage_key, object_state, content_type,
               byte_size, clock_start_ms, clock_end_ms, upload_deadline, stored_at)
             VALUES ($1, $2, $3, $4, 'STORED', 'audio/ogg', 1000, $5, $6, clock_timestamp(), clock_timestamp())`,
    [id, track, index, key, start, end]);
  }
  return { recording: id, call, keys };
}
const endCall = (call) => q(`UPDATE voice_private.calls SET state = 'ENDED', end_reason = 'USER_ENDED', ended_at = clock_timestamp(),
                               grace_until = NULL, seat_lease_until = NULL WHERE id = $1`, [call]);
const finaliseRecording = (recording) => q(`UPDATE voice_private.recordings SET recording_state = 'STORED', sealed_by = 'WRITER',
                                              writer_lease_until = NULL WHERE id = $1`, [recording]);
/** Committed units of the turns given (verify-0208's fixture); a spoken turn carries its voice source. */
async function conversation(user, session, turns) {
  await owner();
  let sp = 0;
  for (const [t, turn] of turns.entries()) {
    const id = randomUUID();
    const batch = randomUUID();
    const content = `message ${t + 1}`;
    await q(`INSERT INTO public.conversation_turns (id, session_id, user_id, role, status, content) VALUES ($1, $2, $3, $4, 'COMPLETED', $5)`,
      [id, session, user, turn.role, content]);
    await q(`INSERT INTO public.conversation_unit_commit_batches (id, user_id, session_id, source_turn_id, canonical_fingerprint,
               source_content_sha256, unit_count, evaluator_version, policy_version, segmentation_provider, segmentation_model,
               segmentation_prompt_version)
             VALUES ($1, $2, $3, $4, sha256($5::bytea), sha256($5::bytea), 1, 'v1', 'v1', 'PROBE', 'probe', 'v1')`,
    [batch, user, session, id, Buffer.from(`${session}:${id}`)]);
    const v = turn.voice;
    if (v) {
      const assistant = turn.role === 'ASSISTANT';
      await q(`INSERT INTO public.conversation_turn_voice_sources
                 (turn_id, user_id, session_id, source_role, source_modality, transcript_origin, asr_confidence_band, recording_id,
                  anchor_start_ms, anchor_end_ms, spoken, delivery_state)
               VALUES ($1, $2, $3, $4, 'LIVE_CALL_SPEECH', $5, $6, $7, $8, $9, $10, $11)`,
      [id, user, session, turn.role, assistant ? null : 'MACHINE_ASR', assistant ? null : 'HIGH', v.recording, v.a, v.b,
        assistant ? true : null, assistant ? 'COMPLETE' : null]);
    }
    sp += 1;
    const body = `${content}, sentence 1`;
    await q(`INSERT INTO public.conversation_units (id, user_id, session_id, source_turn_id, commit_batch_id, source_role, speaker_state,
               source_modality, ordinal_within_turn, source_span_start, source_span_end, committed_text, source_content_sha256, session_position)
             VALUES ($1, $2, $3, $4, $5, $6, 'RESOLVED', $7, 0, 0, $8, $9, sha256(convert_to($9, 'UTF8')), $10)`,
    [randomUUID(), user, session, id, batch, turn.role, v ? 'LIVE_CALL_SPEECH' : 'TEXT', [...body].length, body, sp]);
  }
  await q('UPDATE public.session_semantic_clocks SET current_sp = $2 WHERE session_id = $1', [session, sp]);
}
/** A FINALIZED Replay of a spoken call of the person's own conversation (verify-0208's callReplay). */
async function callReplay(user) {
  const session = await newSession(user);
  const c = await callRecording(user, session);
  await conversation(user, session, [
    { role: 'USER', voice: { recording: c.recording, a: 0, b: 3000 } },
    { role: 'ASSISTANT', voice: { recording: c.recording, a: 3000, b: 6000 } },
    { role: 'USER' }]);
  await rt.setGate();
  const created = await rt.create(user, randomUUID(), session, 1, 2);
  assert.equal(created.outcome, 'CREATED', `fixture: the draft is created (${created.outcome})`);
  const previewed = await rt.preview(user, randomUUID(), created.replay_id, created.draft_revision);
  assert.equal(previewed.outcome, 'PREVIEW_READY', `fixture: the draft previews (${previewed.outcome})`);
  const finalized = await rt.finalize(user, randomUUID(), created.replay_id, previewed.replay_version_id);
  assert.equal(finalized.outcome, 'FINALIZED', `fixture: the version is finalized (${finalized.outcome})`);
  return { user, session, ...c, replay: created.replay_id, version: previewed.replay_version_id };
}
async function gate(open) {
  await owner();
  await rows(`SELECT * FROM voice_private.set_voice_launch_capability_v1($1, $2, $3, 'verify-0254', 'real-PostgreSQL proof')`,
    [GATE, open ? 'ENABLED' : 'DISABLED', open ? 'SATISFIED' : 'UNSATISFIED']);
}
const prepare = async (r, destination) => (await rt.call(r.user, G.PREPARE, [randomUUID(), r.replay, r.version, destination]))[0];
async function finishedExport(r, pkg) {
  const [part] = await tm('SELECT * FROM public.server_request_transient_export_audio_v1($1, $2, $3, $4::integer[])', [r.user, pkg, randomUUID(), []]);
  const claimed = await tm('SELECT * FROM public.server_claim_transient_media_jobs_v1(25)');
  await owner();
  const [job] = await rows(`SELECT a.id, a.lease_id, a.run_ordinal, a.expected_duration_ms,
                                    (l.part_ends_ms[a.run_ordinal] - CASE WHEN a.run_ordinal = 1 THEN 0 ELSE l.part_ends_ms[a.run_ordinal - 1] END) part_ms
                               FROM voice_private.transient_media_artifacts a
                               JOIN voice_private.export_audio_layouts l ON l.user_id = a.user_id AND l.package_id = a.subject_id
                              WHERE a.set_id = $1 AND a.job_state = 'RUNNING' AND a.id = ANY($2::uuid[]) ORDER BY a.run_ordinal`,
  [part.set_id, claimed.map((c) => c.job_id)]);
  assert.ok(job, 'fixture: the export job is claimed');
  const kept = Math.ceil((Number(job.part_ms) * 48) / 1024);           // 0207: the kept AAC frames cover the part exactly
  assert.equal((await tm('SELECT public.server_record_export_audio_fingerprint_v1($1, $2, $3, $4, $5, $6, $7) AS ok',
    [job.id, job.lease_id, kept, DIGEST('b'), DIGEST('c'), job.run_ordinal === 1 ? 1 : 0, job.run_ordinal === 1 ? DIGEST('d') : null]))[0].ok, true);
  assert.equal((await tm('SELECT public.server_complete_transient_media_job_v1($1, $2, 1000, $3, $4, 10, 5, 100, 3) AS o',
    [job.id, job.lease_id, Number(job.expected_duration_ms ?? job.part_ms), DIGEST('a')]))[0].o, 'READY');
  await tm('SELECT * FROM public.server_release_transient_media_v1($1, $2)', [r.user, part.artifact_id]);
  return part.set_id;
}
const delivered = async (r, pkg, outcome) =>
  (await tm('SELECT public.server_record_export_delivery_v1($1, $2, $3, $4) AS o', [r.user, randomUUID(), pkg, outcome]))[0].o;
/** The whole distribution the person can reach today: saved (DOWNLOAD), shared (SHARE_EXTERNALLY), prepared for Public World
 * (PUBLISH: the bridge's draft and READY), the video uploaded and attached (refused only at the closed Public gate). */
async function distributed(r, { deliver = true, upload = true } = {}) {
  await gate(true);
  const download = await prepare(r, 'DOWNLOAD');
  assert.equal(download.outcome, 'PREPARED', `fixture: DOWNLOAD (${download.outcome})`);
  const set = await finishedExport(r, download.package_id);
  const share = await prepare(r, 'SHARE_EXTERNALLY');
  assert.equal(share.outcome, 'PREPARED', `fixture: SHARE_EXTERNALLY (${share.outcome})`);
  const publish = await prepare(r, 'PUBLISH_TO_PUBLIC_WORLD');
  assert.equal(publish.outcome, 'PREPARED', `fixture: PUBLISH (${publish.outcome})`);
  if (deliver) {
    assert.ok(await delivered(r, download.package_id, 'SAVED_TO_DEVICE'), 'fixture: saved to the phone');
    assert.ok(await delivered(r, share.package_id, 'HANDED_TO_SHARE_SHEET'), 'fixture: handed to the share sheet');
  }
  let media = null;
  if (upload) {
    const [b] = await tm('SELECT * FROM public.server_begin_public_media_upload_v1($1, $2, $3, $4, $5, $6)',
      [r.user, randomUUID(), publish.package_id, set, 1000, DIGEST('e')]);
    const [a] = await tm('SELECT * FROM public.server_start_public_media_attempt_v1($1, $2)', [r.user, b.upload_id]);
    assert.equal((await tm('SELECT public.server_finish_public_media_attempt_v1($1, $2) AS o', [a.attempt_id, 'VERIFIED']))[0].o, 'VERIFIED');
    assert.equal((await tm('SELECT * FROM public.server_commit_public_media_v1($1, $2)', [r.user, b.upload_id]))[0].outcome, 'COMMITTED');
    media = (await one('SELECT id, storage_key, media_state FROM voice_private.public_media_objects WHERE package_id = $1', [publish.package_id]));
    assert.equal(media?.media_state, 'ATTACHED', 'fixture: the video is uploaded and attached');
  }
  await owner();
  const experience = (await one('SELECT public_experience_id e FROM public.replay_public_distribution_artifacts WHERE distribution_package_version_id = $1',
    [publish.package_id])).e;
  return { download: download.package_id, share: share.package_id, publish: publish.package_id, set, media, experience };
}
/** The person's world: a spoken conversation's Replay, saved, shared and prepared for Public World. */
async function world({ user = null, ...options } = {}) {
  const u = user ?? await human();
  const r = await callReplay(u);
  const d = await distributed(r, options);
  return { ...r, ...d };
}
const suppress = async (u, ids) => (await srv('SELECT * FROM public.server_suppress_cognitive_subjects_v1($1, gen_random_uuid(), \'SESSION\', $2::uuid[])',
  [u, ids]))[0].outcome;
const runOf = async (u, s) => (await one("SELECT id FROM cognition_private.erasure_runs WHERE user_id = $1 AND subject_kind = 'SESSION' AND subject_id = $2",
  [u, s]))?.id;
const runState = async (run) => one('SELECT state, residue_classes FROM cognition_private.erasure_runs WHERE id = $1', [run]);
async function erase(run) {
  for (let i = 1; i <= 40; i += 1) {
    const [r] = await srv('SELECT * FROM public.server_erase_cognitive_run_v1($1, 64)', [run]);
    if (r.outcome !== 'IN_PROGRESS') return r;
  }
  throw new Error('the erasure did not finish in 40 passes');
}
async function deleteConversation(u, s) {
  assert.equal(await suppress(u, [s]), 'SUPPRESSED', 'the conversation\'s deletion is accepted');
  const run = await runOf(u, s);
  assert.ok(run, 'the deletion recorded its erasure run');
  return { run, end: await erase(run) };
}
async function workerCycle() {
  const listed = await srv('SELECT * FROM public.server_claim_cognitive_erasures_v1(500)');
  for (const r of listed) await erase(r.run_id);
  return listed.map((r) => r.run_id);
}
/** Every ANDEEL-held copy of one world, as counts (all 0 once erased). */
async function held(x) {
  await owner();
  const pk = [x.download, x.share, x.publish];
  const manifests = 'SELECT id FROM public.publication_package_manifest_versions WHERE experience_id = $1';
  return {
    replay: await count('SELECT count(*) FROM public.replays WHERE id = $1', [x.replay]),
    versions: await count('SELECT count(*) FROM public.replay_versions WHERE replay_id = $1', [x.replay]),
    packages: await count('SELECT count(*) FROM public.replay_distribution_package_versions WHERE id = ANY ($1::uuid[])', [pk]),
    approvals: await count('SELECT count(*) FROM public.replay_distribution_approvals WHERE distribution_package_version_id = ANY ($1::uuid[])', [pk]),
    authorizations: await count('SELECT count(*) FROM public.replay_distribution_authorizations WHERE distribution_package_version_id = ANY ($1::uuid[])', [pk]),
    artifacts: await count('SELECT count(*) FROM public.replay_public_distribution_artifacts WHERE distribution_package_version_id = ANY ($1::uuid[])', [pk]),
    experience: await count('SELECT count(*) FROM public.public_experiences WHERE id = $1', [x.experience]),
    experienceVersions: await count('SELECT count(*) FROM public.public_experience_versions WHERE experience_id = $1', [x.experience]),
    manifests: await count('SELECT count(*) FROM public.publication_package_manifest_versions WHERE experience_id = $1', [x.experience]),
    items: await count(`SELECT count(*) FROM public.publication_package_manifest_items WHERE manifest_version_id IN (${manifests})`, [x.experience]),
    provenance: await count(`SELECT count(*) FROM public.publication_package_item_provenance WHERE manifest_version_id IN (${manifests})`, [x.experience]),
    lifecycle: await count('SELECT count(*) FROM public.public_experience_lifecycle_events WHERE experience_id = $1', [x.experience]),
    draftCommands: await count('SELECT count(*) FROM public.public_experience_draft_commands WHERE experience_id = $1', [x.experience]),
    readyCommands: await count('SELECT count(*) FROM public.public_experience_review_ready_commands WHERE experience_id = $1', [x.experience]),
    controllers: await count('SELECT count(*) FROM public.public_experience_controllers WHERE experience_id = $1', [x.experience]),
    deliveryEvidence: await count('SELECT count(*) FROM voice_private.distribution_delivery_evidence WHERE package_id = ANY ($1::uuid[])', [pk]),
    publicMedia: await count('SELECT count(*) FROM voice_private.public_media_objects WHERE package_id = ANY ($1::uuid[])', [pk]),
    uploads: await count('SELECT count(*) FROM voice_private.public_media_uploads WHERE package_id = ANY ($1::uuid[])', [pk]),
    workingCopies: await count('SELECT count(*) FROM voice_private.transient_media_artifacts WHERE replay_version_id = $1', [x.version]),
    windows: await count('SELECT count(*) FROM voice_private.export_delivery_windows WHERE package_id = ANY ($1::uuid[])', [pk]),
    layouts: await count('SELECT count(*) FROM voice_private.export_audio_layouts WHERE replay_version_id = $1', [x.version]),
    fingerprints: await count('SELECT count(*) FROM voice_private.export_audio_fingerprints WHERE replay_version_id = $1', [x.version]),
    recordings: await count('SELECT count(*) FROM voice_private.recordings WHERE session_id = $1', [x.session]),
    session: await count('SELECT count(*) FROM public.conversation_sessions WHERE id = $1', [x.session]),
  };
}
const nonZero = (f) => Object.entries(f).filter(([, n]) => n !== 0);
const outsideRecords = async (u) => rows(`SELECT outcome, reason_code, subject_ids, session_id FROM cognition_private.decision_records
                                           WHERE user_id = $1 AND responsibility = 'ERASURE' AND reason_code = 'COPIES_OUTSIDE_QANDEEL'`, [u]);
/** A function's live definition rewritten in place (inside the scenario's transaction; rolled back with it). */
async function rewrite(fn, from, to) {
  await owner();
  const [{ def }] = await rows('SELECT pg_get_functiondef($1::regprocedure) def', [fn]);
  assert.equal(def.split(from).length - 1, 1, `${fn}: the in-place disablement matches exactly once`);
  await q(def.split(from).join(to));
}
/** 0254's declared edit of `fn` (read from the migration text): [{from, to}], for an in-place reversal. */
function declared(name) {
  const head = `SELECT pg_temp.isr01_0254_edit('${name}(`;
  const start = MIGRATION.indexOf(head);
  assert.ok(start >= 0, `0254 edits ${name}`);
  const block = MIGRATION.slice(start, MIGRATION.indexOf('$e$)));', start) + '$e$)'.length);
  return [...block.matchAll(/jsonb_build_object\('count', (\d+), 'from', \$e\$([\s\S]*?)\$e\$,\s*'to', \$e\$([\s\S]*?)\$e\$\)/gu)]
    .map((m) => ({ from: m[2], to: m[3] }));
}
async function revert(fn) {
  for (const e of declared(fn.slice(0, fn.indexOf('(')))) await rewrite(fn, e.to, e.from);
}
async function rejected(operation, codes) {
  await q('SAVEPOINT rj');
  let error;
  try { await operation(); } catch (caught) { error = caught; } finally { await q('ROLLBACK TO SAVEPOINT rj'); await q('RELEASE SAVEPOINT rj'); }
  await owner();
  assert.ok(error, 'operation unexpectedly succeeded');
  assert.ok(codes.includes(error.code), `unexpected rejection ${error.code}: ${error.message}`);
  return error;
}
/** A PUBLISH artifact of the Replay naming the person's own independent Public draft (fixture surgery, as verify-0208 T-DB-10d). */
async function independentArtifact(r) {
  await rt.actAs(r.user);
  await rt.ensureIdentity(randomUUID(), randomUUID(), 'PSEUDONYM', 'writer');
  const [own] = await rows('SELECT * FROM public.start_own_public_experience_draft_v1($1)', [randomUUID()]);
  assert.ok(own?.experience_id, `fixture: the person's own independent Public draft (${own?.outcome})`);
  await owner();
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
             SELECT gen_random_uuid(), gen_random_uuid(), $2, 'RESERVED', 'REPLAY_ARTIFACT', p.id, p.destination_action,
                    p.replay_version_id, p.audience_safe_reference, clock_timestamp()
               FROM public.replay_distribution_package_versions p WHERE p.id = $1`, [id, own.experience_id]);
  });
  return { pkg: id, experience: own.experience_id };
}
const hold = async (u, s) => rows('SELECT replay_id, hold FROM cognition_private.session_replays_v1($1, $2) ORDER BY 1', [u, s]);

// ------------------------------------------------------------------------------------------------------------ catalogue
async function catalogue(report) {
  await report.section('C1 catalogue: eight counted edits and every earlier one; four Public guards admit the reach before their one exemption', async () => {
    await owner();
    for (const fn of EDITED) {
      assert.equal(await count('SELECT count(*) FROM pg_proc WHERE oid = $1::regprocedure AND prosrc LIKE \'%ISR-01 (0254)%\'', [fn]), 1, `${fn} carries 0254's edit`);
    }
    assert.equal(await count("SELECT count(*) FROM pg_proc WHERE prosrc LIKE '%ISR-01 (0254)%'"), EDITED.length, 'exactly the declared bodies');
    // Every earlier declared edit stays in its live body (the edited functions read from the earlier migrations' own text).
    for (const [tag, file] of [['0246', '0246_intel_semantic_review_01_replay_recording_erasure_v1.sql'], ['0248', '0248_intel_semantic_review_01_erasure_rearm_after_call_v1.sql']]) {
      const text = readFileSync(new URL(`./migrations/${file}`, import.meta.url), 'utf8');
      const names = [...text.matchAll(new RegExp(`isr01_${tag}_edit\\('([^']+)'`, 'gu'))].map((m) => m[1]);
      assert.ok(names.length > 0, `${tag} declares its edits`);
      const missing = [];
      for (const fn of names) {
        if (!(await one(`SELECT prosrc LIKE '%ISR-01 (${tag})%' x FROM pg_proc WHERE oid = $1::regprocedure`, [fn])).x) missing.push(fn);
      }
      assert.deepEqual(missing, [], `${tag}'s ${names.length} declared edits stay`);
      assert.equal(await count(`SELECT count(*) FROM pg_proc WHERE prosrc LIKE '%ISR-01 (${tag})%'`), names.length, `${tag}: no other body carries its tag`);
    }
    for (const fn of PUBLIC_GUARDS) {
      const src = (await one('SELECT prosrc s FROM pg_proc WHERE oid = $1::regprocedure', [fn])).s;
      assert.equal(src.split('qandeel.account_erasure').length - 1, 1, `${fn}: one account-erasure exemption (verify-0208 T-DB-01d)`);
      assert.ok(src.indexOf('cognition.replay_reach') < src.indexOf('qandeel.account_erasure') && src.indexOf('qandeel.account_erasure') < src.indexOf('RAISE'),
        `${fn}: the reach, then the account erasure, then the refusal`);
      assert.ok(src.includes('cognition_private.replay_reach_authorized_v1()'), `${fn}: only the authorized reach`);
    }
    for (const fn of ['public.reject_public_publication_state_mutation_v1()', 'public.reject_replay_post_finalization_mutation_v1()']) {
      assert.equal((await one('SELECT prosrc LIKE \'%cognition.replay_reach%\' x FROM pg_proc WHERE oid = $1::regprocedure', [fn])).x, false,
        `${fn} is not narrowed: a published or reconciled Replay stays outside`);
    }
    const reach = (await one('SELECT prosrc s FROM pg_proc WHERE oid = $1::regprocedure', [REACH])).s;
    assert.ok(reach.indexOf('distribution_delivery_evidence') < reach.indexOf("erase_module_rows_v1('public.replays'")
      && reach.indexOf("erase_module_rows_v1('public.replays'") < reach.indexOf('erase_replay_public_bridge_v1(u, v_bridge, v_identity)')
      && reach.indexOf('erase_replay_public_bridge_v1(') < reach.indexOf("set_config('cognition.replay_reach', '', true)"),
    'the report and the evidence, then the Replays, then the bridge - inside the reach');
    for (const fn of ['cognition_private.replay_artifact_held_v1(uuid,uuid,uuid)', BRIDGE]) {
      for (const role of ['anon', 'authenticated', 'service_role', POOL]) {
        assert.equal((await one('SELECT has_function_privilege($1, $2::regprocedure, \'EXECUTE\') x', [role, fn])).x, false, `${role} cannot execute ${fn}`);
      }
    }
  });

  await report.section('C2 CENSUS: every place a Personal Replay can live is reached by the reach, or is an operator gate / the REPLAY hold', async () => {
    const c = await replayCensus();
    assert.deepEqual(c.unclassified, [], 'no unclassified Replay location');
    assert.deepEqual(c.stale, [], 'no stale census row');
    for (const rel of REPLAY_HOLD) assert.ok(c.family.includes(rel), `${rel} is a Replay relation (the REPLAY hold keeps it)`);
    const reach = (await one('SELECT prosrc s FROM pg_proc WHERE oid = $1::regprocedure', [REACH])).s;
    for (const [rel, why] of Object.entries(OUTSIDE_FAMILY)) if (why.startsWith('REACH')) assert.ok(reach.includes(rel), `the reach names ${rel}`);
    // Every relation the recursive delete reaches is of the Replay class (erase_module_rows_v1 refuses any other).
    const off = [];
    for (const rel of c.family.filter((r) => !(r in REPLAY_FAMILY_GLOBAL) && r !== 'public.replays')) {   // the root, deleted by the reach itself
      if ((await one('SELECT cognition_private.erasure_residue_class_v1($1::regclass) k', [rel])).k !== 'REPLAY') off.push(rel);
    }
    assert.deepEqual(off, [], 'every reached relation is of the REPLAY class');
  });

  await report.section('C3 CENSUS: every stored-object key is reached by the reach and its delete trigger, a content-free ledger, or not a Replay\'s', async () => {
    const c = await storageCensus();
    assert.deepEqual([c.unclassified, c.stale], [[], []]);
    const triggers = await rows(`SELECT DISTINCT t.tgrelid::regclass::text rel FROM pg_trigger t WHERE NOT t.tgisinternal AND t.tgenabled = 'O'
                                   AND (t.tgtype & 8) = 8 AND (t.tgtype & 1) = 1 AND t.tgrelid = ANY ($1::regclass[]) ORDER BY 1`,
    [['voice_private.transient_media_artifacts', 'voice_private.public_media_uploads', 'voice_private.public_media_objects', 'voice_private.live_reply_archives']]);
    assert.equal(triggers.length, 4, `each reached key column releases its key on delete (${JSON.stringify(triggers)})`);
    assert.equal(await count(`SELECT count(*) FROM information_schema.columns WHERE table_schema NOT IN ('pg_catalog', 'information_schema')
                               AND column_name ~ '(thumb|poster|subtitle|caption_(key|object|file|path))'`), 0, 'no thumbnail or caption object is stored');
  });

  await report.section('C4 CENSUS: every relation that can reference a Public experience is erased by the bridge or excludes it (0208)', async () => {
    const c = await bridgeCensus();
    assert.ok(c.refs.length > 10, 'the catalogue was read');
    assert.deepEqual(c.unclassified, [], 'no Public relation escapes the bridge erasure and its provenance predicate');
  });

  await report.section('C5 CENSUS: no Personal Replay in a Shared World or a notification payload', async () => {
    await owner();
    const defs = async (rel) => (await rows("SELECT pg_get_constraintdef(oid) d FROM pg_constraint WHERE conrelid = $1::regclass AND contype = 'c'", [rel])).map((x) => x.d);
    assert.ok((await defs('public.replay_distribution_package_versions')).includes("CHECK ((source_class = 'MY_WORLD'::text))"),
      'a distribution package is of a MY_WORLD Replay only (REPLAY-DIST-01 §1)');
    assert.ok((await defs('public.shared_world_materials')).every((d) => !/REPLAY/u.test(d)), 'no Shared World material is a Replay');
    const activity = (await defs('public.activity_items')).filter((d) => d.includes("'REPLAY'"));
    assert.ok(activity.some((d) => d.includes("((context_kind = 'SHARED_WORLD'::text) AND (entry_destination = ANY (ARRAY['SHARED_WORLD'::text, 'REPLAY'::text])))")
      && d.includes("((context_kind = 'PERSONAL'::text) AND (entry_destination = ANY (ARRAY['PERSONAL_CONVERSATION'::text, 'QANDEEL_UNDERSTANDING'::text])))")),
    'a REPLAY notification entry exists only from a Shared World context');
    const types = readFileSync(new URL('../apps/api/src/activity/activity.types.ts', import.meta.url), 'utf8');
    const executable = /EXECUTABLE_DESTINATIONS[^=]*=\s*new Set\(\[([^\]]*)\]/u.exec(types)?.[1] ?? '';
    assert.ok(executable.length > 0 && !executable.includes("'REPLAY'"), 'the REPLAY entry is not executable');
  });
}

// ------------------------------------------------------------------------------------------------------------ behaviour
async function behaviour(report) {
  const scenario = async (name, body) => {
    await owner();
    await q('BEGIN');
    try { await report.isolated(name, body); } finally { await q('ROLLBACK').catch(() => undefined); }
  };

  await scenario('S1 [B-5] saved, shared and prepared for Public World: every ANDEEL-held copy is erased; every key in its lifecycle', async () => {
    const x = await world();
    await owner();
    assert.deepEqual(await hold(x.user, x.session), [{ replay_id: x.replay, hold: null }], 'the bridge draft does not hold the Replay (0246 held it PUBLIC)');
    const [{ ref }] = await rows('SELECT public_identity_ref ref FROM public.public_identities WHERE user_id = $1', [x.user]);
    assert.equal((await one('SELECT account_erasure_private.replay_bridge_identity_v1($1) i', [x.user])).i, ref, 'fixture: the bridge provisioned the identity');
    const visible = async () => (await rows('SELECT visibility_state v FROM public.resolve_public_visibility_state_v1($1)', [x.experience]))[0]?.v ?? 'ABSENT';
    assert.notEqual(await visible(), 'PUBLICLY_VISIBLE', 'a draft is visible to no one else');
    assert.equal(nonZero(await held(x)).length > 15, true, 'fixture: every copy exists');
    const copies = (await rows('SELECT storage_key k FROM voice_private.transient_media_artifacts WHERE replay_version_id = $1 AND storage_key IS NOT NULL',
      [x.version])).map((c) => c.k);
    assert.ok(copies.length > 0, 'fixture: the export working copy is stored');
    const { end } = await deleteConversation(x.user, x.session);
    assert.deepEqual([end.outcome, end.residue_classes], ['ERASED', null], `ERASED, no longer BLOCKED (PUBLIC) (${JSON.stringify(end)})`);
    assert.deepEqual(nonZero(await held(x)), [], 'every ANDEEL-held copy is gone');
    await owner();
    assert.equal(await count('SELECT count(*) FROM public.public_identities WHERE public_identity_ref = $1', [ref]), 0, 'the bridge-only identity goes with its last draft');
    assert.equal(await count('SELECT count(*) FROM introduction_sharing_private.media_erasure_queue WHERE storage_key = ANY ($1::text[])', [x.keys]), 2,
      'every recording key is in the existing media erasure queue');
    assert.equal(await count('SELECT count(*) FROM voice_private.public_media_erasures WHERE storage_key = $1 AND erased_at IS NULL AND due_at <= clock_timestamp()',
      [x.media.storage_key]), 1, 'the uploaded video\'s key is due now in the existing public-media ledger');
    assert.equal(await count(`SELECT count(DISTINCT storage_key) FROM voice_private.transient_media_erasures
                               WHERE storage_key = ANY ($1::text[]) AND erased_at IS NULL AND due_at <= clock_timestamp()`, [copies]), copies.length,
      'every working-copy key is due now in the existing transient-media ledger');
    assert.notEqual(await visible(), 'PUBLICLY_VISIBLE', 'nobody sees anything after either');
    // A later account erasure is not left BLOCKED by an orphaned bridge identity.
    const [{ id }] = await rows(`INSERT INTO personal_data_private.account_deletions (user_id, command_id, status, requested_at, final_at)
       VALUES ($1, gen_random_uuid(), 'SCHEDULED', clock_timestamp() - interval '8 days', clock_timestamp() - interval '1 day') RETURNING id`, [x.user]);
    assert.equal((await srv('SELECT public.server_erase_account_v1($1) AS o', [id]))[0].o, 'ERASED', 'the account erasure completes');
  });

  await scenario('S2 [B-5] the other conversation and another person untouched; publishing and exporting them still works', async () => {
    const x = await world();
    const y = await world({ user: x.user });                 // the person's other conversation
    const z = await world();                                 // another person
    const before = { y: await held(y), z: await held(z) };
    const bridgeBefore = (await one('SELECT account_erasure_private.replay_bridge_experiences_v1($1) e', [x.user])).e;
    assert.deepEqual(new Set(bridgeBefore), new Set([x.experience, y.experience]));
    const { end } = await deleteConversation(x.user, x.session);
    assert.equal(end.outcome, 'ERASED');
    assert.deepEqual(nonZero(await held(x)), []);
    assert.deepEqual([await held(y), await held(z)], [before.y, before.z], 'the other conversation and the other person: every row as it was');
    assert.deepEqual((await one('SELECT account_erasure_private.replay_bridge_experiences_v1($1) e', [x.user])).e, [y.experience], 'the other bridge draft stays the bridge\'s');
    assert.equal(await count('SELECT count(*) FROM public.public_identities WHERE user_id = $1', [x.user]), 1, 'the identity serves the other draft: kept');
    // The person's rights to export and publish their own Replay stand.
    for (const r of [y, z]) {
      assert.equal((await prepare(r, 'DOWNLOAD')).outcome, 'ALREADY_PREPARED', 'saving stands');
      const again = await finishedExport(r, r.download);
      assert.ok(again, 'a new export of the same Replay runs');
      assert.ok(await delivered(r, r.download, 'SAVED_TO_DEVICE'), 'and is delivered');
      assert.equal((await prepare(r, 'PUBLISH_TO_PUBLIC_WORLD')).outcome, 'ALREADY_PREPARED', 'the Public World preparation stands');
      const published = (await rt.call(r.user, G.PUBLISH, [randomUUID(), r.publish]))[0];
      assert.equal(published.outcome, 'NOT_AVAILABLE_NOW', 'publishing reaches the closed Public gate exactly as before (N-1-B)');
    }
    const fresh = await callReplay(x.user);
    const d = await distributed(fresh, { deliver: false });
    assert.ok(d.publish && d.media, 'a new Replay of a new conversation is saved, shared, prepared and uploaded');
  });

  await scenario('S3 [B-5] the export case: copies saved to the phone / handed to the share sheet are reported outside ANDEEL, never claimed erased', async () => {
    const x = await world();
    const quiet = await world({ deliver: false });
    await deleteConversation(x.user, x.session);
    await deleteConversation(quiet.user, quiet.session);
    await owner();
    const recs = await outsideRecords(x.user);
    assert.equal(recs.length, 1, 'one record');
    assert.deepEqual([recs[0].outcome, recs[0].session_id, [...recs[0].subject_ids].sort()], ['NO_CHANGE', x.session, [x.download, x.share].sort()],
      'NO_CHANGE: exactly the delivered packages (not PUBLISH, never claimed erased)');
    const cols = (await rows(`SELECT a.attname c FROM pg_attribute a WHERE a.attrelid = 'cognition_private.decision_records'::regclass AND a.attnum > 0
                                AND NOT a.attisdropped AND a.atttypid IN ('text'::regtype, 'jsonb'::regtype, 'json'::regtype)`)).map((r) => r.c).sort();
    assert.deepEqual(cols, ['decision_kind', 'mode', 'model', 'outcome', 'prompt_version', 'reason_code', 'reasoning_effort', 'responsibility'],
      'the record holds no free text: codes and ids only');
    assert.deepEqual(await outsideRecords(quiet.user), [], 'nothing delivered: no record');
    assert.equal(await count('SELECT count(*) FROM voice_private.distribution_delivery_evidence WHERE user_id = ANY ($1::uuid[])', [[x.user, quiet.user]]), 0,
      'the evidence itself is erased');
  });

  await scenario('S4 [B-5] an honest PUBLIC hold: a Replay naming an independent Public Experience stays, barred; the recordings are erased', async () => {
    const x = await world();
    const ind = await independentArtifact(x);
    assert.deepEqual(await hold(x.user, x.session), [{ replay_id: x.replay, hold: 'PUBLIC' }], 'independent Public data holds it (REPLAY-DIST-01 §10)');
    const { end } = await deleteConversation(x.user, x.session);
    assert.deepEqual([end.outcome, end.residue_classes], ['BLOCKED', ['PUBLIC']], JSON.stringify(end));
    await owner();
    assert.equal(await count('SELECT count(*) FROM public.replays WHERE id = $1', [x.replay]), 1, 'the held Replay stays (residue, reported)');
    assert.equal(await count('SELECT count(*) FROM public.public_experiences WHERE id = $1', [ind.experience]), 1, 'the independent Experience is untouched');
    assert.deepEqual(await rt.call(x.user, G.LIST, [x.session]), [], 'not listed');
    assert.deepEqual(await rt.call(x.user, G.READ, [x.replay]), [], 'not read');
    assert.equal((await one('SELECT voice_private.public_media_publication_stands_v1($1) s', [x.publish])).s, false, 'its video does not stand');
    assert.equal(await count('SELECT count(*) FROM voice_private.recordings WHERE session_id = $1', [x.session]), 0, 'the recordings are erased all the same');
  });

  await scenario('R1 [B-5] re-arm after a call: a Public draft and a live call -> BLOCKED (VOICE), the bridge erased; the call ends -> ERASED', async () => {
    const x = await world();
    const live = await callRecording(x.user, x.session, { live: true });
    const { run, end } = await deleteConversation(x.user, x.session);
    assert.deepEqual([end.outcome, end.residue_classes], ['BLOCKED', ['VOICE']], 'only the live call holds it');
    const mid = await held(x);
    assert.deepEqual([mid.replay, mid.experience, mid.packages, mid.publicMedia], [0, 0, 0, 0], 'the Replay and the bridge are already erased');
    assert.equal((await workerCycle()).includes(run), false, 'not re-armed while the call is live');
    await endCall(live.call);
    await finaliseRecording(live.recording);
    assert.equal((await workerCycle()).includes(run), true, 'the claim re-arms it once the call ended');
    assert.deepEqual(Object.values(await runState(run)), ['ERASED', null]);
    assert.deepEqual(nonZero(await held(x)), []);
  });

  await scenario('R2 [B-5] re-arm after a call while PUBLIC still holds: the owed voice work runs; the run stays BLOCKED (PUBLIC); no cycle', async () => {
    const x = await world();
    await independentArtifact(x);
    const live = await callRecording(x.user, x.session, { live: true });
    const { run, end } = await deleteConversation(x.user, x.session);
    assert.deepEqual([end.outcome, end.residue_classes], ['BLOCKED', ['PUBLIC', 'VOICE']], JSON.stringify(end));
    await owner();
    assert.equal(await count('SELECT count(*) FROM voice_private.recordings WHERE session_id = $1', [x.session]), 2, 'the live call holds its recordings');
    await endCall(live.call);
    await finaliseRecording(live.recording);
    assert.equal((await workerCycle()).includes(run), true, 're-armed: the voice hold ended');
    assert.deepEqual(Object.values(await runState(run)), ['BLOCKED', ['PUBLIC']], 'held by PUBLIC alone now');
    await owner();
    assert.equal(await count('SELECT count(*) FROM voice_private.recordings WHERE session_id = $1', [x.session]), 0, 'the owed work ran: the recordings are erased');
    const keys = [...x.keys, ...live.keys];
    assert.equal(await count('SELECT count(DISTINCT storage_key) FROM introduction_sharing_private.media_erasure_queue WHERE storage_key = ANY ($1::text[])', [keys]),
      keys.length, 'every recording key of both calls is queued');
    assert.equal((await workerCycle()).includes(run), false, 'not re-armed again while PUBLIC holds (no cycle)');
  });

  await scenario('R3 [B-5] re-arm when a Public hold clears: a run BLOCKED (PUBLIC) under 0246\'s hold is re-armed and ends ERASED', async () => {
    const x = await world();
    await revert(HOLD);                                         // the 0246 hold: the bridge draft held the Replay
    const { run, end } = await deleteConversation(x.user, x.session);
    assert.deepEqual([end.outcome, end.residue_classes], ['BLOCKED', ['PUBLIC']], 'held as before 0254');
    for (const e of declared('cognition_private.session_replays_v1')) await rewrite(HOLD, e.from, e.to);   // 0254's hold again
    assert.equal((await workerCycle()).includes(run), true, 'the hold cleared: re-armed');
    assert.deepEqual(Object.values(await runState(run)), ['ERASED', null]);
    assert.deepEqual(nonZero(await held(x)), []);
  });

  // ---------------------------------------------------------------------------------------------- negative controls
  await scenario('N1 NEGATIVE CONTROL: without the hold narrowing the deletion ends BLOCKED (PUBLIC); the Replay and the bridge stay', async () => {
    const x = await world();
    await revert(HOLD);
    const { end } = await deleteConversation(x.user, x.session);
    assert.deepEqual([end.outcome, end.residue_classes], ['BLOCKED', ['PUBLIC']], 'disabled: held');
    const h = await held(x);
    assert.deepEqual([h.replay, h.experience, h.publicMedia], [1, 1, 1], 'disabled: the Replay, the bridge and the video stay');
  });

  await scenario('N2 NEGATIVE CONTROL: without the bridge erasure the bridge\'s Experience is left behind', async () => {
    const x = await world();
    await rewrite(REACH, '  v_n := v_n + cognition_private.erase_replay_public_bridge_v1(u, v_bridge, v_identity);\n', '');
    const { end } = await deleteConversation(x.user, x.session);
    assert.equal(end.outcome, 'ERASED');
    const h = await held(x);
    assert.deepEqual([h.replay, h.experience, h.manifests], [0, 1, 1], 'disabled: the Replay goes, its Public draft is orphaned');
  });

  await scenario('N3 NEGATIVE CONTROL: without a Public guard\'s admission the reach is refused', async () => {
    const x = await world();
    await revert('public.reject_public_experience_history_mutation_v1()');
    assert.equal(await suppress(x.user, [x.session]), 'SUPPRESSED');
    const run = await runOf(x.user, x.session);
    const e = await rejected(() => erase(run), ['55000']);
    assert.match(e.message, /PUBLIC_EXPERIENCE_HISTORY_IS_IMMUTABLE/u, 'disabled: the guard refuses the reach');
  });

  await scenario('N4 NEGATIVE CONTROL: without the report no record says the copies left ANDEEL', async () => {
    const x = await world();
    const src = (await one('SELECT pg_get_functiondef($1::regprocedure) d', [REACH])).d;
    const from = src.slice(src.indexOf('  INSERT INTO cognition_private.decision_records'), src.indexOf('  DELETE FROM voice_private.distribution_delivery_evidence'));
    assert.ok(from.length > 100, 'fixture: the report statement');
    await rewrite(REACH, from, '');
    await deleteConversation(x.user, x.session);
    assert.deepEqual(await outsideRecords(x.user), [], 'disabled: no record');
  });

  await scenario('N5 NEGATIVE CONTROL: without the delivery-evidence erasure it is left behind', async () => {
    const x = await world();
    await rewrite(REACH, '  DELETE FROM voice_private.distribution_delivery_evidence d WHERE d.user_id = u AND d.package_id = ANY (v_packages);\n', '');
    await deleteConversation(x.user, x.session);
    assert.equal((await held(x)).deliveryEvidence, 2, 'disabled: the evidence of deleted packages stays');
  });

  await scenario('N6 NEGATIVE CONTROL: without the re-arm generalisation a run held by PUBLIC and VOICE stays held after the call ends', async () => {
    const x = await world();
    await independentArtifact(x);
    const live = await callRecording(x.user, x.session, { live: true });
    await revert(REARMABLE);
    await revert(REARM);
    const { run, end } = await deleteConversation(x.user, x.session);
    assert.deepEqual(end.residue_classes, ['PUBLIC', 'VOICE']);
    await endCall(live.call);
    await finaliseRecording(live.recording);
    assert.equal((await workerCycle()).includes(run), false, 'disabled: never re-armed');
    await owner();
    assert.equal(await count('SELECT count(*) FROM voice_private.recordings WHERE session_id = $1', [x.session]), 2, 'disabled: the recordings stay');
  });

  await scenario('N7 NEGATIVE CONTROL: outside the reach the four Public guards refuse the same DELETE', async () => {
    const x = await world();
    await owner();
    const [{ mv }] = await rows('SELECT id mv FROM public.publication_package_manifest_versions WHERE experience_id = $1', [x.experience]);
    const attempts = async () => {
      await rejected(() => q('DELETE FROM public.public_experience_lifecycle_events WHERE experience_id = $1', [x.experience]), ['55000']);
      await rejected(() => q('DELETE FROM public.publication_package_item_provenance WHERE manifest_version_id = $1', [mv]), ['55000']);
      await rejected(() => q('DELETE FROM public.public_identity_commands WHERE actor_user_id = $1', [x.user]), ['55000']);
    };
    await q("SELECT set_config('cognition.replay_reach', txid_current()::text, true)");
    await attempts();                                   // the reach's setting alone
    await q("SELECT set_config('cognition.erasure', txid_current()::text, true)");
    await attempts();                                   // and an erasure's setting, without the Personal erasure gate
    await q("SELECT set_config('cognition.replay_reach', '', true)");
    await q("SELECT set_config('cognition.erasure', '', true)");
    assert.ok((await held(x)).lifecycle > 0, 'nothing was deleted');
  });

  await scenario('N8 NEGATIVE CONTROL: a new location (Replay id, stored key, Public reference) fails the censuses', async () => {
    await owner();
    await q('CREATE TABLE voice_private.isr_c5_probe (replay_version_id uuid, storage_key text)');
    await q('CREATE TABLE public.isr_c5_probe_ref (experience_id uuid REFERENCES public.public_experiences (id))');
    assert.deepEqual((await replayCensus()).unclassified, ['voice_private.isr_c5_probe'], 'the Replay census names it');
    assert.deepEqual((await storageCensus()).unclassified, ['voice_private.isr_c5_probe'], 'the storage census names it');
    assert.deepEqual((await bridgeCensus()).unclassified, ['isr_c5_probe_ref'], 'the Public census names it');
  });
}

runVerifier('0254', async (setStage) => {
  await rt.client.connect();
  await q("SET lock_timeout = '10s'");
  await q("SET statement_timeout = '180s'");
  await owner();
  const report = createScenarioReport('0254', { query: q, restore: () => owner() });
  const gates = async () => JSON.stringify(await rows('SELECT * FROM voice_private.voice_launch_capability_states ORDER BY 1'));
  const gatesBefore = await gates();
  setStage('catalogue');
  await catalogue(report);
  setStage('behaviour');
  const restore0342 = await withoutPartRefusal0342(q, rows); // R3 WP6 (0342, `QAN-BL-REPLAY-SEL-01`, 2027-01-01; a declared re-anchor)
  await behaviour(report);
  await owner();
  await restore0342();
  setStage('after');
  await report.section('Z after every scenario: nothing was committed', async () => {
    await owner();
    assert.equal(await count("SELECT count(*) FROM cognition_private.erasure_runs WHERE origin = 'OWNER_DELETION' AND subject_kind = 'SESSION'"), 0);
    assert.equal(await count("SELECT count(*) FROM cognition_private.decision_records WHERE reason_code = 'COPIES_OUTSIDE_QANDEEL'"), 0);
    assert.equal(await gates(), gatesBefore, 'the operator gates as they were');
  });
  report.print();
  report.assertAllPassed();
}, () => rt.client.end().catch(() => undefined));
