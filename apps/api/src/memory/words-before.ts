import { containsObviousSecret } from './memory-write-evaluator.service';

/** The words an item took the place of, one step back, and the days they stood (0311). */
export interface WordsBefore { readonly content: string; readonly said: string | null; readonly until: string }
const text = (value: unknown): string | null => (typeof value === 'string' && value.trim().length > 0 ? value : null);
export const wordsBefore = (value: unknown): WordsBefore | null => {
  const row = value !== null && typeof value === 'object' ? value as Record<string, unknown> : {};
  const [content, until] = [text(row.content), text(row.until)];
  return content === null || until === null || containsObviousSecret(content) ? null : { content, said: text(row.said), until };
};
