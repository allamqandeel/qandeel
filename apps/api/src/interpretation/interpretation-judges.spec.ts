import { ConversationalFocusEvaluatorService } from '../conversational-focus/conversational-focus-evaluator.service';
import type { CurrentCuInput } from '../conversational-focus/conversational-focus.types';
import { canonicalizePreparedFocusSequence, durableEmergingFocusId } from '../conversational-focus/durable-focus-canonicalizer';
import type { FocusResolutionRequest } from '../conversational-focus/focus-resolution-provider.types';
import { validateFocusResolutionProposal } from '../conversational-focus/focus-resolution-validator';
import { durableThreadId } from '../thread-establishment/durable-thread-canonicalizer';
import { ThreadLayerWalk, type ThreadLayerStep } from '../thread-lifecycle/conversation-thread-lifecycle-establishment.service';
import type { ConversationThreadLifecycleRuntimeContext } from '../thread-lifecycle/conversation-thread-lifecycle-runtime.types';
import { durableThreadFocusBindingId } from '../thread-lifecycle/durable-thread-lifecycle-canonicalizer';
import type { ThreadIdentityDossier } from '../thread-lifecycle/thread-continuity.types';
import { interpretationJudges } from './interpretation-judges';
import type {
  InterpretationProposal,
  InterpretationRequest,
  InterpretationTopic,
  InterpretationUnit,
  SubjectReadingProposal,
  UnitReadingProposal,
} from './interpretation.types';
import { validateInterpretation } from './interpretation-validator';

// Every sentence here is synthetic. Nothing in this file is a mock of the chain: the focus evaluator, its frozen
// validator, the canonicalizer and the Thread-layer walk (with the frozen continuity and establishment validators inside
// it) are the real ones; only the model's answer is written by hand.

const SESSION = '33333333-3333-4333-8333-333333333333';
const USER = '44444444-4444-4444-8444-444444444444';
const USER_TURN = '11111111-1111-4111-8111-111111111111';
const ASSISTANT_TURN = '22222222-2222-4222-8222-222222222222';
const cu = (n: number) => `aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa${String(n).padStart(2, '0')}`;
const T_GARDEN = '77777777-7777-5777-8777-777777777777';
const T_TRIP = '88888888-8888-5888-8888-888888888888';
const OLD_SESSION = '55555555-5555-4555-8555-555555555555';
const OLD_CU = '66666666-6666-4666-8666-666666666666';

const EMPTY_CONTEXT: ConversationThreadLifecycleRuntimeContext = {
  sessionId: SESSION, token: { currentSp: null, sameSpEventSequence: 0 },
  priorContext: { priorCus: [], referenceHandles: [], focusCandidates: [], currentFocusCandidateId: null },
  priorFocusSemantics: [], focusAttentionHistory: [], establishedThreadBindings: [],
  worldThreadIdentityVersion: 0, sessionFocusThreadBindings: [], sessionThreadLifecycleHistory: [],
};
const dossier = (threadId: string, surface: string, text: string): ThreadIdentityDossier => ({
  threadId, identityEvidence: [{ sessionId: OLD_SESSION, cuId: OLD_CU, exactSurface: surface, committedCuText: text, sourceRole: 'USER' }],
});
const GARDEN_DOSSIER = dossier(T_GARDEN, 'الجنينة', 'الجنينة محتاجة شغل كتير.');
const TRIP_DOSSIER = dossier(T_TRIP, 'رحلة أسوان', 'رحلة أسوان كانت حلوة.');
const topic = (ref: string, threadId: string, name: string, surfaces: string[], inThisConversation = false): InterpretationTopic => ({
  ref, threadId, name, gist: null, surfaces, lastAliveAt: null, inThisConversation, foundBy: ['WORDS'],
});
const GARDEN = topic('T1', T_GARDEN, 'جنينة البيت', ['الجنينة']);
const TRIP = topic('T2', T_TRIP, 'رحلة أسوان', ['رحلة أسوان']);

