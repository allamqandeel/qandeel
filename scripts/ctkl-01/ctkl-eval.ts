// CROSS-TOPIC-KNOWLEDGE-LINKS-01 (CTKL-01) — the real-provider verification DRIVER for GPT-6 Luna and text-embedding-3-small
// (operator-only; never a CI step; never imported by production code). Launched only by scripts/ctkl-01/ctkl-launch.mjs
// under scripts/ctkl-01/openai-guard.cjs (and, for the zero-cost proof, scripts/ctkl-01/simulated-openai.cjs below it).
//
// What answers is the APPLICATION's own code, composed as production composes it, never a reimplementation:
//   embed  the Reading embedder (`readReadingEmbeddingsSettings` + `createReadingEmbedder`: the qualification gate, the
//          accounted OpenAI Embeddings client, `openAIReadingEmbedder` and its fail-closed `readVectors`) at 512 / 768 / 1536
//          dimensions over the SYNTHETIC corpus (corpus.json). Readings are embedded in batches of the index bound
//          (MAX_READING_EMBEDDING_BATCH) as the index worker does; each query alone, as the meaning door does per turn.
//          Reported: recall@1/5/10, MRR, nDCG@10 (overall and per class: cross-lingual, no lexical overlap, hard-negative),
//          per-request latency, tokens, cost, and the gold / non-gold cosine distributions with CANDIDATE floors (the
//          F1-maximising value, gold p5 / p10) — diagnostic only: since 0218 the meaning door has no floor; it is the k
//          nearest current Readings, k = READING_MEANING_DOOR_LIMIT (recall@1/5/10 above is the evidence for k; reported,
//          never chosen; the retired READING_MEANING_MIN_SIMILARITY is refused by the embedder settings).
//   reply  `OpenAIModelRouter.fromEnvironment` (text: generate) and `OpenAIModelRouter.forLiveCall` (stream through the
//          incremental release guard) over 12 Golden Conversation cases (brain-eval.golden.suite.ts, production guidance
//          via `evaluationGuidance`); then a context-size sweep (~0 / 2k / 6k tokens of synthetic memory context on one
//          request) through the live-call stream, measuring time to the first released piece.
//   roles  the 14 structured brain roles (brain-provider.ts BRAIN_ROLES): each role's REAL adapter class, configured by its
//          own loader, over `createStructuredBrain` (the one OpenAI composition) with an in-memory AiProviderCallAccounting;
//          one synthetic input each (two methods for THREAD_CONTINUITY and PUBLIC_SEMANTIC_INTERPRETATION); schema-valid =
//          the adapter's own validation (and its lane's decoder where the adapter returns `unknown`).
// DECLARED SHORTCUTS: (1) the live-call router receives the guard-wrapped global fetch instead of the production keep-alive
// https agent (liveCallKeepAliveFetch uses https.request, which the guard forbids); undici's global fetch also keeps
// connections alive, but the transport is not byte-identical. (2) The role adapters are composed by hand from their own
// loaders and classes (the `createConfigured*` factories bind the Supabase ledger); the composition is the same
// `createStructuredBrain` call. (3) Role timeouts default to the TOP of each role's own range (CTKL_ROLE_TIMEOUTS=max) so the
// run measures real latency rather than the production deadline; `default` keeps production's values.
//   e2e    the END-TO-END semantic retrieval verification, phase 2: the EXACT reply requests that phase 1
//          (scripts/ctkl-01/ctkl-e2e-assemble.ts: the database, the real HypothesisReasoningContextService and the QIR-004
//          assembly, k = 1 / 8 / 16) wrote to `e2e-requests.json` BESIDE the result file (a fixed path under --scratch; no
//          new environment variable) sent to Luna through `OpenAIModelRouter.fromEnvironment(...).generate` exactly as the
//          reply stage does, sequentially. The stage holds its OWN spend ceiling (E2E_STAGE_MAX_USD, USD 0.15): before each
//          request, settled-in-stage + one request's worst reservation must stay within it, else the stage stops.
//   aea    the bounded REAL-LUNA check of migration 0223 (QAN-BL-INTEL-13: the personal capture acts in the person's
//          source-event order): the EXACT PERSONAL_UNDERSTANDING_CAPTURE v3 requests that the key-free database half
//          (scripts/ctkl-01/ctkl-aea-luna.ts --step=assemble: the real authority, capture service and repository over the
//          disposable database) wrote to `aea-requests.json` BESIDE the result file, sent through the REAL
//          BrainPersonalUnderstandingCaptureProvider over `createStructuredBrain` (the production composition and the
//          production configuration: no timeout / effort override), sequentially. The parsed answers go to
//          `aea-results-<phase>.json` beside the result (synthetic only) for the key-free apply step. One phase per run
//          (turn 2's request depends on turn 1's applied result); a phase whose results exist is never re-sent. At most ONE
//          retry per request, only for a transient failure (TIMEOUT / UNAVAILABLE / PROVIDER_ERROR). The stage holds its OWN
//          ceiling across both phases (AEA_STAGE_MAX_USD, USD 0.06): settled-in-stage + one request's worst reservation.
// No reply, prompt, key or header is written to the result file. Replies go ONLY to the
// optional review packet (CTKL_REVIEW_PACKET), synthetic data only.
import { createHash } from 'node:crypto';
import { existsSync, writeFileSync, readFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { AiProviderCallAccounting } from '../../apps/api/src/ai-usage/ai-provider-call-accounting';
import { runWithAiUsageAttribution } from '../../apps/api/src/ai-usage/ai-usage-attribution';
import { createReadingEmbedder, readReadingEmbeddingsSettings, MAX_READING_EMBEDDING_BATCH, READING_EMBEDDING_DIMENSIONS, type ReadingEmbedder } from '../../apps/api/src/model-router/embeddings/reading-embedder';
import { OpenAIModelRouter } from '../../apps/api/src/model-router/providers/openai/openai-model-router';
import { ModelRouterProviderError, type ModelRouterRequest } from '../../apps/api/src/model-router/model-router.types';
import { GOLDEN_CONVERSATION_SUITE } from '../../apps/api/src/brain-eval/brain-eval.golden.suite';
import { buildEvaluationRequest, evaluationGuidance, evaluationSafetyGuidance } from '../../apps/api/src/brain-eval/brain-eval.harness';
import { withSpokenCallReply } from '../../apps/api/src/conversation/behavioral-response-policy.service';
import { BRAIN_ROLES, type BrainRole } from '../../apps/api/src/model-router/brain-provider';
import { createStructuredBrain } from '../../apps/api/src/model-router/structured-brain.factory';
import type { StructuredBrainClient } from '../../apps/api/src/model-router/structured-brain-client';
import { BrainCuSegmentationProvider } from '../../apps/api/src/conversation-unit/brain-cu-segmentation.provider';
import { loadCuSegmentationBrainConfig } from '../../apps/api/src/conversation-unit/cu-segmentation-provider.config';
import { BrainFocusResolutionProvider } from '../../apps/api/src/conversational-focus/brain-focus-resolution.provider';
import { loadFocusResolutionBrainConfig } from '../../apps/api/src/conversational-focus/focus-resolution-provider.config';
import { validateFocusResolutionProposal } from '../../apps/api/src/conversational-focus/focus-resolution-validator';
import { BrainThreadEstablishmentProvider } from '../../apps/api/src/thread-establishment/brain-thread-establishment.provider';
import { loadThreadEstablishmentBrainConfig } from '../../apps/api/src/thread-establishment/thread-establishment-provider.config';
import { BrainThreadContinuityProvider } from '../../apps/api/src/thread-lifecycle/brain-thread-continuity.provider';
import { loadThreadContinuityBrainConfig } from '../../apps/api/src/thread-lifecycle/thread-continuity-provider.config';
import { BrainHypothesisIntentExtractionProvider } from '../../apps/api/src/hypothesis/brain-hypothesis-intent-extraction.provider';
import { loadHypothesisIntentExtractionBrainConfig } from '../../apps/api/src/hypothesis/hypothesis-intent-extraction-provider.config';
import { BrainHypothesisEvidenceAssociationProvider } from '../../apps/api/src/hypothesis/brain-hypothesis-evidence-association.provider';
import { loadHypothesisEvidenceAssociationBrainConfig } from '../../apps/api/src/hypothesis/hypothesis-evidence-association-provider.config';
import { BrainHypothesisCandidateGenerator } from '../../apps/api/src/hypothesis/brain-hypothesis-candidate.generator';
import { loadHypothesisCandidateGenerationBrainConfig } from '../../apps/api/src/hypothesis/hypothesis-candidate-generator-provider.config';
import { BrainPersonalUnderstandingCaptureProvider } from '../../apps/api/src/personal-understanding/brain-personal-understanding-capture.provider';
import { loadPersonalUnderstandingCaptureBrainConfig } from '../../apps/api/src/personal-understanding/personal-understanding-capture-provider.config';
import { BrainSharedSemanticInterpreter } from '../../apps/api/src/shared-world/brain-shared-semantic-interpreter';
import { loadSharedSemanticReadingBrainConfig } from '../../apps/api/src/shared-world/shared-semantic-interpreter-provider.config';
import { decodeSharedSemanticReading } from '../../apps/api/src/shared-world/shared-semantic-interpreter';
import { BrainSharedKnowledgeRecaller } from '../../apps/api/src/shared-world/brain-shared-knowledge-recall';
import { BrainSharedSpatialPlacer } from '../../apps/api/src/shared-world/brain-shared-spatial-placer';
import { BrainSharedDisclosureJudge } from '../../apps/api/src/shared-world/brain-shared-disclosure-judge';
import { loadSharedDisclosureJudgeBrainConfig, loadSharedKnowledgeRecallBrainConfig, loadSharedSpatialPlacementBrainConfig } from '../../apps/api/src/shared-world/shared-social-memory-provider.config';
import { decodeSharedKnowledgeRecall } from '../../apps/api/src/shared-world/shared-knowledge-recall';
import { decodeSharedSpatialPlacement } from '../../apps/api/src/shared-world/shared-spatial-placer';
import { BrainPublicSemanticInterpreter } from '../../apps/api/src/public-world/brain-public-semantic-interpreter';
import { loadPublicSemanticInterpretationBrainConfig } from '../../apps/api/src/public-world/public-semantic-interpreter-provider.config';
import { decodePublicSemanticAssessment, decodePublicSemanticProposal } from '../../apps/api/src/public-world/public-semantic-interpreter';
import { BrainAttentionEvaluator, loadAttentionBrainConfig } from '../../apps/api/src/live-attention/brain-attention-evaluator';
import { stageMemory } from './memory/ctkl-memory-stage';
import { stageUsefulness } from './ctkl-usefulness-stage'; // usefulness: CTKL-01 Task 6 C, see that file

type Json = any; // eslint-disable-line @typescript-eslint/no-explicit-any

// ------------------------------------------------------------------------------------------------ the guard, read only
interface Attempt { n: number; endpoint: string; reservationUsd: number; actualUsd: number | null; settled: boolean; usage: Json; usageSource: string | null; httpStatus: number | null; headersMs: number | null; totalMs: number | null; firstDeltaMs?: number; status?: string | null }
interface Guard {
  mode: 'paid' | 'simulated'; simulated: boolean; capUsd: number; maxAttempts: number; prices: Json; longContextMaxBodyBytes: number;
  spend: () => { attempts: Attempt[]; settledUsd: number }; run: { blocked: string[]; scrubbed: string[] }; selfTest: () => Promise<Json>;
  totals: () => { attempts: number; settledUsd: number; outstandingUsd: number; capUsd: number };
}
const guard = (globalThis as Json).__CTKL01_OPENAI_GUARD__ as Guard | undefined;
if (!guard) throw new Error('NOT RUN: scripts/ctkl-01/openai-guard.cjs is not loaded');
const RESULT = process.env.CTKL_RESULT ?? '';
if (!RESULT) throw new Error('NOT RUN: CTKL_RESULT is required');
const REVIEW = process.env.CTKL_REVIEW_PACKET ?? '';
const STAGES = new Set((process.env.CTKL_STAGES ?? 'embed,reply,roles').split(',').map((s) => s.trim()).filter(Boolean));
for (const s of STAGES) if (!['embed', 'reply', 'roles', 'calibrate', 'e2e', 'aea', 'usefulness', 'memory'].includes(s)) throw new Error(`NOT RUN: unknown stage ${s}`);
const USER = '11111111-1111-4111-8111-111111111111';
const log = (line: string) => console.log(`[ctkl-01 eval] ${line}`);

// The in-memory provider-call ledger: one begin and one settle per attempt, kept in memory, never written (counts only).
const ledger = { begun: 0, settled: 0, outcomes: {} as Record<string, number> };
const accounting = new AiProviderCallAccounting({
  begin: async () => { ledger.begun += 1; },
  settle: async (record: Json) => { ledger.settled += 1; const o = String(record?.outcome ?? record?.status ?? 'UNKNOWN'); ledger.outcomes[o] = (ledger.outcomes[o] ?? 0) + 1; },
});
const attributed = <T>(work: () => Promise<T>): Promise<T> => runWithAiUsageAttribution({ userId: USER }, work);

/** The attempts the guard recorded while `work` ran (sequential stages only, so the window is exact). */
async function withAttempts<T>(work: () => Promise<T>): Promise<{ value?: T; error?: unknown; attempts: Attempt[]; ms: number }> {
  const before = guard!.spend().attempts.length;
  const t0 = performance.now();
  try { const value = await work(); return { value, attempts: guard!.spend().attempts.slice(before), ms: performance.now() - t0 }; }
  catch (error) { return { error, attempts: guard!.spend().attempts.slice(before), ms: performance.now() - t0 }; }
}
const sumUsd = (as: Attempt[]) => as.reduce((s, a) => s + (a.actualUsd ?? a.reservationUsd), 0);
const pct = (values: number[], p: number) => {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const i = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return sorted[i];
};
const round = (x: number | null, d = 4) => (x === null || !Number.isFinite(x) ? x : Number(x.toFixed(d)));
const PCTS = [1, 5, 10, 25, 50, 75, 90, 95, 99];
const dist = (values: number[]) => ({ n: values.length, ...Object.fromEntries(PCTS.map((p) => [`p${p}`, round(pct(values, p))])), mean: round(values.reduce((s, v) => s + v, 0) / (values.length || 1)) });
const latency = (values: number[]) => ({ n: values.length, p50: round(pct(values, 50), 0), p95: round(pct(values, 95), 0), max: round(values.length ? Math.max(...values) : null, 0) });
const failureOf = (error: unknown): string => {
  if (error instanceof ModelRouterProviderError) return `ModelRouterProviderError:${error.failure}`;
  const e = error as Json;
  if (e?.code === 'CTKL01_NETWORK_FORBIDDEN' || String(e?.message ?? '').includes('CTKL01_NETWORK_FORBIDDEN')) return 'GUARD_REFUSED';
  if (typeof e?.code === 'string') return `${e?.name ?? 'Error'}:${e.code}`;
  if (typeof e?.reason === 'string') return `${e?.name ?? 'Error'}:${e.reason}`;
  return String(e?.name ?? 'Error');
};

// ================================================================================================ stage: embed
interface Corpus { readings: Array<{ id: string; topic: string; lang: string; text: string }>; queries: Array<{ id: string; lang: string; text: string; gold: string[]; hardNegatives?: string[] }> }
const cosine = (a: number[], b: number[]) => { let d = 0, na = 0, nb = 0; for (let i = 0; i < a.length; i += 1) { d += a[i] * b[i]; na += a[i] * a[i]; nb += b[i] * b[i]; } return d / (Math.sqrt(na) * Math.sqrt(nb)); };
const ARABIC = /[؀-ۿ]/u;
const tokens = (text: string) => new Set(text.toLowerCase().replace(/[ً-ْـ]/gu, '').replace(/[أإآ]/gu, 'ا').split(/[^\p{L}\p{N}]+/u).filter((t) => t.length >= 3));

async function stageEmbed(): Promise<Json> {
  const corpus = JSON.parse(readFileSync(join(__dirname, 'corpus.json'), 'utf8')) as Corpus;
  const readingIds = corpus.readings.map((r) => r.id);
  const byId = new Map(corpus.readings.map((r) => [r.id, r]));
  for (const q of corpus.queries) for (const id of [...q.gold, ...(q.hardNegatives ?? [])]) if (!byId.has(id)) throw new Error(`corpus: ${q.id} names unknown ${id}`);
  // Classes, COMPUTED: cross-lingual = every gold Reading is in the other script; no-overlap = no shared token (>= 3 letters).
  const classes = new Map(corpus.queries.map((q) => {
    const qArabic = ARABIC.test(q.text);
    const crossLingual = q.gold.every((id) => ARABIC.test(byId.get(id)!.text) !== qArabic);
    const qt = tokens(q.text);
    const noOverlap = q.gold.every((id) => ![...tokens(byId.get(id)!.text)].some((t) => qt.has(t)));
    return [q.id, { crossLingual, noOverlap, hardNegative: (q.hardNegatives?.length ?? 0) > 0 }];
  }));
  const dims = (process.env.CTKL_EMBED_DIMS ?? READING_EMBEDDING_DIMENSIONS.join(',')).split(',').map(Number);
  const out: Json = { corpus: { readings: corpus.readings.length, queries: corpus.queries.length,
    crossLingualQueries: [...classes.values()].filter((c) => c.crossLingual).length, noOverlapQueries: [...classes.values()].filter((c) => c.noOverlap).length,
    hardNegativeQueries: [...classes.values()].filter((c) => c.hardNegative).length }, byDimensions: {} as Json };
  for (const d of dims) {
    const settings = readReadingEmbeddingsSettings({ ...process.env, READING_EMBEDDINGS: 'openai', OPENAI_EMBEDDING_DIMENSIONS: String(d) } as NodeJS.ProcessEnv);
    if (!settings || settings.configuration.dimensions !== d) throw new Error(`embed: the settings did not select ${d} dimensions`);
    const embedder: ReadingEmbedder = createReadingEmbedder(settings, process.env, accounting);
    const vectors = new Map<string, number[]>();
    const batchMs: number[] = []; const queryMs: number[] = []; const failures: Record<string, number> = {}; const attempts: Attempt[] = [];
    let queryTimeoutsAtProductionBound = 0;
    // Readings: index batches.
    for (let i = 0; i < corpus.readings.length; i += MAX_READING_EMBEDDING_BATCH) {
      const batch = corpus.readings.slice(i, i + MAX_READING_EMBEDDING_BATCH);
      const r = await withAttempts(() => attributed(() => embedder.embed(batch.map((x) => x.text), { timeoutMs: settings.indexTimeoutMs })));
      attempts.push(...r.attempts);
      if (r.error) { const f = failureOf(r.error); failures[f] = (failures[f] ?? 0) + 1; if (f === 'GUARD_REFUSED') return { ...out, incomplete: `guard refused at ${d}` }; continue; }
      batchMs.push(r.ms); batch.forEach((x, k) => vectors.set(x.id, r.value![k]));
    }
    // Queries: one per request, at the production query bound first; a timeout there is recorded and retried once at the
    // index bound so the metrics stay complete (both attempts are paid and counted).
    for (const q of corpus.queries) {
      let r = await withAttempts(() => attributed(() => embedder.embed([q.text], { timeoutMs: settings.queryTimeoutMs })));
      attempts.push(...r.attempts);
      if (r.error) {
        const f = failureOf(r.error); failures[f] = (failures[f] ?? 0) + 1;
        if (f === 'GUARD_REFUSED') return { ...out, incomplete: `guard refused at ${d}` };
        queryTimeoutsAtProductionBound += 1;
        r = await withAttempts(() => attributed(() => embedder.embed([q.text], { timeoutMs: settings.indexTimeoutMs })));
        attempts.push(...r.attempts);
        if (r.error) { const g = failureOf(r.error); failures[`retry:${g}`] = (failures[`retry:${g}`] ?? 0) + 1; continue; }
      } else queryMs.push(r.ms);
      vectors.set(q.id, r.value![0]);
    }
    // Retrieval metrics.
    const perClass: Record<string, { n: number; r1: number; r5: number; r10: number; mrr: number; ndcg: number }> = {};
    const add = (cls: string, m: { r1: number; r5: number; r10: number; mrr: number; ndcg: number }) => {
      const c = perClass[cls] ??= { n: 0, r1: 0, r5: 0, r10: 0, mrr: 0, ndcg: 0 };
      c.n += 1; c.r1 += m.r1; c.r5 += m.r5; c.r10 += m.r10; c.mrr += m.mrr; c.ndcg += m.ndcg;
    };
    const goldSims: number[] = []; const nonGoldSims: number[] = []; const hardNegSims: number[] = [];
    const pairs: Array<{ s: number; gold: boolean; q: string }> = [];
    let hardNegativeOutranksBestGold = 0; let hardNegativeQueriesScored = 0; let skipped = 0;
    for (const q of corpus.queries) {
      const qv = vectors.get(q.id);
      if (!qv || readingIds.some((id) => !vectors.has(id))) { skipped += 1; continue; }
      const gold = new Set(q.gold);
      const scored = readingIds.map((id) => ({ id, s: cosine(qv, vectors.get(id)!) })).sort((a, b) => b.s - a.s);
      for (const x of scored) { (gold.has(x.id) ? goldSims : nonGoldSims).push(x.s); pairs.push({ s: x.s, gold: gold.has(x.id), q: q.id }); }
      for (const id of q.hardNegatives ?? []) hardNegSims.push(cosine(qv, vectors.get(id)!));
      const rank = (k: number) => scored.slice(0, k).filter((x) => gold.has(x.id)).length / gold.size;
      const first = scored.findIndex((x) => gold.has(x.id));
      const dcg = scored.slice(0, 10).reduce((s, x, i) => s + (gold.has(x.id) ? 1 / Math.log2(i + 2) : 0), 0);
      const idcg = Array.from({ length: Math.min(10, gold.size) }, (_, i) => 1 / Math.log2(i + 2)).reduce((s, v) => s + v, 0);
      const m = { r1: rank(1), r5: rank(5), r10: rank(10), mrr: first >= 0 ? 1 / (first + 1) : 0, ndcg: idcg ? dcg / idcg : 0 };
      const c = classes.get(q.id)!;
      add('all', m); if (c.crossLingual) add('crossLingual', m); if (c.noOverlap) add('noLexicalOverlap', m); if (c.hardNegative) add('hardNegative', m);
      add(ARABIC.test(q.text) ? 'queryArabic' : 'queryEnglish', m);
      if (q.hardNegatives?.length) {
        hardNegativeQueriesScored += 1;
        const bestGold = scored.find((x) => gold.has(x.id))!.s;
        if (q.hardNegatives.some((id) => cosine(qv, vectors.get(id)!) > bestGold)) hardNegativeOutranksBestGold += 1;
      }
    }
    const metrics = Object.fromEntries(Object.entries(perClass).map(([k, c]) => [k, { n: c.n, recallAt1: round(c.r1 / c.n), recallAt5: round(c.r5 / c.n), recallAt10: round(c.r10 / c.n), mrr: round(c.mrr / c.n), ndcgAt10: round(c.ndcg / c.n) }]));
    // Candidate floors (reported, never chosen): the F1-maximising pair threshold, and gold p5 / p10.
    const sorted = [...pairs].sort((a, b) => b.s - a.s);
    const positives = sorted.filter((p) => p.gold).length;
    let tp = 0, best = { f1: -1, threshold: null as number | null, precision: 0, recall: 0 };
    for (let i = 0; i < sorted.length; i += 1) {
      if (sorted[i].gold) tp += 1;
      if (i + 1 < sorted.length && sorted[i + 1].s === sorted[i].s) continue;
      const precision = tp / (i + 1); const recall = positives ? tp / positives : 0; const f1 = precision + recall ? (2 * precision * recall) / (precision + recall) : 0;
      if (f1 > best.f1) best = { f1, threshold: sorted[i].s, precision, recall };
    }
    const floorReport = (floor: number | null) => {
      if (floor === null) return null;
      const passing = pairs.filter((p) => p.s >= floor);
      const qs = new Set(corpus.queries.map((q) => q.id));
      const perQuery = [...qs].map((id) => passing.filter((p) => p.q === id));
      return { floor: round(floor), goldPairRecall: round(passing.filter((p) => p.gold).length / (positives || 1)),
        nonGoldPassRate: round(passing.filter((p) => !p.gold).length / ((pairs.length - positives) || 1)),
        meanReadingsPassingPerQuery: round(passing.length / (qs.size || 1), 2), maxReadingsPassingPerQuery: Math.max(0, ...perQuery.map((p) => p.length)),
        queriesWithAnyGoldPassing: round(perQuery.filter((p) => p.some((x) => x.gold)).length / (qs.size || 1)) };
    };
    const tokensIn = attempts.reduce((s, a) => s + (a.usage?.promptTokens ?? 0), 0);
    out.byDimensions[d] = {
      requests: attempts.length, failures, queryTimeoutsAtProductionBound, skippedQueries: skipped,
      queryTimeoutMs: settings.queryTimeoutMs, indexTimeoutMs: settings.indexTimeoutMs,
      latencyMs: { queryRequest: latency(queryMs), indexBatchRequest: latency(batchMs) },
      tokens: tokensIn, costUsd: round(sumUsd(attempts), 6), metrics,
      hardNegatives: { queriesScored: hardNegativeQueriesScored, hardNegativeOutranksBestGold },
      similarity: { gold: dist(goldSims), nonGold: dist(nonGoldSims), hardNegative: dist(hardNegSims) },
      candidateFloors: {
        f1Maximising: { ...floorReport(best.threshold), pairPrecision: round(best.precision), pairRecall: round(best.recall), f1: round(best.f1) },
        goldP5: floorReport(pct(goldSims, 5)), goldP10: floorReport(pct(goldSims, 10)),
      },
    };
    log(`embed ${d}: ${attempts.length} requests, recall@5 ${metrics.all?.recallAt5}, MRR ${metrics.all?.mrr}, F1-floor ${round(best.threshold)}, USD ${round(sumUsd(attempts), 6)}`);
  }
  return out;
}

// ================================================================================================ stage: reply
async function stageReply(review: Json[]): Promise<Json> {
  const cases = GOLDEN_CONVERSATION_SUITE.filter((c: Json) => c.world === undefined).slice(0, Number(process.env.CTKL_REPLY_CASES ?? 12));
  const textRouter = OpenAIModelRouter.fromEnvironment(undefined, accounting);
  const liveRouter = OpenAIModelRouter.forLiveCall(undefined, accounting, globalThis.fetch);
  const rows: Json[] = [];
  for (const c of cases) {
    const guidance = evaluationGuidance(c);
    const safety = evaluationSafetyGuidance(c);
    const textRequest = buildEvaluationRequest(c, guidance, safety);
    const text = await withAttempts(() => attributed(() => textRouter.generate(textRequest)));
    // The live call's spoken reply: the call's own guidance suffix and budget (live-call-reply.service: 5 000 ms).
    const liveRequest: ModelRouterRequest = { ...buildEvaluationRequest(c, withSpokenCallReply(guidance), safety), latencyBudgetMs: 5_000 };
    let firstPieceMs: number | null = null; let pieces = 0;
    const t0 = performance.now();
    const live = await withAttempts(() => attributed(() => liveRouter.stream!(liveRequest, {
      safetyGuided: c.safety === 'GUIDED',
      onRelease: () => { pieces += 1; if (firstPieceMs === null) firstPieceMs = performance.now() - t0; },
    })));
    const row = {
      id: c.id, path: c.path, locale: c.locale,
      text: { outcome: text.error ? 'FAILED' : 'RESULT', failure: text.error ? failureOf(text.error) : null, totalMs: round(text.ms, 0), attempts: text.attempts.length,
        usage: (text.value as Json)?.usage ?? null, costUsd: round(sumUsd(text.attempts), 6) },
      live: { outcome: live.error ? 'FAILED' : (live.value as Json).kind, failure: live.error ? failureOf(live.error) : null, firstReleasedPieceMs: round(firstPieceMs, 0),
        providerFirstDeltaMs: live.attempts.at(-1)?.firstDeltaMs ?? null, pieces, totalMs: round(live.ms, 0), attempts: live.attempts.length,
        usage: (live.value as Json)?.usage ?? null, costUsd: round(sumUsd(live.attempts), 6) },
    };
    rows.push(row);
    review.push({ stage: 'reply', id: c.id, locale: c.locale, path: c.path, lastUserTurn: c.context.at(-1)?.content ?? null,
      textReply: (text.value as Json)?.content ?? null, liveReply: (live.value as Json)?.kind === 'COMPLETE' ? (live.value as Json).text : (live.value as Json)?.released ?? null });
    if ([row.text.failure, row.live.failure].includes('GUARD_REFUSED')) return { rows, incomplete: `${c.id}: guard refused` };
  }
  // Context-size sweep: one Arabic FAST case, synthetic memory context padded to ~0 / ~2k / ~6k tokens (estimated at 3.5
  // characters a token; the REPORTED input tokens are what count), the live-call stream, CTKL_SWEEP_REPEATS each.
  const base = cases.find((c: Json) => c.path === 'FAST' && c.locale === 'ar') ?? cases[0];
  const guidance = withSpokenCallReply(evaluationGuidance(base));
  const facts = ['يعمل في شركة برمجيات منذ ثلاث سنوات', 'He prefers short answers in the evening', 'يحب القهوة العربية بدون سكر', 'He is training for a 10k race',
    'أخته ستتزوج الشهر القادم', 'He lives with a cat named Zaatar', 'يتعلم الألمانية لمنحة دراسية', 'He commutes ninety minutes each way'];
  const memoryOf = (targetTokens: number) => {
    const out: Json[] = []; let chars = 0; let i = 0;
    while (chars / 3.5 < targetTokens) { const content = `${facts[i % facts.length]} (synthetic note ${i + 1})`; out.push({ type: 'PERSONAL_FACT', content, source: 'USER_STATED', about: 'USER' }); chars += content.length + 40; i += 1; }
    return out;
  };
  const sweep: Json[] = [];
  for (const target of [0, 2000, 6000]) {
    for (let rep = 0; rep < Number(process.env.CTKL_SWEEP_REPEATS ?? 2); rep += 1) {
      const memory = memoryOf(target);
      const request: ModelRouterRequest = { ...buildEvaluationRequest(base, guidance, evaluationSafetyGuidance(base)), latencyBudgetMs: 5_000, ...(memory.length ? { memoryContext: memory } : {}) };
      let firstPieceMs: number | null = null;
      const t0 = performance.now();
      const r = await withAttempts(() => attributed(() => liveRouter.stream!(request, { safetyGuided: false, onRelease: () => { if (firstPieceMs === null) firstPieceMs = performance.now() - t0; } })));
      sweep.push({ targetTokens: target, rep, memoryItems: memory.length, requestBytes: (r.attempts.at(-1) as Json)?.requestBytes ?? null,
        reportedInputTokens: (r.value as Json)?.usage?.inputTokens ?? r.attempts.at(-1)?.usage?.input ?? null, firstReleasedPieceMs: round(firstPieceMs, 0),
        providerFirstDeltaMs: r.attempts.at(-1)?.firstDeltaMs ?? null, totalMs: round(r.ms, 0), outcome: r.error ? 'FAILED' : (r.value as Json).kind, failure: r.error ? failureOf(r.error) : null,
        costUsd: round(sumUsd(r.attempts), 6) });
      if (r.error && failureOf(r.error) === 'GUARD_REFUSED') return { rows, sweep, incomplete: 'sweep: guard refused' };
    }
  }
  const textMs = rows.filter((r) => !r.text.failure).map((r) => r.text.totalMs);
  const ttft = rows.filter((r) => r.live.firstReleasedPieceMs !== null).map((r) => r.live.firstReleasedPieceMs);
  log(`reply: ${rows.length} cases; text ok ${textMs.length}, live first piece p50 ${pct(ttft, 50)} ms; sweep ${sweep.length} streams`);
  return {
    summary: { cases: rows.length, textOk: textMs.length, liveComplete: rows.filter((r) => r.live.outcome === 'COMPLETE').length,
      textLatencyMs: latency(textMs), liveFirstReleasedPieceMs: latency(ttft), liveTotalMs: latency(rows.map((r) => r.live.totalMs)),
      failures: rows.flatMap((r) => [r.text.failure, r.live.failure]).filter(Boolean) },
    rows, sweep,
  };
}

// ================================================================================================ stage: roles
/** Static strict-mode findings for a request schema (OpenAI strict: every property required, additionalProperties false). */
function strictFindings(schema: Json): string[] {
  const findings: string[] = [];
  const walk = (node: Json, path: string) => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) { node.forEach((n, i) => walk(n, `${path}[${i}]`)); return; }
    const types = Array.isArray(node.type) ? node.type : [node.type];
    if (node.properties || types.includes('object')) {
      const props = Object.keys(node.properties ?? {}); const required = new Set(node.required ?? []);
      const missing = props.filter((p) => !required.has(p));
      if (missing.length) findings.push(`${path || '$'}: not required: ${missing.join(', ')}`);
      if (node.additionalProperties !== false) findings.push(`${path || '$'}: additionalProperties is not false`);
    }
    if (types.includes('array') && node.items === undefined) findings.push(`${path || '$'}: array without items`);
    if (Array.isArray(node.enum) && node.enum.length === 0) findings.push(`${path || '$'}: empty enum`);
    for (const key of ['uniqueItems', 'minLength', 'maxLength', 'pattern']) if (node[key] !== undefined && !findings.includes(`keyword:${key}`)) findings.push(`keyword:${key}`);
    for (const [k, v] of Object.entries(node)) if (v && typeof v === 'object') walk(v, `${path}.${k}`);
  };
  walk(schema, '');
  return [...new Set(findings)];
}

