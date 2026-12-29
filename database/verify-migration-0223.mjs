// CROSS-TOPIC-KNOWLEDGE-LINKS-01 (QAN-BL-INTEL-13): the personal capture acts in the person's source-event order -
// verification of migration 0223 on a real PostgreSQL (the whole chain applied). Synthetic data only: no provider is called
// and no text of any real conversation exists in this file. Every scenario runs inside one transaction that is rolled back.
//
//   O0  catalogue: the four internals (memory_source_origin_v1, memory_origin_precedes_turn_v1 and the two result validators)
//       owner postgres, invoker rights, empty search_path, executed by no role and never PUBLIC; the capture v4 and the read
//       v2 keep 0186's owner, SECURITY DEFINER, search_path, volatility and the server channel only; the effect CHECK admits
//       the two skipped shapes beside every earlier one
//   O1  the text: each replaced statement is 0186's with EXACTLY the declared edits (ctkl-01-0223-substitutions.mjs), in the
//       migration and live; the pre-guard's two md5 pins are 0186's bodies; 0223's own deploy guard, re-run on the live
//       catalogue, passes; the rule has exactly its two callers; the acquisition-time guard survives only in the unused
//       capture v2 (residue, reported)
//   O2  THE BACKLOG ORDER: an earlier message's Memories acquired AFTER the later message's turn was written (the S1 defect)
//       are offered to the later capture AND changed by it - forget, correct, ended, typed confirmation (of a voice-note
//       Memory) and restate all apply; the result is 0186's exact shape (nothing skipped, no skippedOperations key)
//   O3  THE READ EQUALS THE WRITE SET, origin by origin: execution-turn, command-turn (attributed and the unattributed
//       CORRECTED successor), and the acquisition-time fallback, with the strict tie rule for both turn and fallback
//       origins; a Memory whose origin is LATER than the turn is neither shown nor changed (even though acquired earlier)
//   O4  SKIPPED OPERATIONS ARE VISIBLE: UNDERSTANDING_RECORDED + skippedOperations; NO_UNDERSTANDING_RECORDED with
//       {"skippedOperations": n} (a later origin; a command turn); the CHECK refuses every malformed count or shape
//   O5  isolation: another person's Memory never precedes this person's turn and never reaches their read; the internals
//       are refused to service_role, authenticated and anon
//   O6  the fallback census: the ACQUISITION_TIME origins on this database outside this verifier's own fixtures, counted
//   N1  NEGATIVE CONTROL: the 0186 acquisition-time comparison re-installed into the capture - O2's backlog correction is
//       LOST (and, unlike 0186, the loss is now visible as skippedOperations)
//   N2  NEGATIVE CONTROL: the read's source-order filter removed - O3's read is no longer the write set
import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import process from 'node:process';
import { createPersonalReplayRuntime, runVerifier } from './replay-personal-verifier-support.mjs';
import { createScenarioReport } from './verifier-scenarios.mjs';
import { extractStatement } from './voice-foundation-0183-substitutions.mjs';
import { before0321 } from './pmc-0321-anchor.mjs'; // (0321, declared: a correction made on the screen counts by its own time)
import {
  ACQUISITION_TIME_GUARD, MIGRATION_0223, READ_SOURCE_ORDER_GUARD, SOURCE_ORDER_GUARD, SUBSTITUTIONS_0223, originStatement,
  substitutedStatement0223,
} from './ctkl-01-0223-substitutions.mjs';

const evidence = {};
const rt = createPersonalReplayRuntime(process.env.DATABASE_URL);
const { q, rows, asRole } = rt;
const owner = () => asRole('postgres');
const rejected = (operation, codes, message) => rt.rejected(operation, codes, message);
const normalize = (text) => text.replace(/\r\n/gu, '\n');
const M0223 = normalize(readFileSync(new URL(`./migrations/${MIGRATION_0223}`, import.meta.url), 'utf8'));

const CAPTURE = 'public.complete_post_response_personal_capture_v4(uuid,uuid[],text[],text[],double precision[],timestamp with time zone[],text[],text[],text[],text[],text[],uuid[],text[],text[],uuid[],text[],uuid[],uuid[],uuid[],uuid[],uuid[],text[],text[],double precision[],text[],text[],uuid[])';
const KNOWN = 'public.background_known_memories_v2(uuid,integer)';
const ORIGIN = 'public.memory_source_origin_v1(uuid,uuid)';
const PRECEDES = 'public.memory_origin_precedes_turn_v1(uuid,uuid,uuid,timestamp with time zone)';
const VALID_V4 = 'public.post_response_personal_capture_result_valid_v4(jsonb)';
const SKIPPED_VALID = 'public.post_response_personal_capture_skipped_result_valid_v1(jsonb)';
const INTERNALS = [ORIGIN, PRECEDES, VALID_V4, SKIPPED_VALID];

