/**
 * S8B-07 CP2-A.2 CP-β (the PO's CP-α decisions, 2026-11-28, record §22.8 – §22.9): the Replay labels' READ-01 F2 and
 * K1V typography, and the exported video's frame schedule (B′0 reuse, the frozen-hold drift clock, the two-second
 * closing hold). Synthetic history only.
 */
import { Canvas, Skia } from '@shopify/react-native-skia';
import { Platform, Text } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import { prepareStage } from '../../cosmos/skia/prepare';
import { CLOSING_HOLD_MS, EXPORT_FPS, replayExportFrameCount, replayExportSchedule, replayExportTime, replayFrameStateKey } from '../export-schedule';
import { READ_HALO_BLUR, READ_LIFT, liftTowardWhite, replayCosmosFrame, replayFrameFacts, type ReplayCosmosScene } from '../frame';
import {
  ARABIC_FAMILY_TAG, LATIN_FAMILY_TAG, nearestPlatformFont, otherAxes, platformFamilyFonts, replayLabelFontSize, replayLabelScriptRuns, solveCalibratedWeight,
  type ReplayLabelFaces,
} from '../label-typography';
import { ReplayLabelWarmup, useReplayLabelFaces } from '../ReplayLabelCalibrator';
import { buildReplayCosmosTimeline, UNRECORDED_AVAILABILITY, type ReplayCosmosAvailability, type ReplayCosmosMomentInput, type ReplayCosmosTimeline } from '../timeline';
import { VIEW, sceneOf } from '../__fixtures__/synthetic-history';

// Six text-presented moments of 4 s, as replay-cosmos.test.ts; `at` gives each moment's recorded availability.
const typed = (at: number | null): ReplayCosmosAvailability => (at === null ? UNRECORDED_AVAILABILITY : { kind: 'RECORDED', atMs: at });
const moments = (at: (ordinal: number, start: number) => number | null): ReplayCosmosMomentInput[] =>
  [1, 2, 3, 4, 5, 6].map((ordinal) => ({ ordinal, tc: ordinal, windowStartMs: (ordinal - 1) * 4000, windowEndMs: ordinal * 4000, completeAtMs: (ordinal - 1) * 4000, availability: typed(at(ordinal, (ordinal - 1) * 4000)) }));
const built = (input: ReplayCosmosMomentInput[]): ReplayCosmosTimeline => {
  const r = buildReplayCosmosTimeline(input, { kind: 'FULL' }, { fps: 30, mode: 'UNESTABLISHED_PRESENTATION_GUARDS_ONLY' });
  if (!r.ok) throw new Error(r.reason);
  return r.timeline;
};
const prepared = (scene: ReplayCosmosScene): ReplayCosmosScene => ({
  ...scene,
  stages: new Map([...scene.stages].map(([o, s]) => [o, { stage: s.stage, prepared: prepareStage(s.stage.list) }])),
  empty: { stage: scene.empty.stage, prepared: prepareStage(scene.empty.stage.list) },
});
const IMAGE = { width: () => 1024, height: () => 1024 } as never;
const IMAGES = { deep: IMAGE, gas: IMAGE, veil: IMAGE, atlas: IMAGE };

interface Node { readonly type: string; readonly props: Record<string, unknown>; readonly children: Node[] | null }
function rendered(scene: ReplayCosmosScene, t: number, driftMs?: number): Node {
  let root: ReactTestRenderer | undefined;
  act(() => { root = create(<Canvas>{driftMs === undefined ? replayCosmosFrame(scene, IMAGES, t, VIEW.width, VIEW.height) : replayCosmosFrame(scene, IMAGES, t, VIEW.width, VIEW.height, true, driftMs)}</Canvas>); });
  const json = root!.toJSON() as unknown as Node;
  act(() => root!.unmount());
  return json;
}
const walk = (n: Node | null, out: Node[] = [], parent: Node | null = null, parents = new Map<Node, Node | null>()): Node[] => {
  if (n === null || typeof n !== 'object') return out;
  out.push(n); parents.set(n, parent);
  for (const c of n.children ?? []) walk(c, out, n, parents);
  return out;
};
interface StandInRun { readonly text: string; readonly style: Record<string, any> }
interface StandInParagraph { readonly text: string; readonly runs: StandInRun[]; readonly layoutWidth: number | null; readonly provider: unknown }
const paragraphs = (n: Node) => walk(n).filter((x) => x.props.skiaElement === 'Paragraph');

