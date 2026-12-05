// SUPERSEDED by scripts/ctkl-01/ctkl-usefulness-assemble.ts (CTKL-01 Task 6 C, migration 0227): this script is the record of
// the 18.3b run (head 081aa342) and runs only on a chain WITHOUT 0227 - it calls get_my_reading_context_v4 as the client role
// (0227 revokes v4 from every client role) and passes the retired k. The successor reproduces its k = 0 / 1 / 8 / 16 modes.
// CROSS-TOPIC-KNOWLEDGE-LINKS-01 (CTKL-01) — END-TO-END semantic retrieval verification, PHASE 1: ASSEMBLE (operator-only;
// never a CI step; never imported by production code). No provider, no key, no guard: the loopback disposable database
// only (127.0.0.1:55561; never :55492). The Product Owner (2026-12-05): "E2E through the DB and context assembly with real
// Luna"; k = 1 is provisional - "preserve and report the evidence comparing larger k values, particularly for queries with
// multiple genuinely relevant historical Readings and no lexical overlap". Phase 2 (the `e2e` stage of ctkl-eval.ts, under
// the unchanged openai-guard.cjs) sends the EXACT requests written here to GPT-6 Luna.
//
//   node node_modules/ts-node/dist/bin.js --project apps/api/tsconfig.json scripts/ctkl-01/ctkl-e2e-assemble.ts \
//        --db=ctkle2e --vectors=<calibration-vectors-*.json> --out=<requests.json> [--copy-to=<dir>[,<dir>...]]
//   (TS_NODE_TRANSPILE_ONLY=true; the database must be fresh: fresh-chain.cjs, every migration except 0216)
//
// 1. SEEDS one synthetic person: every CURRENT Reading of semantic-calibration-corpus.json as an ACTIVE hypothesis (the
//    13 SUPERSEDED Readings are not inserted: no read may offer them), its index terms exactly as the Reading-terms door
//    indexes a Reading (memoryIndexTerms(statement, keys); this corpus has NO retrieval keys - they are generation-model
//    text - so the lexical door sees the statement's own words only), and its REAL text-embedding-3-small 768-d vector
//    (already paid: the calibration vectors file) through the production writer server_record_reading_embeddings_v1
//    (service_role; contentSha256 of the exact statement, the embedding text when there are no keys). The Readings are
//    HISTORICAL: formed and last revised in six earlier conversations 50 - 200 days ago, before the person's previous
//    conversation (7 days ago), so the recency door of the current conversation is empty by construction. No Memories,
//    no topics, no relationships: the evidence, topic and related doors are empty - declared.
// 2. BUILDS, per selected turn and per k, the REAL HypothesisReasoningContextService (TS source) over the REAL
//    HypothesisService and HypothesisRepository, whose PostgREST transport is replaced by the same call executed as SQL
//    under the person's own authenticated role (rpc/get_my_reading_context_v4, rpc/hypothesis_evidence_reliance_v1);
//    the confidence / signal / evidence reads are adapters with the proof's SQL (all empty for this person). The meaning
//    door is the REAL readingQueryEmbedding(embedder, timeout, k) whose embedder returns the stored REAL query vector of
//    that exact query text (declared: the vector was paid in the calibration run, not re-embedded). k = 0 = the door
//    closed (UNCALIBRATED, the production behaviour with READING_MEANING_DOOR_LIMIT unset) - a lexical-only baseline.
// 3. ASSEMBLES the exact reply request as the conversation orchestrator does: the production safety gate, the FAST /
//    DEEP route, the Behavioral Runtime text guidance (default preferences), the Recommendation grounding, the locale
//    and the ONE QIR-004 IntegratedContextBudgetAssemblerService. Writes every request (synthetic) and the per-(turn, k)
//    diagnostics to --out.
import 'reflect-metadata';
import { createHash, randomUUID } from 'node:crypto';
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { HypothesisReasoningContextService } from '../../apps/api/src/hypothesis/hypothesis-reasoning-context.service';
import { HypothesisService } from '../../apps/api/src/hypothesis/hypothesis.service';
import { HypothesisRepository } from '../../apps/api/src/hypothesis/hypothesis.repository';
import { readingQueryEmbedding } from '../../apps/api/src/hypothesis/reading-query-embedding';
import { DEFAULT_READING_CONTEXT_BUDGETS } from '../../apps/api/src/hypothesis/reading-context-budget';
import { readingQueryText, type ReadingEmbedder } from '../../apps/api/src/model-router/embeddings/reading-embedder';
import { OPENAI_EMBEDDING_MODEL } from '../../apps/api/src/model-router/providers/openai/openai-client';
import { memoryIndexTerms } from '../../apps/api/src/memory/memory-retrieval-terms';
import { projectEligibleEvidence } from '../../apps/api/src/memory/evidence.service';
import { IntegratedContextBudgetAssemblerService } from '../../apps/api/src/intelligence-runtime/integrated-context-budget-assembler.service';
import { TelemetryService } from '../../apps/api/src/observability/telemetry.service';
import { CorrelationService } from '../../apps/api/src/observability/correlation.service';
import { BehavioralResponsePolicyService } from '../../apps/api/src/conversation/behavioral-response-policy.service';
import { RecommendationGroundingService } from '../../apps/api/src/recommendation/recommendation-grounding.service';
import { resolveConversationLocale } from '../../apps/api/src/conversation/conversation-turn-locale';
import { DEFAULT_INTERACTION_PREFERENCES } from '../../apps/api/src/interaction-preferences/interaction-preferences.types';
import { decideFastDeepRoute } from '../../apps/api/src/intelligence-runtime/fast-deep-runtime-decision-policy-v2';
import { SafetyResponseGateService } from '../../apps/api/src/conversation/safety-response-gate.service';
import { estimateInputTokens } from '../../apps/api/src/model-router/input-token-estimate';
// eslint-disable-next-line @typescript-eslint/no-var-requires
const { Client } = require('pg');

