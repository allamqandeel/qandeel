/**
 * RECOVERY-01 Task 9 — a private draft holding words a reply of QANDEEL's suggested. The words are shown to review and
 * edit; nothing is saved until the reader edits or saves (no autosave of words they did not write), and leaving
 * untouched discards them. Nothing is ever published from here.
 */
import type { PublicAuthoringAnswer, PublicTopicSaveResult } from '../../runtime-entry';
import { createManualForegroundSignal } from '../../runtime-entry';
import { PUBLIC_COMPOSE_AUTOSAVE_MS, createPublicComposeController, type PublicComposeTransport } from '../public-compose-controller';

const id = (n: number) => `00000000-0000-4000-8000-${n.toString().padStart(12, '0')}`;
const yes = <T,>(value: T): PublicAuthoringAnswer<T> => ({ kind: 'ANSWER', value });
const drain = async () => { for (let i = 0; i < 10; i += 1) await Promise.resolve(); };

function rig() {
  let n = 100;
  const save = jest.fn(async () => yes<PublicTopicSaveResult>({ outcome: 'CREATED', revision: 1 }));
  const transport = {
    drafts: jest.fn(async () => yes([])), draft: jest.fn(), save, remove: jest.fn(), preview: jest.fn(), prepare: jest.fn(), discard: jest.fn(),
  } as unknown as PublicComposeTransport;
  const foreground = createManualForegroundSignal();
  const c = createPublicComposeController({ transport, isCurrent: () => true, newId: () => id(n++), foreground });
  return { c, save };
}

beforeEach(() => { jest.useFakeTimers(); });
afterEach(() => { jest.useRealTimers(); });

describe('RECOVERY-01 Task 9 — the suggested draft', () => {
  it('shows the suggested words in a new draft and saves nothing by itself', async () => {
    const { c, save } = rig();
    c.open();
    await drain();
    c.newDraftWith({ title: 'عن البدايات', text: 'نص مقترح' });
    expect(c.getState()).toMatchObject({ screen: 'EDIT', draft: { revision: 0, title: 'عن البدايات', text: 'نص مقترح', dirty: false, state: 'EDITING' } });
    jest.advanceTimersByTime(PUBLIC_COMPOSE_AUTOSAVE_MS * 3);
    await drain();
    expect(save).not.toHaveBeenCalled();
    // Leaving untouched keeps nothing.
    c.back();
    await drain();
    expect(save).not.toHaveBeenCalled();
  });

  it('the reader editing it, or saving it, is what keeps it — as a private draft', async () => {
    const { c, save } = rig();
    c.open();
    await drain();
    c.newDraftWith({ title: 'عن البدايات', text: 'نص مقترح' });
    c.setText('نص مقترح، بكلماتي');
    jest.advanceTimersByTime(PUBLIC_COMPOSE_AUTOSAVE_MS);
    await drain();
    expect(save).toHaveBeenCalledTimes(1);
    expect(save).toHaveBeenCalledWith(id(100), 0, 'عن البدايات', 'نص مقترح، بكلماتي', null);
  });
});
