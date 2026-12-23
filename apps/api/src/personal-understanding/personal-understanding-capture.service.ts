// S8A-03 CP2 — the background Personal Understanding capture (Founder option B).
//
// Two steps, split around the durable claim the dispatcher owns:
//   1. `prepare` - reads only: whether the current message is worth a proposal (a cheap deterministic pre-screen), the
//      bounded backfill of Memories whose semantic keys are not indexed yet, and, with a message, the current Memories the
//      duplicate screen needs, what ANDEEL already knows and the turns just before. Nothing to do means no claim and no
//      provider call. A read failure happens BEFORE the claim.
//   2. `propose` - the ONE provider call and the server's semantic verification. A deterministic provider failure (a
//      malformed answer, a provider refusal) proposes nothing and indexes nothing, so the effect still completes and the
//      backfill simply runs again on a later turn; a provider answer never becomes a Memory without passing the verifier.
//      CTKL-01 Task 6 (PO-A1, 2026-12-06): a TRANSPORT-class failure - the provider's typed TIMEOUT or UNAVAILABLE (a
//      connection failure, a rate limit, an unavailable service, the deadline, the AI-COST accounting being unavailable
//      before any request) - is a recoverable interruption, not an answer: it is re-thrown, unchanged, so the dispatcher's
//      fenced recovery (0224 / 0230) runs the ONE request again within the existing bounds instead of settling the turn's
//      understanding as "nothing to record".
// It never writes: the dispatcher hands the verified command to the ONE atomic database command. Since Open Understanding
// (Product Owner decision 2026-10-24, CP2 amendment §10) that is capture schema v3 and migration 0173: DeepSeek reads the
// meaning; `personal-understanding-semantic.verifier.ts` proves grounding, ownership and structure.
//
// S8B-03 (CP1, E6 / E9 / E12, §4.9.3): a Voice Note turn is understood too. The database (capture v4) reads the turn's
// voice source and decides the source, the score and the operations; this service only keeps the command inside what
// v4 allows, so a voice turn never asks for what the database would refuse. LOW: backfill only - the unreliable text is
// never sent. MEDIUM: facts about the user and restatements only. HIGH: everything but a forget. A typed confirmation
// (M-03) comes only from a typed message, and only for an earlier MACHINE_ASR item.
import { Inject, Injectable, Optional } from '@nestjs/common';
import { TelemetryService } from '../observability/telemetry.service';
import type { BackgroundIntelligenceExecutionContext } from '../background-intelligence/background-intelligence-authority.service';
import { BackgroundIntelligenceEnrichmentService } from '../background-intelligence/background-intelligence-enrichment.service';
import { interpretInteractionPreferenceCommand } from '../interaction-preferences/interaction-preference-command.interpreter';
import { interpretMemoryControl } from '../memory/memory-control.interpreter';
import { distinctiveWords } from '../memory/memory-control.resolution';
import { containsObviousSecret } from '../memory/memory-write-evaluator.service';
import type { MemoryRecord, MemoryType } from '../memory/memory.types';
import { MAX_UNDERSTANDING_MEMORY_CHARS } from './brain-personal-understanding-capture.provider';
import { verifyMemoryProposals } from './personal-understanding-capture.verifier';
import { verifySemanticCapture } from './personal-understanding-semantic.verifier';
import { traceCaptureDispositions } from './capture-disposition-trace';
import {
  MAX_UNDERSTANDING_BACKFILL,
  MAX_UNDERSTANDING_KNOWN_ITEMS,
  MAX_UNDERSTANDING_MESSAGE_CHARS,
  MAX_UNDERSTANDING_RECENT_TURN_CHARS,
  MAX_UNDERSTANDING_RECENT_TURNS,
  PERSONAL_UNDERSTANDING_CAPTURE_PROVIDER,
  PERSONAL_UNDERSTANDING_CAPTURE_SCHEMA_VERSION_V3,
  PersonalUnderstandingCaptureProviderError,
  type PersonalUnderstandingCaptureCommandV3,
  type PersonalUnderstandingCaptureOutputV3,
  type PersonalUnderstandingCaptureProviderV3,
  type PersonalUnderstandingCaptureRequestV3,
  type UnderstandingKnownItem,
  type UnderstandingRecentTurn,
  type VerifiedUnderstandingIndex,
} from './personal-understanding.types';

