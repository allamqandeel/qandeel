/**
 * S8B-07 CP2-B (contract v0.2 FINAL §2 – §4, §7, §10; annex B – D) — the finished video's deliveries on the phone, against
 * a scripted server and a scripted native module, on an injected MONOTONIC clock:
 *   the deadline is the server's (least(DONE + 1 h, each answer's own)), only ever earlier, never moved by a changed wall
 *   clock or a retry; at it the copy goes (a running save cancelled; a handed share keeps the file 10 minutes at most);
 *   every delivery is checked first, SOURCE_UNAVAILABLE deletes the copy; the evidence carries ids and a word, its failure
 *   is invisible; PUBLISH needs the explicit confirmation, reserves under one command reused by every retry, uploads the
 *   working copy (never re-rendered), commits, and a live call stops it; withdrawal; the exact decoders; the sheet's words.
 */
import { act, fireEvent, render } from '@testing-library/react-native';
import { StyleSheet, View } from 'react-native';
import {
  EVIDENCE_GIVE_UP_MS, REPLAY_DISTRIBUTION_COPY_ROWS, SHARE_GRACE_MS, WORKING_COPY_MAX_MS, createEvidenceQueue, createReplayDistribution,
  decodeCheck, decodeDestinations, decodeUploadAnswer, replayDistributionCopy,
  type Answer, type ReplayDistributionClient, type ReplayDistributionPorts,
} from '..';
import { ReplayDistributionSheet } from '../DistributionSheet';
import type { ReplayDeliveryNative } from '../../replay-export/native';

jest.mock('expo-video', () => ({ useVideoPlayer: () => ({}), VideoView: () => null }), { virtual: true });

const SET = '5e7a0000-0000-4000-8000-000000000001';
const DL = 'd0000000-0000-4000-8000-000000000001';
const SH = 'd0000000-0000-4000-8000-000000000002';
const PB = 'd0000000-0000-4000-8000-000000000003';
const UP = 'a0000000-0000-4000-8000-000000000009';
const PATH = '/data/no_backup/replay-export/x.mp4';
const ok = <T,>(value: T): Answer<T> => ({ ok: true, value });
const MIN = 60_000;

