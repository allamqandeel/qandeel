/**
 * ISR-01 AI-01 (2026-12-15; migration 0265) — the provider-disclosure agreement screen (NOT WIRED): it shows only a served
 * text byte-equal to the APPROVED text of its version, with the reused DEC-01 buttons, and nothing otherwise. The texts are
 * the API's, byte for byte (read from apps/api/src/model-router/provider-disclosure-text.ts' rows and compared here).
 */
import { act, fireEvent, render } from '@testing-library/react-native';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { AppearanceProvider, createAppearanceAuthority, createEphemeralAppearancePreferenceStore } from '../../appearance';
import type { ChromeLanguage } from '../../orientation-chrome';
import { PROVIDER_DISCLOSURE_SCREEN_TEST_ID, ProviderDisclosureScreen } from '../ProviderDisclosureScreen';
import { COGNITIVE_CONSENT_BUTTONS } from '../consent-copy';
import { PROVIDER_DISCLOSURE_COPY, PROVIDER_DISCLOSURE_COPY_GATE, providerDisclosureText, type ProviderDisclosureService } from '../provider-disclosure-copy';

jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({ __esModule: true, default: () => ({ width: 390, height: 844, scale: 3, fontScale: 1 }) }));

function authority() {
  const a = createAppearanceAuthority({
    store: createEphemeralAppearancePreferenceStore({}),
    system: { current: () => 'DARK', subscribe: () => () => undefined },
    native: { apply: () => undefined },
  });
  a.bindAccount('reader');
  return a;
}

const QUOTE = String.fromCharCode(39);
const ESCAPED_QUOTE = String.fromCharCode(92, 39);
const SERVICES: ProviderDisclosureService[] = ['REPLY', 'SHARED_WORLD', 'PUBLIC_WORLD'];
const servedOf = (service: ProviderDisclosureService) => ({
  version: PROVIDER_DISCLOSURE_COPY[service].version, ar: providerDisclosureText(service, 'ar'), en: providerDisclosureText(service, 'en'),
});

async function screen(service: ProviderDisclosureService, served: ReturnType<typeof servedOf> | null, language: ChromeLanguage) {
  const agree = jest.fn(); const decline = jest.fn();
  const view = await render(
    <AppearanceProvider authority={authority()}>
      <ProviderDisclosureScreen service={service} served={served} language={language} busy={false} onAgree={agree} onDecline={decline} />
    </AppearanceProvider>,
  );
  await act(async () => { await new Promise((settle) => setImmediate(settle)); });
  return { view, agree, decline };
}

describe('ISR-01 AI-01: the provider-disclosure agreement screen (APPROVED texts, not wired)', () => {
  it('the texts are APPROVED (2026-12-17) and byte-equal to the API copy module', () => {
    expect(PROVIDER_DISCLOSURE_COPY_GATE.approved).toEqual(['A-01', 'A-02', 'A-03', 'A-04', 'A-05', 'A-06', 'A-07', 'A-08', 'A-09', 'A-10']);
    expect(PROVIDER_DISCLOSURE_COPY_GATE.proposed).toEqual([]);
    expect(PROVIDER_DISCLOSURE_COPY.REPLY.rows[1]!.ar).not.toContain('عند توفرها');
    expect(PROVIDER_DISCLOSURE_COPY.REPLY.rows[1]!.en).not.toContain('once they are available');
    const api = readFileSync(resolve(__dirname, '../../../../api/src/model-router/provider-disclosure-text.ts'), 'utf8');
    for (const service of SERVICES) {
      for (const row of PROVIDER_DISCLOSURE_COPY[service].rows) {
        for (const text of [row.ar, row.en]) expect(api.includes(text.split(QUOTE).join(ESCAPED_QUOTE))).toBe(true);
      }
    }
  });

  const CASES = SERVICES.flatMap((service) => (['ar', 'en'] as const).map((language) => [service, language] as const));
  it.each(CASES)('shows the served %s text, title first, with the DEC-01 buttons (%s); each button names the version', async (service, language) => {
    const { view, agree, decline } = await screen(service, servedOf(service), language);
    const rows = PROVIDER_DISCLOSURE_COPY[service].rows;
    expect(view.getByTestId(`${PROVIDER_DISCLOSURE_SCREEN_TEST_ID}-text-title`).props.children).toBe(rows[0]![language]);
    expect(view.getByTestId(`${PROVIDER_DISCLOSURE_SCREEN_TEST_ID}-text-paragraph-0`).props.children).toBe(rows[1]![language]);
    expect(view.getByText(COGNITIVE_CONSENT_BUTTONS[language].accept)).toBeTruthy();
    expect(view.getByText(COGNITIVE_CONSENT_BUTTONS[language].decline)).toBeTruthy();
    await fireEvent.press(view.getByTestId(`${PROVIDER_DISCLOSURE_SCREEN_TEST_ID}-choice-accept`));
    await fireEvent.press(view.getByTestId(`${PROVIDER_DISCLOSURE_SCREEN_TEST_ID}-choice-decline`));
    expect(agree).toHaveBeenCalledWith(PROVIDER_DISCLOSURE_COPY[service].version);
    expect(decline).toHaveBeenCalledWith(PROVIDER_DISCLOSURE_COPY[service].version);
  });

  it('shows nothing with no served text, another version, or a text that differs by one character', async () => {
    const reply = servedOf('REPLY');
    // RE-ANCHORED by ANDEEL FULL IDENTITY MIGRATION-01 (0280, D-1; declared): V2 is the current REPLY text; V1, now history, is the other version.
    for (const served of [null, { ...reply, version: 'PROVIDER_DISCLOSURE_REPLY_V1' }, { ...reply, en: `${reply.en}.` }, servedOf('PUBLIC_WORLD')]) {
      const { view } = await screen('REPLY', served, 'ar');
      expect(view.queryByTestId(PROVIDER_DISCLOSURE_SCREEN_TEST_ID)).toBeNull();
      view.unmount();
    }
  });
});
