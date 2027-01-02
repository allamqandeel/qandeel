// R3 WP5 (QAN-BL-NOTIF-03) — one reminder from the conversation to the phone's hands. Operator-only, FREE: a disposable local database (127.0.0.1:55850, isr_*).
//
//   DATABASE_URL=postgres://postgres:postgres@127.0.0.1:55850/isr_w5_e ts-node -T --project apps/api/tsconfig.scripts.json scripts/r3-wp5/reminders-end-to-end.ts
//
// REAL: the conversation service classes (written message, voice note with a written or a spoken reply, live call), the OpenAI router with its own release guard, the
// reminders service, controller and worker, the database (RLS and grants through the PostgREST stand-in), the clock - R1 waits for its minute -, Activity, the push
// planning / claiming / decision / projection / record, and the phone's own clients, controllers and presentation rule.
// STANDS IN: the words of Luna (scripted: this says nothing of how the real Luna understands), the push services of Google and Apple (this is no proof that a real
// phone is notified), and the HTTP layer with its sign-in.
import 'reflect-metadata';
import { strict as assert } from 'node:assert';
import { randomUUID } from 'node:crypto';
import { PostgrestEmulator, userToken } from '../ctkl-01/memory/postgrest-emulator';
import { ActivityRepository } from '../../apps/api/src/activity/activity.repository';
import { ActivityService } from '../../apps/api/src/activity/activity.service';
import { CognitionGateService } from '../../apps/api/src/cognition/cognition-gate.service';
import { ContextBuilderService } from '../../apps/api/src/conversation/context-builder.service';
import { ConversationOrchestratorService } from '../../apps/api/src/conversation/conversation-orchestrator.service';
import { ConversationRepository } from '../../apps/api/src/conversation/conversation.repository';
import { LiveCallReplyService } from '../../apps/api/src/conversation/live-call-reply.service';
import { PersonalReplyKnowledgeAdapter } from '../../apps/api/src/conversation/personal-reply-knowledge.adapter';
import { PersonalReplyRequestService } from '../../apps/api/src/conversation/personal-reply-request.service';
import { ReplyContinuityRepository } from '../../apps/api/src/conversation/reply-continuity.repository';
import { SafetyResponseGateService } from '../../apps/api/src/conversation/safety-response-gate.service';
import { SupabaseDataApiService } from '../../apps/api/src/conversation/supabase-data-api.service';
import { SupabaseServiceRoleApiService } from '../../apps/api/src/conversation/supabase-service-role-api.service';
import { UnifiedRetrievalService } from '../../apps/api/src/hypothesis/unified-retrieval.service';
import { IntegratedContextBudgetAssemblerService } from '../../apps/api/src/intelligence-runtime/integrated-context-budget-assembler.service';
import { InteractionPreferencesRepository } from '../../apps/api/src/interaction-preferences/interaction-preferences.repository';
import { InteractionPreferencesService } from '../../apps/api/src/interaction-preferences/interaction-preferences.service';
import { MemoryControlRepository } from '../../apps/api/src/memory/memory-control.repository';
import { MemoryControlService } from '../../apps/api/src/memory/memory-control.service';
import { MemoryDataApiService } from '../../apps/api/src/memory/memory-data-api.service';
import { MemoryWriteEvaluatorService } from '../../apps/api/src/memory/memory-write-evaluator.service';
import { PersonalReplyKnowledgeService } from '../../apps/api/src/memory/personal-reply-knowledge.service';
import { resolveOpenAIModel } from '../../apps/api/src/model-router/model-profile.registry';
import { OpenAIModelRouter } from '../../apps/api/src/model-router/providers/openai/openai-model-router';
import { CorrelationService } from '../../apps/api/src/observability/correlation.service';
import { TelemetryService } from '../../apps/api/src/observability/telemetry.service';
import { PushDispatcherWorker } from '../../apps/api/src/push/push-dispatcher.worker';
import { PushRepository } from '../../apps/api/src/push/push.repository';
import { PushService } from '../../apps/api/src/push/push.service';
import { REMINDER_COPY } from '../../apps/api/src/reminders/reminders.copy';
import { RemindersController } from '../../apps/api/src/reminders/reminders.controller';
import { RemindersService } from '../../apps/api/src/reminders/reminders.service';
import { RemindersWorker } from '../../apps/api/src/reminders/reminders.worker';
import { LivingKnowledgeService } from '../../apps/api/src/unified/living-knowledge.service';
import { LiveCallConversationBinding } from '../../apps/api/src/voice/call-turn/live-call-conversation.port';

