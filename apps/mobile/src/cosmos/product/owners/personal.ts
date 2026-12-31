/**
 * COSMOS-INT-01 Slice B — the Personal world's owner: the COSMOS stage over the PRODUCTION integration runtime the
 * Product composition holds (its canonical store, its ONE projection cache, T-04's executors, T-07's history).
 *
 * The owner attaches to the runtime it is given and creates nothing: the store it reads is the store every other
 * surface reads, and every act it dispatches is the act the old Map dispatched for the same gesture — one completed
 * drag is one `PAN`, one finished pinch (or double tap, D-9) is one `ZOOM_SEMANTIC` with its focal, one tap on a mark is
 * one `INSPECT_OBJECT` through T-04's own entitlement. Every outcome is handed to the composition's observer, so the
 * inspection journey (T-12 §11) and the composite spatial cause (T-12 §15) see exactly the step they saw before.
 *
 * Reads: the viewpoint's own depth is read by the Product composition, exactly as before — it is the one that tells a
 * read that ENDED without an answer from one still on its way (QAN-BL-MOB-05), and the coordinator answers `IN_FLIGHT`
 * to a second asker, so the owner never pre-empts it. The owner asks the ONE cache only for the OTHER four rungs of the
 * same viewpoint (so the layers around the reader's own exist), once per viewpoint, never per store change; a rung the
 * client does not hold is reported unheld and drawn as nothing. MAP-RECOVERY-01 (M2): a rung held and then dropped by a
 * newer revision is asked once more on that loss, and while a rung's read is on its way it keeps drawing what it last
 * held (never a later position's), so a live update never blanks the world the person is moving in.
 *
 * G-6: an object the derivation disclosed with NO place (an EMERGING_FOCUS, a Reading without a current appearance) is
 * listed as `unplaced` and never given a place; the host shows it in a register the reader can inspect from, with the
 * T-08 family word and nothing invented. The Personal map names nothing (N4 is not authorised): the accessible label of
 * a mark is the family word alone.
 *
 * INTEL-LIVE-01 CP2 (D-5): while a call runs, its provisional attention (the call owner's layer, from what the server
 * disclosed) is folded into every rung's scene as `attention`: a subject on one of the person's Threads names that body;
 * any other is an ember. The person's attention and ANDEEL's stay distinct subjects. No call, or an empty layer, leaves the
 * scenes exactly as before.
 *
 * LIVE-KNOWLEDGE-MOTION-01 (WP-1): while the canonical state follows the Live Head without a break, the owner compares
 * each newly held open-head disclosure of that Live Head with what it last held (`./knowledge-motion`) and names the
 * marks whose knowledge ANDEEL has just committed — a topic established, a Reading added or revised in a topic, a
 * relation established, revised or withdrawn — as `motion` items on the snapshot, for the stage to resolve locally. A
 * mount, a pin, another Session, the app leaving the foreground or a failed live delivery breaks the presence, and the
 * next read is learned, never announced. The owner asks nothing more of the server, moves no camera and decides nothing
 * about what is drawn: the stage draws the same final world with or without these items.
 */