type Json = any; // eslint-disable-line @typescript-eslint/no-explicit-any
const args = Object.fromEntries(process.argv.slice(2).map((a) => { const m = /^--([a-z-]+)=(.*)$/u.exec(a); if (!m) throw new Error(`unknown argument ${a}`); return [m[1], m[2]]; }));
const DB = args.db ?? 'ctkle2e';
if (!/^[a-z0-9_]+$/u.test(DB)) throw new Error('--db must be a plain database name');
const BASE = 'postgres://postgres:postgres@127.0.0.1:55561'; // the disposable cluster only
if (!args.vectors || !args.out) throw new Error('--vectors=<calibration-vectors-*.json> and --out=<requests.json> are required');
const KS = [0, 1, 8, 16];
const TIME_ZONE = 'Africa/Cairo'; // a declared synthetic zone (D-CTKL-05: one clock per context)
const MODEL = OPENAI_EMBEDDING_MODEL;
const DIMS = 768;
const log = (line: string) => console.log(`[ctkl-01 e2e-assemble] ${line}`);
const sha256 = (text: string) => createHash('sha256').update(text, 'utf8').digest('hex');
const iso = (v: unknown) => (v instanceof Date ? v.toISOString() : v);

// ------------------------------------------------------------------------------------------------ corpus and query set
interface Reading { id: string; topic: string; lang: string; era: string; status: string; text: string }
interface Query { id: string; lang: string; category: string; text: string; gold: string[]; hardNegatives: string[]; why: string }
const corpus = JSON.parse(readFileSync(join(__dirname, 'semantic-calibration-corpus.json'), 'utf8')) as { readings: Reading[]; queries: Query[] };
const vectorsFile = JSON.parse(readFileSync(args.vectors, 'utf8'));
if (vectorsFile.dimensions !== DIMS || vectorsFile.model !== MODEL) throw new Error('the vectors file is not text-embedding-3-small at 768 dimensions');
const vectors = vectorsFile.vectors as Record<string, number[]>;
const byId = new Map(corpus.readings.map((r) => [r.id, r]));
const current = corpus.readings.filter((r) => r.status === 'CURRENT');

