// Real-PostgreSQL verifier for migration 0245 (INTEL-SEMANTIC-REVIEW-01, ARC 1 stage 1 completion, PO decision DEC-02: the
// episode silence is five minutes). Synthetic data only: no provider is called; the turns hold placeholder text.
//
//   P1  the policy: one row, EPISODE_V1, 300 000 ms, reason PO_DEC_02_FIVE_MINUTES, set through 0240's own operator act;
//       the rule itself is 0240's (a call is one episode, gap >= silence, a reply never opens); still tunable, invalid
//       settings still refused
//   B1  the boundary in whole seconds, written messages AND Voice Notes: a gap of 4:59 continues the run, 5:00 and 5:01
//       open a new one, through the real derivation (server_derive_conversation_episodes_v1) under the policy in force;
//       a reply arriving 6 minutes later stays with what it answers
//   C1  a call stays ONE episode: a 20-minute call with 6- and 8-minute silences between its turns is one CALL episode,
//       closed CALL_ENDED at the call's end; the written run before it ends at its start. A call the server ended after
//       5 minutes (the DEC-02 silence end: SERVER_ENDED) is NOT at its maximum length (0193); one ended at 60 is (control)
//   T1  THE END OF AN EPISODE IS NEVER THE END OF A TOPIC (DEC-02): one topic, its Reading bound, a Memory, and a
//       conversation split by the 5-minute silence into three episodes (two written runs and a call) - deriving, re-deriving
//       and splitting again leaves every topic-side row (the topic, its name, its focus, its bindings, its lifecycle: no
//       event), the Reading, the Memory and the knowledge items (0243) byte-identical; nothing is barred; every turn of the
//       conversation is still covered by an episode (no knowledge context lost)
//   S1  nothing that forms, names, ends, splits or reads a topic reads an episode: in the catalogue, only 0240's family and
//       0237's erasure read the episodes or their policy; only the materialiser and the reader read an episode's boundary;
//       the 0243 knowledge functions name EPISODE_DIGEST by its conversation (STRUCTURE), never by an episode or a
//       boundary; no trigger outside the episode tables reads them; in the application, only the episode repository (its
//       module's provider, its spec) names the episodes - and no caller reads it
//   N1  NEGATIVE CONTROL: a trigger that unbinds the topic's Reading when an episode is recorded (an episode end taken for
//       a topic end), installed inside a rolled-back transaction - T1's continuity check and S1's catalogue check both
//       detect it
//   N2  NEGATIVE CONTROL: the silence set back to 30 minutes inside a rolled-back transaction - B1's 5:00 / 5:01 split is
//       detected missing; after the rollback the policy is 5 minutes again
//   A1  the fixtures leave through the governed account erasure; nothing remains; the policy is 5 minutes
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import process from 'node:process';
import pg from 'pg';
import { createScenarioReport } from './verifier-scenarios.mjs';
import { runVerifier } from './public-runtime-verifier-support.mjs';

const URL_ = process.env.DATABASE_URL;
const a = new pg.Client({ connectionString: URL_ });
const q = (sql, v = []) => a.query(sql, v);
const rows = async (sql, v = []) => (await a.query(sql, v)).rows;
const one = async (sql, v = []) => (await rows(sql, v))[0];
const committedUsers = [];
const MIN = 60_000;
const SILENCE = 5 * MIN;
const REASON = 'PO_DEC_02_FIVE_MINUTES';
const T0 = Date.parse('2026-04-06T09:00:00.000Z');
const at = (ms) => new Date(T0 + ms).toISOString();
const iso = (d) => (d === null || d === undefined ? null : new Date(d).toISOString());
const PLACEHOLDER = 'نص اصطناعي';

// ------------------------------------------------------------------------------------------------------ the session helpers
async function server(sql, v = []) {
  await q('SET ROLE service_role');
  try { return (await q(sql, v)).rows; } finally { await q('RESET ROLE').catch(() => undefined); }
}
const derive = async (u, s) => (await server('SELECT * FROM public.server_derive_conversation_episodes_v1($1, $2)', [u, s]))[0];
const stored = (s) => rows('SELECT * FROM cognition_private.conversation_episodes WHERE session_id = $1 ORDER BY ordinal', [s]);
const runs = async (s) => (await stored(s)).map((e) => [e.ordinal, e.episode_kind, e.first_turn_id, e.last_turn_id, e.turn_count, iso(e.boundary_at), e.boundary_kind]);

