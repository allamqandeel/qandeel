/**
 * ISR-01 (DEC-01) — the consent's approved words and its transport.
 *
 *   - the two button labels in the mobile copy are BYTE-EQUAL to the approved files in
 *     docs/e2e/intel-semantic-review-01/consent/ (read here from disk, each checked against SHA256SUMS first);
 *   - splitting the approved text into its title and paragraphs for presentation loses and adds nothing;
 *   - the transport decodes STRICTLY and sends no user id; each act is one request with its command identity only.
 */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

import { UnderstandingApiClient, type RuntimeHttpFetch } from '../../runtime-entry';
import { COGNITIVE_CONSENT_BUTTONS, cognitiveConsentCopy, consentTextParts } from '..';
import { COGNITIVE_CONSENT_COPY_GATE } from '../consent-copy';

const CONSENT_DIR = resolve(__dirname, '../../../../../docs/e2e/intel-semantic-review-01/consent');
const SUMS = new Map(readFileSync(join(CONSENT_DIR, 'SHA256SUMS'), 'utf8').split('\n').filter(Boolean)
  .map((line) => { const [digest, name] = line.trim().split(/ [ *]/u); return [name, digest] as const; }));
/** An approved file as bytes, refused unless it matches SHA256SUMS. */
function approved(name: string): Buffer {
  const bytes = readFileSync(join(CONSENT_DIR, name));
  expect(createHash('sha256').update(bytes).digest('hex')).toBe(SUMS.get(name));
  return bytes;
}

describe('ISR-01 consent — approved words', () => {
  it.each([
    ['ar', 'accept', 'COGNITIVE_ANALYSIS_V1.button-accept.ar.txt'],
    ['ar', 'decline', 'COGNITIVE_ANALYSIS_V1.button-decline.ar.txt'],
    ['en', 'accept', 'COGNITIVE_ANALYSIS_V1.button-accept.en.txt'],
    ['en', 'decline', 'COGNITIVE_ANALYSIS_V1.button-decline.en.txt'],
  ] as const)('%s %s: byte-equal to %s', (language, key, file) => {
    const bytes = approved(file);
    expect(Buffer.from(COGNITIVE_CONSENT_BUTTONS[language][key], 'utf8').equals(bytes)).toBe(true);
    expect(cognitiveConsentCopy(language)[key]).toBe(COGNITIVE_CONSENT_BUTTONS[language][key]);
  });

  it.each(['ar', 'en'] as const)('%s: the approved text splits into a title and four paragraphs, and joins back byte for byte', (language) => {
    const text = approved(`COGNITIVE_ANALYSIS_V1.${language}.txt`).toString('utf8');
    const { title, paragraphs } = consentTextParts(text);
    expect(paragraphs).toHaveLength(4);
    expect(title.length).toBeGreaterThan(0);
    expect(Buffer.from([title, ...paragraphs].join('\n\n'), 'utf8').equals(approved(`COGNITIVE_ANALYSIS_V1.${language}.txt`))).toBe(true);
    expect([title, ...paragraphs].every((part) => part.trim() === part && part.length > 0)).toBe(true);
  });

  it('the copy writes no part of the consent text itself', () => {
    const text = `${approved('COGNITIVE_ANALYSIS_V1.ar.txt').toString('utf8')}\n${approved('COGNITIVE_ANALYSIS_V1.en.txt').toString('utf8')}`;
    for (const language of ['ar', 'en'] as const) {
      const copy = cognitiveConsentCopy(language);
      const words = Object.values(copy).map((value) => (typeof value === 'function' ? value('DAY') : value)) as string[];
      for (const consentLine of text.split('\n').filter((line) => line.length > 40)) expect(words).not.toContain(consentLine);
    }
  });
});

