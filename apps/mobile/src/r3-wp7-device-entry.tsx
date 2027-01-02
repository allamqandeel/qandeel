/**
 * R3 WP7 device rounds: the PRODUCT's own surface, runtime, stores, call and sign-in, pointed at the evaluation servers on the owner's computer.
 * VALIDATION ONLY: this file lives on the build-only branch, which has no pull request and never merges.
 * The servers' address and the test person's password are read from `andeel-experience.json`, placed in the app on the owner's computer
 * after the build; without it the app starts nothing. Nothing private is in this file or in the uploaded build.
 *
 * Its own record (numbers and names of phases only, never words): every touch's beginning, lift or cancellation with its place and time, the call's
 * stages, and the longest pause of the app's thread and of the drawing thread in each second.
 */
import { registerRootComponent } from 'expo';
import { File, Paths } from 'expo-file-system';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef, useState } from 'react';
import { AppState, Platform, Text, View, type GestureResponderEvent } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { useFrameCallback, useSharedValue } from 'react-native-reanimated';
import { scheduleOnRN, scheduleOnUI } from 'react-native-worklets';

import { RuntimePhaseSurface } from './integration/composition/ProductRoot';
import { loadCallDevice } from './call';
import { createIntegrationRuntime } from './integration/runtime/integration-runtime';

interface Pairing { readonly apiBaseUrl: string; readonly replayMediaBaseUrl: string; readonly password: string }
function paired(): Pairing | null {
  const given = (globalThis as { __andeelPairing?: Pairing }).__andeelPairing; // the emulator's and HONOR's bundle, made on the owner's computer
  if (given !== undefined) return given;
  if (Platform.OS !== 'ios') return null;
  try {
    const file = new File(Paths.bundle, 'andeel-experience.json');
    if (!file.exists) return null;
    const read = JSON.parse(file.textSync()) as Partial<Pairing>;
    return typeof read.apiBaseUrl === 'string' && typeof read.replayMediaBaseUrl === 'string' && typeof read.password === 'string' && /^https:\/\/[^/]+$/u.test(read.apiBaseUrl) ? (read as Pairing) : null;
  } catch { return null; }
}

const PAIRING = paired();
const rows: object[] = [];
const tell = (kind: string, data: object) => { rows.push({ at: Date.now(), kind, ...data }); if (rows.length > 400) rows.shift(); };
function flush() {
  if (PAIRING === null || rows.length === 0) return;
  const sending = rows.splice(0, 12);
  void fetch(`${PAIRING.apiBaseUrl}/diag`, { method: 'POST', body: JSON.stringify(sending) }).catch(() => { rows.unshift(...sending); });
}

/** A touch as the app's own responder chain saw it. CANCEL: the system or a gesture took it away before the finger lifted. */
const touch = (phase: 'DOWN' | 'UP' | 'CANCEL') => (event: GestureResponderEvent) => {
  const { pageX, pageY, identifier, timestamp } = event.nativeEvent;
  tell('touch', { phase, x: Math.round(pageX), y: Math.round(pageY), id: identifier, t: Math.round(timestamp) });
};

function Clocks() {
  const last = useSharedValue(0); const worst = useSharedValue(0);
  useFrameCallback(() => { 'worklet'; const now = Date.now(); const gap = last.value === 0 ? 0 : now - last.value; last.value = now; if (gap > worst.value) worst.value = gap; });
  const js = useRef(0);
  useEffect(() => {
    let previous = Date.now();
    const quick = setInterval(() => { const now = Date.now(); if (now - previous > js.current) js.current = now - previous; previous = now; }, 20);
    const said = (ui: number) => { if (ui >= 100 || js.current >= 150) tell('pause', { ui, js: js.current }); js.current = 0; };
    const slow = setInterval(() => { scheduleOnUI(() => { 'worklet'; const gap = worst.value; worst.value = 0; scheduleOnRN(said, gap); }); }, 1000);
    const sends = setInterval(flush, 1500);
    const state = AppState.addEventListener('change', (next) => { tell('app', { state: next }); flush(); });
    return () => { clearInterval(quick); clearInterval(slow); clearInterval(sends); state.remove(); };
  }, [worst]);
  return null;
}

function Root({ pairing }: { readonly pairing: Pairing }) {
  const [built] = useState(() => createIntegrationRuntime({ config: { apiBaseUrl: pairing.apiBaseUrl, supabaseUrl: pairing.apiBaseUrl, supabasePublishableKey: 'sb_publishable_wp7wp7wp7wp7wp7wp7wp7w_proofkey', replayMediaBaseUrl: pairing.replayMediaBaseUrl },
    // The Android round reaches this computer through the cable, on the loopback; the Product itself refuses a call that is not encrypted.
    ...(pairing.apiBaseUrl.startsWith('http://127.0.0.1:') ? { callDevice: { ...loadCallDevice(), insecureLoopbackForProof: true } } : {}) }));
  useEffect(() => {
    if (!built.ok) return undefined;
    const { runtime } = built; let signing = false; let stage = ''; let offCall: (() => void) | null = null;
    const follow = () => {
      const phase = runtime.getPhase(); tell('phase', { phase: phase.kind });
      if (phase.kind === 'SIGNED_OUT' && !signing) { signing = true; void Promise.resolve(runtime.auth.signInWithPassword('wp7@example.test', pairing.password)).finally(() => { signing = false; }); }
      if (phase.kind !== 'READY') { offCall?.(); offCall = null; return; }
      if (offCall !== null) return;
      const owner = phase.runtime.call;
      offCall = owner.subscribe(() => { const next = owner.getState().stage; if (next !== stage) { stage = next; tell('call', { stage }); } });
    };
    const off = runtime.subscribe(follow);
    void runtime.start(); tell('start', { os: Platform.OS, version: String(Platform.Version) });
    return () => { off(); offCall?.(); runtime.dispose(); };
  }, [built, pairing]);
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <Clocks />
      <StatusBar style="auto" />
      <View style={{ flex: 1 }} onTouchStart={touch('DOWN')} onTouchEnd={touch('UP')} onTouchCancel={touch('CANCEL')}>{built.ok ? <RuntimePhaseSurface runtime={built.runtime} /> : null}</View>
    </GestureHandlerRootView>
  );
}

registerRootComponent(() => (PAIRING === null ? <View style={{ marginTop: 120 }}><Text style={{ textAlign: 'center' }}>ANDEEL R3 WP7 build: not paired.</Text></View> : <Root pairing={PAIRING} />));
