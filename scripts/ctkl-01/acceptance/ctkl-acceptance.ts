// CTKL-01 Task 6 E — the INTEGRATED ACCEPTANCE scenario (operator-only; never a CI step; never imported by production code).
// SYNTHETIC people only (acceptance-scenario.ts). It is launched by `scripts/ctkl-01/ctkl-launch.mjs --stages=acceptance
// --db=<fresh db>` (one process per phase, each under scripts/ctkl-01/openai-guard.cjs, and in simulated mode also
// simulated-openai.cjs); it never reads a key and never runs outside the guard (it refuses to start without it).
//
//   --phase=learn   process 1 (the database must be FRESH): P1 conversations C1 + C2 and P2 conversation C1, in parallel; the
//                   analysis of P1's last turn is interrupted by ending the process mid-effect (exit code 75 = as designed).
//   --phase=recall  process 2 (a NEW process): the interrupted analysis is recovered by the production redelivery path while
//                   P1 C3 + C4 and P2 C2 are answered; waits until every analysis is terminal; opens P1's Replay of C3.
//   --phase=verify  process 3 (no provider call): reads the production LIVE MAP and REPLAY reads and the database, asserts
//                   every check, writes acceptance-result.json and the blind review packet. Re-runnable (sends nothing).
//
// WHAT IS REAL. The whole API composition is the production Nest AppModule (Test.createTestingModule({ imports: [AppModule] })
// = exactly the DI graph the server builds), with REAL providers through the guard: the turn enters by
// ConversationService.createTurn (the controller's own call: admission, the Orchestrator with Luna, the
// ONE knowledge read of the reply (0292, ISR-01 Stage 5) with real query embeddings, then the FINAL semantic
// establishment - CU / focus / Thread providers); the durable outbox is published by the REAL RuntimeEventPublisher and
// consumed by the REAL PostResponseIntelligenceConsumerService (readiness, permits, ordering, retries, redelivery) into the
// REAL dispatcher (MEMORY_WRITE, capture, association, intent, candidate generation with Reading relationships = Option R
// and retrieval keys, persistence, confidence); the REAL ReadingEmbeddingIndexWorker indexes Readings; the reads are the
// production ConversationService / TemporalDeliveryRepository / HistoricalProjectionRepository / ReplayService.
// WHAT STANDS IN (declared): (1) Redis - in-process-stream.ts replaces ONLY the two Redis adapters (Streams semantics,
// journalled across processes like Redis' PEL); (2) PostgREST - postgrest-emulator.ts (production transport classes, one
// committed transaction per request under the caller's role and RLS); (3) the HTTP layer and its JWT guard - the services
// are called with a synthetic token whose identity the emulator applies; (4) workers of unrelated product areas (voice
// media, introductions, privacy maintenance, push, AI-usage operations) are switched off by their own operator switches.
import 'reflect-metadata';
import { AsyncLocalStorage } from 'node:async_hooks';
import { createHash, randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { PostgrestEmulator, userToken } from '../memory/postgrest-emulator';
import { InProcessStream } from './in-process-stream';
import { PEOPLE, type ScenarioPerson, type ScenarioTurn } from './acceptance-scenario';

type Json = any; // eslint-disable-line @typescript-eslint/no-explicit-any
const args = Object.fromEntries(process.argv.slice(2).map((a) => { const m = /^--([a-z-]+)=(.*)$/u.exec(a); if (!m) throw new Error(`unknown argument ${a}`); return [m[1], m[2]]; }));
const PHASE = args.phase as 'learn' | 'recall' | 'verify';
if (!['learn', 'recall', 'verify'].includes(PHASE)) throw new Error('--phase=learn|recall|verify');
const DB = process.env.CTKL_ACCEPTANCE_DB ?? '';
const OUT = process.env.CTKL_ACCEPTANCE_DIR ?? '';
if (!/^[a-z][a-z0-9_]*$/u.test(DB)) throw new Error('CTKL_ACCEPTANCE_DB must name the disposable database');
if (!OUT) throw new Error('CTKL_ACCEPTANCE_DIR is required');
mkdirSync(OUT, { recursive: true });
const REPO = resolve(__dirname, '..', '..', '..');
export const INTERRUPTION_EXIT_CODE = 75;
const log = (line: string) => console.log(`[ctkl-01 acceptance ${PHASE}] ${line}`);

// ------------------------------------------------------------------------------------------------ the guard (required)
interface GuardAttempt { n: number; endpoint: string; requestBytes: number; reservationUsd: number; actualUsd: number | null; settled: boolean; usage: Json; status?: string | null; httpStatus: number | null; startedAt: string; totalMs: number | null }
const guard = (globalThis as Json).__CTKL01_OPENAI_GUARD__ as { mode: 'paid' | 'simulated'; disposableDb: unknown; spend: () => { attempts: GuardAttempt[]; settledUsd: number }; selfTest: () => Promise<Json>; prices: Json } | undefined;
if (!guard) throw new Error('NOT RUN: scripts/ctkl-01/openai-guard.cjs is not loaded');
if (!guard.disposableDb) throw new Error('NOT RUN: the guard was not given the disposable database (CTKL_DISPOSABLE_DB)');

// ------------------------------------------------------------------------------------------------ configuration (before any production import)
// The development / evaluation configuration of the product under test (each an existing production switch):
Object.assign(process.env, {
  READING_EMBEDDINGS: 'openai', // the hybrid Reading retrieval; its meaning door is OPEN by default (the launcher passes it, and an operator's
  // READING_MEANING_DOOR=closed lexical baseline is kept - check S5 then reports the door shut)
  READING_MEANING_DOOR: process.env.READING_MEANING_DOOR ?? 'open',
  READING_EMBEDDING_INDEX_INTERVAL_MS: '5000', // the index worker's cadence (default 30 000): a conversation hours later is minutes here
  REDIS_URL: 'redis://in-process-stand-in.invalid', // enables the publisher and the consumer; both Redis adapters are replaced below
  RUNTIME_EVENT_POLL_MS: '250',
  // unrelated product areas, by their own operator switches:
  AI_USAGE_OPERATIONS_DISABLED: 'true', PRIVACY_MAINTENANCE_DISABLED: 'true', INTRODUCTIONS_FORWARD_DISPATCH_DISABLED: 'true',
  INTRODUCTION_MEDIA_ERASURE_DISABLED: 'true', VOICE_REPLY_SPEECH_SWEEP_DISABLED: 'true', PUSH_DISPATCH_DISABLED: 'true',
});

// ------------------------------------------------------------------------------------------------ provider-call ledger (role per request)
interface Call { n: number | null; role: string; userId: string | null; sourceTurnId: string | null; turn: string | null; at: number; bytes: number; refusedByCeiling?: true }
// The stage's own ceiling (the launcher's --acceptance-ceiling-usd): the stage's spend so far (earlier phases' ledgers plus
// this process's requests, each at its settled or reserved figure) at or above it refuses any further provider request of
// the stage, which production then meets as a provider failure. The guard's cap still bounds every request beneath it.
const CEILING_USD = Number(process.env.CTKL_ACCEPTANCE_CEILING_USD ?? 'NaN');
if (PHASE !== 'verify' && !(CEILING_USD > 0 && CEILING_USD < 1)) throw new Error('CTKL_ACCEPTANCE_CEILING_USD must be set by the launcher');
const earlierPhasesUsd = (): number => ['learn', 'recall'].filter((p) => p !== PHASE && existsSync(join(OUT, `${p}-calls.json`)))
  .reduce((s, p) => s + (JSON.parse(readFileSync(join(OUT, `${p}-calls.json`), 'utf8')) as Array<{ usd: number | null }>).reduce((t, c) => t + Number(c.usd ?? 0), 0), 0);
let priorUsd = 0;
function stageUsd(): number {
  const attempts = new Map(guard!.spend().attempts.map((a) => [a.n, a]));
  return priorUsd + calls.reduce((s, c) => { const a = c.n === null ? undefined : attempts.get(c.n); return s + (a ? Number(a.actualUsd ?? a.reservationUsd) : 0); }, 0);
}
const calls: Call[] = [];
const turnScope = new AsyncLocalStorage<{ person: string; turn: string }>();
const ROLE_OF_FORMAT = (name: string | undefined) => (name ? name.toUpperCase() : 'LUNA_REPLY');
let interruption: { turnText: string; role: string; armed: boolean } | null = null;
let currentAttribution: () => { userId?: string; sourceTurnId?: string } | undefined = () => undefined;
function installProviderTagger(): void {
  const below = globalThis.fetch; // the guard's fetch
  globalThis.fetch = (async (input: Json, init: Json = {}) => {
    const url = typeof input === 'string' ? input : String(input?.url ?? input);
    if (!url.startsWith('https://api.openai.com/')) return below(input, init);
    let body: Json = {};
    try { body = JSON.parse(String(init.body ?? '{}')); } catch { /* the guard refuses it */ }
    const scope = turnScope.getStore();
    const attribution = currentAttribution();
    const role = url.endsWith('/v1/embeddings') ? (scope ? 'QUERY_EMBEDDING' : 'INDEX_EMBEDDING') : ROLE_OF_FORMAT(body?.text?.format?.name);
    if (stageUsd() >= CEILING_USD) {
      calls.push({ n: null, role, userId: attribution?.userId ?? null, sourceTurnId: attribution?.sourceTurnId ?? null, turn: scope?.turn ?? null, at: Date.now(), bytes: 0, refusedByCeiling: true });
      log(`CEILING: stage spend USD ${stageUsd().toFixed(6)} >= ${CEILING_USD}; ${role} refused`);
      throw new Error('CTKL_ACCEPTANCE_CEILING_REACHED');
    }
    const before = guard!.spend().attempts.length;
    const pending = below(input, init);
    const attempt = guard!.spend().attempts[before];
    calls.push({ n: attempt?.n ?? null, role, userId: attribution?.userId ?? null, sourceTurnId: attribution?.sourceTurnId ?? null, turn: scope?.turn ?? null, at: Date.now(), bytes: Buffer.byteLength(String(init.body ?? ''), 'utf8') });
    const response = await pending;
    // The interruption (one analysis, by design): the capture provider has answered and the guard has settled it; the
    // process ends BEFORE the dispatcher records the result, leaving the effect CLAIMED - an instance failure mid-effect.
    if (interruption?.armed && role === interruption.role && String(init.body ?? '').includes(JSON.stringify(interruption.turnText).slice(1, -1))) {
      await response.clone().text();
      interruption.armed = false;
      writeFileSync(join(OUT, 'learn-interruption.json'), JSON.stringify({ at: new Date().toISOString(), role, attemptN: attempt?.n ?? null, note: 'process ended mid-effect by design' }, null, 1));
      persistCalls(); persistLuna(); persistStreamLog(); persistReads();
      log(`INTERRUPTION: ${role} answered (attempt ${attempt?.n}); the process ends now, mid-effect (exit ${INTERRUPTION_EXIT_CODE})`);
      process.exit(INTERRUPTION_EXIT_CODE);
    }
    return response;
  }) as typeof fetch;
}
function persistCalls(): void {
  const attempts = new Map(guard!.spend().attempts.map((a) => [a.n, a]));
  writeFileSync(join(OUT, `${PHASE}-calls.json`), JSON.stringify(calls.map((c) => { const a = c.n === null ? undefined : attempts.get(c.n); return { ...c, usd: a ? (a.actualUsd ?? a.reservationUsd) : null, settled: a?.settled ?? false, usage: a?.usage ?? null, httpStatus: a?.httpStatus ?? null }; }), null, 1));
}

// ------------------------------------------------------------------------------------------------ what the reads answered
/** The ONE knowledge read of each foreground turn (0292): how it searched, the query vector it was given, and every Reading it answered. */
const readingReads: Json[] = [];
function observeRead(call: { name: string; sub: string | null; body: Json; value: unknown }): void {
  if (call.name !== 'server_personal_reply_knowledge_v1') return;
  const scope = turnScope.getStore();
  const answer: Json = call.value ?? {};
  const found: string[] = answer.foundReadings ?? [];
  readingReads.push({ person: scope?.person ?? null, turn: scope?.turn ?? null, rpc: call.name, at: Date.now(),
    queryEmbeddingDimensions: Array.isArray(call.body?.p_query_embedding) ? call.body.p_query_embedding.length : null, embeddingModel: call.body?.p_embedding_model ?? null,
    state: answer.state ?? null, search: answer.search ?? null, terms: Array.isArray(call.body?.p_terms) ? call.body.p_terms.length : null,
    memoriesFound: (answer.found ?? []).length,
    // selection: why the read answers this Reading - this turn's search found it, the person opened it, or the conversation still holds it.
    rows: ((answer.readings ?? []) as Json[]).map((r) => ({ id: r.id, statement: String(r.statement ?? '').slice(0, 160),
      selection: r.opened ? 'OPENED' : found.includes(r.id) ? 'FOUND' : 'HELD', rank: found.includes(r.id) ? found.indexOf(r.id) + 1 : null, contested: r.contested ?? null })) });
}
function persistReads(): void { writeFileSync(join(OUT, `${PHASE}-reading-reads.json`), JSON.stringify(readingReads, null, 1)); }

// ------------------------------------------------------------------------------------------------ the composition
/** What the server itself says to Luna in one request: the instructions and the supplied data (never the conversation). */
const renderedServerText = (rendered: { readonly instructions: string; readonly messages: ReadonlyArray<{ readonly role: string; readonly content: string }> }): string =>
  [rendered.instructions, ...rendered.messages.filter(({ role }) => role === 'DATA').map(({ content }) => content)].join('\n\n');
interface Composition { app: Json; emu: PostgrestEmulator; stream: InProcessStream; conversations: Json; luna: Array<{ person: string; turn: string; request: Json; guidance: string; at: number }> }
async function compose(): Promise<Composition> {
  installProviderTagger();
  if (guard!.mode === 'simulated') {
    const { registerAcceptanceSimulatedBuilders } = await import('./simulated-builders');
    log(`simulated mode: deterministic stand-in answers registered for ${registerAcceptanceSimulatedBuilders().join(', ')}`);
  }
  const emu = new PostgrestEmulator(`postgres://postgres:postgres@127.0.0.1:55561/${DB}`, { passThrough: true, prefixes: [DB.replace(/_.*$/u, '_')], poolMax: 24, observe: observeRead });
  emu.install();
  const { Test } = await import('@nestjs/testing');
  const { AppModule } = await import('../../../apps/api/src/app.module');
  const { RedisStreamsTransport } = await import('../../../apps/api/src/runtime-events/redis-streams.transport');
  const { RedisPostResponseConsumer } = await import('../../../apps/api/src/post-response-intelligence/redis-post-response-consumer');
  const { MODEL_ROUTER } = await import('../../../apps/api/src/model-router/model-router.types');
  const { renderModelRequest } = await import('../../../apps/api/src/model-router/personal-request');
  const { ConversationService } = await import('../../../apps/api/src/conversation/conversation.service');
  const attributionModule = await import('../../../apps/api/src/ai-usage/ai-usage-attribution');
  currentAttribution = () => attributionModule.currentAiUsageAttribution();
  const stream = new InProcessStream(join(OUT, 'stream-journal.json'), `${PHASE}-${process.pid}-${randomUUID().slice(0, 8)}`);
  const ref = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(RedisStreamsTransport).useValue(stream)
    .overrideProvider(RedisPostResponseConsumer).useValue(stream)
    .compile();
  const app = ref.createNestApplication({ logger: ['error', 'warn'] });
  // Luna's request, recorded as the production router receives it (the same object every consumer of MODEL_ROUTER holds).
  const luna: Composition['luna'] = [];
  const router = app.get(MODEL_ROUTER);
  const generate = router.generate.bind(router);
  router.generate = async (request: Json) => {
    const scope = turnScope.getStore();
    luna.push({ person: scope?.person ?? '?', turn: scope?.turn ?? '?', request: structuredClone(request), guidance: renderedServerText(renderModelRequest(request)), at: Date.now() });
    return generate(request);
  };
  await app.init();
  return { app, emu, stream, conversations: app.get(ConversationService), luna };
}

// ------------------------------------------------------------------------------------------------ people, turns, waiting
interface PersonState { key: string; user: string; lang: string; sessions: Record<string, string> }
interface TurnRecord {
  person: string; conversation: string; turn: string; text: string; session: string; userTurnId: string | null; assistantTurnId: string | null;
  reply: string | null; kind: 'LUNA' | 'NO_PROVIDER'; startedAt: number; repliedAt: number; error?: string; lunaIndex?: number; followUp?: string;
}
async function newPerson(emu: PostgrestEmulator): Promise<string> {
  const user = randomUUID();
  await emu.owner('INSERT INTO auth.users(id) VALUES ($1)', [user]);
  return user;
}
async function sendTurn(c: Composition, person: PersonState, conversation: string, turn: ScenarioTurn | { id: string; text: string }, timeZone: string): Promise<TurnRecord> {
  const session = person.sessions[conversation];
  const lunaBefore = c.luna.length;
  const startedAt = Date.now();
  const record: TurnRecord = { person: person.key, conversation, turn: turn.id, text: turn.text, session, userTurnId: null, assistantTurnId: null, reply: null, kind: 'NO_PROVIDER', startedAt, repliedAt: startedAt };
  try {
    const result: Json = await turnScope.run({ person: person.key, turn: turn.id }, () => c.conversations.createTurn(person.user, userToken(person.user), session, { content: turn.text }, timeZone));
    record.userTurnId = result?.userTurn?.id ?? null;
    record.assistantTurnId = result?.assistantTurn?.id ?? null;
    record.reply = result?.assistantTurn?.content ?? null;
  } catch (error) { record.error = `${(error as Json)?.name ?? 'Error'}: ${String((error as Json)?.message ?? error).slice(0, 300)}`; }
  record.repliedAt = Date.now();
  const mine = c.luna.slice(lunaBefore).findIndex((x) => x.person === person.key && x.turn === turn.id);
  if (mine >= 0) { record.kind = 'LUNA'; record.lunaIndex = lunaBefore + mine; }
  log(`${person.key} ${turn.id}: ${record.error ? `ERROR ${record.error}` : `${record.kind} reply in ${record.repliedAt - startedAt} ms`}`);
  return record;
}

/** Every ConversationTurnCompleted of these users has a terminal execution (and nothing of theirs is still analysed live). */
async function analysisSettled(emu: PostgrestEmulator, users: readonly string[]): Promise<{ settled: boolean; open: Json[] }> {
  const open = await emu.owner(`SELECT o.subject_user_id AS user_id, o.subject_turn_id AS turn_id, o.status AS outbox, x.state, x.current_stage
    FROM public.runtime_event_outbox o LEFT JOIN public.post_response_intelligence_executions x ON x.source_turn_id = o.subject_turn_id
    WHERE o.event_type = 'ConversationTurnCompleted' AND o.subject_user_id = ANY($1::uuid[]) AND (x.id IS NULL OR x.state = 'RUNNING')`, [users]);
  return { settled: open.length === 0, open };
}
async function waitSettled(emu: PostgrestEmulator, users: readonly string[], label: string, ceilingMs = 600_000): Promise<number> {
  const t0 = Date.now();
  for (;;) {
    const s = await analysisSettled(emu, users);
    if (s.settled) { log(`${label}: every analysis terminal after ${Date.now() - t0} ms`); return Date.now() - t0; }
    if (Date.now() - t0 > ceilingMs) throw new Error(`${label}: analysis not terminal after ${ceilingMs} ms: ${JSON.stringify(s.open).slice(0, 400)}`);
    await new Promise((r) => setTimeout(r, 500));
  }
}
/** Every ACTIVE Reading of the person has its embedding (the index worker's job), so a later conversation can meet it by meaning. */
async function waitIndexed(emu: PostgrestEmulator, user: string, ceilingMs = 120_000): Promise<Json> {
  const t0 = Date.now();
  for (;;) {
    const [row] = await emu.owner(`SELECT count(*) FILTER (WHERE e.hypothesis_id IS NULL)::int AS missing, count(*)::int AS readings
      FROM public.hypotheses h LEFT JOIN public.reading_embeddings e ON e.hypothesis_id = h.id WHERE h.user_id = $1 AND h.status = 'ACTIVE'`, [user]);
    if (row.missing === 0 || Date.now() - t0 > ceilingMs) return { ...row, waitedMs: Date.now() - t0 };
    await new Promise((r) => setTimeout(r, 1000));
  }
}

// ------------------------------------------------------------------------------------------------ a person's script for one phase
async function runPerson(c: Composition, person: PersonState, script: ScenarioPerson, phase: 'learn' | 'recall', users: readonly string[], records: TurnRecord[]): Promise<void> {
  for (const conversation of script.phases[phase]) {
    const created: Json = await c.conversations.createSession(person.user, userToken(person.user));
    person.sessions[conversation.id] = created.id;
    for (const turn of conversation.turns) {
      if (turn.afterAnalysisSettles) await waitSettled(c.emu, [person.user], `${person.key} before ${turn.id}`);
      if (turn.interruptAnalysis) interruption = { turnText: turn.text, role: turn.interruptAnalysis === 'UNDERSTANDING_CAPTURE_PROVIDER' ? 'PERSONAL_UNDERSTANDING_CAPTURE' : turn.interruptAnalysis, armed: true };
      const record = await sendTurn(c, person, conversation.id, turn, script.timeZone);
      records.push(record);
      persistPhase(records);
      const follow = memoryCommandFollowUp(record);
      if (follow) {
        const answer = await sendTurn(c, person, conversation.id, { id: `${turn.id}-answer`, text: follow }, script.timeZone);
        answer.followUp = `answers the Memory-command question of ${turn.id}`;
        records.push(answer);
        persistPhase(records);
      }
    }
  }
  void users;
}
/**
 * A Memory command the foreground cannot apply unambiguously asks the person (production copy, memory-control.copy.ts):
 * "Which one do you mean? ... The number is enough." with numbered options. The person answers as a person would: the number
 * of the option that holds the fact they are correcting. A one-option confirmation is answered "Yes.". Anything else: none.
 */
function memoryCommandFollowUp(record: TurnRecord): string | null {
  if (record.kind !== 'NO_PROVIDER' || !record.reply || record.turn !== 'T7') return null;
  const reply = record.reply;
  if (/Which one do you mean\?|one at a time/u.test(reply)) {
    const option = reply.split(/\r?\n/u).map((l) => /^\s*(\d+)[.)]\s*(.*)$/u.exec(l)).find((m) => m && /St Clare/u.test(m[2]));
    return option ? option[1] : null;
  }
  if (/\?\s*$/u.test(reply.trim()) && /St Clare/u.test(reply)) return 'Yes.';
  return null;
}

