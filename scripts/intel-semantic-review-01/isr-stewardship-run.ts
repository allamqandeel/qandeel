// RETIRED by ISR-01 (its own guard below refuses to run) and not type-checked: kept as the record of what was measured.
// INTEL-SEMANTIC-REVIEW-01 (ISR-01) ARC 1 Stage 3 - STEWARDSHIP ONLY, in process, on ONE disposable copy (operator-only;
// never a CI step; never imported by production code). Launched only by isr-w-dryrun.mjs, under isr-guard.cjs (and, in
// simulated mode, scripts/ctkl-01/simulated-openai.cjs); it refuses to start without the guard and never reads a key.
//
// It runs stewardship ONCE for the one person of the copy (ISR_DB, which isr-w-dryrun.mjs made from a byte copy and set to
// STEWARDSHIP ACTIVE) and writes, under ISR_OUT: summary.json (content-free: the adapter, the guard, requests / USD per
// role, the acts' outcomes by kind and code) and calls.json (numbers only). It writes nothing anywhere else.
//
// THE STEWARDSHIP INVOCATION IS AN INTERFACE (lane A builds the worker in parallel, apps/api/src/interpretation/stewardship/):
//   LANE_A_ENTRY   the module ISR_STEWARDSHIP_ENTRY names (default `interpretation/stewardship/stewardship.evaluation-entry`,
//                  relative to apps/api/src) exporting
//                    runStewardshipForEvaluation({ app, userId, trigger: 'EVALUATION_DRY_RUN' })
//                      -> Promise<{ signals: number, proposals: number, acts: Array<{ kind: string, outcome: string, reasonCode: string | null }> }>
//                  where `app` is the composed Nest application (the module resolves its own providers from it). The
//                  application is composed as isr-replay.ts composes it (in-process stream; every worker off by its own
//                  switch), so the STEWARDSHIP role goes through the Model Router under this guard - the paid path.
//   PLAN_WRITER    (simulated ONLY; ISR_STEWARDSHIP_PLAN = a JSON file of acts by topic id, written by isr-w-dryrun.mjs:
//                  `none`, `oracle` or the operator's own). No model and no application: each act is offered to the act writer
//                  `public.server_record_understanding_act_v1` (0281) when the database has it, else - before 0281 - to the
//                  grounded writer (0272) as its MERGE / RETIREMENT revision alone (no member moves; `writer` says which).
//                  It proves the dry-run path and the scorer with CONTROLLED stewardship answers; it is never a paid path.
// With the entry present, simulated mode runs it too (stand-in answers; ISR_STEWARDSHIP_FIXTURES registers controlled ones).
import 'reflect-metadata';
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { PostgrestEmulator } from '../ctkl-01/memory/postgrest-emulator';
import { InProcessStream } from '../ctkl-01/acceptance/in-process-stream';

if (process.env.ISR_ALLOW_RETIRED !== 'never') throw new Error('NOT RUN: this measures the separate passes 0304 retired; run it from their recovery reference (andeel-recovery-unified-pre-6a1)');
type Json = any; // eslint-disable-line @typescript-eslint/no-explicit-any
const DB = process.env.ISR_DB ?? '';
const OUT = process.env.ISR_OUT ?? '';
const CEILING_USD = Number(process.env.ISR_CEILING_USD ?? 'NaN');
const PORT = Number(process.env.CTKL_DISPOSABLE_DB?.split(':')[1] ?? 55640);
const PLAN = process.env.ISR_STEWARDSHIP_PLAN ?? '';
const FIXTURES = process.env.ISR_STEWARDSHIP_FIXTURES ?? '';
const ENTRY = process.env.ISR_STEWARDSHIP_ENTRY ?? 'interpretation/stewardship/stewardship.evaluation-entry';
const SOURCE_DB = process.env.ISR_SOURCE_DB ?? '';
if (!/^isr_[a-z0-9_]+$/u.test(DB) || !OUT) throw new Error('ISR_DB (isr_*) and ISR_OUT are required');
if (SOURCE_DB !== '' && SOURCE_DB === DB) throw new Error('NOT RUN: the stewardship copy is the source database');
if (!(CEILING_USD > 0 && CEILING_USD <= 30)) throw new Error('ISR_CEILING_USD must be in (0, 30]');
if (!/^[a-z][a-z0-9-]*(?:\/[a-z0-9.-]+)+$/u.test(ENTRY)) throw new Error('ISR_STEWARDSHIP_ENTRY is a module path under apps/api/src');
const REPO = resolve(__dirname, '..', '..');
const log = (line: string) => console.log(`[isr-01 stewardship] ${line}`);

