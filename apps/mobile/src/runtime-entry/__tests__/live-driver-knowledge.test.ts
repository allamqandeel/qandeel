/**
 * CROSS-TOPIC-KNOWLEDGE-LINKS-01 CP-2 — the live driver's temporal v2 delivery (amendment C-2.5; record §7 item 11,
 * §11.1 `onKnowledgeAdvanced`): the SAME one snapshot request per cycle, now v2; the knowledge revision delivered only
 * after a caught-up cycle and only when it advanced; never a request of its own; a server without v2 read through v1.
 */
import { createForegroundLiveDriver, type LiveDriverCredential } from '../live/foreground-live-driver';
import { TemporalApiClient } from '../../temporal';
import { createManualForegroundSignal } from '../lifecycle/foreground-signal';
import { createMobileRuntimeEntry } from '../mobile-runtime-entry';
import { SESSION_A, TEST_CONFIG, authPortDouble, committedEvent, httpDouble, serveHappyPath, settle, snapshot, timerDouble, type HttpDouble } from '../__fixtures__/runtime-entry';

const ALICE = { userId: 'alice', accessToken: 'token-alice-1' };

async function harness(options: { readonly knowledge?: boolean; readonly liveHead?: number } = {}) {
  const http = httpDouble();
  const liveHead = options.liveHead ?? 4;
  serveHappyPath(http, { snapshot: snapshot({ liveHead, liveFocusAtSp: liveHead }) });
  const built = createMobileRuntimeEntry({ config: TEST_CONFIG, authPort: authPortDouble(ALICE), foreground: createManualForegroundSignal('ACTIVE'), httpFetch: http.fetch });
  if (!built.ok) throw new Error('the test config must build');
  await built.runtime.start();
  const result = await built.runtime.bootstrap();
  if (result.kind !== 'READY') throw new Error(`bootstrap failed: ${JSON.stringify(result)}`);
  const timers = timerDouble();
  const credential: LiveDriverCredential = { accessToken: 'token-alice-1', authGeneration: 1 };
  const driver = createForegroundLiveDriver({
    bundle: result.bundle,
    credential: () => credential,
    createTemporalClient: (accessToken) => new TemporalApiClient({ baseUrl: TEST_CONFIG.apiBaseUrl, accessToken, fetch: http.fetch }),
    foreground: createManualForegroundSignal('ACTIVE'),
    isCurrent: () => true,
    setTimer: timers.setTimer,
    clearTimer: timers.clearTimer,
    knowledge: options.knowledge,
  });
  return { http, bundle: result.bundle, driver };
}

const v2Calls = (http: HttpDouble) => http.calls.filter((call) => call.url.endsWith('/temporal/v2'));
const v1Calls = (http: HttpDouble) => http.calls.filter((call) => call.url.endsWith('/temporal'));
const cycle = async (driver: { requestImmediateCatchUp(): void }) => { driver.requestImmediateCatchUp(); await settle(); };

describe('the temporal v2 delivery', () => {
  it('reads the v2 snapshot as THE one snapshot of a cycle and delivers the revision once, and again only when it advanced', async () => {
    const { http, driver } = await harness({ knowledge: true });
    const before = { v1: v1Calls(http).length };
    const heard: (number | null)[] = [];
    driver.onKnowledgeAdvanced(() => heard.push(driver.knowledgeRevision()));
    expect(driver.knowledgeRevision()).toBeNull();
    http.setWorldVersion(5);
    driver.start();
    await settle();
    expect(v2Calls(http)).toHaveLength(1);
    expect(v1Calls(http)).toHaveLength(before.v1);
    expect(heard).toEqual([5]);

    // A quiet cycle at the same revision - a reply that only RECEIVED a Reading writes no clock (D-CTKL-11): nothing.
    await cycle(driver);
    expect(v2Calls(http)).toHaveLength(2);
    expect(heard).toEqual([5]);
    // A development advances the revision: delivered once.
    http.setWorldVersion(6);
    await cycle(driver);
    expect(heard).toEqual([5, 6]);
    expect(driver.knowledgeRevision()).toBe(6);
    // Never backwards.
    http.setWorldVersion(4);
    await cycle(driver);
    expect(heard).toEqual([5, 6]);
    driver.dispose();
  });

  it('delivers only after the cycle applied its deliveries, so a reader re-reads at the Live Head it reached', async () => {
    const { http, bundle, driver } = await harness({ knowledge: true, liveHead: 4 });
    http.on('/temporal', () => ({ status: 200, body: snapshot({ liveHead: 6, liveFocusAtSp: 4 }) }));
    http.on('/temporal/events', () => ({ status: 200, body: { sessionId: SESSION_A, events: [committedEvent(5, 6)] } }));
    http.setWorldVersion(9);
    const seenAt: (number | null)[] = [];
    driver.onKnowledgeAdvanced(() => seenAt.push(bundle.store.getState().live.LH));
    driver.start();
    await settle();
    expect(seenAt).toEqual([6]);
    driver.dispose();
  });

  it('a failed cycle delivers nothing; the next successful one does', async () => {
    const { http, driver } = await harness({ knowledge: true });
    let failing = true;
    http.on('/temporal/v2', () => (failing ? { status: 503, body: {} } : { status: 200, body: { ...snapshot({ liveHead: 4, liveFocusAtSp: 4 }), worldVersion: 2 } }));
    const heard = jest.fn();
    driver.onKnowledgeAdvanced(heard);
    driver.start();
    await settle();
    expect(heard).not.toHaveBeenCalled();
    expect(driver.getStatus().consecutiveFailures).toBe(1);
    failing = false;
    await cycle(driver);
    expect(heard).toHaveBeenCalledTimes(1);
    expect(driver.knowledgeRevision()).toBe(2);
    driver.dispose();
  });

  it('a server without the v2 route (404) is read through v1 for good, and no revision is ever invented', async () => {
    const { http, driver } = await harness({ knowledge: true });
    http.on('/temporal/v2', () => ({ status: 404, body: { code: 'NO_ROUTE' } }));
    const heard = jest.fn();
    driver.onKnowledgeAdvanced(heard);
    const v1Before = v1Calls(http).length;
    driver.start();
    await settle();
    await cycle(driver);
    expect(v2Calls(http)).toHaveLength(1);
    expect(v1Calls(http).length - v1Before).toBe(2);
    expect(driver.getStatus().consecutiveFailures).toBe(0);
    expect(driver.knowledgeRevision()).toBeNull();
    expect(heard).not.toHaveBeenCalled();
    driver.dispose();
  });

  it('off (the default), the driver reads v1 exactly as before and knows no revision', async () => {
    const { http, driver } = await harness();
    driver.start();
    await settle();
    expect(v2Calls(http)).toHaveLength(0);
    expect(driver.knowledgeRevision()).toBeNull();
    driver.dispose();
  });

  it('a disposed driver tells no one; an unsubscribed reader is not told', async () => {
    const { http, driver } = await harness({ knowledge: true });
    const kept = jest.fn();
    const left = jest.fn();
    driver.onKnowledgeAdvanced(kept);
    driver.onKnowledgeAdvanced(left)();
    http.setWorldVersion(1);
    driver.start();
    await settle();
    expect(kept).toHaveBeenCalledTimes(1);
    expect(left).not.toHaveBeenCalled();
    driver.dispose();
    const late = jest.fn();
    driver.onKnowledgeAdvanced(late);
    http.setWorldVersion(2);
    await cycle(driver);
    expect(late).not.toHaveBeenCalled();
    expect(kept).toHaveBeenCalledTimes(1);
  });
});
