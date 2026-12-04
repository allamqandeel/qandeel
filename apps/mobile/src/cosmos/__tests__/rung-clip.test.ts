// SEMANTIC-ZOOM-RICHNESS-01, continuation round §6 (the bounded Z-10 pass): a rung that is not seen is not drawn.
// Each rung's clip is wide open exactly while its layer opacity is above 0 and empty otherwise, so Skia rejects an unseen
// rung's draws before GPU work; at any depth at most two rungs are open, and every rung that is seen is open (nothing
// that is seen changes).
jest.mock('@shopify/react-native-skia', () => ({ FilterMode: { Nearest: 0, Linear: 1 }, MipmapMode: { None: 0, Nearest: 1, Linear: 2 }, Skia: {} }));
import { RUNG_OPEN, RUNG_SHUT, rungClipOf } from '../skia/CosmosCanvas';
import { layerAlphaAt, unheldMaskOf } from '../skia/worklets';

describe('Z-10 pass — the clip of an unseen rung is empty', () => {
  const RUNGS = 5;
  const masks = [0, unheldMaskOf([true, true, false, true, true]), unheldMaskOf([true, false, true, true, false])];
  it('at every depth (and hold mask): a seen rung is open, an unseen one shut, never more than two open', () => {
    for (const mask of masks) {
      for (let d = 0; d <= RUNGS - 1 + 1e-9; d += 0.01) {
        const alphas = Array.from({ length: RUNGS }, (_, rung) => layerAlphaAt(d, RUNGS, mask, rung));
        const clips = alphas.map(rungClipOf);
        alphas.forEach((a, rung) => expect(clips[rung]).toBe(a > 0 ? RUNG_OPEN : RUNG_SHUT));
        expect(clips.filter((c) => c === RUNG_OPEN).length).toBeLessThanOrEqual(2);
        expect(clips.filter((c) => c === RUNG_OPEN).length).toBeGreaterThanOrEqual(1);
      }
    }
  });
  it('the open clip contains any glass at any rung; the shut one contains nothing', () => {
    expect(RUNG_SHUT.width * RUNG_SHUT.height).toBe(0);
    // The world extent of the glass is at most its width at the shallowest scale (1) around a camera in the far field.
    expect(RUNG_OPEN.x).toBeLessThan(-1e6); expect(RUNG_OPEN.x + RUNG_OPEN.width).toBeGreaterThan(1e6);
  });
});
