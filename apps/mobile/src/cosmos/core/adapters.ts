// COSMOS (experimental, isolated) — the adapters from the product's own read models to the scene input.
//
// These read the authority's answers and change nothing about them. Coordinates are subtracted in exact integers and
// only the DIFFERENCE from the scene origin becomes a float, so a place far from the canonical origin keeps its
// precision. The canonical orientation is world +y up; the stage's y runs down the screen.
//
// Types are imported as types only: this file stays free of React Native so the browser preview and the headless
// rasteriser can load it.

import type { DisclosedThreadRelation } from '@andeel/runtime';
import type { MapScene } from '../../map/projection/map-scene';
import type { PublicFieldEntry, PublicTopicSection, SharedFieldEntry } from '../../runtime-entry';
import { sceneWordsOf, type ReadingWordsCopy, type WordsDisclosure, type WordsLanguage } from './reading-words';
import { attendLayer, boundsOf, buildBaseLayer, dyeOfId, layerDigest, type Entity, type SceneInput, type Stage, type StageLayer, type StageWords, type Tie } from './stage';

/** Canonical world units per point at the first rung (the Map's frozen default scale). */
export const FAR_UNITS_PER_POINT = 8192;

export interface SceneOrigin { readonly x: bigint; readonly y: bigint }
interface Address { readonly x: bigint; readonly y: bigint }

export const toFarX = (origin: SceneOrigin, a: Address): number => Number(a.x - origin.x) / FAR_UNITS_PER_POINT;
export const toFarY = (origin: SceneOrigin, a: Address): number => -Number(a.y - origin.y) / FAR_UNITS_PER_POINT;
/** A FAR-point position back to canonical world units, rounded to the integer the authority speaks in. */
export const fromFar = (origin: SceneOrigin, x: number, y: number): Address => ({
  x: origin.x + BigInt(Math.round(x * FAR_UNITS_PER_POINT)),
  y: origin.y - BigInt(Math.round(y * FAR_UNITS_PER_POINT)),
});

// PO decision (2026-11-14): a Public Experience's dye comes from its OWN identity. It is not a category, a section, a
// rank or a popularity signal, and neighbours sharing or differing in hue means nothing. A section is shown only the
// way the existing contract shows it: as the reader's chosen filter, which recedes everything outside it.

export interface PublicSceneFacts {
  readonly entries: ReadonlyArray<PublicFieldEntry>;
  readonly focusId: string | null;
  /** The focused Experience's server-stated relations (ids of the other side), or none. */
  readonly relatedIds?: readonly string[];
  readonly section: PublicTopicSection | null;
  /** The served panel's content item count, once served. */
  readonly focusMotes?: number;
  readonly rtl: boolean;
}

export function publicScene(facts: PublicSceneFacts, origin: SceneOrigin): SceneInput {
  const entities: Entity[] = facts.entries.map((e) => ({
    id: e.id, kind: 'EXPERIENCE', x: toFarX(origin, e.address), y: toFarY(origin, e.address), dye: dyeOfId(e.id),
    label: e.title ?? e.meaning, fromRung: 0, region: e.region,
  }));
  const receded = facts.section === null ? undefined : new Set(facts.entries.filter((e) => e.section !== facts.section).map((e) => e.id));
  const ties: Tie[] = facts.focusId === null ? [] : (facts.relatedIds ?? []).map((id) => ({ a: facts.focusId as string, b: id }));
  return { world: 'PUBLIC', rungs: 3, entities, ties, focusId: facts.focusId, receded, focusMotes: facts.focusMotes, rtl: facts.rtl };
}

