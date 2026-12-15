import { createHash } from 'node:crypto';
import type { BrainProvider } from './brain-provider';

/**
 * INTEL-SEMANTIC-REVIEW-01 ARC 1, G2 Final Acceptance Directions (2026-12-15), item AI-01 (QAN-BL-AI-01) — the ONE place, on
 * the API, where the words of the three PROVIDER DISCLOSURES are written: the reply, the Shared World and the Public World.
 *
 * STATUS: PROPOSED — Arabic and English — for the Product Owner's verbatim approval (Product Copy Gate). Not approved, NOT
 * installed: migration 0265 creates the catalogue EMPTY and refuses any text without its approved digests, so nothing here is
 * shown or enforced. After approval, a small install migration records the approval (the two SHA-256 and the providers) and
 * installs the approved text as current, as 0261 did for VOICE_RECORDING_V5; this file then says APPROVED. Changing one
 * character is a new version, never an edit.
 *
 * Each text is its title, a blank line, then its paragraphs separated by blank lines (the COGNITIVE_ANALYSIS_V1 form, so the
 * phone's consent-text presentation shows it unchanged). Each names exactly the providers its path sends data to, as the code
 * selects them (`MODEL_PROVIDER`: OpenAI or DeepSeek, model-router/brain-provider.ts), and says what is sent; it claims no
 * retention, training or deletion term the server does not carry out. The sentence on deletion repeats the approved
 * COGNITIVE_ANALYSIS_V1 sentence's claim (QANDEEL cannot directly delete what was already sent).
 *
 * The buttons are not written here: they REUSE the approved DEC-01 labels «أوافق» / "I agree" and «لا أوافق الآن» / "Not now".
 */
export type ProviderDisclosureService = 'REPLY' | 'SHARED_WORLD' | 'PUBLIC_WORLD';

export const PROVIDER_DISCLOSURE_COPY_GATE = {
  status: 'PROPOSED (Arabic and English) — Product Copy Gate (ISR-01 AI-01, 2026-12-15); not approved, not installed',
  proposed: ['A-01', 'A-02', 'A-03', 'A-04', 'A-05', 'A-06', 'A-07', 'A-08', 'A-09', 'A-10'],
  approved: [],
  /** DEC-01, reused unchanged. */
  reusedButtons: ['accept', 'decline'],
} as const;

export interface ProviderDisclosureRow { readonly id: string; readonly ar: string; readonly en: string }

export interface ProviderDisclosureText {
  readonly service: ProviderDisclosureService;
  readonly version: string;
  /** The providers the text names, as the API knows them (the coverage check's vocabulary). */
  readonly providers: readonly BrainProvider[];
  /** The title first, then the paragraphs. */
  readonly rows: ReadonlyArray<ProviderDisclosureRow>;
}

const DELETION: ProviderDisclosureRow['ar'] = 'لا يستطيع قنديل حذف ما سبق إرساله إليها مباشرةً.';
const DELETION_EN = 'QANDEEL cannot directly delete what has already been sent there.';

export const PROVIDER_DISCLOSURE_TEXTS: Readonly<Record<ProviderDisclosureService, ProviderDisclosureText>> = Object.freeze({
  REPLY: Object.freeze({
    service: 'REPLY', version: 'PROVIDER_DISCLOSURE_REPLY_V1', providers: Object.freeze(['DEEPSEEK', 'OPENAI'] as const),
    rows: Object.freeze([
      { id: 'A-01', ar: 'ردود قنديل', en: 'QANDEEL\'s replies' },
      {
        id: 'A-02',
        ar: 'لكي يكتب قنديل ردوده في المحادثات المكتوبة والصوتية، وفي المكالمات عند توفرها، تُرسل رسالتك، أو كلامك بعد تحويله إلى نص، مع جزء من المحادثة وما يعرفه قنديل عنك مما يساعده على الرد، إلى OpenAI أو DeepSeek بحسب النموذج المستخدم.',
        en: 'So that QANDEEL can write its replies in written and voice conversations, and in calls once they are available, your message, or your speech once turned into text, is sent to OpenAI or DeepSeek, depending on the model in use, together with part of the conversation and what QANDEEL knows about you that helps it reply.',
      },
      { id: 'A-03', ar: DELETION, en: DELETION_EN },
      { id: 'A-04', ar: 'دون موافقتك، لا يستطيع قنديل كتابة ردوده.', en: 'Without your consent, QANDEEL cannot write its replies.' },
    ]),
  }),
  SHARED_WORLD: Object.freeze({
    service: 'SHARED_WORLD', version: 'PROVIDER_DISCLOSURE_SHARED_WORLD_V1', providers: Object.freeze(['DEEPSEEK', 'OPENAI'] as const),
    rows: Object.freeze([
      { id: 'A-05', ar: 'قنديل في العالم المشترك', en: 'QANDEEL in Shared World' },
      {
        id: 'A-06',
        ar: 'لكي يفهم قنديل ما يُكتب في العالم المشترك وينظمه ويرد فيه، تُرسل رسائل أعضائه وأسماؤهم، وما يعرفه قنديل عن هذا العالم، وما سمح أعضاؤه بمشاركته فيه، إلى OpenAI أو DeepSeek بحسب النموذج المستخدم.',
        en: 'So that QANDEEL can understand, organise and reply to what is written in a Shared World, its members\' messages and names, what QANDEEL knows about that World and what its members allowed to be shared there are sent to OpenAI or DeepSeek, depending on the model in use.',
      },
      { id: 'A-07', ar: DELETION, en: DELETION_EN },
    ]),
  }),
  PUBLIC_WORLD: Object.freeze({
    service: 'PUBLIC_WORLD', version: 'PROVIDER_DISCLOSURE_PUBLIC_WORLD_V1', providers: Object.freeze(['DEEPSEEK', 'OPENAI'] as const),
    rows: Object.freeze([
      { id: 'A-08', ar: 'قنديل في العالم العام', en: 'QANDEEL in Public World' },
      {
        id: 'A-09',
        ar: 'لكي يفهم قنديل ما يُنشر في العالم العام ويرد في نقاشاته عندما يُطلب منه ذلك، يُرسل نص ما تنشره فيه وما تكتبه عنه، والنقاش الذي يُطلب منه الرد فيه مع موضوعه، إلى OpenAI أو DeepSeek بحسب النموذج المستخدم.',
        en: 'So that QANDEEL can understand what is published in Public World and reply in its discussions when asked, the text of what you publish there and what you write about it, and the discussion it is asked to reply in, with its topic, are sent to OpenAI or DeepSeek, depending on the model in use.',
      },
      { id: 'A-10', ar: DELETION, en: DELETION_EN },
    ]),
  }),
});

/** The catalogue form of a text: its rows joined by blank lines (UTF-8, LF, no final newline). */
export function providerDisclosureTextOf(text: ProviderDisclosureText, language: 'ar' | 'en'): string {
  return text.rows.map((row) => row[language]).join('\n\n');
}

/** The SHA-256 (hex) of a text in one language: what an approval records and the install migration's guard pins. */
export function providerDisclosureDigest(text: ProviderDisclosureText, language: 'ar' | 'en'): string {
  return createHash('sha256').update(providerDisclosureTextOf(text, language), 'utf8').digest('hex');
}
