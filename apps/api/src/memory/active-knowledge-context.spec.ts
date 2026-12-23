import { personCachePurge } from '../cognition/person-cache-purge';
import { MEMORY_BUDGET_BYTES } from '../intelligence-runtime/integrated-context-budget-contract';
import { MEMORY_ACTIVE_KNOWLEDGE_GUIDANCE, renderMemoryContextGuidance, type ModelRouterMemoryContext } from '../model-router/model-router.types';
import {
  ACTIVE_KNOWLEDGE_POLICY, ActiveKnowledgeContextService, activeKnowledgeEnabled, composeActiveMemoryContext, parseActiveKnowledge, pictureCarries,
  type ActiveKnowledgeItem, type ActiveKnowledgeTurn,
} from './active-knowledge-context';
import { MEANING_HITS_WAIT_MS, MemoryRetrieverService } from './memory-retriever.service';
import type { PersonalKnowledgeSource } from './memory.types';

const id = (n: number) => `${String(n).padStart(8, '0')}-0000-4000-8000-000000000000`;
const USER = id(901); const OTHER_USER = id(902);
const item = (n: number, over: Partial<ActiveKnowledgeItem> = {}): ActiveKnowledgeItem => ({ id: id(n), type: 'PERSONAL_FACT', content: `حقيقة رقم ${n}`, source: 'USER_STATED', subject: 'SELF',
  temporal: 'CURRENT', ended: false, pending: null, lastStatedAt: '2026-12-01T10:00:00Z', personName: null, personRelation: null, ...over });
const answer = (over: Record<string, unknown> = {}) => ({ state: 'ACTIVE', version: 'a'.repeat(32), changed: true, valid: [], picture: [{ id: id(1), sentence: 'بيمر بفترة انتقال في شغله.', rests: [id(30)] }],
  pending: [item(2, { type: 'GOAL', content: 'مستني رد الشركة.', pending: 'OPEN' })], direct: [], inPlay: ['الشغل الجديد'], bundles: [{ key: 'الشغل الجديد', items: [item(3), item(4)] }], ...over });
const knowledge = (n: number, over: Partial<PersonalKnowledgeSource> = {}): PersonalKnowledgeSource => ({ id: id(n), type: 'PERSONAL_FACT', content: `معلومة ثابتة ${n}`, source: 'USER_STATED',
  importance: 3, created_at: '2026-11-01T00:00:00Z', expires_at: null, subject: 'SELF', slot: null, temporal: 'CURRENT', last_stated_at: '2026-11-01T00:00:00Z', restated_count: 0,
  ended: false, unsettled: false, ...over } as PersonalKnowledgeSource);

