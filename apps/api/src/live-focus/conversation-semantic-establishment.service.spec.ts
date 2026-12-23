import { ServiceUnavailableException } from '@nestjs/common';
import type { ConversationLiveDelivery } from '@andeel/runtime';
import type { ConversationTurn, OrchestratedTurnResult } from '../conversation/conversation.types';
import { DataApiError } from '../conversation/supabase-data-api.service';
import { enterForegroundTurnWork, ForegroundTurnDeadlineExceededError, runForegroundTurnWork } from '../conversation/foreground-turn-work';
import type { CuSegmentationBinding } from '../conversation-unit/conversation-temporal-establishment.service';
import type { CommittedConversationUnit } from '../conversation-unit/conversation-unit.types';
import type { SourceAnchor } from '../conversation-unit/cu-anchor-mapper';
import { CuSegmentationProviderError, type CuSegmentationProvider, type CuSegmentationRequest } from '../conversation-unit/cu-segmentation-provider.types';
import { automaticCommitBatchId, automaticCommitUnitId } from '../conversation-unit/deterministic-runtime-id';
import { StaleConversationalFocusContextError } from '../conversational-focus/conversation-focus-runtime.types';
import { PREPARED_ID_PREFIX } from '../conversational-focus/conversational-focus-evaluator.service';
import { durableEmergingFocusId, durableReferenceHandleId } from '../conversational-focus/durable-focus-canonicalizer';
import type { FocusResolutionBinding } from '../conversational-focus/focus-resolution-binding';
import { FocusResolutionProviderError, type FocusResolutionProposal, type FocusResolutionProvider, type FocusResolutionRequest } from '../conversational-focus/focus-resolution-provider.types';
import { FOCUS_RESOLUTION_PROMPT_VERSION } from '../conversational-focus/focus-resolution-provider.config';
import { durableThreadId } from '../thread-establishment/durable-thread-canonicalizer';
import { THREAD_ESTABLISHMENT_PROMPT_VERSION } from '../thread-establishment/thread-establishment-provider.config';
import type { ThreadEstablishmentBinding } from '../thread-establishment/thread-establishment-binding';
import { type ThreadEstablishmentProposal, type ThreadEstablishmentProvider, type ThreadEstablishmentRequest } from '../thread-establishment/thread-establishment-provider.types';
import { StaleThreadIdentityContextError, type ThreadIdentityDossierPageRequest } from '../thread-lifecycle/conversation-thread-lifecycle-runtime.types';
import { durableThreadFocusBindingId } from '../thread-lifecycle/durable-thread-lifecycle-canonicalizer';
import { FakeThreadContinuityProvider } from '../thread-lifecycle/fake-thread-continuity.provider';
import type { ThreadContinuityBinding } from '../thread-lifecycle/thread-continuity-binding';
import type { ThreadContinuityProvider, ThreadContinuityResolutionProposal } from '../thread-lifecycle/thread-continuity-provider.types';
import type { ThreadIdentityDossier } from '../thread-lifecycle/thread-continuity.types';
import { ConversationSemanticEstablishmentService, interpretationWorstCaseMs, type SemanticEstablishmentWiring } from './conversation-semantic-establishment.service';
import { CognitionKnowledgeDiscardedError } from '../cognition/cognition-discard';
import type { ConversationSemanticRuntimeBoundary } from './conversation-semantic-runtime.repository';
import type { BackgroundPermitGate } from '../live-analysis/background-permits';
import { CALL_ANALYSIS_POLICY, CallAnalysisWorker, callAnalysisClaimBoundMs } from '../live-analysis/call-analysis.worker';
import type { CallAnalysisClaim, CallAnalysisStore } from '../live-analysis/call-analysis.repository';
import { DurableSemanticFrontierRecovery } from '../post-response-intelligence/durable-semantic-frontier-recovery';
import type { SupabaseServiceRoleApiService } from '../conversation/supabase-service-role-api.service';
import {
  CallHalfOrderError,
  ConversationSemanticIntegrityError,
  ConversationSemanticUnavailableError,
  type CallHalfWithFullSemanticChainResult,
  type CommitCallHalfWithFullSemanticChainRequest,
  type CommitFinalizedExchangeWithFullSemanticChainRequest,
  type ConversationSemanticRuntimeContext,
  type FinalizedExchangeWithFullSemanticChainResult,
  type IntegratedFullSemanticBatchSnapshot,
  type StoredLiveFocusTransition,
} from './conversation-semantic-runtime.types';
import { durableLiveFocusTransitionId } from './durable-live-focus-canonicalizer';
import { buildInterpretationRequest } from '../interpretation/interpretation-request-builder';
import type { InterpretationContextInput, InterpretationRuntime, InterpretedItem } from '../interpretation/interpretation-runtime';
import { validateInterpretation } from '../interpretation/interpretation-validator';
import { InterpretationProviderError, type InterpretationProposal, type InterpretationRequest, type UnitReadingProposal } from '../interpretation/interpretation.types';
import { LIVE_FOCUS_REDUCER_VERSION, type EffectiveLiveFocus } from './live-focus.types';

const SESSION = '33333333-3333-4333-8333-333333333333';
const USER = '44444444-4444-4444-8444-444444444444';
const USER_TURN = '11111111-1111-4111-8111-111111111111';
const ASSISTANT_TURN = '22222222-2222-4222-8222-222222222222';
const USER_CONTENT = 'أحمد بقى بيقلقني. المدير بتاع أحمد كمان بقى غريب.';
const ASSISTANT_CONTENT = 'تقصد إن أحمد اتغير؟ وإمتى؟';
const U1 = 'أحمد بقى بيقلقني.';
const U2 = 'المدير بتاع أحمد كمان بقى غريب.';
const A1 = 'تقصد إن أحمد اتغير؟';
const A2 = 'وإمتى؟';
const USER_BATCH = automaticCommitBatchId(USER_TURN);
const ASSISTANT_BATCH = automaticCommitBatchId(ASSISTANT_TURN);

const points = (value: string) => Array.from(value);
const spanOf = (content: string, excerpt: string) => {
  const source = points(content);
  const needle = points(excerpt);
  for (let start = 0; start + needle.length <= source.length; start += 1) {
    if (needle.every((ch, offset) => source[start + offset] === ch)) return { start, end: start + needle.length };
  }
  throw new Error(`fixture excerpt not found: ${excerpt}`);
};
const unitId = (batch: string, index: number, content: string, excerpt: string) =>
  automaticCommitUnitId(batch, { index, spanStart: spanOf(content, excerpt).start, spanEnd: spanOf(content, excerpt).end });
const U1_ID = unitId(USER_BATCH, 0, USER_CONTENT, U1);
const U2_ID = unitId(USER_BATCH, 1, USER_CONTENT, U2);
const A1_ID = unitId(ASSISTANT_BATCH, 0, ASSISTANT_CONTENT, A1);
const A2_ID = unitId(ASSISTANT_BATCH, 1, ASSISTANT_CONTENT, A2);

/** The durable identities the canonicalizers derive for this exact scenario. */
const F_AHMED = durableEmergingFocusId(SESSION, U1_ID);
const T_AHMED = durableThreadId(USER, F_AHMED);
const F_MANAGER = durableEmergingFocusId(SESSION, U2_ID);
const T_MANAGER = durableThreadId(USER, F_MANAGER);
const H_AHMED = durableReferenceHandleId(SESSION, U1_ID, 0);
const OLD_SESSION = '55555555-5555-4555-8555-555555555555';
const OLD_CU = '66666666-6666-4666-8666-666666666666';
const T_OLD_AHMED = '77777777-7777-5777-8777-777777777777';
const T_OLD_BROTHER = '88888888-8888-5888-8888-888888888888';
const dossierOf = (threadId: string, surface = 'أحمد'): ThreadIdentityDossier => ({
  threadId, identityEvidence: [{ sessionId: OLD_SESSION, cuId: OLD_CU, exactSurface: surface, committedCuText: `${surface} نفسه بدأ يقلقني.`, sourceRole: 'USER' }],
});
const NONE: EffectiveLiveFocus = { kind: 'NONE' };
const emerging = (id: string): EffectiveLiveFocus => ({ kind: 'EMERGING', emergingFocusId: id });
const thread = (id: string): EffectiveLiveFocus => ({ kind: 'THREAD', threadId: id });

function turn(overrides: Partial<ConversationTurn> = {}): ConversationTurn {
  return {
    id: USER_TURN, session_id: SESSION, role: 'USER', status: 'COMPLETED', content: USER_CONTENT,
    processing_path: 'FAST', routing_reason: 'RUNTIME_ROUTING_V2_FAST_DEFAULT', source_turn_id: null,
    idempotency_key: null, created_at: 'now', updated_at: 'now', completed_at: 'now',
    ...overrides,
  };
}
const userTurn = turn();
const assistantTurn = turn({ id: ASSISTANT_TURN, role: 'ASSISTANT', content: ASSISTANT_CONTENT, source_turn_id: USER_TURN });
const exchange: OrchestratedTurnResult = { userTurn, assistantTurn };

class RoleScriptedSegmentation implements CuSegmentationProvider {
  readonly requests: CuSegmentationRequest[] = [];
  constructor(private readonly script: { USER: readonly SourceAnchor[] | CuSegmentationProviderError; ASSISTANT: readonly SourceAnchor[] | CuSegmentationProviderError }) {}
  async propose(request: CuSegmentationRequest): Promise<{ units: readonly SourceAnchor[] }> {
    this.requests.push(request);
    const answer = this.script[request.sourceRole];
    if (answer instanceof CuSegmentationProviderError) throw answer;
    return { units: answer };
  }
}
const SEGMENTS = {
  USER: [{ text: U1, occurrence: 1 }, { text: U2, occurrence: 1 }],
  ASSISTANT: [{ text: A1, occurrence: 1 }, { text: A2, occurrence: 1 }],
} as const;
const NO_SEGMENTS = { USER: [], ASSISTANT: [] } as const;

class RecordingFocusProvider implements FocusResolutionProvider {
  readonly requests: FocusResolutionRequest[] = [];
  constructor(private readonly answer: (request: FocusResolutionRequest) => FocusResolutionProposal | FocusResolutionProviderError) {}
  async propose(request: FocusResolutionRequest): Promise<FocusResolutionProposal> {
    this.requests.push(JSON.parse(JSON.stringify(request)) as FocusResolutionRequest);
    await new Promise((resolve) => setTimeout(resolve, 1));
    const answer = this.answer(request);
    if (answer instanceof FocusResolutionProviderError) throw answer;
    return answer;
  }
}
class RecordingThreadProvider implements ThreadEstablishmentProvider {
  readonly requests: ThreadEstablishmentRequest[] = [];
  constructor(private readonly answer: (request: ThreadEstablishmentRequest) => ThreadEstablishmentProposal) {}
  async propose(request: ThreadEstablishmentRequest): Promise<ThreadEstablishmentProposal> {
    this.requests.push(JSON.parse(JSON.stringify(request)) as ThreadEstablishmentRequest);
    await new Promise((resolve) => setTimeout(resolve, 1));
    return this.answer(request);
  }
}

const NO_FOCUS: FocusResolutionProposal = {
  functions: ['INFORM_REPORT'], sequencePosition: 'UNMARKED', targetCuId: null, references: [], claimAttributions: [],
  attention: { kind: 'NO_INDEPENDENT_FOCUS', existingFocusCandidateId: null, groundingAnchor: null, reason: 'INCIDENTAL_OR_SUBORDINATE' },
};
const AHMED_REF = { anchor: { text: 'أحمد', occurrence: 1 }, state: 'RESOLVED', resolvedHandleId: `${PREPARED_ID_PREFIX}reference:${U1_ID}:0`, candidateHandleIds: [], newReference: false } as const;
/**
 * USER CU1 starts Ahmed's focus; USER CU2 explicitly shifts to the manager;
 * ASSISTANT CU1 attends Ahmed (a return); ASSISTANT CU2 has no independent
 * focus. The T-03B3 scenario, unchanged.
 */
const FOCUS_SCENARIO = (request: FocusResolutionRequest): FocusResolutionProposal => {
  if (request.currentCu.cuId === U1_ID) {
    return {
      ...NO_FOCUS,
      references: [{ anchor: { text: 'أحمد', occurrence: 1 }, state: 'RESOLVED', resolvedHandleId: null, candidateHandleIds: [], newReference: true }],
      attention: { kind: 'START_NEW_FOCUS', existingFocusCandidateId: null, groundingAnchor: { text: 'أحمد', occurrence: 1 }, reason: 'DIRECT_SUBJECT' },
    };
  }
  if (request.currentCu.cuId === U2_ID) {
    return {
      ...NO_FOCUS, functions: ['INFORM_REPORT', 'FOCUS_SHIFT'],
      references: [{ anchor: { text: 'المدير', occurrence: 1 }, state: 'RESOLVED', resolvedHandleId: null, candidateHandleIds: [], newReference: true }, AHMED_REF],
      attention: { kind: 'START_NEW_FOCUS', existingFocusCandidateId: null, groundingAnchor: { text: 'المدير', occurrence: 1 }, reason: 'EXPLICIT_FOCUS_SHIFT' },
    };
  }
  if (request.currentCu.cuId === A1_ID) {
    return {
      ...NO_FOCUS, functions: ['ASK'], sequencePosition: 'RESPONSIVE', targetCuId: U1_ID,
      references: [AHMED_REF],
      attention: { kind: 'ATTEND_EXISTING_FOCUS', existingFocusCandidateId: `${PREPARED_ID_PREFIX}focus:${U1_ID}`, groundingAnchor: null, reason: 'DIRECT_REQUEST_OR_QUESTION' },
    };
  }
  return NO_FOCUS;
};
/** The same scenario, but the assistant's LAST CU is a committed FOCUS_SHIFT with no replacement and no anchoring target. */
const DEPARTURE_SCENARIO = (request: FocusResolutionRequest): FocusResolutionProposal => {
  if (request.currentCu.cuId === A2_ID) {
    return { ...NO_FOCUS, functions: ['ASK', 'FOCUS_SHIFT'], attention: NO_FOCUS.attention };
  }
  return FOCUS_SCENARIO(request);
};
/** The departure CU points at U1 (Ahmed's own focus), so it anchors to the prior LF and LF stays. */
const ANCHORED_DEPARTURE_SCENARIO = (request: FocusResolutionRequest): FocusResolutionProposal => {
  if (request.currentCu.cuId === A2_ID) {
    return { ...NO_FOCUS, functions: ['ASK', 'FOCUS_SHIFT'], sequencePosition: 'RESPONSIVE', targetCuId: U1_ID, attention: NO_FOCUS.attention };
  }
  return FOCUS_SCENARIO(request);
};
/** A local clarification with a FOCUS_SHIFT function never clears LF. */
const CLARIFICATION_SCENARIO = (request: FocusResolutionRequest): FocusResolutionProposal => {
  if (request.currentCu.cuId === A2_ID) {
    return { ...NO_FOCUS, functions: ['ASK', 'FOCUS_SHIFT'], attention: { ...NO_FOCUS.attention, reason: 'LOCAL_CLARIFICATION_OR_CORRECTION' } };
  }
  return FOCUS_SCENARIO(request);
};
const THREAD_SCENARIO = (request: ThreadEstablishmentRequest): ThreadEstablishmentProposal => {
  if (request.currentCu.cuId === U1_ID) {
    return { decision: 'ESTABLISH_THREAD', path: 'TE-01', evidenceCuIds: [U1_ID], explicitSelectionAnchor: { text: 'أحمد', occurrence: 1 } };
  }
  if (request.currentCu.cuId === U2_ID) {
    return { decision: 'ESTABLISH_THREAD', path: 'TE-01', evidenceCuIds: [U2_ID], explicitSelectionAnchor: { text: 'المدير', occurrence: 1 } };
  }
  return { decision: 'NO_ESTABLISHMENT', path: null, evidenceCuIds: [], explicitSelectionAnchor: null };
};
const NO_THREAD = (): ThreadEstablishmentProposal => ({ decision: 'NO_ESTABLISHMENT', path: null, evidenceCuIds: [], explicitSelectionAnchor: null });
const DISTINCT: ThreadContinuityResolutionProposal = { decision: 'DISTINCT_NEW', threadId: null, candidateThreadIds: [], currentEvidenceReferenceIndexes: [], priorEvidenceRefs: [] };
const bindOld = (threadId: string): ThreadContinuityResolutionProposal => ({ decision: 'BIND_EXISTING', threadId, candidateThreadIds: [], currentEvidenceReferenceIndexes: [0], priorEvidenceRefs: [{ cuId: OLD_CU, exactSurface: 'أحمد' }] });

const segmentationBinding = (provider: CuSegmentationProvider): CuSegmentationBinding => ({ provider, providerName: 'OPENAI', providerModel: 'gpt-5-mini' });
const focusBinding = (provider: FocusResolutionProvider): FocusResolutionBinding => ({ provider, providerName: 'OPENAI', providerModel: 'gpt-5-mini' });
const threadBinding = (provider: ThreadEstablishmentProvider): ThreadEstablishmentBinding => ({ provider, providerName: 'OPENAI', providerModel: 'gpt-5-mini' });
const continuityBinding = (provider: ThreadContinuityProvider): ThreadContinuityBinding => ({ provider, providerName: 'OPENAI', providerModel: 'gpt-5-mini' });

const EMPTY_CONTEXT: ConversationSemanticRuntimeContext = {
  sessionId: SESSION, token: { currentSp: null, sameSpEventSequence: 0 },
  priorContext: { priorCus: [], referenceHandles: [], focusCandidates: [], currentFocusCandidateId: null },
  priorFocusSemantics: [], focusAttentionHistory: [], establishedThreadBindings: [],
  worldThreadIdentityVersion: 0, sessionFocusThreadBindings: [], sessionThreadLifecycleHistory: [],
  currentLiveFocus: NONE, currentLiveFocusSp: null,
};
const absent = (overrides: Partial<IntegratedFullSemanticBatchSnapshot> = {}): IntegratedFullSemanticBatchSnapshot => ({
  batch_exists: false, committed_unit_count: 0, units: [], commit_event: null, source_frontier: 0, live_head: null,
  focus_batch_exists: false, focus_semantic_count: 0, focus_attention_count: 0, focus_complete: false,
  thread_capture_state: 'ABSENT', thread_batch_exists: false, thread_unit_count: 0, thread_establishment_count: 0,
  thread_semantic_capture_state: 'ABSENT', thread_semantic_batch_exists: false, thread_semantic_unit_count: 0, continuity_binding_count: 0, lifecycle_transition_count: 0,
  full_semantic_capture_state: 'ABSENT', live_focus_batch_exists: false, live_focus_unit_count: 0, live_focus_transition_count: 0,
  live_focus_transitions: [], session_live_focus: NONE, session_live_focus_sp: null,
  ...overrides,
});
function unit(batchId: string, index: number, sp: number, role: 'USER' | 'ASSISTANT', spanStart = index * 10, spanEnd = index * 10 + 5): CommittedConversationUnit {
  return {
    id: automaticCommitUnitId(batchId, { index, spanStart, spanEnd }), user_id: USER, session_id: SESSION,
    source_turn_id: role === 'USER' ? USER_TURN : ASSISTANT_TURN, commit_batch_id: batchId, source_role: role, speaker_state: 'RESOLVED',
    source_modality: 'TEXT', ordinal_within_turn: index, source_span_start: spanStart, source_span_end: spanEnd,
    committed_text: 'x'.repeat(spanEnd - spanStart), source_content_sha256: 'deadbeef', session_position: sp, created_at: 'now',
  };
}
function complete(batchId: string, role: 'USER' | 'ASSISTANT', firstSp: number, count: number, liveHead: number | null, overrides: Partial<IntegratedFullSemanticBatchSnapshot> = {}): IntegratedFullSemanticBatchSnapshot {
  const units = Array.from({ length: count }, (_v, index) => unit(batchId, index, firstSp + index, role));
  return {
    batch_exists: true, committed_unit_count: count, units,
    commit_event: count === 0 ? null : { commit_batch_id: batchId, user_id: USER, session_id: SESSION, source_turn_id: role === 'USER' ? USER_TURN : ASSISTANT_TURN, first_sp: firstSp, last_sp: firstSp + count - 1, unit_count: count, created_at: 'now' },
    source_frontier: count * 10, live_head: liveHead,
    focus_batch_exists: true, focus_semantic_count: count, focus_attention_count: count, focus_complete: true,
    thread_capture_state: 'COMPLETE', thread_batch_exists: true, thread_unit_count: count, thread_establishment_count: 0,
    thread_semantic_capture_state: 'COMPLETE', thread_semantic_batch_exists: true, thread_semantic_unit_count: count, continuity_binding_count: 0, lifecycle_transition_count: 0,
    full_semantic_capture_state: 'COMPLETE', live_focus_batch_exists: true, live_focus_unit_count: count, live_focus_transition_count: 0,
    live_focus_transitions: [], session_live_focus: NONE, session_live_focus_sp: null,
    ...overrides,
  };
}

interface Harness {
  snapshots: (batchId: string, call: number) => IntegratedFullSemanticBatchSnapshot;
  contexts: (call: number) => ConversationSemanticRuntimeContext;
  dossiers: (request: ThreadIdentityDossierPageRequest, call: number) => readonly ThreadIdentityDossier[];
  commit: (request: CommitFinalizedExchangeWithFullSemanticChainRequest, call: number) => Promise<FinalizedExchangeWithFullSemanticChainResult>;
}
/** The default fake coordinator: it derives the delivery facts from the request exactly as the 0071 coordinator would. */
function defaultCommit(request: CommitFinalizedExchangeWithFullSemanticChainRequest): FinalizedExchangeWithFullSemanticChainResult {
  const u = request.userUnits.length;
  const a = request.assistantUnits.length;
  const lfUnits = [...request.userLiveFocusUnits, ...request.assistantLiveFocusUnits];
  const transitions: StoredLiveFocusTransition[] = [];
  let liveFocus: EffectiveLiveFocus = NONE;
  let liveFocusSp: number | null = null;
  lfUnits.forEach((payload, index) => {
    if (!payload.transition) return;
    liveFocus = payload.effective_kind === 'NONE' ? NONE : payload.effective_kind === 'EMERGING' ? emerging(payload.effective_ref as string) : thread(payload.effective_ref as string);
    liveFocusSp = index + 1;
    transitions.push({ sessionPosition: index + 1, to: liveFocus });
  });
  return {
    live_head: u + a === 0 ? null : u + a,
    same_sp_event_sequence: u + a === 0 ? 0 : transitions.length > 0 ? 3 : 2,
    world_thread_identity_version: request.expectedWorldThreadIdentityVersion,
    live_focus: liveFocus, live_focus_sp: liveFocusSp, live_focus_transitions: transitions,
    user_units: request.userUnits.map((p, i) => unit(request.userBatchId, i, i + 1, 'USER', p.spanStart, p.spanEnd)),
    assistant_units: request.assistantUnits.map((p, i) => unit(request.assistantBatchId, i, u + i + 1, 'ASSISTANT', p.spanStart, p.spanEnd)),
    user_event: u === 0 ? null : { commit_batch_id: request.userBatchId, user_id: USER, session_id: SESSION, source_turn_id: USER_TURN, first_sp: 1, last_sp: u, unit_count: u, created_at: 'now' },
    assistant_event: a === 0 ? null : { commit_batch_id: request.assistantBatchId, user_id: USER, session_id: SESSION, source_turn_id: ASSISTANT_TURN, first_sp: u + 1, last_sp: u + a, unit_count: a, created_at: 'now' },
  };
}
function harness(overrides: Partial<Harness> = {}) {
  const calls: string[] = [];
  let snapshotCalls = 0;
  let contextCalls = 0;
  let dossierCalls = 0;
  let commitCalls = 0;
  const commitRequests: CommitFinalizedExchangeWithFullSemanticChainRequest[] = [];
  const dossierRequests: ThreadIdentityDossierPageRequest[] = [];
  const readIntegratedBatchSnapshot = jest.fn(async ({ batchId }: { batchId: string }) => {
    calls.push(`snapshot:${batchId === USER_BATCH ? 'USER' : 'ASSISTANT'}`);
    snapshotCalls += 1;
    return (overrides.snapshots ?? (() => absent()))(batchId, Math.ceil(snapshotCalls / 2));
  });
  const readRuntimeContext = jest.fn(async () => {
    calls.push('context');
    contextCalls += 1;
    return (overrides.contexts ?? (() => EMPTY_CONTEXT))(contextCalls);
  });
  const readIdentityDossierPage = jest.fn(async (request: ThreadIdentityDossierPageRequest) => {
    calls.push('dossiers');
    dossierCalls += 1;
    dossierRequests.push(request);
    return (overrides.dossiers ?? (() => []))(request, dossierCalls);
  });
  const commitFinalizedExchangeWithFullSemanticChain = jest.fn(async (request: CommitFinalizedExchangeWithFullSemanticChainRequest) => {
    calls.push('commit');
    commitCalls += 1;
    commitRequests.push(request);
    return (overrides.commit ?? (async (r) => defaultCommit(r)))(request, commitCalls);
  });
  const boundary: ConversationSemanticRuntimeBoundary = { readIntegratedBatchSnapshot, readRuntimeContext, readIdentityDossierPage, commitFinalizedExchangeWithFullSemanticChain };
  return { boundary, calls, commitRequests, dossierRequests, readIntegratedBatchSnapshot, readRuntimeContext, readIdentityDossierPage, commitFinalizedExchangeWithFullSemanticChain };
}
function build(
  h = harness(),
  segmentation = new RoleScriptedSegmentation(SEGMENTS),
  focus = new RecordingFocusProvider(FOCUS_SCENARIO),
  threadProvider = new RecordingThreadProvider(THREAD_SCENARIO),
  continuity = FakeThreadContinuityProvider.nominatingAll(DISTINCT),
) {
  const segmentationFactory = jest.fn(() => segmentationBinding(segmentation));
  const focusFactory = jest.fn(() => focusBinding(focus));
  const threadFactory = jest.fn(() => threadBinding(threadProvider));
  const continuityFactory = jest.fn(() => continuityBinding(continuity));
  const service = new ConversationSemanticEstablishmentService(h.boundary, segmentationFactory, focusFactory, threadFactory, continuityFactory);
  return { service, h, segmentation, focus, thread: threadProvider, continuity, segmentationFactory, focusFactory, threadFactory, continuityFactory };
}
const rejection = async (promise: Promise<unknown>) => {
  try { await promise; } catch (error) { return error; }
  throw new Error('expected a rejection');
};
const integrity = async (promise: Promise<unknown>) => {
  const error = await rejection(promise);
  expect(error).toBeInstanceOf(ConversationSemanticIntegrityError);
  return (error as ConversationSemanticIntegrityError).reason;
};
const unavailable = async (promise: Promise<unknown>) => {
  const error = await rejection(promise);
  expect(error).toBeInstanceOf(ConversationSemanticUnavailableError);
  return (error as ConversationSemanticUnavailableError).reason;
};
const providerCounts = (b: ReturnType<typeof build>) => [b.segmentation.requests.length, b.focus.requests.length, b.thread.requests.length, b.continuity.screeningRequests.length, b.continuity.resolutionRequests.length];
const lfOf = (request: CommitFinalizedExchangeWithFullSemanticChainRequest) =>
  [...request.userLiveFocusUnits, ...request.assistantLiveFocusUnits].map((u) => [u.unit_id, u.effective_kind, u.effective_ref, u.transition, u.reason_code]);