// A frame time with every label drawn (the reveal complete, the topics known).
const tl = built(moments((_, start) => start + 1500));
const T = 23_000;

describe('READ-01 F2: every Replay label lifted toward white (its hue kept) under the thin dark halo', () => {
  const realColor = Skia.Color;
  beforeAll(() => { (Skia as { Color: unknown }).Color = (c: string) => (c.startsWith('rgba') ? Float32Array.of(2 / 255, 3 / 255, 10 / 255, 0.95) : Float32Array.of(0.2, 0.4, 0.8, 1)); });
  afterAll(() => { (Skia as { Color: unknown }).Color = realColor; });

  it('lifts each channel 60 % of the way to white, alpha kept', () => {
    const c = liftTowardWhite('#3366cc', READ_LIFT);
    expect(READ_LIFT).toBe(0.6);
    expect(Array.from(c).map((x) => +x.toFixed(4))).toEqual([0.68, 0.76, 0.92, 1]);
  });

  it('the live weights path: one run, 700 / 500, lifted colour, [halo, halo, glow], laid out at 240 pt and placed as before', () => {
    const scene = prepared({ ...sceneOf(tl), typography: 'SYSTEM_LIVE_WEIGHTS' });
    const els = paragraphs(rendered(scene, T));
    expect(els.length).toBeGreaterThan(0);
    for (const el of els) {
      const p = el.props.paragraph as StandInParagraph;
      expect(p.runs).toHaveLength(1);
      const s = p.runs[0].style;
      expect(s.fontVariations).toBeUndefined();
      expect([700, 500]).toContain(s.fontStyle.weight);
      expect(+s.color[0].toFixed(4)).toBe(0.68);
      expect(s.shadows.map((x: { blurRadius: number }) => x.blurRadius)).toEqual([READ_HALO_BLUR, READ_HALO_BLUR, s.fontStyle.weight === 700 ? 12 : 7]);
      expect(p.layoutWidth).toBe(240);
      expect(el.props.width).toBe(240);
    }
  });

  it('PLATFORM_CALIBRATED without faces draws exactly the live weights path', () => {
    const live = paragraphs(rendered(prepared({ ...sceneOf(tl), typography: 'SYSTEM_LIVE_WEIGHTS' }), T)).map((e) => JSON.stringify((e.props.paragraph as StandInParagraph).runs));
    const none = paragraphs(rendered(prepared({ ...sceneOf(tl), typography: 'PLATFORM_CALIBRATED', faces: null }), T)).map((e) => JSON.stringify((e.props.paragraph as StandInParagraph).runs));
    expect(none).toEqual(live);
  });
});

