/**
 * S8B-07 CP1-B step 5 (Sheet B) — the S7-04 player with the original-audio clock source, over the simulated Replay Media
 * Service and streaming player: the moment switches only at a window's start (V-23, C-B2, D-05.5), a multi-unit voice turn
 * is one window (C-B1), a TEXT moment keeps the V1 pace with no audio and no request (V-29, B2X), the boundary pause is the
 * phone's (§5.4), a Spine jump starts at the window's start (B2T), pause holds both clocks, the live call outranks it, the
 * proven cause only (V-30), no fallback after the end (B13), and a map that is not this version's is refused whole. These
 * are FUNCTIONAL results on a fake clock; HC-1 … HC-5 are the device's (step 6).
 */
import { REPLAY_RENDER_CONTRACT_V1 } from '../../replay-composite';
import { originalAudioLengthText } from '../original-audio-copy';
import { momentAt, type PresentationSpan } from '../presentation-map';
import { planFor } from '../replay-audio-clock';
import { announcementText, frameText, replayEndedRow, shownFrameText } from '../ReplayAudioViews';
import { CROSS, MOMENTS, MOMENTS_AS_TEXT, RUN0, RUN1, pace, run, until, world } from '../__fixtures__/replay-audio-world';

beforeEach(() => {
  jest.useFakeTimers();
});
afterEach(() => {
  jest.useRealTimers();
});

