// R3 WP6 (QAN-BL-REPLAY-SEL-01), migration 0342, on real PostgreSQL:
//   C1  the new surface: who may call what; V1 is V2 with one part
//   P1  several parts: the exact messages, in order, once; what was left out is counted; the whole in parts is the whole
//   P2  what a part may not be: unknown, another person's, malformed; a retry and a repeat answer the same Replay
//   P3  a voice left out is in no window and its words in no moment; the cut is counted in the version
//   V1  with every gate open a video is made of a whole conversation and of no part of it, however the part is named
//   N1  the same without the guard: the gate alone would have let it out (what this closes)
//   S1  asked for by speaking: a topic is its own exchanges, never what was said between them
//   S2  a part left out, a part joined; an uncertain name, or nothing left, is the person's choice
//   S3  the shape refuses what it must; what was prepared before still opens
// Nothing is committed.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import process from 'node:process';
import { createPersonalReplayRuntime, runVerifier } from './replay-personal-verifier-support.mjs';
import { createScenarioReport } from './verifier-scenarios.mjs';
import { fixtureCall } from './live-call-0189-anchor.mjs';

const rt = createPersonalReplayRuntime(process.env.DATABASE_URL);
const { q, rows, asRole } = rt;
const owner = () => asRole('postgres');
const OPEN1 = 'public.open_my_replay_selection_v1(uuid,uuid,uuid,uuid,uuid)';
const OPEN2 = 'public.open_my_replay_selection_v2(uuid,uuid,uuid,jsonb)';
const MOMENTS = 'public.read_my_replay_moments_v2(uuid,uuid)';
const HINT = 'public.read_my_replay_video_availability_v1(uuid,uuid)';
const PREPARE = 'public.prepare_my_replay_video_package_v1(uuid,uuid,uuid,text)';

// ------------------------------------------------------------------ fixtures (verify-0209's and verify-0233's)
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
/** A topic established at `established` (a unit), attended at each further unit; ANDEEL's name and the person's rename. */
async function topic(user, established, more, { name, alias = null }) {
  const id = randomUUID();
  await rt.asReplica(async () => {
    await q(`INSERT INTO public.conversation_threads (id, user_id, grounding_emerging_focus_id, established_session_id, established_cu_id,
               established_sp, established_event_sequence, establishment_path) VALUES ($1, $2, gen_random_uuid(), $3, $4, $5, 2, 'TE-01')`,
    [id, user, established.session, established.cu, established.sp]);
    for (const u of more) {
      await q(`INSERT INTO public.conversation_thread_semantic_unit_results (cu_id, commit_batch_id, user_id, session_id, session_position, outcome,
                 thread_id, emerging_focus_id) VALUES ($1, gen_random_uuid(), $2, $3, $4, 'ATTEND_EXISTING', $5, gen_random_uuid())`,
      [u.cu, user, u.session, u.sp, id]);
    }
    await q(`INSERT INTO public.conversation_thread_semantic_names (thread_id, user_id, name_text, prompt_version) VALUES ($1, $2, $3, 'verify-0233')`, [id, user, name]);
    if (alias !== null) await q('INSERT INTO public.conversation_thread_aliases (thread_id, user_id, alias) VALUES ($1, $2, $3)', [id, user, alias]);
  });
  await owner();
  return id;
}
const call = async (user, fn, args) => { const r = await rt.call(user, fn, args); await owner(); return r; };
const parts = (...p) => JSON.stringify(p.map(([first, last]) => ({ first, last: last ?? first })));
const open = async (user, session, p = null, { callId = null, command = randomUUID() } = {}) => (await call(user, OPEN2, [command, session, callId, p]))[0];
const words = async (user, r) => (await call(user, MOMENTS, [r.replay_id, r.replay_version_id])).map((m) => m.source_text);
const cuts = async (user, r) => (await call(user, MOMENTS, [r.replay_id, r.replay_version_id])).map((m) => m.omitted_before);
const hint = async (user, r) => (await call(user, HINT, [r.replay_id, r.replay_version_id]))[0];
const prepare = async (user, r, to = 'DOWNLOAD') => (await call(user, PREPARE, [randomUUID(), r.replay_id, r.replay_version_id, to]))[0].outcome;
const distributionOpen = () => rows("SELECT * FROM voice_private.set_voice_launch_capability_v1('REPLAY_AUDIO_DISTRIBUTION', 'ENABLED', 'SATISFIED', 'verify-0342', 'real-PostgreSQL proof')");
const valid = async (kind, params) => (await rows('SELECT andeel_reply_intent_private.action_valid_v1($1, $2::jsonb) AS ok', [kind, JSON.stringify(params)]))[0].ok;
async function ask(user, source, params, kind = 'REPLAY') {
  const [{ session }] = await rows('SELECT session_id AS session FROM public.conversation_turns WHERE id = $1', [source]);
  await turn(user, session, { role: 'ASSISTANT', source, content: 'its reply' });
  await asRole('service_role');
  await rows('SELECT * FROM public.server_record_reply_intents_v1($1, $2, $3::jsonb, $4::jsonb, 0, false)', [user, source, JSON.stringify({ kind, params }), '[]']);
  await owner();
  const [row] = await rows('SELECT * FROM public.andeel_reply_intents WHERE source_turn_id = $1', [source]);
  const [opened] = await rt.call(user, 'public.open_my_reply_action_v1(uuid)', [source]);
  await owner();
  return { row, opened };
}
/** A human turn with one committed unit, its answer, and the unit: what the topic layer attends. */
async function exchange(user, session, content) {
  const u = await turn(user, session, { role: 'USER', content, units: 1 });
  const a = await turn(user, session, { role: 'ASSISTANT', source: u, content: `answer to ${content}` });
  const [{ cu, sp }] = await rows('SELECT id AS cu, session_position AS sp FROM public.conversation_units WHERE source_turn_id = $1', [u]);
  return { u, a, at: { session, cu, sp } };
}

