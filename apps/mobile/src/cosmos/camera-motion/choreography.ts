/**
 * COSMOS-CAMERA-MOTION-UNIFICATION-01 — knowledge-driven camera choreography: ONE table from a committed change of
 * knowledge (a `CameraCue`) to the guided shots it deserves, or to none (the camera HOLDS).
 *
 * Both surfaces ask it the same question:
 *  - the Replay camera plan derives its cues from consecutive HISTORICAL stages — only what a
 *    step had disclosed at its own disclosure time — and lays the shots out on presentation time; the video draws the
 *    same plan;
 *  - the live director (`./live-director.ts`) derives its cues from the knowledge ANDEEL has just committed
 *    (LIVE-KNOWLEDGE-MOTION-01's motion items, the ONE authoritative stream) and plays the shots through the owner's own
 *    canonical acts.
 * The table invents nothing: every target is a mark the caller says is drawn now (`pointOf`), never a guessed place. A
 * cue whose target is not drawn yields no shot. It calls nothing and keeps no state: the caller carries `aimed`.
 *
 * The rules are the Replay plan's v1.2 vocabulary (REPLAY-COSMOS-01, MAP-RECOVERY-01 M5 and FIX-4), unchanged, plus
 * Task 7's two:
 *  - FOLLOW to a related topic: a relation newly established between the topic the camera is aimed at and another
 *    drawn topic is framed (REVEAL_CONNECTION), then, after a hold that lets the strand be seen, the camera moves to the
 *    OTHER topic at THREAD (the cross-topic scenario: "zoom out, reveal the relation, move toward the related topic");
 *  - a surface depth ceiling: a guided shot never takes the camera deeper than `depthCeiling` (Live: THREAD — the deeper
 *    depths are the person's to enter; Replay and its video: SESSION, as v1.2 already does). Knowledge below the ceiling
 *    is approached at the deepest depth allowed, or HOLDS when the camera is already aimed at its topic (the knowledge
 *    motion itself shows it: a GROW on the topic, a forming mark).
 *
 * R3 WP2 (AM-04, the approved flexible depth guide): on a surface whose ceiling is below SESSION (Live: the fifth depth),
 * knowledge is approached at the depth it is understood at (`KNOWLEDGE_DEPTH`): a known conclusion met again in new words, at
 * the person's words; a conclusion formed or changed, at the conclusion; its evidence changed, at its sources. A depth whose
 * marks are not drawn yields the next shallower one. The Replay and its video keep SESSION, and every shot they had.
 */
import type { NasijCamera } from '../core/camera';
import type { GuidedView } from './path';
import { APPROACH_LIFT, approachCamera, frameCamera, frameHolds, type GuidedPoint, type ShotKind } from './shots';

/** One committed change of knowledge, in stage ids (`THREAD:<id>`, a rung-2 appearance hit id). */
export type CameraCue =
  /** A topic newly established; `topicCount`: how many topics are drawn now, it included. */
  | { readonly kind: 'TOPIC_ESTABLISHED'; readonly topic: string; readonly topicCount: number }
  /** A drawn topic renamed, or the conversation came back to it (MAP-RECOVERY-01 M5). */
  | { readonly kind: 'TOPIC_RENAMED' | 'TOPIC_RETURNED'; readonly topic: string }
  /** Knowledge committed in a topic: `mark`, its appearance's hit id at SESSION (rung 2) when drawn there, else null. */
  | { readonly kind: 'KNOWLEDGE_ADDED'; readonly topic: string; readonly mark: string | null; /** The conclusion was known: these are new words for it. */ readonly known?: boolean }
  /** What a topic's knowledge states was corrected or revised. */
  | { readonly kind: 'KNOWLEDGE_REVISED'; readonly topic: string; readonly mark?: string | null }
  /** R3 WP2: a conclusion stands as it was, on more evidence for or against it. */
  | { readonly kind: 'EVIDENCE_CHANGED'; readonly topic: string; readonly mark: string | null }
  /** Relations between drawn topics understood (`established`), corrected or withdrawn at this change. */
  | { readonly kind: 'RELATION_CHANGED'; readonly pairs: readonly { readonly a: string; readonly b: string; readonly established: boolean }[] };

