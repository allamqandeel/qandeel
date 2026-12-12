import { requireOptionalNativeModule } from 'expo';
/**
 * RECOVERY-01 Task 11 — on-device diagnostics for the iPhone experience build. VALIDATION ONLY; this branch never merges.
 *
 * Content-free health figures, once a second, to the paired PC (port 8845 beside the API's TLS front): whether touches
 * reach the React root, whether the UI thread still presents frames (requestAnimationFrame), the JS timer lag, the
 * runtime phase kind and the last uncaught JS error's message. Nothing the reader says or reads is sent. One line of
 * small text at the top shows the same counters; it takes no touches.
 */
import { useEffect, useState } from 'react';
import { AppState, Dimensions, StyleSheet, Text } from 'react-native';
import { runExportSelfTest } from './t11-export-selftest';

import { useFrameCallback, useSharedValue } from 'react-native-reanimated';

import type { IntegrationRuntime } from '../../integration/runtime/integration-runtime';

const counters = { touches: 0, lastTouchAt: 0, frames: 0, maxLagMs: 0, errors: 0, lastError: '' };
const notes: string[] = [];
/** A content-free event line (a native start code, a path and its status) for the next report. */
export function noteDiag(line: string): void {
  if (notes.length < 60) notes.push(`${Date.now() % 1000000}:${line.slice(0, 230)}`);
}
let phaseOf: (() => string) | null = null;

/** The root view's `onTouchStart`: counts a touch React received. */
export function noteRootTouch(): void {
  counters.touches += 1;
  counters.lastTouchAt = Date.now();
}

export function bindDiagnosticsRuntime(runtime: IntegrationRuntime): void {
  phaseOf = () => runtime.getPhase().kind;
}

type ErrorUtilsShape = { getGlobalHandler(): (e: unknown, fatal?: boolean) => void; setGlobalHandler(h: (e: unknown, fatal?: boolean) => void): void };

export function T11Diagnostics({ apiBaseUrl }: { readonly apiBaseUrl: string }) {
  const [line, setLine] = useState('diag');
  // The UI (main) thread's own frames and its longest gap between two of them: a worklet on the UI runtime.
  const uiFrames = useSharedValue(0);
  const uiMaxGapMs = useSharedValue(0);
  useFrameCallback((frame) => {
    'worklet';
    uiFrames.value += 1;
    const gap = frame.timeSincePreviousFrame ?? 0;
    if (gap > uiMaxGapMs.value) uiMaxGapMs.value = gap;
  });
  useEffect(() => {
    const sink = apiBaseUrl.replace(/:\d+$/, ':8845') + '/diag';
    const eu = (globalThis as { ErrorUtils?: ErrorUtilsShape }).ErrorUtils;
    const previous = eu?.getGlobalHandler();
    eu?.setGlobalHandler((e, fatal) => {
      counters.errors += 1;
      counters.lastError = String((e as { message?: unknown })?.message ?? e).slice(0, 300);
      previous?.(e, fatal);
    });
    let alive = true;
    // Evaluation build only: the PC may order one native export self-test, a few seconds after the start.
    let testing = false;
    const selfTest = setInterval(() => {
      if (testing || AppState.currentState !== 'active') return;
      testing = true;
      void runExportSelfTest(sink.slice(0, -'/diag'.length), noteDiag).finally(() => { testing = false; });
    }, 5000);
    const frame = () => { if (!alive) return; counters.frames += 1; requestAnimationFrame(frame); };
    requestAnimationFrame(frame);
    let expected = Date.now() + 100;
    const lag = setInterval(() => { const now = Date.now(); counters.maxLagMs = Math.max(counters.maxLagMs, now - expected); expected = now + 100; }, 100);
    let sequence = 0;
    // Evaluation build only: the call's local barge-ins, holds and resumes, counted for the Protocol v4 proof.
    const callNative = requireOptionalNativeModule<{ addListener(e: string, l: (p: Record<string, unknown>) => void): { remove(): void } }>('QandeelVoiceCall');
    const callSubs = callNative === null ? [] : ['onBargeIn', 'onHold', 'onResume'].map((name) => callNative.addListener(name, (p) => noteDiag('CALLEV ' + name + ' ' + JSON.stringify(p).slice(0, 150))));
    // Evaluation build only: what the call's audio path really is (mode, voice processing, microphone, AEC3 counters).
    let lastSetup = '';
    const setupWatch = setInterval(() => {
      try {
        const now = String((requireOptionalNativeModule<{ t11Setup(): string }>('QandeelVoiceCall'))?.t11Setup() ?? '');
        const key = now.split('frames=')[0] ?? '';
        if (now !== '' && (key !== lastSetup.split('frames=')[0] || Math.random() < 0.1)) { lastSetup = now; noteDiag('CALLSETUP ' + now); }
      } catch { /* no native module */ }
    }, 3000);
    const report = setInterval(() => {
      const window = Dimensions.get('window');
      const row = {
        n: (sequence += 1), touches: counters.touches, sinceTouchMs: counters.lastTouchAt ? Date.now() - counters.lastTouchAt : null,
        fps: counters.frames, uiFps: uiFrames.value, uiMaxGapMs: Math.round(uiMaxGapMs.value), maxLagMs: counters.maxLagMs, phase: phaseOf?.() ?? 'NO_RUNTIME', app: AppState.currentState,
        errors: counters.errors, lastError: counters.lastError, notes: notes.splice(0, notes.length), w: Math.round(window.width), h: Math.round(window.height),
      };
      setLine(`t${row.touches} f${row.fps} u${row.uiFps}/${row.uiMaxGapMs} l${row.maxLagMs} ${row.phase}`);
      counters.frames = 0; counters.maxLagMs = 0; uiFrames.value = 0; uiMaxGapMs.value = 0;
      void fetch(sink, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(row) }).catch(() => undefined);
    }, 1000);
    return () => { alive = false; for (const s of callSubs) s.remove(); clearInterval(selfTest); clearInterval(setupWatch); clearInterval(lag); clearInterval(report); };
  }, [apiBaseUrl, uiFrames, uiMaxGapMs]);
  return <Text pointerEvents="none" style={styles.line}>{line}</Text>;
}

const styles = StyleSheet.create({ line: { position: 'absolute', top: 50, left: 8, fontSize: 9, color: '#f0a', zIndex: 9999 } });
