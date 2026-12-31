/**
 * W1A-01 — the production Conversation surface (E2E-B-03 write, E2E-B-04 read).
 *
 * It is ANDEEL's frozen visual language from the first frame, not a generic chat UI:
 *
 *   - the World (Dark, P1 default) is the ground. There are no bubbles and no avatars;
 *   - the reader's COMMITTED turn is the UTTERANCE role: a partial directional slab attached to the
 *     reader's own screen edge — RIGHT in Arabic, LEFT in English (G1.1 closure §1, §3);
 *   - ANDEEL speaks open on the World from the opposite edge, with no surface of its own;
 *   - the composer is the FIELD role: one lower line with its Send at the end edge, shown only while
 *     there are words to send. It is the reader's at all times (Task 11 Corrective Round 01): words already sent and
 *     not yet confirmed stand at the thread's tail as PROVISIONAL - on the reader's edge, outlined and never filled,
 *     because the UTTERANCE fill means committed words;
 *   - every paragraph takes its OWN direction from its words, independently of its speaker's side;
 *   - the upper chrome's own control is the Conversation → Analysis depth control (B-07). No Replay, Understanding,
 *     Settings, Global Shell, Voice or Shared/Public entry is here. A3-01 (P3 §3): the non-Analysis upper chrome also
 *     carries, at the reader's START edge, the one global entry it is handed (chromeStart) — this layer draws none of it
 *     and writes none of its words;
 *   - W3-01 (P4-C1 S-B): beneath the upper chrome, Personal ANDEEL's own row carries the ONE General
 *     Settings entry — icon-only, 44 × 44, at the reader's END edge, drawn only when the Personal world
 *     supplies it. It is never in the upper chrome and never in the Analysis.
 *   - W3-MEGA-U (P4-C1 U-A): the same row carries, at the reader's START edge, the Personal world's own entry it is
 *     handed (personalEntry) — the ANDEEL Understanding entry. This layer draws none of it and writes none of its
 *     words. Above the composer it also shows the bounded context it is handed (discussion), and nothing else.
 *   - S7-02 (G1.1-R3 §B7): the upper chrome's END edge carries the one action it is handed (chromeEnd), after the
 *     depth control; an overlay layer carries what that action anchors (overlay), with no scrim; and a SELECTION MODE
 *     the composition hands it (selection) turns the conversation's own messages into whole units that are in or out,
 *     with the mode's bar where the composer stands. This layer draws none of their words, holds none of their state
 *     and never changes the conversation's: the composer's words, a submission and the history are untouched.
 *
 * The surface lays itself out in an explicit left-to-right frame and places every element on a
 * PHYSICAL side computed from the reader's language. That is what makes the frozen side rule
 * independent of whatever global layout direction the platform happens to be in.
 *
 * Every word comes from `copy.ts`, exactly as approved. A state with no approved word says nothing.
 */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactElement, type ReactNode } from 'react';
import {
  AccessibilityInfo,
  FlatList,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
  findNodeHandle,
  useWindowDimensions,
  type NativeScrollEvent,
  type ViewToken,
  type NativeSyntheticEvent,
} from 'react-native';

import { ANDEEL_INITIALS, SPEAKER_BADGE_GAP, SpeakerBadge, speakerInitials } from '../attribution';
import type { ChromeLanguage } from '../orientation-chrome';
import type { ConversationExchangeView, ConversationOpeningView } from '../runtime-entry';
import { placeOpenings } from './openings';
import { directedParagraphs, oppositeSide, readerDirection, readerSide, withDirectionMark, type PhysicalSide } from './bidi';
import type { ConversationController } from './conversation-controller';
import { MAX_PENDING_SUBMISSIONS, MAX_SUBMISSION_LENGTH, replyStopped, stoppableReply } from './conversation-controller';
import { useComposerInput } from './composer-input';
import { conversationCopy, type ConversationCopy } from './copy';
import { Control, MIN_TARGET } from './visual/Control';
import { useConversationTypeface } from './visual/fonts';
import { Glyph } from './visual/Glyph';
import { useReduceMotion } from './visual/reduce-motion';
import { typeStyle, usePalette, withAlpha, type ConversationPalette } from './visual/theme';

export const CONVERSATION_SURFACE_TEST_ID = 'andeel-conversation';

export interface SurfaceInsets {
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
  readonly left: number;
}

/** S7-02: how one message stands in a selection mode. NONE: not a selectable message (not a whole saved one yet). */
export interface ConversationSelectionMark {
  readonly mark: 'IN' | 'OUT' | 'NONE';
  /** The range's joining line continues to the message above / below. */
  readonly joinAbove: boolean;
  readonly joinBelow: boolean;
  /**
   * S8B-07 CP1-B: the composition's own words for this message while the mode is on, if any: its screen-reader hint, and
   * one line under it. This layer writes none of them.
   */
  readonly hint?: string;
  readonly beneath?: string;
}

/**
 * S7-02: a selection mode over this conversation's own messages, owned and worded by the composition. Messages are
 * named by their own turn ids, never by their place in the list.
 */
export interface ConversationSelection {
  /** What the upper chrome says while the mode is on. */
  readonly title: string;
  /** Whether a message can be pressed to change the selection (a whole-conversation selection is shown, not chosen). */
  readonly interactive: boolean;
  markOf(messageId: string): ConversationSelectionMark | null;
  onToggle(messageId: string): void;
  /** The mode's bar, drawn where the composer stands. */
  readonly bar: ReactElement;
}

export interface ConversationSurfaceProps {
  readonly controller: ConversationController;
  readonly language: ChromeLanguage;
  readonly insets: SurfaceInsets;
  /** Conversation → Analysis (B-07). The same Session and runtime generation continue. */
  readonly onOpenAnalysis: () => void;
  /** Move screen-reader focus to the depth control once, when arriving from Analysis. */
  readonly focusDepthControl?: boolean;
  /**
   * W1B-01: ANDEEL's opening line, supplied by the account owner. Presentation only — never a turn —
   * and drawn only while the authoritative history is READ and EMPTY, so it can never sit above a
   * committed turn. This layer writes none of its words.
   */
  readonly opening?: ReactElement | null;
  /**
   * W3-01 (E2E-D-01): open the one General Settings destination. Supplied only by the Personal ANDEEL
   * world; without it the Personal row is not drawn at all.
   */
  readonly onOpenSettings?: () => void;
  /** Move screen-reader focus to the Settings entry once, when returning from Settings. */
  readonly focusSettingsEntry?: boolean;
  /**
   * W3-MEGA-U (P4-C1 U-A): the Personal world's own entry, drawn at the reader's START edge of the Personal row
   * (the row exists only with the Settings entry). Presentation only; this layer writes none of its words.
   */
  readonly personalEntry?: ReactElement | null;
  /**
   * S6-01 (GATE-13): a second Personal-world entry, drawn after `personalEntry` on the same row (the Introductions
   * preparation). Presentation only; this layer writes none of its words.
   */
  readonly personalSecondEntry?: ReactElement | null;
  /** W3-MEGA-U: a bounded context line the Personal world supplies, drawn above the composer. Presentation only. */
  readonly discussion?: ReactElement | null;
  /**
   * A3-01 (P3 §3): the one global entry the composition hands the non-Analysis upper chrome, drawn at the reader's START
   * edge opposite the depth control. Presentation only; this layer writes none of its words.
   */
  readonly chromeStart?: ReactElement | null;
  /**
   * S7-02 (G1.1-R3 §B7): the one action the composition hands the upper chrome's END edge, after the depth control.
   * Presentation only; this layer writes none of its words.
   */
  readonly chromeEnd?: ReactElement | null;
  /** S7-02: what the END-edge action anchors (an ASIDE), drawn over the surface with no scrim. Presentation only. */
  readonly overlay?: ReactElement | null;
  /** S7-02: the selection mode, while it is on. */
  readonly selection?: ConversationSelection | null;
  /**
   * S8B-03 (G1.2 §E): what the composition hands the composer's END edge while there are no words to send — another
   * way to begin a turn. Presentation only; this layer writes none of its words and holds none of its state.
   */
  readonly composerEnd?: ReactElement | null;
  /**
   * S8B-03: while the composition holds the field for something of its own, it draws that in the composer's place, on
   * the same FIELD ground. The words typed so far stay in the controller, untouched.
   */
  readonly composerOverride?: ReactElement | null;
  /**
   * S8B-03: what the composition shows after the last committed exchange (turns of its own not yet committed).
   * Presentation only; it is never a turn and never changes the history.
   */
  readonly threadTail?: ReactElement | null;
  /** RECOVERY-01 Task 11: changes when the reader sends something the surface does not hold itself (a voice note). */
  readonly followSignal?: string | null;
  /**
   * S8B-06 CP3 R3 (J7): what the composition draws before the first loaded exchange (the record of a finished call that
   * ended before it). Presentation only; never a turn, never interactive here, hidden while a selection mode is on.
   */
  readonly threadHead?: ReactElement | null;
  /**
   * S8B-03 (P4-C3): the composition may draw the body of a committed utterance itself — for an exchange it recognizes —
   * inside the same slab, on the same edge. It answers null for every other exchange, whose words are drawn here.
   */
  readonly utteranceBody?: ((exchange: ConversationExchangeView) => ReactElement | null) | null;
  /**
   * S8B-04 (CP2): a companion of the reply, for an exchange the composition recognizes: the text released so far of a
   * reply still being produced (drawn here, exactly as a reply's words) and a control the composition draws beneath the
   * reply. It answers null for every other exchange; the words stay this layer's, the companion's logic stays outside it.
   */
  readonly replyCompanion?: ((exchange: ConversationExchangeView) => ConversationReplyCompanion | null) | null;
  /**
   * S8B-06 CP3 (J7): what the composition draws after one exchange, across the thread (a finished call's record). It is
   * never a turn, never interactive here, and answers null for every other exchange.
   */
  readonly exchangeTrailer?: ((exchange: ConversationExchangeView) => ReactElement | null) | null;
  /** R3 WP3: false while a call is up: the call answers what is written in it, and its own controls stop it. */
  readonly replyStoppable?: boolean;
  /** S8B-06 CP3 (G1.2): words the composition appends to the depth control's accessible name (the call continues). */
  readonly depthNameSuffix?: string | null;
  /**
   * COSMOS-FINAL-01 E-1 (PO UI-Polish Addendum, 2026-11-20): the reader's own account Name, whose initials mark the reader's
   * turns. Shown to the reader only; with no Name the reader's badge carries its tone alone.
   */
  readonly readerName?: string | null;
}

