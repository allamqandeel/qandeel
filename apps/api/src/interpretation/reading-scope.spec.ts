import type { PriorContext } from '../conversational-focus/conversational-focus.types';
import { buildInterpretationRequest, planConversation, showsMore } from './interpretation-request-builder';
import { READING_SCOPE, readingScope, unitTokens, type ScopedUnit } from './reading-scope';
import { LOOK_BACK_INSTRUCTION, readingRequest } from './reading';

// Every sentence here is synthetic.
const WORDS = 'كنت قاعد بفكر في اللي حصل وحسيت إن اليوم كان طويل شوية والجو حر';
const unit = (index: number, rest: Partial<ScopedUnit> = {}): ScopedUnit => ({ cuId: `c${index}`, speaker: index % 2 === 0 ? 'USER' : 'ASSISTANT', text: `${WORDS} ${index}`, strandRef: null, settled: true, ...rest });
const conversation = (count: number, change: Record<number, Partial<ScopedUnit>> = {}): ScopedUnit[] => Array.from({ length: count }, (_, index) => unit(index, change[index]));
const near = (units: readonly ScopedUnit[], from: number): number => units.slice(from).reduce((sum, item) => sum + unitTokens(item.text), 0);

describe('readingScope: what of a long conversation one reading is shown', () => {
  it('shows a short conversation whole, with nothing marked or left out', () => {
    expect(readingScope(conversation(20), ['c1'], 'الجو')).toEqual({ nearFrom: 0, unsettled: [], recalled: [], unsettledLeftOut: 0 });
  });

  it('keeps one size however long the conversation is', () => {
    for (const count of [400, 1000, 6000]) {
      const units = conversation(count, Object.fromEntries(Array.from({ length: count / 2 }, (_, index) => [index, { settled: false }])));
      const scope = readingScope(units, units.slice(0, 200).map((item) => item.cuId), WORDS);
      expect(near(units, scope.nearFrom)).toBeGreaterThanOrEqual(READING_SCOPE.nearTokens - 200);
      expect(near(units, scope.nearFrom)).toBeLessThanOrEqual(READING_SCOPE.nearTokens + READING_SCOPE.stepTokens + 400);
      expect([...scope.recalled, ...scope.unsettled].reduce((sum, index) => sum + unitTokens(units[index].text), 0)).toBeLessThanOrEqual(READING_SCOPE.recalledTokens + READING_SCOPE.unsettledTokens);
    }
  });

  it('moves the beginning in steps and never backwards, always at a turn of the person', () => {
    const starts = Array.from({ length: 300 }, (_, index) => readingScope(conversation(200 + 2 * index), [], '').nearFrom);
    expect(starts.every((start, index) => start % 2 === 0 && (index === 0 || start >= starts[index - 1]))).toBe(true);
    // Most requests begin where the one before them began.
    expect(starts.filter((start, index) => index > 0 && start !== starts[index - 1]).length).toBeLessThan(starts.length / 6);
  });

  it('brings back what the words or the search point to, however old, and never twice', () => {
    const units = conversation(2000, { 6: { text: 'جدتي كانت بتعمل مربى التين في الصيف' }, 40: { text: 'كان عندنا مركب خشب صغير' } });
    const scope = readingScope(units, ['c40'], 'فاكر مربى التين؟');
    expect(scope.recalled).toEqual(expect.arrayContaining([6, 40]));
    expect(scope.recalled.every((index) => index < scope.nearFrom)).toBe(true);
    expect(scope.unsettled.some((index) => scope.recalled.includes(index))).toBe(false);
  });

  it('shows what is still open, the strands these words touch first, and counts what has no room', () => {
    const open = Object.fromEntries(Array.from({ length: 200 }, (_, index) => [index * 2, { settled: false, strandRef: `S${index}` }]));
    const units = conversation(2000, { ...open, 10: { settled: false, strandRef: 'S-old', text: 'ورشة نادر فيها حاجة مقلقاني' }, 12: { settled: false, strandRef: 'S-old' } });
    const scope = readingScope(units, [], 'ورشة نادر');
    expect([...scope.recalled, ...scope.unsettled]).toEqual(expect.arrayContaining([10, 12]));
    expect(scope.unsettledLeftOut + scope.unsettled.length + scope.recalled.filter((index) => !units[index].settled).length).toBe(200 + 1 - 1);
  });
});

