/**
 * ISR-01 Stage 3 (contract §2.5) — the person's corrections of their topics on the phone (the wire: runtime-entry tests), the
 * controller (ONE command per confirmed act, the SAME on a retry; APPLIED reads the world again; a removal keeps its undo),
 * the PEEK's acts and the rail's notes (hidden unless the server says the corrections exist), and the PROVISIONAL copy.
 * Synthetic ids and words only.
 */
import { cleanup, fireEvent, render, waitFor } from '@testing-library/react-native';

import { createCurrentPersonalWorldController, KNOWLEDGE_CORRECTIONS_COPY_GATE, knowledgeCorrectionsCopy } from '../../conversation';
import { conversationCatalogCopy } from '../../conversation/catalog/copy';
import type { KnowledgeCorrectionOutcome, UnderstandingNotesOutcome } from '../../runtime-entry';
import { sharedCopy } from '../../shared-world/copy';
import { TopicCorrectionActs, QuietNotesStrip } from '../composition/TopicCorrectionActs';

const T1 = '11111111-1111-4111-8111-111111111111';
const T2 = '22222222-2222-4222-8222-222222222222';
const NOTE = '33333333-3333-4333-8333-333333333333';
const settle = async () => { for (let n = 0; n < 8; n += 1) await Promise.resolve(); };

afterEach(cleanup);

const WORLD = { threads: [
  { id: T1, home: { x: '0', y: '0' }, name: { text: 'الجنينة', source: 'USER_ALIAS' }, origin: null },
  { id: T2, home: { x: '1', y: '0' }, name: { text: 'البيت', source: 'GROUNDING_WORDING' }, origin: null },
], relations: [], asOf: '2026-12-20T10:00:00Z' };

function controller(answers: KnowledgeCorrectionOutcome[], notes: UnderstandingNotesOutcome = { kind: 'READ', notes: [] }) {
  const sent: { threadId: string; act: unknown; commandId: string }[] = [];
  const read = jest.fn(async () => ({ kind: 'READ', world: WORLD }) as never);
  let n = 0;
  const world = createCurrentPersonalWorldController({
    isCurrent: () => true, newCommandId: () => `command-${(n += 1)}`,
    transport: {
      read,
      understandingNotes: async () => notes,
      seeUnderstandingNote: async () => true,
      correctTopic: async (threadId, act, commandId) => { sent.push({ threadId, act, commandId }); return answers.shift() ?? { kind: 'APPLIED', establishedThreadId: null }; },
    },
  });
  return { world, sent, read };
}

describe('ISR-01 Stage 3 — the controller', () => {
  it('ONE command per confirmed act, the SAME on a retry until it settles; APPLIED reads the world again and keeps the undo', async () => {
    const { world, sent, read } = controller([{ kind: 'UNAVAILABLE', detail: '503' }, { kind: 'APPLIED', establishedThreadId: null }]);
    world.refresh(); await settle();
    expect(await world.correctTopic(T1, { kind: 'NOT_A_TOPIC' })).toBe('FAILED');
    expect(await world.correctTopic(T1, { kind: 'NOT_A_TOPIC' })).toBe('APPLIED');
    expect(sent.map((s) => s.commandId)).toEqual(['command-1', 'command-1']);
    expect(world.removedTopics()).toEqual([{ threadId: T1, name: 'الجنينة' }]);
    await settle();
    expect(read).toHaveBeenCalledTimes(2);
    expect(await world.correctTopic(T1, { kind: 'REINSTATE' })).toBe('APPLIED');
    expect(world.removedTopics()).toEqual([]);
  });

  it('nothing changed is NOT_NOW (never a success); a refusal settles the command', async () => {
    const { world, sent } = controller([{ kind: 'NOT_NOW', outcome: 'REFUSED' }, { kind: 'NOT_FOUND' }]);
    expect(await world.correctTopic(T1, { kind: 'MERGE', intoThreadId: T2 })).toBe('NOT_NOW');
    expect(await world.correctTopic(T1, { kind: 'MERGE', intoThreadId: T2 })).toBe('FAILED');
    expect(sent.map((s) => s.commandId)).toEqual(['command-1', 'command-2']);
  });

  it('without the transport (an older seam) the corrections are OFF', async () => {
    const world = createCurrentPersonalWorldController({ isCurrent: () => true, transport: { read: async () => ({ kind: 'READ', world: WORLD }) as never } });
    await expect(world.understandingNotes()).resolves.toEqual({ kind: 'OFF' });
    await expect(world.correctTopic(T1, { kind: 'REINSTATE' })).resolves.toBe('FAILED');
  });
});

