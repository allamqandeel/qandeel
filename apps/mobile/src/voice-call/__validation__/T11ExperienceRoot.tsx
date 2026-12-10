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
import { bindDiagnosticsRuntime, noteRootTouch, T11Diagnostics } from './t11-diagnostics';
import { createExperienceWorld, readExperiencePairing, type ExperiencePairing } from './t11-experience-world';

function buildRuntime(pairing: ExperiencePairing): IntegrationRuntime {
  const world = createExperienceWorld(pairing);
  const built = createIntegrationRuntime({ config: world.config, authPort: world.auth, httpFetch: world.fetch, callDevice: loadCallDevice() });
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
