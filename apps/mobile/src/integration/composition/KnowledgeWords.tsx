/**
 * R3 WP2 (AM-07) — two quiet parts of the open sheet, over WP4-A's readers: under a Reading, the person's own words it rests
 * on; under a topic, what is not clear yet. Read when the sheet asks, again when the server's knowledge moved on
 * (`knowledgeAhead`, the one predicate; never on a timer), and held nowhere else. What may be seen is the server's decision:
 * nothing visible is nothing shown. A read that failed says so by the approved retry, never by silence. Never in a Replay.
 */
import { createContext, useCallback, useContext, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Pressable, Text, View } from 'react-native';

import { analysisCopy } from '../../analysis-language';
import { conversationCatalogCopy, type ConversationSwitchOutcome, type CurrentPersonalWorldController } from '../../conversation';
import { quoteOf } from '../../cosmos/core/reading-words';
import { cosmosPeekChipStyles as styles, r3Wp2Copy } from '../../cosmos/product';
import type { KnowledgeWordsOutcome, OpenMatter, ReadingWord } from '../../runtime-entry';
import { knowledgeAhead, type KnowledgeRevisionSource } from '../../temporal';
import type { ProductLocale } from '../locale/product-locale';

type Language = ProductLocale['language'];

/** One read, kept for the sheet that is open: the newest ask wins, and what is shown stays until its successor lands. */
function useRows<T>(read: () => Promise<KnowledgeWordsOutcome<T>>, knowledge: KnowledgeRevisionSource): { rows: readonly T[]; failed: boolean; again: () => void } {
  const [state, setState] = useState<{ readonly rows: readonly T[]; readonly failed: boolean }>({ rows: [], failed: false });
  const revision = useSyncExternalStore(knowledge.onKnowledgeAdvanced, knowledge.knowledgeRevision);
  const asked = useRef(0);
  const readAt = useRef<number | null>(null);
  const again = useCallback(() => {
    const ask = ++asked.current;
    readAt.current = knowledge.knowledgeRevision();
    void read().then((outcome) => {
      if (ask !== asked.current) return;
      setState((held) => (outcome.kind === 'READ' ? { rows: outcome.rows, failed: false } : { rows: held.rows, failed: true }));
    });
  }, [knowledge, read]);
  useEffect(() => { again(); return () => { asked.current += 1; }; }, [again]);
  useEffect(() => { if (knowledgeAhead(readAt.current, revision)) again(); }, [again, revision]);
  return { ...state, again };
}

/**
 * R3 WP6: the way from a topic, or from words a Reading rests on, to that place in Replay. The Analysis gives it while the
 * Replay may be opened; without it nothing is offered. One way for the three places that offer it.
 */
export const ReplayFromHereContext = createContext<((at: { readonly sessionId: string; readonly sp: number }) => Promise<ConversationSwitchOutcome>) | null>(null);

export function ReplayFromHere({ at, about, language, testID }: { readonly at: { readonly sessionId: string; readonly sp: number }; readonly about: string | null; readonly language: Language; readonly testID: string }) {
  const open = useContext(ReplayFromHereContext);
  // The other conversation was not opened (a message is being sent, or a call is up): said, in the approved words.
  const [declined, setDeclined] = useState(false);
  if (open === null) return null;
  const label = r3Wp2Copy(language).replayFromHere;
  return (
    <>
      <Pressable testID={testID} accessibilityRole="button" accessibilityLabel={about === null ? label : `${label} · ${about}`} style={styles.press}
        onPress={() => { setDeclined(false); void open(at).then((outcome) => { if (outcome === 'BUSY') setDeclined(true); }); }}>
        <View style={styles.chip}><Text style={styles.chipText}>{label}</Text></View>
      </Pressable>
      {declined ? <Text testID={`${testID}:busy`} accessibilityLiveRegion="polite" style={styles.chipText}>{conversationCatalogCopy(language).busy}</Text> : null}
    </>
  );
}

function Quiet({ testID, language, title, lines, failed, again }: {
  readonly testID: string; readonly language: Language; readonly title: string;
  readonly lines: readonly { readonly key: string; readonly text: string | null; readonly at?: { readonly sessionId: string; readonly sp: number } }[]; readonly failed: boolean; readonly again: () => void;
}) {
  if (lines.length === 0 && !failed) return null;
  const rtl = language === 'ar';
  const words = { writingDirection: rtl ? 'rtl' : 'ltr', textAlign: rtl ? 'right' : 'left' } as const;
  const retry = conversationCatalogCopy(language).tryAgain;
  return (
    <View testID={testID} style={styles.inset} pointerEvents="box-none">
      {lines.every((line) => line.text === null) ? null : <Text accessibilityRole="header" style={[styles.chipText, words]}>{title}</Text>}
      {lines.map((line) => (
        <View key={line.key} pointerEvents="box-none">
          {line.text === null ? null : <Text testID={`${testID}:${line.key}`} style={[styles.chipText, words]}>{line.text}</Text>}
          {line.at === undefined ? null : <ReplayFromHere at={line.at} about={line.text} language={language} testID={`${testID}:${line.key}:replay`} />}
        </View>
      ))}
      {failed ? (
        <Pressable testID={`${testID}:retry`} accessibilityRole="button" accessibilityLabel={retry} onPress={again} style={styles.press}>
          <View style={styles.chip}><Text style={styles.chipText}>{retry}</Text></View>
        </Pressable>
      ) : null}
    </View>
  );
}

/** `elsewhere`: only what was said in the person's OTHER conversations (this one's words already stand beside the Reading). */
export function ReadingWords({ world, sessionId, tc, readingId, language, knowledge, elsewhere, testID }: {
  readonly world: CurrentPersonalWorldController; readonly sessionId: string; readonly tc: number; readonly readingId: string;
  readonly language: Language; readonly knowledge: KnowledgeRevisionSource; readonly elsewhere: boolean; readonly testID: string;
}) {
  const read = useCallback(() => world.readingWords(sessionId, tc, readingId), [readingId, sessionId, tc, world]);
  const { rows, failed, again } = useRows<ReadingWord>(read, knowledge);
  const own = analysisCopy(language).readingWords.fromYourWords;
  // This conversation's words already stand beside the Reading there, so only the way to them in Replay is added, once.
  const shown = rows.filter((row) => !row.here || !elsewhere);
  const replays = useContext(ReplayFromHereContext) !== null;
  const here = elsewhere && replays ? rows.find((row) => row.here) : undefined;
  const lines = [
    ...(here === undefined ? [] : [{ key: `${here.sessionId}:${here.sp}`, text: null, at: here }]),
    ...shown.map((row) => ({ key: `${row.sessionId}:${row.sp}`, text: quoteOf(row.said.trim(), language), at: row })),
  ];
  return <Quiet testID={testID} language={language} title={elsewhere ? r3Wp2Copy(language).wordsElsewhere : own} lines={lines} failed={failed} again={again} />;
}

export function OpenMatters({ world, threadId, language, knowledge, testID }: {
  readonly world: CurrentPersonalWorldController; readonly threadId: string; readonly language: Language; readonly knowledge: KnowledgeRevisionSource; readonly testID: string;
}) {
  const read = useCallback(() => world.openMatters(), [world]);
  const { rows, failed, again } = useRows<OpenMatter>(read, knowledge);
  const lines = rows.filter((row) => row.threadIds.includes(threadId)).map((row) => ({ key: row.id, text: row.content }));
  return <Quiet testID={testID} language={language} title={analysisCopy(language).readingWords.notYetClear} lines={lines} failed={failed} again={again} />;
}
