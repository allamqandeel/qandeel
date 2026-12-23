import {
  BrainKnowledgeEpisodeProvider, KNOWLEDGE_FORMATION_EPISODE_INSTRUCTIONS, KNOWLEDGE_FORMATION_EPISODE_POLICY, KNOWLEDGE_FORMATION_EPISODE_TIMEOUT_MS, EMPTY_ORGANIZATION, episodeData, episodeMaterial, episodeSchema, formOneEpisode, organizeEpisode, parseEpisode, verifyEpisode,
  type EpisodeFormationDeps, type EpisodeMaterial,
} from './knowledge-formation-episode';
import { formationEpisodeAccumulated, formationEpisodeQuietMs, formationEpisodeWorkerEnabled } from './knowledge-formation-episode.host';
import { EMPTY_FORMATION } from './knowledge-formation.types';
import { standingTarget } from './knowledge-formation.verifier';

const id = (n: number) => `${String(n).repeat(8)}-${String(n).repeat(4)}-4${String(n).repeat(3)}-8${String(n).repeat(3)}-${String(n).repeat(12)}`;
const E1 = id(1); const E2 = id(2); const K1 = id(3); const K2 = id(4); const R1 = id(5); const P1 = id(6);
const raw = () => ({
  formed: [
    { id: E1, type: 'PERSONAL_FACT', content: 'قبلت عرض الشغل الجديد.', subject: 'SELF', temporal: 'CURRENT', pending: null, said: '2026-12-20', evidence: true },
    { id: E2, type: 'DECISION_COMMITMENT', content: 'هقدم استقالتي الأسبوع الجاي.', subject: 'SELF', temporal: 'PLANNED', pending: null, said: '2026-12-20', evidence: true },
  ],
  known: [
    { id: K1, type: 'GOAL', content: 'مستني رد الشركة التانية.', subject: 'SELF', temporal: 'PLANNED', pending: 'OPEN' as string | null, said: '2026-12-01', evidence: true },
    { id: K2, type: 'PERSONAL_FACT', content: 'مديري مش بيقدر شغلي.', subject: 'SELF', temporal: 'CURRENT', pending: null, said: '2026-12-20', evidence: true },
  ],
  readings: [{ id: R1, version: 4, status: 'ACTIVE', statement: 'يبدو أن عدم التقدير بيدفعه يسيب شغله.', evidence: [`memory:${K2}`] }],
  picture: [{ id: P1, sentence: 'شغال في شركة ومش مرتاح فيها.' }],
  keys: [{ memoryId: K1, key: 'الشركة التانية' }],
  vocabulary: ['الشركة التانية'],
});
const all = async (_kind: string, ids: readonly string[]) => ids;
const answer = { readings: [{ statement: 'يبدو أنه حسم قراره بالانتقال.', supports: ['e1', 'e2'], contradicts: [] }],
  readingMoves: [{ handle: 'r1', supports: ['e2', 'k2'], contradicts: [], standing: 'STRONGER' }], pending: [{ ref: 'k1', state: 'RESOLVED' }],
  contextKeys: [{ ref: 'e1', keys: ['  الشغل   الجديد '] }, { ref: 'k1', keys: ['الشركة التانية', 'الشغل الجديد'] }],
  picture: { drop: ['p1'], add: [{ sentence: 'بينتقل لشغل جديد بعد ما حس إن شغله مش متقدر.', rests: ['e1', 'k2', 'r1'] }] } };

