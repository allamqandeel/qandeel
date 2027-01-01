// Real-PostgreSQL verifier for migration 0209 (REPLAY-RECOVERY-01: the Product Owner's D-01 … D-10, 2026-12-01, and
// ANDEEL_REPLAY_RECOVERY_01_CONTROLLED_AMENDMENT_v1.0). Every scenario runs through the production bodies 0209 ships,
// inside a rolled-back transaction, with the PERSONAL_REPLAY gate set through its own operator function.
//
//   R00  catalogue: each of the twenty forward-replaced functions is its origin statement plus exactly the declared
//        edits, written in 0209 and live; the additive columns and the replaced CHECKs; the census stays 36; the new
//        surface is pinned, gated and exactly as wide as reviewed; no function refuses a moment for its analysis; the
//        five step-by-step commands of S7-01 are retired: kept, and reached by no application role (R00e; the Product
//        Owner's architectural clarification, 2026-12-01: one engine, no competing path, no mandatory draft)
//   R01  the source-first universe: every turn the creator saw, typed or spoken, analysed or not, in the order they saw
//        it; superseded, cancelled, failed, empty and never-heard turns are not content
//   R02  a conversation with NO analysis at all opens whole: every moment ABSENT, the text its own, nothing fabricated;
//        the analysis read says NOT_ANALYZED; the render contract is V2 with no window
//   R03  the QRE-01 shape: sealed analysis, the open Live Head and the latest message still pending: OWN / HELD / HELD,
//        never the open head, never hindsight, never backwards
//   R04  one message, a part (either order), EXACTLY the turns chosen (a human turn at the end never brings the answer of
//        QANDEEL: the Product Owner's clarification, 2026-12-01); refusals for what is not the
//        caller's or not content
//   R05  a call: entire or in part, its voices bound to their windows, a never-heard ANDEEL turn left out, a typed
//        exchange after it outside the call; the whole conversation holds both
//   R06  one act: a retry answers the same open; an unchanged source answers the Replay already opened; a moved
//        analysis opens a new one (nothing inserted retroactively); a conflicting command id; the closed gate
//   R07  a recording no longer kept never refuses the selection: each spoken turn by its words, said to be so, no voice
//        fabricated; a call still in progress waits (RECORDING_UNAVAILABLE) and leaves nothing behind (the Product
//        Owner's final decision 2 and approved bound, 2026-12-01)
//   R08  the legacy unit path: an open head now HOLDS instead of refusing; an OWN point's token is 0103's byte for byte;
//        a legacy uncovered Session still refuses its analysis
//   R09  video: a source-first Replay with pending or absent analysis is creatable, shareable and packaged with the
//        creator as the sole approver
//   R10  the same-row guard of a turn item, and the moments v2 read: isolation, a stranger reads nothing
//   R11  account erasure removes a source-first Replay with nothing left
//   R13  the conversation's Replay list: the newest 100, newest first; nothing saved is deleted (final decision 1)
//   R14  a Replay left at preview before 0209 is made into a video: the engine's own finalization completes its exact
//        current version when the video is prepared, under the gate, with its evidence; nothing is recreated and the
//        retired commands stay retired (final decision 3)
//   R15  Stage 6B (CA-S6B-02): a message ANDEEL began, with no human message before it. This Replay carries it as it stands:
//        the whole conversation and every part; the right speaker; its own instant, beside written messages and a call;
//        analysis HELD or ABSENT, none claimed; a Replay opened earlier unmoved; video; another person sees nothing; erasure
import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import process from 'node:process';
import { createPersonalReplayRuntime, runVerifier } from './replay-personal-verifier-support.mjs';
import { createScenarioReport } from './verifier-scenarios.mjs';
import { fixtureCall } from './live-call-0189-anchor.mjs';
import { ABSENT_POINT_DIGEST_PREIMAGE, SUBSTITUTIONS, TAG, substitutedBody, substitutedStatement } from './replay-recovery-0209-substitutions.mjs';
import { before0342 } from './replay-parts-0342-anchor.mjs';
import { reanchored0246, replayErasure0246Applied } from './isr-01-0246-anchor.mjs';

const rt = createPersonalReplayRuntime(process.env.DATABASE_URL);
const { q, rows, asRole } = rt;
const owner = () => asRole('postgres');
const MIGRATIONS = new URL('./migrations/', import.meta.url);
const migration = (prefix) => readFileSync(new URL(readdirSync(MIGRATIONS).find((f) => f.startsWith(prefix)), MIGRATIONS), 'utf8')
  .replace(/\r\n/gu, '\n');

const OPEN = 'public.open_my_replay_selection_v1(uuid,uuid,uuid,uuid,uuid)';
const MOMENTS2 = 'public.read_my_replay_moments_v2(uuid,uuid)';
const NEW_SURFACE = Object.freeze({
  'replay_private.personal_source_turns_v1(uuid,uuid)': [],
  'public.guard_replay_personal_source_turn_v1()': [],
  'replay_private.open_my_replay_selection_v1(uuid,uuid,uuid,uuid,uuid)': ['authenticated'],
  'replay_private.read_my_replay_moments_v2(uuid,uuid)': ['authenticated'],
  [OPEN]: ['authenticated'],
  [MOMENTS2]: ['authenticated'],
});
const VIDEO = Object.freeze({
  READ: 'public.read_my_replay_video_availability_v1(uuid,uuid)',
  READ2: 'public.read_my_replay_video_availability_v2(uuid,uuid)',
  PREPARE: 'public.prepare_my_replay_video_package_v1(uuid,uuid,uuid,text)',
});
const ABSENT_DIGEST = `sha256:${createHash('sha256').update(ABSENT_POINT_DIGEST_PREIMAGE, 'utf8').digest('hex')}`;

// ------------------------------------------------------------------ fixtures (direct rows, verify-0208's shapes)
let clock = Date.now() - 3_600_000;
const at = () => { clock += 1000; return new Date(clock).toISOString(); };