/** R3 WP2: the marks of one served list, made once: choosing a place changes none of them. */
const sharedMarks = new WeakMap<ReadonlyArray<SharedFieldEntry>, { readonly origin: SceneOrigin; readonly entities: Entity[] }>();
export function sharedScene(entries: ReadonlyArray<SharedFieldEntry>, focusId: string | null, rtl: boolean, origin: SceneOrigin, focusMotes?: number): SceneInput {
  const known = sharedMarks.get(entries);
  if (known !== undefined && known.origin === origin) return { world: 'SHARED', rungs: 3, entities: known.entities, focusId, focusMotes, rtl };
  // A Shared place carries no category the client may show: its dye comes from its own identity and groups nothing.
  const entities: Entity[] = entries.map((e) => ({
    id: e.id, kind: 'PLACE', x: toFarX(origin, e.address), y: toFarY(origin, e.address), dye: dyeOfId(e.id), label: e.meaning, fromRung: 0, region: e.region,
  }));
  sharedMarks.set(entries, { origin, entities });
  return { world: 'SHARED', rungs: 3, entities, focusId, focusMotes, rtl };
}

export const PERSONAL_DEPTHS = ['WORLD', 'THREAD', 'SESSION', 'ANALYTICAL_OBJECT', 'SOURCE_PROVENANCE'] as const;
export type PersonalDepth = (typeof PERSONAL_DEPTHS)[number];

/** R3 WP2: the ties of one list of relations between the topics of one scene, made once for the depths that share both. */
const tiesMade = new WeakMap<readonly DisclosedThreadRelation[], { readonly homes: MapScene['homes']; readonly ties: readonly Tie[] }>();
function tiesOf(relations: readonly DisclosedThreadRelation[], homes: MapScene['homes']): readonly Tie[] {
  if (relations.length === 0) return [];
  const known = tiesMade.get(relations);
  if (known !== undefined && known.homes === homes) return known.ties;
  const placed = new Set(homes.map((home) => home.id));
  const ties = relations.filter((r) => placed.has(r.a) && placed.has(r.b)).map((r) => ({ a: `THREAD:${r.a}`, b: `THREAD:${r.b}` }));
  tiesMade.set(relations, { homes, ties });
  return ties;
}

/** R3 WP2: the marks of a scene object that has not changed (`../../map/projection` gives the same object), made once. */
const marksMade = new WeakMap<MapScene['objects'][number], { readonly origin: SceneOrigin; readonly label: string | null; readonly marks: readonly Entity[] }>();

/**
 * One Personal scene, as the production derivation disclosed it at ONE depth and ONE time. Threads sit at their Homes;
 * a Reading is drawn once per contextual appearance, tied to the Thread that hosts it (the one relation the Personal
 * map may draw). Objects with no place are counted for the fringe and never given one.
 *
 * COSMOS E-2 corrections, Slice A (Product Owner D-3 / D-4, 2026-11-20): a Thread is labelled with the name the SERVER
 * disclosed for it — the person's own alias, else the person's own grounding wording — and nothing else. The renderer
 * invents no name: a Thread the server left unnamed, and every Reading, carries no label.
 *
 * MAP-RECOVERY-01 FIX-2 (the Product Owner's D1, 2026-12-02; migration 0211): `relations` are the topics' ESTABLISHED
 * relations the same read disclosed (as known at its position); each becomes a tie between the two Thread marks, drawn
 * only where both are placed. Nothing is related here that the server did not relate.
 */
export function personalScene(scene: MapScene, inspectedKey: string | null, rtl: boolean, origin: SceneOrigin, names?: ReadonlyMap<string, string>, relations: readonly DisclosedThreadRelation[] = [], track?: ReadonlySet<string>,
  words?: StageWords): SceneInput {
  const entities: Entity[] = [];
  let fringe = 0;
  for (const object of scene.objects) {
    const fromRung = PERSONAL_DEPTHS.indexOf(object.disclosedAtDepth as PersonalDepth);
    if (object.loci.length === 0) { fringe += 1; continue; }
    const label = object.family === 'THREAD' ? names?.get(object.id) ?? null : null;
    const made = marksMade.get(object);
    if (made !== undefined && made.origin === origin && made.label === label) { for (const mark of made.marks) entities.push(mark); continue; }
    const marks: Entity[] = [];
    for (const locus of object.loci) {
      if (locus.kind === 'THREAD_HOME') {
        marks.push({ id: object.key, kind: 'THREAD', x: toFarX(origin, locus.address), y: toFarY(origin, locus.address), dye: dyeOfId(object.id), label, fromRung });
      } else {
        marks.push({
          id: `${object.key}@${locus.bindingId}`, kind: 'READING', x: toFarX(origin, locus.hostAddress), y: toFarY(origin, locus.hostAddress), dye: dyeOfId(locus.threadId), label: null,
          hostId: `THREAD:${locus.threadId}`, ordinal: locus.ordinal, solid: locus.current, fromRung,
        });
      }
    }
    marksMade.set(object, { origin, label, marks });
    for (const mark of marks) entities.push(mark);
  }
  const focusId = focusedMark(entities, inspectedKey);
  const ties = tiesOf(relations, scene.homes);
  // LIVE-KNOWLEDGE-MOTION-01: the marks the owner's knowledge motion names, so that their drawing can be resolved alone.
  // SEMANTIC-ZOOM-RICHNESS-01 CP-1: the words this disclosure carries (undefined: the scene is exactly as before).
  return { world: 'PERSONAL', rungs: PERSONAL_DEPTHS.length, entities, ...(ties.length > 0 ? { ties } : {}), focusId, fringe, rtl, ...(track === undefined || track.size === 0 ? {} : { track }),
    ...(words === undefined ? {} : { words }) };
}

