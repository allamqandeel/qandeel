import type {
  ModelRouterContextMessage,
  ModelRouterMemoryContext,
  ModelRouterRequest,
  ProcessingPath,
} from '../model-router/model-router.types';
import type { HumanIntelligenceProviderSemantics } from '../model-router/human-intelligence-provider-semantics.types';
import type { HypothesisReasoningContext } from '../hypothesis/hypothesis-reasoning-context.types';
import type { RecommendationGroundingContext } from '../recommendation/recommendation-grounding.types';
import type { QuestionContextV1 } from '../question/question-context.types';

// QIR-004 Integrated Context Budget & Conflict Resolution v1.
//
// AMENDMENT A3 (CROSS-TOPIC-KNOWLEDGE-LINKS-01, QAN-BL-INTEL-11; the Product Owner's decision, 2026-12-05) supersedes
// the ADMISSION unit below: every slice and the global ceiling now ADMIT by estimated input TOKENS of the full serialized
// request (model-router/input-token-estimate.ts; the token constants after the byte partition). The UTF-8 byte
// constants stay exactly as frozen, as RESOURCE ceilings only (4 bytes per budget token). The v1 text that follows is
// the historical v1 contract; where it says "not a token budget", A3 governs
// (docs/integrated-context-budget-conflict-resolution-v1.md, Amendment A3).
//
// The ONE QANDEEL-owned, provider-neutral structural ceiling on normalized
// model-input TEXT for a provider-generating turn.
//
// It is NOT a provider context-window claim, NOT an OpenAI/Anthropic/Gemini/
// Kimi tokenizer limit, NOT a token budget, NOT an output-token budget, NOT a
// Provider SLA, NOT a final provider-selection decision, and NOT a claim that
// the serialized API wire body is itself <= 131072 bytes. Provider capability /
// token-window fit remains a separate future layer after provider evaluation
// and selection, which stays explicitly deferred.
//
// The unit is UTF-8 bytes of text-bearing model input BEFORE adapter
// serialization, measured exactly as
//
//   UTF8(composeServerGuidance(request)) + SUM(UTF8(request.context[i].content))
//
// with UTF8(x) = Buffer.byteLength(x, 'utf8'). JavaScript `.length` (UTF-16 code
// units) is never the budget unit: one Arabic letter is 2 bytes and most emoji
// are 4 bytes, and both must be charged for what they actually cost.
export const GLOBAL_MODEL_INPUT_TEXT_BUDGET_BYTES = 131072;

// The exact partition. These are RESOURCE ISOLATION boundaries, never a
// truth ranking and never a shared first-come pool:
//
//   64 + 16 + 8 + 8 + 24 + 8 = 128 KiB
//
// There is NO borrowing. History cannot borrow unused Memory bytes,
// Memory cannot borrow unused History bytes, Human Intelligence cannot borrow
// unused Hypothesis bytes, the Hypothesis/Recommendation package cannot borrow
// unused Mandatory Core space, Question cannot borrow any other slice, and an
// ABSENT source donates its slice to nobody. This is what stops raw source
// SIZE from silently becoming source AUTHORITY.
export const MANDATORY_CORE_BUDGET_BYTES = 65536;
export const HISTORY_BUDGET_BYTES = 16384;
export const MEMORY_BUDGET_BYTES = 8192;
export const HUMAN_INTELLIGENCE_BUDGET_BYTES = 8192;
export const HYPOTHESIS_RECOMMENDATION_BUDGET_BYTES = 24576;

// QIR-006: the reviewed, versioned supersession of the QIR-004 v1 future
// reserve. The previously frozen 8 KiB reserve becomes the QIR-006 formal
// Question slice - the global 131072-byte ceiling is UNCHANGED, no other
// slice moved by a single byte, and the unused-future-reserve semantics are
// retired. Question is ATOMIC: the whole sanitized Question package fits this
// slice or the entire package is omitted for the turn; PARTIALLY_RETAINED is
// illegal for QUESTION.
export const QUESTION_BUDGET_BYTES = 8192;

