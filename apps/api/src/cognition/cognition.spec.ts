import { createHash } from 'node:crypto';
import { BadRequestException, ServiceUnavailableException } from '@nestjs/common';
import { CognitionGateService, assertContentFree } from './cognition-gate.service';
import { CognitiveProviderNotCoveredError } from '../model-router/cognitive-provider-binding';
import { CognitiveConsentService } from './cognitive-consent.service';
import type { SensitiveInferenceReevaluationService } from './sensitive-inference-reevaluation.service';
import { personCachePurge } from './person-cache-purge';
import {
  CognitionKnowledgeDiscardedError, cognitionDiscardNoted, isCognitionDiscardIdentity, noteCognitionDiscardIdentity, noteCognitionDiscardOfResponse,
  runInCognitionDiscardScope,
} from './cognition-discard';
import { postResponseDatabaseFailureOf } from '../post-response-intelligence/post-response-database-error';

const U = '11111111-1111-4111-8111-111111111111';
const C = '22222222-2222-4222-8222-222222222222';
const NOTHING_OLDER = { reevaluatePerson: async () => ({ examined: { READING: 0, THREAD_NAME: 0 }, excluded: { READING: 0, THREAD_NAME: 0 } }) } as unknown as SensitiveInferenceReevaluationService;
const api = (impl: (name: string, body: Record<string, unknown>) => unknown) => ({ rpc: jest.fn(async (name: string, body: Record<string, unknown>) => impl(name, body)) });

