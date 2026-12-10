/**
 * RECOVERY-01 Task 11 (iOS REAL EXPERIENCE) — the iPhone experience app's root. VALIDATION ONLY; this branch never merges.
 *
 * Task 10's experience root: the PRODUCTION phase surface, `RuntimePhaseSurface`, under the same gesture root, root
 * identity and status bar, over a runtime built by the production `createIntegrationRuntime` with the PRODUCTION recovery
 * storage and the REAL call device (the native platform and engine). Only three seams are injected: the config, the
 * in-memory identity and the forwarding fetch (t11-experience-world.ts). The call device is the shipped one, with no
 * loopback permission: the call socket is `wss://`. Every Product module the reader sees is the shipped one.
 *
 * The one thing this file draws is the plain line of a build that was not paired (no `qandeel-experience.json`).
 */
import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { loadCallDevice } from '../../call';
import { PRODUCT_ROOT_TEST_ID, RuntimePhaseSurface } from '../../integration/composition/ProductRoot';
import { createIntegrationRuntime, type IntegrationRuntime } from '../../integration/runtime/integration-runtime';
import { bindDiagnosticsRuntime, noteDiag, noteRootTouch, T11Diagnostics } from './t11-diagnostics';
import { createExperienceWorld, readExperiencePairing, type ExperiencePairing } from './t11-experience-world';

const pathOf = (url: string): string => '/' + url.split('?')[0].split('/').slice(3).join('/');
const codeOf = (e: unknown): string => String((e as { code?: unknown })?.code ?? (e as { message?: unknown })?.message ?? e);

/** The shipped call device and fetch, observed: each native start's code and each non-2xx path are noted, nothing is changed. */
function observed(pairing: ExperiencePairing) {
  const world = createExperienceWorld(pairing);
  const device = loadCallDevice();
  const platform = device.platform;
  const engine = device.engine;
  const callDevice = {
    ...device,
    platform: platform && {
      ...platform,
      capability: () => platform.capability(),
      startCall: (options: Parameters<typeof platform.startCall>[0]) => {
        noteDiag(`startCall capability=${JSON.stringify(platform.capability())}`);
        return platform.startCall(options).then((v) => { noteDiag('startCall OK'); return v; }, (e: unknown) => { noteDiag(`startCall REJECT ${codeOf(e)}`); throw e; });
      },
      endCall: (detail: string | null) => { noteDiag(`endCall ${detail}`); return platform.endCall(detail); },
      resumeCall: () => platform.resumeCall(),
      requestRoute: (route: Parameters<typeof platform.requestRoute>[0]) => platform.requestRoute(route),
      updateCallNotification: (text: string) => platform.updateCallNotification(text),
      subscribe: (listener: Parameters<typeof platform.subscribe>[0]) => platform.subscribe((event) => { noteDiag(`lifecycle ${JSON.stringify(event).slice(0, 140)}`); listener(event); }),
    },
    engine: engine && new Proxy(engine, {
      get(target, key, receiver) {
        const value = Reflect.get(target, key, receiver) as unknown;
        if (key !== 'start' || typeof value !== 'function') return typeof value === 'function' ? (value as (...a: unknown[]) => unknown).bind(target) : value;
        return (...args: unknown[]) => (value as (...a: unknown[]) => Promise<unknown>).apply(target, args).then((v) => { noteDiag('engine.start OK'); return v; }, (e: unknown) => { noteDiag(`engine.start REJECT ${codeOf(e)}`); throw e; });
      },
    }),
  } as ReturnType<typeof loadCallDevice>;
  const httpFetch: typeof world.fetch = async (input, init) => {
    try {
      const response = await world.fetch(input, init);
      if (!response.ok) noteDiag(`http ${response.status} ${String(init?.method ?? 'GET')} ${pathOf(input)}`);
      return response;
    } catch (e) {
      noteDiag(`http THROW ${pathOf(input)} ${codeOf(e)}`);
      throw e;
    }
  };
  return { world, callDevice, httpFetch };
}

function buildRuntime(pairing: ExperiencePairing): IntegrationRuntime {
  const { world, callDevice, httpFetch } = observed(pairing);
  const built = createIntegrationRuntime({ config: world.config, authPort: world.auth, httpFetch, callDevice });
  if (!built.ok) throw new Error(`the experience runtime could not be built: ${built.phase.detail}`);
  bindDiagnosticsRuntime(built.runtime);
  return built.runtime;
}

function ExperienceRuntime({ pairing }: { readonly pairing: ExperiencePairing }) {
  const [runtime] = useState<IntegrationRuntime>(() => buildRuntime(pairing));
  useEffect(() => {
    void runtime.start();
    return () => {
      runtime.dispose();
    };
  }, [runtime]);
  return <RuntimePhaseSurface runtime={runtime} />;
}

export function T11ExperienceRoot() {
  const [pairing] = useState<ExperiencePairing | null>(() => readExperiencePairing());
  return (
    <GestureHandlerRootView style={styles.root}>
      <View style={styles.root} testID={PRODUCT_ROOT_TEST_ID} onTouchStart={noteRootTouch}>
        <StatusBar style="auto" />
        {pairing ? <ExperienceRuntime pairing={pairing} /> : <Text style={styles.unpaired}>QANDEEL iOS experience build: not paired.</Text>}
        {pairing ? <T11Diagnostics apiBaseUrl={pairing.apiBaseUrl} /> : null}
      </View>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({ root: { flex: 1 }, unpaired: { marginTop: 120, textAlign: 'center' } });
