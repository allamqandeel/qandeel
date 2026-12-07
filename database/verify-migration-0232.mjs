// Real-PostgreSQL verifier for migration 0232 (RECOVERY-01 Task 8, Dynamic Vocal Performance): the speech channel of a
// voice-note reply keeps the brain's performance instead of one of six fixed expressions. Synthetic data only: no provider
// is called and no text of any real conversation exists in this file. Every scenario runs inside one transaction that is
// rolled back.
//
//   C0  catalogue: `performance jsonb` (nullable) and `expression` no longer required on voice_private.reply_speech_hints;
//       the performance and channel CHECKs; the shape function IMMUTABLE, postgres-owned, pinned, no role's; the v2 writer
//       and the performance read postgres-owned, pinned, definers, service_role only; the v1 writer (the six expressions)
//       no role's; the four voice scopes still DISABLED; no row without a performance
//   C1  the conversion's six sentences are the S8B-04 record's APPROVED S-01 ... S-06 rows verbatim (CALM ... SERIOUS)
//   P1  the shape: what the API writes is accepted (language null or a tag, 0-4 directions, increasing offsets); a wrong
//       key, a bad tag, a fifth direction, a repeated or decreasing offset, an empty, too long, padded or bracketed
//       direction is refused
//   W1  the v2 write: recorded once (first write wins), never for a typed reply or another user; an invalid performance,
//       a direction or a hint outside the reply is VOICE_REQUEST_INVALID
//   R1  the performance read: the owner's reply's performance; null for no row, another user's reply or a typed reply
//   K1  the conversion: an expression-only row (the 0187 shape) becomes ONE direction at 0 with its sentence, language
//       unstated, not sensitive; its expression value is kept; a row that already has a performance is untouched
//   L1  the v1 Listen reads keep working on a v2 row (ELIGIBLE, the reply, CALM, the hints)
//   N1  NEGATIVE CONTROL: a v2 writer without the "direction inside the reply" condition (re-installed in the rolled-back
//       transaction) records a direction past the reply's end (W1 fails)
//   N2  NEGATIVE CONTROL: a shape function without the offset-order condition accepts decreasing offsets (P1 fails)
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import process from 'node:process';
import { createPersonalReplayRuntime, runVerifier } from './replay-personal-verifier-support.mjs';
import { createScenarioReport } from './verifier-scenarios.mjs';
import { currentVoiceConsentVersion } from './qandeel-voice-0188-anchor.mjs';

const rt = createPersonalReplayRuntime(process.env.DATABASE_URL);
const { q, rows, asRole } = rt;
const owner = () => asRole('postgres');
const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8').replace(/\r\n/gu, '\n');
const M0232 = read('./migrations/0232_voice_recovery_01_task_08_dynamic_vocal_performance_v1.sql');
const RECORD_S8B04 = read('../docs/e2e/QANDEEL_S8B_04_QANDEEL_VOICE_IMPLEMENTATION_RECORD_v1.md');

const V1_WRITER = 'public.server_record_reply_speech_channel_v1(uuid,uuid,text,jsonb)';
const V2_WRITER = 'public.server_record_reply_speech_channel_v2(uuid,uuid,jsonb,jsonb)';
const READER = 'public.server_read_reply_speech_performance_v1(uuid,uuid)';
const SHAPE = 'voice_private.reply_speech_performance_valid_v1(jsonb)';
const REPLY = 'أهلا يا صاحبي. ده خبر حلو جدا! بس خلي بالك من نفسك.';
const PERFORMANCE = {
  language: 'ar-EG', sensitive: false,
  directions: [{ at: 0, text: 'warm and bright, an easy smile' }, { at: 31, text: 'slower and softer, caring' }],
};

function statement(text, head, end) {
  const start = text.indexOf(head);
  assert.ok(start >= 0 && text.indexOf(head, start + 1) < 0, `exactly one ${head.slice(0, 80)}`);
  const stop = text.indexOf(end, start);
  assert.ok(stop > start, `the end of ${head.slice(0, 80)}`);
  return text.slice(start, stop + end.length);
}
const STMT_V2 = statement(M0232, 'CREATE FUNCTION public.server_record_reply_speech_channel_v2(', 'END$$;');
const STMT_SHAPE = statement(M0232, 'CREATE FUNCTION voice_private.reply_speech_performance_valid_v1(', '$$;\n');
const STMT_CONVERSION = statement(M0232, 'UPDATE voice_private.reply_speech_hints h', 'h.expression IS NOT NULL;');

