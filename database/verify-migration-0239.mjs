// Real-PostgreSQL verifier for migration 0239 (INTEL-SEMANTIC-REVIEW-01, ARC 1 stage 1, WP1.4: hearing confidence per
// conversation unit, data only). Synthetic data only: no provider is called and no text of any real conversation exists
// in this file or in the conformance fixtures it reads.
//
//   C0  catalogue: both tables default-deny, postgres-owned, no role privilege, registered ACCOUNT_CASCADE, cascading from
//       the account and from their parent (unit; turn; recording); the append-only guard, the evidence-form write fence
//       (BEFORE INSERT on both tables) and the unit commit trigger (AFTER INSERT, USER voice units only); the record and
//       read functions service_role's only; no application role executes a cognition_private internal; 0236's knowledge
//       write fence still guards exactly its 32 relations (0238's two tables set aside); 0237's live erasure carries
//       0238's and 0239's declared edits; the band and uncertain-token columns are untouched
//   F1  UNIT_HEARING_V1 conformance: every shared fixture case (apps/api/src/voice/asr-confidence/unit-hearing.fixtures.json)
//       recorded through the database gives the TypeScript twin's summary exactly - Voice Note cases map-first (the note's
//       transcript, then its units), call cases units-first (the units, then the call turn's map)
//   P1  a real producer: a voice-sourced turn's units committed by the exchange chain (server_commit_finalized_exchange_v1)
//       after the note's map: the unit's summary is written in the unit's own commit
//   M1  the map is bound to its text: another text's map is TEXT_MISMATCH; a malformed map is refused (22023) before
//       anything is read; a second identical record is ALREADY_RECORDED, a different one CONFLICT; a unit whose digest is
//       not the map's gets no summary; a text turn, an ASSISTANT unit and an unknown source get nothing
//   R1  RACE unit-first: the map's record waits for the unit's committing transaction, then summarises it
//   R2  RACE map-first: the unit's commit waits for the map's transaction, then finds the map
//   S1  the write fence, command-first: in a deleted (suppressed) conversation the map is DISCARDED_SUPPRESSED and a unit
//       committed there carries no summary; the unit itself still commits (evidence)
//   S2  the write fence, writer-first: the suppression waits for the open map record, then the conversation's units are
//       never summarised and never read
//   A1  activation modes: LEGACY (no row) and HELD answer nothing; SHADOW and ACTIVE answer the summary
//   A2  the read fence at read time: a paused person's knowledge stays usable (0236) and hearing is still recorded
//       (evidence); a suppressed unit and another person's units are never supplied; after a withdrawal nothing is
//   D1  deletion: the summary leaves with its unit (governed personal erasure) and the map with its turn; both are
//       append-only otherwise (a recording leaves only with the account: E1)
//   X1  a conversation deleted through 0237 (OWNER_DELETION, SESSION): the run ends BLOCKED (VOICE: the voice module holds
//       the units and turns, so nothing cascades) and step 9 has erased every map and summary of that conversation inside
//       0237's gate; another conversation keeps its own; a late map is DISCARDED_SUPPRESSED, a late unit gets no summary
//   X2  a Voice Note its owner deleted (server_delete_voice_recording_v1): its units are no longer supplied (the call's in
//       the same conversation still are), no map is recorded for it (NOT_FOUND), its map is never applied to a later unit;
//       the words-free rows persist until the account erasure
//   X3  the account erasure is complete for that person: every map (the deleted note's included), summary, erasure run
//       and recording leaves with the account
//   N1  NEGATIVE CONTROL: the hearing fence without its conversation check - the barred conversation's map is recorded
//   N2  NEGATIVE CONTROL: the reader without its mode check - a LEGACY person's summary is supplied
//   N3  NEGATIVE CONTROL: the summary without its digest check - another text's map is applied to the unit
//   N4  NEGATIVE CONTROL: 0237 without 0239's two edits - the conversation's erasure finishes with its hearing confidence
//   N5  NEGATIVE CONTROL: the reader without its deleted-note fence - a deleted Voice Note's summaries are supplied
//   E1  the account erasure removes every map and summary with the account; nothing remains
import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import process from 'node:process';
import pg from 'pg';
import { createScenarioReport } from './verifier-scenarios.mjs';
import { runVerifier } from './public-runtime-verifier-support.mjs';
import { REACH_CALL_0249, REACH_OFF_0249, replayErasure0249Applied, voiceDeletionEnd0249 } from './isr-01-0246-anchor.mjs';

const URL_ = process.env.DATABASE_URL;
const a = new pg.Client({ connectionString: URL_ });
const b = new pg.Client({ connectionString: URL_ });
const c = new pg.Client({ connectionString: URL_ });
const d = new pg.Client({ connectionString: URL_ }); // the waiting side of a race, watched from `a`
const q = (sql, v = []) => a.query(sql, v);
const rows = async (sql, v = []) => (await a.query(sql, v)).rows;
const one = async (sql, v = []) => (await rows(sql, v))[0];
const committedUsers = [];
const TEXT_VERSION = 'COGNITIVE_ANALYSIS_V9239';
let textInstalled = false;
const sha256 = (text) => createHash('sha256').update(text, 'utf8').digest('hex');
const cp = (text) => Array.from(text).length;
const FIXTURES = JSON.parse(readFileSync(new URL('../apps/api/src/voice/asr-confidence/unit-hearing.fixtures.json', import.meta.url), 'utf8'));
const TABLES = ['cognition_private.heard_word_maps', 'cognition_private.unit_hearing_confidences'];

