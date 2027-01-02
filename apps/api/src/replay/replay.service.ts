import { BadRequestException, Injectable, ServiceUnavailableException } from '@nestjs/common';
import type { DisclosedReading, DisclosedThreadName, HistoricalSemanticDepth, ThreadNameSource } from '@andeel/runtime';
import { DataApiError, readDataApiUpstreamIdentity } from '../conversation/supabase-data-api.service';
import { discloseAnalyticalRungs, isHistoricalSemanticDepth } from '../historical-projection/historical-disclosure';
import { mapHistoricalAnalyticalFamilies, mapThreadRelations } from '../historical-projection/historical-projection-mapper';
import { ReplayRepository, type ReplayRow } from './replay.repository';
import type {
  ReplayAnalysisState, ReplayCapabilityView, ReplayCoverageClass, ReplayLifecycle, ReplayMoment,
  ReplayMomentAnalysisView, ReplayMomentsView, ReplayNotViewableClass, ReplayOpenRefusal, ReplayOpenView, ReplayPartEnds, ReplayReading,
  ReplaySummary, ReplayVersionView, ReplayVideoAvailabilityView, ReplayVideoDestination, ReplayVideoPackageView, ReplayVideoPublishView,
  ReplayVideoPublishState, ReplayVideoUnpublishView, ReplayView,
} from './replay.types';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu;
/** The one canonical Hypothesis scope a Reading reaches a Personal Replay with (`'CONVERSATION_SESSION:' || session_id`). */
const CANONICAL_READING_SCOPE = /^CONVERSATION_SESSION:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/u;
/** Its class: all of the scope the Replay wire carries (F-2). */
const REPLAY_READING_SCOPE_CLASS = 'CONVERSATION_SESSION';
/** An instant exactly as the database returns it (ISO 8601 with an offset), never a free-form date. */
const INSTANT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?(?:Z|[+-]\d{2}:\d{2})$/u;
/** The largest Session Position / ordinal / revision the database's integer columns can hold. */
const INT4_MAX = 2147483647;
/** The bound migration 0169 applies to one conversation's Replays. */
export const REPLAY_CONVERSATION_LIST_LIMIT = 100;

const LIFECYCLES: readonly ReplayLifecycle[] = ['DRAFT', 'PREVIEW_READY', 'FINALIZED'];
const COVERAGE: readonly ReplayCoverageClass[] = ['FULL_SOURCE', 'SELECTED_EXCERPT', 'HIGHLIGHT_SELECTION'];
const NOT_VIEWABLE: readonly ReplayNotViewableClass[] = ['VERSION_SUPERSEDED', 'SOURCE_STATE_CONTRADICTORY', 'SOURCE_NOT_CURRENTLY_AVAILABLE', 'ANALYTICAL_EVIDENCE_INCOMPLETE'];
/** REPLAY-RECOVERY-01 (0209 section 5): the words the one open act can answer, and its request and answer shapes. */
const OPEN_REFUSALS: readonly ReplayOpenRefusal[] = ['NOT_AVAILABLE_NOW', 'UNAVAILABLE', 'RECORDING_UNAVAILABLE', 'CHANGED', 'SOURCE_CHANGED',
  'COMMAND_CONFLICT'];
const OPEN_BODY_KEYS = ['commandId', 'sessionId', 'callId', 'parts'];
const PART_KEYS = ['firstTurnId', 'lastTurnId'];
/** The bound 0342 applies to one selection's parts. */
const MAX_PARTS = 100;
const OPEN_KEYS = ['outcome', 'replay_id', 'replay_version_id', 'moment_count', 'coverage_class'];
const ANALYSIS_STATES: readonly ReplayAnalysisState[] = ['OWN', 'HELD', 'ABSENT'];

/** S8B-07 CP2-B G-1: the three frozen I-06C destinations, and the words each of the creator's acts can answer (0207 10b). */
const VIDEO_DESTINATIONS: readonly ReplayVideoDestination[] = ['DOWNLOAD', 'SHARE_EXTERNALLY', 'PUBLISH_TO_PUBLIC_WORLD'];
const VIDEO_PACKAGE_REFUSALS = ['NOT_AVAILABLE_NOW', 'SOURCE_CHANGED', 'COMMAND_CONFLICT'] as const;
const VIDEO_PUBLICATION_REFUSALS = ['NOT_AVAILABLE_NOW', 'SOURCE_CHANGED', 'COMMAND_CONFLICT', 'VIDEO_NOT_ATTACHED'] as const;
const VIDEO_WITHDRAWAL_REFUSALS = ['NOT_AVAILABLE_NOW', 'COMMAND_CONFLICT'] as const;
const VIDEO_AVAILABILITY_KEYS = ['create_available', 'share_available', 'publish_state'];
const VIDEO_PUBLICATION_STATES: readonly ReplayVideoPublishState[] = ['AVAILABLE', 'PUBLIC_PUBLICATION_NOT_OPEN', 'NOT_AVAILABLE'];
const VIDEO_PACKAGE_KEYS = ['outcome', 'package_id', 'destination_action'];
const VIDEO_PUBLICATION_KEYS = ['outcome', 'package_id'];

