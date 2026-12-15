/**
 * ISR-01 (DEC-01) — the consent's management on the «فهم قنديل» / QANDEEL Understanding surface (presentation rule: "the
 * same text is shown, unchanged, on the understanding surface, beside the pause, withdraw and delete controls").
 *
 *   - the installed text, exactly as served (as on the consent screen), then the person's state in one line, then the
 *     controls that state allows:
 *       GRANTED_CURRENT       pause · withdraw · delete all the knowledge now
 *       PAUSED                resume · withdraw · delete all the knowledge now   ("paused" is stated, contract §4.3)
 *       NOT_GRANTED           «أوافق» / «لا أوافق الآن» — the person is asked again here (presentation rule)
 *       VERSION_NOT_CURRENT   «أوافق» / «لا أوافق الآن» · withdraw · delete all the knowledge now
 *       WITHDRAWN             «أوافق» (renewal) · delete all the knowledge now, until it is erased; the erasure date
 *   - withdraw and delete are consequential: each first shows its consequence in place, then its confirm and «إلغاء»;
 *   - every answer is read back from the server; a lost answer says T-14's network sentence and the same act may be asked
 *     again (the same command).
 * Nothing is shown while no text is installed (the transition) or while the state cannot be read.
 */
import { useState, useSyncExternalStore } from 'react';
import { Text, View } from 'react-native';

import { Control, MIN_TARGET, typeStyle, type ConversationPalette } from '../conversation';
import { numberFormattingTag, productLocale } from '../integration';
import type { ChromeLanguage } from '../orientation-chrome';
import type { CognitiveConsentView } from '../runtime-entry';
import type { CognitiveConsentController } from './cognitive-consent-controller';
import { ConsentChoice, ConsentText } from './CognitiveConsentScreen';
import { cognitiveConsentCopy, type CognitiveConsentCopy } from './consent-copy';

export const CONSENT_SETTINGS_TEST_ID = 'qandeel-consent-settings';
const ROW_START = 24;
const ROW_END = 20;
const BUSY_OPACITY = 0.6;

/** A day in the reader's language on the one locale authority's numeral policy (Gregorian); never throws. */
export function consentDay(instant: string, language: ChromeLanguage): string {
  const tag = `${numberFormattingTag(productLocale(language, language === 'ar' ? 'RTL' : 'LTR'))}-ca-gregory`;
  try {
    return new Intl.DateTimeFormat(tag, { year: 'numeric', month: 'long', day: 'numeric' }).format(new Date(instant));
  } catch {
    return instant.slice(0, 10);
  }
}

/** The person's state, in one line. */
export function consentStateLine(view: CognitiveConsentView, copy: CognitiveConsentCopy, language: ChromeLanguage): string {
  switch (view.state) {
    case 'GRANTED_CURRENT':
      return copy.stateOn;
    case 'PAUSED':
      return copy.statePaused;
    case 'VERSION_NOT_CURRENT':
      return copy.stateNewVersion;
    case 'WITHDRAWN':
      if (view.erasure === 'ERASED') return copy.stateErased;
      if (view.erasure === 'ERASING') return copy.stateErasing;
      if (view.erasure === 'BLOCKED') return copy.stateBlocked;
      return view.erasureDueAt === null ? copy.stateErasing : copy.stateWithdrawn(consentDay(view.erasureDueAt, language));
    default:
      return copy.stateNotGranted;
  }
}

type Confirming = 'WITHDRAW' | 'ERASE' | null;

export interface CognitiveConsentSectionProps {
  readonly controller: CognitiveConsentController;
  readonly language: ChromeLanguage;
  readonly palette: ConversationPalette;
}

