// RETIRED by R2 WP4 (QAN-BL-CI-08): it needs product modules or types that were removed since, so it cannot run. Kept as the record of what was measured.
// CROSS-TOPIC-KNOWLEDGE-LINKS-01 (CTKL-01) / QAN-BL-INTEL-13 — the bounded REAL-LUNA check of migration 0223 (the personal
// capture acts in the person's SOURCE-EVENT order), the KEY-FREE database half (operator-only; never a CI step; never
// imported by production code). No provider, no key, no guard: the loopback disposable database only (127.0.0.1:55561;
// never :55492). The Product Owner (2026-12-05): "E: deterministic first, a bounded real-Luna check". The paid half is the
// `aea` stage of ctkl-eval.ts (under the unchanged openai-guard.cjs), which sends EXACTLY the requests written here.
//
//   TS_NODE_TRANSPILE_ONLY=true node node_modules/ts-node/dist/bin.js --project apps/api/tsconfig.json \
//        scripts/ctkl-01/ctkl-aea-luna.ts --step=<assemble|apply> --phase=<1|2> --db=<fresh db> --dir=<launcher mode dir>
//   (the database must be fresh: fresh-chain.cjs, every migration except 0216; --dir is <scratch>/paid or <scratch>/simulated,
//   where the launcher writes its result, so the stage finds aea-requests.json BESIDE it)
//
// The sequence (one operator run): assemble 1 -> launcher --stages=aea (turn 1, 3 requests) -> apply 1 -> assemble 2 ->
// launcher --stages=aea (turn 2, 3 requests) -> apply 2.
//   assemble 1  per language (Egyptian Arabic, MSA, English) one synthetic person writes TWO exchanges through the request
//               path and the live path establishes both (the AEA verifier's fixture): turn 1 a stated intention, turn 2 its
//               negation. BACKLOG: both turns exist before turn 1's capture runs (the order that exposed the 0223 defect;
//               0220's readiness is asked and must hold turn 2 behind turn 1). Turn 1's execution is acquired, its
//               ConversationTurnCompleted outbox event is authorized by the REAL BackgroundIntelligenceAuthorityService, the
//               REAL PersonalUnderstandingCaptureService.prepare reads the capture plan, the REAL repository claims
//               UNDERSTANDING_CAPTURE_PROVIDER, and the provider request is the one `propose` builds from that plan (recorded
//               by a stand-in provider that answers nothing).
//   apply N     the recorded Luna answer (aea-results-N.json, written by the stage) is replayed through the REAL `propose`
//               (the server's semantic verifier) and the verified command is completed by the REAL repository's
//               complete_post_response_personal_capture_v4 call; the execution finishes as the dispatcher finishes it.
//   assemble 2  turn 2 is now ready; its execution, authorization, plan (known Memories = background_known_memories_v2),
//               claim and request, the same way.
//   apply 2     first the NEGATIVE CONTROL (no extra spend): inside ONE transaction 0186's capture v4 and known-Memories v2
//               bodies are re-installed (md5 of prosrc checked against 0223's pre-guard values), the SAME verified turn-2
//               command is completed, the outcome read, and everything rolled back; 0223's bodies are verified back (md5);
//               then the same command is completed for real under 0223. Writes aea-check.json (synthetic only).
// The service-role transport of the repository / data API is replaced by an in-process PostgREST stand-in: every rpc is the
// same named-argument SQL call under service_role in its own transaction (PostgREST's shape); the three table reads the
// capture path makes are translated narrowly (anything else fails closed). Declared shortcuts: the post-response provider
// budget is not driven (one capture per execution, well inside it); the dispatcher's other stages (Memory write, generation,
// association) are not driven - this check is about the capture alone.
import 'reflect-metadata';
import { createHash, randomUUID } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { BackgroundIntelligenceAuthorityService, type BackgroundIntelligenceExecutionContext } from '../../apps/api/src/background-intelligence/background-intelligence-authority.service';
import { BackgroundIntelligenceContextFactory } from '../../apps/api/src/background-intelligence/background-intelligence-context.factory';
import { BackgroundIntelligenceDataApiService } from '../../apps/api/src/background-intelligence/background-intelligence-data-api.service';
import { BackgroundIntelligenceEnrichmentService } from '../../apps/api/src/background-intelligence/background-intelligence-enrichment.service';
import { PersonalUnderstandingCaptureService, type PersonalUnderstandingCapturePlan } from '../../apps/api/src/personal-understanding/personal-understanding-capture.service';
import { PersonalUnderstandingCaptureProviderError, type PersonalUnderstandingCaptureErrorCode, type PersonalUnderstandingCaptureProviderV3, type PersonalUnderstandingCaptureRequestV3 } from '../../apps/api/src/personal-understanding/personal-understanding.types';
import { PostResponseIntelligenceRepository } from '../../apps/api/src/post-response-intelligence/post-response-intelligence.repository';
import type { RuntimeEventEnvelope } from '../../apps/api/src/runtime-events/runtime-event.types';
// eslint-disable-next-line @typescript-eslint/no-var-requires
const { Client } = require('pg');