// ------------------------------------------------------------------------------------------------------ the session helpers
async function server(sql, v = [], client = a) {
  await client.query('SET ROLE service_role');
  try { return (await client.query(sql, v)).rows; } finally { await client.query('RESET ROLE').catch(() => undefined); }
}
const command = (fn, u, extra = []) => b.query(`SELECT * FROM public.${fn}($1, $2${extra.map((_, i) => `, $${i + 3}`).join('')})`, [u, randomUUID(), ...extra]);
const suppress = async (u, kind, ids) => (await command('server_suppress_cognitive_subjects_v1', u, [kind, ids])).rows[0].outcome;
const setMode = async (u, mode) => (await one("SELECT outcome FROM cognition_private.operator_set_activation_mode_v1($1, 'INTERPRETATION', $2, 'VERIFY_0239')", [u, mode])).outcome;
const pids = new Map();
async function waitsOnLock(client) {
  const pid = pids.get(client);
  for (let i = 0; i < 80; i += 1) {
    await new Promise((r) => setTimeout(r, 100));
    if ((await one('SELECT wait_event_type = \'Lock\' w FROM pg_stat_activity WHERE pid = $1', [pid]))?.w === true) return true;
  }
  return false;
}
/** server_record_heard_word_map_v1 on a connection (default a), as service_role. */
async function record(u, kind, source, map, client = a) {
  const [r] = await server('SELECT * FROM public.server_record_heard_word_map_v1($1, $2, $3, $4::jsonb)', [u, kind, source, JSON.stringify(map)], client);
  return r;
}
const readHearing = async (u, ids) => server('SELECT * FROM public.server_read_unit_hearing_v1($1, $2)', [u, ids]);
const summaryOf = (unitId) => one('SELECT * FROM cognition_private.unit_hearing_confidences WHERE unit_id = $1', [unitId]);
const asSummary = (r) => (r ? {
  wordCount: r.word_count, scoredWordCount: r.scored_word_count, minConfidence: r.min_confidence, doubtfulCount: r.doubtful_count,
  highImpactDoubtfulCount: r.high_impact_doubtful_count, boundaryWordCount: r.boundary_word_count, doubtfulStarts: r.doubtful_starts,
  doubtfulEnds: r.doubtful_ends, doubtfulConfidences: r.doubtful_confidences, doubtfulHighImpact: r.doubtful_high_impact,
} : null);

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
/** Written around the triggers (session_replication_role = replica), as the voice paths would have left them. */
async function replica(work) {
  await q('BEGIN');
  await q("SET LOCAL session_replication_role = 'replica'");
  try { await work(); await q('COMMIT'); } catch (e) { await q('ROLLBACK'); throw e; }
}
/** A Voice Note recording and its transcription row holding `text` (READY), optionally committed to a USER turn. */
async function voiceNote(u, s, text, { committed = true } = {}) {
  const recording = randomUUID();
  const turn = committed ? randomUUID() : null;
  await replica(async () => {
    await q(`INSERT INTO voice_private.recordings (id, user_id, session_id, recording_kind, begin_command_id, accepted_at, retention_expires_at, recording_state)
             VALUES ($1, $2, $3, 'VOICE_NOTE', gen_random_uuid(), now(), now() + interval '30 days', 'STORED')`, [recording, u, s]);
    if (turn) {
      await q("INSERT INTO public.conversation_turns (id, session_id, user_id, role, status, content) VALUES ($1, $2, $3, 'USER', 'COMPLETED', $4)", [turn, s, u, text]);
      await q(`INSERT INTO public.conversation_turn_voice_sources (turn_id, user_id, session_id, source_role, source_modality, transcript_origin, asr_confidence_band,
                 recording_id, anchor_start_ms, anchor_end_ms) VALUES ($1, $2, $3, 'USER', 'VOICE_NOTE', 'MACHINE_ASR', 'MEDIUM', $4, 0, 1000)`, [turn, u, s, recording]);
    }
    await q(`INSERT INTO voice_private.note_transcriptions (recording_id, user_id, session_id, state, transcript_text, transcript_sha256, asr_confidence_band, committed_turn_id)
             VALUES ($1, $2, $3, $4, $5, $6, 'MEDIUM', $7)`, [recording, u, s, turn ? 'COMMITTED' : 'READY', turn ? null : text, sha256(text), turn]);
  });
  return { recording, turn, text };
}
/** A committed USER call turn holding `text`, with its LIVE_CALL_SPEECH voice source. */
async function callTurn(u, s, text) {
  const [recording, turn] = [randomUUID(), randomUUID()];
  await replica(async () => {
    await q(`INSERT INTO voice_private.recordings (id, user_id, session_id, recording_kind, call_id, started_at, retention_expires_at, recording_state, sealed_by)
             VALUES ($1, $2, $3, 'LIVE_CALL', gen_random_uuid(), now(), now() + interval '30 days', 'STORED', 'WRITER')`,
    [recording, u, s]);
    await q("INSERT INTO public.conversation_turns (id, session_id, user_id, role, status, content) VALUES ($1, $2, $3, 'USER', 'COMPLETED', $4)", [turn, s, u, text]);
    await q(`INSERT INTO public.conversation_turn_voice_sources (turn_id, user_id, session_id, source_role, source_modality, transcript_origin, asr_confidence_band,
               recording_id, anchor_start_ms, anchor_end_ms) VALUES ($1, $2, $3, 'USER', 'LIVE_CALL_SPEECH', 'MACHINE_ASR', 'MEDIUM', $4, 0, 1000)`, [turn, u, s, recording]);
  });
  return { recording, turn, text };
}
/** A plain text turn (no voice source). */
async function textTurn(u, s, text) {
  const turn = randomUUID();
  await replica(() => q("INSERT INTO public.conversation_turns (id, session_id, user_id, role, status, content) VALUES ($1, $2, $3, 'USER', 'COMPLETED', $4)", [turn, s, u, text]));
  return { turn, text };
}
/**
 * Units of one turn written as the owner (the 0210 fixture), in NORMAL mode so every unit trigger fires: `spans` are
 * code-point [start, end) of the turn's text; the digest is the turn content's unless `digestOf` names another text.
 */
async function cut(u, s, turn, text, spans, { modality, role = 'USER', digestOf = text, client = a } = {}) {
  const query = (sql, v) => client.query(sql, v);
  let sp = Number((await query(`SELECT greatest(coalesce((SELECT current_sp FROM public.session_semantic_clocks WHERE session_id = $1), 0),
                                         coalesce((SELECT max(session_position) FROM public.conversation_units WHERE session_id = $1), 0)) AS sp`, [s])).rows[0].sp);
  const base = Number((await query('SELECT coalesce(max(ordinal_within_turn) + 1, 0) AS o FROM public.conversation_units WHERE source_turn_id = $1', [turn])).rows[0].o);
  const batch = randomUUID();
  await query(`INSERT INTO public.conversation_unit_commit_batches (id, user_id, session_id, source_turn_id, canonical_fingerprint, source_content_sha256,
             unit_count, evaluator_version, policy_version, segmentation_provider, segmentation_model, segmentation_prompt_version)
           VALUES ($1, $2, $3, $4, sha256($5::bytea), sha256(convert_to($7, 'UTF8')), $6, 'v1', 'v1', 'PROBE', 'probe', 'v1')`,
  [batch, u, s, turn, Buffer.from(`${s}:${turn}:${batch}`), spans.length, digestOf]);
  const ids = [];
  for (const [i, [start, end]] of spans.entries()) {
    const id = randomUUID();
    sp += 1;
    await query(`INSERT INTO public.conversation_units (id, user_id, session_id, source_turn_id, commit_batch_id, source_role, speaker_state, source_modality,
               ordinal_within_turn, source_span_start, source_span_end, committed_text, source_content_sha256, session_position)
             VALUES ($1, $2, $3, $4, $5, $6, 'RESOLVED', $7, $8, $9, $10, $11, sha256(convert_to($12, 'UTF8')), $13)`,
    [id, u, s, turn, batch, role, modality, base + i, start, end, Array.from(text).slice(start, end).join(''), digestOf, sp]);
    ids.push(id);
  }
  await query('UPDATE public.session_semantic_clocks SET current_sp = $2 WHERE session_id = $1', [s, sp]);
  return ids;
}
/** A synthetic map of `text` whose words are the space-separated tokens, with the given confidences. */
function mapOf(text, confidences, { thresholdHigh = 0.85, highImpact } = {}) {
  const starts = []; const ends = [];
  const chars = Array.from(text);
  let i = 0;
  while (i < chars.length) {
    while (i < chars.length && chars[i] === ' ') i += 1;
    if (i >= chars.length) break;
    const start = i;
    while (i < chars.length && chars[i] !== ' ') i += 1;
    starts.push(start); ends.push(i);
  }
  assert.equal(starts.length, confidences.length, 'the fixture names one confidence per word');
  return { textSha256: sha256(text), textLength: chars.length, thresholdHigh, starts, ends, confidences, highImpact: highImpact ?? confidences.map(() => false) };
}
const T1 = 'أنا مش رايح الشغل بكرة';
const T1_MAP = () => mapOf(T1, [0.98, 0.6, 0.9, null, 0.7], { highImpact: [false, true, false, false, true] });

