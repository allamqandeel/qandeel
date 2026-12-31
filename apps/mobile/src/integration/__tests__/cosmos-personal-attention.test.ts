/**
 * INTEL-LIVE-01 CP2 (D-5) — the Personal owner folds the running call's provisional attention into its stage: a subject on
 * one of the person's Threads glows that body, any other is an ember; the stage changes with each development (digest)
 * and returns exactly to the stage without the layer once it is empty. No call: the snapshot is the one it always was.
 */
import { harness, settle, SESSION_A } from '../__fixtures__/integration';
import { mapProjectionRequest } from '../../map';
import { sessionPosition } from '../../state';
import { viewportEnvelope } from '../../map/camera';
import { disclosureFixture } from '../../map/__fixtures__/disclosure';
import type { HistoricalSemanticDepth } from '../../projection';
import type { Responder } from '../../runtime-entry/__fixtures__/runtime-entry';
import { createPersonalCosmosOwner } from '../../cosmos/product';
import { EMPTY_ATTENTION_LAYER, ProvisionalAttention } from '../../call/provisional-attention';
import type { CallOwner } from '../../call';
import { ATTENTION_FIELD, SPRITE, SPRITE_STRIDE, TINT, attentionFieldOf } from '../../cosmos/core/stage';

const GLASS = viewportEnvelope(390, 844, { top: 104, bottom: 220 })!;
const LIVE_HEAD = 6;
const projection: Responder = (request) => {
  const params = new URL(request.url).searchParams;
  return {
    status: 200,
    body: disclosureFixture({
      depth: (params.get('depth') ?? 'WORLD') as HistoricalSemanticDepth, sessionId: SESSION_A, tc: Number(params.get('tc') ?? LIVE_HEAD), liveHead: LIVE_HEAD,
      threads: [{ id: 'thread-a', x: '0', y: '0' }, { id: 'thread-b', x: '500000', y: '0' }],
      appearances: [{ bindingId: 'binding-1', threadId: 'thread-a', readingId: 'reading-1', boundSp: 2 }],
      readings: [{ id: 'reading-1' }], focuses: [],
    }),
  };
};

/** The runtime's call owner with a real layer, fed protocol v3 messages as the client delivers them. */
function callWithLayer(base: CallOwner) {
  let layer: ProvisionalAttention | null = new ProvisionalAttention(() => 0);
  const listeners = new Set<() => void>();
  const tell = () => { for (const l of listeners) l(); };
  const call: CallOwner = {
    ...base,
    getAttention: () => layer?.current ?? EMPTY_ATTENTION_LAYER,
    subscribeAttention: (l) => { listeners.add(l); return () => listeners.delete(l); },
  };
  return {
    call,
    set: (seq: number, key: string, threadRef: string | null, track: 'USER' | 'QANDEEL' = 'USER') => {
      if (layer!.event({ type: 'ATTENTION', seq, op: 'SET', track, subjectKey: key, label: `L ${key}`, kind: 'TOPIC', confidence: 'HIGH', threadRef, producedClockMs: seq })) tell();
    },
    withdraw: (seq: number, key: string) => {
      if (layer!.event({ type: 'ATTENTION', seq, op: 'WITHDRAW', track: 'USER', subjectKey: key, label: `L ${key}`, kind: 'TOPIC', confidence: 'HIGH', threadRef: null, producedClockMs: seq })) tell();
    },
    end: () => { layer = null; tell(); },
  };
}

