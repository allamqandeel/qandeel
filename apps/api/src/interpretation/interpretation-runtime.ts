// ISR-01 Stage 2 (WP2.1 / WP2.4 / WP2.5) - the interpretation's one port to the world outside the frozen chain: the
// person's activation mode, the topics an interpretation is shown, the ONE model call (with its single bounded re-ask),
// and what is recorded afterwards (the cognitive outcome, the shadow comparison, names / gists / relations as revisions
// resting on evidence items, and the consolidation triggers).
//
// Framework-agnostic by design (no Nest decorator), like `live-focus/`: the composition root registers it through an
// explicit factory. Nothing here is on the reply's path: the establishment service calls it after the reply exists.
//
// CONTENT-FREE RECORDS. A decision record carries codes, ids, versions and numbers only. Statements (a name, a gist) go
// only to their own fenced, erasable stores, through the database's own writers, which apply consent, the epoch, the bar,
// the activation mode and the resurrection guard in the committing transaction. Nothing here logs content.
import { randomUUID } from 'node:crypto';
import type { ActivationMode, CognitiveDecision, CognitiveFailure, DecisionOutcome } from '../cognition/cognition.types';
import type { CurrentCuInput, PriorContext } from '../conversational-focus/conversational-focus.types';
import type { FocusAttentionHistoryEntry } from '../thread-establishment/thread-establishment.types';
import type { InterpretationBinding, InterpretationBindingFactory } from './interpretation-binding';
import {
  buildInterpretationRequest, planConversation, showsMore,
  type InterpretationEarlierItem,
  type InterpretationLiveHint,
  type InterpretationWorldTopic,
} from './interpretation-request-builder';
import { answerOf, personAct, threadsOf, type ActAnswerRow } from '../knowledge-corrections/person-act';
import { pendingActJson, routeCorrectionAnswer, routeTopicCorrection, separationAsks } from '../knowledge-corrections/natural-correction.router';
import { toCodePoints } from '../conversation-unit/cu-anchor-mapper';
import { INTERPRETATION_MAX_OUTPUT_TOKENS } from './interpretation-provider.config';
import { decisionOfOutcome } from './interpretation-outcome';
import { queryCosines } from './interpretation-duplicate-guard';
import { readTopicVectorRows } from './stewardship/stewardship.repository';
import type { InterpretationKnowledge } from './interpretation-shadow';
import { anchorsOf, interpretationOf, numbered, readingRequest, READING_PROMPT_VERSION, type ReadingProposal, type ReadingSource } from './reading';
import { readUpdates, type ReadUpdates } from './reading-updates';
import type { SourceAnchor } from '../conversation-unit/cu-anchor-mapper';
import { validateInterpretation, type ValidatedEvidenceRef, type ValidatedInterpretation } from './interpretation-validator';
import {
  InterpretationProviderError,
  type CognitiveOutcome,
  type EvidenceOwner,
  type InterpretationRequest,
  type PendingCorrectionAsk,
  type TopicFoundBy,
} from './interpretation.types';

export type ValidInterpretation = Extract<ValidatedInterpretation, { outcome: 'VALID' }>;

/** One analysed item as the ONE interpretation read it. */
export interface InterpretedItem {
  readonly request: InterpretationRequest;
  readonly validated: ValidInterpretation;
  readonly binding: InterpretationBinding;
  readonly durationMs: number;
  /** The answer needed the one bounded re-ask. */
  readonly reasked: boolean;
  /** R3 WP4-B: Luna asked for something told earlier; whether the search found more to show, and so the item was read once more. */
  readonly lookedBack?: 'READ_AGAIN' | 'NOTHING_MORE';
  /** The ledger head of each topic shown, as read with the topics (0242: a revision must be based on the head). */
  readonly headRevisionIds: ReadonlyMap<string, string | null>;
}

export interface InterpretationRpc {
  rpc<T>(name: string, body: Record<string, unknown>): Promise<T>;
}
export interface InterpretationGate {
  mode(userId: string, responsibility: 'INTERPRETATION'): Promise<ActivationMode>;
  recordDecision(userId: string, decision: CognitiveDecision): Promise<string>;
  recordFailure(userId: string, failure: CognitiveFailure, cause?: unknown): Promise<unknown>;
}
export interface InterpretationRetrieval {
  search(request: { userId: string; turnId: string; responsibility: string; text: string; limit: number; kinds?: readonly ('TOPIC_NAME_GIST' | 'MEMORY_ITEM')[]; anchorSessionId?: string | null }): Promise<{
    readonly state: string;
    /** How the search's meaning stage was fed (QUERIED: the turn's query vector exists). */
    readonly query?: string;
    readonly candidates: readonly { readonly kind: string; readonly itemId: string; readonly stages: readonly string[] }[];
  }>;
  /**
   * The turn's ONE query vector, memoised per (person, turn, words) by the search above (unified-retrieval.service.ts). Asked
   * only right after a search of the SAME turn and words answered QUERIED, so it is the memo: never a new embedding.
   */
  queryFor?(userId: string, turnId: string, text: string): Promise<InterpretationQueryOutcome> | null;
}

/** The query vector outcome as the duplicate guard reads it (structurally the retrieval's ReadingQueryOutcome). */
export type InterpretationQueryOutcome =
  | { readonly state: 'QUERIED'; readonly query: { readonly embedding: readonly number[]; readonly model: string; readonly dimensions: number } }
  | { readonly state: string; readonly query?: undefined };