export interface PersonalUnderstandingCapturePlan {
  readonly message: string | null;
  readonly backlog: ReadonlyArray<{ readonly handle: string; readonly memoryId: string; readonly type: MemoryType; readonly content: string }>;
  /**
   * CP2 R3: backfill Memories that may never be sent to the provider (too long, or carrying a secret). They are settled
   * WITHOUT the model - a long one under its own words, a secret-bearing one under no term at all - so they leave the
   * bounded backfill window instead of holding it forever and starving every older eligible Memory.
   */
  readonly settle: ReadonlyArray<VerifiedUnderstandingIndex>;
  readonly current: ReadonlyArray<Pick<MemoryRecord, 'type' | 'content'> & Partial<Pick<MemoryRecord, 'id' | 'subject'>>>;
  /**
   * Open Understanding, with a message only: what ANDEEL already knows (the owner's live SELF and OTHER Memories with
   * their person labels, handles k1-k40) and the completed turns just before the message. Empty without a message.
   */
  readonly known: ReadonlyArray<UnderstandingKnownItem>;
  /** The foreground's own command paths act on this message (constraint 4): the model is told, nothing is withheld from it. */
  readonly commandHandled?: boolean;
  readonly recentTurns: ReadonlyArray<UnderstandingRecentTurn>;
  /** S8B-03: the source turn's voice band; null for a typed turn. A LOW plan carries no message (backfill only). */
  readonly voiceBand?: 'HIGH' | 'MEDIUM' | 'LOW' | null;
}

/**
 * The deterministic pre-screen. A message is sent for proposals unless it carries a secret (a secret is never sent to a
 * provider) or is out of bounds. A Memory or Interaction Preference command is still the foreground's to execute, but it
 * no longer withholds the message (PO 2026-12-22, constraint 4; see `handledAsCommand` below): the message is read and
 * the model is told the instruction was already acted on. Open
 * Understanding (amendment §10): no first-person word list decides whether the model may read the message - the semantic
 * verifier decides what is kept, and whose it is. No minimum length either (Knowledge Integrity directive, PO 2026-12-22):
 * a one-word answer to ANDEEL's question can carry knowledge, and whether it does is the model's reading.
 */
export function capturableMessage(content: string): string | null {
  const text = content.normalize('NFKC').trim();
  if (text.length === 0 || [...text].length > MAX_UNDERSTANDING_MESSAGE_CHARS) return null;
  if (containsObviousSecret(text)) return null;
  return text;
}

/**
 * Whether the foreground's own command paths act on this message (a Memory command, or a way of talking the person asked
 * for). It no longer keeps the message from being read (PO 2026-12-22, constraint 4): a message that carries an
 * instruction can carry knowledge beside it. The model is TOLD the instruction was already acted on, so it is not carried
 * out twice; the foreground's execution and confirmation rules are untouched.
 */
export function handledAsCommand(text: string): boolean {
  return isMemoryCommand(text) || Boolean(interpretInteractionPreferenceCommand(text));
}

/**
 * Whether the foreground reads the message as a request to FORGET. An explicit forget and its confirmation stay the
 * foreground's alone: the capture executes no forget of its own on such a message.
 */
function foregroundForgets(text: string): boolean {
  return interpretMemoryControl(text)?.kind === 'FORGET';
}

/**
 * S8A-03 CP3 D-2: a negation is not always a correction. «أنا مش بدخن خالص، ومش متجوز» has the shape of one («مش X، Y»)
 * but restates nothing, and the foreground already treats a correction whose old and new words share no distinctive word
 * as ordinary talk (memory-control.service, the same test); so it is the user's natural disclosure and is read here like
 * any other message. A correction that restates its predicate («مش ساكن في أكتوبر، ساكن في طنطا»), "I'm not X, I'm Y",
 * and every other Memory command stay the foreground's, exactly as before. The interpreter itself is unchanged.
 */
function isMemoryCommand(text: string): boolean {
  const intent = interpretMemoryControl(text);
  if (intent?.kind !== 'CORRECT' || intent.natural || intent.copula) return intent !== null;
  const replacement = distinctiveWords(intent.replacement);
  return [...distinctiveWords(intent.previous)].some((word) => replacement.has(word));
}