const guard = (globalThis as Json).__CTKL01_OPENAI_GUARD__ as { mode: 'paid' | 'simulated'; disposableDb: Json; capUsd: number; spend: () => { attempts: Json[]; settledUsd: number }; selfTest: () => Promise<Json>; run: { blocked: string[] } } | undefined;
if (!guard || !(globalThis as Json).__ISR01_GUARD__) throw new Error('NOT RUN: scripts/intel-semantic-review-01/isr-guard.cjs is not loaded');
if (!guard.disposableDb || guard.disposableDb.port !== PORT) throw new Error('NOT RUN: the guard was not given the ISR-01 disposable database');
if (guard.mode === 'paid' && (PLAN !== '' || FIXTURES !== '')) throw new Error('NOT RUN: a plan or fixtures are for simulated mode only');

Object.assign(process.env, {
  REDIS_URL: 'redis://in-process-stand-in.invalid', RUNTIME_EVENT_POLL_MS: '250', READING_EMBEDDINGS: 'openai',
  AI_USAGE_OPERATIONS_DISABLED: 'true', PRIVACY_MAINTENANCE_DISABLED: 'true', INTRODUCTIONS_FORWARD_DISPATCH_DISABLED: 'true',
  INTRODUCTION_MEDIA_ERASURE_DISABLED: 'true', VOICE_REPLY_SPEECH_SWEEP_DISABLED: 'true', PUSH_DISPATCH_DISABLED: 'true',
});

// ------------------------------------------------------------------------------------------------ provider requests by role
interface Call { n: number | null; role: string; at: number; bytes: number; refusedByCeiling?: true }
const calls: Call[] = [];
const spentUsd = (): number => {
  const attempts = new Map(guard.spend().attempts.map((a: Json) => [a.n, a]));
  return calls.reduce((s, c) => { const a: Json = c.n === null ? undefined : attempts.get(c.n); return s + (a ? Number(a.actualUsd ?? a.reservationUsd) : 0); }, 0);
};
// F-2 (0284): the stewardship topic vectors' embeddings carry one constant purpose header (apps/api reading-embedder.ts).
const EMBEDDING_PURPOSE_HEADER = 'x-andeel-embedding-purpose';
function embeddingPurposeOf(init: Json): string | null {
  const headers = init?.headers;
  if (!headers) return null;
  if (typeof headers.get === 'function') return headers.get(EMBEDDING_PURPOSE_HEADER);
  const entries: [string, unknown][] = Array.isArray(headers) ? headers : Object.entries(headers);
  const hit = entries.find(([k]) => String(k).toLowerCase() === EMBEDDING_PURPOSE_HEADER);
  return hit ? String(hit[1]) : null;
}
function installProviderTagger(): void {
  const below = globalThis.fetch;
  globalThis.fetch = (async (input: Json, init: Json = {}) => {
    const url = typeof input === 'string' ? input : String(input?.url ?? input);
    if (!url.startsWith('https://api.openai.com/')) return below(input, init);
    let body: Json = {};
    try { body = JSON.parse(String(init.body ?? '{}')); } catch { /* the guard refuses it */ }
    const role = url.endsWith('/v1/embeddings') ? (embeddingPurposeOf(init) === 'stewardship-topic-v1' ? 'STEWARDSHIP_TOPIC_EMBEDDING' : 'INDEX_EMBEDDING') : (body?.text?.format?.name ? String(body.text.format.name).toUpperCase() : 'LUNA_REPLY');
    if (spentUsd() >= CEILING_USD) { calls.push({ n: null, role, at: Date.now(), bytes: 0, refusedByCeiling: true }); throw new Error('ISR01_STEWARDSHIP_CEILING_REACHED'); }
    const before = guard.spend().attempts.length;
    const pending = below(input, init);
    calls.push({ n: guard.spend().attempts[before]?.n ?? null, role, at: Date.now(), bytes: Buffer.byteLength(String(init.body ?? ''), 'utf8') });
    return pending;
  }) as typeof fetch;
}
function persistCalls(): Json[] {
  const attempts = new Map(guard!.spend().attempts.map((a: Json) => [a.n, a]));
  const rows = calls.map((c) => { const a: Json = c.n === null ? undefined : attempts.get(c.n); return { ...c, usd: a ? (a.actualUsd ?? a.reservationUsd) : null, settled: a?.settled ?? false, usage: a?.usage ?? null, httpStatus: a?.httpStatus ?? null, ms: a?.totalMs ?? null }; });
  writeFileSync(join(OUT, 'calls.json'), JSON.stringify(rows, null, 1));
  return rows;
}

