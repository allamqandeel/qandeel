// Real-PostgreSQL verifier for migration 0240 (INTEL-SEMANTIC-REVIEW-01, ARC 1 stage 1, WP1.2: conversation episodes,
// derived records). Synthetic data only: no provider is called; the turns hold placeholder text and carry no meaning.
//
//   C0  catalogue: both tables default-deny, postgres-owned, no role privilege; the episodes registered ACCOUNT_CASCADE and
//       cascading from the account, the conversation, the call and the turns; the derived-only guard, the evidence-form
//       write fence (BEFORE INSERT), the one-row policy and its silence in force (5 min, EPISODE_V1: 0240's initial 30 min, set to 5 by 0245, PO DEC-02); the derive and read
//       functions service_role's only; no application role executes a cognition_private internal; OFF THE HOT PATH and
//       NEVER A GATE: no trigger outside the episode tables and no function outside 0240's own family and 0237's two
//       erasure functions reads the episodes; 0236's knowledge write fence still guards exactly its 32 relations; 0237's
//       live erasure carries 0238's, 0239's and 0240's declared edits
//   E1  a call is one episode: the call's turns are one CALL episode whatever their number; the written run before it ends
//       when the call starts (CALL_STARTED) and the message after it opens a new run however soon; a call that never
//       connected is no episode; a call in progress is an OPEN episode (no boundary) that the reader answers
//   E2  written runs split by the silence, the boundary exactly at the threshold on both sides: a gap of silence - 1 ms
//       continues the run, a gap of exactly the silence opens a new one, so does silence + 1 ms; a reply arriving after the
//       silence stays with what it answers; each run's boundary is its last activity + the silence (SILENCE)
//   E3  the silence is tunable and verifiable: another silence re-derives the same evidence into other episodes, every
//       row records the silence it was derived with; invalid settings are refused; back to the default, the original
//       episodes return identical (ids, ordinals, counts, instants)
//   E4  deterministic re-derivation: the rule twice gives the same answer; a second derivation keeps every row untouched;
//       rows lost and derived again are identical; the same evidence written in another order gives the same episodes;
//       an open run that grows is replaced under the same id while the closed episodes are kept
//   E5  interleaved written and voice messages: one run counting both; a Voice Note after the silence opens a new run
//   L1  LEGACY unchanged: turns commit through their own triggers and nothing derives an episode; the reader under LEGACY
//       and HELD answers nothing and derives nothing; SHADOW / ACTIVE episode consolidation answers (INTERPRETATION alone
//       does not)
//   F1  the fences: a paused person's episodes are recorded and read (evidence; 0236); a withdrawn person's are recorded
//       but never read; a deleted (suppressed) conversation records nothing (DISCARDED_SUPPRESSED; a direct insert is
//       dropped by the fence) and is never read; another person's conversation is NOT_FOUND; UPDATE / DELETE refused
//   R1  RACE command-first: the derivation waits for the suppression's transaction, then records nothing
//   R2  RACE writer-first: the suppression waits for the derivation's transaction; then nothing is read and 0237 erases it
//   X1  a written conversation deleted through 0237: ERASED, its episodes gone, another conversation keeps its own; a late
//       derivation finds nothing
//   X2  a voice conversation deleted through 0237: BLOCKED (VOICE: the turns stay with the voice module) and its episodes
//       erased by step 9 inside the gate; a late derivation is DISCARDED_SUPPRESSED
//   X3  the 30-day consent erasure keeps the episodes (evidence, as 0237 keeps the conversations)
//   N1  NEGATIVE CONTROL: the rule with a strict comparison (gap > silence) - the message exactly at the threshold would
//       continue the run (E2's boundary assertion detects it)
//   N2  NEGATIVE CONTROL: the episode fence without its conversation check records an episode of a deleted conversation
//   N3  NEGATIVE CONTROL: the reader without its mode check answers (and derives) for a LEGACY person
//   N4  NEGATIVE CONTROL: 0237 without 0240's two edits ends a voice conversation's erasure with its episodes standing
//   N5  NEGATIVE CONTROL: the rule without the call boundary - the call's turns would fall into the written run
//   A1  the account erasure removes every episode with the account; nothing remains
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import process from 'node:process';
import pg from 'pg';
import { createScenarioReport } from './verifier-scenarios.mjs';
import { runVerifier } from './public-runtime-verifier-support.mjs';
import { REACH_CALL_0246, REACH_OFF_0246, replayErasure0246Applied, voiceDeletionEnd0246 } from './isr-01-0246-anchor.mjs';

const URL_ = process.env.DATABASE_URL;
const a = new pg.Client({ connectionString: URL_ });
const b = new pg.Client({ connectionString: URL_ });
const c = new pg.Client({ connectionString: URL_ });
const q = (sql, v = []) => a.query(sql, v);
const rows = async (sql, v = []) => (await a.query(sql, v)).rows;
const one = async (sql, v = []) => (await rows(sql, v))[0];
const committedUsers = [];
const TEXT_VERSION = 'COGNITIVE_ANALYSIS_V9240';
let textInstalled = false;
const MIN = 60_000;
// ISR-01 DEC-02 (migration 0245): the silence in force is 5 minutes (0240 began at a conservative 30, flagged for the PO).
// RE-ANCHORED by 0245 (was: 30 * MIN, 'INITIAL_CONSERVATIVE_DEFAULT'); every assertion below keeps its strength.
const SILENCE = 5 * MIN;
const DEFAULT_REASON = 'PO_DEC_02_FIVE_MINUTES';
const T0 = Date.parse('2026-03-02T09:00:00.000Z');
const at = (ms) => new Date(T0 + ms).toISOString();
const iso = (d) => (d === null || d === undefined ? null : new Date(d).toISOString());
const PLACEHOLDER = 'نص اصطناعي';

// ------------------------------------------------------------------------------------------------------ the session helpers
async function server(sql, v = [], client = a) {
  await client.query('SET ROLE service_role');
  try { return (await client.query(sql, v)).rows; } finally { await client.query('RESET ROLE').catch(() => undefined); }
}
const command = (fn, u, extra = [], client = b) => client.query(`SELECT * FROM public.${fn}($1, $2${extra.map((_, i) => `, $${i + 3}`).join('')})`, [u, randomUUID(), ...extra]);
const suppress = async (u, ids, client = b) => (await command('server_suppress_cognitive_subjects_v1', u, ['SESSION', ids], client)).rows[0].outcome;
const setMode = async (u, mode, responsibility = 'CONSOLIDATION') => (await one(
  'SELECT outcome FROM cognition_private.operator_set_activation_mode_v1($1, $2, $3, \'VERIFY_0240\')', [u, responsibility, mode])).outcome;
