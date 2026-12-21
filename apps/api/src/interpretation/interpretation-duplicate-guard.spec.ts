import { DUPLICATE_GUARD_INSTRUCTION, INTERPRETATION_INSTRUCTIONS, INTERPRETATION_SCHEMA, interpretationData } from './brain-interpretation.provider';
import { DUPLICATE_GUARD_POLICY, queryCosines, selectPossiblySame, type DuplicateGuardInput } from './interpretation-duplicate-guard';
import { buildInterpretationRequest, type InterpretationWorldTopic } from './interpretation-request-builder';
import { INTERPRETATION_REJECTION_CODES, validateInterpretation, type ValidatedInterpretation } from './interpretation-validator';
import {
  INTERPRETATION_PROMPT_VERSION,
  INTERPRETATION_SCHEMA_VERSION,
  type InterpretationProposal,
  type InterpretationRequest,
  type InterpretationTopic,
  type SubjectReadingProposal,
  type UnitReadingProposal,
} from './interpretation.types';

// ISR-01 Stage 3 (contract §3.4 / §7 amendment 6): the creation-time duplicate guard. Every sentence here is synthetic.

type GuardTopic = DuplicateGuardInput['topics'][number];
const topic = (threadId: string, rest: Partial<GuardTopic> = {}): GuardTopic => ({
  threadId, name: null, gist: null, surfaces: [], lastAliveAt: null, inThisConversation: false, foundBy: ['TIME'], ...rest,
});

describe('selectPossiblySame: which topics are shown as possibly the same subject', () => {
  it('marks a topic whose name, gist or surfaces share a comparison term with the item (the one Arabic normaliser)', () => {
    const topics = [
      topic('t-garden', { name: 'جنينة البيت', gist: 'بيزرع جنينة البيت.' }),
      topic('t-car', { name: 'تصليح العربية' }),
    ];
    // «الجنينة» and «جنينة» meet through the normaliser's light stem; nothing of the car is in the item.
    expect(selectPossiblySame({ topics, queryText: 'الجنينة محتاجة سماد' })).toEqual(['t-garden']);
    expect(selectPossiblySame({ topics, queryText: 'النهارده كان يوم طويل' })).toEqual([]);
  });

  it('marks a topic near by its vector (0284 name + gist against the turn\'s query vector) at or above cosineNear, and not below', () => {
    const topics = [topic('t-near'), topic('t-far')];
    const cosineByThread = new Map([['t-near', DUPLICATE_GUARD_POLICY.cosineNear], ['t-far', DUPLICATE_GUARD_POLICY.cosineNear - 0.01]]);
    expect(selectPossiblySame({ topics, queryText: 'كلام تاني خالص', cosineByThread })).toEqual(['t-near']);
  });

  it('marks a topic the retrieval found by meaning, and not one shown only for its recency', () => {
    const topics = [topic('t-time', { foundBy: ['TIME'] }), topic('t-meaning', { foundBy: ['MEANING'] })];
    expect(selectPossiblySame({ topics, queryText: 'كلام تاني خالص' })).toEqual(['t-meaning']);
  });

  it('always marks a topic of THIS conversation, even with no shared word and no vector (established minutes ago)', () => {
    const topics = [topic('t-world'), topic('t-here', { name: 'فرح أختي', inThisConversation: true, foundBy: ['CONVERSATION'] })];
    expect(selectPossiblySame({ topics, queryText: 'لسه بندور على قاعة' })).toEqual(['t-here']);
  });

  it('marks at most three, nearest first, by the number of signals, the shared terms, the cosine, recency and the request order', () => {
    const topics = [
      topic('t-a', { inThisConversation: true, lastAliveAt: '2026-12-01T00:00:00Z' }),
      topic('t-b', { inThisConversation: true, lastAliveAt: '2026-12-02T00:00:00Z' }),
      topic('t-c', { name: 'القاعة', inThisConversation: true }),
      topic('t-d', { name: 'القاعة والمعازيم' }),
      topic('t-e', { inThisConversation: true }),
    ];
    const cosineByThread = new Map([['t-d', 0.9]]);
    const input = { topics, queryText: 'حجز القاعة والمعازيم', cosineByThread };
    // t-c: conversation + words; t-d: words + vector (two shared terms); then t-b (more recently alive) before t-a and t-e.
    expect(selectPossiblySame(input)).toEqual(['t-d', 't-c', 't-b']);
    expect(selectPossiblySame(input)).toEqual(selectPossiblySame({ ...input, cosineByThread: new Map(cosineByThread) }));
    expect(selectPossiblySame(input, { ...DUPLICATE_GUARD_POLICY, candidates: 1 })).toEqual(['t-d']);
  });

  it('never marks two topics the person kept apart: the farther of the pair is skipped and the next one takes its place', () => {
    const topics = [
      topic('t-wedding', { name: 'فرح سلمى', inThisConversation: true }),
      topic('t-henna', { name: 'حنة سلمى', inThisConversation: true }),
      topic('t-trip', { inThisConversation: true }),
    ];
    const queryText = 'سلمى اتصلت';
    expect(selectPossiblySame({ topics, queryText })).toEqual(['t-wedding', 't-henna', 't-trip']);
    expect(selectPossiblySame({ topics, queryText, keptApart: [['t-henna', 't-wedding']] })).toEqual(['t-wedding', 't-trip']);
  });

  it('is the cosine of the query vector and each usable topic vector', () => {
    const rows = [{ threadId: 'a', embedding: [1, 0] }, { threadId: 'b', embedding: [0, 1] }, { threadId: 'c', embedding: null }, { threadId: 'd', embedding: [1, 0, 0] }];
    expect(queryCosines([1, 0], rows)).toEqual(new Map([['a', 1], ['b', 0]]));
    expect(queryCosines(null, rows)).toEqual(new Map());
  });
});

