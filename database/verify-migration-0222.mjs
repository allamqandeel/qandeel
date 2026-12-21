// CROSS-TOPIC-KNOWLEDGE-LINKS-01 (QAN-BL-INTEL-13) Addendum D: exact-input revalidation of the analysis commits -
// verification of migration 0222 on a real PostgreSQL (the whole chain applied). Synthetic data only: no provider is called
// and no text of any real conversation exists in this file. Every scenario runs inside one transaction that is rolled back.
//
//   X0  catalogue: the two v2 coordinators (owner postgres, SECURITY DEFINER, empty search_path, v1's volatility, the server
//       channel only, PUBLIC never); their arguments are v1's minus p_expected_same_sp_event_sequence and their row is
//       v1's; the two v1 coordinators are callable by no role (PUBLIC included) and their bodies are still the ones 0222's
//       pre-guard pinned; of the conversation commit family exactly the two v2 coordinators commit for service_role
//   X1  the text: each v2 body is the live v1 body with EXACTLY the declared edits (the sequence validation removed, the
//       first stale authority compares current_sp only) - every other refusal and the lock order byte for byte v1's
//   X2  THE FALSE CONFLICT IS GONE (half): a post-response capture between the token read and the commit (the Same-SP
//       sequence advances, current_sp and the identity version do not) - v1 on that identical state refuses PT409
//       STALE_CONVERSATIONAL_FOCUS_CONTEXT; v2 commits
//   X3  the same for the full exchange coordinator (a written exchange)
//   X4  a GENUINE current_sp move still refuses (half and exchange): PT409 STALE_CONVERSATIONAL_FOCUS_CONTEXT, nothing written
//   X5  a GENUINE world Thread identity move still refuses (half and exchange): PT409 STALE_THREAD_IDENTITY_CONTEXT
//   X6  head of order (CALL_HALF_OUT_OF_ORDER), an abandoned item (SEMANTIC_ITEM_ABANDONED, half and exchange) and a REPLAY
//       (REPLAYED from storage with no token check, half and exchange) behave exactly as in v1
//   X7  roles: v1 refused for service_role (42501); v2 refused for anon and authenticated
//   X8  the analysis-context writer census: 0222's own deploy guard, re-run on the live catalogue, passes; and it refuses a
//       planted writer of an analysis-context table, a planted function reaching a writer, and v1 re-granted to service_role
//   N1  NEGATIVE CONTROL: v1's sequence check re-installed into v2 (comparing the Same-SP sequence with the token's) - the
//       capture scenarios X2 / X3 FAIL with STALE_CONVERSATIONAL_FOCUS_CONTEXT
//   N2  NEGATIVE CONTROL: v2's current_sp check removed - the genuine-move scenarios X4 FAIL (the stale commit is accepted)
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import process from 'node:process';
import { createPersonalReplayRuntime, runVerifier } from './replay-personal-verifier-support.mjs';
import { createScenarioReport } from './verifier-scenarios.mjs';
import { VOICE_CONSENT_V3, grantableVoiceConsent } from './andeel-voice-0188-anchor.mjs';
import { EXCHANGE_V1, EXCHANGE_V2, HALF_V1, HALF_V2, MIGRATION_0222, RETIRED_V1_NAMES, V2_NAMES } from './ctkl-01-0222-anchor.mjs';

const evidence = {};
const rt = createPersonalReplayRuntime(process.env.DATABASE_URL);
const { q, rows, asRole } = rt;
const owner = () => asRole('postgres');
const rejected = (operation, codes, message) => rt.rejected(operation, codes, message);

const migration = (name) => readFileSync(new URL(`./migrations/${name}`, import.meta.url), 'utf8').replace(/\r\n/gu, '\n');
const M0222 = migration(MIGRATION_0222);
/** 0222's deploy guard (section 4), exactly as written: re-run on the live catalogue by X8. */
const GUARD_0222 = (() => {
  const start = M0222.indexOf('DO $$', M0222.indexOf('-- 4. DEPLOY GUARD.'));
  const end = M0222.indexOf('END$$;', start);
  assert.ok(start > 0 && end > start, 'the deploy guard of 0222');
  return M0222.slice(start, end + 'END$$;'.length);
})();
const declaredList = (name) => {
  const start = M0222.indexOf(`${name} constant text[] := ARRAY[`);
  assert.ok(start > 0, `0222 declares ${name}`);
  return [...M0222.slice(start, M0222.indexOf('];', start)).matchAll(/'([a-z_.0-9]+)'/gu)].map((m) => m[1]);
};
const normalize = (text) => text.replace(/\r\n/gu, '\n');
/**
 * RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 Final Corrective Round (B-2 / DEC-14, migration 0256, 2026-12-15; declared):
 * when 0256 is applied, a census guard admits exactly `cognition_private.erasure_detach_kept_origins_v1` as a writer and
 * excludes it from the caller reach, as it already does for `personal_data_private.erase_personal_account_v1`. Each edit
 * must apply exactly once, and the function must be executable by no role. Without 0256 the guard runs unchanged.
 */
async function withKeptOriginDetach(guard) {
  const [{ applied }] = await rows("SELECT to_regproc('cognition_private.erasure_detach_kept_origins_v1') IS NOT NULL AS applied");
  if (!applied) return guard;
  const [grants] = await rows(`SELECT has_function_privilege('service_role', p.oid, 'EXECUTE') AS service, has_function_privilege('authenticated', p.oid, 'EXECUTE') AS authed,
      has_function_privilege('anon', p.oid, 'EXECUTE') AS anon FROM pg_proc p WHERE p.oid = 'cognition_private.erasure_detach_kept_origins_v1'::regproc`);
  assert.deepEqual([grants.service, grants.authed, grants.anon], [false, false, false], '0256 detach is executable by no role');
  const writersAt = "  declared_writers constant text[] := ARRAY[\n    'personal_data_private.erase_personal_account_v1',";
  const reachAt = "WHERE w <> 'personal_data_private.erase_personal_account_v1'";
  assert.equal(guard.split(writersAt).length, 2, 'the declared writers open exactly once');
  assert.equal(guard.split(reachAt).length, 2, 'the reach excludes the erasure writer exactly once');
  return guard
    .replace(writersAt, "  declared_writers constant text[] := ARRAY[\n    'cognition_private.erasure_detach_kept_origins_v1',\n    'personal_data_private.erase_personal_account_v1',")
    .replace(reachAt, "WHERE w NOT IN ('personal_data_private.erase_personal_account_v1', 'cognition_private.erasure_detach_kept_origins_v1')");
}
/**
 * RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 Stage 2 (migration 0278, consolidation establishes a topic, 2026-12-18;
 * declared, the Product Owner's "Fifth CI Failure" authorization): when 0278 is applied, the writer census holds exactly
 * one more writer, public.server_establish_consolidated_topic_v1. It is admitted on exactly these terms, each checked here:
 * owned by postgres, SECURITY DEFINER with an empty search_path, executable by service_role only; of the analysis-context
 * tables it INSERTs exactly one row set into each of conversation_threads, conversation_thread_homes and
 * conversation_thread_identity_evidence and UPDATEs or DELETEs none; and no function calls it (the API's consolidation
 * runtime is its only caller), so the caller reach is unchanged. Without 0278 the guard runs unchanged.
 */
