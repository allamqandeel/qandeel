import { buildStewardshipAct, ITEM_KIND_OF_ACT, type StewardshipActInput } from './stewardship-act-binding';
import { OLD, T, U } from './stewardship-world.fixture';
import { STEWARDSHIP_ACT_KINDS, type StewardshipEvidenceRef, type StewardshipProposal } from './stewardship.types';

const ACT_ID = '11111111-1111-5111-8111-111111111111';
const ITEM_ID = '22222222-2222-5222-8222-222222222222';
const SESSION = 'cccccccc-cccc-5ccc-8ccc-ccccccccccc1';
const PERSON: StewardshipEvidenceRef = { cuId: U(1), speaker: 'USER', owner: 'CONFIRMED', sessionId: SESSION, committedAt: OLD };
const ANDEEL: StewardshipEvidenceRef = { cuId: U(2), speaker: 'ASSISTANT', owner: 'PROPOSED', sessionId: SESSION, committedAt: OLD };
const HEADS = new Map<string, string | null>([[T(1), 'rev-1'], [T(2), null], [T(3), 'rev-3']]);
const PROVENANCE = { promptVersion: 'isr-01-stewardship-v1', model: 'gpt-6-luna', reasoningEffort: 'medium' };
const build = (proposal: StewardshipProposal, signal: StewardshipActInput['signal'] = 'LIKELY_DUPLICATE') =>
  buildStewardshipAct({ proposal, signal, heads: HEADS, provenance: PROVENANCE, actId: ACT_ID, itemId: ITEM_ID });
const KEY = /^[A-Z][A-Z0-9_]{2,63}$/u;
/** The keys the 0281 writer allows; any other is a 22023 error. */
const ALLOWED = new Set(['actId', 'kind', 'author', 'reasonCode', 'basis', 'threadId', 'intoThreadId', 'fromThreadId', 'toThreadId', 'relatedThreadId', 'relation', 'name',
  'subjects', 'moves', 'evidence', 'sessionId', 'sourceCuId', 'promptVersion', 'model', 'reasoningEffort', 'episodeId', 'episodeActBound']);

const COMMON = {
  actId: ACT_ID, author: 'STEWARDSHIP', promptVersion: 'isr-01-stewardship-v1', model: 'gpt-6-luna', reasoningEffort: 'medium',
};
const item = (itemClass: 'IDENTITY' | 'KNOWLEDGE', itemKind: string, subjectId: string, references: unknown[]) => ({
  itemId: ITEM_ID, responsibility: 'STEWARDSHIP', itemClass, itemKind, subjectId, sessionId: SESSION, sourceCuId: U(1), promptVersion: 'isr-01-stewardship-v1', references,
});

const EVERY_KIND: StewardshipProposal[] = [
  { kind: 'MERGE', threadId: T(2), intoThreadId: T(1), evidence: [PERSON] },
  { kind: 'REINSTATE', threadId: T(1), evidence: [PERSON] },
  { kind: 'RETIRE', threadId: T(1), moves: [{ cuId: U(1), toThreadId: null }], evidence: [PERSON] },
  { kind: 'SPLIT', fromThreadId: T(1), cuIds: [U(1)], name: 'n', statement: 's', evidence: [PERSON] },
  { kind: 'MOVE', cuIds: [U(1)], fromThreadId: T(1), toThreadId: T(3), evidence: [PERSON] },
  { kind: 'DETACH', cuIds: [U(1)], fromThreadId: T(1), evidence: [PERSON] },
  { kind: 'RENAME', threadId: T(1), name: 'x', evidence: [PERSON] },
  { kind: 'REDESCRIBE', threadId: T(1), statement: 's', evidence: [PERSON] },
  { kind: 'RELATE', threadId: T(1), relatedThreadId: T(3), relation: 'RELATED', evidence: [PERSON] },
];

