import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import type { SuppliedHandle } from '../model-router/personal-reply-context.types';
import type { RawMemoryAnswer, RawMemoryIntent } from '../reply-intents/reply-intent-markup';
import type { CreateMemoryInput, MemoryRecord, MemorySubject, MemoryType } from './memory.types';
import { ForgettingConsentService, type ForgettingConsentQuestion } from './forgetting-consent.service';
import { MemoryControlRepository } from './memory-control.repository';
import {
  MemoryWriteEvaluatorService, loadMachineAsrMemoryConfidence, memoryDuplicateKeys, normalizeMemoryContent,
  type MachineAsrMemoryConfidence,
} from './memory-write-evaluator.service';
import {
  interpretMemoryControl, memoryControlLanguage, screenMemorySubject, type MemoryControlIntent, type MemorySubjectScreen,
} from './memory-control.interpreter';
import { normalizeArabicComparison } from './arabic-text';
import { resolveMemoryTarget, type MemoryTargetResolution } from './memory-control.resolution';
import {
  alreadyRememberedReply, clarificationReply, correctedReply, disabledReply, forgettingUnderWayReply, forgottenReply, forgottenWordsReply,
  inspectReply, notHeardClearlyReply, plainReply, rememberedReply, subjectQuestionReply, voiceDisableQuestion,
  voiceForgetQuestion, type MemoryControlLanguage,
} from './memory-control.copy';
import type {
  MemoryCommandVoiceReader, MemoryCommandVoiceSource, MemoryControlKind, MemoryControlPlan, OpenMemoryQuestion, SuppliedMemoryQuestion,
} from './memory-control.types';

const INSPECT_RELIED_SHOWN = 8;
const INSPECT_NOT_RELIED_SHOWN = 4;
/** MEM-AR-01C: how many Memories about other people an inspection lists. */
const INSPECT_ABOUT_OTHERS_SHOWN = 4;

export interface MemoryControlTurn {
  accessToken: string;
  userId: string;
  sessionId: string;
  sourceTurnId: string;
  content: string;
  /** The immediately preceding user words of this Session from the canonical context, when there are any. */
  previousUserContent?: string;
  /**
   * S8B-03 (E8): reads the voice source of this turn. Called only once a Memory command or answer has been planned, so an
   * ordinary turn reads nothing; absent, every turn is typed exactly as before.
   */
  readVoiceSource?: MemoryCommandVoiceReader;
}

/** S8B-03 (E8): the remembered words a planned command names, kept beside the plan for the spoken confirmations. */
const NAMED_WORDS = new WeakMap<MemoryControlPlan, { target: string }>();

/**
 * W3-MEGA-M (E2E-D-13) — the ONE Memory-control boundary of a Conversation turn.
 *
 * `plan` answers `null` for everything that is not an explicit Memory request, and the turn continues exactly as
 * before. Otherwise it returns a fully decided plan — kind, requested outcome, the canonical target / candidates read
 * with the caller's own token, and the reply for that outcome — which the Conversation orchestrator hands to the one
 * atomic database command. Nothing is written here, no provider is called, and no Memory id ever comes from the
 * user's words: ids come only from owner-scoped canonical reads, and the database re-checks every target under a row
 * lock. A read failure on an explicit command propagates (the turn fails closed and nothing is fabricated).
 *
 * 0320: an answer to a question that is open is not read here. Luna reads it, in the reply she writes anyway; `planAnswer` checks
 * what she understood against the question, its items and the person's own words, and plans the one command.
 */
@Injectable()
export class MemoryControlService {
  constructor(
    private readonly repository: MemoryControlRepository,
    private readonly evaluator: MemoryWriteEvaluatorService,
    private readonly consent: ForgettingConsentService,
  ) {}

  /** S8B-03 (E13): the P-1 band confidences, read once; the startup check proves they equal the database constants. */
  private readonly machineAsrConfidence: MachineAsrMemoryConfidence = loadMachineAsrMemoryConfidence();

  async plan(turn: MemoryControlTurn, now = new Date()): Promise<MemoryControlPlan | null> {
    const intent = interpretMemoryControl(turn.content);
    return this.heard(turn, intent ? await this.planCommand(turn, intent, now) : null);
  }