// ------------------------------------------------------------------ helpers (the 0186 / 0173 verifiers' fixtures)
async function server(sql, values = []) {
  await asRole('service_role');
  const result = await rows(sql, values);
  await owner();
  return result;
}
const one = async (sql, values = []) => (await server(sql, values))[0];
const sha256 = (value) => createHash('sha256').update(value, 'utf8').digest('hex');
let tick = 0;
// Strictly increasing instants three days in the past: the person's source-event order. Every Memory a writer creates in
// this transaction is acquired at the transaction's start - AFTER every one of these turns, which is the backlog condition.
const nextInstant = () => new Date(Date.now() - 3 * 86_400_000 + 1000 * tick++).toISOString();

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
async function turn(user, session, { status = 'COMPLETED', content = 'رسالة عادية', at = nextInstant(), id = randomUUID() } = {}) {
  await owner();
  await q(`INSERT INTO public.conversation_turns (id, session_id, user_id, role, status, content, processing_path, routing_reason, created_at, updated_at, completed_at)
           VALUES ($1, $2, $3, 'USER', $4, $5, 'FAST', 'RUNTIME_ROUTING_V2_FAST_DEFAULT', $6, $6, CASE WHEN $4 = 'COMPLETED' THEN $6::timestamptz END)`,
  [id, session, user, status, content, at]);
  const [r] = await rows('SELECT id, created_at FROM public.conversation_turns WHERE id = $1', [id]);
  return r;
}
/** A HIGH voice-note turn (0186): its USER voice source and its committed transcription, the recording STORED. */
async function voiceTurn(user, session, content) {
  const recording = randomUUID();
  await owner();
  await q(`WITH n AS (SELECT clock_timestamp() AS t)
           INSERT INTO voice_private.recordings (id, user_id, session_id, recording_kind, begin_command_id, accepted_at, retention_expires_at, recording_state)
           SELECT $1, $2, $3, 'VOICE_NOTE', $4, n.t, n.t + interval '30 days', 'STORED' FROM n`, [recording, user, session, randomUUID()]);
  await q(`INSERT INTO voice_private.recording_objects (recording_id, track, segment_index, storage_key, object_state, content_type, byte_size, upload_deadline, stored_at)
           VALUES ($1, 'NOTE', 0, $2, 'STORED', 'audio/mp4', 2048, clock_timestamp(), clock_timestamp())`, [recording, `voice-note/${randomUUID()}`]);
  const t = await turn(user, session, { content });
  await q(`INSERT INTO public.conversation_turn_voice_sources (turn_id, user_id, session_id, source_role, source_modality, transcript_origin,
             asr_confidence_band, recording_id, anchor_start_ms, anchor_end_ms) VALUES ($1, $2, $3, 'USER', 'VOICE_NOTE', 'MACHINE_ASR', 'HIGH', $4, 0, 4200)`,
  [t.id, user, session, recording]);
  await q(`INSERT INTO voice_private.note_transcriptions (recording_id, user_id, session_id, state, attempts_auto, attempts_total, duration_ms,
             transcript_sha256, asr_confidence_band, uncertain_tokens, committed_turn_id)
           VALUES ($1, $2, $3, 'COMMITTED', 1, 1, 4200, $4, 'HIGH', '{}'::text[], $5)`, [recording, user, session, sha256(content), t.id]);
  return t;
}
/** A RUNNING execution of the turn with its capture effect CLAIMED (the 0186 verifier's fixture). */
async function captureExecution(user, session, turnId) {
  const id = randomUUID();
  await owner();
  await q(`INSERT INTO public.post_response_intelligence_executions (id, event_id, user_id, session_id, source_turn_id, event_version, processing_path,
             safety_disposition, state, current_stage) VALUES ($1, $2, $3, $4, $5, '2.0', 'FAST', 'ALLOW', 'RUNNING', 'VERIFIER_0223')`,
  [id, randomUUID(), user, session, turnId]);
  await q("INSERT INTO public.post_response_intelligence_effects (execution_id, effect_key, state) VALUES ($1, 'UNDERSTANDING_CAPTURE_PROVIDER', 'CLAIMED')", [id]);
  return id;
}
const CAPTURE_V4 = `SELECT public.complete_post_response_personal_capture_v4($1, $2::uuid[], $3::text[], $4::text[], $5::double precision[], $6::timestamptz[],
  $7::text[], $8::text[], $9::text[], $10::text[], $11::text[], $12::uuid[], $13::text[], $14::text[], $15::uuid[], $16::text[], $17::uuid[], $18::uuid[],
  $19::uuid[], $20::uuid[], $21::uuid[], $22::text[], $23::text[], $24::double precision[], $25::text[], $26::text[], $27::uuid[]) AS answer`;
