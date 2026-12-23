import { createHash } from 'node:crypto';
import { fakeReadingEmbedder } from '../model-router/embeddings/fake-reading-embedder';
import { readingQueryEmbedding } from './reading-query-embedding';
import { runKnowledgeEmbeddingIndexCycle, UNIFIED_RETRIEVAL_MEMO_TTL_MS, UnifiedRetrievalService, type UnifiedRetrievalRpc } from './unified-retrieval.service';

/**
 * ISR-01 WP1.7 (0243) - the unified retrieval service: the database's answer, fail-closed, with ONE query vector per turn.
 * The FAKE embedder only (no provider, no cost). The search itself (stages, cut, modes, fences, real pgvector) is proven by
 * verify-migration-0243.mjs.
 */
const U = '11111111-1111-4111-8111-111111111111';
const V = '44444444-4444-4444-8444-444444444444';
const TURN = '22222222-2222-4222-8222-222222222222';
const TURN2 = '55555555-5555-4555-8555-555555555555';
const ITEM = '33333333-3333-4333-8333-333333333333';
const row = (over: Record<string, unknown> = {}) => ({
  item_kind: 'MEMORY_ITEM', item_id: ITEM, rank: 1, stages: ['WORDS', 'MEANING'], word_hits: 1, similarity: '0.91', meaning_rank: 1,
  meaning_margin: '2.5', meaning_bar: '1.9', meaning_offered: true, structure_match: false, time_match: false, item_at: '2026-12-15T00:00:00.000Z',
  mode: 'SHADOW', ...over,
});
const api = (impl: (name: string, body: Record<string, unknown>) => unknown) => ({ rpc: jest.fn(async (name: string, body: Record<string, unknown>) => impl(name, body)) }) as unknown as { rpc: jest.Mock } & UnifiedRetrievalRpc;
const request = (over: Record<string, unknown> = {}) => ({ userId: U, turnId: TURN, responsibility: 'INTERPRETATION', text: 'my sister moved to Alexandria', limit: 5, ...over });

