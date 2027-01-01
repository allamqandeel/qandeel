/**
 * R3 WP2 (AM-06; the contract's Q2) — the topics related to the one shown, by their served names: the very relations the map
 * draws, however far apart they stand. Pressing one goes to its real place. None is left out: a topic with very many
 * relations shows them a few at a time, so opening it is not held up.
 */
import { useEffect, useState, useSyncExternalStore } from 'react';
import { Pressable, Text, View } from 'react-native';

import type { ChromeLanguage } from '../../../orientation-chrome';
import type { CosmosWorldOwner } from '../owner-core';
import { r3Wp2Copy } from '../r3-wp2-copy';
import { cosmosPeekChipStyles as styles } from './CosmosPeekWords';

export const COSMOS_RELATED_TEST_ID = 'andeel-cosmos-related';
const AT_ONCE = 24;

export function CosmosRelatedTopics({ owner, language, unnamed, onGo }: {
  readonly owner: CosmosWorldOwner; readonly language: ChromeLanguage; readonly unnamed: string; readonly onGo: (id: string) => void;
}) {
  const { relations } = useSyncExternalStore(owner.subscribe, owner.getSnapshot);
  const [shown, setShown] = useState(AT_ONCE);
  const waiting = shown < relations.length;
  useEffect(() => {
    if (!waiting) return undefined;
    const timer = setTimeout(() => setShown((n) => n + AT_ONCE), 32);
    return () => clearTimeout(timer);
  }, [waiting, shown]);
  if (relations.length === 0) return null;
  const rtl = language === 'ar';
  const words = { writingDirection: rtl ? 'rtl' : 'ltr', textAlign: rtl ? 'right' : 'left' } as const;
  return (
    <View testID={COSMOS_RELATED_TEST_ID} style={styles.inset} pointerEvents="box-none">
      <Text accessibilityRole="header" style={[styles.chipText, words]}>{r3Wp2Copy(language).relatedTopics}</Text>
      <View style={[styles.acts, rtl ? { flexDirection: 'row-reverse' } : null]} pointerEvents="box-none">
        {relations.slice(0, shown).map((relation) => {
          const to = relation.to;
          if (to === undefined) return null;
          return (
            <Pressable key={relation.id} testID={`${COSMOS_RELATED_TEST_ID}:${to.id}`} accessibilityRole="button" accessibilityLabel={relation.label} onPress={() => onGo(to.id)} style={styles.press}>
              <View style={styles.chip}><Text numberOfLines={1} style={[styles.chipText, words]}>{to.name ?? unnamed}</Text></View>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
