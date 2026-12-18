import { buildConsolidationRequest } from './brain-consolidation.provider';
import { validateConsolidation, type ValidatedConsolidation } from './consolidation-validator';
import type { ConsolidationProposal, ConsolidationRequest, ConsolidationScope } from './consolidation.types';

// Every sentence here is synthetic.

const T_GERMAN = 'aaaaaaaa-aaaa-5aaa-8aaa-aaaaaaaaaaa1';
const T_TRAVEL = 'aaaaaaaa-aaaa-5aaa-8aaa-aaaaaaaaaaa2';
const T_WORK = 'aaaaaaaa-aaaa-5aaa-8aaa-aaaaaaaaaaa3';
const SESSION = 'cccccccc-cccc-5ccc-8ccc-ccccccccccc1';
const SCOPE: ConsolidationScope = {
  scopeKind: 'TOPIC',
  topic: { threadId: T_GERMAN, name: 'الألماني', gist: 'بيتعلم ألماني.' },
  units: [
    { cuId: 'cu-1', speaker: 'USER', text: 'بذاكر ألماني كل يوم ساعة عشان الامتحان في مارس', sessionId: SESSION, threadId: T_GERMAN },
    { cuId: 'cu-2', speaker: 'ASSISTANT', text: 'يعني الامتحان ده شرط السفر؟', sessionId: SESSION, threadId: T_GERMAN },
    { cuId: 'cu-3', speaker: 'USER', text: 'my manager moved the deadline again', sessionId: SESSION, threadId: T_GERMAN },
    { cuId: 'cu-4', speaker: 'USER', text: 'يمكن أأجل السفر شوية', sessionId: SESSION, threadId: T_GERMAN },
  ],
  related: [{ threadId: T_TRAVEL, name: 'السفر لألمانيا', relation: 'PART_OF' }],
  others: [{ threadId: T_TRAVEL, name: 'السفر لألمانيا', gist: null }, { threadId: T_WORK, name: 'work', gist: null }],
  live: null,
};
const REQUEST = buildConsolidationRequest({ scopeKind: 'TOPIC', trigger: 'SIGNAL', signals: [] }, SCOPE);
const RECONCILIATION: ConsolidationRequest = { ...REQUEST, scopeKind: 'RECONCILIATION', live: { label: 'الشغل', kind: null, confidence: null, topicRef: 'T3' } };
const STATED_1 = [{ unit: 'U1', owner: 'STATED' }] as const;
const proposal = (over: Partial<Record<keyof ConsolidationProposal, unknown>>): ConsolidationProposal =>
  ({ verdict: null, topics: [], reattributions: [], ...over } as ConsolidationProposal);
const valid = (result: ValidatedConsolidation): Extract<ValidatedConsolidation, { outcome: 'VALID' }> => {
  if (result.outcome !== 'VALID') throw new Error('expected a VALID consolidation');
  return result;
};
const codes = (result: ValidatedConsolidation): string[] => valid(result).rejections.map((rejection) => rejection.code);

describe('validateConsolidation: the envelope', () => {
  it('rejects as a whole only what is not an envelope', () => {
    for (const bad of [null, [], 'x', { topics: [] }, { reattributions: [] }, { topics: {}, reattributions: [] }]) {
      expect(validateConsolidation(bad as unknown as ConsolidationProposal, REQUEST)).toEqual({ outcome: 'REJECTED', reason: 'INVALID_PROVIDER_PAYLOAD' });
    }
  });

  it('a no-change answer is VALID with nothing proposed', () => {
    expect(validateConsolidation(proposal({}), REQUEST)).toEqual({ outcome: 'VALID', verdict: null, revisions: [], rejections: [], proposalsTotal: 0 });
  });
});

