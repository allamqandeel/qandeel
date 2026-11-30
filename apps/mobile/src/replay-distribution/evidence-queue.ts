/**
 * S8B-07 CP2-B (contract v0.2 FINAL §4, P-2) — the delivery evidence the phone still owes the server: ids and a word
 * only (never a path, an app, a recipient or any content). The command id is made BEFORE the delivery, so recording the
 * evidence never repeats it; the server answers the same command with the same row. A failed record is retried with a
 * growing wait, for at most 24 hours from the delivery, then dropped. Nothing here is ever shown to the user: a save
 * that succeeded is a success whether or not its evidence has reached the server yet.
 */
import type { ReplayDeliveryOutcome, ReplayDistributionClient } from './client';

export const EVIDENCE_FIRST_RETRY_MS = 5_000;
export const EVIDENCE_MAX_RETRY_MS = 30 * 60_000;
export const EVIDENCE_GIVE_UP_MS = 24 * 60 * 60_000;

export interface PendingEvidence {
  readonly commandId: string;
  readonly packageId: string;
  readonly outcome: ReplayDeliveryOutcome;
  /** When the delivery happened (the queue's own clock). */
  readonly at: number;
  readonly tries: number;
  readonly nextAt: number;
}

/** Where the pending entries survive a restart (ids and words only); none: they live in memory. */
export interface EvidenceStore {
  load(): Promise<readonly PendingEvidence[]>;
  save(entries: readonly PendingEvidence[]): Promise<void>;
}

export interface EvidenceQueue {
  add(commandId: string, packageId: string, outcome: ReplayDeliveryOutcome): Promise<void>;
  /** Sends whatever is due now; returns how many are still owed. */
  flush(): Promise<number>;
  pending(): readonly PendingEvidence[];
}

export function createEvidenceQueue(client: Pick<ReplayDistributionClient, 'recordDelivery'>, now: () => number, store: EvidenceStore | null = null): EvidenceQueue {
  let entries: PendingEvidence[] = [];
  let loaded = store === null;
  let flushing: Promise<number> | null = null;

  const ensure = async () => {
    if (loaded) return;
    loaded = true;
    try { entries = [...(await store!.load()), ...entries]; } catch { /* nothing recoverable: the server keeps what it has */ }
  };
  const persist = async () => {
    if (store !== null) try { await store.save(entries); } catch { /* best effort, never shown */ }
  };

  const flushOnce = async (): Promise<number> => {
    await ensure();
    const t = now();
    const kept: PendingEvidence[] = [];
    for (const e of entries) {
      if (t - e.at > EVIDENCE_GIVE_UP_MS) continue;
      if (e.nextAt > t) { kept.push(e); continue; }
      const answer = await client.recordDelivery(e.commandId, e.packageId, e.outcome);
      // RECORDED / ALREADY_RECORDED end it; a refusal of the request itself (INVALID, COMMAND_REUSED, NOT_FOUND) cannot be
      // helped by retrying; only an unanswered request (network, busy) waits and tries again.
      if (answer.ok || (answer.failure !== 'NETWORK' && answer.failure !== 'BUSY')) continue;
      const wait = Math.min(EVIDENCE_MAX_RETRY_MS, EVIDENCE_FIRST_RETRY_MS * 2 ** e.tries);
      kept.push({ ...e, tries: e.tries + 1, nextAt: t + wait });
    }
    entries = kept;
    await persist();
    return entries.length;
  };

  return {
    async add(commandId, packageId, outcome) {
      await ensure();
      const t = now();
      if (!entries.some((e) => e.commandId === commandId)) entries.push({ commandId, packageId, outcome, at: t, tries: 0, nextAt: t });
      await persist();
    },
    flush() {
      if (flushing === null) flushing = flushOnce().finally(() => { flushing = null; });
      return flushing;
    },
    pending: () => entries,
  };
}
