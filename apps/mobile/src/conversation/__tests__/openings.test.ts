/** ISR-01 Stage 6B — a message ANDEEL began by itself: read whole or not at all, held once, and at its own time in the thread. */
import { displayedMessageIds } from '../../replay-entry/replay-anchors';
import { partOf } from '../../replay-entry/replay-entry-controller';
import { decodeHistoryResponse } from '../../runtime-entry/conversation/conversation-turn-api';
import { exchange, historyBody } from '../__fixtures__/conversation';
import { mergeOpenings, placeOpenings } from '../openings';

const opening = (turnId: string, createdAt: string, content = `words of ${turnId}`) => ({ turnId, content, createdAt });
const [a, b] = [exchange('a', { order: 10 }), exchange('b', { order: 40 })];
const before = opening('o-before', '2026-09-28T10:00:05.5Z');
const first = opening('o-first', '2026-09-28T10:00:20Z');
const second = opening('o-second', '2026-09-28T10:00:30+00:00');
const last = opening('o-last', '2026-09-28T10:00:50.000001+00:00');

describe('Stage 6B — what ANDEEL began, in the thread', () => {
  it('the page carries them beside its exchanges; a server without them sends none; a malformed one refuses the page', () => {
    const body = historyBody([a]) as Record<string, unknown>;
    expect(decodeHistoryResponse(body)).toEqual({ ok: true, value: { exchanges: [a], hasOlder: false } });
    expect(decodeHistoryResponse({ ...body, openings: [first] })).toEqual({ ok: true, value: { exchanges: [a], hasOlder: false, openings: [first] } });
    expect(decodeHistoryResponse({ exchanges: [], hasOlder: false, openings: [first] })).toEqual({ ok: true, value: { exchanges: [], hasOlder: false, openings: [first] } });
    for (const bad of [{ ...first, content: 1 }, { ...first, createdAt: 'then' }, null]) expect(decodeHistoryResponse({ ...body, openings: [bad] })).toEqual({ ok: false });
  });

  it('held once each, in order of time; nothing new is the same list', () => {
    const held = mergeOpenings([], [last, first]);
    expect(held.map((o) => o.turnId)).toEqual(['o-first', 'o-last']);
    expect(mergeOpenings(held, undefined)).toBe(held);
    expect(mergeOpenings(held, [second, first]).map((o) => o.turnId)).toEqual(['o-first', 'o-second', 'o-last']);
  });

  it('each stands after the last exchange that began before it; the earliest stands before them all', () => {
    const placed = placeOpenings([a, b], [before, first, second, last]);
    expect(placed.head).toEqual([before]);
    expect([...placed.after]).toEqual([[a.userTurn.id, [first, second]], [b.userTurn.id, [last]]]);
    expect(placeOpenings([], [first]).head).toEqual([first]);
  });

  it('it is a message that can be chosen for a Replay, and counted, like any other', () => {
    const all = [before, first, second, last];
    expect(displayedMessageIds([a, b], all)).toEqual(['o-before', a.userTurn.id, a.reply!.id, 'o-first', 'o-second', b.userTurn.id, b.reply!.id, 'o-last']);
    expect(displayedMessageIds([a, b])).toEqual([a.userTurn.id, a.reply!.id, b.userTurn.id, b.reply!.id]);
    expect(partOf([a, b], a.reply!.id, b.userTurn.id, all)).toMatchObject({ messageCount: 4 });
    expect(partOf([], 'o-first', 'o-first', [first])).toMatchObject({ messageCount: 1 });
  });
});
