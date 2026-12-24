import { randomUUID } from 'node:crypto';
import { withSaidElsewhere, ELSEWHERE_UNANSWERED_LABEL } from '../conversation/said-elsewhere';
import { personalReplyRequest } from '../conversation/testing/personal-reply-request.fixture';
import { PersonalReplyKnowledgeAdapter } from '../conversation/personal-reply-knowledge.adapter';
import { DataApiError } from '../conversation/supabase-data-api.service';
import { DEFAULT_INTERACTION_PREFERENCES } from '../interaction-preferences/interaction-preferences.types';
import { unknownCapabilityStates } from '../capabilities/andeel-capability-catalogue';
import { renderModelRequest } from '../model-router/personal-request';
import type { ModelRouterContextMessage } from '../model-router/model-router.types';
import { composeLivingKnowledge, LivingKnowledgeService, parseLivingRead, type LivingRead } from './living-knowledge.service';

const USER = randomUUID();
const TURN = randomUUID();
const ids = Array.from({ length: 400 }, () => randomUUID());
const row = (n: number, content: string, more: object = {}) => ({ id: ids[n], v: `v${n}`, content, source: 'USER_STATED', subject: 'SELF', temporal: 'CURRENT', ended: false, awaited: false,
  lastStatedAt: '2026-12-01T10:00:00Z', createdAt: '2026-12-01T10:00:00Z', expiresAt: null, personName: null, personRelation: null, confirmed: false, mates: [], saidIn: null, ...more });
const reading = (n: number, statement: string, more: object = {}) => ({ id: ids[n], v: '1', statement, formedAt: '2026-12-02T10:00:00Z', opened: false, contested: false, basisChanged: false, rests: [], ...more });
const context = (n: number, name: string, description: string, wanted = true) => ({ id: ids[n], v: 'x', name, description, updatedAt: '2026-12-03T10:00:00Z', wanted });
const answer = (more: object = {}) => ({ state: 'ANSWERED', search: 'WORDS', items: [], readings: [], contexts: [], found: [], nearest: [], foundReadings: [], retained: [], replaced: [], note: [], inPlace: [], elsewhere: [], ...more });
const place = (said: string, memories: number[] = [], more: object = {}) => ({ said, memories: memories.map((n) => ids[n]), readings: [], contexts: [], ...more });
const compose = (raw: object) => composeLivingKnowledge(parseLivingRead(answer(raw)) as LivingRead, 'UTC');
const statements = (items: ReadonlyArray<{ statement: string }>) => items.map(({ statement }) => statement);

const telemetry = { recordContextBudgetSourceDecision: () => undefined, recordContextBudgetBytes: () => undefined, recordForegroundIntelligenceSource: () => undefined } as never;
/** The request a provider would be sent, from what the database answered. */
async function sent(raw: unknown, messages: ModelRouterContextMessage[]) {
  const calls: { name: string; body: Record<string, unknown> }[] = [];
  const api = { rpc: jest.fn(async (name: string, body: Record<string, unknown>) => { calls.push({ name, body }); if (raw instanceof Error) throw raw; return name === 'server_living_reply_knowledge_v1' ? raw : true; }) };
  const living = new LivingKnowledgeService(api as never);
  const service = personalReplyRequest({ telemetry, correlation: { current: () => undefined } as never, knowledge: { supply: async (turn) => (await living.supply({ ...turn, covered: Promise.resolve(true) }, null)) ?? (() => { throw new Error('other path'); })() } });
  const current = messages[messages.length - 1]!.content;
  const reply = await service.open({ userId: USER, accessToken: 't', sessionId: randomUUID(), turnId: TURN, content: current, role: 'REPLY', timeZone: 'UTC' })
    .assemble({ surface: 'TEXT', messages, currentUserContent: current, preferences: DEFAULT_INTERACTION_PREFERENCES, safety: { disposition: 'ALLOW' }, capabilities: { states: unknownCapabilityStates(), topics: [] } as never, latencyBudgetMs: 1000 });
  const rendered = renderModelRequest(reply.request);
  return { calls, reply, rendered, conversation: rendered.messages.map(({ role, content }) => `${role}: ${content.replace(/<now>[\s\S]*/u, '').trim()}`) };
}
const talk = (...texts: string[]): ModelRouterContextMessage[] => texts.map((content, at) => ({ role: at % 2 === 0 ? 'USER' : 'ASSISTANT', content }));

