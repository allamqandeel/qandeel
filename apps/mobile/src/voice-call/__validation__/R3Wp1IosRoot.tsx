/**
 * R3 WP1 device round — the proof root with three stopwatches beside it, so a stop is attributed and not guessed:
 *   js     the longest gap between two turns of the app's own (JavaScript) thread, per second;
 *   ui     the longest gap between two frames of the UI / render thread, per second;
 *   the microphone's own gaps are the SERVER's record (`uplink-gap`), on the same clock line (`at`).
 * Numbers only, to the PC's diagnostics sink (https://<pc>:8845/diag). VALIDATION ONLY; never merges.
 */
import { useEffect } from 'react';
import { View } from 'react-native';
import { useFrameCallback, useSharedValue } from 'react-native-reanimated';

import { S806Cp3ProofRoot } from './S806Cp3ProofRoot';

const SINK = `${String((globalThis as { __andeelProofBase?: string }).__andeelProofBase).replace(/:\d+$/u, '')}:8845/diag`;

export function R3Wp1IosRoot() {
  const last = useSharedValue(0);
  const worst = useSharedValue(0);
  const worstAt = useSharedValue(0);
  useFrameCallback(() => {
    'worklet';
    const now = Date.now();
    const gap = last.value === 0 ? 0 : now - last.value;
    last.value = now;
    if (gap > worst.value) { worst.value = gap; worstAt.value = now; }
  });
  useEffect(() => {
    let previous = Date.now(); let js = 0; let jsAt = 0; let second = previous;
    const timer = setInterval(() => {
      const now = Date.now();
      if (now - previous > js) { js = now - previous; jsAt = now; }
      previous = now;
      if (now - second < 1000) return;
      second = now;
      const row = { at: now, js, jsAt };
      js = 0;
      // The UI thread's own record is read on the UI thread and posted from there: this read never waits.
      void fetch(SINK, { method: 'POST', body: JSON.stringify({ kind: 'js', ...row }) }).catch(() => undefined);
    }, 20);
    return () => clearInterval(timer);
  }, []);
  useEffect(() => {
    const { scheduleOnUI, scheduleOnRN } = require('react-native-worklets') as typeof import('react-native-worklets');
    const post = (gap: number, gapAt: number, at: number) => { void fetch(SINK, { method: 'POST', body: JSON.stringify({ kind: 'ui', at, ui: gap, uiAt: gapAt }) }).catch(() => undefined); };
    const timer = setInterval(() => scheduleOnUI(() => {
      'worklet';
      const gap = worst.value; const at = worstAt.value;
      worst.value = 0;
      scheduleOnRN(post, gap, at, Date.now());
    }), 1000);
    return () => clearInterval(timer);
  }, [worst, worstAt]);
  return <View style={{ flex: 1 }}><S806Cp3ProofRoot /></View>;
}
