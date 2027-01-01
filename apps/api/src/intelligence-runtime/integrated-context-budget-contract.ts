import type { ModelRouterContextMessage, ModelRouterRequest, ProcessingPath } from '../model-router/model-router.types';
import type { HumanIntelligenceProviderSemantics } from '../model-router/human-intelligence-provider-semantics.types';
import type { PersonalKnowledgeItem, PersonalReplyKnowledge, PlacedKnowledge, ReplyMoment } from '../model-router/personal-reply-context.types';

// QIR-004 Integrated Context Budget, as ISR-01 Stage 5 amends it for the Personal reply (CA-S5-07; binding amendments
// record 5; docs/integrated-context-budget-conflict-resolution-v1.md, Amendment A4).
//
// UNCHANGED: one provider-neutral ceiling on the whole request, 32,768 estimated input tokens within 131,072 UTF-8 bytes;
// the admission unit is the conservative token estimate of the full rendered request (Amendment A3), the byte ceiling is
// a resource ceiling; whole exchanges and whole items only; nothing is ever cut or summarized.
//
// CHANGED: a figure below is a source's GUARANTEED MINIMUM, not its maximum. What the others leave unused goes, in one
// pass, to the conversation first and then to knowledge that already qualified for this turn. There is no count of
// exchanges or items anywhere. The formal Question and Recommendation slices are gone with those sources (CA-S5-03 / 04).
//
//   12288 + 8192 + (4096 + 6144) + 2048 = 32768 tokens
export const GLOBAL_MODEL_INPUT_TOKEN_BUDGET = 32768;
/** The instructions, the turn's moment and the person's message are always sent whole; this is only what is set aside. */
export const MANDATORY_CORE_BUDGET_TOKENS = 12288;
export const HISTORY_BUDGET_TOKENS = 8192;
/** Memories, Picture sentences and awaited matters. */
export const MEMORY_BUDGET_TOKENS = 4096;
/** Readings. The knowledge supply keeps the two apart while selecting; here they are one block of items. */
export const READINGS_BUDGET_TOKENS = 6144;
export const HUMAN_INTELLIGENCE_BUDGET_TOKENS = 2048;

export const RESOURCE_BYTES_PER_BUDGET_TOKEN = 4;
export const GLOBAL_MODEL_INPUT_TEXT_BUDGET_BYTES = GLOBAL_MODEL_INPUT_TOKEN_BUDGET * RESOURCE_BYTES_PER_BUDGET_TOKEN;

/** CA-S5-08: the most a Personal reply may write. A ceiling, never a target; a live call keeps its own router's bound. */
export const PERSONAL_REPLY_ANSWER_TOKENS = 2800;

// The output and reasoning RESERVE accounted beside the input: the 2,800-token answer ceiling plus OpenAI's documented
// 25,000-token reasoning reserve (openai-client: OPENAI_REASONING_RESERVE_TOKENS). The assembler spec pins every router's
// configured cap at or below it.
export const MODEL_OUTPUT_RESERVE_TOKENS: Readonly<Record<ProcessingPath, number>> = { FAST: 27800, DEEP: 27800 };
export const MODEL_REQUEST_TOKEN_CEILING = GLOBAL_MODEL_INPUT_TOKEN_BUDGET + MODEL_OUTPUT_RESERVE_TOKENS.DEEP;

export const INTEGRATED_CONTEXT_BUDGET_POLICY_VERSION = '1';
export const INTEGRATED_CONTEXT_TOKEN_BUDGET_AMENDMENT = 'A4';

export type IntegratedContextBudgetSource = 'HISTORY' | 'MEMORY' | 'HUMAN_INTELLIGENCE';
export type IntegratedContextBudgetOutcome = 'NOT_PRESENT' | 'INCLUDED_FULL' | 'PARTIALLY_RETAINED' | 'OMITTED_BUDGET';
export type IntegratedContextBudgetComponent = 'MANDATORY_CORE' | IntegratedContextBudgetSource | 'FINAL_TOTAL';
export type IntegratedContextBudgetMeasurement = 'OFFERED' | 'RETAINED' | 'FINAL';

/**
 * The one sanitized structural failure: a malformed conversation, a missing or mismatched current message, a request that
 * cannot fit even without optional context, or accounting that does not reconcile. It carries no content, no identifier
 * and no count, and fails the turn closed before the provider is called.
 */