export interface CameraSituation {
  readonly view: GuidedView;
  /** Where a mark is drawn at a rung now, or null when it is not drawn there. */
  pointOf(rung: number, id: string): GuidedPoint | null;
  /** Every topic drawn now (stage ids). */
  readonly topics: readonly string[];
  /** The topic the camera's last close-up is aimed at (null: none, or several topics framed). */
  readonly aimed: string | null;
  /** The deepest rung a guided shot may reach on this surface. */
  readonly depthCeiling: number;
  /** R3 WP2 (Live): a framing that cannot hold its topics on one glass is not made; the topic itself is approached. */
  readonly framesMustHold?: boolean;
}

export interface GuidedShot {
  readonly kind: ShotKind;
  /** The marks the shot is about (the historical justification in a Replay). */
  readonly ids: readonly string[];
  readonly to: NasijCamera;
  /** The canonical depth the shot rests at, or null for a framing (a scale between depths). */
  readonly rung: number | null;
  /** The topic the camera is aimed at once the shot ends (null: none). */
  readonly aims: string | null;
  /** R3 WP2: the mark the shot arrives at, when it is not the aimed topic itself. */
  readonly subject?: string;
  /** A fixed duration (ms) instead of one proportional to the path. */
  readonly fixedMs?: number;
  /** A hold (ms) after the previous shot before this one starts: the reveal is given time to be seen. */
  readonly holdBeforeMs?: number;
}

/** Task 7: how long a newly revealed relation is held before the camera follows it to the related topic. */
export const FOLLOW_HOLD_MS = 1600;
/** v1.2: how long the camera drifts along a newly bound appearance. */
export const FOLLOW_APPEARANCE_MS = 2400;
const THREAD = 1;
const SESSION = 2;
/** R3 WP2 (AM-04): the depth each kind of understanding is met at. */
export const KNOWLEDGE_DEPTH = Object.freeze({ WORDS: 2, CONCLUSION: 3, EVIDENCE: 4 });

const approachTopic = (situation: CameraSituation, topic: string): GuidedShot | null => {
  const p = situation.pointOf(THREAD, topic);
  return p === null ? null : { kind: 'APPROACH_TOPIC', ids: [topic], to: approachCamera(p, THREAD, APPROACH_LIFT), rung: THREAD, aims: topic };
};

/** R3 WP2: straight to a conclusion's mark, at `depth` or the deepest shallower one that draws it; null: not on this surface. */
const approachKnowledge = (situation: CameraSituation, topic: string, mark: string | null | undefined, depth: number): GuidedShot | null => {
  if (mark == null || situation.depthCeiling <= SESSION) return null;
  for (let rung = Math.min(depth, situation.depthCeiling); rung >= SESSION; rung -= 1) {
    const p = situation.pointOf(rung, mark);
    if (p !== null) return { kind: 'APPROACH_KNOWLEDGE', ids: [mark.split('@')[0]], to: approachCamera(p, rung, 10), rung, aims: topic, subject: mark };
  }
  return null;
};

