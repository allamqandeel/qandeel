/**
 * W1A-01 (E2E-B-07) — the ONE depth pair of the reader's own world: Conversation ↔ Analysis.
 *
 * > **Integration connects owners. Integration does not replace owners.**
 *
 * Both depths are the SAME Session and the SAME runtime generation: the Conversation is the W1A-01
 * owner's surface over `runtime.conversation`, and the Analysis is the existing Living Analysis Map
 * composition, unchanged, over the same store, projection cache and live driver. Switching depth is
 * a local presentation choice — it dispatches nothing, writes no canonical state, pushes no route,
 * creates no Session and persists nothing (the T-13 recovery record is untouched, so after sign-in
 * or restart the reader lands in the Conversation, as the Product Owner approved for W1A-01).
 *
 * The boundary behaves as the G3 closure froze it: F2's symmetric appearance cross-fade in standard
 * motion, and under Reduced Motion no cross-fade — the same truth with no movement. The outgoing
 * depth stays opaque beneath while the incoming one resolves over it, so no third colour ever shows
 * through the fade. Only the incoming depth is interactive or exposed to assistive technology, and only once it is
 * drawn (QAN-BL-MOB-05): while it waits to be drawn, nothing takes a touch, and Back still returns.
 *
 * Android's system Back is the same act as the Analysis band's «المحادثة» / Conversation control: at
 * the Analysis depth it returns to the Conversation through the same boundary, and it pushes and pops
 * nothing. At the Conversation depth this owner does not listen for Back at all, so the platform's own
 * root behaviour is untouched — except while General Settings is shown (below).
 *
 * W3-01 — appearance and General Settings:
 *
 *   - the Conversation paints in the reader's effective appearance; the Analysis depth stands inside
 *     `AnalysisAppearanceScope`, so it is the same dark place under Dark, Light and System (P1 §12.2), and
 *     the boundary between them is F2's existing cross-fade, unchanged;
 *   - General Settings (P4-C1 S-B) opens from the Conversation's Personal row and is shown OVER the
 *     Conversation, which stays mounted — hidden from assistive technology and touch — so Back (the
 *     control or Android's system Back) returns to exactly the same Personal state. Opening it dispatches
 *     nothing, writes no canonical state, pushes no route, builds no Session and persists nothing. It is
 *     reachable only from the Conversation depth: never from the Analysis.
 *
 * W3-MEGA-U — ANDEEL Understanding (P1 §11, P4-C1 U-A):
 *
 *   - its entry stands on the same Personal row, at the reader's start edge, and opens the Understanding depth OVER
 *     the Conversation exactly as General Settings does: the Conversation stays mounted and out of reach, and Back
 *     (the control or Android's system Back) returns to exactly the same Personal state, in the same Session and
 *     runtime generation. It is not a route, a world, a Settings group or a Profile, and it is never reached from the
 *     Analysis;
 *   - "talk to ANDEEL about this" returns the reader to the Conversation carrying the item as a bounded context line
 *     above the composer. Nothing is written into the composer and nothing is sent.
 *
 * A3-01 — «النشاط» / Activity and in-app attention (P3 §3, §7, §8, §15):
 *
 *   - the ONE global Activity entry is handed to the Conversation's upper chrome, at the reader's START edge. Activity is
 *     not a World and not a depth: it opens OVER the Conversation exactly as General Settings does, and Back (the control
 *     or Android's system Back) returns to exactly the same place. The Analysis never receives the entry;
 *   - this owner's own state is the surface truth the attention law reads (`setSurface`): the Analysis depth, or the
 *     non-Analysis surface in front. Nothing here is a parallel navigation state;
 *   - the one ordinary Attention Strip is drawn only at the Conversation depth; inside the Analysis nothing ordinary is
 *     ever laid over the world, and leaving it re-evaluates current truth (at most one strip follows);
 *   - a Direct Entry (from a row, or the strip) is revalidated by the server first, and executed here only into a surface
 *     that exists: the Personal Conversation, ANDEEL Understanding, or General Settings.
 *
 * A3-02 — native Push (QAN-BL-NOTIF-01):
 *
 *   - a notification tap (running, or the one that launched the app) is the SAME Direct Entry as the strip's: the item id
 *     goes to Activity's `open`, revalidated NOW for the account signed in NOW (D38), and is executed here exactly as the
 *     strip's is. An item that is not this account's answers nothing and goes nowhere — no substitute (D39);
 *   - ANDEEL's permission education is drawn here, over whatever non-Analysis surface asked for it, and hands over to
 *     the real OS prompt; it is never drawn at the Analysis depth.
 *
 * S4-01 — the first production Global Switcher and the Shared World area (I-08A4 §3–§6; CW2-07 §4–§7, §19–§21):
 *
 *   - the switcher stands at the bottom of the non-Analysis Personal Conversation and of the Shared area, never in the
 *     Analysis, and never over Settings, Understanding or Activity. Switching is not pushing: it is a local presentation
 *     choice, it enters no Back history, writes no canonical state, pushes no route and builds no Session;
 *   - the Shared area is drawn OVER the Personal world, which stays mounted — out of reach of touch and assistive
 *     technology — so returning to it restores exactly the Personal state the reader left (camera, time, focus,
 *     Conversation), and nothing of it is handed to the Shared area: no Personal coordinate, time or focus can transfer;
 *   - the Shared area keeps its own viewer-scoped state in its own controller, so returning to it restores the World
 *     the reader was in — after its authority is resolved again, never before;
 *   - Back stays local: inside a World it returns to the Shared root; at the Shared root nothing here listens, so Back
 *     never silently returns to the Personal world.
 */
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { BackHandler, useWindowDimensions, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useFrameCallback, useSharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { mintPublicCommandId } from '../../public-authoring';
import {
  ANALYSIS_RETURN_BAR_MIN_HEIGHT,
  AnalysisReturnBar,
  ConversationSurface,
  DEPTH_CROSSFADE_MS,
  DEPTH_CROSSFADE_REDUCED_MOTION_MS,
  useReduceMotion,
  ConversationCatalogSurface, ConversationsEntry, type ConversationSwitchOutcome, OpeningRow, placeOpenings, THREAD_GUTTER,
} from '../../conversation';
import { orderThreadRows, useVoiceNoteSurface, VoiceNoteSettingsSection } from '../../voice-note';
import { saveExportVoices } from '../../settings/export-file';
import { ConversationOpening, FirstUseGate } from '../../account';
import { PreviousConversationControl } from '../start/StartNotices';
import { AnalysisAppearanceScope, AppearanceStatusBar } from '../../appearance';
import { SettingsSurface } from '../../settings';
import { CognitiveConsentScreen, consentScreenPlaceAllows, UnderstandingDiscussionStrip, UnderstandingEntry, UnderstandingSurface, type UnderstandingShareResult } from '../../understanding';
import { IntroductionsEntry, IntroductionsSurface, ProposalsSurface } from '../../introductions';
import { ActivityEntry, ActivitySurface, AttentionStrip, CallSafeStrip, ProactiveQuestion, type ProductSurface } from '../../activity';
import { CallLine, useCallSurface, type CallRecordCompanion } from '../../call';
import { CallRecordListening, createReplayAudioSurface, useVoicePassageSelection } from '../../original-audio';
import { PermissionEducationSheet } from '../../push';
import { createPreparedWorldsController, GlobalSwitcher, globalSwitcherHeight, SharedWorldArea, type SharedInviteSuggestion, type WorldArea } from '../../shared-world';
import { createReplyActionController, ReplyActionLine, routeReplyAction, type ReplyActionTarget } from '../../reply-action';
import { PublicWorldArea } from '../../public-world';
import { PublicShareEntry, usePublicShareSelection } from '../../public-share';
import { ReplayEntryControl, ReplayEntryMenu, ReplayNoticeLine, useReplaySelection, type ReplayEntryController } from '../../replay-entry';
import { ReplayAnalysisEntry, ReplayPlayer, type ReplayPlayerVideo } from '../../replay-player';
import { useReplayVideoEntry } from '../../replay-video';
import type { DirectEntryDestination, ExportVoiceSet } from '../../runtime-entry';
import type { ResponsiveInsets } from '../../responsive';
import type { ProductLocale } from '../locale/product-locale';
import type { IntegrationSessionRuntime, IntegrationSwitchTarget } from '../runtime/integration-runtime';
import { LivingAnalysisMap } from './LivingAnalysisMap';

export type WorldDepth = 'CONVERSATION' | 'ANALYSIS';

/** Where the reader lands in W1A-01, after sign-in and after every restart. Never persisted. */
export const LANDING_DEPTH: WorldDepth = 'CONVERSATION';

/** One frame at 60 Hz: the most a single rendered frame may advance the cross-fade. */
export const NOMINAL_FRAME_MS = 1000 / 60;

/**
 * One rendered frame's advance of the cross-fade: linear, and never more than one nominal frame.
 *
 * At a steady frame rate this IS F2's 200 ms linear fade (60 Hz: 12 frames; 120 Hz: 24). But a
 * time-based fade is only a claim about the clock, and the W1A-01 proof emulator showed the clock
 * winning: mounting the Analysis world (Skia map, Timeline, chrome) stalls the UI thread for ~265 ms,
 * the whole 200 ms elapsed inside the stall, and the first frame drawn was already at full opacity — a
 * cut. Pacing by rendered frames makes the fade stretch across a stall instead of being skipped by it,
 * so the reader always sees its intermediate frames.
 */
export function fadeStep(current: number, sinceLastFrameMs: number | null, durationMs: number): number {
  'worklet';
  const advance = Math.min(sinceLastFrameMs ?? NOMINAL_FRAME_MS, NOMINAL_FRAME_MS);
  const next = current + advance / durationMs;
  // Twelve sixtieths of a second are 200 ms; floating point must not turn them into thirteen frames.
  return next >= 1 - 1e-9 ? 1 : next;
}

export interface DepthCompositionProps {
  readonly runtime: IntegrationSessionRuntime;
  readonly locale: ProductLocale;
  readonly insets: ResponsiveInsets;
  readonly fontScale: number;
  readonly envelope: { readonly width: number; readonly height: number };
  /**
   * W3-01 (E2E-D-07): this device's Sign out — the frozen auth authority's own, handed down unchanged.
   * Without it (a composition rendered on its own) the Personal row offers no Settings entry.
   */
  readonly onSignOut?: () => Promise<unknown>;
  /**
   * COSMOS E-2 corrections, Slice B (the Product Owner's D-2): the integration owner's conversation switch. Without it
   * (a composition rendered on its own) the Conversation offers no conversations entry.
   */
  readonly onSwitchConversation?: (target: IntegrationSwitchTarget) => Promise<ConversationSwitchOutcome>;
}

/**
 * R3 WP6: the Replay entry's one line over the Analysis, under its top band: a Replay asked for here that could not open was
 * said only in the Conversation. Leaving the Analysis takes it away.
 */
function AnalysisReplayNotice({ controller, language, insets, top }: { readonly controller: ReplayEntryController; readonly language: ProductLocale['language']; readonly insets: { readonly left: number; readonly right: number }; readonly top: number }) {
  useEffect(() => () => controller.dismissNotice(), [controller]);
  return (
    <View style={{ position: 'absolute', left: 0, right: 0, top }} pointerEvents="box-none">
      <ReplayNoticeLine controller={controller} language={language} insets={insets} />
    </View>
  );
}

export function DepthComposition({ runtime, locale, insets, fontScale, envelope, onSignOut, onSwitchConversation }: DepthCompositionProps) {
  // The safe-area edges as numbers: T-11's inset type allows an absent edge, which is zero.
  const edges = useMemo(
    () => ({ top: insets.top ?? 0, right: insets.right ?? 0, bottom: insets.bottom ?? 0, left: insets.left ?? 0 }),
    [insets.top, insets.right, insets.bottom, insets.left],
  );
  // SEMANTIC-ZOOM-RICHNESS-01 CP-2 E-A: a conversation opened from a topic is composed in its analysis (the topic's landing
  // waits for it); every other opening lands in the Conversation, as before.
  const [depth, setDepth] = useState<WorldDepth>(() => (runtime.analysisLanding.peek(runtime.bundle.sessionId) !== null ? 'ANALYSIS' : LANDING_DEPTH));
  const [openedAt] = useState(depth);
  const [leaving, setLeaving] = useState<WorldDepth | null>(null);
  // Focus follows the reader across the boundary only when THEY crossed it, never on first arrival.
  const [crossed, setCrossed] = useState(false);
  // W3-01 — General Settings, a local presentation choice over the Personal Conversation. `returned` moves
  // the screen reader back to the entry only when the reader came back from Settings.
  const [settingsShown, setSettingsShown] = useState(false);
  const [returnedFromSettings, setReturnedFromSettings] = useState(false);
  // W3-MEGA-U — the Understanding depth, the same kind of local presentation choice as Settings.
  const [understandingShown, setUnderstandingShown] = useState(false);
  const [returnedFromUnderstanding, setReturnedFromUnderstanding] = useState(false);
  // S6-01 — the Introductions preparation, the same kind of local presentation choice as Understanding.
  const [introductionsShown, setIntroductionsShown] = useState(false);
  const [returnedFromIntroductions, setReturnedFromIntroductions] = useState(false);
  // S6-04 — the private proposals space, opened from inside the Introductions experience; Back returns to it.
  const [proposalsShown, setProposalsShown] = useState(false);
  const [returnedFromProposals, setReturnedFromProposals] = useState(false);
  // A3-01 — Activity, the same kind of local presentation choice; Settings may open over it on its own page.
  const [activityShown, setActivityShown] = useState(false);
  const [returnedFromActivity, setReturnedFromActivity] = useState(false);
  const [settingsPage, setSettingsPage] = useState<'NOTIFICATIONS' | 'INTERACTION_PREFERENCES' | undefined>(undefined);
  // S4-01 — the area in front: the Personal world, the Shared area or (S5-01) the Public area. A local presentation
  // choice; never persisted, so a restart always lands on the Personal world and no restored value is ever authority.
  const [area, setArea] = useState<WorldArea>('MY_WORLD');
  const [bandHeight, setBandHeight] = useState(edges.top + ANALYSIS_RETURN_BAR_MIN_HEIGHT);
  // S7-04 — the Replay player's passage, over the depth the reader came from. Its visibility is the player's own state
  // (one per runtime generation), never a second navigation state here: a new generation's player starts closed.
  const replayPlayer = runtime.replayPlayer;
  // S8B-07 CP1-B (Sheet B): the player's original-audio surface, for the versions its clock source times.
  const replayAudioSurface = useMemo(() => createReplayAudioSurface(runtime.replayAudio, replayPlayer), [runtime.replayAudio, replayPlayer]);
  // S8B-07 CP2-B G-1: «إنشاء فيديو» in the player bar; absent (no Replay Media origin): exactly the CP2-A player.
  const replayVideo = runtime.replayVideo;
  const replayVideoEntry = useMemo((): ReplayPlayerVideo | undefined => (replayVideo === null ? undefined
    : { useEntry: (view, stageClock, language) => useReplayVideoEntry(replayVideo, view, stageClock, language) }), [replayVideo]);
  const playerOpen = useSyncExternalStore(replayPlayer.subscribe, () => replayPlayer.getState().open !== null);
  // ISR-01 (DEC-01): the consent is read once this generation is shown; the screen asks only when the server says so.
  const cognitiveConsent = runtime.cognitiveConsent;
  useEffect(() => {
    cognitiveConsent.refresh();
  }, [cognitiveConsent]);
  const agreed = useSyncExternalStore(cognitiveConsent.subscribe, () => cognitiveConsent.getState().view?.state === 'GRANTED_CURRENT');
  const activityPreferences = runtime.activityPreferences;
  useEffect(() => {
    if (agreed && onSignOut !== undefined) activityPreferences.start();
  }, [agreed, activityPreferences, onSignOut]);
  const reduceMotion = useReduceMotion();
  const incoming = useSharedValue(1);
  const incomingStyle = useAnimatedStyle(() => ({ opacity: incoming.get() }));

  const settle = useCallback(() => setLeaving(null), []);

  // The incoming depth is mounted by the switch itself, and mounting it (the whole Analysis world, or
  // the Conversation's history) can take longer than the fade. Started at the press, the fade's clock
  // would run out before the incoming depth's first frame, and the reader would see a cut (found on the
  // W1A-01 proof emulator). So the fade starts only once the incoming depth is actually drawn: the
  // Conversation on its first layout, and the Analysis world when `LivingAnalysisMap` reports its real
  // first state — its own first layout is an empty measuring pass, and fading that in was still a cut
  // (found on the W1A-01 proof emulator too). There is no timeout that could start the fade earlier:
  // until the Analysis is drawn, the Conversation stays visible beneath it, and Back still returns.
  const pendingFade = useRef<number | null>(null);
  // QAN-BL-MOB-05: while the incoming depth is not drawn yet it is mounted at zero opacity OVER the visible one, so it
  // takes no touch and is hidden from assistive technology until its fade begins: nothing the reader cannot see answers
  // a tap, and no tap lands on a control drawn somewhere else (found on HONOR: the call rail answered 400 px below).
  const [awaitingDraw, setAwaitingDraw] = useState(false);
  // The running fade's duration; zero when no fade is running. Read on the UI runtime per frame.
  const fading = useSharedValue(0);
  // Symmetric and linear: an appearance change is not a meaning event, so it has no rise and no settle.
  // Paced by rendered frames (see `fadeStep`), so a stalled UI thread stretches it and never skips it.
  const fadeFrames = useFrameCallback((frame) => {
    'worklet';
    const duration = fading.get();
    if (duration <= 0) return;
    const next = fadeStep(incoming.get(), frame.timeSincePreviousFrame, duration);
    incoming.set(next);
    if (next >= 1) {
      fading.set(0);
      scheduleOnRN(settle);
    }
  }, false);
  // Frames are only watched while a fade runs.
  useEffect(() => {
    if (leaving === null) fadeFrames.setActive(false);
  }, [fadeFrames, leaving]);
  const beginFade = useCallback(() => {
    const duration = pendingFade.current;
    if (duration === null) return;
    pendingFade.current = null;
    setAwaitingDraw(false);
    fading.set(duration);
    fadeFrames.setActive(true);
  }, [fadeFrames, fading]);

  const cross = useCallback(
    (to: WorldDepth) => {
      if (to === depth) return;
      setCrossed(true);
      setReturnedFromSettings(false);
      setReturnedFromUnderstanding(false);
      const duration = reduceMotion ? DEPTH_CROSSFADE_REDUCED_MOTION_MS : DEPTH_CROSSFADE_MS;
      // A fade still running toward the other depth stops here; its frames are not reused.
      fading.set(0);
      if (duration <= 0) {
        // Reduced Motion: a cut. The new depth is simply there.
        pendingFade.current = null;
        setAwaitingDraw(false);
        incoming.set(1);
        setLeaving(null);
        setDepth(to);
        return;
      }
      // A Conversation that is still mounted (the reader turned back mid-fade) is drawn and will not lay
      // out again, so its fade starts now. The Analysis never starts here: turning back to it re-arms
      // its composition report, which fires only once it is actually drawn (see `beginFade`).
      const conversationStillMounted = to === 'CONVERSATION' && leaving === to;
      incoming.set(0);
      setLeaving(depth);
      setDepth(to);
      pendingFade.current = duration;
      setAwaitingDraw(true);
      if (conversationStillMounted) beginFade();
    },
    [beginFade, depth, fading, incoming, leaving, reduceMotion],
  );

  // COSMOS-INT-01 Slice D CP3 (§19.6, SD-5): the Personal Detail Sheet's step of the ONE Back handler below. The
  // composition hands it over while it is mounted; it answers `true` when it dismissed the PEEK (presentation only).
  const sheetBack = useRef<(() => boolean) | null>(null);
  const registerSheetBack = useCallback((back: (() => boolean) | null) => { sheetBack.current = back; }, []);

  // Android system Back at the Analysis depth is the return to the Conversation. Registered only
  // while Analysis is the depth, so at the Conversation Back reaches the platform exactly as before.
  // Slice D CP3: an open PEEK is dismissed first (that Back is spent); otherwise the return, unchanged.
  useEffect(() => {
    if (depth !== 'ANALYSIS') return undefined;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (sheetBack.current?.() === true) return true;
      cross('CONVERSATION');
      return true;
    });
    return () => subscription.remove();
  }, [cross, depth]);

  const openSettings = useCallback(() => {
    setReturnedFromSettings(false);
    setSettingsPage(undefined);
    setSettingsShown(true);
  }, []);
  const closeSettings = useCallback(() => {
    setSettingsShown(false);
    setSettingsPage(undefined);
    setReturnedFromSettings(true);
  }, []);
  // Android system Back while Settings is shown is Settings' own Back, and nothing else.
  useEffect(() => {
    if (!settingsShown) return undefined;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      closeSettings();
      return true;
    });
    return () => subscription.remove();
  }, [closeSettings, settingsShown]);

  const openUnderstanding = useCallback(() => {
    setReturnedFromUnderstanding(false);
    setUnderstandingShown(true);
  }, []);
  const closeUnderstanding = useCallback(() => {
    setUnderstandingShown(false);
    setReturnedFromUnderstanding(true);
  }, []);
  // After "talk to ANDEEL about this" the reader is back in the Conversation; the context line announces itself.
  const talkedAboutItem = useCallback(() => {
    setUnderstandingShown(false);
    setReturnedFromUnderstanding(false);
  }, []);
  // Android system Back while Understanding is shown is its own Back, and nothing else.
  useEffect(() => {
    if (!understandingShown) return undefined;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      closeUnderstanding();
      return true;
    });
    return () => subscription.remove();
  }, [closeUnderstanding, understandingShown]);

  // S6-01 — the Introductions preparation over the Conversation. Back returns to exactly where the reader was.
  const openIntroductions = useCallback(() => {
    setReturnedFromIntroductions(false);
    setIntroductionsShown(true);
  }, []);
  const closeIntroductions = useCallback(() => {
    setProposalsShown(false);
    setIntroductionsShown(false);
    setReturnedFromIntroductions(true);
  }, []);
  const openProposals = useCallback(() => {
    setReturnedFromProposals(false);
    setProposalsShown(true);
  }, []);
  const closeProposals = useCallback(() => {
    setProposalsShown(false);
    setReturnedFromProposals(true);
  }, []);
  // Android system Back while the preparation is shown is its own Back (its editors take it first), and nothing else.
  useEffect(() => {
    if (!introductionsShown) return undefined;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      closeIntroductions();
      return true;
    });
    return () => subscription.remove();
  }, [closeIntroductions, introductionsShown]);

  // COSMOS E-2 Slice B — the conversation catalog over the Conversation, the same kind of local presentation choice.
  const [conversationsShown, setConversationsShown] = useState(false);
  const openConversations = useCallback(() => {
    replayPlayer.close();
    setConversationsShown(true);
  }, [replayPlayer]);
  const closeConversations = useCallback(() => setConversationsShown(false), []);
  useEffect(() => {
    if (!conversationsShown) return undefined;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      closeConversations();
      return true;
    });
    return () => subscription.remove();
  }, [closeConversations, conversationsShown]);
  // A switch replaces the runtime generation: the list closes with the conversation it was opened over.
  useEffect(() => () => setConversationsShown(false), [runtime]);

  // A3-01 — Activity over the Conversation. Back returns to exactly where the reader was.
  const openActivity = useCallback(() => {
    // S7-04: Activity is not entered from beneath the Replay passage; the passage closes first.
    replayPlayer.close();
    setReturnedFromActivity(false);
    setActivityShown(true);
  }, [replayPlayer]);
  const closeActivity = useCallback(() => {
    setActivityShown(false);
    setReturnedFromActivity(true);
  }, []);
  useEffect(() => {
    if (!activityShown || settingsShown) return undefined;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      closeActivity();
      return true;
    });
    return () => subscription.remove();
  }, [activityShown, closeActivity, settingsShown]);
  const openNotificationSettings = useCallback(() => {
    setReturnedFromSettings(false);
    setSettingsPage('NOTIFICATIONS');
    setSettingsShown(true);
  }, []);

  // S6-07 — the one Introduction World a Direct Entry opens in the Shared area (a new value for every entry).
  const [introductionEntry, setIntroductionEntry] = useState<{ readonly worldId: string; readonly n: number } | null>(null);
  const introductionEntries = useRef(0);
  // ISR-01 Stage 6B: every landing on what ANDEEL began here takes the thread to its newest words.
  const [openingLandings, setOpeningLandings] = useState(0);
  // A revalidated Direct Entry, executed only into a Product surface that exists (D38–D43).
  const enter = useCallback((destination: DirectEntryDestination) => {
    // A Direct Entry leaves the Replay passage first: the surface it opens is never beneath it.
    replayPlayer.close();
    setIntroductionsShown(false);
    setActivityShown(false);
    setReturnedFromActivity(false);
    if (destination.kind === 'SHARED_WORLD') {
      // S4-04 — the exact World, never a guessed one: the Shared area opens it through its OWN entry authority, which
      // resolves it again now and shows only the neutral transition shell until ALLOW (a refusal is one neutral state).
      // The Personal world is not touched, and no navigation history is manufactured: Back inside the area is the
      // Shared local law (the World → the Shared root).
      setSettingsShown(false);
      setUnderstandingShown(false);
      cross('CONVERSATION');
      runtime.sharedWorld.openWorld(destination.worldId);
      setArea('SHARED_WORLD');
      return;
    }
    if (destination.kind === 'PUBLIC_WORLD') {
      // S5-04 — the exact Public context, never a guessed one: the Public area opens it through its OWN entry authority,
      // which resolves the verdict again now; the field then asks the server for exactly this Experience (or the
      // workspace for the reader's own Experience's relations). A refusal or a stale target opens nothing in its place.
      // The Personal world is not touched; Back inside the area is the Public local law (discussion → panel → field).
      setSettingsShown(false);
      setUnderstandingShown(false);
      cross('CONVERSATION');
      runtime.publicWorld.enterAt(destination.target);
      setArea('PUBLIC_WORLD');
      return;
    }
    if (destination.kind === 'INTRODUCTIONS') {
      // S6-07 — the exact Introductions context, never a guessed one: an Introduction World opens on its own surface in
      // the Shared area (where the reader finds it), which reads that World again now and shows the neutral unavailable
      // state if it is no longer theirs; a delivered proposal opens the «مقترحات التعارف» space, which reads the
      // reader's proposals again. Nothing else is opened in their place, and the Personal world is not touched.
      setSettingsShown(false);
      setUnderstandingShown(false);
      cross('CONVERSATION');
      if (destination.target.kind === 'WORLD') {
        introductionEntries.current += 1;
        setIntroductionEntry({ worldId: destination.target.worldId, n: introductionEntries.current });
        setArea('SHARED_WORLD');
        return;
      }
      setArea('MY_WORLD');
      setReturnedFromIntroductions(false);
      setIntroductionsShown(true);
      setReturnedFromProposals(false);
      setProposalsShown(true);
      return;
    }
    setArea('MY_WORLD');
    if (destination.kind === 'PERSONAL_CONVERSATION') {
      setSettingsShown(false);
      setUnderstandingShown(false);
      setConversationsShown(false);
      cross('CONVERSATION');
      // ISR-01 Stage 6B: the conversation ANDEEL began. This one: its newest words are read and shown. Another: the ONE switch.
      if (destination.sessionId !== undefined) {
        if (destination.sessionId.toLowerCase() !== runtime.bundle.sessionId.toLowerCase()) void onSwitchConversation?.({ kind: 'OPEN', sessionId: destination.sessionId });
        else {
          runtime.conversation.ensureHistory();
          setOpeningLandings((n) => n + 1);
        }
      }
    } else if (destination.kind === 'QANDEEL_UNDERSTANDING') {
      setSettingsShown(false);
      cross('CONVERSATION');
      setUnderstandingShown(true);
    } else {
      setUnderstandingShown(false);
      cross('CONVERSATION');
      setSettingsPage(destination.section === 'NOTIFICATIONS' ? 'NOTIFICATIONS' : undefined);
      setSettingsShown(true);
    }
  }, [cross, replayPlayer, runtime.sharedWorld, runtime.publicWorld, runtime.bundle.sessionId, runtime.conversation, onSwitchConversation]);

  // The surface truth the attention law reads: the composition's own state, never a second navigation state.
  // S7-04: the Replay passage is an Analysis surface for the attention law (no ordinary attention over it).
  const surface: ProductSurface = depth === 'ANALYSIS' || playerOpen ? 'ANALYSIS'
    : settingsShown ? 'SETTINGS' : understandingShown ? 'UNDERSTANDING' : introductionsShown ? 'INTRODUCTIONS' : activityShown ? 'ACTIVITY' : area === 'SHARED_WORLD' ? 'SHARED_WORLD' : area === 'PUBLIC_WORLD' ? 'PUBLIC_WORLD' : 'CONVERSATION';
  const attention = runtime.attention;
  useEffect(() => {
    attention.start();
  }, [attention]);
  useEffect(() => {
    attention.setSurface(surface);
  }, [attention, surface]);
  const { strip } = useSyncExternalStore(attention.subscribe, attention.getState);
  // ONE revalidated Direct Entry for an Activity item, whatever surfaced it (the strip, or a native notification).
  const enterItem = useCallback(async (itemId: string) => {
    const outcome = await runtime.activityFeed.open(itemId);
    if (outcome.kind === 'ENTER') enter(outcome.destination);
    else if ((outcome.kind === 'STALE' || outcome.kind === 'UNAVAILABLE') && outcome.fallback !== null) enter(outcome.fallback);
    // GONE: not this account's item (or no longer there). Nothing is opened in its place (D39).
    else if (outcome.kind !== 'GONE') openActivity();
  }, [enter, openActivity, runtime.activityFeed]);
  const enterFromStrip = useCallback(async () => {
    const taken = attention.takeStrip();
    if (taken === null) return;
    await enterItem(taken.item.id);
  }, [attention, enterItem]);

  // A3-02 — a native notification tap waits here until this world can take it, then takes it ONCE.
  const entries = runtime.notificationEntries;
  useEffect(() => {
    if (onSignOut === undefined) return undefined;
    const consume = () => {
      const tap = entries.take();
      if (tap === null) return;
      void runtime.push.recordOpened(tap.itemId);
      void enterItem(tap.itemId);
    };
    // A tap that arrived before this world existed (cold start) is taken as soon as it is drawn; later ones as they come.
    void Promise.resolve().then(consume);
    return entries.subscribe(consume);
  }, [entries, enterItem, onSignOut, runtime.push]);
  // S4-04 — a Shared World link waits here the same way, then enters through the same Shared Direct Entry, ONCE.
  const links = runtime.sharedLinks;
  useEffect(() => {
    if (onSignOut === undefined) return undefined;
    const consume = () => {
      const worldId = links.take();
      if (worldId !== null) enter({ kind: 'SHARED_WORLD', worldId });
    };
    void Promise.resolve().then(consume);
    return links.subscribe(consume);
  }, [links, enter, onSignOut]);
  // S5-01 — a `andeel://public` link waits here the same way, then enters through the SAME Public entry controller as the
  // switcher, ONCE: the area's mount (or, already in it, a fresh enter) resolves the entry verdict NOW. The link is never
  // authority, and nothing of the Personal world or the Shared area is touched.
  const publicLinks = runtime.publicLinks;
  const areaRef = useRef(area);
  useEffect(() => {
    areaRef.current = area;
  }, [area]);
  const publicWorld = runtime.publicWorld;
  useEffect(() => {
    if (onSignOut === undefined) return undefined;
    const consume = () => {
      if (!publicLinks.take()) return;
      replayPlayer.close();
      setIntroductionsShown(false);
      setActivityShown(false);
      setReturnedFromActivity(false);
      setSettingsShown(false);
      setUnderstandingShown(false);
      cross('CONVERSATION');
      if (areaRef.current === 'PUBLIC_WORLD') publicWorld.enter();
      setArea('PUBLIC_WORLD');
    };
    void Promise.resolve().then(consume);
    return publicLinks.subscribe(consume);
  }, [publicLinks, publicWorld, cross, onSignOut, replayPlayer]);
  // S8A-05 CP2 — «شارك في العالم العام»: a private topic draft made from this conversation or from a «فهم قنديل» item is
  // opened in Public World, through the SAME Public entry (its verdict is asked again on mount). The area's mount closes
  // whatever the compose controller held, and a child's effects run before its parent's, so the draft is opened here,
  // after the area is in front. Nothing of the Personal world is touched.
  const [pendingPublicDraft, setPendingPublicDraft] = useState<string | null>(null);
  const openPublicDraft = useCallback((draftId: string) => {
    replayPlayer.close();
    setIntroductionsShown(false);
    setActivityShown(false);
    setReturnedFromActivity(false);
    setSettingsShown(false);
    setUnderstandingShown(false);
    cross('CONVERSATION');
    setPendingPublicDraft(draftId);
    if (areaRef.current === 'PUBLIC_WORLD') publicWorld.enter();
    setArea('PUBLIC_WORLD');
  }, [cross, publicWorld, replayPlayer]);
  useEffect(() => {
    if (pendingPublicDraft === null || area !== 'PUBLIC_WORLD' || depth !== 'CONVERSATION') return;
    publicWorld.compose?.openDraft(pendingPublicDraft);
    // Cleared after the effect (as the Public link above is consumed), and only if no newer draft is waiting.
    void Promise.resolve().then(() => setPendingPublicDraft((current) => (current === pendingPublicDraft ? null : current)));
  }, [area, depth, pendingPublicDraft, publicWorld]);
  // RECOVERY-01 Task 9 (WP-D) — what a reply of ANDEEL's prepared, opened by the reader's tap, through the existing
  // surfaces only: the server re-checked it now and answered what to open; every invitation, draft, Replay or export keeps
  // its own confirmation there. A drafted name, purpose, title or text is only ever shown to edit; nothing is sent.
  const [inviteSuggestion, setInviteSuggestion] = useState<SharedInviteSuggestion | null>(null);
  const inviteSuggestions = useRef(0);
  const [pendingPublicWords, setPendingPublicWords] = useState<{ readonly title: string; readonly text: string } | null>(null);
  useEffect(() => {
    if (pendingPublicWords === null || area !== 'PUBLIC_WORLD' || depth !== 'CONVERSATION') return;
    // As for a shared draft above: the area's mount closed the compose controller, so the words are opened after it.
    publicWorld.compose?.newDraftWith(pendingPublicWords);
    void Promise.resolve().then(() => setPendingPublicWords((current) => (current === pendingPublicWords ? null : current)));
  }, [area, depth, pendingPublicWords, publicWorld]);
  const replayEntryOwner = runtime.replayEntry;
  const sessionId = runtime.bundle.sessionId;
  const executeReplyAction = useCallback((target: ReplyActionTarget): boolean => {
    // An action belongs to the conversation it was prepared in; nothing else is opened in its place.
    if (target.sessionId.toLowerCase() !== sessionId.toLowerCase()) return false;
    // v1.1: an action pointing into another conversation opens only where this device can switch conversations.
    if (target.targetSessionId !== null && target.targetSessionId.toLowerCase() !== sessionId.toLowerCase() && onSwitchConversation === undefined) return false;
    // The reply-action owner maps the action to its surface; this composition only supplies the existing surfaces.
    const personal = (detail?: () => void) => () => {
      setArea('MY_WORLD');
      cross('CONVERSATION');
      detail?.();
    };
    return routeReplyAction(target, {
      prepare: () => {
        replayPlayer.close();
        setIntroductionsShown(false);
        setProposalsShown(false);
        setActivityShown(false);
        setReturnedFromActivity(false);
        setSettingsShown(false);
        setUnderstandingShown(false);
        setConversationsShown(false);
      },
      conversations: personal(openConversations),
      // v1.1 (D-T9-2): a conversation or a topic the SERVER resolved. This conversation: the reader is returned to it (the
      // depth owner dispatches nothing - W1A-01 §6); a topic here lands through the analysis landing. Another of the
      // reader's conversations: the ONE conversation switch, which stands on the moment itself.
      conversation: ({ sessionId: target, sp }) => {
        if (target.toLowerCase() === sessionId.toLowerCase()) personal()();
        else void onSwitchConversation?.({ kind: 'OPEN', sessionId: target, sp });
      },
      topic: ({ sessionId: target, sp, threadId }) => {
        if (target.toLowerCase() === sessionId.toLowerCase()) {
          runtime.analysisLanding.put({ sessionId: target, sp, threadId, back: null });
          setArea('MY_WORLD');
          cross('ANALYSIS');
        } else void onSwitchConversation?.({ kind: 'OPEN', sessionId: target, sp, land: { sp, threadId, back: null } });
      },
      myWorld: () => {
        setArea('MY_WORLD');
        cross('ANALYSIS');
      },
      understanding: personal(openUnderstanding),
      replyPreferences: personal(() => {
        setReturnedFromSettings(false);
        setSettingsPage('INTERACTION_PREFERENCES');
        setSettingsShown(true);
      }),
      introductions: personal(openIntroductions),
      sharedInvite: (suggestion) => {
        // The invitation at the Shared root, with the suggestion beside it; the reader enters the Shared ID and sends it.
        cross('CONVERSATION');
        runtime.sharedWorld.toRoot();
        inviteSuggestions.current += 1;
        setInviteSuggestion({ n: inviteSuggestions.current, ...suggestion });
        setArea('SHARED_WORLD');
      },
      canDraftPublic: () => publicWorld.compose != null,
      publicDraft: (words) => {
        cross('CONVERSATION');
        setPendingPublicWords(words);
        if (areaRef.current === 'PUBLIC_WORLD') publicWorld.enter();
        setArea('PUBLIC_WORLD');
      },
      // The Replay opens in the player; its video is created there, by the reader, as for any Replay.
      replay: (parts, of) => {
        if (parts !== null && of.toLowerCase() !== sessionId.toLowerCase()) {
          // A part of another of the reader's conversations: opened there once it is composed (prepared-replay.ts).
          void onSwitchConversation?.({ kind: 'OPEN', sessionId: of, replay: { parts } });
          return;
        }
        setArea('MY_WORLD');
        cross('CONVERSATION');
        if (parts === null) replayEntryOwner.openWhole('CONVERSATION');
        else replayEntryOwner.openPrepared(parts);
      },
      // A part the reply named that the server could not find exactly: the reader chooses it, in this conversation.
      choosePart: () => {
        setArea('MY_WORLD');
        cross('CONVERSATION');
        replayEntryOwner.choosePart();
      },
    });
  }, [sessionId, publicWorld, replayPlayer, cross, openConversations, openUnderstanding, openIntroductions, runtime.sharedWorld, runtime.store,
    runtime.analysisLanding, onSwitchConversation, replayEntryOwner]);
  // v1.1: a prepared part of THIS conversation carried here by a switch, opened once (the server checks it again).
  useEffect(() => {
    const prepared = runtime.preparedReplay.take(sessionId);
    if (prepared === null) return;
    if ('parts' in prepared) replayEntryOwner.openPrepared(prepared.parts);
    // R3 WP6: from a topic or its evidence, over the depth this conversation opened at (a topic's landing opens its analysis).
    else replayEntryOwner.openFrom(openedAt, prepared.startAt);
  }, [runtime.preparedReplay, sessionId, replayEntryOwner, openedAt]);
  const replyActionApi = runtime.replyActions ?? null;
  const replyActions = useMemo(() => (replyActionApi === null ? null : createReplyActionController({ api: replyActionApi, isCurrent: () => true })), [replyActionApi]);
  // The composition's current surfaces open what the server answered; bound after render, never read during it.
  useEffect(() => {
    replyActions?.bindExecute(executeReplyAction);
    return () => replyActions?.bindExecute(null);
  }, [replyActions, executeReplyAction]);
  // RECOVERY-01 Task 9 v1.1 (D-T9-1): the reader's kept Shared World suggestions, on the same identity-bound transport.
  const preparedWorlds = useMemo(() => (replyActionApi === null ? null : createPreparedWorldsController({ port: replyActionApi, isCurrent: () => true })), [replyActionApi]);
  const publicShare = runtime.publicShare;
  const shareHandoff = useSyncExternalStore(publicShare?.subscribe ?? noSubscribe, () => publicShare?.getState().handoff ?? null);
  useEffect(() => {
    if (shareHandoff === null || publicShare === null) return;
    publicShare.takeHandoff();
    void Promise.resolve().then(() => openPublicDraft(shareHandoff));
  }, [shareHandoff, publicShare, openPublicDraft]);
  const shareUnderstanding = useCallback(async (ref: string, revision: string): Promise<UnderstandingShareResult> => {
    const compose = publicWorld.compose;
    if (compose === null) return 'FAILED';
    const result = await compose.createFromSource({ kind: 'UNDERSTANDING', ref, revision });
    if (result.kind === 'CREATED') {
      openPublicDraft(result.draftId);
      return 'OPENED';
    }
    return result.kind === 'REFUSED' && (result.outcome === 'CHANGED' || result.outcome === 'ABSENT' || result.outcome.startsWith('UNDERSTANDING_'))
      ? 'CHANGED' : 'FAILED';
  }, [publicWorld, openPublicDraft]);
  const push = runtime.push;
  const { education, permission } = useSyncExternalStore(push.subscribe, push.getState);
  // S4-04 — P3 §11 / A3-02 G-12: the first LEGITIMATE Shared entry (a World's entry verdict is ALLOW, the reader is in
  // the Shared area) is a moment for the existing education — never at launch, never on a refused entry, and offered
  // once per world; whether it may appear at all stays the push controller's own rule (the reader's "Not now" is kept).
  const sharedEntry = useSyncExternalStore(runtime.sharedWorld.subscribe, () => runtime.sharedWorld.getState().entry.status);
  const sharedEducationOffered = useRef(false);
  useEffect(() => {
    if (sharedEducationOffered.current || onSignOut === undefined || area !== 'SHARED_WORLD' || sharedEntry !== 'ALLOW' || permission === 'UNKNOWN') return;
    sharedEducationOffered.current = true;
    push.offer('SHARED_FIRST_ENTRY');
  }, [area, sharedEntry, permission, push, onSignOut]);

  // S4-01 — the switcher's band is reserved at the Conversation depth whenever the world can switch, so opening and
  // closing an overlay never re-lays the Conversation out.
  // Slice E D-3: the band follows the plate's height at the reader's text size (the accepted 56 up to iOS xxxL).
  const switcherBand = onSignOut === undefined ? 0 : globalSwitcherHeight(fontScale) + 1;
  const conversationInsets = useMemo(() => ({ ...edges, bottom: edges.bottom + switcherBand }), [edges, switcherBand]);
  const shared = runtime.sharedWorld;
  // S7-02 — the Personal Replay entry: an action on THIS conversation, in the Personal world only, beside the depth control.
  // S8B-07 CP1-B (B1a – B1c): the same selection; a multi-unit voice turn's one mark carries RA-16, and RA-13 under it.
  const replaySelection = useVoicePassageSelection(
    useReplaySelection(runtime.replayEntry, runtime.conversation, locale.language, conversationInsets), runtime.replayEntry, runtime.conversation, locale.language,
  );
  // S8A-05 CP2 — choosing messages to share is the same selection seam; one selection at a time (the newer one stands).
  const shareSelection = usePublicShareSelection(publicShare, runtime.conversation, locale.language, conversationInsets);
  const sharing = shareSelection !== null;
  const replaying = replaySelection !== null;
  // S8B-03 — Voice Notes, in the Personal world's conversation only. Leaving the conversation screen in any way (the
  // depth, a destination, another world, a selection mode) stops a capture and keeps it as a draft (C-17).
  const { exchanges, calls, openings } = useSyncExternalStore(runtime.conversation.subscribe, runtime.conversation.getState);
  const voiceSlots = useVoiceNoteSurface(onSignOut === undefined ? null : runtime.voiceNotes, locale.language,
    surface === 'CONVERSATION' && !replaying && !sharing, exchanges);
  // S8B-06 CP3 — the live call, in the Personal world only. The owner is the generation's, above this composition:
  // crossing depths, opening the Analysis or another surface re-reads it and never reopens or ends anything.
  const callOwner = onSignOut === undefined ? null : runtime.call;
  // COSMOS-FINAL-01 E-1: the reader's own account Name, whose initials mark the reader's own turns (shown to the reader only).
  const readerName = useSyncExternalStore(runtime.account.subscribe, () => runtime.account.getState().displayName);
  // S8B-07 CP1-B (Sheet A): a finished call's recording player beside its record, in the Personal world only; leaving the
  // conversation (a depth, a destination, a selection) releases whatever plays and lets its file go.
  const callListening = onSignOut === undefined ? null : runtime.callListening;
  const replayEntry = runtime.replayEntry;
  const callRecordCompanion = useMemo<CallRecordCompanion | null>(() => (callListening === null ? null : (call, record) => (
    call.recordingStatus === undefined ? null : (
      <CallRecordListening call={call} listening={callListening} record={record} language={locale.language} onReplayEntry={() => replayEntry.openCall(call.callId)} />
    )
  )), [callListening, locale.language, replayEntry]);
  const listeningInFront = surface === 'CONVERSATION' && !replaying && !sharing;
  useEffect(() => {
    if (!listeningInFront) callListening?.leaveAll();
  }, [listeningInFront, callListening]);
  const callSlots = useCallSurface(callOwner, exchanges, locale.language, calls, callRecordCompanion);
  const callLive = callSlots.live;
  const voiceCompanion = voiceSlots.replyCompanion;
  const callCompanion = callSlots.replyCompanion;
  const replyCompanion = useCallback(
    (exchange: Parameters<typeof callCompanion>[0]) => {
      const companion = voiceCompanion?.(exchange) ?? callCompanion(exchange);
      // RECOVERY-01 Task 9: what the reply prepared, beneath it; during a live call it waits, untouched, for the call to end.
      if (replyActions === null || exchange.replyIntents === undefined || exchange.reply === null) return companion;
      const prepared = <ReplyActionLine exchange={exchange} controller={replyActions} language={locale.language} suspended={callLive} />;
      return companion === null ? { text: null, control: prepared } : {
        text: companion.text,
        control: companion.control === null ? prepared : <View style={{ rowGap: 4 }}>{companion.control}{prepared}</View>,
      };
    },
    [voiceCompanion, callCompanion, replyActions, locale.language, callLive],
  );
  // The handset stands beside the microphone at the composer's END edge; while a call is up, neither does.
  const composerEnd = callLive ? null : callSlots.composerEnd === null ? voiceSlots.composerEnd : (
    <View style={{ flexDirection: locale.language === 'ar' ? 'row-reverse' : 'row', alignItems: 'center' }}>
      {callSlots.composerEnd}
      {voiceSlots.composerEnd}
    </View>
  );
  const threadTail = voiceSlots.threadTail === null && callSlots.threadTail === null ? null : (
    <>
      {voiceSlots.threadTail}
      {callSlots.threadTail}
    </>
  );
  // Task 11: a settled Voice Note that is not a turn stands at its own time in the thread, as a finished call's record
  // does; where both follow the same exchange (or precede the first), they are in the order they happened.
  const callTrailer = callSlots.exchangeTrailer;
  const notesPlaced = voiceSlots.placedRows;
  // ISR-01 Stage 6B: a message ANDEEL began stands among them, at its own time.
  const { width: windowWidth } = useWindowDimensions();
  const threadWidth = Math.max(0, windowWidth - conversationInsets.left - conversationInsets.right - THREAD_GUTTER * 2);
  const placedOpenings = useMemo(() => placeOpenings(exchanges, openings), [exchanges, openings]);
  const notePlacedRows = useCallback((exchange: Parameters<typeof notesPlaced>[0]): ReturnType<typeof notesPlaced> => {
    const notes = notesPlaced(exchange);
    const own = exchange === null ? placedOpenings.head : placedOpenings.after.get(exchange.userTurn.id) ?? [];
    return own.length === 0 ? notes : [...notes, ...own.map((opening) => ({
      at: Date.parse(opening.createdAt), row: <OpeningRow key={opening.turnId} opening={opening} language={locale.language} contentWidth={threadWidth} gap={OPENING_ROW_GAP} />,
    }))].sort((a, b) => a.at - b.at);
  }, [notesPlaced, placedOpenings, locale.language, threadWidth]);
  const exchangeTrailer = useCallback(
    (exchange: Parameters<typeof callTrailer>[0]) => orderThreadRows(callTrailer(exchange), notePlacedRows(exchange), calls),
    [callTrailer, notePlacedRows, calls],
  );
  const threadHead = orderThreadRows(callSlots.threadHead, notePlacedRows(null), calls);
  // G1.2: START is Analysis-first — once the call is actually connecting, the reader is taken to the Analysis.
  // J3: an end the reader did not choose returns them to the Conversation, where writing is (and the notice says why).
  // Both are reactions to the owner's own transitions, so they run in its subscription, never as a render's effect.
  const callReaction = useRef({ cross, depth, area, attention });
  useEffect(() => {
    callReaction.current = { cross, depth, area, attention };
  }, [cross, depth, area, attention]);
  useEffect(() => {
    if (callOwner === null) return undefined;
    let before = callOwner.getState();
    return callOwner.subscribe(() => {
      const now = callOwner.getState();
      const previous = before;
      before = now;
      const latest = callReaction.current;
      if ((previous.stage === 'IDLE' || previous.stage === 'PREPARING') && now.stage === 'CONNECTING') {
        latest.attention.refresh();
        if (latest.depth === 'CONVERSATION' && latest.area === 'MY_WORLD') latest.cross('ANALYSIS');
      }
      if (now.unchosenEnds !== previous.unchosenEnds) latest.cross('CONVERSATION');
    });
  }, [callOwner]);
  const [callBoxHeight, setCallBoxHeight] = useState(0);
  const analysisInsets = useMemo(() => ({ ...edges, bottom: edges.bottom + (callLive ? callBoxHeight : 0) }), [edges, callLive, callBoxHeight]);
  // S8B-03 — Settings: the Voice Notes section (C-44 … C-48) and the separate voice export act (C-49 … C-53).
  const voiceSettings = <VoiceNoteSettingsSection session={runtime.voiceNotes} language={locale.language} />;
  const saveVoices = useCallback((voices: ExportVoiceSet) => saveExportVoices(voices, runtime.voiceNotes.exportAccess), [runtime.voiceNotes]);
  useEffect(() => {
    if (sharing) runtime.replayEntry.cancel();
  }, [sharing, runtime.replayEntry]);
  useEffect(() => {
    if (replaying) publicShare?.cancel();
  }, [replaying, publicShare]);

  const layer = (which: WorldDepth, current: boolean): ReactNode =>
    which === 'CONVERSATION' ? (
      <ConversationSurface
        controller={runtime.conversation}
        language={locale.language}
        insets={conversationInsets}
        onOpenAnalysis={() => cross('ANALYSIS')}
        focusDepthControl={crossed && current}
        opening={(
          <>
            <ConversationOpening account={runtime.account} language={locale.language} />
            {/* R3 WP3 (contract v2 §5.1): a new conversation is empty, and the one before it is one tap away. */}
            {onSwitchConversation === undefined || runtime.bundle.start.started() || runtime.previousConversation() === null ? null : (
              <PreviousConversationControl language={locale.language} onOpen={() => {
                const previous = runtime.previousConversation();
                if (previous !== null) void onSwitchConversation({ kind: 'OPEN', sessionId: previous });
              }} />
            )}
          </>
        )}
        readerName={readerName}
        onOpenSettings={onSignOut === undefined ? undefined : openSettings}
        focusSettingsEntry={returnedFromSettings && !settingsShown}
        personalEntry={onSignOut === undefined ? null : (
          <UnderstandingEntry language={locale.language} onOpen={openUnderstanding} focus={returnedFromUnderstanding && !understandingShown} />
        )}
        personalSecondEntry={onSignOut === undefined ? null : (
          <>
            <IntroductionsEntry controller={runtime.introductions} proposals={runtime.introductionProposals} language={locale.language} onOpen={openIntroductions} focus={returnedFromIntroductions && !introductionsShown} />
            {publicShare === null ? null : <PublicShareEntry controller={publicShare} language={locale.language} />}
          </>
        )}
        discussion={(
          <>
            {/* S7-02: the one saved / unavailable line; nothing unless the entry (Personal world only) answered. */}
            <ReplayNoticeLine controller={runtime.replayEntry} language={locale.language} insets={edges} />
            <UnderstandingDiscussionStrip controller={runtime.understanding} language={locale.language} insets={edges} />
            {/* S8B-06 CP3: the call line above the composer (writing stays during a call, D-05-07), or the call's notice. */}
            {callSlots.aboveComposer}
          </>
        )}
        chromeEnd={onSignOut === undefined ? null : <ReplayEntryControl controller={runtime.replayEntry} language={locale.language} />}
        overlay={onSignOut === undefined ? null : <ReplayEntryMenu controller={runtime.replayEntry} language={locale.language} insets={conversationInsets} />}
        selection={onSignOut === undefined ? null : shareSelection ?? replaySelection}
        chromeStart={onSignOut === undefined ? null : (
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            {onSwitchConversation === undefined ? null : <ConversationsEntry language={locale.language} onOpen={openConversations} />}
            <ActivityEntry controller={runtime.attention} language={locale.language} onOpen={openActivity} focus={returnedFromActivity && !activityShown} />
          </View>
        )}
        composerEnd={composerEnd}
        replyStoppable={!callLive}
        composerOverride={voiceSlots.composerOverride}
        threadTail={threadTail}
        followSignal={openingLandings === 0 ? voiceSlots.followSignal : `${voiceSlots.followSignal ?? ''}#${openingLandings}`}
        threadHead={threadHead}
        utteranceBody={voiceSlots.utteranceBody}
        replyCompanion={replyCompanion}
        exchangeTrailer={exchangeTrailer}
        depthNameSuffix={callSlots.depthNameSuffix}
      />
    ) : (
      <AnalysisAppearanceScope>
        <View style={styles.fill}>
          {/*
            S5-03B R1 — the band is the Living Analysis surface's top band: drawn FIRST, so it is read first, and
            above the world, whose top inset is the band's measured height (T-11 keeps everything the reader must
            see out from under it). The way back to the Conversation is what the Personal Analysis puts there.
          */}
          <LivingAnalysisMap
            runtime={runtime}
            locale={locale}
            insets={analysisInsets}
            driftPaused={callLive}
            fontScale={fontScale}
            envelope={envelope}
            onComposed={current ? beginFade : undefined}
            registerSheetBack={registerSheetBack}
            onAlias={(threadId, alias) => runtime.catalog.renameThread(threadId, alias)}
            onOpenConversation={onSwitchConversation}
            top={{
              content: (
                <AnalysisReturnBar
                  language={locale.language}
                  insets={edges}
                  onReturnToConversation={() => cross('CONVERSATION')}
                  onHeight={setBandHeight}
                  focusControl={crossed && current}
                  nameSuffix={callSlots.depthNameSuffix}
                  end={onSignOut === undefined ? null : <ReplayAnalysisEntry player={replayPlayer} entry={runtime.replayEntry} language={locale.language} />}
                />
              ),
              height: bandHeight,
            }}
          />
          {/* R3 WP6: a Replay asked for here that did not open is said here, not only in the Conversation. */}
          {current ? <AnalysisReplayNotice controller={runtime.replayEntry} language={locale.language} insets={edges} top={bandHeight} /> : null}
          {/* S8B-06 CP3 (P4-C3): the Analysis's call-line box, on the Dark family; the world is laid out above it. */}
          {callLive && callOwner !== null ? (
            <View testID="andeel-analysis-call-box" style={[styles.callBox, { paddingBottom: edges.bottom, paddingLeft: edges.left, paddingRight: edges.right }]} onLayout={(event) => setCallBoxHeight(event.nativeEvent.layout.height - edges.bottom)}>
              <CallLine owner={callOwner} language={locale.language} />
            </View>
          ) : null}
        </View>
      </AnalysisAppearanceScope>
    );

  const stack: WorldDepth[] = leaving === null ? [depth] : [leaving, depth];
  // W1B-01: the account's first use stands before the world — the wait for the account, then the one-time
  // Welcome when it is owed. The depth pair itself is unchanged.
  return (
    <FirstUseGate account={runtime.account} language={locale.language} insets={edges}>
      <View style={styles.fill} testID="andeel-world-depth">
        {/*
          G3 K18 — status-region legibility against the ground actually painted behind it. W3-01: the
          Conversation's ground is the reader's effective appearance, and the Analysis is the dark place
          under every preference, so the ONE status-bar decision is made for the depth on screen.
        */}
        {depth === 'ANALYSIS' ? (
          <AnalysisAppearanceScope>
            <AppearanceStatusBar />
          </AnalysisAppearanceScope>
        ) : (
          <AppearanceStatusBar />
        )}
        {stack.map((which) => {
          const current = which === depth;
          // Beneath General Settings or Understanding the Personal world stays mounted, untouched, and out of reach.
          const reachable = current && !settingsShown && !understandingShown;
          // A3-01: beneath Activity, too, the Personal world stays mounted and out of reach.
          const personalReachable = reachable && !activityShown && area === 'MY_WORLD';
          // S6-01: beneath the Introductions preparation, too. S7-04: and beneath the Replay passage — the depth it was
          // opened from keeps every state it had.
          const personalOpen = personalReachable && !introductionsShown && !playerOpen;
          // QAN-BL-MOB-05: and never before it is drawn.
          const open = personalOpen && !(current && awaitingDraw);
          return (
            <Animated.View
              key={which}
              testID={`andeel-depth-${which.toLowerCase()}`}
              style={[StyleSheet.absoluteFill, current && leaving !== null ? incomingStyle : null]}
              // The Analysis world reports its own composition instead (see `beginFade`).
              onLayout={current && leaving !== null && which === 'CONVERSATION' ? beginFade : undefined}
              pointerEvents={open ? 'auto' : 'none'}
              importantForAccessibility={open ? 'auto' : 'no-hide-descendants'}
              accessibilityElementsHidden={!open}
            >
              {layer(which, current)}
            </Animated.View>
          );
        })}
        {/*
          S4-01 — the Shared area, over the still-mounted Personal world, above the switcher's reserved band. It is handed
          nothing of the Personal world. Settings, Understanding and Activity still open over it.
        */}
        {area === 'SHARED_WORLD' && depth === 'CONVERSATION' && onSignOut !== undefined ? (
          <View
            style={[styles.sharedArea, { bottom: edges.bottom + switcherBand }]}
            pointerEvents={settingsShown || understandingShown || activityShown ? 'none' : 'auto'}
            importantForAccessibility={settingsShown || understandingShown || activityShown ? 'no-hide-descendants' : 'auto'}
            accessibilityElementsHidden={settingsShown || understandingShown || activityShown}
          >
            <SharedWorldArea
              controller={shared}
              language={locale.language}
              insets={{ ...edges, bottom: 0 }}
              activity={{ controller: runtime.attention, onOpen: openActivity, focus: returnedFromActivity && !activityShown }}
              introductions={runtime.introductionWorlds}
              introductionSharing={runtime.introductionSharing}
              introductionEntry={introductionEntry}
              inviteSuggestion={inviteSuggestion}
              preparedWorlds={preparedWorlds}
              readerName={readerName}
            />
          </View>
        ) : null}
        {/*
          S5-01 — the Public area, the same way: over the still-mounted Personal world, handed nothing of it or of the
          Shared area. Its root is drawn only after its own entry verdict says ALLOW.
        */}
        {area === 'PUBLIC_WORLD' && depth === 'CONVERSATION' && onSignOut !== undefined ? (
          <View
            style={[styles.sharedArea, { bottom: edges.bottom + switcherBand }]}
            pointerEvents={settingsShown || understandingShown || activityShown ? 'none' : 'auto'}
            importantForAccessibility={settingsShown || understandingShown || activityShown ? 'no-hide-descendants' : 'auto'}
            accessibilityElementsHidden={settingsShown || understandingShown || activityShown}
          >
            <PublicWorldArea
              controller={runtime.publicWorld}
              language={locale.language}
              insets={{ ...edges, bottom: 0 }}
              activity={{ controller: runtime.attention, onOpen: openActivity, focus: returnedFromActivity && !activityShown }}
            />
          </View>
        ) : null}
        {depth === 'CONVERSATION' && leaving === null && onSignOut !== undefined && !settingsShown && !understandingShown && !activityShown && !introductionsShown && !playerOpen ? (
          <View style={styles.switcher}>
            <GlobalSwitcher area={area} language={locale.language} bottomInset={edges.bottom} onSelect={setArea} />
          </View>
        ) : null}
        {conversationsShown && depth === 'CONVERSATION' && onSwitchConversation !== undefined ? (
          <View style={StyleSheet.absoluteFill} pointerEvents={settingsShown || activityShown ? 'none' : 'auto'}>
            <ConversationCatalogSurface controller={runtime.catalog} language={locale.language} insets={edges} onBack={closeConversations} onSwitch={onSwitchConversation} />
          </View>
        ) : null}
        {activityShown && depth === 'CONVERSATION' && onSignOut !== undefined ? (
          <View
            style={StyleSheet.absoluteFill}
            pointerEvents={settingsShown ? 'none' : 'auto'}
            importantForAccessibility={settingsShown ? 'no-hide-descendants' : 'auto'}
            accessibilityElementsHidden={settingsShown}
          >
            <ActivitySurface feed={runtime.activityFeed} attention={runtime.attention} reminders={runtime.reminders} language={locale.language} insets={edges} onBack={closeActivity} onOpenSettings={openNotificationSettings} onEnter={enter} />
          </View>
        ) : null}
        {settingsShown && depth === 'CONVERSATION' && onSignOut !== undefined ? (
          <View style={StyleSheet.absoluteFill}>
            <SettingsSurface language={locale.language} insets={edges} onBack={closeSettings} onSignOut={onSignOut} notifications={runtime.activityPreferences} push={runtime.push} sharedAlerts={runtime.sharedAlerts} introductionAlerts={runtime.introductionAlerts} initialPage={settingsPage} identity={runtime.identity} privacy={runtime.privacy} formerShared={runtime.formerSharedMaterial} introductionShares={runtime.introductionShares} interactionPreferences={runtime.interactionPreferences} voiceSection={voiceSettings} saveExportVoices={saveVoices} publicId={runtime.publicId} sharedId={runtime.sharedId} publicDisplay={runtime.publicDisplay} />
          </View>
        ) : null}
        {understandingShown && depth === 'CONVERSATION' && onSignOut !== undefined ? (
          <View style={StyleSheet.absoluteFill}>
            <UnderstandingSurface controller={runtime.understanding} language={locale.language} insets={edges} onBack={closeUnderstanding} onTalk={talkedAboutItem}
              onShare={publicWorld.compose === null ? undefined : shareUnderstanding} consent={runtime.cognitiveConsent} />
          </View>
        ) : null}
        {introductionsShown && depth === 'CONVERSATION' && onSignOut !== undefined ? (
          <View
            style={StyleSheet.absoluteFill}
            // Covered by the proposals space, the preparation is not read out from beneath it.
            accessibilityElementsHidden={proposalsShown}
            importantForAccessibility={proposalsShown ? 'no-hide-descendants' : 'auto'}
          >
            <IntroductionsSurface controller={runtime.introductions} language={locale.language} insets={edges} onBack={closeIntroductions}
              proposals={runtime.introductionProposals} onOpenProposals={openProposals} focusProposals={returnedFromProposals && !proposalsShown}
              participation={runtime.introductionParticipation} enrollment={runtime.introductionEnrollment} />
          </View>
        ) : null}
        {introductionsShown && proposalsShown && depth === 'CONVERSATION' && onSignOut !== undefined && runtime.introductionProposals !== undefined ? (
          <View style={StyleSheet.absoluteFill}>
            <ProposalsSurface controller={runtime.introductionProposals} language={locale.language} insets={edges} onBack={closeProposals}
              worlds={runtime.introductionWorlds} sharing={runtime.introductionSharing} />
          </View>
        ) : null}
        {/*
          S7-04 — the Replay passage, over whichever depth opened it (the Personal world only). The depth beneath stays
          mounted and out of reach; Back, and the passage's own way back, return to it exactly as it was.
        */}
        {onSignOut !== undefined && area === 'MY_WORLD' ? <ReplayPlayer controller={replayPlayer} language={locale.language} insets={edges} surface={replayAudioSurface} {...(replayVideoEntry === undefined ? {} : { video: replayVideoEntry })} /> : null}
        {/*
          A3-01 — the one ordinary Attention Strip, attached under the non-Analysis upper chrome. Never at the Analysis
          depth: the presentation law never presents ordinary attention there, and this host never mounts it there.
        */}
        {strip !== null && strip.form === 'ORDINARY' && depth === 'CONVERSATION' && leaving === null && !playerOpen ? (
          <AttentionStrip
            key={strip.candidate.item.id}
            item={strip.candidate.item}
            language={locale.language}
            top={edges.top + CHROME_MIN_HEIGHT}
            insets={edges}
            onEnter={() => void enterFromStrip()}
            onDismiss={() => attention.dismissStrip()}
          />
        ) : null}
        {/*
          S8B-06 CP3 — during a live call only a call-safe exception is presented (G3 §D, P3 §9): nonmodal, dismiss only, under
          the upper chrome of whichever depth is in front. It resolves nothing and ends no call.
        */}
        {strip !== null && strip.form === 'CALL_SAFE' && callLive && leaving === null && !playerOpen ? (
          <View style={[styles.callSafe, { top: depth === 'ANALYSIS' ? bandHeight : edges.top + CHROME_MIN_HEIGHT, left: edges.left + 12, right: edges.right + 12 }]}>
            <CallSafeStrip key={strip.candidate.item.id} item={strip.candidate.item} language={locale.language} onDismiss={() => attention.dismissStrip()} />
          </View>
        ) : null}
        {/* A3-02 — the education before the OS prompt: never at the Analysis depth. */}
        {education && depth === 'CONVERSATION' && onSignOut !== undefined && !playerOpen ? (
          <PermissionEducationSheet language={locale.language} insets={edges} onAllow={() => void push.allow()} onNotNow={() => push.notNow()} />
        ) : null}
        {/* ISR-01 (DEC-01) — the consent screen, before the first analysis: never at the Analysis depth, over a call or Replay. */}
        {consentScreenPlaceAllows({ depth, signedIn: onSignOut !== undefined, educationShown: education, replayOpen: playerOpen, callLive, understandingShown }) ? (
          <CognitiveConsentScreen controller={runtime.cognitiveConsent} language={locale.language} insets={edges} />
        ) : null}
        {/* ISR-01 Stage 6B — whether ANDEEL may begin a conversation: asked once, after the consent, in the conversation itself. */}
        {agreed && surface === 'CONVERSATION' && !replaying && !sharing &&
          consentScreenPlaceAllows({ depth, signedIn: onSignOut !== undefined, educationShown: education, replayOpen: playerOpen, callLive, understandingShown }) ? (
          <ProactiveQuestion controller={runtime.activityPreferences} language={locale.language} insets={edges} onAllowed={() => push.offer('PROACTIVE_ALLOW')} />
        ) : null}
      </View>
    </FirstUseGate>
  );
}

/** The non-Analysis upper chrome's height under the safe area (G1.1 / G3.2 proof geometry): where the strip attaches. */
const CHROME_MIN_HEIGHT = 48;
/** Stage 6B: the space above a message ANDEEL began, inside the gap a row's trailer already has. */
const OPENING_ROW_GAP = 8;
const noSubscribe = () => () => undefined;

const styles = StyleSheet.create({
  fill: { flex: 1 },
  sharedArea: { position: 'absolute', top: 0, left: 0, right: 0 },
  switcher: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  callBox: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  callSafe: { position: 'absolute' },
});