// The lexical-overlap proxy, VERBATIM from semantic-acquisition-evaluate.mjs (the populations must be the same turns).
const STOP = new Set(['انا', 'انت', 'هو', 'هي', 'احنا', 'في', 'من', 'علي', 'على', 'الي', 'الى', 'عن', 'مع', 'ده', 'دي', 'دا', 'كان', 'كانت', 'اللي', 'التي', 'الذي', 'هذا', 'هذه', 'ذلك', 'لكن', 'بس', 'كل', 'لما', 'عشان', 'لان', 'يعني', 'مش', 'لا', 'ما', 'قد', 'لم', 'لن', 'the', 'and', 'for', 'with', 'that', 'this', 'was', 'are', 'his', 'her', 'she', 'him', 'you', 'not', 'but', 'has', 'have', 'had', 'from', 'about']);
function tokens(text: string): Set<string> {
  const t = text.normalize('NFC').replace(/[ً-ٰٟـ]/gu, '').replace(/[أإآ]/gu, 'ا').replace(/ى/gu, 'ي').replace(/ة/gu, 'ه').toLowerCase();
  return new Set((t.match(/[\p{L}]+/gu) ?? []).map((w) => w.replace(/^(?:وال|فال|بال|لل|ال|و|ف|ب)(?=\p{L}{3,})/u, '')).filter((w) => w.length >= 3 && !STOP.has(w)));
}
const overlaps = (a: string, b: string) => { const tb = tokens(b); for (const w of tokens(a)) if (tb.has(w)) return true; return false; };
const reachableOf = (q: Query) => q.gold.filter((id) => byId.get(id)?.status === 'CURRENT');
const multiNoLex = corpus.queries.filter((q) => { const r = reachableOf(q); return r.length >= 2 && r.every((id) => !overlaps(q.text, byId.get(id)!.text)); });
const unrelated = corpus.queries.filter((q) => q.category === 'UNRELATED').slice(0, 4);
const singleLex = corpus.queries.filter((q) => q.category !== 'UNRELATED' && reachableOf(q).length === 1 && overlaps(q.text, byId.get(reachableOf(q)[0])!.text)).slice(0, 4);
const selected: Array<Query & { population: string }> = [
  ...multiNoLex.map((q) => ({ ...q, population: 'MULTI_NO_LEX' })),
  ...unrelated.map((q) => ({ ...q, population: 'UNRELATED' })),
  ...singleLex.map((q) => ({ ...q, population: 'SINGLE_GOLD_LEXICAL' })),
];
for (const q of selected) if (!vectors[q.id]) throw new Error(`no stored query vector for ${q.id}`);
for (const r of current) if (!vectors[r.id]) throw new Error(`no stored vector for ${r.id}`);

// Deterministic synthetic history: each topic belongs to one of six earlier conversations; OLD-era Readings formed earlier.
const SESSION_DAYS = [200, 170, 140, 110, 80, 50];
const PREVIOUS_DAYS = 7;
const topics = [...new Set(corpus.readings.map((r) => r.topic))];
const sessionIndexOf = (topic: string) => topics.indexOf(topic) % SESSION_DAYS.length;
const DOMAIN = (topic: string) => (/^(family|sibling|wedding|friendships|loan-to-friend|past-breakup|family-nephew)/u.test(topic) ? 'RELATIONSHIP'
  : /^(work|old-job|mentor)/u.test(topic) ? 'WORK' : /^(studies|exam|learning|exercise|diet)/u.test(topic) ? 'GOAL' : 'GENERAL');

// ------------------------------------------------------------------------------------------------ the database
const client = new Client({ connectionString: `${BASE}/${DB}` });
const q = (sql: string, values: unknown[] = []) => client.query(sql, values);
let chain: Promise<unknown> = Promise.resolve();
const serial = <T>(fn: () => Promise<T>): Promise<T> => { const p = chain.then(fn, fn); chain = p.catch(() => undefined); return p; };
/** One read as the person through the role PostgREST switches to (their own claims), in its own transaction. */
const asPerson = (user: string, sql: string, values: unknown[]) => serial(async () => {
  await q('BEGIN');
  try {
    await q('SET LOCAL ROLE authenticated');
    await q("SELECT set_config('request.jwt.claims', $1, true)", [JSON.stringify({ sub: user, role: 'authenticated' })]);
    const out = (await q(sql, values)).rows;
    await q('COMMIT');
    return out;
  } catch (error) { await q('ROLLBACK'); throw error; }
});
const timings: Json = {};

