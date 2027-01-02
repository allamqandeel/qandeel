/**
 * Protection & Memory Control, part 6 (0321) — «ما يتذكره أنديل»: the facts ANDEEL keeps and the reader's correction of one. The controller is the
 * REAL controller over a scripted transport; the client is the REAL client over a scripted fetch.
 */
import { act, fireEvent, render } from '@testing-library/react-native';

import { AppearanceProvider, createAppearanceAuthority, createEphemeralAppearancePreferenceStore } from '../../appearance';
import { UnderstandingApiClient, type UnderstandingFactCorrectionOutcome, type UnderstandingFactsOutcome, type UnderstandingStoppedActOutcome, type UnderstandingStoppedOutcome } from '../../runtime-entry';
import { UnderstandingSurface, createUnderstandingController, understandingCopy, type UnderstandingTransport } from '..';

jest.mock('react-native/Libraries/ReactNative/RendererProxy', () => ({
  ...jest.requireActual<object>('react-native/Libraries/ReactNative/RendererProxy'),
  findNodeHandle: (node: unknown) => (node === null || node === undefined ? null : 4242),
}));

const A = { ref: 'A'.repeat(22), text: 'تعمل في مستشفى.' };
const B = { ref: 'B'.repeat(22), text: 'تحب المشي صباحًا.' };
const A2 = { ref: 'C'.repeat(22), text: 'تعمل في مدرسة.' };
const T = 'andeel-understanding-fact';
const flush = () => act(async () => { for (let i = 0; i < 4; i += 1) await new Promise((resolve) => setImmediate(resolve)); });

function world(facts: UnderstandingFactsOutcome = { kind: 'READ', facts: [A, B] }) {
  const sent: { ref: string; commandId: string; text: string }[] = [];
  const answers: (UnderstandingFactCorrectionOutcome | Promise<UnderstandingFactCorrectionOutcome>)[] = [];
  const held = { facts, reads: 0, asked: [] as (string | undefined)[], pages: [] as UnderstandingFactsOutcome[], stopped: { kind: 'READ', stopped: [] } as UnderstandingStoppedOutcome, stoppedReads: 0 };
  const settled: { ref: string; commandId: string; act: string }[] = [];
  const settlements: (UnderstandingStoppedActOutcome | Promise<UnderstandingStoppedActOutcome>)[] = [];
  const never = async () => { throw new Error('not used'); };
  const transport = {
    readItems: async () => ({ kind: 'READ', items: [] }), readItem: never, openDiscussion: never, closeDiscussion: never, disagree: never, resolveDisagreement: never,
    readFacts: async (before?: string) => { held.reads += 1; held.asked.push(before); return held.pages.length > 0 ? held.pages[Number(before ?? 0)]! : held.facts; },
    correctFact: async (ref: string, commandId: string, text: string) => { sent.push({ ref, commandId, text }); return (await answers.shift()) ?? { kind: 'FAILED' }; },
    readStopped: async () => { held.stoppedReads += 1; return held.stopped; },
    settleStopped: async (ref: string, commandId: string, what: string) => { settled.push({ ref, commandId, act: what }); return (await settlements.shift()) ?? { kind: 'FAILED' }; },
  } as unknown as UnderstandingTransport;
  let n = 0;
  const controller = createUnderstandingController({ transport, isCurrent: () => true, newCommandId: () => `command-${++n}` });
  return { sent, answers, held, settled, settlements, controller };
}
async function shown(w: ReturnType<typeof world>, language: 'ar' | 'en' = 'ar') {
  const appearance = createAppearanceAuthority({
    store: createEphemeralAppearancePreferenceStore({}), system: { current: () => 'DARK', subscribe: () => () => undefined }, native: { apply: () => undefined },
  });
  const view = await render(
    <AppearanceProvider authority={appearance}>
      <UnderstandingSurface controller={w.controller} language={language} insets={{ top: 0, right: 0, bottom: 0, left: 0 }} onBack={() => undefined} onTalk={() => undefined} />
    </AppearanceProvider>,
  );
  await flush();
  return view;
}
type View = Awaited<ReturnType<typeof shown>>;
const press = async (view: View, id: string) => { await fireEvent.press(view.getByTestId(id)); await flush(); };
const write = async (view: View, text: string) => { await fireEvent.changeText(view.getByTestId(`${T}-field`), text); };

