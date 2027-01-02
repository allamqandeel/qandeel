/**
 * W3-MEGA-U (E2E-D-14) — «فهم قنديل» / ANDEEL Understanding, a depth of Personal ANDEEL (P1 §11).
 *
 * Not a route, a world, a Settings group, a Profile or a dashboard: the Personal world shows it over itself and keeps
 * everything beneath it exactly as it was, so Back returns to the same place, in the same Session.
 *
 *   - First view: the reader's current understanding, most recently changed first. Each item is its title (a theme),
 *     its current summary and its confidence IN WORDS. No percentage, score, rank or diagnostic label, and no empty
 *     category tab: when there is nothing, one honest sentence says so.
 *   - Detail: the same item, then only the explanation that exists — the reader's own supporting context («الأدلة»),
 *     contradictory context («التناقضات»), alternatives, unresolved points and how it evolved. An empty part is left
 *     out, never filled in. This is a user-facing explanation, not the model's reasoning.
 *   - "Talk to ANDEEL about this" returns the reader to their Conversation with that item as its bounded context.
 *     It is not an editor: nothing is written into the composer and nothing is sent.
 *   - S8A-05 CP2 — «شارك في العالم العام»: the item's shown summary, at the exact revision shown, becomes the material of
 *     a PRIVATE Public topic draft, which the composition opens in Public World. Offered only while the summary is shown
 *     and not under review; a changed item asks the reader to open it again. Its words are the S8A-05 CP2 copy's.
 *   - 0321 — «ما يتذكره أنديل»: on the first view, the facts ANDEEL keeps, each with «تصحيح» (UnderstandingFacts.tsx).
 *   - 0343 — below them, what ANDEEL does not rely on and has not erased: «العودة إلى الاعتماد عليها» and «محو نهائي».
 *
 * The frame is laid out logically (`direction`), so start and end are the reader's in Arabic and English alike, and
 * every colour is the canonical palette's in the reader's effective (non-Analysis) appearance.
 */
import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { AccessibilityInfo, BackHandler, ScrollView, Text, View, findNodeHandle } from 'react-native';

import { AppearanceStatusBar } from '../appearance';
import { Control, Glyph, MIN_TARGET, typeStyle, useConversationTypeface, usePalette, type ConversationPalette } from '../conversation';
import type { ChromeLanguage } from '../orientation-chrome';
import type { UnderstandingDetailView, UnderstandingItemView } from '../runtime-entry';
import { publicComposeCopy } from '../public-compose/copy';
import { publicSourceCopy } from '../public-compose/source-copy';
import { understandingCopy, type UnderstandingCopy } from './copy';
import type { UnderstandingController } from './understanding-controller';
import type { CognitiveConsentController, CognitiveConsentControllerState } from './cognitive-consent-controller';
import { CognitiveConsentSection } from './CognitiveConsentSection';
import { UnderstandingFacts, UnderstandingStopped } from './UnderstandingFacts';

export const UNDERSTANDING_SURFACE_TEST_ID = 'andeel-understanding';

export interface UnderstandingSurfaceProps {
  readonly controller: UnderstandingController;
  readonly language: ChromeLanguage;
  readonly insets: { readonly top: number; readonly right: number; readonly bottom: number; readonly left: number };
  /** Back to the Personal world, exactly as it was. */
  readonly onBack: () => void;
  /** "Talk to ANDEEL about this" was recorded: return to the Conversation. */
  readonly onTalk: () => void;
  /**
   * S8A-05 CP2 — «شارك في العالم العام»: make a private Public topic draft from the item shown, at its revision. OPENED:
   * the composition opens it; CHANGED: the item is no longer the one shown; FAILED: nothing was made. Absent: no action.
   */
  readonly onShare?: (ref: string, revision: string) => Promise<UnderstandingShareResult>;
  /**
   * ISR-01 (DEC-01) — the cognitive-analysis consent and its management (the same text, the state, pause / resume /
   * withdraw / delete). On the first view: first while the person is asked, last otherwise. Absent: not shown.
   */
  readonly consent?: CognitiveConsentController;
}

export type UnderstandingShareResult = 'OPENED' | 'CHANGED' | 'FAILED';
type ShareState = 'IDLE' | 'OPENING' | 'CHANGED' | 'FAILED';

/** Craft values of the existing Personal page composition (Settings), not tokens. */
const HEADER_MIN_HEIGHT = 48;
const ROW_START = 24;
const ROW_END = 20;
const BUSY_OPACITY = 0.6;

