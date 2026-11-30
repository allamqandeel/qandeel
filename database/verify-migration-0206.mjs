// Real-PostgreSQL verifier for migration 0206 (S8B-07 CP2-A.2 CP-β.3, the server's video-grade audio for a private
// Replay export; the PO's Q-1 – Q-5, 2026-11-29, record §22.12).
//
//   C1  catalogue: the layout relation (keys NOT NULL, the account cascade, the immutability guard, nothing references
//       it, the coverage registry); no role holds any privilege on it; the two new definers are postgres-owned, pinned
//       and the Replay pool role's only, the two helpers nobody's; the request's wire names no key; the 0196 rules still
//       hold (one writer, one admission lock, no dynamic SQL, no public function named replay, the Replay census 36);
//       the kind CHECKs; every gate closed, REPLAY_AUDIO_DISTRIBUTION with them; 0206 follows 0205, forward-only
//   E1  the layout is the phone's presentation clock (recomputed here from the plan with the phone's own rule), stored
//       once and immutable; the ledger, the reuse, a different layout refused, the pace errors storing nothing
//   E2  readability: FINALIZED only, DOWNLOAD / SHARE_EXTERNALLY only, AUTHORIZED_FOR_DELIVERY only, the gate, the
//       owner only, CURRENT only (the proven reason in DETAIL); a direct 0196 request with no layout; a live call
//   E5  the revalidation: the same command again answers its own set (READY, or EXPIRED once the parts' 58 minutes
//        passed) only while the source is current, refuses it first otherwise, and makes nothing
//   E3  the worker: the 0196 job read answers an export's JOB row only; the export job read names the part, its runs at
//       their presentation starts, their plan rows and only the intersecting STORED segments; another lease nothing;
//       completion, read and status; the gate revoked mid-job fails the set and the read
//   E4  AR-07 parts: a 25-minute call is cut on the grid at 20 minutes; a call with a pause is cut inside the pause
//
// Every scenario runs inside one transaction that is rolled back. The I-06C package and authorization rows are fixture
// surgery (session_replication_role = replica: no I-06C delivery path exists to make them, QAN-BL-PRIV-06), and the voice
// gate is opened only inside that transaction. No media byte exists anywhere: objects are rows only.
import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import process from 'node:process';
import { createPersonalReplayRuntime, runVerifier } from './replay-personal-verifier-support.mjs';
import { createScenarioReport } from './verifier-scenarios.mjs';
import { fixtureCall } from './live-call-0189-anchor.mjs';
import { distributionDeliveryApplied } from './replay-rb2-census.mjs';

const M0205 = '0205_intel_live_01_replay_attention_read_v1.sql';
const M0206 = '0206_s8b_07_replay_export_audio_v1.sql';
const POOL = 'qandeel_replay_media';
const GATE = 'REPLAY_AUDIO_DISTRIBUTION';
const rt = createPersonalReplayRuntime(process.env.DATABASE_URL);
const { q, rows, asRole } = rt;
const owner = () => asRole('postgres');

const F = Object.freeze({
  EXPORT: 'public.server_request_transient_export_audio_v1(uuid,uuid,uuid,integer[])',
  EXPORT_JOB: 'public.server_read_transient_export_job_v1(uuid,uuid)',
});
const HELPERS = Object.freeze(['voice_private.guard_export_audio_layout_v1()', 'voice_private.transient_export_layout_v1(uuid,uuid,integer[])']);
const LAYOUTS = 'voice_private.export_audio_layouts';
const NO_KEY = /storage_key|object_key|url|path|bucket|recording_id|_text$|^text|transcript|content|body|digest/u;
const DIGEST = (c) => `sha256:${c.repeat(64)}`;
const num = (v) => (v === null || v === undefined ? v : Number(v));
const nums = (a) => (a ?? []).map(Number);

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
async function service(sql, values = []) {
  await asRole('service_role');
  const result = await rows(sql, values);
  await owner();
  return result;
}

// ------------------------------------------------------------------ fixtures (direct rows, as verify-0196; the definers are proven there)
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
/** A sealed call recording; `tracks` maps USER / QANDEEL to [a, b] stored segments. */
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
/** A Replay of moments [first, last], previewed and (unless `finalize` is false) FINALIZED. */
async function replayOf(user, session, first, last, { finalize = true } = {}) {
  const created = await rt.create(user, randomUUID(), session, first, last);
  assert.equal(created.outcome, 'CREATED', `fixture: the draft is created (${created.outcome})`);
  const previewed = await rt.preview(user, randomUUID(), created.replay_id, created.draft_revision);
  assert.equal(previewed.outcome, 'PREVIEW_READY', `fixture: the draft previews (${previewed.outcome})`);
  if (finalize) {
    const finalized = await rt.finalize(user, randomUUID(), created.replay_id, previewed.replay_version_id);
    assert.equal(finalized.outcome, 'FINALIZED', `fixture: the version is finalized (${finalized.outcome})`);
  }
  return { replay: created.replay_id, version: previewed.replay_version_id };
}
/**
 * verify-0196's three-run Replay, finalized: a note (run 1), text, a call with a MIX and a 16 s HELD (run 2), text, a
 * second call (run 3, CROSS_RECORDING). Two TEXT items, two CROSS_RECORDING boundaries.
 */
