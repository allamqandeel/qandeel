import { createServer, request as httpRequest, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { SupabaseAuthService } from '../../../auth/supabase-auth.service';
import { VoiceMediaService } from '../../../voice-media/voice-media.service';
import { readOggOpus } from '../codec/ogg-opus';
import { LIVE_CALL_SPEECH_SINK, NULL_LIVE_CALL_SPEECH_SINK } from '../live-call-speech.port';
import { LiveCallService } from '../live-call.service';
import { encodeAudioFrame, LIVE_CALL_PATH, LIVE_CALL_PROTOCOL, MAX_BINARY_FRAME_BYTES } from '../live-call.protocol';
import { LIVE_CALL_PROTOCOL_V2 } from '../live-call.protocol-v2';
import { LIVE_CALL_PROTOCOL_V3 } from '../live-call.protocol-v3';
import { LIVE_CALL_PROTOCOL_V4 } from '../live-call.protocol-v4';
import { LIVE_CALL_STORE } from '../live-call.store';
import { InMemoryCallAuthority } from '../testing/in-memory-call-authority';
import { syntheticUplinkPackets } from '../testing/synthetic-voice';
import { LIVE_CALL_GATEWAY_LIMITS, LiveCallGateway } from './live-call.gateway';

const USER_A = '00000000-0000-4000-8000-0000000000a1';
const USER_B = '00000000-0000-4000-8000-0000000000a2';
const SESSION = '00000000-0000-4000-8000-0000000000b1';
const CALL = '00000000-0000-4000-8000-0000000000c1';
const PHONE = '00000000-0000-4000-8000-0000000000d1';
const PACKETS = syntheticUplinkPackets(250);

/** A stand-in for Supabase Auth's `/auth/v1/user`: the real SupabaseAuthService talks HTTP to it. */
function fakeAuth(): Promise<Server> {
  const server = createServer((req, res) => {
    const token = /^Bearer (.+)$/u.exec(String(req.headers.authorization ?? ''))?.[1];
    if (req.url !== '/auth/v1/user' || req.headers.apikey !== 'test-publishable') return void res.writeHead(404).end();
    if (token === 'down') return void req.socket.destroy();
    const id = token === 'token-a' ? USER_A : token === 'token-b' ? USER_B : null;
    if (!id) return void res.writeHead(401, { 'Content-Type': 'application/json' }).end('{"msg":"invalid JWT"}');
    res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify({ id }));
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(server)));
}

interface Booted {
  app: INestApplication;
  authority: InMemoryCallAuthority;
  url: string;
  port: number;
}

async function boot(): Promise<Booted> {
  const authority = new InMemoryCallAuthority();
  const module = await Test.createTestingModule({
    providers: [
      SupabaseAuthService,
      { provide: LIVE_CALL_STORE, useValue: authority },
      { provide: VoiceMediaService, useValue: authority },
      { provide: LIVE_CALL_SPEECH_SINK, useValue: NULL_LIVE_CALL_SPEECH_SINK },
      LiveCallService,
      LiveCallGateway,
    ],
  }).compile();
  const app = module.createNestApplication();
  await app.listen(0, '127.0.0.1');
  const port = (app.getHttpServer().address() as AddressInfo).port;
  return { app, authority, port, url: `ws://127.0.0.1:${port}${LIVE_CALL_PATH}` };
}

/** A raw upgrade request: the HTTP status of a refused handshake. */
function upgradeStatus(port: number, headers: Record<string, string>, path = LIVE_CALL_PATH): Promise<number> {
  return new Promise((resolve, reject) => {
    const req = httpRequest({
      host: '127.0.0.1', port, path, method: 'GET',
      headers: {
        Connection: 'Upgrade', Upgrade: 'websocket', 'Sec-WebSocket-Version': '13', 'Sec-WebSocket-Key': 'dGhlIHNhbXBsZSBub25jZQ==',
        'Sec-WebSocket-Protocol': LIVE_CALL_PROTOCOL, ...headers,
      },
    });
    req.on('upgrade', (_res, socket) => {
      socket.destroy();
      resolve(101);
    });
    req.on('response', (res) => {
      res.resume();
      resolve(res.statusCode ?? 0);
    });
    req.on('error', reject);
    req.end();
  });
}