// The phone's own modules, loaded when this runs and not named in an import: their types bring React Native's globals into the server's type check,
// where setTimeout would answer a number (API CI, "Type-check the operator scripts"). They are type-checked with the app itself.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AppModule = any;
const appModule = (path: string): AppModule => require(`../../apps/mobile/src/${path}`);
const { createRemindersController } = appModule('activity/reminders-controller');
const { decidePresentation } = appModule('activity/presentation');
const { PRODUCTION_CALL_TRUTH } = appModule('activity/call-truth');
const { ActivityApiClient } = appModule('runtime-entry/activity-api');

type Json = any; // eslint-disable-line @typescript-eslint/no-explicit-any
const emu = new PostgrestEmulator(process.env.DATABASE_URL ?? '', { prefixes: ['isr_'], poolMax: 16 });
emu.install();
process.env.MODEL_PROVIDER = 'openai';
const ZONE = 'Africa/Cairo';

// What happens between two reads of one turn: a database function that is not answered for one person.
const down = new Set<string>();
const emulated = globalThis.fetch;
globalThis.fetch = (async (input: unknown, init?: Json) => {
  const name = /\/rpc\/([a-z0-9_]+)/u.exec(String(input))?.[1] ?? '';
  if ([...down].some((key) => key.startsWith(`${name} `) && String(init?.body).includes(key.slice(name.length + 1)))) return new Response('{}', { status: 503 });
  return emulated(input as Parameters<typeof fetch>[0], init);
}) as typeof fetch;

// ------------------------------------------------------------------------------------------------ the composition
const correlation = new CorrelationService();
const telemetry = new TelemetryService(correlation);
const dataApi = new SupabaseDataApiService();
const serviceApi = new SupabaseServiceRoleApiService();
const conversation = new ConversationRepository(dataApi, serviceApi, correlation);
const reminders = new RemindersService(serviceApi, dataApi, telemetry);
const controller = new RemindersController(reminders);
const worker = () => new RemindersWorker(serviceApi, telemetry);
const activity = new ActivityService(new ActivityRepository(dataApi, serviceApi));
/** Luna's words, by the person's message: the stand-in where the provider would be. Each request is one request to her. */
const scripts = new Map<string, string | ((known: string) => string)>();
const requests: Array<{ said: string; known: string }> = [];
const answerTo = (body: Json): string => {
  const known = [body.instructions, ...(body.input as Json[]).map((m) => (typeof m.content === 'string' ? m.content : (m.content as Json[]).map((c) => c.text).join('\n')))].join('\n');
  const said = [...scripts.keys()].filter((key) => known.includes(key)).sort((x, y) => known.lastIndexOf(y) - known.lastIndexOf(x))[0];
  assert.ok(said, 'a message no scene wrote');
  requests.push({ said, known });
  const script = scripts.get(said)!;
  return typeof script === 'string' ? script : script(known);
};
const usage = { input_tokens: 10, output_tokens: 10, total_tokens: 20 };
const router = new OpenAIModelRouter(
  { apiKey: 'none', resolveModel: (path: Json) => resolveOpenAIModel(path, {}), maxOutputTokens: { FAST: 1024, DEEP: 2048, CRITICAL: 2048 }, timeoutMs: 25_000, maxRetries: 0 } as never,
  { responses: { create: async (body: Json) => { const text = answerTo(body); return { status: 'completed', output_text: text, output: [{ type: 'message', content: [{ type: 'output_text', text }] }], usage }; } } } as never,
  undefined,
  { stream: async (body: Json, _options: Json, onDelta: (text: string) => void) => { for (const piece of answerTo(body).match(/[\s\S]{1,7}/gu)!) { onDelta(piece); await Promise.resolve(); } return { status: 'completed', usage }; } } as never,
);
const cognition = new CognitionGateService(serviceApi);
const personalReply = new PersonalReplyRequestService(new IntegratedContextBudgetAssemblerService(telemetry), telemetry, correlation,
  new PersonalReplyKnowledgeAdapter(new PersonalReplyKnowledgeService(serviceApi), new UnifiedRetrievalService(serviceApi as never), new LivingKnowledgeService(serviceApi)),
  new ReplyContinuityRepository(serviceApi), cognition, undefined, reminders);
