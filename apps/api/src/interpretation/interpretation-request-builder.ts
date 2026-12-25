// ISR-01 Stage 2 (WP2.1) - what the ONE interpretation is shown, built from exactly what the frozen chain already holds.
//
// Pure. It reads the same legitimate context the three judges it replaces read (the units of the item in evaluation
// order, the conversation's earlier units, its focuses and their bindings) and adds what they never saw together: the
// person's topics as they are currently understood (name, gist, when last alive), the candidates the unified retrieval
// found, and - on a call - the provisional live subjects. Nothing later than the item is visible. Every identity stays on
// the server: the model sees refs (U#, P#, S#, T#, L#) only.
//
// Retrieval FINDS candidates. It never establishes, binds, merges or splits anything (CA-02): a found topic is one more
// row of `topics` the interpretation may or may not say the person is talking about.
//
// ISR-01 Stage 3 (contract §3.4, §7 amendment 6): the creation-time duplicate guard. The topics nearest to the item (top 3,
// deterministic: interpretation-duplicate-guard.ts) are marked `possiblySame` on their rows. A mark is shown, never acted on:
// establishing beside a marked topic needs the person's evidence that the subject differs (the validator's rule).
import { selectPossiblySame } from './interpretation-duplicate-guard';
import type { CurrentCuInput, PriorContext } from '../conversational-focus/conversational-focus.types';
import type { FocusAttentionHistoryEntry } from '../thread-establishment/thread-establishment.types';
import {
  INTERPRETATION_SCHEMA_VERSION,
  type InterpretationEarlier,
  type InterpretationLiveSubject,
  type InterpretationPendingCorrection,
  type InterpretationPrior,
  type InterpretationRequest,
  type InterpretationStrand,
  type InterpretationTopic,
  type InterpretationUnit,
  type TopicFoundBy,
} from './interpretation.types';

/** One topic of the person as the server reads it for an interpretation (0270 reader + unified retrieval). */
export interface InterpretationWorldTopic {
  readonly threadId: string;
  readonly name: string | null;
  readonly gist: string | null;
  readonly lastAliveAt: string | null;
  readonly inSession: boolean;
  readonly foundBy: readonly TopicFoundBy[];
}

/** One provisional live subject of the call (0204), as the server holds it. */
export interface InterpretationLiveHint {
  readonly label: string;
  readonly threadId: string | null;
}

/** What the server read of the person's earlier conversations for one interpretation (0277). */
export interface InterpretationEarlierItem {
  readonly kind: 'OPEN_MATTER' | 'MEMORY';
  readonly itemId: string;
  /** OPEN_MATTER: the focus of the strand consolidation recognised it in. */
  readonly focusId: string | null;
  readonly text: string;
  readonly at: string | null;
  readonly unitIds: readonly string[];
  /** MEMORY: it is over (0303). */
  readonly ended?: true;
}

export interface InterpretationRequestInput {
  readonly sequence: readonly CurrentCuInput[];
  readonly priorContext: PriorContext;
  readonly focusAttentionHistory: readonly FocusAttentionHistoryEntry[];
  /** Every focus -> topic binding of this conversation. */
  readonly focusThreadBindings: readonly { readonly emergingFocusId: string; readonly threadId: string }[];
  readonly worldTopics: readonly InterpretationWorldTopic[];
  readonly liveSubjects?: readonly InterpretationLiveHint[];
  readonly earlier?: readonly InterpretationEarlierItem[];
  /** What ANDEEL began with right before the item (0309). */
  readonly begunWith?: readonly string[];
  /** Units of the item whose hearing is known to be uncertain (CA-04). */
  readonly hearingDoubtfulCuIds?: ReadonlySet<string>;
  /** ISR-01 Stage 3 (§2.6): the open confirmation of this conversation, when one was asked. Absent: nothing is shown. */
  readonly pendingCorrection?: {
    readonly pendingId: string; readonly kind: InterpretationPendingCorrection['kind']; readonly threadIds: readonly string[];
    /** v5 (amendment 4): what an open separation's question left to make clear (absent / empty: nothing). */
    readonly asks?: InterpretationPendingCorrection['asks'];
  } | null;
  /**
   * v6 (the duplicate guard): what the server knows of nearness beyond words - the cosine of the item's query vector and each
   * shown topic's vector (0284), and the pairs of topics the person kept apart. Absent: words and the conversation only.
   */
  readonly topicNearness?: {
    readonly cosineByThread?: ReadonlyMap<string, number>;
    readonly keptApart?: readonly (readonly [string, string])[];
  };
}

