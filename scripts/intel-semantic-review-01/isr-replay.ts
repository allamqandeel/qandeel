// INTEL-SEMANTIC-REVIEW-01 (ISR-01) — the OFFLINE REPLAY runner (WP1.8; operator-only; never a CI step; never imported by
// production code). Launched only by scripts/intel-semantic-review-01/isr-launch.mjs, under isr-guard.cjs (and, in simulated
// mode, scripts/ctkl-01/simulated-openai.cjs); it refuses to start without the guard and never reads a key.
//
// What it does: one CASE (a person's conversations as an ordered list of written turns) is replayed through the PRODUCTION
// composition on a FRESH disposable database cloned from the migrated template (isr-db.mjs): ConversationService.createTurn
// (admission, the Orchestrator and its reply, retrieval, the final semantic establishment - CU / focus / Thread), the durable
// outbox and the post-response intelligence (memory, capture, Readings), and the Reading embedding index. After every
// analysis is terminal it writes, outside the repository (ISR_OUT):
//   turns.json          each turn: ids, timings, error, reply length (the reply text only in replies.json)
//   calls.json          every provider request: role, the turn it served, settled USD and reported usage (numbers only)
//   ledger.json         the product's own provider ledger for the run (ai_provider_calls / usage), per role
//   understanding.json  what the product understood: Threads and their names, units, attention events, bindings, relations
//   summary.json        totals per role, per turn and per conversation
// Case files hold private conversation text when they come from the Product Owner's evidence: they live OUTSIDE the
// repository (approval annex OD-4); this runner never copies their text anywhere but ISR_OUT.
//
// WHAT STANDS IN (as in scripts/ctkl-01/acceptance): Redis (in-process stream), PostgREST (the emulator, production
// transport classes), the HTTP layer and JWT guard (a synthetic token), and unrelated workers switched off by their own
// switches. Spoken turns are not replayed here (no audio path); a case marks them and they are skipped and counted.
import 'reflect-metadata';
import { AsyncLocalStorage } from 'node:async_hooks';
import { createHash, randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { PostgrestEmulator, userToken } from '../ctkl-01/memory/postgrest-emulator';
import { InProcessStream } from '../ctkl-01/acceptance/in-process-stream';

type Json = any; // eslint-disable-line @typescript-eslint/no-explicit-any
const DB = process.env.ISR_DB ?? '';
const OUT = process.env.ISR_OUT ?? '';
const CASE_FILE = process.env.ISR_CASE_FILE ?? '';
const CEILING_USD = Number(process.env.ISR_CEILING_USD ?? 'NaN');
const PORT = 55630;
if (!/^isr_[a-z0-9_]+$/u.test(DB)) throw new Error('ISR_DB must name the disposable isr_* database');
if (!OUT || !CASE_FILE) throw new Error('ISR_OUT and ISR_CASE_FILE are required');
if (!(CEILING_USD > 0 && CEILING_USD <= 3)) throw new Error('ISR_CEILING_USD must be in (0, 3]');
mkdirSync(OUT, { recursive: true });
const REPO = resolve(__dirname, '..', '..');
const log = (line: string) => console.log(`[isr-01 replay] ${line}`);

// ------------------------------------------------------------------------------------------------ the case
export interface ReplayTurn { id: string; text: string; modality?: 'TEXT' | 'SPOKEN'; }
export interface ReplayConversation { id: string; turns: ReplayTurn[]; }
export interface ReplayCase { schema: 'ISR01_CASE_V1'; id: string; timeZone: string; conversations: ReplayConversation[]; settleEachTurn?: boolean; }
const theCase = JSON.parse(readFileSync(CASE_FILE, 'utf8')) as ReplayCase;
if (theCase.schema !== 'ISR01_CASE_V1' || !Array.isArray(theCase.conversations)) throw new Error('not an ISR01_CASE_V1 case');

// ------------------------------------------------------------------------------------------------ the guard (required)
interface GuardAttempt { n: number; reservationUsd: number; actualUsd: number | null; settled: boolean; usage: Json; httpStatus: number | null; totalMs: number | null }
const guard = (globalThis as Json).__CTKL01_OPENAI_GUARD__ as { mode: 'paid' | 'simulated'; disposableDb: Json; capUsd: number; spend: () => { attempts: GuardAttempt[]; settledUsd: number }; selfTest: () => Promise<Json> } | undefined;
if (!guard || !(globalThis as Json).__ISR01_GUARD__) throw new Error('NOT RUN: scripts/intel-semantic-review-01/isr-guard.cjs is not loaded');
if (!guard.disposableDb || guard.disposableDb.port !== PORT) throw new Error('NOT RUN: the guard was not given the ISR-01 disposable database');

Object.assign(process.env, {
  READING_EMBEDDINGS: 'openai', READING_MEANING_DOOR: process.env.READING_MEANING_DOOR ?? 'open', READING_EMBEDDING_INDEX_INTERVAL_MS: '5000',
  REDIS_URL: 'redis://in-process-stand-in.invalid', RUNTIME_EVENT_POLL_MS: '250',
  AI_USAGE_OPERATIONS_DISABLED: 'true', PRIVACY_MAINTENANCE_DISABLED: 'true', INTRODUCTIONS_FORWARD_DISPATCH_DISABLED: 'true',
  INTRODUCTION_MEDIA_ERASURE_DISABLED: 'true', VOICE_REPLY_SPEECH_SWEEP_DISABLED: 'true', PUSH_DISPATCH_DISABLED: 'true',
});

// ------------------------------------------------------------------------------------------------ provider requests by role
interface Call { n: number | null; role: string; conversation: string | null; turn: string | null; at: number; bytes: number; refusedByCeiling?: true }
const calls: Call[] = [];
const turnScope = new AsyncLocalStorage<{ conversation: string; turn: string }>();
const spentUsd = (): number => {
  const attempts = new Map(guard.spend().attempts.map((a) => [a.n, a]));
  return calls.reduce((s, c) => { const a = c.n === null ? undefined : attempts.get(c.n); return s + (a ? Number(a.actualUsd ?? a.reservationUsd) : 0); }, 0);
};
function installProviderTagger(): void {
  const below = globalThis.fetch;
  globalThis.fetch = (async (input: Json, init: Json = {}) => {
    const url = typeof input === 'string' ? input : String(input?.url ?? input);
    if (!url.startsWith('https://api.openai.com/')) return below(input, init);
    let body: Json = {};
    try { body = JSON.parse(String(init.body ?? '{}')); } catch { /* the guard refuses it */ }
    const scope = turnScope.getStore();
    const role = url.endsWith('/v1/embeddings') ? (scope ? 'QUERY_EMBEDDING' : 'INDEX_EMBEDDING') : (body?.text?.format?.name ? String(body.text.format.name).toUpperCase() : 'LUNA_REPLY');
    if (spentUsd() >= CEILING_USD) {
      calls.push({ n: null, role, conversation: scope?.conversation ?? null, turn: scope?.turn ?? null, at: Date.now(), bytes: 0, refusedByCeiling: true });
      log(`CEILING: run spend USD ${spentUsd().toFixed(6)} >= ${CEILING_USD}; ${role} refused`);
      throw new Error('ISR01_REPLAY_CEILING_REACHED');
    }
    const before = guard.spend().attempts.length;
    const pending = below(input, init);
    const attempt = guard.spend().attempts[before];
    calls.push({ n: attempt?.n ?? null, role, conversation: scope?.conversation ?? null, turn: scope?.turn ?? null, at: Date.now(), bytes: Buffer.byteLength(String(init.body ?? ''), 'utf8') });
    return pending;
  }) as typeof fetch;
}
function persistCalls(): Json[] {
  const attempts = new Map(guard.spend().attempts.map((a) => [a.n, a]));
  const rows = calls.map((c) => { const a = c.n === null ? undefined : attempts.get(c.n); return { ...c, usd: a ? (a.actualUsd ?? a.reservationUsd) : null, settled: a?.settled ?? false, usage: a?.usage ?? null, httpStatus: a?.httpStatus ?? null, ms: a?.totalMs ?? null }; });
  writeFileSync(join(OUT, 'calls.json'), JSON.stringify(rows, null, 1));
  return rows;
}

// ------------------------------------------------------------------------------------------------ the composition
async function compose(): Promise<{ app: Json; emu: PostgrestEmulator; conversations: Json }> {
  installProviderTagger();
  if (guard.mode === 'simulated') {
    const { registerAcceptanceSimulatedBuilders } = await import('../ctkl-01/acceptance/simulated-builders');
    log(`simulated mode: stand-in answers for ${registerAcceptanceSimulatedBuilders().join(', ')}`);
  }
  const emu = new PostgrestEmulator(`postgres://postgres:postgres@127.0.0.1:${PORT}/${DB}`, { passThrough: true, prefixes: ['isr_'], poolMax: 24 });
  emu.install();
  const { Test } = await import('@nestjs/testing');
  const { AppModule } = await import('../../apps/api/src/app.module');
  const { RedisStreamsTransport } = await import('../../apps/api/src/runtime-events/redis-streams.transport');
  const { RedisPostResponseConsumer } = await import('../../apps/api/src/post-response-intelligence/redis-post-response-consumer');
  const { ConversationService } = await import('../../apps/api/src/conversation/conversation.service');
  const stream = new InProcessStream(join(OUT, 'stream-journal.json'), `replay-${process.pid}-${randomUUID().slice(0, 8)}`);
  const ref = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(RedisStreamsTransport).useValue(stream)
    .overrideProvider(RedisPostResponseConsumer).useValue(stream)
    .compile();
  const app = ref.createNestApplication({ logger: ['error', 'warn'] });
  await app.init();
  return { app, emu, conversations: app.get(ConversationService) };
}

async function waitSettled(emu: PostgrestEmulator, user: string, label: string, ceilingMs = 900_000): Promise<number> {
  const t0 = Date.now();
  for (;;) {
    const open = await emu.owner(`SELECT o.subject_turn_id FROM public.runtime_event_outbox o
      LEFT JOIN public.post_response_intelligence_executions x ON x.source_turn_id = o.subject_turn_id
      WHERE o.event_type = 'ConversationTurnCompleted' AND o.subject_user_id = $1 AND (x.id IS NULL OR x.state = 'RUNNING')`, [user]);
    const queued = await emu.owner(`SELECT count(*)::int AS n FROM voice_private.call_analysis_queue q WHERE q.user_id = $1 AND q.queue_state IN ('PENDING', 'CLAIMED', 'RETRY_WAIT')`, [user]);
    // PARKED (deferred with a next attempt) is counted in understanding.json, not waited for here.
    if (open.length === 0 && Number(queued[0]?.n ?? 0) === 0) return Date.now() - t0;
    if (Date.now() - t0 > ceilingMs) throw new Error(`${label}: analysis not terminal after ${ceilingMs} ms`);
    await new Promise((r) => setTimeout(r, 500));
  }
}

// ------------------------------------------------------------------------------------------------ what was understood
async function understanding(emu: PostgrestEmulator, user: string): Promise<Json> {
  const q = (sql: string) => emu.owner(sql, [user]);
  return {
    sessions: await q('SELECT id, created_at FROM public.conversation_sessions WHERE user_id = $1 ORDER BY created_at'),
    units: await q(`SELECT id, session_id, session_position, source_turn_id, source_role, source_modality, ordinal_within_turn, char_length(committed_text) AS chars
      FROM public.conversation_units WHERE user_id = $1 ORDER BY session_id, session_position`),
    threads: await q(`SELECT t.id, t.established_session_id, t.established_cu_id, t.established_sp, t.establishment_path, t.created_at, n.name_text, n.prompt_version
      FROM public.conversation_threads t LEFT JOIN public.conversation_thread_semantic_names n ON n.thread_id = t.id WHERE t.user_id = $1 ORDER BY t.created_at`),
    bindings: await q('SELECT emerging_focus_id, thread_id, session_id, bound_cu_id, bound_sp, binding_kind FROM public.conversation_thread_focus_bindings WHERE user_id = $1'),
    attention: await q(`SELECT e.* FROM public.conversation_emerging_focus_attention_events e JOIN public.conversation_emerging_focuses f ON f.id = e.emerging_focus_id
      JOIN public.conversation_sessions s ON s.id = f.session_id WHERE s.user_id = $1`).catch((e: Json) => [{ error: String(e?.message ?? e) }]),
    relations: await q('SELECT thread_id, related_thread_id, relation, created_at FROM public.conversation_thread_semantic_relations WHERE user_id = $1 ORDER BY created_at').catch((e: Json) => [{ error: String(e?.message ?? e) }]),
    memories: await q('SELECT count(*)::int AS n FROM public.memories WHERE user_id = $1'),
    readings: await q("SELECT status, count(*)::int AS n FROM public.hypotheses WHERE user_id = $1 GROUP BY status"),
    executions: await q('SELECT state, current_stage, count(*)::int AS n FROM public.post_response_intelligence_executions WHERE user_id = $1 GROUP BY 1, 2'),
    diagnostics: await q('SELECT path, failure_class, count(*)::int AS n FROM voice_private.semantic_analysis_diagnostics WHERE user_id = $1 GROUP BY 1, 2').catch(() => []),
  };
}
async function productLedger(emu: PostgrestEmulator, user: string): Promise<Json> {
  return emu.owner(`SELECT c.feature_family AS role, c.call_state AS state, count(DISTINCT c.id)::int AS calls,
      sum(CASE WHEN u.usage_kind = 'INPUT_TOKEN' THEN u.quantity ELSE 0 END)::bigint AS input,
      sum(CASE WHEN u.usage_kind = 'CACHE_READ_INPUT_TOKEN' THEN u.quantity ELSE 0 END)::bigint AS cache_read,
      sum(CASE WHEN u.usage_kind = 'CACHE_WRITE_INPUT_TOKEN' THEN u.quantity ELSE 0 END)::bigint AS cache_write,
      sum(CASE WHEN u.usage_kind = 'OUTPUT_TOKEN' THEN u.quantity ELSE 0 END)::bigint AS output
    FROM public.ai_provider_calls c LEFT JOIN public.ai_provider_call_usage u ON u.provider_call_id = c.id
    WHERE c.user_id = $1 GROUP BY 1, 2 ORDER BY 1, 2`, [user]);
}

// ------------------------------------------------------------------------------------------------ the run
async function main(): Promise<void> {
  const self = await guard!.selfTest();
  if (!self.allBlocked) throw new Error('NOT RUN: the guard self-test let a forbidden destination through');
  if (existsSync(join(OUT, 'started.json'))) throw new Error(`REFUSED: a run already started in ${OUT}; use a fresh output directory and database`);
  const c = await compose();
  const [{ n }] = await c.emu.owner('SELECT (SELECT count(*) FROM public.conversation_turns) + (SELECT count(*) FROM public.memories) AS n');
  if (Number(n) !== 0) throw new Error(`REFUSED: ${DB} is not fresh`);
  const git = (a: string[]) => execFileSync('git', ['-C', REPO, ...a], { encoding: 'utf8' }).trim();
  const clean = git(['status', '--porcelain', '--untracked-files=no', '--', 'apps', 'packages', 'database', 'scripts']) === '';
  if (guard!.mode === 'paid' && !clean) throw new Error('REFUSED: uncommitted changes; a paid run must name a committed head');
  const caseSha256 = createHash('sha256').update(readFileSync(CASE_FILE)).digest('hex');
  writeFileSync(join(OUT, 'started.json'), JSON.stringify({ at: new Date().toISOString(), mode: guard!.mode, db: DB, head: git(['rev-parse', 'HEAD']), clean, caseId: theCase.id, caseSha256, ceilingUsd: CEILING_USD }, null, 1));
  const user = randomUUID();
  await c.emu.owner('INSERT INTO auth.users(id) VALUES ($1)', [user]);
  const turns: Json[] = []; const replies: Json[] = [];
  const settleEach = theCase.settleEachTurn !== false;
  let skippedSpoken = 0;
  for (const conversation of theCase.conversations) {
    const session: Json = await c.conversations.createSession(user, userToken(user));
    for (const turn of conversation.turns) {
      if (turn.modality === 'SPOKEN') { skippedSpoken += 1; continue; }
      const t0 = Date.now();
      const rec: Json = { conversation: conversation.id, turn: turn.id, session: session.id, chars: turn.text.length, startedAt: t0 };
      // The product's turn admission bound (0131: 40 admissions per rolling 10 minutes per person) refuses a turn BEFORE any
      // provider request; a replay faster than a person meets it, so a refused admission is waited out and retried (the
      // wait is recorded). Any other failure, or a refusal after a provider request was made for the turn, is final.
      for (let attempt = 1; ; attempt += 1) {
        const callsBefore = calls.length;
        try {
          const result: Json = await turnScope.run({ conversation: conversation.id, turn: turn.id }, () => c.conversations.createTurn(user, userToken(user), session.id, { content: turn.text }, theCase.timeZone));
          rec.userTurnId = result?.userTurn?.id ?? null; rec.assistantTurnId = result?.assistantTurn?.id ?? null;
          rec.replyChars = String(result?.assistantTurn?.content ?? '').length;
          replies.push({ conversation: conversation.id, turn: turn.id, reply: result?.assistantTurn?.content ?? null });
          delete rec.error;
          break;
        } catch (error) {
          rec.error = `${(error as Json)?.name ?? 'Error'}: ${String((error as Json)?.message ?? error).slice(0, 240)}`;
          const admissionRefused = /status (?:400|429)/u.test(rec.error) && calls.length === callsBefore;
          if (!admissionRefused || attempt >= 30) break;
          rec.admissionWaits = attempt;
          log(`${conversation.id}/${turn.id}: admission refused (no provider request); waiting 30 s (${attempt})`);
          await new Promise((r) => setTimeout(r, 30_000));
        }
      }
      rec.replyMs = Date.now() - t0;
      if (settleEach) rec.settleMs = await waitSettled(c.emu, user, `${conversation.id}/${turn.id}`);
      turns.push(rec);
      log(`${conversation.id}/${turn.id}: ${rec.error ? `ERROR ${rec.error}` : `reply ${rec.replyMs} ms`}${settleEach ? `, settled ${rec.settleMs} ms` : ''}; run USD ${spentUsd().toFixed(5)}`);
      writeFileSync(join(OUT, 'turns.json'), JSON.stringify(turns, null, 1));
      persistCalls();
    }
  }
  const finalSettleMs = await waitSettled(c.emu, user, 'end');
  writeFileSync(join(OUT, 'replies.json'), JSON.stringify(replies, null, 1));
  const rows = persistCalls();
  writeFileSync(join(OUT, 'understanding.json'), JSON.stringify(await understanding(c.emu, user), null, 1));
  const ledger = await productLedger(c.emu, user);
  writeFileSync(join(OUT, 'ledger.json'), JSON.stringify(ledger, null, 1));
  const byRole: Record<string, Json> = {};
  for (const r of rows) {
    const k = r.role; const b = (byRole[k] ??= { requests: 0, refused: 0, usd: 0, input: 0, cached: 0, cacheWrite: 0, output: 0, ms: 0 });
    if (r.refusedByCeiling) { b.refused += 1; continue; }
    b.requests += 1; b.usd += Number(r.usd ?? 0); b.ms += Number(r.ms ?? 0);
    const u = r.usage ?? {}; b.input += Number(u.input ?? u.promptTokens ?? 0); b.cached += Number(u.cached ?? 0); b.cacheWrite += Number(u.cacheWrite ?? 0); b.output += Number(u.output ?? 0);
  }
  const usd = rows.reduce((s, r) => s + Number(r.usd ?? 0), 0);
  const replayed = turns.filter((t) => !t.error).length;
  writeFileSync(join(OUT, 'summary.json'), JSON.stringify({ caseId: theCase.id, mode: guard!.mode, turns: turns.length, replayed, failedTurns: turns.length - replayed, skippedSpoken,
    finalSettleMs, usd, usdPerReplayedTurn: replayed ? usd / replayed : null, byRole, guardSettledUsd: guard!.spend().settledUsd }, null, 1));
  log(`done: ${replayed}/${turns.length} turns, USD ${usd.toFixed(6)} (guard cumulative ${guard!.spend().settledUsd.toFixed(6)})`);
  await c.app.close();
  await c.emu.close();
}
main().catch((error) => { console.error(`[isr-01 replay] FAILED: ${(error as Json)?.stack ?? error}`); persistCalls(); process.exitCode = 1; });
