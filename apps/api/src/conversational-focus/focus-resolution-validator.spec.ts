import type { ConversationalFocusEvaluationInput, PriorContext } from './conversational-focus.types';
import type { FocusResolutionProposal } from './focus-resolution-provider.types';
import { validateFocusResolutionProposal } from './focus-resolution-validator';

// Opaque server-supplied identities. Two handles share the lexical name أحمد
// (CU-11): only prior grounding tells them apart.
const H_MANAGER = 'h-manager';
const H_AHMED_TEAM = 'h-ahmed-team';
const H_AHMED_COUSIN = 'h-ahmed-cousin';
const H_KHALED = 'h-khaled';
const F_MANAGER = 'f-manager';
const F_AHMED = 'f-ahmed';

const HISTORY: PriorContext = {
  priorCus: [
    { cuId: 'cu-h1', sourceTurnId: 'turn-0', sourceRole: 'USER', committedText: 'المدير بقى بيتعامل معايا بشكل غريب من أول الشهر.', ordinalWithinTurn: 1, functions: ['INFORM_REPORT'], sequencePosition: 'INITIATING', targetCuId: null },
    { cuId: 'cu-h2', sourceTurnId: 'turn-0', sourceRole: 'USER', committedText: 'وأحمد اللي في الفريق قالّي إن الموضوع ده عادي.', ordinalWithinTurn: 2, functions: ['INFORM_REPORT'], sequencePosition: 'FOLLOW_UP', targetCuId: 'cu-h1' },
    { cuId: 'cu-h3', sourceTurnId: 'turn-1', sourceRole: 'ASSISTANT', committedText: 'تقصد إن المدير اتغير معاك فجأة؟', ordinalWithinTurn: 1, functions: ['ASK'], sequencePosition: 'RESPONSIVE', targetCuId: 'cu-h1' },
    { cuId: 'cu-h4', sourceTurnId: 'turn-2', sourceRole: 'USER', committedText: 'خالد كمان لاحظ نفس الحاجة.', ordinalWithinTurn: 1, functions: null, sequencePosition: null, targetCuId: null },
    { cuId: 'cu-h5', sourceTurnId: 'turn-2', sourceRole: 'USER', committedText: 'أحمد ابن عمي زارنا الخميس.', ordinalWithinTurn: 2, functions: null, sequencePosition: null, targetCuId: null },
  ],
  referenceHandles: [
    { handleId: H_MANAGER, grounding: [{ cuId: 'cu-h1', exactSurface: 'المدير' }] },
    { handleId: H_AHMED_TEAM, grounding: [{ cuId: 'cu-h2', exactSurface: 'أحمد' }] },
    { handleId: H_KHALED, grounding: [{ cuId: 'cu-h4', exactSurface: 'خالد' }] },
    { handleId: H_AHMED_COUSIN, grounding: [{ cuId: 'cu-h5', exactSurface: 'أحمد' }] },
  ],
  // Ahmed exists here as a Mention/reference handle ONLY: no focus candidate
  // represents him yet (THR-01), so a direct Ahmed CU may START a focus.
  focusCandidates: [
    { focusCandidateId: F_MANAGER, groundingHandleIds: [H_MANAGER], priorGroundingCuIds: ['cu-h1', 'cu-h3'] },
  ],
  currentFocusCandidateId: F_MANAGER,
};
/** The same history once an Ahmed focus candidate already represents H_AHMED_TEAM. */
const AHMED_FOCUSED: PriorContext = {
  ...HISTORY,
  focusCandidates: [...HISTORY.focusCandidates, { focusCandidateId: F_AHMED, groundingHandleIds: [H_AHMED_TEAM], priorGroundingCuIds: ['cu-h2'] }],
};

const input = (committedText: string, priorContext: PriorContext = HISTORY): ConversationalFocusEvaluationInput => ({
  sessionId: 'session-1',
  currentCu: { cuId: 'cu-current', sourceTurnId: 'turn-3', sourceRole: 'USER', committedText, ordinalWithinTurn: 1 },
  priorContext,
});

const BASE: FocusResolutionProposal = {
  functions: ['INFORM_REPORT'],
  sequencePosition: 'UNMARKED',
  targetCuId: null,
  references: [],
  claimAttributions: [],
  attention: { kind: 'NO_INDEPENDENT_FOCUS', existingFocusCandidateId: null, groundingAnchor: null, reason: 'INCIDENTAL_OR_SUBORDINATE' },
};
const proposal = (overrides: Partial<FocusResolutionProposal>): FocusResolutionProposal => ({ ...BASE, ...overrides });
const resolvedTo = (text: string, handleId: string, occurrence = 1) => ({
  anchor: { text, occurrence },
  state: 'RESOLVED' as const,
  resolvedHandleId: handleId,
  candidateHandleIds: [],
  newReference: false,
});
const newRef = (text: string, occurrence = 1) => ({
  anchor: { text, occurrence },
  state: 'RESOLVED' as const,
  resolvedHandleId: null,
  candidateHandleIds: [],
  newReference: true,
});
const ambiguous = (text: string, candidates: string[], occurrence = 1) => ({
  anchor: { text, occurrence },
  state: 'AMBIGUOUS' as const,
  resolvedHandleId: null,
  candidateHandleIds: candidates,
  newReference: false,
});
const unresolved = (text: string, occurrence = 1) => ({
  anchor: { text, occurrence },
  state: 'UNRESOLVED' as const,
  resolvedHandleId: null,
  candidateHandleIds: [],
  newReference: false,
});
const attend = (id: string, reason: FocusResolutionProposal['attention']['reason'] = 'SUBSTANTIVE_ELABORATION') => ({
  kind: 'ATTEND_EXISTING_FOCUS' as const,
  existingFocusCandidateId: id,
  groundingAnchor: null,
  reason,
});
const startNew = (text: string, reason: FocusResolutionProposal['attention']['reason'] = 'DIRECT_SUBJECT', occurrence = 1) => ({
  kind: 'START_NEW_FOCUS' as const,
  existingFocusCandidateId: null,
  groundingAnchor: { text, occurrence },
  reason,
});


