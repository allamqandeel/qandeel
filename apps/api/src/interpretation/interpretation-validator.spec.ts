import { mapFocusAnchor } from '../conversational-focus/focus-anchor-mapper';
import type {
  InterpretationProposal,
  InterpretationRequest,
  SubjectReadingProposal,
  UnitReadingProposal,
} from './interpretation.types';
import { INTERPRETATION_REJECTION_CODES, validateInterpretation, type ValidatedInterpretation } from './interpretation-validator';

// Every sentence here is synthetic.

const T_GARDEN = 'aaaaaaaa-aaaa-5aaa-8aaa-aaaaaaaaaaa1';
const T_MOVE = 'aaaaaaaa-aaaa-5aaa-8aaa-aaaaaaaaaaa2';
const F_OPEN = 'bbbbbbbb-bbbb-5bbb-8bbb-bbbbbbbbbbb1';
const F_BOUND = 'bbbbbbbb-bbbb-5bbb-8bbb-bbbbbbbbbbb2';

const REQUEST: InterpretationRequest = {
  schemaVersion: 1,
  units: [
    { ref: 'U1', cuId: 'cu-u1', speaker: 'USER', text: 'عايز أتكلم عن ورشة النجارة اللي بفكر أفتحها', hearingDoubtful: false },
    { ref: 'U2', cuId: 'cu-u2', speaker: 'USER', text: 'وكمان موضوع الجنينة لسه شاغلني', hearingDoubtful: false },
    { ref: 'U3', cuId: 'cu-a1', speaker: 'ASSISTANT', text: 'ممكن تبدأ الورشة بمعرض صغير للأثاث', hearingDoubtful: false },
  ],
  episode: [
    { ref: 'P1', cuId: 'cu-p1', speaker: 'USER', text: 'امبارح كنت تعبان من الشغل', strandRef: 'S1', understood: true },
    { ref: 'P2', cuId: 'cu-p2', speaker: 'ASSISTANT', text: 'يمكن محتاج أجازة قصيرة', strandRef: null, understood: true },
  ],
  strands: [
    { ref: 'S1', focusCandidateId: F_OPEN, surfaces: ['الشغل'], topicRef: null },
    { ref: 'S2', focusCandidateId: F_BOUND, surfaces: ['النقل'], topicRef: 'T2' },
  ],
  topics: [
    { ref: 'T1', threadId: T_GARDEN, name: 'جنينة البيت', gist: null, surfaces: ['الجنينة'], lastAliveAt: null, inThisConversation: false, foundBy: ['WORDS'] },
    { ref: 'T2', threadId: T_MOVE, name: 'النقل لشقة جديدة', gist: null, surfaces: ['النقل'], lastAliveAt: null, inThisConversation: true, foundBy: ['CONVERSATION'] },
  ],
  liveSubjects: [],
};

const unit = (ref: string, subject: Partial<UnitReadingProposal['subject']> = {}, rest: Partial<UnitReadingProposal> = {}): UnitReadingProposal => ({
  unit: ref,
  functions: ['INFORM_REPORT'],
  position: 'UNMARKED',
  replyTo: null,
  subject: { kind: 'NONE', ref: null, reason: 'INCIDENTAL_OR_SUBORDINATE', quote: null, owner: 'STATED', ...subject },
  ...rest,
});
const subject = (ref: string, rest: Partial<SubjectReadingProposal> = {}): SubjectReadingProposal => ({
  ref, sameAs: null, unsureBetween: [], isTopic: false, path: null, evidence: [], selectionQuote: null, name: null, gist: null, related: [], ...rest,
});