// ------------------------------------------------------------------------------------------------------------- C0
async function catalogue(report) {
  await report.section('C0 catalogue: default-deny, registered, cascading, fenced, append-only; the functions service_role\'s only', async () => {
    for (const t of TABLES) {
      const [schema, name] = t.split('.');
      const r = await one(`SELECT c.relrowsecurity rls, pg_get_userbyid(c.relowner) owner FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
                            WHERE n.nspname = $1 AND c.relname = $2`, [schema, name]);
      assert.deepEqual(r, { rls: true, owner: 'postgres' }, `${t}: RLS on, postgres-owned`);
      for (const role of ['anon', 'authenticated', 'service_role']) {
        assert.equal((await one('SELECT has_table_privilege($1, $2, \'SELECT,INSERT,UPDATE,DELETE\') p', [role, t])).p, false, `${t}: no ${role} privilege`);
      }
      assert.equal((await one('SELECT coverage FROM account_erasure_private.coverage_registry WHERE relation = $1', [t]))?.coverage, 'ACCOUNT_CASCADE', `${t} registered`);
      const fence = await rows(`SELECT tgname FROM pg_trigger WHERE tgrelid = $1::regclass AND NOT tgisinternal AND tgenabled = 'O'
                                  AND tgfoid = 'cognition_private.hearing_write_fence_v1()'::regprocedure AND (tgtype & 2) = 2 AND (tgtype & 4) = 4 AND (tgtype & 1) = 1`, [t]);
      assert.equal(fence.length, 1, `${t}: the hearing fence is BEFORE INSERT FOR EACH ROW`);
      const guard = await rows(`SELECT tgname FROM pg_trigger WHERE tgrelid = $1::regclass AND NOT tgisinternal AND tgenabled = 'O'
                                  AND tgfoid = 'cognition_private.guard_hearing_record_v1()'::regprocedure AND (tgtype & 8) = 8 AND (tgtype & 16) = 16`, [t]);
      assert.equal(guard.length, 1, `${t}: append-only guard on UPDATE and DELETE`);
    }
    const fks = await rows(`SELECT conrelid::regclass::text r, confrelid::regclass::text p, confdeltype d FROM pg_constraint
                             WHERE contype = 'f' AND conrelid = ANY($1::regclass[]) ORDER BY 1, 2`, [TABLES]);
    assert.deepEqual(fks.map((f) => `${f.r}>${f.p}:${f.d}`), [
      'cognition_private.heard_word_maps>conversation_turns:c', 'cognition_private.heard_word_maps>users:c', 'cognition_private.heard_word_maps>voice_private.recordings:c',
      'cognition_private.unit_hearing_confidences>conversation_units:c', 'cognition_private.unit_hearing_confidences>users:c',
    ], 'every row cascades from its parent and from the account');
    const unitTrigger = await one(`SELECT tgname, (tgtype & 2) = 0 AS after, (tgtype & 4) = 4 AS ins, pg_get_triggerdef(oid) def FROM pg_trigger
                                    WHERE tgrelid = 'public.conversation_units'::regclass AND tgfoid = 'cognition_private.unit_hearing_on_commit_v1()'::regprocedure`);
    assert.equal(unitTrigger.tgname, 'conversation_units_unit_hearing_confidence');
    assert.ok(unitTrigger.after && unitTrigger.ins, 'AFTER INSERT');
    assert.match(unitTrigger.def, /source_role = 'USER'::text\) AND \(new\.source_modality = ANY \(ARRAY\['VOICE_NOTE'::text, 'LIVE_CALL_SPEECH'::text\]\)/u, 'USER voice units only');
    assert.doesNotMatch(unitTrigger.tgname, /historical/u, 'not counted as a historical baseline trigger (0072)');
    for (const fn of ['public.server_record_heard_word_map_v1(uuid,text,uuid,jsonb)', 'public.server_read_unit_hearing_v1(uuid,uuid[])']) {
      const p = await one(`SELECT has_function_privilege('service_role', $1, 'EXECUTE') s, has_function_privilege('authenticated', $1, 'EXECUTE') au,
                                  has_function_privilege('anon', $1, 'EXECUTE') an, p.prosecdef d, p.proconfig = ARRAY['search_path=""']::text[] cfg FROM pg_proc p WHERE p.oid = $1::regprocedure`, [fn]);
      assert.deepEqual(p, { s: true, au: false, an: false, d: true, cfg: true }, `${fn}: service_role only, definer, empty search_path`);
    }
    const exposed = await rows(`SELECT r.rolname, p.oid::regprocedure::text f FROM pg_roles r CROSS JOIN pg_proc p
                                 WHERE r.rolname IN ('anon', 'authenticated', 'service_role') AND p.pronamespace = 'cognition_private'::regnamespace
                                   AND has_function_privilege(r.rolname, p.oid, 'EXECUTE')`);
    assert.deepEqual(exposed, [], 'no application role executes a cognition_private internal');
    // 0238 fences its own two evidence tables with 0236's trigger (declared and proven by verify-migration-0238.mjs); 0239
    // adds none to it (its tables carry their own evidence-form fence): every other trigger is still one of 0236's 32.
    assert.equal(Number((await one(`SELECT count(*) n FROM pg_trigger WHERE NOT tgisinternal AND tgfoid = 'cognition_private.knowledge_write_fence_v1()'::regprocedure
        AND tgrelid::regclass::text NOT IN ('cognition_private.evidence_items', 'cognition_private.evidence_references', 'cognition_private.understanding_revisions', 'cognition_private.knowledge_embeddings')`)).n), 32,
      '0236\'s knowledge write fence still guards exactly its 32 relations (0238\'s two set aside)');
    // 0237 coexistence: the live erasure carries 0238's and 0239's declared edits.
    for (const fn of ['cognition_private.erasure_step_v1(cognition_private.erasure_runs,integer)', 'cognition_private.erasure_remaining_v1(cognition_private.erasure_runs)']) {
      const src = (await one('SELECT prosrc s FROM pg_proc WHERE oid = $1::regprocedure', [fn])).s;
      assert.equal(src.split('cognition_private.erasure_hearing_sessions_v1(').length - 1, 2, `${fn}: 0239's edit, once (both tables)`);
      assert.ok(src.includes('cognition_private.erasure_evidence_items_v1('), `${fn}: 0238's edit kept`);
    }
    const noteCols = (await rows(`SELECT column_name FROM information_schema.columns WHERE table_schema = 'voice_private' AND table_name = 'note_transcriptions'
                                   AND column_name IN ('asr_confidence_band', 'uncertain_tokens')`)).map((r) => r.column_name).sort();
    assert.deepEqual(noteCols, ['asr_confidence_band', 'uncertain_tokens'], 'the turn band and uncertain tokens stay where they were');
  });
}

// ------------------------------------------------------------------------------------------------------------- F1
async function conformance(report) {
  for (const k of FIXTURES.cases) {
    await report.section(`F1 UNIT_HEARING_V1 conformance (database = TypeScript twin): ${k.name}`, async () => {
      const u = await person();
      const s = await newSession(u);
      const spans = k.units.map((x) => [x.start, x.end]);
      let ids;
      if (k.name.startsWith('call-')) {
        const t = await callTurn(u, s, k.text);
        ids = await cut(u, s, t.turn, k.text, spans, { modality: 'LIVE_CALL_SPEECH' });
        for (const id of ids) assert.equal(await summaryOf(id), undefined, 'no map yet: no summary');
        assert.deepEqual(await record(u, 'LIVE_CALL_TURN', t.turn, k.map), { outcome: 'RECORDED', units_summarised: ids.length });
      } else {
        const n = await voiceNote(u, s, k.text, { committed: false });
        assert.deepEqual(await record(u, 'VOICE_NOTE', n.recording, k.map), { outcome: 'RECORDED', units_summarised: 0 });
        // The note becomes its turn later (as server_commit_voice_note_turn_v1 does), and its units later still.
        const turn = randomUUID();
        await replica(async () => {
          await q("INSERT INTO public.conversation_turns (id, session_id, user_id, role, status, content) VALUES ($1, $2, $3, 'USER', 'COMPLETED', $4)", [turn, s, u, k.text]);
          await q(`INSERT INTO public.conversation_turn_voice_sources (turn_id, user_id, session_id, source_role, source_modality, transcript_origin, asr_confidence_band,
                     recording_id, anchor_start_ms, anchor_end_ms) VALUES ($1, $2, $3, 'USER', 'VOICE_NOTE', 'MACHINE_ASR', 'MEDIUM', $4, 0, 1000)`, [turn, u, s, n.recording]);
          await q("UPDATE voice_private.note_transcriptions SET state = 'COMMITTED', committed_turn_id = $2, transcript_text = NULL WHERE recording_id = $1", [n.recording, turn]);
        });
        ids = await cut(u, s, turn, k.text, spans, { modality: 'VOICE_NOTE' });
      }
      for (const [i, id] of ids.entries()) {
        const row = await summaryOf(id);
        assert.ok(row, `unit ${i} has its summary`);
        assert.deepEqual(asSummary(row), k.units[i].summary, `unit ${i}: the database's summary is the twin's`);
        assert.equal(row.threshold_high, k.thresholdHigh);
        assert.equal(row.rule_version, 'UNIT_HEARING_V1');
      }
    });
  }
}

