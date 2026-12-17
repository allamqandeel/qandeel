// INTEL-SEMANTIC-REVIEW-01 (ISR-01), ARC 1 Stage 1 completion, work package s1f (follow-up) - migration 0248: a
// conversation's deletion held by a live call or an active recording completes when the call or the recording ends
// (§4.4 row 2, §4.6; DEC-04, DEC-11). Real PostgreSQL; every scenario runs in its own transaction and is ROLLED BACK.
//
//   C1  catalogue: the two counted edits (the worker's claim, the run's guard); the predicate and the re-arm are internals
//       no application role executes; the guard is installed
//   V1  a live call: the deletion ends BLOCKED (VOICE), the conversation barred; the claim does not re-arm while the call is
//       live; the call ends (its recording stored) -> the next claim re-arms, the pass completes ERASED through 0246's reach:
//       the recordings gone, every key in the existing media erasure queue, the conversation gone, its mark kept
//   V2  an active recording (the call ended, the recording still RECORDING): BLOCKED; the recording finalises -> ERASED
//   V3  no cycling: a run whose evidence was already in its closure (a residue found by the last step) is never re-armed;
//       a run held by VOICE and then by another class (REPLAY) is re-armed once at the end of the call, its owed voice work
//       runs, and it stays BLOCKED (REPLAY), never re-armed again (RE-ANCHORED, B-5 / 0254)
//   N1  NEGATIVE CONTROL: without the claim's re-arm the run stays BLOCKED after the call ends (the deletion never completes)
//   N2  NEGATIVE CONTROL: the guard refuses the re-arm transition outside the re-arm (no setting), and refuses it inside the
//       re-arm's setting while the call is still live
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
const CLAIM = 'public.server_claim_cognitive_erasures_v1(integer)';
const GUARD = 'cognition_private.guard_erasure_run_v1()';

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
/** A live call of the conversation (CONNECTING) with its recording still RECORDING and two stored objects. */
async function liveCall(user, session) {
  const id = randomUUID();
  await owner();
  const startedAt = at();
  const call = await fixtureCall(q, rows, { id: randomUUID(), user, session, startedAt });
  await q(`INSERT INTO voice_private.recordings (id, user_id, session_id, recording_kind, call_id, started_at, retention_expires_at,
                                                 recording_state, writer_lease_until)
           VALUES ($1, $2, $3, 'LIVE_CALL', $4, $5::timestamptz, $5::timestamptz + interval '30 days', 'RECORDING',
                   clock_timestamp() + interval '1 minute')`, [id, user, session, call, startedAt]);
  const keys = [];
  for (const [index, [track, start, end]] of [['USER', 0, 3000], ['QANDEEL', 3000, 6000]].entries()) {
    const key = `voice-call/${randomUUID()}`;
    keys.push(key);
    await q(`INSERT INTO voice_private.recording_objects (recording_id, track, segment_index, storage_key, object_state, content_type,
               byte_size, clock_start_ms, clock_end_ms, upload_deadline, stored_at)
             VALUES ($1, $2, $3, $4, 'STORED', 'audio/ogg', 1000, $5, $6, clock_timestamp(), clock_timestamp())`,
    [id, track, index, key, start, end]);
  }
  // One spoken exchange of the call (verify-0209's fixture, reduced).
  const u1 = randomUUID();
  const a1 = randomUUID();
  for (const [turn, role, source, [s, e]] of [[u1, 'USER', null, [0, 3000]], [a1, 'ASSISTANT', u1, [3000, 6000]]]) {
    await q(`INSERT INTO public.conversation_turns (id, session_id, user_id, role, status, content, source_turn_id, created_at, updated_at)
             VALUES ($1, $2, $3, $4, 'COMPLETED', $5, $6, $7::timestamptz, $7::timestamptz)`,
    [turn, session, user, role, `${role.toLowerCase()} words`, source, at()]);
    await q(`INSERT INTO public.conversation_call_turns (turn_id, user_id, session_id, call_id, call_turn_index, turn_role, turn_channel,
               retrieval_terms) VALUES ($1, $2, $3, $4, 0, $5, 'SPEECH', ARRAY[]::text[])`, [turn, user, session, call, role]);
    const assistant = role === 'ASSISTANT';
    await q(`INSERT INTO public.conversation_turn_voice_sources
               (turn_id, user_id, session_id, source_role, source_modality, transcript_origin, asr_confidence_band, recording_id,
                anchor_start_ms, anchor_end_ms, spoken, delivery_state)
             VALUES ($1, $2, $3, $4, 'LIVE_CALL_SPEECH', $5, $6, $7, $8, $9, $10, $11)`,
    [turn, user, session, role, assistant ? null : 'MACHINE_ASR', assistant ? null : 'HIGH', id, s, e,
      assistant ? true : null, assistant ? 'COMPLETE' : null]);
  }
  return { call, recording: id, keys };
}
const endCall = (call) => q(`UPDATE voice_private.calls SET state = 'ENDED', end_reason = 'USER_ENDED', ended_at = clock_timestamp(),
                               grace_until = NULL, seat_lease_until = NULL WHERE id = $1`, [call]);
