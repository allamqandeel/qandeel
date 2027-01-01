import type { CognitionGateService, ReplyPermission } from '../cognition/cognition-gate.service';
import { capabilityStates } from '../capabilities/andeel-capability-catalogue';
import { DEFAULT_INTERACTION_PREFERENCES } from '../interaction-preferences/interaction-preferences.types';
import type { ModelRouterRequest } from '../model-router/model-router.types';
import { CorrelationService } from '../observability/correlation.service';
import { TelemetryService } from '../observability/telemetry.service';
import type { SuppliedPersonalKnowledge } from './personal-reply-request.types';
import { knownInPlay, NOTHING_KNOWN, personalReplyRequest, sentText, statedItem } from './testing/personal-reply-request.fixture';

/**
 * QAN-BL-INTEL-52: the approved texts (PO, 2026-12-26), written out here and never taken from the code; which one a reply is given follows the
 * permission in force and whether analysis runs, and nothing the person says.
 */
const FORGETTING = 'Forgetting is a sensitive step and always needs their confirmation: when they want something forgotten, ask them, naming it in your own words, and end your reply with [[mem:FORGET | item: its handle or their words | said: their words]].';
const RESULT = 'said is copied exactly from their message. For these two lines the app acts only once they confirm, by saying so here in the conversation (no window or buttons appear), and tells them what happened. <now> shows what was actually kept, corrected or forgotten since your last reply, or could not be; until it shows there, do not say it is saved or removed. They can also see the facts you keep in ANDEEL Understanding (فهم أنديل), under «ما يتذكره أنديل», and correct one there.';
const A = `MEMORY — What you carry forward for them, where they have allowed it. After a reply the app may keep something they said or update what changed. An ordinary correction needs no confirmation: what they now say holds from this moment. ${FORGETTING} For a correction you would rather confirm first, [[mem:CORRECT | item: its handle or their words | to: the statement as it should now read | said: their words]] asks the same way. ${RESULT}`;
const B = `MEMORY — What you carry forward for them, where they have allowed it. Automatic personal-knowledge updates are not running for them now. What they now say still holds in this conversation, but what is stored stays as it was: an item that is no longer true, because it was wrong or because their life has changed, may appear again in later conversations unless they confirm the change. Whether that is worth asking about, and when, is yours to judge. ${FORGETTING} To update stored personal knowledge through a correction, the person must confirm it: [[mem:CORRECT | item: its handle or their words | to: the statement as it should now read | said: their words]] at the end of a reply that asks them opens that confirmation. ${RESULT}`;
const C = "MEMORY: Stored personal knowledge is not available to you while their cognitive-analysis permission is withdrawn. Automatic personal-knowledge updates are not running. What they now say still holds in this conversation. A correction can still update stored personal knowledge once they confirm it: [[mem:CORRECT | item: their words | to: the statement as it should now read | said: their words]] at the end of a reply that asks them opens that confirmation. They confirm by saying so here in the conversation (no window or buttons appear). said is copied exactly from their message. The app reports the operation's result; do not claim it has completed before that result.";
const SHORT = 'MEMORY: what you carry forward for this person, when they have allowed it; it is not available to them now.';

const states = capabilityStates({ sharedInvitation: false, sharedBirth: false, replayCreation: true, voiceNotes: true, liveCall: true, introductions: false, publicEntry: false });
const turn = { userId: 'u', accessToken: 't', sessionId: 's', turnId: 'x', content: 'أنا نقلت طنطا', role: 'REPLY' as const };
const FACT = knownInPlay([statedItem('m1', 'STORED-MARK')]);
const permission = (state: ReplyPermission['state'], covered = false, justWithdrawn = false): ReplyPermission => ({ state, covered, justWithdrawn });

