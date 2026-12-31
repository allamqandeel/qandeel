/**
 * COSMOS E-2 corrections, Slice C (the Product Owner's D-5, Option U, 2026-11-20) — the CURRENT Personal World as a
 * COSMOS owner: the Threads the person has NOW (migration 0199), each at its ONE canonical Home, named as the wire names
 * it (the person's alias, else the grounding wording of their own words, else nothing).
 *
 * It is the field owner the Shared and Public worlds already use, over a LOCAL field camera (FAR / MID / NEAR): the
 * Session-bound Personal owner, its kernel camera, its semantic depths, its timeline and T-04's inspection are untouched.
 * Nothing here writes the T-02 kernel or dispatches a Product action; a focused Thread is reported to the host, which
 * shows the PEEK (name, "Open where it began", "Name this topic"). No Reading, Emerging Focus, Live Focus or lifecycle
 * state is drawn: those are Session-anchored and belong to the Thread's own conversation.
 *
 * MAP-RECOVERY-01 (M1, QRE-01 P13 C-5): a pinch toward a topic (its core, its drawn name or its own light) is centred as
 * the Session-bound Personal map centres it (contract §18), through the field owner's `centring` option; without a target,
 * or without an aim, the step is the field owner's own, exactly as before.
 */
import type { CurrentPersonalThread, DisclosedThreadRelation } from '@andeel/runtime';

import { analysisCopy, type AnalysisLanguage } from '../../../analysis-language';
import { fill, publicRelationCopy } from '../../../public-authoring/relation-copy';
import type { CurrentPersonalWorldController } from '../../../conversation/current-personal-world-controller';
import { envelopeCenter, unprojectPoint, type ViewportEnvelope } from '../../../map/camera';
import { canonicalWorldAddress, type CanonicalWorldAddress } from '../../../map/world';
import { focusField, nearestTo, panField, wholeWorldCamera, zoomField, type PublicFieldCamera } from '../../../public-world/field/public-field-camera';
import { ORIGIN, cosmosCameraOf, createFieldOwner, viewOf, emitter, memo, type CosmosWorldOwner } from '../owner-core';
import { createMarkKeeper, toFarX, toFarY } from '../../core/adapters';
import { boundsOf, buildBaseLayer, compileStage, dyeOfId, layerDigest, lightReachOf, type Entity, type SceneInput, type Stage, type Tie } from '../../core/stage';
import type { CosmosTopic } from '../topics';
import { createWorldWindow } from '../world-window';

export interface CurrentPersonalCosmosOwnerOptions {
  readonly world: CurrentPersonalWorldController;
  readonly language: AnalysisLanguage;
  /** The focused Thread (its id), or null when the focus is released. The host decides what to show. */
  readonly onFocus?: (threadId: string | null) => void;
  /**
   * SEMANTIC-ZOOM-RICHNESS-01 CP-2 (D-5a): the CURRENT context the person left when a topic took them into its
   * conversation's analysis. Applied once, on the first READY world: its camera, and its focused topic only while the
   * world still serves it (authorised now); a topic no longer served is not focused and the whole world is shown.
   */
  readonly initial?: CurrentReturnPoint | null;
  /** R3 WP2 (AM-02): the mark of the topic spoken of last, as the live map names it: where a world with nothing to restore opens. */
  readonly opensAt?: () => string | null;
}

/** SEMANTIC-ZOOM-RICHNESS-01 CP-2: a CURRENT context - the field camera (position and zoom) and the focused topic. */
export interface CurrentReturnPoint {
  readonly camera: PublicFieldCamera | null;
  readonly focusThreadId: string | null;
}

/** The CURRENT owner, with the context it holds now (to be restored on Back after a landing). */
export interface CurrentPersonalCosmosOwner extends CosmosWorldOwner {
  held(): CurrentReturnPoint;
}

export const CURRENT_THREAD_MARK_PREFIX = 'THREAD:';
export const currentThreadMarkId = (threadId: string): string => `${CURRENT_THREAD_MARK_PREFIX}${threadId}`;
export function currentThreadIdOf(markId: string): string | null {
  return markId.startsWith(CURRENT_THREAD_MARK_PREFIX) ? markId.slice(CURRENT_THREAD_MARK_PREFIX.length) : null;
}

interface CurrentEntry { readonly id: string; readonly threadId: string; readonly address: CanonicalWorldAddress; readonly thread: CurrentPersonalThread }

