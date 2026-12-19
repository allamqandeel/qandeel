/**
 * CALL-ATTR-01 (T-2, 2026-11-27) — the call path's provider work through the REAL production composition, the REAL
 * AI-COST-01 accounting boundary and the REAL 0170 ledger commands, over a REAL local PostgreSQL carrying every migration.
 *
 * REAL, as shipped:
 *   - `productionLiveCallAttention` (its evaluator behind `createStructuredBrain('LIVE_ATTENTION', ..., 'LIVE_ATTENTION_EVALUATION')`),
 *     0204's writer and readers, 0191's shared background permits;
 *   - a `CallAnalysisWorker` composed as `CallAnalysisWorkerHost` composes it, over 0191's queue, and the
 *     `ConversationSemanticEstablishmentService` with ConversationModule's four production bindings (each the selected
 *     provider's adapter behind its cost-ledger decorator and the foreground guard), taken from the module's own provider metadata;
 *   - `productionAiProviderCallAccounting()` -> `SupabaseAiProviderCallLedger` -> `SupabaseServiceRoleApiService`, whose
 *     every request goes to SUPABASE_URL: in the CI PostgREST loop (POSTGREST_URL and POSTGREST_JWT_SECRET set) the real
 *     PostgREST engine of that line, over the WIRE; otherwise a loopback pg shim calling the same functions as
 *     service_role, with PostgREST's error identity (42501 -> HTTP 403).
 * Replaced, and only this: the providers' network transport. `fetch` to api.openai.com answers a deterministic Responses
 * answer with reported usage, and `fetch` to api.deepseek.com is counted and refused, and must never be reached;
 * nothing reaches a real provider. No paid API, no person, no voice: random UUIDs, fixed synthetic Arabic sentences.
 *
 * RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 Stage 2 (the Product Owner's Final Integration Correction, 2026-12-19,
 * Option 2; a declared re-anchor to Stage 1's B-3 / DEC-18, migration 0257): every cognitive-analysis call asks the consent
 * in force for its provider first. With no consent text installed (the CI database) the transition covers OPENAI only, so
 * the DeepSeek composition this proof used is now refused before any request. The attribution scenarios below run
 * unchanged over the covered provider, OpenAI, through its own adapter, accounted client and usage normaliser; DeepSeek's
 * refusal is proved first (D). No consent text is installed, nothing about coverage is changed, no check is bypassed.
 *
 *   D0  the consent in force covers OPENAI and not DEEPSEEK (0257, as found);
 *   D1  a live-attention and a call-analysis (segmentation) brain selected as DeepSeek are refused NOT_COVERED by the
 *       consent binding, attributed to a real person and Session: no DeepSeek request, no ledger row, no 0170 call;
 *   D2  the production live-attention lane composed under DeepSeek records its evaluation PROVIDER_FAILED with no usage:
 *       nothing sent, nothing charged;
 *   A1  (OpenAI, covered) a provisional evaluation is admitted under the call connection's payer and Session with NO source turn, settled
 *       with the reported usage, and recorded by 0204;
 *   A2  a reconnect (connection epoch 2) is attributed by its own channel exactly as the first connection;
 *   A3  two people's calls evaluated concurrently are each charged to their own payer and Session only;
 *   A4  a Session that is not the payer's is refused by 0170 (42501) before any provider request;
 *   B1  a committed call half is admitted under the durable claim's payer, Session and own committed turn, and settled;
 *   B2  the same item, recovered by ANOTHER worker instance, is attributed exactly as its first attempt for every layer
 *       that still owed an answer, numbered as the turn's second attempt and settled; the answer the first attempt
 *       already has (RECOVERY-01 Task 10's retry replay: the successful segmentation) is NOT asked or charged again;
 *   B3  the boundary refuses (42501) a turn that is not the payer's in that Session, before any provider request, and
 *       neither person's ledger changes;
 *   T1  every voice capability row is restored exactly, and the capability events the proof wrote are gone;
 *   T2  every base table's row count is exactly as before the proof (no fixture residue, the ledger's usage included);
 *   T3  no fixture human, call or ledger row remains.
 * The invalid-identity case (an identity that is not a UUID opens no scope) refuses before the ledger is reached, so it
 * needs no database: the T-1 composition spec proves it.
 *
 * It refuses anything but a loopback database and changes the database it is given while it runs (the PERSONAL_LIVE_CALL
 * gate; its synthetic fixtures). The teardown restores it under replica mode, whether or not the proof failed, and a
 * teardown failure fails the run: in API CI the later PostgREST lines' proofs share this database (CALL-ATTR-01 CI R1:
 * the S8B-02 CP2 proof's V01 asserts every voice capability DISABLED). Run it only on a disposable local clone or the CI
 * job's own database, never alongside another proof.
 *
 *   DATABASE_URL=postgres://postgres:postgres@127.0.0.1:55470/call_attr_t2 \
 *     node node_modules/ts-node/dist/bin.js --project apps/api/tsconfig.scripts.json apps/api/scripts/call-attr-01-attribution-proof.ts
 */
import 'reflect-metadata';
import { strict as assert } from 'node:assert';
import { createHmac, randomUUID } from 'node:crypto';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { runWithAiUsageAttribution } from '../src/ai-usage/ai-usage-attribution';
import { productionAiProviderCallAccounting } from '../src/ai-usage/production-ai-provider-call-accounting';
import { ConversationModule, callAnalysisChainTimeouts } from '../src/conversation/conversation.module';
import { LiveCallReplyService } from '../src/conversation/live-call-reply.service';
import { SafetyResponseGateService } from '../src/conversation/safety-response-gate.service';
import type { SupabaseDataApiService } from '../src/conversation/supabase-data-api.service';
import { SupabaseServiceRoleApiService } from '../src/conversation/supabase-service-role-api.service';
import { DatabaseBackgroundPermitGate } from '../src/live-analysis/background-permits';
import { CallAnalysisRepository } from '../src/live-analysis/call-analysis.repository';
import { CALL_ANALYSIS_POLICY, CallAnalysisWorker, callAnalysisClaimBoundMs, callAnalysisStart } from '../src/live-analysis/call-analysis.worker';
import { CallAttentionRepository } from '../src/live-attention/call-attention.repository';
import { productionLiveCallAttention, signallingAttentionSettlement } from '../src/live-attention/live-attention.provider';
import { ConversationSemanticEstablishmentService } from '../src/live-focus/conversation-semantic-establishment.service';
import { ConversationSemanticRuntimeRepository } from '../src/live-focus/conversation-semantic-runtime.repository';
import { loadBrainRoleConfig } from '../src/model-router/brain-provider';
import { CognitiveProviderNotCoveredError, isCognitiveProviderNotCovered } from '../src/model-router/cognitive-provider-binding';
import { createStructuredBrain } from '../src/model-router/structured-brain.factory';
import { LiveCallConversationBinding } from '../src/voice/call-turn/live-call-conversation.port';
import { LiveCallAnalysisSignal } from '../src/voice/call-turn/live-call-analysis.signal';
import type { LiveCallAttentionChannel } from '../src/voice/call-turn/live-call-attention.port';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { Pool } = require('pg') as { Pool: new (config: { connectionString: string; max: number }) => PgPool };
interface PgClient { query(text: string, values?: unknown[]): Promise<{ rows: Array<Record<string, unknown>>; rowCount: number | null }>; release(): void }
interface PgPool { connect(): Promise<PgClient>; query(text: string, values?: unknown[]): Promise<{ rows: Array<Record<string, unknown>> }>; end(): Promise<void> }

