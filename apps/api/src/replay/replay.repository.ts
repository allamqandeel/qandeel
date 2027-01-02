import { Injectable } from '@nestjs/common';
import { SupabaseDataApiService } from '../conversation/supabase-data-api.service';
import type { ReplayPartEnds } from './replay.types';

/** A migration 0169 result row, untrusted until the service has checked every field. */
export type ReplayRow = Readonly<Record<string, unknown>>;

/**
 * S7-01 - the human's own Personal Replay calls (migration 0169), on the CALLER's token: the database derives the human
 * from `auth.uid()`. Nothing here sends a user, an owner, a source class, a Conversation Unit, a manifest or a version
 * identity the database did not hand out - only the caller's command, the conversation, the range and the coordinates
 * the caller already holds. No service_role path exists in this module.
 */
@Injectable()
export class ReplayRepository {
  constructor(private readonly dataApi: SupabaseDataApiService) {}

  private rpc(token: string, name: string, body: Record<string, unknown>): Promise<ReplayRow[]> {
    return this.dataApi.request<ReplayRow[]>(token, `rpc/${name}`, { method: 'POST', body: JSON.stringify(body) });
  }

  capability(token: string) {
    return this.rpc(token, 'read_my_replay_capability_v1', {});
  }

  conversationReplays(token: string, sessionId: string) {
    return this.rpc(token, 'list_my_conversation_replays_v1', { p_session_id: sessionId });
  }

  // REPLAY-RECOVERY-01 (0209 section 5): the one open act. The caller names its conversation and, optionally, one call
  // and / or its parts (0342), each by its two ends, by the ids it already holds; the database decides everything else.
  open(token: string, commandId: string, sessionId: string, callId: string | null, parts: readonly ReplayPartEnds[] | null) {
    return this.rpc(token, 'open_my_replay_selection_v2', {
      p_command_id: commandId, p_session_id: sessionId, p_call_id: callId,
      p_parts: parts === null ? null : parts.map((part) => ({ first: part.firstTurnId, last: part.lastTurnId })),
    });
  }

  // REPLAY-RECOVERY-01 (0209 section 7b): the five step-by-step commands are retired; the one open act above supersedes
  // them, and no application role may execute them.

  replay(token: string, replayId: string) {
    return this.rpc(token, 'read_my_replay_v1', { p_replay_id: replayId });
  }

  version(token: string, replayId: string, versionId: string) {
    return this.rpc(token, 'read_my_replay_version_v1', { p_replay_id: replayId, p_replay_version_id: versionId });
  }

  // REPLAY-RECOVERY-01 (0209 section 6): the same moments, each with its analytical state (OWN / HELD / ABSENT).
  moments(token: string, replayId: string, versionId: string) {
    return this.rpc(token, 'read_my_replay_moments_v2', { p_replay_id: replayId, p_replay_version_id: versionId });
  }

  // S8B-07 CP2-B REPLAY-DIST-01 M-3 (0208): the same moment read, with each topic's name as it stood at the moment's TC.
  momentAnalysis(token: string, replayId: string, versionId: string, ordinal: number) {
    // MAP-RECOVERY-01 FIX-2 (0211): v3 is v2 byte for byte plus the moment's topic relations as known at its TC.
    // SEMANTIC-ZOOM-RICHNESS-01 (0212 A2): v4 is v3 plus each Reading's reliance at TC (amendment H-1..H-4); it supersedes
    // v1..v3, whose grants 0212 retires.
    return this.rpc(token, 'read_my_replay_moment_analysis_v4', { p_replay_id: replayId, p_replay_version_id: versionId, p_selected_ordinal: ordinal });
  }

  // S8B-07 CP2-B G-1 (0207 section 10b): the creator's own video path, on the same caller token, through the four
  // `authenticated` wrappers only. The database derives the package ids; the caller sends its own command and the
  // coordinates or package it already holds.

  // REPLAY-DIST-01 M-2c (0208): the truthful hint v2, whose publish state says whether Public publication is open at all.
  videoAvailability(token: string, replayId: string, versionId: string) {
    return this.rpc(token, 'read_my_replay_video_availability_v2', { p_replay_id: replayId, p_replay_version_id: versionId });
  }

  prepareVideoPackage(token: string, commandId: string, replayId: string, versionId: string, destination: string) {
    return this.rpc(token, 'prepare_my_replay_video_package_v1', {
      p_command_id: commandId, p_replay_id: replayId, p_replay_version_id: versionId, p_destination_action: destination,
    });
  }

  publishVideo(token: string, commandId: string, packageId: string) {
    return this.rpc(token, 'publish_my_replay_video_v1', { p_command_id: commandId, p_package_id: packageId });
  }

  unpublishVideo(token: string, commandId: string, packageId: string) {
    return this.rpc(token, 'withdraw_my_replay_video_publication_v1', { p_command_id: commandId, p_package_id: packageId });
  }
}