async function seed() {
  const user = randomUUID();
  await q('INSERT INTO auth.users(id) VALUES ($1)', [user]);
  const sessions = SESSION_DAYS.map(() => randomUUID());
  const previous = randomUUID();
  const now = randomUUID();
  for (const s of [...sessions, previous, now]) await q("INSERT INTO public.conversation_sessions (id, user_id, status, channel) VALUES ($1, $2, 'ACTIVE', 'TEXT')", [s, user]);
  const ids = new Map<string, string>(); // corpus id -> hypothesis id
  for (const r of current) {
    const id = randomUUID();
    ids.set(r.id, id);
    await q(`INSERT INTO public.hypotheses (id, user_id, statement, type, domain, scope, origin, status, version, supporting_evidence_ids, contradicting_evidence_ids, assumptions)
             VALUES ($1, $2, $3, 'INTERPRETIVE', $4, $5, 'SYSTEM_GENERATED', 'ACTIVE', 1, '{}', '{}', '{}')`,
    [id, user, r.text, DOMAIN(r.topic), `CONVERSATION_SESSION:${sessions[sessionIndexOf(r.topic)]}`]);
    for (const term of memoryIndexTerms(r.text, [])) await q('INSERT INTO public.reading_retrieval_terms (hypothesis_id, user_id, term) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING', [id, user, term]);
  }
  // The history (fixture surgery with triggers aside): conversations' start instants, then each Reading formed and last
  // revised inside its conversation's day (+ a deterministic offset of minutes), all before the previous conversation.
  await q('BEGIN');
  await q("SET LOCAL session_replication_role = 'replica'");
  for (const [i, s] of sessions.entries()) await q('UPDATE public.conversation_sessions SET created_at = clock_timestamp() - make_interval(days => $2) WHERE id = $1', [s, SESSION_DAYS[i]]);
  await q('UPDATE public.conversation_sessions SET created_at = clock_timestamp() - make_interval(days => $2) WHERE id = $1', [previous, PREVIOUS_DAYS]);
  for (const [n, r] of current.entries()) {
    const days = SESSION_DAYS[sessionIndexOf(r.topic)];
    await q(`UPDATE public.hypotheses SET created_at = clock_timestamp() - make_interval(days => $2) + make_interval(mins => $3),
               updated_at = clock_timestamp() - make_interval(days => $2) + make_interval(mins => $3 + 30) WHERE id = $1`, [ids.get(r.id), days, n]);
  }
  await q('COMMIT');
  // The vectors through the production writer, as the index worker writes them (service_role; batches of 64).
  let written = 0;
  for (let i = 0; i < current.length; i += 64) {
    const batch = current.slice(i, i + 64).map((r) => ({ hypothesisId: ids.get(r.id), contentSha256: sha256(r.text), embedding: vectors[r.id] }));
    await q('BEGIN');
    await q('SET LOCAL ROLE service_role');
    const [{ n }] = (await q('SELECT public.server_record_reading_embeddings_v1($1, $2, $3, $4::jsonb) AS n', [user, MODEL, DIMS, JSON.stringify(batch)])).rows;
    await q('COMMIT');
    written += Number(n);
  }
  const counts = (await q(`SELECT (SELECT count(*) FROM public.hypotheses WHERE user_id = $1)::int AS readings, (SELECT count(*) FROM public.reading_embeddings WHERE user_id = $1)::int AS vectors,
    (SELECT count(*) FROM public.reading_retrieval_terms WHERE user_id = $1)::int AS terms, (SELECT current_setting('server_version')) AS pg,
    (SELECT data_type FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'reading_embeddings' AND column_name = 'embedding') AS storage`, [user])).rows[0];
  if (written !== current.length || counts.vectors !== current.length) throw new Error(`the writer recorded ${written} of ${current.length} vectors`);
  return { user, now, previous, sessions, ids, counts };
}

