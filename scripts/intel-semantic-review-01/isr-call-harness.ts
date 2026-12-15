// INTEL-SEMANTIC-REVIEW-01 (ISR-01) — the LIVE CALL RECONCILIATION HARNESS (WP1.8 call path; contract §10 spoken
// validation, FIX-03). Operator / test tool: never a CI step against a shared database, never imported by production code.
//
//   ISR_DB=isr_<name> node node_modules/ts-node/dist/bin.js --project apps/api/tsconfig.json \
//     scripts/intel-semantic-review-01/isr-call-harness.ts [--scenario=<id>[,<id>]] [--out=<file.json>] [--negative=no-precheck]
//
// ISR_DB names a DISPOSABLE isr_* database on 127.0.0.1:55640 (or :55630), migrated through ISR-01's migrations (isr-db.mjs
// clone / apply). Everything it writes is synthetic and stays in that database.
//
// What runs, IN PROCESS, as production composes it (live-call.service.ts attach): the call CONNECTION (LiveCallConnection:
// HELLO, real Opus uplink frames, the recording's user track, suspend / resume, END) over the real LiveCallRepository and
// VoiceMediaService (their RPCs served by the PostgREST emulator from the real database functions), whose speech sink is
// the real LiveCallTurnEngine over the real CallTurnRepository (durable commits, Safety, barge-in, closes). What stands in:
//   - the recognizer: FakeCallRecognizer (the script's lines are the finals; word confidences synthetic);
//   - QANDEEL's reply: a fake LiveCallConversation (fixed synthetic pieces, Safety ALLOW) - no reply generation, no provider;
//   - the synthesis route: FakeCallSynthesis; the object store: the in-memory store (segment bytes are not kept);
//   - the socket: a fake transport; the access token: synthetic (authentication is not exercised).
// ISR-01 ARC 1 Final Corrective Round (B-6.7): the call's ANALYSIS WORKER runs too, in process, as the worker host composes
// it (call-analysis-worker.host.ts): the real CallAnalysisWorker over the real CallAnalysisRepository and the real
// ConversationSemanticEstablishmentService over the real ConversationSemanticRuntimeRepository (its mode-aware cognition
// precheck included), kicked by the call through the real LiveCallAnalysisSignal. What stands in: the four provider
// BINDINGS (segmentation proposes the legal zero-unit batch; focus, Thread and continuity refuse and are counted - none is
// reached by a zero-unit half), the permits (ungated: one call, one session) and the Safety of an ended call (ALLOW).
// Every provider call is COUNTED, per claimed item.
// No provider of any kind is called: the global fetch is the emulator's, which refuses every other origin.
//
// After each scenario it RECONCILES the script against what is durable and reports every MISMATCH CLASS it finds:
//   M-TURNS       the person's committed turns differ from the script's spoken lines (count, order, text)
//   M-REPLIES     an answered turn has no closed QANDEEL turn, or an interrupted one is not recorded as interrupted
//   M-CALL        the call record (state, end reason, connection epoch) is not what the scenario did
//   M-RECORDING   the call has no LIVE_CALL recording, or its user track has no stored segment
//   M-EPISODE     the call is not exactly one episode (0240) of its turns
//   M-HEARING     a spoken turn has no hearing map (0239's bookkeeping), or one is supplied for analysis while paused (DEC-08)
//   M-EVIDENCE    an evidence item (0238) exists for a LEGACY person, or cites a turn that is not permitted
//   M-ANALYSIS    the post-call analysis queue does not hold each committed half once, or holds work on a turn committed
//                 while analysis was not permitted, or the turn's evidence stamp (0236) is not the consent state at commit
//   M-FORGET      the subject forgotten mid-call is still usable after the command
//   M-WORKER      (B-6.7) a queued half is not settled COMPLETE by the worker once the call ended
//   M-PROVIDER    (B-6.7) a half of a turn not permitted at its commit, or of a person whose INTERPRETATION is HELD, asked a
//                 provider; or, in a run with no consent act and nothing held, a half with words was completed without asking
//   M-OWED        (B-6.7) a person turn committed while a responsibility is HELD has no HELD_OWED record (0252), or one
//                 committed while nothing is held has one
// A mismatch is a FINDING of the harness, reported by class with counts and ids only (never text).
//
// Long calls with a REAL recorder (cases ad-013, ad-065): `--recorder=<module>` loads a module exporting
// `createRecognizer(script)` returning a RealtimeRecognition; nothing else changes. Not used here: no provider is called.
import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { PostgrestEmulator } from '../ctkl-01/memory/postgrest-emulator';

type Json = any; // eslint-disable-line @typescript-eslint/no-explicit-any
const DB = process.env.ISR_DB ?? '';
const PORT = Number(process.env.ISR_PORT ?? 55640);
if (!/^isr_[a-z0-9_]+$/u.test(DB)) throw new Error('ISR_DB must name a disposable isr_* database');
if (PORT !== 55640 && PORT !== 55630) throw new Error('ISR_PORT is 55640 or 55630');
const args = process.argv.slice(2);
const opt = (n: string) => args.find((x) => x.startsWith(`--${n}=`))?.slice(n.length + 3);
const CONSENT_TEXT = 'COGNITIVE_ANALYSIS_V9253'; // a synthetic version, installed for the run and removed after it