export interface InterpretationContextInput {
  readonly userId: string;
  readonly sessionId: string;
  /** The item's source turn (a written exchange's USER turn, or the call half's turn). */
  readonly sourceTurnId: string;
  readonly sequence: readonly CurrentCuInput[];
  readonly priorContext: PriorContext;
  readonly focusAttentionHistory: readonly FocusAttentionHistoryEntry[];
  readonly focusThreadBindings: readonly { readonly emergingFocusId: string; readonly threadId: string }[];
  /** A call half: the numbered call turn it belongs to, so the provisional live reading of THAT turn can be shown. */
  readonly callHalf?: { readonly callId: string; readonly callTurnIndex: number; readonly half: 'USER' | 'ASSISTANT' };
  /**
   * ISR-01 Stage 2 corrective (9.2): where each of the item's PERSON units lies in its source turn (code-point span), so
   * its hearing can be read BEFORE the unit is committed. Absent or empty: nothing is asked and no unit is doubtful.
   */
  readonly unitSpans?: readonly { readonly cuId: string; readonly turnId: string; readonly spanStart: number; readonly spanEnd: number }[];
}

interface TopicRow { thread_id: string; name_text: string | null; gist: string | null; last_alive_at: string | null; in_session: boolean; head_revision_id?: string | null }

/** ISR-01 Stage 5, Step 2: the item as whole texts, in order (the person's, then the reply). */
export interface ReadingInput extends Omit<InterpretationContextInput, 'sequence' | 'unitSpans'> {
  readonly sources: readonly { readonly turnId: string; readonly cu: CurrentCuInput }[];
}
export interface ReadingItem {
  /** Per source: the excerpts of its units ([] = it holds none), or null when they cannot be used. */
  readonly anchors: readonly (readonly SourceAnchor[] | null)[];
  readonly by: InterpretationBinding;
  finish(item: InterpretationContextInput): Promise<{ readonly item: InterpretedItem; readonly updates: ReadUpdates } | null>;
}

const STAGE_FOUND_BY: Readonly<Record<string, TopicFoundBy>> = { WORDS: 'WORDS', MEANING: 'MEANING', STRUCTURE: 'STRUCTURE', TIME: 'TIME' };
const RETRIEVAL_LIMIT = 32;
/** 0284's read bound (at most 200 topics per read). */
const MAX_TOPIC_VECTOR_READ = 200;
/** 0329's read bound on the topics asked for by name. */
const MAX_TOPIC_READ = 500;
const CODE = /^[A-Z][A-Z0-9_]{2,63}$/u;
const PENDING_KINDS = Object.freeze(['SAME_AS', 'NOT_A_TOPIC', 'NOT_PART_OF', 'BELONGS_TO', 'SEPARATE'] as const);

export class InterpretationRuntime {
  private held: InterpretationBinding | undefined;

  constructor(
    private readonly serviceApi: InterpretationRpc,
    private readonly gate: InterpretationGate,
    private readonly retrieval: InterpretationRetrieval | null,
    private readonly createBinding: InterpretationBindingFactory,
    /** The work bound on world topics shown beside the conversation's own (configuration; never a criterion). */
    private readonly worldTopicBudget: number,
  ) {}

  /** The person's INTERPRETATION mode. Unreadable answers HELD (the gate's rule): no new writer acts on a guess. */
  mode(userId: string): Promise<ActivationMode> {
    return this.gate.mode(userId, 'INTERPRETATION');
  }

  /**
   * The topics the unified retrieval FOUND for the item's own words (words, meaning, structure, time), nearest first, and how each was
   * found. Retrieval is a finder, never a gate: without it the interpretation still sees its conversation's and the recently alive topics.
   */
  private async findTopics(input: { userId: string; sessionId: string; sourceTurnId: string; text: string }): Promise<{ found: Map<string, Set<TopicFoundBy>>; queried: boolean }> {
    const found = new Map<string, Set<TopicFoundBy>>();
    if (this.retrieval === null || input.text.trim() === '') return { found, queried: false };
    try {
      const result = await this.retrieval.search({
        userId: input.userId, turnId: input.sourceTurnId, responsibility: 'INTERPRETATION', text: input.text, limit: RETRIEVAL_LIMIT,
        kinds: ['TOPIC_NAME_GIST'], anchorSessionId: input.sessionId,
      });
      for (const candidate of result.candidates) {
        if (candidate.kind !== 'TOPIC_NAME_GIST') continue;
        const stages = found.get(candidate.itemId) ?? new Set<TopicFoundBy>();
        for (const stage of candidate.stages) if (STAGE_FOUND_BY[stage] !== undefined) stages.add(STAGE_FOUND_BY[stage]);
        found.set(candidate.itemId, stages);
      }
      return { found, queried: result.query === 'QUERIED' };
    } catch {
      return { found, queried: false };
    }
  }

  /**
   * The person's topics for one interpretation: the ones of this conversation it needs (`needed`), then what the retrieval found,
   * then the most recently alive, up to the configured work bound. Only these are read (0329), however many topics the person has. The
   * database applies consent, the bar and the activation mode; a read that does not land shows the conversation's own strands only (a
   * strand then stays a strand; nothing is invented).
   */
  async worldTopics(input: { userId: string; sessionId: string; sourceTurnId: string; text: string; needed?: readonly string[];
    search?: { readonly found: ReadonlyMap<string, ReadonlySet<TopicFoundBy>>; readonly queried: boolean } }): Promise<{ topics: InterpretationWorldTopic[]; heads: Map<string, string | null>;
    /** v6 (the duplicate guard): the cosine of the turn's query vector and each shown topic's vector, where both exist. */
    cosineByThread: Map<string, number> }> {
    const { found, queried } = input.search ?? await this.findTopics(input);
    const needed = new Set(input.needed ?? []);
    let rows: TopicRow[] = [];
    try {
      const read = await this.serviceApi.rpc<TopicRow[]>('server_read_interpretation_topics_v2', { p_user_id: input.userId, p_session_id: input.sessionId,
        p_thread_ids: [...new Set([...needed, ...found.keys()])].slice(0, MAX_TOPIC_READ), p_latest: this.worldTopicBudget });
      rows = Array.isArray(read) ? read : [];
    } catch {
      rows = [];
    }
    const heads = new Map(rows.map((row) => [row.thread_id, row.head_revision_id ?? null]));
    const byRecency = (a: TopicRow, b: TopicRow): number => (b.last_alive_at ?? '').localeCompare(a.last_alive_at ?? '');
    const others = rows.filter((row) => !needed.has(row.thread_id));
    const chosen = [
      ...others.filter((row) => found.has(row.thread_id)).sort(byRecency),
      ...others.filter((row) => !found.has(row.thread_id)).sort(byRecency),
    ].slice(0, this.worldTopicBudget);
    const toTopic = (row: TopicRow): InterpretationWorldTopic => ({
      threadId: row.thread_id, name: row.name_text, gist: row.gist, lastAliveAt: row.last_alive_at, inSession: row.in_session,
      foundBy: [...(found.get(row.thread_id) ?? []), ...(!row.in_session && !found.has(row.thread_id) ? (['TIME'] as const) : [])],
    });
    const topics = [...rows.filter((row) => needed.has(row.thread_id)), ...chosen].map(toTopic);
    return { topics, heads, cosineByThread: queried ? await this.topicCosines(input, topics.map((topic) => topic.threadId)) : new Map() };
  }

