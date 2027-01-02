/**
 * ISR-01 (DEC-01) — the cognitive-analysis consent screen and its management on the «فهم قنديل» surface, in Arabic and
 * English, at a small and a large width, over the REAL controller and a scripted transport that answers what the server
 * (0250) would. The consent text is the APPROVED text, read from docs/e2e/intel-semantic-review-01/consent/.
 *
 * States: no text installed (the transition), a text and no decision, granted, paused, withdrawn with the erasure date,
 * deleted, and a new version.
 */
import { act, fireEvent, render, type RenderResult } from '@testing-library/react-native';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { BackHandler, StyleSheet } from 'react-native';

import { AppearanceProvider, createAppearanceAuthority, createEphemeralAppearancePreferenceStore } from '../../appearance';
import type { ChromeLanguage } from '../../orientation-chrome';
import type { CognitiveConsentActOutcome, CognitiveConsentTransport, CognitiveConsentView, UnderstandingListOutcome } from '../../runtime-entry';
import {
  CONSENT_SCREEN_TEST_ID, CONSENT_SETTINGS_TEST_ID, CognitiveConsentScreen, UnderstandingSurface, cognitiveConsentCopy, consentScreenPlaceAllows, consentScreenShown,
  createCognitiveConsentController, createUnderstandingController,
} from '..';
import { CONSENT_RENEWAL_SETTLE_MS, consentDay } from '../CognitiveConsentSection';

jest.mock('react-native/Libraries/ReactNative/RendererProxy', () => ({
  ...jest.requireActual<object>('react-native/Libraries/ReactNative/RendererProxy'),
  findNodeHandle: (node: unknown) => (node === null || node === undefined ? null : 4242),
}));
let mockWindowSize = { width: 390, height: 844, scale: 3, fontScale: 1 };
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({ __esModule: true, default: () => mockWindowSize }));

const CONSENT_DIR = resolve(__dirname, '../../../../../docs/e2e/intel-semantic-review-01/consent');
const APPROVED = { ar: readFileSync(join(CONSENT_DIR, 'COGNITIVE_ANALYSIS_V1.ar.txt'), 'utf8'), en: readFileSync(join(CONSENT_DIR, 'COGNITIVE_ANALYSIS_V1.en.txt'), 'utf8') };
const V1 = 'COGNITIVE_ANALYSIS_V1';
const V2 = 'COGNITIVE_ANALYSIS_V2';
const V2_TEXT = { ar: 'نص اصطناعي ثانٍ\n\nفقرة اصطناعية.', en: 'A synthetic second text\n\nA synthetic paragraph.' };
const INSETS = { top: 44, right: 0, bottom: 34, left: 0 };
const flush = () => new Promise((r) => setImmediate(r));
const style = (node: { props: { style?: unknown } }) => StyleSheet.flatten(node.props.style as never) as Record<string, unknown>;

/**
 * The server (0250 + 0257), scripted: the catalogue, the person's head, the deferral, the erasure, whether understanding is
 * held (DEC-17: a never-granted person's erase keeps NOT_GRANTED; DEC-19: a resume under an older version is refused).
 */