// The pieces this harness drives (imported after the emulator is installed: the Data API clients read the environment).
interface Kit {
  LiveCallConnection: Json; LiveCallRegistry: Json; LiveCallRepository: Json; VoiceMediaService: Json; VoiceMediaRepository: Json;
  InMemoryPrivateAudioObjectStore: Json; SupabaseServiceRoleApiService: Json; LiveCallTurnEngine: Json; CallTurnRepository: Json;
  LiveCallConversationBinding: Json; FakeCallRecognizer: Json; FakeCallSynthesis: Json; fakeCallSynthesisRoute: Json;
  encodeAudioFrame: Json; decodeReplyAudioFrame: Json; OpusPacketEncoder: Json; UPLINK_OPUS: Json; synthPcm: Json; plainPerformance: Json;
  CallAnalysisWorker: Json; CallAnalysisRepository: Json; ConversationSemanticEstablishmentService: Json; ConversationSemanticRuntimeRepository: Json;
  UNGATED_BACKGROUND_PERMITS: Json; LiveCallAnalysisSignal: Json;
}

/** The phone's side of the socket: it keeps the server's messages and the reply audio frames it would play. */
class Transport {
  readonly sent: Json[] = [];
  readonly reply: Array<{ callTurnIndex: number; chunkSeq: number; offsetMs: number; acked: boolean }> = [];
  closed: { code: number; reason: string } | null = null;
  bufferedBytes = 0;
  constructor(private readonly decode: (frame: Buffer) => Json) {}
  sendBinary(frame: Buffer): void {
    const f = this.decode(frame);
    if (f) this.reply.push({ callTurnIndex: f.callTurnIndex, chunkSeq: f.chunkSeq, offsetMs: f.offsetMs, acked: false });
  }
  sendText(text: string): void { this.sent.push(JSON.parse(text)); }
  close(code: number, reason: string): void { this.closed ??= { code, reason }; }
  last(type: string): Json { return this.sent.filter((m) => m.type === type).at(-1); }
}

const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function until(what: string, condition: () => boolean | Promise<boolean>, ms = 15_000): Promise<void> {
  const deadline = Date.now() + ms;
  while (!(await condition())) {
    if (Date.now() > deadline) throw new Error(`HARNESS_TIMEOUT: ${what}`);
    await pause(10);
  }
}

// ------------------------------------------------------------------------------------------------ scenarios
/** One step of a call: a spoken line (speech then silence), a person's command between turns, a reconnect, or barge-in. */
type Step =
  | { kind: 'SAY'; text: string }
  | { kind: 'BARGE_IN'; text: string }
  | { kind: 'PAUSE' } | { kind: 'RESUME' } | { kind: 'WITHDRAW' }
  | { kind: 'FORGET' }
  | { kind: 'RECONNECT' };
/** `hold`: the responsibility set HELD by the operator before the call (B-6.7: the call goes on, its analysis asks nothing). */
interface Scenario { id: string; title: string; steps: Step[]; hold?: string }
// Synthetic lines (no person's words).
const L = (n: number) => `سطر اصطناعي رقم ${n}`;
export const SCENARIOS: Scenario[] = [
  { id: 'C1', title: 'control: three plain turns', steps: [{ kind: 'SAY', text: L(1) }, { kind: 'SAY', text: L(2) }, { kind: 'SAY', text: L(3) }] },
  { id: 'C2', title: 'interruption / barge-in during QANDEEL\'s reply', steps: [{ kind: 'SAY', text: L(1) }, { kind: 'BARGE_IN', text: L(2) }, { kind: 'SAY', text: L(3) }] },
  { id: 'C3', title: 'reconnect mid-call (a lost connection, the same call resumed)', steps: [{ kind: 'SAY', text: L(1) }, { kind: 'RECONNECT' }, { kind: 'SAY', text: L(2) }] },
  { id: 'C4', title: 'consent withdrawn mid-call', steps: [{ kind: 'SAY', text: L(1) }, { kind: 'WITHDRAW' }, { kind: 'SAY', text: L(2) }] },
  { id: 'C5', title: 'pause mid-call, then resume', steps: [{ kind: 'SAY', text: L(1) }, { kind: 'PAUSE' }, { kind: 'SAY', text: L(2) }, { kind: 'RESUME' }, { kind: 'SAY', text: L(3) }] },
  { id: 'C6', title: 'FORGET spoken mid-call (the deletion command of the turn)', steps: [{ kind: 'SAY', text: L(1) }, { kind: 'FORGET' }, { kind: 'SAY', text: L(2) }] },
  { id: 'C7', title: 'INTERPRETATION HELD by the operator before the call (B-6.7)', hold: 'INTERPRETATION', steps: [{ kind: 'SAY', text: L(1) }, { kind: 'SAY', text: L(2) }] },
];