describe('ISR-01 WP1.7 UnifiedRetrievalService', () => {
  it('sends the turn\'s terms and its one query vector; maps the candidates and their explanation (ids and numbers only)', async () => {
    const embedder = fakeReadingEmbedder(768);
    const rpc = api(() => [row()]);
    const service = new UnifiedRetrievalService(rpc, readingQueryEmbedding(embedder, 1_000, 'OPEN'));
    const result = await service.search(request({ anchorThreadId: V, since: new Date('2026-12-01T00:00:00.000Z'), kinds: ['MEMORY_ITEM'] }));
    expect(result.state).toBe('ANSWERED');
    expect(result.query).toBe('QUERIED');
    expect(result.candidates).toEqual([{
      kind: 'MEMORY_ITEM', itemId: ITEM, rank: 1, stages: ['WORDS', 'MEANING'], wordHits: 1, similarity: 0.91, meaningRank: 1, meaningMargin: 2.5,
      meaningBar: 1.9, meaningOffered: true, structureMatch: false, timeMatch: false, itemAt: '2026-12-15T00:00:00.000Z',
    }]);
    const [name, body] = rpc.rpc.mock.calls[0];
    expect(name).toBe('server_unified_retrieval_v1');
    expect(body).toMatchObject({ p_user_id: U, p_responsibility: 'INTERPRETATION', p_embedding_model: 'text-embedding-3-small', p_dimensions: 768,
      p_kinds: ['MEMORY_ITEM'], p_anchor_thread_id: V, p_anchor_session_id: null, p_since: '2026-12-01T00:00:00.000Z', p_limit: 5 });
    expect((body.p_query_embedding as number[]).length).toBe(768);
    expect(body.p_terms).toEqual(expect.arrayContaining(['sister']));
  });

  it('ONE query vector per turn: every search of the turn shares it; another turn, or other words, embed again', async () => {
    const embedder = fakeReadingEmbedder(768);
    const service = new UnifiedRetrievalService(api(() => []), readingQueryEmbedding(embedder, 1_000, 'OPEN'));
    await Promise.all([service.search(request()), service.search(request({ kinds: ['READING'] })), service.search(request({ limit: 1 }))]);
    expect(embedder.calls).toBe(1);
    await service.search(request({ turnId: TURN2 }));
    expect(embedder.calls).toBe(2);
    await service.search(request({ text: 'something else entirely' }));
    expect(embedder.calls).toBe(3);
  });

  it('ISR-01 DEC-11 (0249): the memo holds the query vector only - every search of the same turn asks the database again, so a FORGET that commits between two searches is honoured by the second', async () => {
    const embedder = fakeReadingEmbedder(768);
    let forgotten = false;
    const rpc = api(() => (forgotten ? [] : [row()]));
    const service = new UnifiedRetrievalService(rpc, readingQueryEmbedding(embedder, 1_000, 'OPEN'));
    expect((await service.search(request())).candidates.map((c) => c.itemId)).toEqual([ITEM]);
    forgotten = true; // the database's read fence drops the item from the FORGET's commit (verify-migration-0249 I1)
    expect((await service.search(request())).candidates).toEqual([]);
    expect(rpc.rpc.mock.calls.filter(([name]) => name === 'server_unified_retrieval_v1')).toHaveLength(2);
    expect(embedder.calls).toBe(1);
  });

  it('the memo is bounded in time (10 minutes) and purged for a person at once', async () => {
    const embedder = fakeReadingEmbedder(768);
    const service = new UnifiedRetrievalService(api(() => []), readingQueryEmbedding(embedder, 1_000, 'OPEN'));
    let now = 1_000_000;
    service.now = () => now;
    await service.search(request());
    now += UNIFIED_RETRIEVAL_MEMO_TTL_MS + 1;
    await service.search(request());
    expect(embedder.calls).toBe(2);
    service.purgePerson(U);
    await service.search(request());
    expect(embedder.calls).toBe(3);
    service.purgePerson(V);
    await service.search(request());
    expect(embedder.calls).toBe(3);
  });

  it('degrades to words, structure and time: no embedder, a closed door, a failing embedder - never another model', async () => {
    const noEmbedder = api(() => []);
    expect((await new UnifiedRetrievalService(noEmbedder, null).search(request())).query).toBe('NO_EMBEDDER');
    expect(noEmbedder.rpc.mock.calls[0][1]).toMatchObject({ p_query_embedding: null, p_embedding_model: null, p_dimensions: null });
    const closed = await new UnifiedRetrievalService(api(() => []), readingQueryEmbedding(fakeReadingEmbedder(768), 1_000, 'CLOSED')).search(request());
    expect(closed.query).toBe('UNCALIBRATED');
    const failing = api(() => []);
    const degraded = await new UnifiedRetrievalService(failing, readingQueryEmbedding(fakeReadingEmbedder(768, { fail: () => true }), 1_000, 'OPEN')).search(request());
    expect(degraded).toEqual({ state: 'ANSWERED', query: 'DEGRADED', candidates: [] });
    expect(failing.rpc.mock.calls[0][1]).toMatchObject({ p_query_embedding: null });
  });

  it('LEGACY / HELD (the database answers nothing): nothing; a row of another mode, kind or shape is never supplied; fail-closed', async () => {
    const service = (rows: unknown) => new UnifiedRetrievalService(api(() => rows), null);
    expect((await service([]).search(request())).candidates).toEqual([]);
    expect((await service([row({ mode: 'LEGACY' }), row({ mode: 'HELD' }), row({ item_kind: 'TRANSCRIPT' }), row({ stages: ['GUESS'] }), row({ item_id: 'x' })])
      .search(request())).candidates).toEqual([]);
    expect((await service([row({ item_kind: 'READING' })]).search(request({ kinds: ['MEMORY_ITEM'] }))).candidates).toEqual([]);
    expect((await service([row(), row({ rank: 2 })]).search(request({ limit: 1 }))).candidates).toHaveLength(1);
    const down = await new UnifiedRetrievalService(api(() => { throw new Error('down'); }), null).search(request());
    expect(down).toEqual({ state: 'UNAVAILABLE', query: 'NO_EMBEDDER', candidates: [] });
  });

  it('Stage 4 (D2): a consumer that hands over the turn\'s query needs no turn id and embeds nothing; activeOnly takes only what an ACTIVE mode answered', async () => {
    const embedder = fakeReadingEmbedder(768);
    const rpc = api(() => [row({ mode: 'ACTIVE' }), row({ item_id: V, mode: 'SHADOW' })]);
    const service = new UnifiedRetrievalService(rpc, readingQueryEmbedding(embedder, 1_000, 'OPEN'));
    const shared = await readingQueryEmbedding(embedder, 1_000, 'OPEN').embedQuery('my sister moved to Alexandria');
    expect(shared.state).toBe('QUERIED');
    const before = embedder.calls;
    const found = await service.search({ userId: U, responsibility: 'RETRIEVAL', text: 'my sister moved to Alexandria', limit: 16, kinds: ['MEMORY_ITEM'], query: shared, activeOnly: true });
    expect([found.state, found.query, found.candidates.map((candidate) => candidate.itemId)]).toEqual(['ANSWERED', 'QUERIED', [ITEM]]);
    expect(embedder.calls).toBe(before);
    expect(rpc.rpc.mock.calls[0][1]).toMatchObject({ p_responsibility: 'RETRIEVAL', p_kinds: ['MEMORY_ITEM'], p_dimensions: 768 });
    // Without activeOnly both modes are returned, as before (the shadow consumers).
    expect((await service.search({ userId: U, responsibility: 'RETRIEVAL', text: 'x', limit: 16, query: shared })).candidates).toHaveLength(2);
    // No embedder outcome at all (null): the words alone, still one read.
    expect((await service.search({ userId: U, responsibility: 'RETRIEVAL', text: 'sister', limit: 5, query: null, activeOnly: true })).query).toBe('NO_EMBEDDER');
    // A search that must compute the query itself still needs its turn.
    expect((await service.search({ userId: U, responsibility: 'RETRIEVAL', text: 'x', limit: 5 })).state).toBe('INVALID');
    expect(embedder.calls).toBe(before);
  });

  it('refuses an invalid request without calling anything: the consumer must state its size and kinds', async () => {
    const untouched = api(() => { throw new Error('must not be called'); });
    const embedder = fakeReadingEmbedder(768);
    const service = new UnifiedRetrievalService(untouched, readingQueryEmbedding(embedder, 1_000, 'OPEN'));
    for (const bad of [{ limit: 0 }, { limit: 33 }, { limit: 1.5 }, { userId: 'x' }, { turnId: 'x' }, { responsibility: '' }, { kinds: [] },
      { kinds: ['TRANSCRIPT'] }, { anchorThreadId: 'x' }, { anchorSessionId: 'x' }]) {
      expect((await service.search(request(bad))).state).toBe('INVALID');
    }
    expect(untouched.rpc).not.toHaveBeenCalled();
    expect(embedder.calls).toBe(0);
  });
});