// ------------------------------------------------------------------------------------------------------------- P1, M1
const ROUTE = ['FAST', 'RUNTIME_ROUTING_V2_FAST_DEFAULT'];
async function asPerson(u, sql, v = []) {
  await q('SET ROLE authenticated');
  await q("SELECT set_config('request.jwt.claims', $1, false)", [JSON.stringify({ sub: u, role: 'authenticated' })]);
  try { return await rows(sql, v); } finally {
    await q('RESET ROLE').catch(() => undefined);
    await q("SELECT set_config('request.jwt.claims', '', false)").catch(() => undefined);
  }
}
const PROVENANCE = ['cu-anchor-mapper-v1', 'stage-1.2-cu-commitment-v1', 'OPENAI', 'gpt-5-mini', 'cu-segmentation-anchored-v1'];
const FOCUS_PROVENANCE = ['conversational-focus-evaluator-v1', 'stage-1.2-1.3-reference-attention-v1', 'OPENAI', 'gpt-5-mini', 'focus-resolution-anchored-v2', 1];
const THREAD_PROVENANCE = ['thread-establishment-evaluator-v1', 'stage-1.3-thread-establishment-v1', 'OPENAI', 'gpt-5-mini', 'thread-establishment-evidence-path-v1', 1];
const CONTINUITY_PROVENANCE = ['thread-continuity-evaluator-v1', 'stage-1.3-thread-lifecycle-v1', 'OPENAI', 'gpt-5-mini', 'thread-continuity-identity-v1', 1, 'thread-lifecycle-reducer-v1'];
const EXCHANGE_SQL = (() => {
  const jsonb = new Set([6, 7, 8, 9, 10, 13, 14, 15, 16, 17]);
  return `SELECT * FROM public.server_commit_finalized_exchange_v1(${Array.from({ length: 44 }, (_, i) => (jsonb.has(i + 1) ? `$${i + 1}::jsonb` : `$${i + 1}`)).join(',')})`;
})();
function payload(content, unitId) {
  return {
    units: [{ unit_id: unitId, span_start: 0, span_end: cp(content) }],
    bundles: [{ unit_id: unitId, functions: ['FUNCTION_UNRESOLVED'], sequence_position: 'UNMARKED', target_cu_id: null, references: [], claim_attributions: [],
      attention: { kind: 'NO_INDEPENDENT_FOCUS', reason: 'UNRESOLVED_ATTENTION', emerging_focus_id: null, creates_focus: false, grounding_reference_index: null } }],
    threads: [{ unit_id: unitId, decision: 'NO_ESTABLISHMENT', no_establishment_reason: 'NO_INDEPENDENT_FOCUS', emerging_focus_id: null, path: null,
      thread_id: null, home_anchor_id: null, thread_established_event_id: null, evidence: [], explicit_selection_grounding: null, origin_state: 'NONE', origin_thread_ids: [] }],
    lifecycles: [{ unit_id: unitId, outcome: 'NO_THREAD_ACTION', emerging_focus_id: null, thread_id: null, binding_kind: null, focus_binding_id: null,
      identity_evidence: [], prior_identity_evidence: [], candidate_thread_ids: [], lifecycle_transitions: [] }],
    live: [{ unit_id: unitId, effective_kind: 'NONE', effective_ref: null, transition: false, reason_code: null, transition_event_id: null }],
  };
}
async function producers(report) {
  await report.section('P1 a real producer: the exchange chain commits a voice-sourced turn\'s unit, and its summary is written in that commit', async () => {
    const u = await person();
    const s = await newSession(u);
    const content = 'fixture: a written message';
    const [userTurn, assistantTurn, recording] = [randomUUID(), randomUUID(), randomUUID()];
    await asPerson(u, 'SELECT * FROM create_user_conversation_turn($1, $2, $3, $4)', [userTurn, s, content, null]);
    await server('SELECT * FROM claim_conversation_turn($1, $2, $3, $4, $5)', [s, u, userTurn, ...ROUTE]);
    await server('SELECT * FROM finalize_conversation_turn_v2($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)',
      [s, u, userTurn, assistantTurn, 'fixture: a reply', 'ALLOW', randomUUID(), null, null, null]);
    await replica(async () => {
      await q(`INSERT INTO voice_private.recordings (id, user_id, session_id, recording_kind, begin_command_id, accepted_at, retention_expires_at, recording_state)
               VALUES ($1, $2, $3, 'VOICE_NOTE', gen_random_uuid(), now(), now() + interval '30 days', 'STORED')`, [recording, u, s]);
      await q(`INSERT INTO public.conversation_turn_voice_sources (turn_id, user_id, session_id, source_role, source_modality, transcript_origin, asr_confidence_band,
                 recording_id, anchor_start_ms, anchor_end_ms) VALUES ($1, $2, $3, 'USER', 'VOICE_NOTE', 'MACHINE_ASR', 'MEDIUM', $4, 0, 1000)`, [userTurn, u, s, recording]);
      await q(`INSERT INTO voice_private.note_transcriptions (recording_id, user_id, session_id, state, transcript_sha256, asr_confidence_band, committed_turn_id)
               VALUES ($1, $2, $3, 'COMMITTED', $4, 'MEDIUM', $5)`, [recording, u, s, sha256(content), userTurn]);
    });
    const map = { textSha256: sha256(content), textLength: cp(content), thresholdHigh: 0.85, starts: [0, 9, 11, 19], ends: [7, 10, 18, 26],
      confidences: [0.9, 0.5, null, 0.99], highImpact: [false, false, false, false] };
    assert.deepEqual(await record(u, 'VOICE_NOTE', recording, map), { outcome: 'RECORDED', units_summarised: 0 });
    const uu = payload(content, randomUUID());
    const r = payload('fixture: a reply', randomUUID());
    const [clock] = await rows('SELECT (SELECT nullif(current_sp, 0) FROM public.session_semantic_clocks WHERE session_id = $1) AS sp', [s]);
    const [world] = await rows('SELECT COALESCE((SELECT current_version FROM public.conversation_world_thread_identity_clocks WHERE user_id = $1), 0)::text AS v', [u]);
    await server(EXCHANGE_SQL, [null, s, u, userTurn, randomUUID(), JSON.stringify(uu.units), JSON.stringify(uu.bundles), JSON.stringify(uu.threads),
      JSON.stringify(uu.lifecycles), JSON.stringify(uu.live), assistantTurn, randomUUID(), JSON.stringify(r.units), JSON.stringify(r.bundles),
      JSON.stringify(r.threads), JSON.stringify(r.lifecycles), JSON.stringify(r.live), ...PROVENANCE, ...FOCUS_PROVENANCE, ...THREAD_PROVENANCE,
      ...CONTINUITY_PROVENANCE, 'live-focus-reducer-v1', clock.sp, world.v]);
    const units = await rows('SELECT id, source_role, source_modality FROM public.conversation_units WHERE source_turn_id IN ($1, $2) ORDER BY source_role DESC', [userTurn, assistantTurn]);
    assert.deepEqual(units.map((x) => `${x.source_role}:${x.source_modality}`), ['USER:VOICE_NOTE', 'ASSISTANT:TEXT'], 'the producer committed both halves');
    assert.deepEqual(asSummary(await summaryOf(units[0].id)), {
      wordCount: 4, scoredWordCount: 3, minConfidence: 0.5, doubtfulCount: 2, highImpactDoubtfulCount: 0, boundaryWordCount: 0,
      doubtfulStarts: [9, 11], doubtfulEnds: [10, 18], doubtfulConfidences: [0.5, null], doubtfulHighImpact: [false, false],
    });
    assert.equal(await summaryOf(units[1].id), undefined, 'an ASSISTANT unit gets none');
  });

  await report.section('M1 the map is bound to its text and its source; malformed maps are refused; idempotent; never applied across texts', async () => {
    const u = await person();
    const s = await newSession(u);
    const n = await voiceNote(u, s, T1, { committed: false });
    assert.equal((await record(u, 'VOICE_NOTE', n.recording, mapOf('نص آخر تماما', [0.9, 0.9, 0.9]))).outcome, 'TEXT_MISMATCH');
    assert.equal((await record(u, 'VOICE_NOTE', randomUUID(), T1_MAP())).outcome, 'NOT_FOUND');
    const other = await person();
    assert.equal((await record(other, 'VOICE_NOTE', n.recording, T1_MAP())).outcome, 'NOT_FOUND', 'another person\'s note is not found');
    const bad = [
      { ...T1_MAP(), extra: 1 }, { ...T1_MAP(), textSha256: 'XYZ' }, { ...T1_MAP(), thresholdHigh: 0.5 }, { ...T1_MAP(), starts: [0, 4, 7, 13, 30], ends: [3, 6, 12, 17, 31] },
      { ...T1_MAP(), starts: [0, 2, 7, 13, 19] }, { ...T1_MAP(), confidences: [0.9, 1.5, 0.9, 0.9, 0.9] }, { ...T1_MAP(), highImpact: [true, false] },
      { ...T1_MAP(), starts: [], ends: [], confidences: [], highImpact: [] }, { ...T1_MAP(), starts: [0.5, 4, 7, 13, 19] },
    ];
    for (const [i, map] of bad.entries()) {
      await assert.rejects(record(u, 'VOICE_NOTE', n.recording, map), (e) => e.code === '22023', `malformed map ${i} refused`);
    }
    await assert.rejects(record(u, 'CALL', n.recording, T1_MAP()), (e) => e.code === '22023');
    assert.equal(Number((await one('SELECT count(*) n FROM cognition_private.heard_word_maps WHERE user_id = $1', [u])).n), 0, 'nothing recorded by a refusal');
    assert.deepEqual(await record(u, 'VOICE_NOTE', n.recording, T1_MAP()), { outcome: 'RECORDED', units_summarised: 0 });
    assert.deepEqual(await record(u, 'VOICE_NOTE', n.recording, T1_MAP()), { outcome: 'ALREADY_RECORDED', units_summarised: 0 });
    assert.equal((await record(u, 'VOICE_NOTE', n.recording, { ...T1_MAP(), confidences: [0.1, 0.1, 0.1, 0.1, 0.1] })).outcome, 'CONFLICT', 'the first map stands');
    // A call turn: its text and its source.
    const t = await callTurn(u, s, T1);
    assert.equal((await record(u, 'LIVE_CALL_TURN', t.turn, mapOf('كلام مختلف', [0.9, 0.9]))).outcome, 'TEXT_MISMATCH');
    const plain = await textTurn(u, s, T1);
    assert.equal((await record(u, 'LIVE_CALL_TURN', plain.turn, T1_MAP())).outcome, 'NOT_FOUND', 'a text turn has no hearing');
    assert.equal((await record(u, 'LIVE_CALL_TURN', n.recording, T1_MAP())).outcome, 'NOT_FOUND');
    // A unit whose digest is not the map's text never gets the map applied (the turn content changed, say).
    assert.deepEqual(await record(u, 'LIVE_CALL_TURN', t.turn, T1_MAP()), { outcome: 'RECORDED', units_summarised: 0 });
    const [skewed] = await cut(u, s, t.turn, T1, [[0, cp(T1)]], { modality: 'LIVE_CALL_SPEECH', digestOf: `${T1}.` });
    assert.equal(await summaryOf(skewed), undefined, 'another digest: no summary');
    const [exact] = await cut(u, s, t.turn, T1, [[0, cp(T1)]], { modality: 'LIVE_CALL_SPEECH' });
    assert.ok(await summaryOf(exact), 'the same digest: summarised');
    const [assistant] = await cut(u, s, (await callTurn(u, s, T1)).turn, T1, [[0, cp(T1)]], { modality: 'LIVE_CALL_SPEECH', role: 'ASSISTANT' });
    assert.equal(await summaryOf(assistant), undefined, 'an ASSISTANT unit is not the person\'s hearing');
    const [textUnit] = await cut(u, s, plain.turn, T1, [[0, cp(T1)]], { modality: 'TEXT' });
    assert.equal(await summaryOf(textUnit), undefined, 'a TEXT unit has none');
  });
}