describe('validateConsolidation: topic entries', () => {
  it('keeps a name, a gist and a relation, each resolved to server identities and resting on the person\'s own unit', () => {
    const result = valid(validateConsolidation(proposal({ topics: [{ topic: 'T1', name: 'امتحان الألماني', gist: '  بيذاكر ألماني   كل يوم عشان امتحان مارس. ',
      relations: [{ topic: 'T3', relation: 'RELATED' }], evidence: [{ unit: 'U1', owner: 'STATED' }, { unit: 'U2', owner: 'STATED' }] }] }), REQUEST));
    expect(result.rejections).toEqual([]);
    expect(result.proposalsTotal).toBe(3);
    expect(result.revisions.map((revision) => revision.kind)).toEqual(['NAME', 'GIST', 'RELATION']);
    expect(result.revisions[1]).toMatchObject({ kind: 'GIST', threadId: T_GERMAN, text: 'بيذاكر ألماني كل يوم عشان امتحان مارس.' });
    expect(result.revisions[2]).toMatchObject({ threadId: T_GERMAN, relatedThreadId: T_WORK, relation: 'RELATED' });
    // QANDEEL's unit is never the person's statement, whatever owner the model wrote.
    expect(result.revisions[0].evidenceRefs).toEqual([
      { cuId: 'cu-1', speaker: 'USER', owner: 'STATED', sessionId: SESSION },
      { cuId: 'cu-2', speaker: 'ASSISTANT', owner: 'PROPOSED', sessionId: SESSION },
    ]);
  });

  it('nothing rests only on QANDEEL\'s words, nor only on what is proposed, hypothetical or inferred', () => {
    const entry = (evidence: unknown) => proposal({ topics: [{ topic: 'T1', name: null, gist: 'السفر متوقف على الامتحان.', relations: [], evidence }] });
    expect(codes(validateConsolidation(entry([{ unit: 'U2', owner: 'CONFIRMED' }]), REQUEST))).toEqual(['RESTS_ON_QANDEEL_ONLY']);
    expect(codes(validateConsolidation(entry([{ unit: 'U4', owner: 'HYPOTHETICAL' }]), REQUEST))).toEqual(['RESTS_ON_UNOWNED_EVIDENCE']);
    expect(codes(validateConsolidation(entry([{ unit: 'U1', owner: 'INFERRED' }, { unit: 'U2', owner: 'PROPOSED' }]), REQUEST))).toEqual(['RESTS_ON_UNOWNED_EVIDENCE']);
    expect(codes(validateConsolidation(entry([]), REQUEST))).toEqual(['WITHOUT_EVIDENCE']);
    expect(codes(validateConsolidation(entry([{ unit: 'U9', owner: 'STATED' }]), REQUEST))).toEqual(['EVIDENCE_UNKNOWN']);
    expect(codes(validateConsolidation(entry([{ unit: 'U1', owner: 'CERTAIN' }]), REQUEST))).toEqual(['EVIDENCE_UNKNOWN']);
    for (const refusedEntry of [[{ unit: 'U2', owner: 'CONFIRMED' }], []]) expect(valid(validateConsolidation(entry(refusedEntry), REQUEST)).revisions).toEqual([]);
  });

  it('a unit supports a statement about a topic only when it is a unit of that topic', () => {
    // U1 is attributed to T1; it cannot carry a gist of T3.
    const result = validateConsolidation(proposal({ topics: [{ topic: 'T3', name: null, gist: 'الشغل ضاغط عليه.', relations: [], evidence: STATED_1 }] }), REQUEST);
    expect(codes(result)).toEqual(['EVIDENCE_NOT_OF_TOPIC']);
    // ...unless this same answer moves the unit there and that move was itself kept.
    const moved = valid(validateConsolidation(proposal({
      reattributions: [{ unit: 'U3', to: 'T3', evidence: [{ unit: 'U3', owner: 'STATED' }] }],
      topics: [{ topic: 'T3', name: null, gist: 'مديره بيغير المواعيد.', relations: [], evidence: [{ unit: 'U3', owner: 'STATED' }] }],
    }), REQUEST));
    expect(moved.rejections).toEqual([]);
    expect(moved.revisions.map((revision) => [revision.kind, revision.threadId])).toEqual([['REATTRIBUTION', T_WORK], ['GIST', T_WORK]]);
  });

  it('one unusable proposal never invalidates its neighbours', () => {
    const result = valid(validateConsolidation(proposal({ topics: [
      { topic: 'T9', name: 'x', gist: null, relations: [], evidence: STATED_1 },
      { topic: 'T1', name: '   ', gist: 'بيذاكر كل يوم ساعة.', relations: [{ topic: 'T1', relation: 'RELATED' }, { topic: 'T3', relation: 'SIBLING' }, { topic: 'T3', relation: 'CONTAINS' }], evidence: STATED_1 },
      { topic: 'T1', name: 'تاني', gist: null, relations: [], evidence: STATED_1 },
      'junk',
    ] }), REQUEST));
    expect(result.rejections.map((rejection) => rejection.code)).toEqual(['TOPIC_UNKNOWN', 'NAME_UNUSABLE', 'RELATION_DROPPED', 'RELATION_DROPPED', 'TOPIC_DUPLICATE', 'TOPIC_MALFORMED']);
    expect(result.revisions.map((revision) => revision.kind)).toEqual(['GIST', 'RELATION']);
    expect(result.proposalsTotal).toBe(8);
  });

  it('restating the current name, gist or known relation proposes nothing', () => {
    const result = valid(validateConsolidation(proposal({ topics: [{ topic: 'T1', name: 'الألماني', gist: 'بيتعلم ألماني.', relations: [{ topic: 'T2', relation: 'PART_OF' }], evidence: STATED_1 }] }), REQUEST));
    expect(result).toMatchObject({ revisions: [], rejections: [], proposalsTotal: 0 });
  });

  it('bounds a statement and refuses an over-long one alone', () => {
    const result = valid(validateConsolidation(proposal({ topics: [{ topic: 'T1', name: 'امتحان مارس', gist: 'ك'.repeat(5_000), relations: [], evidence: STATED_1 }] }), REQUEST));
    expect(result.rejections.map((rejection) => rejection.code)).toEqual(['GIST_UNUSABLE']);
    expect(result.revisions.map((revision) => revision.kind)).toEqual(['NAME']);
  });
});

