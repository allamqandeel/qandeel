import { randomUUID } from 'node:crypto';
import { PassThrough, Readable } from 'node:stream';
import type { IncomingMessage } from 'node:http';
import type { AttemptRow, DistributionRepository } from './distribution.repository';
import { ExportDeliveryService } from './export-delivery.service';
import type { PublicVideoStore } from './transient-audio.store';

/**
 * S8B-07 CP2-B (0207; annex B, D) — the delivery service against a scripted repository and an in-memory store: the upload
 * is checked in the pass that writes it, VERIFIED only after the check and the stored size; a refusal word otherwise; a
 * heartbeat the database refuses (a live call, the gate, the reservation's end) stops the stream; the bodies are exact.
 * The streamed check itself is export-distribution-check.spec.ts's.
 */
const USER = randomUUID();
const UPLOAD = randomUUID();
const ATTEMPT = randomUUID();
const KEY = `replay-public/${ATTEMPT}`;

function attemptRow(over: Partial<AttemptRow> = {}): AttemptRow {
  return {
    attempt_id: ATTEMPT, storage_key: KEY, byte_size: 10, sha256: `sha256:${'a'.repeat(64)}`, presentation_ms: 3000, part_ordinal: 1,
    part_start_ms: 0, part_length_ms: 3000, kept_units: 141, kept_digest: `sha256:${'b'.repeat(64)}`, asc_digest: `sha256:${'c'.repeat(64)}`,
    preroll_units: 1, preroll_digest: `sha256:${'d'.repeat(64)}`, ...over,
  };
}

function harness(repo: Partial<Record<keyof DistributionRepository, jest.Mock>>, heartbeatMs = 20_000) {
  const objects = new Map<string, Buffer>();
  const store: PublicVideoStore = {
    isConfigured: () => true,
    putPublicVideo: jest.fn(async (key: string, body: Readable, byteSize: number, signal: AbortSignal) => {
      const chunks: Buffer[] = [];
      for await (const chunk of body) {
        if (signal.aborted) throw new Error('aborted');
        chunks.push(chunk as Buffer);
      }
      const all = Buffer.concat(chunks);
      if (all.length !== byteSize) throw new Error('length');
      objects.set(key, all);
    }),
    headPublicVideo: jest.fn(async (key: string) => objects.get(key)?.length ?? null),
    removePublicVideo: jest.fn(async (key: string) => void objects.delete(key)),
    openPublicVideo: jest.fn(async (key: string) => (objects.has(key) ? Readable.from([objects.get(key)!]) : null)),
  };
  const repository = {
    startAttempt: jest.fn().mockResolvedValue([attemptRow()]),
    heartbeatAttempt: jest.fn().mockResolvedValue(true),
    finishAttempt: jest.fn(async (_attempt: string, outcome: string) => (outcome === 'VERIFIED' ? 'VERIFIED' : outcome === 'INTERRUPTED' ? 'RESERVED' : 'REFUSED')),
    status: jest.fn(),
    ...repo,
  } as unknown as DistributionRepository;
  return { service: new ExportDeliveryService(repository, store, null, heartbeatMs), repository, store, objects };
}

function request(body: Buffer | Readable, headers: Record<string, string> = {}): IncomingMessage {
  const stream = body instanceof Readable ? body : Readable.from([body]);
  return Object.assign(stream, { headers: { 'content-type': 'video/mp4', 'content-length': String(body instanceof Readable ? 10 : body.length), ...headers } }) as unknown as IncomingMessage;
}
const failureOf = (p: Promise<unknown>) => p.then(() => null, (e: { getStatus?: () => number; getResponse?: () => unknown }) => [e.getStatus?.(), e.getResponse?.()]);