/** The shots one cue deserves, in order; empty: the camera holds. Pure. */
export function shotsForCue(cue: CameraCue, situation: CameraSituation): readonly GuidedShot[] {
  const { view } = situation;
  switch (cue.kind) {
    case 'TOPIC_ESTABLISHED': {
      if (cue.topicCount >= 3 && cue.topicCount % 3 === 0) {
        const points = situation.topics.map((id) => situation.pointOf(0, id)).filter((p): p is GuidedPoint => p !== null);
        if (situation.framesMustHold !== true || frameHolds(view, points)) return [{ kind: 'FRAME_ESTABLISHED_TOPICS', ids: [cue.topic], to: frameCamera(view, points, 1.6), rung: null, aims: null }];
      }
      const shot = approachTopic(situation, cue.topic);
      return shot === null ? [] : [shot];
    }
    case 'TOPIC_RENAMED':
    case 'TOPIC_RETURNED': {
      if (cue.topic === situation.aimed) return [];
      const shot = approachTopic(situation, cue.topic);
      return shot === null ? [] : [shot];
    }
    case 'EVIDENCE_CHANGED':
    case 'KNOWLEDGE_REVISED': {
      const deep = approachKnowledge(situation, cue.topic, cue.mark, cue.kind === 'EVIDENCE_CHANGED' ? KNOWLEDGE_DEPTH.EVIDENCE : KNOWLEDGE_DEPTH.CONCLUSION);
      if (deep !== null) return [deep];
      if (cue.topic === situation.aimed) return [];
      const shot = approachTopic(situation, cue.topic);
      return shot === null ? [] : [shot];
    }
    case 'KNOWLEDGE_ADDED': {
      const deep = approachKnowledge(situation, cue.topic, cue.mark, cue.known === true ? KNOWLEDGE_DEPTH.WORDS : KNOWLEDGE_DEPTH.CONCLUSION);
      if (deep !== null) return [deep];
      const host = situation.pointOf(SESSION, cue.topic);
      const mark = cue.mark === null ? null : situation.pointOf(SESSION, cue.mark);
      if (situation.depthCeiling >= SESSION && host !== null && mark !== null && cue.mark !== null) {
        return [
          { kind: 'REVEAL_CONNECTION', ids: [cue.mark.split('@')[0]], to: approachCamera(host, SESSION, 10), rung: SESSION, aims: cue.topic },
          { kind: 'FOLLOW_CONNECTION', ids: [cue.mark.split('@')[0]], to: { cx: (host.x + mark.x * 2) / 3, cy: (host.y + mark.y * 2) / 3, scale: approachCamera(host, SESSION).scale }, rung: SESSION, aims: cue.topic, fixedMs: FOLLOW_APPEARANCE_MS },
        ];
      }
      if (cue.topic === situation.aimed) return [];
      const shot = approachTopic(situation, cue.topic);
      return shot === null ? [] : [shot];
    }
    case 'RELATION_CHANGED': {
      const drawn = cue.pairs.filter((r) => situation.topics.includes(r.a) && situation.topics.includes(r.b));
      if (drawn.length === 0) return [];
      const ends = [...new Set(drawn.flatMap((r) => [r.a, r.b]))];
      const points = ends.map((id) => situation.pointOf(0, id)).filter((p): p is GuidedPoint => p !== null);
      if (points.length < 2) return [];
      if (situation.framesMustHold === true && !frameHolds(view, points)) {
        // Too far apart for one glass: the camera goes to the related topic itself (the one it is not aimed at).
        const far = approachTopic(situation, ends.find((id) => id !== situation.aimed) ?? ends[0]);
        return far === null || !drawn.some((r) => r.established) ? [] : [far];
      }
      const reveal: GuidedShot = { kind: 'REVEAL_CONNECTION', ids: ends, to: frameCamera(view, points, 1.6), rung: null, aims: null };
      // Task 7: one relation newly established from the topic the camera was aimed at: follow it to the related topic.
      const only = drawn.length === 1 ? drawn[0] : null;
      const other = only === null || !only.established || situation.depthCeiling < THREAD ? null
        : situation.aimed === only.a ? only.b : situation.aimed === only.b ? only.a : null;
      const follow = other === null ? null : approachTopic(situation, other);
      return follow === null ? [reveal] : [reveal, { ...follow, kind: 'FOLLOW_CONNECTION', ids: [other as string], holdBeforeMs: FOLLOW_HOLD_MS }];
    }
  }
}
