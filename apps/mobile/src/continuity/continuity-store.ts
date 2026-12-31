/**
 * R3 WP3 (`QAN-BL-CONV-02`, contract v2 §5.1) — what this phone remembers about one account's unfinished writing.
 *
 *   lastOpen    the conversation that was open last, so an unfinished one can be returned to;
 *   previous    the last conversation with a record, one tap away from a new empty one;
 *   notStarted  the ONE new conversation that has no record yet (its id), and whether its creation was ever asked for;
 *   work        per conversation: the words in the composer, and the messages sent but not confirmed, under their keys;
 *   away        the conversation the person left for the phone's settings to answer a permission, until they return.
 *
 * It holds the person's own unsent words, so it is its OWN database, excluded from device backup like the Voice Note drafts,
 * under one value per account that names its owner again. The words leave it when they are sent, when the person signs out
 * and when the conversation is deleted. Nothing here is ever sent by itself, and nothing is logged.
 */
import { File, Paths } from 'expo-file-system';

import { openDeviceStorage } from '../device-storage';
import { excludeFromBackup } from '../voice-note/backup-exclusion';

export const CONTINUITY_DATABASE_NAME = 'andeel-conversation-drafts.db';
export const CONTINUITY_KEY_PREFIX = 'andeel.conversation.continuity.v1:';

export interface UnsentMessage {
  readonly content: string;
  readonly key: string;
}

export interface UnfinishedWork {
  readonly draft: string;
  /** Sent and not confirmed, oldest first. */
  readonly unsent: readonly UnsentMessage[];
}

export interface ContinuityState {
  readonly lastOpen: string | null;
  readonly previous: string | null;
  readonly notStarted: { readonly sessionId: string; readonly requested: boolean } | null;
  readonly work: Readonly<Record<string, UnfinishedWork>>;
  readonly away: string | null;
}

export const EMPTY_CONTINUITY: ContinuityState = Object.freeze({ lastOpen: null, previous: null, notStarted: null, work: Object.freeze({}), away: null });

export interface ContinuityStorage {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
}

export function createContinuityStorage(databaseName: string = CONTINUITY_DATABASE_NAME): ContinuityStorage {
  const store = openDeviceStorage(databaseName);
  return {
    getItem: (key) => store.getItemAsync(key),
    async setItem(key, value) {
      await store.setItemAsync(key, value);
      // iOS: the files carry the backup flag once they exist (Android: the backup rules name them).
      for (const suffix of ['', '-wal', '-shm', '-journal']) {
        const file = new File(Paths.document, 'SQLite', `${databaseName}${suffix}`);
        if (file.exists) excludeFromBackup(file.uri);
      }
    },
  };
}

export function createEphemeralContinuityStorage(): ContinuityStorage {
  const values = new Map<string, string>();
  return {
    getItem: async (key) => values.get(key) ?? null,
    setItem: async (key, value) => { values.set(key, value); },
  };
}

export interface ContinuityStore {
  /** What is remembered for this account; nothing usable (or an unreadable phone) is an empty memory, never an error. */
  read(owner: string): Promise<ContinuityState>;
  /** One change, applied to what is stored now. False: the phone did not keep it. */
  change(owner: string, next: (held: ContinuityState) => ContinuityState): Promise<boolean>;
}

const isText = (value: unknown): value is string => typeof value === 'string';
const textOrNull = (value: unknown): string | null => (isText(value) ? value : null);

