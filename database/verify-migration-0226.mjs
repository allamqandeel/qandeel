// CROSS-TOPIC-KNOWLEDGE-LINKS-01 (QAN-BL-INTEL-13), Task 6 workstream B, coordinator follow-ups 1 and 4: verification of
// migration 0226 on a real PostgreSQL (the whole chain applied). Synthetic data only: no provider is called and no text of
// any real conversation exists in this file. Every behaviour scenario runs inside one transaction that is rolled back.
//
//   C0  catalogue: the four 0226 functions are postgres-owned VOLATILE definers with an empty search_path; renew and the two
//       fenced commits reach service_role only, the fence no role; 0191's policy unchanged; 0226's post-guard (the posture,
//       the policy, 0222's census re-stated with exactly the two wrappers, the commit family's two v2) passes on the live
//       catalogue and refuses a planted caller of an analysis-context writer
//   R1  the heartbeat: a live claim is RENEWED (item and session lease to now + 120 s, never accumulated); a foreign token
//       is LOST; a LAPSED claim is LOST and stays lapsed (never revived); it is transferable (a second claim takes it), after
//       which the first token is LOST; an unknown item is NOT_FOUND
//   F1  the fence: a worker whose claim lapsed and was TRANSFERRED cannot commit (CALL_ANALYSIS_NOT_HOLDER, nothing
//       written) even with current inputs; a lapsed but untransferred claim cannot either; a written request (no token)
//       cannot commit an exchange the order holds; the holder commits; after COMPLETE the stale worker's identical commit
//       is a replay (nothing written twice)
//   F2  outside the order: a written exchange with no item commits by its own request (no token) exactly as before; a token
//       for an item that does not exist is NOT_HOLDER; the half command is fenced by the same rule (a token for no item)
//   H1  head of order: a written exchange whose session has an EARLIER open item is refused EXCHANGE_OUT_OF_ORDER (nothing
//       written); once the head settles it commits; a replay of a committed exchange is never refused for order
//   N1  NEGATIVE CONTROL: a fence that admits everything re-installed - F1's stale worker commits (F1 fails)
//   N2  NEGATIVE CONTROL: a renew that ignores the lease re-installed - R1's lapsed claim is revived (R1 fails)
//   N3  NEGATIVE CONTROL: the exchange wrapper without its head check re-installed - H1's exchange commits out of order (H1
//       fails)
//   ROUND 3 (the review's S4 and B5):
//   H2  source order (S4): e0 queued, e2 (newest) deferred behind it, e1's commit refused EXCHANGE_OUT_OF_ORDER and handed
//       to the order: the order analyses e0, e1, e2 (the conversation's order, not the queue index); and an exchange whose
//       head is a LATER queued exchange commits in its own place (not refused)
//   B5  the state of a queued written exchange: NONE (no item, or another person's), PENDING, COMPLETE, ABANDONED_INTEGRITY
//   N4  NEGATIVE CONTROL: 0221's index-ordered head re-installed - H2 fails (e2 is analysed before e1)
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import process from 'node:process';
import { createPersonalReplayRuntime, runVerifier } from './replay-personal-verifier-support.mjs';
import { createScenarioReport } from './verifier-scenarios.mjs';

const rt = createPersonalReplayRuntime(process.env.DATABASE_URL);
const { q, rows, asRole } = rt;
const owner = () => asRole('postgres');

const RENEW = 'public.server_renew_call_analysis_claim_v1(uuid,uuid,integer,text,uuid)';
const FENCE = 'voice_private.call_analysis_commit_fence_v1(uuid,uuid,uuid,integer,text,uuid,uuid)';
const HALF = 'public.server_commit_call_analysis_half_v1(uuid,uuid,uuid,uuid,integer,text,uuid,uuid,jsonb,jsonb,jsonb,jsonb,jsonb,text,text,text,text,text,text,text,text,text,text,integer,text,text,text,text,text,integer,text,text,text,text,text,integer,text,text,integer,bigint)';
const EXCHANGE = 'public.server_commit_finalized_exchange_v1(uuid,uuid,uuid,uuid,uuid,jsonb,jsonb,jsonb,jsonb,jsonb,uuid,uuid,jsonb,jsonb,jsonb,jsonb,jsonb,text,text,text,text,text,text,text,text,text,text,integer,text,text,text,text,text,integer,text,text,text,text,text,integer,text,text,integer,bigint)';