function world(over: { deliverableForMs?: number; check?: (pkg: string) => Answer<{ allowed: boolean; reason: string | null; deliverableForMs: number }>;
  publishState?: string; uploads?: { status: number; body: string }[]; live?: boolean;
  /** G-1: the export starts with its DOWNLOAD package alone; SHARE and PUBLISH are prepared by the sheet. */
  downloadOnly?: boolean; offer?: { share: boolean; publish: boolean; publishNotOpen: boolean };
  prepare?: (destination: string) => string | null;
  publication?: () => 'PUBLISHED' | 'NOT_ATTACHED' | 'REFUSED' | 'UNKNOWN';
  unpublication?: () => 'UNPUBLISHED' | 'REFUSED' | 'UNKNOWN' } = {}) {
  let t = 1_000_000;
  let seq = 0;
  let live = over.live ?? false;
  const callListeners = new Set<(a: boolean) => void>();
  const calls: string[] = [];
  const uploads = [...(over.uploads ?? [{ status: 200, body: '{"state":"VERIFIED","refusal":null}' }])];
  type Row = { packageId: string; destination: 'DOWNLOAD' | 'SHARE_EXTERNALLY' | 'PUBLISH_TO_PUBLIC_WORLD'; state: string };
  const rows: Row[] = [{ packageId: DL, destination: 'DOWNLOAD', state: 'AUTHORIZED' }];
  const shareRow: Row = { packageId: SH, destination: 'SHARE_EXTERNALLY', state: 'AUTHORIZED' };
  const publishRow: Row = { packageId: PB, destination: 'PUBLISH_TO_PUBLIC_WORLD', state: over.publishState ?? 'PUBLISHABLE' };
  if (!over.downloadOnly) rows.push(shareRow, publishRow);
  const client: ReplayDistributionClient = {
    destinations: jest.fn(async () => ok({ deliverableForMs: over.deliverableForMs ?? WORKING_COPY_MAX_MS, destinations: [...rows] })),
    check: jest.fn(async (_s: string, pkg: string) => { calls.push(`check ${pkg}`); return over.check?.(pkg) ?? ok({ allowed: true, reason: null, deliverableForMs: WORKING_COPY_MAX_MS }); }),
    recordDelivery: jest.fn(async (cmd: string, pkg: string, outcome: string) => { calls.push(`evidence ${pkg} ${outcome} ${cmd}`); return ok('RECORDED'); }),
    beginUpload: jest.fn(async (cmd: string) => { calls.push(`begin ${cmd}`); return ok({ uploadId: UP, state: 'RESERVED' as const, refusal: null, expiresInMs: 1_800_000 }); }),
    contentUrl: (id: string) => `https://media.test/voice/transient/public-uploads/${id}/content`,
    decodeUploadBody: (text: string) => JSON.parse(text),
    uploadStatus: jest.fn(async () => ok({ state: 'RESERVED' as const, refusal: null, expiresInMs: 1, media: null })),
    commit: jest.fn(async () => { calls.push('commit'); return ok('COMMITTED'); }),
    cancel: jest.fn(async () => { calls.push('cancel'); return ok('CANCELLED' as const); }),
    withdraw: jest.fn(async () => { calls.push('withdraw'); return ok(true); }),
  };
  let release: (() => void) | null = null;
  const native: ReplayDeliveryNative = {
    workingCopy: jest.fn(async () => ({ bytes: 1234, sha256: `sha256:${'a'.repeat(64)}` })),
    saveToLibrary: jest.fn(async () => 'SAVED' as const),
    share: jest.fn(async () => 'HANDED' as const),
    upload: jest.fn(async () => {
      calls.push('put');
      if (uploads[0]?.status === -1) { uploads.shift(); await new Promise<void>((r) => { release = r; }); return { status: 0, body: '' }; }
      return uploads.shift() ?? { status: 0, body: '' };
    }),
    cancelDelivery: jest.fn(() => { calls.push('native cancel'); release?.(); }),
    discardWorkingCopy: jest.fn(() => { calls.push('discard'); return true; }),
    addListener: jest.fn(() => ({ remove: () => undefined })),
  };
  const evidence = createEvidenceQueue(client, () => t);
  const video = {
    offer: over.offer ?? { share: true, publish: true, publishNotOpen: false },
    prepare: jest.fn(async (destination: 'SHARE_EXTERNALLY' | 'PUBLISH_TO_PUBLIC_WORLD') => {
      calls.push(`prepare ${destination}`);
      const id = over.prepare !== undefined ? over.prepare(destination) : destination === 'SHARE_EXTERNALLY' ? SH : PB;
      if (id !== null && !rows.some((r) => r.packageId === id)) rows.push(destination === 'SHARE_EXTERNALLY' ? shareRow : publishRow);
      return id;
    }),
    publish: jest.fn(async (cmd: string, pkg: string) => { calls.push(`g1-publish ${pkg} ${cmd}`); return over.publication?.() ?? 'PUBLISHED' as const; }),
    unpublish: jest.fn(async (cmd: string, pkg: string) => { calls.push(`g1-unpublish ${pkg} ${cmd}`); return over.unpublication?.() ?? 'UNPUBLISHED' as const; }),
  };
  const ports: ReplayDistributionPorts = {
    client, native, evidence, video, now: () => t, newCommandId: () => `c0000000-0000-4000-8000-${String(++seq).padStart(12, '0')}`,
    authorization: () => ({ Authorization: 'Bearer t' }),
    liveCall: { active: () => live, subscribe: (l) => { callListeners.add(l); return () => callListeners.delete(l); } },
  };
  const d = createReplayDistribution({ path: PATH, setId: SET, doneAt: t }, ports);
  return {
    d, client, native, calls, video,
    advance: (ms: number) => { t += ms; },
    startCall: () => { live = true; for (const l of callListeners) l(true); },
  };
}
const flush = () => new Promise((r) => setTimeout(r, 0));