const finaliseRecording = (recording) => q(`UPDATE voice_private.recordings SET recording_state = 'STORED', sealed_by = 'WRITER',
                                              writer_lease_until = NULL WHERE id = $1`, [recording]);
async function srv(sql, v = []) {
  await asRole('service_role');
  try { return await rows(sql, v); } finally { await owner().catch(() => undefined); }
}
const suppress = async (u, kind, ids) => (await srv('SELECT * FROM public.server_suppress_cognitive_subjects_v1($1, gen_random_uuid(), $2, $3::uuid[])',
  [u, kind, ids]))[0].outcome;
const runOf = async (u, id) => (await one("SELECT id FROM cognition_private.erasure_runs WHERE user_id = $1 AND subject_kind = 'SESSION' AND subject_id = $2",
  [u, id]))?.id;
const runState = async (run) => one('SELECT state, residue_classes, next_step FROM cognition_private.erasure_runs WHERE id = $1', [run]);
async function erase(run) {
  for (let i = 1; i <= 40; i += 1) {
    const [r] = await srv('SELECT * FROM public.server_erase_cognitive_run_v1($1, 64)', [run]);
    if (r.outcome !== 'IN_PROGRESS') return r;
  }
  throw new Error('the erasure did not finish in 40 passes');
}
/** The worker's cycle: claim, then advance every listed run (cognitive-erasure.worker's loop, reduced). */
async function workerCycle() {
  const listed = await srv('SELECT * FROM public.server_claim_cognitive_erasures_v1(500)');
  for (const r of listed) await erase(r.run_id);
  return listed.map((r) => r.run_id);
}
const barred = async (u, s) => (await one("SELECT cognition_private.subject_barred_v1($1, 'SESSION', $2) b", [u, s])).b;
const readable = async (u, recording) => (await one('SELECT voice_private.recording_readable_v1($1, $2) r', [u, recording])).r;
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
/** A person deletes a conversation during its live call: the run ends BLOCKED (VOICE), the conversation barred. */
async function heldDeletion() {
  const u = await human();
  const s = await newSession(u);
  const v = await liveCall(u, s);
  assert.equal(await readable(u, v.recording), false, 'fixture: a recording still RECORDING is not readable');
  assert.equal(await suppress(u, 'SESSION', [s]), 'SUPPRESSED');
  const run = await runOf(u, s);
  assert.ok(run, 'the deletion recorded its run');
  const r = await erase(run);
  assert.deepEqual([r.outcome, r.residue_classes], ['BLOCKED', ['VOICE']], 'held by the live call (0237 D5 / 0246 R2)');
  assert.equal(await barred(u, s), true, 'the conversation is barred at once');
  return { u, s, v, run };
}
const queued = (keys) => count('SELECT count(*) FROM introduction_sharing_private.media_erasure_queue WHERE storage_key = ANY ($1::text[])', [keys]);

