/**
 * R3 WP3 (contract v2 §5.1) — the first message, recording or call creates the conversation's record; reading creates nothing.
 * While there is no record, what the server would be asked about it is answered here: nothing has been said yet.
 */
import type { ConversationTransport } from '../conversation';
import type { VoiceNoteApiClient } from '../voice-note';

export interface Start {
  started(): boolean;
  ensure(): Promise<boolean>;
}

export function startConversationFirst(base: ConversationTransport, start: Start): ConversationTransport {
  return {
    async submitTurn(sessionId, submission) {
      // Not created: the words were never sent, so they go back to the person as they are.
      if (!(await start.ensure())) return { kind: 'NOT_ISSUED' };
      return base.submitTurn(sessionId, submission);
    },
    async readHistory(sessionId, options) {
      if (!start.started()) return { kind: 'PAGE', page: { exchanges: [], hasOlder: false } };
      return base.readHistory(sessionId, options);
    },
    stopReply: (sessionId, key) => base.stopReply(sessionId, key),
  };
}

export function startVoiceNoteFirst(base: VoiceNoteApiClient, start: Start): VoiceNoteApiClient {
  const upload: VoiceNoteApiClient['upload'] = async (...args) => ((await start.ensure()) ? base.upload(...args) : { kind: 'UNKNOWN' });
  const openLiveNote: VoiceNoteApiClient['openLiveNote'] = async (...args) => ((await start.ensure()) ? base.openLiveNote(...args) : 'NOT_OPENED');
  const pending: VoiceNoteApiClient['pending'] = async (...args) => (start.started() ? base.pending(...args) : { kind: 'NOTES', notes: [] });
  // Everything else names a recording, which only a conversation with a record can have.
  return Object.assign(Object.create(base) as VoiceNoteApiClient, { upload, openLiveNote, pending });
}
