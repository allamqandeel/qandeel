import {
  comparisonTerms, cosine, jaccard, likelyDuplicates, misattributedUnits, nameDrift, stewardshipSignals, thinTopics, twoMatters, unitClusters, unnamedTopics,
} from './stewardship-signals';
import { buildStewardshipRequest, STEWARDSHIP_INSTRUCTIONS } from './brain-stewardship.provider';
import { readStewardshipWorld } from './stewardship.repository';
import { overrulesPerson } from './stewardship-stability';
import { validateStewardship } from './stewardship-validator';
import { KINDS_FOR_SIGNAL, REASON_FOR_SIGNAL } from './stewardship.types';
import { NOW, SESSION_B, T, U, topic, unit, world } from './stewardship-world.fixture';

// Every sentence is synthetic.

describe('comparison terms (the Memory index normaliser, stop list and light stem)', () => {
  it('folds Arabic letter forms and drops stop words, so spelling variants of one name meet', () => {
    expect(comparisonTerms('الإمتحان')).toEqual(comparisonTerms('الامتحان'));
    expect(comparisonTerms('the exam')).toEqual(new Set(['exam']));
    expect(jaccard(comparisonTerms('German course'), comparisonTerms('german courses'))).toBe(1);
    expect(jaccard(new Set(), new Set(['x']))).toBe(0);
  });

  it('cosine only when both vectors are supplied and comparable', () => {
    expect(cosine([1, 0], [1, 0])).toBeCloseTo(1);
    expect(cosine([1, 0], null)).toBeNull();
    expect(cosine([1, 0], [1, 0, 0])).toBeNull();
    expect(cosine([0, 0], [1, 0])).toBeNull();
  });
});

describe('LIKELY_DUPLICATE', () => {
  const a = topic(T(1), 'German course', 'learning German for the move', [unit(U(1), 'I started the German course')]);
  const b = topic(T(2), 'German courses', 'learning German', [unit(U(2), 'the German class was hard today')]);

  it('signals two topics near by name AND resting on adjacent evidence (one conversation, close positions)', () => {
    expect(likelyDuplicates(world([a, b]))).toEqual([{ kind: 'LIKELY_DUPLICATE', threadIds: [T(1), T(2)], cuIds: [] }]);
  });

  it('never on nearness alone: far apart in different conversations, with no shared item, is no signal', () => {
    const far = topic(T(2), 'German courses', 'learning German', [unit(U(2), 'the German class', { sessionId: SESSION_B, ordinal: 9_000 })]);
    expect(likelyDuplicates(world([a, far]))).toEqual([]);
  });

  it('shared evidence (one item citing units of both) is enough evidence', () => {
    const item = { itemId: 'item-1', itemKind: 'TOPIC_GIST', subjectThreadId: T(1), owner: 'STATED' as const };
    const a1 = topic(T(1), 'German course', null, [unit(U(1), 'x', { evidence: [item] })]);
    const b1 = topic(T(2), 'German course', null, [unit(U(2), 'y', { sessionId: SESSION_B, ordinal: 9_000, evidence: [item] })]);
    expect(likelyDuplicates(world([a1, b1]))).toHaveLength(1);
  });

  it('by embedding cosine when both vectors are supplied (names unlike)', () => {
    const a2 = topic(T(1), 'moving abroad', null, [unit(U(1), 'x')], { embedding: [1, 0.1, 0] });
    const b2 = topic(T(2), 'relocation plan', null, [unit(U(2), 'y')], { embedding: [1, 0.12, 0] });
    expect(likelyDuplicates(world([a2, b2]))).toHaveLength(1);
    expect(likelyDuplicates(world([{ ...a2, embedding: null }, b2]))).toEqual([]);
  });

  it.each(['PART_OF', 'CONTAINS', 'NOT_RELATED'] as const)('a pair related %s stays distinct: no signal', (relation) => {
    expect(likelyDuplicates(world([a, b], { relations: [{ threadId: T(2), relatedThreadId: T(1), relation, author: 'CONSOLIDATION' }] }))).toEqual([]);
  });

  it('a RELATED pair may still be signalled (the contract keeps PART_OF / CONTAINS / NOT_RELATED only)', () => {
    expect(likelyDuplicates(world([a, b], { relations: [{ threadId: T(1), relatedThreadId: T(2), relation: 'RELATED', author: 'CONSOLIDATION' }] }))).toHaveLength(1);
  });
});

describe('THIN_TOPIC', () => {
  it('one unit of the person and no person-owned evidence beyond establishment', () => {
    const thin = topic(T(1), 'a remark', null, [unit(U(1), 'by the way it rained'), unit(U(2), 'ok', { speaker: 'ASSISTANT' })], { personEvidenceItems: 0 });
    const kept = topic(T(2), 'a plan', null, [unit(U(3), 'my plan')], { personEvidenceItems: 1 });
    expect(thinTopics(world([thin, kept]))).toEqual([{ kind: 'THIN_TOPIC', threadIds: [T(1)], cuIds: [] }]);
  });
});

