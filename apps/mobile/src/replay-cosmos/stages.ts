/**
 * REPLAY-COSMOS-01 — the COSMOS stage of ONE disclosed moment, through the PRODUCTION Personal chain only.
 *
 * Per Personal depth, the T-04 scene the governed adapter disclosed for that (moment, depth) — `discloseReplayMoment` →
 * `mapInspectionContext`, exactly as the live Personal owner reads its own projection — becomes, through the production
 * `personalScene` → `personalDrawList`, the ONE stage both the app and the video draw. Nothing here places, names,
 * relates or discloses anything itself: a Thread is labelled only with a name the Replay disclosed for it, and no focus
 * ring is drawn (a Replay records no inspection; the live map's rings are the live reader's).
 *
 * INTEL-LIVE-01 CP3 (Lane B): a stage keeps the rung inputs it was compiled from, so the Replay can draw the calls'
 * attention over it (`replayAttentionStage`) through the same production chain — the live owner's own fold: the marks on
 * every rung the stage holds, a glow of a body the person already has, else an ember. The Lane A stage itself is
 * unchanged.
 */
import type { DisclosedThreadRelation, ThreadRelationKind } from '@qandeel/runtime';
import { PERSONAL_DEPTHS, personalDrawList, personalScene } from '../cosmos/core/adapters';
import type { AttentionField, AttentionMark, SceneInput, Stage, StageHit, StageWords } from '../cosmos/core/stage';
import type { MapScene } from '../map';

/** The production owners' scene origin (owner-core ORIGIN). */
const ORIGIN = { x: BigInt(0), y: BigInt(0) };

export interface ReplayMomentStage {
  readonly ordinal: number;
  readonly list: Stage;
  readonly held: readonly boolean[];
  /** Each drawn Reading appearance (its production mark id) → the Thread mark it is bound to, from the disclosed scenes. */
  readonly hosts: ReadonlyMap<string, string>;
  /** INTEL-LIVE-01 CP3: the production scene of each rung (null: unheld), the inputs `list` was compiled from. */
  readonly rungs: readonly (SceneInput | null)[];
  /**
   * MAP-RECOVERY-01 (M5): the Thread marks whose historical state AT THIS TC says the conversation reopened them (the
   * conversation came back to a topic it had left — 0070 / INTEL-04 0194, a historical fact of that position, never a
   * later one). The camera plan reads it to show a return to a topic. Nothing is drawn from it.
   */
  readonly reopened: readonly string[];
  /**
   * MAP-RECOVERY-01 FIX-2 (0211): the established relations AT THIS TC between two drawn Thread marks (the strand the
   * stage draws), as the Replay disclosed them for this moment. The camera plan reads it to show a relation that was
   * understood, corrected or withdrawn at the position it happened.
   */
  readonly relations: readonly { readonly a: string; readonly b: string; readonly kind: ThreadRelationKind }[];
}

/**
 * The stage of one moment. `scenes[r]` is the scene disclosed at PERSONAL_DEPTHS[r] (null: that depth disclosed none,
 * which the production chain holds as an unheld rung). `names`: Thread id → the name the Replay disclosed (absent: no
 * label — never invented).
 */
export function replayMomentStage(ordinal: number, scenes: readonly (MapScene | null)[], names: ReadonlyMap<string, string>, rtl: boolean, reopenedThreadIds: readonly string[] = [], relations: readonly DisclosedThreadRelation[] = [],
  words: readonly (StageWords | null)[] = []): ReplayMomentStage {
  if (scenes.length !== PERSONAL_DEPTHS.length) throw new Error('replayMomentStage: one scene (or null) per Personal depth');
  // SEMANTIC-ZOOM-RICHNESS-01 CP-1 (H-2): each rung's words, from that rung's own moment read (none: exactly as before).
  const byRung = scenes.map((scene, rung) => (scene === null ? null : personalScene(scene, null, rtl, ORIGIN, names, relations, undefined, words[rung] ?? undefined)));
  const { list, held } = personalDrawList(byRung);
  const hosts = new Map<string, string>();
  for (const input of byRung) for (const e of input?.entities ?? []) if (e.kind === 'READING' && e.hostId !== undefined) hosts.set(e.id, e.hostId);
  const drawn = marksOf(list).threads;
  return {
    ordinal, list, held, hosts, rungs: byRung, reopened: reopenedThreadIds.map((id) => `THREAD:${id}`).filter((mark) => drawn.includes(mark)),
    relations: relations.map((r) => ({ a: `THREAD:${r.a}`, b: `THREAD:${r.b}`, kind: r.kind })).filter((r) => drawn.includes(r.a) && drawn.includes(r.b)),
  };
}

