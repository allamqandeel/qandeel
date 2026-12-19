// Real-PostgreSQL verifier for migration 0264 (INTEL-SEMANTIC-REVIEW-01, ARC 1 G2 Closure, package d6, QAN-BL-VOICE-22):
// resuming a call that has been ACTIVE re-checks consent to the CURRENT voice text, as begin (0189) and activation (0191)
// do. Synthetic data only: no provider is called, no object store is touched. Behaviour runs inside one transaction that
// is rolled back.
//
//   C0  catalogue: 0264's one counted edit carried by the live body and reversing exactly; the check runs once, before the
//       epoch moves; every end of the function through the one end path; the resume authority service_role's alone
//   R1  V5 becomes current while a V4-only person's call is ACTIVE: the resume answers CONSENT_REQUIRED, the call is ENDED
//       (SERVER_ENDED) with its recording sealed, the epoch does not move and no lease is renewed - nothing the API could
//       open the recognizer on; after the person agrees to V5 a new call is admitted, activated and resumed (RESUMED)
//   R2  a RECONNECTING call (the phone lost the socket) is checked alike
//   R3  a CONNECTING call resumes as before (its consent is checked at activation by 0191, which then refuses)
//   R4  a person with consent to the current text resumes as before
//   N1  NEGATIVE CONTROL: 0264's edit reversed (the pre-0264 body, in the rolled-back transaction) - R1's resume answers
//       RESUMED under V4 and moves the epoch (R1 would fail)
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import process from 'node:process';
import { createPersonalReplayRuntime, runVerifier } from './replay-personal-verifier-support.mjs';
import { createScenarioReport } from './verifier-scenarios.mjs';
import { currentVoiceConsentVersion, VOICE_CONSENT_V4, VOICE_CONSENT_V5 } from './andeel-voice-0188-anchor.mjs';

export const MIGRATION_0264 = '0264_intel_semantic_review_01_resume_consent_v1.sql';
const RESUME = 'public.server_resume_call_v1(uuid,uuid,uuid)';
const TEXT = readFileSync(new URL(`./migrations/${MIGRATION_0264}`, import.meta.url), 'utf8').replace(/\r\n/gu, '\n');
/** 0264's declared edits of the resume authority, read from the migration text: [{ count, from, to }]. */
const EDITS = [...TEXT.slice(TEXT.indexOf(`SELECT pg_temp.isr01_0264_edit('${RESUME}'`)).matchAll(
  /jsonb_build_object\('count', (\d+),\s*'from', \$e\$([\s\S]*?)\$e\$,\s*'to', \$e\$([\s\S]*?)\$e\$\)/gu)].map((m) => ({ count: Number(m[1]), from: m[2], to: m[3] }));
const reverse0264 = (body) => {
  let out = body.replace(/\r\n/gu, '\n');
  for (const e of [...EDITS].reverse()) {
    assert.equal(out.split(e.to).length - 1, e.count, 'reverse 0264: the edit matches its declared count');
    out = out.split(e.to).join(e.from);
  }
  return out;
};

const rt = createPersonalReplayRuntime(process.env.DATABASE_URL);
const { q, rows, asRole } = rt;
const owner = () => asRole('postgres');

