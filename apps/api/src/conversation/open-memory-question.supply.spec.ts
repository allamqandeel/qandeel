import { capabilityStates } from '../capabilities/andeel-capability-catalogue';
import type { CognitionGateService } from '../cognition/cognition-gate.service';
import { DEFAULT_INTERACTION_PREFERENCES } from '../interaction-preferences/interaction-preferences.types';
import type { OpenMemoryQuestion } from '../memory/memory-control.types';
import { CorrelationService } from '../observability/correlation.service';
import { TelemetryService } from '../observability/telemetry.service';
import { knownInPlay, personalReplyRequest, sentText } from './testing/personal-reply-request.fixture';

let guidance: string | null = 'GUIDANCE-MARK';
jest.mock('./open-memory-question', () => ({ get OPEN_MEMORY_QUESTION_GUIDANCE() { return guidance; } }));

// Protection & Memory Control (0320): what a reply is given of the question about what is kept of the person that is open, and when it is given none of it.
describe('the open memory question in a Personal reply request', () => {
  const question: OpenMemoryQuestion = {
    commandId: 'c0a80101-0000-4000-8000-000000000001', kind: 'CORRECT', askedFor: 'ASKED-MARK', given: true, wording: 'WORDING-MARK',
    options: [{ number: 1, memoryId: 'memory-id-mark', text: 'OPTION-MARK' }, { number: 3, memoryId: 'memory-id-mark-3', text: null }],
  };
  const request = async (openQuestion: OpenMemoryQuestion | null, covered = true) => {
    const correlation = new CorrelationService(); const telemetry = new TelemetryService(correlation);
    const permission = { covered, state: covered ? 'GRANTED_CURRENT' : 'WITHDRAWN', justWithdrawn: false };
    const service = personalReplyRequest({
      telemetry, correlation, knowledge: { supply: async () => knownInPlay([], []) },
      cognition: { replyKnowledgeGate: () => ({ answer: Promise.resolve(covered), covered: () => covered, permission: () => permission, again: async () => permission }) } as unknown as CognitionGateService,
    });
    const assembled = await service.open({ userId: 'u', accessToken: 't', sessionId: 's', turnId: 'x', content: 'اه', role: 'REPLY' }).assemble({
      surface: 'TEXT', messages: [{ role: 'USER', content: 'اه' }], currentUserContent: 'اه', preferences: DEFAULT_INTERACTION_PREFERENCES, safety: { disposition: 'ALLOW' },
      capabilities: { states: capabilityStates({ sharedInvitation: false, sharedBirth: false, replayCreation: false, voiceNotes: false, liveCall: false, introductions: false, publicEntry: false }), topics: [] },
      latencyBudgetMs: 25_000, openQuestion,
    });
    return { assembled, sent: sentText(assembled.request), moment: assembled.request.personalReply!.moment };
  };
  beforeEach(() => { guidance = 'GUIDANCE-MARK'; });

  it('the question by its short id, its options by number, and how it would then read; never the ids, the first request or an unusable text', async () => {
    const { sent, moment, assembled } = await request(question);
    expect(moment?.openQuestion).toEqual({ id: 'c0a80101', asked: 'CORRECT', to: 'WORDING-MARK', options: [{ number: 1, text: 'OPTION-MARK' }, { number: 3 }] });
    expect(sent).toContain('GUIDANCE-MARK');
    for (const hidden of ['memory-id-mark', 'ASKED-MARK', question.commandId]) expect(sent).not.toContain(hidden);
    expect(assembled.givenNothing).toBe(false);
  });
  it('after a withdrawal it can still be answered, and nothing it holds is told', async () => {
    const { sent, moment, assembled } = await request(question, false);
    expect(moment?.openQuestion).toEqual({ id: 'c0a80101', asked: 'CORRECT', options: [{ number: 1 }, { number: 3 }] });
    expect(sent).toContain('GUIDANCE-MARK');
    for (const hidden of ['OPTION-MARK', 'WORDING-MARK']) expect(sent).not.toContain(hidden);
    expect(assembled.givenNothing).toBe(true);
  });
  it('no open question, or no approved words for it: the request carries neither', async () => {
    const without = await request(null);
    expect([without.moment?.openQuestion, without.sent.includes('GUIDANCE-MARK')]).toEqual([undefined, false]);
    guidance = null;
    const waiting = await request(question);
    expect([waiting.moment?.openQuestion, waiting.sent.includes('OPTION-MARK')]).toEqual([undefined, false]);
  });
});