describe('the working copy\'s deadline (P-1, annex C)', () => {
  it('is least(DONE + 1 h, the server\'s answer), only ever earlier; the copy goes at it and nothing is delivered after', async () => {
    const w = world({ deliverableForMs: 20 * MIN });
    await w.d.open();
    expect(w.d.getState().phase).toBe('READY');
    // A later check that would allow longer moves nothing later.
    w.advance(19 * MIN);
    expect(w.d.tick()).toBe(false);
    w.advance(MIN);
    expect(w.d.tick()).toBe(true);
    expect(w.d.getState()).toMatchObject({ phase: 'EXPIRED', notice: 'EXPIRED', offered: { save: false, share: false, publish: false, publishNotOpen: false } });
    expect(w.native.discardWorkingCopy).toHaveBeenCalledWith(PATH);
    await w.d.save();
    expect(w.native.saveToLibrary).not.toHaveBeenCalled();
  });

  it('a retry or a later answer never extends it: DONE + 1 h is the bound even if the server allows more', async () => {
    const w = world({ deliverableForMs: 3 * WORKING_COPY_MAX_MS });
    await w.d.open();
    w.advance(WORKING_COPY_MAX_MS - 1);
    await w.d.save();
    expect(w.d.tick()).toBe(false);
    w.advance(1);
    expect(w.d.tick()).toBe(true);
  });

  it('a share handed to Android\'s chooser keeps the file at most 10 minutes past the deadline, then it goes', async () => {
    jest.useFakeTimers();
    try {
      const w = world({ deliverableForMs: 5 * MIN });
      await w.d.open();
      w.advance(4 * MIN);
      await w.d.share();
      w.advance(MIN);
      w.d.tick();
      expect(w.d.getState().phase).toBe('EXPIRED');
      expect(w.native.discardWorkingCopy).not.toHaveBeenCalled();
      jest.advanceTimersByTime(SHARE_GRACE_MS - MIN - 1);
      expect(w.native.discardWorkingCopy).not.toHaveBeenCalled();
      jest.advanceTimersByTime(1);
      expect(w.native.discardWorkingCopy).toHaveBeenCalledWith(PATH);
    } finally { jest.useRealTimers(); }
  });

  it('a save running at the deadline is cancelled at the nearest safe point (its pending row deleted natively)', async () => {
    const w = world({ deliverableForMs: MIN });
    await w.d.open();
    let done: (v: 'CANCELLED') => void = () => undefined;
    (w.native.saveToLibrary as jest.Mock).mockImplementation(() => new Promise((r) => { done = r; }));
    const saving = w.d.save();
    await flush();
    w.advance(MIN);
    w.d.tick();
    expect(w.native.cancelDelivery).toHaveBeenCalled();
    done('CANCELLED');
    await saving;
    expect(w.d.getState().phase).toBe('EXPIRED');
    expect(w.native.discardWorkingCopy).toHaveBeenCalled();
  });
});

