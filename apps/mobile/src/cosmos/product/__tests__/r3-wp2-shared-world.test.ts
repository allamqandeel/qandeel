/**
 * @jest-environment node
 */
// R3 WP2 (the contract's Q5; `QAN-BL-VIS-01`): a Shared World past four hundred places. Every one is served to the map, drawn when
// the camera is there and touched; its parts laid side by side are the drawing the whole World makes.
import { viewportEnvelope } from '../../../map/camera';
import type { SharedFieldEntry } from '../../../runtime-entry';
import { createSharedFieldController } from '../../../shared-world/field/shared-field-controller';
import { sharedScene } from '../../core/adapters';
import { compileStage, type StageLayer } from '../../core/stage';
import { ORIGIN } from '../owner-core';
import { createSharedCosmosOwner } from '../owners/shared';
import { WHOLE_UP_TO, createWorldWindow } from '../world-window';

const WORLD = '10000000-0000-4000-8000-00000000000a';
const places = (count: number): SharedFieldEntry[] => {
  const side = Math.ceil(Math.sqrt(count));
  return Array.from({ length: count }, (_, i) => ({
    id: `20000000-0000-4000-8000-${i.toString().padStart(12, '0')}`, meaning: `رأي منى: معنى ${i}`, region: `r${i % 9}`,
    address: { x: BigInt(((i % side) - side / 2) * 380_000 + ((i * 7919) % 90_000)), y: BigInt((Math.floor(i / side) - side / 2) * 380_000) },
  }) as unknown as SharedFieldEntry);
};
const GLASS = viewportEnvelope(412, 915, { top: 0, bottom: 0 })!;
const drawn = (layer: StageLayer): string[] => {
  const out: string[] = [];
  for (const l of layer.tiles ?? [layer]) {
    for (let i = 0; i < l.sprites.length; i += 7) out.push(l.sprites.slice(i, i + 7).join(','));
    for (const line of l.lines) out.push(`${line.tint}:${line.alpha}:${line.width}:${line.data.join(',')}`);
  }
  return out.sort();
};

describe('a Shared World of many places', () => {
  const entries = places(1200);
  it.each([[null], [entries[617].id]])('its parts are the whole drawing, at every distance (chosen: %s)', (chosen) => {
    const scene = sharedScene(entries, chosen, true, ORIGIN, 3); const whole = compileStage(scene);
    const window = createWorldWindow({ onGrown: () => undefined, later: () => () => undefined });
    for (const rung of [0, 1, 2]) {
      // One glass wide enough for the whole World at that distance: every part of it is on the glass.
      window.setGlass({ width: 400_000, height: 400_000, focusX: 200_000, focusY: 200_000 }); window.look({ cx: 0, cy: 0, scale: 8 ** rung });
      const layer = window.layer(scene, rung)!;
      expect(drawn(layer)).toEqual(drawn(whole.layers[rung]));
      expect(layer.hits).toEqual(whole.layers[rung].hits);
      expect([...layer.labels].map((l) => l.id)).toEqual(whole.layers[rung].labels.map((l) => l.id));
    }
    window.dispose();
  });

  it('choosing another place, or its sources arriving, changes the parts that show it and no other', () => {
    const window = createWorldWindow({ onGrown: () => undefined, later: () => () => undefined });
    const near = entries[617];
    window.look({ cx: Number(near.address.x) / 8192, cy: -Number(near.address.y) / 8192, scale: 64 });
    const before = window.layer(sharedScene(entries, near.id, true, ORIGIN), 2)!;
    const counted = window.layer(sharedScene(entries, near.id, true, ORIGIN, 5), 2)!;
    expect(counted).not.toBe(before);
    expect(drawn(counted).length).toBe(drawn(before).length + 5);
    window.dispose();
  });

  it('the owner shows the first place and the last, prepares only what is near, and opens either', async () => {
    const controller = createSharedFieldController({
      transport: { field: () => Promise.resolve({ kind: 'READ', entries }), place: () => Promise.resolve({ kind: 'UNAVAILABLE' }) }, isCurrent: () => true,
    });
    const owner = createSharedCosmosOwner(controller, 'ar');
    owner.setGlass(GLASS);
    controller.open(WORLD); await new Promise((r) => { setTimeout(r, 0); });
    const at = owner.getSnapshot();
    expect(at).toMatchObject({ world: 'SHARED', status: 'READY', entityCount: 1200 });
    expect(at.list.horizon).toEqual(compileStage(sharedScene(entries, null, true, ORIGIN)).horizon);
    expect(at.list.layers[1].hits).toHaveLength(1200);
    for (const place of [entries[0], entries[1199]]) {
      owner.focus(place.id);
      const s = owner.getSnapshot();
      expect(s).toMatchObject({ focusId: place.id, rung: 2 });
      expect(s.list.layers[2].labels.map((l) => l.id)).toContain(place.id);
      expect(drawn(s.list.layers[2]).length).toBeLessThan(400);
    }
    owner.dispose(); controller.retire();
  });

  it('a World of up to that many is drawn whole, as it always was', () => {
    const window = createWorldWindow({ onGrown: () => undefined });
    expect(window.layer(sharedScene(places(WHOLE_UP_TO), null, true, ORIGIN), 0)).toBeNull();
    window.dispose();
  });
});