const SUMMARY_KEYS = ['replay_id', 'replay_lifecycle', 'created_at', 'current_replay_version_id', 'current_version_finalized'];
const REPLAY_KEYS = ['replay_id', 'replay_lifecycle', 'created_at', 'draft_revision', 'draft_coverage_class', 'draft_selected_item_count',
  'draft_first_tc', 'draft_last_tc', 'draft_source_state', 'draft_updated_at', 'current_replay_version_id', 'current_replay_version_revision',
  'current_version_finalized'];
const POLICY_COLUMNS = {
  originalMedium: 'original_medium_policy', sourceText: 'source_text_policy', semanticCut: 'semantic_cut_policy',
  temporalDiscontinuity: 'temporal_discontinuity_policy', timingIntegrity: 'timing_integrity_policy',
  analyticalProjection: 'analytical_projection_policy', cameraEmphasis: 'camera_emphasis_policy', motion: 'motion_policy',
  captionProvenance: 'caption_provenance_policy', accessibilityParity: 'accessibility_parity_policy',
  reducedMotionParity: 'reduced_motion_parity_policy', editorialAnnotation: 'editorial_annotation_policy',
} as const;
// S8B-07 CP1-A (Product Owner S-2 option (a), 2026-11-05): a version's render contract is decoded only as one of the two
// approved contracts, value for value: V1 exactly as 0102's CHECKs, V2 exactly as 0195's (D-04). Any other schema, medium
// or policy is refused whole. The wire is unchanged: the same keys and the same view.
const SHARED_RENDER_POLICIES = {
  originalMedium: 'PRESERVE_ORIGINAL_MEDIUM_ONLY', semanticCut: 'WHOLE_ITEM_ONLY_PROVEN_SAFE',
  temporalDiscontinuity: 'PERCEPTIBLE_DISCONTINUITY_REQUIRED', analyticalProjection: 'BOUND_HISTORICAL_PROJECTION_DIGEST',
  cameraEmphasis: 'EMPHASIS_WITHOUT_MEANING_CREATION', motion: 'EXPLANATORY_MOTION_ONLY', captionProvenance: 'DERIVED_CAPTION_DISTINCT_FROM_SOURCE',
  accessibilityParity: 'EQUIVALENT_TRUTH_REQUIRED', reducedMotionParity: 'EQUIVALENT_TRUTH_REQUIRED', editorialAnnotation: 'NO_EDITORIAL_ANNOTATION',
} as const;
const RENDER_CONTRACTS: Readonly<Record<string, { sourceMediumClass: string; policies: Record<keyof typeof POLICY_COLUMNS, string> }>> = {
  QANDEEL_REPLAY_RENDER_CONTRACT_V1: { sourceMediumClass: 'ORIGINAL_TEXT_ONLY', policies: {
    ...SHARED_RENDER_POLICIES, sourceText: 'EXACT_SOURCE_TEXT', timingIntegrity: 'PRESENTATION_PACING_DECLARED' } },
  QANDEEL_REPLAY_RENDER_CONTRACT_V2: { sourceMediumClass: 'ORIGINAL_MEDIA_PRESERVED', policies: {
    ...SHARED_RENDER_POLICIES, sourceText: 'EXACT_SOURCE_TEXT_AUDIO_TRANSCRIPT_DERIVED', timingIntegrity: 'ORIGINAL_SOURCE_CLOCK_WITH_DECLARED_TEXT_PACING' } },
};
const isApprovedRenderContract = (row: ReplayRow): row is ReplayRow & { readonly render_contract_schema: string; readonly source_medium_class: string } => {
  const contract = typeof row.render_contract_schema === 'string' && Object.prototype.hasOwnProperty.call(RENDER_CONTRACTS, row.render_contract_schema)
    ? RENDER_CONTRACTS[row.render_contract_schema] : undefined;
  return contract !== undefined && row.source_medium_class === contract.sourceMediumClass
    && Object.entries(POLICY_COLUMNS).every(([key, column]) => row[column] === contract.policies[key as keyof typeof POLICY_COLUMNS]);
};
const VERSION_KEYS = ['replay_id', 'replay_version_id', 'replay_version_revision', 'version_created_at', 'is_current', 'finalized', 'coverage_class',
  'moment_count', 'temporal_discontinuity_count', 'first_tc', 'last_tc', 'render_contract_revision', 'render_contract_schema', 'source_medium_class',
  ...Object.values(POLICY_COLUMNS), 'source_layer', 'analytical_layer', 'viewing_state', 'not_viewable_class'];
const MOMENT_KEYS = ['selected_ordinal', 'tc', 'source_role', 'original_medium', 'omitted_before', 'source_text', 'analysis_state', 'analysis_tc',
  'voice_unavailable'];
