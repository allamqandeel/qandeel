import { randomUUID } from 'node:crypto';
import { unknownCapabilityStates } from '../capabilities/andeel-capability-catalogue';
import { buildPersonalInstructions } from '../conversation/personal-reply-instructions';
import { DEFAULT_INTERACTION_PREFERENCES } from '../interaction-preferences/interaction-preferences.types';
import { initiativeRequest } from '../initiative/initiative.request';
import { knowledgeLine } from '../model-router/personal-request';
import { reflectionMaterial, reflectionRequest, type ReflectionAnswer, type ReflectionMaterial } from '../reflection/reflection.request';
import { verifyReflection } from '../reflection/reflection.validator';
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
  it("the Product Owner's exact words (2026-12-26, W1 to W11) are what each request holds, and the earlier ones are gone", async () => {
    const { instructions } = reflectionRequest(await material());
    for (const words of [
      "readings: an understanding that the facts, new and known, and what you already understood now add up to and that no reading already holds:",
      "Saying again what one fact states is not a reading, and rewording a known one is not a new one. grewFrom: the R# references to earlier understandings this grew from, if any. Recording these links does not change those understandings. They may remain valid alongside the new one; their standing is expressed in readingMoves.",
      "closed is true when that part of their life is over. over marks a part of their life you previously closed. Revisiting it does not by itself reopen it. closed expresses how you understand its status now.",
      "passed means only that the expected time has gone by and nothing later is recorded; there may be nothing to know.",
      "When a topic lacks a description or a name, you may supply one from the available evidence.",
    ]) expect(instructions.split(words)).toHaveLength(2);
    expect(instructions).not.toMatch(/needs its words again|how it turned out is not known|or without a name/u);
    expect(reply().split('"its time has passed" says only that: whether anything came of it is not recorded, and there may be nothing to know.')).toHaveLength(2);
    expect(reply()).not.toContain('"time passed" means');
    const opening = (await initiativeRequest({ now: '2026-12-28T10:00', intention: { about: 'x' }, items: [], readings: [] }, async (_kind, ids) => ids))?.instructions as string;
    expect(opening.split("passed there means only that the expected time has gone by and nothing later is recorded; there may be nothing to know.")).toHaveLength(2);
    expect(knowledgeLine({ h: "u1", kind: "UNDERSTANDING", state: "CURRENT", statement: "s", over: true } as never)).toContain("[your understanding; you previously understood this part of their life to be over]");
    expect(knowledgeLine({ h: "u1", kind: "UNDERSTANDING", state: "CURRENT", statement: "s", standing: "WEAK" } as never)).toContain("[your understanding; you hold it only weakly]");
    expect(knowledgeLine({ h: "u1", kind: "UNDERSTANDING", state: "CURRENT", statement: "s", standing: "MIXED" } as never)).toContain("[your understanding; there is something for it and something against it]");
    expect(knowledgeLine({ h: "m1", kind: "STATED", state: "PASSED", statement: "s" } as never)).toContain("[its time has passed; nothing later is recorded]");
  });

  it("what is over or weakly held says so in the data", async () => {
    const { schema, data } = reflectionRequest(await material());
    expect(JSON.stringify(schema)).toContain("grewFrom");
    expect(JSON.stringify(schema)).toContain("absorbs");
    expect(source(data).contexts.map(({ name, over }) => [name, over])).toEqual([["العود", true], ["البيت", undefined]]);
    expect(source(data).readings[1]).toMatchObject({ ref: "R2", standing: "WEAK", grewFrom: ["R1"] });
    expect(source(data).readings[0]).not.toHaveProperty("grewFrom");
    expect(lines()).toMatch(/"over":true/u);
    expect(lines().match(/"standing":"\w+"/gu)).toEqual(["\"standing\":\"WEAK\""]);
  });

  it('what is over comes beside what is open, never in its place, and one at a time', () => {
    const [O1, O2, D1, D2] = Array.from({ length: 4 }, () => randomUUID());
    const context = (id: string, name: string, over: boolean) => ({ id, v: 'x', name, description: 'كلام '.repeat(120), updatedAt: '2026-12-03T10:00:00Z', wanted: true, over });
    const given = (contexts: unknown[]) => composeLivingKnowledge(parseLivingRead({ state: 'ANSWERED', search: 'WORDS', items: [], contexts, readings: [], found: [], nearest: [], foundReadings: [], retained: [], replaced: [], note: [], inPlace: [], elsewhere: [] }) as LivingRead, 'UTC')
      .knowledge.inPlay.map((item) => item.statement.split(':')[0]);
    const open = given([context(O1, 'o1', false), context(O2, 'o2', false)]);
    expect(given([context(D1, 'd1', true), context(O1, 'o1', false), context(D2, 'd2', true), context(O2, 'o2', false)])).toEqual(['d1', ...open]);
  });

  it('several earlier understandings can stand behind a new one', async () => {
    const result = verifyReflection({ ...EMPTY, readings: [{ ref: 'Q1', statement: 'اللي بيحبه بيرجع له بعد أي زعل كبير.', supports: ['K1'], contradicts: [], grewFrom: ['R1', 'R2'] }] }, await material(), 1, new Date('2026-12-23T12:00:00Z'));
    expect(JSON.stringify(result)).toContain(`"grewFrom":["${R1}","${R2}"]`);
    expect(result.formation?.moves ?? []).toEqual([]);
  });

  it('what a new understanding grew from is recorded, and nothing is done to the earlier one', async () => {
    const result = verifyReflection({ ...EMPTY, readings: [{ ref: 'Q1', statement: 'اللي بيحبه بيرجع له بعد أي زعل كبير.', supports: ['K1'], contradicts: [], grewFrom: ['R1', 'R1', 'R9', 'K1'] }] }, await material(), 1, new Date('2026-12-23T12:00:00Z'));
    const text = JSON.stringify(result);
    expect(text).toContain(`"grewFrom":["${R1}"]`);
    expect(text).not.toMatch(/"standing":"(WEAK|MIXED|RETIRED)"/u);
    expect(result.formation?.moves ?? []).toEqual([]);
  });
});
