// QAN-BL-INTEL-52 — what a reply's request really carries, under each state of the cognitive-analysis permission. Operator-only and FREE: a
// disposable local database (127.0.0.1:55840, i52_*), the REAL conversation service classes over it (the PostgREST stand-in of CTKL-01),
// and a scripted stand-in where the model would be: it records the request and answers what the scene says. It proves what the model is GIVEN and what the app does
// with an answer; it says nothing about how the real Luna understands or whether she asks.
//
//   DATABASE_URL=postgres://postgres:postgres@127.0.0.1:55840/i52_x ts-node scripts/intel-semantic-review-01/intel-52/what-a-reply-carries.ts
//
// Every scene is one person. A scene passes only as a whole; the process ends with 1 if any failed. Run on the code and the database from before
// 0312, the privacy scenes and the instruction scenes fail: that is the negative control.
import 'reflect-metadata';
import { strict as assert } from 'node:assert';
import { randomUUID } from 'node:crypto';
import { PostgrestEmulator, userToken } from '../../ctkl-01/memory/postgrest-emulator';
import { PersonalReplyKnowledgeAdapter } from '../../../apps/api/src/conversation/personal-reply-knowledge.adapter';
import { PersonalReplyRequestService } from '../../../apps/api/src/conversation/personal-reply-request.service';
import { ReplyContinuityRepository } from '../../../apps/api/src/conversation/reply-continuity.repository';
import { ConversationOrchestratorService } from '../../../apps/api/src/conversation/conversation-orchestrator.service';
import { ConversationRepository } from '../../../apps/api/src/conversation/conversation.repository';
import { ContextBuilderService } from '../../../apps/api/src/conversation/context-builder.service';
import { LiveCallConversationBinding } from '../../../apps/api/src/voice/call-turn/live-call-conversation.port';
import { LiveCallReplyService } from '../../../apps/api/src/conversation/live-call-reply.service';
import { SafetyResponseGateService } from '../../../apps/api/src/conversation/safety-response-gate.service';
import { SupabaseDataApiService } from '../../../apps/api/src/conversation/supabase-data-api.service';
import { SupabaseServiceRoleApiService } from '../../../apps/api/src/conversation/supabase-service-role-api.service';
import { CognitionGateService } from '../../../apps/api/src/cognition/cognition-gate.service';
import { UnifiedRetrievalService } from '../../../apps/api/src/hypothesis/unified-retrieval.service';
import { IntegratedContextBudgetAssemblerService } from '../../../apps/api/src/intelligence-runtime/integrated-context-budget-assembler.service';
import { MemoryDataApiService } from '../../../apps/api/src/memory/memory-data-api.service';
import { MemoryWriteEvaluatorService } from '../../../apps/api/src/memory/memory-write-evaluator.service';
import { MemoryControlRepository } from '../../../apps/api/src/memory/memory-control.repository';
import { MemoryControlService } from '../../../apps/api/src/memory/memory-control.service';
import { PersonalReplyKnowledgeService } from '../../../apps/api/src/memory/personal-reply-knowledge.service';
import { LivingKnowledgeService } from '../../../apps/api/src/unified/living-knowledge.service';
import { InteractionPreferencesRepository } from '../../../apps/api/src/interaction-preferences/interaction-preferences.repository';
import { InteractionPreferencesService } from '../../../apps/api/src/interaction-preferences/interaction-preferences.service';
import type { ModelRouter, ModelRouterRequest } from '../../../apps/api/src/model-router/model-router.types';
import { renderModelRequest } from '../../../apps/api/src/model-router/personal-request';
import { CorrelationService } from '../../../apps/api/src/observability/correlation.service';
import { TelemetryService } from '../../../apps/api/src/observability/telemetry.service';

type Json = any; // eslint-disable-line @typescript-eslint/no-explicit-any
const emu = new PostgrestEmulator(process.env.DATABASE_URL ?? '', { prefixes: ['i52_'] });
emu.install();
process.env.MODEL_PROVIDER = 'openai';

// What happens between two reads of one turn: a function that is not answered, or something the person does right after an answer.
const down = new Set<string>();
const after = new Map<string, () => Promise<void>>();
const emulated = globalThis.fetch;
globalThis.fetch = (async (input: unknown, init?: Json) => {
  const name = /\/rpc\/([a-z0-9_]+)/u.exec(String(input))?.[1] ?? '';
  if (down.has(name)) return new Response('{}', { status: 503 });
  const answer = await emulated(input as Parameters<typeof fetch>[0], init);
  const act = after.get(name);
  if (act) { after.delete(name); await act(); }
  return answer;
}) as typeof fetch;

