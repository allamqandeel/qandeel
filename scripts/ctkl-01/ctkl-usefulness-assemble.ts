// CROSS-TOPIC-KNOWLEDGE-LINKS-01 (CTKL-01, Task 6 workstream C) - RETRIEVAL USEFULNESS, PHASE 1: ASSEMBLE (operator-only;
// never a CI step; never imported by production code). No provider, no key, no guard: the loopback disposable database only
// (127.0.0.1:55561; never :55492). It SUPERSEDES ctkl-e2e-assemble.ts (which calls get_my_reading_context_v4 as the client
// role; 0227 revokes v4 from every client role) and adds the 0227 policy as a mode beside the old fixed k.
//
//   TS_NODE_TRANSPILE_ONLY=true node node_modules/ts-node/dist/bin.js --project apps/api/tsconfig.json \
//        scripts/ctkl-01/ctkl-usefulness-assemble.ts --db=<fresh db> --vectors=<calibration-vectors-*.json> --out=<file> \
//        [--previous=<the 18.3b e2e-requests.json>] [--copy-to=<dir>[,<dir>...]]
//   (the database must be fresh: fresh-chain.cjs, every migration except 0216 - real[] storage, the exact SQL cosine)
//
// 1. SEEDS the same synthetic person as ctkl-e2e-assemble.ts (170 historical CURRENT Readings of the calibration corpus, the
//    statement-word index terms, the REAL paid text-embedding-3-small 768-d vectors through the production writer). The 13
//    SUPERSEDED Readings are not inserted: no read may offer them.
// 2. ORACLE PROOF (before any comparison is reported): for EVERY corpus query (140) the database's v5 meaning evidence -
//    the considered rows, their margins and the offered set - is read as the person and compared with the plain-JS oracle
//    scripts/ctkl-01/meaning-supply-oracle.mjs over the same stored vectors. Any difference stops the run.
// 3. BUILDS, per turn and per MODE, the REAL HypothesisReasoningContextService over the REAL HypothesisService and
//    HypothesisRepository (their PostgREST transport executes rpc/get_my_reading_context_v5 as SQL under the person's role):
//      ADAPTIVE    the production read: get_my_reading_context_v5 as the person (0227).
//      K0/K1/K8/K16 the OLD fixed k, for the before/after only: the same request answered by v4's unchanged body with
//                  p_meaning_limit = k, called by its OWNER under the person's own claims (v4 is SECURITY DEFINER and reads
//                  auth.uid() from them - the person sees only their own rows), every meaning row marked offered (that WAS
//                  v4's contract). K0 = the meaning door closed (no query embedding): the lexical-only baseline.
//    then ASSEMBLES the exact reply request as the orchestrator does (the same composition as ctkl-e2e-assemble.ts: safety
//    gate, FAST / DEEP route, Behavioral Runtime guidance, Recommendation grounding, locale, the ONE QIR-004 assembler).
// 4. SELECTS what phase 2 (the `usefulness` stage of ctkl-eval.ts) sends to Luna - the smallest sample that can show a
//    difference, nothing that would repeat a paid 18.3b answer:
//      - a turn whose ADAPTIVE request carries EXACTLY the same Readings as its K1 request (the same model-visible set) is
//        not sent: its information is K1's (an ordering-only difference is reported, not paid for);
//      - an 18.3b turn (the 23 already answered at k = 1 / 8 / 16) whose model-visible set differs: ADAPTIVE only (K1's
//        answer is reused), and only when --previous shows this run's K1 request carries the same Readings as 18.3b's;
//      - any other turn whose set differs: K1 and ADAPTIVE.
//    Writes every turn's per-mode diagnostics, the request of every (turn, mode) selected, and the send list to --out.
import 'reflect-metadata';
import { createHash, randomUUID } from 'node:crypto';
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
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
const DB = args.db ?? '';
if (!/^[a-z0-9_]+$/u.test(DB)) throw new Error('--db must be a plain database name (a fresh one: it is refused otherwise)');
const BASE = 'postgres://postgres:postgres@127.0.0.1:55561'; // the disposable cluster only
if (!args.vectors || !args.out) throw new Error('--vectors=<calibration-vectors-*.json> and --out=<file> are required');
// ADAPTIVE_BREADTH is a MEASUREMENT mode only (never sent to Luna, no production path): 0227 as first integrated, where a
// NON-OFFERED considered row that another door brought still carried its meaning rank into the rank fusion. The TASK 6
// product-outcome correction (stream C) made the door take part in the fusion with what it OFFERS only
// (apps/api/src/hypothesis/reading-rank-fusion.ts); this mode reproduces the earlier fusion by marking such a row offered
// (it already has another door, so the read stays lawful), for the paired before / after. It supersedes ADAPTIVE_POS (review
// C-8, margin > 0 corroboration), which the correction makes identical to ADAPTIVE.
const MODES = ['K0', 'K1', 'K8', 'K16', 'ADAPTIVE', 'ADAPTIVE_BREADTH'] as const;
type Mode = typeof MODES[number];
const kOf = (mode: Mode) => (mode === 'ADAPTIVE' || mode === 'ADAPTIVE_BREADTH' ? null : Number(mode.slice(1)));
let scoredReadings = 0; // n of the seeded person (the K modes' v4 rows carry no n: the adapter supplies it)
const TIME_ZONE = 'Africa/Cairo';
const MODEL = OPENAI_EMBEDDING_MODEL;
const DIMS = 768;
const log = (line: string) => console.log(`[ctkl-01 usefulness-assemble] ${line}`);
const sha256 = (text: string) => createHash('sha256').update(text, 'utf8').digest('hex');
const iso = (v: unknown) => (v instanceof Date ? v.toISOString() : v);

