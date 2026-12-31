/**
 * W1A-01 — the visual-proof world runs the production route end to end, before any device does.
 *
 * The cloud proof costs a Release build and an emulator; a proof world that could not bootstrap, or
 * whose script did not produce the states the flow captures, would cost that and prove nothing. This
 * drives the SAME production `RuntimePhaseSurface` over the SAME runtime and script the proof build
 * uses, through every state the Maestro flow photographs, in both languages.
 */
import { act, fireEvent, render, type RenderResult } from '@testing-library/react-native';
import { SafeAreaProvider, type Metrics } from 'react-native-safe-area-context';

import { createEphemeralProductRecoveryStorage } from '../../recovery';
import { createManualForegroundSignal } from '../../runtime-entry';
import { RuntimePhaseSurface } from '../composition/ProductRoot';
import { createIntegrationRuntime } from '../runtime/integration-runtime';
import { createW1AProofWorld } from '../__validation__/w1a-proof-world';
import { settle } from '../__fixtures__/integration';
import { resize } from '../../responsive/__fixtures__/composition';
import type { ChromeLanguage } from '../../orientation-chrome';
import { createInertVoiceNoteDevice } from '../../voice-note';

const METRICS: Metrics = { frame: { x: 0, y: 0, width: 412, height: 915 }, insets: { top: 24, left: 0, right: 0, bottom: 24 } };

async function step(view: RenderResult, testID: string): Promise<void> {
  await fireEvent.press(view.getByTestId(testID));
  await act(async () => {
    await settle();
  });
}

it.each(['en', 'ar'] as const)('%s: the proof world walks through every captured state on the production surface', async (language: ChromeLanguage) => {
  const world = createW1AProofWorld(language, { firstSendMs: 0, retryMs: 0 });
  const built = createIntegrationRuntime({
    // S8B-03: an in-memory Voice Note device: no microphone, no player, no SQLite.
    voiceNoteDevice: createInertVoiceNoteDevice(),
    config: world.config,
    authPort: world.auth,
    httpFetch: world.fetch,
    foreground: createManualForegroundSignal('INACTIVE'),
    continuity: world.continuity, recoveryStorage: createEphemeralProductRecoveryStorage(),
  });
  if (!built.ok) throw new Error(built.phase.detail);
  const runtime = built.runtime;
  await runtime.start();
  await settle();
  expect(runtime.getPhase().kind).toBe('READY');

  const view = await render(
    <SafeAreaProvider initialMetrics={METRICS}>
      <RuntimePhaseSurface runtime={runtime} />
    </SafeAreaProvider>,
  );
  await act(async () => {
    await settle();
  });

  // 01 — the conversation-so-far, including the committed turn whose reply failed.
  expect(view.getByTestId('andeel-conversation-thread')).toBeTruthy();
  expect(view.queryAllByTestId(/^andeel-utterance-/u)).toHaveLength(3);
  expect(view.queryAllByTestId(/^andeel-reply-failed-/u)).toHaveLength(1);

  // 02–04 — send-ready, then answered.
  await fireEvent.changeText(view.getByTestId('andeel-conversation-input'), 'fixture: first words');
  expect(view.getByTestId('andeel-conversation-send')).toBeTruthy();
  await step(view, 'andeel-conversation-send');
  expect(view.queryAllByTestId(/^andeel-utterance-/u)).toHaveLength(4);
  expect(view.queryByTestId('andeel-conversation-awaiting')).toBeNull();

  // 05–06 — the scripted 503 is unconfirmed; Try again resolves it to ONE new exchange.
  await fireEvent.changeText(view.getByTestId('andeel-conversation-input'), 'fixture: second words');
  await step(view, 'andeel-conversation-send');
  expect(view.getByTestId('andeel-conversation-send-retry')).toBeTruthy();
  await step(view, 'andeel-conversation-send-retry');
  expect(view.queryByTestId('andeel-conversation-send-retry')).toBeNull();
  expect(view.queryAllByTestId(/^andeel-utterance-/u)).toHaveLength(5);

  // 07–09 — Analysis and back, on the same runtime.
  const session = runtime.getPhase();
  await step(view, 'andeel-depth-to-analysis');
  await resize(view, 412, 915, { insetTop: 104, insetBottom: 24 });
  expect(view.getByTestId('andeel-depth-to-conversation')).toBeTruthy();
  // COSMOS-INT-01 (D-2): the Analysis world is the COSMOS stage.
  expect(view.getByTestId('andeel-cosmos-world')).toBeTruthy();
  await step(view, 'andeel-depth-to-conversation');
  // The returning Conversation's first layout, as the platform reports it (until it is drawn it takes no touch).
  await act(async () => {
    fireEvent(view.getByTestId('andeel-depth-conversation', { includeHiddenElements: true }), 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 412, height: 915 } } });
    await settle();
  });
  expect(view.getByTestId('andeel-conversation-thread')).toBeTruthy();
  expect(runtime.getPhase()).toBe(session);

  view.unmount();
  runtime.dispose();
});