describe('what ANDEEL remembers', () => {
  it('shows each fact in its words with the approved words around it, and no act of forgetting', async () => {
    const view = await shown(world());
    for (const text of ['ما يتذكره أنديل', A.text, B.text]) expect(view.getByText(text)).toBeTruthy();
    expect(view.getAllByText('تصحيح')).toHaveLength(2);
    expect(understandingCopy('ar').facts).toEqual({ title: 'ما يتذكره أنديل', correct: 'تصحيح', field: 'اكتب المعلومة الصحيحة', confirm: 'تأكيد', saved: 'تم حفظ التصحيح.',
      changed: 'تغيرت هذه المعلومة للتو. راجعها مرة أخرى.', failed: 'لم يُحفظ التصحيح. حاول مرة أخرى.', empty: 'لا توجد معلومات محفوظة لعرضها.' });
    expect(understandingCopy('en').facts).toEqual({ title: 'What ANDEEL remembers', correct: 'Correct', field: 'Enter the correct information', confirm: 'Confirm', saved: 'Correction saved.',
      changed: 'This information has changed. Please review it again.', failed: "Couldn't save the correction. Please try again.", empty: 'No saved information to display.' });
    expect(view.queryByText(/نسيان|حذف/u)).toBeNull();
  });

  it('is empty honestly, and says when it could not be read', async () => {
    const none = await shown(world({ kind: 'READ', facts: [] })); expect(none.getByText('لا توجد معلومات محفوظة لعرضها.')).toBeTruthy(); await none.unmount();
    const w = world({ kind: 'UNAVAILABLE' }); const view = await shown(w); expect(view.queryByText('لا توجد معلومات محفوظة لعرضها.')).toBeNull();
    w.held.facts = { kind: 'READ', facts: [A] }; await press(view, 'andeel-understanding-facts-retry'); expect(view.getByText(A.text)).toBeTruthy();
  });

  it('corrects one fact: nothing is saved in words before the server has saved it, then the list is read again', async () => {
    const w = world(); const view = await shown(w); let answer = (_: UnderstandingFactCorrectionOutcome) => undefined as void;
    w.answers.push(new Promise((resolve) => { answer = resolve; }));
    await press(view, `${T}-${A.ref}-correct`);
    await press(view, `${T}-confirm`); expect(w.sent).toEqual([]); // the same words are no correction
    await write(view, '  تعمل في  مدرسة. '); await press(view, `${T}-confirm`); await press(view, `${T}-confirm`);
    expect(w.sent).toEqual([{ ref: A.ref, commandId: 'command-1', text: 'تعمل في مدرسة.' }]);
    expect(view.queryByText('تم حفظ التصحيح.')).toBeNull();
    w.held.facts = { kind: 'READ', facts: [A2, B] }; await act(async () => { answer({ kind: 'CORRECTED' }); }); await flush();
    expect(view.getByText('تم حفظ التصحيح.')).toBeTruthy(); expect(view.getByText(A2.text)).toBeTruthy(); expect(view.queryByText(A.text)).toBeNull(); expect(view.queryByTestId(`${T}-field`)).toBeNull();
  });

  it('a failure keeps what was written, and trying again is the same command; other words are another', async () => {
    const w = world(); const view = await shown(w); await press(view, `${T}-${A.ref}-correct`); await write(view, 'أ ب'); await press(view, `${T}-confirm`);
    expect(view.getByText('لم يُحفظ التصحيح. حاول مرة أخرى.')).toBeTruthy(); expect(view.getByTestId(`${T}-field`).props.value).toBe('أ ب');
    await press(view, `${T}-confirm`); await write(view, 'أ ج'); await press(view, `${T}-confirm`);
    expect(w.sent.map((s) => s.commandId)).toEqual(['command-1', 'command-1', 'command-2']);
    await press(view, `${T}-cancel`); expect(view.queryByText('لم يُحفظ التصحيح. حاول مرة أخرى.')).toBeNull(); expect(view.getByText(A.text)).toBeTruthy();
  });

  it('a fact that changed meanwhile is shown again as it is now, and nothing is said to be saved', async () => {
    const w = world(); const view = await shown(w); w.answers.push({ kind: 'CHANGED' }); await press(view, `${T}-${A.ref}-correct`); await write(view, 'أ ب');
    w.held.facts = { kind: 'READ', facts: [A2] }; await press(view, `${T}-confirm`);
    expect(view.getByText('تغيرت هذه المعلومة للتو. راجعها مرة أخرى.')).toBeTruthy(); expect(view.getByText(A2.text)).toBeTruthy(); expect(view.queryByText('تم حفظ التصحيح.')).toBeNull();
  });

  it('QAN-BL-INTEL-52 (k): the older ones follow when asked for, each once; a page that did not come can be asked again; a correction keeps what was opened', async () => {
    const C = { ref: 'D'.repeat(22), text: 'يسكن في الإسكندرية.' };
    const w = world(); w.held.pages = [{ kind: 'READ', facts: [A, B], next: '1' }, { kind: 'UNAVAILABLE' }];
    const view = await shown(w); expect(view.queryByText(C.text)).toBeNull(); expect(view.getByText('المزيد')).toBeTruthy();
    await press(view, 'andeel-understanding-facts-more'); expect(view.getByText(A.text)).toBeTruthy(); expect(view.queryByText('المزيد')).toBeNull();
    w.held.pages[1] = { kind: 'READ', facts: [B, C], next: null };
    await press(view, 'andeel-understanding-facts-more');
    expect([view.getAllByText(B.text).length, view.getAllByText(C.text).length, view.queryByTestId('andeel-understanding-facts-more')]).toEqual([1, 1, null]);
    await press(view, `${T}-${C.ref}-correct`); await write(view, 'يسكن في القاهرة.'); w.answers.push({ kind: 'CORRECTED' });
    w.held.pages = [{ kind: 'READ', facts: [A2, A], next: '1' }, { kind: 'READ', facts: [B], next: null }]; await press(view, `${T}-confirm`);
    expect([A2, A, B].map((fact) => view.getAllByText(fact.text).length)).toEqual([1, 1, 1]); expect(view.queryByText(C.text)).toBeNull();
  });

  it('after a correction facts that cannot be read again are not shown as they were', async () => {
    const w = world(); const view = await shown(w); w.answers.push({ kind: 'CORRECTED' }); w.held.facts = { kind: 'UNAVAILABLE' };
    await press(view, `${T}-${A.ref}-correct`); await write(view, 'أ ب'); await press(view, `${T}-confirm`); expect(view.queryByText(A.text)).toBeNull();
  });
});

