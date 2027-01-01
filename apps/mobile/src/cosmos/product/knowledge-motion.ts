/**
 * LIVE-KNOWLEDGE-MOTION-01 (WP-1) — which knowledge ANDEEL has just COMMITTED, read from the open head of the ONE
 * projection cache, and nothing else.
 *
 * THE AUTHORITY. A disclosure of the open head (`tc === liveHead`, not sealed) carries the server's revision clock
 * (`revision.liveHead`, `revision.worldVersion`): "authoritative inputs only — the open head evolves with them". Two
 * open-head disclosures of the same Session differ only because knowledge was committed between their revisions: a
 * conversational unit (the Live Head) or a semantic event (the World Semantic Clock). The difference between two
 * disclosures at DIFFERENT, reader-chosen positions is navigation, and is never read here: the observer reads only the
 * Live Head the canonical state follows (FOLLOW_LIVE), and any break in that presence starts it again from nothing.
 *
 * WHAT IT DISTINGUISHES (the contract's eight cases):
 *  1. a topic newly established        — a Thread new at a later revision, established in THIS Session (`establishedSp`);
 *  2. knowledge committed in a topic   — a Thread↔Reading appearance new at a later revision;
 *  3. a semantic correction / revision — a Reading's version or status changed, or an appearance stopped / became current;
 *  4. a relation established           — a pair new in the 0210 / 0211 relations;
 *  5. a relation's kind or direction   — the same pair, another kind;
 *  6. a relation withdrawn             — the pair gone while BOTH topics are still disclosed (a `NOT_RELATED` record);
 *  7. existing knowledge newly visible — a Thread new to the read but NOT established in this Session: no formation,
 *                                        and the relations it brings into the read are not formed now either;
 *  8. a presentation-only update       — nothing here changed: no change at all.
 * A topic or an appearance that disappears (a refusal, a revoked authorization, a privacy deletion) is not a change of
 * knowledge here: it is gone from the next drawing at once and is never animated. A rename changes no fact read here.
 *
 * WHAT IT NEVER DOES. It calls nothing, schedules nothing and keeps no clock: every change is a pure function of two
 * held disclosures. It never infers a relation, a significance or a confidence, and it adds no threshold: the absence
 * of a change is a correct answer. Each fact family (the WORLD rung's topics and relations; the THREAD rung's
 * appearances; the ANALYTICAL rung's Readings) is compared only with its own last observation and only forward in
 * revision order, so reads of several depths landing in any order can never replay, reverse or duplicate a change, and
 * a family the person had not yet been shown (a deeper rung read for the first time) is learned, not announced.
 */

import type { HistoricalDisclosure, HistoricalRevision, ThreadRelationKind } from '@andeel/runtime';

import { detailOf } from '../../projection';

/** One committed change of knowledge, in the contract's terms. Ids are the canonical ones (no scene prefix). */
export type KnowledgeChange =
  | { readonly kind: 'TOPIC_ESTABLISHED'; readonly threadId: string }
  | { readonly kind: 'TOPIC_NEWLY_VISIBLE'; readonly threadId: string }
  | { readonly kind: 'KNOWLEDGE_ADDED'; readonly threadId: string; readonly readingId: string; readonly bindingId: string }
  | { readonly kind: 'KNOWLEDGE_REVISED'; readonly threadId: string; readonly readingId: string; readonly bindingId: string }
  /** R3 WP2 (AM-04): the same conclusion, on evidence it did not have. Evidence that left (a deletion) is not a change here. */
  | { readonly kind: 'EVIDENCE_CHANGED'; readonly threadId: string; readonly readingId: string; readonly bindingId: string }
  | { readonly kind: 'RELATION_ESTABLISHED'; readonly a: string; readonly b: string; readonly relation: ThreadRelationKind }
  | { readonly kind: 'RELATION_REVISED'; readonly a: string; readonly b: string; readonly from: ThreadRelationKind; readonly to: ThreadRelationKind }
  | { readonly kind: 'RELATION_WITHDRAWN'; readonly a: string; readonly b: string };