describe('ISR-01 Stage 3 — the PEEK\'s acts and the rail\'s notes', () => {
  const copy = knowledgeCorrectionsCopy('ar');

  it('not a topic: asks in place, sends only when confirmed; cancel sends nothing', async () => {
    const { world, sent } = controller([]);
    world.refresh(); await settle();
    const applied = jest.fn();
    const screen = await render(<TopicCorrectionActs world={world} threadId={T1} language="ar" testID="acts" onApplied={applied} />);
    await fireEvent.press(screen.getByTestId('acts:not-a-topic'));
    expect(screen.getByTestId('acts:explanation').props.children).toBe(copy.notATopicConfirm);
    await fireEvent.press(screen.getByTestId('acts:cancel'));
    expect(sent).toEqual([]);
    await fireEvent.press(screen.getByTestId('acts:not-a-topic'));
    await fireEvent.press(screen.getByTestId('acts:confirm')); await settle();
    expect(sent).toEqual([{ threadId: T1, act: { kind: 'NOT_A_TOPIC' }, commandId: 'command-1' }]);
    expect(applied).toHaveBeenCalledTimes(1);
  });

  it('same as another topic: the person\'s other topics are offered; the confirmation names the chosen one; not now is said', async () => {
    const { world, sent } = controller([{ kind: 'NOT_NOW', outcome: 'NOT_ACTIVE' }]);
    world.refresh(); await settle();
    const screen = await render(<TopicCorrectionActs world={world} threadId={T1} language="ar" testID="acts" />);
    await fireEvent.press(screen.getByTestId('acts:same-as'));
    expect(screen.queryByTestId(`acts:into:${T1}`)).toBeNull();
    await fireEvent.press(screen.getByTestId(`acts:into:${T2}`));
    expect(screen.getByTestId('acts:explanation').props.children).toBe(copy.sameAsConfirm('البيت'));
    await fireEvent.press(screen.getByTestId('acts:confirm')); await settle();
    expect(sent.map((s) => s.act)).toEqual([{ kind: 'MERGE', intoThreadId: T2 }]);
    expect(screen.getByTestId('acts:refused').props.children).toBe(copy.notNow);
  });

  it('the notes strip: nothing to say, nothing drawn; an unseen note with «تم» and, for a merge, «تراجع»', async () => {
    const { world, sent } = controller([]);
    world.refresh(); await settle();
    const empty = await render(<QuietNotesStrip world={world} language="ar" testID="notes" notes={[]} onChanged={jest.fn()} />);
    expect(empty.queryByTestId('notes')).toBeNull();
    empty.unmount();
    const changed = jest.fn();
    const note = { id: NOTE, kind: 'MERGE' as const, threadId: T1, threadName: 'الجنينة', relatedThreadId: T2, relatedThreadName: null, createdAt: '2026-12-20T10:00:00Z', seen: false };
    const screen = await render(<QuietNotesStrip world={world} language="ar" testID="notes" notes={[note]} onChanged={changed} />);
    expect(screen.getByTestId(`notes:note:${NOTE}`).props.children).toBe(copy.noteMerged('الجنينة', copy.unnamedTopic));
    await fireEvent.press(screen.getByTestId(`notes:undo:${NOTE}`)); await settle();
    expect(sent.map((s) => [s.threadId, s.act])).toEqual([[T1, { kind: 'REINSTATE' }]]);
    await fireEvent.press(screen.getByTestId(`notes:seen:${NOTE}`)); await settle();
    await waitFor(() => expect(screen.queryByTestId(`notes:note:${NOTE}`)).toBeNull());
    expect(changed).toHaveBeenCalledTimes(2);
  });
});

// DECLARED RE-ANCHOR (Copy Gate v2 approved by the PO, 2026-12-21): previously PROVISIONAL with nothing approved.
describe('ISR-01 Stage 3 — the copy (APPROVED, Copy Gate v2, D-S3-6)', () => {
  it('every proposed row is approved in both languages, the four amended Arabic rows are as approved; the reused rows are read from their approved modules', () => {
    expect(KNOWLEDGE_CORRECTIONS_COPY_GATE.status.startsWith('ARABIC APPROVED (PO Stage 3 Final Acceptance & ARC 1 Closure Directive, 2026-12-21; Copy Gate v2, rows 3, 9, 21, 23 amended) · ENGLISH APPROVED')).toBe(true);
    expect(KNOWLEDGE_CORRECTIONS_COPY_GATE.arabicApproved).toEqual(KNOWLEDGE_CORRECTIONS_COPY_GATE.proposed);
    expect(KNOWLEDGE_CORRECTIONS_COPY_GATE.englishApproved).toEqual(KNOWLEDGE_CORRECTIONS_COPY_GATE.proposed);
    const ar = knowledgeCorrectionsCopy('ar');
    expect(ar.sameAs).toBe('هذا الموضوع مكرر');
    expect(ar.noteMerged('أ', 'ب')).toBe('دمج أنديل «أ» مع «ب».');
    expect(ar.moveChoose).toBe('إلى أي موضوع تريد نقل الأجزاء؟');
    expect(ar.stale).toBe('تغير هذا الموضوع للتو. راجعه مرة أخرى.');
    for (const language of ['ar', 'en'] as const) {
      const words = knowledgeCorrectionsCopy(language);
      expect(words.cancel).toBe(conversationCatalogCopy(language).cancel);
      expect(words.failed).toBe(sharedCopy(language).actionUnavailable);
      expect(words.tryAgain).toBe(conversationCatalogCopy(language).tryAgain);
      for (const row of KNOWLEDGE_CORRECTIONS_COPY_GATE.proposed) expect((words as unknown as Record<string, unknown>)[row]).toBeDefined();
    }
  });
});
