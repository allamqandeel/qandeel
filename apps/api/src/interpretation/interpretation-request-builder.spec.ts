import type { PriorContext } from '../conversational-focus/conversational-focus.types';
import { interpretationData } from './brain-interpretation.provider';
import { buildInterpretationRequest, type InterpretationWorldTopic } from './interpretation-request-builder';

// Every sentence here is synthetic.

const F_MOVE = 'f-move';
const F_WORK = 'f-work';
const T_MOVE = 't-move';
const T_GARDEN = 't-garden';
const T_TRIP = 't-trip';
const PRIOR: PriorContext = {
  priorCus: [
    { cuId: 'p1', sourceTurnId: 't0', sourceRole: 'USER', committedText: 'النقل للشقة الجديدة تاعبني', ordinalWithinTurn: 0, functions: ['INFORM_REPORT'], sequencePosition: 'UNMARKED', targetCuId: null },
    { cuId: 'p2', sourceTurnId: 't0', sourceRole: 'USER', committedText: 'والشغل كمان', ordinalWithinTurn: 1, functions: ['FUNCTION_UNRESOLVED'], sequencePosition: 'UNMARKED', targetCuId: null },
    { cuId: 'p3', sourceTurnId: 't1', sourceRole: 'ASSISTANT', committedText: 'ربنا يعينك', ordinalWithinTurn: 0, functions: null, sequencePosition: null, targetCuId: null },
  ],
  referenceHandles: [
    { handleId: 'h-move', grounding: [{ cuId: 'p1', exactSurface: 'النقل' }, { cuId: 'p1', exactSurface: 'النقل' }] },
    { handleId: 'h-work', grounding: [{ cuId: 'p2', exactSurface: 'الشغل' }] },
  ],
  focusCandidates: [
    { focusCandidateId: F_MOVE, groundingHandleIds: ['h-move'], priorGroundingCuIds: ['p1'] },
    { focusCandidateId: F_WORK, groundingHandleIds: ['h-work', 'h-gone'], priorGroundingCuIds: ['p2'] },
  ],
  currentFocusCandidateId: F_WORK,
};
const world = (threadId: string, rest: Partial<InterpretationWorldTopic> = {}): InterpretationWorldTopic => ({
  threadId, name: null, gist: null, lastAliveAt: null, inSession: false, foundBy: [], ...rest,
});
const build = (rest: Partial<Parameters<typeof buildInterpretationRequest>[0]> = {}) => buildInterpretationRequest({
  sequence: [
    { cuId: 'u1', sourceTurnId: 't2', sourceRole: 'USER', committedText: 'العفش لسه في الكراتين', ordinalWithinTurn: 0 },
    { cuId: 'a1', sourceTurnId: 't3', sourceRole: 'ASSISTANT', committedText: 'هتفضيه إمتى؟', ordinalWithinTurn: 0 },
  ],
  priorContext: PRIOR,
  focusAttentionHistory: [
    { cuId: 'p1', attentionKind: 'START_NEW_FOCUS', attentionReason: 'DIRECT_SUBJECT', emergingFocusId: F_MOVE },
    { cuId: 'p2', attentionKind: 'START_NEW_FOCUS', attentionReason: 'DIRECT_SUBJECT', emergingFocusId: F_WORK },
    { cuId: 'p3', attentionKind: 'NO_INDEPENDENT_FOCUS', attentionReason: 'INCIDENTAL_OR_SUBORDINATE', emergingFocusId: null },
  ],
  focusThreadBindings: [{ emergingFocusId: F_MOVE, threadId: T_MOVE }],
  worldTopics: [
    world(T_GARDEN, { name: 'جنينة البيت', gist: 'بيزرع جنينة البيت.', lastAliveAt: '2026-11-01T00:00:00Z', foundBy: ['WORDS', 'MEANING'] }),
    world(T_MOVE, { name: 'النقل لشقة جديدة', inSession: true }),
    world(T_TRIP, { foundBy: ['TIME'] }),
  ],
  ...rest,
});

