import { BadRequestException, ServiceUnavailableException } from '@nestjs/common';
import { CognitionGateService, assertContentFree } from './cognition-gate.service';
import { CognitiveConsentService } from './cognitive-consent.service';
import {
  CognitionKnowledgeDiscardedError, cognitionDiscardNoted, isCognitionDiscardIdentity, noteCognitionDiscardIdentity, noteCognitionDiscardOfResponse,
  runInCognitionDiscardScope,
} from './cognition-discard';
import { postResponseDatabaseFailureOf } from '../post-response-intelligence/post-response-database-error';

const U = '11111111-1111-4111-8111-111111111111';
const C = '22222222-2222-4222-8222-222222222222';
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
});

describe('INTEL-SEMANTIC-REVIEW-01 cognitive consent', () => {
  it('state: the person\'s state without epoch or internal ids', async () => {
    const svc = new CognitiveConsentService(api(() => [{ consent_state: 'GATE_NOT_INSTALLED', consent_version: null, current_version: null, epoch: 3,
      analysis_permitted: true, knowledge_usable: true, withdrawn_at: null, erase_due_at: null }]) as never);
    const s = await svc.state(U);
    expect(s).toEqual({ consentState: 'GATE_NOT_INSTALLED', grantedVersion: null, currentVersion: null, understandingActive: true, knowledgeInUse: true, erasureDueAt: null });
    expect(JSON.stringify(s)).not.toMatch(/epoch/u);
  });

  it('grant: a well-formed command reaches the database; anything else is refused; a conflict is a bad request', async () => {
    const rpc = api(() => [{ outcome: 'GRANTED', epoch: 2 }]);
    const svc = new CognitiveConsentService(rpc as never);
    await expect(svc.grant(U, { commandId: C, version: 'COGNITIVE_ANALYSIS_V1' })).resolves.toEqual({ outcome: 'GRANTED' });
    expect(rpc.rpc).toHaveBeenCalledWith('server_grant_cognitive_consent_v1', { p_user_id: U, p_command_id: C, p_consent_version: 'COGNITIVE_ANALYSIS_V1' });
    for (const body of [null, {}, { commandId: C }, { commandId: 'x', version: 'COGNITIVE_ANALYSIS_V1' }, { commandId: C, version: 'VOICE_RECORDING_V4' }, { commandId: C, version: 'COGNITIVE_ANALYSIS_V1', userId: U }]) {
      await expect(svc.grant(U, body)).rejects.toBeInstanceOf(BadRequestException);
    }
    await expect(new CognitiveConsentService(api(() => [{ outcome: 'COMMAND_CONFLICT' }]) as never).grant(U, { commandId: C, version: 'COGNITIVE_ANALYSIS_V1' })).rejects.toBeInstanceOf(BadRequestException);
  });

  it('pause / resume / withdraw: each its own database act; an unknown outcome or a failure is unavailable', async () => {
    const calls: string[] = [];
    const outcomes: Record<string, string> = { server_pause_cognitive_analysis_v1: 'PAUSED', server_resume_cognitive_analysis_v1: 'RESUMED', server_withdraw_cognitive_consent_v1: 'WITHDRAWN' };
    const svc = new CognitiveConsentService(api((name) => { calls.push(name); return [{ outcome: outcomes[name] }]; }) as never);
    await expect(svc.act(U, 'pause', { commandId: C })).resolves.toEqual({ outcome: 'PAUSED' });
    await expect(svc.act(U, 'resume', { commandId: C })).resolves.toEqual({ outcome: 'RESUMED' });
    await expect(svc.act(U, 'withdraw', { commandId: C })).resolves.toEqual({ outcome: 'WITHDRAWN' });
    expect(calls).toEqual(Object.keys(outcomes));
    await expect(new CognitiveConsentService(api(() => [{ outcome: 'GRANTED' }]) as never).act(U, 'pause', { commandId: C })).rejects.toBeInstanceOf(ServiceUnavailableException);
    await expect(new CognitiveConsentService(api(() => { throw new Error('down'); }) as never).act(U, 'withdraw', { commandId: C })).rejects.toBeInstanceOf(ServiceUnavailableException);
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

// ISR-01 WP1.0 (0236): the write fence's refusal (55000 COGNITION_KNOWLEDGE_DISCARDED), recognised wherever it surfaces.
describe('ISR-01 cognition discard', () => {
  it('the identity is exactly the code and the fixed message', () => {
    expect(isCognitionDiscardIdentity('55000', 'COGNITION_KNOWLEDGE_DISCARDED')).toBe(true);
    for (const [code, message] of [['55000', 'CALL_ANALYSIS_NOT_HOLDER'], ['40001', 'COGNITION_KNOWLEDGE_DISCARDED'], ['55000', undefined], [undefined, 'COGNITION_KNOWLEDGE_DISCARDED']]) {
      expect(isCognitionDiscardIdentity(code, message)).toBe(false);
    }
    expect(new CognitionKnowledgeDiscardedError()).toMatchObject({ name: 'CognitionKnowledgeDiscardedError', message: 'COGNITION_KNOWLEDGE_DISCARDED' });
  });

  it('a note marks only its own scope; outside a scope it is a no-op; another refusal marks nothing', async () => {
    noteCognitionDiscardIdentity('55000', 'COGNITION_KNOWLEDGE_DISCARDED');
    expect(cognitionDiscardNoted()).toBe(false);
    const [one, two] = [{ discarded: false }, { discarded: false }];
    await Promise.all([
      runInCognitionDiscardScope(one, async () => { await Promise.resolve(); noteCognitionDiscardIdentity('55000', 'COGNITION_KNOWLEDGE_DISCARDED'); expect(cognitionDiscardNoted()).toBe(true); }),
      runInCognitionDiscardScope(two, async () => { await Promise.resolve(); noteCognitionDiscardIdentity('55000', 'CALL_ANALYSIS_NOT_HOLDER'); expect(cognitionDiscardNoted()).toBe(false); }),
    ]);
    expect([one.discarded, two.discarded]).toEqual([true, false]);
  });

  it('the post-response classifier still answers REFUSED for any 55000, and notes the fence\'s refusal under the scope', async () => {
    const response = (body: unknown) => new Response(JSON.stringify(body), { status: 500, headers: { 'content-type': 'application/json' } });
    const scope = { discarded: false };
    await runInCognitionDiscardScope(scope, async () => {
      await expect(postResponseDatabaseFailureOf(response({ code: '55000', message: 'SOMETHING_ELSE' }))).resolves.toBe('REFUSED');
      expect(scope.discarded).toBe(false);
      await expect(postResponseDatabaseFailureOf(response({ code: '55000', message: 'COGNITION_KNOWLEDGE_DISCARDED' }))).resolves.toBe('REFUSED');
    });
    expect(scope.discarded).toBe(true);
    const other = { discarded: false };
    await runInCognitionDiscardScope(other, async () => {
      await noteCognitionDiscardOfResponse(response({ code: '55000', message: 'COGNITION_KNOWLEDGE_DISCARDED' }));
      await noteCognitionDiscardOfResponse(new Response('not json', { status: 500 }));
    });
    expect(other.discarded).toBe(true);
  });
});