// ------------------------------------------------------------------------------------------------------------ the fixtures
async function person() {
  const id = randomUUID();
  await q('INSERT INTO auth.users(id) VALUES ($1)', [id]);
  committedUsers.push(id);
  return id;
}
async function newSession(u) {
  const id = randomUUID();
  await q("INSERT INTO public.conversation_sessions (id, user_id, status, channel) VALUES ($1, $2, 'ACTIVE', 'TEXT')", [id, u]);
  return id;
}
async function replica(work) {
  await q('BEGIN');
  await q("SET LOCAL session_replication_role = 'replica'");
  try { await work(); await q('COMMIT'); } catch (e) { await q('ROLLBACK'); throw e; }
}
/** One turn at `ms` after T0 (0240's fixture): USER by default; `replyTo` makes it a reply; `voice` a Voice Note. */
async function turn(u, s, ms, { role = 'USER', replyTo = null, voice = false } = {}) {
  const id = randomUUID();
  await replica(async () => {
    await q(`INSERT INTO public.conversation_turns (id, session_id, user_id, role, status, content, source_turn_id, created_at, updated_at)
             VALUES ($1, $2, $3, $4, 'COMPLETED', $5, $6, $7, $7)`, [id, s, u, role, PLACEHOLDER, replyTo, at(ms)]);
    if (voice) {
      const recording = randomUUID();
      await q(`INSERT INTO voice_private.recordings (id, user_id, session_id, recording_kind, begin_command_id, accepted_at, retention_expires_at, recording_state)
               VALUES ($1, $2, $3, 'VOICE_NOTE', gen_random_uuid(), now(), now() + interval '30 days', 'STORED')`, [recording, u, s]);
      await q(`INSERT INTO public.conversation_turn_voice_sources (turn_id, user_id, session_id, source_role, source_modality, transcript_origin, asr_confidence_band,
                 recording_id, anchor_start_ms, anchor_end_ms) VALUES ($1, $2, $3, 'USER', 'VOICE_NOTE', 'MACHINE_ASR', 'MEDIUM', $4, 0, 1000)`, [id, u, s, recording]);
    }
  });
  return id;
}
/** A call (0240's fixture): started at `startMs`, ended at `endMs` with `endReason`; alternating USER / ASSISTANT turns at `turnsAt`. */
async function call(u, s, { startMs, endMs, turnsAt = [], endReason = 'USER_ENDED' }) {
  const id = randomUUID();
  const ids = [];
  await replica(async () => {
    await q(`INSERT INTO voice_private.calls (id, user_id, session_id, client_instance_id, state, end_reason, connection_epoch, created_at, connect_deadline,
               started_at, seat_lease_until, ended_at)
             VALUES ($1, $2, $3, gen_random_uuid(), 'ENDED', $4, 1, $5, $6, $7, NULL, $8)`,
    [id, u, s, endReason, at(startMs - 5000), at(startMs + 60_000), at(startMs), at(endMs)]);
    for (const [i, ms] of turnsAt.entries()) {
      const t = randomUUID();
      const role = i % 2 === 0 ? 'USER' : 'ASSISTANT';
      await q(`INSERT INTO public.conversation_turns (id, session_id, user_id, role, status, content, created_at, updated_at)
               VALUES ($1, $2, $3, $4, 'COMPLETED', $5, $6, $6)`, [t, s, u, role, PLACEHOLDER, at(ms)]);
      await q(`INSERT INTO public.conversation_call_turns (turn_id, user_id, session_id, call_id, call_turn_index, turn_role, turn_channel, retrieval_terms, created_at)
               VALUES ($1, $2, $3, $4, $5, $6, 'SPEECH', '{}', $7)`, [t, u, s, id, Math.floor(i / 2) + 1, role, at(ms)]);
      ids.push(t);
    }
  });
  return { id, turns: ids };
}
/** A named topic established in `s` by its own turn at `ms` (0243's fixture, placed on the timeline). */
async function topic(u, s, ms, name) {
  const [id, focus, handle, t, batch, unit] = [randomUUID(), randomUUID(), randomUUID(), randomUUID(), randomUUID(), randomUUID()];
  await replica(async () => {
    await q(`INSERT INTO public.conversation_turns (id, session_id, user_id, role, status, content, created_at, updated_at)
             VALUES ($1, $2, $3, 'USER', 'COMPLETED', $4, $5, $5)`, [t, s, u, PLACEHOLDER, at(ms)]);
    await q(`INSERT INTO public.conversation_unit_commit_batches (id, user_id, session_id, source_turn_id, canonical_fingerprint, source_content_sha256,
               unit_count, evaluator_version, policy_version, segmentation_provider, segmentation_model, segmentation_prompt_version)
             VALUES ($1, $2, $3, $4, sha256($5::bytea), sha256($5::bytea), 1, 'v1', 'v1', 'PROBE', 'probe', 'v1')`, [batch, u, s, t, Buffer.from(`${s}:${t}`)]);
    await q(`INSERT INTO public.conversation_units (id, user_id, session_id, source_turn_id, commit_batch_id, source_role, speaker_state, source_modality,
               ordinal_within_turn, source_span_start, source_span_end, committed_text, source_content_sha256, session_position)
             VALUES ($1, $2, $3, $4, $5, 'USER', 'RESOLVED', 'TEXT', 0, 0, 1, 'x', sha256(convert_to('x', 'UTF8')), 1)`, [unit, u, s, t, batch]);
    await q(`INSERT INTO public.conversation_emerging_focuses (id, user_id, session_id, grounding_handle_id, started_cu_id, started_sp, started_event_sequence)
             VALUES ($1, $2, $3, $4, $5, 1, 1)`, [focus, u, s, handle, unit]);
    await q(`INSERT INTO public.conversation_threads (id, user_id, grounding_emerging_focus_id, established_session_id, established_cu_id, established_sp,
               established_event_sequence, establishment_path) VALUES ($1, $2, $3, $4, $5, 1, 2, 'TE-01')`, [id, u, focus, s, unit]);
    await q("INSERT INTO public.conversation_thread_semantic_names (thread_id, user_id, name_text, prompt_version) VALUES ($1, $2, $3, 'probe-v1')", [id, u, name]);
  });
  return { id, turn: t };
}
async function reading(u) {
  const id = randomUUID();
  await replica(() => q(`INSERT INTO public.hypotheses (id, user_id, statement, type, domain, scope, origin, status)
           VALUES ($1, $2, 'synthetic reading', 'BEHAVIORAL', 'GENERAL', 'PERSONAL', 'SYSTEM_GENERATED', 'CANDIDATE')`, [id, u]));
  return id;
}
async function memory(u) {
  const id = randomUUID();
  await replica(() => q(`INSERT INTO public.memories (id, user_id, scope, type, content, source, confidence, importance, status)
           VALUES ($1, $2, 'USER', 'PERSONAL_FACT', 'synthetic memory', 'USER_STATED', 0.9, 0.5, 'ACTIVE')`, [id, u]));
  return id;
}
async function bind(u, s, thread, hypothesis) {
  await replica(() => q(`INSERT INTO public.thread_reading_bindings (binding_id, user_id, session_id, thread_id, hypothesis_id, bound_sp, bound_event_sequence, world_version)
           VALUES (gen_random_uuid(), $1, $2, $3, $4, 1, 1, 1)`, [u, s, thread, hypothesis]));
}

