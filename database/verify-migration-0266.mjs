// Real-PostgreSQL verifier for migration 0266 (INTEL-SEMANTIC-REVIEW-01, ARC 1 G2 Closure, package d8, QAN-BL-INTEL-25's
// residue): THE AS-OF PROJECTION'S DIRECT PATH AND THE DELETED CONVERSATION'S OWN MAP. Synthetic data only: no provider is
// called, every text is placeholder text. Every scenario runs inside one transaction that is ROLLED BACK.
//
//   C0  catalogue: V1 executed by its owner only (no PUBLIC entry, no application role); THE CALLER CENSUS - every function
//       that calls V1, transitively through invokers, ends in a postgres-owned definer, no application role executes an
//       invoker of the chain, and no view, policy or default names V1; 0266's counted edits carried and reversing exactly;
//       0256's and 0263's edits of V2 kept verbatim; the readers' privileges unchanged; nothing activated
//   P1  the direct path: anon, authenticated and service_role are refused V1 (42501, permission denied)
//   P2  every internal caller still works for the owner: V2 and the session-bound relations, the Replay engine (open builds
//       the analytical projection through V1), the moment read (V4, through V1), the digest audit and the truth currency
//   K1  a topic under deletion (KEPT by an open run): never visible through any reader, V1 included - V1 refuses the person,
//       V2 / the relations / the Replay moment read withhold the kept topic's Reading and name; the erasure's own Replay
//       withdrawal (the invoker chain through V1) still runs as its owner; after the run (DEC-14) the knowledge returns
//   D1  the deleted conversation's OWN map during the run: V2 and the session-bound relations refuse it (FORBIDDEN, as
//       another person's conversation), its Replay is not viewable, the catalogue omits it; the
//       kept conversation reads as before; after the run it stays refused
//   B1  the bar's plan (section 3): the derived Readings are pinned to custom plans (a planner setting, the body
//       byte-identical); equivalence - on the fixture during the run, the derived Readings and the barred Reading ids are
//       the same under forced custom and forced generic plans, past the plan cache's switch (a planner setting changes no
//       result; verify-0263's live = table reference on 16 random worlds runs with it in place)
//   N1  NEGATIVE CONTROL: the grant restored - authenticated reads the kept topic's Reading and the deleted conversation's
//       words through V1 during the run (the P1 / K1 assertions would fail)
//   N2  NEGATIVE CONTROL: V2's edit reversed - the deleted conversation's map is served during the run
//   N3  NEGATIVE CONTROL: the relations edit reversed - the deleted conversation's relations are served during the run
//   N4  NEGATIVE CONTROL: the plan setting removed - the C0 / deploy-guard check refuses it
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import process from 'node:process';
import { createPersonalReplayRuntime, runVerifier } from './replay-personal-verifier-support.mjs';
import { createScenarioReport } from './verifier-scenarios.mjs';
import { declaredEdits0263, SESSION_MAP_0263 } from './isr-01-0263-anchor.mjs';
import { before0328, holder0328 } from './r3-0328-anchor.mjs'; // R3 WP2 (0328, declared: V1's and V2's text lives in a private core)
import { EDITED_0266, RELATIONS_0266, SESSION_MAP_0266, V1_0266, declaredEdits0266, reverse0266 } from './isr-01-0266-anchor.mjs';

const rt = createPersonalReplayRuntime(process.env.DATABASE_URL);
const { q, rows, asRole } = rt;
const owner = () => asRole('postgres');
const one = async (sql, v = []) => (await rows(sql, v))[0];
const count = async (sql, v = []) => Number((await one(`SELECT (${sql}) AS n`, v)).n);
const PLACEHOLDER = 'نص اصطناعي';
const WORDS = 'كلمات المحادثة المحذوفة الاصطناعية';
const ALIAS = 'اسم اصطناعي للموضوع';
const OPEN = 'public.open_my_replay_selection_v1(uuid,uuid,uuid,uuid,uuid)';
const MOMENT = 'public.read_my_replay_moment_analysis_v4(uuid,uuid,integer)';
const RESTING = 'cognition_private.readings_resting_on_barred_memories_v1(uuid)';
/** Section 3's check (the deploy guard's): the derived Readings pinned to custom plans, their search path kept. */
const customPlanPinned = async () => (await one(`SELECT coalesce(proconfig @> ARRAY['plan_cache_mode=force_custom_plan', 'search_path=""'], false) p
    FROM pg_proc WHERE oid = $1::regprocedure`, [RESTING])).p;