describe('buildInterpretationRequest', () => {
  it('numbers the item\'s units in evaluation order and marks only the units whose hearing is doubtful', () => {
    const request = build({ hearingDoubtfulCuIds: new Set(['a1']) });
    expect(request.schemaVersion).toBe(2);
    expect(request.units).toEqual([
      { ref: 'U1', cuId: 'u1', speaker: 'USER', text: 'العفش لسه في الكراتين', hearingDoubtful: false },
      { ref: 'U2', cuId: 'a1', speaker: 'ASSISTANT', text: 'هتفضيه إمتى؟', hearingDoubtful: true },
    ]);
    expect(build().units.every((unit) => !unit.hearingDoubtful)).toBe(true);
  });

  it('lists the conversation\'s own topics first, then the wider world as found, one row per topic', () => {
    const request = build();
    // v6 (the duplicate guard): the conversation's own topic and the one found by meaning are marked possiblySame.
    expect(request.topics).toEqual([
      { ref: 'T1', threadId: T_MOVE, name: 'النقل لشقة جديدة', gist: null, surfaces: ['النقل'], lastAliveAt: null, inThisConversation: true, foundBy: ['CONVERSATION'], possiblySame: true },
      { ref: 'T2', threadId: T_GARDEN, name: 'جنينة البيت', gist: 'بيزرع جنينة البيت.', surfaces: [], lastAliveAt: '2026-11-01T00:00:00Z', inThisConversation: false, foundBy: ['WORDS', 'MEANING'], possiblySame: true },
      { ref: 'T3', threadId: T_TRIP, name: null, gist: null, surfaces: [], lastAliveAt: null, inThisConversation: false, foundBy: ['TIME'] },
    ]);
  });

  it('keeps a topic bound in the conversation even when the topic reader did not answer it', () => {
    const request = build({ worldTopics: [] });
    expect(request.topics).toEqual([
      { ref: 'T1', threadId: T_MOVE, name: null, gist: null, surfaces: ['النقل'], lastAliveAt: null, inThisConversation: true, foundBy: ['CONVERSATION'], possiblySame: true },
    ]);
  });

  it('lists every focus as a strand with the exact earlier words that ground it and the topic it is bound to', () => {
    expect(build().strands).toEqual([
      { ref: 'S1', focusCandidateId: F_MOVE, surfaces: ['النقل'], topicRef: 'T1' },
      { ref: 'S2', focusCandidateId: F_WORK, surfaces: ['الشغل'], topicRef: null },
    ]);
  });

  it('gives the conversation so far in order, with what each unit attended and whether it was understood', () => {
    expect(build().episode).toEqual([
      { ref: 'P1', cuId: 'p1', speaker: 'USER', text: 'النقل للشقة الجديدة تاعبني', strandRef: 'S1', understood: true },
      { ref: 'P2', cuId: 'p2', speaker: 'USER', text: 'والشغل كمان', strandRef: 'S2', understood: false },
      { ref: 'P3', cuId: 'p3', speaker: 'ASSISTANT', text: 'ربنا يعينك', strandRef: null, understood: false },
    ]);
  });

  it('carries the call\'s provisional live subjects as hints, resolved to a shown topic or to none', () => {
    const request = build({ liveSubjects: [{ label: 'الجنينة', threadId: T_GARDEN }, { label: 'حاجة تانية', threadId: 't-not-shown' }, { label: 'لسه', threadId: null }] });
    expect(request.liveSubjects).toEqual([
      { ref: 'L1', label: 'الجنينة', topicRef: 'T2' },
      { ref: 'L2', label: 'حاجة تانية', topicRef: null },
      { ref: 'L3', label: 'لسه', topicRef: null },
    ]);
    expect(build().liveSubjects).toEqual([]);
  });

  it('is pure, and what it builds is sendable: every identity stays out of the model envelope', () => {
    expect(build()).toEqual(build());
    const data = interpretationData(build());
    for (const id of ['u1', 'a1', 'p1', F_MOVE, F_WORK, T_MOVE, T_GARDEN, T_TRIP, 'h-move']) expect(data).not.toContain(`"${id}"`);
  });
});

describe('buildInterpretationRequest: what the person told before that is not a topic (Stage 2 semantic completion, P-4 / P-5)', () => {
  const earlier = [
    { kind: 'OPEN_MATTER' as const, itemId: 'i-old', focusId: 'f-other-conversation', text: 'بيفكر يفتح ورشة نجارة.', at: '2026-10-01T00:00:00Z', unitIds: ['old-1'] },
    { kind: 'OPEN_MATTER' as const, itemId: 'i-work', focusId: F_WORK, text: 'الشغل تاعبه.', at: null, unitIds: ['p2'] },
    { kind: 'OPEN_MATTER' as const, itemId: 'i-move', focusId: F_MOVE, text: 'النقل.', at: null, unitIds: ['p1'] },
    { kind: 'MEMORY' as const, itemId: 'm-1', focusId: null, text: 'بيحب النجارة.', at: null, unitIds: [] },
    { kind: 'MEMORY' as const, itemId: 'm-2', focusId: null, text: '  ', at: null, unitIds: [] },
  ];

  it('shows every open matter and found Memory by an E# ref, names the open strand of this conversation, and drops a matter whose strand became a topic', () => {
    const request = build({ earlier });
    const strandOfWork = request.strands.find((strand) => strand.focusCandidateId === F_WORK)?.ref;
    expect(strandOfWork).toBeDefined();
    expect(request.earlier).toEqual([
      { ref: 'E1', kind: 'OPEN_MATTER', itemId: 'i-old', text: 'بيفكر يفتح ورشة نجارة.', at: '2026-10-01T00:00:00Z', strandRef: null, unitIds: ['old-1'] },
      { ref: 'E2', kind: 'OPEN_MATTER', itemId: 'i-work', text: 'الشغل تاعبه.', at: null, strandRef: strandOfWork, unitIds: ['p2'] },
      { ref: 'E3', kind: 'MEMORY', itemId: 'm-1', text: 'بيحب النجارة.', at: null, strandRef: null, unitIds: [] },
    ]);
  });

  it('gives the model the text and the ref only - no identity - and nothing at all when there is nothing earlier', () => {
    const data = interpretationData(build({ earlier }));
    for (const id of ['i-old', 'i-work', 'm-1', 'old-1', 'f-other-conversation']) expect(data).not.toContain(id);
    expect(data).toContain('"earlier"');
    expect(data).toContain('بيفكر يفتح ورشة نجارة.');
    expect(build().earlier).toEqual([]);
    expect(interpretationData(build())).not.toContain('"earlier"');
  });
});