/** Adds names to one of the guard's declared lists, kept in the census's own (C collation) order; each list opens once. */
function addDeclared(guard, list, names) {
  const re = new RegExp(`(  ${list} constant text\\[\\] := ARRAY\\[)([^\\]]*)\\];`);
  const m = guard.match(re);
  assert.ok(m && guard.split(m[0]).length === 2, `the guard's ${list} opens exactly once`);
  const have = [...m[2].matchAll(/'([^']+)'/gu)].map((x) => x[1]);
  const all = [...new Set([...have, ...names])].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  return guard.replace(m[0], `${m[1]}\n${all.map((x) => `    '${x}'`).join(',\n')}];`);
}
/**
 * RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 Stage 3 (0281, the stewardship acts, 2026-12-21; a declared re-anchor, PO
 * "Final PO Authorization"): a SPLIT act establishes its topic through cognition_private.act_establish_split_topic_v1. It
 * is executable by NO role, it INSERTs exactly one topic, its Home and its identity dossier (and the world clocks, which no
 * census counts) and UPDATEs or DELETEs no analysis-context row; it is reached only through the server channel's
 * public.server_record_understanding_act_v1 (0281) and public.server_resolve_pending_correction_v1 (0282), each
 * service_role only. With them declared, the census is otherwise unchanged. Without 0281 the guard runs unchanged.
 */
async function withStewardshipSplit(guard) {
  const sig = 'cognition_private.act_establish_split_topic_v1(uuid,uuid,uuid[])';
  const [{ applied }] = await rows(`SELECT to_regprocedure('${sig}') IS NOT NULL AS applied`);
  if (!applied) return guard;
  const [fn] = await rows(`SELECT p.prosrc AS src, has_function_privilege('service_role', p.oid, 'EXECUTE') AS service,
      has_function_privilege('authenticated', p.oid, 'EXECUTE') AS authed, has_function_privilege('anon', p.oid, 'EXECUTE') AS anon,
      EXISTS (SELECT 1 FROM aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) x WHERE x.grantee = 0 AND x.privilege_type = 'EXECUTE') AS pub
      FROM pg_proc p WHERE p.oid = '${sig}'::regprocedure`);
  assert.deepEqual([fn.service, fn.authed, fn.anon, fn.pub], [false, false, false, false], '0281 SPLIT establishment is executable by no role');
  const writes = [...new Set([...fn.src.matchAll(/(insert\s+into|update|delete\s+from)\s+(?:public\.)?(conversation_[a-z_]+)\b/giu)]
    .map((m) => `${m[1].toUpperCase().replace(/\s+/gu, ' ')} ${m[2]}`).filter((w) => !/conversation_world_/u.test(w)))].sort();
  assert.deepEqual(writes, ['INSERT INTO conversation_thread_homes', 'INSERT INTO conversation_thread_identity_evidence', 'INSERT INTO conversation_threads'],
    '0281 SPLIT establishment inserts one topic, its Home and its identity dossier, and updates or deletes no analysis-context row');
  const reach = ['server_record_understanding_act_v1', 'server_resolve_pending_correction_v1'];
  const present = (await rows(`SELECT p.proname::text AS f, has_function_privilege('service_role', p.oid, 'EXECUTE') AS service,
      has_function_privilege('authenticated', p.oid, 'EXECUTE') AS authed, has_function_privilege('anon', p.oid, 'EXECUTE') AS anon
      FROM pg_proc p WHERE p.pronamespace = 'public'::regnamespace AND p.proname = ANY($1::text[]) ORDER BY 1`, [reach]));
  for (const p of present) assert.deepEqual([p.service, p.authed, p.anon], [true, false, false], `${p.f} is the server channel's alone`);
  return addDeclared(addDeclared(guard, 'declared_writers', ['cognition_private.act_establish_split_topic_v1']), 'declared_callers', present.map((p) => p.f));
}
async function withConsolidatedEstablishment(guard) {
  const name = 'public.server_establish_consolidated_topic_v1';
  const [{ applied }] = await rows(`SELECT to_regprocedure('${name}(uuid,jsonb,text,jsonb)') IS NOT NULL AS applied`);
  if (!applied) return guard;
  const [fn] = await rows(`SELECT pg_get_userbyid(p.proowner) AS owner, p.prosecdef AS definer, p.proconfig AS config, p.prosrc AS src,
      has_function_privilege('service_role', p.oid, 'EXECUTE') AS service, has_function_privilege('authenticated', p.oid, 'EXECUTE') AS authed,
      has_function_privilege('anon', p.oid, 'EXECUTE') AS anon FROM pg_proc p WHERE p.oid = '${name}(uuid,jsonb,text,jsonb)'::regprocedure`);
  assert.deepEqual([fn.owner, fn.definer, fn.config, fn.service, fn.authed, fn.anon], ['postgres', true, ['search_path=""'], true, false, false],
    '0278 establishment: a postgres-owned definer with an empty search_path, executable by service_role only');
  const writes = [...fn.src.matchAll(/(insert\s+into|update|delete\s+from)\s+(?:public\.)?(conversation_[a-z_]+)\b/giu)]
    .map((m) => `${m[1].toUpperCase().replace(/\s+/gu, ' ')} ${m[2]}`).filter((w) => !/conversation_world_/u.test(w));
  assert.deepEqual(writes, ['INSERT INTO conversation_threads', 'INSERT INTO conversation_thread_homes', 'INSERT INTO conversation_thread_identity_evidence'],
    '0278 establishment inserts one topic, its Home and its identity dossier, and updates or deletes no analysis-context row');
  // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 Stage 3 (0287, the label-only reconciliation, 2026-12-21; a declared
  // re-anchor, PO "Final PO Authorization"): with 0287 applied exactly one function calls it - 0287's
  // public.server_decide_reconciliation_v1, the server channel's alone (service_role only), which establishes the topic a
  // label-only live reading named through this one canonical establishment. Without 0287 no function calls it.
  const callers = (await rows(`SELECT DISTINCT p.proname::text AS f, has_function_privilege('service_role', p.oid, 'EXECUTE') AS service,
        has_function_privilege('authenticated', p.oid, 'EXECUTE') AS authed, has_function_privilege('anon', p.oid, 'EXECUTE') AS anon
      FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
      WHERE n.nspname NOT IN ('pg_catalog', 'information_schema') AND p.oid <> '${name}(uuid,jsonb,text,jsonb)'::regprocedure
        AND p.prosrc ~ '\\mserver_establish_consolidated_topic_v1\\s*\\(' ORDER BY 1`));
  const labelOnly = (await rows("SELECT count(*)::int AS c FROM pg_proc WHERE proname = 'server_decide_reconciliation_v1' AND prosrc LIKE '%ISR-01 (0287)%'"))[0].c > 0;
  assert.deepEqual(callers.map((c) => [c.f, c.service, c.authed, c.anon]), labelOnly ? [['server_decide_reconciliation_v1', true, false, false]] : [],
    '0278 establishment is called by no function (with 0287: by its service_role-only reconciliation decision alone)');
  if (labelOnly) guard = addDeclared(guard, 'declared_callers', ['server_decide_reconciliation_v1']);
  const writersEnd = "    'public.server_record_thread_semantic_knowledge_v1'];";
  assert.equal(guard.split(writersEnd).length, 2, 'the declared writers close exactly once');
  return guard.replace(writersEnd, "    'public.server_establish_consolidated_topic_v1',\n    'public.server_record_thread_semantic_knowledge_v1'];");
}
/**
 * RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 Stage 2 (migration 0270, the interpretation writer, 2026-12-17; declared):
 * when 0270 is applied, the functions reaching an analysis-context writer are the declared list plus exactly 0270's three
 * wrappers. Each calls ONE declared function (0226's two fenced commits; 0210 / 0213's topic-knowledge writer) with its
 * own arguments, inside its own transaction, and writes nothing itself: the writer census is unchanged. The edit must
 * apply exactly once, and each wrapper must reach the server channel only. Without 0270 the guard runs unchanged.
 */
