// ISR-01 ARC 2 / Stage 5 (contract section 3) - what engineering protects in a reflection. It judges no meaning.
//
// Refs are resolved to what this request really held; a fact rests on the person's own words, typed or
// heard (which words were heard uncertainly is told to Luna, who weighs them: 0302); a secret, a sensitive matter nobody stated, an unresolvable ref cost only the entry
// that holds them. What Luna understood is otherwise stored as she gave it.
import { randomUUID } from 'node:crypto';
import { checkSensitiveInference } from '../cognition/sensitive-inference';
import type { HypothesisStatus } from '../hypothesis/hypothesis.types';
import type { FormationStanding, VerifiedFormation } from '../knowledge-formation/knowledge-formation.types';
import { FORMATION_PENDING_STATES, FORMATION_STANDINGS } from '../knowledge-formation/knowledge-formation.types';
import { verifyFormationWith } from '../knowledge-formation/knowledge-formation.verifier';
import { containsObviousSecret, normalizeMemoryContent } from '../memory/memory-write-evaluator.service';
import { verifyMemoryProposals } from '../personal-understanding/personal-understanding-capture.verifier';
import { verifyFactV3, type SemanticContext } from '../personal-understanding/personal-understanding-semantic.verifier';
import { recentTurnHandle, type PersonalUnderstandingCaptureCommandV3, type UnderstandingFactProposalV3, type VerifiedUnderstandingCorrection,
  type VerifiedUnderstandingItemV3 } from '../personal-understanding/personal-understanding.types';
import { captureCommandPayload } from '../post-response-intelligence/post-response-intelligence.repository';
import { MAX_COME_BACK_CHARS, MAX_CONTEXT_DESCRIPTION_CHARS, MAX_CONTEXT_NAME_CHARS, MAX_NOTE_SENTENCE_CHARS, type ReflectedFact, type ReflectionAnswer, type ReflectionFact, type ReflectionMaterial,
  type ReflectionTurn } from './reflection.request';

export type ContextItemKind = 'MEMORY' | 'READING' | 'THREAD' | 'UNIT';
export interface ContextItem { readonly kind: ContextItemKind; readonly id: string }
export interface VerifiedContext { readonly id: string; readonly created: boolean; readonly name: string | null; readonly description: string | null; readonly closed: boolean;
  readonly add: readonly ContextItem[]; readonly remove: readonly ContextItem[]; readonly joins: readonly string[] }
export interface VerifiedNoteSentence { readonly sentence: string; readonly memoryIds: readonly string[]; readonly readingIds: readonly string[]; readonly unitIds: readonly string[] }
/** What she means to come back to (0308): the database reads her moments on the person's clock and checks what each rests on. */
interface ComeBackRests { readonly memoryIds: readonly string[]; readonly readingIds: readonly string[]; readonly unitIds: readonly string[]; readonly contextIds: readonly string[] }
export interface VerifiedComeBack {
  readonly form: readonly (ComeBackRests & { readonly id: string; readonly about: string; readonly from: string; readonly until: string })[];
  readonly change: readonly (ComeBackRests & { readonly id: string; readonly about: string | null; readonly from: string | null; readonly until: string | null })[];
  readonly letGo: readonly string[];
  readonly seen: readonly string[];
}
/** The topic parts of the answer by identity: what their own writers are offered after the commit (`reflection-topics.ts`). */
export interface TopicProposal {
  readonly topics: readonly { readonly thread: string; readonly name: string | null; readonly gist: string | null; readonly relations: readonly { readonly thread: string; readonly relation: string }[]; readonly evidence: readonly TopicEvidence[] }[];
  readonly reattributions: readonly { readonly cu: string; readonly to: string | null; readonly evidence: readonly TopicEvidence[] }[];
  readonly openMatters: readonly { readonly establish: boolean; readonly name: string | null; readonly gist: string; readonly evidence: readonly TopicEvidence[] }[];
  readonly acts: readonly { readonly act: string; readonly thread: string; readonly other: string | null; readonly cus: readonly string[]; readonly name: string | null; readonly gist: string | null; readonly evidence: readonly TopicEvidence[] }[];
}
export interface TopicEvidence { readonly cu: string; readonly owner: string }
export interface VerifiedReflection {
  readonly learned: readonly { readonly turnId: string; readonly command: Record<string, unknown> }[];
  readonly formation: VerifiedFormation;
  readonly contexts: readonly VerifiedContext[];
  readonly note: readonly VerifiedNoteSentence[] | null;
  readonly comeBack: VerifiedComeBack | null;
  readonly topics: TopicProposal | null;
  /** New facts that rest on another new fact of the same answer (INTEL-52 (i)): what a database that holds no such source would refuse. */
  readonly restingOnNew: number;
  /** Content-free: how many entries of each part were kept, and why others were not. */
  readonly audit: Readonly<Record<string, number>>;
}

