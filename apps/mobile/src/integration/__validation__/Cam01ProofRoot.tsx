/**
 * COSMOS-CAMERA-MOTION-UNIFICATION-01 (RECOVERY-01 Task 7) — the CAM01 proof root. VALIDATION ONLY, SYNTHETIC FIXTURE DATA.
 *
 * A plain chooser (validation words, no Product copy) opens one of two scenes:
 *  1. LIVE guided camera — the PRODUCTION Session analysis stage (`CosmosWorldView` with `guided`, exactly as
 *     `LivingAnalysisMap`'s PersonalStage mounts it) over the real Personal owner and the production integration runtime,
 *     fed by the SCRIPTED in-memory server of `cam01-live-world.ts`. "Start" commits the five scripted steps on a timer;
 *     "Next step" commits the next one now; "Take camera" moves the canonical camera through the store (as the accessible
 *     Map does), which takes the camera from the guidance exactly as a drag on the stage does. The readout
 *     (`cam01-readout`) names the step, what the contract expects and the canonical camera, so a recording explains itself.
 *  2. REPLAY free camera — the existing S7-04 proof surface (the PRODUCTION phase surface over the captured Replay wire).
 *     Nothing new is drawn for it here.
 * Reachable only through `cam01-proof-entry.tsx`, which only `scripts/select-cam01-proof-entry.mjs` (CAM01_PROOF=1) selects.
 */
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Pressable, StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { analysisCopy } from '../../analysis-language';
import { CosmosWorldView, type CosmosWorldOwner } from '../../cosmos/product';
import { panByTranslation, viewportEnvelope, type ViewportEnvelope } from '../../map';
import type { ChromeLanguage } from '../../orientation-chrome';
import { deviceProductLanguage } from '../locale/device-locale';
import { S704ProofSurface } from './S704ProofRoot';
import { CAM01_STEPS, createCam01Live, type Cam01Live } from './cam01-live-world';

type Scene = 'CHOOSE' | 'LIVE' | 'REPLAY';

/** When each scripted step is committed after "Start" (s): each move, its hold and the calm gap fit before the next. */
const STEP_AT_S = [2, 10, 16, 22, 36] as const;
/** The glass bands the stage keeps for its own top controls and the bottom edge. */
const GLASS_TOP = 96;
const GLASS_BOTTOM = 72;

export function Cam01ProofRoot() {
  const [scene, setScene] = useState<Scene>('CHOOSE');
  return (
    <GestureHandlerRootView style={styles.root}>
      <StatusBar style="light" />
      {scene === 'CHOOSE' ? <Chooser onPick={setScene} /> : scene === 'LIVE' ? <LiveScene /> : <S704ProofSurface />}
    </GestureHandlerRootView>
  );
}

function Chooser({ onPick }: { readonly onPick: (scene: Scene) => void }) {
  return (
    <View style={styles.chooser} testID="cam01-chooser">
      <Text style={styles.title}>CAM01 validation build</Text>
      <Text style={styles.note}>SYNTHETIC fixture data only. No backend, no provider, no network.</Text>
      <Pressable testID="cam01-choose-live" onPress={() => onPick('LIVE')} style={styles.button}>
        <Text style={styles.buttonText}>1  Live guided camera (scripted fixture)</Text>
      </Pressable>
      <Pressable testID="cam01-choose-replay" onPress={() => onPick('REPLAY')} style={styles.button}>
        <Text style={styles.buttonText}>2  Replay free camera (S7-04 proof world)</Text>
      </Pressable>
    </View>
  );
}

const round = (n: number) => (Math.abs(n) >= 100 ? Math.round(n) : Math.round(n * 10) / 10);

function LiveScene() {
  const [language] = useState<ChromeLanguage>(() => deviceProductLanguage());
  const [live, setLive] = useState<Cam01Live | null>(null);
  const [glass, setGlass] = useState<ViewportEnvelope | null>(null);
  const [failed, setFailed] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    let built: Cam01Live | null = null;
    createCam01Live(language).then((made) => { built = made; if (alive) setLive(made); else made.dispose(); }, (cause: unknown) => {
      if (alive) setFailed(cause instanceof Error ? cause.message : String(cause));
    });
    return () => { alive = false; built?.dispose(); };
  }, [language]);

  const onLayout = useCallback((event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;
    const next = viewportEnvelope(Math.round(width), Math.round(height), { top: GLASS_TOP, bottom: GLASS_BOTTOM });
    setGlass((held) => (held !== null && next !== null && held.width === next.width && held.height === next.height ? held : next));
  }, []);

  return (
    <View style={styles.root}>
      {live === null ? (
        <View style={styles.panel}><Text testID="cam01-readout" style={styles.readout}>{failed === null ? 'CAM01 · building the runtime…' : `CAM01 · runtime failed: ${failed}`}</Text></View>
      ) : <LiveControls live={live} />}
      <View style={styles.stage} onLayout={onLayout}>
        {live !== null && glass !== null ? <LiveStage live={live} owner={live.owner} glass={glass} language={language} /> : null}
      </View>
    </View>
  );
}