/**
 * The known items as the request carries them, with how they hang together (0290; identifiers become handles of this
 * request and a small number): `formed` is shared by the items formed from one message, `restsOn` names the known items
 * an item records as a source, `review` marks one whose source changed since. Each is present only when it says something.
 */
function knownForRequest(known: ReadonlyArray<UnderstandingKnownItem>): PersonalUnderstandingCaptureRequestV3['known'] {
  const handleOf = new Map(known.map((item) => [item.memoryId, item.handle]));
  const turns = new Map<string, number>();
  for (const item of known) if (item.originTurnId) turns.set(item.originTurnId, (turns.get(item.originTurnId) ?? 0) + 1);
  const groups = new Map<string, number>();
  for (const [turnId, count] of turns) if (count > 1) groups.set(turnId, groups.size + 1);
  return known.map((item) => {
    const formed = item.originTurnId ? groups.get(item.originTurnId) : undefined;
    const restsOn = (item.restsOn ?? []).map((id) => handleOf.get(id)).filter((handle): handle is string => handle !== undefined);
    return { handle: item.handle, type: item.type, content: item.content, about: knownAbout(item), temporal: item.temporal, ended: item.ended,
      source: item.source, confirmedByTyping: item.confirmedByTyping,
      ...(formed !== undefined ? { formed } : {}), ...(restsOn.length > 0 ? { restsOn } : {}), ...(item.review === true ? { review: true as const } : {}) };
  });
}

function knownAbout(item: UnderstandingKnownItem): string {
  if (item.subject === 'SELF') return 'USER';
  if (item.subject === 'UNATTRIBUTED') return 'NOT_RECORDED';
  const label = [item.personName, item.personRelation ? `(${item.personRelation})` : null].filter(Boolean).join(' ');
  return `OTHER: ${label || 'someone else'}`;
}

@Injectable()
export class PersonalUnderstandingCaptureService {
  constructor(
    private readonly data: BackgroundIntelligenceEnrichmentService,
    @Inject(PERSONAL_UNDERSTANDING_CAPTURE_PROVIDER) private readonly provider: PersonalUnderstandingCaptureProviderV3,
    @Optional() private readonly telemetry?: TelemetryService,
  ) {}

  async prepare(context: BackgroundIntelligenceExecutionContext, currentUserContent: string, now = new Date()): Promise<PersonalUnderstandingCapturePlan | undefined> {
    // S8B-03 (E12): a LOW voice turn calls the provider in the existing backfill mode only - its text is never sent.
    const voiceBand = (await this.data.readTurnVoiceProvenance?.(context))?.asrConfidenceBand ?? null;
    const message = voiceBand === 'LOW' ? null : capturableMessage(currentUserContent);
    const unindexed = await this.data.listUnindexedMemories(context, MAX_UNDERSTANDING_BACKFILL);
    const sendable = (memory: { readonly content: string }) =>
      memory.content.trim().length > 0 && [...memory.content].length <= MAX_UNDERSTANDING_MEMORY_CHARS && !containsObviousSecret(memory.content);
    const backlog = unindexed.filter(sendable).map((memory, index) => ({ handle: `m${index + 1}`, ...memory }));
    const settle = unindexed.filter((memory) => !sendable(memory)).map((memory) => {
      const [own] = verifyMemoryProposals([], [{ handle: '', ...memory }]);
      return containsObviousSecret(memory.content) ? { ...own, terms: [] } : own;
    });
    if (message === null && backlog.length === 0 && settle.length === 0) return undefined;
    if (message === null) return { message, backlog, settle, current: [], known: [], recentTurns: [], ...(voiceBand ? { voiceBand } : {}) };
    const current = await this.data.listCaptureScreenMemories(context, now);
    const known = (await this.data.listKnownMemories(context, MAX_UNDERSTANDING_KNOWN_ITEMS))
      .filter(sendable).slice(0, MAX_UNDERSTANDING_KNOWN_ITEMS).map((memory, index) => ({ handle: `k${index + 1}`, ...memory }));
    // A turn carrying a secret is never sent. ANDEEL's own turns are context a statement may cite; what the person
    // communicated, and about whom, is the model's reading (it is told never to keep ANDEEL's words as the person's).
    const recentTurns = (await this.data.listRecentTurns(context, MAX_UNDERSTANDING_RECENT_TURNS))
      .filter((turn) => !containsObviousSecret(turn.content))
      .map((turn) => ({ role: turn.role === 'USER' ? 'USER' as const : 'QANDEEL' as const,
        content: [...turn.content].slice(0, MAX_UNDERSTANDING_RECENT_TURN_CHARS).join(''),
        // The turn a statement may cite as evidence (same conversation, before the source turn); never sent to the provider.
        ...(typeof (turn as { id?: unknown }).id === 'string' ? { turnId: (turn as { id: string }).id } : {}) }));
    return { message, backlog, settle, current, known, recentTurns, ...(voiceBand ? { voiceBand } : {}),
      ...(handledAsCommand(message) ? { commandHandled: true } : {}) };
  }