// INTEL-RECOVERY-01 re-anchoring. This file used to assert that one element-level slip REJECTS the whole unit, and that
// the model's judgement of attention was refused unless a reference it marked RESOLVED grounded it. Those rules were
// reviewed and withdrawn (QRE-01 P1, INTEL-LIVE-01 H-3): every such case below now asserts what QANDEEL KEEPS (the
// interpretation, repaired) and the content-free repair code it records. The invariants that protect integrity are still
// asserted as invariants - an invented id never reaches the result, an anchor is always an exact excerpt, a known identity
// is never minted twice, and uncertainty is stated as uncertainty.
const normalised = (text: string, p: FocusResolutionProposal, ctx: PriorContext = HISTORY) => {
  const result = validateFocusResolutionProposal(p, input(text, ctx));
  if (result.outcome !== 'VALID') throw new Error(`expected VALID, got ${result.reason}@${result.index}`);
  return result;
};
const valid = (text: string, p: FocusResolutionProposal, ctx: PriorContext = HISTORY) => normalised(text, p, ctx).resolution;
const repairs = (text: string, p: FocusResolutionProposal, ctx: PriorContext = HISTORY) => normalised(text, p, ctx).repairs;
const UNCERTAIN_ATTENTION = { kind: 'NO_INDEPENDENT_FOCUS', existingFocusCandidateId: null, grounding: null, reason: 'UNRESOLVED_ATTENTION' };

describe('conversational functions and sequence position (fixtures 12-15, 17)', () => {
  it('12. one CU carries INFORM_REPORT + FOCUS_SHIFT without duplicating source', () => {
    const text = 'بس الحقيقة اللي شاغلني دلوقتي أحمد مش المدير.';
    const result = normalised(text, proposal({
      functions: ['INFORM_REPORT', 'FOCUS_SHIFT'],
      references: [resolvedTo('أحمد', H_AHMED_TEAM), resolvedTo('المدير', H_MANAGER)],
      attention: startNew('أحمد', 'EXPLICIT_FOCUS_SHIFT'),
    }));
    expect(result.resolution.functions).toEqual(['INFORM_REPORT', 'FOCUS_SHIFT']);
    expect(result.resolution.references).toHaveLength(2);
    expect(result.repairs).toEqual([]);
  });

  it('13. CLARIFY + DISAGREE_CHALLENGE is one list; a duplicated function is kept once', () => {
    const text = 'لا، أنا مش قصدي إنه بيتجنبني، قصدي إنه اتغير.';
    const ok = valid(text, proposal({ functions: ['CLARIFY', 'DISAGREE_CHALLENGE'], sequencePosition: 'RESPONSIVE', targetCuId: 'cu-h3', attention: attend(F_MANAGER, 'LOCAL_CLARIFICATION_OR_CORRECTION') }));
    expect(ok.functions).toEqual(['CLARIFY', 'DISAGREE_CHALLENGE']);
    expect(ok.targetCuId).toBe('cu-h3');
    const dup = normalised(text, proposal({ functions: ['CLARIFY', 'CLARIFY'] }));
    expect(dup.resolution.functions).toEqual(['CLARIFY']);
    expect(dup.repairs).toEqual(['FUNCTION_DROPPED']);
  });

  it('14. FUNCTION_UNRESOLVED is legitimate, and stands alone', () => {
    expect(valid('همم.', proposal({ functions: ['FUNCTION_UNRESOLVED'] })).functions).toEqual(['FUNCTION_UNRESOLVED']);
    // Beside a real function it adds nothing: the real function is kept.
    expect(valid('همم.', proposal({ functions: ['FUNCTION_UNRESOLVED', 'ACKNOWLEDGE'] })).functions).toEqual(['ACKNOWLEDGE']);
  });

  it('15. a function outside the frozen vocabulary is dropped; nothing usable left means FUNCTION_UNRESOLVED', () => {
    const invented = normalised('أهلاً.', proposal({ functions: ['GREET' as never, 'ACKNOWLEDGE'] }));
    expect(invented.resolution.functions).toEqual(['ACKNOWLEDGE']);
    expect(invented.repairs).toEqual(['FUNCTION_DROPPED']);
    expect(valid('أهلاً.', proposal({ functions: ['inform_report' as never] })).functions).toEqual(['FUNCTION_UNRESOLVED']);
    expect(repairs('أهلاً.', proposal({ functions: [] }))).toEqual(['FUNCTIONS_UNRESOLVED']);
    const position = normalised('أهلاً.', proposal({ sequencePosition: 'OPENING' as never }));
    expect(position.resolution.sequencePosition).toBe('UNMARKED');
    expect(position.repairs).toEqual(['SEQUENCE_POSITION_DEFAULTED']);
  });

  it('17. a target CU must be a prior, allowlisted CU - never the current CU, a future CU or an unknown CU', () => {
    const text = 'أيوه، من أول الشهر.';
    expect(valid(text, proposal({ sequencePosition: 'RESPONSIVE', targetCuId: 'cu-h3', attention: attend(F_MANAGER, 'LOCAL_CLARIFICATION_OR_CORRECTION') })).targetCuId).toBe('cu-h3');
    for (const target of ['cu-current', 'cu-future', 'other-session-cu']) {
      const result = normalised(text, proposal({ sequencePosition: 'RESPONSIVE', targetCuId: target }));
      expect(result.resolution.targetCuId).toBeNull();
      expect(result.repairs).toEqual(['TARGET_DROPPED']);
    }
    // An initiating contribution binds to no target.
    expect(valid(text, proposal({ sequencePosition: 'INITIATING', targetCuId: 'cu-h3' })).targetCuId).toBeNull();
    // Local target binding is not a Thread relation: nothing Thread-shaped exists in the result.
    const resolution = valid(text, proposal({ sequencePosition: 'FOLLOW_UP', targetCuId: 'cu-h1', attention: attend(F_MANAGER, 'LOCAL_CLARIFICATION_OR_CORRECTION') }));
    expect(Object.keys(resolution).sort()).toEqual(['attention', 'claimAttributions', 'functions', 'references', 'sequencePosition', 'targetCuId']);
  });
});

