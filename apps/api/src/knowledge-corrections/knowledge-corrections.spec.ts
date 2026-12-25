import { BadRequestException, ConflictException, NotFoundException, RequestMethod, ServiceUnavailableException } from '@nestjs/common';
import { GUARDS_METADATA, METHOD_METADATA, PATH_METADATA } from '@nestjs/common/constants';
import { SupabaseAuthGuard } from '../auth/supabase-auth.guard';
import { InterpretationRuntime, type InterpretedItem } from '../interpretation/interpretation-runtime';
import type { ValidatedTopicCorrection } from '../interpretation/interpretation-validator';
import { confirmCorrectionGuidance, SEPARATION_QUESTION_COPY, separationQuestionExample } from '../reply-intents/confirm-correction';
import { CorrectionConfirmationService } from './correction-confirmation.service';
import { KnowledgeCorrectionsController } from './knowledge-corrections.controller';
import { knowledgeCorrectionsEnabled } from './knowledge-corrections.flag';
import { CORRECTION_REQUESTS, KnowledgeCorrectionsService } from './knowledge-corrections.service';
import { correctionId, pendingActJson, routeCorrectionAnswer, routeTopicCorrection, separationAsks } from './natural-correction.router';
import { answerOf } from './person-act';

// ISR-01 Stage 3 lane B (contract §2.5 / §2.6). Fakes only: no database, no provider. Synthetic ids and names.

const U = '11111111-1111-4111-8111-111111111111';
const T1 = '22222222-2222-4222-8222-222222222221';
const T2 = '22222222-2222-4222-8222-222222222222';
const C = '33333333-3333-4333-8333-333333333333';
const CU = '44444444-4444-4444-8444-444444444441';
const H1 = '55555555-5555-4555-8555-555555555551';
const S = '66666666-6666-4666-8666-666666666666';
const ON = { ANDEEL_KNOWLEDGE_CORRECTIONS: 'on' };

type Impl = (name: string, body: Record<string, unknown>) => unknown;
const api = (impl: Impl) => ({ rpc: jest.fn(async (name: string, body: Record<string, unknown>) => impl(name, body)) });
const gate = (mode = 'ACTIVE') => ({ mode: jest.fn(async () => mode) });
function service(impl: Impl, mode = 'ACTIVE', environment: NodeJS.ProcessEnv = ON) {
  const rpc = api(impl);
  const g = gate(mode);
  const s = new KnowledgeCorrectionsService(rpc as never, g as never);
  s.environment = environment;
  return { s, rpc, g };
}
/** The act writer's world: both topics are the person's, the writer answers `answer`. */
const writer = (answer: Record<string, unknown> = { outcome: 'APPLIED', reason_code: null, revision_ids: [H1], established_thread_id: null }): Impl => (name, body) => {
  if (name === 'server_read_understanding_heads_v1') {
    return (body.p_thread_ids as string[]).filter((t) => t === T1 || t === T2).map((t) => ({ thread_id: t, head_revision_id: t === T1 ? H1 : null, status: 'ACTIVE' }));
  }
  if (name === 'server_record_understanding_act_v1') return [answer];
  throw new Error(`unexpected ${name}`);
};
const errorOf = async (work: Promise<unknown>) => work.then(() => null, (e: unknown) => e);

describe('ISR-01 Stage 3 knowledge corrections - the flag (D-S3-5)', () => {
  it('is off unless the environment says on / true', () => {
    expect(knowledgeCorrectionsEnabled({})).toBe(false);
    expect(knowledgeCorrectionsEnabled({ ANDEEL_KNOWLEDGE_CORRECTIONS: 'off' })).toBe(false);
    expect(knowledgeCorrectionsEnabled({ ANDEEL_KNOWLEDGE_CORRECTIONS: '1' })).toBe(false);
    expect(knowledgeCorrectionsEnabled({ ANDEEL_KNOWLEDGE_CORRECTIONS: ' ON ' })).toBe(true);
    expect(knowledgeCorrectionsEnabled({ ANDEEL_KNOWLEDGE_CORRECTIONS: 'true' })).toBe(true);
  });

  it('off: every route is 404 and nothing is read or written', async () => {
    const { s, rpc, g } = service(writer(), 'ACTIVE', {});
    expect(await errorOf(s.correct(U, T1, CORRECTION_REQUESTS.merge(T1), { commandId: C, intoThreadId: T2 }))).toBeInstanceOf(NotFoundException);
    expect(await errorOf(s.notes(U))).toBeInstanceOf(NotFoundException);
    expect(await errorOf(s.seeNote(U, C))).toBeInstanceOf(NotFoundException);
    expect(rpc.rpc).not.toHaveBeenCalled();
    expect(g.mode).not.toHaveBeenCalled();
  });
});