  async propose(plan: PersonalUnderstandingCapturePlan, now = new Date()): Promise<PersonalUnderstandingCaptureCommandV3> {
    // CP2 R3: settling needs no model, so a plan with nothing to send makes no provider call at all.
    if (plan.message === null && plan.backlog.length === 0) return this.unproposed(plan);
    let output;
    try {
      output = await this.provider.captureV3(this.request(plan));
    } catch (error) {
      if (isTransportInterruption(error)) throw error;
      return this.unproposed(plan, true);
    }
    return this.verified(plan, output, now);
  }

  /** The command of a plan the provider did not answer for (nothing to send, or a deterministic provider failure). */
  unproposed(plan: PersonalUnderstandingCapturePlan, providerFailed = false): PersonalUnderstandingCaptureCommandV3 {
    return { items: [], index: [...plan.settle], reaffirmed: [], ended: [], forget: [], corrections: [],
      audit: providerFailed ? [{ part: 'fact', index: -1, verdict: 'PROVIDER_FAILED' }] : [] };
  }

  /** The ONE provider request of a plan (ISR-01 Stage 4: the formation call sends the same request, extended). */
  request(plan: PersonalUnderstandingCapturePlan): PersonalUnderstandingCaptureRequestV3 {
    return {
      schemaVersion: PERSONAL_UNDERSTANDING_CAPTURE_SCHEMA_VERSION_V3,
      currentUserText: plan.message,
      recentTurns: plan.message === null ? [] : [...plan.recentTurns],
      memories: plan.backlog.map((memory) => ({ handle: memory.handle, type: memory.type, content: memory.content })),
      known: plan.message === null ? [] : knownForRequest(plan.known),
      ...(plan.message !== null && (plan.voiceBand === 'HIGH' || plan.voiceBand === 'MEDIUM') ? { voiceBand: plan.voiceBand } : {}),
      ...(plan.message !== null && plan.commandHandled ? { commandHandled: true as const } : {}),
    };
  }

  /** The server's verification of one provider answer: the semantic verifier, then the voice band (unchanged rules). */
  verified(plan: PersonalUnderstandingCapturePlan, output: PersonalUnderstandingCaptureOutputV3, now = new Date()): PersonalUnderstandingCaptureCommandV3 {
    const index = [...verifyMemoryProposals(output.memories, plan.backlog), ...plan.settle];
    if (plan.message === null) return { items: [], index, reaffirmed: [], ended: [], forget: [], corrections: [], audit: [] };
    const result = verifySemanticCapture(output, { message: plan.message, recentTurns: plan.recentTurns, known: plan.known, current: plan.current, now });
    const verified: PersonalUnderstandingCaptureCommandV3 = { items: result.items, index, reaffirmed: result.reaffirmed, ended: result.ended, forget: result.forget,
      corrections: result.corrections, audit: result.audit, confirmed: plan.voiceBand ? [] : confirmedKnownIds(output.confirmedKnown, plan.known, result) };
    // Constraint 4: an explicit forget the foreground reads in this message is the foreground's, with its confirmation.
    const owned = foregroundForgets(plan.message) && verified.forget.length > 0
      ? { ...verified, forget: [], audit: [...verified.audit, ...verified.forget.map((_id, index) => ({ part: 'command' as const, index, verdict: 'COMMAND_HANDLED' }))] }
      : verified;
    traceCaptureDispositions([...plan.message].length, owned);
    const command = this.withinVoiceBand(owned, plan.voiceBand ?? null);
    // 0290 (4B): what this request showed as "to review" - the command says so, and what the model left alone is released.
    const reviewed = plan.known.filter((item) => item.review === true).map((item) => item.memoryId);
    return reviewed.length > 0 ? { ...command, reviewed } : command;
  }

