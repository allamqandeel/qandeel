// CTKL-01 Task 6 Outcome Correction, stream A, P1 — the automatic re-arm of a TRANSPORT-quarantined outbox event through the
// REAL publisher (operator-only; never a CI step; never imported by production code). No provider, no key, no network: the
// loopback disposable database only (127.0.0.1:55561/oca_*; never :55492) and a loopback Redis endpoint. Synthetic ids only.
//
//   TS_NODE_TRANSPILE_ONLY=true node node_modules/ts-node/dist/bin.js --project apps/api/tsconfig.json \
//        scripts/ctkl-01/recovery/ctkl-outbox-rearm.ts --db=<oca_ db> --redis-port=<port> --emulator=<redis-emulator.cjs>
//
// WHAT IS REAL: the production RuntimeEventPublisher, RuntimeEventAdminRepository (over stream M's PostgREST stand-in, one
// committed transaction per RPC) and RedisStreamsTransport; 0019's claim / retry / quarantine and 0230's re-arm functions.
// WHAT STANDS IN (declared): Redis is the LOCAL Node RESP emulator (started and stopped by this script); the publisher's
// exponential backoff is collapsed between cycles (next_attempt_at set to now by the owner) so six attempts take seconds.
//   A  Redis unreachable: the publisher's direct cycle (processOnce, the path that does not wait for readiness) fails every
//      publish; 0019 retries four times and quarantines MAX_ATTEMPTS_EXCEEDED on the fifth failed attempt (attempt_count >= MAX_ATTEMPTS).
//   B  Redis back: ONE supervision cycle (superviseOnce) reconnects, publishes its clean batch and re-arms the event (0230,
//      audited AUTOMATIC 1); the NEXT cycle claims it with a fresh attempt ceiling, publishes it and acknowledges it.
//   C  the event is PUBLISHED exactly once on the stream; nothing else was re-armed.
import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import { spawn, type ChildProcess } from 'node:child_process';
import { createClient } from 'redis';
import { PostgrestEmulator } from '../memory/postgrest-emulator';
import { RuntimeEventPublisher } from '../../../apps/api/src/runtime-events/runtime-event.publisher';
import { RuntimeEventAdminRepository } from '../../../apps/api/src/runtime-events/runtime-event-admin.repository';
import { RedisStreamsTransport } from '../../../apps/api/src/runtime-events/redis-streams.transport';
import { CorrelationService } from '../../../apps/api/src/observability/correlation.service';
import { TelemetryService } from '../../../apps/api/src/observability/telemetry.service';

const args = Object.fromEntries(process.argv.slice(2).map((a) => { const m = /^--([a-z-]+)=(.*)$/u.exec(a); if (!m) throw new Error(`unknown argument ${a}`); return [m[1], m[2]]; }));
const DB = String(args.db ?? '');
if (!/^oca_[a-z0-9_]+$/u.test(DB)) throw new Error('--db must be an oca_ database on the disposable cluster');
const PORT = Number(args['redis-port']);
if (!Number.isInteger(PORT) || PORT < 1024) throw new Error('--redis-port must be a loopback port >= 1024');
const EMULATOR = String(args.emulator ?? '');
const STREAM = `ctkl:oca:outbox-rearm:${randomUUID()}`;
const check = (condition: unknown, label: string): void => { if (!condition) throw new Error(`FAIL ${label}`); console.log(`ok   ${label}`); };

async function startEmulator(): Promise<ChildProcess> {
  const child = spawn(process.execPath, [EMULATOR, '--port', String(PORT), '--quiet'], { stdio: 'ignore' });
  for (let i = 0; i < 50; i += 1) {
    const probe = createClient({ url: `redis://127.0.0.1:${PORT}`, socket: { reconnectStrategy: false } });
    probe.on('error', () => undefined);
    try { await probe.connect(); await probe.quit(); return child; } catch { await new Promise((r) => setTimeout(r, 100)); }
  }
  child.kill();
  throw new Error('the LOCAL Redis emulator did not start');
}