  /**
   * v6 (the creation-time duplicate guard, contract §3.4): how near each shown topic is to the item by meaning - the cosine
   * of the turn's query vector (the one the search above already computed: the retrieval's memo, no new embedding) and the
   * topic's vector (0284 `server_read_stewardship_topic_vectors_v1`: name + gist, only a CURRENT vector of a topic in force;
   * nothing for a topic without one, such as a topic established in the episode still going on). Fail-soft: a read or a
   * vector that does not land leaves the guard its words and the conversation (an empty map). Numbers only.
   */
  private async topicCosines(input: { userId: string; sourceTurnId: string; text: string }, threadIds: readonly string[]): Promise<Map<string, number>> {
    if (this.retrieval?.queryFor === undefined || threadIds.length === 0) return new Map();
    try {
      const outcome = await this.retrieval.queryFor(input.userId, input.sourceTurnId, input.text);
      if (outcome === null || outcome.state !== 'QUERIED' || outcome.query === undefined) return new Map();
      const { embedding, model, dimensions } = outcome.query;
      const read = await this.serviceApi.rpc<unknown>('server_read_stewardship_topic_vectors_v1', {
        p_user_id: input.userId, p_thread_ids: threadIds.slice(0, MAX_TOPIC_VECTOR_READ), p_embedding_model: model, p_dimensions: dimensions,
      });
      return queryCosines(embedding, readTopicVectorRows(read, dimensions) ?? []);
    } catch {
      return new Map();
    }
  }

  /**
   * Stage 2 semantic completion (P-4 / P-5): what the person told ANDEEL before that is not a topic. The open matters
   * consolidation recognised that are RELEVANT here (0278: every one of this conversation, and one of another conversation
   * when the retrieval found a Memory of a turn it was told in; no age cutoff, no count), and the Memories
   * the unified retrieval FOUND for the item's own words (its own relevance cut decides; retrieval finds, it never
   * establishes). The database applies consent, the bar and the activation mode. A read that does not land shows the
   * interpretation nothing earlier - never an error of the item.
   */
  async earlier(input: { userId: string; sessionId: string; sourceTurnId: string; text: string; supplied?: boolean; lookFor?: string }): Promise<InterpretationEarlierItem[]> {
    const memoryIds: string[] = [];
    // Stage 5, Step 2: the facts the replies around this message were given - a person who corrects ANDEEL answers what it just said.
    if (input.supplied === true) {
      const ids = await this.serviceApi.rpc<string[]>('server_turn_supply_v1', { p_user_id: input.userId, p_turn_id: input.sourceTurnId }).catch(() => []);
      if (Array.isArray(ids)) memoryIds.push(...ids);
    }
    for (const text of [input.text, input.lookFor ?? '']) {
      if (this.retrieval === null || text.trim() === '') continue;
      try {
        const result = await this.retrieval.search({
          userId: input.userId, turnId: input.sourceTurnId, responsibility: 'INTERPRETATION', text, limit: RETRIEVAL_LIMIT,
          kinds: ['MEMORY_ITEM'], anchorSessionId: input.sessionId,
        });
        for (const candidate of result.candidates) if (candidate.kind === 'MEMORY_ITEM' && !memoryIds.includes(candidate.itemId)) memoryIds.push(candidate.itemId);
      } catch {
        // Retrieval is a finder, never a gate.
      }
    }
    try {
      const rows = await this.serviceApi.rpc<{ kind: string; item_id: string; focus_id: string | null; content: string; item_at: string | null; unit_ids: string[] | null; ended?: boolean }[]>(
        'server_read_interpretation_earlier_v1', { p_user_id: input.userId, p_session_id: input.sessionId, p_memory_ids: memoryIds.slice(0, 64) });
      return (Array.isArray(rows) ? rows : [])
        .filter((row) => (row.kind === 'OPEN_MATTER' || row.kind === 'MEMORY') && typeof row.content === 'string')
        .map((row) => ({
          kind: row.kind as 'OPEN_MATTER' | 'MEMORY', itemId: row.item_id, focusId: row.focus_id ?? null, text: row.content,
          at: row.item_at ?? null, unitIds: Array.isArray(row.unit_ids) ? row.unit_ids : [], ...(row.ended === true ? { ended: true as const } : {}),
        }));
    } catch {
      return [];
    }
  }

  /**
   * WP2.1 / WP2.3: the provisional live reading of the call turn under interpretation - what the live attention held
   * open or settled up to that turn, never anything heard after it (the database bounds it by the turn; 0271). A hint,
   * never a fact: the interpretation may agree, refine or ignore it. No call, or a read that does not land: no hint.
   */
  private async liveHints(input: InterpretationContextInput): Promise<InterpretationLiveHint[]> {
    if (input.callHalf === undefined) return [];
    try {
      const rows = await this.serviceApi.rpc<{ label: string; thread_ref: string | null }[]>('server_read_call_attention_hints_v1', {
        p_user_id: input.userId, p_call_id: input.callHalf.callId, p_call_turn_index: input.callHalf.callTurnIndex, p_half: input.callHalf.half,
      });
      return (Array.isArray(rows) ? rows : []).filter((row) => typeof row.label === 'string' && row.label !== '')
        .map((row) => ({ label: row.label, threadId: row.thread_ref ?? null }));
    } catch {
      return [];
    }
  }

