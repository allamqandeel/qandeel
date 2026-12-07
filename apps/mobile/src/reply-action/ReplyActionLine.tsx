/**
 * RECOVERY-01 Task 9 (WP-D, WP-F) — beneath one of QANDEEL's replies: what it prepared for the reader, and the standing
 * preferences it saved. Presentation only; the reply's own words stay the conversation's.
 *
 *   - A prepared action: one control naming what opens, and «ليس الآن» while it was never opened. Opening shows the
 *     existing surface (where the reader decides); an action set aside is not drawn again.
 *   - A preference the reply saved: one quiet line, in the approved IP-IMP-01 words, so a change is never invisible.
 *
 * Nothing is drawn for an exchange without either.
 *
 * v1.1 (§8): while `suspended` (a live call) a prepared action is shown QUIETLY on the call screen — one line, never a
 * control, never a pop-up, nothing opens — and it is the same action under the messages after the call. The server lists
 * a call reply's action only once that reply was heard to the end, so an unheard or cut-off reply never shows one.
 * Suggested (only the reply's words), prepared (this line) and opened (marked «فُتح من قبل») stay distinguishable.
 *
 * v1.2: a preference the reply PROPOSED is one quiet line with «حفظ» and «ليس الآن» — nothing is changed until the reader
 * saves it, and «حُفظ» is said only after the server's answer (FIX-1); a newer Settings choice that stood is said so. An
 * action the reply tried and could not prepare is said not to be prepared, never left as the reply's claim (FIX-5).
 */
import { useSyncExternalStore, type ReactElement } from 'react';
import { Text, View } from 'react-native';
import { Control, typeStyle, usePalette } from '../conversation';
import type { ChromeLanguage } from '../orientation-chrome';
import type { ConversationExchangeView, ConversationReplyPreference, InteractionPreferenceField } from '../runtime-entry';
import { interactionPreferencesCopy } from '../settings/interaction-preferences-copy';
import { replyActionCopy } from './copy';
import type { ReplyActionController } from './reply-action-controller';

const PREPARATION: ReadonlySet<string> = new Set(['SHARED_WORLD_INVITE', 'PUBLIC_DRAFT']);

/** The preferences with this outcome as the approved words say them, or null (an unknown field or value is not shown). */
function preferenceWords(preferences: readonly ConversationReplyPreference[], outcome: ConversationReplyPreference['outcome'], language: ChromeLanguage): string | null {
  const copy = interactionPreferencesCopy(language);
  const words = preferences.filter((p) => p.outcome === outcome).flatMap((p) => {
    const field = copy.fields[p.field as InteractionPreferenceField] as string | undefined;
    const value = copy.values[p.field as InteractionPreferenceField]?.[p.value];
    return field === undefined || value === undefined ? [] : [`${field}: ${value}`];
  });
  return words.length === 0 ? null : words.join(language === 'ar' ? '، ' : ', ');
}