  /** 0320: the question that is open for this message. One that cannot be read is not offered: nothing is changed by a guess. */
  async openQuestion(turn: Pick<MemoryControlTurn, 'userId' | 'sessionId' | 'sourceTurnId'>): Promise<OpenMemoryQuestion | null> {
    return this.repository.findOpenQuestion(turn.userId, turn.sessionId, turn.sourceTurnId).catch(() => null);
  }

  /**
   * 0320: what Luna understood the message to answer. The plan it gives is the command, or - when it cannot be carried out as answered
   * (an item that was not asked about or is gone, words the person did not say) - the question again. Null: the answer is to no open question.
   * `beside`: what else she wrote; it is saved with the result and stands beside it, never in its place. `heard`: it was spoken already, so it
   * stands first, as it was heard, whatever the outcome.
   */
  async planAnswer(turn: MemoryControlTurn, question: OpenMemoryQuestion | null, answer: RawMemoryAnswer, beside = '', heard = false, earlier: ForgettingConsentQuestion['earlier'] = [], now = new Date()): Promise<MemoryControlPlan | null> {
    if (question === null || answer.question !== questionId(question)) return null;
    const plan = await this.heard(turn, saidIn(answer.said, turn.content) ? await this.planAnswered(turn, question, answer, now) : await this.askAgain(turn, question));
    // R3 WP4-A: a yes that would forget something is carried out only when a second, separate reading agrees that it answers this question.
    if (plan && question.kind === 'FORGET' && answer.act === 'CONFIRM' && (plan.outcome === 'FORGOTTEN' || plan.outcome === 'TARGET_NOT_FOUND')
      && !await this.consent.agrees({ items: question.given ? question.options.flatMap(({ text }) => (text === null ? [] : [text])) : [], earlier, message: turn.content })) return null;
    return plan && withBeside(plan, beside.trim(), heard);
  }

  /**
   * R3 WP4-A: the reply to a message that left the question as it was without saying so (no line for it, one that cannot be read, or an answer that was not carried
   * out). Whatever she wrote beside it, the app first says what is true: nothing was changed. The question stays open and is not asked again.
   */
  unsettledReply(turn: Pick<MemoryControlTurn, 'content'>, question: OpenMemoryQuestion, beside: string): string {
    const line = plainReply(memoryControlLanguage(turn.content, question.askedFor), 'CLARIFICATION_DECLINED');
    return beside.trim() === '' ? line : `${line}\n\n${beside.trim()}`;
  }

  /**
   * ISR-01 Stage 5 (CA-S5-11, Part B): the reply understood that the person wants something forgotten or a specific item
   * changed, and asked them to confirm. This resolves the item (the handle the reply was given, else the words against what
   * is remembered) and opens the EXISTING pending question. It changes no Memory; the database checks that the cited words
   * are the person's. A later message's answer goes through `planAnswer` and the existing executor.
   */
  async openConfirmation(input: {
    readonly accessToken: string; readonly userId: string; readonly sourceTurnId: string;
    readonly intent: RawMemoryIntent; readonly supplied: readonly SuppliedHandle[];
  }, now = new Date()): Promise<string> {
    const { intent } = input;
    const named = input.supplied.find(({ h }) => h === intent.item);
    // A handle that names no Memory (an understanding) offers none: it never widens to everything remembered.
    const rows = (named
      ? named.memoryId ? await this.repository.findOwned(input.accessToken, input.userId, [named.memoryId]) : []
      : await this.repository.listControllable(input.accessToken, input.userId))
      .filter((memory) => memory.user_id === input.userId && (isActive(memory) || (intent.operation === 'FORGET' && memory.status === 'DISABLED')));
    let candidates: readonly MemoryRecord[] = [];
    if (named) {
      candidates = rows;
    } else {
      let resolution = resolveMemoryTarget(intent.item, collapseEquivalents(rows));
      // The words of a message the conversation still carries name what was remembered from it, however that was worded.
      const said = new Map(input.supplied.flatMap((one) => (one.memoryId !== undefined && one.said !== undefined ? [[one.memoryId, one.said] as const] : [])));
      if (resolution.state !== 'RESOLVED' && said.size > 0) {
        const bySaid = resolveMemoryTarget(intent.item, rows.flatMap((memory) => (said.has(memory.id) ? [{ ...memory, content: said.get(memory.id) as string }] : [])));
        if (bySaid.state === 'RESOLVED' || resolution.state === 'NONE') resolution = bySaid;
      }
      if (resolution.state === 'RESOLVED') candidates = [resolution.memory];
      else if (resolution.state === 'AMBIGUOUS' || resolution.state === 'PARTIAL') candidates = resolution.options;
    }
    return this.repository.openConfirmation({
      userId: input.userId, sourceTurnId: input.sourceTurnId, kind: intent.operation, said: intent.said,
      candidateMemoryIds: candidates.map(({ id }) => id), ...(intent.to !== undefined ? { wording: intent.to } : {}),
      // An understanding she pointed at: it is what is to be forgotten, though no Memory stands behind the question (0310).
      ...(intent.operation === 'FORGET' && named?.readingId !== undefined ? { readingId: named.readingId } : {}),
    });
  }