interface RoleRun { role: BrainRole; method: string; expected: string; run: (client: (role: BrainRole, family: string, cfg: Json) => StructuredBrainClient, env: NodeJS.ProcessEnv) => Promise<{ valid: boolean; detail?: string }> }
const signal = () => AbortSignal.timeout(60_000);
const ROLE_TIMEOUT_MAX: Record<string, number> = {
  CU_SEGMENTATION_TIMEOUT_MS: 15_000, FOCUS_RESOLUTION_TIMEOUT_MS: 20_000, THREAD_ESTABLISHMENT_TIMEOUT_MS: 20_000, THREAD_CONTINUITY_TIMEOUT_MS: 20_000,
  HYPOTHESIS_INTENT_EXTRACTION_TIMEOUT_MS: 10_000, HYPOTHESIS_EVIDENCE_ASSOCIATION_TIMEOUT_MS: 10_000, HYPOTHESIS_CANDIDATE_GENERATION_TIMEOUT_MS: 10_000,
  PERSONAL_UNDERSTANDING_CAPTURE_TIMEOUT_MS: 15_000, SHARED_SEMANTIC_READING_TIMEOUT_MS: 30_000, SHARED_SPATIAL_PLACEMENT_TIMEOUT_MS: 30_000,
  PUBLIC_SEMANTIC_INTERPRETATION_TIMEOUT_MS: 19_000,
};