const M0226 = readFileSync(new URL('./migrations/0226_cross_topic_knowledge_links_01_analysis_claim_fence_v1.sql', import.meta.url), 'utf8').replace(/\r\n/gu, '\n');
/** 0226's post-guard (section 6), exactly as written: re-run on the live catalogue by C0. */
const POST_GUARD = (() => {
  const start = M0226.indexOf('DO $$', M0226.indexOf('-- 6. POST-GUARD'));
  const end = M0226.indexOf('END$$;', start);
  assert.ok(start > 0 && end > start, '0226 has its post-guard');
  return M0226.slice(start, end + 'END$$;'.length);
})();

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

const ROUTE = ['FAST', 'RUNTIME_ROUTING_V2_FAST_DEFAULT'];
const HEAD = 'voice_private.call_analysis_head_v1(uuid)';
const STATE = 'public.server_read_text_exchange_analysis_state_v1(uuid,uuid,uuid)';
const HEAD_0221 = (() => {
  const text = readFileSync(new URL('./migrations/0221_cross_topic_knowledge_links_01_durable_semantic_recovery_v1.sql', import.meta.url), 'utf8').replace(/\r\n/gu, '\n');
  const start = text.indexOf('CREATE OR REPLACE FUNCTION voice_private.call_analysis_head_v1(');
  assert.ok(start >= 0, '0221\'s head statement');
  return text.slice(start, text.indexOf('$$;', start) + 3);
})();
const PROVENANCE = ['cu-anchor-mapper-v1', 'stage-1.2-cu-commitment-v1', 'OPENAI', 'gpt-5-mini', 'cu-segmentation-anchored-v1'];
const FOCUS_PROVENANCE = ['conversational-focus-evaluator-v1', 'stage-1.2-1.3-reference-attention-v1', 'OPENAI', 'gpt-5-mini', 'focus-resolution-anchored-v2', 1];
const THREAD_PROVENANCE = ['thread-establishment-evaluator-v1', 'stage-1.3-thread-establishment-v1', 'OPENAI', 'gpt-5-mini', 'thread-establishment-evidence-path-v1', 1];
const CONTINUITY_PROVENANCE = ['thread-continuity-evaluator-v1', 'stage-1.3-thread-lifecycle-v1', 'OPENAI', 'gpt-5-mini', 'thread-continuity-identity-v1', 1, 'thread-lifecycle-reducer-v1'];
const LF = 'live-focus-reducer-v1';
const placeholders = (from, n) => Array.from({ length: n }, (_, i) => `$${from + i}`);
const EXCHANGE_SQL = (() => {
  const casts = { 6: 'jsonb', 7: 'jsonb', 8: 'jsonb', 9: 'jsonb', 10: 'jsonb', 13: 'jsonb', 14: 'jsonb', 15: 'jsonb', 16: 'jsonb', 17: 'jsonb' };
  const args = placeholders(1, 44).map((p, i) => (casts[i + 1] ? `${p}::${casts[i + 1]}` : p));
  return `SELECT * FROM public.server_commit_finalized_exchange_v1(${args.join(',')})`;
})();
const HALF_SQL = `SELECT * FROM public.server_commit_call_analysis_half_v1(${placeholders(1, 40).map((p, i) => ([8, 9, 10, 11, 12].includes(i) ? `${p}::jsonb` : p)).join(',')})`;

