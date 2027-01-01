/**
 * S7-02 — the Personal Replay entry's presentation: the END-edge control, its ASIDE, the selection mode's bar and the
 * one saved / unavailable line. G1.1-R3 is the reference for its behaviour and placement (§B7), not its code.
 *
 *   - The control is one quiet 44 × 44 media glyph at the upper chrome's END edge, after the depth control; the glyph
 *     never mirrors. While the hint is open and nothing is committed yet, its slot is held empty, so nothing shifts
 *     when it appears.
 *   - The ASIDE is anchored to the control under the upper chrome, with no scrim: the conversation stays where it is.
 *     A choice, a second press of the control or Android Back closes it.
 *   - The selection mode is the conversation's own messages, through the `ConversationSurface` selection seam. Its bar
 *     stands where the composer is; the composer's words are untouched and return with it.
 *
 * REPLAY-RECOVERY-01 (the Product Owner's D-05 / D-06 / D-07, 2026-12-01): nothing is saved first. The whole conversation
 * opens at once; a part opens with RS-02 «فتح إعادة العرض» once one message (or more) is chosen. The reader is told only
 * the three outcomes - it opened (the player shows it), «هذا غير متاح الآن.», or «تعذّر ذلك الآن.» with «إعادة المحاولة» -
 * and nothing while it opens but a busy state (there is no loading sentence). Every word is an APPROVED row.
 *
 * Every word is `copy.ts`'s or `save-copy.ts`'s. Nothing here reads or draws any Analysis, map, graphic or motion state, and nothing here
 * holds selection state: the controller does, by message id.
 */
import { useEffect, useMemo, useRef, useSyncExternalStore } from 'react';
import { AccessibilityInfo, BackHandler, findNodeHandle, Text, View } from 'react-native';

import {
  CONVERSATION_HEADER_MIN_HEIGHT,
  Control,
  Glyph,
  MIN_TARGET,
  oppositeSide,
  readerDirection,
  readerSide,
  typeStyle,
  usePalette,
  type ConversationSelection,
  type ConversationSelectionMark,
} from '../conversation';
import type { ChromeLanguage } from '../orientation-chrome';
import type { ConversationExchangeView, ConversationOpeningView } from '../runtime-entry';
import { replayEntryCopy } from './copy';
import { replayPartsCopy } from './parts-copy';
import { replaySaveCopy } from './save-copy';
import { displayedMessageIds } from './replay-anchors';
import type { ReplayEntryController, ReplaySelectionState } from './replay-entry-controller';

const BUSY_OPACITY = 0.6;
const MENU_MIN_WIDTH = 232;
const MENU_RADIUS = 14;

interface ConversationReading {
  getState(): { readonly exchanges: readonly ConversationExchangeView[]; readonly openings?: readonly ConversationOpeningView[] };
  subscribe(listener: () => void): () => void;
}

export interface ReplayEntryControlProps {
  readonly controller: ReplayEntryController;
  readonly language: ChromeLanguage;
}

/** The END-edge control. Nothing at all while the hint is closed; an empty held slot until something is committed. */
export function ReplayEntryControl({ controller, language }: ReplayEntryControlProps) {
  const state = useSyncExternalStore(controller.subscribe, controller.getState);
  const palette = usePalette();
  const copy = replayEntryCopy(language);
  const ref = useRef<View | null>(null);
  const engaged = state.menu !== null || state.selection !== null;
  const wasEngaged = useRef(engaged);

  useEffect(() => {
    controller.ensure();
  }, [controller]);

  // Leaving the ASIDE or the selection returns the screen reader to the control that opened it.
  useEffect(() => {
    if (wasEngaged.current && !engaged) {
      const node = ref.current === null ? null : findNodeHandle(ref.current);
      if (node !== null) AccessibilityInfo.setAccessibilityFocus(node);
    }
    wasEngaged.current = engaged;
  }, [engaged]);

  if (state.status === 'UNKNOWN' || state.status === 'HIDDEN') return null;
  if (state.status === 'RESERVED') {
    return (
      <View
        testID="andeel-replay-entry-slot"
        style={{ width: MIN_TARGET, height: MIN_TARGET }}
        accessible={false}
        importantForAccessibility="no-hide-descendants"
        accessibilityElementsHidden
      />
    );
  }
  return (
    <Control
      palette={palette}
      language={language}
      accessibilityLabel={copy.replayName}
      accessibilityState={{ expanded: state.menu !== null }}
      onPress={() => (state.menu === null ? controller.openMenu() : controller.closeMenu())}
      controlRef={(node) => {
        ref.current = node;
      }}
      testID="andeel-replay-entry"
      style={{ width: MIN_TARGET, alignItems: 'center' }}
    >
      <Glyph name="replay" color={palette.primary} direction={readerDirection(language)} />
    </Control>
  );
}

export interface ReplayEntryMenuProps {
  readonly controller: ReplayEntryController;
  readonly language: ChromeLanguage;
  readonly insets: { readonly top: number; readonly left: number; readonly right: number };
}