  private async heard(turn: MemoryControlTurn, planned: MemoryControlPlan | null): Promise<MemoryControlPlan | null> {
    if (!planned || !turn.readVoiceSource) return planned;
    const source = await turn.readVoiceSource(planned.answersCommandId);
    return this.voiced(planned, source, memoryControlLanguage(turn.content, turn.previousUserContent));
  }

  /**
   * S8B-03 (CP1, E8, §4.9.4): a spoken command is executed by its band, and the database (finalize v2) enforces the same
   * rules. A typed turn is unchanged, except that a typed answer to a question a voice message asked keeps the words of
   * that message, so the Memory it writes is MACHINE_ASR at that message's band score.
   *   - LOW: nothing changes (NOT_HEARD_CLEARLY, C-54); an inspection still answers.
   *   - An answer to a question counts only from a typed or HIGH turn; MEDIUM / LOW change nothing (C-54).
   *   - A spoken FORGET / DISABLE is never executed in the turn that says it: it asks the one-option confirmation
   *     (C-55 / C-56), which only the next typed or HIGH turn can confirm.
   *   - REMEMBERED / CORRECTED are written at the band's exact score.
   */
  private voiced(plan: MemoryControlPlan, source: MemoryCommandVoiceSource, language: MemoryControlLanguage): MemoryControlPlan {
    const words = NAMED_WORDS.get(plan);
    const scored = (band: MemoryCommandVoiceSource['originBand']): MemoryControlPlan => (plan.newMemory && (band === 'HIGH' || band === 'MEDIUM')
      ? { ...plan, newMemory: { ...plan.newMemory, confidence: this.machineAsrConfidence[band] } }
      : plan);
    if (source.turnBand === null) return scored(source.originBand);
    if (plan.kind === 'INSPECT') return plan;
    if (source.turnBand === 'LOW' || (plan.answersCommandId !== undefined && source.turnBand !== 'HIGH')) {
      return { kind: plan.kind, outcome: 'NOT_HEARD_CLEARLY', candidateMemoryIds: [], reply: notHeardClearlyReply(language) };
    }
    if ((plan.outcome === 'FORGOTTEN' || plan.outcome === 'DISABLED') && plan.answersCommandId === undefined && plan.targetMemoryId && words) {
      return {
        kind: plan.kind, outcome: 'CLARIFICATION_REQUIRED', candidateMemoryIds: [plan.targetMemoryId],
        reply: plan.kind === 'FORGET' ? voiceForgetQuestion(language, words.target) : voiceDisableQuestion(language, words.target),
      };
    }
    if (plan.outcome === 'CLARIFICATION_REQUIRED' && plan.candidateMemoryIds.length === 1 && words) {
      if (plan.kind === 'FORGET') return { ...plan, reply: voiceForgetQuestion(language, words.target) };
      if (plan.kind === 'DISABLE') return { ...plan, reply: voiceDisableQuestion(language, words.target) };
    }
    return scored(source.originBand);
  }

