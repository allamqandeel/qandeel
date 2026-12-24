/**
 * ISR-01 Stage 5, Steps 2 and 3 (0297): the words of a message as a MODEL is given them.
 *
 * A confirmed forgetting withholds the words themselves. The conversation is not changed (the person's screen, the map and
 * Replay read what was said); every request to a model carries what the database shows of a message: its words, or the mark
 * where something was removed at the person's request. One read answers for a whole conversation; nothing withheld is an
 * empty answer. A read that fails is thrown: words are never supplied on the assumption that nothing was forgotten.
 */
export type WithheldWords = ReadonlyMap<string, string>;

export async function readWithheldWords(rpc: (name: string, body: Record<string, unknown>) => Promise<unknown>, userId: string, sessionId: string): Promise<WithheldWords> {
  const rows = await rpc('server_withheld_words_v1', { p_user_id: userId, p_session_id: sessionId });
  if (!Array.isArray(rows)) throw new Error('WITHHELD_WORDS_INTEGRITY');
  return new Map(rows.map((row: { turn_id?: unknown; words?: unknown } | null) => {
    if (typeof row?.turn_id !== 'string' || typeof row.words !== 'string') throw new Error('WITHHELD_WORDS_INTEGRITY');
    return [row.turn_id, row.words] as const;
  }));
}

export function shownTurn<T extends { readonly id: string; readonly content: string }>(turn: T, withheld: WithheldWords): T {
  const words = withheld.get(turn.id);
  return words === undefined ? turn : { ...turn, content: words };
}

/**
 * Stage 5 (0301): when something of this call's conversation was last forgotten, and the subjects of its running understanding
 * that were heard before it. Throws when it cannot be answered: the caller then sends nothing.
 */
export async function readWithheldCallAttention(rpc: (name: string, body: Record<string, unknown>) => Promise<unknown>, userId: string, callId: string): Promise<{ at: string | null; subjects: string[] }> {
  const read = await rpc('server_call_attention_withheld_v1', { p_user_id: userId, p_call_id: callId }) as { at?: unknown; subjects?: unknown } | null;
  if (!read || (read.at !== null && typeof read.at !== 'string') || !Array.isArray(read.subjects) || !read.subjects.every((s) => typeof s === 'string')) throw new Error('WITHHELD_ATTENTION_INTEGRITY');
  return { at: read.at as string | null, subjects: read.subjects as string[] };
}
