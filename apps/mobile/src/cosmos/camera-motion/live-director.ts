/**
 * COSMOS-CAMERA-MOTION-UNIFICATION-01 (RECOVERY-01 Task 7, Work Package B) — the LIVE guided camera's director: which
 * guided move, if any, the knowledge ANDEEL has just committed deserves, and whether the person lets it play now.
 *
 * THE ONE INPUT. The Personal owner's motion items (LIVE-KNOWLEDGE-MOTION-01, `../product/knowledge-motion`): the ONE
 * authoritative stream of committed knowledge, by stage id. One delivery (the items new in one snapshot) yields at most
 * ONE cue, the most significant: a relation established, then a topic established, then a revision, then knowledge
 * added, then any other relation change (`cueOfDelivery`). The mapping reads the item ids exactly as
 * `knowledgeMotionOf` writes them (verified against that code, not guessed):
 *  - `TIE:THREAD:<a>|THREAD:<b>` RESOLVE: a relation established; REVISE: its kind or direction changed;
 *  - `THREAD:<id>` RESOLVE: a topic established in this Session;
 *  - `THREAD:<id>` GROW (`below: 1`): knowledge added in that topic (its host indication);
 *  - `THREAD:<id>` REVISE `below: 1`: a Reading of that topic revised; REVISE WITHOUT `below`: one end of a withdrawn
 *    relation (the only change `knowledgeMotionOf` revises a topic everywhere for), so exactly two of them name the pair;
 *  - `READING:<id>@<binding>` RESOLVE / REVISE: the same knowledge as its host topic's GROW / REVISE item, which the same
 *    delivery always carries (or a stronger item of that topic); a Reading item is attributed to a host only when the
 *    delivery names exactly one topic, and adds a mark (its SESSION hit) and nothing else. No host is ever guessed.
 *  - R3 WP2: `READING:<id>@<binding>` GROW: that Reading's evidence grew; and `returned`, the topic the conversation turned to
 *    (the server's Live Focus): the camera goes back to a known topic though nothing new is known about it.
 * The shots come from the ONE choreography table (`./choreography`), with Live's depth ceiling: the fifth depth. Every target is
 * a mark the stage draws now; a cue whose target is not drawn yields no shot, truthfully.
 *
 * THE PERSON KEEPS THE CAMERA. Two modes, GUIDED (the default) and MANUAL (the person took the camera: any drag, pinch,
 * double tap, step, Back, depth bead, Overview or "nearest" - the host calls `onManual()` BEFORE its act). A move is
 * never played automatically:
 *  - in MANUAL (it waits, one slot, the newest replacing the older: the chip offers it);
 *  - under Reduce Motion (the chip offers it, and it then plays instantly);
 *  - while the person reads (an open inspection / PEEK, or a canonical depth at SESSION or deeper);
 *  - within the calm gap after the previous guided move (`LIVE_CALM_GAP_MS`; a newer cue in the gap replaces the queued
 *    one, so a burst of knowledge is one move, never a chase).
 * And it HOLDS (no move at all) when the shots are empty, or when what they would show is already comfortably in view
 * at the same depth: development of a topic already on the glass is shown by its own GROW / REVISE motion, not by
 * pulling the camera (proportionality). Only the chip (`resume()`) returns to GUIDED; nothing returns there by itself.
 * The chip is shown only while a move waits for the person (taking the camera alone shows nothing new: the screen stays
 * exactly as it was until there is something guidance would show).
 *
 * Pure: no React, no clock of its own (the host injects `now`), no timer (the host schedules one at `dueAt`), no network.
 */
import { project, type NasijCamera, type NasijView } from '../core/camera';
import type { Stage } from '../core/stage';
import type { KnowledgeMotionItem } from '../product/knowledge-motion';
import { shotsForCue, type CameraCue, type CameraSituation, type GuidedShot } from './choreography';
import type { GuidedPoint } from './shots';

/**
 * R3 WP2 (AM-04, the Product Owner, 2026-12-31): Live guides to the fifth depth when what was understood stands there
 * (`KNOWLEDGE_DEPTH`). Before it, THREAD (Task 7).
 */
export const LIVE_DEPTH_CEILING = 4;
/** At SESSION (rung 2) or deeper, where guidance itself did not bring them, the person is reading: nothing pulls them out. */
export const LIVE_READING_RUNG = 2;
/** PROPOSED: the calm between the end of one guided move and the start of the next (ms). */
export const LIVE_CALM_GAP_MS = 2500;
/** A point is comfortably in view when it lies inside the usable band less this share of its width / height on each side. */
export const LIVE_COMFORT_MARGIN = 0.2;

