/**
 * ISR-01 Stage 3 (contract §2.5) — the person's corrections of their topics on the phone: the wire (read strictly), the
 * controller (ONE command per confirmed act, the SAME on a retry; APPLIED reads the world again; a removal keeps its undo),
 * the PEEK's acts and the rail's notes (hidden unless the server says the corrections exist), and the PROVISIONAL copy.
 * Synthetic ids and words only.
 */
import { cleanup, fireEvent, render, waitFor } from '@testing-library/react-native';

import { createCurrentPersonalWorldController, KNOWLEDGE_CORRECTIONS_COPY_GATE, knowledgeCorrectionsCopy } from '../../conversation';
import { conversationCatalogCopy } from '../../conversation/catalog/copy';
import {
  requestTopicCorrection, requestUnderstandingNotes, requestUnderstandingNoteSeen, requestUnitsMove,
} from '../../runtime-entry/conversation/knowledge-corrections-wire';
import type { KnowledgeCorrectionOutcome, UnderstandingNotesOutcome } from '../../runtime-entry';
import { sharedCopy } from '../../shared-world/copy';
import { TopicCorrectionActs, UnderstandingNotesStrip } from '../composition/TopicCorrectionActs';

const T1 = '11111111-1111-4111-8111-111111111111';
const T2 = '22222222-2222-4222-8222-222222222222';
const NOTE = '33333333-3333-4333-8333-333333333333';
const CU = '44444444-4444-4444-8444-444444444444';
const settle = async () => { for (let n = 0; n < 8; n += 1) await Promise.resolve(); };

afterEach(cleanup);

function fetchOf(status: number, body: unknown) {
  const calls: { url: string; init?: { method?: string; body?: string } }[] = [];
  const fetch = jest.fn(async (url: string, init?: { method?: string; body?: string }) => {
    calls.push({ url, init });
    return { status, ok: status >= 200 && status < 300, json: async () => body } as never;
  });
  return { config: { baseUrl: 'https://api.test', fetch }, calls };
}