  private async planCommand(turn: MemoryControlTurn, intent: MemoryControlIntent, now: Date): Promise<MemoryControlPlan | null> {
    const language = memoryControlLanguage(turn.content, turn.previousUserContent);
    const rows = await this.repository.listControllable(turn.accessToken, turn.userId);
    const current = rows.filter((memory) => memory.user_id === turn.userId && isActive(memory));
    const disabled = rows.filter((memory) => memory.user_id === turn.userId && memory.status === 'DISABLED');

    switch (intent.kind) {
      case 'INSPECT': {
        // MEM-AR-01C: what the user said about other people is listed in its own section; a Memory whose subject was
        // never established stays with the user's own, as before, without claiming whom it is about.
        const own = current.filter((memory) => memory.subject !== 'OTHER');
        const others = current.filter((memory) => memory.subject === 'OTHER');
        const relied = own.slice(0, INSPECT_RELIED_SHOWN).map(({ content }) => content);
        const aboutOthers = others.slice(0, INSPECT_ABOUT_OTHERS_SHOWN).map(({ content }) => content);
        const notRelied = disabled.slice(0, INSPECT_NOT_RELIED_SHOWN).map(({ content }) => content);
        return {
          kind: 'INSPECT', outcome: relied.length + aboutOthers.length + notRelied.length > 0 ? 'INSPECTED' : 'NOTHING_REMEMBERED',
          candidateMemoryIds: [], reply: inspectReply(language, relied, notRelied, own.length > INSPECT_RELIED_SHOWN, aboutOthers,
            new Set(current.filter((memory) => hasPassed(memory, now)).map(({ content }) => content))),
        };
      }
      case 'REMEMBER': {
        const decision = this.evaluator.explicitStatementCandidate(intent.statement, now);
        if (decision.decision === 'SKIP') {
          return decision.reason === 'SENSITIVE_DATA'
            ? { kind: 'REMEMBER', outcome: 'DECLINED_SENSITIVE', candidateMemoryIds: [], reply: plainReply(language, 'DECLINED_SENSITIVE') }
            : null;
        }
        // MEM-AR-01C (PD-1): whom it is about is decided before anything is kept - never assumed. A request the screen
        // cannot decide asks the one locked question, and nothing is stored until the answer.
        const subject = this.subjectOf(intent.statement, now);
        if (subject === 'AMBIGUOUS') {
          return { kind: 'REMEMBER', outcome: 'SUBJECT_CLARIFICATION_REQUIRED', candidateMemoryIds: [], reply: subjectQuestionReply(language) };
        }
        return this.remember(language, decision.candidate, subject, current, now);
      }
      case 'FORGET':
      case 'DISABLE': {
        // MEM-AR-01C: equivalent copies (a legacy duplicate pair) are one fact; the database changes every copy.
        const candidates = collapseEquivalents([...current, ...disabled]);
        let resolution = resolveMemoryTarget(intent.target, candidates);
        if (resolution.state === 'UNSPECIFIED' && intent.kind === 'DISABLE' && intent.alternateTarget) {
          resolution = resolveMemoryTarget(intent.alternateTarget, candidates);
        }
        // Words not anchored to Memory («امسح موضوع الشغل», "forget the work stuff") count only on a full match; anything
        // less stays ordinary conversation, so "forget about work, let's talk movies" is never a Memory question.
        const soft = intent.kind === 'FORGET' && intent.strength === 'SOFT';
        if (soft && resolution.state !== 'RESOLVED' && resolution.state !== 'AMBIGUOUS') return null;
        if (resolution.state === 'UNSPECIFIED') {
          // 0320: words that name nothing by themselves («امسحها») may be what the open question was asked for: Luna reads them.
          if (await this.openQuestion(turn) !== null) return null;
          const pointed = this.deictic(intent.kind, language, turn.previousUserContent, candidates);
          // ISR-01 Stage 5 (0297): what was just said may not be a Memory yet. ANDEEL has read it: ANDEEL asks.
          return intent.kind === 'FORGET' && pointed.outcome === 'TARGET_NOT_SPECIFIED' && await this.repository.unified(turn.userId) ? null : pointed;
        }
        if (resolution.state === 'AMBIGUOUS' || resolution.state === 'PARTIAL') return clarification(intent.kind, language, resolution.options);
        // ISR-01 Stage 5 (PO 2026-12-23): these words match nothing remembered WORD FOR WORD. That is no proof that nothing is
        // remembered: the person may have said it another way, or said more in the same message. So the app does not answer
        // "not found"; the message goes on to ANDEEL, who reads it whole and asks for a confirmation (CA-S5-11).
        if (resolution.state === 'NONE') return null;
        // Unanchored words that happen to match one Memory («امسح الصورة») are confirmed, never acted on directly.
        if (soft) return clarification(intent.kind, language, [resolution.memory]);
        return this.withHowItStands(turn, language, lifecycleChange(intent.kind, language, resolution.memory));
      }
    }
  }

