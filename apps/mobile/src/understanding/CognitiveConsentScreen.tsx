/**
 * ISR-01 (DEC-01) — the cognitive-analysis consent screen, before the first analysis.
 *
 * Presentation rules (APPROVED, docs/e2e/intel-semantic-review-01/consent/README.md; contract §4.2):
 *   - the full text, exactly as the server serves it from the installed catalogue: its title, then its paragraphs; Arabic
 *     (right to left) in the Arabic interface, English in the English interface. Nothing here writes a word of it;
 *   - two EQUALLY prominent buttons, «أوافق» / "I agree" and «لا أوافق الآن» / "Not now" — the same shape, size, ink and
 *     weight, side by side where the width allows and one above the other where it does not; nothing is pre-selected,
 *     and the screen reader arrives on the title, never on a button;
 *   - "Not now" closes the screen at once and the conversation is fully usable; a gesture is never a decision (Android's
 *     Back does not choose for the person).
 *
 * It is shown only while the controller says so (`consentScreenShown`): a text is installed and the person has no decision
 * on it. With an empty catalogue it is never shown. Colours are the canonical palette's in the reader's appearance.
 */
import { useEffect, useRef, useSyncExternalStore, type Ref } from 'react';
import { AccessibilityInfo, BackHandler, ScrollView, StyleSheet, Text, View, findNodeHandle, useWindowDimensions } from 'react-native';

import { Control, MIN_TARGET, typeStyle, usePalette, type ConversationPalette } from '../conversation';
import type { ChromeLanguage } from '../orientation-chrome';
import { consentScreenShown, type CognitiveConsentController } from './cognitive-consent-controller';
import { cognitiveConsentCopy, consentTextParts, type CognitiveConsentCopy } from './consent-copy';

export const CONSENT_SCREEN_TEST_ID = 'qandeel-consent-screen';
/** Below this width the two buttons stand one above the other, each the full width (still equal). */
export const CONSENT_CHOICE_ROW_MIN_WIDTH = 360;

const ROW_START = 24;
const ROW_END = 20;
const BUSY_OPACITY = 0.6;

/** The installed text: its title as a heading, then each paragraph. Joined back with blank lines it is the text exactly. */
export function ConsentText({ text, language, palette, testID, titleRef }: {
  readonly text: string; readonly language: ChromeLanguage; readonly palette: ConversationPalette; readonly testID: string;
  readonly titleRef?: Ref<Text>;
}) {
  const writing: 'rtl' | 'ltr' = language === 'ar' ? 'rtl' : 'ltr';
  const { title, paragraphs } = consentTextParts(text);
  return (
    <View testID={testID} style={{ rowGap: 12 }}>
      <Text ref={titleRef} accessibilityRole="header" accessibilityLanguage={language} testID={`${testID}-title`}
        style={{ ...typeStyle('statement'), color: palette.primary, paddingStart: ROW_START, paddingEnd: ROW_END, writingDirection: writing }}>
        {title}
      </Text>
      {paragraphs.map((paragraph, index) => (
        <Text key={index} accessibilityLanguage={language} testID={`${testID}-paragraph-${index}`}
          style={{ ...typeStyle('body'), color: palette.primary, paddingStart: ROW_START, paddingEnd: ROW_END, writingDirection: writing }}>
          {paragraph}
        </Text>
      ))}
    </View>
  );
}

