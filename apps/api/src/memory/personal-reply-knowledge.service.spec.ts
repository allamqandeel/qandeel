import { knowledgeLine } from '../model-router/personal-request';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { personCachePurge } from '../cognition/person-cache-purge';
import { DataApiError } from '../conversation/supabase-data-api.service';
import type { SupabaseServiceRoleApiService } from '../conversation/supabase-service-role-api.service';
import type { ReadingQueryOutcome } from '../hypothesis/reading-query-embedding';
import { tokensFromUnits } from '../model-router/input-token-estimate';
import {
  knowledgeItemUnits, MalformedRead, PERSONAL_REPLY_KNOWLEDGE_POLICY, PersonalReplyKnowledgeService, type PersonalKnowledgeRequest, type PersonalSupplyTraceSink, type SupplyTrace,
} from './personal-reply-knowledge.service';

// ISR-01 Stage 5 (contract 3.3 / 3.4): the Personal reply's knowledge. The database's read (0292) is played by a small world
// that answers by its rules; its own verifier proves them on PostgreSQL (database/verify-migration-0292.mjs).
const USER = '00000000-0000-4000-8000-0000000000aa';
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
type Args = Record<string, unknown>;
interface Memory { content: string; saidIn?: string[]; v?: string; core?: boolean; unjudged?: boolean; ended?: boolean; setAside?: boolean; awaited?: boolean; temporal?: string; source?: string; subject?: string; expiresAt?: string | null;
  at?: string; said?: string; confirmed?: boolean; mates?: number[]; name?: string; relation?: string; keys?: string[] }
interface Reading { statement: string; basisChanged?: boolean; v?: string; rests?: number[]; opened?: boolean; contested?: boolean }

class World {
  memories = new Map<number, Memory>();
  readings = new Map<number, Reading>();
  picture: Array<{ id: number; sentence: string; rests: number[] }> = [];
  replaced = new Map<number, number>();
  /** What the next turn's search finds. */
  found: number[] = []; nearest: number[] = []; foundReadings: number[] = []; hits: string[] = [];
  version = 1; state = 'ANSWERED'; fail = false;
  calls: Args[] = [];
  recorded: string[] = [];
  readonly rpc = jest.fn(async (name: string, args: Args) => {
    if (name === 'server_personal_reply_inventory_v1') return { memories: [...this.memories.keys()].map(id), readings: [...this.readings.keys()].map(id), withheld: [{ kind: 'MEMORY', id: id(999), reason: 'UNDER_REVIEW' }] };
    if (name === 'server_reply_retrieval_mode_v1') return [{ mode: 'ACTIVE' }];
    if (name !== 'server_personal_reply_knowledge_v1') { this.recorded.push(name); return null; }
    this.calls.push(args);
    if (this.fail) throw new Error('unavailable');
    if (this.state === 'UNUSABLE') return { state: 'UNUSABLE' };
    return this.answer(args);
  });

  private answer(args: Args): unknown {
    const number = (value: string) => Number(value.slice(-12));
    const has = (n: number) => this.memories.has(n);
    const changed = args.p_known_version !== `v${this.version}`;
    const asked = (args.p_retained_ids as string[]).map(number);
    const replaced = asked.filter((n) => !has(n) && this.replaced.has(n)).map((n) => ({ from: id(n), to: id(this.replaced.get(n) as number) }));
    const retained = [...new Set([...asked.filter(has), ...replaced.map(({ to }) => number(to))])];
    const readings = [...new Set([...this.foundReadings, ...(args.p_retained_reading_ids as string[]).map(number), ...[...this.readings].filter(([, r]) => r.opened).map(([n]) => n)])].filter((n) => this.readings.has(n));
    const keys = [...this.hits, ...(args.p_wanted_keys as string[]).filter((key) => !this.hits.includes(key))].filter((key) => [...this.memories.values()].some((m) => m.keys?.includes(key)));
    const under = (key: string) => [...this.memories].filter(([, m]) => m.keys?.includes(key) && !m.ended).map(([n]) => n);
    const bundles = keys.filter((key) => changed || !(args.p_loaded_keys as string[]).includes(key)).map((key) => ({ key, ids: under(key).map(id) }));
    const core = [...this.memories].filter(([, m]) => m.core && !m.ended).map(([n]) => n);
    const unjudged = [...this.memories].filter(([, m]) => m.unjudged && !m.ended).map(([n]) => n);
    const named = new Set([...core, ...unjudged, ...this.found.filter(has), ...this.nearest.filter(has), ...retained, ...bundles.flatMap((b) => b.ids.map(number)), ...readings.flatMap((n) => (this.readings.get(n) as Reading).rests ?? []).filter(has)]);
    for (const n of [...named]) (this.memories.get(n)?.mates ?? []).forEach((mate) => named.add(mate));
    return {
      state: 'ANSWERED', organized: true, search: 'HYBRID', version: `v${this.version}`, changed,
      picture: this.picture.map((p) => ({ id: id(p.id), sentence: p.sentence, formedAt: '2026-12-01T10:00:00Z', rests: p.rests.map(id) })),
      core: core.map(id), unjudged: unjudged.map(id), found: this.found.filter(has).map(id), nearest: this.nearest.filter(has).map(id), retained: retained.map(id), replaced,
      readings: readings.map((n) => { const r = this.readings.get(n) as Reading; return { id: id(n), v: r.v ?? '1', statement: r.statement, formedAt: '2026-12-02T10:00:00Z', opened: r.opened === true, contested: r.contested === true, basisChanged: r.basisChanged === true, rests: (r.rests ?? []).filter(has).map(id) }; }),
      foundReadings: this.foundReadings.filter((n) => this.readings.has(n)).map(id), keys: keys.map((key) => ({ key, hit: this.hits.includes(key) })), bundles,
      items: [...named].map((n) => { const m = this.memories.get(n) as Memory; return {
        id: id(n), v: m.v ?? '1', content: m.content, source: m.source ?? 'USER_STATED', subject: m.subject ?? 'SELF', temporal: m.temporal ?? 'CURRENT', setAside: m.setAside ?? false, ended: m.ended === true, awaited: m.awaited === true,
        lastStatedAt: m.said ?? '2026-12-10T22:30:00Z', createdAt: m.at ?? `2026-11-${String((n % 28) + 1).padStart(2, '0')}T10:00:00Z`, expiresAt: m.expiresAt ?? null, personName: m.name ?? null, personRelation: m.relation ?? null,
        confirmed: m.confirmed === true, mates: (m.mates ?? []).map(id), saidIn: m.saidIn ?? null }; }),
    };
  }
}