describe('S8B-07 CP2-B: the public video upload (PUT /voice/transient/public-uploads/:uploadId/content)', () => {
  it('a file that is not the export is REFUSED with its word; the bytes went to the attempt\'s own key only', async () => {
    const h = harness({});
    const answer = await h.service.receiveUpload(USER, UPLOAD, request(Buffer.from('0123456789')), new AbortController().signal);
    expect(answer.state).toBe('REFUSED');
    expect(['STRUCTURE', 'MOOV_TOO_LARGE', 'DIGEST', 'SIZE']).toContain(answer.refusal);
    expect(h.repository.finishAttempt).toHaveBeenCalledWith(ATTEMPT, answer.refusal);
    expect([...h.objects.keys()].every((k) => k === KEY)).toBe(true);
    expect(JSON.stringify(answer)).not.toMatch(/replay-public|key|url/u);
  });

  it('a declared length that is not the reservation\'s is refused before any byte is stored', async () => {
    const h = harness({});
    const answer = await h.service.receiveUpload(USER, UPLOAD, request(Buffer.alloc(11)), new AbortController().signal);
    expect(answer).toEqual({ state: 'REFUSED', refusal: 'SIZE' });
    expect(h.store.putPublicVideo).not.toHaveBeenCalled();
  });

  it('control D: a heartbeat the database refuses (a live call started) stops the stream; the attempt is INTERRUPTED', async () => {
    const h = harness({ heartbeatAttempt: jest.fn().mockResolvedValue(false) }, 5);
    const slow = new PassThrough();
    slow.write(Buffer.alloc(4));
    const pending = h.service.receiveUpload(USER, UPLOAD, request(slow), new AbortController().signal);
    await new Promise((resolve) => setTimeout(resolve, 40));
    slow.end(Buffer.alloc(6));
    const answer = await pending;
    expect(h.repository.heartbeatAttempt).toHaveBeenCalledWith(ATTEMPT);
    expect(answer).toEqual({ state: 'RESERVED', refusal: null });
    expect(h.repository.finishAttempt).toHaveBeenCalledWith(ATTEMPT, 'INTERRUPTED');
  });

  it('HONOR H-7: a client that cancels mid-upload, after the store stopped reading, is INTERRUPTED and the process survives', async () => {
    // The object store's client rejects on the abort and leaves the body unread, with no listener of its own (as the S3
    // client did on HONOR, 2026-11-30, when the stopped stream's error escaped and ended the Replay Media Service).
    const h = harness({});
    (h.store.putPublicVideo as jest.Mock).mockImplementation((_key: string, _body: Readable, _size: number, signal: AbortSignal) =>
      new Promise((_resolve, reject) => signal.addEventListener('abort', () => reject(new Error('aborted')), { once: true })));
    const escaped: unknown[] = [];
    const onEscape = (error: unknown) => { escaped.push(error); };
    process.prependListener('uncaughtException', onEscape);
    try {
      const slow = new PassThrough();
      slow.write(Buffer.alloc(4));
      const gone = new AbortController();
      const pending = h.service.receiveUpload(USER, UPLOAD, request(slow), gone.signal);
      await new Promise((resolve) => setTimeout(resolve, 10));
      gone.abort();
      expect(await pending).toEqual({ state: 'RESERVED', refusal: null });
      await new Promise((resolve) => setTimeout(resolve, 20));
      expect(h.repository.finishAttempt).toHaveBeenCalledWith(ATTEMPT, 'INTERRUPTED');
      expect(escaped).toEqual([]);
    } finally {
      process.removeListener('uncaughtException', onEscape);
    }
  });

  it('an upload the database ended (no attempt row) answers its status; a wrong type is refused; refusals are bounded words', async () => {
    const ended = harness({ startAttempt: jest.fn().mockResolvedValue([]), status: jest.fn().mockResolvedValue({ upload_state: 'REFUSED', refusal: 'ATTEMPTS', expires_in_ms: 0, media_state: null }) });
    expect(await ended.service.receiveUpload(USER, UPLOAD, request(Buffer.alloc(10)), new AbortController().signal)).toEqual({ state: 'REFUSED', refusal: 'ATTEMPTS' });
    const h = harness({});
    expect(await failureOf(h.service.receiveUpload(USER, UPLOAD, request(Buffer.alloc(10), { 'content-type': 'application/json' }), new AbortController().signal)))
      .toEqual([400, { outcome: 'INVALID_REQUEST' }]);
    expect(await failureOf(h.service.receiveUpload(USER, 'nope', request(Buffer.alloc(10)), new AbortController().signal))).toEqual([404, { outcome: 'NOT_FOUND' }]);
    const live = harness({ startAttempt: jest.fn().mockRejectedValue(Object.assign(new Error('LIVE_CALL_ACTIVE'), { code: 'P0001' })) });
    expect(await failureOf(live.service.receiveUpload(USER, UPLOAD, request(Buffer.alloc(10)), new AbortController().signal)))
      .toEqual([409, { outcome: 'LIVE_CALL_ACTIVE' }]);
    const state = harness({ startAttempt: jest.fn().mockRejectedValue(Object.assign(new Error('PUBLIC_MEDIA_STATE'), { code: '55000' })) });
    expect(await failureOf(state.service.receiveUpload(USER, UPLOAD, request(Buffer.alloc(10)), new AbortController().signal)))
      .toEqual([409, { outcome: 'UPLOAD_STATE' }]);
  });
});