/** The ASIDE, anchored under the control at the END edge. No scrim: nothing else on the surface is covered. */
export function ReplayEntryMenu({ controller, language, insets }: ReplayEntryMenuProps) {
  const state = useSyncExternalStore(controller.subscribe, controller.getState);
  const palette = usePalette();
  const copy = replayEntryCopy(language);
  const open = state.menu !== null;

  useEffect(() => {
    if (!open) return undefined;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      controller.closeMenu();
      return true;
    });
    return () => subscription.remove();
  }, [controller, open]);

  if (state.menu === null) return null;
  const end = oppositeSide(readerSide(language));
  const writing = readerDirection(language);
  const item = (label: string, choice: 'WHOLE' | 'PART', testID: string) => (
    <Control palette={palette} language={language} accessibilityLabel={label} onPress={() => controller.choose(choice)} testID={testID} style={{ paddingHorizontal: 14 }}>
      <Text style={{ ...typeStyle('action'), color: palette.primary, writingDirection: writing, textAlign: readerSide(language) }}>{label}</Text>
    </Control>
  );
  return (
    <View
      testID="andeel-replay-menu"
      accessibilityLanguage={language}
      style={{
        position: 'absolute',
        top: insets.top + CONVERSATION_HEADER_MIN_HEIGHT,
        ...(end === 'left' ? { left: insets.left + 10 } : { right: insets.right + 10 }),
        minWidth: MENU_MIN_WIDTH,
        paddingVertical: 6,
        borderRadius: MENU_RADIUS,
        backgroundColor: palette.field,
        borderWidth: 1,
        borderColor: palette.tertiary,
      }}
    >
      {item(copy.whole, 'WHOLE', 'andeel-replay-choose-whole')}
      {item(copy.part, 'PART', 'andeel-replay-choose-part')}
    </View>
  );
}

export interface ReplaySelectionBarProps {
  readonly controller: ReplayEntryController;
  readonly selection: ReplaySelectionState;
  readonly language: ChromeLanguage;
  readonly insets: { readonly left: number; readonly right: number; readonly bottom: number };
}

/** The selection mode's bar, where the composer stands: what is chosen, Cancel, then the one primary action. */
export function ReplaySelectionBar({ controller, selection, language, insets }: ReplaySelectionBarProps) {
  const palette = usePalette();
  const copy = replayEntryCopy(language);
  const saveCopy = replaySaveCopy(language);
  const writing = readerDirection(language);
  const saving = selection.command?.phase === 'OPENING';
  // It did not work: «إعادة المحاولة» opens the same part again.
  const failed = selection.command?.phase === 'FAILED';
  const canOpen = selection.command === null && selection.range !== null;

  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      controller.cancel();
      return true;
    });
    return () => subscription.remove();
  }, [controller]);

  const problem = selection.problem === 'NOT_AVAILABLE' ? copy.notAvailable : selection.problem === 'FAILED' ? copy.failed : null;
  // What is chosen: the hint until a message is, then how many messages it holds, and in how many parts when they are several.
  const range = selection.range;
  const parts = replayPartsCopy(language);
  const what = range === null ? copy.pickHint : range.parts.length > 1 ? parts.countInParts(range.messageCount, range.parts.length) : copy.count(range.messageCount);
  // Once a part is ended: how another is added and a message left out. Nothing while a part waits for its end, or something went wrong.
  const more = range !== null && selection.anchor === null && selection.command === null && problem === null ? parts.moreHint : null;
  const primaryLabel = failed ? saveCopy.tryAgain : saveCopy.openReplay;
  const primaryEnabled = failed || canOpen;

  return (
    <View
      testID="andeel-replay-selection-bar"
      accessibilityLanguage={language}
      style={{
        direction: writing,
        backgroundColor: palette.field,
        paddingTop: 10,
        paddingBottom: insets.bottom + 10,
        paddingStart: (writing === 'rtl' ? insets.right : insets.left) + 20,
        paddingEnd: (writing === 'rtl' ? insets.left : insets.right) + 10,
      }}
    >
      {problem === null ? null : (
        <Text testID="andeel-replay-problem" accessibilityLiveRegion="polite" style={{ ...typeStyle('supporting'), color: palette.error, writingDirection: writing, paddingBottom: 4 }}>
          {problem}
        </Text>
      )}
      {more === null ? null : (
        <Text testID="andeel-replay-selection-more" style={{ ...typeStyle('supporting'), color: palette.tertiary, writingDirection: writing, paddingBottom: 4 }}>{more}</Text>
      )}
      <View style={{ flexDirection: 'row', alignItems: 'center', columnGap: 8 }}>
        <Text testID="andeel-replay-selection-what" accessibilityLiveRegion="polite" style={{ flex: 1, ...typeStyle('supporting'), color: palette.tertiary, writingDirection: writing }}>
          {what ?? ''}
        </Text>
        <Control
          palette={palette}
          language={language}
          accessibilityLabel={copy.cancel}
          accessibilityState={{ disabled: saving }}
          onPress={controller.cancel}
          testID="andeel-replay-cancel"
          style={{ paddingHorizontal: 10, opacity: saving ? BUSY_OPACITY : 1 }}
        >
          <Text style={{ ...typeStyle('action'), color: palette.restInk, writingDirection: writing }}>{copy.cancel}</Text>
        </Control>
        <Control
          palette={palette}
          language={language}
          accessibilityLabel={primaryLabel}
          accessibilityState={{ busy: saving, disabled: !primaryEnabled }}
          onPress={failed ? controller.retry : controller.confirm}
          testID={failed ? 'andeel-replay-try-again' : 'andeel-replay-open'}
          style={{ paddingHorizontal: 10, opacity: primaryEnabled ? 1 : BUSY_OPACITY }}
        >
          <Text style={{ ...typeStyle('action'), color: palette.primary, writingDirection: writing }}>{primaryLabel}</Text>
        </Control>
      </View>
    </View>
  );
}