// ISR-01 ARC 1 G2 Closure (DEC-22, PO Final Decisions & G2 Closure Directions, 2026-12-15, §1): the Product Copy Gate of
// the management words - the Arabic of rows 8-29 APPROVED verbatim (19, 22 and 28 as amended); the English PROPOSED.
describe('ISR-01 DEC-22 — the management words: Arabic APPROVED, English PROPOSED', () => {
  const APPROVED_AR = [
    'التحليل يعمل بموافقتك.',
    'التحليل متوقف مؤقتًا. ما زال قنديل يستخدم المعرفة الموجودة.',
    'لم توافق على التحليل.',
    'تغيّر نص الموافقة. التحليل متوقف حتى توافق على النص الجديد.',
    'سحبت موافقتك. توقف التحليل واستخدام المعرفة، وستُحذف المعرفة في {اليوم} ما لم تجدد موافقتك.',
    'سحبت موافقتك. يجري حذف المعرفة الآن.',
    'سحبت موافقتك، وحُذفت المعرفة.',
    'سحبت موافقتك. توقف استخدام المعرفة، وتعذّر إكمال حذفها.',
    'إيقاف التحليل مؤقتًا',
    'استئناف التحليل',
    'سحب الموافقة',
    'حذف المعرفة التي كوّنها قنديل عنك الآن',
    'سيتوقف التحليل واستخدام المعرفة فورًا، وتُحذف المعرفة خلال 30 يومًا ما لم تجدد موافقتك.',
    'سحب الموافقة',
    'ستُسحب موافقتك وتُحذف المعرفة التي كوّنها قنديل عنك. تبقى محادثاتك وما طلبت منه صراحةً أن يتذكره. لا يمكن التراجع عن الحذف.',
    'حذف',
    'لدى قنديل معرفة كوّنها من محادثاتك.',
    'يجري حذف المعرفة الآن.',
    'حُذفت المعرفة.',
    'توقف استخدام المعرفة، وتعذّر إكمال حذفها.',
    'ستُحذف المعرفة التي كوّنها قنديل عنك. تبقى محادثاتك وما طلبت منه صراحةً أن يتذكره. لا يمكن التراجع عن الحذف.',
    'التحليل متوقف مؤقتًا، وتغيّر نص الموافقة. لاستئناف التحليل وافق على النص الجديد.',
  ];
  const shown = (language: 'ar' | 'en', key: string): string => {
    const value = (cognitiveConsentCopy(language) as unknown as Record<string, string | ((day: string) => string)>)[key];
    return typeof value === 'function' ? value(language === 'ar' ? '{اليوم}' : '{day}') : value;
  };

  it('the Arabic of rows 8-29 is the APPROVED wording, verbatim, in DEC-22 order', () => {
    const keys = Object.entries(COGNITIVE_CONSENT_COPY_GATE.dec22Rows).sort(([, a], [, b]) => a - b).map(([key]) => key);
    expect(Object.values(COGNITIVE_CONSENT_COPY_GATE.dec22Rows).sort((a, b) => a - b)).toEqual(Array.from({ length: 22 }, (_, i) => 8 + i));
    expect(keys.map((key) => shown('ar', key))).toEqual(APPROVED_AR);
  });

  // ISR-01 ARC 1 G2 Closure (the PO, 2026-12-15: "All 31 English DEC-22 strings are APPROVED verbatim"): both languages APPROVED.
  it('the gate: Arabic APPROVED (its source named), English APPROVED - no row left PROPOSED; the three amended rows named', () => {
    expect(COGNITIVE_CONSENT_COPY_GATE.approvedSource).toBe('PO Final Decisions & G2 Closure Directions, 2026-12-15');
    expect(COGNITIVE_CONSENT_COPY_GATE.status).toMatch(/^ARABIC APPROVED .* ENGLISH APPROVED \(PO, 2026-12-15; DEC-22 English, verbatim\) — Product Copy Gate$/u);
    expect(COGNITIVE_CONSENT_COPY_GATE.englishApproved).toEqual(COGNITIVE_CONSENT_COPY_GATE.arabicApproved);
    expect(COGNITIVE_CONSENT_COPY_GATE.englishProposed).toEqual([]);
    expect(Object.keys(COGNITIVE_CONSENT_COPY_GATE.dec22Rows)).toEqual([...COGNITIVE_CONSENT_COPY_GATE.arabicApproved]);
    expect(COGNITIVE_CONSENT_COPY_GATE.amended.map((key) => COGNITIVE_CONSENT_COPY_GATE.dec22Rows[key])).toEqual([19, 22, 28]);
    // Every word of the screen is gated: the new rows, the two DEC-01 buttons, the two reused rows.
    expect(Object.keys(cognitiveConsentCopy('en')).sort()).toEqual([...COGNITIVE_CONSENT_COPY_GATE.arabicApproved, ...COGNITIVE_CONSENT_COPY_GATE.approved, ...COGNITIVE_CONSENT_COPY_GATE.reused].sort());
    for (const key of COGNITIVE_CONSENT_COPY_GATE.englishApproved) expect(shown('en', key).trim()).not.toBe('');
  });

  it('the English of the amended rows follows the amended Arabic: "the knowledge QANDEEL formed about you", no "all"', () => {
    expect(shown('en', 'erase')).toBe('Delete the knowledge QANDEEL formed about you now');
    for (const key of ['eraseConfirmBody', 'eraseNeverGrantedConfirmBody']) {
      expect(shown('en', key)).toMatch(/the knowledge QANDEEL formed about you will be deleted/iu);
      expect(shown('en', key)).not.toMatch(/\ball\b|\bnow\b/iu);
    }
  });
});