// ------------------------------------------------------------------------------------------------ the production services
function serviceFor(user: string, k: number) {
  // The REAL repository; its PostgREST transport executes each rpc as the same SQL under the person's role.
  const dataApi = {
    request: async (_token: string, path: string, init: Json = {}) => {
      const body = init.body ? JSON.parse(init.body) : {};
      if (path === 'rpc/get_my_reading_context_v4') {
        const t0 = performance.now();
        const rows = await asPerson(user, 'SELECT * FROM public.get_my_reading_context_v4($1, $2, $3, $4, $5, $6, $7)',
          [body.p_session_id, body.p_terms, body.p_query_embedding, body.p_embedding_model, body.p_embedding_dimensions, body.p_meaning_limit, body.p_door_limit]);
        timings.readMs = Number((performance.now() - t0).toFixed(1));
        timings.terms = body.p_terms;
        return rows.map((r: Json) => ({ ...r, created_at: iso(r.created_at), updated_at: iso(r.updated_at), conversation_started_at: r.conversation_started_at === null ? null : iso(r.conversation_started_at) }));
      }
      if (path === 'rpc/hypothesis_evidence_reliance_v1') return asPerson(user, 'SELECT hypothesis_id, hypothesis_version, evidence_change FROM public.hypothesis_evidence_reliance_v1($1::uuid[])', [body.p_hypothesis_ids]);
      throw new Error(`e2e transport: unexpected path ${path.slice(0, 60)}`);
    },
  };
  const repository = new HypothesisRepository(dataApi as never, {} as never);
  const evidence = {
    listEligibleForUser: async (userId: string) => projectEligibleEvidence(userId, (await asPerson(user, `SELECT m.id, m.user_id, m.scope, m.type, m.content, m.source, m.confidence, m.importance, m.status, m.version, m.created_at, m.updated_at, m.expires_at, m.supersedes_memory_id, s.subject
        FROM public.memories m LEFT JOIN public.memory_subject_attributions s ON s.memory_id = m.id AND s.user_id = m.user_id
       WHERE m.user_id = $1 AND m.status = 'ACTIVE' AND (m.expires_at IS NULL OR m.expires_at > CURRENT_TIMESTAMP) ORDER BY m.updated_at DESC, m.id DESC LIMIT 64`, [userId]))
      .map((r: Json) => ({ ...r, created_at: iso(r.created_at), updated_at: iso(r.updated_at), expires_at: r.expires_at === null ? null : iso(r.expires_at) })), new Date()).slice(0, 64),
  };
  const hypotheses = new HypothesisService(repository, evidence as never);
  const confidence = {
    listExactVersionsForTargets: async (_token: string, userId: string, targets: Array<{ id: string; version: number }>) => targets.length === 0 ? [] : asPerson(user, `SELECT * FROM public.confidence_evaluations WHERE user_id = $1 AND target_type = 'HYPOTHESIS' AND provenance = 'QANDEEL_CONFIDENCE_RUNTIME'
        AND (target_id, target_version) IN (SELECT unnest($2::uuid[]), unnest($3::int[])) ORDER BY created_at DESC, id ASC LIMIT 1024`, [userId, targets.map((t) => t.id), targets.map((t) => t.version)]),
  };
  const signals = {
    readOpenDiscussionFocus: async (_token: string, userId: string) => (await asPerson(user, 'SELECT hypothesis_id, hypothesis_version, opened_at FROM public.understanding_discussion_focus WHERE user_id = $1 AND closed_at IS NULL LIMIT 1', [userId]))
      .map((r: Json) => ({ ...r, opened_at: iso(r.opened_at) }))[0] ?? null,
    listUnderReview: async (_token: string, userId: string, ids: readonly string[]) => new Set((await asPerson(user, "SELECT hypothesis_id FROM public.understanding_contests WHERE user_id = $1 AND lifecycle = 'UNDER_REVIEW' AND hypothesis_id = ANY($2::uuid[])", [userId, [...ids]])).map((r: Json) => r.hypothesis_id)),
  };
  // The meaning door: the REAL query path; the embedder returns the stored REAL vector of that exact query text.
  const embedder: ReadingEmbedder = {
    configuration: { model: MODEL, dimensions: DIMS } as never,
    embed: async (texts) => texts.map((text) => {
      const match = selected.find((x) => readingQueryText(x.text) === text);
      if (!match) throw new Error('e2e embedder: no stored vector for this text');
      timings.embedded = (timings.embedded ?? 0) + 1;
      return vectors[match.id];
    }),
  };
  const queryEmbedding = readingQueryEmbedding(embedder, 1_000, k === 0 ? null : k);
  return new HypothesisReasoningContextService(hypotheses, evidence as never, confidence as never, signals as never, queryEmbedding, DEFAULT_READING_CONTEXT_BUDGETS);
}