// MAP-RECOVERY-01 FIX-2 (0211): the moment's topic relations as known at its TC, among its own Threads only.
const ANALYSIS_KEYS = ['outcome', 'selected_ordinal', 'tc', 'analysis', 'thread_names', 'thread_relations'];
/** REPLAY-DIST-01 M-3: one name per Thread of the moment, a closed pair; an alias is at most 60 characters, a wording 80. */
const THREAD_NAME_ENTRY_KEYS = ['threadId', 'name'];
const THREAD_NAME_KEYS = ['text', 'source'];
// INTEL-RECOVERY-01 (C1, 0210): ANDEEL's own name for a topic, known from the position the topic was established at.
const THREAD_NAME_SOURCES: readonly ThreadNameSource[] = ['USER_ALIAS', 'QANDEEL_NAME', 'GROUNDING_WORDING', 'NONE'];
const THREAD_NAME_MAX = 80;

const invalid = (): never => { throw new BadRequestException({ outcome: 'INVALID_REQUEST' }); };
const unavailable = (): never => { throw new ServiceUnavailableException({ outcome: 'UNAVAILABLE' }); };
const isUuid = (value: unknown): value is string => typeof value === 'string' && UUID.test(value);
const isInstant = (value: unknown): value is string => typeof value === 'string' && INSTANT.test(value) && Number.isFinite(Date.parse(value));
const isCount = (value: unknown): value is number => typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
const isPosition = (value: unknown): value is number => isCount(value) && value >= 1 && value <= INT4_MAX;
/**
 * REPLAY-RECOVERY-01 (0209): a first / last Session Position pair - both positions in order, or both null (a source-first
 * selection none of whose messages has an analytical position yet). Anything else is a contradiction.
 */
const isPositionRange = (first: unknown, last: unknown): boolean =>
  (first === null && last === null) || (isPosition(first) && isPosition(last) && last >= first);
const isOneOf = <T extends string>(value: unknown, allowed: readonly T[]): value is T => typeof value === 'string' && (allowed as readonly string[]).includes(value);
const isRow = (row: unknown, keys: readonly string[]): row is ReplayRow => {
  if (!row || typeof row !== 'object' || Array.isArray(row)) return false;
  const actual = Object.keys(row);
  return actual.length === keys.length && keys.every((key) => actual.includes(key));
};
/** Every column but `outcome` is null: the shape of a bounded refusal. */
const isRefusalRow = (row: ReplayRow): boolean => Object.entries(row).every(([key, value]) => key === 'outcome' || value === null);
const lower = (value: string): string => value.toLowerCase();

/** The request body as an object of exactly these keys; anything else is the client's own error. */
function bodyOf(body: unknown, keys: readonly string[]): Record<string, unknown> {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return invalid();
  const value = body as Record<string, unknown>;
  const actual = Object.keys(value);
  if (actual.length !== keys.length || !keys.every((key) => actual.includes(key))) return invalid();
  if (!isUuid(value.commandId)) return invalid();
  return value;
}
/**
 * REPLAY-RECOVERY-01: the open request - its command and conversation, and optionally one call and / or its parts (R3 WP6),
 * each by both its ends. An absent optional key and an explicit null are the same answer; one end alone is the client's error.
 */
function openBodyOf(body: unknown): { readonly commandId: string; readonly sessionId: string; readonly callId: string | null;
  readonly parts: readonly ReplayPartEnds[] | null } {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return invalid();
  const value = body as Record<string, unknown>;
  if (Object.keys(value).some((key) => !OPEN_BODY_KEYS.includes(key)) || !isUuid(value.commandId) || !isUuid(value.sessionId)) return invalid();
  const callId = value.callId === undefined || value.callId === null ? null : isUuid(value.callId) ? lower(value.callId) : invalid();
  const named = value.parts === undefined ? null : value.parts;
  if (named === null) return { commandId: value.commandId, sessionId: value.sessionId, callId, parts: null };
  if (!Array.isArray(named) || named.length < 1 || named.length > MAX_PARTS) return invalid();
  const parts = named.map((part: unknown): ReplayPartEnds => {
    if (!isRow(part, PART_KEYS) || !isUuid(part.firstTurnId) || !isUuid(part.lastTurnId)) return invalid();
    return { firstTurnId: lower(part.firstTurnId), lastTurnId: lower(part.lastTurnId) };
  });
  return { commandId: value.commandId, sessionId: value.sessionId, callId, parts };
}
function ordinalOf(raw: string): number | null {
  if (!/^[0-9]{1,10}$/u.test(raw)) return null;
  const value = Number(raw);
  return isPosition(value) ? value : null;
}
function depthOf(raw: string | undefined): HistoricalSemanticDepth {
  if (raw === undefined) return 'WORLD';
  return isHistoricalSemanticDepth(raw) ? raw : invalid();
}
/** Exactly one row of exactly these columns, or nothing at all. */
function oneRow(rows: unknown, keys: readonly string[]): ReplayRow {
  const row = Array.isArray(rows) && rows.length === 1 ? rows[0] : undefined;
  return isRow(row, keys) ? row : unavailable();
}
/** A command answer: the success shape, or exactly one of the command's refusal words with every other column null. */
function commandOf<V, R extends string>(row: ReplayRow, success: string, refusals: readonly R[], decode: () => V | null): V | { readonly outcome: R } {
  if (row.outcome === success) return decode() ?? unavailable();
  if (isOneOf(row.outcome, refusals) && isRefusalRow(row)) return { outcome: row.outcome };
  return unavailable();
}