// ---- the request (what the interpretation is shown) ----

const F_HALL = 'f-hall';
const T_WEDDING = 't-wedding';
const T_GARDEN = 't-garden';
const T_TRIP = 't-trip';
type PriorContext = Parameters<typeof buildInterpretationRequest>[0]['priorContext'];
const PRIOR: PriorContext = {
  priorCus: [{ cuId: 'p1', sourceTurnId: 't0', sourceRole: 'USER', committedText: 'فرح أختي الشهر الجاي', ordinalWithinTurn: 0, functions: ['INFORM_REPORT'], sequencePosition: 'UNMARKED', targetCuId: null }],
  referenceHandles: [{ handleId: 'h-wedding', grounding: [{ cuId: 'p1', exactSurface: 'فرح أختي' }] }],
  focusCandidates: [{ focusCandidateId: F_HALL, groundingHandleIds: ['h-wedding'], priorGroundingCuIds: ['p1'] }],
  currentFocusCandidateId: F_HALL,
};
const world = (threadId: string, rest: Partial<InterpretationWorldTopic> = {}): InterpretationWorldTopic => ({
  threadId, name: null, gist: null, lastAliveAt: null, inSession: false, foundBy: [], ...rest,
});
const build = (rest: Partial<Parameters<typeof buildInterpretationRequest>[0]> = {}): InterpretationRequest => buildInterpretationRequest({
  sequence: [
    { cuId: 'u1', sourceTurnId: 't2', sourceRole: 'USER', committedText: 'لسه بندور على قاعة', ordinalWithinTurn: 0 },
    { cuId: 'a1', sourceTurnId: 't3', sourceRole: 'ASSISTANT', committedText: 'ربنا يسهل', ordinalWithinTurn: 0 },
  ],
  priorContext: PRIOR,
  focusAttentionHistory: [{ cuId: 'p1', attentionKind: 'START_NEW_FOCUS', attentionReason: 'DIRECT_SUBJECT', emergingFocusId: F_HALL }],
  focusThreadBindings: [{ emergingFocusId: F_HALL, threadId: T_WEDDING }],
  worldTopics: [
    world(T_WEDDING, { name: 'فرح أختي', inSession: true }),
    world(T_GARDEN, { name: 'جنينة البيت', foundBy: ['WORDS'] }),
    world(T_TRIP, { name: 'رحلة إسكندرية', foundBy: ['TIME'] }),
  ],
  ...rest,
});