function server(initial: { installed?: boolean; held?: boolean } = {}) {
  let held = initial.held === true;
  let text: { version: string; ar: string; en: string } | null = initial.installed === false ? null : { version: V1, ...APPROVED };
  let head: { state: 'NOT_GRANTED' | 'GRANTED' | 'PAUSED' | 'WITHDRAWN'; version: string | null; due: string | null; erasure: CognitiveConsentView['erasure'] } =
    { state: 'NOT_GRANTED', version: null, due: null, erasure: null };
  let deferred: string | null = null;
  const calls: { act: string; commandId?: string; version?: string }[] = [];
  const failNext: string[] = [];
  const stateOf = (): CognitiveConsentView['state'] => {
    if (head.state === 'WITHDRAWN' || head.state === 'PAUSED') return head.state;
    if (text === null) return 'GATE_NOT_INSTALLED';
    if (head.state === 'GRANTED') return head.version === text.version ? 'GRANTED_CURRENT' : 'VERSION_NOT_CURRENT';
    return 'NOT_GRANTED';
  };
  const view = (): CognitiveConsentView => {
    const state = stateOf();
    return {
      state, grantedVersion: head.version, currentVersion: text?.version ?? null,
      understandingActive: state === 'GRANTED_CURRENT' || state === 'GATE_NOT_INSTALLED', knowledgeInUse: state !== 'WITHDRAWN' && state !== 'NOT_GRANTED',
      erasureDueAt: head.due, erasure: head.erasure,
      askNow: text !== null && (state === 'NOT_GRANTED' || state === 'VERSION_NOT_CURRENT') && deferred !== text.version, hasUnderstanding: held, text,
    };
  };
  const answer = (act: string, outcome: () => CognitiveConsentActOutcome): CognitiveConsentActOutcome => (failNext[0] === act ? (failNext.shift(), 'FAILED') : outcome());
  const transport: CognitiveConsentTransport = {
    readConsent: async () => ({ kind: 'READ', view: view() }),
    grantConsent: async (commandId, version) => {
      calls.push({ act: 'grant', commandId, version });
      return answer('grant', () => {
        if (text === null || version !== text.version) return 'VERSION_NOT_CURRENT';
        head = { state: 'GRANTED', version, due: null, erasure: null };
        return 'GRANTED';
      });
    },
    deferConsent: async (version) => {
      calls.push({ act: 'defer', version });
      deferred = version;
      return 'DEFERRED';
    },
    consentAct: async (act, commandId) => {
      calls.push({ act, commandId });
      return answer(act, () => {
        if (act === 'pause') { head = { ...head, state: 'PAUSED' }; return 'PAUSED'; }
        if (act === 'resume') {
          if (head.state !== 'PAUSED') return 'NOT_PAUSED';
          if (text !== null && text.version !== head.version) return 'VERSION_NOT_CURRENT';
          head = { ...head, state: 'GRANTED' };
          return 'RESUMED';
        }
        if (act === 'withdraw') { head = { state: 'WITHDRAWN', version: null, due: '2027-01-14T10:00:00Z', erasure: null }; return 'WITHDRAWN'; }
        held = false;
        if (head.state === 'NOT_GRANTED') { head = { ...head, erasure: 'ERASED' }; return 'ERASED'; }
        head = { state: 'WITHDRAWN', version: null, due: '2026-12-15T10:00:00.000001Z', erasure: 'ERASED' };
        return 'ERASED';
      });
    },
  };
  return {
    transport, calls,
    failNext: (act: string) => failNext.push(act),
    grantNow: () => { head = { state: 'GRANTED', version: text?.version ?? null, due: null, erasure: null }; },
    pauseNow: () => { head = { ...head, state: 'PAUSED' }; },
    installV2: () => { text = { version: V2, ...V2_TEXT }; },
  };
}

function authority() {
  const a = createAppearanceAuthority({
    store: createEphemeralAppearancePreferenceStore({}),
    system: { current: () => 'DARK', subscribe: () => () => undefined },
    native: { apply: () => undefined },
  });
  a.bindAccount('reader');
  return a;
}

async function screen(language: ChromeLanguage, fake = server()) {
  const consent = createCognitiveConsentController({ transport: fake.transport, isCurrent: () => true });
  const view = await render(
    <AppearanceProvider authority={authority()}>
      <CognitiveConsentScreen controller={consent} language={language} insets={INSETS} />
    </AppearanceProvider>,
  );
  await act(async () => {
    consent.refresh();
    await flush();
  });
  return { view, consent, fake };
}