  /**
   * "That information" names nothing by itself. The words of the previous user turn may point at something
   * remembered, but a pointer is never enough to change Memory: ANDEEL always asks first, even for one match.
   */
  private deictic(
    kind: 'FORGET' | 'DISABLE', language: MemoryControlLanguage, previousUserContent: string | undefined,
    candidates: ReadonlyArray<MemoryRecord>,
  ): MemoryControlPlan {
    const pointed: MemoryTargetResolution = previousUserContent ? resolveMemoryTarget(previousUserContent, candidates) : { state: 'NONE' };
    if (pointed.state === 'RESOLVED') return clarification(kind, language, [pointed.memory]);
    if (pointed.state === 'AMBIGUOUS' || pointed.state === 'PARTIAL') return clarification(kind, language, pointed.options);
    return { kind, outcome: 'TARGET_NOT_SPECIFIED', candidateMemoryIds: [], reply: plainReply(language, 'TARGET_NOT_SPECIFIED') };
  }

  /**
   * ISR-01 Stage 5: the statement the person confirmed, written as it was worded - no grammar re-reads it. It is the same
   * fact with a new value, so its kind, weight, end and subject stay the target's (0152 inherits the subject).
   */
  private confirmedCorrection(language: MemoryControlLanguage, target: MemoryRecord, wording: string, now: Date, answersCommandId: string): MemoryControlPlan | null {
    const screened = this.evaluator.explicitStatementCandidate(wording, now);
    if (screened.decision === 'SKIP' && screened.reason === 'SENSITIVE_DATA') {
      return { kind: 'CORRECT', outcome: 'DECLINED_SENSITIVE', candidateMemoryIds: [], answersCommandId, reply: plainReply(language, 'DECLINED_SENSITIVE') };
    }
    const reply = correctedReply(language, target.content, wording);
    return {
      kind: 'CORRECT', outcome: 'CORRECTED', targetMemoryId: target.id, candidateMemoryIds: [], answersCommandId,
      newMemory: {
        id: randomUUID(), type: fallbackType(target.type), content: wording, confidence: 0.98, importance: target.importance,
        ...(target.expires_at && !hasPassed(target, now) ? { expiresAt: target.expires_at } : {}),
      },
      reply, replyIfChanged: plainReply(language, 'TARGET_CHANGED'), replyIfExisting: reply,
    };
  }

  /**
   * MEM-AR-01C: a remember request whose subject is known. The database decides under its lock whether this is a new
   * Memory (REMEMBERED), the same fact already kept with this subject (ALREADY_REMEMBERED), or the user's re-confirmation
   * of a fact kept without a subject (RECONFIRMED: a new attributed Memory replaces it, with lineage). The server names
   * the equivalent it found (its read also knows the frozen pre-01A template form), and both replies are ready.
   */
  private remember(
    language: MemoryControlLanguage, candidate: CreateMemoryInput, subject: MemorySubject, current: ReadonlyArray<MemoryRecord>, now: Date,
  ): MemoryControlPlan {
    const keys = memoryDuplicateKeys(candidate.content);
    const equivalents = current.filter((memory) => !hasPassed(memory, now) && memory.type === candidate.type && keys.has(normalizeMemoryContent(memory.content))
      && (memory.subject ?? subject) === subject);
    const existing = equivalents.find((memory) => memory.subject === subject);
    const equivalent = existing ?? equivalents[0];
    const { type, content, confidence, importance, expiresAt } = candidate;
    return {
      kind: 'REMEMBER', outcome: 'REMEMBERED', candidateMemoryIds: [],
      newMemory: { id: randomUUID(), type, content, confidence, importance, ...(expiresAt ? { expiresAt } : {}) },
      subject, ...(equivalent ? { equivalentMemoryId: equivalent.id } : {}),
      reply: rememberedReply(language, content),
      replyIfExisting: alreadyRememberedReply(language, existing?.content ?? content),
    };
  }

