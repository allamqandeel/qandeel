import type {
  DisclosedEmergingFocus,
  DisclosedHistoricalEvidence,
  DisclosedQuestionAppearance,
  DisclosedReading,
  DisclosedSourceProvenanceRung,
  DisclosedThread,
  DisclosedThreadRung,
  DisclosedWorldRung,
  HistoricalRung,
  HistoricalSemanticDepth,
} from '@andeel/runtime';
import type { DisclosedAnalyticalRungs } from '../historical-projection/historical-disclosure';
import type { DisclosedMaterialAtTc } from '../historical-projection/historical-projection-mapper';

// S7-01 - the Personal Replay wire contract (migration 0169). It is graphics-independent by construction: identity and
// lifecycle, the source / selection / version coordinates, the displayable historical moments, gaps and staleness, and
// the render truth contract a version is bound to. No colour, coordinate of a drawing, component, motion or camera value
// is authored here; a Thread's Home is canonical K(TC) truth, carried exactly as T-03C carries it. No source-internal
// identity crosses: a moment is its ordinal and its Session Position, never a Conversation Unit or a Turn.
//
// The types live in the API module, not in `@andeel/runtime`: the Replay player is S7-03's, and a client contract is
// published when a client consumes it.

export type ReplayLifecycle = 'DRAFT' | 'PREVIEW_READY' | 'FINALIZED';
/** How much of the conversation the selection covers: all of it, or one contiguous excerpt of whole messages. */
export type ReplayCoverageClass = 'FULL_SOURCE' | 'SELECTED_EXCERPT' | 'HIGHLIGHT_SELECTION';
/** Whether the draft's bound messages are still exactly what they were (I-06A currency). */
export type ReplayDraftSourceState = 'CURRENT' | 'STALE';
export type ReplaySourceLayer = 'DEREFERENCEABLE' | 'NOT_DEREFERENCEABLE';
export type ReplayAnalyticalLayer = 'SEALED_HISTORICAL_EVIDENCE' | 'SEALED_EVIDENCE_INCOMPLETE';
export type ReplayNotViewableClass =
  | 'VERSION_SUPERSEDED'
  | 'SOURCE_STATE_CONTRADICTORY'
  | 'SOURCE_NOT_CURRENTLY_AVAILABLE'
  | 'ANALYTICAL_EVIDENCE_INCOMPLETE';
export type ReplaySourceRole = 'USER' | 'ASSISTANT';
/** The medium the moment was ORIGINALLY committed in. Never a claim that audio exists to be played. */
export type ReplayOriginalMedium = 'ORIGINAL_TEXT' | 'ORIGINAL_AUDIO' | 'MIXED';

export interface ReplayCapabilityView {
  /** Whether a new Replay act would be admitted now. Reading one's own Replays never depends on it. */
  readonly creationAvailable: boolean;
}

export interface ReplaySummary {
  readonly replayId: string;
  readonly lifecycle: ReplayLifecycle;
  readonly createdAt: string;
  readonly currentVersionId: string | null;
  readonly currentVersionFinalized: boolean | null;
}

export interface ReplayDraft {
  readonly revision: number;
  readonly coverageClass: ReplayCoverageClass;
  readonly selectedMomentCount: number;
  /**
   * REPLAY-RECOVERY-01 (0209): the first and last analytical Session Position the selection carries, or both null when
   * none of its messages has an analytical position yet (a source-first Replay is born from the messages themselves).
   */
  readonly firstTc: number | null;
  readonly lastTc: number | null;
  readonly sourceState: ReplayDraftSourceState;
  readonly updatedAt: string;
}

export type ReplayView =
  | {
    readonly outcome: 'FOUND';
    readonly replayId: string;
    readonly lifecycle: ReplayLifecycle;
    readonly createdAt: string;
    readonly draft: ReplayDraft;
    readonly currentVersion: { readonly versionId: string; readonly revision: number; readonly finalized: boolean } | null;
  }
  /** Not the caller's, or no such Replay: one answer. */
  | { readonly outcome: 'UNAVAILABLE' };

/** Every policy is an exact versioned value of the frozen I-06B render truth contract the version is bound to. */
export interface ReplayRenderContract {
  readonly revision: number;
  readonly schema: string;
  readonly sourceMediumClass: string;
  readonly policies: {
    readonly originalMedium: string;
    readonly sourceText: string;
    readonly semanticCut: string;
    readonly temporalDiscontinuity: string;
    readonly timingIntegrity: string;
    readonly analyticalProjection: string;
    readonly cameraEmphasis: string;
    readonly motion: string;
    readonly captionProvenance: string;
    readonly accessibilityParity: string;
    readonly reducedMotionParity: string;
    readonly editorialAnnotation: string;
  };
}

export interface ReplayViewing {
  readonly state: 'VIEWABLE' | 'NOT_VIEWABLE';
  /** Exactly one bounded reason when NOT_VIEWABLE; null when VIEWABLE. */
  readonly notViewableClass: ReplayNotViewableClass | null;
  /** Both layers, always reported: the analysis is never presented as a substitute for a missing source. */
  readonly sourceLayer: ReplaySourceLayer;
  readonly analyticalLayer: ReplayAnalyticalLayer;
}