function SectionHeading({ text, language, palette, writing }: {
  readonly text: string; readonly language: ChromeLanguage; readonly palette: ConversationPalette; readonly writing: 'rtl' | 'ltr';
}) {
  return (
    <Text
      accessibilityRole="header"
      accessibilityLanguage={language}
      style={{ ...typeStyle('metadata'), color: palette.tertiary, paddingTop: 22, paddingBottom: 4, paddingStart: ROW_START, paddingEnd: ROW_END, writingDirection: writing }}
    >
      {text}
    </Text>
  );
}

function Paragraph({ text, palette, writing, role = 'body', color }: {
  readonly text: string; readonly palette: ConversationPalette; readonly writing: 'rtl' | 'ltr';
  readonly role?: 'body' | 'supporting'; readonly color?: string;
}) {
  return (
    <Text style={{ ...typeStyle(role), color: color ?? palette.primary, paddingStart: ROW_START, paddingEnd: ROW_END, paddingVertical: 4, writingDirection: writing }}>
      {text}
    </Text>
  );
}

/**
 * INTEL-TM-01 (PG-02): what stands in an item's statement place. A withheld understanding — one ANDEEL no longer relies
 * on — never carries its statement, so its approved evidence-change line is shown (and announced) instead.
 */
function statementLine(item: UnderstandingItemView, copy: UnderstandingCopy): string {
  return item.evidenceChange === 'NONE' && item.summary !== null ? item.summary : copy.evidenceChange[item.evidenceChange === 'NONE' ? 'REVIEW_PENDING' : item.evidenceChange];
}

function ItemRow({ item, copy, language, palette, writing, onOpen }: {
  readonly item: UnderstandingItemView; readonly copy: UnderstandingCopy; readonly language: ChromeLanguage;
  readonly palette: ConversationPalette; readonly writing: 'rtl' | 'ltr'; readonly onOpen: (ref: string) => void;
}) {
  const title = copy.theme[item.theme];
  const confidence = copy.confidenceName(copy.confidence[item.confidence]);
  const line = statementLine(item, copy);
  return (
    <Control
      palette={palette}
      language={language}
      // One stop for the screen reader, in reading order: title, summary (or the evidence-change line), then the
      // confidence named in words.
      accessibilityLabel={item.underReview ? `${title}, ${line}, ${confidence}, ${copy.underReview}` : `${title}, ${line}, ${confidence}`}
      onPress={() => onOpen(item.ref)}
      testID={`andeel-understanding-item-${item.ref}`}
      style={{ minHeight: MIN_TARGET, paddingVertical: 12, paddingStart: ROW_START, paddingEnd: ROW_END, borderRadius: 0 }}
    >
      <Text style={{ ...typeStyle('action'), color: palette.primary, writingDirection: writing }}>{title}</Text>
      <Text testID={item.evidenceChange === 'NONE' ? undefined : `andeel-understanding-item-${item.ref}-evidence-change`} style={{ ...typeStyle('body'), color: palette.secondary, paddingTop: 2, writingDirection: writing }}>{line}</Text>
      <Text testID={`andeel-understanding-item-${item.ref}-confidence`} style={{ ...typeStyle('metadata'), color: palette.tertiary, paddingTop: 4, writingDirection: writing }}>
        {confidence}
      </Text>
      {item.underReview ? (
        <Text testID={`andeel-understanding-item-${item.ref}-under-review`} style={{ ...typeStyle('metadata'), color: palette.tertiary, writingDirection: writing }}>
          {copy.underReview}
        </Text>
      ) : null}
    </Control>
  );
}

