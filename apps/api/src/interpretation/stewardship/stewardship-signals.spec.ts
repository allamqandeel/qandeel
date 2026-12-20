import {
  comparisonTerms, cosine, duplicatePairEvidence, groundingNomination, groundingTargets, jaccard, type GroundingCondition, likelyDuplicates, longitudinalContinuity, STEWARDSHIP_SIGNAL_POLICY, misattributedUnits, nameDrift, stewardshipSignals, thinTopics, twoMatters, unitClusters, unnamedTopics,
} from './stewardship-signals';
import { buildStewardshipRequest, STEWARDSHIP_INSTRUCTIONS } from './brain-stewardship.provider';
import { readStewardshipWorld } from './stewardship.repository';
import { overrulesPerson } from './stewardship-stability';
import { validateStewardship } from './stewardship-validator';
import { KINDS_FOR_SIGNAL, REASON_FOR_SIGNAL } from './stewardship.types';
import { NOW, OLD, RECENT, SESSION_A, SESSION_B, T, U, topic, unit, world } from './stewardship-world.fixture';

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

  describe('candidate rule (F-2: (a) meaning alone, (b) meaning + support, (c) words + evidence)', () => {
    const P = STEWARDSHIP_SIGNAL_POLICY;
    /** A unit vector whose cosine to [1, 0] is exactly c. */
    const at = (c: number): number[] => [c, Math.sqrt(1 - c * c)];
    const DAY = 24 * 60 * 60 * 1000;
    const iso = (ms: number): string => new Date(Date.parse(NOW) - ms).toISOString();
    // Unlike names, different conversations far apart in position, no shared item: no support and no lexical nearness.
    const far = (n: number, c: number | null, over: Parameters<typeof unit>[2] = {}) =>
      topic(T(n), n === 1 ? 'moving abroad' : 'relocation plan', null, [unit(U(n), 'z', { sessionId: n === 1 ? SESSION_A : SESSION_B, ordinal: n * 9_000, ...over })],
        { embedding: n === 1 ? [1, 0] : c === null ? null : at(c) });

    // RE-ANCHORED by amendment 9 (2026-12-21; declared): the placeholders are replaced by the development calibration.
    it('the thresholds are the development calibration (cosineStrong 0.45, cosineSupported 0.40, seven days)', () => {
      expect(P.cosineStrong).toBe(0.45);
      expect(P.cosineSupported).toBe(0.4);
      expect(P.longitudinalGapMs).toBe(7 * DAY);
      expect(P.cosineSupported).toBeLessThan(P.cosineStrong);
    });

    it('(a) cosine >= cosineStrong nominates the pair on meaning alone, with no evidence in common', () => {
      const w = world([far(1, null), far(2, 0.46)]);
      expect(duplicatePairEvidence(w, w.topics[0], w.topics[1]).rule).toBe('a');
      expect(likelyDuplicates(w)).toHaveLength(1);
      const below = world([far(1, null), far(2, 0.44)]);
      expect(duplicatePairEvidence(below, below.topics[0], below.topics[1])).toMatchObject({ rule: null, sharedOrAdjacent: false, longitudinal: false });
    });

    it('(b) cosine >= cosineSupported with shared / adjacent evidence', () => {
      const near = topic(T(2), 'relocation plan', null, [unit(U(2), 'y')], { embedding: at(0.42) });
      const a1 = topic(T(1), 'moving abroad', null, [unit(U(1), 'x')], { embedding: [1, 0] });
      const w = world([a1, near]);
      expect(duplicatePairEvidence(w, a1, near)).toMatchObject({ rule: 'b', sharedOrAdjacent: true });
      const weak = { ...near, embedding: at(0.38) };
      expect(duplicatePairEvidence(world([a1, weak]), a1, weak).rule).toBeNull();
    });

    it('(b) cosine >= cosineSupported with longitudinal continuity: the person\'s units in different conversations >= 7 days apart', () => {
      const a1 = far(1, null, { committedAt: iso(10 * DAY) });
      const b1 = far(2, 0.42, { committedAt: iso(1 * DAY) });
      expect(longitudinalContinuity(a1, b1)).toBe(true);
      expect(duplicatePairEvidence(world([a1, b1]), a1, b1)).toMatchObject({ rule: 'b', longitudinal: true, sharedOrAdjacent: false });
      // Six days apart is not a return to the subject; the same conversation never is; an assistant unit never is.
      const b6 = far(2, 0.42, { committedAt: iso(4 * DAY) });
      expect(duplicatePairEvidence(world([a1, b6]), a1, b6).rule).toBeNull();
      const sameSession = far(2, 0.42, { committedAt: iso(1 * DAY), sessionId: SESSION_A });
      expect(longitudinalContinuity(a1, sameSession)).toBe(false);
      const assistant = far(2, 0.42, { committedAt: iso(1 * DAY), speaker: 'ASSISTANT' });
      expect(longitudinalContinuity(a1, assistant)).toBe(false);
    });

    it('(c) the lexical rule is unchanged and needs no vector; a missing vector is never a candidate by meaning', () => {
      const a1 = topic(T(1), 'German course', 'learning German for the move', [unit(U(1), 'I started the German course')]);
      const b1 = topic(T(2), 'German courses', 'learning German', [unit(U(2), 'the German class was hard today')]);
      expect(duplicatePairEvidence(world([a1, b1]), a1, b1)).toMatchObject({ rule: 'c', cosine: null });
      const w = world([far(1, null), { ...far(2, 0.99), embedding: null }]);
      expect(likelyDuplicates(w)).toEqual([]);
    });

    it.each(['PART_OF', 'CONTAINS', 'NOT_RELATED'] as const)('a pair related %s is never a candidate, however near', (relation) => {
      const w = world([far(1, null), far(2, 0.99)], { relations: [{ threadId: T(1), relatedThreadId: T(2), relation, author: 'CONSOLIDATION' }] });
      expect(duplicatePairEvidence(w, w.topics[0], w.topics[1])).toMatchObject({ rule: null, keptDistinct: true });
      expect(likelyDuplicates(w)).toEqual([]);
    });

    it.each(['SPLIT', 'REINSTATE'] as const)('a pair the person kept apart (their own %s naming both) is never a candidate', (kind) => {
      const act = { actId: 'act-1', author: 'PERSON' as const, kind, committedAt: NOW, threadIds: [T(1), T(2)], cuIds: [] };
      const w = world([far(1, null), far(2, 0.99)], { acts: [act] });
      expect(likelyDuplicates(w)).toEqual([]);
      // The same act by stewardship keeps nothing apart (the stability rule governs its reversal).
      expect(likelyDuplicates(world([far(1, null), far(2, 0.99)], { acts: [{ ...act, author: 'STEWARDSHIP' as const }] }))).toHaveLength(1);
    });

    it('candidates are ordered by cosine, nearest first; a pair without one comes last', () => {
      const base = topic(T(1), 'moving abroad', null, [unit(U(1), 'x', { sessionId: SESSION_B, ordinal: 1 })], { embedding: [1, 0] });
      const t2 = topic(T(2), 'relocation plan', null, [unit(U(2), 'y', { sessionId: SESSION_A, ordinal: 10_000 })], { embedding: at(0.82) });
      const t3 = topic(T(3), 'new country', null, [unit(U(3), 'w', { sessionId: SESSION_A, ordinal: 20_000 })], { embedding: at(0.95) });
      const g1 = topic(T(4), 'German course', 'learning German for the move', [unit(U(4), 'I started the German course', { sessionId: SESSION_A, ordinal: 30_000 })]);
      const g2 = topic(T(5), 'German courses', 'learning German', [unit(U(5), 'the German class', { sessionId: SESSION_A, ordinal: 30_001 })]);
      const signals = likelyDuplicates(world([g2, t2, base, g1, t3]));
      expect(signals.map((signal) => signal.threadIds)).toEqual([[T(2), T(3)], [T(1), T(3)], [T(1), T(2)], [T(4), T(5)]]); // 0.958, 0.95, 0.82, none
    });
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
    // Amendment 7: GROUNDING_REVIEW always after every other signal (both topics are nominated: stable, nothing of the person confirms them).
    expect(signals.map((signal) => signal.kind)).toEqual(['LIKELY_DUPLICATE', 'THIN_TOPIC', 'GROUNDING_REVIEW', 'GROUNDING_REVIEW']);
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

describe('GROUNDING_REVIEW (amendment 7): nominated only when nothing of the person confirms the topic', () => {
  const plain = (over: Parameters<typeof topic>[4] = {}, units = [unit(U(70), 'we spoke about the parking'), unit(U(71), 'ok', { speaker: 'ASSISTANT' })]) =>
    topic(T(70), 'parking', null, units, over);
  const kinds = (w: ReturnType<typeof world>) => stewardshipSignals(w).filter((signal) => signal.kind === 'GROUNDING_REVIEW').map((signal) => signal.threadIds);

  it('a stable topic the person did not name, place, confirm or return to is nominated; ids only', () => {
    const W = world([plain()]);
    expect(groundingNomination(W, W.topics[0])).toBeNull();
    expect(kinds(W)).toEqual([[T(70)]]);
    expect(JSON.stringify(stewardshipSignals(W))).not.toContain('parking');
  });

  it('each nomination condition excludes it on its own, and is the one reported', () => {
    const cases: [GroundingCondition, ReturnType<typeof plain>][] = [
      ['UNSTABLE', plain({ revisedAt: RECENT })],
      ['UNSTABLE', plain({ establishedAt: RECENT })],
      ['UNSTABLE', plain({ revisingEpisodeOpen: true })],
      ['PERSON_NAMED', plain({ personNamed: true })],
      ['PERSON_PLACED_UNIT', plain({}, [unit(U(72), 'this belongs here', { attributionAuthor: 'PERSON', attributionRevisedAt: OLD })])],
      ['PERSON_CONFIRMED_EVIDENCE', plain({}, [unit(U(73), 'yes, exactly that', { evidence: [{ itemId: 'i1', itemKind: 'TOPIC_GIST', subjectThreadId: T(70), owner: 'CONFIRMED' }] })])],
      ['PERSON_CONFIRMED_EVIDENCE', plain({}, [unit(U(74), 'yes', { evidence: [{ itemId: 'i2', itemKind: 'MEMORY', subjectThreadId: null, owner: 'CONFIRMED' }] })])],
      ['PERSON_RETURNED', plain({}, [unit(U(75), 'first time'), unit(U(76), 'back to it', { sessionId: SESSION_B })])],
      // ANDEEL raised it in one conversation; the person spoke of it only in a later one: that is a return too.
      ['PERSON_RETURNED', plain({}, [unit(U(77), 'shall we?', { speaker: 'ASSISTANT', committedAt: OLD }),
        unit(U(78), 'about that', { sessionId: SESSION_B, committedAt: '2026-12-12T10:00:00.000Z' })])],
    ];
    for (const [condition, candidate] of cases) {
      const W = world([candidate]);
      expect(groundingNomination(W, candidate)).toBe(condition);
      expect(kinds(W)).toEqual([]);
    }
    // A CONFIRMED item about ANOTHER topic does not confirm this one; a STATED one about this one is no confirmation either.
    const other = plain({}, [unit(U(79), 'yes', { evidence: [{ itemId: 'i3', itemKind: 'TOPIC_GIST', subjectThreadId: T(71), owner: 'CONFIRMED' },
      { itemId: 'i4', itemKind: 'TOPIC_GIST', subjectThreadId: T(70), owner: 'STATED' }] })]);
    expect(groundingNomination(world([other]), other)).toBeNull();
  });

  it('is ordered after EVERY other signal kind', () => {
    const dupA = topic(T(80), 'German course', null, [unit(U(80), 'German')]);
    const dupB = topic(T(81), 'German course', null, [unit(U(81), 'German')]);
    const signals = stewardshipSignals(world([dupA, dupB, plain({ personEvidenceItems: 0 })]));
    const first = signals.findIndex((signal) => signal.kind === 'GROUNDING_REVIEW');
    expect(first).toBeGreaterThan(0);
    expect(signals.slice(first).every((signal) => signal.kind === 'GROUNDING_REVIEW')).toBe(true);
    expect(signals.slice(0, first).map((signal) => signal.kind)).toEqual(expect.arrayContaining(['LIKELY_DUPLICATE', 'THIN_TOPIC']));
  });

  it('move targets: the 3 nearest topics by vector; lexical nearness when vectors are missing', () => {
    const at = (c: number): number[] => [c, Math.sqrt(1 - c * c)];
    const reviewed = topic(T(90), 'gym', 'going to the gym', [unit(U(90), 'gym membership')], { embedding: [1, 0] });
    const others = [0.2, 0.9, 0.5, 0.7].map((c, i) => topic(T(91 + i), `t${i}`, null, [unit(U(91 + i), 'x')], { embedding: at(c) }));
    expect(groundingTargets(world([reviewed, ...others]), reviewed, 3)).toEqual([T(92), T(94), T(93)]);
    const lexical = [topic(T(95), 'gym membership', null, [unit(U(95), 'y')]), topic(T(96), 'cooking', null, [unit(U(96), 'z')])];
    expect(groundingTargets(world([{ ...reviewed, embedding: null }, ...lexical]), { ...reviewed, embedding: null }, 3)).toEqual([T(95)]);
  });
});
