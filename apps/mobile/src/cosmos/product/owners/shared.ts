/**
 * COSMOS-INT-01 Slice B — a Shared World's owner: the COSMOS stage over the PRODUCTION `SharedFieldController` the
 * Shared area created (SHARED-VIS-01), opened and will retire. Every act goes to that controller; every answer is read
 * back. A Shared place carries no category the client may show: its dye comes from its own identity and groups
 * nothing; members and ANDEEL are not drawn (D6). The focused place's served source count is its motes.
 */

import type { ChromeLanguage } from '../../../orientation-chrome';
import type { SharedFieldController } from '../../../shared-world/field/shared-field-controller';
import { sharedScene } from '../../core/adapters';
import { boundsOf, buildBaseLayer, compileStage, horizonOf, layerDigest, type SceneInput, type Stage } from '../../core/stage';
import { ORIGIN, cosmosCameraOf, createFieldOwner, emitter, memo, viewOf, type CosmosWorldOwner } from '../owner-core';
import { createWorldWindow } from '../world-window';

export function createSharedCosmosOwner(controller: SharedFieldController, language: ChromeLanguage): CosmosWorldOwner {
  const rtl = language === 'ar';
  /** The served panel's real source count, once served: the motes about the focused place. */
  const motes = () => {
    const panel = controller.getState().focus?.panel;
    return panel?.status === 'SERVED' ? panel.place.sources.length : undefined;
  };
  /** R3 WP2 (`QAN-BL-VIS-01`): a World of many places is drawn as the parts of it near the camera; a small one whole, as before. */
  const grown = emitter();
  const window = createWorldWindow({ onGrown: grown.emit });
  let looked: unknown = null;
  const scene = memo<readonly unknown[], SceneInput>(() => {
    const state = controller.getState();
    return sharedScene(state.entries, state.focus?.id ?? null, rtl, ORIGIN, motes());
  });
  const compiled = memo<readonly unknown[], Stage>(() => {
    const state = controller.getState();
    const input = scene([state.entries, state.focus?.id ?? null, motes()]);
    if (window.layer(input, 0) === null) return compileStage(input);
    const layers = [0, 1, 2].map((rung) => window.layer(input, rung) ?? buildBaseLayer(input, rung));
    const bounds = boundsOf(input.entities);
    return { world: 'SHARED', layers, bounds, horizon: horizonOf(bounds), fringe: 0, digest: layers.map(layerDigest).join('') };
  });
  const owner = createFieldOwner({
    world: 'SHARED',
    read: () => {
      const state = controller.getState();
      return { status: state.status, entries: state.entries, camera: state.camera, focusId: state.focus?.id ?? null };
    },
    subscribe: (listener) => { const offs = [controller.subscribe(listener), grown.subscribe(listener)]; return () => { for (const off of offs) off(); }; },
    setEnvelope: (envelope) => { window.setGlass(viewOf(envelope)); controller.setEnvelope(envelope); },
    pan: (tx, ty) => controller.pan(tx, ty),
    step: (direction, focal) => controller.step(direction, focal),
    tapField: (x, y) => controller.tapField(x, y),
    focus: (id) => controller.focus(id),
    back: () => controller.back(),
    compile: () => {
      const state = controller.getState();
      if (state.camera !== null && state.camera !== looked) { looked = state.camera; window.look(cosmosCameraOf(state.camera)); }
      return compiled([state.entries, state.focus?.id ?? null, motes(), window.revision()]);
    },
    labelOf: (id) => controller.getState().entries.find((e) => e.id === id)?.meaning ?? '',
  }, rtl);
  return {
    ...owner,
    look: (camera) => { if (window.look(camera)) grown.emit(); },
    cover: (cameras, ready) => window.cover(cameras, ready),
    dispose: () => { window.dispose(); owner.dispose(); grown.clear(); },
  };
}
