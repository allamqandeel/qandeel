/**
 * R3 WP3 (`QAN-BL-CONV-02`, contract v2 §5.1) — which conversation the app opens, through the REAL integration owner. The same
 * storage given to a second harness is the same phone after the app was closed; `process` is what a running app remembers.
 */
import { exchange, historyBody, submitBody } from '../../conversation/__fixtures__/conversation';
import { createContinuityStore, type ContinuityStorage, type ProcessMemory } from '../../continuity';
import type { ProductRecoveryStorage } from '../../recovery';
import { harness, serveConversationsOnRequest, settle, type IntegrationHarness } from '../__fixtures__/integration';

interface Phone { readonly continuityStorage: ContinuityStorage; readonly recoveryStorage: ProductRecoveryStorage }
const phoneOf = (h: IntegrationHarness): Phone => ({ continuityStorage: h.continuityStorage, recoveryStorage: h.recoveryStorage });

/** One opening of the app: new unless it is told the app was still running. The server's conversations are `known`. */
async function open(phone: Partial<Phone> = {}, known: readonly string[] = [], process: ProcessMemory = { current: null }) {
  const running = process.current;
  const h = await harness({ ...phone, serve: false, process, initialSession: null });
  const server = serveConversationsOnRequest(h.http, known);
  h.http.on('/turns', (call) => (call.method === 'GET' ? { status: 200, body: historyBody([]) } : { status: 503, body: {} }));
  h.auth.signInWith({ ok: true, value: { userId: 'user-1', accessToken: 'token-1' } });
  if (running !== null) h.process.current = running;
  await h.runtime.auth.signInWithPassword('validation identity', 'validation credential');
  await settle();
  return { h, server };
}
const sessionIn = (url: string) => /sessions\/([^/]+)/u.exec(url)?.[1] ?? '';
const held = (h: IntegrationHarness) => createContinuityStore(h.continuityStorage).read('user-1');

/** A conversation the person wrote in and finished. */
async function talked(phone: Partial<Phone> = {}, known: readonly string[] = []) {
  const { h, server } = await open(phone, known);
  h.http.on('/turns', (call) => (call.method === 'GET'
    ? { status: 200, body: historyBody([]) }
    : { status: 201, body: submitBody(exchange('hello', { key: (JSON.parse(call.body ?? '{}') as { idempotencyKey: string }).idempotencyKey }), sessionIn(call.url)) }));
  const { conversation, bundle } = h.ready();
  conversation.setDraft('hello');
  conversation.send();
  await settle();
  expect(conversation.getState().submission).toBeNull();
  const after = phoneOf(h);
  h.dispose();
  await settle();
  return { sessionId: bundle.sessionId, phone: after, known: [...server] };
}

