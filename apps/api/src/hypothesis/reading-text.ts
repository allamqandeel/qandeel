/**
 * INTEL-31 (ISR-01, 2026-12-19): one rule for the free text of a Reading - its statement, assumptions and disconfirming
 * conditions carry no surrounding whitespace.
 *
 * The table's check (`btrim` length) and the generator's old check (`trim().length`) accepted a statement ending in a
 * space, while the reply-context reader requires the exact trimmed text and refuses its whole read on any malformed item:
 * one stored Reading with a trailing space failed every later reply of its person. The generator now stores the
 * normalised text, and the readers judge a stored row through this same normalisation, so a Reading written before the
 * correction is read as it means. Nothing else is relaxed: an empty, over-long, duplicated or non-text value still fails
 * every strict check after normalisation, and the stored row itself is never changed here.
 */
const trimText = (value: unknown): unknown => (typeof value === 'string' ? value.trim() : value);
const trimList = (value: unknown): unknown => (Array.isArray(value) ? value.map(trimText) : value);

export function normalizeReadingText<T>(value: T): T {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return value;
  const source = value as Record<string, unknown>;
  const out: Record<string, unknown> = { ...source };
  if ('statement' in source) out.statement = trimText(source.statement);
  if ('assumptions' in source) out.assumptions = trimList(source.assumptions);
  if ('disconfirming_conditions' in source) out.disconfirming_conditions = trimList(source.disconfirming_conditions);
  if ('disconfirmingConditions' in source) out.disconfirmingConditions = trimList(source.disconfirmingConditions);
  return out as T;
}
