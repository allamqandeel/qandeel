/**
 * RECOVERY-01 Task 9 (WP-D) — the ONE map from a prepared action to its existing surface. The composition supplies the
 * surfaces; each kind opens exactly its own, after the composition prepared once, and a Public draft without its words or
 * its compose surface opens nothing.
 */
import { routeReplyAction, type ReplyActionSurfaces } from '..';
import type { ReplyActionTarget } from '..';

const SESSION = '33333333-3333-4333-8333-333333333333';
const target = (action: ReplyActionTarget['action'], params: ReplyActionTarget['params'] = {}, range: ReplyActionTarget['range'] = null): ReplyActionTarget =>
  ({ kind: 'OPEN', action, params, sessionId: SESSION, range } as ReplyActionTarget);

function surfaces(canDraft = true) {
  const calls: string[] = [];
  const log = (name: string) => (...args: unknown[]) => { calls.push(args.length ? `${name} ${JSON.stringify(args[0])}` : name); };
  const value: ReplyActionSurfaces = {
    prepare: log('prepare'), conversations: log('conversations'), myWorld: log('myWorld'), understanding: log('understanding'),
    replyPreferences: log('replyPreferences'), introductions: log('introductions'), sharedInvite: log('sharedInvite'),
    canDraftPublic: () => canDraft, publicDraft: log('publicDraft'), replay: log('replay'),
  };
  return { value, calls };
}

describe('routeReplyAction', () => {
  it('opens each navigation kind on exactly its own surface, after one prepare', () => {
    for (const [kind, surface] of [['OPEN_CONVERSATIONS', 'conversations'], ['OPEN_MY_WORLD', 'myWorld'], ['OPEN_UNDERSTANDING', 'understanding'],
      ['OPEN_REPLY_PREFERENCES', 'replyPreferences'], ['OPEN_INTRODUCTIONS', 'introductions']] as const) {
      const s = surfaces();
      expect(routeReplyAction(target(kind), s.value)).toBe(true);
      expect(s.calls).toEqual(['prepare', surface]);
    }
  });

  it('hands the Shared invitation its suggestion, and the Replay or video its range', () => {
    const shared = surfaces();
    expect(routeReplyAction(target('SHARED_WORLD_INVITE', { name: 'بيتنا' }), shared.value)).toBe(true);
    expect(shared.calls).toEqual(['prepare', 'sharedInvite {"name":"بيتنا","purpose":null}']);
    const range = { firstTurnId: '44444444-4444-4444-8444-444444444444', lastTurnId: '55555555-5555-4555-8555-555555555555' };
    for (const kind of ['REPLAY', 'VIDEO_EXPORT'] as const) {
      const replay = surfaces();
      expect(routeReplyAction(target(kind, { part: 'recent', exchanges: 2 }, range), replay.value)).toBe(true);
      expect(replay.calls).toEqual(['prepare', `replay ${JSON.stringify(range)}`]);
      const whole = surfaces();
      expect(routeReplyAction(target(kind, { part: 'whole' }), whole.value)).toBe(true);
      expect(whole.calls).toEqual(['prepare', 'replay null']);
    }
  });

  it('opens a Public draft only with its words and its compose surface; otherwise nothing, not even prepare', () => {
    const ok = surfaces();
    expect(routeReplyAction(target('PUBLIC_DRAFT', { title: 'ت', text: 'نص' }), ok.value)).toBe(true);
    expect(ok.calls).toEqual(['prepare', 'publicDraft {"title":"ت","text":"نص"}']);
    const noCompose = surfaces(false);
    expect(routeReplyAction(target('PUBLIC_DRAFT', { title: 'ت', text: 'نص' }), noCompose.value)).toBe(false);
    expect(noCompose.calls).toEqual([]);
    const noWords = surfaces();
    expect(routeReplyAction(target('PUBLIC_DRAFT', { title: 'ت' }), noWords.value)).toBe(false);
    expect(noWords.calls).toEqual([]);
  });
});
