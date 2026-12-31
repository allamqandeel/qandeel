/**
 * COSMOS E-2 corrections, Slice B (the Product Owner's D-2, 2026-11-20) — the Personal conversation catalog: the wire
 * client, the presentation controller and the copy gate.
 */
import { ConversationCatalogApiClient, ConversationSessionApiClient, type RuntimeHttpFetch } from '../../runtime-entry';
import { CONVERSATION_CATALOG_COPY_GATE, conversationCatalogCopy } from '../catalog/copy';
import { conversationCopy } from '../copy';
import { conversationDisplayName, createConversationCatalogController } from '../conversation-catalog-controller';

const SESSION_1 = '11111111-1111-4111-8111-111111111111';
const SESSION_2 = '22222222-2222-4222-8222-222222222222';
const row = (id: string, overrides: Record<string, unknown> = {}) => ({
  id, status: 'ACTIVE', channel: 'TEXT', created_at: '2026-01-02T00:00:00.000Z', updated_at: 'n', last_activity_at: 'n', closed_at: null,
  client_request_id: null, title: null, title_at: null, opening: null, last_turn_at: null, turn_count: 0, listed_at: '2026-12-01T00:00:00.000Z', ...overrides,
});

type Call = { url: string; method: string; body: string | null; headers: Record<string, string> };
function http(responder: (call: Call) => { status: number; body: unknown }) {
  const calls: Call[] = [];
  const fetch: RuntimeHttpFetch = async (url, init) => {
    const call = { url, method: init?.method ?? 'GET', body: init?.body ?? null, headers: init?.headers ?? {} };
    calls.push(call);
    const { status, body } = responder(call);
    return { ok: status >= 200 && status < 300, status, json: async () => body };
  };
  return { calls, fetch };
}

