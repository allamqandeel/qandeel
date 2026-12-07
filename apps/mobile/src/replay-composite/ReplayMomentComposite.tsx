/**
 * S7-03 — ONE historical moment of a Personal Replay, analysed on the ONE Living Analysis surface.
 *
 *   the screen    `LivingAnalysisSurface` — the same screen the Personal Analysis, the Shared World and the Public World
 *                 are analysed on, composed CHROME_ONLY, always: there is no Timeline here. The player and its
 *                 navigation are S7-04's, which hands its top band above the world and its moment controls into this
 *                 moment's own band (Product Owner visual direction, 2026-10-20: option (b), the measured band);
 *   the world     REPLAY-COSMOS-01 (PO directive, 2026-11-22; supersedes the S7-03 `MapSurface` world): the production
 *                 COSMOS stage of the Replay (`../replay-cosmos`), built from the analysis of EVERY moment through the
 *                 same governed adapter and T-04's own scene derivation, under the Replay's one guided camera plan and
 *                 one historical timeline — the same scene, plan and timeline its video export draws. No world is
 *                 drawn here, and there is still no second engine: the stage is drawn by the production COSMOS parts;
 *   the chrome    the moment itself: who said it and its exact text, never rewritten or summarised; where the reader is
 *                 (T-08's own temporal and spatial sentences); and every honest "nothing to draw" state.
 *
 * Truth convergence: the message, the Map and the sentences are read from ONE Replay viewpoint store in ONE render — the
 * moment shown is the one asked for once the store is pinned at the TC of the analysis it shows (REPLAY-RECOVERY-01,
 * 0209: its own, or the sealed one it holds; a moment with none shows its message and no Map), and the Map's context is T-04's own freshness-checked one for
 * that same (viewpoint, TC, depth). A moment change is T-06's own `commitMoment`; the Map's context goes stale at once,
 * so nothing of the earlier moment survives on the later one (and nothing of a later one on an earlier one).
 *
 * S8B-07 CP2-A.1 correction round — "REPLAY UI FINAL CORRECTION" (Product Owner, 2026-11-28), with the player's controls
 * only: the band holds the player's instrument (its one timeline) and, under it, the moment's reading in a room of FIXED
 * height (a message card of three body lines at the reader's text size, never more than the band's cap), so no message,
 * preparation, status or seek ever changes the band — and with it the COSMOS frame (F-4). A longer reading scrolls inside
 * its room. The position sentence, the temporal and spatial sentences and the pace paragraph are not drawn on the playing
 * Replay (the moment's place is said to assistive technology on the timeline); without controls, exactly as before.
 *
 * Nothing here animates. The world's motion is the Replay camera plan's alone (REPLAY-COSMOS-01 re-anchor of the S7-03
 * motion law): explanatory motion only, every segment justified by a disclosure already visible, driven by presentation
 * time and never by a gesture. This file adds no transition, no entrance and no emphasis of its own.
 */
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { ScrollView, Text, View, useWindowDimensions, type LayoutChangeEvent, type TextStyle } from 'react-native';

import { Control, conversationCopy, paragraphDirection, readerDirection, readerSide, typeStyle, usePalette, type ConversationPalette } from '../conversation';
import { LivingAnalysisSurface } from '../living-analysis';
import type { LivingAnalysisTopBand } from '../living-analysis';
import { mapInspectionContext, mapProjectionRequest } from '../map';
import { originalAudioText } from '../original-audio/original-audio-copy';
import { spatialSentence, temporalLineModel, temporalSentence, type ChromeLanguage } from '../orientation-chrome';
import { ReplayCosmosWorld } from '../replay-cosmos';
import type { ReplayStageClock } from '../replay-cosmos';
import { replayEntryCopy } from '../replay-entry';
import { presentationSurface, recompositionPlan } from '../responsive';
import { returnAvailability } from '../return-navigation';
import type { ReplayHistoryMoment, ReplayHistoryVersion } from '../runtime-entry';
import { sharedCopy } from '../shared-world';
import type { CanonicalStore, SemanticDepth } from '../state';
import { commitMoment } from '../temporal-navigation';
import type { ReplayAnalysisState, ReplayCompositeController } from './composite-controller';
import { replayCompositeCopy } from './copy';
import { discloseReplayMoment, hasOwnReading } from './projection-adapter';
import { createReplayViewpointStore, replayHorizon } from './viewpoint-store';