describe('every delivery is checked first; the evidence (P-2)', () => {
  it('save: checked, saved, SAVED_TO_DEVICE recorded under a command made before the save; sharing again needs no re-render', async () => {
    const w = world();
    await w.d.open();
    await w.d.save();
    await w.d.save();
    await w.d.share();
    await flush();
    expect(w.calls.filter((c) => c.startsWith('check'))).toEqual([`check ${DL}`, `check ${DL}`, `check ${SH}`]);
    expect(w.d.getState().notice).toBe('HANDED');
    const ev = w.calls.filter((c) => c.startsWith('evidence'));
    expect(ev.map((e) => e.split(' ').slice(1, 3).join(' '))).toEqual([`${DL} SAVED_TO_DEVICE`, `${DL} SAVED_TO_DEVICE`, `${SH} HANDED_TO_SHARE_SHEET`]);
    expect(new Set(ev.map((e) => e.split(' ')[3])).size).toBe(3);
    expect(w.native.discardWorkingCopy).not.toHaveBeenCalled(); // not deleted after the first delivery
  });

  it('a refusal delivers nothing; SOURCE_UNAVAILABLE deletes the working copy', async () => {
    const w = world({ check: () => ok({ allowed: false, reason: 'NOT_AUTHORIZED', deliverableForMs: 0 }) });
    await w.d.open();
    await w.d.save();
    expect(w.native.saveToLibrary).not.toHaveBeenCalled();
    expect(w.d.getState()).toMatchObject({ phase: 'READY', notice: 'UNAVAILABLE' });
    const gone = world({ check: () => ok({ allowed: false, reason: 'SOURCE_UNAVAILABLE', deliverableForMs: 0 }) });
    await gone.d.open();
    await gone.d.share();
    expect(gone.native.share).not.toHaveBeenCalled();
    expect(gone.d.getState().phase).toBe('EXPIRED');
    expect(gone.native.discardWorkingCopy).toHaveBeenCalledWith(PATH);
  });

  it('an iOS cancel records nothing; a failed evidence record is invisible and retried, then given up after 24 h', async () => {
    const w = world();
    await w.d.open();
    (w.native.share as jest.Mock).mockResolvedValueOnce('CANCELLED');
    await w.d.share();
    await flush();
    expect(w.calls.filter((c) => c.startsWith('evidence'))).toEqual([]);
    expect(w.d.getState().notice).toBeNull();
    let t = 0;
    const record = jest.fn(async () => ({ ok: false as const, failure: 'NETWORK' as const }));
    const q = createEvidenceQueue({ recordDelivery: record }, () => t);
    await q.add(SET, DL, 'SAVED_TO_DEVICE');
    expect(await q.flush()).toBe(1);
    t += 4_000;
    await q.flush();
    expect(record).toHaveBeenCalledTimes(1); // the wait grows
    t += 2_000;
    await q.flush();
    expect(record).toHaveBeenCalledTimes(2);
    expect(JSON.stringify(q.pending())).not.toMatch(/\/|mp4|http/u); // ids and a word only
    t += EVIDENCE_GIVE_UP_MS;
    expect(await q.flush()).toBe(0);
  });
});

describe('G-1: the creator\'s own packages, from a video made under DOWNLOAD alone (0207 10b)', () => {
  it('offers sharing and publishing from the hint; «مشاركة» prepares its own SHARE package on the first press, then checks it', async () => {
    const w = world({ downloadOnly: true });
    await w.d.open();
    expect(w.d.getState().offered).toEqual({ save: true, share: true, publish: true, publishNotOpen: false });
    await w.d.share();
    await w.d.share();
    expect(w.calls.filter((c) => c.startsWith('prepare') || c.startsWith('check'))).toEqual(['prepare SHARE_EXTERNALLY', `check ${SH}`, `check ${SH}`]);
    expect(w.native.share).toHaveBeenCalledTimes(2);
  });

  it('nothing is offered the hint withholds; a refused preparation shares nothing and says UNAVAILABLE', async () => {
    const closed = world({ downloadOnly: true, offer: { share: false, publish: false, publishNotOpen: false } });
    await closed.d.open();
    expect(closed.d.getState().offered).toEqual({ save: true, share: false, publish: false, publishNotOpen: false });
    const w = world({ downloadOnly: true, prepare: () => null });
    await w.d.open();
    await w.d.share();
    expect(w.native.share).not.toHaveBeenCalled();
    expect(w.client.check).not.toHaveBeenCalled();
    expect(w.d.getState()).toMatchObject({ phase: 'READY', notice: 'UNAVAILABLE', activity: null });
  });

  it('PUBLISH is prepared only after the explicit confirmation, never from the DOWNLOAD or SHARE authority; then upload, commit, publish', async () => {
    const w = world({ downloadOnly: true });
    await w.d.open();
    await w.d.save();
    await w.d.publish(false);
    expect(w.video.prepare).not.toHaveBeenCalled();
    await w.d.publish(true);
    expect(w.calls.filter((c) => !c.startsWith('evidence') && c !== `check ${DL}`)).toEqual(['prepare PUBLISH_TO_PUBLIC_WORLD', `check ${PB}`,
      expect.stringMatching(/^begin /u), 'put', 'commit', expect.stringMatching(new RegExp(`^g1-publish ${PB} `, 'u'))]);
    expect(w.client.beginUpload).toHaveBeenCalledWith(expect.any(String), expect.objectContaining({ packageId: PB }));
    expect(w.d.getState()).toMatchObject({ published: true, notice: 'PUBLISHED' });
    // Saving and sharing go on after the publication (D2 (a)).
    await w.d.save();
    await w.d.share();
    expect(w.native.saveToLibrary).toHaveBeenCalledTimes(2);
    expect(w.native.share).toHaveBeenCalledTimes(1);
  });

  it('a publication refused after the commit publishes nothing; asking again asks the publication alone, never a second upload', async () => {
    let answer: 'REFUSED' | 'PUBLISHED' = 'REFUSED';
    const w = world({ downloadOnly: true, publication: () => answer });
    await w.d.open();
    await w.d.publish(true);
    expect(w.d.getState()).toMatchObject({ published: false, notice: 'UNAVAILABLE', activity: null });
    answer = 'PUBLISHED';
    await w.d.publish(true);
    expect(w.calls.filter((c) => c === 'put')).toHaveLength(1);
    expect(w.calls.filter((c) => c.startsWith('g1-publish'))).toHaveLength(2);
    expect(w.d.getState()).toMatchObject({ published: true, notice: 'PUBLISHED' });
  });

  it('no answer to the publication or to «إلغاء النشر» asks again under the SAME command', async () => {
    const answers: ('UNKNOWN' | 'PUBLISHED')[] = ['UNKNOWN', 'PUBLISHED'];
    const offs: ('UNKNOWN' | 'UNPUBLISHED')[] = ['UNKNOWN', 'UNPUBLISHED'];
    const w = world({ downloadOnly: true, publication: () => answers.shift() ?? 'PUBLISHED', unpublication: () => offs.shift() ?? 'UNPUBLISHED' });
    await w.d.open();
    await w.d.publish(true);
    const pubs = w.calls.filter((c) => c.startsWith('g1-publish'));
    expect(pubs).toHaveLength(2);
    expect(new Set(pubs).size).toBe(1);
    await w.d.withdraw();
    expect(w.d.getState()).toMatchObject({ published: true, notice: 'FAILED' });
    await w.d.withdraw();
    const unpubs = w.calls.filter((c) => c.startsWith('g1-unpublish'));
    expect(unpubs).toHaveLength(2);
    expect(new Set(unpubs).size).toBe(1);
    expect(w.d.getState()).toMatchObject({ published: false, notice: 'WITHDRAWN' });
    expect(w.client.withdraw).not.toHaveBeenCalled();
  });
});

