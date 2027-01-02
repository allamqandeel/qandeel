import { Inject, Injectable, Optional, ServiceUnavailableException } from '@nestjs/common';
import type { MemoryStanding } from '../capabilities/andeel-capability-catalogue';
import { CognitionGateService, replyKnowledgeTopics, type ReplyKnowledgeGate, type ReplyPermission } from '../cognition/cognition-gate.service';
import { ProviderDisclosureGateService } from '../cognition/provider-disclosure.service';
import { IntegratedContextBudgetAssemblerService } from '../intelligence-runtime/integrated-context-budget-assembler.service';
import { PERSONAL_REPLY_ANSWER_TOKENS, type IntegratedContextAssemblyResult } from '../intelligence-runtime/integrated-context-budget-contract';
import type { InteractionPreferences } from '../interaction-preferences/interaction-preferences.types';
import { MemoryDataApiError } from '../memory/memory-data-api.service';
import type { ModelRouterContextMessage } from '../model-router/model-router.types';
import type { SuppliedHandle } from '../model-router/personal-reply-context.types';
import { CorrelationService } from '../observability/correlation.service';
import { TelemetryService } from '../observability/telemetry.service';
import type { TurnCapabilities } from '../reply-intents/reply-intents.service';
import { SPEECH_HINT_POLICY } from '../speech-rendering';
import { rankEarlierExchanges, withoutForgotten } from './earlier-exchanges';
import { resolveConversationLocale } from './conversation-turn-locale';
import { PERSONAL_INSTRUCTION_SET, buildPersonalInstructions, type PersonalReplySurface } from './personal-reply-instructions';
import {
  PERSONAL_REPLY_KNOWLEDGE, REPLY_CONTINUITY,
  type PersonalKnowledgeTurn, type PersonalReplyKnowledgeSupply, type ReplyContinuityReader, type SuppliedPersonalKnowledge,
} from './personal-reply-request.types';
import { CONVERSATION_READ_PAGE } from './context-builder.service';
import { remindersMoment } from '../reminders/reminders.service';
import { REPLY_REMINDERS, type ReplyReminders, type ReplyRemindersReader } from '../reminders/reminders.types';
import { withSaidElsewhere } from './said-elsewhere';
import { NO_CONTINUITY, replyMoment, type ReplyContinuity } from './reply-moment';
import { suppliedMemoryQuestion } from '../memory/memory-control.service';
import type { OpenMemoryQuestion } from '../memory/memory-control.types';
import { OPEN_MEMORY_QUESTION_GUIDANCE } from './open-memory-question';

/** How long a reply may wait for what is known: the Data API's own transport bound (QIR-003). Past it, it is left out. */
export const REPLY_KNOWLEDGE_WAIT_MS = 5_000;
/** The shared history is a few counted facts; a slow read of them never holds a reply. */
export const REPLY_CONTINUITY_WAIT_MS = 500;

const NOTHING_SUPPLIED: SuppliedPersonalKnowledge = Object.freeze({ knowledge: { aboutThisPerson: [], inPlay: [] }, overflow: [], handles: [] });

export interface PersonalReplyAssembly {
  readonly surface: PersonalReplySurface;
  readonly messages: ReadonlyArray<ModelRouterContextMessage>;
  /**
   * QAN-BL-INTEL-52: reads `messages` again, as they stand now. Asked only when the person withdrew while this reply was being prepared:
   * the history was read before it and may repeat what is no longer Luna's to use. Failing it fails the turn, as the first read does.
   */
  readonly readAgain?: () => Promise<ReadonlyArray<ModelRouterContextMessage>>;
  readonly currentUserContent: string;
  readonly preferences: InteractionPreferences;
  readonly safety: { readonly disposition: 'ALLOW' | 'GUIDED'; readonly guidance?: string };
  readonly capabilities: TurnCapabilities;
  /** One further instruction of this turn (an open correction to confirm). */
  readonly turnInstruction?: string;
  /** The question about what is kept of them that is open for this message (0320). */
  readonly openQuestion?: OpenMemoryQuestion | null;
  readonly languageInEffect?: string | null;
  readonly latencyBudgetMs: number;
}

