// ISR-01 Stage 3 (contract §2.6 item 4) - reply intent CONFIRM_CORRECTION. PURE: no database, no provider.
//
// A correction of the person's topics that ANDEEL understood from the conversation but must not apply on its own (SAME_AS,
// NOT_A_TOPIC, SEPARATE, or anything TENTATIVE) waits as a pending correction. The NEXT reply asks ONE short confirmation,
// in the person's language, inside its ordinary answer; the person's next unit confirms, declines or goes on (it expires).
// The guidance names only the person's own topics (their present names, already the reply's knowledge) and, for a
// separation (Stage 3 amendment 4), the other matter's held name - a short title grounded in the person's own words;
// it carries no other conversation text. A Safety GUIDED turn never asks (the caller does not build it then).

export const REPLY_INTENT_CONFIRM_CORRECTION = 'CONFIRM_CORRECTION' as const;

export type ConfirmableCorrectionKind = 'SAME_AS' | 'NOT_A_TOPIC' | 'NOT_PART_OF' | 'BELONGS_TO' | 'SEPARATE';

export interface ConfirmableCorrection {
  readonly kind: ConfirmableCorrectionKind;
  /** The present names of the topics it names, in the act's order (a topic with no name yet: null). */
  readonly topicNames: readonly (string | null)[];
  /**
   * SEPARATE only (Stage 3 amendment 4, natural separation): what is held - the other matter's grounded name (null: none
   * is supported) and whether its units are clear. Absent: treated as clear units with no name.
   */
  readonly separation?: { readonly newName: string | null; readonly unitsClear: boolean };
}

/** Amendment 4: which question a held separation gets. */
export type SeparationQuestion = 'SEPARATE_CONFIRM_BOTH' | 'SEPARATE_CONFIRM_UNNAMED' | 'SEPARATE_CLARIFY';

/**
 * Amendment 4 (natural separation) - the separation question's wording. APPROVED by the PO (Copy Gate v2 rows 24-26,
 * 2026-12-21) as conversational EXAMPLES: the model stays free to express their meaning naturally. The reply
 * model is given it as an example to follow in the person's own language and dialect; nothing here is shown verbatim by
 * the server. {source}: the present topic's name; {new}: the other matter's name. No technical term, never a request
 * for a name.
 */
export const SEPARATION_QUESTION_COPY: Readonly<Record<SeparationQuestion, { readonly ar: string; readonly en: string }>> = Object.freeze({
  /** Clear (its units and a grounded name): names both matters; a bare "yes" completes it. */
  SEPARATE_CONFIRM_BOTH: Object.freeze({ ar: 'هل «{new}» أمر مستقل، وليس جزءًا من «{source}»؟', en: 'So “{new}” is its own thing, not part of “{source}”?' }),
  /** Its units are clear, no name is supported: a bare "yes" still completes it (ANDEEL names it later). */
  SEPARATE_CONFIRM_UNNAMED: Object.freeze({ ar: 'هل هذا الكلام أمر مستقل، وليس جزءًا من «{source}»؟', en: 'So that’s its own thing, not part of “{source}”?' }),
  /** Its units are not clear: one short question; the answer makes them clear, or nothing changes. */
  SEPARATE_CLARIFY: Object.freeze({ ar: 'أي جزء تحديدًا تريد أن يكون مستقلًا عن «{source}»؟', en: 'Which part do you want kept on its own, apart from “{source}”?' }),
});

export function separationQuestion(separation: ConfirmableCorrection['separation']): SeparationQuestion {
  if (separation !== undefined && !separation.unitsClear) return 'SEPARATE_CLARIFY';
  return typeof separation?.newName === 'string' && separation.newName.trim().length > 0 ? 'SEPARATE_CONFIRM_BOTH' : 'SEPARATE_CONFIRM_UNNAMED';
}