// ------------------------------------------------------------------------------------------------ the two adapters
const entryFile = () => ['.ts', '.js'].map((x) => join(REPO, 'apps', 'api', 'src', `${ENTRY}${x}`)).find((f) => existsSync(f)) ?? null;

async function laneAEntry(emu: PostgrestEmulator, user: string): Promise<Json> {
  if (guard!.mode === 'simulated') {
    const { registerAcceptanceSimulatedBuilders } = await import('../ctkl-01/acceptance/simulated-builders');
    registerAcceptanceSimulatedBuilders();
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    if (FIXTURES) log(`controlled fixtures for ${require(resolve(FIXTURES)).register((globalThis as Json).__CTKL01_SIMULATED_BUILDERS__).join(', ')}`);
  }
  const { Test } = await import('@nestjs/testing');
  const { AppModule } = await import('../../apps/api/src/app.module');
  const { RedisStreamsTransport } = await import('../../apps/api/src/runtime-events/redis-streams.transport');
  const { RedisPostResponseConsumer } = await import('../../apps/api/src/post-response-intelligence/redis-post-response-consumer');
  const stream = new InProcessStream(join(OUT, 'stream-journal.json'), `stewardship-${process.pid}-${randomUUID().slice(0, 8)}`);
  const ref = await Test.createTestingModule({ imports: [AppModule] }).overrideProvider(RedisStreamsTransport).useValue(stream).overrideProvider(RedisPostResponseConsumer).useValue(stream).compile();
  const app = ref.createNestApplication({ logger: ['error', 'warn'] });
  await app.init();
  try {
    const entry = await import(entryFile()!);
    if (typeof entry.runStewardshipForEvaluation !== 'function') throw new Error(`NOT RUN: ${ENTRY} does not export runStewardshipForEvaluation`);
    const result: Json = await entry.runStewardshipForEvaluation({ app, userId: user, trigger: 'EVALUATION_DRY_RUN' });
    return { signals: Number(result?.signals ?? 0), proposals: Number(result?.proposals ?? 0),
      // content-free: how many episodes were replayed, each run's outcome, and the refusal codes
      episodes: Number(result?.episodes ?? 0), runs: result?.runs ?? {}, refused: (Array.isArray(result?.refused) ? result.refused : []).map(String),
      acts: (Array.isArray(result?.acts) ? result.acts : []).map((a: Json) => ({ kind: String(a.kind), outcome: String(a.outcome), reasonCode: a.reasonCode ?? null })),
      // the world before the run, pair by pair (the duplicate signal's ingredients; ids and numbers)
      pairs: Array.isArray(result?.pairs) ? result.pairs : [],
      // F-2: every topic in force before the run (ids and numbers) and each run's topic-vector step (counts and codes)
      topics: Array.isArray(result?.topics) ? result.topics : [],
      topicVectors: Array.isArray(result?.topicVectors) ? result.topicVectors : [],
      // amendment 7 (0286): each run's consideration memory (counts and codes)
      considerations: Array.isArray(result?.considerations) ? result.considerations : [],
      // what became of each signal (ids and codes only; the entry's `decisions`, absent before it existed)
      decisions: (Array.isArray(result?.decisions) ? result.decisions : []).map((d: Json) => ({ signal: String(d.signal),
        threadIds: (Array.isArray(d.threadIds) ? d.threadIds : []).map(String), outcome: String(d.outcome), code: d.code ?? null,
        ...(d.judgement === undefined ? {} : { judgement: d.judgement ?? null }) })) };
  } finally { await app.close(); void emu; }
}