export const REPLAY_COMPOSITE_TEST_ID = 'qandeel-replay-composite';

export interface ReplayMomentCompositeProps {
  readonly controller: ReplayCompositeController;
  /** The moment to show, by its ordinal in the version (1 .. momentCount). Choosing it is the caller's (S7-04's player). */
  readonly ordinal: number;
  readonly language: ChromeLanguage;
  readonly insets: { readonly top: number; readonly right: number; readonly bottom: number; readonly left: number };
  /** The rung the viewpoint OPENS on (default WORLD). After that the depth is the reader's own pinch, and only that. */
  readonly initialDepth?: SemanticDepth;
  /** S7-04: the player's top band (its way back and its private lifecycle), drawn above the world. Default: none. */
  readonly top?: LivingAnalysisTopBand | null;
  /**
   * S7-04: the player's moment instrument, while the version is READY and a moment is shown: it heads the moment's own
   * band, above the position (said once, never repeated) and the declaration of its pace, inside the band the chrome
   * measures — never in the surface's temporal slot, so the surface stays CHROME_ONLY. The instrument and the position
   * are held in place; the reading under them (the declaration of the pace, the gap, the message and its sentences)
   * scrolls on its own, so a long message never carries the controls out of reach (Product Owner review, 2026-10-20).
   * Default: none, and the moment is composed exactly as before.
   */
  readonly controls?: ReplayMomentControls | null;
  /** REPLAY-COSMOS-01: whether the player is playing (presentation time runs through the moment's window). Default: no. */
  readonly playing?: boolean;
  /** REPLAY-COSMOS-01: each moment's presentation window (the player's pace). Default: a still 6 s per moment. */
  readonly windowMs?: (moment: ReplayHistoryMoment) => number;
  /** PR #404 RB-1: the version's audio clock, when the player has one: the COSMOS stage follows it. Default: none (text). */
  readonly stageClock?: ReplayStageClock | null;
  /** S8B-07 CP2-A.1: the player's reading-pace elapsed part of the paced moment shown, for the stage. Absent: timed there. */
  readonly pacedElapsed?: (ordinal: number) => number | null;
}

const STILL_WINDOW_MS = (): number => 6000;
const FULL_SCOPE = { kind: 'FULL' } as const;

/** The player's moment controls: its instrument (play / pause and the Replay's one timeline, with its status line). */
export interface ReplayMomentControls {
  readonly instrument: ReactNode;
  /**
   * S8B-07 CP1-B (B12): for a moment the player's clock presents, what stands for its source. Its text is then a DERIVED
   * transcript, said under its own caption and never as the source; the source surface holds the clock's own line. Null
   * (and absent): the moment is composed exactly as before.
   */
  readonly moment?: (moment: ReplayHistoryMoment) => ReplayMomentPresentation | null;
  /** S8B-07 CP1-B (B13): the version can no longer play; no reading is shown in its place (no fallback). */
  readonly withheld?: boolean;
}

/** S8B-07 CP1-B: a clock-presented moment's parts, each from its owner; this composite only places them. */
export interface ReplayMomentPresentation {
  /** The DERIVED caption's label (an approved row). */
  readonly caption: string;
  /** Above the moment: the record of a pause shortened or crossed before it. */
  readonly before: ReactNode;
  /** Inside the source surface, under the speaker (CP2-A.1 correction round: none — the Replay has one timeline). */
  readonly source?: ReactNode;
  /** Under the moment: its recorded gaps, and what the clock says now. */
  readonly beneath: ReactNode;
}

