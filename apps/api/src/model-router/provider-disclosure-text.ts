import { createHash } from 'node:crypto';
import type { BrainProvider } from './brain-provider';

/**
 * INTEL-SEMANTIC-REVIEW-01 ARC 1, G2 Final Acceptance Directions (2026-12-15), item AI-01 (QAN-BL-AI-01) — the ONE place, on
 * the API, where the words of the three PROVIDER DISCLOSURES are written: the reply, the Shared World and the Public World.
 *
 * STATUS: APPROVED — Arabic and English, verbatim — by the Product Owner ("ANDEEL — AI-01 Disclosure Approval & Stage 1
 * Closure", 2026-12-17; A-02 without «عند توفرها» / "once they are available": calls are available). Migration 0269 records
 * the approval (the two SHA-256 and the providers) and installs these texts as current, and enforcement stays OFF: until an
 * operator starts a service's enforcement (disclosure_private.start_enforcement_v1, a separate later decision), every person
 * is in the transition - covered, nothing shown, nothing asked - so installing the texts changes no conversation. Changing
 * one character is a new version, never an edit.
 *
 * Each text is its title, a blank line, then its paragraphs separated by blank lines (the COGNITIVE_ANALYSIS_V1 form, so the
 * phone's consent-text presentation shows it unchanged). Each names exactly the providers its path sends data to, as the code
 * selects them (`MODEL_PROVIDER`: OpenAI or DeepSeek, model-router/brain-provider.ts), and says what is sent; it claims no
 * retention, training or deletion term the server does not carry out. The sentence on deletion repeats the approved
 * COGNITIVE_ANALYSIS_V1 sentence's claim (ANDEEL cannot directly delete what was already sent).
 *
 * ANDEEL FULL IDENTITY MIGRATION-01 (decision D-1, 2026-12-19): the current versions are the brand-only V2 of each, installed by
 * migration 0280 - the approved V1 words with the brand rule applied and nothing else changed (enforcement stays OFF).
 *
 * The buttons are not written here: they REUSE the approved DEC-01 labels «أوافق» / "I agree" and «لا أوافق الآن» / "Not now".
 */
export type ProviderDisclosureService = 'REPLY' | 'SHARED_WORLD' | 'PUBLIC_WORLD';

export const PROVIDER_DISCLOSURE_COPY_GATE = {
  status: 'APPROVED (Arabic and English) — Product Copy Gate (ISR-01 AI-01, the Product Owner 2026-12-17); installed by 0269, NOT enforced',
  proposed: [],
  approved: ['A-01', 'A-02', 'A-03', 'A-04', 'A-05', 'A-06', 'A-07', 'A-08', 'A-09', 'A-10'],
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

const DELETION: ProviderDisclosureRow['ar'] = 'لا يستطيع أنديل حذف ما سبق إرساله إليها مباشرةً.';
const DELETION_EN = 'ANDEEL cannot directly delete what has already been sent there.';

export const PROVIDER_DISCLOSURE_TEXTS: Readonly<Record<ProviderDisclosureService, ProviderDisclosureText>> = Object.freeze({
  REPLY: Object.freeze({
    service: 'REPLY', version: 'PROVIDER_DISCLOSURE_REPLY_V2', providers: Object.freeze(['DEEPSEEK', 'OPENAI'] as const),
    rows: Object.freeze([
      { id: 'A-01', ar: 'ردود أنديل', en: 'ANDEEL\'s replies' },
      {
        id: 'A-02',
        ar: 'لكي يكتب أنديل ردوده في المحادثات المكتوبة والصوتية، وفي المكالمات، تُرسل رسالتك، أو كلامك بعد تحويله إلى نص، مع جزء من المحادثة وما يعرفه أنديل عنك مما يساعده على الرد، إلى OpenAI أو DeepSeek بحسب النموذج المستخدم.',
        en: 'So that ANDEEL can write its replies in written and voice conversations, and in calls, your message, or your speech once turned into text, is sent to OpenAI or DeepSeek, depending on the model in use, together with part of the conversation and what ANDEEL knows about you that helps it reply.',
      },
      { id: 'A-03', ar: DELETION, en: DELETION_EN },
      { id: 'A-04', ar: 'دون موافقتك، لا يستطيع أنديل كتابة ردوده.', en: 'Without your consent, ANDEEL cannot write its replies.' },
    ]),
  }),
  SHARED_WORLD: Object.freeze({
    service: 'SHARED_WORLD', version: 'PROVIDER_DISCLOSURE_SHARED_WORLD_V2', providers: Object.freeze(['DEEPSEEK', 'OPENAI'] as const),
    rows: Object.freeze([
      { id: 'A-05', ar: 'أنديل في العالم المشترك', en: 'ANDEEL in Shared World' },
      {
        id: 'A-06',
        ar: 'لكي يفهم أنديل ما يُكتب في العالم المشترك وينظمه ويرد فيه، تُرسل رسائل أعضائه وأسماؤهم، وما يعرفه أنديل عن هذا العالم، وما سمح أعضاؤه بمشاركته فيه، إلى OpenAI أو DeepSeek بحسب النموذج المستخدم.',
        en: 'So that ANDEEL can understand, organise and reply to what is written in a Shared World, its members\' messages and names, what ANDEEL knows about that World and what its members allowed to be shared there are sent to OpenAI or DeepSeek, depending on the model in use.',
      },
      { id: 'A-07', ar: DELETION, en: DELETION_EN },
    ]),
  }),
  PUBLIC_WORLD: Object.freeze({
    service: 'PUBLIC_WORLD', version: 'PROVIDER_DISCLOSURE_PUBLIC_WORLD_V2', providers: Object.freeze(['DEEPSEEK', 'OPENAI'] as const),
    rows: Object.freeze([
      { id: 'A-08', ar: 'أنديل في العالم العام', en: 'ANDEEL in Public World' },
      {
        id: 'A-09',
        ar: 'لكي يفهم أنديل ما يُنشر في العالم العام ويرد في نقاشاته عندما يُطلب منه ذلك، يُرسل نص ما تنشره فيه وما تكتبه عنه، والنقاش الذي يُطلب منه الرد فيه مع موضوعه، إلى OpenAI أو DeepSeek بحسب النموذج المستخدم.',
        en: 'So that ANDEEL can understand what is published in Public World and reply in its discussions when asked, the text of what you publish there and what you write about it, and the discussion it is asked to reply in, with its topic, are sent to OpenAI or DeepSeek, depending on the model in use.',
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