describe('K1V: the platform faces at the calibrated weight, one run per script, in device pixels', () => {
  const FACES: ReplayLabelFaces = {
    provider: { __standIn: 'SkTypefaceFontProvider' } as never, families: ['ReplayLabelLatin', 'ReplayLabelArabic'],
    major: { latin: 515.9, arabic: 513.2 }, ordinary: { latin: 377.1, arabic: 375.6 },
    latinAxes: [{ axis: 'opsz', value: 900 }], arabicAxes: [], unit: 3.25, platform: 'android', density: 3.25,
  };
  const scene = prepared({ ...sceneOf(tl), typography: 'PLATFORM_CALIBRATED', faces: FACES });

  it('draws every script run at its own calibrated wght, with the face\'s other axes, sized by RN\'s rule × the unit', () => {
    // The first frame on which the mixed-script label is drawn.
    const at = Array.from({ length: 49 }, (_, i) => i * 500).find((t) => paragraphs(rendered(scene, t)).some((e) => (e.props.paragraph as StandInParagraph).text === 'السفر 2026'));
    expect(at).toBeDefined();
    const els = paragraphs(rendered(scene, at!));
    for (const el of els) {
      const p = el.props.paragraph as StandInParagraph;
      expect(p.provider).toBe(FACES.provider);
      expect(p.runs.map((r) => r.text).join('')).toBe(p.text);
      for (const run of p.runs) {
        const arabic = /[؀-ۿ]/u.test(run.text);
        const cls = run.style.fontStyle.weight === 700 ? FACES.major : FACES.ordinary;
        expect(run.style.fontVariations).toEqual([{ axis: 'wght', value: arabic ? cls.arabic : cls.latin }, ...(arabic ? [] : FACES.latinAxes)]);
        expect(run.style.fontFamilies).toEqual(['ReplayLabelLatin', 'ReplayLabelArabic']);
        expect(run.style.shadows[0].blurRadius).toBeCloseTo(READ_HALO_BLUR * 3.25, 9);
      }
      expect(p.layoutWidth).toBeCloseTo(240 * 3.25, 9);
      expect(el.props.width).toBeCloseTo(240 * 3.25, 9);
      expect(el.props.x).toBe(0);
    }
    // 'السفر 2026': the digits are a Latin run of their own; the space joins the Arabic run.
    const mixed = els.map((e) => e.props.paragraph as StandInParagraph).find((p) => p.text === 'السفر 2026')!;
    expect(mixed.runs.map((r) => r.text)).toEqual(['السفر ', '2026']);
  });

  it('places the device-pixel paragraph at the label\'s point position, drawn at 1 / density', () => {
    const tree = rendered(scene, T);
    const groups = walk(tree).filter((g) => g.props.skiaElement === 'Group' && (g.children ?? []).some((c) => c.props.skiaElement === 'Paragraph'));
    expect(groups.length).toBeGreaterThan(0);
    for (const g of groups) expect((g.props.transform as Record<string, number>[])[2]).toEqual({ scale: 1 / 3.25 });
  });
});

describe('the label typography, pure', () => {
  const XML = `<familyset>
  <family name="sans-serif">
    <font weight="100" style="normal">SansVF.ttf<axis tag="wght" stylevalue="100"/><axis tag="opsz" stylevalue="900"/></font>
    <font weight="400" style="normal">SansVF.ttf<axis tag="wght" stylevalue="400"/><axis tag="opsz" stylevalue="900"/></font>
    <font weight="700" style="normal">SansVF.ttf<axis tag="wght" stylevalue="700"/><axis tag="opsz" stylevalue="900"/></font>
  </family>
  <family name="sans-serif-condensed"><font weight="400">Condensed.ttf</font></family>
  <family lang="und-Arab" variant="elegant"><font weight="400">Elegant.ttf</font></family>
  <family lang="und-Arab" variant="compact"><font weight="400" style="normal">ArabicUIVF.ttf<axis tag="wght" stylevalue="400"/></font></family>
  <family lang="und-Arab" variant="compact"><font weight="400">Second.ttf</font></family>
</familyset>`;

  it('resolves the first sans-serif and the first compact und-Arab family from fonts.xml, with their axes', () => {
    const latin = platformFamilyFonts(XML, LATIN_FAMILY_TAG);
    expect(latin.map((f) => f.weight)).toEqual([100, 400, 700]);
    expect(nearestPlatformFont(latin, 400)).toEqual({ file: 'SansVF.ttf', weight: 400, axes: { wght: 400, opsz: 900 } });
    expect(otherAxes(nearestPlatformFont(latin, 400))).toEqual([{ axis: 'opsz', value: 900 }]);
    const arabic = platformFamilyFonts(XML, ARABIC_FAMILY_TAG);
    expect(arabic.map((f) => f.file)).toEqual(['ArabicUIVF.ttf']);
    expect(platformFamilyFonts('<familyset/>', LATIN_FAMILY_TAG)).toEqual([]);
  });

  it('follows RN Android\'s ceil(size · scaledDensity) px; iOS draws the size as given', () => {
    expect(replayLabelFontSize(14.22, 1, 'android', 3.25) * 3.25).toBe(47);
    expect(replayLabelFontSize(14, 1.15, 'android', 3)).toBe(Math.ceil(Math.fround(14) * Math.fround(3 * 1.15)) / 3);
    expect(replayLabelFontSize(14.22, 1.2, 'ios', 3)).toBeCloseTo(17.064, 9);
  });

  it('splits script runs: Arabic letters, Latin letters and digits; neutrals join the current run', () => {
    expect(replayLabelScriptRuns('العمل 2026 Family')).toEqual([{ text: 'العمل ', arabic: true }, { text: '2026 Family', arabic: false }]);
    expect(replayLabelScriptRuns('— العمل')).toEqual([{ text: '— العمل', arabic: true }]);
    expect(replayLabelScriptRuns('Karim')).toEqual([{ text: 'Karim', arabic: false }]);
  });

  it('bisects wght to the RN width, and refuses a face that does not respond (never a guessed weight)', () => {
    const width = (w: number) => 700 + w * 0.2;
    expect(solveCalibratedWeight(width, 700 + 513.2 * 0.2)).toBeCloseTo(513.2, 1);
    expect(() => solveCalibratedWeight(() => 800, 800)).toThrow(/does not respond/u);
    expect(() => solveCalibratedWeight(width, 2000)).toThrow(/outside/u);
    expect(() => solveCalibratedWeight(width, Number.NaN)).toThrow(/no reference width/u);
  });
});

