import { DECISION_OUTCOMES } from '../cognition/cognition.types';
import { ANALYSIS_OUTCOME_DECISION_KIND, analysisOutcomeDecision, cognitiveOutcomeOf, decisionOfOutcome, isOwed } from './interpretation-outcome';
import { compareWithLegacy, interpretationKnowledge } from './interpretation-shadow';
import { consolidationTriggers, owedItemTrigger } from './interpretation-signals';
import { COGNITIVE_OUTCOMES, type InterpretationProposal, type InterpretationRequest, type SubjectReadingProposal, type UnitReadingProposal } from './interpretation.types';
import { validateInterpretation, type ValidatedInterpretation } from './interpretation-validator';

// Every sentence here is synthetic. This file covers what happens AFTER the chain's commit: the cognitive outcome
// (interpretation-outcome), the shadow comparison and the post-commit knowledge (interpretation-shadow), and the
// deterministic consolidation trigger (interpretation-signals).

const T_GARDEN = 'aaaaaaaa-aaaa-5aaa-8aaa-aaaaaaaaaaa1';
const T_TRIP = 'aaaaaaaa-aaaa-5aaa-8aaa-aaaaaaaaaaa2';
const T_NEW = 'aaaaaaaa-aaaa-5aaa-8aaa-aaaaaaaaaaa9';
const F_OPEN = 'bbbbbbbb-bbbb-5bbb-8bbb-bbbbbbbbbbb1';
const REQUEST: InterpretationRequest = {
  schemaVersion: 2,
  units: [
    { ref: 'U1', cuId: 'cu-1', speaker: 'USER', text: 'عايز أتكلم عن كورس الطبخ اللي اشتركت فيه', hearingDoubtful: false },
    { ref: 'U2', cuId: 'cu-2', speaker: 'USER', text: 'والجنينة زرعت فيها نعناع', hearingDoubtful: false },
    { ref: 'U3', cuId: 'cu-3', speaker: 'USER', text: 'تمام كده', hearingDoubtful: false },
  ],
  episode: [{ ref: 'P1', cuId: 'cu-0', speaker: 'USER', text: 'الشغل متعب الأيام دي', strandRef: 'S1', understood: true }],
  strands: [{ ref: 'S1', focusCandidateId: F_OPEN, surfaces: ['الشغل'], topicRef: null }],
  topics: [
    { ref: 'T1', threadId: T_GARDEN, name: 'جنينة البيت', gist: null, surfaces: ['الجنينة'], lastAliveAt: null, inThisConversation: false, foundBy: ['WORDS'] },
    { ref: 'T2', threadId: T_TRIP, name: 'رحلة أسوان', gist: null, surfaces: ['أسوان'], lastAliveAt: null, inThisConversation: false, foundBy: ['MEANING'] },
  ],
  liveSubjects: [],
};
const reading = (ref: string, subject: Partial<UnitReadingProposal['subject']> = {}): UnitReadingProposal => ({
  unit: ref, functions: ['INFORM_REPORT'], position: 'UNMARKED', replyTo: null,
  subject: { kind: 'NONE', ref: null, reason: 'INCIDENTAL_OR_SUBORDINATE', quote: null, owner: 'STATED', ...subject },
});
const COOKING: SubjectReadingProposal = {
  ref: 'N1', sameAs: null, unsureBetween: [], isTopic: true, path: 'TE-01', evidence: ['U1'], selectionQuote: 'عايز أتكلم عن كورس الطبخ',
  name: 'كورس الطبخ', gist: 'كورس طبخ اشترك فيه.', related: [{ topic: 'T2', relation: 'RELATED' }],
};
const PROPOSAL: InterpretationProposal = {
  units: [reading('U1', { kind: 'NEW', ref: 'N1', reason: 'DIRECT_SUBJECT', quote: 'كورس الطبخ' }), reading('U2', { kind: 'TOPIC', ref: 'T1', reason: 'DIRECT_SUBJECT', quote: 'الجنينة' }), reading('U3')],
  subjects: [COOKING],
  topicUpdates: [],
  signals: [],
};
const validate = (proposal: unknown): ValidatedInterpretation => validateInterpretation(proposal as InterpretationProposal, REQUEST);
const GOOD = validate(PROPOSAL);
const REJECTED = validate({ nothing: true });