/**
 * S7-04 (G-1): 0169's list wrapper answers `current_version_finalized` with an EXISTS over the current version's
 * finalization, which is never null: a Replay with no version yet (a fresh draft) reads exactly `false` there. That one
 * answer is decoded as "no version" and leaves as null, the wire's shape since S7-01; a finalized nothing (`true`) or
 * anything else beside a null version is a contradiction, refused as before.
 */
function summaryOf(row: unknown): ReplaySummary {
  if (!isRow(row, SUMMARY_KEYS) || !isUuid(row.replay_id) || !isOneOf(row.replay_lifecycle, LIFECYCLES) || !isInstant(row.created_at)) return unavailable();
  const versionId = row.current_replay_version_id;
  const finalized = versionId === null && row.current_version_finalized === false ? null : row.current_version_finalized;
  if (versionId === null ? row.current_version_finalized !== false : !isUuid(versionId) || typeof finalized !== 'boolean') return unavailable();
  return { replayId: lower(row.replay_id), lifecycle: row.replay_lifecycle, createdAt: row.created_at,
    currentVersionId: versionId === null ? null : lower(versionId as string), currentVersionFinalized: finalized as boolean | null };
}

/**
 * REPLAY-DIST-01 M-3 (0208): the names the database resolved at the moment's TC, one per Thread of the analysis, in the
 * analysis's own order - exactly the same Thread set, each a closed pair (text exactly when the source is not NONE, never
 * blank, never longer than the stored bound). Anything else is transport corruption: the whole moment is UNAVAILABLE,
 * never a moment shown with a guessed, missing or present-day name.
 */
function threadNamesOf(raw: unknown, threadIds: readonly string[]): ReadonlyMap<string, DisclosedThreadName> {
  if (!Array.isArray(raw) || raw.length !== threadIds.length) return unavailable();
  const names = new Map<string, DisclosedThreadName>();
  raw.forEach((entry: unknown, index) => {
    if (!isRow(entry, THREAD_NAME_ENTRY_KEYS) || !isUuid(entry.threadId) || lower(entry.threadId) !== lower(threadIds[index])) return unavailable();
    const name = entry.name;
    if (!isRow(name, THREAD_NAME_KEYS) || !isOneOf(name.source, THREAD_NAME_SOURCES)) return unavailable();
    const text = name.text;
    if (name.source === 'NONE' ? text !== null
      : typeof text !== 'string' || text.trim().length === 0 || text.length > THREAD_NAME_MAX) return unavailable();
    names.set(lower(entry.threadId), { text: text as string | null, source: name.source });
  });
  return names.size === threadIds.length ? names : unavailable();
}

/**
 * REPLAY-RECOVERY-01 (0209 section 6): each moment with its analytical state, decoded as a closed law. OWN shows its own
 * sealed analysis, so its analysis position is its own position; HELD shows a sealed position strictly before its own
 * (or, with none of its own yet, any sealed one); ABSENT shows none. A message with no position of its own is never OWN.
 */
function analysisOf(state: unknown, tc: number | null, analysisTc: unknown): boolean {
  if (state === 'OWN') return tc !== null && analysisTc === tc;
  if (state === 'HELD') return isPosition(analysisTc) && (tc === null || analysisTc < tc);
  return state === 'ABSENT' && analysisTc === null;
}

function momentOf(row: unknown, index: number): ReplayMoment {
  if (!isRow(row, MOMENT_KEYS) || row.selected_ordinal !== index + 1 || (row.tc !== null && !isPosition(row.tc))
      || !isOneOf(row.source_role, ['USER', 'ASSISTANT'] as const)
      || !isOneOf(row.original_medium, ['ORIGINAL_TEXT', 'ORIGINAL_AUDIO', 'MIXED'] as const) || !isCount(row.omitted_before)
      || (index === 0 && row.omitted_before !== 0) || (row.source_text !== null && typeof row.source_text !== 'string')
      || !isOneOf(row.analysis_state, ANALYSIS_STATES) || !analysisOf(row.analysis_state, row.tc as number | null, row.analysis_tc)
      // A spoken message whose voice is gone is presented by its words: only a written moment can say so.
      || typeof row.voice_unavailable !== 'boolean' || (row.voice_unavailable && row.original_medium !== 'ORIGINAL_TEXT')) return unavailable();
  return { ordinal: row.selected_ordinal as number, tc: row.tc as number | null, analysisState: row.analysis_state,
    analysisTc: row.analysis_tc as number | null, sourceRole: row.source_role, originalMedium: row.original_medium,
    omittedBefore: row.omitted_before, text: row.source_text as string | null, voiceUnavailable: row.voice_unavailable };
}

/**
 * S7-05 (F-2; Product Owner decision D1, 2026-10-20): a Reading's scope crosses the Replay wire as its class alone. Every
 * live writer of a Hypothesis (the durable generation intent, 0029 / 0033) serialises its scope as exactly
 * `CONVERSATION_SESSION:<the Session's id>`, and a moment's analysis also carries the Readings known from earlier Sessions
 * (0072's world baseline), so the instance would name Sessions the Replay never shows. That exact canonical form is
 * checked, and only its class leaves; any other scope (the table admits free text, which no live writer produces) is
 * refused whole as UNAVAILABLE, never repaired and never passed on. 0169 has already re-digested the analysis to the
 * version's frozen point before this, so the narrowing reaches neither the digest nor the historical truth it guards.
 */