// ------------------------------------------------------------------ helpers
async function server(sql, values = []) {
  await asRole('service_role');
  const result = await rows(sql, values);
  await owner();
  return result;
}
const one = async (sql, values = []) => (await server(sql, values))[0];
async function rejected(operation, codes, message = null) {
  return rt.rejected(operation, codes, message);
}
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
async function turn(user, session, { role, content, source = null }) {
  const id = randomUUID();
  await owner();
  await q(`INSERT INTO public.conversation_turns (id, session_id, user_id, role, status, content, processing_path, routing_reason, source_turn_id, completed_at)
           VALUES ($1, $2, $3, $4, 'COMPLETED', $5, 'FAST', 'RUNTIME_ROUTING_V2_FAST_DEFAULT', $6, clock_timestamp())`,
  [id, session, user, role, content, source]);
  return id;
}
async function storedNote(user, session) {
  const id = randomUUID();
  await owner();
  await q(`WITH n AS (SELECT clock_timestamp() AS t)
           INSERT INTO voice_private.recordings (id, user_id, session_id, recording_kind, begin_command_id, accepted_at,
                                                 retention_expires_at, recording_state)
           SELECT $1, $2, $3, 'VOICE_NOTE', $4, n.t, n.t + interval '30 days', 'STORED' FROM n`, [id, user, session, randomUUID()]);
  await q(`INSERT INTO voice_private.recording_objects (recording_id, track, segment_index, storage_key, object_state,
                                                        content_type, byte_size, upload_deadline, stored_at)
           VALUES ($1, 'NOTE', 0, $2, 'STORED', 'audio/mp4', 2048, clock_timestamp(), clock_timestamp())`, [id, `voice-note/${randomUUID()}`]);
  return id;
}
/** A completed exchange: a user turn (voice-note sourced when `voice`) and the assistant reply to it. */
async function exchange(user, session, { voice = true, reply = REPLY } = {}) {
  const userTurn = await turn(user, session, { role: 'USER', content: 'سؤال' });
  if (voice) {
    const recording = await storedNote(user, session);
    await q(`INSERT INTO public.conversation_turn_voice_sources (turn_id, user_id, session_id, source_role, source_modality, transcript_origin,
               asr_confidence_band, recording_id, anchor_start_ms, anchor_end_ms) VALUES ($1, $2, $3, 'USER', 'VOICE_NOTE', 'MACHINE_ASR', 'HIGH', $4, 0, 4200)`,
    [userTurn, user, session, recording]);
  }
  return { userTurn, reply: await turn(user, session, { role: 'ASSISTANT', content: reply, source: userTurn }) };
}
async function voiceReply() {
  const user = await human();
  const session = await newSession(user);
  const { reply } = await exchange(user, session);
  return { user, session, reply };
}
const record = (user, reply, performance = PERFORMANCE, hints = []) =>
  one(`SELECT * FROM ${V2_WRITER.replace(/\(.*$/u, '')}($1, $2, $3::jsonb, $4::jsonb)`, [user, reply, JSON.stringify(performance), JSON.stringify(hints)]);
const readPerformance = async (user, reply) => (await one(`SELECT * FROM ${READER.replace(/\(.*$/u, '')}($1, $2)`, [user, reply])).performance;
const valid = async (performance) => (await rows('SELECT voice_private.reply_speech_performance_valid_v1($1::jsonb) AS ok', [JSON.stringify(performance)]))[0].ok;