describe('buildInterpretationRequest: the duplicate guard\'s marks', () => {
  it('marks the conversation\'s own topic and a world topic near by vector, and nothing else; the request is schema 2', () => {
    const request = build({ topicNearness: { cosineByThread: new Map([[T_TRIP, 0.8]]) } });
    expect(request.schemaVersion).toBe(2);
    expect(request.topics.map((t) => [t.ref, t.threadId, t.possiblySame === true])).toEqual([
      ['T1', T_WEDDING, true], ['T2', T_GARDEN, false], ['T3', T_TRIP, true],
    ]);
    // A row that is not marked carries no mark at all (not `false`).
    expect(request.topics[1]).not.toHaveProperty('possiblySame');
  });

  it('shows the mark to the model only on marked rows, refs only, and an item with nothing marked shows its topics as before', () => {
    const data = interpretationData(build());
    const shown = JSON.parse(data.replace(/^<interpretation_source>/u, '').replace(/<\/interpretation_source>$/u, '')) as { topics: Record<string, unknown>[] };
    expect(shown.topics.map((t) => t.possiblySame ?? null)).toEqual([true, null, null]);
    for (const id of [T_WEDDING, T_GARDEN, T_TRIP, 'u1', 'p1', F_HALL]) expect(data).not.toContain(`"${id}"`);
    const nothing = interpretationData(build({ focusThreadBindings: [], worldTopics: [world(T_TRIP, { name: 'رحلة إسكندرية', foundBy: ['TIME'] })] }));
    expect(nothing).not.toContain('possiblySame');
  });

  it('honours the pairs the person kept apart', () => {
    const request = build({ topicNearness: { cosineByThread: new Map([[T_TRIP, 0.8]]), keptApart: [[T_WEDDING, T_TRIP]] } });
    // Both are near by one signal; the trip is nearer (its cosine), so the wedding, kept apart from it, is not marked beside it.
    expect(request.topics.filter((t) => t.possiblySame === true).map((t) => t.threadId)).toEqual([T_TRIP]);
  });
});

// ---- the validator (what an establishment beside a marked topic needs) ----

