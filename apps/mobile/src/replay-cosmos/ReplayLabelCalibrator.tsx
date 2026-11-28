/**
 * S8B-07 CP2-A.2 CP-β — K1V's platform part: the Replay label faces read from the platform and calibrated against RN's
 * own `<Text>` (record §22.9). Android only for now: the faces are fonts.xml's and the size rule is RN Android's. On any
 * other platform, and whenever anything is missing or fails (no fonts.xml family, a face that does not load, a face that
 * does not respond to `wght`), the result is `null` and the frame draws the live system weights exactly as before —
 * never a guessed weight. iOS typography is validated separately (CP-γ).
 *
 * PREPARED AHEAD, NEVER AWAITED (the PO's clarification, 2026-11-28: the Replay's accepted opening speed is protected):
 * `ReplayLabelWarmup` is mounted with the always-present Replay player, long before any Replay opens, and calibrates
 * once the JS thread is idle. The calibration's reference strings are laid out by hidden RN `<Text>` (opacity
 * 0, hidden from accessibility, no touches) and measured through `onTextLayout`; the result is held for the app's life,
 * per density and font scale. A Replay reads what is settled WHEN IT OPENS (`useReplayLabelFaces`) and keeps it for its
 * whole life: it never waits for a calibration and never switches typeface while shown.
 */
import { Skia, TextDirection, type SkTypefaceFontProvider } from '@shopify/react-native-skia';
import { File } from 'expo-file-system';
import { useEffect, useRef, useState, useSyncExternalStore, type ReactElement } from 'react';
import { PixelRatio, Platform, Text, View } from 'react-native';

import {
  ARABIC_FAMILY_TAG, CALIBRATION_REFERENCES, CALIBRATION_SIZE, LATIN_FAMILY_TAG, REPLAY_LABEL_ARABIC_FAMILY, REPLAY_LABEL_LATIN_FAMILY,
  nearestPlatformFont, otherAxes, platformFamilyFonts, replayLabelFontSize, solveCalibratedWeight,
  type ReplayLabelAxis, type ReplayLabelFaces,
} from './label-typography';

const ARABIC = /[؀-ۿ]/u;
const FONTS_XML = 'file:///system/etc/fonts.xml';
const FONTS_DIR = 'file:///system/fonts/';

/** `undefined` = not settled yet; `null` = settled on the live system weights. */
const settled = new Map<string, ReplayLabelFaces | null>();
const inFlight = new Set<string>();
const listeners = new Set<() => void>();
const keyOf = () => `${Platform.OS}|${PixelRatio.get()}|${PixelRatio.getFontScale()}`;
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
function settle(key: string, faces: ReplayLabelFaces | null): void {
  inFlight.delete(key);
  if (settled.has(key)) return;
  settled.set(key, faces);
  for (const l of [...listeners]) l();
}

/** The faces settled for this platform, density and font scale (`undefined` while a calibration is still to run). */
export function settledReplayLabelFaces(): ReplayLabelFaces | null | undefined {
  if (Platform.OS !== 'android') return null;
  return settled.get(keyOf());
}

interface LoadedFaces { readonly provider: SkTypefaceFontProvider; readonly latinAxes: ReplayLabelAxis[]; readonly arabicAxes: ReplayLabelAxis[] }

async function loadFaces(): Promise<LoadedFaces> {
  const xml = await new File(FONTS_XML).text();
  const latin = platformFamilyFonts(xml, LATIN_FAMILY_TAG);
  const arabic = platformFamilyFonts(xml, ARABIC_FAMILY_TAG);
  if (latin.length === 0 || arabic.length === 0) throw new Error('fonts.xml: no sans-serif or compact und-Arab family');
  const provider = Skia.TypefaceFontProvider.Make();
  const faces = [[nearestPlatformFont(latin, 400), REPLAY_LABEL_LATIN_FAMILY], [nearestPlatformFont(arabic, 400), REPLAY_LABEL_ARABIC_FAMILY]] as const;
  for (const [font, family] of faces) {
    if (!/^[\w.-]+$/u.test(font.file)) throw new Error('fonts.xml: unexpected font file name');
    const face = Skia.Typeface.MakeFreeTypeFaceFromData(await Skia.Data.fromURI(`${FONTS_DIR}${font.file}`));
    if (face === null) throw new Error('a label face did not load');
    provider.registerFont(face, family);
  }
  return { provider, latinAxes: otherAxes(faces[0][0]), arabicAxes: otherAxes(faces[1][0]) };
}