describe('ISR-01 Stage 3 knowledge corrections - the routes (§2.5)', () => {
  it('are guarded, take no user id, and are exactly the contract\'s', () => {
    expect(Reflect.getMetadata(GUARDS_METADATA, KnowledgeCorrectionsController)).toEqual([SupabaseAuthGuard]);
    expect(Reflect.getMetadata(PATH_METADATA, KnowledgeCorrectionsController)).toBe('understanding/corrections');
    const routes = Object.getOwnPropertyNames(KnowledgeCorrectionsController.prototype).filter((m) => m !== 'constructor').map((m) => {
      const handler = (KnowledgeCorrectionsController.prototype as unknown as Record<string, object>)[m];
      return `${RequestMethod[Reflect.getMetadata(METHOD_METADATA, handler)]} ${Reflect.getMetadata(PATH_METADATA, handler)}`;
    });
    // RE-ANCHORED by Stage 3 contract §7 amendment 4 (World correction controls, lane D; a declared re-anchor): + GET topics/:threadId/parts.
    expect(routes.sort()).toEqual(['GET notes', 'GET topics/:threadId/parts', 'POST notes/:noteId/seen', 'POST topics/:threadId/merge',
      'POST topics/:threadId/not-a-topic', 'POST topics/:threadId/reinstate', 'POST topics/:threadId/split', 'POST units/move']);
  });

  it('merge: ONE act of the person, the basis each named topic\'s head read now, the commandId its act id', async () => {
    const { s, rpc } = service(writer());
    await expect(s.correct(U, T1, CORRECTION_REQUESTS.merge(T1), { commandId: C, intoThreadId: T2 })).resolves.toEqual({ outcome: 'APPLIED' });
    expect(rpc.rpc).toHaveBeenNthCalledWith(1, 'server_read_understanding_heads_v1', { p_user_id: U, p_thread_ids: [T1, T2] });
    expect(rpc.rpc).toHaveBeenNthCalledWith(2, 'server_record_understanding_act_v1', { p_user_id: U, p_act: {
      actId: C, author: 'PERSON', reasonCode: 'PERSON_CORRECTION', basis: { [T1]: H1, [T2]: null }, kind: 'MERGE', threadId: T1, intoThreadId: T2 } });
    expect(rpc.rpc).toHaveBeenCalledTimes(2);
  });

  it('split names the new topic; not-a-topic may move units (null: to no topic); reinstate; move; move to null is DETACH', async () => {
    const acts: Record<string, unknown>[] = [];
    const { s } = service((name, body) => {
      if (name === 'server_record_understanding_act_v1') acts.push(body.p_act as Record<string, unknown>);
      return writer({ outcome: 'APPLIED', reason_code: null, established_thread_id: T2 })(name, body);
    });
    await expect(s.correct(U, T1, CORRECTION_REQUESTS.split(T1), { commandId: C, subjects: [{ cuId: CU }], name: '  رحلة  الصيف ' }))
      .resolves.toEqual({ outcome: 'APPLIED', establishedThreadId: T2 });
    await s.correct(U, T1, CORRECTION_REQUESTS.notATopic(T1), { commandId: C, moves: [{ cuId: CU, toThreadId: null }, { focusId: CU, toThreadId: T2 }] });
    await s.correct(U, T1, CORRECTION_REQUESTS.notATopic(T1), { commandId: C });
    await s.correct(U, T1, CORRECTION_REQUESTS.reinstate(T1), { commandId: C });
    await s.correct(U, null, CORRECTION_REQUESTS.move, { commandId: C, subjects: [{ cuId: CU }], toThreadId: T2 });
    await s.correct(U, null, CORRECTION_REQUESTS.move, { commandId: C, subjects: [{ focusId: CU }], toThreadId: null });
    expect(acts.map(({ actId: _a, author: _b, reasonCode: _c, ...act }) => act)).toEqual([
      { basis: { [T1]: H1 }, kind: 'SPLIT', fromThreadId: T1, subjects: [{ cuId: CU }], name: 'رحلة الصيف' },
      { basis: { [T1]: H1, [T2]: null }, kind: 'RETIRE', threadId: T1, moves: [{ cuId: CU, toThreadId: null }, { focusId: CU, toThreadId: T2 }] },
      { basis: { [T1]: H1 }, kind: 'RETIRE', threadId: T1 },
      { basis: { [T1]: H1 }, kind: 'REINSTATE', threadId: T1 },
      { basis: { [T2]: null }, kind: 'MOVE', subjects: [{ cuId: CU }], toThreadId: T2 },
      { basis: {}, kind: 'DETACH', subjects: [{ focusId: CU }] },
    ]);
    // Amendment 1: no new revision kind - a unit to no topic is the DETACH act (0272's detached form).
    expect(acts.map((a) => a.kind)).toEqual(['SPLIT', 'RETIRE', 'RETIRE', 'REINSTATE', 'MOVE', 'DETACH']);
  });

  it('DEFAULT-DENY: a topic that is not the caller\'s (or unknown, or malformed) is 404 and the writer is never called', async () => {
    const other = '77777777-7777-4777-8777-777777777777';
    const { s, rpc } = service(writer());
    expect(await errorOf(s.correct(U, T1, CORRECTION_REQUESTS.merge(T1), { commandId: C, intoThreadId: other }))).toBeInstanceOf(NotFoundException);
    expect(await errorOf(s.correct(U, 'nope', CORRECTION_REQUESTS.reinstate('nope'), { commandId: C }))).toBeInstanceOf(NotFoundException);
    expect(rpc.rpc.mock.calls.map(([name]) => name)).toEqual(['server_read_understanding_heads_v1']);
    // A unit that is not the person's: the writer's ownership refusal is the same 404.
    const foreign = service(writer({ outcome: 'REJECTED', reason_code: 'REVISION_SUBJECT_NOT_THE_PERSONS' })).s;
    expect(await errorOf(foreign.correct(U, null, CORRECTION_REQUESTS.move, { commandId: C, subjects: [{ cuId: CU }], toThreadId: T2 }))).toBeInstanceOf(NotFoundException);
  });

  it('refuses a malformed body (400) before any read', async () => {
    const { s, rpc } = service(writer());
    for (const [threadId, request, body] of [
      [T1, CORRECTION_REQUESTS.merge(T1), { intoThreadId: T2 }],
      [T1, CORRECTION_REQUESTS.merge(T1), { commandId: 'x', intoThreadId: T2 }],
      [T1, CORRECTION_REQUESTS.merge(T1), { commandId: C, intoThreadId: T1 }],
      [T1, CORRECTION_REQUESTS.merge(T1), { commandId: C, intoThreadId: T2, evidence: {} }],
      // (amendment 4: a split without a name is no longer malformed - it is established unnamed; knowledge-corrections.parts.spec.ts)
      [T1, CORRECTION_REQUESTS.split(T1), { commandId: C, subjects: [{ cuId: CU }], name: 42 }],
      [T1, CORRECTION_REQUESTS.split(T1), { commandId: C, subjects: [], name: 'x' }],
      [T1, CORRECTION_REQUESTS.split(T1), { commandId: C, subjects: [{ cuId: CU, focusId: CU }], name: 'x' }],
      [T1, CORRECTION_REQUESTS.split(T1), { commandId: C, subjects: [{ cuId: CU }], name: 'x'.repeat(61) }],
      [T1, CORRECTION_REQUESTS.split(T1), { commandId: C, subjects: [{ cuId: CU }], name: 'x', statement: 'y' }],
      [T1, CORRECTION_REQUESTS.notATopic(T1), { commandId: C, moves: [{ cuId: CU }] }],
      [T1, CORRECTION_REQUESTS.reinstate(T1), { commandId: C, threadId: T2 }],
      [null, CORRECTION_REQUESTS.move, { commandId: C, subjects: [{ cuId: CU }] }],
      [null, CORRECTION_REQUESTS.move, [C]],
    ] as const) {
      expect(await errorOf(s.correct(U, threadId, request as never, body))).toBeInstanceOf(BadRequestException);
    }
    expect(rpc.rpc).not.toHaveBeenCalled();
  });

  it('only APPLIED is a change: every other answer is 409 and says why (never a silent success); a lost answer is 503', async () => {
    const cases: [Record<string, unknown>, unknown][] = [
      [{ outcome: 'NOT_ACTIVE', reason_code: null }, { outcome: 'NOT_ACTIVE' }],
      [{ outcome: 'SHADOW_ONLY', reason_code: null }, { outcome: 'SHADOW_ONLY' }],
      [{ outcome: 'REJECTED', reason_code: 'REVISION_BASIS_STALE' }, { outcome: 'STALE', reasonCode: 'REVISION_BASIS_STALE' }],
      [{ outcome: 'SKIPPED_NOT_PERMITTED', reason_code: 'DISCARD_LEGACY_WRITER_STOPPED' }, { outcome: 'NOT_NOW', reasonCode: 'DISCARD_LEGACY_WRITER_STOPPED' }],
      [{ outcome: 'REJECTED', reason_code: 'ACT_SPLIT_WHOLE' }, { outcome: 'REFUSED', reasonCode: 'ACT_SPLIT_WHOLE' }],
    ];
    for (const [row, body] of cases) {
      const error = await errorOf(service(writer(row)).s.correct(U, T1, CORRECTION_REQUESTS.reinstate(T1), { commandId: C }));
      expect(error).toBeInstanceOf(ConflictException);
      expect((error as ConflictException).getResponse()).toEqual(body);
    }
    expect(await errorOf(service(writer({ outcome: 'ACT_CONFLICT', reason_code: null })).s.correct(U, T1, CORRECTION_REQUESTS.reinstate(T1), { commandId: C }))).toBeInstanceOf(BadRequestException);
    expect(await errorOf(service(() => { throw new Error('down'); }).s.correct(U, T1, CORRECTION_REQUESTS.reinstate(T1), { commandId: C }))).toBeInstanceOf(ServiceUnavailableException);
    expect(await errorOf(service(writer({ outcome: 'SOMETHING', reason_code: null })).s.correct(U, T1, CORRECTION_REQUESTS.reinstate(T1), { commandId: C }))).toBeInstanceOf(ServiceUnavailableException);
  });

  it('a LEGACY person (every hosted person today): 409 NOT_ACTIVE, nothing read or written', async () => {
    const { s, rpc } = service(writer(), 'LEGACY');
    const error = await errorOf(s.correct(U, T1, CORRECTION_REQUESTS.reinstate(T1), { commandId: C }));
    expect((error as ConflictException).getResponse()).toEqual({ outcome: 'NOT_ACTIVE' });
    await expect(s.notes(U)).resolves.toEqual({ active: false, notes: [] });
    expect(rpc.rpc).not.toHaveBeenCalled();
  });

  it('notes: newest first with the topics\' present names; seen once; another person\'s note is 404', async () => {
    const { s, rpc } = service((name) => {
      if (name === 'server_read_understanding_notes_v1') return [{ note_id: C, act_id: C, note_kind: 'MERGE', author: 'STEWARDSHIP', thread_id: T1, related_thread_id: T2, created_at: '2026-12-20T10:00:00Z', seen_at: null }];
      if (name === 'server_read_understanding_current_v1') return [{ thread_id: T1, name_text: 'الجنينة' }, { thread_id: T2, name_text: null }];
      if (name === 'server_acknowledge_understanding_note_v1') return [{ outcome: 'NOT_FOUND' }];
      throw new Error(name);
    });
    await expect(s.notes(U)).resolves.toEqual({ active: true, notes: [{ id: C, kind: 'MERGE', threadId: T1, threadName: 'الجنينة', relatedThreadId: T2, relatedThreadName: null, createdAt: '2026-12-20T10:00:00Z', seen: false }] });
    expect(rpc.rpc).toHaveBeenCalledWith('server_read_understanding_current_v1', { p_user_id: U, p_thread_ids: [T1, T2] });
    expect(await errorOf(s.seeNote(U, C))).toBeInstanceOf(NotFoundException);
    const seen = service(() => [{ outcome: 'ALREADY_SEEN' }]).s;
    await expect(seen.seeNote(U, C)).resolves.toEqual({ outcome: 'ALREADY_SEEN' });
  });
});