async function threeRunReplay({ user = null, finalize = true } = {}) {
  const A = user ?? await human();
  const session = await newSession(A);
  const note = await noteRecording(A, session);
  const c1 = await callRecording(A, session, { USER: [[0, 4000], [4000, 9000], [20000, 26000]], QANDEEL: [[2000, 6000], [30000, 40000]] });
  const c2 = await callRecording(A, session, { USER: [[0, 3000]], QANDEEL: [] });
  await conversation(A, session, withTail([
    { role: 'USER', units: 1, voice: { recording: note, modality: 'VOICE_NOTE', a: 0, b: 3000 }, duration: 3000 },
    { role: 'ASSISTANT', units: 1 },
    { role: 'USER', units: 1, voice: { recording: c1.recording, modality: 'LIVE_CALL_SPEECH', a: 1000, b: 3000 } },
    { role: 'ASSISTANT', units: 1, voice: { recording: c1.recording, modality: 'LIVE_CALL_SPEECH', a: 2500, b: 5000 } },
    { role: 'USER', units: 1, voice: { recording: c1.recording, modality: 'LIVE_CALL_SPEECH', a: 21000, b: 25000 } },
    { role: 'ASSISTANT', units: 1 },
    { role: 'USER', units: 1, voice: { recording: c2.recording, modality: 'LIVE_CALL_SPEECH', a: 500, b: 2500 } }]));
  await rt.setGate();
  const r = await replayOf(A, session, 1, 7, { finalize });
  return { user: A, session, note, c1, c2, ...r };
}
const PACES = [4000, 5000];
// Run 1 at 0 (3000 ms); TEXT 4000; pause 1500 → run 2 at 8500 (9500 ms); TEXT 5000; pause 1500 → run 3 at 24500 (2000 ms).
const THREE_RUN_LAYOUT = { offsets: [0, 8500, 24500], ends: [26500] };

/** An I-06C package version of `r` (and its authorization unless `authorized` is false): fixture surgery, see the header. */
async function packageOf(r, { destination = 'DOWNLOAD', authorized = true } = {}) {
  const id = randomUUID();
  await owner();
  await q("SET LOCAL session_replication_role = 'replica'");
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
  if (authorized) {
    const publish = destination === 'PUBLISH_TO_PUBLIC_WORLD';
    await q(`INSERT INTO public.replay_distribution_authorizations (distribution_package_version_id, destination_action, replay_id,
               replay_version_id, authorized_by_user_id, authority_request_fingerprint, effective_approval_count, distribution_state,
               safety_state, moderation_state, entitlement_state, feature_state, launch_state, prerequisite_clearance_basis,
               published_experience_version_id, authorized_at)
             VALUES ($1, $2, $3, $4, $5, $6, 0, $7, 'SAFETY_ALLOW', 'MODERATION_ALLOW', 'ENTITLED', 'FEATURE_ENABLED', 'LAUNCH_CLEARED',
                     'verify-0206 fixture', $8, clock_timestamp())`,
    [id, destination, r.replay, r.version, r.user, DIGEST('f'), publish ? 'PUBLIC_PUBLICATION_COMMITTED' : 'AUTHORIZED_FOR_DELIVERY',
      publish ? randomUUID() : null]);
  }
  await q("SET LOCAL session_replication_role = 'origin'");
  return id;
}
async function gate(open) {
  await owner();
  await rows(`SELECT * FROM voice_private.set_voice_launch_capability_v1($1, $2, $3, 'verify-0206', 'real-PostgreSQL proof')`,
    [GATE, open ? 'ENABLED' : 'DISABLED', open ? 'SATISFIED' : 'UNSATISFIED']);
}
// RE-ANCHORED by S8B-07 CP2-B (migration 0207 B, the PO's "FINAL EXECUTION AUTHORIZATION", 2026-11-30; a declared
// re-anchor): a REPLAY_EXPORT part becomes READY only with its audio fingerprint, which the worker records under the lease
// before the completion. The 26 500 ms last part is covered by 1243 AAC units (verify-migration-0207 proves the rule).
async function fingerprinted(job, keptUnits = 1243) {
  if (!(await distributionDeliveryApplied(rows))) return;
  assert.equal((await tm('SELECT public.server_record_export_audio_fingerprint_v1($1, $2, $3, $4, $5, 1, $6) AS ok',
    [job.id, job.lease_id, keptUnits, DIGEST('b'), DIGEST('c'), DIGEST('d')]))[0].ok, true, 'the part is fingerprinted');
}
const exportAudio = (user, pkg, paces, command = randomUUID()) =>
  tm('SELECT * FROM public.server_request_transient_export_audio_v1($1, $2, $3, $4::integer[])', [user, pkg, command, paces]);
async function layoutOf(user, pkg) {
  await owner();
  return (await rows(`SELECT * FROM ${LAYOUTS} WHERE user_id = $1 AND package_id = $2`, [user, pkg]))[0] ?? null;
}
async function artifactsOf(user, kind = 'REPLAY_EXPORT') {
  await owner();
  return rows(`SELECT * FROM voice_private.transient_media_artifacts WHERE user_id = $1 AND owner_kind = $2
                ORDER BY generation, run_ordinal`, [user, kind]);
}
async function claimSet(set) {
  const claimed = await tm('SELECT * FROM public.server_claim_transient_media_jobs_v1(25)');
  await owner();
  return rows(`SELECT id, lease_id, expected_duration_ms FROM voice_private.transient_media_artifacts
                WHERE set_id = $1 AND job_state = 'RUNNING' AND id = ANY($2::uuid[]) ORDER BY run_ordinal`,
  [set, claimed.map((c) => c.job_id)]);
}
const exportJob = (job, lease) => tm(`SELECT * FROM public.server_read_transient_export_job_v1($1, $2)`, [job, lease]);
const readOf = (user, artifact) => tm('SELECT * FROM public.server_read_transient_media_v1($1, $2)', [user, artifact]);
const checkOf = async (user, artifact) => (await tm('SELECT * FROM public.server_check_transient_media_v1($1, $2)', [user, artifact]))[0];

/**
 * The phone's presentation clock (`replayPresentationClock`, `boundaryPauseMs`), recomputed here from the plan: each TEXT
 * item for its pace; before every later run its boundary pause (SAME_RECORDING ≤ 3000 ms real, otherwise 1500 ms;
 * CROSS_RECORDING 1500 ms); each run for its 0196 file length (`transient_plan_runs_v1`). Independent of 0206's walk:
 * the run lengths come from 0196, not from 0206's held spans.
 */