describe('knowledge formation, the deeper pass (ISR-01 Stage 4 Step 2; Stage 5, 0291)', () => {
  let material: EpisodeMaterial;
  beforeEach(async () => { material = (await episodeMaterial(raw(), all))!; });

  it('is inert unless switched on, and never runs in a test process', () => {
    expect(formationEpisodeWorkerEnabled({ NODE_ENV: 'production' } as never)).toBe(false);
    expect(formationEpisodeWorkerEnabled({ NODE_ENV: 'production', ISR_FORMATION_EPISODE_WORKER: 'on' } as never)).toBe(true);
    expect(formationEpisodeWorkerEnabled({ NODE_ENV: 'test', ISR_FORMATION_EPISODE_WORKER: 'on' } as never)).toBe(false);
  });

  it('sends handles, text and standing only: no id, no version; the conversation text is not part of the request', () => {
    const data = JSON.stringify(episodeData(material));
    for (const secret of [E1, E2, K1, K2, R1, P1, 'version']) expect(data).not.toContain(secret);
    expect(Object.keys(episodeData(material))).toEqual(['formed', 'known', 'knownReadings', 'knownKeys', 'picture']);
    expect(KNOWLEDGE_FORMATION_EPISODE_INSTRUCTIONS).toContain('You are not given the conversation again');
  });

  it('drops what consent does not allow, what carries a secret and what is malformed', async () => {
    const withheld = await episodeMaterial(raw(), async (kind, ids) => (kind === 'MEMORY' ? ids.filter((x) => x !== K2) : []));
    expect(withheld?.known.map((item) => item.memoryId)).toEqual([K1]);
    expect(withheld?.readings).toEqual([]);
    const secret = raw(); secret.formed[0].content = 'my password is hunter2-ABCDEF-123456';
    const safe = await episodeMaterial(secret, all);
    expect(safe?.formed.every((item) => !item.content.includes('hunter2'))).toBe(true);
    expect(await episodeMaterial({ formed: [{ id: 'x' }], known: [], readings: [] }, all)).toBeNull();
    expect(await episodeMaterial(null, all)).toBeNull();
  });

  it('any item may be named as a pending matter, opened, resolved or let go; the shape is refused otherwise', () => {
    const schema = episodeSchema(material) as { properties: { pending: { maxItems: number; items: { properties: { ref: { enum: string[] }; state: { enum: string[] } } } } } };
    expect(schema.properties.pending.items.properties.ref.enum).toEqual(['e1', 'e2', 'k1', 'k2']);
    expect(schema.properties.pending.items.properties.state.enum).toEqual(['OPEN', 'RESOLVED', 'DROPPED']);
    expect(parseEpisode(JSON.stringify(answer), material)).not.toBeNull();
    expect(parseEpisode(JSON.stringify({ ...answer, pending: [{ ref: 'k9', state: 'RESOLVED' }] }), material)).toBeNull();
    expect(parseEpisode(JSON.stringify({ ...answer, pending: [{ ref: 'k1', state: 'WAITING' }] }), material)).toBeNull();
    expect(parseEpisode(JSON.stringify({ ...answer, extra: 1 }), material)).toBeNull();
    expect(parseEpisode('not json', material)).toBeNull();
  });

  it('verifies to ids: evidence once, a canonical standing', () => {
    const formation = verifyEpisode(parseEpisode(JSON.stringify(answer), material)!, material);
    expect(formation.moves).toEqual([{ readingId: R1, expectedVersion: 4, supporting: [E2], contradicting: [], standing: 'SUPPORTED' }]);
    expect(formation.readings[0]).toMatchObject({ supporting: [E1, E2], type: 'INTERPRETIVE', domain: 'GENERAL' });
    expect(formation).toMatchObject({ pendingOpen: [], pendingResolved: [K1], pendingDropped: [] });
  });

  // R-9: what is pending is the model's reading, on any current item; a matter opens once and closes only where one is open.
  it('opens a pending matter on a new or a long-known item, closes only an open one, and never reopens a closed one', async () => {
    const extras = (pending: object[]) => verifyEpisode(parseEpisode(JSON.stringify({ ...answer, readings: [], readingMoves: [], pending }), material)!, material);
    expect(extras([{ ref: 'e2', state: 'OPEN' }, { ref: 'k2', state: 'OPEN' }, { ref: 'k1', state: 'OPEN' }, { ref: 'e1', state: 'RESOLVED' }]))
      .toEqual({ ...EMPTY_FORMATION, pendingOpen: [E2, K2] });
    expect(extras([{ ref: 'k1', state: 'DROPPED' }, { ref: 'k1', state: 'RESOLVED' }])).toEqual({ ...EMPTY_FORMATION, pendingDropped: [K1] });
    const closed = raw(); closed.known[0].pending = 'RESOLVED';
    const after = (await episodeMaterial(closed, all))!;
    expect(JSON.stringify(episodeData(after))).not.toContain('"pending"');
    expect(verifyEpisode({ readings: [], readingMoves: [], pending: [{ ref: 'k1', state: 'OPEN' }] }, after)).toEqual(EMPTY_FORMATION);
  });

  it('forms as many Readings as the stretch gives; never one with no eligible evidence, a restated one, or a sensitive matter the person did not state', async () => {
    const reading = (statement: string, supports: string[]) => ({ statement, supports, contradicts: [] });
    const form = (readings: object[], m = material) => verifyEpisode(parseEpisode(JSON.stringify({ ...answer, readingMoves: [], pending: [], readings }), m)!, m).readings;
    expect(form(Array.from({ length: 9 }, (_, n) => reading(`قراءة رقم ${n}`, ['e1', 'k2'])))).toHaveLength(9);
    expect(form([reading(raw().readings[0].statement, ['e1']), reading('بلا سند', []), reading('He probably has depression.', ['e1', 'e2'])])).toEqual([]);
    const other = raw(); other.formed[0].evidence = false;
    const m = (await episodeMaterial(other, all))!;
    expect(JSON.stringify(episodeData(m))).toContain('"evidence":false');
    expect(form([reading('قراءة', ['e1'])], m)).toEqual([]);
    expect(form([reading('قراءة', ['e1', 'e2'])], m)[0]).toMatchObject({ supporting: [E2] });
  });

  it('maps a standing onto the 0036 edges, or moves nothing', () => {
    expect(standingTarget('ACTIVE', 'STRONGER')).toBe('SUPPORTED');
    expect(standingTarget('SUPPORTED', 'STRONGER')).toBeNull();
    expect(standingTarget('WEAK', 'STRONGER')).toBe('ACTIVE');
    expect(standingTarget('MIXED', 'WEAKER')).toBe('WEAK');
    expect(standingTarget('SUPPORTED', 'NO_LONGER_HOLDS')).toBe('RETIRED');
    expect(standingTarget('ACTIVE', 'UNCHANGED')).toBeNull();
  });

  it('a long stretch and long items go whole: no number of items and no length cut here', async () => {
    const big = raw(); const long = 'حكاية '.repeat(500).trim();
    big.known = Array.from({ length: 70 }, (_, n) => ({ ...big.known[1], id: `${String(n).padStart(8, '0')}-3333-4333-8333-333333333333`, content: long }));
    const m = (await episodeMaterial(big, all))!;
    expect(m.known).toHaveLength(70);
    expect(m.known.every((item) => item.content === long)).toBe(true);
  });

  it('organizes by id: keys as written (trimmed, lower-cased) with their retrieval words, never one the item already carries; a Picture sentence rests on items of this request', () => {
    const organization = organizeEpisode(parseEpisode(JSON.stringify(answer), material)!, material);
    expect(organization.keys.map((entry) => [entry.memoryId, entry.key])).toEqual([[E1, 'الشغل الجديد'], [K1, 'الشغل الجديد']]);
    expect(organization.keys.every((entry) => entry.terms.length > 0 && entry.terms.length <= 6)).toBe(true);
    expect(organization.pictureDrop).toEqual([P1]);
    expect(organization.pictureAdd).toEqual([{ sentence: 'بينتقل لشغل جديد بعد ما حس إن شغله مش متقدر.', memoryIds: [E1, K2], readingIds: [R1] }]);
  });

  it('refuses, by shape, a key or a sentence that names nothing of this request; drops a secret key and a restated sentence', () => {
    expect(parseEpisode(JSON.stringify({ ...answer, contextKeys: [{ ref: 'k9', keys: ['x'] }] }), material)).toBeNull();
    expect(parseEpisode(JSON.stringify({ ...answer, contextKeys: [{ ref: 'e1', keys: [] }] }), material)).toBeNull();
    expect(parseEpisode(JSON.stringify({ ...answer, picture: { drop: ['p2'], add: [] } }), material)).toBeNull();
    expect(parseEpisode(JSON.stringify({ ...answer, picture: { drop: [], add: [{ sentence: 'x', rests: [] }] } }), material)).toBeNull();
    const restated = organizeEpisode({ contextKeys: [{ ref: 'e1', keys: ['my password is hunter2-ABCDEF-123456'] }],
      picture: { drop: [], add: [{ sentence: 'شغال في شركة ومش مرتاح فيها.', rests: ['e1'] }] } }, material);
    expect(restated).toEqual(EMPTY_ORGANIZATION);
  });

  describe('one stretch', () => {
    const claimRow = () => [{ episode_id: id(9), user_id: id(8), session_id: id(7), attempt: 1, material: raw() }];
    const deps = (over: Partial<EpisodeFormationDeps> & { calls?: string[] } = {}): EpisodeFormationDeps & { calls: string[]; committed: unknown[]; organized: unknown[] } => {
      const calls: string[] = []; const committed: unknown[] = []; const organized: unknown[] = [];
      return { calls, committed, organized,
        rpc: (async (name: string, body: Record<string, unknown>) => { calls.push(name); if (name === 'server_claim_formation_episode_v3') return claimRow(); committed.push(body.p_formation); organized.push(body.p_organization); return 'COMPLETED'; }) as never,
        permitted: async () => true, usable: async (_user, _kind, ids) => ids,
        read: async () => ({ kind: 'ANSWER', extras: parseEpisode(JSON.stringify(answer), material) }), ...over };
    };

    it('asks for what is due at a pause OR once enough has gathered while the conversation goes on, within a token budget', async () => {
      const rpc = jest.fn().mockResolvedValue([]);
      await formOneEpisode({ ...deps(), rpc: rpc as never });
      expect(rpc).toHaveBeenCalledWith('server_claim_formation_episode_v3', { p_quiet_ms: 300_000, p_lease_ms: 120_000, p_accumulated: 6, p_token_budget: 6_000 });
    });
    it('claims, reads once, verifies and commits with the claim\'s attempt', async () => {
      const d = deps(); const read = jest.fn(d.read);
      expect(await formOneEpisode({ ...d, read })).toBe('FORMED');
      expect(read).toHaveBeenCalledTimes(1);
      expect(d.calls).toEqual(['server_claim_formation_episode_v3', 'server_complete_formation_episode_v3']);
      expect((d.committed[0] as { moves: unknown[] }).moves).toHaveLength(1);
      expect(d.organized[0]).toMatchObject({ pictureDrop: [P1], pictureAdd: [{ memoryIds: [E1, K2], readingIds: [R1] }] });
    });
    it('nothing due: no read, no commit', async () => {
      const read = jest.fn();
      expect(await formOneEpisode({ ...deps(), rpc: (async () => []) as never, read })).toBe('NONE');
      expect(read).not.toHaveBeenCalled();
    });
    it('without consent the provider is never called and the stretch is committed empty (DONE, not lost)', async () => {
      const d = deps({ permitted: async () => false }); const read = jest.fn();
      expect(await formOneEpisode({ ...d, read })).toBe('NOTHING_TO_FORM');
      expect(read).not.toHaveBeenCalled();
      expect(d.committed).toEqual([EMPTY_FORMATION]);
      expect(d.organized).toEqual([EMPTY_ORGANIZATION]);
    });
    it('one sendable new item is enough to look; none: no provider call, committed empty', async () => {
      const d = deps({ usable: async (_user, kind, ids) => (kind === 'MEMORY' ? ids.filter((x) => x !== E2) : ids) }); const read = jest.fn();
      const reads = jest.fn(d.read);
      await formOneEpisode({ ...d, read: reads });
      expect(reads).toHaveBeenCalledTimes(1);
      expect(await formOneEpisode({ ...deps({ usable: async (_user, kind, ids) => (kind === 'MEMORY' ? ids.filter((x) => x !== E1 && x !== E2) : ids) }), read })).toBe('NOTHING_TO_FORM');
      expect(read).not.toHaveBeenCalled();
    });
    it('an interrupted read commits nothing and leaves the claim to its lease', async () => {
      const d = deps({ read: async () => ({ kind: 'INTERRUPTED' }) });
      expect(await formOneEpisode(d)).toBe('LEFT_FOR_RETRY');
      expect(d.calls).toEqual(['server_claim_formation_episode_v3']);
    });
    it('a malformed answer forms nothing and is committed empty; a lost claim is reported, never retried here', async () => {
      const malformed = deps({ read: async () => ({ kind: 'ANSWER', extras: null }) });
      expect(await formOneEpisode(malformed)).toBe('NOTHING_TO_FORM');
      expect(malformed.committed).toEqual([EMPTY_FORMATION]);
      const lost = deps({ rpc: (async (name: string) => (name === 'server_claim_formation_episode_v3' ? claimRow() : 'NO_OP')) as never });
      expect(await formOneEpisode(lost)).toBe('LOST');
    });
    it('a failed commit is left for retry, and nothing throws', async () => {
      const failing = deps({ rpc: (async (name: string) => { if (name === 'server_claim_formation_episode_v3') return claimRow(); throw new Error('db'); }) as never });
      expect(await formOneEpisode(failing)).toBe('LEFT_FOR_RETRY');
      expect(await formOneEpisode({ ...deps(), rpc: (async () => { throw new Error('db'); }) as never })).toBe('NONE');
    });
  });

  it('the provider makes one bounded request with no retry and maps a timeout to INTERRUPTED', async () => {
    const complete = jest.fn().mockResolvedValue({ content: JSON.stringify(answer) });
    const provider = new BrainKnowledgeEpisodeProvider({ timeoutMs: 15_000, maxOutputTokens: 2048 } as never, { complete });
    expect((await provider.read(material)).kind).toBe('ANSWER');
    expect(complete).toHaveBeenCalledTimes(1);
    // The stretch read's own deadline (25 s), not the capture's 15 s; the output budget and zero retries are the capture's.
    expect(complete.mock.calls[0][1]).toMatchObject({ maxRetries: 0, timeout: KNOWLEDGE_FORMATION_EPISODE_TIMEOUT_MS });
    expect(KNOWLEDGE_FORMATION_EPISODE_TIMEOUT_MS).toBe(25_000);
    expect(KNOWLEDGE_FORMATION_EPISODE_TIMEOUT_MS).toBeLessThan(KNOWLEDGE_FORMATION_EPISODE_POLICY.leaseMs);
    expect(complete.mock.calls[0][0].maxTokens).toBe(2048);
    const timeout = Object.assign(new Error('timeout'), { name: 'APIConnectionTimeoutError' });
    const slow = new BrainKnowledgeEpisodeProvider({ timeoutMs: 15_000, maxOutputTokens: 2048 } as never, { complete: jest.fn().mockRejectedValue(timeout) });
    expect((await slow.read(material)).kind).toBe('INTERRUPTED');
    const broken = new BrainKnowledgeEpisodeProvider({ timeoutMs: 15_000, maxOutputTokens: 2048 } as never, { complete: jest.fn().mockRejectedValue(new Error('bad request')) });
    expect(await broken.read(material)).toEqual({ kind: 'ANSWER', extras: null });
  });
  it('aborts a slow stretch read at 25 s, not at 15 s, and leaves it to the lease (INTERRUPTED)', async () => {
    jest.useFakeTimers();
    try {
      let aborted = false;
      const complete = jest.fn().mockImplementation((_input: unknown, options: { signal: AbortSignal }) => new Promise((_resolve, reject) => {
        options.signal.addEventListener('abort', () => { aborted = true; reject(new Error('aborted')); });
      }));
      const pending = new BrainKnowledgeEpisodeProvider({ timeoutMs: 15_000, maxOutputTokens: 2048 } as never, { complete }).read(material);
      await jest.advanceTimersByTimeAsync(15_001);
      expect(aborted).toBe(false);
      await jest.advanceTimersByTimeAsync(10_000);
      expect(aborted).toBe(true);
      await expect(pending).resolves.toEqual({ kind: 'INTERRUPTED' });
      expect(complete).toHaveBeenCalledTimes(1);
    } finally {
      jest.useRealTimers();
    }
  });
  it('the workload that makes a running conversation due is configuration: six new Memories unless a whole number is named', () => {
    expect(formationEpisodeAccumulated({})).toBe(6);
    expect(formationEpisodeAccumulated({ ISR_FORMATION_EPISODE_ACCUMULATED: '12' })).toBe(12);
    for (const bad of ['0', '-1', '1.5', 'x', '']) expect(formationEpisodeAccumulated({ ISR_FORMATION_EPISODE_ACCUMULATED: bad })).toBe(6);
  });
  it('waits the policy silence unless configuration names a whole number of milliseconds the claim accepts', () => {
    expect(formationEpisodeQuietMs({})).toBe(300_000);
    expect(formationEpisodeQuietMs({ ISR_FORMATION_EPISODE_QUIET_MS: '60000' })).toBe(60_000);
    expect(formationEpisodeQuietMs({ ISR_FORMATION_EPISODE_QUIET_MS: '86400000' })).toBe(86_400_000);
    for (const bad of ['59999', '86400001', '6e4', '60000.5', ' 60000', '-60000', '']) expect(formationEpisodeQuietMs({ ISR_FORMATION_EPISODE_QUIET_MS: bad })).toBe(300_000);
  });
});