describe('validateConsolidation: reattributions', () => {
  it('moves a unit to another known topic or to none, on the person\'s own words', () => {
    const result = valid(validateConsolidation(proposal({ reattributions: [
      { unit: 'U3', to: 'T3', evidence: [{ unit: 'U3', owner: 'STATED' }] },
      { unit: 'U4', to: 'NONE', evidence: [{ unit: 'U4', owner: 'STATED' }] },
    ] }), REQUEST));
    expect(result.rejections).toEqual([]);
    expect(result.revisions).toEqual([
      { kind: 'REATTRIBUTION', cuId: 'cu-3', sessionId: SESSION, fromThreadId: T_GERMAN, threadId: T_WORK, evidenceRefs: [{ cuId: 'cu-3', speaker: 'USER', owner: 'STATED', sessionId: SESSION }] },
      { kind: 'REATTRIBUTION', cuId: 'cu-4', sessionId: SESSION, fromThreadId: T_GERMAN, threadId: null, evidenceRefs: [{ cuId: 'cu-4', speaker: 'USER', owner: 'STATED', sessionId: SESSION }] },
    ]);
  });

  it('9.3: a move to NO topic rests on the person\'s own units only - never on QANDEEL\'s words, never on silence, never on what is unowned', () => {
    const none = (evidence: unknown) => valid(validateConsolidation(proposal({ reattributions: [{ unit: 'U4', to: 'NONE', evidence }] }), REQUEST));
    // QANDEEL's unit beside the person's: QANDEEL's is dropped from the evidence altogether, the person's alone carries it.
    expect(none([{ unit: 'U2', owner: 'STATED' }, { unit: 'U4', owner: 'STATED' }]).revisions).toEqual([
      { kind: 'REATTRIBUTION', cuId: 'cu-4', sessionId: SESSION, fromThreadId: T_GERMAN, threadId: null, evidenceRefs: [{ cuId: 'cu-4', speaker: 'USER', owner: 'STATED', sessionId: SESSION }] },
    ]);
    expect(codes(none([{ unit: 'U2', owner: 'STATED' }]))).toEqual(['RESTS_ON_QANDEEL_ONLY']);
    expect(codes(none([]))).toEqual(['WITHOUT_EVIDENCE']);
    expect(codes(none(undefined))).toEqual(['WITHOUT_EVIDENCE']);
    for (const owner of ['INFERRED', 'HYPOTHETICAL', 'PROPOSED']) expect(codes(none([{ unit: 'U4', owner }]))).toEqual(['RESTS_ON_UNOWNED_EVIDENCE']);
    for (const refused of [none([{ unit: 'U2', owner: 'STATED' }]), none([]), none([{ unit: 'U4', owner: 'INFERRED' }])]) expect(refused.revisions).toEqual([]);
    // A unit that belongs to no topic already "moved to none" proposes nothing and writes nothing.
    const loose: ConsolidationRequest = { ...REQUEST, units: REQUEST.units.map((unit) => (unit.ref === 'U4' ? { ...unit, topicRef: null } : unit)) };
    expect(valid(validateConsolidation(proposal({ reattributions: [{ unit: 'U4', to: 'NONE', evidence: [{ unit: 'U4', owner: 'STATED' }] }] }), loose))).toMatchObject({ revisions: [], rejections: [], proposalsTotal: 0 });
  });

  it('refuses each unusable move alone; saying where a unit already is proposes nothing', () => {
    const result = valid(validateConsolidation(proposal({ reattributions: [
      { unit: 'U9', to: 'T3', evidence: STATED_1 },
      { unit: 'U3', to: 'T8', evidence: STATED_1 },
      { unit: 'U1', to: 'T1', evidence: STATED_1 },
      { unit: 'U3', to: 'T3', evidence: [{ unit: 'U2', owner: 'STATED' }] },
      { unit: 'U3', to: 'T3', evidence: [{ unit: 'U3', owner: 'STATED' }] },
      { unit: 'U3', to: 'T2', evidence: [{ unit: 'U3', owner: 'STATED' }] },
      7,
    ] }), REQUEST));
    expect(result.rejections.map((rejection) => rejection.code)).toEqual(['REATTRIBUTION_UNIT_UNKNOWN', 'REATTRIBUTION_TARGET_UNKNOWN', 'RESTS_ON_QANDEEL_ONLY', 'REATTRIBUTION_DUPLICATE', 'REATTRIBUTION_MALFORMED']);
    expect(result.revisions).toHaveLength(1);
    expect(result.proposalsTotal).toBe(6);
  });
});