/** Units of ONE item: the person's units (one turn) and then QANDEEL's (one turn). */
function units(...texts: readonly (string | { readonly assistant: string })[]): InterpretationUnit[] {
  return texts.map((entry, index) => ({
    ref: `U${index + 1}`, cuId: cu(index + 1), speaker: typeof entry === 'string' ? 'USER' as const : 'ASSISTANT' as const,
    text: typeof entry === 'string' ? entry : entry.assistant, hearingDoubtful: false,
  }));
}
const request = (unitList: InterpretationUnit[], rest: Partial<InterpretationRequest> = {}): InterpretationRequest => ({
  schemaVersion: 1, units: unitList, episode: [], strands: [], topics: [], liveSubjects: [], ...rest,
});
const reading = (ref: string, subject: Partial<UnitReadingProposal['subject']> = {}, rest: Partial<UnitReadingProposal> = {}): UnitReadingProposal => ({
  unit: ref, functions: ['INFORM_REPORT'], position: 'UNMARKED', replyTo: null,
  subject: { kind: 'NONE', ref: null, reason: 'INCIDENTAL_OR_SUBORDINATE', quote: null, owner: 'STATED', ...subject },
  ...rest,
});
const about = (ref: string, kind: 'NEW' | 'TOPIC' | 'STRAND', subjectRef: string, quote: string | null = null, rest: Partial<UnitReadingProposal> = {}): UnitReadingProposal =>
  reading(ref, { kind, ref: subjectRef, reason: 'DIRECT_SUBJECT', quote }, rest);
const subject = (ref: string, rest: Partial<SubjectReadingProposal> = {}): SubjectReadingProposal => ({
  ref, sameAs: null, unsureBetween: [], isTopic: false, path: null, evidence: [], selectionQuote: null, name: null, gist: null, related: [], ...rest,
});
const answer = (unitReadings: UnitReadingProposal[], subjects: SubjectReadingProposal[] = []): InterpretationProposal => ({
  units: unitReadings, subjects, topicUpdates: [], signals: [],
});

interface Walked {
  readonly steps: readonly ThreadLayerStep[];
  readonly outcomes: readonly string[];
  readonly threads: readonly (string | null)[];
  readonly attention: readonly string[];
  readonly holds: readonly string[];
  readonly declines: readonly string[];
  readonly repairs: readonly string[];
  readonly uncertain: readonly boolean[];
}

/** The existing chain, end to end up to the commit, judged by the three views of one interpretation. */
async function walkItem(
  req: InterpretationRequest,
  proposal: InterpretationProposal | null,
  context: ConversationThreadLifecycleRuntimeContext = EMPTY_CONTEXT,
  dossiers: readonly ThreadIdentityDossier[] = [],
): Promise<Walked> {
  const validated = validateInterpretation(proposal as InterpretationProposal, req);
  const judges = interpretationJudges(validated, req);
  const ordinal = { USER: 0, ASSISTANT: 0 };
  const sequence: CurrentCuInput[] = req.units.map((unit) => ({
    cuId: unit.cuId, sourceTurnId: unit.speaker === 'USER' ? USER_TURN : ASSISTANT_TURN, sourceRole: unit.speaker, committedText: unit.text,
    ordinalWithinTurn: ordinal[unit.speaker]++,
  }));
  const evaluator = new ConversationalFocusEvaluatorService(judges.focus, 'INTERPRETATION', 'synthetic');
  const focusResults = (await evaluator.evaluateSequence(SESSION, sequence, context.priorContext)).results;
  const canonical = canonicalizePreparedFocusSequence(focusResults, { sessionId: SESSION, priorFocusCandidates: context.priorContext.focusCandidates });
  const binding = { providerName: 'INTERPRETATION', providerModel: 'synthetic' };
  const walk = new ThreadLayerWalk(SESSION, USER, context, { provider: judges.establishment, ...binding }, { provider: judges.continuity, ...binding }, {
    readIdentityDossierPage: async ({ afterThreadId }) => (afterThreadId === null ? dossiers : []),
  });
  const steps: ThreadLayerStep[] = [];
  for (const [index, current] of sequence.entries()) steps.push(await walk.evaluate(current, canonical.units[index]));
  return {
    steps,
    outcomes: steps.map((step) => step.decision.outcome),
    threads: steps.map((step) => step.decision.threadId),
    attention: canonical.units.map((bundle) => bundle.attention.kind),
    holds: [...walk.holds],
    declines: [...judges.establishmentDeclines()],
    repairs: focusResults.flatMap((result) => [...(result.diagnostics?.repairs ?? [])]),
    uncertain: focusResults.map((result) => result.diagnostics?.outcome === 'UNCERTAIN'),
  };
}
const newThread = (firstUnit: number): string => durableThreadId(USER, durableEmergingFocusId(SESSION, cu(firstUnit)));