async function withInterpretationWrappers(guard) {
  const wrappers = ['server_commit_interpreted_call_half_v1', 'server_commit_interpreted_exchange_v1', 'server_record_interpreted_thread_knowledge_v1'];
  const [{ applied }] = await rows("SELECT to_regprocedure('cognition_private.interpretation_writer_v1()') IS NOT NULL AS applied");
  if (!applied) return guard;
  const grants = await rows(`SELECT p.proname, has_function_privilege('service_role', p.oid, 'EXECUTE') AS service, has_function_privilege('authenticated', p.oid, 'EXECUTE') AS authed,
      has_function_privilege('anon', p.oid, 'EXECUTE') AS anon FROM pg_proc p WHERE p.pronamespace = 'public'::regnamespace AND p.proname = ANY($1::text[]) ORDER BY 1`, [wrappers]);
  assert.deepEqual(grants.map((g) => [g.proname, g.service, g.authed, g.anon]), wrappers.map((w) => [w, true, false, false]), '0270\'s wrappers reach the server channel only');
  const callersEnd = "    'server_commit_finalized_exchange_v1'];";
  assert.equal(guard.split(callersEnd).length, 2, 'the declared callers close exactly once');
  return guard.replace(callersEnd, `    'server_commit_finalized_exchange_v1',\n${wrappers.map((w) => `    '${w}'`).join(',\n')}];`);
}

/** The declared edits (0222 header, THE RULE), applied to a v1 body; each must apply exactly once. */
const VALIDATION_V1 = `  IF p_expected_same_sp_event_sequence IS NULL OR p_expected_same_sp_event_sequence < 0
     OR (p_expected_current_sp IS NOT NULL AND p_expected_current_sp < 1) THEN
    RAISE EXCEPTION 'INVALID_FOCUS_CONTEXT_TOKEN' USING ERRCODE='22023',
      DETAIL='The expected semantic-clock token is (current_sp >= 1 or NULL before the first SP, same_sp_event_sequence >= 0).';`;
const VALIDATION_V2 = `  IF p_expected_current_sp IS NOT NULL AND p_expected_current_sp < 1 THEN
    RAISE EXCEPTION 'INVALID_FOCUS_CONTEXT_TOKEN' USING ERRCODE='22023',
      DETAIL='The expected semantic-clock token is current_sp (>= 1, or NULL before the first SP).';`;
const RULE_COMMENT = (indent) => `${indent}-- Stale-context protection, first authority: the Session Semantic Clock's committed position - exactly the analysis
${indent}-- input it versions (CTKL-01 0222). The Same-SP event sequence orders events inside the open SP and is no input.`;
const EDITS = {
  exchange: [[VALIDATION_V1, VALIDATION_V2], [`  -- Stale-context protection, first authority: the Session Semantic Clock.
  both_exist := user_state = 'COMPLETE';
  IF NOT both_exist
     AND (clock_row.current_sp IS DISTINCT FROM p_expected_current_sp
          OR clock_row.same_sp_event_sequence IS DISTINCT FROM p_expected_same_sp_event_sequence) THEN`, `${RULE_COMMENT('  ')}
  both_exist := user_state = 'COMPLETE';
  IF NOT both_exist
     AND clock_row.current_sp IS DISTINCT FROM p_expected_current_sp THEN`]],
  half: [[VALIDATION_V1, VALIDATION_V2], [`    -- Stale-context protection, first authority: the Session Semantic Clock.
    IF clock_row.current_sp IS DISTINCT FROM p_expected_current_sp
       OR clock_row.same_sp_event_sequence IS DISTINCT FROM p_expected_same_sp_event_sequence THEN`, `${RULE_COMMENT('    ')}
    IF clock_row.current_sp IS DISTINCT FROM p_expected_current_sp THEN`]],
};
function applyEdits(text, edits) {
  let out = text;
  for (const [from, to] of edits) {
    assert.equal(out.split(from).length - 1, 1, `the declared edit applies exactly once: ${from.slice(0, 80)}`);
    out = out.replace(from, () => to);
  }
  return out;
}
/** The two v2 stale conditions, as the negative controls weaken them. */
const STALE_HALF_V2 = '    IF clock_row.current_sp IS DISTINCT FROM p_expected_current_sp THEN';
const STALE_EXCHANGE_V2 = '     AND clock_row.current_sp IS DISTINCT FROM p_expected_current_sp THEN';

// ------------------------------------------------------------------ helpers (the 0191 / 0220 / 0221 verifiers' fixtures)
const LIVE = 'PERSONAL_LIVE_CALL';
const ROUTE = ['FAST', 'RUNTIME_ROUTING_V2_FAST_DEFAULT'];
const PROVENANCE = ['cu-anchor-mapper-v1', 'stage-1.2-cu-commitment-v1', 'OPENAI', 'gpt-5-mini', 'cu-segmentation-anchored-v1'];
const FOCUS_PROVENANCE = ['conversational-focus-evaluator-v1', 'stage-1.2-1.3-reference-attention-v1', 'OPENAI', 'gpt-5-mini', 'focus-resolution-anchored-v2', 1];
const THREAD_PROVENANCE = ['thread-establishment-evaluator-v1', 'stage-1.3-thread-establishment-v1', 'OPENAI', 'gpt-5-mini', 'thread-establishment-evidence-path-v1', 1];
const CONTINUITY_PROVENANCE = ['thread-continuity-evaluator-v1', 'stage-1.3-thread-lifecycle-v1', 'OPENAI', 'gpt-5-mini', 'thread-continuity-identity-v1', 1, 'thread-lifecycle-reducer-v1'];
const LF_REDUCER_VERSION = 'live-focus-reducer-v1';

async function server(sql, values = []) {
  await asRole('service_role');
  const result = await rows(sql, values);
  await owner();
  return result;
}
const one = async (sql, values = []) => (await server(sql, values))[0];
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
async function setGate(scope = LIVE, flag = 'ENABLED', requirements = 'SATISFIED') {
  await owner();
  await rows("SELECT * FROM voice_private.set_voice_launch_capability_v1($1, $2, $3, 'verify-0222', 'real-PostgreSQL proof')", [scope, flag, requirements]);
}
const grant = async (user) =>
  (await one('SELECT * FROM public.server_grant_voice_recording_consent_v1($1, $2, $3)', [user, randomUUID(), await grantableVoiceConsent(one)])).outcome;