/** R3 WP7 (0343): what ANDEEL does not rely on and has not erased. */
describe('what ANDEEL is not relying on', () => {
  const S = { ref: 'S'.repeat(22), facts: ['يحب الكشري.'], asked: null };
  const W = { ref: 'W'.repeat(22), facts: [], asked: 'انسى موضوع السفر' };
  const P = 'andeel-understanding-stopped';
  const held = (...stopped: (typeof S | typeof W)[]) => { const w = world(); w.held.stopped = { kind: 'READ', stopped }; return w; };

  it('is absent while there is nothing in it, and what could not be read is said', async () => {
    const none = await shown(world()); expect(none.queryByTestId(P)).toBeNull(); await none.unmount();
    const w = world(); w.held.stopped = { kind: 'UNAVAILABLE' }; const view = await shown(w); expect(view.getByTestId(`${P}-unavailable`)).toBeTruthy();
    w.held.stopped = { kind: 'READ', stopped: [S] }; await press(view, `${P}-retry`); expect(view.getByText('يحب الكشري.')).toBeTruthy();
  });

  it('says that it is not erased, and shows the person\'s own words where no fact is known', async () => {
    const view = await shown(held(S, W)); const copy = understandingCopy('ar').stopped;
    for (const text of [copy.title, copy.note, 'يحب الكشري.', copy.asked, 'انسى موضوع السفر']) expect(view.getByText(text)).toBeTruthy();
    expect(view.queryByText(copy.erased)).toBeNull();
  });

  it('one press relies on it again', async () => {
    const w = held(S, W); const view = await shown(w); w.settlements.push({ kind: 'DONE' }); w.held.stopped = { kind: 'READ', stopped: [W] };
    const reads = w.held.reads; await press(view, `${P}-${S.ref}-rely`);
    expect(w.settled).toEqual([{ ref: S.ref, commandId: 'command-1', act: 'RELY' }]); expect(view.getByText(understandingCopy('ar').stopped.relied)).toBeTruthy();
    expect(view.queryByText('يحب الكشري.')).toBeNull(); expect(w.held.reads).toBe(reads + 1);
  });

  it('never erases on the first press: it asks, and the question can be left', async () => {
    const w = held(S); const view = await shown(w); const copy = understandingCopy('ar').stopped;
    await press(view, `${P}-${S.ref}-erase`); expect(w.settled).toEqual([]); expect(view.getByText(copy.eraseQuestion)).toBeTruthy();
    await press(view, `${P}-${S.ref}-erase-cancel`); expect(w.settled).toEqual([]); expect(view.queryByText(copy.eraseQuestion)).toBeNull();
    let answer = (_: UnderstandingStoppedActOutcome) => undefined as void; w.settlements.push(new Promise((resolve) => { answer = resolve; }));
    await press(view, `${P}-${S.ref}-erase`); await press(view, `${P}-${S.ref}-erase-confirm`); await press(view, `${P}-${S.ref}-erase-confirm`);
    expect(w.settled).toEqual([{ ref: S.ref, commandId: 'command-1', act: 'ERASE' }]); expect(view.queryByText(copy.erased)).toBeNull();
    w.held.stopped = { kind: 'READ', stopped: [] }; answer({ kind: 'DONE' }); await flush(); expect(view.getByText(copy.erased)).toBeTruthy();
  });

  it('a press not known to be done is not said to be; the same one sent again is the same command, another act another', async () => {
    const w = held(S); const view = await shown(w); const copy = understandingCopy('ar').stopped;
    await press(view, `${P}-${S.ref}-erase`); await press(view, `${P}-${S.ref}-erase-confirm`); expect(view.getByText(copy.failed)).toBeTruthy(); expect(view.getByText('يحب الكشري.')).toBeTruthy();
    await press(view, `${P}-${S.ref}-erase-confirm`); await press(view, `${P}-${S.ref}-erase-cancel`);
    w.settlements.push({ kind: 'CHANGED' }); w.held.stopped = { kind: 'READ', stopped: [] }; await press(view, `${P}-${S.ref}-rely`);
    expect(w.settled.map((one) => [one.commandId, one.act])).toEqual([['command-1', 'ERASE'], ['command-1', 'ERASE'], ['command-2', 'RELY']]);
    expect(view.getByText(copy.changed)).toBeTruthy();
  });
});