// --------------------------------------------------------------------------------------------------------- R1, R2, S1, S2
async function races(report) {
  await report.section('R1 RACE unit-first: the map\'s record waits for the unit\'s commit, then summarises it', async () => {
    const u = await person();
    const s = await newSession(u);
    const t = await callTurn(u, s, T1);
    await c.query('BEGIN');
    const [unit] = await cut(u, s, t.turn, T1, [[0, 6], [6, cp(T1)]], { modality: 'LIVE_CALL_SPEECH', client: c });
    const pending = record(u, 'LIVE_CALL_TURN', t.turn, T1_MAP(), d);
    assert.equal(await waitsOnLock(d), true, 'the map waits for the unit\'s transaction');
    await c.query('COMMIT');
    assert.deepEqual(await pending, { outcome: 'RECORDED', units_summarised: 2 });
    assert.equal((await summaryOf(unit)).doubtful_count, 1);
  });
  await report.section('R2 RACE map-first: the unit\'s commit waits for the map\'s transaction, then finds the map', async () => {
    const u = await person();
    const s = await newSession(u);
    const t = await callTurn(u, s, T1);
    await c.query('BEGIN');
    assert.deepEqual(await record(u, 'LIVE_CALL_TURN', t.turn, T1_MAP(), c), { outcome: 'RECORDED', units_summarised: 0 });
    const pending = cut(u, s, t.turn, T1, [[0, cp(T1)]], { modality: 'LIVE_CALL_SPEECH', client: d });
    assert.equal(await waitsOnLock(d), true, 'the unit waits for the map\'s transaction');
    await c.query('COMMIT');
    const [unit] = await pending;
    assert.deepEqual(asSummary(await summaryOf(unit)), {
      wordCount: 5, scoredWordCount: 4, minConfidence: 0.6, doubtfulCount: 3, highImpactDoubtfulCount: 2, boundaryWordCount: 0,
      doubtfulStarts: [4, 12, 18], doubtfulEnds: [6, 17, 22], doubtfulConfidences: [0.6, null, 0.7], doubtfulHighImpact: [true, false, true],
    });
  });
  await report.section('S1 the write fence, command-first: a deleted conversation\'s map is DISCARDED_SUPPRESSED; its unit commits without a summary', async () => {
    const u = await person();
    const s = await newSession(u);
    const n = await voiceNote(u, s, T1);
    const t = await callTurn(u, s, T1);
    assert.equal(await suppress(u, 'SESSION', [s]), 'SUPPRESSED');
    assert.deepEqual(await record(u, 'VOICE_NOTE', n.recording, T1_MAP()), { outcome: 'DISCARDED_SUPPRESSED', units_summarised: 0 });
    const [unit] = await cut(u, s, t.turn, T1, [[0, cp(T1)]], { modality: 'LIVE_CALL_SPEECH' });
    assert.ok(await one('SELECT 1 FROM public.conversation_units WHERE id = $1', [unit]), 'the unit itself is evidence and commits');
    assert.equal((await record(u, 'LIVE_CALL_TURN', t.turn, T1_MAP())).outcome, 'DISCARDED_SUPPRESSED');
    assert.equal(await summaryOf(unit), undefined);
    assert.equal(Number((await one('SELECT count(*) n FROM cognition_private.heard_word_maps WHERE user_id = $1', [u])).n), 0, 'nothing of the barred conversation');
  });
  await report.section('S2 the write fence, writer-first: the suppression waits for the open record, then nothing of the conversation is summarised or read', async () => {
    const u = await person();
    const s = await newSession(u);
    assert.equal(await setMode(u, 'SHADOW'), 'CHANGED');
    const t = await callTurn(u, s, T1);
    const [first] = await cut(u, s, t.turn, T1, [[0, cp(T1)]], { modality: 'LIVE_CALL_SPEECH' });
    await c.query('BEGIN');
    assert.deepEqual(await record(u, 'LIVE_CALL_TURN', t.turn, T1_MAP(), c), { outcome: 'RECORDED', units_summarised: 1 });
    const suppression = suppress(u, 'SESSION', [s]);
    assert.equal(await waitsOnLock(b), true, 'the suppression waits for the writer');
    await c.query('COMMIT');
    assert.equal(await suppression, 'SUPPRESSED');
    assert.ok(await summaryOf(first), 'committed before the command');
    assert.deepEqual(await readHearing(u, [first]), [], 'but never supplied once the conversation is deleted');
    const [later] = await cut(u, s, t.turn, T1, [[0, cp(T1)]], { modality: 'LIVE_CALL_SPEECH' });
    assert.equal(await summaryOf(later), undefined, 'a later unit of the barred conversation is never summarised');
  });
}