/** A conversation that already attends "النقل" as a focus: bound to a Thread, or still an open strand. */
const P_CU = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1';
const H_MOVE = 'cccccccc-cccc-4ccc-8ccc-ccccccccccc1';
const F_MOVE = 'dddddddd-dddd-4ddd-8ddd-ddddddddddd1';
const T_MOVE = durableThreadId(USER, F_MOVE);
const P_TEXT = 'النقل للشقة الجديدة تاعبني.';
function strandContext(bound: boolean): ConversationThreadLifecycleRuntimeContext {
  return {
    sessionId: SESSION, token: { currentSp: 1, sameSpEventSequence: 1 }, worldThreadIdentityVersion: bound ? 1 : 0,
    priorContext: {
      priorCus: [{ cuId: P_CU, sourceTurnId: '99999999-9999-4999-8999-999999999991', sourceRole: 'USER', committedText: P_TEXT, ordinalWithinTurn: 0, functions: ['INFORM_REPORT'], sequencePosition: 'UNMARKED', targetCuId: null }],
      referenceHandles: [{ handleId: H_MOVE, grounding: [{ cuId: P_CU, exactSurface: 'النقل' }] }],
      focusCandidates: [{ focusCandidateId: F_MOVE, groundingHandleIds: [H_MOVE], priorGroundingCuIds: [P_CU] }],
      currentFocusCandidateId: F_MOVE,
    },
    priorFocusSemantics: [{
      unit_id: P_CU, functions: ['INFORM_REPORT'], sequence_position: 'UNMARKED', target_cu_id: null, claim_attributions: [],
      references: [{ reference_index: 0, anchor_text: 'النقل', anchor_occurrence: 1, span_start: 0, span_end: 5, state: 'RESOLVED', resolved_handle_id: H_MOVE, creates_handle: true, candidate_handle_ids: [] }],
      attention: { kind: 'START_NEW_FOCUS', reason: 'DIRECT_SUBJECT', emerging_focus_id: F_MOVE, creates_focus: true, grounding_reference_index: 0 },
    }],
    focusAttentionHistory: [{ cuId: P_CU, attentionKind: 'START_NEW_FOCUS', attentionReason: 'DIRECT_SUBJECT', emergingFocusId: F_MOVE }],
    establishedThreadBindings: bound ? [{ threadId: T_MOVE, emergingFocusId: F_MOVE, establishedCuId: P_CU, establishedSp: 1 }] : [],
    sessionFocusThreadBindings: bound
      ? [{ bindingId: durableThreadFocusBindingId(SESSION, F_MOVE, T_MOVE), threadId: T_MOVE, emergingFocusId: F_MOVE, boundCuId: P_CU, boundSp: 1, bindingKind: 'ESTABLISHMENT' }]
      : [],
    sessionThreadLifecycleHistory: [],
  };
}
const strandRequest = (unitList: InterpretationUnit[], bound: boolean, topics: InterpretationTopic[] = []): InterpretationRequest => request(unitList, {
  episode: [{ ref: 'P1', cuId: P_CU, speaker: 'USER', text: P_TEXT, strandRef: 'S1', understood: true }],
  strands: [{ ref: 'S1', focusCandidateId: F_MOVE, surfaces: ['النقل'], topicRef: bound ? 'T9' : null }],
  topics: bound ? [topic('T9', T_MOVE, 'النقل لشقة جديدة', ['النقل'], true), ...topics] : topics,
});

