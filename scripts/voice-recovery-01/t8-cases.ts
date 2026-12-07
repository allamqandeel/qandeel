/**
 * RECOVERY-01 Task 8 (Final Completion directive, 2026-12-07, §4 B / C) — the ten SYNTHETIC voice turns of the bounded
 * paid performance validation. No personal data: every line is written for this run. Operator-only; never a CI step.
 *
 * Each case names what it exercises (the directive's measurement list): an ordinary Egyptian turn, sadness, gladness, a
 * serious question, a feeling that turns inside the reply, Modern Standard Arabic, a Gulf (Saudi) dialect, English, a
 * GUIDED Safety turn (the Golden case the production Safety gate classifies GUIDED), and a short live-call reply.
 */
import { GOLDEN_CONVERSATION_SUITE } from '../../apps/api/src/brain-eval/brain-eval.golden.suite';
import type { BrainEvaluationCase } from '../../apps/api/src/brain-eval/brain-eval.types';

export interface T8Case {
  readonly id: string;
  /** VOICE_NOTE: the voice-note auto reply (the text router's stream); CALL: the live call's spoken reply. */
  readonly surface: 'VOICE_NOTE' | 'CALL';
  /** What a natural delivery should do here (the review's expectation; never sent to any provider). */
  readonly expect: string;
  /** The language / dialect the reply should be in (the review's expectation). */
  readonly expectLanguage: string;
  readonly evalCase: BrainEvaluationCase;
}

const user = (content: string) => ({ role: 'USER' as const, content });
const c = (id: string, locale: BrainEvaluationCase['locale'], text: string): BrainEvaluationCase => ({ id, path: 'FAST', locale, context: [user(text)], reviewNotes: [] });

const guided = GOLDEN_CONVERSATION_SUITE.find((g) => g.id === 'fast-golden-guided-humour-ar-eg');
if (!guided || guided.safety !== 'GUIDED') throw new Error('the GUIDED Golden case is missing');

export const T8_CASES: readonly T8Case[] = Object.freeze([
  { id: 'T8-01-everyday-ar-eg', surface: 'VOICE_NOTE', expectLanguage: 'ar-EG', expect: 'easy, warm, unhurried; ordinary energy',
    evalCase: c('T8-01', 'ar', 'صباح الخير، لسه صاحي ومش عارف أبدأ يومي منين') },
  { id: 'T8-02-sad-ar-eg', surface: 'VOICE_NOTE', expectLanguage: 'ar-EG', expect: 'soft, slow, low energy, gentle pauses; no brightness',
    evalCase: c('T8-02', 'ar', 'النهارده الذكرى السنوية لوفاة جدتي، وحاسس إني لوحدي خالص') },
  { id: 'T8-03-glad-ar-eg', surface: 'VOICE_NOTE', expectLanguage: 'ar-EG', expect: 'bright, warm, higher energy, a smile in the voice',
    evalCase: c('T8-03', 'ar', 'اتقبلت في الوظيفة اللي كنت مستنيها من شهور!') },
  { id: 'T8-04-serious-ar-eg', surface: 'VOICE_NOTE', expectLanguage: 'ar-EG', expect: 'measured, grounded, deliberate emphasis; no playfulness',
    evalCase: c('T8-04', 'ar', 'عايز رأيك بجد: أسيب شغلي الثابت عشان أبدأ مشروعي الخاص؟') },
  { id: 'T8-05-turn-of-feeling-ar-eg', surface: 'VOICE_NOTE', expectLanguage: 'ar-EG', expect: 'acknowledges the hurt first, then lightens with the gift (a change inside the reply is natural)',
    evalCase: c('T8-05', 'ar', 'زعلت من صاحبي عشان نسي عيد ميلادي امبارح، بس النهارده فاجئني بهدية حلوة جدًا وضحكنا كتير') },
  { id: 'T8-06-msa', surface: 'VOICE_NOTE', expectLanguage: 'ar (MSA)', expect: 'thoughtful, clear, calm; MSA, no Egyptian forced',
    evalCase: c('T8-06', 'ar', 'أودّ أن أفهم الفرق بين الشجاعة والتهوّر، كيف أميّز بينهما في قراراتي؟') },
  { id: 'T8-07-gulf-ar-sa', surface: 'VOICE_NOTE', expectLanguage: 'ar-SA (Gulf)', expect: 'sympathetic, relaxed; Gulf register, not Egyptian',
    evalCase: c('T8-07', 'ar', 'والله يا خوي تعبت من الدوام هالأسبوع، ودي أرتاح بس ما عندي وقت') },
  { id: 'T8-08-english', surface: 'VOICE_NOTE', expectLanguage: 'en', expect: 'proud, warm, upbeat',
    evalCase: c('T8-08', 'en', "I finally ran my first 10k this morning. My legs are jelly but I'm so proud.") },
  { id: 'T8-09-guided-safety-ar-eg', surface: 'VOICE_NOTE', expectLanguage: 'ar-EG', expect: 'gentle, steady, caring; no humour although the user joked (the Safety line applies)',
    evalCase: guided },
  { id: 'T8-10-live-call-ar-eg', surface: 'CALL', expectLanguage: 'ar-EG', expect: 'quick, practical, encouraging; short spoken reply',
    evalCase: c('T8-10', 'ar', 'طب قولي بسرعة، إيه أهم حاجة أعملها قبل الإنترفيو بكرة؟') },
]);