describe('CONV-02 — a new opening', () => {
  it('ten openings with nothing done create no record on the server, and stay the one same new conversation', async () => {
    let phone: Partial<Phone> = {};
    const seen = new Set<string>();
    for (let visit = 0; visit < 10; visit += 1) {
      const { h } = await open(phone);
      seen.add(h.ready().bundle.sessionId);
      expect(h.http.creates()).toHaveLength(0);
      // Nothing about a conversation the server does not know is asked of it either.
      expect(h.http.matching('/conversation/sessions/')).toHaveLength(0);
      phone = phoneOf(h);
      h.dispose();
    }
    expect(seen.size).toBe(1);
  });

  it('after a finished conversation: a new empty one, with the finished one one tap away', async () => {
    const first = await talked();
    const { h } = await open(first.phone, first.known);
    const runtime = h.ready();
    expect(runtime.bundle.sessionId).not.toBe(first.sessionId);
    expect(runtime.previousConversation()).toBe(first.sessionId);
    expect(h.http.creates()).toHaveLength(0);
    await expect(h.runtime.switchConversation({ kind: 'OPEN', sessionId: first.sessionId })).resolves.toBe('SWITCHED');
    await settle();
    expect(h.ready().bundle.sessionId).toBe(first.sessionId);
    h.dispose();
  });

  it('the app was still running: the same conversation, finished or not begun', async () => {
    const first = await talked();
    const again = await open(first.phone, first.known, { current: { owner: 'user-1', sessionId: first.sessionId, started: true } });
    expect(again.h.ready().bundle.sessionId).toBe(first.sessionId);
    again.h.dispose();
    const NEW = '99999999-9999-4999-8999-999999999999';
    const empty = await open(first.phone, first.known, { current: { owner: 'user-1', sessionId: NEW, started: false } });
    expect(empty.h.ready().bundle.sessionId).toBe(NEW);
    expect(empty.h.http.creates()).toHaveLength(0);
    empty.h.dispose();
  });

  it('unfinished words come back in their own conversation, begun or not, and are never sent by themselves', async () => {
    const first = await talked();
    const a = await open(first.phone, first.known);
    await a.h.runtime.switchConversation({ kind: 'OPEN', sessionId: first.sessionId });
    await settle();
    a.h.ready().conversation.setDraft('half a thought');
    a.h.foreground.set('ACTIVE');
    a.h.foreground.set('INACTIVE');
    await settle();
    a.h.dispose();
    const b = await open(phoneOf(a.h), first.known);
    expect(b.h.ready().bundle.sessionId).toBe(first.sessionId);
    expect(b.h.ready().conversation.getState().draft).toBe('half a thought');
    expect(b.h.http.matching('/turns').filter((call) => call.method === 'POST')).toHaveLength(0);
    // Finished now: the next opening is a new one again.
    b.h.ready().conversation.setDraft('');
    b.h.dispose();
    await settle();
    const c = await open(phoneOf(a.h), first.known);
    expect(c.h.ready().bundle.sessionId).not.toBe(first.sessionId);
    c.h.ready().conversation.setDraft('first words');
    c.h.dispose();
    await settle();
    const d = await open(phoneOf(a.h), first.known);
    expect(d.h.ready().bundle.sessionId).toBe(c.h.ready().bundle.sessionId);
    expect(d.h.ready().conversation.getState().draft).toBe('first words');
    expect(d.h.http.creates()).toHaveLength(0);
    d.h.dispose();
  });

  it('left for the phone’s settings and closed there: the same conversation; and only until they came back', async () => {
    const first = await talked();
    const store = createContinuityStore(first.phone.continuityStorage);
    await store.change('user-1', (now) => ({ ...now, lastOpen: first.sessionId, away: first.sessionId }));
    const { h } = await open(first.phone, first.known);
    expect(h.ready().bundle.sessionId).toBe(first.sessionId);
    h.dispose();
    const later = await open(first.phone, first.known);
    expect(later.h.ready().bundle.sessionId).not.toBe(first.sessionId);
    later.h.dispose();
  });
});

