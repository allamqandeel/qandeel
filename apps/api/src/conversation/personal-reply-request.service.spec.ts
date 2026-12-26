import { createHash } from 'node:crypto';
import { ServiceUnavailableException } from '@nestjs/common';
import { capabilityStates } from '../capabilities/andeel-capability-catalogue';
import type { CognitionGateService } from '../cognition/cognition-gate.service';
import type { ProviderDisclosureGateService } from '../cognition/provider-disclosure.service';
import { DEFAULT_INTERACTION_PREFERENCES } from '../interaction-preferences/interaction-preferences.types';
import { MemoryDataApiError } from '../memory/memory-data-api.service';
import { CorrelationService } from '../observability/correlation.service';
import { TelemetryService } from '../observability/telemetry.service';
import { PERSONAL_INSTRUCTION_SET } from './personal-reply-instructions';
import { REPLY_CONTINUITY_WAIT_MS, REPLY_KNOWLEDGE_WAIT_MS, type PersonalReplyAssembly } from './personal-reply-request.service';
import type { PersonalKnowledgeTurn, SuppliedPersonalKnowledge } from './personal-reply-request.types';
import type { ReplyContinuity } from './reply-moment';
import { approvedInstructions, knownInPlay, NOTHING_KNOWN, personalReplyRequest, readingItem, sentText, statedItem } from './testing/personal-reply-request.fixture';

