/** R3 WP3 — the one tap back to the conversation before an empty one, and the notice that this phone lost a save. */
import { useState, useSyncExternalStore } from 'react';
import { Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Control, readerDirection, readerSide, typeStyle, usePalette } from '../../conversation';
import { deviceStorageHealth } from '../../device-storage';
import type { ChromeLanguage } from '../../orientation-chrome';
import { startCopy } from './start-copy';

export function PreviousConversationControl({ language, onOpen }: { readonly language: ChromeLanguage; readonly onOpen: () => void }) {
  const palette = usePalette();
  const label = startCopy(language).previous;
  return (
    <Control palette={palette} language={language} accessibilityLabel={label} onPress={onOpen} testID="andeel-previous-conversation"
      style={{ alignSelf: readerSide(language) === 'right' ? 'flex-end' : 'flex-start', marginTop: 20, paddingHorizontal: 12 }}>
      <Text style={{ ...typeStyle('action'), color: palette.restInk, writingDirection: readerDirection(language) }}>{label}</Text>
    </Control>
  );
}

/** `QAN-BL-MOB-01`: a save this phone could not keep is said once per loss, wherever the person is, until they close it. */
export function LostWriteNotice({ language }: { readonly language: ChromeLanguage }) {
  const lost = useSyncExternalStore(deviceStorageHealth.subscribe, deviceStorageHealth.lostWrites);
  const [seen, setSeen] = useState(0);
  const palette = usePalette();
  const insets = useSafeAreaInsets();
  const copy = startCopy(language);
  if (lost <= seen) return null;
  return (
    <View testID="andeel-lost-write" accessibilityLiveRegion="polite"
      style={{ backgroundColor: palette.field, paddingTop: insets.top + 8, paddingBottom: 8, paddingLeft: insets.left + 20, paddingRight: insets.right + 20 }}>
      <Text accessibilityLanguage={language} style={{ ...typeStyle('supporting'), color: palette.error, textAlign: readerSide(language) === 'right' ? 'right' : 'left', writingDirection: readerDirection(language) }}>
        {copy.lostWrite}
      </Text>
      <Control palette={palette} language={language} accessibilityLabel={copy.dismiss} onPress={() => setSeen(lost)} testID="andeel-lost-write-close"
        style={{ alignSelf: readerSide(language) === 'right' ? 'flex-end' : 'flex-start', paddingHorizontal: 12 }}>
        <Text style={{ ...typeStyle('action'), color: palette.restInk }}>{copy.dismiss}</Text>
      </Control>
    </View>
  );
}