function captureArgs(executionId, { items = [], reaffirmed = [], ended = [], forget = [], corrections = [], confirmed = [] }) {
  return [executionId,
    items.map((i) => i.id), items.map(() => 'PERSONAL_FACT'), items.map((i) => i.content), items.map(() => 0.65),
    items.map(() => null), items.map(() => null), items.map(() => 'CURRENT'), items.map(() => 'SELF'), items.map(() => null), items.map(() => null),
    [], [], [], [], [], reaffirmed, ended, forget,
    corrections.map((c) => c.target), corrections.map((c) => c.newId), corrections.map(() => 'PERSONAL_FACT'), corrections.map((c) => c.content),
    corrections.map(() => 0.65), corrections.map(() => null), corrections.map(() => 'CURRENT'), confirmed];
}
const capture = async (executionId, command) => (await one(CAPTURE_V4, captureArgs(executionId, command))).answer;
const effectOf = async (executionId) => {
  await owner();
  return (await rows("SELECT state, result_code, result_payload FROM public.post_response_intelligence_effects WHERE execution_id = $1 AND effect_key = 'UNDERSTANDING_CAPTURE_PROVIDER'", [executionId]))[0];
};
/** A capture execution of a new turn that records `contents` as the person's own facts; returns their ids. */
async function capturedFacts(user, session, t, contents) {
  const exec = await captureExecution(user, session, t.id);
  const items = contents.map((content) => ({ id: randomUUID(), content }));
  assert.equal(await capture(exec, { items }), 'COMPLETED');
  return items.map((i) => i.id);
}
const V2 = 'SELECT * FROM public.server_finalize_memory_control_turn_v2($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23)';
/** A request-path Memory command (0152 / 0186 v2) on a new GENERATING turn at the next instant. */
async function command(user, session, { kind, outcome, target = null, content = null, subject = undefined }) {
  const t = await turn(user, session, { status: 'GENERATING', content: 'أمر ذاكرة' });
  const writes = outcome === 'REMEMBERED' || outcome === 'CORRECTED';
  const newId = writes ? randomUUID() : null;
  const out = await server(V2, [session, user, t.id, randomUUID(), kind, outcome, target, newId, writes ? 'PERSONAL_FACT' : null, content,
    writes ? 0.98 : null, writes ? 0.65 : null, null, [], null, subject === undefined ? (outcome === 'REMEMBERED' ? 'SELF' : null) : subject, null,
    `reply:${outcome}`, ['CORRECTED', 'FORGOTTEN', 'DISABLED'].includes(outcome) ? 'reply:TARGET_CHANGED' : null, writes ? 'reply:EXISTING' : null,
    randomUUID(), null, null]);
  assert.deepEqual(out.map((r) => r.outcome), [outcome], `the Memory command ${kind} answered ${outcome}`);
  return { turn: t, memoryId: newId };
}
/** A Memory with no execution, no command and no result row (a legacy / owner-inserted row): the acquisition-time fallback. */
async function legacyMemory(user, content, at, { attributed = true } = {}) {
  const id = randomUUID();
  await owner();
  await q(`INSERT INTO public.memories (id, user_id, type, content, source, confidence, importance, status, created_at, updated_at)
           VALUES ($1, $2, 'PERSONAL_FACT', $3, 'USER_STATED', 0.95, 0.65, 'ACTIVE', $4, $4)`, [id, user, content, at]);
  if (attributed) await q("INSERT INTO public.memory_subject_attributions (memory_id, user_id, subject, basis) VALUES ($1, $2, 'SELF', 'EXPLICIT_STATEMENT')", [id, user]);
  return id;
}
const originOf = async (user, memoryId) => {
  await owner();
  return (await rows(`SELECT origin_kind AS kind, origin_turn_id AS turn FROM ${ORIGIN.replace('(uuid,uuid)', '')}($1, $2)`, [user, memoryId]))[0];
};
const known = async (turnId) => (await server('SELECT memory_id FROM public.background_known_memories_v2($1, 40)', [turnId])).map((r) => r.memory_id);
const memoryRow = async (id) => {
  await owner();
  return (await rows('SELECT status, supersedes_memory_id, created_at FROM public.memories WHERE id = $1', [id]))[0];
};
const profileOf = async (id) => {
  await owner();
  return (await rows('SELECT temporal, ended_execution_id, last_stated_at, restated_count FROM public.memory_retrieval_profiles WHERE memory_id = $1', [id]))[0];
};
const sorted = (values) => [...values].sort();