describe('the client', () => {
  const COMMAND = '33333333-3333-4333-8333-333333333333';
  const client = (status: number, body: unknown) => {
    const calls: { url: string; init: unknown }[] = [];
    const api = new UnderstandingApiClient({ baseUrl: 'https://x.test', fetch: (async (url: string, init: unknown) => { calls.push({ url, init }); return { ok: status >= 200 && status < 300, status, json: async () => body }; }) as never });
    return { api, calls };
  };
  it('takes exactly a list of references and words', async () => {
    expect(await client(200, { facts: [A] }).api.readFacts()).toEqual({ kind: 'READ', facts: [A], next: null });
    const paged = client(200, { facts: [A], next: '2026-12-01T00:00:00.5+00:00' });
    expect(await paged.api.readFacts('2026-12-02T00:00:00+00:00')).toEqual({ kind: 'READ', facts: [A], next: '2026-12-01T00:00:00.5+00:00' });
    expect(paged.calls[0]!.url).toBe('https://x.test/understanding/facts?before=2026-12-02T00%3A00%3A00%2B00%3A00');
    expect(await client(200, { facts: [A], next: 7 }).api.readFacts()).toEqual({ kind: 'UNAVAILABLE' });
    for (const body of [{}, { facts: [{ ...A, id: 'x' }] }, { facts: [A, A] }, { facts: [{ ref: 'short', text: 'x' }] }, { facts: [{ ref: A.ref, text: ' ' }] }]) expect(await client(200, body).api.readFacts()).toEqual({ kind: 'UNAVAILABLE' });
    expect(await client(503, {}).api.readFacts()).toEqual({ kind: 'UNAVAILABLE' });
  });
  it('0343: takes exactly what is not relied on, and sends a press as its command and nothing else', async () => {
    const one = { ref: A.ref, facts: ['x'], asked: null }; const other = { ref: B.ref, facts: [], asked: 'y' };
    expect(await client(200, { stopped: [one, other] }).api.readStopped()).toEqual({ kind: 'READ', stopped: [one, other] });
    for (const body of [{}, { stopped: [{ ...one, id: 'x' }] }, { stopped: [one, one] }, { stopped: [{ ...one, asked: 'y' }] }, { stopped: [{ ...other, asked: null }] }]) expect(await client(200, body).api.readStopped()).toEqual({ kind: 'UNAVAILABLE' });
    for (const [what, path] of [['RELY', 'reliance'], ['ERASE', 'erasure']] as const) {
      const c = client(200, { done: true }); expect(await c.api.settleStopped(A.ref, COMMAND, what)).toEqual({ kind: 'DONE' });
      expect(c.calls).toEqual([{ url: `https://x.test/understanding/facts/stopped/${A.ref}/${path}`, init: expect.objectContaining({ method: 'POST', body: JSON.stringify({ commandId: COMMAND }) }) }]);
    }
    expect(await client(409, {}).api.settleStopped(A.ref, COMMAND, 'ERASE')).toEqual({ kind: 'CHANGED' });
    for (const [status, body] of [[200, {}], [200, { done: false }], [400, {}], [503, {}]] as const) expect(await client(status, body).api.settleStopped(A.ref, COMMAND, 'ERASE')).toEqual({ kind: 'FAILED' });
  });
  it('sends the command and the words, and nothing else; only the server\'s own answer is a success', async () => {
    const c = client(200, { corrected: true }); expect(await c.api.correctFact(A.ref, COMMAND, 'x')).toEqual({ kind: 'CORRECTED' });
    expect(c.calls).toEqual([{ url: `https://x.test/understanding/facts/${A.ref}/correction`, init: expect.objectContaining({ method: 'POST', body: JSON.stringify({ commandId: COMMAND, text: 'x' }) }) }]);
    expect(await client(409, {}).api.correctFact(A.ref, COMMAND, 'x')).toEqual({ kind: 'CHANGED' });
    for (const [status, body] of [[200, {}], [200, { corrected: false }], [400, {}], [503, {}]] as const) expect(await client(status, body).api.correctFact(A.ref, COMMAND, 'x')).toEqual({ kind: 'FAILED' });
  });
});
