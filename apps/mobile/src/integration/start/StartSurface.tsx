/**
 * R3 WP3 (`QAN-BL-MOB-07`) — what the person sees while the app starts, and when a conversation could not be opened: why, in
 * plain words, a retry, and a way out (a new conversation asks nothing of the server, so it is there offline too).
 */
import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';

import { EntryAction, EntryFrame, EntryText, type EntryLocale } from '../../account/entry/EntryParts';
import { AppearanceStatusBar } from '../../appearance';
import { useConversationTypeface, usePalette } from '../../conversation';
import type { BootstrapFailure } from '../../runtime-entry';
import { startCopy } from './start-copy';

export const START_SURFACE_TEST_ID = 'andeel-start';
/** A start shorter than this says nothing: words that flash are not read. */
const SAY_AFTER_MS = 700;

export type StartReason = 'offline' | 'gone' | 'failed';

export function startReason(failure: BootstrapFailure): StartReason {
  if (failure.kind === 'SNAPSHOT') return failure.reason === 'NETWORK' ? 'offline' : failure.reason === 'GONE' ? 'gone' : 'failed';
  return failure.kind === 'SESSION_ACQUISITION' && failure.outcome.kind === 'OUTCOME_UNKNOWN' && failure.outcome.reason === 'NETWORK' ? 'offline' : 'failed';
}

export function StartingSurface({ locale }: { readonly locale: EntryLocale }) {
  const ready = useConversationTypeface();
  const palette = usePalette();
  const [say, setSay] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setSay(true), SAY_AFTER_MS);
    return () => clearTimeout(timer);
  }, []);
  return (
    <View testID={START_SURFACE_TEST_ID} style={{ flex: 1, backgroundColor: palette.world }}>
      <AppearanceStatusBar />
      {ready && say ? (
        <EntryFrame locale={locale} testID="andeel-starting">
          <View accessibilityLiveRegion="polite">
            <EntryText text={startCopy(locale.language).starting} language={locale.language} tone="primary" testID="andeel-starting-message" />
          </View>
        </EntryFrame>
      ) : null}
    </View>
  );
}

export function StartFailedSurface({ failure, locale, recover }: {
  readonly failure: BootstrapFailure; readonly locale: EntryLocale; readonly recover: (how: 'RETRY' | 'NEW') => Promise<void>;
}) {
  const ready = useConversationTypeface();
  const palette = usePalette();
  const copy = startCopy(locale.language);
  const reason = startReason(failure);
  const asked = useRef(false);
  const act = (how: 'RETRY' | 'NEW') => () => {
    if (asked.current) return;
    asked.current = true;
    void recover(how).finally(() => { asked.current = false; });
  };
  return (
    <View testID={START_SURFACE_TEST_ID} style={{ flex: 1, backgroundColor: palette.world }}>
      <AppearanceStatusBar />
      {ready ? (
        <EntryFrame locale={locale} testID={`andeel-start-${reason}`}>
          <View accessibilityLiveRegion="polite">
            <EntryText text={copy[reason]} language={locale.language} tone="primary" testID="andeel-start-message" />
          </View>
          {reason === 'gone' ? null : <EntryAction label={copy.tryAgain} onPress={act('RETRY')} busy={false} language={locale.language} testID="andeel-start-retry" />}
          <EntryAction label={copy.newConversation} onPress={act('NEW')} busy={false} language={locale.language} testID="andeel-start-new" />
        </EntryFrame>
      ) : null}
    </View>
  );
}