/** «أوافق» / «لا أوافق الآن»: the one shared style for both, so neither is more prominent; nothing pre-selected. */
export function ConsentChoice({ copy, language, palette, busy, onAccept, onDecline, testID, showDecline = true }: {
  readonly copy: CognitiveConsentCopy; readonly language: ChromeLanguage; readonly palette: ConversationPalette; readonly busy: boolean;
  readonly onAccept: () => void; readonly onDecline: () => void; readonly testID: string; readonly showDecline?: boolean;
}) {
  const { width } = useWindowDimensions();
  const writing: 'rtl' | 'ltr' = language === 'ar' ? 'rtl' : 'ltr';
  const row = width >= CONSENT_CHOICE_ROW_MIN_WIDTH;
  const button = {
    flex: row ? 1 : undefined, minHeight: MIN_TARGET, paddingVertical: 10, paddingHorizontal: 12, alignItems: 'center' as const,
    borderWidth: 1, borderColor: palette.tertiary, opacity: busy ? BUSY_OPACITY : 1,
  };
  const label = { ...typeStyle('action'), color: palette.primary, textAlign: 'center' as const, writingDirection: writing };
  return (
    <View testID={testID} style={{ flexDirection: row ? 'row' : 'column', columnGap: 12, rowGap: 12, paddingStart: ROW_START, paddingEnd: ROW_END }}>
      <Control palette={palette} language={language} accessibilityLabel={copy.accept} accessibilityState={{ busy, disabled: busy }}
        onPress={onAccept} testID={`${testID}-accept`} style={button}>
        <Text style={label}>{copy.accept}</Text>
      </Control>
      {showDecline ? (
        <Control palette={palette} language={language} accessibilityLabel={copy.decline} accessibilityState={{ busy, disabled: busy }}
          onPress={onDecline} testID={`${testID}-decline`} style={button}>
          <Text style={label}>{copy.decline}</Text>
        </Control>
      ) : null}
    </View>
  );
}

export interface CognitiveConsentScreenProps {
  readonly controller: CognitiveConsentController;
  readonly language: ChromeLanguage;
  readonly insets: { readonly top: number; readonly right: number; readonly bottom: number; readonly left: number };
}

export function CognitiveConsentScreen({ controller, language, insets }: CognitiveConsentScreenProps) {
  const state = useSyncExternalStore(controller.subscribe, controller.getState);
  const shown = consentScreenShown(state);
  const text = state.view?.text ?? null;
  const palette = usePalette();
  const copy = cognitiveConsentCopy(language);
  const writing: 'rtl' | 'ltr' = language === 'ar' ? 'rtl' : 'ltr';
  const title = useRef<Text>(null);
  const version = text?.version ?? null;

  useEffect(() => {
    if (!shown) return undefined;
    const node = title.current === null ? null : findNodeHandle(title.current);
    if (node !== null) AccessibilityInfo.setAccessibilityFocus(node);
    // A gesture is not a decision: Back leaves the screen where it is.
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => true);
    return () => subscription.remove();
  }, [shown, version]);

  if (!shown || text === null) return null;
  const busy = state.pending === 'GRANT' || state.pending === 'DEFER';
  return (
    <View testID={CONSENT_SCREEN_TEST_ID} accessibilityViewIsModal accessibilityLanguage={language}
      style={[StyleSheet.absoluteFill, { backgroundColor: palette.world, direction: writing, paddingTop: insets.top, paddingBottom: insets.bottom + 16,
        paddingLeft: insets.left, paddingRight: insets.right }]}>
      <ScrollView testID={`${CONSENT_SCREEN_TEST_ID}-body`} style={{ flex: 1 }} contentContainerStyle={{ paddingTop: 24, paddingBottom: 24 }}>
        <ConsentText text={language === 'ar' ? text.ar : text.en} language={language} palette={palette} testID={`${CONSENT_SCREEN_TEST_ID}-text`} titleRef={title} />
      </ScrollView>
      {state.failed === 'GRANT' ? (
        <Text accessibilityLiveRegion="polite" testID={`${CONSENT_SCREEN_TEST_ID}-failed`}
          style={{ ...typeStyle('supporting'), color: palette.error, paddingStart: ROW_START, paddingEnd: ROW_END, paddingBottom: 8, writingDirection: writing }}>
          {copy.failed}
        </Text>
      ) : null}
      <ConsentChoice copy={copy} language={language} palette={palette} busy={busy} testID={`${CONSENT_SCREEN_TEST_ID}-choice`}
        onAccept={() => { if (!busy) void controller.agree(); }} onDecline={() => { if (!busy) void controller.notNow(); }} />
    </View>
  );
}