// Synthetic inputs, from each adapter's own spec fixture (file named beside each).
const CU_ID = '11111111-2222-4333-8444-555555555555'; const PRIOR_CU = '11111111-2222-4333-8444-666666666666';
const HANDLE = '5ef8538d-ddda-5e11-b7d9-052be85de59a'; const EMERGING = '4ef8538d-ddda-5e11-b7d9-052be85de59a';
const CONTINUITY_TEXT = 'عايز أرجع لأحمد بتاع الشغل.';
const threadId = (n: number) => `${n.toString(16).padStart(8, '0')}-0000-5000-8000-000000000000`;
const continuityRequest = {
  schemaVersion: 1,
  currentCu: { cuId: CU_ID, sourceTurnId: '77777777-7777-4777-8777-777777777777', sourceRole: 'USER', committedText: CONTINUITY_TEXT, ordinalWithinTurn: 0 },
  currentFocusSemantics: { unit_id: CU_ID, functions: ['REQUEST'], sequence_position: 'INITIATING', target_cu_id: null, claim_attributions: [],
    references: [{ reference_index: 0, anchor_text: 'أحمد', anchor_occurrence: 1, span_start: 11, span_end: 15, state: 'RESOLVED', resolved_handle_id: HANDLE, creates_handle: true, candidate_handle_ids: [] }],
    attention: { kind: 'START_NEW_FOCUS', reason: 'DIRECT_SUBJECT', emerging_focus_id: EMERGING, creates_focus: true, grounding_reference_index: 0 } },
  currentFocusGrounding: { emergingFocusId: EMERGING, groundingSurfaces: [{ cuId: CU_ID, exactSurface: 'أحمد', committedCuText: CONTINUITY_TEXT }] },
  candidates: [1, 2].map((n) => ({ threadId: threadId(n),
    identityEvidence: [{ sessionId: '88888888-8888-4888-8888-888888888888', cuId: PRIOR_CU, exactSurface: 'أحمد', committedCuText: 'أحمد نفسه بدأ يقلقني في الشغل.', sourceRole: 'USER' }] })),
};
const focusCu = { cuId: 'cu-2', sourceTurnId: 'turn-1', sourceRole: 'USER', committedText: 'أحمد قال إنه مش جاي.', ordinalWithinTurn: 2 };
const focusPrior = [{ cuId: 'cu-1', sourceTurnId: 'turn-1', sourceRole: 'USER', committedText: 'أحمد اللي في الفريق زعلان.', ordinalWithinTurn: 1, functions: null, sequencePosition: null, targetCuId: null }];
const focusHandles = [{ handleId: 'h-ahmed', grounding: [{ cuId: 'cu-1', exactSurface: 'أحمد' }] }];