const EVIDENCE_SOURCES = ['USER_STATED', 'USER_CONFIRMED', 'MACHINE_ASR'];
const refs = (value: unknown): string[] => (Array.isArray(value) ? [...new Set(value.filter((ref): ref is string => typeof ref === 'string'))] : []);

interface Draft { items: VerifiedUnderstandingItemV3[]; reaffirmed: string[]; ended: string[]; corrections: (VerifiedUnderstandingCorrection & { alsoTargetMemoryIds: string[]; holdsAgain?: true })[] }

/** How surely a message was taken down: what is learned with it carries that (0302). */
const heard = (turn: ReflectionTurn): number => (turn.channel === 'TEXT' ? 3 : turn.band === null || turn.band === 'HIGH' ? 2 : turn.band === 'MEDIUM' ? 1 : 0);

/** newSources false: nothing may rest on a new fact of the same answer (the one saving after the database refused such a source). */
export function verifyReflection(answer: ReflectionAnswer, material: ReflectionMaterial, epoch: number, now: Date, newSources = true): VerifiedReflection {
  const audit: Record<string, number> = {};
  const count = (code: string): void => { audit[code] = (audit[code] ?? 0) + 1; };
  const unitOf = new Map([...material.units, ...material.before].map((unit) => [unit.ref, unit]));
  const factOf = new Map(material.known.map((fact) => [fact.ref, fact]));
  const readingOf = new Map(material.readings.map((reading) => [reading.ref, reading]));
  const topicOf = new Map(material.topics.map((topic) => [topic.ref, topic.threadId]));
  const contextOf = new Map(material.contexts.map((context) => [context.ref, context]));
  const order = new Map(material.turns.map((turn, index) => [turn.turnId, index]));
  const turnOf = new Map(material.turns.map((turn) => [turn.turnId, turn]));
  const turnIds = [...new Set([...material.before, ...material.units].map((unit) => unit.turnId))];
  const personWords = [...material.before, ...material.units].filter((unit) => unit.speaker === 'USER' && !unit.withheld).map((unit) => unit.text);

  const semantic: SemanticContext = {
    message: '', now, recentTurns: turnIds.map((turnId) => ({ role: 'USER', content: '', turnId })), current: [],
    known: material.known.map((fact) => ({ handle: fact.ref, memoryId: fact.memoryId, type: fact.type, content: fact.content, subject: fact.subject, personName: fact.personName,
      personRelation: fact.personRelation, temporal: fact.temporal, ended: fact.ended, terms: [] })),
  };
  const drafts = new Map<string, Draft>(material.turns.map((turn) => [turn.turnId, { items: [], reaffirmed: [], ended: [], corrections: [] }]));

  /** The person's message an entry is learned from: the latest cited one. */
  const source = (cited: readonly string[]): string | null => {
    const said = cited.map((ref) => unitOf.get(ref)).filter((unit) => unit !== undefined && unit.speaker === 'USER' && !unit.withheld)
      .map((unit) => turnOf.get((unit as { turnId: string }).turnId)).filter((turn): turn is ReflectionTurn => turn !== undefined);
    return said.sort((a, b) => (order.get(b.turnId) as number) - (order.get(a.turnId) as number))[0]?.turnId ?? null;
  };

  /** The messages of this stretch her own words rest on, theirs or ANDEEL's (0311). They never make a fact, an ending or evidence. */
  const unitsOf = (value: unknown): string[] => refs(value).filter((ref) => ref.startsWith('U')).map((ref) => unitOf.get(ref)).filter((unit) => unit !== undefined && !unit.withheld).map((unit) => (unit as { cuId: string }).cuId);

  /** A fact as the capture's own verifier takes it, from the message it is learned from; its other sources are cited. */
  const verified = (fact: ReflectedFact, units: readonly string[], replacement: boolean, after: readonly string[] = []): { turnId: string; kept: VerifiedUnderstandingItemV3 } | string => {
    if (units.some((ref) => !unitOf.has(ref) || unitOf.get(ref)?.withheld)) return 'EVIDENCE_UNKNOWN';
    const said = source(units);
    if (said === null) return 'NOT_FROM_THE_PERSON';
    // Never before what it rests on is there. Its own message stays among its sources; the day it was said and how surely it was
    // heard follow the message it is learned with, so neither may change by that.
    const turnId = after.reduce((last, id) => ((order.get(id) as number) > (order.get(last) as number) ? id : last), said);
    const [own, later] = [turnOf.get(said) as ReflectionTurn, turnOf.get(turnId) as ReflectionTurn];
    if (turnId !== said && (own.said.slice(0, 10) !== later.said.slice(0, 10) || heard(later) > heard(own))) return 'RESTS_ON_A_LATER_MESSAGE';
    const from = new Set<string>();
    for (const ref of [...units, ...refs(fact.from)]) {
      const unit = unitOf.get(ref);
      if (unit === undefined) from.add(ref); // a known item, or nothing this request held (refused by the verifier)
      else if (unit.withheld) return 'EVIDENCE_UNKNOWN';
      else if (unit.turnId !== turnId) from.add(recentTurnHandle(turnIds.indexOf(unit.turnId)));
    }
    const verdict = verifyFactV3({ ...fact, from: [...from], span: '', ownerBasis: 'IN_MESSAGE', evidence: null, polarity: 'AFFIRMED' } as unknown as UnderstandingFactProposalV3, semantic, replacement);
    return 'rejected' in verdict ? verdict.rejected : { turnId, kept: verdict.kept };
  };

  // ---- the known items: what they are now
  /** What Luna said of the items themselves (0305), by the message it belongs to; what no message says goes with the last. */
  const standing = new Map<string, { asked: string[]; aside: string[]; back: string[] }>(material.turns.map((turn) => [turn.turnId, { asked: [], aside: [], back: [] }]));
  const lastTurn = material.turns[material.turns.length - 1]?.turnId;
  const marks = (turnId: string, memoryId: string, fact: ReflectedFact): void => {
    if (fact.asked === true) standing.get(turnId)?.asked.push(memoryId);
  };
  const placed = new Set<string>();
  const nowIs = new Map<string, string>(); // K# / N# -> the Memory that says it now
  for (const fact of material.known) nowIs.set(fact.ref, fact.memoryId);
  const settled = new Set<string>();
  /** The items that waited for her and that she decided (0319). One she says nothing of, or whose answer is not accepted, goes on waiting. */
  const decided = new Set<string>();
  const correctedAs = new Map<string, { draft: Draft; at: number; ref: string }>();
  /** Corrections that name somebody else without saying that the item was filed under the wrong person (0315). */
  const apart: ReflectedFact[] = [];
  for (const change of answer.knownChanges) {
    const fact = factOf.get(change.item);
    const waits = fact?.review === true && !settled.has(fact.memoryId) && !decided.has(fact.memoryId);
    if (fact !== undefined && waits && change.change === 'STILL_TRUE' && (source(refs(change.units)) === null || fact.subject === 'UNATTRIBUTED')) {
      // Her own judgement that it holds all the same: it is released, and is not said to have been told again.
      decided.add(fact.memoryId);
      count('known:HOLDS_AFTER_REVIEW');
      continue;
    }
    if (fact !== undefined && (change.change === 'SET_ASIDE' || change.change === 'BROUGHT_BACK')) {
      const aside = change.change === 'SET_ASIDE';
      const said = source(refs(change.units));
      if (placed.has(fact.memoryId) || fact.setAside === aside) { count('known:UNKNOWN_OR_REPEATED'); continue; }
      // What they asked to be remembered is set aside only on their own words.
      if (aside && fact.asked && said === null) { count('known:NOT_FROM_THE_PERSON'); continue; }
      placed.add(fact.memoryId);
      if (aside && waits) decided.add(fact.memoryId);
      standing.get(said ?? lastTurn as string)?.[aside ? 'aside' : 'back'].push(fact.memoryId);
      count(`known:${change.change}`);
      continue;
    }
    if (fact === undefined || settled.has(fact.memoryId)) { count('known:UNKNOWN_OR_REPEATED'); continue; }
    if (fact.subject === 'UNATTRIBUTED') { count('known:UNCERTAIN_OWNER'); continue; }
    const units = refs(change.units);
    if (change.change === 'STILL_TRUE' || change.change === 'ENDED') {
      // (one that waited may be over by what changed beneath it, with no word of theirs in this stretch)
      const turnId = source(units) ?? (waits && change.change === 'ENDED' && units.length === 0 ? lastTurn as string : null);
      if (turnId === null) { count('known:NOT_FROM_THE_PERSON'); continue; }
      if (change.change === 'ENDED' && fact.ended) { if (waits) decided.add(fact.memoryId); count('known:ALREADY_ENDED'); continue; }
      settled.add(fact.memoryId);
      (drafts.get(turnId) as Draft)[change.change === 'ENDED' ? 'ended' : 'reaffirmed'].push(fact.memoryId);
      count(`known:${change.change}`);
      continue;
    }
    if (change.change !== 'CORRECTED' || change.correction === null || typeof change.correction !== 'object') { count('known:MALFORMED'); continue; }
    const proposed = change.correction;
    // The corrected fact stays about the same person, unless she says it was filed under the wrong one (0315); a person the correction does not name stays who they were.
    const said = proposed.wrongPerson === true;
    const inherits = !said && fact.subject === 'OTHER' && proposed.personName == null && proposed.personRelation == null;
    const cited = [...new Set([...units, ...refs(proposed.units)])];
    const outcome = verified(inherits ? { ...proposed, personName: fact.personName, personRelation: fact.personRelation } : proposed, cited, true);
    if (typeof outcome === 'string') { count(`known:${outcome}`); continue; }
    // (the same words about somebody else correct nothing but the person)
    const moved = said || (outcome.kept.subject !== fact.subject && normalizeMemoryContent(outcome.kept.content) === normalizeMemoryContent(fact.content));
    if (!moved && outcome.kept.subject !== fact.subject) {
      // She put it right and named somebody else, without saying that the item itself was filed wrongly. Nothing is dropped and nothing is decided for her:
      // what she wrote is kept as a fact of its own about whom she named, resting on the item; the item is set aside, not said to be over or true of anyone else,
      // and she can bring it back.
      const own: ReflectedFact = { ...proposed, ref: `=${fact.ref}`, units: cited, from: [...new Set([...refs(proposed.from), fact.ref])], ...(fact.ended && change.holdsAgain !== true ? { temporal: 'PAST' } : {}) };
      const alone = verified(own, cited, false);
      if (typeof alone === 'string') { count(`known:${alone}`); continue; }
      settled.add(fact.memoryId);
      if (!placed.has(fact.memoryId) && !fact.setAside) standing.get(alone.turnId)?.aside.push(fact.memoryId);
      placed.add(fact.memoryId);
      apart.push(own);
      count('known:CORRECTED_APART');
      continue;
    }
    // Whom she names is whom it is about: the person it was filed under is never carried over.
    if (said && proposed.personName == null && proposed.personRelation == null) { outcome.kept = { ...outcome.kept, personName: null, personRelation: null }; }
    const other = moved && (outcome.kept.subject !== fact.subject || outcome.kept.personName !== fact.personName || outcome.kept.personRelation !== fact.personRelation);
    const key = normalizeMemoryContent(outcome.kept.content);
    if (key === normalizeMemoryContent(fact.content) && !other) { count('known:NO_CHANGE'); continue; }
    settled.add(fact.memoryId);
    const same = correctedAs.get(`${outcome.kept.subject}\n${key}`);
    if (same !== undefined) {
      // Another record of the same mistake: the one right fact replaces it too (0290).
      const first = same.draft.corrections[same.at];
      // (filed under neither the subject it has now nor the one the first was filed under, it is set aside; 0315)
      if (fact.subject === outcome.kept.subject || fact.subject === factOf.get(same.ref)?.subject) {
        first.alsoTargetMemoryIds.push(fact.memoryId);
        if (!fact.ended) same.draft.ended.push(fact.memoryId);
      } else if (!placed.has(fact.memoryId) && !fact.setAside) { placed.add(fact.memoryId); standing.get(outcome.turnId)?.aside.push(fact.memoryId); }
      // One of the records it replaces was not over, or they said it is so again: neither is the right one.
      if ((!fact.ended && !fact.passed) || change.holdsAgain === true) first.holdsAgain = true;
      nowIs.set(fact.ref, first.memoryId);
      count('known:CORRECTED');
      continue;
    }
    const draft = drafts.get(outcome.turnId) as Draft;
    const { kept } = outcome;
    correctedAs.set(`${kept.subject}\n${key}`, { draft, at: draft.corrections.length, ref: fact.ref });
    draft.corrections.push({ targetMemoryId: fact.memoryId, memoryId: kept.memoryId, type: kept.type, content: kept.content, importance: kept.importance, slot: kept.slot, temporal: kept.temporal,
      terms: kept.terms, personName: inherits ? null : kept.personName, personRelation: inherits ? null : kept.personRelation, alsoTargetMemoryIds: [], ...(other ? { subject: kept.subject } : {}), ...(change.holdsAgain === true ? { holdsAgain: true as const } : {}), ...(kept.sources ? { sources: kept.sources } : {}) });
    marks(outcome.turnId, kept.memoryId, proposed);
    nowIs.set(fact.ref, kept.memoryId);
    count('known:CORRECTED');
  }

  // ---- the facts
  const written = new Map<string, { id: string; self: boolean }>(); // N#
  const stored = new Map<string, string>([...material.known.filter((fact) => !settled.has(fact.memoryId) && !fact.ended && !fact.passed).map((fact): [string, string] => [`${fact.subject}\n${normalizeMemoryContent(fact.content)}`, fact.memoryId]),
    ...[...correctedAs].map(([key, at]): [string, string] => { const c = at.draft.corrections[at.at]; return [key, c.memoryId]; })]);
  const contentOf = new Map<string, string>(); // for the sensitive-matter grounding of what is written over them
  // N# of the facts listed so far that were accepted: the Memory each became, and the message it is learned with (null: it was there before).
  const accepted = new Map<string, { readonly memoryId: string; readonly turnId: string | null }>();
  const learnedWith = new Map<string, string>(material.turns.flatMap((turn) => (drafts.get(turn.turnId) as Draft).corrections.map((entry): [string, string] => [entry.memoryId, turn.turnId])));
  const accept = (ref: unknown, memoryId: string): void => { if (newSources && typeof ref === 'string' && !accepted.has(ref) && !factOf.has(ref) && !unitOf.has(ref)) accepted.set(ref, { memoryId, turnId: learnedWith.get(memoryId) ?? null }); };
  let restingOnNew = 0;
  for (const _ of answer.passing) count('passing');
  for (const fact of [...answer.facts, ...apart]) {
    // It may rest on a new fact of this answer listed before it and accepted (INTEL-52 (i)); the link is kept, so forgetting or correcting that
    // one reaches this one. A later one, itself, an unknown or a refused one is still nothing this request held.
    const from = refs(fact.from);
    const rests = from.map((ref) => accepted.get(ref)).filter((entry) => entry !== undefined);
    const outcome = verified(rests.length === 0 ? fact : { ...fact, from: from.filter((ref) => !accepted.has(ref)) }, refs(fact.units), false, rests.map((entry) => entry.turnId).filter((id) => id !== null));
    if (typeof outcome === 'string') { count(`fact:${outcome}`); continue; }
    const { turnId } = outcome;
    const kept: VerifiedUnderstandingItemV3 = rests.length === 0 ? outcome.kept
      : { ...outcome.kept, sources: { turnIds: outcome.kept.sources?.turnIds ?? [], memoryIds: [...new Set([...(outcome.kept.sources?.memoryIds ?? []), ...rests.map((entry) => entry.memoryId)])] } };
    const self = kept.subject === 'SELF';
    const key = `${kept.subject}\n${normalizeMemoryContent(kept.content)}`;
    const same = stored.get(key);
    if (same !== undefined) {
      // Said again: the item it repeats is stated anew, never stored twice.
      accept(fact.ref, same);
      if (typeof fact.ref === 'string' && !written.has(fact.ref)) written.set(fact.ref, { id: same, self });
      if (material.known.some((known) => known.memoryId === same) && !settled.has(same)) { settled.add(same); (drafts.get(turnId) as Draft).reaffirmed.push(same); }
      // Written again, so it is worth knowing: one that was set aside is back.
      if (material.known.some((known) => known.memoryId === same && known.setAside) && !placed.has(same)) { placed.add(same); standing.get(turnId)?.back.push(same); }
      marks(turnId, same, fact);
      count('fact:SAID_AGAIN');
      continue;
    }
    stored.set(key, kept.memoryId);
    (drafts.get(turnId) as Draft).items.push(kept);
    learnedWith.set(kept.memoryId, turnId);
    accept(fact.ref, kept.memoryId);
    if (rests.length > 0) { restingOnNew += 1; count('fact:RESTS_ON_NEW'); }
    contentOf.set(kept.memoryId, kept.content);
    marks(turnId, kept.memoryId, fact);
    if (typeof fact.ref === 'string' && !written.has(fact.ref) && !factOf.has(fact.ref)) written.set(fact.ref, { id: kept.memoryId, self });
    count('fact:KEPT');
  }

  for (const own of apart) { const now = written.get(own.ref as string); if (now !== undefined) nowIs.set((own.ref as string).slice(1), now.id); }

  // ---- the labels of what no reflection labelled yet, with the last message
  const labels = material.known.filter((fact) => fact.unlabelled);
  const index = verifyMemoryProposals(answer.labels.filter((entry) => factOf.get(entry.item)?.unlabelled === true).map((entry) => ({ handle: entry.item, slot: entry.slot, temporal: entry.temporal, keys: entry.keys }) as never),
    labels.map((fact) => ({ handle: fact.ref, memoryId: fact.memoryId, type: fact.type, content: fact.content }))).filter((entry) => !settled.has(entry.memoryId));
  const reviewed = material.known.filter((fact) => fact.review && (decided.has(fact.memoryId) || settled.has(fact.memoryId))).map((fact) => fact.memoryId);
  const learned = material.turns.flatMap((turn) => {
    const draft = drafts.get(turn.turnId) as Draft;
    const closing = turn.turnId === lastTurn && (reviewed.length > 0 || index.length > 0);
    const items = standing.get(turn.turnId) as { asked: string[]; aside: string[]; back: string[] };
    if (!closing && draft.items.length + draft.reaffirmed.length + draft.ended.length + draft.corrections.length + items.asked.length + items.aside.length + items.back.length === 0) return [];
    const command: PersonalUnderstandingCaptureCommandV3 = { ...draft, forget: [], confirmed: [], audit: [], readEpoch: epoch,
      index: closing ? index : [], ...(closing && reviewed.length > 0 ? { reviewed } : {}) };
    return [{ turnId: turn.turnId, command: { ...captureCommandPayload(command), ...(items.asked.length > 0 ? { p_asked_ids: items.asked } : {}),
      ...(items.aside.length > 0 ? { p_set_aside_ids: items.aside } : {}), ...(items.back.length > 0 ? { p_brought_back_ids: items.back } : {}) } }];
  });

  // ---- readings and matters, over what is known now
  const memoryOf = (ref: string): { id: string; self: boolean; content: string; evidence: boolean; pending: ReflectionFact['pending'] } | null => {
    const fact = factOf.get(ref);
    if (fact !== undefined) return { id: nowIs.get(ref) as string, self: fact.subject === 'SELF', content: fact.content, evidence: fact.subject !== 'UNATTRIBUTED' && EVIDENCE_SOURCES.includes(fact.source), pending: fact.pending };
    const fresh = written.get(ref);
    return fresh === undefined ? null : { id: fresh.id, self: fresh.self, content: contentOf.get(fresh.id) ?? material.known.find((known) => known.memoryId === fresh.id)?.content ?? '', evidence: true, pending: null };
  };
  const formation = verifyFormationWith({
    readings: answer.readings.filter((reading) => typeof reading.statement === 'string' && !containsObviousSecret(reading.statement)).map((reading) => ({ statement: reading.statement, supports: refs(reading.supports), contradicts: refs(reading.contradicts), grewFrom: refs(reading.grewFrom ?? []), absorbs: refs(reading.absorbs ?? []) })),
    readingMoves: answer.readingMoves.filter((move) => (FORMATION_STANDINGS as readonly string[]).includes(move.standing))
      .map((move) => ({ handle: move.reading, supports: refs(move.supports), contradicts: refs(move.contradicts), standing: move.standing as FormationStanding })),
    pending: answer.matters.filter((matter) => (FORMATION_PENDING_STATES as readonly string[]).includes(matter.state)).map((matter) => ({ ref: matter.item, state: matter.state as 'OPEN' })),
  }, (ref) => { const memory = memoryOf(ref); return memory === null ? null : { memoryId: memory.id, content: memory.content, evidence: memory.evidence, pending: memory.pending }; },
  material.readings.map((reading) => ({ handle: reading.ref, readingId: reading.readingId, version: reading.version, status: reading.status as HypothesisStatus, statement: reading.statement, attachedEvidenceIds: reading.evidence })), () => count('reading:SENSITIVE_NOT_STATED'));
  const formed = new Map(formation.readings.map((reading) => [reading.statement, reading.id]));
  const newReading = new Map(answer.readings.map((reading) => [reading.ref, typeof reading.statement === 'string' ? formed.get(reading.statement.trim()) : undefined]));

  const itemOf = (ref: string): ContextItem | null => {
    const memory = memoryOf(ref);
    if (memory !== null) return { kind: 'MEMORY', id: memory.id };
    const reading = readingOf.get(ref)?.readingId ?? newReading.get(ref);
    if (reading !== undefined) return { kind: 'READING', id: reading };
    const thread = topicOf.get(ref);
    return thread === undefined ? null : { kind: 'THREAD', id: thread };
  };
  const itemsOf = (value: unknown): ContextItem[] => refs(value).map(itemOf).filter((item): item is ContextItem => item !== null);

  // ---- contexts and the note: her own words, over what is stored
  const grounds = [...personWords, ...material.known.map((fact) => fact.content), ...material.readings.map((reading) => reading.statement)];
  const wording = (value: unknown, max: number): string | null => {
    if (typeof value !== 'string') return null;
    const said = value.trim();
    if (said.length === 0 || said.length > max || containsObviousSecret(said) || checkSensitiveInference([said], grounds).outcome !== 'ACCEPTED') { count('words:REFUSED'); return null; }
    return said;
  };
  const contexts: VerifiedContext[] = [];
  const described = new Set<string>();
  for (const entry of answer.contexts) {
    const held = entry.context === null ? null : contextOf.get(entry.context);
    if (held === undefined || (held !== null && described.has(held.contextId))) { count('context:UNKNOWN_OR_REPEATED'); continue; }
    const name = wording(entry.name, MAX_CONTEXT_NAME_CHARS);
    const add = [...itemsOf(entry.add), ...unitsOf(entry.add).map((id): ContextItem => ({ kind: 'UNIT', id }))];
    if (held === null && (name === null || add.length === 0)) { count('context:RESTS_ON_NOTHING'); continue; }
    if (held !== null) described.add(held.contextId);
    contexts.push({ id: held?.contextId ?? randomUUID(), created: held === null, name, description: wording(entry.description, MAX_CONTEXT_DESCRIPTION_CHARS), closed: entry.closed === true, add,
      remove: itemsOf(entry.remove), joins: refs(entry.joins).map((ref) => contextOf.get(ref)?.contextId).filter((id): id is string => id !== undefined && id !== held?.contextId) });
    count('context:KEPT');
  }
  const sentences = answer.note?.flatMap((entry): VerifiedNoteSentence[] => {
    const sentence = wording(entry.sentence, MAX_NOTE_SENTENCE_CHARS);
    const rests = itemsOf(entry.rests);
    const memoryIds = [...new Set(rests.filter((item) => item.kind === 'MEMORY').map((item) => item.id))];
    const readingIds = [...new Set(rests.filter((item) => item.kind === 'READING').map((item) => item.id))];
    // Messages of this stretch; forgotten or barred, they take the sentence with them (0305, 0311).
    const unitIds = unitsOf(entry.rests);
    return sentence === null || memoryIds.length + readingIds.length + unitIds.length === 0 ? [] : [{ sentence, memoryIds, readingIds, unitIds }];
  }) ?? [];
  if (sentences.length > 0) count('note:WRITTEN');

  // ---- what she means to come back to. Checked: that it is readable, in order and not over, and that it rests on something. Never what it is.
  const comeBack = (): VerifiedComeBack | null => {
    const asked = material.comeBack;
    if (asked === null) return null;
    const waiting = new Map(asked.waiting.map((entry) => [entry.ref, entry]));
    const form: VerifiedComeBack['form'][number][] = [];
    const change: VerifiedComeBack['change'][number][] = [];
    const letGo: string[] = [];
    const touched = new Set<string>();
    for (const entry of answer.comeBack ?? []) {
      // A name that is none of those shown, on an entry that says everything, is a new one (seen in a paid trial: words where the I# stands).
      const named = entry.intention === null ? null : waiting.get(entry.intention);
      const held = named === undefined && entry.letGo !== true && entry.about !== null && entry.from !== null && entry.until !== null ? null : named;
      if (held === undefined || (held !== null && touched.has(held.id))) { count('comeBack:UNKNOWN_OR_REPEATED'); continue; }
      if (held !== null) touched.add(held.id);
      if (held !== null && entry.letGo === true) { if (!held.passed) letGo.push(held.id); count('comeBack:LET_GO'); continue; }
      // One that went by is formed anew: its own moment is over.
      const fresh = held === null || held.passed;
      const about = wording(entry.about ?? (fresh ? held?.about : null), MAX_COME_BACK_CHARS);
      const [from, until] = [entry.from, entry.until];
      const [start, end] = [from ?? held?.from ?? null, until ?? held?.until ?? null];
      if (start === null || end === null || !LOCAL_MOMENT.test(start) || !LOCAL_MOMENT.test(end) || lastMinute(end) < start.replace(' ', 'T') || lastMinute(end) <= asked.now) { count('comeBack:MOMENT'); continue; }
      const rests = itemsOf(entry.rests);
      const items = {
        memoryIds: [...new Set([...rests.filter((item) => item.kind === 'MEMORY').map((item) => item.id), ...(fresh ? held?.memoryIds ?? [] : [])])],
        readingIds: [...new Set([...rests.filter((item) => item.kind === 'READING').map((item) => item.id), ...(fresh ? held?.readingIds ?? [] : [])])],
        contextIds: refs(entry.rests).map((ref) => contextOf.get(ref)?.contextId).filter((id): id is string => id !== undefined),
        unitIds: refs(entry.rests).filter((ref) => ref.startsWith('U')).map((ref) => unitOf.get(ref)).filter((unit) => unit !== undefined && unit.speaker === 'USER' && !unit.withheld).map((unit) => (unit as { cuId: string }).cuId),
      };
      if (!fresh) { change.push({ id: (held as { id: string }).id, about, from, until, ...items }); count('comeBack:CHANGED'); continue; }
      if (about === null) { count('comeBack:WORDLESS'); continue; }
      if (items.memoryIds.length + items.readingIds.length + items.contextIds.length + items.unitIds.length === 0) { count('comeBack:RESTS_ON_NOTHING'); continue; }
      form.push({ id: randomUUID(), about, from: start, until: end, ...items });
      count('comeBack:FORMED');
    }
    return { form, change, letGo, seen: asked.waiting.filter((entry) => entry.passed).map((entry) => entry.id) };
  };

  return { learned, formation, contexts, note: sentences.length > 0 ? sentences : null, comeBack: comeBack(), topics: topicProposal(answer, unitOf, topicOf), restingOnNew, audit };
}