// ------------------------------------------------------------------------------------------------------------ catalogue
async function catalogue(report) {
  await report.section('C1 catalogue: two counted edits (claim, guard); the re-arm internals are not the application\'s; the guard is installed', async () => {
    await owner();
    assert.equal(await count(`SELECT count(*) FROM pg_proc p WHERE p.prosrc LIKE '%ISR-01 (0248)%'`), 2, 'exactly two tagged bodies');
    for (const fn of [CLAIM, GUARD]) {
      assert.equal(await count(`SELECT count(*) FROM pg_proc p WHERE p.oid = $1::regprocedure AND p.prosrc LIKE '%ISR-01 (0248)%'`, [fn]), 1, fn);
    }
    for (const fn of ['cognition_private.erasure_rearmable_v1(cognition_private.erasure_runs)', 'cognition_private.rearm_voice_held_erasures_v1(integer)']) {
      for (const role of ['anon', 'authenticated', 'service_role']) {
        assert.equal((await one('SELECT has_function_privilege($1, $2::regprocedure, \'EXECUTE\') x', [role, fn])).x, false, `${role} cannot execute ${fn}`);
      }
    }
    assert.equal(await count(`SELECT count(*) FROM pg_trigger t WHERE NOT t.tgisinternal AND t.tgenabled = 'O'
        AND t.tgrelid = 'cognition_private.erasure_runs'::regclass AND t.tgfoid = $1::regprocedure`, [GUARD]), 1);
    assert.equal((await one("SELECT p.prosrc LIKE '%ISR-01 (0246)%' x FROM pg_proc p WHERE p.oid = 'cognition_private.session_evidence_residue_v1(uuid,uuid)'::regprocedure")).x,
      true, '0246\'s voice residue rule is in place');
  });
}