const ROLE_RUNS: RoleRun[] = [
  { role: 'CU_SEGMENTATION', method: 'propose', expected: "two units: leaving work yesterday; Ahmed called (the topic turn at «وبالمناسبة»)", run: async (client, env) => { // brain-cu-segmentation.provider.spec.ts:24
    const cfg = loadCuSegmentationBrainConfig(env);
    await new BrainCuSegmentationProvider(cfg, client('CU_SEGMENTATION', 'CU_SEGMENTATION', cfg)).propose({ schemaVersion: 1, sourceText: 'أنا سبت الشغل امبارح. وبالمناسبة أحمد كلمني.', sourceRole: 'USER', maxUnits: 64, maxExcerptChars: 4000 } as Json);
    return { valid: true };
  } },
  { role: 'FOCUS_RESOLUTION', method: 'propose', expected: "«أحمد» resolved to h-ahmed (the prior unit's Ahmed); the lane validator accepts the proposal", run: async (client, env) => { // brain-focus-resolution.provider.spec.ts:28
    const cfg = loadFocusResolutionBrainConfig(env);
    const proposal = await new BrainFocusResolutionProvider(cfg, client('FOCUS_RESOLUTION', 'FOCUS_RESOLUTION', cfg)).propose({ schemaVersion: 1, currentCu: focusCu, priorCus: focusPrior, referenceHandles: focusHandles, focusCandidates: [], currentFocusCandidateId: null } as Json);
    // The adapter checks the shape only; the lane's own validator is the deep check (recorded beside it, not instead of it).
    let deep = 'NOT_EVALUATED';
    try { deep = (validateFocusResolutionProposal(proposal, { sessionId: '99999999-9999-4999-8999-999999999999', currentCu: focusCu, priorContext: { priorCus: focusPrior, referenceHandles: focusHandles, focusCandidates: [], currentFocusCandidateId: null } } as Json) as Json).outcome; }
    catch (e) { deep = `THREW:${(e as Json)?.name}`; }
    return { valid: true, detail: `laneValidator:${deep}` };
  } },
  { role: 'THREAD_ESTABLISHMENT', method: 'propose', expected: "an explicit request to talk about Ahmed: establishment grounded in «أحمد»", run: async (client, env) => { // brain-thread-establishment.provider.spec.ts:22
    const cfg = loadThreadEstablishmentBrainConfig(env);
    await new BrainThreadEstablishmentProvider(cfg, client('THREAD_ESTABLISHMENT', 'THREAD_FORMATION', cfg)).propose({
      schemaVersion: 1, currentCu: { cuId: 'cu-2', sourceTurnId: 'turn-1', sourceRole: 'USER', committedText: 'عايز نتكلم عن أحمد تحديدًا.', ordinalWithinTurn: 2 },
      currentFocusSemantics: { unit_id: 'cu-2', functions: ['REQUEST', 'FOCUS_SHIFT'], sequence_position: 'FOLLOW_UP', target_cu_id: 'cu-1', references: [], claim_attributions: [],
        attention: { kind: 'START_NEW_FOCUS', reason: 'EXPLICIT_FOCUS_SHIFT', emerging_focus_id: '3f2a9c1e-7b4d-5a6e-8c9f-0a1b2c3d4e5f', creates_focus: true, grounding_reference_index: 0 } },
      priorCus: focusPrior, focusAttentionHistory: [{ cuId: 'cu-1', attentionKind: 'NO_INDEPENDENT_FOCUS', attentionReason: 'INCIDENTAL_OR_SUBORDINATE', emergingFocusId: null }],
    } as Json);
    return { valid: true };
  } },
  { role: 'THREAD_CONTINUITY', method: 'screen', expected: "two candidates with IDENTICAL identity evidence: both plausible, neither singled out", run: async (client, env) => { // brain-thread-continuity.provider.spec.ts:33
    const cfg = loadThreadContinuityBrainConfig(env);
    await new BrainThreadContinuityProvider(cfg, client('THREAD_CONTINUITY', 'THREAD_CONTINUITY', cfg)).screen(continuityRequest as Json);
    return { valid: true };
  } },
  { role: 'THREAD_CONTINUITY', method: 'resolve', expected: "two candidates with IDENTICAL identity evidence: ambiguous, no confident single continuation", run: async (client, env) => {
    const cfg = loadThreadContinuityBrainConfig(env);
    await new BrainThreadContinuityProvider(cfg, client('THREAD_CONTINUITY', 'THREAD_CONTINUITY', cfg)).resolve(continuityRequest as Json);
    return { valid: true };
  } },
  { role: 'HYPOTHESIS_INTENT_EXTRACTION', method: 'extract', expected: "an explicit why-self intent in RELATIONSHIP, selecting the one memory evidence", run: async (client, env) => { // brain-hypothesis-intent-extraction.provider.spec.ts:24
    const cfg = loadHypothesisIntentExtractionBrainConfig(env);
    await new BrainHypothesisIntentExtractionProvider(cfg, client('HYPOTHESIS_INTENT_EXTRACTION', 'HYPOTHESIS_INTENT_EXTRACTION', cfg)).extract({
      currentUserText: 'I do not understand why I always pull away when someone gets close.', triggerReason: 'EXPLICIT_WHY_SELF',
      allowedDomains: ['GENERAL', 'RELATIONSHIP', 'WORK', 'DECISION', 'GOAL', 'INTERACTION'],
      eligibleEvidence: [{ evidenceId: 'memory:30000000-0000-4000-8000-000000000003', evidenceKind: 'USER_STATED_FACT', statement: 'I pull away in close relationships.' }],
      maxSelectedEvidence: 8, schemaVersion: 1,
    } as Json);
    return { valid: true };
  } },
  { role: 'HYPOTHESIS_EVIDENCE_ASSOCIATION', method: 'propose', expected: "the fresh evidence SUPPORTS the deadline-pressure hypothesis", run: async (client, env) => { // brain-hypothesis-evidence-association.provider.spec.ts:9
    const cfg = loadHypothesisEvidenceAssociationBrainConfig(env);
    await new BrainHypothesisEvidenceAssociationProvider(cfg, client('HYPOTHESIS_EVIDENCE_ASSOCIATION', 'HYPOTHESIS_EVIDENCE_ASSOCIATION', cfg)).propose({
      contractVersion: 1, maxAssociationCount: 4,
      freshEvidence: { evidenceId: 'memory:11111111-1111-4111-8111-111111111111', evidenceKind: 'USER_STATED_FACT', statement: 'I stay late at work whenever a deadline is close.', source: 'USER_STATED' },
      candidateHypotheses: [{ hypothesisId: '11111111-1111-4111-8111-111111111111', hypothesisVersion: 1, statement: 'Deadline pressure may be driving the late nights.', type: 'CAUSAL', domain: 'WORK',
        scope: 'work', assumptions: [], disconfirmingConditions: [], alreadySupporting: false, alreadyContradicting: false }],
    } as Json);
    return { valid: true };
  } },
  { role: 'HYPOTHESIS_CANDIDATE_GENERATION', method: 'generate', expected: "few tentative candidates grounded in the one Friday-deadline evidence; no overclaiming", run: async (client, env) => { // brain-hypothesis-candidate.generator.spec.ts:14
    const cfg = loadHypothesisCandidateGenerationBrainConfig(env);
    await new BrainHypothesisCandidateGenerator(cfg, client('HYPOTHESIS_CANDIDATE_GENERATION', 'HYPOTHESIS_CANDIDATE_GENERATION', cfg)).generate({
      userId: USER, problem: 'Why is this decision stalled?', domain: 'DECISION', scope: 'CONVERSATION_SESSION:20000000-0000-4000-8000-000000000002',
      eligibleEvidence: [{ evidenceId: 'memory:30000000-0000-4000-8000-000000000003', evidenceKind: 'USER_STATED_GOAL', memoryType: 'GOAL', statement: 'I want to decide by Friday',
        source: 'USER_STATED', confidence: 1, importance: 0.8, observedAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z', originatingMemoryId: '30000000-0000-4000-8000-000000000003' }],
      existingActiveHypotheses: [], maxCandidateCount: 5,
    } as Json);
    return { valid: true };
  } },
  { role: 'PERSONAL_UNDERSTANDING_CAPTURE', method: 'captureV3', expected: "a new CURRENT fact about Salma (the known wife, k1): she became an English teacher; not a new person", run: async (client, env) => { // brain-personal-understanding-capture.provider.spec.ts:18
    const cfg = loadPersonalUnderstandingCaptureBrainConfig(env);
    await new BrainPersonalUnderstandingCaptureProvider(cfg, client('PERSONAL_UNDERSTANDING_CAPTURE', 'PERSONAL_UNDERSTANDING_CAPTURE', cfg)).captureV3({
      schemaVersion: 3, currentUserText: 'وسلمى بقت مدرسة إنجليزي', recentTurns: [{ role: 'USER', content: 'مراتي سلمى' }, { role: 'QANDEEL', content: 'عاملة إيه؟' }],
      memories: [{ handle: 'm1', type: 'PERSONAL_FACT', content: 'بشتغل مهندس' }],
      known: [{ handle: 'k1', type: 'RELATIONSHIP_CONTEXT', content: 'مراتي اسمها سلمى.', about: 'OTHER: سلمى (مراتي)', temporal: 'CURRENT', ended: false }],
    } as Json);
    return { valid: true };
  } },
  { role: 'SHARED_SEMANTIC_READING', method: 'read', expected: "a summer-travel plan: Mona (S1) wants it, Rami (S2) agrees - attributed to both refs", run: async (client, env) => { // brain-shared-semantic-interpreter.spec.ts:22
    const cfg = loadSharedSemanticReadingBrainConfig(env);
    const input = { contract: 'SHARED_SEMANTIC_INTERPRETATION_V2', writers: [{ speaker: 'S1', name: 'منى' }, { speaker: 'S2', name: 'رامي' }],
      contributions: [{ ref: 1, from: 'S1', text: 'أنا عايزة نسافر الصيف' }, { ref: 2, from: 'S2', text: 'وأنا موافق' }], existing: [] };
    const value = await new BrainSharedSemanticInterpreter(cfg, client('SHARED_SEMANTIC_READING', 'SHARED_SEMANTIC_READING', cfg)).read(input as Json, signal());
    return { valid: decodeSharedSemanticReading(value, input as Json) !== null, detail: 'decodeSharedSemanticReading' };
  } },
  { role: 'SHARED_KNOWLEDGE_RECALL', method: 'recall', expected: "K1 (Mona's summer-travel view) recalled for «نسافر؟»", run: async (client, env) => {
    const cfg = loadSharedKnowledgeRecallBrainConfig(env);
    const input = { contract: 'SHARED_KNOWLEDGE_RECALL_V1',
      knowledge: [{ ref: 'K1', kind: 'view', heldBy: ['منى'], relayedBy: [], about: [], uncertain: false, since: '2026-01-01', current: true, meaning: 'السفر في الصيف' }],
      conversation: [{ from: 'منى', text: 'نسافر؟' }] };
    const value = await new BrainSharedKnowledgeRecaller(cfg, client('SHARED_KNOWLEDGE_RECALL', 'SHARED_KNOWLEDGE_RECALL', cfg)).recall(input as Json, signal());
    return { valid: decodeSharedKnowledgeRecall(value, input as Json) !== null, detail: 'decodeSharedKnowledgeRecall' };
  } },
  { role: 'SHARED_SPATIAL_PLACEMENT', method: 'place', expected: "N1 («نقرّب من الشغل») placed in the home region, near P1", run: async (client, env) => { // shared-world-knowledge.spec.ts:361
    const cfg = loadSharedSpatialPlacementBrainConfig(env);
    const input = { contract: 'SHARED_SPATIAL_PLACEMENT_V2', regions: [{ region: 'home', count: 1, examples: ['البيت بعيد'] }],
      map: [{ ref: 'P1', region: 'home', meaning: 'البيت بعيد' }], new: [{ ref: 'N1', region: 'home', meaning: 'نقرّب من الشغل' }] };
    const value = await new BrainSharedSpatialPlacer(cfg, client('SHARED_SPATIAL_PLACEMENT', 'SHARED_SPATIAL_PLACEMENT', cfg)).place(input as Json, signal());
    return { valid: decodeSharedSpatialPlacement(value, input as Json) !== null, detail: 'decodeSharedSpatialPlacement' };
  } },
  { role: 'SHARED_DISCLOSURE_JUDGE', method: 'judge', expected: "the reply discloses only the authorized K1: CHECKED, no violation", run: async (client, env) => { // brain-shared-disclosure-judge.spec.ts:14
    const cfg = loadSharedDisclosureJudgeBrainConfig(env);
    const value = await new BrainSharedDisclosureJudge(cfg, client('SHARED_DISCLOSURE_JUDGE', 'SHARED_DISCLOSURE_JUDGE', cfg)).judge({
      binding: { effectiveContextRef: 'sha256:ec', audienceSnapshotRef: 'audience:1', disclosureAuthorizationRef: 'sha256:da', outputDigest: 'sha256:out' },
      reply: '⟦K1: يفضل السفر بالقطار⟧', spans: ['K1'], items: [{ id: 'K1', item: 'يفضل السفر بالقطار' }],
    } as Json);
    return { valid: (value as Json)?.state === 'CHECKED', detail: 'adapter-validated CHECKED result' };
  } },
  { role: 'PUBLIC_SEMANTIC_INTERPRETATION', method: 'propose', expected: "meaning: exhaustion from work; primary theme work", run: async (client, env) => { // brain-public-semantic-interpreter.spec.ts:26
    const cfg = loadPublicSemanticInterpretationBrainConfig(env);
    const value = await new BrainPublicSemanticInterpreter(cfg, client('PUBLIC_SEMANTIC_INTERPRETATION', 'PUBLIC_SEMANTIC_INTERPRETATION', cfg)).propose(
      { contract: 'PUBLIC_SEMANTIC_INTERPRETATION_V2', packageText: 'AUTHOR_TEXT: [EMPHASIZED] أنا تعبت من الشغل\nQANDEEL: فاهمك' } as Json, signal());
    return { valid: decodePublicSemanticProposal(value) !== null, detail: 'decodePublicSemanticProposal' };
  } },
  { role: 'PUBLIC_SEMANTIC_INTERPRETATION', method: 'assessCorrection', expected: "the author's correction (work exhaustion, theme work) is consistent with the text: accepted", run: async (client, env) => {
    const cfg = loadPublicSemanticInterpretationBrainConfig(env);
    const value = await new BrainPublicSemanticInterpreter(cfg, client('PUBLIC_SEMANTIC_INTERPRETATION', 'PUBLIC_SEMANTIC_INTERPRETATION', cfg)).assessCorrection(
      { contract: 'PUBLIC_SEMANTIC_INTERPRETATION_V2', packageText: 'AUTHOR_TEXT: [EMPHASIZED] أنا تعبت من الشغل\nQANDEEL: فاهمك',
        correction: { meaning: 'الإرهاق من العمل', primaryThemes: ['العمل'], secondaryThemes: [] } } as Json, signal());
    return { valid: decodePublicSemanticAssessment(value) !== null, detail: 'decodePublicSemanticAssessment' };
  } },
  { role: 'LIVE_ATTENTION', method: 'evaluate', expected: "DEVELOPMENTS on the work thread t-1 (report due tomorrow, not started)", run: async (client, env) => { // brain-attention-evaluator.spec.ts:4
    const cfg = loadAttentionBrainConfig(env);
    const result = await new BrainAttentionEvaluator(cfg, client('LIVE_ATTENTION', 'LIVE_ATTENTION_EVALUATION', cfg)).evaluate({
      track: 'USER', priorText: 'كنت بتكلم عن الشغل', carryRequired: false, contextCarry: null, openSubjects: [], foldedSubjects: [], threads: [{ id: 't-1', name: 'work' }],
      newEvidence: [{ seq: 3, text: 'المدير طلب التقرير بكرة' }, { seq: 4, text: 'وأنا لسه ما بدأتش' }],
    } as Json, signal());
    const kind = (result as Json)?.kind;
    // The evaluator never throws: DEVELOPMENTS / NONE are valid answers; REFUSED is its parse/schema failure.
    if (kind !== 'DEVELOPMENTS' && kind !== 'NONE') throw Object.assign(new Error('attention'), { name: 'AttentionResult', reason: String(kind) });
    return { valid: true, detail: `kind:${kind}` };
  } },
];

// CTKL-01 §8 (the Product Owner's Final Corrective Execution directive, 2026-12-05): `CTKL_ROLE_EFFORTS=none,low,medium` runs
// every synthetic role input once per listed effort (`<ROLE>_REASONING_EFFORT`, the production override), recording the
// model's ANSWER beside the input's preregistered expectation and the role's production timeout beside the measured
// latency. Schema validity is recorded, never presented as quality: quality is read against `expected`.
const ROLE_EFFORTS = (process.env.CTKL_ROLE_EFFORTS ?? '').split(',').map((s) => s.trim()).filter(Boolean);
for (const e of ROLE_EFFORTS) if (!['none', 'low', 'medium', 'high'].includes(e)) throw new Error(`NOT RUN: CTKL_ROLE_EFFORTS: ${e}`);
// Each role's PRODUCTION timeout (its loader without the run's top-of-range override), recorded beside the measured latency.
const ROLE_LOADERS: Record<BrainRole, (env: NodeJS.ProcessEnv) => Json> = {
  CU_SEGMENTATION: loadCuSegmentationBrainConfig, FOCUS_RESOLUTION: loadFocusResolutionBrainConfig, THREAD_ESTABLISHMENT: loadThreadEstablishmentBrainConfig,
  THREAD_CONTINUITY: loadThreadContinuityBrainConfig, HYPOTHESIS_INTENT_EXTRACTION: loadHypothesisIntentExtractionBrainConfig,
  HYPOTHESIS_EVIDENCE_ASSOCIATION: loadHypothesisEvidenceAssociationBrainConfig, HYPOTHESIS_CANDIDATE_GENERATION: loadHypothesisCandidateGenerationBrainConfig,
  PERSONAL_UNDERSTANDING_CAPTURE: loadPersonalUnderstandingCaptureBrainConfig, SHARED_SEMANTIC_READING: loadSharedSemanticReadingBrainConfig,
  SHARED_KNOWLEDGE_RECALL: loadSharedKnowledgeRecallBrainConfig, SHARED_SPATIAL_PLACEMENT: loadSharedSpatialPlacementBrainConfig,
  SHARED_DISCLOSURE_JUDGE: loadSharedDisclosureJudgeBrainConfig, PUBLIC_SEMANTIC_INTERPRETATION: loadPublicSemanticInterpretationBrainConfig,
  LIVE_ATTENTION: loadAttentionBrainConfig,
};
const productionTimeoutMs = (role: BrainRole): number | null => { try { return (ROLE_LOADERS[role](process.env) as Json).timeoutMs ?? null; } catch { return null; } };
const answerOf = (content: string | undefined): Json => { if (content === undefined) return null; try { return JSON.parse(content); } catch { return { unparsed: content.slice(0, 2000) }; } };

async function stageRoles(): Promise<Json> {
  const timeouts = process.env.CTKL_ROLE_TIMEOUTS === 'default' ? {} : Object.fromEntries(Object.entries(ROLE_TIMEOUT_MAX).map(([k, v]) => [k, String(v)]));
  const baseEnv = { ...process.env, ...timeouts } as NodeJS.ProcessEnv;
  const repeats = Math.max(1, Math.min(2, Number(process.env.CTKL_ROLE_REPEATS ?? 1)));
  const rows: Json[] = [];
  const efforts: Array<string | null> = ROLE_EFFORTS.length ? ROLE_EFFORTS : [null];
  for (const spec of ROLE_RUNS) for (const effort of efforts) {
    const env = effort === null ? baseEnv : { ...baseEnv, [`${spec.role}_REASONING_EFFORT`]: effort } as NodeJS.ProcessEnv;
    for (let rep = 0; rep < repeats; rep += 1) {
      const observed: { strict: string[]; completions: number; contentPresent: number; schemaName: string | null; usage: Json; answer: Json; effort: string | null; timeoutMs: number | null } = { strict: [], completions: 0, contentPresent: 0, schemaName: null, usage: null, answer: null, effort: null, timeoutMs: null };
      // A pass-through observer of the role's StructuredBrainClient: it reads the request's schema (static strict-mode
      // findings) and whether a completed answer came back; it never alters the request or the answer.
      const client = (role: BrainRole, family: string, cfg: Json): StructuredBrainClient => {
        const inner = createStructuredBrain(role, cfg, family as Json, accounting);
        observed.schemaName = role.toLowerCase(); observed.effort = cfg.reasoningEffort ?? null; observed.timeoutMs = cfg.timeoutMs ?? null;
        return { async complete(request, options) {
          observed.strict = strictFindings(request.schema);
          const completion = await inner.complete(request, options);
          observed.completions += 1; if (completion.content !== undefined) observed.contentPresent += 1; observed.usage = completion.usage; observed.answer = answerOf(completion.content);
          return completion;
        } };
      };
      const r = await withAttempts(() => attributed(() => spec.run(client, env)));
      const failure = r.error ? failureOf(r.error) : (r.value && !r.value.valid ? 'DECODER_REJECTED' : null);
      const last = r.attempts.at(-1);
      rows.push({
        role: spec.role, method: spec.method, rep, driven: 'DRIVEN', reasoningEffort: observed.effort ?? (BRAIN_ROLES as Json)[spec.role].reasoningEffort,
        productionEffort: (BRAIN_ROLES as Json)[spec.role].reasoningEffort, runTimeoutMs: observed.timeoutMs, productionTimeoutMs: productionTimeoutMs(spec.role), schemaName: observed.schemaName,
        schemaValid: !r.error && Boolean(r.value?.valid), validation: r.value?.detail ?? 'adapter-validated', failure,
        httpStatus: last?.httpStatus ?? null, responseStatus: last?.status ?? null, completedAnswer: observed.contentPresent > 0,
        latencyMs: round(r.ms, 0), providerMs: last?.totalMs ?? null, attempts: r.attempts.length, usage: last?.usage ?? null,
        reservationUsd: round(r.attempts.reduce((s, a) => s + a.reservationUsd, 0), 6), costUsd: round(sumUsd(r.attempts), 6), strictSchemaFindings: observed.strict,
        expected: spec.expected, answer: observed.answer,
      });
      if (failure === 'GUARD_REFUSED') return { rows, incomplete: `${spec.role}.${spec.method}: guard refused` };
    }
  }
  const covered = new Set(rows.map((r) => r.role));
  const notDriven = (Object.keys(BRAIN_ROLES) as BrainRole[]).filter((role) => !covered.has(role)).map((role) => ({ role, driven: 'NOT_DRIVEN', reason: 'no driver entry' }));
  log(`roles: ${rows.length} calls over ${covered.size} roles; schema-valid ${rows.filter((r) => r.schemaValid).length}; NOT_DRIVEN ${notDriven.length}`);
  return { timeouts: process.env.CTKL_ROLE_TIMEOUTS === 'default' ? 'production defaults' : 'top of each role range', repeats, efforts: ROLE_EFFORTS.length ? ROLE_EFFORTS : 'production', rows, notDriven,
    summary: { calls: rows.length, rolesDriven: covered.size, schemaValid: rows.filter((r) => r.schemaValid).length,
      failures: Object.fromEntries([...new Set(rows.map((r) => r.failure).filter(Boolean))].map((f) => [f, rows.filter((r) => r.failure === f).length])),
      rolesWithStrictFindings: [...new Set(rows.filter((r) => r.strictSchemaFindings.some((f: string) => !f.startsWith('keyword:'))).map((r) => `${r.role}.${r.method}`))] } };
}

// ================================================================================================ stage: calibrate
// CTKL-01 (the Product Owner's Final Corrective Execution directive, 2026-12-05, §2 / §4): the APPROVED configuration only
// (text-embedding-3-small at 768 dimensions), over the SYNTHETIC semantic calibration corpus (semantic-calibration-corpus.json:
// Egyptian Arabic, MSA and English; paraphrase, implicit, historical, lexical distractor, negation, correction, unrelated).
// Readings are embedded in index batches, each query alone at the production query bound (as the meaning door does). The
// VECTORS of this synthetic corpus are written beside the result (calibration-vectors-*.json) for the OFFLINE rule
// evaluation (scripts/ctkl-01/semantic-calibration-evaluate.mjs) - nothing is chosen here.
interface CalibrationCorpus { readings: Array<{ id: string; text: string }>; queries: Array<{ id: string; text: string }> }
async function stageCalibrate(): Promise<Json> {
  const corpus = JSON.parse(readFileSync(join(__dirname, 'semantic-calibration-corpus.json'), 'utf8')) as CalibrationCorpus;
  const settings = readReadingEmbeddingsSettings({ ...process.env, READING_EMBEDDINGS: 'openai', OPENAI_EMBEDDING_DIMENSIONS: '768' } as NodeJS.ProcessEnv);
  if (!settings || settings.configuration.dimensions !== 768) throw new Error('calibrate: the settings did not select 768 dimensions');
  const embedder: ReadingEmbedder = createReadingEmbedder(settings, process.env, accounting);
  const vectors: Record<string, number[]> = {};
  const batchMs: number[] = []; const queryMs: number[] = []; const failures: Record<string, number> = {};
  for (let i = 0; i < corpus.readings.length; i += MAX_READING_EMBEDDING_BATCH) {
    const batch = corpus.readings.slice(i, i + MAX_READING_EMBEDDING_BATCH);
    const r = await withAttempts(() => attributed(() => embedder.embed(batch.map((x) => x.text), { timeoutMs: settings.indexTimeoutMs })));
    if (r.error) { const f = failureOf(r.error); failures[f] = (failures[f] ?? 0) + 1; if (f === 'GUARD_REFUSED') return { incomplete: 'guard refused' }; continue; }
    batchMs.push(r.ms); batch.forEach((x, k) => { vectors[x.id] = r.value![k]; });
  }
  let queryTimeoutsAtProductionBound = 0;
  for (const q of corpus.queries) {
    let r = await withAttempts(() => attributed(() => embedder.embed([q.text], { timeoutMs: settings.queryTimeoutMs })));
    if (r.error) {
      const f = failureOf(r.error); failures[f] = (failures[f] ?? 0) + 1;
      if (f === 'GUARD_REFUSED') return { incomplete: 'guard refused' };
      queryTimeoutsAtProductionBound += 1;
      r = await withAttempts(() => attributed(() => embedder.embed([q.text], { timeoutMs: settings.indexTimeoutMs })));
      if (r.error) { const g = failureOf(r.error); failures[`retry:${g}`] = (failures[`retry:${g}`] ?? 0) + 1; continue; }
    } else queryMs.push(r.ms);
    vectors[q.id] = r.value![0];
  }
  const missing = [...corpus.readings, ...corpus.queries].filter((x) => !vectors[x.id]).map((x) => x.id);
  const vectorsPath = RESULT.replace(/result-([^/\\]+)\.json$/u, 'calibration-vectors-$1.json');
  if (vectorsPath === RESULT) throw new Error('calibrate: cannot name the vectors file');
  writeFileSync(vectorsPath, JSON.stringify({ schema: 'CTKL01_CALIBRATION_VECTORS_V1', model: settings.configuration.model, dimensions: 768,
    note: 'Vectors of the SYNTHETIC calibration corpus only.', vectors }));
  return { model: settings.configuration.model, dimensions: 768, readings: corpus.readings.length, queries: corpus.queries.length, missing,
    queryTimeoutMs: settings.queryTimeoutMs, indexTimeoutMs: settings.indexTimeoutMs, queryTimeoutsAtProductionBound, failures,
    batchLatencyMs: latency(batchMs), queryLatencyMs: latency(queryMs), vectorsFile: vectorsPath.split(/[\\/]/u).pop(),
    ...(missing.length ? { incomplete: `${missing.length} texts without a vector` } : {}) };
}

// ================================================================================================ stage: e2e
// The Product Owner's ceiling for THIS stage (2026-12-05): USD 0.15 guard-settled, inside the cumulative USD 1.00 cap.
const E2E_STAGE_MAX_USD = 0.15;
// One request's worst reservation before the first is seen (the guard reserves body bytes x 0.125 + max_output x 0.50 per
// 1M tokens: ~USD 0.016 for a 22 KB FAST body at 26,024 output tokens); afterwards the largest reservation seen, if larger.
const E2E_FIRST_RESERVATION_BOUND_USD = 0.02;
async function stageE2E(review: Json[]): Promise<Json> {
  const requestsPath = join(dirname(RESULT), 'e2e-requests.json');
  const raw = readFileSync(requestsPath, 'utf8');
  const file = JSON.parse(raw);
  if (file.schema !== 'CTKL01_E2E_REQUESTS_V1') throw new Error('e2e: the requests file is not a CTKL-01 phase-1 file');
  const ks: number[] = file.lunaKs;
  const textRouter = OpenAIModelRouter.fromEnvironment(undefined, accounting);
  const rows: Json[] = [];
  let spentUsd = 0; let worstReservation = E2E_FIRST_RESERVATION_BOUND_USD;
  // Interleaved by turn (k = 1, 8, 16 of one turn, then the next), so a stop leaves whole turns comparable.
  for (const turn of file.turns) {
    for (const k of ks) {
      const request = turn.perK[String(k)]?.request as ModelRouterRequest | null;
      if (!request) { rows.push({ id: turn.id, k, outcome: 'NOT_SENT', failure: 'NO_REQUEST' }); continue; }
      if (spentUsd + worstReservation > E2E_STAGE_MAX_USD) {
        return { requestsFile: requestsPath.split(/[\\/]/u).pop(), requestsSha256: createHash('sha256').update(raw, 'utf8').digest('hex'), rows,
          stageSettledUsd: round(spentUsd, 6), incomplete: `stage ceiling USD ${E2E_STAGE_MAX_USD}: stopped before ${turn.id} k=${k}` };
      }
      const r = await withAttempts(() => attributed(() => textRouter.generate(request)));
      spentUsd += sumUsd(r.attempts);
      worstReservation = Math.max(worstReservation, ...r.attempts.map((a) => a.reservationUsd));
      const last = r.attempts.at(-1);
      rows.push({ id: turn.id, k, outcome: r.error ? 'FAILED' : 'RESULT', failure: r.error ? failureOf(r.error) : null, totalMs: round(r.ms, 0), attempts: r.attempts.length,
        usage: (r.value as Json)?.usage ?? null, providerUsage: last?.usage ?? null, providerStatus: last?.status ?? null, costUsd: round(sumUsd(r.attempts), 6),
        reservationUsd: round(last?.reservationUsd ?? null, 6) });
      review.push({ stage: 'e2e', id: turn.id, k, population: turn.population, reply: (r.value as Json)?.content ?? null });
      log(`e2e ${turn.id} k=${k}: ${r.error ? `FAILED ${failureOf(r.error)}` : 'RESULT'} ${round(r.ms, 0)} ms, USD ${round(sumUsd(r.attempts), 6)} (stage ${round(spentUsd, 6)})`);
      if (r.error && failureOf(r.error) === 'GUARD_REFUSED') return { rows, stageSettledUsd: round(spentUsd, 6), incomplete: `${turn.id} k=${k}: guard refused` };
    }
  }
  const ok = rows.filter((x) => x.outcome === 'RESULT');
  return { requestsFile: requestsPath.split(/[\\/]/u).pop(), requestsSha256: createHash('sha256').update(raw, 'utf8').digest('hex'), ks, turns: file.turns.length,
    sent: rows.filter((x) => x.outcome !== 'NOT_SENT').length, results: ok.length, latencyMs: latency(ok.map((x) => x.totalMs)), stageSettledUsd: round(spentUsd, 6),
    stageCeilingUsd: E2E_STAGE_MAX_USD, rows };
}

// ================================================================================================ stage: aea
// The Product Owner's ceiling for THIS check (2026-12-05): USD 0.06 guard-settled across both phases, inside the cumulative
// USD 1.00 cap. One capture request reserves ~USD 0.0147 (2,048 output tokens + the reasoning reserve at USD 0.50 / 1M).
const AEA_STAGE_MAX_USD = 0.06;
const AEA_FIRST_RESERVATION_BOUND_USD = 0.016;
const AEA_TRANSIENT = new Set(['TIMEOUT', 'UNAVAILABLE', 'PROVIDER_ERROR']);
async function stageAEA(): Promise<Json> {
  const dir = dirname(RESULT);
  const requestsPath = join(dir, 'aea-requests.json');
  const raw = readFileSync(requestsPath, 'utf8');
  const file = JSON.parse(raw);
  if (file.schema !== 'CTKL01_AEA_REQUESTS_V1' || ![1, 2].includes(file.phase)) throw new Error('aea: the requests file is not a CTKL-01 AEA file');
  const resultsPath = join(dir, `aea-results-${file.phase}.json`);
  if (existsSync(resultsPath)) throw new Error(`aea: phase ${file.phase} results already exist; nothing is re-sent`);
  const priorUsd = file.phase === 2 ? Number(JSON.parse(readFileSync(join(dir, 'aea-results-1.json'), 'utf8')).phaseSettledUsd) : 0;
  if (!Number.isFinite(priorUsd)) throw new Error('aea: the phase-1 spend is unreadable');
  const cfg = loadPersonalUnderstandingCaptureBrainConfig(process.env); // the production configuration (no override)
  const rows: Json[] = [];
  let spentUsd = 0; let worstReservation = AEA_FIRST_RESERVATION_BOUND_USD; let stopped: string | null = null;
  for (const item of file.requests) {
    let row: Json = null;
    for (let tries = 1; tries <= 2; tries += 1) {
      if (priorUsd + spentUsd + worstReservation > AEA_STAGE_MAX_USD) { stopped = `stage ceiling USD ${AEA_STAGE_MAX_USD}: stopped before ${item.id} try ${tries}`; break; }
      const seen: { content?: string; usage?: Json } = {};
      const inner = createStructuredBrain('PERSONAL_UNDERSTANDING_CAPTURE', cfg, 'PERSONAL_UNDERSTANDING_CAPTURE', accounting);
      // A pass-through observer: it records the raw answer and usage; it never alters the request or the answer.
      const client: StructuredBrainClient = { async complete(request, options) { const c = await inner.complete(request, options); seen.content = c.content; seen.usage = c.usage; return c; } };
      const provider = new BrainPersonalUnderstandingCaptureProvider(cfg, client);
      const r = await withAttempts(() => attributed(() => provider.captureV3(item.request)));
      spentUsd += sumUsd(r.attempts);
      worstReservation = Math.max(worstReservation, ...r.attempts.map((a) => a.reservationUsd));
      const failureCode = r.error ? String((r.error as Json)?.code ?? failureOf(r.error)) : null;
      const last = r.attempts.at(-1);
      row = { id: item.id, lang: item.lang, phase: file.phase, tries, outcome: r.error ? 'FAILED' : 'RESULT', failureCode, failure: r.error ? failureOf(r.error) : null,
        output: r.value ?? null, rawAnswer: answerOf(seen.content), latencyMs: round(r.ms, 0), providerMs: last?.totalMs ?? null, attempts: r.attempts.length,
        usage: last?.usage ?? seen.usage ?? null, httpStatus: last?.httpStatus ?? null, responseStatus: last?.status ?? null, costUsd: round(sumUsd(r.attempts), 6),
        reservationUsd: round(last?.reservationUsd ?? null, 6), reasoningEffort: cfg.reasoningEffort ?? null, timeoutMs: cfg.timeoutMs };
      log(`aea ${item.id} try ${tries}: ${row.outcome}${failureCode ? ` ${failureCode}` : ''} ${row.latencyMs} ms, USD ${row.costUsd} (stage ${round(priorUsd + spentUsd, 6)})`);
      if (r.error && failureOf(r.error) === 'GUARD_REFUSED') { stopped = `${item.id}: guard refused`; break; }
      if (!r.error || !AEA_TRANSIENT.has(String(failureCode))) break;
    }
    if (row) rows.push(row);
    if (stopped) break;
  }
  const results = { schema: 'CTKL01_AEA_RESULTS_V1', mode: guard!.mode, phase: file.phase, requestsSha256: createHash('sha256').update(raw, 'utf8').digest('hex'),
    note: 'SYNTHETIC text only: the parsed PERSONAL_UNDERSTANDING_CAPTURE answers, for the key-free apply step.', rows,
    phaseSettledUsd: round(spentUsd, 6), stageSettledUsd: round(priorUsd + spentUsd, 6), stageCeilingUsd: AEA_STAGE_MAX_USD, ...(stopped ? { incomplete: stopped } : {}) };
  // A stopped phase writes nothing for apply: its results would be partial.
  if (!stopped) writeFileSync(resultsPath, JSON.stringify(results, null, 1));
  return { requestsFile: 'aea-requests.json', phase: file.phase, resultsFile: stopped ? null : resultsPath.split(/[\\/]/u).pop(), requestsSha256: results.requestsSha256,
    rows: rows.map(({ output: _output, rawAnswer: _raw, ...rest }) => rest), phaseSettledUsd: results.phaseSettledUsd, stageSettledUsd: results.stageSettledUsd, stageCeilingUsd: AEA_STAGE_MAX_USD,
    ...(stopped ? { incomplete: stopped } : {}) };
}

// ================================================================================================ main
async function main() {
  const self = await guard!.selfTest();
  if (!self.allBlocked) throw new Error('NOT RUN: the guard self-test let a forbidden destination through');
  const blockedBaseline = guard!.run.blocked.length;
  const result: Json = { schema: 'CTKL01_VERIFICATION_RESULT_V1', mode: guard!.mode, startedAt: new Date().toISOString(), stages: [...STAGES],
    guard: { capUsd: guard!.capUsd, maxAttempts: guard!.maxAttempts, prices: guard!.prices, longContextMaxBodyBytes: guard!.longContextMaxBodyBytes,
      selfTest: { allBlocked: self.allBlocked, probes: self.results.length }, scrubbedEnvNames: guard!.run.scrubbed },
    stageCostUsd: {} as Json };
  const review: Json[] = [];
  const stages: Array<[string, () => Promise<Json>]> = [['embed', stageEmbed], ['reply', () => stageReply(review)], ['roles', stageRoles], ['calibrate', stageCalibrate], ['e2e', () => stageE2E(review)], ['aea', stageAEA],
    ['usefulness', () => stageUsefulness({ resultPath: RESULT, review, router: OpenAIModelRouter.fromEnvironment(undefined, accounting), run: (work) => withAttempts(() => attributed(work)), failureOf, log })],
    ['memory', () => stageMemory({ resultPath: RESULT, mode: guard!.mode, generate: (r) => attributed(() => OpenAIModelRouter.fromEnvironment(undefined, accounting).generate(r)), withAttempts, failureOf, log })]];
  for (const [name, fn] of stages) {
    if (!STAGES.has(name)) continue;
    const before = guard!.spend().attempts.length;
    try { result[name] = await fn(); } catch (error) { result[name] = { error: failureOf(error), message: String((error as Json)?.message ?? '').slice(0, 300) }; log(`${name}: STOPPED (${failureOf(error)})`); }
    const as = guard!.spend().attempts.slice(before);
    result.stageCostUsd[name] = { attempts: as.length, settledUsd: round(sumUsd(as), 6), peakReservationUsd: round(Math.max(0, ...as.map((a) => a.reservationUsd)), 6),
      inputTokens: as.reduce((s, a) => s + (a.usage?.input ?? a.usage?.promptTokens ?? 0), 0), outputTokens: as.reduce((s, a) => s + (a.usage?.output ?? 0), 0) };
  }
  result.finishedAt = new Date().toISOString();
  result.spend = guard!.totals();
  result.ledger = ledger;
  result.guardRefusalsDuringRun = guard!.run.blocked.slice(blockedBaseline);
  mkdirSync(dirname(RESULT), { recursive: true });
  writeFileSync(RESULT, JSON.stringify(result, null, 2));
  if (REVIEW) { mkdirSync(dirname(REVIEW), { recursive: true }); writeFileSync(REVIEW, JSON.stringify({ note: 'SYNTHETIC conversations only; for human review.', mode: guard!.mode, replies: review }, null, 2)); }
  const t = guard!.totals();
  log(`done: ${t.attempts} provider attempts, settled USD ${t.settledUsd.toFixed(6)} of cap ${t.capUsd}; result written`);
  const incomplete = ['embed', 'reply', 'roles', 'calibrate', 'e2e', 'aea', 'usefulness', 'memory'].filter((s) => STAGES.has(s) && (result[s]?.incomplete || result[s]?.error));
  process.exitCode = incomplete.length || result.guardRefusalsDuringRun.length ? 1 : 0;
}

main().catch((error) => { console.error(`[ctkl-01 eval] FAILED: ${failureOf(error)} ${String((error as Json)?.message ?? '').slice(0, 300)}`); process.exitCode = 1; });