describe('ISR-01 WP1.7 runKnowledgeEmbeddingIndexCycle', () => {
  const sha = (t: string) => createHash('sha256').update(t, 'utf8').digest('hex');
  const item = (id: string, text: string, known = false) => ({ item_kind: 'MEMORY_ITEM', item_id: id, embedding_text: text, content_sha256: sha(text), vector_known: known });
  const ids = ['a', 'b', 'c', 'd'].map((x) => `${x.repeat(8)}-0000-4000-8000-000000000000`);

  it('embeds once per digest: shared texts in one call, known digests reused with no vector sent', async () => {
    const embedder = fakeReadingEmbedder(768);
    const records: Record<string, unknown>[] = [];
    const rpc = api((name, body) => {
      if (name === 'server_read_knowledge_embedding_work_v1') return [item(ids[0], 'same text'), item(ids[1], 'same text'), item(ids[2], 'known text', true), item(ids[3], 'lone text')];
      records.push(body);
      return [{ outcome: body.p_embedding === null ? 'REUSED' : 'RECORDED' }];
    });
    const cycle = await runKnowledgeEmbeddingIndexCycle(rpc, embedder, { userId: U, responsibility: 'INTERPRETATION', epoch: 3, timeoutMs: 1_000 });
    expect(embedder.calls).toBe(1);
    expect(cycle).toEqual({ read: 4, embeddedTexts: 2, outcomes: { RECORDED: 3, REUSED: 1 } });
    expect(records.map((r) => [r.p_item_id, r.p_epoch, r.p_embedding === null])).toEqual([[ids[0], 3, false], [ids[1], 3, false], [ids[2], 3, true], [ids[3], 3, false]]);
    expect(records[0].p_embedding).toEqual(records[1].p_embedding);
  });

  it('ISR-01 Stage 5 (0291): the parts of one long Memory are each recorded under the same item; a batch too large for one request goes in several', async () => {
    const embedder = fakeReadingEmbedder(768);
    const parts = Array.from({ length: 20 }, (_, n) => `${n} ${'ح'.repeat(8_000)}`);
    const records: Record<string, unknown>[] = [];
    const rpc = api((name, body) => {
      if (name === 'server_read_knowledge_embedding_work_v1') return parts.map((part) => item(ids[0], part));
      records.push(body);
      return [{ outcome: 'RECORDED' }];
    });
    const cycle = await runKnowledgeEmbeddingIndexCycle(rpc, embedder, { userId: U, responsibility: 'INTERPRETATION', epoch: 3, timeoutMs: 1_000 });
    expect(cycle).toEqual({ read: 20, embeddedTexts: 20, outcomes: { RECORDED: 20 } });
    expect(embedder.calls).toBe(2); // 20 parts of 16 KB: 15 fit one request of 250,000 bytes
    expect(new Set(records.map((r) => r.p_item_id))).toEqual(new Set([ids[0]]));
    expect(new Set(records.map((r) => r.p_content_sha256)).size).toBe(20);
  });

  it('nothing to embed: no provider call; a work item whose text does not match its digest stops the cycle', async () => {
    const embedder = fakeReadingEmbedder(768);
    await runKnowledgeEmbeddingIndexCycle(api((name) => (name === 'server_read_knowledge_embedding_work_v1' ? [] : [])), embedder,
      { userId: U, responsibility: 'INTERPRETATION', epoch: 1, timeoutMs: 1_000 });
    expect(embedder.calls).toBe(0);
    const forged = { ...item(ids[0], 'text'), embedding_text: 'other text' };
    await expect(runKnowledgeEmbeddingIndexCycle(api(() => [forged]), embedder, { userId: U, responsibility: 'INTERPRETATION', epoch: 1, timeoutMs: 1_000 }))
      .rejects.toThrow('KNOWLEDGE_EMBEDDING_WORK_INTEGRITY');
    expect(embedder.calls).toBe(0);
  });
});