const MARKED: InterpretationRequest = {
  schemaVersion: 2,
  units: [
    { ref: 'U1', cuId: 'cu-u1', speaker: 'USER', text: 'وكمان عايز أبدأ أتعلم عزف العود', hearingDoubtful: false },
    { ref: 'U2', cuId: 'cu-u2', speaker: 'USER', text: 'ده حاجة مختلفة عن الفرح خالص', hearingDoubtful: false },
    { ref: 'U3', cuId: 'cu-a1', speaker: 'ASSISTANT', text: 'جميل، العود آلة حلوة', hearingDoubtful: false },
  ],
  episode: [{ ref: 'P1', cuId: 'cu-p1', speaker: 'USER', text: 'فرح أختي الشهر الجاي', strandRef: null, understood: true }],
  strands: [],
  topics: [
    { ref: 'T1', threadId: T_WEDDING, name: 'فرح أختي', gist: null, surfaces: ['فرح أختي'], lastAliveAt: null, inThisConversation: true, foundBy: ['CONVERSATION'], possiblySame: true },
    { ref: 'T2', threadId: T_GARDEN, name: 'جنينة البيت', gist: null, surfaces: [], lastAliveAt: null, inThisConversation: false, foundBy: ['MEANING'], possiblySame: true },
    { ref: 'T3', threadId: T_TRIP, name: 'رحلة إسكندرية', gist: null, surfaces: [], lastAliveAt: null, inThisConversation: false, foundBy: ['TIME'] },
  ],
  liveSubjects: [],
};
const unit = (ref: string, subject: Partial<UnitReadingProposal['subject']> = {}): UnitReadingProposal => ({
  unit: ref, functions: ['INFORM_REPORT'], position: 'UNMARKED', replyTo: null,
  subject: { kind: 'NONE', ref: null, reason: 'INCIDENTAL_OR_SUBORDINATE', quote: null, owner: 'STATED', ...subject },
});
const OUD: SubjectReadingProposal = {
  ref: 'N1', sameAs: null, unsureBetween: [], isTopic: true, path: 'TE-01', evidence: ['U1', 'U2'], selectionQuote: 'أتعلم عزف العود',
  name: 'تعلم العود', gist: 'عايز يبدأ يتعلم عزف العود.', related: [],
};
const answer = (subject: Partial<SubjectReadingProposal>, units?: UnitReadingProposal[]): InterpretationProposal => ({
  units: units ?? [unit('U1', { kind: 'NEW', ref: 'N1', reason: 'DIRECT_SUBJECT' }), unit('U2', { kind: 'NEW', ref: 'N1', reason: 'SUBSTANTIVE_ELABORATION' }), unit('U3', { owner: 'PROPOSED' })],
  subjects: [{ ...OUD, ...subject }], topicUpdates: [], signals: [],
});
type Valid = Extract<ValidatedInterpretation, { outcome: 'VALID' }>;
const valid = (proposal: InterpretationProposal, request: InterpretationRequest = MARKED): Valid => {
  const result = validateInterpretation(proposal, request);
  if (result.outcome !== 'VALID') throw new Error('expected VALID');
  return result;
};
const guardCodes = (result: Valid): string[] => result.rejections.filter((r) => r.code.startsWith('SUBJECT_DIFFERENCE')).map((r) => `${r.ref}:${r.code}`);

