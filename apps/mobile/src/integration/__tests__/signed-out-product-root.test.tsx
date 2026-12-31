/**
 * T-14 §16.B — which surface the Product root shows for which runtime phase.
 *
 * ONE phase changes meaning: `SIGNED_OUT` stops being an engineering status line and becomes the
 * Product entry the reader actually needs. Every other phase is asserted to be exactly what it was,
 * because a task that quietly converted a technical failure into invented Product reassurance would
 * be doing the thing this contract exists to prevent.
 *
 * The handover is proven end to end through the REAL integration runtime over T-12P's own injection
 * points: a reader types a credential into the real gateway, and the existing phase machinery — not
 * the gateway — carries them to a composed world. Nothing here navigates, and nothing here creates a
 * Session.
 */
import { act, fireEvent, render, type RenderResult } from '@testing-library/react-native';
import { SafeAreaProvider, type Metrics } from 'react-native-safe-area-context';

import { RESPONSIVE_SURFACE_TEST_ID, composeAnalysis } from '../../responsive/__fixtures__/composition';
import type { ProductRecoveryStorage } from '../../recovery';
import {
  PRODUCT_SIGN_IN_GATEWAY_TEST_ID,
  SIGN_IN_EMAIL_TEST_ID,
  SIGN_IN_PASSWORD_TEST_ID,
  SIGN_IN_SUBMIT_TEST_ID,
  productSignInCopy,
} from '../auth-gateway';
import { deviceProductLocale } from '../locale/device-locale';
import { startCopy } from '../start/start-copy';
import { PRODUCT_ROOT_TEST_ID, ProductRoot, RUNTIME_STATE_TEST_ID, RuntimePhaseSurface } from '../composition/ProductRoot';
import type { IntegrationPhase, IntegrationRuntime } from '../runtime/integration-runtime';
import { createIntegrationRuntime } from '../runtime/integration-runtime';
import { TEST_CONFIG, authPortDouble, harness, settle } from '../__fixtures__/integration';
import { createManualForegroundSignal } from '../../runtime-entry';

/**
 * The device metrics the native side supplies at launch.
 *
 * `initialWindowMetrics` is a NATIVE measurement, and under `jest-expo` there is no native side to
 * take it from — it is `null`, so a `SafeAreaProvider` given it renders nothing until an inset event
 * that will never arrive. Both reader-facing surfaces sit inside that provider, so a test must
 * supply what the device supplies. It is done by nesting: a provider inherits its parent's insets
 * when it has none of its own, so the PRODUCTION mapping below is rendered exactly as written, with
 * only the missing platform fact stood in for.
 */
const METRICS: Metrics = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 44, left: 0, right: 0, bottom: 34 },
};

/** The production phase surface, with the device fact `jest-expo` cannot provide. */
function mountPhaseSurface(runtime: IntegrationRuntime): Promise<RenderResult> {
  return render(
    <SafeAreaProvider initialMetrics={METRICS}>
      <RuntimePhaseSurface runtime={runtime} />
    </SafeAreaProvider>,
  );
}

/** A recovery storage that records every key it is asked for. Nothing may read it while signed out. */
function recordingRecoveryStorage(reads: string[]): ProductRecoveryStorage {
  return {
    getItem: async (key) => {
      reads.push(key);
      return null;
    },
    setItem: async () => undefined,
    removeItem: async () => undefined,
  };
}

describe('T14-B1, T14-B2 — SIGNED_OUT is the Product entry, and no longer an engineering status line', () => {
  it('the signed-out root renders the sign-in gateway', async () => {
    const h = await harness({ initialSession: null });
    expect(h.phase().kind).toBe('SIGNED_OUT');
    const view = await mountPhaseSurface(h.runtime);
    await act(async () => {
      await settle();
    });
    expect(view.getByTestId(PRODUCT_SIGN_IN_GATEWAY_TEST_ID)).toBeTruthy();
    await view.unmount();
    h.dispose();
  });

  it('and the technical surface it replaced is nowhere in that tree', async () => {
    const h = await harness({ initialSession: null });
    const view = await mountPhaseSurface(h.runtime);
    await act(async () => {
      await settle();
    });
    expect(view.queryByTestId(RUNTIME_STATE_TEST_ID)).toBeNull();
    expect(JSON.stringify(view.toJSON())).not.toContain('runtime: SIGNED_OUT');
    await view.unmount();
    h.dispose();
  });
});