type Json = any; // eslint-disable-line @typescript-eslint/no-explicit-any
const args = Object.fromEntries(process.argv.slice(2).map((a) => { const m = /^--([a-z-]+)=(.*)$/u.exec(a); if (!m) throw new Error(`unknown argument ${a}`); return [m[1], m[2]]; }));
const STEP = args.step; const PHASE = Number(args.phase); const DB = args.db; const DIR = args.dir;
if (!['assemble', 'apply'].includes(STEP) || ![1, 2].includes(PHASE)) throw new Error('--step=assemble|apply and --phase=1|2 are required');
if (!DB || !/^[a-z0-9_]+$/u.test(DB)) throw new Error('--db must be a plain database name');
if (!DIR || !existsSync(DIR)) throw new Error('--dir=<launcher mode dir> must exist');
const BASE = 'postgres://postgres:postgres@127.0.0.1:55561'; // the disposable cluster only
const STATE = join(DIR, 'aea-state.json');
const REQUESTS = join(DIR, 'aea-requests.json');
const resultsOf = (phase: number) => join(DIR, `aea-results-${phase}.json`);
const appliedOf = (phase: number) => join(DIR, `aea-applied-${phase}.json`);
const log = (line: string) => console.log(`[ctkl-01 aea] ${line}`);
const sha256 = (text: string) => createHash('sha256').update(text, 'utf8').digest('hex');
const KEY = 'UNDERSTANDING_CAPTURE_PROVIDER' as const;

// 0223's pre-guard: the md5 of 0186's prosrc for the two functions 0223 replaces (the negative control re-installs these).
const MD5_0186 = { capture: 'd35f845f4b69cacbcba7566d65faf935', known: '49b06fc540c0df364c468813f5909799' };
const CAPTURE_SIG = 'public.complete_post_response_personal_capture_v4(uuid,uuid[],text[],text[],double precision[],timestamp with time zone[],text[],text[],text[],text[],text[],uuid[],text[],text[],uuid[],text[],uuid[],uuid[],uuid[],uuid[],uuid[],text[],text[],double precision[],text[],text[],uuid[])';
const KNOWN_SIG = 'public.background_known_memories_v2(uuid,integer)';

// SYNTHETIC text only: one intention and its negation per language.
const SCENARIOS = [
  { lang: 'EGYPTIAN_ARABIC', t1: 'ناوي أسيب الشغل الشهر الجاي.', r1: 'إيه اللي خلاك تفكر في كده؟', t2: 'بصراحة قررت إني مش هسيب الشغل خلاص.', r2: 'تمام، إيه اللي غير رأيك؟' },
  { lang: 'MSA', t1: 'أنوي الاستقالة من عملي في الشهر القادم.', r1: 'ما الذي دفعك إلى التفكير في ذلك؟', t2: 'في الحقيقة، قررت ألا أستقيل من عملي.', r2: 'حسنًا، ما الذي غيّر رأيك؟' },
  { lang: 'ENGLISH', t1: "I'm planning to quit my job next month.", r1: 'What made you start thinking about that?', t2: "Actually, I've decided not to quit my job.", r2: 'Okay, what changed your mind?' },
];

// ------------------------------------------------------------------------------------------------ the database
const client = new Client({ connectionString: `${BASE}/${DB}` });
const own = async (sql: string, values: unknown[] = []) => (await client.query(sql, values)).rows;
let txMode: 'committed' | 'savepoint' = 'committed';
let savepoints = 0;
const dbErrors: string[] = [];
/** One service-role call: its own committed transaction (PostgREST), or a savepoint inside the negative control's transaction. */
async function asService(sql: string, values: unknown[], role: 'service_role' | 'postgres' = 'service_role'): Promise<Json[]> {
  if (txMode === 'committed') {
    await client.query('BEGIN');
    try {
      await client.query(`SET LOCAL ROLE ${role}`);
      await client.query("SELECT set_config('request.jwt.claims', '{\"role\":\"service_role\"}', true)");
      const rows = (await client.query(sql, values)).rows;
      await client.query('COMMIT');
      return rows;
    } catch (error) { await client.query('ROLLBACK'); throw error; }
  }
  savepoints += 1;
  const sp = `aea_rpc_${savepoints}`;
  await client.query(`SAVEPOINT ${sp}`);
  try {
    await client.query(`SET LOCAL ROLE ${role}`);
    const rows = (await client.query(sql, values)).rows;
    await client.query('RESET ROLE');
    await client.query(`RELEASE SAVEPOINT ${sp}`);
    // As a commit would: the per-transaction Session capture context ends with the call (the AEA verifier's weakened context).
    await client.query("SELECT set_config('qandeel.historical_capture_context', '', true)");
    return rows;
  } catch (error) { await client.query(`ROLLBACK TO SAVEPOINT ${sp}`); await client.query(`RELEASE SAVEPOINT ${sp}`); throw error; }
}