async function phoneClock(r, paces) {
  await owner();
  const plan = await rows(`SELECT row_kind, entry_ordinal, elapsed_ms, boundary_kind
                             FROM public.resolve_replay_version_audio_plan_v1($1, $2)
                            WHERE row_kind IN ('RUN', 'TEXT', 'BOUNDARY') ORDER BY entry_ordinal, row_kind <> 'RUN'`, [r.user, r.version]);
  const lengths = (await rows('SELECT expected_duration_ms FROM voice_private.transient_plan_runs_v1($1, $2) ORDER BY run_ordinal',
    [r.user, r.version])).map((x) => Number(x.expected_duration_ms));
  let cursor = 0;
  let texts = 0;
  let pending = null;
  const offsets = [];
  for (const row of plan) {
    if (row.row_kind === 'TEXT') { cursor += paces[texts]; texts += 1; continue; }
    if (row.row_kind === 'BOUNDARY') { pending = row; continue; }
    if (offsets.length > 0) {
      assert.ok(pending, 'a later run follows a boundary');
      const elapsed = num(pending.elapsed_ms);
      cursor += pending.boundary_kind === 'SAME_RECORDING' && elapsed !== null && elapsed <= 3000 ? elapsed : 1500;
      pending = null;
    }
    offsets.push(cursor);
    cursor += lengths[offsets.length - 1];
  }
  assert.equal(texts, paces.length, 'one pace per TEXT item');
  return { offsets, durationMs: cursor };
}