/** S8B-04 (CP2): what the composition hands as one reply's companion. */
export interface ConversationReplyCompanion {
  /** The released text of a reply not yet committed (null or empty: nothing released yet). */
  readonly text: string | null;
  readonly control: ReactElement | null;
  /**
   * RECOVERY-01 Task 11 (PO, 2026-12-12): the reply is shown as its voice alone - the control is ANDEEL's reply, and its
   * words are not drawn (a failure still says so).
   */
  readonly controlOnly?: boolean;
}

/** G1.1 / G3.2 proof geometry, in points. Craft values of the frozen composition, not tokens. */
const HEADER_MIN_HEIGHT = 48;
/** S7-02: the upper chrome's height above its safe-area inset, so what its END-edge action anchors stands under it. */
export const CONVERSATION_HEADER_MIN_HEIGHT = HEADER_MIN_HEIGHT;
/** P4-C1 S-B proof geometry: the Personal row beneath the upper chrome, one 44 pt target high. */
const PERSONAL_ROW_HEIGHT = 44;
/**
 * COSMOS-INT-01 Slice E D-3 (PO D-c, 2026-11-18): the most of the window Personal ANDEEL's own row may hold. Below it the
 * row is exactly as accepted; past it (the largest text sizes on a small screen) the row scrolls its own entries, so the
 * thread keeps its room and no entry is lost. Font scaling is untouched (W1A-01).
 */
const PERSONAL_ROW_MAX_SHARE = 0.3;
export const THREAD_GUTTER = 24;
const SLAB_END_INSET = 40;
const REPLY_END_INSET = 48;

/**
 * CTKL-01 (QAN-BL-VOICE-10): a call reply that closed FAILED with no words (nothing of it could be spoken, so nothing was
 * stored) is a failed reply, never an empty bubble: it reads as the approved failure line (W1A-01 `replyFailed`).
 */
export function replyWithoutWords(exchange: ConversationExchangeView): boolean {
  return exchange.reply !== null && exchange.deliveryState === 'FAILED' && exchange.reply.content.trim() === '';
}
/** COSMOS-FINAL-01 E-1 (PO UI-Polish Addendum): the space above the reader's turn and above ANDEEL's, slightly tighter. */
const UTTERANCE_GAP = 22;
const REPLY_GAP = 12;
const BODY_LINE = typeStyle('body').lineHeight;
const COMPOSER_MAX_LINES = 5;
/** RECOVERY-01 Task 11: how long the newest turn is held in place after opening, and after the reader's own send. */
const OPENING_PIN_MS = 2500;
const FOLLOW_PIN_MS = 1500;
const PIN_STEP_MS = 100;
/** How close to the newest turn the reader must be for a new reply to follow them down. */
const FOLLOW_THRESHOLD = 96;
/** How close to the oldest held turn scrolling must come before an older page is asked for. */
const OLDER_THRESHOLD = 240;

/** S7-02 (G1.1-R3 §B7): the selection mark — a ring, filled when the message is in — in the END gutter. */
const SELECTION_MARK = 14;
const SELECTION_MARK_INSET = 5;
const SELECTION_MARK_TOP = 12;

const textAlignFor = (side: PhysicalSide) => side;
const alignSelfFor = (side: PhysicalSide) => (side === 'right' ? 'flex-end' : 'flex-start');
/** A turn laid out from its own edge: the speaker badge stands at that edge, the words follow it. */
const rowFrom = (side: PhysicalSide) => (side === 'right' ? 'row-reverse' : 'row');

/**
 * The reader's slab: on the reader's own edge, bleeding to the screen edge, close around its words, its rounded corners
 * facing the conversation. The reader's badge stands inside it at that edge.
 */
const slabStyle = (mine: PhysicalSide, contentWidth: number, palette: ConversationPalette) => ({
  alignSelf: alignSelfFor(mine),
  maxWidth: Math.max(0, contentWidth - SLAB_END_INSET),
  backgroundColor: palette.utterance,
  paddingTop: 8,
  paddingBottom: 9,
  flexDirection: rowFrom(mine),
  columnGap: SPEAKER_BADGE_GAP,
  ...(mine === 'right'
    ? { marginRight: -THREAD_GUTTER, paddingRight: THREAD_GUTTER, paddingLeft: 14, borderTopLeftRadius: 18, borderBottomLeftRadius: 18 }
    : { marginLeft: -THREAD_GUTTER, paddingLeft: THREAD_GUTTER, paddingRight: 14, borderTopRightRadius: 18, borderBottomRightRadius: 18 }),
} as const);

/** One turn's words after its speaker's badge: the reader's initials, or ANDEEL's `QA`. */
function Attributed({ who, readerName, testID, children }: {
  readonly who: 'READER' | 'QANDEEL';
  readonly readerName: string | null;
  readonly testID: string;
  readonly children: ReactNode;
}) {
  return (
    <>
      <SpeakerBadge initials={who === 'QANDEEL' ? ANDEEL_INITIALS : speakerInitials(readerName)} tone={who} lineHeight={BODY_LINE} testID={testID} />
      <View style={{ flexShrink: 1 }}>{children}</View>
    </>
  );
}

/** A turn's words, paragraph by paragraph, each in its own direction and aligned to its own start. */
function Paragraphs({ text, fallback, palette, role, ink }: {
  readonly text: string;
  readonly fallback: 'rtl' | 'ltr';
  readonly palette: ConversationPalette;
  readonly role: 'body';
  /** The words' ink; the primary one unless the turn is not committed yet. */
  readonly ink?: string;
}) {
  const paragraphs = useMemo(() => directedParagraphs(text, fallback), [text, fallback]);
  return (
    <>
      {paragraphs.map((paragraph, index) => (
        <Text
          // A paragraph IS its position in the turn, so its index is its identity.
          key={index}
          style={{
            ...typeStyle(role),
            color: ink ?? palette.primary,
            textAlign: textAlignFor(paragraph.direction === 'rtl' ? 'right' : 'left'),
            writingDirection: paragraph.direction,
          }}
        >
          {withDirectionMark(paragraph)}
        </Text>
      ))}
    </>
  );
}

