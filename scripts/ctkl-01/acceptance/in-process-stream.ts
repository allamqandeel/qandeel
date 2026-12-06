// CTKL-01 Task 6 E — the integrated acceptance stage's Redis STAND-IN (operator-only; never a CI step; never imported by
// production code). No local Redis exists (the brief: installing one is a download, not allowed), so the two Redis adapters
// are replaced - and ONLY them - by one in-process stream with Redis Streams' consumer-group semantics, journalled to a file
// so that a crashed process's un-acknowledged entries survive into the next process exactly as Redis' pending-entries list
// (PEL) survives a consumer's death:
//   * RuntimeEventTransport (RUNTIME_EVENT_TRANSPORT, normally RedisStreamsTransport): publish = XADD; the REAL
//     RuntimeEventPublisher claims the durable outbox and calls it.
//   * PostResponseRedisConsumer (POST_RESPONSE_REDIS_CONSUMER, normally RedisPostResponseConsumer): read = XREADGROUP '>'
//     (BLOCK up to 1 000 ms), reclaim = XAUTOCLAIM min-idle 30 000 ms COUNT 1 (the production adapter's own arguments),
//     touch / ack = the F-7 owner-fenced scripts (only while THIS consumer owns the pending entry), lane-done = the
//     publish/subscribe hand-off delivered in-process. The REAL PostResponseIntelligenceConsumerService drives it.
// Task 6 OC stream A: reclaim mirrors the production proven-dead takeover (RedisPostResponseConsumer.reclaim(): a consumer
// THIS connection saw in CLIENT LIST that is now absent is dead, its oldest pending entry is claimed at once, owner
// re-checked in the same script). Here the owner's identity is its PID: an owner PID this process saw alive that now answers
// ESRCH is dead, and its entry is claimed at once after re-checking the owner. Otherwise the frozen 30 s XAUTOCLAIM applies
// (an owner never seen alive - e.g. the previous process of a whole-instance restart - is never presumed dead).
// What it does NOT prove: Redis itself (network, persistence, the Lua scripts) - that stays CI-only (the A2 / Full
// Intelligence smokes), declared in the report.
import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';

type Json = any; // eslint-disable-line @typescript-eslint/no-explicit-any
interface Entry { id: string; envelope: string; eventId: string | null; publishedAt: number }
interface Pending { owner: string; idleSince: number; deliveries: number; ownerPid?: number }
interface Journal { schema: 'CTKL01_ACCEPTANCE_STREAM_V1'; seq: number; entries: Entry[]; delivered: number; pending: Record<string, Pending>; acked: string[] }

export const RECLAIM_MIN_IDLE_MS = 30_000; // RedisPostResponseConsumer.reclaim(): xAutoClaim(..., 30000, '0-0', { COUNT: 1 })
const BLOCK_MS = 1_000; // RedisPostResponseConsumer.read(): { COUNT, BLOCK: 1000 }

export class InProcessStream {
  readonly enabled = true;
  readonly readinessStatus = 'available' as const;
  readonly consumerName: string;
  readonly log: Array<{ at: number; op: string; id?: string; owner?: string; ok?: boolean }> = [];
  private journal: Journal;
  private waiters: Array<() => void> = [];
  private laneDoneHandler: ((userId: string) => void) | undefined;
  private closed = false;
  private readonly seenAlive = new Set<number>(); // owner PIDs THIS process observed alive (the CLIENT LIST sighting)