/** Skia's unconstrained width of `text` in the faces at `wght`, laid out as `frame.tsx` lays a label out (device px). */
function skiaWidth(loaded: LoadedFaces, text: string, axes: readonly ReplayLabelAxis[], wght: number, density: number, fontScale: number): number {
  const b = Skia.ParagraphBuilder.Make({ textDirection: ARABIC.test(text) ? TextDirection.RTL : TextDirection.LTR, maxLines: 1 }, loaded.provider);
  b.pushStyle({ fontFamilies: [REPLAY_LABEL_LATIN_FAMILY, REPLAY_LABEL_ARABIC_FAMILY], fontSize: replayLabelFontSize(CALIBRATION_SIZE, fontScale, Platform.OS, density) * density,
    fontVariations: [{ axis: 'wght', value: wght }, ...axes] });
  b.addText(text);
  const p = b.build();
  p.layout(100000 * density);
  const width = p.getMaxIntrinsicWidth() / density;
  p.dispose();
  return width;
}

async function calibrate(rnWidths: readonly number[]): Promise<ReplayLabelFaces> {
  const loaded = await loadFaces();
  const density = PixelRatio.get(); const fontScale = PixelRatio.getFontScale();
  const solve = (i: number, axes: readonly ReplayLabelAxis[]) => solveCalibratedWeight((w) => skiaWidth(loaded, CALIBRATION_REFERENCES[i].text, axes, w, density, fontScale), rnWidths[i]);
  return {
    provider: loaded.provider, families: [REPLAY_LABEL_LATIN_FAMILY, REPLAY_LABEL_ARABIC_FAMILY],
    major: { arabic: solve(0, loaded.arabicAxes), latin: solve(2, loaded.latinAxes) },
    ordinary: { arabic: solve(1, loaded.arabicAxes), latin: solve(3, loaded.latinAxes) },
    latinAxes: loaded.latinAxes, arabicAxes: loaded.arabicAxes, unit: density, platform: Platform.OS, density,
  };
}

/**
 * The faces a Replay draws in: what is settled when it opens (`null` — the live weights — if nothing is yet), held for
 * the Replay's whole life. Never waits, never switches.
 */
export function useReplayLabelFaces(enabled: boolean): ReplayLabelFaces | null {
  const [faces] = useState(() => (enabled ? settledReplayLabelFaces() ?? null : null));
  return enabled ? faces : null;
}

/**
 * The calibration, prepared ahead: mounted once with the Replay player (Android only, nothing visible), it measures the
 * references once the JS thread is idle and settles the faces for the app's life. Renders nothing once settled.
 */
export function ReplayLabelWarmup(): ReactElement | null {
  const faces = useSyncExternalStore(subscribe, settledReplayLabelFaces);
  const pending = faces === undefined;
  const [ready, setReady] = useState(false);
  const widths = useRef<(number | null)[]>(CALIBRATION_REFERENCES.map(() => null));
  const key = keyOf();
  useEffect(() => {
    if (!pending) return undefined;
    // Once the JS thread is idle (RN's replacement for the deprecated InteractionManager), never on a timer.
    const idle = requestIdleCallback(() => setReady(true));
    return () => cancelIdleCallback(idle);
  }, [pending]);
  if (!pending || !ready) return null;
  const onWidth = (i: number, width: number) => {
    if (widths.current[i] !== null || settled.has(key) || inFlight.has(key)) return;
    widths.current[i] = width;
    if (!widths.current.every((w) => w !== null)) return;
    inFlight.add(key);
    calibrate(widths.current as number[]).then((f) => settle(key, f), () => settle(key, null));
  };
  return (
    <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ position: 'absolute', left: 0, top: 0, width: 0, height: 0, overflow: 'hidden' }}>
      {CALIBRATION_REFERENCES.map((r, i) => (
        // Each reference alone on an unconstrained line (4000 wide), as the CP-α calibration measured it.
        <View key={`${r.weight}-${r.text}`} style={{ position: 'absolute', left: 0, top: 0, width: 4000, opacity: 0 }}>
          <Text allowFontScaling numberOfLines={1} onTextLayout={(e) => onWidth(i, Math.max(0, ...e.nativeEvent.lines.map((l) => l.width)))}
            style={{ alignSelf: 'flex-start', includeFontPadding: false, color: 'white', fontSize: CALIBRATION_SIZE, fontWeight: r.weight, writingDirection: ARABIC.test(r.text) ? 'rtl' : 'ltr' }}>
            {r.text}
          </Text>
        </View>
      ))}
    </View>
  );
}