export type ReplayVersionView =
  | {
    readonly outcome: 'FOUND';
    readonly replayId: string;
    readonly versionId: string;
    readonly revision: number;
    readonly createdAt: string;
    readonly isCurrent: boolean;
    readonly finalized: boolean;
    readonly coverageClass: ReplayCoverageClass;
    readonly momentCount: number;
    readonly temporalDiscontinuityCount: number;
    /** REPLAY-RECOVERY-01 (0209): both null when no moment of the version has an analytical position of its own. */
    readonly firstTc: number | null;
    readonly lastTc: number | null;
    readonly renderContract: ReplayRenderContract;
    readonly viewing: ReplayViewing;
  }
  | { readonly outcome: 'UNAVAILABLE' };

/**
 * REPLAY-RECOVERY-01 (0209; the Product Owner's D-02 / D-03 / D-04): what a moment's analysis is. `OWN` - its own sealed
 * analysis at its Session Position; `HELD` - its own was not sealed when the Replay was opened, so it shows the latest
 * sealed analysis before it, never hindsight; `ABSENT` - no sealed analysis existed before it: the moment is shown as
 * itself, with no analysis claimed. The message is never removed because its analysis is missing.
 */
export type ReplayAnalysisState = 'OWN' | 'HELD' | 'ABSENT';

export interface ReplayMoment {
  /** 1 .. momentCount, in the order the conversation happened. */
  readonly ordinal: number;
  /** The Session Position the message itself represents, or null when it has none yet (source-first, 0209). */
  readonly tc: number | null;
  readonly analysisState: ReplayAnalysisState;
  /** The Session Position whose sealed analysis the moment shows: its own (OWN), the one it holds (HELD), or null (ABSENT). */
  readonly analysisTc: number | null;
  readonly sourceRole: ReplaySourceRole;
  readonly originalMedium: ReplayOriginalMedium;
  /** How many source messages were omitted immediately before this moment: machine truth about ABSENCE, naming nothing. */
  readonly omittedBefore: number;
  /** The exact committed text, from the source itself, ONLY while the version is viewable; null otherwise. */
  readonly text: string | null;
  /**
   * REPLAY-RECOVERY-01 (the Product Owner's final decision 2, 2026-12-01): the message was spoken, its recording can no
   * longer be read, and it is presented by its words (ORIGINAL_TEXT). The reader is told so; its voice is never replaced.
   */
  readonly voiceUnavailable: boolean;
}

export type ReplayMomentsView =
  | { readonly outcome: 'FOUND'; readonly moments: readonly ReplayMoment[] }
  | { readonly outcome: 'UNAVAILABLE' };

/**
 * A Question's appearance at TC, without the Turns it was asked in: a Turn is a source-internal identity, and the
 * Replay's moments are addressed by ordinal and Session Position alone.
 */
export type ReplayQuestionAppearance = Omit<DisclosedQuestionAppearance, 'sourceTurnId' | 'assistantTurnId'>;

/** The SESSION rung of a Replay moment's analysis: its Moments are the Replay's own source layer, served apart. */
export interface ReplaySessionAnalyticsRung {
  readonly emergingFocuses: readonly DisclosedEmergingFocus[];
  readonly questionAppearances: readonly ReplayQuestionAppearance[];
}

/**
 * S7-05 (F-2): a Reading on the Replay wire. Its scope is the canonical scope's CLASS only, never the Session it names: the
 * moment is addressed by its ordinal and Session Position, and no Session id crosses (the header carries none either).
 * It keeps the frozen V1 shape (0169 reads V1): no `evidenceChange` key (COSMOS E-2 0200 gates the Personal projection V2
 * only; the service refuses a Reading that carries one). SEMANTIC-ZOOM-RICHNESS-01 (0212, amendment H-1/H-2): every Reading
 * carries its reliance at TC, and its words cross only where H-2 shows them; otherwise the statement is null.
 */
export type ReplayReading = Omit<DisclosedReading, 'scope' | 'evidenceChange' | 'historicalEvidence'> & { readonly scope: 'CONVERSATION_SESSION'; readonly historicalEvidence: DisclosedHistoricalEvidence };

/** The ANALYTICAL_OBJECT rung of a Replay moment's analysis: T-03C's, with each Reading's scope narrowed to its class. */
export type ReplayAnalyticalObjectRung =
  Omit<Extract<DisclosedAnalyticalRungs<DisclosedMaterialAtTc>['analyticalObject'], { status: 'DISCLOSED' }>['value'], 'readings'>
  & { readonly readings: readonly ReplayReading[] };

/**
 * A Replay's World rung: a Thread's `origin` names a Session, which never crosses a Replay (S7-01; S7-05 F-2). Its `name`
 * crosses since S8B-07 CP2-B REPLAY-DIST-01 M-3 (0208; Product Owner D-2), and only AS IT STOOD at the moment's TC.
 */
export interface ReplayMomentWorldRung extends Omit<DisclosedWorldRung, 'threads'> {
  readonly threads: readonly ReplayMomentThread[];
}