// ------------------------------------------------------------------------------------------------ corpus and turn sets
interface Reading { id: string; topic: string; lang: string; era: string; status: string; text: string }
interface Query { id: string; lang: string; category: string; text: string; gold: string[]; hardNegatives: string[]; why: string }
const corpus = JSON.parse(readFileSync(join(__dirname, 'semantic-calibration-corpus.json'), 'utf8')) as { readings: Reading[]; queries: Query[] };
const vectorsFile = JSON.parse(readFileSync(args.vectors, 'utf8'));
if (vectorsFile.dimensions !== DIMS || vectorsFile.model !== MODEL) throw new Error('the vectors file is not text-embedding-3-small at 768 dimensions');
const vectors = vectorsFile.vectors as Record<string, number[]>;
const byId = new Map(corpus.readings.map((r) => [r.id, r]));
const current = corpus.readings.filter((r) => r.status === 'CURRENT');
for (const x of [...corpus.queries, ...current]) if (!vectors[x.id]) throw new Error(`no stored vector for ${x.id}`);

// The 18.3b turn set, by the SAME rule as ctkl-e2e-assemble.ts (verbatim lexical proxy), so the reuse is exact.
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
const e2eSet = new Map<string, string>([...multiNoLex.map((q) => [q.id, 'MULTI_NO_LEX'] as const), ...unrelated.map((q) => [q.id, 'UNRELATED'] as const), ...singleLex.map((q) => [q.id, 'SINGLE_GOLD_LEXICAL'] as const)]);
const PEOPLE_TOPICS = /^(family-|sibling-|mentor|friendships|loan-to-friend|past-breakup|wedding-planning)/u;
const populationOf = (q: Query) => e2eSet.get(q.id) ?? (q.category === 'UNRELATED' ? 'UNRELATED' : reachableOf(q).length >= 2 ? 'MULTI_GOLD' : reachableOf(q).length === 1 ? 'SINGLE_GOLD' : 'NO_REACHABLE_GOLD');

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
/** One read under the person's own claims, in its own transaction; as the client role unless `owner` (v4 after 0227). */
const asPerson = (user: string, sql: string, values: unknown[], owner = false) => serial(async () => {
  await q('BEGIN');
  try {
    if (!owner) await q('SET LOCAL ROLE authenticated');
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
  const ids = new Map<string, string>();
  for (const r of current) {
    const id = randomUUID();
    ids.set(r.id, id);
    await q(`INSERT INTO public.hypotheses (id, user_id, statement, type, domain, scope, origin, status, version, supporting_evidence_ids, contradicting_evidence_ids, assumptions)
             VALUES ($1, $2, $3, 'INTERPRETIVE', $4, $5, 'SYSTEM_GENERATED', 'ACTIVE', 1, '{}', '{}', '{}')`,
    [id, user, r.text, DOMAIN(r.topic), `CONVERSATION_SESSION:${sessions[sessionIndexOf(r.topic)]}`]);
    for (const term of memoryIndexTerms(r.text, [])) await q('INSERT INTO public.reading_retrieval_terms (hypothesis_id, user_id, term) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING', [id, user, term]);
  }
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
    (SELECT data_type FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'reading_embeddings' AND column_name = 'embedding') AS storage,
    to_regprocedure('public.get_my_reading_context_v5(uuid,text[],real[],text,integer,integer)') IS NOT NULL AS v5`, [user])).rows[0];
  if (written !== current.length || counts.vectors !== current.length) throw new Error(`the writer recorded ${written} of ${current.length} vectors`);
  if (!counts.v5) throw new Error('0227 is not applied: get_my_reading_context_v5 is absent');
  return { user, now, ids, counts };
}

const V5 = 'SELECT * FROM public.get_my_reading_context_v5($1, $2, $3, $4, $5, $6)';
const V4 = 'SELECT * FROM public.get_my_reading_context_v4($1, $2, $3, $4, $5, $6, $7)';

// ------------------------------------------------------------------------------------------------ 2. the oracle proof
async function oracleProof(user: string, now: string, nameOf: Map<string, string>) {
  // A native ESM import (ts-node compiles import() to require() under CommonJS).
  const { meaningSupply } = await (new Function('u', 'return import(u)'))(pathToFileURL(join(__dirname, 'meaning-supply-oracle.mjs')).href);
  const pool = current.map((r) => ({ id: r.id, vector: vectors[r.id] }));
  const mismatches: Json[] = []; let maxMarginDelta = 0; let offeredTotal = 0;
  for (const query of corpus.queries) {
    const rows: Json[] = await asPerson(user, V5, [now, [], vectors[query.id], MODEL, DIMS, 64]);
    const db = rows.filter((r) => r.meaning_rank !== null).sort((a, b) => a.meaning_rank - b.meaning_rank);
    const oracle = meaningSupply(vectors[query.id], pool, 64);
    const dbOffered = db.filter((r) => r.meaning_offered).map((r) => nameOf.get(r.id)).sort();
    const orOffered = [...oracle.offered].sort();
    offeredTotal += dbOffered.length;
    // With no terms, only the meaning door (and its RELATED seeds) bring rows; the offered head is what the oracle names.
    const dbRanked = db.map((r) => nameOf.get(r.id));
    const orRanked = oracle.considered.filter((c: Json) => c.offered).map((c: Json) => c.id);
    for (const r of db) { const c = oracle.considered.find((x: Json) => x.id === nameOf.get(r.id)); if (c && r.meaning_margin !== null) maxMarginDelta = Math.max(maxMarginDelta, Math.abs(c.margin - r.meaning_margin)); }
    if (JSON.stringify(dbOffered) !== JSON.stringify(orOffered) || JSON.stringify(dbRanked.filter((id) => orRanked.includes(id))) !== JSON.stringify(orRanked)) mismatches.push({ id: query.id, dbOffered, orOffered });
  }
  return { queries: corpus.queries.length, mismatches, maxMarginDelta, meanOffered: offeredTotal / corpus.queries.length };
}

// ------------------------------------------------------------------------------------------------ 3. the production services
function serviceFor(user: string, mode: Mode) {
  const k = kOf(mode);
  const dataApi = {
    request: async (_token: string, path: string, init: Json = {}) => {
      const body = init.body ? JSON.parse(init.body) : {};
      if (path === 'rpc/get_my_reading_context_v5') {
        if ('p_meaning_limit' in body) throw new Error('the v5 request carries a meaning limit');
        const t0 = performance.now();
        const rows = k === null
          ? (await asPerson(user, V5, [body.p_session_id, body.p_terms, body.p_query_embedding, body.p_embedding_model, body.p_embedding_dimensions, body.p_door_limit]))
            .map((r: Json) => (mode === 'ADAPTIVE_BREADTH' && r.meaning_offered === false ? { ...r, meaning_offered: true } : r))
          : (await asPerson(user, V4, [body.p_session_id, body.p_terms, body.p_query_embedding, body.p_embedding_model, body.p_embedding_dimensions,
            body.p_query_embedding === null ? null : k, body.p_door_limit], true))
            .map((r: Json) => ({ ...r, meaning_margin: null, meaning_offered: r.meaning_rank === null ? null : true, meaning_scored: r.meaning_rank === null ? null : scoredReadings }));
        timings.readMs = Number((performance.now() - t0).toFixed(1));
        timings.terms = body.p_terms;
        return rows.map((r: Json) => ({ ...r, created_at: iso(r.created_at), updated_at: iso(r.updated_at), conversation_started_at: r.conversation_started_at === null ? null : iso(r.conversation_started_at) }));
      }
      if (path === 'rpc/hypothesis_evidence_reliance_v1') return asPerson(user, 'SELECT hypothesis_id, hypothesis_version, evidence_change FROM public.hypothesis_evidence_reliance_v1($1::uuid[])', [body.p_hypothesis_ids]);
      throw new Error(`usefulness transport: unexpected path ${path.slice(0, 60)}`);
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
      const match = corpus.queries.find((x) => readingQueryText(x.text) === text);
      if (!match) throw new Error('usefulness embedder: no stored vector for this text');
      timings.embedded = (timings.embedded ?? 0) + 1;
      return vectors[match.id];
    }),
  };
  const queryEmbedding = k === 0 ? null : readingQueryEmbedding(embedder, 1_000, 'OPEN');
  return new HypothesisReasoningContextService(hypotheses, evidence as never, confidence as never, signals as never, queryEmbedding, DEFAULT_READING_CONTEXT_BUDGETS);
}

// ------------------------------------------------------------------------------------------------ main
async function main() {
  await client.connect();
  await q("SET statement_timeout = '120s'");
  const existing = (await q('SELECT count(*)::int AS n FROM public.hypotheses')).rows[0].n;
  if (existing !== 0) throw new Error(`the database ${DB} is not fresh (${existing} hypotheses): rebuild it with fresh-chain.cjs`);
  const person = await seed();
  scoredReadings = person.counts.vectors;
  log(`seeded: ${JSON.stringify(person.counts)}`);
  const nameOf = new Map([...person.ids].map(([cid, hid]) => [hid, cid]));
  const oracle = await oracleProof(person.user, person.now, nameOf);
  log(`oracle proof: ${oracle.queries} queries, ${oracle.mismatches.length} mismatches, max |margin delta| ${oracle.maxMarginDelta.toExponential(2)}, mean offered ${oracle.meanOffered.toFixed(3)}`);
  if (oracle.mismatches.length !== 0 || oracle.maxMarginDelta > 1e-6) throw new Error(`the database's offered set differs from the oracle: ${JSON.stringify(oracle.mismatches.slice(0, 3))}`);
  const previous = args.previous ? JSON.parse(readFileSync(args.previous, 'utf8')) : null;
  const telemetry = new TelemetryService(new CorrelationService());
  const assembler = new IntegratedContextBudgetAssemblerService(telemetry);
  const policy = new BehavioralResponsePolicyService();
  const grounding = new RecommendationGroundingService();
  const safetyGate = new SafetyResponseGateService();
  const turns: Json[] = [];
  const send: Json[] = [];
  for (const query of corpus.queries) {
    const reachable = reachableOf(query);
    const hardNegatives = query.hardNegatives.filter((id) => byId.get(id)?.status === 'CURRENT');
    const context = [{ role: 'USER' as const, content: query.text }];
    const selection = decideFastDeepRoute(query.text);
    const safety = safetyGate.evaluate(query.text, context);
    const perMode: Json = {};
    for (const mode of MODES) {
      Object.keys(timings).forEach((key) => delete timings[key]);
      const t0 = performance.now();
      const result: Json = await serviceFor(person.user, mode).build(person.user, 'token', { sessionId: person.now, content: query.text, role: 'REPLY', timeZone: TIME_ZONE } as never);
      await chain;
      const buildMs = Number((performance.now() - t0).toFixed(1));
      const rows: Json[] = result.selection ?? [];
      const doors: Record<string, string[]> = {};
      for (const row of rows) for (const door of row.retrievedBy) (doors[door] ??= []).push(nameOf.get(row.hypothesisId)!);
      const included = rows.filter((row) => row.included).sort((a, b) => a.fusedRank - b.fusedRank).map((row) => nameOf.get(row.hypothesisId)!);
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
        assembly = { finalInputTokens: assembled.finalInputTokens, knowledgePackage: decision ? { outcome: decision.outcome, offeredTokens: decision.offeredTokens, retainedTokens: decision.retainedTokens } : null };
      }
      const modelVisible = request?.hypothesisContext !== undefined ? included : [];
      const meaningRows = rows.filter((row) => row.meaning);
      perMode[mode] = {
        meaningDoor: result.meaningDoor ?? 'OFF', readMs: timings.readMs ?? null, buildMs, queryEmbedded: timings.embedded ?? 0,
        offeredByDoor: doors, offered: rows.length, modelVisible,
        meaningOffered: meaningRows.filter((row) => row.meaning.offered).map((row) => nameOf.get(row.hypothesisId)),
        meaningConsideredCorroborated: meaningRows.filter((row) => !row.meaning.offered).length,
        goldModelVisible: reachable.filter((id) => modelVisible.includes(id)), hardNegativesModelVisible: hardNegatives.filter((id) => modelVisible.includes(id)),
        nonGoldModelVisible: modelVisible.filter((id) => !reachable.includes(id)).length,
        supersededVisible: modelVisible.filter((id) => byId.get(id)?.status !== 'CURRENT').length,
        budgetCut: rows.filter((row) => row.outcome === 'BUDGET').length, knowledgeTokensA3: result.budget?.usedTokens ?? 0,
        modelVisibleReadingTextTokensA3: modelVisible.reduce((s: number, id: string) => s + estimateInputTokens(byId.get(id)!.text), 0),
        assembly, requestSha256: request ? sha256(JSON.stringify(request)) : null, request,
      };
    }
    const setOf = (mode: Mode) => JSON.stringify([...perMode[mode].modelVisible].sort());
    const difference = perMode.ADAPTIVE.requestSha256 === perMode.K1.requestSha256 ? 'IDENTICAL' : setOf('ADAPTIVE') === setOf('K1') ? 'ORDER_ONLY' : 'SET_DIFFERS';
    const population = populationOf(query);
    let reuseK1: Json = null;
    if (e2eSet.has(query.id) && previous) {
      const old = previous.turns.find((t: Json) => t.id === query.id)?.perK?.['1'];
      reuseK1 = old ? { sameReadings: JSON.stringify([...old.modelVisible].sort()) === setOf('K1'), sameOrder: JSON.stringify(old.modelVisible) === JSON.stringify(perMode.K1.modelVisible) } : { sameReadings: false, sameOrder: false };
    }
    if (perMode.ADAPTIVE.request && difference === 'SET_DIFFERS') {
      if (!(e2eSet.has(query.id) && reuseK1?.sameReadings)) send.push({ id: query.id, mode: 'K1', request: perMode.K1.request });
      send.push({ id: query.id, mode: 'ADAPTIVE', request: perMode.ADAPTIVE.request });
    }
    for (const mode of MODES) if (!send.some((s) => s.id === query.id && s.mode === mode)) delete perMode[mode].request;
    turns.push({ id: query.id, population, in18_3b: e2eSet.has(query.id), category: query.category, lang: query.lang, text: query.text,
      people: reachable.some((id) => PEOPLE_TOPICS.test(byId.get(id)!.topic)), crossTopic: new Set(reachable.map((id) => byId.get(id)!.topic)).size >= 2,
      gold: reachable, hardNegatives, route: selection.path, safety: safety.disposition, difference, reuseK1, perMode });
    const row = (mode: Mode) => `${mode}:${perMode[mode].goldModelVisible.length}/${reachable.length} vis=${perMode[mode].modelVisible.length}`;
    log(`${query.id} ${population.padEnd(19)} ${difference.padEnd(11)} ${MODES.map(row).join('  ')}`);
  }
  const out = {
    schema: 'CTKL01_USEFULNESS_REQUESTS_V1', generatedAt: new Date().toISOString(), database: `127.0.0.1:55561/${DB}`, storage: person.counts.storage, modes: MODES,
    person: { readings: person.counts.readings, vectors: person.counts.vectors, indexTerms: person.counts.terms, historicalConversations: SESSION_DAYS, previousConversationDaysAgo: PREVIOUS_DAYS, timeZone: TIME_ZONE },
    oracle, previousRequestsSha256: args.previous ? sha256(readFileSync(args.previous, 'utf8')) : null,
    readingTexts: Object.fromEntries(current.map((r) => [r.id, { topic: r.topic, lang: r.lang, text: r.text }])),
    note: 'SYNTHETIC corpus only. `send` holds the exact reply requests (QIR-004 assembled) for phase 2 (the usefulness stage).',
    turns, send,
  };
  mkdirSync(dirname(args.out), { recursive: true });
  const text = JSON.stringify(out, null, 1);
  writeFileSync(args.out, text);
  // The stage refuses to send unless the file it reads hashes to this (review C-6): the operator copies both, never edits.
  writeFileSync(`${args.out}.sha256`, `${sha256(text)}  usefulness-requests.json\n`);
  for (const dir of (args['copy-to'] ?? '').split(',').filter(Boolean)) {
    mkdirSync(dir, { recursive: true });
    copyFileSync(args.out, join(dir, 'usefulness-requests.json'));
    copyFileSync(`${args.out}.sha256`, join(dir, 'usefulness-requests.json.sha256'));
  }
  const counts = turns.reduce((m: Json, t: Json) => ({ ...m, [t.difference]: (m[t.difference] ?? 0) + 1 }), {});
  log(`wrote ${turns.length} turns x ${MODES.length} modes; differences ${JSON.stringify(counts)}; send ${send.length} requests (${send.filter((s) => s.mode === 'K1').length} K1, ${send.filter((s) => s.mode === 'ADAPTIVE').length} ADAPTIVE)`);
  await client.end();
}

main().catch(async (error) => { console.error(`[ctkl-01 usefulness-assemble] FAILED: ${error?.message ?? error}`, error?.detail ?? '', error?.where ?? ''); try { await client.end(); } catch { /* closed */ } process.exitCode = 1; });