// ------------------------------------------------------------------ helpers
async function server(sql, values = []) {
  await asRole('service_role');
  try { return await rows(sql, values); } finally { await owner(); }
}
const first = async (sql, values = []) => (await server(sql, values))[0];
async function human() {
  const id = randomUUID();
  await rt.provisionHumans([id]);
  await owner();
  return id;
}
async function newSession(user) {
  const id = randomUUID();
  await owner();
  await q("INSERT INTO public.conversation_sessions (id, user_id, status, channel) VALUES ($1, $2, 'ACTIVE', 'TEXT')", [id, user]);
  return id;
}
async function openGates() {
  await owner();
  await rows("SELECT * FROM voice_private.set_voice_launch_capability_v1('PERSONAL_LIVE_CALL', 'ENABLED', 'SATISFIED', 'verify-0264', 'real-PostgreSQL proof')");
}
/** Makes `version` the one current voice text (the catalogue's flag, around its triggers, in the rolled-back transaction). */
async function makeCurrent(version) {
  await owner();
  await q("SET LOCAL session_replication_role = 'replica'");
  await q("UPDATE voice_private.consent_texts SET is_current = false WHERE purpose = 'VOICE_RECORDING' AND is_current");
  await q("UPDATE voice_private.consent_texts SET is_current = true WHERE purpose = 'VOICE_RECORDING' AND version = $1", [version]);
  await q("SET LOCAL session_replication_role = 'origin'");
}
const grant = async (user, version) => (await first('SELECT * FROM public.server_grant_voice_recording_consent_v1($1, $2, $3)', [user, randomUUID(), version])).outcome;
const consentState = async (user) => (await first('SELECT consent_state FROM public.server_voice_consent_state_v1($1)', [user])).consent_state;
async function activeCall(user, session) {
  const [call, client] = [randomUUID(), randomUUID()];
  const begun = await first('SELECT * FROM public.server_begin_call_v1($1, $2, $3, $4)', [user, session, call, client]);
  assert.equal(begun.outcome, 'BEGUN');
  return { call, client, epoch: Number(begun.connection_epoch) };
}
const activate = async (user, c) => (await first('SELECT * FROM public.server_activate_call_v1($1, $2, $3)', [user, c.call, c.epoch])).outcome;
const resume = (user, c) => first(`SELECT * FROM ${RESUME.replace('(uuid,uuid,uuid)', '')}($1, $2, $3)`, [user, c.call, c.client]);
const suspend = async (user, c) => (await first('SELECT * FROM public.server_suspend_call_v1($1, $2, $3)', [user, c.call, c.epoch])).outcome;
const callRow = async (c) => {
  await owner();
  return (await rows(`SELECT c.state, c.end_reason, c.connection_epoch::int AS epoch, c.seat_lease_until, r.recording_state
      FROM voice_private.calls c LEFT JOIN voice_private.recordings r ON r.call_id = c.id WHERE c.id = $1`, [c.call]))[0];
};
/** A person who agreed to V4 while V4 was current, with an ACTIVE call; then V5 becomes current. */
async function v4CallWhenV5BecomesCurrent({ reconnecting = false } = {}) {
  await makeCurrent(VOICE_CONSENT_V4);
  const user = await human();
  const session = await newSession(user);
  assert.equal(await grant(user, VOICE_CONSENT_V4), 'GRANTED');
  const c = await activeCall(user, session);
  assert.equal(await activate(user, c), 'ACTIVE', 'the call is ACTIVE under V4');
  if (reconnecting) assert.equal(await suspend(user, c), 'SUSPENDED');
  await makeCurrent(VOICE_CONSENT_V5);
  assert.equal(await consentState(user), 'VERSION_NOT_CURRENT', 'V5 is current; the person agreed to V4 only');
  return { user, session, c };
}

// ------------------------------------------------------------------ catalogue
async function verifyCatalogue(report) {
  await report.section('C0 the counted edit carried and reversing exactly; the check once, before the epoch moves; one end path; service_role only', async () => {
    await owner();
    assert.equal(EDITS.length, 1, 'one declared edit');
    const live = (await rows('SELECT pg_get_functiondef($1::regprocedure) AS d', [RESUME]))[0].d.replace(/\r\n/gu, '\n');
    assert.equal(live.split(EDITS[0].to).length - 1, 1, 'the live body carries 0264\'s edit');
    assert.ok(!reverse0264(live).includes('0264'), 'it reverses to the pre-0264 body');
    const src = (await rows('SELECT prosrc FROM pg_proc WHERE oid = $1::regprocedure', [RESUME]))[0].prosrc;
    assert.equal(src.split("voice_private.consent_state_v1(p_user_id) <> 'GRANTED_CURRENT'").length - 1, 1, 'the check once');
    assert.ok(src.indexOf('consent_state_v1') < src.indexOf('connection_epoch = c.connection_epoch + 1'), 'before the epoch moves');
    assert.ok(!src.includes("SET state = 'ENDED'") && src.includes("voice_private.end_call_v1(p_call_id, 'SERVER_ENDED', 'RECOVERY')"), 'the one end path');
    for (const [role, can] of [['service_role', true], ['authenticated', false], ['anon', false]]) {
      assert.equal((await rows("SELECT has_function_privilege($1, $2::regprocedure, 'EXECUTE') p", [role, RESUME]))[0].p, can, `${role}`);
    }
  });
}