/** Simulated only: the controlled plan, offered to the act writer (0281) or, before it, to the grounded writer (0272). */
async function planWriter(emu: PostgrestEmulator, user: string): Promise<Json> {
  const plan = JSON.parse(readFileSync(resolve(PLAN), 'utf8')) as { schema: string; acts: Json[] };
  if (plan.schema !== 'ISR01_STEWARDSHIP_PLAN_V1' || !Array.isArray(plan.acts)) throw new Error('NOT RUN: not an ISR01_STEWARDSHIP_PLAN_V1 plan');
  const [{ present }] = await emu.owner("SELECT to_regprocedure('public.server_record_understanding_act_v1(uuid,jsonb)') IS NOT NULL AS present");
  const writer = present ? 'ACT_WRITER_0281' : 'GROUNDED_WRITER_0272_KIND_REVISION_ONLY';
  const head = async (thread: string) => (await emu.owner('SELECT cognition_private.revision_head_v1($1) AS h', [thread]))[0]?.h ?? null;
  // 0283 (F-1): a STEWARDSHIP act is the work of the episode whose end triggered its run, and must name it. The plan is
  // written as the work of the person's latest ended episode (the dry run's episodes are derived and ended in step 4b).
  const [{ episode }] = await emu.owner("SELECT (SELECT e.id FROM cognition_private.conversation_episodes e WHERE e.user_id = $1 AND e.boundary_at IS NOT NULL ORDER BY e.boundary_at DESC, e.id DESC LIMIT 1) AS episode", [user]);
  if (present && !episode) throw new Error('NOT RUN: the copy holds no ended episode of the person, and a STEWARDSHIP act must name one (0283)');
  const acts: Json[] = [];
  for (const act of plan.acts) {
    const item = { itemId: randomUUID(), responsibility: 'STEWARDSHIP', itemClass: act.kind === 'MERGE' ? 'IDENTITY' : 'KNOWLEDGE', itemKind: act.kind === 'MERGE' ? 'TOPIC_IDENTITY' : 'TOPIC_RETIREMENT',
      references: act.evidenceCuId ? [{ cuId: act.evidenceCuId, owner: 'STATED' }] : [], promptVersion: 'isr-01-stewardship-plan-v1' };
    try {
      if (present) {
        const threads = [act.threadId, act.intoThreadId].filter(Boolean);
        const basis: Record<string, string | null> = {}; for (const t of threads) basis[t] = await head(t);
        const [r] = await emu.asService('SELECT * FROM public.server_record_understanding_act_v1($1, $2::jsonb)', [user, JSON.stringify({
          actId: randomUUID(), kind: act.kind === 'RETIRE' ? 'RETIRE' : act.kind, author: 'STEWARDSHIP', reasonCode: act.reasonCode ?? 'ISR_W_DRYRUN_PLAN', basis,
          threadId: act.threadId, ...(act.intoThreadId ? { intoThreadId: act.intoThreadId } : {}), evidence: { item, statement: null }, episodeId: episode,
          promptVersion: 'isr-01-stewardship-plan-v1', model: 'harness-plan', reasoningEffort: 'none' })]);
        acts.push({ kind: act.kind, outcome: String(r?.outcome ?? 'UNKNOWN'), reasonCode: r?.reason_code ?? null });
      } else {
        const revision = { revisionId: randomUUID(), kind: act.kind === 'RETIRE' ? 'RETIREMENT' : 'MERGE', author: 'STEWARDSHIP', reasonCode: act.reasonCode ?? 'ISR_W_DRYRUN_PLAN', threadId: act.threadId,
          ...(act.intoThreadId ? { relatedThreadId: act.intoThreadId } : {}), basisRevisionId: await head(act.threadId), evidenceItemId: item.itemId,
          promptVersion: 'isr-01-stewardship-plan-v1', model: 'harness-plan', reasoningEffort: 'none' };
        const [r] = await emu.asService('SELECT outcome, reason_code FROM public.server_record_grounded_revision_v1($1, $2::jsonb, NULL, $3::jsonb)', [user, JSON.stringify(item), JSON.stringify(revision)]);
        acts.push({ kind: act.kind, outcome: String(r?.outcome ?? 'UNKNOWN'), reasonCode: r?.reason_code ?? null });
      }
    } catch (error) {
      acts.push({ kind: act.kind, outcome: 'ERROR', reasonCode: String((error as Json)?.message ?? error).split('\n')[0].replace(/[^A-Z0-9_]/gu, '_').slice(0, 64) });
    }
  }
  return { writer, signals: null, proposals: plan.acts.length, acts };
}

