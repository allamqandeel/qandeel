import { byteRange } from './live-reply.controller';

/** RECOVERY-01 Task 11 — the ranged delivery's byte ranges (the iOS player reads a spoken reply only this way). */
describe('byteRange', () => {
  it('no Range header (or one it cannot read) is the whole body', () => {
    expect(byteRange(undefined, 1000)).toBeNull();
    expect(byteRange('items=0-1', 1000)).toBeNull();
    expect(byteRange('bytes=-', 1000)).toBeNull();
  });
  it('a first probe, an open end, a bounded span and a suffix', () => {
    expect(byteRange('bytes=0-1', 1000)).toEqual([0, 1]);
    expect(byteRange('bytes=44-', 1000)).toEqual([44, 999]);
    expect(byteRange('bytes=100-199', 1000)).toEqual([100, 199]);
    expect(byteRange('bytes=-100', 1000)).toEqual([900, 999]);
  });
  it('an end past the body is cut to it; a start past it cannot be satisfied', () => {
    expect(byteRange('bytes=900-5000', 1000)).toEqual([900, 999]);
    expect(byteRange('bytes=1000-', 1000)).toBe('UNSATISFIABLE');
    expect(byteRange('bytes=5-2', 1000)).toBe('UNSATISFIABLE');
    expect(byteRange('bytes=-0', 1000)).toBe('UNSATISFIABLE');
  });
});