async function activeCall() {
  const user = await human();
  const session = await newSession(user);
  await setGate();
  assert.equal(await grant(user), 'GRANTED');
  const call = randomUUID();
  assert.equal((await one('SELECT * FROM public.server_begin_call_v1($1, $2, $3, $4)', [user, session, call, randomUUID()])).outcome, 'BEGUN');
  const a = await one('SELECT * FROM public.server_activate_call_v1($1, $2, 1)', [user, call]);
  assert.equal(a.outcome, 'ACTIVE');
  return { user, session, call, recording: a.recording_id, epoch: 1, next: { USER: 0, QANDEEL: 0 }, end: { USER: 0, QANDEEL: 0 } };
}
async function audio(x, track, endMs) {
  const r = await one('SELECT * FROM public.server_add_call_segment_v2($1, $2, $3, $4, $5, $6, $7, 4096, 20)',
    [x.user, x.recording, x.epoch, track, x.next[track], x.end[track], endMs]);
  assert.equal(r.outcome, 'ADDED', `${track} ${x.end[track]}-${endMs}`);
  x.next[track] += 1;
  x.end[track] = endMs;
}
const COMMIT_SQL = 'SELECT * FROM public.server_commit_live_call_turn_v1($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)';
async function spokenTurn(x, content = 'أنا بخير والحمد لله') {
  await audio(x, 'USER', x.end.USER + 1000);
  const r = await one(COMMIT_SQL, [x.user, x.call, x.epoch, randomUUID(), randomUUID(), 'SPEECH', content, 'HIGH', x.end.USER - 1000, x.end.USER, [], randomUUID(), randomUUID()]);
  assert.equal(r.outcome, 'COMMITTED');
  assert.equal((await one('SELECT * FROM public.server_store_call_turn_safety_v1($1, $2, $3, $4)', [x.user, x.call, r.call_turn_index, 'ALLOW'])).outcome, 'STORED');
  return { idx: r.call_turn_index, turn: r.turn_id, content };
}
/** The reply of call turn `idx`, generated, played out and closed: its ASSISTANT half becomes analysable. */
async function playedReply(x, idx, text = 'تمام، احكيلي أكتر.') {
  assert.equal((await one('SELECT * FROM public.server_register_call_reply_segment_v1($1, $2, $3, $4, $5, $6, $7, $8, $9)',
    [x.user, x.call, x.epoch, idx, 0, text, 0, 400, []])).outcome, 'REGISTERED');
  assert.equal((await one('SELECT * FROM public.server_finish_call_reply_generation_v1($1, $2, $3, $4, $5, $6)', [x.user, x.call, x.epoch, idx, 'COMPLETE', 400])).outcome, 'FINISHED');
  const start = x.end.QANDEEL;
  assert.equal((await one('SELECT * FROM public.server_confirm_call_playout_v1($1, $2, $3, $4, $5, $6)', [x.user, x.call, x.epoch, idx, 400, start])).outcome, 'ADVANCED');
  await audio(x, 'QANDEEL', start + 400);
  const c = await one('SELECT * FROM public.server_close_live_call_exchange_v1($1, $2, $3, $4, $5, $6, $7)', [x.user, x.call, x.epoch, idx, 'PLAYED_OUT', randomUUID(), randomUUID()]);
  assert.equal(c.outcome, 'CLOSED');
  return { turn: c.assistant_turn_id, content: text };
}
/** One call turn with its played reply: both halves queued, in order. */
async function callExchange() {
  const x = await activeCall();
  const t = await spokenTurn(x);
  const reply = await playedReply(x, t.idx);
  return { x, t, reply };
}
/** A completed written exchange through the text path's own commands. */
async function textExchange(user, session, content = 'كان يوم طويل في الشغل.', reply = 'إيه اللي خلاه طويل؟') {
  await owner();
  await q("UPDATE public.conversation_turns SET created_at = created_at - interval '2 days' WHERE user_id = $1", [user]);
  await asRole('authenticated', user);
  const userTurn = randomUUID();
  await rows('SELECT * FROM create_user_conversation_turn($1, $2, $3, $4)', [userTurn, session, content, null]);
  await asRole('service_role');
  await rows('SELECT * FROM claim_conversation_turn($1, $2, $3, $4, $5)', [session, user, userTurn, ...ROUTE]);
  const assistantTurn = randomUUID();
  await rows('SELECT * FROM finalize_conversation_turn_v2($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)',
    [session, user, userTurn, assistantTurn, reply, 'ALLOW', randomUUID(), null, null, null]);
  await owner();
  await q('UPDATE public.conversation_turns SET created_at = clock_timestamp() WHERE id = ANY ($1::uuid[])', [[userTurn, assistantTurn]]);
  return { user, session, userTurn, assistantTurn, content, reply };
}
async function textWorld() {
  const user = await human();
  return { user, session: await newSession(user) };
}
const points = (value) => Array.from(value);
const clockOf = async (session) => {
  await owner();
  return (await rows('SELECT current_sp AS sp, same_sp_event_sequence::text AS seq FROM public.session_semantic_clocks WHERE session_id = $1', [session]))[0];
};
const versionOf = async (user) => {
  await owner();
  return (await rows('SELECT COALESCE((SELECT current_version FROM public.conversation_world_thread_identity_clocks WHERE user_id = $1), 0)::text AS v', [user]))[0].v;
};
/** The analysis token as the worker reads it before its provider calls: (current_sp, Same-SP sequence, identity version). */
const tokenOf = async (x) => ({ ...(await clockOf(x.session)), version: await versionOf(x.user) });
function payload(content) {
  const id = randomUUID();
  return {
    units: [{ unit_id: id, span_start: 0, span_end: points(content).length }],
    bundles: [{ unit_id: id, functions: ['INFORM_REPORT'], sequence_position: 'UNMARKED', target_cu_id: null, references: [], claim_attributions: [],
      attention: { kind: 'NO_INDEPENDENT_FOCUS', reason: 'INCIDENTAL_OR_SUBORDINATE', emerging_focus_id: null, creates_focus: false, grounding_reference_index: null } }],
    threads: [{ unit_id: id, decision: 'NO_ESTABLISHMENT', no_establishment_reason: 'NO_INDEPENDENT_FOCUS', emerging_focus_id: null, path: null,
      thread_id: null, home_anchor_id: null, thread_established_event_id: null, evidence: [], explicit_selection_grounding: null, origin_state: 'NONE', origin_thread_ids: [] }],
    lifecycles: [{ unit_id: id, outcome: 'NO_THREAD_ACTION', emerging_focus_id: null, thread_id: null, binding_kind: null, focus_binding_id: null,
      identity_evidence: [], prior_identity_evidence: [], candidate_thread_ids: [], lifecycle_transitions: [] }],
    live: [{ unit_id: id, effective_kind: 'NONE', effective_ref: null, transition: false, reason_code: null, transition_event_id: null }],
  };
}
const placeholders = (n) => Array.from({ length: n }, (_, i) => {
  const k = i + 1;
  return [8, 9, 10, 11, 12].includes(k) ? `$${k}::jsonb` : `$${k}`;
}).join(',');
const exchangePlaceholders = (n) => Array.from({ length: n }, (_, i) => {
  const k = i + 1;
  return [5, 6, 7, 8, 9, 12, 13, 14, 15, 16].includes(k) ? `$${k}::jsonb` : `$${k}`;
}).join(',');
const HALF_V2_SQL = `SELECT * FROM public.commit_conversation_units_call_half_v2(${placeholders(39)})`;
const HALF_V1_SQL = `SELECT * FROM public.commit_conversation_units_call_half_v1(${placeholders(40)})`;
const EXCHANGE_V2_SQL = `SELECT * FROM public.commit_finalized_exchange_with_full_semantic_chain_v2(${exchangePlaceholders(43)})`;
const EXCHANGE_V1_SQL = `SELECT * FROM public.commit_finalized_exchange_with_full_semantic_chain_v1(${exchangePlaceholders(44)})`;
const halfPayload = (x, idx, half, turn, content) => {
  const p = payload(content);
  return [x.session, x.user, x.call, idx, half, turn, randomUUID(), JSON.stringify(p.units), JSON.stringify(p.bundles), JSON.stringify(p.threads),
    JSON.stringify(p.lifecycles), JSON.stringify(p.live), ...PROVENANCE, ...FOCUS_PROVENANCE, ...THREAD_PROVENANCE, ...CONTINUITY_PROVENANCE, LF_REDUCER_VERSION];
};
const exchangePayload = (e) => {
  const u = payload(e.content);
  const a = payload(e.reply);
  return [e.session, e.user, e.userTurn, randomUUID(), JSON.stringify(u.units), JSON.stringify(u.bundles), JSON.stringify(u.threads),
    JSON.stringify(u.lifecycles), JSON.stringify(u.live), e.assistantTurn, randomUUID(), JSON.stringify(a.units), JSON.stringify(a.bundles),
    JSON.stringify(a.threads), JSON.stringify(a.lifecycles), JSON.stringify(a.live), ...PROVENANCE, ...FOCUS_PROVENANCE, ...THREAD_PROVENANCE,
    ...CONTINUITY_PROVENANCE, LF_REDUCER_VERSION];
};
/**
 * The token's Same-SP sequence, which v2 ignores, is published to the transaction before every v2 commit: ONLY the
 * negative control N1 reads it (v1's sequence check re-installed compares the clock with exactly the token's value).
 */
