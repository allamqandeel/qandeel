/**
 * COSMOS-CAMERA-MOTION-UNIFICATION-01 — the "Guided view" chip: the one way back to the guided camera, in Live and in a
 * Replay. It is drawn only while the person holds the camera (the host decides when); it is the COSMOS stage's own
 * chip (the Back / Overview pill: 40-point glass pill inside a 44-point target, gold words), so it adds no new style.
 */
import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import type { ChromeLanguage } from '../../orientation-chrome';
import { guidedCameraCopy } from './copy';

export const GUIDED_CAMERA_CHIP_TEST_ID = 'qandeel-guided-camera';

const C = { glass: 'rgba(11, 13, 26, 0.62)', gold: '#ECCC8A' } as const;

export function GuidedCameraChip({ language, onPress, testID = GUIDED_CAMERA_CHIP_TEST_ID, style }: {
  readonly language: ChromeLanguage; readonly onPress: () => void; readonly testID?: string; readonly style?: StyleProp<ViewStyle>;
}) {
  const copy = guidedCameraCopy(language);
  return (
    <Pressable testID={testID} accessibilityRole="button" accessibilityLabel={copy.guidedView} accessibilityHint={copy.guidedViewHint} onPress={onPress} style={[styles.press, style]}>
      <View style={styles.chip}><Text style={styles.text}>{copy.guidedView}</Text></View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  press: { minHeight: 44, minWidth: 44, justifyContent: 'center' },
  chip: { minHeight: 40, minWidth: 44, paddingHorizontal: 14, borderRadius: 20, backgroundColor: C.glass, borderWidth: StyleSheet.hairlineWidth, borderColor: C.gold, alignItems: 'center', justifyContent: 'center' },
  text: { fontSize: 13, color: C.gold },
});
