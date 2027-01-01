import {
  ANDEEL_ACTION_KINDS, ANDEEL_ACTION_SPECS, type CapabilityState, type AndeelActionKind, type AndeelCapabilityId,
} from '../capabilities/andeel-capability-catalogue';
import {
  INTERACTION_PREFERENCE_FIELDS, INTERACTION_PREFERENCE_VALUES, type InteractionPreferenceField,
} from '../interaction-preferences/interaction-preferences.types';
import type { RawActionIntent, RawPreferenceIntent, ReplyIntents } from './reply-intent-markup';
import type { ActionParamValue } from './reply-intents.types';

/**
 * RECOVERY-01 Task 9 — what the app accepts from the reply's intent channel. The brain proposes; these validators decide,
 * deterministically, from the ONE capability catalogue, this turn's availability and the IP-IMP-01 vocabulary. A marker
 * that fails validation is not acted on (counted); the reply itself always stands. Nothing here executes anything.
 */

/** Field values are plain text: no control characters, no markup brackets. */
const UNSAFE_TEXT = /[\u0000-\u001F\u007F-\u009F<>[\]{}]/u;
/** v1.2 (FIX-2): a paragraphed text may hold line breaks (LF) and nothing else that is a control character or bracket. */
const UNSAFE_MULTILINE_TEXT = /[\u0000-\u0009\u000B-\u001F\u007F-\u009F<>[\]{}]/u;
const COUNT = /^[0-9]{1,2}$/u;

export type { ActionParamValue };
export interface ValidatedActionProposal {
  readonly kind: AndeelActionKind;
  readonly params: Readonly<Record<string, ActionParamValue>>;
}

export type ActionRejection = 'UNKNOWN_KIND' | 'NOT_AVAILABLE' | 'INVALID_FIELDS' | 'NOT_ON_GUIDED_TURN';

export function validateActionProposal(
  raw: RawActionIntent,
  states: Readonly<Record<AndeelCapabilityId, CapabilityState>>,
): { readonly ok: true; readonly proposal: ValidatedActionProposal } | { readonly ok: false; readonly reason: ActionRejection } {
  if (!(ANDEEL_ACTION_KINDS as readonly string[]).includes(raw.kind)) return { ok: false, reason: 'UNKNOWN_KIND' };
  const spec = ANDEEL_ACTION_SPECS[raw.kind as AndeelActionKind];
  if (states[spec.capability] !== 'AVAILABLE') return { ok: false, reason: 'NOT_AVAILABLE' };
  const params: Record<string, ActionParamValue> = {};
  for (const name of Object.keys(raw.fields)) if (!(name in spec.params)) return { ok: false, reason: 'INVALID_FIELDS' };
  for (const [name, field] of Object.entries(spec.params)) {
    const value = raw.fields[name];
    if (value === undefined) {
      if (field.required) return { ok: false, reason: 'INVALID_FIELDS' };
      continue;
    }
    if (field.kind === 'TEXT') {
      const text = field.multiline ? value.replace(/\r\n?/gu, '\n').trim() : value.trim();
      const unsafe = field.multiline ? UNSAFE_MULTILINE_TEXT : UNSAFE_TEXT;
      if (text.length < 1 || [...text].length > field.max || unsafe.test(text)) return { ok: false, reason: 'INVALID_FIELDS' };
      params[name] = text;
    } else if (field.kind === 'CHOICE') {
      const choice = value.trim().toLowerCase();
      if (!field.values.includes(choice)) return { ok: false, reason: 'INVALID_FIELDS' };
      params[name] = choice;
    } else {
      if (!COUNT.test(value.trim())) return { ok: false, reason: 'INVALID_FIELDS' };
      const count = Number(value.trim());
      if (count < field.min || count > field.max) return { ok: false, reason: 'INVALID_FIELDS' };
      params[name] = count;
    }
  }
  // A Replay or video of the recent part names how many exchanges; of a topic, the topic's name; the whole, neither. Only
  // a recent or topic part is pointed to by the person's words (`said`), which the 0233 writer grounds.
  if (raw.kind === 'REPLAY' || raw.kind === 'VIDEO_EXPORT') {
    const needs = { whole: [false, false], recent: [true, false], topic: [false, true], choose: [false, false] }[params.part as 'whole' | 'recent' | 'topic' | 'choose'];
    if ((params.exchanges !== undefined) !== needs[0] || (params.topic !== undefined) !== needs[1]) return { ok: false, reason: 'INVALID_FIELDS' };
    // R3 WP6: a topic left out of what is opened, or joined to it. Joined to the whole, or to a part they choose themselves, it changes nothing.
    if (params.part === 'choose') delete params.without;
    if (!(needs[0] || needs[1])) delete params.also;
    // QAN-BL-AI-10: words cited where no part needs them change nothing, and are not a reason to refuse what was asked.
    if (!(needs[0] || needs[1]) && params.without === undefined) delete params.said;
  }
  return { ok: true, proposal: { kind: raw.kind as AndeelActionKind, params } };
}