/**
 * The local treatments a changed mark may receive. RESOLVE: it forms; REVISE: what it states changed (a correction);
 * GROW (D-MOTION-01): a topic gained knowledge it holds deeper, shown only as its host indication; R3 WP2: a Reading too, whose
 * new evidence is drawn at the last depth.
 */
export type KnowledgeTreatment = 'RESOLVE' | 'REVISE' | 'GROW';

/**
 * One mark the stage resolves, by its stage id (`THREAD:<id>`, `READING:<id>@<binding>`, `TIE:THREAD:<a>|THREAD:<b>`).
 * `seq` orders items and is unique in the process (§7.2: ONE sequence for every owner); `below`, when set, limits the item to rungs shallower than it (a host's
 * indication where the changed detail itself is not drawn).
 */
export interface KnowledgeMotionItem {
  readonly seq: number;
  readonly id: string;
  readonly treatment: KnowledgeTreatment;
  readonly below?: number;
}

/** The newest items an owner keeps: a drawing bound. Older items have long finished; dropping them changes no knowledge. */
export const KNOWLEDGE_MOTION_RETAINED = 24;

type Revision = Pick<HistoricalRevision, 'liveHead' | 'worldVersion'>;
const later = (a: Revision, b: Revision): boolean => a.liveHead > b.liveHead || (a.liveHead === b.liveHead && a.worldVersion > b.worldVersion);
const same = (a: Revision, b: Revision): boolean => a.liveHead === b.liveHead && a.worldVersion === b.worldVersion;
const revisionOf = (d: HistoricalDisclosure): Revision => ({ liveHead: d.revision.liveHead, worldVersion: d.revision.worldVersion });

interface WorldFacts {
  readonly at: Revision;
  readonly threads: ReadonlyMap<string, { readonly inSession: boolean }>;
  readonly relations: ReadonlyMap<string, ThreadRelationKind>;
}
/** R3 WP2: `detail`, the topics whose knowledge that read carried (null: every topic's). */
interface AppearanceFacts { readonly at: Revision; readonly detail: ReadonlySet<string> | null; readonly byBinding: ReadonlyMap<string, { readonly threadId: string; readonly readingId: string; readonly current: boolean; readonly boundSp: number }> }
interface EvidenceFacts { readonly at: Revision; readonly byReading: ReadonlyMap<string, ReadonlySet<string>> }
interface ReadingFacts { readonly at: Revision; readonly byId: ReadonlyMap<string, string> }

const pairKey = (a: string, b: string): string => `${a}|${b}`;

/** R3 WP2: the facts of one list, read once however many depths and answers carry that very list. */
const facts = new WeakMap<object, ReadonlyMap<string, unknown>>();
function factsOf<L extends object, V>(list: L, read: () => ReadonlyMap<string, V>): ReadonlyMap<string, V> {
  let known = facts.get(list) as ReadonlyMap<string, V> | undefined;
  if (known === undefined) { known = read(); facts.set(list, known); }
  return known;
}

function worldOf(d: HistoricalDisclosure): WorldFacts {
  return {
    at: revisionOf(d),
    threads: factsOf(d.world.threads, () => new Map(d.world.threads.map((t) => [t.id, { inSession: t.establishedInSession && t.establishedSp !== null }] as const))),
    relations: factsOf(d.world.relations, () => new Map(d.world.relations.map((r) => [pairKey(r.a, r.b), r.kind] as const))),
  };
}
function appearancesOf(d: HistoricalDisclosure): AppearanceFacts | null {
  if (d.thread.status !== 'DISCLOSED') return null;
  const { threadReadingAppearances } = d.thread.value;
  return { at: revisionOf(d), detail: detailOf(d), byBinding: factsOf(threadReadingAppearances, () => new Map(threadReadingAppearances.map((a) => [a.bindingId, { threadId: a.threadId, readingId: a.readingId, current: a.current, boundSp: a.boundSp }] as const))) };
}
function readingsOf(d: HistoricalDisclosure): ReadingFacts | null {
  if (d.analyticalObject.status !== 'DISCLOSED') return null;
  // A Reading's state as its own lineage states it: the then-current version and status. Its words are not compared.
  const { readings } = d.analyticalObject.value;
  return { at: revisionOf(d), byId: factsOf(readings, () => new Map(readings.map((r) => [r.id, `${r.versionAtTc}:${r.statusAtTc}`] as const))) };
}
function evidenceOf(d: HistoricalDisclosure): EvidenceFacts | null {
  if (d.sourceProvenance.status !== 'DISCLOSED') return null;
  const { evidenceParticipations } = d.sourceProvenance.value;
  return { at: revisionOf(d), byReading: factsOf(evidenceParticipations, () => {
    const by = new Map<string, Set<string>>();
    for (const e of evidenceParticipations) { let known = by.get(e.readingId); if (known === undefined) by.set(e.readingId, known = new Set()); known.add(`${e.role}:${e.evidenceId}`); }
    return by;
  }) };
}