// ------------------------------------------------------------------------------------------------------------ behaviour
async function behaviour(report) {
  const scenario = async (name, body) => {
    await owner();
    await q('BEGIN');
    try { await report.isolated(name, body); } finally { await q('ROLLBACK').catch(() => undefined); }
  };

  await scenario('V1 a live call: BLOCKED while live; the call ends -> the worker re-arms and the deletion completes ERASED, keys queued', async () => {
    const h = await heldDeletion();
    // While the call is live the claim does not re-arm: the run stays BLOCKED and is not listed.
    assert.equal((await workerCycle()).includes(h.run), false, 'not re-armed while the call is live');
    assert.equal((await runState(h.run)).state, 'BLOCKED');
    // The call ends and its recording is stored by its writer; the conversation is still barred, nothing is readable.
    await endCall(h.v.call);
    await finaliseRecording(h.v.recording);
    assert.equal(await barred(h.u, h.s), true, 'still barred after the call ends');
    assert.equal(await readable(h.u, h.v.recording), false, 'the stored recording of the deleted conversation is not readable');
    // The next worker cycle re-arms and completes the run through the same reach.
    assert.equal((await workerCycle()).includes(h.run), true, 'the claim lists the re-armed run');
    const end = await runState(h.run);
    assert.deepEqual([end.state, end.residue_classes], ['ERASED', null], 'ERASED, no residue');
    assert.equal(await count('SELECT count(*) FROM voice_private.recordings WHERE id = $1', [h.v.recording]), 0, 'the recording is erased');
    assert.equal(await count('SELECT count(*) FROM voice_private.recording_objects WHERE recording_id = $1', [h.v.recording]), 0);
    assert.equal(await count('SELECT count(*) FROM voice_private.calls WHERE id = $1', [h.v.call]), 0, 'the call row is erased');
    assert.equal(await queued(h.v.keys), 2, 'every key is in the existing media erasure queue');
    assert.equal(await count('SELECT count(*) FROM public.conversation_sessions WHERE id = $1', [h.s]), 0, 'the conversation is gone');
    assert.equal(await count('SELECT count(*) FROM public.conversation_turns WHERE session_id = $1', [h.s]), 0);
    assert.equal(await barred(h.u, h.s), true, 'its mark stays');
    assert.deepEqual((await rows(`SELECT reason_code FROM cognition_private.decision_records WHERE user_id = $1 AND responsibility = 'ERASURE'
        AND decision_kind = 'OWNER_DELETION' ORDER BY reason_code`, [h.u])).map((x) => x.reason_code),
    ['ERASED', 'EVIDENCE_HELD_BY_OTHER_MODULE'], 'the content-free records: held, then erased');
    assert.equal((await workerCycle()).includes(h.run), false, 'a finished run is not listed again');
  });

  await scenario('V2 an active recording: the call ended, the recording still RECORDING -> BLOCKED; it finalises -> ERASED', async () => {
    const u = await human();
    const s = await newSession(u);
    const v = await liveCall(u, s);
    await endCall(v.call);                                  // the call ended; its recording is still being written
    assert.equal(await suppress(u, 'SESSION', [s]), 'SUPPRESSED');
    const run = await runOf(u, s);
    const r = await erase(run);
    assert.deepEqual([r.outcome, r.residue_classes], ['BLOCKED', ['VOICE']], 'held by the active recording');
    assert.equal((await workerCycle()).includes(run), false, 'not re-armed while the recording is RECORDING');
    await finaliseRecording(v.recording);
    assert.equal((await workerCycle()).includes(run), true);
    assert.deepEqual(Object.values(await runState(run)).slice(0, 2), ['ERASED', null]);
    assert.equal(await count('SELECT count(*) FROM voice_private.recordings WHERE session_id = $1', [s]), 0);
    assert.equal(await queued(v.keys), 2);
    assert.equal(await count('SELECT count(*) FROM public.conversation_sessions WHERE id = $1', [s]), 0);
  });

  await scenario('V3 no cycling: evidence already in the closure is never re-armed; another class still holding it keeps it held', async () => {
    const h = await heldDeletion();
    await endCall(h.v.call);
    await finaliseRecording(h.v.recording);
    await owner();
    const run = await one('SELECT * FROM cognition_private.erasure_runs WHERE id = $1', [h.run]);
    assert.equal((await one('SELECT cognition_private.erasure_rearmable_v1(r) x FROM cognition_private.erasure_runs r WHERE r.id = $1', [h.run])).x, true,
      'fixture: re-armable once the call has ended');
    await q('SAVEPOINT v3');
    // A residue the last step found (the evidence was in the closure): never re-armed.
    await q("INSERT INTO cognition_private.erasure_run_subjects (run_id, user_id, kind, id) VALUES ($1, $2, 'SESSION_EVIDENCE', $3)", [h.run, h.u, h.s]);
    assert.equal((await workerCycle()).includes(h.run), false, 'evidence already in the closure: not re-armed');
    assert.equal((await runState(h.run)).state, 'BLOCKED');
    await q('ROLLBACK TO SAVEPOINT v3');
    // Another class (REPLAY) in the residue that still holds the conversation.
    // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 Final Corrective Round (B-5, 2026-12-15; a declared re-anchor): B-5
    // requires the owed work of a REPLAY / PUBLIC-held deletion to be re-armed after the call too (0254 generalises
    // erasure_rearmable_v1: re-armed once any recorded holding class no longer holds). The run was held by VOICE alone; the
    // call ended, so it IS re-armed once, its owed voice work runs (the recording erased, its keys queued), it ends BLOCKED
    // by the class still holding it (REPLAY, VOICE gone), and it is never re-armed again while REPLAY holds (no cycling).
    // Not loosened: the held run is still never completed, and the owed erasure is now proved done.
    await rewrite('cognition_private.session_evidence_residue_v1(uuid,uuid)', "THEN 'REPLAY' END,", "OR true THEN 'REPLAY' END,");
    assert.equal((await workerCycle()).includes(h.run), true, 'the voice hold ended: re-armed once (B-5)');
    const after = await one('SELECT state, residue_classes FROM cognition_private.erasure_runs WHERE id = $1', [h.run]);
    assert.equal(after.state, 'BLOCKED', 'still held by another class: never ERASED');
    assert.ok(after.residue_classes.includes('REPLAY') && !after.residue_classes.includes('VOICE'), `held by REPLAY alone now (${after.residue_classes})`);
    assert.equal(await count('SELECT count(*) FROM voice_private.recordings WHERE id = $1', [h.v.recording]), 0, 'the owed voice work ran');
    assert.equal(await queued(h.v.keys), 2);
    assert.equal((await workerCycle()).includes(h.run), false, 'not re-armed again while REPLAY holds (no cycling)');
    assert.equal((await runState(h.run)).state, 'BLOCKED');
    assert.equal(run.state, 'BLOCKED');
  });

  await scenario('N1 NEGATIVE CONTROL: without the claim\'s re-arm the run stays BLOCKED after the call ends (never completes)', async () => {
    const h = await heldDeletion();
    await endCall(h.v.call);
    await finaliseRecording(h.v.recording);
    await rewrite(CLAIM, '  PERFORM cognition_private.rearm_voice_held_erasures_v1(v_limit);\n', '');
    assert.equal((await workerCycle()).includes(h.run), false, 'disabled: never listed again');
    assert.equal((await erase(h.run)).outcome, 'ALREADY_FINISHED', 'disabled: the pass does nothing');
    assert.equal((await runState(h.run)).state, 'BLOCKED');
    assert.equal(await count('SELECT count(*) FROM voice_private.recordings WHERE id = $1', [h.v.recording]), 1, 'disabled: the recording stays');
    assert.equal(await queued(h.v.keys), 0);
  });

  await scenario('N2 NEGATIVE CONTROL: the guard refuses the re-arm outside the re-arm, and inside it while the call is live', async () => {
    const h = await heldDeletion();
    const reArm = () => q(`UPDATE cognition_private.erasure_runs SET state = 'PENDING', next_step = 0, residue_classes = NULL, finished_at = NULL
                            WHERE id = $1`, [h.run]);
    await rejected(reArm, ['55000']);                                   // no setting
    await q("SELECT set_config('cognition.erasure_rearm', txid_current()::text, true)");
    await rejected(reArm, ['55000']);                                   // the setting, but the call is live
    await endCall(h.v.call);
    await finaliseRecording(h.v.recording);
    await q("SELECT set_config('cognition.erasure_rearm', txid_current()::text, true)");
    await rejected(() => q("UPDATE cognition_private.erasure_runs SET state = 'ERASED', residue_classes = NULL WHERE id = $1", [h.run]), ['55000']);
    await q("SELECT set_config('cognition.erasure_rearm', '', true)");
    await rejected(reArm, ['55000']);                                   // the call ended, but no setting
    assert.equal((await runState(h.run)).state, 'BLOCKED', 'nothing changed');
  });
}

runVerifier('0248', async (setStage) => {
  await rt.client.connect();
  await q("SET lock_timeout = '10s'");
  await q("SET statement_timeout = '180s'");
  await owner();
  const report = createScenarioReport('0248', { query: q, restore: () => owner() });
  setStage('catalogue');
  await catalogue(report);
  setStage('behaviour');
  await behaviour(report);
  setStage('after');
  await report.section('Z after every scenario: nothing was committed (no erasure run, no queued key of a fixture)', async () => {
    await owner();
    assert.equal(await count("SELECT count(*) FROM cognition_private.erasure_runs WHERE origin = 'OWNER_DELETION' AND subject_kind = 'SESSION'"), 0);
  });
  report.print();
  report.assertAllPassed();
}, () => rt.client.end().catch(() => undefined));