async function surface(language: ChromeLanguage, fake = server()) {
  const consent = createCognitiveConsentController({ transport: fake.transport, isCurrent: () => true });
  const list: UnderstandingListOutcome = { kind: 'READ', items: [] };
  const understanding = createUnderstandingController({
    transport: {
      readItems: async () => list, readFacts: async () => ({ kind: 'READ' as const, facts: [] }), correctFact: async () => ({ kind: 'FAILED' as const }), readStopped: async () => ({ kind: 'READ' as const, stopped: [] }), settleStopped: async () => ({ kind: 'FAILED' as const }), readItem: async () => ({ kind: 'GONE' }), openDiscussion: async () => ({ kind: 'FAILED' }),
      closeDiscussion: async () => true, disagree: async () => ({ kind: 'FAILED' }), resolveDisagreement: async () => ({ kind: 'FAILED' }),
    },
    isCurrent: () => true,
  });
  const view = await render(
    <AppearanceProvider authority={authority()}>
      <UnderstandingSurface controller={understanding} language={language} insets={INSETS} onBack={jest.fn()} onTalk={jest.fn()} consent={consent} />
    </AppearanceProvider>,
  );
  await act(async () => {
    await flush();
  });
  return { view, consent, fake };
}

async function press(view: RenderResult, testID: string) {
  await fireEvent.press(view.getByTestId(testID));
  await act(async () => {
    await flush();
  });
}

/** The text as rendered: the title and each paragraph, joined back with blank lines. */
function renderedText(view: RenderResult, prefix: string): string {
  const parts = [view.getByTestId(`${prefix}-title`).props.children as string];
  for (let i = 0; view.queryByTestId(`${prefix}-paragraph-${i}`) !== null; i += 1) parts.push(view.getByTestId(`${prefix}-paragraph-${i}`).props.children as string);
  return parts.join('\n\n');
}

afterEach(() => {
  mockWindowSize = { width: 390, height: 844, scale: 3, fontScale: 1 };
  jest.restoreAllMocks();
});