async function verifyCatalogue(report) {
  await report.section('C1 who may call what; one body', async () => {
    for (const [fn, roles] of Object.entries({
      'replay_private.parts_valid_v1(jsonb)': [], 'replay_private.open_my_replay_selection_v2(uuid,uuid,uuid,jsonb)': ['authenticated'], [OPEN2]: ['authenticated'],
      [OPEN1]: ['authenticated'], 'andeel_reply_intent_private.replay_parts_v1(uuid,uuid,uuid,jsonb,uuid,uuid,uuid)': [], 'public.open_my_reply_action_v1(uuid)': ['authenticated'] })) {
      for (const role of ['anon', 'authenticated', 'service_role']) {
        const [{ ok }] = await rows('SELECT has_function_privilege($1, $2, $3) AS ok', [role, fn, 'EXECUTE']);
        assert.equal(ok, roles.includes(role), `${role} on ${fn}`);
      }
    }
    const [{ src }] = await rows("SELECT prosrc AS src FROM pg_proc WHERE oid = 'replay_private.open_my_replay_selection_v1(uuid,uuid,uuid,uuid,uuid)'::regprocedure");
    assert.match(src, /open_my_replay_selection_v2/u, 'V1 is V2 with one part');
    assert.doesNotMatch(src, /create_replay_draft_v1/u, 'and has no body of its own');
  });
}

