import { personCachePurge } from '../cognition/person-cache-purge';
import { AiKnowledgeChangedError, AiProviderCallAccounting, AiProviderCallAccountingUnavailableError, type AiProviderCallBeginRecord, type AiProviderCallSettleRecord, type KnowledgeStands } from './ai-provider-call-accounting';
import { SupabaseAiProviderCallLedger } from './ai-provider-call-ledger.repository';
import { currentKnowledgeEpoch, knowledgeChanged, renewKnowledge, runWithAiUsageAttribution } from './ai-usage-attribution';
import { ABSENT_AI_USAGE } from './ai-usage.types';

const USER = '11111111-1111-4111-8111-111111111111';
const OTHER = '99999999-9999-4999-8999-999999999999';
const TURN = '33333333-3333-4333-8333-333333333333';
const WORLD = '44444444-4444-4444-8444-444444444444';
const MATERIAL = '55555555-5555-4555-8555-555555555555';
const DESCRIPTOR = { provider: 'OPENAI', requestedModel: 'm-1', featureFamily: 'CONVERSATION_REPLY' } as const;
const YES: KnowledgeStands = { stands: true, epoch: 1 };
const NO: KnowledgeStands = { stands: false, epoch: 7 };

function harness(answers: { begin?: Array<KnowledgeStands | Error>; settle?: Array<KnowledgeStands | Error>; onBegin?: () => void }) {
  const events: string[] = [];
  const begun: AiProviderCallBeginRecord[] = [];
  const settled: AiProviderCallSettleRecord[] = [];
  const next = (list: Array<KnowledgeStands | Error> | undefined) => {
    const answer = list && list.length > 1 ? list.shift()! : list?.[0] ?? YES;
    if (answer instanceof Error) throw answer;
    return answer;
  };
  const accounting = new AiProviderCallAccounting({
    begin: async (record) => { events.push('begin'); begun.push(record); answers.onBegin?.(); return next(answers.begin); },
    settle: async (record) => { events.push('settle'); settled.push(record); return next(answers.settle); },
  });
  const send = (scope: Parameters<typeof runWithAiUsageAttribution>[0] = { userId: USER, sourceTurnId: TURN }) =>
    runWithAiUsageAttribution(scope, () => accounting.track(DESCRIPTOR, async () => { events.push('sent'); return 'answer'; }, () => ABSENT_AI_USAGE)
      .then((value) => ({ value, changed: knowledgeChanged() }), (error: unknown) => ({ error, changed: knowledgeChanged() })));
  return { accounting, events, begun, settled, send };
}