/** A status line on ANDEEL's side: the waiting line or the reply failure. */
function StatusLine({ text, tone, side, palette, testID, language }: {
  readonly text: string;
  readonly tone: 'waiting' | 'failure';
  readonly side: PhysicalSide;
  readonly palette: ConversationPalette;
  readonly testID: string;
  readonly language: ChromeLanguage;
}) {
  return (
    <Text
      testID={testID}
      accessibilityLiveRegion="polite"
      accessibilityLanguage={language}
      style={{
        ...typeStyle(tone === 'waiting' ? 'metadata' : 'supporting'),
        color: tone === 'waiting' ? palette.secondary : palette.error,
        alignSelf: alignSelfFor(side),
        textAlign: textAlignFor(side),
        writingDirection: language === 'ar' ? 'rtl' : 'ltr',
        marginTop: 12,
      }}
    >
      {text}
    </Text>
  );
}

/** R3 WP3: what the waiting line offers beside it: stopping the reply it waits for. */
interface ReplyStop {
  readonly phase: 'STOPPING' | 'FAILED' | null;
  readonly onStop: () => void;
}

/** The waiting line and, where the reply can be stopped, the act that stops it. */
function WaitingLine({ stop, copy, side, palette, language, testID }: {
  readonly stop: ReplyStop | null;
  readonly copy: ConversationCopy;
  readonly side: PhysicalSide;
  readonly palette: ConversationPalette;
  readonly language: ChromeLanguage;
  readonly testID: string;
}) {
  const line = <StatusLine text={copy.waitingForReply} tone="waiting" side={side} palette={palette} language={language} testID={testID} />;
  if (stop === null) return line;
  return (
    <View>
      {line}
      <Control palette={palette} language={language} accessibilityLabel={copy.stopReply} accessibilityState={{ busy: stop.phase === 'STOPPING' }} onPress={stop.onStop}
        testID="andeel-reply-stop" style={{ alignSelf: alignSelfFor(side), minHeight: 44, justifyContent: 'center', opacity: stop.phase === 'STOPPING' ? 0.5 : 1 }}>
        <Text style={{ ...typeStyle('action'), color: palette.restInk }}>{copy.stopReply}</Text>
      </Control>
      {stop.phase === 'FAILED' ? <StatusLine text={copy.stopFailed} tone="failure" side={side} palette={palette} language={language} testID="andeel-reply-stop-failed" /> : null}
    </View>
  );
}

/**
 * S7-02: one message inside a selection mode. The message keeps its own look; it becomes a checkbox of the mode (or,
 * when it is not selectable, stays what it is), with its mark in the END gutter: a shape, never colour alone. The gap
 * above the message is inside it, so the range's joining line runs unbroken from one message to the next.
 *
 * Task 11 Corrective Round 01: the row spans both thread gutters, so the mark lies INSIDE what is pressed (it used to
 * stand outside it, and a tap on the ring did nothing); the message's own place on screen is unchanged. A message that
 * is in, or being pressed, carries the pressed presence over its whole row, so a tap answers even when the mark of a
 * tall message is off screen. The presence is never the only sign: the mark and the checked state still say it.
 */
function Selectable({ id, label, gap, side, selection, palette, language, children }: {
  readonly id: string;
  readonly label: string;
  readonly gap: number;
  /** The message's own side: the composition's line under it sits there. */
  readonly side: PhysicalSide;
  readonly selection: ConversationSelection;
  readonly palette: ConversationPalette;
  readonly language: ChromeLanguage;
  readonly children: ReactNode;
}) {
  const state = selection.markOf(id);
  const end = oppositeSide(readerSide(language));
  const inset = SELECTION_MARK_INSET;
  const lineInset = inset + (SELECTION_MARK - palette.markerThickness) / 2;
  const at = (offset: number) => (end === 'left' ? { left: offset } : { right: offset });
  const dotTop = gap + SELECTION_MARK_TOP;
  const selectable = state !== null && state.mark !== 'NONE';
  return (
    <Pressable
      testID={`andeel-selectable-${id}`}
      accessible
      accessibilityRole={selectable ? 'checkbox' : undefined}
      accessibilityState={selectable ? { checked: state.mark === 'IN', disabled: !selection.interactive } : undefined}
      accessibilityLabel={label}
      {...(selectable && state.hint !== undefined ? { accessibilityHint: state.hint } : {})}
      accessibilityLanguage={language}
      disabled={!selectable || !selection.interactive}
      onPress={() => selection.onToggle(id)}
      style={{ paddingTop: gap, marginHorizontal: -THREAD_GUTTER, paddingHorizontal: THREAD_GUTTER }}
    >
      {({ pressed }) => (
        <>
      {selectable && state.joinAbove ? (
        <View pointerEvents="none" style={{ position: 'absolute', top: 0, height: dotTop, width: palette.markerThickness, backgroundColor: palette.selectedMarker, ...at(lineInset) }} />
      ) : null}
      {selectable && state.joinBelow ? (
        <View pointerEvents="none" style={{ position: 'absolute', top: dotTop + SELECTION_MARK, bottom: 0, width: palette.markerThickness, backgroundColor: palette.selectedMarker, ...at(lineInset) }} />
      ) : null}
      {selectable ? (
        <View
          testID={`andeel-selection-mark-${id}`}
          pointerEvents="none"
          style={{
            position: 'absolute', top: dotTop, width: SELECTION_MARK, height: SELECTION_MARK, borderRadius: SELECTION_MARK / 2, ...at(inset),
            ...(state.mark === 'IN' ? { backgroundColor: palette.selectedMarker } : { borderWidth: 1.5, borderColor: palette.tertiary }),
          }}
        />
      ) : null}
      {children}
      {selectable && state.beneath !== undefined ? (
        <Text
          testID={`andeel-selection-beneath-${id}`}
          style={{ ...typeStyle('metadata'), color: palette.tertiary, alignSelf: alignSelfFor(side), textAlign: textAlignFor(side), writingDirection: readerDirection(language), marginTop: 4 }}
        >
          {state.beneath}
        </Text>
      ) : null}
      {selectable && (state.mark === 'IN' || pressed) ? (
        <View
          testID={`andeel-selection-tint-${id}`}
          pointerEvents="none"
          style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, backgroundColor: withAlpha(palette.pressedInk, palette.pressedPresence) }}
        />
      ) : null}
        </>
      )}
    </Pressable>
  );
}

/**
 * Task 11 Corrective Round 01: the reader's words after Send and before the server's confirmation. They stand on the
 * reader's own edge at once, but never in the UTTERANCE role, which means committed words: no fill, an outline in the
 * tertiary ink and the words in the secondary ink. To a screen reader the turn is busy, and its hint is the approved
 * line of its state. No word here is new.
 */
function ProvisionalRow({ id, content, hint, copy, palette, language, contentWidth, readerName }: {
  readonly id: string;
  readonly content: string;
  readonly hint: string;
  readonly copy: ConversationCopy;
  readonly palette: ConversationPalette;
  readonly language: ChromeLanguage;
  readonly contentWidth: number;
  readonly readerName: string | null;
}) {
  const mine = readerSide(language);
  return (
    <View
      testID={`andeel-provisional-${id}`}
      accessible
      accessibilityLabel={copy.userTurnName(content)}
      accessibilityHint={hint}
      accessibilityState={{ busy: true }}
      accessibilityLanguage={language}
      style={{
        ...slabStyle(mine, contentWidth, palette),
        backgroundColor: undefined,
        borderWidth: 1,
        borderColor: palette.tertiary,
        // The slab bleeds to the reader's screen edge: no line is drawn along it.
        ...(mine === 'right' ? { borderRightWidth: 0 } : { borderLeftWidth: 0 }),
        marginTop: UTTERANCE_GAP,
      }}
    >
      <Attributed who="READER" readerName={readerName} testID={`andeel-speaker-${id}`}>
        <Paragraphs text={content} fallback={readerDirection(language)} palette={palette} role="body" ink={palette.secondary} />
      </Attributed>
    </View>
  );
}

const NO_OPENINGS: readonly ConversationOpeningView[] = Object.freeze([]);

/** ISR-01 Stage 6B: a message ANDEEL began by itself: its words as a reply's words are drawn, standing alone. */
export function OpeningRow({ opening, language, contentWidth, gap = 0 }: {
  readonly opening: ConversationOpeningView; readonly language: ChromeLanguage; readonly contentWidth: number; readonly gap?: number;
}) {
  const palette = usePalette();
  const theirs = oppositeSide(readerSide(language));
  return (
    <View
      testID={`andeel-reply-${opening.turnId}`}
      accessible
      accessibilityLabel={conversationCopy(language).replyTurnName(opening.content)}
      style={{ alignSelf: alignSelfFor(theirs), marginTop: gap, maxWidth: Math.max(0, contentWidth - REPLY_END_INSET), flexDirection: rowFrom(theirs), columnGap: SPEAKER_BADGE_GAP }}
    >
      <Attributed who="QANDEEL" readerName={null} testID={`andeel-speaker-${opening.turnId}`}>
        <Paragraphs text={opening.content} fallback={readerDirection(language)} palette={palette} role="body" />
      </Attributed>
    </View>
  );
}

