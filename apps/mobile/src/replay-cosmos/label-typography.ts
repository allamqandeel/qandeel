/**
 * S8B-07 CP2-A.2 CP-β — the Replay label typography K1V (the PO's CP-α decision, 2026-11-28: K1 with option (a)), the
 * pure part. The Replay's Skia labels are drawn in the platform's own label faces at the weight the live RN labels are
 * drawn at, so a Replay label and the live COSMOS label it stands for read the same (G-text, record §22.9). Nothing here
 * is a device constant: the faces come from the platform's fonts.xml, the weight is calibrated at run time against RN's
 * own `<Text>`, and RN's text-size rule and rounding unit are the platform's.
 *
 * The platform part (reading fonts.xml, loading the faces, measuring RN `<Text>`) is `ReplayLabelCalibrator.tsx`. Live
 * COSMOS typography is not touched: these faces reach only the Replay frame (`frame.tsx`, `PLATFORM_CALIBRATED`).
 */
import type { SkTypefaceFontProvider } from '@shopify/react-native-skia';

const ARABIC = /[؀-ۿ]/u;

/** A variable-font axis coordinate, as `SkTextStyle.fontVariations` takes it (applied by the RN Skia patch, option (a)). */
export interface ReplayLabelAxis { readonly axis: string; readonly value: number }

/** The calibrated `wght` of one label class, per script. */
export interface ReplayLabelWeight { readonly latin: number; readonly arabic: number }

/** K1V's resolved faces: everything `frame.tsx` needs to draw a label in them. */
export interface ReplayLabelFaces {
  readonly provider: SkTypefaceFontProvider;
  /** The provider's family names, Latin first (the paragraph's fallback order). */
  readonly families: readonly [string, string];
  /** The live major label's weight (700) and ordinary label's (500), calibrated per script. */
  readonly major: ReplayLabelWeight;
  readonly ordinary: ReplayLabelWeight;
  /** The faces' other axes at their fonts.xml stylevalues (e.g. `opsz`), drawn with every run. */
  readonly latinAxes: readonly ReplayLabelAxis[];
  readonly arabicAxes: readonly ReplayLabelAxis[];
  /** The layout unit: the paragraph is laid out in device pixels (× density) and drawn at 1 / density. */
  readonly unit: number;
  /** The platform's text-size rule (`replayLabelFontSize`). */
  readonly platform: string;
  readonly density: number;
}

export const REPLAY_LABEL_LATIN_FAMILY = 'ReplayLabelLatin';
export const REPLAY_LABEL_ARABIC_FAMILY = 'ReplayLabelArabic';

/** A fonts.xml `<font>`: its file, nominal weight and axes. */
export interface PlatformFont { readonly file: string; readonly weight: number; readonly axes: Readonly<Record<string, number>> }

/** The fonts of the FIRST family whose opening tag matches `open` (Android's own resolution order: the first match wins). */
export function platformFamilyFonts(xml: string, open: RegExp): PlatformFont[] {
  const m = open.exec(xml);
  if (m === null) return [];
  const end = xml.indexOf('</family>', m.index);
  const body = xml.slice(m.index, end === -1 ? xml.length : end);
  const out: PlatformFont[] = [];
  for (const f of body.matchAll(/<font\b([^>]*)>([\s\S]*?)<\/font>/gu)) {
    const axes: Record<string, number> = {};
    for (const x of f[2].matchAll(/<axis\s+tag="(\w{4})"\s+stylevalue="([\d.]+)"\s*\/>/gu)) axes[x[1]] = Number(x[2]);
    out.push({ file: f[2].replace(/<axis[^>]*\/>/gu, '').trim(), weight: Number(/weight="(\d+)"/u.exec(f[1])?.[1] ?? 400), axes });
  }
  return out;
}

/** Android's label faces: Latin `sans-serif`; Arabic the first `und-Arab` `variant="compact"` family (TextView's choice). */
export const LATIN_FAMILY_TAG = /<family\s+name="sans-serif"[\s>]/u;
export const ARABIC_FAMILY_TAG = /<family\s+lang="und-Arab"\s+variant="compact"[^>]*>/u;

export function nearestPlatformFont(fonts: readonly PlatformFont[], weight: number): PlatformFont {
  return fonts.reduce((b, f) => (Math.abs(f.weight - weight) < Math.abs(b.weight - weight) ? f : b));
}

/** A face's fonts.xml axes other than `wght` (which the calibration sets). */
export function otherAxes(font: PlatformFont): ReplayLabelAxis[] {
  return Object.entries(font.axes).filter(([tag]) => tag !== 'wght').map(([axis, value]) => ({ axis, value }));
}

/**
 * RN's own text size, which the live labels obey: on Android React Native 0.86 draws a font at
 * ceil(size · scaledDensity) device pixels in float arithmetic (`TextAttributes.kt`, `TextAttributeProps.kt`); iOS draws
 * the size as given. Returned in points.
 */
export function replayLabelFontSize(pt: number, fontScale: number, platform: string, density: number): number {
  if (platform !== 'android') return pt * fontScale;
  return Math.ceil(Math.fround(Math.fround(pt) * Math.fround(density * fontScale))) / density;
}

/** Script runs for K1V's per-script weights: Arabic letters vs Latin letters / digits; neutrals join the current run. */
export function replayLabelScriptRuns(text: string): { text: string; arabic: boolean }[] {
  const runs: { text: string; arabic: boolean }[] = [];
  for (const ch of text) {
    const cls = ARABIC.test(ch) ? true : /[\p{L}\p{N}]/u.test(ch) ? false : null;
    const last = runs[runs.length - 1];
    if (last === undefined) runs.push({ text: ch, arabic: cls ?? ARABIC.test(text) });
    else if (cls === null || cls === last.arabic) last.text += ch;
    else runs.push({ text: ch, arabic: cls });
  }
  return runs;
}

/** The calibration's reference strings and size (record §22.9), laid out by RN `<Text>` at the live weights. */
export const CALIBRATION_SIZE = 40;
export const CALIBRATION_ARABIC = 'هل نتحدث عن العمل والقلق والفحوصات مع أمي؟';
export const CALIBRATION_LATIN = "Karim's call about the planning — 12 March";
export interface CalibrationReference { readonly text: string; readonly weight: '700' | '500' }
export const CALIBRATION_REFERENCES: readonly CalibrationReference[] = [
  { text: CALIBRATION_ARABIC, weight: '700' }, { text: CALIBRATION_ARABIC, weight: '500' },
  { text: CALIBRATION_LATIN, weight: '700' }, { text: CALIBRATION_LATIN, weight: '500' },
];

/**
 * The `wght` at which `widthAt` (Skia's width of the reference) equals `target` (RN's), bisected over the variable
 * font's 100 – 900. It refuses a face whose width does not grow with `wght` (the patch absent, or a static face): the
 * caller then falls back, never draws a guessed weight.
 */
export function solveCalibratedWeight(widthAt: (wght: number) => number, target: number): number {
  if (!(Number.isFinite(target) && target > 0)) throw new Error('calibration: no reference width');
  const low = widthAt(100); const high = widthAt(900);
  if (!(high > low)) throw new Error('calibration: the face does not respond to wght');
  if (target < low || target > high) throw new Error('calibration: the reference is outside the face\'s weight range');
  let lo = 100; let hi = 900;
  for (let i = 0; i < 18; i += 1) { const mid = (lo + hi) / 2; if (widthAt(mid) < target) lo = mid; else hi = mid; }
  return Math.round(((lo + hi) / 2) * 10) / 10;
}