let phaseRecords: TurnRecord[] = [];
function persistPhase(records: TurnRecord[]): void { phaseRecords = records; writeFileSync(join(OUT, `${PHASE}-turns.json`), JSON.stringify(records, null, 1)); }

// ------------------------------------------------------------------------------------------------ preflight
async function preflight(emu: PostgrestEmulator): Promise<Json> {
  const [{ n }] = await emu.owner('SELECT (SELECT count(*) FROM public.conversation_turns) + (SELECT count(*) FROM public.memories) + (SELECT count(*) FROM public.hypotheses) AS n');
  const migrations = readdirSync(join(REPO, 'database', 'migrations')).filter((f) => f.endsWith('.sql')).map((f) => f.slice(0, 4)).sort();
  const functions = (await emu.owner(`SELECT proname FROM pg_proc WHERE pronamespace = 'public'::regnamespace AND proname IN ('server_personal_reply_knowledge_v1', 'get_my_thread_knowledge_v2', 'get_session_live_state_v2', 'read_my_replay_moment_analysis_v4', 'reclaim_post_response_intelligence_effect_v1') ORDER BY 1`)).map((r) => r.proname);
  const git = (a: string[]) => execFileSync('git', ['-C', REPO, ...a], { encoding: 'utf8' }).trim();
  const scenarioSha256 = createHash('sha256').update(readFileSync(join(__dirname, 'acceptance-scenario.ts'))).digest('hex');
  return { fresh: Number(n) === 0, latestMigrationInCode: migrations.at(-1), productionReadsPresent: functions, codeHead: git(['rev-parse', 'HEAD']),
    workingTreeClean: git(['status', '--porcelain', '--untracked-files=no', '--', 'apps', 'packages', 'database', 'scripts/ctkl-01']) === '', scenarioSha256 };
}