/** The openings of one place, where this surface draws them itself: while messages are chosen, and in a thread with no exchange yet. */
function OpeningRows({ openings, selection, copy, palette, language, contentWidth }: {
  readonly openings: readonly ConversationOpeningView[]; readonly selection: ConversationSelection | null; readonly copy: ConversationCopy;
  readonly palette: ConversationPalette; readonly language: ChromeLanguage; readonly contentWidth: number;
}) {
  return (
    <>
      {openings.map((opening) => (selection === null ? <OpeningRow key={opening.turnId} opening={opening} language={language} contentWidth={contentWidth} gap={UTTERANCE_GAP} /> : (
        <Selectable key={opening.turnId} id={opening.turnId} label={copy.replyTurnName(opening.content)} gap={UTTERANCE_GAP} side={oppositeSide(readerSide(language))} selection={selection} palette={palette} language={language}>
          <OpeningRow opening={opening} language={language} contentWidth={contentWidth} />
        </Selectable>
      )))}
    </>
  );
}

function ExchangeRow({ exchange, copy, palette, language, contentWidth, selection, utteranceBody, replyCompanion, exchangeTrailer, readerName, openings, stop }: {
  readonly stop: ReplyStop | null;
  readonly openings: readonly ConversationOpeningView[];
  readonly exchange: ConversationExchangeView;
  readonly readerName: string | null;
  readonly copy: ConversationCopy;
  readonly palette: ConversationPalette;
  readonly language: ChromeLanguage;
  readonly contentWidth: number;
  readonly selection: ConversationSelection | null;
  readonly utteranceBody: ((exchange: ConversationExchangeView) => ReactElement | null) | null;
  readonly replyCompanion: ((exchange: ConversationExchangeView) => ConversationReplyCompanion | null) | null;
  readonly exchangeTrailer: ((exchange: ConversationExchangeView) => ReactElement | null) | null;
}) {
  const mine = readerSide(language);
  const theirs = oppositeSide(mine);
  const fallback = readerDirection(language);
  if (selection !== null) {
    return (
      <View>
        <SelectingExchangeRow exchange={exchange} copy={copy} palette={palette} language={language} contentWidth={contentWidth} selection={selection} readerName={readerName} />
        <OpeningRows openings={openings} selection={selection} copy={copy} palette={palette} language={language} contentWidth={contentWidth} />
      </View>
    );
  }
  // A body the composition draws carries its own controls and draws its own UTTERANCE slab (the Voice Note's slab has
  // P4-C3 §1's own width and insets), so the place it sits in is then neither one assistive element nor a surface.
  const body = utteranceBody === null ? null : utteranceBody(exchange);
  const companion = replyCompanion === null ? null : replyCompanion(exchange);
  const trailer = exchangeTrailer === null ? null : exchangeTrailer(exchange);
  // A reply still produced shows the words released so far, as a reply's words; the committed reply replaces them.
  const releasedText = exchange.reply === null && exchange.replyState === 'PENDING' && companion?.text ? companion.text : null;
  const failedWithoutWords = replyWithoutWords(exchange);
  // RECOVERY-01 Task 11: a reply shown as its voice alone (a failed one still says it failed).
  const controlOnly = companion?.controlOnly === true && companion.control !== null && exchange.replyState !== 'FAILED' && !failedWithoutWords;
  const companionControl = companion?.control ? (
    <View testID={`andeel-reply-companion-${exchange.userTurn.id}`} style={{ alignSelf: alignSelfFor(theirs), marginTop: 4 }}>{companion.control}</View>
  ) : null;
  return (
    <View>
      {/* UTTERANCE — the reader's committed words, on the reader's own edge. */}
      {body !== null ? (
        <View testID={`andeel-utterance-${exchange.userTurn.id}`} style={{ alignSelf: alignSelfFor(mine), marginTop: UTTERANCE_GAP }}>
          {body}
        </View>
      ) : (
      <View
        testID={`andeel-utterance-${exchange.userTurn.id}`}
        accessible
        accessibilityLabel={copy.userTurnName(exchange.userTurn.content)}
        style={{ ...slabStyle(mine, contentWidth, palette), marginTop: UTTERANCE_GAP }}
      >
        <Attributed who="READER" readerName={readerName} testID={`andeel-speaker-${exchange.userTurn.id}`}>
          <Paragraphs text={exchange.userTurn.content} fallback={fallback} palette={palette} role="body" />
        </Attributed>
      </View>
      )}

      {controlOnly ? (
        <View
          testID={`andeel-reply-control-${exchange.userTurn.id}`}
          style={{ alignSelf: alignSelfFor(theirs), marginTop: REPLY_GAP, maxWidth: Math.max(0, contentWidth - REPLY_END_INSET), flexDirection: rowFrom(theirs), columnGap: SPEAKER_BADGE_GAP }}
        >
          <Attributed who="QANDEEL" readerName={readerName} testID={`andeel-speaker-control-${exchange.userTurn.id}`}>
            {companion!.control}
          </Attributed>
        </View>
      ) : replyStopped(exchange) ? (
        <StatusLine text={copy.replyStopped} tone="waiting" side={theirs} palette={palette} language={language} testID={`andeel-reply-stopped-${exchange.userTurn.id}`} />
      ) : exchange.reply !== null && !failedWithoutWords ? (
        // ANDEEL — open on the World, from the opposite edge. No surface of its own.
        <View
          testID={`andeel-reply-${exchange.reply.id}`}
          accessible
          accessibilityLabel={copy.replyTurnName(exchange.reply.content)}
          style={{ alignSelf: alignSelfFor(theirs), marginTop: REPLY_GAP, maxWidth: Math.max(0, contentWidth - REPLY_END_INSET), flexDirection: rowFrom(theirs), columnGap: SPEAKER_BADGE_GAP }}
        >
          <Attributed who="QANDEEL" readerName={readerName} testID={`andeel-speaker-${exchange.reply.id}`}>
            <Paragraphs text={exchange.reply.content} fallback={fallback} palette={palette} role="body" />
          </Attributed>
        </View>
      ) : releasedText !== null ? (
        <View
          testID={`andeel-reply-released-${exchange.userTurn.id}`}
          accessible
          accessibilityLabel={copy.replyTurnName(releasedText)}
          style={{ alignSelf: alignSelfFor(theirs), marginTop: REPLY_GAP, maxWidth: Math.max(0, contentWidth - REPLY_END_INSET), flexDirection: rowFrom(theirs), columnGap: SPEAKER_BADGE_GAP }}
        >
          <Attributed who="QANDEEL" readerName={readerName} testID={`andeel-speaker-released-${exchange.userTurn.id}`}>
            <Paragraphs text={releasedText} fallback={fallback} palette={palette} role="body" />
          </Attributed>
        </View>
      ) : exchange.replyState === 'FAILED' || failedWithoutWords ? (
        <StatusLine text={copy.replyFailed} tone="failure" side={theirs} palette={palette} language={language} testID={`andeel-reply-failed-${exchange.userTurn.id}`} />
      ) : (
        <WaitingLine stop={stop} copy={copy} side={theirs} palette={palette} language={language} testID={`andeel-reply-pending-${exchange.userTurn.id}`} />
      )}
      {controlOnly ? null : companionControl}
      {trailer === null ? null : <View testID={`andeel-exchange-trailer-${exchange.userTurn.id}`} style={{ alignSelf: 'stretch', marginTop: 20 }}>{trailer}</View>}
    </View>
  );
}