export function ReplayMomentComposite({ controller, ordinal, language, insets, initialDepth = 'WORLD', top = null, controls = null, playing = false, windowMs = STILL_WINDOW_MS, stageClock = null, pacedElapsed }: ReplayMomentCompositeProps) {
  useSyncExternalStore(controller.subscribe, controller.revision);
  const state = controller.state();
  useEffect(() => controller.open(), [controller]);
  const screen = useWindowDimensions();
  const presentedIn = useMemo(() => ({ width: screen.width, height: screen.height }), [screen.width, screen.height]);

  if (state.status !== 'READY') {
    return (
      <View testID={REPLAY_COMPOSITE_TEST_ID} style={{ flex: 1 }}>
        <LivingAnalysisSurface
          insets={insets}
          fontScale={screen.fontScale}
          envelope={presentedIn}
          top={top}
          world={() => null}
          timeline={null}
          chrome={(composition) => (
            <Band bottomInset={composition.bottomInset}>
              {state.status === 'LOADING' ? <Busy /> : state.status === 'FAILED'
                ? <Refusal language={language} text={replayEntryCopy(language).failed} onRetry={() => controller.retry()} testID="qandeel-replay-failed" />
                : state.status === 'REVOKED'
                  // Withdrawn while viewing: nothing from the earlier reads — no text, no Map, no reason, no layer — until a
                  // fresh, consistent pair of reads.
                  ? <Refusal language={language} text={replayEntryCopy(language).notAvailable} onRetry={() => controller.retry()} testID="qandeel-replay-revoked" />
                  : <Refusal language={language} text={replayEntryCopy(language).notAvailable} testID="qandeel-replay-not-available" />}
            </Band>
          )}
        />
      </View>
    );
  }
  return (
    <ReadyComposite key={state.version.versionId} controller={controller} version={state.version} moments={state.moments} ordinal={ordinal}
      language={language} insets={insets} fontScale={screen.fontScale} envelope={presentedIn} initialDepth={initialDepth} top={top} controls={controls}
      playing={playing} windowMs={windowMs} stageClock={stageClock} pacedElapsed={pacedElapsed} />
  );
}