describe('the request of a long conversation', () => {
  const COUNT = 600;
  const PRIOR: PriorContext = {
    priorCus: Array.from({ length: COUNT }, (_, index) => ({ cuId: `c${index}`, sourceTurnId: `t${index}`, sourceRole: index % 2 === 0 ? 'USER' : 'ASSISTANT', committedText: index === 4 ? 'مربى التين بتاعة جدتي' : `${WORDS} ${index}`,
      ordinalWithinTurn: 0, functions: index === 8 ? ['FUNCTION_UNRESOLVED'] : ['INFORM_REPORT'], sequencePosition: 'UNMARKED', targetCuId: null })) as unknown as PriorContext['priorCus'],
    referenceHandles: [{ handleId: 'h-jam', grounding: [{ cuId: 'c4', exactSurface: 'مربى التين' }] }, { handleId: 'h-far', grounding: [{ cuId: 'c20', exactSurface: 'اليوم' }] }],
    focusCandidates: [{ focusCandidateId: 'f-jam', groundingHandleIds: ['h-jam'], priorGroundingCuIds: ['c4'] }, { focusCandidateId: 'f-far', groundingHandleIds: ['h-far'], priorGroundingCuIds: ['c20'] }],
    currentFocusCandidateId: null,
  };
  const input = (text: string) => ({
    sequence: [{ cuId: 'u1', sourceTurnId: 'now', sourceRole: 'USER' as const, committedText: text, ordinalWithinTurn: 0 }], priorContext: PRIOR,
    focusAttentionHistory: [{ cuId: 'c4', attentionKind: 'START_NEW_FOCUS' as const, attentionReason: 'DIRECT_SUBJECT' as const, emergingFocusId: 'f-jam' }, { cuId: 'c20', attentionKind: 'START_NEW_FOCUS' as const, attentionReason: 'DIRECT_SUBJECT' as const, emergingFocusId: 'f-far' }],
    focusThreadBindings: [{ emergingFocusId: 'f-jam', threadId: 't-jam' }, { emergingFocusId: 'f-far', threadId: 't-far' }],
  });
  const topic = (threadId: string) => ({ threadId, name: threadId, gist: null, lastAliveAt: null, inSession: true, foundBy: [] });

  it('asks for the topics the shown conversation is about, and for no other of its topics', () => {
    expect([...planConversation({ ...input('رجعت أفكر في مربى التين'), foundThreads: [] }).neededThreads]).toEqual(['t-jam']);
    expect([...planConversation({ ...input('الجو'), foundThreads: ['t-far'] }).neededThreads]).toContain('t-far');
  });

  it('marks the earlier parts, says what is not shown, and keeps every word of the person for the server\'s own checks', () => {
    const request = buildInterpretationRequest({ ...input('رجعت أفكر في مربى التين'), worldTopics: [topic('t-jam')] });
    expect(request.episode.find((prior) => prior.cuId === 'c4')).toMatchObject({ ref: 'P5', earlierPart: 'RECALLED' });
    expect(request.episode.find((prior) => prior.cuId === 'c8')).toMatchObject({ earlierPart: 'UNSETTLED' });
    expect(request.partial!.unitsLeftOut).toBe(COUNT - request.episode.length);
    expect(request.partial!.personWords.length + request.episode.filter((prior) => prior.speaker === 'USER').length).toBe(COUNT / 2);
    expect(request.topics.map((shown) => shown.threadId)).toEqual(['t-jam']);
  });

  it('opens with the conversation, marks where the next request repeats it, and lets Luna look back only here', () => {
    const request = buildInterpretationRequest({ ...input('الجو'), worldTopics: [] });
    const asked = readingRequest({ context: request, sources: [{ speaker: 'USER', text: 'الجو', heardUnsurely: [] }], mayLookBack: true }, 100);
    const last = request.episode[request.episode.length - 1];
    expect(asked.reusableTo!.map((end) => asked.data.slice(end - 1, end))).toEqual(['}', '}', '}']);
    expect(asked.data.slice(0, asked.reusableTo![2])).toContain(last.text);
    // The same beginning, one exchange later: everything up to the end of this request's conversation is said again.
    const later = { ...request, episode: [...request.episode, { ...last, ref: 'P601', speaker: 'USER' as const, text: 'كمان' }, { ...last, ref: 'P602', text: 'طيب' }] };
    const next = readingRequest({ context: later, sources: [{ speaker: 'USER', text: 'تمام', heardUnsurely: [] }] }, 100);
    expect(next.data.slice(0, asked.reusableTo![2])).toBe(asked.data.slice(0, asked.reusableTo![2]));
    expect(next.reusableTo).toContain(asked.reusableTo![2]);
    expect(asked.instructions).toContain(LOOK_BACK_INSTRUCTION);
    expect(next.instructions).not.toContain('lookFor');
    expect(asked.data).toContain('"notShown"');
  });

  it('a second reading is worth asking only when it shows something more', () => {
    const before = buildInterpretationRequest({ ...input('الجو'), worldTopics: [] });
    expect(showsMore(before, before)).toBe(false);
    expect(showsMore(buildInterpretationRequest({ ...input('الجو'), lookFor: 'مربى التين', worldTopics: [] }), before)).toBe(true);
  });
});
