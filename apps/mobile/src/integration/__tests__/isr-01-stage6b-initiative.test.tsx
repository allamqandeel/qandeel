/**
 * ISR-01 Stage 6B — ANDEEL begins, in the composed product, over the REAL runtime and HTTP double:
 *   - whether it may is asked once, after the consent and never before it; each answer is one recorded choice;
 *   - its message stands at its own time among the exchanges, and alone where there is none;
 *   - an Activity item of it opens its own conversation.
 */
import { act, fireEvent, render, type RenderResult } from '@testing-library/react-native';
import { SafeAreaProvider, type Metrics } from 'react-native-safe-area-context';

import { PREFERENCES } from '../../activity/__fixtures__/activity';
import { PROACTIVE_QUESTION_COPY } from '../../activity';
import { exchange, historyBody } from '../../conversation/__fixtures__/conversation';
import type { ConversationExchangeView } from '../../runtime-entry';
import { createInertPushPlatformPort, type NotificationTap } from '../../push';
import { RuntimePhaseSurface } from '../composition/ProductRoot';
import { deviceProductLocale } from '../locale/device-locale';
import { harness, settle, type IntegrationHarness } from '../__fixtures__/integration';

jest.mock('expo-status-bar', () => {
  const { createElement } = jest.requireActual<typeof import('react')>('react');
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  return { StatusBar: ({ style }: { style: string }) => createElement(View, { testID: 'andeel-test-status-bar', statusStyle: style } as object) };
});

const METRICS: Metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 44, left: 0, right: 0, bottom: 34 } };
const COPY = PROACTIVE_QUESTION_COPY[deviceProductLocale().language];
const ITEM = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1';
const OTHER = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb2';
const OPENING = { turnId: 'cccccccc-cccc-4ccc-8ccc-ccccccccccc3', content: 'fixture: ANDEEL began', createdAt: '2030-01-01T00:00:00.000Z' };
const QUESTION = 'andeel-proactive-question';
const SPOKEN = `andeel-reply-${OPENING.turnId}`;

interface Server { granted: boolean; chosen: 'ALLOW' | 'OFF' | null; refuse: boolean; exchanges: ConversationExchangeView[]; openings: (typeof OPENING)[]; landing: string | null }

const open: IntegrationHarness[] = [];
afterEach(() => { for (const h of open.splice(0)) h.dispose(); });

async function world(over: Partial<Server> = {}): Promise<{ h: IntegrationHarness; view: RenderResult; s: Server; tap: () => Promise<void> }> {
  const s: Server = { granted: true, chosen: null, refuse: false, exchanges: [exchange('fixture: earlier words')], openings: [], landing: null, ...over };
  let onTap: ((tap: NotificationTap) => void) | null = null;
  const h = await harness({ initialSession: { userId: 'alice', accessToken: 'token-a' }, foreground: 'ACTIVE', pushPlatform: {
    ...createInertPushPlatformPort('ANDROID'), readPermission: async () => ({ permission: 'NOT_REQUESTED', canAskAgain: true }),
    onTap: (listener) => { onTap = listener; return () => undefined; },
  } });
  open.push(h);
  h.http.on('/turns', () => ({ status: 200, body: { ...(historyBody(s.exchanges) as object), ...(s.openings.length === 0 ? {} : { openings: s.openings }) } }));
  h.http.on('/understanding/consent', () => ({ status: 200, body: {
    consentState: s.granted ? 'GRANTED_CURRENT' : 'NOT_GRANTED', grantedVersion: s.granted ? 'COGNITIVE_ANALYSIS_V1' : null, currentVersion: 'COGNITIVE_ANALYSIS_V1', understandingActive: s.granted, knowledgeInUse: s.granted,
    erasureDueAt: null, erasure: null, askNow: false, hasUnderstanding: false,
    text: { version: 'COGNITIVE_ANALYSIS_V1', ar: 'عنوان\n\nفقرة', en: 'Title\n\nText', arSha256: 'a'.repeat(64), enSha256: 'b'.repeat(64) },
  } }));
  const preferences = () => ({ status: 200, body: { ...PREFERENCES, proactive: s.chosen ?? 'ALLOW', proactiveChosen: s.chosen !== null } });
  h.http.on('/activity/preferences', preferences);
  h.http.on('/activity/proactive', (request) => {
    if (s.refuse) return { status: 500, body: {} };
    s.chosen = (JSON.parse(request.body ?? '{}') as { choice: 'ALLOW' | 'OFF' }).choice;
    return preferences();
  });
  h.http.on('/open', () => ({ status: 200, body: { outcome: 'ENTER', destination: { kind: 'PERSONAL_CONVERSATION', ...(s.landing === null ? {} : { sessionId: s.landing }) } } }));
  h.http.on('/push/opened', () => ({ status: 200, body: { outcome: 'RECORDED' } }));
  const view = await render(<SafeAreaProvider initialMetrics={METRICS}><RuntimePhaseSurface runtime={h.runtime} /></SafeAreaProvider>);
  await act(async () => { await settle(); });
  return { h, view, s, tap: async () => { await act(async () => { onTap?.({ itemId: ITEM }); await settle(); }); } };
}
const press = async (view: RenderResult, testID: string) => {
  await fireEvent.press(view.getByTestId(testID));
  await act(async () => { await settle(); });
};
const choices = (h: IntegrationHarness) => h.http.calls.filter((call) => call.url.endsWith('/activity/proactive')).map((call) => [call.method, JSON.parse(call.body ?? '{}')]);

