/**
 * CROSS-TOPIC-KNOWLEDGE-LINKS-01 CP-2 — E-C on Task 5's components (amendment C-3, C-7; record §5, §11.1, §15.7): in the
 * PEEK of a topic of «all my topics now» (the CURRENT world, present tense like E-C itself), beside SEMANTIC-ZOOM-RICHNESS-01's
 * list of the topic's conversations (E-B) and drawn exactly as it is (the sheet's chips, the PEEK words' side inset), the
 * Readings ANDEEL holds now about that topic across every conversation it grew in. No screen, no navigation destination.
 *
 * WORDS. Only approved ones, from their owners (this task adds none): each row is the stage's own family word for a Reading
 * («قراءة» / "Reading", `analysisCopy.family`) and the Reading's words by Task 5's ONE rule (`readingWordsOf`, the present
 * 0200 gate: its statement only while it is relied on, «لم تعد قائمة» when it no longer stands); a withheld Reading shows the
 * approved INTEL-TM-01 evidence-change line in its place, as the conversation's PEEK does. An open gap is «لم يتّضح بعد»
 * (Task 5's rule; its planning text is never shown). «المزيد» continues the walk and «إعادة المحاولة» asks a failed page
 * again (the E-B list's own rows). While a page is on its way nothing is said.
 *
 * PAGING (D-CTKL-14). The walk is the server's: by the served `next_after` cursor, else by offset (`continueTopicKnowledgeWalk`).
 *
 * READING TO READING (D-CTKL-10). Choosing a Reading opens it in place: its related Readings that the walk holds are offered
 * beneath it, drawn as rows of the same list, and choosing one opens THAT Reading. A related Reading the walk does not hold
 * (another topic's, one not yet paged, one no longer the person's) is given no words and no row: nothing is fabricated.
 *
 * TEMPORAL v2 (C-2.5, record §7 item 11). The walk is read again - as far as the person had read it - exactly when the live
 * driver delivers a knowledge revision ahead of the one current when the walk began (`knowledgeAhead`, the one predicate).
 * Never on a timer. A reply that only RECEIVED a Reading advances no revision (D-CTKL-11), so it leaves no trace here; a
 * Reading formed or revised does, and is shown with its present words.
 *
 * ISR-01 S1-D. An opened Reading offers the person's own deletion of it, confirmed in place (`PeekDeleteAct`, PROPOSED
 * words). Once the server says it is gone it is never drawn again in this generation and the walk is read again.
 */
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { analysisCopy } from '../../analysis-language';
import {
  continueTopicKnowledgeWalk, conversationCatalogCopy, FIRST_TOPIC_KNOWLEDGE_PAGE, relatedReadingsOf, topicKnowledgeRereadTarget,
  understandingDeletionCopy, type CurrentPersonalWorldController, type TopicKnowledgeWalk, type UnderstandingDeletionResult,
} from '../../conversation';
import { readingWordsOf } from '../../cosmos/core/reading-words';
import { cosmosPeekChipStyles } from '../../cosmos/product';
import type { TopicKnowledgePageRequest, TopicKnowledgeReading } from '../../runtime-entry';
import { knowledgeAhead, type KnowledgeRevisionSource } from '../../temporal';
import { understandingCopy } from '../../understanding';
import type { ProductLocale } from '../locale/product-locale';
import { ReadingWords } from './KnowledgeWords';
import { PeekDeleteAct } from './PeekDeleteAct';

type Language = ProductLocale['language'];

/** One Reading's words as the list shows them: the family word, its text (or none), and a qualifier (or none). */
export interface TopicKnowledgeRowWords {
  readonly family: string;
  readonly text: string | null;
  readonly qualifier: string | null;
  /** The Reading's own words are shown (not withheld). */
  readonly shown: boolean;
}

/** Task 5's ONE words rule over an E-C Reading (present tense: no historical evidence record). */
export function topicKnowledgeRowWords(reading: TopicKnowledgeReading, language: Language): TopicKnowledgeRowWords {
  const copy = analysisCopy(language);
  const words = readingWordsOf({ id: reading.id, statement: reading.statement, statusAtTc: reading.status, evidenceChange: reading.evidenceChange, subjectGroundings: [] }, copy.readingWords);
  if (words.state !== 'WITHHELD') return { family: copy.family.READING, text: words.statement, qualifier: words.qualifier, shown: true };
  const change = reading.evidenceChange === 'REVIEW_PENDING' || reading.evidenceChange === 'NO_REMAINING_SUPPORT'
    ? understandingCopy(language).evidenceChange[reading.evidenceChange] : null;
  return { family: copy.family.READING, text: change, qualifier: null, shown: false };
}

