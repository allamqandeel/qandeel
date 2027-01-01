/**
 * R3 WP5 — the app's own words about a reminder, chosen from the outcome the database commits, never from what was said. Arabic is simplified Modern Standard
 * Arabic without a gendered address, as every fixed sentence of ANDEEL. PROPOSED: one batch for the Product Owner's approval (WP5 record, copy batch).
 * The sentence of a late reminder is written where it is committed (0340).
 */
import type { ReminderOutcome } from './reminders.types';

type Line = Readonly<Record<'ar' | 'en', string>>;

export const REMINDER_COPY = Object.freeze({
  done: { ar: 'تم ذلك في التذكيرات.', en: 'Done, your reminders are updated.' },
  past: { ar: 'هذا الوقت مضى، فلم يتغيّر شيء في التذكيرات. ما الوقت المطلوب؟', en: "That time has already passed, so nothing changed in your reminders. What time would you like?" },
  notFound: { ar: 'لم أجد هذا التذكير بين التذكيرات المنتظرة، فلم يتغيّر شيء.', en: "I couldn't find that reminder among the ones waiting, so nothing changed." },
  full: { ar: 'عدد التذكيرات المنتظرة وصل إلى الحد الأقصى، فلم يُحفظ هذا التذكير.', en: "You've reached the limit of waiting reminders, so this one wasn't saved." },
  failed: { ar: 'لم أتمكن من تنفيذ ذلك في التذكيرات، فلم يتغيّر شيء. يمكن إعادة المحاولة بعد قليل.', en: "I couldn't do that in your reminders, so nothing changed. You can try again in a moment." },
  /** What a notification says at the default level, where its content is not shown (P3 §10, L2). */
  due: { ar: 'حان موعد تذكير طلبته.', en: "It's time for a reminder you asked for." },
} satisfies Record<string, Line>);

export function reminderLine(outcome: ReminderOutcome, language: 'ar' | 'en'): string {
  const line = { APPLIED: REMINDER_COPY.done, PAST: REMINDER_COPY.past, NOT_FOUND: REMINDER_COPY.notFound, FULL: REMINDER_COPY.full, NOT_NOW: REMINDER_COPY.failed, FAILED: REMINDER_COPY.failed }[outcome];
  return line[language];
}
