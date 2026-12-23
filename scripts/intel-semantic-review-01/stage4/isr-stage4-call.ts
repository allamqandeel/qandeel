// ISR-01 ARC 2 / Stage 4 - THE LIVE-CALL CARRIER (PO 2026-12-22, evaluation fidelity): one scenario CALL conversation driven
// through the product's own live call runtime, inside the replay's application (isr-replay.ts). HARNESS ONLY: never imported
// by the application, never a CI step.
//
// What is the PRODUCT's, composed by its own modules (AppModule): the call service and connection (HELLO, real Opus uplink
// frames, END), the call turn engine (endpointing, the durable commits, Safety, the exchange close and its outbox row), the
// call's reply (LiveCallReplyService: its knowledge is gathered by the one bounded foreground gatherer, as a call's is), the
// call analysis worker, and the post-response work of every call turn (the same dispatcher as a written turn: so what the
// person says in the call is formed into knowledge DURING the call and can be found later in it).
//
// What stands in (the product binds none of them without a provider key, and says "no fake is bound"):
//   - the recogniser: FakeCallRecognizer - each FINAL is the scenario turn's text, with the case's own recogniser words and
//     confidences when it has them, clearly heard words otherwise;
//   - the speech synthesis route: FakeCallSynthesis (the reply's words are the reply; its sound is synthetic);
//   - the audio object store: the in-memory store (segment bytes are not kept);
//   - the socket: an in-process transport that plays out what it receives, as a phone does;
//   - the provider warm-up: nothing (it opens connections only);
//   - the call router's TRANSPORT: the process's fetch (which the spend guard owns) instead of the call's keep-alive
//     transport. The router itself, its model, limits and prompt are the product's.
'use strict';
import { randomUUID } from 'node:crypto';

type Json = any; // eslint-disable-line @typescript-eslint/no-explicit-any

export interface CallTurn { id: string; text: string; asr?: { words?: Array<{ w: string; c: number; startMs?: number; endMs?: number }> } }
export interface CallTurnResult { turn: string; userTurnId: string | null; assistantTurnId: string | null; reply: string | null; delivery: string | null; committedMs: number; replyMs: number | null; heardWith: 'CASE_WORDS' | 'CLEAR_WORDS' }

/** The line the recogniser answers at the next finalize(): set by the driver just before the person speaks. */
const script: { line: Json | undefined } = { line: undefined };

const api = '../../../apps/api/src';

/** The five stand-ins, on the testing module's builder. Call before compile(). */
export async function overrideCallProviders(builder: Json): Promise<Json> {
  const engine = await import(`${api}/voice/call-turn/live-call-turn.engine`);
  const { FakeCallRecognizer } = await import(`${api}/voice/call-turn/testing/fake-call-recognizer`);
  const { FakeCallSynthesis, fakeCallSynthesisRoute } = await import(`${api}/voice/call-turn/testing/fake-call-synthesis`);
  const store = await import(`${api}/voice-media/private-audio-object.store`);
  const { LIVE_CALL_PROVIDER_WARM_UP } = await import(`${api}/voice/call/live-call-warm-up`);
  const { LIVE_CALL_MODEL_ROUTER, deferredLiveCallRouter } = await import(`${api}/conversation/live-call-reply.service`);
  const { replyRouterFor } = await import(`${api}/model-router/reply-router.factory`);
  const { productionAiProviderCallAccounting } = await import(`${api}/ai-usage/production-ai-provider-call-accounting`);
  const { TelemetryService } = await import(`${api}/observability/telemetry.service`);
  return builder
    .overrideProvider(engine.LIVE_CALL_RECOGNITION).useValue(new FakeCallRecognizer(() => script.line, { finalDelayMs: 5 }))
    .overrideProvider(engine.LIVE_CALL_SYNTHESIS_ROUTE).useValue(fakeCallSynthesisRoute(new FakeCallSynthesis()))
    .overrideProvider(store.PRIVATE_AUDIO_OBJECT_STORE).useValue(new store.InMemoryPrivateAudioObjectStore())
    .overrideProvider(LIVE_CALL_PROVIDER_WARM_UP).useValue(() => undefined)
    .overrideProvider(LIVE_CALL_MODEL_ROUTER).useFactory({
      factory: (telemetry: Json) => deferredLiveCallRouter(() => replyRouterFor(process.env).forLiveCall(telemetry, productionAiProviderCallAccounting(), (...a: Parameters<typeof fetch>) => globalThis.fetch(...a))),
      inject: [TelemetryService],
    });
}

