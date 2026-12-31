/**
 * R3 WP3 (`QAN-BL-MOB-01`) — the one way the app opens a device store.
 *
 * Android can close the app's native databases while the JavaScript that holds them lives on (BACK, then a relaunch in the
 * same process): every later call on the old handle then fails, for as long as the process lives. So no store keeps a
 * handle of its own. Each operation here runs on the current handle and, when it fails, once more on a newly opened one;
 * `get`, `set` and `remove` are idempotent, so the second run is never a second effect.
 *
 * A write that fails twice is thrown to its caller AND counted in `deviceStorageHealth`, so the app can tell the reader
 * that this phone is not keeping what they do. Neither the key nor the value is ever named there or logged.
 *
 * Each store still names its OWN database file and exposes only the operations it needs.
 */
import { SQLiteStorage } from 'expo-sqlite/kv-store';

export interface DeviceStorage {
  getItemAsync(key: string): Promise<string | null>;
  setItemAsync(key: string, value: string): Promise<void>;
  removeItemAsync(key: string): Promise<void>;
  getItemSync(key: string): string | null;
  setItemSync(key: string, value: string): void;
}

export interface DeviceStorageHealth {
  /** How many writes were lost since the app started. */
  lostWrites(): number;
  subscribe(listener: () => void): () => void;
}

let lost = 0;
const listeners = new Set<() => void>();

export const deviceStorageHealth: DeviceStorageHealth = {
  lostWrites: () => lost,
  subscribe(listener) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
};

function writeLost(): void {
  lost += 1;
  for (const listener of Array.from(listeners)) listener();
}

/** Opened on first use, so building a runtime opens nothing until something is read or written. */
export function openDeviceStorage(databaseName: string): DeviceStorage {
  let current: SQLiteStorage | null = null;
  const handle = () => (current ??= new SQLiteStorage(databaseName));
  /** Only the handle that failed is dropped: another operation may already have reopened the store. */
  const drop = (failed: SQLiteStorage) => {
    if (current === failed) current = null;
  };

  async function run<T>(operation: (store: SQLiteStorage) => Promise<T>): Promise<T> {
    const first = handle();
    try {
      return await operation(first);
    } catch {
      drop(first);
    }
    const second = handle();
    try {
      return await operation(second);
    } catch (cause) {
      drop(second);
      throw cause;
    }
  }

  function runSync<T>(operation: (store: SQLiteStorage) => T): T {
    const first = handle();
    try {
      return operation(first);
    } catch {
      drop(first);
    }
    const second = handle();
    try {
      return operation(second);
    } catch (cause) {
      drop(second);
      throw cause;
    }
  }

  async function write(operation: (store: SQLiteStorage) => Promise<unknown>): Promise<void> {
    try {
      await run(operation);
    } catch (cause) {
      writeLost();
      throw cause;
    }
  }

  return {
    getItemAsync: (key) => run((store) => store.getItemAsync(key)),
    setItemAsync: (key, value) => write((store) => store.setItemAsync(key, value)),
    removeItemAsync: (key) => write((store) => store.removeItemAsync(key)),
    getItemSync: (key) => runSync((store) => store.getItemSync(key)),
    setItemSync(key, value) {
      try {
        runSync((store) => store.setItemSync(key, value));
      } catch (cause) {
        writeLost();
        throw cause;
      }
    },
  };
}
