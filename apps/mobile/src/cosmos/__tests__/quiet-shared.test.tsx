/**
 * R3 WP1 (QAN-BL-VOICE-24, the map's part): the canvas's values are read on the app's thread from a mirror, never by waiting
 * for the UI thread. `waits` counts what would have waited: a read of the shared value's own getter on this thread.
 */
import { readFileSync } from 'fs';
import { join } from 'path';
import { act, renderHook } from '@testing-library/react-native';
import { useQuietDerived, useQuietShared } from '../skia/quiet-shared';

describe('quiet shared values', () => {
  it('answers this thread from the mirror, and a write from here is seen at once', async () => {
    const { result } = await renderHook(() => useQuietShared(1));
    const { shared, mirror } = result.current;
    await act(() => mirror.setBlocking(7)); // the UI thread's reaction stored what the value became
    expect(shared.value).toBe(7);
    await act(() => { shared.value = 9; });
    expect(mirror.getDirty()).toBe(9);
    expect(shared.value).toBe(9);
  });

  it('evaluates a derived value from the mirrors, with the latest updater', async () => {
    const { result, rerender } = await renderHook(({ by }: { by: number }) => {
      const a = useQuietShared(2);
      const derived = useQuietDerived(() => { 'worklet'; return a.shared.value * by; });
      return { a, derived };
    }, { initialProps: { by: 10 } });
    await act(() => result.current.a.mirror.setBlocking(3));
    expect(result.current.derived.value).toBe(30);
    await rerender({ by: 100 });
    expect(result.current.derived.value).toBe(300);
  });

  it('the canvas derives nothing with a waiting read, and every value this thread reads is mirrored', async () => {
    const canvas = readFileSync(join(__dirname, '../skia/CosmosCanvas.tsx'), 'utf8');
    expect(canvas).not.toMatch(/\buseDerivedValue\b/u);
    for (const name of ['wx', 'wy', 'sx', 'sy', 'ls', 'fy', 'vw', 'vh', 'rungs', 'unheld', 'clock', 'motionClock', 'flying']) {
      expect(canvas).toMatch(new RegExp(`const ${name}Q = useQuietShared\\(`, 'u'));
      expect(canvas).toMatch(new RegExp(`useMirrors\\(\\[[^\\]]*\\b${name}Q\\b`, 'u'));
    }
  });
});
