/**
 * S8B-07 CP2-A.2 CP-β.3 — the export's audio port (0206): it asks the server with the phone's own reading paces, waits
 * for every part, refuses parts that are not the presentation end to end, fetches each part natively at its start, and
 * revalidates and releases them. A fake server and a fake native fetch; no network, no timer, no file.
 */
import { createReplayExportAudio, decodeExportAudioAnswer, exportAudioPresentation, ReplayExportAudioError, type ReplayExportAudioFetch } from '../export-audio';
import type { ReplayPresentationClock } from '../../replay-cosmos';

const PKG = '0f1e2d3c-4b5a-4968-8778-a6b5c4d3e2f1';
const CMD = '11111111-2222-4333-8444-555555555555';
const A1 = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const A2 = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const BASE = 'https://media.example.test/v1';

interface Sent { readonly method: string; readonly url: string; readonly body?: string; readonly headers: Record<string, string> }
type Reply = { status: number; body?: unknown } | 'NETWORK';

function world(replies: Reply[], opts: { status?: (url: string) => Reply; authorization?: Record<string, string> | null } = {}) {
  const sent: Sent[] = [];
  const fetched: string[] = [];
  let waits = 0;
  const fetch: ReplayExportAudioFetch = async (url, init) => {
    sent.push({ method: init?.method ?? 'GET', url, body: init?.body, headers: init?.headers ?? {} });
    const reply = init?.method === 'POST' ? replies.shift() ?? 'NETWORK' : opts.status?.(url) ?? { status: 200, body: {} };
    if (reply === 'NETWORK') throw new Error('offline');
    return { ok: reply.status === 200, status: reply.status, json: async () => reply.body };
  };
  const audio = createReplayExportAudio({
    baseUrl: BASE, fetch, packageId: PKG, commandId: CMD, maxAsks: 5,
    authorization: () => (opts.authorization === undefined ? { Authorization: 'Bearer t' } : opts.authorization),
    native: { fetchAudio: async (url, headers, part) => { fetched.push(`${part} ${url} ${headers.Authorization}`); return `/folder/audio-00${part}.m4a`; } },
    presentation: { textPaceMs: [4000, 5000], durationMs: 1_391_500 },
    wait: async () => { waits += 1; },
  });
  return { audio, sent, fetched, waits: () => waits };
}
const SET = '5e7a0000-0000-4000-8000-000000000001';
const answer = (state: string, parts: unknown[], readableForMs = 3_000_000) => ({ status: 200, body: { setId: SET, state, parts, readableForMs, reason: null } });
const PREPARING = answer('PENDING', [{ durationMs: 701_376 }, { durationMs: 690_124 }]);
const READY = answer('READY', [{ artifactId: A1, durationMs: 701_376 }, { artifactId: A2, durationMs: 690_124 }]);