async function main(): Promise<void> {
  process.env.REDIS_URL = `redis://127.0.0.1:${PORT}`;
  process.env.RUNTIME_EVENT_STREAM = STREAM;
  process.env.NODE_ENV = 'verification';
  const emu = new PostgrestEmulator(`postgres://postgres:postgres@127.0.0.1:55561/${DB}`, { prefixes: ['oca_'] });
  emu.install();
  const event = randomUUID();
  const ids = { user: randomUUID(), session: randomUUID(), turn: randomUUID() };
  await emu.owner(`INSERT INTO public.runtime_event_outbox (event_id, event_type, subject_user_id, subject_session_id, subject_turn_id, schema_ref, payload)
    VALUES ($1, 'ConversationTurnCompleted', $2, $3, $4, 'qandeel.runtime.conversation-turn-completed.v1',
            jsonb_build_object('user_id', $2::uuid, 'session_id', $3::uuid, 'source_turn_id', $4::uuid, 'terminal_status', 'COMPLETED',
                               'processing_path', 'FAST', 'routing_reason', 'FAST_DEFAULT', 'orchestration_id', NULL))`, [event, ids.user, ids.session, ids.turn]);
  const row = async () => (await emu.owner('SELECT status, attempt_count, last_error_code FROM public.runtime_event_outbox WHERE event_id = $1', [event]))[0];
  const rearms = async () => emu.owner('SELECT origin, automatic_number, quarantined_attempts FROM public.runtime_event_outbox_rearms WHERE event_id = $1 ORDER BY rearm_number', [event]);
  const due = () => emu.owner("UPDATE public.runtime_event_outbox SET next_attempt_at = clock_timestamp() WHERE event_id = $1 AND status = 'RETRY'", [event]);
  const others = Number((await emu.owner("SELECT count(*)::int AS n FROM public.runtime_event_outbox WHERE (status IN ('PENDING','RETRY') OR (status = 'QUARANTINED' AND last_error_code = 'MAX_ATTEMPTS_EXCEEDED')) AND event_id <> $1", [event]))[0].n);
  check(others === 0, 'A0 the synthetic event is the only publishable or transport-quarantined row of this database');

  const transport = new RedisStreamsTransport();
  const publisher = new RuntimeEventPublisher(new RuntimeEventAdminRepository(), transport, new TelemetryService(new CorrelationService()));
  // A: Redis unreachable.
  for (let attempt = 1; attempt <= 5; attempt += 1) { await publisher.processOnce(); await due(); }
  const quarantined = await row();
  check(quarantined.status === 'QUARANTINED' && quarantined.last_error_code === 'MAX_ATTEMPTS_EXCEEDED' && quarantined.attempt_count === 5,
    `A  Redis unreachable: quarantined MAX_ATTEMPTS_EXCEEDED after 5 failed attempts (${JSON.stringify(quarantined)})`);
  await publisher.superviseOnce();
  check((await row()).status === 'QUARANTINED' && (await rearms()).length === 0, 'A  while Redis stays unreachable a supervision cycle re-arms nothing');

  // B: Redis back.
  const redis = await startEmulator();
  try {
    await publisher.superviseOnce();
    const rearmed = await row();
    check(rearmed.status === 'RETRY' && rearmed.attempt_count === 0, `B  the first healthy supervision cycle re-armed it (${JSON.stringify(rearmed)})`);
    const audit = await rearms();
    check(audit.length === 1 && audit[0].origin === 'AUTOMATIC' && audit[0].automatic_number === 1 && audit[0].quarantined_attempts === 5,
      `B  audited AUTOMATIC 1 with the 5 quarantined attempts (${JSON.stringify(audit)})`);
    await publisher.superviseOnce();
    const published = await row();
    check(published.status === 'PUBLISHED' && published.attempt_count === 1, `B  the next cycle published and acknowledged it on its first fresh attempt (${JSON.stringify(published)})`);
    const observer = createClient({ url: process.env.REDIS_URL, socket: { reconnectStrategy: false } });
    observer.on('error', () => undefined);
    await observer.connect();
    const entries = await observer.xRange(STREAM, '-', '+');
    check(entries.length === 1 && entries[0].message.event_id === event, `C  exactly one stream entry, the event (${JSON.stringify(entries.map((e) => [e.id, e.message.event_id === event]))})`);
    await observer.del(STREAM);
    await observer.quit();
    await publisher.onModuleDestroy();
  } finally {
    redis.kill();
    await emu.owner('DELETE FROM public.runtime_event_outbox WHERE event_id = $1', [event]);
    await emu.close();
  }
  console.log('OUTBOX RE-ARM PROOF: PASS (LOCAL REAL publisher + PostgreSQL; Redis = LOCAL emulator)');
}

main().catch((error) => { console.error(error instanceof Error ? error.message : 'failed'); process.exitCode = 1; });
