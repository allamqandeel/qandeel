/**
 * RECOVERY-01 Task 9 (WP-D) — the ONE map from a prepared action to the existing surface it opens.
 *
 * The integration layer supplies the surfaces and invents no action identity of its own (T-12 §28.1–3): it never names an
 * action kind. Each surface is an existing one — opening shows it, prepared; every creation, invitation, draft or export
 * still happens there, by the reader. A Public draft needs its words and the compose surface; without them nothing opens.
 */
import type { ReplyActionTarget } from './reply-action-controller';

export interface ReplyActionSurfaces {
  /** Called once, just before a surface is opened (the composition closes what was over it). */
  readonly prepare: () => void;
  readonly conversations: () => void;
  readonly myWorld: () => void;
  readonly understanding: () => void;
  readonly replyPreferences: () => void;
  readonly introductions: () => void;
  /** The Shared invitation, with QANDEEL's suggested name and purpose beside it (shown, editable, never sent). */
  readonly sharedInvite: (suggestion: { readonly name: string | null; readonly purpose: string | null }) => void;
  /** Whether a private Public draft can be opened now (the compose surface exists). */
  readonly canDraftPublic: () => boolean;
  readonly publicDraft: (words: { readonly title: string; readonly text: string }) => void;
  /** The Replay player on the whole conversation (null) or on the resolved part; a video is created there, by the reader. */
  readonly replay: (range: { readonly firstTurnId: string; readonly lastTurnId: string } | null) => void;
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
    case 'OPEN_MY_WORLD': return open(surfaces.myWorld);
    case 'OPEN_UNDERSTANDING': return open(surfaces.understanding);
    case 'OPEN_REPLY_PREFERENCES': return open(surfaces.replyPreferences);
    case 'OPEN_INTRODUCTIONS': return open(surfaces.introductions);
    case 'SHARED_WORLD_INVITE': return open(() => surfaces.sharedInvite({ name: text('name'), purpose: text('purpose') }));
    case 'PUBLIC_DRAFT': {
      const title = text('title');
      const words = text('text');
      if (title === null || words === null || !surfaces.canDraftPublic()) return false;
      return open(() => surfaces.publicDraft({ title, text: words }));
    }
    case 'REPLAY':
    case 'VIDEO_EXPORT': return open(() => surfaces.replay(target.range));
    default: return false;
  }
}