/**
 * M-3: a topic's name at the moment's TC - the owner's own alias known before that moment, or the grounding wording bounded
 * by the establishing Session Position - never the name it carries today. `NONE` carries no text, and the player says so
 * honestly. A later rename never reaches an older moment.
 */
export type ReplayMomentThread = Omit<DisclosedThread, 'origin'>;

export type ReplayMomentAnalysisView =
  | {
    readonly outcome: 'AVAILABLE';
    readonly ordinal: number;
    readonly tc: number;
    readonly depth: HistoricalSemanticDepth;
    readonly world: ReplayMomentWorldRung;
    readonly thread: HistoricalRung<DisclosedThreadRung>;
    readonly session: HistoricalRung<ReplaySessionAnalyticsRung>;
    readonly analyticalObject: HistoricalRung<ReplayAnalyticalObjectRung>;
    readonly sourceProvenance: HistoricalRung<DisclosedSourceProvenanceRung>;
  }
  /** The version is not viewable now (see the version's `viewing`): no analysis stands in for it. */
  | { readonly outcome: 'NOT_VIEWABLE'; readonly ordinal: number; readonly tc: number | null }
  /** The canonical analysis no longer re-derives to exactly what the version froze. */
  | { readonly outcome: 'ANALYSIS_NOT_CURRENTLY_AVAILABLE'; readonly ordinal: number; readonly tc: number }
  /**
   * REPLAY-RECOVERY-01 (0209): no sealed analysis existed at or before this moment. Nothing is claimed for it, and nothing
   * invented; `tc` is the message's own Session Position, or null when it has none.
   */
  | { readonly outcome: 'NOT_ANALYZED'; readonly ordinal: number; readonly tc: number | null }
  | { readonly outcome: 'UNAVAILABLE' };

/**
 * REPLAY-RECOVERY-01 (0209 section 5; the Product Owner's D-01 / D-05 / D-06): the one act that opens a Replay of the
 * caller's own conversation - all of it, one finished call, a part of either, or one message - directly, with no draft
 * to save and no further step. `RECORDING_UNAVAILABLE` says an original voice can no longer be played; it is never
 * replaced by synthesis or a transcript. `CHANGED` / `SOURCE_CHANGED` say the conversation moved while opening: open again.
 */
/** R3 WP6 (0342): one part of a conversation, by its first and last message, in either order. */
export interface ReplayPartEnds {
  readonly firstTurnId: string;
  readonly lastTurnId: string;
}

export type ReplayOpenRefusal = 'NOT_AVAILABLE_NOW' | 'UNAVAILABLE' | 'RECORDING_UNAVAILABLE' | 'CHANGED' | 'SOURCE_CHANGED' | 'COMMAND_CONFLICT';

export type ReplayOpenView =
  | {
    readonly outcome: 'OPENED';
    readonly replayId: string;
    readonly versionId: string;
    readonly momentCount: number;
    readonly coverageClass: ReplayCoverageClass;
  }
  | { readonly outcome: ReplayOpenRefusal };

/**
 * S8B-07 CP2-B G-1 (0207 section 10b; the Product Owner's "G-1 FINAL AUTHORIZATION", 2026-11-30) - the creator's own path
 * to a finished Replay video. A destination is one of the three frozen I-06C actions; nothing else crosses.
 */
export type ReplayVideoDestination = 'DOWNLOAD' | 'SHARE_EXTERNALLY' | 'PUBLISH_TO_PUBLIC_WORLD';

/**
 * REPLAY-DIST-01 M-2c (0208): the publication's truthful state. `PUBLIC_PUBLICATION_NOT_OPEN` says the shared Public gate
 * itself is closed (N-1-B), not that this video is refused: the app shows the act as not open yet and prepares nothing.
 */
export type ReplayVideoPublishState = 'AVAILABLE' | 'PUBLIC_PUBLICATION_NOT_OPEN' | 'NOT_AVAILABLE';

/** Whether «إنشاء فيديو», «مشاركة» and the publication would be admitted now, for this version. A hint; every act re-checks. */
export interface ReplayVideoAvailabilityView {
  readonly createAvailable: boolean;
  readonly shareAvailable: boolean;
  readonly publishState: ReplayVideoPublishState;
}

export type ReplayVideoRefusal = 'NOT_AVAILABLE_NOW' | 'SOURCE_CHANGED' | 'COMMAND_CONFLICT';

export type ReplayVideoPackageView =
  | { readonly outcome: 'PREPARED' | 'ALREADY_PREPARED'; readonly packageId: string; readonly destination: ReplayVideoDestination }
  | { readonly outcome: ReplayVideoRefusal };

export type ReplayVideoPublishView =
  | { readonly outcome: 'PUBLISHED' | 'ALREADY_PUBLISHED'; readonly packageId: string }
  | { readonly outcome: ReplayVideoRefusal | 'VIDEO_NOT_ATTACHED' };

export type ReplayVideoUnpublishView =
  | { readonly outcome: 'UNPUBLISHED' | 'ALREADY_UNPUBLISHED'; readonly packageId: string }
  | { readonly outcome: 'NOT_AVAILABLE_NOW' | 'COMMAND_CONFLICT' };