describe('a mixed V2 Replay played through (V-23, V-29, C-B1, §5.4)', () => {
  it('text at the V1 pace, then each window from its start, the moment switching only at window starts, one boundary pause, one set', async () => {
    const w = world();
    await w.open();
    expect(w.clock()).not.toBeNull();
    w.player.play();
    expect(w.ordinal()).toBe(1);
    // Moment 1 is text: its V1 pace, and nothing is heard. CP2-A.1 correction round (F-1): meanwhile the set is asked for
    // (one command, polled while it is prepared) and moment 2's file is made ready, paused — never heard while it is read.
    await run(pace('first') - 10);
    expect(new Set(w.server.calls.filter((c) => c.startsWith('POST')))).toHaveProperty('size', 1);
    expect(w.heard()).toHaveLength(0);
    expect(w.ordinal()).toBe(1);
    expect(w.clock()!.detail().engine.waiting).toBe(false);
    await run(10);
    // Moment 2 speaks when its moment comes (C-B2): no preparation is waited for, and RA-11 is never shown.
    expect(await until(() => w.ordinal() === 2)).toBeLessThanOrEqual(260);
    expect(w.clock()!.detail().engine.waiting).toBe(false);
    // The latest-started window is current: at 4 s into the file, moment 3, never back to 2 when its window ends.
    await run(4_000);
    expect(w.ordinal()).toBe(3);
    await run(2_500);
    expect(w.ordinal()).toBe(3);
    // The run ends: moment 4 is the same turn's later unit (C-B1), so moment 5 (text) is next; no audio while it is read.
    await until(() => w.ordinal() === 5);
    expect(w.ordinal()).toBe(5);
    const heardBefore = w.heard().length;
    await run(pace('fifth') - 10);
    expect(w.heard()).toHaveLength(heardBefore);
    await run(10);
    // Into another recording: the phone's 1.5 s pause (RA-05 announced), the moment shown still 5, then moment 6.
    expect(w.announced).toContainEqual({ kind: 'BOUNDARY', boundary: CROSS });
    await run(1_400);
    expect(w.ordinal()).toBe(5);
    expect(w.clock()!.detail().between).toEqual(CROSS);
    // 1.5 s, then moment 6 — its file made ready while moment 5 was read (F-1), and presented once the player SAYS it
    // plays (F-3): within one status report (the fake's 250 ms) of the pause's end.
    expect(await until(() => w.ordinal() === 6)).toBeLessThanOrEqual(100 + 250 + 10);
    await run(5_500);
    expect(w.playing()).toBe(false);
    expect(w.ordinal()).toBe(6);
    // One command (polled while the set was prepared) and one set for the whole session; every file heard once, in full.
    expect(new Set(w.server.calls.filter((c) => c.startsWith('POST')))).toHaveProperty('size', 1);
    expect(w.server.sets).toHaveLength(1);
    const runs = w.heard();
    const total = (r: number) => runs.filter((h) => h.run === r).reduce((sum, h) => sum + (h.to - h.from), 0);
    expect(total(0)).toBeGreaterThanOrEqual(8_900);
    expect(total(0)).toBeLessThanOrEqual(9_000);
    expect(total(1)).toBeGreaterThanOrEqual(4_900);
    expect(total(1)).toBeLessThanOrEqual(5_000);
    // Nothing heard while a text moment or the boundary pause was presented.
    const run0End = Math.max(...runs.filter((h) => h.run === 0).map((h) => h.until));
    const run1Start = Math.min(...runs.filter((h) => h.run === 1).map((h) => h.at));
    expect(run1Start - run0End).toBeGreaterThanOrEqual(pace('fifth') + 1_500);
    // RA-15 at the MIX start, RA-06 at the gap's start (assistive technology only), each once.
    expect(w.announced.filter((a) => a.kind === 'MIX')).toHaveLength(1);
    expect(w.announced.filter((a) => a.kind === 'GAP')).toEqual([{ kind: 'GAP', gapKind: 'RECONNECTION', ms: 1_000 }]);
  });

  it('pause holds the file and the text timer together; play resumes both where they were (D-05.6)', async () => {
    const w = world();
    await w.open();
    w.player.play();
    await run(pace('first') + 2_200 + 1_000);
    expect(w.ordinal()).toBe(2);
    w.player.pause();
    const at = w.clock()!.detail().positionMs;
    const heard = w.heard().length;
    await run(10_000);
    expect(w.heard()).toHaveLength(heard);
    expect(w.ordinal()).toBe(2);
    w.player.play();
    await run(500);
    expect(Math.abs(w.clock()!.detail().positionMs - at - 500)).toBeLessThanOrEqual(260);
    expect(w.playing()).toBe(true);
  });

  it('across the access cap (CA-07B-2): the moment and the place hold through the silent switch, then run on from it', async () => {
    const M = 60_000;
    // One long run: moment 2 to 55 min, then moment 3 (the turn of 3 and 4) to 70 min; the switch comes near 53 min.
    const long: PresentationSpan[] = [
      { kind: 'WINDOW', fromMs: 0, toMs: 55 * M, track: 'USER', momentOrdinal: 2 },
      { kind: 'WINDOW', fromMs: 55 * M, toMs: 70 * M, track: 'QANDEEL', momentOrdinal: 3 },
    ];
    const w = world({ server: { runs: [70 * M, 5_000], spans: [long, RUN1] } });
    await w.open();
    w.player.play();
    await until(() => w.ordinal() === 2);
    const seen: { phase: string; ordinal: number | null | undefined; positionMs: number; runIndex: number }[] = [];
    // What the views read, every 50 ms (they redraw on the clock's revision).
    const sampler = setInterval(() => {
      const d = w.clock()!.detail();
      seen.push({ phase: d.engine.phase, ordinal: w.ordinal(), positionMs: d.positionMs, runIndex: d.runIndex });
    }, 50);
    await run(60 * M);
    clearInterval(sampler);
    expect(w.server.sets.length).toBeGreaterThanOrEqual(2);
    const inRun = seen.filter((x) => x.runIndex === 0);
    const silent = inRun.filter((x) => x.phase === 'PREPARING');
    expect(silent.length).toBeGreaterThanOrEqual(1);
    // The silence holds one place and moment 2; nothing runs ahead of the file.
    expect(new Set(silent.map((x) => x.positionMs)).size).toBe(1);
    expect(silent.every((x) => x.ordinal === 2)).toBe(true);
    for (let i = 1; i < inRun.length; i += 1) expect(inRun[i]!.positionMs).toBeGreaterThanOrEqual(inRun[i - 1]!.positionMs);
    // Moment 3 only from its window's start in the FILE, never earlier for the silence.
    const third = inRun.find((x) => x.ordinal === 3);
    expect(third).toBeDefined();
    expect(third!.positionMs).toBeGreaterThanOrEqual(55 * M);
    expect(inRun.filter((x) => x.positionMs < 55 * M).every((x) => x.ordinal === 2)).toBe(true);
    // Nothing heard twice or lost across it.
    const pieces = w.players.audible.filter((p) => w.server.generationOf(p.artifactId) >= 1).sort((a, b) => a.wallStart - b.wallStart);
    for (let i = 1; i < pieces.length; i += 1) expect(pieces[i]!.wallStart).toBeGreaterThanOrEqual(pieces[i - 1]!.wallEnd);
  });

  it('a Spine jump to an audio moment starts at its window\'s start; a jump to a TEXT moment stops the audio (B2T, V-29)', async () => {
    const w = world();
    await w.open();
    w.player.seek(3);
    w.player.play();
    await run(2_300);
    expect(w.ordinal()).toBe(3);
    expect(w.clock()!.detail().positionMs).toBeGreaterThanOrEqual(4_000);
    expect(w.clock()!.detail().positionMs).toBeLessThan(4_400);
    const posts = w.server.calls.filter((c) => c.startsWith('POST')).length;
    w.player.seek(5);
    expect(w.ordinal()).toBe(5);
    const heard = w.heard().length;
    await run(pace('fifth') - 10);
    // No audio and no request while the text moment is read, at its V1 pace.
    expect(w.heard()).toHaveLength(heard);
    expect(w.server.calls.filter((c) => c.startsWith('POST'))).toHaveLength(posts);
    expect(w.ordinal()).toBe(5);
    // A Spine jump to the later unit of a turn is the turn's window, presented as its first unit (C-B1).
    w.player.seek(4);
    await run(500);
    expect(w.ordinal()).toBe(3);
    expect(w.clock()!.detail().positionMs).toBeGreaterThanOrEqual(4_000);
  });

  it('inside a moment only its own window is reachable (B2S)', async () => {
    const w = world();
    await w.open();
    w.player.seek(2);
    w.player.play();
    await run(2_500);
    w.clock()!.seekWithin(2, 50_000);
    await run(0);
    expect(w.clock()!.detail().positionMs).toBeLessThan(6_000);
    // CP2-A.1 correction (F-3): placed in place, it presents the moment there once it plays there again.
    await run(300);
    // The line moved into the overlap: the latest-started window (moment 3) is current there (D-05.5).
    expect(w.ordinal()).toBe(3);
    w.player.seek(2);
    await run(300);
    w.clock()!.seekWithin(2, 2_500);
    await run(0);
    expect(w.clock()!.detail().positionMs).toBe(2_500);
    expect(w.ordinal()).toBe(2);
  });
});