async function human() {
  const id = randomUUID();
  await rt.provisionHumans([id]);
  return id;
}
async function newSession(user, { covered = true } = {}) {
  const id = randomUUID();
  await owner();
  await q("INSERT INTO public.conversation_sessions (id, user_id, status, channel) VALUES ($1, $2, 'ACTIVE', 'TEXT')", [id, user]);
  if (!covered) {
    // A LEGACY UNCOVERED SESSION (fixture surgery: the canonical coverage row is immutable to every role).
    await q("SET LOCAL session_replication_role = 'replica'");
    await q('DELETE FROM public.session_historical_coverage WHERE session_id = $1', [id]);
    await q("SET LOCAL session_replication_role = 'origin'");
  }
  return id;
}
async function callRecording(user, session, tracks, { readable = true, inProgress = false } = {}) {
  const id = randomUUID();
  await owner();
  const startedAt = readable ? at() : new Date(Date.now() - 31 * 86_400_000).toISOString();
  const call = await fixtureCall(q, rows, { id: randomUUID(), user, session, startedAt });
  // A call still in progress: its recording is being written (stored only when the call ends).
  if (!inProgress) {
    await q(`UPDATE voice_private.calls SET state = 'ENDED', end_reason = 'USER_ENDED', ended_at = clock_timestamp(), grace_until = NULL,
               seat_lease_until = NULL WHERE id = $1`, [call]);
  }
  await q(`INSERT INTO voice_private.recordings (id, user_id, session_id, recording_kind, call_id, started_at, retention_expires_at,
                                                 recording_state, sealed_by, writer_lease_until)
           VALUES ($1, $2, $3, 'LIVE_CALL', $4, $5::timestamptz, $5::timestamptz + interval '30 days',
                   CASE WHEN $6 THEN 'RECORDING' ELSE 'STORED' END, CASE WHEN $6 THEN NULL ELSE 'WRITER' END,
                   CASE WHEN $6 THEN clock_timestamp() + interval '1 minute' END)`,
  [id, user, session, call, startedAt, inProgress]);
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
/**
 * One conversation turn, created at its own instant: typed, or spoken (`voice`), part of a call (`call`), answering a
 * human turn (`source`), with `units` committed units moving the Live Head (none: its analysis never committed).
 */
async function turn(user, session, { role, status = 'COMPLETED', content = null, source = null, voice = null, call = null,
  units = 0 }) {
  await owner();
  const id = randomUUID();
  const text = content ?? `${role.toLowerCase()} words ${id.slice(0, 8)}`;
  await q(`INSERT INTO public.conversation_turns (id, session_id, user_id, role, status, content, source_turn_id, created_at, updated_at)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8::timestamptz, $8::timestamptz)`,
  [id, session, user, role, status, text, source, at()]);
  if (call) {
    await q(`INSERT INTO public.conversation_call_turns (turn_id, user_id, session_id, call_id, call_turn_index, turn_role, turn_channel,
               retrieval_terms) VALUES ($1, $2, $3, $4, $5, $6, 'SPEECH', ARRAY[]::text[])`,
    [id, user, session, call.id, call.index, role]);
  }
  if (voice) {
    const assistant = role === 'ASSISTANT';
    await q(`INSERT INTO public.conversation_turn_voice_sources
               (turn_id, user_id, session_id, source_role, source_modality, transcript_origin, asr_confidence_band, recording_id,
                anchor_start_ms, anchor_end_ms, spoken, delivery_state)
             VALUES ($1, $2, $3, $4, 'LIVE_CALL_SPEECH', $5, $6, $7, $8, $9, $10, $11)`,
    [id, user, session, role, assistant ? null : 'MACHINE_ASR', assistant ? null : 'HIGH', voice.recording,
      voice.a ?? null, voice.b ?? null, assistant ? true : null,
      assistant ? (voice.a !== undefined ? 'COMPLETE' : 'FAILED') : null]);
  }
  if (units > 0) {
    let [{ sp }] = await rows('SELECT current_sp AS sp FROM public.session_semantic_clocks WHERE session_id = $1', [session]);
    sp = Number(sp ?? 0);
    const batch = randomUUID();
    await q(`INSERT INTO public.conversation_unit_commit_batches (id, user_id, session_id, source_turn_id, canonical_fingerprint,
               source_content_sha256, unit_count, evaluator_version, policy_version, segmentation_provider, segmentation_model,
               segmentation_prompt_version)
             VALUES ($1, $2, $3, $4, sha256($5::bytea), sha256($5::bytea), $6, 'v1', 'v1', 'PROBE', 'probe', 'v1')`,
    [batch, user, session, id, Buffer.from(`${session}:${id}`), units]);
    for (let u = 0; u < units; u += 1) {
      sp += 1;
      const body = `${text}, sentence ${u + 1}`;
      await q(`INSERT INTO public.conversation_units (id, user_id, session_id, source_turn_id, commit_batch_id, source_role, speaker_state,
                 source_modality, ordinal_within_turn, source_span_start, source_span_end, committed_text, source_content_sha256,
                 session_position)
               VALUES ($1, $2, $3, $4, $5, $6, 'RESOLVED', $7, $8, 0, $9, $10, sha256(convert_to($10, 'UTF8')), $11)`,
      [randomUUID(), user, session, id, batch, role, voice ? 'LIVE_CALL_SPEECH' : 'TEXT', u, [...body].length, body, sp]);
    }
    await q('UPDATE public.session_semantic_clocks SET current_sp = $2 WHERE session_id = $1', [session, sp]);
  }
  return id;
}
const open = async (user, session, { call = null, first = null, last = null, command = randomUUID() } = {}) =>
  (await rt.call(user, OPEN, [command, session, call, first, last]))[0];
const moments2 = (user, r) => rt.call(user, MOMENTS2, [r.replay_id, r.replay_version_id]);
const analysisOf = async (user, r, ordinal) => (await rt.call(user, rt.W.ANALYSIS, [r.replay_id, r.replay_version_id, ordinal]))[0];
const versionOf = async (user, r) => (await rt.call(user, rt.W.VERSION, [r.replay_id, r.replay_version_id]))[0];
const footprint = async (user) => rt.replayFootprint(user);
async function windows(r) {
  await owner();
  return rows(`SELECT c.contract_schema_id AS schema, c.source_window_binding_digest IS NOT NULL AS bound
                 FROM public.replay_versions v JOIN public.replay_render_contract_versions c ON c.id = v.render_contract_version_id
                WHERE v.id = $1`, [r.replay_version_id]);
}
async function points(r) {
  await owner();
  return rows(`SELECT pt.selected_ordinal AS ord, pt.analysis_state AS state, pt.represented_session_position AS tc,
                      pt.held_session_position AS held, pt.projection_sealed AS sealed, pt.projection_live_head AS head,
                      pt.point_digest AS digest
                 FROM public.replay_versions v JOIN public.replay_analytical_projection_points pt
                   ON pt.projection_version_id = v.analytical_projection_version_id
                WHERE v.id = $1 ORDER BY pt.selected_ordinal`, [r.replay_version_id]);
}
async function rejected(operation, codes, message = null) {
  await q('SAVEPOINT rj');
  let error;
  try { await operation(); } catch (caught) { error = caught; } finally { await q('ROLLBACK TO SAVEPOINT rj'); await q('RELEASE SAVEPOINT rj'); }
  await owner();
  assert.ok(error, 'operation unexpectedly succeeded');
  assert.ok(codes.includes(error.code), `unexpected rejection ${error.code}: ${error.message}`);
  if (message) assert.match(`${error.message} ${error.detail ?? ''} ${error.constraint ?? ''}`, message);
  return error;
}

// ------------------------------------------------------------------ R00 catalogue
async function verifyCatalogue(report) {
  await report.section('R00a the twenty forward replacements: origin + declared edits, written in 0209 and live, one each', async () => {
    const sql = migration('0209');
    assert.equal(SUBSTITUTIONS.length, 20, 'exactly twenty forward replacements');
    for (const s of SUBSTITUTIONS) {
      const statement = substitutedStatement(s);
      assert.ok(statement.includes(TAG) || s.key === 'prepare-wrapper', `${s.key}: each edited body carries the 0209 tag`);
      assert.ok(sql.includes(`${statement}\n`), `${s.key}: 0209 writes exactly the derived statement`);
      const [, schema, name] = /FUNCTION ([a-z_]+)\.([a-z0-9_]+)\(/u.exec(s.header);
      const live = await rows(`SELECT p.prosrc FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
                                WHERE n.nspname = $1 AND p.proname = $2`, [schema, name]);
      assert.equal(live.length, 1, `${s.key}: one function ${schema}.${name}, no overload`);
      // DECLARED (ISR-01 Stage 1 completion s1f, 0246): with 0246 applied a body it edits is the derived body plus exactly
      // 0246's counted edits (isr-01-0246-anchor.mjs; verify-migration-0246.mjs proves them): the conversation list reads the
      // person's deletion of the conversation. Every other body is unchanged.
      const derived = await replayErasure0246Applied(rows) ? reanchored0246(substitutedBody(s), `${schema}.${name}`) : substitutedBody(s);
      // R3 WP6 (0342, `QAN-BL-REPLAY-SEL-01`, 2027-01-01; a declared re-anchor): the two video functions, 0342's refusal of a part undone.
      const body = s.key === 'video-hint' ? before0342('replay_private.read_my_replay_video_availability_v1(uuid, uuid)', live[0].prosrc)
        : name === 'prepare_my_replay_video_package_v1' && schema === 'replay_private' ? before0342('replay_private.prepare_my_replay_video_package_v1(uuid, uuid, uuid, text)', live[0].prosrc) : live[0].prosrc;
      assert.equal(body, derived, `${s.key}: the live body is the derived body`);
    }
  });

  await report.section('R00b the additive source-first binding: columns, CHECKs, indexes, guard; the census stays 36', async () => {
    const cols = await rows(`SELECT table_name t, column_name c, data_type d, is_nullable n, column_default x FROM information_schema.columns
                              WHERE table_schema = 'public' AND (table_name, column_name) IN
                                (('replay_source_manifest_versions', 'personal_source_basis'),
                                 ('replay_source_manifest_items', 'personal_source_turn_id'),
                                 ('replay_analytical_projection_points', 'analysis_state'),
                                 ('replay_analytical_projection_points', 'held_session_position'),
                                 ('replay_analytical_projection_points', 'represented_session_position')) ORDER BY 1, 2`);
    assert.deepEqual(cols.map((c) => `${c.t}.${c.c}:${c.d}:${c.n}`), [
      'replay_analytical_projection_points.analysis_state:text:NO',
      'replay_analytical_projection_points.held_session_position:integer:YES',
      'replay_analytical_projection_points.represented_session_position:integer:YES',
      'replay_source_manifest_items.personal_source_turn_id:uuid:YES',
      'replay_source_manifest_versions.personal_source_basis:text:YES']);
    // The 0100 / 0102 column-name bans hold for every new name.
    const BANS = [/(body|_text$|^text|transcript|audio_object|content|payload|blob|document|excerpt|snippet|caption|render|projection)/u,
      /(body|_text$|^text|transcript|audio|content|payload|blob|document|excerpt|snippet|caption_text|statement|moment|committed)/u,
      /(allow|approver|export|semantic|birth_basis)/u];
    for (const name of ['personal_source_basis', 'personal_source_turn_id', 'analysis_state', 'held_session_position']) {
      for (const ban of BANS) assert.doesNotMatch(name, ban, `${name} passes the frozen column-name bans`);
    }
    const checks = Object.fromEntries((await rows(`SELECT conname, pg_get_constraintdef(oid) d FROM pg_constraint
      WHERE conrelid IN ('public.replay_analytical_projection_points'::regclass, 'public.replay_source_manifest_items'::regclass,
                         'public.replay_source_manifest_versions'::regclass) AND contype = 'c'`)).map((c) => [c.conname, c.d]));
    assert.match(checks.replay_analytical_projection_points_sealed_check, /projection_sealed OR \(analysis_state = 'ABSENT'::text\)/u);
    assert.match(checks.replay_analytical_projection_points_live_head_check, /'OWN'::text THEN \(projection_live_head > represented_session_position\)/u);
    assert.match(checks.replay_analytical_projection_points_live_head_check, /'HELD'::text THEN \(projection_live_head > held_session_position\)/u);
    assert.ok(checks.replay_analytical_projection_points_state_check, 'the state CHECK');
    assert.ok(checks.replay_source_manifest_versions_source_basis_check, 'the basis CHECK');
    assert.match(checks.replay_source_manifest_versions_frontier_check, /SOURCE_TURNS/u);
    assert.match(checks.replay_source_manifest_items_shape_check, /personal_source_turn_id IS NOT NULL/u);
    // RR-8: an export layout may hold no run (a Replay of written messages alone), never nothing at all.
    const [layoutCheck] = await rows(`SELECT pg_get_constraintdef(oid) d FROM pg_constraint
      WHERE conrelid = 'voice_private.export_audio_layouts'::regclass AND conname = 'export_audio_layouts_shape_check'`);
    assert.ok(layoutCheck.d.includes('((cardinality(run_offsets_ms) >= 1) OR (cardinality(text_pace_ms) >= 1)) AND (cardinality(part_ends_ms) >= 1)'), layoutCheck.d);
    const [{ n }] = await rows(`SELECT count(*)::int n FROM pg_class c JOIN pg_namespace ns ON ns.oid = c.relnamespace
                                 WHERE c.relkind = 'r' AND ((ns.nspname = 'public' AND c.relname ~ '^replay') OR ns.nspname = 'replay_private')`);
    assert.equal(n, 36, 'no Replay relation is added');
    const json = await rows(`SELECT table_name, column_name FROM information_schema.columns WHERE table_schema = 'public'
                              AND table_name ~ '^replay' AND data_type IN ('json', 'jsonb', 'bytea')`);
    assert.deepEqual(json, [], 'no Replay relation carries json, jsonb or bytea');
    const fks = await rows(`SELECT conname FROM pg_constraint WHERE contype = 'f' AND conrelid::regclass::text ~ '^replay_'
                              AND confrelid = 'public.conversation_turns'::regclass`);
    assert.deepEqual(fks, [], 'no Replay relation has a foreign key to a conversation body');
    const [trigger] = await rows(`SELECT tgenabled FROM pg_trigger WHERE tgname = 'replay_source_manifest_items_personal_turn_guard'`);
    assert.equal(trigger?.tgenabled, 'O', 'the turn guard is installed and enabled');
  });

  await report.section('R00c the new surface: pinned, owned by postgres, reached exactly as reviewed; the open is gated first', async () => {
    for (const [fn, roles] of Object.entries(NEW_SURFACE)) {
      const p = await rt.functionPosture(fn);
      assert.ok((p.config ?? []).some((c) => c === 'search_path=' || c === 'search_path=""'), `${fn} pins search_path`);
      const [{ owner: o }] = await rows('SELECT pg_get_userbyid(proowner) AS owner FROM pg_proc WHERE oid = $1::regprocedure', [fn]);
      assert.equal(o, 'postgres', `${fn} is owned by postgres`);
      for (const role of ['public', 'anon', 'authenticated', 'service_role']) {
        assert.equal(await rt.canExecute(role, fn), roles.includes(role), `${role} ${roles.includes(role) ? 'executes' : 'must not execute'} ${fn}`);
      }
      if (fn.startsWith('replay_private.open') || fn.startsWith('replay_private.read')) {
        assert.equal(p.secdef, true, `${fn} is SECURITY DEFINER`);
        assert.match(p.prosrc, /auth\.uid\(\)/u, `${fn} derives the human from auth.uid()`);
      }
      if (fn.startsWith('public.open') || fn.startsWith('public.read')) assert.equal(p.secdef, false, `${fn} is an INVOKER wrapper`);
      assert.doesNotMatch(p.prosrc.replace(/--[^\n]*/gu, ''), /\bEXECUTE\s/u, `${fn} runs no dynamic SQL`);
    }
    // R3 WP6 (0342, `QAN-BL-REPLAY-SEL-01`, 2027-01-01; a declared re-anchor): V1 is V2 with one part, so the one body is V2's.
    const [{ parted }] = await rows("SELECT to_regprocedure('replay_private.open_my_replay_selection_v2(uuid,uuid,uuid,jsonb)') IS NOT NULL AS parted");
    const src = (await rt.functionPosture(parted ? 'replay_private.open_my_replay_selection_v2(uuid,uuid,uuid,jsonb)' : 'replay_private.open_my_replay_selection_v1(uuid,uuid,uuid,uuid,uuid)')).prosrc;
    const gate = src.indexOf('replay_private.bind_replay_launch_gate_v1()');
    assert.ok(gate > 0 && gate < src.indexOf('public.create_replay_draft_v1('), 'the gate is bound before the frozen core');
    assert.ok(src.indexOf('public.create_replay_draft_v1(') < src.indexOf('public.prepare_replay_preview_v1(')
      && src.indexOf('public.prepare_replay_preview_v1(') < src.indexOf('public.finalize_replay_version_v1('), 'create, preview, finalize');
  });

  await report.section('R00d no function refuses a moment for its analysis (OPEN_HEAD / MOMENT_NOT_SEALED are gone)', async () => {
    const left = await rows(`SELECT oid::regprocedure::text sig FROM pg_proc
                              WHERE prosrc LIKE '%REPLAY_ANALYTICAL_PROJECTION_OPEN_HEAD%' OR prosrc LIKE '%MOMENT_NOT_SEALED%'`);
    assert.deepEqual(left, []);
  });

  await report.section('R00e the retired step-by-step path: kept, reached by no application role; a signed-in call is refused', async () => {
    const steps = ['create_my_replay_draft_v1(uuid,uuid,integer,integer)', 'revise_my_replay_draft_v1(uuid,uuid,bigint,integer,integer)',
      'prepare_my_replay_preview_v1(uuid,uuid,bigint)', 'finalize_my_replay_version_v1(uuid,uuid,uuid)',
      'reopen_my_replay_for_revision_v1(uuid,uuid,uuid)'];
    for (const fn of steps.flatMap((step) => [`public.${step}`, `replay_private.${step}`])) {
      const [{ kept }] = await rows('SELECT to_regprocedure($1) IS NOT NULL AS kept', [fn]);
      assert.equal(kept, true, `${fn} is kept: the engine the one act runs is theirs, and nothing they made is lost`);
      for (const role of ['public', 'anon', 'authenticated', 'service_role']) {
        assert.equal(await rt.canExecute(role, fn), false, `${role} must not execute the retired ${fn}`);
      }
    }
    await q('BEGIN');
    try {
      await rejected(async () => {
        await rt.asRole('authenticated', randomUUID());
        await q('SELECT * FROM public.create_my_replay_draft_v1($1, $2, 1, 1)', [randomUUID(), randomUUID()]);
      }, ['42501'], /permission denied/u);
    } finally {
      // rejected() took its own savepoint, so the transaction is not aborted: a plain ROLLBACK ends it (hazard H2).
      await q('ROLLBACK');
      await owner();
    }
  });
}

// ------------------------------------------------------------------ behaviour
async function verifyBehaviour(report) {
  const scenario = async (name, body) => {
    await owner();
    await q('BEGIN');
    try {
      await report.isolated(name, body);
    } finally {
      await q('ROLLBACK').catch(() => undefined);
    }
  };

  await scenario('R01 the source-first universe: every turn the creator saw, in order; non-content is not content', async () => {
    const A = await human();
    const s = await newSession(A);
    const u1 = await turn(A, s, { role: 'USER', content: 'first words' });
    const a1 = await turn(A, s, { role: 'ASSISTANT', source: u1, content: 'first answer' });
    await turn(A, s, { role: 'USER', status: 'SUPERSEDED', content: 'withdrawn words' });
    await turn(A, s, { role: 'USER', status: 'CANCELLED', content: 'cancelled words' });
    const u2 = await turn(A, s, { role: 'USER', status: 'PROCESSING', content: 'the latest message, still being answered' });
    await turn(A, s, { role: 'ASSISTANT', status: 'FAILED', source: u2, content: 'an answer that failed' });
    await owner();
    const universe = await rows('SELECT turn_id, source_rank, source_role, original_medium, exchange_turn_id, analytical_position FROM replay_private.personal_source_turns_v1($1, $2)', [s, A]);
    assert.deepEqual(universe.map((x) => [x.turn_id, x.source_rank, x.source_role, x.original_medium, x.analytical_position]),
      [[u1, 1, 'USER', 'ORIGINAL_TEXT', null], [a1, 2, 'ASSISTANT', 'ORIGINAL_TEXT', null], [u2, 3, 'USER', 'ORIGINAL_TEXT', null]],
      'the latest message counts even before it is answered; withdrawn, cancelled and failed turns are not content');
    assert.equal(universe[1].exchange_turn_id, u1, 'an answer belongs to its human turn');
    // Exchanges committed at one instant (one transaction: the 0072 world, a recovery import) keep their committed order
    // and stay whole - never every human turn first and the answers after them.
    const t = await newSession(A);
    const x1 = await turn(A, t, { role: 'USER', units: 3 });
    const y1 = await turn(A, t, { role: 'ASSISTANT', source: x1, units: 2 });
    const x2 = await turn(A, t, { role: 'USER', units: 1 });
    const y2 = await turn(A, t, { role: 'ASSISTANT', source: x2, units: 1 });
    const instant = at();
    await rt.asReplica(() => q('UPDATE public.conversation_turns SET created_at = $2, updated_at = $2 WHERE session_id = $1', [t, instant]));
    await owner();
    const same = await rows('SELECT turn_id FROM replay_private.personal_source_turns_v1($1, $2) ORDER BY source_rank', [t, A]);
    assert.deepEqual(same.map((x) => x.turn_id), [x1, y1, x2, y2], 'exchanges at one instant keep their committed order, each whole');
    const B = await human();
    assert.deepEqual(await rows('SELECT * FROM replay_private.personal_source_turns_v1($1, $2)', [s, B]), [], 'another person sees nothing');
  });

  await scenario('R02 a conversation with no analysis at all opens whole: ABSENT moments, its own text, V2 with no window', async () => {
    const A = await human();
    const s = await newSession(A);
    const u1 = await turn(A, s, { role: 'USER', content: 'hello there' });
    await turn(A, s, { role: 'ASSISTANT', source: u1, content: 'hello back' });
    await turn(A, s, { role: 'USER', content: 'the latest message' });
    await rt.setGate();
    const r = await open(A, s);
    assert.deepEqual([r.outcome, r.moment_count, r.coverage_class], ['OPENED', 3, 'FULL_SOURCE']);
    const m = await moments2(A, r);
    assert.deepEqual(m.map((x) => [x.selected_ordinal, x.tc, x.source_role, x.source_text, x.analysis_state, x.analysis_tc]), [
      [1, null, 'USER', 'hello there', 'ABSENT', null],
      [2, null, 'ASSISTANT', 'hello back', 'ABSENT', null],
      [3, null, 'USER', 'the latest message', 'ABSENT', null]], 'every moment is the creator\'s own words; no analysis is invented');
    for (const p of await points(r)) {
      assert.deepEqual([p.state, p.sealed, p.head, p.digest], ['ABSENT', false, 0, ABSENT_DIGEST], 'an ABSENT point binds no analysis');
    }
    assert.equal((await analysisOf(A, r, 1)).outcome, 'NOT_ANALYZED');
    assert.deepEqual((await windows(r)).map((w) => [w.schema, w.bound]), [['QANDEEL_REPLAY_RENDER_CONTRACT_V2', true]],
      'a text-only source-first Replay is bound to its (zero) windows, for the one presentation clock');
    const v = await versionOf(A, r);
    assert.deepEqual([v.finalized, v.viewing_state, v.moment_count], [true, 'VIEWABLE', 3], 'opened, saved, viewable: no second Save');
    const [{ n }] = await rows('SELECT count(*)::int n FROM replay_private.personal_replay_launch_evidence WHERE replay_id = $1', [r.replay_id]);
    assert.equal(n, 3, 'the open is evidenced as CREATE, PREVIEW and FINALIZE under one gate binding');
  });

  await scenario('R03 the QRE-01 shape: sealed analysis OWN, the open head HELD at the sealed position before it, pending turns HELD', async () => {
    const A = await human();
    const s = await newSession(A);
    const u1 = await turn(A, s, { role: 'USER', units: 2 });          // SP 1-2
    const a1 = await turn(A, s, { role: 'ASSISTANT', source: u1, units: 2 }); // SP 3-4
    const u2 = await turn(A, s, { role: 'USER', units: 2 });          // SP 5-6, 6 = the open Live Head
    const a2 = await turn(A, s, { role: 'ASSISTANT', source: u2 });   // analysis pending
    const u3 = await turn(A, s, { role: 'USER', content: 'my latest message' }); // analysis pending, nothing after it
    await rt.setGate();
    const r = await open(A, s);
    assert.equal(r.outcome, 'OPENED', 'no message must be sent first, no moment must be sealed first');
    const p = await points(r);
    assert.deepEqual(p.map((x) => [x.state, x.tc, x.held, x.head]), [
      ['OWN', 2, null, 6], ['OWN', 4, null, 6], ['HELD', 6, 5, 6], ['HELD', null, 5, 6], ['HELD', null, 5, 6]],
    'the open head and every pending turn show the latest SEALED analysis before them: never the open head, never backwards');
    const m = await moments2(A, r);
    assert.deepEqual(m.map((x) => [x.analysis_state, x.analysis_tc]), [['OWN', 2], ['OWN', 4], ['HELD', 5], ['HELD', 5], ['HELD', 5]]);
    const third = await analysisOf(A, r, 3);
    assert.deepEqual([third.outcome, third.tc], ['AVAILABLE', 5], 'a held moment shows what ANDEEL had understood by then');
    void a1; void a2; void u3;
    // A held point never moves: the next committed analysis enters only a newly opened Replay (§7).
    await turn(A, s, { role: 'ASSISTANT', source: u3, units: 1 }); // SP 7
    const again = await versionOf(A, r);
    assert.equal(again.viewing_state, 'VIEWABLE', 'the opened Replay stays exactly as it was, still viewable');
    assert.deepEqual((await points(r)).map((x) => x.held), [null, null, 5, 5, 5], 'nothing is inserted retroactively');
    const fresh = await open(A, s);
    assert.notEqual(fresh.replay_id, r.replay_id, 'opening again after the analysis moved is a new Replay, by the user\'s act');
    assert.deepEqual((await points(fresh)).map((x) => [x.state, x.tc, x.held]), [
      ['OWN', 2, null], ['OWN', 4, null], ['OWN', 6, null], ['HELD', null, 6], ['HELD', null, 6], ['HELD', 7, 6]]);
  });

  await scenario('R04 one message, a part in either order, exactly the turns chosen; refusals', async () => {
    const A = await human();
    const s = await newSession(A);
    const u1 = await turn(A, s, { role: 'USER', units: 1 });
    const a1 = await turn(A, s, { role: 'ASSISTANT', source: u1, units: 1 });
    const u2 = await turn(A, s, { role: 'USER', units: 1 });
    const a2 = await turn(A, s, { role: 'ASSISTANT', source: u2 });
    const dropped = await turn(A, s, { role: 'USER', status: 'SUPERSEDED' });
    await rt.setGate();
    const one = await open(A, s, { first: a1, last: a1 });
    assert.deepEqual([one.outcome, one.moment_count, one.coverage_class], ['OPENED', 1, 'SELECTED_EXCERPT'], 'one ANDEEL message alone');
    const mine = await open(A, s, { first: u2, last: u2 });
    assert.equal(mine.moment_count, 1, 'one human message is that message alone: the answer of ANDEEL is never appended');
    assert.deepEqual((await moments2(A, mine)).map((x) => x.source_role), ['USER']);
    const part = await open(A, s, { first: a2, last: a1 });
    assert.deepEqual([part.outcome, part.moment_count], ['OPENED', 3], 'a part, its ends given in either order');
    const upTo = await open(A, s, { first: u1, last: u2 });
    assert.deepEqual((await moments2(A, upTo)).map((x) => x.source_role), ['USER', 'ASSISTANT', 'USER'],
      'a part ending on a human turn ends there: never extended to the answer, never shortened');
    assert.equal((await open(A, s, { first: dropped, last: dropped })).outcome, 'UNAVAILABLE', 'a withdrawn turn is not content');
    const B = await human();
    const sB = await newSession(B);
    const foreign = await turn(B, sB, { role: 'USER' });
    assert.equal((await open(A, s, { first: foreign, last: foreign })).outcome, 'UNAVAILABLE', 'another person\'s turn');
    assert.equal((await open(A, sB)).outcome, 'UNAVAILABLE', 'another person\'s conversation');
    assert.equal((await open(A, await newSession(A))).outcome, 'UNAVAILABLE', 'an empty conversation has nothing to replay');
    await rejected(() => rt.call(A, OPEN, [randomUUID(), s, null, u1, null]), ['22023'], /REPLAY_REQUEST_INVALID/u);
  });

  await scenario('R05 a call, entire or in part: its voices bound to their windows; a never-heard turn left out', async () => {
    const A = await human();
    const s = await newSession(A);
    const typed = await turn(A, s, { role: 'USER', content: 'before the call', units: 1 });
    await turn(A, s, { role: 'ASSISTANT', source: typed, content: 'answer before the call', units: 1 });
    const c = await callRecording(A, s, { USER: [[0, 3000], [6000, 9000]], QANDEEL: [[3000, 6000]] });
    const cu0 = await turn(A, s, { role: 'USER', voice: { recording: c.recording, a: 0, b: 3000 }, call: { id: c.call, index: 0 } });
    const ca0 = await turn(A, s, { role: 'ASSISTANT', voice: { recording: c.recording, a: 3000, b: 6000 }, call: { id: c.call, index: 0 } });
    const cu1 = await turn(A, s, { role: 'USER', voice: { recording: c.recording, a: 6000, b: 9000 }, call: { id: c.call, index: 1 } });
    await turn(A, s, { role: 'ASSISTANT', voice: { recording: c.recording }, call: { id: c.call, index: 1 } }); // never heard
    const after = await turn(A, s, { role: 'USER', content: 'after the call' });
    await rt.setGate();
    const whole = await open(A, s, { call: c.call });
    assert.deepEqual([whole.outcome, whole.moment_count], ['OPENED', 3], 'the entire call: what was heard, nothing else');
    const m = await moments2(A, whole);
    assert.deepEqual(m.map((x) => [x.source_role, x.original_medium, x.source_text, x.analysis_state]), [
      ['USER', 'ORIGINAL_AUDIO', null, 'HELD'], ['ASSISTANT', 'ORIGINAL_AUDIO', null, 'HELD'], ['USER', 'ORIGINAL_AUDIO', null, 'HELD']],
    'the original voices, never a transcript as source text; the call\'s pending analysis holds the conversation\'s sealed past');
    await owner();
    const plan = await rows('SELECT row_kind, track, clock_start_ms, clock_end_ms FROM public.resolve_replay_version_audio_plan_v1($1, $2) ORDER BY entry_ordinal', [A, whole.replay_version_id]);
    assert.ok(plan.length > 0, 'the presentation clock exists for the call');
    const part = await open(A, s, { call: c.call, first: ca0, last: ca0 });
    assert.deepEqual([part.outcome, part.moment_count], ['OPENED', 1], 'a part of the call: one ANDEEL turn');
    const userPart = await open(A, s, { call: c.call, first: cu0, last: cu0 });
    assert.equal(userPart.moment_count, 1, 'a human turn of the call is that turn alone: never extended to the spoken answer');
    assert.equal((await open(A, s, { call: c.call, first: after, last: after })).outcome, 'UNAVAILABLE', 'a typed turn is not part of the call');
    const all = await open(A, s);
    assert.equal(all.moment_count, 6, 'the whole conversation: before, the call, after');
    void cu1;
  });

  await scenario('R06 one act: retry, reuse of the unchanged source, a moved analysis, a conflicting command, the closed gate', async () => {
    const A = await human();
    const s = await newSession(A);
    const u1 = await turn(A, s, { role: 'USER', units: 1 });
    await turn(A, s, { role: 'ASSISTANT', source: u1, units: 1 });
    const u2 = await turn(A, s, { role: 'USER' });
    await rt.setGate();
    const command = randomUUID();
    const r = await open(A, s, { command });
    const retry = await open(A, s, { command });
    assert.deepEqual([retry.outcome, retry.replay_id, retry.replay_version_id], ['OPENED', r.replay_id, r.replay_version_id], 'a retry answers the same open');
    const same = await open(A, s);
    assert.deepEqual([same.replay_id, same.replay_version_id], [r.replay_id, r.replay_version_id], 'the unchanged source answers the Replay already opened');
    assert.equal((await rt.list(A, s)).length, 1, 'opening again duplicates nothing');
    const other = await open(A, s, { command, first: u2, last: u2 });
    assert.equal(other.outcome, 'OPENED', 'the same command answers its own committed open whatever is asked now');
    assert.equal(other.replay_id, r.replay_id);
    const B = await human();
    assert.equal((await open(B, await newSession(B), { command })).outcome, 'COMMAND_CONFLICT', 'another person cannot take the command id');
    await turn(A, s, { role: 'ASSISTANT', source: u2, units: 1 });
    const moved = await open(A, s);
    assert.notEqual(moved.replay_id, r.replay_id, 'a moved conversation opens a new Replay');
    await rt.setGate('DISABLED', 'UNSATISFIED');
    assert.equal((await open(A, s)).outcome, 'NOT_AVAILABLE_NOW', 'the closed gate');
    assert.equal((await open(A, s, { command })).outcome, 'OPENED', 'a committed open still answers behind the closed gate');
  });

  await scenario('R07 a recording no longer kept never refuses: its words, said to be so; a call in progress waits, leaving nothing', async () => {
    const A = await human();
    const s = await newSession(A);
    const typed = await turn(A, s, { role: 'USER', content: 'a typed message', units: 1 });
    await turn(A, s, { role: 'ASSISTANT', source: typed, content: 'typed answer', units: 1 });
    const c = await callRecording(A, s, { USER: [[0, 3000]], QANDEEL: [[3000, 6000]] }, { readable: false });
    const spoken = await turn(A, s, { role: 'USER', content: 'spoken words', voice: { recording: c.recording, a: 0, b: 3000 },
      call: { id: c.call, index: 0 } });
    await turn(A, s, { role: 'ASSISTANT', content: 'spoken answer', voice: { recording: c.recording, a: 3000, b: 6000 },
      call: { id: c.call, index: 0 } });
    await rt.setGate();
    const call = await open(A, s, { call: c.call });
    assert.deepEqual([call.outcome, call.moment_count], ['OPENED', 2], `the call opens whole past its recording's retention (${call.outcome})`);
    assert.deepEqual((await moments2(A, call)).map((x) => [x.source_role, x.original_medium, x.source_text, x.voice_unavailable]), [
      ['USER', 'ORIGINAL_TEXT', 'spoken words', true], ['ASSISTANT', 'ORIGINAL_TEXT', 'spoken answer', true]],
    'each spoken turn by its words, said to be so; no voice is fabricated');
    assert.deepEqual(await windows(call), [{ schema: 'QANDEEL_REPLAY_RENDER_CONTRACT_V2', bound: true }], 'V2, asking no window of a voice that is gone');
    await owner();
    const [layout] = await rows('SELECT run_offsets_ms, part_ends_ms FROM voice_private.transient_export_layout_v1($1, $2, $3::integer[])',
      [A, call.replay_version_id, [4000, 5000]]);
    assert.deepEqual([layout.run_offsets_ms, layout.part_ends_ms.map(Number)], [[], [9000]], 'its video sound is the reading time, as silence');
    const whole = await open(A, s);
    assert.deepEqual([whole.outcome, whole.moment_count, whole.coverage_class], ['OPENED', 4, 'FULL_SOURCE'], 'the whole conversation, every message');
    // The call happened 31 days ago, so it comes first; the typed exchange after it is not flagged.
    assert.deepEqual((await moments2(A, whole)).map((x) => [x.source_text, x.voice_unavailable]), [
      ['spoken words', true], ['spoken answer', true], ['a typed message', false], ['typed answer', false]], 'typed messages are not flagged');
    // The guard holds the same medium: a spoken turn whose recording is gone cannot be bound as its voice.
    await owner();
    const [{ manifest }] = await rows('SELECT source_manifest_version_id AS manifest FROM public.replay_versions WHERE id = $1', [call.replay_version_id]);
    await rejected(() => q(`INSERT INTO public.replay_source_manifest_items
        (manifest_version_id, source_item_ordinal, source_universe_rank, source_class, original_medium, captured_source_digest,
         personal_session_id, personal_source_turn_id, personal_session_position, personal_source_role)
      VALUES ($1, 99, 99, 'MY_WORLD', 'ORIGINAL_AUDIO', $2, $3, $4, NULL, 'USER')`, [manifest, `sha256:${'a'.repeat(64)}`, s, spoken]),
    ['P0001', '23514', '55000'], /REPLAY_SOURCE_BINDING_NOT_ONE_ROW|replay_/u);
    // A call still in progress (the approved bound): a selection that includes it waits for its end and leaves nothing.
    const live = await callRecording(A, s, { USER: [[0, 2000]] }, { inProgress: true });
    await turn(A, s, { role: 'USER', content: 'said during the call', voice: { recording: live.recording, a: 0, b: 2000 },
      call: { id: live.call, index: 0 } });
    const before = await footprint(A);
    const waiting = await open(A, s, { call: live.call });
    assert.equal(waiting.outcome, 'RECORDING_UNAVAILABLE', `a call in progress is not replayable until it ends (${waiting.outcome})`);
    assert.equal((await open(A, s)).outcome, 'RECORDING_UNAVAILABLE', 'nor the whole conversation that includes it');
    assert.deepEqual(await footprint(A), before, 'no draft, no half Replay, no evidence');
    assert.equal((await open(A, s, { call: c.call })).outcome, 'OPENED', 'what is outside the call in progress stays replayable');
  });

  await scenario('R08 the legacy unit path: the open head HOLDS; an OWN token is 0103\'s; an uncovered Session still refuses', async () => {
    const A = await human();
    const conversation = await rt.provisionConversation(A, { turns: 3, unitsPerTurn: 2 });
    await rt.setGate();
    const legacy = await rt.bringTo(A, conversation, 'FINALIZED', { first: 1, last: 6 });
    const p = await points({ replay_version_id: legacy.version });
    assert.deepEqual(p.map((x) => [x.state, x.tc, x.held]), [
      ['OWN', 1, null], ['OWN', 2, null], ['OWN', 3, null], ['OWN', 4, null], ['OWN', 5, null], ['HELD', 6, 5]],
    'the open Live Head no longer refuses the preview: it holds the sealed position before it');
    await owner();
    const [{ expected }] = await rows(`SELECT public.replay_analytical_projection_version_digest_v1(
        array_agg(CASE pt.analysis_state WHEN 'OWN' THEN pt.selected_ordinal || '@' || pt.represented_session_position || ':' || pt.point_digest
                  ELSE pt.selected_ordinal || '@' || pt.represented_session_position || '~H' || pt.held_session_position || ':' || pt.point_digest END
                  ORDER BY pt.selected_ordinal)) AS expected
        FROM public.replay_versions v JOIN public.replay_analytical_projection_points pt ON pt.projection_version_id = v.analytical_projection_version_id
       WHERE v.id = $1`, [legacy.version]);
    const [{ digest }] = await rows(`SELECT pv.projection_digest AS digest FROM public.replay_versions v
        JOIN public.replay_analytical_projection_versions pv ON pv.id = v.analytical_projection_version_id WHERE v.id = $1`, [legacy.version]);
    assert.equal(digest, expected, 'an OWN point keeps the 0103 token byte for byte; a held one says so');
    const sealedOnly = await rt.bringTo(A, conversation, 'FINALIZED', { first: 1, last: 4 });
    assert.ok((await points({ replay_version_id: sealedOnly.version })).every((x) => x.state === 'OWN'), 'a sealed range is unchanged');
    const U = await human();
    const uncovered = await newSession(U, { covered: false });
    await turn(U, uncovered, { role: 'USER', units: 2 });
    const created = await rt.create(U, randomUUID(), uncovered, 1, 2);
    assert.equal(created.outcome, 'CREATED', `the unit draft is created (${created.outcome})`);
    const previewed = await rt.preview(U, randomUUID(), created.replay_id, created.draft_revision);
    assert.equal(previewed.outcome, 'ANALYSIS_UNAVAILABLE', 'a legacy uncovered Session keeps its honest refusal on the unit path');
    const sourceFirst = await open(U, uncovered);
    assert.equal(sourceFirst.outcome, 'OPENED', 'and its content still opens source-first');
    assert.ok((await points(sourceFirst)).every((x) => x.state === 'ABSENT'), 'with no analysis fabricated for it');
  });

  await scenario('R09 video: a source-first Replay with pending or absent analysis is creatable and packaged, the creator alone approving', async () => {
    const A = await human();
    const s = await newSession(A);
    const c = await callRecording(A, s, { USER: [[0, 3000]], QANDEEL: [[3000, 6000]] });
    await turn(A, s, { role: 'USER', voice: { recording: c.recording, a: 0, b: 3000 }, call: { id: c.call, index: 0 } });
    await turn(A, s, { role: 'ASSISTANT', voice: { recording: c.recording, a: 3000, b: 6000 }, call: { id: c.call, index: 0 } });
    await rt.setGate();
    await owner();
    await rows(`SELECT * FROM voice_private.set_voice_launch_capability_v1('REPLAY_AUDIO_DISTRIBUTION', 'ENABLED', 'SATISFIED', 'verify-0209', 'real-PostgreSQL proof')`);
    const r = await open(A, s, { call: c.call });
    assert.equal(r.outcome, 'OPENED', `the call opens (${r.outcome})`);
    assert.ok((await points(r)).every((x) => x.state === 'ABSENT'), 'a call whose analysis failed entirely');
    const [hint] = await rt.call(A, VIDEO.READ, [r.replay_id, r.replay_version_id]);
    assert.deepEqual([hint.create_available, hint.share_available], [true, true], 'create a video and share it');
    await owner();
    const [d] = await rows('SELECT * FROM public.derive_replay_distribution_required_approvers_v1($1)', [r.replay_version_id]);
    assert.deepEqual([d.authority_requirement_state, d.required_approvers, d.required_approver_count],
      ['RESOLVED_EXACT_HUMAN_REQUIREMENT', [A], 1], 'the creator\'s own turns: the creator alone approves');
    for (const destination of ['DOWNLOAD', 'SHARE_EXTERNALLY']) {
      const [made] = await rt.call(A, VIDEO.PREPARE, [randomUUID(), r.replay_id, r.replay_version_id, destination]);
      assert.equal(made.outcome, 'PREPARED', `the established ${destination} path`);
    }
    await owner();
    const availability = await rows('SELECT selected_ordinal, availability_state FROM public.server_read_replay_version_availability_v1($1, $2, $3) ORDER BY selected_ordinal',
      [A, r.replay_id, r.replay_version_id]);
    assert.deepEqual(availability.map((x) => x.availability_state), ['NOT_ANALYZED', 'NOT_ANALYZED'], 'the export states honestly that no analysis exists');
    const typedSession = await newSession(A);
    const t1 = await turn(A, typedSession, { role: 'USER', content: 'only typed', units: 1 });
    await turn(A, typedSession, { role: 'ASSISTANT', source: t1, content: 'typed answer' });
    const typed = await open(A, typedSession);
    assert.equal(typed.outcome, 'OPENED', `typed (${typed.outcome})`);
    const [typedHint] = await rt.call(A, VIDEO.READ, [typed.replay_id, typed.replay_version_id]);
    assert.equal(typedHint.create_available, true, 'a text-only source-first Replay is creatable as a video too');
    // RR-8: and it is made. With no recording, its export audio is laid out on its written paces alone, as silence.
    const [typedPackage] = await rt.call(A, VIDEO.PREPARE, [randomUUID(), typed.replay_id, typed.replay_version_id, 'DOWNLOAD']);
    assert.equal(typedPackage.outcome, 'PREPARED', `a written-only Replay is packaged (${typedPackage.outcome})`);
    await owner();
    const [layout] = await rows('SELECT run_offsets_ms, part_ends_ms FROM voice_private.transient_export_layout_v1($1, $2, $3::integer[])',
      [A, typed.replay_version_id, [4000, 5000]]);
    assert.deepEqual([layout.run_offsets_ms, layout.part_ends_ms.map(Number)], [[], [9000]], 'no run; one part, the two paces of silence');
    const parts = await rows('SELECT run_ordinal, job_state, expected_duration_ms FROM public.server_request_transient_export_audio_v1($1, $2, $3, $4::integer[])',
      [A, typedPackage.package_id, randomUUID(), [4000, 5000]]);
    assert.deepEqual(parts.map((x) => [x.run_ordinal, x.job_state, Number(x.expected_duration_ms)]), [[1, 'PENDING', 9000]],
      'the export audio of a written-only Replay is requested: one silent part of its paces');
    await rejected(() => rows('SELECT * FROM voice_private.transient_export_layout_v1($1, $2, $3::integer[])', [A, typed.replay_version_id, [4000]]),
      ['22023'], /TRANSIENT_REQUEST_INVALID/u);
  });

  await scenario('R10 the same-row guard of a turn item; moments v2 isolation', async () => {
    const A = await human();
    const s = await newSession(A);
    const u1 = await turn(A, s, { role: 'USER', units: 1 });
    await turn(A, s, { role: 'ASSISTANT', source: u1 });
    await rt.setGate();
    const r = await open(A, s);
    await owner();
    const [{ manifest }] = await rows('SELECT source_manifest_version_id AS manifest FROM public.replay_versions WHERE id = $1', [r.replay_version_id]);
    const B = await human();
    const sB = await newSession(B);
    const foreign = await turn(B, sB, { role: 'USER' });
    const insert = (turnId, role, medium, position) => q(`INSERT INTO public.replay_source_manifest_items
        (manifest_version_id, source_item_ordinal, source_universe_rank, source_class, original_medium, captured_source_digest,
         personal_session_id, personal_source_turn_id, personal_session_position, personal_source_role)
      VALUES ($1, 99, 99, 'MY_WORLD', $2, $3, $4, $5, $6, $7)`, [manifest, medium, `sha256:${'a'.repeat(64)}`, s, turnId, position, role]);
    await rejected(() => insert(foreign, 'USER', 'ORIGINAL_TEXT', null), ['P0001', '23514', '55000'], /REPLAY_SOURCE_BINDING_NOT_ONE_ROW|replay_/u);
    await rejected(() => insert(u1, 'ASSISTANT', 'ORIGINAL_TEXT', 1), ['P0001', '23514', '55000'], /REPLAY_SOURCE_BINDING_NOT_ONE_ROW|replay_/u);
    await rejected(() => insert(u1, 'USER', 'ORIGINAL_AUDIO', 1), ['P0001', '23514', '55000'], /REPLAY_SOURCE_BINDING_NOT_ONE_ROW|replay_/u);
    await rejected(() => insert(u1, 'USER', 'ORIGINAL_TEXT', null), ['P0001', '23514', '55000'], /REPLAY_SOURCE_BINDING_NOT_ONE_ROW|replay_/u);
    assert.deepEqual(await moments2(B, r), [], 'a stranger reads nothing');
    assert.equal((await moments2(A, r)).length, 2);
  });

  await scenario('R13 the conversation\'s Replay list: the newest 100, newest first; nothing saved is deleted', async () => {
    const A = await human();
    const s = await newSession(A);
    const ids = [];
    for (let i = 0; i < 14; i += 1) ids.push(await turn(A, s, { role: 'USER', content: `message ${i + 1}` }));
    await rt.setGate();
    const opened = [];
    for (let i = 0; i < ids.length && opened.length < 101; i += 1) {
      for (let j = i; j < ids.length && opened.length < 101; j += 1) {
        const r = await open(A, s, { first: ids[i], last: ids[j] });
        assert.equal(r.outcome, 'OPENED', `fixture: messages ${i + 1}..${j + 1} open (${r.outcome})`);
        opened.push(r.replay_id);
      }
    }
    const listed = await rt.list(A, s);
    assert.equal(listed.length, 100, 'the approved bound of 100 is kept');
    assert.deepEqual(listed.map((x) => x.replay_id), opened.slice(1).reverse(), 'the newest 100, newest first: only the oldest is not listed');
    await owner();
    const [{ kept }] = await rows('SELECT count(*)::int kept FROM public.replays WHERE created_by_user_id = $1', [A]);
    assert.equal(kept, 101, 'nothing saved is deleted to make room');
    assert.equal((await rt.read(A, opened[0])).length, 1, 'the oldest stays readable by its id');
  });

  await scenario('R14 a Replay left at preview before 0209 is made into a video: finalized by the engine, nothing recreated', async () => {
    const A = await human();
    const s = await newSession(A);
    const c = await callRecording(A, s, { USER: [[0, 3000]], QANDEEL: [[3000, 6000]] });
    await turn(A, s, { role: 'USER', voice: { recording: c.recording, a: 0, b: 3000 }, call: { id: c.call, index: 0 }, units: 1 });
    await turn(A, s, { role: 'ASSISTANT', voice: { recording: c.recording, a: 3000, b: 6000 }, call: { id: c.call, index: 0 }, units: 1 });
    await rt.setGate();
    await owner();
    await rows(`SELECT * FROM voice_private.set_voice_launch_capability_v1('REPLAY_AUDIO_DISTRIBUTION', 'ENABLED', 'SATISFIED', 'verify-0209', 'real-PostgreSQL proof')`);
    // The QRE-01 shape: a unit Replay of a call, previewed before 0209 and never finalized (the retired path, as its owner).
    const legacy = async () => {
      const created = await rt.create(A, randomUUID(), s, 1, 2);
      assert.equal(created.outcome, 'CREATED', `fixture: the unit draft (${created.outcome})`);
      const previewed = await rt.preview(A, randomUUID(), created.replay_id, created.draft_revision);
      assert.equal(previewed.outcome, 'PREVIEW_READY', `fixture: the preview (${previewed.outcome})`);
      return { replay_id: created.replay_id, replay_version_id: previewed.replay_version_id };
    };
    const state = async (r) => {
      await owner();
      return (await rows(`SELECT r.current_lifecycle AS lifecycle,
          (SELECT count(*)::int FROM public.replay_version_finalizations f WHERE f.replay_version_id = $2) AS finalized,
          (SELECT count(*)::int FROM public.replay_versions v WHERE v.replay_id = r.id) AS versions,
          (SELECT count(*)::int FROM replay_private.personal_replay_launch_evidence e
            WHERE e.replay_id = r.id AND e.command_kind = 'FINALIZE') AS evidence
        FROM public.replays r WHERE r.id = $1`, [r.replay_id, r.replay_version_id]))[0];
    };
    const r = await legacy();
    assert.deepEqual(await windows(r), [{ schema: 'QANDEEL_REPLAY_RENDER_CONTRACT_V2', bound: true }], 'a V2 preview, as QRE-01\'s');
    const [hint] = await rt.call(A, VIDEO.READ, [r.replay_id, r.replay_version_id]);
    assert.deepEqual([hint.create_available, hint.share_available], [true, true], 'the video is offered for the Replay left at preview');
    const [hint2] = await rt.call(A, VIDEO.READ2, [r.replay_id, r.replay_version_id]);
    assert.equal(hint2.create_available, true, 'by the v2 hint too');
    const command = randomUUID();
    const [made] = await rt.call(A, VIDEO.PREPARE, [command, r.replay_id, r.replay_version_id, 'DOWNLOAD']);
    assert.equal(made.outcome, 'PREPARED', `the established path (${made.outcome})`);
    assert.deepEqual(await state(r), { lifecycle: 'FINALIZED', finalized: 1, versions: 1, evidence: 1 },
      'its exact version finalized by the engine, with its launch evidence; nothing recreated');
    await owner();
    const [{ readable }] = await rows("SELECT voice_private.transient_source_readable_v1($1, 'REPLAY_EXPORT', $2) AS readable", [A, made.package_id]);
    assert.equal(readable, true, 'its export audio source is readable');
    const [retry] = await rt.call(A, VIDEO.PREPARE, [command, r.replay_id, r.replay_version_id, 'DOWNLOAD']);
    assert.deepEqual([retry.outcome, retry.package_id], ['ALREADY_PREPARED', made.package_id], 'a retried command answers what it committed');
    const [share] = await rt.call(A, VIDEO.PREPARE, [randomUUID(), r.replay_id, r.replay_version_id, 'SHARE_EXTERNALLY']);
    assert.equal(share.outcome, 'PREPARED', 'and shared');
    assert.deepEqual(await state(r), { lifecycle: 'FINALIZED', finalized: 1, versions: 1, evidence: 1 }, 'finalized once');
    // The closed gate: nothing is finalized and nothing is packaged.
    const closed = await legacy();
    await rt.setGate('DISABLED', 'UNSATISFIED');
    const [refused] = await rt.call(A, VIDEO.PREPARE, [randomUUID(), closed.replay_id, closed.replay_version_id, 'DOWNLOAD']);
    assert.equal(refused.outcome, 'NOT_AVAILABLE_NOW', 'the closed gate');
    assert.deepEqual(await state(closed), { lifecycle: 'PREVIEW_READY', finalized: 0, versions: 1, evidence: 0 }, 'left exactly as it was');
  });

  await scenario('R15 a message ANDEEL began: whole and in part, its speaker, its place, no analysis claimed, nothing earlier moved, video, isolation, erasure', async () => {
    const A = await human();
    const s = await newSession(A);
    const u1 = await turn(A, s, { role: 'USER', content: 'written', units: 2 });
    await turn(A, s, { role: 'ASSISTANT', source: u1, content: 'answered', units: 1 }); // SP 3 = the open Live Head
    const c = await callRecording(A, s, { USER: [[0, 3000]], QANDEEL: [[3000, 6000]] });
    await turn(A, s, { role: 'USER', voice: { recording: c.recording, a: 0, b: 3000 }, call: { id: c.call, index: 0 } });
    await turn(A, s, { role: 'ASSISTANT', voice: { recording: c.recording, a: 3000, b: 6000 }, call: { id: c.call, index: 0 } });
    await rt.setGate();
    await owner();
    await rows(`SELECT * FROM voice_private.set_voice_launch_capability_v1('REPLAY_AUDIO_DISTRIBUTION', 'ENABLED', 'SATISFIED', 'verify-0209', 'real-PostgreSQL proof')`);
    const earlier = await open(A, s);
    const earlierMoments = await moments2(A, earlier);
    assert.deepEqual([earlier.outcome, earlierMoments.length], ['OPENED', 4]);

    const began = await turn(A, s, { role: 'ASSISTANT', content: 'ANDEEL began this' }); // no source: nobody wrote before it
    const u2 = await turn(A, s, { role: 'USER', content: 'my answer to it', units: 1 });
    const a2 = await turn(A, s, { role: 'ASSISTANT', source: u2, content: 'and it went on' });
    const unanswered = await turn(A, s, { role: 'ASSISTANT', content: 'began, never answered' });

    assert.deepEqual(await moments2(A, earlier), earlierMoments, 'a Replay opened before is exactly what it was');
    assert.equal((await versionOf(A, earlier)).viewing_state, 'VIEWABLE');
    const whole = await open(A, s);
    assert.deepEqual([whole.outcome, whole.moment_count, whole.coverage_class], ['OPENED', 8, 'FULL_SOURCE']);
    const m = await moments2(A, whole);
    assert.deepEqual(m.slice(0, 4).map((x) => [x.source_role, x.original_medium, x.source_text]),
      earlierMoments.map((x) => [x.source_role, x.original_medium, x.source_text]), 'written messages and the call keep their words, voice and order');
    assert.deepEqual(m.slice(4).map((x) => [x.source_role, x.original_medium, x.source_text]), [
      ['ASSISTANT', 'ORIGINAL_TEXT', 'ANDEEL began this'], ['USER', 'ORIGINAL_TEXT', 'my answer to it'],
      ['ASSISTANT', 'ORIGINAL_TEXT', 'and it went on'], ['ASSISTANT', 'ORIGINAL_TEXT', 'began, never answered']], 'its own speaker, at its own instant; no human message is invented');
    assert.deepEqual([m[4], m[7]].map((x) => [x.analysis_state, x.tc]), [['HELD', null], ['HELD', null]], 'it claims no analysis of its own');
    assert.equal((await analysisOf(A, whole, 5)).outcome, 'AVAILABLE', 'the map at its moment is what was understood by then');
    for (const [first, last, words] of [
      [began, u2, ['ANDEEL began this', 'my answer to it']], [began, began, ['ANDEEL began this']],
      [u2, a2, ['my answer to it', 'and it went on']], [unanswered, unanswered, ['began, never answered']]]) {
      const part = await open(A, s, { first, last });
      assert.deepEqual([part.outcome, part.coverage_class], ['OPENED', 'SELECTED_EXCERPT']);
      assert.deepEqual((await moments2(A, part)).map((x) => x.source_text), words, 'exactly the turns chosen');
    }
    const callOnly = await open(A, s, { call: c.call });
    assert.equal(callOnly.moment_count, 2, 'the call holds its own turns, never the message begun after it');
    const [hint] = await rt.call(A, VIDEO.READ, [whole.replay_id, whole.replay_version_id]);
    assert.equal(hint.create_available, true, 'it can be made into a video');
    assert.equal((await rt.call(A, VIDEO.PREPARE, [randomUUID(), whole.replay_id, whole.replay_version_id, 'DOWNLOAD']))[0].outcome, 'PREPARED');
    const B = await human();
    assert.equal((await open(B, s, { first: began, last: began })).outcome, 'UNAVAILABLE', 'another person opens nothing');
    assert.deepEqual(await moments2(B, whole), [], 'and reads nothing');

    const alone = await newSession(A);
    await turn(A, alone, { role: 'ASSISTANT', content: 'a conversation it began' });
    const first = await open(A, alone);
    assert.deepEqual([first.outcome, first.moment_count, (await points(first))[0].state], ['OPENED', 1, 'ABSENT'], 'a conversation that holds nothing else opens, honestly without analysis');

    await owner();
    const [{ id }] = await rows(`INSERT INTO personal_data_private.account_deletions (user_id, command_id, status, requested_at, final_at)
       VALUES ($1, gen_random_uuid(), 'SCHEDULED', clock_timestamp() - interval '8 days', clock_timestamp() - interval '1 day') RETURNING id`, [A]);
    await asRole('service_role');
    const [{ outcome }] = await rows('SELECT public.server_erase_account_v1($1) AS outcome', [id]);
    await owner();
    assert.equal(outcome, 'ERASED');
    assert.equal((await rows('SELECT count(*)::int AS n FROM public.conversation_turns WHERE user_id = $1', [A]))[0].n, 0, 'the messages it began are erased with the rest');
    assert.ok(Object.values(await footprint(A)).every((n) => n === 0));
  });

  await scenario('R11 account erasure removes a source-first Replay with nothing left', async () => {
    const A = await human();
    const s = await newSession(A);
    const u1 = await turn(A, s, { role: 'USER' });
    await turn(A, s, { role: 'ASSISTANT', source: u1 });
    await rt.setGate();
    const r = await open(A, s);
    assert.equal(r.outcome, 'OPENED');
    await owner();
    const [{ id }] = await rows(`INSERT INTO personal_data_private.account_deletions (user_id, command_id, status, requested_at, final_at)
       VALUES ($1, gen_random_uuid(), 'SCHEDULED', clock_timestamp() - interval '8 days', clock_timestamp() - interval '1 day') RETURNING id`, [A]);
    await asRole('service_role');
    const [{ outcome }] = await rows('SELECT public.server_erase_account_v1($1) AS outcome', [id]);
    await owner();
    assert.equal(outcome, 'ERASED');
    const left = await footprint(A);
    assert.ok(Object.values(left).every((n) => n === 0), `nothing of the Replay is left (${JSON.stringify(left)})`);
  });
}

runVerifier('0209', async (setStage) => {
  await rt.client.connect();
  await q("SET lock_timeout = '10s'");
  await q("SET statement_timeout = '120s'");
  await owner();
  const report = createScenarioReport('0209', { query: q, restore: () => owner() });
  setStage('catalogue');
  await verifyCatalogue(report);
  setStage('behaviour');
  await verifyBehaviour(report);
  setStage('after');
  await report.section('R12 after every scenario: the gate is closed again and nothing was committed', async () => {
    await owner();
    const [{ n }] = await rows('SELECT count(*)::int n FROM replay_private.replay_launch_capability_states');
    assert.equal(n, 0, 'no gate row was committed');
  });
  report.print();
  report.assertAllPassed();
}, () => rt.client.end().catch(() => undefined));