describe('S8B-07 CP2-B: the delivery reads and commands', () => {
  it('validates every body exactly before the database; maps FILE_TOO_LARGE, COMMAND_REUSED and the rest', async () => {
    const begin = jest.fn();
    const h = harness({ begin });
    const ok = { packageId: randomUUID(), setId: randomUUID(), byteSize: 10, sha256: `sha256:${'e'.repeat(64)}` };
    for (const body of [null, {}, { ...ok, extra: 1 }, { ...ok, byteSize: 1.5 }, { ...ok, sha256: 'x' }, { ...ok, setId: 'x' }]) {
      expect(await failureOf(h.service.beginUpload(USER, randomUUID(), body))).toEqual([400, { outcome: 'INVALID_REQUEST' }]);
    }
    expect(await failureOf(h.service.beginUpload(USER, randomUUID(), { ...ok, byteSize: 4 * 1024 ** 3 + 1 }))).toEqual([413, { outcome: 'FILE_TOO_LARGE' }]);
    expect(begin).not.toHaveBeenCalled();
    const reused = harness({ begin: jest.fn().mockRejectedValue(Object.assign(new Error('COMMAND_REUSED'), { code: '23505' })) });
    expect(await failureOf(reused.service.beginUpload(USER, randomUUID(), ok))).toEqual([409, { outcome: 'COMMAND_REUSED' }]);
    const record = jest.fn();
    const e = harness({ recordDelivery: record });
    for (const body of [{ packageId: randomUUID(), outcome: 'PUBLISHED' }, { packageId: randomUUID(), outcome: 'SAVED_TO_DEVICE', app: 'x' }]) {
      expect(await failureOf(e.service.recordDelivery(USER, randomUUID(), body))).toEqual([400, { outcome: 'INVALID_REQUEST' }]);
    }
    expect(record).not.toHaveBeenCalled();
  });

  it('the destinations name no key; the public read serves only what the database resolves, as video/mp4', async () => {
    const pkg = randomUUID();
    const h = harness({
      destinations: jest.fn().mockResolvedValue([{ package_id: pkg, destination_action: 'DOWNLOAD', destination_state: 'AUTHORIZED', deliverable_for_ms: '3599000' }]),
      resolvePublic: jest.fn().mockResolvedValueOnce(null).mockResolvedValue({ storage_key: KEY, byte_size: 3, sha256: `sha256:${'a'.repeat(64)}` }),
    });
    expect(await h.service.destinations(USER, randomUUID())).toEqual({ deliverableForMs: 3_599_000, destinations: [{ packageId: pkg, destination: 'DOWNLOAD', state: 'AUTHORIZED' }] });
    const ref = `rdx1_${'0'.repeat(32)}`;
    expect(await failureOf(h.service.openPublic(USER, ref, undefined, new AbortController().signal))).toEqual([404, { outcome: 'NOT_FOUND' }]);
    h.objects.set(KEY, Buffer.from('abc'));
    const opened = await h.service.openPublic(USER, ref, 'bytes=1-2', new AbortController().signal);
    expect([opened.status, opened.contentLength, opened.contentRange, opened.contentType]).toEqual([206, 2, 'bytes 1-2/3', 'video/mp4']);
    expect(await failureOf(h.service.openPublic(USER, 'not-a-reference', undefined, new AbortController().signal))).toEqual([404, { outcome: 'NOT_FOUND' }]);
  });
});