const QUERY: ReadingQueryOutcome = { state: 'QUERIED', query: { embedding: [0.1, 0.2], model: 'm', dimensions: 768 } } as unknown as ReadingQueryOutcome;
const services: PersonalReplyKnowledgeService[] = [];
function setup(sink?: PersonalSupplyTraceSink) {
  const world = new World();
  const service = new PersonalReplyKnowledgeService({ rpc: world.rpc } as unknown as SupabaseServiceRoleApiService, sink);
  services.push(service);
  let now = Date.parse('2026-12-23T10:00:00Z');
  const say = (over: Partial<PersonalKnowledgeRequest> = {}) => {
    now += 60_000;
    return service.supply({ userId: USER, sessionId: id(500), turnText: 'هاي', query: Promise.resolve(QUERY), covered: Promise.resolve(true), budgetTokens: 4_096, understandingBudgetTokens: 6_144, now, ...over });
  };
  return { world, service, say, later: (ms: number) => { now += ms; } };
}
const said = (items: ReadonlyArray<{ statement: string }>) => items.map((item) => item.statement);
const settle = () => new Promise((resolve) => { setImmediate(resolve); });
afterEach(() => { services.splice(0).forEach((service) => service.onModuleDestroy()); });

describe('ISR-01 Stage 5: the Personal reply knowledge', () => {
  describe('what is supplied', () => {
    it('searches on every turn whatever its words, with the one shared query', async () => {
      const { world, say } = setup();
      world.memories.set(1, { content: 'بيتعلم عود' });
      world.found = [1];
      const supply = await say({ turnText: 'الجو حلو النهارده' });
      expect(world.calls[0]).toMatchObject({ p_covered: true, p_query_embedding: [0.1, 0.2], p_embedding_model: 'm', p_dimensions: 768, p_known_version: null, p_retained_ids: [], p_loaded_keys: [] });
      expect((world.calls[0].p_terms as string[]).length).toBeGreaterThan(0);
      expect(said(supply.knowledge.inPlay)).toEqual(['بيتعلم عود']);
    });

    it('the standing picture is what was judged CORE, never a type or a slot: sentences, then Memories oldest first, identical from one turn to the next', async () => {
      const { world, say } = setup();
      world.memories.set(1, { content: 'أصغر', core: true, at: '2026-12-05T00:00:00Z' });
      world.memories.set(2, { content: 'أقدم', core: true, at: '2026-10-05T00:00:00Z' });
      world.memories.set(3, { content: 'مش محوري' });
      world.picture = [{ id: 70, sentence: 'صورة', rests: [2, 3] }];
      const first = await say();
      expect(said(first.knowledge.aboutThisPerson)).toEqual(['صورة', 'أقدم', 'أصغر']);
      expect(first.knowledge.aboutThisPerson[0]).toEqual({ h: 'u1', statement: 'صورة', about: 'USER', formed: '2026-12-01', kind: 'UNDERSTANDING', state: 'CURRENT', rests: ['m1'] });
      world.found = [3];
      const second = await say();
      expect(JSON.stringify(second.knowledge.aboutThisPerson)).toBe(JSON.stringify(first.knowledge.aboutThisPerson));
      expect(said(second.knowledge.inPlay)).toEqual(['مش محوري']);
    });

    it('0296: what the search found stays, the nearest first; the next nearest fill the search room and are looked for afresh each turn', async () => {
      const { world, say } = setup();
      world.memories.set(1, { content: 'لقاها بكلمة' });
      world.memories.set(2, { content: 'لقاها بالمعنى' });
      for (let n = 10; n < 60; n += 1) world.memories.set(n, { content: `قريبة ${n} ${'كلام '.repeat(6)}` });
      Object.assign(world, { found: [1, 2], nearest: [2, ...Array.from({ length: 50 }, (_, at) => at + 10)] });
      const first = await say();
      expect(said(first.knowledge.inPlay).slice(0, 2)).toEqual(['لقاها بالمعنى', 'لقاها بكلمة']);
      expect(said(first.knowledge.inPlay)[2]).toContain('قريبة 10');
      const near = first.knowledge.inPlay.slice(2);
      expect(near.length).toBeGreaterThan(1);
      expect(tokensFromUnits(first.knowledge.inPlay.reduce((sum, item) => sum + knowledgeItemUnits(item), 0))).toBeLessThanOrEqual(PERSONAL_REPLY_KNOWLEDGE_POLICY.searchRoomTokens);
      // Near one message is not a hit: the next message keeps what was found and brings its own nearest.
      Object.assign(world, { found: [], nearest: [59] });
      const second = said((await say()).knowledge.inPlay);
      expect(second).toEqual(expect.arrayContaining(['لقاها بالمعنى', 'لقاها بكلمة', expect.stringContaining('قريبة 59')]));
      expect(second).toHaveLength(3);
    });

    it('0296: only a plain statement names the messages that already say it; anything the record adds is always sent', async () => {
      const { world, say } = setup();
      const from = { saidIn: ['digest'] };
      const rows: Array<[number, Memory]> = [[1, { content: 'ا', ...from }], [2, { content: 'ب' }], [3, { content: 'ج', ...from, source: 'MACHINE_ASR' }], [4, { content: 'د', ...from, subject: 'OTHER', name: 'دينا' }],
        [5, { content: 'ه', ...from, ended: true }], [6, { content: 'و', ...from, temporal: 'PLANNED' }], [7, { content: 'ز', ...from, awaited: true }], [8, { content: 'ح', ...from, expiresAt: '2026-12-30T12:00:00Z' }],
        [9, { content: 'ط', ...from, mates: [10] }], [10, { content: 'ي', ...from, mates: [9] }]];
      rows.forEach(([n, row]) => world.memories.set(n, row));
      world.found = rows.map(([n]) => n);
      const supply = await say();
      const plain = supply.knowledge.inPlay.find(({ statement }) => statement === 'ا')!;
      expect([...supply.saidIn]).toEqual([[plain.h, ['digest']]]);
    });

    it('0296: an understanding whose basis changed says so and keeps its standing', async () => {
      const { world, say } = setup();
      world.readings.set(80, { statement: 'قراءة', basisChanged: true });
      world.foundReadings = [80];
      expect((await say()).knowledge.inPlay[0]).toMatchObject({ statement: 'قراءة', state: 'CURRENT', basisChanged: true });
    });

    it('rows no judgement was stored for stand after the judged ones, inside the same share', async () => {
      const { world, say } = setup();
      world.memories.set(1, { content: 'حكم لونا', core: true });
      for (let n = 10; n < 60; n += 1) world.memories.set(n, { content: `قديمة ${n} ${'كلام '.repeat(20)}`, unjudged: true });
      const supply = await say();
      expect(said(supply.knowledge.aboutThisPerson)).toContain('حكم لونا');
      const cost = supply.knowledge.aboutThisPerson.reduce((sum, item) => sum + knowledgeItemUnits(item), 0);
      expect(tokensFromUnits(cost)).toBeLessThanOrEqual(4_096 * PERSONAL_REPLY_KNOWLEDGE_POLICY.standingShare);
      expect(supply.knowledge.aboutThisPerson.length).toBeGreaterThan(1);
      // A Memory not judged yet is not lent the room the request leaves: only what Luna judged central, or the search found, is.
      expect(supply.overflow).toEqual([]);
    });

    it('an understanding and its detail are both supplied, linked by handle; the identical row arriving by several paths is sent once', async () => {
      const { world, say } = setup();
      world.memories.set(1, { content: 'رجع يمشي مع أم كريم', keys: ['المشي'] });
      world.memories.set(2, { content: 'بينام بدري', keys: ['المشي'] });
      world.readings.set(80, { statement: 'المشي مع أم كريم بيرجعه لنفسه', rests: [1, 2] });
      Object.assign(world, { found: [1], foundReadings: [80], hits: ['المشي'] });
      const { knowledge, handles } = await say();
      expect(said(knowledge.inPlay)).toEqual(['رجع يمشي مع أم كريم', 'بينام بدري', 'المشي مع أم كريم بيرجعه لنفسه']);
      expect(knowledge.inPlay[2]).toMatchObject({ h: 'u1', kind: 'UNDERSTANDING', rests: ['m1', 'm2'], formed: '2026-12-02' });
      expect(handles).toEqual([{ h: 'm1', memoryId: id(1) }, { h: 'm2', memoryId: id(2) }, { h: 'u1', readingId: id(80) }]);
    });

    it('a sentence sharing every word with a Memory withholds nothing', async () => {
      const { world, say } = setup();
      world.memories.set(1, { content: 'اتنقل شغل جديد' });
      world.picture = [{ id: 70, sentence: 'اتنقل شغل جديد', rests: [1] }];
      world.found = [1];
      const { knowledge } = await say();
      expect([said(knowledge.aboutThisPerson), said(knowledge.inPlay)]).toEqual([['اتنقل شغل جديد'], ['اتنقل شغل جديد']]);
    });

    it('each item says what it is: whose, the day in the person\'s zone, its kind and state', async () => {
      const { world, say } = setup();
      const rows: Array<[number, Memory, Record<string, unknown>]> = [
        [1, { content: 'أ' }, { about: 'USER', said: '2026-12-11', kind: 'STATED', state: 'CURRENT' }],
        [2, { content: 'ب', source: 'MACHINE_ASR', confirmed: true, awaited: true }, { kind: 'HEARD', confirmed: true, state: 'AWAITED' }],
        [3, { content: 'ج', temporal: 'TEMPORARY', expiresAt: '2026-12-30T12:00:00Z' }, { state: 'TEMPORARY', until: '2026-12-30' }],
        [4, { content: 'د', temporal: 'TEMPORARY' }, { state: 'TEMPORARY' }],
        [5, { content: 'ه', temporal: 'PLANNED' }, { state: 'PLANNED' }],
        [6, { content: 'و', ended: true, awaited: true }, { state: 'ENDED' }],
        [7, { content: 'ز', subject: 'OTHER', name: 'منى', relation: 'أختي' }, { about: 'SOMEONE_ELSE', person: 'منى (أختي)' }],
      ];
      for (const [n, memory] of rows) world.memories.set(n, memory);
      world.readings.set(80, { statement: 'ح', contested: true });
      Object.assign(world, { found: rows.map(([n]) => n), foundReadings: [80] });
      const { knowledge } = await say({ timeZone: 'Africa/Cairo' });
      rows.forEach(([, , expected], at) => expect(knowledge.inPlay[at]).toMatchObject(expected));
      expect(knowledge.inPlay[3]).not.toHaveProperty('until');
      expect(knowledge.inPlay.at(-1)).toMatchObject({ statement: 'ح', state: 'CONTESTED' });
      for (const item of knowledge.inPlay) for (const internal of ['type', 'slot', 'tier', 'importance', 'id', 'v']) expect(item).not.toHaveProperty(internal);
    });

    it('K-11: the facts of one unsettled slot are served together, each marked, or not at all', async () => {
      const { world, say } = setup();
      world.memories.set(1, { content: 'ساكن في طنطا', mates: [2] });
      world.memories.set(2, { content: 'ساكن في دهب', mates: [1] });
      world.found = [1];
      const together = await say();
      expect(together.knowledge.inPlay.map(({ statement, unsettled }) => [statement, unsettled])).toEqual([['ساكن في طنطا', true], ['ساكن في دهب', true]]);
      const one = tokensFromUnits(knowledgeItemUnits(together.knowledge.inPlay[0]));
      const neither = await say({ budgetTokens: one + 12 });
      expect(neither.knowledge.inPlay).toEqual([]);
      expect(neither.overflow.map((unit) => unit.length)).toEqual([2]);
    });

    it('awaited matters come with what bears on the turn, not on every turn', async () => {
      const { world, say } = setup();
      world.memories.set(1, { content: 'مستني رد الشركة', awaited: true, keys: ['الشغل'] });
      expect((await say()).knowledge.inPlay).toEqual([]);
      world.hits = ['الشغل'];
      expect((await say()).knowledge.inPlay).toMatchObject([{ statement: 'مستني رد الشركة', state: 'AWAITED' }]);
    });

    it('a Reading of the conversation is not supplied for being of it; the one the person opened always is, first', async () => {
      const { world, say } = setup();
      world.readings.set(80, { statement: 'غير متعلقة' });
      world.readings.set(81, { statement: 'فتحها', opened: true });
      world.readings.set(82, { statement: 'لقاها' });
      world.foundReadings = [82];
      const { knowledge } = await say();
      expect(knowledge.inPlay.map(({ statement, opened }) => [statement, opened])).toEqual([['فتحها', true], ['لقاها', undefined]]);
    });
  });

  describe('budget', () => {
    it('central knowledge beyond the standing share is last in line for room the request leaves, and never counts as in play', async () => {
      const { world, say, service } = setup();
      for (let n = 1; n <= 12; n += 1) world.memories.set(n, { content: `أساسي ${n}`, core: true });
      world.memories.set(20, { content: 'اتلقى' });
      world.found = [20];
      const whole = await say();
      expect(whole.knowledge.aboutThisPerson).toHaveLength(12);
      expect(whole.overflow).toEqual([]);
      const units = whole.knowledge.aboutThisPerson.reduce((sum, item) => sum + knowledgeItemUnits(item), 0);
      const tight = await say({ budgetTokens: tokensFromUnits(units) });
      const standing = said(tight.knowledge.aboutThisPerson);
      const left = said(tight.overflow.flat());
      expect(standing.length).toBeGreaterThan(0);
      expect(left.length).toBeGreaterThan(0);
      expect([...standing, ...left].filter((text) => text !== 'اتلقى').sort()).toEqual(said(whole.knowledge.aboutThisPerson).sort());
      const handles = tight.overflow.flat().map(({ h }) => h);
      expect(service.borrow(tight, new Set(handles))).toHaveLength(handles.length);
      world.found = [];
      await say();
      expect(world.calls[2].p_retained_ids).toEqual([id(20)]);
    });

    it('never passes the budget; what it cut is the overflow in order, what the request then admits of it is held, and rests name only what is supplied', async () => {
      const { world, say, service } = setup();
      for (let n = 1; n <= 8; n += 1) world.memories.set(n, { content: `${'كلام '.repeat(30)}${n}` });
      world.found = [1, 2, 3, 4, 5, 6, 7, 8];
      const whole = await say({ sessionId: id(501) });
      const one = Math.ceil(whole.knowledge.inPlay.reduce((sum, item) => sum + knowledgeItemUnits(item), 0) / 100 / 8) + 3;
      const supply = await say({ budgetTokens: one * 3 });
      expect(supply.knowledge.inPlay).toHaveLength(3);
      expect(supply.overflow).toHaveLength(5);
      expect(said(supply.overflow.slice(0, 2).flat())).toEqual(said(whole.knowledge.inPlay).slice(3, 5));
      expect(service.borrow(supply, new Set())).toEqual([]);
      expect(service.borrow(supply, new Set(['m1', 'm4', 'm5'])).map(({ h }) => h)).toEqual(['m4', 'm5']);
      // The borrowed items were supplied, so they are in play; the ones still cut are not.
      world.found = [];
      expect(said((await say()).knowledge.inPlay)).toEqual(said(whole.knowledge.inPlay).slice(0, 5));
    });

    // Moved here from the retired reading context (W3-CORR-U, U2/U3): under a tight budget the opened Reading claims it first,
    // then what the person disagreed with, then the search's own order.
    it('priority inside the understanding budget: the opened one, then the contested ones the search found, then the rest', async () => {
      const { world, say } = setup();
      for (let n = 80; n < 86; n += 1) world.readings.set(n, { statement: `فهم ${n}` });
      world.readings.set(84, { statement: 'اعترض عليه', contested: true });
      world.readings.set(85, { statement: 'فتحه', opened: true });
      world.foundReadings = [80, 81, 82, 83, 84, 85];
      const whole = await say({ sessionId: id(501) });
      expect(said(whole.knowledge.inPlay)).toEqual(['فتحه', 'اعترض عليه', 'فهم 80', 'فهم 81', 'فهم 82', 'فهم 83']);
      const units = whole.knowledge.inPlay.slice(0, 2).reduce((sum, item) => sum + knowledgeItemUnits({ ...item, h: 'm999' }), 0);
      const tight = await say({ understandingBudgetTokens: tokensFromUnits(units) });
      expect(tight.knowledge.inPlay).toMatchObject([{ statement: 'فتحه', opened: true }, { statement: 'اعترض عليه', state: 'CONTESTED' }]);
      expect(tight.knowledge.inPlay).toHaveLength(2);
      expect(said(tight.overflow.flat())).toEqual(['فهم 80', 'فهم 81', 'فهم 82', 'فهم 83']);
    });

    it('Readings have their own budget', async () => {
      const { world, say } = setup();
      world.memories.set(1, { content: 'ذكرى', });
      world.readings.set(80, { statement: 'فهم '.repeat(40), rests: [1] });
      world.foundReadings = [80];
      const supply = await say({ understandingBudgetTokens: 5 });
      expect(supply.knowledge.inPlay).toEqual([]);
      expect(supply.overflow).toHaveLength(1);
    });
  });

  describe('across turns (3.4)', () => {
    it('REUSE and RETIREMENT: a found item stays in play for the recency window without being found again, then leaves; being in play is not a hit', async () => {
      const { world, say } = setup();
      world.memories.set(1, { content: 'بيتعلم عود' });
      world.found = [1];
      await say();
      world.found = [];
      for (let turn = 1; turn <= PERSONAL_REPLY_KNOWLEDGE_POLICY.recencyTurns; turn += 1) {
        expect(said((await say()).knowledge.inPlay)).toEqual(['بيتعلم عود']);
        expect(world.calls.at(-1)?.p_retained_ids).toEqual([id(1)]);
      }
      expect((await say()).knowledge.inPlay).toEqual([]);
      expect(world.calls.at(-1)?.p_retained_ids).toEqual([]);
    });

    it('a key renews only when this turn hits it: it is asked for while in the window, passed as loaded once its Memories are held, and retires', async () => {
      const { world, say } = setup();
      world.memories.set(1, { content: 'أ', keys: ['الشغل'] });
      world.memories.set(2, { content: 'ب', keys: ['الشغل'] });
      world.hits = ['الشغل'];
      await say();
      world.hits = [];
      for (let turn = 1; turn <= PERSONAL_REPLY_KNOWLEDGE_POLICY.recencyTurns; turn += 1) {
        expect(said((await say()).knowledge.inPlay)).toEqual(['أ', 'ب']);
        expect(world.calls.at(-1)).toMatchObject({ p_wanted_keys: ['الشغل'], p_loaded_keys: ['الشغل'], p_known_version: 'v1' });
      }
      expect((await say()).knowledge.inPlay).toEqual([]);
      expect(world.calls.at(-1)?.p_wanted_keys).toEqual([]);
      // Hit again, it is in play again for a full window.
      world.hits = ['الشغل'];
      expect(said((await say()).knowledge.inPlay)).toEqual(['أ', 'ب']);
    });

    it('a key whose Memories did not all fit is not called loaded', async () => {
      const { world, say } = setup();
      world.memories.set(1, { content: 'أ '.repeat(30), keys: ['الشغل'] });
      world.memories.set(2, { content: 'ب '.repeat(30), keys: ['الشغل'] });
      world.hits = ['الشغل'];
      const probe = await say({ sessionId: id(501) });
      await say({ budgetTokens: tokensFromUnits(knowledgeItemUnits(probe.knowledge.inPlay[0])) + 5 });
      await say();
      expect(world.calls.at(-1)).toMatchObject({ p_wanted_keys: ['الشغل'], p_loaded_keys: [] });
    });

    it('UPDATE: new knowledge under a key in play joins it; a corrected item is swapped for what replaced it, in the window it already had', async () => {
      const traces: SupplyTrace[] = [];
      const { world, say } = setup({ record: (trace) => { traces.push(trace); } });
      world.memories.set(1, { content: 'شغال في بنك', keys: ['الشغل'] });
      world.memories.set(9, { content: 'ثابت' });
      Object.assign(world, { found: [9], hits: ['الشغل'] });
      await say();
      Object.assign(world, { found: [], hits: [], version: 2 });
      world.memories.set(2, { content: 'مديره جديد', keys: ['الشغل'] });
      world.memories.delete(1);
      world.memories.set(3, { content: 'شغال في شركة تأمين' });
      world.replaced.set(1, 3);
      const supply = await say();
      expect(said(supply.knowledge.inPlay).sort()).toEqual(['ثابت', 'شغال في شركة تأمين', 'مديره جديد'].sort());
      await settle();
      expect(Object.fromEntries((traces.at(-1) as SupplyTrace).selected.map((entry) => [entry.id, [entry.change, entry.held]]))).toEqual({
        [id(9)]: ['REUSED', true], [id(3)]: ['UPDATED', true], [id(2)]: ['NEW', true] });
      for (let turn = 2; turn <= PERSONAL_REPLY_KNOWLEDGE_POLICY.recencyTurns; turn += 1) await say();
      expect((await say()).knowledge.inPlay).toEqual([]);
    });

    it('REVALIDATION: what is held is only a name; a forgotten item is gone on the next turn, an ended one says so', async () => {
      const { world, say } = setup();
      world.memories.set(1, { content: 'اتنسى' });
      world.memories.set(2, { content: 'انتهى' });
      world.found = [1, 2];
      await say();
      world.found = [];
      world.memories.delete(1);
      world.memories.set(2, { content: 'انتهى', ended: true, v: '2' });
      expect((await say()).knowledge.inPlay).toMatchObject([{ statement: 'انتهى', state: 'ENDED' }]);
    });

    it('consent: barred use supplies nothing and drops every name; an uncovered provider is asked for the explicit knowledge only, with no query', async () => {
      const { world, say, service } = setup();
      world.memories.set(1, { content: 'أ' });
      world.found = [1];
      await say();
      expect(service.size).toBe(1);
      world.state = 'UNUSABLE';
      expect(await say()).toEqual({ outcome: 'NOT_PERMITTED', knowledge: { aboutThisPerson: [], inPlay: [] }, overflow: [], handles: [], together: [], saidIn: new Map() });
      expect(service.size).toBe(0);
      world.state = 'ANSWERED';
      await say({ covered: Promise.resolve(false) });
      expect(world.calls.at(-1)).toMatchObject({ p_covered: false, p_query_embedding: null, p_retained_ids: [] });
      await say({ covered: Promise.reject(new Error('no answer')) });
      expect(world.calls.at(-1)).toMatchObject({ p_covered: false });
    });

    it('the person\'s own command drops the names at once, for that person only', async () => {
      const { world, say, service } = setup();
      world.memories.set(1, { content: 'أ' });
      world.found = [1];
      await say();
      await say({ userId: id(77) });
      expect(service.size).toBe(2);
      personCachePurge.purgePerson(USER);
      expect(service.size).toBe(1);
    });

    it('held per conversation, shared by its text and call turns, never by another conversation; idle, it starts again', async () => {
      const { world, say, later } = setup();
      world.memories.set(1, { content: 'أ' });
      world.found = [1];
      await say();
      world.found = [];
      expect((await say({ sessionId: id(501) })).knowledge.inPlay).toEqual([]);
      expect(said((await say()).knowledge.inPlay)).toEqual(['أ']);
      later(PERSONAL_REPLY_KNOWLEDGE_POLICY.idleMs + 1);
      expect((await say()).knowledge.inPlay).toEqual([]);
    });

    it('bounded: the least recently used conversation goes first', async () => {
      const { say, service } = setup();
      for (let n = 0; n < PERSONAL_REPLY_KNOWLEDGE_POLICY.maxConversations + 5; n += 1) await say({ sessionId: id(1_000 + n) });
      expect(service.size).toBe(PERSONAL_REPLY_KNOWLEDGE_POLICY.maxConversations);
      const held = [...(service as unknown as { kept: Map<string, unknown> }).kept.keys()];
      expect(held[0]).toBe(`${USER}:${id(1_005)}`);
    });

    it('nothing kept between turns is content', async () => {
      const { world, say, service } = setup();
      world.memories.set(1, { content: 'سر-الذكرى', core: true, keys: ['مفتاح'] });
      world.memories.set(2, { content: 'سر-تاني' });
      world.readings.set(80, { statement: 'سر-القراءة' });
      world.picture = [{ id: 70, sentence: 'سر-الصورة', rests: [1] }];
      Object.assign(world, { found: [2], foundReadings: [80], hits: ['مفتاح'] });
      await say();
      const held = [...(service as unknown as { kept: Map<string, Record<string, unknown>> }).kept.values()][0];
      const dump = JSON.stringify(Object.values(held).map((value) => (value instanceof Map || value instanceof Set ? [...value] : value)));
      expect(dump).toContain('مفتاح');
      expect(dump).not.toContain('سر-');
    });
  });

  describe('failure and trace', () => {
    it('a query that is late is not waited for past its bound - the turn is searched by its words - and the read has its own bound', async () => {
      jest.useFakeTimers();
      try {
        const { world, say } = setup();
        const supply = say({ query: new Promise<never>(() => undefined) });
        await jest.advanceTimersByTimeAsync(PERSONAL_REPLY_KNOWLEDGE_POLICY.queryWaitMs - 1);
        expect(world.calls).toEqual([]);
        await jest.advanceTimersByTimeAsync(1);
        expect((await supply).outcome).toBe('SUPPLIED');
        expect(world.calls[0]).toMatchObject({ p_covered: true, p_query_embedding: null });
        expect(world.rpc.mock.calls[0]).toEqual(['server_personal_reply_knowledge_v1', expect.anything(), { timeoutMs: PERSONAL_REPLY_KNOWLEDGE_POLICY.readTimeoutMs }]);
      } finally {
        jest.useRealTimers();
      }
    });

    const refuses = (status: number) => (world: World) => { world.rpc.mockImplementationOnce(async () => { throw new DataApiError(status); }); };
    it.each([['a malformed answer', (world: World) => { world.rpc.mockImplementationOnce(async () => ({ state: 'ANSWERED', items: 'x' })); }], ['a refused read', refuses(403)], ['a rejected request', refuses(400)]])(
      '%s is not an outage: it is thrown, recorded, and never softened into a reply without knowledge', async (_name, breakIt) => {
        const { world, say } = setup();
        world.memories.set(1, { content: 'أ' });
        world.found = [1];
        breakIt(world);
        await expect(say()).rejects.toBeInstanceOf(Error);
        await settle();
        expect(world.recorded).toContain('server_record_cognitive_failure_v1');
        expect(said((await say()).knowledge.inPlay)).toEqual(['أ']);
      });

    it.each([['the read throws', (world: World) => { world.fail = true; }], ['a timeout', refuses(408)], ['a rate limit', refuses(429)], ['an outage', refuses(503)]])(
      '%s: nothing is supplied and it says so; the next turn still reuses, revalidated', async (_name, breakIt) => {
        const { world, say } = setup();
        world.memories.set(1, { content: 'أ' });
        world.found = [1];
        await say();
        world.found = [];
        breakIt(world);
        expect(await say()).toMatchObject({ outcome: 'UNAVAILABLE', knowledge: { aboutThisPerson: [], inPlay: [] } });
        world.fail = false;
        expect(said((await say()).knowledge.inPlay)).toEqual(['أ']);
        await settle();
        expect(world.recorded).toContain('server_record_cognitive_failure_v1');
      });

    it('DEC-16 (0259): what an engine search supplied is recorded once, ids only; its failure with no subject, and only while ACTIVE; recording never fails a turn', async () => {
      const { world, say } = setup();
      const recorded = () => world.rpc.mock.calls.filter(([name]) => name.startsWith('server_record_')).map(([name, args]) => [name, args]);
      world.readings.set(80, { statement: 'سر' });
      world.foundReadings = [80];
      await say();
      await settle();
      expect(recorded()).toEqual([['server_record_cognitive_decision_v1', { p_user_id: USER, p_record: { responsibility: 'RETRIEVAL', mode: 'ACTIVE',
        decisionKind: 'REPLY_READING_RETRIEVAL', outcome: 'APPLIED', subjectIds: [id(80)], sessionId: id(500) } }]]);
      const answer = world.rpc.getMockImplementation()!;
      for (const [mode, count] of [['ACTIVE', 1], ['LEGACY', 0]] as const) {
        world.rpc.mockClear();
        world.rpc.mockImplementation(async (name, args) => {
          if (name === 'server_reply_retrieval_mode_v1') return [{ mode }];
          if (name === 'server_personal_reply_knowledge_v1') throw new Error('down');
          throw new Error(`the ${name} record failed for ${String(args.p_user_id).length}`);
        });
        expect((await say()).outcome).toBe('UNAVAILABLE');
        await settle();
        expect(recorded()).toEqual(count === 0 ? [] : [['server_record_cognitive_failure_v1', { p_user_id: USER, p_record: { responsibility: 'RETRIEVAL', mode: 'ACTIVE',
          decisionKind: 'REPLY_READING_RETRIEVAL', reasonCode: 'RETRIEVAL_UNAVAILABLE', subjectIds: [], sessionId: id(500) } }]]);
      }
      world.rpc.mockImplementation(answer);
    });

    it('a named item without its content is a malformed read, never a guess', async () => {
      const { world, say } = setup();
      world.rpc.mockImplementationOnce(async () => ({ state: 'ANSWERED', organized: true, search: 'WORDS', version: 'v', picture: [], core: [id(1)], unjudged: [], found: [], retained: [], replaced: [], readings: [], foundReadings: [], keys: [], bundles: [], items: [] }));
      await expect(say()).rejects.toBeInstanceOf(MalformedRead);
    });

    it('no sink: no inventory read, no trace, and the product provides none', async () => {
      const { world, say } = setup();
      world.memories.set(1, { content: 'أ' });
      await say();
      await settle();
      expect(world.rpc.mock.calls.map(([name]) => name)).not.toContain('server_personal_reply_inventory_v1');
      expect(readFileSync(join(__dirname, 'memory.module.ts'), 'utf8')).not.toContain('PERSONAL_SUPPLY_TRACE_SINK');
    });

    it('with a sink: available, selected with its path, excluded with its reason, reuse, retirement and bytes - ids and codes, never a statement', async () => {
      const traces: SupplyTrace[] = [];
      const { world, say } = setup({ record: (trace) => { traces.push(trace); } });
      world.memories.set(1, { content: 'سر-1', core: true });
      world.memories.set(2, { content: 'سر-2', keys: ['سر-مفتاح'] });
      world.memories.set(3, { content: 'سر-3' });
      world.readings.set(80, { statement: 'سر-قراءة' });
      Object.assign(world, { foundReadings: [80], hits: ['سر-مفتاح'] });
      const { knowledge } = await say();
      await settle();
      const [trace] = traces;
      expect(trace).toMatchObject({ event: 'SUPPLY', turn: 1, search: 'HYBRID', available: { memories: [id(1), id(2), id(3)], readings: [id(80)] }, inPlay: { items: 2, keys: 1, retired: [] },
        excluded: [{ kind: 'MEMORY', id: id(3), reason: 'NOT_FOUND' }, { kind: 'MEMORY', id: id(999), reason: 'UNDER_REVIEW' }] });
      expect(trace.selected.map(({ id: item, path, change }) => [item, path, change])).toEqual([[id(1), 'STANDING', 'NEW'], [id(2), 'CONTEXT_KEY', 'NEW'], [id(80), 'FOUND', 'NEW']]);
      expect(trace.bytes.inPlay).toBe(Buffer.byteLength(knowledge.inPlay.map((item) => `${knowledgeLine(item)}\n`).join(''), 'utf8'));
      expect(JSON.stringify(traces)).not.toContain('سر-');
      Object.assign(world, { foundReadings: [], hits: [] });
      for (let turn = 0; turn < 4; turn += 1) await say();
      await settle();
      expect(traces[4].inPlay).toEqual({ items: 0, keys: 0, retired: [id(2), id(80)] });
      expect(traces[4].selected).toMatchObject([{ id: id(1), change: 'REUSED' }]);
    });
  });
});