/** The switches of a disposable database for a synthetic call: live calls enabled, the person's recording consent. */
export async function enableLiveCalls(owner: (sql: string, values?: unknown[]) => Promise<Json[]>, user: string): Promise<void> {
  await owner(`UPDATE voice_private.voice_launch_capability_states SET feature_flag_state = 'ENABLED', launch_requirements_state = 'WAIVED_BY_AUTHORIZED_GOVERNANCE'
    WHERE capability_scope = 'PERSONAL_LIVE_CALL'`);
  await owner(`INSERT INTO voice_private.recording_consents (id, user_id, purpose, consent_version, grant_command_id, granted_at)
    SELECT gen_random_uuid(), $1, 'VOICE_RECORDING', t.version, gen_random_uuid(), clock_timestamp() FROM voice_private.consent_texts t
     WHERE t.purpose = 'VOICE_RECORDING' AND t.is_current
       AND NOT EXISTS (SELECT 1 FROM voice_private.recording_consents c WHERE c.user_id = $1 AND c.purpose = 'VOICE_RECORDING')`, [user]);
}

/** The phone's side of the socket: it keeps the server's messages and the reply audio frames it would play. */
class Transport {
  readonly sent: Json[] = [];
  readonly reply: Array<{ callTurnIndex: number; chunkSeq: number; offsetMs: number; acked: boolean }> = [];
  closed: { code: number; reason: string } | null = null;
  bufferedBytes = 0;
  constructor(private readonly decode: (frame: Buffer) => Json) {}
  sendBinary(frame: Buffer): void { const f = this.decode(frame); if (f) this.reply.push({ callTurnIndex: f.callTurnIndex, chunkSeq: f.chunkSeq, offsetMs: f.offsetMs, acked: false }); }
  sendText(text: string): void { this.sent.push(JSON.parse(text)); }
  close(code: number, reason: string): void { this.closed ??= { code, reason }; }
  last(type: string): Json { return this.sent.filter((m) => m.type === type).at(-1); }
}

const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

export interface CallDrive {
  app: Json; owner: (sql: string, values?: unknown[]) => Promise<Json[]>; user: string; token: string; sessionId: string; timeZone?: string;
  turns: readonly CallTurn[];
  /** Runs after each turn's reply was played, while the phone goes on streaming silence (the replay's own settle). */
  afterTurn?: (turn: CallTurn, result: CallTurnResult) => Promise<void>;
  /** Wraps one turn's work in the replay's turn scope (provider calls are attributed to the scenario turn). */
  scope?: <T>(turn: CallTurn, work: () => Promise<T>) => Promise<T>;
  log?: (line: string) => void;
}