export function ReplyActionLine({ exchange, controller, language, suspended }: {
  readonly exchange: ConversationExchangeView;
  readonly controller: ReplyActionController;
  readonly language: ChromeLanguage;
  readonly suspended: boolean;
}): ReactElement | null {
  const palette = usePalette();
  useSyncExternalStore(controller.subscribe, controller.getVersion);
  if (exchange.reply === null || exchange.replyIntents === undefined) return null;
  const copy = replyActionCopy(language);
  const writing = language === 'ar' ? 'rtl' : 'ltr';
  const id = exchange.userTurn.id;
  const action = exchange.replyIntents.action;
  const local = controller.stateOf(id);
  const shown = action !== null && action.state !== 'DISMISSED' && local !== 'DISMISSED';
  const neverOpened = action?.state === 'PROPOSED' && local === undefined;
  const openedBefore = action?.state === 'OPENED' || local === 'OPENED';
  const busy = local === 'OPENING';
  const line = local === 'NOT_AVAILABLE' ? copy.notAvailable : local === 'FAILED' ? copy.failed : null;
  // v1.2 (FIX-1): what each preference is now: the reader's settled answer here, else the recorded one.
  const preferenceLocal = controller.preferencesOf(id);
  const preferences = preferenceLocal?.state === 'SETTLED' ? preferenceLocal.preferences : exchange.replyIntents.preferences;
  const saved = preferenceWords(preferences, 'SAVED', language);
  const stale = preferenceWords(preferences, 'STALE', language) !== null && preferenceLocal?.state === 'SETTLED';
  const offered = preferenceLocal?.state === 'DISMISSED' ? null : preferenceWords(preferences, 'PROPOSED', language);
  const saving = preferenceLocal?.state === 'SAVING';
  const preferenceFailed = preferenceLocal?.state === 'FAILED';
  const notPrepared = exchange.replyIntents.notPrepared === true && action === null;
  // A part the server could not find exactly is opened as the reader's own choice of part, and says so.
  const label = action === null ? '' : action.resolution === 'UNRESOLVED' ? copy.choosePart : copy.label[action.kind];
  if (!shown && saved === null && offered === null && !stale && !notPrepared && !preferenceFailed && (suspended || line === null)) return null;
  const savedLine = saved === null ? null : (
    <Text testID={`qandeel-reply-preference-saved-${id}`} accessibilityLanguage={language}
      style={{ ...typeStyle('metadata'), color: palette.tertiary, writingDirection: writing }}>
      {`${copy.preferenceSaved} ${saved}`}
    </Text>
  );
  const quiet = (testID: string, words: string) => (
    <Text testID={testID} accessibilityLanguage={language} accessibilityLiveRegion="polite"
      style={{ ...typeStyle('metadata'), color: palette.tertiary, writingDirection: writing }}>
      {words}
    </Text>
  );
  const staleLine = stale ? quiet(`qandeel-reply-preference-stale-${id}`, copy.preferenceStale) : null;
  const notPreparedLine = notPrepared ? quiet(`qandeel-reply-action-not-prepared-${id}`, copy.notPrepared) : null;
  const offeredLine = offered === null ? null : quiet(`qandeel-reply-preference-proposed-${id}`, `${copy.preferenceProposed} ${offered}`);
  if (suspended) {
    return (
      <View testID={`qandeel-reply-action-${id}`} style={{ rowGap: 4 }}>
        {savedLine}
        {notPreparedLine}
        {offeredLine}
        {shown ? (
          <Text testID={`qandeel-reply-action-in-call-${id}`} accessibilityLanguage={language}
            style={{ ...typeStyle('metadata'), color: palette.secondary, writingDirection: writing }}>
            {openedBefore ? `${label} · ${copy.openedBefore}` : `${copy.afterCall} ${label}`}
          </Text>
        ) : null}
      </View>
    );
  }
  return (
    <View testID={`qandeel-reply-action-${id}`} style={{ rowGap: 4 }}>
      {savedLine}
      {staleLine}
      {notPreparedLine}
      {offeredLine === null ? null : (
        <View style={{ rowGap: 4 }}>
          {offeredLine}
          <View style={{ flexDirection: language === 'ar' ? 'row-reverse' : 'row', flexWrap: 'wrap', columnGap: 8, rowGap: 4 }}>
            <Control palette={palette} language={language} accessibilityLabel={copy.savePreference}
              accessibilityState={{ busy: saving, disabled: saving }} onPress={() => controller.savePreferences(id)}
              testID={`qandeel-reply-preference-save-${id}`}
              style={{ paddingHorizontal: 14, paddingVertical: 8, backgroundColor: palette.field, opacity: saving ? 0.6 : 1 }}>
              <Text style={{ ...typeStyle('action'), color: palette.primary, writingDirection: writing }}>{copy.savePreference}</Text>
            </Control>
            {saving ? null : (
              <Control palette={palette} language={language} accessibilityLabel={copy.dismiss} onPress={() => controller.dismissPreferences(id)}
                testID={`qandeel-reply-preference-dismiss-${id}`} style={{ paddingHorizontal: 14, paddingVertical: 8 }}>
                <Text style={{ ...typeStyle('action'), color: palette.restInk, writingDirection: writing }}>{copy.dismiss}</Text>
              </Control>
            )}
          </View>
        </View>
      )}
      {preferenceFailed ? quiet(`qandeel-reply-preference-failed-${id}`, copy.failed) : null}
      {shown && action !== null ? (
        <View style={{ flexDirection: language === 'ar' ? 'row-reverse' : 'row', flexWrap: 'wrap', columnGap: 8, rowGap: 4 }}>
          <Control palette={palette} language={language} accessibilityLabel={label}
            accessibilityState={{ busy, disabled: busy }} onPress={() => controller.open(id)} testID={`qandeel-reply-action-open-${id}`}
            style={{ paddingHorizontal: 14, paddingVertical: 8, backgroundColor: palette.field, opacity: busy ? 0.6 : 1 }}>
            <Text style={{ ...typeStyle('action'), color: palette.primary, writingDirection: writing }}>{label}</Text>
          </Control>
          {openedBefore ? (
            <Text testID={`qandeel-reply-action-opened-${id}`} style={{ ...typeStyle('metadata'), color: palette.tertiary, alignSelf: 'center', writingDirection: writing }}>{copy.openedBefore}</Text>
          ) : null}
          {neverOpened ? (
            <Control palette={palette} language={language} accessibilityLabel={copy.dismiss} onPress={() => controller.dismiss(id)}
              testID={`qandeel-reply-action-dismiss-${id}`} style={{ paddingHorizontal: 14, paddingVertical: 8 }}>
              <Text style={{ ...typeStyle('action'), color: palette.restInk, writingDirection: writing }}>{copy.dismiss}</Text>
            </Control>
          ) : null}
        </View>
      ) : null}
      {shown && action !== null && PREPARATION.has(action.kind) ? (
        <Text style={{ ...typeStyle('metadata'), color: palette.tertiary, writingDirection: writing }}>{copy.draftNotice}</Text>
      ) : null}
      {line === null ? null : (
        <Text testID={`qandeel-reply-action-line-${id}`} accessibilityLiveRegion="polite" accessibilityLanguage={language}
          style={{ ...typeStyle('supporting'), color: palette.secondary, writingDirection: writing }}>
          {line}
        </Text>
      )}
    </View>
  );
}
