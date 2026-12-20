import { BadRequestException, ConflictException, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { CORRECTION_REQUESTS, KnowledgeCorrectionsService } from './knowledge-corrections.service';

// ISR-01 Stage 3 contract §7 amendment 4 - World correction controls (lane D): the topic parts read behind the flag, and a
// split / move chosen from them through the one act route. Fakes only: no database, no provider. Synthetic ids and words.

const U = '11111111-1111-4111-8111-111111111111';
const OTHER = '11111111-1111-4111-8111-111111111112';
const T1 = '22222222-2222-4222-8222-222222222221';
const T2 = '22222222-2222-4222-8222-222222222222';
const C = '33333333-3333-4333-8333-333333333333';
const CU1 = '44444444-4444-4444-8444-444444444441';
const CU2 = '44444444-4444-4444-8444-444444444442';
const H1 = '55555555-5555-4555-8555-555555555551';
const ON = { ANDEEL_KNOWLEDGE_CORRECTIONS: 'on' };

type Impl = (name: string, body: Record<string, unknown>) => unknown;
function service(impl: Impl, mode = 'ACTIVE', environment: NodeJS.ProcessEnv = ON) {
  const rpc = { rpc: jest.fn(async (name: string, body: Record<string, unknown>) => impl(name, body)) };
  const gate = { mode: jest.fn(async () => mode) };
  const s = new KnowledgeCorrectionsService(rpc as never, gate as never);
  s.environment = environment;
  return { s, rpc, gate };
}
const errorOf = async (work: Promise<unknown>) => work.then(() => null, (e: unknown) => e);
/** The database: U's topic T1 holds two parts; every other (person, topic) has none (0282 section 13's one answer). */
const database: Impl = (name, body) => {
  if (name === 'server_read_topic_parts_v1') {
    return body.p_user_id === U && body.p_thread_id === T1
      ? [{ cu_id: CU1, part_text: 'نص أول', clipped: false }, { cu_id: CU2, part_text: 'نص تاني', clipped: true }] : [];
  }
  if (name === 'server_read_understanding_heads_v1') {
    return (body.p_thread_ids as string[]).filter((t) => t === T1 || t === T2).map((t) => ({ thread_id: t, head_revision_id: t === T1 ? H1 : null, status: 'ACTIVE' }));
  }
  if (name === 'server_record_understanding_act_v1') return [{ outcome: 'APPLIED', reason_code: null, revision_ids: [H1], established_thread_id: T2 }];
  throw new Error(`unexpected ${name}`);
};

describe('ISR-01 Stage 3 amendment 4 - the topic parts read', () => {
  it('reads the caller\'s own topic\'s parts: ids and their existing text only, the caller from the token', async () => {
    const { s, rpc } = service(database);
    await expect(s.parts(U, T1)).resolves.toEqual({ parts: [{ cuId: CU1, text: 'نص أول', clipped: false }, { cuId: CU2, text: 'نص تاني', clipped: true }] });
    expect(rpc.rpc).toHaveBeenCalledWith('server_read_topic_parts_v1', { p_user_id: U, p_thread_id: T1 });
  });

  it('ISOLATION: another person (or an unknown, merged or retired topic) reads nothing; a malformed id is 404 before any read', async () => {
    const { s, rpc } = service(database);
    await expect(s.parts(OTHER, T1)).resolves.toEqual({ parts: [] });
    await expect(s.parts(U, T2)).resolves.toEqual({ parts: [] });
    expect(await errorOf(s.parts(U, 'not-a-topic'))).toBeInstanceOf(NotFoundException);
    expect(rpc.rpc).toHaveBeenCalledTimes(2);
    expect(rpc.rpc.mock.calls.map(([, body]) => body.p_user_id)).toEqual([OTHER, U]);
  });

  it('OFF (the flag): 404, nothing read; LEGACY: 409 NOT_ACTIVE, nothing read; the database down: 503', async () => {
    const off = service(database, 'ACTIVE', {});
    expect(await errorOf(off.s.parts(U, T1))).toBeInstanceOf(NotFoundException);
    expect(off.rpc.rpc).not.toHaveBeenCalled();
    expect(off.gate.mode).not.toHaveBeenCalled();
    const legacy = service(database, 'LEGACY');
    const refused = await errorOf(legacy.s.parts(U, T1));
    expect(refused).toBeInstanceOf(ConflictException);
    expect((refused as ConflictException).getResponse()).toEqual({ outcome: 'NOT_ACTIVE' });
    expect(legacy.rpc.rpc).not.toHaveBeenCalled();
    expect(await errorOf(service(() => { throw new Error('down'); }).s.parts(U, T1))).toBeInstanceOf(ServiceUnavailableException);
  });

  it('a malformed row is never passed on', async () => {
    const { s } = service(() => [{ cu_id: 'x', part_text: 'a', clipped: false }, { cu_id: CU1, part_text: 7, clipped: false }, { cu_id: CU2, part_text: 'b', clipped: false }]);
    await expect(s.parts(U, T1)).resolves.toEqual({ parts: [{ cuId: CU2, text: 'b', clipped: false }] });
  });
});

describe('ISR-01 Stage 3 amendment 4 - split and move from the chosen parts (the existing act routes)', () => {
  const acts = (rpc: { rpc: jest.Mock }) => rpc.rpc.mock.calls.filter(([name]) => name === 'server_record_understanding_act_v1')
    .map(([, body]) => { const { actId: _a, author: _b, reasonCode: _c, ...act } = body.p_act as Record<string, unknown>; return act; });

  it('split WITH a name: the person\'s name (no nameSource; the writer records SPLIT_NAME)', async () => {
    const { s, rpc } = service(database);
    await expect(s.correct(U, T1, CORRECTION_REQUESTS.split(T1), { commandId: C, subjects: [{ cuId: CU2 }], name: ' شغل  البيت ' }))
      .resolves.toEqual({ outcome: 'APPLIED', establishedThreadId: T2 });
    expect(acts(rpc)).toEqual([{ basis: { [T1]: H1 }, kind: 'SPLIT', fromThreadId: T1, subjects: [{ cuId: CU2 }], name: 'شغل البيت' }]);
  });

  it('split WITHOUT a name (absent, null or blank): nameSource ANDEEL and no name - the topic is established unnamed', async () => {
    const { s, rpc } = service(database);
    for (const name of [undefined, null, '   ']) {
      await s.correct(U, T1, CORRECTION_REQUESTS.split(T1), { commandId: C, subjects: [{ cuId: CU2 }], ...(name === undefined ? {} : { name }) });
    }
    expect(acts(rpc)).toEqual([0, 1, 2].map(() => ({ basis: { [T1]: H1 }, kind: 'SPLIT', fromThreadId: T1, subjects: [{ cuId: CU2 }], nameSource: 'ANDEEL' })));
    expect(acts(rpc).some((act) => 'name' in act)).toBe(false);
  });

  it('a split name that is not text, or too long, is 400 before any read', async () => {
    const { s, rpc } = service(database);
    for (const name of [42, 'x'.repeat(61)]) {
      expect(await errorOf(s.correct(U, T1, CORRECTION_REQUESTS.split(T1), { commandId: C, subjects: [{ cuId: CU2 }], name }))).toBeInstanceOf(BadRequestException);
    }
    expect(rpc.rpc).not.toHaveBeenCalled();
  });

  it('move: the chosen parts to another of the person\'s topics, its head the basis; a stale basis is 409 STALE', async () => {
    const { s, rpc } = service(database);
    await s.correct(U, null, CORRECTION_REQUESTS.move, { commandId: C, subjects: [{ cuId: CU1 }, { cuId: CU2 }], toThreadId: T2 });
    expect(acts(rpc)).toEqual([{ basis: { [T2]: null }, kind: 'MOVE', subjects: [{ cuId: CU1 }, { cuId: CU2 }], toThreadId: T2 }]);
    const stale = service((name, body) => (name === 'server_record_understanding_act_v1'
      ? [{ outcome: 'REJECTED', reason_code: 'REVISION_BASIS_STALE' }] : database(name, body)));
    const error = await errorOf(stale.s.correct(U, null, CORRECTION_REQUESTS.move, { commandId: C, subjects: [{ cuId: CU1 }], toThreadId: T2 }));
    expect(error).toBeInstanceOf(ConflictException);
    expect((error as ConflictException).getResponse()).toEqual({ outcome: 'STALE', reasonCode: 'REVISION_BASIS_STALE' });
  });
});