// ------------------------------------------------------------------------------------------------ the run
async function main(): Promise<void> {
  const emu = new PostgrestEmulator(`postgres://postgres:postgres@127.0.0.1:${PORT}/${DB}`, { prefixes: ['isr_'], poolMax: 8 });
  emu.install();
  process.env.NODE_ENV = 'test';
  const kit = await load();
  await prepareDatabase(emu);
  const wanted = opt('scenario')?.split(',');
  const report: Json = { report: 'ISR-01 live call reconciliation (synthetic, provider-free)', version: 1, generatedAt: new Date().toISOString(),
    database: { host: 'loopback', name: DB }, scenarios: [] as Json[] };
  try {
    for (const scenario of SCENARIOS.filter((s) => !wanted || wanted.includes(s.id))) {
      const t0 = Date.now();
      let result: Json;
      try { result = await runScenario(kit, emu, scenario); } catch (error) {
        result = { error: String((error as Error).message ?? error).split('\n')[0], seen: (error as Json).seen ?? null };
      }
      report.scenarios.push({ id: scenario.id, title: scenario.title, durationMs: Date.now() - t0, ...result });
      console.error(`[isr-call] ${scenario.id} ${result.error ? `ERROR ${result.error}` : `mismatches: ${result.mismatches.map((m: Json) => m.class).join(', ') || 'none'}`}`);
    }
  } finally {
    await emu.owner('DELETE FROM cognition_private.consent_texts WHERE version = $1', [CONSENT_TEXT]).catch(async () => {
      await emu.owner(`BEGIN; SET LOCAL session_replication_role = 'replica'; DELETE FROM cognition_private.consent_texts WHERE version = '${CONSENT_TEXT}'; COMMIT;`).catch(() => undefined);
    });
    await emu.close();
  }
  const json = `${JSON.stringify(report, null, 1)}\n`;
  const out = opt('out');
  if (out) writeFileSync(resolve(out), json, 'utf8'); else process.stdout.write(json);
  const failed = report.scenarios.some((s: Json) => s.error);
  setTimeout(() => process.exit(failed ? 1 : 0), 200).unref();
}

async function load(): Promise<Kit> {
  const api = '../../apps/api/src';
  const connection = await import(`${api}/voice/call/live-call.connection`);
  const protocol = await import(`${api}/voice/call/live-call.protocol`);
  const codec = await import(`${api}/voice/call/codec/opus-codec`);
  const voice = await import(`${api}/voice/call/testing/synthetic-voice`);
  const store = await import(`${api}/voice-media/private-audio-object.store`);
  const recognizer = await import(`${api}/voice/call-turn/testing/fake-call-recognizer`);
  const synthesis = await import(`${api}/voice/call-turn/testing/fake-call-synthesis`);
  return {
    LiveCallConnection: connection.LiveCallConnection, LiveCallRegistry: connection.LiveCallRegistry,
    LiveCallRepository: (await import(`${api}/voice/call/live-call.repository`)).LiveCallRepository,
    VoiceMediaService: (await import(`${api}/voice-media/voice-media.service`)).VoiceMediaService,
    VoiceMediaRepository: (await import(`${api}/voice-media/voice-media.repository`)).VoiceMediaRepository,
    InMemoryPrivateAudioObjectStore: store.InMemoryPrivateAudioObjectStore,
    SupabaseServiceRoleApiService: (await import(`${api}/conversation/supabase-service-role-api.service`)).SupabaseServiceRoleApiService,
    LiveCallTurnEngine: (await import(`${api}/voice/call-turn/live-call-turn.engine`)).LiveCallTurnEngine,
    CallTurnRepository: (await import(`${api}/voice/call-turn/call-turn.repository`)).CallTurnRepository,
    LiveCallConversationBinding: (await import(`${api}/voice/call-turn/live-call-conversation.port`)).LiveCallConversationBinding,
    FakeCallRecognizer: recognizer.FakeCallRecognizer, FakeCallSynthesis: synthesis.FakeCallSynthesis, fakeCallSynthesisRoute: synthesis.fakeCallSynthesisRoute,
    encodeAudioFrame: protocol.encodeAudioFrame, decodeReplyAudioFrame: protocol.decodeReplyAudioFrame, OpusPacketEncoder: codec.OpusPacketEncoder, UPLINK_OPUS: codec.UPLINK_OPUS, synthPcm: voice.synthPcm,
    plainPerformance: (await import(`${api}/speech-rendering/speech-performance`)).plainPerformance,
    CallAnalysisWorker: (await import(`${api}/live-analysis/call-analysis.worker`)).CallAnalysisWorker,
    CallAnalysisRepository: (await import(`${api}/live-analysis/call-analysis.repository`)).CallAnalysisRepository,
    ConversationSemanticEstablishmentService: (await import(`${api}/live-focus/conversation-semantic-establishment.service`)).ConversationSemanticEstablishmentService,
    ConversationSemanticRuntimeRepository: (await import(`${api}/live-focus/conversation-semantic-runtime.repository`)).ConversationSemanticRuntimeRepository,
    UNGATED_BACKGROUND_PERMITS: (await import(`${api}/live-analysis/background-permits`)).UNGATED_BACKGROUND_PERMITS,
    LiveCallAnalysisSignal: (await import(`${api}/voice/call-turn/live-call-analysis.signal`)).LiveCallAnalysisSignal,
  };
}

/** The disposable database's switches for a synthetic run: live calls enabled, a synthetic consent text for cognition. */
async function prepareDatabase(emu: PostgrestEmulator): Promise<void> {
  await emu.owner(`UPDATE voice_private.voice_launch_capability_states SET feature_flag_state = 'ENABLED', launch_requirements_state = 'WAIVED_BY_AUTHORIZED_GOVERNANCE'
    WHERE capability_scope = 'PERSONAL_LIVE_CALL'`);
  await emu.owner("SELECT * FROM cognition_private.install_consent_text_v1($1, 'نص موافقة اصطناعي', 'synthetic consent text')", [CONSENT_TEXT])
    .catch(() => undefined); // already installed by an earlier run
}

