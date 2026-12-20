import {
  comparisonTerms, cosine, jaccard, likelyDuplicates, misattributedUnits, nameDrift, stewardshipSignals, thinTopics, twoMatters, unitClusters,
} from './stewardship-signals';
import { SESSION_B, T, U, topic, unit, world } from './stewardship-world.fixture';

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