  /** MEM-AR-01C step 1 + the pure screen: the closed first-person grammar is SELF; the rest is read by the screen. */
  private subjectOf(statement: string, now: Date): MemorySubjectScreen {
    return this.evaluator.recognizesFirstPersonStatement(statement, now) ? 'SELF' : screenMemorySubject(statement);
  }

  /** The items of the question that are still the person's to act on, by the number each was asked with. */
  private async optionsOf(turn: MemoryControlTurn, question: OpenMemoryQuestion): Promise<ReadonlyMap<number, MemoryRecord>> {
    const owned = new Map((await this.repository.findOwned(turn.accessToken, turn.userId, question.options.map(({ memoryId }) => memoryId)))
      .filter((memory) => memory.user_id === turn.userId).map((memory) => [memory.id, memory]));
    return new Map(question.options.flatMap(({ number, memoryId }) => { const memory = owned.get(memoryId); return memory ? [[number, memory] as const] : []; }));
  }

  /** The question put again, by the app, with what remains of it. */
  private async askAgain(turn: MemoryControlTurn, question: OpenMemoryQuestion, options?: ReadonlyMap<number, MemoryRecord>): Promise<MemoryControlPlan | null> {
    const language = memoryControlLanguage(turn.content, question.askedFor);
    if (question.kind === 'REMEMBER') return null;
    const remain = [...(options ?? await this.optionsOf(turn, question)).values()];
    return remain.length === 0 ? null : { ...clarification(question.kind, language, remain), answersCommandId: question.commandId };
  }

  private async planAnswered(turn: MemoryControlTurn, question: OpenMemoryQuestion, answer: RawMemoryAnswer, now: Date): Promise<MemoryControlPlan | null> {
    const language = memoryControlLanguage(turn.content, question.askedFor);
    const answering = { answersCommandId: question.commandId };
    if (answer.act === 'REFUSE') {
      return { kind: question.kind, outcome: 'CLARIFICATION_DECLINED', candidateMemoryIds: [], ...answering, reply: plainReply(language, 'CLARIFICATION_DECLINED') };
    }
    if (question.kind === 'REMEMBER') {
      // MEM-AR-01C: what is kept comes from the words that asked for it, never from the answer's.
      const original = interpretMemoryControl(question.askedFor);
      if (answer.act === 'CONFIRM' || original?.kind !== 'REMEMBER') return null;
      const decision = this.evaluator.explicitStatementCandidate(original.statement, now);
      if (decision.decision === 'SKIP') return null;
      const current = (await this.repository.listControllable(turn.accessToken, turn.userId)).filter((memory) => memory.user_id === turn.userId && isActive(memory));
      return { ...this.remember(language, decision.candidate, answer.act, current, now), ...answering };
    }
    if (answer.act !== 'CONFIRM') return this.askAgain(turn, question);
    // ISR-01 Stage 5 (0297): no Memory stands behind the question. That is no proof that none is stored (QAN-BL-INTEL-49): the reading
    // that finds the matter by meaning also finds the stored facts that are it, and the yes deletes them; until she read it, each of them is held back (0310),
    // and the reply says which of the two it is.
    if (question.options.length === 0) {
      if (question.kind !== 'FORGET') return null;
      const state = await this.repository.forgettingState(turn.userId, question.commandId);
      return { kind: 'FORGET', outcome: 'TARGET_NOT_FOUND', candidateMemoryIds: [], ...answering, reply: forgottenWordsReply(language, state), ...(state === 'FOUND' ? { saysForgotten: true as const } : {}) };
    }
    const options = await this.optionsOf(turn, question);
    // ISR-01 (QAN-BL-INTEL-26, PO 2026-12-18): a number names the option AS IT WAS ASKED. One that was not asked about, or is gone since, is never replaced by a
    // neighbour: the question is put again with what remains.
    const asked = answer.items === 'ALL' ? [...options.keys()] : answer.items ?? [];
    const chosen: MemoryRecord[] = [];
    for (const number of asked) {
      const memory = options.get(number);
      if (!memory) return this.askAgain(turn, question, options);
      const fact = await this.preferAtomicFact(turn, question, memory);
      if (!chosen.some(({ id }) => id === fact.id)) chosen.push(fact);
    }
    if (chosen.length === 0) return null;
    if (question.kind === 'CORRECT') {
      // The question holds the corrected statement itself; one statement is one fact's. A record that is no longer current has nothing left to confirm (0295).
      if (chosen.length > 1) return this.askAgain(turn, question, options);
      return question.wording === null || !isActive(chosen[0]!) ? null : this.confirmedCorrection(language, chosen[0]!, question.wording, now, question.commandId);
    }
    const [first, ...further] = chosen;
    return this.withHowItStands(turn, language, { ...lifecycleChange(question.kind, language, first!, further), ...answering });
  }

