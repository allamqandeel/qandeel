// ISR-01 Stage 3 (contract §2.6 item 4) - reply intent CONFIRM_CORRECTION. PURE: no database, no provider.
//
// A correction of the person's topics that ANDEEL understood from the conversation but must not apply on its own (SAME_AS,
// NOT_A_TOPIC, SEPARATE, or anything TENTATIVE) waits as a pending correction. The NEXT reply asks ONE short confirmation,
// in the person's language, inside its ordinary answer; the person's next unit confirms, declines or goes on (it expires).
// The guidance names only the person's own topics (their present names, already the reply's knowledge); it carries no
// conversation text. A Safety GUIDED turn never asks (the caller does not build it then).

export const REPLY_INTENT_CONFIRM_CORRECTION = 'CONFIRM_CORRECTION' as const;

export type ConfirmableCorrectionKind = 'SAME_AS' | 'NOT_A_TOPIC' | 'NOT_PART_OF' | 'BELONGS_TO' | 'SEPARATE';

export interface ConfirmableCorrection {
  readonly kind: ConfirmableCorrectionKind;
  /** The present names of the topics it names, in the act's order (a topic with no name yet: null). */
  readonly topicNames: readonly (string | null)[];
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
    case 'SEPARATE': return `that part of ${quoted(a)} is a separate matter of its own`;
  }
}

/**
 * The guidance that asks for the confirmation, appended to the reply's text guidance for this turn only. Exactly one
 * short question; no explanation of how topics work, no pressure, no repetition; answer the person's message first.
 */
export function confirmCorrectionGuidance(correction: ConfirmableCorrection): string {
  return [
    `<${REPLY_INTENT_CONFIRM_CORRECTION.toLowerCase()}>`,
    `Earlier in this conversation the person seemed to tell you ${understood(correction)}. Nothing has been changed yet.`,
    'In this reply, after answering what they just said, ask them ONE short, natural question to confirm whether that is what they meant, in their own language and dialect.',
    'Do not explain how you organise their topics, do not repeat the question if they do not take it up, and do not ask it at all if they are distressed or the moment is clearly wrong.',
    `</${REPLY_INTENT_CONFIRM_CORRECTION.toLowerCase()}>`,
  ].join('\n');
}
