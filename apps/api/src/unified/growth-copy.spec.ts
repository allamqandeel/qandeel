import { randomUUID } from 'node:crypto';
import { unknownCapabilityStates } from '../capabilities/andeel-capability-catalogue';
import { buildPersonalInstructions } from '../conversation/personal-reply-instructions';
import { DEFAULT_INTERACTION_PREFERENCES } from '../interaction-preferences/interaction-preferences.types';
import { knowledgeLine } from '../model-router/personal-request';
import { reflectionMaterial, reflectionRequest, type ReflectionAnswer, type ReflectionMaterial } from '../reflection/reflection.request';
import { verifyReflection } from '../reflection/reflection.validator';
import { growth } from './growth-copy';
import { composeLivingKnowledge, parseLivingRead, type LivingRead } from './living-knowledge.service';

const [T1, K1, R1, R2, C1, C2] = Array.from({ length: 6 }, () => randomUUID());
const RAW = {
  known: [{ id: K1, content: 'رجع يعزف عود.', type: 'PERSONAL_FACT', subject: 'SELF', temporal: 'CURRENT', ended: false, pending: null, said: '2026-12-01', source: 'USER_STATED', restsOn: [] }],
  readings: [{ id: R1, version: 1, status: 'ACTIVE', statement: 'العزف بيهديه.', evidence: [] }, { id: R2, version: 1, status: 'WEAK', statement: 'بيرجع للي بيحبه بعد الزعل.', evidence: [], grewFrom: [R1] }],
  contexts: [{ id: C1, name: 'العود', description: 'اتعلمه مع أستاذه.', described: true, over: true, memoryIds: [K1], readingIds: [], threadIds: [] }, { id: C2, name: 'البيت', description: 'ساكن مع أهله.', described: true, over: false, memoryIds: [], readingIds: [], threadIds: [] }],
  topics: [], note: [], relations: [],
};
const claim = { turns: [{ turnId: T1, said: '2026-12-23T10:00', channel: 'TEXT', band: null }], units: [{ cuId: randomUUID(), turnId: T1, speaker: 'USER', text: 'وحشني العود', threadId: null, heardUnsurely: [], withheld: false }], before: [] };
const material = async () => (await reflectionMaterial(claim, RAW, async (_kind: string, ids: readonly string[]) => ids)) as ReflectionMaterial;
const source = (data: string) => JSON.parse(/<reflection_source>([\s\S]*)<\/reflection_source>/u.exec(data)?.[1] as string) as Record<string, Record<string, unknown>[]>;
const reply = () => buildPersonalInstructions({ preferences: DEFAULT_INTERACTION_PREFERENCES, safetyGuided: false, surface: 'TEXT', capabilities: unknownCapabilityStates() });
const living = () => composeLivingKnowledge(parseLivingRead({ state: 'ANSWERED', search: 'WORDS', items: [], contexts: [{ id: C1, v: 'x', name: 'العود', description: 'اتعلمه مع أستاذه.', updatedAt: '2026-12-03T10:00:00Z', wanted: true, over: true }],
  readings: [{ id: R2, v: '1', statement: 'بيرجع للي بيحبه.', standing: 'WEAK', formedAt: '2026-12-02T10:00:00Z', opened: false, contested: false, basisChanged: false, rests: [] }, { id: R1, v: '1', statement: 'العزف بيهديه.', standing: 'SUPPORTED', formedAt: '2026-12-02T10:00:00Z', opened: false, contested: false, basisChanged: false, rests: [] }],
  found: [], nearest: [], foundReadings: [R1, R2], retained: [], replaced: [], note: [], inPlace: [], elsewhere: [] }) as LivingRead, 'UTC');
const lines = () => JSON.stringify(living());
const EMPTY: ReflectionAnswer = { passing: [], facts: [], knownChanges: [], labels: [], readings: [], readingMoves: [], matters: [], contexts: [], note: null, topics: [], reattributions: [], openMatters: [], topicActs: [] };

describe('ISR-01 Stage 7, the refinement (0314)', () => {
  afterEach(() => { growth.inUse = false; });

  it('is not in use until its wording is approved: nothing of it is asked or given', async () => {
    expect(growth.inUse).toBe(false);
    const { instructions, schema, data } = reflectionRequest(await material());
    expect(`${instructions}${JSON.stringify(schema)}${data}`).not.toMatch(/grewFrom|"over"|over marks|اتعلمه مع أستاذه/u);
    expect(lines()).not.toMatch(/اتعلمه مع أستاذه|"standing"/u);
    expect(reply()).toContain('"time passed" means the expected time');
    expect(knowledgeLine({ h: 'm1', kind: 'STATED', state: 'PASSED', statement: 's' } as never)).toContain('time passed; outcome not known');
  });

  it('in use: every sentence it changes stands in exactly one place, and what is over or weakly held says so', async () => {
    growth.inUse = true;
    const { instructions, schema, data } = reflectionRequest(await material());
    for (const words of ['grewFrom: the R# it grew from', 'over marks one you closed before', 'or without a name', 'nothing later is recorded']) expect(instructions).toContain(words);
    expect(JSON.stringify(schema)).toContain('grewFrom');
    expect(source(data).contexts.map(({ name, over }) => [name, over])).toEqual([['العود', true], ['البيت', undefined]]);
    expect(source(data).readings[1]).toMatchObject({ ref: 'R2', standing: 'WEAK', grewFrom: ['R1'] });
    expect(source(data).readings[0]).not.toHaveProperty('grewFrom');
    expect(reply()).not.toContain('"time passed" means');
    expect(lines()).toMatch(/"over":true/u);
    expect(lines().match(/"standing":"\w+"/gu)).toEqual(['"standing":"WEAK"']);
    expect(knowledgeLine({ h: 'u1', kind: 'UNDERSTANDING', state: 'CURRENT', statement: 's', standing: 'WEAK', over: true } as never)).toMatch(/this part of their life is over.*you hold it only weakly/u);
  });

  it('what a new understanding grew from is recorded, and nothing is done to the earlier one', async () => {
    growth.inUse = true;
    const result = verifyReflection({ ...EMPTY, readings: [{ ref: 'Q1', statement: 'اللي بيحبه بيرجع له بعد أي زعل كبير.', supports: ['K1'], contradicts: [], grewFrom: ['R1', 'R1', 'R9', 'K1'] }] }, await material(), 1, new Date('2026-12-23T12:00:00Z'));
    const text = JSON.stringify(result);
    expect(text).toContain(`"grewFrom":["${R1}"]`);
    expect(text).not.toMatch(/"standing":"(WEAK|MIXED|RETIRED)"/u);
    expect(result.formation?.moves ?? []).toEqual([]);
  });
});