const LOCAL_MOMENT = /^\d{4}-\d{2}-\d{2}(?:[T ]\d{2}:\d{2})?$/u;
/** A day alone lasts until its end. */
const lastMinute = (moment: string): string => (moment.length === 10 ? `${moment}T23:59` : moment.replace(' ', 'T'));


/** By identity; what names nothing of this request is dropped here, everything else is judged by the topics' own validators. */
function topicProposal(answer: ReflectionAnswer, unitOf: ReadonlyMap<string, { readonly cuId: string; readonly withheld: boolean; readonly ref: string }>, topicOf: ReadonlyMap<string, string>): TopicProposal | null {
  const cu = (ref: unknown): string | null => { const unit = typeof ref === 'string' && ref.startsWith('U') ? unitOf.get(ref) : undefined; return unit === undefined || unit.withheld ? null : unit.cuId; };
  const evidenceOf = (value: unknown): TopicEvidence[] => (Array.isArray(value) ? value as Record<string, unknown>[] : []).flatMap((entry) => { const id = cu(entry?.unit); return id === null || typeof entry.owner !== 'string' ? [] : [{ cu: id, owner: entry.owner }]; });
  const words = (value: unknown): string | null => (typeof value === 'string' && value.trim().length > 0 && !containsObviousSecret(value) ? value.trim() : null);
  const proposal: TopicProposal = {
    topics: answer.topics.flatMap((entry) => { const thread = topicOf.get(entry.topic); return thread === undefined ? [] : [{ thread, name: words(entry.name), gist: words(entry.gist), evidence: evidenceOf(entry.evidence),
      relations: (Array.isArray(entry.relations) ? entry.relations : []).flatMap((relation) => { const other = topicOf.get(relation?.topic); return other === undefined ? [] : [{ thread: other, relation: relation.relation }]; }) }]; }),
    reattributions: answer.reattributions.flatMap((entry) => { const unit = cu(entry.unit); const to = entry.to === 'NONE' ? null : topicOf.get(entry.to); return unit === null || to === undefined ? [] : [{ cu: unit, to, evidence: evidenceOf(entry.evidence) }]; }),
    openMatters: answer.openMatters.flatMap((entry) => { const gist = words(entry.gist); return gist === null ? [] : [{ establish: entry.establish === true, name: words(entry.name), gist, evidence: evidenceOf(entry.evidence) }]; }),
    acts: answer.topicActs.flatMap((entry) => { const thread = topicOf.get(entry.topic); return thread === undefined ? [] : [{ act: entry.act, thread, other: entry.other === null ? null : topicOf.get(entry.other) ?? null,
      cus: refs(entry.units).map(cu).filter((id): id is string => id !== null), name: words(entry.name), gist: words(entry.gist), evidence: evidenceOf(entry.evidence) }]; }),
  };
  return proposal.topics.length + proposal.reattributions.length + proposal.openMatters.length + proposal.acts.length === 0 ? null : proposal;
}