describe('ISR-01 WP1.7 (0251) the reply consumer: the mode read, the shared query, the shadow comparison', () => {
  it('reads the reply retrieval mode; anything unreadable is UNAVAILABLE (never ACTIVE); a malformed person asks nothing', async () => {
    for (const mode of ['LEGACY', 'SHADOW', 'ACTIVE', 'HELD'] as const) {
      expect(await new UnifiedRetrievalService(api(() => [{ responsibility: 'INTERPRETATION', mode }]), null).replyRetrievalMode(U)).toBe(mode);
    }
    expect(await new UnifiedRetrievalService(api(() => [{ mode: 'ON' }]), null).replyRetrievalMode(U)).toBe('UNAVAILABLE');
    expect(await new UnifiedRetrievalService(api(() => []), null).replyRetrievalMode(U)).toBe('UNAVAILABLE');
    expect(await new UnifiedRetrievalService(api(() => { throw new Error('down'); }), null).replyRetrievalMode(U)).toBe('UNAVAILABLE');
    const untouched = api(() => [{ mode: 'ACTIVE' }]);
    expect(await new UnifiedRetrievalService(untouched, null).replyRetrievalMode('user')).toBe('UNAVAILABLE');
    expect(untouched.rpc).not.toHaveBeenCalled();
    const asked = api(() => [{ mode: 'LEGACY' }]);
    await new UnifiedRetrievalService(asked, null).replyRetrievalMode(U);
    expect(asked.rpc).toHaveBeenCalledWith('server_reply_retrieval_mode_v1', { p_user_id: U });
  });

  it('a precomputed query outcome is used as given: nothing is embedded (the turn\'s ONE vector); NEGATIVE CONTROL: without it, it embeds', async () => {
    const embedder = fakeReadingEmbedder(768);
    const rpc = api(() => []);
    const service = new UnifiedRetrievalService(rpc, readingQueryEmbedding(embedder, 1_000, 'OPEN'));
    const query = { model: 'text-embedding-3-small', dimensions: 768, embedding: new Array(768).fill(0).map((_, i) => (i === 0 ? 1 : 0)) };
    const result = await service.search(request({ query: { state: 'QUERIED', query } }));
    expect(result.query).toBe('QUERIED');
    expect(embedder.calls).toBe(0);
    expect(rpc.rpc.mock.calls[0][1].p_query_embedding).toBe(query.embedding);
    await service.search(request({ turnId: TURN2 }));
    expect(embedder.calls).toBe(1);
  });

  it('SHADOW: the unified search beside the present read, recorded content-free (ids and codes); nothing outside SHADOW; never throws', async () => {
    const other = '66666666-6666-4666-8666-666666666666';
    const calls: [string, Record<string, unknown>][] = [];
    const rpc = (mode: string, fail = false) => api((name, body) => {
      calls.push([name, body]);
      if (name === 'server_reply_retrieval_mode_v1') return [{ responsibility: 'RETRIEVAL', mode }];
      if (name === 'server_unified_retrieval_v1') return [row({ item_kind: 'READING', mode }), row({ item_kind: 'READING', item_id: other, rank: 2, mode })];
      if (fail) throw new Error('down');
      return 'decision-id';
    });
    const embedder = fakeReadingEmbedder(768);
    const service = new UnifiedRetrievalService(rpc('SHADOW'), readingQueryEmbedding(embedder, 1_000, 'OPEN'));
    await service.recordReplyShadow(U, V, 'my sister moved to Alexandria', { state: 'NO_QUERY' }, [ITEM, TURN]);
    expect(embedder.calls).toBe(0);
    expect(calls.map(([n]) => n)).toEqual(['server_reply_retrieval_mode_v1', 'server_unified_retrieval_v1', 'server_record_cognitive_decision_v1']);
    // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 Final Corrective Round (DEC-16, 2026-12-15; a declared re-anchor): the reply's
    // retrieval acts for RETRIEVAL, its own responsibility (was INTERPRETATION, 0251's open point).
    expect(calls[1][1]).toMatchObject({ p_user_id: U, p_responsibility: 'RETRIEVAL', p_kinds: ['READING'], p_anchor_session_id: V, p_anchor_thread_id: null, p_limit: 32 });
    expect(calls[2][1]).toEqual({ p_user_id: U, p_record: { responsibility: 'RETRIEVAL', mode: 'SHADOW', decisionKind: 'REPLY_READING_RETRIEVAL',
      outcome: 'SHADOW_ONLY', reasonCode: 'SHARED_1_OF_2_PRESENT_2', subjectIds: [ITEM, other], sessionId: V } });
    expect(JSON.stringify(calls[2][1])).not.toContain('sister');
    for (const mode of ['LEGACY', 'ACTIVE', 'HELD']) {
      calls.length = 0;
      await new UnifiedRetrievalService(rpc(mode), null).recordReplyShadow(U, V, 'text', null, []);
      expect(calls.map(([n]) => n)).toEqual(['server_reply_retrieval_mode_v1']);
    }
    await expect(new UnifiedRetrievalService(rpc('SHADOW', true), null).recordReplyShadow(U, V, 'text', null, [])).resolves.toBeUndefined();
  });

  it('DEC-16 (0259): ACTIVE records the RETRIEVAL decision (ids only) and a failure with no subject; never throws', async () => {
    const calls: [string, Record<string, unknown>][] = [];
    const service = (fail = false) => new UnifiedRetrievalService(api((name, body) => {
      calls.push([name, body]);
      if (fail) throw new Error('down');
      return name === 'server_record_cognitive_failure_v1' ? [{ decision_id: 'd', mode: 'ACTIVE', held: false }] : 'decision-id';
    }), null);
    await service().recordReplyActive(U, V, [ITEM, TURN]);
    expect(calls[0]).toEqual(['server_record_cognitive_decision_v1', { p_user_id: U, p_record: { responsibility: 'RETRIEVAL', mode: 'ACTIVE',
      decisionKind: 'REPLY_READING_RETRIEVAL', outcome: 'APPLIED', subjectIds: [ITEM, TURN], sessionId: V } }]);
    await service().recordReplyFailure(U, V);
    expect(calls[1]).toEqual(['server_record_cognitive_failure_v1', { p_user_id: U, p_record: { responsibility: 'RETRIEVAL', mode: 'ACTIVE',
      decisionKind: 'REPLY_READING_RETRIEVAL', reasonCode: 'RETRIEVAL_UNAVAILABLE', subjectIds: [], sessionId: V } }]);
    await expect(service(true).recordReplyActive(U, V, [ITEM])).resolves.toBeUndefined();
    await expect(service(true).recordReplyFailure(U, V)).resolves.toBeUndefined();
  });

  it('the index cycle refuses a kind outside the stage\'s (an episode digest) and a malformed person or epoch, embedding nothing', async () => {
    const embedder = fakeReadingEmbedder(768);
    const text = 'an episode';
    const digest = { item_kind: 'EPISODE_DIGEST', item_id: ITEM, embedding_text: text, content_sha256: createHash('sha256').update(text, 'utf8').digest('hex'), vector_known: false };
    await expect(runKnowledgeEmbeddingIndexCycle(api(() => [digest]), embedder, { userId: U, responsibility: 'INTERPRETATION', epoch: 1, timeoutMs: 1_000 }))
      .rejects.toThrow('KNOWLEDGE_EMBEDDING_WORK_INTEGRITY');
    const untouched = api(() => []);
    for (const bad of [{ userId: 'x', epoch: 1 }, { userId: U, epoch: 0 }, { userId: U, epoch: 1.5 }]) {
      await expect(runKnowledgeEmbeddingIndexCycle(untouched, embedder, { responsibility: 'INTERPRETATION', timeoutMs: 1_000, ...bad })).rejects.toThrow('KNOWLEDGE_EMBEDDING_CYCLE_INVALID');
    }
    expect(untouched.rpc).not.toHaveBeenCalled();
    expect(embedder.calls).toBe(0);
  });
});
