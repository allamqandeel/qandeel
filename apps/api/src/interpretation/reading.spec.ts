import { InterpretationRuntime, type InterpretationContextInput, type InterpretationGate, type ReadingInput } from './interpretation-runtime';
import { anchorsOf, numbered, READING_INSTRUCTIONS, READING_PROMPT_VERSION, READING_SCHEMA, readingRequest, type ReadingProposal } from './reading';
import type { StructuredBrainRequest } from '../model-router/structured-brain-client';

// Synthetic sentences only; no provider.
const TOLD = 'بدأت شغل جديد في الهيئة. وعلى فكرة أختي منى مش في السعودية، هي في الكويت.';
const REPLY = 'مبروك الشغل!';
const unit = (n: number, speaker: 'USER' | 'ASSISTANT', text: string | null, subject: object = { kind: 'NONE', ref: null, reason: 'INCIDENTAL_OR_SUBORDINATE', quote: null, owner: 'STATED' }) =>
  ({ unit: `U${n}`, speaker, text, occurrence: 1, functions: ['INFORM_REPORT'], position: 'UNMARKED', replyTo: null, subject });
const answer = (units: unknown[], knownUpdates: unknown[] = []): ReadingProposal =>
  ({ units, subjects: [], topicUpdates: [], topicCorrection: null, correctionAnswer: null, knownUpdates }) as unknown as ReadingProposal;
const U1 = 'بدأت شغل جديد في الهيئة.';
const U2 = 'وعلى فكرة أختي منى مش في السعودية، هي في الكويت.';

function setup(answers: ReadingProposal[], doubtful = false, over: readonly string[] = []) {
  const asked: StructuredBrainRequest[] = [];
  const calls: { name: string; body: Record<string, unknown> }[] = [];
  const rpc = async (name: string, body: Record<string, unknown>) => {
    calls.push({ name, body });
    if (name === 'server_read_interpretation_earlier_v1') return [
      { kind: 'MEMORY', item_id: 'mem-ksa', focus_id: null, content: 'أختي منى عايشة في السعودية.', item_at: null, unit_ids: null },
      { kind: 'MEMORY', item_id: 'mem-ksa-2', focus_id: null, content: 'منى أختي مسافرة السعودية.', item_at: null, unit_ids: null },
      { kind: 'MEMORY', item_id: 'mem-job', focus_id: null, content: 'بشتغل في مكتب.', item_at: null, unit_ids: null }].map((row) => ({ ...row, ended: over.includes(row.item_id) }));
    if (name === 'server_turn_supply_v1') return ['mem-ksa'];
    if (name === 'server_preview_heard_unsurely_v1') return doubtful ? (body.p_units as { ref: string }[]).map((u) => ({ ref: u.ref, words: ['مكتب'] })) : [];
    if (name === 'server_apply_read_updates_v1') return 'APPLIED';
    return [];
  };
  let n = 0;
  const provider = { interpret: jest.fn(), ask: jest.fn(async (request: StructuredBrainRequest) => { asked.push(request); return answers[Math.min(n++, answers.length - 1)]; }) };
  const runtime = new InterpretationRuntime({ rpc } as never, {} as InterpretationGate, null,
    () => ({ provider: provider as never, providerName: 'FAKE', providerModel: 'fake', promptVersion: 'isr-01-interpretation-v8', reasoningEffort: 'low' }), 40);
  return { runtime, provider, asked, calls };
}
const base = { userId: 'user', sessionId: 'session', sourceTurnId: 'turn-1', priorContext: { priorCus: [], referenceHandles: [], focusCandidates: [], currentFocusCandidateId: null }, focusAttentionHistory: [], focusThreadBindings: [] };
const input: ReadingInput = { ...base, sources: [
  { turnId: 'turn-1', cu: { cuId: 'turn-1', sourceTurnId: 'turn-1', sourceRole: 'USER', committedText: TOLD, ordinalWithinTurn: 0 } },
  { turnId: 'turn-2', cu: { cuId: 'turn-2', sourceTurnId: 'turn-2', sourceRole: 'ASSISTANT', committedText: REPLY, ordinalWithinTurn: 0 } }] };