function ReadyComposite({ controller, version, moments, ordinal, language, insets, fontScale, envelope, initialDepth, top, controls, playing, windowMs, stageClock, pacedElapsed }: {
  readonly controller: ReplayCompositeController; readonly version: ReplayHistoryVersion; readonly moments: readonly ReplayHistoryMoment[];
  readonly ordinal: number; readonly language: ChromeLanguage; readonly insets: ReplayMomentCompositeProps['insets'];
  readonly fontScale: number; readonly envelope: { readonly width: number; readonly height: number }; readonly initialDepth: SemanticDepth;
  readonly top: LivingAnalysisTopBand | null; readonly controls: ReplayMomentControls | null;
  readonly playing: boolean; readonly windowMs: (moment: ReplayHistoryMoment) => number; readonly stageClock: ReplayStageClock | null;
  readonly pacedElapsed: ((ordinal: number) => number | null) | undefined;
}) {
  const asked = moments.find((moment) => moment.ordinal === ordinal) ?? null;
  // One isolated viewpoint per version, opened on the analysis of the moment first asked for (REPLAY-RECOVERY-01, 0209:
  // the TC of the analysis a moment shows; a version none of whose moments shows any opens on nothing addressable).
  const [store] = useState<CanonicalStore>(() => {
    const horizon = replayHorizon(version, moments) ?? 1;
    const first = (asked !== null && asked.analysisTc !== null ? asked : moments.find((each) => each.analysisTc !== null))?.analysisTc ?? horizon;
    return createReplayViewpointStore(version, horizon, first, initialDepth);
  });
  // A different moment is T-06's own commit on THIS store, and nothing else: the camera stays where the reader left it.
  useEffect(() => {
    if (asked !== null && asked.analysisTc !== null) commitMoment(store, asked.analysisTc);
  }, [asked, store]);

  const viewpoint = useSyncExternalStore(store.subscribe, store.getState);
  const request = useMemo(() => mapProjectionRequest(viewpoint), [viewpoint]);
  // The moment shown is the one asked for once the store is AT its analysis (a moment with none needs no Map) - so the
  // text, the Map and the sentences can never name two moments; until then, the moment the store is still at.
  const moment = request === null ? null
    : asked !== null && (asked.analysisTc === null || asked.analysisTc === request.tc) ? asked
      : moments.find((candidate) => candidate.analysisTc === request.tc) ?? null;
  const viewable = version.viewing.state === 'VIEWABLE';
  // CP2-B (PO, "UI FIXES FROM HONOR VIDEO PROOF", 2026-11-30): a Replay whose EVERY moment is read by its own sound, with
  // no text and nothing left out before it, reads a speaker's card and at most one pause frame — its fixed room is that,
  // not a three-line message's. Decided once for the version, so the room is still ONE height for all its moments (F-4).
  const spoken = viewable && moments.every((each) => each.text === null && each.originalMedium === 'ORIGINAL_AUDIO' && each.omittedBefore === 0);

  useEffect(() => {
    if (moment !== null && request !== null && viewable) controller.ensureAnalysis(moment.ordinal, request.depth);
  }, [controller, moment, request, viewable]);
  const analysis = moment === null || request === null || !viewable ? null : controller.analysis(moment.ordinal, request.depth);

  const disclosed = useMemo(
    () => (analysis === null || analysis.status !== 'AVAILABLE' || moment === null ? null : discloseReplayMoment(version, moment, analysis.analysis)),
    [analysis, moment, version],
  );
  // T-04's own context derivation, for the store's own current request; none is invented when it refuses.
  const context = useMemo(
    () => (disclosed === null || disclosed.status !== 'DISCLOSED' || request === null ? null : mapInspectionContext(disclosed.entry, request)),
    [disclosed, request],
  );

  // S7-04's controls only: the room the surface's band can take at most, read from T-11's own plan for the rect this
  // composite fills (the surface's own), so the moment's reading can be bounded under the controls. Nothing is measured
  // and nothing changes without controls.
  const [rect, setRect] = useState<{ readonly width: number; readonly height: number } | null>(null);
  const onRect = useCallback((event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;
    setRect((current) => (current !== null && current.width === width && current.height === height ? current : { width, height }));
  }, []);
  const bandCap = useMemo(
    () => (controls === null || rect === null ? null : chromeBandCap(rect, top === null ? insets : { ...insets, top: top.height }, fontScale)),
    [controls, rect, top, insets, fontScale],
  );

  return (
    <View testID={REPLAY_COMPOSITE_TEST_ID} style={{ flex: 1 }} onLayout={controls === null ? undefined : onRect}>
      <LivingAnalysisSurface
        insets={insets}
        fontScale={fontScale}
        envelope={envelope}
        top={top}
        world={(frame) => (context === null || !context.ok || request === null ? null : (
          <ReplayCosmosWorld controller={controller} version={version} moments={moments} sessionId={request.sessionId} ordinal={moment?.ordinal ?? ordinal}
            playing={playing} windowMs={windowMs} stageClock={stageClock} {...(pacedElapsed === undefined ? {} : { pacedElapsed })} scope={FULL_SCOPE} rtl={language === 'ar'} typography="PLATFORM_CALIBRATED"
            width={frame.width} height={frame.height} insets={{ top: frame.insetTop, left: frame.insetLeft, right: frame.insetRight }} />
        ))}
        timeline={null}
        chrome={(composition) => (
          <Band bottomInset={composition.bottomInset}>
            {moment === null ? <Refusal language={language} text={replayEntryCopy(language).notAvailable} testID="qandeel-replay-not-available" /> : (
              <MomentPanel controller={controller} store={store} version={version} moment={moment} count={moments.length} language={language} spoken={spoken}
                controls={controls} room={bandCap === null ? null : bandCap - bandPadding(composition.bottomInset)}
                analysis={analysis} drawn={context !== null && context.ok} refusedByAdapter={disclosed !== null && disclosed.status === 'REFUSED'} />
            )}
          </Band>
        )}
      />
    </View>
  );
}