/**
 * SEMANTIC-ZOOM-RICHNESS-01 CP-1: the words of ONE disclosure for its Personal scene - what `sceneWordsOf` decides may be
 * said, the Readings the authority related, and the rungs they speak at. Null when the Analytical Object is not disclosed.
 *
 * Directive 2026-12-04 §10: the Session rung's own read withholds the Analytical Object (the depth law), so it carries
 * neither the link from a Reading to the person's words nor the Formal Question's text. The Session rung therefore draws
 * its blooms from the SAME position's Analytical Object read (`rungWordsOf`), which the map already holds - the sources
 * R1 named (`subjectGroundings` -> Moment, `questions` + `questionAppearances`); nothing more is read or disclosed.
 */
export function personalStageWords(disclosure: WordsDisclosure, copy: ReadingWordsCopy, language: WordsLanguage): StageWords | null {
  if (disclosure.analyticalObject.status !== 'DISCLOSED') return null;
  const value = (disclosure.analyticalObject as { readonly value: { readonly readingRelations?: readonly { readonly a: string; readonly b: string }[] } }).value;
  return {
    words: sceneWordsOf(disclosure, copy, language), language,
    fromRung: PERSONAL_DEPTHS.indexOf('ANALYTICAL_OBJECT'), evidenceRung: PERSONAL_DEPTHS.indexOf('SOURCE_PROVENANCE'), sessionRung: PERSONAL_DEPTHS.indexOf('SESSION'),
    relations: (value.readingRelations ?? []).map((r) => ({ a: `READING:${r.a}`, b: `READING:${r.b}` })),
  };
}

/** The words each rung's scene draws with: its own read's, except the Session rung, which takes the Analytical Object read's. */
export function rungWordsOf(own: readonly (StageWords | null)[]): (StageWords | null)[] {
  const session = PERSONAL_DEPTHS.indexOf('SESSION');
  return own.map((words, rung) => (rung === session ? own[PERSONAL_DEPTHS.indexOf('ANALYTICAL_OBJECT')] ?? null : words));
}

/** The mark an inspected object is: its own, or its first appearance. */
export const focusedMark = (entities: readonly Entity[], inspectedKey: string | null): string | null =>
  (inspectedKey === null ? null : entities.find((e) => e.id === inspectedKey || e.id.startsWith(`${inspectedKey}@`))?.id ?? null);

const MARK_FACTS = ['kind', 'x', 'y', 'dye', 'label', 'hostId', 'ordinal', 'solid', 'fromRung', 'region'] as const;
/**
 * R3 WP2 (AM-03): one object for one mark while nothing of it changes, across the rungs that draw it and the answers that
 * bring it again, so what was prepared from it is not prepared again. A mark no answer brings any more is not kept.
 */