describe('Stage 6B — whether ANDEEL may begin a conversation', () => {
  it('is not asked before the person agreed to the analysis, nor once they have chosen', async () => {
    for (const over of [{ granted: false }, { chosen: 'OFF' as const }, { chosen: 'ALLOW' as const }]) {
      const { h, view } = await world(over);
      expect(view.queryByTestId(QUESTION)).toBeNull();
      view.unmount();
      h.dispose();
    }
  });

  it('"Allow": one recorded choice; the question is gone, and the notification education may follow', async () => {
    const { h, view } = await world();
    expect(view.getByText(COPY.question)).toBeTruthy();
    await press(view, 'andeel-proactive-question-allow');
    expect(choices(h)).toEqual([['PUT', { choice: 'ALLOW' }]]);
    expect(view.queryByTestId(QUESTION)).toBeNull();
    expect(view.getByTestId('andeel-push-education')).toBeTruthy();
    view.unmount();
    h.dispose();
  });

  it('"Not now" is recorded as Off and offers nothing else; an answer that was not saved leaves the question and says so', async () => {
    const { h, view, s } = await world({ refuse: true });
    await press(view, 'andeel-proactive-question-not-now');
    expect(view.getByTestId('andeel-proactive-question-failed')).toBeTruthy();
    s.refuse = false;
    await press(view, 'andeel-proactive-question-not-now');
    expect(choices(h).at(-1)).toEqual(['PUT', { choice: 'OFF' }]);
    expect(view.queryByTestId(QUESTION)).toBeNull();
    expect(view.queryByTestId('andeel-push-education')).toBeNull();
    view.unmount();
    h.dispose();
  });
});

describe('Stage 6B — what ANDEEL began', () => {
  it('is drawn once, after the exchange before it; alone, it is the thread', async () => {
    for (const exchanges of [[exchange('fixture: earlier words')], []]) {
      const { h, view } = await world({ chosen: 'ALLOW', exchanges, openings: [OPENING] });
      expect(view.getAllByTestId(`andeel-reply-${OPENING.turnId}`)).toHaveLength(1);
      expect(view.getByTestId(SPOKEN).props.accessibilityLabel).toContain(OPENING.content);
      const order = view.getAllByTestId(/^andeel-(utterance|reply)-/u).map((node) => node.props.testID as string);
      expect(order.at(-1)).toBe(`andeel-reply-${OPENING.turnId}`);
      view.unmount();
      h.dispose();
    }
  });

  it('its Activity item: this conversation is read again and shows it', async () => {
    const { h, view, s, tap } = await world({ chosen: 'ALLOW' });
    s.landing = h.ready().bundle.sessionId;
    s.openings = [OPENING];
    expect(view.queryByTestId(SPOKEN)).toBeNull();
    await tap();
    expect(view.getByTestId(SPOKEN)).toBeTruthy();
    view.unmount();
    h.dispose();
  });

  it('its Activity item: another conversation is opened through the one switch; without one named, the Conversation stands', async () => {
    const { h, view, s, tap } = await world({ chosen: 'ALLOW' });
    const reads = () => h.http.calls.filter((call) => call.url.includes(OTHER)).length;
    await tap();
    expect(reads()).toBe(0);
    s.landing = OTHER;
    await tap();
    expect(reads()).toBeGreaterThan(0);
    view.unmount();
    h.dispose();
  });
});