const worldWithOldAhmed = (extra: readonly ThreadIdentityDossier[] = []) => harness({
  contexts: () => ({ ...EMPTY_CONTEXT, worldThreadIdentityVersion: 3 }),
  dossiers: () => [dossierOf(T_OLD_AHMED), ...extra].sort((a, b) => (a.threadId < b.threadId ? -1 : 1)),
});
const focusStale = () => new StaleConversationalFocusContextError();
const identityStale = () => new StaleThreadIdentityContextError();
const live = (result: OrchestratedTurnResult) => result.temporal as ConversationLiveDelivery;

describe('relation gate, replay and FINAL capture-state gate (cases 52-58)', () => {
  it('52. an invalid finalized relation costs zero providers, zero reads and zero writes; the direct boundary refuses it first and outside the try', async () => {
    for (const bad of [
      turn({ id: ASSISTANT_TURN, role: 'ASSISTANT', source_turn_id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' }),
      turn({ id: ASSISTANT_TURN, role: 'USER', source_turn_id: USER_TURN }),
      turn({ id: ASSISTANT_TURN, role: 'ASSISTANT', session_id: OLD_SESSION, source_turn_id: USER_TURN }),
      turn({ id: ASSISTANT_TURN, role: 'ASSISTANT', source_turn_id: USER_TURN, status: 'GENERATING' as never }),
    ]) {
      const b = build();
      expect(await integrity(b.service.establishExchange(USER, userTurn, bad))).toBe('INVALID_FINALIZED_EXCHANGE_RELATION');
      expect(b.h.calls).toEqual([]);
      expect(providerCounts(b)).toEqual([0, 0, 0, 0, 0]);
      expect([b.segmentationFactory, b.focusFactory, b.threadFactory, b.continuityFactory].every((f) => f.mock.calls.length === 0)).toBe(true);
      const error = await rejection(b.service.establishExchange(USER, userTurn, bad));
      expect(error).not.toBeInstanceOf(ConversationSemanticUnavailableError);
    }
    const { service } = build();
    const pending = { userTurn, assistantTurn: turn({ id: ASSISTANT_TURN, role: 'ASSISTANT', status: 'GENERATING' as never, source_turn_id: USER_TURN }) };
    expect(await service.establish(USER, pending)).toBe(pending);
    expect(await service.establish(USER, { userTurn })).toEqual({ userTurn });
  });

  it('53. COMPLETE + COMPLETE at the FINAL layer is canonical replay: stored LH, LF and transitions, zero providers, zero context, zero dossiers', async () => {
    const b = build(harness({
      snapshots: (batchId) => batchId === USER_BATCH
        ? complete(USER_BATCH, 'USER', 1, 2, 4, { live_focus_transition_count: 2, live_focus_transitions: [{ sessionPosition: 1, to: thread(T_AHMED) }, { sessionPosition: 2, to: thread(T_MANAGER) }], session_live_focus: thread(T_AHMED), session_live_focus_sp: 3 })
        : complete(ASSISTANT_BATCH, 'ASSISTANT', 3, 2, 4, { live_focus_transition_count: 1, live_focus_transitions: [{ sessionPosition: 3, to: thread(T_AHMED) }], session_live_focus: thread(T_AHMED), session_live_focus_sp: 3 }),
    }));
    const result = await b.service.establish(USER, exchange);
    expect(result.temporal).toEqual({
      liveHead: 4,
      liveFocus: { kind: 'THREAD', threadId: T_AHMED },
      committedEvents: [
        expect.objectContaining({ type: 'CONVERSATIONAL_UNITS_COMMITTED', version: 1, firstSp: 1, lastSp: 2, unitCount: 2, sourceTurnId: USER_TURN }),
        expect.objectContaining({ firstSp: 3, lastSp: 4, unitCount: 2, sourceTurnId: ASSISTANT_TURN }),
      ],
      liveFocusTransitions: [
        { type: 'LIVE_FOCUS_TRANSITION', version: 1, sessionId: SESSION, atSp: 1, value: { kind: 'THREAD', threadId: T_AHMED } },
        { type: 'LIVE_FOCUS_TRANSITION', version: 1, sessionId: SESSION, atSp: 2, value: { kind: 'THREAD', threadId: T_MANAGER } },
        { type: 'LIVE_FOCUS_TRANSITION', version: 1, sessionId: SESSION, atSp: 3, value: { kind: 'THREAD', threadId: T_AHMED } },
      ],
    });
    expect(providerCounts(b)).toEqual([0, 0, 0, 0, 0]);
    expect(b.h.calls).toEqual(['snapshot:USER', 'snapshot:ASSISTANT']);
    expect([b.segmentationFactory, b.focusFactory, b.threadFactory, b.continuityFactory].every((f) => f.mock.calls.length === 0)).toBe(true);
  });

  it('54. a committed zero-CU pair that is FINAL-complete replays with zero providers and LF NONE', async () => {
    const b = build(harness({ snapshots: (batchId) => complete(batchId, batchId === USER_BATCH ? 'USER' : 'ASSISTANT', 1, 0, null) }));
    expect((await b.service.establish(USER, exchange)).temporal).toEqual({ liveHead: null, liveFocus: { kind: 'NONE' }, committedEvents: [], liveFocusTransitions: [] });
    expect(providerCounts(b)).toEqual([0, 0, 0, 0, 0]);
  });

  it('55. one canonical half and one absent half fails closed before any provider', async () => {
    const b = build(harness({ snapshots: (batchId) => batchId === USER_BATCH ? complete(USER_BATCH, 'USER', 1, 2, 2) : absent() }));
    expect(await integrity(b.service.establishExchange(USER, userTurn, assistantTurn))).toBe('PARTIAL_INTEGRATED_EXCHANGE');
    expect(providerCounts(b)).toEqual([0, 0, 0, 0, 0]);
    expect(b.h.readRuntimeContext).not.toHaveBeenCalled();
  });

  it('56. every PARTIAL shape - legacy T-03A2-only, B1-only, B2-only, B3-only (0070 COMPLETE without 0071), corrupt LF - fails closed before providers and is never upgraded', async () => {
    for (const partial of [
      { full_semantic_capture_state: 'PARTIAL' as const, thread_semantic_capture_state: 'PARTIAL' as const, thread_capture_state: 'PARTIAL' as const, focus_batch_exists: false, focus_semantic_count: 0, focus_attention_count: 0, focus_complete: false, thread_batch_exists: false, thread_unit_count: 0, thread_semantic_batch_exists: false, thread_semantic_unit_count: 0, live_focus_batch_exists: false, live_focus_unit_count: 0 },
      { full_semantic_capture_state: 'PARTIAL' as const, thread_semantic_capture_state: 'PARTIAL' as const, thread_capture_state: 'PARTIAL' as const, thread_batch_exists: false, thread_unit_count: 0, thread_semantic_batch_exists: false, thread_semantic_unit_count: 0, live_focus_batch_exists: false, live_focus_unit_count: 0 },
      { full_semantic_capture_state: 'PARTIAL' as const, thread_semantic_capture_state: 'PARTIAL' as const, thread_semantic_batch_exists: false, thread_semantic_unit_count: 0, live_focus_batch_exists: false, live_focus_unit_count: 0 },
      { full_semantic_capture_state: 'PARTIAL' as const, live_focus_batch_exists: false, live_focus_unit_count: 0 },
      { full_semantic_capture_state: 'PARTIAL' as const },
    ]) {
      const b = build(harness({ snapshots: (batchId) => batchId === USER_BATCH ? complete(USER_BATCH, 'USER', 1, 2, 4, partial) : complete(ASSISTANT_BATCH, 'ASSISTANT', 3, 2, 4) }));
      expect(await integrity(b.service.establishExchange(USER, userTurn, assistantTurn))).toBe('INCOMPLETE_FULL_SEMANTIC_CAPTURE');
      expect(providerCounts(b)).toEqual([0, 0, 0, 0, 0]);
      expect(b.h.commitFinalizedExchangeWithFullSemanticChain).not.toHaveBeenCalled();
    }
  });

  it('57. a canonical replay whose stored delivery is incoherent fails closed rather than being served', async () => {
    for (const [override, bothHalves, reason] of [
      [{ live_head: 1 }, true, 'LIVE_HEAD_NOT_ESTABLISHED'],
      [{ commit_event: null }, false, 'COMMITTED_WITHOUT_DELIVERY_EVENT'],
      [{ commit_event: { commit_batch_id: USER_BATCH, user_id: USER, session_id: SESSION, source_turn_id: USER_TURN, first_sp: 1, last_sp: 9, unit_count: 2, created_at: 'now' } }, false, 'DELIVERY_RANGE_MISMATCH'],
      [{ live_focus_transition_count: 1, live_focus_transitions: [{ sessionPosition: 9, to: thread(T_AHMED) }], session_live_focus: thread(T_AHMED), session_live_focus_sp: 9 }, false, 'LIVE_FOCUS_DELIVERY_MISMATCH'],
      [{ live_focus_transition_count: 1, live_focus_transitions: [{ sessionPosition: 2, to: thread(T_AHMED) }], session_live_focus: thread(T_AHMED), session_live_focus_sp: 1 }, false, 'LIVE_FOCUS_DELIVERY_MISMATCH'],
    ] as const) {
      const b = build(harness({
        snapshots: (batchId) => batchId === USER_BATCH ? complete(USER_BATCH, 'USER', 1, 2, 4, override) : complete(ASSISTANT_BATCH, 'ASSISTANT', 3, 2, 4, bothHalves ? override : {}),
      }));
      expect(await integrity(b.service.establishExchange(USER, userTurn, assistantTurn))).toBe(reason);
    }
  });

  it('58. establish() wraps every failure as a retryable service-unavailable response, naming integrity separately, and never touches the turns', async () => {
    const partial = build(harness({ snapshots: (batchId) => batchId === USER_BATCH ? complete(USER_BATCH, 'USER', 1, 2, 2) : absent() }));
    const error = await rejection(partial.service.establish(USER, exchange));
    expect(error).toBeInstanceOf(ServiceUnavailableException);
    expect((error as ServiceUnavailableException).message).toContain('integrity');
    const outage = build(harness(), new RoleScriptedSegmentation({ USER: new CuSegmentationProviderError('PROVIDER_ERROR'), ASSISTANT: SEGMENTS.ASSISTANT }));
    const outageError = await rejection(outage.service.establish(USER, exchange));
    expect(outageError).toBeInstanceOf(ServiceUnavailableException);
    expect((outageError as ServiceUnavailableException).message).toContain('unavailable');
    expect(JSON.stringify(exchange)).toBe(JSON.stringify({ userTurn, assistantTurn }));
  });
});

describe('the finalized-exchange FINAL chain with effective LF (cases 59-71)', () => {
  it('59. the whole chain runs in exactly one order with exactly one coordinator call, and LF costs no provider and no read', async () => {
    const b = build();
    await b.service.establish(USER, exchange);
    expect(b.h.calls).toEqual(['snapshot:USER', 'snapshot:ASSISTANT', 'context', 'dossiers', 'commit']);
    expect(b.h.commitFinalizedExchangeWithFullSemanticChain).toHaveBeenCalledTimes(1);
    expect(b.h.readRuntimeContext).toHaveBeenCalledTimes(1);
    expect(providerCounts(b)).toEqual([2, 4, 2, 0, 0]);
  });

  it('60. LF-01 / LF-03 / LF-02: a same-Moment promotion makes LF the new Thread, an explicit shift replaces it, a return restores it, and an unfocused CU leaves it unchanged', async () => {
    const b = build();
    const result = await b.service.establish(USER, exchange);
    const [request] = b.h.commitRequests;
    expect(lfOf(request)).toEqual([
      [U1_ID, 'THREAD', T_AHMED, true, 'NEW_INDEPENDENT_FOCUS'],
      [U2_ID, 'THREAD', T_MANAGER, true, 'FOCUS_REPLACEMENT'],
      [A1_ID, 'THREAD', T_AHMED, true, 'RETURN_TO_THREAD'],
      [A2_ID, 'THREAD', T_AHMED, false, null],
    ]);
    expect(request.userLiveFocusUnits[0].transition_event_id).toBe(durableLiveFocusTransitionId(SESSION, U1_ID, thread(T_AHMED)));
    expect(request.assistantLiveFocusUnits[1].transition_event_id).toBeNull();
    expect(request.lfReducerVersion).toBe(LIVE_FOCUS_REDUCER_VERSION);
    expect(result.temporal).toEqual({
      liveHead: 4,
      liveFocus: { kind: 'THREAD', threadId: T_AHMED },
      committedEvents: [expect.objectContaining({ firstSp: 1, lastSp: 2 }), expect.objectContaining({ firstSp: 3, lastSp: 4 })],
      liveFocusTransitions: [
        expect.objectContaining({ atSp: 1, value: { kind: 'THREAD', threadId: T_AHMED } }),
        expect.objectContaining({ atSp: 2, value: { kind: 'THREAD', threadId: T_MANAGER } }),
        expect.objectContaining({ atSp: 3, value: { kind: 'THREAD', threadId: T_AHMED } }),
      ],
    });
  });

  it('61. without a Thread layer the effective LF is the Emerging Focus itself; each explicit start replaces it', async () => {
    const b = build(harness(), new RoleScriptedSegmentation(SEGMENTS), new RecordingFocusProvider(FOCUS_SCENARIO), new RecordingThreadProvider(NO_THREAD));
    await b.service.establish(USER, exchange);
    expect(lfOf(b.h.commitRequests[0])).toEqual([
      [U1_ID, 'EMERGING', F_AHMED, true, 'NEW_INDEPENDENT_FOCUS'],
      [U2_ID, 'EMERGING', F_MANAGER, true, 'FOCUS_REPLACEMENT'],
      [A1_ID, 'EMERGING', F_AHMED, true, 'FOCUS_REPLACEMENT'],
      [A2_ID, 'EMERGING', F_AHMED, false, null],
    ]);
  });

  it('62. cross-Session continuity binds the reused Thread as LF at the same Moment; same-name ambiguity keeps LF at the Emerging Focus', async () => {
    const binding = new FakeThreadContinuityProvider(
      (request) => ({ possibleSameThreadIds: request.candidates.map((c) => c.threadId) }),
      (request) => request.currentCu.cuId === U1_ID ? bindOld(T_OLD_AHMED) : DISTINCT,
    );
    const bound = build(worldWithOldAhmed(), new RoleScriptedSegmentation(SEGMENTS), new RecordingFocusProvider(FOCUS_SCENARIO), new RecordingThreadProvider(THREAD_SCENARIO), binding);
    await bound.service.establish(USER, exchange);
    expect(lfOf(bound.h.commitRequests[0])[0]).toEqual([U1_ID, 'THREAD', T_OLD_AHMED, true, 'NEW_INDEPENDENT_FOCUS']);
    expect(lfOf(bound.h.commitRequests[0])[2]).toEqual([A1_ID, 'THREAD', T_OLD_AHMED, true, 'RETURN_TO_THREAD']);
    const ambiguous = new FakeThreadContinuityProvider(
      (request) => ({ possibleSameThreadIds: request.candidates.map((c) => c.threadId) }),
      (request) => request.currentCu.cuId === U1_ID
        ? { decision: 'AMBIGUOUS_EXISTING', threadId: null, candidateThreadIds: [T_OLD_BROTHER, T_OLD_AHMED], currentEvidenceReferenceIndexes: [], priorEvidenceRefs: [] }
        : DISTINCT,
    );
    const b = build(worldWithOldAhmed([dossierOf(T_OLD_BROTHER)]), new RoleScriptedSegmentation(SEGMENTS), new RecordingFocusProvider(FOCUS_SCENARIO), new RecordingThreadProvider(THREAD_SCENARIO), ambiguous);
    await b.service.establish(USER, exchange);
    expect(lfOf(b.h.commitRequests[0])[0]).toEqual([U1_ID, 'EMERGING', F_AHMED, true, 'NEW_INDEPENDENT_FOCUS']);
  });

  it('63. LF-04 + R1-01: a committed FOCUS_SHIFT with no replacement clears an Emerging LF; it never departs a Thread the frozen B3 lifecycle leaves ACTIVE at that same Moment', async () => {
    // Emerging prior (no Thread layer): the departure lands at A2 and nowhere earlier.
    const emerging = build(harness(), new RoleScriptedSegmentation(SEGMENTS), new RecordingFocusProvider(DEPARTURE_SCENARIO), new RecordingThreadProvider(NO_THREAD));
    const departed = await emerging.service.establish(USER, exchange);
    expect(lfOf(emerging.h.commitRequests[0])[3]).toEqual([A2_ID, 'NONE', null, true, 'STABLE_DEPARTURE_NO_REPLACEMENT']);
    expect(lfOf(emerging.h.commitRequests[0]).slice(0, 3).map((u) => u[1])).toEqual(['EMERGING', 'EMERGING', 'EMERGING']);
    expect(live(departed).liveFocus).toEqual({ kind: 'NONE' });
    expect(live(departed).liveFocusTransitions.at(-1)).toEqual(expect.objectContaining({ atSp: 4, value: { kind: 'NONE' } }));
    // Thread prior: the same CU is not "away" for the frozen B3 reducer (no lifecycle transition, Ahmed stays ACTIVE),
    // so the canonical chain keeps LF = THREAD(ahmed). The contradictory pair is never authored.
    const b = build(harness(), new RoleScriptedSegmentation(SEGMENTS), new RecordingFocusProvider(DEPARTURE_SCENARIO));
    const result = await b.service.establish(USER, exchange);
    const [request] = b.h.commitRequests;
    expect(request.assistantLifecycleUnits[1]).toMatchObject({ unit_id: A2_ID, outcome: 'NO_THREAD_ACTION', lifecycle_transitions: [] });
    expect(lfOf(request)[3]).toEqual([A2_ID, 'THREAD', T_AHMED, false, null]);
    expect(live(result).liveFocus).toEqual({ kind: 'THREAD', threadId: T_AHMED });
    expect(live(result).liveFocusTransitions).toHaveLength(3);
    expect(JSON.stringify(request.assistantLiveFocusUnits).includes('STABLE_DEPARTURE_NO_REPLACEMENT')).toBe(false);
  });

  it('64. LF-04 is conservative: a shift anchored to the prior LF, or a local clarification, never clears LF', async () => {
    for (const scenario of [ANCHORED_DEPARTURE_SCENARIO, CLARIFICATION_SCENARIO]) {
      const b = build(harness(), new RoleScriptedSegmentation(SEGMENTS), new RecordingFocusProvider(scenario));
      const result = await b.service.establish(USER, exchange);
      expect(lfOf(b.h.commitRequests[0])[3]).toEqual([A2_ID, 'THREAD', T_AHMED, false, null]);
      expect(live(result).liveFocus).toEqual({ kind: 'THREAD', threadId: T_AHMED });
      expect(live(result).liveFocusTransitions).toHaveLength(3);
    }
  });

  it('65. the prior LF of the first CU is the context\'s current LF, and an earlier same-exchange LF is the prior LF of every later CU', async () => {
    const PRIOR_F = 'cccccccc-cccc-4ccc-8ccc-ccccccccccc1';
    const PRIOR_T = durableThreadId(USER, PRIOR_F);
    const PRIOR_CU = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1';
    const PRIOR_H = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1';
    const context: ConversationSemanticRuntimeContext = {
      ...EMPTY_CONTEXT, token: { currentSp: 1, sameSpEventSequence: 3 }, worldThreadIdentityVersion: 1,
      priorContext: {
        priorCus: [{ cuId: PRIOR_CU, sourceTurnId: '99999999-9999-4999-8999-999999999991', sourceRole: 'USER', committedText: 'الشغل بقى ضاغط.', ordinalWithinTurn: 0, functions: ['INFORM_REPORT'], sequencePosition: 'UNMARKED', targetCuId: null }],
        referenceHandles: [{ handleId: PRIOR_H, grounding: [{ cuId: PRIOR_CU, exactSurface: 'الشغل' }] }],
        focusCandidates: [{ focusCandidateId: PRIOR_F, groundingHandleIds: [PRIOR_H], priorGroundingCuIds: [PRIOR_CU] }],
        currentFocusCandidateId: PRIOR_F,
      },
      priorFocusSemantics: [{ unit_id: PRIOR_CU, functions: ['INFORM_REPORT'], sequence_position: 'UNMARKED', target_cu_id: null, claim_attributions: [],
        references: [{ reference_index: 0, anchor_text: 'الشغل', anchor_occurrence: 1, span_start: 0, span_end: 5, state: 'RESOLVED', resolved_handle_id: PRIOR_H, creates_handle: true, candidate_handle_ids: [] }],
        attention: { kind: 'START_NEW_FOCUS', reason: 'DIRECT_SUBJECT', emerging_focus_id: PRIOR_F, creates_focus: true, grounding_reference_index: 0 } }],
      focusAttentionHistory: [{ cuId: PRIOR_CU, attentionKind: 'START_NEW_FOCUS', attentionReason: 'DIRECT_SUBJECT', emergingFocusId: PRIOR_F }],
      establishedThreadBindings: [{ threadId: PRIOR_T, emergingFocusId: PRIOR_F, establishedCuId: PRIOR_CU, establishedSp: 1 }],
      sessionFocusThreadBindings: [{ bindingId: durableThreadFocusBindingId(SESSION, PRIOR_F, PRIOR_T), threadId: PRIOR_T, emergingFocusId: PRIOR_F, boundCuId: PRIOR_CU, boundSp: 1, bindingKind: 'ESTABLISHMENT' }],
      currentLiveFocus: thread(PRIOR_T), currentLiveFocusSp: 1,
    };
    const b = build(harness({ contexts: () => context }));
    await b.service.establish(USER, exchange);
    const [request] = b.h.commitRequests;
    // U1 replaces the prior Work Thread (not a fresh NEW_INDEPENDENT_FOCUS), and A1 returns to Ahmed set earlier in this exchange.
    expect(lfOf(request)).toEqual([
      [U1_ID, 'THREAD', T_AHMED, true, 'FOCUS_REPLACEMENT'],
      [U2_ID, 'THREAD', T_MANAGER, true, 'FOCUS_REPLACEMENT'],
      [A1_ID, 'THREAD', T_AHMED, true, 'RETURN_TO_THREAD'],
      [A2_ID, 'THREAD', T_AHMED, false, null],
    ]);
    // RE-ANCHORED by CTKL-01 Addendum D (0222; declared): the commit carries exactly its two input versions - current_sp and
    // the world Thread identity version - and no Same-SP sequence (the context's sequence 3 is not an analysis input).
    expect([request.expectedCurrentSp, request.expectedWorldThreadIdentityVersion]).toEqual([1, 1]);
    expect('expectedSameSpEventSequence' in request).toBe(false);
  });

  it('66. a later CU never alters an earlier LF: the reduction is sequential and the payloads are fixed before the commit', async () => {
    const b = build(harness(), new RoleScriptedSegmentation(SEGMENTS), new RecordingFocusProvider(DEPARTURE_SCENARIO), new RecordingThreadProvider(NO_THREAD));
    await b.service.establish(USER, exchange);
    const [request] = b.h.commitRequests;
    const b2 = build(harness(), new RoleScriptedSegmentation(SEGMENTS), new RecordingFocusProvider(FOCUS_SCENARIO), new RecordingThreadProvider(NO_THREAD));
    await b2.service.establish(USER, exchange);
    // The first three LF payloads are identical whether or not the fourth CU departs.
    expect(lfOf(request).slice(0, 3)).toEqual(lfOf(b2.h.commitRequests[0]).slice(0, 3));
    expect(lfOf(request)[3][1]).toBe('NONE');
  });

  it('67. the whole exchange is canonicalized ONCE per layer and split by the exact USER / ASSISTANT counts; no prepared id, Home, label or sequence reaches the commit or the wire', async () => {
    const b = build();
    const result = await b.service.establish(USER, exchange);
    const [request] = b.h.commitRequests;
    expect(request.userLiveFocusUnits.map((u) => u.unit_id)).toEqual([U1_ID, U2_ID]);
    expect(request.assistantLiveFocusUnits.map((u) => u.unit_id)).toEqual([A1_ID, A2_ID]);
    expect(request.userLifecycleUnits.map((u) => u.unit_id)).toEqual([U1_ID, U2_ID]);
    expect(request.assistantFocusUnits.map((u) => u.unit_id)).toEqual([A1_ID, A2_ID]);
    const body = JSON.stringify(request);
    for (const forbidden of ['placement_x', 'home_x', 'address_scheme', 'session_position', 'same_sp_event_sequence', 'label', 'confidence', PREPARED_ID_PREFIX]) {
      expect(body.includes(forbidden)).toBe(false);
    }
    expect(Object.keys(result.temporal ?? {})).toEqual(['liveHead', 'liveFocus', 'committedEvents', 'liveFocusTransitions']);
    const wire = JSON.stringify(result.temporal);
    for (const forbidden of [F_AHMED, F_MANAGER, H_AHMED, 'home', 'lifecycle', 'DORMANT', 'binding', 'reason', 'label', 'sequence']) {
      expect(wire.includes(forbidden)).toBe(false);
    }
    // Only the reference identity of the current LF and of each transition crosses.
    expect(wire.includes(T_AHMED)).toBe(true);
  });

  it('68. a zero / zero exchange proposes nothing, reduces nothing, and commits its technical capture once with LF unchanged', async () => {
    const b = build(harness(), new RoleScriptedSegmentation(NO_SEGMENTS));
    const result = await b.service.establish(USER, exchange);
    expect(providerCounts(b)).toEqual([2, 0, 0, 0, 0]);
    expect(b.h.commitFinalizedExchangeWithFullSemanticChain).toHaveBeenCalledTimes(1);
    const [request] = b.h.commitRequests;
    expect([request.userLiveFocusUnits, request.assistantLiveFocusUnits, request.userLifecycleUnits, request.assistantFocusUnits]).toEqual([[], [], [], []]);
    expect(result.temporal).toEqual({ liveHead: null, liveFocus: { kind: 'NONE' }, committedEvents: [], liveFocusTransitions: [] });
  });

  it('69. every binding is created lazily on first need, never at construction, and never during replay', async () => {
    const replay = build(harness({ snapshots: (batchId) => complete(batchId, batchId === USER_BATCH ? 'USER' : 'ASSISTANT', 1, 0, null) }));
    await replay.service.establish(USER, exchange);
    expect([replay.segmentationFactory, replay.focusFactory, replay.threadFactory, replay.continuityFactory].map((f) => f.mock.calls.length)).toEqual([0, 0, 0, 0]);
    const b = build();
    expect([b.segmentationFactory, b.focusFactory, b.threadFactory, b.continuityFactory].map((f) => f.mock.calls.length)).toEqual([0, 0, 0, 0]);
    await b.service.establish(USER, exchange);
    await b.service.establish(USER, exchange);
    expect([b.segmentationFactory, b.focusFactory, b.threadFactory, b.continuityFactory].map((f) => f.mock.calls.length)).toEqual([1, 1, 1, 1]);
  });

  it('70. a provider outage or rejected proposal is retryable unavailability, never NONE and never a lifecycle failure', async () => {
    const focusOutage = build(harness(), new RoleScriptedSegmentation(SEGMENTS), new RecordingFocusProvider(() => new FocusResolutionProviderError('PROVIDER_ERROR')));
    expect(await unavailable(focusOutage.service.establishExchange(USER, userTurn, assistantTurn))).toBe('PROVIDER_UNAVAILABLE');
    expect(focusOutage.h.commitFinalizedExchangeWithFullSemanticChain).not.toHaveBeenCalled();
    const continuityOutage = build(worldWithOldAhmed(), new RoleScriptedSegmentation(SEGMENTS), new RecordingFocusProvider(FOCUS_SCENARIO), new RecordingThreadProvider(THREAD_SCENARIO), FakeThreadContinuityProvider.failing('PROVIDER_ERROR'));
    expect(await unavailable(continuityOutage.service.establishExchange(USER, userTurn, assistantTurn))).toBe('PROVIDER_UNAVAILABLE');
  });

  it('71. an incoherent coordinator result never becomes delivery', async () => {
    for (const [mutate, reason] of [
      [(r: FinalizedExchangeWithFullSemanticChainResult) => ({ ...r, live_head: null }), 'LIVE_HEAD_NOT_ESTABLISHED'],
      [(r: FinalizedExchangeWithFullSemanticChainResult) => ({ ...r, live_focus_transitions: [{ sessionPosition: 9, to: thread(T_AHMED) }] }), 'LIVE_FOCUS_DELIVERY_MISMATCH'],
      [(r: FinalizedExchangeWithFullSemanticChainResult) => ({ ...r, live_focus_transitions: [{ sessionPosition: 2, to: thread(T_AHMED) }, { sessionPosition: 2, to: NONE }] }), 'LIVE_FOCUS_DELIVERY_MISMATCH'],
      [(r: FinalizedExchangeWithFullSemanticChainResult) => ({ ...r, live_focus_sp: 1 }), 'LIVE_FOCUS_DELIVERY_MISMATCH'],
    ] as const) {
      const b = build(harness({ commit: async (request) => mutate(defaultCommit(request)) }));
      expect(await integrity(b.service.establishExchange(USER, userTurn, assistantTurn))).toBe(reason);
    }
  });
});

describe('bounded recovery with BOTH stale authorities and no third one (cases 72-79)', () => {
  it('72. a stale Session Semantic Clock token earns exactly one shared re-evaluation against a re-read context; segmentation is never repeated', async () => {
    const b = build(harness({
      contexts: (call) => ({ ...EMPTY_CONTEXT, token: call === 1 ? { currentSp: null, sameSpEventSequence: 0 } : { currentSp: 2, sameSpEventSequence: 1 } }),
      commit: async (request, call) => { if (call === 1) throw focusStale(); return defaultCommit(request); },
    }));
    const result = await b.service.establish(USER, exchange);
    expect(b.h.calls).toEqual(['snapshot:USER', 'snapshot:ASSISTANT', 'context', 'dossiers', 'commit', 'snapshot:USER', 'snapshot:ASSISTANT', 'context', 'dossiers', 'commit']);
    expect(providerCounts(b)).toEqual([2, 8, 4, 0, 0]);
    // RE-ANCHORED by CTKL-01 Addendum D (0222; declared): each attempt carries the current_sp of ITS context, never a sequence.
    expect(b.h.commitRequests.map((r) => [r.expectedCurrentSp, 'expectedSameSpEventSequence' in r])).toEqual([[null, false], [2, false]]);
    expect(result.temporal?.liveHead).toBe(4);
  });

  it('73. a stale user/world Thread identity version earns the SAME single retry with re-read dossiers', async () => {
    const b = build(harness({
      contexts: (call) => ({ ...EMPTY_CONTEXT, worldThreadIdentityVersion: call === 1 ? 3 : 4 }),
      commit: async (request, call) => { if (call === 1) throw identityStale(); return defaultCommit(request); },
    }));
    await b.service.establish(USER, exchange);
    expect(b.h.commitRequests.map((r) => r.expectedWorldThreadIdentityVersion)).toEqual([3, 4]);
    expect(b.h.readRuntimeContext).toHaveBeenCalledTimes(2);
    expect(b.h.readIdentityDossierPage).toHaveBeenCalledTimes(2);
    expect(b.segmentation.requests).toHaveLength(2);
  });

  it('74. the retry budget is shared: focus-stale then identity-stale exhausts it; LF adds no third stale authority', async () => {
    const b = build(harness({ commit: async (_r, call) => { throw call === 1 ? focusStale() : identityStale(); } }));
    expect(await unavailable(b.service.establishExchange(USER, userTurn, assistantTurn))).toBe('STALE_CONTEXT_RETRY_EXHAUSTED');
    expect(b.h.commitFinalizedExchangeWithFullSemanticChain).toHaveBeenCalledTimes(2);
    expect(b.h.readRuntimeContext).toHaveBeenCalledTimes(2);
    expect(b.segmentation.requests).toHaveLength(2);
  });

  it('75. a generic 40001 never qualifies: no retry, no re-read context, transport unavailability', async () => {
    const b = build(harness({ commit: async () => { throw new DataApiError(500, { databaseCode: '40001', databaseMessage: 'could not serialize access due to concurrent update' }); } }));
    expect(await unavailable(b.service.establishExchange(USER, userTurn, assistantTurn))).toBe('TRANSPORT_UNAVAILABLE');
    expect(b.h.commitFinalizedExchangeWithFullSemanticChain).toHaveBeenCalledTimes(1);
    expect(b.h.readRuntimeContext).toHaveBeenCalledTimes(1);
  });

  it('76. winner-first: after any commit failure the re-read snapshots are authoritative, and a FINAL-complete winner is returned with no retry', async () => {
    const b = build(harness({
      snapshots: (batchId, call) => call === 1 ? absent() : batchId === USER_BATCH
        ? complete(USER_BATCH, 'USER', 1, 2, 4, { live_focus_transition_count: 1, live_focus_transitions: [{ sessionPosition: 1, to: thread(T_AHMED) }], session_live_focus: thread(T_AHMED), session_live_focus_sp: 1 })
        : complete(ASSISTANT_BATCH, 'ASSISTANT', 3, 2, 4, { session_live_focus: thread(T_AHMED), session_live_focus_sp: 1 }),
      commit: async () => { throw focusStale(); },
    }));
    const result = await b.service.establish(USER, exchange);
    expect(live(result).liveFocus).toEqual({ kind: 'THREAD', threadId: T_AHMED });
    expect(live(result).liveFocusTransitions.map((t) => t.atSp)).toEqual([1]);
    expect(b.h.commitFinalizedExchangeWithFullSemanticChain).toHaveBeenCalledTimes(1);
    expect(b.h.readRuntimeContext).toHaveBeenCalledTimes(1);
  });

  it('77. a partial winner (a B3-complete but LF-less concurrent commit) fails closed after the failure, never repaired', async () => {
    const b = build(harness({
      snapshots: (batchId, call) => call === 1 ? absent() : complete(batchId, batchId === USER_BATCH ? 'USER' : 'ASSISTANT', batchId === USER_BATCH ? 1 : 3, 2, 4, { full_semantic_capture_state: 'PARTIAL', live_focus_batch_exists: false, live_focus_unit_count: 0 }),
      commit: async () => { throw focusStale(); },
    }));
    expect(await integrity(b.service.establishExchange(USER, userTurn, assistantTurn))).toBe('INCOMPLETE_FULL_SEMANTIC_CAPTURE');
    expect(b.h.commitFinalizedExchangeWithFullSemanticChain).toHaveBeenCalledTimes(1);
  });

  it('78. a moved source frontier between the attempt and the retry is an integrity failure, never a resegmentation', async () => {
    const b = build(harness({
      snapshots: (_batchId, call) => absent({ source_frontier: call === 1 ? 0 : 7 }),
      commit: async () => { throw focusStale(); },
    }));
    expect(await integrity(b.service.establishExchange(USER, userTurn, assistantTurn))).toBe('SEGMENTATION_FRONTIER_MOVED');
    expect(b.segmentation.requests).toHaveLength(2);
    expect(b.h.readRuntimeContext).toHaveBeenCalledTimes(1);
  });

  it('79. the retry re-reduces LF against the re-read context\'s current LF, so a concurrently changed LF is honoured', async () => {
    const OTHER_T = '99999999-9999-5999-8999-999999999999';
    const OTHER_F = '99999999-9999-4999-8999-999999999990';
    const OTHER_CU = '99999999-9999-4999-8999-999999999991';
    const OTHER_H = '99999999-9999-4999-8999-999999999992';
    const b = build(harness({
      contexts: (call) => call === 1 ? EMPTY_CONTEXT : {
        ...EMPTY_CONTEXT, token: { currentSp: 1, sameSpEventSequence: 3 }, worldThreadIdentityVersion: 1,
        priorContext: {
          priorCus: [{ cuId: OTHER_CU, sourceTurnId: '99999999-9999-4999-8999-999999999993', sourceRole: 'USER', committedText: 'الشغل بقى ضاغط.', ordinalWithinTurn: 0, functions: ['INFORM_REPORT'], sequencePosition: 'UNMARKED', targetCuId: null }],
          referenceHandles: [{ handleId: OTHER_H, grounding: [{ cuId: OTHER_CU, exactSurface: 'الشغل' }] }],
          focusCandidates: [{ focusCandidateId: OTHER_F, groundingHandleIds: [OTHER_H], priorGroundingCuIds: [OTHER_CU] }],
          currentFocusCandidateId: OTHER_F,
        },
        priorFocusSemantics: [{ unit_id: OTHER_CU, functions: ['INFORM_REPORT'], sequence_position: 'UNMARKED', target_cu_id: null, claim_attributions: [],
          references: [{ reference_index: 0, anchor_text: 'الشغل', anchor_occurrence: 1, span_start: 0, span_end: 5, state: 'RESOLVED', resolved_handle_id: OTHER_H, creates_handle: true, candidate_handle_ids: [] }],
          attention: { kind: 'START_NEW_FOCUS', reason: 'DIRECT_SUBJECT', emerging_focus_id: OTHER_F, creates_focus: true, grounding_reference_index: 0 } }],
        focusAttentionHistory: [{ cuId: OTHER_CU, attentionKind: 'START_NEW_FOCUS', attentionReason: 'DIRECT_SUBJECT', emergingFocusId: OTHER_F }],
        establishedThreadBindings: [{ threadId: OTHER_T, emergingFocusId: OTHER_F, establishedCuId: OTHER_CU, establishedSp: 1 }],
        sessionFocusThreadBindings: [{ bindingId: durableThreadFocusBindingId(SESSION, OTHER_F, OTHER_T), threadId: OTHER_T, emergingFocusId: OTHER_F, boundCuId: OTHER_CU, boundSp: 1, bindingKind: 'ESTABLISHMENT' }],
        currentLiveFocus: thread(OTHER_T), currentLiveFocusSp: 1,
      },
      commit: async (request, call) => { if (call === 1) throw focusStale(); return defaultCommit(request); },
    }));
    await b.service.establish(USER, exchange);
    expect(lfOf(b.h.commitRequests[0])[0]).toEqual([U1_ID, 'THREAD', T_AHMED, true, 'NEW_INDEPENDENT_FOCUS']);
    expect(lfOf(b.h.commitRequests[1])[0]).toEqual([U1_ID, 'THREAD', T_AHMED, true, 'FOCUS_REPLACEMENT']);
  });
});


// PROD-SEC-02 - the exchange's foreground work lease and the request deadline, through the real service.
class DeadlineFocusProvider implements FocusResolutionProvider {
  readonly requests: FocusResolutionRequest[] = [];
  async propose(request: FocusResolutionRequest): Promise<FocusResolutionProposal> {
    this.requests.push(request);
    // Exactly what a real foreground provider does once the request's deadline has passed: it refuses BEFORE
    // opening a provider request.
    throw new ForegroundTurnDeadlineExceededError();
  }
}

const workGate = (outcome: 'GRANTED' | 'IN_PROGRESS' | 'LIMITED') => ({
  begin: jest.fn(async () => (outcome === 'GRANTED' ? { outcome, leaseId: 'lease-semantic' } as const : { outcome } as const)),
  end: jest.fn(async () => undefined),
});

describe('PROD-SEC-02 foreground work lease and deadline in the semantic phase', () => {
  it('an exchange that is not yet established takes its work lease after the replay gate and before any context or provider', async () => {
    const b = build();
    const gate = workGate('GRANTED');
    await runForegroundTurnWork(gate, 90_000, () => b.service.establishExchange(USER, userTurn, assistantTurn));
    expect(gate.begin).toHaveBeenCalledTimes(1);
    expect(gate.begin).toHaveBeenCalledWith(SESSION, USER_TURN);
    expect(gate.begin.mock.invocationCallOrder[0]).toBeLessThan(b.h.readRuntimeContext.mock.invocationCallOrder[0]);
    expect(b.h.readIntegratedBatchSnapshot.mock.invocationCallOrder[0]).toBeLessThan(gate.begin.mock.invocationCallOrder[0]);
    expect(b.h.commitFinalizedExchangeWithFullSemanticChain).toHaveBeenCalledTimes(1);
    expect(gate.end).toHaveBeenCalledWith(USER_TURN, 'lease-semantic');
  });

  it.each(['LIMITED', 'IN_PROGRESS'] as const)('%s defers the walk: zero providers, zero context, zero commit, retryable FOREGROUND_WORK_DEFERRED', async (outcome) => {
    const b = build();
    const gate = workGate(outcome);
    const reason = await unavailable(runForegroundTurnWork(gate, 90_000, () => b.service.establishExchange(USER, userTurn, assistantTurn)));
    expect(reason).toBe('FOREGROUND_WORK_DEFERRED');
    expect(providerCounts(b)).toEqual([0, 0, 0, 0, 0]);
    expect(b.h.readRuntimeContext).not.toHaveBeenCalled();
    expect(b.h.commitFinalizedExchangeWithFullSemanticChain).not.toHaveBeenCalled();
    expect(gate.end).not.toHaveBeenCalled();
    // The public entry keeps the existing retryable contract: the completed turns are untouched.
    const wrapped = await rejection(runForegroundTurnWork(workGate(outcome), 90_000, () => build().service.establish(USER, exchange)));
    expect(wrapped).toBeInstanceOf(ServiceUnavailableException);
  });

  it('a canonical replay never asks for work: zero lease requests and zero providers', async () => {
    const b = build(harness({
      snapshots: (batchId) => batchId === USER_BATCH
        ? complete(USER_BATCH, 'USER', 1, 2, 4, { live_focus_transition_count: 2, live_focus_transitions: [{ sessionPosition: 1, to: thread(T_AHMED) }, { sessionPosition: 2, to: thread(T_MANAGER) }], session_live_focus: thread(T_AHMED), session_live_focus_sp: 3 })
        : complete(ASSISTANT_BATCH, 'ASSISTANT', 3, 2, 4, { live_focus_transition_count: 1, live_focus_transitions: [{ sessionPosition: 3, to: thread(T_AHMED) }], session_live_focus: thread(T_AHMED), session_live_focus_sp: 3 }),
    }));
    const gate = workGate('LIMITED');
    await runForegroundTurnWork(gate, 90_000, () => b.service.establish(USER, exchange));
    expect(gate.begin).not.toHaveBeenCalled();
    expect(providerCounts(b)).toEqual([0, 0, 0, 0, 0]);
  });

  it('retries of one completed-but-unestablished exchange each spend one work start, and once the budget answers LIMITED no provider is entered', async () => {
    // The database's durable work-start budget (migration 0131), reduced to its observable contract: it grants a
    // fixed number of starts and then answers LIMITED. Each retry is its own request, so its own foreground scope.
    const budget = 3;
    let starts = 0;
    const gate = {
      begin: jest.fn(async () => (starts < budget ? { outcome: 'GRANTED' as const, leaseId: `lease-${(starts += 1)}` } : { outcome: 'LIMITED' as const })),
      end: jest.fn(async () => undefined),
    };
    // A retryable segmentation outage keeps the exchange unestablished, so every replay walks it again.
    const b = build(harness(), new RoleScriptedSegmentation({ USER: new CuSegmentationProviderError('PROVIDER_ERROR'), ASSISTANT: SEGMENTS.ASSISTANT }));
    const reasons: string[] = [];
    const providerCallsAfter: number[] = [];
    for (let attempt = 0; attempt < budget + 2; attempt += 1) {
      reasons.push(await unavailable(runForegroundTurnWork(gate, 90_000, () => b.service.establishExchange(USER, userTurn, assistantTurn))));
      providerCallsAfter.push(providerCounts(b).reduce((sum, count) => sum + count, 0));
    }
    expect(gate.begin).toHaveBeenCalledTimes(budget + 2);
    expect(reasons.slice(0, budget)).not.toContain('FOREGROUND_WORK_DEFERRED');
    expect(reasons.slice(budget)).toEqual(['FOREGROUND_WORK_DEFERRED', 'FOREGROUND_WORK_DEFERRED']);
    // Every granted retry really walked the exchange again (provider work grew), and no provider was entered after
    // the budget was spent (the count stays exactly where the last granted walk left it).
    for (let attempt = 1; attempt < budget; attempt += 1) expect(providerCallsAfter[attempt]).toBeGreaterThan(providerCallsAfter[attempt - 1]);
    expect(providerCallsAfter[0]).toBeGreaterThan(0);
    expect(providerCallsAfter.slice(budget)).toEqual([providerCallsAfter[budget - 1], providerCallsAfter[budget - 1]]);
    expect(gate.end).toHaveBeenCalledTimes(budget);
    expect(b.h.commitFinalizedExchangeWithFullSemanticChain).not.toHaveBeenCalled();
  });

  it('a deadline reached mid-walk stops before the next provider call, commits nothing and is retryable FOREGROUND_DEADLINE_EXHAUSTED', async () => {
    const focus = new DeadlineFocusProvider();
    const b = build(harness(), new RoleScriptedSegmentation(SEGMENTS), focus as unknown as RecordingFocusProvider);
    const reason = await unavailable(runForegroundTurnWork(workGate('GRANTED'), 90_000, () => b.service.establishExchange(USER, userTurn, assistantTurn)));
    expect(reason).toBe('FOREGROUND_DEADLINE_EXHAUSTED');
    expect(focus.requests).toHaveLength(1);
    expect(b.thread.requests).toHaveLength(0);
    expect(b.h.commitFinalizedExchangeWithFullSemanticChain).not.toHaveBeenCalled();
  });
});

// S8B-05 CP3: ONE half of a numbered call turn through the half coordinator (migration 0191), and the text path's ONE
// shared background permit. The evaluation, canonicalization and recovery are the exchange's, reused for one half.
describe('S8B-05 CP3: call half establishment and the shared background permit', () => {
  const CALL = '99999999-9999-4999-8999-999999999999';
  const halfResult = (request: CommitCallHalfWithFullSemanticChainRequest, firstSp = 1): CallHalfWithFullSemanticChainResult => {
    const n = request.units.length;
    return {
      outcome: 'COMMITTED', live_head: n === 0 ? null : firstSp + n - 1, live_focus: NONE, live_focus_sp: null, live_focus_transitions: [],
      unit_event: n === 0 ? null : { commit_batch_id: request.batchId, user_id: USER, session_id: SESSION, source_turn_id: request.sourceTurnId, first_sp: firstSp, last_sp: firstSp + n - 1, unit_count: n, created_at: 'now' },
    };
  };
  function halfBuild(options: {
    snapshot?: (call: number) => IntegratedFullSemanticBatchSnapshot;
    commit?: (request: CommitCallHalfWithFullSemanticChainRequest, call: number) => Promise<CallHalfWithFullSemanticChainResult>;
    permits?: BackgroundPermitGate;
    segmentation?: RoleScriptedSegmentation;
  } = {}) {
    const h = harness();
    let snapshotCalls = 0;
    let commitCalls = 0;
    h.readIntegratedBatchSnapshot.mockImplementation(async () => { snapshotCalls += 1; return (options.snapshot ?? (() => absent()))(snapshotCalls); });
    const commitCallHalfWithFullSemanticChain = jest.fn(async (request: CommitCallHalfWithFullSemanticChainRequest) => {
      commitCalls += 1;
      return (options.commit ?? (async (r) => halfResult(r)))(request, commitCalls);
    });
    const boundary: ConversationSemanticRuntimeBoundary = { ...h.boundary, commitCallHalfWithFullSemanticChain };
    const segmentation = options.segmentation ?? new RoleScriptedSegmentation(SEGMENTS);
    const focus = new RecordingFocusProvider(FOCUS_SCENARIO);
    const service = new ConversationSemanticEstablishmentService(boundary, () => segmentationBinding(segmentation), () => focusBinding(focus),
      () => threadBinding(new RecordingThreadProvider(THREAD_SCENARIO)), () => continuityBinding(FakeThreadContinuityProvider.nominatingAll(DISTINCT)), options.permits);
    return { service, h, segmentation, focus, commitCallHalfWithFullSemanticChain };
  }
  const generatingUser = turn({ status: 'GENERATING', completed_at: null });
  const userHalf = { callId: CALL, callTurnIndex: 1, half: 'USER' } as const;

  it('the USER half while its turn is GENERATING: its own CUs only (no hindsight), one half commit with both tokens', async () => {
    const b = halfBuild();
    const result = await b.service.establishCallHalf(USER, userHalf, generatingUser);
    expect(result.outcome).toBe('COMMITTED');
    expect(b.segmentation.requests.map((r) => r.sourceRole)).toEqual(['USER']);
    expect(b.focus.requests.map((r) => r.currentCu.cuId)).toEqual([U1_ID, U2_ID]);
    const [request] = b.commitCallHalfWithFullSemanticChain.mock.calls[0];
    // RE-ANCHORED by CTKL-01 Addendum D (0222; declared): the v2 half commit carries no Same-SP sequence.
    expect(request).toMatchObject({ callId: CALL, callTurnIndex: 1, half: 'USER', sourceTurnId: USER_TURN, batchId: USER_BATCH, expectedCurrentSp: null, expectedWorldThreadIdentityVersion: 0 });
    expect('expectedSameSpEventSequence' in request).toBe(false);
    expect([request.units.length, request.focusUnits.length, request.threadUnits.length, request.lifecycleUnits.length, request.liveFocusUnits.length]).toEqual([2, 2, 2, 2, 2]);
    expect(result.delivery.committedEvents.map((e) => [e.firstSp, e.lastSp])).toEqual([[1, 2]]);
    expect(b.h.commitFinalizedExchangeWithFullSemanticChain).not.toHaveBeenCalled();
  });

  it('CTKL-01 T6-B (0226): the worker\'s claim token rides with the half commit and with its replay (both fenced)', async () => {
    const b = halfBuild();
    await b.service.establishCallHalf(USER, userHalf, generatingUser, { claimToken: 'token-h' });
    expect(b.commitCallHalfWithFullSemanticChain.mock.calls[0][0].claimToken).toBe('token-h');
    const stored = halfBuild({ snapshot: () => complete(USER_BATCH, 'USER', 1, 2, 2), commit: async (r) => ({ ...halfResult(r), outcome: 'REPLAYED' }) });
    await stored.service.establishCallHalf(USER, userHalf, generatingUser, { claimToken: 'token-r' });
    expect(stored.commitCallHalfWithFullSemanticChain.mock.calls.map((c) => c[0].claimToken)).toEqual(['token-r']);
    const refused = halfBuild({ commit: async () => { throw new CallHalfOrderError('NOT_HOLDER'); } });
    await expect(refused.service.establishCallHalf(USER, userHalf, generatingUser, { claimToken: 'stale' })).rejects.toMatchObject({ reason: 'NOT_HOLDER' });
  });

  it('an empty reply is the zero-unit batch: no segmentation call, no focus call, one half commit', async () => {
    const b = halfBuild();
    const empty = turn({ id: ASSISTANT_TURN, role: 'ASSISTANT', content: '', source_turn_id: USER_TURN });
    const result = await b.service.establishCallHalf(USER, { callId: CALL, callTurnIndex: 1, half: 'ASSISTANT' }, empty);
    expect(b.segmentation.requests).toHaveLength(0);
    expect(b.focus.requests).toHaveLength(0);
    expect(b.commitCallHalfWithFullSemanticChain.mock.calls[0][0].units).toEqual([]);
    expect(result.delivery.committedEvents).toEqual([]);
  });

  it('a stored half is replayed through the coordinator with zero providers, no context read and an empty payload', async () => {
    const b = halfBuild({
      snapshot: () => complete(USER_BATCH, 'USER', 1, 2, 2),
      commit: async (r) => ({ ...halfResult({ ...r, units: [{ unitId: U1_ID, spanStart: 0, spanEnd: 1 }, { unitId: U2_ID, spanStart: 1, spanEnd: 2 }] }), outcome: 'REPLAYED' }),
    });
    const result = await b.service.establishCallHalf(USER, userHalf, generatingUser);
    expect(result.outcome).toBe('REPLAYED');
    expect(b.segmentation.requests).toHaveLength(0);
    expect(b.h.readRuntimeContext).not.toHaveBeenCalled();
    // RE-ANCHORED by CTKL-01 Addendum D (0222; declared): the replay payload carries no Same-SP sequence either.
    expect(b.commitCallHalfWithFullSemanticChain.mock.calls[0][0]).toMatchObject({ units: [], focusUnits: [], liveFocusUnits: [], expectedCurrentSp: null, expectedWorldThreadIdentityVersion: 0 });
    expect('expectedSameSpEventSequence' in b.commitCallHalfWithFullSemanticChain.mock.calls[0][0]).toBe(false);
  });

  it('a partial half fails closed before any provider', async () => {
    const b = halfBuild({ snapshot: () => absent({ full_semantic_capture_state: 'PARTIAL' }) });
    await integrity(b.service.establishCallHalf(USER, userHalf, generatingUser));
    expect(b.segmentation.requests).toHaveLength(0);
  });

  it('the relation gate: a GENERATING reply, a replying USER turn or index 0 cost zero reads', async () => {
    const b = halfBuild();
    await integrity(b.service.establishCallHalf(USER, { callId: CALL, callTurnIndex: 1, half: 'ASSISTANT' },
      turn({ id: ASSISTANT_TURN, role: 'ASSISTANT', status: 'GENERATING', source_turn_id: USER_TURN })));
    await integrity(b.service.establishCallHalf(USER, userHalf, turn({ source_turn_id: ASSISTANT_TURN })));
    await integrity(b.service.establishCallHalf(USER, { callId: CALL, callTurnIndex: 0, half: 'USER' }, generatingUser));
    expect(b.h.readIntegratedBatchSnapshot).not.toHaveBeenCalled();
  });

  it('an ordering refusal passes through as CallHalfOrderError, never a semantic answer', async () => {
    const b = halfBuild({ commit: async () => { throw new CallHalfOrderError('OUT_OF_ORDER'); } });
    const error = await rejection(b.service.establishCallHalf(USER, { callId: CALL, callTurnIndex: 2, half: 'USER' }, generatingUser));
    expect(error).toBeInstanceOf(CallHalfOrderError);
    expect((error as CallHalfOrderError).reason).toBe('OUT_OF_ORDER');
  });

  it('one stale context earns ONE re-evaluation against a re-read context, segmentation reused; a second is retryable', async () => {
    const once = halfBuild({ commit: async (r, call) => { if (call === 1) throw new StaleConversationalFocusContextError(); return halfResult(r); } });
    expect((await once.service.establishCallHalf(USER, userHalf, generatingUser)).outcome).toBe('COMMITTED');
    expect(once.h.readRuntimeContext).toHaveBeenCalledTimes(2);
    expect(once.segmentation.requests).toHaveLength(1);
    const twice = halfBuild({ commit: async () => { throw new StaleThreadIdentityContextError(); } });
    expect(await unavailable(twice.service.establishCallHalf(USER, userHalf, generatingUser))).toBe('STALE_CONTEXT_RETRY_EXHAUSTED');
  });

  // ISR-01 WP1.0 (0236): the write fence's refusal is terminal for the interpretation - never a paid retry.
  it('ISR-01: a half the write fence refuses commits its evidence provider-free at once: no second provider call, no error', async () => {
    const plain = halfBuild();
    await plain.service.establishCallHalf(USER, userHalf, generatingUser);
    const b = halfBuild({ commit: async (r, call) => { if (call === 1) throw new CognitionKnowledgeDiscardedError(); return halfResult(r); } });
    expect((await b.service.establishCallHalf(USER, userHalf, generatingUser)).outcome).toBe('COMMITTED');
    expect(b.commitCallHalfWithFullSemanticChain).toHaveBeenCalledTimes(2);
    expect([b.segmentation.requests.length, b.focus.requests.length]).toEqual([plain.segmentation.requests.length, plain.focus.requests.length]);
    const second = b.commitCallHalfWithFullSemanticChain.mock.calls[1][0];
    expect(second.focusUnits.map((u) => u.attention.kind).every((k) => k === 'NO_INDEPENDENT_FOCUS')).toBe(true);
    const always = halfBuild({ commit: async () => { throw new CognitionKnowledgeDiscardedError(); } });
    expect(await integrity(always.service.establishCallHalf(USER, userHalf, generatingUser))).toBe('INCOMPLETE_FULL_SEMANTIC_CAPTURE');
    expect(always.commitCallHalfWithFullSemanticChain).toHaveBeenCalledTimes(2);
  });

  it('a text exchange asks ONE permit before its context, releases it, and defers retryably when none is granted', async () => {
    const release = jest.fn(async () => undefined);
    const granted: BackgroundPermitGate = { acquire: jest.fn(async () => ({ waitedMs: 3, release })) };
    const b = build(harness());
    const withPermit = new ConversationSemanticEstablishmentService(b.h.boundary, b.segmentationFactory, b.focusFactory, b.threadFactory, b.continuityFactory, granted);
    await withPermit.establishExchange(USER, userTurn, assistantTurn);
    expect(granted.acquire).toHaveBeenCalledWith(USER, 'TEXT_SEMANTIC_ANALYSIS', { respectCriticalWindow: false, maxWaitMs: 5_000 });
    expect(release).toHaveBeenCalledTimes(1);

    const none: BackgroundPermitGate = { acquire: jest.fn(async () => null) };
    const d = build(harness());
    const deferred = new ConversationSemanticEstablishmentService(d.h.boundary, d.segmentationFactory, d.focusFactory, d.threadFactory, d.continuityFactory, none);
    expect(await unavailable(deferred.establishExchange(USER, userTurn, assistantTurn))).toBe('BACKGROUND_CAPACITY_DEFERRED');
    expect(d.h.readRuntimeContext).not.toHaveBeenCalled();
    expect(d.segmentationFactory).not.toHaveBeenCalled();

    // The call analysis worker establishing a pre-call exchange already holds its unit's permit.
    const e = build(harness());
    const held = new ConversationSemanticEstablishmentService(e.h.boundary, e.segmentationFactory, e.focusFactory, e.threadFactory, e.continuityFactory, none);
    await expect(held.establishExchange(USER, userTurn, assistantTurn, { backgroundPermitHeld: true })).resolves.toBeDefined();
    expect(none.acquire).toHaveBeenCalledTimes(1);
  });
});

describe('INTEL-RECOVERY-01: one analysis order, bounded recovery and content-free diagnostics', () => {
  type Recorded = Parameters<NonNullable<ConversationSemanticRuntimeBoundary['recordSemanticAnalysisDiagnostics']>>[0];
  const withRecovery = (h: ReturnType<typeof harness>, deferral: 'DEFERRED' | 'ALREADY_QUEUED' | 'NOT_DEFERRED' = 'NOT_DEFERRED') => {
    const recorded: Recorded[] = [];
    const boundary = h.boundary as ConversationSemanticRuntimeBoundary;
    boundary.deferTextExchangeToAnalysisOrder = jest.fn(async () => deferral);
    boundary.recordSemanticAnalysisDiagnostics = jest.fn(async (request: Recorded) => { recorded.push(request); });
    return recorded;
  };

  it('P16: a written exchange behind open items joins the order; nothing is evaluated or committed now, and it says so', async () => {
    for (const deferral of ['DEFERRED', 'ALREADY_QUEUED'] as const) {
      const h = harness();
      const recorded = withRecovery(h, deferral);
      const b = build(h);
      const result = await b.service.establish(USER, exchange);
      expect(result).toEqual({ ...exchange, semanticEstablishment: 'PENDING' });
      expect(providerCounts(b)).toEqual([0, 0, 0, 0, 0]);
      expect(h.commitFinalizedExchangeWithFullSemanticChain).not.toHaveBeenCalled();
      expect(recorded.map((r) => [r.analysisPath, r.outcome, r.failureClass, r.codes])).toEqual([['TEXT', 'DEFERRED', null, []]]);
    }
  });

  it('nothing open: the written exchange is established now, exactly as before, with nothing to report', async () => {
    const h = harness();
    const recorded = withRecovery(h);
    const b = build(h);
    await b.service.establish(USER, exchange);
    expect(h.commitFinalizedExchangeWithFullSemanticChain).toHaveBeenCalledTimes(1);
    expect(providerCounts(b)).toEqual([2, 4, 2, 0, 0]);
    expect(recorded).toEqual([]);
  });

  it('an unusable segmentation keeps the whole turn (committed, interpreted), and the cause is recorded as a code', async () => {
    const h = harness();
    const recorded = withRecovery(h);
    const b = build(h, new RoleScriptedSegmentation({ USER: new CuSegmentationProviderError('INVALID_STRUCTURED_OUTPUT'), ASSISTANT: SEGMENTS.ASSISTANT }));
    await b.service.establish(USER, exchange);
    const [request] = h.commitRequests;
    expect(request.userUnits).toHaveLength(1);
    expect(request.userUnits[0].spanStart).toBe(0);
    expect(recorded).toHaveLength(1);
    expect(recorded[0]).toMatchObject({ analysisPath: 'TEXT', outcome: 'ESTABLISHED', failureClass: null });
    expect(recorded[0].codes).toContain('WHOLE_TURN_SEGMENTATION_INVALID_OUTPUT');
    expect(JSON.stringify(recorded)).not.toMatch(/[؀-ۿ]/u);
  });

  it('a slow provider is a truthful PROVIDER_TIMEOUT: retryable, nothing committed, the class recorded', async () => {
    const h = harness();
    const recorded = withRecovery(h);
    const b = build(h, new RoleScriptedSegmentation({ USER: new CuSegmentationProviderError('TIMEOUT'), ASSISTANT: SEGMENTS.ASSISTANT }));
    await expect(b.service.establish(USER, exchange)).rejects.toBeInstanceOf(ServiceUnavailableException);
    expect(h.commitFinalizedExchangeWithFullSemanticChain).not.toHaveBeenCalled();
    expect(recorded.map((r) => [r.outcome, r.failureClass])).toEqual([['FAILED', 'PROVIDER_TIMEOUT']]);
  });

  it('PROVIDER_FREE asks no provider: every turn kept whole, every unit uncertain, recorded as a provider-free completion', async () => {
    const h = harness();
    const recorded = withRecovery(h);
    const b = build(h);
    await b.service.establishExchange(USER, userTurn, assistantTurn, { mode: 'PROVIDER_FREE', analysisPath: 'CALL_EXCHANGE', attempt: 4 });
    expect(providerCounts(b)).toEqual([0, 0, 0, 0, 0]);
    const [request] = h.commitRequests;
    expect([request.userUnits.length, request.assistantUnits.length]).toEqual([1, 1]);
    expect([...request.userFocusUnits, ...request.assistantFocusUnits].map((u) => u.attention.kind)).toEqual(['NO_INDEPENDENT_FOCUS', 'NO_INDEPENDENT_FOCUS']);
    expect(recorded[0]).toMatchObject({ analysisPath: 'CALL_EXCHANGE', outcome: 'ESTABLISHED', attempt: 4 });
    expect(recorded[0].codes).toEqual(expect.arrayContaining(['WHOLE_TURN_PROVIDER_FREE', 'FOCUS_UNCERTAIN_PROVIDER_FREE', 'PROVIDER_FREE_COMPLETION']));
  });

  // ISR-01 WP1.0 (migration 0236): analysis the write fence would refuse asks no provider.
  it.each(['DISCARD_NOT_PERMITTED', 'DISCARD_CONSENT_CHANGED', 'DISCARD_SUPPRESSED', 'UNAVAILABLE'])(
    'ISR-01: an exchange whose evidence answers %s is completed provider-free (units uncertain, no provider, noted)', async (outcome) => {
      const h = harness();
      const recorded = withRecovery(h);
      const evidence = jest.fn(async () => outcome);
      (h.boundary as ConversationSemanticRuntimeBoundary).readCognitionEvidence = evidence;
      const b = build(h);
      await b.service.establishExchange(USER, userTurn, assistantTurn, { analysisPath: 'CALL_EXCHANGE', attempt: 1 });
      expect(evidence).toHaveBeenCalledWith({ userId: USER, evidenceIds: [userTurn.id, assistantTurn.id] });
      expect(providerCounts(b)).toEqual([0, 0, 0, 0, 0]);
      const [request] = h.commitRequests;
      expect([...request.userFocusUnits, ...request.assistantFocusUnits].map((u) => u.attention.kind)).toEqual(['NO_INDEPENDENT_FOCUS', 'NO_INDEPENDENT_FOCUS']);
      expect(recorded[0].codes).toEqual(expect.arrayContaining(['COGNITION_NOT_PERMITTED', 'WHOLE_TURN_PROVIDER_FREE']));
    });

  it('ISR-01: a permitted exchange (PROCEED) is analysed as before; a failing precheck refuses rather than analyses', async () => {
    const h = harness();
    withRecovery(h);
    (h.boundary as ConversationSemanticRuntimeBoundary).readCognitionEvidence = jest.fn(async () => 'PROCEED');
    const b = build(h);
    await b.service.establishExchange(USER, userTurn, assistantTurn, { analysisPath: 'CALL_EXCHANGE', attempt: 1 });
    expect(providerCounts(b)[0]).toBeGreaterThan(0);
    const failing = harness();
    withRecovery(failing);
    (failing.boundary as ConversationSemanticRuntimeBoundary).readCognitionEvidence = jest.fn(async () => { throw new Error('down'); });
    const c = build(failing);
    await c.service.establishExchange(USER, userTurn, assistantTurn, { analysisPath: 'CALL_EXCHANGE', attempt: 1 });
    expect(providerCounts(c)).toEqual([0, 0, 0, 0, 0]);
  });

  it('ISR-01: an exchange the write fence refuses at commit is completed provider-free at once - no second provider call, nothing thrown, noted', async () => {
    const plain = harness();
    withRecovery(plain);
    const p = build(plain);
    await p.service.establishExchange(USER, userTurn, assistantTurn, { analysisPath: 'CALL_EXCHANGE', attempt: 1 });
    const h = harness({ commit: async (request, call) => { if (call === 1) throw new CognitionKnowledgeDiscardedError(); return defaultCommit(request); } });
    const recorded = withRecovery(h);
    const b = build(h);
    await b.service.establishExchange(USER, userTurn, assistantTurn, { analysisPath: 'CALL_EXCHANGE', attempt: 1 });
    expect(h.commitFinalizedExchangeWithFullSemanticChain).toHaveBeenCalledTimes(2);
    expect(providerCounts(b)).toEqual(providerCounts(p));
    const late = h.commitRequests[1];
    expect([...late.userFocusUnits, ...late.assistantFocusUnits].every((u) => u.attention.kind === 'NO_INDEPENDENT_FOCUS')).toBe(true);
    expect(recorded[0].codes).toEqual(expect.arrayContaining(['COGNITION_KNOWLEDGE_DISCARDED']));
  });

  it('a written exchange whose context keeps moving is completed provider-free at once, never refused (no endless paid retry)', async () => {
    const h = harness({ commit: async (request, call) => { if (call <= 2) throw focusStale(); return defaultCommit(request); } });
    const recorded = withRecovery(h);
    const b = build(h);
    const result = await b.service.establish(USER, exchange);
    expect(result.temporal).toBeDefined();
    expect(h.commitFinalizedExchangeWithFullSemanticChain).toHaveBeenCalledTimes(3);
    expect(b.segmentation.requests).toHaveLength(2);
    expect(recorded.map((r) => [r.outcome, r.failureClass])).toEqual([['FAILED', 'STALE'], ['ESTABLISHED', null]]);
  });

  it('a diagnostics write that does not land never fails the analysis it describes', async () => {
    const h = harness();
    (h.boundary as ConversationSemanticRuntimeBoundary).recordSemanticAnalysisDiagnostics = jest.fn(async () => { throw new Error('socket hang up'); });
    const b = build(h, new RoleScriptedSegmentation({ USER: new CuSegmentationProviderError('INVALID_STRUCTURED_OUTPUT'), ASSISTANT: SEGMENTS.ASSISTANT }));
    await b.service.establish(USER, exchange);
    expect(h.commitFinalizedExchangeWithFullSemanticChain).toHaveBeenCalledTimes(1);
  });
});

describe('INTEL-RECOVERY-01 completion round: understanding recorded, unanalysed knowledge recovered, one paid bound', () => {
  type Understood = Parameters<NonNullable<ConversationSemanticRuntimeBoundary['recordThreadUnderstanding']>>[0];
  const withUnderstanding = (h: ReturnType<typeof harness>, write?: (request: Understood) => Promise<void>) => {
    const recorded: Understood[] = [];
    const boundary = h.boundary as ConversationSemanticRuntimeBoundary;
    boundary.recordThreadUnderstanding = jest.fn(async (request: Understood) => {
      h.calls.push('understanding');
      if (write) await write(request);
      recorded.push(request);
    });
    return recorded;
  };
  // The same single establishment judgement also says what the topic is and how it relates to the topics it was shown.
  const UNDERSTOOD_SCENARIO = (request: ThreadEstablishmentRequest): ThreadEstablishmentProposal => {
    const base = THREAD_SCENARIO(request);
    if (base.decision !== 'ESTABLISH_THREAD') return base;
    const related = (request.knownTopics ?? []).map((topic) => ({ topicRef: topic.topicRef, relation: 'RELATED' as const }));
    return { ...base, topicName: request.currentCu.cuId === U1_ID ? '  قلقي   على أحمد ' : 'المدير الغريب', relatedTopics: related };
  };

  it('C1 / C2: each new topic\'s name and relations are recorded AFTER the canonical commit, mapped to the person\'s own Threads', async () => {
    const h = worldWithOldAhmed();
    const recorded = withUnderstanding(h);
    const b = build(h, new RoleScriptedSegmentation(SEGMENTS), new RecordingFocusProvider(FOCUS_SCENARIO), new RecordingThreadProvider(UNDERSTOOD_SCENARIO));
    await b.service.establish(USER, exchange);
    expect(h.calls.indexOf('commit')).toBeLessThan(h.calls.indexOf('understanding'));
    const ahmed = recorded.find((r) => r.threadId === T_AHMED);
    expect(ahmed).toEqual({
      userId: USER, threadId: T_AHMED, topicName: 'قلقي على أحمد', relations: [{ relatedThreadId: T_OLD_AHMED, relation: 'RELATED' }],
      // D1: at the committed position of the unit that established it (U1), named by the judgement that understood it.
      sessionId: SESSION, sp: 1, promptVersion: THREAD_ESTABLISHMENT_PROMPT_VERSION,
    });
    for (const r of recorded) {
      expect(r.relations.every((rel) => rel.relatedThreadId !== r.threadId && [T_AHMED, T_OLD_AHMED].includes(rel.relatedThreadId))).toBe(true);
    }
    // No extra provider call, and the model never sees a Thread id: known topics are opaque refs with the person's words.
    expect(JSON.stringify(b.thread.requests.map((r) => r.knownTopics))).not.toMatch(/[0-9a-f]{8}-[0-9a-f]{4}-/u);
  });

  it('C1: a judgement that names nothing records nothing - the person\'s own words stay the name', async () => {
    const h = harness();
    const recorded = withUnderstanding(h);
    const b = build(h);
    await b.service.establish(USER, exchange);
    expect(h.commitFinalizedExchangeWithFullSemanticChain).toHaveBeenCalledTimes(1);
    expect(recorded).toEqual([]);
  });

  it('C1: an understanding that does not land never fails the analysis; it is noted as a code', async () => {
    const h = harness();
    withUnderstanding(h, async () => { throw new Error('socket hang up'); });
    const diagnostics: string[][] = [];
    (h.boundary as ConversationSemanticRuntimeBoundary).recordSemanticAnalysisDiagnostics = jest.fn(async (request) => { diagnostics.push([...request.codes]); });
    const b = build(h, new RoleScriptedSegmentation(SEGMENTS), new RecordingFocusProvider(FOCUS_SCENARIO), new RecordingThreadProvider(UNDERSTOOD_SCENARIO));
    const result = await b.service.establish(USER, exchange);
    expect(result.temporal).toBeDefined();
    expect(diagnostics.flat()).toContain('THREAD_UNDERSTANDING_NOT_RECORDED');
  });

  const EARLIER_USER = '99999999-9999-4999-8999-999999999991';
  const EARLIER_ASSISTANT = '99999999-9999-4999-8999-999999999992';
  const earlier = { userTurn: turn({ id: EARLIER_USER }), assistantTurn: turn({ id: EARLIER_ASSISTANT, role: 'ASSISTANT', content: ASSISTANT_CONTENT, source_turn_id: EARLIER_USER }), stranded: false };
  const withUnanalysed = (h: ReturnType<typeof harness>, exchanges: readonly (typeof earlier)[]) => {
    const read = jest.fn(async () => exchanges);
    (h.boundary as ConversationSemanticRuntimeBoundary).readUnanalysedWrittenExchanges = read;
    return read;
  };

  it('C3: an earlier written exchange a failure left unanalysed is analysed FIRST, in order, by the person\'s next message', async () => {
    const h = harness();
    const read = withUnanalysed(h, [earlier]);
    const b = build(h, new RoleScriptedSegmentation(NO_SEGMENTS));
    const result = await b.service.establish(USER, exchange);
    expect(read).toHaveBeenCalledWith({ userId: USER, sessionId: SESSION, beforeUserTurnId: USER_TURN });
    expect(h.commitRequests.map((r) => r.userBatchId)).toEqual([automaticCommitBatchId(EARLIER_USER), USER_BATCH]);
    expect(result.temporal).toBeDefined();
  });

  it('C3: when the earlier one still cannot be analysed, the new one waits with it - nothing out of order, nothing lost', async () => {
    const h = harness({ commit: async () => { throw new Error('connection reset'); } });
    withUnanalysed(h, [earlier]);
    const b = build(h, new RoleScriptedSegmentation(NO_SEGMENTS));
    await expect(b.service.establish(USER, exchange)).rejects.toBeInstanceOf(ServiceUnavailableException);
    expect(h.commitRequests.map((r) => r.userBatchId)).toEqual([automaticCommitBatchId(EARLIER_USER)]);
  });

  it('C3: no unanalysed exchange - nothing changes; a deferred exchange never reads (the worker owns it)', async () => {
    const h = harness();
    const read = withUnanalysed(h, []);
    const b = build(h);
    await b.service.establish(USER, exchange);
    expect(h.commitFinalizedExchangeWithFullSemanticChain).toHaveBeenCalledTimes(1);
    expect(read).toHaveBeenCalledTimes(1);
    const deferredH = harness();
    const deferredRead = withUnanalysed(deferredH, [earlier]);
    (deferredH.boundary as ConversationSemanticRuntimeBoundary).deferTextExchangeToAnalysisOrder = jest.fn(async () => 'DEFERRED' as const);
    await build(deferredH).service.establish(USER, exchange);
    expect(deferredRead).not.toHaveBeenCalled();
  });

  const withHistory = (h: ReturnType<typeof harness>, paidFailures: number) => {
    const read = jest.fn(async () => ({ paidFailures, latestClass: 'PROVIDER_TIMEOUT' as const }));
    (h.boundary as ConversationSemanticRuntimeBoundary).readSemanticFailureHistory = read;
    return read;
  };

  it('C3: a written exchange whose provider answer failed the third paid time is completed provider-free - kept whole, never lost', async () => {
    const h = harness();
    const read = withHistory(h, 3);
    const b = build(h, new RoleScriptedSegmentation({ USER: new CuSegmentationProviderError('TIMEOUT'), ASSISTANT: SEGMENTS.ASSISTANT }));
    const result = await b.service.establish(USER, exchange);
    expect(result.temporal).toBeDefined();
    expect(read).toHaveBeenCalledWith({ userId: USER, sourceTurnId: USER_TURN });
    const [request] = h.commitRequests;
    expect([request.userUnits.length, request.assistantUnits.length]).toEqual([1, 1]);
  });

  it('C3: before the bound it stays a retryable failure; an unreachable provider is never counted (waited for, unpaid)', async () => {
    const early = harness();
    withHistory(early, 2);
    await expect(build(early, new RoleScriptedSegmentation({ USER: new CuSegmentationProviderError('TIMEOUT'), ASSISTANT: SEGMENTS.ASSISTANT }))
      .service.establish(USER, exchange)).rejects.toBeInstanceOf(ServiceUnavailableException);
    expect(early.commitFinalizedExchangeWithFullSemanticChain).not.toHaveBeenCalled();
    const down = harness();
    const read = withHistory(down, 99);
    await expect(build(down, new RoleScriptedSegmentation({ USER: new CuSegmentationProviderError('UNAVAILABLE'), ASSISTANT: SEGMENTS.ASSISTANT }))
      .service.establish(USER, exchange)).rejects.toBeInstanceOf(ServiceUnavailableException);
    expect(read).not.toHaveBeenCalled();
    expect(down.commitFinalizedExchangeWithFullSemanticChain).not.toHaveBeenCalled();
  });
});

describe('INTEL-RECOVERY-01 final decisions: evolving topic relations (D1) and stranded written knowledge (D2)', () => {
  type Understood = Parameters<NonNullable<ConversationSemanticRuntimeBoundary['recordThreadUnderstanding']>>[0];
  type Known = { threadId: string; relatedThreadId: string; relation: 'PART_OF' | 'CONTAINS' | 'RELATED' };
  const recording = (h: ReturnType<typeof harness>, known: readonly Known[] = []) => {
    const recorded: Understood[] = [];
    const codes: string[] = [];
    const boundary = h.boundary as ConversationSemanticRuntimeBoundary;
    boundary.recordThreadUnderstanding = jest.fn(async (request: Understood) => { h.calls.push('understanding'); recorded.push(request); });
    boundary.recordSemanticAnalysisDiagnostics = jest.fn(async (request) => { codes.push(...request.codes); });
    const read = jest.fn(async () => known);
    boundary.readThreadRelations = read;
    return { recorded, read, codes };
  };
  type Kind = 'PART_OF' | 'CONTAINS' | 'RELATED' | 'NOT_RELATED';
  const statement = (focusCandidateId: string, relatedFocusCandidateId: string, relation: Kind) => ({ focusCandidateId, relatedFocusCandidateId, relation });
  const F_U1 = `${PREPARED_ID_PREFIX}focus:${U1_ID}`;
  const F_U2 = `${PREPARED_ID_PREFIX}focus:${U2_ID}`;
  /** FOCUS_SCENARIO, except that the unit `at` also states how known topics relate. */
  const relating = (at: string, ...relations: ReturnType<typeof statement>[]) => (request: FocusResolutionRequest): FocusResolutionProposal => {
    const base = FOCUS_SCENARIO(request);
    return request.currentCu.cuId === at ? { ...base, topicRelations: relations } : base;
  };
  const focusUnitsOf = (request: CommitFinalizedExchangeWithFullSemanticChainRequest) => JSON.stringify([...request.userFocusUnits, ...request.assistantFocusUnits]);

  // Two topics of an earlier exchange of this session: the café plan and its menu, each with its own Thread.
  const CAFE_F = 'cccccccc-cccc-4ccc-8ccc-ccccccccccc1';
  const MENU_F = 'cccccccc-cccc-4ccc-8ccc-ccccccccccc2';
  const CAFE_CU = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1';
  const MENU_CU = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2';
  const CAFE_H = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1';
  const MENU_H = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb2';
  const T_CAFE = durableThreadId(USER, CAFE_F);
  const T_MENU = durableThreadId(USER, MENU_F);
  const twoTopics: ConversationSemanticRuntimeContext = {
    ...EMPTY_CONTEXT, token: { currentSp: 2, sameSpEventSequence: 3 }, worldThreadIdentityVersion: 1,
    priorContext: {
      priorCus: [
        { cuId: CAFE_CU, sourceTurnId: '99999999-9999-4999-8999-999999999993', sourceRole: 'USER', committedText: 'بفكر أفتح كافيه.', ordinalWithinTurn: 0, functions: ['INFORM_REPORT'], sequencePosition: 'UNMARKED', targetCuId: null },
        { cuId: MENU_CU, sourceTurnId: '99999999-9999-4999-8999-999999999993', sourceRole: 'USER', committedText: 'المنيو لسه مش جاهز.', ordinalWithinTurn: 1, functions: ['INFORM_REPORT'], sequencePosition: 'UNMARKED', targetCuId: null },
      ],
      referenceHandles: [{ handleId: CAFE_H, grounding: [{ cuId: CAFE_CU, exactSurface: 'كافيه' }] }, { handleId: MENU_H, grounding: [{ cuId: MENU_CU, exactSurface: 'المنيو' }] }],
      focusCandidates: [
        { focusCandidateId: CAFE_F, groundingHandleIds: [CAFE_H], priorGroundingCuIds: [CAFE_CU] },
        { focusCandidateId: MENU_F, groundingHandleIds: [MENU_H], priorGroundingCuIds: [MENU_CU] },
      ],
      currentFocusCandidateId: MENU_F,
    },
    priorFocusSemantics: [
      { unit_id: CAFE_CU, functions: ['INFORM_REPORT'], sequence_position: 'UNMARKED', target_cu_id: null, claim_attributions: [],
        references: [{ reference_index: 0, anchor_text: 'كافيه', anchor_occurrence: 1, span_start: 10, span_end: 15, state: 'RESOLVED', resolved_handle_id: CAFE_H, creates_handle: true, candidate_handle_ids: [] }],
        attention: { kind: 'START_NEW_FOCUS', reason: 'DIRECT_SUBJECT', emerging_focus_id: CAFE_F, creates_focus: true, grounding_reference_index: 0 } },
      { unit_id: MENU_CU, functions: ['INFORM_REPORT'], sequence_position: 'UNMARKED', target_cu_id: null, claim_attributions: [],
        references: [{ reference_index: 0, anchor_text: 'المنيو', anchor_occurrence: 1, span_start: 0, span_end: 6, state: 'RESOLVED', resolved_handle_id: MENU_H, creates_handle: true, candidate_handle_ids: [] }],
        attention: { kind: 'START_NEW_FOCUS', reason: 'DIRECT_SUBJECT', emerging_focus_id: MENU_F, creates_focus: true, grounding_reference_index: 0 } },
    ],
    focusAttentionHistory: [
      { cuId: CAFE_CU, attentionKind: 'START_NEW_FOCUS', attentionReason: 'DIRECT_SUBJECT', emergingFocusId: CAFE_F },
      { cuId: MENU_CU, attentionKind: 'START_NEW_FOCUS', attentionReason: 'DIRECT_SUBJECT', emergingFocusId: MENU_F },
    ],
    establishedThreadBindings: [
      { threadId: T_CAFE, emergingFocusId: CAFE_F, establishedCuId: CAFE_CU, establishedSp: 1 },
      { threadId: T_MENU, emergingFocusId: MENU_F, establishedCuId: MENU_CU, establishedSp: 2 },
    ],
    sessionFocusThreadBindings: [
      { bindingId: durableThreadFocusBindingId(SESSION, CAFE_F, T_CAFE), threadId: T_CAFE, emergingFocusId: CAFE_F, boundCuId: CAFE_CU, boundSp: 1, bindingKind: 'ESTABLISHMENT' },
      { bindingId: durableThreadFocusBindingId(SESSION, MENU_F, T_MENU), threadId: T_MENU, emergingFocusId: MENU_F, boundCuId: MENU_CU, boundSp: 2, bindingKind: 'ESTABLISHMENT' },
    ],
    currentLiveFocus: thread(T_MENU), currentLiveFocusSp: 2,
  };

  it('evidence 1 / 7: two topics established independently become related later, from the same judgement - no extra provider call', async () => {
    const plain = build();
    await plain.service.establish(USER, exchange);
    const h = harness();
    const { recorded } = recording(h);
    const b = build(h, new RoleScriptedSegmentation(SEGMENTS), new RecordingFocusProvider(relating(A1_ID, statement(F_U2, F_U1, 'PART_OF'))));
    await b.service.establish(USER, exchange);
    expect(providerCounts(b)).toEqual(providerCounts(plain));
    // Recorded after the commit, at A1's own position (SP 3), by the judgement that understood it: never earlier.
    expect(h.calls.indexOf('commit')).toBeLessThan(h.calls.indexOf('understanding'));
    expect(recorded).toEqual([{
      userId: USER, threadId: T_MANAGER, topicName: null, relations: [{ relatedThreadId: T_AHMED, relation: 'PART_OF' }],
      sessionId: SESSION, sp: 3, promptVersion: FOCUS_RESOLUTION_PROMPT_VERSION,
    }]);
    // Known to every later judgement of the exchange, and to none before it.
    expect(b.focus.requests.map((r) => r.topicRelations ?? null)).toEqual([null, null, null, [statement(F_U2, F_U1, 'PART_OF')]]);
    // The canonical focus record is exactly what it is without the relation.
    expect(focusUnitsOf(h.commitRequests[0])).toBe(focusUnitsOf(plain.h.commitRequests[0]));
  });

  it('evidence 2: a recorded relation is corrected - the judgement sees what is understood now and may restate it', async () => {
    const h = harness({ contexts: () => twoTopics });
    const { recorded, read } = recording(h, [{ threadId: T_MENU, relatedThreadId: T_CAFE, relation: 'RELATED' }]);
    const b = build(h, new RoleScriptedSegmentation(SEGMENTS), new RecordingFocusProvider(relating(U2_ID, statement(MENU_F, CAFE_F, 'PART_OF'))));
    await b.service.establish(USER, exchange);
    expect(read).toHaveBeenCalledTimes(1);
    expect([...read.mock.calls[0] as unknown as [{ threadIds: string[] }]][0].threadIds.sort()).toEqual([T_CAFE, T_MENU].sort());
    expect(b.focus.requests[0].topicRelations).toEqual([statement(MENU_F, CAFE_F, 'RELATED')]);
    expect(b.focus.requests[2].topicRelations).toEqual([statement(MENU_F, CAFE_F, 'PART_OF')]);
    expect(recorded).toEqual([{
      userId: USER, threadId: T_MENU, topicName: null, relations: [{ relatedThreadId: T_CAFE, relation: 'PART_OF' }],
      sessionId: SESSION, sp: 2, promptVersion: FOCUS_RESOLUTION_PROMPT_VERSION,
    }]);
  });

  it('evidence 3: a relation is withdrawn when the person corrects it; later judgements no longer see it', async () => {
    const h = harness({ contexts: () => twoTopics });
    const { recorded } = recording(h, [{ threadId: T_MENU, relatedThreadId: T_CAFE, relation: 'PART_OF' }]);
    const b = build(h, new RoleScriptedSegmentation(SEGMENTS), new RecordingFocusProvider(relating(U1_ID, statement(CAFE_F, MENU_F, 'NOT_RELATED'))));
    await b.service.establish(USER, exchange);
    expect(b.focus.requests[0].topicRelations).toEqual([statement(MENU_F, CAFE_F, 'PART_OF')]);
    expect(b.focus.requests.slice(1).map((r) => r.topicRelations ?? null)).toEqual([null, null, null]);
    expect(recorded).toEqual([{
      userId: USER, threadId: T_CAFE, topicName: null, relations: [{ relatedThreadId: T_MENU, relation: 'NOT_RELATED' }],
      sessionId: SESSION, sp: 1, promptVersion: FOCUS_RESOLUTION_PROMPT_VERSION,
    }]);
  });

  it('evidence 4: unrelated topics stay independent - nothing is generated, forced or recorded when the judgement says nothing', async () => {
    const h = harness({ contexts: () => twoTopics });
    const { recorded } = recording(h);
    const b = build(h);
    await b.service.establish(USER, exchange);
    expect(b.focus.requests.every((r) => r.topicRelations === undefined)).toBe(true);
    expect(recorded).toEqual([]);
  });

  it('a statement about a subject that never became a topic records nothing and is noted; PROVIDER_FREE reads no relation', async () => {
    const h = harness();
    const { recorded, codes } = recording(h);
    const b = build(h, new RoleScriptedSegmentation(SEGMENTS), new RecordingFocusProvider(relating(A1_ID, statement(F_U2, F_U1, 'RELATED'))), new RecordingThreadProvider(NO_THREAD));
    await b.service.establish(USER, exchange);
    expect(recorded).toEqual([]);
    expect(codes).toContain('TOPIC_RELATION_UNBOUND');
    const free = harness({ contexts: () => twoTopics });
    const { read } = recording(free, [{ threadId: T_MENU, relatedThreadId: T_CAFE, relation: 'RELATED' }]);
    await build(free).service.establishExchange(USER, userTurn, assistantTurn, { mode: 'PROVIDER_FREE' });
    expect(read).not.toHaveBeenCalled();
  });

  it('a relation read that does not land never fails the analysis; the judgement simply runs without it', async () => {
    const h = harness({ contexts: () => twoTopics });
    const { codes } = recording(h);
    (h.boundary as ConversationSemanticRuntimeBoundary).readThreadRelations = jest.fn(async () => { throw new Error('socket hang up'); });
    const b = build(h);
    const result = await b.service.establish(USER, exchange);
    expect(result.temporal).toBeDefined();
    expect(codes).toContain('TOPIC_RELATIONS_NOT_READ');
  });

  const EARLIER_USER = '99999999-9999-4999-8999-999999999991';
  const EARLIER_ASSISTANT = '99999999-9999-4999-8999-999999999992';
  const earlierTurns = { userTurn: turn({ id: EARLIER_USER }), assistantTurn: turn({ id: EARLIER_ASSISTANT, role: 'ASSISTANT', content: ASSISTANT_CONTENT, source_turn_id: EARLIER_USER }) };

  it('D2: a stranded earlier exchange is kept now, whole and unresolved, at the current position - no provider call, nothing rewritten', async () => {
    const plain = build();
    await plain.service.establish(USER, exchange);
    const h = harness();
    const { codes } = recording(h);
    (h.boundary as ConversationSemanticRuntimeBoundary).readUnanalysedWrittenExchanges = jest.fn(async () => [{ ...earlierTurns, stranded: true }]);
    const b = build(h);
    const result = await b.service.establish(USER, exchange);
    expect(result.temporal).toBeDefined();
    // Nothing paid for the stranded exchange: the provider calls are exactly those of the person's new message.
    expect(providerCounts(b)).toEqual(providerCounts(plain));
    // Kept first (it precedes the new message), each turn whole, every unit recorded as not yet understood.
    expect(h.commitRequests.map((r) => r.userBatchId)).toEqual([automaticCommitBatchId(EARLIER_USER), USER_BATCH]);
    const [kept] = h.commitRequests;
    expect([kept.userSourceTurnId, kept.assistantSourceTurnId]).toEqual([EARLIER_USER, EARLIER_ASSISTANT]);
    expect([kept.userUnits.length, kept.assistantUnits.length]).toEqual([1, 1]);
    for (const unit of [...kept.userFocusUnits, ...kept.assistantFocusUnits]) {
      expect([unit.functions, unit.attention.kind, unit.attention.reason]).toEqual([['FUNCTION_UNRESOLVED'], 'NO_INDEPENDENT_FOCUS', 'UNRESOLVED_ATTENTION']);
    }
    expect(codes).toContain('PROVIDER_FREE_COMPLETION');
  });

  it('D2: an exchange that is not stranded keeps the C3 path - analysed in its own place, with the same bounded paid attempts', async () => {
    const h = harness();
    (h.boundary as ConversationSemanticRuntimeBoundary).readUnanalysedWrittenExchanges = jest.fn(async () => [{ ...earlierTurns, stranded: false }]);
    const b = build(h, new RoleScriptedSegmentation(NO_SEGMENTS));
    await b.service.establish(USER, exchange);
    // The provider is asked for the earlier exchange too: one segmentation request per turn of each exchange.
    expect(b.segmentation.requests).toHaveLength(4);
    expect(h.commitRequests.map((r) => r.userBatchId)).toEqual([automaticCommitBatchId(EARLIER_USER), USER_BATCH]);
  });
});

describe('CROSS-TOPIC-KNOWLEDGE-LINKS-01 (0221, QAN-BL-INTEL-13): a failed written establishment is recovered durably', () => {
  type Recovery = Parameters<NonNullable<ConversationSemanticRuntimeBoundary['enqueueTextExchangeRecovery']>>[0];
  type Recorded = Parameters<NonNullable<ConversationSemanticRuntimeBoundary['recordSemanticAnalysisDiagnostics']>>[0];
  type Outcome = 'ENQUEUED' | 'ALREADY_QUEUED' | 'ALREADY_ESTABLISHED' | 'IN_PROGRESS';
  const withDurable = (h: ReturnType<typeof harness>, outcome: Outcome | Error = 'ENQUEUED', deferral: 'DEFERRED' | 'NOT_DEFERRED' = 'NOT_DEFERRED') => {
    const requests: Recovery[] = [];
    const recorded: Recorded[] = [];
    const boundary = h.boundary as ConversationSemanticRuntimeBoundary;
    boundary.deferTextExchangeToAnalysisOrder = jest.fn(async () => deferral);
    boundary.recordSemanticAnalysisDiagnostics = jest.fn(async (request: Recorded) => { recorded.push(request); });
    boundary.enqueueTextExchangeRecovery = jest.fn(async (request: Recovery) => {
      requests.push(request);
      if (outcome instanceof Error) throw outcome;
      return outcome;
    });
    return { requests, recorded };
  };
  const timingOut = () => new RoleScriptedSegmentation({ USER: new CuSegmentationProviderError('TIMEOUT'), ASSISTANT: SEGMENTS.ASSISTANT });

  it('a timed-out establishment is queued durably under the request\'s own work lease, and answers like the deferral (the reply, no temporal)', async () => {
    const h = harness();
    const d = withDurable(h);
    const b = build(h, timingOut());
    const gate = workGate('GRANTED');
    const result = await runForegroundTurnWork(gate, 90_000, () => b.service.establish(USER, exchange));
    expect(result).toEqual({ ...exchange, semanticEstablishment: 'PENDING' });
    expect(result.temporal).toBeUndefined();
    expect(d.requests).toEqual([{ userId: USER, sessionId: SESSION, userTurnId: USER_TURN, assistantTurnId: ASSISTANT_TURN, ownWorkLeaseId: 'lease-semantic' }]);
    expect(h.commitFinalizedExchangeWithFullSemanticChain).not.toHaveBeenCalled();
    expect(d.recorded.map((r) => [r.analysisPath, r.outcome, r.failureClass])).toEqual([['TEXT', 'FAILED', 'PROVIDER_TIMEOUT'], ['TEXT', 'DEFERRED', null]]);
    expect(gate.end).toHaveBeenCalledWith(USER_TURN, 'lease-semantic');
    expect(JSON.stringify([d.requests, d.recorded])).not.toMatch(/[؀-ۿ]/u);
  });

  it('ALREADY_QUEUED is owned durably too; outside a request scope no lease is named', async () => {
    const h = harness();
    const d = withDurable(h, 'ALREADY_QUEUED');
    const result = await build(h, timingOut()).service.establish(USER, exchange);
    expect(result).toEqual({ ...exchange, semanticEstablishment: 'PENDING' });
    expect(d.requests[0].ownWorkLeaseId).toBeNull();
  });

  it('an earlier exchange the catch-up could not analyse goes with this one: ONE enqueue names this exchange (the database takes every earlier one, oldest first)', async () => {
    const EARLIER_USER = '99999999-9999-4999-8999-999999999981';
    const earlier = { userTurn: turn({ id: EARLIER_USER }), assistantTurn: turn({ id: '99999999-9999-4999-8999-999999999982', role: 'ASSISTANT', content: ASSISTANT_CONTENT, source_turn_id: EARLIER_USER }), stranded: false };
    const h = harness({ commit: async () => { throw new Error('connection reset'); } });
    (h.boundary as ConversationSemanticRuntimeBoundary).readUnanalysedWrittenExchanges = jest.fn(async () => [earlier]);
    const d = withDurable(h);
    const b = build(h, new RoleScriptedSegmentation(NO_SEGMENTS));
    expect(await b.service.establish(USER, exchange)).toEqual({ ...exchange, semanticEstablishment: 'PENDING' });
    expect(h.commitRequests.map((r) => r.userBatchId)).toEqual([automaticCommitBatchId(EARLIER_USER)]);
    expect(d.requests.map((r) => [r.userTurnId, r.assistantTurnId])).toEqual([[USER_TURN, ASSISTANT_TURN]]);
  });

  it('a STRUCTURAL failure is queued as well: the worker confirms an integrity failure twice before it is abandoned (B3)', async () => {
    const h = harness({ snapshots: (batchId) => batchId === USER_BATCH ? complete(USER_BATCH, 'USER', 1, 2, 2) : absent() });
    const d = withDurable(h);
    const result = await build(h).service.establish(USER, exchange);
    expect(result).toEqual({ ...exchange, semanticEstablishment: 'PENDING' });
    expect(d.requests).toHaveLength(1);
    expect(d.recorded.map((r) => [r.outcome, r.failureClass])).toEqual([['FAILED', 'STRUCTURAL'], ['DEFERRED', null]]);
  });

  it('negative control: a successful establishment never enqueues - zero extra provider calls, the same commit', async () => {
    const plain = harness();
    const plainBuilt = build(plain);
    await plainBuilt.service.establish(USER, exchange);
    const h = harness();
    const d = withDurable(h);
    const b = build(h);
    const result = await b.service.establish(USER, exchange);
    expect(result.temporal).toBeDefined();
    expect(d.requests).toEqual([]);
    expect(providerCounts(b)).toEqual(providerCounts(plainBuilt));
    expect(h.commitFinalizedExchangeWithFullSemanticChain).toHaveBeenCalledTimes(1);
    expect(d.recorded).toEqual([]);
  });

  it.each([['IN_PROGRESS'], ['ALREADY_ESTABLISHED'], [new Error('socket hang up')]] as const)(
    'not owned durably (%s): today\'s retryable unavailability, and no deferral is recorded', async (outcome) => {
      const h = harness();
      const d = withDurable(h, outcome as Outcome | Error);
      await expect(build(h, timingOut()).service.establish(USER, exchange)).rejects.toBeInstanceOf(ServiceUnavailableException);
      expect(d.requests).toHaveLength(1);
      expect(d.recorded.map((r) => r.outcome)).toEqual(['FAILED']);
    });

  it('a later message of the session joins the queue behind it (the deferral): nothing evaluated, nothing enqueued, nothing committed', async () => {
    const h = harness();
    const d = withDurable(h, 'ENQUEUED', 'DEFERRED');
    const b = build(h);
    expect(await b.service.establish(USER, exchange)).toEqual({ ...exchange, semanticEstablishment: 'PENDING' });
    expect(providerCounts(b)).toEqual([0, 0, 0, 0, 0]);
    expect(d.requests).toEqual([]);
    expect(h.commitFinalizedExchangeWithFullSemanticChain).not.toHaveBeenCalled();
    expect(d.recorded.map((r) => r.outcome)).toEqual(['DEFERRED']);
  });

  // T6-B5 (PO Q5): a success answer only when the durable acceptance landed, and it says which state the exchange is in.
  it('B5: an established exchange states COMPLETED with its temporal delivery; a durably queued failure states PENDING without one', async () => {
    const ok = harness();
    withDurable(ok);
    const done = await build(ok).service.establish(USER, exchange);
    expect([done.semanticEstablishment, done.temporal !== undefined]).toEqual(['COMPLETED', true]);
    const failed = harness();
    withDurable(failed);
    const pending = await build(failed, timingOut()).service.establish(USER, exchange);
    expect([pending.semanticEstablishment, pending.temporal]).toEqual(['PENDING', undefined]);
    expect(pending.assistantTurn).toBe(exchange.assistantTurn);
  });

  it('B5: never an unconditional success - the durable enqueue failing (thrown, or not owned) answers 503, never PENDING', async () => {
    for (const outcome of [new Error('connection reset'), 'IN_PROGRESS', 'ALREADY_ESTABLISHED'] as const) {
      const h = harness();
      const d = withDurable(h, outcome as Outcome | Error);
      await expect(build(h, timingOut()).service.establish(USER, exchange)).rejects.toBeInstanceOf(ServiceUnavailableException);
      expect(d.recorded.map((r) => r.outcome)).not.toContain('DEFERRED');
    }
  });

  it('B5: the identical request retried (idempotent replay re-enters establishment) finds the exchange queued: PENDING again, zero provider calls, nothing enqueued twice', async () => {
    const h = harness();
    const d = withDurable(h);
    const first = build(h, timingOut());
    expect((await first.service.establish(USER, exchange)).semanticEstablishment).toBe('PENDING');
    expect(d.requests).toHaveLength(1);
    // The database now holds the exchange in the order: the replay's deferral answers ALREADY_QUEUED.
    (h.boundary as ConversationSemanticRuntimeBoundary).deferTextExchangeToAnalysisOrder = jest.fn(async () => 'ALREADY_QUEUED' as const);
    const again = build(h, timingOut());
    const replay = await again.service.establish(USER, exchange);
    expect([replay.semanticEstablishment, replay.temporal]).toEqual(['PENDING', undefined]);
    expect(providerCounts(again)).toEqual([0, 0, 0, 0, 0]);
    expect(d.requests).toHaveLength(1);
    expect(h.commitFinalizedExchangeWithFullSemanticChain).not.toHaveBeenCalled();
  });

  // CTKL-01 T6-B R3 (review B5, repro S2): ALREADY_QUEUED names an item in ANY state, so the item's state is read (0226's
  // server_read_text_exchange_analysis_state_v1). COMPLETE: the stored establishment is replayed from storage and stated
  // COMPLETED with its temporal - zero provider calls. ABANDONED_INTEGRITY: stated ABANDONED (it will never be analysed),
  // never PENDING. Only a genuinely pending item is PENDING.
  type QueuedState = Awaited<ReturnType<NonNullable<ConversationSemanticRuntimeBoundary['readTextExchangeAnalysisState']>>>;
  const queued = (h: ReturnType<typeof harness>, state: QueuedState, via: 'DEFER' | 'ENQUEUE' = 'DEFER') => {
    const d = withDurable(h, 'ALREADY_QUEUED');
    const boundary = h.boundary as ConversationSemanticRuntimeBoundary;
    if (via === 'DEFER') boundary.deferTextExchangeToAnalysisOrder = jest.fn(async () => 'ALREADY_QUEUED' as const);
    boundary.readTextExchangeAnalysisState = jest.fn(async () => state);
    return d;
  };
  const stored = (batchId: string) => (batchId === USER_BATCH ? complete(USER_BATCH, 'USER', 1, 2, 4) : complete(ASSISTANT_BATCH, 'ASSISTANT', 3, 2, 4));

  it('R3 B5 (S2): a retried request whose exchange the order already COMPLETED answers COMPLETED with the stored temporal - zero provider calls, nothing enqueued, no DEFERRED record', async () => {
    const h = harness({ snapshots: stored });
    const d = queued(h, 'COMPLETE');
    const b = build(h);
    const result = await b.service.establish(USER, exchange);
    expect(result.semanticEstablishment).toBe('COMPLETED');
    expect(result.temporal).toEqual(expect.objectContaining({ liveHead: 4 }));
    expect(result.temporal?.committedEvents.map((e) => e.sourceTurnId)).toEqual([USER_TURN, ASSISTANT_TURN]);
    expect(providerCounts(b)).toEqual([0, 0, 0, 0, 0]);
    expect(h.commitFinalizedExchangeWithFullSemanticChain).not.toHaveBeenCalled();
    expect(d.requests).toEqual([]);
    expect(d.recorded).toEqual([]);
    expect((h.boundary as ConversationSemanticRuntimeBoundary).readTextExchangeAnalysisState).toHaveBeenCalledWith({ userId: USER, sessionId: SESSION, userTurnId: USER_TURN });
  });

  it('R3 B5: the same on the durable-recovery path (the request failed, the enqueue answers ALREADY_QUEUED, the order completed it meanwhile)', async () => {
    // the first two snapshot reads (the request's own establishment) find nothing; the order's commit is stored by the time it reads again
    const h = harness({ snapshots: (batchId, round) => (round <= 1 ? absent() : stored(batchId)) });
    const d = queued(h, 'COMPLETE', 'ENQUEUE');
    const b = build(h, timingOut());
    const result = await b.service.establish(USER, exchange);
    expect([result.semanticEstablishment, result.temporal?.liveHead]).toEqual(['COMPLETED', 4]);
    expect(d.requests).toHaveLength(1);
    expect(d.recorded.map((r) => r.outcome)).toEqual(['FAILED']);
  });

  it('R3 B5: an exchange the order ABANDONED for integrity answers ABANDONED (not PENDING) - no temporal, zero provider calls, no DEFERRED record', async () => {
    for (const via of ['DEFER', 'ENQUEUE'] as const) {
      const h = harness();
      const d = queued(h, 'ABANDONED_INTEGRITY', via);
      const b = build(h, via === 'ENQUEUE' ? timingOut() : undefined);
      const result = await b.service.establish(USER, exchange);
      expect([result.semanticEstablishment, result.temporal]).toEqual(['ABANDONED', undefined]);
      expect(d.recorded.map((r) => r.outcome)).not.toContain('DEFERRED');
      if (via === 'DEFER') expect(providerCounts(b)).toEqual([0, 0, 0, 0, 0]);
    }
  });

  it('R3 B5: only a genuinely pending item is PENDING (PENDING, CLAIMED, RETRY_WAIT, PARKED, and NONE - a race the order still owns)', async () => {
    for (const state of ['PENDING', 'CLAIMED', 'RETRY_WAIT', 'PARKED', 'NONE'] as const) {
      const h = harness();
      const d = queued(h, state);
      const b = build(h);
      const result = await b.service.establish(USER, exchange);
      expect([result.semanticEstablishment, result.temporal]).toEqual(['PENDING', undefined]);
      expect(providerCounts(b)).toEqual([0, 0, 0, 0, 0]);
      expect(d.recorded.map((r) => r.outcome)).toEqual(['DEFERRED']);
    }
  });

  it('R3 B5: COMPLETE whose stored establishment cannot be replayed is never guessed and never re-asked of a provider: a retryable 503', async () => {
    const h = harness();
    queued(h, 'COMPLETE');
    const b = build(h);
    await expect(b.service.establish(USER, exchange)).rejects.toBeInstanceOf(ServiceUnavailableException);
    expect(providerCounts(b)).toEqual([0, 0, 0, 0, 0]);
  });

  it('B5: a pair that is not completed carries no establishment state (nothing to establish)', async () => {
    const h = harness();
    withDurable(h);
    const partial = { userTurn: exchange.userTurn };
    expect(await build(h).service.establish(USER, partial)).toBe(partial);
  });

  // CTKL-01 T6-B (0226): the fenced exchange commit. The worker's claim token reaches the commit; the written request path
  // carries none. An order refusal (OUT_OF_ORDER: an earlier item of the session is open; NOT_HOLDER: the order holds this
  // exchange) is never retried provider-free and never recorded as an analysis failure: the request hands the exchange to
  // the durable order and answers PENDING, exactly like the deferral.
  it('0226: the worker\'s claim token reaches the exchange commit; the written request path sends none', async () => {
    const worker = harness();
    await build(worker).service.establishExchange(USER, exchange.userTurn, exchange.assistantTurn as ConversationTurn,
      { backgroundPermitHeld: true, analysisPath: 'CALL_EXCHANGE', claimToken: 'token-1' });
    expect(worker.commitRequests[0].claimToken).toBe('token-1');
    const request = harness();
    withDurable(request);
    await build(request).service.establish(USER, exchange);
    expect('claimToken' in request.commitRequests[0]).toBe(false);
  });

  it.each([['OUT_OF_ORDER'], ['NOT_HOLDER']] as const)('0226: a written commit refused for order (%s) joins the durable order and answers PENDING - no provider-free retry, no FAILED record', async (reason) => {
    const h = harness({ commit: async () => { throw new CallHalfOrderError(reason); } });
    const d = withDurable(h);
    const b = build(h);
    const result = await b.service.establish(USER, exchange);
    expect([result.semanticEstablishment, result.temporal]).toEqual(['PENDING', undefined]);
    expect(h.commitRequests).toHaveLength(1);
    expect(h.commitRequests.every((r) => r.userBatchId === USER_BATCH)).toBe(true);
    expect(d.requests.map((r) => r.userTurnId)).toEqual([USER_TURN]);
    expect(d.recorded.map((r) => r.outcome)).toEqual(['DEFERRED']);
  });

  // RE-ANCHORED by CTKL-01 T6-B R3 (review item 7): the worker's NOT_HOLDER after a PROVIDER attempt is a lost claim of a
  // PAID attempt: still a CallHalfOrderError (never an outage, never retried here), but recorded as the paid timeout it was
  // (PROVIDER_TIMEOUT + CALL_ANALYSIS_CLAIM_LOST), so the paid bound and the provider-free completion apply. A
  // PROVIDER_FREE attempt (nothing paid) and an OUT_OF_ORDER refusal record nothing.
  it('0226 / R3: on the worker\'s exchange path a fence refusal stays an order refusal, never an outage; a lost claim of a PAID attempt is recorded as a paid timeout', async () => {
    const h = harness({ commit: async () => { throw new CallHalfOrderError('NOT_HOLDER'); } });
    const d = withDurable(h);
    const refused = build(h).service.establishExchange(USER, exchange.userTurn, exchange.assistantTurn as ConversationTurn,
      { backgroundPermitHeld: true, analysisPath: 'CALL_EXCHANGE', claimToken: 'stale-token' });
    await expect(refused).rejects.toBeInstanceOf(CallHalfOrderError);
    await expect(refused).rejects.toMatchObject({ reason: 'NOT_HOLDER' });
    expect(d.recorded.map((r) => [r.analysisPath, r.outcome, r.failureClass, r.codes])).toEqual([['CALL_EXCHANGE', 'FAILED', 'PROVIDER_TIMEOUT', ['CALL_ANALYSIS_CLAIM_LOST']]]);
    for (const [reason, mode] of [['NOT_HOLDER', 'PROVIDER_FREE'], ['OUT_OF_ORDER', 'PROVIDER']] as const) {
      const q = harness({ commit: async () => { throw new CallHalfOrderError(reason); } });
      const e = withDurable(q);
      await expect(build(q).service.establishExchange(USER, exchange.userTurn, exchange.assistantTurn as ConversationTurn,
        { backgroundPermitHeld: true, analysisPath: 'CALL_EXCHANGE', claimToken: 'stale-token', mode })).rejects.toBeInstanceOf(CallHalfOrderError);
      expect(e.recorded).toEqual([]);
    }
  });

  it('a runtime without the recovery command keeps today\'s behaviour exactly (503)', async () => {
    const h = harness();
    await expect(build(h, timingOut()).service.establish(USER, exchange)).rejects.toBeInstanceOf(ServiceUnavailableException);
  });
});

// CROSS-TOPIC-KNOWLEDGE-LINKS-01 (0221, AEA-DESIGN-v1 Addendum B-8): THE ACCEPTANCE SCENARIO, with FAKE providers only.
//
// REAL: the establishment service (the request's establish(), its failure handler, establishExchange), the call analysis
// worker (scan / drain / claim / permit / establish / settle, modeFor, failureOf) and the post-response safety net adapter
// (DurableSemanticFrontierRecovery). MODELLED in memory, each rule the one migration 0221 / 0220 implement and
// verify-migration-0221.mjs proves on PostgreSQL: the analysis order (call-less EXCHANGE items; ENQUEUED / ALREADY_QUEUED /
// ALREADY_ESTABLISHED / IN_PROGRESS past the caller's own lease; attempts seeded from the paid-failure diagnostics; the
// claim with its 120 s item lease reclaimed once lapsed; the settlement, COMPLETE only when committed), the committed
// batches (the coordinator's commit; a replay reads them back complete), 0220's readiness (ESTABLISHED / PENDING / NEVER
// / NOT_ESTABLISHED) and the post-response dispatch's frontier gate: candidate generation forms knowledge from the source
// exchange's committed units only when readiness is ESTABLISHED. The real dispatcher is NOT driven here (its frontier rule
// is the universe builder's, equal to readiness on every state - verify-migration-0220 E3).
describe('CROSS-TOPIC-KNOWLEDGE-LINKS-01 (0221) acceptance: a failed disclosure is understood with no further message', () => {
  class TimesOutFirst extends RoleScriptedSegmentation {
    private failed = false;
    override async propose(request: CuSegmentationRequest): Promise<{ units: readonly SourceAnchor[] }> {
      if (request.sourceRole === 'USER' && !this.failed) {
        this.failed = true;
        this.requests.push(request);
        throw new CuSegmentationProviderError('TIMEOUT');
      }
      return super.propose(request);
    }
  }
  type Item = {
    callId: null; callTurnIndex: number; half: 'EXCHANGE'; turnId: string; assistantTurnId: string; state: string; attemptCount: number;
    claimToken: string | null; leaseUntil: number; providerFree: boolean;
  };
  type Enqueued = 'ENQUEUED' | 'ALREADY_QUEUED' | 'ALREADY_ESTABLISHED' | 'IN_PROGRESS';
  const LIVE_STATES = ['PENDING', 'CLAIMED', 'RETRY_WAIT', 'PARKED'];
  function world() {
    const w = {
      now: 0, committed: false, items: [] as Item[], diagnostics: [] as { turn: string; outcome: string; cls: string | null }[],
      leases: new Set<string>(), enqueues: [] as { userTurnId: string; ownLease: string | null }[],
    };
    const paid = (turnId: string) => w.diagnostics.filter((d) => d.turn === turnId && d.outcome === 'FAILED'
      && ['PROVIDER_TIMEOUT', 'PROVIDER_REJECTED', 'INTERNAL', 'STALE'].includes(d.cls ?? '')).length;
    const enqueue = (userTurnId: string, ownLease: string | null): Enqueued => {
      w.enqueues.push({ userTurnId, ownLease });
      if (w.items.some((i) => i.turnId === userTurnId)) return 'ALREADY_QUEUED';
      if (w.committed) return 'ALREADY_ESTABLISHED';
      if ([...w.leases].some((l) => l !== ownLease)) return 'IN_PROGRESS';
      w.items.push({ callId: null, callTurnIndex: w.items.length + 1, half: 'EXCHANGE', turnId: userTurnId, assistantTurnId: ASSISTANT_TURN, state: 'PENDING',
        attemptCount: Math.min(paid(userTurnId), 3), claimToken: null, leaseUntil: 0, providerFree: false });
      return 'ENQUEUED';
    };
    const store: CallAnalysisStore = {
      listSessions: async () => (w.items.some((i) => LIVE_STATES.includes(i.state)) ? [{ sessionId: SESSION, userId: USER }] : []),
      claim: async (_session, token): Promise<CallAnalysisClaim> => {
        const head = w.items.find((i) => LIVE_STATES.includes(i.state));
        if (!head) return { outcome: 'IDLE' };
        if (head.state === 'CLAIMED' && head.leaseUntil > w.now && head.claimToken !== token) return { outcome: 'WAITING', nextAttemptAt: null };
        Object.assign(head, { state: 'CLAIMED', claimToken: token, leaseUntil: w.now + 120_000, attemptCount: head.attemptCount + 1 });
        return {
          outcome: 'CLAIMED', callId: head.callId, callTurnIndex: head.callTurnIndex, half: 'EXCHANGE', userId: USER, turnId: head.turnId,
          assistantTurnId: head.assistantTurnId, attemptCount: head.attemptCount, providerFree: head.providerFree,
        };
      },
      settle: async (input) => {
        const item = w.items.find((i) => i.callId === input.callId && i.callTurnIndex === input.callTurnIndex && i.half === input.half);
        if (!item) return { outcome: 'NOT_FOUND', queueState: null, nextAttemptAt: null };
        if (item.claimToken !== input.claimToken) return { outcome: 'NOT_HOLDER', queueState: item.state, nextAttemptAt: null };
        if (input.outcome === 'COMPLETE' && !w.committed) throw new Error('CALL_ANALYSIS_ITEM_NOT_ESTABLISHED');
        item.state = input.outcome === 'COMPLETE' ? 'COMPLETE' : input.outcome === 'RELEASE' ? 'PENDING' : 'RETRY_WAIT';
        item.claimToken = null;
        return { outcome: 'SETTLED', queueState: item.state, nextAttemptAt: null };
      },
      readTurns: async (_u, _s, ids) => [userTurn, assistantTurn].filter((t) => ids.includes(t.id)),
      listUnsettledExchanges: async () => [],
      readCallContext: async () => [],
      storeSafety: async () => 'STORED',
      closeEndedExchange: async () => 'CLOSED',
      readFailureClass: async (_u, turnId) => [...w.diagnostics].reverse().find((d) => d.turn === turnId && d.outcome === 'FAILED')?.cls ?? null,
    };
    const readiness = () => (w.committed ? 'ESTABLISHED'
      : w.items.some((i) => LIVE_STATES.includes(i.state)) ? 'PENDING'
        : w.items.some((i) => i.state === 'ABANDONED_INTEGRITY') ? 'NEVER' : 'NOT_ESTABLISHED');
    return { w, store, enqueue, readiness };
  }
  const REPLAY = (batchId: string) => (batchId === USER_BATCH
    ? complete(USER_BATCH, 'USER', 1, 2, 4, { live_focus_transition_count: 2, live_focus_transitions: [{ sessionPosition: 1, to: thread(T_AHMED) }, { sessionPosition: 2, to: thread(T_MANAGER) }], session_live_focus: thread(T_AHMED), session_live_focus_sp: 3 })
    : complete(ASSISTANT_BATCH, 'ASSISTANT', 3, 2, 4, { live_focus_transition_count: 1, live_focus_transitions: [{ sessionPosition: 3, to: thread(T_AHMED) }], session_live_focus: thread(T_AHMED), session_live_focus_sp: 3 }));
  function scenario() {
    const m = world();
    const h = harness({
      snapshots: (batchId) => (m.w.committed ? REPLAY(batchId) : absent()),
      commit: async (request) => { m.w.committed = true; return defaultCommit(request); },
    });
    const boundary = h.boundary as ConversationSemanticRuntimeBoundary;
    boundary.deferTextExchangeToAnalysisOrder = jest.fn(async () => (m.w.items.some((i) => LIVE_STATES.includes(i.state)) ? 'DEFERRED' as const : 'NOT_DEFERRED' as const));
    boundary.recordSemanticAnalysisDiagnostics = jest.fn(async (r: { sourceTurnId: string; outcome: string; failureClass: string | null }) => {
      m.w.diagnostics.push({ turn: r.sourceTurnId, outcome: r.outcome, cls: r.failureClass });
    });
    boundary.enqueueTextExchangeRecovery = jest.fn(async (r: { userTurnId: string; ownWorkLeaseId: string | null }) => m.enqueue(r.userTurnId, r.ownWorkLeaseId));
    const b = build(h, new TimesOutFirst(SEGMENTS));
    const permits: BackgroundPermitGate = { acquire: jest.fn(async () => ({ waitedMs: 0, release: async () => undefined })) };
    const newWorker = (store: CallAnalysisStore = m.store) => {
      const worker = new CallAnalysisWorker({ store, semantic: b.service, permits, safety: { settleEndedCallSafety: async () => undefined }, start: 'AT_COMMIT',
        maxClaimHoldMs: callAnalysisClaimBoundMs(CALL_ANALYSIS_POLICY.permitWaitMs, { segmentationMs: 5_000, focusMs: 8_000, threadMs: 8_000, continuityMs: 8_000, unitsPerHalf: 64 }) });
      (worker as unknown as { stopped: boolean }).stopped = false;
      return worker;
    };
    /** The post-response dispatch's frontier gate: knowledge forms from the committed source units only when ESTABLISHED. */
    const dispatch = () => (m.readiness() === 'ESTABLISHED'
      ? { stage: 'CANDIDATE_GENERATION', evidenceUnits: h.commitRequests.at(-1)?.userUnits.length ?? 0 }
      : { stage: m.readiness() === 'NEVER' ? 'FRONTIER_NEVER' : 'FRONTIER_WAIT', evidenceUnits: 0 });
    return { m, h, b, newWorker, dispatch };
  }
  const leaseGate = (m: ReturnType<typeof world>) => ({
    begin: jest.fn(async () => { m.w.leases.add('lease-semantic'); return { outcome: 'GRANTED' as const, leaseId: 'lease-semantic' }; }),
    end: jest.fn(async () => { m.w.leases.delete('lease-semantic'); }),
  });

  it('the disclosure\'s establishment times out in the request; with no further message the worker establishes it; readiness ESTABLISHED; knowledge forms', async () => {
    const { m, h, b, newWorker, dispatch } = scenario();
    // 1. The request: the reply was finalized; its establishment times out; the request answers with the reply (200).
    const result = await runForegroundTurnWork(leaseGate(m), 90_000, () => b.service.establish(USER, exchange));
    expect(result).toEqual({ ...exchange, semanticEstablishment: 'PENDING' });
    expect(result.temporal).toBeUndefined();
    expect(h.commitFinalizedExchangeWithFullSemanticChain).not.toHaveBeenCalled();
    expect(m.w.items.map((i) => [i.callId, i.state, i.attemptCount])).toEqual([[null, 'PENDING', 1]]);
    expect(m.w.enqueues).toEqual([{ userTurnId: USER_TURN, ownLease: 'lease-semantic' }]);
    expect(m.w.leases.size).toBe(0);
    expect(m.readiness()).toBe('PENDING');
    expect(dispatch().stage).toBe('FRONTIER_WAIT');
    const requestCalls = providerCounts(b);
    // 2. No further request. The worker's own scan finds the session and drains it.
    const worker = newWorker();
    const drained = jest.spyOn(worker, 'drain');
    await worker.scan();
    await new Promise((resolve) => { setImmediate(resolve); });
    await Promise.all(drained.mock.results.map((r) => r.value));
    expect(drained).toHaveBeenCalledWith(SESSION);
    expect(h.commitFinalizedExchangeWithFullSemanticChain).toHaveBeenCalledTimes(1);
    expect(m.w.items.map((i) => [i.state, i.attemptCount])).toEqual([['COMPLETE', 2]]);
    // 3. Readiness ESTABLISHED; the post-response dispatch forms knowledge from the committed disclosure.
    expect(m.readiness()).toBe('ESTABLISHED');
    expect(dispatch()).toEqual({ stage: 'CANDIDATE_GENERATION', evidenceUnits: 2 });
    // The worker's attempt asked the segmentation provider once per turn (the second paid attempt of ONE bound of three).
    expect(providerCounts(b)[0] - requestCalls[0]).toBe(2);
    expect(m.w.diagnostics.map((d) => [d.outcome, d.cls])).toEqual([['FAILED', 'PROVIDER_TIMEOUT'], ['DEFERRED', null]]);
    await worker.stop();
  });

  it('variant: the worker dies after its commit, before its settlement; the lease lapses; the next worker replays with ZERO provider calls and no second commit', async () => {
    const { m, h, b, newWorker, dispatch } = scenario();
    await runForegroundTurnWork(leaseGate(m), 90_000, () => b.service.establish(USER, exchange));
    // Worker A: its settlement never lands (the process died between the commit and the settle).
    const dying: CallAnalysisStore = { ...m.store, settle: async () => { throw new Error('process killed'); } };
    const a = newWorker(dying);
    await a.drain(SESSION);
    expect(h.commitFinalizedExchangeWithFullSemanticChain).toHaveBeenCalledTimes(1);
    expect(m.w.items[0].state).toBe('CLAIMED');
    expect(m.readiness()).toBe('ESTABLISHED');
    const before = providerCounts(b);
    // Within the item lease another worker only waits.
    const early = newWorker();
    await early.drain(SESSION);
    expect([m.w.items[0].state, m.w.items[0].attemptCount]).toEqual(['CLAIMED', 2]);
    // The 120 s item lease lapses: worker B reclaims the item and replays it from storage.
    m.w.now += 120_001;
    const worker = newWorker();
    await worker.drain(SESSION);
    expect(providerCounts(b)).toEqual(before);
    expect(h.commitFinalizedExchangeWithFullSemanticChain).toHaveBeenCalledTimes(1);
    expect(m.w.items.map((i) => [i.state, i.attemptCount])).toEqual([['COMPLETE', 3]]);
    expect(dispatch()).toEqual({ stage: 'CANDIDATE_GENERATION', evidenceUnits: 2 });
    await Promise.all([a.stop(), early.stop(), worker.stop()]);
  });

  it('variant: the request died before its failure handler ran; the post-response ceiling\'s safety net queues it (IN_PROGRESS while a request holds a lease)', async () => {
    const { m, h, newWorker, dispatch } = scenario();
    const rpc = jest.fn(async (_name: string, args: Record<string, unknown>) => m.enqueue(args.p_user_turn_id as string, args.p_own_work_lease_id as string | null));
    const net = new DurableSemanticFrontierRecovery({ rpc } as unknown as SupabaseServiceRoleApiService);
    m.w.leases.add('another-request');
    expect(await net.recover({ userId: USER, sessionId: SESSION, turnId: USER_TURN })).toBe('UNAVAILABLE');
    expect(m.w.items).toEqual([]);
    m.w.leases.clear();
    expect(m.readiness()).toBe('NOT_ESTABLISHED');
    expect(await net.recover({ userId: USER, sessionId: SESSION, turnId: USER_TURN })).toBe('RECOVERY_SCHEDULED');
    expect(await net.recover({ userId: USER, sessionId: SESSION, turnId: USER_TURN })).toBe('RECOVERY_SCHEDULED');
    expect(m.w.items).toHaveLength(1);
    expect(m.readiness()).toBe('PENDING');
    const worker = newWorker();
    await worker.drain(SESSION);
    expect(h.commitFinalizedExchangeWithFullSemanticChain).toHaveBeenCalledTimes(1);
    expect(dispatch()).toEqual({ stage: 'CANDIDATE_GENERATION', evidenceUnits: 2 });
    expect(rpc.mock.calls.every(([name, args]) => name === 'server_enqueue_text_exchange_recovery_v1' && args.p_assistant_turn_id === null && args.p_own_work_lease_id === null)).toBe(true);
    await worker.stop();
  });

  it('negative control: without the durable recovery (today\'s runtime) the same failure is a 503 and nothing establishes it without another message', async () => {
    const { m, h, b, newWorker, dispatch } = scenario();
    delete (h.boundary as ConversationSemanticRuntimeBoundary).enqueueTextExchangeRecovery;
    await expect(runForegroundTurnWork(leaseGate(m), 90_000, () => b.service.establish(USER, exchange))).rejects.toBeInstanceOf(ServiceUnavailableException);
    const worker = newWorker();
    await worker.scan();
    await worker.drain(SESSION);
    expect(h.commitFinalizedExchangeWithFullSemanticChain).not.toHaveBeenCalled();
    expect(m.readiness()).toBe('NOT_ESTABLISHED');
    expect(dispatch().stage).toBe('FRONTIER_WAIT');
    await worker.stop();
  });
});

describe('TASK 11: a written exchange is handed to the durable analysis order instead of being analysed inside the request', () => {
  type Recovery = Parameters<NonNullable<ConversationSemanticRuntimeBoundary['enqueueTextExchangeRecovery']>>[0];
  type Recorded = Parameters<NonNullable<ConversationSemanticRuntimeBoundary['recordSemanticAnalysisDiagnostics']>>[0];
  type Outcome = 'ENQUEUED' | 'ALREADY_QUEUED' | 'ALREADY_ESTABLISHED' | 'IN_PROGRESS';
  const order = (h: ReturnType<typeof harness>, outcome: Outcome | Error = 'ENQUEUED') => {
    const requests: Recovery[] = [];
    const recorded: Recorded[] = [];
    const boundary = h.boundary as ConversationSemanticRuntimeBoundary;
    boundary.deferTextExchangeToAnalysisOrder = jest.fn(async () => 'NOT_DEFERRED' as const);
    boundary.recordSemanticAnalysisDiagnostics = jest.fn(async (request: Recorded) => { recorded.push(request); });
    boundary.readUnanalysedWrittenExchanges = jest.fn(async () => []);
    boundary.enqueueTextExchangeRecovery = jest.fn(async (request: Recovery) => {
      requests.push(request);
      if (outcome instanceof Error) throw outcome;
      return outcome;
    });
    return { requests, recorded, boundary };
  };
  const handingOff = (h: ReturnType<typeof harness>, enabled = true) => {
    const b = build(h);
    const service = new ConversationSemanticEstablishmentService(h.boundary, b.segmentationFactory, b.focusFactory, b.threadFactory, b.continuityFactory,
      undefined, { handOffToAnalysisOrder: enabled });
    return { ...b, service };
  };
  const stored = (batchId: string) => (batchId === USER_BATCH ? complete(USER_BATCH, 'USER', 1, 2, 4) : complete(ASSISTANT_BATCH, 'ASSISTANT', 3, 2, 4));
  const bindings = (b: ReturnType<typeof handingOff>) => [b.segmentationFactory, b.focusFactory, b.threadFactory, b.continuityFactory].map((f) => f.mock.calls.length);

  it('nothing stored: ONE enqueue under the request\'s own work lease, PENDING at once - no provider, no binding, no context, no commit, no catch-up', async () => {
    const h = harness();
    const d = order(h);
    const b = handingOff(h);
    const gate = workGate('GRANTED');
    const result = await runForegroundTurnWork(gate, 90_000, async () => {
      // the reply's generation took this exchange's work lease before the semantic phase
      await enterForegroundTurnWork(SESSION, USER_TURN);
      return b.service.establish(USER, exchange);
    });
    expect(result).toEqual({ ...exchange, semanticEstablishment: 'PENDING' });
    expect(result.temporal).toBeUndefined();
    expect(d.requests).toEqual([{ userId: USER, sessionId: SESSION, userTurnId: USER_TURN, assistantTurnId: ASSISTANT_TURN, ownWorkLeaseId: 'lease-semantic' }]);
    expect(providerCounts(b)).toEqual([0, 0, 0, 0, 0]);
    expect(bindings(b)).toEqual([0, 0, 0, 0]);
    expect(h.readRuntimeContext).not.toHaveBeenCalled();
    expect(h.commitFinalizedExchangeWithFullSemanticChain).not.toHaveBeenCalled();
    expect(d.boundary.readUnanalysedWrittenExchanges).not.toHaveBeenCalled();
    expect(d.recorded.map((r) => [r.analysisPath, r.outcome, r.failureClass])).toEqual([['TEXT', 'DEFERRED', null]]);
    // the lease goes back when the request ends: right after the reply and the enqueue
    expect(gate.begin).toHaveBeenCalledTimes(1);
    expect(gate.end).toHaveBeenCalledWith(USER_TURN, 'lease-semantic');
    expect(JSON.stringify([d.requests, d.recorded])).not.toMatch(/[؀-ۿ]/u);
  });

  it('stored batches: replayed COMPLETED as before, zero providers, and nothing is enqueued', async () => {
    const h = harness({ snapshots: stored });
    const d = order(h);
    const b = handingOff(h);
    const result = await b.service.establish(USER, exchange);
    expect([result.semanticEstablishment, result.temporal?.liveHead]).toEqual(['COMPLETED', 4]);
    expect(d.requests).toEqual([]);
    expect(providerCounts(b)).toEqual([0, 0, 0, 0, 0]);
    expect(h.commitFinalizedExchangeWithFullSemanticChain).not.toHaveBeenCalled();
  });

  it('ALREADY_QUEUED (a replay of the same exchange while the order holds it): PENDING, zero providers; a COMPLETE item answers its stored establishment', async () => {
    const h = harness();
    const d = order(h, 'ALREADY_QUEUED');
    d.boundary.readTextExchangeAnalysisState = jest.fn(async () => 'CLAIMED' as const);
    const b = handingOff(h);
    expect(await b.service.establish(USER, exchange)).toEqual({ ...exchange, semanticEstablishment: 'PENDING' });
    expect(d.requests).toHaveLength(1);
    expect(d.requests[0].ownWorkLeaseId).toBeNull();
    expect(providerCounts(b)).toEqual([0, 0, 0, 0, 0]);
    expect(h.commitFinalizedExchangeWithFullSemanticChain).not.toHaveBeenCalled();

    // the worker committed between the hand-off's own read and the enqueue's answer
    const done = harness({ snapshots: (batchId, round) => (round <= 1 ? absent() : stored(batchId)) });
    const dd = order(done, 'ALREADY_QUEUED');
    dd.boundary.readTextExchangeAnalysisState = jest.fn(async () => 'COMPLETE' as const);
    const bd = handingOff(done);
    const completed = await bd.service.establish(USER, exchange);
    expect([completed.semanticEstablishment, completed.temporal?.liveHead]).toEqual(['COMPLETED', 4]);
    expect(providerCounts(bd)).toEqual([0, 0, 0, 0, 0]);
  });

  it('the order did not take it (the enqueue throws - a live call, a transport failure - or answers IN_PROGRESS / ALREADY_ESTABLISHED): the inline path runs exactly as before', async () => {
    const inline = build();
    const expected = await inline.service.establish(USER, exchange);
    for (const outcome of [new Error('LIVE_CALL_IN_PROGRESS'), 'IN_PROGRESS', 'ALREADY_ESTABLISHED'] as const) {
      const h = harness();
      const d = order(h, outcome);
      const b = handingOff(h);
      expect(await b.service.establish(USER, exchange)).toEqual(expected);
      expect(d.requests).toHaveLength(1);
      expect(providerCounts(b)).toEqual(providerCounts(inline));
      expect(h.commitRequests).toEqual(inline.h.commitRequests);
      expect(d.boundary.readUnanalysedWrittenExchanges).toHaveBeenCalledTimes(1);
      expect(d.recorded.map((r) => r.outcome)).not.toContain('DEFERRED');
    }
  });

  it('a stored state that cannot be read, or is partial, is never handed off: the inline path decides (and fails closed) as before', async () => {
    const h = harness({ snapshots: (batchId) => (batchId === USER_BATCH ? complete(USER_BATCH, 'USER', 1, 2, 2) : absent()) });
    const b = handingOff(h);
    await expect(b.service.establish(USER, exchange)).rejects.toBeInstanceOf(ServiceUnavailableException);
    expect(providerCounts(b)).toEqual([0, 0, 0, 0, 0]);
  });

  it('an exchange behind open items is still deferred first: the hand-off is never asked, and the order keeps it behind them', async () => {
    const h = harness();
    const d = order(h);
    d.boundary.deferTextExchangeToAnalysisOrder = jest.fn(async () => 'DEFERRED' as const);
    const b = handingOff(h);
    expect(await b.service.establish(USER, exchange)).toEqual({ ...exchange, semanticEstablishment: 'PENDING' });
    expect(d.requests).toEqual([]);
    expect(h.readIntegratedBatchSnapshot).not.toHaveBeenCalled();
  });

  it('OFF (the default, and a process with no worker): the request establishes inline and the order is not asked', async () => {
    for (const service of [(h: ReturnType<typeof harness>) => build(h), (h: ReturnType<typeof harness>) => handingOff(h, false)]) {
      const h = harness();
      const d = order(h);
      const b = service(h);
      const result = await b.service.establish(USER, exchange);
      expect(result.semanticEstablishment).toBe('COMPLETED');
      expect(result.temporal).toBeDefined();
      expect(d.requests).toEqual([]);
      expect(h.commitFinalizedExchangeWithFullSemanticChain).toHaveBeenCalledTimes(1);
    }
  });
});

// ISR-01 Stage 2 (WP2.1 / WP2.5): who judges an item - the three present judges (LEGACY), the present judges with the ONE
// interpretation watching (SHADOW), or the ONE interpretation through the interpretation writer (ACTIVE). The fake runtime
// answers a real, validated interpretation of the exact input the service hands it; every sentence is this file's own
// synthetic fixture.
describe('ISR-01 Stage 2: the unified interpretation under its activation mode', () => {
  type Use = 'LEGACY' | 'SHADOW' | 'ACTIVE' | 'HELD';
  type Diagnostics = Parameters<NonNullable<ConversationSemanticRuntimeBoundary['recordSemanticAnalysisDiagnostics']>>[0];
  type Understood = Parameters<NonNullable<ConversationSemanticRuntimeBoundary['recordThreadUnderstanding']>>[0];
  const CALL = '99999999-9999-4999-8999-999999999999';
  const settle = () => new Promise((resolve) => setTimeout(resolve, 25));

  /** U1 starts Ahmed (TE-01, named), U2 starts the manager (a strand), A1 returns to Ahmed, A2 is no subject. */
  const proposalFor = (request: InterpretationRequest): InterpretationProposal => {
    const reading = (ref: string, subjectRef: string | null, quote: string | null, owner: 'STATED' | 'PROPOSED'): UnitReadingProposal => ({
      unit: ref, functions: ['INFORM_REPORT'], position: 'UNMARKED', replyTo: null,
      subject: subjectRef === null ? { kind: 'NONE', ref: null, reason: 'INCIDENTAL_OR_SUBORDINATE', quote: null, owner }
        : { kind: 'NEW', ref: subjectRef, reason: 'DIRECT_SUBJECT', quote, owner },
    });
    const byText = new Map<string, [string | null, string | null]>([[U1, ['N1', 'أحمد']], [U2, ['N2', 'المدير']], [A1, ['N1', 'أحمد']], [A2, [null, null]]]);
    const units = request.units.map((unit) => reading(unit.ref, ...(byText.get(unit.text) ?? [null, null]), unit.speaker === 'USER' ? 'STATED' : 'PROPOSED'));
    const first = request.units.find((unit) => unit.text === U1);
    const used = new Set(units.map((unit) => unit.subject.ref));
    return {
      units,
      subjects: [
        ...(used.has('N1') ? [{ ref: 'N1', sameAs: null, unsureBetween: [], isTopic: first !== undefined, path: first === undefined ? null : 'TE-01' as const, evidence: first === undefined ? [] : [first.ref],
          selectionQuote: first === undefined ? null : U1, name: first === undefined ? null : 'أحمد', gist: first === undefined ? null : 'أحمد بقى بيقلقه.', related: [] }] : []),
        ...(used.has('N2') ? [{ ref: 'N2', sameAs: null, unsureBetween: [], isTopic: false, path: null, evidence: [], selectionQuote: null, name: null, gist: null, related: [] }] : []),
      ],
      topicUpdates: [],
      signals: first === undefined ? [] : [{ kind: 'SUBJECT_CLEAR' as const, unit: first.ref, subject: 'N1' }],
    };
  };
  function fakeInterpretation(use: Use | Error, answer: (input: InterpretationContextInput) => Promise<InterpretedItem> = async (input) => {
    const request = buildInterpretationRequest({ sequence: input.sequence, priorContext: input.priorContext, focusAttentionHistory: input.focusAttentionHistory,
      focusThreadBindings: input.focusThreadBindings, worldTopics: [] });
    const validated = validateInterpretation(proposalFor(request), request);
    if (validated.outcome !== 'VALID') throw new Error('fixture interpretation must be valid');
    return { request, validated, durationMs: 1, reasked: false, headRevisionIds: new Map(),
      binding: { provider: { interpret: async () => proposalFor(request) }, providerName: 'INTERPRETER', providerModel: 'interpreter-model', promptVersion: 'isr-01-interpretation-v1', reasoningEffort: 'medium' } };
  }) {
    return {
      mode: jest.fn(async () => { if (use instanceof Error) throw use; return use; }),
      interpret: jest.fn(answer),
      recordKnowledge: jest.fn(async (_input: unknown) => ({ applied: 1, refused: [] as string[] })),
      recordOutcome: jest.fn(async (_input: unknown) => undefined),
      recordShadow: jest.fn(async (_input: unknown) => undefined),
      recordFailure: jest.fn(async (_input: unknown, _cause?: unknown) => undefined),
      enqueueConsolidation: jest.fn(async (_userId: string, _sessionId: string, _triggers: readonly unknown[]) => undefined),
    };
  }
  function stage2(options: { evidence?: string; interpretation?: ReturnType<typeof fakeInterpretation>; writer?: boolean; permits?: BackgroundPermitGate; harness?: Partial<Harness>; wiring?: SemanticEstablishmentWiring } = {}) {
    const h = harness(options.harness);
    const diagnostics: Diagnostics[] = [];
    const understood: Understood[] = [];
    const halfCommits: CommitCallHalfWithFullSemanticChainRequest[] = [];
    const boundary: ConversationSemanticRuntimeBoundary = {
      ...h.boundary,
      ...(options.writer === false ? {} : { interpretationWriter: true }),
      ...(options.evidence === undefined ? {} : { readCognitionEvidence: jest.fn(async () => options.evidence as string) as unknown as NonNullable<ConversationSemanticRuntimeBoundary['readCognitionEvidence']> }),
      recordSemanticAnalysisDiagnostics: jest.fn(async (request: Diagnostics) => { diagnostics.push(request); }),
      recordThreadUnderstanding: jest.fn(async (request: Understood) => { understood.push(request); return undefined as never; }),
      commitCallHalfWithFullSemanticChain: jest.fn(async (request: CommitCallHalfWithFullSemanticChainRequest) => {
        halfCommits.push(request);
        const n = request.units.length;
        return { outcome: 'COMMITTED', live_head: n === 0 ? null : n, live_focus: NONE, live_focus_sp: null, live_focus_transitions: [],
          unit_event: n === 0 ? null : { commit_batch_id: request.batchId, user_id: USER, session_id: SESSION, source_turn_id: request.sourceTurnId, first_sp: 1, last_sp: n, unit_count: n, created_at: 'now' } } as CallHalfWithFullSemanticChainResult;
      }),
    };
    const segmentation = new RoleScriptedSegmentation(SEGMENTS);
    const focus = new RecordingFocusProvider(FOCUS_SCENARIO);
    const threadProvider = new RecordingThreadProvider(THREAD_SCENARIO);
    const continuity = FakeThreadContinuityProvider.nominatingAll(DISTINCT);
    const factories = { focus: jest.fn(() => focusBinding(focus)), thread: jest.fn(() => threadBinding(threadProvider)), continuity: jest.fn(() => continuityBinding(continuity)) };
    const service = new ConversationSemanticEstablishmentService(boundary, () => segmentationBinding(segmentation), factories.focus, factories.thread, factories.continuity,
      options.permits, options.interpretation === undefined ? {} : { interpretation: options.interpretation as unknown as InterpretationRuntime, ...options.wiring });
    const judges = () => [focus.requests.length, threadProvider.requests.length, continuity.screeningRequests.length, continuity.resolutionRequests.length];
    return { service, h, boundary, diagnostics, understood, halfCommits, segmentation, focus, factories, judges, interpretation: options.interpretation };
  }
  const run = (b: ReturnType<typeof stage2>, options: Parameters<ConversationSemanticEstablishmentService['establishExchange']>[3] = {}) =>
    b.service.establishExchange(USER, userTurn, assistantTurn, { analysisPath: 'CALL_EXCHANGE', attempt: 1, ...options });

  it('(a) no interpretation composed, or mode LEGACY: byte-identical legacy behaviour - three judges, the present writer', async () => {
    const plain = build();
    await plain.service.establishExchange(USER, userTurn, assistantTurn, { analysisPath: 'CALL_EXCHANGE', attempt: 1 });
    const [expected] = plain.h.commitRequests;
    const expectedJudges = providerCounts(plain).slice(1);
    expect(expectedJudges[0]).toBeGreaterThan(0);

    for (const options of [{ evidence: 'PROCEED' }, { evidence: 'PROCEED', interpretation: fakeInterpretation('LEGACY') }, { interpretation: fakeInterpretation('LEGACY') },
      { evidence: 'PROCEED', interpretation: fakeInterpretation('HELD') }, { evidence: 'PROCEED', interpretation: fakeInterpretation(new Error('mode unreadable')) }]) {
      const b = stage2(options);
      await run(b);
      await settle();
      expect(b.h.commitRequests).toEqual([expected]);
      expect('interpretationWriter' in b.h.commitRequests[0]).toBe(false);
      expect(b.judges()).toEqual(expectedJudges);
      expect(b.understood.every((request) => !('interpretationWriter' in request))).toBe(true);
      for (const call of ['interpret', 'recordKnowledge', 'recordOutcome', 'recordShadow', 'recordFailure', 'enqueueConsolidation'] as const) {
        expect(b.interpretation?.[call] ?? jest.fn()).not.toHaveBeenCalled();
      }
    }
  });

  it('(b) PROCEED + SHADOW: the legacy commit is unchanged and exactly ONE content-free comparison is recorded after it, detached', async () => {
    const plain = build();
    await plain.service.establishExchange(USER, userTurn, assistantTurn, { analysisPath: 'CALL_EXCHANGE', attempt: 1 });
    const interpretation = fakeInterpretation('SHADOW');
    const b = stage2({ evidence: 'PROCEED', interpretation });
    const delivery = await run(b);
    expect(delivery).toBeDefined();
    expect(b.h.commitRequests).toEqual(plain.h.commitRequests);
    expect(b.judges()).toEqual(providerCounts(plain).slice(1));
    await settle();
    expect(interpretation.interpret).toHaveBeenCalledTimes(1);
    expect(interpretation.interpret.mock.calls[0][0]).toMatchObject({ userId: USER, sessionId: SESSION, sourceTurnId: USER_TURN });
    expect(interpretation.interpret.mock.calls[0][0].sequence.map((cu) => cu.cuId)).toEqual([U1_ID, U2_ID, A1_ID, A2_ID]);
    expect(interpretation.recordShadow).toHaveBeenCalledTimes(1);
    const [shadow] = interpretation.recordShadow.mock.calls[0] as unknown as [{ userId: string; sessionId: string; sourceTurnId: string; reasonCode: string; item?: unknown }];
    expect(shadow).toMatchObject({ userId: USER, sessionId: SESSION, sourceTurnId: USER_TURN });
    // Both readings: Ahmed established at U1 and attended at A1; the manager is a Thread only for the present judges.
    expect(shadow.reasonCode).toBe('AGREE_3_OF_4_NEW_1_VS_2_REJ_0');
    expect(shadow.item).toBeDefined();
    // SHADOW writes no knowledge, no outcome, no work.
    for (const call of ['recordKnowledge', 'recordOutcome', 'recordFailure', 'enqueueConsolidation'] as const) expect(interpretation[call]).not.toHaveBeenCalled();
  });

  it('(b) a shadow provider failure, or no background capacity, is a recorded code and never fails the establishment', async () => {
    const failing = fakeInterpretation('SHADOW', async () => { throw new InterpretationProviderError('TIMEOUT'); });
    const b = stage2({ evidence: 'PROCEED', interpretation: failing });
    await expect(run(b)).resolves.toBeDefined();
    await settle();
    expect(failing.recordShadow.mock.calls).toEqual([[{ userId: USER, sessionId: SESSION, sourceTurnId: USER_TURN, reasonCode: 'SHADOW_FAILED_TIMEOUT', outcome: 'NO_CHANGE' }]]);

    const broken = fakeInterpretation('SHADOW', async () => { throw new Error('not a provider error'); });
    await run(stage2({ evidence: 'PROCEED', interpretation: broken }));
    await settle();
    expect(broken.recordShadow.mock.calls).toEqual([[{ userId: USER, sessionId: SESSION, sourceTurnId: USER_TURN, reasonCode: 'SHADOW_FAILED', outcome: 'NO_CHANGE' }]]);

    // The establishment's own permit is granted; the detached comparison's is not.
    let asked = 0;
    const permits: BackgroundPermitGate = { acquire: async () => { asked += 1; return asked === 1 ? { waitedMs: 0, release: async () => undefined } : null; } };
    const crowded = fakeInterpretation('SHADOW');
    await run(stage2({ evidence: 'PROCEED', interpretation: crowded, permits }), { analysisPath: 'TEXT' });
    await settle();
    expect(crowded.interpret).not.toHaveBeenCalled();
    expect(crowded.recordShadow.mock.calls).toEqual([[{ userId: USER, sessionId: SESSION, sourceTurnId: USER_TURN, reasonCode: 'SHADOW_NO_CAPACITY', outcome: 'NO_CHANGE' }]]);
  });

  it('(c) writer stopped + ACTIVE: the ONE interpretation judges, the three judges are never built, the interpretation writer commits', async () => {
    const interpretation = fakeInterpretation('ACTIVE');
    const b = stage2({ evidence: 'DISCARD_LEGACY_WRITER_STOPPED', interpretation });
    await run(b);
    expect(b.judges()).toEqual([0, 0, 0, 0]);
    expect([b.factories.focus, b.factories.thread, b.factories.continuity].map((factory) => factory.mock.calls.length)).toEqual([0, 0, 0]);
    expect(b.segmentation.requests.length).toBeGreaterThan(0);
    expect(interpretation.interpret).toHaveBeenCalledTimes(1);
    expect(interpretation.interpret.mock.calls[0][0].callHalf).toBeUndefined();

    const [commit] = b.h.commitRequests;
    expect(b.h.commitRequests).toHaveLength(1);
    expect(commit.interpretationWriter).toBe(true);
    expect([commit.focusProvider, commit.threadProvider, commit.continuityProvider]).toEqual(['INTERPRETER', 'INTERPRETER', 'INTERPRETER']);
    // ISR-01 Stage 2 corrective (9.1): what is committed names the judge that really answered - the interpretation's prompt
    // version, schema version, provider and model on the focus, Thread and continuity provenance alike - while the
    // evaluator / policy / reducer versions stay the frozen chain's (that deterministic code is what ran).
    const [legacyCommit] = await (async () => { const plain = build(); await plain.service.establishExchange(USER, userTurn, assistantTurn, { analysisPath: 'CALL_EXCHANGE', attempt: 1 }); return plain.h.commitRequests; })();
    expect([commit.focusPromptVersion, commit.threadPromptVersion, commit.continuityPromptVersion]).toEqual(Array(3).fill('isr-01-interpretation-v1'));
    expect([commit.focusModel, commit.threadModel, commit.continuityModel]).toEqual(Array(3).fill('interpreter-model'));
    // DECLARED RE-ANCHOR (ISR-01 Stage 3 §3.4 / §7 amendment 6, the duplicate guard): the interpretation schema is 2 (was 1).
    expect([commit.focusSchemaVersion, commit.threadSchemaVersion, commit.continuitySchemaVersion]).toEqual(Array(3).fill(2));
    for (const frozen of ['focusEvaluatorVersion', 'focusPolicyVersion', 'threadEvaluatorVersion', 'threadPolicyVersion', 'continuityEvaluatorVersion', 'continuityPolicyVersion', 'lifecycleReducerVersion', 'lfReducerVersion'] as const) {
      expect(commit[frozen]).toBe(legacyCommit[frozen]);
    }
    // LEGACY keeps the three judges' own prompt versions, none of them the interpretation's (test (a) proves byte-identity).
    expect(new Set([legacyCommit.focusPromptVersion, legacyCommit.threadPromptVersion, legacyCommit.continuityPromptVersion]).size).toBe(3);
    expect([legacyCommit.focusPromptVersion, legacyCommit.threadPromptVersion, legacyCommit.continuityPromptVersion]).not.toContain('isr-01-interpretation-v1');
    // 9.2: the item's PERSON units are handed over with their spans in the turn, so their hearing can be previewed.
    const spans = interpretation.interpret.mock.calls[0][0].unitSpans ?? [];
    expect(spans.map((span) => [span.cuId, span.turnId])).toEqual([[U1_ID, USER_TURN], [U2_ID, USER_TURN]]);
    expect(spans.every((span) => Number.isInteger(span.spanStart) && span.spanEnd > span.spanStart)).toBe(true);
    expect([...commit.userFocusUnits, ...commit.assistantFocusUnits].map((unit) => unit.attention.kind)).toEqual(['START_NEW_FOCUS', 'START_NEW_FOCUS', 'ATTEND_EXISTING_FOCUS', 'NO_INDEPENDENT_FOCUS']);
    expect([...commit.userLifecycleUnits, ...commit.assistantLifecycleUnits].map((unit) => unit.outcome)).toEqual(['ESTABLISH_NEW', 'NO_THREAD_ACTION', 'ATTEND_EXISTING', 'NO_THREAD_ACTION']);

    // The frozen chain's own name record, through the interpretation writer.
    expect(b.understood).toEqual([expect.objectContaining({ userId: USER, sessionId: SESSION, threadId: T_AHMED, topicName: 'أحمد', sp: 1, interpretationWriter: true, promptVersion: 'isr-01-interpretation-v1' })]);

    expect(interpretation.recordKnowledge).toHaveBeenCalledTimes(1);
    const [knowledge] = interpretation.recordKnowledge.mock.calls[0] as unknown as [{ knowledge: { kind: string; threadId: string }[]; established: Set<string>; sourceCuIdOf: (threadId: string) => string | null }];
    expect(knowledge.knowledge.map((entry) => [entry.kind, entry.threadId])).toEqual([['NAME', T_AHMED], ['GIST', T_AHMED]]);
    expect([...knowledge.established]).toEqual([T_AHMED]);
    expect(knowledge.sourceCuIdOf(T_AHMED)).toBe(U1_ID);
    expect(interpretation.recordOutcome).toHaveBeenCalledTimes(1);
    expect(interpretation.recordOutcome.mock.calls[0]).toEqual([expect.objectContaining({ userId: USER, sessionId: SESSION, sourceTurnId: USER_TURN, mode: 'ACTIVE', outcome: 'KNOWLEDGE_CHANGED' })]);
    expect(interpretation.enqueueConsolidation.mock.calls).toEqual([[USER, SESSION, [{ scopeKind: 'TOPIC', scopeId: T_AHMED, signals: ['SUBJECT_CLEAR'], trigger: 'SIGNAL' }]]]);
    expect(interpretation.recordShadow).not.toHaveBeenCalled();
    expect(interpretation.recordFailure).not.toHaveBeenCalled();
  });

  it('(c) ACTIVE: a knowledge write the database refused is a noted code and an owed item; the committed analysis stands', async () => {
    const interpretation = fakeInterpretation('ACTIVE');
    interpretation.recordKnowledge.mockResolvedValue({ applied: 0, refused: ['REVISION_BASIS_STALE'] });
    const b = stage2({ evidence: 'DISCARD_LEGACY_WRITER_STOPPED', interpretation });
    await run(b);
    expect(interpretation.recordOutcome.mock.calls[0]).toEqual([expect.objectContaining({ outcome: 'PARTLY_UNDERSTOOD' })]);
    expect(interpretation.enqueueConsolidation.mock.calls[0][2]).toEqual([
      { scopeKind: 'TOPIC', scopeId: T_AHMED, signals: ['SUBJECT_CLEAR'], trigger: 'SIGNAL' },
      { scopeKind: 'ITEM', scopeId: USER_TURN, trigger: 'OWED', signals: [] },
    ]);
    expect(b.diagnostics.flatMap((entry) => entry.codes)).toContain('INTERPRETATION_REVISION_BASIS_STALE');

    const throwing = fakeInterpretation('ACTIVE');
    throwing.recordKnowledge.mockRejectedValue(new Error('down'));
    const c = stage2({ evidence: 'DISCARD_LEGACY_WRITER_STOPPED', interpretation: throwing });
    await expect(run(c)).resolves.toBeDefined();
    expect(c.h.commitRequests).toHaveLength(1);
    expect(c.diagnostics.flatMap((entry) => entry.codes)).toContain('INTERPRETATION_AFTER_COMMIT_NOT_RECORDED');
  });

  it.each([['HELD', fakeInterpretation('HELD')], ['an unreadable mode', fakeInterpretation(new Error('down'))], ['SHADOW', fakeInterpretation('SHADOW')], ['LEGACY', fakeInterpretation('LEGACY')]] as const)(
    '(d) writer stopped + %s: completed provider-free exactly as before - nothing judges, nothing is interpreted', async (_label, interpretation) => {
      const b = stage2({ evidence: 'DISCARD_LEGACY_WRITER_STOPPED', interpretation });
      await run(b);
      await settle();
      expect(b.segmentation.requests).toEqual([]);
      expect(b.judges()).toEqual([0, 0, 0, 0]);
      const [commit] = b.h.commitRequests;
      expect('interpretationWriter' in commit).toBe(false);
      expect([...commit.userFocusUnits, ...commit.assistantFocusUnits].map((unit) => unit.attention.kind)).toEqual(['NO_INDEPENDENT_FOCUS', 'NO_INDEPENDENT_FOCUS']);
      expect(b.diagnostics[0].codes).toEqual(expect.arrayContaining(['COGNITION_NOT_PERMITTED', 'WHOLE_TURN_PROVIDER_FREE']));
      for (const call of ['interpret', 'recordKnowledge', 'recordOutcome', 'recordShadow', 'recordFailure', 'enqueueConsolidation'] as const) expect(interpretation[call]).not.toHaveBeenCalled();
    });

  it('(d) ACTIVE without an interpretation writer in this process is not ACTIVE: provider-free, as before', async () => {
    const interpretation = fakeInterpretation('ACTIVE');
    const b = stage2({ evidence: 'DISCARD_LEGACY_WRITER_STOPPED', interpretation, writer: false });
    await run(b);
    expect(b.judges()).toEqual([0, 0, 0, 0]);
    expect(interpretation.interpret).not.toHaveBeenCalled();
    expect('interpretationWriter' in b.h.commitRequests[0]).toBe(false);
  });

  it('(e) ACTIVE + a provider failure: the establishment fails as PROVIDER_UNAVAILABLE, nothing is committed, and the failure is recorded as owed', async () => {
    const interpretation = fakeInterpretation('ACTIVE', async () => { throw new InterpretationProviderError('TIMEOUT'); });
    const b = stage2({ evidence: 'DISCARD_LEGACY_WRITER_STOPPED', interpretation });
    expect(await unavailable(run(b))).toBe('PROVIDER_UNAVAILABLE');
    expect(b.h.commitRequests).toEqual([]);
    expect(b.judges()).toEqual([0, 0, 0, 0]);
    expect(interpretation.recordFailure).toHaveBeenCalledTimes(1);
    expect(interpretation.recordFailure.mock.calls[0][0]).toEqual({ userId: USER, sessionId: SESSION, sourceTurnId: USER_TURN, reasonCode: 'INTERPRETATION_TIMEOUT' });
    expect(interpretation.recordFailure.mock.calls[0][1]).toBeInstanceOf(FocusResolutionProviderError);
    expect(b.diagnostics.map((entry) => entry.outcome)).toEqual(['FAILED']);
    expect(interpretation.recordOutcome).not.toHaveBeenCalled();
  });

  it('(e) a consent refusal (PROVIDER_NOT_COVERED) is its own outcome: never recorded as a provider failure', async () => {
    const interpretation = fakeInterpretation('ACTIVE', async () => { throw new InterpretationProviderError('PROVIDER_NOT_COVERED'); });
    const b = stage2({ evidence: 'DISCARD_LEGACY_WRITER_STOPPED', interpretation });
    await rejection(run(b));
    expect(b.h.commitRequests).toEqual([]);
    expect(interpretation.recordFailure).not.toHaveBeenCalled();
  });

  it('(f) an explicit provider-free completion for an ACTIVE person is FAILED_OWED and offers the item to consolidation', async () => {
    const interpretation = fakeInterpretation('ACTIVE');
    const b = stage2({ evidence: 'DISCARD_LEGACY_WRITER_STOPPED', interpretation });
    await run(b, { mode: 'PROVIDER_FREE' });
    expect(b.judges()).toEqual([0, 0, 0, 0]);
    expect(interpretation.interpret).not.toHaveBeenCalled();
    expect('interpretationWriter' in b.h.commitRequests[0]).toBe(false);
    expect(interpretation.recordOutcome.mock.calls).toEqual([[{ userId: USER, sessionId: SESSION, sourceTurnId: USER_TURN, mode: 'ACTIVE', outcome: 'FAILED_OWED' }]]);
    expect(interpretation.enqueueConsolidation.mock.calls).toEqual([[USER, SESSION, [{ scopeKind: 'ITEM', scopeId: USER_TURN, trigger: 'OWED', signals: [] }]]]);
    expect(b.diagnostics[0].codes).toContain('PROVIDER_FREE_COMPLETION');
  });

  it.each(['LEGACY', 'SHADOW', 'HELD'] as const)('(f) a provider-free completion for a %s person records nothing of the interpretation', async (use) => {
    const interpretation = fakeInterpretation(use);
    await run(stage2({ evidence: 'PROCEED', interpretation }), { mode: 'PROVIDER_FREE' });
    await settle();
    expect(interpretation.recordOutcome).not.toHaveBeenCalled();
    expect(interpretation.enqueueConsolidation).not.toHaveBeenCalled();
    expect(interpretation.recordShadow).not.toHaveBeenCalled();
  });

  it('(f) an owed record that cannot be written never fails the completion it follows', async () => {
    const interpretation = fakeInterpretation('ACTIVE');
    interpretation.recordOutcome.mockRejectedValue(new Error('down'));
    const b = stage2({ evidence: 'DISCARD_LEGACY_WRITER_STOPPED', interpretation });
    await expect(run(b, { mode: 'PROVIDER_FREE' })).resolves.toBeDefined();
    expect(b.h.commitRequests).toHaveLength(1);
  });

  it('(g) a call half hands its numbered call turn to the interpretation and commits through the interpretation writer', async () => {
    const interpretation = fakeInterpretation('ACTIVE');
    const b = stage2({ evidence: 'DISCARD_LEGACY_WRITER_STOPPED', interpretation });
    const item = { callId: CALL, callTurnIndex: 3, half: 'USER' } as const;
    const result = await b.service.establishCallHalf(USER, item, turn({ status: 'GENERATING', completed_at: null }));
    expect(result.outcome).toBe('COMMITTED');
    expect(b.judges()).toEqual([0, 0, 0, 0]);
    expect(interpretation.interpret).toHaveBeenCalledTimes(1);
    const [input] = interpretation.interpret.mock.calls[0];
    expect(input.callHalf).toEqual(item);
    expect(input.sourceTurnId).toBe(USER_TURN);
    expect(input.sequence.map((cu) => cu.cuId)).toEqual([U1_ID, U2_ID]);
    expect(b.halfCommits).toHaveLength(1);
    expect(b.halfCommits[0].interpretationWriter).toBe(true);
    expect(b.halfCommits[0].lifecycleUnits.map((unit) => unit.outcome)).toEqual(['ESTABLISH_NEW', 'NO_THREAD_ACTION']);
    expect(interpretation.recordKnowledge).toHaveBeenCalledTimes(1);
    expect(interpretation.recordOutcome).toHaveBeenCalledTimes(1);
    expect(interpretation.enqueueConsolidation).toHaveBeenCalledTimes(1);
  });

  describe('ISR-01 Stage 5, Step 2: a unified person - one request finds the units and reads them', () => {
    const OLD = '33333333-3333-4333-8333-333333333333';
    const none = { corrected: [], ended: [] };
    function unified(options: { finish?: boolean; updates?: unknown; person?: boolean; harness?: Partial<Harness> } = {}) {
      const interpretation = fakeInterpretation('ACTIVE');
      const answers = fakeInterpretation('ACTIVE');
      const read = jest.fn(async (input: { sources: { cu: { sourceRole: 'USER' | 'ASSISTANT' } }[] }) => ({
        by: { provider: { interpret: async () => { throw new Error('unused'); } }, providerName: 'READER', providerModel: 'reader-model', promptVersion: 'isr-01-interpretation-v9', reasoningEffort: 'medium' },
        anchors: input.sources.map((source) => SEGMENTS[source.cu.sourceRole]),
        finish: async (item: InterpretationContextInput) => (options.finish === false ? null : { item: await answers.interpret(item), updates: options.updates ?? none }),
      }));
      const applyUpdates = jest.fn(async () => 'APPLIED');
      const b = stage2({ evidence: 'DISCARD_LEGACY_WRITER_STOPPED', interpretation: Object.assign(interpretation, { read, applyUpdates }), harness: options.harness });
      const beginRead = jest.fn(async () => ({ unified: options.person !== false, withheld: false }));
      (b.boundary as { beginRead?: unknown }).beginRead = beginRead;
      return { ...b, read, applyUpdates, beginRead };
    }

    it('a written exchange: one reading, no segmentation, no second interpretation, the same units and the same writer', async () => {
      const b = unified({ updates: { corrected: [], ended: [OLD] } });
      await run(b);
      const plain = stage2({ evidence: 'DISCARD_LEGACY_WRITER_STOPPED', interpretation: fakeInterpretation('ACTIVE') });
      await run(plain);
      expect(b.read).toHaveBeenCalledTimes(1);
      expect(b.segmentation.requests).toHaveLength(0);
      expect(b.interpretation!.interpret).not.toHaveBeenCalled();
      expect(b.judges()).toEqual([0, 0, 0, 0]);
      const [mine] = b.h.commitRequests; const [theirs] = plain.h.commitRequests;
      for (const key of ['userUnits', 'assistantUnits', 'userFocusUnits', 'assistantFocusUnits', 'userThreadUnits', 'userLifecycleUnits', 'userLiveFocusUnits', 'assistantLiveFocusUnits', 'interpretationWriter'] as const) expect(mine[key]).toEqual(theirs[key]);
      // What the person said is over is over now; nothing is queued for the separate consolidation.
      expect(b.applyUpdates.mock.calls).toEqual([[USER, USER_TURN, { corrected: [], ended: [OLD] }]]);
      expect(b.interpretation!.enqueueConsolidation).not.toHaveBeenCalled();
      expect(b.interpretation!.recordKnowledge).toHaveBeenCalledTimes(1);
    });

    it('a call half: one reading, its call turn handed on, nothing else asked', async () => {
      const b = unified();
      const item = { callId: CALL, callTurnIndex: 3, half: 'USER' } as const;
      expect((await b.service.establishCallHalf(USER, item, turn({ status: 'GENERATING', completed_at: null }))).outcome).toBe('COMMITTED');
      expect(b.read).toHaveBeenCalledTimes(1);
      expect((b.read.mock.calls[0][0] as unknown as InterpretationContextInput).callHalf).toEqual(item);
      expect([b.segmentation.requests.length, b.interpretation!.interpret.mock.calls.length]).toEqual([0, 0]);
      expect(b.applyUpdates).not.toHaveBeenCalled();
    });

    it('a forgetting confirmed while it was read: refused, read again once from the beginning, then committed', async () => {
      const b = unified({ harness: { commit: async (request, call) => { if (call === 1) throw new CognitionKnowledgeDiscardedError(); return defaultCommit(request); } } });
      await run(b);
      expect([b.read.mock.calls.length, b.beginRead.mock.calls.length]).toEqual([2, 2]);
      expect(b.h.commitRequests).toHaveLength(2);
      expect(b.h.commitRequests[1].interpretationWriter).toBe(true);
      const again = unified({ harness: { commit: async (request, call) => { if (call < 3) throw new CognitionKnowledgeDiscardedError(); return defaultCommit(request); } } });
      await run(again);
      // Refused twice: the message is kept whole, with nothing asked a third time.
      expect(again.read).toHaveBeenCalledTimes(2);
      expect('interpretationWriter' in again.h.commitRequests[2]).toBe(false);
    });

    it('units that did not come out as they were read are interpreted as committed; a person not on the path is read as before', async () => {
      const b = unified({ finish: false });
      await run(b);
      expect([b.read.mock.calls.length, b.interpretation!.interpret.mock.calls.length]).toEqual([1, 1]);
      const old = unified({ person: false });
      await run(old);
      expect(old.read).not.toHaveBeenCalled();
      expect(old.segmentation.requests.length).toBeGreaterThan(0);
      expect(old.interpretation!.enqueueConsolidation).toHaveBeenCalledTimes(1);
    });
  });

  it('(g) a LEGACY call half is the present path: no interpretation, the present writer', async () => {
    const interpretation = fakeInterpretation('LEGACY');
    const b = stage2({ evidence: 'PROCEED', interpretation });
    await b.service.establishCallHalf(USER, { callId: CALL, callTurnIndex: 1, half: 'USER' }, turn({ status: 'GENERATING', completed_at: null }));
    expect(b.judges()[0]).toBeGreaterThan(0);
    expect(interpretation.interpret).not.toHaveBeenCalled();
    expect('interpretationWriter' in b.halfCommits[0]).toBe(false);
  });

  it('ACTIVE: a stale-context re-evaluation does not pay for a second interpretation when the interpretation\'s own input did not change', async () => {
    // The stale token and the world identity version moved; nothing the interpretation reads did.
    for (const [stale, contexts] of [
      [focusStale, (call: number) => ({ ...EMPTY_CONTEXT, token: call === 1 ? { currentSp: null, sameSpEventSequence: 0 } : { currentSp: null, sameSpEventSequence: 1 } })],
      [identityStale, (call: number) => ({ ...EMPTY_CONTEXT, worldThreadIdentityVersion: call === 1 ? 3 : 4 })],
    ] as const) {
      const interpretation = fakeInterpretation('ACTIVE');
      const b = stage2({ evidence: 'DISCARD_LEGACY_WRITER_STOPPED', interpretation, harness: { contexts, commit: async (request, call) => { if (call === 1) throw stale(); return defaultCommit(request); } } });
      await run(b);
      expect(b.h.readRuntimeContext).toHaveBeenCalledTimes(2);
      expect(b.h.commitRequests).toHaveLength(2);
      expect(interpretation.interpret).toHaveBeenCalledTimes(1);
      expect(b.judges()).toEqual([0, 0, 0, 0]);
      // The re-evaluation is the same analysis over the re-read context: the same units, committed by the interpretation writer.
      expect(b.h.commitRequests[1]).toMatchObject({ interpretationWriter: true });
      expect(b.h.commitRequests[1].userUnits).toEqual(b.h.commitRequests[0].userUnits);
      await settle();
      expect(interpretation.recordOutcome).toHaveBeenCalledTimes(1);
    }
  });

  it('ACTIVE: a stale-context re-evaluation whose input changed asks the interpretation again', async () => {
    const PRIOR_CU = '99999999-9999-4999-8999-999999999991';
    const moved: ConversationSemanticRuntimeContext = {
      ...EMPTY_CONTEXT, token: { currentSp: 1, sameSpEventSequence: 1 },
      priorContext: { ...EMPTY_CONTEXT.priorContext,
        priorCus: [{ cuId: PRIOR_CU, sourceTurnId: '99999999-9999-4999-8999-999999999993', sourceRole: 'USER', committedText: 'النهارده كان يوم طويل.', ordinalWithinTurn: 0, functions: ['INFORM_REPORT'], sequencePosition: 'UNMARKED', targetCuId: null }] },
      priorFocusSemantics: [{ unit_id: PRIOR_CU, functions: ['INFORM_REPORT'], sequence_position: 'UNMARKED', target_cu_id: null, claim_attributions: [], references: [],
        attention: { kind: 'NO_INDEPENDENT_FOCUS', reason: 'INCIDENTAL_OR_SUBORDINATE', emerging_focus_id: null, creates_focus: false, grounding_reference_index: null } }],
      focusAttentionHistory: [{ cuId: PRIOR_CU, attentionKind: 'NO_INDEPENDENT_FOCUS', attentionReason: 'INCIDENTAL_OR_SUBORDINATE', emergingFocusId: null }],
    };
    const interpretation = fakeInterpretation('ACTIVE');
    const b = stage2({ evidence: 'DISCARD_LEGACY_WRITER_STOPPED', interpretation,
      harness: { contexts: (call) => (call === 1 ? EMPTY_CONTEXT : moved), commit: async (request, call) => { if (call === 1) throw focusStale(); return defaultCommit(request); } } });
    await run(b);
    expect(b.h.commitRequests).toHaveLength(2);
    expect(interpretation.interpret).toHaveBeenCalledTimes(2);
    expect(interpretation.interpret.mock.calls[1][0].priorContext.priorCus).toHaveLength(1);
    expect(b.judges()).toEqual([0, 0, 0, 0]);
  });

  // ISR-01 Stage 2 (P-2, Product Owner 2026-12-18): the exceptional inline path of `establish` (the hand-off to the durable
  // order is OFF, or did not land) never carries the request past its foreground deadline for the unified interpretation.
  describe('P-2: an interpretation asked inside a request must be able to end inside the request\'s foreground deadline', () => {
    type Recovery = Parameters<NonNullable<ConversationSemanticRuntimeBoundary['enqueueTextExchangeRecovery']>>[0];
    const DEADLINE = 90_000;
    const WORST = 60_000; // 2 x the 30 s default: one call and its one re-ask
    function inline(options: { use?: Use; handOff?: boolean; order?: 'ENQUEUED' | 'IN_PROGRESS'; elapsedMs?: number; interpretationTakesMs?: number } = {}) {
      const clock = { now: 0 };
      const answering = fakeInterpretation('ACTIVE');
      const interpretation = fakeInterpretation(options.use ?? 'ACTIVE', async (input) => { clock.now += options.interpretationTakesMs ?? 0; return answering.interpret(input); });
      const b = stage2({ evidence: (options.use ?? 'ACTIVE') === 'ACTIVE' ? 'DISCARD_LEGACY_WRITER_STOPPED' : 'PROCEED', interpretation,
        wiring: { handOffToAnalysisOrder: options.handOff === true, interpretationWorstCaseMs: () => WORST } });
      const requests: Recovery[] = [];
      b.boundary.deferTextExchangeToAnalysisOrder = jest.fn(async () => 'NOT_DEFERRED' as const);
      b.boundary.readUnanalysedWrittenExchanges = jest.fn(async () => []);
      b.boundary.enqueueTextExchangeRecovery = jest.fn(async (request: Recovery) => { requests.push(request); return options.order ?? 'ENQUEUED'; });
      const gate = workGate('GRANTED');
      // The reply's generation took this exchange's work lease, and `elapsedMs` of the request, before the semantic phase.
      const establish = () => runForegroundTurnWork(gate, DEADLINE, async () => { await enterForegroundTurnWork(SESSION, USER_TURN); clock.now = options.elapsedMs ?? 0; return b.service.establish(USER, exchange); }, () => clock.now);
      return { ...b, interpretation, requests, establish, clock };
    }
    const owed = (b: ReturnType<typeof inline>) => b.diagnostics.map((entry) => [entry.sourceTurnId, entry.outcome, entry.failureClass]);

    it('no worker in this process, time left: the interpretation runs inline exactly as before (COMPLETED, nothing enqueued)', async () => {
      const b = inline({ elapsedMs: DEADLINE - WORST - 1 });
      const result = await b.establish();
      expect(result.semanticEstablishment).toBe('COMPLETED');
      expect(result.temporal).toBeDefined();
      expect(b.interpretation.interpret).toHaveBeenCalledTimes(1);
      expect(b.h.commitRequests).toHaveLength(1);
      expect(b.requests).toEqual([]);
    });

    it('no worker in this process, too little time left: the interpretation is NOT asked; the exchange is owed to the durable order and the reply returns PENDING', async () => {
      const b = inline({ elapsedMs: DEADLINE - WORST });
      const result = await b.establish();
      expect(result).toEqual({ ...exchange, semanticEstablishment: 'PENDING' });
      expect(b.interpretation.interpret).not.toHaveBeenCalled();
      expect(b.judges()).toEqual([0, 0, 0, 0]);
      expect(b.h.commitRequests).toEqual([]);
      // Preserved, not lost: ONE durable enqueue under the request's own lease; recorded as a deferral, never as a failure
      // of the provider (no paid attempt, nothing counted by the automatic hold, no provider-free completion).
      expect(b.requests).toEqual([{ userId: USER, sessionId: SESSION, userTurnId: USER_TURN, assistantTurnId: ASSISTANT_TURN, ownWorkLeaseId: 'lease-semantic' }]);
      expect(owed(b)).toEqual([[USER_TURN, 'FAILED', 'DEFERRED'], [USER_TURN, 'DEFERRED', null]]);
      expect(b.interpretation.recordFailure).not.toHaveBeenCalled();
      expect(b.interpretation.recordOutcome).not.toHaveBeenCalled();
    });

    it('an earlier unanalysed exchange used the time: it is established first, in order; this one is not asked and joins the order (no chain of waits)', async () => {
      const EARLIER_USER = '99999999-9999-4999-8999-999999999981';
      const earlier = { userTurn: turn({ id: EARLIER_USER }), assistantTurn: turn({ id: '99999999-9999-4999-8999-999999999982', role: 'ASSISTANT', content: ASSISTANT_CONTENT, source_turn_id: EARLIER_USER }), stranded: false };
      const b = inline({ elapsedMs: 5_000, interpretationTakesMs: 40_000 });
      b.boundary.readUnanalysedWrittenExchanges = jest.fn(async () => [earlier]);
      const result = await b.establish();
      expect(result).toEqual({ ...exchange, semanticEstablishment: 'PENDING' });
      expect(b.interpretation.interpret).toHaveBeenCalledTimes(1);
      expect(b.interpretation.interpret.mock.calls[0][0]).toMatchObject({ sourceTurnId: EARLIER_USER });
      expect(b.h.commitRequests.map((request) => request.userBatchId)).toEqual([automaticCommitBatchId(EARLIER_USER)]);
      expect(b.requests.map((request) => request.userTurnId)).toEqual([USER_TURN]);
      // The request stopped at 45 s, inside its deadline - it did not wait for a second interpretation.
      expect(b.clock.now).toBe(45_000);
    });

    it('the hand-off did not land (IN_PROGRESS) and too little time is left: nothing is asked, nothing is stated falsely - the existing retryable unavailability', async () => {
      const b = inline({ handOff: true, order: 'IN_PROGRESS', elapsedMs: DEADLINE - WORST });
      await expect(b.establish()).rejects.toBeInstanceOf(ServiceUnavailableException);
      expect(b.interpretation.interpret).not.toHaveBeenCalled();
      expect(b.h.commitRequests).toEqual([]);
      expect(b.requests).toHaveLength(2);
    });

    it('the default path is untouched: the hand-off lands, PENDING at once, and no interpretation is asked whatever time is left', async () => {
      for (const elapsedMs of [0, DEADLINE - WORST, DEADLINE + 1]) {
        const b = inline({ handOff: true, elapsedMs });
        expect(await b.establish()).toEqual({ ...exchange, semanticEstablishment: 'PENDING' });
        expect(b.interpretation.interpret).not.toHaveBeenCalled();
        expect(b.requests).toHaveLength(1);
      }
    });

    it('a LEGACY person is not touched by the interpretation\'s reserve: the present judges run inline late in the request, as before', async () => {
      const b = inline({ use: 'LEGACY', elapsedMs: DEADLINE - 1 });
      const result = await b.establish();
      expect(result.semanticEstablishment).toBe('COMPLETED');
      expect(b.interpretation.interpret).not.toHaveBeenCalled();
      expect(b.judges()[0]).toBeGreaterThan(0);
      expect(b.requests).toEqual([]);
    });

    it('outside a request (the analysis worker) the reserve is inert: the interpretation is asked', async () => {
      const b = inline();
      await run(b);
      expect(b.interpretation.interpret).toHaveBeenCalledTimes(1);
    });

    it('the worst case is twice the configured timeout (one call, one re-ask); unreadable configuration answers the longest allowed', () => {
      const brain = { MODEL_PROVIDER: 'deepseek', DEEPSEEK_QUALIFICATION_MODE: 'SYNTHETIC_ONLY', DEEPSEEK_API_KEY: 'k' };
      expect(interpretationWorstCaseMs(brain)).toBe(60_000);
      expect(interpretationWorstCaseMs({ ...brain, INTERPRETATION_TIMEOUT_MS: '20000' })).toBe(40_000);
      expect(interpretationWorstCaseMs({})).toBe(120_000);
      expect(interpretationWorstCaseMs({ ...brain, INTERPRETATION_TIMEOUT_MS: 'soon' })).toBe(120_000);
    });
  });
});
