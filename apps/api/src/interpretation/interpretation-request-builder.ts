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
import { estimateInputTokens } from '../model-router/input-token-estimate';
import { READING_SCOPE, readingScope, type ReadingScopeLimits } from './reading-scope';
import { selectPossiblySame } from './interpretation-duplicate-guard';
import type { CurrentCuInput, PriorContext } from '../conversational-focus/conversational-focus.types';
import type { FocusAttentionHistoryEntry } from '../thread-establishment/thread-establishment.types';
import {
  INTERPRETATION_SCHEMA_VERSION,
  type InterpretationEarlier,
  type InterpretationLiveSubject,
  type InterpretationPartial,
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
  /** R3 WP4-B: the plan made of the same input, when the caller needed it first (to know which topics to read). */
  readonly plan?: ConversationPlan;
  /** R3 WP4-B: what the search looks for in the conversation's own earlier words. Absent: the person's words of the item. */
  readonly lookFor?: string;
  readonly limits?: ReadingScopeLimits;
}

/** R3 WP4-B: the topics shown beside the ones the shown conversation is about. */
const OTHER_TOPICS = 40;
/** A strand keeps the words it began with and the latest it was spoken of in. */
const MAX_SURFACES = 12;

/** R3 WP4-B: the conversation as one request shows it, before the topics are read. */
export interface ConversationPlan {
  /** Every unit of the conversation, and every strand with the topic it is bound to. */
  readonly conversation: readonly InterpretationPrior[];
  readonly strands: readonly (Omit<InterpretationStrand, 'topicRef'> & { readonly threadId: string | null })[];
  /** The units shown, in order, and the strands they attend. */
  readonly episode: readonly InterpretationPrior[];
  readonly spokenOf: ReadonlySet<string | null>;
  readonly isPartial: boolean;
  readonly unsettledLeftOut: number;
  readonly openMatters: ReadonlySet<InterpretationEarlierItem>;
  /** The topics this request cannot do without: what the shown conversation is about, and what the item names some other way. */
  readonly neededThreads: ReadonlySet<string>;
}

/** Whether a request shows something of the conversation or a topic that another did not. */
export function showsMore(after: InterpretationRequest, before: InterpretationRequest): boolean {
  const had = new Set([...before.episode.map((prior) => prior.cuId), ...before.topics.map((topic) => topic.threadId), ...(before.earlier ?? []).map((item) => item.itemId)]);
  return [...after.episode.map((prior) => prior.cuId), ...after.topics.map((topic) => topic.threadId), ...(after.earlier ?? []).map((item) => item.itemId)].some((id) => !had.has(id));
}

