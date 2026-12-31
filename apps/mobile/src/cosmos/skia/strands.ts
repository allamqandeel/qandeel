// R3 WP2 (AM-01, AM-08) — the relation lines of a large live world, prepared once as ONE mesh.
//
// Stroked as paths, every line set is rasterised by the processor over the whole glass on EVERY frame: a thousand topics'
// relations stopped the map under a finger. Here each line is a ribbon, as wide as its stroke with a soft half point at each
// side, its colour and light read from a small image of the sets; the graphics processor draws all of them at once, and
// nothing is computed again until the lines themselves change. A small world, the Replay and its video stroke paths as before.
import { AlphaType, BlendMode, ColorType, FilterMode, MipmapMode, Skia, TileMode, VertexMode, type SkPicture, type SkPoint, type SkRect, type SkShader, type SkVertices } from '@shopify/react-native-skia';

import { TINTS } from '../core/atmosphere';
import { TINT, type Hairlines } from '../core/stage';

/** How finely the lines follow their rung's opacity (a prepared picture takes no opacity of its own). */
export const STRAND_LIGHTS = 24;
/** Points of softness across a stroke's edge, half of it on each side; how far (points) a ribbon may leave its curve. */
const SOFT = 1; const OFF = 0.2;
const COLUMN = 4; const ROWS = 48;

/** The ribbon of each polyline, as one strip: positions, and for each the column of its set and its side. */
export function ribbonsOf(sets: readonly Hairlines[], scale: number, skip: (set: number, at: number) => boolean): { readonly xy: readonly number[]; readonly column: readonly number[] } {
  const xy: number[] = []; const column: number[] = [];
  const k = 1 / scale;
  sets.forEach((set, s) => {
    const half = ((set.width + SOFT) / 2) * k; const d = set.data;
    for (let i = 0; i < d.length; i += 1 + d[i] * 2) {
      const n = d[i];
      if (!(n >= 2)) { if (!(n >= 1)) break; continue; }
      if (skip(s, i)) continue;
      const px = (j: number) => d[i + 1 + j * 2]; const py = (j: number) => d[i + 2 + j * 2];
      // As few of its points as still follow it: the middle of the stride that is left out stays within `OFF` of the ribbon.
      let stride = 1;
      for (const wider of [2, 3, 6]) {
        if ((n - 1) % wider !== 0) break;
        const m = wider >> 1; let far = 0;
        for (let j = 0; j + wider < n; j += wider) {
          const t = m / wider;
          far = Math.max(far, Math.hypot(px(j + m) - (px(j) + (px(j + wider) - px(j)) * t), py(j + m) - (py(j) + (py(j + wider) - py(j)) * t)));
        }
        if (far > OFF * k) break;
        stride = wider;
      }
      const start = xy.length;
      for (let j = 0; j < n; j += stride) {
        const before = Math.max(0, j - stride); const after = Math.min(n - 1, j + stride);
        const dx = px(after) - px(before); const dy = py(after) - py(before); const length = Math.hypot(dx, dy) || 1;
        const nx = (-dy / length) * half; const ny = (dx / length) * half;
        // Between two ribbons the strip passes through a triangle of no size.
        if (j === 0 && start > 0) { xy.push(xy[start - 2], xy[start - 1], px(0) + nx, py(0) + ny); column.push(s, s); }
        xy.push(px(j) + nx, py(j) + ny, px(j) - nx, py(j) - ny); column.push(s, s);
      }
    }
  });
  return { xy, column };
}

