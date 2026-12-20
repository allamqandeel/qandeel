import { BrainInterpretationProvider, INTERPRETATION_INSTRUCTIONS, INTERPRETATION_SCHEMA, interpretationData } from './brain-interpretation.provider';
import { buildInterpretationRequest } from './interpretation-request-builder';
import { validateInterpretation, type ValidatedInterpretation } from './interpretation-validator';
import {
  INTERPRETATION_PROMPT_VERSION,
  type InterpretationProposal,
  type InterpretationRequest,
  type UnitReadingProposal,
} from './interpretation.types';

// ISR-01 Stage 3 (contract §2.6, amendment B): the person's natural correction and the answer to a confirmation.
// Every sentence here is synthetic.

const T_GARDEN = 'aaaaaaaa-aaaa-5aaa-8aaa-aaaaaaaaaaa1';
const T_HOUSE = 'aaaaaaaa-aaaa-5aaa-8aaa-aaaaaaaaaaa2';
const PENDING = 'cccccccc-cccc-4ccc-8ccc-ccccccccccc1';

const REQUEST: InterpretationRequest = {
  schemaVersion: 1,
  units: [
    { ref: 'U1', cuId: 'cu-u1', speaker: 'USER', text: 'الجنينة وتجديد البيت موضوع واحد مش اتنين', hearingDoubtful: false },
    { ref: 'U2', cuId: 'cu-u2', speaker: 'USER', text: 'والكلام ده تبع الجنينة', hearingDoubtful: false },
    { ref: 'U3', cuId: 'cu-a1', speaker: 'ASSISTANT', text: 'تمام، فهمت', hearingDoubtful: false },
  ],
  episode: [
    { ref: 'P1', cuId: 'cu-p1', speaker: 'USER', text: 'زرعت شجرة ليمون', strandRef: null, understood: true },
    { ref: 'P2', cuId: 'cu-p2', speaker: 'ASSISTANT', text: 'جميل', strandRef: null, understood: true },
  ],
  strands: [],
  topics: [
    { ref: 'T1', threadId: T_GARDEN, name: 'الجنينة', gist: null, surfaces: [], lastAliveAt: null, inThisConversation: true, foundBy: ['CONVERSATION'] },
    { ref: 'T2', threadId: T_HOUSE, name: 'تجديد البيت', gist: null, surfaces: [], lastAliveAt: null, inThisConversation: true, foundBy: ['CONVERSATION'] },
  ],
  liveSubjects: [],
};

const reading = (ref: string, functions: UnitReadingProposal['functions'] = ['CORRECT'], owner: string = 'STATED'): UnitReadingProposal => ({
  unit: ref, functions, position: 'UNMARKED', replyTo: null,
  subject: { kind: 'TOPIC', ref: 'T1', reason: 'DIRECT_SUBJECT', quote: null, owner: owner as never },
});
const envelope = (extra: Partial<InterpretationProposal>, units: UnitReadingProposal[] = [reading('U1'), reading('U2'), reading('U3', ['ACKNOWLEDGE'])]): InterpretationProposal => ({
  units, subjects: [], topicUpdates: [], signals: [], topicCorrection: null, correctionAnswer: null, ...extra,
});
const sameAs = { kind: 'SAME_AS' as const, topic: 'T1', otherTopic: 'T2', units: [], name: null, certainty: 'EXPLICIT' as const, basis: ['U1'] };

type Valid = Extract<ValidatedInterpretation, { outcome: 'VALID' }>;
function valid(proposal: InterpretationProposal, request: InterpretationRequest = REQUEST): Valid {
  const result = validateInterpretation(proposal, request);
  if (result.outcome !== 'VALID') throw new Error('expected a VALID interpretation');
  return result;
}
const rejected = (result: Valid): string[] => result.rejections.filter((r) => r.proposal === 'CORRECTION').map((r) => r.code);