/** A stage with nothing disclosed: before the first disclosure of a scope that opens on nothing. */
export function emptyReplayStage(): ReplayMomentStage {
  return { ordinal: 0, ...personalDrawList(PERSONAL_DEPTHS.map(() => null)), hosts: new Map(), rungs: PERSONAL_DEPTHS.map(() => null), reopened: [], relations: [] };
}

/**
 * INTEL-LIVE-01 CP3: `stage` with the calls' attention `marks` drawn over it (oldest first; the production stage draws
 * the newest it can per rung), exactly as the live owner folds its layer: each held rung's scene gains the marks. Before
 * the first disclosure the stage holds no rung; the marks are then drawn on an empty field at every depth (the live map
 * always holds the person's field during a call; the Replay's, before its first disclosure, has nothing in it) — embers
 * only, nothing of Lane A invented. The camera plan and Lane A's stage are untouched.
 */

/**
 * QRE-02 correction round 01 (`about`): the field of a CLOSE view (`attentionFieldOf`, the rule Live uses too). The
 * embers are placed about the centre of every topic, which a close view of one topic does not show: for as long as the
 * guided camera held such a view, the call's in-speech attention was drawn off the glass (QRE-02: five and a half minutes
 * of one still topic). With `about`, the rungs from THREAD down lay the embers in the view's own field, which belongs to
 * no topic; WORLD is unchanged. Null / absent: exactly as before.
 */
export function replayAttentionStage(stage: ReplayMomentStage, marks: readonly AttentionMark[], rtl: boolean, about: AttentionField | null = null): ReplayMomentStage {
  const bare = stage.rungs.every((input) => input === null);
  const field = (): SceneInput => ({ world: 'PERSONAL', rungs: PERSONAL_DEPTHS.length, entities: [], focusId: null, fringe: 0, rtl });
  const byRung = stage.rungs.map((input) => (input === null ? (bare ? field() : null) : input)).map((input) => (input === null ? null : { ...input, attention: marks, ...(about === null ? {} : { attentionAbout: { x: about.x, y: about.y, fromRung: about.fromRung } }) }));
  const { list, held } = personalDrawList(byRung);
  return { ordinal: stage.ordinal, list, held, hosts: stage.hosts, rungs: stage.rungs, reopened: stage.reopened, relations: stage.relations };
}

/** A mark's position at one rung, from the production stage's own hit targets (never recomputed here). */
export function markOf(stage: Stage, rung: number, id: string): StageHit | null {
  const layer = stage.layers[rung];
  if (layer === undefined) return null;
  return layer.hits.find((h) => h.id === id || h.id.startsWith(`${id}@`)) ?? null;
}

/** The Thread and Reading marks a stage draws, by family (ids as the production stage keys them). */
export function marksOf(stage: Stage): { readonly threads: readonly string[]; readonly readings: readonly string[] } {
  const threads = new Set<string>();
  const readings = new Set<string>();
  for (const layer of stage.layers) {
    for (const hit of layer.hits) {
      if (hit.id.startsWith('THREAD:')) threads.add(hit.id);
      else if (hit.id.startsWith('READING:')) readings.add(hit.id.split('@')[0]);
    }
  }
  return { threads: [...threads].sort(), readings: [...readings].sort() };
}