const labelOf = (words: TopicKnowledgeRowWords) => [words.family, words.text, words.qualifier].filter((part): part is string => part !== null).join(' · ');

export function TopicKnowledgeList({ world, threadId, language, knowledge, testID, standing, onDeleteReading }: {
  readonly world: CurrentPersonalWorldController; readonly threadId: string; readonly language: Language;
  readonly knowledge: KnowledgeRevisionSource; readonly testID: string;
  /** R3 WP2 (AM-07): where the person stands now, whose view of an opened Reading's words is asked for; none before a first moment. */
  readonly standing: { readonly sessionId: string; readonly tc: number } | null;
  /**
   * ISR-01 S1-D: the person's confirmed deletion of an opened Reading (offered only when given). Once it is gone it is not
   * drawn again (`world.readingDeleted`), its row and every related row naming it leave the list, and the walk is read again.
   */
  readonly onDeleteReading?: (readingId: string) => Promise<UnderstandingDeletionResult>;
}) {
  const [walk, setWalk] = useState<TopicKnowledgeWalk | null>(null);
  const [status, setStatus] = useState<'LOADING' | 'READY' | 'UNAVAILABLE'>('LOADING');
  const [open, setOpen] = useState<string | null>(null);
  const revision = useSyncExternalStore(knowledge.onKnowledgeAdvanced, knowledge.knowledgeRevision);
  const asked = useRef(0);
  const walkNow = useRef<TopicKnowledgeWalk | null>(null);
  /** The knowledge revision current when the walk on screen began; a newer delivered one re-reads it. */
  const readAt = useRef<number | null>(null);
  const keep = (next: TopicKnowledgeWalk | null) => { walkNow.current = next; setWalk(next); };

  /** One more page of the walk on screen («المزيد», or «إعادة المحاولة» of a failed one). */
  const page = useCallback((request: TopicKnowledgePageRequest) => {
    const ask = ++asked.current;
    setStatus('LOADING');
    void world.topicKnowledge(threadId, request).then((outcome) => {
      if (ask !== asked.current) return;
      if (outcome.kind !== 'READ') { setStatus('UNAVAILABLE'); return; }
      keep(continueTopicKnowledgeWalk(request.kind === 'FIRST' ? null : walkNow.current, outcome.page));
      setStatus('READY');
    });
  }, [threadId, world]);

  /**
   * A whole walk from its first page, as far as `target` Readings (or to its end): the first read, and the re-read of a
   * knowledge revision. The walk on screen stays until the new one is complete; an older walk never lands after a newer ask.
   */
  const rewalk = useCallback((target: number) => {
    const ask = ++asked.current;
    readAt.current = knowledge.knowledgeRevision();
    if (walkNow.current === null) setStatus('LOADING');
    const step = (held: TopicKnowledgeWalk | null, request: TopicKnowledgePageRequest) => {
      void world.topicKnowledge(threadId, request).then((outcome) => {
        if (ask !== asked.current) return;
        if (outcome.kind !== 'READ') { setStatus('UNAVAILABLE'); return; }
        const next = continueTopicKnowledgeWalk(held, outcome.page);
        if (next.next !== null && next.readings.length < target) { step(next, next.next); return; }
        keep(next);
        setStatus('READY');
      });
    };
    step(null, FIRST_TOPIC_KNOWLEDGE_PAGE);
  }, [knowledge, threadId, world]);

  // The first page when the list mounts (keyed by topic); nothing is held beyond this PEEK.
  useEffect(() => { rewalk(0); return () => { asked.current += 1; }; }, [rewalk]);
  // The knowledge-revision refresh: only when the driver delivered a revision ahead of the walk's.
  useEffect(() => {
    if (status === 'LOADING' || !knowledgeAhead(readAt.current, revision)) return;
    rewalk(topicKnowledgeRereadTarget(walkNow.current));
  }, [revision, rewalk, status]);

  /** ISR-01 S1-D: a confirmed deletion of an opened Reading; once it is gone the Reading closes and the walk is read again. */
  const deleteReading = useCallback(async (readingId: string): Promise<UnderstandingDeletionResult> => {
    if (onDeleteReading === undefined) return 'FAILED';
    const result = await onDeleteReading(readingId);
    if (result === 'DELETED') {
      setOpen((now) => (now === readingId ? null : now));
      rewalk(topicKnowledgeRereadTarget(walkNow.current));
    }
    return result;
  }, [onDeleteReading, rewalk]);

  const rtl = language === 'ar';
  const direction = { writingDirection: rtl ? 'rtl' : 'ltr', textAlign: rtl ? 'right' : 'left' } as const;
  const copy = analysisCopy(language);
  const unclear = copy.readingWords.notYetClear;
  // ISR-01 S1-D: a Reading the person deleted is never drawn again, whatever page still carries it.
  const shownWalk = walk === null ? null : { ...walk, readings: walk.readings.filter((reading) => !world.readingDeleted(reading.id)) };
  const readings = shownWalk?.readings ?? [];
  const removal = understandingDeletionCopy(language);
  if (status !== 'UNAVAILABLE' && readings.length === 0) {
    // Nothing known yet, or the first page still on its way: nothing is said (no approved words name this state).
    return <View testID={testID} />;
  }

  const row = (reading: TopicKnowledgeReading, rowTestID: string, onPress: () => void, expanded: boolean | null) => {
    const words = topicKnowledgeRowWords(reading, language);
    return (
      <Pressable key={rowTestID} testID={rowTestID} accessibilityRole="button" accessibilityLabel={labelOf(words)}
        accessibilityState={expanded === null ? undefined : { expanded }} onPress={onPress} style={peekStyles.press}>
        <View style={peekStyles.chip}>
          <Text style={[peekStyles.chipText, direction]}>{words.family}</Text>
          {words.text === null ? null : <Text testID={`${rowTestID}:words`} style={[peekStyles.chipText, direction]}>{words.text}</Text>}
          {words.qualifier === null ? null : <Text testID={`${rowTestID}:qualifier`} style={[peekStyles.chipText, direction]}>{words.qualifier}</Text>}
        </View>
      </Pressable>
    );
  };

  return (
    // Beside the PEEK's words, with their side inset, exactly as the topic's conversations (E-B).
    <View testID={testID} style={[peekStyles.acts, peekStyles.inset]} pointerEvents="box-none">
      {readings.map((reading) => {
        const expanded = open === reading.id;
        const item = row(reading, `${testID}:reading:${reading.id}`, () => setOpen(expanded ? null : reading.id), expanded);
        if (!expanded || shownWalk === null) return item;
        const related = relatedReadingsOf(reading, shownWalk);
        const shown = topicKnowledgeRowWords(reading, language).shown;
        return (
          <View key={reading.id} style={styles.opened} pointerEvents="box-none">
            {item}
            {shown && reading.openGapCount > 0 ? <Text testID={`${testID}:unclear:${reading.id}`} style={[peekStyles.chipText, direction]}>{unclear}</Text> : null}
            {shown && standing !== null ? (
              <ReadingWords key={`words:${reading.id}`} world={world} sessionId={standing.sessionId} tc={standing.tc} readingId={reading.id} language={language} knowledge={knowledge}
                elsewhere={false} testID={`${testID}:said:${reading.id}`} />
            ) : null}
            {related.held.length === 0 ? null : (
              <View testID={`${testID}:related:${reading.id}`} style={[peekStyles.acts, styles.related]} pointerEvents="box-none">
                {related.held.map((other) => row(other, `${testID}:related:${reading.id}:${other.id}`, () => setOpen(other.id), null))}
              </View>
            )}
            {onDeleteReading === undefined ? null : (
              <PeekDeleteAct key={`delete:${reading.id}`} language={language} act={removal.deleteReading} confirmation={removal.deleteReadingConfirm}
                onDelete={() => deleteReading(reading.id)} testID={`${testID}:delete:${reading.id}`} />
            )}
          </View>
        );
      })}
      {status === 'UNAVAILABLE' ? (
        <Pressable testID={`${testID}:retry`} accessibilityRole="button" accessibilityLabel={conversationCatalogCopy(language).tryAgain}
          onPress={() => { if (walk === null) rewalk(0); else if (walk.next !== null) page(walk.next); else rewalk(topicKnowledgeRereadTarget(walk)); }} style={peekStyles.press}>
          <View style={peekStyles.chip}><Text style={peekStyles.chipText}>{conversationCatalogCopy(language).tryAgain}</Text></View>
        </Pressable>
      ) : null}
      {status === 'READY' && walk !== null && walk.next !== null ? (
        <Pressable testID={`${testID}:more`} accessibilityRole="button" accessibilityLabel={copy.conversationsMore}
          onPress={() => { if (walk.next !== null) page(walk.next); }} style={peekStyles.press}>
          <View style={peekStyles.chip}><Text style={peekStyles.chipText}>{copy.conversationsMore}</Text></View>
        </Pressable>
      ) : null}
    </View>
  );
}

// The sheet's own tokens (cosmos/product): the integration layer defines no colour (T-12 §28.22). Layout only below.
const peekStyles = cosmosPeekChipStyles;

const styles = StyleSheet.create({
  // An opened Reading keeps its row and its related rows together, the full width of the list.
  opened: { width: '100%', rowGap: 2 },
  // Its related Readings sit beneath it, set in by one step (layout only, no colour).
  related: { paddingStart: 16 },
});
