/**
 * ISR-01 Stage 6B (contract 3.9) — the one question: may ANDEEL begin a conversation?
 *
 * Asked by the app, never by ANDEEL, once: after the person agreed to the analysis and while no choice of theirs is
 * recorded. Both answers are recorded choices (the second is Off) and both stay changeable in Notifications & Activity.
 * The two acts look alike and nothing is pre-selected; a gesture (Android's Back, the scrim) is no answer. An answer the
 * server did not confirm leaves the question where it is and says so.
 */
import { useEffect, useRef, useSyncExternalStore } from 'react';
import { AccessibilityInfo, BackHandler, StyleSheet, Text, View, findNodeHandle } from 'react-native';

import { Control, MIN_TARGET, typeStyle, usePalette, withAlpha } from '../conversation';
import type { ChromeLanguage } from '../orientation-chrome';
import type { ProactiveChoice } from '../runtime-entry';
import { ACTIVITY_COPY_GATE, PROACTIVE_QUESTION_COPY } from './copy';
import type { ActivityPreferencesController } from './preferences-controller';

export const PROACTIVE_QUESTION_TEST_ID = 'andeel-proactive-question';

export interface ProactiveQuestionProps {
  readonly controller: ActivityPreferencesController;
  readonly language: ChromeLanguage;
  readonly insets: { readonly bottom: number; readonly left: number; readonly right: number };
  readonly onAllowed: () => void;
}

export function ProactiveQuestion({ controller, language, insets, onAllowed }: ProactiveQuestionProps) {
  const state = useSyncExternalStore(controller.subscribe, controller.getState);
  const shown = state.status === 'READY' && state.preferences !== null && !state.preferences.proactiveChosen;
  const palette = usePalette();
  const copy = PROACTIVE_QUESTION_COPY[language];
  const writing = language === 'ar' ? 'rtl' : 'ltr';
  const heading = useRef<Text>(null);
  useEffect(() => {
    if (!shown) return undefined;
    const node = heading.current === null ? null : findNodeHandle(heading.current);
    if (node !== null) AccessibilityInfo.setAccessibilityFocus(node);
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => true);
    return () => subscription.remove();
  }, [shown]);
  if (!shown) return null;
  const answer = (choice: ProactiveChoice) => {
    void controller.choose(choice).then((saved) => { if (saved && choice === 'ALLOW') onAllowed(); });
  };
  const act = (choice: ProactiveChoice, label: string, testID: string) => (
    <Control palette={palette} language={language} accessibilityLabel={label} accessibilityState={{ busy: state.saving, disabled: state.saving }}
      onPress={() => answer(choice)} testID={testID} style={{ minHeight: MIN_TARGET, justifyContent: 'center' }}>
      <Text style={{ ...typeStyle('body'), color: palette.primary, writingDirection: writing }}>{label}</Text>
    </Control>
  );
  return (
    <View style={StyleSheet.absoluteFill} testID={PROACTIVE_QUESTION_TEST_ID}>
      <View style={[StyleSheet.absoluteFill, { backgroundColor: withAlpha('#000000', 0.48) }]} />
      <View accessibilityViewIsModal accessibilityLanguage={language}
        style={{
          position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: palette.field, borderTopLeftRadius: 20, borderTopRightRadius: 20,
          paddingTop: 24, paddingBottom: insets.bottom + 16, paddingStart: insets.left + 24, paddingEnd: insets.right + 24, rowGap: 12, direction: writing,
        }}>
        <Text ref={heading} accessibilityRole="header" accessibilityLanguage={language} style={{ ...typeStyle('body'), color: palette.primary, writingDirection: writing }}>
          {copy.question}
        </Text>
        {state.failed ? (
          <Text accessibilityLiveRegion="polite" testID="andeel-proactive-question-failed" style={{ ...typeStyle('supporting'), color: palette.error, writingDirection: writing }}>
            {ACTIVITY_COPY_GATE.rows.saveFailed[language]}
          </Text>
        ) : null}
        <View style={{ rowGap: 4 }}>
          {act('ALLOW', copy.allow, 'andeel-proactive-question-allow')}
          {act('OFF', copy.notNow, 'andeel-proactive-question-not-now')}
        </View>
      </View>
    </View>
  );
}