// ------------------------------------------------------------------ catalogue
async function verifyCatalogue(report) {
  await report.section('C1a the layout: keys NOT NULL, the account cascade, the guard, nothing references it, the registry', async () => {
    await owner();
    for (const c of ['user_id', 'package_id', 'replay_version_id', 'text_pace_ms', 'run_offsets_ms', 'part_ends_ms', 'layout_digest', 'created_at']) {
      const [{ nn }] = await rows('SELECT a.attnotnull nn FROM pg_attribute a WHERE a.attrelid = $1::regclass AND a.attname = $2', [LAYOUTS, c]);
      assert.equal(nn, true, `${LAYOUTS}.${c} is NOT NULL`);
    }
    const cols = (await rows(`SELECT a.attname FROM pg_attribute a WHERE a.attrelid = $1::regclass AND a.attnum > 0 AND NOT a.attisdropped`,
      [LAYOUTS])).map((r) => r.attname);
    assert.ok(!cols.some((c) => /key|url|path|text$|recording|transcript|content/u.test(c)), 'the layout holds numbers only: no key, text or recording');
    const [{ pk }] = await rows("SELECT pg_get_constraintdef(oid) pk FROM pg_constraint WHERE conname = 'export_audio_layouts_pk'");
    assert.equal(pk, 'PRIMARY KEY (user_id, package_id)', 'once per package');
    const own = await rows(`SELECT confrelid::regclass::text ref, confdeltype del FROM pg_constraint WHERE contype = 'f' AND conrelid = $1::regclass`, [LAYOUTS]);
    assert.deepEqual(own.map((r) => [r.ref, r.del]), [['users', 'c']], 'the layout references only the account, ON DELETE CASCADE');
    assert.deepEqual(await rows("SELECT conrelid::regclass::text rel FROM pg_constraint WHERE contype = 'f' AND confrelid = $1::regclass", [LAYOUTS]), [],
      'nothing references the layout');
    const [{ enabled }] = await rows("SELECT tgenabled enabled FROM pg_trigger WHERE tgname = 'export_audio_layouts_guard'");
    assert.equal(enabled, 'O', 'the immutability guard is enabled');
    const reg = await rows(`SELECT relation, coverage FROM account_erasure_private.coverage_registry
                             WHERE relation LIKE 'voice_private.transient%' OR relation LIKE 'voice_private.export%' ORDER BY 1`);
    // RE-ANCHORED by S8B-07 CP2-B (migration 0207, 2026-11-30; a declared re-anchor): 0207's export fingerprints share the
    // prefix and go with the account row as well (verify-migration-0207 proves its five registry rows; the delivery window
    // joined them at the Product Owner's D2 (a), 2026-11-30).
    const delivery = await distributionDeliveryApplied(rows);
    const fingerprints = delivery ? [['voice_private.export_audio_fingerprints', 'ACCOUNT_CASCADE']] : [];
    const windows = delivery ? [['voice_private.export_delivery_windows', 'ACCOUNT_CASCADE']] : [];
    assert.deepEqual(reg.map((r) => [r.relation, r.coverage]), [ ...fingerprints, ['voice_private.export_audio_layouts', 'ACCOUNT_CASCADE'], ...windows,
      ['voice_private.transient_media_artifacts', 'ACCOUNT_CASCADE'], ['voice_private.transient_media_requests', 'ACCOUNT_CASCADE']]);
    for (const name of ['transient_media_artifacts_kind_check', 'transient_media_requests_kind_check']) {
      const [{ def }] = await rows('SELECT pg_get_constraintdef(oid) def FROM pg_constraint WHERE conname = $1', [name]);
      assert.match(def, /REPLAY_EXPORT/u, `${name} admits REPLAY_EXPORT`);
      assert.equal((def.match(/'REPLAY_PLAYBACK'/gu) ?? []).length, 1, `${name} keeps REPLAY_PLAYBACK`);
    }
    const [{ def }] = await rows("SELECT pg_get_constraintdef(oid) def FROM pg_constraint WHERE conname = 'transient_media_artifacts_kind_check'");
    assert.match(def, /owner_kind = 'REPLAY_EXPORT'::text\) AND \(recording_id IS NULL\) AND \(replay_version_id IS NOT NULL\) AND \(subject_id <> replay_version_id\) AND \(run_ordinal >= 1\)/u,
      'an export names its version and its package, never a recording');
  });

  await report.section('C1b ACL: no role on the layout; the two definers the pool role\'s only; the helpers nobody\'s; no key on the request\'s wire', async () => {
    await owner();
    for (const role of ['anon', 'authenticated', 'service_role', POOL]) {
      const [{ any }] = await rows('SELECT has_table_privilege($1, $2, $3) "any"', [role, LAYOUTS, 'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER']);
      assert.equal(any, false, `${role} holds no privilege on ${LAYOUTS}`);
    }
    for (const fn of [...Object.values(F), ...HELPERS]) {
      const [p] = await rows('SELECT pg_get_userbyid(proowner) AS owner, prosecdef, proconfig FROM pg_proc WHERE oid = $1::regprocedure', [fn]);
      assert.equal(p.owner, 'postgres', `${fn} is postgres-owned`);
      assert.equal(p.prosecdef, true, `${fn} is SECURITY DEFINER`);
      assert.ok((p.proconfig ?? []).some((c) => c === 'search_path=' || c === 'search_path=""'), `${fn} pins search_path`);
      for (const role of ['public', 'anon', 'authenticated', 'service_role', POOL]) {
        assert.equal(await rt.canExecute(role, fn), role === POOL && Object.values(F).includes(fn), `${role} on ${fn}`);
      }
    }
    const cols = await rt.resultColumns(F.EXPORT);
    assert.deepEqual(cols, ['set_id', 'artifact_id', 'run_ordinal', 'generation', 'job_state', 'failure_class', 'expected_duration_ms',
      'duration_ms', 'readable_for_ms', 'reason'], 'the export request answers as the 0196 request');
    assert.deepEqual(cols.filter((c) => NO_KEY.test(c)), [], 'V-18: no key, URL, path, text, recording or digest');
    assert.ok((await rt.resultColumns(F.EXPORT_JOB)).includes('storage_key'), 'the worker\'s read names its keys, server side only');
  });

  await report.section('C1c the 0196 rules hold: one writer, one admission lock, no dynamic SQL, no public replay function, the census 36', async () => {
    await owner();
    const writers = (await rows(`SELECT p.proname FROM pg_proc p
                                  WHERE p.prosrc ~* 'INSERT\\s+INTO\\s+voice_private\\.transient_media_artifacts' ORDER BY 1`)).map((r) => r.proname);
    assert.deepEqual(writers, ['server_request_transient_media_v1'], 'the export request inserts no artifact itself');
    const layoutWriters = (await rows(`SELECT p.proname FROM pg_proc p
                                        WHERE p.prosrc ~* 'INSERT\\s+INTO\\s+voice_private\\.export_audio_layouts' ORDER BY 1`)).map((r) => r.proname);
    assert.deepEqual(layoutWriters, ['server_request_transient_export_audio_v1'], 'one writer of the layout');
    const src = (await rows(`SELECT string_agg(p.prosrc, E'\\n') s FROM pg_proc p WHERE p.proname ~ 'transient|export_audio'`))[0].s;
    const ADMISSION = "pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('qandeel.transient-admission.v1', 0))";
    assert.equal(src.split(ADMISSION).length - 1, 1, 'exactly one admission lock, in the request');
    assert.doesNotMatch(src.split(ADMISSION).join(''), /retention_expires_at\s*=|UPDATE voice_private\.recordings|media_erasure_queue|pg_advisory|LOCK TABLE|\bEXECUTE\s/u,
      'no retention written, no shared queue, no other lock, no dynamic SQL');
    const replayFns = await rows(`SELECT p.proname FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
                                   WHERE n.nspname = 'public' AND p.proname ~ 'transient|export_audio' AND p.proname ~ 'replay'`);
    assert.deepEqual(replayFns, [], '0169 A03: no new public function is named replay');
    const [{ n: replayTables }] = await rows(`SELECT count(*)::int n FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
        WHERE c.relkind = 'r' AND ((n.nspname = 'public' AND c.relname ~ '^replay') OR n.nspname = 'replay_private')`);
    assert.equal(replayTables, 36, '0169 A03: the Replay census is unchanged');
  });

  await report.section('C1d every gate closed, REPLAY_AUDIO_DISTRIBUTION with them; 0206 follows 0205, forward-only, replaces exactly four functions', async () => {
    await owner();
    const [{ n }] = await rows(`SELECT count(*)::int n FROM voice_private.voice_launch_capability_states
                                 WHERE feature_flag_state = 'DISABLED' AND launch_requirements_state = 'UNSATISFIED'`);
    assert.equal(n, 4, 'every voice gate DISABLED / UNSATISFIED');
    const [{ open }] = await rows('SELECT voice_private.capability_enabled_v1($1) open', [GATE]);
    assert.equal(open, false, `${GATE} is closed`);
    assert.deepEqual(await rows('SELECT * FROM replay_private.replay_launch_capability_states'), [], 'no Personal Replay gate state');
    const files = readdirSync(new URL('./migrations/', import.meta.url)).filter((f) => f.endsWith('.sql')).sort();
    const at = files.indexOf(M0206);
    assert.equal(files[at - 1], M0205, 'exactly 0206 follows 0205');
    // RE-ANCHORED by S8B-07 CP2-B (the PO's FINAL EXECUTION AUTHORIZATION, 2026-11-30): 0207 follows 0206.
    assert.equal(files[at + 1], '0207_s8b_07_replay_distribution_delivery_v1.sql', 'exactly 0207 follows 0206');
    const sql = readFileSync(new URL(`./migrations/${M0206}`, import.meta.url), 'utf8').replace(/\r\n/gu, '\n');
    const code = sql.replace(/^\s*--.*$/gmu, '');
    const outside = code.replace(/\$\$[\s\S]*?\$\$/gu, '$$$$');
    assert.equal((outside.match(/^BEGIN;$/gmu) ?? []).length, 1);
    assert.equal((outside.match(/^COMMIT;$/gmu) ?? []).length, 1);
    assert.doesNotMatch(code, /GRANT [^;]*TO (?:anon|authenticated|service_role|PUBLIC)\b/u, 'no client role is granted anything');
    assert.doesNotMatch(code, /DROP FUNCTION|DROP TABLE|set_voice_launch_capability_v1\(|set_replay_launch_capability_v1\(/u, 'nothing dropped, no gate set');
    assert.deepEqual([...outside.matchAll(/CREATE OR REPLACE FUNCTION ([a-z_.0-9]+)/gu)].map((m) => m[1]).sort(), [
      'public.server_read_transient_media_job_v1', 'public.server_request_transient_media_v1',
      'voice_private.transient_source_readable_v1', 'voice_private.transient_unavailable_reason_v1'], 'exactly the four declared 0196 functions are replaced');
    assert.deepEqual([...outside.matchAll(/ALTER TABLE ([a-z_.]+) (DROP|ADD) CONSTRAINT ([a-z_]+)/gu)].map((m) => `${m[1]} ${m[2]} ${m[3]}`), [
      'voice_private.transient_media_artifacts DROP transient_media_artifacts_kind_check', 'voice_private.transient_media_artifacts ADD transient_media_artifacts_kind_check',
      'voice_private.transient_media_requests DROP transient_media_requests_kind_check', 'voice_private.transient_media_requests ADD transient_media_requests_kind_check'],
    'only the two kind CHECKs are widened');
  });
}

// ------------------------------------------------------------------ the rolled-back behaviour
async function verifyBehaviour(report) {
  await owner();
  await q('BEGIN');
  try {
    await report.isolated('E1 the layout is the phone\'s presentation clock; stored once, immutable; the ledger and the reuse; a different layout refused', async () => {
      const r = await threeRunReplay();
      const pkg = await packageOf(r);
      await gate(true);
      const command = randomUUID();
      const set = await exportAudio(r.user, pkg, PACES, command);
      assert.deepEqual(set.map((x) => [x.run_ordinal, x.generation, x.job_state, num(x.expected_duration_ms), x.reason]),
        [[1, 1, 'PENDING', 26500, null]], 'one part of the whole presentation (26.5 s < 20 min)');
      const layout = await layoutOf(r.user, pkg);
      assert.deepEqual([nums(layout.run_offsets_ms), nums(layout.part_ends_ms), layout.text_pace_ms, layout.replay_version_id],
        [THREE_RUN_LAYOUT.offsets, THREE_RUN_LAYOUT.ends, PACES, r.version]);
      assert.match(layout.layout_digest, /^sha256:[0-9a-f]{64}$/u);
      const phone = await phoneClock(r, PACES);
      assert.deepEqual([phone.offsets, phone.durationMs], [THREE_RUN_LAYOUT.offsets, 26500], 'the phone\'s clock, recomputed from the plan, is the layout');
      const [a] = await artifactsOf(r.user);
      assert.deepEqual([a.owner_kind, a.subject_id, a.replay_version_id, a.recording_id, a.run_ordinal], ['REPLAY_EXPORT', pkg, r.version, null, 1]);
      const [{ e }] = await rows('SELECT min(retention_expires_at) e FROM voice_private.recordings WHERE id = ANY($1::uuid[])',
        [[r.note, r.c1.recording, r.c2.recording]]);
      assert.ok(a.expires_at <= e, 'bounded by the earliest recording');
      assert.equal((await rows('SELECT count(*)::int n FROM voice_private.transient_media_erasures WHERE storage_key = $1', [a.storage_key]))[0].n, 1,
        'the key is in the Replay erasure ledger before any byte exists');
      // The ledger: the same command → the same set; a new command → the live set reused; a playback set is another kind.
      assert.equal((await exportAudio(r.user, pkg, PACES, command))[0].artifact_id, set[0].artifact_id, 'the same command → the same set');
      assert.equal((await exportAudio(r.user, pkg, PACES))[0].artifact_id, set[0].artifact_id, 'rule (b): the live set is reused');
      const playback = await tm('SELECT * FROM public.server_request_transient_media_v1($1, $2, $3, $4)', [r.user, 'REPLAY_PLAYBACK', r.version, randomUUID()]);
      assert.equal(playback.length, 3, 'playback of the same version keeps its own three runs');
      assert.ok(playback.every((p) => p.set_id !== set[0].set_id));
      // A different layout for the same package is refused, never replaced; the same command under another kind too.
      await rejected(() => exportAudio(r.user, pkg, [4000, 5001]), ['P0001'], /EXPORT_LAYOUT_MISMATCH/u);
      await rejected(() => tm('SELECT * FROM public.server_request_transient_media_v1($1, $2, $3, $4)', [r.user, 'REPLAY_PLAYBACK', r.version, command]),
        ['P0001'], /COMMAND_REUSED/u);
      assert.deepEqual(nums((await layoutOf(r.user, pkg)).part_ends_ms), [26500], 'the first layout stays');
      assert.equal((await artifactsOf(r.user)).length, 1, 'nothing new');
      await rejected(() => q(`UPDATE ${LAYOUTS} SET part_ends_ms = '{1}' WHERE package_id = $1`, [pkg]), ['42501'], /TRANSIENT_MEDIA_IMMUTABLE/u);
    });

    await report.isolated('E1b the paces: one per TEXT item, inside [3500, 12000]; a wrong one stores nothing', async () => {
      const r = await threeRunReplay();
      const pkg = await packageOf(r);
      await gate(true);
      for (const paces of [[4000], [4000, 5000, 6000], [3499, 5000], [4000, 12001], [4000, null]]) {
        await rejected(() => exportAudio(r.user, pkg, paces), ['22023'], /TRANSIENT_REQUEST_INVALID/u);
      }
      await rejected(() => exportAudio(r.user, pkg, null), ['22023'], /TRANSIENT_REQUEST_INVALID/u);
      await rejected(() => exportAudio(r.user, pkg, Array(10001).fill(4000)), ['22023'], /TRANSIENT_REQUEST_INVALID/u);
      assert.equal(await layoutOf(r.user, pkg), null, 'no layout stored');
      assert.deepEqual(await artifactsOf(r.user), [], 'no artifact');
      // The bounds are inclusive.
      const set = await exportAudio(r.user, pkg, [3500, 12000]);
      assert.deepEqual(nums((await layoutOf(r.user, pkg)).run_offsets_ms), [0, 3000 + 3500 + 1500, 3000 + 3500 + 1500 + 9500 + 12000 + 1500]);
      assert.equal(num(set[0].expected_duration_ms), 3000 + 3500 + 1500 + 9500 + 12000 + 1500 + 2000);
    });

    await report.isolated('E2 readability: FINALIZED, DOWNLOAD / SHARE_EXTERNALLY, AUTHORIZED_FOR_DELIVERY, the gate, the owner, CURRENT; a live call', async () => {
      const r = await threeRunReplay();
      const B = await human();
      const draft = await threeRunReplay({ user: r.user, finalize: false });
      const packages = {
        download: await packageOf(r),
        share: await packageOf(r, { destination: 'SHARE_EXTERNALLY' }),
        publish: await packageOf(r, { destination: 'PUBLISH_TO_PUBLIC_WORLD' }),
        unauthorized: await packageOf(r, { authorized: false }),
        preview: await packageOf(draft),
      };
      const refused = async (user, pkg, label) => {
        const error = await rejected(() => exportAudio(user, pkg, PACES), ['P0002'], /TRANSIENT_NOT_AVAILABLE/u);
        assert.equal(await layoutOf(user, pkg), null, `${label}: no layout`);
        return error;
      };
      // The gate first: closed, even a perfect package is refused, with no cause to name.
      assert.equal((await refused(r.user, packages.download, 'gate closed')).detail, '', 'a closed gate is no recording\'s cause');
      await gate(true);
      await refused(r.user, packages.preview, 'PREVIEW_READY');
      await refused(r.user, packages.publish, 'PUBLISH_TO_PUBLIC_WORLD');
      await refused(r.user, packages.unauthorized, 'not authorized');
      await refused(B, packages.download, 'another person');
      await refused(r.user, randomUUID(), 'no package');
      // A direct 0196 request of the kind, with no layout: no set.
      await rejected(() => tm('SELECT * FROM public.server_request_transient_media_v1($1, $2, $3, $4)', [r.user, 'REPLAY_EXPORT', packages.download, randomUUID()]),
        ['P0002'], /TRANSIENT_NOT_AVAILABLE/u);
      assert.deepEqual(await artifactsOf(r.user), [], 'nothing created by any refusal');
      assert.equal((await exportAudio(r.user, packages.share, PACES)).length, 1, 'SHARE_EXTERNALLY is an export destination');
      // A live call: refused (RT-1), nothing new.
      await owner();
      const live = await fixtureCall(q, rows, { id: randomUUID(), user: r.user, session: r.session, startedAt: new Date().toISOString() });
      await rejected(() => exportAudio(r.user, packages.download, PACES), ['P0001'], /LIVE_CALL_ACTIVE/u);
      assert.equal((await artifactsOf(r.user)).length, 1);
      await q(`UPDATE voice_private.calls SET state = 'ENDED', end_reason = 'USER_ENDED', ended_at = clock_timestamp(), grace_until = NULL,
                 seat_lease_until = NULL WHERE id = $1`, [live]);
      assert.equal((await exportAudio(r.user, packages.download, PACES)).length, 1, 'allowed once the call ended');
      // CURRENT only: the owner deletes a source recording → refused, with the proven reason.
      const s = await threeRunReplay({ user: r.user });
      const pkg = await packageOf(s);
      await service('SELECT * FROM public.server_delete_voice_recording_v1($1, $2)', [s.user, s.c2.recording]);
      assert.equal((await refused(s.user, pkg, 'not CURRENT')).detail, 'DELETED', 'every unreadable source was deleted by its owner');
    });

    await report.isolated('E3 the worker: the job read answers the JOB row only; the export read names the part, its runs, their plan rows and segments', async () => {
      const r = await threeRunReplay();
      const pkg = await packageOf(r);
      await gate(true);
      const [part] = await exportAudio(r.user, pkg, PACES);
      const [job] = await claimSet(part.set_id);
      const head = await tm('SELECT * FROM public.server_read_transient_media_job_v1($1, $2)', [job.id, job.lease_id]);
      assert.deepEqual(head.map((x) => [x.entry, x.owner_kind, x.generation, x.storage_key, num(x.expected_duration_ms)]),
        [['JOB', 'REPLAY_EXPORT', 1, null, 26500]], 'the 0196 read names no input of an export');
      const inputs = await exportJob(job.id, job.lease_id);
      const [j] = inputs.filter((x) => x.entry === 'JOB');
      assert.deepEqual([j.run_ordinal, num(j.clock_start_ms), num(j.clock_end_ms), num(j.expected_duration_ms), j.generation], [1, 0, 26500, 26500, 1]);
      assert.equal(num(j.offset_ms), 26500, 'the JOB row names the presentation\'s end: the last part has no tail');
      assert.match(j.storage_key, /^voice-transient\/[0-9a-f-]{36}$/u);
      assert.deepEqual(inputs.filter((x) => x.entry === 'RUN').map((x) => [x.run_ordinal, num(x.offset_ms), num(x.clock_start_ms), num(x.clock_end_ms)]),
        [[1, 0, 0, 3000], [2, 8500, 1000, 25000], [3, 24500, 500, 2500]], 'every run at its presentation start');
      assert.deepEqual(inputs.filter((x) => x.entry === 'HELD').map((x) => [x.run_ordinal, num(x.elapsed_ms)]), [[2, 16000]]);
      assert.equal(inputs.filter((x) => x.entry === 'MIX').length, 1);
      await owner();
      const expected = new Set((await rows(`SELECT o.storage_key FROM voice_private.recording_objects o
          WHERE (o.recording_id = $1) OR (o.recording_id = $3)
             OR (o.recording_id = $2 AND ((o.track = 'USER' AND o.segment_index IN (0, 2)) OR (o.track = 'QANDEEL' AND o.segment_index = 0)))`,
      [r.note, r.c1.recording, r.c2.recording])).map((x) => x.storage_key));
      assert.deepEqual(new Set(inputs.filter((x) => x.entry === 'SEGMENT').map((x) => x.storage_key)), expected,
        'C-B4: only the segments that intersect an AUDIBLE span (USER [4000, 9000) and QANDEEL [30000, 40000) never named)');
      assert.deepEqual(await exportJob(job.id, randomUUID()), [], 'another lease reads nothing');
      const l = await threeRunReplay();
      const [pb] = await tm('SELECT * FROM public.server_request_transient_media_v1($1, $2, $3, $4)', [l.user, 'REPLAY_PLAYBACK', l.version, randomUUID()]);
      const [pj] = await claimSet(pb.set_id);
      assert.deepEqual(await exportJob(pj.id, pj.lease_id), [], 'the export read answers an export job only');
      assert.ok((await tm('SELECT * FROM public.server_read_transient_media_job_v1($1, $2)', [pj.id, pj.lease_id])).some((x) => x.entry === 'SEGMENT'),
        'playback\'s job read is unchanged');
      // Completion, read, status.
      await fingerprinted(job);
      assert.equal((await tm(`SELECT public.server_complete_transient_media_job_v1($1, $2, 1000, 26500, $3, 10, 5, 100, 3) AS o`,
        [job.id, job.lease_id, DIGEST('a')]))[0].o, 'READY');
      const [read] = await readOf(r.user, part.artifact_id);
      assert.deepEqual([read.storage_key, num(read.duration_ms)], [j.storage_key, 26500]);
      assert.equal((await checkOf(r.user, part.artifact_id)).readable, true);
      const B = await human();
      assert.deepEqual(await readOf(B, part.artifact_id), [], 'owner-exact');
      // The gate revoked: no read, no status, and a running part fails its set.
      await gate(false);
      assert.deepEqual(await readOf(r.user, part.artifact_id), [], 'a revoked gate serves nothing');
      assert.equal((await checkOf(r.user, part.artifact_id)).readable, false);
      await gate(true);
      const s = await threeRunReplay();
      const spkg = await packageOf(s);
      const [sp] = await exportAudio(s.user, spkg, PACES);
      const [sj] = await claimSet(sp.set_id);
      await gate(false);
      assert.deepEqual(await exportJob(sj.id, sj.lease_id), [], 'a revoked gate: no inputs');
      assert.equal((await tm(`SELECT public.server_complete_transient_media_job_v1($1, $2, 1000, 26500, $3, 10, 5, 100, 3) AS o`,
        [sj.id, sj.lease_id, DIGEST('a')]))[0].o, 'FAILED');
      assert.deepEqual((await artifactsOf(s.user)).map((x) => [x.job_state, x.failure_class]), [['FAILED', 'SOURCE_UNAVAILABLE']]);
    });

    await report.isolated('E4 AR-07 parts: 25 min of speech is cut on the grid at 20 min; a pause takes the cut; each part reads only its span', async () => {
      await gate(true);
      // One turn of 25 minutes: no silence → the grid point at 20 minutes.
      const A = await human();
      const sa = await newSession(A);
      const long = await callRecording(A, sa, { USER: [[0, 1_500_000]], QANDEEL: [] });
      await conversation(A, sa, withTail([{ role: 'USER', units: 1, voice: { recording: long.recording, modality: 'LIVE_CALL_SPEECH', a: 0, b: 1_500_000 } }]));
      await rt.setGate();
      const ra = { user: A, ...(await replayOf(A, sa, 1, 1)) };
      const set = await exportAudio(A, await packageOf(ra), []);
      assert.deepEqual(set.map((x) => [x.run_ordinal, num(x.expected_duration_ms)]), [[1, 1_200_000], [2, 300_000]]);
      assert.equal(new Set((await artifactsOf(A)).map((x) => x.plan_digest)).size, 2, 'each part has its own plan digest');
      // The PO's acceptance of CP-β.3: no silence near the limit is no failure and no loss. The cut goes through the turn;
      // the parts are the presentation end to end, and BOTH parts read the run that sounds across the cut, so each
      // encoder runs on through it (the first part's tail, the second's lead) and the junction is never heard.
      const aj = await claimSet(set[0].set_id);
      const aReads = await Promise.all(aj.map((x) => exportJob(x.id, x.lease_id)));
      assert.deepEqual(aReads.map((x) => x.filter((y) => y.entry === 'JOB').map((y) => [num(y.clock_start_ms), num(y.clock_end_ms), num(y.offset_ms)])[0]),
        [[0, 1_200_000, 1_500_000], [1_200_000, 1_500_000, 1_500_000]], 'the parts end to end, each knowing the presentation\'s end');
      assert.deepEqual(aReads.map((x) => x.filter((y) => y.entry === 'RUN').map((y) => [y.run_ordinal, num(y.offset_ms)])), [[[1, 0]], [[1, 0]]],
        'the one run sounding across the cut is read by both parts');
      // Two turns with a 10 s pause between them (presented 1.5 s): the cut is the latest grid point inside it.
      const B = await human();
      const sb = await newSession(B);
      const two = await callRecording(B, sb, { USER: [[0, 700_000]], QANDEEL: [[710_000, 1_400_000]] });
      await conversation(B, sb, withTail([
        { role: 'USER', units: 1, voice: { recording: two.recording, modality: 'LIVE_CALL_SPEECH', a: 0, b: 700_000 } },
        { role: 'ASSISTANT', units: 1, voice: { recording: two.recording, modality: 'LIVE_CALL_SPEECH', a: 710_000, b: 1_400_000 } }]));
      const rb = { user: B, ...(await replayOf(B, sb, 1, 2)) };
      const pkg = await packageOf(rb);
      const parts = await exportAudio(B, pkg, []);
      // 1400000 − 10000 + 1500 = 1391500; quiet [700000, 701500); floor((701500 − 64) / 64) × 64 = 701376 ≥ 700064.
      assert.deepEqual(nums((await layoutOf(B, pkg)).part_ends_ms), [701_376, 1_391_500]);
      assert.deepEqual(parts.map((x) => num(x.expected_duration_ms)), [701_376, 690_124]);
      assert.equal(701_376 % 64, 0, 'on the 64 ms grid');
      assert.deepEqual((await phoneClock(rb, [])).durationMs, 1_391_500, 'the phone\'s duration is the sum of the parts');
      const jobs = await claimSet(parts[0].set_id);
      const second = await exportJob(jobs[1].id, jobs[1].lease_id);
      const [j2] = second.filter((x) => x.entry === 'JOB');
      assert.deepEqual([num(j2.clock_start_ms), num(j2.clock_end_ms)], [701_376, 1_391_500]);
      assert.deepEqual(second.filter((x) => x.entry === 'RUN').map((x) => [x.run_ordinal, num(x.offset_ms)]), [[1, 0]], 'the run overlapping the part');
      assert.deepEqual(second.filter((x) => x.entry === 'HELD').map((x) => num(x.elapsed_ms)), [10_000]);
    });

    await report.isolated('E5 the revalidation before the commit: the same command asked again re-checks the SOURCE first and makes nothing; the parts\' lifetime is no bound', async () => {
      const r = await threeRunReplay();
      const pkg = await packageOf(r);
      await gate(true);
      const command = randomUUID();
      const [part] = await exportAudio(r.user, pkg, PACES, command);
      const [job] = await claimSet(part.set_id);
      await fingerprinted(job);
      assert.equal((await tm(`SELECT public.server_complete_transient_media_job_v1($1, $2, 1000, 26500, $3, 10, 5, 100, 3) AS o`,
        [job.id, job.lease_id, DIGEST('a')]))[0].o, 'READY');
      const before = (await artifactsOf(r.user)).length;
      const again = await exportAudio(r.user, pkg, PACES, command);
      assert.deepEqual(again.map((x) => [x.artifact_id, x.job_state]), [[part.artifact_id, 'READY']], 'the very parts, READY');
      // A render longer than the parts' 58 minutes on the server: the set has EXPIRED; the same command still answers it
      // (the source current), and nothing new is made — no artifact, no job, no live-call refusal for a known command.
      await owner();
      await q("SET LOCAL session_replication_role = 'replica'");
      await q('UPDATE voice_private.transient_media_artifacts SET expires_at = created_at + interval \'1 millisecond\' WHERE user_id = $1', [r.user]);
      await q("SET LOCAL session_replication_role = 'origin'");
      const expired = await exportAudio(r.user, pkg, PACES, command);
      assert.deepEqual(expired.map((x) => [x.artifact_id, x.job_state]), [[part.artifact_id, 'EXPIRED']], 'the same set, EXPIRED, still answered');
      assert.equal((await artifactsOf(r.user)).length, before, 'nothing new is made by the re-ask');
      // The source no longer current (the gate closed; the package's version superseded or deleted): refused first, 404.
      await gate(false);
      const shut = await rejected(() => exportAudio(r.user, pkg, PACES, command), ['P0002'], /TRANSIENT_NOT_AVAILABLE/u);
      assert.equal(shut.detail, '', 'a closed gate names no cause');
      await gate(true);
      await service('SELECT * FROM public.server_delete_voice_recording_v1($1, $2)', [r.user, r.c2.recording]);
      await rejected(() => exportAudio(r.user, pkg, PACES, command), ['P0002'], /TRANSIENT_NOT_AVAILABLE/u);
      assert.equal((await artifactsOf(r.user)).length, before, 'and still nothing new');
    });
  } finally {
    await q('ROLLBACK');
  }
}

runVerifier('0206', async (setStage) => {
  await rt.client.connect();
  await q("SET lock_timeout = '10s'");
  await q("SET statement_timeout = '120s'");
  const report = createScenarioReport('0206', { query: q, restore: () => owner() });
  setStage('catalogue');
  await verifyCatalogue(report);
  setStage('behaviour');
  await verifyBehaviour(report);
  report.print();
  report.assertAllPassed();
  await owner();
  const [{ open }] = await rows('SELECT voice_private.capability_enabled_v1($1) open', [GATE]);
  assert.equal(open, false, 'the run leaves the gate closed');
  const [{ n }] = await rows(`SELECT (SELECT count(*) FROM ${LAYOUTS}) + (SELECT count(*) FROM voice_private.transient_media_artifacts
                                WHERE owner_kind = 'REPLAY_EXPORT') AS n`);
  assert.equal(Number(n), 0, 'the run leaves nothing behind');
}, () => rt.client.end().catch(() => undefined));
