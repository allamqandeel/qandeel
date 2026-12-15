import { createHash } from 'node:crypto';
import { fakeReadingEmbedder } from '../model-router/embeddings/fake-reading-embedder';
import { KNOWLEDGE_INDEX_CLAIM_LIMIT, KNOWLEDGE_INDEX_LEASE_SECONDS, KnowledgeEmbeddingIndexWorker, runKnowledgeIndexWorkerCycle, type KnowledgeIndexGate } from './knowledge-embedding-index.worker';
import type { UnifiedRetrievalRpc } from './unified-retrieval.service';

/**
 * ISR-01 WP1.7 (0251) - the knowledge embedding index worker: claim, the consent gate, one cycle per person, release. The
 * FAKE embedder only (no provider, no key, no cost). The claim, the stage kinds, the paused lineage and the late-write
 * refusal on real PostgreSQL + pgvector are proven by verify-migration-0251.mjs.
 */
const A = '11111111-1111-4111-8111-111111111111';
const B = '22222222-2222-4222-8222-222222222222';
const LA = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const LB = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const ITEM = '33333333-3333-4333-8333-333333333333';
const sha = (t: string) => createHash('sha256').update(t, 'utf8').digest('hex');
const work = (kind = 'MEMORY_ITEM', text = 'a remembered thing') => ({ item_kind: kind, item_id: ITEM, embedding_text: text, content_sha256: sha(text), vector_known: false });
const claim = (user: string, lease: string) => ({ user_id: user, responsibility: 'INTERPRETATION', lease_id: lease });

function fakeApi(handlers: { claims?: unknown; work?: (user: string) => unknown; record?: (body: Record<string, unknown>) => unknown }) {
  const calls: [string, Record<string, unknown>][] = [];
  const api = { rpc: jest.fn(async (name: string, body: Record<string, unknown>) => {
    calls.push([name, body]);
    if (name === 'server_claim_knowledge_index_work_v1') return handlers.claims ?? [];
    if (name === 'server_read_knowledge_embedding_work_v1') return handlers.work ? handlers.work(String(body.p_user_id)) : [work()];
    if (name === 'server_record_knowledge_embedding_v1') return [{ outcome: handlers.record ? handlers.record(body) : 'RECORDED' }];
    if (name === 'server_release_knowledge_index_lease_v1') return true;
    throw new Error(`unexpected ${name}`);
  }) } as unknown as UnifiedRetrievalRpc;
  return { api, calls, names: () => calls.map(([n]) => n) };
}
const gate = (permitted: Record<string, number | null>): KnowledgeIndexGate & { begin: jest.Mock } => ({
  begin: jest.fn(async (user: string) => (permitted[user] ? { permitted: true, epoch: permitted[user] } : { permitted: false, epoch: null })),
});

