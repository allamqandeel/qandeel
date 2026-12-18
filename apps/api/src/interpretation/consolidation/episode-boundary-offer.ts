// ISR-01 Stage 2 (D-4, QAN-BL-INTEL-29 point i) - an episode that has ENDED is offered to consolidation by the product
// itself, once, without another message from the person.
//
// Before this, a closed episode was offered only from inside a later analysis of the same conversation
// (InterpretationRuntime.enqueueConsolidation), so the LAST episode of a conversation waited for the person to write in it
// again. Now the consolidation worker's own scan asks the database which conversations have a tail that was not offered
// yet (`server_consolidation_ended_conversations_v1`: ids only; mode, consent, pause, the deletion bar and "already
// offered" are decided there) and takes each one through the SAME path a later analysis used:
//   - `server_read_conversation_episodes_v1` (0240) derives the episodes by the rule EPISODE_V1 under the configured
//     silence (0245: five minutes) and says which have ended. Nothing here knows the silence or decides a boundary;
//   - `server_enqueue_consolidation_v1` (0271 / 0272) admits ONE piece of work per (episode, last turn) whatever became of
//     it, under the person's lock, mode, consent and bar.
// No queue, table, lease or retry bound of its own: the work rows are the worker's ordinary rows.
//
// Nothing here logs. Only identifiers and counts cross this file.

export const EPISODE_BOUNDARY_OFFER_POLICY = Object.freeze({
  /** How often one worker asks (a work bound: an ended episode waits at most this long, plus one scan, to be offered). */
  intervalMs: 30_000,
  /**
   * The LOWER BOUND of the episode silence (0240: 60 000 ms..24 h). A conversation whose last turn is younger cannot have
   * closed by silence, so it is not asked about at all. It is NOT the boundary: the reader's `is_open` is.
   */
  quietFloorMs: 60_000,
  /** Conversations one ask takes (oldest last activity first; the rest are answered by the next ask). */
  limit: 50,
});

export interface EpisodeOfferRpc {
  rpc<T>(name: string, body: Record<string, unknown>): Promise<T>;
}

interface EpisodeRow { first_turn_id: string | null; last_turn_id: string | null; is_open: boolean; user_turn_count: number }

/**
 * Every CLOSED episode of one conversation that holds a message of the person is offered once (the database makes the
 * offer idempotent). Answers how many offers were made; an open episode is left for a later ask. Throws only what the
 * reader throws; an enqueue that fails is skipped (the next ask offers it again).
 */
export async function offerClosedEpisodes(serviceApi: EpisodeOfferRpc, userId: string, sessionId: string): Promise<number> {
  const rows = await serviceApi.rpc<EpisodeRow[]>('server_read_conversation_episodes_v1', { p_user_id: userId, p_session_id: sessionId });
  let offered = 0;
  for (const episode of Array.isArray(rows) ? rows : []) {
    if (episode.is_open || episode.first_turn_id === null || episode.last_turn_id === null || !(episode.user_turn_count > 0)) continue;
    const answered = await serviceApi.rpc<unknown>('server_enqueue_consolidation_v1', {
      p_user_id: userId,
      p_work: { scopeKind: 'EPISODE', scopeId: episode.first_turn_id, sessionId, trigger: 'EPISODE_BOUNDARY', signals: [],
        firstTurnId: episode.first_turn_id, lastTurnId: episode.last_turn_id },
    }).then(() => true, () => false);
    if (answered) offered += 1;
  }
  return offered;
}

/**
 * One ask of the worker's scan: the conversations whose tail was not offered yet, each through `offerClosedEpisodes`.
 * Never throws (the next ask repeats what this one could not do); answers how many offers were made.
 */
export async function offerEndedEpisodes(serviceApi: EpisodeOfferRpc): Promise<number> {
  let offered = 0;
  try {
    const rows = await serviceApi.rpc<{ user_id: string; session_id: string }[]>('server_consolidation_ended_conversations_v1', {
      p_quiet_ms: EPISODE_BOUNDARY_OFFER_POLICY.quietFloorMs, p_limit: EPISODE_BOUNDARY_OFFER_POLICY.limit });
    for (const row of Array.isArray(rows) ? rows : []) {
      if (typeof row?.user_id !== 'string' || typeof row?.session_id !== 'string') continue;
      offered += await offerClosedEpisodes(serviceApi, row.user_id, row.session_id).catch(() => 0);
    }
  } catch {
    // The database did not answer (unavailable, or below this migration): nothing is offered now.
  }
  return offered;
}