describe('validateConsolidation: the reconciliation verdict', () => {
  const move = { unit: 'U3', to: 'T3', evidence: [{ unit: 'U3', owner: 'STATED' }] };

  it('no verdict is read outside a reconciliation', () => {
    expect(valid(validateConsolidation(proposal({ verdict: 'LIVE_ADOPTED', reattributions: [move] }), REQUEST))).toMatchObject({ verdict: null, proposalsTotal: 1 });
  });

  it('a revising verdict stands with the revisions that survived', () => {
    for (const verdict of ['LIVE_ADOPTED', 'BOTH_REFINED']) {
      const result = valid(validateConsolidation(proposal({ verdict, reattributions: [move] }), RECONCILIATION));
      expect(result).toMatchObject({ verdict, rejections: [], proposalsTotal: 2 });
      expect(result.revisions).toHaveLength(1);
    }
  });

  it('a verdict that changes nothing carries no revision, whatever the answer listed', () => {
    for (const verdict of ['DURABLE_STANDS', 'STILL_OPEN']) {
      expect(valid(validateConsolidation(proposal({ verdict, reattributions: [move] }), RECONCILIATION))).toMatchObject({ verdict, revisions: [], rejections: [] });
    }
  });

  it('a revising verdict none of whose revisions survived, or an unknown verdict, is left open', () => {
    const empty = valid(validateConsolidation(proposal({ verdict: 'LIVE_ADOPTED', reattributions: [{ ...move, evidence: [{ unit: 'U2', owner: 'STATED' }] }] }), RECONCILIATION));
    expect(empty).toMatchObject({ verdict: 'STILL_OPEN', revisions: [] });
    expect(empty.rejections.map((rejection) => rejection.code)).toEqual(['RESTS_ON_QANDEEL_ONLY', 'VERDICT_WITHOUT_REVISIONS']);
    const unknown = valid(validateConsolidation(proposal({ verdict: 'MAYBE', reattributions: [move] }), RECONCILIATION));
    expect(unknown).toMatchObject({ verdict: 'STILL_OPEN', revisions: [] });
    expect(unknown.rejections.map((rejection) => rejection.code)).toEqual(['VERDICT_INVALID']);
  });
});