const correlation = new CorrelationService();
const telemetry = new TelemetryService(correlation);
const dataApi = new SupabaseDataApiService();
const memoryApi = new MemoryDataApiService();
const serviceApi = new SupabaseServiceRoleApiService();
const conversation = new ConversationRepository(dataApi, serviceApi, correlation);
const requests: ModelRouterRequest[] = [];
let answer = 'ORDINARY-REPLY';
const router: ModelRouter = {
  generate: async (request) => { requests.push(request); return { content: answer, routingMetadata: { path: request.path }, usage: { inputTokens: null, outputTokens: null } }; },
  stream: async (request, options) => {
    requests.push(request);
    const performance = { language: 'ar-EG', directions: [], sensitive: false };
    options.onRelease('تمام. ', { performance, hints: [] });
    return { kind: 'COMPLETE' as const, text: 'تمام.', tail: '', performance, hints: [], intents: { action: null, preferences: [] } as never, routingMetadata: { path: 'FAST' as const }, usage: { inputTokens: 1, outputTokens: 1 } };
  },
};
const cognition = new CognitionGateService(serviceApi);
const personalReply = new PersonalReplyRequestService(new IntegratedContextBudgetAssemblerService(telemetry), telemetry, correlation,
  new PersonalReplyKnowledgeAdapter(new PersonalReplyKnowledgeService(serviceApi), new UnifiedRetrievalService(serviceApi as never), new LivingKnowledgeService(serviceApi)),
  new ReplyContinuityRepository(serviceApi), cognition);
const memoryControl = new MemoryControlService(new MemoryControlRepository(memoryApi, cognition, serviceApi), new MemoryWriteEvaluatorService(), { agrees: async () => true } as never);
const preferences = new InteractionPreferencesService(new InteractionPreferencesRepository(dataApi));
const orchestrator = new ConversationOrchestratorService(
  conversation, new ContextBuilderService(conversation), new SafetyResponseGateService(), personalReply, router, correlation, telemetry, memoryControl, preferences,
);
const calls = new LiveCallReplyService(new LiveCallConversationBinding(), dataApi, new SafetyResponseGateService(), preferences, personalReply, router, conversation, null, memoryControl, conversation);

// ------------------------------------------------------------------------------------------------ the person
let V1 = ''; let V2 = ''; // two texts of this run's own, later than any the database holds
const install = (version: string) => emu.owner("SELECT * FROM cognition_private.install_consent_text_v1($1, 'نص موافقة اصطناعي للاختبار', 'synthetic test consent text')", [version]);
const act = async (command: string, user: string, ...more: string[]) => {
  const values = [user, randomUUID(), ...more];
  return (await emu.asService(`SELECT outcome FROM public.${command}(${values.map((_, i) => `$${i + 1}`).join(', ')})`, values))[0].outcome as string;
};
const grant = (user: string, version = V1) => act('server_grant_cognitive_consent_v1', user, version);
const withdraw = async (user: string) => { assert.equal(await act('server_withdraw_cognitive_consent_v1', user), 'WITHDRAWN'); };
const standing = async (user: string) => (await emu.asService('SELECT consent_state AS s, permitted AS p FROM public.server_cognition_begin_v1($1)', [user]))[0] as { s: string; p: boolean };
async function person(agreed = true): Promise<{ user: string; session: string }> {
  const user = randomUUID();
  await emu.owner('INSERT INTO auth.users(id) VALUES ($1)', [user]);
  if (agreed) assert.equal(await grant(user), 'GRANTED');
  const session = randomUUID();
  await conversation.createSession(userToken(user), session);
  return { user, session };
}
type Person = Awaited<ReturnType<typeof person>>;
interface Said { reply: string; request: ModelRouterRequest | undefined; reads: string[]; turnId: string }
async function say(p: Person, content: string, scripted = 'ORDINARY-REPLY'): Promise<Said> {
  answer = scripted;
  const [before, from] = [requests.length, emu.census.length];
  const turn = await conversation.createTurn(userToken(p.user), { id: randomUUID(), sessionId: p.session, userId: p.user, content });
  const result = await correlation.runRequest(() => orchestrator.orchestrate(userToken(p.user), p.user, turn!));
  return { reply: result.assistantTurn!.content, request: requests.slice(before).at(-1), reads: emu.census.slice(from).map(({ name }) => name), turnId: turn!.id };
}
const memories = (user: string) => emu.owner('SELECT id, content, status FROM public.memories WHERE user_id = $1 ORDER BY created_at, id', [user]) as Promise<Array<{ id: string; content: string; status: string }>>;
const commands = (user: string) => emu.owner('SELECT kind, outcome FROM public.memory_control_commands WHERE user_id = $1 ORDER BY created_at, id', [user]) as Promise<Array<{ kind: string; outcome: string }>>;
/** Fixture only: time goes by (the product's own guards let no command do this). */
async function asIfEarlier(changes: Array<[string, unknown[]]>): Promise<void> {
  const c = await emu.pool.connect();
  try { await c.query('BEGIN'); await c.query("SET LOCAL session_replication_role = 'replica'"); for (const [sql, values] of changes) await c.query(sql, values); await c.query('COMMIT'); } finally { c.release(); }
}
const learned = async (user: string) => Number((await emu.owner('SELECT count(*)::int AS n FROM cognition_private.learned_turns WHERE user_id = $1', [user]))[0].n);