describe('ISR-01 Stage 5: knowledge enters beside the message that brought it', () => {
  it('stays at its place, is not brought again, and only what is new is recorded for this message', async () => {
    const { conversation, calls, reply } = await sent(answer({ items: [row(1, 'بيشتغل في معرض.'), row(2, 'أخته هدى.')], found: [ids[1], ids[2]], inPlace: [place('عن الشغل', [1])] }), talk('عن الشغل', 'تمام', 'وأختي؟'));
    expect(conversation).toEqual(['DATA: <in_play>\nm1 2026-12-01: بيشتغل في معرض.\n</in_play>', 'USER: عن الشغل', 'ASSISTANT: تمام', 'DATA: <in_play>\nm2 2026-12-01: أخته هدى.\n</in_play>', 'USER: وأختي؟']);
    expect(calls[1]).toEqual({ name: 'server_record_turn_supply_v1', body: { p_user_id: USER, p_turn_id: TURN, p_memory_ids: [ids[2]], p_reading_ids: [], p_context_ids: [] } });
    // Everything the request carries can be named (a request to forget "that one"), wherever it stands.
    expect(reply.supplied).toEqual([{ h: 'm1', memoryId: ids[1] }, { h: 'm2', memoryId: ids[2] }]);
  });
  it('nothing stands in every request: with nothing found and nothing in place, only the note', async () => {
    const { rendered, conversation, calls } = await sent(answer({ note: [{ sentence: 'مستني رد.', formedAt: '2026-12-05T00:00:00Z' }] }), talk('صباح الخير'));
    expect(conversation).toEqual(['DATA: ', 'USER: صباح الخير']);
    expect(rendered.instructions).toContain('<about_this_person>\nu1 2026-12-05 [your understanding]: مستني رد.\n</about_this_person>');
    expect(calls).toHaveLength(1);
  });
  it('when its exchange has left the window it leaves too, and is given again only if this message brings it', async () => {
    const long = 'كلمة '.repeat(9000);
    const raw = { items: [row(1, 'بيشتغل في معرض.'), row(2, 'أخته هدى.')], inPlace: [place(`قديم ${long}`, [1, 2])], found: [ids[1]] };
    const { conversation, calls } = await sent(answer(raw), [...talk(`قديم ${long}`, long), ...talk('جديد', 'رد', 'فين بشتغل؟')]);
    expect(conversation).toEqual(['USER: جديد', 'ASSISTANT: رد', 'DATA: <in_play>\nm1 2026-12-01: بيشتغل في معرض.\n</in_play>', 'USER: فين بشتغل؟']);
    expect(calls[1].body.p_memory_ids).toEqual([ids[1]]);
  });
  it('a corrected fact shows its present form at its place; a forgotten one is gone from it; the words are only the database\'s', () => {
    const supply = compose({ items: [row(3, 'أخته في صيدلة.')], replaced: [{ from: ids[1], to: ids[3] }], inPlace: [place('أ', [1, 2])] });
    expect(supply.placed).toEqual([{ said: 'أ', items: [expect.objectContaining({ statement: 'أخته في صيدلة.' })] }]);
    expect(compose({ inPlace: [place('أ', [1, 2])] }).placed).toEqual([]);
  });
  it('a call that joins several spoken turns in one message keeps each beside it', async () => {
    const { conversation } = await sent(answer({ items: [row(1, 'أ.'), row(2, 'ب.')], inPlace: [place('أول جملة', [1]), place('تاني جملة', [2])] }), talk('أول جملة\nتاني جملة', 'رد', 'تالت'));
    expect(conversation[0]).toBe('DATA: <in_play>\nm1 2026-12-01: أ.\nm2 2026-12-01: ب.\n</in_play>');
  });
  it('facts that contradict each other stand together, even when one of them came earlier', () => {
    const supply = compose({ items: [row(1, 'ساكن في طنطا.', { mates: [ids[2]] }), row(2, 'ساكن في بنها.', { mates: [ids[1]] })], inPlace: [place('أ', [1])] });
    expect(statements(supply.knowledge.inPlay)).toEqual(['ساكن في بنها.']);
    expect(supply.knowledge.inPlay[0].unsettled).toBe(true);
  });
  it('contexts: the live topic\'s first, whole; an understanding names the facts it rests on that are here', () => {
    const supply = compose({ items: [row(1, 'أ.')], found: [ids[1]], readings: [reading(10, 'قلقان.', { rests: [ids[1], ids[2]] })], foundReadings: [ids[10]],
      contexts: [context(20, 'الشغل', 'و'.repeat(2500)), context(21, 'البيت', 'ساكن مع أهله.'), context(22, 'قديم', 'مش مطلوب.', false)] });
    expect(supply.knowledge.inPlay.map((x) => x.h)).toEqual(['m1', 'u1', 'u2']);
    expect(statements(supply.knowledge.inPlay)[1]).toMatch(/^الشغل: و+$/u);
    expect(supply.knowledge.inPlay[2].rests).toEqual(['m1']);
    expect([...supply.brought.values()].map((x) => x.kind)).toEqual(['MEMORY', 'CONTEXT', 'READING']);
  });
});