describe('CONV-02 — the first act', () => {
  it('a message creates the record once, under the id the app named; two at once still make one', async () => {
    const { h, server } = await open();
    const { conversation, bundle } = h.ready();
    conversation.setDraft('one');
    conversation.send();
    await Promise.all([bundle.start.ensure(), bundle.start.ensure()]);
    await settle();
    expect(h.http.creates()).toHaveLength(1);
    expect([...server]).toEqual([bundle.sessionId]);
    h.dispose();
  });

  it('offline: the words are not sent, not lost, and no conversation is made; the app opened without the server at all', async () => {
    const { h } = await open();
    h.http.on('/conversation/sessions', () => { throw new Error('offline'); });
    const { conversation } = h.ready();
    conversation.setDraft('still mine');
    conversation.send();
    await settle();
    expect(JSON.stringify(conversation.getState())).toContain('still mine');
    expect(h.http.matching('/turns').filter((call) => call.method === 'POST')).toHaveLength(0);
    h.dispose();
  });

  it('closed while the first message was on its way: the same conversation, asked for again under the same id, the message kept', async () => {
    const { h, server } = await open();
    h.http.on('/turns', (call) => (call.method === 'GET' ? { status: 200, body: historyBody([]) } : new Promise(() => undefined)));
    const { conversation, bundle } = h.ready();
    conversation.setDraft('on its way');
    conversation.send();
    await settle();
    const key = conversation.getState().submission?.key;
    h.dispose();
    await settle();
    const again = await open(phoneOf(h), [...server]);
    expect(again.h.ready().bundle.sessionId).toBe(bundle.sessionId);
    const submission = again.h.ready().conversation.getState().submission;
    expect(submission).toMatchObject({ content: 'on its way', key, phase: 'UNCONFIRMED' });
    expect(again.server.size).toBe(1);
    // Read, never sent again by itself.
    expect(again.h.http.matching('/turns').filter((call) => call.method === 'POST')).toHaveLength(0);
    again.h.dispose();
  });

  it('closed while the first message was on its way and it HAD arrived: it is found, with its reply, and nothing is waiting', async () => {
    const { h, server } = await open();
    h.http.on('/turns', (call) => (call.method === 'GET' ? { status: 200, body: historyBody([]) } : new Promise(() => undefined)));
    const { conversation } = h.ready();
    conversation.setDraft('on its way');
    conversation.send();
    await settle();
    const key = conversation.getState().submission?.key ?? '';
    h.dispose();
    await settle();
    const later = await harness({ ...phoneOf(h), serve: false, process: { current: null }, initialSession: null });
    serveConversationsOnRequest(later.http, [...server]);
    later.http.on('/turns', () => ({ status: 200, body: historyBody([exchange('on its way', { key })]) }));
    later.auth.signInWith({ ok: true, value: { userId: 'user-1', accessToken: 'token-1' } });
    await later.runtime.auth.signInWithPassword('validation identity', 'validation credential');
    await settle();
    const state = later.ready().conversation.getState();
    expect(state.submission).toBeNull();
    expect(state.exchanges).toHaveLength(1);
    expect((await held(later)).work).toEqual({});
    later.dispose();
  });
});

describe('CONV-02 — what leaves the phone', () => {
  it('signing out deletes the unsent words; a session that merely ended keeps them', async () => {
    for (const chosen of [true, false]) {
      const { h } = await open();
      h.ready().conversation.setDraft('private');
      if (chosen) await h.runtime.auth.signOut();
      else h.auth.emit(null, 'SIGNED_OUT');
      await settle();
      expect(JSON.stringify((await held(h)).work).includes('private')).toBe(!chosen);
      h.dispose();
    }
  });

  it('deleting a conversation forgets it whole: its words, and the one tap to it', async () => {
    const first = await talked();
    await createContinuityStore(first.phone.continuityStorage).change('user-1', (now) => ({ ...now, work: { [first.sessionId]: { draft: 'gone', unsent: [] } }, lastOpen: null }));
    const { h } = await open(first.phone, first.known);
    expect(h.ready().previousConversation()).toBe(first.sessionId);
    h.http.on('/deletion', () => ({ status: 200, body: { outcome: 'DELETED' } }));
    await h.ready().catalog.deleteConversation(first.sessionId);
    await settle();
    expect(h.ready().previousConversation()).toBeNull();
    expect((await held(h)).work).toEqual({});
    h.dispose();
  });
});

describe('MOB-07 — a conversation that could not be opened', () => {
  it('is opened again on request, or left for a new one that asks nothing of the server', async () => {
    const first = await talked();
    const running = { current: { owner: 'user-1', sessionId: first.sessionId, started: true } };
    const { h, server } = await open(first.phone, [], running);
    expect(h.phase().kind).toBe('BOOTSTRAP_FAILED');
    await h.runtime.recoverStart('RETRY');
    expect(h.phase().kind).toBe('BOOTSTRAP_FAILED');
    server.add(first.sessionId);
    await h.runtime.recoverStart('RETRY');
    await settle();
    expect(h.ready().bundle.sessionId).toBe(first.sessionId);
    h.dispose();

    const other = await open(first.phone, [], running);
    await other.h.runtime.recoverStart('NEW');
    await settle();
    expect(other.h.ready().bundle.sessionId).not.toBe(first.sessionId);
    // The conversation the server no longer has is not offered again.
    expect(other.h.ready().previousConversation()).toBeNull();
    expect(other.h.http.creates()).toHaveLength(0);
    other.h.dispose();
  });
});