  constructor(private readonly path: string, consumerName: string) {
    this.consumerName = consumerName;
    this.journal = existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) as Journal : { schema: 'CTKL01_ACCEPTANCE_STREAM_V1', seq: 0, entries: [], delivered: 0, pending: {}, acked: [] };
    if (this.journal.schema !== 'CTKL01_ACCEPTANCE_STREAM_V1') throw new Error('stream journal: not an acceptance journal');
  }

  private persist(): void { const tmp = `${this.path}.tmp`; writeFileSync(tmp, JSON.stringify(this.journal)); renameSync(tmp, this.path); }
  private wakeReaders(): void { const w = this.waiters; this.waiters = []; for (const f of w) f(); }
  private record(op: string, id?: string, ok?: boolean): void { this.log.push({ at: Date.now(), op, ...(id ? { id } : {}), ...(ok !== undefined ? { ok } : {}) }); }

  // ---------------------------------------------------------------------------------------------- RuntimeEventTransport
  async connect(): Promise<void> { this.closed = false; }
  async publish(event: Json): Promise<string> {
    const id = `${Date.now()}-${this.journal.seq++}`;
    this.journal.entries.push({ id, envelope: JSON.stringify(event), eventId: typeof event?.event_id === 'string' ? event.event_id : null, publishedAt: Date.now() });
    this.persist(); this.record('publish', id); this.wakeReaders();
    return id;
  }
  async close(): Promise<void> { this.closed = true; this.wakeReaders(); }

  // ---------------------------------------------------------------------------------------------- PostResponseRedisConsumer
  async read(count = 10): Promise<ReadonlyArray<{ id: string; envelope: string }>> {
    if (this.closed) throw new Error('REDIS_UNAVAILABLE');
    if (this.journal.delivered >= this.journal.entries.length) {
      await new Promise<void>((resolve) => { const t = setTimeout(resolve, BLOCK_MS); this.waiters.push(() => { clearTimeout(t); resolve(); }); });
    }
    const out = this.journal.entries.slice(this.journal.delivered, this.journal.delivered + Math.max(0, count));
    if (out.length === 0) return [];
    this.journal.delivered += out.length;
    const now = Date.now();
    for (const e of out) this.journal.pending[e.id] = { owner: this.consumerName, idleSince: now, deliveries: 1, ownerPid: process.pid };
    this.persist();
    for (const e of out) this.record('read', e.id);
    return out.map((e) => ({ id: e.id, envelope: e.envelope }));
  }
  async reclaim(): Promise<ReadonlyArray<{ id: string; envelope: string }>> {
    if (this.closed) throw new Error('REDIS_UNAVAILABLE');
    const now = Date.now();
    const deadOwned = this.provenDeadOwnerEntry();
    const id = deadOwned ?? Object.keys(this.journal.pending).sort().find((k) => now - this.journal.pending[k].idleSince >= RECLAIM_MIN_IDLE_MS);
    if (!id) return [];
    const p = this.journal.pending[id];
    const from = p.owner;
    this.journal.pending[id] = { owner: this.consumerName, idleSince: now, deliveries: p.deliveries + 1, ownerPid: process.pid };
    this.persist();
    this.log.push({ at: now, op: deadOwned ? 'reclaim-proven-dead' : 'reclaim', id, owner: from });
    const entry = this.journal.entries.find((e) => e.id === id);
    return entry ? [{ id, envelope: entry.envelope }] : [];
  }
  // The oldest entry whose owner PID this process saw alive and that is now gone (ESRCH), re-checked just before the claim.
  private provenDeadOwnerEntry(): string | undefined {
    for (const k of Object.keys(this.journal.pending).sort()) {
      const pid = this.journal.pending[k].ownerPid;
      if (pid === undefined || pid === process.pid) continue;
      if (pidAlive(pid)) { this.seenAlive.add(pid); continue; }
      if (this.seenAlive.has(pid) && this.journal.pending[k].ownerPid === pid && !pidAlive(pid)) return k;
    }
    return undefined;
  }
  async touch(id: string): Promise<boolean> {
    if (this.closed) throw new Error('REDIS_UNAVAILABLE');
    const p = this.journal.pending[id];
    if (!p || p.owner !== this.consumerName) return false;
    p.idleSince = Date.now();
    this.persist();
    return true;
  }
  async touchMany(ids: readonly string[]): Promise<readonly boolean[]> { const out: boolean[] = []; for (const id of ids) out.push(await this.touch(id)); return out; }
  async ack(id: string): Promise<boolean> {
    if (this.closed) throw new Error('REDIS_UNAVAILABLE');
    const p = this.journal.pending[id];
    const ok = !!p && p.owner === this.consumerName;
    if (ok) { delete this.journal.pending[id]; this.journal.acked.push(id); this.persist(); }
    this.record('ack', id, ok);
    return ok;
  }
  async publishLaneDone(userId: string): Promise<void> { if (/^[0-9a-f-]{36}$/iu.test(userId)) queueMicrotask(() => { try { this.laneDoneHandler?.(userId); } catch { /* the backoff applies */ } }); }
  setLaneDoneHandler(handler: ((userId: string) => void) | undefined): void { this.laneDoneHandler = handler; }

  // ---------------------------------------------------------------------------------------------- observation
  snapshot(): { entries: number; delivered: number; pending: Record<string, Pending>; acked: number } {
    return { entries: this.journal.entries.length, delivered: this.journal.delivered, pending: { ...this.journal.pending }, acked: this.journal.acked.length };
  }
  entryOf(id: string): Entry | undefined { return this.journal.entries.find((e) => e.id === id); }
}

/** process.kill(pid, 0): ESRCH = no such process (dead); EPERM = it exists. */
function pidAlive(pid: number): boolean { try { process.kill(pid, 0); return true; } catch (error) { return (error as NodeJS.ErrnoException).code !== 'ESRCH'; } }