describe('cognitiveOutcomeOf (CA-07)', () => {
  const outcome = (validated: ValidatedInterpretation | null, rest: Partial<Parameters<typeof cognitiveOutcomeOf>[0]> = {}) =>
    cognitiveOutcomeOf({ validated, failed: false, changed: false, heldCodes: [], ...rest });

  it('records what the item did to knowledge', () => {
    expect(outcome(GOOD, { changed: true })).toBe('KNOWLEDGE_CHANGED');
    expect(outcome(GOOD)).toBe('UNDERSTOOD_NOTHING_NEW');
  });

  it('is PARTLY_UNDERSTOOD when anything was refused, held or left in doubt, even if something else changed', () => {
    const refused = validate({ ...PROPOSAL, subjects: [COOKING, { ...COOKING, ref: 'N2' }] });
    expect(outcome(refused, { changed: true })).toBe('PARTLY_UNDERSTOOD');
    expect(outcome(GOOD, { changed: true, heldCodes: ['THREAD_HELD_CURRENT_EVIDENCE_REQUIRED'] })).toBe('PARTLY_UNDERSTOOD');
    const unsure = validate({ ...PROPOSAL, subjects: [{ ...COOKING, unsureBetween: ['T1', 'T2'], related: [] }] });
    expect(outcome(unsure)).toBe('PARTLY_UNDERSTOOD');
  });

  it('is NOT_YET_CLEAR when no unit was read, and FAILED_OWED when there was no usable answer', () => {
    expect(outcome(validate({ units: [], subjects: [], topicUpdates: [], signals: [] }))).toBe('NOT_YET_CLEAR');
    expect(outcome(REJECTED)).toBe('FAILED_OWED');
    expect(outcome(null)).toBe('FAILED_OWED');
    expect(outcome(GOOD, { failed: true, changed: true })).toBe('FAILED_OWED');
  });

  it('owes exactly the three outcomes that are not full understanding, and maps each to a frozen decision outcome', () => {
    expect(COGNITIVE_OUTCOMES.filter(isOwed)).toEqual(['PARTLY_UNDERSTOOD', 'NOT_YET_CLEAR', 'FAILED_OWED']);
    expect(COGNITIVE_OUTCOMES.map(decisionOfOutcome)).toEqual(['APPLIED', 'NO_CHANGE', 'APPLIED', 'NO_CHANGE', 'FAILED_OWED']);
    for (const cognitive of COGNITIVE_OUTCOMES) expect(DECISION_OUTCOMES).toContain(decisionOfOutcome(cognitive));
    expect(analysisOutcomeDecision('PARTLY_UNDERSTOOD', 'turn-1')).toEqual({ decisionKind: ANALYSIS_OUTCOME_DECISION_KIND, outcome: 'APPLIED', reasonCode: 'PARTLY_UNDERSTOOD', subjectIds: ['turn-1'] });
    for (const cognitive of COGNITIVE_OUTCOMES) expect(cognitive).toMatch(/^[A-Z][A-Z0-9_]{2,63}$/);
  });
});