// ------------------------------------------------------------------ behaviour
async function verifyBehaviour(report) {
  const scenario = async (name, body) => {
    await owner();
    await q('BEGIN');
    try {
      await openGates();
      await report.isolated(name, body);
    } finally { await q('ROLLBACK').catch(() => undefined); }
  };

  await scenario('R1 V5 becomes current while a V4-only person\'s call is ACTIVE: CONSENT_REQUIRED, the call ended and sealed, the epoch unmoved; after V5, RESUMED', async () => {
    const { user, session, c } = await v4CallWhenV5BecomesCurrent();
    const before = await callRow(c);
    const r = await resume(user, c);
    assert.deepEqual([r.outcome, r.call_state, r.connection_epoch, r.recording_id], ['CONSENT_REQUIRED', null, null, null], 'R1 the resume is refused');
    const after = await callRow(c);
    assert.deepEqual([after.state, after.end_reason, after.epoch, after.seat_lease_until], ['ENDED', 'SERVER_ENDED', before.epoch, null],
      'R1 the call ended through the one end path; the epoch did not move; no seat lease');
    assert.notEqual(after.recording_state, 'RECORDING', 'R1 its recording is sealed: no further audio is written');
    assert.equal((await resume(user, c)).outcome, 'ENDED', 'R1 a later resume is told the call ended');
    // The person agrees to V5 (the phone's existing consent sheet), and the next call runs and resumes.
    assert.equal(await grant(user, VOICE_CONSENT_V5), 'GRANTED');
    const next = await activeCall(user, session);
    assert.equal(await activate(user, next), 'ACTIVE');
    const resumed = await resume(user, next);
    assert.deepEqual([resumed.outcome, resumed.call_state, Number(resumed.connection_epoch)], ['RESUMED', 'ACTIVE', next.epoch + 1], 'R1 after V5 the call resumes');
  });

  await scenario('R2 a RECONNECTING call (the socket was lost) is checked alike', async () => {
    const { user, c } = await v4CallWhenV5BecomesCurrent({ reconnecting: true });
    assert.equal((await resume(user, c)).outcome, 'CONSENT_REQUIRED');
    assert.deepEqual([(await callRow(c)).state, (await callRow(c)).end_reason], ['ENDED', 'SERVER_ENDED']);
  });

  await scenario('R3 a CONNECTING call resumes as before; its activation (0191) refuses CONSENT_REQUIRED', async () => {
    await makeCurrent(VOICE_CONSENT_V4);
    const user = await human();
    const session = await newSession(user);
    assert.equal(await grant(user, VOICE_CONSENT_V4), 'GRANTED');
    const c = await activeCall(user, session);
    await makeCurrent(VOICE_CONSENT_V5);
    const r = await resume(user, c);
    assert.deepEqual([r.outcome, r.call_state], ['RESUMED', 'CONNECTING'], 'R3 unchanged for a call never ACTIVE');
    assert.equal(await activate(user, { ...c, epoch: Number(r.connection_epoch) }), 'CONSENT_REQUIRED', 'R3 refused at activation, before any audio');
  });

  await scenario('R4 a person with consent to the current text resumes as before', async () => {
    const user = await human();
    const session = await newSession(user);
    // RE-ANCHORED by ANDEEL FULL IDENTITY MIGRATION-01 (migration 0280, 2026-12-19, the Product Owner's D-1; a declared re-anchor):
    // the current text is VOICE_RECORDING_V6 once 0280 is applied (V5 before); the person agrees to the current one.
    await owner();
    assert.equal(await grant(user, await currentVoiceConsentVersion(rows)), 'GRANTED');
    const c = await activeCall(user, session);
    assert.equal(await activate(user, c), 'ACTIVE');
    assert.equal(await suspend(user, c), 'SUSPENDED');
    const r = await resume(user, c);
    assert.deepEqual([r.outcome, r.call_state, Number(r.connection_epoch)], ['RESUMED', 'ACTIVE', c.epoch + 1]);
  });

  await scenario('N1 NEGATIVE CONTROL: 0264\'s edit reversed - the V4-only person\'s ACTIVE call resumes under V5 (R1 would fail)', async () => {
    await owner();
    const live = (await rows('SELECT pg_get_functiondef($1::regprocedure) AS d', [RESUME]))[0].d;
    await q(reverse0264(live));
    const { user, c } = await v4CallWhenV5BecomesCurrent();
    const r = await resume(user, c);
    assert.deepEqual([r.outcome, r.call_state], ['RESUMED', 'ACTIVE'], 'N1 resumed without the current consent: the API would open the recognizer');
    assert.equal((await callRow(c)).epoch, c.epoch + 1, 'N1 the epoch moved');
  });
}

runVerifier('0264', async (setStage) => {
  await rt.client.connect();
  await q("SET lock_timeout = '10s'");
  await q("SET statement_timeout = '120s'");
  await owner();
  const report = createScenarioReport('0264', { query: q, restore: () => owner() });
  setStage('catalogue');
  await verifyCatalogue(report);
  setStage('behaviour');
  await verifyBehaviour(report);
  report.print();
  report.assertAllPassed();
  await owner();
  const [{ residue }] = await rows(`SELECT (SELECT count(*) FROM voice_private.recording_consents) + (SELECT count(*) FROM voice_private.calls)
      + (SELECT count(*) FROM voice_private.voice_launch_capability_states WHERE feature_flag_state <> 'DISABLED') AS residue`);
  assert.equal(Number(residue), 0, 'the run leaves nothing behind');
}, () => rt.client.end().catch(() => undefined));