describe('ISR-01 Stage 5: it does not grow', () => {
  const store = (size: number) => ({ items: Array.from({ length: Math.min(size, 200) }, (_, n) => row(n, `حقيقة رقم ${n} عن الشخص ده وحياته.`)), nearest: ids.slice(0, Math.min(size, 200)) });
  it('one message brings the same amount from 10, 150 or 1,000 facts, and the note is the same size', () => {
    const note = Array.from({ length: 40 }, (_, n) => ({ sentence: `جملة ${n} في الملاحظة عن اللي مستنيه.`, formedAt: '2026-12-05T00:00:00Z' }));
    const sizes = [60, 150, 1000].map((size) => compose({ ...store(size), note }));
    expect(new Set(sizes.map((s) => s.knowledge.inPlay.length)).size).toBe(1);
    expect(sizes[0].knowledge.inPlay.length).toBeLessThan(20);
    expect(new Set(sizes.map((s) => s.knowledge.aboutThisPerson.length)).size).toBe(1);
    expect(sizes[0].knowledge.aboutThisPerson.length).toBeLessThan(25);
  });
  it('fifty messages on one subject do not draw the store in message by message', () => {
    const inPlace: object[] = [];
    const sizes: number[] = [];
    for (let turn = 0; turn < 50; turn += 1) {
      // Every message is near to other facts; only the fact it found is its subject's.
      const all = store(200);
      const supply = compose({ ...all, nearest: [...all.nearest.slice(turn * 3), ...all.nearest.slice(0, turn * 3)], found: [ids[turn < 25 ? 7 : 150]], inPlace });
      const kept = [...supply.brought.values()].map((one) => ids.indexOf(one.id as never));
      expect(kept).toEqual([turn < 25 ? 7 : 150]);
      sizes.push(supply.knowledge.inPlay.length + supply.placed!.reduce((sum, { items }) => sum + items.length, 0));
      inPlace.push(place(`رسالة ${turn}`, kept));
    }
    expect(Math.max(...sizes)).toBeLessThan(20);
    expect(sizes[49]! - sizes[0]!).toBeLessThanOrEqual(1);
  });
  it('a fact found again stays where it first stood, so what was sent before is sent the same', () => {
    const supply = compose({ items: [row(1, 'أ.')], found: [ids[1]], inPlace: [place('أول', [1]), place('تاني', [1])] });
    expect(supply.placed!.map(({ said }) => said)).toEqual(['أول']);
  });
});