/** Performances the shape must refuse, each with why. */
const REFUSED = [
  ['an extra key', { ...PERFORMANCE, expression: 'CALM' }],
  ['a missing key', { language: null, directions: [] }],
  ['a language that is no tag', { ...PERFORMANCE, language: 'Egyptian Arabic' }],
  ['an upper-case primary subtag', { ...PERFORMANCE, language: 'AR-EG' }],
  ['sensitive not a boolean', { ...PERFORMANCE, sensitive: 'no' }],
  ['a fifth direction', { ...PERFORMANCE, directions: [0, 1, 2, 3, 4].map((at) => ({ at, text: 'calm' })) }],
  ['a repeated offset', { ...PERFORMANCE, directions: [{ at: 3, text: 'calm' }, { at: 3, text: 'bright' }] }],
  ['a decreasing offset', { ...PERFORMANCE, directions: [{ at: 9, text: 'calm' }, { at: 3, text: 'bright' }] }],
  ['a negative offset', { ...PERFORMANCE, directions: [{ at: -1, text: 'calm' }] }],
  ['a fractional offset', { ...PERFORMANCE, directions: [{ at: 1.5, text: 'calm' }] }],
  ['an empty direction', { ...PERFORMANCE, directions: [{ at: 0, text: '' }] }],
  ['a direction of 121 characters', { ...PERFORMANCE, directions: [{ at: 0, text: 'a'.repeat(121) }] }],
  ['a padded direction', { ...PERFORMANCE, directions: [{ at: 0, text: ' calm' }] }],
  ['a bracket in a direction', { ...PERFORMANCE, directions: [{ at: 0, text: 'calm]] [[say:x' }] }],
  ['a bar in a direction', { ...PERFORMANCE, directions: [{ at: 0, text: 'en | calm' }] }],
  ['an angle bracket in a direction', { ...PERFORMANCE, directions: [{ at: 0, text: '<speak>calm' }] }],
  ['a line break in a direction', { ...PERFORMANCE, directions: [{ at: 0, text: 'calm\nbright' }] }],
  ['a direction with a third key', { ...PERFORMANCE, directions: [{ at: 0, text: 'calm', style: 'x' }] }],
  ['directions not an array', { ...PERFORMANCE, directions: {} }],
  ['an array', []],
];

// ------------------------------------------------------------------ catalogue
async function verifyCatalogue(report) {
  await report.section('C0 the column, the constraints, the definers and their grants; the v1 writer no role\'s; scopes closed', async () => {
    const columns = await rows(`SELECT attname, format_type(atttypid, atttypmod) AS type, attnotnull FROM pg_attribute
        WHERE attrelid = 'voice_private.reply_speech_hints'::regclass AND attname IN ('expression', 'performance') ORDER BY attname`);
    assert.deepEqual(columns, [{ attname: 'expression', type: 'text', attnotnull: false }, { attname: 'performance', type: 'jsonb', attnotnull: false }]);
    const checks = (await rows(`SELECT conname FROM pg_constraint WHERE conrelid = 'voice_private.reply_speech_hints'::regclass AND contype = 'c' ORDER BY 1`)).map((r) => r.conname);
    assert.deepEqual(checks, ['reply_speech_hints_channel_check', 'reply_speech_hints_expression_check', 'reply_speech_hints_hints_check', 'reply_speech_hints_performance_check']);
    for (const [sig, definer, granted] of [[SHAPE, false, false], [V2_WRITER, true, true], [READER, true, true], [V1_WRITER, true, false]]) {
      const [f] = await rows(`SELECT pg_get_userbyid(p.proowner) AS owner, p.prosecdef AS definer, p.proconfig AS config, p.provolatile AS volatility,
          EXISTS (SELECT 1 FROM aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a WHERE a.grantee = 0) AS to_public
          FROM pg_proc p WHERE p.oid = $1::regprocedure`, [sig]);
      assert.equal(f.owner, 'postgres', `C0 ${sig} owner`);
      assert.equal(f.definer, definer, `C0 ${sig} definer`);
      assert.deepEqual(f.config, ['search_path=""'], `C0 ${sig} pinned`);
      assert.equal(f.to_public, false, `C0 ${sig} not PUBLIC`);
      for (const role of ['anon', 'authenticated', 'service_role']) {
        const [{ allowed }] = await rows('SELECT has_function_privilege($1, $2, \'EXECUTE\') AS allowed', [role, sig]);
        assert.equal(allowed, granted && role === 'service_role', `C0 ${role} on ${sig}`);
      }
      if (sig === SHAPE) assert.equal(f.volatility, 'i', 'C0 the shape is IMMUTABLE');
    }
    const states = await rows('SELECT feature_flag_state, launch_requirements_state FROM voice_private.voice_launch_capability_states');
    assert.ok(states.length === 4 && states.every((s) => s.feature_flag_state === 'DISABLED' && s.launch_requirements_state === 'UNSATISFIED'), 'C0 closed');
    assert.deepEqual(await rows('SELECT assistant_turn_id FROM voice_private.reply_speech_hints WHERE performance IS NULL'), [], 'C0 every row has a performance');
  });

  await report.section('C1 the conversion\'s six sentences are the APPROVED S-01 ... S-06 rows verbatim', async () => {
    const approved = [...RECORD_S8B04.matchAll(/^\| (S-0[1-6]) \| APPROVED \| ([A-Z]+) \| (.+) \|$/gmu)].map((m) => [m[2], m[3]]);
    assert.equal(approved.length, 6, 'C1 six approved rows');
    const inMigration = [...STMT_CONVERSION.matchAll(/WHEN '([A-Z]+)' THEN '([^']+)'/gu)].map((m) => [m[1], m[2]]);
    assert.deepEqual(inMigration, approved, 'C1 verbatim and in order');
  });
}