const correction = (rest: Partial<ValidatedTopicCorrection>): ValidatedTopicCorrection => ({
  kind: 'SAME_AS', certainty: 'EXPLICIT', threadId: T1, otherThreadId: T2, subjectCuIds: [], name: null, nameSource: null, basisCuIds: [CU], currentItemOnly: true, ...rest,
});

describe('ISR-01 Stage 3 natural correction - the routing table (§2.6 items 2-4)', () => {
  it('routes each kind as the contract says', () => {
    expect(routeTopicCorrection(S, undefined)).toEqual({ route: 'NONE', reason: 'NO_CORRECTION' });
    expect(routeTopicCorrection(S, correction({ kind: 'CALL_IT', otherThreadId: null, name: 'الجنينة' }))).toMatchObject({ route: 'ALIAS', threadId: T1, alias: 'الجنينة', sourceCuId: CU });
    expect(routeTopicCorrection(S, correction({ kind: 'CALL_IT', otherThreadId: null, name: 'الجنينة', certainty: 'TENTATIVE' }))).toEqual({ route: 'NONE', reason: 'TENTATIVE_ALIAS' });
    const belongs = routeTopicCorrection(S, correction({ kind: 'BELONGS_TO', threadId: null, subjectCuIds: [CU] }));
    expect(belongs).toMatchObject({ route: 'APPLY', act: { kind: 'MOVE', subjects: [{ cuId: CU }], toThreadId: T2 }, sourceCuId: CU });
    const notPart = routeTopicCorrection(S, correction({ kind: 'NOT_PART_OF', otherThreadId: null, subjectCuIds: [CU] }));
    expect(notPart).toMatchObject({ route: 'APPLY', act: { kind: 'DETACH', subjects: [{ cuId: CU }] } });
    // Not of the current unit, or tentative: confirmed first.
    expect(routeTopicCorrection(S, correction({ kind: 'NOT_PART_OF', otherThreadId: null, subjectCuIds: [CU], currentItemOnly: false }))).toMatchObject({ route: 'PENDING', kind: 'NOT_PART_OF' });
    expect(routeTopicCorrection(S, correction({ kind: 'BELONGS_TO', threadId: null, subjectCuIds: [CU], certainty: 'TENTATIVE' }))).toMatchObject({ route: 'PENDING', kind: 'BELONGS_TO', certainty: 'TENTATIVE' });
    // Stage 6A (D-1): plainly said is carried out, not asked again; only what is not clear is asked.
    expect(routeTopicCorrection(S, correction({}))).toMatchObject({ route: 'APPLY', act: { kind: 'MERGE', threadId: T1, intoThreadId: T2 } });
    expect(routeTopicCorrection(S, correction({ kind: 'NOT_A_TOPIC', otherThreadId: null }))).toMatchObject({ route: 'APPLY', act: { kind: 'RETIRE', threadId: T1 } });
    expect(routeTopicCorrection(S, correction({ certainty: 'TENTATIVE' }))).toMatchObject({ route: 'PENDING', kind: 'SAME_AS', act: { kind: 'MERGE', threadId: T1, intoThreadId: T2 } });
    expect(routeTopicCorrection(S, correction({ kind: 'NOT_A_TOPIC', otherThreadId: null, certainty: 'TENTATIVE' }))).toMatchObject({ route: 'PENDING', act: { kind: 'RETIRE', threadId: T1 } });
    expect(routeTopicCorrection(S, correction({ kind: 'SEPARATE', otherThreadId: null, subjectCuIds: [CU] }))).toMatchObject({ route: 'PENDING', act: { kind: 'SPLIT', fromThreadId: T1 } });
  });

  it('the same correction understood again has the same id (a retried analysis answers as recorded); the pending act is content-free', () => {
    const id = correctionId(S, correction({}), 'PENDING');
    expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-8[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/u);
    expect(correctionId(S, correction({}), 'PENDING')).toBe(id);
    expect(correctionId(S, correction({}), 'ACT')).not.toBe(id);
    expect(correctionId(S, correction({ basisCuIds: [C] }), 'PENDING')).not.toBe(id);
    expect(pendingActJson({ kind: 'SPLIT', fromThreadId: T1, subjects: [{ cuId: CU }], name: 'x' })).toEqual({ kind: 'SPLIT', fromThreadId: T1, subjects: [{ cuId: CU }] });
    expect(pendingActJson({ kind: 'RETIRE', threadId: T1, moves: [] })).toEqual({ kind: 'RETIRE', threadId: T1 });
  });

  it('the person\'s next unit confirms, declines or goes on (ignored: it expires)', () => {
    expect(routeCorrectionAnswer(null, { pendingId: C, answer: 'CONFIRMS', cuId: CU }, CU)).toBeNull();
    expect(routeCorrectionAnswer(C, { pendingId: C, answer: 'CONFIRMS', cuId: CU }, 'first')).toEqual({ pendingId: C, resolution: 'CONFIRM', cuId: CU, completion: null });
    expect(routeCorrectionAnswer(C, { pendingId: C, answer: 'DECLINES', cuId: CU }, 'first')).toEqual({ pendingId: C, resolution: 'DECLINE', cuId: CU, completion: null });
    expect(routeCorrectionAnswer(C, undefined, 'first')).toEqual({ pendingId: C, resolution: 'IGNORE', cuId: 'first', completion: null });
    expect(routeCorrectionAnswer(C, undefined, null)).toBeNull();
  });

  it('answerOf maps the act writer\'s answer (0281 §7 item 2)', () => {
    expect(answerOf(undefined)).toBeNull();
    expect(answerOf({ outcome: 'APPLIED', reason_code: null, revision_ids: [H1], established_thread_id: T2 })).toEqual({ outcome: 'APPLIED', establishedThreadId: T2 });
    expect(answerOf({ outcome: 'HELD_OWED', reason_code: null })).toEqual({ outcome: 'NOT_NOW' });
    expect(answerOf({ outcome: 'REJECTED', reason_code: 'not a code' })).toEqual({ outcome: 'REFUSED' });
  });
});