export function CognitiveConsentSection({ controller, language, palette }: CognitiveConsentSectionProps) {
  const state = useSyncExternalStore(controller.subscribe, controller.getState);
  const [confirming, setConfirming] = useState<Confirming>(null);
  // "Not now" here closes the question for this visit; opening the surface again asks again.
  const [declinedHere, setDeclinedHere] = useState(false);
  const copy = cognitiveConsentCopy(language);
  const writing: 'rtl' | 'ltr' = language === 'ar' ? 'rtl' : 'ltr';
  const view = state.view;
  if (state.read !== 'READY' || view === null || view.text === null) return null;
  const busy = state.pending !== null;
  const asking = view.state === 'NOT_GRANTED' || view.state === 'VERSION_NOT_CURRENT';
  const erased = view.state === 'WITHDRAWN' && view.erasure === 'ERASED';
  const canPause = view.state === 'GRANTED_CURRENT';
  const canResume = view.state === 'PAUSED';
  const canWithdraw = view.state === 'GRANTED_CURRENT' || view.state === 'PAUSED' || view.state === 'VERSION_NOT_CURRENT';
  const canErase = canWithdraw || (view.state === 'WITHDRAWN' && view.erasure !== 'ERASED' && view.erasure !== 'ERASING');
  const failed = state.failed !== null && state.failed !== 'DEFER';

  const action = (label: string, testID: string, onPress: () => void) => (
    <Control key={testID} palette={palette} language={language} accessibilityLabel={label} accessibilityState={{ busy, disabled: busy }}
      onPress={() => { if (!busy) onPress(); }} testID={testID}
      style={{ minHeight: MIN_TARGET, paddingVertical: 10, paddingStart: ROW_START, paddingEnd: ROW_END, borderRadius: 0, opacity: busy ? BUSY_OPACITY : 1 }}>
      <Text style={{ ...typeStyle('action'), color: palette.restInk, writingDirection: writing }}>{label}</Text>
    </Control>
  );
  const confirm = (kind: Exclude<Confirming, null>) => {
    const [body, label, run] = kind === 'WITHDRAW'
      ? [copy.withdrawConfirmBody, copy.withdrawConfirm, controller.withdraw]
      : [copy.eraseConfirmBody, copy.eraseConfirm, controller.eraseNow];
    return (
      <View testID={`${CONSENT_SETTINGS_TEST_ID}-confirm-${kind.toLowerCase()}`} style={{ paddingTop: 8 }}>
        <Text accessibilityLiveRegion="polite" style={{ ...typeStyle('supporting'), color: palette.primary, paddingStart: ROW_START, paddingEnd: ROW_END, paddingBottom: 4, writingDirection: writing }}>
          {body}
        </Text>
        {action(label, `${CONSENT_SETTINGS_TEST_ID}-confirm-${kind.toLowerCase()}-yes`, () => {
          void run().then(() => setConfirming(null));
        })}
        {action(copy.cancel, `${CONSENT_SETTINGS_TEST_ID}-confirm-${kind.toLowerCase()}-cancel`, () => setConfirming(null))}
      </View>
    );
  };

  return (
    <View testID={CONSENT_SETTINGS_TEST_ID} style={{ paddingTop: 16, paddingBottom: 8 }}>
      <ConsentText text={language === 'ar' ? view.text.ar : view.text.en} language={language} palette={palette} testID={`${CONSENT_SETTINGS_TEST_ID}-text`} />
      <Text testID={`${CONSENT_SETTINGS_TEST_ID}-state`} accessibilityLiveRegion="polite"
        style={{ ...typeStyle('supporting'), color: palette.secondary, paddingTop: 16, paddingBottom: 8, paddingStart: ROW_START, paddingEnd: ROW_END, writingDirection: writing }}>
        {consentStateLine(view, copy, language)}
      </Text>
      {failed ? (
        <Text accessibilityLiveRegion="polite" testID={`${CONSENT_SETTINGS_TEST_ID}-failed`}
          style={{ ...typeStyle('supporting'), color: palette.error, paddingStart: ROW_START, paddingEnd: ROW_END, paddingBottom: 4, writingDirection: writing }}>
          {copy.failed}
        </Text>
      ) : null}
      {asking || view.state === 'WITHDRAWN' ? (
        <ConsentChoice copy={copy} language={language} palette={palette} busy={busy} testID={`${CONSENT_SETTINGS_TEST_ID}-choice`}
          showDecline={asking && !declinedHere}
          onAccept={() => { if (!busy) void controller.agree(); }}
          onDecline={() => { if (!busy) { setDeclinedHere(true); void controller.notNow(); } }} />
      ) : null}
      {confirming !== null ? confirm(confirming) : (
        <View style={{ paddingTop: 8 }}>
          {canPause ? action(copy.pause, `${CONSENT_SETTINGS_TEST_ID}-pause`, () => void controller.pause()) : null}
          {canResume ? action(copy.resume, `${CONSENT_SETTINGS_TEST_ID}-resume`, () => void controller.resume()) : null}
          {canWithdraw ? action(copy.withdraw, `${CONSENT_SETTINGS_TEST_ID}-withdraw`, () => setConfirming('WITHDRAW')) : null}
          {canErase && !erased ? action(copy.erase, `${CONSENT_SETTINGS_TEST_ID}-erase`, () => setConfirming('ERASE')) : null}
        </View>
      )}
    </View>
  );
}