const WORKSHOP = unit('U1', { kind: 'NEW', ref: 'N1', reason: 'DIRECT_SUBJECT', quote: 'ورشه النجاره' });
const GARDEN = unit('U2', { kind: 'TOPIC', ref: 'T1', reason: 'DIRECT_SUBJECT', quote: 'موضوع الجنينة' });
const SUGGESTION = unit('U3', { kind: 'NEW', ref: 'N1', reason: 'SUBSTANTIVE_ELABORATION', quote: 'الورشة', owner: 'STATED' }, { position: 'RESPONSIVE', replyTo: 'U1' });
const WORKSHOP_TOPIC = subject('N1', {
  isTopic: true, path: 'TE-01', evidence: ['U1'], selectionQuote: 'عايز اتكلم عن ورشة النجارة', name: 'ورشة النجارة', gist: 'ورشة نجارة بيفكر يفتحها.',
  related: [{ topic: 'T1', relation: 'RELATED' }],
});
const GOOD: InterpretationProposal = {
  units: [WORKSHOP, GARDEN, SUGGESTION],
  subjects: [WORKSHOP_TOPIC],
  topicUpdates: [],
  signals: [{ kind: 'SUBJECT_CLEAR', unit: 'U1', subject: 'N1' }],
};

type Valid = Extract<ValidatedInterpretation, { outcome: 'VALID' }>;
function valid(proposal: unknown, request: InterpretationRequest = REQUEST): Valid {
  const result = validateInterpretation(proposal as InterpretationProposal, request);
  if (result.outcome !== 'VALID') throw new Error('expected a VALID interpretation');
  return result;
}
const codes = (result: Valid): string[] => result.rejections.map((rejection) => `${rejection.proposal}:${rejection.ref}:${rejection.code}`);