// ISR-01 Stage 5: the ONE builder of a Personal reply's request (text, voice note, live call), over the real assembler.
describe('the Personal reply request builder', () => {
  const states = capabilityStates({ sharedInvitation: true, sharedBirth: true, replayCreation: true, voiceNotes: true, liveCall: true, introductions: false, publicEntry: false });
  const turn = { userId: 'user-a', accessToken: 'token-a', sessionId: 'session-a', turnId: 'turn-a', content: 'فاكر القهوة؟', role: 'REPLY' as const };
  const input = (more: Partial<PersonalReplyAssembly> = {}): PersonalReplyAssembly => ({
    surface: 'TEXT', messages: [{ role: 'USER', content: turn.content }], currentUserContent: turn.content, preferences: DEFAULT_INTERACTION_PREFERENCES,
    safety: { disposition: 'ALLOW' }, capabilities: { states, topics: ['TOPIC-MARK'] }, latencyBudgetMs: 25_000, ...more,
  });
  const known = knownInPlay([statedItem('m1', 'STATED-MARK'), readingItem('u1', 'READING-MARK')], [{ h: 'm1', memoryId: 'memory-a' }, { h: 'u1', readingId: 'reading-a' }]);
  const history: ReplyContinuity = { lastTalkedOn: '2026-12-20', knownSince: '2026-10-01', conversations: 14, outcomes: [{ outcome: 'KEPT', what: 'OUTCOME-MARK' }, { outcome: 'FORGOTTEN' }] };

  const harness = (options: {
    supply?: (turn: PersonalKnowledgeTurn) => Promise<SuppliedPersonalKnowledge>; read?: () => Promise<ReplyContinuity>; covered?: boolean | 'PENDING'; disclosure?: ProviderDisclosureGateService;
  } = {}) => {
    const correlation = new CorrelationService();
    const telemetry = new TelemetryService(correlation);
    const source = jest.spyOn(telemetry, 'recordForegroundIntelligenceSource');
    const supply = jest.fn(options.supply ?? (async () => known));
    const read = jest.fn(options.read ?? (async () => history));
    const replyKnowledgeGate = jest.fn(() => ({
      answer: options.covered === 'PENDING' ? new Promise<boolean>(() => undefined) : Promise.resolve(options.covered === true), covered: () => options.covered === true,
      permission: () => (options.covered === 'PENDING' ? { covered: false, state: 'UNREAD', justWithdrawn: false } : { covered: options.covered === true, state: 'GRANTED_CURRENT', justWithdrawn: false }),
      again: async () => ({ covered: options.covered === true, state: 'GRANTED_CURRENT', justWithdrawn: false }),
    }));
    const service = personalReplyRequest({
      telemetry, correlation, knowledge: { supply }, continuity: { read },
      cognition: options.covered === undefined ? null : { replyKnowledgeGate } as unknown as CognitionGateService, disclosure: options.disclosure,
    });
    return { service, supply, read, replyKnowledgeGate, recorded: () => source.mock.calls };
  };

  it('an older exchange that something since forgotten came from is not brought back; an unread history brings back none', async () => {
    const [gone, kept] = [{ user: 'رسالة قديمة', reply: 'رد' }, { user: 'رسالة تانية', reply: 'رد' }];
    const forgottenFrom = [createHash('sha256').update(gone.user, 'utf8').digest('hex')];
    const of = (read: () => Promise<ReplyContinuity>) => harness({ covered: true, read }).service.open(turn).withoutForgotten([gone, kept]);
    await expect(of(async () => ({ ...history, forgottenFrom }))).resolves.toEqual([kept]);
    await expect(of(async () => { throw new Error('down'); })).resolves.toEqual([]);
  });

  it('launches every read at once on open, for this person and turn; assemble joins them', async () => {
    const h = harness({ covered: true });
    const opened = h.service.open({ ...turn, timeZone: 'Africa/Cairo' });
    await Promise.resolve();
    expect(h.replyKnowledgeGate).toHaveBeenCalledTimes(1);
    expect(h.supply).toHaveBeenCalledWith({ ...turn, timeZone: 'Africa/Cairo', covered: expect.any(Promise) });
    expect(h.read).toHaveBeenCalledTimes(1);
    await opened.assemble(input());
    expect([h.supply.mock.calls.length, h.read.mock.calls.length, h.replyKnowledgeGate.mock.calls.length]).toEqual([1, 1, 1]);
  });

  it('builds one request: the approved instructions, what is known, and the moment with the shared history, topics and outcomes', async () => {
    const { request, supplied } = await harness({ covered: true }).service.open({ ...turn, timeZone: 'Africa/Cairo' }).assemble(input());
    expect(request.path).toBe('FAST');
    expect(request.latencyBudgetMs).toBe(25_000);
    expect(request.behavioralGuidance).toBe(approvedInstructions({ capabilities: states }));
    expect(request.personalReply).toMatchObject({
      instructionSet: PERSONAL_INSTRUCTION_SET, knowledge: known.knowledge,
      moment: { timeZone: 'Africa/Cairo', lastTalkedOn: '2026-12-20', knownSince: '2026-10-01', conversations: 14, topics: ['TOPIC-MARK'], sinceYourLastReply: history.outcomes },
    });
    const sent = sentText(request);
    for (const mark of ['STATED-MARK', 'READING-MARK', 'TOPIC-MARK', 'OUTCOME-MARK']) expect(sent).toContain(mark);
    // The server's own identifiers never leave it.
    expect(sent).not.toContain('memory-a');
    expect(sent).not.toContain('reading-a');
    expect(supplied).toEqual(known.handles);
  });

  it('text, voice note and call receive the same knowledge and moment; only the surface, its speech grammar and the bounds differ', async () => {
    const requests = await Promise.all((['TEXT', 'VOICE_NOTE', 'CALL'] as const).map(async (surface) =>
      (await harness().service.open({ ...turn, role: surface === 'CALL' ? 'LIVE_CALL' : 'REPLY' }).assemble(input({ surface }))).request));
    const same = requests.map(({ personalReply }) => ({ ...personalReply!, moment: { ...personalReply!.moment, time: 'T', today: 'D', weekday: 'W' } }));
    expect(same[1]).toEqual(same[0]);
    expect(same[2]).toEqual(same[0]);
    expect(new Set(requests.map(({ behavioralGuidance }) => behavioralGuidance)).size).toBe(3);
  });

  it('an instruction of this turn follows the stable text, and Safety guidance keeps its own field', async () => {
    const { request } = await harness().service.open(turn).assemble(input({ turnInstruction: 'CONFIRM-THIS', safety: { disposition: 'GUIDED', guidance: 'Be careful.' } }));
    expect(request.behavioralGuidance).toBe(`${approvedInstructions({ capabilities: states, guided: true })}\n\nCONFIRM-THIS`);
    expect(request.safetyGuidance).toBe('Be careful.');
  });

  describe('consent: analysed knowledge reaches only a covered reply', () => {
    it.each([['not covered', false], ['no answer yet', 'PENDING']] as const)('%s: no topic and no outcome is told; the counted history stays', async (_name, covered) => {
      const { request } = await harness({ covered, supply: async () => NOTHING_KNOWN }).service.open(turn).assemble(input());
      expect(request.personalReply!.moment).toMatchObject({ lastTalkedOn: '2026-12-20', conversations: 14 });
      expect(request.personalReply!.moment).not.toHaveProperty('topics');
      expect(request.personalReply!.moment).not.toHaveProperty('sinceYourLastReply');
      expect(sentText(request)).not.toMatch(/TOPIC-MARK|OUTCOME-MARK/u);
      // INTEL-52 (PO, 2026-12-26): a settled permission says that updates are not running; one that is not read keeps the short line.
      expect(request.behavioralGuidance).toBe(approvedInstructions(covered === false ? { capabilities: states, memory: 'NOT_RUNNING' } : { capabilities: { ...states, MEMORY: 'NOT_AVAILABLE' } }));
    });

    it('not covered, with something the person themselves asked to keep: it is supplied, beside what does not run', async () => {
      const { request } = await harness({ covered: false, supply: async () => knownInPlay([statedItem('m1', 'STATED-MARK')]) }).service.open(turn).assemble(input());
      expect(sentText(request)).toContain('STATED-MARK');
      expect(request.behavioralGuidance).toBe(approvedInstructions({ capabilities: states, memory: 'NOT_RUNNING' }));
    });
  });

  describe('what cannot be read', () => {
    it.each([
      ['a service that is down', new ServiceUnavailableException()], ['a 503', new MemoryDataApiError(503)], ['a throttled read', new MemoryDataApiError(429)], ['a timed-out read', new MemoryDataApiError(408)],
    ])('%s leaves the knowledge out, is recorded as unavailable (never as nothing known), and the reply goes on', async (_name, error) => {
      const h = harness({ supply: async () => { throw error; } });
      const { request, supplied } = await h.service.open(turn).assemble(input());
      expect(request.personalReply!.knowledge).toEqual({ aboutThisPerson: [], inPlay: [] });
      expect(supplied).toEqual([]);
      expect(h.recorded()).toEqual([['MEMORY', 'OPTIONAL_AVAILABILITY_FAILURE', 'FAST']]);
    });

    it.each([['a refusal', new MemoryDataApiError(403)], ['a broken invariant', new Error('integrity')]])('%s fails the turn before any provider', async (_name, error) => {
      const h = harness({ supply: async () => { throw error; } });
      await expect(h.service.open(turn).assemble(input())).rejects.toBe(error);
      expect(h.recorded()).toEqual([['MEMORY', 'HARD_FAILURE', 'FAST']]);
    });

    it('found and nothing known are told apart', async () => {
      const some = harness(); await some.service.open(turn).assemble(input());
      const none = harness({ supply: async () => NOTHING_KNOWN }); await none.service.open(turn).assemble(input());
      expect([some.recorded(), none.recorded()]).toEqual([[['MEMORY', 'AVAILABLE', 'FAST']], [['MEMORY', 'LEGITIMATE_EMPTY', 'FAST']]]);
    });

    it('a late read is left out at its own bound: the shared history after 500 ms, what is known after 5 s', async () => {
      jest.useFakeTimers();
      try {
        const never = <T,>() => new Promise<T>(() => undefined);
        const h = harness({ supply: never, read: never });
        let done: Awaited<ReturnType<ReturnType<typeof h.service.open>['assemble']>> | undefined;
        const work = h.service.open(turn).assemble(input()).then((value) => { done = value; });
        expect([REPLY_CONTINUITY_WAIT_MS, REPLY_KNOWLEDGE_WAIT_MS]).toEqual([500, 5_000]);
        await jest.advanceTimersByTimeAsync(REPLY_KNOWLEDGE_WAIT_MS - 1);
        expect(done).toBeUndefined();
        await jest.advanceTimersByTimeAsync(1);
        await work;
        expect(done!.request.personalReply!.moment).not.toHaveProperty('conversations');
        expect(h.recorded()).toEqual([['MEMORY', 'FOREGROUND_BUDGET_EXPIRY', 'FAST']]);

        const quick = harness({ read: never });
        const reply = quick.service.open(turn).assemble(input());
        await jest.advanceTimersByTimeAsync(REPLY_CONTINUITY_WAIT_MS);
        expect(sentText((await reply).request)).toContain('STATED-MARK');
      } finally {
        jest.useRealTimers();
      }
    });

    it('a failed history read is absent, never the reply\'s failure and never a first meeting', async () => {
      const { request } = await harness({ read: async () => { throw new Error('down'); } }).service.open(turn).assemble(input());
      expect(Object.keys(request.personalReply!.moment).sort()).toEqual(['time', 'timeZone', 'today', 'topics', 'weekday']);
    });

    it('a failure that settles before the join is not lost and not unhandled', async () => {
      const opened = harness({ supply: async () => { throw new Error('integrity'); } }).service.open(turn);
      await new Promise((resolve) => setImmediate(resolve));
      await expect(opened.assemble(input())).rejects.toThrow('integrity');
    });
  });

  it('only what the FINAL request carries is reported as supplied', async () => {
    const dropped = { ...known, handles: [...known.handles, { h: 'u9', readingId: 'reading-not-sent' }] };
    expect((await harness({ supply: async () => dropped }).service.open(turn).assemble(input())).supplied).toEqual(known.handles);
  });

  it('hands the provider disclosure through, launched for this person; absent when no gate is composed', () => {
    const gate = { now: () => 'NOT_COVERED' };
    const replyGate = jest.fn(() => gate);
    expect(harness({ disclosure: { replyGate } as unknown as ProviderDisclosureGateService }).service.open(turn).disclosure).toBe(gate);
    expect(replyGate).toHaveBeenCalledWith('user-a');
    expect(harness().service.open(turn).disclosure).toBeUndefined();
  });
});