describe('Slice B — the catalog wire client', () => {
  it('lists the caller’s conversations from GET /conversation/sessions and decodes exactly what the rows carry', async () => {
    const h = http(() => ({ status: 200, body: [row(SESSION_1, { title: 'Named', opening: 'first words', last_turn_at: '2026-02-01T00:00:00.000Z', turn_count: 3 }), row(SESSION_2)] }));
    const client = new ConversationCatalogApiClient({ baseUrl: 'https://api.test', fetch: h.fetch });
    const outcome = await client.listSessions();
    expect(h.calls).toEqual([expect.objectContaining({ url: 'https://api.test/conversation/sessions?limit=50', method: 'GET', body: null })]);
    expect(outcome).toEqual({
      kind: 'LISTED',
      entries: [
        { sessionId: SESSION_1, status: 'ACTIVE', createdAt: '2026-01-02T00:00:00.000Z', title: 'Named', opening: 'first words', lastTurnAt: '2026-02-01T00:00:00.000Z', turnCount: 3, listedAt: '2026-12-01T00:00:00.000Z' },
        { sessionId: SESSION_2, status: 'ACTIVE', createdAt: '2026-01-02T00:00:00.000Z', title: null, opening: null, lastTurnAt: null, turnCount: 0, listedAt: '2026-12-01T00:00:00.000Z' },
      ],
      hasOlder: false,
    });
  });

  it('refuses a malformed list whole, and names the three typed failures', async () => {
    const malformed = new ConversationCatalogApiClient({ baseUrl: 'https://api.test', fetch: http(() => ({ status: 200, body: [row(SESSION_1), { id: 'nope' }] })).fetch });
    expect(await malformed.listSessions()).toEqual({ kind: 'UNAVAILABLE', detail: 'a catalog row is malformed' });
    const unauthenticated = new ConversationCatalogApiClient({ baseUrl: 'https://api.test', fetch: http(() => ({ status: 401, body: {} })).fetch });
    expect(await unauthenticated.listSessions()).toEqual({ kind: 'UNAUTHENTICATED' });
    const down = new ConversationCatalogApiClient({ baseUrl: 'https://api.test', fetch: async () => { throw new Error('offline'); } });
    expect(await down.listSessions()).toEqual({ kind: 'UNAVAILABLE', detail: 'offline' });
    const notList = new ConversationCatalogApiClient({ baseUrl: 'https://api.test', fetch: http(() => ({ status: 200, body: { items: [] } })).fetch });
    expect(await notList.listSessions()).toEqual({ kind: 'UNAVAILABLE', detail: 'the catalog is not a list' });
  });

  it('renames through PATCH /conversation/sessions/:id/title with the words only, and reads the server’s own answer', async () => {
    const h = http(() => ({ status: 200, body: { session_id: SESSION_1, title: 'My topic', created_at: 'now' } }));
    const client = new ConversationCatalogApiClient({ baseUrl: 'https://api.test', fetch: h.fetch });
    expect(await client.renameSession(SESSION_1, '  My   topic ')).toEqual({ kind: 'RENAMED', sessionId: SESSION_1, title: 'My topic' });
    expect(h.calls[0].url).toBe(`https://api.test/conversation/sessions/${SESSION_1}/title`);
    expect(h.calls[0].method).toBe('PATCH');
    expect(JSON.parse(h.calls[0].body as string)).toEqual({ title: '  My   topic ' });
    expect(await new ConversationCatalogApiClient({ baseUrl: 'https://api.test', fetch: http(() => ({ status: 404, body: {} })).fetch }).renameSession(SESSION_1, 'x')).toEqual({ kind: 'NOT_FOUND' });
    expect(await new ConversationCatalogApiClient({ baseUrl: 'https://api.test', fetch: http(() => ({ status: 400, body: {} })).fetch }).renameSession(SESSION_1, '')).toEqual({ kind: 'REFUSED', status: 400 });
    // An answer naming another Session is refused: the row shown must be the one renamed.
    expect(await new ConversationCatalogApiClient({ baseUrl: 'https://api.test', fetch: http(() => ({ status: 200, body: { session_id: SESSION_2, title: 'x', created_at: 'n' } })).fetch }).renameSession(SESSION_1, 'x'))
      .toEqual({ kind: 'UNAVAILABLE', detail: 'the renamed row is malformed' });
  });

  it('Slice A — aliases a Thread through PATCH /conversation/threads/:id/alias with the words only, and reads the server’s own answer', async () => {
    const h = http(() => ({ status: 200, body: { thread_id: 'thread-1', alias: 'My manager', created_at: 'now' } }));
    const client = new ConversationCatalogApiClient({ baseUrl: 'https://api.test', fetch: h.fetch });
    expect(await client.setThreadAlias('thread-1', ' My  manager ')).toEqual({ kind: 'ALIASED', threadId: 'thread-1', alias: 'My manager' });
    expect(h.calls[0].url).toBe('https://api.test/conversation/threads/thread-1/alias');
    expect(h.calls[0].method).toBe('PATCH');
    expect(JSON.parse(h.calls[0].body as string)).toEqual({ alias: ' My  manager ' });
    expect(await new ConversationCatalogApiClient({ baseUrl: 'https://api.test', fetch: http(() => ({ status: 404, body: {} })).fetch }).setThreadAlias('thread-1', 'x')).toEqual({ kind: 'NOT_FOUND' });
    expect(await new ConversationCatalogApiClient({ baseUrl: 'https://api.test', fetch: http(() => ({ status: 200, body: { thread_id: 'other', alias: 'x', created_at: 'n' } })).fetch }).setThreadAlias('thread-1', 'x'))
      .toEqual({ kind: 'UNAVAILABLE', detail: 'the aliased row is malformed' });
  });

  it('the Session client sends the client request identity only when one is given, and the 0030 shape otherwise', async () => {
    const h = http(() => ({ status: 201, body: row(SESSION_1) }));
    const client = new ConversationSessionApiClient({ baseUrl: 'https://api.test', fetch: h.fetch });
    expect((await client.createSession('token')).kind).toBe('CREATED');
    expect(h.calls[0].body).toBeNull();
    expect(h.calls[0].headers['Content-Type']).toBeUndefined();
    expect((await client.createSession('token', 'request-1')).kind).toBe('CREATED');
    expect(JSON.parse(h.calls[1].body as string)).toEqual({ clientRequestId: 'request-1' });
    expect(h.calls[1].headers['Content-Type']).toBe('application/json');
  });
});