describe('one validated answer -> one act for server_record_understanding_act_v1 (contract §2.2, the 0281 writer)', () => {
  it('MERGE: absorbed and survivor, both heads, an IDENTITY item on the person\'s own units only (CONFIRMED recorded as STATED)', () => {
    expect(build({ kind: 'MERGE', threadId: T(2), intoThreadId: T(1), evidence: [PERSON, ANDEEL] })).toEqual({
      ...COMMON, kind: 'MERGE', reasonCode: 'STEWARDSHIP_LIKELY_DUPLICATE', basis: { [T(2)]: null, [T(1)]: 'rev-1' },
      threadId: T(2), intoThreadId: T(1),
      evidence: { item: item('IDENTITY', 'TOPIC_IDENTITY_MERGE', T(2), [{ cuId: U(1), owner: 'STATED' }]), statement: null },
    });
  });

  it('RETIRE: moves as {cuId, toThreadId | null}, the basis the retired topic; the KNOWLEDGE item keeps ANDEEL\'s reference as PROPOSED', () => {
    expect(build({ kind: 'RETIRE', threadId: T(1), moves: [{ cuId: U(1), toThreadId: T(3) }, { cuId: U(2), toThreadId: null }], evidence: [PERSON, ANDEEL] }, 'THIN_TOPIC')).toEqual({
      ...COMMON, kind: 'RETIRE', reasonCode: 'STEWARDSHIP_THIN_TOPIC', basis: { [T(1)]: 'rev-1' },
      threadId: T(1), moves: [{ cuId: U(1), toThreadId: T(3) }, { cuId: U(2), toThreadId: null }],
      evidence: { item: item('KNOWLEDGE', 'TOPIC_RETIREMENT', T(1), [{ cuId: U(1), owner: 'STATED' }, { cuId: U(2), owner: 'PROPOSED' }]), statement: null },
    });
  });

  it('SPLIT: source, subjects and name; its statement is evidence.statement (the writer has no top-level statement)', () => {
    expect(build({ kind: 'SPLIT', fromThreadId: T(1), cuIds: [U(1)], name: 'n', statement: 'A sentence.', evidence: [PERSON] }, 'TWO_MATTERS')).toEqual({
      ...COMMON, kind: 'SPLIT', reasonCode: 'STEWARDSHIP_TWO_MATTERS', basis: { [T(1)]: 'rev-1' },
      fromThreadId: T(1), subjects: [{ cuId: U(1) }], name: 'n',
      evidence: { item: item('KNOWLEDGE', 'TOPIC_SPLIT', T(1), [{ cuId: U(1), owner: 'STATED' }]), statement: 'A sentence.' },
    });
  });

  it('MOVE / DETACH: subjects (and the destination); MOVE\'s basis is its destination, DETACH\'s is empty', () => {
    expect(build({ kind: 'MOVE', cuIds: [U(1)], fromThreadId: T(1), toThreadId: T(3), evidence: [PERSON] }, 'MISATTRIBUTED_UNIT')).toEqual({
      ...COMMON, kind: 'MOVE', reasonCode: 'STEWARDSHIP_MISATTRIBUTED_UNIT', basis: { [T(3)]: 'rev-3' }, subjects: [{ cuId: U(1) }], toThreadId: T(3),
      evidence: { item: item('KNOWLEDGE', 'UNIT_ATTRIBUTION', T(1), [{ cuId: U(1), owner: 'STATED' }]), statement: null },
    });
    expect(build({ kind: 'DETACH', cuIds: [U(1)], fromThreadId: T(1), evidence: [PERSON] }, 'MISATTRIBUTED_UNIT')).toEqual({
      ...COMMON, kind: 'DETACH', reasonCode: 'STEWARDSHIP_MISATTRIBUTED_UNIT', basis: {}, subjects: [{ cuId: U(1) }],
      evidence: { item: item('KNOWLEDGE', 'UNIT_DETACHMENT', T(1), [{ cuId: U(1), owner: 'STATED' }]), statement: null },
    });
  });

  it('RENAME / REDESCRIBE / RELATE / REINSTATE', () => {
    expect(build({ kind: 'RENAME', threadId: T(1), name: 'new', evidence: [PERSON] }, 'NAME_DRIFT'))
      .toMatchObject({ kind: 'RENAME', threadId: T(1), name: 'new', basis: { [T(1)]: 'rev-1' }, evidence: { statement: null, item: { itemKind: 'TOPIC_NAME' } } });
    const redescribe = build({ kind: 'REDESCRIBE', threadId: T(1), statement: 'Gist.', evidence: [PERSON] }, 'NAME_DRIFT');
    expect(redescribe).toMatchObject({ kind: 'REDESCRIBE', threadId: T(1), basis: { [T(1)]: 'rev-1' }, evidence: { statement: 'Gist.', item: { itemKind: 'TOPIC_GIST' } } });
    expect(build({ kind: 'RELATE', threadId: T(2), relatedThreadId: T(1), relation: 'PART_OF', evidence: [PERSON] }))
      .toMatchObject({ kind: 'RELATE', threadId: T(2), relatedThreadId: T(1), relation: 'PART_OF', basis: { [T(2)]: null } });
    expect(build({ kind: 'REINSTATE', threadId: T(9), evidence: [PERSON] })).toMatchObject({ kind: 'REINSTATE', threadId: T(9), basis: { [T(9)]: null } });
  });

  it('every kind is built; every key is one the writer allows; no STEWARDSHIP act carries sessionId / sourceCuId', () => {
    expect(EVERY_KIND.map((proposal) => proposal.kind).sort()).toEqual([...STEWARDSHIP_ACT_KINDS].sort());
    for (const proposal of EVERY_KIND) {
      const act = build(proposal) as unknown as Record<string, unknown>;
      expect(Object.keys(act).filter((key) => !ALLOWED.has(key))).toEqual([]);
      expect(act).not.toHaveProperty('sessionId');
      expect(act).not.toHaveProperty('sourceCuId');
      expect(act).not.toHaveProperty('statement');
    }
    expect(Object.keys(ITEM_KIND_OF_ACT).sort()).toEqual([...STEWARDSHIP_ACT_KINDS].sort());
    for (const code of [...Object.values(ITEM_KIND_OF_ACT), 'STEWARDSHIP_LIKELY_DUPLICATE']) expect(code).toMatch(KEY);
  });

  it('refuses (a programming error) a proposal with no unit of the person', () => {
    expect(() => build({ kind: 'RENAME', threadId: T(1), name: 'x', evidence: [ANDEEL] })).toThrow('STEWARDSHIP_ACT_WITHOUT_PERSON_EVIDENCE');
  });

  it('ids are random when not given', () => {
    const a = buildStewardshipAct({ proposal: EVERY_KIND[6], signal: 'NAME_DRIFT', heads: HEADS, provenance: PROVENANCE });
    const b = buildStewardshipAct({ proposal: EVERY_KIND[6], signal: 'NAME_DRIFT', heads: HEADS, provenance: PROVENANCE });
    expect(a.actId).not.toBe(b.actId);
    expect(a.evidence.item.itemId).not.toBe(a.actId);
  });
});
