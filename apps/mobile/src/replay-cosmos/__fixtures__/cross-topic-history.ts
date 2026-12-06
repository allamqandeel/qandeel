/**
 * COSMOS-CAMERA-MOTION-UNIFICATION-01 (RECOVERY-01 Task 7) — the Product Owner's cross-topic acceptance example, as a
 * SYNTHETIC historical Replay (no customer content; a test fixture, never production code).
 *
 * A topic formed in an EARLIER conversation ("a personal loss", formed on 1 October) is already in the opening knowledge
 * of this conversation's Replay (a Session-bound projection carries such a topic when it lies under the Session's
 * baseline: 0072 `get_session_historical_projection_v1`, `a.world_version <= baseline`). This conversation establishes a
 * current topic ("difficulties in a relationship") at moment 2; at moment 4 a relation between the two is understood
 * (0211 / 0213: a record known at that TC). The stages go through the production chain (`replayMomentStage`), each
 * carrying only what its own moment disclosed: no strand before moment 4.
 */
import type { DisclosedThreadRelation } from '@qandeel/runtime';
import { buildReplayCosmosTimeline, type ReplayCosmosMomentInput, type ReplayCosmosTimeline, type ReplayScope } from '../timeline';
import { stageOf, type Knowledge } from './synthetic-history';

export const LOSS = { id: 'loss01', x: -0.7, y: -0.5 };
export const RELATIONSHIP = { id: 'rel02', x: 0.6, y: 0.4 };
export const LOSS_MARK = `THREAD:${LOSS.id}`;
export const RELATIONSHIP_MARK = `THREAD:${RELATIONSHIP.id}`;
export const CROSS_NAMES = { [LOSS.id]: 'a personal loss', [RELATIONSHIP.id]: 'difficulties in a relationship' };
/** The moment at which the relation between the two topics is understood. */
export const RELATION_ORDINAL = 4;
export const CROSS_WINDOW_MS = 6000;
export const CROSS_LAG_MS = 1500;

const RELATED: readonly DisclosedThreadRelation[] = [{ a: LOSS.id, b: RELATIONSHIP.id, kind: 'RELATED' } as DisclosedThreadRelation];
const knowledge = (ordinal: number): Knowledge => ({ threads: ordinal >= 2 ? [LOSS, RELATIONSHIP] : [LOSS], readings: [] });

export const CROSS_STAGES = new Map([1, 2, 3, 4, 5, 6].map((o) => [o, stageOf(o, knowledge(o), CROSS_NAMES, o >= RELATION_ORDINAL ? RELATED : [])] as const));

/** The disclosure time of moment `ordinal` in the FULL timeline. */
export const crossAtMs = (ordinal: number) => (ordinal - 1) * CROSS_WINDOW_MS + CROSS_LAG_MS;

/**
 * The timeline: FULL, or (the acceptance example) a range opening after moment 1's disclosure, so the earlier
 * conversation's topic is the OPENING knowledge.
 */
export function crossTimeline(scope: ReplayScope = { kind: 'RANGE', startMs: 3000, endMs: 6 * CROSS_WINDOW_MS }): ReplayCosmosTimeline {
  const inputs: ReplayCosmosMomentInput[] = [1, 2, 3, 4, 5, 6].map((ordinal) => ({
    ordinal, tc: ordinal, windowStartMs: (ordinal - 1) * CROSS_WINDOW_MS, windowEndMs: ordinal * CROSS_WINDOW_MS, completeAtMs: (ordinal - 1) * CROSS_WINDOW_MS,
    availability: { kind: 'RECORDED', atMs: crossAtMs(ordinal) },
  }));
  const r = buildReplayCosmosTimeline(inputs, scope, { fps: 30, mode: 'UNESTABLISHED_PRESENTATION_GUARDS_ONLY' });
  if (!r.ok) throw new Error(r.reason);
  return r.timeline;
}