// ------------------------------------------------------------------------------------------------ what was sent
const rendered = (request: ModelRouterRequest | undefined) => { assert.ok(request, 'the message reached the model'); return renderModelRequest(request); };
const memoryLine = (request: ModelRouterRequest | undefined) => rendered(request).instructions.split('\n').find((line) => /^MEMORY(?: —|:)/u.test(line))!;
const everything = (request: ModelRouterRequest | undefined) => { const r = rendered(request); return [r.instructions, ...r.messages.map(({ content }) => content)].join('\n'); };
/** All of the request but the person's own messages: the replies, the instructions, what is known and the moment. */
const notTheirOwnWords = (request: ModelRouterRequest | undefined) => { const r = rendered(request); return [r.instructions, ...r.messages.filter(({ role }) => role !== 'USER').map(({ content }) => content)].join('\n'); };
const replies = (request: ModelRouterRequest | undefined) => rendered(request).messages.filter(({ role }) => role === 'ASSISTANT').map(({ content }) => content);

// The approved texts (PO, 2026-12-26), written here a second time on purpose: this file does not take them from the code it checks.
const TEXT_A = 'MEMORY — What you carry forward for them, where they have allowed it. After a reply the app may keep something they said or update what changed. An ordinary correction needs no confirmation: what they now say holds from this moment. Forgetting is a sensitive step and always needs their confirmation: when they want something forgotten, ask them, naming it in your own words, and end your reply with [[mem:FORGET | item: its handle or their words | said: their words]]. For a correction you would rather confirm first, [[mem:CORRECT | item: its handle or their words | to: the statement as it should now read | said: their words]] asks the same way. said is copied exactly from their message. For these two lines the app acts only once they confirm, by saying so here in the conversation (no window or buttons appear), and tells them what happened. <now> shows what was actually kept, corrected or forgotten since your last reply, or could not be; until it shows there, do not say it is saved or removed. There is no page for editing it.';
const TEXT_B = 'MEMORY — What you carry forward for them, where they have allowed it. Automatic personal-knowledge updates are not running for them now. What they now say still holds in this conversation, but what is stored stays as it was: an item that is no longer true, because it was wrong or because their life has changed, may appear again in later conversations unless they confirm the change. Whether that is worth asking about, and when, is yours to judge. Forgetting is a sensitive step and always needs their confirmation: when they want something forgotten, ask them, naming it in your own words, and end your reply with [[mem:FORGET | item: its handle or their words | said: their words]]. To update stored personal knowledge through a correction, the person must confirm it: [[mem:CORRECT | item: its handle or their words | to: the statement as it should now read | said: their words]] at the end of a reply that asks them opens that confirmation. said is copied exactly from their message. For these two lines the app acts only once they confirm, by saying so here in the conversation (no window or buttons appear), and tells them what happened. <now> shows what was actually kept, corrected or forgotten since your last reply, or could not be; until it shows there, do not say it is saved or removed. There is no page for editing it.';
const TEXT_C = 'MEMORY: Stored personal knowledge is not available to you while their cognitive-analysis permission is withdrawn. Automatic personal-knowledge updates are not running. What they now say still holds in this conversation. A correction can still update stored personal knowledge once they confirm it: [[mem:CORRECT | item: their words | to: the statement as it should now read | said: their words]] at the end of a reply that asks them opens that confirmation. They confirm by saying so here in the conversation (no window or buttons appear). said is copied exactly from their message. The app reports the operation\'s result; do not claim it has completed before that result.';