function MomentPanel({ controller, store, version, moment, count, language, spoken, controls, room, analysis, drawn, refusedByAdapter }: {
  readonly controller: ReplayCompositeController; readonly store: CanonicalStore; readonly version: ReplayHistoryVersion;
  readonly moment: ReplayHistoryMoment; readonly count: number; readonly language: ChromeLanguage; readonly controls: ReplayMomentControls | null;
  readonly room: number | null; readonly analysis: ReplayAnalysisState | null; readonly drawn: boolean; readonly refusedByAdapter: boolean;
  readonly spoken: boolean;
}) {
  const palette = usePalette();
  const words = replayCompositeCopy(language);
  const entry = replayEntryCopy(language);
  const writing = language === 'ar' ? 'rtl' : 'ltr';
  // Android ignores `writingDirection`; the reader's side is set physically, as the Conversation does (bidi.ts).
  const derived = (role: 'metadata' | 'supporting') => ({ ...typeStyle(role), color: palette.tertiary, writingDirection: writing as 'rtl' | 'ltr', textAlign: readerSide(language) });
  const position = <Position text={`${scope(version, entry)} · ${words.position(moment.ordinal, count)}`} style={derived('metadata')} />;
  const presented = controls?.moment?.(moment) ?? null;
  const reading = controls?.withheld === true ? null : (
    <MomentReading controller={controller} store={store} version={version} moment={moment} language={language} analysis={analysis} drawn={drawn} refusedByAdapter={refusedByAdapter} presented={presented}
      orientation={controls === null} />
  );
  const [held, setHeld] = useState<number | null>(null);
  const { fontScale } = useWindowDimensions();
  // A different moment is read from its start: the reading returns to its top at once (no motion), never left where the
  // previous moment was scrolled to.
  const reader = useRef<ScrollView>(null);
  useEffect(() => {
    reader.current?.scrollTo({ y: 0, animated: false });
  }, [moment.ordinal]);

  if (controls === null) {
    return (
      <View testID="qandeel-replay-moment" accessibilityLanguage={language} style={{ rowGap: MOMENT_GAP }}>
        {/* Derived orientation: what the version is and where in it the reader is. Never the source. */}
        {position}
        {reading}
      </View>
    );
  }
  // The reading's room is what the band can hold under the controls (T-11's cap), and never more than its fixed room
  // (CP2-A.1 correction round, F-4): the band — and the world's frame above it — keeps one height while the Replay plays.
  const bound = room === null || held === null ? null : Math.floor(room - held - CONTROLS_GAP) - 1;
  const fixed = readingRoom(fontScale, spoken);
  const readingHeight = bound !== null && bound >= MIN_READING ? Math.min(fixed, bound) : fixed;
  return (
    <View testID="qandeel-replay-moment" accessibilityLanguage={language} style={{ rowGap: CONTROLS_GAP }}>
      {/* Held in place: the player's instrument (its one timeline and status line). Under it, and only there, the
          moment's reading, in its fixed room, scrolling inside it when longer. */}
      <View testID="qandeel-replay-moment-controls"
        onLayout={(event: LayoutChangeEvent) => { const height = Math.ceil(event.nativeEvent.layout.height); setHeld((current) => (current === height ? current : height)); }}>
        {controls.instrument}
      </View>
      <ScrollView ref={reader} testID="qandeel-replay-moment-reading" style={{ flexGrow: 0, height: readingHeight }}
        contentContainerStyle={{ rowGap: MOMENT_GAP }} nestedScrollEnabled alwaysBounceVertical={false} accessibilityRole="none">
        {reading}
      </ScrollView>
    </View>
  );
}

const scope = (version: ReplayHistoryVersion, entry: ReturnType<typeof replayEntryCopy>) => (version.coverage === 'FULL_SOURCE' ? entry.whole : entry.part);

