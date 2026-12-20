/**
 * ISR-01 Stage 3 contract §7 amendment 4 — WORLD CORRECTION CONTROLS (lane D): split and move chosen from a topic's parts in
 * its PEEK. The wire (the parts read, an unnamed split), the controller (ONE command per confirmed act; a stale answer said
 * apart and the world read again), the PEEK's acts (flag off: nothing new; split with and without a name; move; the stale
 * message; «يمكنك التراجع» only where the operation can be reinstated) and the PROVISIONAL rows. Synthetic ids and words.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { cleanup, fireEvent, render } from '@testing-library/react-native';

import { createCurrentPersonalWorldController, KNOWLEDGE_CORRECTIONS_COPY_GATE, knowledgeCorrectionsCopy } from '../../conversation';
import type { KnowledgeCorrectionOutcome, TopicPartsOutcome, UnderstandingNotesOutcome } from '../../runtime-entry';
import { requestTopicCorrection, requestTopicParts } from '../../runtime-entry/conversation/knowledge-corrections-wire';
import { TopicCorrectionActs, useKnowledgeCorrections } from '../composition/TopicCorrectionActs';

const T1 = '11111111-1111-4111-8111-111111111111';
const T2 = '22222222-2222-4222-8222-222222222222';
const CU1 = '44444444-4444-4444-8444-444444444441';
const CU2 = '44444444-4444-4444-8444-444444444442';
const CU3 = '44444444-4444-4444-8444-444444444443';
const settle = async () => { for (let n = 0; n < 8; n += 1) await Promise.resolve(); };

afterEach(cleanup);

const WORLD = { threads: [
  { id: T1, home: { x: '0', y: '0' }, name: { text: 'الجنينة', source: 'USER_ALIAS' }, origin: null },
  { id: T2, home: { x: '1', y: '0' }, name: { text: 'البيت', source: 'GROUNDING_WORDING' }, origin: null },
], relations: [], asOf: '2026-12-20T10:00:00Z' };
const PARTS: TopicPartsOutcome = { kind: 'READ', parts: [
  { cuId: CU1, text: 'نص أول', clipped: false }, { cuId: CU2, text: 'نص تاني', clipped: true }, { cuId: CU3, text: 'نص تالت', clipped: false },
] };

function controller(answers: KnowledgeCorrectionOutcome[], options: { parts?: TopicPartsOutcome[]; notes?: UnderstandingNotesOutcome } = {}) {
  const sent: { route: 'topic' | 'move'; threadId?: string; act?: unknown; subjects?: unknown; toThreadId?: string | null; commandId: string }[] = [];
  const parts = options.parts ?? [];
  const read = jest.fn(async () => ({ kind: 'READ', world: WORLD }) as never);
  const partsRead = jest.fn(async () => parts.shift() ?? PARTS);
  let n = 0;
  const world = createCurrentPersonalWorldController({
    isCurrent: () => true, newCommandId: () => `command-${(n += 1)}`,
    transport: {
      read,
      understandingNotes: async () => options.notes ?? { kind: 'READ', notes: [] },
      seeUnderstandingNote: async () => true,
      topicParts: partsRead,
      correctTopic: async (threadId, act, commandId) => { sent.push({ route: 'topic', threadId, act, commandId }); return answers.shift() ?? { kind: 'APPLIED', establishedThreadId: null }; },
      moveUnits: async (subjects, toThreadId, commandId) => { sent.push({ route: 'move', subjects, toThreadId, commandId }); return answers.shift() ?? { kind: 'APPLIED', establishedThreadId: null }; },
    },
  });
  return { world, sent, read, partsRead };
}

describe('amendment 4 — the wire', () => {
  function fetchOf(status: number, body: unknown) {
    const calls: { url: string; init?: { method?: string; body?: string } }[] = [];
    const fetch = jest.fn(async (url: string, init?: { method?: string; body?: string }) => {
      calls.push({ url, init });
      return { status, ok: status >= 200 && status < 300, json: async () => body } as never;
    });
    return { config: { baseUrl: 'https://api.test', fetch }, calls };
  }

  it('reads a topic\'s parts strictly; 404 (the flag off) and 409 (not active) are OFF', async () => {
    const ok = fetchOf(200, { parts: [{ cuId: CU1, text: 'نص', clipped: false }] });
    await expect(requestTopicParts(ok.config, T1)).resolves.toEqual({ kind: 'READ', parts: [{ cuId: CU1, text: 'نص', clipped: false }] });
    expect(ok.calls.map((c) => [c.url, c.init?.method])).toEqual([[`https://api.test/understanding/corrections/topics/${T1}/parts`, 'GET']]);
    await expect(requestTopicParts(fetchOf(404, { outcome: 'NOT_FOUND' }).config, T1)).resolves.toEqual({ kind: 'OFF' });
    await expect(requestTopicParts(fetchOf(409, { outcome: 'NOT_ACTIVE' }).config, T1)).resolves.toEqual({ kind: 'OFF' });
    expect((await requestTopicParts(fetchOf(200, { parts: [{ cuId: 'x', text: 'نص', clipped: false }] }).config, T1)).kind).toBe('UNAVAILABLE');
    expect((await requestTopicParts(fetchOf(503, {}).config, T1)).kind).toBe('UNAVAILABLE');
  });

  it('an unnamed split sends no name (the server establishes it unnamed); a named one sends it', async () => {
    const { config, calls } = fetchOf(200, { outcome: 'APPLIED' });
    await requestTopicCorrection(config, T1, { kind: 'SPLIT', subjects: [{ cuId: CU1 }], name: null }, 'c1');
    await requestTopicCorrection(config, T1, { kind: 'SPLIT', subjects: [{ cuId: CU1 }], name: 'شغل' }, 'c2');
    expect(calls.map((c) => JSON.parse(c.init?.body ?? 'null'))).toEqual([
      { commandId: 'c1', subjects: [{ cuId: CU1 }] }, { commandId: 'c2', subjects: [{ cuId: CU1 }], name: 'شغل' }]);
  });
});

describe('amendment 4 — the controller', () => {
  it('a stale answer is STALE (not a generic «not now») and the world is read again; ONE command per move, the SAME on a retry', async () => {
    const { world, sent, read } = controller([{ kind: 'NOT_NOW', outcome: 'STALE' }, { kind: 'UNAVAILABLE', detail: '503' }, { kind: 'APPLIED', establishedThreadId: null }]);
    world.refresh(); await settle();
    expect(read).toHaveBeenCalledTimes(1);
    expect(await world.moveParts([CU1], T2)).toBe('STALE');
    await settle();
    expect(read).toHaveBeenCalledTimes(2);
    expect(await world.moveParts([CU1], T2)).toBe('FAILED');
    expect(await world.moveParts([CU1], T2)).toBe('APPLIED');
    expect(sent.map((s) => [s.route, s.subjects, s.toThreadId, s.commandId])).toEqual([
      ['move', [{ cuId: CU1 }], T2, 'command-1'], ['move', [{ cuId: CU1 }], T2, 'command-2'], ['move', [{ cuId: CU1 }], T2, 'command-2']]);
    expect(await world.correctTopic(T1, { kind: 'MERGE', intoThreadId: T2 })).toBe('APPLIED');
  });

  it('without the transport (an older seam) the parts are OFF and a move FAILED', async () => {
    const world = createCurrentPersonalWorldController({ isCurrent: () => true, transport: { read: async () => ({ kind: 'READ', world: WORLD }) as never } });
    await expect(world.topicParts(T1)).resolves.toEqual({ kind: 'OFF' });
    await expect(world.moveParts([CU1], T2)).resolves.toBe('FAILED');
  });
});

describe('amendment 4 — the PEEK\'s split and move', () => {
  const copy = knowledgeCorrectionsCopy('ar');
  const open = async (world: ReturnType<typeof controller>['world'], applied = jest.fn()) => {
    world.refresh(); await settle();
    const screen = await render(<TopicCorrectionActs world={world} threadId={T1} language="ar" testID="acts" onApplied={applied} />);
    return { screen, applied };
  };

  it('flag off: the corrections are OFF, so the PEEK draws none of them; the PEEK reads no part until an act is chosen', async () => {
    const off = controller([], { notes: { kind: 'OFF' } });
    const seen: boolean[] = [];
    function Probe() { seen.push(useKnowledgeCorrections(off.world).on); return null; }
    await render(<Probe />); await settle();
    expect(seen.at(-1)).toBe(false);
    // The one mount: LivingAnalysisMap draws TopicCorrectionActs only when the server says the corrections exist.
    const map = readFileSync(join(__dirname, '../composition/LivingAnalysisMap.tsx'), 'utf8');
    expect(map.match(/<TopicCorrectionActs /gu)?.length).toBe(1);
    expect(map).toMatch(/\{corrections\.on \? \(\s*<View style=\{peekStyles\.inset\} pointerEvents="box-none">\s*<TopicCorrectionActs /u);
    const on = controller([]);
    const { screen } = await open(on.world);
    expect(screen.getByTestId('acts:split')).toBeTruthy();
    expect(screen.getByTestId('acts:move')).toBeTruthy();
    expect(on.partsRead).not.toHaveBeenCalled();
  });

  it('split WITHOUT a name: choose parts (one stays behind), confirm; no undo is promised; the act carries no name', async () => {
    const { world, sent } = controller([]);
    const { screen, applied } = await open(world);
    await fireEvent.press(screen.getByTestId('acts:split')); await settle();
    expect(screen.getByTestId('acts:choose-parts').props.children).toBe(copy.chooseParts);
    expect(screen.getByTestId(`acts:part:${CU2}`).props.accessibilityLabel).toBe('نص تاني…');
    expect(screen.queryByTestId('acts:confirm')).toBeNull();
    await fireEvent.press(screen.getByTestId(`acts:part:${CU1}`));
    await fireEvent.press(screen.getByTestId(`acts:part:${CU2}`));
    expect(screen.getByTestId(`acts:part:${CU1}`).props.accessibilityState).toEqual({ selected: true });
    expect(screen.getByTestId('acts:explanation').props.children).toBe(copy.splitConfirm);
    // Every part chosen: nothing would stay behind, so it cannot be confirmed.
    await fireEvent.press(screen.getByTestId(`acts:part:${CU3}`));
    expect(screen.queryByTestId('acts:confirm')).toBeNull();
    await fireEvent.press(screen.getByTestId(`acts:part:${CU3}`));
    await fireEvent.press(screen.getByTestId('acts:confirm')); await settle();
    expect(sent.map((s) => [s.threadId, s.act])).toEqual([[T1, { kind: 'SPLIT', subjects: [{ cuId: CU1 }, { cuId: CU2 }], name: null }]]);
    expect(applied).toHaveBeenCalledTimes(1);
  });

  it('split WITH a name: the person\'s words, spaces folded', async () => {
    const { world, sent } = controller([]);
    const { screen } = await open(world);
    await fireEvent.press(screen.getByTestId('acts:split')); await settle();
    await fireEvent.press(screen.getByTestId(`acts:part:${CU3}`));
    await fireEvent.changeText(screen.getByTestId('acts:split-name'), '  شغل   البيت ');
    await fireEvent.press(screen.getByTestId('acts:confirm')); await settle();
    expect(sent.map((s) => s.act)).toEqual([{ kind: 'SPLIT', subjects: [{ cuId: CU3 }], name: 'شغل البيت' }]);
  });

  it('move: choose parts, then one of the person\'s other topics; the confirmation names it and promises no undo', async () => {
    const { world, sent } = controller([]);
    const { screen, applied } = await open(world);
    await fireEvent.press(screen.getByTestId('acts:move')); await settle();
    expect(screen.queryByTestId(`acts:to:${T1}`)).toBeNull();
    await fireEvent.press(screen.getByTestId(`acts:part:${CU1}`));
    expect(screen.queryByTestId('acts:confirm')).toBeNull();
    await fireEvent.press(screen.getByTestId(`acts:to:${T2}`));
    expect(screen.getByTestId('acts:explanation').props.children).toBe(copy.moveConfirm('البيت'));
    await fireEvent.press(screen.getByTestId('acts:confirm')); await settle();
    expect(sent.map((s) => [s.route, s.subjects, s.toThreadId])).toEqual([['move', [{ cuId: CU1 }], T2]]);
    expect(applied).toHaveBeenCalledTimes(1);
  });

  it('a stale answer has its own words, nothing is applied, and the parts are read again (a part gone is no longer chosen)', async () => {
    const after: TopicPartsOutcome = { kind: 'READ', parts: [{ cuId: CU1, text: 'نص أول', clipped: false }, { cuId: CU3, text: 'نص تالت', clipped: false }] };
    const { world, partsRead } = controller([{ kind: 'NOT_NOW', outcome: 'STALE' }], { parts: [PARTS, after] });
    const { screen, applied } = await open(world);
    await fireEvent.press(screen.getByTestId('acts:split')); await settle();
    await fireEvent.press(screen.getByTestId(`acts:part:${CU1}`));
    await fireEvent.press(screen.getByTestId(`acts:part:${CU2}`));
    await fireEvent.press(screen.getByTestId('acts:confirm')); await settle();
    expect(screen.getByTestId('acts:refused').props.children).toBe(copy.stale);
    expect(copy.stale).not.toBe(copy.notNow);
    expect(applied).not.toHaveBeenCalled();
    expect(partsRead).toHaveBeenCalledTimes(2);
    expect(screen.queryByTestId(`acts:part:${CU2}`)).toBeNull();
    expect(screen.getByTestId(`acts:part:${CU1}`).props.accessibilityState).toEqual({ selected: true });
  });

  it('a merge answered stale says the stale words too (not the generic «not now»)', async () => {
    const { world } = controller([{ kind: 'NOT_NOW', outcome: 'STALE' }]);
    const { screen } = await open(world);
    await fireEvent.press(screen.getByTestId('acts:same-as'));
    await fireEvent.press(screen.getByTestId(`acts:into:${T2}`));
    await fireEvent.press(screen.getByTestId('acts:confirm')); await settle();
    expect(screen.getByTestId('acts:refused').props.children).toBe(copy.stale);
  });

  it('too few parts (a split needs one to stay behind) or the parts not readable: said, nothing sent', async () => {
    const { world, sent } = controller([], { parts: [{ kind: 'READ', parts: [{ cuId: CU1, text: 'نص', clipped: false }] }, { kind: 'UNAVAILABLE', detail: '503' }] });
    const { screen } = await open(world);
    await fireEvent.press(screen.getByTestId('acts:split')); await settle();
    expect(screen.getByTestId('acts:refused').props.children).toBe(copy.notNow);
    await fireEvent.press(screen.getByTestId('acts:cancel'));
    await fireEvent.press(screen.getByTestId('acts:move')); await settle();
    expect(screen.getByTestId('acts:refused').props.children).toBe(copy.failed);
    await fireEvent.press(screen.getByTestId('acts:retry')); await settle();
    expect(screen.getByTestId('acts:choose-parts')).toBeTruthy();
    expect(sent).toEqual([]);
  });
});

describe('amendment 4 — the copy (PROVISIONAL)', () => {
  it('«you can undo this» only where the operation can be reinstated (not-a-topic, merge); never on split or move', () => {
    for (const language of ['ar', 'en'] as const) {
      const words = knowledgeCorrectionsCopy(language);
      const undo = language === 'ar' ? 'يمكنك التراجع' : 'You can undo this';
      expect(words.notATopicConfirm).toContain(undo);
      expect(words.sameAsConfirm('x')).toContain(undo);
      for (const text of [words.splitConfirm, words.moveConfirm('x'), words.stale, words.split, words.move]) expect(text).not.toContain(undo);
    }
  });

  it('the amendment 4 rows are new PROVISIONAL rows, in both languages', () => {
    expect(KNOWLEDGE_CORRECTIONS_COPY_GATE.newInAmendment4).toEqual(['split', 'move', 'chooseParts', 'splitName', 'splitConfirm', 'moveChoose', 'moveConfirm', 'stale']);
    for (const row of KNOWLEDGE_CORRECTIONS_COPY_GATE.newInAmendment4) expect(KNOWLEDGE_CORRECTIONS_COPY_GATE.proposed).toContain(row);
    expect(KNOWLEDGE_CORRECTIONS_COPY_GATE.proposed).toHaveLength(23);
    expect(KNOWLEDGE_CORRECTIONS_COPY_GATE.arabicApproved).toEqual([]);
  });
});