// --------------------------------------------------------------------------------------------------------------- A1, A2
async function reads(report) {
  await report.section('A1 activation modes: LEGACY and HELD answer nothing; SHADOW and ACTIVE answer the summary', async () => {
    const u = await person();
    const s = await newSession(u);
    const t = await callTurn(u, s, T1);
    const [unit] = await cut(u, s, t.turn, T1, [[0, cp(T1)]], { modality: 'LIVE_CALL_SPEECH' });
    await record(u, 'LIVE_CALL_TURN', t.turn, T1_MAP());
    assert.ok(await summaryOf(unit), 'recorded whatever the mode (evidence)');
    assert.deepEqual(await readHearing(u, [unit]), [], 'LEGACY (no row): nothing - today\'s behaviour');
    assert.equal(await setMode(u, 'SHADOW'), 'CHANGED');
    const shadow = await readHearing(u, [unit, randomUUID()]);
    assert.equal(shadow.length, 1);
    assert.equal(shadow[0].interpretation_mode, 'SHADOW');
    assert.deepEqual(asSummary(shadow[0]), asSummary(await summaryOf(unit)));
    assert.equal(await setMode(u, 'ACTIVE'), 'CHANGED');
    assert.equal((await readHearing(u, [unit]))[0].interpretation_mode, 'ACTIVE');
    assert.equal(await setMode(u, 'HELD'), 'CHANGED');
    assert.deepEqual(await readHearing(u, [unit]), [], 'HELD: nothing');
    assert.equal(await setMode(u, 'LEGACY'), 'CHANGED');
    assert.deepEqual(await readHearing(u, [unit]), [], 'back to LEGACY: nothing');
    await assert.rejects(readHearing(u, Array.from({ length: 2001 }, () => randomUUID())), (e) => e.code === '22023');
  });
  await report.section('A2 the read fence at read time: paused (usable, as 0236), a deleted unit, another person, withdrawn', async () => {
    await q("SELECT * FROM cognition_private.install_consent_text_v1($1, 'نص موافقة اصطناعي للاختبار', 'synthetic test consent text')", [TEXT_VERSION]);
    textInstalled = true;
    const u = await person();
    const s = await newSession(u);
    assert.equal((await command('server_grant_cognitive_consent_v1', u, [TEXT_VERSION])).rows[0].outcome, 'GRANTED');
    assert.equal(await setMode(u, 'SHADOW'), 'CHANGED');
    const t = await callTurn(u, s, T1);
    const ids = await cut(u, s, t.turn, T1, [[0, 6], [6, cp(T1)]], { modality: 'LIVE_CALL_SPEECH' });
    await record(u, 'LIVE_CALL_TURN', t.turn, T1_MAP());
    assert.equal((await readHearing(u, ids)).length, 2);
    assert.equal((await command('server_pause_cognitive_analysis_v1', u)).rows[0].outcome, 'PAUSED');
    assert.equal((await readHearing(u, ids)).length, 2, 'paused: knowledge stays usable (0236), only new analysis stops');
    const t2 = await callTurn(u, s, T1);
    const [whilePaused] = await cut(u, s, t2.turn, T1, [[0, cp(T1)]], { modality: 'LIVE_CALL_SPEECH' });
    assert.equal((await record(u, 'LIVE_CALL_TURN', t2.turn, T1_MAP())).outcome, 'RECORDED', 'hearing is evidence: recorded while paused');
    assert.ok(await summaryOf(whilePaused));
    assert.equal((await command('server_resume_cognitive_analysis_v1', u)).rows[0].outcome, 'RESUMED');
    assert.equal((await readHearing(u, [...ids, whilePaused])).length, 3, 'resumed');
    assert.equal(await suppress(u, 'UNIT', [ids[0]]), 'SUPPRESSED');
    assert.deepEqual((await readHearing(u, ids)).map((r) => r.unit_id), [ids[1]], 'a deleted unit is never supplied');
    const other = await person();
    assert.equal(await setMode(other, 'SHADOW'), 'CHANGED');
    assert.deepEqual(await readHearing(other, ids), [], 'another person\'s units are never supplied');
    assert.equal((await command('server_withdraw_cognitive_consent_v1', u)).rows[0].outcome, 'WITHDRAWN');
    assert.deepEqual(await readHearing(u, [...ids, whilePaused]), [], 'withdrawn: nothing is supplied');
    assert.ok(await summaryOf(ids[1]), 'the evidence itself is kept (it leaves with its unit or the account)');
  });
}

// ------------------------------------------------------------------------------------------------------------------- D1
async function deletion(report) {
  await report.section('D1 deletion: the summary leaves with its unit, the map with its turn; append-only otherwise', async () => {
    const u = await person();
    const s = await newSession(u);
    const t = await callTurn(u, s, T1);
    const [unit] = await cut(u, s, t.turn, T1, [[0, cp(T1)]], { modality: 'LIVE_CALL_SPEECH' });
    await record(u, 'LIVE_CALL_TURN', t.turn, T1_MAP());
    for (const [sql, label] of [
      ['UPDATE cognition_private.unit_hearing_confidences SET doubtful_count = 0, doubtful_starts = \'{}\', doubtful_ends = \'{}\', doubtful_confidences = \'{}\', doubtful_high_impact = \'{}\', high_impact_doubtful_count = 0 WHERE unit_id = $1', 'update a summary'],
      ['DELETE FROM cognition_private.unit_hearing_confidences WHERE unit_id = $1', 'delete a summary'],
      ['DELETE FROM cognition_private.heard_word_maps WHERE turn_id = (SELECT source_turn_id FROM public.conversation_units WHERE id = $1)', 'delete a map'],
    ]) {
      await assert.rejects(q(sql, [unit]), (e) => e.code === '55000' && /APPEND_ONLY/u.test(e.message), `${label}: refused, even for the owner`);
    }
    // The governed personal erasure deletes the unit (and the turn): its summary and the turn's map leave with them.
    await q('BEGIN');
    try {
      await q('INSERT INTO personal_data_private.erasure_authorizations (transaction_id, deletion_id) VALUES (txid_current(), $1)', [randomUUID()]);
      await q("SELECT set_config('qandeel.personal_erasure', txid_current()::text, true)");
      await q('DELETE FROM public.conversation_units WHERE id = $1', [unit]);
      assert.equal(await summaryOf(unit), undefined, 'the summary left with its unit');
      await q('DELETE FROM public.conversation_unit_commit_batches WHERE source_turn_id = $1', [t.turn]);
      // The voice source is removed around its own guard (the account erasure's business); the turn's delete cascades.
      await q("SET LOCAL session_replication_role = 'replica'");
      await q('DELETE FROM public.conversation_turn_voice_sources WHERE turn_id = $1', [t.turn]);
      await q("SET LOCAL session_replication_role = 'origin'");
      await q('DELETE FROM public.conversation_turns WHERE id = $1', [t.turn]);
      assert.equal(Number((await one('SELECT count(*) n FROM cognition_private.heard_word_maps WHERE turn_id = $1', [t.turn])).n), 0, 'the map left with its turn');
    } finally { await q('ROLLBACK'); }
    // A recording leaves only through the governed account erasure (0183: an owner's delete and expiry are states), and its
    // map with it (the cascade proven by C0's catalogue and by E1).
  });
}

// ------------------------------------------------------------------------------------------- coexistence with 0237 (X1-X3)
const runOf = async (u, kind, id) => (await one(`SELECT id FROM cognition_private.erasure_runs
    WHERE user_id = $1 AND origin = 'OWNER_DELETION' AND subject_kind = $2 AND subject_id = $3`, [u, kind, id]))?.id;
/** Advances one 0237 run (the job's entry point, as service_role) until it finishes. */
async function toEnd(run) {
  for (let i = 0; i < 20; i += 1) {
    const [r] = await server('SELECT * FROM public.server_erase_cognitive_run_v1($1, 64)', [run]);
    if (!['IN_PROGRESS', 'RETRY'].includes(r.outcome)) return r;
  }
  throw new Error('the erasure run did not finish');
}
const hearingCount = async (where, v) => Number((await one(`SELECT (SELECT count(*) FROM cognition_private.heard_word_maps WHERE ${where})
    + (SELECT count(*) FROM cognition_private.unit_hearing_confidences WHERE ${where}) AS n`, v)).n);