/** The moment itself, under its position: what was left out before it, its message, and where the reader is. */
function MomentReading({ controller, store, version, moment, language, analysis, drawn, refusedByAdapter, presented, orientation }: {
  readonly controller: ReplayCompositeController; readonly store: CanonicalStore; readonly version: ReplayHistoryVersion;
  readonly moment: ReplayHistoryMoment; readonly language: ChromeLanguage;
  readonly analysis: ReplayAnalysisState | null; readonly drawn: boolean; readonly refusedByAdapter: boolean;
  readonly presented: ReplayMomentPresentation | null;
  /** The temporal and spatial sentences (S7-03): not on the playing Replay (CP2-A.1 correction round). */
  readonly orientation: boolean;
}) {
  const palette = usePalette();
  const words = replayCompositeCopy(language);
  const entry = replayEntryCopy(language);
  const writing = language === 'ar' ? 'rtl' : 'ltr';
  const derived = (role: 'metadata' | 'supporting') => ({ ...typeStyle(role), color: palette.tertiary, writingDirection: writing as 'rtl' | 'ltr', textAlign: readerSide(language) });
  const viewpoint = store.getState();
  // An original-audio moment is read by its own sound, with no text (0183 R-1; F-2 adds none): S8B-07 CP1-B F-1.
  const readable = version.viewing.state === 'VIEWABLE' && hasOwnReading(moment);

  return (
    <>
      {moment.omittedBefore > 0 ? (
        // PERCEPTIBLE_DISCONTINUITY_REQUIRED: the absence is named where it is, and nothing omitted is shown.
        <View testID="qandeel-replay-gap" accessible accessibilityLabel={words.gap(entry.count(moment.omittedBefore))}
          style={{ borderTopWidth: 1, borderBottomWidth: 1, borderStyle: 'dashed', borderColor: palette.tertiary, paddingVertical: 6 }}>
          <Text style={derived('supporting')}>{words.gap(entry.count(moment.omittedBefore))}</Text>
        </View>
      ) : null}

      {presented === null ? null : presented.before}
      {!readable ? (
        <NotViewable version={version} language={language} palette={palette} />
      ) : presented !== null ? (
        <PresentedSource moment={moment} text={moment.text} presented={presented} language={language} palette={palette} />
      ) : moment.text !== null ? (
        <SourceMessage moment={moment} text={moment.text} language={language} palette={palette} />
      ) : null}
      {/* REPLAY-RECOVERY-01 (the Product Owner's final decision 2, 2026-12-01): a spoken message whose recording can no
          longer be read is shown by its words, and the reader is told they are not its original audio (the approved
          RA-03). Its voice is never replaced. */}
      {readable && moment.voiceUnavailable ? (
        <Text testID="qandeel-replay-voice-unavailable" style={derived('supporting')}>{originalAudioText('RA-03', language)}</Text>
      ) : null}

      {readable && !orientation ? <AnalysisState analysis={analysis} refusedByAdapter={refusedByAdapter} language={language} onRetry={() => controller.retry()} /> : null}
      {readable && orientation ? (
        <View style={{ rowGap: 4 }}>
          <Text testID="qandeel-replay-temporal" style={derived('supporting')}>{temporalSentence(language, temporalLineModel(store).temporal)}</Text>
          {drawn ? (
            <Text testID="qandeel-replay-spatial" style={derived('supporting')}>
              {spatialSentence(language, { depth: viewpoint.camera.depth, atWorldViewpoint: !returnAvailability(viewpoint).worldReturnAvailable })}
            </Text>
          ) : null}
          <AnalysisState analysis={analysis} refusedByAdapter={refusedByAdapter} language={language} onRetry={() => controller.retry()} />
        </View>
      ) : null}
    </>
  );
}

function Position({ text, style }: { readonly text: string; readonly style: TextStyle }) {
  return <Text testID="qandeel-replay-position" style={style}>{text}</Text>;
}

/** The historical message exactly as it was committed, with its source identity and role. */
function SourceMessage({ moment, text, language, palette }: {
  readonly moment: ReplayHistoryMoment; readonly text: string; readonly language: ChromeLanguage; readonly palette: ConversationPalette;
}) {
  const turns = conversationCopy(language);
  const speaker = moment.sourceRole === 'USER' ? sharedCopy(language).you : turns.product;
  const name = moment.sourceRole === 'USER' ? turns.userTurnName(text) : turns.replyTurnName(text);
  const direction = paragraphDirection(text, readerDirection(language));
  return (
    <View testID="qandeel-replay-source" accessible accessibilityLabel={name} accessibilityLiveRegion="polite"
      style={{ backgroundColor: palette.field, borderRadius: 20, paddingHorizontal: 18, paddingVertical: 12, rowGap: 4 }}>
      <Text testID="qandeel-replay-speaker" style={{ ...typeStyle('metadata'), color: palette.secondary, writingDirection: readerDirection(language), textAlign: readerSide(language) }}>{speaker}</Text>
      {/* The committed text, byte for byte: no truncation, no line limit, no rewrite, no inserted mark. Its own direction
          (first strong character) is the text's, and it is aligned to its own start. */}
      <Text testID="qandeel-replay-text" style={{ ...typeStyle('body'), color: palette.primary, writingDirection: direction, textAlign: direction === 'rtl' ? 'right' : 'left' }}>{text}</Text>
    </View>
  );
}

/**
 * S8B-07 CP1-B (B2, B12): a clock-presented moment. The source surface holds who spoke and the clock's own line; the
 * transcript stands outside it, under its DERIVED caption, in supporting type and the second ink (the C-36 pattern), so
 * it is never taken for the source.
 */