/** The functions that call V1 directly (the census's first ring), each a postgres-owned definer unless named below. */
const DIRECT_CALLERS = Object.freeze([
  'build_replay_analytical_projection_v1(uuid,uuid,integer,uuid,timestamp with time zone)',
  'cognition_private.replay_digest_equality_v1(uuid)',
  'cognition_private.replay_projection_shows_v1(uuid,uuid,integer,uuid[])',
  'derive_replay_version_truth_currency_v1(uuid)',
  'replay_private.read_my_replay_moment_analysis_v1(uuid,uuid,integer)',
]);
// RE-ANCHORED by R3 WP2 (0328, declared): V1's text lives in a private core that no role executes; the person's own reads that asked V1 ask the core. Every
// caller of the core, and of the map's core above it, is named here with what it is, as V1's callers are.
const CORE_CALLERS = Object.freeze(['get_my_thread_relations_v1(uuid,integer)', 'get_session_historical_projection_v1(uuid,integer)', 'live_map_at_v1(uuid,integer,uuid[],uuid[])']);
const MAP_CALLERS = Object.freeze(['get_my_reading_words_v1(uuid,integer,uuid)', 'get_session_historical_projection_v2(uuid,integer)', 'get_session_live_map_v1(uuid,integer,jsonb,uuid)']);
/** The one invoker chain that reaches V1, and the definers it is entered from. */
const INVOKER_CHAIN = Object.freeze([
  'cognition_private.erasure_step_v1(cognition_private.erasure_runs,integer)',
  'cognition_private.erasure_withdraw_replays_v1(cognition_private.erasure_runs)',
  'cognition_private.replay_projection_shows_v1(uuid,uuid,integer,uuid[])',
  'cognition_private.withdraw_replays_showing_v1(uuid,uuid[],uuid,text)',
]);
const CHAIN_ENTRIES = Object.freeze(['cognition_private.erase_run_v1(uuid,integer)', 'cognition_private.withdraw_replays_on_mark_v1()']);

let worldVersion = 910_000_000;
let placement = 0;