const publishTokenSequence = async (token) => { await owner(); await q("SELECT set_config('ctkl_0222.token_sequence', $1, true)", [String(token.seq)]); };
/** A half through v2, as the worker commits it (service_role); `fixed` reuses one exact batch (a replay). */
async function halfV2(x, idx, half, turn, content, token, fixed = null) {
  await publishTokenSequence(token);
  return one(HALF_V2_SQL, [...(fixed ?? halfPayload(x, idx, half, turn, content)), token.sp, token.version]);
}
/** The same half through the retired v1, as its owner (no role may call it), with the token's Same-SP sequence. */
async function halfV1AsOwner(x, idx, half, turn, content, token) {
  await owner();
  return (await rows(HALF_V1_SQL, [...halfPayload(x, idx, half, turn, content), token.sp, token.seq, token.version]))[0];
}
async function exchangeV2(e, token, fixed = null) {
  await publishTokenSequence(token);
  return one(EXCHANGE_V2_SQL, [...(fixed ?? exchangePayload(e)), token.sp, token.version]);
}
async function exchangeV1AsOwner(e, token) {
  await owner();
  return (await rows(EXCHANGE_V1_SQL, [...exchangePayload(e), token.sp, token.seq, token.version]))[0];
}
/**
 * One post-response capture: the 0072 seam every one of the seven clock-advancing post-response writes reaches first
 * (historical_capture_begin_v1 -> reserve_session_same_sp_event_v1, at the open head). It is the first capture of this
 * person and Session in the transaction, so it reserves a new Same-SP slot.
 */
async function capture(x) {
  await owner();
  return (await rows('SELECT * FROM public.historical_capture_begin_v1($1, $2, false)', [x.user, x.session]))[0];
}
/** A genuine world Thread identity move: exactly what an identity-changing lifecycle commit does (+1, the only change the guard admits). */
async function moveIdentity(user) {
  await owner();
  const r = await q('UPDATE public.conversation_world_thread_identity_clocks SET current_version = current_version + 1 WHERE user_id = $1', [user]);
  assert.equal(r.rowCount, 1, 'the identity clock row exists and moved by one');
}
const claim = (session, token) => one('SELECT * FROM public.server_claim_call_analysis_item_v1($1, $2)', [session, token]);
const settle = (session, callId, idx, half, token, outcome, code = null) =>
  one('SELECT * FROM public.server_settle_call_analysis_item_v1($1, $2, $3, $4, $5, $6, $7)', [session, callId, idx, half, token, outcome, code]);
const due = (session) => q("UPDATE voice_private.call_analysis_queue SET next_attempt_at = clock_timestamp() - interval '1 second' WHERE session_id = $1 AND next_attempt_at IS NOT NULL", [session]);
/** Abandons the head item of a Session's order for a confirmed integrity failure, through the worker's own commands (B3). */
async function abandonHead(session, callId) {
  const tok = randomUUID();
  const c1 = await claim(session, tok);
  assert.equal(c1.outcome, 'CLAIMED', JSON.stringify(c1));
  assert.equal((await settle(session, callId, c1.call_turn_index, c1.half, tok, 'INTEGRITY_FAILURE', 'FULL_SEMANTIC_BATCH_INTEGRITY')).queue_state, 'RETRY_WAIT');
  await owner();
  await due(session);
  assert.equal((await claim(session, tok)).outcome, 'CLAIMED');
  assert.equal((await settle(session, callId, c1.call_turn_index, c1.half, tok, 'INTEGRITY_FAILURE', 'FULL_SEMANTIC_BATCH_INTEGRITY')).queue_state, 'ABANDONED_INTEGRITY');
  return c1;
}
const unitCount = async (session) => { await owner(); return (await rows('SELECT count(*)::int AS n FROM public.conversation_units WHERE session_id = $1', [session]))[0].n; };