const memoryControl = new MemoryControlService(new MemoryControlRepository(new MemoryDataApiService(), cognition, serviceApi), new MemoryWriteEvaluatorService(), { agrees: async () => true } as never);
const preferences = new InteractionPreferencesService(new InteractionPreferencesRepository(dataApi));
const orchestrator = new ConversationOrchestratorService(conversation, new ContextBuilderService(conversation), new SafetyResponseGateService(), personalReply, router, correlation, telemetry,
  memoryControl, preferences, undefined, undefined, undefined, undefined, reminders);
const calls = new LiveCallReplyService(new LiveCallConversationBinding(), dataApi, new SafetyResponseGateService(), preferences, personalReply, router, conversation, null, memoryControl, conversation, null, reminders);

// ------------------------------------------------------------------------------------------------ the person and their phone
interface Person { readonly user: string; readonly session: string; readonly token: string; readonly app: AppModule; readonly pushed: Json[]; readonly pushToken: string }
const pushes = new Map<string, Json[]>();
const transport = { configured: true, send: async (token: string, message: Json) => { pushes.get(token)?.push({ ...message, at: Date.now() }); return { kind: 'ACCEPTED' as const }; } };
const dispatcher = () => new PushDispatcherWorker(new PushRepository(dataApi, serviceApi), telemetry, { FCM: transport, APNS: transport } as never);
/** The phone's own client, answered by the API's own controllers and services (the HTTP layer stands in). */
function appOf(user: string, token: string): AppModule {
  const request = { authenticatedUser: { userId: user, accessToken: token } } as never;
  const fetch = async (url: string, init?: Json) => {
    const { pathname, searchParams } = new URL(url);
    const [body, query] = [init?.body === undefined ? undefined : JSON.parse(String(init.body)), Object.fromEntries(searchParams)];
    const cancel = /^\/reminders\/([^/]+)\/cancel$/u.exec(pathname); const open = /^\/activity\/items\/([^/]+)\/open$/u.exec(pathname);
    let value: unknown;
    try {
      if (pathname === '/reminders') value = await controller.list(request);
      else if (cancel) value = await controller.cancel(request, cancel[1], body);
      else if (pathname === '/activity/attention') value = await activity.attention(user, token, query);
      else if (pathname === '/activity') value = await activity.page(user, token, query);
      else if (open) value = await activity.open(token, open[1]);
      else throw new Error(`no such route ${pathname}`);
    } catch (error) { if (String(error).includes('no such route')) throw error; return { ok: false, status: 503, json: async () => ({}) }; }
    return { ok: true, status: 200, json: async () => JSON.parse(JSON.stringify(value)) };
  };
  return new ActivityApiClient({ baseUrl: 'http://api.local', fetch: fetch as never });
}
async function person(): Promise<Person> {
  const user = randomUUID(); const token = userToken(user); const session = randomUUID(); const pushToken = `t-${randomUUID()}`;
  await emu.owner('INSERT INTO auth.users(id) VALUES ($1)', [user]);
  await conversation.createSession(token, session);
  await new PushService(new PushRepository(dataApi, serviceApi)).sync(token, { installationId: randomUUID(), platform: 'ANDROID', pushToken, apnsEnvironment: null, osPermission: 'GRANTED', timeZone: ZONE, locale: 'ar', appVersion: '1.0.0' });
  pushes.set(pushToken, []);
  return { user, session, token, app: appOf(user, token), pushed: pushes.get(pushToken)!, pushToken };
}
async function write(p: Person, said: string, script: string | ((known: string) => string), options: Json = { timeZone: ZONE }): Promise<string> {
  scripts.set(said, script);
  const turn = await conversation.createTurn(p.token, { id: randomUUID(), sessionId: p.session, userId: p.user, content: said });
  return (await correlation.runRequest(() => orchestrator.orchestrate(p.token, p.user, turn!, options))).assistantTurn!.content;
}
const at = (minutes: number) => {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: ZONE, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })
    .formatToParts(new Date(Date.now() + minutes * 60_000)).map(({ type, value }) => [type, value]));
  return `${parts.year}-${parts.month}-${parts.day} ${parts.hour}:${parts.minute}`;
};
const waiting = async (p: Person) => { const list = await p.app.readReminders(); assert.equal(list.kind, 'READ'); return (list as Json).reminders as Json[]; };
const tag = () => randomUUID().slice(0, 8);
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