function payload(content, unitId) {
  return {
    units: [{ unit_id: unitId, span_start: 0, span_end: Array.from(content).length }],
    bundles: [{ unit_id: unitId, functions: ['INFORM_REPORT'], sequence_position: 'UNMARKED', target_cu_id: null, references: [], claim_attributions: [],
      attention: { kind: 'NO_INDEPENDENT_FOCUS', reason: 'INCIDENTAL_OR_SUBORDINATE', emerging_focus_id: null, creates_focus: false, grounding_reference_index: null } }],
    threads: [{ unit_id: unitId, decision: 'NO_ESTABLISHMENT', no_establishment_reason: 'NO_INDEPENDENT_FOCUS', emerging_focus_id: null, path: null,
      thread_id: null, home_anchor_id: null, thread_established_event_id: null, evidence: [], explicit_selection_grounding: null, origin_state: 'NONE', origin_thread_ids: [] }],
    lifecycles: [{ unit_id: unitId, outcome: 'NO_THREAD_ACTION', emerging_focus_id: null, thread_id: null, binding_kind: null, focus_binding_id: null,
      identity_evidence: [], prior_identity_evidence: [], candidate_thread_ids: [], lifecycle_transitions: [] }],
    live: [{ unit_id: unitId, effective_kind: 'NONE', effective_ref: null, transition: false, reason_code: null, transition_event_id: null }],
  };
}