// ------------------------------------------------------------------------------------------------------------ fixtures
// 0263's world (0256's fixture), with distinct Reading statements so a reader's output names exactly what it shows.
async function human() {
  const id = randomUUID();
  await rt.provisionHumans([id]);
  await owner();
  return id;
}
async function replica(work) {
  await owner();
  await q("SET LOCAL session_replication_role = 'replica'");
  const out = await work();
  await q("SET LOCAL session_replication_role = 'origin'");
  return out;
}
async function newSession(u) {
  const id = randomUUID();
  await owner();
  await q("INSERT INTO public.conversation_sessions (id, user_id, status, channel) VALUES ($1, $2, 'ACTIVE', 'TEXT')", [id, u]);
  return id;
}
async function units(u, s, n, text = 'x') {
  await owner();
  let sp = Number((await one('SELECT coalesce((SELECT current_sp FROM public.session_semantic_clocks WHERE session_id = $1), 0) AS sp', [s])).sp);
  const out = [];
  for (let i = 0; i < n; i += 1) {
    const [turn, batch, unit] = [randomUUID(), randomUUID(), randomUUID()];
    sp += 1;
    await q("INSERT INTO public.conversation_turns (id, session_id, user_id, role, status, content) VALUES ($1, $2, $3, 'USER', 'COMPLETED', $4)", [turn, s, u, PLACEHOLDER]);
    await q(`INSERT INTO public.conversation_unit_commit_batches (id, user_id, session_id, source_turn_id, canonical_fingerprint, source_content_sha256,
               unit_count, evaluator_version, policy_version, segmentation_provider, segmentation_model, segmentation_prompt_version)
             VALUES ($1, $2, $3, $4, sha256($5::bytea), sha256($5::bytea), 1, 'v1', 'v1', 'PROBE', 'probe', 'v1')`, [batch, u, s, turn, Buffer.from(`${s}:${turn}`)]);
    await q(`INSERT INTO public.conversation_units (id, user_id, session_id, source_turn_id, commit_batch_id, source_role, speaker_state, source_modality,
               ordinal_within_turn, source_span_start, source_span_end, committed_text, source_content_sha256, session_position)
             VALUES ($1, $2, $3, $4, $5, 'USER', 'RESOLVED', 'TEXT', 0, 0, $6, $7, sha256(convert_to($7, 'UTF8')), $8)`,
    [unit, u, s, turn, batch, [...text].length, text, sp]);
    out.push({ id: unit, sp, s, batch, turn });
  }
  await q(`INSERT INTO public.session_semantic_clocks (session_id, user_id, current_sp) VALUES ($1, $2, $3)
           ON CONFLICT (session_id) DO UPDATE SET current_sp = excluded.current_sp`, [s, u, sp]);
  return out;
}
async function focus(u, unit) {
  const [id, handle] = [randomUUID(), randomUUID()];
  await replica(() => q(`INSERT INTO public.conversation_emerging_focuses (id, user_id, session_id, grounding_handle_id, started_cu_id, started_sp,
             started_event_sequence) VALUES ($1, $2, $3, $4, $5, $6, 1)`, [id, u, unit.s, handle, unit.id, unit.sp]));
  return { id, handle };
}
const bind = (u, f, thread, unit, kind) => replica(() => q(`INSERT INTO public.conversation_thread_focus_bindings (emerging_focus_id, binding_id,
    thread_id, user_id, session_id, bound_cu_id, bound_sp, same_sp_event_sequence, binding_kind) VALUES ($1, gen_random_uuid(), $2, $3, $4, $5, $6, 2, $7)`,
[f, thread, u, unit.s, unit.id, unit.sp, kind]));
const result = (u, unit, outcome, f = null, thread = null) => replica(() => q(`INSERT INTO public.conversation_thread_semantic_unit_results
    (cu_id, commit_batch_id, user_id, session_id, session_position, outcome, emerging_focus_id, thread_id, candidate_thread_ids, thread_layer_event_sequence)
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8, '{}'::uuid[], 2)`, [unit.id, unit.batch, u, unit.s, unit.sp, outcome, f, thread]));
async function topic(u, unit, { firstName = null } = {}) {
  const f = await focus(u, unit);
  const id = (await one('SELECT thread_id FROM public.canonical_thread_identities_v1($1, $2)', [u, f.id])).thread_id;
  placement += 1;
  await replica(async () => {
    await q(`INSERT INTO public.conversation_threads (id, user_id, grounding_emerging_focus_id, established_session_id, established_cu_id, established_sp,
               established_event_sequence, establishment_path) VALUES ($1, $2, $3, $4, $5, $6, 2, 'TE-01')`, [id, u, f.id, unit.s, unit.id, unit.sp]);
    await q("INSERT INTO public.conversation_world_spatial_authorities (user_id, address_scheme, created_at) VALUES ($1, 'QANDEEL_OSDAP_V1', now()) ON CONFLICT DO NOTHING", [u]);
    await q(`INSERT INTO public.conversation_thread_homes (thread_id, home_anchor_id, user_id, address_scheme, placement_x, placement_y, placement_attempt,
               placement_base_x, placement_base_y, world_fingerprint, origin_fingerprint, placement_engine_version, established_session_id, established_cu_id,
               established_sp, established_event_sequence)
             VALUES ($1, gen_random_uuid(), $2, 'QANDEEL_OSDAP_V1', $3, 0, 0, $3, 0, sha256('w'::bytea), sha256('o'::bytea), 'canonical-home-placement-engine-v1',
               $4, $5, $6, 2)`, [id, u, placement * 1000, unit.s, unit.id, unit.sp]);
    await q('INSERT INTO public.historical_thread_availability (thread_id, user_id, world_version) VALUES ($1, $2, 1000000)', [id, u]);
    await q(`INSERT INTO public.conversation_thread_identity_evidence (thread_id, evidence_ordinal, user_id, session_id, cu_id, reference_index, exact_surface,
               source_kind, created_at) VALUES ($1, 0, $2, $3, $4, 0, 'x', 'ESTABLISHMENT', now())`, [id, u, unit.s, unit.id]);
    if (firstName) {
      await q("INSERT INTO public.conversation_thread_semantic_names (thread_id, user_id, name_text, prompt_version) VALUES ($1, $2, $3, 'probe-v1')", [id, u, firstName]);
    }
  });
  await bind(u, f.id, id, unit, 'ESTABLISHMENT');
  await result(u, unit, 'ESTABLISH_NEW', f.id, id);
  return { id, focus: f.id };
}
const relation = (u, x, y, s, sp) => replica(() => q(`INSERT INTO public.conversation_thread_semantic_relations (thread_id, related_thread_id, user_id, relation,
    understood_session_id, understood_sp, prompt_version) VALUES (least($1::uuid, $2::uuid), greatest($1::uuid, $2::uuid), $3, 'RELATED', $4, $5, 'probe-v1')`,
[x, y, u, s, sp]));
const alias = (u, t, text) => replica(() => q('INSERT INTO public.conversation_thread_aliases (thread_id, user_id, alias) VALUES ($1, $2, $3)', [t, u, text]));
/** A Reading with its own statement, bound to `topics` in `unit`'s conversation, created there (its historical event). */
async function reading(u, unit, topics, statement) {
  const id = randomUUID();
  await replica(async () => {
    await q(`INSERT INTO public.hypotheses (id, user_id, statement, type, domain, scope, origin, status, supporting_evidence_ids, contradicting_evidence_ids)
             VALUES ($1, $2, $3, 'BEHAVIORAL', 'GENERAL', 'PERSONAL', 'SYSTEM_GENERATED', 'CANDIDATE', '{}', '{}')`, [id, u, statement]);
    await q(`INSERT INTO public.historical_reading_events (event_id, user_id, hypothesis_id, event_kind, from_status, to_status, from_version, to_version,
               session_id, session_position, same_sp_event_sequence, world_version) VALUES ($1, $2, $3, 'CREATED', NULL, 'CANDIDATE', NULL, 1, $4, $5, 0, $6)`,
    [randomUUID(), u, id, unit.s, unit.sp, worldVersion += 1]);
    for (const t of topics) {
      await q(`INSERT INTO public.thread_reading_bindings (binding_id, user_id, session_id, thread_id, hypothesis_id, bound_sp, bound_event_sequence, world_version)
               VALUES (gen_random_uuid(), $1, $2, $3, $4, $5, 1, $6)`, [u, unit.s, t, id, unit.sp, worldVersion += 1]);
    }
  });
  return id;
}

