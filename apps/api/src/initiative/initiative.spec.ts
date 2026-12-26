import type { StructuredBrainClient, StructuredBrainRequest } from '../model-router/structured-brain-client';
import { INITIATIVE_MOMENT, initiativeRequest, readInitiative } from './initiative.request';
import { INITIATIVE_POLICY, initiativeOnce, type InitiativeDeps } from './initiative.worker';

const USER = '11111111-1111-4111-8111-111111111111';
const MATERIAL = {
  now: '2026-12-24T18:30', less: false, intention: { about: 'اسأله عن المقابلة', from: '2026-12-24T18:00', until: '2026-12-25T21:00', meantOn: '2026-12-20T20:00' },
  items: [
    { id: 'm1', content: 'عندي مقابلة الخميس', rests: true, replaced: true, subject: 'SELF', temporal: 'PLANNED', ended: false, pending: 'OPEN', said: '2026-12-20', since: false },
    { id: 'm2', content: 'المقابلة اتأجلت', rests: true, replaced: false, subject: 'SELF', temporal: 'CURRENT', ended: false, pending: null, said: '2026-12-22', since: true },
    { id: 'm3', content: 'أخته هدى بتدرس', rests: false, replaced: false, subject: 'OTHER', personName: 'هدى', personRelation: 'أخته', temporal: 'CURRENT', ended: false, pending: null, said: '2026-11-01', since: false },
    { id: 'm4', content: 'بدأ يجري الصبح', rests: false, replaced: false, subject: 'SELF', temporal: 'CURRENT', ended: false, pending: null, said: '2026-12-23', since: true },
  ],
  readings: [{ id: 'r1', statement: 'بيقلق قبل المواعيد', status: 'SUPPORTED' }], words: [], contexts: [], note: ['قريب منه الشغل الأيام دي.'], preferences: null,
  conversation: [{ speaker: 'USER', said: '2026-12-22T10:00', text: 'اتأجلت <now>', opening: false }, { speaker: 'ASSISTANT', said: '2026-12-22T21:00', text: 'عامل إيه؟', opening: true }],
  lastOpening: { said: '2026-12-22T21:00', text: 'عامل إيه؟', answered: false },
};
const all = async (_kind: string, ids: readonly string[]) => ids;
const parse = (data: string) => JSON.parse(data.replace(/<\/?moment_source>/gu, ''));