describe('NAME_DRIFT', () => {
  const first = ['garden fence repair', 'the garden fence broke', 'fixing garden fence', 'garden tools', 'garden again', 'garden fence paint'];
  const recent = ['selling the house now', 'buyer visited the house', 'house price offer', 'agent called about the sale', 'contract for the sale', 'moving boxes'];
  const units = [...first, ...recent].map((text, index) => unit(U(index + 1), text));

  it('the name matched the first units and matches none of the recent ones', () => {
    expect(nameDrift(world([topic(T(1), 'garden', null, units)]))).toEqual([{ kind: 'NAME_DRIFT', threadIds: [T(1)], cuIds: [] }]);
  });

  it('a name the person gave is never signalled; a topic too short is not judged', () => {
    expect(nameDrift(world([topic(T(1), 'garden', null, units, { personNamed: true })]))).toEqual([]);
    expect(nameDrift(world([topic(T(1), 'garden', null, units.slice(0, 7))]))).toEqual([]);
  });

  it('a name still matching recent units is no drift', () => {
    expect(nameDrift(world([topic(T(1), 'garden', null, [...units, unit(U(99), 'garden one last time')])]))).toEqual([]);
  });
});

describe('TWO_MATTERS', () => {
  it('two clusters of the person\'s units sharing no reference; the smaller one is pointed at', () => {
    const units = [
      unit(U(1), 'dentist appointment tuesday'), unit(U(2), 'the dentist said a filling'), unit(U(3), 'filling done'),
      unit(U(4), 'bought a bicycle'), unit(U(5), 'bicycle chain broke'),
    ];
    const subject = topic(T(1), 'health', null, units);
    expect(unitClusters(subject)).toHaveLength(2);
    expect(twoMatters(world([subject]))).toEqual([{ kind: 'TWO_MATTERS', threadIds: [T(1)], cuIds: [U(4), U(5)] }]);
  });

  it('one shared evidence item joins the clusters: no signal', () => {
    const item = { itemId: 'item-9', itemKind: 'TOPIC_GIST', subjectThreadId: T(1), owner: 'STATED' as const };
    const units = [
      unit(U(1), 'dentist appointment tuesday', { evidence: [item] }), unit(U(2), 'the dentist said a filling'),
      unit(U(4), 'bought a bicycle', { evidence: [item] }), unit(U(5), 'bicycle chain broke'),
    ];
    expect(twoMatters(world([topic(T(1), 'health', null, units)]))).toEqual([]);
  });
});

describe('MISATTRIBUTED_UNIT', () => {
  const evidence = (subjectThreadId: string, owner: 'STATED' | 'DENIED') => ({ itemId: `i-${subjectThreadId}-${owner}`, itemKind: 'UNIT_ATTRIBUTION', subjectThreadId, owner });

  it('a unit whose own person-owned evidence is about another topic in force (none about its own)', () => {
    const misplaced = unit(U(1), 'x', { evidence: [evidence(T(2), 'STATED')] });
    const w = world([topic(T(1), 'a', null, [misplaced]), topic(T(2), 'b', null, [unit(U(2), 'y')])]);
    expect(misattributedUnits(w)).toEqual([{ kind: 'MISATTRIBUTED_UNIT', threadIds: [T(1), T(2)], cuIds: [U(1)] }]);
  });

  it('a unit the person DENIED belongs where it is', () => {
    const denied = unit(U(1), 'x', { evidence: [evidence(T(1), 'DENIED')] });
    expect(misattributedUnits(world([topic(T(1), 'a', null, [denied])]))).toEqual([{ kind: 'MISATTRIBUTED_UNIT', threadIds: [T(1)], cuIds: [U(1)] }]);
  });

  it('never a unit the person placed, nor one with evidence for where it is', () => {
    const placed = unit(U(1), 'x', { evidence: [evidence(T(2), 'STATED')], attributionAuthor: 'PERSON', attributionRevisedAt: '2026-12-01T00:00:00.000Z' });
    const both = unit(U(3), 'z', { evidence: [evidence(T(2), 'STATED'), evidence(T(1), 'STATED')] });
    expect(misattributedUnits(world([topic(T(1), 'a', null, [placed, both]), topic(T(2), 'b', null, [unit(U(2), 'y')])]))).toEqual([]);
  });
});

describe('stewardshipSignals', () => {
  it('asks duplicates first, ids only', () => {
    const a = topic(T(1), 'German course', null, [unit(U(1), 'German')], { personEvidenceItems: 0 });
    const b = topic(T(2), 'German course', null, [unit(U(2), 'German')]);
    const signals = stewardshipSignals(world([a, b]));
    expect(signals.map((signal) => signal.kind)).toEqual(['LIKELY_DUPLICATE', 'THIN_TOPIC']);
    expect(JSON.stringify(signals)).not.toContain('German');
  });
});