describe('three-state reference resolution (fixtures 4-6, 18)', () => {
  it('a RESOLVED reference asserts exactly one identity: a prior handle or a NEW current-CU reference', () => {
    const text = 'أحمد نفسه بدأ يقلقني أكتر من المدير.';
    const ok = valid(text, proposal({ references: [resolvedTo('أحمد', H_AHMED_TEAM), newRef('يقلقني')] }));
    expect(ok.references[0]).toMatchObject({ state: 'RESOLVED', resolvedHandleId: H_AHMED_TEAM, newReference: false, span: { start: 0, end: 4 } });
    expect(ok.references[1]).toMatchObject({ state: 'RESOLVED', resolvedHandleId: null, newReference: true });
    // Both at once: the KNOWN identity wins - a known referent is never duplicated as a new one.
    const both = normalised(text, proposal({ references: [{ ...resolvedTo('أحمد', H_AHMED_TEAM), newReference: true }] }));
    expect(both.resolution.references[0]).toMatchObject({ state: 'RESOLVED', resolvedHandleId: H_AHMED_TEAM, newReference: false });
    expect(both.repairs).toEqual(['REFERENCE_CARDINALITY_REPAIRED']);
    // Neither: no identity is asserted, the mention stays UNRESOLVED.
    expect(valid(text, proposal({ references: [{ ...newRef('أحمد'), newReference: false }] })).references[0]).toMatchObject({ state: 'UNRESOLVED', resolvedHandleId: null, newReference: false });
    expect(valid(text, proposal({ references: [{ ...resolvedTo('أحمد', H_AHMED_TEAM), candidateHandleIds: [H_KHALED] }] })).references[0]).toMatchObject({ resolvedHandleId: H_AHMED_TEAM, candidateHandleIds: [] });
  });

  it('4. an AMBIGUOUS pronoun carries two distinct allowlisted candidates and no identity', () => {
    const text = 'هو بقاله أسبوع بيتجنبني.';
    const ok = valid(text, proposal({ references: [ambiguous('هو', [H_AHMED_TEAM, H_KHALED])], attention: { ...BASE.attention, reason: 'UNRESOLVED_ATTENTION' } }));
    expect(ok.references[0]).toMatchObject({ state: 'AMBIGUOUS', resolvedHandleId: null, candidateHandleIds: [H_AHMED_TEAM, H_KHALED] });
    // Fewer than two distinct candidates is not ambiguity between identities: UNRESOLVED, never a silent pick.
    expect(valid(text, proposal({ references: [ambiguous('هو', [H_AHMED_TEAM])] })).references[0]).toMatchObject({ state: 'UNRESOLVED', resolvedHandleId: null, candidateHandleIds: [] });
    expect(valid(text, proposal({ references: [ambiguous('هو', [H_AHMED_TEAM, H_AHMED_TEAM])] })).references[0].state).toBe('UNRESOLVED');
    const half = normalised(text, proposal({ references: [{ ...ambiguous('هو', [H_AHMED_TEAM, H_KHALED]), resolvedHandleId: H_AHMED_TEAM }] }));
    expect(half.resolution.references[0]).toMatchObject({ state: 'AMBIGUOUS', resolvedHandleId: null });
    expect(half.repairs).toEqual(['REFERENCE_CARDINALITY_REPAIRED']);
  });

  it('5. an UNRESOLVED pronoun asserts nothing: no handle, no candidates, no new reference', () => {
    const text = 'هي قالت إنها هتيجي.';
    const clean = { state: 'UNRESOLVED', resolvedHandleId: null, candidateHandleIds: [], newReference: false };
    expect(valid(text, proposal({ references: [unresolved('هي')] })).references[0]).toMatchObject(clean);
    expect(valid(text, proposal({ references: [{ ...unresolved('هي'), resolvedHandleId: H_KHALED }] })).references[0]).toMatchObject(clean);
    expect(valid(text, proposal({ references: [{ ...unresolved('هي'), candidateHandleIds: [H_KHALED] }] })).references[0]).toMatchObject(clean);
    expect(valid(text, proposal({ references: [{ ...unresolved('هي'), newReference: true }] })).references[0]).toMatchObject(clean);
  });

  it('6. two handles named أحمد: the name alone cannot choose, and no candidate is ever "picked"', () => {
    const text = 'أحمد اتصل بيا امبارح.';
    // The allowlist really does carry the same surface twice.
    const surfaces = HISTORY.referenceHandles.filter((h) => h.grounding[0].exactSurface === 'أحمد').map((h) => h.handleId);
    expect(surfaces).toEqual([H_AHMED_TEAM, H_AHMED_COUSIN]);
    const ok = valid(text, proposal({ references: [ambiguous('أحمد', [H_AHMED_TEAM, H_AHMED_COUSIN])] }));
    expect(ok.references[0].resolvedHandleId).toBeNull();
    expect(ok.references[0].candidateHandleIds).toEqual([H_AHMED_TEAM, H_AHMED_COUSIN]);
    // Either handle is selectable when grounded - the normaliser never prefers one.
    expect(valid(text, proposal({ references: [resolvedTo('أحمد', H_AHMED_COUSIN)] })).references[0].resolvedHandleId).toBe(H_AHMED_COUSIN);
    expect(valid(text, proposal({ references: [resolvedTo('أحمد', H_AHMED_TEAM)] })).references[0].resolvedHandleId).toBe(H_AHMED_TEAM);
  });

  it('18. a provider-invented reference id never reaches the result, wherever it appears', () => {
    const text = 'أحمد قال إنه مش جاي.';
    const invented = normalised(text, proposal({ references: [resolvedTo('أحمد', 'h-invented')] }));
    expect(invented.resolution.references[0]).toMatchObject({ state: 'UNRESOLVED', resolvedHandleId: null });
    expect(invented.repairs).toEqual(['REFERENCE_HANDLE_UNKNOWN', 'REFERENCE_CARDINALITY_REPAIRED']);
    // One allowlisted candidate left is not ambiguity: UNRESOLVED.
    expect(valid(text, proposal({ references: [ambiguous('أحمد', [H_AHMED_TEAM, 'h-invented'])] })).references[0]).toMatchObject({ state: 'UNRESOLVED', candidateHandleIds: [] });
    const claim = normalised(text, proposal({
      references: [resolvedTo('أحمد', H_AHMED_TEAM)],
      claimAttributions: [{ anchor: { text: 'إنه مش جاي', occurrence: 1 }, claimant: { kind: 'REFERENCE_HANDLE', handleId: 'h-invented', referenceIndex: null }, frame: 'REPORTED_SPEECH' }],
    }));
    expect(claim.resolution.claimAttributions).toEqual([]);
    expect(claim.repairs).toEqual(['CLAIM_DROPPED']);
    // Only the offending element is touched: the first reference is kept exactly.
    const second = valid(text, proposal({ references: [resolvedTo('أحمد', H_AHMED_TEAM), resolvedTo('جاي', 'h-invented')] }));
    expect(second.references[0].resolvedHandleId).toBe(H_AHMED_TEAM);
    expect(second.references[1].state).toBe('UNRESOLVED');
    const everyId = JSON.stringify(second);
    expect(everyId).not.toContain('h-invented');
  });

  it('20. a non-extractive anchor is dropped; a mis-counted occurrence of a unique excerpt is repaired', () => {
    const text = 'أحمد قال إنه مش جاي.';
    const paraphrase = normalised(text, proposal({ references: [resolvedTo('احمد', H_AHMED_TEAM)] }));
    expect(paraphrase.resolution.references).toEqual([]);
    expect(paraphrase.repairs).toEqual(['REFERENCE_DROPPED']);
    const counted = normalised(text, proposal({ references: [resolvedTo('أحمد', H_AHMED_TEAM, 2)] }));
    expect(counted.resolution.references[0]).toMatchObject({ anchor: { text: 'أحمد', occurrence: 1 }, span: { start: 0, end: 4 } });
    expect(counted.repairs).toEqual(['ANCHOR_OCCURRENCE_REPAIRED']);
    // A repeated excerpt with an impossible occurrence is genuinely ambiguous as a location: dropped, never guessed.
    expect(valid('أحمد قال إن أحمد جاي.', proposal({ references: [resolvedTo('أحمد', H_AHMED_TEAM, 3)] })).references).toEqual([]);
    expect(repairs(text, proposal({ references: [{ ...resolvedTo('أحمد', H_AHMED_TEAM), anchor: { text: '', occurrence: 1 } }] }))).toEqual(['REFERENCE_DROPPED']);
  });
});