/**
 * S1 (to delete; its words WORDS): A established at 1 (its first name), attended at 2; B established at 3, only there. S2
 * (kept): A continued at 1-2 (so A is KEPT by the run); X established at 3; the person's alias for A; A-X related in S2.
 * Readings: RA bound only to A (in S2), RX bound to X (in S2), RB bound only to B (in S1).
 */
async function world() {
  const u = await human();
  const s1 = await newSession(u);
  const a = await units(u, s1, 4, WORDS);
  const A = await topic(u, a[0], { firstName: 'اسم أ' });
  await result(u, a[1], 'ATTEND_EXISTING', A.focus, A.id);
  const B = await topic(u, a[2], { firstName: 'اسم ب' });
  await result(u, a[3], 'ATTEND_EXISTING', B.focus, B.id);
  const s2 = await newSession(u);
  const b = await units(u, s2, 4);
  const F2 = await focus(u, b[0]);
  await bind(u, F2.id, A.id, b[0], 'SESSION_CONTINUITY');
  await result(u, b[0], 'ACTIVATE_EXISTING_IN_SESSION', F2.id, A.id);
  await result(u, b[1], 'ATTEND_EXISTING', F2.id, A.id);
  const X = await topic(u, b[2], { firstName: 'اسم س' });
  await relation(u, A.id, X.id, s2, 3);
  await alias(u, A.id, ALIAS);
  const RA = await reading(u, b[1], [A.id], 'synthetic reading on the kept topic');
  const RX = await reading(u, b[2], [X.id], 'synthetic reading on the other topic');
  const RB = await reading(u, a[3], [B.id], 'synthetic reading of the deleted conversation');
  return { u, s1, s2, a, b, A: A.id, B: B.id, X: X.id, RA, RX, RB };
}

// ---------------------------------------------------------------------------------------------------- commands, readers
async function srv(sql, v = []) {
  await asRole('service_role');
  try { return await rows(sql, v); } finally { await owner().catch(() => undefined); }
}
const del = async (u, kind, id) => (await srv('SELECT outcome FROM public.server_delete_my_cognitive_subject_v1($1, gen_random_uuid(), $2, $3)', [u, kind, id]))[0].outcome;
const runOf = async (u, kind, id) => one('SELECT id, state FROM cognition_private.erasure_runs WHERE user_id = $1 AND subject_kind = $2 AND subject_id = $3', [u, kind, id]);
async function erase(run) {
  for (let i = 1; i <= 40; i += 1) {
    const [r] = await srv('SELECT * FROM public.server_erase_cognitive_run_v1($1, 64)', [run]);
    if (!['IN_PROGRESS', 'RETRY'].includes(r.outcome)) return r.outcome;
  }
  throw new Error('the erasure did not finish in 40 passes');
}
const kinds = async (run, id) => (await rows('SELECT kind FROM cognition_private.erasure_run_subjects WHERE run_id = $1 AND id = $2 ORDER BY 1', [run, id])).map((r) => r.kind);
/** The conversation's Live Head (1 once its clock is erased: the position a reader would ask for). */
const head = async (s) => Number((await one('SELECT coalesce((SELECT current_sp FROM public.session_semantic_clocks WHERE session_id = $1), 1) AS sp', [s])).sp);
/** A call of `fn` as role `role` with `u`'s own claims, in a savepoint: its rows, or the refusal's SQLSTATE. */
async function tryAs(role, u, fn, args) {
  await owner();
  await q('SAVEPOINT reader');
  try {
    await asRole(role, u);
    const out = await rows(`SELECT * FROM ${fn.replace(/\(.*$/u, '')}(${args.map((_, i) => `$${i + 1}`).join(', ')})`, args);
    await q('RELEASE SAVEPOINT reader');
    await owner();
    return out;
  } catch (e) {
    await q('ROLLBACK TO SAVEPOINT reader');
    await owner();
    return e.code ?? 'ERROR';
  }
}
/** What the person's session map (V2) and its relations show of conversation `s` at its head: refusal code, or the content. */
async function sessionMap(u, s) {
  const tc = await head(s);
  const map = await tryAs('authenticated', u, SESSION_MAP_0266, [s, tc]);
  const rel = await tryAs('authenticated', u, RELATIONS_0266, [s, tc]);
  return { map: typeof map === 'string' ? map : map[0], relations: typeof rel === 'string' ? rel : rel[0].relations };
}
const text = (x) => JSON.stringify(x);
async function openReplay(u, s) {
  await rt.setGate();
  const [r] = await rt.call(u, OPEN, [randomUUID(), s, null, null, null]);
  await owner();
  assert.equal(r.outcome, 'OPENED', 'the Replay opens (the engine builds its analytical projection through V1)');
  return r;
}
/** Every analysed moment of a Replay version, read by its owner through V4: [outcome, analysis + names] per moment. */
async function moments(u, r) {
  const points = (await rows(`SELECT pt.selected_ordinal o FROM public.replay_versions v JOIN public.replay_analytical_projection_points pt
      ON pt.projection_version_id = v.analytical_projection_version_id WHERE v.id = $1 ORDER BY 1`, [r.replay_version_id])).map((x) => x.o);
  const out = [];
  for (const o of points) {
    const got = await tryAs('authenticated', u, MOMENT, [r.replay_id, r.replay_version_id, o]);
    out.push(typeof got === 'string' ? { outcome: got } : { outcome: got[0]?.outcome ?? 'NONE', shown: text([got[0]?.analysis, got[0]?.thread_names, got[0]?.thread_relations]) });
  }
  return out;
}
async function rewriteBody(fn, body) {
  await owner();
  await q(body);
  assert.ok(!(await one('SELECT prosrc FROM pg_proc WHERE oid = $1::regprocedure', [fn])).prosrc.includes('ISR-01 (0266'), `${fn}: the control installs the pre-0266 body`);
}
const pre0266 = async (fn) => reverse0266(before0328(fn, (await one('SELECT pg_get_functiondef($1::regprocedure) d', [fn])).d), fn);

