/**
 * ISR-01 Stage 3 (contract §2.5) — the person's corrections of their topics, on the PEEK of a topic of «all my topics now»,
 * and the quiet notes of what ANDEEL changed on its own, in the same mode's rail. Drawn exactly as the PEEK's other acts
 * (the sheet's chips; the integration layer defines no colour): NO redesign. Hidden unless the server says the person's
 * corrections exist (the flag ANDEEL_KNOWLEDGE_CORRECTIONS and STEWARDSHIP's mode: the notes route answers `active`).
 *
 *   «ليس موضوعًا»     → a confirmation in place → not-a-topic (RETIRE); the topic leaves the world, «تراجع» stays in the rail
 *   «نفس موضوع آخر»   → the person's other topics as chips → a confirmation in place → merge into the chosen one
 *   notes              → each unseen note in the rail, with «تم» and, for a merge or a retirement, «تراجع» (reinstate)
 *
 * Only the confirmed act sends anything; while it is on its way nothing else is sent. «لا يمكن ذلك الآن.» when the server
 * answered and nothing changed; the neutral refusal and «إعادة المحاولة» (the SAME command) when it is not known to have
 * happened. On success nothing is said: the topics change on the screen. Split and moving units need the person to choose
 * units, which this surface does not show: they are served (API, client) but have no act here (a reported gap).
 *
 * Words: PROVISIONAL (`knowledgeCorrectionsCopy`, Copy Gate D-S3-6).
 */
import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { Pressable, Text, View } from 'react-native';

import { knowledgeCorrectionsCopy, type CurrentPersonalWorldController, type TopicCorrectionResult } from '../../conversation';
import { cosmosPeekChipStyles } from '../../cosmos/product';
import type { TopicCorrectionAct, UnderstandingNote } from '../../runtime-entry';
import type { ProductLocale } from '../locale/product-locale';

const peekStyles = cosmosPeekChipStyles;
type Language = ProductLocale['language'];

/** Whether the person's corrections exist now (read once per surface; OFF and UNAVAILABLE both hide every act). */
export function useKnowledgeCorrections(world: CurrentPersonalWorldController): { readonly on: boolean; readonly notes: readonly UnderstandingNote[]; readonly reread: () => void } {
  const [answer, setAnswer] = useState<{ on: boolean; notes: readonly UnderstandingNote[] }>({ on: false, notes: [] });
  const [generation, setGeneration] = useState(0);
  useEffect(() => {
    let current = true;
    void world.understandingNotes().then((outcome) => {
      if (current) setAnswer(outcome.kind === 'READ' ? { on: true, notes: outcome.notes } : { on: false, notes: [] });
    });
    return () => { current = false; };
  }, [world, generation]);
  const reread = useCallback(() => setGeneration((n) => n + 1), []);
  return { on: answer.on, notes: answer.notes, reread };
}

function useDirection(language: Language) {
  const rtl = language === 'ar';
  return { writingDirection: rtl ? 'rtl' : 'ltr', textAlign: rtl ? 'right' : 'left' } as const;
}

const chip = (id: string, label: string, onPress: () => void, state?: { readonly busy?: boolean; readonly disabled?: boolean; readonly selected?: boolean }) => (
  <Pressable key={id} testID={id} accessibilityRole="button" accessibilityLabel={label} accessibilityState={state} onPress={onPress} style={peekStyles.press}>
    <View style={peekStyles.chip}><Text style={peekStyles.chipText}>{label}</Text></View>
  </Pressable>
);

/** The PEEK's two acts for one topic. */
export function TopicCorrectionActs({ world, threadId, language, testID, onApplied }: {
  readonly world: CurrentPersonalWorldController; readonly threadId: string; readonly language: Language; readonly testID: string;
  /** After an APPLIED correction (the caller re-reads what it draws). */
  readonly onApplied?: () => void;
}) {
  const copy = knowledgeCorrectionsCopy(language);
  const direction = useDirection(language);
  const state = useSyncExternalStore(world.subscribe, world.getState);
  const [asking, setAsking] = useState<null | 'NOT_A_TOPIC' | 'CHOOSE' | { readonly into: string; readonly name: string }>(null);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<TopicCorrectionResult | null>(null);

  const send = async (act: TopicCorrectionAct) => {
    if (busy) return;
    setBusy(true);
    const answer = await world.correctTopic(threadId, act);
    setBusy(false);
    setResult(answer === 'APPLIED' ? null : answer);
    if (answer === 'APPLIED') { setAsking(null); onApplied?.(); }
  };
  const close = () => { if (!busy) { setAsking(null); setResult(null); } };
  const refusal = result === 'NOT_NOW' ? copy.notNow : result === 'FAILED' ? copy.failed : null;
  const others = state.threads.filter((thread) => thread.id !== threadId);

  if (asking === null) {
    return (
      <View testID={testID} style={peekStyles.acts} pointerEvents="box-none">
        {chip(`${testID}:not-a-topic`, copy.notATopic, () => { setResult(null); setAsking('NOT_A_TOPIC'); })}
        {others.length === 0 ? null : chip(`${testID}:same-as`, copy.sameAs, () => { setResult(null); setAsking('CHOOSE'); })}
      </View>
    );
  }
  if (asking === 'CHOOSE') {
    return (
      <View testID={testID} style={[peekStyles.acts, { width: '100%' }]} pointerEvents="box-none">
        <Text testID={`${testID}:choose`} style={[peekStyles.chipText, direction, { width: '100%' }]}>{copy.sameAsChoose}</Text>
        {others.map((other) => {
          const name = other.name.text ?? copy.unnamedTopic;
          return chip(`${testID}:into:${other.id}`, name, () => setAsking({ into: other.id, name }));
        })}
        {chip(`${testID}:cancel`, copy.cancel, close)}
      </View>
    );
  }
  const explanation = asking === 'NOT_A_TOPIC' ? copy.notATopicConfirm : copy.sameAsConfirm(asking.name);
  const act: TopicCorrectionAct = asking === 'NOT_A_TOPIC' ? { kind: 'NOT_A_TOPIC' } : { kind: 'MERGE', intoThreadId: asking.into };
  return (
    <View testID={testID} style={[peekStyles.acts, { width: '100%' }]} pointerEvents="box-none">
      <Text testID={`${testID}:explanation`} style={[peekStyles.chipText, direction, { width: '100%' }]}>{explanation}</Text>
      {refusal === null ? null : <Text testID={`${testID}:refused`} style={[peekStyles.chipText, direction, { width: '100%' }]}>{refusal}</Text>}
      {chip(`${testID}:confirm`, result === 'FAILED' ? copy.tryAgain : copy.confirm, () => { void send(act); }, { busy })}
      {chip(`${testID}:cancel`, copy.cancel, close, { disabled: busy })}
    </View>
  );
}