// ------------------------------------------------------------------ the behaviour scenarios (shared with the negative controls)
/** X2: a capture between the token read and the half commit; v1 on that state refuses, v2 commits. */
async function captureHalfScenario({ withV1 = true } = {}) {
  const { x, t, reply } = await callExchange();
  assert.equal((await halfV2(x, t.idx, 'USER', t.turn, t.content, await tokenOf(x))).outcome, 'COMMITTED', 'the USER half (fresh token)');
  const token = await tokenOf(x);
  const begun = await capture(x);
  const after = await tokenOf(x);
  assert.equal(after.sp, token.sp, 'the capture moves no current_sp');
  assert.equal(BigInt(after.seq), BigInt(token.seq) + 1n, 'the capture advances the Same-SP sequence by one');
  assert.equal(after.version, token.version, 'the capture moves no world Thread identity version');
  assert.equal(begun.session_position, token.sp, 'the capture is at the open head');
  if (withV1) {
    await rejected(() => halfV1AsOwner(x, t.idx, 'ASSISTANT', reply.turn, reply.content, token), ['PT409'], /STALE_CONVERSATIONAL_FOCUS_CONTEXT/u);
  }
  const before = await unitCount(x.session);
  const r = await halfV2(x, t.idx, 'ASSISTANT', reply.turn, reply.content, token);
  assert.equal(r.outcome, 'COMMITTED', 'v2 commits the half its analysis computed, the capture notwithstanding');
  assert.equal(await unitCount(x.session), before + 1, 'its unit is written');
  assert.equal((await clockOf(x.session)).sp, token.sp + 1, 'and it allocates the next SP from the locked clock');
  return { token, after };
}
/** X3: the same for the full exchange coordinator. */
async function captureExchangeScenario({ withV1 = true } = {}) {
  const w = await textWorld();
  const e1 = await textExchange(w.user, w.session);
  await exchangeV2(e1, await tokenOf(w));
  const e2 = await textExchange(w.user, w.session, 'نمت متأخر.', 'كام ساعة؟');
  const token = await tokenOf(w);
  await capture(w);
  const after = await tokenOf(w);
  assert.deepEqual([after.sp, BigInt(after.seq), after.version], [token.sp, BigInt(token.seq) + 1n, token.version], 'only the Same-SP sequence moved');
  if (withV1) await rejected(() => exchangeV1AsOwner(e2, token), ['PT409'], /STALE_CONVERSATIONAL_FOCUS_CONTEXT/u);
  const r = await exchangeV2(e2, token);
  assert.equal(r.live_head, token.sp + 2, 'v2 commits the exchange (its two units take the next two SPs)');
  return { token, after };
}
/** X4: a genuine current_sp move between the token read and the commit refuses, nothing written. */
async function movedSpHalfScenario() {
  const { x, t, reply } = await callExchange();
  const token = await tokenOf(x);
  assert.equal((await halfV2(x, t.idx, 'USER', t.turn, t.content, token)).outcome, 'COMMITTED');
  const before = await unitCount(x.session);
  await rejected(() => halfV2(x, t.idx, 'ASSISTANT', reply.turn, reply.content, token), ['PT409'], /^STALE_CONVERSATIONAL_FOCUS_CONTEXT$/u);
  assert.equal(await unitCount(x.session), before, 'nothing written');
}
async function movedSpExchangeScenario() {
  const w = await textWorld();
  const e1 = await textExchange(w.user, w.session);
  const e2 = await textExchange(w.user, w.session, 'نمت متأخر.', 'كام ساعة؟');
  const token = await tokenOf(w);
  await exchangeV2(e1, token);
  const before = await unitCount(w.session);
  await rejected(() => exchangeV2(e2, token), ['PT409'], /^STALE_CONVERSATIONAL_FOCUS_CONTEXT$/u);
  assert.equal(await unitCount(w.session), before, 'nothing written');
}

// ------------------------------------------------------------------ X0 / X1 catalogue and text
async function verifyCatalogue(report) {
  await report.section('X0 the v2 coordinators: postgres, definer, empty search_path, v1\'s volatility, service_role only; v1\'s arguments minus the sequence, v1\'s row; v1 no role\'s; the family commits through exactly v2', async () => {
    await owner();
    const posture = async (fn) => (await rows(`SELECT pg_get_userbyid(p.proowner) AS owner, p.prosecdef AS definer, p.proconfig AS config, p.provolatile AS volatility,
        has_function_privilege('anon', p.oid, 'EXECUTE') AS anon, has_function_privilege('authenticated', p.oid, 'EXECUTE') AS auth,
        has_function_privilege('service_role', p.oid, 'EXECUTE') AS service,
        EXISTS (SELECT 1 FROM aclexplode(COALESCE(p.proacl, acldefault('f', p.proowner))) a WHERE a.grantee = 0) AS public,
        pg_get_function_arguments(p.oid) AS args, pg_get_function_result(p.oid) AS result FROM pg_proc p WHERE p.oid = $1::regprocedure`, [fn]))[0];
    for (const [v1, v2] of [[EXCHANGE_V1, EXCHANGE_V2], [HALF_V1, HALF_V2]]) {
      const a = await posture(v1);
      const b = await posture(v2);
      assert.deepEqual([b.owner, b.definer, b.config, b.volatility], ['postgres', true, ['search_path=""'], a.volatility], `${v2}: owner, definer, search_path, volatility`);
      assert.deepEqual([b.anon, b.auth, b.service, b.public], [false, false, true, false], `${v2}: the server channel only`);
      assert.deepEqual([a.anon, a.auth, a.service, a.public], [false, false, false, false], `${v1}: retired, callable by no role`);
      assert.equal(a.args.split(', p_expected_same_sp_event_sequence bigint,').length, 2, `${v1} carries the sequence argument once, between the two tokens`);
      assert.equal(b.args, a.args.replace(', p_expected_same_sp_event_sequence bigint,', ','), `${v2}: v1's arguments without the sequence`);
      assert.equal(b.result, a.result, `${v2}: v1's row`);
    }
    // The v1 bodies are still the ones 0222's pre-guard pinned (no later migration changed them).
    const md5 = async (fn) => (await rows("SELECT md5(replace(prosrc, E'\\r', '')) AS h FROM pg_proc WHERE oid = $1::regprocedure", [fn]))[0].h;
    assert.ok(M0222.includes(`IS DISTINCT FROM '${await md5(HALF_V1)}'`) && M0222.includes(`IS DISTINCT FROM '${await md5(EXCHANGE_V1)}'`), 'the v1 bodies are the pinned ones');
    const committing = await rows(`SELECT p.proname FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace WHERE n.nspname = 'public'
        AND (p.proname LIKE 'commit\\_conversation\\_units%' OR p.proname LIKE 'commit\\_finalized\\_exchange%')
        AND has_function_privilege('service_role', p.oid, 'EXECUTE') ORDER BY p.proname`);
    assert.deepEqual(committing.map((r) => r.proname), [...V2_NAMES], 'of the conversation commit family exactly the two v2 coordinators commit for service_role');
  });
  await report.section('X1 each v2 body is the live v1 body with exactly the declared edits: the sequence validation removed, the first stale authority current_sp only; nothing else', async () => {
    await owner();
    const body = async (fn) => normalize((await rows('SELECT prosrc FROM pg_proc WHERE oid = $1::regprocedure', [fn]))[0].prosrc);
    for (const [kind, v1, v2] of [['exchange', EXCHANGE_V1, EXCHANGE_V2], ['half', HALF_V1, HALF_V2]]) {
      const expected = applyEdits(await body(v1), EDITS[kind]);
      const live = await body(v2);
      assert.equal(live, expected, `${kind}: v2 = v1 + exactly the declared edits`);
      assert.equal(live.includes('p_expected_same_sp_event_sequence'), false, `${kind}: no trace of the sequence argument`);
      assert.equal(live.includes('same_sp_event_sequence IS DISTINCT FROM'), false, `${kind}: the sequence is compared with nothing`);
      assert.equal((live.match(/ERRCODE='PT409'/gu) ?? []).length, 2, `${kind}: exactly the two stale refusals`);
      // The rest of the refusals, the lock order (the Session clock row first) and the replay are v1's, byte for byte.
      for (const code of ['INVALID_COMMIT_IDENTITY', 'FORBIDDEN', 'SEMANTIC_ITEM_ABANDONED', 'FULL_SEMANTIC_BATCH_INTEGRITY', 'STALE_THREAD_IDENTITY_CONTEXT', 'WORLD_THREAD_IDENTITY_CLOCK_MISSING']) {
        assert.equal(live.split(code).length, (await body(v1)).split(code).length, `${kind}: ${code} sites unchanged`);
      }
    }
    evidence.textProof = 'v2 = live v1 with exactly the two declared edits (validation; first stale authority), both coordinators';
  });
}