const setSilence = async (ms, reason = 'VERIFY_0240') => (await one('SELECT * FROM cognition_private.operator_set_episode_silence_v1($1, $2)', [ms, reason]));
const restoreSilence = () => q('SELECT * FROM cognition_private.operator_set_episode_silence_v1($1, $2)', [SILENCE, DEFAULT_REASON]);
const derive = async (u, s, client = a) => (await server('SELECT * FROM public.server_derive_conversation_episodes_v1($1, $2)', [u, s], client))[0];
const read = (u, s) => server('SELECT * FROM public.server_read_conversation_episodes_v1($1, $2)', [u, s]);
const stored = (s) => rows('SELECT * FROM cognition_private.conversation_episodes WHERE session_id = $1 ORDER BY ordinal', [s]);
const count = async (where, v) => Number((await one(`SELECT count(*) n FROM cognition_private.conversation_episodes WHERE ${where}`, v)).n);
const pure = (u, s, silence = SILENCE) => rows('SELECT * FROM cognition_private.derive_episodes_v1($1, $2, $3)', [u, s, silence]);
const pids = new Map();
async function waitsOnLock(client) {
  const pid = pids.get(client);
  for (let i = 0; i < 80; i += 1) {
    await new Promise((r) => setTimeout(r, 100));
    if ((await one('SELECT wait_event_type = \'Lock\' w FROM pg_stat_activity WHERE pid = $1', [pid]))?.w === true) return true;
  }
  return false;
}
/** The episode as the rule defines it (every derived field; derived_at excluded). */
const shape = (r) => ({
  id: r.id ?? r.episode_id, kind: r.episode_kind, call: r.call_id, ordinal: r.ordinal, first: r.first_turn_id, last: r.last_turn_id,
  turns: r.turn_count, user: r.user_turn_count, written: r.written_count, voice: r.voice_note_count,
  start: iso(r.started_at), lastAt: iso(r.last_activity_at), boundary: iso(r.boundary_at), boundaryKind: r.boundary_kind,
});
/** The same, without ids (two conversations holding the same timeline). */
const anonymous = (r) => { const { id, call, first, last, ...rest } = shape(r); return rest; };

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
/** Written around the triggers (session_replication_role = replica), at the instants the timeline names. */
async function replica(work) {
  await q('BEGIN');
  await q("SET LOCAL session_replication_role = 'replica'");
  try { await work(); await q('COMMIT'); } catch (e) { await q('ROLLBACK'); throw e; }
}
/**
 * One turn at `ms` after T0: role USER (default) or ASSISTANT; `replyTo` makes it a reply; `voice` makes a USER turn a
 * Voice Note (its recording and voice source).
 */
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
/** A user message at `ms` and ANDEEL's reply `replyAfter` ms later. Returns [message, reply]. */
async function exchange(u, s, ms, { voice = false, replyAfter = 3000 } = {}) {
  const said = await turn(u, s, ms, { voice });
  const replied = await turn(u, s, ms + replyAfter, { role: 'ASSISTANT', replyTo: said });
  return [said, replied];
}
/**
 * A call: created at `startMs - 5 s`, started at `startMs` (unless `connected` is false), ended at `endMs` (unless null:
 * in progress); `turnsAt` are the instants of its alternating USER / ASSISTANT turns.
 */