  /**
   * ISR-01 Stage 2 corrective (9.2, CA-04): which of the item's person units were DOUBTFULLY HEARD. The units are not yet
   * committed, so their per-unit summary (0239) does not exist; the database previews it from the turn's hearing map by
   * the SAME rule and thresholds the commit will apply (0272 `server_preview_unit_hearing_v1`), behind the same read fence
   * (nothing when not permitted, barred, or the recording is gone). The database also decides WHICH units have hearing at
   * all: a written unit has no hearing map and is never answered as doubtful, so every person unit is offered and no
   * modality is guessed here. A read that does not land, or an answer that cannot be read, means NOT doubtful and
   * nothing is thrown: hearing doubt only ever withholds a statement or an establishment (`ownershipOf`), so its absence
   * leaves the interpretation exactly as it was before this read existed - it is never a reason to lose the item.
   */
  private async doubtfullyHeard(input: InterpretationContextInput): Promise<Set<string>> {
    const person = new Set(input.sequence.filter((cu) => cu.sourceRole === 'USER').map((cu) => cu.cuId));
    const spans = (input.unitSpans ?? []).filter((span) => person.has(span.cuId));
    const doubtful = new Set<string>();
    if (spans.length === 0) return doubtful;
    // The reader's `ref` is a short label of the request ([A-Za-z0-9_.:-]{1,32}; a unit id is longer), so each span is
    // numbered here and its answer mapped back to the unit it names.
    const cuIdOf = new Map<string, string>(spans.map((span, index) => [`U${index + 1}`, span.cuId]));
    try {
      const rows = await this.serviceApi.rpc<{ ref: string; doubtful: boolean; source_modality: string | null }[]>('server_preview_unit_hearing_v1', {
        p_user_id: input.userId,
        p_units: spans.map((span, index) => ({ ref: `U${index + 1}`, turnId: span.turnId, spanStart: span.spanStart, spanEnd: span.spanEnd })),
      });
      for (const row of Array.isArray(rows) ? rows : []) {
        const cuId = row !== null && typeof row === 'object' && row.doubtful === true ? cuIdOf.get(row.ref) : undefined;
        if (cuId !== undefined) doubtful.add(cuId);
      }
    } catch {
      // Not doubtful (see above).
    }
    return doubtful;
  }

  /**
   * ISR-01 Stage 5 (0302): the words of each of the person's sources that the transcription was unsure of, behind the same fences.
   * They are told to Luna and refuse nothing; a read that does not land leaves the source as its words alone.
   */
  private async heardUnsurely(input: ReadingInput): Promise<Map<string, readonly string[]>> {
    const units = input.sources.flatMap((source, index) => (source.cu.sourceRole === 'USER'
      ? [{ ref: `S${index + 1}`, turnId: source.turnId, spanStart: 0, spanEnd: toCodePoints(source.cu.committedText).length }] : []));
    if (units.length === 0) return new Map();
    try {
      const rows = await this.serviceApi.rpc<{ ref: string; words: string[] }[]>('server_preview_heard_unsurely_v1', { p_user_id: input.userId, p_units: units });
      return new Map((Array.isArray(rows) ? rows : []).filter((row) => Array.isArray(row?.words)).map((row) => [row.ref, row.words] as const));
    } catch { return new Map(); }
  }

  /**
   * The ONE interpretation of one item: one model call; an answer that is not a usable envelope earns ONE re-ask and no
   * more (CA-07: bounded; never a loop). A provider failure, or two unusable envelopes, is thrown as an
   * `InterpretationProviderError`: the caller's existing failure classes, paid-attempt bound and durable order apply
   * unchanged, so the item is owed, never lost and never retried without end.
   */
  async interpret(input: InterpretationContextInput): Promise<InterpretedItem> {
    const binding = (this.held ??= this.createBinding());
    const { request, heads } = await this.requestOf(input);
    const started = Date.now();
    let validated = validateInterpretation(await binding.provider.interpret(request), request);
    let reasked = false;
    if (validated.outcome === 'REJECTED') {
      reasked = true;
      validated = validateInterpretation(await binding.provider.interpret({ ...request, reask: true }), request);
    }
    if (validated.outcome === 'REJECTED') throw new InterpretationProviderError('INVALID_STRUCTURED_OUTPUT');
    return { request, validated, binding, durationMs: Date.now() - started, reasked, headRevisionIds: heads };
  }