async function verifyBehaviour(report) {
  const scenario = async (name, body) => {
    await owner();
    await q('BEGIN');
    try { await report.isolated(name, body); } finally { await q('ROLLBACK').catch(() => undefined); }
  };

  await scenario('P1 several parts: exactly their messages, in order, once; what was left out is counted', async () => {
    const A = await human();
    const s = await newSession(A);
    const t = [];
    for (let i = 1; i <= 8; i += 1) t.push(await turn(A, s, { role: 'USER', content: `m${i}`, units: 1 }));
    await rt.setGate();
    const r = await open(A, s, parts([t[6], t[5]], [t[1], t[2]]));
    assert.deepEqual([r.outcome, r.moment_count, r.coverage_class], ['OPENED', 4, 'SELECTED_EXCERPT']);
    assert.deepEqual(await words(A, r), ['m2', 'm3', 'm6', 'm7'], 'the order of the conversation, whichever order the parts and their ends were given in');
    assert.deepEqual(await cuts(A, r), [0, 0, 2, 0], 'two left out between the parts; where the first begins is its beginning');
    const [v] = await call(A, rt.W.VERSION, [r.replay_id, r.replay_version_id]);
    assert.equal(v.viewing_state, 'VIEWABLE');
    assert.deepEqual(await words(A, await open(A, s, parts([t[0], t[3]], [t[2], t[4]], [t[4]]))), ['m1', 'm2', 'm3', 'm4', 'm5'], 'parts that overlap are one; no message twice');
    const whole = await open(A, s, parts([t[0], t[3]], [t[4], t[7]]));
    assert.deepEqual([whole.moment_count, whole.coverage_class], [8, 'FULL_SOURCE'], 'the whole conversation in two parts is the whole');
    assert.equal((await open(A, s)).replay_id, whole.replay_id, 'and the same Replay');
    assert.deepEqual(await cuts(A, whole), [0, 0, 0, 0, 0, 0, 0, 0]);
    const [one] = await call(A, OPEN1, [randomUUID(), s, null, t[1], t[2]]);
    assert.equal(one.replay_id, (await open(A, s, parts([t[2], t[1]]))).replay_id, 'V1 and V2 open the same Replay of the same part');
  });

  await scenario('P2 refusals, a retry, a repeat', async () => {
    const A = await human();
    const s = await newSession(A);
    const t = [];
    for (let i = 1; i <= 4; i += 1) t.push(await turn(A, s, { role: 'USER', content: `m${i}` }));
    const other = await newSession(A);
    const elsewhere = await turn(A, other, { role: 'USER', content: 'elsewhere' });
    await rt.setGate();
    for (const bad of [[[t[0]], [randomUUID()]], [[t[0]], [elsewhere]], [[t[0], elsewhere]]]) {
      assert.equal((await open(A, s, parts(...bad))).outcome, 'UNAVAILABLE', 'one part that is not there refuses the whole request: nothing else is opened in its place');
    }
    const B = await human();
    assert.equal((await open(B, s, parts([t[0]]))).outcome, 'UNAVAILABLE', 'another person opens nothing');
    for (const bad of ['[]', '{}', '"x"', '[1]', '[{}]', JSON.stringify([{ first: t[0] }]), JSON.stringify([{ first: t[0], last: 'x' }]), JSON.stringify([{ first: t[0], last: null }]),
      JSON.stringify([{ first: t[0], last: t[0], also: 1 }]), JSON.stringify(Array.from({ length: 101 }, () => ({ first: t[0], last: t[0] })))]) {
      await rejected(() => rt.call(A, OPEN2, [randomUUID(), s, null, bad]), ['22023'], /REPLAY_REQUEST_INVALID/u);
    }
    await rejected(() => rt.call(A, OPEN1, [randomUUID(), s, null, t[0], null]), ['22023'], /REPLAY_REQUEST_INVALID/u);
    const command = randomUUID();
    const first = await open(A, s, parts([t[0]], [t[3]]), { command });
    assert.deepEqual(await open(A, s, parts([t[0]], [t[3]]), { command }), first, 'a retry answers what it made');
    assert.equal((await open(A, s, parts([t[3]], [t[0]]))).replay_id, first.replay_id, 'the same parts again are the same Replay');
    assert.notEqual((await open(A, s, parts([t[0], t[3]]))).replay_id, first.replay_id);
  });

  await scenario('P3 a voice left out is in no window; a call named with parts', async () => {
    const A = await human();
    const s = await newSession(A);
    const c = await callRecording(A, s, { USER: [[0, 3000], [6000, 9000]], QANDEEL: [[3000, 6000]] });
    const before = await turn(A, s, { role: 'USER', content: 'typed before' });
    const spoken = (role, a, b, index, content) => turn(A, s, { role, content, voice: { recording: c.recording, a, b }, call: { id: c.call, index } });
    const v1 = await spoken('USER', 0, 3000, 0, 'spoken one');
    await spoken('ASSISTANT', 3000, 6000, 0, 'the part left out');
    const v3 = await spoken('USER', 6000, 9000, 1, 'spoken three');
    await rt.setGate();
    const r = await open(A, s, parts([v1], [v3]), { callId: c.call });
    assert.deepEqual([r.outcome, r.moment_count], ['OPENED', 2]);
    assert.deepEqual((await call(A, MOMENTS, [r.replay_id, r.replay_version_id])).map((m) => [m.original_medium, m.omitted_before]), [['ORIGINAL_AUDIO', 0], ['ORIGINAL_AUDIO', 1]]);
    const windows = await rows(`SELECT w.clock_start_ms::int AS a, w.clock_end_ms::int AS b FROM public.replay_versions v,
       public.replay_resolve_source_windows_v1(v.selection_spec_version_id, $2) w WHERE v.id = $1 AND w.entry = 'WINDOW' ORDER BY w.window_ordinal`, [r.replay_version_id, A]);
    assert.deepEqual(windows, [{ a: 0, b: 3000 }, { a: 6000, b: 9000 }], 'the audio holds the chosen voices alone');
    assert.equal((await open(A, s, parts([before]), { callId: c.call })).outcome, 'UNAVAILABLE', 'a message outside the call is no part of it');
  });

  const mixed = async () => {
    const A = await human();
    const s = await newSession(A);
    const typed = await turn(A, s, { role: 'USER', content: 'typed', units: 1 });
    const c = await callRecording(A, s, { USER: [[0, 3000]] });
    await turn(A, s, { role: 'USER', content: 'spoken', voice: { recording: c.recording, a: 0, b: 3000 }, call: { id: c.call, index: 0 } });
    const last = await turn(A, s, { role: 'USER', content: 'last' });
    await rt.setGate();
    await distributionOpen();
    await owner();
    return { A, s, typed, last, c };
  };
  await scenario('V1 every gate open: a video of the whole, and of no part', async () => {
    const { A, s, typed, last, c } = await mixed();
    const whole = await open(A, s);
    assert.deepEqual(await hint(A, whole), { create_available: true, share_available: true, publish_available: true });
    assert.equal(await prepare(A, whole), 'PREPARED');
    for (const [name, r] of [['one part', await open(A, s, parts([typed]))], ['two parts', await open(A, s, parts([typed], [last]))], ['one call of it', await open(A, s, null, { callId: c.call })]]) {
      assert.equal(r.outcome, 'OPENED', `${name} opens for the person`);
      assert.deepEqual(await hint(A, r), { create_available: false, share_available: false, publish_available: false }, `${name}: no video is offered`);
      for (const to of ['DOWNLOAD', 'SHARE_EXTERNALLY', 'PUBLISH_TO_PUBLIC_WORLD']) assert.equal(await prepare(A, r, to), 'NOT_AVAILABLE_NOW', `${name}: ${to}`);
    }
  });
  await scenario('N1 without the guard the open gate alone lets a part out', async () => {
    const { A, s, typed } = await mixed();
    for (const fn of ['replay_private.read_my_replay_video_availability_v1(uuid,uuid)', 'replay_private.prepare_my_replay_video_package_v1(uuid,uuid,uuid,text)']) {
      const [{ def }] = await rows('SELECT pg_get_functiondef($1::regprocedure) AS def', [fn]);
      const off = def.replace("sp.coverage_class = 'FULL_SOURCE'", 'true').replace("sp.coverage_class <> 'FULL_SOURCE'", 'false');
      assert.notEqual(off, def);
      await q(off);
    }
    const r = await open(A, s, parts([typed]));
    assert.equal((await hint(A, r)).create_available, true);
    assert.equal(await prepare(A, r), 'PREPARED', 'so the guard, and nothing else, is what stops it');
  });

  /** Work is spoken of in exchanges 1 and 3, a health matter in 2 and 4. */
  const spokenWorld = async () => {
    const A = await human();
    const s = await newSession(A);
    const e = [];
    for (const w of ['work one', 'health one', 'work two', 'health two', 'plain talk']) e.push(await exchange(A, s, w));
    const work = await topic(A, e[0].at, [e[2].at], { name: 'شغلي الجديد' });
    const health = await topic(A, e[1].at, [e[3].at], { name: 'موضوع الصحة' });
    await rt.setGate();
    await owner();
    return { A, s, e, work, health };
  };
  const shown = async (A, s, opened) => { const r = await open(A, s, JSON.stringify(opened.replay_parts)); assert.equal(r.outcome, 'OPENED'); return words(A, r); };
  const both = (...names) => names.flatMap((n) => [n, `answer to ${n}`]);

  await scenario('S1 a topic is its own exchanges, and never what was said between them', async () => {
    const { A, s, e, work } = await spokenWorld();
    const request = await turn(A, s, { role: 'USER', content: 'وريني جزء شغلي الجديد' });
    const { row, opened } = await ask(A, request, { part: 'topic', topic: 'شغلي الجديد' });
    assert.deepEqual([row.resolution, row.target_thread_id, row.replay_first_turn_id, row.replay_last_turn_id], ['RESOLVED', work, e[0].u, e[2].a]);
    assert.deepEqual(opened.replay_parts, [{ first: e[0].u, last: e[0].a }, { first: e[2].u, last: e[2].a }], 'two parts; the health matter between them is not one of them');
    assert.deepEqual(await shown(A, s, opened), both('work one', 'work two'));
  });

  await scenario('S2 a part left out, a part joined; an uncertain name is the person\'s choice', async () => {
    const { A, s, e } = await spokenWorld();
    const say = async (content, params) => ask(A, await turn(A, s, { role: 'USER', content }), params);
    let r = await say('وريني المحادثة كلها من غير موضوع الصحة', { part: 'whole', without: 'موضوع الصحة' });
    assert.deepEqual([r.row.resolution, r.row.target_session_id], ['RESOLVED', s]);
    assert.deepEqual((await shown(A, s, r.opened)).slice(0, 6), both('work one', 'work two', 'plain talk'), 'the whole without it');
    r = await say('شغلي الجديد ومعاه موضوع الصحة', { part: 'topic', topic: 'شغلي الجديد', also: 'موضوع الصحة' });
    assert.deepEqual([r.opened.replay_parts.length, await shown(A, s, r.opened)], [1, both('work one', 'health one', 'work two', 'health two')], 'joined; neighbours are one part');
    r = await say('آخر سبع رسايل من غير الصحة', { part: 'recent', exchanges: 7, without: 'موضوع الصحة', said: 'آخر سبع رسايل' });
    assert.equal(r.row.resolution, 'RESOLVED');
    assert.ok((await shown(A, s, r.opened)).every((w) => !w.includes('health')), 'the recent part without it');
    r = await say('وريني الكلام كله بس شيل الحتة بتاعة العيا', { part: 'whole', without: 'موضوع الصحة', said: 'شيل الحتة بتاعة العيا' });
    assert.equal(r.row.resolution, 'RESOLVED', 'the words that point to it are in the message, whatever its name is');
    assert.equal('said' in r.row.action_params, false, 'and are not kept');
    for (const [why, content, params] of [
      ['a name that is nobody\'s topic', 'كله من غير موضوع السفر', { part: 'whole', without: 'موضوع السفر' }],
      ['a joined name that is nobody\'s topic', 'شغلي الجديد ومعاه السفر', { part: 'topic', topic: 'شغلي الجديد', also: 'موضوع السفر' }],
      ['nothing is left', 'شغلي الجديد من غيره', { part: 'topic', topic: 'شغلي الجديد', without: 'شغلي الجديد' }],
      ['the message never said it', 'وريني المحادثة', { part: 'whole', without: 'موضوع الصحة' }]]) {
      r = await say(content, params);
      assert.deepEqual([r.row.action_params, r.row.resolution, r.row.replay_parts, r.row.target_session_id], [{ part: 'choose' }, 'UNRESOLVED', null, null], why);
      assert.equal(r.opened.replay_parts, null);
    }
    assert.ok(e.length === 5);
  });

  await scenario('S3 the shape; what was prepared before this change still opens', async () => {
    for (const good of [{ part: 'whole', without: 'الصحة' }, { part: 'whole', without: 'الصحة', said: 'x y' }, { part: 'recent', exchanges: 2, without: 'الصحة' }, { part: 'topic', topic: 'شغلي', also: 'الصحة', without: 'البيت' }, { part: 'whole' }]) {
      assert.equal(await valid('REPLAY', good), true, JSON.stringify(good));
      assert.equal(await valid('VIDEO_EXPORT', good), true);
    }
    for (const bad of [{ part: 'whole', also: 'الصحة' }, { part: 'choose', without: 'الصحة' }, { part: 'choose', also: 'الصحة' }, { part: 'whole', without: '' }, { part: 'whole', without: 3 }, { part: 'topic', without: 'الصحة' },
      { part: 'whole', without: 'الصحة', exchanges: 2 }, { part: 'whole', without: 'ا'.repeat(61) }, { without: 'الصحة' }, { part: 'recent', without: 'الصحة' }]) {
      assert.equal(await valid('REPLAY', bad), false, JSON.stringify(bad));
    }
    assert.equal(await valid('OPEN_TOPIC', { topic: 'شغلي', without: 'الصحة' }), false);
    const { A, s, e } = await spokenWorld();
    const request = await turn(A, s, { role: 'USER', content: 'آخر رسالتين' });
    await ask(A, request, { part: 'recent', exchanges: 2, said: 'آخر رسالتين' });
    await q("UPDATE public.andeel_reply_intents SET replay_parts = NULL, action_state = 'PROPOSED' WHERE source_turn_id = $1", [request]);
    const [old] = await call(A, 'public.open_my_reply_action_v1(uuid)', [request]);
    assert.deepEqual(old.replay_parts, [{ first: e[3].u, last: e[4].a }], 'one part, by its two ends');
  });
}

runVerifier('0342', async (setStage) => {
  await rt.client.connect();
  await q("SET lock_timeout = '10s'");
  await q("SET statement_timeout = '120s'");
  await owner();
  const report = createScenarioReport('0342', { query: q, restore: () => owner() });
  setStage('catalogue');
  await verifyCatalogue(report);
  setStage('behaviour');
  await verifyBehaviour(report);
  report.print();
  report.assertAllPassed();
}, () => rt.client.end().catch(() => undefined));