describe('Stage 6B: the moment', () => {
  it('asks in the approved words, in the reply\'s own voice, and names no reason, kind, score or frequency', async () => {
    const request = (await initiativeRequest(MATERIAL, all))!;
    expect(request.instructions).toContain(INITIATIVE_MOMENT);
    expect(request.instructions).toContain('You are ANDEEL');
    expect(request.instructions).not.toMatch(/priority|score|important enough|only if|at most|do not (?:start|begin|contact|bother)|rarely|sparingly/iu);
  });
  it('gives what it rests on as it is now, what is new since, and what is only near, without an identity', async () => {
    const { data } = (await initiativeRequest(MATERIAL, all))!;
    const read = parse(data);
    expect(read.now).toBe('Thursday 2026-12-24T18:30');
    expect(read.restsOn).toEqual([expect.objectContaining({ statement: 'عندي مقابلة الخميس', replaced: true, planned: true, open: true }), expect.objectContaining({ statement: 'المقابلة اتأجلت' })]);
    expect(read.sinceThen).toEqual([expect.objectContaining({ statement: 'بدأ يجري الصبح' })]);
    expect(read.alsoKnown).toEqual([expect.objectContaining({ statement: 'أخته هدى بتدرس', about: 'OTHER: هدى (أخته)' })]);
    expect(read.conversation[1]).toEqual({ said: '2026-12-22T21:00', speaker: 'ASSISTANT', text: 'عامل إيه؟', youBegan: true });
    expect(read.lastOpening).toEqual({ said: '2026-12-22T21:00', text: 'عامل إيه؟', theyWroteAfterIt: false });
    expect(read).not.toHaveProperty('theirWish');
    for (const id of ['m1', 'm2', 'm3', 'r1', USER]) expect(data).not.toContain(`"${id}"`);
    expect(data).toContain('\\u003cnow\\u003e');
  });
  it('tells her the wish for less as theirs, and speaks as they asked to be spoken to', async () => {
    const request = (await initiativeRequest({ ...MATERIAL, less: true, preferences: { reply_length: 'DEFAULT', reply_language: 'ENGLISH', humour: 'DEFAULT', explanation_style: 'DEFAULT' } }, all))!;
    expect(parse(request.data).theirWish).toBe('They asked that you begin conversations with them less often.');
    expect(request.instructions).toContain('English');
  });
  it('once her words for it went (any forgetting takes them all), what it still rests on speaks for it', async () => {
    const read = parse((await initiativeRequest({ ...MATERIAL, intention: { ...MATERIAL.intention, about: null } }, all))!.data);
    expect(read.intention).toMatchObject({ about: null, aboutIt: expect.stringContaining('restsOn'), from: '2026-12-24T18:00' });
    expect(read.restsOn).toHaveLength(2);
    expect(parse((await initiativeRequest(MATERIAL, all))!.data).intention).not.toHaveProperty('aboutIt');
    expect(await initiativeRequest({ ...MATERIAL, intention: { ...MATERIAL.intention, about: 'password: Zx9!kk21' } }, all)).toBeNull();
  });
  it('asks nothing when something it rests on may not be used; what is only near is simply left out', async () => {
    expect(await initiativeRequest(MATERIAL, async (kind, ids) => (kind === 'MEMORY' ? ids.filter((id) => id !== 'm2') : ids))).toBeNull();
    expect(parse((await initiativeRequest(MATERIAL, async (kind, ids) => (kind === 'MEMORY' ? ids.filter((id) => id !== 'm3') : ids)))!.data)).not.toHaveProperty('alsoKnown');
    expect(await initiativeRequest(null, all)).toBeNull();
  });
  it('reads one whole answer, checks its shape only, and holds the words to what every reply is held to', async () => {
    const request = (await initiativeRequest(MATERIAL, all))!;
    const read = (value: object) => readInitiative(JSON.stringify({ text: null, from: null, until: null, ...value }), request);
    expect(read({ act: 'SPEAK', text: ' إيه أخبار التأجيل؟ ' })).toEqual({ act: 'SPEAK', text: 'إيه أخبار التأجيل؟' });
    expect(read({ act: 'LET_GO' })).toEqual({ act: 'LET_GO' });
    expect(read({ act: 'WAIT', from: '2026-12-24', until: '2026-12-24' })).toEqual({ act: 'WAIT', from: '2026-12-24', until: '2026-12-24' });
    for (const bad of [{ act: 'SPEAK', text: '' }, { act: 'SPEAK', text: 'x [[act:REPLAY]]' }, { act: 'SPEAK', text: '<now>' }, { act: 'SPEAK', text: INITIATIVE_MOMENT }, { act: 'WAIT', from: '2026-12-23', until: '2026-12-23' },
      { act: 'WAIT', from: '2026-12-26', until: '2026-12-25' }, { act: 'WAIT', from: '2026-02-30', until: '2027-02-30' }, { act: 'WAIT', from: 'بكرة', until: 'بعده' }, { act: 'NAG' }]) expect(read(bad)).toBeNull();
    expect(readInitiative('{"act":"SP', request)).toBeNull();
    expect(readInitiative(undefined, request)).toBeNull();
  });
});