describe('PUBLISH (§7, annex B / D)', () => {
  it('needs the explicit confirmation; reserves, uploads the working copy, commits; withdrawal stops it', async () => {
    const w = world();
    await w.d.open();
    await w.d.publish(false);
    expect(w.client.beginUpload).not.toHaveBeenCalled();
    await w.d.publish(true);
    // G-1: the upload's completion and commit first; the publication is then its own request to the API.
    expect(w.calls.filter((c) => !c.startsWith('evidence'))).toEqual([`check ${PB}`, expect.stringMatching(/^begin /u), 'put', 'commit',
      expect.stringMatching(new RegExp(`^g1-publish ${PB} `, 'u'))]);
    expect(w.native.upload).toHaveBeenCalledWith(`https://media.test/voice/transient/public-uploads/${UP}/content`, { Authorization: 'Bearer t' }, PATH);
    expect(w.d.getState()).toMatchObject({ published: true, notice: 'PUBLISHED', activity: null });
    await w.d.withdraw();
    expect(w.d.getState()).toMatchObject({ published: false, notice: 'WITHDRAWN' });
    // «إلغاء النشر» is G-1's (the approval, then the video), never the Media Service's bytes-only stop.
    expect(w.calls.filter((c) => c.startsWith('g1-unpublish'))).toHaveLength(1);
    expect(w.client.withdraw).not.toHaveBeenCalled();
  });

  it('an interrupted upload resumes under the SAME command (the same reservation), never a new one', async () => {
    const w = world({ uploads: [{ status: 0, body: '' }, { status: 200, body: '{"state":"VERIFIED","refusal":null}' }] });
    await w.d.open();
    await w.d.publish(true);
    const begins = w.calls.filter((c) => c.startsWith('begin'));
    expect(begins).toHaveLength(2);
    expect(new Set(begins).size).toBe(1);
    expect(w.d.getState().published).toBe(true);
  });

  it('a live call stops a running upload at once; no publish starts during one; FILE_TOO_LARGE is said', async () => {
    const w = world({ uploads: [{ status: -1, body: '' }] });
    await w.d.open();
    const publishing = w.d.publish(true);
    await flush();
    await flush();
    expect(w.d.getState().activity?.kind).toBe('PUBLISH');
    w.startCall();
    await publishing;
    expect(w.native.cancelDelivery).toHaveBeenCalled();
    expect(w.d.getState()).toMatchObject({ published: false, notice: 'LIVE_CALL', activity: null });
    await w.d.publish(true);
    expect(w.client.beginUpload).toHaveBeenCalledTimes(1);
    const big = world();
    (big.client.beginUpload as jest.Mock).mockResolvedValueOnce({ ok: false, failure: 'FILE_TOO_LARGE' });
    await big.d.open();
    await big.d.publish(true);
    expect(big.d.getState().notice).toBe('TOO_LARGE');
    expect(big.native.upload).not.toHaveBeenCalled();
  });

  it('the user\'s cancel closes the upload and releases the reservation', async () => {
    const w = world({ uploads: [{ status: -1, body: '' }] });
    await w.d.open();
    const publishing = w.d.publish(true);
    await flush();
    await flush();
    await w.d.cancel();
    await publishing;
    expect(w.calls).toEqual(expect.arrayContaining(['native cancel', 'cancel']));
    expect(w.d.getState()).toMatchObject({ published: false, notice: 'CANCELLED' });
  });
});