/** Everything a topic, its Reading, its Memory and its knowledge items are, for one person (ids, states, instants). */
async function topicSide(u) {
  const table = (sql) => rows(sql, [u]).then((r) => JSON.stringify(r));
  return {
    threads: await table('SELECT row_to_json(t) j FROM public.conversation_threads t WHERE user_id = $1 ORDER BY id'),
    names: await table('SELECT row_to_json(t) j FROM public.conversation_thread_semantic_names t WHERE user_id = $1 ORDER BY thread_id'),
    lifecycle: await table('SELECT row_to_json(t) j FROM public.conversation_thread_lifecycle_events t WHERE user_id = $1 ORDER BY event_id'),
    focuses: await table('SELECT row_to_json(t) j FROM public.conversation_emerging_focuses t WHERE user_id = $1 ORDER BY id'),
    focusBindings: await table('SELECT row_to_json(t) j FROM public.conversation_thread_focus_bindings t WHERE user_id = $1 ORDER BY binding_id'),
    homes: await table('SELECT row_to_json(t) j FROM public.conversation_thread_homes t WHERE user_id = $1 ORDER BY thread_id'),
    bindings: await table('SELECT row_to_json(t) j FROM public.thread_reading_bindings t WHERE user_id = $1 ORDER BY binding_id'),
    readings: await table('SELECT id, status, statement, updated_at FROM public.hypotheses WHERE user_id = $1 ORDER BY id'),
    memories: await table('SELECT id, status, content, updated_at FROM public.memories WHERE user_id = $1 ORDER BY id'),
    units: await table('SELECT id, session_position, committed_text FROM public.conversation_units WHERE user_id = $1 ORDER BY id'),
    knowledge: await table(`SELECT k.item_kind, k.item_id, k.content_sha256, k.item_at, k.session_id,
                                   cognition_private.knowledge_item_barred_v1($1, k.item_kind, k.item_id, k.session_id) barred
                              FROM cognition_private.knowledge_items_v1($1, NULL, NULL) k ORDER BY k.item_kind, k.item_id`),
  };
}

