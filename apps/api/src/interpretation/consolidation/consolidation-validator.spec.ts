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
    { cuId: 'cu-1', speaker: 'USER', text: 'بذاكر ألماني كل يوم ساعة عشان الامتحان في مارس', sessionId: SESSION, threadId: T_GERMAN, turnId: null, hearingDoubtful: false },
    { cuId: 'cu-2', speaker: 'ASSISTANT', text: 'يعني الامتحان ده شرط السفر؟', sessionId: SESSION, threadId: T_GERMAN, turnId: null, hearingDoubtful: false },
    { cuId: 'cu-3', speaker: 'USER', text: 'my manager moved the deadline again', sessionId: SESSION, threadId: T_GERMAN, turnId: null, hearingDoubtful: false },
    { cuId: 'cu-4', speaker: 'USER', text: 'يمكن أأجل السفر شوية', sessionId: SESSION, threadId: T_GERMAN, turnId: null, hearingDoubtful: false },
  ],
  related: [{ threadId: T_TRAVEL, name: 'السفر لألمانيا', relation: 'PART_OF' }],
  others: [{ threadId: T_TRAVEL, name: 'السفر لألمانيا', gist: null }, { threadId: T_WORK, name: 'work', gist: null }],
  live: null,
  reconciliation: null,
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
    expect(validateConsolidation(proposal({}), REQUEST)).toEqual({ outcome: 'VALID', verdict: null, revisions: [], openMatters: [], rejections: [], proposalsTotal: 0 });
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
    // ANDEEL's unit is never the person's statement, whatever owner the model wrote.
    expect(result.revisions[0].evidenceRefs).toEqual([
      { cuId: 'cu-1', speaker: 'USER', owner: 'STATED', sessionId: SESSION },
      { cuId: 'cu-2', speaker: 'ASSISTANT', owner: 'PROPOSED', sessionId: SESSION },
    ]);
  });

  it('nothing rests only on ANDEEL\'s words, nor only on what is proposed, hypothetical or inferred', () => {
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

  it('9.3: a move to NO topic rests on the person\'s own units only - never on ANDEEL\'s words, never on silence, never on what is unowned', () => {
    const none = (evidence: unknown) => valid(validateConsolidation(proposal({ reattributions: [{ unit: 'U4', to: 'NONE', evidence }] }), REQUEST));
    // ANDEEL's unit beside the person's: ANDEEL's is dropped from the evidence altogether, the person's alone carries it.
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

describe('validateConsolidation: hearing (0275) - the interpretation\'s ownership rule with the unit\'s committed hearing', () => {
  /** REQUEST with the given units doubtfully heard (as the scope read marks them). */
  const heard = (...doubtful: string[]): ConsolidationRequest => ({ ...REQUEST, units: REQUEST.units.map((unit) => ({ ...unit, hearingDoubtful: doubtful.includes(unit.ref) })) });
  const entry = (evidence: unknown) => proposal({ topics: [{ topic: 'T1', name: 'امتحان الألماني', gist: 'بيذاكر ألماني كل يوم عشان امتحان مارس.',
    relations: [{ topic: 'T3', relation: 'RELATED' }], evidence }] });

  it('a name, a gist and a relation resting only on doubtfully heard words of the person are refused with their own closed code', () => {
    const result = valid(validateConsolidation(entry([{ unit: 'U1', owner: 'STATED' }]), heard('U1')));
    expect(result.revisions).toEqual([]);
    expect(result.rejections).toEqual([{ proposal: 'TOPIC', ref: 'T1', code: 'RESTS_ON_UNCERTAIN_HEARING' }]);
    // ANDEEL's clearly "heard" words beside them change nothing: they never establish anything alone.
    expect(codes(validateConsolidation(entry([{ unit: 'U1', owner: 'STATED' }, { unit: 'U2', owner: 'STATED' }]), heard('U1')))).toEqual(['RESTS_ON_UNCERTAIN_HEARING']);
  });

  it('one clearly heard unit the person owns is enough; the doubtful one stays among the evidence', () => {
    const result = valid(validateConsolidation(entry([{ unit: 'U1', owner: 'STATED' }, { unit: 'U3', owner: 'STATED' }]), heard('U1')));
    expect(result.rejections).toEqual([]);
    expect(result.revisions.map((revision) => revision.kind)).toEqual(['NAME', 'GIST', 'RELATION']);
    expect(result.revisions[0].evidenceRefs.map((ref) => ref.cuId)).toEqual(['cu-1', 'cu-3']);
  });

  it('a clearly heard unit that is not OWNED does not rescue doubtful hearing; unowned evidence keeps its own code', () => {
    expect(codes(validateConsolidation(entry([{ unit: 'U1', owner: 'STATED' }, { unit: 'U3', owner: 'HYPOTHETICAL' }]), heard('U1')))).toEqual(['RESTS_ON_UNCERTAIN_HEARING']);
    expect(codes(validateConsolidation(entry([{ unit: 'U1', owner: 'INFERRED' }]), heard('U1')))).toEqual(['RESTS_ON_UNOWNED_EVIDENCE']);
  });

  it('a reattribution - to a topic or to none - resting only on doubtfully heard words is refused; the same move on clear words is kept', () => {
    const move = (to: string, evidence: unknown, request: ConsolidationRequest) => valid(validateConsolidation(proposal({ reattributions: [{ unit: 'U3', to, evidence }] }), request));
    for (const to of ['T3', 'NONE']) {
      const refused = move(to, [{ unit: 'U3', owner: 'STATED' }], heard('U3'));
      expect(refused.revisions).toEqual([]);
      expect(refused.rejections).toEqual([{ proposal: 'REATTRIBUTION', ref: 'U3', code: 'RESTS_ON_UNCERTAIN_HEARING' }]);
      // The doubtfully heard unit itself may be moved - on what was clearly heard elsewhere.
      expect(move(to, [{ unit: 'U4', owner: 'STATED' }], heard('U3'))).toMatchObject({ rejections: [], revisions: [{ kind: 'REATTRIBUTION', cuId: 'cu-3' }] });
    }
  });

  it('a refused move does not carry its unit to the new topic: a statement about that topic cannot rest on it', () => {
    const result = valid(validateConsolidation(proposal({
      reattributions: [{ unit: 'U3', to: 'T3', evidence: [{ unit: 'U3', owner: 'STATED' }] }],
      topics: [{ topic: 'T3', name: null, gist: 'المدير غيّر الميعاد.', relations: [], evidence: [{ unit: 'U3', owner: 'STATED' }] }],
    }), heard('U3')));
    expect(result.revisions).toEqual([]);
    expect(result.rejections.map((rejection) => rejection.code)).toEqual(['RESTS_ON_UNCERTAIN_HEARING', 'EVIDENCE_NOT_OF_TOPIC']);
  });

  it('a reconciliation whose only change rests on doubtful hearing is left open', () => {
    const request: ConsolidationRequest = { ...heard('U3'), scopeKind: 'RECONCILIATION', live: { label: 'الشغل', kind: null, confidence: null, topicRef: 'T3' } };
    const result = valid(validateConsolidation(proposal({ verdict: 'LIVE_ADOPTED', reattributions: [{ unit: 'U3', to: 'T3', evidence: [{ unit: 'U3', owner: 'STATED' }] }] }), request));
    expect(result).toMatchObject({ verdict: 'STILL_OPEN', revisions: [] });
    expect(result.rejections.map((rejection) => rejection.code)).toEqual(['RESTS_ON_UNCERTAIN_HEARING', 'VERDICT_WITHOUT_REVISIONS']);
  });
});

describe('validateConsolidation: open matters (Stage 2 semantic completion, P-5)', () => {
  const OPEN_SCOPE: ConsolidationScope = { ...SCOPE, scopeKind: 'EPISODE', topic: null, related: [], units: [
    { cuId: 'cu-1', speaker: 'USER', text: 'بفكر أفتح ورشة نجارة السنة الجاية', sessionId: SESSION, threadId: null, turnId: null, hearingDoubtful: false },
    { cuId: 'cu-2', speaker: 'ASSISTANT', text: 'ممكن تبدأ بمعرض صغير', sessionId: SESSION, threadId: null, turnId: null, hearingDoubtful: false },
    { cuId: 'cu-3', speaker: 'USER', text: 'my manager moved the deadline again', sessionId: SESSION, threadId: T_WORK, turnId: null, hearingDoubtful: false },
    { cuId: 'cu-4', speaker: 'USER', text: 'أختي هتتجوز في الصيف', sessionId: SESSION, threadId: null, turnId: null, hearingDoubtful: true },
  ] };
  const OPEN_REQUEST = buildConsolidationRequest({ scopeKind: 'EPISODE', trigger: 'EPISODE_BOUNDARY', signals: [] }, OPEN_SCOPE);
  const matter = (gist: unknown, ...refs: string[]) => ({ gist, evidence: refs.map((unit) => ({ unit, owner: 'STATED' })) });

  it('keeps ONE sufficient statement of the person as an open matter: meaning, not a count of units', () => {
    const result = valid(validateConsolidation(proposal({ openMatters: [matter('بيفكر يفتح ورشة نجارة.', 'U1')] }), OPEN_REQUEST));
    expect(result.openMatters).toEqual([{ gist: 'بيفكر يفتح ورشة نجارة.', evidenceRefs: [{ cuId: 'cu-1', speaker: 'USER', owner: 'STATED', sessionId: SESSION }], establish: null }]);
    expect(result.revisions).toEqual([]);
    expect(result.rejections).toEqual([]);
  });

  it('refuses a matter that rests on ANDEEL, on a unit of a known topic, on doubtful hearing alone, or on a unit another matter already tells', () => {
    const result = validateConsolidation(proposal({ openMatters: [
      matter('اقتراح معرض.', 'U2'), matter('الشغل.', 'U3'), matter('جواز أخته.', 'U4'), matter('ورشة.', 'U1'), matter('ورشة تاني.', 'U1'), matter('', 'U1'), 'x',
    ] }), OPEN_REQUEST);
    expect(valid(result).openMatters.map((kept) => kept.gist)).toEqual(['ورشة.']);
    expect(codes(result)).toEqual(['RESTS_ON_QANDEEL_ONLY', 'OPEN_MATTER_OF_A_TOPIC', 'RESTS_ON_UNCERTAIN_HEARING', 'OPEN_MATTER_DUPLICATE', 'OPEN_MATTER_DUPLICATE', 'OPEN_MATTER_MALFORMED']);
  });

  it('a unit reattributed to a topic in the same answer is not an open matter; a reconciliation carries none', () => {
    const moved = validateConsolidation(proposal({ reattributions: [{ unit: 'U1', to: 'T2', evidence: [{ unit: 'U1', owner: 'STATED' }] }], openMatters: [matter('ورشة.', 'U1')] }), OPEN_REQUEST);
    expect(valid(moved).openMatters).toEqual([]);
    expect(codes(moved)).toEqual(['OPEN_MATTER_OF_A_TOPIC']);
    const reconciled = validateConsolidation(proposal({ verdict: 'DURABLE_STANDS', openMatters: [matter('ورشة.', 'U1')] }), { ...OPEN_REQUEST, scopeKind: 'RECONCILIATION' });
    expect(valid(reconciled).openMatters).toEqual([]);
  });

  describe('a reconciliation of a live reading named without a topic (0287, Modified Option B)', () => {
    const LABEL_ONLY: ConsolidationRequest = { ...OPEN_REQUEST, scopeKind: 'RECONCILIATION', live: { label: 'ورشة النجارة', kind: 'PLAN', confidence: 'HIGH', topicRef: null } };
    const founded = (gist: string, ...refs: string[]) => ({ ...matter(gist, ...refs), establish: true, name: 'ورشة النجارة' });

    it('LIVE_ADOPTED may rest on a topic it establishes alone: the establishment is the change that survived', () => {
      const result = valid(validateConsolidation(proposal({ verdict: 'LIVE_ADOPTED', openMatters: [founded('بيفكر يفتح ورشة نجارة.', 'U1')] }), LABEL_ONLY));
      expect(result).toMatchObject({ verdict: 'LIVE_ADOPTED', revisions: [], rejections: [] });
      expect(result.openMatters).toEqual([{ gist: 'بيفكر يفتح ورشة نجارة.', evidenceRefs: [{ cuId: 'cu-1', speaker: 'USER', owner: 'STATED', sessionId: SESSION }], establish: { name: 'ورشة النجارة' } }]);
    });

    it('a unit of a known topic founds the new one only when the same answer detaches it first', () => {
      const detach = { unit: 'U3', to: 'NONE', evidence: [{ unit: 'U3', owner: 'STATED' }] };
      const result = valid(validateConsolidation(proposal({ verdict: 'BOTH_REFINED', reattributions: [detach], openMatters: [founded('مديره أجّل الميعاد.', 'U3')] }), LABEL_ONLY));
      expect(result.verdict).toBe('BOTH_REFINED');
      expect(result.revisions).toMatchObject([{ kind: 'REATTRIBUTION', cuId: 'cu-3', fromThreadId: T_WORK, threadId: null }]);
      expect(result.openMatters).toHaveLength(1);
      const undetached = validateConsolidation(proposal({ verdict: 'LIVE_ADOPTED', openMatters: [founded('مديره أجّل الميعاد.', 'U3')] }), LABEL_ONLY);
      expect(valid(undetached)).toMatchObject({ verdict: 'STILL_OPEN', openMatters: [] });
      expect(codes(undetached)).toEqual(['OPEN_MATTER_OF_A_TOPIC', 'VERDICT_WITHOUT_REVISIONS']);
    });

    it('records no open matter, no unnamed topic, and nothing under a verdict that changes nothing', () => {
      const kept = validateConsolidation(proposal({ verdict: 'LIVE_ADOPTED', openMatters: [matter('ورشة.', 'U1'), { ...founded('ورشة.', 'U1'), name: '' }] }), LABEL_ONLY);
      expect(valid(kept)).toMatchObject({ verdict: 'STILL_OPEN', openMatters: [] });
      expect(codes(kept)).toEqual(['OPEN_MATTER_NOT_ESTABLISHED', 'NAME_UNUSABLE', 'VERDICT_WITHOUT_REVISIONS']);
      for (const verdict of ['DURABLE_STANDS', 'STILL_OPEN'] as const) {
        expect(valid(validateConsolidation(proposal({ verdict, openMatters: [founded('ورشة.', 'U1')] }), LABEL_ONLY))).toMatchObject({ verdict, openMatters: [], revisions: [] });
      }
    });
  });
});