async function call(u, s, { startMs, endMs = null, turnsAt = [], connected = true }) {
  const id = randomUUID();
  const ids = [];
  await replica(async () => {
    const ended = endMs !== null;
    await q(`INSERT INTO voice_private.calls (id, user_id, session_id, client_instance_id, state, end_reason, connection_epoch, created_at, connect_deadline,
               started_at, seat_lease_until, ended_at)
             VALUES ($1, $2, $3, gen_random_uuid(), $4, $5, 1, $6, $7, $8, $9, $10)`,
    [id, u, s, ended ? 'ENDED' : 'ACTIVE', ended ? 'USER_ENDED' : null, at(startMs - 5000), at(startMs + 60_000),
      connected ? at(startMs) : null, ended ? null : at(startMs + 3_600_000), ended ? at(endMs) : null]);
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
async function installText() {
  if (textInstalled) return;
  await q("SELECT * FROM cognition_private.install_consent_text_v1($1, 'نص موافقة اصطناعي للاختبار', 'synthetic test consent text')", [TEXT_VERSION]);
  textInstalled = true;
}
/** A person the reader may answer for: SHADOW episode consolidation and, once a consent text exists, a granted consent. */
async function readablePerson(mode = 'SHADOW') {
  const u = await person();
  if (textInstalled) assert.equal((await command('server_grant_cognitive_consent_v1', u, [TEXT_VERSION])).rows[0].outcome, 'GRANTED');
  assert.equal(await setMode(u, mode), 'CHANGED');
  return u;
}

// ------------------------------------------------------------------------------------------------------------------- C0
const TABLES = ['cognition_private.conversation_episodes', 'cognition_private.episode_policy'];
const SERVER_FNS = ['public.server_derive_conversation_episodes_v1(uuid,uuid)', 'public.server_read_conversation_episodes_v1(uuid,uuid)'];
async function catalogue(report) {
  await report.section('C0 catalogue: default-deny, registered, cascading, fenced, derived-only; off the hot path and never a gate', async () => {
    for (const t of TABLES) {
      const [schema, name] = t.split('.');
      const r = await one(`SELECT c.relrowsecurity rls, pg_get_userbyid(c.relowner) owner FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
                            WHERE n.nspname = $1 AND c.relname = $2`, [schema, name]);
      assert.deepEqual(r, { rls: true, owner: 'postgres' }, `${t}: RLS on, postgres-owned`);
      for (const role of ['anon', 'authenticated', 'service_role']) {
        assert.equal((await one('SELECT has_table_privilege($1, $2, \'SELECT,INSERT,UPDATE,DELETE\') p', [role, t])).p, false, `${t}: no ${role} privilege`);
      }
    }
    assert.equal((await one('SELECT coverage FROM account_erasure_private.coverage_registry WHERE relation = $1', [TABLES[0]]))?.coverage, 'ACCOUNT_CASCADE');
    const fks = await rows(`SELECT confrelid::regclass::text p, confdeltype d, array_to_string(conkey, ',') k FROM pg_constraint
                             WHERE contype = 'f' AND conrelid = $1::regclass ORDER BY conname`, [TABLES[0]]);
    assert.deepEqual(fks.map((f) => `${f.p}:${f.d}`), ['voice_private.calls:c', 'conversation_turns:c', 'conversation_turns:c', 'conversation_sessions:c', 'users:c'],
      'an episode cascades from its call, its turns, its conversation and the account');
    const trig = async (fn, mask) => (await rows(`SELECT tgrelid::regclass::text r FROM pg_trigger WHERE NOT tgisinternal AND tgenabled = 'O'
        AND tgfoid = $1::regprocedure AND (tgtype & $2) = $2 AND (tgtype & 1) = 1`, [fn, mask])).map((x) => x.r);
    assert.deepEqual(await trig('cognition_private.episode_write_fence_v1()', 2 | 4), [TABLES[0]], 'the episode fence: BEFORE INSERT FOR EACH ROW');
    assert.deepEqual(await trig('cognition_private.guard_episode_record_v1()', 2 | 8 | 16), [TABLES[0]], 'derived-only: BEFORE UPDATE OR DELETE');
    assert.deepEqual(await trig('cognition_private.guard_episode_policy_v1()', 2 | 4 | 8), [TABLES[1]], 'the policy is one row');
    assert.deepEqual(await one('SELECT rule_version, silence_ms, reason FROM cognition_private.episode_policy'),
      { rule_version: 'EPISODE_V1', silence_ms: SILENCE, reason: DEFAULT_REASON }, 'the silence in force: 5 minutes (DEC-02, 0245)');
    for (const fn of SERVER_FNS) {
      const p = await one(`SELECT has_function_privilege('service_role', $1, 'EXECUTE') s, has_function_privilege('authenticated', $1, 'EXECUTE') au,
                                  has_function_privilege('anon', $1, 'EXECUTE') an, p.prosecdef d, p.proconfig = ARRAY['search_path=""']::text[] cfg FROM pg_proc p WHERE p.oid = $1::regprocedure`, [fn]);
      assert.deepEqual(p, { s: true, au: false, an: false, d: true, cfg: true }, `${fn}: service_role only, definer, empty search_path`);
    }
    const exposed = await rows(`SELECT r.rolname, p.oid::regprocedure::text f FROM pg_roles r CROSS JOIN pg_proc p
                                 WHERE r.rolname IN ('anon', 'authenticated', 'service_role') AND p.pronamespace = 'cognition_private'::regnamespace
                                   AND has_function_privilege(r.rolname, p.oid, 'EXECUTE')`);
    assert.deepEqual(exposed, [], 'no application role executes a cognition_private internal');
    // NEVER A GATE, OFF THE HOT PATH (PO-14): only 0240's own family and 0237's erasure read the episodes; no trigger on
    // any other table reaches them.
    const readers = (await rows(`SELECT n.nspname || '.' || p.proname f FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
                              WHERE p.prosrc LIKE '%conversation_episodes%' ORDER BY 1`)).map((r) => r.f);
    // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 Stage 3 (0281 / 0283, 2026-12-20; a declared re-anchor, lane G; previous
    // pin: the four of 0240 / 0237 only). The Stage 3 STEWARDSHIP path is the episodes' consumer the contract §4 names - a
    // stewardship run is triggered by an ENDED episode and acts for it - and is off the hot path and never a gate of the
    // conversation: 0281's world read (the triggering episode must be the person's and ended; revisingEpisodeOpen through
    // 0281's cognition_private.stewardship_episode_open_v1), 0281's server_stewardship_episodes_v1 (the ended episodes a
    // scan recovers, ids and times only), and - since 0283 (PO finding F-1) - the act writer (0281's, as 0283 edits it) and
    // 0283's lineage fence: a STEWARDSHIP act names its triggering episode, which must be the person's, and its last turn is
    // the act's in-flight source. Each answers
    // nothing or NOT_ACTIVE unless STEWARDSHIP is SHADOW / ACTIVE (the act writer reads the episode for STEWARDSHIP acts
    // only), and none forms, names, ends or splits a topic from an episode boundary. Nothing else was added.
    assert.deepEqual(readers, [
      'cognition_private.erasure_remaining_v1', 'cognition_private.erasure_step_v1',
      'cognition_private.historical_lineage_fence_v1', // 0283
      'cognition_private.materialise_episodes_v1',
      'cognition_private.stewardship_episode_open_v1', // 0281
      'public.server_read_conversation_episodes_v1',
      'public.server_read_stewardship_world_v1', // 0281
      // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 Stage 3 (0286, lane F3, the consideration memory; 2026-12-21; a declared
      // re-anchor, PO "Final PO Authorization"): 0286's consideration writer (service_role only; STEWARDSHIP SHADOW / ACTIVE
      // only, NOT_ACTIVE before any read) reads the run's episode to confirm it is the person's (NOT_FOUND) and to fence its
      // conversation. It forms, names, ends or splits no topic and waits on nothing.
      'public.server_record_stewardship_consideration_v1', // 0286
      'public.server_record_understanding_act_v1', // 0283's edit of 0281's act writer (the act's episode, F-1)
      'public.server_stewardship_episodes_v1', // 0281
    ], 'nothing else reads or waits on an episode');
    const foreign = await rows(`SELECT t.tgrelid::regclass::text r, p.oid::regprocedure::text f FROM pg_trigger t JOIN pg_proc p ON p.oid = t.tgfoid
                                 WHERE NOT t.tgisinternal AND t.tgrelid <> ALL ($1::regclass[]) AND (p.prosrc ~ 'conversation_episodes|episode_policy|derive_episodes_v1|materialise_episodes_v1')`, [TABLES]);
    assert.deepEqual(foreign, [], 'no trigger on an evidence or knowledge table derives or reads an episode');
    assert.equal(Number((await one(`SELECT count(*) n FROM pg_trigger WHERE NOT tgisinternal AND tgfoid = 'cognition_private.knowledge_write_fence_v1()'::regprocedure
        AND tgrelid::regclass::text NOT IN ('cognition_private.evidence_items', 'cognition_private.evidence_references', 'cognition_private.understanding_revisions', 'cognition_private.knowledge_embeddings')`)).n), 32,
      '0236\'s knowledge write fence still guards exactly its 32 relations (0238\'s two set aside; 0240 adds none)');
    for (const fn of ['cognition_private.erasure_step_v1(cognition_private.erasure_runs,integer)', 'cognition_private.erasure_remaining_v1(cognition_private.erasure_runs)']) {
      const src = (await one('SELECT prosrc s FROM pg_proc WHERE oid = $1::regprocedure', [fn])).s;
      assert.equal(src.split('cognition_private.erasure_episode_sessions_v1(').length - 1, 1, `${fn}: 0240's edit, once`);
      assert.equal(src.split('cognition_private.erasure_hearing_sessions_v1(').length - 1, 2, `${fn}: 0239's edit kept`);
      assert.ok(src.includes('cognition_private.erasure_evidence_items_v1('), `${fn}: 0238's edit kept`);
    }
  });
}

// --------------------------------------------------------------------------------------------------------------- E1..E5
async function rules(report) {
  await report.section('E1 a call is one episode; the run before it ends at its start, the message after it opens a new run', async () => {
    const u = await person();
    const s = await newSession(u);
    const [m1, r1] = await exchange(u, s, 0);
    await call(u, s, { startMs: 1 * MIN, endMs: 2 * MIN, connected: false }); // never connected, no turn: not a conversation
    const theCall = await call(u, s, { startMs: 2 * MIN, endMs: 12 * MIN, turnsAt: [2 * MIN + 10_000, 2 * MIN + 15_000, 5 * MIN, 5 * MIN + 4000, 9 * MIN, 9 * MIN + 4000] });
    const [m2, r2] = await exchange(u, s, 13 * MIN); // one minute after the call: still a new run (call boundary)
    const out = await derive(u, s);
    assert.deepEqual({ outcome: out.outcome, inserted: out.inserted, silence: out.silence_ms }, { outcome: 'DERIVED', inserted: 3, silence: SILENCE });
    assert.deepEqual((await stored(s)).map(shape), [
      { id: m1, kind: 'MESSAGE_RUN', call: null, ordinal: 1, first: m1, last: r1, turns: 2, user: 1, written: 1, voice: 0,
        start: at(0), lastAt: at(3000), boundary: at(2 * MIN), boundaryKind: 'CALL_STARTED' },
      { id: theCall.id, kind: 'CALL', call: theCall.id, ordinal: 2, first: theCall.turns[0], last: theCall.turns[5], turns: 6, user: 3, written: 0, voice: 0,
        start: at(2 * MIN), lastAt: at(9 * MIN + 4000), boundary: at(12 * MIN), boundaryKind: 'CALL_ENDED' },
      { id: m2, kind: 'MESSAGE_RUN', call: null, ordinal: 3, first: m2, last: r2, turns: 2, user: 1, written: 1, voice: 0,
        start: at(13 * MIN), lastAt: at(13 * MIN + 3000), boundary: at(13 * MIN + 3000 + SILENCE), boundaryKind: 'SILENCE' },
    ]);
    // A call in progress: one OPEN episode (no boundary), answered by the reader while it lasts (no consumer waits for an end).
    const v = await readablePerson();
    const s2 = await newSession(v);
    const live = await call(v, s2, { startMs: -5 * MIN, turnsAt: [-4 * MIN, -4 * MIN + 3000] });
    const answered = await read(v, s2);
    assert.equal(answered.length, 1);
    assert.deepEqual([answered[0].episode_kind, answered[0].episode_id, answered[0].boundary_at, answered[0].boundary_kind, answered[0].is_open, answered[0].turn_count],
      ['CALL', live.id, null, null, true, 2], 'the call in progress is one open episode');
    // The call ends: the same episode closes (replaced under the same id).
    await replica(() => q(`UPDATE voice_private.calls SET state = 'ENDED', end_reason = 'USER_ENDED', ended_at = $2, seat_lease_until = NULL WHERE id = $1`, [live.id, at(-1 * MIN)]));
    const closed = await read(v, s2);
    assert.deepEqual([closed[0].episode_id, iso(closed[0].boundary_at), closed[0].boundary_kind, closed[0].is_open], [live.id, at(-1 * MIN), 'CALL_ENDED', false]);
  });

  await report.section('E2 the silence splits written runs, the boundary exactly at the threshold on both sides; a late reply stays', async () => {
    const u = await person();
    const s = await newSession(u);
    const [a1, a1r] = await exchange(u, s, 0);                               // reply at 3 s
    const [a2, a2r] = await exchange(u, s, 3000 + SILENCE - 1);              // gap = silence - 1 ms: CONTINUES
    const b1 = await turn(u, s, 3000 + SILENCE - 1 + 3000 + SILENCE);        // gap = silence exactly: OPENS
    const b1late = await turn(u, s, 3000 + SILENCE - 1 + 3000 + SILENCE + SILENCE + 10 * MIN, { role: 'ASSISTANT', replyTo: b1 }); // a reply, late: STAYS
    const lateAt = 3000 + SILENCE - 1 + 3000 + SILENCE + SILENCE + 10 * MIN;
    const c1 = await turn(u, s, lateAt + SILENCE + 1);                       // gap = silence + 1 ms: OPENS
    await derive(u, s);
    const got = (await stored(s)).map(shape);
    assert.deepEqual(got.map((e) => [e.ordinal, e.first, e.last, e.turns, e.user]), [
      [1, a1, a2r, 4, 2], [2, b1, b1late, 2, 1], [3, c1, c1, 1, 1],
    ], 'silence - 1 ms continues, exactly the silence opens, silence + 1 ms opens; a reply never opens');
    assert.deepEqual(got.map((e) => [e.boundary, e.boundaryKind]), [
      [at(3000 + SILENCE - 1 + 3000 + SILENCE), 'SILENCE'], [at(lateAt + SILENCE), 'SILENCE'], [at(lateAt + SILENCE + 1 + SILENCE), 'SILENCE'],
    ], 'each boundary is the last activity + the silence');
    assert.ok(a1r && a2);
    // DEC-02's boundary in whole seconds as well: a gap of 4:59 continues the run, 5:00 and 5:01 open a new one.
    assert.equal(SILENCE, 5 * MIN, 'DEC-02: the silence is five minutes');
    const t = await newSession(u);
    const t1 = await turn(u, t, 0);
    const t2 = await turn(u, t, 4 * MIN + 59_000);                           // gap 4:59: CONTINUES
    const t3 = await turn(u, t, 4 * MIN + 59_000 + 5 * MIN);                 // gap 5:00: OPENS
    const t4 = await turn(u, t, 4 * MIN + 59_000 + 5 * MIN + 5 * MIN + 1000); // gap 5:01: OPENS
    assert.deepEqual((await pure(u, t)).map((e) => [e.ordinal, e.first_turn_id, e.last_turn_id, e.turn_count, iso(e.boundary_at), e.boundary_kind]), [
      [1, t1, t2, 2, at(4 * MIN + 59_000 + 5 * MIN), 'SILENCE'], [2, t3, t3, 1, at(4 * MIN + 59_000 + 10 * MIN), 'SILENCE'],
      [3, t4, t4, 1, at(4 * MIN + 59_000 + 15 * MIN + 1000), 'SILENCE'],
    ], '4:59 continues, 5:00 opens, 5:01 opens');
    e2Session = { u, s, shapes: got };
  });

  await report.section('E3 the silence is tunable and verifiable; back to the default the original episodes return identical', async () => {
    const { u, s, shapes } = e2Session;
    await assert.rejects(setSilence(59_999), (e) => e.code === '22023', 'below one minute');
    await assert.rejects(setSilence(86_400_001), (e) => e.code === '22023', 'above one day');
    await assert.rejects(setSilence(10 * MIN, 'bad reason'), (e) => e.code === '22023', 'an upper-case reason code');
    assert.equal((await one('SELECT silence_ms FROM cognition_private.episode_policy')).silence_ms, SILENCE, 'nothing changed');
    await assert.rejects(q("INSERT INTO cognition_private.episode_policy (singleton, rule_version, silence_ms, reason) VALUES (true, 'EPISODE_V1', 60000, 'X_X')"),
      (e) => e.code === '55000', 'the policy is one row');
    await assert.rejects(q('DELETE FROM cognition_private.episode_policy'), (e) => e.code === '55000');
    try {
      // RE-ANCHORED by 0245 (was: 10 min against 30): a shorter silence than the one in force, 2 min against 5.
      assert.deepEqual(await setSilence(2 * MIN), { outcome: 'CHANGED', silence_ms: 2 * MIN });
      const out = await derive(u, s);
      assert.equal(out.silence_ms, 2 * MIN);
      const shorter = await stored(s);
      assert.ok(shorter.every((e) => e.silence_ms === 2 * MIN), 'every row records the silence it was derived with');
      assert.equal(shorter.length, 4, 'a gap of 5 min - 1 ms now splits the first run');
      assert.deepEqual(shorter.map((e) => e.turn_count), [2, 2, 2, 1]);
      assert.equal(iso(shorter[0].boundary_at), at(3000 + 2 * MIN));
      assert.equal(out.removed, 3, 'every row of the other silence is replaced');
    } finally { await restoreSilence(); }
    assert.equal((await derive(u, s)).silence_ms, SILENCE);
    assert.deepEqual((await stored(s)).map(shape), shapes, 'the default silence gives back exactly the original episodes');
  });

  await report.section('E4 deterministic re-derivation: same evidence, same episodes - twice, after a loss, in another write order', async () => {
    const u = await person();
    // RE-ANCHORED by 0245 (was: + 10 / 20 / 21 / 25 * MIN and 4 * MIN, fractions of the 30-minute silence): the same timeline
    // in fractions of the silence in force (S/3, 2S/3), so every relation of the original holds (a gap under the silence, a
    // call that starts before the run's silence ends: CALL_STARTED).
    const third = SILENCE / 3;
    const timeline = [[0, 'x'], [SILENCE / 2, 'x'], [SILENCE / 2 + 2 * SILENCE, 'v'], [SILENCE / 2 + 2 * SILENCE + third, 'x']];
    const build = async (order) => {
      const s = await newSession(u);
      for (const i of order) await exchange(u, s, timeline[i][0], { voice: timeline[i][1] === 'v' });
      await call(u, s, { startMs: SILENCE / 2 + 2 * SILENCE + 2 * third, endMs: SILENCE / 2 + 2 * SILENCE + 2 * third + 5 * MIN, turnsAt: [SILENCE / 2 + 2 * SILENCE + 2 * third + MIN] });
      return s;
    };
    const s = await build([0, 1, 2, 3]);
    const twice = [await pure(u, s), await pure(u, s)];
    assert.deepEqual(twice[0], twice[1], 'the rule is a function of the evidence');
    const first = await derive(u, s);
    assert.deepEqual([first.outcome, first.kept, first.inserted, first.removed], ['DERIVED', 0, 3, 0]);
    const rowsBefore = await stored(s);
    assert.deepEqual(rowsBefore.map(shape), twice[0].map(shape), 'what is stored is exactly the rule\'s answer');
    const again = await derive(u, s);
    assert.deepEqual([again.kept, again.inserted, again.removed], [3, 0, 0], 'a second derivation changes nothing');
    assert.deepEqual(await stored(s), rowsBefore, 'every row untouched (derived_at included)');
    // A loss (the derivation's own permission), then derived again: identical.
    await q('BEGIN');
    await q("SELECT set_config('cognition.episode_derivation', txid_current()::text, true)");
    await q('DELETE FROM cognition_private.conversation_episodes WHERE session_id = $1', [s]);
    await q('COMMIT');
    assert.equal((await derive(u, s)).inserted, 3);
    assert.deepEqual((await stored(s)).map(shape), rowsBefore.map(shape), 'derived again from the same evidence: identical');
    // The same timeline written in another order: the same episodes.
    const reversed = await build([3, 2, 1, 0]);
    await derive(u, reversed);
    assert.deepEqual((await stored(reversed)).map(anonymous), rowsBefore.map(anonymous), 'the order the evidence was written in does not matter');
    // An open run that grows (a message within the silence of the last): replaced under the same id; the rest kept.
    const growing = await newSession(u);
    await exchange(u, growing, -3 * SILENCE);
    const [open] = await exchange(u, growing, -third);
    await derive(u, growing);
    const before = await stored(growing);
    assert.equal(before.length, 2);
    await exchange(u, growing, -SILENCE / 15);
    const grown = await derive(u, growing);
    assert.deepEqual([grown.kept, grown.inserted, grown.removed], [1, 1, 1], 'only the open run is replaced');
    const after = await stored(growing);
    assert.deepEqual(after[0], before[0], 'the closed episode is untouched');
    assert.deepEqual([after[1].id, after[1].turn_count, iso(after[1].boundary_at)], [open, 4, at(-SILENCE / 15 + 3000 + SILENCE)]);
  });

  await report.section('E5 interleaved written and voice messages are one run (counted apart); a Voice Note after the silence opens a new run', async () => {
    const u = await person();
    const s = await newSession(u);
    const [w1] = await exchange(u, s, 0);
    await exchange(u, s, 2 * MIN, { voice: true });
    await exchange(u, s, 5 * MIN);
    const [, last] = await exchange(u, s, 7 * MIN, { voice: true });
    const [v2, v2r] = await exchange(u, s, 7 * MIN + 3000 + SILENCE, { voice: true });
    await derive(u, s);
    assert.deepEqual((await stored(s)).map((e) => [e.first_turn_id, e.last_turn_id, e.turn_count, e.user_turn_count, e.written_count, e.voice_note_count]), [
      [w1, last, 8, 4, 2, 2], [v2, v2r, 2, 1, 0, 1],
    ]);
  });
}
let e2Session = null;

// ------------------------------------------------------------------------------------------------------------------- L1
async function legacy(report) {
  await report.section('L1 LEGACY unchanged: turns commit and nothing derives an episode; LEGACY / HELD read nothing and derive nothing', async () => {
    const u = await person();
    const s = await newSession(u);
    // A turn written the ordinary way (every trigger of conversation_turns fires): no episode appears.
    await q("INSERT INTO public.conversation_turns (id, session_id, user_id, role, status, content) VALUES ($1, $2, $3, 'USER', 'COMPLETED', $4)", [randomUUID(), s, u, PLACEHOLDER]);
    await exchange(u, s, 0);
    await call(u, s, { startMs: MIN, endMs: 3 * MIN, turnsAt: [2 * MIN] });
    assert.equal(await count('user_id = $1', [u]), 0, 'nothing derives an episode by itself (no trigger, no hot-path work)');
    assert.deepEqual(await read(u, s), [], 'LEGACY (no row): nothing');
    assert.equal(await count('user_id = $1', [u]), 0, 'and nothing is derived by the LEGACY read');
    assert.equal(await setMode(u, 'SHADOW', 'INTERPRETATION'), 'CHANGED');
    assert.deepEqual(await read(u, s), [], 'another responsibility\'s mode does not open it');
    assert.equal(await setMode(u, 'SHADOW'), 'CHANGED');
    const shadow = await read(u, s);
    assert.ok(shadow.length >= 2 && shadow.every((e) => e.consolidation_mode === 'SHADOW'));
    assert.equal(await setMode(u, 'ACTIVE'), 'CHANGED');
    assert.ok((await read(u, s)).every((e) => e.consolidation_mode === 'ACTIVE'));
    assert.equal(await setMode(u, 'HELD'), 'CHANGED');
    assert.deepEqual(await read(u, s), [], 'HELD: nothing');
    assert.equal(await setMode(u, 'LEGACY'), 'CHANGED');
    assert.deepEqual(await read(u, s), [], 'back to LEGACY: nothing');
    await assert.rejects(read(u, null), (e) => e.code === '22023');
  });
}

// ------------------------------------------------------------------------------------------------------------- F1, R1, R2
async function fences(report) {
  await report.section('F1 the fences: paused (recorded, read), withdrawn (recorded, not read), deleted (nothing), another person, derived-only', async () => {
    await installText();
    const u = await readablePerson();
    const s = await newSession(u);
    await exchange(u, s, 0);
    assert.equal((await read(u, s)).length, 1);
    assert.equal((await command('server_pause_cognitive_analysis_v1', u)).rows[0].outcome, 'PAUSED');
    await exchange(u, s, 2 * SILENCE);
    assert.equal((await derive(u, s)).inserted, 1, 'paused: recorded (evidence, 0236: a paused person\'s turns still commit)');
    assert.equal((await read(u, s)).length, 2, 'paused: knowledge stays usable, only new analysis stops');
    assert.equal((await command('server_resume_cognitive_analysis_v1', u)).rows[0].outcome, 'RESUMED');
    assert.equal((await command('server_withdraw_cognitive_consent_v1', u)).rows[0].outcome, 'WITHDRAWN');
    await exchange(u, s, 4 * SILENCE);
    assert.equal((await derive(u, s)).inserted, 1, 'withdrawn: still recorded (evidence)');
    assert.equal(await count('session_id = $1', [s]), 3);
    assert.deepEqual(await read(u, s), [], 'withdrawn: nothing is read');
    // A deleted conversation: nothing is recorded, nothing is read.
    const w = await readablePerson();
    const gone = await newSession(w);
    await exchange(w, gone, 0);
    assert.equal(await suppress(w, [gone]), 'SUPPRESSED');
    assert.deepEqual(await derive(w, gone), { outcome: 'DISCARDED_SUPPRESSED', kept: 0, inserted: 0, removed: 0, silence_ms: SILENCE });
    assert.deepEqual(await read(w, gone), []);
    const [row] = await pure(w, gone);
    await q(`INSERT INTO cognition_private.conversation_episodes (id, user_id, session_id, episode_kind, ordinal, first_turn_id, last_turn_id, turn_count, user_turn_count,
               written_count, voice_note_count, started_at, last_activity_at, boundary_at, boundary_kind, silence_ms, rule_version)
             VALUES ($1, $2, $3, 'MESSAGE_RUN', 1, $1, $4, 2, 1, 1, 0, $5, $6, $7, 'SILENCE', $8, 'EPISODE_V1')`,
    [row.episode_id, w, gone, row.last_turn_id, row.started_at, row.last_activity_at, row.boundary_at, SILENCE]);
    assert.equal(await count('session_id = $1', [gone]), 0, 'any direct writer is dropped by the fence');
    // Another person's conversation.
    const other = await readablePerson();
    const mine = await newSession(w);
    await exchange(w, mine, 0);
    assert.equal((await derive(other, mine)).outcome, 'NOT_FOUND');
    assert.deepEqual(await read(other, mine), []);
    assert.equal(await count('session_id = $1', [mine]), 0);
    // Derived only: no one edits or removes an episode.
    await derive(w, mine);
    await assert.rejects(q('UPDATE cognition_private.conversation_episodes SET turn_count = 9 WHERE session_id = $1', [mine]),
      (e) => e.code === '55000' && /DERIVED/u.test(e.message), 'an update is refused, even to the owner');
    await assert.rejects(q('DELETE FROM cognition_private.conversation_episodes WHERE session_id = $1', [mine]),
      (e) => e.code === '55000' && /DERIVED/u.test(e.message), 'a delete outside the derivation is refused');
  });

  await report.section('R1 RACE command-first: the derivation waits for the suppression\'s transaction, then records nothing', async () => {
    const u = await readablePerson();
    const s = await newSession(u);
    await exchange(u, s, 0);
    await b.query('BEGIN');
    try {
      assert.equal(await suppress(u, [s]), 'SUPPRESSED');
      const pending = derive(u, s, c);
      assert.ok(await waitsOnLock(c), 'the derivation waits on the person\'s lock');
      await b.query('COMMIT');
      assert.equal((await pending).outcome, 'DISCARDED_SUPPRESSED');
    } finally { await b.query('ROLLBACK').catch(() => undefined); }
    assert.equal(await count('session_id = $1', [s]), 0);
  });

  await report.section('R2 RACE writer-first: the suppression waits for the derivation; then nothing is read and 0237 erases it', async () => {
    const u = await readablePerson();
    const s = await newSession(u);
    await exchange(u, s, 0);
    await c.query('BEGIN');
    let pending = null;
    try {
      assert.equal((await derive(u, s, c)).inserted, 1);
      pending = suppress(u, [s]);
      assert.ok(await waitsOnLock(b), 'the suppression waits on the derivation\'s transaction');
      await c.query('COMMIT');
    } finally { await c.query('ROLLBACK').catch(() => undefined); }
    assert.equal(await pending, 'SUPPRESSED');
    assert.equal(await count('session_id = $1', [s]), 1, 'committed before the command');
    assert.deepEqual(await read(u, s), [], 'never read once the conversation is deleted');
    assert.equal((await toEnd(await runOf(u, s))).outcome, 'ERASED');
    assert.equal(await count('session_id = $1', [s]), 0, 'and erased with the conversation');
  });
}

// ------------------------------------------------------------------------------------------- coexistence with 0237 (X1-X3)
const runOf = async (u, id) => (await one(`SELECT id FROM cognition_private.erasure_runs
    WHERE user_id = $1 AND origin = 'OWNER_DELETION' AND subject_kind = 'SESSION' AND subject_id = $2`, [u, id]))?.id;
async function toEnd(run) {
  for (let i = 0; i < 20; i += 1) {
    const [r] = await server('SELECT * FROM public.server_erase_cognitive_run_v1($1, 64)', [run]);
    if (!['IN_PROGRESS', 'RETRY'].includes(r.outcome)) return r;
  }
  throw new Error('the erasure run did not finish');
}
/** A voice conversation: a Voice Note exchange and a call, derived. */
async function voiceConversation(u) {
  const s = await newSession(u);
  await exchange(u, s, 0, { voice: true });
  await call(u, s, { startMs: 10 * MIN, endMs: 20 * MIN, turnsAt: [11 * MIN, 11 * MIN + 3000] });
  await exchange(u, s, 21 * MIN);
  assert.equal((await derive(u, s)).inserted, 3);
  return s;
}
async function coexistence(report) {
  await report.section('X1 a written conversation deleted through 0237: ERASED with its episodes; another conversation keeps its own', async () => {
    const u = await readablePerson();
    const gone = await newSession(u);
    await exchange(u, gone, 0);
    await exchange(u, gone, 2 * SILENCE);
    const kept = await newSession(u);
    await exchange(u, kept, 0);
    assert.equal((await derive(u, gone)).inserted, 2);
    assert.equal((await derive(u, kept)).inserted, 1);
    assert.equal(await suppress(u, [gone]), 'SUPPRESSED');
    assert.deepEqual(await read(u, gone), [], 'barred at once (the read fence, before any erasure)');
    assert.equal((await toEnd(await runOf(u, gone))).outcome, 'ERASED');
    assert.equal(await count('session_id = $1', [gone]), 0, 'its episodes are erased');
    assert.equal(Number((await one('SELECT count(*) n FROM public.conversation_sessions WHERE id = $1', [gone])).n), 0, 'with the conversation itself');
    assert.equal(await count('session_id = $1', [kept]), 1, 'the other conversation keeps its own');
    assert.equal((await read(u, kept)).length, 1);
    assert.equal((await derive(u, gone)).outcome, 'NOT_FOUND', 'a late derivation finds nothing');
  });
  await report.section('X2 a voice conversation deleted through 0237: BLOCKED (VOICE), its episodes erased by step 9; nothing returns', async () => {
    const u = await readablePerson();
    const gone = await voiceConversation(u);
    const kept = await voiceConversation(u);
    assert.equal(await suppress(u, [gone]), 'SUPPRESSED');
    const end = await toEnd(await runOf(u, gone));
    // DECLARED RE-ANCHOR (ISR-01 s1f, 0246, isr-01-0246-anchor.mjs): with 0246 the conversation's reach erases a voice
    // conversation with no live call (ERASED, §4.4 row 2 / §4.6 s.8); the step this scenario proves still erases its own rows
    // (N4 keeps the voice-held path and proves it). Every other assertion is unchanged.
    const want = voiceDeletionEnd0246(await replayErasure0246Applied(rows));
    assert.equal(end.outcome, want.outcome);
    assert.deepEqual(end.residue_classes, want.residue);
    assert.equal(Number((await one('SELECT count(*) n FROM public.conversation_turns WHERE session_id = $1', [gone])).n), 6 * want.stays, 'the turns stay (held by the voice module) - or, with 0246, are erased with the conversation');
    assert.equal(await count('session_id = $1', [gone]), 0, 'every episode of the deleted conversation is erased inside the gate');
    assert.equal(await count('session_id = $1', [kept]), 3, 'the other conversation keeps its own');
    // (0246 re-anchor: an ERASED conversation no longer exists - a late derivation finds nothing.)
    assert.deepEqual((await derive(u, gone)).outcome, want.stays ? 'DISCARDED_SUPPRESSED' : 'NOT_FOUND', 'a late derivation records nothing');
    assert.equal(await count('session_id = $1', [gone]), 0);
  });
  await report.section('X3 the 30-day consent erasure keeps the episodes (evidence, as it keeps the conversations)', async () => {
    const u = await readablePerson();
    const s = await voiceConversation(u);
    assert.equal((await command('server_withdraw_cognitive_consent_v1', u)).rows[0].outcome, 'WITHDRAWN');
    await q('BEGIN');
    await q("SET LOCAL session_replication_role = 'replica'");
    await q("UPDATE cognition_private.consent_heads SET withdrawn_at = withdrawn_at - interval '31 days', erase_due_at = withdrawn_at - interval '1 day' WHERE user_id = $1", [u]);
    await q('COMMIT');
    await server('SELECT * FROM public.server_claim_cognitive_erasures_v1(500)');
    const run = (await one("SELECT id FROM cognition_private.erasure_runs WHERE user_id = $1 AND origin = 'CONSENT_ERASURE'", [u]))?.id;
    assert.ok(run, 'the due withdrawal is scheduled');
    assert.equal((await toEnd(run)).outcome, 'ERASED');
    assert.equal(await count('session_id = $1', [s]), 3, 'the episodes are kept');
  });
}

// ------------------------------------------------------------------------------------------------------- negative controls
async function rewrite(fn, from, to) {
  const body = (await one('SELECT pg_get_functiondef($1::regprocedure) d', [fn])).d;
  assert.equal(body.split(from).length - 1, 1, `${fn}: the control's edit matches once`);
  await q(body.replace(from, () => to));
}
const RULE = 'cognition_private.derive_episodes_v1(uuid,uuid,integer)';
async function controls(report) {
  await report.section('N1 NEGATIVE CONTROL: with gap > silence the message exactly at the threshold would continue the run', async () => {
    const u = await person();
    const s = await newSession(u);
    await exchange(u, s, 0);
    await turn(u, s, 3000 + SILENCE);
    assert.equal((await pure(u, s)).length, 2, 'the rule: exactly the silence opens');
    await q('BEGIN');
    try {
      await rewrite(RULE, 'e.at - lag(e.at) OVER w >= (SELECT p.silence FROM params p)', 'e.at - lag(e.at) OVER w > (SELECT p.silence FROM params p)');
      assert.equal((await pure(u, s)).length, 1, 'weakened: the boundary moves and E2 detects it');
    } finally { await q('ROLLBACK'); }
  });
  await report.section('N2 NEGATIVE CONTROL: the episode fence without its conversation check records a deleted conversation\'s episode', async () => {
    const u = await readablePerson();
    const s = await newSession(u);
    await exchange(u, s, 0);
    const [row] = await pure(u, s);
    assert.equal(await suppress(u, [s]), 'SUPPRESSED');
    const insert = () => q(`INSERT INTO cognition_private.conversation_episodes (id, user_id, session_id, episode_kind, ordinal, first_turn_id, last_turn_id, turn_count,
        user_turn_count, written_count, voice_note_count, started_at, last_activity_at, boundary_at, boundary_kind, silence_ms, rule_version)
      VALUES ($1, $2, $3, 'MESSAGE_RUN', 1, $1, $4, 2, 1, 1, 0, $5, $6, $7, 'SILENCE', $8, 'EPISODE_V1')`,
    [row.episode_id, u, s, row.last_turn_id, row.started_at, row.last_activity_at, row.boundary_at, SILENCE]);
    await q('BEGIN');
    try {
      await rewrite('cognition_private.episode_write_fence_v1()', "  IF cognition_private.subject_barred_v1(NEW.user_id, 'SESSION', NEW.session_id) THEN RETURN NULL; END IF;\n", '');
      await insert();
      assert.equal(await count('session_id = $1', [s]), 1, 'without the check the deleted conversation\'s episode is recorded');
    } finally { await q('ROLLBACK'); }
    await insert();
    assert.equal(await count('session_id = $1', [s]), 0, 'with it, nothing');
  });
  await report.section('N3 NEGATIVE CONTROL: the reader without its mode check answers and derives for a LEGACY person', async () => {
    const u = await person();
    const s = await newSession(u);
    await exchange(u, s, 0);
    await q('BEGIN');
    try {
      await rewrite('public.server_read_conversation_episodes_v1(uuid,uuid)', "  IF v_mode NOT IN ('SHADOW', 'ACTIVE') THEN RETURN; END IF;\n", '');
      assert.equal((await read(u, s)).length, 1, 'without the mode check LEGACY behaviour would change');
    } finally { await q('ROLLBACK'); }
    assert.deepEqual(await read(u, s), []);
    assert.equal(await count('session_id = $1', [s]), 0);
  });
  await report.section('N4 NEGATIVE CONTROL: 0237 without 0240\'s two edits ends a voice conversation\'s erasure with its episodes standing', async () => {
    const u = await readablePerson();
    const s = await voiceConversation(u);
    assert.equal(await suppress(u, [s]), 'SUPPRESSED');
    const run = await runOf(u, s);
    await q('BEGIN');
    try {
      await rewrite('cognition_private.erasure_step_v1(cognition_private.erasure_runs,integer)',
        "    n := n + cognition_private.erase_where_v1('cognition_private.conversation_episodes',\n               format('session_id = ANY (%L::uuid[])', cognition_private.erasure_episode_sessions_v1(r)));\n", '');
      await rewrite('cognition_private.erasure_remaining_v1(cognition_private.erasure_runs)',
        '\n      OR EXISTS (SELECT 1 FROM cognition_private.conversation_episodes x\n                  WHERE x.session_id = ANY (cognition_private.erasure_episode_sessions_v1(p_run.id)))', '');
      // DECLARED RE-ANCHOR (0246): the control stays on the voice-held path it was written for - 0246's reach removed too.
      if (await replayErasure0246Applied(rows)) await rewrite('cognition_private.erasure_step_v1(cognition_private.erasure_runs,integer)', REACH_CALL_0246, REACH_OFF_0246);
      const [r] = await server('SELECT * FROM public.server_erase_cognitive_run_v1($1, 64)', [run]);
      assert.equal(r.outcome, 'BLOCKED', 'without the edits the run finishes');
      assert.equal(await count('session_id = $1', [s]), 3, 'and the deleted conversation\'s episodes would remain');
    } finally { await q('ROLLBACK'); }
    assert.equal((await toEnd(run)).outcome, voiceDeletionEnd0246(await replayErasure0246Applied(rows)).outcome);
    assert.equal(await count('session_id = $1', [s]), 0, 'with the edits they are erased');
  });
  await report.section('N5 NEGATIVE CONTROL: the rule without the call boundary puts the call\'s turns into the written run', async () => {
    const u = await person();
    const s = await newSession(u);
    await exchange(u, s, 0);
    await call(u, s, { startMs: MIN, endMs: 3 * MIN, turnsAt: [2 * MIN, 2 * MIN + 3000] });
    assert.deepEqual((await pure(u, s)).map((e) => [e.episode_kind, e.turn_count]), [['MESSAGE_RUN', 2], ['CALL', 2]]);
    await q('BEGIN');
    try {
      await rewrite(RULE, '       AND NOT EXISTS (SELECT 1 FROM public.conversation_call_turns ct WHERE ct.turn_id = t.id)),', '),');
      await rewrite(RULE, 'false AS voice_note FROM calls c\n    UNION ALL\n', 'false AS voice_note FROM calls c WHERE false\n    UNION ALL\n');
      assert.deepEqual((await pure(u, s)).map((e) => [e.episode_kind, e.turn_count]), [['MESSAGE_RUN', 4]], 'weakened: the call is lost in the run');
    } finally { await q('ROLLBACK'); }
  });
}

// ----------------------------------------------------------------------------------------------------- erasure, cleanup
async function erase(label = 'A1') {
  for (const u of committedUsers.splice(0)) {
    const [del] = await rows(`INSERT INTO personal_data_private.account_deletions (user_id, command_id, status, requested_at, final_at)
        VALUES ($1, gen_random_uuid(), 'SCHEDULED', clock_timestamp() - interval '8 days', clock_timestamp() - interval '1 day') RETURNING id`, [u]);
    const [{ outcome }] = await server('SELECT public.server_erase_account_v1($1) AS outcome', [del.id]);
    assert.equal(outcome, 'ERASED', `${label}: the account is erased`);
    assert.equal(await count('user_id = $1', [u]), 0, `${label}: episodes erased with the account`);
    await q('BEGIN');
    await q("SET LOCAL session_replication_role = 'replica'");
    await q('DELETE FROM personal_data_private.account_deletions WHERE user_id = $1', [u]);
    await q('DELETE FROM auth.users WHERE id = $1', [u]);
    await q('COMMIT');
  }
}
async function removeText() {
  if (!textInstalled) return;
  await q('BEGIN');
  await q("SET LOCAL session_replication_role = 'replica'");
  await q('DELETE FROM cognition_private.consent_texts WHERE version = $1', [TEXT_VERSION]);
  await q('COMMIT');
  textInstalled = false;
}

runVerifier('0240', async (setStage) => {
  await a.connect(); await b.connect(); await c.connect();
  for (const client of [a, b, c]) {
    pids.set(client, (await client.query('SELECT pg_backend_pid() p')).rows[0].p);
    await client.query("SET lock_timeout = '20s'");
    await client.query("SET statement_timeout = '120s'");
  }
  await b.query('SET ROLE service_role');
  const report = createScenarioReport('0240', {
    query: q,
    restore: async () => {
      await q('ROLLBACK').catch(() => undefined); await q('RESET ROLE').catch(() => undefined);
      await b.query('ROLLBACK').catch(() => undefined); await b.query('SET ROLE service_role').catch(() => undefined);
      await c.query('ROLLBACK').catch(() => undefined); await c.query('RESET ROLE').catch(() => undefined);
    },
  });
  setStage('catalogue'); await catalogue(report);
  setStage('rules'); await rules(report);
  setStage('legacy'); await legacy(report);
  setStage('fences'); await fences(report);
  setStage('coexistence'); await coexistence(report);
  setStage('controls'); await controls(report);
  setStage('erasure');
  await report.section('A1 the account erasure removes every episode with the account; nothing remains', async () => {
    const before = Number((await one('SELECT count(*) n FROM cognition_private.conversation_episodes WHERE user_id = ANY ($1)', [committedUsers])).n);
    assert.ok(before > 0, 'the run left episodes to erase');
    await erase();
    await removeText();
    assert.equal(Number((await one('SELECT count(*) n FROM cognition_private.conversation_episodes')).n), 0, 'the run leaves nothing behind');
    assert.equal((await one('SELECT silence_ms FROM cognition_private.episode_policy')).silence_ms, SILENCE, 'the default silence is back');
  });
  report.print();
  report.assertAllPassed();
}, async () => {
  try { await q('ROLLBACK').catch(() => undefined); await c.query('ROLLBACK').catch(() => undefined); await restoreSilence().catch(() => undefined); await erase('cleanup'); await removeText(); } finally {
    await a.end().catch(() => undefined); await b.end().catch(() => undefined); await c.end().catch(() => undefined);
  }
});
