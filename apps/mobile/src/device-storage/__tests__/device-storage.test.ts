/** R3 WP3 (`QAN-BL-MOB-01`): a store whose native database was closed under it reopens; a lost write is never silent. */
import { deviceStorageHealth, openDeviceStorage } from '..';

const mockValues = new Map<string, string>();
const mockHandles: { dead: boolean }[] = [];
let mockBroken = false;

jest.mock('expo-sqlite/kv-store', () => ({
  SQLiteStorage: class {
    dead = false;
    constructor() { mockHandles.push(this); }
    check() { if (this.dead || mockBroken) throw new Error('java.lang.NullPointerException'); }
    async getItemAsync(key: string) { this.check(); return mockValues.get(key) ?? null; }
    async setItemAsync(key: string, value: string) { this.check(); mockValues.set(key, value); }
    async removeItemAsync(key: string) { this.check(); return mockValues.delete(key); }
    getItemSync(key: string) { this.check(); return mockValues.get(key) ?? null; }
    setItemSync(key: string, value: string) { this.check(); mockValues.set(key, value); }
  },
}));

const closeAll = () => { for (const handle of mockHandles) handle.dead = true; };

beforeEach(() => { mockValues.clear(); mockHandles.length = 0; mockBroken = false; });

test('nothing is opened until the first operation', () => {
  openDeviceStorage('a.db');
  expect(mockHandles).toHaveLength(0);
});

test('after the native databases are closed, every operation reopens the store and answers', async () => {
  const lostBefore = deviceStorageHealth.lostWrites();
  for (const operation of ['getAsync', 'setAsync', 'removeAsync', 'getSync', 'setSync'] as const) {
    const store = openDeviceStorage('a.db');
    store.setItemSync('k', 'v');
    closeAll();
    if (operation === 'getAsync') expect(await store.getItemAsync('k')).toBe('v');
    if (operation === 'setAsync') { await store.setItemAsync('k', 'w'); expect(mockValues.get('k')).toBe('w'); }
    if (operation === 'removeAsync') { await store.removeItemAsync('k'); expect(mockValues.has('k')).toBe(false); }
    if (operation === 'getSync') expect(store.getItemSync('k')).toBe('v');
    if (operation === 'setSync') { store.setItemSync('k', 'w'); expect(mockValues.get('k')).toBe('w'); }
  }
  expect(deviceStorageHealth.lostWrites()).toBe(lostBefore);
});

test('operations that fail together reopen the store once', async () => {
  const store = openDeviceStorage('a.db');
  store.setItemSync('k', 'v');
  closeAll();
  await Promise.all([store.getItemAsync('k'), store.setItemAsync('l', '1'), store.getItemAsync('k')]);
  expect(mockHandles).toHaveLength(2);
});

test('a write that cannot be kept is thrown and counted; a failed read is thrown and not counted as a loss', async () => {
  const seen = jest.fn();
  const stop = deviceStorageHealth.subscribe(seen);
  const store = openDeviceStorage('a.db');
  const before = deviceStorageHealth.lostWrites();
  mockBroken = true;
  await expect(store.setItemAsync('k', 'v')).rejects.toThrow();
  expect(() => store.setItemSync('k', 'v')).toThrow();
  await expect(store.getItemAsync('k')).rejects.toThrow();
  expect(deviceStorageHealth.lostWrites()).toBe(before + 2);
  expect(seen).toHaveBeenCalledTimes(2);
  // The store recovers as soon as the phone answers again.
  mockBroken = false;
  await store.setItemAsync('k', 'v');
  expect(await store.getItemAsync('k')).toBe('v');
  stop();
});