describe('interpretationJudges: the focus view against the frozen focus validator', () => {
  it('produces, for every kind of attention, a proposal the frozen validator accepts with ZERO repairs', async () => {
    const req = strandRequest(units('أهلا يا قنديل', 'عايز أحكيلك عن كورس الرسم اللي بدأته', 'وهو موضوع الشقة لسه مخلصش', { assistant: 'كورس الرسم ده بتروحه إمتى؟' }), false);
    const proposal = answer([
      reading('U1', {}, { functions: ['ACKNOWLEDGE'], position: 'INITIATING' }),
      about('U2', 'NEW', 'N1', 'كورس الرسم'),
      about('U3', 'STRAND', 'S1', 'موضوع الشقه', { functions: ['INFORM_REPORT', 'FOCUS_SHIFT'] }),
      about('U4', 'NEW', 'N1', 'كورس الرسم', { functions: ['ASK'], position: 'RESPONSIVE', replyTo: 'U2' }),
    ], [subject('N1')]);
    const judges = interpretationJudges(validateInterpretation(proposal, req), req);
    const context = strandContext(false).priorContext;
    const current = (index: number): CurrentCuInput => ({ cuId: req.units[index].cuId, sourceTurnId: index < 3 ? USER_TURN : ASSISTANT_TURN, sourceRole: req.units[index].speaker, committedText: req.units[index].text, ordinalWithinTurn: index < 3 ? index : 0 });
    const ask = async (index: number, focusRequest: Partial<FocusResolutionRequest> = {}) => {
      const input = { sessionId: SESSION, currentCu: current(index), priorContext: { ...context, ...focusRequest } };
      const proposed = await judges.focus.propose({ currentCu: input.currentCu, ...input.priorContext } as FocusResolutionRequest);
      return { proposed, verdict: validateFocusResolutionProposal(proposed, input) };
    };

    const greeting = await ask(0);
    expect(greeting.proposed.attention).toEqual({ kind: 'NO_INDEPENDENT_FOCUS', existingFocusCandidateId: null, groundingAnchor: null, reason: 'INCIDENTAL_OR_SUBORDINATE' });
    expect(greeting.verdict).toMatchObject({ outcome: 'VALID', repairs: [] });

    const started = await ask(1);
    expect(started.proposed.attention).toEqual({ kind: 'START_NEW_FOCUS', existingFocusCandidateId: null, groundingAnchor: { text: 'كورس الرسم', occurrence: 1 }, reason: 'DIRECT_SUBJECT' });
    expect(started.proposed.references).toEqual([{ anchor: { text: 'كورس الرسم', occurrence: 1 }, state: 'RESOLVED', resolvedHandleId: null, candidateHandleIds: [], newReference: true }]);
    expect(started.verdict).toMatchObject({ outcome: 'VALID', repairs: [] });

    // The committed spelling ("الشقة") is what is cited, not the model's ("الشقه").
    const attended = await ask(2);
    expect(attended.proposed.attention).toMatchObject({ kind: 'ATTEND_EXISTING_FOCUS', existingFocusCandidateId: F_MOVE, groundingAnchor: null });
    expect(attended.proposed.references).toEqual([{ anchor: { text: 'موضوع الشقة', occurrence: 1 }, state: 'RESOLVED', resolvedHandleId: H_MOVE, candidateHandleIds: [], newReference: false }]);
    expect(attended.verdict).toMatchObject({ outcome: 'VALID', repairs: [] });

    // A unit the interpretation did not read at all is the frozen "uncertain" shape.
    const unread = await judges.focus.propose({ currentCu: { ...current(0), cuId: cu(90) }, ...context } as FocusResolutionRequest);
    expect(unread).toEqual({ functions: ['FUNCTION_UNRESOLVED'], sequencePosition: 'UNMARKED', targetCuId: null, references: [], claimAttributions: [], attention: { kind: 'NO_INDEPENDENT_FOCUS', existingFocusCandidateId: null, groundingAnchor: null, reason: 'UNRESOLVED_ATTENTION' } });
    expect(validateFocusResolutionProposal(unread, { sessionId: SESSION, currentCu: current(0), priorContext: context })).toMatchObject({ outcome: 'VALID', repairs: [] });
  });

  it('carries a reply pointer only to a unit the chain already holds, and coerces a reason that does not belong to the kind', async () => {
    const req = request(units('إيه رأيك في مشروع المكتبة؟', { assistant: 'مشروع المكتبة فكرته حلوة' }));
    const proposal = answer([
      reading('U1', { kind: 'NEW', ref: 'N1', reason: 'INCIDENTAL_OR_SUBORDINATE', quote: 'مشروع المكتبة' }, { functions: ['ASK'] }),
      reading('U2', { kind: 'NEW', ref: 'N1', reason: 'DIRECT_SUBJECT', quote: 'مشروع المكتبة', owner: 'PROPOSED' }, { position: 'RESPONSIVE', replyTo: 'U1' }),
    ], [subject('N1')]);
    const walked = await walkItem(req, proposal);
    expect(walked.repairs).toEqual([]);
    expect(walked.attention).toEqual(['START_NEW_FOCUS', 'ATTEND_EXISTING_FOCUS']);
    const judges = interpretationJudges(validateInterpretation(proposal, req), req);
    const first = await judges.focus.propose({ currentCu: { cuId: cu(1), sourceTurnId: USER_TURN, sourceRole: 'USER', committedText: req.units[0].text, ordinalWithinTurn: 0 }, ...EMPTY_CONTEXT.priorContext } as FocusResolutionRequest);
    expect(first.attention.reason).toBe('DIRECT_SUBJECT');
  });
});