  /**
   * ISR-01 Stage 5, Step 2: one request that finds the units of the item and reads them (interpretation/reading.ts). Null: the
   * composed provider has no unified reading, so the caller goes the present way. The answer's excerpts are given back to
   * the caller, which cuts the units from the exact words; `finish` then validates the same answer against the committed
   * units, through the unchanged validator. Null from `finish`: the units cut are not the ones the answer read (an excerpt
   * could not be used), so they are interpreted by the ordinary request.
   */
  async read(input: ReadingInput): Promise<ReadingItem | null> {
    const held = (this.held ??= this.createBinding());
    if (held.provider.ask === undefined) return null;
    const binding: InterpretationBinding = { ...held, promptVersion: READING_PROMPT_VERSION };
    const whole = input.sources.map((source, index): CurrentCuInput => ({ ...source.cu, cuId: `source-${index + 1}` }));
    const item = { ...input, supplied: true, sequence: whole, unitSpans: [] };
    const [first, unsure] = await Promise.all([this.requestOf(item), this.heardUnsurely(input)]);
    let { request: context, heads } = first;
    const sources = context.units.map((unit, index): ReadingSource => ({ speaker: unit.speaker, text: unit.text, heardUnsurely: unsure.get(`S${index + 1}`) ?? [] }));
    const ask = (reask: boolean, shown = context) => binding.provider.ask!<ReadingProposal>(readingRequest({ context: shown, sources, ...(reask ? { reask: true as const } : {}),
      ...(shown.partial && shown === first.request ? { mayLookBack: true as const } : {}) }, INTERPRETATION_MAX_OUTPUT_TOKENS));
    const started = Date.now();
    let proposal = await ask(false);
    let reasked = false;
    if (!Array.isArray(proposal.units) || !numbered(proposal)) {
      reasked = true;
      proposal = await ask(true);
      if (!Array.isArray(proposal.units) || !numbered(proposal)) throw new InterpretationProviderError('INVALID_STRUCTURED_OUTPUT');
    }
    // R3 WP4-B: Luna says these words refer to something it was not shown. It is looked for once; only when the search finds more is the
    // item read again with it. A second reading that fails leaves the first, which is a whole answer.
    let lookedBack: InterpretedItem['lookedBack'];
    const lookFor = context.partial && typeof proposal.lookFor === 'string' ? proposal.lookFor.trim() : '';
    if (lookFor !== '') {
      const further = await this.requestOf({ ...item, lookFor });
      lookedBack = 'NOTHING_MORE';
      if (showsMore(further.request, context)) {
        const again = await ask(false, further.request).catch(() => null);
        if (again !== null && Array.isArray(again.units) && numbered(again)) { proposal = again; ({ request: context, heads } = further); lookedBack = 'READ_AGAIN'; }
      }
    }
    const durationMs = Date.now() - started;
    return {
      by: binding,
      anchors: sources.map((source) => anchorsOf(proposal, source.speaker, source.text)),
      finish: async (item) => {
        const request: InterpretationRequest = { ...context,
          units: item.sequence.map((cu, index) => ({ ref: `U${index + 1}`, cuId: cu.cuId, speaker: cu.sourceRole, text: cu.committedText, hearingDoubtful: false })) };
        if (request.units.length !== proposal.units.length || request.units.some((unit, index) => unit.speaker !== proposal.units[index].speaker)) return null;
        const validated = validateInterpretation(interpretationOf(proposal), request);
        if (validated.outcome === 'REJECTED') return null;
        return { item: { request, validated, binding, durationMs, reasked, ...(lookedBack ? { lookedBack } : {}), headRevisionIds: heads }, updates: readUpdates(proposal, request) };
      },
    };
  }

  /** What the person put right or said is over in what is stored, applied at once (0298). A content-free code. */
  async applyUpdates(userId: string, turnId: string, updates: ReadUpdates): Promise<string> {
    return this.serviceApi.rpc<string>('server_apply_read_updates_v1', { p_user_id: userId, p_turn_id: turnId, p_updates: updates });
  }

  /** What ANDEEL began with right before the item (0309). A read that does not land shows none, never an error of the item. */
  private async begunWith(input: { readonly userId: string; readonly sourceTurnId: string }): Promise<string[]> {
    try {
      const words = await this.serviceApi.rpc<unknown>('server_openings_before_v1', { p_user_id: input.userId, p_turn_id: input.sourceTurnId });
      return Array.isArray(words) ? words.filter((word): word is string => typeof word === 'string' && word !== '') : [];
    } catch {
      return [];
    }
  }

  /** The one request of an item, and the ledger head of each topic it shows. */
  private async requestOf(input: InterpretationContextInput & { readonly supplied?: boolean; readonly lookFor?: string }): Promise<{ request: InterpretationRequest; heads: Map<string, string | null> }> {
    const text = input.sequence.filter((cu) => cu.sourceRole === 'USER').map((cu) => cu.committedText).join('\n');
    const about = { userId: input.userId, sessionId: input.sessionId, sourceTurnId: input.sourceTurnId, text };
    // The search first: what it finds decides which earlier words and which topics are read.
    const search = await this.findTopics(about);
    if (input.lookFor !== undefined) {
      // What Luna asked for comes first; what the message itself found stays.
      const asked = await this.findTopics({ ...about, text: input.lookFor });
      for (const [threadId, stages] of search.found) asked.found.set(threadId, new Set([...(asked.found.get(threadId) ?? []), ...stages]));
      search.found = asked.found;
    }
    const [earlier, liveSubjects, hearingDoubtfulCuIds, pendingCorrection, begunWith] = await Promise.all([this.earlier({ ...about, supplied: input.supplied, lookFor: input.lookFor }),
      this.liveHints(input), this.doubtfullyHeard(input), this.openCorrection(input.userId, input.sessionId), this.begunWith(input)]);
    const shown = { sequence: input.sequence, priorContext: input.priorContext, focusAttentionHistory: input.focusAttentionHistory,
      focusThreadBindings: input.focusThreadBindings, liveSubjects, hearingDoubtfulCuIds, earlier, pendingCorrection, ...(begunWith.length > 0 ? { begunWith } : {}),
      ...(input.lookFor === undefined ? {} : { lookFor: input.lookFor }) };
    const plan = planConversation({ ...shown, foundThreads: [...search.found.keys()] });
    const { topics, heads, cosineByThread } = await this.worldTopics({ ...about, search, needed: [...plan.neededThreads] });
    const request = buildInterpretationRequest({ ...shown, plan, worldTopics: topics,
      // v6 (the duplicate guard): nearness by meaning where vectors exist. No read of the pairs the person kept apart exists
      // per item (their PERSON SPLIT / NOT_RELATED revisions are read only by the stewardship world read of an ENDED
      // episode), so none are supplied here; the guard skips such a pair whenever they are (contract §7 amendment 6 record).
      topicNearness: { cosineByThread },
    });
    return { request, heads };
  }

