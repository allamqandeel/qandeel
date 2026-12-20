// ISR-01 ARC 1 Stage 3 (WP3.1, contract §4 "Signals (deterministic)") - what looks wrong in the person's world.
//
// Pure functions over the world as the database released it. A signal is never a decision: it only selects what the
// STEWARDSHIP role is asked about (one request per signal), and it returns ids only - no text leaves a signal.
//
//   LIKELY_DUPLICATE    a CANDIDATE pair (F-2, the Product Owner's decision of 2026-12-20; `duplicatePairEvidence`): (a) the
//                       two topic vectors (0284: the grounded name and gist, text-embedding-3-small) are very near; or (b)
//                       near AND resting on shared or adjacent evidence (an evidence item citing units of both, or units
//                       said close together in one conversation) or on longitudinal continuity (the person came back to it
//                       in a later conversation); or (c) near by name / gist terms (the ONE Arabic comparison normaliser,
//                       light stem and stop list of the Memory index - `memory/memory-retrieval-terms.ts`) or the same name,
//                       AND resting on shared or adjacent evidence. Nearest meaning first. A pair the world relates as
//                       PART_OF, CONTAINS or NOT_RELATED, or the person kept apart, is never signalled (§2.3). Similarity
//                       only selects what is ASKED: the model, the validator and the stability rule (amendment C: "semantic
//                       similarity alone never merges") are unchanged.
//   THIN_TOPIC          at most one unit of the person, and no person-owned evidence beyond its establishment.
//   NAME_DRIFT          the name matched the topic's first units of the person and matches none of its recent ones; a
//                       name the person gave is never signalled.
//   TWO_MATTERS         the person's units of one topic fall into two (or more) clusters sharing no reference: no evidence
//                       item cites units of both, and no content term is common to both.
//   MISATTRIBUTED_UNIT  a unit of the person whose own person-owned evidence is about another topic in force (and none about
//                       the topic it is in), or that the person DENIED belongs to the topic it is in. A unit the person
//                       placed is never signalled.
//   UNNAMED_TOPIC       (Stage 3 amendment 4, natural separation) a topic in force with no name at all - established unnamed
//                       when the person confirmed a separation their words supported no name for - that the person has not
//                       named either; it may lead only to a RENAME from the person's own words.

import { memoryRetrievalTerms } from '../../memory/memory-retrieval-terms';
import type { EvidenceOwner } from '../interpretation.types';
import type { StewardshipSignal, StewardshipTopic, StewardshipUnit, StewardshipWorld } from './stewardship.types';

export const STEWARDSHIP_SIGNAL_POLICY = Object.freeze({
  /** Rule (c): Jaccard of the two topics' name + gist terms at or above which they are near. */
  termNearness: 0.5,
  // The three LIKELY_DUPLICATE meaning thresholds (F-2) are PROVISIONAL PLACEHOLDERS awaiting the development calibration:
  // the integration owner sets their final values from the development measurement (never from holdout data).
  /** Rule (a), PROVISIONAL: cosine of the two topic vectors at or above which meaning ALONE nominates the pair. */
  cosineStrong: 0.8,
  /** Rule (b), PROVISIONAL: cosine at or above which a pair with shared / adjacent evidence or longitudinal continuity is nominated. */
  cosineSupported: 0.65,
  /** Rule (b), PROVISIONAL: units of the person in different conversations at least this far apart are a return to the subject. */
  longitudinalGapMs: 7 * 24 * 60 * 60 * 1000,
  /** Units of one conversation at most this many positions apart are adjacent. */
  adjacentPositions: 6,
  /** NAME_DRIFT looks at this many of the person's first and most recent units... */
  driftWindow: 6,
  /** ...and only on a topic with at least this many units of the person. */
  driftMinimumUnits: 8,
  /** TWO_MATTERS: each cluster holds at least this many units of the person. */
  clusterMinimumUnits: 2,
});

/** The relations that keep two topics distinct (§2.3): never signalled as duplicates, never merged. */
export const DISTINCT_RELATIONS: ReadonlySet<string> = new Set(['PART_OF', 'CONTAINS', 'NOT_RELATED']);

/** The owners that support a statement as the person's (0238 `evidence_owner_supports_v1`, without DENIED). */
const SUPPORTING_OWNERS: ReadonlySet<EvidenceOwner> = new Set<EvidenceOwner>(['STATED', 'IMPLIED', 'CONFIRMED', 'REPORTED']);