const WORLD = 0;
const SESSION = 2;
const THREAD_PREFIX = 'THREAD:';
const READING_PREFIX = 'READING:';
const TIE_PREFIX = 'TIE:';

export type LiveDirectorMode = 'GUIDED' | 'MANUAL';

/** What the host knows at a decision: the canonical camera and the stage the person sees now. */
export interface LiveDirectorContext {
  readonly stage: Stage;
  /** The canonical rung and camera (the authority's). */
  readonly rung: number;
  readonly camera: NasijCamera;
  readonly view: NasijView;
  /** The glass band the stage is seen in, between the top controls and the bottom rail (glass y). */
  readonly band: { readonly top: number; readonly bottom: number };
  /** An open inspection / PEEK (the host's). A canonical rung at SESSION or deeper is reading too. */
  readonly reading: boolean;
  readonly reducedMotion: boolean;
}

/** The marks the stage draws now, as the choreography asks for them. Topics: the THREAD hits of the WORLD rung. */
export function liveSituation(stage: Stage, view: { readonly width: number; readonly height: number }, aimed: string | null): CameraSituation {
  return {
    view: { width: view.width, height: view.height },
    pointOf: (rung, id) => { const hit = stage.layers[rung]?.hits.find((h) => h.id === id); return hit === undefined ? null : { x: hit.x, y: hit.y }; },
    topics: (stage.layers[WORLD]?.hits ?? []).filter((h) => h.id.startsWith(THREAD_PREFIX)).map((h) => h.id),
    aimed,
    depthCeiling: LIVE_DEPTH_CEILING,
    framesMustHold: true,
  };
}

/** `TIE:THREAD:<a>|THREAD:<b>` → the two topic stage ids, or null for any other id. */
export function tiePairOf(id: string): { a: string; b: string } | null {
  if (!id.startsWith(`${TIE_PREFIX}${THREAD_PREFIX}`)) return null;
  const rest = id.slice(TIE_PREFIX.length);
  const cut = rest.indexOf(`|${THREAD_PREFIX}`);
  return cut <= THREAD_PREFIX.length ? null : { a: rest.slice(0, cut), b: rest.slice(cut + 1) };
}

/** The ONE cue of one delivery (see the header), or null when it names no knowledge the camera could show. */
export function cueOfDelivery(items: readonly KnowledgeMotionItem[], stage: Stage, returned: string | null = null): CameraCue | null {
  const newest = [...items].sort((x, y) => y.seq - x.seq);
  const topic = (item: KnowledgeMotionItem) => item.id.startsWith(THREAD_PREFIX);
  // 1. Relations established.
  const established = newest.filter((i) => i.treatment === 'RESOLVE').map((i) => tiePairOf(i.id)).filter((p): p is { a: string; b: string } => p !== null);
  if (established.length > 0) return { kind: 'RELATION_CHANGED', pairs: established.map((p) => ({ ...p, established: true })) };
  // 2. A topic established (the newest when several): `topicCount` counts the topics drawn now, it included.
  const formed = newest.find((i) => topic(i) && i.treatment === 'RESOLVE');
  const topicCount = (stage.layers[WORLD]?.hits ?? []).filter((h) => h.id.startsWith(THREAD_PREFIX)).length;
  if (formed !== undefined) return { kind: 'TOPIC_ESTABLISHED', topic: formed.id, topicCount };
  // A Reading's host: the delivery's one topic, or none (never guessed).
  const topics = [...new Set(newest.filter(topic).map((i) => i.id))];
  const host = topics.length === 1 ? topics[0] : null;
  const readings = newest.filter((i) => i.id.startsWith(READING_PREFIX));
  const drawnAtSession = (id: string) => stage.layers[SESSION]?.hits.some((h) => h.id === id) ?? false;
  /** The mark of this kind of change, when the change is the subject's and it is drawn. */
  const markOf = (treatment: KnowledgeMotionItem['treatment'], subject: string) => (subject !== host ? null : readings.find((i) => i.treatment === treatment && drawnAtSession(i.id))?.id ?? null);
  // 3. A revision of a topic's knowledge.
  const revised = newest.find((i) => topic(i) && i.treatment === 'REVISE' && i.below !== undefined);
  if (revised !== undefined) return { kind: 'KNOWLEDGE_REVISED', topic: revised.id, mark: markOf('REVISE', revised.id) };
  if (host !== null && readings.some((i) => i.treatment === 'REVISE')) return { kind: 'KNOWLEDGE_REVISED', topic: host, mark: markOf('REVISE', host) };
  // 4. Knowledge added in a topic; its mark when the Reading is drawn at SESSION.
  const grew = newest.find((i) => topic(i) && i.treatment === 'GROW');
  const added = host === null ? undefined : readings.find((i) => i.treatment === 'RESOLVE');
  const subject = grew?.id ?? (added === undefined ? null : host);
  if (subject !== null) {
    // R3 WP2: nothing new stated, but a conclusion rests on more than it did.
    if (added === undefined && host !== null && readings.some((i) => i.treatment === 'GROW')) return { kind: 'EVIDENCE_CHANGED', topic: host, mark: markOf('GROW', host) };
    const mark = added !== undefined && subject === host && drawnAtSession(added.id) ? added.id : null;
    const of = mark?.split('@')[0];
    const known = mark !== null && (stage.layers[SESSION]?.hits.some((h) => h.id !== mark && h.id.split('@')[0] === of) ?? false);
    return { kind: 'KNOWLEDGE_ADDED', topic: subject, mark, ...(known ? { known } : {}) };
  }
  // R3 WP2 (AM-04): the conversation came back to a topic already known, with nothing new about it.
  if (returned !== null) return { kind: 'TOPIC_RETURNED', topic: returned };
  // 5. Any other relation change: a kind or direction revised, or a relation withdrawn (exactly two topics revised everywhere).
  const revisedTies = newest.filter((i) => i.treatment === 'REVISE').map((i) => tiePairOf(i.id)).filter((p): p is { a: string; b: string } => p !== null);
  const withdrawn = items.filter((i) => topic(i) && i.treatment === 'REVISE' && i.below === undefined).map((i) => i.id);
  const pairs = [...revisedTies, ...(withdrawn.length === 2 ? [{ a: withdrawn[0], b: withdrawn[1] }] : [])];
  return pairs.length === 0 ? null : { kind: 'RELATION_CHANGED', pairs: pairs.map((p) => ({ ...p, established: false })) };
}