export function planConversation(input: Omit<InterpretationRequestInput, 'worldTopics'> & { readonly foundThreads: readonly string[] }): ConversationPlan {
  const { priorContext } = input;
  const limits = input.limits ?? READING_SCOPE;
  const threadOfFocus = new Map(input.focusThreadBindings.map((binding) => [binding.emergingFocusId, binding.threadId]));
  // Strands: every focus of the conversation, with the exact earlier words that ground it.
  const surfaceOfHandle = new Map(priorContext.referenceHandles.map((handle) => [handle.handleId, handle.grounding.map((item) => item.exactSurface)]));
  const strandRef = new Map(priorContext.focusCandidates.map((candidate, index) => [candidate.focusCandidateId, `S${index + 1}`]));
  const strands = priorContext.focusCandidates.map((candidate) => ({
    ref: strandRef.get(candidate.focusCandidateId) as string,
    focusCandidateId: candidate.focusCandidateId,
    surfaces: someOf(unique(candidate.groundingHandleIds.flatMap((handleId) => surfaceOfHandle.get(handleId) ?? []))),
    threadId: threadOfFocus.get(candidate.focusCandidateId) ?? null,
  }));
  // The conversation so far, in order. What each earlier unit attended, and whether it was understood at all.
  const attended = new Map(input.focusAttentionHistory.map((entry) => [entry.cuId, entry]));
  const conversation: InterpretationPrior[] = priorContext.priorCus.map((cu, index) => {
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

  // R3 WP4-B (QAN-BL-ECON-02): what of it this request shows. A short conversation is shown whole.
  const openStrand = new Set(strands.filter((strand) => strand.threadId === null).map((strand) => strand.ref));
  const personText = input.sequence.filter((cu) => cu.sourceRole === 'USER').map((cu) => cu.committedText).join('\n');
  const scope = readingScope(conversation.map((prior) => ({ cuId: prior.cuId, speaker: prior.speaker, text: prior.text, strandRef: prior.strandRef,
    settled: prior.understood && !(prior.strandRef !== null && openStrand.has(prior.strandRef)) })), foundUnits(input.foundThreads, input.earlier ?? [], strands, conversation), input.lookFor ?? personText, limits);
  const unsettled = new Set(scope.unsettled);
  const recalled = new Set(scope.recalled);
  const episode = conversation.flatMap((prior, index): InterpretationPrior[] => (index >= scope.nearFrom ? [prior]
    : recalled.has(index) ? [{ ...prior, earlierPart: 'RECALLED' }] : unsettled.has(index) ? [{ ...prior, earlierPart: 'UNSETTLED' }] : []));
  const isPartial = scope.nearFrom > 0;
  const spokenOf = new Set(episode.map((prior) => prior.strandRef));
  const known = (input.earlier ?? []).filter((item) => item.kind === 'OPEN_MATTER');
  const openMatters = new Set(isPartial ? withinTokens(known, (item) => Number(item.focusId !== null && spokenOf.has(strandRef.get(item.focusId) ?? null)), limits.openMatterTokens) : known);
  const neededThreads = new Set([...strands.filter((strand) => !isPartial || spokenOf.has(strand.ref)).map((strand) => strand.threadId),
    ...(input.liveSubjects ?? []).map((live) => live.threadId), ...(input.pendingCorrection?.threadIds ?? [])].filter((threadId) => threadId !== null));
  return { conversation, strands, episode, spokenOf, isPartial, unsettledLeftOut: scope.unsettledLeftOut, openMatters, neededThreads };
}

export function buildInterpretationRequest(input: InterpretationRequestInput): InterpretationRequest {
  const plan = input.plan ?? planConversation({ ...input, foundThreads: input.worldTopics.filter((topic) => topic.foundBy.some(isSearch)).map((topic) => topic.threadId) });
  const { conversation, episode, spokenOf, isPartial } = plan;
  const threadOfFocus = new Map(input.focusThreadBindings.map((binding) => [binding.emergingFocusId, binding.threadId]));

  // Topics: every topic of this conversation first (in binding order), then the wider world as it was found. One row per
  // topic; a topic both bound here and found elsewhere is one row that says both.
  const world = new Map(input.worldTopics.map((topic) => [topic.threadId, topic]));
  const order: string[] = [];
  for (const binding of input.focusThreadBindings) if (!order.includes(binding.threadId)) order.push(binding.threadId);
  for (const topic of input.worldTopics) if (!order.includes(topic.threadId)) order.push(topic.threadId);
  const topicRef = new Map(order.map((threadId, index) => [threadId, `T${index + 1}`]));

  const strandRef = new Map(plan.strands.map((strand) => [strand.focusCandidateId, strand.ref]));
  const strands: InterpretationStrand[] = plan.strands.map(({ threadId, ...strand }) => ({ ...strand, topicRef: topicRef.get(threadId ?? '') ?? null }));
  const surfacesOfThread = new Map<string, string[]>();
  for (const strand of strands) {
    const threadId = threadOfFocus.get(strand.focusCandidateId);
    if (threadId !== undefined) surfacesOfThread.set(threadId, someOf(unique([...(surfacesOfThread.get(threadId) ?? []), ...strand.surfaces])));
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
    ...strands.filter((strand) => strand.topicRef === null && (!isPartial || spokenOf.has(strand.ref))).flatMap((strand) => strand.surfaces),
  ].join('\n');
  // Of a long conversation only the topics that were read can be compared: one whose name nobody read is never shown nameless.
  const marked = new Set(selectPossiblySame({
    topics: isPartial ? rows.filter((topic) => world.has(topic.threadId) || plan.neededThreads.has(topic.threadId)) : rows, queryText, cosineByThread: input.topicNearness?.cosineByThread, keptApart: input.topicNearness?.keptApart,
  }));
  // The topics the shown conversation is about, the ones this item names some other way, then the others: what the search found, then the
  // latest alive. In the order they always had.
  const needed = new Set<string>([...plan.neededThreads, ...marked].flatMap((threadId) => topicRef.get(threadId) ?? []));
  const byNeed = rows.filter((topic) => !needed.has(topic.ref) && (!isPartial || world.has(topic.threadId))).sort((a, b) => Number(b.foundBy.some(isSearch)) - Number(a.foundBy.some(isSearch)) || (b.lastAliveAt ?? '').localeCompare(a.lastAliveAt ?? ''));
  for (const topic of isPartial ? byNeed.slice(0, OTHER_TOPICS) : byNeed) needed.add(topic.ref);
  const topics: InterpretationTopic[] = rows.filter((topic) => needed.has(topic.ref)).map((topic) => (marked.has(topic.threadId) ? { ...topic, possiblySame: true as const } : topic));
  // A strand is shown with what attends it, with its topic, or with its open matter: a shown topic of this conversation always keeps its strand.
  const strandsShown = strands.filter((strand) => !isPartial || spokenOf.has(strand.ref) || (strand.topicRef !== null && needed.has(strand.topicRef))
    || [...plan.openMatters].some((item) => item.focusId === strand.focusCandidateId));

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
    .filter((item) => item.kind !== 'OPEN_MATTER' || plan.openMatters.has(item))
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

  const shownUnits = new Set(episode.map((prior) => prior.cuId));
  const unshown = conversation.filter((prior) => !shownUnits.has(prior.cuId));
  const partial: InterpretationPartial | null = !isPartial ? null : {
    unitsLeftOut: unshown.length, unsettledLeftOut: plan.unsettledLeftOut,
    openMattersLeftOut: (input.earlier ?? []).filter((item) => item.kind === 'OPEN_MATTER' && !plan.openMatters.has(item)).length,
    topicsLeftOut: rows.filter((topic) => topic.inThisConversation && !needed.has(topic.ref)).length,
    personWords: unshown.filter((prior) => prior.speaker === 'USER').map((prior) => prior.text),
  };

  return { schemaVersion: INTERPRETATION_SCHEMA_VERSION, units, episode, strands: strandsShown, topics, liveSubjects, earlier, ...(partial ? { partial } : {}), ...(pendingCorrection ? { pendingCorrection } : {}),
    ...((input.begunWith ?? []).length > 0 ? { begunWith: input.begunWith } : {}) };
}

const isSearch = (stage: TopicFoundBy): boolean => stage !== 'CONVERSATION' && stage !== 'TIME';

/** The first few and the latest, when there are many. */
function someOf(surfaces: readonly string[]): string[] {
  return surfaces.length <= MAX_SURFACES ? [...surfaces] : [...surfaces.slice(0, 4), ...surfaces.slice(4 - MAX_SURFACES)];
}

/** The best first, then the newest, within the room there is. */
function withinTokens(items: readonly InterpretationEarlierItem[], need: (item: InterpretationEarlierItem) => number, room: number): InterpretationEarlierItem[] {
  let left = room;
  return [...items].sort((a, b) => need(b) - need(a) || (b.at ?? '').localeCompare(a.at ?? '')).filter((item) => {
    const cost = estimateInputTokens(item.text) + 30;
    if (cost > left) return false;
    left -= cost;
    return true;
  });
}

/** The units of this conversation that what was found rests on: where a found topic was first told and last spoken of, and a found open matter's own. */
function foundUnits(foundThreads: readonly string[], earlier: readonly InterpretationEarlierItem[], strands: ConversationPlan['strands'], conversation: readonly InterpretationPrior[]): string[] {
  const spans = foundThreads.map((threadId) => {
    const refs = strands.filter((strand) => strand.threadId === threadId).map((strand) => strand.ref);
    const said = refs.length === 0 ? [] : conversation.filter((prior) => prior.speaker === 'USER' && prior.strandRef !== null && refs.includes(prior.strandRef));
    return said.length === 0 ? [] : [said[0].cuId, said[said.length - 1].cuId];
  });
  return unique([...spans.flatMap((pair) => pair.slice(0, 1)), ...earlier.flatMap((item) => item.unitIds), ...spans.flatMap((pair) => pair.slice(1))]);
}

function unique<T>(values: readonly T[]): T[] {
  return [...new Set(values)];
}