describe('INTEL-SEMANTIC-REVIEW-01 cognition gate', () => {
  it('begin: permitted with the epoch the committing transaction must still find', async () => {
    const gate = new CognitionGateService(api(() => [{ permitted: true, consent_state: 'GRANTED_CURRENT', epoch: '7' }]) as never);
    await expect(gate.begin(U)).resolves.toEqual({ permitted: true, consentState: 'GRANTED_CURRENT', epoch: 7 });
  });

  it('begin: FAIL-CLOSED when the database cannot answer or answers something unknown', async () => {
    for (const impl of [() => { throw new Error('down'); }, () => [], () => [{ permitted: true, consent_state: 'SOMETHING', epoch: 1 }], () => [{ permitted: true, consent_state: 'GRANTED_CURRENT', epoch: 0 }]]) {
      const gate = new CognitionGateService(api(impl) as never);
      await expect(gate.begin(U)).resolves.toEqual({ permitted: false, consentState: 'UNAVAILABLE', epoch: null });
    }
  });

  it('usable: only what the database still allows, in the caller\'s order, without duplicates; nothing when it cannot answer', async () => {
    const a = '33333333-3333-4333-8333-333333333333'; const b = '44444444-4444-4444-8444-444444444444';
    const rpc = api((_n, body) => (body.p_subject_ids as string[]).filter((id) => id !== a).map((subject_id) => ({ subject_id })));
    const gate = new CognitionGateService(rpc as never);
    await expect(gate.usable(U, 'MEMORY', [b, a, b, 'not-a-uuid'])).resolves.toEqual([b]);
    expect(rpc.rpc).toHaveBeenCalledWith('server_cognition_read_filter_v1', { p_user_id: U, p_subject_kind: 'MEMORY', p_subject_ids: [b, a] });
    await expect(new CognitionGateService(api(() => { throw new Error('down'); }) as never).usable(U, 'MEMORY', [b])).resolves.toEqual([]);
  });

  it('unsuppressed (0236): the owner\'s own view - only the marks hide, consent does not; same order, de-duplication and fail-closed', async () => {
    const a = '33333333-3333-4333-8333-333333333333'; const b = '44444444-4444-4444-8444-444444444444';
    const rpc = api((_n, body) => (body.p_subject_ids as string[]).filter((id) => id !== a).map((subject_id) => ({ subject_id })));
    await expect(new CognitionGateService(rpc as never).unsuppressed(U, 'THREAD', [b, a, b, 'x'])).resolves.toEqual([b]);
    expect(rpc.rpc).toHaveBeenCalledWith('server_cognition_suppression_filter_v1', { p_user_id: U, p_subject_kind: 'THREAD', p_subject_ids: [b, a] });
    await expect(new CognitionGateService(api(() => { throw new Error('down'); }) as never).unsuppressed(U, 'THREAD', [b])).resolves.toEqual([]);
    const untouched = api(() => []);
    await expect(new CognitionGateService(untouched as never).unsuppressed(U, 'THREAD', [])).resolves.toEqual([]);
    expect(untouched.rpc).not.toHaveBeenCalled();
  });


  it('evidence (0236): the database outcome for the de-duplicated ids; anything unknown, malformed or failing is UNAVAILABLE', async () => {
    const t = '55555555-5555-4555-8555-555555555555';
    for (const outcome of ['PROCEED', 'DISCARD_NOT_PERMITTED', 'DISCARD_CONSENT_CHANGED', 'DISCARD_SUPPRESSED']) {
      const rpc = api(() => outcome);
      await expect(new CognitionGateService(rpc as never).evidence(U, [t, t])).resolves.toBe(outcome);
      expect(rpc.rpc).toHaveBeenCalledWith('server_cognition_evidence_v1', { p_user_id: U, p_evidence_ids: [t] });
    }
    await expect(new CognitionGateService(api(() => 'SOMETHING') as never).evidence(U, [t])).resolves.toBe('UNAVAILABLE');
    await expect(new CognitionGateService(api(() => { throw new Error('down'); }) as never).evidence(U, [t])).resolves.toBe('UNAVAILABLE');
    const untouched = api(() => 'PROCEED');
    for (const ids of [[], ['not-a-uuid'], Array.from({ length: 17 }, (_, i) => `55555555-5555-4555-8555-${String(i).padStart(12, '0')}`)]) {
      await expect(new CognitionGateService(untouched as never).evidence(U, ids)).resolves.toBe('UNAVAILABLE');
    }
    expect(untouched.rpc).not.toHaveBeenCalled();
  });

  it('legacyWriterStops (0258): the stopped present writers as the database answers; LEGACY is none; unanswerable or malformed stops all', async () => {
    const all = ['INTERPRETATION', 'RECONCILIATION', 'CONSOLIDATION', 'READING_FORMATION'];
    const rpc = api(() => [{ responsibility: 'CONSOLIDATION' }]);
    expect([...await new CognitionGateService(rpc as never).legacyWriterStops(U)]).toEqual(['CONSOLIDATION']);
    expect(rpc.rpc).toHaveBeenCalledWith('server_legacy_writer_stops_v1', { p_user_id: U });
    expect([...await new CognitionGateService(api(() => []) as never).legacyWriterStops(U)]).toEqual([]);
    for (const answer of [() => { throw new Error('down'); }, () => null, () => [{ responsibility: 'free text' }], () => [{}]]) {
      expect([...await new CognitionGateService(api(answer) as never).legacyWriterStops(U)].sort()).toEqual([...all].sort());
    }
    const untouched = api(() => []);
    expect([...await new CognitionGateService(untouched as never).legacyWriterStops('not-a-uuid')].sort()).toEqual([...all].sort());
    expect(untouched.rpc).not.toHaveBeenCalled();
  });

  it('mode: LEGACY by default as the database answers; an unreadable mode is HELD', async () => {
    await expect(new CognitionGateService(api(() => [{ mode: 'LEGACY' }]) as never).mode(U, 'INTERPRETATION')).resolves.toBe('LEGACY');
    await expect(new CognitionGateService(api(() => { throw new Error('down'); }) as never).mode(U, 'INTERPRETATION')).resolves.toBe('HELD');
    await expect(new CognitionGateService(api(() => [{ mode: 'X' }]) as never).mode(U, 'INTERPRETATION')).resolves.toBe('HELD');
  });

  it('decision records are content-free: free text, a long list, a bad id or a negative cost is refused before the database', () => {
    const ok = { responsibility: 'INTERPRETATION', mode: 'SHADOW', decisionKind: 'ATTRIBUTE_UNIT', outcome: 'SHADOW_ONLY' } as const;
    expect(() => assertContentFree(ok)).not.toThrow();
    expect(() => assertContentFree({ ...ok, reasonCode: 'he said he is tired' })).toThrow(/reasonCode/u);
    expect(() => assertContentFree({ ...ok, decisionKind: 'x' })).toThrow(/decisionKind/u);
    expect(() => assertContentFree({ ...ok, subjectIds: ['topic: work'] })).toThrow(/subjectIds/u);
    expect(() => assertContentFree({ ...ok, promptVersion: 'v 1 with words' })).toThrow(/promptVersion/u);
    expect(() => assertContentFree({ ...ok, costMicroUsd: -1 })).toThrow(/costMicroUsd/u);
    expect(() => assertContentFree({ ...ok, subjectIds: Array.from({ length: 65 }, () => U) })).toThrow(/subjectIds/u);
  });

  it('recordFailure (0241): one FAILED_OWED through the database\'s recorder; HELD is reported by the responsibility code only', async () => {
    const item = '66666666-6666-4666-8666-666666666666';
    const rpc = api(() => [{ decision_id: C, mode: 'HELD', held: true }]);
    const gate = new CognitionGateService(rpc as never);
    const warn = jest.spyOn((gate as unknown as { logger: { warn: (m: string) => void } }).logger, 'warn').mockImplementation(() => undefined);
    await expect(gate.recordFailure(U, { responsibility: 'INTERPRETATION', mode: 'ACTIVE', decisionKind: 'EVIDENCE_ITEM', reasonCode: 'PROVIDER_TIMEOUT', subjectIds: [item] }))
      .resolves.toEqual({ decisionId: C, mode: 'HELD', held: true });
    expect(rpc.rpc).toHaveBeenCalledWith('server_record_cognitive_failure_v1', { p_user_id: U, p_record: {
      responsibility: 'INTERPRETATION', mode: 'ACTIVE', decisionKind: 'EVIDENCE_ITEM', reasonCode: 'PROVIDER_TIMEOUT', subjectIds: [item], outcome: 'FAILED_OWED' } });
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn.mock.calls[0][0]).toBe('a cognition responsibility was put in HELD after repeated failure: INTERPRETATION');
    // DEC-16 (0259): RETRIEVAL is a responsibility whose failures are recorded (no subject: a read owes nothing).
    await expect(gate.recordFailure(U, { responsibility: 'RETRIEVAL', mode: 'ACTIVE', decisionKind: 'REPLY_READING_RETRIEVAL', reasonCode: 'RETRIEVAL_UNAVAILABLE', subjectIds: [] }))
      .resolves.not.toBeNull();
    expect(warn.mock.calls[0][0]).not.toContain(U);
    // NEGATIVE CONTROL of the report: a failure that did not hold reports nothing.
    const quiet = new CognitionGateService(api(() => [{ decision_id: C, mode: 'ACTIVE', held: false }]) as never);
    const quietWarn = jest.spyOn((quiet as unknown as { logger: { warn: (m: string) => void } }).logger, 'warn').mockImplementation(() => undefined);
    await expect(quiet.recordFailure(U, { responsibility: 'INTERPRETATION', mode: 'ACTIVE', decisionKind: 'EVIDENCE_ITEM', subjectIds: [item] }))
      .resolves.toEqual({ decisionId: C, mode: 'ACTIVE', held: false });
    expect(quietWarn).not.toHaveBeenCalled();
  });

  it('recordFailure (0241): content-free before the database; never throws on a database failure or an unknown answer', async () => {
    const untouched = api(() => []);
    const gate = new CognitionGateService(untouched as never);
    await expect(gate.recordFailure(U, { responsibility: 'INTERPRETATION', mode: 'ACTIVE', decisionKind: 'EVIDENCE_ITEM', reasonCode: 'the provider said no' }))
      .rejects.toThrow(/reasonCode/u);
    await expect(gate.recordFailure(U, { responsibility: 'LEGACY_SEMANTIC' as never, mode: 'ACTIVE', decisionKind: 'EVIDENCE_ITEM' }))
      .rejects.toThrow(/responsibility/u);
    expect(untouched.rpc).not.toHaveBeenCalled();
    for (const impl of [() => { throw new Error('down'); }, () => [], () => [{ decision_id: C, mode: 'X', held: true }]]) {
      const g = new CognitionGateService(api(impl) as never);
      jest.spyOn((g as unknown as { logger: { warn: (m: string) => void } }).logger, 'warn').mockImplementation(() => undefined);
      await expect(g.recordFailure(U, { responsibility: 'INTERPRETATION', mode: 'SHADOW', decisionKind: 'EVIDENCE_ITEM' })).resolves.toBeNull();
    }
  });

  // ISR-01 ARC 1 G2 Closure (Final PO Decisions §3): a provider refusal for missing consent is classified apart from technical
  // failures - recorded with the reserved reason PROVIDER_NOT_COVERED (still owed), which 0260 keeps out of the automatic-
  // hold count (verify-migration-0260.mjs proves the count on real PostgreSQL).
  it('recordFailure (G2 §3): a consent refusal is recorded as PROVIDER_NOT_COVERED, however wrapped; a technical cause keeps its reason', async () => {
    const item = '66666666-6666-4666-8666-666666666666';
    const rpc = api(() => [{ decision_id: C, mode: 'ACTIVE', held: false }]);
    const gate = new CognitionGateService(rpc as never);
    const failure = { responsibility: 'INTERPRETATION' as const, mode: 'ACTIVE' as const, decisionKind: 'EVIDENCE_ITEM', reasonCode: 'PROVIDER_ERROR', subjectIds: [item] };
    const refusal = new CognitiveProviderNotCoveredError('DEEPSEEK', 'NOT_COVERED');
    const adapterError = Object.assign(new Error('adapter'), { name: 'HypothesisIntentExtractionProviderError', code: 'PROVIDER_NOT_COVERED' });
    const wrapped = Object.assign(new Error('semantic unavailable'), { cause: Object.assign(new Error('adapter'), { cause: refusal }) });
    for (const cause of [refusal, adapterError, wrapped]) {
      await expect(gate.recordFailure(U, failure, cause)).resolves.toEqual({ decisionId: C, mode: 'ACTIVE', held: false });
      expect(rpc.rpc).toHaveBeenLastCalledWith('server_record_cognitive_failure_v1', { p_user_id: U, p_record: { ...failure, reasonCode: 'PROVIDER_NOT_COVERED', outcome: 'FAILED_OWED' } });
    }
    // Technical causes - an unanswerable coverage read and an unattributed call included - keep the caller's reason (counted).
    for (const cause of [new Error('timeout'), new CognitiveProviderNotCoveredError('OPENAI', 'COVERAGE_UNAVAILABLE'), new CognitiveProviderNotCoveredError('OPENAI', 'UNATTRIBUTED'), undefined]) {
      await gate.recordFailure(U, failure, cause);
      expect(rpc.rpc).toHaveBeenLastCalledWith('server_record_cognitive_failure_v1', { p_user_id: U, p_record: { ...failure, outcome: 'FAILED_OWED' } });
    }
  });

  it('recordFailure (G2 §3): the reason PROVIDER_NOT_COVERED is the cause\'s alone - a caller cannot label a technical failure so', async () => {
    const untouched = api(() => []);
    await expect(new CognitionGateService(untouched as never).recordFailure(U, { responsibility: 'INTERPRETATION', mode: 'ACTIVE', decisionKind: 'EVIDENCE_ITEM',
      reasonCode: 'PROVIDER_NOT_COVERED' }, new Error('timeout'))).rejects.toThrow(/reasonCode/u);
    expect(untouched.rpc).not.toHaveBeenCalled();
  });

  it('owedWork (0241): the database\'s owed list, oldest first as answered; malformed rows dropped; nothing when it cannot answer', async () => {
    const item = '66666666-6666-4666-8666-666666666666';
    const rows = [
      { decision_id: C, decision_kind: 'EVIDENCE_ITEM', outcome: 'FAILED_OWED', subject_ids: [item], session_id: null, recorded_at: '2026-12-15T00:00:00Z' },
      { decision_id: U, decision_kind: 'EVIDENCE_ITEM', outcome: 'APPLIED', subject_ids: [item], session_id: null, recorded_at: '2026-12-15T00:00:01Z' },
      { decision_id: U, decision_kind: 'EVIDENCE_ITEM', outcome: 'HELD_OWED', subject_ids: [], session_id: null, recorded_at: '2026-12-15T00:00:02Z' },
    ];
    const rpc = api(() => rows);
    await expect(new CognitionGateService(rpc as never).owedWork(U, 'INTERPRETATION', 10)).resolves.toEqual([
      { decisionId: C, decisionKind: 'EVIDENCE_ITEM', outcome: 'FAILED_OWED', subjectIds: [item], sessionId: null, recordedAt: '2026-12-15T00:00:00Z' }]);
    expect(rpc.rpc).toHaveBeenCalledWith('server_owed_cognitive_work_v1', { p_user_id: U, p_responsibility: 'INTERPRETATION', p_limit: 10 });
    const down = new CognitionGateService(api(() => { throw new Error('down'); }) as never);
    jest.spyOn((down as unknown as { logger: { warn: (m: string) => void } }).logger, 'warn').mockImplementation(() => undefined);
    await expect(down.owedWork(U, 'INTERPRETATION')).resolves.toEqual([]);
  });
});