describe('validateInterpretation', () => {
  it('rejects only an envelope that carries no units array', () => {
    expect(validateInterpretation(null as unknown as InterpretationProposal, REQUEST)).toEqual({ outcome: 'REJECTED', reason: 'INVALID_PROVIDER_PAYLOAD' });
    expect(validateInterpretation([] as unknown as InterpretationProposal, REQUEST)).toEqual({ outcome: 'REJECTED', reason: 'INVALID_PROVIDER_PAYLOAD' });
    expect(validateInterpretation({ subjects: [] } as unknown as InterpretationProposal, REQUEST)).toEqual({ outcome: 'REJECTED', reason: 'INVALID_PROVIDER_PAYLOAD' });
  });

  it('accepts a whole interpretation and resolves every ref to a server identity', () => {
    const result = valid(GOOD);
    expect(result.rejections).toEqual([]);
    expect(result.proposalsTotal).toBe(5);
    expect(result.units.map((reading) => [reading.unitRef, reading.cuId, reading.subject])).toEqual([
      ['U1', 'cu-u1', { kind: 'NEW', subjectRef: 'N1' }],
      ['U2', 'cu-u2', { kind: 'TOPIC', threadId: T_GARDEN }],
      ['U3', 'cu-a1', { kind: 'NEW', subjectRef: 'N1' }],
    ]);
    expect(result.units[2].replyToCuId).toBe('cu-u1');
    expect(result.subjects).toEqual([{
      ref: 'N1', strandFocusCandidateId: null, sameAsThreadId: null, continuesFocusCandidateId: null, continuesEarlier: null, unsureBetweenThreadIds: [], establish: true, path: 'TE-01',
      evidenceCuIds: ['cu-u1'],
      selectionAnchor: { cuId: 'cu-u1', anchor: { text: 'عايز أتكلم عن ورشة النجارة', occurrence: 1 } },
      name: 'ورشة النجارة', gist: 'ورشة نجارة بيفكر يفتحها.',
      related: [{ threadId: T_GARDEN, relation: 'RELATED' }],
      evidenceRefs: [{ cuId: 'cu-u1', speaker: 'USER', owner: 'STATED' }, { cuId: 'cu-a1', speaker: 'ASSISTANT', owner: 'PROPOSED' }],
    }]);
    expect(result.signals).toEqual([{ kind: 'SUBJECT_CLEAR', cuId: 'cu-u1', subject: { kind: 'NEW', subjectRef: 'N1' } }]);
  });

  describe('grounding (CA-06)', () => {
    it('stores the committed text at the located span, never the model\'s spelling', () => {
      const [first, second] = valid(GOOD).units;
      expect(first.anchorHow).toBe('NORMALISED');
      expect(first.anchor).toEqual({ text: 'ورشة النجارة', occurrence: 1 });
      expect(mapFocusAnchor(REQUEST.units[0].text, first.anchor).outcome).toBe('MAPPED');
      expect(second.anchorHow).toBe('EXACT');
    });

    it('cites the unit as a whole when there is no quote, or when the quote is not in the unit (noted, not rejected)', () => {
      const result = valid({ ...GOOD, units: [unit('U1', { kind: 'NEW', ref: 'N1', reason: 'DIRECT_SUBJECT', quote: 'مشروع الأثاث الخشبي' }), unit('U2', { kind: 'TOPIC', ref: 'T1', reason: 'DIRECT_SUBJECT' }), SUGGESTION] });
      expect(result.units[0].anchorHow).toBe('WHOLE_UNIT');
      expect(result.units[0].anchor).toEqual({ text: REQUEST.units[0].text, occurrence: 1 });
      expect(result.units[1].anchorHow).toBe('WHOLE_UNIT');
      expect(result.notes).toContainEqual({ proposal: 'UNIT', ref: 'U1', code: 'QUOTE_NOT_LOCATED' });
      expect(result.rejections.filter((rejection) => rejection.proposal === 'UNIT')).toEqual([]);
    });

    it('never locates a quote in a DIFFERENT unit', () => {
      const result = valid({ ...GOOD, units: [WORKSHOP, unit('U2', { kind: 'TOPIC', ref: 'T1', reason: 'DIRECT_SUBJECT', quote: 'ورشة النجارة' }), SUGGESTION] });
      expect(result.units[1].anchorHow).toBe('WHOLE_UNIT');
    });

    it('bounds a name and a gist and keeps them on one line; an unusable one costs only itself', () => {
      const result = valid({ ...GOOD, subjects: [{ ...WORKSHOP_TOPIC, name: 'ن'.repeat(61), gist: '  ورشة نجارة\nبيفكر يفتحها.  ' }] });
      expect(result.subjects[0].name).toBeNull();
      expect(result.subjects[0].gist).toBe('ورشة نجارة بيفكر يفتحها.');
      expect(result.subjects[0].establish).toBe(true);
      expect(codes(result)).toEqual(['SUBJECT:N1:NAME_UNUSABLE']);
      const long = valid({ ...GOOD, subjects: [{ ...WORKSHOP_TOPIC, gist: 'ج'.repeat(401) }] });
      expect(long.subjects[0].gist).toBeNull();
      expect(codes(long)).toEqual(['SUBJECT:N1:GIST_UNUSABLE']);
    });

    it('drops a name that names a sensitive matter the person did not state (B-4)', () => {
      const result = valid({ ...GOOD, subjects: [{ ...WORKSHOP_TOPIC, name: 'ورشة النجارة والاكتئاب' }] });
      expect(result.subjects[0].name).toBeNull();
      expect(codes(result)).toEqual(['SUBJECT:N1:NAME_SENSITIVE_NOT_STATED']);
    });
  });

  describe('proposal-level rejection (CA-07)', () => {
    it('one unusable subject leaves its neighbours and every unit reading valid', () => {
      const second = unit('U2', { kind: 'NEW', ref: 'N2', reason: 'DIRECT_SUBJECT', quote: 'موضوع الجنينة' });
      const result = valid({
        ...GOOD,
        units: [WORKSHOP, second, SUGGESTION],
        subjects: [WORKSHOP_TOPIC, subject('N2', { sameAs: 'T9' }), subject('N3', { isTopic: true, path: 'TE-02', evidence: ['U1'] })],
      });
      expect(result.subjects.map((entry) => entry.ref)).toEqual(['N1']);
      expect(result.subjects[0].establish).toBe(true);
      expect(result.units.map((reading) => reading.subject.kind)).toEqual(['NEW', 'NEW', 'NEW']);
      expect(codes(result)).toEqual(['SUBJECT:N2:SUBJECT_SAME_AS_UNKNOWN', 'SUBJECT:N3:SUBJECT_NOT_POINTED_AT']);
    });

    it('one unusable unit reading costs that unit only: it is kept as uncertain', () => {
      const result = valid({ ...GOOD, units: [WORKSHOP, { ...GARDEN, functions: ['GOSSIP'] }, SUGGESTION] });
      expect(result.units[1]).toEqual({
        unitRef: 'U2', cuId: 'cu-u2', functions: ['FUNCTION_UNRESOLVED'], position: 'UNMARKED', replyToCuId: null, subject: { kind: 'NONE' },
        reason: 'UNRESOLVED_ATTENTION', anchor: { text: REQUEST.units[1].text, occurrence: 1 }, anchorHow: 'WHOLE_UNIT', owner: 'INFERRED',
      });
      expect(result.units[0].subject).toEqual({ kind: 'NEW', subjectRef: 'N1' });
      expect(result.subjects).toHaveLength(1);
      expect(codes(result)).toEqual(['UNIT:U2:UNIT_VOCABULARY', 'UNIT:U2:UNIT_NOT_READ']);
    });

    it('refuses unknown refs, wrong ref kinds, duplicates and vocabulary outside the frozen sets, each on its own', () => {
      const result = valid({
        units: [
          WORKSHOP,
          { ...WORKSHOP },
          unit('U9'),
          unit('U2', { kind: 'STRAND', ref: 'T1', reason: 'DIRECT_SUBJECT' }),
          unit('U3', { kind: 'NEW', ref: 'cu-u1', reason: 'DIRECT_SUBJECT' }),
          'not a reading',
        ],
        subjects: [WORKSHOP_TOPIC, { ...WORKSHOP_TOPIC }, subject('S2', { sameAs: 'T1' }), subject('X1'), subject('N1', { isTopic: 'yes' as unknown as boolean })],
        topicUpdates: [{ topic: 'T7', name: 'اسم', gist: null, evidence: ['U1'] }],
        signals: [{ kind: 'SUBJECT_CLEAR', unit: 'U8', subject: null }, { kind: 'LOUD', unit: 'U1', subject: null }, { kind: 'STATED_FACT', unit: 'U1', subject: 'N7' }],
      });
      expect(codes(result)).toEqual([
        'UNIT:U1:UNIT_DUPLICATE', 'UNIT:U9:UNIT_UNKNOWN', 'UNIT:U2:UNIT_SUBJECT_UNKNOWN', 'UNIT:U3:UNIT_SUBJECT_UNKNOWN', 'UNIT:?:UNIT_MALFORMED',
        'UNIT:U2:UNIT_NOT_READ', 'UNIT:U3:UNIT_NOT_READ',
        'SUBJECT:N1:SUBJECT_DUPLICATE', 'SUBJECT:S2:SUBJECT_REF_UNKNOWN', 'SUBJECT:X1:SUBJECT_REF_UNKNOWN', 'SUBJECT:N1:SUBJECT_MALFORMED',
        'TOPIC_UPDATE:T7:TOPIC_UPDATE_UNKNOWN_TOPIC',
        'SIGNAL:U8:SIGNAL_DROPPED', 'SIGNAL:U1:SIGNAL_DROPPED', 'SIGNAL:U1:SIGNAL_DROPPED',
      ]);
      expect(result.subjects.map((entry) => entry.ref)).toEqual(['N1']);
      expect(result.signals).toEqual([]);
      for (const rejection of result.rejections) expect(INTERPRETATION_REJECTION_CODES).toContain(rejection.code);
    });

    it('refuses a topic with no path, with no evidence, with evidence outside the item and the episode, or a TE-01 with no locatable selection', () => {
      const attempt = (rest: Partial<SubjectReadingProposal>) => codes(valid({ ...GOOD, subjects: [subject('N1', { isTopic: true, path: 'TE-02', evidence: ['U1'], ...rest })] }));
      expect(attempt({ path: null })).toEqual(['SUBJECT:N1:SUBJECT_TOPIC_WITHOUT_PATH']);
      expect(attempt({ evidence: [] })).toEqual(['SUBJECT:N1:SUBJECT_TOPIC_WITHOUT_EVIDENCE']);
      expect(attempt({ evidence: ['U1', 'P9'] })).toEqual(['SUBJECT:N1:SUBJECT_EVIDENCE_UNKNOWN']);
      expect(attempt({ path: 'TE-01', selectionQuote: 'عايز أفتح مطعم' })).toEqual(['SUBJECT:N1:SUBJECT_SELECTION_NOT_LOCATED']);
      expect(attempt({ path: 'TE-01', selectionQuote: null })).toEqual(['SUBJECT:N1:SUBJECT_SELECTION_NOT_LOCATED']);
      // A selection in QANDEEL's unit is not the person's selection.
      expect(attempt({ path: 'TE-01', evidence: ['U3'], selectionQuote: 'تبدأ الورشة' })).toEqual(['SUBJECT:N1:SUBJECT_SELECTION_NOT_LOCATED']);
      expect(attempt({})).toEqual([]);
    });

    it('sameAs wins over isTopic (noted), and a doubted identity is not established', () => {
      const same = valid({ ...GOOD, subjects: [{ ...WORKSHOP_TOPIC, sameAs: 'T1', related: [] }] });
      expect(same.subjects[0]).toMatchObject({ sameAsThreadId: T_GARDEN, establish: false, path: null, selectionAnchor: null });
      expect(same.notes).toContainEqual({ proposal: 'SUBJECT', ref: 'N1', code: 'SAME_AS_WINS' });
      expect(same.rejections).toEqual([]);
      const unsure = valid({ ...GOOD, subjects: [{ ...WORKSHOP_TOPIC, unsureBetween: ['T1', 'T2', 'T1'] }] });
      expect(unsure.subjects[0]).toMatchObject({ establish: false, unsureBetweenThreadIds: [T_GARDEN, T_MOVE] });
    });

    it('drops a reply pointer that cannot be carried without losing the reading', () => {
      const result = valid({ ...GOOD, units: [unit('U1', WORKSHOP.subject, { position: 'RESPONSIVE', replyTo: 'U2' }), unit('U2', GARDEN.subject, { position: 'INITIATING', replyTo: 'U1' }), unit('U3', SUGGESTION.subject, { position: 'FOLLOW_UP', replyTo: 'P1' })] });
      expect(result.units.map((reading) => reading.replyToCuId)).toEqual([null, null, 'cu-p1']);
      expect(result.notes.filter((entry) => entry.code === 'REPLY_TO_DROPPED').map((entry) => entry.ref)).toEqual(['U1', 'U2']);
      expect(result.rejections).toEqual([]);
    });
  });

  describe('evidence ownership (CA-06, Rule G-0, FIX-02)', () => {
    it('forces QANDEEL\'s unit to PROPOSED unless it is INFERRED: CONFIRMED is the person\'s own act', () => {
      const owners = (owner: string) => valid({ ...GOOD, units: [WORKSHOP, GARDEN, unit('U3', { ...SUGGESTION.subject, owner: owner as 'STATED' })] }).units[2].owner;
      expect(owners('CONFIRMED')).toBe('PROPOSED');
      expect(owners('STATED')).toBe('PROPOSED');
      expect(owners('HYPOTHETICAL')).toBe('PROPOSED');
      expect(owners('INFERRED')).toBe('INFERRED');
      expect(valid({ ...GOOD, units: [unit('U1', { ...WORKSHOP.subject, owner: 'CONFIRMED' }), GARDEN, SUGGESTION] }).units[0].owner).toBe('CONFIRMED');
    });

    it('refuses a subject that rests on QANDEEL\'s units only; its units keep their readings', () => {
      const result = valid({
        units: [unit('U1'), unit('U2'), SUGGESTION],
        subjects: [subject('N1', { isTopic: true, path: 'TE-02', evidence: ['U3', 'P2'], name: 'معرض الأثاث' })],
        topicUpdates: [],
        signals: [],
      });
      expect(result.subjects).toEqual([]);
      expect(result.units[2].subject).toEqual({ kind: 'NEW', subjectRef: 'N1' });
      expect(codes(result)).toEqual(['SUBJECT:N1:SUBJECT_RESTS_ON_QANDEEL_ONLY']);
    });

    it.each(['PROPOSED', 'HYPOTHETICAL', 'INFERRED'] as const)('refuses a subject whose only person evidence is %s', (owner) => {
      const result = valid({ ...GOOD, units: [unit('U1', { ...WORKSHOP.subject, owner }), GARDEN, SUGGESTION] });
      expect(result.subjects).toEqual([]);
      expect(codes(result)).toEqual(['SUBJECT:N1:SUBJECT_RESTS_ON_UNOWNED_EVIDENCE']);
    });

    it.each(['STATED', 'IMPLIED', 'CONFIRMED', 'DENIED', 'REPORTED'] as const)('accepts a subject the person owns as %s', (owner) => {
      const result = valid({ ...GOOD, units: [unit('U1', { ...WORKSHOP.subject, owner }), GARDEN, SUGGESTION] });
      expect(result.subjects).toHaveLength(1);
      expect(result.rejections).toEqual([]);
    });

    it('refuses binding to a known topic (sameAs) on unowned evidence too', () => {
      const result = valid({
        ...GOOD,
        units: [unit('U1', { ...WORKSHOP.subject, owner: 'HYPOTHETICAL' }), GARDEN, SUGGESTION],
        subjects: [subject('N1', { sameAs: 'T1' })],
      });
      expect(result.subjects).toEqual([]);
      expect(codes(result)).toEqual(['SUBJECT:N1:SUBJECT_RESTS_ON_UNOWNED_EVIDENCE']);
    });

    it('silence is not confirmation: QANDEEL\'s proposal followed by a unit that does not take it up establishes nothing', () => {
      const request: InterpretationRequest = {
        ...REQUEST,
        units: [
          { ref: 'U1', cuId: 'cu-a0', speaker: 'ASSISTANT', text: 'شكلك مهتم تفتح معرض للأثاث', hearingDoubtful: false },
          { ref: 'U2', cuId: 'cu-u9', speaker: 'USER', text: 'المهم، الجو النهارده حر قوي', hearingDoubtful: false },
        ],
        episode: [],
      };
      const result = valid({
        units: [
          unit('U1', { kind: 'NEW', ref: 'N1', reason: 'DIRECT_SUBJECT', quote: 'معرض للأثاث', owner: 'CONFIRMED' }),
          unit('U2', { kind: 'NONE', ref: null, reason: 'INCIDENTAL_OR_SUBORDINATE', owner: 'STATED' }, { position: 'RESPONSIVE', replyTo: 'U1' }),
        ],
        subjects: [subject('N1', { isTopic: true, path: 'TE-02', evidence: ['U1', 'U2'], name: 'معرض الأثاث' })],
        topicUpdates: [],
        signals: [],
      }, request);
      // The model cited the person's next sentence, but its own reading says that sentence is about nothing of the kind:
      // it is not evidence of the subject, QANDEEL's unit stays PROPOSED, and nothing is established.
      expect(result.units[0].owner).toBe('PROPOSED');
      expect(result.subjects).toEqual([]);
      expect(codes(result)).toEqual(['SUBJECT:N1:SUBJECT_RESTS_ON_QANDEEL_ONLY']);
      expect(result.notes).toContainEqual({ proposal: 'SUBJECT', ref: 'N1', code: 'EVIDENCE_NOT_ABOUT_SUBJECT' });
      // The person taking the subject up themselves is what changes it.
      const taken = valid({
        units: [
          unit('U1', { kind: 'NEW', ref: 'N1', reason: 'DIRECT_SUBJECT', quote: 'معرض للأثاث', owner: 'CONFIRMED' }),
          unit('U2', { kind: 'NEW', ref: 'N1', reason: 'DIRECT_SUBJECT', owner: 'CONFIRMED' }, { position: 'RESPONSIVE', replyTo: 'U1' }),
        ],
        subjects: [subject('N1', { isTopic: true, path: 'TE-02', evidence: ['U1', 'U2'], name: 'معرض الأثاث' })],
        topicUpdates: [],
        signals: [],
      }, request);
      expect(taken.subjects[0]).toMatchObject({ establish: true, evidenceRefs: [{ cuId: 'cu-a0', speaker: 'ASSISTANT', owner: 'PROPOSED' }, { cuId: 'cu-u9', speaker: 'USER', owner: 'CONFIRMED' }] });
      // Without any unit of the person among the evidence, the proposal is refused outright.
      const alone = valid({
        units: [unit('U1', { kind: 'NEW', ref: 'N1', reason: 'DIRECT_SUBJECT', quote: 'معرض للأثاث', owner: 'CONFIRMED' }), unit('U2')],
        subjects: [subject('N1', { isTopic: true, path: 'TE-02', evidence: ['U1'], name: 'معرض الأثاث' })],
        topicUpdates: [],
        signals: [],
      }, request);
      expect(alone.subjects).toEqual([]);
      expect(codes(alone)).toEqual(['SUBJECT:N1:SUBJECT_RESTS_ON_QANDEEL_ONLY']);
    });

    it('doubtful hearing may say where talk belongs, but establishes and states nothing', () => {
      const request: InterpretationRequest = { ...REQUEST, units: [{ ...REQUEST.units[0], hearingDoubtful: true }, REQUEST.units[1], REQUEST.units[2]] };
      const established = valid({ ...GOOD, subjects: [{ ...WORKSHOP_TOPIC }] }, request);
      expect(established.subjects[0]).toMatchObject({ establish: false, path: null, selectionAnchor: null, name: null, gist: null, related: [] });
      expect(codes(established)).toEqual(['SUBJECT:N1:SUBJECT_RESTS_ON_UNCERTAIN_HEARING']);
      const returned = valid({ ...GOOD, subjects: [subject('N1', { sameAs: 'T1' })] }, request);
      expect(returned.subjects[0].sameAsThreadId).toBe(T_GARDEN);
      expect(returned.rejections).toEqual([]);
    });

    it('reads the episode\'s owners: an understood unit of the person supports, QANDEEL\'s and a not-yet-understood one do not', () => {
      const strand = (evidence: string[], request: InterpretationRequest = REQUEST) => valid({
        units: [unit('U1'), unit('U2'), unit('U3')],
        subjects: [subject('S1', { sameAs: 'T1', evidence })],
        topicUpdates: [],
        signals: [],
      }, request);
      expect(strand(['P1']).subjects[0]).toMatchObject({ strandFocusCandidateId: F_OPEN, sameAsThreadId: T_GARDEN, evidenceRefs: [{ cuId: 'cu-p1', speaker: 'USER', owner: 'STATED' }] });
      expect(codes(strand(['P2']))).toEqual(['SUBJECT:S1:SUBJECT_RESTS_ON_QANDEEL_ONLY']);
      const owed: InterpretationRequest = { ...REQUEST, episode: [{ ...REQUEST.episode[0], understood: false }, REQUEST.episode[1]] };
      expect(codes(strand(['P1'], owed))).toEqual(['SUBJECT:S1:SUBJECT_RESTS_ON_UNOWNED_EVIDENCE']);
      const recorded: InterpretationRequest = { ...REQUEST, episode: [{ ...REQUEST.episode[0], owner: 'HYPOTHETICAL' }, REQUEST.episode[1]] };
      expect(codes(strand(['P1'], recorded))).toEqual(['SUBJECT:S1:SUBJECT_RESTS_ON_UNOWNED_EVIDENCE']);
    });

    it('holds a topic update to the same rule', () => {
      const update = (evidence: string[], rest: object = {}) => valid({ ...GOOD, topicUpdates: [{ topic: 'T1', name: 'جنينة السطح', gist: null, evidence, ...rest }] });
      expect(update(['U2']).topicUpdates).toEqual([{ threadId: T_GARDEN, name: 'جنينة السطح', gist: null, evidenceRefs: [{ cuId: 'cu-u2', speaker: 'USER', owner: 'STATED' }] }]);
      expect(codes(update(['P2']))).toEqual(['TOPIC_UPDATE:T1:SUBJECT_RESTS_ON_QANDEEL_ONLY']);
      expect(codes(update([]))).toEqual(['TOPIC_UPDATE:T1:TOPIC_UPDATE_WITHOUT_EVIDENCE']);
      // A unit the interpretation reads as about ANOTHER subject is not evidence about this topic.
      expect(codes(update(['U1']))).toEqual(['TOPIC_UPDATE:T1:TOPIC_UPDATE_WITHOUT_EVIDENCE']);
      expect(codes(update(['U2'], { name: null }))).toEqual(['TOPIC_UPDATE:T1:TOPIC_UPDATE_EMPTY']);
      expect(update(['U3']).subjects).toHaveLength(1);
    });
  });

  it('keeps signals about known subjects and drops the rest one by one', () => {
    const result = valid({
      ...GOOD,
      signals: [
        { kind: 'SUBJECT_CLEAR', unit: 'U1', subject: 'N1' }, { kind: 'SUBJECT_CLEAR', unit: 'U1', subject: 'N1' },
        { kind: 'TOPIC_MOVED', unit: 'U2', subject: 'T1' }, { kind: 'STRAND_RESOLVED', unit: 'U2', subject: 'S1' },
        { kind: 'STATED_FACT', unit: 'U2', subject: null }, { kind: 'STATED_FACT', unit: 'U2', subject: 'T5' },
      ],
    });
    expect(result.signals).toEqual([
      { kind: 'SUBJECT_CLEAR', cuId: 'cu-u1', subject: { kind: 'NEW', subjectRef: 'N1' } },
      { kind: 'TOPIC_MOVED', cuId: 'cu-u2', subject: { kind: 'TOPIC', threadId: T_GARDEN } },
      { kind: 'STRAND_RESOLVED', cuId: 'cu-u2', subject: { kind: 'STRAND', focusCandidateId: F_OPEN } },
      { kind: 'STATED_FACT', cuId: 'cu-u2', subject: null },
    ]);
    expect(codes(result)).toEqual(['SIGNAL:U2:SIGNAL_DROPPED']);
  });

  it('resolves a strand reading to its focus and to the topic it is already bound to', () => {
    const result = valid({ ...GOOD, units: [unit('U1', { kind: 'STRAND', ref: 'S2', reason: 'DIRECT_SUBJECT' }), unit('U2', { kind: 'STRAND', ref: 'S1', reason: 'DIRECT_SUBJECT' }), unit('U3')], subjects: [], signals: [] });
    expect(result.units[0].subject).toEqual({ kind: 'STRAND', focusCandidateId: F_BOUND, topicThreadId: T_MOVE });
    expect(result.units[1].subject).toEqual({ kind: 'STRAND', focusCandidateId: F_OPEN, topicThreadId: null });
  });
});