/** A person the reader may answer for: SHADOW attribution and, once a consent text exists, a granted consent. */
async function readablePerson() {
  const u = await person();
  if (textInstalled) assert.equal((await command('server_grant_cognitive_consent_v1', u, [TEXT_VERSION])).rows[0].outcome, 'GRANTED');
  assert.equal(await setMode(u, 'SHADOW'), 'CHANGED');
  return u;
}
/** One voice conversation: a committed Voice Note turn and a call turn, each cut into units and mapped. */
async function voiceConversation(u) {
  const s = await newSession(u);
  const note = await voiceNote(u, s, T1);
  const noteUnits = await cut(u, s, note.turn, T1, [[0, 6], [6, cp(T1)]], { modality: 'VOICE_NOTE' });
  assert.equal((await record(u, 'VOICE_NOTE', note.recording, T1_MAP())).outcome, 'RECORDED');
  const call = await callTurn(u, s, T1);
  const callUnits = await cut(u, s, call.turn, T1, [[0, cp(T1)]], { modality: 'LIVE_CALL_SPEECH' });
  assert.equal((await record(u, 'LIVE_CALL_TURN', call.turn, T1_MAP())).outcome, 'RECORDED');
  return { s, note, call, units: [...noteUnits, ...callUnits] };
}
let coexistencePerson = null;
async function coexistence(report) {
  await report.section('X1 a conversation deleted through 0237: its summaries and hearing maps are erased inside the gate; another conversation keeps its own', async () => {
    const u = await readablePerson();
    coexistencePerson = u;
    const gone = await voiceConversation(u);
    const kept = await voiceConversation(u);
    assert.equal(await hearingCount('session_id = $1', [gone.s]), 5, 'two maps and three summaries before');
    assert.equal((await readHearing(u, gone.units)).length, 3);
    assert.equal(await suppress(u, 'SESSION', [gone.s]), 'SUPPRESSED');
    assert.deepEqual(await readHearing(u, gone.units), [], 'barred at once (the read fence, before any erasure)');
    const run = await runOf(u, 'SESSION', gone.s);
    assert.ok(run, 'the deletion recorded its 0237 run');
    const end = await toEnd(run);
    // A voice conversation's evidence is the voice module's: 0237 keeps the units and turns (BLOCKED, VOICE), so nothing
    // would cascade - step 9 erases the hearing confidence explicitly.
    // DECLARED RE-ANCHOR (ISR-01 s1f, 0246, isr-01-0246-anchor.mjs): with 0246 the conversation's reach erases a voice
    // conversation with no live call (ERASED, §4.4 row 2 / §4.6 s.8); step 9 still erases its hearing confidence first
    // (N4 below keeps the voice-held path and proves it). Every other assertion is unchanged.
    const want = voiceDeletionEnd0249(await replayErasure0249Applied(rows));
    assert.equal(end.outcome, want.outcome);
    assert.deepEqual(end.residue_classes, want.residue);
    assert.equal(Number((await one('SELECT count(*) n FROM public.conversation_units WHERE session_id = $1', [gone.s])).n), 3 * want.stays, 'the units stay (evidence held by the voice module) - or, with 0246, are erased with the conversation');
    assert.equal(await hearingCount('session_id = $1', [gone.s]), 0, 'every map and summary of the deleted conversation is erased');
    assert.equal(await hearingCount('session_id = $1', [kept.s]), 5, 'the other conversation keeps its own');
    assert.equal((await readHearing(u, kept.units)).length, 3);
    assert.equal((await one(`SELECT reason_code FROM cognition_private.decision_records
        WHERE user_id = $1 AND responsibility = 'ERASURE' AND decision_kind = 'OWNER_DELETION' AND subject_ids = ARRAY[$2::uuid]`, [u, gone.s]))?.reason_code,
      want.reason, 'the content-free deletion record');
    // Nothing returns: a late map is refused by the write fence (the conversation's mark stays), a late unit gets no summary.
    // (0246 re-anchor: an ERASED conversation's turn and recording no longer exist - a late map finds nothing, a late unit
    // cannot be committed into it.)
    const lateOutcome = want.stays ? 'DISCARDED_SUPPRESSED' : 'NOT_FOUND';
    assert.equal((await record(u, 'LIVE_CALL_TURN', gone.call.turn, T1_MAP())).outcome, lateOutcome);
    assert.equal((await record(u, 'VOICE_NOTE', gone.note.recording, T1_MAP())).outcome, lateOutcome);
    if (want.stays) {
      const [late] = await cut(u, gone.s, gone.call.turn, T1, [[0, cp(T1)]], { modality: 'LIVE_CALL_SPEECH' });
      assert.equal(await summaryOf(late), undefined);
    } else {
      await assert.rejects(cut(u, gone.s, gone.call.turn, T1, [[0, cp(T1)]], { modality: 'LIVE_CALL_SPEECH' }), (e) => e.code === '23503', 'no unit of an erased conversation');
    }
    assert.equal(await hearingCount('session_id = $1', [gone.s]), 0);
    assert.equal((await toEnd(run)).outcome, 'ALREADY_FINISHED');
  });
  await report.section('X2 a Voice Note its owner deleted: its hearing confidence is no longer readable nor applied, though the rows persist', async () => {
    const u = coexistencePerson;
    const v = await voiceConversation(u);
    const noteUnits = v.units.slice(0, 2);
    const callUnit = v.units[2];
    assert.equal((await readHearing(u, v.units)).length, 3);
    const [del] = await server('SELECT * FROM public.server_delete_voice_recording_v1($1, $2)', [u, v.note.recording]);
    assert.equal(del.outcome, 'DELETED');
    assert.equal((await one('SELECT recording_state FROM voice_private.recordings WHERE id = $1', [v.note.recording])).recording_state, 'DELETED');
    assert.deepEqual((await readHearing(u, v.units)).map((r) => r.unit_id), [callUnit], 'the deleted note\'s units are never supplied; the call\'s still are');
    assert.equal(Number((await one('SELECT count(*) n FROM cognition_private.heard_word_maps WHERE recording_id = $1', [v.note.recording])).n), 1,
      'the words-free map row persists until the account erasure');
    assert.equal(Number((await one('SELECT count(*) n FROM cognition_private.unit_hearing_confidences WHERE unit_id = ANY ($1)', [noteUnits])).n), 2);
    assert.equal((await record(u, 'VOICE_NOTE', v.note.recording, T1_MAP())).outcome, 'NOT_FOUND', 'no map is recorded for a deleted note');
    const [late] = await cut(u, v.s, v.note.turn, T1, [[0, cp(T1)]], { modality: 'VOICE_NOTE' });
    assert.equal(await summaryOf(late), undefined, 'its map is never applied to a later unit');
  });
  await report.section('X3 the account erasure is complete: every map (the deleted note\'s included), summary and erasure run leaves with the account', async () => {
    const u = coexistencePerson;
    assert.ok(await hearingCount('user_id = $1', [u]) > 0);
    await erase('X3', [u]);
    assert.equal(await hearingCount('user_id = $1', [u]), 0);
    assert.equal(Number((await one('SELECT count(*) n FROM cognition_private.erasure_runs WHERE user_id = $1', [u])).n), 0, 'the 0237 run left with the account');
    assert.equal(Number((await one('SELECT count(*) n FROM voice_private.recordings WHERE user_id = $1', [u])).n), 0, 'and the recordings');
  });
}