export interface AssembledPersonalReply extends IntegratedContextAssemblyResult {
  /** The records behind what the FINAL request gives Luna, as an item or as the person's own message, and only those. */
  readonly supplied: readonly SuppliedHandle[];
  /** Whether `turnInstruction` is in the request (it rests on stored knowledge, so it is not once the person withdrew). */
  readonly instructed: boolean;
  /** Nothing in the request rests on what is stored about the person, beyond what the conversation itself says (0317). */
  readonly givenNothing: boolean;
  /** R3 WP5: the reminders this reply was told of, so that what it says of one of them names the right one. */
  readonly reminders?: ReplyReminders;
}

export interface OpenPersonalReply {
  readonly disclosure: ReturnType<ProviderDisclosureGateService['replyGate']> | undefined;
  assemble(input: PersonalReplyAssembly): Promise<AssembledPersonalReply>;
  /** Older exchanges a surface found itself (a call's retrieval), without those something since forgotten was formed from. */
  withoutForgotten<T extends { readonly user: string }>(exchanges: readonly T[]): Promise<T[]>;
}

/**
 * ISR-01 Stage 5 — the ONE builder of a Personal reply's request: a typed turn, a voice note and a live call receive the
 * same instructions, the same knowledge, the same moment and the same budgets; only the surface line, the speech grammar
 * and the latency bound differ.
 *
 * `open` launches the reads at once (what is known, the shared history, consent coverage, the provider disclosure), beside
 * whatever else the turn reads; `assemble` joins them. An unavailable source is left out and is never told as "nothing is
 * known"; an authority or integrity failure of the knowledge read fails the turn before the provider is called.
 */
@Injectable()
export class PersonalReplyRequestService {
  constructor(
    private readonly assembler: IntegratedContextBudgetAssemblerService,
    private readonly telemetry: TelemetryService,
    private readonly correlation: CorrelationService,
    @Optional() @Inject(PERSONAL_REPLY_KNOWLEDGE) private readonly knowledge?: PersonalReplyKnowledgeSupply,
    @Optional() @Inject(REPLY_CONTINUITY) private readonly continuity?: ReplyContinuityReader,
    @Optional() private readonly cognition?: CognitionGateService,
    @Optional() private readonly providerDisclosure?: ProviderDisclosureGateService,
    @Optional() @Inject(REPLY_REMINDERS) private readonly reminders?: ReplyRemindersReader,
  ) {}