// ------------------------------------------------------------------ X2..X8, N1, N2 behaviour
async function verifyBehaviour(report) {
  await owner();
  await q('BEGIN');
  try {
    await report.isolated('X2 the false conflict is gone (half): a capture between the token read and the commit - v1 on that state refuses PT409, v2 commits', async () => {
      const { token, after } = await captureHalfScenario();
      evidence.captureHalf = { tokenAtRead: token, clockAtCommit: after, v1: 'PT409 STALE_CONVERSATIONAL_FOCUS_CONTEXT', v2: 'COMMITTED' };
    });
    await report.isolated('X3 the false conflict is gone (exchange): a capture between the token read and the commit - v1 refuses PT409, v2 commits', async () => {
      const { token, after } = await captureExchangeScenario();
      evidence.captureExchange = { tokenAtRead: token, clockAtCommit: after, v1: 'PT409 STALE_CONVERSATIONAL_FOCUS_CONTEXT', v2: 'COMMITTED' };
    });
    await report.isolated('X4 a genuine current_sp move still refuses (half and exchange): PT409 STALE_CONVERSATIONAL_FOCUS_CONTEXT, nothing written', async () => {
      await movedSpHalfScenario();
      await movedSpExchangeScenario();
    });
    await report.isolated('X5 a genuine world Thread identity move still refuses (half and exchange): PT409 STALE_THREAD_IDENTITY_CONTEXT, nothing written', async () => {
      // The person's identity clock row exists from their first semantic commit on; the move is then exactly +1.
      const { x, t, reply } = await callExchange();
      assert.equal((await halfV2(x, t.idx, 'USER', t.turn, t.content, await tokenOf(x))).outcome, 'COMMITTED');
      const token = await tokenOf(x);
      await moveIdentity(x.user);
      const before = await unitCount(x.session);
      await rejected(() => halfV2(x, t.idx, 'ASSISTANT', reply.turn, reply.content, token), ['PT409'], /^STALE_THREAD_IDENTITY_CONTEXT$/u);
      assert.equal(await unitCount(x.session), before, 'nothing written');
      assert.equal((await halfV2(x, t.idx, 'ASSISTANT', reply.turn, reply.content, await tokenOf(x))).outcome, 'COMMITTED', 're-read, it commits');
      const w = await textWorld();
      await exchangeV2(await textExchange(w.user, w.session), await tokenOf(w));
      const e = await textExchange(w.user, w.session, 'نمت متأخر.', 'كام ساعة؟');
      const wToken = await tokenOf(w);
      await moveIdentity(w.user);
      const wBefore = await unitCount(w.session);
      await rejected(() => exchangeV2(e, wToken), ['PT409'], /^STALE_THREAD_IDENTITY_CONTEXT$/u);
      assert.equal(await unitCount(w.session), wBefore, 'nothing written');
    });
    await report.isolated('X6 head of order, an abandoned item and a replay behave as in v1: CALL_HALF_OUT_OF_ORDER; SEMANTIC_ITEM_ABANDONED (half, exchange); REPLAYED with no token check (half, exchange)', async () => {
      // Head of order: the reply's half never before its USER half.
      const a = await callExchange();
      await rejected(async () => halfV2(a.x, a.t.idx, 'ASSISTANT', a.reply.turn, a.reply.content, await tokenOf(a.x)), ['55000'], /^CALL_HALF_OUT_OF_ORDER$/u);
      // REPLAY (half): a committed half is returned from storage whatever the token.
      const batch = halfPayload(a.x, a.t.idx, 'USER', a.t.turn, a.t.content);
      assert.equal((await halfV2(a.x, a.t.idx, 'USER', a.t.turn, a.t.content, await tokenOf(a.x), batch)).outcome, 'COMMITTED');
      const clockBefore = await clockOf(a.x.session);
      const replay = await halfV2(a.x, a.t.idx, 'USER', a.t.turn, a.t.content, { sp: 99, seq: '0', version: '999' }, batch);
      assert.equal(replay.outcome, 'REPLAYED', 'REPLAYED, no token check');
      assert.deepEqual(await clockOf(a.x.session), clockBefore, 'a replay moves nothing');
      // Abandoned (half): the head item abandoned for integrity is never committed.
      const b = await callExchange();
      await abandonHead(b.x.session, b.x.call);
      await rejected(async () => halfV2(b.x, b.t.idx, 'USER', b.t.turn, b.t.content, await tokenOf(b.x)), ['55000'], /^SEMANTIC_ITEM_ABANDONED$/u);
      // Abandoned (exchange): a written exchange queued by the durable recovery (0221) and abandoned for integrity.
      const w = await textWorld();
      const e = await textExchange(w.user, w.session);
      assert.equal((await one('SELECT public.server_enqueue_text_exchange_recovery_v1($1, $2, $3, $4, NULL) AS outcome', [w.user, w.session, e.userTurn, e.assistantTurn])).outcome, 'ENQUEUED');
      await abandonHead(w.session, null);
      await rejected(async () => exchangeV2(e, await tokenOf(w)), ['55000'], /^SEMANTIC_ITEM_ABANDONED$/u);
      // REPLAY (exchange): a committed exchange is returned from storage whatever the token.
      const w2 = await textWorld();
      const e2 = await textExchange(w2.user, w2.session);
      const exchangeBatch = exchangePayload(e2);
      const first = await exchangeV2(e2, await tokenOf(w2), exchangeBatch);
      const units = await unitCount(w2.session);
      const again = await exchangeV2(e2, { sp: 42, seq: '0', version: '42' }, exchangeBatch);
      assert.deepEqual([again.live_head, again.user_units, again.assistant_units], [first.live_head, first.user_units, first.assistant_units], 'the stored delivery, no token check');
      assert.equal(await unitCount(w2.session), units, 'a replay writes nothing');
    });
    await report.isolated('X7 roles: v1 refused for service_role (42501); v2 refused for anon and authenticated', async () => {
      const a = await callExchange();
      const token = await tokenOf(a.x);
      await rejected(() => one(HALF_V1_SQL, [...halfPayload(a.x, a.t.idx, 'USER', a.t.turn, a.t.content), token.sp, token.seq, token.version]), ['42501'], /permission denied/u);
      const w = await textWorld();
      const e = await textExchange(w.user, w.session);
      const wToken = await tokenOf(w);
      await rejected(() => one(EXCHANGE_V1_SQL, [...exchangePayload(e), wToken.sp, wToken.seq, wToken.version]), ['42501'], /permission denied/u);
      for (const role of ['anon', 'authenticated']) {
        await rejected(async () => { await asRole(role, a.x.user); await rows(HALF_V2_SQL, [...halfPayload(a.x, a.t.idx, 'USER', a.t.turn, a.t.content), token.sp, token.version]); }, ['42501'], /permission denied/u);
        await rejected(async () => { await asRole(role, w.user); await rows(EXCHANGE_V2_SQL, [...exchangePayload(e), wToken.sp, wToken.version]); }, ['42501'], /permission denied/u);
      }
    });
    await report.isolated('X8 the analysis-context writer census: 0222\'s deploy guard passes on the live catalogue and refuses a planted writer, a planted caller of a writer, and v1 re-granted', async () => {
      await owner();
      // RE-ANCHORED by CTKL-01 T6-B (migration 0226, the claim-fenced commits; declared): once 0226 is applied, the functions
      // reaching an analysis-context writer are 0222's declared list plus exactly 0226's two fence wrappers (each calls v2 in
      // its own transaction); 0226's post-guard re-states the census with them. Nothing else of the guard changes.
      // Previously: 0222's list only.
      const fenced = (await rows("SELECT to_regproc('public.server_commit_finalized_exchange_v1') IS NOT NULL AS applied"))[0].applied;
      const GUARD_FENCED = fenced ? GUARD_0222.replace("    'commit_finalized_exchange_with_full_semantic_chain_v2'];",
        "    'commit_finalized_exchange_with_full_semantic_chain_v2',\n    'server_commit_call_analysis_half_v1',\n    'server_commit_finalized_exchange_v1'];") : GUARD_0222;
      assert.ok(!fenced || GUARD_FENCED !== GUARD_0222, 'the 0226 re-anchor applies exactly to the declared callers');
      // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 Final Corrective Round (B-2 / DEC-14, migration 0256, 2026-12-15;
      // declared): once 0256 is applied, the census holds exactly one more writer, 0256's erasure step that detaches a KEPT
      // topic's founding origin (UPDATE of conversation_threads, origin columns only). Like 0222's own erasure writer it is
      // excluded from the caller reach (only the erasure step and the two mutation guards name it); no role may execute it.
      const GUARD = await withConsolidatedEstablishment(await withStewardshipSplit(await withInterpretationWrappers(await withKeptOriginDetach(GUARD_FENCED)))); // 0270 / 0278 / 0281 / 0287: see the helpers
      await q(GUARD);
      const writers = declaredList('declared_writers');
      assert.ok(writers.length === 11 && writers.every((w) => !/post_response|hypothesis|memory|capture|gap|confidence/u.test(w)), 'no post-response function writes an analysis-context table');
      const guardRefuses = async (install, pattern) => {
        await q('SAVEPOINT plant');
        try {
          await install();
          await rejected(() => q(GUARD), ['P0001'], pattern);
        } finally {
          await q('ROLLBACK TO SAVEPOINT plant');
          await q('RELEASE SAVEPOINT plant');
        }
      };
      await guardRefuses(() => q(`CREATE FUNCTION public.zz_verify_0222_planted_writer_v1() RETURNS void LANGUAGE plpgsql AS $f$
        BEGIN DELETE FROM public.conversation_thread_semantic_relations WHERE false; END $f$`), /analysis-context writer census/u);
      await guardRefuses(() => q(`CREATE FUNCTION public.zz_verify_0222_planted_caller_v1() RETURNS void LANGUAGE plpgsql AS $f$
        BEGIN PERFORM public.persist_conversation_unit_focus_semantics_v1(NULL); END $f$`), /reaching an analysis-context writer/u);
      await guardRefuses(() => q(`GRANT EXECUTE ON FUNCTION ${HALF_V1} TO service_role`), /retired .* is callable by a role/u);
      await guardRefuses(() => q(`GRANT EXECUTE ON FUNCTION ${EXCHANGE_V1} TO PUBLIC`), /retired .* is callable by a role/u);
      evidence.census = { declaredWriters: writers, declaredCallers: declaredList('declared_callers'), reAnchored0226: fenced };
    });

    // The negative controls install a defective v2 (from its own canonical definition) and require the scenario to FAIL.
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
      assert.ok(error, 'the scenario PASSED against the defective v2: it proves nothing');
      assert.match(String(error.message), pattern, `the scenario failed for the right reason (${error.message})`);
    };
    await report.isolated('N1 NEGATIVE CONTROL: v1\'s sequence check re-installed into v2 - the capture scenarios X2 / X3 fail (STALE_CONVERSATIONAL_FOCUS_CONTEXT)', async () => {
      const sequenceCheck = "clock_row.same_sp_event_sequence IS DISTINCT FROM current_setting('ctkl_0222.token_sequence')::bigint";
      await defective(HALF_V2, (def) => def.replace(STALE_HALF_V2, `    IF clock_row.current_sp IS DISTINCT FROM p_expected_current_sp OR ${sequenceCheck} THEN`));
      await defective(EXCHANGE_V2, (def) => def.replace(STALE_EXCHANGE_V2, `     AND (clock_row.current_sp IS DISTINCT FROM p_expected_current_sp OR ${sequenceCheck}) THEN`));
      await mustFail(() => captureHalfScenario({ withV1: false }), /STALE_CONVERSATIONAL_FOCUS_CONTEXT/u);
      await mustFail(() => captureExchangeScenario({ withV1: false }), /STALE_CONVERSATIONAL_FOCUS_CONTEXT/u);
      // ... and the control is faithful: without a capture in between, the defective v2 still commits.
      const { x, t } = await callExchange();
      assert.equal((await halfV2(x, t.idx, 'USER', t.turn, t.content, await tokenOf(x))).outcome, 'COMMITTED', 'no capture, no refusal');
    });
    await report.isolated('N2 NEGATIVE CONTROL: v2\'s current_sp check removed - the genuine-move scenarios X4 fail (the stale commit is accepted)', async () => {
      await defective(HALF_V2, (def) => def.replace(STALE_HALF_V2, '    IF false THEN'));
      await defective(EXCHANGE_V2, (def) => def.replace(STALE_EXCHANGE_V2, '     AND false THEN'));
      await mustFail(movedSpHalfScenario, /operation unexpectedly succeeded/u);
      await mustFail(movedSpExchangeScenario, /operation unexpectedly succeeded/u);
    });
  } finally {
    await q('ROLLBACK');
    await owner();
  }
}

runVerifier('0222', async (setStage) => {
  await rt.client.connect();
  await q("SET lock_timeout = '10s'");
  await q("SET statement_timeout = '600s'");
  const report = createScenarioReport('0222', { query: q, restore: () => owner() });
  setStage('catalogue');
  await verifyCatalogue(report);
  setStage('behaviour');
  await verifyBehaviour(report);
  report.print();
  console.log(`0222 EVIDENCE ${JSON.stringify(evidence, (_, v) => (typeof v === 'bigint' ? v.toString() : v))}`);
  report.assertAllPassed();
}, () => rt.client.end().catch(() => undefined));