  /**
   * ISR-01 Stage 3 (§2.6): the change of topics still waiting for the person's yes or no in this conversation - shown to the
   * interpretation so that their words can settle it, whether or not ANDEEL has asked yet (Stage 6A). One read; a read that
   * does not land (or a LEGACY STEWARDSHIP person: the database answers nothing) shows none.
   */
  private async openCorrection(userId: string, sessionId: string): Promise<{ pendingId: string; kind: 'SAME_AS' | 'NOT_A_TOPIC' | 'NOT_PART_OF' | 'BELONGS_TO' | 'SEPARATE'; threadIds: string[];
    asks?: PendingCorrectionAsk[] } | null> {
    try {
      const row = first(await this.serviceApi.rpc<{ pending_id: string; correction_kind: string; thread_ids: string[] | null; asked: boolean;
        subject_cu_ids?: string[] | null; proposed_name?: string | null }[]>('server_read_pending_correction_v1', { p_user_id: userId, p_session_id: sessionId }));
      if (row === undefined || !PENDING_KINDS.includes(row.correction_kind as never)) return null;
      return { pendingId: row.pending_id, kind: row.correction_kind as 'SAME_AS', threadIds: Array.isArray(row.thread_ids) ? row.thread_ids : [],
        ...(row.correction_kind === 'SEPARATE' ? { asks: separationAsks(row) } : {}) };
    } catch {
      return null;
    }
  }

  /**
   * ISR-01 Stage 3 (§2.6), ACTIVE, after the commit: the person's natural correction and their answer to the open
   * confirmation, routed (knowledge-corrections/natural-correction.router.ts). CALL_IT is the person's alias; an explicit
   * BELONGS_TO / NOT_PART_OF of this item's units is the person's act at once (anchored in the Session at their unit);
   * every other correction waits as a pending correction for one confirmation. Each step is its own call: a refusal costs
   * itself only. Answers content-free codes (never fails the analysis it follows).
   */
  async routeCorrection(input: { userId: string; sessionId: string; item: InterpretedItem }): Promise<string[]> {
    const codes: string[] = [];
    const { request, validated } = input.item;
    const step = async (name: string, body: Record<string, unknown>): Promise<Record<string, unknown> | undefined> => {
      try {
        return first(await this.serviceApi.rpc<Record<string, unknown>[]>(name, body));
      } catch {
        codes.push('CORRECTION_NOT_RECORDED');
        return undefined;
      }
    };
    // 1. The answer to the open question (the person's next unit confirms, declines, or goes on: it expires).
    const firstPersonCuId = request.units.find((unit) => unit.speaker === 'USER')?.cuId ?? null;
    const answer = routeCorrectionAnswer(request.pendingCorrection?.pendingId ?? null, validated.correctionAnswer, firstPersonCuId);
    if (answer !== null) {
      // v5 (amendment 4): a confirmed separation may carry what the answer made clear (the units, the person's own name).
      const resolved = await step('server_resolve_pending_correction_v1', {
        p_user_id: input.userId, p_pending_id: answer.pendingId, p_resolution: answer.resolution, p_resolving_cu_id: answer.cuId, p_completion: answer.completion,
      });
      if (resolved && typeof resolved.outcome === 'string') codes.push(`CORRECTION_ANSWER_${resolved.outcome}`);
    }
    // 2. A new correction.
    const route = routeTopicCorrection(input.sessionId, validated.topicCorrection);
    if (route.route === 'NONE') {
      if (route.reason === 'TENTATIVE_ALIAS') codes.push('CORRECTION_TENTATIVE_ALIAS_DROPPED');
      return codes;
    }
    // Stage 6A (0303): the change is on record under its own id, with the words that asked for it, before it is carried out; what
    // became of it is read from the act, the confirmation or the alias, so the next reply knows it and an interrupted one is not done.
    const opened = async (id: string, kind: string, threadIds: readonly string[], sourceCuId: string, alias: string | null): Promise<string> => {
      try {
        return String(await this.serviceApi.rpc<string>('server_open_topic_change_v1', { p_user_id: input.userId, p_alias: alias, p_change: { id, sessionId: input.sessionId, sourceCuId, kind, threadIds } }));
      } catch {
        codes.push('CORRECTION_NOT_RECORDED');
        return 'UNAVAILABLE';
      }
    };
    const kind = validated.topicCorrection?.kind ?? '';
    if (route.route === 'ALIAS') {
      codes.push(`CORRECTION_ALIAS_${await opened(route.changeId, kind, [route.threadId], route.sourceCuId, route.alias)}`);
      return codes;
    }
    await opened(route.route === 'PENDING' ? route.pendingId : route.actId, kind, threadsOf(route.act), route.sourceCuId, null);
    if (route.route === 'PENDING') {
      const proposed = await step('server_propose_pending_correction_v1', { p_user_id: input.userId, p_proposal: {
        pendingId: route.pendingId, sessionId: input.sessionId, sourceCuId: route.sourceCuId, correctionKind: route.kind, certainty: route.certainty,
        act: pendingActJson(route.act),
        // v5 (amendment 4): a separation's grounded name, held only while it is open (0282 nulls it when it closes).
        ...(route.proposedName ? { proposedName: route.proposedName.name, nameSource: route.proposedName.nameSource } : {}) } });
      if (proposed && typeof proposed.outcome === 'string') codes.push(`CORRECTION_PENDING_${proposed.outcome}`);
      return codes;
    }
    // APPLY: the person's act now, the basis read now (the item's own revisions may have moved a head).
    const threads = threadsOf(route.act);
    let basis: Record<string, string | null> = {};
    if (threads.length > 0) {
      try {
        const heads = await this.serviceApi.rpc<{ thread_id: string; head_revision_id: string | null }[]>('server_read_understanding_heads_v1', { p_user_id: input.userId, p_thread_ids: threads });
        basis = Object.fromEntries((Array.isArray(heads) ? heads : []).map((head) => [head.thread_id, head.head_revision_id ?? null]));
      } catch {
        codes.push('CORRECTION_NOT_RECORDED');
        return codes;
      }
      if (threads.some((thread) => !(thread in basis))) { codes.push('CORRECTION_NOT_ACTIVE'); return codes; }
    }
    const applied = await step('server_record_understanding_act_v1', { p_user_id: input.userId,
      p_act: personAct(route.actId, route.act, basis, 'PERSON_NATURAL_CORRECTION', { sessionId: input.sessionId, sourceCuId: route.sourceCuId }) });
    const answerOfAct = answerOf(applied as ActAnswerRow | undefined);
    if (answerOfAct !== null) codes.push(`CORRECTION_APPLY_${typeof answerOfAct === 'string' ? answerOfAct : answerOfAct.outcome}`);
    return codes;
  }