describe('validateInterpretation: the same matter as an open strand or an earlier open matter (Stage 2 semantic completion)', () => {
  const EARLIER: InterpretationRequest = { ...REQUEST, earlier: [
    { ref: 'E1', kind: 'OPEN_MATTER', itemId: 'item-1', text: 'بيفكر يفتح ورشة نجارة.', at: null, strandRef: null, unitIds: ['cu-old-1', 'cu-old-2'] },
    { ref: 'E2', kind: 'OPEN_MATTER', itemId: 'item-2', text: 'تعبان من الشغل.', at: null, strandRef: 'S1', unitIds: ['cu-p1'] },
    { ref: 'E3', kind: 'MEMORY', itemId: 'memory-1', text: 'بيحب النجارة.', at: null, strandRef: null, unitIds: [] },
  ] };
  const one = (continues: string | null, request: InterpretationRequest = EARLIER) =>
    valid({ ...GOOD, subjects: [{ ...WORKSHOP_TOPIC, continues }] }, request);

  it('an open strand of this conversation: by its S#, or by the open matter that names it', () => {
    for (const ref of ['S1', 'E2']) {
      const result = one(ref);
      expect(result.subjects[0]).toMatchObject({ continuesFocusCandidateId: F_OPEN, continuesEarlier: null, sameAsThreadId: null });
    }
  });

  it('an open matter of an earlier conversation carries its units', () => {
    expect(one('E1').subjects[0]).toMatchObject({ continuesFocusCandidateId: null, continuesEarlier: { itemId: 'item-1', unitIds: ['cu-old-1', 'cu-old-2'] } });
  });

  it('a strand that already is a topic makes the subject that topic; a Memory, an unknown ref and nothing at all continue nothing', () => {
    expect(one('S2').subjects[0]).toMatchObject({ sameAsThreadId: T_MOVE, continuesFocusCandidateId: null, establish: false });
    for (const ref of ['E3', 'E9', 'T1', null]) {
      const result = one(ref);
      expect(result.subjects[0]).toMatchObject({ continuesFocusCandidateId: null, continuesEarlier: null });
      expect(result.notes.filter((note) => note.code === 'CONTINUES_DROPPED')).toHaveLength(ref === null ? 0 : 1);
    }
    expect(one('S1', REQUEST).subjects[0].continuesFocusCandidateId).toBe(F_OPEN);
  });
});