function SelectingExchangeRow({ exchange, copy, palette, language, contentWidth, selection, readerName }: {
  readonly exchange: ConversationExchangeView;
  readonly readerName: string | null;
  readonly copy: ConversationCopy;
  readonly palette: ConversationPalette;
  readonly language: ChromeLanguage;
  readonly contentWidth: number;
  readonly selection: ConversationSelection;
}) {
  const mine = readerSide(language);
  const theirs = oppositeSide(mine);
  const fallback = readerDirection(language);
  return (
    <View>
      <Selectable id={exchange.userTurn.id} label={copy.userTurnName(exchange.userTurn.content)} gap={UTTERANCE_GAP} side={mine} selection={selection} palette={palette} language={language}>
        <View
          testID={`andeel-utterance-${exchange.userTurn.id}`}
          style={slabStyle(mine, contentWidth, palette)}
        >
          <Attributed who="READER" readerName={readerName} testID={`andeel-speaker-${exchange.userTurn.id}`}>
            <Paragraphs text={exchange.userTurn.content} fallback={fallback} palette={palette} role="body" />
          </Attributed>
        </View>
      </Selectable>
      {replyStopped(exchange) ? (
        <StatusLine text={copy.replyStopped} tone="waiting" side={theirs} palette={palette} language={language} testID={`andeel-reply-stopped-${exchange.userTurn.id}`} />
      ) : exchange.reply !== null && !replyWithoutWords(exchange) ? (
        <Selectable id={exchange.reply.id} label={copy.replyTurnName(exchange.reply.content)} gap={REPLY_GAP} side={theirs} selection={selection} palette={palette} language={language}>
          <View
            testID={`andeel-reply-${exchange.reply.id}`}
            style={{ alignSelf: alignSelfFor(theirs), maxWidth: Math.max(0, contentWidth - REPLY_END_INSET), flexDirection: rowFrom(theirs), columnGap: SPEAKER_BADGE_GAP }}
          >
            <Attributed who="QANDEEL" readerName={readerName} testID={`andeel-speaker-${exchange.reply.id}`}>
              <Paragraphs text={exchange.reply.content} fallback={fallback} palette={palette} role="body" />
            </Attributed>
          </View>
        </Selectable>
      ) : exchange.replyState === 'FAILED' || replyWithoutWords(exchange) ? (
        <StatusLine text={copy.replyFailed} tone="failure" side={theirs} palette={palette} language={language} testID={`andeel-reply-failed-${exchange.userTurn.id}`} />
      ) : (
        <StatusLine text={copy.waitingForReply} tone="waiting" side={theirs} palette={palette} language={language} testID={`andeel-reply-pending-${exchange.userTurn.id}`} />
      )}
    </View>
  );
}