function PresentedSource({ moment, text, presented, language, palette }: {
  readonly moment: ReplayHistoryMoment; readonly text: string | null; readonly presented: ReplayMomentPresentation;
  readonly language: ChromeLanguage; readonly palette: ConversationPalette;
}) {
  const turns = conversationCopy(language);
  const speaker = moment.sourceRole === 'USER' ? sharedCopy(language).you : turns.product;
  const direction = text === null ? readerDirection(language) : paragraphDirection(text, readerDirection(language));
  return (
    <View style={{ rowGap: 6 }}>
      <View testID="qandeel-replay-source" style={{ backgroundColor: palette.field, borderRadius: 20, paddingHorizontal: 18, paddingVertical: 12, rowGap: 4 }}>
        <Text testID="qandeel-replay-speaker" style={{ ...typeStyle('metadata'), color: palette.secondary, writingDirection: readerDirection(language), textAlign: readerSide(language) }}>{speaker}</Text>
        {presented.source ?? null}
      </View>
      {/* The DERIVED transcript only when the server gives one: none does today (F-2), and nothing stands in for it. */}
      {text === null ? null : (
        <View testID="qandeel-replay-derived" accessible accessibilityLabel={`${presented.caption} ${text}`} style={{ rowGap: 2 }}>
          <Text testID="qandeel-replay-derived-caption" style={{ ...typeStyle('metadata'), color: palette.secondary, writingDirection: readerDirection(language), textAlign: readerSide(language) }}>{presented.caption}</Text>
          <Text testID="qandeel-replay-derived-text" style={{ ...typeStyle('supporting'), color: palette.secondary, writingDirection: direction, textAlign: direction === 'rtl' ? 'right' : 'left' }}>{text}</Text>
        </View>
      )}
      {presented.beneath}
    </View>
  );
}

function NotViewable({ version, language, palette }: { readonly version: ReplayHistoryVersion; readonly language: ChromeLanguage; readonly palette: ConversationPalette }) {
  const words = replayCompositeCopy(language);
  const writing = language === 'ar' ? 'rtl' : 'ltr';
  const line = (testID: string, text: string, color: string) => (
    <Text testID={testID} style={{ ...typeStyle('body'), color, writingDirection: writing, textAlign: readerSide(language) }}>{text}</Text>
  );
  const { viewing } = version;
  return (
    <View testID="qandeel-replay-not-viewable" accessibilityLiveRegion="polite" style={{ rowGap: 6 }}>
      {viewing.notViewableClass === null ? null : line('qandeel-replay-not-viewable-reason', words.notViewable(viewing.notViewableClass), palette.primary)}
      {line('qandeel-replay-source-layer', viewing.sourceLayer === 'DEREFERENCEABLE' ? words.sourceLayerAvailable : words.sourceLayerUnavailable, palette.secondary)}
      {line('qandeel-replay-analytical-layer', viewing.analyticalLayer === 'SEALED_HISTORICAL_EVIDENCE' ? words.analyticalLayerSealed : words.analyticalLayerIncomplete, palette.secondary)}
      {line('qandeel-replay-no-analysis-without-text', words.noAnalysisWithoutText, palette.secondary)}
    </View>
  );
}

/** Why the Map is not drawn, when it is not. A failed read is said as a failure — never as an empty history. */
function AnalysisState({ analysis, refusedByAdapter, language, onRetry }: {
  readonly analysis: ReplayAnalysisState | null; readonly refusedByAdapter: boolean; readonly language: ChromeLanguage;
  readonly onRetry: () => void;
}) {
  const words = replayCompositeCopy(language);
  const entry = replayEntryCopy(language);
  if (analysis === null || analysis.status === 'LOADING') return <Busy />;
  if (analysis.status === 'AVAILABLE' && !refusedByAdapter) return null;
  if (analysis.status === 'FAILED') return <Refusal language={language} text={words.analysisFailed} onRetry={onRetry} testID="qandeel-replay-analysis-failed" />;
  if (analysis.status === 'NOT_CURRENTLY_AVAILABLE') {
    return <Refusal language={language} text={words.analysisNotCurrentlyAvailable} testID="qandeel-replay-analysis-not-currently-available" />;
  }
  // REPLAY-RECOVERY-01 (0209): no saved analysis at this moment - said with the APPROVED S7-03 row, and nothing drawn.
  if (analysis.status === 'NOT_ANALYZED') return <Refusal language={language} text={words.analyticalLayerIncomplete} testID="qandeel-replay-analysis-not-analyzed" />;
  return <Refusal language={language} text={entry.notAvailable} testID="qandeel-replay-analysis-not-available" />;
}