// ------------------------------------------------------------------------------------------------ main
async function main() {
  await client.connect();
  await q("SET statement_timeout = '120s'");
  const existing = (await q('SELECT count(*)::int AS n FROM public.hypotheses')).rows[0].n;
  if (existing !== 0) throw new Error(`the database ${DB} is not fresh (${existing} hypotheses): rebuild it with fresh-chain.cjs`);
  const person = await seed();
  log(`seeded: ${JSON.stringify(person.counts)}`);
  const nameOf = new Map([...person.ids].map(([cid, hid]) => [hid, cid]));
  const telemetry = new TelemetryService(new CorrelationService());
  const assembler = new IntegratedContextBudgetAssemblerService(telemetry);
  const policy = new BehavioralResponsePolicyService();
  const grounding = new RecommendationGroundingService();
  const safetyGate = new SafetyResponseGateService();
  const turns: Json[] = [];
  for (const query of selected) {
    const reachable = reachableOf(query);
    const hardNegatives = query.hardNegatives.filter((id) => byId.get(id)?.status === 'CURRENT');
    const context = [{ role: 'USER' as const, content: query.text }];
    const selection = decideFastDeepRoute(query.text);
    const safety = safetyGate.evaluate(query.text, context);
    const perK: Json = {};
    for (const k of KS) {
      Object.keys(timings).forEach((key) => delete timings[key]);
      const service = serviceFor(person.user, k);
      const t0 = performance.now();
      const result: Json = await service.build(person.user, 'token', { sessionId: person.now, content: query.text, role: 'REPLY', timeZone: TIME_ZONE } as never);
      await chain;
      const buildMs = Number((performance.now() - t0).toFixed(1));
      const rows: Json[] = result.selection ?? [];
      const doors: Record<string, string[]> = {};
      for (const row of rows) for (const door of row.retrievedBy) (doors[door] ??= []).push(nameOf.get(row.hypothesisId)!);
      const included = rows.filter((row) => row.included).sort((a, b) => a.fusedRank - b.fusedRank).map((row) => nameOf.get(row.hypothesisId)!);
      const offered = rows.map((row) => nameOf.get(row.hypothesisId)!);
      const budgetCut = rows.filter((row) => row.outcome === 'BUDGET').map((row) => nameOf.get(row.hypothesisId)!);
      // The reply request, exactly as the orchestrator assembles it (QIR-004), unless the safety gate blocks the turn.
      let request: Json = null; let assembly: Json = null;
      if (safety.disposition !== 'BLOCK') {
        const recommendation = grounding.ground(result);
        const assembled = assembler.assemble({
          task: 'CONVERSATIONAL_RESPONSE', path: selection.path, complexity: selection.path === 'DEEP' ? 'HIGH' : 'LOW',
          behavioralGuidance: policy.buildTextGuidance({ preferences: DEFAULT_INTERACTION_PREFERENCES, safetyGuided: safety.disposition === 'GUIDED' }),
          ...(safety.safetyGuidance ? { safetyGuidance: safety.safetyGuidance } : {}),
          messages: context, currentUserContent: query.text, memoryContext: [],
          ...(result.coverageState === 'AVAILABLE' ? { hypothesisContext: result.context } : {}),
          ...(recommendation?.coverageState === 'AVAILABLE' ? { recommendationContext: recommendation.context } : {}),
          locale: resolveConversationLocale({ currentUserContent: query.text, preferences: DEFAULT_INTERACTION_PREFERENCES }), modality: 'TEXT',
          latencyBudgetMs: selection.path === 'DEEP' ? 25000 : 10000, costBudget: 'LOW', safetyLevel: 'STANDARD',
        } as never);
        request = assembled.request;
        const decision = assembled.decisions.find((d: Json) => d.source === 'HYPOTHESIS_RECOMMENDATION');
        assembly = { finalInputTokens: assembled.finalInputTokens, mandatoryCoreTokens: assembled.mandatoryCoreTokens, outputReserveTokens: assembled.outputReserveTokens,
          knowledgePackage: decision ? { outcome: decision.outcome, offeredTokens: decision.offeredTokens, retainedTokens: decision.retainedTokens, limitedBy: decision.limitedBy ?? null } : null,
          hypothesisContextInRequest: request.hypothesisContext !== undefined };
      }
      const modelVisible = request?.hypothesisContext !== undefined ? included : [];
      perK[k] = {
        k, meaningDoor: result.meaningDoor ?? 'OFF', coverage: result.coverageState, readMs: timings.readMs ?? null, buildMs, queryEmbedded: timings.embedded ?? 0,
        terms: timings.terms ?? [], offeredByDoor: doors, offered: offered.length, includedInContext: included, modelVisible,
        goldOffered: reachable.filter((id) => offered.includes(id)), goldModelVisible: reachable.filter((id) => modelVisible.includes(id)),
        hardNegativesModelVisible: hardNegatives.filter((id) => modelVisible.includes(id)), nonGoldModelVisible: modelVisible.filter((id) => !reachable.includes(id)).length,
        budget: result.budget ?? null, budgetCut, contextTruncated: result.context?.truncated ?? null,
        knowledgeTokensA3: result.budget?.usedTokens ?? 0, modelVisibleReadingTextTokensA3: modelVisible.reduce((s: number, id: string) => s + estimateInputTokens(byId.get(id)!.text), 0),
        assembly, request,
      };
    }
    turns.push({ id: query.id, population: query.population, category: query.category, lang: query.lang, text: query.text, why: query.why,
      gold: reachable, hardNegatives, route: selection.path, safety: safety.disposition, perK });
    const row = (k: number) => `k=${k}:${perK[k].goldModelVisible.length}/${reachable.length} vis=${perK[k].modelVisible.length} tok=${perK[k].knowledgeTokensA3}`;
    log(`${query.id} ${query.population.padEnd(19)} ${selection.path} ${KS.map(row).join('  ')}`);
  }
  const out = {
    schema: 'CTKL01_E2E_REQUESTS_V1', generatedAt: new Date().toISOString(), database: `127.0.0.1:55561/${DB}`, storage: person.counts.storage, ks: KS, lunaKs: [1, 8, 16],
    person: { readings: person.counts.readings, vectors: person.counts.vectors, indexTerms: person.counts.terms, historicalConversations: SESSION_DAYS, previousConversationDaysAgo: PREVIOUS_DAYS, timeZone: TIME_ZONE },
    readingTexts: Object.fromEntries(current.map((r) => [r.id, { topic: r.topic, lang: r.lang, text: r.text }])),
    note: 'SYNTHETIC corpus only. Requests are the exact reply requests (QIR-004 assembled) for phase 2.',
    turns,
  };
  mkdirSync(dirname(args.out), { recursive: true });
  writeFileSync(args.out, JSON.stringify(out, null, 1));
  for (const dir of (args['copy-to'] ?? '').split(',').filter(Boolean)) { mkdirSync(dir, { recursive: true }); copyFileSync(args.out, join(dir, 'e2e-requests.json')); }
  log(`wrote ${turns.length} turns x ${KS.length} k to ${args.out}`);
  await client.end();
}

main().catch(async (error) => { console.error(`[ctkl-01 e2e-assemble] FAILED: ${error?.message ?? error}`, error?.detail ?? '', error?.where ?? ''); try { await client.end(); } catch { /* closed */ } process.exitCode = 1; });