import { analysisCopy, type AnalysisLanguage } from '../../../analysis-language';
import { fill, publicRelationCopy } from '../../../public-authoring/relation-copy';
import type { IntegrationSessionRuntime } from '../../../integration';
import { currentCamera, panByTranslation, zoomSemanticStep, type ScreenPoint, type ViewportEnvelope } from '../../../map/camera';
import { decodeInspectionRef, inspectObject, mapInspectionContext, type MapInspectionContext } from '../../../map/inspection';
import type { MapActionOutcome } from '../../../map/outcome';
import { mapProjectionRequest } from '../../../map/projection';
import type { CameraIntent } from '../../../state';
import { createMarkKeeper, createPersonalLayers, focusedMark, PERSONAL_DEPTHS, personalDrawList, personalScene, personalStageWords, rungWordsOf } from '../../core/adapters';
import type { NasijCamera, NasijView } from '../../core/camera';
import { attentionFieldOf, lightReachOf, rungScale, type AttentionField, type AttentionMark, type SceneInput, type Stage, type StageWords } from '../../core/stage';
import { EMPTY_ATTENTION_LAYER, type ProvisionalAttentionLayer } from '../../../call/provisional-attention';
import { recentOf, type HistoricalDisclosure } from '../../../projection';
import { KNOWLEDGE_MOTION_RETAINED, createKnowledgeObserver, knowledgeMotionOf, type KnowledgeMotionItem } from '../knowledge-motion';
import {
  EMPTY_LIST, HOME, ORIGIN, aimFixedPoint, betweenHits, cosmosCameraOf, emitter, gestureFixedPoint, memo, nearestHit, pinchTarget, viewOf,
  type CosmosPoint, type CosmosRelation, type CosmosUnplaced, type CosmosWorldOwner, type CosmosWorldSnapshot,
} from '../owner-core';
import type { CosmosTopic } from '../topics';
import { createWorldWindow } from '../world-window';

export interface PersonalCosmosOwnerOptions {
  readonly runtime: IntegrationSessionRuntime;
  readonly language: AnalysisLanguage;
  /** Every completed act's outcome, for the inspection journey — the same step the old renderer reported (T-12 §11). */
  readonly onOutcome?: (outcome: MapActionOutcome) => void;
  /**
   * Asked once per canonical camera change, with the destination (T-12 §15). Under D-5 the COSMOS motion wins and the
   * answer steers nothing; asking is what consumes the composite binding, so an unrelated act retires it as before.
   */
  readonly spatialCause?: (destination: CameraIntent) => unknown;
}

/** A Personal mark's id back to the production inspection request: `THREAD:<id>`, `READING:<id>@<bindingId>`, or an unplaced `${family}:<id>`. */
export function inspectionRequestOf(markId: string): { family: 'THREAD' | 'EMERGING_FOCUS'; id: string } | { family: 'READING'; id: string; appearance?: { kind: 'THREAD_READING'; bindingId: string } } | null {
  if (markId.startsWith('THREAD:')) return { family: 'THREAD', id: markId.slice('THREAD:'.length) };
  if (markId.startsWith('EMERGING_FOCUS:')) return { family: 'EMERGING_FOCUS', id: markId.slice('EMERGING_FOCUS:'.length) };
  if (markId.startsWith('READING:')) {
    const at = markId.lastIndexOf('@');
    // An unplaced Reading has no appearance: the then-current version at TC, which the kernel stores exactly.
    if (at < 0) return { family: 'READING', id: markId.slice('READING:'.length) };
    if (at <= 'READING:'.length) return null;
    return { family: 'READING', id: markId.slice('READING:'.length, at), appearance: { kind: 'THREAD_READING', bindingId: markId.slice(at + 1) } };
  }
  return null;
}

/** The names the server disclosed for this context's Threads (COSMOS E-2 Slice A): alias or grounding wording, never invented. */
/** INTEL-LIVE-01 CP2: the call's layer as stage marks (oldest first; the stage draws the newest it can). */
export function attentionMarksOf(layer: ProvisionalAttentionLayer): readonly AttentionMark[] | undefined {
  if (layer.marks.length === 0) return undefined;
  return layer.marks.map((m) => ({
    subjectKey: `${m.track}:${m.subjectKey}`, label: m.label, entityId: m.threadRef === null ? null : `THREAD:${m.threadRef}`, confidence: m.confidence,
  }));
}

/** MAP-RECOVERY-01 (M1): how far a Personal mark's drawn light reaches at a rung — what a pinch toward it may land on. */
export function reachOf(markId: string, rung: number): number {
  if (markId.startsWith('THREAD:')) return lightReachOf('THREAD', rung);
  if (markId.startsWith('READING:')) return lightReachOf('READING', rung);
  return 0;
}

