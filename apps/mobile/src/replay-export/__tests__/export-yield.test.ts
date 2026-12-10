import { REPLAY_EXPORT_YIELD_SLICE_MS, timeSlicedYield } from '../export-yield';

describe('RECOVERY-01 Task 10 (QRE-02 correction, Workstream C): the export yields to the app by time, not per frame', () => {
  it('QRE-02: frames inside one slice do not wait for a display frame; the app runs once per slice', async () => {
    let now = 0;
    let deferred = 0;
    const yieldToApp = timeSlicedYield(() => now, async () => { deferred += 1; });
    // 600 repeated frames, each costing 2 ms: the old loop waited for 600 display frames; this waits for 1 in 16.
    for (let frame = 0; frame < 600; frame += 1) {
      now += 2;
      await yieldToApp();
    }
    expect(REPLAY_EXPORT_YIELD_SLICE_MS).toBe(32);
    expect(deferred).toBeGreaterThanOrEqual(600 * 2 / 34);
    expect(deferred).toBeLessThanOrEqual(600 * 2 / 30);
  });

  it('never keeps the thread longer than one slice plus the frame in flight: a slow frame yields every time', async () => {
    let now = 0;
    let deferred = 0;
    const yieldToApp = timeSlicedYield(() => now, async () => { deferred += 1; });
    await yieldToApp();
    for (let frame = 0; frame < 20; frame += 1) {
      now += 40;
      await yieldToApp();
    }
    expect(deferred).toBe(20);
  });

  it('the slice restarts when the app hands the thread back, and a clock that went backwards yields at once', async () => {
    let now = 100;
    const order: string[] = [];
    const yieldToApp = timeSlicedYield(() => now, async () => { order.push('app'); now += 16; });
    await yieldToApp();
    now += 31;
    await yieldToApp();
    expect(order).toEqual([]);
    now += 1;
    await yieldToApp();
    expect(order).toEqual(['app']);
    // The slice is measured from the end of the app's turn (148), not from the request to yield.
    now += 31;
    await yieldToApp();
    expect(order).toEqual(['app']);
    now = 0;
    await yieldToApp();
    expect(order).toEqual(['app', 'app']);
  });
});
