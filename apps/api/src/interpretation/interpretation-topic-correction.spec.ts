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
  schemaVersion: 2,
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
      kind: 'SAME_AS', certainty: 'EXPLICIT', threadId: T_GARDEN, otherThreadId: T_HOUSE, subjectCuIds: [], name: null, nameSource: null, basisCuIds: ['cu-u1'], currentItemOnly: true,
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

  // DECLARED RE-ANCHOR (Stage 3 candidate B, v8): the earlier pin refused a correction whose basis the model read as
  // DISAGREE_CHALLENGE (a whitelist of conversational functions). Telling a disagreement about a conclusion from a correction
  // of the topics is the model's judgement (the prompt still says so); the validator keeps the authorization boundary only:
  // the person's own, owned unit, never a pure question, a wish, a doubt or ANDEEL's proposal, and never a mere acknowledgement.
  it('a correction said while disagreeing is the person\'s when the model reads it as one; a mere acknowledgement is not', () => {
    const result = valid(envelope({ topicCorrection: sameAs }, [reading('U1', ['DISAGREE_CHALLENGE']), reading('U2'), reading('U3', ['ACKNOWLEDGE'])]));
    expect(result.topicCorrection?.kind).toBe('SAME_AS');
    const acknowledged = valid(envelope({ topicCorrection: sameAs }, [reading('U1', ['ACKNOWLEDGE']), reading('U2'), reading('U3', ['ACKNOWLEDGE'])]));
    expect(acknowledged.topicCorrection).toBeUndefined();
    expect(rejected(acknowledged)).toEqual(['CORRECTION_NOT_A_STATEMENT']);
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

  it('each kind needs what it needs', () => {
    const malformed = [
      { ...sameAs, otherTopic: null },
      { ...sameAs, otherTopic: 'T1' },
      { kind: 'NOT_A_TOPIC', topic: null, otherTopic: null, units: [], name: null, certainty: 'EXPLICIT', basis: ['U1'] },
      { kind: 'NOT_PART_OF', topic: 'T1', otherTopic: null, units: [], name: null, certainty: 'EXPLICIT', basis: ['U1'] },
      { kind: 'BELONGS_TO', topic: null, otherTopic: null, units: ['U2'], name: null, certainty: 'EXPLICIT', basis: ['U2'] },
      { kind: 'DETACH', topic: 'T1', otherTopic: null, units: ['U2'], name: null, certainty: 'EXPLICIT', basis: ['U2'] },
      { ...sameAs, certainty: 'SURE' },
      { ...sameAs, basis: [] },
    ];
    for (const topicCorrection of malformed) {
      expect(rejected(valid(envelope({ topicCorrection: topicCorrection as never })))).toEqual(['CORRECTION_MALFORMED']);
    }
  });

  it('Stage 6A (INTEL-46): what the kind does not need is ignored, never a reason to lose what the person asked for', () => {
    const extra: [object, object][] = [
      [{ ...sameAs, units: ['U2'] }, { kind: 'SAME_AS', subjectCuIds: [] }],
      [{ ...sameAs, units: ['U99'] }, { kind: 'SAME_AS', subjectCuIds: [] }],
      [{ kind: 'NOT_A_TOPIC', topic: 'T1', otherTopic: 'T2', units: ['U1', 'U2'], name: null, certainty: 'EXPLICIT', basis: ['U1'] }, { kind: 'NOT_A_TOPIC', threadId: T_GARDEN, otherThreadId: null, subjectCuIds: [] }],
      [{ kind: 'NOT_A_TOPIC', topic: 'T1', otherTopic: 'T99', units: [], name: null, certainty: 'EXPLICIT', basis: ['U1'] }, { kind: 'NOT_A_TOPIC', threadId: T_GARDEN, otherThreadId: null }],
      [{ kind: 'SEPARATE', topic: 'T1', otherTopic: 'T2', units: ['U2'], name: null, certainty: 'EXPLICIT', basis: ['U2'] }, { kind: 'SEPARATE', otherThreadId: null, subjectCuIds: ['cu-u2'] }],
    ];
    for (const [topicCorrection, read] of extra) {
      const result = valid(envelope({ topicCorrection: topicCorrection as never }));
      expect(rejected(result)).toEqual([]);
      expect(result.topicCorrection).toMatchObject(read);
      expect(result.notes.map((n) => n.code)).toContain('CORRECTION_EXTRA_IGNORED');
    }
    expect(valid(envelope({ topicCorrection: sameAs as never })).notes.map((n) => n.code)).not.toContain('CORRECTION_EXTRA_IGNORED');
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

describe('ISR-01 Stage 3 natural correction - the request, the prompt and the schema (v4, v5)', () => {
  it('bumps the prompt version; the rule tells corrections from questions, doubt and disagreement', () => {
    // DECLARED RE-ANCHOR (ISR-01 Stage 3 contract §3.4 / §7 amendment 6, the creation-time duplicate guard): v6. Previous pin:
    // 'isr-01-interpretation-v5' (amendment 4, natural separation; v4 before it). The correction rule itself is unchanged.
    expect(INTERPRETATION_PROMPT_VERSION).toBe('isr-01-interpretation-v8');
    expect(INTERPRETATION_INSTRUCTIONS).toContain('topicCorrection is null unless');
    expect(INTERPRETATION_INSTRUCTIONS).toContain('is NOT a correction of their topics');
    expect(INTERPRETATION_INSTRUCTIONS).not.toMatch(/DETACH/u);
  });

  it('the schema keeps one fixed shape: both fields required and nullable', () => {
    const schema = INTERPRETATION_SCHEMA as { required: string[]; properties: Record<string, { anyOf: { type: string; required?: string[]; properties?: Record<string, { enum?: string[] }> }[] }> };
    expect(schema.required).toEqual(['units', 'subjects', 'topicUpdates', 'signals', 'topicCorrection', 'correctionAnswer']);
    expect(schema.properties.topicCorrection.anyOf[1]).toEqual({ type: 'null' });
    expect(schema.properties.topicCorrection.anyOf[0].properties?.kind.enum).toEqual(['SAME_AS', 'NOT_A_TOPIC', 'NOT_PART_OF', 'BELONGS_TO', 'CALL_IT', 'SEPARATE']);
    // DECLARED RE-ANCHOR (amendment 4): the answer may complete an open separation. Previous pin: ['answer', 'unit'].
    expect(schema.properties.correctionAnswer.anyOf[0].required).toEqual(['answer', 'unit', 'units', 'name']);
    expect(schema.properties.topicCorrection.anyOf[0].required).toEqual(['kind', 'topic', 'otherTopic', 'units', 'name', 'nameSource', 'certainty', 'basis']);
    expect(schema.properties.topicCorrection.anyOf[0].properties?.nameSource).toEqual({ anyOf: [{ type: 'string', enum: ['PERSON', 'ANDEEL'] }, { type: 'null' }] });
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

describe('ISR-01 Stage 3 amendment 4 - natural separation (GAP-B1): the v5 SEPARATE name and the answer\'s completion', () => {
  // U1 / U2: the person tells another matter (their own words); U4: the person says what to call it.
  const SEP: InterpretationRequest = {
    ...REQUEST,
    units: [
      { ref: 'U1', cuId: 'cu-u1', speaker: 'USER', text: 'وموضوع شغل أخويا الجديد ده حاجة تانية خالص', hearingDoubtful: false },
      { ref: 'U2', cuId: 'cu-u2', speaker: 'USER', text: 'أخويا اتنقل لشغل في إسكندرية', hearingDoubtful: false },
      { ref: 'U3', cuId: 'cu-a1', speaker: 'ASSISTANT', text: 'تمام، فهمت', hearingDoubtful: false },
    ],
  };
  const separate = (extra: Record<string, unknown>) => ({ kind: 'SEPARATE', topic: 'T1', otherTopic: null, units: ['U1', 'U2'], name: null, nameSource: null,
    certainty: 'EXPLICIT', basis: ['U1'], ...extra }) as never;
  const readings = (owner2 = 'STATED', functions1: UnitReadingProposal['functions'] = ['CORRECT']) =>
    [reading('U1', functions1), reading('U2', ['INFORM_REPORT'], owner2), reading('U3', ['ACKNOWLEDGE'])];
  const notes = (result: Valid): string[] => result.notes.filter((n) => n.proposal === 'CORRECTION').map((n) => n.code);

  it('ANDEEL\'s name grounded in the person\'s own units is kept, with its source', () => {
    const result = valid(envelope({ topicCorrection: separate({ name: 'شغل أخويا في إسكندرية', nameSource: 'ANDEEL' }) }, readings()), SEP);
    expect(result.topicCorrection).toMatchObject({ kind: 'SEPARATE', threadId: T_GARDEN, subjectCuIds: ['cu-u1', 'cu-u2'], name: 'شغل أخويا في إسكندرية', nameSource: 'ANDEEL' });
    expect(rejected(result)).toEqual([]);
  });

  it('the person\'s own name is PERSON only when it is in their words; otherwise it is recorded as ANDEEL\'s proposal', () => {
    const own = valid(envelope({ topicCorrection: separate({ name: 'شغل أخويا الجديد', nameSource: 'PERSON' }) }, readings()), SEP);
    expect(own.topicCorrection).toMatchObject({ name: 'شغل أخويا الجديد', nameSource: 'PERSON' });
    const claimed = valid(envelope({ topicCorrection: separate({ name: 'نقل أخويا', nameSource: 'PERSON' }) }, readings()), SEP);
    expect(claimed.topicCorrection).toMatchObject({ name: 'نقل أخويا', nameSource: 'ANDEEL' });
    expect(notes(claimed)).toEqual(['CORRECTION_NAME_SOURCE_FORCED_ANDEEL']);
    // A v4-shaped answer (no nameSource) is never the person's.
    const v4 = valid(envelope({ topicCorrection: separate({ name: 'شغل أخويا الجديد', nameSource: undefined }) }, readings()), SEP);
    expect(v4.topicCorrection).toMatchObject({ nameSource: 'ANDEEL' });
  });

  it('NEGATIVE: a name the person\'s units do not support costs the name, never the correction (it is then asked)', () => {
    // The units that form the other matter rest only on a wish / a hypothetical: nothing supports a name.
    const unowned = valid(envelope({ topicCorrection: separate({ units: ['U2'], name: 'شغل أخويا', nameSource: 'ANDEEL' }) }, readings('HYPOTHETICAL')), SEP);
    expect(unowned.topicCorrection).toMatchObject({ kind: 'SEPARATE', subjectCuIds: ['cu-u2'], name: null, nameSource: null });
    expect(rejected(unowned)).toEqual(['CORRECTION_NAME_UNGROUNDED']);
    // Heard doubtfully only.
    const doubtful: InterpretationRequest = { ...SEP, units: SEP.units.map((u) => (u.ref === 'U2' ? { ...u, hearingDoubtful: true } : u)) };
    expect(rejected(valid(envelope({ topicCorrection: separate({ units: ['U2'], name: 'شغل أخويا', nameSource: 'ANDEEL' }) }, readings()), doubtful))).toEqual(['CORRECTION_NAME_UNGROUNDED']);
    // No distinction: the source topic's own name.
    expect(rejected(valid(envelope({ topicCorrection: separate({ name: ' الجنينة ', nameSource: 'ANDEEL' }) }, readings()), SEP))).toEqual(['CORRECTION_NAME_UNGROUNDED']);
    // The units are not clear: no name is held, whoever gave it (the question asks which part).
    const unclear = valid(envelope({ topicCorrection: separate({ units: [], name: 'شغل أخويا الجديد', nameSource: 'PERSON' }) }, readings()), SEP);
    expect(unclear.topicCorrection).toMatchObject({ kind: 'SEPARATE', subjectCuIds: [], name: null, nameSource: null });
    expect(rejected(unclear)).toEqual(['CORRECTION_NAME_UNGROUNDED']);
  });

  it('NEGATIVE: a sensitive name the person did not state is refused (the correction stays, unnamed)', () => {
    const result = valid(envelope({ topicCorrection: separate({ name: 'اكتئاب أخويا', nameSource: 'ANDEEL' }) }, readings()), SEP);
    expect(result.topicCorrection).toMatchObject({ kind: 'SEPARATE', name: null, nameSource: null });
    expect(rejected(result)).toEqual(['CORRECTION_NAME_UNUSABLE']);
  });

  it('NEGATIVE: units not the person\'s are still refused with the whole correction (no distinction rests on ANDEEL\'s words)', () => {
    expect(rejected(valid(envelope({ topicCorrection: separate({ units: ['U3'], name: 'x', nameSource: 'ANDEEL' }) }, readings()), SEP))).toEqual(['CORRECTION_NOT_THE_PERSONS']);
  });

  describe('the answer to an open separation', () => {
    const ANSWER: InterpretationRequest = {
      ...REQUEST,
      units: [{ ref: 'U1', cuId: 'cu-u1', speaker: 'USER', text: 'أيوه، سميه شغل أخويا', hearingDoubtful: false }],
      episode: [{ ref: 'P1', cuId: 'cu-p1', speaker: 'USER', text: 'أخويا اتنقل لشغل في إسكندرية', strandRef: null, understood: true },
        { ref: 'P2', cuId: 'cu-p2', speaker: 'ASSISTANT', text: 'أنهي حتة؟', strandRef: null, understood: true }],
    };
    const pending = (asks?: ('UNITS' | 'NAME')[]): InterpretationRequest => ({ ...ANSWER, pendingCorrection: { pendingId: PENDING, kind: 'SEPARATE', topicRefs: ['T1'], ...(asks ? { asks } : {}) } });
    const answer = (extra: Record<string, unknown>) => envelope({ correctionAnswer: { answer: 'CONFIRMS', unit: 'U1', units: [], name: null, ...extra } as never }, [reading('U1', ['AGREE'])]);

    it('a bare yes carries no completion', () => {
      expect(valid(answer({}), pending(['NAME'])).correctionAnswer).toEqual({ pendingId: PENDING, answer: 'CONFIRMS', cuId: 'cu-u1' });
    });

    it('the person\'s own name in the answer is its completion (it replaces ANDEEL\'s), only when it is their words', () => {
      expect(valid(answer({ name: 'شغل أخويا' }), pending()).correctionAnswer).toEqual({ pendingId: PENDING, answer: 'CONFIRMS', cuId: 'cu-u1', completion: { name: 'شغل أخويا' } });
      const invented = valid(answer({ name: 'انتقال الأخ' }), pending(['NAME']));
      expect(invented.correctionAnswer).toEqual({ pendingId: PENDING, answer: 'CONFIRMS', cuId: 'cu-u1' });
      expect(rejected(invented)).toEqual(['CORRECTION_NAME_UNGROUNDED']);
    });

    it('the units, only when the question asked them, and only the person\'s own', () => {
      expect(valid(answer({ units: ['P1'] }), pending(['UNITS', 'NAME'])).correctionAnswer?.completion).toEqual({ subjectCuIds: ['cu-p1'] });
      expect(valid(answer({ units: ['P1'] }), pending(['NAME'])).correctionAnswer?.completion).toBeUndefined();
      const andeel = valid(answer({ units: ['P2'] }), pending(['UNITS', 'NAME']));
      expect(andeel.correctionAnswer?.completion).toBeUndefined();
      expect(rejected(andeel)).toEqual(['CORRECTION_COMPLETION_DROPPED']);
    });

    it('a decline, or another kind of question, never completes anything', () => {
      expect(valid(envelope({ correctionAnswer: { answer: 'DECLINES', unit: 'U1', units: ['P1'], name: 'شغل أخويا' } as never }, [reading('U1', ['DISAGREE_CHALLENGE'])]), pending(['UNITS', 'NAME'])).correctionAnswer)
        .toEqual({ pendingId: PENDING, answer: 'DECLINES', cuId: 'cu-u1' });
      const merge: InterpretationRequest = { ...ANSWER, pendingCorrection: { pendingId: PENDING, kind: 'SAME_AS', topicRefs: ['T1', 'T2'] } };
      expect(valid(answer({ name: 'شغل أخويا' }), merge).correctionAnswer).toEqual({ pendingId: PENDING, answer: 'CONFIRMS', cuId: 'cu-u1' });
    });
  });

  it('the prompt states the separation rule; the envelope shows what an open separation asks', () => {
    expect(INTERPRETATION_INSTRUCTIONS).toContain('nameSource says whose it is: PERSON when the person themself says what to call it');
    expect(INTERPRETATION_INSTRUCTIONS).toContain('Never guess either.');
    const data = interpretationData({ ...REQUEST, pendingCorrection: { pendingId: PENDING, kind: 'SEPARATE', topicRefs: ['T1'], asks: ['UNITS', 'NAME'] } });
    expect(data).toContain('"pendingCorrection":{"kind":"SEPARATE","topics":["T1"],"asks":["UNITS","NAME"]}');
    expect(interpretationData({ ...REQUEST, pendingCorrection: { pendingId: PENDING, kind: 'SEPARATE', topicRefs: ['T1'], asks: [] } }))
      .toContain('"pendingCorrection":{"kind":"SEPARATE","topics":["T1"]}');
  });
});