// ------------------------------------------------------------------------------------------------ the run
async function main(): Promise<void> {
  const self = await guard!.selfTest();
  if (!self.allBlocked) throw new Error('NOT RUN: the guard self-test let a forbidden destination through');
  const selfTestBlocked = guard!.run.blocked.length;
  installProviderTagger();
  const emu = new PostgrestEmulator(`postgres://postgres:postgres@127.0.0.1:${PORT}/${DB}`, { passThrough: true, prefixes: ['isr_'], poolMax: 8 });
  emu.install();
  const users = await emu.owner('SELECT id FROM auth.users');
  if (users.length !== 1) throw new Error('NOT RUN: the copy does not hold exactly one person');
  const user = users[0].id as string;
  const [{ mode }] = await emu.owner("SELECT mode FROM public.server_activation_mode_v1($1, 'STEWARDSHIP')", [user]);
  if (mode !== 'ACTIVE') throw new Error('NOT RUN: STEWARDSHIP is not ACTIVE for the person of the copy');
  const git = (a: string[]) => execFileSync('git', ['-C', REPO, ...a], { encoding: 'utf8' }).trim();
  const clean = git(['status', '--porcelain', '--untracked-files=no', '--', 'apps', 'packages', 'database', 'scripts']) === '';
  if (guard!.mode === 'paid' && !clean) throw new Error('REFUSED: uncommitted changes; a paid run must name a committed head');
  const hasEntry = entryFile() !== null;
  let adapter: string; let result: Json;
  if (hasEntry && PLAN === '') { adapter = 'LANE_A_ENTRY'; result = await laneAEntry(emu, user); }
  else if (guard!.mode === 'simulated' && PLAN !== '') { adapter = 'PLAN_WRITER'; result = await planWriter(emu, user); }
  else throw new Error(`NOT RUN: STEWARDSHIP_ENTRY_ABSENT - lane A's ${ENTRY} is not in this worktree${guard!.mode === 'simulated' ? ' (a simulated run may use --plan)' : ''}`);
  const rows = persistCalls();
  const byRole: Record<string, Json> = {};
  for (const r of rows) {
    const b = (byRole[r.role] ??= { requests: 0, refused: 0, usd: 0, input: 0, output: 0, ms: 0 });
    if (r.refusedByCeiling) { b.refused += 1; continue; }
    b.requests += 1; b.usd += Number(r.usd ?? 0); b.ms += Number(r.ms ?? 0); b.input += Number(r.usage?.input ?? 0); b.output += Number(r.usage?.output ?? 0);
  }
  const blocked: Record<string, number> = {};
  for (const b of guard!.run.blocked.slice(selfTestBlocked)) blocked[b] = (blocked[b] ?? 0) + 1;
  const outcomes: Record<string, number> = {};
  for (const a of result.acts as Json[]) { const k = `${a.kind}:${a.outcome}${a.reasonCode ? `:${a.reasonCode}` : ''}`; outcomes[k] = (outcomes[k] ?? 0) + 1; }
  writeFileSync(join(OUT, 'summary.json'), JSON.stringify({ tool: 'W_DRYRUN', mode: guard!.mode, architecture: 'STEWARDSHIP_ONLY', profile: 'stewardship-only', adapter,
    ...(result.writer ? { writer: result.writer } : {}), head: git(['rev-parse', 'HEAD']), clean, db: DB,
    guard: { mode: guard!.mode, capUsd: guard!.capUsd, ceilingUsd: CEILING_USD, selfTestAllBlocked: self.allBlocked === true, blocked },
    episodes: result.episodes ?? null, runs: result.runs ?? null,
    refused: result.refused ? Object.fromEntries([...new Set(result.refused as string[])].map((code) => [code, (result.refused as string[]).filter((x) => x === code).length])) : null,
    signals: result.signals, proposals: result.proposals, acts: result.acts.length, outcomes,
    bySignal: (result.decisions ?? []).reduce((m: Json, d: Json) => { const k = `${d.signal}:${d.outcome}${d.code ? `:${d.code}` : ''}`; m[k] = (m[k] ?? 0) + 1; return m; }, {}),
    decisions: result.decisions ?? [], pairs: result.pairs ?? [], topics: result.topics ?? [], topicVectors: result.topicVectors ?? [], considerations: result.considerations ?? [], byRole, usd: rows.reduce((s, r) => s + Number(r.usd ?? 0), 0),
    guardSettledUsd: guard!.spend().settledUsd }, null, 1));
  log(`${adapter}: ${result.acts.length} act(s); ${JSON.stringify(outcomes)}; USD ${spentUsd().toFixed(6)}`);
  await emu.close();
}
main().then(() => setTimeout(() => process.exit(0), 100).unref(), (error) => { console.error(`[isr-01 stewardship] FAILED: ${(error as Json)?.message ?? error}`); try { persistCalls(); } catch { /* nothing */ } process.exit(1); });