// ------------------------------------------------------------------ catalogue
async function verifyCatalogue(report) {
  await report.section('O0 the four internals are owner-only invoker functions; the capture and the read keep 0186\'s posture; the CHECK admits the skipped shapes', async () => {
    await owner();
    const posture = async (fn) => (await rows(`SELECT pg_get_userbyid(p.proowner) AS owner, p.prosecdef AS definer, p.proconfig AS config, p.provolatile AS volatility,
        has_function_privilege('anon', p.oid, 'EXECUTE') AS anon, has_function_privilege('authenticated', p.oid, 'EXECUTE') AS auth,
        has_function_privilege('service_role', p.oid, 'EXECUTE') AS service,
        p.proacl IS NULL OR EXISTS (SELECT 1 FROM aclexplode(p.proacl) a WHERE a.grantee = 0) AS public
      FROM pg_proc p WHERE p.oid = $1::regprocedure`, [fn]))[0];
    for (const fn of INTERNALS) {
      const p = await posture(fn);
      assert.deepEqual([p.owner, p.definer, p.config], ['postgres', false, ['search_path=""']], `${fn}: owner, invoker rights, search_path`);
      assert.deepEqual([p.anon, p.auth, p.service, p.public], [false, false, false, false], `${fn}: no role executes it`);
    }
    assert.equal((await posture(ORIGIN)).volatility, 's');
    assert.equal((await posture(PRECEDES)).volatility, 's');
    assert.equal((await posture(VALID_V4)).volatility, 'i');
    assert.equal((await posture(SKIPPED_VALID)).volatility, 'i');
    for (const [fn, volatility] of [[CAPTURE, 'v'], [KNOWN, 's']]) {
      const p = await posture(fn);
      assert.deepEqual([p.owner, p.definer, p.config, p.volatility], ['postgres', true, ['search_path=""'], volatility], `${fn}: 0186's posture`);
      assert.deepEqual([p.anon, p.auth, p.service, p.public], [false, false, true, false], `${fn}: the server channel only`);
    }
    const [{ def }] = await rows(`SELECT pg_get_constraintdef(c.oid) AS def FROM pg_constraint c WHERE c.conrelid = 'public.post_response_intelligence_effects'::regclass
      AND c.conname = 'post_response_intelligence_effects_understanding_result_check'`);
    assert.match(def, /post_response_personal_capture_skipped_result_valid_v1\(result_payload\)/u);
    assert.match(def, /post_response_personal_capture_result_valid_v2\(result_payload\).*post_response_personal_capture_result_valid_v3\(result_payload\).*post_response_personal_capture_result_valid_v4\(result_payload\)/su);
  });

  await report.section('O1 each replaced statement is 0186\'s plus exactly the declared edits, in 0223 and live; the pre-guard pins 0186; the deploy guard passes live', async () => {
    await owner();
    for (const s of SUBSTITUTIONS_0223) {
      const written = extractStatement(M0223, s.header);
      assert.equal(written.statement, substitutedStatement0223(s), `${s.key}: the 0223 statement is the derived one`);
      assert.ok(M0223.includes(`(substitution "${s.key}" in database/ctkl-01-0223-substitutions.mjs)`), `${s.key} is announced`);
      const fn = s.key === 'capture-source-order' ? CAPTURE : KNOWN;
      const [{ src }] = await rows('SELECT prosrc AS src FROM pg_proc WHERE oid = $1::regprocedure', [fn]);
      assert.equal(before0321(fn.split('(')[0], src), written.body, `${s.key}: the live body is the 0223 body`);
      // The pre-guard's pin is exactly 0186's body (what 0223 derives from).
      const pin = s.key === 'capture-source-order' ? 'd35f845f4b69cacbcba7566d65faf935' : '49b06fc540c0df364c468813f5909799';
      assert.ok(M0223.includes(`IS DISTINCT FROM '${pin}'`), `${s.key}: 0223 pins ${pin}`);
      assert.equal(createHash('md5').update(extractStatement(originStatement(s), s.header).body).digest('hex'), pin, `${s.key}: the pin is 0186's body`);
    }
    const [{ src: captureSrc }] = await rows('SELECT prosrc AS src FROM pg_proc WHERE oid = $1::regprocedure', [CAPTURE]);
    const [{ src: knownSrc }] = await rows('SELECT prosrc AS src FROM pg_proc WHERE oid = $1::regprocedure', [KNOWN]);
    assert.equal(captureSrc.split(ACQUISITION_TIME_GUARD).length - 1, 0, 'the capture keeps no acquisition-time guard');
    assert.equal(captureSrc.split(SOURCE_ORDER_GUARD).length - 1, 5, 'the five write checks are the rule');
    assert.equal(knownSrc.split(READ_SOURCE_ORDER_GUARD).length - 1, 1, 'the read filter is the rule');
    // 0223's own deploy guard (section 5), exactly as written, re-run on the live catalogue.
    const start = M0223.indexOf('DO $$', M0223.indexOf('-- 5. DEPLOY GUARD.'));
    const end = M0223.indexOf('END$$;', start);
    assert.ok(start > 0 && end > start, 'the deploy guard of 0223');
    // RE-ANCHORED by ISR-01 Stage 4 (0290, PO "Final Cognitive Freedom & Knowledge Integrity Completion", 2026-12-22; a
    // declared re-anchor): the read of what is known has ONE declared successor, public.background_known_memories_v3,
    // which applies the same rule by the same call, once, and reads each item's origin turn to show which Memories came
    // from one message. 0223's guard, exactly as written, is replayed with that one function set aside (rolled back);
    // any other caller is still refused.
    // RE-ANCHORED by ISR-01 Stage 5 (0291, CA-S5-10, 2026-12-23; declared): the read's next version, v4, and the capture's
    // next version, ..._capture_write_v8, which is v4's text with declared substitutions: the five write checks unchanged.
    const successors = [];
    for (const [name, guard, times, origins] of [['background_known_memories_v3', READ_SOURCE_ORDER_GUARD, 1, 1], ['background_known_memories_v4', 'public.memory_origin_precedes_turn_v1(v_owner, m.id, v_source.id, v_source.created_at)', 1, 1],
      ['complete_post_response_personal_capture_write_v8', SOURCE_ORDER_GUARD, 5, null],
      // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 2 Stage 5 (0298; declared): what Read learned is written by the capture's own text, its write checks unchanged.
      ['learn_write_v1', SOURCE_ORDER_GUARD, 5, null],
      // (0299; declared): Reflect's material shows which message each Memory came from: it reads the origin and applies no rule.
      ['server_reflection_material_v1', 'public.memory_origin_precedes_turn_v1(', 0, 1]]) {
      const [found] = await rows("SELECT oid::regprocedure::text AS f, prosrc AS src FROM pg_proc WHERE pronamespace IN ('public'::regnamespace, 'cognition_private'::regnamespace) AND proname = $1", [name]);
      if (!found) continue;
      successors.push(found.f);
      // RE-ANCHORED by ISR-01 Stage 7 (0311, defect A; declared): the correction asks memory_open_to_turn_v1, which is this rule and, beside it, what the
      // same message itself taught. The rule's other four calls stand as they were.
      const opened = name === 'learn_write_v1' ? found.src.split('cognition_private.memory_open_to_turn_v1(execution_row.user_id, m.id, source_row.id, source_row.created_at)').length - 1 : 0;
      if (opened > 0) {
        const [{ src: open }] = await rows("SELECT prosrc AS src FROM pg_proc WHERE oid = to_regprocedure('cognition_private.memory_open_to_turn_v1(uuid,uuid,uuid,timestamptz)')");
        assert.equal(open.split('public.memory_origin_precedes_turn_v1(').length - 1, 1, 'the wider check still asks the rule');
      }
      assert.equal(found.src.split(guard).length - 1 + opened, times, `${name} applies the rule, by the same call`);
      if (origins !== null) assert.equal(found.src.split('public.memory_source_origin_v1(').length - 1, origins, 'and reads the origin once');
    }
    // (0311; declared): the wider check above, the lineage that asks it, and the reads that say when something was first said or replaced. Named here, one by one.
    for (const name of ['memory_open_to_turn_v1', 'apply_capture_lineage_v1', 'first_said_at_v1', 'words_before_v1', 'server_personal_reply_knowledge_v1', 'server_initiative_material_v1']) {
      const [found] = await rows(`SELECT oid::regprocedure::text AS f FROM pg_proc WHERE pronamespace IN ('public'::regnamespace, 'cognition_private'::regnamespace) AND proname = $1
        AND to_regprocedure('cognition_private.memory_open_to_turn_v1(uuid,uuid,uuid,timestamptz)') IS NOT NULL AND prosrc ~ 'memory_(origin_precedes_turn|source_origin)_v1\\('`, [name]);
      if (found) successors.push(found.f);
    }
    const replayGuard = async (before = async () => undefined) => {
      await q('SAVEPOINT guard_0223');
      try {
        for (const f of successors) await q(`DROP FUNCTION ${f}`);
        await before();
        await q(M0223.slice(start, end + 'END$$;'.length));
      } finally { await q('ROLLBACK TO SAVEPOINT guard_0223'); }
    };
    await replayGuard();
    // ... and it refuses a third caller of the rule.
    await rejected(() => replayGuard(() => q(`CREATE FUNCTION public.zz_verify_0223_third_caller_v1(u uuid, m uuid) RETURNS boolean LANGUAGE sql AS $f$
        SELECT public.memory_origin_precedes_turn_v1(u, m, NULL, NULL) $f$`)), ['P0001'], /exactly two callers/u);
    // Residue: which functions still compare a Memory's acquisition time with the source turn.
    const residue = (await rows(`SELECT p.oid::regprocedure::text AS f, has_function_privilege('service_role', p.oid, 'EXECUTE') AS service FROM pg_proc p
      JOIN pg_namespace n ON n.oid = p.pronamespace WHERE n.nspname NOT IN ('pg_catalog', 'information_schema') AND position($1 IN p.prosrc) > 0 ORDER BY 1`,
    [ACQUISITION_TIME_GUARD]));
    assert.deepEqual(residue.map((r) => r.f.replace(/\(.*$/u, '')), ['complete_post_response_personal_capture_v2'],
      'the acquisition-time guard survives only in capture v2 (0172; not called by the API - residue)');
    evidence.residue = residue;
  });

  await report.section('O6 the fallback census: the ACQUISITION_TIME origins on this database (no fixture of this verifier exists here)', async () => {
    await owner();
    const [r] = await rows(`SELECT count(*)::int AS memories,
        count(*) FILTER (WHERE (SELECT o.origin_kind FROM public.memory_source_origin_v1(m.user_id, m.id) o) = 'ACQUISITION_TIME')::int AS fallback,
        count(*) FILTER (WHERE (SELECT o.origin_kind FROM public.memory_source_origin_v1(m.user_id, m.id) o) = 'EXECUTION_TURN')::int AS execution,
        count(*) FILTER (WHERE (SELECT o.origin_kind FROM public.memory_source_origin_v1(m.user_id, m.id) o) = 'COMMAND_TURN')::int AS command
      FROM public.memories m`);
    assert.equal(r.fallback + r.execution + r.command, r.memories, 'every Memory has exactly one resolved origin');
    evidence.O6 = r;
  });
}

// ------------------------------------------------------------------ behaviour
/** O2: the backlog order - every operation of a later message applies to an earlier message's Memory acquired after it. */
async function backlogScenario() {
  const P = await human();
  const s = await newSession(P);
  const tv = await voiceTurn(P, s, 'أنا بحب البحر.');
  const t1 = await turn(P, s, { content: 'رسالة أولى' });
  const t2 = await turn(P, s, { content: 'رسالة تانية' });
  // The earlier messages' executions run LATE: after the later turn was written (every Memory below is acquired after t2).
  const [v] = await capturedFacts(P, s, tv, ['أنا بحب البحر.']);
  const [a, b, c, d] = await capturedFacts(P, s, t1, ['أنا بشرب قهوة كل يوم.', 'أنا ساكن في المعادي.', 'أنا بدرس ألماني.', 'أنا بلعب كورة كل جمعة.']);
  for (const id of [v, a, b, c, d]) {
    assert.ok((await memoryRow(id)).created_at > t2.created_at, 'the backlog: the Memory is acquired after the later turn (0186 would refuse it)');
  }
  assert.deepEqual(await originOf(P, v), { kind: 'EXECUTION_TURN', turn: tv.id }, 'a voice-note Memory\'s origin is the note\'s committed turn');
  assert.deepEqual(await originOf(P, a), { kind: 'EXECUTION_TURN', turn: t1.id }, 'a capture Memory\'s origin is its execution\'s source turn');
  const x2 = await captureExecution(P, s, t2.id);
  assert.deepEqual(sorted(await known(t2.id)), sorted([v, a, b, c, d]), 'the later capture is offered every earlier Memory');
  const b2 = randomUUID();
  assert.equal(await capture(x2, { forget: [a], corrections: [{ target: b, newId: b2, content: 'أنا ساكن في الزمالك.' }], ended: [c], reaffirmed: [d], confirmed: [v] }), 'COMPLETED');
  return { P, s, t2, x2, ids: { v, a, b, b2, c, d } };
}
async function backlogAssertions({ P, t2, x2, ids: { v, a, b, b2, c, d } }) {
  assert.equal((await memoryRow(b)).status, 'SUPERSEDED', 'O2 correct applied: the earlier fact is superseded');
  assert.deepEqual([(await memoryRow(b2)).status, (await memoryRow(b2)).supersedes_memory_id], ['ACTIVE', b], 'O2 correct applied: the successor');
  assert.equal((await memoryRow(a)).status, 'DELETED', 'O2 forget applied');
  assert.deepEqual([(await profileOf(c)).temporal, (await profileOf(c)).ended_execution_id], ['PAST', x2], 'O2 ended applied');
  const restated = await profileOf(d);
  assert.deepEqual([restated.restated_count, restated.last_stated_at.toISOString()], [1, t2.created_at.toISOString()], 'O2 restate applied at the source turn\'s time');
  await owner();
  const confirmations = await rows('SELECT source_turn_id, basis FROM public.memory_typed_confirmations WHERE memory_id = $1', [v]);
  assert.deepEqual(confirmations.map((r) => [r.source_turn_id, r.basis]), [[t2.id, 'MODEL_ASSISTED_CONFIRMATION']], 'O2 typed confirmation applied');
  assert.deepEqual(await effectOf(x2), { state: 'COMPLETED', result_code: 'UNDERSTANDING_RECORDED',
    result_payload: { memoryIds: [b2], indexedMemoryIds: [], updatedMemoryIds: [c, d, v], retiredMemoryIds: [a, b] } }, 'O2 0186\'s exact result shape, nothing skipped');
  assert.equal((await rows('SELECT public.personal_evidence_standing_v1($1, $2, CURRENT_TIMESTAMP) AS s', [P, `memory:${b}`]))[0].s, 'CORRECTED', 'O2 evidence standing CORRECTED');
}

/** O3 / O4: the read equals the write set, origin by origin; a later origin neither shown nor changed; skips counted. */
async function readWriteScenario() {
  const P = await human();
  const s = await newSession(P);
  const fOld = await legacyMemory(P, 'أنا بحب الشاي.', nextInstant());
  const t1 = await turn(P, s, { content: 'رسالة أولى' });
  const u = await legacyMemory(P, 'ملاحظة قديمة بلا صاحب.', nextInstant(), { attributed: false });
  const { memoryId: c1 } = await command(P, s, { kind: 'REMEMBER', outcome: 'REMEMBERED', content: 'أنا بحب الكتب.' });
  const { memoryId: u2 } = await command(P, s, { kind: 'CORRECT', outcome: 'CORRECTED', target: u, content: 'ملاحظة جديدة بلا صاحب.', subject: null });
  const t2 = await turn(P, s, { content: 'الرسالة اللي بتتحلل' });
  // A turn at exactly the same instant as t2: its id decides the order (strict, (created_at, id)).
  const tTie = await turn(P, s, { content: 'رسالة في نفس اللحظة', at: t2.created_at.toISOString() });
  const fTie = await legacyMemory(P, 'أنا بحب الرسم.', t2.created_at.toISOString());
  const { memoryId: c3 } = await command(P, s, { kind: 'REMEMBER', outcome: 'REMEMBERED', content: 'أنا بحب السفر.' });
  const t3 = await turn(P, s, { content: 'رسالة تالتة' });
  // Executions run in a scrambled order: the LATER message's Memory is acquired BEFORE the earlier message is captured.
  const [e3] = await capturedFacts(P, s, t3, ['أنا بشتغل مهندس.']);
  const [e1] = await capturedFacts(P, s, t1, ['أنا بشرب قهوة كل يوم.']);
  const [eTie] = await capturedFacts(P, s, tTie, ['أنا بحب المزيكا.']);
  const fNew = await legacyMemory(P, 'أنا بحب الجري.', new Date().toISOString());
  const tieFirst = tTie.id < t2.id;
  const origins = {};
  for (const [name, id] of Object.entries({ fOld, fNew, fTie, c1, u2, c3, e1, e3, eTie })) origins[name] = (await originOf(P, id)).kind;
  assert.deepEqual(origins, { fOld: 'ACQUISITION_TIME', fNew: 'ACQUISITION_TIME', fTie: 'ACQUISITION_TIME', c1: 'COMMAND_TURN', u2: 'COMMAND_TURN',
    c3: 'COMMAND_TURN', e1: 'EXECUTION_TURN', e3: 'EXECUTION_TURN', eTie: 'EXECUTION_TURN' }, 'O3 every origin is resolved');
  assert.equal((await originOf(P, u2)).turn !== null, true, 'O3 the unattributed CORRECTED successor reaches its command turn');
  const x2 = await captureExecution(P, s, t2.id);
  const expected = [fOld, c1, u2, e1, ...(tieFirst ? [eTie] : [])];
  return { P, s, t1, t2, x2, expected, ids: { fOld, fNew, fTie, c1, u2, c3, e1, e3, eTie }, tieFirst };
}

async function verifyBehaviour(report) {
  await q('BEGIN');
  try {
    await report.isolated('O2 the backlog order: forget, correct, ended, typed confirmation and restate of an earlier message\'s late Memory all apply', async () => {
      const r = await backlogScenario();
      await backlogAssertions(r);
      evidence.O2 = { applied: 5 };
    });

    await report.isolated('O3 the read equals the write set origin by origin; a later origin is neither shown nor changed; ties are strict', async () => {
      const r = await readWriteScenario();
      const { ids: { fOld, fNew, fTie, c1, u2, c3, e1, e3, eTie } } = r;
      const read = await known(r.t2.id);
      assert.deepEqual(sorted(read), sorted(r.expected), 'O3 the read offers exactly the Memories whose origin precedes the turn');
      assert.equal(read.includes(e3) || read.includes(c3) || read.includes(fNew) || read.includes(fTie), false, 'O3 later origins and the fallback tie are not shown');
      // The capture proposes an operation on EVERY one of them; exactly the read set applies.
      const c1b = randomUUID();
      const c3b = randomUUID();
      assert.equal(await capture(r.x2, { forget: [e1, u2, e3], corrections: [{ target: c1, newId: c1b, content: 'أنا بحب الروايات.' }, { target: c3, newId: c3b, content: 'أنا بحب الرحلات.' }],
        ended: [fOld, fNew, fTie, eTie] }), 'COMPLETED');
      const statuses = {};
      for (const [name, id] of Object.entries({ e1, u2, e3, c1, c3 })) statuses[name] = (await memoryRow(id)).status;
      assert.deepEqual(statuses, { e1: 'DELETED', u2: 'DELETED', e3: 'ACTIVE', c1: 'SUPERSEDED', c3: 'ACTIVE' }, 'O3 forget / correct applied exactly to the read set');
      const ended = {};
      for (const [name, id] of Object.entries({ fOld, fNew, fTie, eTie })) ended[name] = (await profileOf(id))?.temporal === 'PAST';
      assert.deepEqual(ended, { fOld: true, fNew: false, fTie: false, eTie: r.tieFirst }, 'O3 ended applied exactly to the read set');
      const effect = await effectOf(r.x2);
      assert.deepEqual(effect.result_payload, { memoryIds: [c1b], indexedMemoryIds: [], updatedMemoryIds: [fOld, ...(r.tieFirst ? [eTie] : [])], retiredMemoryIds: [e1, u2, c1],
        skippedOperations: r.tieFirst ? 4 : 5 }, 'O4 the result names what applied and counts what did not');
      evidence.O3 = { read: read.length, applied: read.length, skipped: effect.result_payload.skippedOperations, turnTieOrderedFirst: r.tieFirst };
    });

    await report.isolated('O4 a capture with only refused operations is NO_UNDERSTANDING_RECORDED {"skippedOperations": n}; a command turn counts all; the CHECK refuses malformed counts', async () => {
      const P = await human();
      const s = await newSession(P);
      const t1 = await turn(P, s);
      const t2 = await turn(P, s);
      const [later] = await capturedFacts(P, s, t2, ['أنا بحب الشتا.']);
      const x1 = await captureExecution(P, s, t1.id);
      assert.deepEqual(await known(t1.id), [], 'a Memory of a later message is not offered');
      assert.equal(await capture(x1, { forget: [later], reaffirmed: [] }), 'COMPLETED');
      assert.deepEqual(await effectOf(x1), { state: 'COMPLETED', result_code: 'NO_UNDERSTANDING_RECORDED', result_payload: { skippedOperations: 1 } }, 'O4 visible, content-free');
      assert.equal((await memoryRow(later)).status, 'ACTIVE', 'O4 never applied');
      // A command turn: every proposed operation is skipped (0173's rule), now counted.
      const earlier = await legacyMemory(P, 'أنا بحب الصيف.', nextInstant());
      const other = await legacyMemory(P, 'أنا بحب الخريف.', nextInstant());
      const { turn: ct } = await command(P, s, { kind: 'FORGET', outcome: 'FORGOTTEN', target: other });
      const xc = await captureExecution(P, s, ct.id);
      assert.equal(await capture(xc, { ended: [earlier], reaffirmed: [] }), 'COMPLETED');
      assert.deepEqual((await effectOf(xc)).result_payload, { skippedOperations: 1 }, 'O4 a command turn counts its skipped operation');
      // Nothing proposed, nothing skipped: NULL, exactly 0186's.
      const t3 = await turn(P, s);
      const x3 = await captureExecution(P, s, t3.id);
      assert.equal(await capture(x3, {}), 'COMPLETED');
      assert.deepEqual(await effectOf(x3), { state: 'COMPLETED', result_code: 'NO_UNDERSTANDING_RECORDED', result_payload: null }, 'O4 nothing skipped, 0186\'s NULL');
      // The CHECK, directly: malformed counts and shapes are refused; the valid ones are admitted.
      const t4 = await turn(P, s);
      const x4 = await captureExecution(P, s, t4.id);
      const set = (code, value) => q(`UPDATE public.post_response_intelligence_effects SET state = 'COMPLETED', completed_at = CURRENT_TIMESTAMP, result_code = $2, result_payload = $3::jsonb
        WHERE execution_id = $1 AND effect_key = 'UNDERSTANDING_CAPTURE_PROVIDER'`, [x4, code, value === null ? null : JSON.stringify(value)]);
      const id = randomUUID();
      // RE-ANCHORED by ISR-01 Stage 5 (0291; declared): the count is bounded for payload sanity only (9,999), no longer by the old command.
      const over = (await rows("SELECT to_regprocedure('public.post_response_personal_capture_skipped_result_valid_v2(jsonb)') IS NOT NULL AS applied"))[0].applied ? 10_000 : 26;
      for (const [code, value] of [['NO_UNDERSTANDING_RECORDED', { skippedOperations: 0 }], ['NO_UNDERSTANDING_RECORDED', { skippedOperations: over }],
        ['NO_UNDERSTANDING_RECORDED', { skippedOperations: 1.5 }], ['NO_UNDERSTANDING_RECORDED', { skippedOperations: '1' }],
        ['NO_UNDERSTANDING_RECORDED', { skippedOperations: 1, memoryIds: [] }], ['NO_UNDERSTANDING_RECORDED', { memoryIds: [id], indexedMemoryIds: [] }],
        ['UNDERSTANDING_RECORDED', { skippedOperations: 1 }], ['UNDERSTANDING_RECORDED', { memoryIds: [id], indexedMemoryIds: [], skippedOperations: 1 }],
        ['UNDERSTANDING_RECORDED', { memoryIds: [], indexedMemoryIds: [], updatedMemoryIds: [], retiredMemoryIds: [], skippedOperations: 1 }],
        ['UNDERSTANDING_RECORDED', { memoryIds: [id], indexedMemoryIds: [], updatedMemoryIds: [], retiredMemoryIds: [], skippedOperations: 0 }]]) {
        await rejected(() => set(code, value), ['23514'], /understanding_result_check/u);
      }
      for (const [code, value] of [['NO_UNDERSTANDING_RECORDED', { skippedOperations: 25 }],
        ['UNDERSTANDING_RECORDED', { memoryIds: [id], indexedMemoryIds: [], updatedMemoryIds: [], retiredMemoryIds: [], skippedOperations: 3 }],
        ['UNDERSTANDING_RECORDED', { memoryIds: [id], indexedMemoryIds: [], updatedMemoryIds: [], retiredMemoryIds: [] }], ['NO_UNDERSTANDING_RECORDED', null]]) {
        await q('SAVEPOINT admitted');
        await set(code, value);
        await q('ROLLBACK TO SAVEPOINT admitted');
        await q('RELEASE SAVEPOINT admitted');
      }
    });

    await report.isolated('O5 isolation: another person\'s Memory never precedes this person\'s turn nor reaches their read; the internals are no role\'s', async () => {
      const P = await human();
      const Q = await human();
      const sp = await newSession(P);
      const sq = await newSession(Q);
      const tq = await turn(Q, sq);
      const [theirs] = await capturedFacts(Q, sq, tq, ['أنا بحب القطط.']);
      const tp = await turn(P, sp);
      await captureExecution(P, sp, tp.id);
      await owner();
      assert.equal((await rows(`SELECT public.memory_origin_precedes_turn_v1($1, $2, $3, $4) AS ok`, [P, theirs, tp.id, tp.created_at]))[0].ok, false, 'O5 never another person\'s');
      assert.equal((await rows(`SELECT public.memory_origin_precedes_turn_v1($1, $2, $3, $4) AS ok`, [Q, theirs, tp.id, tp.created_at]))[0].ok, true, 'O5 the control: its owner\'s order admits it');
      assert.deepEqual(await known(tp.id), [], 'O5 another person\'s Memory is never offered');
      for (const role of ['service_role', 'authenticated', 'anon']) {
        await rejected(async () => { await asRole(role, role === 'authenticated' ? P : null); await rows(`SELECT public.memory_origin_precedes_turn_v1($1, $2, $3, $4)`, [P, theirs, tp.id, tp.created_at]); }, ['42501'], null);
        await rejected(async () => { await asRole(role, role === 'authenticated' ? P : null); await rows('SELECT * FROM public.memory_source_origin_v1($1, $2)', [P, theirs]); }, ['42501'], null);
        await owner();
      }
    });

    // The negative controls install a defective function (from its own live definition) and require the scenario to FAIL.
    const defective = async (fn, mutate) => {
      await owner();
      const [{ def }] = await rows('SELECT pg_get_functiondef($1::regprocedure) AS def', [fn]);
      const weakened = mutate(normalize(def));
      assert.notEqual(weakened, normalize(def), 'the weakening matched nothing, so nothing was proven');
      await q(weakened);
    };
    const mustFail = async (scenario, pattern) => {
      await q('SAVEPOINT control');
      let error = null;
      try { await scenario(); } catch (caught) { error = caught; } finally {
        await q('ROLLBACK TO SAVEPOINT control');
        await q('RELEASE SAVEPOINT control');
        await owner();
      }
      assert.ok(error, 'the scenario PASSED against the defective function: it proves nothing');
      assert.match(String(error.message), pattern, `the scenario failed for the right reason (${error.message})`);
      return error;
    };
    await report.isolated('N1 NEGATIVE CONTROL: the 0186 acquisition-time comparison re-installed - the backlog correction is LOST (now visibly)', async () => {
      await defective(CAPTURE, (def) => def.split(SOURCE_ORDER_GUARD).join(ACQUISITION_TIME_GUARD));
      let lost = null;
      await mustFail(async () => {
        const r = await backlogScenario();
        lost = await effectOf(r.x2);
        await backlogAssertions(r);
      }, /O2 correct applied/u);
      assert.deepEqual(lost, { state: 'COMPLETED', result_code: 'NO_UNDERSTANDING_RECORDED', result_payload: { skippedOperations: 5 } },
        'N1 the defect skips all five operations - and 0223 makes the loss visible');
      evidence.N1 = lost.result_payload;
    });
    await report.isolated('N2 NEGATIVE CONTROL: the read\'s source-order filter removed - the read is no longer the write set', async () => {
      await defective(KNOWN, (def) => def.replace(`       AND ${READ_SOURCE_ORDER_GUARD}\n`, ''));
      await mustFail(async () => {
        const r = await readWriteScenario();
        assert.deepEqual(sorted(await known(r.t2.id)), sorted(r.expected), 'O3 the read offers exactly the Memories whose origin precedes the turn');
      }, /O3 the read offers exactly/u);
    });
  } finally {
    await q('ROLLBACK');
    await owner();
  }
}

runVerifier('0223', async (setStage) => {
  await rt.client.connect();
  await q("SET lock_timeout = '10s'");
  await q("SET statement_timeout = '600s'");
  const report = createScenarioReport('0223', { query: q, restore: () => owner() });
  setStage('catalogue');
  await q('BEGIN');
  try { await verifyCatalogue(report); } finally { await q('ROLLBACK'); await owner(); }
  setStage('behaviour');
  await verifyBehaviour(report);
  report.print();
  console.log(`0223 EVIDENCE ${JSON.stringify(evidence, (_, v) => (typeof v === 'bigint' ? v.toString() : v))}`);
  report.assertAllPassed();
}, () => rt.client.end().catch(() => undefined));
