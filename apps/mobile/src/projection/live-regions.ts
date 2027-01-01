/**
 * R3 WP2 (AM-02) - which part of the world's knowledge this phone asks for, ahead of the person.
 *
 * Every topic's place and name is always here (the light index); what is KNOWN in a topic is asked for by region. A region
 * is far larger than the glass that will show it: at the whole-world view it is what the glass holds, so wherever the
 * person zooms is ready; closer in it is several glasses each way, laid ahead of the way the camera is moving. The camera's
 * destination is asked for before it travels. The last regions stay with it, so going back finds what one had just seen.
 * It decides nothing about what exists or is drawn: a topic outside every region is drawn, and known not to be known yet.
 */
import { decodeCameraIntent } from '../map/camera';
import { isSemanticDepth, SEMANTIC_DEPTHS, type CameraIntent } from '../state';
import type { MapRegion } from './map-parts';

/** Canonical units in one point of the whole-world view (the default scale). */
const UNITS = 8192;
const LIMIT = 10n ** 17n;
/** Half a region, in whole-world points: what a glass holds from afar; closer in, some three glasses each way. */
const FAR_HALF = { x: 220, y: 450 } as const;
const NEAR_HALF = { x: 170, y: 240 } as const;
/** How much of what a view may reach must still be inside a region before the next one is asked for. */
const REACH = { far: 0.55, near: 1.6 } as const;
const KEPT_REGIONS = 3;

/** Where the camera rests, in whole-world points from the world's origin, and its step of the five. */
export interface MapLook { readonly x: number; readonly y: number; readonly rung: number }

const units = (points: number): bigint => {
  const n = BigInt(Math.round(points * UNITS));
  return n > LIMIT ? LIMIT : n < -LIMIT ? -LIMIT : n;
};
const about = (x: number, y: number, half: { readonly x: number; readonly y: number }): MapRegion =>
  [units(x - half.x), units(y - half.y), units(x + half.x), units(y + half.y)];
const holds = (region: MapRegion, need: MapRegion): boolean => region[0] <= need[0] && region[1] <= need[1] && region[2] >= need[2] && region[3] >= need[3];

/** What a view resting there needs around it before it is moved again. */
const needed = (look: MapLook): MapRegion => {
  const shown = 1 / Math.pow(8, look.rung);
  const reach = look.rung === 0 ? REACH.far : REACH.near * shown;
  return about(look.x, look.y, { x: FAR_HALF.x * reach, y: FAR_HALF.y * reach });
};
const regionOf = (look: MapLook, from: MapLook | null): MapRegion => {
  const half = look.rung === 0 ? FAR_HALF : NEAR_HALF;
  // Ahead of the movement: up to a third of the region is moved to the side the camera is going to.
  const lead = (now: number, before: number, reach: number) => Math.max(-reach / 3, Math.min(reach / 3, now - before));
  const ahead = from === null || from.rung !== look.rung ? { x: 0, y: 0 } : { x: lead(look.x, from.x, half.x), y: lead(look.y, from.y, half.y) };
  return about(look.x + ahead.x, look.y + ahead.y, half);
};

/** Where a canonical camera rests, or null when it cannot be read. */
export function lookOf(camera: CameraIntent): MapLook | null {
  const decoded = decodeCameraIntent(camera);
  if (!decoded.ok) return null;
  // The world's vertical axis points up and a screen's down; a region is a rectangle of the world, so it is named in the world's own axes.
  return { x: Number(decoded.camera.anchor.x) / UNITS, y: Number(decoded.camera.anchor.y) / UNITS, rung: isSemanticDepth(camera.depth) ? SEMANTIC_DEPTHS.indexOf(camera.depth) : 0 };
}

export const coversLook = (regions: readonly MapRegion[], look: MapLook): boolean => { const need = needed(look); return regions.some((region) => holds(region, need)); };

export interface RegionPlanner {
  /** The regions to ask for with the camera resting there. */
  look(at: MapLook): readonly MapRegion[];
  /** The regions to ask for before the camera travels there: the destination joins what is already around. */
  ahead(to: MapLook): readonly MapRegion[];
}

export function createRegionPlanner(): RegionPlanner {
  let regions: readonly MapRegion[] = [];
  let last: MapLook | null = null;
  const include = (at: MapLook, from: MapLook | null) => {
    const holding = regions.find((region) => holds(region, needed(at)));
    // The region in use is the newest: the one left longest ago is the one let go.
    regions = [holding ?? regionOf(at, from), ...regions.filter((region) => region !== holding)].slice(0, KEPT_REGIONS);
    return regions;
  };
  return {
    look(at) {
      const from = last;
      last = at;
      return include(at, from);
    },
    ahead: (to) => include(to, null),
  };
}
