import { gunzipSync } from 'node:zlib';
import type { ServerResponse } from 'node:http';
import type { StreamableFile } from '@nestjs/common';
import type { AuthenticatedRequest } from '../auth/authenticated-request';
import { projectionRow, READING, SESSION, THREAD } from '../historical-projection/historical-projection.fixture.spec';
import { mapHistoricalProjectionRow } from '../historical-projection/historical-projection-mapper';
import { heldParts, MOST_HELD_PARTS, packMapAnswer, PARTS_KEY } from '../historical-projection/map-parts';
import type { HistoricalProjectionRepository } from '../historical-projection/historical-projection.repository';
import { ConversationHistoricalProjectionController } from './conversation-historical-projection.controller';

// R3 WP2 (AM-02, AM-03): a map answer is asked for by name; everything else is answered as before it.
const REQUEST = { authenticatedUser: { accessToken: 'token' } } as unknown as AuthenticatedRequest;
const whole = mapHistoricalProjectionRow(projectionRow());

function harness(detail: string[] | null = null, near = whole) {
  const projection = { project: jest.fn(async () => whole), relations: jest.fn(async () => []), liveMap: jest.fn(async () => ({ knowledge: near, detail, recent: [THREAD] })),
    currentPersonalWorld: jest.fn(async () => ({ asOf: '2026-12-31T00:00:00Z', threads: [], relations: [] })) };
  const headers = new Map<string, string>();
  const response = { setHeader: (name: string, value: string) => { headers.set(name, value); } } as unknown as ServerResponse;
  const controller = new ConversationHistoricalProjectionController(projection as unknown as HistoricalProjectionRepository);
  const read = (over: { map?: string; held?: string; encoding?: string; regions?: string; family?: string; id?: string } = {}) => controller.historicalProjection(REQUEST, SESSION, '2', 'WORLD',
    over.family, over.id, undefined, undefined, undefined, over.map ?? '1', over.held, over.encoding, over.regions, response);
  return { projection, headers, controller, read, response };
}
const said = async (file: unknown, zipped = false): Promise<Record<string, unknown>> => {
  const chunks: Buffer[] = []; for await (const chunk of (file as StreamableFile).getStream()) chunks.push(chunk as Buffer);
  const bytes = Buffer.concat(chunks); return JSON.parse((zipped ? gunzipSync(bytes) : bytes).toString('utf8')) as Record<string, unknown>;
};

describe('the live map as a map answer', () => {
  it('is not given to a phone that does not ask for it', async () => {
    const { read, projection, headers } = harness();
    expect(await read({ map: '0' })).toMatchObject({ depth: 'WORLD', sessionId: SESSION });
    expect(projection.liveMap).not.toHaveBeenCalled(); expect(headers.size).toBe(0);
  });

  it('is given once with every depth, the regions passed as asked, and the topics given whole named', async () => {
    const { read, projection, headers } = harness([THREAD]);
    const answer = await said(await read({ regions: '-10,0,10,5;1,2,3,4' }));
    expect(projection.liveMap).toHaveBeenCalledWith('token', SESSION, 2, [['-10', '0', '10', '5'], ['1', '2', '3', '4']], null);
    expect(answer).toMatchObject({ map: 1, detail: [THREAD], recent: [THREAD], value: { depth: 'SOURCE_PROVENANCE' } });
    expect(headers.get('Vary')).toBe('Accept-Encoding, x-andeel-map');
  });

  it('is compressed for a phone that reads gzip', async () => {
    const { read, headers } = harness();
    expect((await said(await read({ encoding: 'gzip, br' }), true)).map).toBe(1); expect(headers.get('Content-Encoding')).toBe('gzip');
  });

  it.each(['1,2,3', '1,2,3,x', '1.5,2,3,4', Array(9).fill('1,2,3,4').join(';')])('refuses regions it cannot read: %s', async (regions) => {
    await expect(harness().read({ regions })).rejects.toMatchObject({ status: 400 });
  });

  it('looks in everything before it calls a Reading outside the region unknown', async () => {
    const away = mapHistoricalProjectionRow(projectionRow({ readings: [], thread_reading_appearances: [], evidence_participations: [], materials: [], gaps: [], questions: [], question_appearances: [], confidences: [] }));
    const { read, projection } = harness([], away);
    const answer = await said(await read({ family: 'READING', id: READING }));
    expect(projection.liveMap).toHaveBeenCalledWith('token', SESSION, 2, [], READING); expect(projection.project).toHaveBeenCalledTimes(1);
    expect((answer.value as { inspection: { knowledge: string } }).inspection.knowledge).not.toBe('UNKNOWN_AT_TC');
  });
});

describe('the parts of a map answer', () => {
  const entries = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `topic-${i}`, name: `اسم ${i}` }));
  const read = (text: string) => JSON.parse(text) as { value: { list: Record<string, string[]> }; parts: Record<string, unknown[]> };
  const laid = (answer: ReturnType<typeof read>, store: Record<string, unknown[]>) => answer.value.list[PARTS_KEY].flatMap((name) => store[name]);

  it('sends only what the phone does not hold, and lays out exactly the answer', () => {
    const list = entries(1000); const first = read(packMapAnswer({ list }, new Set())); expect(laid(first, first.parts)).toEqual(list);
    const held = new Set(Object.keys(first.parts)); expect(read(packMapAnswer({ list }, held)).parts).toEqual({});
    const next = list.map((entry, i) => (i === 500 ? { ...entry, name: 'اسم جديد' } : entry)).filter((_, i) => i !== 20); // one renamed, one forgotten
    const second = read(packMapAnswer({ list: next }, held)); expect(Object.keys(second.parts).length).toBeLessThanOrEqual(4);
    expect(laid(second, { ...first.parts, ...second.parts })).toEqual(next);
  });

  it('keeps the naming of a long list small and a short list in the answer', () => {
    expect(read(packMapAnswer({ list: entries(20_000) }, new Set())).value.list[PARTS_KEY].length).toBeLessThan(300);
    expect(JSON.parse(packMapAnswer({ list: entries(3) }, new Set())).value.list).toEqual(entries(3));
  });

  it('ignores what is not the name of a part', () => {
    expect([...heldParts('AAAAAAAAAAAAAAAA,short,<script>,BBBBBBBBBBBBBBB_')]).toEqual(['AAAAAAAAAAAAAAAA', 'BBBBBBBBBBBBBBB_']);
    expect(heldParts(Array.from({ length: 5000 }, (_, i) => String(i).padStart(16, 'a')).join(',')).size).toBe(MOST_HELD_PARTS); expect(heldParts(undefined).size).toBe(0);
  });
});