/** The served Home as a canonical address; a Home outside the canonical bound cannot be drawn and its Thread is left out. */
const addressOf = (thread: CurrentPersonalThread): CanonicalWorldAddress | null => {
  const decoded = canonicalWorldAddress(BigInt(thread.home.x), BigInt(thread.home.y));
  return decoded.ok ? decoded.address : null;
};
const entriesOf = (threads: readonly CurrentPersonalThread[]): CurrentEntry[] =>
  threads.flatMap((thread) => {
    const address = addressOf(thread);
    return address === null ? [] : [{ id: currentThreadMarkId(thread.id), threadId: thread.id, address, thread }];
  });

export function createCurrentPersonalCosmosOwner({ world, language, onFocus, initial = null, opensAt }: CurrentPersonalCosmosOwnerOptions): CurrentPersonalCosmosOwner {
  const copy = analysisCopy(language);
  const words = publicRelationCopy(language);
  const rtl = language === 'ar';
  const changes = emitter();
  let envelope: ViewportEnvelope | null = null;
  let camera: PublicFieldCamera | null = null;
  let focusId: string | null = null;
  let lastThreads: readonly CurrentPersonalThread[] | null = null;
  let relations: readonly DisclosedThreadRelation[] = [];
  let entries: CurrentEntry[] = [];
  let pendingInitial = initial;
  let looked: PublicFieldCamera | null = null;

  const sync = () => {
    const state = world.getState();
    if (state.threads !== lastThreads) {
      lastThreads = state.threads;
      entries = entriesOf(state.threads);
      // A focused Thread the world no longer serves releases its focus: nothing is shown that does not exist.
      if (focusId !== null && !entries.some((entry) => entry.id === focusId)) { focusId = null; onFocus?.(null); }
    }
    relations = state.relations;
    if (state.status === 'READY' && camera === null) {
      const restore = pendingInitial;
      pendingInitial = null;
      const served = restore === null || restore.focusThreadId === null ? undefined : entries.find((entry) => entry.threadId === restore.focusThreadId);
      if (restore !== null && restore.focusThreadId !== null && served === undefined) camera = wholeWorldCamera();
      else camera = restore?.camera ?? wholeWorldCamera();
      if (served !== undefined) { focusId = served.id; onFocus?.(served.threadId); }
    }
    if (state.status !== 'READY' && state.status !== 'LOADING') camera = null;
  };
  const publish = () => { changes.emit(); };
  const unsubscribe = world.subscribe(() => { sync(); publish(); });
  sync();

  /** R3 WP2: a large world is drawn as the parts of it near the camera; a small one whole, as before. */
  const window = createWorldWindow({ onGrown: publish });
  const keepMarks = createMarkKeeper();
  /** The marks and their relations, as served; choosing one changes none of them. */
  const marks = memo<readonly unknown[], SceneInput>(() => {
    const entities: Entity[] = entries.map((entry) => ({
      id: entry.id, kind: 'THREAD', x: toFarX(ORIGIN, entry.address), y: toFarY(ORIGIN, entry.address), dye: dyeOfId(entry.threadId),
      label: entry.thread.name.text, fromRung: 0,
    }));
    // MAP-RECOVERY-01 FIX-2 (0211): the world's established relations, between topics it draws.
    const drawn = new Set(entities.map((e) => e.id));
    const ties: Tie[] = relations.map((r) => ({ a: currentThreadMarkId(r.a), b: currentThreadMarkId(r.b) })).filter((t) => drawn.has(t.a) && drawn.has(t.b));
    return keepMarks([{ world: 'PERSONAL', rungs: 3, entities, ...(ties.length > 0 ? { ties } : {}), focusId: null, rtl }])[0]!;
  });
  const scene = memo<readonly unknown[], SceneInput>(() => ({ ...marks([lastThreads, relations]), focusId }));
  const compiled = memo<readonly unknown[], Stage>(() => {
    const input = scene([lastThreads, relations, focusId]);
    if (window.layer(input, 0) === null) return compileStage(input);
    const layers = [0, 1, 2].map((rung) => window.layer(input, rung) ?? buildBaseLayer(input, rung));
    return { world: 'PERSONAL', layers, bounds: boundsOf(input.entities), horizon: null, fringe: 0, digest: layers.map(layerDigest).join('') };
  });
  const byThread = memo<readonly unknown[], ReadonlyMap<string, CurrentEntry>>(() => new Map(entries.map((entry) => [entry.threadId, entry] as const)));
  const nameOf = (threadId: string): string | null => byThread([entries]).get(threadId)?.thread.name.text ?? null;

  const topicsOf = memo<readonly unknown[], readonly CosmosTopic[]>(() => entries.map((entry) => ({ id: entry.id, name: entry.thread.name.text, x: toFarX(ORIGIN, entry.address), y: toFarY(ORIGIN, entry.address) })));

  const focusOn = (id: string) => {
    const target = entries.find((entry) => entry.id === id);
    if (target === undefined) return;
    camera = focusField(target.address);
    focusId = id;
    onFocus?.(target.threadId);
    publish();
  };
  const releaseFocus = () => {
    if (focusId === null) return;
    focusId = null;
    onFocus?.(null);
  };

  const owner = createFieldOwner({
    world: 'PERSONAL',
    read: () => {
      const state = world.getState();
      const status = state.status === 'READY' ? 'READY' : state.status === 'UNAVAILABLE' ? 'UNAVAILABLE' : state.status === 'LOADING' ? 'LOADING' : 'IDLE';
      return { status, entries, camera: status === 'READY' ? camera : null, focusId };
    },
    subscribe: (listener) => changes.subscribe(listener),
    setEnvelope: (next) => { envelope = next; window.setGlass(viewOf(next)); },
    pan: (tx, ty) => {
      if (camera === null) return { outcome: 'NOT_READY' };
      const moved = panField(camera, tx, ty);
      if (moved.outcome !== 'MOVED') return { outcome: moved.outcome };
      camera = moved.camera;
      publish();
      return { outcome: 'APPLIED' };
    },
    step: (direction, focal) => {
      if (camera === null || envelope === null) return { outcome: 'NOT_READY' };
      if (direction === 'IN' && camera.depth === 'MID') {
        // The last step in is a focus: the nearest Thread to the fingers (or to the centre) becomes the one shown.
        const at = (focal === null ? null : unprojectPoint(camera, envelope, focal)) ?? camera.anchor;
        const nearest = nearestTo(at, entries);
        if (nearest === null) return { outcome: 'AT_BOUNDARY' };
        focusOn(nearest);
        return { outcome: 'APPLIED' };
      }
      const moved = zoomField(camera, direction, null, focal === null ? null : { envelope, point: focal });
      if (moved.outcome !== 'MOVED') return { outcome: moved.outcome };
      if (camera.depth === 'NEAR') releaseFocus();
      camera = moved.camera;
      publish();
      return { outcome: 'APPLIED' };
    },
    tapField: (x, y) => {
      if (camera === null || camera.depth !== 'FAR' || envelope === null) return;
      const centre = envelopeCenter(envelope);
      const recentred = panField(camera, centre.x - x, centre.y - y);
      const base = recentred.outcome === 'MOVED' ? recentred.camera : camera;
      const moved = zoomField(base, 'IN');
      if (moved.outcome === 'MOVED') { camera = moved.camera; publish(); }
    },
    focus: (id) => focusOn(id),
    back: () => {
      if (focusId === null) return false;
      releaseFocus();
      if (camera !== null && camera.depth === 'NEAR') {
        const moved = zoomField(camera, 'OUT');
        if (moved.outcome === 'MOVED') camera = moved.camera;
      }
      publish();
      return true;
    },
    opensAt,
    compile: () => {
      if (camera !== null && camera !== looked) { looked = camera; window.look(cosmosCameraOf(camera)); }
      return compiled([lastThreads, relations, focusId, window.revision()]);
    },
    // The family word, and the served name when there is one — never an invented one.
    labelOf: (id) => {
      const threadId = currentThreadIdOf(id);
      const name = threadId === null ? null : nameOf(threadId);
      return name === null ? copy.family.THREAD : `${copy.family.THREAD} · ${name}`;
    },
    // MAP-RECOVERY-01 FIX-2: the focused topic's established relations, each named by the OTHER topic as served (the
    // approved S5-03C relation words; an unnamed topic is its family word, never an invented name).
    relations: () => {
      const focused = focusId === null ? null : currentThreadIdOf(focusId);
      if (focused === null) return [];
      return relations.filter((r) => r.a === focused || r.b === focused).map((r) => {
        const other = r.a === focused ? r.b : r.a;
        const name = nameOf(other);
        return { id: `${r.a}|${r.b}`, label: fill(words.relationWith, name ?? copy.family.THREAD), to: { id: currentThreadMarkId(other), name } };
      });
    },
  }, rtl, { centring: { reachOf: (id, rung) => (id.startsWith(CURRENT_THREAD_MARK_PREFIX) ? lightReachOf('THREAD', rung) : 0) } });

  return {
    ...owner,
    look(camera) { if (window.look(camera)) publish(); },
    cover: (cameras, ready) => window.cover(cameras, ready),
    topics: () => (world.getState().status === 'READY' ? topicsOf([entries]) : []),
    held: () => ({ camera, focusThreadId: focusId === null ? null : currentThreadIdOf(focusId) }),
    dispose() {
      window.dispose();
      unsubscribe();
      owner.dispose();
      changes.clear();
    },
  };
}