export class IntegratedContextBudgetInvariantError extends Error {
  constructor() {
    super('INTEGRATED_CONTEXT_BUDGET_INVARIANT');
    this.name = 'IntegratedContextBudgetInvariantError';
  }
}

/** Of the capacity left over, what older exchanges the message reaches back to may use before the newest ones extend. */
export const EARLIER_EXCHANGES_BUDGET_TOKENS = 2_048;
/** R3 WP4-B: how much of its room a conversation longer than it may leave empty, so that one reply repeats the beginning of the one before it. */
export const HISTORY_STEP_TOKENS = 4_096;
/**
 * ISR-01 Stage 5, Steps 2 and 3: what the last messages brought shares the guaranteed room of what is known, for as many exchanges
 * as an item stayed in play before (recencyTurns). What older messages brought stays while the conversation leaves it room: it never
 * takes the place of the conversation itself.
 */
export const RECENTLY_BROUGHT_EXCHANGES = 3;

export interface IntegratedContextAssemblyInput {
  readonly path: ProcessingPath;
  /** The instruction set's id and its text (personal-reply-instructions.ts). */
  readonly instructionSet: string;
  readonly instructions: string;
  readonly safetyGuidance?: string;
  /** The conversation, whole exchanges oldest first, then the current message. */
  readonly messages: ReadonlyArray<ModelRouterContextMessage>;
  readonly currentUserContent: string;
  /** How many of the newest exchanges are the conversation itself; the ones before them are there only to be reached back to. Absent: all. */
  readonly conversationPage?: number;
  /**
   * Which of the exchanges that found no room the person's message reaches back to, best first (indexes into the list
   * given). They use capacity left over, up to EARLIER_EXCHANGES_BUDGET_TOKENS; without it only the newest are carried.
   */
  readonly earlierExchanges?: (older: ReadonlyArray<{ readonly user: string; readonly reply: string }>) => readonly number[];
  readonly knowledge?: PersonalReplyKnowledge;
  /** Items that qualified for this turn beyond the guaranteed room, best first; they use only capacity left over. */
  readonly knowledgeOverflow?: readonly PersonalKnowledgeItem[];
  /** Handles carried together or not at all, wherever they are offered. */
  readonly knowledgeTogether?: ReadonlyArray<readonly string[]>;
  /**
   * For an item that says nothing beyond the messages it was formed from: the digests of those messages. While the request
   * carries all of them, the conversation itself is where Luna has it and the item is not sent a second time.
   */
  readonly knowledgeSaidIn?: ReadonlyMap<string, readonly string[]>;
  /** Unified path: what earlier messages brought. Part of its exchange: it is carried, and costs, with it. */
  readonly knowledgePlaced?: readonly PlacedKnowledge[];
  /** Handles of `knowledgePlaced` this message brings again: offered with it when their exchange is not carried. */
  readonly knowledgePlacedAgain?: ReadonlySet<string>;
  readonly moment: ReplyMoment;
  readonly humanIntelligence?: HumanIntelligenceProviderSemantics;
  readonly locale: 'ar' | 'en' | 'und';
  readonly latencyBudgetMs: number;
  /** Absent for a live call, whose router owns its bound. */
  readonly answerTokens?: number;
}

export interface IntegratedContextSourceDecision {
  readonly source: IntegratedContextBudgetSource;
  readonly outcome: IntegratedContextBudgetOutcome;
  readonly offeredBytes: number;
  readonly retainedBytes: number;
  readonly offeredTokens: number;
  readonly retainedTokens: number;
}

/** The one provider request and its per-turn accounting (never persisted). */
export interface IntegratedContextAssemblyResult {
  readonly request: ModelRouterRequest;
  readonly mandatoryCoreBytes: number;
  readonly finalTextBytes: number;
  readonly mandatoryCoreTokens: number;
  readonly finalInputTokens: number;
  readonly outputReserveTokens: number;
  readonly finalRequestTokens: number;
  readonly decisions: ReadonlyArray<IntegratedContextSourceDecision>;
  /** The items the conversation itself carries (`knowledgeSaidIn`), each with the messages that say it: with Luna, not sent again. */
  readonly inConversation: ReadonlyMap<string, string>;
}

/** The Shared World and Public World replies' own history bound (UTF-8 bytes), unchanged by Stage 5: they do not assemble here. */
export const HISTORY_BUDGET_BYTES = 16384;
