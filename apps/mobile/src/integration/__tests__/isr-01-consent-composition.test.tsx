/**
 * ISR-01 (DEC-01) — the consent screen in the composed product, over the REAL runtime and HTTP double:
 *   - with an empty catalogue (the transition) it is never shown, and the Conversation is the screen;
 *   - with a text installed and no decision it is shown over the Conversation, before anything else, with the server's text;
 *   - «لا أوافق الآن» / "Not now" closes it at once, tells the server for that version, and the Conversation is usable;
 *   - «أوافق» / "I agree" sends the version shown with one command, and it is gone once the server says granted.
 */
import { act, fireEvent, render, type RenderResult } from '@testing-library/react-native';
import { createHash } from 'node:crypto';
import { SafeAreaProvider, type Metrics } from 'react-native-safe-area-context';

import { exchange, historyBody } from '../../conversation/__fixtures__/conversation';
import { cognitiveConsentCopy } from '../../understanding';
import { RuntimePhaseSurface } from '../composition/ProductRoot';
import { deviceProductLocale } from '../locale/device-locale';
import { harness, settle, type IntegrationHarness } from '../__fixtures__/integration';

jest.mock('expo-status-bar', () => {
  const { createElement } = jest.requireActual<typeof import('react')>('react');
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  return { StatusBar: ({ style }: { style: string }) => createElement(View, { testID: 'qandeel-test-status-bar', statusStyle: style } as object) };
});

const METRICS: Metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 44, left: 0, right: 0, bottom: 34 } };
const LANGUAGE = deviceProductLocale().language;
const COPY = cognitiveConsentCopy(LANGUAGE);
const V1 = 'COGNITIVE_ANALYSIS_V1';
// A synthetic text (the approved text's presentation is proven in understanding/__tests__): a title and one paragraph.
const AR = 'عنوان اصطناعي\n\nفقرة اصطناعية.';
const EN = 'A synthetic title\n\nA synthetic paragraph.';
const digest = (text: string) => createHash('sha256').update(text, 'utf8').digest('hex');

function consentBody(state: { installed: boolean; granted: boolean; deferred: boolean }) {
  const installed = state.installed;
  const consentState = !installed ? 'GATE_NOT_INSTALLED' : state.granted ? 'GRANTED_CURRENT' : 'NOT_GRANTED';
  return {
    consentState, grantedVersion: state.granted ? V1 : null, currentVersion: installed ? V1 : null,
    understandingActive: consentState !== 'NOT_GRANTED', knowledgeInUse: state.granted, erasureDueAt: null, erasure: null,
    askNow: installed && !state.granted && !state.deferred,
    // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 Final Corrective Round (DEC-17, 2026-12-15; a declared re-anchor): the
    // view carries whether understanding is held (0257); the strict decode refuses a view without it.
    hasUnderstanding: false,
    text: installed ? { version: V1, ar: AR, en: EN, arSha256: digest(AR), enSha256: digest(EN) } : null,
  };
}

async function world(installed: boolean): Promise<{ h: IntegrationHarness; view: RenderResult }> {
  const server = { installed, granted: false, deferred: false };
  const h = await harness({ initialSession: { userId: 'alice', accessToken: 'token-a' } });
  h.http.on('/turns', (request) => (request.method === 'GET' ? { status: 200, body: historyBody([exchange('fixture: earlier words', { key: 'fixture-earlier' })]) } : { status: 500, body: {} }));
  h.http.on('/understanding/consent', () => ({ status: 200, body: consentBody(server) }));
  h.http.on('/understanding/consent/defer', () => {
    server.deferred = true;
    return { status: 200, body: { outcome: 'DEFERRED' } };
  });
  h.http.on('/understanding/consent/grant', () => {
    server.granted = true;
    return { status: 200, body: { outcome: 'GRANTED' } };
  });
  const view = await render(
    <SafeAreaProvider initialMetrics={METRICS}>
      <RuntimePhaseSurface runtime={h.runtime} />
    </SafeAreaProvider>,
  );
  await act(async () => {
    await settle();
  });
  return { h, view };
}

async function press(view: RenderResult, testID: string): Promise<void> {
  await fireEvent.press(view.getByTestId(testID));
  await act(async () => {
    await settle();
  });
}

const consentCalls = (h: IntegrationHarness) => h.http.calls.filter((call) => call.url.includes('/understanding/consent'));

describe('ISR-01 — the consent screen in the composed product', () => {
  it('an empty catalogue: never shown; the Conversation is the screen; one read, nothing written', async () => {
    const { h, view } = await world(false);
    expect(view.getByTestId('qandeel-conversation-thread')).toBeTruthy();
    expect(view.queryByTestId('qandeel-consent-screen')).toBeNull();
    expect(consentCalls(h).map((call) => call.method)).toEqual(['GET']);
    h.dispose();
  });

  it('a text and no decision: shown over the Conversation with the served text; "Not now" closes it at once and the Conversation stays', async () => {
    const { h, view } = await world(true);
    expect(view.getByTestId('qandeel-consent-screen')).toBeTruthy();
    expect(view.getByTestId('qandeel-consent-screen-text-title').props.children).toBe((LANGUAGE === 'ar' ? AR : EN).split('\n\n')[0]);
    expect(view.getByText(COPY.accept)).toBeTruthy();
    expect(view.getByText(COPY.decline)).toBeTruthy();
    await press(view, 'qandeel-consent-screen-choice-decline');
    expect(view.queryByTestId('qandeel-consent-screen')).toBeNull();
    expect(view.getByTestId('qandeel-conversation-thread')).toBeTruthy();
    const posted = consentCalls(h).filter((call) => call.method === 'POST');
    expect(posted.map((call) => [call.url, call.body, call.authorization])).toEqual([
      ['https://api.example.test/v1/understanding/consent/defer', JSON.stringify({ version: V1 }), 'Bearer token-a'],
    ]);
    expect(consentCalls(h).every((call) => !/alice/iu.test(call.url + (call.body ?? '')))).toBe(true);
    h.dispose();
  });

  it('"I agree": the version shown, one command; gone once granted', async () => {
    const { h, view } = await world(true);
    await press(view, 'qandeel-consent-screen-choice-accept');
    expect(view.queryByTestId('qandeel-consent-screen')).toBeNull();
    const posted = consentCalls(h).filter((call) => call.method === 'POST');
    expect(posted).toHaveLength(1);
    expect(posted[0]!.url).toBe('https://api.example.test/v1/understanding/consent/grant');
    expect(JSON.parse(posted[0]!.body ?? '{}')).toEqual({ commandId: expect.stringMatching(/^[0-9a-f-]{36}$/u), version: V1 });
    h.dispose();
  });
});