describe.each(['ar', 'en'] as const)('%s — the consent screen', (language) => {
  const copy = cognitiveConsentCopy(language);
  const writing = language === 'ar' ? 'rtl' : 'ltr';

  it('no text installed (the transition): never shown, and nothing is asked', async () => {
    const { view, consent, fake } = await screen(language, server({ installed: false }));
    expect(view.queryByTestId(CONSENT_SCREEN_TEST_ID)).toBeNull();
    expect(consent.getState().view?.state).toBe('GATE_NOT_INSTALLED');
    expect(consentScreenShown(consent.getState())).toBe(false);
    expect(fake.calls).toEqual([]);
  });

  it('a text and no decision: the installed text in full, exactly, in the interface language and direction; title first for the screen reader', async () => {
    const focus = jest.spyOn(require('react-native').AccessibilityInfo, 'setAccessibilityFocus').mockImplementation(() => undefined);
    const { view } = await screen(language);
    expect(view.getByTestId(CONSENT_SCREEN_TEST_ID)).toBeTruthy();
    expect(renderedText(view, `${CONSENT_SCREEN_TEST_ID}-text`)).toBe(APPROVED[language]);
    expect(view.queryByTestId(`${CONSENT_SCREEN_TEST_ID}-text-paragraph-3`)).not.toBeNull();
    expect(view.queryByTestId(`${CONSENT_SCREEN_TEST_ID}-text-paragraph-4`)).toBeNull();
    expect(style(view.getByTestId(CONSENT_SCREEN_TEST_ID)).direction).toBe(writing);
    expect(style(view.getByTestId(`${CONSENT_SCREEN_TEST_ID}-text-title`)).writingDirection).toBe(writing);
    expect(view.getByTestId(`${CONSENT_SCREEN_TEST_ID}-text-title`).props.accessibilityRole).toBe('header');
    expect(focus).toHaveBeenCalledWith(4242);
    const other = language === 'ar' ? APPROVED.en : APPROVED.ar;
    expect(view.queryByText(other.split('\n')[0]!)).toBeNull();
  });

  it.each([['small', 320], ['large', 834]] as const)('%s width: two EQUALLY prominent buttons, the approved labels, nothing pre-selected', async (_, width) => {
    mockWindowSize = { width, height: 900, scale: 2, fontScale: 1 };
    const { view } = await screen(language);
    const accept = view.getByTestId(`${CONSENT_SCREEN_TEST_ID}-choice-accept`);
    const decline = view.getByTestId(`${CONSENT_SCREEN_TEST_ID}-choice-decline`);
    expect(accept.props.accessibilityLabel).toBe(copy.accept);
    expect(decline.props.accessibilityLabel).toBe(copy.decline);
    expect(view.getByText(copy.accept)).toBeTruthy();
    expect(view.getByText(copy.decline)).toBeTruthy();
    expect(style(accept)).toEqual(style(decline));
    expect(style(view.getByText(copy.accept))).toEqual(style(view.getByText(copy.decline)));
    for (const button of [accept, decline]) {
      expect(button.props.accessibilityState?.selected).toBeUndefined();
      expect(button.props.accessibilityState?.checked).toBeUndefined();
    }
    expect(style(view.getByTestId(`${CONSENT_SCREEN_TEST_ID}-choice`)).flexDirection).toBe(width < 360 ? 'column' : 'row');
    expect(style(accept).flex).toBe(width < 360 ? undefined : 1);
  });

  it('«I agree»: the version shown, one command; the screen goes once the server says granted', async () => {
    const { view, fake, consent } = await screen(language);
    await press(view, `${CONSENT_SCREEN_TEST_ID}-choice-accept`);
    expect(fake.calls).toEqual([{ act: 'grant', commandId: expect.stringMatching(/^[0-9a-f-]{36}$/u), version: V1 }]);
    expect(consent.getState().view?.state).toBe('GRANTED_CURRENT');
    expect(view.queryByTestId(CONSENT_SCREEN_TEST_ID)).toBeNull();
  });

  it('a lost answer: said, and asking again is the SAME command', async () => {
    const fake = server();
    fake.failNext('grant');
    const { view } = await screen(language, fake);
    await press(view, `${CONSENT_SCREEN_TEST_ID}-choice-accept`);
    expect(view.getByTestId(`${CONSENT_SCREEN_TEST_ID}-failed`).props.children).toBe(copy.failed);
    await press(view, `${CONSENT_SCREEN_TEST_ID}-choice-accept`);
    expect(fake.calls).toHaveLength(2);
    expect(fake.calls[1]!.commandId).toBe(fake.calls[0]!.commandId);
    expect(view.queryByTestId(CONSENT_SCREEN_TEST_ID)).toBeNull();
  });

  it('«Not now»: the screen goes AT ONCE, the server is told for this version, nothing is granted; not asked again', async () => {
    const { view, fake, consent } = await screen(language);
    await fireEvent.press(view.getByTestId(`${CONSENT_SCREEN_TEST_ID}-choice-decline`));
    expect(view.queryByTestId(CONSENT_SCREEN_TEST_ID)).toBeNull();
    await act(async () => { await flush(); });
    expect(fake.calls).toEqual([{ act: 'defer', version: V1 }]);
    expect(consent.getState().view?.state).toBe('NOT_GRANTED');
    await act(async () => { consent.refresh(); await flush(); });
    expect(view.queryByTestId(CONSENT_SCREEN_TEST_ID)).toBeNull();
  });

  it('Android Back is not a decision: the screen stays and nothing is sent', async () => {
    let handler: (() => boolean) | null = null;
    jest.spyOn(BackHandler, 'addEventListener').mockImplementation((_, h) => { handler = h as () => boolean; return { remove: () => undefined }; });
    const { view, fake } = await screen(language);
    expect(handler!()).toBe(true);
    expect(view.getByTestId(CONSENT_SCREEN_TEST_ID)).toBeTruthy();
    expect(fake.calls).toEqual([]);
  });

  it('granted: not shown', async () => {
    const fake = server();
    fake.grantNow();
    const { view } = await screen(language, fake);
    expect(view.queryByTestId(CONSENT_SCREEN_TEST_ID)).toBeNull();
  });

  // ISR-01 DEC-19: no automatic re-ask after a withdrawal; a pause is respected even when a newer text is installed (the
  // person is asked only where they manage the consent).
  it('DEC-19 withdrawn, or paused under an older text: never asked by the screen', async () => {
    const withdrawn = server();
    withdrawn.grantNow();
    await withdrawn.transport.consentAct('withdraw', '11111111-1111-4111-8111-111111111111');
    withdrawn.installV2();
    expect((await screen(language, withdrawn)).view.queryByTestId(CONSENT_SCREEN_TEST_ID)).toBeNull();
    const paused = server();
    paused.grantNow();
    paused.pauseNow();
    paused.installV2();
    expect((await screen(language, paused)).view.queryByTestId(CONSENT_SCREEN_TEST_ID)).toBeNull();
  });

  it('a NEW version: the person who granted is asked again, with the new text', async () => {
    const granted = server();
    granted.grantNow();
    granted.installV2();
    const a = await screen(language, granted);
    expect(renderedText(a.view, `${CONSENT_SCREEN_TEST_ID}-text`)).toBe(V2_TEXT[language]);
    expect(a.consent.getState().view?.state).toBe('VERSION_NOT_CURRENT');
  });

  it('a NEW version: the person who said "Not now" is asked again, with the new text', async () => {
    const declined = server();
    const b = await screen(language, declined);
    await press(b.view, `${CONSENT_SCREEN_TEST_ID}-choice-decline`);
    expect(b.view.queryByTestId(CONSENT_SCREEN_TEST_ID)).toBeNull();
    declined.installV2();
    await act(async () => { b.consent.refresh(); await flush(); });
    expect(renderedText(b.view, `${CONSENT_SCREEN_TEST_ID}-text`)).toBe(V2_TEXT[language]);
  });
});