// ------------------------------------------------------------------------------------------------------------ catalogue
/** The census: every function whose body calls one of `names`, transitively through invokers. */
async function census(core = 'get_session_historical_projection_v1') {
  const all = await rows(`SELECT p.oid::regprocedure::text AS sig, p.proname AS name, p.prosecdef AS definer, pg_get_userbyid(p.proowner) AS owner, p.prosrc AS src,
      has_function_privilege('anon', p.oid, 'EXECUTE') OR has_function_privilege('authenticated', p.oid, 'EXECUTE')
        OR has_function_privilege('service_role', p.oid, 'EXECUTE') AS app
      FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace WHERE n.nspname NOT IN ('pg_catalog', 'information_schema')`);
  const direct = all.filter((f) => f.name !== core && f.src.includes(`${core}(`));
  const chain = new Map();
  const entries = new Set();
  let frontier = direct.filter((f) => !f.definer);
  for (const f of frontier) chain.set(f.sig, f);
  while (frontier.length) {
    const next = [];
    for (const callee of frontier) {
      for (const f of all) {
        if (f.sig === callee.sig || !f.src.includes(`${callee.name}(`)) continue;
        if (f.definer) { entries.add(f); continue; }
        if (!chain.has(f.sig)) { chain.set(f.sig, f); next.push(f); }
      }
    }
    frontier = next;
  }
  return { direct, chain: [...chain.values()], entries: [...entries] };
}
async function verifyCatalogue(report) {
  await report.section('C0 catalogue: V1 its owner\'s only, THE CALLER CENSUS, the counted edits, earlier edits kept, privileges', async () => {
    await owner();
    // V1 executed by its owner only.
    for (const role of ['anon', 'authenticated', 'service_role']) {
      assert.equal((await one("SELECT has_function_privilege($1, $2::regprocedure, 'EXECUTE') p", [role, V1_0266])).p, false, `V1: ${role} cannot execute it`);
    }
    assert.deepEqual((await rows(`SELECT pg_get_userbyid(a.grantee) g FROM pg_proc p CROSS JOIN LATERAL aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
        WHERE p.oid = $1::regprocedure AND a.privilege_type = 'EXECUTE' AND a.grantee <> p.proowner`, [V1_0266])).length, 0, 'V1: no PUBLIC or other grantee');
    const v1 = await one('SELECT prosecdef, pg_get_userbyid(proowner) o FROM pg_proc WHERE oid = $1::regprocedure', [V1_0266]);
    assert.deepEqual([v1.prosecdef, v1.o], [true, 'postgres'], 'V1 is a postgres-owned definer (reads auth.uid() itself)');
    // THE CALLER CENSUS.
    const c = await census();
    assert.deepEqual(c.direct.map((f) => f.sig).sort(), [...DIRECT_CALLERS].sort(), 'the direct callers of V1 are exactly the declared ones');
    for (const f of c.direct) {
      if (f.definer) assert.equal(f.owner, 'postgres', `${f.sig}: a postgres-owned definer`);
    }
    for (const [core, callers] of [['session_knowledge_at_v1', CORE_CALLERS], ['live_map_at_v1', MAP_CALLERS]]) {
      const { direct } = await census(core); assert.deepEqual(direct.map((f) => f.sig).sort(), [...callers].sort(), `the direct callers of ${core} are exactly the declared ones`);
      for (const f of direct) assert.ok(f.definer ? f.owner === 'postgres' : !f.app, `${f.sig}: a postgres-owned definer, or nobody's`);
      assert.equal((await rows('SELECT 1 FROM pg_proc WHERE proname = $1 AND prosecdef', [core])).length, 0, `${core}: an invoker, reached only through them`);
    }
    assert.deepEqual(c.chain.map((f) => f.sig).sort(), [...INVOKER_CHAIN].sort(), 'the one invoker chain reaching V1');
    for (const f of c.chain) assert.equal(f.app, false, `${f.sig}: no application role executes this invoker`);
    assert.deepEqual(c.entries.map((f) => f.sig).sort(), [...CHAIN_ENTRIES].sort(), 'the chain is entered only from these definers');
    for (const f of c.entries) assert.equal(f.owner, 'postgres', `${f.sig}: postgres-owned (the chain runs as postgres)`);
    assert.equal(await count(`SELECT count(*) FROM pg_class c WHERE c.relkind IN ('v', 'm') AND pg_get_viewdef(c.oid) LIKE '%get_session_historical_projection_v1%'`), 0, 'no view names V1');
    assert.equal(await count("SELECT count(*) FROM pg_policies WHERE coalesce(qual, '') || coalesce(with_check, '') LIKE '%get_session_historical_projection_v1%'"), 0, 'no policy names V1');
    assert.equal(await count("SELECT count(*) FROM pg_attrdef WHERE pg_get_expr(adbin, adrelid) LIKE '%get_session_historical_projection_v1%'"), 0, 'no default names V1');
    // 0266's counted edits, reversing exactly; earlier edits kept.
    assert.deepEqual(EDITED_0266, [SESSION_MAP_0266, RELATIONS_0266], 'the declared edits are exactly these two readers');
    for (const fn of EDITED_0266) {
      const live = before0328(fn, (await one('SELECT pg_get_functiondef($1::regprocedure) d', [fn])).d.replace(/\r\n/gu, '\n'));
      for (const e of declaredEdits0266(fn)) assert.equal(live.split(e.to).length - 1, e.count, `${fn}: carries 0266's edit`);
      assert.ok(!reverse0266(live, fn).includes('0266'), `${fn}: reverses to the pre-0266 body`);
    }
    const map = (await one('SELECT pg_get_functiondef($1::regprocedure) d', [await holder0328(rows, SESSION_MAP_0266)])).d.replace(/\r\n/gu, '\n');
    for (const e of declaredEdits0263(SESSION_MAP_0263)) assert.equal(map.split(e.to).length - 1, e.count, 'V2 keeps 0263\'s edit verbatim');
    assert.ok(map.includes("'origin', CASE WHEN t.established_session_id IS NULL THEN 'null'::jsonb /* ISR-01 (0256) DEC-14 */"), 'V2 keeps 0256\'s edit');
    for (const [fn, role, can] of [[SESSION_MAP_0266, 'authenticated', true], [SESSION_MAP_0266, 'anon', false], [RELATIONS_0266, 'authenticated', true],
      [RELATIONS_0266, 'anon', false], [MOMENT, 'authenticated', true]]) {
      assert.equal((await one("SELECT has_function_privilege($1, $2::regprocedure, 'EXECUTE') p", [role, fn])).p, can, `${fn}: ${role} ${can ? 'executes' : 'does not'}`);
    }
    assert.equal(await count(`SELECT count(*) FROM pg_roles r CROSS JOIN pg_proc p WHERE r.rolname IN ('anon', 'authenticated', 'service_role')
      AND p.pronamespace = 'cognition_private'::regnamespace AND has_function_privilege(r.rolname, p.oid, 'EXECUTE')`), 0, 'no application role executes an internal');
    assert.equal(await customPlanPinned(), true, 'the derived Readings are pinned to custom plans, their search path kept (section 3)');
    assert.equal(await count('SELECT count(*) FROM cognition_private.consent_texts'), 0, 'the consent catalogue is empty');
    assert.equal(await count("SELECT count(*) FROM cognition_private.activation_modes WHERE mode <> 'LEGACY'"), 0, 'nobody activated');
  });
}