  /**
   * 0310: the fact is forgotten with this command; whatever else is that matter is found by a reading. "Forgotten" is said when that
   * reading is done, as it is when the question was asked before; until then the reply says that it is not complete.
   */
  private async withHowItStands(turn: MemoryControlTurn, language: MemoryControlLanguage, plan: MemoryControlPlan): Promise<MemoryControlPlan> {
    if (plan.kind !== 'FORGET' || !await this.repository.unified(turn.userId).catch(() => true)) return plan;
    if (plan.answersCommandId !== undefined && await this.repository.forgettingState(turn.userId, plan.answersCommandId) !== 'UNFINISHED') return { ...plan, saysForgotten: true };
    const unfinished: MemoryControlPlan = { ...plan, reply: forgettingUnderWayReply(language) };
    const words = NAMED_WORDS.get(plan); // (a spoken one still asks, in these words)
    if (words) NAMED_WORDS.set(unfinished, words);
    return unfinished;
  }

  /**
   * CTKL-01 0229 (PO-D3): when the person picks a covered compound (MEMORY_WRITE's multi-clause sentence that 0228 records
   * as covered by the turn's atomic facts), the command acts on the ONE covering fact the original request's words name,
   * and the compound follows that fact in the same transaction (0228's settle). Acting on the compound alone would leave
   * the atomic copy of the forgotten clause ACTIVE. Anything less than one exact match - no coverage, the read
   * failing, several or no covering facts named - keeps the person's pick, exactly as before.
   */
  private async preferAtomicFact(
    turn: MemoryControlTurn, question: OpenMemoryQuestion, chosen: MemoryRecord,
  ): Promise<MemoryRecord> {
    const original = interpretMemoryControl(question.askedFor);
    const words = (original?.kind === 'FORGET' || original?.kind === 'DISABLE') && original.kind === question.kind ? original.target : undefined;
    if (!words) return chosen;
    let owned: MemoryRecord[];
    try {
      const covering = (await this.repository.findCompoundCoverage(turn.accessToken, [chosen.id])).get(chosen.id);
      if (!covering) return chosen;
      owned = await this.repository.findOwned(turn.accessToken, turn.userId, covering);
    } catch {
      return chosen;
    }
    const facts = owned.filter((memory) => memory.user_id === turn.userId
      && memory.id !== chosen.id && (isActive(memory) || memory.status === 'DISABLED'));
    const resolution = resolveMemoryTarget(words, facts);
    return resolution.state === 'RESOLVED' ? resolution.memory : chosen;
  }
}

/** The question as the reply is given it. Its id names it in the answer, and means nothing outside this reply. */
const questionId = (question: OpenMemoryQuestion): string => question.commandId.slice(0, 8);
const ASKED = { FORGET: 'FORGET', CORRECT: 'CORRECT', DISABLE: 'STOP_RELYING', REMEMBER: 'WHOSE' } as const;
export function suppliedMemoryQuestion(question: OpenMemoryQuestion, given = question.given): SuppliedMemoryQuestion {
  return {
    id: questionId(question), asked: ASKED[question.kind],
    ...(question.options.length > 0 ? { options: question.options.map(({ number, text }) => ({ number, ...(given && text !== null ? { text } : {}) })) } : {}),
    ...(given && question.kind === 'CORRECT' && question.wording !== null ? { to: question.wording } : {}),
  };
}

