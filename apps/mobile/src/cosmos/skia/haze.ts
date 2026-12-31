// R3 WP2 (AM-08) — the diffuse light of one region of a large live world, prepared once as one image.
//
// Each topic's nebula is three soft discs hundreds of points across, and where hundreds of topics stand together every pixel
// of the glass was filled dozens of times on every frame (HONOR, 1,000 topics: 12 frames a second; without them, 55). The same
// discs are laid here once, exactly as they were, into an image of their region; a frame draws that image. Only the soft light
// is in it: the hot centres, the names and the relation lines stay as sharp as they were. A small world, the Replay and its
// video draw every disc as before.
import { BlendMode, FilterMode, MipmapMode, Skia, type SkImage } from '@shopify/react-native-skia';

import type { PreparedAtlas } from './prepare';

export interface Haze { readonly image: SkImage; readonly x: number; readonly y: number; readonly width: number; readonly height: number }
/** Pixels to a point of the whole-world view, and the most a side may have. */
const SHARP = 1; const LARGEST = 1536;

/** The image of these discs (their centres and widths in `discs`: x, y, width), or null where none can be made: they are then drawn. */
export function hazeOf(bodies: PreparedAtlas, discs: readonly number[], atlas: SkImage): Haze | null {
  let minX = Infinity; let minY = Infinity; let maxX = -Infinity; let maxY = -Infinity;
  for (let i = 0; i < discs.length; i += 3) {
    const r = discs[i + 2] / 2;
    minX = Math.min(minX, discs[i] - r); maxX = Math.max(maxX, discs[i] + r); minY = Math.min(minY, discs[i + 1] - r); maxY = Math.max(maxY, discs[i + 1] + r);
  }
  const width = Math.ceil((maxX - minX) * SHARP); const height = Math.ceil((maxY - minY) * SHARP);
  if (!(width > 0 && height > 0 && width <= LARGEST && height <= LARGEST)) return null;
  const surface = Skia.Surface.MakeOffscreen(width, height);
  if (surface === null) return null;
  const canvas = surface.getCanvas();
  canvas.scale(SHARP, SHARP); canvas.translate(-minX, -minY);
  const paint = Skia.Paint();
  paint.setBlendMode(BlendMode.Plus);
  canvas.drawAtlas(atlas, bodies.sprites, bodies.transforms, paint, BlendMode.Modulate, bodies.colors, { filter: FilterMode.Linear, mipmap: MipmapMode.Linear });
  surface.flush();
  const drawn = surface.makeImageSnapshot();
  // The drawing thread has a graphics context of its own: the image is handed to it as plain pixels.
  const image = drawn.makeNonTextureImage();
  drawn.dispose?.(); surface.dispose?.(); paint.dispose?.();
  return image === null ? null : { image, x: minX, y: minY, width: width / SHARP, height: height / SHARP };
}