describe('ISR-01 Stage 3 natural correction - the validator (§2.6 item 1)', () => {
  it('accepts the person\'s explicit correction on their own unit, naming topics of their current world', () => {
    const result = valid(envelope({ topicCorrection: sameAs }));
    expect(result.topicCorrection).toEqual({
      kind: 'SAME_AS', certainty: 'EXPLICIT', threadId: T_GARDEN, otherThreadId: T_HOUSE, subjectCuIds: [], name: null, basisCuIds: ['cu-u1'], currentItemOnly: true,
    });
    expect(rejected(result)).toEqual([]);
    // Not counted with the Stage 2 proposals (its measures stay comparable).
    expect(result.proposalsTotal).toBe(3);
  });

  it('a null (the normal answer) or an absent field is no correction and no rejection (a v3-shaped answer stays valid)', () => {
    expect(valid(envelope({})).topicCorrection).toBeUndefined();
    const { topicCorrection: _t, correctionAnswer: _c, ...v3 } = envelope({});
    const result = valid(v3 as InterpretationProposal);
    expect(result.topicCorrection).toBeUndefined();
    expect(rejected(result)).toEqual([]);
  });

  it('NEGATIVE: a question ("is this the same as ...?") is not a correction', () => {
    const result = valid(envelope({ topicCorrection: sameAs }, [reading('U1', ['ASK']), reading('U2'), reading('U3', ['ACKNOWLEDGE'])]));
    expect(result.topicCorrection).toBeUndefined();
    expect(rejected(result)).toEqual(['CORRECTION_NOT_A_STATEMENT']);
  });

  it('NEGATIVE: disagreeing with what ANDEEL concluded is not a correction of the topics', () => {
    const result = valid(envelope({ topicCorrection: sameAs }, [reading('U1', ['DISAGREE_CHALLENGE']), reading('U2'), reading('U3', ['ACKNOWLEDGE'])]));
    expect(result.topicCorrection).toBeUndefined();
    expect(rejected(result)).toEqual(['CORRECTION_NOT_A_STATEMENT']);
  });

  it('NEGATIVE: uncertainty (a hypothetical, a wish, a doubt) is not a correction', () => {
    for (const owner of ['HYPOTHETICAL', 'PROPOSED', 'INFERRED']) {
      const result = valid(envelope({ topicCorrection: sameAs }, [reading('U1', ['CORRECT'], owner), reading('U2'), reading('U3', ['ACKNOWLEDGE'])]));
      expect(result.topicCorrection).toBeUndefined();
      expect(rejected(result)).toEqual(['CORRECTION_NOT_A_STATEMENT']);
    }
  });

  it('a question that itself corrects is one ("no - they are one thing, right?") only when it is read as CORRECT', () => {
    const result = valid(envelope({ topicCorrection: sameAs }, [reading('U1', ['ASK', 'CORRECT']), reading('U2'), reading('U3', ['ACKNOWLEDGE'])]));
    expect(result.topicCorrection?.kind).toBe('SAME_AS');
  });

  it('only the person\'s own units: ANDEEL\'s unit is never a basis, nor a unit to move', () => {
    expect(rejected(valid(envelope({ topicCorrection: { ...sameAs, basis: ['U3'] } })))).toEqual(['CORRECTION_NOT_THE_PERSONS']);
    expect(rejected(valid(envelope({ topicCorrection: { ...sameAs, basis: ['P1'] } })))).toEqual(['CORRECTION_NOT_THE_PERSONS']);
    const moveAndeel = { kind: 'NOT_PART_OF' as const, topic: 'T1', otherTopic: null, units: ['U3'], name: null, certainty: 'EXPLICIT' as const, basis: ['U2'] };
    expect(rejected(valid(envelope({ topicCorrection: moveAndeel })))).toEqual(['CORRECTION_NOT_THE_PERSONS']);
    expect(rejected(valid(envelope({ topicCorrection: { ...moveAndeel, units: ['P2'] } })))).toEqual(['CORRECTION_NOT_THE_PERSONS']);
    expect(rejected(valid(envelope({ topicCorrection: { ...moveAndeel, units: ['U9'] } })))).toEqual(['CORRECTION_UNIT_UNKNOWN']);
  });

  it('only topics of the person\'s current world (those the request showed)', () => {
    expect(rejected(valid(envelope({ topicCorrection: { ...sameAs, otherTopic: 'T9' } })))).toEqual(['CORRECTION_TOPIC_UNKNOWN']);
    expect(rejected(valid(envelope({ topicCorrection: { ...sameAs, topic: T_GARDEN } })))).toEqual(['CORRECTION_TOPIC_UNKNOWN']);
  });

  it('each kind carries exactly what it needs', () => {
    const malformed = [
      { ...sameAs, otherTopic: null },
      { ...sameAs, otherTopic: 'T1' },
      { ...sameAs, units: ['U2'] },
      { kind: 'NOT_A_TOPIC', topic: null, otherTopic: null, units: [], name: null, certainty: 'EXPLICIT', basis: ['U1'] },
      { kind: 'NOT_PART_OF', topic: 'T1', otherTopic: null, units: [], name: null, certainty: 'EXPLICIT', basis: ['U1'] },
      { kind: 'BELONGS_TO', topic: null, otherTopic: null, units: ['U2'], name: null, certainty: 'EXPLICIT', basis: ['U2'] },
      { kind: 'SEPARATE', topic: 'T1', otherTopic: 'T2', units: ['U2'], name: null, certainty: 'EXPLICIT', basis: ['U2'] },
      { kind: 'DETACH', topic: 'T1', otherTopic: null, units: ['U2'], name: null, certainty: 'EXPLICIT', basis: ['U2'] },
      { ...sameAs, certainty: 'SURE' },
      { ...sameAs, basis: [] },
    ];
    for (const topicCorrection of malformed) {
      expect(rejected(valid(envelope({ topicCorrection: topicCorrection as never })))).toEqual(['CORRECTION_MALFORMED']);
    }
  });

  it('CALL_IT needs a usable name; BELONGS_TO of an earlier unit is not "the current unit"', () => {
    const callIt = { kind: 'CALL_IT' as const, topic: 'T1', otherTopic: null, units: [], name: null, certainty: 'EXPLICIT' as const, basis: ['U1'] };
    expect(rejected(valid(envelope({ topicCorrection: callIt })))).toEqual(['CORRECTION_NAME_UNUSABLE']);
    expect(valid(envelope({ topicCorrection: { ...callIt, name: '  حديقة   البيت ' } })).topicCorrection).toMatchObject({ kind: 'CALL_IT', name: 'حديقة البيت' });
    const belongs = { kind: 'BELONGS_TO' as const, topic: null, otherTopic: 'T1', units: ['U2'], name: null, certainty: 'EXPLICIT' as const, basis: ['U2'] };
    expect(valid(envelope({ topicCorrection: belongs })).topicCorrection).toMatchObject({ subjectCuIds: ['cu-u2'], currentItemOnly: true, otherThreadId: T_GARDEN });
    expect(valid(envelope({ topicCorrection: { ...belongs, units: ['P1', 'U2'] } })).topicCorrection).toMatchObject({ subjectCuIds: ['cu-p1', 'cu-u2'], currentItemOnly: false });
  });

  it('a correction heard doubtfully is never applied as said: EXPLICIT becomes TENTATIVE (confirmed first)', () => {
    const doubtful: InterpretationRequest = { ...REQUEST, units: REQUEST.units.map((u) => (u.ref === 'U1' ? { ...u, hearingDoubtful: true } : u)) };
    const result = valid(envelope({ topicCorrection: sameAs }), doubtful);
    expect(result.topicCorrection?.certainty).toBe('TENTATIVE');
    expect(result.notes.map((n) => n.code)).toContain('CORRECTION_HEARD_DOUBTFULLY');
  });
});