describe('INTEL-LIVE-01 CP2: the Personal owner shows the call\'s provisional attention', () => {
  it('each development changes the stage; a glow of a Thread, an ember otherwise; the end returns it exactly', async () => {
    const h = await harness({ liveHead: LIVE_HEAD, projection });
    const runtime = h.ready();
    const live = callWithLayer(runtime.call);
    const owner = createPersonalCosmosOwner({ runtime: { ...runtime, call: live.call }, language: 'ar' });
    owner.setGlass(GLASS);
    const request = mapProjectionRequest(runtime.store.getState());
    if (request !== null) await runtime.projection.ensure(request);
    await settle();
    const base = owner.getSnapshot();
    expect(base.status).toBe('READY');
    const spritesOf = (s: typeof base) => {
      const sp = s.list.layers[0]!.sprites; const out: number[][] = [];
      for (let i = 0; i < sp.length; i += SPRITE_STRIDE) out.push([sp[i + 3]!, sp[i + 4]!, sp[i + 5]!]);
      return out;
    };
    let changes = 0;
    owner.subscribe(() => { changes += 1; });

    live.set(1, 'manager', 'thread-a');
    const glowed = owner.getSnapshot();
    expect(glowed.list.digest).not.toBe(base.list.digest);
    expect(spritesOf(glowed).slice(spritesOf(base).length)).toEqual([[SPRITE.PUFF, expect.any(Number), 0.28]]);
    expect(glowed.list.layers[0]!.hits).toEqual(base.list.layers[0]!.hits);
    // B7: the stage is compiled when the layer's marks change, never again for the same marks (a re-read, the glass).
    owner.setGlass(GLASS);
    expect(owner.getSnapshot().list).toBe(glowed.list);

    live.set(2, 'trip', null);
    const ember = owner.getSnapshot();
    expect(ember.list.digest).not.toBe(glowed.list.digest);
    expect(spritesOf(ember).slice(spritesOf(base).length).map((s) => s.slice(0, 2))).toEqual([[SPRITE.PUFF, expect.any(Number)], [SPRITE.SPARK, TINT.WARM]]);
    expect(ember.list.layers[0]!.labels.map((l) => l.text)).toContain('L trip');

    live.set(3, 'reply', null, 'QANDEEL');
    expect(owner.getSnapshot().list.layers[0]!.labels.map((l) => l.id)).toEqual(expect.arrayContaining(['ATTENTION:USER:trip', 'ATTENTION:QANDEEL:reply']));

    live.withdraw(4, 'trip');
    expect(owner.getSnapshot().list.layers[0]!.labels.map((l) => l.id)).not.toContain('ATTENTION:USER:trip');

    live.end();
    expect(owner.getSnapshot().list).toEqual(base.list);
    expect(changes).toBe(5);
    owner.dispose();
  });

  it('R3 WP1: a pinned moment never shows what the call is saying now; Follow Live shows it again', async () => {
    const h = await harness({ liveHead: LIVE_HEAD, projection });
    const runtime = h.ready();
    const live = callWithLayer(runtime.call);
    const owner = createPersonalCosmosOwner({ runtime: { ...runtime, call: live.call }, language: 'ar' });
    owner.setGlass(GLASS);
    const ensure = async () => { const request = mapProjectionRequest(runtime.store.getState()); if (request !== null) await runtime.projection.ensure(request); await settle(); };
    const shown = () => owner.getSnapshot().list.layers.flatMap((layer) => layer.labels.map((l) => l.id)).filter((id) => id.startsWith('ATTENTION:'));
    await ensure();
    live.set(1, 'trip', null);
    expect(shown()).toContain('ATTENTION:USER:trip');
    runtime.store.dispatch({ type: 'COMMIT_MOMENT', moment: sessionPosition(3) });
    await ensure();
    expect(owner.getSnapshot().status).toBe('READY');
    expect(shown()).toEqual([]);
    live.set(2, 'later', null);
    expect(shown()).toEqual([]);
    runtime.store.dispatch({ type: 'COMMIT_LIVE_EDGE' });
    await ensure();
    expect(shown()).toEqual(expect.arrayContaining(['ATTENTION:USER:trip', 'ATTENTION:USER:later']));
    owner.dispose();
  });

  it('QRE-02 correction: in a close view the unassociated mark keeps its own field of the view and follows the view; a topic’s mark stays its glow', async () => {
    const h = await harness({ liveHead: LIVE_HEAD, projection });
    const runtime = h.ready();
    const live = callWithLayer(runtime.call);
    const owner = createPersonalCosmosOwner({ runtime: { ...runtime, call: live.call }, language: 'ar' });
    owner.setGlass(GLASS);
    const ensure = async () => { const request = mapProjectionRequest(runtime.store.getState()); if (request !== null) await runtime.projection.ensure(request); await settle(); };
    await ensure();
    live.set(1, 'manager', 'thread-a');
    live.set(2, 'trip', null);
    const wide = owner.getSnapshot();
    expect(attentionFieldOf(wide.camera)).toBeNull();
    const emberOf = (s: typeof wide, rung: number) => s.list.layers[rung]!.labels.find((l) => l.id === 'ATTENTION:USER:trip');

    owner.step('IN', null, null);
    await ensure();
    const close = owner.getSnapshot();
    expect(close.rung).toBe(1);
    const field = attentionFieldOf(close.camera)!;
    expect(field.y).toBeCloseTo(close.camera.cy + ATTENTION_FIELD.below / close.camera.scale, 9);
    const ember = emberOf(close, 1)!;
    // On the glass of the close view, in the view's own field: beneath its centre, beyond a topic's orbit of Readings.
    const gx = (ember.x - close.camera.cx) * close.camera.scale; const gy = (ember.y - close.camera.cy) * close.camera.scale;
    expect(Math.abs(gx)).toBeLessThan(GLASS.width / 2);
    expect(gy).toBeGreaterThan(114);
    expect(gy).toBeLessThan(260);
    // WORLD's own layer is as it was at the wide view, and the topic's mark is still that topic's glow (no ember of it).
    expect(close.list.layers[0]).toEqual(wide.list.layers[0]);
    expect(close.list.layers[1]!.labels.map((l) => l.id)).not.toContain('ATTENTION:USER:manager');

    // The person's own pan: the field follows the view, never a topic.
    const moved = { cx: close.camera.cx + 40, cy: close.camera.cy - 25, scale: close.camera.scale };
    expect(owner.pan(moved)).toBe(true);
    await ensure();
    const after = owner.getSnapshot();
    const panned = emberOf(after, 1)!;
    expect((panned.x - after.camera.cx) * after.camera.scale).toBeCloseTo(gx, 3);
    expect((panned.y - after.camera.cy) * after.camera.scale).toBeCloseTo(gy, 3);
    owner.dispose();
  });
});