describe('ISR-01 Stage 3 natural correction - the runtime routes one item after the commit', () => {
  const item = (validated: Record<string, unknown>, pendingId: string | null = null): InterpretedItem => ({
    request: { units: [{ ref: 'U1', cuId: CU, speaker: 'USER', text: 'x', hearingDoubtful: false }], ...(pendingId ? { pendingCorrection: { pendingId, kind: 'SAME_AS', topicRefs: [] } } : {}) },
    validated: { outcome: 'VALID', units: [], subjects: [], topicUpdates: [], signals: [], rejections: [], notes: [], proposalsTotal: 0, ...validated },
  } as unknown as InterpretedItem);
  const runtime = (impl: Impl) => {
    const rpc = api(impl);
    return { r: new InterpretationRuntime(rpc as never, { mode: jest.fn(), recordDecision: jest.fn(), recordFailure: jest.fn() } as never, null, (() => { throw new Error('no provider'); }) as never, 0), rpc };
  };

  it('nothing understood, nothing open: no call at all', async () => {
    const { r, rpc } = runtime(() => { throw new Error('no call'); });
    await expect(r.routeCorrection({ userId: U, sessionId: S, item: item({}) })).resolves.toEqual([]);
    expect(rpc.rpc).not.toHaveBeenCalled();
  });

  it('PENDING: proposed content-free at the person\'s unit; the open question is answered (or goes unanswered: IGNORE)', async () => {
    const { r, rpc } = runtime((name) => (name === 'server_propose_pending_correction_v1' ? [{ outcome: 'PROPOSED', reason_code: null, pending_id: C }]
      : name === 'server_open_topic_change_v1' ? 'OPENED' : [{ outcome: 'EXPIRED', state: 'EXPIRED', reason_code: 'PERSON_MOVED_ON' }]) as never);
    const c = correction({ certainty: 'TENTATIVE' });
    const codes = await r.routeCorrection({ userId: U, sessionId: S, item: item({ topicCorrection: c }, C) });
    expect(codes).toEqual(['CORRECTION_ANSWER_EXPIRED', 'CORRECTION_PENDING_PROPOSED']);
    expect(rpc.rpc).toHaveBeenNthCalledWith(1, 'server_resolve_pending_correction_v1', { p_user_id: U, p_pending_id: C, p_resolution: 'IGNORE', p_resolving_cu_id: CU, p_completion: null });
    // on record under its own id before it is carried out (0303)
    expect(rpc.rpc).toHaveBeenNthCalledWith(2, 'server_open_topic_change_v1', { p_user_id: U, p_alias: null, p_change: { id: correctionId(S, c, 'PENDING'), sessionId: S, sourceCuId: CU, kind: 'SAME_AS', threadIds: [T1, T2] } });
    expect(rpc.rpc).toHaveBeenNthCalledWith(3, 'server_propose_pending_correction_v1', { p_user_id: U, p_proposal: {
      pendingId: correctionId(S, c, 'PENDING'), sessionId: S, sourceCuId: CU, correctionKind: 'SAME_AS', certainty: 'TENTATIVE',
      act: { kind: 'MERGE', threadId: T1, intoThreadId: T2 } } });
  });

  it('APPLY: the person\'s act at once, anchored in the Session at their unit, the basis read now', async () => {
    const write = writer();
    const { r, rpc } = runtime(((name: string, body: never) => (name === 'server_open_topic_change_v1' ? 'OPENED' : write(name, body))) as never);
    const c = correction({ kind: 'BELONGS_TO', threadId: null, subjectCuIds: [CU] });
    await expect(r.routeCorrection({ userId: U, sessionId: S, item: item({ topicCorrection: c }) })).resolves.toEqual(['CORRECTION_APPLY_APPLIED']);
    expect(rpc.rpc).toHaveBeenLastCalledWith('server_record_understanding_act_v1', { p_user_id: U, p_act: {
      actId: correctionId(S, c, 'ACT'), author: 'PERSON', reasonCode: 'PERSON_NATURAL_CORRECTION', basis: { [T2]: null }, sessionId: S, sourceCuId: CU,
      kind: 'MOVE', subjects: [{ cuId: CU }], toThreadId: T2 } });
  });

  it('ALIAS: CALL_IT is the person\'s alias; a confirmed answer; a failure is a code, never a thrown analysis', async () => {
    const { r, rpc } = runtime((name) => (name === 'server_open_topic_change_v1' ? 'APPLIED' as never : [{ outcome: 'CONFIRMED', state: 'CONFIRMED', reason_code: 'APPLIED' }]));
    await expect(r.routeCorrection({ userId: U, sessionId: S, item: item({ topicCorrection: correction({ kind: 'CALL_IT', otherThreadId: null, name: 'الجنينة' }),
      correctionAnswer: { pendingId: C, answer: 'CONFIRMS', cuId: CU } }, C) })).resolves.toEqual(['CORRECTION_ANSWER_CONFIRMED', 'CORRECTION_ALIAS_APPLIED']);
    expect(rpc.rpc).toHaveBeenLastCalledWith('server_open_topic_change_v1', { p_user_id: U, p_alias: 'الجنينة',
      p_change: { id: expect.any(String), sessionId: S, sourceCuId: CU, kind: 'CALL_IT', threadIds: [T1] } });
    const down = runtime(() => { throw new Error('down'); }).r;
    await expect(down.routeCorrection({ userId: U, sessionId: S, item: item({ topicCorrection: correction({}) }) })).resolves.toEqual(['CORRECTION_NOT_RECORDED', 'CORRECTION_NOT_RECORDED']);
  });
});