describe('claim attribution (fixtures 7-9)', () => {
  const REPORTED = 'أحمد قال إنه مش جاي.';
  const QUOTED = 'أحمد قالّي: أنا مش رايح.';

  it('7. indirect reported speech attributes the claim to Ahmed, never to the conversational speaker', () => {
    const ok = valid(REPORTED, proposal({
      references: [resolvedTo('أحمد', H_AHMED_TEAM)],
      claimAttributions: [{ anchor: { text: 'إنه مش جاي', occurrence: 1 }, claimant: { kind: 'REFERENCE_HANDLE', handleId: H_AHMED_TEAM, referenceIndex: null }, frame: 'REPORTED_SPEECH' }],
    }));
    expect(ok.claimAttributions[0]).toMatchObject({ claimant: { kind: 'REFERENCE_HANDLE', handleId: H_AHMED_TEAM }, frame: 'REPORTED_SPEECH', span: { start: 9, end: 19 } });
    // The claimant may also be a reference first grounded in this very CU.
    const fresh = valid('سامي قال إنه مش جاي.', proposal({
      references: [newRef('سامي')],
      claimAttributions: [{ anchor: { text: 'إنه مش جاي', occurrence: 1 }, claimant: { kind: 'NEW_CURRENT_CU_REFERENCE', handleId: null, referenceIndex: 0 }, frame: 'REPORTED_SPEECH' }],
    }));
    expect(fresh.claimAttributions[0].claimant).toEqual({ kind: 'NEW_CURRENT_CU_REFERENCE', handleId: null, referenceIndex: 0 });
  });

  it('8. a grounded direct quotation shifts the local أنا to the quoted Ahmed', () => {
    const ok = valid(QUOTED, proposal({
      references: [resolvedTo('أحمد', H_AHMED_TEAM), resolvedTo('أنا', H_AHMED_TEAM)],
      claimAttributions: [{ anchor: { text: 'أنا مش رايح', occurrence: 1 }, claimant: { kind: 'REFERENCE_HANDLE', handleId: H_AHMED_TEAM, referenceIndex: null }, frame: 'DIRECT_QUOTATION' }],
    }));
    expect(ok.references[1]).toMatchObject({ anchor: { text: 'أنا', occurrence: 1 }, resolvedHandleId: H_AHMED_TEAM });
    expect(ok.claimAttributions[0].frame).toBe('DIRECT_QUOTATION');
  });

  it('9. an ambiguous quotation source stays UNRESOLVED, and a half-asserted claimant is dropped, never completed', () => {
    const text = 'قالّي: أنا مش رايح.';
    const ok = valid(text, proposal({
      references: [unresolved('أنا')],
      claimAttributions: [{ anchor: { text: 'أنا مش رايح', occurrence: 1 }, claimant: { kind: 'UNRESOLVED', handleId: null, referenceIndex: null }, frame: 'DIRECT_QUOTATION' }],
    }));
    expect(ok.claimAttributions[0].claimant).toEqual({ kind: 'UNRESOLVED', handleId: null, referenceIndex: null });
    const claim = (
      claimant: FocusResolutionProposal['claimAttributions'][number]['claimant'],
      references: FocusResolutionProposal['references'] = [unresolved('أنا')],
      frame: FocusResolutionProposal['claimAttributions'][number]['frame'] = 'DIRECT_QUOTATION',
      anchorText = 'أنا مش رايح',
    ) => normalised(text, proposal({ references, claimAttributions: [{ anchor: { text: anchorText, occurrence: 1 }, claimant, frame }] }));
    const dropped = (result: ReturnType<typeof claim>) => {
      expect(result.resolution.claimAttributions).toEqual([]);
      expect(result.repairs).toEqual(['CLAIM_DROPPED']);
    };
    dropped(claim({ kind: 'REFERENCE_HANDLE', handleId: null, referenceIndex: null }));
    dropped(claim({ kind: 'UNRESOLVED', handleId: H_AHMED_TEAM, referenceIndex: null }));
    dropped(claim({ kind: 'CURRENT_CONVERSATIONAL_SPEAKER', handleId: null, referenceIndex: 0 }));
    // A NEW-reference claimant must point at a RESOLVED new reference of this CU.
    dropped(claim({ kind: 'NEW_CURRENT_CU_REFERENCE', handleId: null, referenceIndex: 0 }));
    dropped(claim({ kind: 'NEW_CURRENT_CU_REFERENCE', handleId: null, referenceIndex: 7 }));
    dropped(claim({ kind: 'NEW_CURRENT_CU_REFERENCE', handleId: null, referenceIndex: 0 }, [resolvedTo('أنا', H_AHMED_TEAM)]));
    dropped(claim({ kind: 'UNRESOLVED', handleId: null, referenceIndex: null }, [], 'HEARSAY' as never));
    dropped(claim({ kind: 'UNRESOLVED', handleId: null, referenceIndex: null }, [], 'DIRECT_QUOTATION', 'أنا مش رايحة'));
  });
});