export interface KnowledgeObserver {
  /**
   * The held open-head disclosures of the Live Head the canonical state follows, at any depth, in any order. Returns the
   * changes they newly establish (none on a first sight of a family, none for a revision already seen).
   */
  observe(sessionId: string, held: readonly HistoricalDisclosure[]): readonly KnowledgeChange[];
  /**
   * The presence was broken (the app left the foreground, the live delivery failed, the reader left the Live Head):
   * everything known is forgotten, and nothing held now — read before the break — may become the next baseline. The
   * first read after it is learned, not announced, so no backlog of what happened meanwhile is ever played.
   */
  interrupt(heldNow: readonly HistoricalDisclosure[]): void;
}

export function createKnowledgeObserver(): KnowledgeObserver {
  let session: string | null = null;
  let world: WorldFacts | null = null;
  let appearances: AppearanceFacts | null = null;
  let readings: ReadingFacts | null = null;
  let evidence: EvidenceFacts | null = null;
  /** R3 WP2: what was last learned beside them at the same revision: the same lists again teach nothing. */
  let joined: unknown = null; let beside: unknown = null;
  /** Disclosures read before the last break: never a baseline. Held weakly: the cache owns them. */
  let before = new WeakSet<HistoricalDisclosure>();

  const forget = () => { session = null; world = null; appearances = null; readings = null; evidence = null; joined = null; beside = null; };

  return {
    interrupt(heldNow) {
      forget();
      before = new WeakSet(heldNow);
    },
    observe(sessionId, held) {
      if (session !== sessionId) { forget(); session = sessionId; }
      const changes: KnowledgeChange[] = [];
      const open = held.filter((d) => d.sessionId === sessionId && !d.sealed && d.tc === d.liveHead && !before.has(d))
        .sort((x, y) => (later(revisionOf(x), revisionOf(y)) ? 1 : later(revisionOf(y), revisionOf(x)) ? -1 : 0));
      for (const d of open) {
        const at = revisionOf(d);
        const nextWorld = worldOf(d);
        if (world === null) world = nextWorld;
        else if (later(at, world.at)) {
          for (const [id, thread] of nextWorld.threads) {
            if (world.threads.has(id)) continue;
            changes.push(thread.inSession ? { kind: 'TOPIC_ESTABLISHED', threadId: id } : { kind: 'TOPIC_NEWLY_VISIBLE', threadId: id });
          }
          const shown = world.threads;
          // A relation is written only when one of its topics is established. A topic new to the read that was NOT
          // established now (case 7) brings its relations with it as existing knowledge: a pair new to the read is formed
          // now only when both topics were shown before, or one of them is established now.
          const establishedNow = (id: string) => !shown.has(id) && nextWorld.threads.get(id)?.inSession === true;
          const formedNow = (a: string, b: string) => (shown.has(a) && shown.has(b)) || establishedNow(a) || establishedNow(b);
          for (const [key, kind] of nextWorld.relations) {
            const known = world.relations.get(key);
            const [a, b] = key.split('|');
            if (known === undefined) { if (formedNow(a, b)) changes.push({ kind: 'RELATION_ESTABLISHED', a, b, relation: kind }); }
            else if (known !== kind) changes.push({ kind: 'RELATION_REVISED', a, b, from: known, to: kind });
          }
          for (const key of world.relations.keys()) {
            const [a, b] = key.split('|');
            // Withdrawn only while both topics are still disclosed: a topic that left the read took its relation with it.
            if (!nextWorld.relations.has(key) && nextWorld.threads.has(a) && nextWorld.threads.has(b)) changes.push({ kind: 'RELATION_WITHDRAWN', a, b });
          }
          world = nextWorld;
        } else if (same(at, world.at) && nextWorld.relations !== world.relations && nextWorld.relations !== joined) {
          // K-1.2 (relations): the 0210 writer records a relation AFTER the canonical commit and advances neither the Live
          // Head nor the World Semantic Clock, and the 0211 read is its own read beside the projection's. So a relation can
          // reach a later read of the SAME revision (another depth, a re-read), which draws it. It is learned there, never
          // announced: two reads of one revision cannot be ordered, and a strand already drawn must never form again at the
          // next revision. Only what a read adds is learned; a pair missing from one of them is not taken as a withdrawal.
          const relations = new Map(world.relations);
          for (const [key, kind] of nextWorld.relations) relations.set(key, kind);
          world = { ...world, relations }; joined = nextWorld.relations;
        }

        const nextAppearances = appearancesOf(d);
        if (nextAppearances !== null) {
          if (appearances === null) appearances = nextAppearances;
          else if (later(at, appearances.at)) {
            for (const [bindingId, next] of nextAppearances.byBinding) {
              const known = appearances.byBinding.get(bindingId);
              // R3 WP2: knowledge of a topic that was not read before (it lay outside the regions held) is shown now, not formed now,
              // unless it was placed there after what was last held.
              if (known === undefined && appearances.detail !== null && !appearances.detail.has(next.threadId) && next.boundSp <= appearances.at.liveHead
                && !changes.some((change) => change.kind === 'TOPIC_ESTABLISHED' && change.threadId === next.threadId)) continue;
              if (known === undefined) changes.push({ kind: 'KNOWLEDGE_ADDED', threadId: next.threadId, readingId: next.readingId, bindingId });
              else if (known.current !== next.current) changes.push({ kind: 'KNOWLEDGE_REVISED', threadId: next.threadId, readingId: next.readingId, bindingId });
            }
            appearances = nextAppearances;
          } else if (same(at, appearances.at) && nextAppearances.detail !== null && appearances.detail !== null && nextAppearances.byBinding !== appearances.byBinding && nextAppearances.byBinding !== beside) {
            beside = nextAppearances.byBinding;
            // Another region of the same revision: what it holds is learned beside what was held.
            appearances = { at: appearances.at, detail: new Set([...appearances.detail, ...nextAppearances.detail]), byBinding: new Map([...appearances.byBinding, ...nextAppearances.byBinding]) };
          }
        }

        const nextReadings = readingsOf(d);
        if (nextReadings !== null) {
          if (readings === null) readings = nextReadings;
          else if (later(at, readings.at)) {
            for (const [readingId, state] of nextReadings.byId) {
              const known = readings.byId.get(readingId);
              if (known === undefined || known === state || appearances === null) continue;
              // A Reading is drawn once per appearance: each appearance it has states the revision.
              for (const [bindingId, appearance] of appearances.byBinding) {
                if (appearance.readingId === readingId) changes.push({ kind: 'KNOWLEDGE_REVISED', threadId: appearance.threadId, readingId, bindingId });
              }
            }
            readings = nextReadings;
          }
        }

        const nextEvidence = evidenceOf(d);
        if (nextEvidence !== null) {
          if (evidence === null) evidence = nextEvidence;
          else if (later(at, evidence.at)) {
            const gained = new Set<string>();
            if (nextEvidence.byReading !== evidence.byReading) for (const [readingId, held] of nextEvidence.byReading) {
              const known = evidence.byReading.get(readingId);
              if (known !== undefined && [...held].some((id) => !known.has(id))) gained.add(readingId);
            }
            if (gained.size > 0 && appearances !== null) for (const [bindingId, appearance] of appearances.byBinding) {
              if (gained.has(appearance.readingId)) changes.push({ kind: 'EVIDENCE_CHANGED', threadId: appearance.threadId, readingId: appearance.readingId, bindingId });
            }
            evidence = nextEvidence;
          }
        }
      }
      return dedupe(changes);
    },
  };
}

