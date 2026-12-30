// R3 WP1 device round — the iPhone round app's entry. VALIDATION ONLY; this build-only branch never merges.
// The S8B-06 CP3 proof app (the PRODUCTION runtime and call, synthetic person, free fake providers), reached over the home
// network: its server's address is read from `andeel-experience.json`, placed in the app on the owner's PC after the build.
import { registerRootComponent } from 'expo';
import { Text, View } from 'react-native';
import { File, Paths } from 'expo-file-system';

function pairedBase(): string | null {
  try {
    const file = new File(Paths.bundle, 'andeel-experience.json');
    if (!file.exists) return null;
    const base = (JSON.parse(file.textSync()) as { apiBaseUrl?: unknown }).apiBaseUrl;
    return typeof base === 'string' && /^https:\/\/[^/]+$/u.test(base) ? base : null;
  } catch {
    return null;
  }
}

const base = pairedBase();
if (base === null) {
  registerRootComponent(() => <View style={{ marginTop: 120 }}><Text style={{ textAlign: 'center' }}>ANDEEL R3 WP1 build: not paired.</Text></View>);
} else {
  // Before the proof modules load: they read their server's address once.
  (globalThis as { __andeelProofBase?: string }).__andeelProofBase = base;
  const { R3Wp1IosRoot } = require('./R3Wp1IosRoot') as typeof import('./R3Wp1IosRoot');
  registerRootComponent(R3Wp1IosRoot);
}
