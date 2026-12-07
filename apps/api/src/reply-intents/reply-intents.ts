import {
  QANDEEL_ACTION_KINDS, QANDEEL_ACTION_SPECS, type CapabilityState, type QandeelActionKind, type QandeelCapabilityId,
} from '../capabilities/qandeel-capability-catalogue';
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
const COUNT = /^[0-9]{1,2}$/u;

export type { ActionParamValue };
export interface ValidatedActionProposal {
  readonly kind: QandeelActionKind;
  readonly params: Readonly<Record<string, ActionParamValue>>;
}

export type ActionRejection = 'UNKNOWN_KIND' | 'NOT_AVAILABLE' | 'INVALID_FIELDS' | 'NOT_ON_GUIDED_TURN';

export function validateActionProposal(
  raw: RawActionIntent,
  states: Readonly<Record<QandeelCapabilityId, CapabilityState>>,
): { readonly ok: true; readonly proposal: ValidatedActionProposal } | { readonly ok: false; readonly reason: ActionRejection } {
  if (!(QANDEEL_ACTION_KINDS as readonly string[]).includes(raw.kind)) return { ok: false, reason: 'UNKNOWN_KIND' };
  const spec = QANDEEL_ACTION_SPECS[raw.kind as QandeelActionKind];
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
      const text = value.trim();
      if (text.length < 1 || [...text].length > field.max || UNSAFE_TEXT.test(text)) return { ok: false, reason: 'INVALID_FIELDS' };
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
  // A Replay or video of the recent part names how many exchanges; the whole conversation names none.
  if (raw.kind === 'REPLAY' || raw.kind === 'VIDEO_EXPORT') {
    if (params.part === 'recent' && params.exchanges === undefined) return { ok: false, reason: 'INVALID_FIELDS' };
    if (params.part === 'whole' && params.exchanges !== undefined) return { ok: false, reason: 'INVALID_FIELDS' };
  }
  return { ok: true, proposal: { kind: raw.kind as QandeelActionKind, params } };
}

export interface ValidatedPreferenceChange {
  readonly field: InteractionPreferenceField;
  readonly value: string;
}

/**
 * The standing-preference changes the reply asked for: known fields and values only, one per field (the first wins; a
 * field named twice with different values is ambiguous and dropped entirely).
 */
export function validatePreferenceChanges(raw: readonly RawPreferenceIntent[]): {
  readonly changes: readonly ValidatedPreferenceChange[];
  readonly rejected: number;
} {
  const byField = new Map<InteractionPreferenceField, string>();
  const conflicted = new Set<InteractionPreferenceField>();
  let rejected = 0;
  for (const intent of raw) {
    if (!(INTERACTION_PREFERENCE_FIELDS as readonly string[]).includes(intent.field)) { rejected += 1; continue; }
    const field = intent.field as InteractionPreferenceField;
    if (!(INTERACTION_PREFERENCE_VALUES[field] as readonly string[]).includes(intent.value)) { rejected += 1; continue; }
    const seen = byField.get(field);
    if (seen === undefined) byField.set(field, intent.value);
    else if (seen !== intent.value) conflicted.add(field);
  }
  for (const field of conflicted) { byField.delete(field); rejected += 1; }
  return { changes: [...byField.entries()].map(([field, value]) => ({ field, value })), rejected };
}

/** The intents a turn may act on: none on a Safety GUIDED turn (no suggestion or preference from a sensitive moment). */
export function actionableIntents(intents: ReplyIntents, safetyGuided: boolean): ReplyIntents {
  return safetyGuided ? { action: null, preferences: [] } : intents;
}