function LiveStage({ live, owner, glass, language }: { readonly live: Cam01Live; readonly owner: CosmosWorldOwner; readonly glass: ViewportEnvelope; readonly language: ChromeLanguage }) {
  const copy = analysisCopy(language);
  const refreshed = useRef(false);
  useEffect(() => {
    if (refreshed.current) return;
    refreshed.current = true;
    owner.setGlass(glass);
    void live.refresh();
  }, [live, owner, glass]);
  return (
    <CosmosWorldView owner={owner} world="PERSONAL" language={language} glass={glass}
      worldLabel={copy.map} zoomInLabel={copy.moreDetail} zoomOutLabel={copy.lessDetail} guided />
  );
}

function LiveControls({ live }: { readonly live: Cam01Live }) {
  const snapshot = useSyncExternalStore(live.owner.subscribe, live.owner.getSnapshot);
  const [committed, setCommitted] = useState(0);
  const [stepAt, setStepAt] = useState<number | null>(null);
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const busy = useRef(false);

  const commitNext = useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    try {
      // The step is committed synchronously (the store ingests before the read is awaited): the readout names it at once.
      const reading = live.next();
      setCommitted(live.committed());
      setStepAt(Date.now());
      await reading;
    } finally { busy.current = false; }
  }, [live]);

  // One ticking clock: the readout's seconds, and the scripted steps when "Start" was pressed.
  useEffect(() => {
    const tick = setInterval(() => {
      const t = Date.now();
      setNowMs(t);
      if (startedAt === null) return;
      const due = STEP_AT_S[live.committed()];
      if (due !== undefined && t - startedAt >= due * 1000) void commitNext();
    }, 250);
    return () => clearInterval(tick);
  }, [startedAt, live, commitNext]);

  const start = useCallback(() => { if (startedAt === null) setStartedAt(Date.now()); }, [startedAt]);
  const next = useCallback(() => {
    // Committing a step by hand keeps the remaining automatic spacing from it.
    const index = live.committed();
    if (startedAt !== null && STEP_AT_S[index] !== undefined) setStartedAt(Date.now() - STEP_AT_S[index] * 1000);
    void commitNext();
  }, [live, startedAt, commitNext]);
  const take = useCallback(() => { panByTranslation(live.runtime.store, 60, 0); }, [live]);

  const step = committed === 0 ? null : CAM01_STEPS[committed - 1];
  const head = committed === 0 ? 'step 0/5 · baseline: Work, Family, Health known' : `step ${committed}/5 · ${step!.label}`;
  const expect = step === null ? 'expect: nothing moves' : `expect: ${step.expect}`;
  const since = stepAt === null ? '' : ` · +${Math.max(0, Math.round((nowMs - stepAt) / 100) / 10)} s`;
  const camera = `camera: rung ${snapshot.rung} · scale ${round(snapshot.camera.scale)} · centre (${round(snapshot.camera.cx)}, ${round(snapshot.camera.cy)})`;
  const mode = startedAt === null ? 'not started' : committed >= CAM01_STEPS.length ? 'script done' : 'auto';
  return (
    <View style={styles.panel}>
      <Text testID="cam01-readout" style={styles.readout}>
        {`CAM01 · SYNTHETIC FIXTURE · ${snapshot.status} · ${mode}\n${head}${since}\n${expect}\n${camera}`}
      </Text>
      <View style={styles.row}>
        <Pressable testID="cam01-start" onPress={start} style={styles.small}><Text style={styles.smallText}>Start</Text></Pressable>
        <Pressable testID="cam01-next" onPress={next} style={styles.small}><Text style={styles.smallText}>Next step</Text></Pressable>
        <Pressable testID="cam01-take" onPress={take} style={styles.small}><Text style={styles.smallText}>Take camera</Text></Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#05060f' },
  chooser: { flex: 1, justifyContent: 'center', padding: 24, gap: 16, backgroundColor: '#05060f' },
  title: { color: '#E9EAF4', fontSize: 20 },
  note: { color: '#9A9DB4', fontSize: 13 },
  button: { borderWidth: 1, borderColor: '#9A9DB4', borderRadius: 8, padding: 16 },
  buttonText: { color: '#E9EAF4', fontSize: 15 },
  panel: { paddingTop: 36, paddingHorizontal: 10, paddingBottom: 6, backgroundColor: '#111326', direction: 'ltr' },
  readout: { color: '#7CF0B0', fontSize: 11, fontFamily: 'monospace', writingDirection: 'ltr', textAlign: 'left' },
  row: { flexDirection: 'row', gap: 8, marginTop: 6 },
  small: { borderWidth: 1, borderColor: '#9A9DB4', borderRadius: 6, paddingVertical: 8, paddingHorizontal: 12 },
  smallText: { color: '#E9EAF4', fontSize: 13 },
  stage: { flex: 1 },
});