// W2-01 RE-ANCHOR. T-14 kept `AUTH_ERROR` technical because no Product decision for it existed. W2-01 is
// that decision ("Unknown ≠ Signed Out", E2E-A-12): the phase now renders the approved
// unable-to-verify-session state. The expired fact is "AUTH_ERROR is technical"; the permanent claim —
// no technical failure is dressed as a SIGN-IN or a WORLD — is kept, and asserted for it below.
describe('W2-01 — AUTH_ERROR is the approved unable-to-verify-session state: neither a sign-in nor a world', () => {
  it('renders the Product recovery state with its one retry, and no technical line, no gateway and no world', async () => {
    const h = await harness({ initialSession: null });
    const view = await render(
      <SafeAreaProvider initialMetrics={METRICS}>
        <PhaseUnderTest phase={{ kind: 'AUTH_ERROR' }} runtime={h.runtime} />
      </SafeAreaProvider>,
    );
    await act(async () => {
      await settle();
    });
    expect(view.getByTestId('andeel-session-unverified')).toBeTruthy();
    expect(view.getByTestId('andeel-session-unverified-retry')).toBeTruthy();
    expect(view.queryByTestId(RUNTIME_STATE_TEST_ID)).toBeNull();
    expect(view.queryByTestId(PRODUCT_SIGN_IN_GATEWAY_TEST_ID)).toBeNull();
    expect(view.queryByTestId('andeel-world-depth')).toBeNull();
    await view.unmount();
    h.dispose();
  });
});

describe('T14-B3…T14-B7, R3 WP3 MOB-07 — before a conversation is open: plain words, no world, and never a sign-in', () => {
  const STARTING: readonly IntegrationPhase[] = [{ kind: 'RESTORING' }, { kind: 'RECOVERING' }, { kind: 'BOOTSTRAPPING' }];
  const FAILED: readonly (readonly [IntegrationPhase, 'offline' | 'gone' | 'failed'])[] = [
    [{ kind: 'BOOTSTRAP_FAILED', failure: { kind: 'SNAPSHOT', reason: 'NETWORK', detail: 'd' } }, 'offline'],
    [{ kind: 'BOOTSTRAP_FAILED', failure: { kind: 'SESSION_ACQUISITION', outcome: { kind: 'OUTCOME_UNKNOWN', reason: 'NETWORK', detail: 'd' } } }, 'offline'],
    [{ kind: 'BOOTSTRAP_FAILED', failure: { kind: 'SNAPSHOT', reason: 'GONE', detail: 'd' } }, 'gone'],
    [{ kind: 'BOOTSTRAP_FAILED', failure: { kind: 'SNAPSHOT', reason: 'FAILED', detail: 'd' } }, 'failed'],
    [{ kind: 'BOOTSTRAP_FAILED', failure: { kind: 'NOT_AUTHENTICATED' } }, 'failed'],
  ];
  const quiet = (view: Awaited<ReturnType<typeof render>>, phase: IntegrationPhase) => {
    const tree = JSON.stringify(view.toJSON());
    expect(tree).not.toContain(phase.kind);
    expect(tree).not.toContain('runtime:');
    expect(view.queryByTestId(PRODUCT_SIGN_IN_GATEWAY_TEST_ID)).toBeNull();
    expect(view.queryByTestId('andeel-world-depth')).toBeNull();
  };

  it.each(STARTING)('$kind: nothing at first, then one quiet line when it lasts', async (phase) => {
    const h = await harness({ initialSession: null });
    const view = await render(<PhaseUnderTest phase={phase} runtime={h.runtime} />);
    expect(view.queryByTestId('andeel-starting-message')).toBeNull();
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 800)); });
    expect(view.getByTestId('andeel-starting-message')).toBeTruthy();
    quiet(view, phase);
    await view.unmount();
    h.dispose();
  });

  it.each(FAILED)('a conversation that could not be opened says why, with a way on (%#)', async (phase, reason) => {
    const h = await harness({ initialSession: null });
    const asked: string[] = [];
    const view = await render(<PhaseUnderTest phase={phase} runtime={{ ...h.runtime, recoverStart: async (how) => { asked.push(how); } }} />);
    await act(async () => { await settle(); });
    const copy = startCopy(deviceProductLocale().language);
    expect(JSON.stringify(view.toJSON())).toContain(copy[reason]);
    quiet(view, phase);
    // A conversation that is gone is not tried again; a new one is always there.
    if (reason === 'gone') expect(view.queryByTestId('andeel-start-retry')).toBeNull();
    else await act(async () => { fireEvent.press(view.getByTestId('andeel-start-retry')); await settle(); });
    await act(async () => { fireEvent.press(view.getByTestId('andeel-start-new')); await settle(); });
    expect(asked).toEqual(reason === 'gone' ? ['NEW'] : ['RETRY', 'NEW']);
    await view.unmount();
    h.dispose();
  });
});

// W1A-01 RE-ANCHOR. T14-B8 asserted that READY renders the Living Analysis Map directly. That was a
// delivery fact about a world that had only one depth, and it expired exactly when the Product Owner
// approved the W1A-01 landing: after sign-in the reader lands in the Conversation of the same Session,
// and the Living Analysis Map — unchanged — is its Analysis depth, one act away. The permanent claim is
// kept and asserted more strongly: READY composes the WORLD (never the gateway, never a technical
// state), and the unchanged Map is reached inside that same composition over the same runtime.
describe('T14-B8 — READY composes the world, and the unchanged Living Analysis Map is its Analysis depth', () => {
  it('an authenticated, bootstrapped runtime renders the world and not the gateway', async () => {
    const h = await harness();
    expect(h.phase().kind).toBe('READY');
    const view = await mountPhaseSurface(h.runtime);
    await act(async () => {
      await settle();
    });
    expect(view.getByTestId('andeel-world-depth')).toBeTruthy();
    expect(view.getByTestId('andeel-conversation')).toBeTruthy();
    await act(async () => {
      await fireEvent.press(view.getByTestId('andeel-depth-to-analysis'));
      await settle();
    });
    await composeAnalysis(view);
    expect(view.getByTestId(RESPONSIVE_SURFACE_TEST_ID)).toBeTruthy();
    expect(view.queryByTestId(PRODUCT_SIGN_IN_GATEWAY_TEST_ID)).toBeNull();
    expect(view.queryByTestId(RUNTIME_STATE_TEST_ID)).toBeNull();
    await view.unmount();
    h.dispose();
  });
});