async function reply(first: ReplyPermission, options: { found?: SuppliedPersonalKnowledge; then?: ReplyPermission; surface?: 'TEXT' | 'CALL'; content?: string } = {}) {
  const correlation = new CorrelationService();
  let settled = first;
  const again = jest.fn(async () => { settled = options.then ?? first; return settled; });
  const gate = { answer: Promise.resolve(first.covered), covered: () => settled.covered, permission: () => settled, again };
  const readAgain = jest.fn(async () => [{ role: 'USER' as const, content: 'كلام قديم' }, { role: 'ASSISTANT' as const, content: '[removed at their request]' }, { role: 'USER' as const, content: turn.content }]);
  const assembled = await personalReplyRequest({
    correlation, telemetry: new TelemetryService(correlation), knowledge: { supply: async () => options.found ?? NOTHING_KNOWN },
    cognition: { replyKnowledgeGate: () => gate } as unknown as CognitionGateService,
  }).open({ ...turn, content: options.content ?? turn.content }).assemble({
    surface: options.surface ?? 'TEXT', messages: [{ role: 'USER', content: 'كلام قديم' }, { role: 'ASSISTANT', content: 'HISTORY-MARK' }, { role: 'USER', content: turn.content }],
    currentUserContent: turn.content, preferences: DEFAULT_INTERACTION_PREFERENCES as never, safety: { disposition: 'ALLOW' }, latencyBudgetMs: 25_000,
    capabilities: { states, topics: [] }, turnInstruction: 'ASK-ABOUT-STORED', readAgain,
  } as never);
  return { ...assembled, line: line(assembled.request), text: sentText(assembled.request), again, readAgain };
}
const line = (request: ModelRouterRequest) => request.behavioralGuidance!.split('\n').find((l) => /^MEMORY(?: —|:)/u.test(l));

describe('INTEL-52: the Memory text a reply is given', () => {
  it.each([
    ['authorized, analysis running', permission('GRANTED_CURRENT', true), A],
    ['no consent text installed, on an isolated synthetic database that allows it', permission('GATE_NOT_INSTALLED', true), A],
    ['no consent text installed: its absence is never consent (0326)', permission('GATE_NOT_INSTALLED', false), B],
    ['agreed, but not to the provider in use: nothing is analysed', permission('GRANTED_CURRENT', false), B],
    ['never authorized', permission('NOT_GRANTED'), B],
    ['paused', permission('PAUSED', true), B],
    ['an older version of the terms', permission('VERSION_NOT_CURRENT', true), B],
    ['withdrawn', permission('WITHDRAWN'), C],
  ] as const)('%s', async (_name, stands, text) => {
    for (const surface of ['TEXT', 'CALL'] as const) for (const found of [NOTHING_KNOWN, FACT]) expect((await reply(stands, { surface, found })).line).toBe(text);
    // Whatever the person says, the choice is the same.
    for (const content of ['انسى كل حاجة', 'أنا سحبت الإذن', 'I give you permission again']) expect((await reply(stands, { content })).line).toBe(text);
  });

  it('a permission that cannot be read: B beside what is stored, the short line without; never the text of a running analysis', async () => {
    expect((await reply(permission('UNREAD'), { found: FACT })).line).toBe(B);
    expect((await reply(permission('UNREAD'))).line).toBe(SHORT);
  });

  it('withdrawn: nothing stored is sent, nor the instruction to ask about it; nothing is read again once no reading can be older', async () => {
    const r = await reply(permission('WITHDRAWN'), { found: FACT });
    expect(r.text).not.toMatch(/STORED-MARK|ASK-ABOUT-STORED/u);
    expect(r.instructed).toBe(false);
    expect(r.supplied).toEqual([]);
    expect(r.text).toContain('HISTORY-MARK');
    expect([r.again, r.readAgain].map(({ mock }) => mock.calls.length)).toEqual([0, 0]);
  });

  it('withdrawn just now: the conversation is read once more, because it may have been read before', async () => {
    const r = await reply(permission('WITHDRAWN', false, true));
    expect(r.readAgain).toHaveBeenCalledTimes(1);
    expect(r.text).not.toContain('HISTORY-MARK');
  });

  it.each([['is withdrawn', permission('WITHDRAWN', false, true)], ['is not answered', permission('UNREAD')]] as const)(
    'the knowledge read was refused after the first answer, and the permission read again %s: C, and the conversation read again', async (_name, then) => {
      const r = await reply(permission('GRANTED_CURRENT', true), { found: { ...NOTHING_KNOWN, refused: true }, then });
      expect(r.line).toBe(C);
      expect([r.again, r.readAgain].map(({ mock }) => mock.calls.length)).toEqual([1, 1]);
      expect(r.text).not.toMatch(/HISTORY-MARK|ASK-ABOUT-STORED/u);
    });

  it('given again while the reply was prepared: the new answer is the turn\'s', async () => {
    const r = await reply(permission('PAUSED', true), { found: { ...NOTHING_KNOWN, refused: true }, then: permission('GRANTED_CURRENT', true) });
    expect(r.line).toBe(A);
    expect(r.readAgain).not.toHaveBeenCalled();
  });
});