// ------------------------------------------------------------------------------------------------------------ behaviour
async function verifyBehaviour(scenario) {
  await scenario('P1 the direct path: anon, authenticated and service_role are refused V1', async () => {
    const w = await world();
    for (const role of ['anon', 'authenticated', 'service_role']) {
      assert.equal(await tryAs(role, w.u, V1_0266, [w.s2, await head(w.s2)]), '42501', `${role}: permission denied`);
    }
  });

  await scenario('P2 every internal caller still works for the owner: V2, the relations, the Replay engine, the moment read, the audits', async () => {
    const w = await world();
    const before = await sessionMap(w.u, w.s2);
    assert.equal(before.map.readings.find((r) => r.id === w.RA).statement, 'synthetic reading on the kept topic', 'V2 serves the owner\'s Reading');
    assert.deepEqual(before.map.threads.find((t) => t.id === w.A).name, { text: ALIAS, source: 'USER_ALIAS' }, 'V2 names the topic');
    assert.ok(before.relations.some((r) => [r.threadId, r.relatedThreadId, r.a, r.b].includes(w.A)) || text(before.relations).includes(w.A), 'the relations name A-X');
    const r = await openReplay(w.u, w.s2);
    const shown = await moments(w.u, r);
    assert.ok(shown.length > 0 && shown.every((m) => m.outcome === 'AVAILABLE'), `the moment read (V4 through V1) answers AVAILABLE (${shown.map((m) => m.outcome)})`);
    assert.ok(shown.some((m) => m.shown.includes('synthetic reading on the kept topic')), 'a moment shows the Reading');
    const audit = await one('SELECT * FROM cognition_private.replay_digest_equality_v1($1)', [w.u]);
    assert.deepEqual([Number(audit.point_mismatches), Number(audit.projection_mismatches), Number(audit.unavailable)], [0, 0, 0], 'the digest audit (through V1) reproduces every point');
    const currency = await rows('SELECT * FROM public.derive_replay_version_truth_currency_v1($1)', [r.replay_version_id]);
    assert.equal(currency.length, 1, 'the truth currency (through V1) derives');
  });

  await scenario('K1 a topic under deletion: never visible through any reader, V1 included; the erasure (through V1) runs; after the run it returns', async () => {
    const w = await world();
    const r1 = await openReplay(w.u, w.s1);
    const r2 = await openReplay(w.u, w.s2);
    assert.equal(await del(w.u, 'SESSION', w.s1), 'DELETED');
    const run = await runOf(w.u, 'SESSION', w.s1);
    assert.equal(run.state, 'EXPANDED', 'the run is open');
    assert.deepEqual(await kinds(run.id, w.A), ['THREAD_KEPT'], 'A is kept by the open run');
    // V1: refused to every application role.
    for (const role of ['anon', 'authenticated', 'service_role']) {
      assert.equal(await tryAs(role, w.u, V1_0266, [w.s2, await head(w.s2)]), '42501', `V1 refuses ${role} during the run`);
    }
    // V2 and the relations: the kept topic unnamed, its Reading withheld, its relation gone; the other topic untouched.
    const kept = await sessionMap(w.u, w.s2);
    const ra = kept.map.readings.find((x) => x.id === w.RA);
    assert.deepEqual([ra.statement, ra.evidenceChange], [null, 'REVIEW_PENDING'], 'V2 withholds the kept topic\'s Reading');
    assert.deepEqual(kept.map.threads.find((t) => t.id === w.A).name, { text: null, source: 'NONE' }, 'V2 leaves the kept topic unnamed');
    assert.ok(!text(kept.map).includes('synthetic reading on the kept topic') && !text(kept.map).includes(ALIAS), 'nothing of it anywhere in the map');
    assert.ok(!text(kept.relations).includes(w.A), 'the relations name no barred topic');
    assert.equal(kept.map.readings.find((x) => x.id === w.RX).statement, 'synthetic reading on the other topic', 'the other topic\'s Reading is served');
    // The Replay moment read of the kept conversation: the kept topic's Reading and name are never shown.
    const shown = await moments(w.u, r2);
    assert.ok(shown.every((m) => !(m.shown ?? '').includes('synthetic reading on the kept topic') && !(m.shown ?? '').includes(ALIAS)), 'V4 shows nothing of it');
    // The erasure runs its Replay withdrawal through V1 (the invoker chain, as postgres) and finishes.
    const outcome = await erase(run.id);
    assert.equal(outcome, 'ERASED', 'the erasure (its Replay withdrawal reads V1 as its owner) finishes');
    assert.equal(await count('SELECT count(*) FROM public.replays WHERE id = $1', [r1.replay_id]), 0, 'the deleted conversation\'s Replay is gone with it');
    // DEC-14: after the run the kept topic's knowledge returns; V1 stays its owner's only.
    const after = await sessionMap(w.u, w.s2);
    assert.equal(after.map.readings.find((x) => x.id === w.RA).statement, 'synthetic reading on the kept topic', 'after the run the Reading returns');
    assert.equal(await tryAs('authenticated', w.u, V1_0266, [w.s2, await head(w.s2)]), '42501', 'V1 stays refused');
  });

  await scenario('D1 the deleted conversation\'s OWN map during the run: refused like another person\'s; the kept one reads; after the run still refused', async () => {
    const w = await world();
    const r1 = await openReplay(w.u, w.s1);
    const before = await sessionMap(w.u, w.s1);
    assert.ok(text(before.map.moments).includes(WORDS), 'before the deletion the map serves its words');
    assert.equal(before.map.readings.find((x) => x.id === w.RB).statement, 'synthetic reading of the deleted conversation');
    assert.equal(await del(w.u, 'SESSION', w.s1), 'DELETED');
    const run = await runOf(w.u, 'SESSION', w.s1);
    assert.equal(run.state, 'EXPANDED', 'the run is open');
    assert.equal(await count('SELECT count(*) FROM public.conversation_units WHERE session_id = $1', [w.s1]), w.a.length, 'its rows are still there (the run has not erased them)');
    const during = await sessionMap(w.u, w.s1);
    assert.deepEqual(during, { map: '42501', relations: '42501' }, 'V2 and the relations refuse it (FORBIDDEN: the API\'s 404)');
    const stranger = await human();
    assert.deepEqual(await sessionMap(stranger, w.s2), { map: '42501', relations: '42501' }, 'the same refusal as another person\'s conversation');
    assert.ok((await moments(w.u, r1)).every((m) => m.outcome !== 'AVAILABLE' && !(m.shown ?? '').includes(WORDS)), 'its Replay shows nothing (0246)');
    const listed = await tryAs('authenticated', w.u, 'public.list_conversation_sessions_v2(integer,timestamptz,uuid)', [50, null, null]);
    assert.ok(Array.isArray(listed) && listed.some((p) => p.id === w.s2) && !listed.some((p) => p.id === w.s1), 'the catalogue omits it (0247)');
    const kept = await sessionMap(w.u, w.s2);
    assert.equal(kept.map.session_id, w.s2, 'the kept conversation\'s map is served');
    assert.equal(await erase(run.id), 'ERASED');
    assert.deepEqual(await sessionMap(w.u, w.s1), { map: '42501', relations: '42501' }, 'after the run it stays refused');
  });
  await scenario('B1 the bar plan: custom and generic plans give the same derived Readings and barred Reading ids during the run', async () => {
    const w = await world();
    assert.equal(await del(w.u, 'SESSION', w.s1), 'DELETED');
    assert.equal((await runOf(w.u, 'SESSION', w.s1)).state, 'EXPANDED', 'the run is open');
    await owner();
    const sets = async () => one(`SELECT ARRAY(SELECT x FROM unnest(cognition_private.readings_resting_on_barred_memories_v1($1)) x ORDER BY 1)::text d,
        ARRAY(SELECT x FROM unnest(cognition_private.barred_ids_v1($1, 'READING')) x ORDER BY 1)::text r`, [w.u]);
    const custom = await sets();
    assert.ok(custom.d.includes(w.RA) && custom.r.includes(w.RA), 'the kept topic\'s Reading is derived-barred during the run (0263)');
    assert.ok(!custom.r.includes(w.RX), 'the other topic\'s Reading is not');
    await q(`ALTER FUNCTION ${RESTING} SET plan_cache_mode = force_generic_plan`);
    for (let i = 0; i < 7; i += 1) assert.deepEqual(await sets(), custom, `generic plan, call ${i + 1}: the same sets`);
  });
}