/** One call: every scenario turn spoken, answered and played out, then END. Returns what each turn became (ids; the reply text). */
export async function driveLiveCall(d: CallDrive): Promise<{ callId: string; turns: CallTurnResult[]; state: string | null; endReason: string | null; refused: Json[] }> {
  const { LiveCallService } = await import(`${api}/voice/call/live-call.service`);
  const protocol = await import(`${api}/voice/call/live-call.protocol`);
  const codec = await import(`${api}/voice/call/codec/opus-codec`);
  const voice = await import(`${api}/voice/call/testing/synthetic-voice`);
  const service: Json = d.app.get(LiveCallService, { strict: false });
  const transport = new Transport(protocol.decodeReplyAudioFrame);
  const clock = { now: () => Date.now(), setTimeout: (fn: () => void, ms: number) => { const t = setTimeout(fn, ms); t.unref?.(); return t; }, clearTimeout: (h: Json) => clearTimeout(h) };
  const { connection } = service.attach(transport, d.user, Date.now() + 3_600_000, clock, d.token, d.timeZone ?? 'Africa/Cairo');

  const encoder = new codec.OpusPacketEncoder(codec.UPLINK_OPUS.rate, codec.UPLINK_OPUS.bitrate);
  const voiced: Buffer[] = voice.synthPcm(codec.UPLINK_OPUS.rate, 50).map((pcm: Buffer) => encoder.encode(pcm));
  const quietEncoder = new codec.OpusPacketEncoder(codec.UPLINK_OPUS.rate, codec.UPLINK_OPUS.bitrate);
  const zero = Buffer.alloc(voice.synthPcm(codec.UPLINK_OPUS.rate, 1)[0].length);
  const silent = Array.from({ length: 10 }, () => quietEncoder.encode(zero)).at(-1) as Buffer;
  quietEncoder.close();
  let captureMs = 0; let seq = 1; let msgId = 100;
  const epoch = () => Number(transport.last('STATE')?.epoch ?? 1);
  // The phone reports how far it has played, periodically (its newest frame of a reply), never one message per frame: the
  // product admits 20 control messages a second, and a real reply is seconds of 20 ms frames.
  let playedAt = 0;
  const playOut = () => {
    if (Date.now() - playedAt < 100) return;
    const newest = new Map<number, { callTurnIndex: number; chunkSeq: number; offsetMs: number; acked: boolean }>();
    for (const f of transport.reply) {
      if (f.acked) continue;
      f.acked = true;
      const held = newest.get(f.callTurnIndex);
      if (!held || f.chunkSeq > held.chunkSeq) newest.set(f.callTurnIndex, f);
    }
    for (const f of newest.values()) {
      playedAt = Date.now();
      connection.onText(JSON.stringify({ type: 'PLAYOUT', msgId: (msgId += 1), callTurnIndex: f.callTurnIndex, chunkSeq: f.chunkSeq, playedMs: f.offsetMs + 20 }));
    }
  };
  const send = async (packets: Buffer[]) => {
    for (const packet of packets) {
      connection.onBinary(protocol.encodeAudioFrame({ epoch: epoch(), seq, captureMs, packet }));
      seq += 1; captureMs += 20;
      if (seq % 5 === 0) playOut();
      await pause(20);
    }
  };
  const speech = (ms: number) => Array.from({ length: ms / 20 }, (_, i) => voiced[i % voiced.length]);
  const quiet = (ms: number) => Array.from({ length: ms / 20 }, () => silent);
  const until = async (what: string, condition: () => boolean, ms: number) => {
    const deadline = Date.now() + ms;
    while (!condition()) {
      if (transport.closed) throw new Error(`STAGE4_CALL_CLOSED: ${what} (${transport.closed.code} ${transport.closed.reason})`);
      if (Date.now() > deadline) throw new Error(`STAGE4_CALL_TIMEOUT: ${what}`);
      playOut(); await send(quiet(40));
    }
  };

  const callId = randomUUID();
  connection.onText(JSON.stringify({ type: 'HELLO', v: 1, callId, sessionId: d.sessionId, clientInstanceId: randomUUID(), resume: false }));
  { const deadline = Date.now() + 15_000;
    while (transport.last('STATE')?.epoch === undefined || transport.last('STATE')?.epoch === null) {
      if (transport.closed || transport.last('REFUSED')) throw new Error(`STAGE4_CALL_NOT_STARTED: ${JSON.stringify(transport.last('REFUSED') ?? transport.closed)}`);
      if (Date.now() > deadline) throw new Error('STAGE4_CALL_TIMEOUT: the call did not connect');
      await pause(10);
    } }
  const results: CallTurnResult[] = [];
  const committedUser = () => transport.sent.filter((m) => m.type === 'TURN_COMMITTED' && m.role === 'USER');
  for (const turn of d.turns) {
    const work = async () => {
      const before = committedUser().length;
      const t0 = Date.now();
      const spokeFrom = captureMs;
      const spokenMs = Math.min(6_000, Math.max(700, Math.round((turn.text.length * 60) / 20) * 20));
      const given = turn.asr?.words;
      const usable = Array.isArray(given) && given.length > 0 && given.every((x) => typeof x?.w === 'string' && x.w.trim() !== '' && typeof x.c === 'number' && x.c >= 0 && x.c <= 1)
        && given.map((x) => x.w).join(' ') === turn.text;
      const tokens = usable ? (given as Json[]).map((x) => ({ text: x.w, confidence: x.c })) : turn.text.split(/\s+/u).filter(Boolean).map((w) => ({ text: w, confidence: 0.97 }));
      const step = Math.max(20, Math.floor(spokenMs / Math.max(1, tokens.length)));
      script.line = { text: turn.text, startMs: spokeFrom, endMs: spokeFrom + spokenMs,
        words: tokens.map((w: Json, i: number) => ({ ...w, startMs: spokeFrom + i * step, endMs: spokeFrom + i * step + Math.max(10, step - 20) })) };
      await send(speech(spokenMs));
      await send(quiet(1_200));
      await until(`turn ${turn.id} committed`, () => committedUser().length > before, 60_000);
      const user = committedUser().at(-1);
      const committedMs = Date.now() - t0;
      const index = user.callTurnIndex;
      await until(`reply ${turn.id} played`, () => transport.sent.some((m) => m.type === 'REPLY_END' && m.callTurnIndex > index - 1 && m.callTurnIndex >= index), 90_000);
      const end = transport.sent.filter((m) => m.type === 'REPLY_END').at(-1);
      // ANDEEL's turn of this exchange, as the product stored it (its words are what the person heard): read by the
      // person's turn it answers, once the exchange is closed (the phone goes on streaming silence meanwhile).
      let row: Json;
      for (const deadline = Date.now() + 8_000; Date.now() < deadline;) {
        [row] = await d.owner("SELECT t.id, t.content FROM public.conversation_turns t WHERE t.source_turn_id = $1 AND t.user_id = $2 AND btrim(t.content) <> '' ORDER BY t.created_at DESC LIMIT 1", [user.turnId, d.user]);
        if (row || transport.closed) break;
        playOut(); await send(quiet(100));
      }
      const assistantTurnId = row?.id ?? null;
      const result: CallTurnResult = { turn: turn.id, userTurnId: user.turnId ?? null, assistantTurnId, reply: row?.content ?? null, delivery: end?.deliveryState ?? null,
        committedMs, replyMs: Date.now() - t0, heardWith: usable ? 'CASE_WORDS' : 'CLEAR_WORDS' };
      results.push(result);
      if (d.afterTurn) {
        // The phone goes on streaming silence while the turn's background work settles, as a phone in a call does.
        let waiting = true;
        const pump = (async () => { while (waiting && !transport.closed) { playOut(); await send(quiet(100)); } })();
        try { await d.afterTurn(turn, result); } finally { waiting = false; await pump; }
      }
    };
    await (d.scope ? d.scope(turn, work) : work());
  }
  connection.onText(JSON.stringify({ type: 'END', msgId: (msgId += 1) }));
  let state: Json = null;
  for (const deadline = Date.now() + 30_000; Date.now() < deadline;) {
    [state] = await d.owner('SELECT state, end_reason FROM voice_private.calls WHERE id = $1', [callId]);
    if (state?.state === 'ENDED') break;
    await pause(50);
  }
  encoder.close?.();
  return { callId, turns: results, state: state?.state ?? null, endReason: state?.end_reason ?? null, refused: transport.sent.filter((m) => m.type === 'REFUSED') };
}