/** The comparison terms of a text: the Memory index's normaliser, stop list and light stem. */
export function comparisonTerms(text: string | null): Set<string> {
  return new Set(text === null ? [] : memoryRetrievalTerms(text));
}

export function jaccard(a: ReadonlySet<string>, b: ReadonlySet<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let shared = 0;
  for (const term of a) if (b.has(term)) shared += 1;
  return shared / (a.size + b.size - shared);
}

/** Cosine of two vectors; null when either is absent, empty, of another length, or zero. */
export function cosine(a: readonly number[] | null, b: readonly number[] | null): number | null {
  if (a === null || b === null || a.length === 0 || a.length !== b.length) return null;
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let index = 0; index < a.length; index += 1) {
    dot += a[index] * b[index];
    na += a[index] * a[index];
    nb += b[index] * b[index];
  }
  return na === 0 || nb === 0 ? null : dot / Math.sqrt(na * nb);
}

const personUnits = (topic: StewardshipTopic): StewardshipUnit[] => topic.units.filter((unit) => unit.speaker === 'USER');
const termsOfUnits = (units: readonly StewardshipUnit[]): Set<string> => {
  const terms = new Set<string>();
  for (const unit of units) for (const term of comparisonTerms(unit.text)) terms.add(term);
  return terms;
};
const intersects = (a: ReadonlySet<string>, b: ReadonlySet<string>): boolean => [...a].some((term) => b.has(term));

/** The two topics are related in the world in a way that keeps them distinct (either direction). */
export function relatedAsDistinct(world: Pick<StewardshipWorld, 'relations'>, a: string, b: string): boolean {
  return world.relations.some((relation) => DISTINCT_RELATIONS.has(relation.relation)
    && ((relation.threadId === a && relation.relatedThreadId === b) || (relation.threadId === b && relation.relatedThreadId === a)));
}

/**
 * The person kept the two topics apart by an act of their own: a separation (SPLIT) or a reinstatement naming both (the
 * undoing of a merge). Such a pair is never a candidate; the database would refuse its merge anyway (ACT_OVERRULES_PERSON).
 */
export function personKeptApart(world: Pick<StewardshipWorld, 'acts'>, a: string, b: string): boolean {
  return world.acts.some((act) => act.author === 'PERSON' && (act.kind === 'SPLIT' || act.kind === 'REINSTATE')
    && act.threadIds.includes(a) && act.threadIds.includes(b));
}

/** Rule (c)'s nearness: the name + gist terms (Jaccard >= termNearness) or the same name. Never the vectors. */
export function nearByName(a: StewardshipTopic, b: StewardshipTopic, policy = STEWARDSHIP_SIGNAL_POLICY): boolean {
  return nameGistJaccard(a, b) >= policy.termNearness || sameName(a, b);
}

/** Jaccard of the two topics' name + gist comparison terms. */
export function nameGistJaccard(a: StewardshipTopic, b: StewardshipTopic): number {
  return jaccard(comparisonTerms([a.name ?? '', a.gist ?? ''].join(' ')), comparisonTerms([b.name ?? '', b.gist ?? ''].join(' ')));
}

/** The two names have the same comparison terms (and have some). */
export function sameName(a: StewardshipTopic, b: StewardshipTopic): boolean {
  const nameA = comparisonTerms(a.name);
  const nameB = comparisonTerms(b.name);
  return nameA.size > 0 && nameA.size === nameB.size && [...nameA].every((term) => nameB.has(term));
}

/** The two topics rest on shared evidence (one item cites units of both) or adjacent evidence (close in one conversation). */
export function sharedOrAdjacentEvidence(a: StewardshipTopic, b: StewardshipTopic, policy = STEWARDSHIP_SIGNAL_POLICY): boolean {
  const itemsA = new Set(a.units.flatMap((unit) => unit.evidence.map((item) => item.itemId)));
  if (b.units.some((unit) => unit.evidence.some((item) => itemsA.has(item.itemId)))) return true;
  return a.units.some((unitA) => b.units.some((unitB) => unitA.sessionId === unitB.sessionId
    && Math.abs(unitA.ordinal - unitB.ordinal) <= policy.adjacentPositions));
}

/**
 * Longitudinal continuity: the person came back to it later - a unit of the person in one topic and a unit of the person in
 * the other lie in DIFFERENT conversations at least `longitudinalGapMs` apart.
 */
