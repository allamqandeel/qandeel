/**
 * INTEL-SEMANTIC-REVIEW-01 ARC 1, G2 Final Acceptance Directions (2026-12-15), item AI-01 (QAN-BL-AI-01) — the ONE place, on
 * the phone, where the words of the three PROVIDER DISCLOSURES are written: the reply, the Shared World and the Public World.
 *
 * STATUS: APPROVED — Arabic and English, verbatim — by the Product Owner (2026-12-17). Installed by migration 0269 with
 * enforcement OFF (the server serves no text and asks nothing until a service's enforcement is started), and NOT wired: no
 * surface composes ProviderDisclosureScreen. The texts are byte-equal to the API's (apps/api/src/model-router/provider-disclosure-text.ts);
 * database/verify-migration-0265.mjs compares the two by SHA-256. Changing one character is a new version, never an edit.
 *
 * ANDEEL FULL IDENTITY MIGRATION-01 (decision D-1, 2026-12-19): the current versions are the brand-only V2 of each, installed by
 * migration 0280 - the approved V1 words with the brand rule applied and nothing else changed (enforcement stays OFF).
 *
 * The screen shows a served text ONLY when it is byte-equal to the text known here for that version: the server serves what
 * the catalogue holds, and nothing unapproved can be installed (0265's guard), so a mismatch shows nothing.
 *
 * The buttons are not written here: they REUSE the approved DEC-01 labels (consent-copy.ts `COGNITIVE_CONSENT_BUTTONS`).
 */
import type { ChromeLanguage } from '../orientation-chrome';

export type ProviderDisclosureService = 'REPLY' | 'SHARED_WORLD' | 'PUBLIC_WORLD';

export const PROVIDER_DISCLOSURE_COPY_GATE = {
  status: 'APPROVED (Arabic and English) — Product Copy Gate (ISR-01 AI-01, the Product Owner 2026-12-17); installed by 0269, NOT enforced, not wired',
  proposed: [],
  approved: ['A-01', 'A-02', 'A-03', 'A-04', 'A-05', 'A-06', 'A-07', 'A-08', 'A-09', 'A-10'],
  /** DEC-01, reused unchanged. */
  reusedButtons: ['accept', 'decline'],
} as const;

interface Row { readonly id: string; readonly ar: string; readonly en: string }
export interface ProviderDisclosureCopyText {
  readonly service: ProviderDisclosureService;
  readonly version: string;
  /** The title first, then the paragraphs. */
  readonly rows: readonly Row[];
}

const DELETION = { ar: 'لا يستطيع أنديل حذف ما سبق إرساله إليها مباشرةً.', en: 'ANDEEL cannot directly delete what has already been sent there.' };

export const PROVIDER_DISCLOSURE_COPY: Readonly<Record<ProviderDisclosureService, ProviderDisclosureCopyText>> = Object.freeze({
  REPLY: Object.freeze({
    service: 'REPLY', version: 'PROVIDER_DISCLOSURE_REPLY_V2',
    rows: Object.freeze([
      { id: 'A-01', ar: 'ردود أنديل', en: 'ANDEEL\'s replies' },
      {
        id: 'A-02',
        ar: 'لكي يكتب أنديل ردوده في المحادثات المكتوبة والصوتية، وفي المكالمات، تُرسل رسالتك، أو كلامك بعد تحويله إلى نص، مع جزء من المحادثة وما يعرفه أنديل عنك مما يساعده على الرد، إلى OpenAI أو DeepSeek بحسب النموذج المستخدم.',
        en: 'So that ANDEEL can write its replies in written and voice conversations, and in calls, your message, or your speech once turned into text, is sent to OpenAI or DeepSeek, depending on the model in use, together with part of the conversation and what ANDEEL knows about you that helps it reply.',
      },
      { id: 'A-03', ...DELETION },
      { id: 'A-04', ar: 'دون موافقتك، لا يستطيع أنديل كتابة ردوده.', en: 'Without your consent, ANDEEL cannot write its replies.' },
    ]),
  }),
  SHARED_WORLD: Object.freeze({
    service: 'SHARED_WORLD', version: 'PROVIDER_DISCLOSURE_SHARED_WORLD_V2',
    rows: Object.freeze([
      { id: 'A-05', ar: 'أنديل في العالم المشترك', en: 'ANDEEL in Shared World' },
      {
        id: 'A-06',
        ar: 'لكي يفهم أنديل ما يُكتب في العالم المشترك وينظمه ويرد فيه، تُرسل رسائل أعضائه وأسماؤهم، وما يعرفه أنديل عن هذا العالم، وما سمح أعضاؤه بمشاركته فيه، إلى OpenAI أو DeepSeek بحسب النموذج المستخدم.',
        en: 'So that ANDEEL can understand, organise and reply to what is written in a Shared World, its members\' messages and names, what ANDEEL knows about that World and what its members allowed to be shared there are sent to OpenAI or DeepSeek, depending on the model in use.',
      },
      { id: 'A-07', ...DELETION },
    ]),
  }),
  PUBLIC_WORLD: Object.freeze({
    service: 'PUBLIC_WORLD', version: 'PROVIDER_DISCLOSURE_PUBLIC_WORLD_V2',
    rows: Object.freeze([
      { id: 'A-08', ar: 'أنديل في العالم العام', en: 'ANDEEL in Public World' },
      {
        id: 'A-09',
        ar: 'لكي يفهم أنديل ما يُنشر في العالم العام ويرد في نقاشاته عندما يُطلب منه ذلك، يُرسل نص ما تنشره فيه وما تكتبه عنه، والنقاش الذي يُطلب منه الرد فيه مع موضوعه، إلى OpenAI أو DeepSeek بحسب النموذج المستخدم.',
        en: 'So that ANDEEL can understand what is published in Public World and reply in its discussions when asked, the text of what you publish there and what you write about it, and the discussion it is asked to reply in, with its topic, are sent to OpenAI or DeepSeek, depending on the model in use.',
      },
      { id: 'A-10', ...DELETION },
    ]),
  }),
});

/** The catalogue form of a text in one language: its rows joined by blank lines (no final newline). */
export function providerDisclosureText(service: ProviderDisclosureService, language: ChromeLanguage): string {
  return PROVIDER_DISCLOSURE_COPY[service].rows.map((row) => row[language]).join('\n\n');
}

/** The served text, only when it is the text known here for that service and version; otherwise null (nothing is shown). */
export function knownProviderDisclosureText(
  service: ProviderDisclosureService, served: { readonly version: string; readonly ar: string; readonly en: string }, language: ChromeLanguage,
): string | null {
  const known = PROVIDER_DISCLOSURE_COPY[service];
  if (served.version !== known.version) return null;
  if (served.ar !== providerDisclosureText(service, 'ar') || served.en !== providerDisclosureText(service, 'en')) return null;
  return language === 'ar' ? served.ar : served.en;
}