// ------------------------------------------------------------------------------------------------ phases
async function learnOrRecall(): Promise<void> {
  const self = await guard!.selfTest();
  if (!self.allBlocked) throw new Error('NOT RUN: the guard self-test let a forbidden destination through');
  if (existsSync(join(OUT, `${PHASE}-started.json`))) throw new Error(`REFUSED: phase ${PHASE} already started in ${OUT}; a re-run would re-send. Use a fresh database and scratch directory.`);
  if (PHASE === 'recall' && !existsSync(join(OUT, 'learn-interruption.json'))) throw new Error('REFUSED: the learn phase did not end at its designed interruption');
  priorUsd = earlierPhasesUsd();
  const c = await compose();
  lunaSink = c.luna; streamSink = c.stream;
  const pre = await preflight(c.emu);
  if (PHASE === 'learn' && !pre.fresh) throw new Error(`REFUSED: ${DB} is not fresh`);
  // Paid evidence belongs to a committed head: no modified tracked file in the product or the harness.
  if (guard!.mode === 'paid' && !pre.workingTreeClean) throw new Error('REFUSED: the working tree has uncommitted changes; the paid run must name a committed head');
  if (pre.productionReadsPresent.length !== 5) throw new Error(`REFUSED: production reads missing in ${DB}: ${JSON.stringify(pre.productionReadsPresent)}`);
  writeFileSync(join(OUT, `${PHASE}-started.json`), JSON.stringify({ at: new Date().toISOString(), mode: guard!.mode, db: DB, preflight: pre }, null, 1));
  const state: Record<string, PersonState> = PHASE === 'learn' ? {} : JSON.parse(readFileSync(join(OUT, 'people.json'), 'utf8'));
  if (PHASE === 'learn') {
    for (const p of PEOPLE) state[p.key] = { key: p.key, user: await newPerson(c.emu), lang: p.lang, sessions: {} };
    // Operator configuration of this disposable database (declared): Personal Replay is launched. The ONLY way the gate
    // changes is this owner-run command (0169); without it every Replay open answers NOT_AVAILABLE_NOW by design.
    await c.emu.owner(`SELECT * FROM replay_private.set_replay_launch_capability_v1('PERSONAL_REPLAY', 'ENABLED', 'WAIVED_BY_AUTHORIZED_GOVERNANCE',
      'ctkl-01 acceptance operator', 'synthetic acceptance scenario on a disposable database')`);
  }
  writeFileSync(join(OUT, 'people.json'), JSON.stringify(state, null, 1));
  const users = Object.values(state).map((p) => p.user);
  const records: TurnRecord[] = [];
  const t0 = Date.now();
  if (PHASE === 'recall') {
    // A later conversation: the person's Readings are indexed by meaning (the index worker) before they speak again.
    log(`index before recall: ${JSON.stringify(await waitIndexed(c.emu, state.P1.user))}`);
  }
  // The two people run IN PARALLEL, each in their own order.
  await Promise.all(PEOPLE.map((p) => runPerson(c, state[p.key], p, PHASE as 'learn' | 'recall', users, records).then(() => writeFileSync(join(OUT, 'people.json'), JSON.stringify(state, null, 1)))));
  if (PHASE === 'learn') {
    // The last turn's analysis is running; the interruption ends the process inside it. Anything else is a failure.
    const deadline = Date.now() + 600_000;
    while (Date.now() < deadline) {
      await new Promise((r) => setTimeout(r, 1000));
      const s = await analysisSettled(c.emu, users);
      if (s.settled) break;
    }
    throw new Error('the learn phase reached its end without the designed interruption (the interrupted analysis never reached its capture provider)');
  }
  const settledMs = await waitSettled(c.emu, users, 'recall end');
  log(`index after recall: ${JSON.stringify(await waitIndexed(c.emu, state.P1.user))}`);
  // P1 opens the Replay of C3 (the conversation of the correction) - the production command.
  const { ReplayService } = await import('../../../apps/api/src/replay/replay.service');
  const replay = await c.app.get(ReplayService).open(userToken(state.P1.user), { commandId: randomUUID(), sessionId: state.P1.sessions.C3 }).catch((e: Json) => ({ error: String(e?.message ?? e) }));
  writeFileSync(join(OUT, 'recall-replay.json'), JSON.stringify(replay, null, 1));
  persistCalls();
  persistLuna(); persistStreamLog(); persistReads();
  writeFileSync(join(OUT, 'recall-end.json'), JSON.stringify({ at: new Date().toISOString(), ms: Date.now() - t0, settledMs, stream: c.stream.snapshot(), streamLog: c.stream.log,
    emulator: { requests: c.emu.census.length, refusals: c.emu.refusals, errors: c.emu.errors } }, null, 1));
  await c.app.close();
  await c.emu.close();
}

// The learn phase ends by design before a clean close: its records are written before the process ends.
let lunaSink: Composition['luna'] | null = null;
let streamSink: InProcessStream | null = null;
function persistLuna(): void { if (lunaSink) writeFileSync(join(OUT, `${PHASE}-luna.json`), JSON.stringify(lunaSink, null, 1)); }
function persistStreamLog(): void { if (streamSink) writeFileSync(join(OUT, `${PHASE}-stream.json`), JSON.stringify({ snapshot: streamSink.snapshot(), log: streamSink.log }, null, 1)); }

async function main(): Promise<void> {
  if (PHASE === 'verify') {
    // The verify phase composes the same production application (the person's own reads) and makes no provider call.
    const { verify } = await import('./acceptance-verify');
    await verify({ db: DB, out: OUT, log, compose, providerAttempts: () => guard!.spend().attempts.length, mode: guard!.mode });
    return;
  }
  await learnOrRecall();
}
void phaseRecords;
main().catch((error) => { console.error(`[ctkl-01 acceptance ${PHASE}] FAILED: ${(error as Json)?.stack ?? error}`); persistCalls(); process.exitCode = 1; });
