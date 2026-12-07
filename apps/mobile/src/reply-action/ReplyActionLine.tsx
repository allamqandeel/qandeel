/**
 * RECOVERY-01 Task 9 (WP-D, WP-F) — beneath one of QANDEEL's replies: what it prepared for the reader, and the standing
 * preferences it saved. Presentation only; the reply's own words stay the conversation's.
 *
 *   - A prepared action: one control naming what opens, and «ليس الآن» while it was never opened. Opening shows the
 *     existing surface (where the reader decides); an action set aside is not drawn again.
 *   - A preference the reply saved: one quiet line, in the approved IP-IMP-01 words, so a change is never invisible.
 *
 * Nothing is drawn for an exchange without either, and nothing at all while `suspended` (a live call: the action waits,
 * untouched, until the call ends).
 */
import { useSyncExternalStore, type ReactElement } from 'react';
import { Text, View } from 'react-native';
import { Control, typeStyle, usePalette } from '../conversation';
import type { ChromeLanguage } from '../orientation-chrome';
import type { ConversationExchangeView, InteractionPreferenceField } from '../runtime-entry';
import { interactionPreferencesCopy } from '../settings/interaction-preferences-copy';
import { replyActionCopy } from './copy';
import type { ReplyActionController } from './reply-action-controller';

const PREPARATION: ReadonlySet<string> = new Set(['SHARED_WORLD_INVITE', 'PUBLIC_DRAFT']);

/** The saved preferences as the approved words say them, or null (an unknown field or value is not shown). */
function savedPreferenceWords(exchange: ConversationExchangeView, language: ChromeLanguage): string | null {
  const preferences = exchange.replyIntents?.preferences ?? [];
  const copy = interactionPreferencesCopy(language);
  const words = preferences.filter((p) => p.outcome === 'SAVED').flatMap((p) => {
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
  if (suspended || exchange.reply === null || exchange.replyIntents === undefined) return null;
  const copy = replyActionCopy(language);
  const writing = language === 'ar' ? 'rtl' : 'ltr';
  const id = exchange.userTurn.id;
  const action = exchange.replyIntents.action;
  const local = controller.stateOf(id);
  const shown = action !== null && action.state !== 'DISMISSED' && local !== 'DISMISSED';
  const neverOpened = action?.state === 'PROPOSED' && local === undefined;
  const busy = local === 'OPENING';
  const line = local === 'NOT_AVAILABLE' ? copy.notAvailable : local === 'FAILED' ? copy.failed : null;
  const saved = savedPreferenceWords(exchange, language);
  if (!shown && saved === null && line === null) return null;
  return (
    <View testID={`qandeel-reply-action-${id}`} style={{ rowGap: 4 }}>
      {saved === null ? null : (
        <Text testID={`qandeel-reply-preference-saved-${id}`} accessibilityLanguage={language}
          style={{ ...typeStyle('metadata'), color: palette.tertiary, writingDirection: writing }}>
          {`${copy.preferenceSaved} ${saved}`}
        </Text>
      )}
      {shown && action !== null ? (
        <View style={{ flexDirection: language === 'ar' ? 'row-reverse' : 'row', flexWrap: 'wrap', columnGap: 8, rowGap: 4 }}>
          <Control palette={palette} language={language} accessibilityLabel={copy.label[action.kind]}
            accessibilityState={{ busy, disabled: busy }} onPress={() => controller.open(id)} testID={`qandeel-reply-action-open-${id}`}
            style={{ paddingHorizontal: 14, paddingVertical: 8, backgroundColor: palette.field, opacity: busy ? 0.6 : 1 }}>
            <Text style={{ ...typeStyle('action'), color: palette.primary, writingDirection: writing }}>{copy.label[action.kind]}</Text>
          </Control>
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