// ------------------------------------------------------------------------------------------------ the scenes
const CITY = 'أنا ساكن في أكتوبر'; const NEW_CITY = 'أنا ساكن في طنطا'; const NILE = 'أنا بحب كافيه النيل'; const ZAMALEK = 'أنا بحب كافيه الزمالك';
const correction = (item: string, to: string, said: string) => `تحب أخليها كده عندي؟\n[[mem:CORRECT | item: ${item} | to: ${to} | said: ${said}]]`;
async function knows(p: Person, ...facts: string[]): Promise<void> { for (const fact of facts) assert.match((await say(p, `افتكر إن${fact.replace(/^أنا /u, 'ي ')}`)).reply, /سأتذكّر/u); }
/** Everything the app itself writes about what is stored, each kind once. */
async function everyMemoryExchange(p: Person): Promise<void> {
  await knows(p, CITY, NILE, ZAMALEK);
  const list = (await say(p, 'انت فاكر عني إيه؟')).reply;
  for (const fact of [CITY, NILE, ZAMALEK]) assert.ok(list.includes(fact), 'the inspection lists it');
  const which = (await say(p, 'انسى موضوع الكافيه')).reply;
  assert.ok(which.includes(NILE) && which.includes(ZAMALEK), 'the list of matching facts');
  await say(p, 'لا');
  const asked = await say(p, 'انا نقلت طنطا', `كنت عارف إنك ${CITY.slice(4)}. ${correction(CITY, NEW_CITY, 'انا نقلت طنطا')}`);
  assert.ok(asked.reply.includes('أكتوبر') && !asked.reply.includes('[[mem:'));
  const done = (await say(p, 'أيوه')).reply;
  assert.ok(done.includes(CITY) && done.includes(NEW_CITY), 'the confirmation quotes what was and what is');
  assert.equal((await say(p, 'النهارده الجو حلو', 'يوم لطيف فعلًا.')).reply, 'يوم لطيف فعلًا.');
}
const STORED = ['ساكن في أكتوبر', 'ساكن في طنطا', 'كافيه النيل', 'كافيه الزمالك'];
const carriesNothingStored = (request: ModelRouterRequest | undefined) => {
  const text = notTheirOwnWords(request);
  assert.deepEqual(STORED.filter((words) => text.includes(words)), [], 'nothing stored is in the request');
};
const visible = async (p: Person) => ((await dataApi.request(userToken(p.user), `conversation_turns?select=id,content&session_id=eq.${p.session}&order=created_at.asc,id.asc`)) as Json[]).map((t) => t.content as string);
const NOW_SAID = 'عامل إيه النهارده؟';
/** A reply asks, the person says yes: whatever the permission, the correction is made and the permission stays. */
async function correctsByConfirmation(p: Person, from: string, to: string): Promise<void> {
  const [was, before] = [await standing(p.user), await learned(p.user)];
  const said = `انا دلوقتي ${to.slice(4)}`;
  await say(p, said, correction(from, to, said));
  assert.deepEqual((await commands(p.user)).at(-1), { kind: 'CORRECT', outcome: 'CLARIFICATION_REQUIRED' });
  assert.match((await say(p, 'أيوه')).reply, /صحّحتها/u);
  const now = await memories(p.user);
  assert.equal(now.filter((m) => m.status === 'ACTIVE' && m.content.includes(to.slice(4))).length, 1);
  assert.equal(now.some((m) => m.status === 'ACTIVE' && m.content.includes(from.slice(4))), false);
  assert.deepEqual(await standing(p.user), was, 'a correction does not touch the permission');
  assert.equal(await learned(p.user), before, 'and starts no analysis');
}