describe('ISR-01 WP1.7 KnowledgeEmbeddingIndexWorker', () => {
  it('LEGACY / HELD everywhere (the claim answers nothing): no gate, no embedding, nothing written', async () => {
    const embedder = fakeReadingEmbedder(768);
    const { api, calls } = fakeApi({ claims: [] });
    const g = gate({});
    expect(await runKnowledgeIndexWorkerCycle(api, g, embedder, 1_000)).toEqual({ claimed: 0, notPermitted: 0, failedPeople: 0, embeddedTexts: 0, outcomes: {} });
    expect(calls).toEqual([['server_claim_knowledge_index_work_v1', { p_embedding_model: 'text-embedding-3-small', p_dimensions: 768,
      p_lease_seconds: KNOWLEDGE_INDEX_LEASE_SECONDS, p_limit: KNOWLEDGE_INDEX_CLAIM_LIMIT }]]);
    expect(g.begin).not.toHaveBeenCalled();
    expect(embedder.calls).toBe(0);
  });

  it('the consent gate: a person not permitted now is never embedded (no work read); the permitted one runs at the gate\'s epoch; both leases released', async () => {
    const embedder = fakeReadingEmbedder(768);
    const { api, calls, names } = fakeApi({ claims: [claim(A, LA), claim(B, LB)] });
    const cycle = await runKnowledgeIndexWorkerCycle(api, gate({ [B]: 7 }), embedder, 1_000);
    expect(cycle).toEqual({ claimed: 2, notPermitted: 1, failedPeople: 0, embeddedTexts: 1, outcomes: { RECORDED: 1 } });
    expect(names()).toEqual(['server_claim_knowledge_index_work_v1', 'server_release_knowledge_index_lease_v1',
      'server_read_knowledge_embedding_work_v1', 'server_record_knowledge_embedding_v1', 'server_release_knowledge_index_lease_v1']);
    expect(calls[1][1]).toEqual({ p_user_id: A, p_lease_id: LA });
    expect(calls[2][1]).toMatchObject({ p_user_id: B, p_responsibility: 'INTERPRETATION' });
    expect(calls[3][1]).toMatchObject({ p_user_id: B, p_epoch: 7 });
    expect(calls[4][1]).toEqual({ p_user_id: B, p_lease_id: LB });
    // NEGATIVE CONTROL: the same claim with A permitted embeds for A too - the refusal above is the gate's, not the fixture's.
    const permittedBoth = fakeApi({ claims: [claim(A, LA), claim(B, LB)] });
    expect((await runKnowledgeIndexWorkerCycle(permittedBoth.api, gate({ [A]: 3, [B]: 7 }), fakeReadingEmbedder(768), 1_000)).notPermitted).toBe(0);
    expect(permittedBoth.calls.filter(([n, b]) => n === 'server_record_knowledge_embedding_v1' && b.p_user_id === A)).toHaveLength(1);
  });

  it('a LATE write the database refuses (a FORGET / pause / withdrawal / deletion during embedding) is counted, never retried as written', async () => {
    const { api } = fakeApi({ claims: [claim(A, LA)], record: () => 'DISCARDED_SUPPRESSED' });
    const cycle = await runKnowledgeIndexWorkerCycle(api, gate({ [A]: 2 }), fakeReadingEmbedder(768), 1_000);
    expect(cycle.outcomes).toEqual({ DISCARDED_SUPPRESSED: 1 });
    expect(cycle.failedPeople).toBe(0);
    const stale = fakeApi({ claims: [claim(A, LA)], record: () => 'DISCARDED_CONSENT_CHANGED' });
    expect((await runKnowledgeIndexWorkerCycle(stale.api, gate({ [A]: 2 }), fakeReadingEmbedder(768), 1_000)).outcomes).toEqual({ DISCARDED_CONSENT_CHANGED: 1 });
  });

  it('isolation: one person\'s failure (an outage, an episode digest offered, the embedder down) never holds back the next; every lease released', async () => {
    for (const failing of [
      { work: (u: string) => { if (u === A) throw new Error('down'); return [work()]; } },
      { work: (u: string) => (u === A ? [work('EPISODE_DIGEST')] : [work()]) },
    ]) {
      const embedder = fakeReadingEmbedder(768);
      const { api, calls } = fakeApi({ claims: [claim(A, LA), claim(B, LB)], ...failing });
      const cycle = await runKnowledgeIndexWorkerCycle(api, gate({ [A]: 1, [B]: 1 }), embedder, 1_000);
      expect(cycle).toMatchObject({ claimed: 2, failedPeople: 1, embeddedTexts: 1, outcomes: { RECORDED: 1 } });
      expect(embedder.calls).toBe(1);
      expect(calls.filter(([n]) => n === 'server_record_knowledge_embedding_v1').map(([, b]) => b.p_user_id)).toEqual([B]);
      expect(calls.filter(([n]) => n === 'server_release_knowledge_index_lease_v1').map(([, b]) => b.p_user_id)).toEqual([A, B]);
    }
    const down = fakeReadingEmbedder(768, { fail: () => true });
    const { api, calls } = fakeApi({ claims: [claim(A, LA)] });
    expect((await runKnowledgeIndexWorkerCycle(api, gate({ [A]: 1 }), down, 1_000)).failedPeople).toBe(1);
    expect(calls.some(([n]) => n === 'server_record_knowledge_embedding_v1')).toBe(false);
  });

  it('a malformed claim stops the cycle before any gate or embedding', async () => {
    for (const claims of [[{ user_id: 'x', responsibility: 'INTERPRETATION', lease_id: LA }], 'nope', Array.from({ length: KNOWLEDGE_INDEX_CLAIM_LIMIT + 1 }, () => claim(A, LA))]) {
      const g = gate({ [A]: 1 });
      const embedder = fakeReadingEmbedder(768);
      await expect(runKnowledgeIndexWorkerCycle(fakeApi({ claims }).api, g, embedder, 1_000)).rejects.toThrow('KNOWLEDGE_INDEX_CLAIM_INTEGRITY');
      expect(g.begin).not.toHaveBeenCalled();
      expect(embedder.calls).toBe(0);
    }
  });

  it('is off under test and without an embedder: no timer, runOnce does nothing', async () => {
    const { api } = fakeApi({});
    const worker = new KnowledgeEmbeddingIndexWorker(api as never, gate({}) as never, null);
    expect(worker.enabled).toBe(false);
    worker.onModuleInit();
    expect(await worker.runOnce()).toBeNull();
    expect((api.rpc as jest.Mock)).not.toHaveBeenCalled();
    worker.onModuleDestroy();
  });
});