function readingOf({ evidenceChange, historicalEvidence, ...reading }: DisclosedReading): ReplayReading {
  if (!CANONICAL_READING_SCOPE.test(reading.scope)) return unavailable();
  // A Replay moment never carries the present-axis reliance (COSMOS E-2 0200 gates the Personal projection V2 only).
  // SEMANTIC-ZOOM-RICHNESS-01 (0212 v4): it carries the reliance AT TC instead, and its words exactly where amendment
  // H-2 shows them; a Reading without it, or whose words disagree with it, is refused whole.
  if (evidenceChange !== null || historicalEvidence === undefined) return unavailable();
  const shown = (historicalEvidence.relianceAtTc === 'RELIED' || historicalEvidence.relianceAtTc === 'UNKNOWN')
    && historicalEvidence.presentRestriction === 'NONE';
  if (shown !== (reading.statement !== null)) return unavailable();
  return { ...reading, scope: REPLAY_READING_SCOPE_CLASS, historicalEvidence };
}

/**
 * S7-01 - the Personal Replay boundary (migration 0169): the caller's own Replay of one of their own conversations and the
 * graphics-independent reads a player needs. REPLAY-RECOVERY-01 (0209 section 7b; the Product Owner's architectural clarification, 2026-12-01: one engine, no competing path, no fallback to a mandatory draft):
 * a Replay is made by ONE act, `open` (0209 section 5), which SUPERSEDES the S7-01 step-by-step commands (draft, revise,
 * preview, finalize, reopen); those are retired here and in the database alike, and every Replay they made stays readable. Identity is the verified token only. Every row is decoded exactly; anything
 * else fails closed with nothing of the database's answer passed on. The analysis of a moment is the canonical K(TC),
 * mapped and disclosed by the ONE T-03C mapper and depth law. No retry here: a repeated command is the same command,
 * answered from its committed history. Nothing is logged.
 *
 * S8B-07 CP2-B G-1 (0207 section 10b; the Product Owner's "G-1 FINAL AUTHORIZATION", 2026-11-30): the creator's own path
 * to a finished video - the availability hint, one package per destination, the publication once the video is attached,
 * and «إلغاء النشر» - through the four `authenticated` wrappers on the same token. A PUBLISH package is prepared only
 * with the human's explicit confirmation in the request (`confirmed: true`); DOWNLOAD and SHARE never carry one. Each
 * answer is decoded exactly: a success with its package, or one bounded word with nothing else.
 */
@Injectable()
export class ReplayService {
  constructor(private readonly repository: ReplayRepository) {}

  async capability(token: string): Promise<ReplayCapabilityView> {
    const row = oneRow(await this.guard(() => this.repository.capability(token)), ['creation_available']);
    return typeof row.creation_available === 'boolean' ? { creationAvailable: row.creation_available } : unavailable();
  }

  async conversationReplays(token: string, sessionId: string): Promise<{ readonly replays: readonly ReplaySummary[] }> {
    if (!isUuid(sessionId)) return { replays: [] };
    const rows = await this.guard(() => this.repository.conversationReplays(token, lower(sessionId)));
    if (!Array.isArray(rows) || rows.length > REPLAY_CONVERSATION_LIST_LIMIT) return unavailable();
    return { replays: rows.map(summaryOf) };
  }

  /**
   * REPLAY-RECOVERY-01 (0209 section 5): open a Replay of the caller's own conversation in one act - the whole of it (no
   * call, no turns), one finished call (its id), or parts of either (each by its first and last message, in either
   * order; one message is the same one twice). The messages are named by the ids the caller already holds; the database decides what
   * the caller may replay. A part is named by both its ends.
   */
  async open(token: string, body: unknown): Promise<ReplayOpenView> {
    const value = openBodyOf(body);
    const row = oneRow(await this.guard(() => this.repository.open(token, lower(value.commandId), lower(value.sessionId), value.callId,
      value.parts)), OPEN_KEYS);
    return commandOf(row, 'OPENED', OPEN_REFUSALS, () => (isUuid(row.replay_id) && isUuid(row.replay_version_id) && isPosition(row.moment_count)
      && isOneOf(row.coverage_class, COVERAGE)
      ? { outcome: 'OPENED' as const, replayId: lower(row.replay_id), versionId: lower(row.replay_version_id), momentCount: row.moment_count,
        coverageClass: row.coverage_class }
      : null));
  }