// ------------------------------------------------------------------------------------------------ the PostgREST stand-in
const EMULATED = 'http://postgrest.emulated.invalid';
process.env.SUPABASE_URL = EMULATED;
process.env.SUPABASE_SERVICE_ROLE_KEY = 'emulated-service-role-not-a-key';
const procs = new Map<string, { names: string[]; types: string[]; set: boolean }>();
async function procOf(name: string) {
  if (!/^[a-z0-9_]+$/u.test(name)) throw new Error('emulator: bad function name');
  if (!procs.has(name)) {
    const rows = await own(`SELECT p.proargnames AS names, p.proargmodes::text[] AS modes, p.proretset AS set,
      ARRAY(SELECT format_type(t, NULL) FROM unnest(p.proargtypes::oid[]) t) AS types
      FROM pg_proc p WHERE p.pronamespace = 'public'::regnamespace AND p.proname = $1`, [name]);
    if (rows.length !== 1) throw new Error(`emulator: ${name} is not exactly one function`);
    const r = rows[0];
    const names = (r.names as string[]).filter((_n, i) => !r.modes || ['i', 'b', 'v'].includes(r.modes[i]));
    procs.set(name, { names, types: r.types, set: r.set });
  }
  return procs.get(name)!;
}
async function emulateRpc(name: string, body: Record<string, unknown>): Promise<unknown> {
  const p = await procOf(name);
  const values: unknown[] = []; const parts: string[] = [];
  for (const [key, value] of Object.entries(body)) {
    const i = p.names.indexOf(key);
    if (i < 0) throw new Error(`emulator: ${name} has no argument ${key}`);
    const type = p.types[i];
    values.push(value === null || value === undefined ? null : /^jsonb?$/u.test(type) || (typeof value === 'object' && !Array.isArray(value)) ? JSON.stringify(value) : value);
    parts.push(`${key} => $${values.length}::${type}`);
  }
  const call = `public.${name}(${parts.join(', ')})`;
  const rows = await asService(p.set ? `SELECT * FROM ${call}` : `SELECT ${call} AS v`, values);
  return p.set ? rows : rows[0]?.v;
}
const TABLES = new Set(['conversation_sessions', 'conversation_turns', 'memories']);
const EMBEDS = new Set(['memory_subject_attributions', 'memory_typed_confirmations']);
const ident = (s: string) => { if (!/^[a-z_]+$/u.test(s)) throw new Error(`emulator: bad identifier ${s}`); return `"${s}"`; };
async function emulateTable(table: string, query: URLSearchParams): Promise<unknown> {
  if (!TABLES.has(table)) throw new Error(`emulator: table ${table} is not on the capture path`);
  const values: unknown[] = []; const where: string[] = [];
  const cols = (query.get('select') ?? '').match(/[a-z_]+\([a-z_,]+\)|[a-z_]+/gu) ?? [];
  const select = cols.map((c) => {
    const embed = /^([a-z_]+)\(([a-z_,]+)\)$/u.exec(c);
    if (!embed) return `t.${ident(c)}`;
    if (table !== 'memories' || !EMBEDS.has(embed[1])) throw new Error(`emulator: embed ${embed[1]} on ${table}`);
    const fields = embed[2].split(',').map((f) => `'${f}', r.${ident(f)}`).join(', ');
    return `(SELECT coalesce(json_agg(json_build_object(${fields})), '[]'::json) FROM public.${ident(embed[1])} r WHERE r.memory_id = t.id AND r.user_id = t.user_id) AS ${ident(embed[1])}`;
  });
  const cond = (col: string, op: string, value: string) => {
    if (op === 'is' && value === 'null') return `t.${ident(col)} IS NULL`;
    const sql = { eq: '=', gt: '>', lt: '<' }[op];
    if (!sql) throw new Error(`emulator: operator ${op}`);
    values.push(value); return `t.${ident(col)} ${sql} $${values.length}`;
  };
  let order = ''; let limit = '';
  for (const [key, raw] of query) {
    if (key === 'select') continue;
    if (key === 'order') { order = ` ORDER BY ${raw.split(',').map((o) => { const [c, d] = o.split('.'); return `t.${ident(c)} ${d === 'desc' ? 'DESC' : 'ASC'}`; }).join(', ')}`; continue; }
    if (key === 'limit') { values.push(Number(raw)); limit = ` LIMIT $${values.length}`; continue; }
    if (key === 'or') {
      const inner = /^\((.*)\)$/u.exec(raw)?.[1]; if (!inner) throw new Error('emulator: or');
      where.push(`(${inner.split(',').map((term) => { const m = /^([a-z_]+)\.([a-z]+)\.(.+)$/u.exec(term); if (!m) throw new Error('emulator: or term'); return cond(m[1], m[2], m[3]); }).join(' OR ')})`);
      continue;
    }
    const inList = /^in\.\((.*)\)$/u.exec(raw);
    if (inList) { values.push(inList[1].split(',')); where.push(`t.${ident(key)} = ANY($${values.length})`); continue; }
    const m = /^([a-z]+)\.(.*)$/u.exec(raw); if (!m) throw new Error(`emulator: filter ${key}`);
    where.push(cond(key, m[1], m[2]));
  }
  // Hosted service_role has BYPASSRLS; this disposable cluster's service_role does not (a cluster-global role, left untouched).
  // So a table read runs as the owner AFTER checking that service_role holds SELECT on every table it touches.
  for (const t of [table, ...cols.flatMap((c) => /^([a-z_]+)\(/u.exec(c)?.[1] ?? [])]) {
    const [{ ok }] = await own("SELECT has_table_privilege('service_role', $1, 'SELECT') AS ok", [`public.${t}`]);
    if (!ok) throw new Error(`emulator: service_role cannot read ${t}`);
  }
  return asService(`SELECT ${select.join(', ')} FROM public.${ident(table)} t${where.length ? ` WHERE ${where.join(' AND ')}` : ''}${order}${limit}`, values, 'postgres');
}
globalThis.fetch = (async (input: unknown, init: Json = {}) => {
  const url = typeof input === 'string' ? input : String((input as Json)?.url ?? input);
  if (!url.startsWith(`${EMULATED}/rest/v1/`)) throw new Error('aea: no network in the key-free half');
  const path = url.slice(`${EMULATED}/rest/v1/`.length);
  try {
    const [resource, search = ''] = path.split('?');
    const value = resource.startsWith('rpc/') ? await emulateRpc(resource.slice(4), init.body ? JSON.parse(init.body) : {}) : await emulateTable(resource, new URLSearchParams(search));
    return new Response(JSON.stringify(value ?? null), { status: 200, headers: { 'content-type': 'application/json' } });
  } catch (error) {
    dbErrors.push(`${path.split('?')[0]}: ${(error as Json)?.code ?? ''} ${String((error as Json)?.message ?? error).slice(0, 200)}`);
    return new Response(JSON.stringify({ message: 'emulated failure' }), { status: 400, headers: { 'content-type': 'application/json' } });
  }
}) as typeof fetch;

// ------------------------------------------------------------------------------------------------ the production services
const dataApi = new BackgroundIntelligenceDataApiService();
const authority = new BackgroundIntelligenceAuthorityService(new BackgroundIntelligenceContextFactory(), dataApi);
// The evaluator and HIM reasoning are not read by the capture path (prepare / propose use the data API reads only).
const enrichment = new BackgroundIntelligenceEnrichmentService(dataApi, {} as never, {} as never);
const repository = new PostResponseIntelligenceRepository();
const sentinel = new Error('AEA_REQUEST_RECORDED');
/** The exact provider request `propose` builds from a plan (a stand-in provider records it and answers nothing). */
async function requestOf(plan: PersonalUnderstandingCapturePlan): Promise<PersonalUnderstandingCaptureRequestV3> {
  let seen: PersonalUnderstandingCaptureRequestV3 | undefined;
  const recorder: PersonalUnderstandingCaptureProviderV3 = { captureV3: async (request) => { seen = request; throw sentinel; } };
  await new PersonalUnderstandingCaptureService(enrichment, recorder).propose(plan);
  if (!seen) throw new Error('aea: the plan made no provider request (nothing capturable)');
  return JSON.parse(JSON.stringify(seen));
}
/** The production context: the turn's ConversationTurnCompleted outbox event, authorized by the real authority. */
async function contextOf(turnId: string): Promise<BackgroundIntelligenceExecutionContext> {
  const [row] = await own(`SELECT event_id, event_type, event_version, occurred_at, producer, subject_user_id, subject_session_id, subject_turn_id, correlation_id,
    causation_id, classification, schema_ref, payload, contains_content, retention_class FROM public.runtime_event_outbox WHERE event_type = 'ConversationTurnCompleted' AND subject_turn_id = $1`, [turnId]);
  if (!row) throw new Error('aea: no ConversationTurnCompleted outbox event');
  const event = { ...row, occurred_at: new Date(row.occurred_at).toISOString() } as RuntimeEventEnvelope;
  const result = await authority.authorize(event);
  if (result.outcome !== 'AUTHORIZED') throw new Error(`aea: the authority answered ${result.outcome}`);
  if (!result.context) throw new Error('aea: the authority issued no context');
  return result.context;
}

// ------------------------------------------------------------------------------------------------ the fixture (the AEA verifier's, verbatim in effect)
const ROUTE = ['FAST', 'RUNTIME_ROUTING_V2_FAST_DEFAULT'];
const PROVENANCE = ['cu-anchor-mapper-v1', 'stage-1.2-cu-commitment-v1', 'OPENAI', 'gpt-5-mini', 'cu-segmentation-anchored-v1'];
const FOCUS_PROVENANCE = ['conversational-focus-evaluator-v1', 'stage-1.2-1.3-reference-attention-v1', 'OPENAI', 'gpt-5-mini', 'focus-resolution-anchored-v2', 1];
const THREAD_PROVENANCE = ['thread-establishment-evaluator-v1', 'stage-1.3-thread-establishment-v1', 'OPENAI', 'gpt-5-mini', 'thread-establishment-evidence-path-v1', 1];
const CONTINUITY_PROVENANCE = ['thread-continuity-evaluator-v1', 'stage-1.3-thread-lifecycle-v1', 'OPENAI', 'gpt-5-mini', 'thread-continuity-identity-v1', 1, 'thread-lifecycle-reducer-v1'];
const LF_REDUCER_VERSION = 'live-focus-reducer-v1';
async function ownTx<T>(work: () => Promise<T>): Promise<T> {
  await client.query('BEGIN');
  try { const out = await work(); await client.query('COMMIT'); return out; } catch (error) { await client.query('ROLLBACK'); throw error; }
}
/** The request path of one written message: the person's turn, the orchestrator's claim and the finalization (+ outbox). */
async function writtenTurn(user: string, session: string, content: string, reply: string) {
  const userTurn = randomUUID(); const assistantTurn = randomUUID(); const eventId = randomUUID();
  await ownTx(async () => {
    await client.query("UPDATE public.conversation_turns SET created_at = created_at - interval '2 days' WHERE user_id = $1", [user]);
    await client.query('SET LOCAL ROLE authenticated');
    await client.query("SELECT set_config('request.jwt.claims', $1, true)", [JSON.stringify({ sub: user, role: 'authenticated' })]);
    await client.query('SELECT * FROM public.create_user_conversation_turn($1, $2, $3, $4)', [userTurn, session, content, null]);
    await client.query('RESET ROLE');
    await client.query('SET LOCAL ROLE service_role');
    await client.query('SELECT * FROM public.claim_conversation_turn($1, $2, $3, $4, $5)', [session, user, userTurn, ...ROUTE]);
    await client.query('SELECT * FROM public.finalize_conversation_turn_v2($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)', [session, user, userTurn, assistantTurn, reply, 'ALLOW', eventId, null, null, null]);
    await client.query('RESET ROLE');
    await client.query("SELECT set_config('request.jwt.claims', '', true)");
    await client.query('UPDATE public.conversation_turns SET created_at = clock_timestamp() WHERE id = $1', [userTurn]);
    await client.query('UPDATE public.conversation_turns SET created_at = clock_timestamp() WHERE id = $1', [assistantTurn]);
  });
  return { user, session, userTurn, assistantTurn, content, reply, eventId };
}
function payload(content: string) {
  const id = randomUUID();
  return {
    units: [{ unit_id: id, span_start: 0, span_end: Array.from(content).length }],
    bundles: [{ unit_id: id, functions: ['INFORM_REPORT'], sequence_position: 'UNMARKED', target_cu_id: null, references: [], claim_attributions: [],
      attention: { kind: 'NO_INDEPENDENT_FOCUS', reason: 'INCIDENTAL_OR_SUBORDINATE', emerging_focus_id: null, creates_focus: false, grounding_reference_index: null } }],
    threads: [{ unit_id: id, decision: 'NO_ESTABLISHMENT', no_establishment_reason: 'NO_INDEPENDENT_FOCUS', emerging_focus_id: null, path: null,
      thread_id: null, home_anchor_id: null, thread_established_event_id: null, evidence: [], explicit_selection_grounding: null, origin_state: 'NONE', origin_thread_ids: [] }],
    lifecycles: [{ unit_id: id, outcome: 'NO_THREAD_ACTION', emerging_focus_id: null, thread_id: null, binding_kind: null, focus_binding_id: null,
      identity_evidence: [], prior_identity_evidence: [], candidate_thread_ids: [], lifecycle_transitions: [] }],
    live: [{ unit_id: id, effective_kind: 'NONE', effective_ref: null, transition: false, reason_code: null, transition_event_id: null }],
  };
}
const EXCHANGE_SQL = `SELECT * FROM public.commit_finalized_exchange_with_full_semantic_chain_v2(
  $1,$2,$3,$4,$5::jsonb,$6::jsonb,$7::jsonb,$8::jsonb,$9::jsonb,$10,$11,$12::jsonb,$13::jsonb,$14::jsonb,$15::jsonb,$16::jsonb,
  $17,$18,$19,$20,$21,$22,$23,$24,$25,$26,$27,$28,$29,$30,$31,$32,$33,$34,$35,$36,$37,$38,$39,$40,$41,$42,$43)`;
/** The live path's establishment of a written exchange through the 0222 v2 commit (token read now). */
async function establish(e: Json) {
  const u = payload(e.content); const a = payload(e.reply);
  const [clock] = await own('SELECT current_sp AS sp FROM public.session_semantic_clocks WHERE session_id = $1', [e.session]);
  const [{ v }] = await own('SELECT COALESCE((SELECT current_version FROM public.conversation_world_thread_identity_clocks WHERE user_id = $1), 0)::text AS v', [e.user]);
  const out = await asService(EXCHANGE_SQL, [e.session, e.user, e.userTurn, randomUUID(), JSON.stringify(u.units), JSON.stringify(u.bundles), JSON.stringify(u.threads),
    JSON.stringify(u.lifecycles), JSON.stringify(u.live), e.assistantTurn, randomUUID(), JSON.stringify(a.units), JSON.stringify(a.bundles),
    JSON.stringify(a.threads), JSON.stringify(a.lifecycles), JSON.stringify(a.live), ...PROVENANCE, ...FOCUS_PROVENANCE, ...THREAD_PROVENANCE,
    ...CONTINUITY_PROVENANCE, LF_REDUCER_VERSION, clock?.sp ?? null, v]);
  if (out.length !== 1) throw new Error('aea: the live path did not establish the exchange');
}

// ------------------------------------------------------------------------------------------------ reads for the evidence
const md5Of = async (sig: string) => (await own("SELECT md5(replace(p.prosrc, E'\\r', '')) AS m FROM pg_proc p WHERE p.oid = $1::regprocedure", [sig]))[0].m as string;
const effectOf = async (executionId: string) => (await own('SELECT state, result_code, result_payload FROM public.post_response_intelligence_effects WHERE execution_id = $1 AND effect_key = $2', [executionId, KEY]))[0] ?? null;
const memoriesOf = async (user: string) => own(`SELECT m.id, m.type, m.content, m.status, m.supersedes_memory_id, m.source, a.subject, p.temporal, p.slot, p.ended_at IS NOT NULL AS ended,
    p.last_stated_at, m.created_at FROM public.memories m LEFT JOIN public.memory_subject_attributions a ON a.memory_id = m.id AND a.user_id = m.user_id
    LEFT JOIN public.memory_retrieval_profiles p ON p.memory_id = m.id AND p.user_id = m.user_id WHERE m.user_id = $1 ORDER BY m.created_at, m.id`, [user]);
const iso = (rows: Json[]) => JSON.parse(JSON.stringify(rows));
/** 0186's CREATE OR REPLACE statement of one function, cut from the migration file (verified afterwards by md5). */
function statement0186(head: string): string {
  const text = readFileSync(join(__dirname, '..', '..', 'database', 'migrations', '0186_s8b_03_personal_voice_notes_v1.sql'), 'utf8');
  const start = text.indexOf(head);
  if (start < 0 || text.indexOf(head, start + 1) >= 0) throw new Error(`aea: 0186 does not hold exactly one ${head}`);
  const bodyStart = text.indexOf('AS $$', start);
  const bodyEnd = text.indexOf('$$', bodyStart + 5);
  const end = text.indexOf(';', bodyEnd);
  return text.slice(start, end + 1);
}

// ------------------------------------------------------------------------------------------------ steps
interface ScenarioState { lang: string; user: string; session: string; turns: Json[]; executions: Record<string, string>; plans: Record<string, PersonalUnderstandingCapturePlan>; evidence: Json }
const readJson = (path: string) => JSON.parse(readFileSync(path, 'utf8'));

async function assemble(phase: number) {
  let state: Json;
  if (phase === 1) {
    if (existsSync(STATE)) throw new Error(`aea: ${STATE} exists - a phase-1 assemble needs a fresh run directory state`);
    const [{ n }] = await own('SELECT (SELECT count(*) FROM public.memories) + (SELECT count(*) FROM public.post_response_intelligence_executions) AS n');
    if (Number(n) !== 0) throw new Error(`aea: the database ${DB} is not fresh`);
    const md5 = { capture: await md5Of(CAPTURE_SIG), known: await md5Of(KNOWN_SIG) };
    if (md5.capture === MD5_0186.capture || md5.known === MD5_0186.known) throw new Error('aea: 0223 is not installed (0186 bodies in place)');
    const [{ helper }] = await own("SELECT to_regproc('public.memory_origin_precedes_turn_v1') IS NOT NULL AS helper");
    if (!helper) throw new Error('aea: 0223 helper missing');
    state = { schema: 'CTKL01_AEA_STATE_V1', database: `127.0.0.1:55561/${DB}`, md5_0223: md5, scenarios: [] as ScenarioState[] };
    for (const sc of SCENARIOS) {
      const user = randomUUID(); const session = randomUUID();
      await own('INSERT INTO auth.users(id) VALUES ($1)', [user]);
      await own("INSERT INTO public.conversation_sessions (id, user_id, status, channel) VALUES ($1, $2, 'ACTIVE', 'TEXT')", [session, user]);
      const e1 = await writtenTurn(user, session, sc.t1, sc.r1); await establish(e1);
      // BACKLOG: the negation is written and established BEFORE the intention's capture runs.
      const e2 = await writtenTurn(user, session, sc.t2, sc.r2); await establish(e2);
      const early = await repository.readiness(user, session, e2.userTurn);
      if (early.frontier !== 'ESTABLISHED' || early.pendingPredecessorTurnId !== e1.userTurn) throw new Error(`aea ${sc.lang}: 0220 readiness did not hold turn 2 behind turn 1`);
      state.scenarios.push({ lang: sc.lang, user, session, turns: [e1, e2], executions: {}, plans: {},
        evidence: { backlog: { turn2ReadinessBeforeTurn1Capture: early, turn2ExistsBeforeTurn1Capture: true } } });
    }
  } else {
    state = readJson(STATE);
    if (!existsSync(appliedOf(1))) throw new Error('aea: apply 1 has not run');
  }
  const requests: Json[] = [];
  for (const sc of state.scenarios as ScenarioState[]) {
    const e = sc.turns[phase - 1];
    const ready = await repository.readiness(sc.user, sc.session, e.userTurn);
    if (ready.frontier !== 'ESTABLISHED' || ready.pendingPredecessorTurnId !== null) throw new Error(`aea ${sc.lang}: turn ${phase} is not ready (${JSON.stringify(ready)})`);
    const execution = await repository.acquire({ id: randomUUID(), eventId: e.eventId, userId: sc.user, sessionId: sc.session, sourceTurnId: e.userTurn, eventVersion: '2.0', processingPath: 'FAST', safetyDisposition: 'ALLOW' });
    const context = await contextOf(e.userTurn);
    const plan = await enrichmentPlan(context, e.content);
    if (!plan) throw new Error(`aea ${sc.lang}: prepare found nothing to capture for turn ${phase}`);
    if (!await repository.claim(execution.id, KEY, execution.attempt_count)) throw new Error(`aea ${sc.lang}: the capture claim was refused`);
    const request = await requestOf(plan);
    sc.executions[String(phase)] = execution.id;
    sc.plans[String(phase)] = JSON.parse(JSON.stringify(plan));
    const turnRows = iso(await own('SELECT id, created_at FROM public.conversation_turns WHERE user_id = $1 AND role = $2 ORDER BY created_at', [sc.user, 'USER']));
    const memories = iso(await memoriesOf(sc.user));
    sc.evidence[`assemble${phase}`] = { readiness: ready, executionId: execution.id, attempt: execution.attempt_count, planMessage: plan.message,
      known: plan.known.map((k) => ({ handle: k.handle, memoryId: k.memoryId, type: k.type, content: k.content, subject: k.subject, temporal: k.temporal, ended: k.ended })),
      recentTurns: plan.recentTurns.length, userTurns: turnRows, memoriesBeforeCapture: memories };
    if (phase === 2) {
      const m1 = (readJson(appliedOf(1)).scenarios.find((x: Json) => x.lang === sc.lang)?.createdMemoryIds ?? []) as string[];
      sc.evidence.assemble2.turn1MemoryIds = m1;
      sc.evidence.assemble2.turn1MemoryOffered = m1.length > 0 && m1.every((id) => plan.known.some((k) => k.memoryId === id));
    }
    requests.push({ id: `${sc.lang}-T${phase}`, lang: sc.lang, phase, turnText: e.content, request });
    log(`${sc.lang} turn ${phase}: execution ${execution.id.slice(0, 8)} claimed; known ${plan.known.length}; recent turns ${plan.recentTurns.length}`);
  }
  writeFileSync(STATE, JSON.stringify(state, null, 1));
  const file = { schema: 'CTKL01_AEA_REQUESTS_V1', phase, generatedAt: new Date().toISOString(), database: state.database,
    note: 'SYNTHETIC text only. Each request is the exact PERSONAL_UNDERSTANDING_CAPTURE v3 provider request the production propose() builds.', requests };
  writeFileSync(REQUESTS, JSON.stringify(file, null, 1));
  log(`wrote ${requests.length} phase-${phase} requests to ${REQUESTS}`);
}
const enrichmentPlan = (context: BackgroundIntelligenceExecutionContext, content: string) => new PersonalUnderstandingCaptureService(enrichment, { captureV3: async () => { throw sentinel; } }).prepare(context, content);

/** The recorded Luna answer as the provider: the request must be the one sent; a recorded failure is thrown as recorded. */
function replay(row: Json, sentSha: string): PersonalUnderstandingCaptureProviderV3 {
  return { captureV3: async (request) => {
    if (sha256(JSON.stringify(request)) !== sentSha) throw new Error('aea: propose rebuilt a different request than the one sent');
    if (row.outcome === 'RESULT') return row.output;
    throw new PersonalUnderstandingCaptureProviderError((row.failureCode ?? 'PROVIDER_ERROR') as PersonalUnderstandingCaptureErrorCode);
  } };
}
const operationsOn = (command: Json, id: string) => ({
  ended: command.ended.includes(id), reaffirmed: command.reaffirmed.includes(id), forget: command.forget.includes(id),
  corrected: command.corrections.some((c: Json) => c.targetMemoryId === id), confirmed: (command.confirmed ?? []).includes(id),
});
const commandSummary = (command: Json) => ({ items: command.items.map((i: Json) => ({ memoryId: i.memoryId, type: i.type, content: i.content, temporal: i.temporal, subject: i.subject })),
  reaffirmed: command.reaffirmed, ended: command.ended, forget: command.forget, corrections: command.corrections.map((c: Json) => ({ target: c.targetMemoryId, newId: c.memoryId, content: c.content })),
  confirmed: command.confirmed ?? [], audit: command.audit });

async function apply(phase: number) {
  const state = readJson(STATE);
  const requestsRaw = readFileSync(REQUESTS, 'utf8');
  const requests = JSON.parse(requestsRaw);
  if (requests.phase !== phase) throw new Error(`aea: ${REQUESTS} is phase ${requests.phase}, not ${phase}`);
  const results = readJson(resultsOf(phase));
  if (results.schema !== 'CTKL01_AEA_RESULTS_V1' || results.phase !== phase || results.requestsSha256 !== sha256(requestsRaw)) throw new Error('aea: the results do not belong to these requests');
  if (existsSync(appliedOf(phase))) throw new Error(`aea: phase ${phase} was already applied`);
  const out: Json[] = [];
  for (const sc of state.scenarios as ScenarioState[]) {
    const id = `${sc.lang}-T${phase}`;
    const sent = requests.requests.find((r: Json) => r.id === id);
    const row = results.rows.find((r: Json) => r.id === id);
    if (!sent || !row) throw new Error(`aea: ${id} has no request or result`);
    const executionId = sc.executions[String(phase)];
    const plan = sc.plans[String(phase)];
    // CTKL-01 C-16 (0224): every post-response command carries the owner's attempt (the fence epoch) recorded at acquire.
    const attempt: number = sc.evidence[`assemble${phase}`].attempt;
    const command = await new PersonalUnderstandingCaptureService(enrichment, replay(row, sha256(JSON.stringify(sent.request)))).propose(plan);
    const entry: Json = { lang: sc.lang, phase, executionId, lunaOutcome: row.outcome, lunaFailure: row.failureCode ?? null, verifiedCommand: commandSummary(command) };
    const before = iso(await memoriesOf(sc.user));
    if (phase === 2) {
      const m1: string[] = sc.evidence.assemble2.turn1MemoryIds ?? [];
      entry.turn1MemoryIds = m1;
      entry.operationsOnTurn1Memory = Object.fromEntries(m1.map((m) => [m, operationsOn(command, m)]));
      entry.negativeControl = await negativeControl(sc, executionId, attempt, command, m1, state.md5_0223);
    }
    const answer = await repository.completeUnderstandingCapture(executionId, command, attempt);
    const effect = await effectOf(executionId);
    const finished = await repository.finish(executionId, 'COMPLETED', 'COMPLETED', 'DONE', attempt);
    const after = iso(await memoriesOf(sc.user));
    entry.under0223 = { answer, effect, finished, memoriesBefore: before, memoriesAfter: after };
    entry.createdMemoryIds = after.filter((m: Json) => !before.some((b: Json) => b.id === m.id)).map((m: Json) => m.id);
    out.push(entry);
    log(`${sc.lang} turn ${phase}: ${answer} ${effect?.result_code} ${JSON.stringify(effect?.result_payload)}`);
  }
  writeFileSync(appliedOf(phase), JSON.stringify({ schema: 'CTKL01_AEA_APPLIED_V1', phase, appliedAt: new Date().toISOString(), scenarios: out, dbErrors }, null, 1));
  if (phase === 2) {
    const check = { schema: 'CTKL01_AEA_CHECK_V1', note: 'SYNTHETIC text only: the bounded real-Luna check of 0223 (capture source order).', state: { database: state.database, md5_0223: state.md5_0223, md5_0186: MD5_0186 },
      evidence: state.scenarios.map((s: ScenarioState) => ({ lang: s.lang, turns: s.turns.map((t: Json) => ({ userTurn: t.userTurn, content: t.content, reply: t.reply })), evidence: s.evidence })),
      requests1: null as Json, results1: readJson(resultsOf(1)), applied1: readJson(appliedOf(1)), requests2: requests, results2: results, applied2: readJson(appliedOf(2)) };
    if (existsSync(join(DIR, 'aea-requests-1.json'))) check.requests1 = readJson(join(DIR, 'aea-requests-1.json'));
    writeFileSync(join(DIR, 'aea-check.json'), JSON.stringify(check, null, 1));
    log(`wrote ${join(DIR, 'aea-check.json')}`);
  }
  if (phase === 1) writeFileSync(join(DIR, 'aea-requests-1.json'), requestsRaw); // kept for the check file (phase 2 overwrites aea-requests.json)
  if (dbErrors.length) log(`database errors seen through the stand-in: ${dbErrors.length} (in the applied file)`);
}

/**
 * NEGATIVE CONTROL (no extra spend): ONE transaction, 0186's capture v4 and known-Memories v2 bodies re-installed (md5 of
 * prosrc = 0223's pre-guard values), the SAME verified command completed through the same repository call, the outcome
 * read, rolled back; then 0223's bodies verified back by md5 and the capture effect verified CLAIMED again.
 */
async function negativeControl(sc: ScenarioState, executionId: string, attempt: number, command: Json, m1: string[], md5_0223: Json) {
  const e2 = sc.turns[1];
  await client.query('BEGIN');
  txMode = 'savepoint';
  let observed: Json;
  try {
    await client.query(statement0186('CREATE OR REPLACE FUNCTION public.complete_post_response_personal_capture_v4('));
    await client.query(statement0186('CREATE OR REPLACE FUNCTION public.background_known_memories_v2('));
    const installed = { capture: await md5Of(CAPTURE_SIG), known: await md5Of(KNOWN_SIG) };
    if (installed.capture !== MD5_0186.capture || installed.known !== MD5_0186.known) throw new Error('aea: the re-installed bodies are not 0186\'s');
    const knownPre = (await asService('SELECT memory_id FROM public.background_known_memories_v2($1, 40)', [e2.userTurn])).map((r) => r.memory_id);
    const before = iso(await memoriesOf(sc.user));
    const answer = await repository.completeUnderstandingCapture(executionId, command, attempt);
    const effect = await effectOf(executionId);
    const after = iso(await memoriesOf(sc.user));
    observed = { installedMd5: installed, knownOfferedPre0223: knownPre, turn1MemoryOfferedPre0223: m1.length > 0 && m1.every((m) => knownPre.includes(m)), answer, effect, memoriesBefore: before, memoriesAfter: after,
      turn1MemoryUnchanged: m1.every((m) => JSON.stringify(before.find((x: Json) => x.id === m)) === JSON.stringify(after.find((x: Json) => x.id === m))) };
  } finally {
    await client.query('ROLLBACK');
    txMode = 'committed';
  }
  const restored = { capture: await md5Of(CAPTURE_SIG), known: await md5Of(KNOWN_SIG) };
  const effectAfterRollback = await effectOf(executionId);
  const restoredOk = restored.capture === md5_0223.capture && restored.known === md5_0223.known;
  if (!restoredOk) throw new Error('aea: 0223 bodies are NOT back after the rollback');
  if (effectAfterRollback?.state !== 'CLAIMED') throw new Error('aea: the capture effect is not CLAIMED after the rollback');
  log(`${sc.lang} negative control (0186 bodies): ${observed.answer} ${observed.effect?.result_code} ${JSON.stringify(observed.effect?.result_payload)}; turn-1 Memory unchanged ${observed.turn1MemoryUnchanged}; restored md5 ok`);
  return { ...observed, restoredMd5: restored, restoredIs0223: restoredOk, effectAfterRollback };
}

async function main() {
  await client.connect();
  await client.query("SET statement_timeout = '60s'");
  if (STEP === 'assemble') await assemble(PHASE); else await apply(PHASE);
  await client.end();
}
main().catch(async (error) => {
  console.error(`[ctkl-01 aea] FAILED: ${error?.message ?? error}`, error?.detail ?? '', error?.where ?? '');
  if (dbErrors.length) console.error(`[ctkl-01 aea] database errors through the stand-in:\n  ${dbErrors.join('\n  ')}`);
  try { await client.end(); } catch { /* closed */ }
  process.exitCode = 1;
});