describe('what outranks it, and what ends it', () => {
  it('a live call starting mid-play stops and releases it; while the call lasts play is refused with no text (V-21, V-34)', async () => {
    const w = world();
    await w.open();
    w.player.seek(2);
    w.player.play();
    await run(3_000);
    expect(w.playing()).toBe(true);
    w.call.set(true);
    await run(0);
    expect(w.playing()).toBe(false);
    expect(w.players.made.every((p) => p.released)).toBe(true);
    expect(w.server.calls.some((c) => c.startsWith('DELETE'))).toBe(true);
    const calls = w.server.calls.length;
    w.player.play();
    await run(5_000);
    expect(w.playing()).toBe(false);
    expect(w.server.calls).toHaveLength(calls);
    expect(w.clock()!.getState().phase).not.toBe('FAILED');
  });

  it('the source deleted mid-play: stopped, released, RA-10 only because the server proves it; nothing plays after (B13, V-30)', async () => {
    const w = world({ server: { sourceReason: 'DELETED' } });
    await w.open();
    w.player.seek(2);
    w.player.play();
    await run(3_000);
    w.server.deleteSource();
    await run(12_000);
    expect(w.clock()!.getState().phase).toBe('ENDED');
    expect(replayEndedRow(w.clock()!.detail().engine.endedReason)).toBe('RA-10');
    expect(w.playing()).toBe(false);
    const heard = w.heard().length;
    // No fallback: neither the clock nor the reading pace plays anything now.
    w.player.play();
    await run(20_000);
    expect(w.playing()).toBe(false);
    expect(w.heard()).toHaveLength(heard);
  });

  it('a cause the server does not prove is RA-17 (V-30)', () => {
    expect(replayEndedRow(null)).toBe('RA-17');
    expect(replayEndedRow('EXPIRED')).toBe('RA-09');
    expect(replayEndedRow('DELETED')).toBe('RA-10');
  });

  it('no Replay media service (NONE) or a full pool (BUSY): RA-12, and a later play asks again', async () => {
    const w = world();
    w.server.busy = 1;
    await w.open();
    w.player.seek(2);
    w.player.play();
    await run(500);
    expect(w.clock()!.getState().phase).toBe('FAILED');
    expect(w.playing()).toBe(false);
    w.player.play();
    await run(3_000);
    expect(w.playing()).toBe(true);
    expect(w.ordinal()).toBe(2);
  });

  it('closing the player releases the set and nothing more is fetched', async () => {
    const w = world();
    await w.open();
    w.player.seek(2);
    w.player.play();
    await run(3_000);
    w.player.close();
    await run(0);
    expect(w.clock()).toBeNull();
    expect(w.players.made.every((p) => p.released)).toBe(true);
    expect(w.server.calls.some((c) => c.startsWith('DELETE'))).toBe(true);
    const calls = w.server.calls.length;
    await run(60_000);
    expect(w.server.calls).toHaveLength(calls);
  });
});

