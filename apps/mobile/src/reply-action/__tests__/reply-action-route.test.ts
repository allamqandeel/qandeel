/**
 * RECOVERY-01 Task 9 (WP-D; v1.1 D-T9-2) — the ONE map from a prepared action to its existing surface. The composition
 * supplies the surfaces; each kind opens exactly its own, after the composition prepared once; a Public draft without its
 * words or its compose surface opens nothing; a conversation, a topic or a part opens only where the SERVER resolved it,
 * and a part it could not find opens the reader's own choice of part.
 */
import { routeReplyAction, type ReplyActionSurfaces } from '..';
import type { ReplyActionTarget } from '..';

const SESSION = '33333333-3333-4333-8333-333333333333';
const OTHER = '66666666-6666-4666-8666-666666666666';
const THREAD = '77777777-7777-4777-8777-777777777777';
const SOURCE = '88888888-8888-4888-8888-888888888888';
const PARTS = [{ firstTurnId: '44444444-4444-4444-8444-444444444444', lastTurnId: '55555555-5555-4555-8555-555555555555' }];
const target = (action: ReplyActionTarget['action'], params: ReplyActionTarget['params'] = {}, rest: Partial<ReplyActionTarget> = {}): ReplyActionTarget => ({
  kind: 'OPEN', action, params, sessionId: SESSION, sourceTurnId: SOURCE, resolution: null, targetSessionId: null, targetPosition: null, topicId: null, parts: null, ...rest,
});

function surfaces(canDraft = true) {
  const calls: string[] = [];
  const log = (name: string) => (...args: unknown[]) => { calls.push(args.length ? `${name} ${args.map((a) => JSON.stringify(a)).join(' ')}` : name); };
  const value: ReplyActionSurfaces = {
    prepare: log('prepare'), conversations: log('conversations'), conversation: log('conversation'), topic: log('topic'), myWorld: log('myWorld'),
    understanding: log('understanding'), replyPreferences: log('replyPreferences'), introductions: log('introductions'), sharedInvite: log('sharedInvite'),
    canDraftPublic: () => canDraft, publicDraft: log('publicDraft'), replay: log('replay'), choosePart: log('choosePart'),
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

  it('hands the Shared invitation its suggestion and the reply it came from, and the Replay or video its parts', () => {
    const shared = surfaces();
    expect(routeReplyAction(target('SHARED_WORLD_INVITE', { name: 'بيتنا' }), shared.value)).toBe(true);
    expect(shared.calls).toEqual(['prepare', `sharedInvite {"name":"بيتنا","purpose":null,"sourceTurnId":"${SOURCE}"}`]);
    for (const kind of ['REPLAY', 'VIDEO_EXPORT'] as const) {
      const replay = surfaces();
      expect(routeReplyAction(target(kind, { part: 'recent', exchanges: 2 }, { resolution: 'RESOLVED', targetSessionId: SESSION, parts: PARTS }), replay.value)).toBe(true);
      expect(replay.calls).toEqual(['prepare', `replay ${JSON.stringify(PARTS)} "${SESSION}"`]);
      const whole = surfaces();
      expect(routeReplyAction(target(kind, { part: 'whole' }), whole.value)).toBe(true);
      expect(whole.calls).toEqual(['prepare', `replay null "${SESSION}"`]);
    }
  });

  it('v1.1: a topic part opens in the conversation the server found it in; an unresolved one opens the choice of part', () => {
    const elsewhere = surfaces();
    expect(routeReplyAction(target('REPLAY', { part: 'topic', topic: 'التكلفة' }, { resolution: 'RESOLVED', targetSessionId: OTHER, topicId: THREAD, parts: PARTS }), elsewhere.value)).toBe(true);
    expect(elsewhere.calls).toEqual(['prepare', `replay ${JSON.stringify(PARTS)} "${OTHER}"`]);
    const unresolved = surfaces();
    expect(routeReplyAction(target('VIDEO_EXPORT', { part: 'topic', topic: 'حاجة' }, { resolution: 'UNRESOLVED' }), unresolved.value)).toBe(true);
    expect(unresolved.calls).toEqual(['prepare', 'choosePart']);
    // A recent or topic part with no server parts opens nothing (never a guessed whole).
    const missing = surfaces();
    expect(routeReplyAction(target('REPLAY', { part: 'recent', exchanges: 2 }), missing.value)).toBe(false);
    expect(missing.calls).toEqual([]);
  });

  it('v1.1: a conversation or a topic opens only where the server resolved it', () => {
    const resolved = { resolution: 'RESOLVED' as const, targetSessionId: OTHER, targetPosition: 12, topicId: THREAD };
    const conversation = surfaces();
    expect(routeReplyAction(target('OPEN_CONVERSATION', { topic: 'التكلفة' }, resolved), conversation.value)).toBe(true);
    expect(conversation.calls).toEqual(['prepare', `conversation {"sessionId":"${OTHER}","sp":12}`]);
    const topic = surfaces();
    expect(routeReplyAction(target('OPEN_TOPIC', { topic: 'التكلفة' }, resolved), topic.value)).toBe(true);
    expect(topic.calls).toEqual(['prepare', `topic {"sessionId":"${OTHER}","sp":12,"threadId":"${THREAD}"}`]);
    const unresolved = surfaces();
    expect(routeReplyAction(target('OPEN_TOPIC', { topic: 'التكلفة' }), unresolved.value)).toBe(false);
    expect(unresolved.calls).toEqual([]);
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