describe('independent attention (fixtures 1-4, 10, 16, 19, 28, 29)', () => {
  it('1. an incidental resolved mention carries no independent focus (THR-01)', () => {
    const ok = valid('المدير زعّق لأحمد قدام الكل.', proposal({
      references: [resolvedTo('المدير', H_MANAGER), resolvedTo('أحمد', H_AHMED_TEAM)],
      attention: attend(F_MANAGER),
    }));
    expect(ok.references[1].resolvedHandleId).toBe(H_AHMED_TEAM);
    expect(ok.attention).toEqual({ kind: 'ATTEND_EXISTING_FOCUS', existingFocusCandidateId: F_MANAGER, grounding: null, reason: 'SUBSTANTIVE_ELABORATION' });
    // NO_INDEPENDENT_FOCUS carries neither a focus id nor grounding: a stray detail is dropped.
    const stray = normalised('المدير زعّق لأحمد قدام الكل.', proposal({ attention: { ...BASE.attention, existingFocusCandidateId: F_MANAGER } }));
    expect(stray.resolution.attention).toEqual({ kind: 'NO_INDEPENDENT_FOCUS', existingFocusCandidateId: null, grounding: null, reason: 'INCIDENTAL_OR_SUBORDINATE' });
    expect(stray.repairs).toEqual(['ATTENTION_DETAIL_DROPPED']);
    expect(repairs('المدير زعّق لأحمد قدام الكل.', proposal({ attention: { ...BASE.attention, groundingAnchor: { text: 'أحمد', occurrence: 1 } } }))).toEqual(['ATTENTION_DETAIL_DROPPED']);
  });

  it('2. a direct Ahmed concern may START a new focus grounded on the RESOLVED reference', () => {
    const ok = valid('أحمد نفسه بدأ يقلقني أكتر من المدير.', proposal({
      references: [resolvedTo('أحمد', H_AHMED_TEAM), resolvedTo('المدير', H_MANAGER)],
      attention: startNew('أحمد'),
    }));
    expect(ok.attention).toEqual({ kind: 'START_NEW_FOCUS', existingFocusCandidateId: null, grounding: { anchor: { text: 'أحمد', occurrence: 1 }, span: { start: 0, end: 4 } }, reason: 'DIRECT_SUBJECT' });
  });

  it('3. continuity of a focus is the model\'s judgement: resolved pronoun, implicit continuation, or an ambiguous surface', () => {
    const text = 'هو بقاله أسبوع بيتجنبني.';
    const ctx: PriorContext = { ...AHMED_FOCUSED, currentFocusCandidateId: F_AHMED };
    expect(valid(text, proposal({ references: [resolvedTo('هو', H_AHMED_TEAM)], attention: attend(F_AHMED) }), ctx).attention.existingFocusCandidateId).toBe(F_AHMED);
    expect(valid(text, proposal({ references: [resolvedTo('هو', H_AHMED_TEAM)], attention: attend(F_AHMED) }), AHMED_FOCUSED).attention.existingFocusCandidateId).toBe(F_AHMED);
    // RE-ANCHORED (THR-11 as a mechanical rule withdrawn, H-3): the reference stays AMBIGUOUS - identity is not decided -
    // while the conversation may still be judged to continue a supplied focus. Both are stored as proposed.
    const amb = [ambiguous('هو', [H_AHMED_TEAM, H_KHALED])];
    const continued = normalised(text, proposal({ references: amb, attention: attend(F_AHMED) }), ctx);
    expect(continued.resolution.references[0].state).toBe('AMBIGUOUS');
    expect(continued.resolution.attention.existingFocusCandidateId).toBe(F_AHMED);
    expect(continued.repairs).toEqual([]);
    expect(valid(text, proposal({ references: [unresolved('هو')], attention: attend(F_MANAGER) })).attention.existingFocusCandidateId).toBe(F_MANAGER);
    // The truthful "cannot tell" stays available and is stored as such.
    expect(valid(text, proposal({ references: amb, attention: { ...BASE.attention, reason: 'UNRESOLVED_ATTENTION' } }), ctx).attention).toEqual(UNCERTAIN_ATTENTION);
  });

  it('10. repeated Ahmed inside Khaled\'s quotation stays incidental: frequency is not attention', () => {
    const text = 'خالد قالّي: أحمد زعلان، وأحمد مش عايز يتكلم، وأحمد هيسيب الفريق.';
    const ok = valid(text, proposal({
      references: [resolvedTo('خالد', H_KHALED), resolvedTo('أحمد', H_AHMED_TEAM, 1), resolvedTo('أحمد', H_AHMED_TEAM, 2), resolvedTo('أحمد', H_AHMED_TEAM, 3)],
      claimAttributions: [{ anchor: { text: 'أحمد زعلان، وأحمد مش عايز يتكلم، وأحمد هيسيب الفريق', occurrence: 1 }, claimant: { kind: 'REFERENCE_HANDLE', handleId: H_KHALED, referenceIndex: null }, frame: 'DIRECT_QUOTATION' }],
    }));
    expect(ok.references.filter((r) => r.resolvedHandleId === H_AHMED_TEAM)).toHaveLength(3);
    expect(ok.attention.kind).toBe('NO_INDEPENDENT_FOCUS');
    const starts = ok.references.slice(1).map((r) => r.span.start);
    expect([...starts].sort((a, b) => a - b)).toEqual(starts);
    expect(new Set(starts).size).toBe(3);
  });

  it('16. a local temporal clarification stays anchored to the current focus and starts no Time focus', () => {
    const ctx: PriorContext = {
      ...HISTORY,
      priorCus: [...HISTORY.priorCus, { cuId: 'cu-h6', sourceTurnId: 'turn-2b', sourceRole: 'ASSISTANT', committedText: 'ده حصل إمتى؟', ordinalWithinTurn: 1, functions: ['ASK'], sequencePosition: 'RESPONSIVE', targetCuId: 'cu-h4' }],
    };
    const ok = valid('الثلاث اللي فات.', proposal({
      functions: ['CLARIFY'],
      sequencePosition: 'RESPONSIVE',
      targetCuId: 'cu-h6',
      references: [newRef('الثلاث اللي فات')],
      attention: attend(F_MANAGER, 'LOCAL_CLARIFICATION_OR_CORRECTION'),
    }), ctx);
    expect(ok.attention.existingFocusCandidateId).toBe(F_MANAGER);
    // A RESOLVED new reference is not promoted to a focus by the normaliser: attention is exactly what was proposed (THR-01).
    expect(ok.attention.kind).toBe('ATTEND_EXISTING_FOCUS');
    expect(valid('الثلاث اللي فات.', proposal({ references: [newRef('الثلاث اللي فات')] }), ctx).attention.kind).toBe('NO_INDEPENDENT_FOCUS');
  });

  it('19. a provider-invented focus id never reaches the result; START_NEW_FOCUS authors no id', () => {
    const text = 'أحمد نفسه بدأ يقلقني أكتر من المدير.';
    const refs = [resolvedTo('أحمد', H_AHMED_TEAM)];
    const invented = normalised(text, proposal({ references: refs, attention: attend('f-invented') }));
    expect(invented.resolution.attention).toEqual(UNCERTAIN_ATTENTION);
    expect(invented.repairs).toEqual(['ATTEND_UNKNOWN_FOCUS']);
    expect(valid(text, proposal({ references: refs, attention: { ...attend(F_MANAGER), existingFocusCandidateId: null } })).attention).toEqual(UNCERTAIN_ATTENTION);
    const authored = normalised(text, proposal({ references: refs, attention: { ...startNew('أحمد'), existingFocusCandidateId: 'f-new-ahmed' } }));
    expect(authored.resolution.attention).toMatchObject({ kind: 'START_NEW_FOCUS', existingFocusCandidateId: null });
    expect(authored.repairs).toEqual(['ATTENTION_DETAIL_DROPPED']);
    // A reason from another kind is replaced by the kind's own default.
    const reason = normalised(text, proposal({ references: refs, attention: { ...startNew('أحمد'), reason: 'INCIDENTAL_OR_SUBORDINATE' } }));
    expect(reason.resolution.attention.reason).toBe('DIRECT_SUBJECT');
    expect(reason.repairs).toEqual(['ATTENTION_REASON_REPAIRED']);
    expect(valid(text, proposal({ references: refs, attention: { ...attend(F_MANAGER), reason: 'UNRESOLVED_ATTENTION' } })).attention.reason).toBe('DIRECT_SUBJECT');
  });

  it('28. relationship reframing is a NEW focus grounded on a new current-CU reference, not forced reuse of the person focus', () => {
    const text = 'علاقتي بأحمد بقت مرهقة.';
    const ok = valid(text, proposal({
      references: [resolvedTo('أحمد', H_AHMED_TEAM), newRef('علاقتي بأحمد')],
      attention: startNew('علاقتي بأحمد'),
    }));
    expect(ok.attention.kind).toBe('START_NEW_FOCUS');
    expect(ok.attention.grounding).toEqual({ anchor: { text: 'علاقتي بأحمد', occurrence: 1 }, span: { start: 0, end: 12 } });
    // The person reference inside it still resolves to the existing handle.
    expect(ok.references[0].resolvedHandleId).toBe(H_AHMED_TEAM);
  });

  it('H-3: what the unit introduces grounds its new focus even when the model did not list it as RESOLVED', () => {
    const text = 'بفكر أفتح كافيه صغير في المعادي.';
    // Not listed at all.
    const absent = normalised(text, proposal({ references: [], attention: startNew('كافيه صغير') }));
    expect(absent.resolution.references).toEqual([
      { anchor: { text: 'كافيه صغير', occurrence: 1 }, span: { start: 10, end: 20 }, state: 'RESOLVED', resolvedHandleId: null, candidateHandleIds: [], newReference: true },
    ]);
    expect(absent.resolution.attention).toMatchObject({ kind: 'START_NEW_FOCUS', grounding: { anchor: { text: 'كافيه صغير', occurrence: 1 } } });
    expect(absent.repairs).toEqual(['FOCUS_GROUNDING_PROMOTED']);
    // Listed as UNRESOLVED: the same excerpt becomes the new referent.
    const listed = normalised(text, proposal({ references: [unresolved('كافيه صغير'), unresolved('المعادي')], attention: startNew('كافيه صغير') }));
    expect(listed.resolution.references[0]).toMatchObject({ state: 'RESOLVED', newReference: true });
    expect(listed.resolution.references[1].state).toBe('UNRESOLVED');
    expect(listed.repairs).toEqual(['FOCUS_GROUNDING_PROMOTED']);
  });

  it('29. a focus is grounded only by an exact excerpt, and never by minting a known or ambiguous identity anew', () => {
    const text = 'أحمد نفسه بدأ يقلقني أكتر من المدير.';
    // No grounding at all, or an analytical label that is not in the source (THR-02): stated as uncertainty.
    expect(normalised(text, proposal({ references: [resolvedTo('أحمد', H_AHMED_TEAM)], attention: { ...startNew('أحمد'), groundingAnchor: null } })).repairs).toEqual(['FOCUS_GROUNDING_UNUSABLE']);
    const label = normalised(text, proposal({ references: [resolvedTo('أحمد', H_AHMED_TEAM)], attention: startNew('Ahmed avoidance pattern') }));
    expect(label.resolution.attention).toEqual(UNCERTAIN_ATTENTION);
    expect(label.repairs).toEqual(['FOCUS_GROUNDING_UNUSABLE']);
    // The surface of a KNOWN identity is not a new referent: no second Ahmed is minted (CU-11 / no duplication).
    expect(valid(text, proposal({ references: [], attention: startNew('أحمد') })).attention).toEqual(UNCERTAIN_ATTENTION);
    expect(valid(text, proposal({ references: [unresolved('أحمد')], attention: startNew('أحمد') })).references[0].state).toBe('UNRESOLVED');
    expect(valid('أحمد قال إن أحمد التاني هيجي.', proposal({ references: [resolvedTo('أحمد', H_AHMED_TEAM, 1)], attention: startNew('أحمد', 'DIRECT_SUBJECT', 2) })).attention).toEqual(UNCERTAIN_ATTENTION);
    // A mention the model judged AMBIGUOUS between identities grounds nothing (CU-16).
    const amb = normalised(text, proposal({ references: [ambiguous('أحمد', [H_AHMED_TEAM, H_AHMED_COUSIN])], attention: startNew('أحمد') }));
    expect(amb.resolution.references[0].state).toBe('AMBIGUOUS');
    expect(amb.resolution.attention).toEqual(UNCERTAIN_ATTENTION);
    // RE-ANCHORED: an extractive excerpt the model judged to be the subject is accepted as that subject (THR-02 no
    // longer refuses the model's judgement once the excerpt is genuinely in the source).
    const judged = normalised(text, proposal({ references: [resolvedTo('المدير', H_MANAGER)], attention: startNew('يقلقني') }));
    expect(judged.resolution.attention.kind).toBe('START_NEW_FOCUS');
    expect(judged.repairs).toEqual(['FOCUS_GROUNDING_PROMOTED']);
  });

  it('identity-free local continuation of ANY supplied focus is accepted (THR-11 rule withdrawn); an unknown focus is not', () => {
    const text = 'أيوه، بالظبط كده.';
    expect(valid(text, proposal({ functions: ['AGREE'], attention: attend(F_MANAGER, 'LOCAL_CLARIFICATION_OR_CORRECTION') })).attention.existingFocusCandidateId).toBe(F_MANAGER);
    // RE-ANCHORED: returning to a focus that is not the current one, with no resolved mention, is a legitimate return.
    expect(valid(text, proposal({ functions: ['AGREE'], attention: attend(F_AHMED) }), AHMED_FOCUSED).attention.existingFocusCandidateId).toBe(F_AHMED);
    expect(valid(text, proposal({ functions: ['AGREE'], attention: attend(F_MANAGER) }), { ...HISTORY, currentFocusCandidateId: null }).attention.existingFocusCandidateId).toBe(F_MANAGER);
    // F_AHMED does not exist in HISTORY: never invented.
    expect(valid(text, proposal({ functions: ['AGREE'], attention: attend(F_AHMED) })).attention).toEqual(UNCERTAIN_ATTENTION);
  });

  it('FIX-T03B1A-02: an identity already represented by a focus candidate is attended, never minted twice', () => {
    const text = 'أحمد نفسه بدأ يقلقني أكتر من المدير.';
    const refs = [resolvedTo('أحمد', H_AHMED_TEAM), resolvedTo('المدير', H_MANAGER)];
    // 1. H_AHMED_TEAM + F_AHMED + direct Ahmed CU + START_NEW_FOCUS -> the existing focus is attended (was: rejected).
    const converted = normalised(text, proposal({ references: refs, attention: startNew('أحمد') }), AHMED_FOCUSED);
    expect(converted.resolution.attention).toEqual({ kind: 'ATTEND_EXISTING_FOCUS', existingFocusCandidateId: F_AHMED, grounding: null, reason: 'DIRECT_SUBJECT' });
    expect(converted.repairs).toEqual(['START_CONVERTED_TO_ATTEND']);
    const shift = valid(text, proposal({ references: refs, attention: startNew('أحمد', 'EXPLICIT_FOCUS_SHIFT') }), { ...AHMED_FOCUSED, currentFocusCandidateId: null });
    expect(shift.attention).toEqual({ kind: 'ATTEND_EXISTING_FOCUS', existingFocusCandidateId: F_AHMED, grounding: null, reason: 'EXPLICIT_FOCUS_SHIFT' });
    // 2. The same CU attending F_AHMED -> accept.
    expect(valid(text, proposal({ references: refs, attention: attend(F_AHMED, 'DIRECT_SUBJECT') }), AHMED_FOCUSED).attention.existingFocusCandidateId).toBe(F_AHMED);
    // 3. H_AHMED_TEAM exists only as a Mention (no focus candidate) -> START_NEW_FOCUS accepts.
    expect(valid(text, proposal({ references: refs, attention: startNew('أحمد') })).attention.kind).toBe('START_NEW_FOCUS');
    // The manager, already represented by F_MANAGER, is attended, not re-minted.
    expect(valid(text, proposal({ references: refs, attention: startNew('المدير') })).attention.existingFocusCandidateId).toBe(F_MANAGER);
    // 4. A NEW current-CU reference (the relationship) is independently addressable and may still start its own focus.
    const reframed = valid('علاقتي بأحمد بقت مرهقة.', proposal({
      references: [resolvedTo('أحمد', H_AHMED_TEAM), newRef('علاقتي بأحمد')],
      attention: startNew('علاقتي بأحمد'),
    }), AHMED_FOCUSED);
    expect(reframed.attention.kind).toBe('START_NEW_FOCUS');
    // Not every reference handle is a focus: the rule looks at focus grounding, not at handle existence.
    expect(valid('خالد كمان بقى يقلقني.', proposal({ references: [resolvedTo('خالد', H_KHALED)], attention: startNew('خالد') }), AHMED_FOCUSED).attention.kind).toBe('START_NEW_FOCUS');
  });

  it('FIX-T03B1A-03: an omitted subject is anchored by the exact surface that carries it (CU-12)', () => {
    // Egyptian Arabic drops the subject: the inflected verb بيتجنبني carries the recoverable third-person reference.
    const text = 'بيتجنبني من ساعة الاجتماع.';
    const ok = valid(text, proposal({ references: [resolvedTo('بيتجنبني', H_AHMED_TEAM)], attention: attend(F_AHMED) }), AHMED_FOCUSED);
    expect(ok.references[0]).toMatchObject({ anchor: { text: 'بيتجنبني', occurrence: 1 }, span: { start: 0, end: 8 }, resolvedHandleId: H_AHMED_TEAM });
    for (const reference of ok.references) expect(text.includes(reference.anchor.text)).toBe(true);
    // A synthesized subject (هو / أحمد) is not in the committed CU: it has no location, so it is not stored.
    for (const synthesized of ['هو', 'أحمد', 'هو بيتجنبني']) {
      const result = normalised(text, proposal({ references: [resolvedTo(synthesized, H_AHMED_TEAM)] }), AHMED_FOCUSED);
      expect(result.resolution.references).toEqual([]);
      expect(result.repairs).toEqual(['REFERENCE_DROPPED']);
    }
    expect(valid(text, proposal({ references: [ambiguous('بيتجنبني', [H_AHMED_TEAM, H_KHALED])], attention: { ...BASE.attention, reason: 'UNRESOLVED_ATTENTION' } }), AHMED_FOCUSED).attention.kind).toBe('NO_INDEPENDENT_FOCUS');
  });

  it('the proposal shape itself is checked, not trusted; only a non-proposal envelope is rejected', () => {
    for (const envelope of [null, 'text', [], { functions: ['ASK'] }, { ...BASE, attention: null }]) {
      const result = validateFocusResolutionProposal(envelope as never, input('أهلاً.'));
      expect(result).toEqual({ outcome: 'REJECTED', reason: 'INVALID_PROVIDER_PAYLOAD', index: -1 });
    }
    expect(valid('أهلاً.', proposal({ references: 'none' as never })).references).toEqual([]);
    expect(repairs('أهلاً.', proposal({ references: [null as never] }))).toEqual(['REFERENCE_DROPPED']);
    expect(valid('أهلاً.', proposal({ attention: { ...BASE.attention, kind: 'MAYBE_FOCUS' as never } })).attention).toEqual(UNCERTAIN_ATTENTION);
    expect(valid('أهلاً.', proposal({ attention: { ...BASE.attention, reason: 'SCORE_0_9' as never } })).attention).toEqual(UNCERTAIN_ATTENTION);
    expect(repairs('أهلاً.', proposal({ targetCuId: 42 as never }))).toEqual(['TARGET_DROPPED']);
    // Unknown extra keys are ignored, never copied into the result.
    const extra = valid('أهلاً.', { ...BASE, score: 0.9, threadId: 't-1' } as never);
    expect(Object.keys(extra).sort()).toEqual(['attention', 'claimAttributions', 'functions', 'references', 'sequencePosition', 'targetCuId']);
  });
});

