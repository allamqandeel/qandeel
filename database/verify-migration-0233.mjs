// Real-PostgreSQL verifier for migration 0233 (RECOVERY-01 Task 9, Identity, Capability Awareness & Personal Adaptation,
// with its v1.1 corrective round): the capability availability read composed of the existing gates and this
// conversation's topics, and the ONE ledger of what a reply prepared (a prepared action resolved against the person's own
// data, standing-preference changes, the Shared World preparation that follows its invitation). Synthetic data only: no
// provider is called and no text of any real conversation exists in this file. Every behaviour scenario runs inside one
// transaction that is rolled back.
//
//   C0  catalogue: the ledger default-deny (RLS on, postgres-owned, no role's), its four cascading foreign keys and its
//       account erasure coverage; every function postgres-owned and pinned; the private ones no role's, the owner doors
//       authenticated's only, the writer service_role's only
//   C1  the vocabulary: the kinds and bounds the migration accepts are exactly the API catalogue's
//       (apps/api/src/capabilities/andeel-capability-catalogue.ts)
//   A1  availability: each existing gate, opened and closed through its own operator function, moves exactly its own
//       column; nothing is available while every gate is closed; anon cannot read it and a caller without a subject is
//       refused
//   T1  this conversation's topics: the person's rename first, else ANDEEL's name, latest first, at most 8; another
//       person's conversation names nothing
//   P1  the action shape: what the API writes is accepted; an unknown kind, an extra or missing field, an out-of-bounds,
//       padded, bracketed or control-character text, a bad part or count, an id instead of a name is refused
//   W1  the write: once per exchange (first write wins), only for the owner's completed exchange; an invalid request is
//       refused before anything is written
//   W2  "the last N exchanges" resolves to the Personal Replay's own source turns before this exchange; fewer than N
//       gives what exists; none drops the action
//   W4  a live call's USER half is recorded once its reply is generated (the half still GENERATING); another person's
//       half, or a typed turn without its reply, is not
//   W5  a named topic resolves to the ONE topic it means: its exchanges in this conversation as a Replay range (the
//       request's own exchange excluded), another conversation's when it was discussed only there, the person's rename
//       winning; an ambiguous or unknown name is UNRESOLVED for a Replay (the person chooses) and not prepared at all for
//       a conversation / topic target; another person's topic is never found
//   W3  v1.2 (FIX-1): a reply's preference is PROPOSED and changes nothing until the person confirms it; confirming applies
//       each one ONCE through the 0153 write core, chained, against the version the TURN read (SAVED, UNCHANGED); a
//       Settings change made since makes it STALE (never overwritten); dismissing changes nothing; words the person did
//       not say in this message are UNGROUNDED and never offered; another person, or an unheard call reply, confirms nothing
//   W6  v1.2 (FIX-5): an action the reply tried to prepare that could not be prepared is recorded NOT PREPARED (an unusable
//       marker, nothing before this exchange, a target naming nothing certain) and listed so
//   W7  v1.2 (FIX-3): part `choose` is UNRESOLVED with no range; a resolved topic is kept under the person's own name.
//       Closure (R3a): a recent or topic part is grounded in the person's message — the words the reply cites (`said`,
//       contextual references included) or the topic's name — else it becomes `choose`; the cited words are not kept;
//       a range of more exchanges than the conversation holds becomes `choose` (never an invented range)
//   O1  open / dismiss: the owner opens (PROPOSED → OPENED, re-openable), a closed capability is NOT_AVAILABLE_NOW, a
//       dismissed action stays dismissed, another person reaches nothing, and a live-call reply that was not delivered
//       completely opens nothing
//   S1  the Shared World preparation through the REAL lifecycle (sealed Shared ID, invitation, decline, acceptance):
//       bound to the invitation command, WAITING while the invitation is pending or declined (nothing about it is
//       revealed), the World's id once it is born and the person is its member, settled once; a dismissed action and
//       another person's command bind or reveal nothing
//   L1  the list: the owner's own rows only, bounded
//   E1  deleting the exchange's turn deletes its row
//   N1  NEGATIVE CONTROL: a shape without the Public draft's text bound accepts 2001 characters (P1 fails)
//   N2  NEGATIVE CONTROL: a writer that skips the "said" grounding offers a preference the person never asked for (W3 fails)
//   N3  NEGATIVE CONTROL: a confirmation compared with the version NOW instead of the TURN's overwrites a newer Settings
//       choice (W3 fails)
//   N4  NEGATIVE CONTROL: a writer without the grounding presents a part the person's words never pointed to as resolved
//       (W7 fails)
//   N5  NEGATIVE CONTROL: a writer without the conversation-size bound turns a count nobody said into a range (W2 fails)
import assert from 'node:assert/strict';
import { randomBytes, randomInt, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import process from 'node:process';
import { createPersonalReplayRuntime, runVerifier } from './replay-personal-verifier-support.mjs';
import { createScenarioReport } from './verifier-scenarios.mjs';
// RE-ANCHORED by ANDEEL FULL IDENTITY MIGRATION-01 (0279, declared): historical migration text is read under the live identity
// (asLive: the 0279 name map once 0279 is applied, unchanged before), so it compares with the renamed live catalogue.
import { asLive } from './andeel-identity-0279.mjs';

const rt = createPersonalReplayRuntime(process.env.DATABASE_URL);
const { q, rows, asRole } = rt;
const owner = () => asRole('postgres');
const read = (path) => { const text = readFileSync(new URL(path, import.meta.url), 'utf8').replace(/\r\n/gu, '\n'); return path.includes('migrations/') ? asLive(text) : text; };
const M0233 = read('./migrations/0233_recovery_01_task_09_identity_capabilities_adaptation_v1.sql');
const CATALOGUE = read('../apps/api/src/capabilities/andeel-capability-catalogue.ts');

const TABLE = 'public.andeel_reply_intents';
const WRITER = 'public.server_record_reply_intents_v1(uuid,uuid,jsonb,jsonb,integer,boolean)';
const DOORS = ['public.read_my_andeel_capability_availability_v1(uuid)', 'public.list_my_reply_intents_v1(uuid[])',
  'public.open_my_reply_action_v1(uuid)', 'public.dismiss_my_reply_action_v1(uuid)',
  'public.bind_my_prepared_world_suggestion_v1(uuid,uuid,text,text)', 'public.list_my_prepared_world_suggestions_v1()',
  'public.settle_my_prepared_world_suggestion_v1(uuid,text)', 'public.confirm_my_reply_preferences_v1(uuid)',
  'public.dismiss_my_reply_preferences_v1(uuid)'];
const PRIVATE = ['andeel_reply_intent_private.norm_v1(text)', 'andeel_reply_intent_private.topic_names_v1(uuid)',
  'andeel_reply_intent_private.topic_positions_v1(uuid,uuid)', 'andeel_reply_intent_private.resolve_topic_v1(uuid,uuid,text)',
  'andeel_reply_intent_private.availability_v1()', 'andeel_reply_intent_private.text_ok_v1(jsonb,integer)',
  'andeel_reply_intent_private.multiline_text_ok_v1(jsonb,integer)', 'andeel_reply_intent_private.preference_value_ok_v1(text,text)',
  'andeel_reply_intent_private.keys_v1(jsonb)', 'andeel_reply_intent_private.action_valid_v1(text,jsonb)',
  'andeel_reply_intent_private.action_available_v1(text)', 'andeel_reply_intent_private.reply_delivered_v1(uuid,uuid)'];
const NAVIGATION = ['OPEN_CONVERSATIONS', 'OPEN_MY_WORLD', 'OPEN_UNDERSTANDING', 'OPEN_REPLY_PREFERENCES', 'OPEN_INTRODUCTIONS'];
const NOTHING = { outcome: 'NOTHING_RECORDED', action_kind: null, action_params: null, action_state: null, resolution: null, preference_outcomes: [], action_not_prepared: false };
/** v1.2 (FIX-5): what an attempted action that could not be prepared records. */
const NOT_PREPARED = { outcome: 'RECORDED', action_kind: null, action_params: null, action_state: null, resolution: null, preference_outcomes: [], action_not_prepared: true };
const STMT_CONFIRM = () => statement(M0233, 'CREATE FUNCTION public.confirm_my_reply_preferences_v1(', 'END$$;\n');

function statement(text, head, end) {
  const start = text.indexOf(head);
  assert.ok(start >= 0 && text.indexOf(head, start + 1) < 0, `exactly one ${head.slice(0, 80)}`);
  const stop = text.indexOf(end, start);
  assert.ok(stop > start, `the end of ${head.slice(0, 80)}`);
  return text.slice(start, stop + end.length);
}
const STMT_SHAPE = statement(M0233, 'CREATE FUNCTION andeel_reply_intent_private.action_valid_v1(', '$$;\n');
const STMT_WRITER = statement(M0233, 'CREATE FUNCTION public.server_record_reply_intents_v1(', 'END$$;\n');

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
async function exchange(user, session, content = 'سؤال') {
  const userTurn = await turn(user, session, { role: 'USER', content });
  return { userTurn, reply: await turn(user, session, { role: 'ASSISTANT', content: 'رد', source: userTurn }) };
}
async function person() {
  const user = await human();
  const session = await newSession(user);
  return { user, session };
}
const said = (p, words = 'من دلوقتي') => ({ ...p, said: words });
const write = async (user, source, action, preferences = [], version = 0, attempted = false) =>
  (await server('SELECT * FROM public.server_record_reply_intents_v1($1, $2, $3::jsonb, $4::jsonb, $5, $6)',
    [user, source, action === null ? null : JSON.stringify(action), JSON.stringify(preferences), version, attempted]))[0];
const confirmPrefs = async (uid, source) => (await as(uid, 'SELECT * FROM public.confirm_my_reply_preferences_v1($1)', [source]))[0];
const dismissPrefs = async (uid, source) => (await as(uid, 'SELECT * FROM public.dismiss_my_reply_preferences_v1($1)', [source]))[0];
const valid = async (kind, params) =>
  (await rows('SELECT andeel_reply_intent_private.action_valid_v1($1, $2::jsonb) AS ok', [kind, JSON.stringify(params)]))[0].ok;
const availability = async (uid, session = null) => (await as(uid, 'SELECT * FROM public.read_my_andeel_capability_availability_v1($1)', [session]))[0];
const open = async (uid, source) => (await as(uid, 'SELECT * FROM public.open_my_reply_action_v1($1)', [source]))[0];
const dismiss = async (uid, source) => (await as(uid, 'SELECT * FROM public.dismiss_my_reply_action_v1($1)', [source]))[0].outcome;
const row = async (source) => (await rows(`SELECT * FROM ${TABLE} WHERE source_turn_id = $1`, [source]))[0];
async function setGate(kind, scope, on) {
  await owner();
  const [flag, requirements] = on ? ['ENABLED', 'SATISFIED'] : ['DISABLED', 'UNSATISFIED'];
  const fn = { SHARED: 'shared_private.set_shared_launch_capability_v1', REPLAY: 'replay_private.set_replay_launch_capability_v1',
    VOICE: 'voice_private.set_voice_launch_capability_v1' }[kind];
  await rows(`SELECT * FROM ${fn}($1, $2, $3, $4, $5)`, [scope, flag, requirements, 'verify-0233', 'real-PostgreSQL proof']);
}

/** One committed unit of a turn at a Session Position (what the topic layer counts), written as the replica writes it. */
async function unit(user, session, sourceTurn, sp, role = 'USER') {
  const id = randomUUID();
  await rt.asReplica(async () => {
    await q(`INSERT INTO public.conversation_units (id, user_id, session_id, source_turn_id, commit_batch_id, source_role, speaker_state, source_modality,
               ordinal_within_turn, source_span_start, source_span_end, committed_text, source_content_sha256, session_position, created_at)
             VALUES ($1, $2, $3, $4, gen_random_uuid(), $5, 'RESOLVED', 'TEXT', 0, 0, 1, 'x', sha256(convert_to('x', 'UTF8')), $6, clock_timestamp())`,
    [id, user, session, sourceTurn, role, sp]);
  });
  await owner();
  return id;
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
/** The live call's record of how ANDEEL's spoken reply was delivered (0183 / 0190), on a recording of the person's. */
async function delivered(user, session, replyTurn, state) {
  const recording = randomUUID();
  await owner();
  await q(`WITH n AS (SELECT clock_timestamp() AS t)
           INSERT INTO voice_private.recordings (id, user_id, session_id, recording_kind, begin_command_id, accepted_at, retention_expires_at, recording_state)
           SELECT $1, $2, $3, 'VOICE_NOTE', $4, n.t, n.t + interval '30 days', 'STORED' FROM n`, [recording, user, session, randomUUID()]);
  await q(`INSERT INTO public.conversation_turn_voice_sources (turn_id, user_id, session_id, source_role, source_modality, recording_id,
             anchor_start_ms, anchor_end_ms, spoken, delivery_state) VALUES ($1, $2, $3, 'ASSISTANT', 'LIVE_CALL_SPEECH', $4, 0, 1000, true, $5)`,
  [replyTurn, user, session, recording, state]);
}

/** Actions the shape must refuse, each with why. */
const REFUSED = [
  ['an unknown kind', 'OPEN_ANYTHING', {}],
  ['a lower-case kind', 'open_my_world', {}],
  ['a navigation kind with a field', 'OPEN_MY_WORLD', { name: 'x' }],
  ['a topic target without its topic', 'OPEN_TOPIC', {}],
  ['a topic name of 61 characters', 'OPEN_CONVERSATION', { topic: 'ا'.repeat(61) }],
  ['a topic target with a session id', 'OPEN_CONVERSATION', { topic: 'المشروع', session: randomUUID() }],
  ['a bracket in a topic', 'OPEN_TOPIC', { topic: '[[act:X]]' }],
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
  ['a tab in a draft text', 'PUBLIC_DRAFT', { title: 'عنوان', text: 'سطر\tسطر' }],
  ['a carriage return in a draft text', 'PUBLIC_DRAFT', { title: 'عنوان', text: 'سطر\r\nسطر' }],
  ['a draft text ending in a line break', 'PUBLIC_DRAFT', { title: 'عنوان', text: 'سطر\n' }],
  ['a line break in a draft title', 'PUBLIC_DRAFT', { title: 'عنوان\nتاني', text: 'نص' }],
  ['a bracket in a paragraphed draft', 'PUBLIC_DRAFT', { title: 'عنوان', text: 'سطر\n[[act:X]]' }],
  ['a chosen part with a topic', 'REPLAY', { part: 'choose', topic: 'المشروع' }],
  ['a chosen part with a count', 'VIDEO_EXPORT', { part: 'choose', exchanges: 2 }],
  ['a draft with a third field', 'PUBLIC_DRAFT', { title: 'عنوان', text: 'نص', audience: 'all' }],
  ['a replay of an unknown part', 'REPLAY', { part: 'middle' }],
  ['a whole replay with a count', 'REPLAY', { part: 'whole', exchanges: 3 }],
  ['a recent replay without a count', 'REPLAY', { part: 'recent' }],
  ['a recent replay of 0 exchanges', 'REPLAY', { part: 'recent', exchanges: 0 }],
  ['a recent replay of 21 exchanges', 'VIDEO_EXPORT', { part: 'recent', exchanges: 21 }],
  ['a fractional count', 'REPLAY', { part: 'recent', exchanges: 2.5 }],
  ['a count as text', 'REPLAY', { part: 'recent', exchanges: '3' }],
  ['a topic part without its topic', 'REPLAY', { part: 'topic' }],
  ['a topic part with a count', 'VIDEO_EXPORT', { part: 'topic', topic: 'المشروع', exchanges: 2 }],
  ['cited words on a chosen part', 'REPLAY', { part: 'choose', said: 'الحتة ديك' }],
  ['cited words on the whole', 'VIDEO_EXPORT', { part: 'whole', said: 'المحادثة كلها' }],
  ['cited words over 200', 'REPLAY', { part: 'recent', exchanges: 2, said: 'ا'.repeat(201) }],
  ['cited words as a number', 'REPLAY', { part: 'topic', topic: 'المشروع', said: 3 }],
  ['empty cited words', 'REPLAY', { part: 'recent', exchanges: 2, said: '' }],
  ['a turn id instead of a topic', 'REPLAY', { part: 'turns', first: randomUUID() }],
  ['params as an array', 'OPEN_MY_WORLD', []],
];
const ACCEPTED = [
  ...NAVIGATION.map((kind) => [kind, {}]),
  ['OPEN_CONVERSATION', { topic: 'المشروع' }],
  ['OPEN_TOPIC', { topic: 'ا'.repeat(60) }],
  ['SHARED_WORLD_INVITE', {}],
  ['SHARED_WORLD_INVITE', { name: 'ا'.repeat(80), purpose: 'a'.repeat(500) }],
  ['SHARED_WORLD_INVITE', { purpose: 'نتكلم عن ترتيبات البيت' }],
  ['PUBLIC_DRAFT', { title: 'a'.repeat(100), text: 'a'.repeat(2000) }],
  ['PUBLIC_DRAFT', { title: 'عنوان', text: 'فقرة أولى.\n\nفقرة تانية.' }],
  ['REPLAY', { part: 'choose' }],
  ['VIDEO_EXPORT', { part: 'choose' }],
  ['REPLAY', { part: 'whole' }],
  ['REPLAY', { part: 'recent', exchanges: 1 }],
  ['VIDEO_EXPORT', { part: 'recent', exchanges: 20 }],
  ['VIDEO_EXPORT', { part: 'topic', topic: 'مقارنة الفكرتين' }],
  ['REPLAY', { part: 'recent', exchanges: 3, said: 'ا'.repeat(200) }],
  ['VIDEO_EXPORT', { part: 'topic', topic: 'المرتب', said: 'الجزء بتاع الفلوس' }],
];

// ------------------------------------------------------------------ catalogue
async function verifyCatalogue(report) {
  await report.section('C0 the ledger default-deny, cascading and covered; every function owned, pinned and granted as promised', async () => {
    const [t] = await rows('SELECT c.relrowsecurity AS rls, pg_get_userbyid(c.relowner) AS owner FROM pg_class c WHERE c.oid = $1::regclass', [TABLE]);
    assert.deepEqual(t, { rls: true, owner: 'postgres' });
    assert.deepEqual(await rows('SELECT polname FROM pg_policy WHERE polrelid = $1::regclass', [TABLE]), [], 'C0 no policy');
    for (const role of ['anon', 'authenticated', 'service_role']) {
      const [{ any }] = await rows(`SELECT has_table_privilege($1, $2, 'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER') AS any`, [role, TABLE]);
      assert.equal(any, false, `C0 ${role} has no privilege on the ledger`);
      const [{ usage }] = await rows(`SELECT has_schema_privilege($1, 'andeel_reply_intent_private', 'USAGE') AS usage`, [role]);
      assert.equal(usage, false, `C0 ${role} cannot use the private schema`);
    }
    const fks = await rows(`SELECT conname, confdeltype FROM pg_constraint WHERE conrelid = $1::regclass AND contype = 'f' ORDER BY conname`, [TABLE]);
    assert.deepEqual(fks, [{ conname: 'andeel_reply_intents_session_fk', confdeltype: 'c' },
      { conname: 'andeel_reply_intents_target_session_fk', confdeltype: 'c' },
      { conname: 'andeel_reply_intents_turn_fk', confdeltype: 'c' }, { conname: 'andeel_reply_intents_user_fk', confdeltype: 'c' }]);
    assert.deepEqual(await rows(`SELECT coverage FROM account_erasure_private.coverage_registry WHERE relation = 'andeel_reply_intents'`),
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
    const at = CATALOGUE.indexOf('export const ANDEEL_ACTION_KINDS');
    const block = CATALOGUE.slice(at, CATALOGUE.indexOf('] as const;', at));
    const apiKinds = [...block.matchAll(/'([A-Z_]+)'/gu)].map((m) => m[1]).sort();
    const sqlKinds = [...new Set([...STMT_SHAPE.matchAll(/'([A-Z][A-Z_]+)'/gu)].map((m) => m[1]))].sort();
    assert.deepEqual(sqlKinds, apiKinds, 'C1 the same kinds');
    for (const [field, max] of [['name', 80], ['purpose', 500], ['title', 100], ['text', 2000], ['topic', 60]]) {
      assert.match(CATALOGUE, new RegExp(`${field}: \\{ kind: 'TEXT', max: ${max},`, 'u'), `C1 the API bounds ${field} at ${max}`);
      assert.match(STMT_SHAPE, new RegExp(`p_params -> '${field}', ${max}\\)`, 'u'), `C1 the migration bounds ${field} at ${max}`);
    }
    assert.match(CATALOGUE, /exchanges: \{ kind: 'COUNT', min: 1, max: 20,/u, 'C1 the API bounds exchanges at 1..20');
    assert.match(STMT_SHAPE, /BETWEEN 1 AND 20\)/u, 'C1 the migration bounds exchanges at 1..20');
    assert.match(CATALOGUE, /values: \['whole', 'recent', 'topic', 'choose'\]/u, 'C1 the API parts');
    assert.match(CATALOGUE, /text: \{ kind: 'TEXT', max: 2000, required: true, multiline: true \}/u, 'C1 the API draft text takes paragraphs');
    assert.match(STMT_SHAPE, /multiline_text_ok_v1\(p_params -> 'text', 2000\)/u, 'C1 so does the migration\'s');
    // v1.2: the writer's own preference-value check is 0153 apply_v1's closed set, word for word.
    const M0153 = read('./migrations/0153_interaction_preferences_v1.sql');
    const closedSet = (text, head) => {
      const at = text.indexOf(head);
      assert.ok(at >= 0, `C1 ${head}`);
      return text.slice(at + head.length, text.indexOf("'SIMPLER_AND_DIRECT')))", at) + 23).replace(/\s+/gu, ' ');
    };
    assert.equal(closedSet(M0233, "((p_field = 'REPLY_LENGTH'"), closedSet(M0153, "((p_field = 'REPLY_LENGTH'"), 'C1 the reply writer refuses exactly what 0153 refuses');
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
        live_call: false, introductions: false, public_entry: entry, topics: [] };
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
      await rejected(() => rows('SELECT * FROM public.read_my_andeel_capability_availability_v1(NULL)'), ['42501']);
      await owner();
      await asRole('authenticated', null);
      await rejected(() => rows('SELECT * FROM public.read_my_andeel_capability_availability_v1(NULL)'), ['42501'], /QANDEEL_AUTHENTICATION_REQUIRED/u);
      await owner();
    });

    await report.isolated('T1 this conversation\'s topics: the rename first, latest first, at most 8, the owner\'s only', async () => {
      const { user, session } = await person();
      for (let i = 1; i <= 10; i += 1) {
        const { userTurn } = await exchange(user, session);
        const cu = await unit(user, session, userTurn, i);
        await topic(user, { session, cu, sp: i }, [], { name: `موضوع ${i}`, alias: i === 10 ? 'اسمي أنا' : null });
      }
      const { topics: names } = await availability(user, session);
      assert.deepEqual(names, ['اسمي أنا', 'موضوع 9', 'موضوع 8', 'موضوع 7', 'موضوع 6', 'موضوع 5', 'موضوع 4', 'موضوع 3'],
        'T1 the person\'s rename wins; the latest first; eight');
      const stranger = await human();
      assert.deepEqual((await availability(stranger, session)).topics, [], 'T1 another person\'s conversation names nothing');
      const other = await newSession(user);
      assert.deepEqual((await availability(user, other)).topics, [], 'T1 a conversation without topics names none');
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
        action_params: invite.params, action_state: 'PROPOSED', resolution: null, preference_outcomes: [], action_not_prepared: false });
      const again = await write(user, userTurn, { kind: 'OPEN_MY_WORLD', params: {} }, [said({ field: 'HUMOUR', value: 'WELCOME' }, 'سؤال')]);
      assert.deepEqual(again, { outcome: 'ALREADY_RECORDED', action_kind: 'SHARED_WORLD_INVITE', action_params: invite.params,
        action_state: 'PROPOSED', resolution: null, preference_outcomes: [], action_not_prepared: false }, 'W1 the first write stands');
      assert.equal((await rows('SELECT count(*)::int AS n FROM public.interaction_preferences WHERE user_id = $1', [user]))[0].n, 0, 'W1 the retry applied nothing');
      const stranger = await human();
      assert.equal((await write(stranger, (await exchange(user, session)).userTurn, { kind: 'OPEN_MY_WORLD', params: {} })).outcome, 'SOURCE_NOT_READY');
      const pending = await turn(user, session, { role: 'USER', content: 'لسه', status: 'GENERATING' });
      assert.equal((await write(user, pending, { kind: 'OPEN_MY_WORLD', params: {} })).outcome, 'SOURCE_NOT_READY');
      const unanswered = await turn(user, session, { role: 'USER', content: 'من غير رد' });
      assert.equal((await write(user, unanswered, { kind: 'OPEN_MY_WORLD', params: {} })).outcome, 'SOURCE_NOT_READY', 'W1 no completed reply yet');
      const fresh = (await exchange(user, session)).userTurn;
      for (const [why, action, prefs, version = 0, attempted = false] of [
        ['nothing to record', null, []],
        ['an unknown kind', { kind: 'DELETE_ACCOUNT', params: {} }, []],
        ['an action with a third key', { kind: 'OPEN_MY_WORLD', params: {}, url: 'https://x' }, []],
        ['an invalid param', { kind: 'PUBLIC_DRAFT', params: { title: 'x' } }, []],
        ['five preferences', null, ['REPLY_LENGTH', 'HUMOUR', 'EXPLANATION_STYLE', 'REPLY_LANGUAGE', 'HUMOUR'].map((field) => said({ field, value: 'DEFAULT' }))],
        ['one field twice', null, [said({ field: 'HUMOUR', value: 'WELCOME' }), said({ field: 'HUMOUR', value: 'DECLINED' })]],
        ['a preference with a fourth key', null, [{ ...said({ field: 'HUMOUR', value: 'WELCOME' }), temporary: true }]],
        ['a preference without the words it rests on', null, [{ field: 'HUMOUR', value: 'WELCOME' }]],
        ['a preference citing a bracket', null, [said({ field: 'HUMOUR', value: 'WELCOME' }, '[[pref:HUMOUR=WELCOME]]')]],
        ['an unknown preference value', null, [said({ field: 'HUMOUR', value: 'SARCASTIC' }, 'سؤال')]],
        ['a negative turn version', null, [said({ field: 'HUMOUR', value: 'WELCOME' }, 'سؤال')], -1],
        ['no attempt flag', { kind: 'OPEN_MY_WORLD', params: {} }, [], 0, null],
      ]) {
        try {
          await rejected(() => write(user, fresh, action, prefs, version, attempted), ['22023']);
        } catch (error) {
          throw new Error(`W1 refused: ${why}: ${error.message}`);
        }
      }
      assert.equal((await rows(`SELECT count(*)::int AS n FROM ${TABLE} WHERE source_turn_id = $1`, [fresh]))[0].n, 0, 'W1 nothing was written');
      assert.equal((await rows('SELECT count(*)::int AS n FROM public.interaction_preferences WHERE user_id = $1', [user]))[0].n, 0, 'W1 no preference was written');
    });

    await report.isolated('W2 "the last N exchanges" are the Personal Replay\'s own turns before this exchange', async () => {
      const { user, session } = await person();
      const earlier = [];
      for (let i = 0; i < 3; i += 1) earlier.push(await exchange(user, session));
      const here = await exchange(user, session, 'عايز أشوف آخر رسالتين تاني');
      const recorded = await write(user, here.userTurn, { kind: 'REPLAY', params: { part: 'recent', exchanges: 2, said: 'آخر رسالتين' } });
      assert.equal(recorded.outcome, 'RECORDED');
      assert.equal(recorded.resolution, 'RESOLVED');
      const range = async (source) => {
        const r = await row(source);
        return { first: r.replay_first_turn_id, last: r.replay_last_turn_id, target: r.target_session_id };
      };
      assert.deepEqual(await range(here.userTurn), { first: earlier[1].userTurn, last: earlier[2].reply, target: session }, 'W2 the two exchanges before this one');
      assert.deepEqual((await row(here.userTurn)).action_params, { part: 'recent', exchanges: 2 }, 'W2 the cited words are evidence only, not kept');
      // Closure (R3a): a count larger than this conversation holds is one nobody said (v1.1 gave "what exists", which
      // presented an invented range as the person's): the person chooses the part.
      const more = await exchange(user, session, 'اعملي فيديو من آخر عشرين رسالة');
      const tooMany = await write(user, more.userTurn, { kind: 'VIDEO_EXPORT', params: { part: 'recent', exchanges: 20, said: 'آخر عشرين رسالة' } });
      assert.deepEqual([tooMany.resolution, tooMany.action_params], ['UNRESOLVED', { part: 'choose' }], 'W2 more exchanges than exist is the person\'s choice');
      assert.deepEqual(await range(more.userTurn), { first: null, last: null, target: null }, 'W2 and no range is invented');
      const all = await exchange(user, session, 'اعملي فيديو من آخر خمس رسايل');
      await write(user, all.userTurn, { kind: 'VIDEO_EXPORT', params: { part: 'recent', exchanges: 5, said: 'آخر خمس رسايل' } });
      assert.deepEqual(await range(all.userTurn), { first: earlier[0].userTurn, last: more.reply, target: session }, 'W2 exactly what exists is a range');
      // Closure (R3a): a range the person's words do not point to — no cited words, or words not in their message — is theirs to choose.
      const vague = await exchange(user, session, 'عايز أشوف الجزء ده تاني');
      assert.deepEqual((await write(user, vague.userTurn, { kind: 'REPLAY', params: { part: 'recent', exchanges: 4 } })).action_params, { part: 'choose' },
        'W2 a range with no cited words is not prepared as a range');
      const elsewhere = await exchange(user, session, 'عايز أشوف الجزء ده تاني');
      assert.deepEqual((await write(user, elsewhere.userTurn, { kind: 'REPLAY', params: { part: 'recent', exchanges: 2, said: 'آخر رسالتين' } })).action_params,
        { part: 'choose' }, 'W2 cited words that are not the person\'s are not grounding');
      // A contextual reference the person made is grounding (the reply judges what it means; the words must be theirs).
      const just = await exchange(user, session, 'عايز أشوف اللي لسه قايلينه ده تاني');
      const justNow = await write(user, just.userTurn, { kind: 'REPLAY', params: { part: 'recent', exchanges: 1, said: 'اللي لسه قايلينه' } });
      assert.deepEqual([justNow.resolution, (await range(just.userTurn)).first], ['RESOLVED', elsewhere.userTurn], 'W2 a contextual reference resolves');
      const whole = await exchange(user, session);
      await write(user, whole.userTurn, { kind: 'REPLAY', params: { part: 'whole' } });
      assert.deepEqual(await range(whole.userTurn), { first: null, last: null, target: null }, 'W2 the whole conversation names no range');
      const alone = await person();
      const first = await exchange(alone.user, alone.session, 'عايز أشوف آخر تلات رسايل');
      assert.deepEqual(await write(alone.user, first.userTurn, { kind: 'REPLAY', params: { part: 'recent', exchanges: 3, said: 'آخر تلات رسايل' } }), NOT_PREPARED,
        'W2 no earlier exchange: no action — and v1.2 (FIX-5) the person is told it was not prepared');
      const solo = await person();
      const only = await exchange(solo.user, solo.session, 'خليك مختصر دايما من فضلك واعرضلي آخر رسالة');
      const kept = await write(solo.user, only.userTurn, { kind: 'REPLAY', params: { part: 'recent', exchanges: 1, said: 'آخر رسالة' } },
        [said({ field: 'REPLY_LENGTH', value: 'ALWAYS_BRIEF' }, 'خليك مختصر دايما')]);
      assert.equal(kept.action_kind, null, 'W2 the action is dropped');
      assert.equal(kept.action_not_prepared, true, 'W2 and said not to be prepared');
      assert.deepEqual(kept.preference_outcomes, [{ field: 'REPLY_LENGTH', value: 'ALWAYS_BRIEF', outcome: 'PROPOSED' }], 'W2 the preference still stands (proposed)');
    });

    await report.isolated('W4 a live call\'s USER half is recorded while the call completes it', async () => {
      const { user, session } = await person();
      await exchange(user, session);
      const call = randomUUID();
      await owner();
      await q(`INSERT INTO voice_private.calls (id, user_id, session_id, client_instance_id, state, connection_epoch, connect_deadline, seat_lease_until)
               VALUES ($1, $2, $3, $4, 'CONNECTING', 1, clock_timestamp() + interval '1 minute', clock_timestamp() + interval '1 minute')`,
      [call, user, session, randomUUID()]);
      const half = await turn(user, session, { role: 'USER', content: 'اعرضلي آخر رسالة في المكالمة', status: 'GENERATING' });
      await q(`INSERT INTO public.conversation_call_turns (turn_id, user_id, session_id, call_id, call_turn_index, turn_role, turn_channel)
               VALUES ($1, $2, $3, $4, 1, 'USER', 'SPEECH')`, [half, user, session, call]);
      const stranger = await human();
      assert.equal((await write(stranger, half, { kind: 'OPEN_MY_WORLD', params: {} })).outcome, 'SOURCE_NOT_READY', 'W4 not another person\'s half');
      const recorded = await write(user, half, { kind: 'REPLAY', params: { part: 'recent', exchanges: 1, said: 'آخر رسالة' } });
      assert.equal(recorded.outcome, 'RECORDED', `W4 the call half is recorded: ${JSON.stringify(recorded)}`);
      assert.equal(recorded.action_state, 'PROPOSED');
      const typedPending = await turn(user, session, { role: 'USER', content: 'لسه', status: 'GENERATING' });
      assert.equal((await write(user, typedPending, { kind: 'OPEN_MY_WORLD', params: {} })).outcome, 'SOURCE_NOT_READY', 'W4 a typed turn still needs its completed reply');
    });

    await report.isolated('W5 a named topic resolves to the ONE topic it means, in the person\'s own data, or to nothing', async () => {
      const { user, session } = await person();
      // This conversation: an opening exchange (sp 1), the project discussed (sp 2, 3), the cost (sp 4), then the request
      // itself (sp 5), which the topic layer also attends to the project.
      const open1 = await exchange(user, session);
      const p1 = await exchange(user, session);
      const p2 = await exchange(user, session);
      const cost = await exchange(user, session);
      const request = await exchange(user, session, 'اعملي الجزء بتاع مشروعي الجديد فيديو');
      const at = async (ex, sp) => ({ session, sp, cu: await unit(user, session, ex.userTurn, sp) });
      const u1 = await at(open1, 1);
      const u2 = await at(p1, 2);
      const u3 = await at(p2, 3);
      const u4 = await at(cost, 4);
      const u5 = await at(request, 5);
      await topic(user, u1, [], { name: 'التعارف' });
      const project = await topic(user, u2, [u3, u5], { name: 'مشروع التطبيق', alias: 'مشروعي الجديد' });
      await topic(user, u4, [], { name: 'التكلفة' });
      // Another conversation where only a different topic lives, and a same-person-unknown topic of another person.
      const elsewhere = await newSession(user);
      const e1 = await exchange(user, elsewhere);
      const e2 = await exchange(user, elsewhere);
      const eu1 = { session: elsewhere, sp: 1, cu: await unit(user, elsewhere, e1.userTurn, 1) };
      const eu2 = { session: elsewhere, sp: 2, cu: await unit(user, elsewhere, e2.userTurn, 2) };
      const travel = await topic(user, eu1, [eu2], { name: 'رحلة الصيف' });
      const stranger = await person();
      const sx = await exchange(stranger.user, stranger.session);
      await topic(stranger.user, { session: stranger.session, sp: 1, cu: await unit(stranger.user, stranger.session, sx.userTurn, 1) }, [], { name: 'سر الغريب' });

      // The request is `request`'s own exchange: the range must exclude it even though the topic layer attended it.
      // v1.2 (FIX-3): the person's message names the topic (a topic it does not name becomes the person's choice, W7).
      const replayOf = async (topicName, kind = 'VIDEO_EXPORT', source = null) => {
        const ask = source ?? (await exchange(user, session, `عايز أشوف الجزء بتاع ${topicName} تاني`)).userTurn;
        const recorded = await write(user, ask, { kind, params: { part: 'topic', topic: topicName } });
        return { recorded, r: await row(ask) };
      };
      let { recorded, r } = await replayOf('مشروعي الجديد', 'VIDEO_EXPORT', request.userTurn);
      assert.equal(recorded.resolution, 'RESOLVED');
      assert.deepEqual([r.target_session_id, r.target_thread_id, r.replay_first_turn_id, r.replay_last_turn_id],
        [session, project, p1.userTurn, p2.reply], 'W5 the project\'s exchanges, from its first to its last, the request excluded');
      assert.equal(r.action_params.topic, 'مشروعي الجديد');
      ({ r } = await replayOf('مشروع التطبيق', 'REPLAY'));
      assert.equal(r.target_thread_id, project, 'W5 ANDEEL\'s own name still finds it');
      assert.deepEqual(r.action_params, { part: 'topic', topic: 'مشروعي الجديد' }, 'W7 v1.2: kept under the person\'s own name, not the reply\'s words');
      ({ r } = await replayOf('مشروعي', 'REPLAY'));
      assert.equal(r.target_thread_id, project, 'W5 a name contained in the topic\'s name finds it when it is the only one');
      assert.equal(r.action_params.topic, 'مشروعي الجديد', 'W7 the resolved name, not the fragment the reply wrote');
      ({ r } = await replayOf('رحلة الصيف'));
      assert.deepEqual([r.target_session_id, r.target_thread_id, r.replay_first_turn_id, r.replay_last_turn_id],
        [elsewhere, travel, e1.userTurn, e2.reply], 'W5 another conversation\'s part');
      for (const name of ['الميزانية', 'ت', 'سر الغريب']) {
        ({ recorded, r } = await replayOf(name));
        assert.equal(recorded.resolution, 'UNRESOLVED', `W5 "${name}" is not guessed`);
        assert.deepEqual([r.target_session_id, r.target_thread_id, r.replay_first_turn_id], [null, null, null]);
      }
      // Ambiguous: two of the person's topics contain the name equally.
      const amb = await newSession(user);
      const a1 = await exchange(user, amb);
      const a2 = await exchange(user, amb);
      await topic(user, { session: amb, sp: 1, cu: await unit(user, amb, a1.userTurn, 1) }, [], { name: 'خطة الجيم' });
      await topic(user, { session: amb, sp: 2, cu: await unit(user, amb, a2.userTurn, 2) }, [], { name: 'خطة الأكل' });
      const ambAsk = await exchange(user, amb, 'اعملي فيديو من جزء الخطة');
      assert.equal((await write(user, ambAsk.userTurn, { kind: 'REPLAY', params: { part: 'topic', topic: 'خطة' } })).resolution, 'UNRESOLVED', 'W5 ambiguity is not resolved by a guess');
      // A conversation / topic target: resolved to the conversation and its moment, or not prepared at all.
      const nav = await exchange(user, session);
      assert.equal((await write(user, nav.userTurn, { kind: 'OPEN_CONVERSATION', params: { topic: 'رحلة الصيف' } })).resolution, 'RESOLVED');
      const navRow = await row(nav.userTurn);
      assert.deepEqual([navRow.target_session_id, navRow.target_sp, navRow.target_thread_id], [elsewhere, 2, travel], 'W5 the conversation and its last moment');
      const topicNav = await exchange(user, session);
      await write(user, topicNav.userTurn, { kind: 'OPEN_TOPIC', params: { topic: 'التكلفة' } });
      const topicRow = await row(topicNav.userTurn);
      assert.deepEqual([topicRow.target_session_id, topicRow.target_sp], [session, 4], 'W5 a topic of this conversation, here');
      const lost = await exchange(user, session);
      assert.deepEqual(await write(user, lost.userTurn, { kind: 'OPEN_TOPIC', params: { topic: 'سر الغريب' } }), NOT_PREPARED,
        'W5 a target naming nothing certain is not prepared (and v1.2 FIX-5 says so)');
      // W7 (FIX-3, closure R3a): a topic the person's words do not point to — the reply picked one of their real topics,
      // naming it nowhere in their message and citing nothing of theirs — is never presented as resolved.
      const vague = await exchange(user, session, 'اعملي فيديو من الحتة ديك');
      const picked = await write(user, vague.userTurn, { kind: 'VIDEO_EXPORT', params: { part: 'topic', topic: 'التكلفة' } });
      assert.deepEqual([picked.resolution, picked.action_params], ['UNRESOLVED', { part: 'choose' }], 'W7 a topic the person never named is not resolved');
      const vagueRow = await row(vague.userTurn);
      assert.deepEqual([vagueRow.target_thread_id, vagueRow.replay_first_turn_id], [null, null], 'W7 and no range is kept');
      // The same topic, named by the person: resolved.
      const named = await exchange(user, session, 'اعملي فيديو من جزء التكلفة');
      assert.equal((await write(user, named.userTurn, { kind: 'VIDEO_EXPORT', params: { part: 'topic', topic: 'التكلفة' } })).resolution, 'RESOLVED');
      // Closure (R3a): a contextual reference to it, cited in the person's own words, is grounding too — no literal name needed.
      const money = await exchange(user, session, 'اعملي فيديو من الجزء بتاع الفلوس');
      const byWords = await write(user, money.userTurn, { kind: 'VIDEO_EXPORT', params: { part: 'topic', topic: 'التكلفة', said: 'الجزء بتاع الفلوس' } });
      assert.deepEqual([byWords.resolution, byWords.action_params], ['RESOLVED', { part: 'topic', topic: 'التكلفة' }], 'W7 a contextual reference resolves, its words not kept');
      const borrowed = await exchange(user, session, 'اعملي فيديو من الحتة ديك');
      assert.deepEqual((await write(user, borrowed.userTurn, { kind: 'VIDEO_EXPORT', params: { part: 'topic', topic: 'التكلفة', said: 'جزء التكلفة' } })).action_params,
        { part: 'choose' }, 'W7 words the person did not write are not grounding');
      // W7 (FIX-3): the person's reference did not say which part: no range, the person chooses it.
      const which = await exchange(user, session, 'اعملي فيديو من الحتة ديك');
      const chosen = await write(user, which.userTurn, { kind: 'VIDEO_EXPORT', params: { part: 'choose' } });
      assert.deepEqual([chosen.action_kind, chosen.resolution, chosen.action_params], ['VIDEO_EXPORT', 'UNRESOLVED', { part: 'choose' }]);
      const chosenRow = await row(which.userTurn);
      assert.deepEqual([chosenRow.target_session_id, chosenRow.target_thread_id, chosenRow.replay_first_turn_id], [null, null, null], 'W7 no range is invented');
      await setGate('REPLAY', 'PERSONAL_REPLAY', true);
      const chosenOpen = await open(user, which.userTurn);
      await setGate('REPLAY', 'PERSONAL_REPLAY', false);
      assert.deepEqual([chosenOpen.outcome, chosenOpen.resolution, chosenOpen.replay_first_turn_id], ['OPENED', 'UNRESOLVED', null], 'W7 it opens as the person\'s own choice');
    });

    await report.isolated('W3 v1.2 preferences: proposed, then the person\'s confirmation through the one write core, once', async () => {
      const { user, session } = await person();
      const record = async () => (await rows(`SELECT reply_language, humour, explanation_style, reply_length, version
                                                FROM public.interaction_preferences WHERE user_id = $1`, [user]))[0] ?? null;
      const a = await exchange(user, session, 'من فضلك من دلوقتي كلمني بالمصري ومن غير هزار');
      const two = [said({ field: 'REPLY_LANGUAGE', value: 'EGYPTIAN_ARABIC' }, 'كلمني بالمصري'), said({ field: 'HUMOUR', value: 'DECLINED' }, 'من غير هزار')];
      const proposed = two.map(({ field, value }) => ({ field, value, outcome: 'PROPOSED' }));
      assert.deepEqual((await write(user, a.userTurn, null, two, 0)).preference_outcomes, proposed, 'W3 proposed, not applied');
      assert.equal(await record(), null, 'W3 a pending proposal changes no authoritative preference');
      assert.equal((await row(a.userTurn)).preference_version, 0, 'W3 the turn\'s version is kept with it');
      const stranger = await human();
      assert.equal((await confirmPrefs(stranger, a.userTurn)).outcome, 'UNAVAILABLE', 'W3 another person confirms nothing');
      assert.equal((await dismissPrefs(stranger, a.userTurn)).outcome, 'UNAVAILABLE', 'W3 or dismisses anything');
      const confirmed = await confirmPrefs(user, a.userTurn);
      assert.deepEqual(confirmed, { outcome: 'CONFIRMED', preference_outcomes: two.map(({ field, value }) => ({ field, value, outcome: 'SAVED' })) },
        'W3 both applied on confirmation, chained from the turn\'s version');
      assert.deepEqual(await record(), { reply_language: 'EGYPTIAN_ARABIC', humour: 'DECLINED', explanation_style: 'DEFAULT', reply_length: 'DEFAULT', version: 2 });
      assert.deepEqual((await confirmPrefs(user, a.userTurn)).outcome, 'ALREADY_SETTLED', 'W3 a second confirmation');
      assert.equal((await record()).version, 2, 'W3 changes nothing: applied exactly once');
      assert.equal((await dismissPrefs(user, a.userTurn)).outcome, 'ALREADY_SETTLED', 'W3 a confirmed proposal is not dismissed after');
      // UNCHANGED, then DEFAULT returns the field to automatic (a diacritic in the message does not matter).
      const b = await exchange(user, session, 'خلاص رجّع اللغة زي ما كانت، والهزار برضه لأ');
      await write(user, b.userTurn, null, [said({ field: 'HUMOUR', value: 'DECLINED' }, 'والهزار برضه لأ'), said({ field: 'REPLY_LANGUAGE', value: 'DEFAULT' }, 'رجع اللغة زي ما كانت')], 2);
      assert.deepEqual((await confirmPrefs(user, b.userTurn)).preference_outcomes,
        [{ field: 'HUMOUR', value: 'DECLINED', outcome: 'UNCHANGED' }, { field: 'REPLY_LANGUAGE', value: 'DEFAULT', outcome: 'SAVED' }]);
      assert.deepEqual(await record(), { reply_language: 'DEFAULT', humour: 'DECLINED', explanation_style: 'DEFAULT', reply_length: 'DEFAULT', version: 3 });
      // Dismissed: nothing changes, and it cannot be confirmed after.
      const d = await exchange(user, session, 'من النهارده خليك مختصر على طول');
      await write(user, d.userTurn, null, [said({ field: 'REPLY_LENGTH', value: 'ALWAYS_BRIEF' }, 'خليك مختصر على طول')], 3);
      assert.deepEqual(await dismissPrefs(user, d.userTurn), { outcome: 'DISMISSED', preference_outcomes: [{ field: 'REPLY_LENGTH', value: 'ALWAYS_BRIEF', outcome: 'DISMISSED' }] });
      assert.equal((await confirmPrefs(user, d.userTurn)).outcome, 'ALREADY_SETTLED', 'W3 a dismissed proposal is not applied after');
      assert.deepEqual(await record(), { reply_language: 'DEFAULT', humour: 'DECLINED', explanation_style: 'DEFAULT', reply_length: 'DEFAULT', version: 3 }, 'W3 dismissal changes nothing');
      // The person changes Settings AFTER the turn read version 3: confirming the older proposal must not overwrite it.
      const c = await exchange(user, session, 'اشرحلي ببساطة على طول');
      await write(user, c.userTurn, null, [said({ field: 'EXPLANATION_STYLE', value: 'SIMPLER' }, 'اشرحلي ببساطة')], 3);
      await owner();
      await rows('SELECT * FROM interaction_preference_private.apply_v1($1, $2, $3, $4)', [user, 'EXPLANATION_STYLE', 'DIRECT', 3]);
      assert.deepEqual((await confirmPrefs(user, c.userTurn)).preference_outcomes,
        [{ field: 'EXPLANATION_STYLE', value: 'SIMPLER', outcome: 'STALE' }], 'W3 a newer Settings choice is never overwritten');
      assert.equal((await record()).explanation_style, 'DIRECT');
      // Words the person did not say in this message: UNGROUNDED, never offered, never confirmable.
      const e = await exchange(user, session, 'مراتي بتحب الردود المختصرة');
      const ungrounded = await write(user, e.userTurn, null, [said({ field: 'REPLY_LENGTH', value: 'ALWAYS_BRIEF' }, 'خليك مختصر دايما')], 4);
      assert.deepEqual(ungrounded.preference_outcomes, [{ field: 'REPLY_LENGTH', value: 'ALWAYS_BRIEF', outcome: 'UNGROUNDED' }]);
      assert.equal((await confirmPrefs(user, e.userTurn)).outcome, 'UNAVAILABLE', 'W3 an ungrounded change is not confirmable');
      assert.equal((await record()).version, 4, 'W3 and changes nothing');
      // A live call: a proposal of a reply the person did not hear to the end is not confirmable; a heard one is.
      for (const [delivery, expected] of [['INTERRUPTED', 'UNAVAILABLE'], ['COMPLETE', 'CONFIRMED']]) {
        const ex = await exchange(user, session, 'من دلوقتي كلمني بالفصحى');
        await write(user, ex.userTurn, null, [said({ field: 'REPLY_LANGUAGE', value: 'MODERN_STANDARD_ARABIC' }, 'كلمني بالفصحى')], 4);
        await delivered(user, session, ex.reply, delivery);
        assert.equal((await confirmPrefs(user, ex.userTurn)).outcome, expected, `W3 a call reply ${delivery} → ${expected}`);
      }
      assert.equal((await record()).reply_language, 'MODERN_STANDARD_ARABIC');
    });

    await report.isolated('W6 v1.2 an action the reply tried to prepare that could not be prepared is said so', async () => {
      const { user, session } = await person();
      const tried = await exchange(user, session);
      assert.deepEqual(await write(user, tried.userTurn, null, [], 0, true), NOT_PREPARED, 'W6 an unusable marker');
      assert.equal((await open(user, tried.userTurn)).outcome, 'UNAVAILABLE', 'W6 nothing opens');
      const listed = await as(user, 'SELECT * FROM public.list_my_reply_intents_v1($1::uuid[])', [[tried.userTurn]]);
      assert.deepEqual(listed.map((r) => [r.action_kind, r.action_not_prepared]), [[null, true]], 'W6 listed as not prepared');
      const withAction = await exchange(user, session);
      assert.equal((await write(user, withAction.userTurn, { kind: 'OPEN_MY_WORLD', params: {} }, [], 0, true)).action_not_prepared, false,
        'W6 a usable action is prepared whatever else the reply wrote');
      const quiet = await exchange(user, session);
      await rejected(() => write(user, quiet.userTurn, null, [], 0, false), ['22023']);
    });

    await report.isolated('O1 open and dismiss: the owner\'s, re-checked now, a dismissal final, an unheard call reply never', async () => {
      const { user, session } = await person();
      await exchange(user, session);
      const replay = await exchange(user, session, 'عايز أشوف آخر رسالة');
      await write(user, replay.userTurn, { kind: 'REPLAY', params: { part: 'recent', exchanges: 1, said: 'آخر رسالة' } });
      await setGate('REPLAY', 'PERSONAL_REPLAY', false);
      assert.equal((await open(user, replay.userTurn)).outcome, 'NOT_AVAILABLE_NOW', 'O1 a closed capability does not open');
      assert.equal((await row(replay.userTurn)).action_state, 'PROPOSED');
      await setGate('REPLAY', 'PERSONAL_REPLAY', true);
      const opened = await open(user, replay.userTurn);
      assert.equal(opened.outcome, 'OPENED');
      assert.equal(opened.session_id, session);
      assert.equal(opened.target_session_id, session);
      assert.equal(opened.resolution, 'RESOLVED');
      assert.deepEqual(opened.action_params, { part: 'recent', exchanges: 1 });
      assert.ok(opened.replay_first_turn_id && opened.replay_last_turn_id, 'O1 the range comes with it');
      assert.equal((await open(user, replay.userTurn)).outcome, 'OPENED', 'O1 re-openable');
      assert.equal((await row(replay.userTurn)).action_state, 'OPENED');
      const stranger = await human();
      assert.equal((await open(stranger, replay.userTurn)).outcome, 'UNAVAILABLE', 'O1 another person reaches nothing');
      assert.equal((await open(stranger, replay.userTurn)).action_kind, null);
      assert.equal(await dismiss(stranger, replay.userTurn), 'UNAVAILABLE');
      assert.equal(await dismiss(user, replay.userTurn), 'DISMISSED');
      assert.equal(await dismiss(user, replay.userTurn), 'ALREADY_DISMISSED');
      assert.equal((await open(user, replay.userTurn)).outcome, 'DISMISSED', 'O1 a dismissed action stays dismissed');
      const nav = await exchange(user, session);
      await write(user, nav.userTurn, { kind: 'OPEN_UNDERSTANDING', params: {} });
      await setGate('REPLAY', 'PERSONAL_REPLAY', false);
      assert.equal((await open(user, nav.userTurn)).outcome, 'OPENED', 'O1 a navigation opens with every gate closed');
      const prefOnly = await exchange(user, session, 'خليك مختصر دايما');
      await write(user, prefOnly.userTurn, null, [said({ field: 'REPLY_LENGTH', value: 'ALWAYS_BRIEF' }, 'خليك مختصر دايما')]);
      assert.equal((await open(user, prefOnly.userTurn)).outcome, 'UNAVAILABLE', 'O1 a preference-only row has no action');
      // A live call: the action of a reply the person cut off (or whose tail was withheld) is never opened; one heard
      // completely is.
      for (const [delivery, expected] of [['INTERRUPTED', 'UNAVAILABLE'], ['WITHHELD_TAIL', 'UNAVAILABLE'], ['COMPLETE', 'OPENED']]) {
        const ex = await exchange(user, session);
        await write(user, ex.userTurn, { kind: 'OPEN_MY_WORLD', params: {} });
        await delivered(user, session, ex.reply, delivery);
        assert.equal((await open(user, ex.userTurn)).outcome, expected, `O1 a call reply ${delivery} → ${expected}`);
      }
    });

    await report.isolated('S1 the Shared World preparation follows its REAL invitation until the World exists', async () => {
      await setGate('SHARED', 'SHARED_DIRECT_INVITATION', true);
      await setGate('SHARED', 'SHARED_DIRECT_WORLD_BIRTH', true);
      const { user: inviter, session } = await person();
      const invitee = await human();
      const otherInvitee = await human();
      // Each invitee holds a Shared ID (the sealed rotation, 0138), which they would give the inviter themselves.
      const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
      const draw = () => {
        let out = '';
        for (let i = 0; i < 12; i += 1) {
          out += ALPHABET[randomInt(32)];
          if (i === 3 || i === 7) out += '-';
        }
        return out;
      };
      const sharedIdOf = async (uid) => {
        const value = draw();
        const [rotated] = await as(uid, 'SELECT * FROM public.rotate_own_sealed_shared_id_v1($1, $2, $3, $4, $5, $6, $7)',
          [randomUUID(), null, value, 1, randomBytes(12), randomBytes(14), randomBytes(16)]);
        assert.ok(rotated, 'S1 a Shared ID was drawn');
        return value;
      };
      const idOfInvitee = await sharedIdOf(invitee);
      const idOfOther = await sharedIdOf(otherInvitee);
      const { userTurn } = await exchange(inviter, session);
      await write(inviter, userTurn, { kind: 'SHARED_WORLD_INVITE', params: { name: 'بيتنا', purpose: 'ترتيبات البيت' } });
      const bind = async (uid, source, command, name, purpose) =>
        (await as(uid, 'SELECT * FROM public.bind_my_prepared_world_suggestion_v1($1, $2, $3, $4)', [source, command, name, purpose]))[0].outcome;
      const list = async (uid) => as(uid, 'SELECT * FROM public.list_my_prepared_world_suggestions_v1()');
      const settle = async (uid, source, outcome) => (await as(uid, 'SELECT * FROM public.settle_my_prepared_world_suggestion_v1($1, $2)', [source, outcome]))[0].outcome;
      const submit = async (uid, command, sharedId) => (await as(uid, 'SELECT * FROM public.submit_shared_world_invitation_v1($1, $2)', [command, sharedId]))[0].outcome;
      const pendingFrom = async (from, to) => (await rows(`SELECT id FROM public.shared_world_direct_invitations
          WHERE inviter_user_id = $1 AND target_user_id = $2 AND status = 'PENDING'`, [from, to])).map((x) => x.id);

      // 1. The first invitation goes to someone who declines it: the preparation stays WAITING, nothing is revealed.
      const declined = randomUUID();
      assert.equal(await submit(inviter, declined, idOfOther), 'SUBMITTED');
      assert.equal(await bind(inviter, userTurn, declined, 'بيتنا الصغير', 'ترتيبات البيت والولاد'), 'BOUND', 'S1 the edited words are kept');
      assert.deepEqual(await list(inviter), [{ source_turn_id: userTurn, name: 'بيتنا الصغير', purpose: 'ترتيبات البيت والولاد', world_id: null }], 'S1 WAITING');
      const [toOther] = await pendingFrom(inviter, otherInvitee);
      assert.equal((await as(otherInvitee, 'SELECT * FROM public.decline_shared_world_invitation_v1($1, $2)', [randomUUID(), toOther]))[0].outcome, 'DECLINED');
      assert.equal((await list(inviter))[0].world_id, null, 'S1 a declined invitation reveals nothing: still WAITING');
      // 2. Another inviter's command, bound here, proves nothing.
      const foreign = randomUUID();
      const stranger = await person();
      assert.equal(await submit(stranger.user, foreign, idOfInvitee), 'SUBMITTED');
      // 3. The person sends it again, to the right person, with the same preparation: it is born when accepted.
      const accepted = randomUUID();
      assert.equal(await submit(inviter, accepted, idOfInvitee), 'SUBMITTED');
      assert.equal(await bind(inviter, userTurn, accepted, 'بيتنا', 'ترتيبات البيت'), 'BOUND');
      assert.equal(await bind(inviter, userTurn, foreign, 'بيتنا', 'ترتيبات البيت'), 'BOUND', 'S1 binding a command is never proof of it');
      assert.equal((await list(inviter))[0].world_id, null, 'S1 pending: WAITING');
      // The stranger's invitation is accepted first: its World is not the inviter's, and it is never revealed to them.
      const [fromStranger] = await pendingFrom(stranger.user, invitee);
      const [strangerWorld] = await as(invitee, 'SELECT * FROM public.accept_shared_world_invitation_v1($1, $2)', [randomUUID(), fromStranger]);
      assert.equal(strangerWorld.outcome, 'BORN');
      assert.equal((await list(inviter))[0].world_id, null, 'S1 another inviter\'s World is never attached');
      const [fromInviter] = await pendingFrom(inviter, invitee);
      const [born] = await as(invitee, 'SELECT * FROM public.accept_shared_world_invitation_v1($1, $2)', [randomUUID(), fromInviter]);
      assert.equal(born.outcome, 'BORN');
      assert.notEqual(born.world_id, strangerWorld.world_id);
      assert.deepEqual(await list(inviter), [{ source_turn_id: userTurn, name: 'بيتنا', purpose: 'ترتيبات البيت', world_id: born.world_id }],
        'S1 the World the person\'s own invitation produced, now that they are its member');
      assert.deepEqual(await list(invitee), [], 'S1 the invitee sees no one else\'s preparation');
      assert.deepEqual(await list(stranger.user), [], 'S1 the other inviter sees nothing of it');
      // 4. Settled once: used for the settings proposal, it is no longer offered; it cannot be bound again.
      assert.equal(await settle(invitee, userTurn, 'USED'), 'UNAVAILABLE', 'S1 only its owner settles it');
      assert.equal(await settle(inviter, userTurn, 'USED'), 'SETTLED');
      assert.equal(await settle(inviter, userTurn, 'DISMISSED'), 'ALREADY_SETTLED');
      assert.deepEqual(await list(inviter), []);
      assert.equal(await bind(inviter, userTurn, randomUUID(), 'x', null), 'UNAVAILABLE');
      // 5. At most five commands are kept, the newest; a bound preparation needs words; a dismissed action binds nothing.
      const other = await exchange(inviter, session);
      await write(inviter, other.userTurn, { kind: 'SHARED_WORLD_INVITE', params: {} });
      assert.equal(await settle(inviter, other.userTurn, 'USED'), 'UNAVAILABLE', 'S1 nothing to settle before it is bound');
      const commands = Array.from({ length: 7 }, () => randomUUID());
      for (const command of commands) assert.equal(await bind(inviter, other.userTurn, command, null, 'غرض'), 'BOUND');
      assert.deepEqual((await row(other.userTurn)).shared_command_ids, commands.slice(-5), 'S1 the five newest commands');
      await asRole('authenticated', inviter);
      await rejected(() => rows('SELECT * FROM public.bind_my_prepared_world_suggestion_v1($1, $2, NULL, NULL)', [other.userTurn, randomUUID()]), ['22023']);
      await rejected(() => rows('SELECT * FROM public.bind_my_prepared_world_suggestion_v1($1, $2, $3, NULL)', [other.userTurn, randomUUID(), 'ا'.repeat(81)]), ['22023']);
      await owner();
      const gone = await exchange(inviter, session);
      await write(inviter, gone.userTurn, { kind: 'SHARED_WORLD_INVITE', params: { name: 'x' } });
      assert.equal(await dismiss(inviter, gone.userTurn), 'DISMISSED');
      assert.equal(await bind(inviter, gone.userTurn, randomUUID(), 'x', null), 'UNAVAILABLE', 'S1 a dismissed action binds nothing');
      const notInvite = await exchange(inviter, session);
      await write(inviter, notInvite.userTurn, { kind: 'OPEN_MY_WORLD', params: {} });
      assert.equal(await bind(inviter, notInvite.userTurn, randomUUID(), 'x', null), 'UNAVAILABLE', 'S1 only an invitation suggestion binds');
    });

    await report.isolated('L1 the list: the owner\'s own rows only, bounded', async () => {
      const a = await person();
      const b = await person();
      const mine = await exchange(a.user, a.session);
      const theirs = await exchange(b.user, b.session);
      await write(a.user, mine.userTurn, { kind: 'OPEN_MY_WORLD', params: {} });
      await write(b.user, theirs.userTurn, { kind: 'OPEN_MY_WORLD', params: {} });
      const listed = await as(a.user, 'SELECT * FROM public.list_my_reply_intents_v1($1::uuid[])', [[mine.userTurn, theirs.userTurn]]);
      assert.deepEqual(listed, [{ source_turn_id: mine.userTurn, action_kind: 'OPEN_MY_WORLD', action_params: {}, action_state: 'PROPOSED',
        resolution: null, preference_outcomes: [], action_not_prepared: false }]);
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
        .replace("andeel_reply_intent_private.multiline_text_ok_v1(p_params -> 'text', 2000)", "andeel_reply_intent_private.multiline_text_ok_v1(p_params -> 'text', 100000)");
      assert.notEqual(weakened, STMT_SHAPE.replace('CREATE FUNCTION', 'CREATE OR REPLACE FUNCTION'), 'N1 the bound was removed');
      await owner();
      await q(weakened);
      assert.equal(await valid('PUBLIC_DRAFT', { title: 'عنوان', text: 'a'.repeat(2001) }), true, 'N1 P1 would fail');
    });

    await report.isolated('N2 NEGATIVE CONTROL: a writer without the "said" grounding saves what the person never asked for', async () => {
      const grounding = 'CASE WHEN char_length(v_said) < 2 OR strpos(v_words, v_said) = 0 THEN';
      assert.equal(STMT_WRITER.split(grounding).length, 2, 'N2 the grounding is in the writer exactly once');
      const weakened = STMT_WRITER.replace('CREATE FUNCTION', 'CREATE OR REPLACE FUNCTION').replace(grounding, 'CASE WHEN false THEN');
      await owner();
      await q(weakened);
      const { user, session } = await person();
      const quoted = await exchange(user, session, 'مراتي بتحب الردود المختصرة');
      assert.equal((await write(user, quoted.userTurn, null, [said({ field: 'REPLY_LENGTH', value: 'ALWAYS_BRIEF' }, 'خليك مختصر دايما')])).preference_outcomes[0].outcome,
        'PROPOSED', 'N2 W3 would fail: the quoted preference is offered as the person\'s own');
    });

    await report.isolated('N3 NEGATIVE CONTROL: a confirmation compared with the version NOW overwrites a newer Settings choice', async () => {
      const turnVersion = 'v_expected := v_row.preference_version;';
      const confirm = STMT_CONFIRM();
      assert.equal(confirm.split(turnVersion).length, 2, 'N3 the turn\'s version is used exactly once');
      await owner();
      await q(confirm.replace('CREATE FUNCTION', 'CREATE OR REPLACE FUNCTION').replace(turnVersion,
        'v_expected := coalesce((SELECT p.version FROM public.interaction_preferences p WHERE p.user_id = v_user), 0);'));
      const { user, session } = await person();
      const c = await exchange(user, session, 'اشرحلي ببساطة على طول');
      await write(user, c.userTurn, null, [said({ field: 'EXPLANATION_STYLE', value: 'SIMPLER' }, 'اشرحلي ببساطة')], 0);
      await owner();
      await rows('SELECT * FROM interaction_preference_private.apply_v1($1, $2, $3, $4)', [user, 'EXPLANATION_STYLE', 'DIRECT', 0]);
      assert.equal((await confirmPrefs(user, c.userTurn)).preference_outcomes[0].outcome, 'SAVED', 'N3 W3 would fail: the newer choice was overwritten');
    });

    await report.isolated('N4 NEGATIVE CONTROL: without the grounding, a part the person\'s words never pointed to is presented as resolved', async () => {
      const grounding = "IF (char_length(andeel_reply_intent_private.norm_v1(v_params ->> 'said')) >= 2";
      assert.equal(STMT_WRITER.split(grounding).length, 2, 'N4 the grounding is in the writer exactly once');
      await owner();
      await q(STMT_WRITER.replace('CREATE FUNCTION', 'CREATE OR REPLACE FUNCTION').replace(grounding, 'IF true OR (false'));
      const { user, session } = await person();
      const first = await exchange(user, session);
      await topic(user, { session, sp: 1, cu: await unit(user, session, first.userTurn, 1) }, [], { name: 'التكلفة' });
      const vague = await exchange(user, session, 'اعملي فيديو من الحتة ديك');
      assert.equal((await write(user, vague.userTurn, { kind: 'VIDEO_EXPORT', params: { part: 'topic', topic: 'التكلفة' } })).resolution, 'RESOLVED',
        'N4 W7 would fail: the reply\'s pick became the person\'s part');
    });

    await report.isolated('N5 NEGATIVE CONTROL: without the conversation-size bound, a count nobody said becomes a range', async () => {
      const bound = "ELSIF (v_params ->> 'exchanges')::integer > v_available THEN";
      assert.equal(STMT_WRITER.split(bound).length, 2, 'N5 the bound is in the writer exactly once');
      await owner();
      await q(STMT_WRITER.replace('CREATE FUNCTION', 'CREATE OR REPLACE FUNCTION').replace(bound, 'ELSIF false THEN'));
      const { user, session } = await person();
      for (let i = 0; i < 3; i += 1) await exchange(user, session);
      const here = await exchange(user, session, 'عايز أشوف الجزء ده تاني');
      assert.equal((await write(user, here.userTurn, { kind: 'REPLAY', params: { part: 'recent', exchanges: 4, said: 'الجزء ده' } })).resolution, 'RESOLVED',
        'N5 W2 would fail: an invented count of 4 over 3 exchanges became a range');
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
