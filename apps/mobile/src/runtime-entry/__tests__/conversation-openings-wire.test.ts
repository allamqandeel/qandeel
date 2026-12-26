/** ISR-01 Stage 6B — a message ANDEEL began by itself, on the wire: read whole or not at all. */
import { exchange, historyBody } from '../../conversation/__fixtures__/conversation';
import { decodeHistoryResponse } from '../conversation/conversation-turn-api';

const a = exchange('a', { order: 10 });
const first = { turnId: 'o-first', content: 'words of o-first', createdAt: '2026-09-28T10:00:20Z' };

describe('Stage 6B — what ANDEEL began, in a page of history', () => {
  it('the page carries them beside its exchanges; a server without them sends none; a malformed one refuses the page', () => {
    const body = historyBody([a]) as Record<string, unknown>;
    expect(decodeHistoryResponse(body)).toEqual({ ok: true, value: { exchanges: [a], hasOlder: false } });
    expect(decodeHistoryResponse({ ...body, openings: [first] })).toEqual({ ok: true, value: { exchanges: [a], hasOlder: false, openings: [first] } });
    expect(decodeHistoryResponse({ exchanges: [], hasOlder: false, openings: [first] })).toEqual({ ok: true, value: { exchanges: [], hasOlder: false, openings: [first] } });
    for (const bad of [{ ...first, content: 1 }, { ...first, createdAt: 'then' }, null]) expect(decodeHistoryResponse({ ...body, openings: [bad] })).toEqual({ ok: false });
  });
});
