import { Readable } from 'node:stream';
import type { SupabaseServiceRoleApiService } from '../conversation/supabase-service-role-api.service';
import { LiveReplyArchive, LiveReplyArchiveWorker, wavHeaderOf } from './live-reply-archive';
import type { PrivateAudioObjectStore } from './private-audio-object.store';

/**
 * RECOVERY-01 Task 11 (0234): the archive only moves bytes. One WAV object of exactly header + the reply's PCM, accepted
 * at that size; a read returns the object only when it still has that size; the worker never runs under tests and never
 * throws. The database rules (who may claim, read and erase) are proven by database/verify-migration-0234.mjs.
 */
const KEY = 'voice-reply/11111111-2222-4333-8444-555555555555';
const REPLY = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';
const hex = (b: Buffer) => `\\x${b.toString('hex')}`;

function harness(segments: Array<Buffer | null>, accept = 'STORED') {
  const calls: Array<{ fn: string; args: Record<string, unknown> }> = [];
  const stored = new Map<string, Buffer>();
  const serverApi = {
    rpc: jest.fn(async (fn: string, args: Record<string, unknown>) => {
      calls.push({ fn, args });
      if (fn === 'server_read_live_reply_archive_source_v1') {
        const s = segments[args.p_segment_index as number];
        return [{ pcm: s ? hex(s) : null }];
      }
      if (fn === 'server_accept_live_reply_archive_v1') return [{ outcome: accept }];
      if (fn === 'server_read_live_reply_archive_v1') {
        const body = stored.get(KEY);
        return body ? [{ storage_key: KEY, byte_size: String(body.length) }] : [];
      }
      return [];
    }),
  } as unknown as SupabaseServiceRoleApiService;
  const objects: PrivateAudioObjectStore = {
    isConfigured: () => true,
    putStream: jest.fn(async (key: string, _type, body: Readable, size: number) => {
      const chunks: Buffer[] = [];
      for await (const c of body) chunks.push(Buffer.from(c as Uint8Array));
      const all = Buffer.concat(chunks);
      if (all.length !== size) throw new Error('size');
      stored.set(key, all);
    }),
    getRange: jest.fn(async (key: string) => (stored.has(key) ? Readable.from([stored.get(key)!]) : null)),
    exists: jest.fn(),
    remove: jest.fn(),
    listOlderThan: jest.fn(),
  };
  return { archive: new LiveReplyArchive(serverApi, objects), calls, stored, objects };
}

describe('LiveReplyArchive', () => {
  it('writes one WAV of the segments in order and accepts it at its exact size', async () => {
    const { archive, calls, stored, objects } = harness([Buffer.from([1, 0, 2, 0]), Buffer.from([3, 0])]);
    const outcome = await archive.archive({ replyId: REPLY, storageKey: KEY, segmentCount: 2 }, new AbortController().signal);
    expect(outcome).toBe('STORED');
    const wav = stored.get(KEY)!;
    expect(wav.length).toBe(44 + 6);
    expect(wav.subarray(44)).toEqual(Buffer.from([1, 0, 2, 0, 3, 0]));
    expect(wav.subarray(0, 44)).toEqual(wavHeaderOf(6));
    expect(objects.putStream).toHaveBeenCalledWith(KEY, 'audio/wav', expect.anything(), 50, expect.anything());
    expect(calls.at(-1)).toEqual({ fn: 'server_accept_live_reply_archive_v1', args: { p_reply_id: REPLY, p_storage_key: KEY, p_byte_size: 50 } });
  });

  it('writes nothing when a segment is gone', async () => {
    const { archive, objects } = harness([Buffer.from([1, 0]), null]);
    expect(await archive.archive({ replyId: REPLY, storageKey: KEY, segmentCount: 2 }, new AbortController().signal)).toBe('SOURCE_GONE');
    expect(objects.putStream).not.toHaveBeenCalled();
  });

  it('reads the archived reply back, and nothing when there is none', async () => {
    const { archive } = harness([Buffer.from([9, 0])]);
    expect(await archive.read('user', REPLY, new AbortController().signal)).toBeNull();
    await archive.archive({ replyId: REPLY, storageKey: KEY, segmentCount: 1 }, new AbortController().signal);
    const wav = await archive.read('user', REPLY, new AbortController().signal);
    expect(wav?.length).toBe(46);
  });

  it('the header is a 24 kHz mono 16-bit PCM WAV', () => {
    const h = wavHeaderOf(480);
    expect(h.toString('ascii', 0, 4)).toBe('RIFF');
    expect(h.readUInt32LE(4)).toBe(36 + 480);
    expect(h.toString('ascii', 8, 16)).toBe('WAVEfmt ');
    expect([h.readUInt16LE(20), h.readUInt16LE(22), h.readUInt32LE(24), h.readUInt32LE(28), h.readUInt16LE(32), h.readUInt16LE(34)]).toEqual([1, 1, 24_000, 48_000, 2, 16]);
    expect(h.toString('ascii', 36, 40)).toBe('data');
    expect(h.readUInt32LE(40)).toBe(480);
  });
});

describe('LiveReplyArchiveWorker', () => {
  it('is off under tests', () => {
    const { archive } = harness([]);
    expect(new LiveReplyArchiveWorker(archive).enabled).toBe(false);
  });

  it('one cycle sweeps, archives what it claimed and never throws', async () => {
    const archive = {
      sweep: jest.fn(async () => { throw new Error('down'); }),
      claim: jest.fn(async () => [{ replyId: REPLY, storageKey: KEY, segmentCount: 1 }, { replyId: 'r2', storageKey: KEY, segmentCount: 1 }]),
      archive: jest.fn(async (c: { replyId: string }) => { if (c.replyId === 'r2') throw new Error('put'); return 'STORED'; }),
    } as unknown as LiveReplyArchive;
    await expect(new LiveReplyArchiveWorker(archive).runOnce()).resolves.toEqual({ swept: 0, stored: 1, failed: 1 });
  });
});