class Client {
  readonly messages: Array<Record<string, unknown>> = [];
  closed: Promise<{ code: number }>;
  private readonly ws: WebSocket;

  constructor(url: string, token: string, protocols: string[] = [LIVE_CALL_PROTOCOL], headers: Record<string, string> = {}) {
    this.ws = new WebSocket(url, { protocols, headers: { authorization: `Bearer ${token}`, ...headers } } as never);
    this.ws.binaryType = 'arraybuffer';
    this.ws.onmessage = (event) => void this.messages.push(JSON.parse(String(event.data)) as Record<string, unknown>);
    this.closed = new Promise((resolve) => {
      this.ws.onclose = (event) => resolve({ code: event.code });
    });
  }

  opened(): Promise<string> {
    return new Promise((resolve, reject) => {
      this.ws.onopen = () => resolve(this.ws.protocol);
      this.ws.onerror = () => reject(new Error('NOT_OPENED'));
    });
  }

  send(message: object | Buffer): void {
    this.ws.send(Buffer.isBuffer(message) ? message : JSON.stringify(message));
  }

  close(): void {
    this.ws.close(1000);
  }

  async waitFor(predicate: (m: Record<string, unknown>) => boolean, ms = 4000): Promise<Record<string, unknown>> {
    const until = Date.now() + ms;
    while (Date.now() < until) {
      const found = this.messages.find(predicate);
      if (found) return found;
      await new Promise((resolve) => setTimeout(resolve, 10));
    }
    throw new Error('MESSAGE_NOT_SEEN');
  }