describe('ISR-01 Stage 3 amendment 4 - natural separation (GAP-B1): routing, completion and the question', () => {
  const separate = (rest: Partial<ValidatedTopicCorrection> = {}) => correction({ kind: 'SEPARATE', otherThreadId: null, subjectCuIds: [CU], ...rest });

  it('a clear separation is held with its grounded name beside the content-free act; no name, or no clear units, holds none', () => {
    expect(routeTopicCorrection(S, separate({ name: 'شغل البيت', nameSource: 'ANDEEL' }))).toMatchObject({
      route: 'PENDING', kind: 'SEPARATE', act: { kind: 'SPLIT', fromThreadId: T1, subjects: [{ cuId: CU }] }, proposedName: { name: 'شغل البيت', nameSource: 'ANDEEL' } });
    expect(routeTopicCorrection(S, separate({ name: 'شغل البيت', nameSource: 'PERSON' }))).toMatchObject({ proposedName: { nameSource: 'PERSON' } });
    expect('proposedName' in routeTopicCorrection(S, separate())).toBe(false);
    // Units not yet clear: still held (the question asks which part), with no units and no name.
    const unclear = routeTopicCorrection(S, separate({ subjectCuIds: [], name: 'شغل البيت', nameSource: 'ANDEEL' }));
    expect(unclear).toMatchObject({ route: 'PENDING', kind: 'SEPARATE' });
    expect('proposedName' in unclear).toBe(false);
    expect(pendingActJson({ kind: 'SPLIT', fromThreadId: T1, subjects: [], name: '' })).toEqual({ kind: 'SPLIT', fromThreadId: T1 });
  });

  it('what the open question leaves to the answer: both held - nothing; no name - NAME; no units - UNITS and NAME', () => {
    expect(separationAsks({ subject_cu_ids: [CU], proposed_name: 'شغل البيت' })).toEqual([]);
    expect(separationAsks({ subject_cu_ids: [CU], proposed_name: null })).toEqual(['NAME']);
    expect(separationAsks({ subject_cu_ids: [], proposed_name: null })).toEqual(['UNITS', 'NAME']);
    expect(separationAsks({})).toEqual(['UNITS', 'NAME']);
  });

  it('a confirming answer carries its completion (the person\'s own name, the units it made clear); a decline never does', () => {
    expect(routeCorrectionAnswer(C, { pendingId: C, answer: 'CONFIRMS', cuId: CU, completion: { name: 'شغل البيت', subjectCuIds: [CU, C] } }, 'first'))
      .toEqual({ pendingId: C, resolution: 'CONFIRM', cuId: CU, completion: { name: 'شغل البيت', subjects: [{ cuId: CU }, { cuId: C }] } });
    expect(routeCorrectionAnswer(C, { pendingId: C, answer: 'CONFIRMS', cuId: CU, completion: { subjectCuIds: [] } }, 'first')).toMatchObject({ completion: null });
    expect(routeCorrectionAnswer(C, { pendingId: C, answer: 'DECLINES', cuId: CU, completion: { name: 'x' } }, 'first')).toMatchObject({ resolution: 'DECLINE', completion: null });
  });

  it('the runtime proposes the held name and resolves with the completion', async () => {
    const rpc = api((name) => (name === 'server_propose_pending_correction_v1' ? [{ outcome: 'PROPOSED', reason_code: null, pending_id: C }]
      : name === 'server_open_topic_change_v1' ? 'OPENED' as never : [{ outcome: 'CONFIRMED', state: 'CONFIRMED', reason_code: 'APPLIED' }]));
    const r = new InterpretationRuntime(rpc as never, { mode: jest.fn(), recordDecision: jest.fn(), recordFailure: jest.fn() } as never, null, (() => { throw new Error('no provider'); }) as never, 0);
    const c = separate({ name: 'شغل البيت', nameSource: 'ANDEEL' });
    const item = {
      request: { units: [{ ref: 'U1', cuId: CU, speaker: 'USER', text: 'x', hearingDoubtful: false }], pendingCorrection: { pendingId: C, kind: 'SEPARATE', topicRefs: [], asks: ['NAME'] } },
      validated: { outcome: 'VALID', units: [], subjects: [], topicUpdates: [], signals: [], rejections: [], notes: [], proposalsTotal: 0, topicCorrection: c,
        correctionAnswer: { pendingId: C, answer: 'CONFIRMS', cuId: CU, completion: { name: 'شغل البيت' } } },
    } as unknown as InterpretedItem;
    await expect(r.routeCorrection({ userId: U, sessionId: S, item })).resolves.toEqual(['CORRECTION_ANSWER_CONFIRMED', 'CORRECTION_PENDING_PROPOSED']);
    expect(rpc.rpc).toHaveBeenNthCalledWith(1, 'server_resolve_pending_correction_v1', { p_user_id: U, p_pending_id: C, p_resolution: 'CONFIRM', p_resolving_cu_id: CU,
      p_completion: { name: 'شغل البيت' } });
    expect(rpc.rpc).toHaveBeenNthCalledWith(3, 'server_propose_pending_correction_v1', { p_user_id: U, p_proposal: {
      pendingId: correctionId(S, c, 'PENDING'), sessionId: S, sourceCuId: CU, correctionKind: 'SEPARATE', certainty: 'EXPLICIT',
      act: { kind: 'SPLIT', fromThreadId: T1, subjects: [{ cuId: CU }] }, proposedName: 'شغل البيت', nameSource: 'ANDEEL' } });
  });

  it('the question names both matters when clear, confirms the matter when only the name is missing, and clarifies which part otherwise - never asks for a name', () => {
    const both = confirmCorrectionGuidance({ kind: 'SEPARATE', topicNames: ['البيت'], separation: { newName: 'شغل البيت', unitsClear: true } });
    expect(both).toContain('a separate matter of its own, "شغل البيت"');
    expect(both).toContain('هل «شغل البيت» أمر مستقل، وليس جزءًا من «البيت»؟');
    expect(both).toContain('So “شغل البيت” is its own thing, not part of “البيت”?');
    expect(both).toContain('Do not ask them to name anything.');
    const unnamed = confirmCorrectionGuidance({ kind: 'SEPARATE', topicNames: ['البيت'], separation: { newName: null, unitsClear: true } });
    expect(unnamed).toContain('هل هذا الكلام أمر مستقل، وليس جزءًا من «البيت»؟');
    expect(unnamed).toContain('ONE short, natural question to confirm it');
    const clarify = confirmCorrectionGuidance({ kind: 'SEPARATE', topicNames: [null], separation: { newName: null, unitsClear: false } });
    expect(clarify).toContain('so it is clear which part they mean');
    expect(clarify).toContain('أي جزء تحديدًا تريد أن يكون مستقلًا عن «هذا الموضوع»؟');
    expect(clarify).toContain('Which part do you want kept on its own, apart from “that topic”?');
    // Never a technical word in the person-facing wording; every other kind is byte for byte as before.
    for (const copy of Object.values(SEPARATION_QUESTION_COPY)) {
      expect(`${copy.ar} ${copy.en}`).not.toMatch(/topic|split|merge|thread|correction|موضوع منفصل|تقسيم/iu);
    }
    expect(separationQuestionExample({ kind: 'SEPARATE', topicNames: ['a<b>'], separation: { newName: '"x"', unitsClear: true } }).en).toBe('So “x” is its own thing, not part of “a b”?');
    expect(confirmCorrectionGuidance({ kind: 'SAME_AS', topicNames: ['الجنينة', null] })).not.toContain('For example');
  });

  it('the reply reads the held name and the units to choose the question', async () => {
    const rpc = api((name) => (name === 'server_read_pending_correction_v1'
      ? [{ pending_id: C, correction_kind: 'SEPARATE', thread_ids: [T1], asked: false, subject_cu_ids: [CU], proposed_name: 'شغل البيت', name_source: 'ANDEEL' }]
      : [{ thread_id: T1, name_text: 'البيت' }]));
    const on = new CorrectionConfirmationService(rpc as never);
    on.environment = ON;
    expect((await on.prepare(U, S))?.guidance).toContain('هل «شغل البيت» أمر مستقل، وليس جزءًا من «البيت»؟');
    const unclear = new CorrectionConfirmationService(api((name) => (name === 'server_read_pending_correction_v1'
      ? [{ pending_id: C, correction_kind: 'SEPARATE', thread_ids: [T1], asked: false, subject_cu_ids: [], proposed_name: null, name_source: null }]
      : [{ thread_id: T1, name_text: 'البيت' }])) as never);
    unclear.environment = ON;
    expect((await unclear.prepare(U, S))?.guidance).toContain('أي جزء تحديدًا');
  });
});

