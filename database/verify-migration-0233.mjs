// Real-PostgreSQL verifier for migration 0233 (RECOVERY-01 Task 9, Identity, Capability Awareness & Personal Adaptation):
// the capability availability read composed of the existing gates, and the ONE ledger of what a reply prepared (a
// prepared action, standing-preference changes). Synthetic data only: no provider is called and no text of any real
// conversation exists in this file. Every behaviour scenario runs inside one transaction that is rolled back.
//
//   C0  catalogue: the ledger default-deny (RLS on, postgres-owned, no role's), its three cascading foreign keys and its
//       account erasure coverage; every function postgres-owned and pinned; the private ones no role's, the owner doors
//       authenticated's only, the writer service_role's only
//   C1  the vocabulary: the kinds and bounds the migration accepts are exactly the API catalogue's
//       (apps/api/src/capabilities/qandeel-capability-catalogue.ts)
//   A1  availability: each existing gate, opened and closed through its own operator function, moves exactly its own
//       column; nothing is available while every gate is closed; anon cannot read it and a caller without a subject is
//       refused
//   P1  the action shape: what the API writes is accepted; an unknown kind, an extra or missing field, an out-of-bounds,
//       padded, bracketed or control-character text, a bad part or count is refused
//   W1  the write: once per exchange (first write wins), only for the owner's completed exchange; an invalid request is
//       refused before anything is written
//   W2  "the last N exchanges" resolves to the Personal Replay's own source turns before this exchange; fewer than N
//       gives what exists; none drops the action
//   W4  a live call's USER half is recorded once its reply is generated (the half still GENERATING); another person's
//       half, or an ASSISTANT half, is not
//   W3  preferences go through the 0153 write core: SAVED, then UNCHANGED, two fields chained in one call, the record's
//       version advanced exactly once per change
//   O1  open / dismiss: the owner opens (PROPOSED → OPENED, re-openable), a closed capability is NOT_AVAILABLE_NOW, a
//       dismissed action stays dismissed, another person reaches nothing
//   L1  the list: the owner's own rows only, bounded
//   E1  deleting the exchange's turn deletes its row
//   N1  NEGATIVE CONTROL: a shape without the Public draft's text bound accepts 2001 characters (P1 fails)
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import process from 'node:process';
import { createPersonalReplayRuntime, runVerifier } from './replay-personal-verifier-support.mjs';
import { createScenarioReport } from './verifier-scenarios.mjs';

const rt = createPersonalReplayRuntime(process.env.DATABASE_URL);
const { q, rows, asRole } = rt;
const owner = () => asRole('postgres');
const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8').replace(/\r\n/gu, '\n');
const M0233 = read('./migrations/0233_recovery_01_task_09_identity_capabilities_adaptation_v1.sql');
const CATALOGUE = read('../apps/api/src/capabilities/qandeel-capability-catalogue.ts');

const TABLE = 'public.qandeel_reply_intents';
const WRITER = 'public.server_record_reply_intents_v1(uuid,uuid,jsonb,jsonb)';
const DOORS = ['public.read_my_qandeel_capability_availability_v1()', 'public.list_my_reply_intents_v1(uuid[])',
  'public.open_my_reply_action_v1(uuid)', 'public.dismiss_my_reply_action_v1(uuid)'];
const PRIVATE = ['qandeel_reply_intent_private.availability_v1()', 'qandeel_reply_intent_private.text_ok_v1(jsonb,integer)',
  'qandeel_reply_intent_private.action_valid_v1(text,jsonb)', 'qandeel_reply_intent_private.action_available_v1(text)'];
const NAVIGATION = ['OPEN_CONVERSATIONS', 'OPEN_MY_WORLD', 'OPEN_UNDERSTANDING', 'OPEN_REPLY_PREFERENCES', 'OPEN_INTRODUCTIONS'];

function statement(text, head, end) {
  const start = text.indexOf(head);
  assert.ok(start >= 0 && text.indexOf(head, start + 1) < 0, `exactly one ${head.slice(0, 80)}`);
  const stop = text.indexOf(end, start);
  assert.ok(stop > start, `the end of ${head.slice(0, 80)}`);
  return text.slice(start, stop + end.length);
}
const STMT_SHAPE = statement(M0233, 'CREATE FUNCTION qandeel_reply_intent_private.action_valid_v1(', '$$;\n');