export function longitudinalContinuity(a: StewardshipTopic, b: StewardshipTopic, policy = STEWARDSHIP_SIGNAL_POLICY): boolean {
  const at = (unit: StewardshipUnit): number => Date.parse(unit.committedAt);
  return personUnits(a).some((unitA) => personUnits(b).some((unitB) => unitA.sessionId !== unitB.sessionId
    && Number.isFinite(at(unitA)) && Number.isFinite(at(unitB)) && Math.abs(at(unitA) - at(unitB)) >= policy.longitudinalGapMs));
}

/** Which candidate rule nominated a pair (contract §4 as amended for F-2): (a) meaning alone, (b) meaning + support, (c) words + evidence. */
export type DuplicateCandidateRule = 'a' | 'b' | 'c';

/** The LIKELY_DUPLICATE ingredients of one pair. Ids and numbers only. */
export interface DuplicatePairEvidence {
  /** Cosine of the two topic vectors; null when either is absent. */
  readonly cosine: number | null;
  readonly terms: number;
  readonly sameName: boolean;
  readonly sharedOrAdjacent: boolean;
  readonly longitudinal: boolean;
  /** Related PART_OF / CONTAINS / NOT_RELATED, or kept apart by the person. */
  readonly keptDistinct: boolean;
  readonly rule: DuplicateCandidateRule | null;
}

/**
 * THE CANDIDATE RULE. A pair the world does not keep distinct is a candidate when ANY of:
 *   (a) cosine >= cosineStrong - meaning alone may nominate (the person returns to a subject in other words);
 *   (b) cosine >= cosineSupported AND (shared / adjacent evidence OR longitudinal continuity);
 *   (c) near by name / gist terms or the same name AND shared / adjacent evidence (the lexical rule, unchanged).
 * A candidate is only what the model is ASKED about: nothing merges on similarity (the validator, the stability rule -
 * "no merge from similarity alone", an IDENTITY item on the person's own words - and the act writer still decide).
 */
export function duplicatePairEvidence(world: Pick<StewardshipWorld, 'relations' | 'acts'>, a: StewardshipTopic, b: StewardshipTopic,
  policy = STEWARDSHIP_SIGNAL_POLICY): DuplicatePairEvidence {
  const similarity = cosine(a.embedding, b.embedding);
  const terms = nameGistJaccard(a, b);
  const same = sameName(a, b);
  const shared = sharedOrAdjacentEvidence(a, b, policy);
  const longitudinal = longitudinalContinuity(a, b, policy);
  const keptDistinct = relatedAsDistinct(world, a.threadId, b.threadId) || personKeptApart(world, a.threadId, b.threadId);
  let rule: DuplicateCandidateRule | null = null;
  if (!keptDistinct) {
    if (similarity !== null && similarity >= policy.cosineStrong) rule = 'a';
    else if (similarity !== null && similarity >= policy.cosineSupported && (shared || longitudinal)) rule = 'b';
    else if ((terms >= policy.termNearness || same) && shared) rule = 'c';
  }
  return { cosine: similarity, terms, sameName: same, sharedOrAdjacent: shared, longitudinal, keptDistinct, rule };
}

/** Every candidate pair, the strongest meaning first (the per-episode ask bound is spent on the nearest); ties by ids. */
export function likelyDuplicates(world: StewardshipWorld, policy = STEWARDSHIP_SIGNAL_POLICY): StewardshipSignal[] {
  const candidates: { a: string; b: string; cosine: number | null }[] = [];
  const topics = [...world.topics].sort((x, y) => x.threadId.localeCompare(y.threadId));
  for (let i = 0; i < topics.length; i += 1) {
    for (let j = i + 1; j < topics.length; j += 1) {
      const [a, b] = [topics[i], topics[j]];
      const evidence = duplicatePairEvidence(world, a, b, policy);
      if (evidence.rule !== null) candidates.push({ a: a.threadId, b: b.threadId, cosine: evidence.cosine });
    }
  }
  candidates.sort((x, y) => (y.cosine ?? Number.NEGATIVE_INFINITY) - (x.cosine ?? Number.NEGATIVE_INFINITY) || x.a.localeCompare(y.a) || x.b.localeCompare(y.b));
  return candidates.map((pair) => ({ kind: 'LIKELY_DUPLICATE' as const, threadIds: [pair.a, pair.b], cuIds: [] }));
}

export function thinTopics(world: StewardshipWorld): StewardshipSignal[] {
  return world.topics
    .filter((topic) => personUnits(topic).length <= 1 && topic.personEvidenceItems === 0)
    .map((topic) => ({ kind: 'THIN_TOPIC' as const, threadIds: [topic.threadId], cuIds: [] }));
}