function dedupe(changes: readonly KnowledgeChange[]): KnowledgeChange[] {
  const added = new Set(changes.filter((c) => c.kind === 'KNOWLEDGE_ADDED').map((c) => (c as { bindingId: string }).bindingId));
  const revised = new Set(changes.filter((c) => c.kind === 'KNOWLEDGE_REVISED').map((c) => (c as { bindingId: string }).bindingId));
  const seen = new Set<string>();
  const out: KnowledgeChange[] = [];
  for (const change of changes) {
    // An appearance that was just added is not also revised: it is new.
    if (change.kind === 'KNOWLEDGE_REVISED' && added.has(change.bindingId)) continue;
    if (change.kind === 'EVIDENCE_CHANGED' && (added.has(change.bindingId) || revised.has(change.bindingId))) continue;
    const key = JSON.stringify(change);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(change);
  }
  return out;
}

const threadMark = (id: string): string => `THREAD:${id}`;
const readingMark = (readingId: string, bindingId: string): string => `READING:${readingId}@${bindingId}`;
const tieMark = (a: string, b: string): string => `TIE:${threadMark(a)}|${threadMark(b)}`;

/** One treatment per mark, the strongest: a forming mark; a mark revised everywhere; a host's correction; a host's growth. */
const strength = (item: Omit<KnowledgeMotionItem, 'seq'>): number =>
  item.treatment === 'RESOLVE' ? 3 : item.below === undefined ? 2 : item.treatment === 'REVISE' ? 1 : 0;