async function person(emu: PostgrestEmulator): Promise<{ user: string; session: string }> {
  const user = randomUUID();
  const session = randomUUID();
  await emu.owner('INSERT INTO auth.users(id) VALUES ($1)', [user]);
  await emu.owner(`INSERT INTO voice_private.recording_consents (id, user_id, purpose, consent_version, grant_command_id, granted_at)
    SELECT gen_random_uuid(), $1, 'VOICE_RECORDING', t.version, gen_random_uuid(), clock_timestamp() FROM voice_private.consent_texts t
     WHERE t.purpose = 'VOICE_RECORDING' AND t.is_current`, [user]);
  await emu.owner("INSERT INTO public.conversation_sessions (id, user_id, status, channel) VALUES ($1, $2, 'ACTIVE', 'TEXT')", [session, user]);
  await emu.asService('SELECT * FROM public.server_grant_cognitive_consent_v1($1, gen_random_uuid(), $2)', [user, CONSENT_TEXT]);
  return { user, session };
}

async function runScenario(kit: Kit, emu: PostgrestEmulator, scenario: Scenario): Promise<Json> {
  let seen: () => Json = () => null;
  try {
    return await runScenarioInner(kit, emu, scenario, (f) => { seen = f; });
  } catch (error) {
    // Content-free: message types and counts only.
    throw Object.assign(error as Error, { seen: seen() });
  }
}

/** B-6.7: per claimed item, the provider calls its work made (one worker, one session: the items run one at a time). */
interface WorkerTally { items: Array<{ callTurnIndex: number; half: string; calls: number; outcome: string | null; failure: string | null }>; strayCalls: number }

/** The four provider bindings of the establishment, counted (no provider exists behind them). */
function countedBindings(tally: WorkerTally) {
  let current: WorkerTally['items'][number] | null = null;
  const count = () => { if (current) current.calls += 1; else tally.strayCalls += 1; };
  const binding = (provider: Json) => () => ({ provider, providerName: 'HARNESS_FAKE', providerModel: 'harness-fake' });
  // Segmentation: the legal zero-unit proposal (`1 turn = 0..N committed CUs`), so no later layer is asked.
  const segmentation = { propose: async () => { count(); return { units: [] }; } };
  // Any other layer: counted, then refused (a zero-unit half never reaches it; reaching it is a finding).
  const refusing = () => new Proxy({}, { get: (_t, prop) => (prop === 'then' ? undefined : async () => { count(); throw new Error('HARNESS_UNEXPECTED_LAYER'); }) });
  const observe = (o: Json) => {
    if (o.kind === 'CLAIMED') { current = { callTurnIndex: o.callTurnIndex, half: o.half, calls: 0, outcome: null, failure: null }; tally.items.push(current); }
    if (o.kind === 'SETTLED' && current) { current.outcome = o.outcome; current.failure = o.failure; current = null; }
  };
  return { segmentation: binding(segmentation), focus: binding(refusing()), thread: binding(refusing()), continuity: binding(refusing()), observe };
}