describe('compareWithLegacy (SHADOW)', () => {
  const legacy = (threads: readonly (string | null)[], established: readonly number[] = []) =>
    threads.map((threadId, index) => ({ cuId: `cu-${index + 1}`, threadId, established: established.includes(index) }));

  it('agrees unit by unit when both readings put the unit on the same topic', () => {
    const compared = compareWithLegacy(GOOD, REQUEST, legacy([T_NEW, T_GARDEN, null], [0]));
    expect(compared).toEqual({ reasonCode: 'AGREE_3_OF_3_NEW_1_VS_1_REJ_0', agree: 3, units: 3, interpretationNew: 1, legacyNew: 1, rejected: 0 });
  });

  it('counts each disagreement: a topic against none, a different known topic, a new topic against a known one', () => {
    expect(compareWithLegacy(GOOD, REQUEST, legacy([null, T_TRIP, T_GARDEN])).reasonCode).toBe('AGREE_0_OF_3_NEW_1_VS_0_REJ_0');
    expect(compareWithLegacy(GOOD, REQUEST, legacy([T_GARDEN, T_GARDEN, null])).reasonCode).toBe('AGREE_2_OF_3_NEW_1_VS_0_REJ_0');
  });

  it('pairs new topics consistently: one new subject cannot be two legacy Threads', () => {
    const two = validate({ ...PROPOSAL, units: [PROPOSAL.units[0], reading('U2', { kind: 'NEW', ref: 'N1', reason: 'DIRECT_SUBJECT' }), reading('U3')] });
    const other = 'aaaaaaaa-aaaa-5aaa-8aaa-aaaaaaaaaaa8';
    expect(compareWithLegacy(two, REQUEST, legacy([T_NEW, other, null], [0, 1])).reasonCode).toBe('AGREE_2_OF_3_NEW_1_VS_2_REJ_0');
    expect(compareWithLegacy(two, REQUEST, legacy([T_NEW, T_NEW, null], [0])).reasonCode).toBe('AGREE_3_OF_3_NEW_1_VS_1_REJ_0');
  });

  it('is content-free and fits the reason-code format, also for an unusable envelope', () => {
    const refused = validate({ ...PROPOSAL, subjects: [COOKING, { ...COOKING, ref: 'N2' }] });
    const codes = [
      compareWithLegacy(refused, REQUEST, legacy([T_NEW, T_GARDEN, null], [0])).reasonCode,
      compareWithLegacy(REJECTED, REQUEST, legacy([T_NEW, T_GARDEN, null], [0])).reasonCode,
    ];
    expect(codes).toEqual(['AGREE_3_OF_3_NEW_1_VS_1_REJ_1', 'ENVELOPE_REJECTED_OF_3_NEW_0_VS_1']);
    for (const code of codes) expect(code).toMatch(/^[A-Z][A-Z0-9_]{2,63}$/);
    expect(compareWithLegacy(REJECTED, REQUEST, [])).toMatchObject({ agree: 0, units: 3, interpretationNew: 0, legacyNew: 0, rejected: 0 });
  });
});

describe('interpretationKnowledge (ACTIVE, after the commit)', () => {
  const committed = (threads: Record<string, string>) => (cuId: string): string | null => threads[cuId] ?? null;

  it('delivers the name, gist and relations of a subject established in this item, each with its evidence and owners', () => {
    const evidenceRefs = [{ cuId: 'cu-1', speaker: 'USER', owner: 'STATED' }];
    expect(interpretationKnowledge(GOOD, REQUEST, committed({ 'cu-1': T_NEW, 'cu-2': T_GARDEN }))).toEqual([
      { kind: 'NAME', threadId: T_NEW, text: 'كورس الطبخ', evidenceRefs },
      { kind: 'GIST', threadId: T_NEW, text: 'كورس طبخ اشترك فيه.', evidenceRefs },
      { kind: 'RELATION', threadId: T_NEW, relatedThreadId: T_TRIP, relation: 'RELATED', evidenceRefs },
    ]);
  });

  it('offers the EARLIER units a subject\'s evidence cites to the topic it became: once each, never a unit of this item', () => {
    const work = validate({
      units: [reading('U1', { kind: 'STRAND', ref: 'S1', reason: 'DIRECT_SUBJECT', quote: null }), reading('U2', { kind: 'TOPIC', ref: 'T1', reason: 'DIRECT_SUBJECT', quote: 'الجنينة' }), reading('U3')],
      subjects: [{ ref: 'S1', sameAs: null, unsureBetween: [], isTopic: true, path: 'TE-02', evidence: ['P1', 'U1'], selectionQuote: null, name: 'تعب الشغل', gist: null, related: [] }],
      topicUpdates: [], signals: [],
    });
    const knowledge = interpretationKnowledge(work, REQUEST, committed({ 'cu-1': T_NEW, 'cu-2': T_GARDEN }));
    expect(knowledge.map((entry) => entry.kind)).toEqual(['NAME', 'ATTRIBUTION']);
    expect(knowledge[1]).toMatchObject({ kind: 'ATTRIBUTION', threadId: T_NEW, cuId: 'cu-0' });
    expect([...knowledge[1].evidenceRefs].map((entry) => entry.cuId).sort()).toEqual(['cu-0', 'cu-1']);
    // Not established by the commit: nothing is offered.
    expect(interpretationKnowledge(work, REQUEST, committed({ 'cu-2': T_GARDEN }))).toEqual([]);
  });

  it('writes nothing for a subject the commit left without a Thread, and nothing for an unusable envelope', () => {
    expect(interpretationKnowledge(GOOD, REQUEST, committed({ 'cu-2': T_GARDEN }))).toEqual([]);
    expect(interpretationKnowledge(REJECTED, REQUEST, committed({ 'cu-1': T_NEW }))).toEqual([]);
  });

  it('a return to a known topic never renames it: relations only, and only when the commit really bound it there', () => {
    const returned = validate({ ...PROPOSAL, subjects: [{ ...COOKING, sameAs: 'T1' }] });
    expect(interpretationKnowledge(returned, REQUEST, committed({ 'cu-1': T_GARDEN }))).toEqual([
      { kind: 'RELATION', threadId: T_GARDEN, relatedThreadId: T_TRIP, relation: 'RELATED', evidenceRefs: [{ cuId: 'cu-1', speaker: 'USER', owner: 'STATED' }] },
    ]);
    expect(interpretationKnowledge(returned, REQUEST, committed({ 'cu-1': T_NEW }))).toEqual([]);
    expect(interpretationKnowledge(returned, REQUEST, committed({}))).toEqual([]);
  });

  it('delivers a topic update on the topic it names', () => {
    const updated = validate({ ...PROPOSAL, topicUpdates: [{ topic: 'T1', name: 'جنينة النعناع', gist: null, evidence: ['U2'] }] });
    expect(interpretationKnowledge(updated, REQUEST, committed({}))).toEqual([
      { kind: 'NAME', threadId: T_GARDEN, text: 'جنينة النعناع', evidenceRefs: [{ cuId: 'cu-2', speaker: 'USER', owner: 'STATED' }] },
    ]);
  });
});