export function buildInterpretationRequest(input: InterpretationRequestInput): InterpretationRequest {
  const { priorContext } = input;
  const threadOfFocus = new Map(input.focusThreadBindings.map((binding) => [binding.emergingFocusId, binding.threadId]));

  // Topics: every topic of this conversation first (in binding order), then the wider world as it was found. One row per
  // topic; a topic both bound here and found elsewhere is one row that says both.
  const world = new Map(input.worldTopics.map((topic) => [topic.threadId, topic]));
  const order: string[] = [];
  for (const binding of input.focusThreadBindings) if (!order.includes(binding.threadId)) order.push(binding.threadId);
  for (const topic of input.worldTopics) if (!order.includes(topic.threadId)) order.push(topic.threadId);
  const topicRef = new Map(order.map((threadId, index) => [threadId, `T${index + 1}`]));

  // Strands: every focus of the conversation, with the exact earlier words that ground it.
  const surfaceOfHandle = new Map(priorContext.referenceHandles.map((handle) => [handle.handleId, handle.grounding.map((item) => item.exactSurface)]));
  const strandRef = new Map(priorContext.focusCandidates.map((candidate, index) => [candidate.focusCandidateId, `S${index + 1}`]));
  const strands: InterpretationStrand[] = priorContext.focusCandidates.map((candidate) => ({
    ref: strandRef.get(candidate.focusCandidateId) as string,
    focusCandidateId: candidate.focusCandidateId,
    surfaces: unique(candidate.groundingHandleIds.flatMap((handleId) => surfaceOfHandle.get(handleId) ?? [])),
    topicRef: topicRef.get(threadOfFocus.get(candidate.focusCandidateId) ?? '') ?? null,
  }));
  const surfacesOfThread = new Map<string, string[]>();
  for (const strand of strands) {
    const threadId = threadOfFocus.get(strand.focusCandidateId);
    if (threadId !== undefined) surfacesOfThread.set(threadId, unique([...(surfacesOfThread.get(threadId) ?? []), ...strand.surfaces]));
  }

  const rows: InterpretationTopic[] = order.map((threadId) => {
    const known = world.get(threadId);
    const here = surfacesOfThread.has(threadId) || known?.inSession === true;
    return {
      ref: topicRef.get(threadId) as string,
      threadId,
      name: known?.name ?? null,
      gist: known?.gist ?? null,
      surfaces: surfacesOfThread.get(threadId) ?? [],
      lastAliveAt: known?.lastAliveAt ?? null,
      inThisConversation: here,
      foundBy: unique<TopicFoundBy>([...(here ? (['CONVERSATION'] as const) : []), ...(known?.foundBy ?? [])]),
    };
  });

  // v6: the topics possibly the same subject as what the item is about - nearest to the person's words of the item and of
  // the conversation's open strands (what a new subject would be established from).
  const queryText = [
    ...input.sequence.filter((cu) => cu.sourceRole === 'USER').map((cu) => cu.committedText),
    ...strands.filter((strand) => strand.topicRef === null).flatMap((strand) => strand.surfaces),
  ].join('\n');
  const marked = new Set(selectPossiblySame({
    topics: rows, queryText, cosineByThread: input.topicNearness?.cosineByThread, keptApart: input.topicNearness?.keptApart,
  }));
  const topics: InterpretationTopic[] = rows.map((topic) => (marked.has(topic.threadId) ? { ...topic, possiblySame: true as const } : topic));

  // The conversation so far, in order. What each earlier unit attended, and whether it was understood at all.
  const attended = new Map(input.focusAttentionHistory.map((entry) => [entry.cuId, entry]));
  const episode: InterpretationPrior[] = priorContext.priorCus.map((cu, index) => {
    const attention = attended.get(cu.cuId);
    return {
      ref: `P${index + 1}`,
      cuId: cu.cuId,
      speaker: cu.sourceRole,
      text: cu.committedText,
      strandRef: attention?.emergingFocusId ? strandRef.get(attention.emergingFocusId) ?? null : null,
      understood: cu.functions !== null && !cu.functions.includes('FUNCTION_UNRESOLVED'),
    };
  });

  const units: InterpretationUnit[] = input.sequence.map((cu, index) => ({
    ref: `U${index + 1}`,
    cuId: cu.cuId,
    speaker: cu.sourceRole,
    text: cu.committedText,
    hearingDoubtful: input.hearingDoubtfulCuIds?.has(cu.cuId) ?? false,
  }));

  const liveSubjects: InterpretationLiveSubject[] = (input.liveSubjects ?? []).map((subject, index) => ({
    ref: `L${index + 1}`,
    label: subject.label,
    topicRef: subject.threadId === null ? null : topicRef.get(subject.threadId) ?? null,
  }));

  // Earlier: open matters and found Memories. An open matter of THIS conversation names its strand; one whose strand has
  // become a topic meanwhile is no longer open and is not shown.
  const earlier: InterpretationEarlier[] = (input.earlier ?? [])
    .filter((item) => item.text.trim() !== '' && !(item.focusId !== null && threadOfFocus.has(item.focusId)))
    .map((item, index) => ({
      ref: `E${index + 1}`, kind: item.kind, itemId: item.itemId, text: item.text, at: item.at,
      strandRef: item.focusId === null ? null : strandRef.get(item.focusId) ?? null, unitIds: item.unitIds, ...(item.ended ? { ended: true as const } : {}),
    }));

  // ISR-01 Stage 3 (§2.6): the open confirmation, its topics as refs of THIS request (one not shown is omitted).
  const pending = input.pendingCorrection ?? null;
  const pendingCorrection: InterpretationPendingCorrection | null = pending === null ? null : {
    pendingId: pending.pendingId, kind: pending.kind,
    topicRefs: pending.threadIds.flatMap((threadId) => (topicRef.has(threadId) ? [topicRef.get(threadId) as string] : [])),
    ...((pending.asks ?? []).length > 0 ? { asks: pending.asks } : {}),
  };

  return { schemaVersion: INTERPRETATION_SCHEMA_VERSION, units, episode, strands, topics, liveSubjects, earlier, ...(pendingCorrection ? { pendingCorrection } : {}),
    ...((input.begunWith ?? []).length > 0 ? { begunWith: input.begunWith } : {}) };
}

function unique<T>(values: readonly T[]): T[] {
  return [...new Set(values)];
}