// ------------------------------------------------------------------------------------------------ the scenes
const scenes: Record<string, () => Promise<string>> = {
  'R1 written request -> stored -> its own minute passes on the real clock -> phone notified once -> shown in the app -> opened': async () => {
    const p = await person(); const k = tag();
    const reply = await write(p, `فكّرني كمان دقيقة أكلّم العيادة ${k}`, `[[rem:SET | at: ${at(1)} | what: أكلّم العيادة]]\nحاضر، هفكّرك كمان دقيقة.`);
    assert.equal(reply, 'حاضر، هفكّرك كمان دقيقة.');
    const [one] = await waiting(p); assert.equal(one.what, 'أكلّم العيادة');
    const due = Date.parse(one.dueAt);
    // Two servers; the first of them stops before the minute comes (a restart), and a third takes its place.
    const first = worker(); await first.runOnce(); await first.onModuleDestroy();
    const servers = [worker(), worker()];
    await Promise.all(servers.map((s) => s.runOnce()));
    assert.equal((await waiting(p)).length, 1, 'not before its time');
    await sleep(Math.max(0, due - Date.now()) + 300);
    await Promise.all(servers.map((s) => s.runOnce()));
    await Promise.all([dispatcher().runOnce(), dispatcher().runOnce()]);
    await Promise.all(servers.map((s) => s.runOnce())); await dispatcher().runOnce();
    assert.equal(p.pushed.length, 1, 'notified once');
    assert.equal(p.pushed[0].body, REMINDER_COPY.due.ar, 'the lock screen does not show the words');
    assert.ok(!JSON.stringify(p.pushed[0]).includes('العيادة'));
    const shown = await p.app.readAttention(ZONE) as Json; assert.equal(shown.kind, 'READ', 'the app reads it');
    const decision = decidePresentation(shown.snapshot.interruptions, { foreground: true, surface: 'CONVERSATION', call: PRODUCTION_CALL_TRUTH, showing: false });
    assert.equal(decision.kind, 'PRESENT'); assert.equal((decision as Json).presented.item.body.ar, 'أكلّم العيادة');
    const opened = await p.app.open(p.pushed[0].data.item) as Json;
    assert.ok(JSON.stringify(opened).includes(p.session), 'it opens its conversation');
    assert.equal((await waiting(p)).length, 0);
    // The next reply knows it arrived.
    await write(p, `تمام ${k}`, 'تمام.');
    assert.match(requests.find((r) => r.said === `تمام ${k}`)!.known, /أكلّم العيادة/u);
    return `notified ${((p.pushed[0].at - due) / 1000).toFixed(1)} s after its moment (the worker asked at once; in production add up to 5 s, and up to the push poll)`;
  },
  'R2 several in one message, then one moved and one cancelled by conversation, by what Luna was told': async () => {
    const p = await person(); const k = tag();
    await write(p, `فكّرني بالدوا والرخصة ${k}`, `[[rem:SET | at: ${at(60)} | what: الدوا]]\n[[rem:SET | at: ${at(2000)} | what: الرخصة]]\nحاضر، الاتنين.`);
    assert.deepEqual((await waiting(p)).map((r) => r.what), ['الدوا', 'الرخصة']);
    const reply = await write(p, `خلّي الدوا بعد ساعتين وشيل الرخصة ${k}`, (known) => {
      const item = (what: string) => new RegExp(`"item":"(T\\d+)"[^}]*"what":"${what}"`, 'u').exec(known)?.[1] ?? assert.fail(`Luna was not told of ${what}`);
      return `[[rem:CHANGE | item: ${item('الدوا')} | at: ${at(120)}]]\n[[rem:CANCEL | item: ${item('الرخصة')}]]\nتمام، اتأجل الدوا واتشال التاني.`;
    });
    assert.equal(reply, 'تمام، اتأجل الدوا واتشال التاني.');
    const left = await waiting(p);
    assert.deepEqual(left.map((r) => r.what), ['الدوا']); assert.ok(Math.abs(Date.parse(left[0].dueAt) - Date.now() - 7_200_000) < 120_000);
    return 'two made, one moved, one cancelled, no extra request to Luna';
  },
  'R3 what was not done is never said to be done': async () => {
    const p = await person(); const k = tag();
    const claim = 'حاضر، عملته.';
    assert.equal(await write(p, `فكّرني امبارح ${k}`, `[[rem:SET | at: ${at(-60)} | what: فات]]\n${claim}`), REMINDER_COPY.past.ar);
    assert.equal(await write(p, `الغي تذكير مش موجود ${k}`, `[[rem:CANCEL | item: T9]]\n${claim}`), REMINDER_COPY.notFound.ar);
    assert.equal(await write(p, `سطر مش مفهوم ${k}`, `[[rem:SET | at: بكرة | what: حاجة]]\n${claim}`), REMINDER_COPY.failed.ar);
    down.add(`server_apply_reminders_v1 ${p.user}`);
    assert.equal(await write(p, `فكّرني والقاعدة واقفة ${k}`, `[[rem:SET | at: ${at(60)} | what: حاجة]]\n${claim}`), REMINDER_COPY.failed.ar);
    down.clear();
    assert.equal(await write(p, `فكّرني من غير توقيت ${k}`, `[[rem:SET | at: ${at(60)} | what: حاجة]]\n${claim}`, {}), REMINDER_COPY.failed.ar, 'the phone did not say where it is');
    assert.equal((await waiting(p)).length, 0);
    return 'past, unknown, unreadable, no answer, no zone: five truths, nothing stored';
  },
  'R4 voice note, answered in writing and aloud: done before a word is heard': async () => {
    const p = await person(); const k = tag();
    assert.equal(await write(p, `رسالة صوتية مكتوب ردها ${k}`, `[[rem:SET | at: ${at(60)} | what: أول]]\nحاضر.`, { modality: 'VOICE_NOTE', timeZone: ZONE }), 'حاضر.');
    const heard: string[] = []; const before: number[] = []; let ended: Json;
    const sink = { replyId: randomUUID(), signal: new AbortController().signal, release: (piece: string) => { heard.push(piece); before.push(requests.length); }, end: (e: Json) => { ended = e; } };
    const stored = await write(p, `رسالة صوتية مسموع ردها ${k}`, `[[rem:SET | at: ${at(90)} | what: تاني]]\nحاضر، سجلته. يومك سعيد.`, { modality: 'VOICE_NOTE', timeZone: ZONE, liveReply: sink });
    assert.equal(heard.join('').trim(), stored); assert.ok(!stored.includes('[[')); assert.equal(ended.kind, 'COMPLETE');
    assert.deepEqual((await waiting(p)).map((r) => r.what), ['أول', 'تاني']);
    heard.length = 0;
    const failed = await write(p, `رسالة صوتية لوقت فات ${k}`, `[[rem:SET | at: ${at(-90)} | what: فات]]\nحاضر، سجلته.`, { modality: 'VOICE_NOTE', timeZone: ZONE, liveReply: sink });
    assert.equal(failed, REMINDER_COPY.past.ar); assert.equal(heard.join('').trim(), failed, 'the claim was never heard');
    return 'both kinds of reply; a claim that was not true was never heard';
  },
  'R5 in a live call': async () => {
    const p = await person(); const k = tag(); const call = randomUUID();
    await emu.owner(`INSERT INTO voice_private.calls (id, user_id, session_id, client_instance_id, state, connection_epoch, connect_deadline, seat_lease_until)
      VALUES ($1, $2, $3, $4, 'CONNECTING', 1, clock_timestamp() + interval '10 minutes', clock_timestamp() + interval '10 minutes')`, [call, p.user, p.session, randomUUID()]);
    const say = async (index: number, content: string, script: string) => {
      scripts.set(content, script);
      const turn = randomUUID(); const released: string[] = [];
      await emu.owner("INSERT INTO public.conversation_turns (id, session_id, user_id, role, status, content, processing_path, routing_reason) VALUES ($1, $2, $3, 'USER', 'GENERATING', $4, 'FAST', 'RUNTIME_ROUTING_V2_FAST_DEFAULT')", [turn, p.session, p.user, content]);
      await emu.owner("INSERT INTO public.conversation_call_turns (turn_id, user_id, session_id, call_id, call_turn_index, turn_role, turn_channel) VALUES ($1, $2, $3, $4, $5, 'USER', 'SPEECH')", [turn, p.user, p.session, call, index]);
      const out = await correlation.runRequest(() => calls.reply({ userId: p.user, sessionId: p.session, callId: call, callTurnIndex: index, userTurnId: turn, content, accessToken: p.token, timeZone: ZONE,
        signal: new AbortController().signal, storeSafety: async () => undefined, release: (text: string) => { released.push(text); } } as never));
      assert.equal(out.kind, 'COMPLETE');
      await emu.owner("UPDATE public.conversation_turns SET status = 'COMPLETED', completed_at = clock_timestamp() WHERE id = $1", [turn]);
      return released.join('').trim();
    };
    assert.equal(await say(1, `فكّرني في المكالمة ${k}`, `[[rem:SET | at: ${at(30)} | what: المكالمة]]\nحاضر، هفكّرك.`), 'حاضر، هفكّرك.');
    assert.equal(await say(2, `فكّرني في وقت فات ${k}`, `[[rem:SET | at: ${at(-30)} | what: فات]]\nحاضر، هفكّرك.`), REMINDER_COPY.past.ar);
    assert.deepEqual((await waiting(p)).map((r) => r.what), ['المكالمة']);
    return 'made aloud; the one that could not be was said so aloud';
  },
  'R6 cancelled on the phone: gone everywhere, and it never arrives': async () => {
    const p = await person(); const q = await person(); const k = tag();
    await write(p, `فكّرني أشتري لبن ${k}`, `[[rem:SET | at: ${at(5)} | what: اللبن]]\nحاضر.`);
    const list = createRemindersController({ transport: p.app, isCurrent: () => true });
    list.open(); while (list.getState().status !== 'READY') await sleep(10);
    const [one] = list.getState().reminders;
    assert.deepEqual(await q.app.cancelReminder(one), { kind: 'GONE' }, 'another person cannot');
    await list.cancel(one);
    assert.deepEqual([list.getState().notice, list.getState().reminders.length], ['CANCELLED', 0]);
    await worker().runOnce(); await dispatcher().runOnce();
    assert.equal(p.pushed.length, 0);
    await write(p, `عندي تذكيرات؟ ${k}`, 'مفيش.');
    assert.doesNotMatch(requests.find((r) => r.said === `عندي تذكيرات؟ ${k}`)!.known, /"what":"اللبن"/u);
    return 'the list, Luna and the phone agree';
  },
  'R7 a plan that was only mentioned makes no reminder': async () => {
    const p = await person(); const k = tag();
    await write(p, `بكرة عندي دكتور الساعة ٥ ${k}`, 'بالسلامة إن شاء الله.');
    assert.equal((await waiting(p)).length, 0);
    return 'only a line Luna writes makes one; whether she writes it rightly is for the real Luna';
  },
};

void (async () => {
  const before = Date.now();
  const results = await Promise.allSettled(Object.entries(scenes).map(async ([name, scene]) => ({ name, said: await scene() })));
  let failed = 0;
  results.forEach((result, i) => {
    if (result.status === 'fulfilled') console.log(`PASS ${result.value.name}\n     ${result.value.said}`);
    else { failed += 1; console.log(`FAIL ${Object.keys(scenes)[i]}\n     ${(result.reason as Error).stack?.split('\n').slice(0, 14).join('\n     ')}`); }
  });
  console.log(`${results.length - failed}/${results.length} scenes; ${requests.length} replies asked for ${scripts.size} messages; ${((Date.now() - before) / 1000).toFixed(0)} s; refusals ${JSON.stringify(emu.refusals)}`);
  await emu.pool.end();
  process.exit(failed === 0 && requests.length === scripts.size ? 0 : 1);
})();
