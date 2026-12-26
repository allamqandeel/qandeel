import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import type { SuppliedHandle } from '../model-router/personal-reply-context.types';
import type { RawMemoryIntent } from '../reply-intents/reply-intent-markup';
import type { CreateMemoryInput, MemoryRecord, MemorySubject, MemoryType } from './memory.types';
import { MemoryControlRepository } from './memory-control.repository';
import {
  MemoryWriteEvaluatorService, loadMachineAsrMemoryConfidence, memoryDuplicateKeys, normalizeMemoryContent,
  type MachineAsrMemoryConfidence,
} from './memory-write-evaluator.service';
import {
  interpretMemoryControl, interpretNaturalReversal, memoryControlLanguage, readClarificationAnswer, readSubjectAnswer,
  screenMemorySubject, yesNamesAnotherOperation, type ClarificationAnswer, type MemoryControlIntent, type MemorySubjectScreen, type SubjectAnswer,
} from './memory-control.interpreter';
import { distinctiveWords, resolveMemoryTarget, resolveReversalTarget, type MemoryTargetResolution } from './memory-control.resolution';
import {
  alreadyCorrectReply, alreadyRememberedReply, clarificationReply, correctedReply, disabledReply, forgettingUnderWayReply, forgottenReply, forgottenWordsReply,
  inspectReply, notHeardClearlyReply, plainReply, rememberedReply, subjectQuestionReply, voiceCorrectionQuestion, voiceDisableQuestion,
  voiceForgetQuestion, type MemoryControlLanguage,
} from './memory-control.copy';
import type {
  MemoryCommandVoiceReader, MemoryCommandVoiceSource, MemoryControlKind, MemoryControlPlan, NaturalReversal, PendingCorrectionSubjectClarification, PendingMemoryClarification,
  PendingSubjectClarification,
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
const NAMED_WORDS = new WeakMap<MemoryControlPlan, { target: string; replacement?: string }>();

/**
 * W3-MEGA-M (E2E-D-13) — the ONE Memory-control boundary of a Conversation turn.
 *
 * `plan` answers `null` for everything that is not an explicit Memory request, and the turn continues exactly as
 * before. Otherwise it returns a fully decided plan — kind, requested outcome, the canonical target / candidates read
 * with the caller's own token, and the reply for that outcome — which the Conversation orchestrator hands to the one
 * atomic database command. Nothing is written here, no provider is called, and no Memory id ever comes from the
 * user's words: ids come only from owner-scoped canonical reads, and the database re-checks every target under a row
 * lock. A read failure on an explicit command propagates (the turn fails closed and nothing is fabricated); a failure
 * of the optional "is a clarification pending?" read only means the short reply is ordinary conversation.
 */
@Injectable()
export class MemoryControlService {
  constructor(
    private readonly repository: MemoryControlRepository,
    private readonly evaluator: MemoryWriteEvaluatorService,
  ) {}

  /** S8B-03 (E13): the P-1 band confidences, read once; the startup check proves they equal the database constants. */
  private readonly machineAsrConfidence: MachineAsrMemoryConfidence = loadMachineAsrMemoryConfidence();

  async plan(turn: MemoryControlTurn, now = new Date()): Promise<MemoryControlPlan | null> {
    return this.heard(turn, await this.planTyped(turn, now));
  }

  /**
   * ISR-01 Stage 5 (CA-S5-11): a live call's turn answers the pending question and nothing else - the fixed command grammar
   * is not run there. `null`: no question is waiting, or the words are not an answer to it, and the call replies as always.
   */
  async planPendingAnswer(turn: MemoryControlTurn, now = new Date()): Promise<MemoryControlPlan | null> {
    return this.heard(turn, await this.planAnswerToPending(turn, now));
  }

  /**
   * ISR-01 Stage 5 (CA-S5-11, Part B): the reply understood that the person wants something forgotten or a specific item
   * changed, and asked them to confirm. This resolves the item (the handle the reply was given, else the words against what
   * is remembered) and opens the EXISTING pending question. It changes no Memory; the database checks that the cited words
   * are the person's. The next turn's answer goes through `plan` / `planPendingAnswer` and the existing executor.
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
   *   - A spoken correction asking a one-option confirmation shows the old and the new words (C-57).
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
      if (plan.kind === 'CORRECT' && words.replacement !== undefined) return { ...plan, reply: voiceCorrectionQuestion(language, words.target, words.replacement) };
    }
    return scored(source.originBand);
  }

  private async planTyped(turn: MemoryControlTurn, now: Date): Promise<MemoryControlPlan | null> {
    // MEM-AR-01B: an explicit request first; otherwise a natural reversal («مبقتش …», «بطلت …», «بقيت …»), which is a
    // command only when it names the one remembered fact it reverses.
    const intent = interpretMemoryControl(turn.content) ?? interpretNaturalReversal(turn.content);
    if (intent) {
      const planned = await this.planCommand(turn, intent, now);
      if (planned) return planned;
    }
    return this.planAnswerToPending(turn, now);
  }

  private async planAnswerToPending(turn: MemoryControlTurn, now: Date): Promise<MemoryControlPlan | null> {
    // MEM-AR-01C: «عني» / «عن أختي» / «لا» answers the subject question just asked, and only that question.
    const subjectAnswer = readSubjectAnswer(turn.content);
    if (subjectAnswer) {
      let pendingSubject: PendingSubjectClarification | undefined;
      try {
        pendingSubject = await this.repository.findPendingSubjectClarification(turn.accessToken, turn.sessionId, turn.sourceTurnId);
      } catch {
        return null;
      }
      if (pendingSubject) return this.planSubjectAnswer(turn, pendingSubject, subjectAnswer, now);
      // L-11: or the subject question a correction asked - its own read, never the REMEMBER one.
      let pendingCorrection: PendingCorrectionSubjectClarification | undefined;
      try {
        pendingCorrection = await this.repository.findPendingCorrectionSubjectClarification(turn.accessToken, turn.sessionId, turn.sourceTurnId);
      } catch {
        return null;
      }
      if (pendingCorrection) return this.planCorrectionSubjectAnswer(turn, pendingCorrection, subjectAnswer, now);
    }
    // «انسى التانية» / "forget the second one" names no Memory by itself, but it may answer the question just asked.
    const answer = readClarificationAnswer(turn.content);
    if (!answer) return null;
    let pending: PendingMemoryClarification | undefined;
    try {
      pending = await this.repository.findPendingClarification(turn.accessToken, turn.sessionId, turn.sourceTurnId);
    } catch {
      return null;
    }
    return pending ? this.planAnswer(turn, pending, answer, now) : null;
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
      case 'CORRECT': {
        if (intent.natural) return this.planReversal(language, { ...intent, natural: intent.natural }, current, now);
        // A correction restates the SAME predicate with a new value («ساكن في أكتوبر» → «ساكن في طنطا», "live in …" →
        // "live in …", or "I'm X" → "I'm Y"). "I don't like my job, but I need the money" restates nothing: ordinary talk.
        const shared = new Set([...distinctiveWords(intent.previous)].filter((word) => distinctiveWords(intent.replacement).has(word)));
        if (shared.size === 0 && !intent.copula) return null;
        const replacement = this.evaluator.explicitStatementCandidate(intent.replacement, now);
        const replacementKeys = replacement.decision === 'WRITE' ? memoryDuplicateKeys(replacement.candidate.content) : new Set<string>();
        // A Memory that already says the new thing is not what is being corrected.
        const correctable = collapseEquivalents(current.filter((memory) => !replacementKeys.has(normalizeMemoryContent(memory.content))));
        const resolution = resolveMemoryTarget(intent.previous, correctable, shared);
        if (resolution.state === 'RESOLVED') return this.correction(language, resolution.memory, intent.replacement, now, current, undefined, false, intent.asSaid, undefined, intent.previous);
        // L-12: the fact being corrected is found first; the chosen one's correction then keeps any Memory that already
        // holds the new value (CORRECTED_TO_EXISTING), or asks whom it is about (L-11).
        if (resolution.state === 'AMBIGUOUS') {
          if (replacement.decision === 'SKIP' && replacement.reason === 'SENSITIVE_DATA') {
            return { kind: 'CORRECT', outcome: 'DECLINED_SENSITIVE', candidateMemoryIds: [], reply: plainReply(language, 'DECLINED_SENSITIVE') };
          }
          return clarification('CORRECT', language, resolution.options, false, intent.replacement);
        }
        // Nothing remembered says the old value any more. ANDEEL says it already has the new one only when a Memory holds
        // it about the same person the words are about - established, never inferred: someone else's fact, or one whose
        // subject was never established, proves nothing about the user's (L-12).
        if (resolution.state === 'NONE') {
          const said = this.subjectOf(intent.asSaid ?? intent.replacement, now);
          const existing = current.find((memory) => replacementKeys.has(normalizeMemoryContent(memory.content)) && memory.subject === said);
          if (existing) return { kind: 'CORRECT', outcome: 'ALREADY_CORRECT', candidateMemoryIds: [], reply: alreadyCorrectReply(language, existing.content) };
        }
        // Otherwise nothing remembered fully matches the old words: an ordinary statement, not a Memory command.
        return null;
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
   * MEM-AR-01B (PD-2): a natural reversal is a correction only when it names the one remembered fact it reverses, and
   * then it is the existing v1 CORRECT. Two or three candidates ask the existing question. Anything else is ordinary
   * conversation: no command, no reply about Memory (whether the background then keeps anything is its own grammar's
   * decision).
   */
  private planReversal(
    language: MemoryControlLanguage, intent: Extract<MemoryControlIntent, { kind: 'CORRECT' }> & { natural: NaturalReversal },
    current: ReadonlyArray<MemoryRecord>, now: Date,
  ): MemoryControlPlan | null {
    const replacement = this.evaluator.explicitStatementCandidate(intent.replacement, now);
    const replacementKeys = replacement.decision === 'WRITE' ? memoryDuplicateKeys(replacement.candidate.content) : new Set<string>();
    // A Memory that already says the new thing is not what is being reversed, so a repeated reversal changes nothing.
    const correctable = collapseEquivalents(current.filter((memory) => !replacementKeys.has(normalizeMemoryContent(memory.content))));
    const words = intent.natural === 'BECAME' ? intent.replacement : intent.previous;
    const statement = this.evaluator.evaluate(intent.natural === 'BECAME' ? words : `أنا ${words}`, now);
    const resolution = resolveReversalTarget(intent.natural, words, statement.decision === 'WRITE' ? statement.candidate.type : undefined, correctable);
    if (resolution.state === 'RESOLVED') return this.correction(language, resolution.memory, intent.replacement, now, current, undefined, intent.natural !== 'BECAME');
    if (resolution.state !== 'AMBIGUOUS') return null;
    if (replacement.decision === 'SKIP' && replacement.reason === 'SENSITIVE_DATA') {
      return { kind: 'CORRECT', outcome: 'DECLINED_SENSITIVE', candidateMemoryIds: [], reply: plainReply(language, 'DECLINED_SENSITIVE') };
    }
    return clarification('CORRECT', language, resolution.options, false, intent.replacement);
  }

  /**
   * `inherit` (MEM-AR-01B): the successor of a negation («أنا مبقتش بحب القهوة.») is the same kind of fact it negates.
   * MEM-AR-01C: the new value's subject comes from the subject screen when it is decisive; otherwise the database gives
   * the successor its target's subject (an UNATTRIBUTED target gives an UNATTRIBUTED successor). A Memory that already
   * holds the new value is named, so the database keeps that one instead of a second copy (CORRECTED_TO_EXISTING).
   * L-11: when neither the words nor the target say whom the fact is about and the new value is already remembered with
   * an established subject, ANDEEL asks the subject question and changes nothing; `confirmed` is the user's answer.
   *
   * CTKL-01 0229 (O-1-AR): a correction changes only what the person corrected. When the corrected Memory is about
   * someone else and the person did not speak in the first person («لا مش اسمه كريم، اسمه كمال.» against «أخويا اسمه
   * كريم.»), the successor is the TARGET's wording with only the negated words replaced in place («أخويا اسمه كمال.»),
   * about the same person: its subject is inherited (or the one the person confirmed), never re-read from the target's
   * wording (0229 then carries / re-derives the person label). The Arabic grammar's first-person «أنا» is
   * never put on a statement about someone else: when the negated words do not occur exactly once in the target's text,
   * an in-place replacement is not defined and nothing is written. The subject question is not asked: the subject is
   * already established (OTHER), and L-11 (0152) refuses that question for an attributed fact. A question this command
   * already asked is closed with CLARIFICATION_DECLINED; otherwise the turn stays ordinary conversation, as when the old
   * value is not found. First-person corrections are unchanged.
   */
  private correction(
    language: MemoryControlLanguage, target: MemoryRecord, replacementWords: string, now: Date,
    current: ReadonlyArray<MemoryRecord>, answersCommandId?: string, inherit = false, subjectWords = replacementWords,
    confirmed?: MemorySubject, previous?: string,
  ): MemoryControlPlan | null {
    const answering = answersCommandId ? { answersCommandId } : {};
    // `subjectWords` differs from `replacementWords` only when the person did not say whom the new value is about (asSaid).
    const unsaid = subjectWords !== replacementWords;
    let inPlaceWording = false;
    if (unsaid && (confirmed ?? target.subject) === 'OTHER') {
      const inPlace = previous ? replaceInPlace(target.content, previous, subjectWords) : null;
      if (inPlace === null) {
        // No defined wording, so nothing is written. A question this correction asked is closed truthfully; otherwise the
        // words stay what they are when the old value is not found: ordinary conversation, not a Memory command.
        return answersCommandId
          ? { kind: 'CORRECT', outcome: 'CLARIFICATION_DECLINED', candidateMemoryIds: [], ...answering, reply: plainReply(language, 'CLARIFICATION_DECLINED') }
          : null;
      }
      replacementWords = inPlace;
      inPlaceWording = true;
    }
    const decision = this.evaluator.explicitStatementCandidate(replacementWords, now, fallbackType(target.type));
    if (decision.decision === 'SKIP') {
      return decision.reason === 'SENSITIVE_DATA'
        ? { kind: 'CORRECT', outcome: 'DECLINED_SENSITIVE', candidateMemoryIds: [], ...answering, reply: plainReply(language, 'DECLINED_SENSITIVE') }
        : null;
    }
    const { content, confidence } = decision.candidate;
    const type = inherit ? fallbackType(target.type) : decision.candidate.type;
    // The same fact with a new value keeps the weight it had: Luna's own judgement is never replaced by a type's default.
    const { importance } = target;
    // (a time that has passed goes with the new words in the database: 0311)
    const expiresAt = inherit ? (hasPassed(target, now) ? undefined : target.expires_at ?? undefined) : decision.candidate.expiresAt;
    // The target's own wording is not re-read for a subject: it keeps the target's (inherited) or the confirmed one.
    const screened: MemorySubjectScreen = inPlaceWording ? 'AMBIGUOUS' : this.subjectOf(subjectWords, now);
    const subject = confirmed ?? (screened === 'AMBIGUOUS' ? undefined : screened);
    const successorSubject = subject ?? target.subject ?? null;
    const keys = memoryDuplicateKeys(content);
    const equivalents = current.filter((memory) => memory.id !== target.id && !hasPassed(memory, now) && memory.type === type && keys.has(normalizeMemoryContent(memory.content)));
    if (successorSubject === null && equivalents.some((memory) => memory.subject)) {
      return {
        kind: 'CORRECT', outcome: 'SUBJECT_CLARIFICATION_REQUIRED', targetMemoryId: target.id, candidateMemoryIds: [], ...answering,
        reply: subjectQuestionReply(language),
      };
    }
    const existing = equivalents.find((memory) => successorSubject === null || (memory.subject ?? successorSubject) === successorSubject);
    return {
      kind: 'CORRECT', outcome: 'CORRECTED', targetMemoryId: target.id, candidateMemoryIds: [], ...answering,
      newMemory: { id: randomUUID(), type, content, confidence, importance, ...(expiresAt ? { expiresAt } : {}) },
      ...(subject ? { subject } : {}), ...(existing ? { equivalentMemoryId: existing.id } : {}),
      reply: correctedReply(language, target.content, content),
      replyIfChanged: plainReply(language, 'TARGET_CHANGED'),
      replyIfExisting: correctedReply(language, target.content, existing?.content ?? content),
    };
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

  /**
   * MEM-AR-01C: the answer to the subject question. What is kept comes from the QUESTION turn's words (the original
   * remember request), never from the answer's; «لا» keeps nothing. The database accepts it only for the question the
   * immediately preceding user turn received, at most once.
   */
  private async planSubjectAnswer(
    turn: MemoryControlTurn, pending: PendingSubjectClarification, answer: SubjectAnswer, now: Date,
  ): Promise<MemoryControlPlan | null> {
    const language = memoryControlLanguage(turn.content, pending.clarifiedTurnContent);
    const answering = { answersCommandId: pending.commandId };
    if (answer === 'DECLINE') {
      return { kind: 'REMEMBER', outcome: 'CLARIFICATION_DECLINED', candidateMemoryIds: [], ...answering, reply: plainReply(language, 'CLARIFICATION_DECLINED') };
    }
    const original = interpretMemoryControl(pending.clarifiedTurnContent);
    if (original?.kind !== 'REMEMBER') return null;
    const decision = this.evaluator.explicitStatementCandidate(original.statement, now);
    if (decision.decision === 'SKIP') return null;
    const rows = await this.repository.listControllable(turn.accessToken, turn.userId);
    const current = rows.filter((memory) => memory.user_id === turn.userId && isActive(memory));
    return { ...this.remember(language, decision.candidate, answer, current, now), ...answering };
  }

  /**
   * L-11: the answer to the subject question a correction asked. The correction is the one that asked - its request's
   * words and the exact fact the question named - never the answer's words; «لا» changes nothing. The database accepts it
   * only for the question the immediately preceding user turn received, at most once, and only for that fact.
   */
  private async planCorrectionSubjectAnswer(
    turn: MemoryControlTurn, pending: PendingCorrectionSubjectClarification, answer: SubjectAnswer, now: Date,
  ): Promise<MemoryControlPlan | null> {
    const language = memoryControlLanguage(turn.content, pending.clarifiedTurnContent);
    const answering = { answersCommandId: pending.commandId };
    if (answer === 'DECLINE') {
      return { kind: 'CORRECT', outcome: 'CLARIFICATION_DECLINED', candidateMemoryIds: [], ...answering, reply: plainReply(language, 'CLARIFICATION_DECLINED') };
    }
    const original = interpretMemoryControl(pending.clarifiedTurnContent) ?? interpretNaturalReversal(pending.clarifiedTurnContent);
    if (original?.kind !== 'CORRECT') return null;
    const [target] = (await this.repository.findOwned(turn.accessToken, turn.userId, [pending.targetMemoryId]))
      .filter((memory) => memory.user_id === turn.userId && memory.id === pending.targetMemoryId);
    if (!target) return null;
    const negation = original.natural === 'NO_LONGER' || original.natural === 'STOPPED';
    const rows = await this.repository.listControllable(turn.accessToken, turn.userId);
    const current = rows.filter((memory) => memory.user_id === turn.userId && isActive(memory));
    return this.correction(language, target, original.replacement, now, current, pending.commandId, negation, original.asSaid, answer, original.previous);
  }

  private async planAnswer(
    turn: MemoryControlTurn, pending: PendingMemoryClarification, answer: ClarificationAnswer, now: Date,
  ): Promise<MemoryControlPlan | null> {
    const language = memoryControlLanguage(turn.content, pending.clarifiedTurnContent);
    const owned = await this.repository.findOwned(turn.accessToken, turn.userId, pending.candidateMemoryIds);
    const byId = new Map(owned.filter((memory) => memory.user_id === turn.userId).map((memory) => [memory.id, memory]));
    const options = pending.candidateMemoryIds.map((id) => byId.get(id)).filter((memory): memory is MemoryRecord => memory !== undefined);
    // ISR-01 Stage 5 (0297): no Memory stands behind the question. That is no proof that none is stored (QAN-BL-INTEL-49): the reading
    // that finds the matter by meaning also finds the stored facts that are it, and the yes deletes them; until she read it, each of them is held back (0310),
    // and the reply says which of the two it is.
    if (pending.kind === 'FORGET' && pending.candidateMemoryIds.length === 0) {
      if (answer.type === 'NO') return { kind: 'FORGET', outcome: 'CLARIFICATION_DECLINED', candidateMemoryIds: [], answersCommandId: pending.commandId, reply: plainReply(language, 'CLARIFICATION_DECLINED') };
      if (answer.type !== 'YES' && answer.type !== 'ALL') return null;
      if (yesNamesAnotherOperation(turn.content, 'FORGET')) return null;
      return { kind: 'FORGET', outcome: 'TARGET_NOT_FOUND', candidateMemoryIds: [], answersCommandId: pending.commandId, reply: forgottenWordsReply(language, await this.repository.forgettingState(turn.userId, pending.commandId)) };
    }
    if (options.length === 0) return null;
    // 0295: the background may already have made the correction this question was about. Then nothing waits for an answer, and a
    // "no" must not be told that nothing changed: an ordinary turn, and `<now>` says what was done.
    if (pending.kind === 'CORRECT' && options.every((memory) => !isActive(memory))) return null;
    const answering = { answersCommandId: pending.commandId };
    const askAgain = (oneAtATime = false): MemoryControlPlan => ({
      ...clarification(pending.kind, language, options, oneAtATime), ...answering,
    });

    let chosen: MemoryRecord | undefined;
    switch (answer.type) {
      case 'NO':
        return { kind: pending.kind, outcome: 'CLARIFICATION_DECLINED', candidateMemoryIds: [], ...answering, reply: plainReply(language, 'CLARIFICATION_DECLINED') };
      case 'ALL':
        if (options.length > 1) return askAgain(true);
        chosen = options[0];
        break;
      case 'YES':
        // «أيوه غيرها» to a forget question is not a yes to forgetting: nothing changes until the person answers what was asked.
        if (options.length > 1 || yesNamesAnotherOperation(turn.content, pending.kind)) return askAgain();
        chosen = options[0];
        break;
      case 'OPTION': {
        // ISR-01 (QAN-BL-INTEL-26, PO 2026-12-18): a number or an ordinal names the option AS IT WAS ASKED - the identity
        // the question showed at that place - never a place in the list that remains. When that Memory is gone (deleted or
        // suppressed since the question) no neighbour is picked: the question is asked again with the Memories that remain.
        const asked = pending.candidateMemoryIds[answer.index];
        chosen = asked === undefined ? undefined : byId.get(asked);
        if (!chosen) return askAgain();
        break;
      }
      case 'WORDS': {
        const resolution = resolveMemoryTarget(answer.text, options);
        if (resolution.state !== 'RESOLVED') return null;
        chosen = resolution.memory;
        break;
      }
    }
    chosen = await this.preferAtomicFact(turn, pending, chosen, now);

    if (pending.kind === 'CORRECT') {
      // ISR-01 Stage 5: the question a reply opened holds the corrected statement itself. A record that is no longer current
      // (the background already corrected it) has nothing left to confirm: ordinary conversation, and `<now>` says what was done.
      const wording = await this.repository.findCorrectionWording(turn.userId, pending.commandId);
      if (wording !== null) {
        if (!isActive(chosen)) return null;
        return this.confirmedCorrection(language, chosen, wording, now, pending.commandId);
      }
      const original = interpretMemoryControl(pending.clarifiedTurnContent) ?? interpretNaturalReversal(pending.clarifiedTurnContent);
      if (original?.kind !== 'CORRECT') return null;
      const negation = original.natural === 'NO_LONGER' || original.natural === 'STOPPED';
      const rows = await this.repository.listControllable(turn.accessToken, turn.userId);
      const current = rows.filter((memory) => memory.user_id === turn.userId && isActive(memory));
      return this.correction(language, chosen, original.replacement, now, current, pending.commandId, negation, original.asSaid, undefined, original.previous);
    }
    return this.withHowItStands(turn, language, { ...lifecycleChange(pending.kind, language, chosen), ...answering });
  }

  /**
   * 0310: the fact is forgotten with this command; whatever else is that matter is found by a reading. "Forgotten" is said when that
   * reading is done, as it is when the question was asked before; until then the reply says that it is not complete.
   */
  private async withHowItStands(turn: MemoryControlTurn, language: MemoryControlLanguage, plan: MemoryControlPlan): Promise<MemoryControlPlan> {
    if (plan.kind !== 'FORGET' || !await this.repository.unified(turn.userId).catch(() => true)) return plan;
    if (plan.answersCommandId !== undefined && await this.repository.forgettingState(turn.userId, plan.answersCommandId) !== 'UNFINISHED') return plan;
    const unfinished: MemoryControlPlan = { ...plan, reply: forgettingUnderWayReply(language) };
    const words = NAMED_WORDS.get(plan); // (a spoken one still asks, in these words)
    if (words) NAMED_WORDS.set(unfinished, words);
    return unfinished;
  }

  /**
   * CTKL-01 0229 (PO-D3): when the person picks a covered compound (MEMORY_WRITE's multi-clause sentence that 0228 records
   * as covered by the turn's atomic facts), the command acts on the ONE covering fact the original request's words name,
   * and the compound follows that fact in the same transaction (0228's settle). Acting on the compound alone would leave
   * the atomic copy of the corrected or forgotten clause ACTIVE. Anything less than one exact match - no coverage, the read
   * failing, several or no covering facts named - keeps the person's pick, exactly as before.
   */
  private async preferAtomicFact(
    turn: MemoryControlTurn, pending: PendingMemoryClarification, chosen: MemoryRecord, now: Date,
  ): Promise<MemoryRecord> {
    const original = pending.kind === 'CORRECT'
      ? interpretMemoryControl(pending.clarifiedTurnContent) ?? interpretNaturalReversal(pending.clarifiedTurnContent)
      : interpretMemoryControl(pending.clarifiedTurnContent);
    let words: string | undefined;
    let shared: ReadonlySet<string> | undefined;
    if (pending.kind === 'CORRECT' && original?.kind === 'CORRECT') {
      words = original.natural === 'BECAME' ? original.replacement : original.previous;
      shared = new Set([...distinctiveWords(original.previous)].filter((word) => distinctiveWords(original.replacement).has(word)));
    } else if ((original?.kind === 'FORGET' || original?.kind === 'DISABLE') && original.kind === pending.kind) {
      words = original.target;
    }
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
      && memory.id !== chosen.id && (isActive(memory) || (pending.kind !== 'CORRECT' && memory.status === 'DISABLED')));
    const resolution = resolveMemoryTarget(words, facts, shared);
    return resolution.state === 'RESOLVED' ? resolution.memory : chosen;
  }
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

/**
 * CTKL-01 0229 (O-1-AR): `text` with the one occurrence of `previous` replaced by `replacement`, or null when the negated
 * words do not occur exactly once (an in-place replacement is then not defined). Nothing else of the text changes.
 */
function replaceInPlace(text: string, previous: string, replacement: string): string | null {
  const at = text.indexOf(previous);
  if (!previous || !replacement || at < 0 || text.indexOf(previous, at + 1) >= 0) return null;
  return `${text.slice(0, at)}${replacement}${text.slice(at + previous.length)}`;
}

function clarification(
  kind: Exclude<MemoryControlKind, 'INSPECT' | 'REMEMBER'>, language: MemoryControlLanguage,
  options: ReadonlyArray<MemoryRecord>, oneAtATime = false, replacement?: string,
): MemoryControlPlan {
  const plan: MemoryControlPlan = {
    kind, outcome: 'CLARIFICATION_REQUIRED', candidateMemoryIds: options.map(({ id }) => id),
    reply: clarificationReply(language, options.map(({ content }) => content), oneAtATime, options.map(({ subject }) => subject)),
  };
  if (options.length === 1) NAMED_WORDS.set(plan, { target: options[0].content, ...(replacement !== undefined ? { replacement } : {}) });
  return plan;
}

function lifecycleChange(kind: 'FORGET' | 'DISABLE', language: MemoryControlLanguage, target: MemoryRecord): MemoryControlPlan {
  const plan: MemoryControlPlan = kind === 'FORGET'
    ? { kind, outcome: 'FORGOTTEN', targetMemoryId: target.id, candidateMemoryIds: [], reply: forgottenReply(language, target.content), replyIfChanged: plainReply(language, 'TARGET_CHANGED') }
    : { kind, outcome: 'DISABLED', targetMemoryId: target.id, candidateMemoryIds: [], reply: disabledReply(language, target.content), replyIfChanged: plainReply(language, 'TARGET_CHANGED') };
  NAMED_WORDS.set(plan, { target: target.content });
  return plan;
}
