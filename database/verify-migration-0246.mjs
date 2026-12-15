// INTEL-SEMANTIC-REVIEW-01 (ISR-01), ARC 1 Stage 1 completion, work package s1f - migration 0246: the Replay and
// recording reach of a person's deletion (§4.6 step 8, §4.4 row 2) and every Replay reader behind the read filter.
// Real PostgreSQL; every scenario runs in its own transaction and is ROLLED BACK (nothing is committed).
//
//   C1  catalogue: the withdrawal table is default-deny, ACCOUNT_CASCADE; the two triggers; the twelve counted edits, and
//       every earlier counted edit of the erasure, are in place; no application role reaches a new internal
//   C2  EVERY Replay / recording reader (SQL entry points of the app, the service and the media pool) reaches the read
//       filter (the call graph, by definition text)
//   W1  [A1-P3] a Reading's deletion withdraws AT THE COMMAND exactly the Replay versions showing it (NOT_VIEWABLE, the
//       existing SOURCE_NOT_CURRENTLY_AVAILABLE); the person's other Replay and another person's are unchanged
//   W2  [A1-P3] the erasure: ERASED; the withdrawn version re-derives DIVERGED (the exception) and stays withdrawn; every
//       untouched version (the person's other, another person's) stays digest-equal and CURRENT
//   W3  [A1-P3] the next opening rebuilds: a NEW version, VIEWABLE, CURRENT, whose analysis names no erased Reading
//   W4  a closure item no mark names (the command's withdrawal absent) is withdrawn by the erasure's step 0
//   R1  [A1-P3] a conversation's deletion: at the command every reader refuses it (recording, list, read, version,
//       video, export destinations, transient media); the erasure ends ERASED (no longer BLOCKED): recordings, voice rows,
//       Replays, export package, transient export audio and layouts gone; every key in the existing erasure lifecycles
//   R2  a live call still holds its evidence (BLOCKED VOICE, 0237 D5 unchanged); the conversation's Replay is erased
//   F1  [A1-P3] the late Replay: after the deletion no Replay of the conversation can be built (open answers UNAVAILABLE,
//       a direct manifest write is refused); another person's open is unaffected
//   E1  account erasure removes the withdrawals with everything else
//   N1  NEGATIVE CONTROL: without the command's trigger the showing version stays VIEWABLE after the command
//   N2  NEGATIVE CONTROL: without the trigger and the step-0 withdrawal a DIVERGED version stays VIEWABLE after erasure
//   N3  NEGATIVE CONTROL: without the reach the conversation's erasure ends BLOCKED (VOICE) and its recordings stay
//   N4  NEGATIVE CONTROL: without the availability edit a deleted conversation's version stays VIEWABLE
//   N5  NEGATIVE CONTROL: without the recording edit a deleted conversation's recording stays readable
//   N6  NEGATIVE CONTROL: without the list / read edits a deleted conversation's Replay is still listed and read
//   N7  NEGATIVE CONTROL: without the fence a Replay of a deleted conversation is opened
//   N8  NEGATIVE CONTROL: outside the reach (its own setting alone, or with an erasure setting but no Personal erasure
//       gate) the Replay and voice guards refuse the same DELETE
//   P1  [A1-P3] public evidence: a package of a withheld version is withheld, so its publication cannot stand
//   Z   nothing was committed
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createPersonalReplayRuntime, runVerifier } from './replay-personal-verifier-support.mjs';
import { createScenarioReport } from './verifier-scenarios.mjs';
import { fixtureCall } from './live-call-0189-anchor.mjs';