/** The topic-continuity check (T1, and N1's detector): the conversation split by the silence, the topic side untouched. */
async function continuity(u, s, { turns, expected, before }) {
  await derive(u, s);
  assert.deepEqual(await runs(s), expected, 'the conversation is split into its episodes');
  const covered = (await stored(s)).reduce((n, e) => n + e.turn_count, 0);
  assert.equal(covered, turns, 'every turn of the conversation is in an episode: no knowledge context lost');
  await derive(u, s); // the same evidence again: nothing changes either side
  const after = await topicSide(u);
  for (const k of Object.keys(before)) assert.equal(after[k], before[k], `the topic side (${k}) is untouched by the episodes`);
  assert.equal(after.lifecycle, '[]', 'no lifecycle event: no episode end is a topic end');
  assert.ok(!after.knowledge.includes('"barred":true'), 'no knowledge item is barred by an episode end');
}

// ------------------------------------------------------------------------------------------------------------------- S1
const EPISODE_FAMILY = [
  'cognition_private.derive_episodes_v1', 'cognition_private.materialise_episodes_v1', 'cognition_private.operator_set_episode_silence_v1',
  'cognition_private.guard_episode_record_v1', 'cognition_private.erasure_step_v1', 'cognition_private.erasure_remaining_v1',
  'public.server_derive_conversation_episodes_v1', 'public.server_read_conversation_episodes_v1',
  // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 Stage 3 (0281 / 0282 / 0283, 2026-12-20; a declared re-anchor, lane G;
  // previous pin: the eight above). Stage 3's STEWARDSHIP is triggered by an ENDED episode and acts for it (contract §4);
  // none of these forms, names, ends or splits a topic FROM an episode or its boundary - a topic changes only through a
  // judged act of the act writer, and the no-topic-writer and no-foreign-trigger checks below stay as they were:
  //   0281  the world read (the triggering episode must be the person's and ended), its stewardship_episode_open_v1
  //         (whether a change's episode is still open: a fact shown to the judge), server_stewardship_episodes_v1 (the
  //         ended episodes a scan recovers, ids and times only);
  //   0282  pending_correction_silence_v1 reads the episode POLICY's silence only: a pending correction outlives no
  //         silence longer than an episode's (a question's expiry, never a topic's);
  //   0283  the act writer (as 0283 edits it) checks that a STEWARDSHIP act's episode is the person's, and
  //         historical_lineage_fence_v1 reads that episode's last turn as the act's in-flight source (PO finding F-1).
  'cognition_private.stewardship_episode_open_v1', 'public.server_read_stewardship_world_v1', 'public.server_stewardship_episodes_v1',
  'cognition_private.pending_correction_silence_v1',
  'public.server_record_understanding_act_v1', 'cognition_private.historical_lineage_fence_v1',
  // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 Stage 3 (0286, lane F3, 2026-12-21; a declared re-anchor, PO "Final PO
  // Authorization"; previous pin: the list ended at 0283): the consideration writer reads the run's episode only to confirm
  // it is the person's and to fence its conversation; it reads no boundary and forms, names, ends or splits no topic.
  'public.server_record_stewardship_consideration_v1',
];
// RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 Stage 3 (0281, 2026-12-20; a declared re-anchor, lane G; previous pin: the
// rule, the materialiser and the reader): the three 0281 readers above read an episode's boundary to know whether it has
// ENDED (the world read and the scan answer only for ended episodes; stewardship_episode_open_v1 reports an open one). None
// sets, moves or derives a boundary, and none takes a boundary for a topic's end.
const BOUNDARY_READERS = ['cognition_private.derive_episodes_v1', 'cognition_private.materialise_episodes_v1', 'public.server_read_conversation_episodes_v1',
  'cognition_private.stewardship_episode_open_v1', 'public.server_read_stewardship_world_v1', 'public.server_stewardship_episodes_v1'];