const committed = (texts: [string, 'USER' | 'ASSISTANT'][]): InterpretationContextInput => ({ ...base,
  sequence: texts.map(([committedText, sourceRole], index) => ({ cuId: `cu-${index + 1}`, sourceTurnId: sourceRole === 'USER' ? 'turn-1' : 'turn-2', sourceRole, committedText, ordinalWithinTurn: index })),
  unitSpans: [{ cuId: 'cu-1', turnId: 'turn-1', spanStart: 0, spanEnd: 5 }, { cuId: 'cu-2', turnId: 'turn-1', spanStart: 6, spanEnd: 9 }] });

describe('a conversation longer than one reading shows: looking back (R3 WP4-B)', () => {
  const words = 'كنت قاعد بفكر في اللي حصل وحسيت إن اليوم كان طويل شوية والجو حر';
  const long: ReadingInput = { ...input, priorContext: { ...base.priorContext, priorCus: Array.from({ length: 600 }, (_, index) => ({ cuId: `c${index}`, sourceTurnId: `t${index}`, sourceRole: index % 2 === 0 ? 'USER' : 'ASSISTANT',
    committedText: index === 4 ? 'مربى التين بتاعة جدتي' : `${words} ${index}`, ordinalWithinTurn: 0, functions: ['INFORM_REPORT'], sequencePosition: 'UNMARKED', targetCuId: null })) as never } };
  const whole = answer([unit(1, 'USER', U1), unit(2, 'USER', U2), unit(3, 'ASSISTANT', null)]);

  it('reads once when Luna asks for nothing, and never offers looking back in a short conversation', async () => {
    const { runtime, asked } = setup([{ ...whole, lookFor: null }]);
    await runtime.read(long);
    expect(asked).toHaveLength(1);
    expect(asked[0].instructions).toContain('lookFor');
    const short = setup([{ ...whole, lookFor: 'مربى التين' }]);
    await short.runtime.read(input);
    expect(short.asked).toHaveLength(1);
    expect(short.asked[0].instructions).not.toContain('lookFor');
  });

  it('reads once more with what it asked for when the search finds it, and never a third time', async () => {
    const { runtime, asked } = setup([{ ...whole, lookFor: 'مربى التين' }]);
    const read = await runtime.read(long);
    expect(asked).toHaveLength(2);
    expect(asked[0].data).not.toContain('مربى التين');
    expect(asked[1].data).toContain('مربى التين');
    expect(asked[1].instructions).not.toContain('lookFor');
    const finished = await read!.finish(committed([[U1, 'USER'], [U2, 'USER'], [REPLY, 'ASSISTANT']]));
    expect(finished!.item.lookedBack).toBe('READ_AGAIN');
    expect(finished!.item.request.episode.some((prior) => prior.cuId === 'c4')).toBe(true);
  });

  it('keeps the first answer when nothing more is found, or when the second reading fails', async () => {
    const nothing = setup([{ ...whole, lookFor: 'زرافة' }]);
    const read = await nothing.runtime.read(long);
    expect(nothing.asked).toHaveLength(1);
    expect((await read!.finish(committed([[U1, 'USER'], [U2, 'USER'], [REPLY, 'ASSISTANT']])))!.item.lookedBack).toBe('NOTHING_MORE');
    const failing = setup([{ ...whole, lookFor: 'مربى التين' }]);
    failing.provider.ask.mockImplementationOnce(async () => ({ ...whole, lookFor: 'مربى التين' })).mockImplementationOnce(async () => { throw new Error('TIMEOUT'); });
    const kept = await failing.runtime.read(long);
    expect((await kept!.finish(committed([[U1, 'USER'], [U2, 'USER'], [REPLY, 'ASSISTANT']])))!.item.validated.outcome).toBe('VALID');
  });
});

