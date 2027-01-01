/**
 * R3 WP2 (AM-07) — the person's words from other conversations under a Reading, and what is not clear yet under its topic:
 * exactly what the server gives, for the sheet that is open; a failure is said; the knowledge moving on is read again.
 */
import { act, cleanup, fireEvent, render } from '@testing-library/react-native';

import type { CurrentPersonalWorldController } from '../../conversation';
import { OpenMatters, ReadingWords, ReplayFromHereContext } from '../composition/KnowledgeWords';

const word = (sp: number, said: string, here: boolean) => ({ sessionId: here ? 's1' : 's2', sp, said, at: '2026-12-01T10:00:00Z', here });
function knowledgeAt(first: number) {
  let revision = first; const listeners = new Set<() => void>();
  return { onKnowledgeAdvanced: (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; }, knowledgeRevision: () => revision, to: (n: number) => { revision = n; for (const l of [...listeners]) l(); } };
}
const worldOf = (given: Partial<CurrentPersonalWorldController>) => given as CurrentPersonalWorldController;
afterEach(async () => { await cleanup(); });

it('under a Reading: only the words said elsewhere, quoted; asked from the moment that is viewed', async () => {
  const readingWords = jest.fn(async () => ({ kind: 'READ' as const, rows: [word(2, ' أنا تعبت من الشغل ', false), word(9, 'هنا', true)] }));
  const view = await render(<ReadingWords world={worldOf({ readingWords })} sessionId="s1" tc={9} readingId="r1" language="ar" knowledge={knowledgeAt(1)} elsewhere testID="w" />);
  await act(async () => undefined);
  expect(readingWords.mock.calls).toEqual([['s1', 9, 'r1']]);
  expect(view.getByTestId('w:s2:2').props.children).toBe('«أنا تعبت من الشغل»');
  expect(view.queryByTestId('w:s1:9')).toBeNull();
});

it('under a topic: its own open matters alone, read again when the knowledge moved on, and gone when it is settled', async () => {
  let rows = [{ id: 'm1', content: 'لم يقرر بعد', threadIds: ['t1'] }, { id: 'm2', content: 'أمر آخر', threadIds: ['t2'] }];
  const openMatters = jest.fn(async () => ({ kind: 'READ' as const, rows }));
  const knowledge = knowledgeAt(1);
  const view = await render(<OpenMatters world={worldOf({ openMatters })} threadId="t1" language="ar" knowledge={knowledge} testID="o" />);
  await act(async () => undefined);
  expect(view.getByTestId('o:m1')).toBeTruthy();
  expect(view.queryByTestId('o:m2')).toBeNull();
  rows = [];
  await act(async () => { knowledge.to(2); });
  expect(openMatters).toHaveBeenCalledTimes(2);
  expect(view.queryByTestId('o')).toBeNull();
});

it('nothing visible says nothing; a read that failed offers the approved retry', async () => {
  let fails = true;
  const openMatters = jest.fn(async () => (fails ? { kind: 'UNAVAILABLE' as const, detail: 'x' } : { kind: 'READ' as const, rows: [] }));
  const view = await render(<OpenMatters world={worldOf({ openMatters })} threadId="t1" language="en" knowledge={knowledgeAt(1)} testID="o" />);
  await act(async () => undefined);
  fails = false;
  await act(async () => { fireEvent.press(view.getByTestId('o:retry')); });
  expect(view.queryByTestId('o')).toBeNull();
});

// R3 WP6: from the words a Reading rests on to that place in Replay.
it('each place leads to Replay there: this conversation once, without repeating its words; another by its own words; a declined switch is said', async () => {
  const readingWords = jest.fn(async () => ({ kind: 'READ' as const, rows: [word(2, 'كلام سابق', false), word(9, 'هنا', true), word(12, 'هنا أيضًا', true)] }));
  const open = jest.fn(async (at: { readonly sessionId: string }) => (at.sessionId === 's2' ? 'BUSY' as const : 'SWITCHED' as const));
  const view = await render(
    <ReplayFromHereContext.Provider value={open}>
      <ReadingWords world={worldOf({ readingWords })} sessionId="s1" tc={12} readingId="r1" language="ar" knowledge={knowledgeAt(1)} elsewhere testID="w" />
    </ReplayFromHereContext.Provider>,
  );
  await act(async () => undefined);
  expect(view.queryByTestId('w:s1:9')).toBeNull();
  expect(view.queryByTestId('w:s1:12:replay')).toBeNull();
  await act(async () => { fireEvent.press(view.getByTestId('w:s1:9:replay')); });
  expect(open).toHaveBeenLastCalledWith(expect.objectContaining({ sessionId: 's1', sp: 9 }));
  expect(view.queryByTestId('w:s1:9:replay:busy')).toBeNull();
  await act(async () => { fireEvent.press(view.getByTestId('w:s2:2:replay')); });
  expect(open).toHaveBeenLastCalledWith(expect.objectContaining({ sessionId: 's2', sp: 2 }));
  expect(view.getByTestId('w:s2:2:replay:busy')).toBeTruthy();
});

it('without a Replay to open, no way to it is offered', async () => {
  const readingWords = jest.fn(async () => ({ kind: 'READ' as const, rows: [word(9, 'هنا', true)] }));
  const view = await render(<ReadingWords world={worldOf({ readingWords })} sessionId="s1" tc={9} readingId="r1" language="ar" knowledge={knowledgeAt(1)} elsewhere testID="w" />);
  await act(async () => undefined);
  expect(view.queryByTestId('w:s1:9:replay')).toBeNull();
  expect(view.queryByTestId('w')).toBeNull();
});