describe('Active Knowledge Context (ISR-01 Stage 4, Step 3)', () => {
  const env = process.env.ISR_ACTIVE_KNOWLEDGE;
  beforeEach(() => { process.env.ISR_ACTIVE_KNOWLEDGE = 'on'; });
  afterEach(() => { if (env === undefined) delete process.env.ISR_ACTIVE_KNOWLEDGE; else process.env.ISR_ACTIVE_KNOWLEDGE = env; });
  const service = (rpc: jest.Mock) => new ActiveKnowledgeContextService({ rpc } as never);

  it('is inert unless the deployment switches it on: no read is made', async () => {
    delete process.env.ISR_ACTIVE_KNOWLEDGE;
    expect(activeKnowledgeEnabled()).toBe(false);
    const rpc = jest.fn();
    expect(await service(rpc).turn(USER, [], [])).toBeNull();
    expect(rpc).not.toHaveBeenCalled();
  });

  it('one fenced read per turn, bounded; it is never told that anything is already loaded (nothing is retained)', async () => {
    const rpc = jest.fn().mockResolvedValue(answer());
    const s = service(rpc);
    const turn = await s.turn(USER, [id(3), 'not-a-uuid'], ['شغل']);
    expect(rpc).toHaveBeenCalledTimes(1);
    expect(rpc).toHaveBeenCalledWith('server_active_knowledge_v1', { p_user_id: USER, p_hit_memory_ids: [id(3)], p_terms: ['شغل'], p_direct_ids: [], p_retained_ids: [], p_loaded_keys: [],
      p_wanted_keys: [], p_known_version: null }, { timeoutMs: ACTIVE_KNOWLEDGE_POLICY.readTimeoutMs });
    expect(turn?.bundles.map((bundle) => bundle.key)).toEqual(['الشغل الجديد']);
    await s.turn(USER, [], []);
    expect(rpc.mock.calls[1][1]).toMatchObject({ p_retained_ids: [], p_loaded_keys: [], p_wanted_keys: ['الشغل الجديد'], p_known_version: 'a'.repeat(32) });
  });

  it('D2: the Memories the turn\'s unified search found are asked for as items (bounded, each once) and also count as hits; what the database serves of them is returned', async () => {
    const rpc = jest.fn().mockResolvedValue(answer({ direct: [item(7), item(8)] }));
    const many = Array.from({ length: 20 }, (_, n) => id(700 + n));
    const turn = await service(rpc).turn(USER, [id(3)], ['شغل'], [id(7), 'not-a-uuid', id(7), id(8), ...many]);
    const sent = rpc.mock.calls[0][1] as { p_direct_ids: string[]; p_hit_memory_ids: string[] };
    expect(sent.p_direct_ids).toEqual([id(7), id(8), ...many].slice(0, ACTIVE_KNOWLEDGE_POLICY.maxDirectHits));
    expect(sent.p_hit_memory_ids.slice(0, 2)).toEqual([id(7), id(8)]);
    expect(sent.p_hit_memory_ids).toContain(id(3));
    expect(turn?.direct.map((entry) => entry.id)).toEqual([id(7), id(8)]);
    expect(parseActiveKnowledge(answer({ direct: [{ id: 'bad' }] }))).toBeNull();
    expect(parseActiveKnowledge(answer({ direct: undefined }))).toBeNull();
    expect(parseActiveKnowledge(answer({ picture: [{ id: id(1), sentence: 'x' }] }))).toBeNull();
  });

  it('keeps key NAMES only between turns: no item, no sentence, no content', async () => {
    const s = service(jest.fn().mockResolvedValue(answer()));
    await s.turn(USER, [], []);
    const held = JSON.stringify([...(s as unknown as { kept: Map<string, unknown> }).kept.values()]);
    expect(held).toContain('الشغل الجديد');
    for (const content of ['بيمر بفترة', 'مستني رد', 'حقيقة رقم', id(1), id(3)]) expect(held).not.toContain(content);
  });

  it('a key stays in play for the last turns only, then is no longer asked for; the order of bundles is stable', async () => {
    const rpc = jest.fn()
      .mockResolvedValueOnce(answer({ inPlay: ['ب', 'ا'], bundles: [{ key: 'ا', items: [item(3)] }, { key: 'ب', items: [item(4)] }] }))
      .mockResolvedValueOnce(answer({ inPlay: ['ا', 'ب', 'ج'], bundles: [{ key: 'ا', items: [item(3)] }, { key: 'ب', items: [item(4)] }, { key: 'ج', items: [item(5)] }] }))
      .mockResolvedValue(answer({ inPlay: [], bundles: [] }));
    const s = service(rpc);
    expect((await s.turn(USER, [], []))?.bundles.map((bundle) => bundle.key)).toEqual(['ب', 'ا']);
    expect((await s.turn(USER, [], []))?.bundles.map((bundle) => bundle.key)).toEqual(['ب', 'ا', 'ج']);
    for (let turn = 0; turn < ACTIVE_KNOWLEDGE_POLICY.recencyTurns; turn += 1) await s.turn(USER, [], []);
    await s.turn(USER, [], []);
    expect(rpc.mock.calls.at(-1)?.[1]).toMatchObject({ p_wanted_keys: [] });
  });

  it('FAIL-CLOSED: a failed, late or malformed read transmits nothing of the organization and drops the conversation\'s keys', async () => {
    const rpc = jest.fn().mockResolvedValueOnce(answer()).mockRejectedValueOnce(new Error('timeout')).mockResolvedValueOnce({ state: 'ACTIVE', version: 1 }).mockResolvedValue(answer());
    const s = service(rpc);
    expect(await s.turn(USER, [], [])).not.toBeNull();
    expect(await s.turn(USER, [], [])).toBeNull();
    expect(s.size).toBe(0);
    expect(await s.turn(USER, [], [])).toBeNull();
    await s.turn(USER, [], []);
    expect(rpc.mock.calls.at(-1)?.[1]).toMatchObject({ p_wanted_keys: [], p_known_version: null });
  });

  it('a person the database does not serve (PICTURE not ACTIVE, or consent bars use) gets nothing and keeps nothing', async () => {
    for (const state of ['INACTIVE', 'UNUSABLE']) {
      const s = service(jest.fn().mockResolvedValue({ state }));
      expect(await s.turn(USER, [], [])).toBeNull();
      expect(s.size).toBe(0);
    }
    expect(parseActiveKnowledge({ state: 'INACTIVE' })).toBe('OFF');
    expect(parseActiveKnowledge(answer({ bundles: [{ key: 'x', items: [{ id: 'bad' }] }] }))).toBeNull();
    expect(parseActiveKnowledge(null)).toBeNull();
  });

  it('the person\'s command drops their key names at once; another person\'s are untouched; nothing is shared between people', async () => {
    const s = service(jest.fn().mockResolvedValue(answer()));
    await s.turn(USER, [], []);
    await s.turn(OTHER_USER, [], []);
    personCachePurge.purgePerson(USER);
    expect(s.size).toBe(1);
    const rpc = (s as unknown as { serviceApi: { rpc: jest.Mock } }).serviceApi.rpc;
    await s.turn(OTHER_USER, [], []);
    expect(rpc.mock.calls.at(-1)?.[1]).toMatchObject({ p_user_id: OTHER_USER, p_wanted_keys: ['الشغل الجديد'] });
    await s.turn(USER, [], []);
    expect(rpc.mock.calls.at(-1)?.[1]).toMatchObject({ p_user_id: USER, p_wanted_keys: [], p_known_version: null });
    s.onModuleDestroy();
  });

  it('bounded: an idle conversation starts again; the least recently used conversation goes first', async () => {
    const s = service(jest.fn().mockResolvedValue(answer()));
    await s.turn(USER, [], [], [], 0);
    const rpc = (s as unknown as { serviceApi: { rpc: jest.Mock } }).serviceApi.rpc;
    await s.turn(USER, [], [], [], ACTIVE_KNOWLEDGE_POLICY.sessionTtlMs + 1);
    expect(rpc.mock.calls[1][1]).toMatchObject({ p_wanted_keys: [], p_known_version: null });
    for (let n = 0; n < ACTIVE_KNOWLEDGE_POLICY.maxSessions + 5; n += 1) await s.turn(id(1000 + n), [], []);
    expect(s.size).toBe(ACTIVE_KNOWLEDGE_POLICY.maxSessions);
  });

  describe('what is transmitted', () => {
    const turn: ActiveKnowledgeTurn = { picture: [{ id: id(1), sentence: 'بيمر بفترة انتقال في شغله.', rests: [id(30), id(31)] }],
      pending: [item(2, { type: 'GOAL', content: 'مستني رد الشركة.', pending: 'OPEN' })], direct: [],
      bundles: [{ key: 'الشغل الجديد', items: [item(3), item(4, { ended: true }), item(5, { subject: 'OTHER', personName: 'منى', personRelation: 'أختي' })] }] };
    const noRecall = () => [] as ModelRouterMemoryContext[];

    it('an open matter that is also one of the person\'s standing facts is served once, as awaited (found by the free end-to-end run)', () => {
      const context = composeActiveMemoryContext({ ...turn, bundles: [] }, [{ ...knowledge(10), id: id(2), type: 'GOAL', content: 'مستني رد الشركة.' }, knowledge(11)], noRecall);
      const matter = context.filter((entry) => entry.content === 'مستني رد الشركة.');
      expect(matter).toHaveLength(1);
      expect(matter[0]).toMatchObject({ tier: 'CURRENT', awaitingOutcome: true });
    });

    it('emitted slow-changing first (D3): Picture, the standing facts it does not replace, open matters, bundles, this turn\'s finds, then the lexical recall', () => {
      const recalled: ModelRouterMemoryContext = { type: 'PERSONAL_FACT', content: 'مستدعى', about: 'USER', tier: 'RECALLED' };
      const context = composeActiveMemoryContext({ ...turn, direct: [item(6, { content: 'وُجد بالمعنى' })] }, [knowledge(10), knowledge(11, { type: 'GOAL', content: 'هدف' })], () => [recalled]);
      // RE-ANCHORED by the Knowledge Integrity directive (PO 2026-12-22, §9C; declared): the bundle's ended Memory is not sent for its key alone (S2).
      expect(context.map((entry) => entry.tier)).toEqual(['PICTURE', 'CORE', 'CORE', 'CURRENT', 'RECALLED', 'RECALLED', 'RECALLED', 'RECALLED']);
      expect(context[0]).toEqual({ type: 'PERSONAL_PICTURE', content: 'بيمر بفترة انتقال في شغله.', about: 'USER', tier: 'PICTURE' });
      expect(context[3]).toMatchObject({ content: 'مستني رد الشركة.', tier: 'CURRENT', stated: '2026-12-01', awaitingOutcome: true });
      expect(context.some((entry) => entry.standing === 'HISTORICAL')).toBe(false);
      expect(context[5]).toMatchObject({ about: 'SOMEONE_ELSE', person: 'منى (أختي)' });
      expect(context[6]).toMatchObject({ content: 'وُجد بالمعنى', tier: 'RECALLED' });
      expect(context.at(-1)).toBe(recalled);
    });

    it('D1: the Picture REPLACES the standing facts it was formed from and carries - and only those; with no sentence the standing facts are served exactly as before', () => {
      const facts = [knowledge(30, { content: 'اتنقل شغل جديد' }), knowledge(31, { content: 'مديره الجديد صعب' }), knowledge(32, { content: 'عنده بنت اسمها ليلى' })];
      const contents = (context: ReadonlyArray<ModelRouterMemoryContext>) => context.map((entry) => entry.content);
      const carrying: ActiveKnowledgeTurn = { ...turn, pending: [], bundles: [], picture: [{ id: id(1), sentence: 'اتنقل شغل جديد ومديره الجديد صعب.', rests: [id(30), id(31)] }] };
      const withPicture = contents(composeActiveMemoryContext(carrying, facts, noRecall));
      expect(withPicture).toEqual(['اتنقل شغل جديد ومديره الجديد صعب.', 'عنده بنت اسمها ليلى']);
      const young = contents(composeActiveMemoryContext({ ...turn, picture: [], pending: [], bundles: [] }, facts, noRecall));
      expect(young).toEqual(['اتنقل شغل جديد', 'مديره الجديد صعب', 'عنده بنت اسمها ليلى']);
      // PO amendment 3B: a sentence that rests on facts WITHOUT carrying their detail withholds nothing.
      const summary = contents(composeActiveMemoryContext({ ...turn, pending: [], bundles: [] }, facts, noRecall));
      expect(summary).toEqual(['بيمر بفترة انتقال في شغله.', 'اتنقل شغل جديد', 'مديره الجديد صعب', 'عنده بنت اسمها ليلى']);
      expect(pictureCarries(['بيمر بفترة انتقال في شغله.'], ['مديره الجديد صعب'])).toBe(false);
      expect(pictureCarries(['عنده بنت اسمها ليلى عمرها ٥ سنين'], ['عنده بنت اسمها ليلى'])).toBe(true);
      expect(pictureCarries(['عنده بنت'], ['عنده بنت اسمها ليلى'])).toBe(false);
      // RE-ANCHORED by the Knowledge Integrity directive (PO 2026-12-22, §9B; declared). S1: a Memory the served sentence carries
      // word for word is not sent again even when THIS turn finds it - the specific words are already there, once.
      const found = contents(composeActiveMemoryContext({ ...carrying, direct: [item(31, { content: 'مديره الجديد صعب' })] }, facts, noRecall));
      expect(found).toEqual(['اتنقل شغل جديد ومديره الجديد صعب.', 'عنده بنت اسمها ليلى']);
      // A sentence that only summarises does not stand in for what this turn found: the detail is still served.
      const detail = contents(composeActiveMemoryContext({ ...turn, pending: [], bundles: [], direct: [item(31, { content: 'مديره الجديد صعب' })] }, [], noRecall));
      expect(detail).toEqual(['بيمر بفترة انتقال في شغله.', 'مديره الجديد صعب']);
      // A sentence that is not sent (no room) stands in for nothing.
      const long = { id: id(9), sentence: 'جملة طويلة جدا '.repeat(400), rests: [id(32)] };
      expect(contents(composeActiveMemoryContext({ ...turn, picture: [long], pending: [], bundles: [] }, facts, noRecall))).toEqual(young);
    });

    it('D3: standing facts are emitted oldest first, so a fact learned later lands behind what was already being sent', () => {
      const older = [knowledge(41, { created_at: '2026-10-01T00:00:00Z', content: 'قديم' }), knowledge(42, { type: 'GOAL', created_at: '2026-10-05T00:00:00Z', content: 'هدف قديم' })];
      const before = JSON.stringify(composeActiveMemoryContext({ ...turn, pending: [], bundles: [] }, older, noRecall));
      const after = JSON.stringify(composeActiveMemoryContext({ ...turn, pending: [], bundles: [] }, [knowledge(43, { type: 'RELATIONSHIP_CONTEXT', created_at: '2026-12-20T00:00:00Z', content: 'جديد' }), ...older], noRecall));
      expect(after.startsWith(before.slice(0, -1))).toBe(true);
      expect(after).toContain('جديد');
    });

    it('D2: this turn\'s finds claim their bytes before the wider bundles, and are served once', () => {
      const big = (n: number) => item(n, { content: 'كلام طويل '.repeat(60) + n });
      const crowded: ActiveKnowledgeTurn = { picture: [], pending: [], direct: [big(900), item(3)],
        bundles: Array.from({ length: 16 }, (_, b) => ({ key: `k${b}`, items: [item(3), ...Array.from({ length: 11 }, (_, n) => big(200 + b * 12 + n))] })) };
      const context = composeActiveMemoryContext(crowded, [], noRecall);
      expect(context.filter((entry) => entry.content.endsWith('900'))).toHaveLength(1);
      expect(context.filter((entry) => entry.content === 'حقيقة رقم 3')).toHaveLength(1);
      expect(Buffer.byteLength(renderMemoryContextGuidance(context), 'utf8')).toBeLessThanOrEqual(MEMORY_BUDGET_BYTES);
    });

    it('nothing is served twice, and the recall is told what was served and what is history', () => {
      const exclude: string[][] = []; const historical: string[][] = [];
      const context = composeActiveMemoryContext({ ...turn, pending: [item(3, { pending: 'OPEN' })] }, [knowledge(3)], (served, past) => { exclude.push([...served]); historical.push([...past]); return []; });
      expect(context.filter((entry) => entry.content === 'معلومة ثابتة 3' || entry.content === 'حقيقة رقم 3')).toHaveLength(1);
      // RE-ANCHORED (Knowledge Integrity directive §9C; declared): the ended Memory is not served by its bundle (S2), so the
      // recall may still bring it when the turn's words ask for it - and is told it is history.
      expect(exclude[0]).toEqual(expect.arrayContaining([id(3), id(5)]));
      expect(exclude[0]).not.toContain(id(4));
      expect(historical[0]).toContain(id(4));
    });

    it('S1 / S2 (Knowledge Integrity directive §9): a bundle never repeats what a served sentence carries, and brings no ended knowledge for its key alone; history this turn found is still served', () => {
      const contents = (context: ReadonlyArray<ModelRouterMemoryContext>) => context.map((entry) => [entry.content, entry.standing ?? null]);
      const job = item(30, { content: 'اتنقل شغل جديد' });
      const before = item(40, { content: 'كان شغال في مرسى', ended: true });
      const past = item(41, { content: 'سكن في طنطا زمان', temporal: 'PAST' });
      const now = item(42, { content: 'مرتبه اتحسن' });
      const world: ActiveKnowledgeTurn = { picture: [{ id: id(1), sentence: 'اتنقل شغل جديد.', rests: [id(30)] }], pending: [], direct: [],
        bundles: [{ key: 'الشغل', items: [job, before, past, now] }] };
      const exclude: string[][] = []; const historical: string[][] = [];
      const recall = (served: ReadonlySet<string>, old: ReadonlySet<string>) => { exclude.push([...served]); historical.push([...old]); return []; };
      expect(contents(composeActiveMemoryContext(world, [], recall))).toEqual([['اتنقل شغل جديد.', null], ['مرتبه اتحسن', null]]);
      // The carried Memory counts as served (the recall will not bring it back); the ended ones do not, and are known as history.
      expect([exclude[0].includes(id(30)), exclude[0].includes(id(40)), exclude[0].includes(id(41))]).toEqual([true, false, false]);
      expect(historical[0]).toEqual(expect.arrayContaining([id(40), id(41)]));
      // History is served when THIS turn's own search found it.
      expect(contents(composeActiveMemoryContext({ ...world, direct: [before] }, [], recall))).toEqual([['اتنقل شغل جديد.', null], ['مرتبه اتحسن', null], ['كان شغال في مرسى', 'HISTORICAL']]);
      // With no sentence served, the Memory it would have carried is sent as before.
      expect(contents(composeActiveMemoryContext({ ...world, picture: [] }, [], recall))).toEqual([['اتنقل شغل جديد', null], ['مرتبه اتحسن', null]]);
    });

    it('stays inside the ONE memory slice whatever is in play, and never cuts an item', () => {
      const big = (n: number) => item(n, { content: 'كلام طويل '.repeat(60) + n });
      const heavy: ActiveKnowledgeTurn = { picture: Array.from({ length: 12 }, (_, n) => ({ id: id(n + 1), sentence: 'جملة من الصورة '.repeat(20) + n, rests: [id(9000 + n)] })),
        pending: Array.from({ length: 6 }, (_, n) => big(100 + n)), direct: Array.from({ length: 16 }, (_, n) => big(800 + n)), bundles: Array.from({ length: 16 }, (_, b) => ({ key: `k${b}`, items: Array.from({ length: 12 }, (_, n) => big(200 + b * 12 + n)) })) };
      let room = -1;
      const context = composeActiveMemoryContext(heavy, Array.from({ length: 40 }, (_, n) => knowledge(500 + n)), (_served, _past, maxBytes) => { room = maxBytes; return []; });
      expect(Buffer.byteLength(renderMemoryContextGuidance(context), 'utf8')).toBeLessThanOrEqual(MEMORY_BUDGET_BYTES);
      expect(room).toBeGreaterThan(0);
      expect(context.some((entry) => entry.tier === 'CORE')).toBe(true);
      expect(context.every((entry) => entry.tier === 'PICTURE' || entry.content.startsWith('معلومة') || /\d$/u.test(entry.content))).toBe(true);
    });

    it('what does not change between two turns leads the slice, byte for byte; only the recall of this turn follows it (a provider prefix cache may help, nothing depends on it)', () => {
      const recall = (content: string) => () => [{ type: 'PERSONAL_FACT', content, about: 'USER', tier: 'RECALLED' } as ModelRouterMemoryContext];
      const first = JSON.stringify(composeActiveMemoryContext(turn, [knowledge(10)], recall('الأول')));
      const second = JSON.stringify(composeActiveMemoryContext(turn, [knowledge(10)], recall('التاني مختلف')));
      let shared = 0;
      while (shared < first.length && first[shared] === second[shared]) shared += 1;
      expect(first.slice(0, shared)).toContain('حقيقة رقم 5');
      expect(first.slice(shared)).not.toContain('حقيقة رقم');
    });

    it('the one new guidance sentence is rendered only for a PICTURE item or an awaited matter: every other context is byte-identical to before', () => {
      const legacy: ModelRouterMemoryContext[] = [{ type: 'PERSONAL_FACT', content: 'x', about: 'USER', tier: 'CORE' }];
      expect(renderMemoryContextGuidance(legacy)).not.toContain(MEMORY_ACTIVE_KNOWLEDGE_GUIDANCE);
      expect(renderMemoryContextGuidance(composeActiveMemoryContext(turn, [], noRecall))).toContain(MEMORY_ACTIVE_KNOWLEDGE_GUIDANCE);
    });
  });

  describe('in the retriever', () => {
    const runtime = () => ({ readPersonalKnowledgeSources: jest.fn().mockResolvedValue([knowledge(10)]), listActiveForUser: jest.fn().mockResolvedValue([]),
      retrieveSemanticCandidates: jest.fn().mockResolvedValue([]), readHistoricalMemoryIds: jest.fn().mockResolvedValue(new Set()) });
    const cognition = () => ({ usable: jest.fn(async (_user: string, _kind: string, ids: string[]) => ids), usableNotAnalysed: jest.fn(async () => []) });
    const legacyOf = async (content: string) => new MemoryRetrieverService(runtime() as never, cognition() as never).retrieve(USER, 'token', content, Promise.resolve(true));

    it('served under the Active Knowledge Context when the read answers; otherwise EXACTLY the legacy composition', async () => {
      const active = { turn: jest.fn().mockResolvedValue({ picture: [{ id: id(1), sentence: 'صورة.', rests: [] }], pending: [], direct: [], bundles: [] }) };
      const retriever = new MemoryRetrieverService(runtime() as never, cognition() as never, active as never);
      const context = await retriever.retrieve(USER, 'token', 'ازيك', Promise.resolve(true));
      expect(active.turn).toHaveBeenCalledWith(USER, [], expect.any(Array), []);
      expect(context.map((entry) => entry.tier)).toEqual(['PICTURE', 'CORE']);
      active.turn.mockResolvedValue(null);
      expect(await retriever.retrieve(USER, 'token', 'ازيك', Promise.resolve(true))).toEqual(await legacyOf('ازيك'));
    });

    it('D2: the turn\'s meaning hits reach the one read; a failed search serves the turn by words and keys; a slow one is never waited for past its bound', async () => {
      const active = { turn: jest.fn().mockResolvedValue({ picture: [], pending: [], direct: [item(7)], bundles: [] }) };
      const retriever = new MemoryRetrieverService(runtime() as never, cognition() as never, active as never);
      const context = await retriever.retrieve(USER, 'token', 'ازيك', Promise.resolve(true), Promise.resolve([id(7)]));
      expect(active.turn).toHaveBeenLastCalledWith(USER, [], expect.any(Array), [id(7)]);
      expect(context.map((entry) => entry.content)).toContain('حقيقة رقم 7');
      await retriever.retrieve(USER, 'token', 'ازيك', Promise.resolve(true), Promise.reject(new Error('search')));
      expect(active.turn).toHaveBeenLastCalledWith(USER, [], expect.any(Array), []);
      jest.useFakeTimers();
      try {
        const pending = retriever.retrieve(USER, 'token', 'ازيك', Promise.resolve(true), new Promise<string[]>(() => undefined));
        await jest.advanceTimersByTimeAsync(MEANING_HITS_WAIT_MS + 1);
        await pending;
        expect(active.turn).toHaveBeenLastCalledWith(USER, [], expect.any(Array), []);
      } finally { jest.useRealTimers(); }
    });

    it('never asked without the reply-knowledge gate, or when the reply\'s analysed knowledge is not covered', async () => {
      const active = { turn: jest.fn().mockResolvedValue(null) };
      const retriever = new MemoryRetrieverService(runtime() as never, cognition() as never, active as never);
      await retriever.retrieve(USER, 'token', 'ازيك');
      await retriever.retrieve(USER, 'token', 'ازيك', Promise.resolve(false));
      await retriever.retrieve(USER, 'token', 'ازيك', Promise.reject(new Error('gate')));
      expect(active.turn).not.toHaveBeenCalled();
    });
  });
});