  open(turn: Omit<PersonalKnowledgeTurn, 'covered'>): OpenPersonalReply {
    const now = new Date();
    const gate = this.cognition?.replyKnowledgeGate(turn.userId);
    const disclosure = this.providerDisclosure?.replyGate(turn.userId);
    const known = this.readKnowledge({ ...turn, ...(gate ? { covered: gate.answer } : {}) });
    const continuity = this.readContinuity(turn);
    const asked = this.readReminders(turn);
    // Handled at once, so a failure that settles before the join is never unhandled; the join still sees the original.
    known.catch(() => undefined);
    return {
      disclosure,
      withoutForgotten: (exchanges) => (exchanges.length === 0 ? Promise.resolve([]) : continuity.then((history) => withoutForgotten(exchanges, forgottenFrom(history)))),
      assemble: async (input) => {
        const [found, history, reminders] = await Promise.all([known, continuity, asked]);
        const waiting = remindersMoment(reminders);
        const { permission, sinceOpened } = await standsNow(gate, found.refused === true);
        const withdrawn = permission?.state === 'WITHDRAWN';
        // What was read before the withdrawal is not used after it: neither the knowledge nor the exchanges that repeat it.
        const supplied = withdrawn ? NOTHING_SUPPLIED : found;
        const changed = withdrawn && (permission.justWithdrawn || sinceOpened);
        const said = changed && input.readAgain ? await input.readAgain() : input.messages;
        const turnInstruction = withdrawn ? undefined : input.turnInstruction;
        const covered = gate === undefined || gate.covered();
        // 0320: a question the person was asked is still theirs to answer after a withdrawal; what it holds of what is stored is then not told.
        const openQuestion = input.openQuestion
          ? suppliedMemoryQuestion(input.openQuestion, input.openQuestion.given && !withdrawn && covered) : undefined;
        const instructions = buildPersonalInstructions({
          preferences: input.preferences, safetyGuided: input.safety.disposition === 'GUIDED', surface: input.surface,
          capabilities: input.capabilities.states, memory: memoryStanding(permission, hasItems(supplied)),
          pronunciationHints: SPEECH_HINT_POLICY !== 'OFF', languageInEffect: input.languageInEffect ?? null,
        });
        const messages = withSaidElsewhere(said, supplied.elsewhere ?? []);
        const currentUserContent = supplied.elsewhere?.length ? messages[messages.length - 1]!.content : input.currentUserContent;
        const assembled = this.assembler.assemble({
          path: 'FAST', instructionSet: PERSONAL_INSTRUCTION_SET,
          instructions: [instructions, ...(turnInstruction === undefined ? [] : [turnInstruction]), ...(openQuestion ? [OPEN_MEMORY_QUESTION_GUIDANCE] : [])].join('\n\n'),
          ...(input.safety.guidance ? { safetyGuidance: input.safety.guidance } : {}),
          messages, currentUserContent, conversationPage: CONVERSATION_READ_PAGE,
          earlierExchanges: (older) => {
            const allowed = new Set(withoutForgotten(older, forgottenFrom(history)));
            return rankEarlierExchanges(older, input.currentUserContent).filter((index) => allowed.has(older[index]!));
          },
          knowledge: supplied.knowledge, knowledgeOverflow: supplied.overflow, ...(supplied.together ? { knowledgeTogether: supplied.together } : {}),
          ...(supplied.saidIn ? { knowledgeSaidIn: supplied.saidIn } : {}),
          ...(supplied.placed ? { knowledgePlaced: supplied.placed, ...(supplied.placedAgain ? { knowledgePlacedAgain: supplied.placedAgain } : {}) } : {}),
          moment: replyMoment({
            now, ...(turn.timeZone !== undefined ? { timeZone: turn.timeZone } : {}), topics: replyKnowledgeTopics(input.capabilities.topics, gate),
            // What the app kept or forgot is analysed knowledge as well: told only to a covered reply.
            continuity: { ...history, ...(turn.heardUnsurely ? { heardUnsurely: turn.heardUnsurely } : {}), ...(covered ? {} : { outcomes: [] }) },
            ...(openQuestion ? { openQuestion } : {}), ...(waiting ? { reminders: waiting } : {}),
          }),
          locale: resolveConversationLocale({ currentUserContent: turn.content, preferences: input.preferences }),
          latencyBudgetMs: input.latencyBudgetMs,
          ...(turn.role === 'LIVE_CALL' ? {} : { answerTokens: PERSONAL_REPLY_ANSWER_TOKENS }),
        });
        const { knowledge: sent, placed = [] } = assembled.request.personalReply!;
        supplied.carried?.(new Set(sent.inPlay.map((item) => item.h)));
        // What Luna has through the conversation counts as given: the background reading of this turn must know she knew it.
        const handles = new Set([...[...sent.aboutThisPerson, ...sent.inPlay, ...placed.flatMap(({ items }) => items)].map((item) => item.h), ...assembled.inConversation.keys()]);
        const { moment: told } = assembled.request.personalReply!;
        const givenNothing = handles.size === 0 && placed.length === 0 && turnInstruction === undefined && !(supplied.elsewhere?.length)
          && !(told?.topics || told?.youBegan || told?.sinceYourLastReply || told?.changes || told?.notWorkedThrough || told?.openQuestion?.to || told?.openQuestion?.options?.some(({ text }) => text !== undefined));
        return { ...assembled, ...(reminders ? { reminders } : {}), instructed: turnInstruction !== undefined, givenNothing, supplied: [...supplied.handles, ...(supplied.borrowed?.(handles) ?? [])].filter(({ h }) => handles.has(h)).map((handle) => {
          const said = assembled.inConversation.get(handle.h);
          return said === undefined ? handle : { ...handle, said };
        }) };
      },
    };
  }

  private async readKnowledge(turn: PersonalKnowledgeTurn): Promise<SuppliedPersonalKnowledge> {
    const source = this.knowledge;
    if (!source) return NOTHING_SUPPLIED;
    const read = this.engine('personal_knowledge', () => source.supply(turn)).then(
      (value) => ({ state: hasItems(value) ? 'AVAILABLE' : 'LEGITIMATE_EMPTY', value }),
      (error: unknown) => {
        if (isUnavailable(error)) return { state: 'OPTIONAL_AVAILABILITY_FAILURE', value: NOTHING_SUPPLIED };
        this.record('HARD_FAILURE');
        throw error;
      },
    );
    const outcome = await within(read, REPLY_KNOWLEDGE_WAIT_MS, { state: 'FOREGROUND_BUDGET_EXPIRY', value: NOTHING_SUPPLIED });
    this.record(outcome.state);
    return outcome.value;
  }

