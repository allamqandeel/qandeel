/**
 * ISR-01 (DEC-01) — the consent's management on the «فهم قنديل» / QANDEEL Understanding surface (presentation rule: "the
 * same text is shown, unchanged, on the understanding surface, beside the pause, withdraw and delete controls").
 *
 *   - the installed text, exactly as served (as on the consent screen), then the person's state in one line, then the
 *     controls that state allows:
 *       GRANTED_CURRENT       pause · withdraw · delete all the knowledge now
 *       PAUSED                resume · withdraw · delete all the knowledge now   ("paused" is stated, contract §4.3)
 *       PAUSED, newer text    «أوافق» to the CURRENT text (it resumes the analysis under it) · withdraw · delete   (DEC-19:
 *                             the consent is obtained BEFORE resuming; the server refuses a resume under the old version)
 *       NOT_GRANTED           «أوافق» / «لا أوافق الآن» — the person is asked again here (presentation rule) · delete all
 *                             the knowledge now, while QANDEEL holds some (DEC-17: no consent is needed to erase)
 *       VERSION_NOT_CURRENT   «أوافق» / «لا أوافق الآن» · withdraw · delete all the knowledge now
 *       WITHDRAWN             delete all the knowledge now, until it is erased; the erasure date; then, one target height below,
 *                             «أوافق» (renewal), which ignores a press within 1 s of the withdrawal or deletion (ISR-01 G2)
 *   - ISR-01 (DEC-17): while no text is installed (the transition) the text and the consent controls are absent, and only
 *     "delete all the knowledge now" is offered, while QANDEEL holds some understanding of the person (or its request is
 *     being carried out); a never-granted person's confirmation does not speak of a withdrawal.
 *   - withdraw and delete are consequential: each first shows its consequence in place, then its confirm and «إلغاء»;
 *   - every answer is read back from the server; a lost answer says T-14's network sentence and the same act may be asked
 *     again (the same command).
 * Nothing is shown while the state cannot be read, nor in the transition when QANDEEL holds nothing of the person.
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
/**
 * ISR-01 G2 device round (PO 2026-12-17): «أوافق» is never under the finger that just withdrew or deleted. After a
 * withdrawal or a deletion completes, a press on the renewal choice within this window is ignored (a tap-through or a
 * double tap is never an agreement); the person agrees with a deliberate press afterwards.
 */
export const CONSENT_RENEWAL_SETTLE_MS = 1000;

/** A day in the reader's language on the one locale authority's numeral policy (Gregorian); never throws. */
export function consentDay(instant: string, language: ChromeLanguage): string {
  const tag = `${numberFormattingTag(productLocale(language, language === 'ar' ? 'RTL' : 'LTR'))}-ca-gregory`;
  try {
    return new Intl.DateTimeFormat(tag, { year: 'numeric', month: 'long', day: 'numeric' }).format(new Date(instant));
  } catch {
    return instant.slice(0, 10);
  }
}

/** ISR-01 (DEC-19): paused under an older version while a newer text is current - resuming needs the new text's consent. */
export function pausedUnderOlderVersion(view: CognitiveConsentView): boolean {
  return view.state === 'PAUSED' && view.text !== null && view.grantedVersion !== view.text.version;
}

/** ISR-01 (DEC-17): the person never granted (the transition, or no decision on the installed text). */
const neverGranted = (view: CognitiveConsentView) => view.state === 'GATE_NOT_INSTALLED' || view.state === 'NOT_GRANTED';