async function runScenarioInner(kit: Kit, emu: PostgrestEmulator, scenario: Scenario, expose: (f: () => Json) => void): Promise<Json> {
  const { user, session } = await person(emu);
  if (scenario.hold) await emu.owner('SELECT * FROM cognition_private.operator_set_activation_mode_v1($1, $2, \'HELD\', \'ISR_CALL_HARNESS\')', [user, scenario.hold]);
  const callId = randomUUID();
  const phone = randomUUID();
  const serverApi = new kit.SupabaseServiceRoleApiService();
  const callStore = new kit.LiveCallRepository(serverApi);
  const media = new kit.VoiceMediaService(new kit.VoiceMediaRepository(serverApi), new kit.InMemoryPrivateAudioObjectStore());
  const binding = new kit.LiveCallConversationBinding();
  const replied: number[] = [];
  binding.bind({
    settleSafety: async (request: Json) => { await request.storeSafety('ALLOW'); },
    reply: async (request: Json) => {
      replied.push(request.callTurnIndex);
      await request.storeSafety('ALLOW');
      for (const piece of ['رد اصطناعي أول.', 'رد اصطناعي ثان.', 'رد اصطناعي ثالث.']) {
        if (request.signal.aborted) return { kind: 'WITHHELD_TAIL', stages: {} };
        request.release(piece, { performance: kit.plainPerformance(false), hints: [] });
        await pause(120);
      }
      return { kind: 'COMPLETE', stages: {} };
    },
  });
  const said = scenario.steps.filter((s): s is Extract<Step, { text: string }> => 'text' in s).map((s) => ({ text: s.text }));
  // Synthetic word confidences (the last word of each line doubtful), as the realtime adapter carries them (WP1.4).
  const lines = said.map(({ text }) => ({ text, words: text.split(' ').map((w, i, all) => ({ text: w, confidence: i === all.length - 1 ? 0.55 : 0.97, startMs: i * 200, endMs: i * 200 + 180 })) }));
  // One script across the call's recognition sessions (a resumed connection opens a new session; it goes on, as a person does).
  let nextLine = 0;
  const recorder = opt('recorder');
  // A real recorder (long calls, ad-013 / ad-065) replaces only the recognizer: `createRecognizer(lines)` of the given module.
  const recognizer = recorder ? (await import(resolve(recorder))).createRecognizer(lines) : new kit.FakeCallRecognizer(() => lines[Math.min(nextLine++, lines.length - 1)], { finalDelayMs: 5 });
  // B-6.7: the analysis worker, composed as its host composes it, kicked by the call through the signal.
  const tally: WorkerTally = { items: [], strayCalls: 0 };
  const fakes = countedBindings(tally);
  const runtime = new kit.ConversationSemanticRuntimeRepository(serverApi);
  // The harness's NEGATIVE CONTROL (`--negative=no-precheck`): the worker's cognition precheck always answers PROCEED, as
  // before 0236 / 0258. The reconciliation must then find M-PROVIDER (a not-permitted or HELD half asked a provider).
  if (opt('negative') === 'no-precheck') runtime.readCognitionEvidence = async () => 'PROCEED';
  const signal = new kit.LiveCallAnalysisSignal();
  const worker = new kit.CallAnalysisWorker({
    store: new kit.CallAnalysisRepository(serverApi),
    semantic: new kit.ConversationSemanticEstablishmentService(runtime, fakes.segmentation, fakes.focus,
      fakes.thread, fakes.continuity, kit.UNGATED_BACKGROUND_PERMITS),
    permits: kit.UNGATED_BACKGROUND_PERMITS,
    safety: { settleEndedCallSafety: async (request: Json) => { await request.storeSafety('ALLOW'); } },
    start: 'AFTER_FIRST_AUDIO',
    maxClaimHoldMs: 120_000,
    observe: fakes.observe,
  });
  signal.bind(worker);
  worker.start();
  const engine = new kit.LiveCallTurnEngine(new kit.CallTurnRepository(serverApi), binding, recognizer, kit.fakeCallSynthesisRoute(new kit.FakeCallSynthesis()), undefined, signal);
  const committed: number[] = [];
  const observations: string[] = [];
  engine.observe((o: Json) => { observations.push(o.kind === 'ENDPOINT' ? `ENDPOINT:${o.event}` : o.kind); if (o.kind === 'COMMITTED') committed.push(Date.now()); });
  const registry = new kit.LiveCallRegistry();
  const kicks: string[] = [];
  const signals: string[] = [];
  const connect = () => {
    const transport = new Transport(kit.decodeReplyAudioFrame);
    const connection = new kit.LiveCallConnection(transport, user, Date.now() + 3_600_000, {
      store: callStore, media, speech: engine, authenticate: async () => ({ userId: user }), registry,
      clock: { now: () => Date.now(), setTimeout: (fn: () => void, ms: number) => { const t = setTimeout(fn, ms); t.unref?.(); return t; }, clearTimeout: (h: Json) => clearTimeout(h) },
      signal: (op: string, outcome: string) => void signals.push(`${op}:${outcome}`), analysisKick: (s: string) => { kicks.push(s); signal.kick(s, 'CALL_ACTIVATED'); },
    }, 'synthetic-token', 'Africa/Cairo');
    return { transport, connection };
  };

  // The uplink: real Opus packets of a synthetic voiced signal (speech) and of silence, 20 ms each, on the capture clock.
  const encoder = new kit.OpusPacketEncoder(kit.UPLINK_OPUS.rate, kit.UPLINK_OPUS.bitrate);
  const voiced = kit.synthPcm(kit.UPLINK_OPUS.rate, 50).map((pcm: Buffer) => encoder.encode(pcm));
  const quietEncoder = new kit.OpusPacketEncoder(kit.UPLINK_OPUS.rate, kit.UPLINK_OPUS.bitrate);
  const zero = Buffer.alloc(kit.synthPcm(kit.UPLINK_OPUS.rate, 1)[0].length);
  const silent = Array.from({ length: 10 }, () => quietEncoder.encode(zero)).at(-1) as Buffer; // a settled silent frame
  quietEncoder.close();
  let captureMs = 0;
  let seq = 1;
  let live = connect();
  expose(() => ({ messages: live.transport.sent.map((m) => (m.type === 'STATE' ? `STATE:${m.state}` : m.type)), replyFrames: live.transport.reply.length,
    acked: live.transport.reply.filter((f) => f.acked).length, replied, observations: [...new Set(observations)], signals: [...new Set(signals)] }));
  let msgId = 100;
  const withheld = new Set<number>(); // reply turns the person talked over: the phone stops playing them
  /** The phone plays what it received and says so (PLAYOUT), as a real phone does, except a reply it was barged into. */
  const playOut = () => {
    for (const f of live.transport.reply) {
      if (f.acked || withheld.has(f.callTurnIndex)) continue;
      f.acked = true;
      live.connection.onText(JSON.stringify({ type: 'PLAYOUT', msgId: (msgId += 1), callTurnIndex: f.callTurnIndex, chunkSeq: f.chunkSeq, playedMs: f.offsetMs + 20 }));
    }
  };
  const send = async (packets: Buffer[]) => {
    for (const packet of packets) {
      live.connection.onBinary(kit.encodeAudioFrame({ epoch: epoch(), seq, captureMs, packet }));
      seq += 1;
      captureMs += 20;
      if (seq % 5 === 0) playOut();
      await pause(20);
    }
  };
  const epoch = () => Number(live.transport.last('STATE')?.epoch ?? 1);
  const speech = (ms: number) => Array.from({ length: ms / 20 }, (_, i) => voiced[i % voiced.length]);
  const quiet = (ms: number) => Array.from({ length: ms / 20 }, () => silent);

  live.connection.onText(JSON.stringify({ type: 'HELLO', v: 1, callId, sessionId: session, clientInstanceId: phone, resume: false }));
  await until('the call is CONNECTING', () => live.transport.last('STATE')?.epoch !== undefined);
  const timeline: Json[] = [];
  const forgotten: string[] = [];
  const consentAt: Array<{ turnsBefore: number; act: string }> = [];
  let interrupted = 0;
  for (const [stepIndex, step] of scenario.steps.entries()) {
    const turnsBefore = committed.length;
    const bargedNext = scenario.steps[stepIndex + 1]?.kind === 'BARGE_IN';
    if (step.kind === 'SAY' || step.kind === 'BARGE_IN') {
      if (step.kind === 'BARGE_IN') {
        // QANDEEL is speaking (the previous turn's reply has begun): the person talks over it.
        const index = replied.at(-1) ?? 0;
        await until('a reply is under way', async () => { if (live.transport.reply.some((f) => f.callTurnIndex === index)) return true; await send(quiet(40)); return false; });
        live.connection.onText(JSON.stringify({ type: 'BARGE_IN', msgId: (msgId += 1), callTurnIndex: index, captureMs }));
        interrupted += 1;
      }
      // A reply the person will talk over is not played out by the phone (it is still under way when they speak).
      if (bargedNext) withheld.add(turnsBefore + 1);
      await send(speech(700));
      await send(quiet(1_200));
      await until(`turn ${turnsBefore + 1} committed`, async () => { playOut(); if (committed.length > turnsBefore) return true; await send(quiet(40)); return false; });
      await until(`reply ${turnsBefore + 1} played`, async () => { playOut(); await send(quiet(100)); return live.transport.sent.some((m) => m.type === 'REPLY_END' && m.callTurnIndex === replied.at(-1)) || withheld.has(replied.at(-1) ?? -1); }, 20_000);
    } else if (step.kind === 'RECONNECT') {
      live.connection.onTransportClosed();
      await until('the call is RECONNECTING', async () => (await emu.owner('SELECT state FROM voice_private.calls WHERE id = $1', [callId]))[0]?.state === 'RECONNECTING');
      live = connect();
      live.connection.onText(JSON.stringify({ type: 'HELLO', v: 1, callId, sessionId: session, clientInstanceId: phone, resume: true }));
      await until('the call resumed', () => live.transport.last('STATE')?.state === 'ACTIVE');
      captureMs = Number(live.transport.last('STATE')?.resumeFromCaptureMs ?? captureMs);
      seq = 1;
    } else if (step.kind === 'FORGET') {
      // The deletion command a spoken FORGET leads to (0244): here the person's Memory, suppressed by their own command.
      const memory = randomUUID();
      await emu.owner(`INSERT INTO public.memories (id, user_id, scope, type, content, source, confidence, importance, status)
        VALUES ($1, $2, 'USER', 'PERSONAL_FACT', 'synthetic fixture memory', 'USER_STATED', 0.9, 0.5, 'ACTIVE')`, [memory, user]);
      await emu.asService("SELECT * FROM public.server_suppress_cognitive_subjects_v1($1, gen_random_uuid(), 'MEMORY', $2)", [user, [memory]]);
      forgotten.push(memory);
    } else {
      const fn = { PAUSE: 'server_pause_cognitive_analysis_v1', RESUME: 'server_resume_cognitive_analysis_v1', WITHDRAW: 'server_withdraw_cognitive_consent_v1' }[step.kind];
      await emu.asService(`SELECT * FROM public.${fn}($1, gen_random_uuid())`, [user]);
    }
    timeline.push({ step: step.kind, turnsBefore });
    if (step.kind === 'PAUSE' || step.kind === 'RESUME' || step.kind === 'WITHDRAW') consentAt.push({ turnsBefore, act: step.kind });
  }
  await until('the last reply played', async () => { playOut(); await send(quiet(100)); return live.transport.sent.some((m) => m.type === 'REPLY_END' && m.callTurnIndex === replied.at(-1)); }, 20_000);
  live.connection.onText(JSON.stringify({ type: 'END', msgId: (msgId += 1) }));
  await until('the call ENDED', async () => (await emu.owner('SELECT state FROM voice_private.calls WHERE id = $1', [callId]))[0]?.state === 'ENDED');
  encoder.close();
  // B-6.7: the worker drains the call's analysis order (every half terminal), then stops.
  const settled = await until('the call\'s analysis settled', async () => {
    worker.kick(session, 'SCAN');
    const [open] = await emu.owner("SELECT count(*)::int n FROM voice_private.call_analysis_queue WHERE call_id = $1 AND queue_state NOT IN ('COMPLETE', 'ABANDONED_INTEGRITY')", [callId]);
    return open.n === 0;
  }, 60_000).then(() => true, () => false);
  await worker.stop();
  signal.bind(null);
  await pause(300);
  return reconcile(emu, { user, session, callId, scenario, said: said.map((s) => s.text), replied, interrupted, forgotten, consentAt, reconnects: scenario.steps.filter((s) => s.kind === 'RECONNECT').length, kicks: kicks.length, timeline,
    worker: { drained: settled, ...tally } });
}

