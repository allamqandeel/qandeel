/**
 * RECOVERY-01 Task 9 (WP-D) — the ONE map from a prepared action to the existing surface it opens.
 *
 * The integration layer supplies the surfaces and invents no action identity of its own (T-12 §28.1–3): it never names an
 * action kind. Each surface is an existing one — opening shows it, prepared; every creation, invitation, draft or export
 * still happens there, by the reader. A Public draft needs its words and the compose surface; without them nothing opens.
 *
 * v1.1: a conversation, a topic or a part is opened only where the SERVER resolved it (its conversation, its position, its
 * range) — never from the model's words. A part the server could not find exactly opens the reader's own choice of part.
 */
import type { ReplyActionTarget } from './reply-action-controller';

export interface ReplyActionSurfaces {
  /** Called once, just before a surface is opened (the composition closes what was over it). */
  readonly prepare: () => void;
  readonly conversations: () => void;
  /** That conversation, standing on the topic's moment. */
  readonly conversation: (place: { readonly sessionId: string; readonly sp: number }) => void;
  /** The topic in the person's World: its conversation's analysis, the topic inspected and framed. */
  readonly topic: (place: { readonly sessionId: string; readonly sp: number; readonly threadId: string }) => void;
  readonly myWorld: () => void;
  readonly understanding: () => void;
  readonly replyPreferences: () => void;
  readonly introductions: () => void;
  /** The invitation, with QANDEEL's suggested name and purpose beside it (shown, editable, never sent with it), kept on the
   * server with the invitation the reader sends (v1.1, `sourceTurnId`) until the World exists. */
  readonly sharedInvite: (suggestion: { readonly name: string | null; readonly purpose: string | null; readonly sourceTurnId: string | null }) => void;
  /** Whether a private Public draft can be opened now (the compose surface exists). */
  readonly canDraftPublic: () => boolean;
  readonly publicDraft: (words: { readonly title: string; readonly text: string }) => void;
  /**
   * The Replay player on the whole conversation (null) or on the resolved part, in the conversation it belongs to
   * (`sessionId`, which may be another of the reader's conversations); a video is created there, by the reader.
   */
  readonly replay: (range: { readonly firstTurnId: string; readonly lastTurnId: string } | null, sessionId: string) => void;
  /** The Replay's own choice of part, in this conversation: a part the server could not find exactly. */
  readonly choosePart: () => void;
}

/** Opens the action's surface; false when it cannot be opened now (nothing is opened in its place). */
export function routeReplyAction(target: ReplyActionTarget, surfaces: ReplyActionSurfaces): boolean {
  const text = (key: string): string | null => (typeof target.params[key] === 'string' ? target.params[key] as string : null);
  const open = (show: () => void): true => {
    surfaces.prepare();
    show();
    return true;
  };
  switch (target.action) {
    case 'OPEN_CONVERSATIONS': return open(surfaces.conversations);
    case 'OPEN_CONVERSATION':
    case 'OPEN_TOPIC': {
      const { targetSessionId: sessionId, targetPosition: sp, topicId: threadId } = target;
      if (target.resolution !== 'RESOLVED' || sessionId === null || sp === null || threadId === null) return false;
      return open(() => (target.action === 'OPEN_TOPIC' ? surfaces.topic({ sessionId, sp, threadId }) : surfaces.conversation({ sessionId, sp })));
    }
    case 'OPEN_MY_WORLD': return open(surfaces.myWorld);
    case 'OPEN_UNDERSTANDING': return open(surfaces.understanding);
    case 'OPEN_REPLY_PREFERENCES': return open(surfaces.replyPreferences);
    case 'OPEN_INTRODUCTIONS': return open(surfaces.introductions);
    case 'SHARED_WORLD_INVITE': return open(() => surfaces.sharedInvite({ name: text('name'), purpose: text('purpose'), sourceTurnId: target.sourceTurnId ?? null }));
    case 'PUBLIC_DRAFT': {
      const title = text('title');
      const words = text('text');
      if (title === null || words === null || !surfaces.canDraftPublic()) return false;
      return open(() => surfaces.publicDraft({ title, text: words }));
    }
    case 'REPLAY':
    case 'VIDEO_EXPORT': {
      if (target.resolution === 'UNRESOLVED') return open(surfaces.choosePart);
      if (target.range === null) return target.params.part === 'whole' ? open(() => surfaces.replay(null, target.sessionId)) : false;
      return open(() => surfaces.replay(target.range, target.targetSessionId ?? target.sessionId));
    }
    default: return false;
  }
}