describe('the exact decoders', () => {
  it('refuse an extra key, a non-uuid, an unknown destination or state, and a check whose reason contradicts it', () => {
    expect(decodeDestinations({ deliverableForMs: 5, destinations: [{ packageId: DL, destination: 'DOWNLOAD', state: 'AUTHORIZED' }] })).not.toBeNull();
    expect(decodeDestinations({ deliverableForMs: 5, destinations: [], storageKey: 'x' })).toBeNull();
    expect(decodeDestinations({ deliverableForMs: 5, destinations: [{ packageId: DL, destination: 'EMAIL', state: 'AUTHORIZED' }] })).toBeNull();
    expect(decodeCheck({ allowed: true, reason: null, deliverableForMs: 1 })).not.toBeNull();
    expect(decodeCheck({ allowed: true, reason: 'NOT_AUTHORIZED', deliverableForMs: 1 })).toBeNull();
    expect(decodeUploadAnswer({ uploadId: UP, state: 'RESERVED', refusal: null, expiresInMs: 1 })).not.toBeNull();
    expect(decodeUploadAnswer({ uploadId: UP, state: 'RESERVED', refusal: null, expiresInMs: 1, url: 'https://x' })).toBeNull();
  });
});

describe('the sheet and its words (the CP2-B Copy Gate)', () => {
  it('offers only what the server authorizes; publishing asks first; no row says "sent" or promises erasure outside QANDEEL', async () => {
    const w = world();
    const screen = await render(<ReplayDistributionSheet controller={w.d} language="en" onClose={() => undefined} />);
    await act(flush);
    expect(screen.getByTestId('qandeel-replay-distribution-save')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('qandeel-replay-distribution-publish'));
    expect(screen.getByTestId('qandeel-replay-distribution-confirm')).toBeTruthy();
    expect(w.client.beginUpload).not.toHaveBeenCalled();
    for (const row of Object.values(REPLAY_DISTRIBUTION_COPY_ROWS)) {
      expect(`${row.ar} ${row.en}`).not.toMatch(/أُرسل|أرسل|استُلم|sent\b|received|delivered|erased everywhere|deleted everywhere/iu);
    }
    // The gate is CLOSED (R2 FINAL, 2026-11-30) for its 26 rows, every one approved; the two S7-02 rows reused verbatim.
    // REPLAY-DIST-01 M-2c adds exactly ONE row, `publishNotOpen`, APPROVED in the Product Owner's own Arabic wording
    // (FINAL CORRECTION F-1, 2026-12-01): every row of the gate is now approved.
    const rows = Object.values(REPLAY_DISTRIBUTION_COPY_ROWS);
    expect(rows).toHaveLength(27);
    expect(Object.entries(REPLAY_DISTRIBUTION_COPY_ROWS).filter(([, r]) => r.status !== 'APPROVED').map(([k]) => k)).toEqual([]);
    expect([replayDistributionCopy('ar').publishNotOpen, replayDistributionCopy('en').publishNotOpen]).toEqual([
      'النشر في العالم العام غير متاح حاليًا.', 'Publishing in Public World is not available right now.']);
    expect(REPLAY_DISTRIBUTION_COPY_ROWS.publishNotOpen.source).toMatch(/REPLAY-DIST-01 Copy Gate \(CLOSED, FINAL CORRECTION F-1 2026-12-01\)/u);
    expect(rows.filter((r) => r.source.startsWith('S7-02')).map((r) => r.ar)).toEqual(['هذا غير متاح الآن.', 'تعذّر ذلك الآن.']);
    // Unpublishing is «إلغاء النشر», never «سحب»; Public World is «العالم العام» in Arabic, never a Latin name.
    for (const row of rows) expect(row.ar).not.toMatch(/سحب|سُحب|PUBLIC|WORLD/u);
    const ar = replayDistributionCopy('ar'), en = replayDistributionCopy('en');
    expect([ar.createVideo, en.createVideo]).toEqual(['إنشاء فيديو', 'Create video']);
    expect(ar.handed).toBe('فُتحت قائمة المشاركة.');
    // The Product Owner's own wording, exactly.
    expect([ar.shareDone, en.shareDone]).toEqual(['اكتملت عملية المشاركة.', 'Sharing completed.']);
    expect([ar.withdraw, en.withdraw]).toEqual(['إلغاء النشر', 'Unpublish']);
    expect([ar.withdrawn, en.withdrawn]).toEqual(['تم إلغاء نشر الفيديو في العالم العام.', 'The video has been unpublished from Public World.']);
    expect([ar.publishConfirmText, en.publishConfirmText]).toEqual([
      'سيُعرض هذا الفيديو في العالم العام وفق صلاحيات العرض. يمكنك إلغاء نشره لاحقًا.',
      'This video will be shown in Public World according to its viewing permissions. You can unpublish it later.']);
    expect([ar.expired, en.expired]).toEqual([
      'انتهت مدة هذه النسخة. يمكنك إنشاء فيديو جديد إذا كانت الإعادة لا تزال متاحة.',
      'This copy has expired. You can create a new video if the replay is still available.']);
  });

  it('a gate closed (production): the server offers nothing, so the sheet offers nothing', async () => {
    const w = world();
    (w.client.destinations as jest.Mock).mockResolvedValueOnce(ok({ deliverableForMs: WORKING_COPY_MAX_MS, destinations: [] }));
    const screen = await render(<ReplayDistributionSheet controller={w.d} language="ar" onClose={() => undefined} />);
    await act(flush);
    expect(screen.queryByTestId('qandeel-replay-distribution-save')).toBeNull();
    expect(screen.queryByTestId('qandeel-replay-distribution-share')).toBeNull();
    expect(screen.queryByTestId('qandeel-replay-distribution-publish')).toBeNull();
    expect(screen.queryByTestId('qandeel-replay-distribution-publish-not-open')).toBeNull();
  });

  it('REPLAY-DIST-01 M-2c / F-1: Public publication not open - the act is a VISIBLE disabled button with the approved line, never prepared', async () => {
    const w = world({ downloadOnly: true, offer: { share: true, publish: false, publishNotOpen: true } });
    const screen = await render(<ReplayDistributionSheet controller={w.d} language="ar" onClose={() => undefined} />);
    await act(flush);
    expect(w.d.getState().offered).toEqual({ save: true, share: true, publish: false, publishNotOpen: true });
    expect(screen.getByTestId('qandeel-replay-distribution-publish-not-open')).toBeTruthy();
    // F-1: the button is shown (never hidden), its accessible state is disabled, and its name carries why.
    const button = screen.getByTestId('qandeel-replay-distribution-publish-unavailable');
    expect(button.props.accessibilityRole).toBe('button');
    expect(button.props.accessibilityState).toMatchObject({ disabled: true });
    expect(button.props.accessibilityLabel).toBe('نشر في العالم العام. النشر في العالم العام غير متاح حاليًا.');
    expect(screen.getByText('نشر في العالم العام')).toBeTruthy();
    expect(screen.getByText('النشر في العالم العام غير متاح حاليًا.')).toBeTruthy();
    // Pressing it does nothing: no confirmation, no package, no upload.
    await fireEvent.press(button);
    await act(flush);
    expect(screen.queryByTestId('qandeel-replay-distribution-confirm')).toBeNull();
    expect(screen.queryByTestId('qandeel-replay-distribution-publish')).toBeNull();
    expect(screen.getByTestId('qandeel-replay-distribution-save')).toBeTruthy();
    expect(screen.getByTestId('qandeel-replay-distribution-share')).toBeTruthy();
    // Its normal path creates no Public row for a publication that cannot happen.
    expect(w.video.prepare).not.toHaveBeenCalledWith('PUBLISH_TO_PUBLIC_WORLD');
    expect(w.client.beginUpload).not.toHaveBeenCalled();
    // The two are exclusive: an AVAILABLE publication is the act itself, never the "not open" line.
    const open = world({ downloadOnly: true, offer: { share: true, publish: true, publishNotOpen: true } });
    await open.d.open();
    expect(open.d.getState().offered).toMatchObject({ publish: true, publishNotOpen: false });
  });

  it('F-1: a PUBLISH package an earlier preparation left never reopens a closed gate - still the disabled act, and publish() does nothing', async () => {
    const w = world({ offer: { share: true, publish: false, publishNotOpen: true } });
    const screen = await render(<ReplayDistributionSheet controller={w.d} language="ar" onClose={() => undefined} />);
    await act(flush);
    expect(w.d.getState().offered).toEqual({ save: true, share: true, publish: false, publishNotOpen: true });
    expect(screen.queryByTestId('qandeel-replay-distribution-publish')).toBeNull();
    await fireEvent.press(screen.getByTestId('qandeel-replay-distribution-publish-unavailable'));
    await act(async () => { await w.d.publish(true); });
    expect(screen.queryByTestId('qandeel-replay-distribution-confirm')).toBeNull();
    expect(w.video.prepare).not.toHaveBeenCalled();
    expect(w.client.check).not.toHaveBeenCalledWith(SET, PB);
    expect(w.client.beginUpload).not.toHaveBeenCalled();
    expect(w.native.upload).not.toHaveBeenCalled();
    expect(w.d.getState().activity).toBeNull();
  });

  it('F-1: an already PUBLISHED video keeps its withdraw while the gate is closed', async () => {
    const w = world({ publishState: 'PUBLISHED', offer: { share: true, publish: false, publishNotOpen: true } });
    const screen = await render(<ReplayDistributionSheet controller={w.d} language="ar" onClose={() => undefined} />);
    await act(flush);
    expect(w.d.getState().published).toBe(true);
    expect(screen.getByTestId('qandeel-replay-distribution-withdraw')).toBeTruthy();
    expect(screen.queryByTestId('qandeel-replay-distribution-publish-not-open')).toBeNull();
  });

  it('RTL: in Arabic every line and act of the sheet starts from the right edge (the preview too); in English from the left', async () => {
    const styleOf = (node: { props: { style?: unknown } }) => StyleSheet.flatten(node.props.style as never) as { textAlign?: string; alignItems?: string };
    for (const [language, side, edge] of [['ar', 'right', 'flex-end'], ['en', 'left', 'flex-start']] as const) {
      const w = world({ downloadOnly: true, offer: { share: true, publish: false, publishNotOpen: true } });
      const copy = replayDistributionCopy(language);
      const screen = await render(<ReplayDistributionSheet controller={w.d} language={language} onClose={() => undefined}
        preview={<View testID="preview-probe" />} />);
      await act(flush);
      for (const words of [copy.title, copy.save, copy.share, copy.publish, copy.publishNotOpen, copy.discard]) {
        expect(styleOf(screen.getByText(words)).textAlign).toBe(side);
      }
      expect(styleOf(screen.getByLabelText(copy.preview)).alignItems).toBe(edge);
      await screen.unmount();
    }
  });
});
