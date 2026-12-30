/**
 * R3 WP1 (QAN-BL-VOICE-24, the map's part) — shared values the app's thread can read WITHOUT waiting for the UI thread.
 *
 * Reading a Reanimated shared value on the app's thread, once the UI thread has written it, stops the app's thread until
 * the UI thread is free (`runOnUISync`). The canvas did that on every commit: each derived value's first evaluation, each
 * animated prop the Skia recorder writes down, and the guided camera's start. While the UI thread draws a heavy frame, or
 * the phone is loaded, that wait was most of what held the app still.
 *
 * Here each value keeps a mirror in shared memory (`createSynchronizable`): the UI thread stores into it as the value
 * changes and the app's thread reads what is there, at once. It may be one frame old, which is what a waited-for value also
 * was by the time it was used; what is DRAWN is still decided on the UI thread, from the values themselves. Writing, and
 * every read on the UI thread, are exactly Reanimated's own.
 */
import { useState } from 'react';
import { useAnimatedReaction, useDerivedValue, useSharedValue, type SharedValue } from 'react-native-reanimated';
import { createSynchronizable, type Synchronizable } from 'react-native-worklets';

/** `value` with this thread's reads answered by `read` (the UI thread's copy of the value is not touched). */
function readBy<T>(shared: SharedValue<T>, read: () => T, wrote?: (next: T) => void): void {
  const own = Object.getOwnPropertyDescriptor(shared, 'value');
  Object.defineProperty(shared, 'value', {
    configurable: true, enumerable: true, get: read,
    set(next: T) { if (typeof next !== 'function') wrote?.(next); own?.set?.call(shared, next); },
  });
}

export interface QuietShared<T> { readonly shared: SharedValue<T>; readonly mirror: Synchronizable<T> }

/** A shared value and its mirror. Follow it with {@link useMirrors}, or store into `mirror` where a worklet writes in place. */
export function useQuietShared<T>(initial: T): QuietShared<T> {
  const shared = useSharedValue(initial);
  const [quiet] = useState(() => {
    const mirror = createSynchronizable(initial);
    readBy(shared, () => mirror.getDirty(), (next) => mirror.setBlocking(next));
    return { shared, mirror };
  });
  return quiet;
}

/** Keeps the numbers' mirrors with their values: one mapper on the UI thread, storing only what changed. */
export function useMirrors(values: readonly QuietShared<number>[]): void {
  const [shareds] = useState(() => values.map((v) => v.shared));
  const [mirrors] = useState(() => values.map((v) => v.mirror));
  useAnimatedReaction(
    () => shareds.map((shared) => shared.get()),
    (now, before) => {
      for (let i = 0; i < now.length; i += 1) if (before === null || now[i] !== before[i]) mirrors[i]!.setBlocking(now[i]!);
    },
    [shareds, mirrors],
  );
}

/**
 * `useDerivedValue` over quiet values: its first value, and every read on this thread, is the same function of the mirrors.
 * `updater` is a worklet (it must say so) and pure.
 */
export function useQuietDerived<T>(updater: () => T): SharedValue<T> {
  const derived = useDerivedValue(updater);
  // The latest updater, for this thread's reads; the UI thread's mapper follows the same one through its dependencies.
  const [follow] = useState(() => {
    let latest = updater;
    readBy(derived as SharedValue<T>, () => latest());
    return (next: () => T) => { latest = next; };
  });
  follow(updater);
  return derived as SharedValue<T>;
}