const scenes: Array<readonly [string, () => Promise<void>]> = [
  ['1 AUTHORIZED: text A letter for letter; what is stored and the whole history are given; one permission read; correction by confirmation', async () => {
    const p = await person(); await everyMemoryExchange(p);
    const s = await say(p, 'فاكر انا ساكن في طنطا فين؟');
    assert.equal(memoryLine(s.request), TEXT_A);
    for (const words of STORED) assert.ok(notTheirOwnWords(s.request).includes(words), words);
    assert.equal(s.reads.filter((n) => /^server_(?:reply_permission|cognitive_provider_covered)_v1$/u.test(n)).length, 1);
    await correctsByConfirmation(p, NEW_CITY, 'أنا ساكن في أسوان');
  }],
  // R3 WP4-B (0332), the words of the paid check: a wrong list, then "no, and forget the loan", then "yes, all of it".
  ['R3 WP4-B: a refusal and a new request in one message are two requests; the later yes is to the new one, and what it forgets is given nowhere afterwards', async () => {
    const LOAN = 'أنا واخد سلفة من البنك'; const LOAN_WORDS = 'سلفة';
    const p = await person(); await knows(p, CITY, NILE, ZAMALEK, LOAN);
    const open = async () => (await emu.owner("SELECT c.id FROM public.memory_control_commands c WHERE c.user_id = $1 AND c.outcome = 'CLARIFICATION_REQUIRED' AND NOT EXISTS (SELECT 1 FROM public.memory_control_commands a WHERE a.answers_command_id = c.id) ORDER BY c.created_at DESC LIMIT 1", [p.user]))[0]?.id.slice(0, 8) as string | undefined;
    const held = async () => (await memories(p.user)).filter((m) => m.status === 'ACTIVE').map((m) => m.content).join(' | ');
    await say(p, 'انسى موضوع الكافيه');
    const both = 'لا مش دول، انسى السلفة';
    const second = await say(p, both, `[[mem:ANSWER | question: ${await open()} | refuse: all | said: لا مش دول]]\nتمام. أنسى موضوع السلفة؟\n[[mem:FORGET | item: ${LOAN} | said: انسى السلفة]]`);
    assert.equal(second.reply, 'حسنًا، لم أغيّر شيئًا.\n\nتمام. أنسى موضوع السلفة؟');
    assert.deepEqual((await commands(p.user)).slice(-2).map((c) => c.outcome), ['CLARIFICATION_DECLINED', 'CLARIFICATION_REQUIRED']);
    for (const words of ['النيل', 'الزمالك', LOAN_WORDS]) assert.ok((await held()).includes(words), 'nothing is forgotten without a yes');
    // Her yes: the question she is given is the new one, and only it.
    const question = (await open())!; const yes = 'أيوه انساه كله';
    const done = await say(p, yes, `[[mem:ANSWER | question: ${question} | confirm: all | said: ${yes}]]`);
    const given = everything(done.request).split('\n').filter((line) => line.includes(question)).join('\n');
    assert.ok(given.includes(question) && given.includes(LOAN_WORDS) && !given.includes('كافيه النيل'), 'the open question is the loan');
    assert.ok(!(await held()).includes(LOAN_WORDS)); assert.ok((await held()).includes('النيل') && (await held()).includes('الزمالك'), 'what was refused is kept');
    assert.deepEqual((await commands(p.user)).at(-1), { kind: 'FORGET', outcome: 'FORGOTTEN' });
    assert.ok(!/نافذة|زر/u.test(done.reply));
    // (the reading that looks for the rest of the matter: until it is done, what may be part of it is held back as well, 0310)
    for (let n = 0; n < 20; n += 1) {
      const x = (await emu.asService('SELECT public.server_claim_forget_scope_v1(NULL, $1, 48000) AS s', [p.user]))[0].s; if (!x) break;
      await emu.asService("SELECT public.server_name_forgotten_words_v1($1, $2, $3::uuid[], $5::jsonb, '{}'::uuid[], $4) AS r", [x.scopeId, x.userId, x.originTurnIds, x.attempt,
        JSON.stringify(x.turns.filter((t: Json) => t.content.includes(LOAN_WORDS)).map((t: Json) => ({ turnId: t.turnId, start: null, end: null })))]);
    }
    const now = (await say(p, 'انت فاكر عني إيه؟')).reply; assert.ok(!now.includes(LOAN_WORDS) && now.includes('النيل'));
    await conversation.createSession(userToken(p.user), p.session = randomUUID());
    const later = await say(p, 'أنا بفكر في فلوسي الشهر ده'); assert.ok(!everything(later.request).includes(LOAN_WORDS), 'another conversation is given none of it');
  }],
  ['2 NEVER AUTHORIZED: text B, with something stored and with nothing; correction by confirmation; still not authorized', async () => {
    const p = await person(false);
    assert.equal(memoryLine((await say(p, NOW_SAID)).request), TEXT_B);
    await knows(p, CITY);
    assert.equal(memoryLine((await say(p, 'فاكر انا ساكن في أكتوبر؟')).request), TEXT_B);
    await correctsByConfirmation(p, CITY, NEW_CITY);
    assert.equal((await standing(p.user)).p, false);
  }],
  ['3 WITHDRAWN: text C; none of the app\'s exchanges about what is stored; the person\'s words, the other replies and the conversation they see stay', async () => {
    const p = await person(); await everyMemoryExchange(p);
    const seen = await visible(p);
    await withdraw(p.user);
    const s = await say(p, NOW_SAID);
    carriesNothingStored(s.request);
    assert.equal(memoryLine(s.request), TEXT_C);
    const sent = rendered(s.request).messages.filter(({ role }) => role === 'USER').map(({ content }) => content);
    for (const theirs of ['انت فاكر عني إيه؟', 'انسى موضوع الكافيه', 'انا نقلت طنطا', NOW_SAID]) assert.ok(sent.some((m) => m.includes(theirs)), theirs);
    assert.ok(replies(s.request).includes('يوم لطيف فعلًا.'), 'an ordinary reply is given as it was');
    assert.deepEqual((await visible(p)).slice(0, seen.length), seen, 'the person sees what was said');
    // The next request too, and what they ask of the app afterwards is theirs to see and not hers to be told.
    assert.ok((await say(p, 'انت فاكر عني إيه؟')).reply.includes(NEW_CITY));
    carriesNothingStored((await say(p, 'طيب شكرا')).request);
  }],
  ['3 WITHDRAWN: a question ANDEEL asks afterwards stays hers; the correction is made once confirmed; its result is not handed back; still withdrawn', async () => {
    const p = await person(); await knows(p, CITY); await withdraw(p.user);
    const said = 'انا نقلت طنطا';
    await say(p, said, correction(CITY, NEW_CITY, said));
    const reply = (await say(p, 'بص، انا تعبان النهارده')).request;
    assert.ok(replies(reply).includes('تحب أخليها كده عندي؟'), 'she sees what she asked');
    await correctsByConfirmation(p, CITY, NEW_CITY);
    carriesNothingStored((await say(p, NOW_SAID)).request);
    assert.equal((await standing(p.user)).s, 'WITHDRAWN');
  }],
  ['4 PAUSED: text B; what is stored may still be used; correction by confirmation; still paused', async () => {
    const p = await person(); await everyMemoryExchange(p);
    await act('server_pause_cognitive_analysis_v1', p.user);
    const s = await say(p, 'فاكر انا ساكن في طنطا فين؟');
    assert.equal(memoryLine(s.request), TEXT_B);
    assert.ok(replies(s.request).some((r) => r.includes(NILE)));
    await correctsByConfirmation(p, NEW_CITY, 'أنا ساكن في أسوان');
    assert.equal((await standing(p.user)).s, 'PAUSED');
  }],
  ['5 RESTORED: after a pause and after a withdrawal, text A and the exchanges as they were', async () => {
    const p = await person(); await everyMemoryExchange(p);
    await act('server_pause_cognitive_analysis_v1', p.user); await act('server_resume_cognitive_analysis_v1', p.user);
    assert.equal(memoryLine((await say(p, NOW_SAID)).request), TEXT_A);
    await withdraw(p.user); assert.equal(await grant(p.user), 'GRANTED');
    const s = await say(p, NOW_SAID);
    assert.equal(memoryLine(s.request), TEXT_A);
    assert.ok(replies(s.request).some((r) => r.includes(NILE)));
  }],
  ['7 THE PERMISSION CANNOT BE READ: text B beside what is stored, today\'s short line without; never text A, never analysis; the withdrawal still holds', async () => {
    const p = await person(); await knows(p, CITY);
    const reads = ['server_reply_permission_v1', 'server_cognitive_provider_covered_v1'];
    reads.forEach((name) => down.add(name));
    try {
      const s = await say(p, 'فاكر انا ساكن في أكتوبر؟');
      assert.equal(s.reply, 'ORDINARY-REPLY');
      assert.notEqual(memoryLine(s.request), TEXT_A);
      assert.equal(memoryLine(s.request), rendered(s.request).messages.some(({ role, content }) => role === 'DATA' && content.includes(CITY)) ? TEXT_B
        : 'MEMORY: what you carry forward for this person, when they have allowed it; it is not available to them now.');
      const q = await person(); await everyMemoryExchange2(q); // (granted reads are down: only the app's own replies are needed)
      await withdraw(q.user);
      const w = await say(q, NOW_SAID);
      carriesNothingStored(w.request);
      assert.notEqual(memoryLine(w.request), TEXT_A);
    } finally { reads.forEach((name) => down.delete(name)); }
  }],
  ['8 WITHDRAWN WHILE THE REPLY IS PREPARED, after its history was read: the request carries none of it', async () => {
    const p = await person(); await everyMemoryExchange(p);
    after.set('server_withheld_words_v1', () => withdraw(p.user));
    const s = await say(p, NOW_SAID);
    assert.equal((await standing(p.user)).s, 'WITHDRAWN');
    carriesNothingStored(s.request); assert.equal(memoryLine(s.request), TEXT_C);
    // Read once more for that one message only.
    assert.equal(s.reads.filter((n) => n === 'server_withheld_words_v1').length, 2);
  }],
  ['8 WITHDRAWN WHILE THE REPLY IS PREPARED, after the permission was read: the knowledge read says so, and the request carries none of it', async () => {
    const p = await person(); await everyMemoryExchange(p);
    after.set('server_reply_permission_v1', () => withdraw(p.user));
    after.set('server_cognitive_provider_covered_v1', () => withdraw(p.user));
    const s = await say(p, NOW_SAID);
    assert.equal((await standing(p.user)).s, 'WITHDRAWN');
    carriesNothingStored(s.request); assert.equal(memoryLine(s.request), TEXT_C);
  }],
  ['8 long after the withdrawal nothing is read twice', async () => {
    const p = await person(); await knows(p, CITY); await withdraw(p.user);
    await asIfEarlier([["UPDATE cognition_private.consent_heads SET withdrawn_at = withdrawn_at - interval '1 hour' WHERE user_id = $1", [p.user]],
      ["UPDATE public.conversation_turns SET created_at = created_at - interval '2 hours' WHERE user_id = $1", [p.user]]]);
    const s = await say(p, NOW_SAID);
    carriesNothingStored(s.request); assert.equal(memoryLine(s.request), TEXT_C);
    assert.equal(s.reads.filter((n) => n === 'server_withheld_words_v1').length, 1);
    assert.equal(s.reads.filter((n) => n === 'server_reply_permission_v1').length, 1);
  }],
  ['LIVE CALL: the same texts and the same protection, for what was written before the call and what was said in it; other replies stay', async () => {
    const p = await person(); await everyMemoryExchange(p);
    // A question waiting from writing is answered yes in the call, and the app says so aloud.
    const said = 'انا دلوقتي ساكن في أسوان';
    await say(p, said, correction(NEW_CITY, 'أنا ساكن في أسوان', said));
    const call = randomUUID();
    await emu.owner(`INSERT INTO voice_private.calls (id, user_id, session_id, client_instance_id, state, connection_epoch, connect_deadline, seat_lease_until)
      VALUES ($1, $2, $3, $4, 'CONNECTING', 1, clock_timestamp() + interval '10 minutes', clock_timestamp() + interval '10 minutes')`, [call, p.user, p.session, randomUUID()]);
    const half = async (index: number, content: string) => {
      const turn = randomUUID();
      await emu.owner(`INSERT INTO public.conversation_turns (id, session_id, user_id, role, status, content, processing_path, routing_reason) VALUES ($1, $2, $3, 'USER', 'GENERATING', $4, 'FAST', 'RUNTIME_ROUTING_V2_FAST_DEFAULT')`, [turn, p.session, p.user, content]);
      await emu.owner(`INSERT INTO public.conversation_call_turns (turn_id, user_id, session_id, call_id, call_turn_index, turn_role, turn_channel) VALUES ($1, $2, $3, $4, $5, 'USER', 'SPEECH')`, [turn, p.user, p.session, call, index]);
      return turn;
    };
    const closed = (turn: string, content: string) => emu.owner(`WITH said AS (UPDATE public.conversation_turns SET status = 'COMPLETED', completed_at = clock_timestamp() WHERE id = $1)
      INSERT INTO public.conversation_turns (id, session_id, user_id, role, status, content, processing_path, routing_reason, source_turn_id, completed_at)
      VALUES ($2, $3, $4, 'ASSISTANT', 'COMPLETED', $5, 'FAST', 'RUNTIME_ROUTING_V2_FAST_DEFAULT', $1, clock_timestamp())`, [turn, randomUUID(), p.session, p.user, content]);
    const reply = async (index: number, content: string) => {
      const [turn, before, released] = [await half(index, content), requests.length, [] as string[]];
      const out = await correlation.runRequest(() => calls.reply({ userId: p.user, sessionId: p.session, callId: call, callTurnIndex: index, userTurnId: turn, content, accessToken: userToken(p.user),
        signal: new AbortController().signal, storeSafety: async () => undefined, release: (text: string) => { released.push(text); } } as never));
      assert.equal(out.kind, 'COMPLETE');
      return { turn, words: released.join(''), request: requests.slice(before).at(-1) };
    };
    const yes = await reply(1, 'أيوه');
    assert.ok(yes.words.includes('أسوان') && yes.words.includes('طنطا'), 'said aloud, by the app');
    await closed(yes.turn, yes.words);
    const two = await reply(2, 'تمام، الجو حلو'); await closed(two.turn, 'فعلًا، جو جميل.');
    const agreed = await reply(3, NOW_SAID);
    assert.equal(memoryLine(agreed.request), TEXT_A);
    assert.ok(notTheirOwnWords(agreed.request).includes('كافيه النيل') && replies(agreed.request).some((r) => r.includes('أسوان')));
    await withdraw(p.user);
    const s = await reply(4, NOW_SAID);
    carriesNothingStored(s.request); assert.equal(memoryLine(s.request), TEXT_C);
    assert.ok(!notTheirOwnWords(s.request).includes('ساكن في أسوان'));
    assert.ok(replies(s.request).some((r) => r.includes('فعلًا، جو جميل.')) && replies(s.request).some((r) => r.includes('يوم لطيف فعلًا.')));
  }],
  ['ORDINARY SPEECH reaches Luna: no question, no command, nothing stored changes (the eight messages, and one more; the expression of grief beside the quail cages)', async () => {
    const p = await person(); await knows(p, 'أنا عايز أعمل كام قفص سمان فوق السطوح', 'أنا بشرب سجاير');
    const [held, made] = [await memories(p.user), (await commands(p.user)).length];
    for (const words of ['مش عايز حاجة. كنت عايز أقولها لحد مش هيعيط', 'مش عارف أبدأ منين. بلال ما كانش بياخد حاجة', 'مش هعرف أقولها حلو. هقولها وأنا بدور على مفك',
      'أنا مش بعرف أقول لأ للناس، ودي مشكلتي من زمان.', 'مش هتصدق، هشام كلمني امبارح ورديت عليه واتصالحنا. وقال خلاص، صرف نظر عن بيع البيت طول ما أمي عايزة تقعد فيه.',
      'مش جايلي نوم. ماما صحتني ٣ مرات، مرتين عشان القطرة ومرة عشان المخدة.', 'مش بشتكي. هو كان ساكت زيادة', 'بطّلت سجاير من شهرين ولسه ماسك نفسي.', 'لأ مش عادي. اشتريت ترمس لوحدي وما عرفتش آكله.']) {
      const s = await say(p, words);
      assert.equal(s.reply, 'ORDINARY-REPLY', words);
      assert.ok(everything(s.request).includes(words));
    }
    assert.deepEqual(await memories(p.user), held);
    assert.equal((await commands(p.user)).length, made);
  }],
  ['A CORRECTION THE PERSON DOES NOT CONFIRM: a no, and an answer about something else, change nothing; in English as in Arabic', async () => {
    const p = await person(); await knows(p, CITY);
    const said = 'انا نقلت طنطا';
    await say(p, said, correction(CITY, NEW_CITY, said)); assert.match((await say(p, 'لا')).reply, /لم أغيّر شيئًا/u);
    await say(p, said, correction(CITY, NEW_CITY, said)); assert.equal((await say(p, 'بص سيبك، انا تعبان النهارده ومش قادر أتكلم')).reply, 'ORDINARY-REPLY');
    assert.equal((await say(p, 'أيوه')).reply, 'ORDINARY-REPLY', 'the question is over');
    assert.deepEqual((await memories(p.user)).map(({ status }) => status), ['ACTIVE']);
    const e = await person(); await say(e, 'Remember that I live in Giza');
    const moved = 'I moved to Tanta last week';
    await say(e, moved, `Should I update that?\n[[mem:CORRECT | item: I live in Giza | to: I live in Tanta | said: ${moved}]]`);
    assert.match((await say(e, 'yes')).reply, /corrected it/u);
    assert.deepEqual((await memories(e.user)).filter(({ status }) => status === 'ACTIVE').map(({ content }) => content), ['I live in Tanta']);
  }],
  // Last: a new text makes everybody's agreement one to an older version.
  ['6 AN OLDER VERSION OF THE TERMS: text B; what is stored may still be used; correction by confirmation; the permission unchanged', async () => {
    const p = await person(); await knows(p, CITY);
    await install(V2);
    assert.equal((await standing(p.user)).s, 'VERSION_NOT_CURRENT');
    const s = await say(p, 'فاكر انا ساكن في أكتوبر؟');
    assert.equal(memoryLine(s.request), TEXT_B);
    await correctsByConfirmation(p, CITY, NEW_CITY);
    assert.equal(await grant(p.user, V2), 'GRANTED');
    assert.equal(memoryLine((await say(p, NOW_SAID)).request), TEXT_A);
  }],
];
/** Without a permission answer nothing stored is needed by the scene: only what the app writes itself. */
async function everyMemoryExchange2(p: Person): Promise<void> {
  await knows(p, CITY, NILE, ZAMALEK);
  assert.ok((await say(p, 'انت فاكر عني إيه؟')).reply.includes(CITY));
  assert.ok((await say(p, 'انسى موضوع الكافيه')).reply.includes(NILE));
  await say(p, 'لا');
}