/** The canonical rung a shot rests at: its own, or for a framing the deepest canonical depth not closer than it. */
export function canonicalRungOf(shot: GuidedShot): number {
  if (shot.rung !== null) return shot.rung;
  return Math.max(WORLD, Math.min(LIVE_DEPTH_CEILING, Math.floor(Math.log(shot.to.scale) / Math.log(8) + 1e-9)));
}

/** True when `id` is drawn at the context's rung comfortably inside the band the stage is seen in. */
export function comfortablyInView(context: LiveDirectorContext, id: string): boolean {
  const hit = context.stage.layers[context.rung]?.hits.find((h) => h.id === id);
  if (hit === undefined) return false;
  const at = project(context.camera, context.view, hit.x, hit.y);
  const mx = context.view.width * LIVE_COMFORT_MARGIN;
  const my = Math.max(0, context.band.bottom - context.band.top) * LIVE_COMFORT_MARGIN;
  return at.x >= mx && at.x <= context.view.width - mx && at.y >= context.band.top + my && at.y <= context.band.bottom - my;
}

/** The marks a shot is about: a framing of the established topics frames every topic. */
const subjectsOf = (shot: GuidedShot, situation: CameraSituation): readonly string[] => (shot.kind === 'FRAME_ESTABLISHED_TOPICS' ? situation.topics : shot.subject !== undefined ? [shot.subject] : shot.ids);

/**
 * Proportionality: the development of a topic already comfortably in view holds (its own motion shows it), unless it is the
 * topic the conversation is at (`present`, R3 WP2: the one last approached or returned to), whose understanding is followed; a first shot
 * that would rest at the depth the camera already holds, with everything it is about already comfortably in view, is
 * dropped (what follows it, if anything, still plays, after its own hold).
 */
export function proportionate(cue: CameraCue, shots: readonly GuidedShot[], context: LiveDirectorContext, situation: CameraSituation, present: string | null = null): readonly GuidedShot[] {
  if ((cue.kind === 'KNOWLEDGE_ADDED' || cue.kind === 'KNOWLEDGE_REVISED' || cue.kind === 'EVIDENCE_CHANGED') && cue.topic !== present && comfortablyInView(context, cue.topic)) return [];
  const first = shots[0];
  if (first === undefined) return [];
  const framed = canonicalRungOf(first) === context.rung && subjectsOf(first, situation).every((id) => comfortablyInView(context, id));
  return framed ? shots.slice(1) : shots;
}

