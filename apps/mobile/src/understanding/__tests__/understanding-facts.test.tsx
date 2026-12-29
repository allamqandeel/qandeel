/**
 * Protection & Memory Control, part 6 (0321) — «ما يتذكره أنديل»: the facts ANDEEL keeps and the reader's correction of one. The controller is the
 * REAL controller over a scripted transport; the client is the REAL client over a scripted fetch.
 */
import { act, fireEvent, render } from '@testing-library/react-native';

import { AppearanceProvider, createAppearanceAuthority, createEphemeralAppearancePreferenceStore } from '../../appearance';
import { UnderstandingApiClient, type UnderstandingFactCorrectionOutcome, type UnderstandingFactsOutcome } from '../../runtime-entry';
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
  const held = { facts, reads: 0 };
  const never = async () => { throw new Error('not used'); };
  const transport = {
    readItems: async () => ({ kind: 'READ', items: [] }), readItem: never, openDiscussion: never, closeDiscussion: never, disagree: never, resolveDisagreement: never,
    readFacts: async () => { held.reads += 1; return held.facts; },
    correctFact: async (ref: string, commandId: string, text: string) => { sent.push({ ref, commandId, text }); return (await answers.shift()) ?? { kind: 'FAILED' }; },
  } as unknown as UnderstandingTransport;
  let n = 0;
  const controller = createUnderstandingController({ transport, isCurrent: () => true, newCommandId: () => `command-${++n}` });
  return { sent, answers, held, controller };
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

  it('after a correction facts that cannot be read again are not shown as they were', async () => {
    const w = world(); const view = await shown(w); w.answers.push({ kind: 'CORRECTED' }); w.held.facts = { kind: 'UNAVAILABLE' };
    await press(view, `${T}-${A.ref}-correct`); await write(view, 'أ ب'); await press(view, `${T}-confirm`); expect(view.queryByText(A.text)).toBeNull();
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
    expect(await client(200, { facts: [A] }).api.readFacts()).toEqual({ kind: 'READ', facts: [A] });
    for (const body of [{}, { facts: [{ ...A, id: 'x' }] }, { facts: [A, A] }, { facts: [{ ref: 'short', text: 'x' }] }, { facts: [{ ref: A.ref, text: ' ' }] }]) expect(await client(200, body).api.readFacts()).toEqual({ kind: 'UNAVAILABLE' });
    expect(await client(503, {}).api.readFacts()).toEqual({ kind: 'UNAVAILABLE' });
  });
  it('sends the command and the words, and nothing else; only the server\'s own answer is a success', async () => {
    const c = client(200, { corrected: true }); expect(await c.api.correctFact(A.ref, COMMAND, 'x')).toEqual({ kind: 'CORRECTED' });
    expect(c.calls).toEqual([{ url: `https://x.test/understanding/facts/${A.ref}/correction`, init: expect.objectContaining({ method: 'POST', body: JSON.stringify({ commandId: COMMAND, text: 'x' }) }) }]);
    expect(await client(409, {}).api.correctFact(A.ref, COMMAND, 'x')).toEqual({ kind: 'CHANGED' });
    for (const [status, body] of [[200, {}], [200, { corrected: false }], [400, {}], [503, {}]] as const) expect(await client(status, body).api.correctFact(A.ref, COMMAND, 'x')).toEqual({ kind: 'FAILED' });
  });
});