const READS_EPISODES = '(conversation_episodes|episode_policy|derive_episodes_v1|materialise_episodes_v1)';
async function catalogueReaders() {
  return (await rows(`SELECT n.nspname || '.' || p.proname f FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
                       WHERE p.prosrc ~ $1 ORDER BY 1`, [READS_EPISODES])).map((r) => r.f);
}
async function catalogueCheck() {
  const readers = await catalogueReaders();
  assert.deepEqual(readers.filter((f) => !EPISODE_FAMILY.includes(f)), [], 'only 0240\'s family and 0237\'s erasure read the episodes or their policy');
  const triggers = await rows(`SELECT t.tgrelid::regclass::text rel, t.tgname FROM pg_trigger t JOIN pg_proc p ON p.oid = t.tgfoid
                                WHERE NOT t.tgisinternal AND p.prosrc ~ $1
                                  AND t.tgrelid NOT IN ('cognition_private.conversation_episodes'::regclass, 'cognition_private.episode_policy'::regclass)`, [READS_EPISODES]);
  assert.deepEqual(triggers, [], 'no trigger outside the episode tables reads the episodes');
}
const APP_ROOTS = ['apps/api/src', 'apps/mobile/src', 'apps/mobile/app'];
const APP_ALLOWED = ['apps/api/src/conversation/conversation-episode.repository.ts', 'apps/api/src/conversation/conversation-episode.repository.spec.ts',
  'apps/api/src/conversation/conversation.module.ts',
  // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 Stage 2 (WP2.2, 2026-12-18; a declared re-anchor; was: the repository,
  // its spec and its module only - "no consumer before WP2.2"). WP2.2 is the episodes' first consumer: the interpretation
  // runtime reads the conversation's CLOSED episodes only to OFFER each one, once, for consolidation (0271's idempotent
  // enqueue). It forms, names, ends and splits no topic from an episode, and the catalogue half of S1 is unchanged.
  'apps/api/src/interpretation/interpretation-runtime.ts', 'apps/api/src/interpretation/interpretation-runtime.spec.ts',
  // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 Stage 2 focused completion (D-4, 2026-12-18; a declared re-anchor): the same
  // offer, made by the consolidation worker's own scan for a conversation that ended without another message. It reads the
  // CLOSED episodes through the same reader only to offer each one, once; it forms, names, ends and splits no topic.
  'apps/api/src/interpretation/consolidation/episode-boundary-offer.ts', 'apps/api/src/interpretation/consolidation/episode-boundary-offer.spec.ts',
  // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 2 Stage 5 (Reflect; declared): the unified worker asks the same reader whether the conversation's last
  // episode has closed, to offer that stretch for reflection. It forms, names, ends and splits no topic.
  'apps/api/src/unified/unified-worker.host.ts'];
function walk(dir, out = []) {
  let names;
  try { names = readdirSync(dir); } catch { return out; }
  for (const name of names) {
    if (name === 'node_modules' || name.startsWith('.')) continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out); else if (/\.(ts|tsx|js|mjs|cjs)$/.test(name)) out.push(p);
  }
  return out;
}
function applicationReaders() {
  const hits = [];
  for (const root of APP_ROOTS) {
    for (const file of walk(root)) {
      const text = readFileSync(file, 'utf8');
      if (/conversation_episodes|server_(read|derive)_conversation_episodes_v1|episode_policy|ConversationEpisode(Repository)?\b/.test(text)) {
        hits.push(relative('.', file).split('\\').join('/'));
      }
    }
  }
  return hits.sort();
}