async function server(sql, values = []) {
  await asRole('service_role');
  let result;
  try {
    result = await rows(sql, values);
  } catch (error) {
    await owner().catch(() => undefined); // a refusal aborted the transaction: the caller's savepoint restores the role
    throw error;
  }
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
/** A completed written exchange through the text path's own commands (as verify-migration-0221.mjs). */
async function textExchange(user, session) {
  await owner();
  await q("UPDATE public.conversation_turns SET created_at = created_at - interval '2 days' WHERE user_id = $1", [user]);
  await asRole('authenticated', user);
  const userTurn = randomUUID();
  const content = 'fixture: a written message';
  const reply = 'fixture: a reply';
  await rows('SELECT * FROM create_user_conversation_turn($1, $2, $3, $4)', [userTurn, session, content, null]);
  await asRole('service_role');
  await rows('SELECT * FROM claim_conversation_turn($1, $2, $3, $4, $5)', [session, user, userTurn, ...ROUTE]);
  const assistantTurn = randomUUID();
  await rows('SELECT * FROM finalize_conversation_turn_v2($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)',
    [session, user, userTurn, assistantTurn, reply, 'ALLOW', randomUUID(), null, null, null]);
  await owner();
  await q('UPDATE public.conversation_turns SET created_at = clock_timestamp() WHERE id = ANY($1::uuid[])', [[userTurn, assistantTurn]]);
  return { userTurn, assistantTurn, content, reply, batchU: randomUUID(), batchA: randomUUID(), unitU: randomUUID(), unitA: randomUUID() };
}
async function inputs(user, session) {
  await owner();
  const [c] = await rows('SELECT current_sp AS sp FROM public.session_semantic_clocks WHERE session_id = $1', [session]);
  const [v] = await rows('SELECT COALESCE((SELECT current_version FROM public.conversation_world_thread_identity_clocks WHERE user_id = $1), 0)::text AS v', [user]);
  return { sp: c.sp, version: v.v };
}
/** The fenced exchange commit with deterministic batch / unit ids per exchange (as the API's are per turn). */
async function commitExchange(user, session, e, token) {
  const u = payload(e.content, e.unitU);
  const a = payload(e.reply, e.unitA);
  const t = await inputs(user, session);
  return one(EXCHANGE_SQL, [token, session, user, e.userTurn, e.batchU, JSON.stringify(u.units), JSON.stringify(u.bundles), JSON.stringify(u.threads),
    JSON.stringify(u.lifecycles), JSON.stringify(u.live), e.assistantTurn, e.batchA, JSON.stringify(a.units), JSON.stringify(a.bundles),
    JSON.stringify(a.threads), JSON.stringify(a.lifecycles), JSON.stringify(a.live), ...PROVENANCE, ...FOCUS_PROVENANCE, ...THREAD_PROVENANCE,
    ...CONTINUITY_PROVENANCE, LF, t.sp, t.version]);
}
const defer = async (user, session, e) => (await one('SELECT public.server_defer_text_exchange_to_analysis_order_v1($1, $2, $3, $4) AS o', [user, session, e.userTurn, e.assistantTurn])).o;
const stateOf = async (user, session, turn) => (await one('SELECT public.server_read_text_exchange_analysis_state_v1($1, $2, $3) AS x', [user, session, turn])).x;
const enqueue = async (user, session, e) => (await one('SELECT public.server_enqueue_text_exchange_recovery_v1($1, $2, $3, $4, NULL) AS o', [user, session, e.userTurn, e.assistantTurn])).o;
const claim = (session, token) => one('SELECT * FROM public.server_claim_call_analysis_item_v1($1, $2)', [session, token]);
const settle = (session, idx, token, outcome) => one('SELECT * FROM public.server_settle_call_analysis_item_v1($1, NULL, $2, $3, $4, $5, NULL)', [session, idx, 'EXCHANGE', token, outcome]);
const renew = (session, idx, token) =>
  one('SELECT outcome, extract(epoch FROM lease_until - clock_timestamp())::float8 AS in_s FROM public.server_renew_call_analysis_claim_v1($1, NULL, $2, $3, $4)', [session, idx, 'EXCHANGE', token]);
const batches = async (turn) => { await owner(); return (await rows('SELECT count(*)::int AS n FROM public.conversation_unit_commit_batches WHERE source_turn_id = $1', [turn]))[0].n; };
const lapse = async (token) => {
  await owner();
  await q("UPDATE voice_private.call_analysis_queue SET lease_until = clock_timestamp() - interval '1 second' WHERE claim_token = $1", [token]);
  await q("UPDATE voice_private.session_semantic_leases SET lease_until = clock_timestamp() - interval '1 second' WHERE holder = $1", [token]);
};
const near = (actual, expected, label) => assert.ok(Math.abs(actual - expected) <= 2, `${label}: ${actual.toFixed(2)} s, expected about ${expected} s`);

/** A statement that must be refused: inside a savepoint, the code and the message checked, nothing kept. */
async function refused(work, code, pattern) {
  await owner();
  await q('SAVEPOINT refusal');
  let error = null;
  try { await work(); } catch (e) { error = e; }
  await q('ROLLBACK TO SAVEPOINT refusal');
  await q('RELEASE SAVEPOINT refusal');
  await owner();
  assert.ok(error, `refused ${pattern}`);
  assert.equal(error.code, code, `${pattern}: ${error.message}`);
  assert.match(error.message, pattern);
}

/** One person, one session, `n` written exchanges, the first `queued` of them in the durable order (call-less). */
async function world(n = 1, queued = n) {
  const A = await human();
  const s = await newSession(A);
  const ex = [];
  for (let i = 0; i < n; i += 1) ex.push(await textExchange(A, s));
  if (queued > 0) assert.equal(await enqueue(A, s, ex[queued - 1]), 'ENQUEUED');
  return { A, s, ex };
}

// ------------------------------------------------------------------------------------------------- the scenario bodies
// (each is also the subject of a negative control, which re-runs it against a defective definition and requires a FAIL)
async function heartbeat() {
  const { s } = await world(1);
  const t1 = randomUUID();
  const c1 = await claim(s, t1);
  assert.equal(c1.outcome, 'CLAIMED');
  await owner();
  await q("UPDATE voice_private.call_analysis_queue SET lease_until = clock_timestamp() + interval '5 seconds' WHERE claim_token = $1", [t1]);
  const r1 = await renew(s, c1.call_turn_index, t1);
  assert.equal(r1.outcome, 'RENEWED');
  near(r1.in_s, 120, 'renewed to the item lease');
  const r2 = await renew(s, c1.call_turn_index, t1);
  near(r2.in_s, 120, 'never accumulated');
  await owner();
  const [lease] = await rows('SELECT extract(epoch FROM lease_until - clock_timestamp())::float8 AS in_s FROM voice_private.session_semantic_leases WHERE session_id = $1 AND holder = $2', [s, t1]);
  near(lease.in_s, 120, 'the session lease follows');
  assert.equal((await renew(s, c1.call_turn_index, randomUUID())).outcome, 'LOST', 'a foreign token holds nothing');
  assert.equal((await renew(s, c1.call_turn_index + 99, t1)).outcome, 'NOT_FOUND');
  await lapse(t1);
  const r3 = await renew(s, c1.call_turn_index, t1);
  assert.equal(r3.outcome, 'LOST', 'a lapsed claim is never revived');
  await owner();
  const [still] = await rows('SELECT (lease_until <= clock_timestamp()) AS lapsed FROM voice_private.call_analysis_queue WHERE claim_token = $1', [t1]);
  assert.equal(still.lapsed, true, 'it stays lapsed');
  const t2 = randomUUID();
  const c2 = await claim(s, t2);
  assert.deepEqual([c2.outcome, c2.call_turn_index], ['CLAIMED', c1.call_turn_index], 'transfer: the lapsed claim is taken');
  assert.equal((await renew(s, c1.call_turn_index, t1)).outcome, 'LOST', 'the first token is LOST after the transfer');
  assert.equal((await renew(s, c2.call_turn_index, t2)).outcome, 'RENEWED');
  return { renewed: r1.outcome, lapsed: r3.outcome, transfer: c2.outcome };
}

async function fence() {
  const { A, s, ex: [e] } = await world(1);
  const t1 = randomUUID();
  const c1 = await claim(s, t1);
  assert.equal(c1.outcome, 'CLAIMED');
  // a lapsed, untransferred claim commits nothing
  await lapse(t1);
  await refused(() => commitExchange(A, s, e, t1), '55000', /CALL_ANALYSIS_NOT_HOLDER/u);
  // transfer: a second worker holds it now
  const t2 = randomUUID();
  const c2 = await claim(s, t2);
  assert.equal(c2.outcome, 'CLAIMED');
  await refused(() => commitExchange(A, s, e, t1), '55000', /CALL_ANALYSIS_NOT_HOLDER/u);
  await refused(() => commitExchange(A, s, e, null), '55000', /CALL_ANALYSIS_NOT_HOLDER/u);
  await refused(() => commitExchange(A, s, e, randomUUID()), '55000', /CALL_ANALYSIS_NOT_HOLDER/u);
  assert.equal(await batches(e.userTurn), 0, 'the refused commits wrote nothing');
  const committed = await commitExchange(A, s, e, t2);
  assert.equal(typeof committed.live_head, 'number', 'the holder commits');
  assert.equal(await batches(e.userTurn), 1);
  assert.equal((await settle(s, c2.call_turn_index, t2, 'COMPLETE')).outcome, 'SETTLED');
  const replay = await commitExchange(A, s, e, t1);
  assert.equal(typeof replay.live_head, 'number', 'after COMPLETE the identical commit replays');
  assert.equal(await batches(e.userTurn), 1, 'nothing written twice');
  return { staleCommit: 'CALL_ANALYSIS_NOT_HOLDER', holder: 'COMMITTED', batches: 1 };
}

async function headOfOrder() {
  const { A, s, ex: [e1, e2] } = await world(2, 1);
  await refused(() => commitExchange(A, s, e2, null), '55000', /EXCHANGE_OUT_OF_ORDER/u);
  assert.equal(await batches(e2.userTurn), 0, 'nothing written out of order');
  const t = randomUUID();
  const c = await claim(s, t);
  assert.equal(c.turn_id, e1.userTurn, 'e1 is the head');
  await commitExchange(A, s, e1, t);
  assert.equal((await settle(s, c.call_turn_index, t, 'COMPLETE')).outcome, 'SETTLED');
  const later = await commitExchange(A, s, e2, null);
  assert.equal(typeof later.live_head, 'number', 'once the head settled, the written exchange commits');
  assert.equal(await batches(e2.userTurn), 1);
  // a committed exchange is replayed even while a later item is open
  const e3 = await textExchange(A, s);
  assert.equal(await enqueue(A, s, e3), 'ENQUEUED');
  const replay = await commitExchange(A, s, e2, null);
  assert.equal(typeof replay.live_head, 'number', 'a replay is never refused for order');
  assert.equal(await batches(e2.userTurn), 1);
  return { outOfOrder: 'EXCHANGE_OUT_OF_ORDER', afterHead: 'COMMITTED', replay: 'REPLAYED' };
}

/** H2 (S4): the order analyses written exchanges in the conversation's order, whatever order they joined it in. */
async function sourceOrder() {
  const { A, s, ex: [e0, e1, e2] } = await world(3, 0);
  assert.equal(await enqueue(A, s, e0), 'ENQUEUED');
  assert.equal(await defer(A, s, e2), 'DEFERRED', 'e2 (the newest) deferred behind e0');
  await refused(() => commitExchange(A, s, e1, null), '55000', /EXCHANGE_OUT_OF_ORDER/u);
  assert.equal(await enqueue(A, s, e1), 'ENQUEUED', 'the API hands the refused exchange to the order');
  const name = (turn) => ['e0', 'e1', 'e2'][[e0, e1, e2].findIndex((e) => e.userTurn === turn)];
  const order = [];
  for (let i = 0; i < 3; i += 1) {
    const t = randomUUID();
    const c = await claim(s, t);
    assert.equal(c.outcome, 'CLAIMED');
    order.push(name(c.turn_id));
    await commitExchange(A, s, [e0, e1, e2].find((e) => e.userTurn === c.turn_id), t);
    assert.equal((await settle(s, c.call_turn_index, t, 'COMPLETE')).outcome, 'SETTLED');
  }
  assert.deepEqual(order, ['e0', 'e1', 'e2'], 'the conversation\'s order, not the queue index');
  // an earlier exchange whose head is a LATER queued exchange commits in its own place
  const w = await world(3, 0);
  assert.equal(await enqueue(w.A, w.s, w.ex[0]), 'ENQUEUED');
  assert.equal(await defer(w.A, w.s, w.ex[2]), 'DEFERRED');
  const t0 = randomUUID();
  const c0 = await claim(w.s, t0);
  await commitExchange(w.A, w.s, w.ex[0], t0);
  assert.equal((await settle(w.s, c0.call_turn_index, t0, 'COMPLETE')).outcome, 'SETTLED');
  const own = await commitExchange(w.A, w.s, w.ex[1], null);
  assert.equal(typeof own.live_head, 'number', 'e1 commits before the later queued e2');
  assert.equal(await batches(w.ex[1].userTurn), 1);
  return { order: order.join(','), earlierBeforeLaterHead: 'COMMITTED' };
}

async function verifyCatalogue(report) {
  await report.section('C1 R3: the source-ordered head (postgres, definer, no role) and the queued-exchange state read (service_role only)', async () => {
    await owner();
    const [h] = await rows(`SELECT p.prosrc, p.prosecdef AS definer, pg_get_userbyid(p.proowner) AS owner, has_function_privilege('service_role', p.oid, 'EXECUTE') AS service
        FROM pg_proc p WHERE p.oid = $1::regprocedure`, [HEAD]);
    assert.match(h.prosrc, /ORDER BY \(q\.call_id IS NOT NULL\), c\.created_at, c\.id, t\.created_at, t\.id, q\.call_turn_index,/u);
    assert.deepEqual([h.definer, h.owner, h.service], [true, 'postgres', false]);
    const [r] = await rows(`SELECT p.prosecdef AS definer, pg_get_userbyid(p.proowner) AS owner, p.proconfig AS config,
        has_function_privilege('service_role', p.oid, 'EXECUTE') AS service, has_function_privilege('authenticated', p.oid, 'EXECUTE') AS authed,
        has_function_privilege('anon', p.oid, 'EXECUTE') AS anon FROM pg_proc p WHERE p.oid = $1::regprocedure`, [STATE]);
    assert.deepEqual([r.definer, r.owner, r.config, r.service, r.authed, r.anon], [true, 'postgres', ['search_path=""'], true, false, false]);
  });
  await report.section('C0 the four 0226 functions: postgres, definer, empty search_path, VOLATILE; renew and the fenced commits service_role only, the fence no role; 0226\'s post-guard passes', async () => {
    await owner();
    for (const fn of [RENEW, FENCE, HALF, EXCHANGE]) {
      const [p] = await rows(`SELECT p.prosecdef AS definer, p.provolatile AS vol, pg_get_userbyid(p.proowner) AS owner, p.proconfig AS config,
          has_function_privilege('service_role', p.oid, 'EXECUTE') AS service, has_function_privilege('authenticated', p.oid, 'EXECUTE') AS authed,
          has_function_privilege('anon', p.oid, 'EXECUTE') AS anon FROM pg_proc p WHERE p.oid = $1::regprocedure`, [fn]);
      assert.deepEqual([p.definer, p.vol, p.owner, p.config, p.authed, p.anon], [true, 'v', 'postgres', ['search_path=""'], false, false], fn);
      assert.equal(p.service, fn !== FENCE, `${fn}: the server channel only (the fence no role)`);
    }
    const [policy] = await rows('SELECT * FROM voice_private.call_analysis_policy_v1()');
    assert.deepEqual([policy.max_provider_attempts, policy.retry_base_seconds, policy.parked_retry_seconds, policy.daily_attempt_budget, policy.integrity_confirmations, policy.item_lease_seconds],
      [3, 2, 300, 2000, 2, 120]);
    // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 Final Corrective Round (B-2 / DEC-14, migration 0256, 2026-12-15;
    // declared): with 0256 applied, the post-guard's census admits exactly 0256's kept-origin detach as an erasure writer,
    // excluded from the caller reach like 0222's own erasure writer (see withKeptOriginDetach). Nothing else changes.
    const GUARD = await withConsolidatedEstablishment(await withStewardshipSplit(await withInterpretationWrappers(await withKeptOriginDetach(POST_GUARD)))); // 0270 / 0278 / 0281 / 0287: see the helpers
    await q('BEGIN');
    try {
      await q(GUARD);
      await q('SAVEPOINT plant');
      await q(`CREATE FUNCTION public.zz_verify_0226_planted_caller_v1() RETURNS void LANGUAGE plpgsql AS $f$
        BEGIN PERFORM public.persist_conversation_unit_focus_semantics_v1(NULL); END $f$`);
      let error = null;
      try { await q(GUARD); } catch (e) { error = e; }
      assert.ok(error && /reaching an analysis-context writer/u.test(error.message), 'the post-guard refuses a planted caller');
    } finally {
      await q('ROLLBACK');
    }
  });
}

async function verifyBehaviour(report, evidence) {
  await q('BEGIN');
  try {
    await report.isolated('R1 the heartbeat: a live claim RENEWED to now + 120 s (never accumulated, the session lease follows); a foreign token LOST; a lapsed claim LOST and never revived; transferable, after which the first token is LOST', async () => {
      evidence.R1 = await heartbeat();
    });
    await report.isolated('F1 the fence: a lapsed or transferred claim cannot commit (CALL_ANALYSIS_NOT_HOLDER, nothing written) even with current inputs; nor a written request on a held exchange; the holder commits; after COMPLETE the identical commit replays', async () => {
      evidence.F1 = await fence();
    });
    await report.isolated('F2 outside the order: a written exchange with no item commits by its own request as before; a token for no item is NOT_HOLDER (exchange and half)', async () => {
      const { A, s, ex: [e] } = await world(1, 0);
      await refused(() => commitExchange(A, s, e, randomUUID()), '55000', /CALL_ANALYSIS_NOT_HOLDER/u);
      const r = await commitExchange(A, s, e, null);
      assert.equal(typeof r.live_head, 'number', 'the request path is unchanged');
      assert.equal(await batches(e.userTurn), 1);
      const unit = randomUUID();
      const h = payload('fixture', unit);
      const t = await inputs(A, s);
      await refused(() => one(HALF_SQL, [randomUUID(), s, A, randomUUID(), 0, 'USER', e.userTurn, randomUUID(), JSON.stringify(h.units), JSON.stringify(h.bundles),
        JSON.stringify(h.threads), JSON.stringify(h.lifecycles), JSON.stringify(h.live), ...PROVENANCE, ...FOCUS_PROVENANCE, ...THREAD_PROVENANCE,
        ...CONTINUITY_PROVENANCE, LF, t.sp, t.version]), '55000', /CALL_ANALYSIS_NOT_HOLDER/u);
    });
    await report.isolated('H1 head of order: a written exchange behind an earlier open item is EXCHANGE_OUT_OF_ORDER, nothing written; it commits once the head settles; a replay is never refused for order', async () => {
      evidence.H1 = await headOfOrder();
    });

    await report.isolated('H2 source order (S4): e0 queued, e2 deferred, e1 refused and handed to the order - analysed e0, e1, e2; an exchange whose head is a later queued one commits in its own place', async () => {
      evidence.H2 = await sourceOrder();
    });
    await report.isolated('B5 the state of a queued written exchange: NONE (no item; another person), PENDING, COMPLETE, ABANDONED_INTEGRITY', async () => {
      const { A, s, ex: [e1, e2] } = await world(2, 1);
      assert.equal(await stateOf(A, s, e2.userTurn), 'NONE', 'no item');
      assert.equal(await stateOf(A, s, e1.userTurn), 'PENDING');
      const B = await human();
      assert.equal(await stateOf(B, s, e1.userTurn), 'NONE', 'another person reads nothing of it');
      const t = randomUUID();
      const c = await claim(s, t);
      assert.equal(await stateOf(A, s, e1.userTurn), 'CLAIMED');
      await commitExchange(A, s, e1, t);
      assert.equal((await settle(s, c.call_turn_index, t, 'COMPLETE')).outcome, 'SETTLED');
      assert.equal(await stateOf(A, s, e1.userTurn), 'COMPLETE');
      assert.equal(await enqueue(A, s, e2), 'ENQUEUED');
      await owner();
      await q("UPDATE voice_private.call_analysis_queue SET queue_state = 'ABANDONED_INTEGRITY', settled_at = clock_timestamp() WHERE turn_id = $1", [e2.userTurn]);
      assert.equal(await stateOf(A, s, e2.userTurn), 'ABANDONED_INTEGRITY');
      evidence.B5 = ['NONE', 'PENDING', 'CLAIMED', 'COMPLETE', 'ABANDONED_INTEGRITY'];
    });

    // The negative controls install a defective definition (from the live one) and require the scenario to FAIL.
    const defective = async (fn, mutate) => {
      await owner();
      const [{ def }] = await rows('SELECT pg_get_functiondef($1::regprocedure) AS def', [fn]);
      const weakened = mutate(def);
      assert.notEqual(weakened, def, 'the weakening matched nothing, so nothing was proven');
      await q(weakened);
    };
    const mustFail = async (scenario, pattern) => {
      let error = null;
      try { await scenario(); } catch (e) { error = e; }
      assert.ok(error, 'the scenario passed against the defect');
      assert.match(error.message, pattern);
      return String(error.message).split('\n')[0].slice(0, 140);
    };
    evidence.controls = {};
    await report.isolated('N1 NEGATIVE CONTROL: a fence that admits everything - F1 fails (the stale worker commits)', async () => {
      await defective(FENCE, (d) => d.replace(/BEGIN\n[\s\S]*END/u, 'BEGIN\n  RETURN;\nEND'));
      evidence.controls.N1 = await mustFail(fence, /^refused \/CALL_ANALYSIS_NOT_HOLDER/u);
    });
    await report.isolated('N2 NEGATIVE CONTROL: a renew that ignores the lease - R1 fails (a lapsed claim is revived)', async () => {
      await defective(RENEW, (d) => d.replace('OR v_item.lease_until IS NULL OR v_item.lease_until <= clock_timestamp()', ''));
      evidence.controls.N2 = await mustFail(heartbeat, /never revived/u);
    });
    await report.isolated('N3 NEGATIVE CONTROL: the exchange wrapper without its head check - H1 fails (an exchange commits out of order)', async () => {
      await defective(EXCHANGE, (d) => d.replace(/  IF public\.conversation_full_semantic_batch_state_v1[\s\S]*?\n  END IF;\n/u, ''));
      evidence.controls.N3 = await mustFail(headOfOrder, /^refused \/EXCHANGE_OUT_OF_ORDER/u);
    });
    await report.isolated('N4 NEGATIVE CONTROL: 0221\'s index-ordered head re-installed - H2 fails (e2 is analysed before e1)', async () => {
      await owner();
      await q(HEAD_0221);
      evidence.controls.N4 = await mustFail(sourceOrder, /the conversation's order/u);
    });
  } finally {
    await q('ROLLBACK');
  }
}

runVerifier('0226', async (setStage) => {
  await rt.client.connect();
  await q("SET lock_timeout = '10s'");
  await q("SET statement_timeout = '600s'");
  const evidence = {};
  const report = createScenarioReport('0226', { query: q, restore: () => owner() });
  setStage('catalogue');
  await verifyCatalogue(report);
  setStage('behaviour');
  await verifyBehaviour(report, evidence);
  report.print();
  console.log(`0226 EVIDENCE ${JSON.stringify(evidence)}`);
  report.assertAllPassed();
}, () => rt.client.end().catch(() => undefined));