  /**
   * S8B-03 (§4.9.3): what capture v4 allows for this turn's band, and nothing more. A withheld operation is counted (one
   * content-free class), never logged. A typed turn passes unchanged.
   */
  withinVoiceBand(command: PersonalUnderstandingCaptureCommandV3, band: 'HIGH' | 'MEDIUM' | 'LOW' | null): PersonalUnderstandingCaptureCommandV3 {
    if (band === null) return command;
    const keep = band === 'LOW'
      ? { items: [], reaffirmed: [], ended: [], corrections: [] }
      : band === 'MEDIUM'
        ? { items: command.items.filter((item) => item.subject !== 'OTHER'), reaffirmed: command.reaffirmed, ended: [], corrections: [] }
        : { items: command.items, reaffirmed: command.reaffirmed, ended: command.ended, corrections: command.corrections };
    const withheld = (command.items.length - keep.items.length) + (command.reaffirmed.length - keep.reaffirmed.length)
      + (command.ended.length - keep.ended.length) + (command.corrections.length - keep.corrections.length) + command.forget.length
      + (command.confirmed?.length ?? 0);
    for (let i = 0; i < withheld; i += 1) this.withheld();
    const kept = new Set([...keep.items, ...keep.corrections].map((entry) => entry.memoryId));
    return { ...command, ...keep, forget: [], confirmed: [], index: command.index.filter((entry) => !isNewEntry(command, entry.memoryId) || kept.has(entry.memoryId)) };
  }

  /** S8B-03 (E11): the same command without facts about someone else - when the database refused a person label. */
  withoutOtherPeople(command: PersonalUnderstandingCaptureCommandV3): PersonalUnderstandingCaptureCommandV3 {
    const items = command.items.filter((item) => item.subject !== 'OTHER');
    for (let i = 0; i < command.items.length - items.length; i += 1) this.withheld();
    const kept = new Set([...items, ...command.corrections].map((entry) => entry.memoryId));
    return { ...command, items, index: command.index.filter((entry) => !isNewEntry(command, entry.memoryId) || kept.has(entry.memoryId)) };
  }

  private withheld(): void {
    try {
      this.telemetry?.recordOperationalOutcome('VOICE_CAPTURE_OPERATION_WITHHELD', 'capture', 'withheld');
    } catch {
      // Observability is best-effort.
    }
  }
}

/** CTKL-01 Task 6 (PO-A1): the provider's own transport classification - never message text, never a refusal. */
export function isTransportInterruption(error: unknown): boolean {
  return error instanceof PersonalUnderstandingCaptureProviderError && (error.code === 'TIMEOUT' || error.code === 'UNAVAILABLE');
}

/** Whether an index entry belongs to a NEW Memory of this command (an item or a correction), not to a backfilled one. */
function isNewEntry(command: PersonalUnderstandingCaptureCommandV3, memoryId: string): boolean {
  return command.items.some((item) => item.memoryId === memoryId) || command.corrections.some((entry) => entry.memoryId === memoryId);
}

/**
 * S8B-03 (E9, M-03): the known items a typed message explicitly confirmed - only earlier MACHINE_ASR items, never one this
 * command also ends, forgets or corrects, at most three. The database re-checks every condition (0186 v4).
 */
function confirmedKnownIds(handles: readonly string[] | undefined, known: ReadonlyArray<UnderstandingKnownItem>,
  result: { readonly ended: readonly string[]; readonly forget: readonly string[]; readonly corrections: ReadonlyArray<{ readonly targetMemoryId: string }> }): string[] {
  const touched = new Set([...result.ended, ...result.forget, ...result.corrections.map((c) => c.targetMemoryId)]);
  const ids = (handles ?? []).map((handle) => known.find((item) => item.handle === handle))
    .filter((item): item is UnderstandingKnownItem => item !== undefined && item.source === 'MACHINE_ASR' && !touched.has(item.memoryId))
    .map((item) => item.memoryId);
  return [...new Set(ids)].slice(0, 3);
}