const alike = (a: readonly unknown[], b: readonly unknown[]): boolean => a.length === b.length && a.every((v, i) => v === b[i]);
export function createMarkKeeper(): (rungs: readonly (SceneInput | null)[]) => (SceneInput | null)[] {
  let kept = new Map<string, Entity>();
  let last: readonly (SceneInput | null)[] = [];
  let lastGiven: readonly (SceneInput | null)[] = [];
  return (rungs) => {
    const next = new Map<string, Entity>();
    const out: (SceneInput | null)[] = [];
    rungs.forEach((scene, rung) => {
      if (scene === null) { out.push(null); return; }
      const before = last[rung]?.entities;
      // The rungs below the topics' own draw the same marks: they are looked at once.
      const above = rung > 0 ? rungs[rung - 1] : null; const given = lastGiven[rung];
      if (above != null && out[rung - 1] != null && alike(above.entities, scene.entities)) { out.push({ ...scene, entities: out[rung - 1]!.entities }); return; }
      if (before !== undefined && given != null && alike(given.entities, scene.entities)) { for (const e of before) next.set(e.id, e); out.push({ ...scene, entities: before }); return; }
      let same = before?.length === scene.entities.length;
      const entities = scene.entities.map((e, i) => {
        const known = next.get(e.id) ?? kept.get(e.id);
        const mark = known !== undefined && MARK_FACTS.every((fact) => known[fact] === e[fact]) ? known : e;
        next.set(e.id, mark);
        if (same && before![i] !== mark) same = false;
        return mark;
      });
      out.push({ ...scene, entities: same ? before! : entities });
    });
    kept = next; last = out; lastGiven = rungs;
    return out;
  };
}

const EMPTY_LAYER = (rung: number): StageLayer => ({ rung, sprites: [], lines: [], labels: [], hits: [] });

/**
 * The Personal stage across rungs. Each rung is its own authorised read; a rung the client does not hold contributes
 * no layer and is reported as unheld, so the camera shows its held neighbour instead of guessing.
 */
export function personalDrawList(byRung: ReadonlyArray<SceneInput | null>, base: (scene: SceneInput, rung: number) => StageLayer = buildBaseLayer): { list: Stage; held: boolean[] } {
  const layers = byRung.map((input, rung) => (input === null ? EMPTY_LAYER(rung) : attendLayer(base(input, rung), input, rung)));
  const widest = byRung.find((input) => input !== null) ?? null;
  const deepest = [...byRung].reverse().find((input) => input !== null) ?? null;
  return {
    list: {
      world: 'PERSONAL', layers, bounds: widest === null ? null : boundsOf(widest.entities), horizon: null, fringe: deepest?.fringe ?? 0,
      digest: byRung.map((input, rung) => (input === null ? '--------' : layerDigest(layers[rung]))).join(''),
    },
    held: byRung.map((input) => input !== null),
  };
}

/**
 * R3 WP1 (QAN-BL-VOICE-24): one Personal owner's layers, kept while what they draw is unchanged. A rung draws ONE layer, its
 * own (each read used to be compiled at all five rungs, on every change); it is built again only when its own scene is
 * another one. `source` is what the scene was made from: the same source is the same scene. The call's attention is laid
 * over the kept layer, and a motion that ended only drops its spans, so neither rebuilds the world.
 */
export function createPersonalLayers(): (source: (rung: number) => readonly unknown[]) => (scene: SceneInput, rung: number) => StageLayer {
  const kept: ({ readonly source: readonly unknown[]; readonly track: ReadonlySet<string> | undefined; readonly layer: StageLayer } | null)[] = [];
  return (source) => (scene, rung) => {
    const from = source(rung);
    const last = kept[rung] ?? null;
    if (last !== null && last.source.length === from.length && last.source.every((part, i) => part === from[i])) {
      if (last.track === scene.track) return last.layer;
      const tracked = last.track;
      if (scene.track === undefined || (tracked !== undefined && [...scene.track].every((id) => tracked.has(id)))) {
        const { spans, ...rest } = last.layer;
        const layer: StageLayer = scene.track === undefined ? rest : { ...rest, spans: (spans ?? []).filter((span) => scene.track!.has(span.id)) };
        kept[rung] = { source: from, track: scene.track, layer };
        return layer;
      }
    }
    const layer = buildBaseLayer(scene, rung);
    kept[rung] = { source: from, track: scene.track, layer };
    return layer;
  };
}