export function nameDrift(world: StewardshipWorld, policy = STEWARDSHIP_SIGNAL_POLICY): StewardshipSignal[] {
  const signals: StewardshipSignal[] = [];
  for (const topic of world.topics) {
    if (topic.personNamed || topic.name === null) continue;
    const units = personUnits(topic);
    if (units.length < policy.driftMinimumUnits) continue;
    const name = comparisonTerms(topic.name);
    if (name.size === 0) continue;
    const matchedFirst = intersects(name, termsOfUnits(units.slice(0, policy.driftWindow)));
    const matchesRecent = intersects(name, termsOfUnits(units.slice(-policy.driftWindow)));
    if (matchedFirst && !matchesRecent) signals.push({ kind: 'NAME_DRIFT', threadIds: [topic.threadId], cuIds: [] });
  }
  return signals;
}

/** The clusters of the person's units of one topic: connected when they share an evidence item or a content term. */
export function unitClusters(topic: StewardshipTopic): StewardshipUnit[][] {
  const units = personUnits(topic);
  const terms = units.map((unit) => comparisonTerms(unit.text));
  const items = units.map((unit) => new Set(unit.evidence.map((item) => item.itemId)));
  const parent = units.map((_, index) => index);
  const find = (index: number): number => (parent[index] === index ? index : (parent[index] = find(parent[index])));
  for (let i = 0; i < units.length; i += 1) {
    for (let j = i + 1; j < units.length; j += 1) {
      if (intersects(terms[i], terms[j]) || intersects(items[i], items[j])) parent[find(i)] = find(j);
    }
  }
  const clusters = new Map<number, StewardshipUnit[]>();
  units.forEach((unit, index) => { const root = find(index); clusters.set(root, [...(clusters.get(root) ?? []), unit]); });
  return [...clusters.values()];
}

export function twoMatters(world: StewardshipWorld, policy = STEWARDSHIP_SIGNAL_POLICY): StewardshipSignal[] {
  const signals: StewardshipSignal[] = [];
  for (const topic of world.topics) {
    const clusters = unitClusters(topic).filter((cluster) => cluster.length >= policy.clusterMinimumUnits);
    if (clusters.length < 2) continue;
    // The smaller matter is the one pointed at (the candidate to leave); ties: the later-said one.
    const smallest = [...clusters].sort((x, y) => x.length - y.length || y[0].ordinal - x[0].ordinal)[0];
    signals.push({ kind: 'TWO_MATTERS', threadIds: [topic.threadId], cuIds: smallest.map((unit) => unit.cuId) });
  }
  return signals;
}

export function misattributedUnits(world: StewardshipWorld): StewardshipSignal[] {
  const inForce = new Set(world.topics.map((topic) => topic.threadId));
  const signals: StewardshipSignal[] = [];
  for (const topic of world.topics) {
    for (const unit of personUnits(topic)) {
      if (unit.attributionAuthor === 'PERSON') continue;
      const supporting = unit.evidence.filter((item) => SUPPORTING_OWNERS.has(item.owner));
      const denied = unit.evidence.some((item) => item.owner === 'DENIED' && item.subjectThreadId === topic.threadId);
      const elsewhere = [...new Set(supporting.map((item) => item.subjectThreadId)
        .filter((subject): subject is string => subject !== null && subject !== topic.threadId && inForce.has(subject)))].sort();
      const here = supporting.some((item) => item.subjectThreadId === topic.threadId);
      if (denied || (elsewhere.length > 0 && !here)) {
        signals.push({ kind: 'MISATTRIBUTED_UNIT', threadIds: [topic.threadId, ...elsewhere], cuIds: [unit.cuId] });
      }
    }
  }
  return signals;
}

/** Amendment 4: a topic with no name that the person has not named (their own name always outranks ANDEEL's). */
export function unnamedTopics(world: StewardshipWorld): StewardshipSignal[] {
  return world.topics
    .filter((topic) => topic.unnamed && !topic.personNamed && personUnits(topic).length > 0)
    .map((topic) => ({ kind: 'UNNAMED_TOPIC' as const, threadIds: [topic.threadId], cuIds: [] }));
}

/** Every signal of the world, in the order they are asked about: duplicates first (A1-T3), then the rest. */
export function stewardshipSignals(world: StewardshipWorld, policy = STEWARDSHIP_SIGNAL_POLICY): StewardshipSignal[] {
  return [...likelyDuplicates(world, policy), ...misattributedUnits(world), ...twoMatters(world, policy), ...thinTopics(world), ...nameDrift(world, policy),
    ...unnamedTopics(world)];
}