export function ConversationSurface({
  controller,
  language,
  insets,
  onOpenAnalysis,
  focusDepthControl = false,
  opening,
  onOpenSettings,
  focusSettingsEntry = false,
  personalEntry = null,
  personalSecondEntry = null,
  discussion = null,
  chromeStart = null,
  chromeEnd = null,
  overlay = null,
  selection = null,
  composerEnd = null,
  composerOverride = null,
  threadTail = null,
  followSignal = null,
  threadHead = null,
  utteranceBody = null,
  replyCompanion = null,
  exchangeTrailer = null,
  replyStoppable = true,
  depthNameSuffix = null,
  readerName = null,
}: ConversationSurfaceProps) {
  const ready = useConversationTypeface();
  const state = useSyncExternalStore(controller.subscribe, controller.getState);
  const composer = useComposerInput({ draft: state.draft, setDraft: controller.setDraft, send: controller.send });
  const palette = usePalette();
  const reduceMotion = useReduceMotion();
  const copy = conversationCopy(language);
  const { width, height: windowHeight } = useWindowDimensions();
  const [personalRowContent, setPersonalRowContent] = useState(0);
  const personalRowRoom = Math.floor(windowHeight * PERSONAL_ROW_MAX_SHARE);
  const personalRowScrolls = personalRowContent > personalRowRoom;
  const mine = readerSide(language);
  const theirs = oppositeSide(mine);
  const endSide = theirs; // the end edge of the reader's line is the edge opposite their start
  const fallback = readerDirection(language);
  const contentWidth = Math.max(0, width - insets.left - insets.right - THREAD_GUTTER * 2);
  // The rows re-render when the mode or the handed body changes; both are held by reference.
  const placed = useMemo(() => placeOpenings(state.exchanges, state.openings), [state.exchanges, state.openings]);
  // R3 WP3: the one reply that can be stopped, and how stopping it stands. In a call the call answers, and its own controls stop it.
  const stopKey = replyStoppable ? stoppableReply(state) : null;
  const stopPhase = state.stop?.key === stopKey ? state.stop?.phase ?? null : null;
  const replyStop = useMemo<ReplyStop>(() => ({ phase: stopPhase, onStop: controller.stopReply }), [stopPhase, controller]);
  const rowInputs = useMemo(() => ({ selection, utteranceBody, replyCompanion, exchangeTrailer, readerName, placed, stopKey, replyStop }), [selection, utteranceBody, replyCompanion, exchangeTrailer, readerName, placed, stopKey, replyStop]);

  useEffect(() => {
    controller.ensureHistory();
  }, [controller]);

  // ---------------------------------------------------------------- assistive announcements
  // One announcement per state CHANGE, in the approved words only. The status lines also carry a
  // polite live region for Android; iOS has none, so the announcement is what reaches VoiceOver.
  const announced = useRef<{ submission: string | null; refused: boolean; failed: Set<string>; replies: Set<string>; history: string | null } | null>(null);
  useEffect(() => {
    const seen = announced.current;
    const phase = state.submission === null ? null : `${state.submission.key}:${state.submission.phase}`;
    const failed = new Set(state.exchanges.filter((e) => e.replyState === 'FAILED' || replyWithoutWords(e)).map((e) => e.userTurn.id));
    const replies = new Set(state.exchanges.filter((e) => e.reply !== null && !replyWithoutWords(e)).map((e) => e.reply!.id));
    for (const opening of state.openings) replies.add(opening.turnId);
    if (seen === null) {
      // The first read is the conversation-so-far, not news: nothing is announced for it.
      announced.current = { submission: phase, refused: state.refused, failed, replies, history: state.history };
      return;
    }
    if (phase !== seen.submission && state.submission !== null) {
      AccessibilityInfo.announceForAccessibility(state.submission.phase === 'AWAITING' ? copy.waitingForReply : copy.sendUnconfirmed);
    }
    if (state.refused && !seen.refused) AccessibilityInfo.announceForAccessibility(copy.sendRefused);
    for (const exchange of state.exchanges) {
      if (exchange.reply !== null && !replyWithoutWords(exchange) && !seen.replies.has(exchange.reply.id) && seen.history === 'READY') {
        AccessibilityInfo.announceForAccessibility(replyStopped(exchange) ? copy.replyStopped : copy.replyTurnName(exchange.reply.content));
      }
      if ((exchange.replyState === 'FAILED' || replyWithoutWords(exchange)) && !seen.failed.has(exchange.userTurn.id) && seen.history === 'READY') {
        AccessibilityInfo.announceForAccessibility(copy.replyFailed);
      }
    }
    for (const opening of state.openings) {
      if (!seen.replies.has(opening.turnId) && seen.history === 'READY') AccessibilityInfo.announceForAccessibility(copy.replyTurnName(opening.content));
    }
    if (state.history === 'UNAVAILABLE' && seen.history !== 'UNAVAILABLE') {
      AccessibilityInfo.announceForAccessibility(copy.historyUnavailable);
    }
    announced.current = { submission: phase, refused: state.refused, failed, replies, history: state.history };
  }, [state, copy]);

  // RECOVERY-01 Task 11 (device finding, 2026-12-12, iPhone): with the keyboard up, the composer kept the home
  // indicator's inset below its line, an empty band between the field and the keyboard. The keyboard covers that area,
  // so the inset is dropped while it is up. iOS only: Android's accepted layout is not touched.
  const [keyboardUp, setKeyboardUp] = useState(false);
  useEffect(() => {
    if (Platform.OS !== 'ios') return undefined;
    const show = Keyboard.addListener('keyboardWillShow', () => setKeyboardUp(true));
    const hide = Keyboard.addListener('keyboardWillHide', () => setKeyboardUp(false));
    return () => { show.remove(); hide.remove(); };
  }, []);
  const composerBottomInset = keyboardUp ? 0 : insets.bottom;

  // -------------------------------------------------------------------------------- scrolling
  // Open at the newest turn; follow a new reply down only when the reader is already near it; never
  // pull a reader away from older turns they are reading. Older pages load as the top approaches.
  const list = useRef<FlatList<ConversationExchangeView>>(null);
  const nearNewest = useRef(true);
  const positioned = useRef(false);
  // S8B-03 (CP2, device finding): a follow this surface started stays a follow until it reaches the newest turn, so a
  // thread end that grows again mid-animation is followed too; only the reader's own drag hands the position back.
  const following = useRef(false);
  // S8B-03 (CP2, device finding): a scroll to an end the native list cannot hold yet (it still has the previous height)
  // is clamped short, so a follow is applied again over the next two frames — unless the reader drags in between.
  const follow = useRef(0);
  // RECOVERY-01 Task 10 (device finding, 2026-12-10): the list moved up and down by itself and did not answer a drag.
  // A follow moves the list; the virtualized list then re-measures its rows, which changes the content height again; and
  // that change was taken for the thread growing, so it was followed again, without end. Three rules close the loop:
  //   1. a follow in progress is applied again only when the content is TALLER than the height it last aimed at - a
  //      height that only wavers is the list measuring itself, not the thread growing;
  //   2. while the reader is choosing messages (selection mode) nothing is followed: the list is theirs;
  //   3. opening is itself a follow, so the rows measured after the first placement still end at the newest turn
  //      (the surface opened in the middle of the conversation when the first placement met a partly measured list).
  //      It is over only once the NEWEST turn itself is on screen: the end of a list whose last rows are not drawn yet
  //      is not the newest turn. Until then it is placed, never animated, on every change of height.
  const followedHeight = useRef(0);
  const atNewest = useRef(true);
  const newestSeen = useRef(false);
  const exchangeCount = useRef(0);
  const settling = useRef(false);
  const selecting = useRef(false);
  // Kept current for the list's callbacks (which must keep their identity); written after render, before the list's
  // own layout events can arrive.
  const exchangesShown = state.exchanges.length;
  const choosing = selection !== null;
  useLayoutEffect(() => {
    exchangeCount.current = exchangesShown;
    selecting.current = choosing;
  }, [exchangesShown, choosing]);
  const endFollow = useCallback(() => {
    following.current = false;
    settling.current = false;
    followedHeight.current = 0;
  }, []);
  useEffect(() => {
    if (!choosing) return;
    // Entering selection re-lays every row: a follow still to be applied is dropped, and the place is the reader's.
    endFollow();
    nearNewest.current = false;
    follow.current += 1;
  }, [choosing, endFollow]);
  const onScroll = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      const { contentOffset, contentSize, layoutMeasurement } = event.nativeEvent;
      const near = contentSize.height - (contentOffset.y + layoutMeasurement.height) < FOLLOW_THRESHOLD;
      atNewest.current = near;
      if (near && (!settling.current || newestSeen.current || exchangeCount.current === 0)) endFollow();
      nearNewest.current = near || following.current;
      if (contentOffset.y < OLDER_THRESHOLD) controller.loadOlder();
    },
    [controller, endFollow],
  );
  // An animated follow that has come to rest is over: the reader is near the newest turn only if the list really is.
  // (A follow that stopped short of the end therefore ends there, and is never started again by the list's own layout.)
  const onMomentumScrollEnd = useCallback(() => {
    endFollow();
    nearNewest.current = atNewest.current;
  }, [endFollow]);
  const onViewableItemsChanged = useCallback(({ viewableItems }: { viewableItems: readonly ViewToken[] }) => {
    newestSeen.current = viewableItems.some((item) => item.index === exchangeCount.current - 1);
    if (newestSeen.current && settling.current && atNewest.current) endFollow();
  }, [endFollow]);
  // RECOVERY-01 Task 11 (device findings 2026-12-12, iPhone): the surface opened in the middle of the conversation, and
  // in the middle again on returning from a call. A placement at the end of a list whose last rows are not measured yet
  // lands short, and no later change of height placed it again. The newest turn is therefore PINNED for a short while:
  // placed again every 100 ms until the time is up. Only the reader's own drag (or selection mode) releases it early.
  const pinUntil = useRef(0);
  const pinTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pinToNewest = useCallback((ms: number) => {
    if (selecting.current) return;
    pinUntil.current = Date.now() + ms;
    nearNewest.current = true;
    list.current?.scrollToEnd({ animated: false });
    if (pinTimer.current !== null) return;
    const tick = () => {
      pinTimer.current = null;
      if (Date.now() >= pinUntil.current || selecting.current) return;
      list.current?.scrollToEnd({ animated: false });
      pinTimer.current = setTimeout(tick, PIN_STEP_MS);
    };
    pinTimer.current = setTimeout(tick, PIN_STEP_MS);
  }, []);
  useEffect(() => () => {
    pinUntil.current = 0;
    if (pinTimer.current !== null) clearTimeout(pinTimer.current);
    pinTimer.current = null;
  }, []);
  const onScrollBeginDrag = useCallback(() => {
    pinUntil.current = 0;
    endFollow();
    follow.current += 1;
  }, [endFollow]);
  const onContentSizeChange = useCallback((_width: number, height: number) => {
    const toEnd = (animated: boolean) => {
      const mine = (follow.current += 1);
      list.current?.scrollToEnd({ animated });
      const again = (frames: number) => requestAnimationFrame(() => {
        if (follow.current !== mine) return;
        list.current?.scrollToEnd({ animated });
        if (frames > 1) again(frames - 1);
      });
      again(2);
    };
    if (!positioned.current) {
      if (state.history !== 'LOADING') {
        positioned.current = true;
        following.current = true;
        settling.current = true;
        followedHeight.current = height;
        toEnd(false);
        pinToNewest(OPENING_PIN_MS);
      }
      return;
    }
    if (selecting.current || !nearNewest.current) return;
    if (following.current && (settling.current ? height === followedHeight.current : !(height > followedHeight.current))) return;
    following.current = true;
    followedHeight.current = height;
    toEnd(!reduceMotion && !settling.current);
  }, [reduceMotion, state.history, pinToNewest]);
  // RECOVERY-01 Task 11 (Product Owner, device finding 2026-12-12): the reader had to scroll by hand to see the message
  // they had just sent, and ANDEEL's reply to it. A NEW newest turn, and the arrival of the newest turn's reply, now take
  // the list to the newest turn whatever the reader's place was: it is their own act (or the answer to it), not an older
  // page loading above. It is the opening's own follow again (placed, not animated, until the newest turn is on screen),
  // and the reader's drag still hands the place back; nothing moves while they are choosing messages.
  const newestExchange = state.exchanges.length > 0 ? state.exchanges[state.exchanges.length - 1]! : null;
  const newestKey = newestExchange === null ? null : newestExchange.userTurn.id + (newestExchange.reply !== null ? ':reply' : '');
  const followedKey = useRef<string | null>(null);
  useEffect(() => {
    if (newestKey === null || followedKey.current === newestKey) return;
    const first = followedKey.current === null;
    followedKey.current = newestKey;
    if (first || !positioned.current) return;
    pinToNewest(FOLLOW_PIN_MS);
  }, [newestKey, pinToNewest]);
  // RECOVERY-01 Task 11 (PO, device finding 2026-12-12): read from the middle of the thread, a message the reader sends
  // (typed, or a voice note) took the list down only once ANDEEL had answered. The reader's own send now pins the list
  // to the newest turn at once: a new provisional submission, a new one waiting in the outbox, or a new voice note.
  const ownKey = [state.submission?.key ?? '', state.outbox.length > 0 ? state.outbox[state.outbox.length - 1]!.key : '', followSignal ?? ''].join('|');
  const ownSeen = useRef<string | null>(null);
  useEffect(() => {
    const first = ownSeen.current === null;
    const before = ownSeen.current;
    ownSeen.current = ownKey;
    if (first || before === ownKey || !positioned.current) return;
    // Only a NEW act moves the list: a submission resolving (its key leaving) is not one.
    const [sub, queued, signal] = ownKey.split('|');
    const [subBefore, queuedBefore, signalBefore] = (before ?? '||').split('|');
    if ((sub !== '' && sub !== subBefore) || (queued !== '' && queued !== queuedBefore) || (signal !== '' && signal !== signalBefore)) pinToNewest(FOLLOW_PIN_MS);
  }, [ownKey, pinToNewest]);


  // ------------------------------------------------------------------------- depth control
  const doorRef = useRef<View | null>(null);
  useEffect(() => {
    if (!focusDepthControl || !ready) return;
    const node = doorRef.current === null ? null : findNodeHandle(doorRef.current);
    if (node !== null) AccessibilityInfo.setAccessibilityFocus(node);
  }, [focusDepthControl, ready]);

  // W3-01: returning from Settings puts the reader back on the entry they left from.
  const settingsRef = useRef<View | null>(null);
  useEffect(() => {
    if (!focusSettingsEntry || !ready) return;
    const node = settingsRef.current === null ? null : findNodeHandle(settingsRef.current);
    if (node !== null) AccessibilityInfo.setAccessibilityFocus(node);
  }, [focusSettingsEntry, ready]);

  if (!ready) {
    // The faces are bundled and register in a moment; until then the World shows and nothing else.
    return <View style={{ flex: 1, backgroundColor: palette.world }} testID={CONVERSATION_SURFACE_TEST_ID} />;
  }

  const submission = state.submission;
  // Sent and not confirmed yet: the issued submission, then what waits its turn behind it, in the order sent.
  const pending = (submission === null ? 0 : 1) + state.outbox.length;
  // The composer is never locked: Send is there whenever there are words, until the bound on unresolved submissions.
  const canSend = state.draft.trim().length > 0 && pending < MAX_PENDING_SUBMISSIONS;
  const composerDirection = state.draft.length === 0 ? fallback : directedParagraphs(state.draft, fallback)[0].direction;

  // Task 11: once the server's own exchange for the issued words is in the thread (read while the request is still in
  // flight), the thread shows it - committed words, pending line or reply - and the provisional copy steps aside.
  const issuedShown = submission !== null && state.exchanges.some((exchange) => exchange.userTurn.idempotencyKey === submission.key);
  const waitingLine =
    submission !== null && submission.phase === 'AWAITING' && !issuedShown ? (
      <WaitingLine stop={stopKey === submission.key ? replyStop : null} copy={copy} side={theirs} palette={palette} language={language} testID="andeel-conversation-awaiting" />
    ) : null;
  // The provisional words follow the committed thread in the order they will be answered: the issued ones, the waiting
  // line for their reply, then the ones still waiting their turn.
  const awaiting = pending === 0 ? null : (
    <View testID="andeel-conversation-provisional">
      {submission === null || issuedShown ? null : (
        <ProvisionalRow id={submission.key} content={submission.content} hint={submission.phase === 'AWAITING' ? copy.waitingForReply : copy.sendUnconfirmed}
          copy={copy} palette={palette} language={language} contentWidth={contentWidth} readerName={readerName} />
      )}
      {waitingLine}
      {state.outbox.map((queued) => (
        <ProvisionalRow key={queued.key} id={queued.key} content={queued.content} hint={copy.waitingForReply}
          copy={copy} palette={palette} language={language} contentWidth={contentWidth} readerName={readerName} />
      ))}
    </View>
  );
  // The handed tail follows the committed thread and is hidden while a selection mode is on.
  const footer =
    threadTail === null || selection !== null ? awaiting : (
      <View>
        {awaiting}
        <View testID="andeel-conversation-tail">{threadTail}</View>
      </View>
    );

  const historyFailure =
    state.history === 'UNAVAILABLE' ? (
      <View testID="andeel-conversation-history-unavailable" style={{ alignItems: 'center', paddingVertical: 24 }}>
        <Text
          accessibilityLiveRegion="polite"
          accessibilityLanguage={language}
          style={{ ...typeStyle('supporting'), color: palette.error, textAlign: 'center', writingDirection: fallback }}
        >
          {copy.historyUnavailable}
        </Text>
        <Control palette={palette} language={language} accessibilityLabel={copy.tryAgain} onPress={controller.retryHistory} testID="andeel-conversation-history-retry" style={{ marginTop: 8, paddingHorizontal: 12 }}>
          <Text style={{ ...typeStyle('action'), color: palette.restInk }}>{copy.tryAgain}</Text>
        </Control>
      </View>
    ) : null;

  return (
    <KeyboardAvoidingView
      testID={CONVERSATION_SURFACE_TEST_ID}
      // The composer must stay above the keyboard on both platforms. iOS overlays the keyboard, and
      // Android 15+ enforces edge-to-edge, where the window no longer resizes for it either — measured
      // on the API 36 proof emulator, the composer and its Send stayed under the keyboard without
      // this. `padding` is computed from the real overlap between this view and the keyboard, so on
      // a platform that still resizes the window the overlap is zero and nothing is added twice.
      behavior="padding"
      // An explicit LEFT-TO-RIGHT frame: every side below is physical, computed from the language.
      style={{ flex: 1, backgroundColor: palette.world, direction: 'ltr' }}
    >
      {/* The upper chrome: its one own control, Conversation → Analysis, at the reader's END edge; the handed entry at START. */}
      {selection !== null ? (
        // S7-02: while a selection mode is on, the upper chrome names the mode and offers nothing else (G1.1-R3 §B7).
        <View
          testID="andeel-selection-title"
          style={{
            paddingTop: insets.top,
            paddingLeft: insets.left + 24,
            paddingRight: insets.right + 24,
            minHeight: insets.top + HEADER_MIN_HEIGHT,
            justifyContent: 'center',
            alignItems: mine === 'right' ? 'flex-end' : 'flex-start',
          }}
        >
          <Text accessibilityRole="header" accessibilityLanguage={language} style={{ ...typeStyle('action'), color: palette.primary, textAlign: textAlignFor(mine), writingDirection: fallback }}>
            {selection.title}
          </Text>
        </View>
      ) : (
      <View
        style={{
          paddingTop: insets.top,
          paddingLeft: insets.left + 10,
          paddingRight: insets.right + 10,
          minHeight: insets.top + HEADER_MIN_HEIGHT,
          alignItems: 'center',
          justifyContent: chromeStart !== null ? 'space-between' : endSide === 'right' ? 'flex-end' : 'flex-start',
          // The reader's START edge holds the handed entry; the frame is physical, so START is the side opposite END.
          flexDirection: chromeStart !== null && endSide === 'left' ? 'row-reverse' : 'row',
        }}
      >
        {chromeStart === null ? null : <View testID="andeel-chrome-start">{chromeStart}</View>}
        {/* Slice E D-3 (PO D-c): the door may shrink and wrap its word, so it never leaves the screen at large text. */}
        <View style={{ flexDirection: endSide === 'right' ? 'row' : 'row-reverse', alignItems: 'center', flexShrink: 1 }}>
        <Control
          palette={palette}
          language={language}
          accessibilityLabel={depthNameSuffix === null ? copy.doorName : copy.doorName + depthNameSuffix}
          onPress={onOpenAnalysis}
          testID="andeel-depth-to-analysis"
          controlRef={(node) => {
            doorRef.current = node;
          }}
          style={{ paddingHorizontal: 12, flexShrink: 1 }}
        >
          <View style={{ flexDirection: fallback === 'rtl' ? 'row-reverse' : 'row', alignItems: 'center', flexShrink: 1 }}>
            <Glyph name="depth" color={palette.restInk} direction={fallback} />
            <Text style={{ ...typeStyle('action'), color: palette.restInk, flexShrink: 1, ...(fallback === 'rtl' ? { marginRight: 6 } : { marginLeft: 6 }) }}>
              {copy.doorLabel}
            </Text>
          </View>
        </Control>
        {/* S7-02: the handed END-edge action stands outermost, after the depth control (G1.1-R3 §B7). */}
        {chromeEnd === null ? null : <View testID="andeel-chrome-end" style={endSide === 'right' ? { marginLeft: 4 } : { marginRight: 4 }}>{chromeEnd}</View>}
        </View>
      </View>
      )}

      {/*
        W3-01 — Personal ANDEEL's own row (P4-C1 S-B), directly beneath the upper chrome and on the World:
        no card and no surface of its own. The General Settings entry stands at the reader's END edge,
        icon-only in the rest ink, and carries its approved name.
      */}
      {onOpenSettings === undefined ? null : (
        // Slice E D-3: ONE element at every size (no remount at the threshold); it scrolls only past the row's room.
        <ScrollView style={[{ flexGrow: 0 }, personalRowScrolls ? { maxHeight: personalRowRoom } : null]} scrollEnabled={personalRowScrolls}
          bounces={false} showsVerticalScrollIndicator={personalRowScrolls} keyboardShouldPersistTaps="always"
          onContentSizeChange={(_w, h) => setPersonalRowContent((current) => (current === Math.ceil(h) ? current : Math.ceil(h)))}>
        <View
          testID="andeel-personal-row"
          pointerEvents={selection === null ? 'auto' : 'none'}
          importantForAccessibility={selection === null ? 'auto' : 'no-hide-descendants'}
          accessibilityElementsHidden={selection !== null}
          style={{
            opacity: selection === null ? 1 : 0,
            paddingLeft: insets.left + 10,
            paddingRight: insets.right + 10,
            // S6-01: with a second entry the row may grow, so no entry is ever cut short (320 points, large text).
            ...(personalSecondEntry === null ? { height: PERSONAL_ROW_HEIGHT } : { minHeight: PERSONAL_ROW_HEIGHT }),
            // With a start-edge entry the row is laid out from the reader's start, so the screen reader reaches the
            // entry first in both languages; the entry takes the free width and the Settings entry keeps the end edge.
            flexDirection: personalEntry !== null && endSide === 'left' ? 'row-reverse' : 'row',
            alignItems: 'center',
            justifyContent: endSide === 'right' ? 'flex-end' : 'flex-start',
          }}
        >
          {personalEntry === null ? null : (
            <View testID="andeel-personal-row-start" style={{ flex: 1, flexDirection: endSide === 'right' ? 'row' : 'row-reverse', flexWrap: personalSecondEntry === null ? 'nowrap' : 'wrap' }}>
              {personalEntry}
              {personalSecondEntry ?? null}
            </View>
          )}
          <Control
            palette={palette}
            language={language}
            accessibilityLabel={copy.settingsName}
            onPress={onOpenSettings}
            testID="andeel-settings-entry"
            controlRef={(node) => {
              settingsRef.current = node;
            }}
            style={{ width: MIN_TARGET, height: MIN_TARGET, alignItems: 'center' }}
          >
            <Glyph name="settings" color={palette.restInk} direction={fallback} />
          </Control>
        </View>
        </ScrollView>
      )}

      <FlatList
        ref={list}
        testID="andeel-conversation-thread"
        data={state.exchanges}
        keyExtractor={(exchange) => exchange.userTurn.id}
        renderItem={({ item }) => <ExchangeRow exchange={item} stop={rowInputs.stopKey !== null && rowInputs.stopKey === item.userTurn.idempotencyKey ? rowInputs.replyStop : null} openings={rowInputs.placed.after.get(item.userTurn.id) ?? NO_OPENINGS} copy={copy} palette={palette} language={language} contentWidth={contentWidth} selection={rowInputs.selection} utteranceBody={rowInputs.utteranceBody} replyCompanion={rowInputs.replyCompanion} exchangeTrailer={rowInputs.exchangeTrailer} readerName={rowInputs.readerName} />}
        extraData={rowInputs}
        // RECOVERY-01 Task 11: every loaded row is drawn on opening, so the end of the list is the newest turn and not an
        // estimate past the first ten rows (the list opened in the middle on the iPhone).
        initialNumToRender={Math.max(10, state.exchanges.length)}
        ListHeaderComponent={state.exchanges.length > 0 ? (
          selection !== null ? (
            <View>
              {historyFailure}
              <OpeningRows openings={placed.head} selection={selection} copy={copy} palette={palette} language={language} contentWidth={contentWidth} />
            </View>
          ) : threadHead === null ? historyFailure : (
            <View>
              {historyFailure}
              <View testID="andeel-conversation-head">{threadHead}</View>
            </View>
          )
        ) : null}
        // An empty list is either a history that could not be read, or — once READ — a genuinely empty
        // Conversation, which is where the W1B-01 opening belongs.
        // (Stage 6B: unless ANDEEL began it: then its words are the thread.)
        ListEmptyComponent={state.history !== 'READY' ? historyFailure : placed.head.length === 0 ? (opening ?? null) : (
          <OpeningRows openings={placed.head} selection={selection} copy={copy} palette={palette} language={language} contentWidth={contentWidth} />
        )}
        ListFooterComponent={footer}
        onScroll={onScroll}
        onScrollBeginDrag={onScrollBeginDrag}
        onMomentumScrollEnd={onMomentumScrollEnd}
        onViewableItemsChanged={onViewableItemsChanged}
        scrollEventThrottle={64}
        onContentSizeChange={onContentSizeChange}
        maintainVisibleContentPosition={{ minIndexForVisible: 0 }}
        keyboardShouldPersistTaps="handled"
        style={{ flex: 1 }}
        contentContainerStyle={{
          flexGrow: 1,
          justifyContent: 'flex-end',
          paddingTop: 14,
          paddingBottom: 26,
          paddingLeft: insets.left + THREAD_GUTTER,
          paddingRight: insets.right + THREAD_GUTTER,
        }}
      />

      {selection !== null ? <View testID="andeel-selection-bar">{selection.bar}</View> : null}

      {selection !== null ? null : discussion}

      {selection === null && submission !== null && submission.phase === 'UNCONFIRMED' ? (
        <View
          testID="andeel-conversation-unconfirmed"
          style={{
            paddingLeft: insets.left + 20,
            paddingRight: insets.right + 20,
            paddingBottom: 4,
            alignItems: mine === 'right' ? 'flex-end' : 'flex-start',
          }}
        >
          <Text
            accessibilityLiveRegion="polite"
            accessibilityLanguage={language}
            style={{ ...typeStyle('supporting'), color: palette.error, textAlign: textAlignFor(mine), writingDirection: fallback }}
          >
            {copy.sendUnconfirmed}
          </Text>
          <Control palette={palette} language={language} accessibilityLabel={copy.tryAgain} onPress={controller.retrySubmission} testID="andeel-conversation-send-retry" style={{ paddingHorizontal: 12 }}>
            <Text style={{ ...typeStyle('action'), color: palette.restInk }}>{copy.tryAgain}</Text>
          </Control>
        </View>
      ) : null}

      {/* A definitive refusal: the words (and any that waited behind them) are back in the composer, editable. No retry is offered. */}
      {selection === null && submission === null && state.refused ? (
        <View
          testID="andeel-conversation-refused"
          style={{
            paddingLeft: insets.left + 20,
            paddingRight: insets.right + 20,
            paddingBottom: 4,
            alignItems: mine === 'right' ? 'flex-end' : 'flex-start',
          }}
        >
          <Text
            accessibilityLiveRegion="polite"
            accessibilityLanguage={language}
            style={{ ...typeStyle('supporting'), color: palette.error, textAlign: textAlignFor(mine), writingDirection: fallback }}
          >
            {copy.sendRefused}
          </Text>
        </View>
      ) : null}

      {/* FIELD — the composer. One lower line; Send at the END edge, present only with words to send. */}
      {selection !== null ? null : composerOverride !== null ? (
        <View
          testID="andeel-conversation-composer-override"
          style={{ backgroundColor: palette.field, paddingTop: 10, paddingBottom: composerBottomInset + 10, paddingLeft: insets.left + 14, paddingRight: insets.right + 14 }}
        >
          {composerOverride}
        </View>
      ) : (
      <View
        testID="andeel-conversation-composer"
        style={{
          backgroundColor: palette.field,
          paddingTop: 10,
          paddingBottom: composerBottomInset + 10,
          paddingLeft: insets.left + 20,
          paddingRight: insets.right + 14,
          flexDirection: endSide === 'right' ? 'row' : 'row-reverse',
          alignItems: 'flex-end',
        }}
      >
        <View style={{ flex: 1, minHeight: MIN_TARGET, justifyContent: 'center', marginHorizontal: 6 }}>
          <TextInput
            testID="andeel-conversation-input"
            accessibilityLabel={copy.composerName}
            accessibilityLanguage={language}
            placeholder={copy.composerPlaceholder}
            placeholderTextColor={palette.tertiary}
            value={composer.value}
            onChangeText={composer.onChangeText}
            // Never locked: the reader goes on writing while a reply is awaited (Task 11 Corrective Round 01).
            editable
            multiline
            maxLength={MAX_SUBMISSION_LENGTH}
            // Enter makes a new line; the Send control is the only way to send (§3.1).
            submitBehavior="newline"
            selectionColor={palette.primary}
            cursorColor={palette.primary}
            style={{
              ...typeStyle('body'),
              color: palette.primary,
              maxHeight: typeStyle('body').lineHeight * COMPOSER_MAX_LINES,
              // UI-POLISH-01: with the refined body leading (26) the field itself stays the 44-point target. 26 + 9 + 9 is
              // 44; 7 + 7 measured 40.6 on the HONOR. The text stays centred.
              minHeight: MIN_TARGET,
              paddingTop: 9,
              paddingBottom: 9,
              paddingHorizontal: 0,
              textAlign: composerDirection === 'rtl' ? 'right' : 'left',
              writingDirection: composerDirection,
            }}
          />
          <View style={{ height: 1, backgroundColor: palette.tertiary }} />
        </View>
        {canSend ? (
          <Control palette={palette} language={language} accessibilityLabel={copy.sendName} onPress={composer.onSend} testID="andeel-conversation-send" style={{ width: MIN_TARGET, alignItems: 'center' }}>
            <Glyph name="send" color={palette.primary} direction={fallback} />
          </Control>
        ) : pending === 0 && composerEnd !== null ? (
          <View testID="andeel-conversation-composer-end">{composerEnd}</View>
        ) : null}
      </View>
      )}

      {/* S7-02: what the END-edge action anchors, over the surface; it takes no touch it does not draw (no scrim). */}
      {overlay === null ? null : (
        <View testID="andeel-conversation-overlay" pointerEvents="box-none" style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 }}>
          {overlay}
        </View>
      )}
    </KeyboardAvoidingView>
  );
}
