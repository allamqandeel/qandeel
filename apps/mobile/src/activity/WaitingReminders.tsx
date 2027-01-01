/**
 * R3 WP5 (QAN-BL-NOTIF-03) — the reader's waiting reminders, at the head of «النشاط» / Activity: when each is due, on this phone's clock, its words, and its
 * cancelling behind one calm confirmation (the pattern of the reader's own deletions). Nothing is shown when none waits. Existing type, colours and controls only;
 * how reminders finally look is R11's (QAN-BL-NOTIF-05 and the WP5 record's design obligations).
 */
import { useEffect, useState, useSyncExternalStore } from 'react';
import { AccessibilityInfo, Text, View } from 'react-native';

import { Control, MIN_TARGET, typeStyle, usePalette } from '../conversation';
import type { ChromeLanguage } from '../orientation-chrome';
import { activityCopy, remindersCopy } from './copy';
import type { RemindersController } from './reminders-controller';
import { reminderTime } from './time';

/** More than these wait behind one act, so that Activity stays within reach. */
export const REMINDERS_SHOWN = 3;
const ROW_START = 24;
const ROW_END = 20;
const BUSY_OPACITY = 0.6;

export function WaitingReminders({ controller, language }: { readonly controller: RemindersController; readonly language: ChromeLanguage }) {
  const palette = usePalette();
  const copy = remindersCopy(language);
  const writing = language === 'ar' ? 'rtl' : 'ltr';
  const state = useSyncExternalStore(controller.subscribe, controller.getState);
  const [all, setAll] = useState(false);
  const [confirming, setConfirming] = useState<string | null>(null);
  useEffect(() => controller.open(), [controller]);
  const said = state.notice === null ? null : copy.notices[state.notice];
  useEffect(() => {
    if (said !== null) AccessibilityInfo.announceForAccessibility(said);
  }, [said]);

  const failed = state.status === 'UNAVAILABLE';
  if (state.reminders.length === 0 && !failed && said === null) return null;
  const shown = all ? state.reminders : state.reminders.slice(0, REMINDERS_SHOWN);
  const act = (label: string, name: string, onPress: () => void, testID: string, options: { readonly busy?: boolean; readonly strong?: boolean } = {}) => (
    <Control palette={palette} language={language} accessibilityLabel={name} accessibilityState={{ busy: options.busy === true, disabled: options.busy === true }}
      onPress={() => { if (options.busy !== true) onPress(); }} testID={testID}
      style={{ alignSelf: 'flex-start', minHeight: MIN_TARGET, paddingHorizontal: options.strong ? 12 : 0, justifyContent: 'center', ...(options.strong ? { backgroundColor: palette.field } : {}) }}>
      <Text style={{ ...typeStyle('action'), color: options.strong ? palette.primary : palette.restInk }}>{label}</Text>
    </Control>
  );
  return (
    <View testID="andeel-waiting-reminders" accessibilityLanguage={language} style={{ paddingStart: ROW_START, paddingEnd: ROW_END, paddingTop: 18, paddingBottom: 8 }}>
      <Text accessibilityRole="header" style={{ ...typeStyle('metadata'), color: palette.tertiary, writingDirection: writing }}>{copy.heading}</Text>
      <View accessibilityLiveRegion="polite" testID="andeel-waiting-reminders-notice">
        {said === null ? null : <Text style={{ ...typeStyle('supporting'), color: palette.secondary, paddingTop: 8, writingDirection: writing }}>{said}</Text>}
        {failed ? <Text style={{ ...typeStyle('supporting'), color: palette.secondary, paddingTop: 8, writingDirection: writing }}>{copy.unavailable}</Text> : null}
      </View>
      {failed ? act(activityCopy(language).tryAgain, activityCopy(language).tryAgain, () => controller.open(), 'andeel-waiting-reminders-retry') : null}
      {shown.map((reminder) => {
        const due = reminderTime(reminder.dueAt, language);
        const busy = state.cancelling === reminder.id;
        const what = reminder.what ?? (reminder.forgotten ? copy.forgotten : copy.held);
        const sep = language === 'ar' ? '، ' : ', ';
        return (
          <View key={reminder.id} testID={`andeel-waiting-reminder-${reminder.id}`} style={{ paddingTop: 10, opacity: busy ? BUSY_OPACITY : 1 }}>
            <View accessible accessibilityLabel={`${due}${sep}${what}`} accessibilityLanguage={language}>
              <Text style={{ ...typeStyle('metadata'), color: palette.secondary, writingDirection: writing }}>{due}</Text>
              <Text style={{ ...typeStyle('body'), color: palette.primary, writingDirection: writing }}>{what}</Text>
            </View>
            {confirming === reminder.id ? (
              <View testID={`andeel-waiting-reminder-${reminder.id}-confirm`}>
                <Text style={{ ...typeStyle('supporting'), color: palette.secondary, paddingTop: 4, writingDirection: writing }}>{copy.explain}</Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 20 }}>
                  {act(copy.keep, copy.keep, () => setConfirming(null), `andeel-waiting-reminder-${reminder.id}-keep`, { busy })}
                  {act(copy.cancel, `${copy.cancel}${sep}${what}`, () => void controller.cancel(reminder).then(() => setConfirming(null)), `andeel-waiting-reminder-${reminder.id}-do`, { busy, strong: true })}
                </View>
              </View>
            ) : act(copy.cancel, `${copy.cancel}${sep}${what}`, () => setConfirming(reminder.id), `andeel-waiting-reminder-${reminder.id}-cancel`, { busy: state.cancelling !== null })}
          </View>
        );
      })}
      {state.reminders.length > shown.length ? act(copy.showAll, copy.showAll, () => setAll(true), 'andeel-waiting-reminders-all') : null}
    </View>
  );
}
