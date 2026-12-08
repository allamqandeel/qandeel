/**
 * RECOVERY-01 Task 9 (ITG-T9; Task 9 record §18.5) — the S8B-06 CP3 proof world forwards the reply line's own requests to
 * the proof server's REAL reply intents controller: the reply line's client (`ReplyActionApiClient`), over the proof
 * world's fetch, reaches the loopback server for a prepared action's open and a proposed preference's confirmation, and
 * for nothing else of that surface. VALIDATION fixture guard: the proof world is outside the Product import closure.
 */
import { ReplyActionApiClient } from '../../runtime-entry';
import { createS806Cp3ProofWorld, S806CP3_PROOF_CONFIG, S806CP3_PROOF_SESSION } from '../__validation__/s806cp3-proof-world';

const TURN = 'a8060000-0000-4000-8000-0000000000b1';

describe('the S8B-06 CP3 proof world and the reply line (ITG-T9)', () => {
  const reached: Array<{ readonly url: string; readonly method: string }> = [];
  let answer: unknown = {};
  const original = globalThis.fetch;

  beforeEach(() => {
    reached.length = 0;
    answer = {};
    globalThis.fetch = (async (url: string, init?: { method?: string }) => {
      reached.push({ url: String(url), method: init?.method ?? 'GET' });
      return { ok: true, status: 200, json: async () => answer };
    }) as unknown as typeof globalThis.fetch;
  });
  afterEach(() => {
    globalThis.fetch = original;
  });

  const client = () => new ReplyActionApiClient({ baseUrl: S806CP3_PROOF_CONFIG.apiBaseUrl, fetch: createS806Cp3ProofWorld().fetch });

  it('forwards the confirmation of a proposed preference, and returns the server\'s answer as the line reads it', async () => {
    answer = { outcome: 'CONFIRMED', preferences: [{ field: 'REPLY_LENGTH', value: 'ALWAYS_BRIEF', outcome: 'SAVED' }] };
    const settled = await client().settlePreferences(TURN, 'confirm');
    expect(reached).toEqual([{ url: `http://127.0.0.1:8806/qandeel-actions/${TURN}/preferences/confirm`, method: 'POST' }]);
    expect(settled).toEqual({ kind: 'SETTLED', preferences: [{ field: 'REPLY_LENGTH', value: 'ALWAYS_BRIEF', outcome: 'SAVED' }] });
  });

  it('forwards the open of a prepared action', async () => {
    answer = { outcome: 'NOT_AVAILABLE_NOW' };
    expect(await client().open(TURN)).toEqual({ kind: 'NOT_AVAILABLE_NOW' });
    expect(reached).toEqual([{ url: `http://127.0.0.1:8806/qandeel-actions/${TURN}/open`, method: 'POST' }]);
  });

  it('answers the rest of the reply line here, never reaching the server', async () => {
    const fetch = createS806Cp3ProofWorld().fetch;
    for (const [path, method] of [
      [`/qandeel-actions/${TURN}/dismiss`, 'POST'],
      [`/qandeel-actions/${TURN}/preferences/dismiss`, 'POST'],
      [`/qandeel-actions/${TURN}/open`, 'GET'],
      ['/qandeel-actions/not-a-turn/open', 'POST'],
      ['/qandeel-actions/prepared-worlds', 'GET'],
    ] as const) {
      const response = await fetch(`${S806CP3_PROOF_CONFIG.apiBaseUrl}${path}`, { method });
      expect(response.status).toBe(404);
    }
    expect(reached).toEqual([]);
  });

  it('still forwards the history, which carries what a reply prepared', async () => {
    answer = { exchanges: [], hasOlder: false };
    const response = await createS806Cp3ProofWorld().fetch(`${S806CP3_PROOF_CONFIG.apiBaseUrl}/conversation/sessions/${S806CP3_PROOF_SESSION}/turns?limit=30`, { method: 'GET' });
    expect(response.status).toBe(200);
    expect(reached).toEqual([{ url: `http://127.0.0.1:8806/conversation/sessions/${S806CP3_PROOF_SESSION}/turns?limit=30`, method: 'GET' }]);
  });
});