describe('the calibrator: prepared ahead, never holding or switching a Replay', () => {
  function Probe(props: { readonly enabled: boolean; readonly seen: (v: unknown) => void }) {
    props.seen(useReplayLabelFaces(props.enabled));
    return null;
  }
  const realOS = Platform.OS;
  afterEach(() => { (Platform as { OS: string }).OS = realOS; });
  // RN's runtime provides requestIdleCallback; jest does not, so the test stands one in (idle = the next macrotask).
  const g = globalThis as { requestIdleCallback?: unknown; cancelIdleCallback?: unknown };
  beforeAll(() => { g.requestIdleCallback = (cb: () => void) => setTimeout(cb, 0); g.cancelIdleCallback = (id: ReturnType<typeof setTimeout>) => clearTimeout(id); });
  afterAll(() => { delete g.requestIdleCallback; delete g.cancelIdleCallback; });

  it('off Android a Replay draws the live weights at once, and the warm-up mounts nothing', () => {
    expect(Platform.OS).not.toBe('android');
    const seen: unknown[] = [];
    let root: ReactTestRenderer | undefined;
    act(() => { root = create(<><Probe enabled seen={(v) => seen.push(v)} /><ReplayLabelWarmup /></>); });
    expect(seen[0]).toBeNull();
    expect(root!.toJSON()).toBeNull();
    act(() => root!.unmount());
  });

  it('on Android: a Replay opened before the faces settle is drawn at once in the live weights and keeps them; the warm-up measures hidden references once idle and then unmounts', async () => {
    (Platform as { OS: string }).OS = 'android';
    const seen: unknown[] = [];
    let replay: ReactTestRenderer | undefined;
    act(() => { replay = create(<Probe enabled seen={(v) => seen.push(v)} />); });
    expect(seen[0]).toBeNull(); // not undefined: the first frame never waits
    let warm: ReactTestRenderer | undefined;
    act(() => { warm = create(<ReplayLabelWarmup />); });
    expect(warm!.toJSON()).toBeNull(); // nothing until the JS thread is idle
    await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
    const texts = warm!.root.findAllByType(Text);
    expect(texts).toHaveLength(4);
    const outer = warm!.toJSON() as unknown as Node;
    expect(outer.props.importantForAccessibility).toBe('no-hide-descendants');
    expect(outer.props.accessibilityElementsHidden).toBe(true);
    expect(outer.props.pointerEvents).toBe('none');
    // The references measured: the calibration runs (here no platform fonts load, so it settles on the live weights).
    await act(async () => {
      texts.forEach((t, i) => t.props.onTextLayout({ nativeEvent: { lines: [{ width: 500 + i }] } }));
      await new Promise((r) => setTimeout(r, 0));
    });
    expect(warm!.toJSON()).toBeNull();
    act(() => replay!.update(<Probe enabled seen={(v) => seen.push(v)} />));
    expect(seen.every((v) => v === null)).toBe(true);
    act(() => { replay!.unmount(); warm!.unmount(); });
  });
});