// RE-ANCHORED by RECOVERY-01 Task 11 (migration 0234): the current recording consent is VOICE_RECORDING_V4 (V3 is history).
// RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 G2 Closure (migration 0261, 2026-12-15): the current recording consent is VOICE_RECORDING_V5 (V4 is history).
// RE-ANCHORED by ANDEEL FULL IDENTITY MIGRATION-01 (migration 0280, 2026-12-19, the Product Owner's D-1; declared): the current
// recording consent is VOICE_RECORDING_V6, V5 with the brand rule alone applied (V5 is history; a V5 grant is asked again).
const VOICE_CONSENT_CURRENT = 'VOICE_RECORDING_V6';
const USER_TEXT = 'أنا وصاحبي بنفكر نفتح كافيه صغير.';
const REPLY_TEXT = 'فكرة حلوة، احكيلي أكتر.';
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function loopbackUrl(): string {
  const url = process.env.DATABASE_URL ?? '';
  let host = '';
  try { host = new URL(url).hostname; } catch { host = ''; }
  if (!['127.0.0.1', 'localhost', '::1', '[::1]'].includes(host)) throw new Error('CALL_ATTR_01_PROOF_REFUSED: DATABASE_URL must name a loopback throwaway database');
  return url;
}

const POSTGREST_URL = process.env.POSTGREST_URL?.replace(/\/$/u, '');
const POSTGREST_SECRET = process.env.POSTGREST_JWT_SECRET;
const WIRE = Boolean(POSTGREST_URL && POSTGREST_SECRET);

function signedJwt(claims: Record<string, unknown>): string {
  const b64 = (value: string) => Buffer.from(value).toString('base64url');
  const unsigned = `${b64(JSON.stringify({ alg: 'HS256', typ: 'JWT' }))}.${b64(JSON.stringify({ ...claims, exp: Math.floor(Date.now() / 1000) + 1800 }))}`;
  return `${unsigned}.${createHmac('sha256', POSTGREST_SECRET!).update(unsigned).digest('base64url')}`;
}

// RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 Stage 2 (the Product Owner's Final Integration Correction, 2026-12-19; the
// S8B-05 CP3 / INTEL-04 shim correction of 5385ef11): PostgREST answers a function returning one base, domain or enum value
// with that value itself, not with a row array. DEC-18's coverage reader (0257) requires a boolean, so a shim answering rows
// made every coverage question COVERAGE_UNAVAILABLE. The shim now answers as PostgREST does; the wire mode is unchanged.
const SCALAR_RPC = new Map<string, boolean>();
async function scalarRpc(client: PgClient, name: string): Promise<boolean> {
  const known = SCALAR_RPC.get(name);
  if (known !== undefined) return known;
  const rows = (await client.query(`SELECT bool_and(NOT p.proretset AND t.typtype IN ('b', 'd', 'e')) AS scalar FROM pg_catalog.pg_proc p
    JOIN pg_catalog.pg_type t ON t.oid = p.prorettype WHERE p.pronamespace = 'public'::regnamespace AND p.proname = $1`, [name])).rows;
  const scalar = rows[0]?.scalar === true;
  SCALAR_RPC.set(name, scalar);
  return scalar;
}

/** A function as service_role, with JSON values (the shim's half of PostgREST): rows (a scalar's value), or PostgREST's error identity. */
async function asServiceRole(pool: PgPool, name: string, body: Record<string, unknown>): Promise<{ status: number; body: unknown }> {
  if (!/^[a-z0-9_]+$/u.test(name)) return { status: 404, body: { code: 'PGRST202', message: 'unknown function' } };
  const entries = Object.entries(body);
  const args = entries.map(([key], i) => `${key} => $${i + 1}`).join(', ');
  const values = entries.map(([, v]) => (Array.isArray(v) && v.length > 0 && v.every((e) => typeof e === 'string')) ? v
    : (v !== null && typeof v === 'object') ? JSON.stringify(v) : v);
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('SET LOCAL ROLE service_role');
    const result = await client.query(`SELECT * FROM public.${name}(${args})`, values);
    const scalar = await scalarRpc(client, name);
    await client.query('COMMIT');
    return { status: 200, body: scalar ? (result.rows[0] as Record<string, unknown> | undefined)?.[name] ?? null : result.rows };
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined);
    const e = error as { code?: string; message?: string };
    // PostgREST's mapping for the classes met here: insufficient privilege 403, a constraint 409, anything else 400.
    const status = e.code === '42501' ? 403 : e.code?.startsWith('23') ? 409 : 400;
    return { status, body: { code: e.code, message: e.message, details: null, hint: null } };
  } finally {
    client.release();
  }
}

/** Every refusal the database answered at the gateway: the function, the HTTP status and the SQLSTATE (never content). */
const refusals: Array<{ readonly rpc: string; readonly status: number; readonly code: string | null }> = [];
const noteRefusal = (url: string, status: number, body: Buffer | string): void => {
  if (status < 400) return;
  let code: string | null = null;
  try { code = (JSON.parse(String(body)) as { code?: string }).code ?? null; } catch { code = null; }
  refusals.push({ rpc: /\/rpc\/([a-z0-9_]+)$/u.exec(url)?.[1] ?? url, status, code });
};

/** The Supabase gateway's shape at SUPABASE_URL: `/rest/v1/*` to the PostgREST engine (WIRE) or to the pg shim. */
function startRestGateway(pool: PgPool): Promise<Server> {
  const server = createServer((request, response) => {
    void (async () => {
      try {
        if (!request.url?.startsWith('/rest/v1/')) return void response.writeHead(404).end();
        const chunks: Buffer[] = [];
        for await (const chunk of request) chunks.push(chunk as Buffer);
        if (WIRE) {
          const headers = Object.fromEntries(Object.entries(request.headers)
            .filter(([n]) => !['host', 'apikey', 'content-length', 'connection', 'transfer-encoding', 'keep-alive'].includes(n))) as Record<string, string>;
          const upstream = await fetch(`${POSTGREST_URL}${request.url.slice('/rest/v1'.length)}`, { method: request.method, headers, body: chunks.length ? Buffer.concat(chunks) : undefined });
          const bytes = Buffer.from(await upstream.arrayBuffer());
          noteRefusal(request.url, upstream.status, bytes);
          response.writeHead(upstream.status, { 'content-type': upstream.headers.get('content-type') ?? 'application/json' });
          return void response.end(bytes);
        }
        const name = /^\/rest\/v1\/rpc\/([a-z0-9_]+)$/u.exec(request.url)?.[1];
        if (!name || request.method !== 'POST') return void response.writeHead(404).end();
        const answer = await asServiceRole(pool, name, JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}') as Record<string, unknown>);
        const text = JSON.stringify(answer.body);
        noteRefusal(request.url, answer.status, text);
        response.writeHead(answer.status, { 'content-type': 'application/json' });
        response.end(text);
      } catch {
        response.writeHead(502).end();
      }
    })();
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(server)));
}