/** Whether the words cited are the message's own; only spacing, letter case and vowel marks may differ. */
function saidIn(said: string, content: string): boolean {
  const plain = (text: string) => normalizeArabicComparison(text).toLocaleLowerCase('und').replace(/\s+/gu, ' ').trim();
  const words = plain(said);
  return words !== '' && plain(content).includes(words);
}

/** The app's line first, then what else she wrote; a question that is asked again comes last. When it turned out otherwise, the app's line alone. */
function withBeside(plan: MemoryControlPlan, beside: string, heard: boolean): MemoryControlPlan {
  if (beside === '') return plan;
  const join = (line: string) => (heard || plan.outcome === 'CLARIFICATION_REQUIRED' ? `${beside}\n\n${line}` : `${line}\n\n${beside}`);
  return { ...plan, reply: join(plan.reply), ...(plan.replyIfExisting !== undefined ? { replyIfExisting: join(plan.replyIfExisting) } : {}),
    ...(heard && plan.replyIfChanged !== undefined ? { replyIfChanged: join(plan.replyIfChanged) } : {}) };
}

/** Its expected time went by (0311): still the person's to see, correct and forget; never the same as a fact said now. */
function hasPassed(memory: MemoryRecord, now: Date): boolean {
  return memory.expires_at !== null && new Date(memory.expires_at).getTime() <= now.getTime();
}

function isActive(memory: MemoryRecord): boolean {
  return memory.status === 'ACTIVE';
}

/**
 * MEM-AR-01C: equivalent copies of one fact (same type, the same comparison key - the database's
 * memory_equivalence_key_v1 - and a compatible subject) are offered once, as their first row in the canonical read order.
 * The same words about the user and about someone else are two facts (RC-C2), each offered on its own, so a command never
 * picks one of them by read order. An UNATTRIBUTED copy belongs with the attributed fact of its words when there is one -
 * the database changes it together with that fact - so it is never offered as the target in its place.
 */
function collapseEquivalents(rows: ReadonlyArray<MemoryRecord>): MemoryRecord[] {
  const wordsOf = (memory: MemoryRecord) => `${memory.type}\u0000${normalizeMemoryContent(memory.content)}`;
  const attributed = new Set(rows.filter((memory) => memory.subject).map(wordsOf));
  const seen = new Set<string>();
  return rows.filter((memory) => {
    const words = wordsOf(memory);
    if (!memory.subject && attributed.has(words)) return false;
    const key = `${words}\u0000${memory.subject ?? ''}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function fallbackType(type: MemoryType): Exclude<MemoryType, 'DERIVED_INSIGHT'> {
  return type === 'DERIVED_INSIGHT' ? 'PERSONAL_FACT' : type;
}

function clarification(
  kind: Exclude<MemoryControlKind, 'INSPECT' | 'REMEMBER'>, language: MemoryControlLanguage,
  options: ReadonlyArray<MemoryRecord>, oneAtATime = false,
): MemoryControlPlan {
  const plan: MemoryControlPlan = {
    kind, outcome: 'CLARIFICATION_REQUIRED', candidateMemoryIds: options.map(({ id }) => id),
    reply: clarificationReply(language, options.map(({ content }) => content), oneAtATime, options.map(({ subject }) => subject)),
  };
  if (options.length === 1) NAMED_WORDS.set(plan, { target: options[0].content });
  return plan;
}

/** `further`: the other options the same yes named; the database takes them with the first, or none of them. */
function lifecycleChange(kind: 'FORGET' | 'DISABLE', language: MemoryControlLanguage, target: MemoryRecord, further: readonly MemoryRecord[] = []): MemoryControlPlan {
  const change = { targetMemoryId: target.id, candidateMemoryIds: further.map(({ id }) => id), replyIfChanged: plainReply(language, 'TARGET_CHANGED') };
  const plan: MemoryControlPlan = kind === 'FORGET'
    ? { kind, outcome: 'FORGOTTEN', ...change, reply: forgottenReply(language) }
    : { kind, outcome: 'DISABLED', ...change, reply: [target, ...further].map(({ content }) => disabledReply(language, content)).join('\n') };
  NAMED_WORDS.set(plan, { target: target.content });
  return plan;
}