/** The person's state, in one line. */
export function consentStateLine(view: CognitiveConsentView, copy: CognitiveConsentCopy, language: ChromeLanguage): string {
  if (neverGranted(view)) {
    // DEC-17: a request being carried out (or done, while nothing is held again) is stated without any withdrawal.
    if (view.erasure === 'ERASING') return copy.stateRequestErasing;
    if (view.erasure === 'BLOCKED') return copy.stateRequestBlocked;
    if (view.erasure === 'ERASED' && !view.hasUnderstanding) return copy.stateRequestErased;
    return view.state === 'GATE_NOT_INSTALLED' ? copy.stateUnderstandingHeld : copy.stateNotGranted;
  }
  switch (view.state) {
    case 'GRANTED_CURRENT':
      return copy.stateOn;
    case 'PAUSED':
      return pausedUnderOlderVersion(view) ? copy.statePausedNewVersion : copy.statePaused;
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
  // When the person's last withdrawal or deletion was answered (see CONSENT_RENEWAL_SETTLE_MS). State, not a ref: it is set
  // in a callback and read only in the tap handler (react-hooks/refs).
  const [lastConsequentialAt, setLastConsequentialAt] = useState(0);
  const copy = cognitiveConsentCopy(language);
  const writing: 'rtl' | 'ltr' = language === 'ar' ? 'rtl' : 'ltr';
  const view = state.view;
  if (state.read !== 'READY' || view === null) return null;
  // DEC-17: the transition shows the erase entry alone, and only while something is held or the request is under way.
  if (view.text === null && !(view.state === 'GATE_NOT_INSTALLED' && (view.hasUnderstanding || view.erasure !== null))) return null;
  const busy = state.pending !== null;
  const asking = view.text !== null && (view.state === 'NOT_GRANTED' || view.state === 'VERSION_NOT_CURRENT');
  // DEC-19: paused under an older text - the choice is to agree to the current text (which resumes); never a plain resume.
  const renewing = pausedUnderOlderVersion(view);
  const erased = view.state === 'WITHDRAWN' && view.erasure === 'ERASED';
  const canPause = view.state === 'GRANTED_CURRENT';
  const canResume = view.state === 'PAUSED' && !renewing;
  const canWithdraw = view.state === 'GRANTED_CURRENT' || view.state === 'PAUSED' || view.state === 'VERSION_NOT_CURRENT';
  // DEC-17: a person who never granted may delete what QANDEEL holds, at any time (not while a request is under way).
  const canEraseNeverGranted = neverGranted(view) && view.hasUnderstanding && view.erasure !== 'ERASING';
  const canErase = canWithdraw || canEraseNeverGranted || (view.state === 'WITHDRAWN' && view.erasure !== 'ERASED' && view.erasure !== 'ERASING');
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
      : [neverGranted(view) ? copy.eraseNeverGrantedConfirmBody : copy.eraseConfirmBody, copy.eraseConfirm, controller.eraseNow];
    return (
      <View testID={`${CONSENT_SETTINGS_TEST_ID}-confirm-${kind.toLowerCase()}`} style={{ paddingTop: 8 }}>
        <Text accessibilityLiveRegion="polite" style={{ ...typeStyle('supporting'), color: palette.primary, paddingStart: ROW_START, paddingEnd: ROW_END, paddingBottom: 4, writingDirection: writing }}>
          {body}
        </Text>
        {action(label, `${CONSENT_SETTINGS_TEST_ID}-confirm-${kind.toLowerCase()}-yes`, () => {
          void run().then(() => { setLastConsequentialAt(Date.now()); setConfirming(null); });
        })}
        {action(copy.cancel, `${CONSENT_SETTINGS_TEST_ID}-confirm-${kind.toLowerCase()}-cancel`, () => setConfirming(null))}
      </View>
    );
  };

  // The person is asked (never granted, or a newer text): the choice leads. A renewal after a withdrawal: it follows.
  const renewal = !asking && !renewing && view.text !== null && view.state === 'WITHDRAWN';
  const settled = () => Date.now() - lastConsequentialAt >= CONSENT_RENEWAL_SETTLE_MS;
  const choice = (
    <ConsentChoice copy={copy} language={language} palette={palette} busy={busy} testID={`${CONSENT_SETTINGS_TEST_ID}-choice`}
      showDecline={asking && !declinedHere}
      onAccept={() => { if (!busy && settled()) void controller.agree(); }}
      onDecline={() => { if (!busy) { setDeclinedHere(true); void controller.notNow(); } }} />
  );

  return (
    <View testID={CONSENT_SETTINGS_TEST_ID} style={{ paddingTop: 16, paddingBottom: 8 }}>
      {view.text !== null ? (
        <ConsentText text={language === 'ar' ? view.text.ar : view.text.en} language={language} palette={palette} testID={`${CONSENT_SETTINGS_TEST_ID}-text`} />
      ) : null}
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
      {asking || renewing ? choice : null}
      {confirming !== null ? confirm(confirming) : (
        <View style={{ paddingTop: 8 }}>
          {canPause ? action(copy.pause, `${CONSENT_SETTINGS_TEST_ID}-pause`, () => void controller.pause()) : null}
          {canResume ? action(copy.resume, `${CONSENT_SETTINGS_TEST_ID}-resume`, () => void controller.resume()) : null}
          {canWithdraw ? action(copy.withdraw, `${CONSENT_SETTINGS_TEST_ID}-withdraw`, () => setConfirming('WITHDRAW')) : null}
          {canErase && !erased ? action(copy.erase, `${CONSENT_SETTINGS_TEST_ID}-erase`, () => setConfirming('ERASE')) : null}
        </View>
      )}
      {/* ISR-01 G2: the renewal after a withdrawal comes AFTER the remaining actions, one target height apart, so it never
          takes the place of the control the person just used (the withdrawal's confirm, the deletion's entry). */}
      {renewal ? <View testID={`${CONSENT_SETTINGS_TEST_ID}-renewal-gap`} style={{ height: MIN_TARGET }} /> : null}
      {renewal ? choice : null}
    </View>
  );
}

