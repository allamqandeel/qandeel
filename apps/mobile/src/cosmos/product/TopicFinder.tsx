/**
 * R3 WP2 (AM-06; the contract's Q2) — the map's topic search: a field and the world's topics by name, over the stage. It
 * reads what the map holds (`./topics`), asks nothing of the server or a model, and hands the chosen topic back; going
 * there is the view's (`CosmosWorldView`). Presentation only, in the stage's own accepted tokens.
 */
import { useDeferredValue, useMemo, useState } from 'react';
import { FlatList, Keyboard, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import type { ViewportEnvelope } from '../../map/camera';
import type { ChromeLanguage } from '../../orientation-chrome';
import { r3Wp2Copy } from './r3-wp2-copy';
import { topicIndexOf, type CosmosTopic } from './topics';

export const COSMOS_FINDER_TEST_ID = 'andeel-cosmos-finder';
const ROW = 48;

export function TopicFinder({ topics, language, glass, unnamed, onGo, onClose }: {
  readonly topics: readonly CosmosTopic[]; readonly language: ChromeLanguage; readonly glass: ViewportEnvelope;
  /** What an unnamed topic is called: its approved family word, never an invented name. */
  readonly unnamed: string;
  readonly onGo: (id: string) => void; readonly onClose: () => void;
}) {
  const copy = r3Wp2Copy(language);
  const rtl = language === 'ar';
  const words = { writingDirection: rtl ? 'rtl' : 'ltr', textAlign: rtl ? 'right' : 'left' } as const;
  const [asked, setAsked] = useState('');
  const late = useDeferredValue(asked);
  const index = useMemo(() => topicIndexOf(topics), [topics]);
  const found = useMemo(() => index.find(late), [index, late]);
  const go = (id: string) => { Keyboard.dismiss(); onGo(id); };
  return (
    <View testID={COSMOS_FINDER_TEST_ID} accessibilityViewIsModal style={[styles.panel, { paddingTop: glass.insetTop + 6, paddingBottom: glass.insetBottom }]}>
      <View style={[styles.head, rtl ? styles.rtl : null]}>
        <TextInput testID={`${COSMOS_FINDER_TEST_ID}:field`} accessibilityLabel={copy.searchTopics} value={asked} onChangeText={setAsked} autoFocus autoCorrect={false}
          returnKeyType="search" placeholder={copy.searchField} placeholderTextColor={C.quiet} style={[styles.field, words]} />
        <Pressable testID={`${COSMOS_FINDER_TEST_ID}:close`} accessibilityRole="button" accessibilityLabel={copy.searchClose} onPress={() => { Keyboard.dismiss(); onClose(); }} style={styles.close}>
          <Text style={styles.closeMark}>×</Text>
        </Pressable>
      </View>
      <FlatList testID={`${COSMOS_FINDER_TEST_ID}:list`} data={found} keyExtractor={(topic) => topic.id} keyboardShouldPersistTaps="handled" initialNumToRender={16} windowSize={5}
        getItemLayout={(_, i) => ({ length: ROW, offset: ROW * i, index: i })}
        ListEmptyComponent={<Text accessibilityLiveRegion="polite" testID={`${COSMOS_FINDER_TEST_ID}:none`} style={[styles.none, words]}>{copy.searchNone}</Text>}
        renderItem={({ item }) => (
          <Pressable testID={`${COSMOS_FINDER_TEST_ID}:topic:${item.id}`} accessibilityRole="button" accessibilityLabel={item.name ?? unnamed} onPress={() => go(item.id)} style={styles.row}>
            <Text numberOfLines={1} style={[styles.name, words, item.name === null ? styles.unnamed : null]}>{item.name ?? unnamed}</Text>
          </Pressable>
        )} />
    </View>
  );
}

const C = { ink: '#E9EAF4', quiet: '#9A9DB4', night: 'rgba(5, 6, 15, 0.94)', glass: 'rgba(11, 13, 26, 0.62)', hair: 'rgba(233, 234, 244, 0.16)' } as const;
const styles = StyleSheet.create({
  panel: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, backgroundColor: C.night, paddingHorizontal: 16 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingBottom: 6 },
  rtl: { flexDirection: 'row-reverse' },
  field: { flex: 1, minHeight: 44, paddingHorizontal: 14, borderRadius: 20, fontSize: 16, color: C.ink, backgroundColor: C.glass, borderWidth: StyleSheet.hairlineWidth, borderColor: C.hair },
  close: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  closeMark: { fontSize: 26, lineHeight: 30, color: C.ink },
  row: { height: ROW, justifyContent: 'center', borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.hair },
  name: { fontSize: 16, color: C.ink },
  unnamed: { color: C.quiet },
  none: { paddingVertical: 18, fontSize: 15, color: C.quiet },
});