// --------------------------------------------------------------------------------------------------- negative controls
async function verifyControls(scenario) {
  await scenario('N1 NEGATIVE CONTROL: the grant restored - authenticated reads the kept topic\'s Reading and the deleted words through V1', async () => {
    await owner();
    await q('GRANT EXECUTE ON FUNCTION public.get_session_historical_projection_v1(uuid, integer) TO authenticated');
    const w = await world();
    assert.equal(await del(w.u, 'SESSION', w.s1), 'DELETED');
    const kept = await tryAs('authenticated', w.u, V1_0266, [w.s2, await head(w.s2)]);
    assert.ok(Array.isArray(kept) && kept[0].readings.some((x) => x.statement === 'synthetic reading on the kept topic'),
      'N1 the kept topic\'s Reading is read through V1 during the run (the P1 / K1 assertions would fail)');
    const deleted = await tryAs('authenticated', w.u, V1_0266, [w.s1, await head(w.s1)]);
    assert.ok(Array.isArray(deleted) && text(deleted[0].moments).includes(WORDS), 'N1 the deleted conversation\'s words are read through V1');
  });
  const reader = (name, fn, check) => scenario(name, async () => {
    await rewriteBody(fn, await pre0266(fn));
    const w = await world();
    assert.equal(await del(w.u, 'SESSION', w.s1), 'DELETED');
    await check(w, await sessionMap(w.u, w.s1));
  });
  await reader('N2 NEGATIVE CONTROL: V2\'s edit reversed - the deleted conversation\'s map is served during the run', SESSION_MAP_0266,
    async (w, m) => assert.ok(typeof m.map === 'object' && text(m.map.moments).includes(WORDS), 'N2 its words served (the D1 assertion would fail)'));
  await reader('N3 NEGATIVE CONTROL: the relations edit reversed - the deleted conversation\'s relations are served during the run', RELATIONS_0266,
    async (w, m) => assert.ok(Array.isArray(m.relations), 'N3 served (the D1 assertion would fail)'));
  await scenario('N4 NEGATIVE CONTROL: the plan setting removed - the section 3 check refuses it', async () => {
    await owner();
    await q(`ALTER FUNCTION ${RESTING} RESET plan_cache_mode`);
    assert.equal(await customPlanPinned(), false, 'N4 the C0 / deploy-guard check would fail');
  });
}

runVerifier('0266', async (setStage) => {
  await rt.client.connect();
  await q("SET lock_timeout = '10s'");
  await q("SET statement_timeout = '180s'");
  await owner();
  const report = createScenarioReport('0266', { query: q, restore: () => owner() });
  const only = process.env.VERIFY_0266_ONLY ? new RegExp(process.env.VERIFY_0266_ONLY, 'u') : null;
  const scenario = async (name, body) => {
    if (only && !only.test(name)) return;
    await owner();
    await q('BEGIN');
    try { await report.isolated(name, body); } finally { await q('ROLLBACK').catch(() => undefined); }
  };
  setStage('catalogue');
  if (!only) await verifyCatalogue(report);
  setStage('behaviour');
  await verifyBehaviour(scenario);
  setStage('controls');
  await verifyControls(scenario);
  report.print();
  report.assertAllPassed();
}, () => rt.client.end().catch(() => undefined));