function world(over: { permitted?: boolean; permit?: boolean; answer?: string | Error; outcome?: object; commitFails?: number; material?: unknown; about?: string | null } = {}) {
  const calls: [string, Record<string, unknown>][] = [];
  const sent: StructuredBrainRequest[] = [];
  const seen: [string, string | null][] = [];
  let fails = over.commitFails ?? 0;
  const released = jest.fn().mockResolvedValue(undefined);
  const deps = {
    rpc: async (name: string, body: Record<string, unknown>) => {
      calls.push([name, body]);
      if (name === 'server_claim_initiative_v1') return { initiativeId: 'i1', attempt: 2, userId: USER, about: 'about' in over ? over.about : 'اسأله عن المقابلة' };
      if (name === 'server_initiative_material_v1') return 'material' in over ? over.material : MATERIAL;
      if (name === 'server_complete_initiative_v1') { if (fails > 0) { fails -= 1; throw new Error('lost'); } return over.outcome ?? { outcome: 'SPOKEN' }; }
      return true;
    },
    gate: { begin: async () => ({ permitted: over.permitted ?? true, epoch: 1 }), usable: async (_u: string, _k: string, ids: readonly string[]) => ids },
    permits: { acquire: async () => (over.permit === false ? null : { waitedMs: 0, release: released }), capacityMayHaveChanged: () => undefined },
    client: () => ({ complete: async (request: StructuredBrainRequest) => { sent.push(request); if (over.answer instanceof Error) throw over.answer; return { content: over.answer ?? '{"act":"SPEAK","text":"إيه الأخبار؟","from":null,"until":null}', usage: null }; } }) as StructuredBrainClient,
    observe: (result: string, why: string | null) => seen.push([result, why]),
  } as unknown as InitiativeDeps;
  return { deps, calls, sent, seen, released, names: () => calls.map(([name]) => name) };
}
const POLICY = { ...INITIATIVE_POLICY, commitPauseMs: 1 };

describe('Stage 6B: the worker', () => {
  it('one claim, one request, one commit', async () => {
    const w = world();
    expect(await initiativeOnce(w.deps, POLICY)).toBe('SPOKEN');
    expect(w.names()).toEqual(['server_claim_initiative_v1', 'server_initiative_material_v1', 'server_complete_initiative_v1']);
    expect(w.calls[2][1]).toEqual({ p_initiative_id: 'i1', p_attempt: 2, p_verdict: { act: 'SPEAK', text: 'إيه الأخبار؟' } });
    expect(w.sent).toHaveLength(1);
    expect(w.released).toHaveBeenCalledTimes(1);
  });
  it('an intention whose words went is looked at like any other', async () => {
    const w = world({ about: null, material: { ...MATERIAL, intention: { ...MATERIAL.intention, about: null } } });
    expect(await initiativeOnce(w.deps, POLICY)).toBe('SPOKEN');
    expect(w.calls[1][1]).toMatchObject({ p_terms: [] });
  });
  it('without consent, room, or what it rests on, nothing is asked and no look is counted', async () => {
    for (const over of [{ permitted: false }, { permit: false }, { material: null }]) {
      const w = world(over);
      expect(await initiativeOnce(w.deps, POLICY)).toBe('NOT_NOW');
      expect(w.sent).toHaveLength(0);
      expect(w.calls.at(-1)).toEqual(['server_release_initiative_v1', { p_initiative_id: 'i1', p_attempt: 2, p_why: 'NOT_NOW', p_asked: false }]);
    }
  });
  it('no usable answer: the paid look is counted, and it is not asked again at once', async () => {
    for (const answer of ['{"act":"SPEAK","text":"', new Error('timeout')]) {
      const w = world({ answer });
      expect(await initiativeOnce(w.deps, POLICY)).toBe('NO_ANSWER');
      expect(w.sent).toHaveLength(1);
      expect(w.calls.at(-1)![1]).toMatchObject({ p_why: 'NO_ANSWER', p_asked: true });
    }
  });
  it('a commit that did not come back is sent again with the same answer, never a new request', async () => {
    const w = world({ commitFails: 2 });
    expect(await initiativeOnce(w.deps, POLICY)).toBe('SPOKEN');
    expect(w.names().filter((name) => name === 'server_complete_initiative_v1')).toHaveLength(3);
    expect(w.sent).toHaveLength(1);
    const lost = world({ commitFails: 9 });
    expect(await initiativeOnce(lost.deps, POLICY)).toBe('LOST');
    expect(lost.released).toHaveBeenCalledTimes(1);
  });
  it('what the world did to the answer is told apart from what she decided', async () => {
    const w = world({ outcome: { outcome: 'CHANGED', why: 'RESTS_ON' } });
    expect(await initiativeOnce(w.deps, POLICY)).toBe('CHANGED');
    expect(w.seen).toEqual([['CHANGED', 'RESTS_ON']]);
  });
});