describe('INTEL-SEMANTIC-REVIEW-01 cognitive consent', () => {
  const EMPTY = { consent_state: 'GATE_NOT_INSTALLED', consent_version: null, current_version: null, epoch: 3, analysis_permitted: true, knowledge_usable: true,
    withdrawn_at: null, erase_due_at: null, text_ar: null, text_en: null, text_ar_sha256: null, text_en_sha256: null, deferred_version: null, ask_now: false,
    erasure_state: null, understanding_held: false };
  const AR = 'عنوان\n\nفقرة';
  const EN = 'Title\n\nParagraph';
  const digest = (t: string) => createHash('sha256').update(t, 'utf8').digest('hex');
  const INSTALLED = { ...EMPTY, consent_state: 'NOT_GRANTED', current_version: 'COGNITIVE_ANALYSIS_V1', analysis_permitted: false, knowledge_usable: false,
    text_ar: AR, text_en: EN, text_ar_sha256: digest(AR), text_en_sha256: digest(EN), ask_now: true };

  // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 Final Corrective Round (DEC-17, 2026-12-15; a declared re-anchor): the state
  // is read from 0257's view v2 (0250's view unchanged + the DEC-17 erasure state + understanding held).
  it('state (0257 view v2): the transition - no text, nobody asked; no epoch or internal ids; whether understanding is held', async () => {
    const rpc = api(() => [EMPTY]);
    const s = await new CognitiveConsentService(rpc as never, NOTHING_OLDER).state(U);
    expect(rpc.rpc).toHaveBeenCalledWith('server_cognitive_consent_view_v2', { p_user_id: U });
    expect(s).toEqual({ consentState: 'GATE_NOT_INSTALLED', grantedVersion: null, currentVersion: null, understandingActive: true, knowledgeInUse: true,
      erasureDueAt: null, erasure: null, askNow: false, hasUnderstanding: false, text: null });
    expect((await new CognitiveConsentService(api(() => [{ ...EMPTY, understanding_held: true, erasure_state: 'EXPANDED' }]) as never, NOTHING_OLDER).state(U)))
      .toEqual(expect.objectContaining({ hasUnderstanding: true, erasure: 'ERASING' }));
    expect(JSON.stringify(s)).not.toMatch(/epoch|deferred/u);
  });

  it('R3 WP4-A (0326): with no text to agree to nothing is analysed; it says so, and asks nobody', async () => {
    const s = await new CognitiveConsentService(api(() => [{ ...EMPTY, analysis_permitted: false }]) as never, NOTHING_OLDER).state(U);
    expect(s).toEqual(expect.objectContaining({ consentState: 'GATE_NOT_INSTALLED', understandingActive: false, askNow: false, text: null }));
  });

  it('state (0250 view): the installed text exactly as stored, with its digests; askNow as the database says', async () => {
    const s = await new CognitiveConsentService(api(() => [INSTALLED]) as never, NOTHING_OLDER).state(U);
    expect(s.text).toEqual({ version: 'COGNITIVE_ANALYSIS_V1', ar: AR, en: EN, arSha256: digest(AR), enSha256: digest(EN) });
    expect(s.askNow).toBe(true);
    expect(s.consentState).toBe('NOT_GRANTED');
  });

  it('state (0250 view): a text that is not exactly what its digest names is never served', async () => {
    for (const bad of [{ text_ar: `${AR} ` }, { text_en_sha256: digest('other') }, { text_ar: null }, { current_version: 'VOICE_RECORDING_V4' }]) {
      await expect(new CognitiveConsentService(api(() => [{ ...INSTALLED, ...bad }]) as never, NOTHING_OLDER).state(U)).rejects.toBeInstanceOf(ServiceUnavailableException);
    }
  });

  it('state (0250 view): the erasure of the current withdrawal in the person\'s terms', async () => {
    const at = (run: string | null) => new CognitiveConsentService(api(() => [{ ...INSTALLED, consent_state: 'WITHDRAWN', ask_now: false, erasure_state: run,
      withdrawn_at: '2026-12-15T10:00:00Z', erase_due_at: '2027-01-14T10:00:00Z' }]) as never, NOTHING_OLDER).state(U);
    expect((await at(null)).erasure).toBeNull();
    expect((await at('PENDING')).erasure).toBe('ERASING');
    expect((await at('EXPANDED')).erasure).toBe('ERASING');
    expect((await at('ERASED')).erasure).toBe('ERASED');
    expect((await at('BLOCKED')).erasure).toBe('BLOCKED');
    expect((await at(null)).erasureDueAt).toBe('2027-01-14T10:00:00Z');
  });

  it('defer (0250): the version only; DEFERRED / VERSION_NOT_CURRENT / NOT_ASKED; anything else refused or unavailable', async () => {
    const rpc = api(() => [{ outcome: 'DEFERRED' }]);
    await expect(new CognitiveConsentService(rpc as never, NOTHING_OLDER).defer(U, { version: 'COGNITIVE_ANALYSIS_V1' })).resolves.toEqual({ outcome: 'DEFERRED' });
    expect(rpc.rpc).toHaveBeenCalledWith('server_defer_cognitive_consent_v1', { p_user_id: U, p_consent_version: 'COGNITIVE_ANALYSIS_V1' });
    for (const body of [null, {}, { version: 'X' }, { version: 'COGNITIVE_ANALYSIS_V1', commandId: C }]) {
      await expect(new CognitiveConsentService(rpc as never, NOTHING_OLDER).defer(U, body)).rejects.toBeInstanceOf(BadRequestException);
    }
    await expect(new CognitiveConsentService(api(() => [{ outcome: 'NOT_ASKED' }]) as never, NOTHING_OLDER).defer(U, { version: 'COGNITIVE_ANALYSIS_V1' })).resolves.toEqual({ outcome: 'NOT_ASKED' });
    await expect(new CognitiveConsentService(api(() => [{ outcome: 'GRANTED' }]) as never, NOTHING_OLDER).defer(U, { version: 'COGNITIVE_ANALYSIS_V1' })).rejects.toBeInstanceOf(ServiceUnavailableException);
  });

  // RE-ANCHORED by INTEL-SEMANTIC-REVIEW-01 ARC 1 Final Corrective Round (DEC-17, 2026-12-15; a declared re-anchor): NOT_GRANTED
  // is no longer an answer (0257 erases a never-granted person's knowledge); the command purges the person's caches.
  it('eraseNow (0250 / 0257): one command to the database; its outcome; caches purged; a conflict is a bad request; anything unknown unavailable', async () => {
    const rpc = api(() => [{ outcome: 'ERASED', run_state: 'ERASED', withdrawn_at: '2026-12-15T10:00:00Z' }]);
    const purge = jest.spyOn(personCachePurge, 'purgePerson');
    await expect(new CognitiveConsentService(rpc as never, NOTHING_OLDER).eraseNow(U, { commandId: C })).resolves.toEqual({ outcome: 'ERASED' });
    expect(rpc.rpc).toHaveBeenCalledWith('server_erase_cognitive_understanding_now_v1', { p_user_id: U, p_command_id: C });
    expect(purge).toHaveBeenCalledWith(U);
    purge.mockRestore();
    for (const outcome of ['ERASING', 'BLOCKED']) {
      await expect(new CognitiveConsentService(api(() => [{ outcome }]) as never, NOTHING_OLDER).eraseNow(U, { commandId: C })).resolves.toEqual({ outcome });
    }
    await expect(new CognitiveConsentService(api(() => [{ outcome: 'NOT_GRANTED' }]) as never, NOTHING_OLDER).eraseNow(U, { commandId: C })).rejects.toBeInstanceOf(ServiceUnavailableException);
    await expect(new CognitiveConsentService(api(() => [{ outcome: 'COMMAND_CONFLICT' }]) as never, NOTHING_OLDER).eraseNow(U, { commandId: C })).rejects.toBeInstanceOf(BadRequestException);
    await expect(new CognitiveConsentService(api(() => [{ outcome: 'UNAVAILABLE' }]) as never, NOTHING_OLDER).eraseNow(U, { commandId: C })).rejects.toBeInstanceOf(ServiceUnavailableException);
    await expect(new CognitiveConsentService(rpc as never, NOTHING_OLDER).eraseNow(U, { commandId: C, userId: U })).rejects.toBeInstanceOf(BadRequestException);
  });

  it('grant (QAN-BL-INTEL-22): what was formed before is checked first; until that has finished, and when it fails, nothing is granted; trying again grants', async () => {
    const rpc = api(() => [{ outcome: 'GRANTED', epoch: 2 }]);
    let finish = (): void => undefined; let fails = false;
    const reevaluatePerson = jest.fn(async () => { if (fails) throw new Error('down'); await new Promise<void>((resolve) => { finish = resolve; }); return NOTHING_OLDER.reevaluatePerson(U); });
    const svc = new CognitiveConsentService(rpc as never, { reevaluatePerson } as never);
    const body = { commandId: C, version: 'COGNITIVE_ANALYSIS_V1' };
    const granting = svc.grant(U, body); await new Promise((resolve) => setImmediate(resolve));
    expect(reevaluatePerson).toHaveBeenCalledWith(U); expect(rpc.rpc).not.toHaveBeenCalled();
    finish(); await expect(granting).resolves.toEqual({ outcome: 'GRANTED' });
    rpc.rpc.mockClear(); fails = true; await expect(svc.grant(U, body)).rejects.toBeInstanceOf(ServiceUnavailableException); expect(rpc.rpc).not.toHaveBeenCalled();
    fails = false; const again = svc.grant(U, body); await new Promise((resolve) => setImmediate(resolve)); finish(); await expect(again).resolves.toEqual({ outcome: 'GRANTED' });
  });

  it('grant: a well-formed command reaches the database; anything else is refused; a conflict is a bad request', async () => {
    const rpc = api(() => [{ outcome: 'GRANTED', epoch: 2 }]);
    const svc = new CognitiveConsentService(rpc as never, NOTHING_OLDER);
    await expect(svc.grant(U, { commandId: C, version: 'COGNITIVE_ANALYSIS_V1' })).resolves.toEqual({ outcome: 'GRANTED' });
    expect(rpc.rpc).toHaveBeenCalledWith('server_grant_cognitive_consent_v1', { p_user_id: U, p_command_id: C, p_consent_version: 'COGNITIVE_ANALYSIS_V1' });
    for (const body of [null, {}, { commandId: C }, { commandId: 'x', version: 'COGNITIVE_ANALYSIS_V1' }, { commandId: C, version: 'VOICE_RECORDING_V4' }, { commandId: C, version: 'COGNITIVE_ANALYSIS_V1', userId: U }]) {
      await expect(svc.grant(U, body)).rejects.toBeInstanceOf(BadRequestException);
    }
    await expect(new CognitiveConsentService(api(() => [{ outcome: 'COMMAND_CONFLICT' }]) as never, NOTHING_OLDER).grant(U, { commandId: C, version: 'COGNITIVE_ANALYSIS_V1' })).rejects.toBeInstanceOf(BadRequestException);
  });

  it('pause / resume / withdraw: each its own database act; an unknown outcome or a failure is unavailable', async () => {
    const calls: string[] = [];
    const outcomes: Record<string, string> = { server_pause_cognitive_analysis_v1: 'PAUSED', server_resume_cognitive_analysis_v1: 'RESUMED', server_withdraw_cognitive_consent_v1: 'WITHDRAWN' };
    const svc = new CognitiveConsentService(api((name) => { calls.push(name); return [{ outcome: outcomes[name] }]; }) as never, NOTHING_OLDER);
    await expect(svc.act(U, 'pause', { commandId: C })).resolves.toEqual({ outcome: 'PAUSED' });
    await expect(svc.act(U, 'resume', { commandId: C })).resolves.toEqual({ outcome: 'RESUMED' });
    await expect(svc.act(U, 'withdraw', { commandId: C })).resolves.toEqual({ outcome: 'WITHDRAWN' });
    expect(calls).toEqual(Object.keys(outcomes));
    // ISR-01 (0257, DEC-19): a resume refused because a newer version is current is a typed answer, not a failure.
    await expect(new CognitiveConsentService(api(() => [{ outcome: 'VERSION_NOT_CURRENT' }]) as never, NOTHING_OLDER).act(U, 'resume', { commandId: C })).resolves.toEqual({ outcome: 'VERSION_NOT_CURRENT' });
    await expect(new CognitiveConsentService(api(() => [{ outcome: 'GRANTED' }]) as never, NOTHING_OLDER).act(U, 'pause', { commandId: C })).rejects.toBeInstanceOf(ServiceUnavailableException);
    await expect(new CognitiveConsentService(api(() => { throw new Error('down'); }) as never, NOTHING_OLDER).act(U, 'withdraw', { commandId: C })).rejects.toBeInstanceOf(ServiceUnavailableException);
  });
});