// ------------------------------------------------------------------------------------------------ the providers' transport
/**
 * The one replaced transport: OpenAI (the covered provider) answers here, deterministically, with reported usage; every
 * request addressed to DeepSeek is counted in `uncovered` (DEC-18: it must stay empty). Nothing else is touched.
 */
class ProviderTransport {
  readonly requests: { readonly system: string; readonly data: string }[] = [];
  readonly uncovered: string[] = [];
  hold: Promise<void> | null = null;
  private readonly original = globalThis.fetch;

  install(): void {
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input instanceof Request ? input.url : input);
      if (url.startsWith('https://api.openai.com/')) return this.answer(JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>);
      if (url.startsWith('https://api.deepseek.com')) {
        this.uncovered.push(url);
        throw new Error('CALL_ATTR_01_PROOF: a request reached the uncovered provider (DeepSeek)');
      }
      const host = new URL(url).hostname;
      if (!['127.0.0.1', 'localhost', '::1', '[::1]'].includes(host)) throw new Error(`CALL_ATTR_01_PROOF: a non-loopback request was attempted (${host})`);
      return this.original(input, init);
    }) as typeof fetch;
  }

  restore(): void {
    globalThis.fetch = this.original;
  }

  private async answer(body: Record<string, unknown>): Promise<Response> {
    // The Responses request: the role's instructions, its one input item (the untrusted-data envelope) and its strict schema.
    // The schema is read with the instructions so a role is recognised by the fields it asks for, whichever carries them.
    const format = (body.text as { format?: { schema?: unknown } } | undefined)?.format;
    const system = `${String(body.instructions ?? '')}\n${JSON.stringify(format?.schema ?? null)}`;
    const data = String((body.input as Array<{ content?: unknown }> | undefined)?.[0]?.content ?? '');
    this.requests.push({ system, data });
    if (this.hold) await this.hold;
    // Attention: no development. Segmentation: the turn as one whole unit. The next layers: the provider reports a failed
    // response (OpenAI's `status: failed`; DeepSeek's `insufficient_system_resource` before DEC-18), which its adapter
    // reads as an outage AFTER the accounted attempt settled with its usage (the item is then a counted retry: B2 recovers it).
    // INTEL-RECOVERY-01 (R-1/R-2): an UNUSABLE answer (the empty object this proof answered before) is no longer a
    // refusal of the unit - it is asked once more, then recorded as UNCERTAIN, and the item completes. An outage is
    // still the caller's to retry, so the counted retry this proof attributes is now a truthful outage.
    let content: string | null = null;
    if (system.includes('"developments"')) content = JSON.stringify({ developments: [], contextCarry: null });
    else if (system.includes('"units"') && data.includes(USER_TEXT)) content = JSON.stringify({ units: [{ text: USER_TEXT, occurrence: 1 }] });
    // The usage identifies the request it settles: 111 input tokens, or 222 for the text marked "marker-two".
    const prompt = data.includes('marker-two') ? 222 : 111;
    return new Response(JSON.stringify({
      id: 'resp_call_attr_01', object: 'response', created_at: 0, model: String(body.model ?? ''),
      status: content === null ? 'failed' : 'completed',
      error: content === null ? { code: 'server_error', message: 'synthetic outage' } : null,
      output: content === null ? [] : [{ type: 'message', id: 'msg_call_attr_01', status: 'completed', role: 'assistant',
        content: [{ type: 'output_text', text: content, annotations: [] }] }],
      usage: { input_tokens: prompt, input_tokens_details: { cached_tokens: 100, cache_write_tokens: 0 }, output_tokens: 7,
        output_tokens_details: { reasoning_tokens: 0 }, total_tokens: prompt + 7 },
    }), { status: 200, headers: { 'content-type': 'application/json' } });
  }
}

// How the fake provider's answer settles under F-5: segmentation completes, every later layer reports a failed response.
function settledAs(row: { family: string }): string {
  return row.family === 'CU_SEGMENTATION' ? 'SUCCEEDED_USAGE_REPORTED' : 'FAILED_USAGE_REPORTED';
}

const checks: string[] = [];
function check(name: string, ok: boolean, detail: unknown = ''): void {
  const text = typeof detail === 'string' ? detail : JSON.stringify(detail);
  const line = `${ok ? 'PASS' : 'FAIL'}  ${name}${text ? ` (${text})` : ''}`;
  checks.push(line);
  process.stdout.write(`  ${line}\n`);
}

type Rows = (text: string, values?: unknown[]) => Promise<Array<Record<string, unknown>>>;

/** Every base table's row count: the witness that the teardown left the shared CI database exactly as it found it. */
async function tableCounts(sql: Rows): Promise<Record<string, number>> {
  const tables = await sql(`SELECT table_schema AS s, table_name AS t FROM information_schema.tables WHERE table_type = 'BASE TABLE'
    AND table_schema NOT IN ('pg_catalog', 'information_schema') ORDER BY 1, 2`);
  const counts: Record<string, number> = {};
  for (const { s, t } of tables) counts[`${String(s)}.${String(t)}`] = Number((await sql(`SELECT count(*) AS n FROM "${String(s)}"."${String(t)}"`))[0]!.n);
  return counts;
}

/**
 * Leaves the database as it was before the proof (the S8B-05 CP3 proof's teardown): every fixture human's rows under
 * replica mode, the ledger's usage and ratings (keyed by the provider call, so the user_id sweep never reaches them), and
 * every voice capability row exactly as read before the proof with the capability events the proof's own command wrote.
 * Nothing is swallowed: a failure rolls the whole removal back and is thrown.
 */
async function teardown(pool: PgPool, humans: string[], gates: Array<Record<string, unknown>>, lastEvent: number): Promise<void> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query("SET LOCAL session_replication_role = 'replica'");
    const recordings = 'SELECT id FROM voice_private.recordings WHERE user_id = ANY($1::uuid[])';
    await client.query(`DELETE FROM voice_private.recording_gaps WHERE recording_id IN (${recordings})`, [humans]);
    // A call's end seals its recording, which queues every never-uploaded segment's key for erasure (keyed on storage_key).
    await client.query(`DELETE FROM introduction_sharing_private.media_erasure_queue WHERE storage_key IN
      (SELECT o.storage_key FROM voice_private.recording_objects o WHERE o.recording_id IN (${recordings}))`, [humans]);
    await client.query(`DELETE FROM voice_private.recording_objects WHERE recording_id IN (${recordings})`, [humans]);
    await client.query('DELETE FROM public.runtime_event_outbox WHERE subject_user_id = ANY($1::uuid[])', [humans]);
    const providerCalls = 'SELECT id FROM public.ai_provider_calls WHERE user_id = ANY($1::uuid[])';
    await client.query(`DELETE FROM public.ai_provider_call_usage WHERE provider_call_id IN (${providerCalls})`, [humans]);
    await client.query(`DELETE FROM public.ai_cost_ratings WHERE provider_call_id IN (${providerCalls})`, [humans]);
    const owned = await client.query(`SELECT table_schema, table_name FROM information_schema.columns
      WHERE column_name = 'user_id' AND table_schema IN ('voice_private', 'public', 'private') AND table_name NOT IN ('users')
        AND table_name IN (SELECT table_name FROM information_schema.tables t WHERE t.table_schema = columns.table_schema AND t.table_type = 'BASE TABLE')`);
    for (const row of owned.rows) {
      await client.query(`DELETE FROM "${String(row.table_schema)}"."${String(row.table_name)}" WHERE user_id = ANY($1::uuid[])`, [humans]);
    }
    await client.query('DELETE FROM public.users WHERE id = ANY($1::uuid[])', [humans]);
    await client.query('DELETE FROM auth.users WHERE id = ANY($1::uuid[])', [humans]);
    // The capability events after the snapshot are this proof's own (the CI steps run one at a time); anything else is refused.
    const foreign = await client.query("SELECT id, decided_by FROM voice_private.voice_launch_capability_events WHERE id > $1 AND decided_by <> 'call-attr-01-proof'", [lastEvent]);
    if (foreign.rows.length > 0) throw new Error(`CALL_ATTR_01_TEARDOWN_REFUSED: capability events not written by this proof: ${JSON.stringify(foreign.rows)}`);
    await client.query('DELETE FROM voice_private.voice_launch_capability_events WHERE id > $1', [lastEvent]);
    for (const gate of gates) {
      const columns = Object.keys(gate).filter((key) => key !== 'capability_scope');
      const restored = await client.query(`UPDATE voice_private.voice_launch_capability_states SET ${columns.map((key, i) => `"${key}" = $${i + 2}`).join(', ')}
        WHERE capability_scope = $1`, [gate.capability_scope, ...columns.map((key) => gate[key])]);
      if (restored.rowCount !== 1) throw new Error(`CALL_ATTR_01_TEARDOWN_FAILED: the ${String(gate.capability_scope)} capability row was not restored`);
    }
    await client.query("SET LOCAL session_replication_role = 'origin'");
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}