describe('interpretationJudges: whole walks through the real chain', () => {
  it('a greeting, addressing QANDEEL and QANDEEL\'s own reply are no topic and no focus', async () => {
    const req = request(units('صباح الخير يا قنديل', 'سامعني كويس؟', { assistant: 'صباح النور، سامعك تمام' }));
    const walked = await walkItem(req, answer([reading('U1', {}, { functions: ['ACKNOWLEDGE'] }), reading('U2', {}, { functions: ['ASK'] }), reading('U3', { owner: 'PROPOSED' }, { functions: ['ACKNOWLEDGE'], position: 'RESPONSIVE', replyTo: 'U2' })]));
    expect(walked.attention).toEqual(['NO_INDEPENDENT_FOCUS', 'NO_INDEPENDENT_FOCUS', 'NO_INDEPENDENT_FOCUS']);
    expect(walked.outcomes).toEqual(['NO_THREAD_ACTION', 'NO_THREAD_ACTION', 'NO_THREAD_ACTION']);
    expect([walked.repairs, walked.holds]).toEqual([[], []]);
  });

  it('TE-01: a new subject the person selects is established at that unit, named, and QANDEEL\'s reply attends it', async () => {
    const req = request(units('عايز أتكلم معاك عن ورشة النجارة اللي ناوي أفتحها', { assistant: 'حلو، الورشة هتبقى فين؟' }));
    const walked = await walkItem(req, answer(
      [about('U1', 'NEW', 'N1', 'ورشه النجاره'), about('U2', 'NEW', 'N1', 'الورشة', { functions: ['ASK'], position: 'RESPONSIVE', replyTo: 'U1' })],
      [subject('N1', { isTopic: true, path: 'TE-01', evidence: ['U1'], selectionQuote: 'عايز اتكلم معاك عن ورشة النجارة', name: 'ورشة النجارة', gist: 'ورشة نجارة ناوي يفتحها.' })],
    ));
    expect(walked.outcomes).toEqual(['ESTABLISH_NEW', 'ATTEND_EXISTING']);
    expect(walked.threads).toEqual([newThread(1), newThread(1)]);
    expect(walked.steps[0].understanding).toEqual({ threadId: newThread(1), topicName: 'ورشة النجارة', relations: [] });
    expect([walked.repairs, walked.holds]).toEqual([[], []]);
  });

  it('TE-02: sustained attention establishes at the unit where the cited evidence is complete, never earlier', async () => {
    const req = request(units('بقالي شهر بتمرن جري كل يوم الصبح', 'والجري ده غير نومي وأكلي خالص', { assistant: 'واضح إن الجري فرق معاك' }));
    const walked = await walkItem(req, answer(
      [about('U1', 'NEW', 'N1', 'بتمرن جري'), about('U2', 'NEW', 'N1', 'الجري', { functions: ['ELABORATE'] }), about('U3', 'NEW', 'N1', 'الجري', { position: 'RESPONSIVE', replyTo: 'U2' })],
      [subject('N1', { isTopic: true, path: 'TE-02', evidence: ['U1', 'U2'], name: 'تمرين الجري' })],
    ));
    expect(walked.outcomes).toEqual(['NO_THREAD_ACTION', 'ESTABLISH_NEW', 'ATTEND_EXISTING']);
    expect(walked.threads).toEqual([null, newThread(1), newThread(1)]);
    expect(walked.steps[1].understanding?.topicName).toBe('تمرين الجري');
    expect([walked.repairs, walked.holds]).toEqual([[], []]);
  });

  it('TE-03: a return after the conversation moved elsewhere establishes at the return', async () => {
    const req = request(units('امتحان القيادة قرب', 'بالمناسبة أختي جاية تزورنا الأسبوع الجاي', 'بس برجع لامتحان القيادة، خايف منه'));
    const walked = await walkItem(req, answer(
      [about('U1', 'NEW', 'N1', 'امتحان القيادة'), about('U2', 'NEW', 'N2', 'أختي جاية تزورنا'), about('U3', 'NEW', 'N1', 'لامتحان القياده', { functions: ['RECALL'] })],
      [subject('N1', { isTopic: true, path: 'TE-03', evidence: ['U1', 'U3'], name: 'امتحان القيادة' }), subject('N2')],
    ));
    expect(walked.attention).toEqual(['START_NEW_FOCUS', 'START_NEW_FOCUS', 'ATTEND_EXISTING_FOCUS']);
    expect(walked.outcomes).toEqual(['NO_THREAD_ACTION', 'NO_THREAD_ACTION', 'ESTABLISH_NEW']);
    expect(walked.threads[2]).toBe(newThread(1));
    expect([walked.repairs, walked.holds]).toEqual([[], []]);
  });

  it('a return to a known topic in OTHER words joins that topic instead of founding a second one', async () => {
    const req = request(units('الزرع اللي ورا البيت محتاج يتروى كل يوم', 'وناوي أزود فيه ورد'), { topics: [GARDEN, TRIP] });
    const walked = await walkItem(req, answer(
      [about('U1', 'TOPIC', 'T1', 'الزرع اللي ورا البيت'), about('U2', 'TOPIC', 'T1', null, { functions: ['ELABORATE'] })],
    ), EMPTY_CONTEXT, [GARDEN_DOSSIER, TRIP_DOSSIER]);
    expect(walked.attention).toEqual(['START_NEW_FOCUS', 'ATTEND_EXISTING_FOCUS']);
    expect(walked.outcomes).toEqual(['ACTIVATE_EXISTING_IN_SESSION', 'ATTEND_EXISTING']);
    expect(walked.threads).toEqual([T_GARDEN, T_GARDEN]);
    expect(walked.steps[0].decision.priorIdentityEvidence).toEqual([{ cuId: OLD_CU, exactSurface: 'الجنينة' }]);
    expect([walked.repairs, walked.holds]).toEqual([[], []]);
  });

  it('the same return, said as a new subject that IS the known topic (sameAs), binds the same way', async () => {
    const req = request(units('رجعت أهتم بالورد والشجر تاني'), { topics: [GARDEN] });
    const walked = await walkItem(req, answer([about('U1', 'NEW', 'N1', 'الورد والشجر')], [subject('N1', { sameAs: 'T1', isTopic: true, path: 'TE-01', evidence: ['U1'] })]), EMPTY_CONTEXT, [GARDEN_DOSSIER]);
    expect(walked.outcomes).toEqual(['ACTIVATE_EXISTING_IN_SESSION']);
    expect(walked.threads).toEqual([T_GARDEN]);
    expect(walked.holds).toEqual([]);
  });

  it('a new matter beside a similar known topic stays separate: it is established as its own Thread', async () => {
    const req = request(units('عايز أحكيلك عن جنينة المدرسة اللي بنزرعها مع الولاد'), { topics: [GARDEN] });
    const walked = await walkItem(req, answer(
      [about('U1', 'NEW', 'N1', 'جنينة المدرسة')],
      [subject('N1', { isTopic: true, path: 'TE-01', evidence: ['U1'], selectionQuote: 'عايز أحكيلك عن جنينة المدرسة', name: 'جنينة المدرسة', related: [{ topic: 'T1', relation: 'RELATED' }] })],
    ), EMPTY_CONTEXT, [GARDEN_DOSSIER]);
    expect(walked.outcomes).toEqual(['ESTABLISH_NEW']);
    expect(walked.threads).toEqual([newThread(1)]);
    expect(walked.threads[0]).not.toBe(T_GARDEN);
    expect(walked.holds).toEqual([]);
  });

  it('a subject the interpretation cannot place between two known topics is held as ambiguous, never guessed', async () => {
    const req = request(units('الموضوع ده لسه شاغلني'), { topics: [GARDEN, TRIP] });
    const walked = await walkItem(req, answer([about('U1', 'NEW', 'N1')], [subject('N1', { unsureBetween: ['T2', 'T1'], isTopic: true, path: 'TE-01', evidence: ['U1'] })]), EMPTY_CONTEXT, [GARDEN_DOSSIER, TRIP_DOSSIER]);
    expect(walked.outcomes).toEqual(['IDENTITY_AMBIGUOUS']);
    expect(walked.threads).toEqual([null]);
    expect(walked.steps[0].decision.candidateThreadIds).toEqual([T_GARDEN, T_TRIP]);
  });

  it('a unit about a topic this conversation already holds attends its focus, whatever words pointed at it', async () => {
    const req = strandRequest(units('العفش لسه في الكراتين', { assistant: 'طيب والنقل نفسه خلص؟' }), true);
    const walked = await walkItem(req, answer([
      about('U1', 'TOPIC', 'T9', 'العفش لسه في الكراتين'),
      about('U2', 'STRAND', 'S1', 'النقل', { functions: ['ASK'], position: 'RESPONSIVE', replyTo: 'U1' }),
    ]), strandContext(true));
    expect(walked.attention).toEqual(['ATTEND_EXISTING_FOCUS', 'ATTEND_EXISTING_FOCUS']);
    expect(walked.outcomes).toEqual(['ATTEND_EXISTING', 'ATTEND_EXISTING']);
    expect(walked.threads).toEqual([T_MOVE, T_MOVE]);
    expect([walked.repairs, walked.holds]).toEqual([[], []]);
  });

  it('an open strand the interpretation now recognises as a known topic is bound to it, citing this unit and the topic\'s own evidence', async () => {
    const req = strandRequest(units('أصل الشقة الجديدة فيها جنينة صغيرة وهي دي اللي كنت بحكيلك عنها'), false, [GARDEN]);
    const walked = await walkItem(req, answer([about('U1', 'STRAND', 'S1')], [subject('S1', { sameAs: 'T1', evidence: ['U1', 'P1'] })]), strandContext(false), [GARDEN_DOSSIER]);
    expect(walked.attention).toEqual(['ATTEND_EXISTING_FOCUS']);
    expect(walked.outcomes).toEqual(['ACTIVATE_EXISTING_IN_SESSION']);
    expect(walked.threads).toEqual([T_GARDEN]);
    expect([walked.repairs, walked.holds]).toEqual([[], []]);
  });

  it('a subject only QANDEEL raised is never established: it stays an open strand', async () => {
    const req = request(units('النهارده كان يوم عادي', { assistant: 'يمكن تحب تبدأ مشروع تربية نحل' }));
    const walked = await walkItem(req, answer(
      [reading('U1'), about('U2', 'NEW', 'N1', 'مشروع تربية نحل', { position: 'RESPONSIVE', replyTo: 'U1' })],
      [subject('N1', { isTopic: true, path: 'TE-02', evidence: ['U1', 'U2'], name: 'تربية النحل' })],
    ));
    expect(walked.attention).toEqual(['NO_INDEPENDENT_FOCUS', 'START_NEW_FOCUS']);
    expect(walked.outcomes).toEqual(['NO_THREAD_ACTION', 'NO_THREAD_ACTION']);
    expect(walked.threads).toEqual([null, null]);
    expect(walked.steps.every((step) => step.understanding === null)).toBe(true);
  });

  it('a subject not yet a topic is kept as a strand without a Thread', async () => {
    const req = request(units('شفت فيلم حلو امبارح'));
    const walked = await walkItem(req, answer([about('U1', 'NEW', 'N1', 'فيلم حلو')], [subject('N1')]));
    expect(walked.attention).toEqual(['START_NEW_FOCUS']);
    expect(walked.outcomes).toEqual(['NO_THREAD_ACTION']);
    expect(walked.holds).toEqual([]);
  });

  it('several matters in ONE turn, each read as its own subject, become several topics: nothing in the chain limits a turn to one', async () => {
    const req = request(units('النهارده كان يوم طويل', 'عايز أحكيلك عن عربيتي اللي عطلت', 'وكمان عايز رأيك في كورس المحاسبة', 'وعايز أتكلم عن خلافي مع جاري',
      { assistant: 'نبدأ بالعربية؟' }));
    const walked = await walkItem(req, answer(
      [reading('U1'), about('U2', 'NEW', 'N1', 'عربيتي اللي عطلت'), about('U3', 'NEW', 'N2', 'كورس المحاسبة'), about('U4', 'NEW', 'N3', 'خلافي مع جاري'),
        about('U5', 'NEW', 'N1', 'بالعربية', { functions: ['ASK'], position: 'RESPONSIVE', replyTo: 'U2' })],
      [subject('N1', { isTopic: true, path: 'TE-01', evidence: ['U2'], selectionQuote: 'عايز أحكيلك عن عربيتي', name: 'عطل العربية' }),
        subject('N2', { isTopic: true, path: 'TE-01', evidence: ['U3'], selectionQuote: 'عايز رأيك في كورس المحاسبة', name: 'كورس المحاسبة' }),
        subject('N3', { isTopic: true, path: 'TE-01', evidence: ['U4'], selectionQuote: 'عايز أتكلم عن خلافي مع جاري', name: 'الخلاف مع الجار' })],
    ));
    expect(walked.attention).toEqual(['NO_INDEPENDENT_FOCUS', 'START_NEW_FOCUS', 'START_NEW_FOCUS', 'START_NEW_FOCUS', 'ATTEND_EXISTING_FOCUS']);
    expect(walked.outcomes).toEqual(['NO_THREAD_ACTION', 'ESTABLISH_NEW', 'ESTABLISH_NEW', 'ESTABLISH_NEW', 'REOPEN_EXISTING']);
    expect(walked.threads).toEqual([null, newThread(2), newThread(3), newThread(4), newThread(2)]);
    expect(new Set(walked.threads.slice(1, 4)).size).toBe(3);
    expect([walked.repairs, walked.holds, walked.declines]).toEqual([[], [], []]);
  });

  it('an establishment the interpretation read that the chain is never offered is named by its closed reason, not passed in silence', async () => {
    // TE-03 without a departure: the return is not proven.
    const noReturn = request(units('امتحان القيادة قرب', 'وخايف من امتحان القيادة ده'));
    const first = await walkItem(noReturn, answer(
      [about('U1', 'NEW', 'N1', 'امتحان القيادة'), about('U2', 'NEW', 'N1', 'امتحان القيادة', { functions: ['ELABORATE'] })],
      [subject('N1', { isTopic: true, path: 'TE-03', evidence: ['U1', 'U2'], name: 'امتحان القيادة' })],
    ));
    expect(first.outcomes).toEqual(['NO_THREAD_ACTION', 'NO_THREAD_ACTION']);
    expect([first.holds, first.declines]).toEqual([[], ['EST_DECLINED_RETURN_NOT_PROVEN']]);
    // Established: nothing is declined.
    const established = await walkItem(request(units('عايز أتكلم معاك عن ورشة النجارة')), answer([about('U1', 'NEW', 'N1', 'ورشة النجارة')],
      [subject('N1', { isTopic: true, path: 'TE-01', evidence: ['U1'], selectionQuote: 'عايز أتكلم معاك عن ورشة النجارة', name: 'ورشة النجارة' })]));
    expect([established.outcomes, established.declines]).toEqual([['ESTABLISH_NEW'], []]);
  });

  it('one unusable proposal costs only itself: its neighbour is still established', async () => {
    const req = request(units('عايز أتكلم عن مذاكرة الماجستير', 'وحاجة تانية كده'));
    const walked = await walkItem(req, answer(
      [about('U1', 'NEW', 'N1', 'مذاكرة الماجستير'), { ...about('U2', 'NEW', 'N2'), position: 'SIDEWAYS' as 'UNMARKED' }],
      [subject('N1', { isTopic: true, path: 'TE-01', evidence: ['U1'], selectionQuote: 'عايز أتكلم عن مذاكرة الماجستير', name: 'مذاكرة الماجستير' }), subject('N2', { isTopic: true, path: null })],
    ));
    expect(walked.outcomes).toEqual(['ESTABLISH_NEW', 'NO_THREAD_ACTION']);
    expect(walked.attention).toEqual(['START_NEW_FOCUS', 'NO_INDEPENDENT_FOCUS']);
  });

  it('an unusable envelope leaves every unit uncertain and the chain intact', async () => {
    const req = request(units('أي كلام', 'وكلام تاني'));
    const walked = await walkItem(req, null);
    expect(walked.attention).toEqual(['NO_INDEPENDENT_FOCUS', 'NO_INDEPENDENT_FOCUS']);
    expect(walked.outcomes).toEqual(['NO_THREAD_ACTION', 'NO_THREAD_ACTION']);
    expect([walked.repairs, walked.holds]).toEqual([[], []]);
  });

  it('reads English the same way', async () => {
    const req = request(units('I want to talk about my pottery class', { assistant: 'Tell me about the pottery class.' }), { topics: [GARDEN] });
    const walked = await walkItem(req, answer(
      [about('U1', 'NEW', 'N1', 'My Pottery class'), about('U2', 'NEW', 'N1', 'the pottery class', { functions: ['REQUEST'], position: 'RESPONSIVE', replyTo: 'U1' })],
      [subject('N1', { isTopic: true, path: 'TE-01', evidence: ['U1'], selectionQuote: 'I want to talk about my pottery class', name: 'Pottery class' })],
    ), EMPTY_CONTEXT, [GARDEN_DOSSIER]);
    expect(walked.outcomes).toEqual(['ESTABLISH_NEW', 'ATTEND_EXISTING']);
    expect(walked.steps[0].understanding?.topicName).toBe('Pottery class');
    expect([walked.repairs, walked.holds]).toEqual([[], []]);
  });
});