// ------------------------------------------------------------------ helpers
async function server(sql, values = []) {
  await asRole('service_role');
  const result = await rows(sql, values);
  await owner();
  return result;
}
async function as(uid, sql, values = []) {
  await asRole('authenticated', uid);
  const result = await rows(sql, values);
  await owner();
  return result;
}
const rejected = (operation, codes, message = null) => rt.rejected(operation, codes, message);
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
async function turn(user, session, { role, content, source = null, status = 'COMPLETED' }) {
  const id = randomUUID();
  await owner();
  await q(`INSERT INTO public.conversation_turns (id, session_id, user_id, role, status, content, processing_path, routing_reason, source_turn_id, completed_at, created_at)
           VALUES ($1, $2, $3, $4, $5, $6, 'FAST', 'RUNTIME_ROUTING_V2_FAST_DEFAULT', $7, clock_timestamp(), clock_timestamp())`,
  [id, session, user, role, status, content, source]);
  return id;
}
/** A completed typed exchange: the user turn and the reply to it. */
async function exchange(user, session) {
  const userTurn = await turn(user, session, { role: 'USER', content: 'سؤال' });
  return { userTurn, reply: await turn(user, session, { role: 'ASSISTANT', content: 'رد', source: userTurn }) };
}
async function person() {
  const user = await human();
  const session = await newSession(user);
  return { user, session };
}
const write = async (user, source, action, preferences = []) =>
  (await server('SELECT * FROM public.server_record_reply_intents_v1($1, $2, $3::jsonb, $4::jsonb)',
    [user, source, action === null ? null : JSON.stringify(action), JSON.stringify(preferences)]))[0];
const valid = async (kind, params) =>
  (await rows('SELECT qandeel_reply_intent_private.action_valid_v1($1, $2::jsonb) AS ok', [kind, JSON.stringify(params)]))[0].ok;
const availability = async (uid) => (await as(uid, 'SELECT * FROM public.read_my_qandeel_capability_availability_v1()'))[0];
const open = async (uid, source) => (await as(uid, 'SELECT * FROM public.open_my_reply_action_v1($1)', [source]))[0];
const dismiss = async (uid, source) => (await as(uid, 'SELECT * FROM public.dismiss_my_reply_action_v1($1)', [source]))[0].outcome;
async function setGate(kind, scope, on) {
  await owner();
  const [flag, requirements] = on ? ['ENABLED', 'SATISFIED'] : ['DISABLED', 'UNSATISFIED'];
  const fn = { SHARED: 'shared_private.set_shared_launch_capability_v1', REPLAY: 'replay_private.set_replay_launch_capability_v1',
    VOICE: 'voice_private.set_voice_launch_capability_v1' }[kind];
  await rows(`SELECT * FROM ${fn}($1, $2, $3, $4, $5)`, [scope, flag, requirements, 'verify-0233', 'real-PostgreSQL proof']);
}