describe('INTEL-SEMANTIC-REVIEW-01 cognition module wiring', () => {
  it('is a resolved import of the post-response module (no import-order cycle at load)', async () => {
    const { PostResponseIntelligenceModule } = await import('../post-response-intelligence/post-response-intelligence.module');
    const { CognitionModule } = await import('./cognition.module');
    const imports = Reflect.getMetadata('imports', PostResponseIntelligenceModule) as unknown[];
    expect(imports).toContain(CognitionModule);
    expect(imports.every((m) => m !== undefined)).toBe(true);
  });
});

// ISR-01 WP1.0 (0236): the write fence's refusal (PT409 COGNITION_KNOWLEDGE_DISCARDED since 0268; 55000 before), recognised wherever it surfaces.
describe('ISR-01 cognition discard', () => {
  it('the identity is exactly the code and the fixed message', () => {
    expect(isCognitionDiscardIdentity('PT409', 'COGNITION_KNOWLEDGE_DISCARDED')).toBe(true);
    for (const [code, message] of [['55000', 'COGNITION_KNOWLEDGE_DISCARDED'], ['PT409', 'CALL_ANALYSIS_NOT_HOLDER'], ['40001', 'COGNITION_KNOWLEDGE_DISCARDED'], ['55000', undefined], [undefined, 'COGNITION_KNOWLEDGE_DISCARDED']]) {
      expect(isCognitionDiscardIdentity(code, message)).toBe(false);
    }
    expect(new CognitionKnowledgeDiscardedError()).toMatchObject({ name: 'CognitionKnowledgeDiscardedError', message: 'COGNITION_KNOWLEDGE_DISCARDED' });
  });

  it('a note marks only its own scope; outside a scope it is a no-op; another refusal marks nothing', async () => {
    noteCognitionDiscardIdentity('PT409', 'COGNITION_KNOWLEDGE_DISCARDED');
    expect(cognitionDiscardNoted()).toBe(false);
    const [one, two] = [{ discarded: false }, { discarded: false }];
    await Promise.all([
      runInCognitionDiscardScope(one, async () => { await Promise.resolve(); noteCognitionDiscardIdentity('PT409', 'COGNITION_KNOWLEDGE_DISCARDED'); expect(cognitionDiscardNoted()).toBe(true); }),
      runInCognitionDiscardScope(two, async () => { await Promise.resolve(); noteCognitionDiscardIdentity('55000', 'CALL_ANALYSIS_NOT_HOLDER'); expect(cognitionDiscardNoted()).toBe(false); }),
    ]);
    expect([one.discarded, two.discarded]).toEqual([true, false]);
  });

  it('the post-response classifier still answers REFUSED for any 55000 or PT409, and notes the fence\'s refusal under the scope', async () => {
    const response = (body: unknown) => new Response(JSON.stringify(body), { status: 500, headers: { 'content-type': 'application/json' } });
    const scope = { discarded: false };
    await runInCognitionDiscardScope(scope, async () => {
      await expect(postResponseDatabaseFailureOf(response({ code: '55000', message: 'SOMETHING_ELSE' }))).resolves.toBe('REFUSED');
      expect(scope.discarded).toBe(false);
      await expect(postResponseDatabaseFailureOf(response({ code: 'PT409', message: 'COGNITION_KNOWLEDGE_DISCARDED' }))).resolves.toBe('REFUSED');
    });
    expect(scope.discarded).toBe(true);
    const other = { discarded: false };
    await runInCognitionDiscardScope(other, async () => {
      await noteCognitionDiscardOfResponse(response({ code: 'PT409', message: 'COGNITION_KNOWLEDGE_DISCARDED' }));
      await noteCognitionDiscardOfResponse(new Response('not json', { status: 500 }));
    });
    expect(other.discarded).toBe(true);
  });
});
