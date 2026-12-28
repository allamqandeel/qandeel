import { AsyncLocalStorage } from 'node:async_hooks';

/**
 * Protection & Memory Control (0323): the last instant before a request leaves. The database lets a request go for a short time only, and a pause, a withdrawal, a
 * deletion or a forgetting waits for that time before it commits. This is the other half: a request is written to the network inside that time or not at all.
 *
 * The transport looks at the time in the same turn of the event loop that writes the request, with the connection already open, so neither a slow connection nor a
 * busy process can carry a request past it. One that comes too late asks again with its connection open, and leaves only on a new yes. No request is read, kept or logged.
 */
export interface Departure {
  /** `performance.now()` until which the request may be written. */
  before: number;
  /** It was refused, or never got an answer in time: nothing of it was written. */
  unsent: boolean;
  readonly askAgain: () => Promise<boolean>;
}

/** How long the answer of the permission check may be used, from before it was asked (the database keeps its own, longer: leaving_time_v1). */
export const KNOWLEDGE_CHECK_FRESH_MS = 1_000;
const MAX_QUESTIONS = 3;

const departures = new AsyncLocalStorage<Departure>();

/** `since`: `performance.now()` from BEFORE the permission was asked. `askAgain` answers whether it still stands; it keeps the scope it was made in. */
export function departureOf(since: number, askAgain: () => Promise<boolean>): Departure {
  return { before: since + KNOWLEDGE_CHECK_FRESH_MS, unsent: false, askAgain: AsyncLocalStorage.bind(askAgain) };
}

export const runWithDeparture = <T>(departure: Departure, work: () => T): T => departures.run(departure, work);

export const currentDeparture = (): Departure | undefined => departures.getStore();

const refusal = (): Error => Object.assign(new Error('REQUEST_MAY_NOT_LEAVE'), { name: 'AbortError' });

/** Is there time to write it, asking again when there is not? No waiting at all while there is. */
async function askInTime(departure: Departure): Promise<boolean> {
  for (let asked = 0; asked < MAX_QUESTIONS; asked += 1) {
    const since = performance.now();
    if (!await departure.askAgain().catch(() => false)) return false;
    departure.before = since + KNOWLEDGE_CHECK_FRESH_MS;
    if (performance.now() <= departure.before) return true;
  }
  return false;
}

/** Writes the request (`write`) in the turn in which its time was looked at, or calls `refuse` and writes nothing. */
export async function leaveInTime(departure: Departure, write: () => void, refuse: (reason: Error) => void): Promise<void> {
  if (performance.now() <= departure.before || await askInTime(departure)) return write();
  departure.unsent = true;
  refuse(refusal());
}

type Handler = Record<string | symbol, unknown>;
type Dispatch = (options: unknown, handler: Handler) => boolean;
const DISPATCHER = Symbol.for('undici.globalDispatcher.1');

/**
 * Node's own fetch and its connections. Its dispatcher names the instant itself: it calls `onConnect` with the connection open, in the turn that then writes the
 * request, and a request aborted there is never written. Without that hook nothing could be held to its time, so nothing is sent.
 */
export const providerFetch: typeof fetch = async (input, init) => {
  const departure = currentDeparture();
  if (!departure) return fetch(input, init);
  for (;;) {
    let late = false;
    const dispatch: Dispatch = (options, handler) => {
      const process = (globalThis as unknown as Record<symbol, { dispatch: Dispatch } | undefined>)[DISPATCHER];
      if (!process || typeof handler.onConnect !== 'function') throw new Error('PROVIDER_DISPATCHER_UNAVAILABLE');
      return process.dispatch(options, new Proxy(handler, {
        get(target, key) {
          const value: unknown = Reflect.get(target, key, target);
          if (typeof value !== 'function') return value;
          return (...args: unknown[]): unknown => {
            if (key === 'onConnect' && performance.now() > departure.before) {
              late = true;
              return (args[0] as (reason: Error) => void)(refusal());
            }
            return (value as (...a: unknown[]) => unknown).apply(target, args);
          };
        },
      }));
    };
    try {
      return await fetch(input, { ...init, dispatcher: { dispatch } } as unknown as RequestInit);
    } catch (error) {
      // Only what was never written is sent again, over the connection that is open by now.
      if (!late) throw error;
      if (init?.signal?.aborted || !await askInTime(departure)) { departure.unsent = true; throw refusal(); }
    }
  }
};