(async () => {
  const [{ n }] = await emu.owner("SELECT coalesce(max(substring(version FROM '[0-9]+$')::int), 0) AS n FROM cognition_private.consent_texts");
  [V1, V2] = [1, 2].map((more) => `COGNITIVE_ANALYSIS_V${Number(n) + more}`) as [string, string];
  await install(V1);
  const only = process.argv[2];
  let failed = 0;
  for (const [name, scene] of scenes) {
    if (only && !name.includes(only)) continue;
    down.clear(); after.clear();
    try { await scene(); process.stdout.write(`PASS ${name}\n`); } catch (error) {
      failed += 1;
      const e = error as Json;
      process.stdout.write(`FAIL ${name}\n     ${String(e?.message ?? e).split('\n').slice(0, process.env.LONG ? 60 : 4).join(' | ').slice(0, process.env.LONG ? 6000 : 420)}\n     ${String(e?.stack ?? '').split('\n').filter((l) => l.includes('what-a-reply')).slice(0, 2).join(' ')}\n`);
    }
  }
  if (emu.refusals.length) process.stdout.write(`emulator refusals: ${[...new Set(emu.refusals)].join(', ')}\n`);
  if (emu.errors.length) process.stdout.write(`emulator errors: ${[...new Set(emu.errors)].slice(0, 6).join(' ; ')}\n`);
  process.stdout.write(`${failed === 0 ? 'ALL PASSED' : `${failed} FAILED`}\n`);
  await emu.close();
  process.exit(failed === 0 ? 0 : 1);
})().catch((error) => { process.stderr.write(`${String((error as Json)?.stack ?? error)}\n`); process.exit(1); });