describe('Slice B — the catalog controller', () => {
  const transport = (list: ConversationCatalogApiClient['listSessions'], rename?: ConversationCatalogApiClient['renameSession']) => ({
    listSessions: list,
    renameSession: rename ?? (async () => ({ kind: 'UNAVAILABLE' as const, detail: 'none' })),
    setThreadAlias: async (threadId: string, alias: string) => (alias === 'bad' ? { kind: 'REFUSED' as const, status: 400 } : { kind: 'ALIASED' as const, threadId, alias }),
  });
  const entry = (sessionId: string, title: string | null = null) => ({ sessionId, status: 'ACTIVE' as const, createdAt: 'n', title, opening: null, lastTurnAt: null, turnCount: 0, listedAt: '2026-12-01T00:00:00.000Z' });

  it('reads the list on refresh, marks the open Session, and never doubles a read in flight', async () => {
    let resolve: (value: Awaited<ReturnType<ConversationCatalogApiClient['listSessions']>>) => void = () => undefined;
    let reads = 0;
    const controller = createConversationCatalogController({
      transport: transport(() => { reads += 1; return new Promise((r) => { resolve = r; }); }),
      currentSessionId: SESSION_1,
      isCurrent: () => true,
    });
    expect(controller.getState()).toEqual({ status: 'IDLE', entries: [], older: 'NONE', currentSessionId: SESSION_1, renaming: null, renameFailed: false });
    controller.refresh();
    controller.refresh();
    expect(reads).toBe(1);
    expect(controller.getState().status).toBe('LOADING');
    resolve({ kind: 'LISTED', entries: [entry(SESSION_2), entry(SESSION_1)], hasOlder: false });
    await Promise.resolve(); await Promise.resolve();
    expect(controller.getState().status).toBe('READY');
    expect(controller.getState().entries.map((e) => e.sessionId)).toEqual([SESSION_2, SESSION_1]);
  });

  it('an unavailable list is UNAVAILABLE, never an empty list', async () => {
    const controller = createConversationCatalogController({ transport: transport(async () => ({ kind: 'UNAVAILABLE', detail: 'x' })), currentSessionId: SESSION_1, isCurrent: () => true });
    controller.refresh();
    await Promise.resolve(); await Promise.resolve();
    expect(controller.getState().status).toBe('UNAVAILABLE');
    expect(controller.getState().entries).toEqual([]);
  });

  it('a rename updates the row from the server’s answer; a refused rename is reported and changes nothing', async () => {
    const controller = createConversationCatalogController({
      transport: transport(async () => ({ kind: 'LISTED', entries: [entry(SESSION_1, 'Old')], hasOlder: false }), async (sessionId, title) => (title === 'bad' ? { kind: 'REFUSED', status: 400 } : { kind: 'RENAMED', sessionId, title })),
      currentSessionId: SESSION_1,
      isCurrent: () => true,
    });
    controller.refresh();
    await Promise.resolve(); await Promise.resolve();
    controller.beginRename(SESSION_1);
    expect(controller.getState().renaming).toBe(SESSION_1);
    expect(await controller.rename(SESSION_1, 'bad')).toBe(false);
    expect(controller.getState()).toEqual(expect.objectContaining({ renaming: SESSION_1, renameFailed: true }));
    expect(controller.getState().entries[0].title).toBe('Old');
    expect(await controller.rename(SESSION_1, 'New')).toBe(true);
    expect(controller.getState()).toEqual(expect.objectContaining({ renaming: null, renameFailed: false }));
    expect(controller.getState().entries[0].title).toBe('New');
  });

  it('Slice A — a Thread alias is appended through the transport and answers true only on the server’s own ALIASED', async () => {
    const controller = createConversationCatalogController({ transport: transport(async () => ({ kind: 'LISTED', entries: [], hasOlder: false })), currentSessionId: SESSION_1, isCurrent: () => true });
    await expect(controller.renameThread('thread-1', 'My manager')).resolves.toBe(true);
    await expect(controller.renameThread('thread-1', 'bad')).resolves.toBe(false);
    controller.retire();
    await expect(controller.renameThread('thread-1', 'late')).resolves.toBe(false);
  });

  it('a retired controller applies nothing late', async () => {
    let current = true;
    const controller = createConversationCatalogController({ transport: transport(async () => ({ kind: 'LISTED', entries: [entry(SESSION_1)], hasOlder: false })), currentSessionId: SESSION_1, isCurrent: () => current });
    controller.refresh();
    current = false;
    controller.retire();
    await Promise.resolve(); await Promise.resolve();
    expect(controller.getState().entries).toEqual([]);
  });

  it('a row is shown under the person’s title, else their first words, else nothing', () => {
    expect(conversationDisplayName({ title: 'Mine', opening: 'first' })).toBe('Mine');
    expect(conversationDisplayName({ title: '  ', opening: 'first' })).toBe('first');
    expect(conversationDisplayName({ title: null, opening: null })).toBeNull();
  });
});