describe('ISR-01 DEC-19 — where the consent screen may appear', () => {
  const HOME = { depth: 'CONVERSATION', signedIn: true, educationShown: false, replayOpen: false, callLive: false, understandingShown: false } as const;
  it('only over the Conversation of a signed-in person; never over the Analysis, a live call, Replay, Understanding or the education', () => {
    expect(consentScreenPlaceAllows(HOME)).toBe(true);
    expect(consentScreenPlaceAllows({ ...HOME, depth: 'ANALYSIS' })).toBe(false);
    expect(consentScreenPlaceAllows({ ...HOME, callLive: true })).toBe(false);
    expect(consentScreenPlaceAllows({ ...HOME, replayOpen: true })).toBe(false);
    expect(consentScreenPlaceAllows({ ...HOME, understandingShown: true })).toBe(false);
    expect(consentScreenPlaceAllows({ ...HOME, educationShown: true })).toBe(false);
    expect(consentScreenPlaceAllows({ ...HOME, signedIn: false })).toBe(false);
  });
});

describe.each(['ar', 'en'] as const)('%s — the management on the Understanding surface', (language) => {
  const copy = cognitiveConsentCopy(language);
  const S = CONSENT_SETTINGS_TEST_ID;
  const state = (view: RenderResult) => view.getByTestId(`${S}-state`).props.children as string;

  it('no text installed: nothing is shown', async () => {
    const { view } = await surface(language, server({ installed: false }));
    expect(view.queryByTestId(S)).toBeNull();
  });

  it('no decision (even after "Not now"): the same text, unchanged, and the person is asked again here', async () => {
    const fake = server();
    await fake.transport.deferConsent(V1);
    const { view } = await surface(language, fake);
    expect(renderedText(view, `${S}-text`)).toBe(APPROVED[language]);
    expect(state(view)).toBe(copy.stateNotGranted);
    expect(view.getByTestId(`${S}-choice-accept`)).toBeTruthy();
    expect(view.getByTestId(`${S}-choice-decline`)).toBeTruthy();
    expect(view.queryByTestId(`${S}-pause`)).toBeNull();
    await press(view, `${S}-choice-decline`);
    expect(view.queryByTestId(`${S}-choice-decline`)).toBeNull();
    expect(view.getByTestId(`${S}-choice-accept`)).toBeTruthy();
  });

  it('granted → pause → resume: the state line after each, the text unchanged beside the controls', async () => {
    const fake = server();
    fake.grantNow();
    const { view } = await surface(language, fake);
    expect(state(view)).toBe(copy.stateOn);
    expect(renderedText(view, `${S}-text`)).toBe(APPROVED[language]);
    expect(view.getByTestId(`${S}-pause`).props.accessibilityLabel).toBe(copy.pause);
    expect(view.getByTestId(`${S}-withdraw`)).toBeTruthy();
    expect(view.getByTestId(`${S}-erase`)).toBeTruthy();
    expect(view.queryByTestId(`${S}-choice-accept`)).toBeNull();
    await press(view, `${S}-pause`);
    expect(state(view)).toBe(copy.statePaused);
    expect(view.queryByTestId(`${S}-pause`)).toBeNull();
    await press(view, `${S}-resume`);
    expect(state(view)).toBe(copy.stateOn);
    expect(fake.calls.map((c) => c.act)).toEqual(['pause', 'resume']);
  });

  it('withdraw: the consequence first, then the confirm; withdrawn with the erasure date; «I agree» renews', async () => {
    const fake = server();
    fake.grantNow();
    const { view } = await surface(language, fake);
    await press(view, `${S}-withdraw`);
    expect(view.getByText(copy.withdrawConfirmBody)).toBeTruthy();
    expect(fake.calls).toEqual([]);
    await press(view, `${S}-confirm-withdraw-cancel`);
    expect(fake.calls).toEqual([]);
    await press(view, `${S}-withdraw`);
    await press(view, `${S}-confirm-withdraw-yes`);
    expect(fake.calls.map((c) => c.act)).toEqual(['withdraw']);
    expect(state(view)).toBe(copy.stateWithdrawn(consentDay('2027-01-14T10:00:00Z', language)));
    expect(state(view)).toMatch(/2027/u);
    expect(view.getByTestId(`${S}-erase`)).toBeTruthy();
    expect(view.queryByTestId(`${S}-withdraw`)).toBeNull();
    expect(view.queryByTestId(`${S}-choice-decline`)).toBeNull();
    // ISR-01 G2 (PO 2026-12-17): the renewal never takes the place of the control just used - it follows the remaining
    // actions, one target height below them - and a press within the settle window of the withdrawal is no agreement.
    const order = JSON.stringify(view.toJSON() ?? null);
    expect(order.indexOf(`"${S}-erase"`)).toBeLessThan(order.indexOf(`"${S}-renewal-gap"`));
    expect(order.indexOf(`"${S}-renewal-gap"`)).toBeLessThan(order.indexOf(`"${S}-choice"`));
    await press(view, `${S}-choice-accept`);
    expect(fake.calls.map((c) => c.act)).toEqual(['withdraw']);
    expect(state(view)).toBe(copy.stateWithdrawn(consentDay('2027-01-14T10:00:00Z', language)));
    const later = Date.now() + CONSENT_RENEWAL_SETTLE_MS;
    const clock = jest.spyOn(Date, 'now').mockReturnValue(later);
    try {
      await press(view, `${S}-choice-accept`);
    } finally {
      clock.mockRestore();
    }
    expect(state(view)).toBe(copy.stateOn);
  });

  it('delete all the knowledge now: the irreversible consequence first; then deleted, and no delete control remains', async () => {
    const fake = server();
    fake.grantNow();
    const { view } = await surface(language, fake);
    await press(view, `${S}-erase`);
    expect(view.getByText(copy.eraseConfirmBody)).toBeTruthy();
    expect(fake.calls).toEqual([]);
    await press(view, `${S}-confirm-erase-yes`);
    expect(fake.calls).toEqual([{ act: 'erase', commandId: expect.stringMatching(/^[0-9a-f-]{36}$/u) }]);
    expect(state(view)).toBe(copy.stateErased);
    expect(view.queryByTestId(`${S}-erase`)).toBeNull();
  });

  // ISR-01 ARC 1 Final Corrective Round — DEC-17: erase without prior consent.
  it('DEC-17 the transition, understanding held: only "delete all the knowledge now"; its consequence speaks of no withdrawal; then deleted', async () => {
    const fake = server({ installed: false, held: true });
    const { view } = await surface(language, fake);
    expect(state(view)).toBe(copy.stateUnderstandingHeld);
    expect(view.queryByTestId(`${S}-text-title`)).toBeNull();
    for (const absent of ['choice-accept', 'choice-decline', 'pause', 'resume', 'withdraw']) expect(view.queryByTestId(`${S}-${absent}`)).toBeNull();
    await press(view, `${S}-erase`);
    expect(view.getByText(copy.eraseNeverGrantedConfirmBody)).toBeTruthy();
    expect(view.queryByText(copy.eraseConfirmBody)).toBeNull();
    expect(fake.calls).toEqual([]);
    await press(view, `${S}-confirm-erase-yes`);
    expect(fake.calls).toEqual([{ act: 'erase', commandId: expect.stringMatching(/^[0-9a-f-]{36}$/u) }]);
    expect(state(view)).toBe(copy.stateRequestErased);
    expect(view.queryByTestId(`${S}-erase`)).toBeNull();
  });

  it('DEC-17 a text installed and never granted, understanding held: asked here AND "delete all the knowledge now" beside it', async () => {
    const fake = server({ held: true });
    const { view } = await surface(language, fake);
    expect(state(view)).toBe(copy.stateNotGranted);
    expect(view.getByTestId(`${S}-choice-accept`)).toBeTruthy();
    expect(view.queryByTestId(`${S}-withdraw`)).toBeNull();
    await press(view, `${S}-erase`);
    expect(view.getByText(copy.eraseNeverGrantedConfirmBody)).toBeTruthy();
    await press(view, `${S}-confirm-erase-yes`);
    expect(state(view)).toBe(copy.stateRequestErased);
    expect(view.queryByTestId(`${S}-erase`)).toBeNull();
    expect(view.getByTestId(`${S}-choice-accept`)).toBeTruthy();
  });

  it('DEC-17 never granted and nothing held: no delete control', async () => {
    const { view } = await surface(language, server({ held: false }));
    expect(view.queryByTestId(`${S}-erase`)).toBeNull();
  });

  // DEC-19: a resume while a newer version is current needs that version's consent first.
  it('DEC-19 paused, then a new text: no plain resume; «I agree» to the NEW text (no "Not now"), which resumes the analysis', async () => {
    const fake = server();
    fake.grantNow();
    fake.pauseNow();
    fake.installV2();
    const { view, consent } = await surface(language, fake);
    expect(state(view)).toBe(copy.statePausedNewVersion);
    expect(renderedText(view, `${S}-text`)).toBe(V2_TEXT[language]);
    expect(view.queryByTestId(`${S}-resume`)).toBeNull();
    expect(view.queryByTestId(`${S}-choice-decline`)).toBeNull();
    expect(view.getByTestId(`${S}-withdraw`)).toBeTruthy();
    // The server refuses a resume under the old version (typed), and nothing changes.
    let outcome: CognitiveConsentActOutcome | null = null;
    await act(async () => { outcome = await consent.resume(); await flush(); });
    expect(outcome).toBe('VERSION_NOT_CURRENT');
    expect(state(view)).toBe(copy.statePausedNewVersion);
    await press(view, `${S}-choice-accept`);
    expect(fake.calls.filter((c) => c.act === 'grant')).toEqual([{ act: 'grant', commandId: expect.any(String), version: V2 }]);
    expect(state(view)).toBe(copy.stateOn);
  });

  it('a new version: the granted person is told the text changed and asked here, beside withdraw and delete', async () => {
    const fake = server();
    fake.grantNow();
    fake.installV2();
    const { view } = await surface(language, fake);
    expect(state(view)).toBe(copy.stateNewVersion);
    expect(renderedText(view, `${S}-text`)).toBe(V2_TEXT[language]);
    expect(view.getByTestId(`${S}-choice-accept`)).toBeTruthy();
    expect(view.getByTestId(`${S}-withdraw`)).toBeTruthy();
    expect(view.getByTestId(`${S}-erase`)).toBeTruthy();
    await press(view, `${S}-choice-accept`);
    expect(fake.calls).toEqual([{ act: 'grant', commandId: expect.any(String), version: V2 }]);
    expect(state(view)).toBe(copy.stateOn);
  });
});