describe('validateInterpretation: the creation-time duplicate guard', () => {
  it('refuses a new topic beside marked topics when no difference is stated: nothing is established and nothing is bound', () => {
    const result = valid(answer({ differsFrom: [] }));
    expect(guardCodes(result)).toEqual(['N1:SUBJECT_DIFFERENCE_NOT_SHOWN']);
    const [subject] = result.subjects;
    expect(subject).toMatchObject({ ref: 'N1', establish: false, path: null, sameAsThreadId: null, selectionAnchor: null, name: null, gist: null, related: [] });
    // The units keep their reading (the subject stays an open strand): never moved onto a marked topic by the guard.
    expect(result.units.slice(0, 2).map((u) => u.subject)).toEqual([{ kind: 'NEW', subjectRef: 'N1' }, { kind: 'NEW', subjectRef: 'N1' }]);
    // An answer from before schema 2 (no differsFrom at all) is refused the same way.
    const { differsFrom: _omitted, ...withoutField } = { ...OUD, differsFrom: [] };
    expect(guardCodes(valid(answer(withoutField)))).toEqual(['N1:SUBJECT_DIFFERENCE_NOT_SHOWN']);
  });

  it('accepts the new topic when every marked topic is named with the person\'s units of this subject', () => {
    const result = valid(answer({ differsFrom: [{ topic: 'T1', units: ['U2'] }, { topic: 'T2', units: ['U1'] }] }));
    expect(guardCodes(result)).toEqual([]);
    expect(result.subjects[0]).toMatchObject({ establish: true, path: 'TE-01', name: 'تعلم العود' });
  });

  it('refuses when only some marked topics are named', () => {
    const result = valid(answer({ differsFrom: [{ topic: 'T1', units: ['U2'] }] }));
    expect(guardCodes(result)).toEqual(['N1:SUBJECT_DIFFERENCE_NOT_SHOWN']);
    expect(result.subjects[0].establish).toBe(false);
  });

  it('refuses a difference that is not grounded in the person\'s units of this subject', () => {
    const cases: SubjectReadingProposal['differsFrom'][] = [
      [{ topic: 'T1', units: ['U9'] }, { topic: 'T2', units: ['U1'] }], // not a unit of the request
      [{ topic: 'T1', units: ['U3'] }, { topic: 'T2', units: ['U1'] }], // ANDEEL's unit
      [{ topic: 'T1', units: ['P1'] }, { topic: 'T2', units: ['U1'] }], // the person's, but not this subject's evidence
      [{ topic: 'T1', units: [] }, { topic: 'T2', units: ['U1'] }], // no unit at all
    ];
    for (const differsFrom of cases) {
      const result = valid(answer({ differsFrom }));
      expect(guardCodes(result)).toEqual(['N1:SUBJECT_DIFFERENCE_UNGROUNDED']);
      expect(result.subjects[0].establish).toBe(false);
    }
    // A difference from a topic that is not marked is not asked for and is not read.
    expect(guardCodes(valid(answer({ differsFrom: [{ topic: 'T1', units: ['U2'] }, { topic: 'T2', units: ['U1'] }, { topic: 'T3', units: ['U9'] }] })))).toEqual([]);
  });

  it('accepts the answer that attaches to a marked topic itself (TOPIC, or sameAs), with no difference asked', () => {
    const attached = valid({ units: [unit('U1', { kind: 'TOPIC', ref: 'T1', reason: 'DIRECT_SUBJECT' }), unit('U2', { kind: 'TOPIC', ref: 'T1', reason: 'DIRECT_SUBJECT' }), unit('U3', { owner: 'PROPOSED' })],
      subjects: [], topicUpdates: [], signals: [] });
    expect(attached.rejections).toEqual([]);
    expect(attached.units[0].subject).toEqual({ kind: 'TOPIC', threadId: T_WEDDING });
    const same = valid(answer({ sameAs: 'T1', differsFrom: [] }));
    expect(guardCodes(same)).toEqual([]);
    expect(same.subjects[0]).toMatchObject({ establish: false, sameAsThreadId: T_WEDDING });
  });

  it('asks nothing when no topic is marked (an establishment is as before)', () => {
    const unmarked: InterpretationRequest = { ...MARKED, topics: MARKED.topics.map(({ possiblySame: _mark, ...rest }) => rest as InterpretationTopic) };
    const result = valid(answer({}), unmarked);
    expect(result.rejections).toEqual([]);
    expect(result.subjects[0].establish).toBe(true);
  });

  it('records closed, content-free refusal codes', () => {
    for (const code of ['SUBJECT_DIFFERENCE_NOT_SHOWN', 'SUBJECT_DIFFERENCE_UNGROUNDED'] as const) {
      expect(INTERPRETATION_REJECTION_CODES).toContain(code);
      expect(`INTERPRETATION_REJ_${code}`.length).toBeLessThanOrEqual(64);
    }
  });
});

describe('the versioned change (prompt v7, schema 2)', () => {
  it('names the new prompt and schema versions', () => {
    expect(INTERPRETATION_PROMPT_VERSION).toBe('isr-01-interpretation-v7');
    expect(INTERPRETATION_SCHEMA_VERSION).toBe(2);
  });

  it('states the guard once in the static instructions and requires differsFrom of every subject reading', () => {
    expect(INTERPRETATION_INSTRUCTIONS.split(DUPLICATE_GUARD_INSTRUCTION)).toHaveLength(2);
    const subjects = (INTERPRETATION_SCHEMA as { properties: { subjects: { items: { required: string[]; properties: Record<string, { items: { required: string[] } }> } } } }).properties.subjects.items;
    expect(subjects.required).toContain('differsFrom');
    expect(subjects.properties.differsFrom.items.required).toEqual(['topic', 'units']);
  });
});