function Detail({ view, copy, language, palette, writing, talkState, onTalk, shareState, onShare }: {
  readonly view: UnderstandingDetailView; readonly copy: UnderstandingCopy; readonly language: ChromeLanguage;
  readonly palette: ConversationPalette; readonly writing: 'rtl' | 'ltr'; readonly talkState: 'IDLE' | 'OPENING' | 'FAILED';
  readonly onTalk: () => void;
  readonly shareState: ShareState; readonly onShare: (() => void) | null;
}) {
  const sections: readonly (readonly [string, readonly string[], string])[] = [
    [copy.evidence, view.evidence, 'evidence'],
    [copy.contradictions, view.contradictions, 'contradictions'],
    [copy.alternatives, view.alternatives, 'alternatives'],
    [copy.unresolved, view.unresolved, 'unresolved'],
  ];
  const busy = talkState === 'OPENING';
  // INTEL-TM-01: a withheld understanding cannot be talked about — ANDEEL does not rely on it — so it offers no talk.
  const withheld = view.evidenceChange !== 'NONE';
  return (
    <View testID="andeel-understanding-detail">
      {withheld ? (
        <Text testID="andeel-understanding-detail-evidence-change" style={{ ...typeStyle('body'), color: palette.primary, paddingStart: ROW_START, paddingEnd: ROW_END, paddingVertical: 4, writingDirection: writing }}>
          {statementLine(view, copy)}
        </Text>
      ) : (
        <Paragraph text={statementLine(view, copy)} palette={palette} writing={writing} />
      )}
      <Text testID="andeel-understanding-detail-confidence" style={{ ...typeStyle('metadata'), color: palette.tertiary, paddingStart: ROW_START, paddingEnd: ROW_END, paddingTop: 4, writingDirection: writing }}>
        {copy.confidenceName(copy.confidence[view.confidence])}
      </Text>
      {view.underReview ? (
        <Text testID="andeel-understanding-detail-under-review" style={{ ...typeStyle('supporting'), color: palette.secondary, paddingStart: ROW_START, paddingEnd: ROW_END, paddingTop: 8, writingDirection: writing }}>
          {copy.underReviewNote}
        </Text>
      ) : null}
      {sections.map(([heading, texts, key]) => texts.length === 0 ? null : (
        <View key={key} testID={`andeel-understanding-detail-${key}`}>
          <SectionHeading text={heading} language={language} palette={palette} writing={writing} />
          {texts.map((text, index) => <Paragraph key={`${key}-${index}`} text={text} palette={palette} writing={writing} role="supporting" color={palette.secondary} />)}
        </View>
      ))}
      {view.evolution.length === 0 ? null : (
        <View testID="andeel-understanding-detail-evolution">
          <SectionHeading text={copy.evolution} language={language} palette={palette} writing={writing} />
          {view.evolution.map((entry, index) => (
            <Paragraph key={`evolution-${index}`} text={copy.evolutionKind[entry.kind]} palette={palette} writing={writing} role="supporting" color={palette.secondary} />
          ))}
        </View>
      )}
      {withheld ? null : <View style={{ paddingTop: 24 }}>
        {talkState === 'FAILED' ? (
          <Text accessibilityLiveRegion="polite" testID="andeel-understanding-talk-failed" style={{ ...typeStyle('supporting'), color: palette.error, paddingStart: ROW_START, paddingEnd: ROW_END, paddingBottom: 4, writingDirection: writing }}>
            {copy.talkFailed}
          </Text>
        ) : null}
        <Control
          palette={palette}
          language={language}
          accessibilityLabel={copy.talk}
          accessibilityState={{ busy, disabled: busy }}
          onPress={onTalk}
          testID="andeel-understanding-talk"
          style={{ minHeight: MIN_TARGET, paddingVertical: 10, paddingStart: ROW_START, paddingEnd: ROW_END, borderRadius: 0, opacity: busy ? BUSY_OPACITY : 1 }}
        >
          <Text style={{ ...typeStyle('action'), color: palette.restInk, writingDirection: writing }}>{copy.talk}</Text>
        </Control>
        {/* S8A-05 CP2: only while the summary is shown and not under review (the server refuses either way). */}
        {onShare !== null && !view.underReview && view.summary !== null ? (
          <ShareAction state={shareState} onShare={onShare} language={language} palette={palette} writing={writing} />
        ) : null}
      </View>}
    </View>
  );
}

function ShareAction({ state, onShare, language, palette, writing }: {
  readonly state: ShareState; readonly onShare: () => void; readonly language: ChromeLanguage; readonly palette: ConversationPalette;
  readonly writing: 'rtl' | 'ltr';
}) {
  const source = publicSourceCopy(language);
  const busy = state === 'OPENING';
  const problem = state === 'CHANGED' ? source.understandingChanged : state === 'FAILED' ? publicComposeCopy(language).actionUnavailable : null;
  return (
    <View testID="andeel-understanding-share">
      {problem === null ? null : (
        <Text accessibilityLiveRegion="polite" testID={`andeel-understanding-share-${state === 'CHANGED' ? 'changed' : 'failed'}`}
          style={{ ...typeStyle('supporting'), color: palette.error, paddingStart: ROW_START, paddingEnd: ROW_END, paddingBottom: 4, writingDirection: writing }}>
          {problem}
        </Text>
      )}
      <Control palette={palette} language={language} accessibilityLabel={source.shareEntry} accessibilityState={{ busy, disabled: busy }} onPress={onShare}
        testID="andeel-understanding-share-entry"
        style={{ minHeight: MIN_TARGET, paddingVertical: 10, paddingStart: ROW_START, paddingEnd: ROW_END, borderRadius: 0, opacity: busy ? BUSY_OPACITY : 1 }}>
        <Text style={{ ...typeStyle('action'), color: palette.restInk, writingDirection: writing }}>{source.shareEntry}</Text>
      </Control>
    </View>
  );
}

