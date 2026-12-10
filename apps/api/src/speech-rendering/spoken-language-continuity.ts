import type { ReplyLanguage } from '../interaction-preferences/interaction-preferences.types';
import { isLanguageTag, languageName, type SpeechPerformance } from './speech-performance';

/**
 * RECOVERY-01 Task 10 (QRE-02 Correction Round 01, Workstream A) — the spoken language IN EFFECT in a conversation.
 *
 * QRE-02 established the defect: the voice's linguistic identity was decided afresh for every reply from the brain's
 * per-reply `[[speech:LANGUAGE | …]]` line alone. Deep in a conversation the brain stops writing that line; the reply then
 * reached the speech provider with the "language and dialect of the text" identity and the provider chose the accent by
 * itself, differently from one reply to the next (the same Egyptian sentence was heard once Egyptian, once Gulf).
 *
 * The correction is a piece of conversation state, not a louder instruction:
 *   - the language the brain DECLARES for a reply becomes the conversation's spoken language (its own understanding of
 *     what the person asked for, or of the language it chose to answer in);
 *   - a reply that declares nothing is spoken in the language in effect — an omitted line never resets it;
 *   - before anything was declared, the person's durable reply-language preference (the approved, confirmed mechanism)
 *     is what is in effect; with neither, nothing is (the identity follows the text, as before);
 *   - a later declaration replaces it, so an intentional change of language or dialect is followed at once;
 *   - the brain is told, in one line, which language is in effect, so its words and its voice stay one decision.
 *
 * Only the LANGUAGE is carried. The performance direction (tone, pace, feeling) stays the brain's fresh note for each
 * reply and is never carried over, replaced or invented here. Kept per conversation, in this process, bounded and
 * expiring: it survives a call's reconnection (the same conversation), and it is not a durable preference — nothing is
 * stored, shown or remembered beyond the conversation's own activity.
 */

/** The durable reply-language preference as a language tag for the voice; null when the person declared none. */
export function spokenLanguageOfPreference(replyLanguage: ReplyLanguage): string | null {
  switch (replyLanguage) {
    case 'EGYPTIAN_ARABIC': return 'ar-EG';
    case 'MODERN_STANDARD_ARABIC': return 'ar';
    case 'LEVANTINE_ARABIC': return 'ar-LB';
    case 'GULF_ARABIC': return 'ar-SA';
    case 'MAGHREBI_ARABIC': return 'ar-MA';
    case 'ENGLISH': return 'en';
    default: return null;
  }
}

/** How the language in effect is named to the brain: `ar-EG (Egyptian Arabic)`. */
export function describeSpokenLanguage(tag: string): string {
  const lower = tag.toLowerCase();
  const name = lower === 'ar-eg' || lower === 'arz' || lower === 'arz-eg' ? 'Egyptian Arabic' : languageName(tag);
  return name === null ? tag : `${tag} (${name})`;
}

/**
 * The one line a spoken reply's guidance ends with while a language is in effect (Copy row TM-05, PROPOSED in the QRE-02
 * correction report). It states the state and how the brain changes it; it does not demand a marker on every reply.
 */
export function spokenLanguageInEffectLine(tag: string): string {
  return `Your voice in this conversation is currently speaking ${describeSpokenLanguage(tag)}, and it keeps doing so on every reply until you declare another LANGUAGE in a [[speech:LANGUAGE | DIRECTION]] line. Keep writing in that language and dialect unless the person asks for a different one; if you do change the language or dialect you write in, declare the new one in that reply.`;
}

/** The guidance with the language-in-effect line appended (unchanged when nothing is in effect). */
export function withSpokenLanguageInEffect(guidance: string, tag: string | null): string {
  return tag === null ? guidance : `${guidance}\n\n${spokenLanguageInEffectLine(tag)}`;
}

/** A reply's performance spoken in the language in effect when the brain declared none; its directions are untouched. */
export function inEffectPerformance(performance: SpeechPerformance, inEffect: string | null): SpeechPerformance {
  return performance.language !== null || inEffect === null ? performance : { ...performance, language: inEffect };
}

interface Entry { language: string; touchedAt: number }

export class SpokenLanguageContinuity {
  private readonly entries = new Map<string, Entry>();

  constructor(
    private readonly ttlMs = 12 * 60 * 60 * 1000,
    private readonly maxConversations = 5000,
    private readonly now: () => number = Date.now,
  ) {}

  /** The language in effect for the conversation: the last one declared in it, else the durable preference, else none. */
  inEffect(conversationId: string, preference: ReplyLanguage): string | null {
    const entry = this.entries.get(conversationId);
    if (entry && this.now() - entry.touchedAt <= this.ttlMs) {
      entry.touchedAt = this.now();
      return entry.language;
    }
    if (entry) this.entries.delete(conversationId);
    return spokenLanguageOfPreference(preference);
  }

  /** The brain declared the language of a reply in this conversation: it is in effect from this reply on. */
  declare(conversationId: string, language: string | null): void {
    if (language === null || !isLanguageTag(language)) return;
    this.entries.delete(conversationId);
    this.entries.set(conversationId, { language, touchedAt: this.now() });
    while (this.entries.size > this.maxConversations) {
      const oldest = this.entries.keys().next();
      if (oldest.done) break;
      this.entries.delete(oldest.value);
    }
  }
}