  async videoAvailability(token: string, replayId: string, versionId: string): Promise<ReplayVideoAvailabilityView> {
    const none = { createAvailable: false, shareAvailable: false, publishState: 'NOT_AVAILABLE' as const };
    if (!isUuid(replayId) || !isUuid(versionId)) return none;
    const row = oneRow(await this.guard(() => this.repository.videoAvailability(token, lower(replayId), lower(versionId))), VIDEO_AVAILABILITY_KEYS);
    const { create_available: create, share_available: share, publish_state: publish } = row;
    if (typeof create !== 'boolean' || typeof share !== 'boolean' || !isOneOf(publish, VIDEO_PUBLICATION_STATES)) return unavailable();
    // Sharing and any publication state but NOT_AVAILABLE exist only where creating does (0207 10b; 0208 M-2c): anything
    // else is a contradiction.
    if ((share || publish !== 'NOT_AVAILABLE') && !create) return unavailable();
    return { createAvailable: create, shareAvailable: share, publishState: publish };
  }

  async prepareVideoPackage(token: string, replayId: string, versionId: string, body: unknown): Promise<ReplayVideoPackageView> {
    const publish = !!body && typeof body === 'object' && (body as Record<string, unknown>).destination === 'PUBLISH_TO_PUBLIC_WORLD';
    // The publication's confirmation is the human's own, in this request; a delivery package never carries one.
    const value = bodyOf(body, publish ? ['commandId', 'destination', 'confirmed'] : ['commandId', 'destination']);
    if (!isOneOf(value.destination, VIDEO_DESTINATIONS) || (publish && value.confirmed !== true)) return invalid();
    if (!isUuid(replayId) || !isUuid(versionId)) return { outcome: 'NOT_AVAILABLE_NOW' };
    const destination = value.destination;
    const row = oneRow(await this.guard(() => this.repository.prepareVideoPackage(token, lower(value.commandId as string), lower(replayId), lower(versionId), destination)),
      VIDEO_PACKAGE_KEYS);
    if (row.destination_action !== destination) return unavailable();
    if ((row.outcome === 'PREPARED' || row.outcome === 'ALREADY_PREPARED') && isUuid(row.package_id)) {
      return { outcome: row.outcome, packageId: lower(row.package_id), destination };
    }
    return isOneOf(row.outcome, VIDEO_PACKAGE_REFUSALS) && row.package_id === null ? { outcome: row.outcome } : unavailable();
  }

  async publishVideo(token: string, packageId: string, body: unknown): Promise<ReplayVideoPublishView> {
    const value = bodyOf(body, ['commandId']);
    if (!isUuid(packageId)) return { outcome: 'NOT_AVAILABLE_NOW' };
    if (lower(value.commandId as string) === lower(packageId)) return invalid();
    const row = oneRow(await this.guard(() => this.repository.publishVideo(token, lower(value.commandId as string), lower(packageId))), VIDEO_PUBLICATION_KEYS);
    if (row.outcome === 'PUBLISHED' || row.outcome === 'ALREADY_PUBLISHED') {
      return isUuid(row.package_id) && lower(row.package_id) === lower(packageId) ? { outcome: row.outcome, packageId: lower(packageId) } : unavailable();
    }
    // A refusal names this package or nothing at all; only the bounded word leaves.
    if (!isOneOf(row.outcome, VIDEO_PUBLICATION_REFUSALS)) return unavailable();
    return row.package_id === null || (isUuid(row.package_id) && lower(row.package_id) === lower(packageId)) ? { outcome: row.outcome } : unavailable();
  }

  async unpublishVideo(token: string, packageId: string, body: unknown): Promise<ReplayVideoUnpublishView> {
    const value = bodyOf(body, ['commandId']);
    if (!isUuid(packageId)) return { outcome: 'NOT_AVAILABLE_NOW' };
    if (lower(value.commandId as string) === lower(packageId)) return invalid();
    const row = oneRow(await this.guard(() => this.repository.unpublishVideo(token, lower(value.commandId as string), lower(packageId))), VIDEO_PUBLICATION_KEYS);
    if (row.outcome === 'UNPUBLISHED' || row.outcome === 'ALREADY_UNPUBLISHED') {
      return isUuid(row.package_id) && lower(row.package_id) === lower(packageId) ? { outcome: row.outcome, packageId: lower(packageId) } : unavailable();
    }
    return isOneOf(row.outcome, VIDEO_WITHDRAWAL_REFUSALS) && row.package_id === null ? { outcome: row.outcome } : unavailable();
  }

  async replay(token: string, replayId: string): Promise<ReplayView> {
    if (!isUuid(replayId)) return { outcome: 'UNAVAILABLE' };
    const rows = await this.guard(() => this.repository.replay(token, lower(replayId)));
    if (Array.isArray(rows) && rows.length === 0) return { outcome: 'UNAVAILABLE' };
    const row = oneRow(rows, REPLAY_KEYS);
    if (!isUuid(row.replay_id) || lower(row.replay_id) !== lower(replayId) || !isOneOf(row.replay_lifecycle, LIFECYCLES) || !isInstant(row.created_at)
        || !isPosition(row.draft_revision) || !isOneOf(row.draft_coverage_class, COVERAGE) || !isPosition(row.draft_selected_item_count)
        || !isPositionRange(row.draft_first_tc, row.draft_last_tc)
        || !isOneOf(row.draft_source_state, ['CURRENT', 'STALE'] as const) || !isInstant(row.draft_updated_at)) return unavailable();
    const versionId = row.current_replay_version_id;
    let currentVersion: { readonly versionId: string; readonly revision: number; readonly finalized: boolean } | null = null;
    if (versionId === null) {
      if (row.current_replay_version_revision !== null || row.current_version_finalized !== null) return unavailable();
    } else {
      if (!isUuid(versionId) || !isPosition(row.current_replay_version_revision) || typeof row.current_version_finalized !== 'boolean') return unavailable();
      currentVersion = { versionId: lower(versionId), revision: row.current_replay_version_revision, finalized: row.current_version_finalized };
    }
    return {
      outcome: 'FOUND', replayId: lower(row.replay_id), lifecycle: row.replay_lifecycle, createdAt: row.created_at,
      draft: { revision: row.draft_revision, coverageClass: row.draft_coverage_class, selectedMomentCount: row.draft_selected_item_count,
        firstTc: row.draft_first_tc as number | null, lastTc: row.draft_last_tc as number | null, sourceState: row.draft_source_state,
        updatedAt: row.draft_updated_at },
      currentVersion,
    };
  }