describe('the sending check (0317)', () => {
  it('a change before the sending: nothing is sent, and the work is told', async () => {
    const h = harness({ begin: [NO] });
    expect(await h.send()).toEqual({ error: expect.any(AiKnowledgeChangedError), changed: true });
    expect(h.events).toEqual(['begin']);
  });

  it('a change while the request was away: what it cost is recorded, its answer is not returned', async () => {
    const h = harness({ settle: [NO] });
    expect(await h.send()).toEqual({ error: expect.any(AiKnowledgeChangedError), changed: true });
    expect(h.events).toEqual(['begin', 'sent', 'settle']);
    expect(h.settled[0]!.outcome).toBe('SUCCEEDED');
  });

  it('a request that broke off after a change: the work is told, so it reads everything again', async () => {
    const h = harness({ settle: [NO] });
    await runWithAiUsageAttribution({ userId: USER }, async () => {
      await expect(h.accounting.track(DESCRIPTOR, async () => { throw new Error('stopped'); }, () => ABSENT_AI_USAGE)).rejects.toThrow('stopped');
      expect([knowledgeChanged(), renewKnowledge()]).toEqual([true, true]);
    });
  });
  it('a change this process hears of while the permission is being answered: it is asked again before anything is sent, on the same attempt', async () => {
    let first = true;
    const h = harness({ begin: [YES, NO], onBegin: () => { if (first) { first = false; personCachePurge.purgePerson(USER); } } });
    expect(await h.send()).toMatchObject({ changed: true });
    expect(h.events).toEqual(['begin', 'begin', 'settle']);
    expect(h.begun[1]!.callId).toBe(h.begun[0]!.callId);
    expect(h.settled[0]!.outcome).toBe('CANCELLED_BEFORE_PROVIDER');
  });

  it("another person's change asks nothing again", async () => {
    const h = harness({ onBegin: () => { personCachePurge.purgePerson(OTHER); } });
    expect(await h.send()).toEqual({ value: 'answer', changed: false });
    expect(h.events).toEqual(['begin', 'sent', 'settle']);
  });

  it('an answer about the permission that came too late is asked again; never fresh, nothing is sent', async () => {
    const clock = jest.spyOn(performance, 'now');
    let at = 0;
    clock.mockImplementation(() => (at += 1_500));
    try {
      const h = harness({});
      expect(await h.send()).toEqual({ error: expect.any(AiProviderCallAccountingUnavailableError), changed: false });
      expect(h.events).toEqual(['begin', 'begin', 'begin', 'settle']);
    } finally { clock.mockRestore(); }
  });

  it('the settlement does not answer: the permission is asked by itself, and an answer nobody could vouch for is not used', async () => {
    const down = new Error('down');
    const asked = harness({ settle: [down] });
    expect(await asked.send()).toEqual({ value: 'answer', changed: false });
    expect(asked.events).toEqual(['begin', 'sent', 'settle', 'settle', 'begin']);
    const silent = harness({ begin: [YES, down], settle: [down] });
    expect(await silent.send()).toEqual({ error: expect.any(AiKnowledgeChangedError), changed: true });
  });

  it('the work reads everything again under the number the refusal gave; without a number it does not try', async () => {
    const h = harness({ begin: [NO, YES] });
    await runWithAiUsageAttribution({ userId: USER, sourceTurnId: TURN }, async () => {
      expect(renewKnowledge()).toBe(false);
      const send = () => h.accounting.track(DESCRIPTOR, async () => 'answer', () => ABSENT_AI_USAGE);
      await expect(send()).rejects.toBeInstanceOf(AiKnowledgeChangedError);
      expect(renewKnowledge()).toBe(true);
      expect([currentKnowledgeEpoch(), knowledgeChanged()]).toEqual([7, false]);
      await expect(send()).resolves.toBe('answer');
      expect(h.begun[1]!.knowledgeEpoch).toBe(7);
    });
  });

  it('a narrower scope of the same person rests on the same reading and tells the wider one; one with its own number, or of another person, does not', async () => {
    const seen: Array<number | null> = [];
    const h = harness({ begin: [NO] });
    await runWithAiUsageAttribution({ userId: USER, knowledgeEpoch: 3 }, async () => {
      runWithAiUsageAttribution({ userId: USER, sourceTurnId: TURN }, () => seen.push(currentKnowledgeEpoch()));
      runWithAiUsageAttribution({ userId: USER, knowledgeEpoch: 5 }, () => seen.push(currentKnowledgeEpoch()));
      runWithAiUsageAttribution({ userId: OTHER }, () => seen.push(currentKnowledgeEpoch()));
      await runWithAiUsageAttribution({ userId: OTHER }, () => h.accounting.track(DESCRIPTOR, async () => 'x', () => ABSENT_AI_USAGE).catch(() => undefined));
      expect(knowledgeChanged()).toBe(false);
      await runWithAiUsageAttribution({ userId: USER, sourceTurnId: TURN }, () => h.accounting.track(DESCRIPTOR, async () => 'x', () => ABSENT_AI_USAGE).catch(() => undefined));
      expect(knowledgeChanged()).toBe(true);
    });
    expect(seen).toEqual([3, 5, null]);
    // An invalid scope inside opens none: neither the person nor the number of the wider one reaches it.
    runWithAiUsageAttribution({ userId: USER, knowledgeEpoch: 3 }, () => runWithAiUsageAttribution({ userId: 'nobody' }, () => { expect(currentKnowledgeEpoch()).toBeNull(); }));
  });

  it('Shared World work is asked nothing of the kind', async () => {
    const h = harness({});
    await h.send({ userId: USER, sourceWorldId: WORLD, sourceSharedMaterialId: MATERIAL });
    expect(Object.keys(h.begun[0]!)).not.toContain('knowledgeEpoch');
    expect(Object.keys(h.settled[0]!)).not.toContain('knowledgeEpoch');
  });

  it('the ledger: a refusal is an answer, not a failure; a settlement without a clear yes is a no', async () => {
    const begin: AiProviderCallBeginRecord = { callId: 'c', userId: USER, sessionId: null, sourceTurnId: TURN, provider: 'OPENAI', requestedModel: 'm-1', operation: 'OPENAI_RESPONSES_CREATE', featureFamily: 'CONVERSATION_REPLY', processingPath: null, knowledgeEpoch: 4 };
    const settle: AiProviderCallSettleRecord = { callId: 'c', userId: USER, outcome: 'SUCCEEDED', usage: ABSENT_AI_USAGE, knowledgeEpoch: 4, end: { termination: 'COMPLETED', outputReceived: true } };
    const rpc = jest.fn().mockResolvedValueOnce([{ begin_outcome: 'KNOWLEDGE_CHANGED', attempt_number: null, knowledge_epoch: '7' }])
      .mockResolvedValueOnce([{ settle_outcome: 'SETTLED', knowledge_stands: false, knowledge_epoch: 7 }]).mockResolvedValueOnce([{ settle_outcome: 'SETTLED' }]);
    const ledger = new SupabaseAiProviderCallLedger({ rpc });
    await expect(ledger.begin(begin)).resolves.toEqual(NO);
    await expect(ledger.settle(settle)).resolves.toEqual(NO);
    await expect(ledger.settle(settle)).resolves.toEqual({ stands: false, epoch: null });
    expect(rpc.mock.calls.map(([name, body]) => [name, body.p_knowledge_epoch])).toEqual([['begin_ai_provider_call_v4', 4], ['settle_ai_provider_call_v4', 4], ['settle_ai_provider_call_v4', 4]]);
  });
});