describe('INTEL-RECOVERY-01 final decisions (D1): relation discoveries and corrections between known topics', () => {
  const text = 'المدير ده أصلاً جزء من موضوع أحمد.';
  const relation = (focusCandidateId: string, relatedFocusCandidateId: string, kind: string) => ({ focusCandidateId, relatedFocusCandidateId, relation: kind });

  it('absent or empty is the ordinary answer: nothing is added and nothing is repaired', () => {
    expect(normalised(text, BASE, AHMED_FOCUSED).resolution.topicRelations).toBeUndefined();
    expect(normalised(text, proposal({ topicRelations: [] }), AHMED_FOCUSED).repairs).toEqual([]);
    expect(normalised(text, proposal({ topicRelations: [] }), AHMED_FOCUSED).resolution.topicRelations).toBeUndefined();
  });

  it('a discovery, a correction or a withdrawal between two supplied focus candidates is kept as the model said it', () => {
    for (const kind of ['PART_OF', 'CONTAINS', 'RELATED', 'NOT_RELATED']) {
      const result = normalised(text, proposal({ topicRelations: [relation(F_MANAGER, F_AHMED, kind)] as never }), AHMED_FOCUSED);
      expect(result.resolution.topicRelations).toEqual([relation(F_MANAGER, F_AHMED, kind)]);
      expect(result.repairs).toEqual([]);
    }
  });

  it('only identity and vocabulary are mechanical: an unknown topic, a self-pair, an unknown kind or a second statement about a pair is dropped', () => {
    const result = normalised(text, proposal({
      topicRelations: [
        relation(F_MANAGER, F_AHMED, 'PART_OF'),
        relation(F_AHMED, F_MANAGER, 'RELATED'), // the same pair from the other side: the first statement stands
        relation(F_MANAGER, 'f-invented', 'RELATED'),
        relation(F_MANAGER, F_MANAGER, 'RELATED'),
        relation(F_AHMED, F_MANAGER, 'SIMILAR'),
        'not a relation',
      ] as never,
    }), AHMED_FOCUSED);
    expect(result.resolution.topicRelations).toEqual([relation(F_MANAGER, F_AHMED, 'PART_OF')]);
    expect(result.repairs).toEqual(Array(5).fill('TOPIC_RELATION_DROPPED'));
    // Not an array at all: dropped, and the rest of the interpretation stands.
    const malformed = normalised(text, proposal({ topicRelations: 'PART_OF' as never }), AHMED_FOCUSED);
    expect([malformed.resolution.topicRelations, malformed.repairs]).toEqual([undefined, ['TOPIC_RELATION_DROPPED']]);
  });
});