const rt = createPersonalReplayRuntime(process.env.DATABASE_URL);
const { q, rows, asRole } = rt;
const owner = () => asRole('postgres');
const one = async (sql, v = []) => (await rows(sql, v))[0];
const count = async (sql, v = []) => Number((await one(`SELECT (${sql}) AS n`, v)).n);
const OPEN = 'public.open_my_replay_selection_v1(uuid,uuid,uuid,uuid,uuid)';
const VIDEO_READ = 'public.read_my_replay_video_availability_v2(uuid,uuid)';
const VIDEO_PREPARE = 'public.prepare_my_replay_video_package_v1(uuid,uuid,uuid,text)';
const MOMENT_ANALYSIS = 'public.read_my_replay_moment_analysis_v4(uuid,uuid,integer)';
const STEP = 'cognition_private.erasure_step_v1(cognition_private.erasure_runs,integer)';
const AVAILABILITY = 'public.derive_replay_version_current_availability_v1(uuid,uuid)';
const READABLE = 'voice_private.recording_readable_v1(uuid,uuid)';
const LIST = 'replay_private.list_my_conversation_replays_v1(uuid)';
const READ = 'replay_private.read_my_replay_v1(uuid)';
const POOL = 'qandeel_replay_media';
const EDITED = [STEP, 'cognition_private.session_evidence_residue_v1(uuid,uuid)', AVAILABILITY, READ, LIST, READABLE,
  'voice_private.public_media_publication_stands_v1(uuid)', 'public.reject_replay_component_mutation_v1()',
  'public.reject_replay_version_component_mutation_v1()', 'public.reject_replay_distribution_mutation_v1()',
  'replay_private.reject_personal_replay_launch_evidence_mutation_v1()', 'voice_private.account_erasure_delete_v1()'];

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
/** A call of the conversation with its stored (or still written) recording and objects (verify-0209's fixture). */
async function callRecording(user, session, tracks, { inProgress = false } = {}) {
  const id = randomUUID();
  await owner();
  const startedAt = at();
  const call = await fixtureCall(q, rows, { id: randomUUID(), user, session, startedAt });
  if (!inProgress) {
    await q(`UPDATE voice_private.calls SET state = 'ENDED', end_reason = 'USER_ENDED', ended_at = clock_timestamp(), grace_until = NULL,
               seat_lease_until = NULL WHERE id = $1`, [call]);
  }
  await q(`INSERT INTO voice_private.recordings (id, user_id, session_id, recording_kind, call_id, started_at, retention_expires_at,
                                                 recording_state, sealed_by, writer_lease_until)
           VALUES ($1, $2, $3, 'LIVE_CALL', $4, $5::timestamptz, $5::timestamptz + interval '30 days',
                   CASE WHEN $6 THEN 'RECORDING' ELSE 'STORED' END, CASE WHEN $6 THEN NULL ELSE 'WRITER' END,
                   CASE WHEN $6 THEN clock_timestamp() + interval '1 minute' END)`, [id, user, session, call, startedAt, inProgress]);
  const keys = [];
  for (const [track, pieces] of Object.entries(tracks)) {
    for (const [index, [start, end]] of pieces.entries()) {
      const key = `voice-call/${randomUUID()}`;
      keys.push(key);
      await q(`INSERT INTO voice_private.recording_objects (recording_id, track, segment_index, storage_key, object_state, content_type,
                 byte_size, clock_start_ms, clock_end_ms, upload_deadline, stored_at)
               VALUES ($1, $2, $3, $4, 'STORED', 'audio/ogg', 1000, $5, $6, clock_timestamp(), clock_timestamp())`,
      [id, track, index, key, start, end]);
    }
  }
  return { recording: id, call, keys };
}
/** One turn (verify-0209's fixture, reduced): typed or spoken in a call, with `units` committed units. */
async function turn(user, session, { role, content = null, source = null, voice = null, call = null, units = 0 }) {
  await owner();
  const id = randomUUID();
  const text = content ?? `${role.toLowerCase()} words ${id.slice(0, 8)}`;
  await q(`INSERT INTO public.conversation_turns (id, session_id, user_id, role, status, content, source_turn_id, created_at, updated_at)
           VALUES ($1, $2, $3, $4, 'COMPLETED', $5, $6, $7::timestamptz, $7::timestamptz)`, [id, session, user, role, text, source, at()]);
  if (call) {
    await q(`INSERT INTO public.conversation_call_turns (turn_id, user_id, session_id, call_id, call_turn_index, turn_role, turn_channel,
               retrieval_terms) VALUES ($1, $2, $3, $4, $5, $6, 'SPEECH', ARRAY[]::text[])`, [id, user, session, call.id, call.index, role]);
  }
  if (voice) {
    const assistant = role === 'ASSISTANT';
    await q(`INSERT INTO public.conversation_turn_voice_sources
               (turn_id, user_id, session_id, source_role, source_modality, transcript_origin, asr_confidence_band, recording_id,
                anchor_start_ms, anchor_end_ms, spoken, delivery_state)
             VALUES ($1, $2, $3, $4, 'LIVE_CALL_SPEECH', $5, $6, $7, $8, $9, $10, $11)`,
    [id, user, session, role, assistant ? null : 'MACHINE_ASR', assistant ? null : 'HIGH', voice.recording, voice.a, voice.b,
      assistant ? true : null, assistant ? 'COMPLETE' : null]);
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
/** A spoken conversation: one ended call, its stored recording (two objects), two spoken turns. */
async function voiceConversation(user) {
  const s = await newSession(user);
  const c = await callRecording(user, s, { USER: [[0, 3000]], QANDEEL: [[3000, 6000]] });
  const u1 = await turn(user, s, { role: 'USER', voice: { recording: c.recording, a: 0, b: 3000 }, call: { id: c.call, index: 0 } });
  await turn(user, s, { role: 'ASSISTANT', source: u1, voice: { recording: c.recording, a: 3000, b: 6000 }, call: { id: c.call, index: 0 } });
  return { s, ...c };
}
const open = async (user, session, { call = null } = {}) => (await rt.call(user, OPEN, [randomUUID(), session, call, null, null]))[0];
async function viewing(user, r) {
  const [v] = await rt.version(user, r.replay_id, r.replay_version_id);
  return v ? `${v.viewing_state}${v.not_viewable_class ? `:${v.not_viewable_class}` : ''}` : 'NONE';
}
async function asOwnerOf(user, work) {
  await owner();
  await q("SELECT set_config('request.jwt.claims', $1, true)", [JSON.stringify({ sub: user, role: 'authenticated' })]);
  try { return await work(); } finally { await q("SELECT set_config('request.jwt.claims', '', true)"); }
}
const truth = (user, version) => asOwnerOf(user, async () => (await one('SELECT * FROM public.derive_replay_version_truth_currency_v1($1)', [version])).currency_state);
async function digests(version) {
  await owner();
  return (await rows(`SELECT pt.point_digest d FROM public.replay_versions v JOIN public.replay_analytical_projection_points pt
                        ON pt.projection_version_id = v.analytical_projection_version_id WHERE v.id = $1 ORDER BY pt.selected_ordinal`, [version]))
    .map((x) => x.d);
}
/** The re-derivation of every analysed point of a version (the digest the truth check compares). */
const integrity = async (user, version) => ({ truth: await truth(user, version), digests: await digests(version) });
async function srv(sql, v = []) {
  await asRole('service_role');
  try { return await rows(sql, v); } finally { await owner().catch(() => undefined); }
}
async function pool(sql, v = []) {
  await asRole(POOL);
  try { return await rows(sql, v); } finally { await owner().catch(() => undefined); }
}
const suppress = async (u, kind, ids) => (await srv('SELECT * FROM public.server_suppress_cognitive_subjects_v1($1, gen_random_uuid(), $2, $3::uuid[])',
  [u, kind, ids]))[0].outcome;
const runOf = async (u, kind, id) => (await one('SELECT id FROM cognition_private.erasure_runs WHERE user_id = $1 AND subject_kind = $2 AND subject_id = $3',
  [u, kind, id]))?.id;
async function erase(run) {
  for (let i = 1; i <= 40; i += 1) {
    const [r] = await srv('SELECT * FROM public.server_erase_cognitive_run_v1($1, 64)', [run]);
    if (r.outcome !== 'IN_PROGRESS') return r;
  }
  throw new Error('the erasure did not finish in 40 passes');
}
async function deleteAndErase(u, kind, id) {
  assert.equal(await suppress(u, kind, [id]), 'SUPPRESSED', `the ${kind} deletion is accepted`);
  const run = await runOf(u, kind, id);
  assert.ok(run, 'the deletion recorded its erasure run');
  return erase(run);
}
const withdrawn = (version) => count('SELECT count(*) FROM cognition_private.replay_version_withdrawals WHERE replay_version_id = $1', [version]);
/** A function's live definition rewritten in place (inside the scenario's transaction; rolled back with it). */
async function rewrite(fn, from, to) {
  await owner();
  const [{ def }] = await rows('SELECT pg_get_functiondef($1::regprocedure) def', [fn]);
  assert.equal(def.split(from).length - 1, 1, `${fn}: the in-place disablement matches exactly once`);
  await q(def.split(from).join(to));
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
/** Two people, three Replays of conversations with Readings: A's c1 and c2, B's c3. */
async function threeReplays() {
  const A = await human();
  const B = await human();
  const c1 = await rt.provisionConversation(A);
  const c2 = await rt.provisionConversation(A);
  const c3 = await rt.provisionConversation(B);
  await rt.setGate();
  const r1 = await open(A, c1.session);
  const r2 = await open(A, c2.session);
  const r3 = await open(B, c3.session);
  for (const r of [r1, r2, r3]) assert.equal(r.outcome, 'OPENED', `fixture: the Replay opens (${r.outcome})`);
  const before = { r1: await integrity(A, r1.replay_version_id), r2: await integrity(A, r2.replay_version_id), r3: await integrity(B, r3.replay_version_id) };
  for (const k of ['r1', 'r2', 'r3']) {
    assert.equal(before[k].truth, 'CURRENT', `fixture: ${k} re-derives CURRENT`);
    assert.ok(before[k].digests.length > 0, `fixture: ${k} has analysed points`);
  }
  return { A, B, c1, c2, c3, r1, r2, r3, before };
}
async function analysisText(user, r) {
  const out = [];
  for (let i = 1; i <= r.moment_count; i += 1) out.push(JSON.stringify((await rt.call(user, MOMENT_ANALYSIS, [r.replay_id, r.replay_version_id, i]))[0] ?? null));
  return out.join('\n');
}

// ------------------------------------------------------------------------------------------------------------ catalogue
async function catalogue(report) {
  await report.section('C1 catalogue: the withdrawals are default-deny and ACCOUNT_CASCADE; two triggers; twelve counted edits; earlier edits intact', async () => {
    await owner();
    const t = await one(`SELECT c.relrowsecurity rls, pg_get_userbyid(c.relowner) o FROM pg_class c WHERE c.oid = 'cognition_private.replay_version_withdrawals'::regclass`);
    assert.deepEqual(t, { rls: true, o: 'postgres' });
    for (const role of ['anon', 'authenticated', 'service_role', POOL]) {
      assert.equal((await one("SELECT has_table_privilege($1, 'cognition_private.replay_version_withdrawals', 'SELECT,INSERT,UPDATE,DELETE') p", [role])).p, false, role);
    }
    assert.equal((await one("SELECT coverage FROM account_erasure_private.coverage_registry WHERE relation = 'cognition_private.replay_version_withdrawals'")).coverage, 'ACCOUNT_CASCADE');
    assert.equal((await one(`SELECT confdeltype d FROM pg_constraint WHERE conrelid = 'cognition_private.replay_version_withdrawals'::regclass
                             AND contype = 'f' AND confrelid = 'public.users'::regclass`)).d, 'c');
    assert.deepEqual(await rows(`SELECT colname c FROM (SELECT a.attname colname FROM pg_attribute a
        WHERE a.attrelid = 'cognition_private.replay_version_withdrawals'::regclass AND a.attnum > 0 AND NOT a.attisdropped) x ORDER BY 1`),
    [{ c: 'cause' }, { c: 'replay_id' }, { c: 'replay_version_id' }, { c: 'user_id' }, { c: 'withdrawn_at' }], 'content-free: ids, cause, time');
    const trig = await rows(`SELECT tgrelid::regclass::text rel, tgtype, tgenabled e FROM pg_trigger WHERE NOT tgisinternal
        AND tgfoid IN ('cognition_private.withdraw_replays_on_mark_v1()'::regprocedure, 'cognition_private.refuse_barred_replay_source_v1()'::regprocedure) ORDER BY 1`);
    assert.deepEqual(trig, [{ rel: 'cognition_private.suppression_marks', tgtype: 7, e: 'O' }, { rel: 'replay_source_manifest_versions', tgtype: 7, e: 'O' }],
      'BEFORE INSERT FOR EACH ROW, enabled');
    for (const fn of EDITED) {
      const src = (await one('SELECT prosrc s FROM pg_proc WHERE oid = $1::regprocedure', [fn])).s;
      assert.ok(src.includes('ISR-01 (0246)'), `${fn} carries 0246's counted edit`);
    }
    const step = (await one('SELECT prosrc s FROM pg_proc WHERE oid = $1::regprocedure', [STEP])).s;
    for (const mark of ['erasure_evidence_items_v1(', 'erasure_understanding_revisions_v1(', 'erasure_hearing_sessions_v1(', 'erasure_episode_sessions_v1(',
      'erase_knowledge_embeddings_v1(p_run);\n    -- ISR-01 (0246)']) assert.ok(step.includes(mark), `the step function keeps ${mark}`);
    assert.ok(step.indexOf('erasure_withdraw_replays_v1') < step.indexOf('WHEN 1 THEN'), 'the withdrawal is in step 0, before anything is erased');
    assert.ok(step.indexOf('erase_session_replays_and_voice_v1') < step.indexOf("erase_where_v1('public.conversation_sessions'"), 'the reach precedes the evidence');
    assert.deepEqual(await rows(`SELECT p.oid::regprocedure::text f FROM pg_proc p WHERE p.pronamespace = 'cognition_private'::regnamespace
        AND (has_function_privilege('service_role', p.oid, 'EXECUTE') OR has_function_privilege('authenticated', p.oid, 'EXECUTE')
             OR has_function_privilege('anon', p.oid, 'EXECUTE') OR has_function_privilege($1, p.oid, 'EXECUTE'))`, [POOL]), []);
  });

  await report.section('C2 every Replay / recording reader reaches the read filter (the call graph of their definitions)', async () => {
    await owner();
    const fns = await rows(`SELECT n.nspname || '.' || p.proname AS name, p.prosrc FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
                             WHERE n.nspname IN ('public', 'replay_private', 'voice_private', 'cognition_private') AND p.prosrc IS NOT NULL`);
    const src = new Map();
    for (const f of fns) src.set(f.name, `${src.get(f.name) ?? ''}\n${f.prosrc}`);
    const names = [...src.keys()];
    const callees = (name) => names.filter((n) => n !== name && (src.get(name) ?? '').includes(`${n}(`));
    const GATES = new Set(['public.derive_replay_version_current_availability_v1', 'voice_private.recording_readable_v1',
      'voice_private.public_media_publication_stands_v1', 'cognition_private.replay_of_barred_conversation_v1', 'cognition_private.subject_barred_v1']);
    const reaches = (start) => {
      const seen = new Set([start]);
      const todo = [start];
      while (todo.length) {
        const n = todo.pop();
        if (GATES.has(n)) return true;
        for (const c of callees(n)) if (!seen.has(c)) { seen.add(c); todo.push(c); }
      }
      return false;
    };
    const READERS = [
      // the app (authenticated)
      'replay_private.read_my_replay_v1', 'replay_private.list_my_conversation_replays_v1', 'replay_private.read_my_replay_version_v1',
      'replay_private.read_my_replay_moments_v1', 'replay_private.read_my_replay_moments_v2', 'replay_private.read_my_replay_moment_analysis_v4',
      'replay_private.read_my_replay_video_availability_v1', 'replay_private.read_my_replay_video_availability_v2',
      'replay_private.prepare_my_replay_video_package_v1', 'replay_private.publish_my_replay_video_v1', 'replay_private.open_my_replay_selection_v1',
      // the service
      'public.resolve_replay_version_current_usability_v1', 'public.resolve_replay_version_audio_plan_v1',
      'public.server_list_voice_recordings_v1', 'public.server_read_voice_recording_objects_v1',
      // the media pool
      'public.server_read_transient_media_map_v1', 'public.server_read_transient_media_job_v1', 'public.server_read_transient_media_v1',
      'public.server_check_transient_media_v1', 'public.server_request_transient_media_v1', 'public.server_read_replay_version_availability_v1',
      'public.server_read_replay_version_attention_v1', 'public.server_request_transient_export_audio_v1', 'public.server_read_transient_export_job_v1',
      'public.server_read_export_destinations_v1', 'public.server_check_export_delivery_v1', 'public.server_resolve_public_media_v1'];
    const missing = READERS.filter((r) => !src.has(r));
    assert.deepEqual(missing, [], 'every listed reader exists');
    assert.deepEqual(READERS.filter((r) => !reaches(r)), [], 'every reader reaches the read filter');
  });
}

// ------------------------------------------------------------------------------------------------------------ behaviour
async function behaviour(report) {
  const only = process.env.ISR_0246_ONLY ? new RegExp(process.env.ISR_0246_ONLY, 'u') : null;
  const scenario = async (name, body) => {
    if (only && !only.test(name)) return;
    await owner();
    await q('BEGIN');
    try { await report.isolated(name, body); } finally { await q('ROLLBACK').catch(() => undefined); }
  };

  await scenario('W1 [A1-P3] a Reading\'s deletion withdraws at the command exactly the versions showing it; the rest is unchanged', async () => {
    const w = await threeReplays();
    assert.equal(await suppress(w.A, 'READING', [w.c1.readingA]), 'SUPPRESSED');
    assert.equal(await withdrawn(w.r1.replay_version_id), 1, 'the version showing the Reading is withdrawn at the command');
    assert.equal(await viewing(w.A, w.r1), 'NOT_VIEWABLE:SOURCE_NOT_CURRENTLY_AVAILABLE', 'and reads NOT_VIEWABLE at once (existing vocabulary)');
    assert.equal((await rt.call(w.A, MOMENT_ANALYSIS, [w.r1.replay_id, w.r1.replay_version_id, 1]))[0].outcome, 'NOT_VIEWABLE', 'its analysis is not read');
    assert.deepEqual([await withdrawn(w.r2.replay_version_id), await withdrawn(w.r3.replay_version_id)], [0, 0], 'nothing else is withdrawn');
    assert.deepEqual([await viewing(w.A, w.r2), await viewing(w.B, w.r3)], ['VIEWABLE', 'VIEWABLE']);
    assert.deepEqual(await integrity(w.A, w.r2.replay_version_id), w.before.r2, 'the person\'s other Replay: digest-equal');
    assert.deepEqual(await integrity(w.B, w.r3.replay_version_id), w.before.r3, 'another person\'s Replay: digest-equal');
  });

  await scenario('W2 [A1-P3] the erasure: ERASED; the withdrawn version is the exception (DIVERGED); every other version digest-equal', async () => {
    const w = await threeReplays();
    const r = await deleteAndErase(w.A, 'READING', w.c1.readingA);
    assert.deepEqual([r.outcome, r.residue_classes], ['ERASED', null]);
    assert.equal(await count('SELECT count(*) FROM public.hypotheses WHERE id = $1', [w.c1.readingA]), 0, 'the Reading is erased');
    assert.equal(await truth(w.A, w.r1.replay_version_id), 'DIVERGED', 'the withdrawn version showed the deleted Reading (the exception is real)');
    assert.equal(await viewing(w.A, w.r1), 'NOT_VIEWABLE:SOURCE_NOT_CURRENTLY_AVAILABLE', 'and stays withdrawn');
    assert.deepEqual(await integrity(w.A, w.r2.replay_version_id), w.before.r2, 'the person\'s other Replay: digest-equal and CURRENT');
    assert.deepEqual(await integrity(w.B, w.r3.replay_version_id), w.before.r3, 'another person\'s Replay: digest-equal and CURRENT');
    assert.deepEqual([await viewing(w.A, w.r2), await viewing(w.B, w.r3)], ['VIEWABLE', 'VIEWABLE']);
    assert.equal(await count('SELECT count(*) FROM cognition_private.replay_version_withdrawals WHERE user_id = $1', [w.B]), 0);
  });

  await scenario('W3 [A1-P3] the next opening rebuilds a NEW version from the as-of projection without the erased Reading', async () => {
    const w = await threeReplays();
    const shownBefore = await analysisText(w.A, w.r1);
    assert.ok(shownBefore.includes(w.c1.readingA), 'fixture: the first version showed the Reading');
    assert.equal((await deleteAndErase(w.A, 'READING', w.c1.readingA)).outcome, 'ERASED');
    const again = await open(w.A, w.c1.session);
    assert.equal(again.outcome, 'OPENED');
    assert.notEqual(again.replay_version_id, w.r1.replay_version_id, 'a NEW version (the withdrawn one is never reused)');
    assert.equal(await viewing(w.A, again), 'VIEWABLE');
    assert.equal(await truth(w.A, again.replay_version_id), 'CURRENT');
    const shown = await analysisText(w.A, again);
    assert.equal(shown.includes(w.c1.readingA), false, 'the rebuilt Replay names no erased Reading');
    assert.ok(shown.includes(w.c1.readingB), 'and still shows what was not deleted');
    assert.equal(await withdrawn(w.r1.replay_version_id), 1, 'the withdrawn version stays withdrawn');
  });

  await scenario('W4 a closure item no mark named is withdrawn by the erasure\'s step 0 (the command\'s trigger absent)', async () => {
    const w = await threeReplays();
    await owner();
    await q('ALTER TABLE cognition_private.suppression_marks DISABLE TRIGGER suppression_marks_withdraw_replays');
    assert.equal(await suppress(w.A, 'READING', [w.c1.readingA]), 'SUPPRESSED');
    assert.equal(await withdrawn(w.r1.replay_version_id), 0, 'nothing withdrawn at the command (trigger off)');
    await q('ALTER TABLE cognition_private.suppression_marks ENABLE TRIGGER suppression_marks_withdraw_replays');
    const r = await erase(await runOf(w.A, 'READING', w.c1.readingA));
    assert.equal(r.outcome, 'ERASED');
    assert.equal(await withdrawn(w.r1.replay_version_id), 1, 'the erasure\'s step 0 withdrew it, before the Reading was erased');
    assert.equal(await viewing(w.A, w.r1), 'NOT_VIEWABLE:SOURCE_NOT_CURRENTLY_AVAILABLE');
    assert.deepEqual(await integrity(w.A, w.r2.replay_version_id), w.before.r2);
  });

  /** A spoken conversation with a Replay and an export (package, layout, transient export audio), plus a typed one. */
  async function spokenWorld({ inProgress = false } = {}) {
    const A = await human();
    const v = await voiceConversation(A);
    const other = await rt.provisionConversation(A);
    await rt.setGate();
    await owner();
    await rows(`SELECT * FROM voice_private.set_voice_launch_capability_v1('REPLAY_AUDIO_DISTRIBUTION', 'ENABLED', 'SATISFIED', 'verify-0246', 'real-PostgreSQL proof')`);
    const r = await open(A, v.s, { call: v.call });
    assert.equal(r.outcome, 'OPENED', `fixture: the spoken conversation opens (${r.outcome})`);
    const ro = await open(A, other.session);
    assert.equal(ro.outcome, 'OPENED');
    const before = await integrity(A, ro.replay_version_id);
    let pkg = null;
    let artifacts = [];
    if (inProgress) {
      // A second call of the conversation, still connecting, its recording still being written (the live call).
      await callRecording(A, v.s, { USER: [[0, 1000]] }, { inProgress: true });
    } else {
      const [made] = await rt.call(A, VIDEO_PREPARE, [randomUUID(), r.replay_id, r.replay_version_id, 'DOWNLOAD']);
      assert.equal(made.outcome, 'PREPARED', `fixture: the export package (${made.outcome})`);
      pkg = made.package_id;
      await pool('SELECT * FROM public.server_request_transient_export_audio_v1($1, $2, $3, $4::integer[])', [A, pkg, randomUUID(), []]);
      artifacts = await rows('SELECT id, storage_key FROM voice_private.transient_media_artifacts WHERE user_id = $1 AND replay_version_id = $2', [A, r.replay_version_id]);
      assert.ok(artifacts.length > 0, 'fixture: transient export audio exists');
    }
    return { A, v, r, other, ro, before, pkg, artifacts };
  }

  await scenario('R1 [A1-P3] a conversation\'s deletion: every reader refuses it at the command; the erasure ends ERASED, every key in its lifecycle', async () => {
    const x = await spokenWorld();
    await owner();
    assert.equal((await one('SELECT voice_private.recording_readable_v1($1, $2) r', [x.A, x.v.recording])).r, true, 'fixture: readable');
    assert.equal(await suppress(x.A, 'SESSION', [x.v.s]), 'SUPPRESSED');
    // At the command (the marks and withdrawals at read time).
    await owner();
    assert.equal((await one('SELECT voice_private.recording_readable_v1($1, $2) r', [x.A, x.v.recording])).r, false, 'the recording is not readable');
    assert.equal((await srv('SELECT * FROM public.server_list_voice_recordings_v1($1)', [x.A])).filter((y) => y.recording_id === x.v.recording).length, 0, 'not listed');
    assert.equal((await srv('SELECT * FROM public.server_read_voice_recording_objects_v1($1, $2)', [x.A, x.v.recording])).length, 0, 'its objects are not served');
    assert.deepEqual(await rt.list(x.A, x.v.s), [], 'the conversation lists no Replay');
    assert.deepEqual(await rt.read(x.A, x.r.replay_id), [], 'the Replay is not read');
    assert.equal(await viewing(x.A, x.r), 'NOT_VIEWABLE:SOURCE_NOT_CURRENTLY_AVAILABLE', 'the version is not viewable');
    const [hint] = await rt.call(x.A, VIDEO_READ, [x.r.replay_id, x.r.replay_version_id]);
    assert.equal(hint.create_available, false, 'no video can be made of it');
    const destinations = await pool('SELECT * FROM public.server_read_export_destinations_v1($1, $2)', [x.A, x.pkg]);
    assert.ok(destinations.every((d) => d.available !== true && d.delivery_available !== true), `no export destination stands (${JSON.stringify(destinations)})`);
    for (const a of x.artifacts) {
      const served = await pool('SELECT * FROM public.server_read_transient_media_v1($1, $2)', [x.A, a.id]);
      assert.ok(served.every((s) => !s.storage_key), 'no transient export audio is served');
    }
    assert.equal(await viewing(x.A, x.ro), 'VIEWABLE', 'the person\'s other conversation is untouched');
    // The erasure.
    const r = await erase(await runOf(x.A, 'SESSION', x.v.s));
    assert.deepEqual([r.outcome, r.residue_classes], ['ERASED', null], `ERASED, no longer BLOCKED (VOICE / REPLAY) (${JSON.stringify(r)})`);
    await owner();
    const left = {
      session: await count('SELECT count(*) FROM public.conversation_sessions WHERE id = $1', [x.v.s]),
      recordings: await count('SELECT count(*) FROM voice_private.recordings WHERE session_id = $1', [x.v.s]),
      objects: await count('SELECT count(*) FROM voice_private.recording_objects WHERE recording_id = $1', [x.v.recording]),
      calls: await count('SELECT count(*) FROM voice_private.calls WHERE id = $1', [x.v.call]),
      voiceSources: await count('SELECT count(*) FROM public.conversation_turn_voice_sources WHERE session_id = $1', [x.v.s]),
      callTurns: await count('SELECT count(*) FROM public.conversation_call_turns WHERE session_id = $1', [x.v.s]),
      replays: await count('SELECT count(*) FROM public.replays WHERE id = $1', [x.r.replay_id]),
      manifests: await count('SELECT count(*) FROM public.replay_source_manifest_versions WHERE personal_session_id = $1', [x.v.s]),
      packages: await count('SELECT count(*) FROM public.replay_distribution_package_versions WHERE id = $1', [x.pkg]),
      artifacts: await count('SELECT count(*) FROM voice_private.transient_media_artifacts WHERE replay_version_id = $1', [x.r.replay_version_id]),
      layouts: await count('SELECT count(*) FROM voice_private.export_audio_layouts WHERE replay_version_id = $1', [x.r.replay_version_id]),
      withdrawals: await count('SELECT count(*) FROM cognition_private.replay_version_withdrawals WHERE replay_version_id = $1', [x.r.replay_version_id]),
    };
    assert.ok(Object.values(left).every((n) => n === 0), `the conversation, its recordings, voice rows, Replays and exports are gone (${JSON.stringify(left)})`);
    assert.equal(await count('SELECT count(*) FROM introduction_sharing_private.media_erasure_queue WHERE storage_key = ANY ($1::text[])', [x.v.keys]),
      x.v.keys.length, 'every recording object key is in the existing media erasure queue');
    assert.equal(await count(`SELECT count(*) FROM voice_private.transient_media_erasures WHERE storage_key = ANY ($1::text[])
                              AND erased_at IS NULL AND due_at <= clock_timestamp()`, [x.artifacts.map((a) => a.storage_key).filter(Boolean)]),
    x.artifacts.filter((a) => a.storage_key).length, 'every transient export key is due for erasure now (the existing lifecycle)');
    assert.equal(await count("SELECT count(*) FROM cognition_private.suppression_marks WHERE user_id = $1 AND subject_kind = 'SESSION' AND subject_id = $2",
      [x.A, x.v.s]), 1, 'the content-free mark stays');
    assert.deepEqual(await integrity(x.A, x.ro.replay_version_id), x.before, 'the person\'s other conversation\'s Replay: digest-equal');
  });

  await scenario('R2 a live call still holds its evidence (BLOCKED VOICE, 0237 D5 unchanged); the conversation\'s Replay is erased', async () => {
    const x = await spokenWorld({ inProgress: true });
    const r = await deleteAndErase(x.A, 'SESSION', x.v.s);
    assert.deepEqual([r.outcome, r.residue_classes], ['BLOCKED', ['VOICE']], JSON.stringify(r));
    await owner();
    assert.deepEqual([await count('SELECT count(*) FROM voice_private.recordings WHERE session_id = $1', [x.v.s]),
      await count('SELECT count(*) FROM public.conversation_sessions WHERE id = $1', [x.v.s])], [2, 1], 'the live call\'s evidence stays');
    assert.equal(await count('SELECT count(*) FROM public.replays WHERE id = $1', [x.r.replay_id]), 0, 'the conversation\'s Replay is erased');
    assert.deepEqual(await rt.list(x.A, x.v.s), [], 'and still barred for every reader');
  });

  await scenario('P1 [A1-P3] public evidence: a package of a withheld version is withheld, so its publication cannot stand', async () => {
    const x = await spokenWorld();
    await owner();
    assert.equal((await one('SELECT cognition_private.replay_package_withheld_v1($1) w', [x.pkg])).w, false, 'fixture: not withheld');
    assert.equal(await suppress(x.A, 'SESSION', [x.v.s]), 'SUPPRESSED');
    await owner();
    assert.equal((await one('SELECT cognition_private.replay_package_withheld_v1($1) w', [x.pkg])).w, true, 'withheld at the command');
    assert.equal((await one('SELECT voice_private.public_media_publication_stands_v1($1) s', [x.pkg])).s, false, 'its publication does not stand');
    const src = (await one("SELECT prosrc s FROM pg_proc WHERE oid = 'voice_private.public_media_publication_stands_v1(uuid)'::regprocedure")).s;
    assert.ok(src.includes('AND NOT cognition_private.replay_package_withheld_v1(p_package_id)'), 'the standing test requires a version not withheld');
  });

  await scenario('F1 [A1-P3] the late Replay: no Replay of a deleted conversation is built; another person\'s open is unaffected', async () => {
    const A = await human();
    const B = await human();
    const c = await rt.provisionConversation(A);
    const d = await rt.provisionConversation(B);
    await rt.setGate();
    assert.equal(await suppress(A, 'SESSION', [c.session]), 'SUPPRESSED');
    const before = await count('SELECT count(*) FROM public.replays WHERE created_by_user_id = $1', [A]);
    assert.equal((await open(A, c.session)).outcome, 'UNAVAILABLE', 'the open answers its existing UNAVAILABLE');
    assert.equal(await count('SELECT count(*) FROM public.replays WHERE created_by_user_id = $1', [A]), before, 'nothing was built');
    await owner();
    const [{ id: replay }] = await rows('SELECT id FROM public.replays LIMIT 1').then((x) => (x.length ? x : [{ id: randomUUID() }]));
    const e = await rejected(() => q(`INSERT INTO public.replay_source_manifest_versions (id, replay_id, manifest_revision, source_class, creation_authority_basis,
          personal_session_id, personal_owner_user_id, personal_frontier_session_position, item_count, authorized_universe_item_count)
        VALUES (gen_random_uuid(), $1, 1, 'MY_WORLD', 'OWNER', $2, $3, 1, 1, 1)`, [replay, c.session, A]), ['P0002', '23503', '23514', '23502']);
    assert.equal(e.code, 'P0002', `the fence refuses before any other check (${e.code} ${e.message})`);
    assert.equal((await open(B, d.session)).outcome, 'OPENED', 'another person is unaffected');
  });

  await scenario('E1 account erasure removes the withdrawals with everything else', async () => {
    const w = await threeReplays();
    assert.equal(await suppress(w.A, 'READING', [w.c1.readingA]), 'SUPPRESSED');
    assert.equal(await withdrawn(w.r1.replay_version_id), 1);
    await owner();
    const [{ id }] = await rows(`INSERT INTO personal_data_private.account_deletions (user_id, command_id, status, requested_at, final_at)
       VALUES ($1, gen_random_uuid(), 'SCHEDULED', clock_timestamp() - interval '8 days', clock_timestamp() - interval '1 day') RETURNING id`, [w.A]);
    const [{ outcome }] = await srv('SELECT public.server_erase_account_v1($1) AS outcome', [id]);
    assert.equal(outcome, 'ERASED');
    assert.equal(await count('SELECT count(*) FROM cognition_private.replay_version_withdrawals WHERE user_id = $1', [w.A]), 0, 'no withdrawal survives');
    assert.deepEqual(await integrity(w.B, w.r3.replay_version_id), w.before.r3, 'another person\'s Replay: digest-equal');
  });

  // ---------------------------------------------------------------------------------------------- negative controls
  await scenario('N1 NEGATIVE CONTROL: without the command\'s trigger the showing version stays VIEWABLE after the command', async () => {
    const w = await threeReplays();
    await owner();
    await q('ALTER TABLE cognition_private.suppression_marks DISABLE TRIGGER suppression_marks_withdraw_replays');
    assert.equal(await suppress(w.A, 'READING', [w.c1.readingA]), 'SUPPRESSED');
    assert.equal(await viewing(w.A, w.r1), 'VIEWABLE', 'disabled: the version showing the deleted Reading is still viewable');
  });

  await scenario('N2 NEGATIVE CONTROL: without the trigger and step 0\'s withdrawal a DIVERGED version stays VIEWABLE after erasure', async () => {
    const w = await threeReplays();
    await owner();
    await q('ALTER TABLE cognition_private.suppression_marks DISABLE TRIGGER suppression_marks_withdraw_replays');
    await rewrite(STEP, '    n := n + cognition_private.erasure_withdraw_replays_v1(p_run);\n', '');
    assert.equal((await deleteAndErase(w.A, 'READING', w.c1.readingA)).outcome, 'ERASED');
    assert.equal(await truth(w.A, w.r1.replay_version_id), 'DIVERGED');
    assert.equal(await viewing(w.A, w.r1), 'VIEWABLE', 'disabled: a version showing deleted content would stay viewable');
  });

  await scenario('N3 NEGATIVE CONTROL: without the reach the conversation\'s erasure ends BLOCKED and its recordings stay', async () => {
    const x = await spokenWorld();
    await rewrite(STEP, '    n := cognition_private.erase_session_replays_and_voice_v1(p_run);\n', '');
    const r = await deleteAndErase(x.A, 'SESSION', x.v.s);
    assert.equal(r.outcome, 'BLOCKED', `disabled: BLOCKED (${JSON.stringify(r.residue_classes)})`);
    await owner();
    assert.equal(await count('SELECT count(*) FROM voice_private.recordings WHERE session_id = $1', [x.v.s]), 1, 'disabled: the recording stays');
  });

  await scenario('N4 NEGATIVE CONTROL: without the availability edit a deleted conversation\'s version stays VIEWABLE', async () => {
    // A typed conversation: no recording whose own read filter would also close the version (R1 shows both together).
    const w = await threeReplays();
    await rewrite(AVAILABILITY, '  IF cognition_private.replay_version_withheld_v1(version.id) THEN', '  IF false THEN');
    assert.equal(await suppress(w.A, 'SESSION', [w.c1.session]), 'SUPPRESSED');
    assert.equal(await viewing(w.A, w.r1), 'VIEWABLE', 'disabled: viewable after the deletion');
  });

  await scenario('N5 NEGATIVE CONTROL: without the recording edit a deleted conversation\'s recording stays readable', async () => {
    const x = await spokenWorld();
    await rewrite(READABLE, "       AND NOT cognition_private.subject_barred_v1(r.user_id, 'SESSION', r.session_id)\n", '');
    assert.equal(await suppress(x.A, 'SESSION', [x.v.s]), 'SUPPRESSED');
    await owner();
    assert.equal((await one('SELECT voice_private.recording_readable_v1($1, $2) r', [x.A, x.v.recording])).r, true, 'disabled: readable');
  });

  await scenario('N6 NEGATIVE CONTROL: without the list / read edits a deleted conversation\'s Replay is still listed and read', async () => {
    const x = await spokenWorld();
    await rewrite(LIST, "       AND NOT cognition_private.subject_barred_v1(v_user, 'SESSION', p_session_id)\n", '');
    await rewrite(READ, '  IF cognition_private.replay_of_barred_conversation_v1(p_replay_id) THEN', '  IF false THEN');
    assert.equal(await suppress(x.A, 'SESSION', [x.v.s]), 'SUPPRESSED');
    assert.equal((await rt.list(x.A, x.v.s)).length, 1, 'disabled: listed');
    assert.equal((await rt.read(x.A, x.r.replay_id)).length, 1, 'disabled: read');
  });

  await scenario('N8 NEGATIVE CONTROL: outside the reach the guards refuse the same DELETE (its setting alone, or without the gate)', async () => {
    const x = await spokenWorld();
    await owner();
    const attempts = async () => {
      await rejected(() => q('DELETE FROM public.replay_version_finalizations WHERE replay_version_id = $1', [x.r.replay_version_id]), ['55000']);
      await rejected(() => q('DELETE FROM voice_private.recording_objects WHERE recording_id = $1', [x.v.recording]), ['55000', '42501', 'P0001']);
    };
    await q("SELECT set_config('cognition.replay_reach', txid_current()::text, true)");
    await attempts();                                   // the reach's setting alone
    await q("SELECT set_config('cognition.erasure', txid_current()::text, true)");
    await attempts();                                   // and an erasure's setting, without the Personal erasure gate
    await q("SELECT set_config('cognition.replay_reach', '', true)");
    await q("SELECT set_config('cognition.erasure', '', true)");
    assert.deepEqual([await count('SELECT count(*) FROM public.replay_version_finalizations WHERE replay_version_id = $1', [x.r.replay_version_id]),
      await count('SELECT count(*) FROM voice_private.recording_objects WHERE recording_id = $1', [x.v.recording])], [1, 2], 'nothing was deleted');
  });

  await scenario('N7 NEGATIVE CONTROL: without the fence a Replay of a deleted conversation is opened', async () => {
    const A = await human();
    const c = await rt.provisionConversation(A);
    await rt.setGate();
    assert.equal(await suppress(A, 'SESSION', [c.session]), 'SUPPRESSED');
    await owner();
    await q('ALTER TABLE public.replay_source_manifest_versions DISABLE TRIGGER replay_source_manifest_versions_isr_fence');
    // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 Final Corrective Round (B-6, 2026-12-15; a declared re-anchor): 0258 adds
    // the write side of the same fence on the stored analysis (projection, semantic cut assessments); the control disables
    // the whole fence, so those are disabled too when installed (verify-migration-0258 proves each on its own).
    for (const [table, trigger] of [['replay_analytical_projection_versions', 'replay_analytical_projection_versions_isr_fence'],
      ['replay_semantic_cut_assessments', 'replay_semantic_cut_assessments_isr_fence']]) {
      if (await count('SELECT count(*) FROM pg_trigger WHERE tgname = $1', [trigger]) === 1) await q(`ALTER TABLE public.${table} DISABLE TRIGGER ${trigger}`);
    }
    assert.equal((await open(A, c.session)).outcome, 'OPENED', 'disabled: a Replay of the deleted conversation is built');
  });
}

runVerifier('0246', async (setStage) => {
  await rt.client.connect();
  await q("SET lock_timeout = '10s'");
  await q("SET statement_timeout = '180s'");
  await owner();
  const report = createScenarioReport('0246', { query: q, restore: () => owner() });
  setStage('catalogue');
  await catalogue(report);
  setStage('behaviour');
  await behaviour(report);
  setStage('after');
  await report.section('Z after every scenario: nothing was committed (no withdrawal, no gate row)', async () => {
    await owner();
    assert.equal(await count('SELECT count(*) FROM cognition_private.replay_version_withdrawals'), 0);
    assert.equal(await count('SELECT count(*) FROM replay_private.replay_launch_capability_states'), 0);
  });
  report.print();
  report.assertAllPassed();
}, () => rt.client.end().catch(() => undefined));