describe('fail closed, and V1 unchanged', () => {
  it('a map that is not this version\'s is refused whole: RA-12, nothing heard', async () => {
    // Moment 1 (a TEXT moment) named by a window.
    const w = world({ server: { spans: [[{ kind: 'WINDOW', fromMs: 0, toMs: 9_000, track: 'USER', momentOrdinal: 1 }], RUN1] } });
    await w.open();
    w.player.seek(2);
    w.player.play();
    await run(5_000);
    expect(w.clock()!.getState().phase).toBe('FAILED');
    expect(w.heard()).toEqual([]);
  });

  it('planFor refuses a moment named twice, an uncovered audio moment, windows out of order, a run covering nothing', () => {
    const shapes = (a: readonly PresentationSpan[], b: readonly PresentationSpan[]) => [{ durationMs: 9_000, spans: a }, { durationMs: 5_000, spans: b }];
    expect(planFor(MOMENTS, shapes(RUN0, RUN1), [CROSS])).not.toBeNull();
    expect(planFor(MOMENTS, shapes(RUN0, [{ ...RUN1[0]!, momentOrdinal: 3 } as PresentationSpan]), [CROSS])).toBeNull();
    expect(planFor(MOMENTS, shapes([RUN0[0]!], RUN1), [CROSS])).toBeNull(); // moment 3 (and 4) uncovered
    expect(planFor(MOMENTS, shapes(RUN1, RUN0), [CROSS])).toBeNull();
    const plan = planFor(MOMENTS, shapes(RUN0, RUN1), [CROSS])!;
    expect(plan.windowOf.get(4)?.window.momentOrdinal).toBe(3);
    expect(plan.throughOf).toEqual([4, 6]);
  });

  // REPLAY-RECOVERY-01 (the HONOR proof of call 2, 2026-12-01): inside one run, a short USER turn committed while
  // QANDEEL's reply was already speaking: its window (moment 2) starts INSIDE the reply's (moment 3, and its later unit 4).
  // Previous rule: refused whole (RA-12, nothing of the call heard). The refusals above are unchanged.
  const NESTED: readonly PresentationSpan[] = [
    { kind: 'WINDOW', fromMs: 0, toMs: 9_000, track: 'QANDEEL', momentOrdinal: 3 },
    { kind: 'WINDOW', fromMs: 4_000, toMs: 4_040, track: 'USER', momentOrdinal: 2 },
    { kind: 'MIX', fromMs: 4_000, toMs: 4_040 },
  ];

  it("REPLAY-RECOVERY-01 — overlapping speech: a later turn's window that starts first is accepted, every moment kept", () => {
    const plan = planFor(MOMENTS, [{ durationMs: 9_000, spans: NESTED }, { durationMs: 5_000, spans: RUN1 }], [CROSS]);
    expect(plan).not.toBeNull();
    expect(plan!.windowOf.get(2)?.window.fromMs).toBe(4_000);
    expect(plan!.windowOf.get(3)?.window.fromMs).toBe(0);
    expect(plan!.windowOf.get(4)?.window.momentOrdinal).toBe(3);
    expect(plan!.throughOf).toEqual([4, 6]);
    // D-05.5 unchanged: the latest-started window at or before the place is current.
    expect(momentAt(plan!.runs[0]!, 1_000)).toBe(3);
    expect(momentAt(plan!.runs[0]!, 4_020)).toBe(2);
    // Still refused: the runs out of the Replay's order, and a moment named twice inside the run.
    expect(planFor(MOMENTS, [{ durationMs: 5_000, spans: RUN1 }, { durationMs: 9_000, spans: NESTED }], [CROSS])).toBeNull();
    const twice: readonly PresentationSpan[] = [...NESTED, { kind: 'WINDOW', fromMs: 5_000, toMs: 6_000, track: 'USER', momentOrdinal: 2 }];
    expect(planFor(MOMENTS, [{ durationMs: 9_000, spans: twice }, { durationMs: 5_000, spans: RUN1 }], [CROSS])).toBeNull();
  });

  it('REPLAY-RECOVERY-01 — overlapping speech is heard: the run is entered at its file start, never at the nested window', async () => {
    const w = world({ server: { spans: [NESTED, RUN1] } });
    await w.open();
    w.player.play();
    expect(w.ordinal()).toBe(1);
    await run(pace('first'));
    // Moment 2 is the run's opening moment in the Replay's order: the file plays from its start, where the reply speaks.
    expect(await until(() => w.ordinal() === 3)).toBeLessThanOrEqual(260);
    await run(4_000);
    expect(w.ordinal()).toBe(2);
    await until(() => w.ordinal() === 5);
    expect(w.clock()!.getState().phase).not.toBe('FAILED');
    const heard = w.heard().filter((h) => h.run === 0);
    expect(Math.min(...heard.map((h) => h.from))).toBe(0);
    const total = heard.reduce((sum, h) => sum + (h.to - h.from), 0);
    expect(total).toBeGreaterThanOrEqual(8_900);
    expect(total).toBeLessThanOrEqual(9_000);
  });

  it('a V1 version has no clock: the S7-04 pace for every moment, and no request', async () => {
    const w = world({ contract: REPLAY_RENDER_CONTRACT_V1, moments: MOMENTS_AS_TEXT });
    await w.open();
    expect(w.clock()).toBeNull();
    w.player.play();
    await run(pace('first'));
    expect(w.ordinal()).toBe(2);
    await run(pace('spoken 2'));
    expect(w.ordinal()).toBe(3);
    expect(w.server.calls).toEqual([]);
  });
});