  async version(token: string, replayId: string, versionId: string): Promise<ReplayVersionView> {
    if (!isUuid(replayId) || !isUuid(versionId)) return { outcome: 'UNAVAILABLE' };
    const rows = await this.guard(() => this.repository.version(token, lower(replayId), lower(versionId)));
    if (Array.isArray(rows) && rows.length === 0) return { outcome: 'UNAVAILABLE' };
    const row = oneRow(rows, VERSION_KEYS);
    const viewable = row.viewing_state === 'VIEWABLE';
    if (!isUuid(row.replay_id) || lower(row.replay_id) !== lower(replayId) || !isUuid(row.replay_version_id) || lower(row.replay_version_id) !== lower(versionId)
        || !isPosition(row.replay_version_revision) || !isInstant(row.version_created_at) || typeof row.is_current !== 'boolean' || typeof row.finalized !== 'boolean'
        || !isOneOf(row.coverage_class, COVERAGE) || !isPosition(row.moment_count) || !isCount(row.temporal_discontinuity_count)
        || !isPositionRange(row.first_tc, row.last_tc)
        || !isPosition(row.render_contract_revision) || !isApprovedRenderContract(row)
        || !isOneOf(row.source_layer, ['DEREFERENCEABLE', 'NOT_DEREFERENCEABLE'] as const)
        || !isOneOf(row.analytical_layer, ['SEALED_HISTORICAL_EVIDENCE', 'SEALED_EVIDENCE_INCOMPLETE'] as const)
        || !isOneOf(row.viewing_state, ['VIEWABLE', 'NOT_VIEWABLE'] as const)
        || (viewable ? row.not_viewable_class !== null : !isOneOf(row.not_viewable_class, NOT_VIEWABLE))) return unavailable();
    const policies = Object.fromEntries(Object.entries(POLICY_COLUMNS).map(([key, column]) => [key, row[column] as string])) as ReplayVersionRenderPolicies;
    return {
      outcome: 'FOUND', replayId: lower(row.replay_id), versionId: lower(row.replay_version_id), revision: row.replay_version_revision,
      createdAt: row.version_created_at, isCurrent: row.is_current, finalized: row.finalized, coverageClass: row.coverage_class,
      momentCount: row.moment_count, temporalDiscontinuityCount: row.temporal_discontinuity_count, firstTc: row.first_tc as number | null,
      lastTc: row.last_tc as number | null,
      renderContract: { revision: row.render_contract_revision, schema: row.render_contract_schema, sourceMediumClass: row.source_medium_class, policies },
      viewing: { state: row.viewing_state, notViewableClass: (row.not_viewable_class as ReplayNotViewableClass | null), sourceLayer: row.source_layer,
        analyticalLayer: row.analytical_layer },
    };
  }

  async moments(token: string, replayId: string, versionId: string): Promise<ReplayMomentsView> {
    if (!isUuid(replayId) || !isUuid(versionId)) return { outcome: 'UNAVAILABLE' };
    const rows = await this.guard(() => this.repository.moments(token, lower(replayId), lower(versionId)));
    if (!Array.isArray(rows)) return unavailable();
    if (rows.length === 0) return { outcome: 'UNAVAILABLE' };
    const moments = rows.map(momentOf);
    // Canonical chronology, and one viewing answer for the whole version: the text of every moment, or of none. An
    // original-audio moment never carries text (0183 R-1: a transcript is derived, never the source text): it is outside
    // that answer, and one that carries any is refused whole (S8B-07 CP1-B F-1; a V1 version has none, so V1 is unchanged).
    // REPLAY-RECOVERY-01 (0209): the order is the conversation's own (the ordinal); every Session Position a moment has
    // still rises with it, and a message with none yet is outside that law.
    const positioned = moments.filter((moment): moment is ReplayMoment & { readonly tc: number } => moment.tc !== null);
    if (positioned.some((moment, index) => index > 0 && moment.tc <= positioned[index - 1].tc)) return unavailable();
    if (moments.some((moment) => moment.originalMedium === 'ORIGINAL_AUDIO' && moment.text !== null)) return unavailable();
    const others = moments.filter((moment) => moment.originalMedium !== 'ORIGINAL_AUDIO');
    if (new Set(others.map((moment) => moment.text === null)).size > 1) return unavailable();
    return { outcome: 'FOUND', moments };
  }