describe('the unified reading: one request finds the units and reads them', () => {
  it('is asked once with the exact words, whole; the answer gives the excerpts and the validated interpretation of the units cut from them', async () => {
    const { runtime, provider, asked } = setup([answer([unit(1, 'USER', U1), unit(2, 'USER', U2), unit(3, 'ASSISTANT', null)])]);
    const read = await runtime.read(input);
    expect(provider.ask).toHaveBeenCalledTimes(1);
    expect(provider.interpret).not.toHaveBeenCalled();
    expect(asked[0].data).toContain(TOLD);
    expect(asked[0].data).toContain('"sources"');
    expect(asked[0].data).not.toMatch(/turn-1|mem-ksa|"units"/u);
    expect(read!.anchors).toEqual([[{ text: U1, occurrence: 1 }, { text: U2, occurrence: 1 }], [{ text: REPLY, occurrence: 1 }]]);
    const finished = await read!.finish(committed([[U1, 'USER'], [U2, 'USER'], [REPLY, 'ASSISTANT']]));
    expect(finished!.item.validated.outcome).toBe('VALID');
    expect(finished!.item.validated.units.map((u) => u.cuId)).toEqual(['cu-1', 'cu-2', 'cu-3']);
    expect(finished!.item.binding.promptVersion).toBe(READING_PROMPT_VERSION);
    expect(provider.ask).toHaveBeenCalledTimes(1);
  });

  it('a correction and an ending are resolved to the stored facts it was shown; the same correction of two facts is one', async () => {
    const said = 'منى أختي عايشة في الكويت';
    const { runtime, calls } = setup([answer([unit(1, 'USER', U1), unit(2, 'USER', U2), unit(3, 'ASSISTANT', null)], [
      { item: 'E1', change: 'CORRECTED', unit: 'U2', statement: said, temporal: 'CURRENT' }, { item: 'E2', change: 'CORRECTED', unit: 'U2', statement: said, temporal: 'CURRENT' },
      { item: 'E3', change: 'ENDED', unit: 'U1', statement: null, temporal: null },
      { item: 'E9', change: 'ENDED', unit: 'U1', statement: null, temporal: null }, { item: 'E3', change: 'ENDED', unit: 'U3', statement: null, temporal: null }])]);
    const finished = await (await runtime.read(input))!.finish(committed([[U1, 'USER'], [U2, 'USER'], [REPLY, 'ASSISTANT']]));
    expect(finished!.updates.ended).toEqual(['mem-job']);
    expect(finished!.updates.corrected).toHaveLength(1);
    expect(finished!.updates.corrected[0]).toMatchObject({ memoryId: 'mem-ksa', alsoIds: ['mem-ksa-2'], statement: `${said}.`, temporal: 'CURRENT' });
    expect(await runtime.applyUpdates('user', 'turn-1', finished!.updates)).toBe('APPLIED');
    expect(calls.at(-1)!.body).toEqual({ p_user_id: 'user', p_turn_id: 'turn-1', p_updates: finished!.updates });
    // The facts the replies around the message were given are among what it is shown.
    expect(calls.find((c) => c.name === 'server_read_interpretation_earlier_v1')!.body.p_memory_ids).toEqual(['mem-ksa']);
  });

  it('Stage 6A: it sees which facts are over; a corrected one stays over unless they mean it is so again, or a record it replaces was not over', async () => {
    const correct = (item: string, statement: string, holdsAgain = false) => ({ item, change: 'CORRECTED', unit: 'U2', statement, temporal: 'PAST', holdsAgain });
    const read = async (updates: unknown[]) => {
      const { runtime, asked } = setup([answer([unit(1, 'USER', U1), unit(2, 'USER', U2), unit(3, 'ASSISTANT', null)], updates)], false, ['mem-ksa']);
      const finished = await (await runtime.read(input))!.finish(committed([[U1, 'USER'], [U2, 'USER'], [REPLY, 'ASSISTANT']]));
      return { asked: JSON.stringify(asked[0]), corrected: finished!.updates.corrected.map(({ memoryId, alsoIds, holdsAgain }) => ({ memoryId, alsoIds, holdsAgain })) };
    };
    const over = await read([correct('E1', 'منى كانت في جدة')]);
    expect(over.asked.match(/ended[\\"]*:true/gu)).toHaveLength(1);
    expect(over.corrected).toEqual([{ memoryId: 'mem-ksa', alsoIds: [], holdsAgain: undefined }]);
    expect((await read([correct('E1', 'منى في جدة', true)])).corrected[0].holdsAgain).toBe(true);
    expect((await read([correct('E1', 'منى في جدة'), correct('E2', 'منى في جدة')])).corrected).toEqual([{ memoryId: 'mem-ksa', alsoIds: ['mem-ksa-2'], holdsAgain: true }]);
  });

  it('is told which words were heard uncertainly, and what the person said still takes effect', async () => {
    const { runtime, asked, calls } = setup([answer([unit(1, 'USER', U1), unit(2, 'USER', U2), unit(3, 'ASSISTANT', null)], [{ item: 'E3', change: 'ENDED', unit: 'U1', statement: null, temporal: null }])], true);
    const finished = await (await runtime.read(input))!.finish(committed([[U1, 'USER'], [U2, 'USER'], [REPLY, 'ASSISTANT']]));
    expect(JSON.stringify(asked[0])).toContain('heardUnsurely');
    expect(finished!.updates).toEqual({ corrected: [], ended: ['mem-job'] });
    // One read of the hearing for the whole message; no unit is refused or weakened for it.
    expect(calls.filter((c) => /hear/u.test(c.name)).map((c) => c.name)).toEqual(['server_preview_heard_unsurely_v1']);
    expect(finished!.item.request.units.every((u) => !u.hearingDoubtful)).toBe(true);
  });

  it('an excerpt in another spelling is cut from the exact words; one that is not in them makes that turn one whole unit', () => {
    expect(anchorsOf(answer([unit(1, 'USER', 'بدأت شغل جديد فى الهيئه')]), 'USER', TOLD)).toEqual([{ text: 'بدأت شغل جديد في الهيئة', occurrence: 1 }]);
    expect(anchorsOf(answer([unit(1, 'USER', 'كلام لم يقله')]), 'USER', TOLD)).toBeNull();
    expect(anchorsOf(answer([unit(1, 'USER', null), unit(2, 'USER', U2)]), 'USER', TOLD)).toBeNull();
    expect(anchorsOf(answer([]), 'ASSISTANT', REPLY)).toEqual([]);
  });

  it('units cut otherwise than read are not given the reading: the ordinary request interprets them', async () => {
    const { runtime } = setup([answer([unit(1, 'USER', 'كلام لم يقله'), unit(2, 'USER', U2), unit(3, 'ASSISTANT', null)])]);
    const read = await runtime.read(input);
    expect(read!.anchors[0]).toBeNull();
    expect(await read!.finish(committed([[TOLD, 'USER'], [REPLY, 'ASSISTANT']]))).toBeNull();
  });

  it('an answer that is not numbered as asked earns one re-ask and no more', async () => {
    const bad = answer([unit(1, 'ASSISTANT', null), unit(2, 'USER', null)]);
    expect(numbered(bad)).toBe(false);
    const good = setup([bad, answer([unit(1, 'USER', null), unit(2, 'ASSISTANT', null)])]);
    await good.runtime.read(input);
    expect(good.provider.ask).toHaveBeenCalledTimes(2);
    const never = setup([bad]);
    await expect(never.runtime.read(input)).rejects.toMatchObject({ code: 'INVALID_STRUCTURED_OUTPUT' });
    expect(never.provider.ask).toHaveBeenCalledTimes(2);
  });

  it('the request is static but for its data, and the schema asks for no signal', () => {
    expect((READING_SCHEMA as { required: string[] }).required).toEqual(['units', 'subjects', 'topicUpdates', 'topicCorrection', 'correctionAnswer', 'knownUpdates']);
    expect(READING_INSTRUCTIONS).not.toMatch(/signals/u);
    expect(() => readingRequest({ context: {} as never, sources: [] }, 1)).toThrow();
  });
});