export function UnderstandingSurface({ controller, language, insets, onBack, onTalk, onShare, consent }: UnderstandingSurfaceProps) {
  const ready = useConversationTypeface();
  const palette = usePalette();
  const copy = understandingCopy(language);
  const state = useSyncExternalStore(controller.subscribe, controller.getState);
  const consentState = useSyncExternalStore(consent?.subscribe ?? noConsentSubscribe, consent?.getState ?? noConsentState);
  const writing = language === 'ar' ? 'rtl' : 'ltr';
  const detail = state.detail;

  // Each time the surface is shown it opens on the first view, read afresh — never on an item explanation read
  // earlier, which a disagreement or a newer interpretation may since have changed.
  useEffect(() => {
    controller.closeItem();
    controller.refresh();
  }, [controller]);
  // ISR-01: the consent is read afresh each time the surface is shown (the person is asked again here).
  useEffect(() => {
    consent?.refresh();
  }, [consent]);

  const closeItem = useCallback(() => {
    controller.closeItem();
    controller.refresh();
  }, [controller]);
  // Android system Back while an item is open leaves the item, and nothing else.
  const itemOpen = detail !== null;
  useEffect(() => {
    if (!itemOpen) return undefined;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      closeItem();
      return true;
    });
    return () => subscription.remove();
  }, [itemOpen, closeItem]);
  // An item that is no longer one of the reader's current ones returns them to the current list, which no longer holds it.
  const gone = detail?.status === 'GONE';
  useEffect(() => {
    if (gone) closeItem();
  }, [gone, closeItem]);

  // The screen reader arrives on the heading once per view (the list, or an item).
  const titleRef = useRef<Text | null>(null);
  const titleKey = detail === null ? 'list' : detail.ref;
  useEffect(() => {
    if (!ready) return;
    const node = titleRef.current === null ? null : findNodeHandle(titleRef.current);
    if (node !== null) AccessibilityInfo.setAccessibilityFocus(node);
  }, [ready, titleKey]);

  const talk = useCallback(() => {
    void controller.talk().then((result) => {
      if (result === 'OPENED') onTalk();
    });
  }, [controller, onTalk]);

  // S8A-05 CP2 — the share's own answer belongs to the item shown, and goes when another item (or the list) is shown.
  const [share, setShare] = useState<{ readonly key: string; readonly state: ShareState }>({ key: titleKey, state: 'IDLE' });
  const shareState: ShareState = share.key === titleKey ? share.state : 'IDLE';
  const shown = detail?.status === 'READY' ? detail.view : null;
  const shareShown = useCallback(() => {
    if (onShare === undefined || shown === null || shareState === 'OPENING') return;
    const key = titleKey;
    setShare({ key, state: 'OPENING' });
    void onShare(shown.ref, shown.revision).catch((): UnderstandingShareResult => 'FAILED').then((result) => {
      setShare((current) => (current.key !== key ? current : { key, state: result === 'OPENED' ? 'IDLE' : result }));
    });
  }, [onShare, shown, shareState, titleKey]);

  if (!ready) return <View style={{ flex: 1, backgroundColor: palette.world }} testID={UNDERSTANDING_SURFACE_TEST_ID} />;

  const title = detail !== null && detail.view !== null ? copy.theme[detail.view.theme] : copy.name;

  let body: ReactNode = null;
  if (detail !== null) {
    if (detail.status === 'READY' && detail.view !== null) {
      body = <Detail view={detail.view} copy={copy} language={language} palette={palette} writing={writing} talkState={state.talk} onTalk={talk}
        shareState={shareState} onShare={onShare === undefined ? null : shareShown} />;
    } else if (detail.status === 'UNAVAILABLE') {
      body = <Unavailable copy={copy} language={language} palette={palette} writing={writing} onRetry={() => controller.openItem(detail.ref)} />;
    }
  } else if (state.list === 'UNAVAILABLE') {
    body = <Unavailable copy={copy} language={language} palette={palette} writing={writing} onRetry={controller.refresh} />;
  } else if (state.list === 'READY' && state.items.length === 0) {
    body = <View testID="andeel-understanding-empty"><Paragraph text={copy.empty} palette={palette} writing={writing} color={palette.secondary} /></View>;
  } else if (state.items.length > 0) {
    body = state.items.map((item) => (
      <ItemRow key={item.ref} item={item} copy={copy} language={language} palette={palette} writing={writing} onOpen={controller.openItem} />
    ));
  }

  // ISR-01: the consent belongs to the first view (never over an item's explanation).
  const consentSection = consent === undefined || detail !== null ? null : <CognitiveConsentSection controller={consent} language={language} palette={palette} />;
  const consentFirst = consentState?.view?.state === 'NOT_GRANTED' || consentState?.view?.state === 'VERSION_NOT_CURRENT';

  return (
    <View testID={UNDERSTANDING_SURFACE_TEST_ID} accessibilityLanguage={language} style={{ flex: 1, backgroundColor: palette.world, direction: writing }}>
      <AppearanceStatusBar />
      <View
        style={{
          paddingTop: insets.top,
          paddingStart: (writing === 'rtl' ? insets.right : insets.left) + 10,
          paddingEnd: (writing === 'rtl' ? insets.left : insets.right) + 10,
          minHeight: insets.top + HEADER_MIN_HEIGHT,
          flexDirection: 'row',
          alignItems: 'center',
          columnGap: 2,
        }}
      >
        <Control
          palette={palette}
          language={language}
          accessibilityLabel={copy.backName}
          onPress={detail === null ? onBack : closeItem}
          testID="andeel-understanding-back"
          style={{ width: MIN_TARGET, height: MIN_TARGET, alignItems: 'center' }}
        >
          <Glyph name="back" color={palette.restInk} direction={writing} />
        </Control>
        <Text
          ref={titleRef}
          testID="andeel-understanding-title"
          accessibilityRole="header"
          accessibilityLanguage={language}
          style={{ ...typeStyle('statement'), color: palette.primary, flexShrink: 1, paddingHorizontal: 2, writingDirection: writing }}
        >
          {title}
        </Text>
      </View>
      <ScrollView
        testID="andeel-understanding-body"
        style={{ flex: 1 }}
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
        contentContainerStyle={{ paddingBottom: insets.bottom + 16, paddingLeft: insets.left, paddingRight: insets.right }}
      >
        {consentSection !== null && consentFirst ? consentSection : null}
        {body}
        {detail === null && !(state.list === 'UNAVAILABLE' && state.facts.status === 'UNAVAILABLE') ? <UnderstandingFacts controller={controller} facts={state.facts} copy={copy} language={language} palette={palette} writing={writing} /> : null}
        {detail === null && !(state.list === 'UNAVAILABLE' && state.stopped.status === 'UNAVAILABLE') ? <UnderstandingStopped controller={controller} stopped={state.stopped} copy={copy} language={language} palette={palette} writing={writing} /> : null}
        {consentSection !== null && !consentFirst ? consentSection : null}
      </ScrollView>
    </View>
  );
}

const noConsentSubscribe = () => () => undefined;
const noConsentState = (): CognitiveConsentControllerState | null => null;

function Unavailable({ copy, language, palette, writing, onRetry }: {
  readonly copy: UnderstandingCopy; readonly language: ChromeLanguage; readonly palette: ConversationPalette;
  readonly writing: 'rtl' | 'ltr'; readonly onRetry: () => void;
}) {
  return (
    <View testID="andeel-understanding-unavailable" style={{ paddingTop: 16 }}>
      <Text accessibilityLiveRegion="polite" style={{ ...typeStyle('supporting'), color: palette.error, paddingStart: ROW_START, paddingEnd: ROW_END, writingDirection: writing }}>
        {copy.unavailable}
      </Text>
      <Control palette={palette} language={language} accessibilityLabel={copy.tryAgain} onPress={onRetry} testID="andeel-understanding-retry" style={{ marginTop: 8, marginStart: ROW_START - 12, paddingHorizontal: 12, alignSelf: 'flex-start' }}>
        <Text style={{ ...typeStyle('action'), color: palette.restInk }}>{copy.tryAgain}</Text>
      </Control>
    </View>
  );
}