function decode(owner: string, raw: string | null): ContinuityState {
  if (raw === null) return EMPTY_CONTINUITY;
  let value: Record<string, unknown>;
  try {
    value = JSON.parse(raw) as Record<string, unknown>;
  } catch {
    return EMPTY_CONTINUITY;
  }
  // A value that does not name this owner is never shown to them.
  if (value === null || typeof value !== 'object' || value.owner !== owner) return EMPTY_CONTINUITY;
  const work: Record<string, UnfinishedWork> = {};
  for (const [sessionId, held] of Object.entries((value.work ?? {}) as Record<string, Partial<UnfinishedWork> | null>)) {
    if (held === null || !isText(held.draft) || !Array.isArray(held.unsent)) continue;
    work[sessionId] = { draft: held.draft, unsent: held.unsent.filter((message) => isText(message?.content) && isText(message?.key)) };
  }
  const fresh = value.notStarted as { sessionId?: unknown; requested?: unknown } | null | undefined;
  return {
    lastOpen: textOrNull(value.lastOpen),
    previous: textOrNull(value.previous),
    notStarted: isText(fresh?.sessionId) ? { sessionId: fresh.sessionId, requested: fresh.requested === true } : null,
    work,
    away: textOrNull(value.away),
  };
}

export function createContinuityStore(storage: ContinuityStorage): ContinuityStore {
  // One chain: two changes never interleave, and a read never sees half of one.
  let tail: Promise<unknown> = Promise.resolve();
  const serial = <T>(work: () => Promise<T>): Promise<T> => {
    const next = tail.then(work, work);
    tail = next.catch(() => undefined);
    return next;
  };
  const keyOf = (owner: string) => {
    if (owner.length === 0) throw new RangeError('unfinished writing belongs to an authenticated account');
    return `${CONTINUITY_KEY_PREFIX}${owner}`;
  };
  return {
    read: (owner) => serial(async () => {
      try {
        return decode(owner, await storage.getItem(keyOf(owner)));
      } catch {
        return EMPTY_CONTINUITY;
      }
    }),
    change: (owner, next) => serial(async () => {
      try {
        const held = decode(owner, await storage.getItem(keyOf(owner)));
        const changed = next(held);
        if (changed === held) return true;
        await storage.setItem(keyOf(owner), JSON.stringify({ owner, ...changed }));
        return true;
      } catch {
        return false;
      }
    }),
  };
}

const withoutKey = <T>(record: Readonly<Record<string, T>>, key: string): Record<string, T> => {
  const rest = { ...record };
  delete rest[key];
  return rest;
};

/** A conversation with a record is open now. */
export const opened = (sessionId: string) => (held: ContinuityState): ContinuityState => ({
  ...held, lastOpen: sessionId, previous: sessionId, away: null,
  notStarted: held.notStarted?.sessionId === sessionId ? null : held.notStarted,
});

/** The new, empty conversation is open now. It has no record, so what was open before stays one tap away. */
export const openedNotStarted = (sessionId: string) => (held: ContinuityState): ContinuityState => ({
  ...held, lastOpen: sessionId, away: null,
  notStarted: held.notStarted?.sessionId === sessionId ? held.notStarted : { sessionId, requested: false },
});

/** The creation of its record is about to be asked for: from here the server may know it. */
export const startRequested = (sessionId: string) => (held: ContinuityState): ContinuityState => ({ ...held, notStarted: { sessionId, requested: true } });

export const workHeld = (sessionId: string, work: UnfinishedWork) => (held: ContinuityState): ContinuityState => ({
  ...held, work: work.draft === '' && work.unsent.length === 0 ? withoutKey(held.work, sessionId) : { ...held.work, [sessionId]: work },
});

export const leftForPermission = (sessionId: string | null) => (held: ContinuityState): ContinuityState => (held.away === sessionId ? held : { ...held, away: sessionId });

/** The conversation is deleted: nothing of it is remembered. */
export const forgotten = (sessionId: string) => (held: ContinuityState): ContinuityState => ({
  lastOpen: held.lastOpen === sessionId ? null : held.lastOpen,
  previous: held.previous === sessionId ? null : held.previous,
  notStarted: held.notStarted?.sessionId === sessionId ? null : held.notStarted,
  work: withoutKey(held.work, sessionId),
  away: held.away === sessionId ? null : held.away,
});

/** The person signed out: no written word of theirs stays here. Which conversation is which is not a word of theirs. */
export const signedOut = (held: ContinuityState): ContinuityState => ({ ...held, work: {}, away: null });