describe('the words (Copy Gate R1.1)', () => {
  it('frames: RA-05 across recordings with no length, RA-04 only when shortened, nothing for a pause kept at its length', () => {
    expect(frameText(CROSS, 'ar')).toBe('من تسجيل آخر.');
    expect(frameText({ kind: 'SAME_RECORDING', elapsedMs: 754_000, shortened: true }, 'ar')).toBe('مضى هنا 12:34 في التسجيل، واختُصر هذا الفاصل عند الاستماع.');
    expect(frameText({ kind: 'SAME_RECORDING', elapsedMs: 2_000, shortened: false }, 'en')).toBeNull();
    // QRE-02 correction (PO 2026-12-09): a shortened pause draws no line on the screen; another recording still does.
    expect(shownFrameText({ kind: 'SAME_RECORDING', elapsedMs: 754_000, shortened: true }, 'ar')).toBeNull();
    expect(shownFrameText({ kind: 'HELD', elapsedMs: 4_200, shortened: true }, 'en')).toBeNull();
    expect(shownFrameText(CROSS, 'ar')).toBe('من تسجيل آخر.');
    expect(frameText({ kind: 'HELD', elapsedMs: 4_200, shortened: true }, 'en')).toBe('0:04 passed here in the recording; this interval is shortened for listening.');
  });

  it('announcements: RA-15 at a MIX, a gap\'s own row, and nothing for NOT_SPEAKING', () => {
    expect(announcementText({ kind: 'MIX' }, 'ar')).toBe('يُسمع صوتان معًا هنا.');
    expect(announcementText({ kind: 'GAP', gapKind: 'MUTED', ms: 3_000 }, 'en')).toBe('The microphone was muted here for 0:03.');
    expect(announcementText({ kind: 'GAP', gapKind: 'NOT_SPEAKING', ms: 3_000 }, 'en')).toBeNull();
  });

  // RA-08's floor (Product Owner, 2026-11-08): a writer loss under one second is not announced; from one second it is.
  // RA-06 and RA-07 keep every length, a sub-second one included.
  it.each(['ar', 'en'] as const)('RA-08 at its floor: 1 and 999 ms say nothing, 1 000 ms says RA-08 (%s)', (language) => {
    expect(announcementText({ kind: 'GAP', gapKind: 'WRITER_LOSS', ms: 1 }, language)).toBeNull();
    expect(announcementText({ kind: 'GAP', gapKind: 'WRITER_LOSS', ms: 999 }, language)).toBeNull();
    expect(announcementText({ kind: 'GAP', gapKind: 'WRITER_LOSS', ms: 1_000 }, language)).toBe(originalAudioLengthText('RA-08', language, 1_000));
    expect(announcementText({ kind: 'GAP', gapKind: 'WRITER_LOSS', ms: 1_000 }, language)).not.toContain('0:00');
    expect(announcementText({ kind: 'GAP', gapKind: 'RECONNECTION', ms: 999 }, language)).toBe(originalAudioLengthText('RA-06', language, 999));
    expect(announcementText({ kind: 'GAP', gapKind: 'MUTED', ms: 999 }, language)).toBe(originalAudioLengthText('RA-07', language, 999));
  });
});
