/**
 * @jest-environment node
 */
// R3 WP2 (AM-07): the two owner reads of what is not clear yet and of the words said elsewhere.
import { requestOpenMatters, requestReadingWords } from '../conversation/knowledge-words-wire';

it('the wire: the exact owner routes; a malformed row refuses the whole answer', async () => {
  const asked: string[] = []; let body: unknown = [{ session_id: 's2', session_position: 2, said: 'a', said_at: 'x', this_conversation: false }];
  const config = { baseUrl: 'http://api', fetch: (async (url: string) => { asked.push(url); return { ok: true, status: 200, json: async () => body }; }) as never };
  expect(await requestReadingWords(config, 's1', 9, 'r1')).toMatchObject({ kind: 'READ', rows: [{ sessionId: 's2', sp: 2, said: 'a', here: false }] });
  body = [{ memory_id: 'm1', content: 'c', thread_ids: ['t1'], open_since: 'x' }];
  expect(await requestOpenMatters(config)).toMatchObject({ kind: 'READ', rows: [{ id: 'm1', threadIds: ['t1'] }] });
  body = [{ memory_id: 'm1', content: 5, thread_ids: ['t1'] }];
  expect((await requestOpenMatters(config)).kind).toBe('UNAVAILABLE');
  expect(asked).toEqual(['http://api/conversation/sessions/s1/readings/r1/words?tc=9', 'http://api/conversation/open-matters', 'http://api/conversation/open-matters']);
});