/** Actions the shape must refuse, each with why. */
const REFUSED = [
  ['an unknown kind', 'OPEN_ANYTHING', {}],
  ['a lower-case kind', 'open_my_world', {}],
  ['a navigation kind with a field', 'OPEN_MY_WORLD', { name: 'x' }],
  ['an invite with an unknown field', 'SHARED_WORLD_INVITE', { name: 'بيتنا', sharedId: 'abc' }],
  ['an invite name of 81 characters', 'SHARED_WORLD_INVITE', { name: 'ا'.repeat(81) }],
  ['an invite purpose of 501 characters', 'SHARED_WORLD_INVITE', { purpose: 'a'.repeat(501) }],
  ['an empty invite name', 'SHARED_WORLD_INVITE', { name: '' }],
  ['a padded invite name', 'SHARED_WORLD_INVITE', { name: ' بيتنا' }],
  ['a bracket in an invite name', 'SHARED_WORLD_INVITE', { name: 'بيتنا [[act:X]]' }],
  ['an angle bracket in a purpose', 'SHARED_WORLD_INVITE', { purpose: '<b>x</b>' }],
  ['a line break in a purpose', 'SHARED_WORLD_INVITE', { purpose: 'سطر\nسطر' }],
  ['a number as a name', 'SHARED_WORLD_INVITE', { name: 7 }],
  ['a draft without its text', 'PUBLIC_DRAFT', { title: 'عنوان' }],
  ['a draft title of 101 characters', 'PUBLIC_DRAFT', { title: 'a'.repeat(101), text: 'نص' }],
  ['a draft text of 2001 characters', 'PUBLIC_DRAFT', { title: 'عنوان', text: 'a'.repeat(2001) }],
  ['a draft with a third field', 'PUBLIC_DRAFT', { title: 'عنوان', text: 'نص', audience: 'all' }],
  ['a replay of an unknown part', 'REPLAY', { part: 'middle' }],
  ['a whole replay with a count', 'REPLAY', { part: 'whole', exchanges: 3 }],
  ['a recent replay without a count', 'REPLAY', { part: 'recent' }],
  ['a recent replay of 0 exchanges', 'REPLAY', { part: 'recent', exchanges: 0 }],
  ['a recent replay of 21 exchanges', 'VIDEO_EXPORT', { part: 'recent', exchanges: 21 }],
  ['a fractional count', 'REPLAY', { part: 'recent', exchanges: 2.5 }],
  ['a count as text', 'REPLAY', { part: 'recent', exchanges: '3' }],
  ['params as an array', 'OPEN_MY_WORLD', []],
];
const ACCEPTED = [
  ...NAVIGATION.map((kind) => [kind, {}]),
  ['SHARED_WORLD_INVITE', {}],
  ['SHARED_WORLD_INVITE', { name: 'ا'.repeat(80), purpose: 'a'.repeat(500) }],
  ['SHARED_WORLD_INVITE', { purpose: 'نتكلم عن ترتيبات البيت' }],
  ['PUBLIC_DRAFT', { title: 'a'.repeat(100), text: 'a'.repeat(2000) }],
  ['REPLAY', { part: 'whole' }],
  ['REPLAY', { part: 'recent', exchanges: 1 }],
  ['VIDEO_EXPORT', { part: 'recent', exchanges: 20 }],
];