describe('T14-B9 — a successful sign-in hands control to the existing runtime, and the gateway does nothing else', () => {
  it('the reader submits once, and the existing phase machinery carries them to a composed world', async () => {
    const reads: string[] = [];
    const h = await harness({ initialSession: null, recoveryStorage: recordingRecoveryStorage(reads) });
    expect(h.phase().kind).toBe('SIGNED_OUT');
    // T14-B12: nothing has read this identity's Product recovery, because there is no identity yet.
    expect(reads).toEqual([]);
    expect(h.http.calls).toHaveLength(0);

    const view = await mountPhaseSurface(h.runtime);
    await act(async () => {
      await settle();
    });
    expect(view.getByTestId(PRODUCT_SIGN_IN_GATEWAY_TEST_ID)).toBeTruthy();

    await fireEvent.changeText(view.getByTestId(SIGN_IN_EMAIL_TEST_ID), '  reader@example.test  ');
    await fireEvent.changeText(view.getByTestId(SIGN_IN_PASSWORD_TEST_ID), 'correct horse');
    await act(async () => {
      await fireEvent.press(view.getByTestId(SIGN_IN_SUBMIT_TEST_ID));
      await settle();
    });

    // The runtime owns everything after the credential was accepted: recovery, the Session, the store.
    expect(h.phase().kind).toBe('READY');
    expect(view.queryByTestId(PRODUCT_SIGN_IN_GATEWAY_TEST_ID)).toBeNull();
    // W1A-01: the composed world lands in the Conversation of the Session the bootstrap acquired.
    expect(view.getByTestId('andeel-world-depth')).toBeTruthy();
    expect(view.getByTestId('andeel-conversation')).toBeTruthy();

    // R3 WP3: a new opening is an empty conversation on this phone: nothing was created, by the gateway or by anyone.
    expect(h.http.creates()).toHaveLength(0);
    // The recovery read happened only AFTER authentication, under the authenticated identity, and it
    // is the trimmed email the gateway submitted that the identity was derived from.
    expect(reads.length).toBeGreaterThan(0);
    expect(reads.every((key) => key.includes('user-for-reader@example.test'))).toBe(true);
    await view.unmount();
    h.dispose();
  });
});

describe('T14-B10, T14-B11 — no route, and no second runtime', () => {
  it('the router root is still exactly the one Product route', async () => {
    // The route output is still the integrated root and nothing else; T-14 adds no auth stack.
    const view = await render(<ProductRoot />);
    expect(view.getByTestId(PRODUCT_ROOT_TEST_ID)).toBeTruthy();
    await view.unmount();
  });

  it('one mount is one runtime: the surface consumes the runtime it is given and builds none', async () => {
    const auth = authPortDouble(null);
    const foreground = createManualForegroundSignal('INACTIVE');
    const built = createIntegrationRuntime({ config: TEST_CONFIG, authPort: auth, foreground });
    expect(built.ok).toBe(true);
    if (!built.ok) return;
    await built.runtime.start();
    await settle();
    expect(built.runtime.getPhase().kind).toBe('SIGNED_OUT');

    const view = await mountPhaseSurface(built.runtime);
    await act(async () => {
      await settle();
    });
    // The gateway reached the SAME authority the runtime exposes. A second client, a second authority
    // or a second runtime would show up here as a second listener answering a different object.
    expect(view.getByTestId(PRODUCT_SIGN_IN_GATEWAY_TEST_ID)).toBeTruthy();
    expect(auth.listenerCount()).toBe(1);
    await view.unmount();
    built.runtime.dispose();
  });
});

/**
 * Renders one exact phase through the PRODUCTION mapping, without driving a real runtime into it.
 *
 * `RECOVERING` and `BOOTSTRAPPING` are transient by construction — the runtime passes through them
 * inside one awaited chain — so holding one open would mean a second, fake bootstrap owner. What is
 * under test is the mapping, and the mapping is the real one: only `getPhase` is substituted, on a
 * runtime the harness genuinely built.
 */
function PhaseUnderTest({ phase, runtime }: { readonly phase: IntegrationPhase; readonly runtime: IntegrationRuntime }) {
  return (
    <SafeAreaProvider initialMetrics={METRICS}>
      <RuntimePhaseSurface runtime={{ ...runtime, getPhase: () => phase, subscribe: () => () => undefined }} />
    </SafeAreaProvider>
  );
}