describe('ISR-01 Stage 3 — the wire', () => {
  it('sends ONE request per act, the commandId and exactly the act\'s fields', async () => {
    const { config, calls } = fetchOf(200, { outcome: 'APPLIED' });
    await expect(requestTopicCorrection(config, T1, { kind: 'MERGE', intoThreadId: T2 }, 'c1')).resolves.toEqual({ kind: 'APPLIED', establishedThreadId: null });
    await requestTopicCorrection(config, T1, { kind: 'NOT_A_TOPIC' }, 'c2');
    await requestTopicCorrection(config, T1, { kind: 'REINSTATE' }, 'c3');
    await requestTopicCorrection(config, T1, { kind: 'SPLIT', subjects: [{ cuId: CU }], name: 'x' }, 'c4');
    await requestUnitsMove(config, [{ cuId: CU }], null, 'c5');
    expect(calls.map((c) => [c.url.replace('https://api.test', ''), c.init?.method, JSON.parse(c.init?.body ?? 'null')])).toEqual([
      [`/understanding/corrections/topics/${T1}/merge`, 'POST', { commandId: 'c1', intoThreadId: T2 }],
      [`/understanding/corrections/topics/${T1}/not-a-topic`, 'POST', { commandId: 'c2' }],
      [`/understanding/corrections/topics/${T1}/reinstate`, 'POST', { commandId: 'c3' }],
      [`/understanding/corrections/topics/${T1}/split`, 'POST', { commandId: 'c4', subjects: [{ cuId: CU }], name: 'x' }],
      ['/understanding/corrections/units/move', 'POST', { commandId: 'c5', subjects: [{ cuId: CU }], toThreadId: null }],
    ]);
  });

  it('reads strictly: only 200 APPLIED is a change; 409 is not now; 404 is gone only when the server says so', async () => {
    const answer = async (status: number, body: unknown) => requestTopicCorrection(fetchOf(status, body).config, T1, { kind: 'REINSTATE' }, 'c');
    expect(await answer(409, { outcome: 'NOT_NOW', reasonCode: 'DISCARD_LEGACY_WRITER_STOPPED' })).toEqual({ kind: 'NOT_NOW', outcome: 'NOT_NOW' });
    expect(await answer(404, { outcome: 'NOT_FOUND' })).toEqual({ kind: 'NOT_FOUND' });
    expect((await answer(404, { message: 'Cannot POST' })).kind).toBe('UNAVAILABLE');
    expect((await answer(200, { outcome: 'SHADOW_ONLY' })).kind).toBe('UNAVAILABLE');
    expect(await answer(401, {})).toEqual({ kind: 'UNAUTHENTICATED' });
  });

  it('the notes say whether the corrections exist: a 404 (flag off) and inactive are OFF; a malformed note is UNAVAILABLE', async () => {
    expect(await requestUnderstandingNotes(fetchOf(404, { outcome: 'NOT_FOUND' }).config)).toEqual({ kind: 'OFF' });
    expect(await requestUnderstandingNotes(fetchOf(200, { active: false, notes: [] }).config)).toEqual({ kind: 'OFF' });
    const note = { id: NOTE, kind: 'MERGE', threadId: T1, threadName: 'أ', relatedThreadId: T2, relatedThreadName: null, createdAt: '2026-12-20T10:00:00Z', seen: false };
    expect(await requestUnderstandingNotes(fetchOf(200, { active: true, notes: [note] }).config)).toEqual({ kind: 'READ', notes: [note] });
    expect((await requestUnderstandingNotes(fetchOf(200, { active: true, notes: [{ ...note, kind: 'NAME' }] }).config)).kind).toBe('UNAVAILABLE');
    expect(await requestUnderstandingNoteSeen(fetchOf(200, { outcome: 'ALREADY_SEEN' }).config, NOTE)).toBe(true);
    expect(await requestUnderstandingNoteSeen(fetchOf(404, { outcome: 'NOT_FOUND' }).config, NOTE)).toBe(false);
  });
});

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
    const empty = await render(<UnderstandingNotesStrip world={world} language="ar" testID="notes" notes={[]} onChanged={jest.fn()} />);
    expect(empty.queryByTestId('notes')).toBeNull();
    empty.unmount();
    const changed = jest.fn();
    const note = { id: NOTE, kind: 'MERGE' as const, threadId: T1, threadName: 'الجنينة', relatedThreadId: T2, relatedThreadName: null, createdAt: '2026-12-20T10:00:00Z', seen: false };
    const screen = await render(<UnderstandingNotesStrip world={world} language="ar" testID="notes" notes={[note]} onChanged={changed} />);
    expect(screen.getByTestId(`notes:note:${NOTE}`).props.children).toBe(copy.noteMerged('الجنينة', copy.unnamedTopic));
    await fireEvent.press(screen.getByTestId(`notes:undo:${NOTE}`)); await settle();
    expect(sent.map((s) => [s.threadId, s.act])).toEqual([[T1, { kind: 'REINSTATE' }]]);
    await fireEvent.press(screen.getByTestId(`notes:seen:${NOTE}`)); await settle();
    await waitFor(() => expect(screen.queryByTestId(`notes:note:${NOTE}`)).toBeNull());
    expect(changed).toHaveBeenCalledTimes(2);
  });
});

describe('ISR-01 Stage 3 — the copy (PROVISIONAL, D-S3-6)', () => {
  it('nothing is approved yet; the reused rows are read from their approved modules', () => {
    expect(KNOWLEDGE_CORRECTIONS_COPY_GATE.status).toMatch(/^PROVISIONAL — FOR PRODUCT OWNER REVIEW/u);
    expect(KNOWLEDGE_CORRECTIONS_COPY_GATE.arabicApproved).toEqual([]);
    expect(KNOWLEDGE_CORRECTIONS_COPY_GATE.englishApproved).toEqual([]);
    for (const language of ['ar', 'en'] as const) {
      const words = knowledgeCorrectionsCopy(language);
      expect(words.cancel).toBe(conversationCatalogCopy(language).cancel);
      expect(words.failed).toBe(sharedCopy(language).actionUnavailable);
      expect(words.tryAgain).toBe(conversationCatalogCopy(language).tryAgain);
      for (const row of KNOWLEDGE_CORRECTIONS_COPY_GATE.proposed) expect((words as unknown as Record<string, unknown>)[row]).toBeDefined();
    }
  });
});