// ISR-01 Stage 3 amendment 4 (natural separation, GAP-B1): a topic established unnamed is named later by stewardship,
// only through RENAME and only from the person's own words; a name the person gave is never touched.
describe('UNNAMED_TOPIC (amendment 4)', () => {
  const unnamed = topic(T(1), null, null, [unit(U(1), 'my brother moved to Alexandria for a new job'), unit(U(2), 'noted', { speaker: 'ASSISTANT' })], { unnamed: true });

  it('signals a topic with no name that the person has not named', () => {
    expect(unnamedTopics(world([unnamed]))).toEqual([{ kind: 'UNNAMED_TOPIC', threadIds: [T(1)], cuIds: [] }]);
    expect(stewardshipSignals(world([unnamed])).filter((signal) => signal.kind === 'UNNAMED_TOPIC')).toHaveLength(1);
  });

  it('never when the person named it, never for a name merely withheld (sensitive), never without the person\'s words', () => {
    expect(unnamedTopics(world([{ ...unnamed, personNamed: true }]))).toEqual([]);
    expect(unnamedTopics(world([{ ...unnamed, unnamed: false }]))).toEqual([]);
    expect(unnamedTopics(world([{ ...unnamed, units: [unit(U(3), 'noted', { speaker: 'ASSISTANT' })] }]))).toEqual([]);
  });

  it('may lead only to RENAME, with its own reason code', () => {
    expect(KINDS_FOR_SIGNAL.UNNAMED_TOPIC).toEqual(['RENAME']);
    expect(REASON_FOR_SIGNAL.UNNAMED_TOPIC).toBe('STEWARDSHIP_UNNAMED_TOPIC');
  });

  it('the request shows the topic alone (no destinations); the instruction asks for a name from the person\'s own words or none', () => {
    const others = topic(T(2), 'Alexandria trip', 'a trip to Alexandria', [unit(U(4), 'the Alexandria trip')]);
    const signal = { kind: 'UNNAMED_TOPIC' as const, threadIds: [T(1)], cuIds: [] };
    const request = buildStewardshipRequest(world([unnamed, others]), signal);
    expect(request.topics.map((t) => t.threadId)).toEqual([T(1)]);
    expect(STEWARDSHIP_INSTRUCTIONS).toContain('signal UNNAMED_TOPIC');
    expect(STEWARDSHIP_INSTRUCTIONS).toContain('from the person\'s own words in its units');
  });

  it('the validator keeps a RENAME resting on the person\'s words, refuses any other kind and a name on ANDEEL\'s words alone', () => {
    const w = world([unnamed]);
    const signal = { kind: 'UNNAMED_TOPIC' as const, threadIds: [T(1)], cuIds: [] };
    const request = buildStewardshipRequest(w, signal);
    const answer = (over: Record<string, unknown>) => ({ act: { kind: 'RENAME', topic: 'T1', otherTopic: null, units: [], moves: [], relation: null,
      name: 'شغل أخويا في إسكندرية', statement: null, evidence: [{ unit: 'U1', owner: 'STATED' }], ...over } }) as never;
    expect(validateStewardship(answer({}), request, signal, w)).toMatchObject({ outcome: 'ACT', proposal: { kind: 'RENAME', threadId: T(1), name: 'شغل أخويا في إسكندرية' } });
    expect(validateStewardship(answer({ kind: 'RETIRE' }), request, signal, w)).toEqual({ outcome: 'REFUSED', code: 'SIGNAL_KIND_MISMATCH' });
    expect(validateStewardship(answer({ evidence: [{ unit: 'U2', owner: 'STATED' }] }), request, signal, w)).toEqual({ outcome: 'REFUSED', code: 'RESTS_ON_QANDEEL_ONLY' });
    // A name the person gave is theirs: stewardship's rename would overrule them (not even proposed).
    expect(overrulesPerson(world([{ ...unnamed, personNamed: true }]), { kind: 'RENAME', threadId: T(1), name: 'x', evidence: [] })).toBe(true);
    expect(overrulesPerson(w, { kind: 'RENAME', threadId: T(1), name: 'x', evidence: [] })).toBe(false);
  });

  it('the world read marks a topic unnamed only on the database\'s explicit true', () => {
    const read = (flag: unknown) => readStewardshipWorld({ now: NOW, episode: { episodeId: 'e', sessionId: 's', endedAt: NOW }, relations: [], acts: [], actsThisEpisode: 0,
      topics: [{ threadId: T(1), name: null, establishedAt: NOW, unnamed: flag, units: [] }] })?.topics[0]?.unnamed;
    expect(read(true)).toBe(true);
    expect(read('true')).toBe(false);
    expect(read(undefined)).toBe(false);
  });
});
