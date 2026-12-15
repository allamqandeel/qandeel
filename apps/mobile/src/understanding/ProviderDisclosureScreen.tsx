/**
 * ISR-01 AI-01 (G2 Final Acceptance Directions, 2026-12-15; migration 0265) — the provider-disclosure agreement screen for
 * one service (the reply, the Shared World or the Public World). NOT WIRED: no surface composes it until a later install
 * migration (after the Product Owner's approval of the PROPOSED texts) installs a text; with nothing installed the server
 * serves no text and nothing is asked.
 *
 * It reuses the cognitive-analysis consent screen's presentation (CognitiveConsentScreen.tsx): the text as its title then
 * its paragraphs, and the two EQUALLY prominent DEC-01 buttons «أوافق» / "I agree" and «لا أوافق الآن» / "Not now", nothing
 * pre-selected. It shows a served text only when it is byte-equal to the PROPOSED (later APPROVED) text of that version
 * (provider-disclosure-copy.ts); anything else shows nothing. It writes no other word.
 */
import { StyleSheet, View } from 'react-native';

import { usePalette } from '../conversation';
import type { ChromeLanguage } from '../orientation-chrome';
import { ConsentChoice, ConsentText } from './CognitiveConsentScreen';
import { cognitiveConsentCopy } from './consent-copy';
import { knownProviderDisclosureText, type ProviderDisclosureService } from './provider-disclosure-copy';

export const PROVIDER_DISCLOSURE_SCREEN_TEST_ID = 'qandeel-provider-disclosure-screen';

export interface ProviderDisclosureScreenProps {
  readonly service: ProviderDisclosureService;
  /** The current installed text as the server serves it (GET /understanding/provider-disclosures), or null. */
  readonly served: { readonly version: string; readonly ar: string; readonly en: string } | null;
  readonly language: ChromeLanguage;
  readonly busy: boolean;
  readonly onAgree: (version: string) => void;
  readonly onDecline: (version: string) => void;
}

export function ProviderDisclosureScreen({ service, served, language, busy, onAgree, onDecline }: ProviderDisclosureScreenProps) {
  const palette = usePalette();
  const text = served === null ? null : knownProviderDisclosureText(service, served, language);
  if (served === null || text === null) return null;
  const writing: 'rtl' | 'ltr' = language === 'ar' ? 'rtl' : 'ltr';
  return (
    <View testID={PROVIDER_DISCLOSURE_SCREEN_TEST_ID} accessibilityViewIsModal accessibilityLanguage={language}
      style={[StyleSheet.absoluteFill, { backgroundColor: palette.world, direction: writing, paddingTop: 24, paddingBottom: 24, rowGap: 24 }]}>
      <ConsentText text={text} language={language} palette={palette} testID={`${PROVIDER_DISCLOSURE_SCREEN_TEST_ID}-text`} />
      <ConsentChoice copy={cognitiveConsentCopy(language)} language={language} palette={palette} busy={busy} testID={`${PROVIDER_DISCLOSURE_SCREEN_TEST_ID}-choice`}
        onAccept={() => { if (!busy) onAgree(served.version); }} onDecline={() => { if (!busy) onDecline(served.version); }} />
    </View>
  );
}