describe('the export audio port', () => {
  it('asks with the phone\'s paces under the caller\'s command, waits for every part, then fetches each at its start', async () => {
    const w = world([PREPARING, 'NETWORK', PREPARING, READY]);
    expect(await w.audio.prepare('/folder')).toEqual([
      { path: '/folder/audio-000.m4a', startUs: 0 },
      { path: '/folder/audio-001.m4a', startUs: 701_376_000 },
    ]);
    const posts = w.sent.filter((s) => s.method === 'POST');
    expect(posts).toHaveLength(4);
    for (const p of posts) {
      expect(p.url).toBe(`${BASE}/voice/transient/export/${PKG}/${CMD}`);
      expect(JSON.parse(p.body!)).toEqual({ textPaceMs: [4000, 5000] });
      expect(p.headers['Content-Type']).toBe('application/json');
      expect(p.url).not.toMatch(/Bearer|token/iu);
    }
    expect(w.waits()).toBe(3);
    // The bearer travels in the native fetch's header, never in its URL.
    expect(w.fetched).toEqual([`0 ${BASE}/voice/transient/${A1} Bearer t`, `1 ${BASE}/voice/transient/${A2} Bearer t`]);
  });

  it('refuses parts that are not the presentation end to end, a set that never gets ready, and a terminal set', async () => {
    const short = world([answer('READY', [{ artifactId: A1, durationMs: 701_376 }, { artifactId: A2, durationMs: 690_123 }])]);
    await expect(short.audio.prepare('/folder')).rejects.toEqual(new ReplayExportAudioError('LENGTH_MISMATCH'));
    expect(short.fetched).toEqual([]);
    const slow = world([PREPARING, PREPARING, PREPARING, PREPARING, PREPARING, READY]);
    await expect(slow.audio.prepare('/folder')).rejects.toEqual(new ReplayExportAudioError('NOT_READY'));
    const failed = world([answer('FAILED', [], 0)]);
    await expect(failed.audio.prepare('/folder')).rejects.toEqual(new ReplayExportAudioError('FAILED'));
    const signedOut = world([READY], { authorization: null });
    await expect(signedOut.audio.prepare('/folder')).rejects.toEqual(new ReplayExportAudioError('SIGNED_OUT'));
    expect(signedOut.fetched).toEqual([]);
  });

  it('maps the server\'s bounded refusals, and asks nothing for an invalid presentation', async () => {
    const cases: [Reply, string][] = [
      [{ status: 404, body: { outcome: 'NOT_FOUND', reason: 'DELETED' } }, 'NOT_FOUND'],
      [{ status: 409, body: { outcome: 'LIVE_CALL_ACTIVE' } }, 'LIVE_CALL_ACTIVE'],
      [{ status: 409, body: { outcome: 'LAYOUT_MISMATCH' } }, 'LAYOUT_MISMATCH'],
      [{ status: 409, body: { outcome: 'COMMAND_REUSED' } }, 'COMMAND_REUSED'],
      [{ status: 503, body: { outcome: 'BUSY' } }, 'BUSY'],
      [{ status: 400, body: { outcome: 'INVALID_REQUEST' } }, 'REFUSED'],
      [{ status: 200, body: { setId: SET, state: 'READY', parts: [{ durationMs: 1 }], readableForMs: 1, reason: null } }, 'REFUSED'],
    ];
    for (const [reply, failure] of cases) await expect(world([reply]).audio.prepare('/folder')).rejects.toEqual(new ReplayExportAudioError(failure as never));
    const bad = createReplayExportAudio({
      baseUrl: BASE, fetch: async () => { throw new Error('asked'); }, packageId: PKG, commandId: CMD, maxAsks: 1, authorization: () => ({}),
      native: { fetchAudio: async () => { throw new Error('fetched'); } }, wait: async () => undefined,
      presentation: { textPaceMs: [3499], durationMs: 1000 },
    });
    await expect(bad.prepare('/folder')).rejects.toEqual(new ReplayExportAudioError('INVALID'));
  });

  it('revalidates the SOURCE under the same command (never the parts\' 58-minute life) and releases every part once', async () => {
    const OTHER = answer('READY', [{ artifactId: A2, durationMs: 701_376 }, { artifactId: A1, durationMs: 690_124 }]);
    const w = world([READY, READY, answer('EXPIRED', [], 0), answer('RELEASED', [], 0), { status: 404, body: { outcome: 'NOT_FOUND', reason: '' } },
      'NETWORK', OTHER, answer('FAILED', [], 0), { status: 409, body: { outcome: 'LAYOUT_MISMATCH' } }]);
    expect(await w.audio.revalidate()).toBe(false); // nothing prepared yet: nothing asked
    expect(w.sent).toEqual([]);
    await w.audio.prepare('/folder');
    expect(await w.audio.revalidate()).toBe(true); // the very parts, still READY
    // A render longer than the parts' life on the server: the set EXPIRED (or released) while the source stayed current.
    expect(await w.audio.revalidate()).toBe(true);
    expect(await w.audio.revalidate()).toBe(true);
    // The server's source check refused (revoked, deleted, no longer CURRENT, the gate closed), no answer, other parts, a failure.
    for (let n = 0; n < 5; n += 1) expect(await w.audio.revalidate()).toBe(false);
    const posts = w.sent.filter((s) => s.method === 'POST');
    expect(posts).toHaveLength(9); // one prepare, eight revalidations
    for (const p of posts) {
      expect(p.url).toBe(`${BASE}/voice/transient/export/${PKG}/${CMD}`);
      expect(JSON.parse(p.body!)).toEqual({ textPaceMs: [4000, 5000] });
    }
    expect(w.sent.filter((s) => s.method === 'GET')).toEqual([]); // no status read: the lifetime is no criterion
    expect(w.audio.setId()).toBe(SET);
    await w.audio.release();
    await w.audio.release();
    expect(w.sent.filter((s) => s.method === 'DELETE').map((s) => s.url)).toEqual([`${BASE}/voice/transient/${A1}`, `${BASE}/voice/transient/${A2}`]);
  });

  it('decodes only the exact answer, and reads the presentation from the phone\'s own clock', () => {
    expect(decodeExportAudioAnswer(READY.body)).toEqual({ setId: SET, state: 'READY', parts: [{ artifactId: A1, durationMs: 701_376 }, { artifactId: A2, durationMs: 690_124 }] });
    expect(decodeExportAudioAnswer({ ...READY.body, extra: 1 })).toBeNull();
    expect(decodeExportAudioAnswer({ setId: SET, state: 'EXPIRED', parts: [], readableForMs: 0, reason: 'EXPIRED' })).toEqual({ setId: SET, state: 'EXPIRED', parts: [] });
    expect(decodeExportAudioAnswer({ setId: SET, state: 'PENDING', parts: [{ durationMs: 5, storageKey: 'x' }], readableForMs: 1, reason: null })).toBeNull();
    // CP2-B (0207): the set is named, exactly; an answer without it (or with a non-uuid) is refused.
    const { setId: _drop, ...noSet } = READY.body;
    expect(decodeExportAudioAnswer(noSet)).toBeNull();
    expect(decodeExportAudioAnswer({ ...READY.body, setId: 'set' })).toBeNull();
    const clock = {
      durationMs: 26_500,
      blocks: [
        { kind: 'RUN', runIndex: 0, startMs: 0, endMs: 3000 }, { kind: 'TEXT', ordinal: 2, startMs: 3000, endMs: 7000 },
        { kind: 'PAUSE', runIndex: 1, startMs: 7000, endMs: 8500 }, { kind: 'RUN', runIndex: 1, startMs: 8500, endMs: 18_000 },
        { kind: 'TEXT', ordinal: 6, startMs: 18_000, endMs: 23_000 }, { kind: 'PAUSE', runIndex: 2, startMs: 23_000, endMs: 24_500 },
        { kind: 'RUN', runIndex: 2, startMs: 24_500, endMs: 26_500 },
      ],
    } as unknown as ReplayPresentationClock;
    // verify-migration-0206's three-run Replay: the same paces give the same 26.5 s the server lays out.
    expect(exportAudioPresentation(clock)).toEqual({ textPaceMs: [4000, 5000], durationMs: 26_500 });
  });
});