describe('ISR-01 Stage 3 natural correction - the answer to the one confirmation', () => {
  const withPending: InterpretationRequest = { ...REQUEST, pendingCorrection: { pendingId: PENDING, kind: 'SAME_AS', topicRefs: ['T1', 'T2'] } };

  it('only an open question is answered, by the person\'s own unit', () => {
    expect(valid(envelope({ correctionAnswer: { answer: 'CONFIRMS', unit: 'U1' } }), withPending).correctionAnswer).toEqual({ pendingId: PENDING, answer: 'CONFIRMS', cuId: 'cu-u1' });
    const none = valid(envelope({ correctionAnswer: { answer: 'CONFIRMS', unit: 'U1' } }));
    expect(none.correctionAnswer).toBeUndefined();
    expect(rejected(none)).toEqual(['CORRECTION_ANSWER_DROPPED']);
    expect(rejected(valid(envelope({ correctionAnswer: { answer: 'DECLINES', unit: 'U3' } }), withPending))).toEqual(['CORRECTION_ANSWER_DROPPED']);
    expect(rejected(valid(envelope({ correctionAnswer: { answer: 'MAYBE', unit: 'U1' } as never }), withPending))).toEqual(['CORRECTION_ANSWER_DROPPED']);
  });

  it('NEGATIVE: a question back, or a doubt, is no answer', () => {
    const asked = valid(envelope({ correctionAnswer: { answer: 'CONFIRMS', unit: 'U1' } }, [reading('U1', ['ASK']), reading('U2'), reading('U3', ['ACKNOWLEDGE'])]), withPending);
    expect(asked.correctionAnswer).toBeUndefined();
    const doubt = valid(envelope({ correctionAnswer: { answer: 'CONFIRMS', unit: 'U1' } }, [reading('U1', ['AGREE'], 'HYPOTHETICAL'), reading('U2'), reading('U3', ['ACKNOWLEDGE'])]), withPending);
    expect(doubt.correctionAnswer).toBeUndefined();
  });
});