/** R3 WP2: read once for the depths and the asks that share one list of topics. */
const namesRead = new WeakMap<object, ReadonlyMap<string, string>>();
function threadNames(context: MapInspectionContext): ReadonlyMap<string, string> {
  const known = namesRead.get(context.disclosure.world.threads);
  if (known !== undefined) return known;
  const names = new Map<string, string>();
  namesRead.set(context.disclosure.world.threads, names);
  for (const thread of context.disclosure.world.threads) if (thread.name.text !== null) names.set(thread.id, thread.name.text);
  return names;
}

/**
 * LIVE-KNOWLEDGE-MOTION-01: ONE sequence for every Personal owner of this process. The map re-creates its owner for a new
 * runtime or language under the SAME view, whose canvas stays mounted and remembers the numbers it has played; a fresh
 * per-owner count would reuse them and its new knowledge would be taken for played. Numbers only ever grow.
 */
let knowledgeMotionSeq = 0;

export function createPersonalCosmosOwner({ runtime, language, onOutcome, spatialCause }: PersonalCosmosOwnerOptions): CosmosWorldOwner {
  const copy = analysisCopy(language);
  const words = publicRelationCopy(language);
  const rtl = language === 'ar';
  const changes = emitter();
  const { store, projection, bundle, call } = runtime;
  let glass: ViewportEnvelope | null = null;
  let snapshot: CosmosWorldSnapshot | null = null;
  let lastCameraIntent: CameraIntent | null = store.getState().camera;
  let lastViewpoint: string | null = null;
  const invalidate = () => { snapshot = null; changes.emit(); };
  const keyOf = (r: { sessionId: string; tc: number; depth: string }) => `${r.sessionId}|${r.tc}|${r.depth}`;
  const report = (outcome: MapActionOutcome): boolean => { onOutcome?.(outcome); return outcome.outcome === 'APPLIED'; };

  /**
   * LIVE-KNOWLEDGE-MOTION-01 (WP-1): the knowledge ANDEEL has just committed, as marks for the stage to resolve. The
   * disclosures compared are the ones the ONE cache holds for the Live Head the canonical state follows (every depth, the
   * plain read, never an inspected one); nothing is fetched for this. The items are a bounded list, newest last.
   */
  const observer = createKnowledgeObserver();
  let motion: readonly KnowledgeMotionItem[] = [];
  let watched: readonly HistoricalDisclosure[] = [];
  const heldLive = (): HistoricalDisclosure[] | null => {
    const state = store.getState();
    if (state.temporal.kind !== 'FOLLOW_LIVE' || state.live.LH === null) return null;
    const held: HistoricalDisclosure[] = [];
    for (const depth of PERSONAL_DEPTHS) {
      const entry = bundle.projection.lookup(state.session.id, state.live.LH, depth);
      if (entry.status === 'FETCHED') held.push(entry.value);
    }
    return held;
  };
  const watch = () => {
    const held = heldLive();
    const delivery = runtime.liveDriver.getStatus();
    // A break in the live presence: not following the Live Head, away from the foreground, or a live delivery that failed
    // (its catch-up is being applied now). What is held now is never the baseline of what comes next.
    if (held === null || delivery.foreground !== 'ACTIVE' || delivery.consecutiveFailures > 0) { observer.interrupt(held ?? []); watched = held ?? []; return; }
    if (held.length === watched.length && held.every((d, i) => d === watched[i])) return;
    watched = held;
    const items = knowledgeMotionOf(observer.observe(store.getState().session.id, held));
    if (items.length === 0) return;
    motion = [...motion, ...items.map((item) => ({ ...item, seq: (knowledgeMotionSeq += 1) }))].slice(-KNOWLEDGE_MOTION_RETAINED);
  };

  /**
   * The OTHER four rungs of the viewpoint, asked of the ONE cache once per viewpoint (idempotent per key). The viewpoint's
   * own depth is the composition's read, never asked here (see the header).
   *
   * MAP-RECOVERY-01 (M2, QRE-01 P13 C-4b): a rung this viewpoint already HELD and then lost — the cache drops every open-head
   * disclosure of the Session when a newer revision lands at any depth — is asked once more, on that loss, so a deeper
   * layer never stays blank until the viewpoint changes. A read that ended without an answer was never held and is not
   * re-asked here: nothing here retries a failure or polls.
   */
  const heldOthers = new Set<string>();
  const ensureOthers = () => {
    const request = mapProjectionRequest(store.getState());
    if (request === null) return;
    const viewpoint = keyOf(request);
    const fresh = viewpoint !== lastViewpoint;
    if (fresh) { lastViewpoint = viewpoint; heldOthers.clear(); }
    for (const depth of PERSONAL_DEPTHS) {
      if (depth === request.depth) continue;
      const at = { sessionId: request.sessionId, tc: request.tc, depth };
      const key = keyOf(at);
      const status = bundle.projection.lookup(at.sessionId, at.tc, at.depth).status;
      if (status === 'FETCHED') heldOthers.add(key);
      if (fresh || (status === 'NOT_FETCHED' && heldOthers.delete(key))) void projection.ensure(at);
    }
  };

  const detach = [
    store.subscribe(() => {
      // The canonical camera changed: the composite binding is asked (and consumed) with the destination it names.
      const camera = store.getState().camera;
      if (camera !== lastCameraIntent) { lastCameraIntent = camera; spatialCause?.(camera); }
      ensureOthers();
      watch();
      invalidate();
    }),
    // M2: every hold is remembered as it lands (`contexts` records each held rung), before a later hold can drop it.
    projection.subscribe(() => { contexts(); ensureOthers(); watch(); invalidate(); }),
    call.subscribeAttention(invalidate),
    // LIVE-KNOWLEDGE-MOTION-01: leaving the foreground breaks the live presence (its catch-up is never announced).
    runtime.foreground.subscribe((state) => { if (state !== 'ACTIVE') { const held = heldLive() ?? []; observer.interrupt(held); watched = held; } }),
  ];
  ensureOthers();
  watch();

  /**
   * MAP-RECOVERY-01 (M2, QRE-01 P13 C-4b / P14 (iii)): what each rung last drew, for this Session. While the rung's own read
   * for the viewpoint is still on its way (NOT_FETCHED: a Live Head advance moved the viewpoint, or a newer revision dropped
   * the open head), the rung keeps drawing the last disclosure it held — never a later position's (no hindsight: only when
   * that disclosure's TC is at or before the viewpoint's), never across Sessions, and never once the read is refused
   * (UNAVAILABLE) or answered. It is presentation only: no act is taken from it (`inspect` reads fresh contexts only).
   */
  const lastDrawn: ({ sessionId: string; tc: number; entry: unknown; context: MapInspectionContext } | null)[] = PERSONAL_DEPTHS.map(() => null);

  const contexts = (carry = true): { request: NonNullable<ReturnType<typeof mapProjectionRequest>> | null; byRung: (MapInspectionContext | null)[] } => {
    const request = mapProjectionRequest(store.getState());
    if (request === null) return { request: null, byRung: PERSONAL_DEPTHS.map(() => null) };
    return {
      request,
      byRung: PERSONAL_DEPTHS.map((depth, rung) => {
        const at = { sessionId: request.sessionId, tc: request.tc, depth };
        const entry = bundle.projection.lookup(at.sessionId, at.tc, at.depth);
        if (entry.status === 'NOT_FETCHED') {
          const last = lastDrawn[rung];
          return carry && last !== null && last.sessionId === at.sessionId && last.tc <= at.tc ? last.context : null;
        }
        const known = lastDrawn[rung];
        if (known !== null && known.entry === entry) return known.context;
        // The production derivation, per rung: T-04's own context, or nothing at all when it refuses.
        const resolved = mapInspectionContext(entry, at);
        const context = resolved.ok ? resolved.context : null;
        lastDrawn[rung] = context === null ? null : { sessionId: at.sessionId, tc: at.tc, entry, context };
        return context;
      }),
    };
  };

  /** The resting view's attention field (null at WORLD, or while the camera cannot be read). */
  const fieldOf = (): AttentionField | null => {
    const decoded = currentCamera(store);
    return decoded.ok ? attentionFieldOf(cosmosCameraOf(decoded.camera)) : null;
  };

  /** R3 WP1: the words of one held disclosure, resolved once (the copy and the language are this owner's for life). */
  const wordsByContext = new WeakMap<MapInspectionContext, StageWords | null>();
  const stageWordsOf = (context: MapInspectionContext): StageWords | null => {
    let held = wordsByContext.get(context);
    if (held === undefined) { held = personalStageWords(context.disclosure, copy.readingWords, language); wordsByContext.set(context, held); }
    return held;
  };
  const layersOf = createPersonalLayers();
  /** R3 WP2: a large world is drawn as the parts of it near the camera (`../world-window`); a small one whole, as before. */
  const world = createWorldWindow({ onGrown: invalidate });

  /**
   * R3 WP1: the call's provisional attention belongs to NOW. At a pinned moment the map shows only what was known there, so
   * the layer is empty (no hindsight); it returns with Follow Live.
   */
  const attentionHere = (): ProvisionalAttentionLayer => (store.getState().temporal.kind === 'FOLLOW_LIVE' ? call.getAttention() : EMPTY_ATTENTION_LAYER);

  /** R3 WP2: each rung's marks, words and relations as its disclosure gives them; a selection or a call's mark changes none. */
  const keepMarks = createMarkKeeper();
  const marksOf = memo<readonly unknown[], { words: (StageWords | null)[]; scenes: (SceneInput | null)[] }>(() => {
    // SEMANTIC-ZOOM-RICHNESS-01 CP-1: the words this rung's own disclosure carries, under the present gate (0200); the
    // Session rung's blooms come from the Analytical Object read of the same position (directive 2026-12-04 §10).
    const byRung = held!;
    const words = rungWordsOf(byRung.map((context) => (context === null ? null : stageWordsOf(context))));
    // MAP-RECOVERY-01 FIX-2 (0211): the topics' established relations, as the same read knew them at its position.
    const scenes = keepMarks(byRung.map((context, rung) => (context === null ? null
      : personalScene(context.scene, null, rtl, ORIGIN, threadNames(context), context.disclosure.world.relations, undefined, words[rung] ?? undefined))));
    return { words, scenes };
  });
  let held: readonly (MapInspectionContext | null)[] | null = null;

  /** What each rung shows (R3 WP2: apart from how much of it is prepared for drawing, which changes far more often). */
  const scenes = memo<readonly unknown[], { byRung: (MapInspectionContext | null)[]; inspected: string | null; words: (StageWords | null)[]; inputs: (SceneInput | null)[]; unplaced: CosmosUnplaced[] }>(() => {
    const { request, byRung } = contexts();
    const track = motion.length === 0 ? undefined : new Set(motion.map((item) => item.id));
    const ref = decodeInspectionRef(store.getState().inspection);
    const inspected = ref === null ? null : `${ref.family}:${ref.id}${ref.appearance === null ? '' : `@${ref.appearance.bindingId}`}`;
    const attention = attentionMarksOf(attentionHere());
    // QRE-02 correction round 01: in a close view the unassociated marks keep their own field of the view (the stage's
    // `attentionFieldOf`, the rule Replay and the video use); at WORLD, and with no mark, nothing changes.
    const field = attention === undefined ? null : fieldOf();
    held = byRung;
    const { words, scenes } = marksOf(byRung);
    const inputs = scenes.map((marks) => {
      if (marks === null) return null;
      const scene: SceneInput = { ...marks, focusId: focusedMark(marks.entities, inspected), ...(track === undefined ? {} : { track }) };
      return attention === undefined ? scene : field === null ? { ...scene, attention } : { ...scene, attention, attentionAbout: field };
    });
    const here = request === null ? null : byRung[PERSONAL_DEPTHS.indexOf(request.depth)];
    const unplaced: CosmosUnplaced[] = here === null ? [] : here.scene.objects.filter((object) => object.loci.length === 0).map((object) => ({ id: object.key, family: object.family }));
    return { byRung, inspected, words, inputs, unplaced };
  });
  const drawn = memo<readonly unknown[], { list: Stage; held: boolean[] }>(() => {
    const { byRung, inspected, words, inputs } = lastScenes!;
    const whole = layersOf((rung) => [byRung[rung], inspected, words[rung]]);
    return personalDrawList(inputs, (scene, rung) => world.layer(scene, rung) ?? whole(scene, rung));
  });
  let lastScenes: ReturnType<typeof scenes> | null = null;

  const loading = (status: CosmosWorldSnapshot['status']): CosmosWorldSnapshot => ({
    world: 'PERSONAL', status, list: EMPTY_LIST('PERSONAL', PERSONAL_DEPTHS.length, rtl), held: PERSONAL_DEPTHS.map(() => false), rungs: PERSONAL_DEPTHS.length, rung: 0,
    camera: HOME, focusId: null, inspectedId: null, shown: [], worldIndex: null, entityCount: 0, unplaced: [], relations: [], motion,
  });

  const opensAtOf = (threadId: string | null) => (threadId === null ? null : `THREAD:${threadId}`);
  let rested: NasijCamera | null = null;
  const build = (): CosmosWorldSnapshot => {
    const state = store.getState();
    const request = mapProjectionRequest(state);
    const decoded = currentCamera(store);
    if (request === null || !decoded.ok) return loading('LOADING');
    const entry = bundle.projection.lookup(request.sessionId, request.tc, request.depth);
    lastScenes = scenes([projection.revision(), state.inspection, request.sessionId, request.tc, request.depth, attentionHere().marks, motion, attentionHere().marks.length === 0 ? '' : fieldOf()?.id ?? '']);
    const { inputs, unplaced } = lastScenes;
    const camera = cosmosCameraOf(decoded.camera);
    if (rested === null || rested.cx !== camera.cx || rested.cy !== camera.cy || rested.scale !== camera.scale) { rested = camera; world.look(camera); }
    const { list, held } = drawn([lastScenes, world.revision()]);
    const rung = PERSONAL_DEPTHS.indexOf(request.depth);
    // A read not held is LOADING to the stage, which says nothing for it either way: the production chrome (T-08) is
    // what tells a reader that a read failed, exactly as before. MAP-RECOVERY-01 (M2): a read on its way while the rung
    // still draws its last disclosure (above) is READY to the stage: the world the person is moving in stays.
    const status: CosmosWorldSnapshot['status'] = entry.status === 'FETCHED' ? 'READY' : entry.status === 'UNAVAILABLE' ? 'UNAVAILABLE' : inputs[rung] !== null ? 'READY' : 'LOADING';
    const points = (input: SceneInput | null): CosmosPoint[] => (input === null ? [] : input.entities.map((e) => ({ id: e.id, x: e.x, y: e.y })));
    const ref = decodeInspectionRef(state.inspection);
    return {
      world: 'PERSONAL', status, list, held, rungs: PERSONAL_DEPTHS.length, rung, camera,
      focusId: inputs[rung]?.focusId ?? null,
      inspectedId: ref === null ? null : `${ref.family}:${ref.id}`,
      shown: status === 'READY' ? points(inputs[rung]) : [],
      // The WORLD rung is a read of the whole authorised world at this time (no rectangle), so it is whole-world evidence.
      worldIndex: status === 'READY' && inputs[0] !== null ? points(inputs[0]) : null,
      entityCount: inputs[rung]?.entities.length ?? 0,
      unplaced: status === 'READY' ? unplaced : [],
      relations: status === 'READY' ? relationsOf(ref, inputs[rung] === null ? null : here(request)) : [],
      motion,
      attended: state.temporal.kind === 'FOLLOW_LIVE' && state.live.LF.value.kind === 'ESTABLISHED_THREAD' ? `THREAD:${state.live.LF.value.threadId}` : null,
      opensAt: state.temporal.kind === 'FOLLOW_LIVE' && entry.status === 'FETCHED' ? opensAtOf(state.live.LF.value.kind === 'ESTABLISHED_THREAD' ? state.live.LF.value.threadId : recentOf(entry.value)) : null,
    };
  };
  /** The viewpoint's own context (or the one its rung still draws, M2): what the snapshot names relations from. */
  const here = (request: NonNullable<ReturnType<typeof mapProjectionRequest>>): MapInspectionContext | null => contexts().byRung[PERSONAL_DEPTHS.indexOf(request.depth)] ?? null;
  /**
   * MAP-RECOVERY-01 FIX-2: an inspected topic's established relations, each named by the OTHER topic as served (the
   * approved S5-03C relation words; an unnamed topic is its family word, never an invented name).
   */
  const relationsOf = (ref: ReturnType<typeof decodeInspectionRef>, context: MapInspectionContext | null): CosmosRelation[] => {
    if (ref === null || ref.family !== 'THREAD' || context === null) return [];
    const names = threadNames(context);
    return context.disclosure.world.relations.filter((r) => r.a === ref.id || r.b === ref.id).map((r) => {
      const other = r.a === ref.id ? r.b : r.a;
      return { id: `${r.a}|${r.b}`, label: fill(words.relationWith, names.get(other) ?? copy.family.THREAD), to: { id: `THREAD:${other}`, name: names.get(other) ?? null } };
    });
  };
  const current = () => { snapshot ??= build(); return snapshot; };
  const topicsOf = memo<readonly unknown[], readonly CosmosTopic[]>(() => {
    const at = topicScene!;
    const names = threadNames(at.context);
    return at.input.entities.filter((e) => e.kind === 'THREAD').map((e) => ({ id: e.id, name: names.get(e.id.slice('THREAD:'.length)) ?? null, x: e.x, y: e.y }));
  });
  let topicScene: { readonly context: MapInspectionContext; readonly input: SceneInput } | null = null;
  const viewNow = (): NasijView | null => (glass === null ? null : viewOf(glass));

  const inspect = (markId: string): boolean => {
    const request = inspectionRequestOf(markId);
    if (request === null) return false;
    // Only a disclosure of THIS viewpoint is acted on; a rung still drawing its last one (M2) takes no inspection.
    const at = contexts(false);
    const context = at.request === null ? null : at.byRung[PERSONAL_DEPTHS.indexOf(at.request.depth)];
    if (context === null) return false;
    // The executor the pointer tap and the accessible "inspect" action call. It writes IF_ref and no camera.
    return report(inspectObject(store, context, request));
  };

  return {
    getSnapshot: current,
    subscribe: changes.subscribe,
    setGlass(next) { glass = next; world.setGlass(viewOf(next)); },
    look(camera) { if (world.look(camera)) invalidate(); },
    cover: (cameras, ready) => world.cover(cameras, ready),
    pan(released) {
      const s = current();
      const scale = rungScale(s.rung);
      const tx = (s.camera.cx - released.cx) * scale;
      const ty = (s.camera.cy - released.cy) * scale;
      if (Math.abs(tx) < 0.5 && Math.abs(ty) < 0.5) return false;
      return report(panByTranslation(store, tx, ty));
    },
    step(direction, focal, released, aim, named) {
      const s = current();
      const view = viewNow();
      const next = s.rung + (direction === 'IN' ? 1 : -1);
      let point: ScreenPoint | null = null;
      if (focal !== null && released !== null && view !== null && glass !== null && next >= 0 && next < PERSONAL_DEPTHS.length) {
        point = gestureFixedPoint(s.camera, released, view, focal, rungScale(s.rung), rungScale(next));
        // Target centring (PO, 2026-11-16; contract §18): a pinch IN whose fingers rest on ONE disclosed mark takes the
        // same one step about the point that brings that mark, where the next rung draws it, to the usable centre. No
        // mark, two marks, a rung not held, a mark the next rung does not draw, OUT, a double tap or the accessible
        // route: the step stays about the fingers, exactly as before. MAP-RECOVERY-01 (QRE-01 P13 C-4a): "rest on a mark"
        // reads the mark as it is drawn — its core, its drawn name, or its own light — not its 26-pt core alone.
        if (direction === 'IN' && aim != null && s.status === 'READY' && s.held?.[next] === true) {
          const id = pinchTarget(s.list, s.rung, released, view, focal.x, focal.y, named ?? null, (mark) => reachOf(mark, s.rung));
          const there = id === null ? undefined : s.list.layers[next]?.hits.find((h) => h.id === id);
          if (there !== undefined) point = aimFixedPoint(s.camera, view, there, aim, rungScale(s.rung), rungScale(next)) ?? point;
        }
      }
      const applied = report(zoomSemanticStep(store, direction, point === null || glass === null ? null : { envelope: glass, point }));
      return { applied, aboutFingers: applied && point !== null };
    },
    tap(x, y, released) {
      const s = current();
      const view = viewNow();
      if (view === null || s.status !== 'READY') return 'NONE';
      if (betweenHits(s.list, s.rung, released, view, x, y)) return 'BETWEEN';
      const hit = nearestHit(s.list, s.rung, released, view, x, y);
      if (hit === null) return 'NONE';
      inspect(hit);
      return 'FOCUS';
    },
    focus(id) { inspect(id); },
    // The stage's Back names the shallower rung it returns to: one `ZOOM_SEMANTIC` out. T-07's history Back keeps its
    // one home in the T-08 chrome's Return controls, with its own words (Slice B decision B-1, for the Product Owner).
    back() {
      if (current().rung === 0) return false;
      return report(zoomSemanticStep(store, 'OUT'));
    },
    goTo(x, y) {
      const s = current();
      const scale = rungScale(s.rung);
      return report(panByTranslation(store, (s.camera.cx - x) * scale, (s.camera.cy - y) * scale));
    },
    topics() {
      if (current().status !== 'READY' || lastScenes === null) return [];
      const rung = lastScenes.inputs.findIndex((input) => input !== null);
      const context = lastScenes.byRung[rung]; const input = lastScenes.inputs[rung];
      if (context == null || input == null) return [];
      topicScene = { context, input };
      return topicsOf([input.entities, context.disclosure.world.threads]);
    },
    // The accessible label is the T-08 family word; a Thread the SERVER named (COSMOS E-2 Slice A, D-3 / D-4: the person's
    // alias, else their grounding wording) carries that name after it. Nothing is invented here (N4 is not authorised).
    labelOf: (id) => {
      const family = id.split(':')[0];
      if (family !== 'THREAD' && family !== 'READING' && family !== 'EMERGING_FOCUS') return '';
      if (family !== 'THREAD') return copy.family[family];
      const { request, byRung } = contexts();
      const here = request === null ? null : byRung[PERSONAL_DEPTHS.indexOf(request.depth)];
      const name = here === null ? undefined : threadNames(here).get(id.slice('THREAD:'.length));
      return name === undefined ? copy.family.THREAD : `${copy.family.THREAD} · ${name}`;
    },
    dispose() {
      world.dispose();
      for (const off of detach) off();
      changes.clear();
    },
  };
}
