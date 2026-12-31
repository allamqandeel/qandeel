/**
 * R3 WP3 (contract v2 §5.1) — leaving for the phone's own settings and coming back. iOS closes the app when a permission or
 * its language changes there, so what the person was in is written down before they leave: the next opening is their return.
 */
import { Linking } from 'react-native';

let beforeLeaving: (() => Promise<unknown>) | null = null;

/** The integration owner's one hook; null when nobody is signed in. */
export function onLeavingForSettings(remember: (() => Promise<unknown>) | null): void {
  beforeLeaving = remember;
}

export async function openPhoneSettings(): Promise<void> {
  await beforeLeaving?.().catch(() => undefined);
  await Linking.openSettings();
}