describe('ISR-01 Stage 3 reply intent CONFIRM_CORRECTION (§2.6 item 4)', () => {
  it('asks ONE short question about what the person seemed to say, naming only their topics', () => {
    const guidance = confirmCorrectionGuidance({ kind: 'SAME_AS', topicNames: ['الجنينة', null] });
    expect(guidance).toContain('<confirm_correction>');
    expect(guidance).toContain('"الجنينة" and that topic are one and the same matter');
    expect(guidance).toContain('ONE short, natural question');
    expect(confirmCorrectionGuidance({ kind: 'NOT_A_TOPIC', topicNames: ['a<b>"c'] })).toContain('"a b c"');
  });

  it('off: no read and nothing to ask; on: only an open, not yet asked correction; marks it asked at the turn', async () => {
    const off = new CorrectionConfirmationService(api(() => { throw new Error('no call'); }) as never);
    off.environment = {};
    await expect(off.prepare(U, S)).resolves.toBeNull();
    const asked = new CorrectionConfirmationService(api(() => [{ pending_id: C, correction_kind: 'SAME_AS', thread_ids: [T1, T2], asked: true }]) as never);
    asked.environment = ON;
    await expect(asked.prepare(U, S)).resolves.toBeNull();
    const rpc = api((name) => (name === 'server_read_pending_correction_v1'
      ? [{ pending_id: C, correction_kind: 'SAME_AS', thread_ids: [T1, T2], asked: false }]
      : name === 'server_read_understanding_current_v1' ? [{ thread_id: T2, name_text: 'البيت' }, { thread_id: T1, name_text: 'الجنينة' }] : [{ outcome: 'ASKED' }]));
    const on = new CorrectionConfirmationService(rpc as never);
    on.environment = ON;
    const prepared = await on.prepare(U, S);
    expect(prepared?.pendingId).toBe(C);
    expect(prepared?.guidance).toContain('"الجنينة" and "البيت"');
    await on.markAsked(U, C, CU);
    expect(rpc.rpc).toHaveBeenLastCalledWith('server_mark_pending_correction_asked_v1', { p_user_id: U, p_pending_id: C, p_turn_id: CU });
    const failing = new CorrectionConfirmationService(api(() => { throw new Error('down'); }) as never);
    failing.environment = ON;
    await expect(failing.prepare(U, S)).resolves.toBeNull();
    await expect(failing.markAsked(U, C, CU)).resolves.toBeUndefined();
  });
});