/**
 * The selection mode handed to `ConversationSurface`, derived from the controller's state and the conversation's
 * displayed messages; `null` while no selection is on. It holds no state of its own.
 */
export function useReplaySelection(
  controller: ReplayEntryController,
  conversation: ConversationReading,
  language: ChromeLanguage,
  insets: { readonly left: number; readonly right: number; readonly bottom: number },
): ConversationSelection | null {
  const state = useSyncExternalStore(controller.subscribe, controller.getState);
  const exchanges = useSyncExternalStore(conversation.subscribe, () => conversation.getState().exchanges);
  const openings = useSyncExternalStore(conversation.subscribe, () => conversation.getState().openings);
  const copy = replayEntryCopy(language);
  const selection = state.selection;
  return useMemo(() => {
    if (selection === null) return null;
    // Every message shown can be chosen (REPLAY-RECOVERY-01, D-02 / D-03: the newest one too); what opens is EXACTLY what
    // the server will open - the messages chosen, never extended to an answer and never shortened.
    const displayed = displayedMessageIds(exchanges, openings);
    const inside = new Set(selection.range?.messageIds ?? []);
    const marks = new Map<string, ConversationSelectionMark>();
    displayed.forEach((id, i) => {
      const mark = inside.has(id) ? 'IN' as const : 'OUT' as const;
      marks.set(id, Object.freeze({
        mark,
        joinAbove: mark === 'IN' && i > 0 && inside.has(displayed[i - 1]!),
        joinBelow: mark === 'IN' && i + 1 < displayed.length && inside.has(displayed[i + 1]!),
      }));
    });
    return Object.freeze({
      title: copy.part,
      interactive: selection.command?.phase !== 'OPENING',
      markOf: (id: string) => marks.get(id.toLowerCase()) ?? null,
      onToggle: (id: string) => controller.toggle(id),
      bar: <ReplaySelectionBar controller={controller} selection={selection} language={language} insets={insets} />,
    });
  }, [controller, copy, exchanges, openings, insets, language, selection]);
}

export interface ReplayNoticeLineProps {
  readonly controller: ReplayEntryController;
  readonly language: ChromeLanguage;
  readonly insets: { readonly left: number; readonly right: number };
}

/**
 * The one line of an act of the whole conversation or a call, above the composer, never a dialog (REPLAY-RECOVERY-01):
 * busy while it opens (said to assistive technology only), «هذا غير متاح الآن.» when it is not available (the line goes
 * when the conversation moves on), or «تعذّر ذلك الآن.» with «إعادة المحاولة» when it did not work. When it opens, the
 * player shows it and the line is gone.
 */
export function ReplayNoticeLine({ controller, language, insets }: ReplayNoticeLineProps) {
  const state = useSyncExternalStore(controller.subscribe, controller.getState);
  const palette = usePalette();
  const copy = replayEntryCopy(language);
  if (state.notice === null) return null;
  const writing = readerDirection(language);
  if (state.notice === 'OPENING') {
    return <View testID="andeel-replay-notice-opening" accessible accessibilityState={{ busy: true }} style={{ minHeight: 24 }} />;
  }
  const text = state.notice === 'FAILED' ? copy.failed : copy.notAvailable;
  return (
    <View
      testID="andeel-replay-notice"
      accessibilityLanguage={language}
      style={{
        direction: writing,
        paddingTop: 8,
        paddingBottom: 4,
        paddingStart: (writing === 'rtl' ? insets.right : insets.left) + 20,
        paddingEnd: (writing === 'rtl' ? insets.left : insets.right) + 10,
      }}
    >
      <View accessible accessibilityLiveRegion="polite">
        <Text style={{ ...typeStyle('supporting'), color: palette.secondary, writingDirection: writing }}>{text}</Text>
      </View>
      {state.notice === 'FAILED' ? (
        <Control palette={palette} language={language} accessibilityLabel={copy.tryAgain} onPress={controller.retry} testID="andeel-replay-notice-try-again"
          style={{ alignSelf: 'flex-start', paddingHorizontal: 12, marginTop: 2 }}>
          <Text style={{ ...typeStyle('action'), color: palette.primary, writingDirection: writing }}>{copy.tryAgain}</Text>
        </Control>
      ) : null}
    </View>
  );
}