  private readContinuity(turn: Omit<PersonalKnowledgeTurn, 'covered'>): Promise<ReplyContinuity> {
    const source = this.continuity;
    if (!source) return Promise.resolve(NO_CONTINUITY);
    return within(this.engine('reply_continuity', () => source.read(turn)).catch(() => UNREAD_CONTINUITY), REPLY_CONTINUITY_WAIT_MS, UNREAD_CONTINUITY);
  }

  /** R3 WP5: the reminders they asked for. Not analysed knowledge, so no consent stands before them. Unread is told as unread, never as none. */
  private readReminders(turn: Omit<PersonalKnowledgeTurn, 'covered'>): Promise<ReplyReminders | undefined> {
    const source = this.reminders;
    if (!source) return Promise.resolve(undefined);
    const { timeZone } = turn;
    if (timeZone === undefined) return Promise.resolve('UNREAD');
    return within<ReplyReminders>(this.engine('reply_reminders', () => source.read(turn.userId, timeZone)).catch(() => 'UNREAD' as const), REPLY_CONTINUITY_WAIT_MS, 'UNREAD');
  }

  private record(outcome: string): void {
    try { this.telemetry.recordForegroundIntelligenceSource('MEMORY', outcome, 'FAST'); } catch { /* telemetry never changes the turn */ }
  }

  private engine<T>(name: string, work: () => Promise<T>): Promise<T> {
    return this.correlation.current() ? this.telemetry.withEngine(name, 'FAST', work) : Promise.resolve().then(work);
  }
}

/** The shared history could not be read: nothing is claimed about it, and nothing older is brought back. */
const UNREAD_CONTINUITY: ReplyContinuity = Object.freeze({ ...NO_CONTINUITY, forgottenFrom: null });
const forgottenFrom = (history: ReplyContinuity): readonly string[] | null => (history.forgottenFrom === undefined ? [] : history.forgottenFrom);

const hasItems = ({ knowledge }: SuppliedPersonalKnowledge): boolean => knowledge.aboutThisPerson.length + knowledge.inPlay.length > 0;

/**
 * The permission this reply is written under. The first answer stands unless the knowledge read, which asks the database itself, was
 * refused since: then it is read once more, and with no answer to that the refusal is what is known (fail-closed).
 */
async function standsNow(gate: ReplyKnowledgeGate | undefined, refused: boolean): Promise<{ readonly permission?: ReplyPermission; readonly sinceOpened: boolean }> {
  if (gate === undefined) return { sinceOpened: false };
  const first = gate.permission();
  if (!refused || first.state === 'WITHDRAWN') return { permission: first, sinceOpened: false };
  const now = await gate.again();
  return { permission: now.state === 'UNREAD' ? { covered: false, state: 'WITHDRAWN', justWithdrawn: true } : now, sinceOpened: true };
}

/**
 * QAN-BL-INTEL-52: which of the approved texts tells Luna how what is remembered stands. It follows whether analysis runs for the person -
 * it does when their consent is current and names the provider every brain role uses (MODEL_PROVIDER) - and never what they said.
 */
function memoryStanding(permission: ReplyPermission | undefined, given: boolean): MemoryStanding {
  if (permission === undefined) return 'RUNNING';
  switch (permission.state) {
    case 'WITHDRAWN': return 'WITHDRAWN';
    case 'UNREAD': return given ? 'NOT_RUNNING' : 'UNREAD';
    case 'GRANTED_CURRENT': case 'GATE_NOT_INSTALLED': return permission.covered ? 'RUNNING' : 'NOT_RUNNING';
    case 'NOT_GRANTED': case 'PAUSED': case 'VERSION_NOT_CURRENT': return 'NOT_RUNNING';
  }
}

/** Only a source that could not answer is left out; a refusal, a malformed answer or a broken invariant is a failure. */
function isUnavailable(error: unknown): boolean {
  if (error instanceof ServiceUnavailableException) return true;
  return error instanceof MemoryDataApiError && (error.status === 408 || error.status === 429 || (error.status >= 500 && error.status <= 599));
}

function within<T>(work: Promise<T>, ms: number, late: T): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<T>((resolve) => { timer = setTimeout(() => resolve(late), ms); });
  return Promise.race([work, deadline]).finally(() => clearTimeout(timer));
}