function Refusal({ language, text, onRetry, testID }: { readonly language: ChromeLanguage; readonly text: string; readonly onRetry?: () => void; readonly testID: string }) {
  const palette = usePalette();
  const writing = language === 'ar' ? 'rtl' : 'ltr';
  const retry = replayEntryCopy(language).tryAgain;
  return (
    <View testID={testID} accessibilityLiveRegion="polite" style={{ rowGap: 8, alignItems: readerSide(language) === 'right' ? 'flex-end' : 'flex-start' }}>
      <Text style={{ ...typeStyle('body'), color: palette.secondary, writingDirection: writing, textAlign: readerSide(language) }}>{text}</Text>
      {onRetry === undefined ? null : (
        <Control palette={palette} language={language} accessibilityLabel={retry} onPress={onRetry} testID={`${testID}-retry`}>
          <Text style={{ ...typeStyle('action'), color: palette.primary }}>{retry}</Text>
        </Control>
      )}
    </View>
  );
}

/** Reading, said only to assistive technology: there is no loading sentence. */
function Busy() {
  return <View testID="qandeel-replay-busy" accessible accessibilityState={{ busy: true }} style={{ minHeight: 24 }} />;
}

/** The band's own vertical padding, above the moment and above the bottom safe area. */
const BAND_PADDING = 10;
/** The space between the parts of a moment. */
const MOMENT_GAP = 10;
/** The space under the player's controls, as the controls space their own parts. */
const CONTROLS_GAP = 2;
/** Under one touch target, a bounded reading could not be scrolled by a finger: the band's own scroller reaches it. */
const MIN_READING = 44;
/** CP2-A.1 correction round (F-4): the reading's fixed room holds a message card of this many body lines. */
const READING_BODY_LINES = 3;
const CARD_PADDING = 12;
/** A pause frame's own chrome around its one line: two 1-point rules and 6 points of padding above and below. */
const FRAME_CHROME = 14;

/**
 * The fixed room of the moment's reading: one message card (its speaker line and three body lines) at this text size — or,
 * for a Replay read only by its own sound (`spoken`), one speaker's card and one pause frame (S8B-07 CP1-B's frame: two
 * dashed rules, 6 above and below, one supporting line) under it. Anything longer scrolls inside the room, as before.
 */
export function readingRoom(fontScale: number, spoken = false): number {
  const scale = Number.isFinite(fontScale) && fontScale > 0 ? fontScale : 1;
  if (spoken) return Math.ceil(2 * CARD_PADDING + MOMENT_GAP + FRAME_CHROME + (typeStyle('metadata').lineHeight + typeStyle('supporting').lineHeight) * scale);
  return Math.ceil(2 * CARD_PADDING + 4 + (typeStyle('metadata').lineHeight + READING_BODY_LINES * typeStyle('body').lineHeight) * scale);
}

function Band({ bottomInset, children }: { readonly bottomInset: number; readonly children: ReactNode }) {
  return <View style={{ paddingHorizontal: 16, paddingTop: BAND_PADDING, paddingBottom: bottomInset + BAND_PADDING }}>{children}</View>;
}

const bandPadding = (bottomInset: number) => BAND_PADDING + bottomInset + BAND_PADDING;

/**
 * The most the surface's chrome band can take for this rect — T-11's own plan, CHROME_ONLY and unmeasured, which is the
 * cap SHARED-VIS-01 sizes the measured band under. Read, never re-derived: the same pure plan the surface composes.
 */
function chromeBandCap(rect: { readonly width: number; readonly height: number }, insets: ReplayMomentCompositeProps['insets'], fontScale: number): number | null {
  const surface = presentationSurface({
    width: rect.width, height: rect.height, insetTop: insets.top, insetRight: insets.right, insetBottom: insets.bottom, insetLeft: insets.left, fontScale,
  });
  return surface === null ? null : recompositionPlan(surface, { support: 'CHROME_ONLY' }).support.chromePoints;
}

/*
 * RETIRED by REPLAY-RECOVERY-01 (0209 section 7b; the Product Owner's D-02 / D-03 and the architectural clarification of
 * 2026-12-01, principle 3): `ReplayPreviewLimit` said the S7-01 preview command's two refusals - MOMENT_NOT_SEALED (an
 * open head) and ANALYSIS_UNAVAILABLE (no sealed analysis). Neither is answered any longer: the open act opens the latest
 * message and a conversation whose analysis is pending or failed, with the moment's analysis HELD or ABSENT. The component
 * is removed, so no surface can fall back to either restriction.
 */