describe('ISR-01 Stage 5: what was said in another conversation and is not learned yet', () => {
  const one = (user: string, reply: string, after: string | null) => ({ user, reply, after });
  it('stands where it was said, whole', () => {
    expect(withSaidElsewhere(talk('الاتنين', 'أ', 'بعدها', 'ب', 'دلوقتي'), [one('قبل كله', 'ر', null), one('لأ التلات', 'تمام', 'الاتنين')]).map(({ content }) => content))
      .toEqual(['قبل كله', 'ر', 'الاتنين', 'أ', 'لأ التلات', 'تمام', 'بعدها', 'ب', 'دلوقتي']);
  });
  it('what nobody answered leads the next message, set apart from what is said now', () => {
    const messages = withSaidElsewhere(talk('الاتنين', 'أ', 'دلوقتي'), [one('لأ التلات', '', 'الاتنين')]);
    expect(messages).toHaveLength(3);
    expect(messages[2].content).toBe(`${ELSEWHERE_UNANSWERED_LABEL}\nلأ التلات\n[Now]\nدلوقتي`);
  });
  it('a message that is no longer in the window places it before the rest, and the request still reconciles', async () => {
    const { conversation } = await sent(answer({ elsewhere: [one('من بره', 'رد', 'مش موجودة')], items: [row(1, 'أ.')], inPlace: [place('هنا', [1])] }), talk('هنا', 'رد', 'دلوقتي'));
    expect(conversation).toEqual(['USER: من بره', 'ASSISTANT: رد', 'DATA: <in_play>\nm1 2026-12-01: أ.\n</in_play>', 'USER: هنا', 'ASSISTANT: رد', 'DATA: ', 'USER: دلوقتي']);
  });
});

describe('ISR-01 Stage 5: the switch and its failures', () => {
  const old = { supply: jest.fn(async () => ({ outcome: 'SUPPLIED', knowledge: { aboutThisPerson: [], inPlay: [] }, overflow: [], handles: [], together: [], saidIn: new Map() })), borrow: () => [] };
  const turn = { userId: USER, accessToken: 't', sessionId: 's', turnId: TURN, content: 'كلام', role: 'REPLY' as const, covered: Promise.resolve(true) };
  const before = { ...process.env };
  afterEach(() => { process.env = { ...before }; jest.clearAllMocks(); });
  const adapter = (living: object) => new PersonalReplyKnowledgeAdapter(old as never, { queryFor: () => null } as never, living as never);
  it('a process that does not host the unified path never asks for it', async () => {
    const living = { supply: jest.fn() };
    await adapter(living).supply(turn);
    process.env.ISR_UNIFIED_WORKER = 'on'; // still a test process
    await adapter(living).supply(turn);
    expect(living.supply).not.toHaveBeenCalled();
    expect(old.supply).toHaveBeenCalledTimes(2);
  });
  it('a hosted process falls back to the present path for a person it is not on for, with one search vector', async () => {
    process.env.NODE_ENV = 'production';
    process.env.ISR_UNIFIED_WORKER = 'on';
    await adapter({ supply: async () => null }).supply(turn);
    expect(old.supply).toHaveBeenCalledTimes(1);
    const result = { knowledge: { aboutThisPerson: [], inPlay: [] }, overflow: [], handles: [] };
    expect(await adapter({ supply: async () => result }).supply(turn)).toBe(result);
    expect(old.supply).toHaveBeenCalledTimes(1);
  });
  it('an outage gives no knowledge and says so; a refusal or a malformed answer stops the turn; never a silent other path', async () => {
    const service = (reply: unknown) => new LivingKnowledgeService({ rpc: async () => { if (reply instanceof Error) throw reply; return reply; } } as never);
    await expect(service(new Error('timeout')).supply(turn, null)).rejects.toMatchObject({ message: 'PERSONAL_KNOWLEDGE_UNAVAILABLE' });
    await expect(service(new DataApiError(403)).supply(turn, null)).rejects.toBeInstanceOf(DataApiError);
    await expect(service(answer({ found: [ids[1]] })).supply(turn, null)).rejects.toThrow();
    expect(await service({ state: 'OTHER_PATH' }).supply(turn, null)).toBeNull();
    expect((await service({ state: 'UNUSABLE' }).supply(turn, null))?.handles).toEqual([]);
  });
});