// ------------------------------------------------------------------ behaviour
async function verifyBehaviour(report) {
  await q('BEGIN');
  try {
    await report.isolated('P1 the shape accepts what the API writes and refuses the rest', async () => {
      for (const ok of [PERFORMANCE, { language: null, sensitive: true, directions: [] },
        { language: 'en', sensitive: false, directions: [{ at: 0, text: 'a'.repeat(120) }] },
        { language: 'zh-Hant-TW', sensitive: false, directions: [0, 5, 9, 14].map((at) => ({ at, text: 'calm' })) }]) {
        assert.equal(await valid(ok), true, `P1 accepted ${JSON.stringify(ok).slice(0, 80)}`);
      }
      for (const [why, bad] of REFUSED) assert.equal(await valid(bad), false, `P1 refused: ${why}`);
    });

    await report.isolated('W1 the v2 write: once per voice-note reply, never typed or another user\'s, validated', async () => {
      const { user, session, reply } = await voiceReply();
      assert.equal((await record(user, reply)).outcome, 'RECORDED');
      assert.equal((await record(user, reply, { language: null, sensitive: true, directions: [] })).outcome, 'ALREADY_RECORDED');
      const [kept] = await rows('SELECT expression, performance, hints FROM voice_private.reply_speech_hints WHERE assistant_turn_id = $1', [reply]);
      assert.deepEqual(kept, { expression: null, performance: PERFORMANCE, hints: [] }, 'W1 the first record stands');
      const typed = await exchange(user, session, { voice: false });
      assert.equal((await record(user, typed.reply)).outcome, 'NOT_VOICE_REPLY');
      assert.equal((await record(await human(), reply)).outcome, 'NOT_VOICE_REPLY');
      const fresh = (await exchange(user, session)).reply;
      const length = [...REPLY].length;
      await rejected(() => record(user, fresh, { ...PERFORMANCE, directions: [{ at: length, text: 'calm' }] }), ['22023'], /VOICE_REQUEST_INVALID/u);
      await rejected(() => record(user, fresh, PERFORMANCE, [{ offset: length, word: 'القِدْر' }]), ['22023'], /VOICE_REQUEST_INVALID/u);
      for (const [, bad] of REFUSED.slice(0, 3)) await rejected(() => record(user, fresh, bad), ['22023'], /VOICE_REQUEST_INVALID/u);
      await rejected(() => one(`SELECT * FROM public.server_record_reply_speech_channel_v2($1, $2, NULL, '[]'::jsonb)`, [user, fresh]), ['22023'], /VOICE_REQUEST_INVALID/u);
      assert.equal((await record(user, fresh, { ...PERFORMANCE, directions: [{ at: length - 1, text: 'calm' }] })).outcome, 'RECORDED', 'W1 the last offset is inside');
    });

    await report.isolated('R1 the performance read: the owner\'s reply\'s performance, null otherwise', async () => {
      const { user, session, reply } = await voiceReply();
      assert.equal(await readPerformance(user, reply), null, 'R1 null before any record');
      await record(user, reply);
      assert.deepEqual(await readPerformance(user, reply), PERFORMANCE);
      assert.equal(await readPerformance(await human(), reply), null, 'R1 another user reads nothing');
      assert.equal(await readPerformance(user, (await exchange(user, session, { voice: false })).reply), null, 'R1 a typed reply has none');
      await rejected(() => one('SELECT * FROM public.server_read_reply_speech_performance_v1(NULL, $1)', [reply]), ['22023'], /VOICE_REQUEST_INVALID/u);
    });

    await report.isolated('K1 the conversion: an expression-only row becomes one direction at 0 with its sentence; nothing else moves', async () => {
      const a = await voiceReply();
      const b = await voiceReply();
      await owner();
      // The 0187 shape, written as 0187's writer wrote it (the writer itself is retired).
      await q(`INSERT INTO voice_private.reply_speech_hints (assistant_turn_id, user_id, expression, hints) VALUES ($1, $2, 'EMPATHY', '[]'::jsonb)`, [a.reply, a.user]);
      await record(b.user, b.reply);
      await q(STMT_CONVERSION);
      const [converted] = await rows('SELECT expression, performance FROM voice_private.reply_speech_hints WHERE assistant_turn_id = $1', [a.reply]);
      assert.deepEqual(converted, { expression: 'EMPATHY', performance: {
        language: null, sensitive: false, directions: [{ at: 0, text: 'gentle and caring, at a natural pace, not dramatic' }] } });
      assert.deepEqual(await readPerformance(b.user, b.reply), PERFORMANCE, 'K1 a performance is untouched');
      const bare = (await exchange(a.user, a.session)).reply;
      await owner();
      await rejected(() => q(`INSERT INTO voice_private.reply_speech_hints (assistant_turn_id, user_id, hints) VALUES ($1, $2, '[]'::jsonb)`,
        [bare, a.user]), ['23514']);
    });

    await report.isolated('L1 the v1 Listen read keeps working on a v2 row', async () => {
      const { user, reply } = await voiceReply();
      await owner();
      await rows(`SELECT * FROM voice_private.set_voice_launch_capability_v1('PERSONAL_VOICE_NOTE', 'ENABLED', 'SATISFIED', 'verify-0232', 'real-PostgreSQL proof')`);
      const version = await currentVoiceConsentVersion(rows);
      assert.equal((await one('SELECT * FROM public.server_grant_voice_recording_consent_v1($1, $2, $3)', [user, randomUUID(), version])).outcome, 'GRANTED');
      await record(user, reply, PERFORMANCE, [{ offset: 10, word: 'القِدْر' }]);
      assert.deepEqual(await one('SELECT * FROM public.server_read_reply_for_listen_v1($1, $2)', [user, reply]),
        { outcome: 'ELIGIBLE', content: REPLY, expression: 'CALM', hints: [{ offset: 10, word: 'القِدْر' }] });
    });

    await report.isolated('N1 NEGATIVE CONTROL: without the "inside the reply" condition a direction past the end is recorded', async () => {
      const weakened = STMT_V2.replace('CREATE FUNCTION', 'CREATE OR REPLACE FUNCTION')
        .replace(/\n {5}OR EXISTS \(SELECT 1 FROM pg_catalog\.jsonb_array_elements\(p_performance -> 'directions'\) e\(d\)\n {17}WHERE \(e\.d ->> 'at'\)::integer >= char_length\(v_reply\.content\)\)/u, '');
      assert.notEqual(weakened, STMT_V2.replace('CREATE FUNCTION', 'CREATE OR REPLACE FUNCTION'), 'N1 the condition was removed');
      await owner();
      await q(weakened);
      const { user, reply } = await voiceReply();
      assert.equal((await record(user, reply, { ...PERFORMANCE, directions: [{ at: [...REPLY].length + 5, text: 'calm' }] })).outcome, 'RECORDED', 'N1 W1 would fail');
    });

    await report.isolated('N2 NEGATIVE CONTROL: without the offset-order condition decreasing offsets are accepted', async () => {
      const head = '     AND NOT EXISTS (\n       SELECT 1 FROM pg_catalog.jsonb_array_elements(p_performance -> \'directions\') WITH ORDINALITY a(d, i)';
      const at = STMT_SHAPE.indexOf(head);
      assert.ok(at > 0, 'N2 the order condition is present');
      const weakened = `${STMT_SHAPE.slice(0, at).replace('CREATE FUNCTION', 'CREATE OR REPLACE FUNCTION').trimEnd()}\n$$;\n`;
      await owner();
      await q(weakened);
      assert.equal(await valid(REFUSED.find(([why]) => why === 'a decreasing offset')[1]), true, 'N2 P1 would fail');
    });
  } finally {
    await q('ROLLBACK');
  }
}

runVerifier('0232', async (setStage) => {
  await rt.client.connect();
  await q("SET lock_timeout = '10s'");
  await q("SET statement_timeout = '120s'");
  const report = createScenarioReport('0232', { query: q, restore: () => owner() });
  setStage('catalogue');
  await verifyCatalogue(report);
  setStage('behaviour');
  await verifyBehaviour(report);
  report.print();
  report.assertAllPassed();
  const [{ residue }] = await rows(`SELECT (SELECT count(*) FROM voice_private.reply_speech_hints)
      + (SELECT count(*) FROM voice_private.voice_launch_capability_states WHERE feature_flag_state <> 'DISABLED') AS residue`);
  assert.equal(Number(residue), 0, 'the run leaves nothing behind');
}, () => rt.client.end().catch(() => undefined));