export interface LiveCameraDirector {
  readonly mode: LiveDirectorMode;
  /** The topic the guided camera's last close-up is aimed at (null: none, several framed, or the person moved it). */
  readonly aimed: string | null;
  /** The "Guided view" chip is shown: a move waits for the person (they hold the camera, read, or Reduce Motion is on). */
  readonly chipVisible: boolean;
  /** When the waiting move may be taken (the injected clock's ms), or null: the host's one timer. */
  readonly dueAt: number | null;
  /** The items new in one snapshot, and the topic just returned to, if any: the shot to play NOW, or null (held, waiting, or nothing to show). */
  deliver(items: readonly KnowledgeMotionItem[], context: LiveDirectorContext, returned?: string | null): GuidedShot | null;
  /** The host's timer reached `dueAt`: the shot to play now, or null. */
  due(context: LiveDirectorContext): GuidedShot | null;
  /**
   * The host started `shot`, which takes `durationMs` (0: instant). `arrived` false: the owner refused the acts and the
   * camera did not reach the shot's depth, so nothing is aimed (a later cue about that topic is not mistaken as shown).
   */
  played(shot: GuidedShot, durationMs: number, arrived?: boolean): void;
  /** The person took the camera (called before their act). */
  onManual(): void;
  /** The chip: back to GUIDED; the waiting move, if any, to play now (whatever the reading or Reduce Motion: the person asked). */
  resume(context: LiveDirectorContext): GuidedShot | null;
}

interface Slot {
  /** The shots still to play, in order. */
  shots: readonly GuidedShot[];
  /** The earliest it may play. */
  at: number;
  /** Offered by the chip (not played automatically). */
  held: boolean;
  /** The person asked for it (the chip): it plays whatever the reading or Reduce Motion. */
  granted: boolean;
}

export function createLiveCameraDirector({ now, calmGapMs = LIVE_CALM_GAP_MS }: { readonly now: () => number; readonly calmGapMs?: number }): LiveCameraDirector {
  let mode: LiveDirectorMode = 'GUIDED';
  let aimed: string | null = null;
  /** R3 WP2: the depth guidance itself brought the camera to: being there is not the person's reading. */
  let broughtTo: number | null = null;
  /** When the last guided move ends. */
  let busyUntil = -Infinity;
  /** ONE slot: the newest move not yet (fully) played. */
  let slot: Slot | null = null;

  const take = (context: LiveDirectorContext): GuidedShot | null => {
    if (slot === null) return null;
    if (!slot.granted && (mode === 'MANUAL' || context.reducedMotion || context.reading || (context.rung >= LIVE_READING_RUNG && context.rung !== broughtTo))) { slot.held = true; return null; }
    if (now() < slot.at) return null;
    const [shot, ...rest] = slot.shots;
    slot = rest.length === 0 ? null : { shots: rest, at: Infinity, held: false, granted: slot.granted };
    return shot ?? null;
  };

  return {
    get mode() { return mode; },
    get aimed() { return aimed; },
    get chipVisible() { return slot !== null && slot.held; },
    get dueAt() { return slot === null || slot.held || !Number.isFinite(slot.at) ? null : slot.at; },
    deliver(items, context, returned = null) {
      const cue = cueOfDelivery(items, context.stage, returned);
      if (cue === null) return null;
      const situation = liveSituation(context.stage, context.view, aimed);
      const shots = proportionate(cue, shotsForCue(cue, situation), context, situation, returned ?? aimed);
      // HOLD: nothing to show, or already shown. An older move still waiting is kept.
      if (shots.length === 0) return null;
      slot = { shots, at: Math.max(now(), busyUntil + calmGapMs) + (shots[0].holdBeforeMs ?? 0), held: false, granted: false };
      return take(context);
    },
    due(context) { return take(context); },
    played(shot, durationMs, arrived = true) {
      aimed = arrived ? shot.aims : null;
      broughtTo = arrived ? canonicalRungOf(shot) : null;
      busyUntil = now() + Math.max(0, durationMs);
      // The rest of the same move follows after its own hold (the reveal is given time to be seen), not after the calm gap.
      if (slot !== null && !Number.isFinite(slot.at)) slot.at = busyUntil + (slot.shots[0]?.holdBeforeMs ?? 0);
    },
    onManual() {
      mode = 'MANUAL';
      aimed = null;
      broughtTo = null;
      if (slot !== null) { slot.held = true; slot.granted = false; if (!Number.isFinite(slot.at)) slot.at = now(); }
    },
    resume(context) {
      mode = 'GUIDED';
      if (slot === null) return null;
      slot = { ...slot, at: now(), held: false, granted: true };
      return take(context);
    },
  };
}

/** A point helper for hosts: where a stage mark is drawn on the glass under a camera, or null when it is not drawn at `rung`. */
export function screenPointOf(stage: Stage, rung: number, id: string, camera: NasijCamera, view: NasijView): GuidedPoint | null {
  const hit = stage.layers[rung]?.hits.find((h) => h.id === id);
  return hit === undefined ? null : project(camera, view, hit.x, hit.y);
}