const AR = 'عنوان\n\nفقرة أولى';
const EN = 'Title\n\nFirst paragraph';
const digest = (t: string) => createHash('sha256').update(t, 'utf8').digest('hex');
const VIEW = {
  consentState: 'NOT_GRANTED', grantedVersion: null, currentVersion: 'COGNITIVE_ANALYSIS_V1', understandingActive: false, knowledgeInUse: false,
  erasureDueAt: null, erasure: null, askNow: true, hasUnderstanding: false,
  text: { version: 'COGNITIVE_ANALYSIS_V1', ar: AR, en: EN, arSha256: digest(AR), enSha256: digest(EN) },
};
const C = '22222222-2222-4222-8222-222222222222';

function client(answer: { status: number; body?: unknown } | 'THROW') {
  const requests: { url: string; method?: string; body?: string }[] = [];
  const fetch: RuntimeHttpFetch = async (url, init) => {
    requests.push({ url, method: init?.method, body: init?.body });
    if (answer === 'THROW') throw new Error('offline');
    return { ok: answer.status >= 200 && answer.status < 300, status: answer.status, json: async () => answer.body };
  };
  return { requests, api: new UnderstandingApiClient({ baseUrl: 'https://api.example.test/v1', fetch }) };
}

describe('ISR-01 consent — the transport', () => {
  it('reads the view, the text untouched', async () => {
    const { api, requests } = client({ status: 200, body: VIEW });
    await expect(api.readConsent()).resolves.toEqual({ kind: 'READ', view: {
      state: 'NOT_GRANTED', grantedVersion: null, currentVersion: 'COGNITIVE_ANALYSIS_V1', understandingActive: false, knowledgeInUse: false,
      erasureDueAt: null, erasure: null, askNow: true, hasUnderstanding: false, text: { version: 'COGNITIVE_ANALYSIS_V1', ar: AR, en: EN },
    } });
    expect(requests).toEqual([{ url: 'https://api.example.test/v1/understanding/consent', method: 'GET', body: undefined }]);
  });

  it('the transition: no text, nobody asked; whether understanding is held (DEC-17)', async () => {
    const read = await client({ status: 200, body: { ...VIEW, consentState: 'GATE_NOT_INSTALLED', currentVersion: null, askNow: false, text: null, hasUnderstanding: true } }).api.readConsent();
    expect(read.kind === 'READ' && read.view.text === null && !read.view.askNow && read.view.hasUnderstanding).toBe(true);
  });

  it.each([
    ['an extra field', { ...VIEW, userId: 'x' }],
    ['a missing field', (({ askNow, ...rest }) => rest)(VIEW)],
    ['an unknown state', { ...VIEW, consentState: 'MAYBE' }],
    ['asked without a text', { ...VIEW, currentVersion: null, text: null }],
    ['a text of another version', { ...VIEW, text: { ...VIEW.text, version: 'COGNITIVE_ANALYSIS_V2' } }],
    ['a text field too many', { ...VIEW, text: { ...VIEW.text, epoch: 3 } }],
    ['an empty text', { ...VIEW, text: { ...VIEW.text, ar: '  ' } }],
    ['a malformed digest', { ...VIEW, text: { ...VIEW.text, arSha256: 'x' } }],
    ['an unknown erasure', { ...VIEW, erasure: 'GONE' }],
    ['a malformed due date', { ...VIEW, erasureDueAt: 'tomorrow' }],
    // ISR-01 (0257, DEC-17): whether understanding is held is a boolean, always present.
    ['a missing hasUnderstanding', (({ hasUnderstanding, ...rest }) => rest)(VIEW)],
    ['a mistyped hasUnderstanding', { ...VIEW, hasUnderstanding: 'yes' }],
  ])('refuses %s', async (_, body) => {
    await expect(client({ status: 200, body }).api.readConsent()).resolves.toEqual({ kind: 'UNAVAILABLE' });
  });

  it('acts: one request each, the command identity (and the version shown) and nothing else', async () => {
    const granted = client({ status: 200, body: { outcome: 'GRANTED' } });
    await expect(granted.api.grantConsent(C, 'COGNITIVE_ANALYSIS_V1')).resolves.toBe('GRANTED');
    expect(granted.requests).toEqual([{ url: 'https://api.example.test/v1/understanding/consent/grant', method: 'POST',
      body: JSON.stringify({ commandId: C, version: 'COGNITIVE_ANALYSIS_V1' }) }]);
    for (const [act, outcome] of [['pause', 'PAUSED'], ['resume', 'RESUMED'], ['withdraw', 'WITHDRAWN'], ['erase', 'ERASED'], ['erase', 'ERASING']] as const) {
      const c = client({ status: 200, body: { outcome } });
      await expect(c.api.consentAct(act, C)).resolves.toBe(outcome);
      expect(c.requests).toEqual([{ url: `https://api.example.test/v1/understanding/consent/${act}`, method: 'POST', body: JSON.stringify({ commandId: C }) }]);
    }
    const deferred = client({ status: 200, body: { outcome: 'DEFERRED' } });
    await expect(deferred.api.deferConsent('COGNITIVE_ANALYSIS_V1')).resolves.toBe('DEFERRED');
    expect(deferred.requests[0]?.body).toBe(JSON.stringify({ version: 'COGNITIVE_ANALYSIS_V1' }));
  });

  it('an act: 400 is a spent command (CONFLICT); no answer, an unknown outcome or another act\'s outcome is FAILED', async () => {
    await expect(client({ status: 400, body: { outcome: 'INVALID_REQUEST' } }).api.consentAct('pause', C)).resolves.toBe('CONFLICT');
    await expect(client('THROW').api.consentAct('pause', C)).resolves.toBe('FAILED');
    await expect(client({ status: 503, body: {} }).api.consentAct('withdraw', C)).resolves.toBe('FAILED');
    await expect(client({ status: 200, body: { outcome: 'RESUMED' } }).api.consentAct('pause', C)).resolves.toBe('FAILED');
    await expect(client({ status: 200, body: { outcome: 'ERASED', extra: 1 } }).api.consentAct('erase', C)).resolves.toBe('FAILED');
    // ISR-01 (0257): NOT_GRANTED is no longer an erase answer (DEC-17); VERSION_NOT_CURRENT is a typed resume answer (DEC-19).
    await expect(client({ status: 200, body: { outcome: 'NOT_GRANTED' } }).api.consentAct('erase', C)).resolves.toBe('FAILED');
    await expect(client({ status: 200, body: { outcome: 'VERSION_NOT_CURRENT' } }).api.consentAct('resume', C)).resolves.toBe('VERSION_NOT_CURRENT');
    await expect(client({ status: 200, body: { outcome: 'GRANTED' } }).api.grantConsent('not-a-command', 'COGNITIVE_ANALYSIS_V1')).resolves.toBe('FAILED');
  });
});