// ------------------------------------------------------------------------------------------------------- negative controls
async function controls(report) {
  const rewrite = async (fn, from, to) => {
    const body = (await one('SELECT pg_get_functiondef($1::regprocedure) d', [fn])).d;
    assert.equal(body.split(from).length - 1, 1, `${fn}: the control's edit matches once`);
    await q(body.replace(from, () => to));
  };
  await report.section('N1 NEGATIVE CONTROL: the hearing fence without its conversation check records the barred conversation\'s map', async () => {
    const u = await person();
    const s = await newSession(u);
    const t = await callTurn(u, s, T1);
    assert.equal(await suppress(u, 'SESSION', [s]), 'SUPPRESSED');
    await q('BEGIN');
    try {
      await rewrite('cognition_private.hearing_write_fence_v1()', "  IF cognition_private.subject_barred_v1(NEW.user_id, 'SESSION', NEW.session_id) THEN RETURN NULL; END IF;\n", '');
      assert.equal((await record(u, 'LIVE_CALL_TURN', t.turn, T1_MAP())).outcome, 'RECORDED', 'without the check the barred conversation is recorded');
    } finally { await q('ROLLBACK'); }
    assert.equal((await record(u, 'LIVE_CALL_TURN', t.turn, T1_MAP())).outcome, 'DISCARDED_SUPPRESSED');
  });
  await report.section('N2 NEGATIVE CONTROL: the reader without its mode check supplies a LEGACY person\'s summary', async () => {
    const u = await person();
    const s = await newSession(u);
    const t = await callTurn(u, s, T1);
    const [unit] = await cut(u, s, t.turn, T1, [[0, cp(T1)]], { modality: 'LIVE_CALL_SPEECH' });
    await record(u, 'LIVE_CALL_TURN', t.turn, T1_MAP());
    await q('BEGIN');
    try {
      await rewrite('public.server_read_unit_hearing_v1(uuid,uuid[])', "  IF v_mode NOT IN ('SHADOW', 'ACTIVE') THEN RETURN; END IF;\n", '');
      assert.equal((await readHearing(u, [unit])).length, 1, 'without the mode check LEGACY behaviour would change');
    } finally { await q('ROLLBACK'); }
    assert.deepEqual(await readHearing(u, [unit]), []);
  });
  await report.section('N3 NEGATIVE CONTROL: the summary without its digest check applies another text\'s map', async () => {
    const u = await person();
    const s = await newSession(u);
    const t = await callTurn(u, s, T1);
    await record(u, 'LIVE_CALL_TURN', t.turn, T1_MAP());
    await q('BEGIN');
    try {
      await rewrite('cognition_private.summarise_unit_hearing_v1(conversation_units,cognition_private.heard_word_maps)',
        ' OR p_map.text_sha256 <> p_unit.source_content_sha256', '');
      const [skewed] = await cut(u, s, t.turn, T1, [[0, cp(T1)]], { modality: 'LIVE_CALL_SPEECH', digestOf: `${T1}.` });
      assert.ok(await summaryOf(skewed), 'without the digest check a map of another text is applied');
    } finally { await q('ROLLBACK'); }
  });
  await report.section('N4 NEGATIVE CONTROL: 0237 without 0239\'s two edits ends the conversation\'s erasure with its hearing confidence still standing', async () => {
    const u = await readablePerson();
    const v = await voiceConversation(u);
    assert.equal(await suppress(u, 'SESSION', [v.s]), 'SUPPRESSED');
    const run = await runOf(u, 'SESSION', v.s);
    await q('BEGIN');
    try {
      await rewrite('cognition_private.erasure_step_v1(cognition_private.erasure_runs,integer)',
        "    n := n + cognition_private.erase_where_v1('cognition_private.unit_hearing_confidences',\n               format('session_id = ANY (%L::uuid[])', cognition_private.erasure_hearing_sessions_v1(r)))\n           + cognition_private.erase_where_v1('cognition_private.heard_word_maps',\n               format('session_id = ANY (%L::uuid[])', cognition_private.erasure_hearing_sessions_v1(r)));\n", '');
      await rewrite('cognition_private.erasure_remaining_v1(cognition_private.erasure_runs)',
        '\n      OR EXISTS (SELECT 1 FROM cognition_private.unit_hearing_confidences x\n                  WHERE x.session_id = ANY (cognition_private.erasure_hearing_sessions_v1(p_run.id)))\n      OR EXISTS (SELECT 1 FROM cognition_private.heard_word_maps x\n                  WHERE x.session_id = ANY (cognition_private.erasure_hearing_sessions_v1(p_run.id)))', '');
      // DECLARED RE-ANCHOR (0246): the control stays on the voice-held path it was written for - 0246's reach removed too.
      if (await replayErasure0249Applied(rows)) await rewrite('cognition_private.erasure_step_v1(cognition_private.erasure_runs,integer)', REACH_CALL_0249, REACH_OFF_0249);
      const [r] = await server('SELECT * FROM public.server_erase_cognitive_run_v1($1, 64)', [run]);
      assert.equal(r.outcome, 'BLOCKED', 'without the edits the run finishes');
      assert.equal(await hearingCount('session_id = $1', [v.s]), 5, 'and the deleted conversation\'s hearing confidence would remain');
    } finally { await q('ROLLBACK'); }
    assert.equal((await toEnd(run)).outcome, voiceDeletionEnd0249(await replayErasure0249Applied(rows)).outcome);
    assert.equal(await hearingCount('session_id = $1', [v.s]), 0, 'with the edits it is erased');
  });
  await report.section('N5 NEGATIVE CONTROL: the reader without its deleted-note fence supplies a deleted Voice Note\'s summaries', async () => {
    const u = await readablePerson();
    const v = await voiceConversation(u);
    assert.equal((await server('SELECT * FROM public.server_delete_voice_recording_v1($1, $2)', [u, v.note.recording]))[0].outcome, 'DELETED');
    await q('BEGIN');
    try {
      await rewrite('public.server_read_unit_hearing_v1(uuid,uuid[])',
        "                          AND cognition_private.heard_recording_gone_v1(vs.recording_id))", "                          AND false)");
      assert.equal((await readHearing(u, v.units)).length, 3, 'without the fence the deleted note\'s units would be supplied');
    } finally { await q('ROLLBACK'); }
    assert.equal((await readHearing(u, v.units)).length, 1);
  });
}

// ----------------------------------------------------------------------------------------------------- erasure, cleanup
async function erase(label = 'E1', only = null) {
  const users = only ?? committedUsers.splice(0);
  if (only) for (const u of only) committedUsers.splice(committedUsers.indexOf(u), 1);
  for (const u of users) {
    const [del] = await rows(`INSERT INTO personal_data_private.account_deletions (user_id, command_id, status, requested_at, final_at)
        VALUES ($1, gen_random_uuid(), 'SCHEDULED', clock_timestamp() - interval '8 days', clock_timestamp() - interval '1 day') RETURNING id`, [u]);
    const [{ outcome }] = await server('SELECT public.server_erase_account_v1($1) AS outcome', [del.id]);
    assert.equal(outcome, 'ERASED', `${label}: the account is erased`);
    const [{ n }] = await rows(`SELECT (SELECT count(*) FROM cognition_private.heard_word_maps WHERE user_id = $1)
      + (SELECT count(*) FROM cognition_private.unit_hearing_confidences WHERE user_id = $1) AS n`, [u]);
    assert.equal(Number(n), 0, `${label}: maps and summaries erased with the account`);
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

runVerifier('0239', async (setStage) => {
  await a.connect(); await b.connect(); await c.connect(); await d.connect();
  for (const client of [a, b, c, d]) {
    pids.set(client, (await client.query('SELECT pg_backend_pid() p')).rows[0].p);
    await client.query("SET lock_timeout = '20s'");
    await client.query("SET statement_timeout = '120s'");
  }
  await b.query('SET ROLE service_role');
  const report = createScenarioReport('0239', {
    query: q,
    restore: async () => {
      await q('ROLLBACK').catch(() => undefined); await q('RESET ROLE').catch(() => undefined);
      await c.query('ROLLBACK').catch(() => undefined); await c.query('RESET ROLE').catch(() => undefined);
      await d.query('ROLLBACK').catch(() => undefined);
    },
  });
  setStage('catalogue'); await catalogue(report);
  setStage('conformance'); await conformance(report);
  setStage('producers'); await producers(report);
  setStage('races'); await races(report);
  setStage('reads'); await reads(report);
  setStage('deletion'); await deletion(report);
  setStage('coexistence'); await coexistence(report);
  setStage('controls'); await controls(report);
  setStage('erasure');
  await report.section('E1 the account erasure removes every map and summary with the account; nothing remains', async () => {
    await erase();
    await removeText();
    const [{ residue }] = await rows('SELECT (SELECT count(*) FROM cognition_private.heard_word_maps) + (SELECT count(*) FROM cognition_private.unit_hearing_confidences) AS residue');
    assert.equal(Number(residue), 0, 'the run leaves nothing behind');
  });
  report.print();
  report.assertAllPassed();
}, async () => {
  try { await q('ROLLBACK').catch(() => undefined); await c.query('ROLLBACK').catch(() => undefined); await erase('cleanup'); await removeText(); } finally {
    await a.end().catch(() => undefined); await b.end().catch(() => undefined); await c.end().catch(() => undefined);
    await d.end().catch(() => undefined);
  }
});