describe('ISR-01 Stage 3 natural correction - the request, the prompt and the schema (v4)', () => {
  it('bumps the prompt version; the rule tells corrections from questions, doubt and disagreement', () => {
    expect(INTERPRETATION_PROMPT_VERSION).toBe('isr-01-interpretation-v4');
    expect(INTERPRETATION_INSTRUCTIONS).toContain('topicCorrection is null unless');
    expect(INTERPRETATION_INSTRUCTIONS).toContain('is NOT a correction of their topics');
    expect(INTERPRETATION_INSTRUCTIONS).not.toMatch(/DETACH/u);
  });

  it('the schema keeps one fixed shape: both fields required and nullable', () => {
    const schema = INTERPRETATION_SCHEMA as { required: string[]; properties: Record<string, { anyOf: { type: string; required?: string[]; properties?: Record<string, { enum?: string[] }> }[] }> };
    expect(schema.required).toEqual(['units', 'subjects', 'topicUpdates', 'signals', 'topicCorrection', 'correctionAnswer']);
    expect(schema.properties.topicCorrection.anyOf[1]).toEqual({ type: 'null' });
    expect(schema.properties.topicCorrection.anyOf[0].properties?.kind.enum).toEqual(['SAME_AS', 'NOT_A_TOPIC', 'NOT_PART_OF', 'BELONGS_TO', 'CALL_IT', 'SEPARATE']);
    expect(schema.properties.correctionAnswer.anyOf[0].required).toEqual(['answer', 'unit']);
  });

  it('the envelope shows a pending confirmation only while one is open (otherwise byte-identical to before)', () => {
    expect(interpretationData(REQUEST)).not.toContain('pendingCorrection');
    const data = interpretationData({ ...REQUEST, pendingCorrection: { pendingId: PENDING, kind: 'SAME_AS', topicRefs: ['T1', 'T2'] } });
    expect(data).toContain('"pendingCorrection":{"kind":"SAME_AS","topics":["T1","T2"]}');
    expect(data).not.toContain(PENDING);
    expect(BrainInterpretationProvider).toBeDefined();
  });

  it('the request builder maps the open confirmation\'s topics to refs of this request (one not shown is omitted)', () => {
    const base = {
      sequence: [{ cuId: 'cu-1', sourceTurnId: 't1', sourceRole: 'USER' as const, committedText: 'نص اصطناعي', ordinalWithinTurn: 0 }],
      priorContext: { priorCus: [], referenceHandles: [], focusCandidates: [], currentFocusCandidateId: null },
      focusAttentionHistory: [], focusThreadBindings: [],
      worldTopics: [{ threadId: T_GARDEN, name: 'الجنينة', gist: null, lastAliveAt: null, inSession: true, foundBy: [] }],
    };
    const request = buildInterpretationRequest({ ...base, pendingCorrection: { pendingId: PENDING, kind: 'SAME_AS', threadIds: [T_GARDEN, T_HOUSE] } });
    expect(request.pendingCorrection).toEqual({ pendingId: PENDING, kind: 'SAME_AS', topicRefs: [request.topics[0].ref] });
    const without = buildInterpretationRequest(base);
    expect('pendingCorrection' in without).toBe(false);
  });
});