/** One column per set: its colour, and across it the light its stroke has. */
function lightsOf(sets: readonly Hairlines[]): Uint8Array {
  const wide = sets.length * COLUMN; const bytes = new Uint8Array(wide * ROWS * 4);
  sets.forEach((set, s) => {
    const c = TINTS[set.tint] ?? TINTS[TINT.PALE]; const across = set.width + SOFT;
    for (let row = 0; row < ROWS; row += 1) {
      const from = Math.abs(((row + 0.5) / ROWS - 0.5) * across);
      const a = Math.round(255 * Math.min(1, set.alpha) * Math.min(1, Math.max(0, (set.width / 2 + SOFT / 2 - from) / SOFT)));
      for (let x = 0; x < COLUMN; x += 1) bytes.set([c[0], c[1], c[2], a], (row * wide + s * COLUMN + x) * 4);
    }
  });
  return bytes;
}

/** One group of lines, prepared: its mesh, the light of its sets, and where it lies. */
export interface StrandMesh { readonly mesh: SkVertices; readonly shader: SkShader; readonly bounds: readonly [number, number, number, number] }
export function strandMesh(sets: readonly Hairlines[], scale: number, skip: (set: number, at: number) => boolean, keep: <T extends { dispose?: () => void }>(made: T) => T): StrandMesh | null {
  const { xy, column } = ribbonsOf(sets, scale, skip);
  if (column.length < 3) return null;
  const sides = sets.map((_, s) => [0, ROWS].map((y) => Skia.Point((s + 0.5) * COLUMN, y)) as [SkPoint, SkPoint]);
  const points: SkPoint[] = []; const looks: SkPoint[] = [];
  let minX = Infinity; let minY = Infinity; let maxX = -Infinity; let maxY = -Infinity;
  for (let i = 0; i < column.length; i += 1) {
    const x = xy[i * 2]; const y = xy[i * 2 + 1];
    points.push({ x, y }); looks.push(sides[column[i]][i % 2]);
    if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y;
  }
  const data = keep(Skia.Data.fromBytes(lightsOf(sets)));
  const image = Skia.Image.MakeImage({ width: sets.length * COLUMN, height: ROWS, alphaType: AlphaType.Unpremul, colorType: ColorType.RGBA_8888 }, data, sets.length * COLUMN * 4);
  if (image === null) return null;
  keep(image);
  const mesh = keep(Skia.MakeVertices(VertexMode.TriangleStrip, points, looks));
  const shader = keep(image.makeShaderOptions(TileMode.Clamp, TileMode.Clamp, FilterMode.Linear, MipmapMode.None));
  return { mesh, shader, bounds: [minX, minY, maxX, maxY] };
}

/** Groups of lines as pictures, one per step of light (0: none of it … `STRAND_LIGHTS`: all of it). All of them share the meshes. */
export function strandPictures(groups: readonly StrandMesh[]): readonly SkPicture[] {
  const [minX, minY, maxX, maxY] = groups.reduce(([a, b, c, d], { bounds: g }) => [Math.min(a, g[0]), Math.min(b, g[1]), Math.max(c, g[2]), Math.max(d, g[3])], [Infinity, Infinity, -Infinity, -Infinity]);
  const bounds: SkRect = Skia.XYWHRect(minX, minY, maxX - minX, maxY - minY);
  return Array.from({ length: STRAND_LIGHTS + 1 }, (_, light) => {
    const recorder = Skia.PictureRecorder(); const canvas = recorder.beginRecording(bounds);
    if (light > 0) {
      const paint = Skia.Paint();
      paint.setBlendMode(BlendMode.Plus); paint.setAlphaf(light / STRAND_LIGHTS);
      for (const { mesh, shader } of groups) { paint.setShader(shader); canvas.drawVertices(mesh, BlendMode.Modulate, paint); }
      paint.dispose?.();
    }
    // Never released by hand: the drawing thread may still be on it for a frame. It goes with its last reader.
    const picture = recorder.finishRecordingAsPicture();
    recorder.dispose?.();
    return picture;
  });
}

/** The step of light for an opacity. */
export function strandLightOf(opacity: number): number {
  'worklet';
  return Math.max(0, Math.min(STRAND_LIGHTS, Math.round(opacity * STRAND_LIGHTS)));
}