  /**
   * CA-07: the cognitive outcome of one analysed item, as ONE content-free decision record (kind ANALYSIS_OUTCOME; the
   * outcome is its reason code; its first subject is the item's source turn). Never fails the analysis it describes.
   */
  async recordOutcome(input: { userId: string; sessionId: string; sourceTurnId: string; mode: ActivationMode; outcome: CognitiveOutcome;
    item?: InterpretedItem | null }): Promise<void> {
    const decision: CognitiveDecision = {
      responsibility: 'INTERPRETATION', mode: input.mode, decisionKind: 'ANALYSIS_OUTCOME', outcome: decisionOfOutcome(input.outcome), reasonCode: input.outcome,
      subjectIds: [input.sourceTurnId], sessionId: input.sessionId,
      ...(input.item ? provenanceOf(input.item) : {}),
    };
    await Promise.all([decision, ...topicsShown(input)].map((one) => this.gate.recordDecision(input.userId, one).catch(() => undefined)));
  }

  /** SHADOW: what the interpretation WOULD have decided beside what the present path decided, as counts in a code. */
  async recordShadow(input: { userId: string; sessionId: string; sourceTurnId: string; reasonCode: string; item?: InterpretedItem | null;
    outcome?: DecisionOutcome }): Promise<void> {
    if (!CODE.test(input.reasonCode)) return;
    const decision: CognitiveDecision = {
      responsibility: 'INTERPRETATION', mode: 'SHADOW', decisionKind: 'INTERPRETATION_SHADOW', outcome: input.outcome ?? 'SHADOW_ONLY', reasonCode: input.reasonCode,
      subjectIds: [input.sourceTurnId], sessionId: input.sessionId,
      ...(input.item ? provenanceOf(input.item) : {}),
    };
    await this.gate.recordDecision(input.userId, decision).catch(() => undefined);
  }

  /**
   * ACTIVE, after the commit: every name, gist and relation the interpretation understood becomes a revision resting on an
   * evidence item whose references carry their owners (CA-01, CA-06). Each is its own proposal: one that the database
   * refuses (ownership, consent, the bar, a stale basis) costs itself only (CA-07). Answers how many were applied and the
   * refusal codes of the others.
   */
  async recordKnowledge(input: { userId: string; sessionId: string; item: InterpretedItem; knowledge: readonly InterpretationKnowledge[];
    /** A unit of THIS item attributed to the topic: the revision's source and anchor. */
    sourceCuIdOf: (threadId: string) => string | null;
    /** Topics this item established: their first name is the frozen chain's own name record (0210, first wins). */
    established: ReadonlySet<string> }): Promise<{ applied: number; refused: string[] }> {
    let applied = 0;
    const refused: string[] = [];
    const heads = new Map(input.item.headRevisionIds);
    const provenance = { promptVersion: input.item.binding.promptVersion, model: input.item.binding.providerModel, reasoningEffort: input.item.binding.reasoningEffort };
    // An earlier unit is attributed only when it belongs to NO topic now (0274's read; unavailable: nothing is attributed).
    const offeredUnits = input.knowledge.flatMap((entry) => (entry.kind === 'ATTRIBUTION' ? [entry.cuId] : []));
    const unattributed = offeredUnits.length === 0 ? new Set<string>() : await this.unattributedUnits(input.userId, offeredUnits);
    for (const entry of input.knowledge) {
      if (entry.kind === 'ATTRIBUTION') {
        if (!unattributed.has(entry.cuId)) continue;
        const references = referencesOf(entry.evidenceRefs);
        // The revision is made AT this item (its source unit, the conversation's committed head): never at the earlier unit.
        const sourceCuId = input.sourceCuIdOf(entry.threadId);
        if (references.length === 0 || sourceCuId === null) { refused.push('KNOWLEDGE_WITHOUT_EVIDENCE'); continue; }
        try {
          const itemId = randomUUID();
          const revisionId = randomUUID();
          const answer = first(await this.serviceApi.rpc<{ outcome: string; reason_code: string | null }[]>('server_record_grounded_revision_v1', {
            p_user_id: input.userId,
            p_item: { itemId, responsibility: 'INTERPRETATION', itemClass: 'KNOWLEDGE', itemKind: 'UNIT_ATTRIBUTION', subjectId: entry.threadId,
              sessionId: input.sessionId, sourceCuId, promptVersion: provenance.promptVersion, references },
            p_statement: null,
            p_revision: { revisionId, kind: 'REATTRIBUTION', author: 'INTERPRETATION', reasonCode: 'EVIDENCE_OF_TOPIC', threadId: entry.threadId,
              subjectCuId: entry.cuId, basisRevisionId: heads.get(entry.threadId) ?? null, evidenceItemId: itemId, sessionId: input.sessionId,
              sourceCuId, ...provenance },
          }));
          if (answer?.outcome !== 'APPLIED') { refused.push(codeOf(answer?.reason_code ?? answer?.outcome, 'REVISION_NOT_APPLIED')); continue; }
          heads.set(entry.threadId, revisionId);
          applied += 1;
        } catch {
          refused.push('KNOWLEDGE_WRITE_UNAVAILABLE');
        }
        continue;
      }
      const fresh = input.established.has(entry.threadId);
      // A newly established topic's first name and relations are written by the frozen chain's name writer with the
      // commit; the ledger records a NAME / RELATION only when an existing topic's understanding changes.
      if (fresh && entry.kind !== 'GIST') continue;
      const references = referencesOf(entry.evidenceRefs);
      const sourceCuId = input.sourceCuIdOf(entry.threadId);
      if (references.length === 0 || sourceCuId === null) { refused.push('KNOWLEDGE_WITHOUT_EVIDENCE'); continue; }
      const body: Record<string, unknown> = entry.kind === 'NAME' ? { nameText: entry.text }
        : entry.kind === 'RELATION' ? { relatedThreadId: entry.relatedThreadId, relation: entry.relation } : {};
      try {
        // ISR-01 Stage 2 corrective (9.4): the evidence item, the gist's statement and the revision are ONE grounded
        // revision, written by ONE call in ONE transaction (0272). A refusal of any of the three leaves none of them:
        // no item without its revision, no statement nothing points at.
        const itemId = randomUUID();
        const revisionId = randomUUID();
        const answer = first(await this.serviceApi.rpc<{ outcome: string; reason_code: string | null }[]>('server_record_grounded_revision_v1', {
          p_user_id: input.userId,
          p_item: { itemId, responsibility: 'INTERPRETATION', itemClass: 'KNOWLEDGE', itemKind: `TOPIC_${entry.kind}`, subjectId: entry.threadId,
            sessionId: input.sessionId, sourceCuId, promptVersion: provenance.promptVersion, references },
          p_statement: entry.kind === 'GIST' ? entry.text : null,
          p_revision: { revisionId, kind: entry.kind, author: 'INTERPRETATION', reasonCode: 'INTERPRETED', threadId: entry.threadId, ...body,
            basisRevisionId: heads.get(entry.threadId) ?? null, evidenceItemId: itemId, sessionId: input.sessionId, sourceCuId, ...provenance },
        }));
        if (answer?.outcome !== 'APPLIED') { refused.push(codeOf(answer?.reason_code ?? answer?.outcome, 'REVISION_NOT_APPLIED')); continue; }
        heads.set(entry.threadId, revisionId);
        applied += 1;
      } catch {
        refused.push('KNOWLEDGE_WRITE_UNAVAILABLE');
      }
    }
    return { applied, refused };
  }