describe('consolidationTriggers (FIX-01)', () => {
  const withSignals = (signals: InterpretationProposal['signals']) => validate({ ...PROPOSAL, signals });
  const threadOf = (subject: { kind: string; subjectRef?: string }): string | null => (subject.kind === 'NEW' && subject.subjectRef === 'N1' ? T_NEW : null);

  it('runs nothing when there is no signal', () => {
    expect(consolidationTriggers(GOOD, threadOf)).toEqual([]);
    expect(consolidationTriggers(REJECTED, threadOf)).toEqual([]);
  });

  it('enqueues ONE trigger per affected topic, each signal once, in a deterministic order', () => {
    const triggers = consolidationTriggers(withSignals([
      { kind: 'STATED_FACT', unit: 'U2', subject: 'T1' },
      { kind: 'SUBJECT_CLEAR', unit: 'U1', subject: 'N1' },
      { kind: 'TIME_ANCHORED', unit: 'U1', subject: null },
      { kind: 'SUBJECT_CLEAR', unit: 'U2', subject: 'T1' },
      { kind: 'STATED_FACT', unit: 'U2', subject: null },
    ]), threadOf);
    expect(triggers).toEqual([
      { scopeKind: 'TOPIC', scopeId: T_GARDEN, signals: ['SUBJECT_CLEAR', 'STATED_FACT'] },
      { scopeKind: 'TOPIC', scopeId: T_NEW, signals: ['SUBJECT_CLEAR', 'TIME_ANCHORED'] },
    ]);
  });

  it('a signal about no topic has no scope and enqueues nothing', () => {
    expect(consolidationTriggers(withSignals([{ kind: 'BEARS_ON_READING', unit: 'U3', subject: null }, { kind: 'STRAND_RESOLVED', unit: 'U3', subject: 'S1' }]), threadOf)).toEqual([]);
    // The same strand signal once the commit bound the strand to a Thread.
    expect(consolidationTriggers(withSignals([{ kind: 'STRAND_RESOLVED', unit: 'U3', subject: 'S1' }]), (subject) => (subject.kind === 'STRAND' ? T_TRIP : null)))
      .toEqual([{ scopeKind: 'TOPIC', scopeId: T_TRIP, signals: ['STRAND_RESOLVED'] }]);
  });

  it('scopes an owed item to the item itself', () => {
    expect(owedItemTrigger('turn-7')).toEqual({ scopeKind: 'ITEM', scopeId: 'turn-7', signals: [] });
  });
});