describe('Slice B — the copy gate', () => {
  // The PO COPY GATE DECISION of 2026-11-21 (COSMOS E-2): every row, byte-exact, Arabic authoritative.
  const APPROVED = {
    entryName: ['المحادثات', 'Conversations'],
    title: ['المحادثات', 'Conversations'],
    back: ['رجوع', 'Back'],
    newChat: ['محادثة جديدة', 'New chat'],
    untitled: ['بلا عنوان', 'Untitled'],
    current: ['الحالية', 'Current'],
    rename: ['تغيير الاسم', 'Rename'],
    renameFieldName: ['اسم المحادثة', 'Conversation name'],
    save: ['حفظ', 'Save'],
    cancel: ['إلغاء', 'Cancel'],
    loading: ['جارٍ تحميل المحادثات…', 'Loading conversations…'],
    unavailable: ['تعذّر عرض المحادثات الآن.', "Conversations can't be shown right now."],
    tryAgain: ['إعادة المحاولة', 'Try again'],
    busy: ['أكمل الإجراء الحالي أولًا.', 'Finish the current action first.'],
  } as const;

  it('is CLOSED: all 14 rows APPROVED by the Product Owner on 2026-11-21, none PROPOSED, each byte-exact', () => {
    expect(CONVERSATION_CATALOG_COPY_GATE.status).toMatch(/^COSMOS E-2 PRODUCT COPY GATE \(Slice B\) — CLOSED — 14 rows APPROVED by the Product Owner, 2026-11-21/u);
    expect(CONVERSATION_CATALOG_COPY_GATE.proposed).toEqual([]);
    expect([...CONVERSATION_CATALOG_COPY_GATE.approved].sort()).toEqual(Object.keys(APPROVED).sort());
    for (const [index, language] of (['ar', 'en'] as const).entries()) {
      const copy = conversationCatalogCopy(language);
      expect(Object.keys(copy).sort()).toEqual(Object.keys(APPROVED).sort());
      for (const [key, pair] of Object.entries(APPROVED)) expect(copy[key as keyof typeof APPROVED]).toBe(pair[index]);
    }
  });

  it('Try again is the frozen VI-01 T03 wording, byte-identical in both languages', () => {
    for (const language of ['ar', 'en'] as const) expect(conversationCatalogCopy(language).tryAgain).toBe(conversationCopy(language).tryAgain);
  });
});

describe('R3 WP3 (0327) — the whole list, a page at a time', () => {
  const at = (n: number) => `2026-12-01T00:${String(59 - n).padStart(2, '0')}:00.000Z`;
  const entry = (n: number) => ({ sessionId: `${String(n).padStart(8, '0')}-1111-4111-8111-111111111111`, status: 'IDLE' as const, createdAt: at(n), title: null, opening: null, lastTurnAt: at(n), turnCount: 2, listedAt: at(n) });
  const ids = (c: ReturnType<typeof createConversationCatalogController>) => c.getState().entries.map((e) => Number(e.sessionId.slice(0, 8)));
  const settle = async () => { for (let n = 0; n < 4; n += 1) await Promise.resolve(); };

  it('asks for the page after the last row it holds, and says whether there is more', async () => {
    const wire = (n: number) => ({ ...row(entry(n).sessionId), listed_at: at(n) });
    const h = http((call) => ({ status: 200, body: call.url.includes('before=') ? [wire(50)] : Array.from({ length: 50 }, (_, n) => wire(n)) }));
    const client = new ConversationCatalogApiClient({ baseUrl: 'https://api.test', fetch: h.fetch });
    const first = await client.listSessions();
    expect(first).toMatchObject({ kind: 'LISTED', hasOlder: true });
    if (first.kind !== 'LISTED') throw new Error('unreachable');
    expect(await client.listSessions(first.entries[49])).toMatchObject({ kind: 'LISTED', hasOlder: false });
    expect(h.calls.map((c) => c.url)).toEqual([
      'https://api.test/conversation/sessions?limit=50',
      `https://api.test/conversation/sessions?limit=50&beforeAt=${encodeURIComponent(at(49))}&before=${entry(49).sessionId}`,
    ]);
  });

  it('older pages are added below; a refresh keeps them; a failed page is said and tried again', async () => {
    let head = [entry(1), entry(2)];
    const answers: ('FAIL' | 'OK')[] = ['FAIL', 'OK'];
    const controller = createConversationCatalogController({
      transport: {
        listSessions: async (after) => (after === undefined ? { kind: 'LISTED', entries: head, hasOlder: true }
          : answers.shift() === 'FAIL' ? { kind: 'UNAVAILABLE', detail: 'x' } : { kind: 'LISTED', entries: [entry(3)], hasOlder: false }),
        renameSession: async () => ({ kind: 'UNAVAILABLE', detail: 'x' }), setThreadAlias: async () => ({ kind: 'UNAVAILABLE', detail: 'x' }),
      },
      currentSessionId: SESSION_1, isCurrent: () => true,
    });
    controller.refresh(); await settle();
    expect(controller.getState().older).toBe('MORE');
    controller.loadOlder(); await settle();
    expect([ids(controller), controller.getState().older, controller.getState().status]).toEqual([[1, 2], 'UNAVAILABLE', 'READY']);
    controller.loadOlder(); await settle();
    expect([ids(controller), controller.getState().older]).toEqual([[1, 2, 3], 'NONE']);
    head = [entry(0), entry(1)];
    controller.refresh(); await settle();
    // 2 is older than the page's last row now, and is still shown once.
    expect([ids(controller), controller.getState().older]).toEqual([[0, 1, 2, 3], 'NONE']);
    controller.loadOlder(); await settle();
    expect(ids(controller)).toEqual([0, 1, 2, 3]);
  });
});