async function main(): Promise<void> {
  const pool = new Pool({ connectionString: loopbackUrl(), max: 16 });
  const sql = async (text: string, values: unknown[] = []) => (await pool.query(text, values)).rows;
  const gateway = await startRestGateway(pool);
  process.env.SUPABASE_URL = `http://127.0.0.1:${(gateway.address() as AddressInfo).port}`;
  process.env.SUPABASE_SERVICE_ROLE_KEY = WIRE ? signedJwt({ role: 'service_role' }) : 'call-attr-01-synthetic-service-role';
  // Synthetic qualification only: the keys below are not credentials, and the providers' transport never leaves this process.
  // CROSS-TOPIC-KNOWLEDGE-LINKS-01: the brain is selected explicitly (no default). DEC-18: OpenAI, the provider the consent
  // in force covers, for the attribution scenarios; DeepSeek only in D, where it must be refused.
  process.env.MODEL_PROVIDER = 'openai';
  process.env.OPENAI_API_KEY = 'call-attr-01-synthetic-key';
  process.env.OPENAI_QUALIFICATION_MODE = 'SYNTHETIC_ONLY';
  process.env.DEEPSEEK_API_KEY = 'call-attr-01-synthetic-key';
  process.env.DEEPSEEK_QUALIFICATION_MODE = 'SYNTHETIC_ONLY';
  process.env.LIVE_CALL_PROVISIONAL_ATTENTION = 'ON';
  delete process.env.EMERGENCY_CALL_SPEND_USD;
  if (process.env.NODE_ENV === 'production') throw new Error('CALL_ATTR_01_PROOF_REFUSED: NODE_ENV=production');
  const provider = new ProviderTransport();
  provider.install();
  process.stdout.write(`CALL-ATTR-01 T-2 (transport: ${WIRE ? `PostgREST ${process.env.POSTGREST_VERSION ?? ''}`.trim() : 'pg shim as service_role'})\n`);

  const serverApi = new SupabaseServiceRoleApiService();
  const permits = new DatabaseBackgroundPermitGate(serverApi);
  const humans: string[] = [];
  const calls: string[] = [];
  // What the teardown restores and is checked against: every capability row, the last capability event, every table's count.
  const gatesBefore = await sql('SELECT * FROM voice_private.voice_launch_capability_states ORDER BY capability_scope');
  const lastEventBefore = Number((await sql('SELECT coalesce(max(id), 0) AS id FROM voice_private.voice_launch_capability_events'))[0]!.id);
  const countsBefore = await tableCounts(sql);
  const trackers: Array<{ close(): void }> = [];
  const workers: CallAnalysisWorker[] = [];

  /** The ledger's rows for a person, oldest first, with their usage (ids, identities and quantities; never content). */
  const ledgerOf = async (user: string) => (await sql(`SELECT c.id, c.user_id, c.session_id, c.source_turn_id, c.feature_family, c.attempt_number,
      c.call_state, c.usage_completeness,
      coalesce((SELECT jsonb_object_agg(u.usage_kind, u.quantity) FROM public.ai_provider_call_usage u WHERE u.provider_call_id = c.id), '{}'::jsonb) AS usage
    FROM public.ai_provider_calls c WHERE c.user_id = $1 ORDER BY c.started_at, c.id`, [user])).map((r) => ({
    user: String(r.user_id), session: r.session_id as string | null, turn: r.source_turn_id as string | null, family: String(r.feature_family),
    attempt: Number(r.attempt_number), state: String(r.call_state), completeness: r.usage_completeness as string | null,
    usage: Object.fromEntries(Object.entries(r.usage as Record<string, unknown>).map(([k, v]) => [k, Number(v)])),
  }));
  const waitFor = async (what: () => Promise<boolean>, label: string, timeoutMs = 60_000) => {
    const started = Date.now();
    while (Date.now() - started < timeoutMs) {
      if (await what()) return;
      await sleep(100);
    }
    throw new Error(`CALL_ATTR_01_PROOF_TIMEOUT ${label}`);
  };
  const person = async () => {
    const user = randomUUID();
    const session = randomUUID();
    humans.push(user);
    await sql('INSERT INTO auth.users(id) VALUES ($1)', [user]);
    await sql("INSERT INTO public.conversation_sessions (id, user_id, status, channel) VALUES ($1, $2, 'ACTIVE', 'TEXT')", [session, user]);
    return { user, session };
  };

  let failure: unknown = null;
  try {
    await sql("SELECT * FROM voice_private.set_voice_launch_capability_v1('PERSONAL_LIVE_CALL', 'ENABLED', 'SATISFIED', 'call-attr-01-proof', 'local synthetic proof')");

    /** An ACTIVE call with its recording (the fixture shape of the INTEL-LIVE-01 CP1 corpus proof). */
    const attentionCall = async (p: { user: string; session: string }) => {
      const call = randomUUID();
      const recording = randomUUID();
      calls.push(call);
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const t = String((await client.query('SELECT clock_timestamp()::text AS t')).rows[0]!.t);
        await client.query(`INSERT INTO voice_private.calls (id, user_id, session_id, client_instance_id, state, connection_epoch, created_at,
            connect_deadline, seat_lease_until)
          VALUES ($1, $2, $3, $1, 'CONNECTING', 1, $4::timestamptz - interval '1 second', clock_timestamp() + interval '15 seconds',
            clock_timestamp() + interval '20 seconds')`, [call, p.user, p.session, t]);
        await client.query("UPDATE voice_private.calls SET state = 'ACTIVE', started_at = $2::timestamptz WHERE id = $1", [call, t]);
        await client.query(`INSERT INTO voice_private.recordings (id, user_id, session_id, recording_kind, call_id, started_at, retention_expires_at,
            recording_state, sealed_by)
          VALUES ($1, $2, $3, 'LIVE_CALL', $4, $5::timestamptz, $5::timestamptz + interval '30 days', 'STORED', 'WRITER')`, [recording, p.user, p.session, call, t]);
        await client.query('COMMIT');
      } catch (error) {
        await client.query('ROLLBACK').catch(() => undefined);
        throw error;
      } finally {
        client.release();
      }
      return call;
    };
    const channel = (userId: string, sessionId: string, callId: string, epoch: number): LiveCallAttentionChannel => ({
      userId, sessionId, callId, epoch, latestCaptureMs: () => 10_000,
    });
    const evaluationsOf = async (call: string) => (await sql(`SELECT connection_epoch, outcome, prompt_tokens FROM voice_private.call_attention_evaluations
      WHERE call_id = $1 ORDER BY eval_seq`, [call])).map((r) => ({ epoch: Number(r.connection_epoch), outcome: String(r.outcome), prompt: r.prompt_tokens === null ? null : Number(r.prompt_tokens) }));


    // ======================================================================== D: the uncovered provider (DEC-18)
    process.stdout.write('D. an uncovered provider: DeepSeek is refused before any request (DEC-18, 0257)\n');
    const d = await person();
    const coveredFor = async (name: string) => (await sql('SELECT public.server_cognitive_provider_covered_v1($1, $2) AS c', [d.user, name]))[0]!.c;
    const coverage = { OPENAI: await coveredFor('OPENAI'), DEEPSEEK: await coveredFor('DEEPSEEK') };
    check('D0 the consent in force covers OPENAI and not DEEPSEEK (0257, no consent text installed)', coverage.OPENAI === true && coverage.DEEPSEEK === false, coverage);
    process.env.MODEL_PROVIDER = 'deepseek';
    const requestsBeforeD = provider.requests.length;
    const refusalsBeforeD = refusals.length;
    const refusedAs = async (role: 'LIVE_ATTENTION' | 'CU_SEGMENTATION', family: 'LIVE_ATTENTION_EVALUATION' | 'CU_SEGMENTATION') => {
      const roleConfig = loadBrainRoleConfig(process.env, role, { timeoutMs: 10_000, maxOutputTokens: 64 });
      const brain = createStructuredBrain(role, roleConfig, family, productionAiProviderCallAccounting());
      return runWithAiUsageAttribution({ userId: d.user, sessionId: d.session }, () => brain.complete(
        { instructions: '"units"', schema: { type: 'object' }, data: USER_TEXT, maxTokens: roleConfig.maxOutputTokens },
        { timeout: roleConfig.timeoutMs, maxRetries: 0, signal: new AbortController().signal },
      )).then(() => ({ provider: roleConfig.provider, outcome: 'ADMITTED', classified: false }), (error: unknown) => ({
        provider: roleConfig.provider, outcome: error instanceof CognitiveProviderNotCoveredError ? `${error.name} ${error.refusal}` : String((error as Error)?.name ?? error),
        classified: isCognitiveProviderNotCovered(error),
      }));
    };
    const d1 = [await refusedAs('LIVE_ATTENTION', 'LIVE_ATTENTION_EVALUATION'), await refusedAs('CU_SEGMENTATION', 'CU_SEGMENTATION')];
    check('D1 live attention and call analysis (segmentation) through DEEPSEEK are refused NOT_COVERED by the consent binding, attributed to the person',
      d1.every((r) => r.provider === 'DEEPSEEK' && r.outcome === 'CognitiveProviderNotCoveredError NOT_COVERED' && r.classified === true), d1);
    const dLane = productionLiveCallAttention(process.env, serverApi, permits)!;
    const dCall = await attentionCall(d);
    const dTracker = dLane.open(channel(d.user, d.session, dCall, 1));
    trackers.push(dTracker);
    dTracker.evidence('USER', USER_TEXT, 0, 2_000);
    await waitFor(async () => (await evaluationsOf(dCall)).length >= 1, 'D2 the refused evaluation\'s record');
    dTracker.close();
    const d2 = await evaluationsOf(dCall);
    check('D2 the production lane composed under DEEPSEEK records PROVIDER_FAILED with no usage (nothing sent, nothing charged)',
      d2.length >= 1 && d2.every((e) => e.outcome === 'PROVIDER_FAILED' && e.prompt === null), d2);
    const dLedger = await ledgerOf(d.user);
    check('D1/D2 no DeepSeek request, no provider request at all, no ledger row, no ledger command reached',
      provider.uncovered.length === 0 && provider.requests.length === requestsBeforeD && dLedger.length === 0 && refusals.length === refusalsBeforeD,
      { deepSeekRequests: provider.uncovered.length, providerRequests: provider.requests.length - requestsBeforeD, ledgerRows: dLedger.length, ledgerRefusals: refusals.length - refusalsBeforeD });
    process.env.MODEL_PROVIDER = 'openai';

    // ======================================================================== A: provisional attention (OpenAI, covered)
    const lane = productionLiveCallAttention(process.env, serverApi, permits)!;
    assert.ok(lane, 'the lane is ON');
    const open = (ch: LiveCallAttentionChannel) => {
      const tracker = lane.open(ch);
      trackers.push(tracker);
      return tracker;
    };
    process.stdout.write('A. provisional attention (the production lane)\n');
    const a = await person();
    const aCall = await attentionCall(a);
    const first = open(channel(a.user, a.session, aCall, 1));
    first.evidence('USER', USER_TEXT, 0, 2_000);
    await waitFor(async () => (await evaluationsOf(aCall)).length >= 1, 'A1 the evaluation record');
    const a1 = await ledgerOf(a.user);
    check('A1 admitted under the connection\'s payer and Session with NO source turn, family LIVE_ATTENTION_EVALUATION',
      a1.length === 1 && a1[0]!.session === a.session && a1[0]!.turn === null && a1[0]!.family === 'LIVE_ATTENTION_EVALUATION', a1.map(({ usage, ...r }) => ({ ...r, user: r.user === a.user })));
    const sorted = (usage: Record<string, number>) => JSON.stringify(Object.keys(usage).sort().map((k) => [k, usage[k]]));
    check('A1 settled once with the reported usage (uncached 11, cache read 100, cache write 0, output 7), COMPLETE',
      a1.length === 1 && a1[0]!.state === 'SUCCEEDED_USAGE_REPORTED' && a1[0]!.completeness === 'COMPLETE'
        && sorted(a1[0]!.usage) === sorted({ INPUT_TOKEN: 11, OUTPUT_TOKEN: 7, CACHE_READ_INPUT_TOKEN: 100, CACHE_WRITE_INPUT_TOKEN: 0 }), a1.map((r) => [r.state, r.completeness, r.usage]));
    const e1 = await evaluationsOf(aCall);
    check('A1 0204 recorded the evaluation (NONE, epoch 1, 111 prompt tokens)', JSON.stringify(e1) === JSON.stringify([{ epoch: 1, outcome: 'NONE', prompt: 111 }]), e1);

    await first.handover();
    await sql('UPDATE voice_private.calls SET connection_epoch = connection_epoch + 1 WHERE id = $1', [aCall]);
    const second = open(channel(a.user, a.session, aCall, 2));
    second.evidence('USER', `${USER_TEXT} تاني`, 2_000, 4_000);
    await waitFor(async () => (await evaluationsOf(aCall)).some((e) => e.epoch === 2 && e.outcome === 'NONE'), 'A2 the second connection\'s record');
    const a2 = await ledgerOf(a.user);
    check('A2 the reconnect\'s evaluation is attributed by its own channel exactly as the first (payer, Session, no turn), settled',
      a2.length === 2 && a2.every((r) => r.session === a.session && r.turn === null && r.family === 'LIVE_ATTENTION_EVALUATION' && r.state === 'SUCCEEDED_USAGE_REPORTED'),
      a2.map((r) => [r.session === a.session, r.turn, r.state]));
    second.close();

    const b = await person();
    const c = await person();
    const bCall = await attentionCall(b);
    const cCall = await attentionCall(c);
    let release!: () => void;
    provider.hold = new Promise<void>((resolve) => { release = resolve; });
    const before = provider.requests.length;
    const one = open(channel(b.user, b.session, bCall, 1));
    const two = open(channel(c.user, c.session, cCall, 1));
    one.evidence('USER', `${USER_TEXT} marker-one`, 0, 2_000);
    two.evidence('USER', `${USER_TEXT} marker-two`, 0, 2_000);
    await waitFor(async () => provider.requests.length - before === 2, 'A3 both provider requests in flight');
    release();
    provider.hold = null;
    await waitFor(async () => (await evaluationsOf(bCall)).length >= 1 && (await evaluationsOf(cCall)).length >= 1, 'A3 both records');
    const lb = await ledgerOf(b.user);
    const lc = await ledgerOf(c.user);
    const tokens = (r: { usage: Record<string, number> }) => (r.usage.INPUT_TOKEN ?? 0) + (r.usage.CACHE_READ_INPUT_TOKEN ?? 0);
    check('A3 two concurrent calls: each request charged to its own payer and Session only (111 the first person\'s, 222 the second\'s)',
      lb.length === 1 && lc.length === 1 && lb[0]!.session === b.session && lc[0]!.session === c.session && tokens(lb[0]!) === 111 && tokens(lc[0]!) === 222
        && lb[0]!.turn === null && lc[0]!.turn === null,
      { first: lb.map((r) => [r.session === b.session, tokens(r)]), second: lc.map((r) => [r.session === c.session, tokens(r)]) });
    one.close();
    two.close();

    const x = await person();
    const xCall = await attentionCall(x);
    const beforeRefusal = provider.requests.length;
    const refusalsBeforeA4 = refusals.length;
    const refused = open(channel(x.user, c.session, xCall, 1)); // a Session that is not the payer's
    refused.evidence('USER', USER_TEXT, 0, 2_000);
    await waitFor(async () => (await evaluationsOf(xCall)).length >= 1, 'A4 the refused evaluation\'s record');
    refused.close();
    const lx = await ledgerOf(x.user);
    const ex = await evaluationsOf(xCall);
    const a4 = refusals.slice(refusalsBeforeA4);
    check('A4 another person\'s Session is refused by 0170 (42501) before any provider request: no ledger row, no request, PROVIDER_FAILED recorded',
      a4.length >= 1 && a4.every((r) => r.rpc === 'begin_ai_provider_call_v1' && r.status === 403 && r.code === '42501')
        && lx.length === 0 && provider.requests.length === beforeRefusal && ex.length >= 1 && ex.every((e) => e.outcome === 'PROVIDER_FAILED'),
      { refusals: [...new Set(a4.map((r) => `${r.rpc} ${r.status} ${r.code}`))], ledgerRows: lx.length, providerRequests: provider.requests.length - beforeRefusal, outcomes: [...new Set(ex.map((e) => e.outcome))] });
    check('A4 nothing was charged to the Session\'s owner either', (await ledgerOf(c.user)).length === 1);
    // The fixture calls end here: an ACTIVE call holds a seat of the live call capacity B's real call needs.
    await sql(`UPDATE voice_private.calls SET state = 'ENDED', end_reason = 'USER_ENDED', ended_at = clock_timestamp(), grace_until = NULL,
      seat_lease_until = NULL WHERE id = ANY($1::uuid[]) AND state <> 'ENDED'`, [calls]);

    // ======================================================================== B: committed call analysis
    process.stdout.write(`B. committed call analysis (the production worker composition, start ${callAnalysisStart()})\n`);
    // ConversationModule's own factory over the four binding values it registers, read from its provider metadata.
    const semantic = (): ConversationSemanticEstablishmentService => {
      const providers = Reflect.getMetadata('providers', ConversationModule) as Array<{ provide?: unknown; useValue?: unknown; useFactory?: (...args: unknown[]) => unknown; inject?: unknown[] }>;
      const registered = (token: unknown): unknown => providers.find((entry) => entry.provide === token)!.useValue;
      const service = providers.find((entry) => entry.provide === ConversationSemanticEstablishmentService)!;
      const [, segmentation, focus, thread, continuity] = service.inject!;
      return service.useFactory!(new ConversationSemanticRuntimeRepository(serverApi), registered(segmentation), registered(focus), registered(thread),
        registered(continuity), permits) as ConversationSemanticEstablishmentService;
    };
    const endedCallSafety = new LiveCallReplyService(new LiveCallConversationBinding(), {} as SupabaseDataApiService, new SafetyResponseGateService(),
      {} as never, {} as never, {} as never, {} as never, null);
    const worker = () => {
      const instance = new CallAnalysisWorker({
        store: new CallAnalysisRepository(serverApi), semantic: semantic(), permits, safety: endedCallSafety, start: callAnalysisStart(), maxClaimHoldMs: callAnalysisClaimBoundMs(CALL_ANALYSIS_POLICY.permitWaitMs, callAnalysisChainTimeouts()),
        attentionSettlement: signallingAttentionSettlement(new CallAttentionRepository(serverApi), lane),
      });
      workers.push(instance);
      return instance;
    };
    const queueOf = async (session: string) => (await sql(`SELECT call_turn_index i, half, turn_id, queue_state s, attempt_count a
      FROM voice_private.call_analysis_queue WHERE session_id = $1 ORDER BY call_turn_index, CASE half WHEN 'EXCHANGE' THEN 0 WHEN 'USER' THEN 1 ELSE 2 END`, [session]))
      .map((r) => ({ item: `${r.i}:${r.half}`, turn: String(r.turn_id), state: String(r.s), attempts: Number(r.a) }));

    const p = await person();
    const asOwner = async (name: string, args: unknown[]) => (await sql(`SELECT * FROM public.${name}(${args.map((_, i) => `$${i + 1}`).join(', ')})`, args))[0]!;
    await asOwner('server_grant_voice_recording_consent_v1', [p.user, randomUUID(), VOICE_CONSENT_CURRENT]);
    const call = randomUUID();
    calls.push(call);
    assert.equal((await asOwner('server_begin_call_v1', [p.user, p.session, call, randomUUID()])).outcome, 'BEGUN');
    const activated = await asOwner('server_activate_call_v1', [p.user, call, 1]);
    assert.equal(activated.outcome, 'ACTIVE');
    const recording = String(activated.recording_id);
    assert.equal((await sql('SELECT * FROM public.server_add_call_segment_v2($1, $2, 1, $3, $4, $5, $6, 4096, 20)', [p.user, recording, 'USER', 0, 0, 1000]))[0]!.outcome, 'ADDED');
    const committed = (await sql("SELECT * FROM public.server_commit_live_call_turn_v1($1, $2, 1, $3, $4, 'SPEECH', $5, 'HIGH', $6, $7, $8, $9, $10)",
      [p.user, call, randomUUID(), randomUUID(), USER_TEXT, 0, 1000, [], randomUUID(), randomUUID()]))[0]!;
    assert.equal(committed.outcome, 'COMMITTED');
    const idx = Number(committed.call_turn_index);
    assert.equal((await asOwner('server_store_call_turn_safety_v1', [p.user, call, idx, 'ALLOW'])).outcome, 'STORED');
    assert.equal((await sql('SELECT * FROM public.server_register_call_reply_segment_v1($1, $2, 1, $3, 0, $4, 0, 400, $5)', [p.user, call, idx, REPLY_TEXT, []]))[0]!.outcome, 'REGISTERED');
    assert.equal((await sql("SELECT * FROM public.server_finish_call_reply_generation_v1($1, $2, 1, $3, 'COMPLETE', 400)", [p.user, call, idx]))[0]!.outcome, 'FINISHED');
    assert.equal((await sql('SELECT * FROM public.server_confirm_call_playout_v1($1, $2, 1, $3, 400, $4)', [p.user, call, idx, 0]))[0]!.outcome, 'ADVANCED');
    assert.equal((await sql('SELECT * FROM public.server_add_call_segment_v2($1, $2, 1, $3, $4, $5, $6, 4096, 20)', [p.user, recording, 'QANDEEL', 0, 0, 400]))[0]!.outcome, 'ADDED');
    assert.equal((await sql("SELECT * FROM public.server_close_live_call_exchange_v1($1, $2, 1, $3, 'PLAYED_OUT', $4, $5)", [p.user, call, idx, randomUUID(), randomUUID()]))[0]!.outcome, 'CLOSED');
    assert.equal((await asOwner('server_end_call_v1', [p.user, call, 1, 'USER_ENDED'])).outcome, 'ENDED');
    const userItem = (await queueOf(p.session)).find((i) => i.item === `${idx}:USER`)!;
    assert.ok(userItem, 'the USER half was queued');

    const signal = new LiveCallAnalysisSignal();
    const w1 = worker();
    signal.bind(w1);
    w1.start();
    signal.kick(p.session, 'TURN_COMMITTED');
    await waitFor(async () => (await queueOf(p.session)).some((i) => i.item === userItem.item && i.attempts === 1 && i.state !== 'CLAIMED'), 'B1 the first attempt settled');
    await w1.stop();
    signal.bind(null);
    const b1 = await ledgerOf(p.user);
    check('B1 every admitted attempt is the claim\'s payer and Session, its source turn the half\'s own committed turn',
      b1.length >= 2 && b1.every((r) => r.session === p.session && r.turn === userItem.turn && r.attempt === 1),
      b1.map((r) => [r.family, r.session === p.session, r.turn === userItem.turn, r.attempt]));
    check('B1 the chain was admitted past segmentation under the same scope', b1.some((r) => r.family === 'CU_SEGMENTATION') && b1.some((r) => r.family !== 'CU_SEGMENTATION'),
      [...new Set(b1.map((r) => r.family))]);
    // CTKL-01 F-5 (0217, settle v3): a returned answer is a success only when the provider said it completed, so the later
    // layer's out-of-resources answer settles FAILED_USAGE_REPORTED with its usage kept; segmentation (`stop`) succeeds.
    check('B1 every begun attempt settled once with the reported usage (nothing PENDING; the outage FAILED by F-5)',
      b1.every((r) => r.state === settledAs(r) && r.completeness === 'COMPLETE' && tokens(r) === 111), b1.map((r) => [r.family, r.state, r.completeness]));
    const afterFirst = (await queueOf(p.session)).find((i) => i.item === userItem.item)!;
    check('B1 the layer\'s outage is a counted retry of the item (RETRY_WAIT, attempt 1), never a lost or unattributed one',
      afterFirst.state === 'RETRY_WAIT' && afterFirst.attempts === 1, afterFirst);

    // Another worker instance recovers the same item when its retry falls due (the first instance is gone).
    // RE-ANCHORED by RECOVERY-01 Task 10 (retry-replay-brain-client.ts): a half retried because a provider attempt FAILED
    // no longer asks again for the answers it already has. Before Task 10 the recovery repeated the whole chain, so this
    // proof expected one new row per first-attempt row. Now the first attempt's SUCCEEDED answers (the segmentation) are
    // replayed in this process - no request, no ledger row - and only the layers that still owe an answer are attempted.
    // What CALL-ATTR-01 proves is unchanged and is checked on exactly those attempts: payer, Session, source turn, the
    // attempt number and the settlement. That the reused work is neither requested nor charged twice is checked as well.
    const isSegmentation = (r: { readonly system: string }) => !r.system.includes('"developments"') && r.system.includes('"units"');
    const requestsBeforeRecovery = provider.requests.length;
    await sql(`UPDATE voice_private.call_analysis_queue SET next_attempt_at = clock_timestamp() WHERE session_id = $1 AND queue_state = 'RETRY_WAIT'`, [p.session]);
    const w2 = worker();
    signal.bind(w2);
    w2.start();
    signal.kick(p.session, 'TURN_COMMITTED');
    await waitFor(async () => (await queueOf(p.session)).some((i) => i.item === userItem.item && i.attempts === 2 && i.state !== 'CLAIMED'), 'B2 the recovered attempt settled');
    await w2.stop();
    signal.bind(null);
    const afterRecovery = await ledgerOf(p.user);
    const b2 = afterRecovery.slice(b1.length);
    const reused = b1.filter((r) => r.state === 'SUCCEEDED_USAGE_REPORTED');
    const owed = b1.filter((r) => r.state !== 'SUCCEEDED_USAGE_REPORTED');
    const recoveryRequests = provider.requests.slice(requestsBeforeRecovery);
    check('B2 the first attempt\'s rows are untouched by the recovery (same rows, same order, same settlement and usage)',
      JSON.stringify(afterRecovery.slice(0, b1.length)) === JSON.stringify(b1), { before: b1.length, after: afterRecovery.length });
    check('B2 the recovered item, re-claimed by another worker instance, is attributed exactly as its first attempt (payer, Session, turn) for every layer that still owed an answer',
      owed.length >= 1 && b2.length === owed.length
        && b2.every((r, k) => r.user === p.user && r.session === p.session && r.turn === userItem.turn && r.session === owed[k]!.session && r.turn === owed[k]!.turn && r.family === owed[k]!.family),
      b2.map((r) => [r.family, r.user === p.user, r.session === p.session, r.turn === userItem.turn, r.attempt]));
    check('B2 the work that already succeeded is reused, not repeated: no second provider request and no second ledger row for it',
      reused.length >= 1 && reused.every((r) => r.family === 'CU_SEGMENTATION')
        && recoveryRequests.filter(isSegmentation).length === 0 && b2.every((r) => !reused.some((done) => done.family === r.family))
        && afterRecovery.filter((r) => r.family === 'CU_SEGMENTATION').length === reused.length,
      { reused: reused.map((r) => r.family), segmentationRequests: recoveryRequests.filter(isSegmentation).length, segmentationRows: afterRecovery.filter((r) => r.family === 'CU_SEGMENTATION').length });
    check('B2 every provider request of the recovery is an accounted attempt (one ledger row each, none unaccounted)',
      recoveryRequests.length === b2.length, { requests: recoveryRequests.length, rows: b2.length });
    check('B2 the recovery\'s attempts are numbered after the first (0170 counts per source turn) and settled once with the reported usage',
      b2.every((r) => r.attempt === 2) && b2.every((r) => r.state === settledAs(r) && r.completeness === 'COMPLETE' && tokens(r) === 111),
      b2.map((r) => [r.attempt, r.family, r.state, r.completeness]));

    // The boundary itself, as the worker's scope would carry a turn that is not the payer's in that Session.
    const q = await person();
    const beforeTurnRefusal = provider.requests.length;
    const refusalsBeforeB3 = refusals.length;
    const ownerLedgerBeforeB3 = JSON.stringify(await ledgerOf(p.user));
    const config = loadBrainRoleConfig(process.env, 'CU_SEGMENTATION', { timeoutMs: 10_000, maxOutputTokens: 64 });
    const accounted = createStructuredBrain('CU_SEGMENTATION', config, 'CU_SEGMENTATION', productionAiProviderCallAccounting());
    const crossTurn = await runWithAiUsageAttribution({ userId: q.user, sessionId: q.session, sourceTurnId: userItem.turn }, () => accounted.complete(
      { instructions: '"units"', schema: { type: 'object' }, data: USER_TEXT, maxTokens: config.maxOutputTokens },
      { timeout: config.timeoutMs, maxRetries: 0, signal: new AbortController().signal },
    )).then(() => 'ADMITTED', (error: unknown) => (error as { constructor?: { name?: string } }).constructor?.name ?? 'REFUSED');
    check('B3 a turn that is not the payer\'s in that Session is refused by 0170 (42501) before any provider request',
      crossTurn !== 'ADMITTED' && JSON.stringify(refusals.slice(refusalsBeforeB3)) === JSON.stringify([{ rpc: 'begin_ai_provider_call_v1', status: 403, code: '42501' }])
        && provider.requests.length === beforeTurnRefusal && (await ledgerOf(q.user)).length === 0,
      { outcome: crossTurn, refusals: refusals.slice(refusalsBeforeB3).map((r) => `${r.rpc} ${r.status} ${r.code}`), providerRequests: provider.requests.length - beforeTurnRefusal });
    // Both ledgers, row for row: the refused person has none, and the turn's owner has exactly the rows of B1 and B2.
    const ownerLedgerAfterB3 = await ledgerOf(p.user);
    check('B3 nothing more was charged to the turn\'s owner: their ledger is row for row what it was before the refused attempt',
      JSON.stringify(ownerLedgerAfterB3) === ownerLedgerBeforeB3 && ownerLedgerAfterB3.length === b1.length + b2.length,
      { rows: ownerLedgerAfterB3.length, firstAttempt: b1.length, recovery: b2.length });
    check('B3 the refused person\'s ledger is empty', (await ledgerOf(q.user)).length === 0);
    check('D3 across the whole proof no request reached the uncovered provider (DeepSeek)', provider.uncovered.length === 0, { deepSeekRequests: provider.uncovered.length });
  } catch (error) {
    failure = error;
  }

  // The fixture removal runs whether or not the proof failed, and its own failure is never swallowed: a later proof on this
  // CI database (the S8B-02 CP2 proof starts by asserting every voice capability DISABLED) depends on it.
  process.stdout.write('T. teardown (the shared CI database is left exactly as found)\n');
  const removal = await (async () => {
    for (const tracker of trackers) tracker.close();
    for (const instance of workers) await instance.stop();
    await sleep(1_000); // a closed tracker's last write and a stopped worker's drain settle before anything is removed
    provider.restore();
    // The fixtures' sealed segment keys, read before the teardown removes the objects that name them.
    const mediaKeys = (await sql(`SELECT o.storage_key FROM voice_private.recording_objects o JOIN voice_private.recordings r ON r.id = o.recording_id
      WHERE r.user_id = ANY($1::uuid[])`, [humans])).map((r) => String(r.storage_key));
    await teardown(pool, humans, gatesBefore, lastEventBefore);
    const gatesAfter = await sql('SELECT * FROM voice_private.voice_launch_capability_states ORDER BY capability_scope');
    const lastEventAfter = Number((await sql('SELECT coalesce(max(id), 0) AS id FROM voice_private.voice_launch_capability_events'))[0]!.id);
    check('T1 every voice capability row is exactly as before the proof, and no capability event of the proof remains',
      JSON.stringify(gatesAfter) === JSON.stringify(gatesBefore) && lastEventAfter === lastEventBefore,
      { scopes: gatesAfter.map((g) => `${String(g.capability_scope)}=${String(g.feature_flag_state)}/${String(g.launch_requirements_state)} v${String(g.restriction_version)}`), lastEventBefore, lastEventAfter });
    const countsAfter = await tableCounts(sql);
    const changed = Object.keys({ ...countsBefore, ...countsAfter }).filter((key) => countsBefore[key] !== countsAfter[key])
      .map((key) => `${key} ${countsBefore[key] ?? 'absent'} -> ${countsAfter[key] ?? 'absent'}`);
    check(`T2 no fixture residue: every base table's row count is exactly as before the proof (${Object.keys(countsAfter).length} tables)`, changed.length === 0, changed);
    const [left] = await sql(`SELECT (SELECT count(*) FROM public.users WHERE id = ANY($1::uuid[]))::int AS users,
        (SELECT count(*) FROM auth.users WHERE id = ANY($1::uuid[]))::int AS auth_users,
        (SELECT count(*) FROM voice_private.calls WHERE id = ANY($3::uuid[]))::int AS calls,
        (SELECT count(*) FROM public.ai_provider_calls WHERE user_id = ANY($1::uuid[]))::int AS ledger_rows,
        (SELECT count(*) FROM public.runtime_event_outbox WHERE subject_user_id = ANY($1::uuid[]))::int AS outbox_events,
        (SELECT count(*) FROM introduction_sharing_private.media_erasure_queue WHERE storage_key = ANY($2::text[]))::int AS erasure_queue_keys`, [humans, mediaKeys, calls]);
    check(`T3 none of the proof's ${humans.length} fixture humans, ${calls.length} calls, ledger rows, runtime events or ${mediaKeys.length} erasure keys remains`,
      Object.values(left!).every((n) => n === 0), left);
  })().then(() => null, (error: unknown) => error ?? new Error('CALL_ATTR_01_TEARDOWN_FAILED'));
  await new Promise<void>((resolve) => gateway.close(() => resolve()));
  await pool.end();
  if (failure && removal) throw new AggregateError([failure, removal], `${(failure as Error).message ?? failure}; the fixture removal ALSO failed: ${(removal as Error).message ?? removal}`);
  if (failure) throw failure;
  if (removal) throw removal;
  const failed = checks.filter((line) => line.startsWith('FAIL'));
  process.stdout.write(`CALL-ATTR-01 T-2: ${checks.length - failed.length}/${checks.length} PASS\n`);
  if (failed.length > 0) process.exitCode = 1;
}

main().catch((error) => {
  process.stderr.write(`CALL-ATTR-01 T-2 FAILED: ${(error as Error).stack ?? error}\n`);
  process.exitCode = 1;
});