describe('interpretationJudges: strands that are ONE matter are read together (Stage 2 semantic completion, P-3)', () => {
  it('a new subject the interpretation says CONTINUES an open strand attends that strand, and the two units together establish it', async () => {
    const req = strandRequest(units('والشقة الجديدة دي بقى إيجارها غالي أوي عليا'), false);
    const walked = await walkItem(req, answer([about('U1', 'NEW', 'N1', 'الشقه الجديده')],
      [subject('N1', { continues: 'S1', isTopic: true, path: 'TE-02', evidence: ['P1', 'U1'], name: 'النقل للشقة الجديدة', gist: 'النقل لشقة جديدة متعب وإيجارها غالي.' })]), strandContext(false));
    expect(walked.attention).toEqual(['ATTEND_EXISTING_FOCUS']);
    expect(walked.threads).toEqual([T_MOVE]);
    expect(walked.declines).toEqual([]);
  });

  it('a new subject opened by a unit read as an ELABORATION of a unit on an open strand goes on with that strand, unnamed', async () => {
    const req = strandRequest(units('أصل العفش كله لسه متكرتن'), false);
    const walked = await walkItem(req, answer([about('U1', 'NEW', 'N1', 'العفش', { position: 'FOLLOW_UP', replyTo: 'P1', subject: { kind: 'NEW', ref: 'N1', reason: 'SUBSTANTIVE_ELABORATION', quote: 'العفش', owner: 'STATED' } })],
      [subject('N1')]), strandContext(false));
    expect(walked.attention).toEqual(['ATTEND_EXISTING_FOCUS']);
    expect(walked.threads).toEqual([null]);
  });

  it('an unrelated matter is NOT forced onto the open strand: it starts its own', async () => {
    const req = strandRequest(units('عايز أحكيلك عن كورس الرسم اللي بدأته'), false);
    const walked = await walkItem(req, answer([about('U1', 'NEW', 'N1', 'كورس الرسم')], [subject('N1')]), strandContext(false));
    expect(walked.attention).toEqual(['START_NEW_FOCUS']);
  });
});