export interface ValidatedPreferenceChange {
  readonly field: InteractionPreferenceField;
  readonly value: string;
  /** The person's words the reply cites; the 0233 writer applies the change only when they are in the person's message. */
  readonly said: string;
}

/**
 * The standing-preference changes the reply asked for: known fields and values only, cited words of plain text, one per
 * field (the first wins; a field named twice with different values is ambiguous and dropped entirely).
 */
export function validatePreferenceChanges(raw: readonly RawPreferenceIntent[]): {
  readonly changes: readonly ValidatedPreferenceChange[];
  readonly rejected: number;
} {
  const byField = new Map<InteractionPreferenceField, { value: string; said: string }>();
  const conflicted = new Set<InteractionPreferenceField>();
  let rejected = 0;
  for (const intent of raw) {
    if (!(INTERACTION_PREFERENCE_FIELDS as readonly string[]).includes(intent.field)) { rejected += 1; continue; }
    const field = intent.field as InteractionPreferenceField;
    if (!(INTERACTION_PREFERENCE_VALUES[field] as readonly string[]).includes(intent.value)) { rejected += 1; continue; }
    const said = intent.said.trim();
    if (said === '' || [...said].length > 200 || UNSAFE_TEXT.test(said)) { rejected += 1; continue; }
    const seen = byField.get(field);
    if (seen === undefined) byField.set(field, { value: intent.value, said });
    else if (seen.value !== intent.value) conflicted.add(field);
  }
  for (const field of conflicted) { byField.delete(field); rejected += 1; }
  return { changes: [...byField.entries()].map(([field, { value, said }]) => ({ field, value, said })), rejected };
}

/**
 * The words as 0233 `andeel_reply_intent_private.norm_v1` compares them (no diacritics or tatweel, one alef / ya / ta
 * marbuta form, punctuation as space, one space, lower case). The SERVER's comparison is the authority; this mirror exists
 * so an evaluation can say what the writer would decide without a database (pinned to the migration's deploy guard G4).
 */
export function normalizeForGrounding(text: string): string {
  return text.replace(/[ً-ْٰـ]/gu, '')
    .replace(/[أإآٱ]/gu, 'ا').replace(/ى/gu, 'ي').replace(/ة/gu, 'ه')
    .replace(/[!-/:-@[-`{-~«»،؛؟“”…]/gu, ' ').replace(/\s+/gu, ' ').trim().toLowerCase();
}

/** Whether the cited words are the person's own words in this message (the 0233 writer's rule, mirrored). */
export function isGroundedIn(said: string, message: string): boolean {
  const words = normalizeForGrounding(said);
  return [...words].length >= 2 && normalizeForGrounding(message).includes(words);
}

/** The intents a turn may act on: none on a Safety GUIDED turn (no suggestion or preference from a sensitive moment). */
export function actionableIntents(intents: ReplyIntents, safetyGuided: boolean): ReplyIntents {
  return safetyGuided ? { action: null, preferences: [] } : intents;
}

/**
 * v1.2 (FIX-5): whether the reply tried to prepare an action — a usable marker, or one that could not be used. With no
 * action recorded, an attempt is told to the person as "nothing was prepared" (never left as a silent claim).
 */
export function actionAttempted(intents: ReplyIntents): boolean {
  return intents.action !== null || (intents.rejectedActions ?? 0) > 0;
}
