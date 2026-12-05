/**
 * CROSS-TOPIC-KNOWLEDGE-LINKS-01 CP-2 — the temporal v2 delivery on the client (amendment C-2.5; record §7 item 11):
 * the v2 snapshot at the trust boundary, its transport, and THE one knowledge predicate.
 */
import { decodeSessionTemporalSnapshotV2, knowledgeAhead, TemporalApiClient, TemporalTransportError, type FetchLike } from '../../temporal';

const v1 = (overrides: Record<string, unknown> = {}) => ({ sessionId: 'session-1', liveHead: 12, liveFocus: { kind: 'NONE' }, liveFocusAtSp: null, ...overrides });
const v2 = (overrides: Record<string, unknown> = {}) => ({ ...v1(), worldVersion: 7, ...overrides });

function client(body: unknown, status = 200) {
  const urls: string[] = [];
  const seam: FetchLike = async (url) => {
    urls.push(url);
    return { ok: status >= 200 && status < 300, status, json: async () => body };
  };
  return { urls, api: new TemporalApiClient({ baseUrl: 'https://api.example/v1', accessToken: 'token-abc', fetch: seam }) };
}

describe('the v2 snapshot at the trust boundary', () => {
  it('is exactly v1 plus a safe-integer worldVersion >= 0', () => {
    expect(decodeSessionTemporalSnapshotV2(v2())).toEqual({ ok: true, value: v2() });
    expect(decodeSessionTemporalSnapshotV2(v2({ worldVersion: 0 }))).toEqual({ ok: true, value: v2({ worldVersion: 0 }) });
    expect(decodeSessionTemporalSnapshotV2(v2({ liveHead: null, worldVersion: 3 }))).toEqual({ ok: true, value: v2({ liveHead: null, worldVersion: 3 }) });
  });

  it('refuses a v1 body (no version is ever invented), an extra key, and a version that is not a safe integer >= 0', () => {
    expect(decodeSessionTemporalSnapshotV2(v1())).toMatchObject({ ok: false, reason: 'MALFORMED_SHAPE' });
    expect(decodeSessionTemporalSnapshotV2(v2({ sameSpEventSequence: 1 }))).toMatchObject({ ok: false, reason: 'MALFORMED_SHAPE' });
    for (const worldVersion of [-1, 1.5, '7', null, Number.MAX_SAFE_INTEGER + 1]) {
      expect(decodeSessionTemporalSnapshotV2(v2({ worldVersion }))).toMatchObject({ ok: false, reason: 'INVALID_WORLD_VERSION' });
    }
  });

  it('keeps every v1 rule (an LF beyond the Live Head is refused as before)', () => {
    expect(decodeSessionTemporalSnapshotV2(v2({ liveHead: 2, liveFocus: { kind: 'THREAD', threadId: 't' }, liveFocusAtSp: 3 }))).toMatchObject({ ok: false, reason: 'INVALID_LIVE_FOCUS' });
  });
});

describe('the v2 snapshot transport', () => {
  it('reads /temporal/v2 for the requested Session and fails closed on a foreign one, a v1 body and an HTTP error', async () => {
    const ok = client(v2());
    await expect(ok.api.fetchSessionTemporalStateV2('session-1')).resolves.toEqual(v2());
    expect(ok.urls).toEqual(['https://api.example/v1/conversation/sessions/session-1/temporal/v2']);
    await expect(client(v2({ sessionId: 'session-2' })).api.fetchSessionTemporalStateV2('session-1')).rejects.toBeInstanceOf(TemporalTransportError);
    await expect(client(v1()).api.fetchSessionTemporalStateV2('session-1')).rejects.toMatchObject({ failure: { kind: 'INVALID_PAYLOAD', reason: 'MALFORMED_SHAPE' } });
    await expect(client({}, 404).api.fetchSessionTemporalStateV2('session-1')).rejects.toMatchObject({ failure: { kind: 'HTTP', status: 404 } });
  });
});

describe('THE knowledge predicate', () => {
  it('is due exactly when the server revision is known and ahead of the held one (or the held one is unknown)', () => {
    expect(knowledgeAhead(3, 4)).toBe(true);
    expect(knowledgeAhead(null, 0)).toBe(true);
    // Equal or behind: the held read already has that knowledge - nothing is read again, so nothing can loop.
    expect(knowledgeAhead(4, 4)).toBe(false);
    expect(knowledgeAhead(5, 4)).toBe(false);
    // No revision delivered (a v1 server, or before the first v2 snapshot): never due.
    expect(knowledgeAhead(3, null)).toBe(false);
    expect(knowledgeAhead(null, null)).toBe(false);
  });
});