function plain(name: string | null | undefined, fallback: string): string {
  const clean = typeof name === 'string' ? name.replace(/[\s"<>«»“”]+/gu, ' ').trim() : '';
  return clean.length === 0 ? fallback : [...clean].slice(0, QUOTE_MAX).join('');
}

/** The approved example (Copy Gate v2 rows 24-26) of the separation question, filled with the person's own topic names, in both languages. */
export function separationQuestionExample(correction: ConfirmableCorrection): { readonly question: SeparationQuestion; readonly ar: string; readonly en: string } {
  const question = separationQuestion(correction.separation);
  const copy = SEPARATION_QUESTION_COPY[question];
  const fill = (template: string, fallback: string): string => template
    .replace('{source}', plain(correction.topicNames[0], fallback))
    .replace('{new}', plain(correction.separation?.newName, fallback));
  return { question, ar: fill(copy.ar, 'هذا الموضوع'), en: fill(copy.en, 'that topic') };
}

const QUOTE_MAX = 60;

function quoted(name: string | null | undefined): string {
  if (typeof name !== 'string') return 'that topic';
  const clean = name.replace(/[\s"<>]+/gu, ' ').trim();
  return clean.length === 0 ? 'that topic' : `"${[...clean].slice(0, QUOTE_MAX).join('')}"`;
}

/** What the person seemed to say, as one plain clause the reply model reads (never shown to the person as such). */
function understood(correction: ConfirmableCorrection): string {
  const [a, b] = correction.topicNames;
  switch (correction.kind) {
    case 'SAME_AS': return `that ${quoted(a)} and ${quoted(b)} are one and the same matter (to be kept together)`;
    case 'NOT_A_TOPIC': return `that ${quoted(a)} is not really a matter of their life (to be set aside as a topic)`;
    case 'NOT_PART_OF': return `that what they said recently does not belong to ${quoted(a)}`;
    case 'BELONGS_TO': return `that what they said recently belongs to ${quoted(a)}`;
    case 'SEPARATE': {
      const question = separationQuestion(correction.separation);
      if (question === 'SEPARATE_CONFIRM_BOTH') return `that part of ${quoted(a)} is a separate matter of its own, ${quoted(correction.separation?.newName)}`;
      if (question === 'SEPARATE_CLARIFY') return `that something they said is a separate matter, apart from ${quoted(a)}, but not which part`;
      return `that part of ${quoted(a)} is a separate matter of its own`;
    }
  }
}

/**
 * The guidance that asks for the confirmation, appended to the reply's text guidance for this turn only. Exactly one
 * short question; no explanation of how topics work, no pressure, no repetition; answer the person's message first.
 */
export function confirmCorrectionGuidance(correction: ConfirmableCorrection): string {
  // Amendment 4 (natural separation): the question names both matters when it can, asks which part when it cannot, and
  // never asks for a name. Its wording is provisional (Copy Gate), given as an example only.
  const separation = correction.kind === 'SEPARATE' ? separationQuestionExample(correction) : null;
  const ask = separation === null
    ? 'In this reply, after answering what they just said, ask them ONE short, natural question to confirm whether that is what they meant, in their own language and dialect.'
    : separation.question === 'SEPARATE_CLARIFY'
      ? 'In this reply, after answering what they just said, ask them ONE short, natural question so it is clear which part they mean, in their own language and dialect. Do not ask them to name anything.'
      : 'In this reply, after answering what they just said, ask them ONE short, natural question to confirm it, naming what you understood, in their own language and dialect. Do not ask them to name anything.';
  return [
    `<${REPLY_INTENT_CONFIRM_CORRECTION.toLowerCase()}>`,
    `Earlier in this conversation the person seemed to tell you ${understood(correction)}. Nothing has been changed yet.`,
    ask,
    ...(separation === null ? [] : [`For example (wording provisional): "${separation.ar}" / "${separation.en}"`]),
    'Do not explain how you organise their topics, do not repeat the question if they do not take it up, and do not ask it at all if they are distressed or the moment is clearly wrong.',
    `</${REPLY_INTENT_CONFIRM_CORRECTION.toLowerCase()}>`,
  ].join('\n');
}