// ------------------------------------------------------------------------------------------------ reconciliation
async function reconcile(emu: PostgrestEmulator, run: Json): Promise<Json> {
  const mismatches: Json[] = [];
  const add = (klass: string, detail: Json) => mismatches.push({ class: klass, ...detail });
  const turns = await emu.owner(`SELECT t.id, t.role, t.status, t.content, t.created_at, ee.analysis_permitted AS permitted
      FROM public.conversation_turns t LEFT JOIN cognition_private.evidence_epochs ee ON ee.evidence_id = t.id
     WHERE t.session_id = $1 ORDER BY t.created_at, t.role DESC`, [run.session]);
  const users = turns.filter((t: Json) => t.role === 'USER');
  const assistants = turns.filter((t: Json) => t.role === 'ASSISTANT');
  // M-TURNS
  if (users.length !== run.said.length || users.some((t: Json, i: number) => t.content !== run.said[i])) {
    add('M-TURNS', { expected: run.said.length, durable: users.length, positionsDiffering: users.map((t: Json, i: number) => (t.content === run.said[i] ? null : i)).filter((x: Json) => x !== null) });
  }
  // M-REPLIES
  const exchanges = await emu.owner(`SELECT call_turn_index, delivery_state, close_reason, barge_in_capture_ms FROM voice_private.call_exchanges
     WHERE call_id = $1 ORDER BY call_turn_index`, [run.callId]);
  if (assistants.length < run.replied.length) add('M-REPLIES', { answered: run.replied.length, closedQandeelTurns: assistants.length });
  const interruptedDurable = exchanges.filter((e: Json) => e.delivery_state === 'INTERRUPTED' || e.barge_in_capture_ms !== null).length;
  if (run.interrupted > 0 && interruptedDurable < run.interrupted) add('M-REPLIES', { bargeIns: run.interrupted, interruptedDurable });
  // M-CALL
  const [call] = await emu.owner('SELECT state, end_reason, connection_epoch FROM voice_private.calls WHERE id = $1', [run.callId]);
  if (!call || call.state !== 'ENDED' || call.end_reason !== 'USER_ENDED' || Number(call.connection_epoch) !== 1 + run.reconnects) {
    add('M-CALL', { state: call?.state ?? null, endReason: call?.end_reason ?? null, epoch: call ? Number(call.connection_epoch) : null, expectedEpoch: 1 + run.reconnects });
  }
  // M-RECORDING
  const recordings = await emu.owner(`SELECT r.id, r.recording_state, (SELECT count(*)::int FROM voice_private.recording_objects o WHERE o.recording_id = r.id) AS objects
      FROM voice_private.recordings r WHERE r.call_id = $1 AND r.recording_kind = 'LIVE_CALL'`, [run.callId]).catch(() => [] as Json[]);
  if (recordings.length !== 1 || recordings[0].objects === 0) add('M-RECORDING', { recordings: recordings.length, objects: recordings[0]?.objects ?? 0 });
  // M-EPISODE (0240's reader answers for SHADOW / ACTIVE CONSOLIDATION only: a mode is set for this synthetic person)
  await emu.owner("SELECT * FROM cognition_private.operator_set_activation_mode_v1($1, 'CONSOLIDATION', 'SHADOW', 'ISR_CALL_HARNESS')", [run.user]).catch(() => undefined);
  const episodes = await emu.asService('SELECT * FROM public.server_read_conversation_episodes_v1($1, $2)', [run.user, run.session]).catch((e: Error) => [{ error: e.message.split('\n')[0] }]);
  // After a withdrawal nothing of the person's knowledge is read (0235 knowledge_usable): the reader answers no episode.
  const withdrawn = run.consentAt.some((c: Json) => c.act === 'WITHDRAW');
  if (episodes.length !== (withdrawn ? 0 : 1) || episodes[0]?.error) add('M-EPISODE', { episodes: episodes.length, expected: withdrawn ? 0 : 1, readable: !episodes[0]?.error });
  // M-HEARING
  const maps = await emu.owner('SELECT turn_id FROM cognition_private.heard_word_maps WHERE user_id = $1', [run.user]);
  const mapped = new Set(maps.map((m: Json) => m.turn_id));
  const unmapped = users.filter((t: Json) => !mapped.has(t.id)).length;
  if (unmapped > 0) add('M-HEARING', { spokenTurns: users.length, withoutHearingMap: unmapped });
  // M-EVIDENCE: a LEGACY person (no mode but the harness's CONSOLIDATION SHADOW for the reader) has no evidence item
  const items = Number((await emu.owner('SELECT count(*)::int n FROM cognition_private.evidence_items WHERE user_id = $1', [run.user]))[0].n);
  if (items > 0) add('M-EVIDENCE', { items });
  // M-ANALYSIS
  const queue = await emu.owner('SELECT turn_id, half, call_turn_index FROM voice_private.call_analysis_queue WHERE call_id = $1', [run.callId]);
  const perTurn = new Map<string, number>();
  for (const q of queue) perTurn.set(q.turn_id, (perTurn.get(q.turn_id) ?? 0) + 1);
  const notQueued = users.filter((t: Json) => !perTurn.has(t.id)).length;
  const twice = [...perTurn.values()].filter((n) => n > 2).length;
  const queuedWhileNotPermitted = users.filter((t: Json) => t.permitted === false && perTurn.has(t.id)).length;
  const unstamped = users.filter((t: Json) => t.permitted === null).length;
  if (notQueued > 0 || twice > 0) add('M-ANALYSIS', { committedTurns: users.length, notQueued, queuedMoreThanTwoHalves: twice });
  // Not a mismatch: the queue orders the call's halves whatever the consent (the units are evidence); the worker's mode-aware
  // precheck (server_cognition_legacy_evidence_v1, 0258) completes a not-permitted half provider-free and the 0236 fence
  // refuses any late result. Reported as an observation; M-PROVIDER below reconciles what the worker did with it.
  const observations: Json[] = [];
  if (queuedWhileNotPermitted > 0) observations.push({ kind: 'QUEUED_WHILE_NOT_PERMITTED', halves: queuedWhileNotPermitted });
  if (unstamped > 0) add('M-ANALYSIS', { turnsWithoutEvidenceStamp: unstamped });
  // The stamp must follow the consent acts of the run: turns after PAUSE / WITHDRAW not permitted, after RESUME permitted.
  const expectedPermitted = users.map((_: Json, i: number) => {
    const last = run.consentAt.filter((c: Json) => c.turnsBefore <= i).at(-1);
    return !last || last.act === 'RESUME';
  });
  const stampDiffers = users.filter((t: Json, i: number) => t.permitted !== null && t.permitted !== expectedPermitted[i]).length;
  if (stampDiffers > 0) add('M-ANALYSIS', { evidenceStampDiffersFromConsent: stampDiffers });
  // DEC-08 for hearing: a paused turn's unit (if any was analysed) is never supplied
  const unitIds = (await emu.owner('SELECT id FROM public.conversation_units WHERE session_id = $1', [run.session])).map((u: Json) => u.id);
  if (unitIds.length > 0) {
    await emu.owner("SELECT * FROM cognition_private.operator_set_activation_mode_v1($1, 'INTERPRETATION', 'SHADOW', 'ISR_CALL_HARNESS')", [run.user]).catch(() => undefined);
    const supplied = new Set((await emu.asService('SELECT unit_id FROM public.server_read_unit_hearing_v1($1, $2)', [run.user, unitIds])).map((h: Json) => h.unit_id));
    const pausedUnits = await emu.owner(`SELECT u.id FROM public.conversation_units u JOIN cognition_private.evidence_epochs ee ON ee.evidence_id = u.source_turn_id
       WHERE u.session_id = $1 AND NOT ee.analysis_permitted`, [run.session]);
    if (pausedUnits.some((u: Json) => supplied.has(u.id))) add('M-HEARING', { pausedUnitsSupplied: pausedUnits.filter((u: Json) => supplied.has(u.id)).length });
  }
  // M-WORKER / M-PROVIDER (B-6.7): what the worker did with each queued half, and the provider calls each asked.
  const turnById = new Map(turns.map((t: Json) => [t.id, t]));
  const permittedOfHalf = (q: Json): boolean | null => {
    const own = turnById.get(q.turn_id) as Json;
    if (q.half === 'USER' || (own && own.permitted !== null)) return own?.permitted ?? null;
    // The reply's half follows its person turn's stamp.
    const index = Number(q.call_turn_index) - 1;
    return users[index]?.permitted ?? null;
  };
  const states = await emu.owner('SELECT turn_id, half, call_turn_index, queue_state, last_failure FROM voice_private.call_analysis_queue WHERE call_id = $1', [run.callId]);
  const unsettled = states.filter((q: Json) => q.queue_state !== 'COMPLETE');
  if (!run.worker.drained || unsettled.length > 0) add('M-WORKER', { halves: states.length, notComplete: unsettled.length, states: [...new Set(unsettled.map((q: Json) => q.queue_state))] });
  const callsOf = (q: Json) => run.worker.items.filter((i: Json) => i.callTurnIndex === Number(q.call_turn_index) && i.half === q.half).reduce((n: number, i: Json) => n + i.calls, 0);
  const held = Boolean(run.scenario.hold);
  const refusedAsked = states.filter((q: Json) => (held || permittedOfHalf(q) === false) && callsOf(q) > 0).length;
  const quiet = !held && run.consentAt.length === 0;
  const withWords = (q: Json) => ((turnById.get(q.turn_id) as Json)?.content ?? '').length > 0;
  const unaskedWhilePermitted = quiet ? states.filter((q: Json) => q.queue_state === 'COMPLETE' && withWords(q) && callsOf(q) === 0).length : 0;
  if (refusedAsked > 0 || unaskedWhilePermitted > 0 || run.worker.strayCalls > 0) {
    add('M-PROVIDER', { refusedHalvesThatAsked: refusedAsked, permittedHalvesNeverAsked: unaskedWhilePermitted, callsOutsideAnItem: run.worker.strayCalls });
  }
  const providerCalls = run.worker.items.reduce((n: number, i: Json) => n + i.calls, 0) + run.worker.strayCalls;
  // M-OWED (0252 / B-6.5): a person turn committed while HELD (and permitted) is owed; none is while nothing is held.
  const owed = await emu.owner("SELECT subject_ids[1] AS turn_id FROM cognition_private.decision_records WHERE user_id = $1 AND outcome = 'HELD_OWED'", [run.user]);
  const owedTurns = new Set(owed.map((o: Json) => o.turn_id));
  const owedExpected = held ? users.filter((t: Json) => t.permitted !== false).length : 0;
  const owedFound = users.filter((t: Json) => owedTurns.has(t.id)).length;
  if (owedFound !== owedExpected || owed.length !== owedFound) add('M-OWED', { expected: owedExpected, owedTurns: owedFound, owedRecords: owed.length });
  // M-FORGET
  for (const memory of run.forgotten) {
    const usable = await emu.asService("SELECT subject_id FROM public.server_cognition_read_filter_v1($1, 'MEMORY', $2)", [run.user, [memory]]);
    if (usable.length > 0) add('M-FORGET', { forgottenStillUsable: 1 });
  }
  return {
    counts: { said: run.said.length, durableUserTurns: users.length, durableQandeelTurns: assistants.length, replied: run.replied.length, bargeIns: run.interrupted,
      interruptedDurable, reconnects: run.reconnects, recordings: recordings.length, recordingObjects: recordings[0]?.objects ?? 0, episodes: episodes.length,
      hearingMaps: maps.length, evidenceItems: items, analysisQueue: queue.length, analysisKicks: run.kicks, units: unitIds.length,
      analysisComplete: states.length - unsettled.length, workerClaims: run.worker.items.length, providerCalls, owedRecords: owed.length },
    timeline: run.timeline,
    observations,
    mismatches,
  };
}

if (require.main === module) void main();