  async momentAnalysis(token: string, replayId: string, versionId: string, rawOrdinal: string, rawDepth: string | undefined): Promise<ReplayMomentAnalysisView> {
    const depth = depthOf(rawDepth);
    const ordinal = ordinalOf(rawOrdinal);
    if (!isUuid(replayId) || !isUuid(versionId) || ordinal === null) return { outcome: 'UNAVAILABLE' };
    const rows = await this.guard(() => this.repository.momentAnalysis(token, lower(replayId), lower(versionId), ordinal));
    if (Array.isArray(rows) && rows.length === 0) return { outcome: 'UNAVAILABLE' };
    const row = oneRow(rows, ANALYSIS_KEYS);
    if (row.selected_ordinal !== ordinal) return unavailable();
    // REPLAY-RECOVERY-01 (0209): a moment with no sealed analysis before it answers NOT_ANALYZED - its own position, where
    // it has one, and nothing else; a version not viewable now names the moment's position only where it has one.
    if (row.outcome === 'NOT_ANALYZED' || (row.outcome === 'NOT_VIEWABLE' && row.tc === null)) {
      return (row.tc === null || isPosition(row.tc)) && row.analysis === null && row.thread_names === null && row.thread_relations === null
        ? { outcome: row.outcome, ordinal, tc: row.tc as number | null } : unavailable();
    }
    if (!isPosition(row.tc)) return unavailable();
    const tc = row.tc;
    if (row.outcome === 'NOT_VIEWABLE' || row.outcome === 'ANALYSIS_NOT_CURRENTLY_AVAILABLE') {
      return row.analysis === null && row.thread_names === null && row.thread_relations === null ? { outcome: row.outcome, ordinal, tc } : unavailable();
    }
    if (row.outcome !== 'AVAILABLE') return unavailable();
    let rungs;
    try {
      const families = mapHistoricalAnalyticalFamilies(row.analysis, tc, 'V4');
      rungs = discloseAnalyticalRungs(families, depth, mapThreadRelations(row.thread_relations, families.threads.map((thread) => thread.id)));
    } catch {
      // A malformed or incoherent analysis is transport corruption, never an empty understanding.
      return unavailable();
    }
    // No Turn crosses: a Question's appearance is its binding, its Gap epoch, its Reading version and its Session Position.
    const session: ReplayMomentAnalysisSession = rungs.sessionAnalytics.status === 'DISCLOSED'
      ? { status: 'DISCLOSED', value: { emergingFocuses: rungs.sessionAnalytics.value.emergingFocuses,
        questionAppearances: rungs.sessionAnalytics.value.questionAppearances.map(({ sourceTurnId: _source, assistantTurnId: _assistant, ...appearance }) => appearance) } }
      : { status: 'DEPTH_WITHHELD' };
    // No Session crosses either (F-2): a Reading's scope leaves as its class alone.
    const analyticalObject: ReplayMomentAnalysisObject = rungs.analyticalObject.status === 'DISCLOSED'
      ? { status: 'DISCLOSED', value: { ...rungs.analyticalObject.value, readings: rungs.analyticalObject.value.readings.map(readingOf) } }
      : { status: 'DEPTH_WITHHELD' };
    // Nor does a Thread's origin (COSMOS E-2 Slice A): it names a Session. Its name crosses only as it stood at this TC
    // (REPLAY-DIST-01 M-3, 0208), from the database's historical resolution - never the frozen V1 analysis's absence of
    // one, and never the name the topic carries today.
    const names = threadNamesOf(row.thread_names, rungs.world.threads.map((thread) => thread.id));
    const world = { ...rungs.world, threads: rungs.world.threads.map(({ name: _name, origin: _origin, ...thread }) =>
      ({ ...thread, name: names.get(lower(thread.id)) ?? unavailable() })) };
    return { outcome: 'AVAILABLE', ordinal, tc, depth, world, thread: rungs.thread, session,
      analyticalObject, sourceProvenance: rungs.sourceProvenance };
  }

  private async guard<T>(call: () => Promise<T>): Promise<T> {
    try {
      return await call();
    } catch (error) {
      // Only a request the database refuses as malformed (22023) is the client's own contradiction. Every other refusal
      // is unavailable, with nothing of the database's answer passed on.
      if (error instanceof DataApiError && error.status === 400 && readDataApiUpstreamIdentity(error).databaseCode === '22023') return invalid();
      if (error instanceof BadRequestException || error instanceof ServiceUnavailableException) throw error;
      return unavailable();
    }
  }
}

type ReplayMomentAnalysisSession = Extract<ReplayMomentAnalysisView, { outcome: 'AVAILABLE' }>['session'];
type ReplayMomentAnalysisObject = Extract<ReplayMomentAnalysisView, { outcome: 'AVAILABLE' }>['analyticalObject'];
type ReplayVersionRenderPolicies = Extract<ReplayVersionView, { outcome: 'FOUND' }>['renderContract']['policies'];