// ------------------------------------------------------------------------------------------------------------- scenarios
async function scenarios(report) {
  await report.section('P1 the policy: EPISODE_V1 at 5 minutes (PO_DEC_02_FIVE_MINUTES), set by 0240\'s own act; the rule is 0240\'s; still tunable', async () => {
    assert.deepEqual(await rows('SELECT singleton, rule_version, silence_ms, reason FROM cognition_private.episode_policy'),
      [{ singleton: true, rule_version: 'EPISODE_V1', silence_ms: SILENCE, reason: REASON }]);
    const src = (await one("SELECT prosrc FROM pg_proc WHERE oid = 'cognition_private.derive_episodes_v1(uuid,uuid,integer)'::regprocedure")).prosrc;
    assert.ok(src.includes("WHEN e.kind = 'CALL' THEN 1"), 'a call is one episode (0240 rule 1)');
    assert.ok(src.includes('WHEN NOT e.is_reply AND e.at - lag(e.at) OVER w >= (SELECT p.silence FROM params p) THEN 1'), 'gap >= silence; a reply never opens');
    const body = (await one("SELECT prosrc FROM pg_proc WHERE oid = 'cognition_private.materialise_episodes_v1(uuid,uuid)'::regprocedure")).prosrc;
    assert.ok(body.includes('episode_policy'), 'the derivation reads the policy in force (no constant)');
    await q('BEGIN');
    try {
      assert.deepEqual({ ...(await one('SELECT * FROM cognition_private.operator_set_episode_silence_v1($1, $2)', [7 * MIN, 'VERIFY_0245'])) },
        { outcome: 'CHANGED', silence_ms: 7 * MIN }, 'still tunable by the same act');
      await assert.rejects(q('SELECT * FROM cognition_private.operator_set_episode_silence_v1($1, $2)', [59_999, 'VERIFY_0245']), 'under 1 minute refused');
    } finally { await q('ROLLBACK'); }
    assert.equal((await one('SELECT silence_ms FROM cognition_private.episode_policy')).silence_ms, SILENCE, 'the rollback keeps 5 minutes');
  });

  let b1 = null;
  await report.section('B1 4:59 continues, 5:00 and 5:01 open - written messages and Voice Notes, through the real derivation; a late reply stays', async () => {
    const u = await person();
    for (const voice of [false, true]) {
      const s = await newSession(u);
      const t1 = await turn(u, s, 0, { voice });
      const t2 = await turn(u, s, 4 * MIN + 59_000, { voice });                          // gap 4:59
      const r2 = await turn(u, s, 4 * MIN + 59_000 + 6 * MIN, { role: 'ASSISTANT', replyTo: t2 }); // a reply 6 min later: STAYS
      const t3 = await turn(u, s, 4 * MIN + 59_000 + 5 * MIN, { voice });                // gap 5:00 from t2 (the reply opens nothing)
      const t4 = await turn(u, s, 4 * MIN + 59_000 + 6 * MIN + 5 * MIN + 1000, { voice }); // gap 5:01 from the last activity (r2)
      const out = await derive(u, s);
      assert.equal(out.silence_ms, SILENCE, 'derived with the policy in force');
      const got = await stored(s);
      const kinds = got.map((e) => [e.ordinal, e.turn_count, voice ? e.voice_note_count : e.written_count]);
      assert.deepEqual(kinds, [[1, 2, 2], [2, 2, 1], [3, 1, 1]], `${voice ? 'Voice Notes' : 'written'}: 4:59 continues, 5:00 opens, 5:01 opens`);
      assert.deepEqual(got.map((e) => [e.first_turn_id, e.last_turn_id, e.boundary_kind]), [[t1, t2, 'SILENCE'], [t3, r2, 'SILENCE'], [t4, t4, 'SILENCE']]);
      assert.equal(iso(got[0].boundary_at), at(4 * MIN + 59_000 + SILENCE), 'the boundary: last activity + 5 minutes');
      assert.ok(got.every((e) => e.silence_ms === SILENCE));
      if (!voice) b1 = { u, s, expected: await runs(s) };
    }
  });

  await report.section('C1 a call stays one episode whatever its silences; a 5-minute SERVER_ENDED call is not at its maximum length, a 60-minute one is', async () => {
    const u = await person();
    const s = await newSession(u);
    const before = await turn(u, s, 0);
    const theCall = await call(u, s, { startMs: 2 * MIN, endMs: 22 * MIN, turnsAt: [2 * MIN + 10_000, 2 * MIN + 14_000, 8 * MIN + 14_000, 8 * MIN + 18_000, 16 * MIN + 18_000, 16 * MIN + 22_000] });
    const after = await turn(u, s, 22 * MIN + 1000);
    await derive(u, s);
    assert.deepEqual(await runs(s), [
      [1, 'MESSAGE_RUN', before, before, 1, at(2 * MIN), 'CALL_STARTED'],
      [2, 'CALL', theCall.turns[0], theCall.turns[5], 6, at(22 * MIN), 'CALL_ENDED'],
      [3, 'MESSAGE_RUN', after, after, 1, at(22 * MIN + 1000 + SILENCE), 'SILENCE'],
    ], 'the call is ONE episode across its 6- and 8-minute silences, closed by its end');
    const s2 = await newSession(u);
    const silent = await call(u, s2, { startMs: 0, endMs: 5 * MIN + 1000, turnsAt: [1000, 3000], endReason: 'SERVER_ENDED' });
    const longest = await call(u, s2, { startMs: 2 * 3_600_000, endMs: 3 * 3_600_000, turnsAt: [2 * 3_600_000 + 1000], endReason: 'SERVER_ENDED' });
    const finished = await server('SELECT call_id, end_reason, at_max_length FROM public.server_read_session_finished_calls_v1($1, $2, NULL, NULL)', [u, s2]);
    assert.deepEqual(finished.map((r) => ({ ...r })).sort((x, y) => (x.call_id < y.call_id ? -1 : 1)),
      [{ call_id: silent.id, end_reason: 'SERVER_ENDED', at_max_length: false }, { call_id: longest.id, end_reason: 'SERVER_ENDED', at_max_length: true }]
        .sort((x, y) => (x.call_id < y.call_id ? -1 : 1)), 'the silence end is SERVER_ENDED and not the maximum length; 60 minutes is');
    await derive(u, s2);
    assert.deepEqual((await stored(s2)).map((e) => [e.episode_kind, e.call_id, e.boundary_kind]), [['CALL', silent.id, 'CALL_ENDED'], ['CALL', longest.id, 'CALL_ENDED']]);
  });

  let t1 = null;
  await report.section('T1 the end of an episode is never the end of a topic: three episodes, the topic, its Reading, Memory and knowledge untouched', async () => {
    const u = await person();
    const s = await newSession(u);
    const top = await topic(u, s, 0, 'synthetic topic');
    const r = await reading(u);
    await bind(u, s, top.id, r);
    await memory(u);
    const w1 = await turn(u, s, 2 * MIN);
    const w2 = await turn(u, s, 2 * MIN + SILENCE + 1000);                        // 5:01 later: a new episode, the same topic
    const theCall = await call(u, s, { startMs: 9 * MIN, endMs: 15 * MIN, turnsAt: [9 * MIN + 5000, 9 * MIN + 9000] });
    const before = await topicSide(u);
    assert.ok(before.knowledge.includes('TOPIC_NAME_GIST') && before.knowledge.includes('READING') && before.knowledge.includes('MEMORY_ITEM'));
    assert.equal(before.lifecycle, '[]');
    const expected = [
      [1, 'MESSAGE_RUN', top.turn, w1, 2, at(2 * MIN + SILENCE), 'SILENCE'],
      [2, 'MESSAGE_RUN', w2, w2, 1, at(9 * MIN), 'CALL_STARTED'],
      [3, 'CALL', theCall.turns[0], theCall.turns[1], 2, at(15 * MIN), 'CALL_ENDED'],
    ];
    await continuity(u, s, { turns: 5, expected, before });
    // Split again (a later message after the silence): one more episode, the topic still the same topic.
    const w3 = await turn(u, s, 15 * MIN + SILENCE);
    await continuity(u, s, { turns: 6, expected: [...expected, [4, 'MESSAGE_RUN', w3, w3, 1, at(15 * MIN + 2 * SILENCE), 'SILENCE']], before });
    t1 = { u, s, before, expected: [...expected, [4, 'MESSAGE_RUN', w3, w3, 1, at(15 * MIN + 2 * SILENCE), 'SILENCE']] };
  });

  await report.section('S1 nothing that forms, names, ends, splits or reads a topic reads an episode (catalogue and application)', async () => {
    await catalogueCheck();
    const readers = await catalogueReaders();
    assert.ok(readers.includes('public.server_read_conversation_episodes_v1') && readers.includes('cognition_private.erasure_step_v1'), 'the check sees the known readers');
    const boundary = (await rows(`SELECT n.nspname || '.' || p.proname f FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
                                   WHERE p.prosrc ~ 'boundary_at' AND p.prosrc ~ $1 ORDER BY 1`, [READS_EPISODES])).map((x) => x.f);
    assert.deepEqual(boundary.filter((f) => !BOUNDARY_READERS.includes(f)), [], 'only the rule, the materialiser and the reader (and, since 0281, the stewardship readers of an ended episode) handle an episode\'s boundary');
    const digest = await rows(`SELECT n.nspname || '.' || p.proname f, p.prosrc ~ $1 reads FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
                                WHERE p.prosrc ~ 'EPISODE_DIGEST' ORDER BY 1`, [`${READS_EPISODES}|boundary_at|boundary_kind`]);
    assert.ok(digest.length >= 3, 'the 0243 knowledge functions name EPISODE_DIGEST');
    assert.deepEqual(digest.filter((x) => x.reads).map((x) => x.f), [], 'EPISODE_DIGEST is keyed by its conversation, never by an episode or a boundary');
    const writers = (await rows(`SELECT DISTINCT n.nspname || '.' || p.proname f FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
                                  WHERE p.prosrc ~* '(INSERT INTO|UPDATE|DELETE FROM)\\s+public\\.(conversation_threads|conversation_thread_[a-z_]+|thread_reading_bindings)\\M'
                                  ORDER BY 1`)).map((x) => x.f);
    assert.ok(writers.length > 0, 'the topic writers are found');
    assert.deepEqual(writers.filter((f) => readers.includes(f) && !f.startsWith('cognition_private.erasure_')), [],
      'no topic writer reads an episode (only 0237\'s erasure, which removes the person\'s own data, names both)');
    assert.deepEqual(applicationReaders(), [...APP_ALLOWED].sort(), 'in the application only the episode repository, its spec, its module and the WP2.2 consolidation offer name the episodes');
    const module = readFileSync('apps/api/src/conversation/conversation.module.ts', 'utf8');
    assert.equal(module.match(/ConversationEpisodeRepository/g).length, 3, 'the module only imports, provides and exports it');
  });

  await report.section('N1 NEGATIVE CONTROL: a trigger ending the topic when an episode is recorded is detected by T1\'s check and S1\'s catalogue', async () => {
    assert.ok(t1, 'T1 ran');
    const fresh = await newSession(t1.u);
    const only = await turn(t1.u, fresh, 0); // committed before the mutant: a new conversation of the same person
    await q('BEGIN');
    try {
      await q(`CREATE FUNCTION public.verify_0245_episode_ends_topic() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
               BEGIN
                 PERFORM set_config('session_replication_role', 'replica', true);
                 UPDATE public.thread_reading_bindings SET unbound_sp = 2, unbound_event_sequence = 1 WHERE user_id = NEW.user_id AND unbound_sp IS NULL
                    AND EXISTS (SELECT 1 FROM cognition_private.conversation_episodes e WHERE e.id = NEW.id);
                 PERFORM set_config('session_replication_role', 'origin', true);
                 RETURN NEW;
               END$$`);
      await q(`CREATE TRIGGER verify_0245_episode_ends_topic AFTER INSERT ON cognition_private.conversation_episodes
               FOR EACH ROW EXECUTE FUNCTION public.verify_0245_episode_ends_topic()`);
      await assert.rejects(catalogueCheck(), /only 0240's family/, 'S1 detects a function outside the family reading the episodes');
      await assert.rejects(continuity(t1.u, fresh, { turns: 1, expected: [[1, 'MESSAGE_RUN', only, only, 1, at(SILENCE), 'SILENCE']], before: t1.before }), /topic side \(bindings\)/,
        'T1\'s continuity check detects the topic ended by an episode');
      assert.notEqual((await topicSide(t1.u)).bindings, t1.before.bindings, 'the mutant did unbind the Reading');
    } finally { await q('ROLLBACK'); }
    assert.equal((await one("SELECT count(*)::int n FROM pg_proc WHERE proname = 'verify_0245_episode_ends_topic'")).n, 0, 'the mutant is gone');
    assert.equal((await topicSide(t1.u)).bindings, t1.before.bindings, 'restored: the Reading stays bound');
  });

  await report.section('N2 NEGATIVE CONTROL: the silence back at 30 minutes loses the 5:00 / 5:01 split; after the rollback it is 5 minutes again', async () => {
    assert.ok(b1, 'B1 ran');
    await q('BEGIN');
    try {
      await q('SELECT * FROM cognition_private.operator_set_episode_silence_v1($1, $2)', [30 * MIN, 'VERIFY_0245_CONTROL']);
      await derive(b1.u, b1.s);
      const got = await runs(b1.s);
      assert.notDeepEqual(got, b1.expected, 'the 30-minute silence no longer splits at 5:00 / 5:01 (B1\'s assertion would fail)');
      assert.equal(got.length, 1, 'one run under 30 minutes');
    } finally { await q('ROLLBACK'); }
    assert.equal((await one('SELECT silence_ms FROM cognition_private.episode_policy')).silence_ms, SILENCE);
    await derive(b1.u, b1.s);
    assert.deepEqual(await runs(b1.s), b1.expected, 'restored: the 5-minute split');
  });
}

async function erase(label = 'A1') {
  for (const u of committedUsers.splice(0)) {
    const [del] = await rows(`INSERT INTO personal_data_private.account_deletions (user_id, command_id, status, requested_at, final_at)
        VALUES ($1, gen_random_uuid(), 'SCHEDULED', clock_timestamp() - interval '8 days', clock_timestamp() - interval '1 day') RETURNING id`, [u]);
    const [{ outcome }] = await server('SELECT public.server_erase_account_v1($1) AS outcome', [del.id]);
    assert.equal(outcome, 'ERASED', `${label}: the account is erased`);
    assert.equal(Number((await one('SELECT count(*) n FROM cognition_private.conversation_episodes WHERE user_id = $1', [u])).n), 0, `${label}: episodes erased`);
    await q('BEGIN');
    await q("SET LOCAL session_replication_role = 'replica'");
    await q('DELETE FROM personal_data_private.account_deletions WHERE user_id = $1', [u]);
    await q('DELETE FROM auth.users WHERE id = $1', [u]);
    await q('COMMIT');
  }
}

runVerifier('0245', async (setStage) => {
  await a.connect();
  await q("SET lock_timeout = '20s'");
  await q("SET statement_timeout = '120s'");
  const report = createScenarioReport('0245', {
    query: q,
    restore: async () => { await q('ROLLBACK').catch(() => undefined); await q('RESET ROLE').catch(() => undefined); },
  });
  setStage('scenarios'); await scenarios(report);
  setStage('erasure');
  await report.section('A1 the fixtures leave through the account erasure; nothing remains; the policy is 5 minutes', async () => {
    const left = [...committedUsers];
    await erase();
    assert.equal(Number((await one('SELECT count(*) n FROM cognition_private.conversation_episodes WHERE user_id = ANY ($1)', [left])).n), 0);
    assert.equal(Number((await one('SELECT count(*) n FROM public.conversation_threads WHERE user_id = ANY ($1)', [left])).n), 0);
    assert.equal((await one('SELECT silence_ms FROM cognition_private.episode_policy')).silence_ms, SILENCE);
  });
  report.print();
  report.assertAllPassed();
}, async () => {
  try { await q('ROLLBACK').catch(() => undefined); await erase('cleanup'); } finally { await a.end().catch(() => undefined); }
});