/**
 * The marks a set of changes resolves, without seq (the owner numbers them). One treatment per mark: a forming mark is
 * not also revised; a mark revised everywhere is not also given its host-only indication; a host that both gained and
 * had corrected knowledge in one delivery states the correction (a correction is never shown as growth). A change that
 * is not knowledge formation (case 7) names no mark. Nothing is ordered: every item of one set begins together.
 */
export function knowledgeMotionOf(changes: readonly KnowledgeChange[]): Omit<KnowledgeMotionItem, 'seq'>[] {
  const items = new Map<string, Omit<KnowledgeMotionItem, 'seq'>>();
  const put = (item: Omit<KnowledgeMotionItem, 'seq'>) => {
    const known = items.get(item.id);
    if (known === undefined || strength(item) > strength(known)) items.set(item.id, item);
  };
  const resolve = (id: string) => put({ id, treatment: 'RESOLVE' });
  const revise = (id: string, below?: number) => put(below === undefined ? { id, treatment: 'REVISE' } : { id, treatment: 'REVISE', below });
  const grow = (id: string, below: number) => put({ id, treatment: 'GROW', below });
  for (const change of changes) if (change.kind === 'TOPIC_ESTABLISHED') resolve(threadMark(change.threadId));
  for (const change of changes) {
    switch (change.kind) {
      case 'KNOWLEDGE_ADDED':
        resolve(readingMark(change.readingId, change.bindingId));
        // The Reading is drawn from the THREAD rung on; above it, its host topic indicates that it grew (D-MOTION-01:
        // a brief brightening, never a dimming).
        grow(threadMark(change.threadId), 1);
        break;
      case 'KNOWLEDGE_REVISED':
        revise(readingMark(change.readingId, change.bindingId));
        revise(threadMark(change.threadId), 1);
        break;
      case 'EVIDENCE_CHANGED':
        grow(readingMark(change.readingId, change.bindingId), 4);
        grow(threadMark(change.threadId), 1);
        break;
      case 'RELATION_ESTABLISHED':
        resolve(tieMark(change.a, change.b));
        break;
      case 'RELATION_REVISED':
        revise(tieMark(change.a, change.b));
        break;
      case 'RELATION_WITHDRAWN':
        // The strand is already gone from the drawing (departures are immediate); the two topics state the revision.
        revise(threadMark(change.a));
        revise(threadMark(change.b));
        break;
      default:
        break;
    }
  }
  return [...items.values()];
}