  /** The units, of those given, that belong to no topic in the person's CURRENT understanding (0274). Fail-closed: none. */
  private async unattributedUnits(userId: string, cuIds: readonly string[]): Promise<Set<string>> {
    try {
      const rows = await this.serviceApi.rpc<{ cu_id: string; thread_id: string | null }[]>('server_read_unit_attribution_v1', {
        p_user_id: userId, p_unit_ids: [...new Set(cuIds)],
      });
      return new Set((Array.isArray(rows) ? rows : []).filter((row) => row.thread_id === null).map((row) => row.cu_id));
    } catch {
      return new Set();
    }
  }

  /**
   * A provider failure of an ACTIVE person's interpretation: recorded as failed and owed, and counted by the database's
   * automatic-hold rule (0241: repeated failure puts the responsibility in HELD; a consent refusal never counts, 0260).
   */
  async recordFailure(input: { userId: string; sessionId: string; sourceTurnId: string; reasonCode: string }, cause?: unknown): Promise<void> {
    if (!CODE.test(input.reasonCode)) return;
    await this.gate.recordFailure(input.userId, { responsibility: 'INTERPRETATION', mode: 'ACTIVE', decisionKind: 'INTERPRETATION', reasonCode: input.reasonCode,
      subjectIds: [input.sourceTurnId], sessionId: input.sessionId }, cause).catch(() => undefined);
  }
}

/**
 * QAN-BL-INTEL-38: which topics Luna was shown with the item, those marked as possibly the same first; identifiers and the two counts only. The record
 * holds 64 identifiers, the turn among them, so the count says when more were shown.
 */
function topicsShown(input: { sessionId: string; sourceTurnId: string; mode: ActivationMode; item?: InterpretedItem | null }): CognitiveDecision[] {
  const topics = input.item?.request.topics ?? [];
  if (topics.length === 0) return [];
  const marked = topics.filter((topic) => topic.possiblySame);
  return [{
    responsibility: 'INTERPRETATION', mode: input.mode, decisionKind: 'TOPICS_SHOWN', outcome: 'NO_CHANGE', reasonCode: `SHOWN_${topics.length}_MARKED_${marked.length}`,
    subjectIds: [input.sourceTurnId, ...[...marked, ...topics.filter((topic) => !topic.possiblySame)].map((topic) => topic.threadId)].slice(0, 64), sessionId: input.sessionId,
  }];
}

function provenanceOf(item: InterpretedItem): Pick<CognitiveDecision, 'promptVersion' | 'model' | 'reasoningEffort' | 'durationMs'> {
  const effort = item.binding.reasoningEffort as CognitiveDecision['reasoningEffort'];
  return { promptVersion: item.binding.promptVersion, model: item.binding.providerModel, reasoningEffort: effort, durationMs: item.durationMs };
}

/**
 * The references of an evidence item: the whole unit (the support is its meaning), with its owner. CONFIRMED needs a
 * route and the earlier reference it confirms (0238); an interpretation names neither, so the person's own words are
 * recorded as what they are at that unit - STATED - and nothing is promoted (CA-06 "reuse does not promote").
 */
function referencesOf(refs: readonly ValidatedEvidenceRef[]): { cuId: string; owner: EvidenceOwner }[] {
  const seen = new Set<string>();
  const out: { cuId: string; owner: EvidenceOwner }[] = [];
  for (const ref of refs) {
    if (seen.has(ref.cuId)) continue;
    seen.add(ref.cuId);
    out.push({ cuId: ref.cuId, owner: ref.owner === 'CONFIRMED' ? 'STATED' : ref.owner });
  }
  return out;
}

function first<T>(rows: T[] | T | null | undefined): T | undefined {
  return Array.isArray(rows) ? rows[0] : rows ?? undefined;
}

function codeOf(value: unknown, fallback: string): string {
  return typeof value === 'string' && CODE.test(value) ? value : fallback;
}