// ------------------------------------------------------------------ catalogue
async function verifyCatalogue(report) {
  await report.section('C0 the ledger default-deny, cascading and covered; every function owned, pinned and granted as promised', async () => {
    const [t] = await rows(`SELECT c.relrowsecurity AS rls, pg_get_userbyid(c.relowner) AS owner FROM pg_class c WHERE c.oid = $1::regclass`, [TABLE]);
    assert.deepEqual(t, { rls: true, owner: 'postgres' });
    assert.deepEqual(await rows('SELECT polname FROM pg_policy WHERE polrelid = $1::regclass', [TABLE]), [], 'C0 no policy');
    for (const role of ['anon', 'authenticated', 'service_role']) {
      const [{ any }] = await rows(`SELECT has_table_privilege($1, $2, 'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER') AS any`, [role, TABLE]);
      assert.equal(any, false, `C0 ${role} has no privilege on the ledger`);
      const [{ usage }] = await rows(`SELECT has_schema_privilege($1, 'qandeel_reply_intent_private', 'USAGE') AS usage`, [role]);
      assert.equal(usage, false, `C0 ${role} cannot use the private schema`);
    }
    const fks = await rows(`SELECT conname, confdeltype FROM pg_constraint WHERE conrelid = $1::regclass AND contype = 'f' ORDER BY conname`, [TABLE]);
    assert.deepEqual(fks, [{ conname: 'qandeel_reply_intents_session_fk', confdeltype: 'c' },
      { conname: 'qandeel_reply_intents_turn_fk', confdeltype: 'c' }, { conname: 'qandeel_reply_intents_user_fk', confdeltype: 'c' }]);
    assert.deepEqual(await rows(`SELECT coverage FROM account_erasure_private.coverage_registry WHERE relation = 'qandeel_reply_intents'`),
      [{ coverage: 'ACCOUNT_CASCADE' }]);
    const grants = [...PRIVATE.map((sig) => [sig, []]), ...DOORS.map((sig) => [sig, ['authenticated']]), [WRITER, ['service_role']]];
    for (const [sig, roles] of grants) {
      const [f] = await rows(`SELECT pg_get_userbyid(p.proowner) AS owner, p.proconfig AS config,
          EXISTS (SELECT 1 FROM aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a WHERE a.grantee = 0) AS to_public
          FROM pg_proc p WHERE p.oid = $1::regprocedure`, [sig]);
      assert.equal(f.owner, 'postgres', `C0 ${sig} owner`);
      assert.deepEqual(f.config, ['search_path=""'], `C0 ${sig} pinned`);
      assert.equal(f.to_public, false, `C0 ${sig} not PUBLIC`);
      for (const role of ['anon', 'authenticated', 'service_role']) {
        const [{ allowed }] = await rows(`SELECT has_function_privilege($1, $2, 'EXECUTE') AS allowed`, [role, sig]);
        assert.equal(allowed, roles.includes(role), `C0 ${role} on ${sig}`);
      }
    }
    const created = [...M0233.matchAll(/^CREATE FUNCTION ([a-z_]+\.[a-z_0-9]+)\(/gmu)].map((m) => m[1]).sort();
    assert.deepEqual(created, [...PRIVATE, ...DOORS, WRITER].map((s) => s.replace(/\(.*$/u, '')).sort(), 'C0 exactly these functions');
  });

  await report.section('C1 the vocabulary is the API catalogue\'s: the same kinds, the same bounds', async () => {
    const block = CATALOGUE.slice(CATALOGUE.indexOf('export const QANDEEL_ACTION_KINDS'), CATALOGUE.indexOf('] as const;', CATALOGUE.indexOf('export const QANDEEL_ACTION_KINDS')));
    const apiKinds = [...block.matchAll(/'([A-Z_]+)'/gu)].map((m) => m[1]).sort();
    const sqlKinds = [...new Set([...STMT_SHAPE.matchAll(/'([A-Z][A-Z_]+)'/gu)].map((m) => m[1]))].sort();
    assert.deepEqual(sqlKinds, apiKinds, 'C1 the same kinds');
    for (const [field, max] of [['name', 80], ['purpose', 500], ['title', 100], ['text', 2000]]) {
      assert.match(CATALOGUE, new RegExp(`${field}: \\{ kind: 'TEXT', max: ${max},`, 'u'), `C1 the API bounds ${field} at ${max}`);
      assert.match(STMT_SHAPE, new RegExp(`p_params -> '${field}', ${max}\\)`, 'u'), `C1 the migration bounds ${field} at ${max}`);
    }
    assert.match(CATALOGUE, /exchanges: \{ kind: 'COUNT', min: 1, max: 20,/u, 'C1 the API bounds exchanges at 1..20');
    assert.match(STMT_SHAPE, /BETWEEN 1 AND 20\)/u, 'C1 the migration bounds exchanges at 1..20');
  });
}

// ------------------------------------------------------------------ behaviour
async function verifyBehaviour(report) {
  await q('BEGIN');
  try {
    await report.isolated('A1 availability: each existing gate moves exactly its own column', async () => {
      const { user } = await person();
      // The Public World entry is the person's own admission (0142), not a launch gate: whatever it answers, this answers.
      const entry = (await as(user, 'SELECT * FROM public.read_public_world_entry_v1()'))[0]?.verdict === 'ALLOW';
      const closed = { shared_invitation: false, shared_birth: false, replay_creation: false, voice_notes: false,
        live_call: false, introductions: false, public_entry: entry };
      for (const [kind, scope] of [['SHARED', 'SHARED_DIRECT_INVITATION'], ['SHARED', 'SHARED_DIRECT_WORLD_BIRTH'],
        ['REPLAY', 'PERSONAL_REPLAY'], ['VOICE', 'PERSONAL_VOICE_NOTE'], ['VOICE', 'PERSONAL_LIVE_CALL']]) await setGate(kind, scope, false);
      assert.deepEqual(await availability(user), closed, 'A1 nothing while every gate is closed');
      for (const [kind, scope, column] of [['SHARED', 'SHARED_DIRECT_INVITATION', 'shared_invitation'],
        ['SHARED', 'SHARED_DIRECT_WORLD_BIRTH', 'shared_birth'], ['REPLAY', 'PERSONAL_REPLAY', 'replay_creation'],
        ['VOICE', 'PERSONAL_VOICE_NOTE', 'voice_notes'], ['VOICE', 'PERSONAL_LIVE_CALL', 'live_call']]) {
        await setGate(kind, scope, true);
        assert.deepEqual(await availability(user), { ...closed, [column]: true }, `A1 ${scope} opens ${column} only`);
        await setGate(kind, scope, false);
      }
      await asRole('anon');
      await rejected(() => rows('SELECT * FROM public.read_my_qandeel_capability_availability_v1()'), ['42501']);
      await owner();
      await asRole('authenticated', null);
      await rejected(() => rows('SELECT * FROM public.read_my_qandeel_capability_availability_v1()'), ['42501'], /QANDEEL_AUTHENTICATION_REQUIRED/u);
      await owner();
    });

    await report.isolated('P1 the action shape accepts what the API writes and refuses the rest', async () => {
      for (const [kind, params] of ACCEPTED) assert.equal(await valid(kind, params), true, `P1 accepted ${kind} ${JSON.stringify(params).slice(0, 60)}`);
      for (const [why, kind, params] of REFUSED) assert.equal(await valid(kind, params), false, `P1 refused: ${why}`);
    });

    await report.isolated('W1 the write: once per exchange, only the owner\'s completed exchange, validated', async () => {
      const { user, session } = await person();
      const { userTurn } = await exchange(user, session);
      const invite = { kind: 'SHARED_WORLD_INVITE', params: { name: 'بيتنا', purpose: 'ترتيبات البيت' } };
      assert.deepEqual(await write(user, userTurn, invite), { outcome: 'RECORDED', action_kind: 'SHARED_WORLD_INVITE',
        action_params: invite.params, action_state: 'PROPOSED', preference_outcomes: [] });
      const again = await write(user, userTurn, { kind: 'OPEN_MY_WORLD', params: {} }, [{ field: 'HUMOUR', value: 'WELCOME' }]);
      assert.deepEqual(again, { outcome: 'ALREADY_RECORDED', action_kind: 'SHARED_WORLD_INVITE', action_params: invite.params,
        action_state: 'PROPOSED', preference_outcomes: [] }, 'W1 the first write stands');
      assert.equal((await rows('SELECT count(*)::int AS n FROM public.interaction_preferences WHERE user_id = $1', [user]))[0].n, 0, 'W1 the retry applied nothing');
      const stranger = await human();
      assert.equal((await write(stranger, (await exchange(user, session)).userTurn, { kind: 'OPEN_MY_WORLD', params: {} })).outcome, 'SOURCE_NOT_READY');
      const pending = await turn(user, session, { role: 'USER', content: 'لسه', status: 'GENERATING' });
      assert.equal((await write(user, pending, { kind: 'OPEN_MY_WORLD', params: {} })).outcome, 'SOURCE_NOT_READY');
      const unanswered = await turn(user, session, { role: 'USER', content: 'من غير رد' });
      assert.equal((await write(user, unanswered, { kind: 'OPEN_MY_WORLD', params: {} })).outcome, 'SOURCE_NOT_READY', 'W1 no completed reply yet');
      const fresh = (await exchange(user, session)).userTurn;
      for (const [why, action, prefs] of [
        ['nothing to record', null, []],
        ['an unknown kind', { kind: 'DELETE_ACCOUNT', params: {} }, []],
        ['an action with a third key', { kind: 'OPEN_MY_WORLD', params: {}, url: 'https://x' }, []],
        ['an invalid param', { kind: 'PUBLIC_DRAFT', params: { title: 'x' } }, []],
        ['five preferences', null, ['REPLY_LENGTH', 'HUMOUR', 'EXPLANATION_STYLE', 'REPLY_LANGUAGE', 'HUMOUR'].map((field) => ({ field, value: 'DEFAULT' }))],
        ['one field twice', null, [{ field: 'HUMOUR', value: 'WELCOME' }, { field: 'HUMOUR', value: 'DECLINED' }]],
        ['a preference with a third key', null, [{ field: 'HUMOUR', value: 'WELCOME', temporary: true }]],
        ['an unknown preference value', null, [{ field: 'HUMOUR', value: 'SARCASTIC' }]],
      ]) await rejected(() => write(user, fresh, action, prefs), ['22023']).catch((error) => { throw new Error(`W1 refused: ${why}: ${error.message}`); });
      assert.equal((await rows(`SELECT count(*)::int AS n FROM ${TABLE} WHERE source_turn_id = $1`, [fresh]))[0].n, 0, 'W1 nothing was written');
      assert.equal((await rows('SELECT count(*)::int AS n FROM public.interaction_preferences WHERE user_id = $1', [user]))[0].n, 0, 'W1 no preference was written');
    });

    await report.isolated('W2 "the last N exchanges" are the Personal Replay\'s own turns before this exchange', async () => {
      const { user, session } = await person();
      const earlier = [];
      for (let i = 0; i < 3; i += 1) earlier.push(await exchange(user, session));
      const here = await exchange(user, session);
      const recorded = await write(user, here.userTurn, { kind: 'REPLAY', params: { part: 'recent', exchanges: 2 } });
      assert.equal(recorded.outcome, 'RECORDED');
      const range = async (source) => (await rows(`SELECT replay_first_turn_id AS first, replay_last_turn_id AS last FROM ${TABLE} WHERE source_turn_id = $1`, [source]))[0];
      assert.deepEqual(await range(here.userTurn), { first: earlier[1].userTurn, last: earlier[2].reply }, 'W2 the two exchanges before this one');
      const more = await exchange(user, session);
      await write(user, more.userTurn, { kind: 'VIDEO_EXPORT', params: { part: 'recent', exchanges: 20 } });
      assert.deepEqual(await range(more.userTurn), { first: earlier[0].userTurn, last: here.reply }, 'W2 fewer than N gives what exists');
      const whole = await exchange(user, session);
      await write(user, whole.userTurn, { kind: 'REPLAY', params: { part: 'whole' } });
      assert.deepEqual(await range(whole.userTurn), { first: null, last: null }, 'W2 the whole conversation names no range');
      const alone = await person();
      const first = await exchange(alone.user, alone.session);
      assert.deepEqual(await write(alone.user, first.userTurn, { kind: 'REPLAY', params: { part: 'recent', exchanges: 3 } }),
        { outcome: 'NOTHING_RECORDED', action_kind: null, action_params: null, action_state: null, preference_outcomes: [] }, 'W2 no earlier exchange: no action');
      const solo = await person();
      const only = await exchange(solo.user, solo.session);
      const kept = await write(solo.user, only.userTurn, { kind: 'REPLAY', params: { part: 'recent', exchanges: 1 } }, [{ field: 'REPLY_LENGTH', value: 'ALWAYS_BRIEF' }]);
      assert.equal(kept.action_kind, null, 'W2 the action is dropped');
      assert.deepEqual(kept.preference_outcomes, [{ field: 'REPLY_LENGTH', value: 'ALWAYS_BRIEF', outcome: 'SAVED' }], 'W2 the preference still stands');
    });

    await report.isolated('W4 a live call\'s USER half is recorded while the call completes it', async () => {
      const { user, session } = await person();
      await exchange(user, session);
      const call = randomUUID();
      await owner();
      await q(`INSERT INTO voice_private.calls (id, user_id, session_id, client_instance_id, state, connection_epoch, connect_deadline, seat_lease_until)
               VALUES ($1, $2, $3, $4, 'CONNECTING', 1, clock_timestamp() + interval '1 minute', clock_timestamp() + interval '1 minute')`,
      [call, user, session, randomUUID()]);
      const half = await turn(user, session, { role: 'USER', content: 'سؤال في المكالمة', status: 'GENERATING' });
      await q(`INSERT INTO public.conversation_call_turns (turn_id, user_id, session_id, call_id, call_turn_index, turn_role, turn_channel)
               VALUES ($1, $2, $3, $4, 1, 'USER', 'SPEECH')`, [half, user, session, call]);
      const stranger = await human();
      assert.equal((await write(stranger, half, { kind: 'OPEN_MY_WORLD', params: {} })).outcome, 'SOURCE_NOT_READY', 'W4 not another person\'s half');
      const recorded = await write(user, half, { kind: 'REPLAY', params: { part: 'recent', exchanges: 1 } });
      assert.equal(recorded.outcome, 'RECORDED', `W4 the call half is recorded: ${JSON.stringify(recorded)}`);
      assert.equal(recorded.action_state, 'PROPOSED');
      const typedPending = await turn(user, session, { role: 'USER', content: 'لسه', status: 'GENERATING' });
      assert.equal((await write(user, typedPending, { kind: 'OPEN_MY_WORLD', params: {} })).outcome, 'SOURCE_NOT_READY', 'W4 a typed turn still needs its completed reply');
    });

    await report.isolated('W3 preferences through the 0153 write core: SAVED, UNCHANGED, chained, one version per change', async () => {
      const { user, session } = await person();
      const a = await exchange(user, session);
      const two = [{ field: 'REPLY_LANGUAGE', value: 'EGYPTIAN_ARABIC' }, { field: 'HUMOUR', value: 'DECLINED' }];
      assert.deepEqual((await write(user, a.userTurn, null, two)).preference_outcomes, two.map((p) => ({ ...p, outcome: 'SAVED' })));
      const record = async () => (await rows('SELECT reply_language, humour, version FROM public.interaction_preferences WHERE user_id = $1', [user]))[0];
      assert.deepEqual(await record(), { reply_language: 'EGYPTIAN_ARABIC', humour: 'DECLINED', version: 2 });
      const b = await exchange(user, session);
      assert.deepEqual((await write(user, b.userTurn, null, [{ field: 'HUMOUR', value: 'DECLINED' }, { field: 'REPLY_LANGUAGE', value: 'DEFAULT' }])).preference_outcomes,
        [{ field: 'HUMOUR', value: 'DECLINED', outcome: 'UNCHANGED' }, { field: 'REPLY_LANGUAGE', value: 'DEFAULT', outcome: 'SAVED' }]);
      assert.deepEqual(await record(), { reply_language: 'DEFAULT', humour: 'DECLINED', version: 3 }, 'W3 DEFAULT returns the field to automatic');
    });

    await report.isolated('O1 open and dismiss: the owner\'s, re-checked now, a dismissal final', async () => {
      const { user, session } = await person();
      await exchange(user, session);
      const replay = await exchange(user, session);
      await write(user, replay.userTurn, { kind: 'REPLAY', params: { part: 'recent', exchanges: 1 } });
      await setGate('REPLAY', 'PERSONAL_REPLAY', false);
      assert.equal((await open(user, replay.userTurn)).outcome, 'NOT_AVAILABLE_NOW', 'O1 a closed capability does not open');
      assert.equal((await rows(`SELECT action_state FROM ${TABLE} WHERE source_turn_id = $1`, [replay.userTurn]))[0].action_state, 'PROPOSED');
      await setGate('REPLAY', 'PERSONAL_REPLAY', true);
      const opened = await open(user, replay.userTurn);
      assert.equal(opened.outcome, 'OPENED');
      assert.equal(opened.session_id, session);
      assert.deepEqual(opened.action_params, { part: 'recent', exchanges: 1 });
      assert.ok(opened.replay_first_turn_id && opened.replay_last_turn_id, 'O1 the range comes with it');
      assert.equal((await open(user, replay.userTurn)).outcome, 'OPENED', 'O1 re-openable');
      assert.equal((await rows(`SELECT action_state FROM ${TABLE} WHERE source_turn_id = $1`, [replay.userTurn]))[0].action_state, 'OPENED');
      const stranger = await human();
      assert.deepEqual(await open(stranger, replay.userTurn), { outcome: 'UNAVAILABLE', action_kind: null, action_params: null,
        session_id: null, replay_first_turn_id: null, replay_last_turn_id: null }, 'O1 another person reaches nothing');
      assert.equal(await dismiss(stranger, replay.userTurn), 'UNAVAILABLE');
      assert.equal(await dismiss(user, replay.userTurn), 'DISMISSED');
      assert.equal(await dismiss(user, replay.userTurn), 'ALREADY_DISMISSED');
      assert.equal((await open(user, replay.userTurn)).outcome, 'DISMISSED', 'O1 a dismissed action stays dismissed');
      const nav = await exchange(user, session);
      await write(user, nav.userTurn, { kind: 'OPEN_UNDERSTANDING', params: {} });
      assert.equal((await open(user, nav.userTurn)).outcome, 'OPENED', 'O1 a navigation opens with every gate closed');
      const prefOnly = await exchange(user, session);
      await write(user, prefOnly.userTurn, null, [{ field: 'REPLY_LENGTH', value: 'ALWAYS_BRIEF' }]);
      assert.equal((await open(user, prefOnly.userTurn)).outcome, 'UNAVAILABLE', 'O1 a preference-only row has no action');
      await setGate('REPLAY', 'PERSONAL_REPLAY', false);
    });

    await report.isolated('L1 the list: the owner\'s own rows only, bounded', async () => {
      const a = await person();
      const b = await person();
      const mine = await exchange(a.user, a.session);
      const theirs = await exchange(b.user, b.session);
      await write(a.user, mine.userTurn, { kind: 'OPEN_MY_WORLD', params: {} });
      await write(b.user, theirs.userTurn, { kind: 'OPEN_MY_WORLD', params: {} });
      const listed = await as(a.user, 'SELECT * FROM public.list_my_reply_intents_v1($1::uuid[])', [[mine.userTurn, theirs.userTurn]]);
      assert.deepEqual(listed, [{ source_turn_id: mine.userTurn, action_kind: 'OPEN_MY_WORLD', action_params: {}, action_state: 'PROPOSED', preference_outcomes: [] }]);
      await asRole('authenticated', a.user);
      await rejected(() => rows('SELECT * FROM public.list_my_reply_intents_v1($1::uuid[])', [Array.from({ length: 101 }, () => randomUUID())]), ['22023']);
      await owner();
    });

    await report.isolated('E1 deleting the exchange\'s turn deletes its row', async () => {
      const { user, session } = await person();
      const { userTurn, reply } = await exchange(user, session);
      await write(user, userTurn, { kind: 'OPEN_MY_WORLD', params: {} });
      await owner();
      await q('DELETE FROM public.conversation_turns WHERE id = ANY ($1::uuid[])', [[reply, userTurn]]);
      assert.equal((await rows(`SELECT count(*)::int AS n FROM ${TABLE} WHERE source_turn_id = $1`, [userTurn]))[0].n, 0);
    });

    await report.isolated('N1 NEGATIVE CONTROL: without the Public draft\'s text bound 2001 characters are accepted', async () => {
      const weakened = STMT_SHAPE.replace('CREATE FUNCTION', 'CREATE OR REPLACE FUNCTION')
        .replace("qandeel_reply_intent_private.text_ok_v1(p_params -> 'text', 2000)", "qandeel_reply_intent_private.text_ok_v1(p_params -> 'text', 100000)");
      assert.notEqual(weakened, STMT_SHAPE.replace('CREATE FUNCTION', 'CREATE OR REPLACE FUNCTION'), 'N1 the bound was removed');
      await owner();
      await q(weakened);
      assert.equal(await valid('PUBLIC_DRAFT', { title: 'عنوان', text: 'a'.repeat(2001) }), true, 'N1 P1 would fail');
    });
  } finally {
    await q('ROLLBACK');
  }
}

runVerifier('0233', async (setStage) => {
  await rt.client.connect();
  await q("SET lock_timeout = '10s'");
  await q("SET statement_timeout = '120s'");
  const report = createScenarioReport('0233', { query: q, restore: () => owner() });
  setStage('catalogue');
  await verifyCatalogue(report);
  setStage('behaviour');
  await verifyBehaviour(report);
  report.print();
  report.assertAllPassed();
  const [{ residue }] = await rows(`SELECT count(*)::int AS residue FROM ${TABLE}`);
  assert.equal(residue, 0, 'the run leaves nothing behind');
}, () => rt.client.end().catch(() => undefined));