/** The rail's strip: the person's own removals (with «تراجع») and ANDEEL's unseen notes (with «تم», and «تراجع» where it undoes). */
export function UnderstandingNotesStrip({ world, language, testID, notes, onChanged }: {
  readonly world: CurrentPersonalWorldController; readonly language: Language; readonly testID: string;
  readonly notes: readonly UnderstandingNote[];
  /** After a reinstatement or a seen note (the caller re-reads the notes and what it draws). */
  readonly onChanged: () => void;
}) {
  const copy = knowledgeCorrectionsCopy(language);
  const direction = useDirection(language);
  useSyncExternalStore(world.subscribe, world.getState);
  const [busy, setBusy] = useState<string | null>(null);
  const [refused, setRefused] = useState<{ readonly id: string; readonly words: string } | null>(null);
  const [seen, setSeen] = useState<ReadonlySet<string>>(new Set());
  const removed = world.removedTopics();
  const unseen = notes.filter((note) => !note.seen && !seen.has(note.id));
  if (removed.length === 0 && unseen.length === 0) return null;

  const undo = async (id: string, threadId: string) => {
    if (busy !== null) return;
    setBusy(id);
    const answer = await world.correctTopic(threadId, { kind: 'REINSTATE' });
    setBusy(null);
    setRefused(answer === 'APPLIED' ? null : { id, words: answer === 'NOT_NOW' ? copy.notNow : copy.failed });
    if (answer === 'APPLIED') onChanged();
  };
  const markSeen = async (noteId: string) => {
    if (busy !== null) return;
    setBusy(noteId);
    const done = await world.seeUnderstandingNote(noteId);
    setBusy(null);
    if (done) { setSeen((now) => new Set([...now, noteId])); onChanged(); } else setRefused({ id: noteId, words: copy.failed });
  };
  const named = (name: string | null) => name ?? copy.unnamedTopic;
  const words = (note: UnderstandingNote): string => {
    switch (note.kind) {
      case 'MERGE': return copy.noteMerged(named(note.threadName), named(note.relatedThreadName));
      case 'SPLIT': return copy.noteSplit(named(note.threadName), named(note.relatedThreadName));
      case 'RETIREMENT': return copy.noteRetired(named(note.threadName));
      case 'REINSTATEMENT': return copy.noteReinstated(named(note.threadName));
    }
  };
  const line = (id: string, text: string) => <Text testID={id} style={[peekStyles.chipText, direction, { width: '100%' }]}>{text}</Text>;

  return (
    <View testID={testID} style={[peekStyles.acts, { width: '100%' }]} pointerEvents="box-none">
      {removed.map((entry) => (
        <View key={`removed:${entry.threadId}`} style={[peekStyles.acts, { width: '100%' }]} pointerEvents="box-none">
          {line(`${testID}:removed:${entry.threadId}`, copy.removedByYou(named(entry.name)))}
          {refused?.id === `removed:${entry.threadId}` ? line(`${testID}:refused:${entry.threadId}`, refused.words) : null}
          {chip(`${testID}:undo:${entry.threadId}`, copy.undo, () => { void undo(`removed:${entry.threadId}`, entry.threadId); }, { busy: busy === `removed:${entry.threadId}` })}
        </View>
      ))}
      {unseen.map((note) => (
        <View key={`note:${note.id}`} style={[peekStyles.acts, { width: '100%' }]} pointerEvents="box-none">
          {line(`${testID}:note:${note.id}`, words(note))}
          {refused?.id === note.id ? line(`${testID}:refused:${note.id}`, refused.words) : null}
          {note.kind === 'MERGE' || note.kind === 'RETIREMENT'
            ? chip(`${testID}:undo:${note.id}`, copy.undo, () => { void undo(note.id, note.threadId); }, { busy: busy === note.id }) : null}
          {chip(`${testID}:seen:${note.id}`, copy.noteSeen, () => { void markSeen(note.id); }, { busy: busy === note.id })}
        </View>
      ))}
    </View>
  );
}