// QIR-004 AMENDMENT A3 - the token-measured admission (docs/integrated-context-budget-conflict-resolution-v1.md, A3).
//
// Every slice ADMITS by the conservative input-token estimate (model-router/input-token-estimate.ts) of what it adds to
// the full serialized request: its rendered guidance, or for History its messages WITH their role framing. Mandatory
// Core carries the instructions and the current user turn with their framing and the request's reply priming. No
// provider token count is ever asked for (no paid or networked count per turn); no fixed count of items exists.
//
// Derivation: each token slice is its frozen byte slice divided by 4 - the repository's existing tokens-per-byte figure
// (the live call's window, the Adaptive Knowledge Context), and below every bytes-per-token ratio GPT-6 Luna reported on
// 2026-12-05 (4.29 - 5.41 over 27 rebuilt requests; A3 section A3.3) - so no slice holds fewer real tokens than v1 held
// for the measured content. The isolation rules are unchanged: no borrowing, an absent source donates nothing.
//
//   16384 + 4096 + 2048 + 2048 + 6144 + 2048 = 32768 tokens
//
// The byte constants above remain as RESOURCE ceilings (each exactly 4 bytes per budget token). By the estimator's
// floor (every code point except a Latin letter weighs >= a quarter token per UTF-8 byte), text without Latin letters
// within a token slice is always within its byte ceiling: an Arabic package is decided by its tokens, never by its
// bytes. Only Latin-letter-heavy text can reach a byte ceiling first, and there it keeps exactly its v1 capacity.
export const GLOBAL_MODEL_INPUT_TOKEN_BUDGET = 32768;
export const MANDATORY_CORE_BUDGET_TOKENS = 16384;
export const HISTORY_BUDGET_TOKENS = 4096;
export const MEMORY_BUDGET_TOKENS = 2048;
export const HUMAN_INTELLIGENCE_BUDGET_TOKENS = 2048;
export const HYPOTHESIS_RECOMMENDATION_BUDGET_TOKENS = 6144;
export const QUESTION_BUDGET_TOKENS = 2048;

/** Each byte resource ceiling is exactly this many bytes per budget token (A3: the floor makes it never bind Arabic). */
export const RESOURCE_BYTES_PER_BUDGET_TOKEN = 4;

// The output and reasoning RESERVE of a provider-generating request, per path: the most the configured reply routers
// may generate, accounted beside the input so the whole request (input + reserve) has one stated ceiling. FAST: the
// 1,024-token answer bound plus OpenAI's documented 25,000-token reasoning reserve (openai-client:
// OPENAI_REASONING_RESERVE_TOKENS, added whenever the path reasons; FAST reasons at `low`). DEEP: 2,800 + 25,000
// (DeepSeek counts its thinking inside its 2,800). The live call assembles on FAST and generates at most 160 (+ the
// reserve only if its effort is raised above `none`), within FAST's reserve. The assembler spec pins every router's
// configured cap at or below these.
export const MODEL_OUTPUT_RESERVE_TOKENS: Readonly<Record<ProcessingPath, number>> = { FAST: 26024, DEEP: 27800 };

/**
 * The whole request: the input ceiling plus the largest reserve. A stated QANDEEL ceiling, not a provider window claim:
 * it is far below GPT-6 Luna's 272,000-token long-context price threshold (scripts/ctkl-01/openai-guard.cjs); DeepSeek's
 * window is not recorded in the repository (A3 section A3.9).
 */
export const MODEL_REQUEST_TOKEN_CEILING = GLOBAL_MODEL_INPUT_TOKEN_BUDGET + MODEL_OUTPUT_RESERVE_TOKENS.DEEP;

export const INTEGRATED_CONTEXT_BUDGET_POLICY_VERSION = '1';
// A3: the policy version above is the v1 contract's; A3's admission is versioned here.
export const INTEGRATED_CONTEXT_TOKEN_BUDGET_AMENDMENT = 'A3';

// The finite QIR-004 telemetry vocabularies. Numeric byte values are metric
// VALUES, never labels.
export type IntegratedContextBudgetSource =
  | 'HISTORY'
  | 'MEMORY'
  | 'HUMAN_INTELLIGENCE'
  | 'HYPOTHESIS_RECOMMENDATION'
  | 'QUESTION';

// NOT_PRESENT is presence bookkeeping ONLY. QIR-004 never reinterprets it as
// "legitimately empty", "unavailable", or "expired": those distinctions belong
// to QIR-003's typed source outcomes and stay separately observable through
// QIR-003 telemetry.
//
// PARTIALLY_RETAINED is valid only for HISTORY and MEMORY: Human
// Intelligence, the Hypothesis/Recommendation package, and Question (QIR-006)
// are ATOMIC.
export type IntegratedContextBudgetOutcome =
  | 'NOT_PRESENT'
  | 'INCLUDED_FULL'
  | 'PARTIALLY_RETAINED'
  | 'OMITTED_BUDGET';