  /** Real-time pacing, 20 ms per packet, like a phone. */
  async audio(epoch: number, count: number, seq0 = 0, capture0 = 0): Promise<void> {
    for (let i = 0; i < count; i += 1) {
      this.send(encodeAudioFrame({ epoch, seq: seq0 + i, captureMs: capture0 + i * 20, packet: PACKETS[i % PACKETS.length]! }));
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
  }
}

const hello = (resume = false) => ({ type: 'HELLO', v: 1, callId: CALL, sessionId: SESSION, clientInstanceId: PHONE, resume });

describe('S8B-05 CP1 the live call gateway over a real WebSocket, with real authentication', () => {
  let auth: Server;
  let booted: Booted;
  const env = { url: process.env.SUPABASE_URL, key: process.env.SUPABASE_PUBLISHABLE_KEY };

  beforeAll(async () => {
    auth = await fakeAuth();
    process.env.SUPABASE_URL = `http://127.0.0.1:${(auth.address() as AddressInfo).port}`;
    process.env.SUPABASE_PUBLISHABLE_KEY = 'test-publishable';
  });

  afterAll(async () => {
    process.env.SUPABASE_URL = env.url;
    process.env.SUPABASE_PUBLISHABLE_KEY = env.key;
    await new Promise((resolve) => auth.close(resolve));
  });

  beforeEach(async () => {
    booted = await boot();
  });

  afterEach(async () => {
    await booted.app.close();
  });

  it('refuses every invalid handshake before a socket exists', async () => {
    const { port } = booted;
    expect(await upgradeStatus(port, {})).toBe(401); // no token
    expect(await upgradeStatus(port, { Authorization: 'Bearer expired-or-forged' })).toBe(401);
    expect(await upgradeStatus(port, { Authorization: 'Bearer down' })).toBe(503); // auth unreachable: never admitted
    expect(await upgradeStatus(port, { Authorization: 'Bearer token-a' }, '/voice/calls/other')).toBe(404);
    expect(await upgradeStatus(port, { Authorization: 'Bearer token-a' }, `${LIVE_CALL_PATH}?token=x`)).toBe(404);
    expect(await upgradeStatus(port, { Authorization: 'Bearer token-a', 'Sec-WebSocket-Protocol': 'other' })).toBe(400);
    expect(await upgradeStatus(port, { Authorization: 'Bearer token-a', 'Sec-WebSocket-Version': '8' })).toBe(426);
    expect(await upgradeStatus(port, { Authorization: 'Bearer token-a', 'Sec-WebSocket-Key': 'bad' })).toBe(400);
    expect(await upgradeStatus(port, { Authorization: 'Bearer token-a' })).toBe(101);
    expect(booted.authority.calls.size).toBe(0);
  });

  it('RB-2 / M-2: selects v2 when offered (HELLO must then say v: 2), else exactly v1', async () => {
    const v2 = new Client(booted.url, 'token-a', [LIVE_CALL_PROTOCOL_V2, LIVE_CALL_PROTOCOL]);
    expect(await v2.opened()).toBe(LIVE_CALL_PROTOCOL_V2);
    v2.send({ ...hello(), v: 2 });
    expect(await v2.waitFor((m) => m.type === 'STATE')).toMatchObject({ state: 'CONNECTING', epoch: 1 });
    v2.close();
    const v1Hello = new Client(booted.url, 'token-a', [LIVE_CALL_PROTOCOL_V2]);
    expect(await v1Hello.opened()).toBe(LIVE_CALL_PROTOCOL_V2);
    v1Hello.send(hello());
    expect(await v1Hello.waitFor((m) => m.type === 'REFUSED')).toMatchObject({ reason: 'PROTOCOL_VIOLATION' });
    const v1 = new Client(booted.url, 'token-b');
    expect(await v1.opened()).toBe(LIVE_CALL_PROTOCOL);
    v1.close();
  }, 20_000);

  it('INTEL-LIVE-01 CP2: selects v3 when offered (Android v3,v2,v1 and iOS v3,v1), HELLO must say v: 3; v2 and v1 unchanged', async () => {
    const android = new Client(booted.url, 'token-a', [LIVE_CALL_PROTOCOL_V3, LIVE_CALL_PROTOCOL_V2, LIVE_CALL_PROTOCOL]);
    expect(await android.opened()).toBe(LIVE_CALL_PROTOCOL_V3);
    android.send({ ...hello(), v: 3 });
    expect(await android.waitFor((m) => m.type === 'STATE')).toMatchObject({ state: 'CONNECTING', epoch: 1 });
    android.close();
    const ios = new Client(booted.url, 'token-a', [LIVE_CALL_PROTOCOL_V3, LIVE_CALL_PROTOCOL]);
    expect(await ios.opened()).toBe(LIVE_CALL_PROTOCOL_V3);
    ios.send({ ...hello(), v: 2 });
    expect(await ios.waitFor((m) => m.type === 'REFUSED')).toMatchObject({ reason: 'PROTOCOL_VIOLATION' });
    const v2 = new Client(booted.url, 'token-b', [LIVE_CALL_PROTOCOL_V2, LIVE_CALL_PROTOCOL]);
    expect(await v2.opened()).toBe(LIVE_CALL_PROTOCOL_V2);
    v2.close();
  }, 20_000);

  it('RECOVERY-01 Task 10: selects v4 when offered, HELLO must say v: 4; a phone that does not offer it is answered as before', async () => {
    const phone = new Client(booted.url, 'token-a', [LIVE_CALL_PROTOCOL_V4, LIVE_CALL_PROTOCOL_V3, LIVE_CALL_PROTOCOL_V2, LIVE_CALL_PROTOCOL]);
    expect(await phone.opened()).toBe(LIVE_CALL_PROTOCOL_V4);
    phone.send({ ...hello(), v: 4 });
    expect(await phone.waitFor((m) => m.type === 'STATE')).toMatchObject({ state: 'CONNECTING', epoch: 1 });
    phone.close();
    const wrong = new Client(booted.url, 'token-a', [LIVE_CALL_PROTOCOL_V4, LIVE_CALL_PROTOCOL]);
    expect(await wrong.opened()).toBe(LIVE_CALL_PROTOCOL_V4);
    wrong.send({ ...hello(), v: 3 });
    expect(await wrong.waitFor((m) => m.type === 'REFUSED')).toMatchObject({ reason: 'PROTOCOL_VIOLATION' });
    const older = new Client(booted.url, 'token-b', [LIVE_CALL_PROTOCOL_V3, LIVE_CALL_PROTOCOL]);
    expect(await older.opened()).toBe(LIVE_CALL_PROTOCOL_V3);
    older.close();
  }, 20_000);

  it('carries a call: HELLO, real Opus audio, ACTIVE, END; the USER track is valid Ogg Opus', async () => {
    const client = new Client(booted.url, 'token-a');
    expect(await client.opened()).toBe(LIVE_CALL_PROTOCOL);
    client.send(hello());
    expect(await client.waitFor((m) => m.type === 'STATE')).toMatchObject({ state: 'CONNECTING', epoch: 1 });
    await client.audio(1, 150);
    expect(await client.waitFor((m) => m.state === 'ACTIVE')).toMatchObject({ epoch: 1 });
    // S8B-05 CP2: PLAYOUT is supported; a mark for no reply of this connection is ignored and still acknowledged.
    client.send({ type: 'PLAYOUT', msgId: 1, callTurnIndex: 0, chunkSeq: 0, playedMs: 0 });
    expect(await client.waitFor((m) => m.type === 'ACK' && m.msgId === 1)).toMatchObject({ msgId: 1 });
    // RE-ANCHORED by S8B-05 CP4 (was: REFUSED NOT_SUPPORTED_YET): a BARGE_IN for no reply of this connection is ACKed.
    client.send({ type: 'BARGE_IN', msgId: 2, callTurnIndex: 0, captureMs: 3000 });
    expect(await client.waitFor((m) => m.type === 'ACK' && m.msgId === 2)).toMatchObject({ msgId: 2 });
    client.send({ type: 'END', msgId: 3 });
    expect(await client.waitFor((m) => m.state === 'ENDED')).toMatchObject({ endReason: 'USER_ENDED' });
    expect((await client.closed).code).toBe(1000);
    const [segment] = booted.authority.segments;
    expect(booted.authority.segments.length).toBe(1);
    expect([segment!.startMs, segment!.endMs]).toEqual([0, 3000]);
    const ogg = readOggOpus(segment!.bytes);
    expect(ogg.packets.length).toBe(150);
    expect(ogg.packets.every((p, i) => p.equals(PACKETS[i]!))).toBe(true);
  }, 20_000);

  it('a dropped socket leaves the call RECONNECTING, and a new socket resumes it (never a new call)', async () => {
    const first = new Client(booted.url, 'token-a');
    await first.opened();
    first.send(hello());
    await first.waitFor((m) => m.type === 'STATE');
    await first.audio(1, 50);
    await first.waitFor((m) => m.state === 'ACTIVE');
    first.close();
    await first.closed;
    const deadline = Date.now() + 3000;
    while (booted.authority.calls.get(CALL)?.state !== 'RECONNECTING' && Date.now() < deadline) await new Promise((r) => setTimeout(r, 10));
    expect(booted.authority.calls.get(CALL)!.state).toBe('RECONNECTING');

    const second = new Client(booted.url, 'token-a');
    await second.opened();
    second.send(hello(true));
    expect(await second.waitFor((m) => m.type === 'STATE')).toMatchObject({ state: 'ACTIVE', epoch: 2, resumeFromCaptureMs: 1000 });
    second.send({ type: 'END', msgId: 1 });
    await second.closed;
    expect(booted.authority.calls.size).toBe(1);
  }, 20_000);

  it('another person cannot resume the call: their HELLO finds nothing', async () => {
    const owner = new Client(booted.url, 'token-a');
    await owner.opened();
    owner.send(hello());
    await owner.waitFor((m) => m.type === 'STATE');
    const intruder = new Client(booted.url, 'token-b');
    await intruder.opened();
    intruder.send(hello(true));
    expect(await intruder.waitFor((m) => m.type === 'REFUSED')).toMatchObject({ reason: 'NOT_FOUND' });
    expect((await intruder.closed).code).toBe(4004);
    expect(booted.authority.calls.get(CALL)!.epoch).toBe(1);
    owner.close();
  }, 20_000);

  it('closes on an oversize frame (1009) and on bytes that are not an Opus uplink packet (4002)', async () => {
    const big = new Client(booted.url, 'token-a');
    await big.opened();
    big.send(Buffer.alloc(MAX_BINARY_FRAME_BYTES + 1));
    expect((await big.closed).code).toBe(1009);

    const random = new Client(booted.url, 'token-a');
    await random.opened();
    random.send(hello());
    await random.waitFor((m) => m.type === 'STATE');
    random.send(encodeAudioFrame({ epoch: 1, seq: 0, captureMs: 0, packet: Buffer.from([0xfc, 9, 9, 9, 9]) }));
    expect((await random.closed).code).toBe(4002);
  }, 20_000);

  it('caps sockets per person and upgrades per address', async () => {
    const held: Client[] = [];
    for (let i = 0; i < LIVE_CALL_GATEWAY_LIMITS.connectionsPerUser; i += 1) {
      const client = new Client(booted.url, 'token-a');
      await client.opened();
      held.push(client);
    }
    expect(await upgradeStatus(booted.port, { Authorization: 'Bearer token-a' })).toBe(429);
    for (const client of held) client.close();
    const statuses: number[] = [];
    for (let i = 0; i < LIVE_CALL_GATEWAY_LIMITS.upgradesPerAddressPerMinute; i += 1) statuses.push(await upgradeStatus(booted.port, {}));
    expect(statuses.at(-1)).toBe(429); // this address already spent its minute's upgrades
    expect(await upgradeStatus(booted.port, { Authorization: 'Bearer token-a' })).toBe(429);
  }, 20_000);

  it('the service knows how many sockets are attached, per person', async () => {
    const calls = booted.app.get(LiveCallService);
    const client = new Client(booted.url, 'token-a');
    await client.opened();
    expect(calls.connectionsOf(USER_A)).toBe(1);
    client.close();
    await client.closed;
    const deadline = Date.now() + 2000;
    while (calls.connectionsOf(USER_A) !== 0 && Date.now() < deadline) await new Promise((r) => setTimeout(r, 10));
    expect(calls.connectionCount).toBe(0);
  });

  // CTKL-01 (D-CTKL-05): the phone's IANA zone rides in an upgrade header, additively: a valid zone reaches the connection;
  // an invalid or absent one is never a refusal (the upgrade is admitted exactly as before) and hands no zone at all.
  it('hands the upgrade\'s valid X-Qandeel-Time-Zone to the connection, and nothing for an invalid or absent one', async () => {
    const calls = booted.app.get(LiveCallService);
    const attach = jest.spyOn(calls, 'attach');
    try {
      for (const headers of [{ 'X-Qandeel-Time-Zone': 'Africa/Cairo' }, { 'X-Qandeel-Time-Zone': 'Mars/Olympus_Mons' }, {}] as Array<Record<string, string>>) {
        const client = new Client(booted.url, 'token-a', [LIVE_CALL_PROTOCOL], headers);
        expect(await client.opened()).toBe(LIVE_CALL_PROTOCOL);
        client.close();
        await client.closed;
        const deadline = Date.now() + 2000;
        while (calls.connectionsOf(USER_A) !== 0 && Date.now() < deadline) await new Promise((r) => setTimeout(r, 10));
      }
      expect(attach.mock.calls.map((call) => call[5])).toEqual(['Africa/Cairo', undefined, undefined]);
    } finally {
      attach.mockRestore();
    }
  }, 20_000);
});