describe('the exported video\'s schedule: causal, B′0 reuse, frozen holds, the two-second closing hold', () => {
  // Moment 6's knowledge is recorded at the presentation's end (24 s): the closing knowledge, drawn only at t ≥ 24 s.
  const closingTl = built(moments((ordinal, start) => (ordinal === 6 ? 24_000 : start + 1500)));
  const scene = sceneOf(closingTl);
  const frames = [...replayExportSchedule(scene)];
  const step = 1000 / EXPORT_FPS;

  it('is every content frame on the 30 fps grid, then exactly two seconds of closing frames', () => {
    expect(closingTl.closing).toEqual([6]);
    expect(frames).toHaveLength(replayExportFrameCount(closingTl.durationMs));
    expect(frames).toHaveLength(720 + (CLOSING_HOLD_MS * EXPORT_FPS) / 1000);
    expect(frames.map((f) => f.index)).toEqual(frames.map((_, i) => i));
    for (const f of frames.slice(0, 720)) { expect(f.t).toBe((f.index * 1000) / 30); expect(f.closing).toBe(false); }
    const closing = frames.slice(720);
    expect(closing[0].t).toBe(closingTl.durationMs);
    expect(closing.every((f, j) => f.closing && f.t === closingTl.durationMs + j * step)).toBe(true);
    expect(replayExportTime(closingTl.durationMs, 720)).toBe(closingTl.durationMs);
  });

  it('never discloses knowledge before its disclosure, and the closing knowledge never before the end', () => {
    for (const f of frames) {
      const s = closingTl.steps.find((x) => x.ordinal === f.facts.knowledge);
      if (s !== undefined) expect(s.atMs).toBeLessThanOrEqual(f.t);
      if (f.t < closingTl.durationMs) expect(f.facts.knowledge).not.toBe(6);
      else expect(f.facts.knowledge).toBe(6);
      expect(f.facts).toEqual(replayFrameFacts(scene, f.t));
    }
  });

  it('reuses a frame exactly when its whole state equals the previous one, and draws every change', () => {
    let reused = 0;
    for (let i = 1; i < frames.length; i += 1) {
      const same = replayFrameStateKey(frames[i].facts) === replayFrameStateKey(frames[i - 1].facts);
      expect(frames[i].reuse).toBe(same);
      // Independently of the key: a reused frame's every fact but t is the previous frame's (camera, knowledge, mix…).
      if (frames[i].reuse) expect({ ...frames[i].facts, t: 0 }).toEqual({ ...frames[i - 1].facts, t: 0 });
      else expect({ ...frames[i].facts, t: 0 }).not.toEqual({ ...frames[i - 1].facts, t: 0 });
      if (same) reused += 1;
    }
    expect(frames[0].reuse).toBe(false);
    expect(reused).toBeGreaterThan(0);
    // The closing hold: the end's map drawn once, then held.
    expect(frames.slice(721).every((f) => f.reuse)).toBe(true);
  });

  it('advances the drift clock one frame per drawn frame only: frozen in a hold, never ahead of presentation time', () => {
    expect(frames[0].driftMs).toBe(0);
    for (let i = 1; i < frames.length; i += 1) {
      const d = frames[i].driftMs - frames[i - 1].driftMs;
      expect(d).toBeCloseTo(frames[i].reuse ? 0 : step, 9);
      expect(frames[i].driftMs).toBeLessThanOrEqual(frames[i].t + 1e-9);
    }
  });

  it('the frame drawn at the drift clock equal to t is the app\'s frame; another drift clock moves the atmosphere only', () => {
    const p = prepared(sceneOf(tl));
    expect(JSON.stringify(rendered(p, T, T))).toBe(JSON.stringify(rendered(p, T)));
    const frozen = rendered(p, T, T - 5000); const app = rendered(p, T);
    expect(JSON.stringify(frozen)).not.toBe(JSON.stringify(app));
    // The labels (their paragraphs and positions) are identical: only the atmosphere's drift differs.
    const labels = (n: Node) => JSON.stringify(paragraphs(n).map((e) => ({ x: e.props.x, y: e.props.y, text: (e.props.paragraph as StandInParagraph).text })));
    expect(labels(frozen)).toBe(labels(app));
    expect(paragraphs(app).length).toBeGreaterThan(0);
  });
});