export type IntegratedContextBudgetComponent =
  | 'MANDATORY_CORE'
  | 'HISTORY'
  | 'MEMORY'
  | 'HUMAN_INTELLIGENCE'
  | 'HYPOTHESIS_RECOMMENDATION'
  | 'QUESTION'
  | 'FINAL_TOTAL';

export type IntegratedContextBudgetMeasurement = 'OFFERED' | 'RETAINED' | 'FINAL';

/**
 * The ONE sanitized QIR-004 structural/integrity failure identity.
 *
 * It carries NO user content, NO Memory content, NO Hypothesis text, NO
 * Recommendation data, NO Human Intelligence values, NO identifier, and NO byte
 * count: the message is a fixed code. It is raised for malformed canonical
 * conversation shape, a missing or mismatched current user turn, Mandatory Core
 * over budget, Recommendation present without its owning Hypothesis, impossible
 * or non-additive byte accounting, and a final normalized input that still
 * exceeds the global ceiling after compliant source allocation.
 *
 * It always fails the turn CLOSED before provider generation through the
 * existing Conversation Orchestrator outer failure path. It is never repaired
 * by trimming Mandatory Core and never softened into a degraded turn.
 */
export class IntegratedContextBudgetInvariantError extends Error {
  constructor() {
    super('INTEGRATED_CONTEXT_BUDGET_INVARIANT');
    this.name = 'IntegratedContextBudgetInvariantError';
  }
}

/**
 * The QIR-004 assembly input.
 *
 * It carries the canonical conversation messages produced by
 * `ContextBuilderService.build(...)`, the canonical current user content the
 * Orchestrator holds independently, and the already-decided execution semantics
 * QIR-004 only carries through: task, FAST/DEEP path, complexity mapping,
 * provider latency budget, cost budget, safety level, locale, and modality.
 * QIR-004 owns none of those decisions.
 */
export interface IntegratedContextAssemblyInput {
  readonly task: 'CONVERSATIONAL_RESPONSE';
  readonly path: ProcessingPath;
  readonly complexity: 'LOW' | 'HIGH';
  readonly behavioralGuidance: string;
  readonly safetyGuidance?: string;
  readonly messages: ReadonlyArray<ModelRouterContextMessage>;
  readonly currentUserContent: string;
  readonly memoryContext?: ReadonlyArray<ModelRouterMemoryContext>;
  readonly humanIntelligence?: HumanIntelligenceProviderSemantics;
  readonly hypothesisContext?: HypothesisReasoningContext;
  readonly recommendationContext?: RecommendationGroundingContext;
  readonly questionContext?: QuestionContextV1;
  readonly locale: 'ar' | 'en' | 'und';
  readonly modality: 'TEXT';
  readonly latencyBudgetMs: number;
  readonly costBudget: 'LOW';
  readonly safetyLevel: 'STANDARD';
}

/** Per-source budget decision. Presence/coverage only - never authority. */
export interface IntegratedContextSourceDecision {
  readonly source: IntegratedContextBudgetSource;
  readonly outcome: IntegratedContextBudgetOutcome;
  readonly offeredBytes: number;
  readonly retainedBytes: number;
  /** A3: the estimated input tokens the source offered and kept (its admission unit). */
  readonly offeredTokens: number;
  readonly retainedTokens: number;
  /**
   * A3: present only when something was left out - which limit decided: the TOKEN slice (the admission rule) or the
   * byte RESOURCE ceiling (reachable only by Latin-letter-heavy text; never by text without Latin letters).
   */
  readonly limitedBy?: 'TOKEN_BUDGET' | 'BYTE_RESOURCE_CEILING';
}

/**
 * The QIR-004 assembly result: the ONE normalized provider request plus the
 * bounded structural accounting that proves it. The accounting is per-turn
 * ephemeral - it is never persisted, and QIR-004 adds no database migration.
 */
export interface IntegratedContextAssemblyResult {
  readonly request: ModelRouterRequest;
  readonly mandatoryCoreBytes: number;
  readonly finalTextBytes: number;
  /** A3: Mandatory Core in estimated tokens (instructions + current user turn, their framing, the reply priming). */
  readonly mandatoryCoreTokens: number;
  /** A3: the full serialized request's estimated input tokens. */
  readonly finalInputTokens: number;
  /** A3: the path's output + reasoning reserve, and the whole request it implies (input + reserve). */
  readonly outputReserveTokens: number;
  readonly finalRequestTokens: number;
  readonly decisions: ReadonlyArray<IntegratedContextSourceDecision>;
}
